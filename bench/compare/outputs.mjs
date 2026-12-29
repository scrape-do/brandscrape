// brandscrape outputs for recorded captures, from a code root (default: this checkout).
//   node bench/compare/outputs.mjs --captures <dir or file list a.json,b.json> --out <dir> [--code <brandscrape root>]
// A browser capture goes through the CLI exactly as a user would replay it: `brandscrape --from-probe <capture> --out
// <out>/<domain>`. A static capture (Scrape.do served the page without a browser; capture.mjs kept the static probe) is
// scored the way the library's brandscrape() does it: score(staticProbe, url, {source: 'static'}) with the warnings,
// then writeAll. Writes <out>/<domain>/brand.json, DESIGN.md, tokens.json, ... and <out>/_outputs.json (what happened).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CODE = arg('--code', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')), OUT = arg('--out'), CAP = arg('--captures');
if (!OUT || !CAP) throw new Error('--captures and --out are required');
const files = fs.existsSync(CAP) && fs.statSync(CAP).isDirectory()
  ? fs.readdirSync(CAP).filter(f => f.endsWith('.json') && !f.startsWith('_') && f !== 'audit.json').map(f => path.join(CAP, f))
  : CAP.split(',');
const { score, writeAll } = await import(pathToFileURL(path.join(CODE, 'src/index.js')).href);
fs.mkdirSync(OUT, { recursive: true });
const report = [];
for (const f of files) {
  const domain = path.basename(f, '.json'), dir = path.join(OUT, domain);
  const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
  const t0 = Date.now();
  try {
    if (rec.probe) {
      execFileSync(process.execPath, [path.join(CODE, 'bin/brandscrape.js'), '--from-probe', f, '--out', dir], { stdio: 'pipe' });
      report.push({ domain, source: 'browser', ok: true, ms: Date.now() - t0 });
    } else if (rec.staticProbe) {
      let b = score(rec.staticProbe, rec.meta?.url || rec.url, { source: 'static', scrapedo: rec.meta });
      const warnings = [...(rec.staticProbe.warnings || []), ...(rec.meta?.warnings || [])];
      if (warnings.length) b = { ...b, meta: { ...b.meta, warnings } };
      await writeAll(b, dir, { downloadLogo: false });
      report.push({ domain, source: 'static', ok: true, ms: Date.now() - t0 });
    } else report.push({ domain, source: null, ok: false, error: String(rec.meta?.error || 'no capture').slice(0, 200) });
  } catch (e) { report.push({ domain, source: rec.probe ? 'browser' : 'static', ok: false, error: String(e.stderr || e.message || e).slice(0, 300) }); }
}
fs.writeFileSync(path.join(OUT, '_outputs.json'), JSON.stringify(report, null, 1));
console.log(`outputs: ${report.filter(r => r.ok).length} of ${report.length} (browser ${report.filter(r => r.ok && r.source === 'browser').length}, static ${report.filter(r => r.ok && r.source === 'static').length}); failed: ${report.filter(r => !r.ok).map(r => r.domain).join(' ') || 'none'}`);
