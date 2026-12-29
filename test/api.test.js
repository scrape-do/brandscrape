// The public API: capture/score/brandscrape, runners, typed errors, the warning catalogue, the probe asset.
// No network: the Scrape.do transport is stubbed, recorded probes come from test/fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  brandscrape, capture, score, checkProbe, BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS,
  scrapeDoRunner, buildScrapeDoRequest, runProbe, PROBE_VERSION,
} from '../src/index.js';
import { score as scoreCore } from '../src/score/index.js';
import { codeOfRun } from '../src/errors.js';

const fixture = name => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const reply = (status, body, cost = '5') => ({ status, headers: new Map([['scrape.do-request-cost', cost]]), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const browserOk = probe => reply(200, { statusCode: 200, actionResults: [{ action: 'Wait', success: true }, { action: 'Execute', success: true, response: probe }] });
const stub = fn => { const calls = []; const f = async u => { calls.push(String(u)); return fn(new URL(u).searchParams, calls.length); }; f.calls = calls; return f; };
const code = async (p, want) => { await assert.rejects(p, e => { assert.ok(isBrandscrapeError(e), `BrandscrapeError, got ${e && e.stack}`); assert.equal(e.code, want, e.message); return true; }); };

const notion = fixture('notion.com');

test('capture returns the probe, the warnings of probe and client, and what the runner reported', async () => {
  const probe = { ...notion.probe, v: 7, warnings: [{ code: 'consent_left', msg: '"Accept" at y 820' }] };
  const fetch = stub(() => browserOk(probe));
  const cap = await capture('notion.com', { token: 't', fetch });
  assert.equal(cap.url, 'https://notion.com');
  assert.equal(cap.source, 'browser');
  assert.deepEqual(cap.probe, probe);
  assert.deepEqual(cap.warnings.map(w => w.code), ['consent_left']);
  assert.equal(cap.meta.runner, 'scrapedo');
  assert.equal(cap.meta.credits, 5);
  assert.equal(cap.screenshot, null);
  assert.equal(fetch.calls.length, 1);
  assert.match(fetch.calls[0], /render=true/);
});

test('capture analyses the HTML when the browser is dropped, and fallback: "none" refuses instead', async () => {
  const html = '<html><head><title>Acme</title><style>body{background:#FFFDF8;color:#111}.btn-primary{background:#E4572E}</style></head><body><a class="btn btn-primary" href="/go">Go</a></body></html>';
  const dropped = () => stub(() => reply(200, { statusCode: 200, content: html }, '5'));
  const cap = await capture('https://acme.test/', { token: 't', fetch: dropped() });
  assert.equal(cap.source, 'static');
  assert.equal(cap.probe.v, 'static');
  assert.ok(cap.warnings.some(w => w.code === 'static'));
  const b = score(cap.probe, { url: cap.url, meta: cap.meta, warnings: cap.warnings });
  assert.equal(b.meta.source, 'static', 'source follows the probe');
  await code(capture('https://acme.test/', { token: 't', fetch: dropped(), fallback: 'none' }), 'BROWSER_UNAVAILABLE');
});

test('failed runs map to stable error codes', async () => {
  const cases = [
    [reply(401, { StatusCode: 401, Message: ['Unauthorized'] }, null), 'AUTH_FAILED'],
    [reply(429, { StatusCode: 429, Message: ['Too many concurrent requests'] }, null), 'RATE_LIMITED'],
    [reply(400, { StatusCode: 400, Message: ['The target URL is not allowed for scraping.'] }, null), 'DOMAIN_REFUSED'],
    [reply(404, 'not found', null), 'PAGE_UNREACHABLE'],
  ];
  for (const [res, want] of cases) await code(capture('https://www.x-test.com/', { token: 't', fetch: stub(() => res) }), want);
  // 502 "not charged" on the URL and on its www. retry, and no HTML either: the page is unreachable, retryable
  const down = stub(q => (q.has('playWithBrowser') ? reply(502, { StatusCode: 502, Message: ['Request failed and not charged. Please try again.'] }, null) : reply(502, 'bad gateway', null)));
  await assert.rejects(capture('https://x-test.com/', { token: 't', fetch: down }), e => e.code === 'PAGE_UNREACHABLE' && e.retryable === true && e.details.tries.length >= 2);
  const offline = stub(() => { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }); });
  await code(capture('https://www.x-test.com/', { token: 't', fetch: offline }), 'NETWORK');
});

test('codeOfRun reads the client record, most specific cause first', () => {
  assert.equal(codeOfRun({ status: 400, error: 'You provided a private, internal or invalid hostname, which is not allowed' }), 'DOMAIN_REFUSED');
  assert.equal(codeOfRun({ status: null, error: 'network: ECONNRESET socket hang up' }), 'NETWORK');
  assert.equal(codeOfRun({ status: 200, error: 'probe failed: {"phase":"fatal"}' }), 'PROBE_FAILED');
  assert.equal(codeOfRun({ status: 431, error: 'HTTP 431' }), 'REQUEST_TOO_LARGE');
  assert.equal(codeOfRun({ tries: [{ status: 502, error: 'Request failed and not charged.' }, { status: 401, error: 'Unauthorized' }] }), 'AUTH_FAILED');
});

test('bad input fails fast with INVALID_URL, INVALID_OPTION or TOKEN_MISSING', async () => {
  await code(capture(''), 'INVALID_URL');
  await code(capture('ftp://example.com/'), 'INVALID_URL');
  await code(capture('https://example.com/', { width: 12 }), 'INVALID_OPTION');
  await code(capture('https://example.com/', { screenshot: 'huge' }), 'INVALID_OPTION');
  await code(capture('https://example.com/', { timeout: -1 }), 'INVALID_OPTION');
  await code(capture('https://example.com/', { runner: {} }), 'INVALID_OPTION');
  const saved = { a: process.env.SCRAPEDO_TOKEN, b: process.env.SCRAPE_DO_TOKEN };
  delete process.env.SCRAPEDO_TOKEN; delete process.env.SCRAPE_DO_TOKEN;
  try { await code(capture('https://example.com/', { fetch: stub(() => browserOk(notion.probe)) }), 'TOKEN_MISSING'); } finally {
    if (saved.a !== undefined) process.env.SCRAPEDO_TOKEN = saved.a;
    if (saved.b !== undefined) process.env.SCRAPE_DO_TOKEN = saved.b;
  }
});

test('an AbortSignal stops the request in flight (ABORTED), and timeout gives TIMEOUT', async () => {
  const hang = stub(() => new Promise(() => {}));
  const ac = new AbortController();
  const p = capture('https://www.x-test.com/', { token: 't', fetch: hang, signal: ac.signal });
  setTimeout(() => ac.abort(), 20);
  await code(p, 'ABORTED');
  const t0 = Date.now();
  await code(capture('https://www.x-test.com/', { token: 't', fetch: stub(() => new Promise(() => {})), timeout: 50 }), 'TIMEOUT');
  assert.ok(Date.now() - t0 < 2000, 'returned soon after the deadline');
  const done = new AbortController(); done.abort();
  await code(capture('https://www.x-test.com/', { token: 't', fetch: hang, signal: done.signal }), 'ABORTED');
});

test('a custom runner executes the probe; a runner that throws or returns junk is RUNNER_FAILED', async () => {
  const seen = [];
  const runner = { name: 'fake', run: async (req, ctx) => { seen.push({ req, signal: ctx.signal }); return { probe: notion.probe, html: null, screenshot: null, meta: { ms: 1, credits: 0 } }; } };
  const cap = await capture('https://www.notion.com/', { runner, width: 1280, screenshot: 'full' });
  assert.equal(cap.meta.runner, 'fake');
  assert.deepEqual(seen[0].req, { url: 'https://www.notion.com/', width: 1280, height: 900, budget: 30000, wait: 1500, screenshot: 'full', probeVersion: PROBE_VERSION });
  assert.ok(seen[0].signal instanceof AbortSignal);
  await code(capture('https://www.notion.com/', { runner: { name: 'boom', run: async () => { throw new Error('browser crashed'); } } }), 'RUNNER_FAILED');
  await code(capture('https://www.notion.com/', { runner: { name: 'junk', run: async () => 42 } }), 'RUNNER_FAILED');
});

test('score: new and legacy signatures agree, output is deterministic, the probe is not mutated', () => {
  const { url, meta, probe } = fixture('dropbox.com');
  const before = JSON.stringify(probe);
  const a = score(probe, { url, meta });
  const b = score(probe, url, { scrapedo: meta });
  assert.deepEqual(a, b, 'a probe with no warnings scores the same either way');
  assert.deepEqual(b, scoreCore(probe, url, { scrapedo: meta }), 'the legacy form is the scorer itself');
  assert.equal(JSON.stringify(score(probe, { url, meta })), JSON.stringify(a), 'same payload, same bytes');
  assert.equal(JSON.stringify(probe), before, 'probe untouched');
  const w = score({ ...probe, warnings: [{ code: 'narrow_viewport', msg: 'x' }] }, { url, meta: { ...meta, warnings: [{ code: 'url_changed', msg: 'y' }] } });
  assert.deepEqual(w.meta.warnings.map(x => x.code), ['narrow_viewport', 'url_changed']);
});

test('checkProbe rejects what score() cannot read', () => {
  const P = notion.probe;
  assert.equal(checkProbe(P), P);
  const bad = (p, want) => assert.throws(() => score(p, { url: 'https://x.test/' }), e => e instanceof BrandscrapeError && e.code === want);
  bad(null, 'PROBE_INVALID');
  bad([], 'PROBE_INVALID');
  bad({ v: 7, partial: true, errors: [{ phase: 'fatal', error: 'x' }] }, 'PROBE_INVALID');
  bad({ ...P, v: PROBE_VERSION + 1 }, 'PROBE_UNSUPPORTED');
  bad({ ...P, v: 5 }, 'PROBE_UNSUPPORTED');
  bad({ ...P, rendered: undefined }, 'PROBE_INVALID');
});

test('brandscrape() = capture() + score(), and keeps its old result fields', async () => {
  const fetch = stub(() => browserOk({ ...notion.probe, warnings: [] }));
  const r = await brandscrape('https://www.notion.com/', { token: 't', fetch });
  assert.deepEqual(Object.keys(r).sort(), ['brand', 'capture', 'probe', 'screenshot', 'warnings']);
  assert.equal(r.brand.meta.scrapedo.runner, 'scrapedo');
  assert.equal(r.brand.brandName, score(notion.probe, { url: 'https://www.notion.com/' }).brandName);
  assert.equal(r.capture.probe, r.probe);
});

test('buildScrapeDoRequest is the request runProbe sends', async () => {
  for (const o of [{}, { screenshot: 'full', geoCode: 'us' }, { superProxy: true, screenshot: 'viewport', width: 1280, height: 800, budget: 20000, wait: 2500, requestTimeout: 90000 }]) {
    const fetch = stub(() => browserOk({ v: 7, vw: o.width || 1440, url: 'https://www.example.com/', warnings: [] }));
    await runProbe('https://www.example.com/', { token: 'tok', fetch, ...o, timeout: o.requestTimeout });
    const built = buildScrapeDoRequest('https://www.example.com/', { token: 'tok', ...o });
    assert.equal(built.url, fetch.calls[0], JSON.stringify(o));
    assert.equal(built.length, fetch.calls[0].length);
    assert.ok(built.fits);
  }
  const anon = buildScrapeDoRequest('https://www.example.com/');
  assert.equal(anon.params.token, undefined, 'no token, no token parameter');
  assert.equal(JSON.parse(anon.params.playWithBrowser)[1].Action, 'Execute');
});

test('concurrent captures share no state', async () => {
  const fetch = stub(q => new Promise(r => setTimeout(() => r(browserOk({ ...notion.probe, url: q.get('url') })), q.get('token') === 'a' ? 30 : 5)));
  const [a, b] = await Promise.all([capture('https://a.example.com/', { token: 'a', fetch }), capture('https://b.example.com/', { token: 'b', fetch })]);
  assert.equal(a.finalUrl, 'https://a.example.com/');
  assert.equal(b.finalUrl, 'https://b.example.com/');
});

test('every warning code the code can emit is in the WARNINGS catalogue', () => {
  const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const emitted = new Set([
    ...[...read('../src/probe/browser.js').matchAll(/\bwarn\(\s*'([a-z_]+)'/g)].map(m => m[1]),
    ...[...read('../src/probe/browser.js').matchAll(/\bwarn\([^)]*\?\s*'([a-z_]+)'\s*:\s*'([a-z_]+)'/g)].flatMap(m => [m[1], m[2]]),
    ...[...read('../src/scrapedo.js').matchAll(/code:\s*'([a-z_]+)'/g)].map(m => m[1]),
    ...[...read('../src/index.js').matchAll(/code:\s*'([a-z_]+)'/g)].map(m => m[1]),
  ]);
  assert.ok(emitted.size >= 10, `found ${emitted.size} codes: the scan itself works`);
  const missing = [...emitted].filter(c => !WARNINGS[c]);
  assert.deepEqual(missing, [], `add these to WARNINGS in src/errors.js (and docs/api.md): ${missing.join(', ')}`);
  for (const [k, w] of Object.entries(WARNINGS)) assert.ok(['wrong_page', 'degraded', 'info'].includes(w.severity), k);
});

test('every error code thrown is in ERROR_CODES', () => {
  const src = ['index.js', 'errors.js', 'runner/scrapedo.js', 'runner/playwright.js'].map(f => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  const thrown = new Set([...src.matchAll(/BrandscrapeError\('([A-Z_]+)'/g), ...src.matchAll(/return '([A-Z_]+)';/g)].map(m => m[1]));
  assert.ok(thrown.size >= 10);
  assert.deepEqual([...thrown].filter(c => !ERROR_CODES[c]), []);
});

test('package subpaths resolve: brandscrape, /probe, /runners, /score, /export, the schemas', async () => {
  const main = await import('brandscrape');
  assert.equal(typeof main.capture, 'function');
  assert.equal(main.default, main.brandscrape);
  const probe = await import('brandscrape/probe');
  assert.equal(probe.PROBE_VERSION, PROBE_VERSION);
  assert.ok(fs.existsSync(probe.PROBE_FILE));
  assert.doesNotThrow(() => new Function('return ' + probe.probeSource({ url: 'https://x.test/', width: 1440, budget: 30000 })));
  const runners = await import('brandscrape/runners');
  assert.equal(typeof runners.playwrightRunner, 'function');
  assert.equal(scrapeDoRunner().name, 'scrapedo');
  assert.equal(typeof (await import('brandscrape/score')).score, 'function');
  assert.equal(typeof (await import('brandscrape/export')).writeAll, 'function');
  const { default: schema } = await import('brandscrape/schema/brand.json', { with: { type: 'json' } });
  assert.match(schema.$id, /brand/);
});
