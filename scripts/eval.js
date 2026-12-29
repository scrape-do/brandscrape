// Scoreboard: the scorer against the truth table on the recorded fixtures. No network, no credits.
//   npm run eval
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { score } from '../src/score/index.js';
import { dE, isNeutral } from '../src/color.js';
import { TRUTH } from '../test/truth.js';

// FIXTURES=<folder> scores another set of recorded probes (a re-recording with a newer probe, say)
const dir = process.env.FIXTURES ? pathToFileURL(path.resolve(process.env.FIXTURES) + path.sep) : new URL('../test/fixtures/', import.meta.url);
/** right = within ΔE 0.06 of the expected (or an accepted alternative); a monochrome site accepts any near-black/neutral answer */
export function judgePrimary(site, primary) {
  const t = TRUTH[site];
  if (!t) return null;
  const ok = [t.primary, ...(t.alt || [])].some(h => dE(h, primary) < 0.06);
  return ok || (t.mono && isNeutral(primary) && dE(primary, t.primary) < 0.25);
}

export function scoreboard() {
  const rows = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const site = f.replace(/\.json$/, '');
    if (!TRUTH[site]) continue;
    const { url, probe } = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    const b = score(probe, url);
    rows.push({ site, held: !!TRUTH[site].held, expected: TRUTH[site].primary, got: b.colors.primary, ok: judgePrimary(site, b.colors.primary), why: b.evidence.primary[0] || '' });
  }
  return rows;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('eval.js')) {
  const rows = scoreboard();
  for (const set of [false, true]) {
    const r = rows.filter(x => x.held === set);
    console.log(`\n${set ? 'HELD OUT (quote this one)' : 'TUNED ON'}: ${r.filter(x => x.ok).length}/${r.length}`);
    for (const x of r) console.log(`  ${x.ok ? 'ok ' : 'MISS'} ${x.site.padEnd(16)} expected ${x.expected}  got ${x.got}   ${x.why}`);
  }
}
