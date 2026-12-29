// Neutral reference visit: one Scrape.do browser request per domain with the page parameters brandscrape uses (1440x900,
// render, resources not blocked, US geo, 1.5 s wait), running ref-page.js (not brandscrape code), then four viewport
// screenshots from the same visit: the first screen, and the page scrolled down by one, two and three screens (a
// full-page screenshot leaves scroll-revealed sections blank). Ground truth for compare.py.
//   node bench/compare/refvisit.mjs (--set C.json | --domains a.com,b.com) --out bench-out/C-ref [--conc 4]
// Writes <out>/<domain>.json ({url, cat, status, cost, ms, ref, error}), <domain>.vp.png (first screen), <domain>.s1-3.png. Resumable.
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('--out'), CONC = Number(arg('--conc', 4));
if (!OUT) throw new Error('--out is required');
let list;
if (arg('--set')) list = Object.entries(JSON.parse(fs.readFileSync(arg('--set'), 'utf8')).categories).flatMap(([cat, ds]) => ds.map(d => ({ d, cat })));
else list = arg('--domains', '').split(',').filter(Boolean).map(d => { const [dom, cat] = d.split(':'); return { d: dom, cat: cat || null }; });

// token: $SCRAPEDO_TOKEN / $SCRAPE_DO_TOKEN, else the .env file at $BRANDSCRAPE_ENV (default ./.env), parsed, never printed
let TOKEN = process.env.SCRAPEDO_TOKEN || process.env.SCRAPE_DO_TOKEN || null;
if (!TOKEN) for (const l of fs.readFileSync(process.env.BRANDSCRAPE_ENV || '.env', 'utf8').split(/\r?\n/)) { const m = l.match(/^SCRAPE_DO_TOKEN=(.*)$/); if (m) TOKEN = m[1].trim().replace(/^["']|["']$/g, ''); }
// one expression for the URL: drop comment lines and indentation, keep the newlines
const SRC = fs.readFileSync(path.join(HERE, 'ref-page.js'), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('//')).join('\n');

function get(url, timeout = 200000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { maxHeaderSize: 1 << 20, headers: { 'accept-encoding': 'gzip, deflate, br' } }, res => {
      const enc = String(res.headers['content-encoding'] || '');
      const body = /\bbr\b/.test(enc) ? res.pipe(zlib.createBrotliDecompress()) : /gzip/.test(enc) ? res.pipe(zlib.createGunzip()) : /deflate/.test(enc) ? res.pipe(zlib.createInflate()) : res;
      const chunks = []; body.on('data', c => chunks.push(c)); body.on('error', reject);
      body.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.setTimeout(timeout, () => req.destroy(new Error('no answer in ' + timeout / 1000 + 's')));
    req.on('error', reject);
  });
}

async function visit(url, superProxy = false, tries = 0) {
  const actions = [{ Action: 'Wait', Timeout: 1500 }, { Action: 'Execute', Execute: SRC }, { Action: 'Execute', Execute: 'window.__refHide && window.__refHide(); true' }, { Action: 'ScreenShot' }];
  for (const k of [1, 2, 3]) actions.push({ Action: 'Execute', Execute: `window.__refHide && window.__refHide(); window.scrollTo({top: ${k * 900}, behavior: 'instant'}); true` }, { Action: 'Wait', Timeout: 700 }, { Action: 'Execute', Execute: 'window.__refHide && window.__refHide(); true' }, { Action: 'ScreenShot' });
  const qs = new URLSearchParams({ token: TOKEN, url, render: 'true', returnJSON: 'true', blockResources: 'false', width: '1440', height: '900', timeout: '120000', geoCode: 'us', playWithBrowser: JSON.stringify(actions) });
  if (superProxy) qs.set('super', 'true');
  const t0 = Date.now();
  let r;
  try { r = await get('https://api.scrape.do/?' + qs); } catch (e) { if (tries < 1) return visit(url, superProxy, tries + 1); return { error: 'network: ' + (e.code || '') + ' ' + e.message, ms: Date.now() - t0 }; }
  const cost = Number(r.headers['scrape.do-request-cost']) || 0;
  // 429 = our concurrency is above the plan's: back off and try again (nothing charged)
  if (r.status === 429 && tries < 6) { await new Promise(s => setTimeout(s, 5000 * (tries + 1))); return visit(url, superProxy, tries + 1); }
  if (r.status === 400 && !superProxy && /super=true/i.test(r.text)) { const b = await visit(url, true, tries); return { ...b, cost: (b.cost || 0) + cost }; }
  let j; try { j = JSON.parse(r.text); } catch { return { status: r.status, cost, ms: Date.now() - t0, error: 'not JSON: ' + r.text.slice(0, 200) }; }
  if (r.status !== 200 || j.Message) return { status: r.status, cost, ms: Date.now() - t0, error: [].concat(j.Message || 'HTTP ' + r.status).join(' ').slice(0, 300), super: superProxy };
  const acts = j.actionResults || [];
  const ex = acts.find(a => a.action === 'Execute');
  const shots = (j.screenShots && j.screenShots.length ? j.screenShots : acts.filter(a => a.action === 'ScreenShot').map(a => a.response)) || [];
  const png = s => { const v = typeof s === 'string' ? s : s && (s.image || s.data); return v ? v.replace(/^data:image\/\w+;base64,/, '') : null; };
  let ref = ex && ex.success ? ex.response : null;
  if (typeof ref === 'string') { try { ref = JSON.parse(ref); } catch { ref = null; } }
  return { status: r.status, cost, ms: Date.now() - t0, super: superProxy, ref, error: !ex ? 'no browser result (served without a browser)' : !ex.success ? 'script failed: ' + JSON.stringify(ex.error || ex.response).slice(0, 200) : null, shots: shots.map(png) };
}

fs.mkdirSync(OUT, { recursive: true });
const log = fs.createWriteStream(path.join(OUT, '_ref.log'), { flags: 'a' });
const say = s => { console.log(s); log.write(s + '\n'); };
const todo = list.filter(x => !fs.existsSync(path.join(OUT, `${x.d}.json`)));
say(`${new Date().toISOString()} ${list.length} domains, ${todo.length} to visit, concurrency ${CONC}`);
let credits = 0, n = 0;
const q = process.argv.includes('--reverse') ? [...todo].reverse() : [...todo];
await Promise.all(Array.from({ length: CONC }, async () => {
  while (q.length) {
    const { d, cat } = q.shift();
    // a second runner working from the other end may have done it already
    if (fs.existsSync(path.join(OUT, `${d}.json`))) continue;
    let url = `https://${d}/`;
    let r = await visit(url);
    // Scrape.do could not load the page (502, not charged; bare domains often hang): www.<domain> once, as brandscrape does
    if (!r.ref && /not charged|try again|rotation|invalid host/i.test(r.error || '') && !d.startsWith('www.')) { const w = await visit(`https://www.${d}/`); w.cost = (w.cost || 0) + (r.cost || 0); w.firstError = r.error; if (w.ref || w.status === 200) url = `https://www.${d}/`; r = w.ref || !r.ref ? w : r; }
    credits += r.cost || 0;
    (r.shots || []).forEach((p, k) => { if (p) fs.writeFileSync(path.join(OUT, k ? `${d}.s${k}.png` : `${d}.vp.png`), Buffer.from(p, 'base64')); });
    fs.writeFileSync(path.join(OUT, `${d}.json`), JSON.stringify({ url, cat, status: r.status ?? null, cost: r.cost ?? null, ms: r.ms, super: !!r.super, error: r.error || null, firstError: r.firstError || null, shots: (r.shots || []).filter(Boolean).length, ref: r.ref || null }));
    say(`${++n}/${todo.length} ${d} ${r.ref ? 'ok' : 'FAIL'} status ${r.status} cost ${r.cost} ${(r.ms / 1000).toFixed(1)}s shots ${(r.shots || []).filter(Boolean).length}${r.error ? ' err ' + String(r.error).slice(0, 100) : ''}`);
  }
}));
say(`${new Date().toISOString()} finished, credits ${credits}`);
log.end();
