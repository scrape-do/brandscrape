// Cost and size numbers from recorded captures. No network, no credits.
//   node bench/measure.mjs <capture dir>[,<capture dir>...] [--brands <out dir>] [--runs 3] [--json <file>]
// A capture is {url, meta, probe} (bench/capture.mjs output, test/fixtures). For every capture with a probe it
// reports: scoring CPU time (score() alone, and score + every exporter), the probe payload size, the in-page probe
// time (probe.timing, v7) and the end-to-end request time (meta.ms and meta.tries[0].ms). --brands writes each
// brand.json (the same object `brandscrape --from-probe <capture> --json` prints) for the schema work.
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { score, toDesignMd, toDtcg, toCss, toHtml } from '../src/index.js';
import { toPreview } from '../src/export/index.js';
import { probeSource } from '../src/probe/index.js';
import { buildScrapeDoRequest } from '../src/probe-asset.js';

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const dirs = (argv[0] || '').split(',').filter(Boolean);
if (!dirs.length || argv[0].startsWith('--')) { console.error('usage: node bench/measure.mjs <capture dir>[,<dir>...] [--brands <dir>] [--runs 3] [--json <file>]'); process.exit(2); }
const brandsDir = opt('--brands');
const runs = Number(opt('--runs') || 3);

const q = (a, p) => { const s = a.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const stat = a => ({ n: a.filter(v => typeof v === 'number').length, median: q(a, 0.5), p90: q(a, 0.9), max: q(a, 1) });
const median = a => q(a, 0.5);

/** Median wall time of fn over `runs` runs, after one warm-up run (single-threaded, so wall = CPU here). */
function time(fn) {
  fn();
  const t = [];
  for (let i = 0; i < runs; i++) { const t0 = performance.now(); fn(); t.push(performance.now() - t0); }
  return median(t);
}

const rows = [];
for (const dir of dirs) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_') && f !== 'audit.json');
  for (const f of files) {
    let rec;
    try { rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    const P = rec.probe;
    const m = rec.meta || {};
    const row = { set: path.basename(dir), domain: f.replace(/\.json$/, ''), probe: !!P, v: P?.v ?? null, metaMs: m.ms ?? null, firstMs: m.tries?.[0]?.ms ?? null, tries: m.tries?.length ?? null, credits: m.credits ?? m.cost ?? null };
    if (P) {
      row.probeBytes = Buffer.byteLength(JSON.stringify(P));
      row.probeMs = P.timing?.total ?? null;
      for (const k of ['content', 'unblock', 'settled', 'measured', 'light', 'structure', 'blocks']) if (P.timing?.[k] != null) row['t_' + k] = P.timing[k];
      const url = rec.url || P.url;
      try {
        let b;
        row.scoreMs = time(() => { b = score(P, url, { scrapedo: m }); });
        row.exportMs = time(() => { toDesignMd(b); toDtcg(b); toCss(b); toHtml(b); toPreview(b); });
        row.brandBytes = Buffer.byteLength(JSON.stringify(b));
        if (brandsDir) {
          const out = path.join(brandsDir, row.set);
          fs.mkdirSync(out, { recursive: true });
          const warnings = [...(P.warnings || []), ...(m.warnings || [])];
          fs.writeFileSync(path.join(out, f), JSON.stringify(warnings.length ? { ...b, meta: { ...b.meta, warnings } } : b));
        }
      } catch (e) { row.scoreError = String(e.message || e).slice(0, 160); }
    }
    rows.push(row);
  }
}

const probes = rows.filter(r => r.probe);
const req = buildScrapeDoRequest('https://www.example.com/', { token: 'x'.repeat(32), screenshot: 'full', geoCode: 'us' });
const summary = {
  captures: rows.length,
  withProbe: probes.length,
  scoreErrors: rows.filter(r => r.scoreError).map(r => `${r.set}/${r.domain}: ${r.scoreError}`),
  scoreMs: stat(probes.map(r => r.scoreMs)),
  scorePlusExportsMs: stat(probes.map(r => r.scoreMs + r.exportMs)),
  probeBytes: stat(probes.map(r => r.probeBytes)),
  brandBytes: stat(probes.map(r => r.brandBytes)),
  probeInPageMs: stat(probes.map(r => r.probeMs)),
  probePhasesMedianMs: Object.fromEntries(['content', 'unblock', 'settled', 'measured', 'light', 'structure', 'blocks'].map(k => [k, median(probes.map(r => r['t_' + k]))])),
  requestMs: stat(rows.map(r => r.metaMs)),
  firstTryMs: stat(rows.map(r => r.firstMs)),
  requestUrl: { probeSourceChars: probeSource({ url: 'https://www.example.com/', width: 1440, budget: 30000 }).length, requestUrlChars: req.length, cap: 131000 },
};
console.log(JSON.stringify(summary, null, 2));
const jf = opt('--json');
if (jf) fs.writeFileSync(jf, JSON.stringify({ summary, rows }, null, 1));
