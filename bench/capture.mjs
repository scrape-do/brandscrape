// Capture a domain set through the public API: probe + full-page screenshot from the same visit (5 credits a site).
//   node bench/capture.mjs --domains <file.json> --out <dir> [--set A|B|all] [--concurrency 8] [--geo us]
//                          [--env <path/to/.env>] [--no-screenshot] [--limit N]
// The domain file is {"categories": {"<cat>": ["domain", ...]}} or a plain array of domains. --set A keeps even
// positions within each category, B the odd ones (a development set and a held-out set).
// The token comes from $SCRAPEDO_TOKEN, else from SCRAPEDO_TOKEN= or SCRAPE_DO_TOKEN= in --env; it is never printed.
// Writes <out>/<domain>.json = {url, cat, meta, probe, static, error} (+ <domain>.png) and <out>/_capture.log.
// Resumes: a domain with a saved .json is skipped. The HTML fallback is off (fallback: 'none'), so a domain served
// without a browser is recorded as static with no probe.
import fs from 'node:fs';
import path from 'node:path';
import { capture, isBrandscrapeError } from '../src/index.js';

const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const flag = k => argv.includes(k);
const domainsFile = opt('--domains'), out = opt('--out');
if (!domainsFile || !out) { console.error('usage: node bench/capture.mjs --domains <file.json> --out <dir> [--set A|B|all] [--concurrency 8] [--geo us] [--env <.env>] [--no-screenshot] [--limit N]'); process.exit(2); }
const set = (opt('--set', 'all') || 'all').toUpperCase(), conc = Number(opt('--concurrency', 8)), geo = opt('--geo', 'us');
const limit = Number(opt('--limit', 0)) || Infinity;

// the token: environment first, then the .env file (parsed, never sourced or printed)
let token = process.env.SCRAPEDO_TOKEN || process.env.SCRAPE_DO_TOKEN || null;
const envFile = opt('--env');
if (!token && envFile) for (const l of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*(?:export\s+)?SCRAPE_?DO_TOKEN\s*=\s*(.*)$/); if (m) token = m[1].trim().replace(/^["']|["']$/g, ''); }
if (!token) { console.error('no token: set SCRAPEDO_TOKEN or pass --env <file with SCRAPEDO_TOKEN=...>'); process.exit(2); }

const raw = JSON.parse(fs.readFileSync(domainsFile, 'utf8'));
const cats = Array.isArray(raw) ? { all: raw } : raw.categories || raw;
const list = Object.entries(cats).flatMap(([cat, ds]) => ds.map((d, i) => ({ d: String(d).replace(/^https?:\/\//, '').replace(/\/.*$/, ''), cat, set: i % 2 ? 'B' : 'A' })))
  .filter(x => set === 'ALL' || x.set === set).slice(0, limit);
fs.mkdirSync(out, { recursive: true });
const log = fs.createWriteStream(path.join(out, '_capture.log'), { flags: 'a' });
const say = s => { console.log(s); log.write(s + '\n'); };

const todo = list.filter(x => !fs.existsSync(path.join(out, `${x.d}.json`)));
say(`${new Date().toISOString()} ${domainsFile} set ${set}: ${list.length} domains, ${todo.length} to capture, concurrency ${conc}, geo ${geo}`);
let credits = 0, done = 0;
const codes = {};
async function one({ d, cat }) {
  const url = `https://${d}/`;
  const t0 = Date.now();
  let rec;
  try {
    const cap = await capture(url, { token, geoCode: geo, screenshot: flag('--no-screenshot') ? false : 'full', fallback: 'none' });
    credits += cap.meta.credits || 0;
    rec = { url, cat, meta: cap.meta, probe: cap.probe, static: false, error: null };
    if (cap.screenshot) fs.writeFileSync(path.join(out, `${d}.png`), Buffer.from(cap.screenshot, 'base64'));
  } catch (e) {
    const code = isBrandscrapeError(e) ? e.code : 'UNEXPECTED';
    const tries = isBrandscrapeError(e) && Array.isArray(e.details.tries) ? e.details.tries : [];
    credits += tries.reduce((a, t) => a + (t.cost || 0), 0);
    rec = { url, cat, meta: { error: String(e.message).slice(0, 300), tries }, probe: null, static: code === 'BROWSER_UNAVAILABLE', error: { code, message: String(e.message).slice(0, 300) } };
  }
  fs.writeFileSync(path.join(out, `${d}.json`), JSON.stringify(rec));
  const status = rec.probe ? `ok v${rec.probe.v}` : rec.static ? 'STATIC' : `FAIL ${rec.error.code}`;
  codes[rec.probe ? 'ok' : rec.error.code] = (codes[rec.probe ? 'ok' : rec.error.code] || 0) + 1;
  say(`${++done}/${todo.length} ${d} ${status} ${((Date.now() - t0) / 1000).toFixed(1)}s${rec.meta.super ? ' super' : ''}${rec.probe?.warnings?.length ? ' warn ' + rec.probe.warnings.map(w => w.code).join(',') : ''}`);
}
const queue = [...todo];
await Promise.all(Array.from({ length: conc }, async () => { while (queue.length) await one(queue.shift()); }));
say(`${new Date().toISOString()} finished: credits ${credits}, outcomes ${JSON.stringify(codes)}`);
log.end();
