// Scrape.do client: runs the probe inside Scrape.do's headless browser, or fetches plain HTML.
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { MAX_REQUEST_URL, MEASURED_URL_CAP } from './probe/index.js';
import { buildScrapeDoRequest } from './runner/request.js';

const API = 'https://api.scrape.do/';

/** @param {{token?: string}} opts */
export function resolveToken(opts = {}) {
  const t = opts.token || process.env.SCRAPEDO_TOKEN || process.env.SCRAPE_DO_TOKEN;
  if (!t) throw new Error('A Scrape.do token is required: pass { token } or set SCRAPEDO_TOKEN (free tier at https://scrape.do).');
  return t;
}

/**
 * GET over node:http(s) with a fetch-like result. Scrape.do passes the target's response headers through, and some
 * sites send more than the 16 KB that fetch (undici) accepts: fetch then fails with UND_ERR_HEADERS_OVERFLOW.
 * @param {string} url
 * @param {{timeout?: number, maxHeaderSize?: number}} [o]
 * @returns {Promise<{status: number, headers: {get(k: string): string|null}, text(): Promise<string>}>}
 */
export function httpGet(url, { timeout = 330000, maxHeaderSize = 1 << 20 } = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http:') ? http : https;
    const req = mod.get(url, { maxHeaderSize, headers: { 'accept-encoding': 'gzip, deflate, br' } }, res => {
      const enc = String(res.headers['content-encoding'] || '');
      const body = /\bbr\b/.test(enc) ? res.pipe(zlib.createBrotliDecompress()) : /gzip/.test(enc) ? res.pipe(zlib.createGunzip()) : /deflate/.test(enc) ? res.pipe(zlib.createInflate()) : res;
      const chunks = [];
      body.on('data', c => chunks.push(c));
      body.on('error', reject);
      body.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: { get: k => { const v = res.headers[String(k).toLowerCase()]; return v == null ? null : [].concat(v).join(', '); } }, text: async () => text });
      });
    });
    req.setTimeout(timeout, () => req.destroy(new Error(`no answer in ${Math.round(timeout / 1000)}s`)));
    req.on('error', reject);
  });
}

const metaOf = (res, t0, superProxy) => ({
  status: res.status,
  cost: Number(res.headers.get('scrape.do-request-cost')) || null,
  ms: Date.now() - t0,
  super: superProxy,
  waf: res.headers.get('scrape.do-detected-waf') || null,
});

// Scrape.do could not load the page at all (nothing is charged): a timeout, a proxy rotation failure, or a host it
// cannot resolve
const PLATFORM_FAIL = /not charged|rotation failure|invalid hostname|try again/i;
// the site itself turned the browser away (a bot wall answering 403/406/429, or a 404 for a datacenter visitor)
const REFUSED = new Set([401, 403, 404, 406, 429]);
// two-letter domains used as generic names, not countries (linear.app is not here; notion.so, x.ai, bit.ly are)
const GENERIC_CC = /^(io|ai|co|me|tv|fm|so|ly|to|gg|sh|cc|ws|am|is|im|vc|xyz)$/;
const host = u => { try { return new URL(u).hostname; } catch { return ''; } };
/** `https://www.example.com/` for a bare domain (example.com, example.co.uk), else null */
export function wwwOf(url) {
  const u = new URL(url), p = u.hostname.split('.');
  if (p[0] === 'www' || p.length < 2 || p.length > 3 || (p.length === 3 && !(p[1].length <= 3 && p[2].length === 2))) return null;
  u.hostname = 'www.' + u.hostname;
  return u.href;
}

/** One browser request, with the residential-pool retry the API asks for. */
async function once(url, opts) {
  const token = resolveToken(opts);
  const doFetch = opts.fetch || httpGet;
  const superProxy = !!opts.superProxy;
  const transport = opts.transport || 'packed';
  // the request as buildScrapeDoRequest describes it (one builder, so the documented request is the one sent)
  const built = buildScrapeDoRequest(url, {
    token, superProxy, geoCode: opts.geoCode, width: opts.width, height: opts.height, budget: opts.budget, wait: opts.wait,
    screenshot: opts.screenshot, requestTimeout: opts.timeout, transport,
  });
  if (!built.fits) throw new Error(`request URL is ${built.length} characters (${transport} probe); Scrape.do refuses about ${MEASURED_URL_CAP.toLocaleString('en-US')}, the client sends up to ${MAX_REQUEST_URL.toLocaleString('en-US')}`);
  const req = built.url;
  const t0 = Date.now();
  let res, text;
  try {
    res = await doFetch(req);
    text = await res.text();
  } catch (e) {
    // a network error on our side (nothing was charged): one more try
    if ((opts.netRetries ?? 1) > 0) return once(url, { ...opts, netRetries: (opts.netRetries ?? 1) - 1 });
    return { probe: null, html: null, screenshot: null, meta: { status: null, cost: null, ms: Date.now() - t0, super: superProxy, error: `network: ${e.cause?.code || e.code || ''} ${e.message}`.trim() } };
  }
  const meta = { ...metaOf(res, t0, superProxy), transport, chars: built.length };
  // some domains need the residential pool; the API says so in a 400
  if (res.status === 400 && !superProxy && /super=true/i.test(text)) return once(url, { ...opts, superProxy: true });
  // the browser is switched off for this domain (the API then rejects the browser parameters): fetch the HTML for the static fallback
  if (res.status === 400 && /without 'Render'/i.test(text)) {
    const p = await fetchPage(url, opts);
    return { probe: null, html: p.status === 200 ? p.body : null, screenshot: null, meta: { ...p.meta, dropped: true, note: 'Scrape.do refused the browser for this domain', error: p.status === 200 ? undefined : `HTTP ${p.status}` } };
  }
  let j;
  try { j = JSON.parse(text); } catch {
    // a 200 that is not JSON is the page itself (Scrape.do returned it without running the browser)
    if (res.status === 200 && /<html/i.test(text)) return { probe: null, html: text, screenshot: null, meta: { ...meta, dropped: true, note: 'Scrape.do returned the HTML instead of the browser result' } };
    return { probe: null, html: null, screenshot: null, meta: { ...meta, platformFail: res.status >= 500 && PLATFORM_FAIL.test(text), error: text.slice(0, 300) } };
  }
  if (res.status !== 200 || j.Message) {
    const error = [].concat(j.Message || `HTTP ${res.status}`).join(' ');
    return { probe: null, html: null, screenshot: null, meta: { ...meta, platformFail: res.status >= 500 && PLATFORM_FAIL.test(error), error } };
  }
  const results = j.actionResults || [];
  const ex = results.find(a => a.action === 'Execute');
  const shots = (j.screenShots && j.screenShots.length ? j.screenShots : results.filter(a => a.action === 'ScreenShot').map(a => a.response)) || [];
  const shot = shots[0] ? (typeof shots[0] === 'string' ? shots[0] : shots[0].image || shots[0].data || null) : null;
  const png = shot ? shot.replace(/^data:image\/\w+;base64,/, '') : null;
  // the browser was dropped for this domain (no actionResults): hand the HTML to the static fallback
  if (!ex) return { probe: null, html: typeof j.content === 'string' ? j.content : null, screenshot: null, meta: { ...meta, dropped: true, note: 'Scrape.do served this domain without a browser' } };
  const content = typeof j.content === 'string' ? j.content : null;
  if (!ex.success) return { probe: null, html: content, screenshot: png, meta: { ...meta, error: 'probe failed: ' + JSON.stringify(ex.error || ex.response || ex).slice(0, 300) } };
  let probe = ex.response;
  if (typeof probe === 'string') { try { probe = JSON.parse(probe); } catch { probe = null; } }
  // the loader could not run the packed probe: the page's Content Security Policy refused it (runProbe then sends the
  // reduced probe uncompressed), or the browser could not unpack it
  if (probe && !probe.v && /^(csp|error|navigated)$/.test(probe.loader)) {
    const why = probe.loader === 'csp' ? 'the page\'s Content Security Policy blocked the packed probe' : probe.loader === 'navigated' ? 'the page navigated while the probe ran' : 'the browser could not unpack the probe';
    return { probe: null, html: content, screenshot: png, meta: { ...meta, ...(probe.loader === 'csp' ? { csp: true } : {}), error: `probe failed: ${why}: ${String(probe.error || '').slice(0, 200)}` } };
  }
  // the probe threw before it had measured anything: what it says goes in the error, the HTML to the static fallback
  if (!probe || probe.partial) return { probe: null, html: content, screenshot: png, meta: { ...meta, error: 'probe failed: ' + JSON.stringify(probe?.errors || probe).slice(0, 300) } };
  return { probe, html: null, screenshot: png, meta };
}

/** Plain fetches until one returns the page: the static fallback when the browser could not load it. */
async function plainFallback(urls, opts, why) {
  for (const u of urls.filter(Boolean)) {
    try {
      const p = await fetchPage(u, opts);
      if (p.status === 200 && /<(html|body|head)\b/i.test(p.body)) return { probe: null, html: p.body, screenshot: null, url: u, meta: { ...p.meta, dropped: true, note: why } };
    } catch { /* the browser result decides */ }
  }
  return null;
}

const brief = (u, r) => ({ url: u, status: r.meta.status, ms: r.meta.ms, cost: r.meta.cost, ...(r.meta.transport && r.meta.transport !== 'packed' ? { transport: r.meta.transport } : {}), ...(r.meta.chars ? { chars: r.meta.chars } : {}), ...(r.meta.csp ? { csp: true } : {}), ...(r.meta.super ? { super: true } : {}), ...(r.meta.error ? { error: String(r.meta.error).slice(0, 120) } : {}), ...(r.probe ? { vw: r.probe.vw, screen: r.probe.env?.sw } : {}) });

/**
 * Run the probe in Scrape.do's browser, and recover what can be recovered:
 * a page that navigated mid-probe is measured again after a longer wait; a page Scrape.do cannot load is tried as
 * www.<domain> (bare domains often answer only there) while its HTML is fetched without a browser for the static
 * fallback; a page the site refused (4xx) or Scrape.do could not load is tried once from the residential pool; a page laid
 * out narrower than asked is captured up to twice more.
 * @param {string} url
 * @param {{token?: string, superProxy?: boolean, screenshot?: false|'viewport'|'full', width?: number, height?: number,
 *          timeout?: number, geoCode?: string, fetch?: Function, budget?: number, wait?: number, superRetry?: boolean,
 *          transport?: import('./types.js').ProbeTransport}} [opts]
 *   superRetry: false turns off the last try from the residential pool (25 credits) when the site or Scrape.do refused the browser.
 *   transport: how the probe travels (default `packed`; see buildScrapeDoRequest). A page whose Content Security Policy
 *   refuses the packed probe is measured with the reduced probe (`lite`, warning csp_lite) or, when that cannot run,
 *   from its HTML (warnings static and csp_static).
 * @returns {Promise<{probe: object|null, html: string|null, screenshot: string|null, meta: object}>}
 *   `probe` is null when the browser did not run (see meta.dropped); `html` then holds the page for the static fallback.
 *   meta.tries lists every request; meta.warnings what the client noticed (the probe's own are in probe.warnings).
 */
export async function runProbe(url, opts = {}) {
  const t0 = Date.now(), tries = [], warnings = [];
  let used = url;
  let r = await once(url, opts);
  tries.push(brief(url, r));
  // the page navigated while the probe ran (a script redirect, a reload after a check): once more, after a longer wait
  if (!r.probe && /context was destroyed|navigat/i.test(r.meta.error || '')) {
    r = await once(url, { ...opts, wait: 5000 });
    tries.push(brief(url, r));
  }
  // the page's Content Security Policy refused the packed probe (no 'unsafe-eval'): the reduced probe, sent as it is,
  // needs no eval; it has no page structure and no visible blocks. Every later try of this run sends it too. When it
  // does not fit under the URL cap, or fails, the page's HTML (which came back with the refusal) goes to the static
  // fallback.
  if (!r.probe && r.meta.csp) {
    const lite = { ...opts, transport: /** @type {'lite'} */ ('lite') };
    const fits = buildScrapeDoRequest(url, { token: resolveToken(opts), superProxy: opts.superProxy, geoCode: opts.geoCode, width: opts.width, height: opts.height, budget: opts.budget, wait: opts.wait, screenshot: opts.screenshot, requestTimeout: opts.timeout, transport: 'lite' }).fits;
    const b = fits ? await once(url, lite) : null;
    if (b) tries.push(brief(url, b));
    if (b?.probe) {
      r = b; opts = lite;
      warnings.push({ code: 'csp_lite', msg: 'the page\'s Content Security Policy blocks the packed probe: a reduced probe measured it (no page structure, no visible blocks)' });
    } else {
      if (b && !b.probe && b.html && !r.html) r = { ...r, html: b.html };
      warnings.push({ code: 'csp_static', msg: `the page's Content Security Policy blocks the packed probe and ${fits ? 'the reduced probe failed' : 'the reduced probe does not fit under the URL cap'}` });
    }
  }
  // Scrape.do could not load the page: try www. for a bare domain (else the same URL once more), and fetch the HTML
  // without a browser at the same time, for the static fallback
  const unloaded = !r.probe && !r.html && (r.meta.platformFail || REFUSED.has(r.meta.status));
  if (!r.probe && !r.html && r.meta.platformFail) {
    const alt = wwwOf(url) || url;
    const [b, plain] = await Promise.all([once(alt, opts), plainFallback([url, alt], opts, 'the browser could not load the page; HTML fetched without a browser')]);
    tries.push(brief(alt, b));
    if (plain) tries.push({ url: plain.url, status: plain.meta.status, ms: plain.meta.ms, cost: plain.meta.cost, plain: true });
    if (b.probe || b.html) { r = b; used = alt; }
    else if (plain) { r = plain; used = plain.url; }
    else r = b;
    // worth saying only when the page measured is not the one asked for (www.linear.app lands on linear.app)
    const bare = h => h.replace(/^www\./, '');
    if (used !== url && bare(host(r.probe?.url || used)) !== bare(host(url))) warnings.push({ code: 'url_changed', msg: `${host(url)} did not load in the browser; measured ${host(used)}` });
  }
  // the site refused the browser (a 4xx from the site) or Scrape.do could not load it from its datacenter pool: once
  // more from the residential pool (25 credits instead of 5), which gets past many bot walls; a browser result beats
  // the static fallback
  if (!r.probe && unloaded && !opts.superProxy && opts.superRetry !== false) {
    const b = await once(used, { ...opts, superProxy: true });
    tries.push(brief(used, b));
    if (b.probe) r = b;
    else if (!r.html && b.html) r = b;
  }
  // the browser got a bot check or block page instead of the site: once more from the residential pool, kept when
  // that one is not a gate
  const gated = p => (p?.warnings || []).some(w => w.code === 'gate');
  if (r.probe && gated(r.probe) && !r.meta.super && !opts.superProxy && opts.superRetry !== false) {
    const b = await once(used, { ...opts, superProxy: true });
    tries.push(brief(used, b));
    if (b.probe && !gated(b.probe)) r = b;
  }
  // the page's stylesheets did not load (browser-default text and links): once more, kept when that one is styled
  if (r.probe?.unstyled && opts.styleRetry !== false) {
    const b = await once(used, { ...opts, superProxy: !!r.meta.super });
    tries.push(brief(used, b));
    if (b.probe && !b.probe.unstyled) r = b;
  }
  // the site sent the browser to another country's site (a .de or .ca for a .com, or /it/it.html for the root of a
  // .com: some sessions exit or present themselves outside the country asked for): once more from the residential
  // pool, whose exits follow geoCode more closely; kept when that one stays home
  const geo = String(opts.geoCode || 'us').toLowerCase();
  const abroad = p => {
    try {
      const a = host(url).split('.').pop(), u = new URL(p.url), b = u.hostname.split('.').pop();
      if (b.length === 2 && b !== a && b !== geo && !GENERIC_CC.test(b)) return true;
      // the root asked for, a locale path got: a language other than English or a country other than the one asked
      const seg = new URL(url).pathname.replace(/\/+$/, '') === '' ? (u.pathname.split('/').filter(Boolean)[0] || '').toLowerCase().replace(/\.html?$/, '') : '';
      const m = /^([a-z]{2})(?:[-_]([a-z]{2}))?$/.exec(seg);
      return geo === 'us' && !!m && m[1] !== 'en' && m[1] !== 'us' && (!m[2] || m[2] !== 'us');
    } catch { return false; }
  };
  if (r.probe && abroad(r.probe) && opts.geoRetry !== false) {
    const b = await once(used, { ...opts, superProxy: true });
    tries.push(brief(used, b));
    if (b.probe && !abroad(b.probe)) r = b;
  }
  // a page laid out narrower than asked (the platform picked a smaller window): one more capture, keep the wider
  const width = opts.width || 1440;
  // (about 1 session in 4 has a narrow screen: up to two more tries, from the same pool)
  for (let k = 0; k < 2 && r.probe && (r.probe.vw || width) < width - 40 && opts.viewportRetry !== false; k++) {
    const b = await once(used, { ...opts, superProxy: !!r.meta.super });
    tries.push(brief(used, b));
    if (b.probe && b.probe.vw > r.probe.vw) r = b;
  }
  if (!r.probe && r.html) warnings.push({ code: 'static', msg: `${r.meta.note || 'no browser result'}: static analysis of the HTML and CSS, no page structure` });
  if (r.probe?.errors?.length) warnings.push({ code: 'probe_errors', msg: r.probe.errors.map(e => `${e.phase}: ${e.error}`).join('; ').slice(0, 200) });
  const credits = tries.reduce((a, t) => a + (t.cost || 0), 0);
  return { ...r, meta: { ...r.meta, url: used, ms: Date.now() - t0, credits, tries, warnings } };
}

/**
 * Plain fetch through Scrape.do (no browser, 1 credit; 10 with super).
 * @param {string} url
 * @param {{token?: string, superProxy?: boolean, fetch?: Function, geoCode?: string}} [opts]
 */
export async function fetchPage(url, opts = {}) {
  const token = resolveToken(opts);
  const doFetch = opts.fetch || httpGet;
  const qs = new URLSearchParams({ token, url });
  if (opts.superProxy) qs.set('super', 'true');
  if (opts.geoCode) qs.set('geoCode', opts.geoCode);
  const t0 = Date.now();
  const res = await doFetch(API + '?' + qs);
  const text = await res.text();
  if (res.status === 400 && !opts.superProxy && /super=true/i.test(text)) return fetchPage(url, { ...opts, superProxy: true });
  return { status: res.status, body: text, meta: metaOf(res, t0, !!opts.superProxy) };
}
