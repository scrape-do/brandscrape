// The capture side: probe source and size, the Scrape.do client's recovery paths (stubbed), the header-tolerant GET.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { probeSource, packedProbe, packScript, MAX_REQUEST_URL, MEASURED_URL_CAP } from '../src/probe/index.js';
import { buildScrapeDoRequest, queryValue } from '../src/runner/request.js';
import { runProbe, httpGet, wwwOf } from '../src/scrapedo.js';

const reply = (status, body, cost = '5') => ({ status, headers: new Map([['scrape.do-request-cost', cost]]), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const browserOk = probe => reply(200, { statusCode: 200, actionResults: [{ action: 'Wait', success: true }, { action: 'Execute', success: true, response: probe }] });
// answers by what was asked: the target URL, and whether the browser was requested
const router = fn => { const calls = []; const f = async u => { const q = new URL(u).searchParams; const c = { url: q.get('url'), browser: q.has('playWithBrowser'), wait: q.has('playWithBrowser') ? JSON.parse(q.get('playWithBrowser'))[0].Timeout : null, raw: String(u) }; calls.push(c); return fn(c, calls); }; f.calls = calls; return f; };

test('probe source parses and carries its config; the reduced probe is the full one less its cut regions', () => {
  const src = probeSource({ url: 'https://www.example-with-a-long-name.com/some/path?x=1', width: 1440, budget: 30000 });
  assert.doesNotThrow(() => new Function('return ' + src));
  assert.match(src, /\}\)\(\{"url":"https:\/\/www\.example-with-a-long-name\.com\/some\/path\?x=1","width":1440,"budget":30000\}\)$/);
  assert.equal(probeSource(), probeSource(), 'cached');
  const lite = probeSource({ url: 'https://x.test/', width: 1440, budget: 30000 }, 'lite');
  assert.doesNotThrow(() => new Function('return ' + lite));
  assert.ok(lite.length < probeSource().length * 0.7, 'the reduced probe is much smaller');
  assert.match(lite, /const structure = null;/);
  assert.match(lite, /const B = null;/);
  assert.doesNotMatch(lite, /safe\('structure'|safe\('blocks'/, 'no page structure, no visible blocks');
  assert.doesNotMatch(probeSource(), /const structure = null|const B = null|@lite/, 'the full probe carries none of the reduced probe');
  // every line the reduced probe keeps is the full probe's (compaction joins lines, so compare statement by statement)
  const full = new Set(probeSource().split(';'));
  const extra = probeSource(undefined, 'lite').split(';').filter(x => !full.has(x) && !/^(const structure = null|const B = null)$/.test(x));
  assert.ok(extra.length <= 4, `statements only the reduced probe has: ${extra.slice(0, 4).join(' | ')}`);
});

test('the request fits under the measured cap: packed by default, lite fits, plain does not', () => {
  assert.ok(MAX_REQUEST_URL < MEASURED_URL_CAP, 'the ceiling is under the measured cap');
  const url = 'https://www.example-with-a-long-name.com/some/path?x=1';
  const o = { token: 'x'.repeat(40), screenshot: 'full', superProxy: true, geoCode: 'us', wait: 5000 };
  const packed = buildScrapeDoRequest(url, o), lite = buildScrapeDoRequest(url, { ...o, transport: 'lite' }), plain = buildScrapeDoRequest(url, { ...o, transport: 'plain' });
  assert.equal(packed.transport, 'packed');
  for (const r of [packed, lite, plain]) assert.equal(r.length, r.url.length, 'length is the URL that is sent');
  assert.ok(packed.fits && packed.length < MAX_REQUEST_URL - 15000, `packed request ${packed.length} leaves room under ${MAX_REQUEST_URL}`);
  assert.ok(lite.fits, `reduced probe request ${lite.length} fits under ${MAX_REQUEST_URL}`);
  assert.ok(!plain.fits && plain.length > MEASURED_URL_CAP, 'the plain probe is what Scrape.do now refuses');
  // the encoded value reads back as the actions JSON (what Scrape.do parses)
  for (const r of [packed, lite]) assert.equal(new URL(r.url).searchParams.get('playWithBrowser'), r.params.playWithBrowser);
});

test('queryValue escapes only what a query value must, and reads back unchanged', () => {
  const all = Array.from({ length: 127 - 32 }, (_, i) => String.fromCharCode(32 + i)).join('') + '\n\t é ğ 😀 %20 %2C +';
  const v = queryValue(all);
  assert.equal(new URLSearchParams('x=' + v).get('x'), all);
  assert.doesNotMatch(v, /%(?![0-9A-F]{2})|[&=#; "<>\\^`{|}\[\]\n]/, 'nothing a query cannot hold raw');
  assert.equal(v.split('+').length, all.split(' ').length, 'a + is only ever a space');
  assert.ok(queryValue('a(b),c:d/e?f@g$h').length === 'a(b),c:d/e?f@g$h'.length, 'RFC 3986 sub-delims stay as they are');
});

test('the packed probe unpacks to the probe itself', () => {
  const cfg = { url: 'https://x.test/', width: 1440, budget: 30000 };
  const packed = packedProbe(cfg);
  assert.doesNotThrow(() => new Function('return ' + packed));
  const b64 = /atob\("([A-Za-z0-9_-]+)"/.exec(packed)[1];
  assert.equal(zlib.gunzipSync(Buffer.from(b64, 'base64url')).toString('utf8'), probeSource(cfg));
  assert.ok(packed.length < probeSource(cfg).length / 2);
});

// the loader in a context like a page's: Node has atob, Blob, Response and DecompressionStream; a context with
// code generation from strings turned off refuses eval exactly as a CSP without 'unsafe-eval' does (EvalError)
const runLoader = (code, strings, page = { document: { documentElement: {} }, location: { href: 'https://x.test/' } }) => {
  const ctx = vm.createContext({ atob, Blob, Response, DecompressionStream, setTimeout, ...page }, { codeGeneration: { strings, wasm: false } });
  return vm.runInContext(code, ctx);
};

test('the loader runs the packed script, and returns a csp marker where eval is refused', async () => {
  const script = '(async () => ({ v: 8, sum: [1, 2, 3].reduce((a, b) => a + b, 0) }))()';
  assert.deepEqual({ ...(await runLoader(packScript(script), true)) }, { v: 8, sum: 6 });
  const blocked = await runLoader(packScript(script), false);
  assert.equal(blocked.loader, 'csp');
  assert.match(blocked.error, /disallowed|unsafe-eval|EvalError|strings/i);
  // a payload that is not gzip: the loader says so instead of throwing
  const broken = await runLoader(packScript(script).replace(/atob\("[^"]+"/, 'atob("AAAA"'), true);
  assert.equal(broken.loader, 'error');
});

test('the loader waits for a document element, and tells a failure after a navigation from a probe error', async () => {
  // no document element yet: the probe runs once there is one
  const page = { document: { documentElement: null }, location: { href: 'https://x.test/' } };
  setTimeout(() => { page.document.documentElement = {}; }, 150);
  const early = await runLoader(packScript('(async () => ({ v: 8, root: !!document.documentElement }))()'), true, page);
  assert.equal(early.root, true);
  // the probe rejects after the page left its document: a navigation marker, not an error
  const nav = { document: { documentElement: {} }, location: { href: 'https://x.test/' } };
  const leaves = "(async () => { location.href = 'https://www.x.test/'; document.documentElement = null; throw new TypeError(\"Cannot read properties of null (reading 'scrollHeight')\"); })()";
  assert.equal((await runLoader(packScript(leaves), true, nav)).loader, 'navigated');
  // the same error on an unchanged page is the probe's own: the Execute action fails with it
  await assert.rejects(runLoader(packScript('(async () => { throw new TypeError("boom"); })()'), true), /boom/);
});

// a stub that answers by transport: the packed loader (it holds DecompressionStream) or the reduced probe
const byTransport = (packed, lite) => router(c => {
  if (!c.browser) return reply(200, '<html><body>plain</body></html>', '1');
  const ex = JSON.parse(new URL(c.raw).searchParams.get('playWithBrowser'))[1].Execute;
  return /DecompressionStream/.test(ex) ? packed(c) : lite(c);
});
const cspBlocked = reply(200, { statusCode: 200, content: '<html><body>csp page</body></html>', actionResults: [{ action: 'Wait', success: true }, { action: 'Execute', success: true, response: { loader: 'csp', error: "EvalError: Refused to evaluate a string as JavaScript because 'unsafe-eval' is not an allowed source of script" } }] });

test('a page whose CSP blocks the packed probe is measured with the reduced probe (csp_lite)', async () => {
  const f = byTransport(() => cspBlocked, c => browserOk({ v: 8, vw: 1425, url: c.url, warnings: [], structure: null, blocks: null }));
  const r = await runProbe('https://www.bing.com/', { token: 't', fetch: f });
  assert.equal(r.probe.v, 8);
  assert.equal(r.meta.transport, 'lite');
  assert.deepEqual(r.meta.warnings.map(w => w.code), ['csp_lite']);
  assert.deepEqual(r.meta.tries.map(t => [t.transport || 'packed', !!t.csp]), [['packed', true], ['lite', false]]);
  assert.ok(f.calls[1].raw.length < MAX_REQUEST_URL);
});

test('later tries of a CSP page send the reduced probe too (a narrow viewport retry)', async () => {
  let n = 0;
  const f = byTransport(() => cspBlocked, c => browserOk({ v: 8, vw: n++ ? 1425 : 1280, url: c.url, warnings: [] }));
  const r = await runProbe('https://www.bing.com/', { token: 't', fetch: f });
  assert.equal(r.probe.vw, 1425);
  assert.deepEqual(r.meta.tries.map(t => t.transport || 'packed'), ['packed', 'lite', 'lite']);
});

test('when the reduced probe fails too, the HTML goes to the static fallback (static + csp_static)', async () => {
  const f = byTransport(() => cspBlocked, () => reply(200, { statusCode: 200, content: '<html><body>csp page</body></html>', actionResults: [{ action: 'Execute', success: false, error: 'Evaluation failed' }] }));
  const r = await runProbe('https://www.bing.com/', { token: 't', fetch: f });
  assert.equal(r.probe, null);
  assert.match(r.html, /csp page/);
  assert.deepEqual(r.meta.warnings.map(w => w.code).sort(), ['csp_static', 'static']);
  assert.match(r.meta.warnings.find(w => w.code === 'csp_static').msg, /reduced probe failed/);
});

test('when the reduced probe does not fit under the cap, it is not sent: static + csp_static at once', async () => {
  const long = 'https://www.bing.com/' + 'a'.repeat(4000);
  assert.ok(buildScrapeDoRequest(long, { token: 't' }).fits && !buildScrapeDoRequest(long, { token: 't', transport: 'lite' }).fits, 'the test URL is in the gap');
  const f = byTransport(() => cspBlocked, () => assert.fail('the reduced probe was sent'));
  const r = await runProbe(long, { token: 't', fetch: f });
  assert.equal(f.calls.length, 1);
  assert.match(r.html, /csp page/);
  assert.match(r.meta.warnings.find(w => w.code === 'csp_static').msg, /does not fit/);
});

test('a loader that could not unpack (not CSP) is a probe failure, with no reduced-probe try', async () => {
  const f = byTransport(() => reply(200, { statusCode: 200, content: '<html><body>x</body></html>', actionResults: [{ action: 'Execute', success: true, response: { loader: 'error', error: 'DecompressionStream is not defined' } }] }), () => assert.fail('no reduced probe'));
  const r = await runProbe('https://www.x.test/', { token: 't', fetch: f });
  assert.equal(r.probe, null);
  assert.match(r.meta.error, /could not unpack/);
  assert.deepEqual(r.meta.warnings.map(w => w.code), ['static']);
});

test('a packed probe that failed after the page left its document is measured again after a longer wait', async () => {
  const f = router(c => c.wait === 5000
    ? browserOk({ v: 8, vw: 1425, url: c.url, warnings: [] })
    : reply(200, { statusCode: 200, content: '<html><body>x</body></html>', actionResults: [{ action: 'Execute', success: true, response: { loader: 'navigated', error: "Cannot read properties of null (reading 'scrollHeight')" } }] }));
  const r = await runProbe('https://betterhelp.com/', { token: 't', fetch: f });
  assert.equal(r.probe.v, 8);
  assert.deepEqual(f.calls.map(c => c.wait), [1500, 5000]);
  assert.match(r.meta.tries[0].error, /navigated/);
});

test('a request over the ceiling is refused before it is sent, with its real length', async () => {
  const f = router(() => assert.fail('sent'));
  await assert.rejects(runProbe('https://www.x.test/' + 'a'.repeat(30000), { token: 't', fetch: f }), /request URL is \d+ characters \(packed probe\)/);
});

test('wwwOf adds www. to bare domains only', () => {
  assert.equal(wwwOf('https://delta.com/'), 'https://www.delta.com/');
  assert.equal(wwwOf('https://ox.ac.uk/'), 'https://www.ox.ac.uk/');
  assert.equal(wwwOf('https://www.delta.com/'), null);
  assert.equal(wwwOf('https://my.clevelandclinic.org/'), null);
  assert.equal(wwwOf('https://store.steampowered.com/'), null);
});

test('a bare domain Scrape.do cannot load is measured at www., with the HTML fetched in parallel', async () => {
  const f = router(c => c.browser
    ? (c.url === 'https://www.delta.com/' ? browserOk({ v: 7, vw: 1425, url: c.url, warnings: [] }) : reply(502, { StatusCode: 502, Message: ['Request failed and not charged. Please try again.'] }, null))
    : reply(200, '<html><body>delta</body></html>', '1'));
  const r = await runProbe('https://delta.com/', { token: 't', fetch: f });
  assert.equal(r.probe.url, 'https://www.delta.com/');
  assert.equal(r.meta.url, 'https://www.delta.com/');
  assert.deepEqual(r.meta.warnings, [], 'www. of the same site is not worth a warning');
  assert.equal(f.calls.filter(c => c.browser).length, 2, 'one browser try each');
  assert.ok(r.meta.tries.length >= 2);
});

test('when the browser fails everywhere, the plain HTML becomes the static fallback', async () => {
  const f = router(c => c.browser ? reply(502, { StatusCode: 502, Message: ['Request failed and not charged. Please try again.'] }, null) : reply(200, '<html><head><title>W</title></head><body>webmd</body></html>', '1'));
  const r = await runProbe('https://www.webmd.com/', { token: 't', fetch: f });
  assert.equal(r.probe, null);
  assert.match(r.html, /webmd/);
  assert.equal(r.meta.dropped, true);
  assert.ok(r.meta.warnings.some(w => w.code === 'static'));
  const browser = f.calls.filter(c => c.browser);
  assert.equal(browser.length, 3, 'the same URL once more, then from the residential pool');
  assert.deepEqual(browser.map(c => /[?&]super=true/.test(c.raw)), [false, false, true]);
  assert.ok(r.meta.tries.some(t => t.super), 'the residential try is listed');
});

test('a site that turns the browser away (406, 404) is measured from the residential pool', async () => {
  for (const status of [406, 404]) {
    const f = router(c => !c.browser ? reply(200, '<html><body>x</body></html>', '1') : /[?&]super=true/.test(c.raw) ? browserOk({ v: 8, vw: 1425, url: 'https://www.alaskaair.com/' }) : reply(status, { statusCode: status, content: 'Not Acceptable' }));
    const r = await runProbe('https://alaskaair.com/', { token: 't', fetch: f });
    assert.equal(r.probe.v, 8, `HTTP ${status}`);
    assert.equal(r.meta.super, true);
    assert.equal(f.calls.filter(c => c.browser).length, 2, 'no www. detour for a site that answered');
  }
  const off = router(c => c.browser ? reply(406, { statusCode: 406 }) : reply(200, '<html></html>', '1'));
  const r = await runProbe('https://alaskaair.com/', { token: 't', fetch: off, superRetry: false });
  assert.equal(r.probe, null);
  assert.equal(off.calls.filter(c => c.browser).length, 1, 'superRetry: false stops at the refusal');
});

test('Scrape.do serving the domain without a browser is not retried from the residential pool (it does not help)', async () => {
  const f = router(() => reply(200, { statusCode: 200, content: '<html><body>samsung</body></html>' }, '1'));
  const r = await runProbe('https://www.samsung.com/', { token: 't', fetch: f });
  assert.equal(r.probe, null);
  assert.match(r.html, /samsung/);
  assert.equal(f.calls.length, 1);
});

test('an unresolvable bare domain moves to www. at once', async () => {
  const f = router(c => c.browser
    ? (c.url.startsWith('https://www.') ? browserOk({ v: 7, vw: 1425, url: c.url }) : reply(502, { StatusCode: 502, Message: ['You provided a private, internal or invalid hostname, which is not allowed for scraping.'] }, null))
    : reply(403, 'blocked', '1'));
  const r = await runProbe('https://chick-fil-a.com/', { token: 't', fetch: f });
  assert.equal(r.probe.url, 'https://www.chick-fil-a.com/');
});

test('a page that navigates during the probe is measured again after a longer wait', async () => {
  const f = router((c, calls) => calls.length === 1
    ? reply(200, { statusCode: 200, actionResults: [{ action: 'Wait', success: true }, { action: 'Execute', success: false, error: 'Execution context was destroyed, most likely because of a navigation.' }], content: '<html></html>' })
    : browserOk({ v: 7, vw: 1425, url: c.url }));
  const r = await runProbe('https://www.marriott.com/', { token: 't', fetch: f });
  assert.equal(r.probe.v, 7);
  assert.deepEqual(f.calls.map(c => c.wait), [1500, 5000]);
});

test('a narrow viewport is captured once more and the wider result kept', async () => {
  const f = router((c, calls) => browserOk({ v: 7, vw: calls.length === 1 ? 1366 : 1425, url: c.url, env: { sw: 1366 } }));
  const r = await runProbe('https://www.jetblue.com/', { token: 't', fetch: f });
  assert.equal(r.probe.vw, 1425);
  assert.equal(r.meta.tries.length, 2);
  assert.equal(r.meta.tries[0].screen, 1366);
  assert.equal(r.meta.credits, 10);
});

test('two narrow sessions in a row: a third capture, the widest kept', async () => {
  const widths = [1366, 1280, 1425];
  const f = router((c, calls) => browserOk({ v: 8, vw: widths[calls.length - 1], url: c.url, env: { sw: widths[calls.length - 1] } }));
  const r = await runProbe('https://stanford.edu/', { token: 't', fetch: f });
  assert.equal(r.probe.vw, 1425);
  assert.equal(r.meta.tries.length, 3);
  const g = router((c, calls) => browserOk({ v: 8, vw: 1366, url: c.url }));
  const n = await runProbe('https://stanford.edu/', { token: 't', fetch: g });
  assert.equal(n.meta.tries.length, 3, 'stops after two retries');
});

test('a bot check instead of the site is captured once more from the residential pool', async () => {
  const f = router(c => /[?&]super=true/.test(c.raw) ? browserOk({ v: 8, vw: 1425, url: c.url, warnings: [] }) : browserOk({ v: 8, vw: 1425, url: 'https://siteclosed.example.com/invitation.html', warnings: [{ code: 'gate', msg: 'unusual activity' }] }));
  const r = await runProbe('https://example.com/', { token: 't', fetch: f });
  assert.deepEqual(r.probe.warnings, []);
  assert.equal(r.meta.super, true);
  const still = router(() => browserOk({ v: 8, vw: 1425, url: 'https://x/', warnings: [{ code: 'gate', msg: 'captcha' }] }));
  const s = await runProbe('https://example.com/', { token: 't', fetch: still });
  assert.equal(s.probe.warnings[0].code, 'gate', 'still a gate: the first capture stays, warned');
  assert.equal(still.calls.length, 2);
});

test('a page whose stylesheets did not load is captured once more, the styled one kept', async () => {
  const f = router((c, calls) => browserOk({ v: 8, vw: 1425, url: c.url, ...(calls.length === 1 ? { unstyled: { failedSheets: 1, blueLinks: 12, links: 14 } } : {}) }));
  const r = await runProbe('https://www.ox.ac.uk/', { token: 't', fetch: f });
  assert.equal(r.probe.unstyled, undefined);
  assert.equal(r.meta.tries.length, 2);
});

test('sent to another country site (kfc.com -> kfc.de): captured once more, the one that stays home kept', async () => {
  const f = router((c, calls) => browserOk({ v: 8, vw: 1425, url: calls.length === 1 ? 'https://www.kfc.de/' : 'https://www.kfc.com/' }));
  const r = await runProbe('https://kfc.com/', { token: 't', fetch: f });
  assert.equal(r.probe.url, 'https://www.kfc.com/');
  assert.equal(r.meta.tries.length, 2);
  const g = router(() => browserOk({ v: 8, vw: 1425, url: 'https://linear.app/' }));
  await runProbe('https://linear.app/', { token: 't', fetch: g });
  assert.equal(g.calls.length, 1, 'a two-letter domain of the site itself is no redirect');
  const h = router(() => browserOk({ v: 8, vw: 1425, url: 'https://www.notion.so/' }));
  await runProbe('https://notion.com/', { token: 't', fetch: h });
  assert.equal(h.calls.length, 1, '.so is a generic name, not a country');
  assert.ok(/[?&]super=true/.test(f.calls[1].raw), 'the second try is from the residential pool');
});

test('the root of a .com landing on another country locale path (/it/it.html) counts as abroad; /en-us and /us/en do not', async () => {
  const f = router((c, calls) => browserOk({ v: 8, vw: 1425, url: calls.length === 1 ? 'https://www.mastercard.com/it/it.html' : 'https://www.mastercard.com/us/en.html' }));
  const r = await runProbe('https://mastercard.com/', { token: 't', fetch: f });
  assert.equal(r.probe.url, 'https://www.mastercard.com/us/en.html');
  for (const landed of ['https://www.microsoft.com/en-us', 'https://www.hertz.com/us/en', 'https://www.apple.com/']) {
    const g = router(() => browserOk({ v: 8, vw: 1425, url: landed }));
    await runProbe('https://' + new URL(landed).hostname.replace(/^www\./, '') + '/', { token: 't', fetch: g });
    assert.equal(g.calls.length, 1, landed);
  }
  const de = router(() => browserOk({ v: 8, vw: 1425, url: 'https://www.volkswagen.de/de.html' }));
  await runProbe('https://volkswagen.com/', { token: 't', fetch: de, geoCode: 'de' });
  assert.equal(de.calls.length, 1, 'the country asked for is home');
});

test('a probe that threw before measuring hands the HTML to the static fallback', async () => {
  const f = router(() => reply(200, { statusCode: 200, content: '<html><body>x</body></html>', actionResults: [{ action: 'Execute', success: true, response: { v: 7, partial: true, errors: [{ phase: 'fatal', error: 'boom' }] } }] }));
  const r = await runProbe('https://www.x.test/', { token: 't', fetch: f });
  assert.equal(r.probe, null);
  assert.match(r.html, /<body>x/);
  assert.match(r.meta.error, /boom/);
});

test('a network error is retried once', async () => {
  let n = 0;
  const f = async u => { if (n++ === 0) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_HEADERS_OVERFLOW' } }); return browserOk({ v: 7, vw: 1425, url: new URL(u).searchParams.get('url') }); };
  const r = await runProbe('https://www.theverge.com/', { token: 't', fetch: f });
  assert.equal(r.probe.v, 7);
});

test('httpGet takes response headers far over 16 KB (Scrape.do passes the site\'s own through) and gunzips', async () => {
  const server = http.createServer({ maxHeaderSize: 1 << 20 }, (req, res) => {
    for (let i = 0; i < 40; i++) res.setHeader('set-cookie-' + i, 'v'.repeat(1000));
    res.setHeader('content-encoding', 'gzip');
    res.setHeader('scrape.do-request-cost', '5');
    res.end(zlib.gzipSync(JSON.stringify({ ok: true, q: req.url.length })));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const long = 'x'.repeat(100000);
    const res = await httpGet(`http://127.0.0.1:${server.address().port}/?p=${long}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('scrape.do-request-cost'), '5');
    const j = JSON.parse(await res.text());
    assert.equal(j.ok, true);
    assert.ok(j.q > 100000);
  } finally { server.close(); }
});
