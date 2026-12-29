// Fingerprints for a freeze: the code that captures and scores (src/**/*.js) and the checker (bench/audit.mjs).
//   node bench/fingerprint.mjs            -> "code <16 hex>  checker <16 hex>"
// code = sha256 over every src/**/*.js file, sorted by path, as "<path>\0<content>\0"; checker = sha256 of
// bench/audit.mjs. Record both before a held-out run; no edits to either until it is scored.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = new URL('..', import.meta.url);
const src = path.join(root.pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'src');
const files = fs.readdirSync(src, { recursive: true }).map(String).filter(f => f.endsWith('.js')).map(f => f.split(path.sep).join('/')).sort();
const h = crypto.createHash('sha256');
for (const f of files) h.update(`src/${f}\0`).update(fs.readFileSync(path.join(src, f))).update('\0');
const audit = fs.readFileSync(new URL('./audit.mjs', import.meta.url));
const checker = crypto.createHash('sha256').update(audit).digest('hex').slice(0, 16);
console.log(`code ${h.digest('hex').slice(0, 16)}  checker ${checker}  (${files.length} source files)`);
