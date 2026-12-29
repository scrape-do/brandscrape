// Merge filled judge sheets with the key and print per-field right-rates per tool with 95% Wilson intervals.
//   node bench/compare/unblind.mjs --key bench-out/judge/KEY.json sheet1.csv [sheet2.csv ...]
// A sheet is the template from cards.py (site, field, tool1, note; a tool2 column when two tools are compared), each
// tool column graded right | close | wrong | missing.
// Rates: right / graded, and (right + close) / graded; blank cells are not graded. Several sheets (judges) are pooled,
// and each judge is also shown on its own. With two tools, pairs: per field, sites where one is right and the other
// is not.
import fs from 'node:fs';

const args = process.argv.slice(2);
const ki = args.indexOf('--key');
if (ki < 0 || args.length < 3) { console.error('usage: node unblind.mjs --key KEY.json sheet.csv [...]'); process.exit(1); }
const key = JSON.parse(fs.readFileSync(args[ki + 1], 'utf8'));
const sheets = args.filter((a, i) => i !== ki && i !== ki + 1);
const map = key.sites || key;

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const GRADES = new Set(['right', 'close', 'wrong', 'missing']);
function wilson(k, n, z = 1.96) {
  if (!n) return [NaN, NaN];
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const pct = x => Number.isFinite(x) ? (100 * x).toFixed(0).padStart(3) + '%' : '  - ';

const all = []; const problems = [];
for (const file of sheets) {
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const head = rows.shift().map(h => h.trim().toLowerCase());
  const col = k => head.indexOf(k);
  for (const r of rows) {
    const site = r[col('site')]?.trim(), field = r[col('field')]?.trim();
    const k = map[site];
    if (!k) { problems.push(`${file}: unknown site ${site}`); continue; }
    for (const slot of ['tool1', 'tool2']) {
      const g = (r[col(slot)] || '').trim().toLowerCase();
      if (!g) continue;
      if (!GRADES.has(g)) { problems.push(`${file}: ${site} ${field} ${slot} = "${g}"`); continue; }
      all.push({ judge: file, site, field, tool: k[slot], grade: g });
    }
  }
}
const tools = [...new Set(Object.values(map).flatMap(k => [k.tool1, k.tool2]).filter(Boolean))].sort();
const fields = [...new Set(all.map(x => x.field))];
function table(rows, title) {
  console.log(`\n${title}\n${'field'.padEnd(19)}${tools.map(t => `${t} right (95% CI) · right+close`.padEnd(46)).join('')}`);
  for (const f of [...fields, 'ALL']) {
    const cells = tools.map(t => {
      const g = rows.filter(x => x.tool === t && (f === 'ALL' || x.field === f));
      const n = g.length, k = g.filter(x => x.grade === 'right').length, kc = k + g.filter(x => x.grade === 'close').length;
      const [lo, hi] = wilson(k, n);
      return `${pct(k / n)} (${pct(lo)}-${pct(hi)}) n=${n} · ${pct(kc / n)}`.padEnd(46);
    });
    console.log(f.padEnd(19) + cells.join(''));
  }
}
table(all, `Pooled over ${sheets.length} sheet(s), ${new Set(all.map(x => x.site)).size} sites`);
if (sheets.length > 1) for (const s of sheets) table(all.filter(x => x.judge === s), `Judge ${s}`);
// paired: per field, sites where exactly one tool was graded right (pooled majority per site); needs two tools
if (tools.length > 1) console.log('\nPaired (per site, majority over judges): one tool right and the other not');
if (tools.length > 1) for (const f of fields) {
  const bySite = {};
  for (const x of all.filter(x => x.field === f)) ((bySite[x.site] ||= {})[x.tool] ||= []).push(x.grade === 'right');
  let a = 0, b = 0;
  for (const s of Object.values(bySite)) {
    const ok = t => (s[t] || []).filter(Boolean).length * 2 > (s[t] || []).length;
    if (ok(tools[0]) && !ok(tools[1])) a++; if (ok(tools[1]) && !ok(tools[0])) b++;
  }
  console.log(`${f.padEnd(19)}only ${tools[0]} right: ${a}   only ${tools[1]} right: ${b}`);
}
if (problems.length) console.log(`\n${problems.length} cells skipped:\n` + problems.slice(0, 20).join('\n'));
