// Capture a domain set with brandscrape (probe + full-page screenshot from the same visit, US geo), from a code root
// (default: this checkout; pass a frozen copy with --code to measure a fixed version).
//   node bench/compare/capture.mjs --set bench-out/sets/C.json --out bench-out/C [--code <brandscrape root>] [--conc 6]
// Writes the record bench/audit.mjs reads ({url, cat, meta, probe, static}, <domain>.png). With a code root that has the
// public capture() (library 0.2+) it is called with its defaults (static fallback on) and the record is mapped to that
// shape; else runProbe(). Two additions: when Scrape.do serves the page without a browser, the HTML is kept and turned into
// the static probe the library would score (`staticProbe`, read by outputs.mjs; the checker ignores it), and every
// record carries the wall-clock latency of the whole runProbe call (`wallMs`). Resumable: skips domains already saved.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CODE = arg('--code', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SET = arg('--set'), OUT = arg('--out'), CONC = Number(arg('--conc', 6));
if (!SET || !OUT) throw new Error('--set and --out are required');
// the code's public capture() when it has one (library 0.2+: static fallback on, as a user would run it), else the
// older path (runProbe + staticProbe)
const lib = await import(pathToFileURL(path.join(CODE, 'src/index.js')).href);
const { runProbe } = await import(pathToFileURL(path.join(CODE, 'src/scrapedo.js')).href);
const { staticProbe } = await import(pathToFileURL(path.join(CODE, 'src/static.js')).href);
const API = typeof lib.capture === 'function' ? 'capture' : 'runProbe';

// token: $SCRAPEDO_TOKEN / $SCRAPE_DO_TOKEN, else the .env file at $BRANDSCRAPE_ENV (default ./.env), parsed, never printed
const ENV = process.env.BRANDSCRAPE_ENV || '.env';
process.env.SCRAPEDO_TOKEN ||= process.env.SCRAPE_DO_TOKEN || '';
if (!process.env.SCRAPEDO_TOKEN) for (const l of fs.readFileSync(ENV, 'utf8').split(/\r?\n/)) { const m = l.match(/^SCRAPE_DO_TOKEN=(.*)$/); if (m) process.env.SCRAPEDO_TOKEN = m[1].trim().replace(/^["']|["']$/g, ''); }

const { categories } = JSON.parse(fs.readFileSync(SET, 'utf8'));
const list = Object.entries(categories).flatMap(([cat, ds]) => ds.map(d => ({ d, cat })));
fs.mkdirSync(OUT, { recursive: true });
const log = fs.createWriteStream(path.join(OUT, '_capture.log'), { flags: 'a' });
const say = s => { console.log(s); log.write(s + '\n'); };
const todo = list.filter(x => !fs.existsSync(path.join(OUT, `${x.d}.json`)));
say(`${new Date().toISOString()} ${path.basename(SET)}: ${list.length} domains, ${todo.length} to capture, concurrency ${CONC}, code ${CODE} (${API})`);
let credits = 0, done = 0;
async function one({ d, cat }) {
  const url = `https://${d}/`;
  const t0 = Date.now();
  try {
    let rec, shot = null, status;
    if (API === 'capture') {
      try {
        const cap = await lib.capture(url, { token: process.env.SCRAPEDO_TOKEN, geoCode: 'us', screenshot: 'full' });
        const meta = { ...cap.meta, warnings: cap.warnings, url: cap.finalUrl };
        rec = cap.source === 'browser'
          ? { url, cat, meta, probe: cap.probe, static: false, wallMs: Date.now() - t0, api: API }
          : { url, cat, meta, probe: null, static: true, staticProbe: cap.probe, wallMs: Date.now() - t0, api: API };
        shot = cap.screenshot; status = cap.source === 'browser' ? 'ok v' + cap.probe.v : 'STATIC';
        credits += meta.credits ?? 0;
      } catch (e) {
        const tries = Array.isArray(e?.details?.tries) ? e.details.tries : [];
        const c = tries.reduce((a, t) => a + (t.cost || 0), 0); credits += c;
        rec = { url, cat, meta: { error: String(e.message || e).slice(0, 300), tries, credits: c }, probe: null, static: false, error: { code: e.code || 'UNEXPECTED', message: String(e.message || e).slice(0, 300) }, wallMs: Date.now() - t0, api: API };
        status = 'FAIL ' + (e.code || 'UNEXPECTED');
      }
    } else {
      const r = await runProbe(url, { geoCode: 'us', screenshot: 'full' });
      credits += r.meta?.credits ?? r.meta?.cost ?? 0;
      rec = { url, cat, meta: r.meta, probe: r.probe || null, static: !r.probe && !!r.html, wallMs: Date.now() - t0, api: API };
      if (!r.probe && r.html) {
        try { rec.staticProbe = await staticProbe(r.html, r.meta?.url || url, {}); } catch (e) { rec.staticError = String(e).slice(0, 200); }
        fs.writeFileSync(path.join(OUT, `${d}.html`), r.html);
      }
      shot = r.screenshot; status = r.probe ? 'ok v' + r.probe.v : r.html ? 'STATIC' : 'FAIL';
    }
    fs.writeFileSync(path.join(OUT, `${d}.json`), JSON.stringify(rec));
    if (shot) fs.writeFileSync(path.join(OUT, `${d}.png`), Buffer.from(shot, 'base64'));
    say(`${++done}/${todo.length} ${d} ${status} status ${rec.meta?.status} credits ${rec.meta?.credits ?? rec.meta?.cost} ${(rec.wallMs / 1000).toFixed(1)}s${rec.meta?.super ? ' super' : ''}${rec.meta?.error ? ' err ' + String(rec.meta.error).slice(0, 120) : ''}`);
  } catch (e) {
    fs.writeFileSync(path.join(OUT, `${d}.json`), JSON.stringify({ url, cat, meta: { error: String(e).slice(0, 300) }, probe: null, wallMs: Date.now() - t0 }));
    say(`${++done}/${todo.length} ${d} ERROR ${String(e).slice(0, 160)}`);
  }
}
const queue = [...todo];
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length) await one(queue.shift()); }));
say(`${new Date().toISOString()} finished, credits ${credits}`);
log.end();
