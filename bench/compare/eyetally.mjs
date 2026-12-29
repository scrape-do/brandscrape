// Tally filled eye-check sheets (card, site, grade, note; grades right | flawed | broken, per EYECHECK.txt).
//   node bench/compare/eyetally.mjs sheet1.csv [sheet2.csv ...]
// Per sheet and pooled: counts, the right-rate with a 95% Wilson interval, and that rate per 20 (the bar is >= 18 of
// 20). With several sheets a site's grade is the majority, ties going to the worse grade; agreement is reported.
import fs from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node eyetally.mjs sheet.csv [...]'); process.exit(2); }
const RANK = { right: 0, flawed: 1, broken: 2 };
function parse(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function wilson(k, n, z = 1.96) { if (!n) return [NaN, NaN]; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; }
const line = (name, grades) => {
  const n = grades.length, k = grades.filter(g => g === 'right').length, [lo, hi] = wilson(k, n);
  const c = g => grades.filter(x => x === g).length;
  return `${name.padEnd(28)} right ${c('right')}  flawed ${c('flawed')}  broken ${c('broken')}  of ${n}  right-rate ${(100 * k / n).toFixed(0)}% (95% CI ${(100 * lo).toFixed(0)}-${(100 * hi).toFixed(0)}%)  = ${(20 * k / n).toFixed(1)} of 20`;
};
const bySite = {}; const bad = [];
for (const f of files) {
  const rows = parse(fs.readFileSync(f, 'utf8')); const head = rows.shift().map(h => h.trim().toLowerCase());
  const si = head.indexOf('site'), gi = head.indexOf('grade');
  const gs = [];
  for (const r of rows) {
    const g = (r[gi] || '').trim().toLowerCase(); if (!g) continue;
    if (!(g in RANK)) { bad.push(`${f}: ${r[si]} "${g}"`); continue; }
    gs.push(g); (bySite[r[si].trim()] ||= []).push(g);
  }
  console.log(line(f.split(/[\\/]/).pop(), gs));
}
if (files.length > 1) {
  const sites = Object.values(bySite);
  const multi = sites.filter(g => g.length > 1);
  const agree = multi.filter(g => g.every(x => x === g[0])).length;
  const maj = sites.map(g => { const c = {}; for (const x of g) c[x] = (c[x] || 0) + 1; const top = Math.max(...Object.values(c)); return Object.keys(c).filter(x => c[x] === top).sort((a, b) => RANK[b] - RANK[a])[0]; });
  console.log(line('pooled (majority per site)', maj));
  if (multi.length) console.log(`agreement on ${multi.length} sites graded more than once: ${agree} exact (${(100 * agree / multi.length).toFixed(0)}%)`);
}
if (bad.length) console.log(`skipped ${bad.length} cells with an unknown grade: ${bad.slice(0, 10).join('; ')}`);
