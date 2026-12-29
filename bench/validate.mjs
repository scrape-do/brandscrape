// Validate recorded probes and brand.json files against schema/*.schema.json. No network.
//   node bench/validate.mjs probe <dir>[,<dir>...]     probes: bare payloads or {url, meta, probe} captures
//   node bench/validate.mjs brand <dir>[,<dir>...]     brand.json files (e.g. bench/measure.mjs --brands output)
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';

const [kind, dirs] = process.argv.slice(2);
if (!['probe', 'brand'].includes(kind) || !dirs) { console.error('usage: node bench/validate.mjs <probe|brand> <dir>[,<dir>...]'); process.exit(2); }
const schema = JSON.parse(fs.readFileSync(new URL(`../schema/${kind}.schema.json`, import.meta.url), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: true, strictRequired: false }).compile(schema);
const files = dirs.split(',').flatMap(d => fs.readdirSync(d, { recursive: true }).filter(f => String(f).endsWith('.json') && !path.basename(String(f)).startsWith('_') && path.basename(String(f)) !== 'audit.json').map(f => path.join(d, String(f))));
let ok = 0, bad = 0, skipped = 0;
const errs = new Map();
for (const f of files) {
  let j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (kind === 'probe' && j && 'probe' in j && 'url' in j && !('rendered' in j)) j = j.probe;
  if (!j) { skipped++; continue; }
  if (validate(j)) { ok++; continue; }
  bad++;
  for (const e of validate.errors.slice(0, 5)) { const k = `${e.instancePath.replace(/\/\d+/g, '/*')} ${e.message}`; errs.set(k, (errs.get(k) || 0) + 1); }
}
console.log(`${kind}: ${ok} valid, ${bad} invalid, ${skipped} without a payload (of ${files.length})`);
for (const [k, n] of [...errs].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${n}x ${k}`);
process.exit(bad ? 1 : 0);
