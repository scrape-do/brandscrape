// Build the fresh domain sets C, D, E, F from pool-candidates.json.
//   node bench/compare/pool.mjs check  [--out <dir>] [--scale <dir>]   direct GET of every candidate (no Scrape.do)
//   node bench/compare/pool.mjs select --seed <n> [--drop drop.json] [--out ...]
// check writes <out>/check.json; select picks 80 eligible domains per category in a seeded shuffle order and
// splits them C = 0-19, D = 20-39, E = 40-59, F = 60-79 of each category. C goes to <scale>/sets/C.json,
// D/E/F to <scale>/heldout/{D,E,F}.json with their sha256 in HASHES.txt.
// <scale> is --scale, else $BRANDSCRAPE_BENCH_DIR, else ./bench-out; <out> is --out, else <scale>/pool.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SCALE = arg('--scale', process.env.BRANDSCRAPE_BENCH_DIR || 'bench-out');
const OUT = arg('--out', path.join(SCALE, 'pool'));
const cand = JSON.parse(fs.readFileSync(path.join(HERE, 'pool-candidates.json'), 'utf8')).categories;
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
function get(url, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http:') ? http : https;
    const req = mod.get(url, { maxHeaderSize: 1 << 20, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'en-US,en;q=0.9', 'accept-encoding': 'gzip, deflate, br' } }, res => {
      const enc = String(res.headers['content-encoding'] || '');
      const body = /\bbr\b/.test(enc) ? res.pipe(zlib.createBrotliDecompress()) : /gzip/.test(enc) ? res.pipe(zlib.createGunzip()) : /deflate/.test(enc) ? res.pipe(zlib.createInflate()) : res;
      const chunks = []; let n = 0, done = false;
      const fin = () => { if (!done) { done = true; resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }); } };
      // stop reading after ~600 KB (enough for the title and a parking check); the decoder flushes what it has
      body.on('data', c => { chunks.push(c); n += c.length; if (n > 600000) { res.unpipe?.(); fin(); req.destroy(); } });
      body.on('error', fin);
      body.on('end', fin);
      res.on('close', () => setTimeout(fin, 1500));
    });
    req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

// follow redirects by hand so the chain is recorded
async function visit(url) {
  const chain = [];
  let u = url;
  for (let i = 0; i < 10; i++) {
    const r = await get(u);
    chain.push(`${r.status} ${u}`);
    if (r.status >= 300 && r.status < 400 && r.headers.location) { u = new URL(r.headers.location, u).href; continue; }
    // a meta refresh to another page counts as a redirect
    const mr = /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["']?\d+\s*;\s*url=([^"'>\s]+)/i.exec(r.text.slice(0, 20000));
    if (mr && r.text.length < 20000) { u = new URL(mr[1], u).href; continue; }
    return { status: r.status, finalUrl: u, chain, text: r.text };
  }
  throw new Error('too many redirects');
}

const PARK_HOST = /(^|\.)(sedo\.com|dan\.com|afternic\.com|hugedomains\.com|bodis\.com|parkingcrew\.net|above\.com|buydomains\.com|domainmarket\.com|undeveloped\.com|sav\.com|atom\.com|squadhelp\.com|perfectdomain\.com)$/i;
const PARK_TEXT = /this domain (is|may be) for sale|buy this domain|domain (name )?is for sale|domain is parked|parked (free|domain)|domain parking|is available for purchase|make an offer on this domain|inquire about this domain|hugedomains|sedoparking|parkingcrew|bodis\.com/i;
const reg = h => h.replace(/^www\./, '').split('.').slice(-2).join('.');
const title = t => (/<title[^>]*>([^<]*)<\/title>/i.exec(t)?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 120);
const lang = t => /<html[^>]*\blang=["']?([a-zA-Z-]+)/i.exec(t)?.[1] || null;

async function check(domain) {
  const t0 = Date.now();
  const tries = [`https://${domain}/`, `https://www.${domain}/`, `http://${domain}/`];
  let last = null;
  for (const u of tries) {
    try {
      const r = await visit(u);
      const host = new URL(r.finalUrl).hostname;
      const parked = PARK_HOST.test(host) || (PARK_TEXT.test(r.text) && r.text.length < 120000);
      return { domain, alive: true, parked, status: r.status, finalUrl: r.finalUrl, crossDomain: reg(host) !== reg(domain), title: title(r.text), lang: lang(r.text), bytes: r.text.length, chain: r.chain, tried: u, ms: Date.now() - t0 };
    } catch (e) { last = `${u}: ${e.code || ''} ${e.message}`.trim(); }
  }
  return { domain, alive: false, parked: false, error: last, ms: Date.now() - t0 };
}

if (process.argv[2] === 'check') {
  const file = path.join(OUT, 'check.json');
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = Object.entries(cand).flatMap(([cat, ds]) => ds.map(d => ({ d, cat }))).filter(x => !prev[x.d] || process.argv.includes('--recheck') && !prev[x.d].alive);
  console.log(`${todo.length} to check`);
  const q = [...todo]; let n = 0;
  await Promise.all(Array.from({ length: 24 }, async () => {
    while (q.length) {
      const { d, cat } = q.shift();
      const r = await check(d); r.cat = cat; r.checkedAt = new Date().toISOString();
      prev[d] = r;
      if (++n % 50 === 0) { fs.writeFileSync(file, JSON.stringify(prev, null, 1)); console.log(n); }
    }
  }));
  fs.writeFileSync(file, JSON.stringify(prev, null, 1));
  const all = Object.values(prev);
  console.log(`alive ${all.filter(r => r.alive && !r.parked).length} · parked ${all.filter(r => r.parked).length} · dead ${all.filter(r => !r.alive).length}`);
  for (const r of all.filter(r => !r.alive || r.parked)) console.log('X', r.cat, r.domain, r.parked ? 'PARKED ' + r.finalUrl : r.error);
  for (const r of all.filter(r => r.alive && r.crossDomain)) console.log('>', r.cat, r.domain, '->', r.finalUrl, r.status, '|', r.title);
  for (const r of all.filter(r => r.alive && !r.parked && r.status >= 400)) console.log('!', r.cat, r.domain, r.status, '|', r.title);
}

// seeded shuffle (mulberry32 + Fisher-Yates)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

if (process.argv[2] === 'select') {
  const seed = Number(arg('--seed'));
  if (!Number.isFinite(seed)) throw new Error('--seed <n> is required');
  const checked = JSON.parse(fs.readFileSync(path.join(OUT, 'check.json'), 'utf8'));
  const dropFile = arg('--drop');
  const drop = dropFile ? JSON.parse(fs.readFileSync(dropFile, 'utf8')) : {};
  const sets = { C: {}, D: {}, E: {}, F: {} };
  const r = rng(seed);
  for (const [cat, ds] of Object.entries(cand)) {
    const ok = ds.filter(d => checked[d]?.alive && !checked[d].parked && !drop[d]);
    if (ok.length < 80) throw new Error(`${cat}: only ${ok.length} eligible`);
    const order = shuffle(ok, r).slice(0, 80);
    ['C', 'D', 'E', 'F'].forEach((s, i) => { sets[s][cat] = order.slice(i * 20, i * 20 + 20); });
  }
  const meta = s => ({ set: s, created: new Date().toISOString(), seed, note: `80 per category from bench/compare/pool-candidates.json (direct-GET checked ${path.join(OUT, 'check.json')}), seeded shuffle, positions ${'CDEF'.indexOf(s) * 20}-${'CDEF'.indexOf(s) * 20 + 19} of each category`, categories: sets[s] });
  fs.mkdirSync(path.join(SCALE, 'sets'), { recursive: true }); fs.mkdirSync(path.join(SCALE, 'heldout'), { recursive: true });
  const hashes = {};
  for (const s of ['C', 'D', 'E', 'F']) {
    const file = s === 'C' ? path.join(SCALE, 'sets', 'C.json') : path.join(SCALE, 'heldout', `${s}.json`);
    if (fs.existsSync(file) && !process.argv.includes('--force')) throw new Error(`${file} exists; refusing to overwrite`);
    const body = JSON.stringify(meta(s), null, 1) + '\n';
    fs.writeFileSync(file, body);
    hashes[s] = crypto.createHash('sha256').update(body).digest('hex');
  }
  fs.writeFileSync(path.join(SCALE, 'heldout', 'HASHES.txt'), ['D', 'E', 'F'].map(s => `${hashes[s]}  ${s}.json`).join('\n') + `\n# C ${hashes.C}  ../sets/C.json\n# seed ${seed}, written ${new Date().toISOString()}\n`);
  console.log(`seed ${seed}`); for (const s of 'CDEF') console.log(s, hashes[s]);
  console.log('C per category', Object.fromEntries(Object.entries(sets.C).map(([k, v]) => [k, v.length])));
}
