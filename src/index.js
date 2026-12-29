// brandscrape: website URL -> brand guideline.
//   capture(url)          network: runs the probe in a browser (Scrape.do by default) -> {probe, screenshot, meta}
//   score(probe, {url})   pure: probe payload -> brand.json (no I/O, deterministic)
//   brandscrape(url)      both, plus the optional AI judge
import { runProbe, fetchPage } from './scrapedo.js';
import { score as scoreProbe, VERSION } from './score/index.js';
import { staticProbe } from './static.js';
import { writeAll, toDesignMd, toDtcg, toCss, toHtml, toPreview } from './export/index.js';
import { PROBE_VERSION } from './probe/index.js';
import { BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS, codeOfRun } from './errors.js';
import { scrapeDoRunner } from './runner/scrapedo.js';
import { playwrightRunner } from './runner/playwright.js';
import { buildScrapeDoRequest } from './runner/request.js';
import { MIN_PROBE_VERSION } from './probe-asset.js';

export {
  runProbe, fetchPage, staticProbe, writeAll, toDesignMd, toDtcg, toCss, toHtml, toPreview, VERSION, PROBE_VERSION,
  BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS, scrapeDoRunner, playwrightRunner, buildScrapeDoRequest,
};

// public types (types/index.d.ts re-exports each one)
/** @typedef {import('./types.js').Brand} Brand */
/** @typedef {import('./types.js').BrandColors} BrandColors */
/** @typedef {import('./types.js').BrandTypography} BrandTypography */
/** @typedef {import('./types.js').BrandLayout} BrandLayout */
/** @typedef {import('./types.js').BrandSection} BrandSection */
/** @typedef {import('./types.js').BrandLogo} BrandLogo */
/** @typedef {import('./types.js').BrandMeta} BrandMeta */
/** @typedef {import('./types.js').ButtonSpec} ButtonSpec */
/** @typedef {import('./types.js').TypeStyle} TypeStyle */
/** @typedef {import('./types.js').WireNode} WireNode */
/** @typedef {import('./types.js').Hex} Hex */
/** @typedef {import('./types.js').Probe} Probe */
/** @typedef {import('./types.js').Warning} Warning */
/** @typedef {import('./types.js').WarningCode} WarningCode */
/** @typedef {import('./types.js').WarningInfo} WarningInfo */
/** @typedef {import('./types.js').ErrorCode} ErrorCode */
/** @typedef {import('./types.js').ErrorInfo} ErrorInfo */
/** @typedef {import('./types.js').Capture} Capture */
/** @typedef {import('./types.js').CaptureOptions} CaptureOptions */
/** @typedef {import('./types.js').ScoreOptions} ScoreOptions */
/** @typedef {import('./types.js').BrandscrapeOptions} BrandscrapeOptions */
/** @typedef {import('./types.js').BrandscrapeResult} BrandscrapeResult */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./types.js').RunRequest} RunRequest */
/** @typedef {import('./types.js').RunResult} RunResult */
/** @typedef {import('./types.js').ScrapeDoRunnerOptions} ScrapeDoRunnerOptions */
/** @typedef {import('./types.js').ScrapeDoRequest} ScrapeDoRequest */
/** @typedef {import('./types.js').ScrapeDoRequestOptions} ScrapeDoRequestOptions */

const DEFAULTS = Object.freeze({ width: 1440, height: 900, budget: 30000, wait: 1500 });

/** `example.com` -> `https://example.com`; anything that is not http(s) is INVALID_URL. */
function targetOf(/** @type {unknown} */ url) {
  if (typeof url !== 'string' || !url.trim()) throw new BrandscrapeError('INVALID_URL', 'A URL is required.', { details: { url } });
  let u = url.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = 'https://' + u;
  let p;
  try { p = new URL(u); } catch (e) { throw new BrandscrapeError('INVALID_URL', `Not a URL: ${url}`, { cause: e, details: { url } }); }
  if (!/^https?:$/.test(p.protocol) || !p.hostname) throw new BrandscrapeError('INVALID_URL', `Not an http(s) URL: ${url}`, { details: { url } });
  return u;
}

/** @param {string} option @param {unknown} value @param {string} want */
const badOption = (option, value, want) => new BrandscrapeError('INVALID_OPTION', `${option} must be ${want} (got ${JSON.stringify(value)})`, { details: { option, value } });

/** @param {unknown} v @param {string} name @param {number} lo @param {number} hi @param {number} dflt */
function intOpt(v, name, lo, hi, dflt) {
  if (v == null) return dflt;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) throw badOption(name, v, `an integer from ${lo} to ${hi}`);
  return v;
}

/** @param {CaptureOptions} o */
function requestOf(o) {
  const shot = o.screenshot === true ? 'viewport' : o.screenshot || false;
  if (![false, 'viewport', 'full'].includes(shot)) throw badOption('screenshot', o.screenshot, "false, 'viewport' or 'full'");
  if (o.fallback != null && !['static', 'none'].includes(o.fallback)) throw badOption('fallback', o.fallback, "'static' or 'none'");
  return {
    width: intOpt(o.width, 'width', 320, 3840, DEFAULTS.width),
    height: intOpt(o.height, 'height', 320, 4320, DEFAULTS.height),
    budget: intOpt(o.budget, 'budget', 1000, 120000, DEFAULTS.budget),
    wait: intOpt(o.wait, 'wait', 0, 30000, DEFAULTS.wait),
    screenshot: /** @type {false|'viewport'|'full'} */ (shot),
  };
}

/**
 * The caller's signal and the overall timeout as one signal. The timer is a plain (ref'd) setTimeout, cleared when
 * the capture ends: AbortSignal.timeout() is unref'd and would let a process exit with a capture still waiting.
 */
function signalOf(/** @type {CaptureOptions} */ o) {
  if (o.signal != null && (typeof o.signal !== 'object' || typeof o.signal.aborted !== 'boolean')) throw badOption('signal', '[not an AbortSignal]', 'an AbortSignal');
  const ms = o.timeout == null ? null : intOpt(o.timeout, 'timeout', 1, 3600000, 0);
  const ac = new AbortController();
  const timer = ms == null ? null : setTimeout(() => ac.abort(new DOMException(`capture timed out after ${ms} ms`, 'TimeoutError')), ms);
  const signal = o.signal ? AbortSignal.any([o.signal, ac.signal]) : ac.signal;
  return { signal, clear: () => { if (timer) clearTimeout(timer); } };
}

/** ABORTED or TIMEOUT, from why the signal fired. */
function stopped(/** @type {AbortSignal} */ signal, /** @type {CaptureOptions} */ o) {
  const r = signal.reason;
  if (r && typeof r === 'object' && /** @type {{name?: string}} */ (r).name === 'TimeoutError') return new BrandscrapeError('TIMEOUT', `The capture did not finish within ${o.timeout ?? '?'} ms.`, { cause: r });
  return new BrandscrapeError('ABORTED', 'The capture was aborted.', { cause: r });
}

/** A runner threw: keep typed errors, name the rest. */
function thrown(/** @type {unknown} */ e, /** @type {AbortSignal} */ signal, /** @type {CaptureOptions} */ o, /** @type {string} */ name) {
  if (isBrandscrapeError(e)) return e;
  if (signal.aborted) return stopped(signal, o);
  const msg = String((e && /** @type {Error} */ (e).message) || e);
  if (/request URL is \d+ characters/i.test(msg)) return new BrandscrapeError('REQUEST_TOO_LARGE', msg, { cause: e });
  if (/token is required/i.test(msg)) return new BrandscrapeError('TOKEN_MISSING', msg, { cause: e });
  return new BrandscrapeError('RUNNER_FAILED', `The ${name} runner failed: ${msg}`, { cause: e });
}

/** Stylesheets for the static fallback are fetched directly (no credits), and stop with the capture. */
const cssFetch = (/** @type {AbortSignal} */ signal) => /** @type {typeof fetch} */ ((u, init) => fetch(u, { ...init, signal }));

/**
 * Measure a page: run the probe in a browser and return the payload, the screenshot and what the runner reported.
 * Network only; scoring is score(). When the browser does not run for a domain but its HTML comes back, the HTML is
 * analysed instead (source: 'static', warning `static`), unless fallback: 'none'.
 * @param {string} url `https://...` or a bare domain
 * @param {CaptureOptions} [opts]
 * @returns {Promise<Capture>}
 * @throws {BrandscrapeError} INVALID_URL, INVALID_OPTION, TOKEN_MISSING, AUTH_FAILED, RATE_LIMITED, REQUEST_TOO_LARGE,
 *   DOMAIN_REFUSED, PAGE_UNREACHABLE, BROWSER_UNAVAILABLE, PROBE_FAILED, NETWORK, RUNNER_FAILED, TIMEOUT, ABORTED
 */
export async function capture(url, opts = {}) {
  const target = targetOf(url);
  const req = requestOf(opts);
  const runner = opts.runner || scrapeDoRunner({ token: opts.token, superProxy: opts.superProxy, geoCode: opts.geoCode, requestTimeout: opts.requestTimeout, fetch: opts.fetch });
  if (!runner || typeof runner.run !== 'function') throw badOption('runner', '[object]', 'a runner: {name, run(request, {signal})}');
  if (opts.static && typeof /** @type {any} */ (runner).html !== 'function') throw badOption('static', true, 'used with a runner that has html()');
  const { signal, clear } = signalOf(opts);
  try { return await captureWith(target, req, runner, signal, opts); } finally { clear(); }
}

/**
 * @param {string} target @param {Omit<RunRequest, 'url'|'probeVersion'>} req @param {Runner} runner
 * @param {AbortSignal} signal @param {CaptureOptions} opts
 * @returns {Promise<Capture>}
 */
async function captureWith(target, req, runner, signal, opts) {
  const name = runner.name || 'custom';
  if (signal.aborted) throw stopped(signal, opts);
  const t0 = Date.now();

  if (opts.static) {
    const html = /** @type {any} */ (runner).html;
    let r;
    try { r = await html.call(runner, target, { signal }); } catch (e) { throw thrown(e, signal, opts, name); }
    if (signal.aborted) throw stopped(signal, opts);
    if (r.status !== 200) throw new BrandscrapeError(codeOfRun({ status: r.status, error: String(r.body || '').slice(0, 300) }), `Could not load ${target}: HTTP ${r.status}`, { details: { status: r.status } });
    const probe = await staticProbe(r.body, target, { fetch: cssFetch(signal) });
    if (signal.aborted) throw stopped(signal, opts);
    return { url: target, finalUrl: target, source: 'static', probe, screenshot: null, warnings: [], meta: { ...r.meta, runner: name, ms: Date.now() - t0, credits: r.meta?.cost ?? null } };
  }

  /** @type {RunResult} */
  let r;
  try { r = await runner.run({ url: target, ...req, probeVersion: PROBE_VERSION }, { signal }); } catch (e) { throw thrown(e, signal, opts, name); }
  if (signal.aborted) throw stopped(signal, opts);
  if (!r || typeof r !== 'object' || !r.meta || typeof r.meta !== 'object') throw new BrandscrapeError('RUNNER_FAILED', `The ${name} runner returned no run result.`);
  const meta = { ...r.meta, runner: name, credits: r.meta.credits ?? r.meta.cost ?? null };
  const at = r.meta.url || target;
  if (r.probe) {
    const warnings = [...(r.probe.warnings || []), ...(r.meta.warnings || [])];
    return { url: target, finalUrl: r.probe.url || at, source: 'browser', probe: r.probe, screenshot: r.screenshot || null, warnings, meta };
  }
  if (r.html) {
    if (opts.fallback === 'none') throw new BrandscrapeError('BROWSER_UNAVAILABLE', `No browser result for ${target} (${r.meta.note || r.meta.error || 'HTML only'}), and fallback is 'none'.`, { details: { note: r.meta.note, error: r.meta.error, tries: r.meta.tries } });
    const probe = await staticProbe(r.html, at, { fetch: cssFetch(signal) });
    if (signal.aborted) throw stopped(signal, opts);
    const warnings = [...(r.meta.warnings || [])];
    if (!warnings.some(w => w.code === 'static')) warnings.push({ code: 'static', msg: `${r.meta.note || 'no browser result'}: static analysis of the HTML and CSS, no page structure` });
    return { url: target, finalUrl: at, source: 'static', probe, screenshot: r.screenshot || null, warnings, meta: { ...meta, note: r.meta.note || 'Scrape.do served this domain without a browser; static analysis used' } };
  }
  const code = codeOfRun(r.meta);
  const how = (r.meta.tries || []).map((/** @type {any} */ t) => `${hostOf(t.url)}: ${t.error || 'HTTP ' + t.status}`).join('; ');
  throw new BrandscrapeError(code, `Could not load ${target}: ${how || r.meta.error || 'HTTP ' + r.meta.status}`, { details: { status: r.meta.status ?? null, error: r.meta.error ?? null, tries: r.meta.tries || [] } });
}

const hostOf = (/** @type {string} */ u) => { try { return new URL(u).hostname; } catch { return String(u); } };

/**
 * Check that a value is a probe payload score() can read; returns it unchanged.
 * @param {unknown} probe
 * @returns {Probe}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
export function checkProbe(probe) {
  const P = /** @type {any} */ (probe);
  if (!P || typeof P !== 'object' || Array.isArray(P)) throw new BrandscrapeError('PROBE_INVALID', 'Expected a probe payload (an object).');
  if (P.partial) throw new BrandscrapeError('PROBE_INVALID', `Partial probe: it threw before measuring (${JSON.stringify(P.errors || []).slice(0, 200)}).`, { details: { errors: P.errors || [] } });
  const v = P.v;
  if (v !== 'static' && !(Number.isInteger(v) && v >= MIN_PROBE_VERSION && v <= PROBE_VERSION)) throw new BrandscrapeError('PROBE_UNSUPPORTED', `Probe version ${JSON.stringify(v)} is not one this scorer reads (${MIN_PROBE_VERSION}..${PROBE_VERSION} or "static").`, { details: { v, min: MIN_PROBE_VERSION, max: PROBE_VERSION } });
  if (!P.rendered || typeof P.rendered !== 'object' || !P.meta || typeof P.meta !== 'object') throw new BrandscrapeError('PROBE_INVALID', 'The probe has no rendered or meta section.');
  return P;
}

/**
 * Score a probe payload into a brand: pure, no I/O, the same payload always gives the same brand.
 * @overload
 * @param {Probe} probe
 * @param {ScoreOptions} [options] url: the page asked for (default probe.url); meta: the runner's report (kept as
 *   brand.meta.scrapedo); source: 'browser'|'static' (default from probe.v); warnings (default: probe + meta warnings).
 * @returns {Brand}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
/**
 * The 0.1 form, kept working: no warnings are merged into brand.meta.
 * @overload
 * @param {Probe} probe
 * @param {string|undefined} url
 * @param {{source?: 'browser'|'static', scrapedo?: object|null}} [info]
 * @returns {Brand}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
/**
 * @param {Probe} probe
 * @param {ScoreOptions|string} [o]
 * @param {{source?: 'browser'|'static', scrapedo?: object|null}} [legacy]
 * @returns {Brand}
 */
export function score(probe, o, legacy) {
  checkProbe(probe);
  if (typeof o === 'string' || (o == null && legacy != null)) return scoreProbe(probe, o || undefined, legacy || {});
  const so = o || {};
  if (so.url != null && typeof so.url !== 'string') throw badOption('url', so.url, 'a string');
  const source = so.source || (probe.v === 'static' ? 'static' : 'browser');
  const brand = scoreProbe(probe, so.url || probe.url, { source, scrapedo: so.meta ?? null });
  const warnings = so.warnings ?? [...(probe.warnings || []), ...(so.meta?.warnings || [])];
  return warnings.length ? { ...brand, meta: { ...brand.meta, warnings } } : brand;
}

/**
 * Measure a website and return its brand guideline: capture() then score(), and the AI judge when asked.
 * @param {string} url
 * @param {BrandscrapeOptions} [opts] every capture() option, plus `ai` (tone, audience and a brand-colour judgement;
 *   needs `npm i @anthropic-ai/sdk zod` and ANTHROPIC_API_KEY).
 * @returns {Promise<BrandscrapeResult>}
 * @throws {BrandscrapeError} see capture()
 */
export async function brandscrape(url, opts = {}) {
  const cap = await capture(url, opts);
  let brand = score(cap.probe, { url: cap.url, meta: cap.meta, source: cap.source, warnings: cap.warnings });
  if (opts.ai) {
    const { judge } = await import('./ai/index.js');
    brand = /** @type {Brand} */ (await judge(brand, opts.ai));
  }
  return { brand, probe: cap.probe, screenshot: cap.screenshot, warnings: cap.warnings, capture: cap };
}

export default brandscrape;
