// Typed errors with stable codes, and the catalogue of capture warnings.
// Codes and warning codes are part of the public contract: never renamed, only added (docs/api.md, Versioning).

/** @typedef {import('./types.js').ErrorCode} ErrorCode */
/** @typedef {import('./types.js').WarningCode} WarningCode */
/** @typedef {import('./types.js').WarningInfo} WarningInfo */
/** @typedef {import('./types.js').ErrorInfo} ErrorInfo */

/**
 * Every error code brandscrape throws, with whether trying again later can help.
 * @type {Readonly<Record<ErrorCode, ErrorInfo>>}
 */
export const ERROR_CODES = Object.freeze({
  INVALID_URL: { retryable: false, meaning: 'The URL is not an http(s) URL.' },
  INVALID_OPTION: { retryable: false, meaning: 'An option has a value brandscrape cannot use (see details.option).' },
  TOKEN_MISSING: { retryable: false, meaning: 'No Scrape.do token: pass { token } or set SCRAPEDO_TOKEN.' },
  AUTH_FAILED: { retryable: false, meaning: 'Scrape.do rejected the token (HTTP 401): wrong token, or no credits left.' },
  RATE_LIMITED: { retryable: true, meaning: 'Scrape.do answered 429: more requests in flight than the plan allows.' },
  REQUEST_TOO_LARGE: { retryable: false, meaning: 'The request URL (probe script included) is over the Scrape.do size cap (about 64,000 characters, measured 2026-12-22).' },
  DOMAIN_REFUSED: { retryable: false, meaning: 'Scrape.do will not scrape this host (not allowed, private or invalid hostname).' },
  PAGE_UNREACHABLE: { retryable: true, meaning: 'Scrape.do could not load the page (timeout, proxy failure, or the site answered an error status).' },
  BROWSER_UNAVAILABLE: { retryable: false, meaning: 'Only the HTML came back (no browser for this domain) and fallback: "none" was asked.' },
  PROBE_FAILED: { retryable: true, meaning: 'The in-page probe threw before it measured anything, and no HTML came back for the static fallback.' },
  NETWORK: { retryable: true, meaning: 'The connection to the runner failed (DNS, reset, socket timeout).' },
  RUNNER_FAILED: { retryable: false, meaning: 'A custom runner threw or returned something that is not a run result.' },
  TIMEOUT: { retryable: true, meaning: 'The overall timeout passed before the capture finished.' },
  ABORTED: { retryable: false, meaning: 'The caller aborted the capture through its AbortSignal.' },
  PROBE_INVALID: { retryable: false, meaning: 'score() was given something that is not a complete probe payload.' },
  PROBE_UNSUPPORTED: { retryable: false, meaning: 'The probe payload version is not one this scorer reads.' },
});

/**
 * Every warning code a capture can carry (in capture.warnings and brand.meta.warnings). A warning means the
 * output exists but may describe less, or something other, than the page asked for.
 * severity: `wrong_page` = the output may describe another page; `degraded` = right page, less or less
 * accurate data; `info` = worth knowing, output unaffected.
 * @type {Readonly<Record<WarningCode, WarningInfo>>}
 */
export const WARNINGS = Object.freeze({
  gate: { source: 'probe', severity: 'wrong_page', meaning: 'The page looks like a bot check, block or age gate; the output describes the gate.' },
  region_picker: { source: 'probe', severity: 'wrong_page', meaning: 'The page is a country or language picker, not the site itself.' },
  redirected: { source: 'probe', severity: 'wrong_page', meaning: 'The browser landed on another site than the one asked for.' },
  url_changed: { source: 'client', severity: 'wrong_page', meaning: 'The URL did not load in the browser, so another host (www. or bare) was measured.' },
  subdomain: { source: 'probe', severity: 'info', meaning: 'The browser landed on another subdomain of the same site.' },
  static: { source: 'client', severity: 'degraded', meaning: 'No browser result: the HTML and CSS were analysed instead (declared styles, no page structure).' },
  narrow_viewport: { source: 'probe', severity: 'degraded', meaning: 'The page was laid out narrower than the width asked for.' },
  one_screen: { source: 'probe', severity: 'degraded', meaning: 'The page is barely taller than one screen (an app shell or a locked scroll).' },
  thin_page: { source: 'probe', severity: 'degraded', meaning: 'Under 150 characters of text on the page.' },
  blank_page: { source: 'probe', severity: 'degraded', meaning: 'No text on the page at all.' },
  consent_left: { source: 'probe', severity: 'degraded', meaning: 'A consent banner was still on screen after every pass; its colours may be in the output.' },
  empty_top: { source: 'probe', severity: 'degraded', meaning: 'Nothing visible in the top 150px: the header was not measured (probe v8).' },
  budget: { source: 'probe', severity: 'degraded', meaning: 'The in-page time budget ran out; a phase was cut short.' },
  probe_errors: { source: 'client', severity: 'degraded', meaning: 'Some probe phases threw; the rest was measured (probe.errors has each phase).' },
  csp_lite: { source: 'client', severity: 'degraded', meaning: "The page's Content Security Policy blocks the packed probe, so a reduced probe measured it: no page structure and no visible blocks (layout sections, wireframes, preview), and buttons, logo and colours without the blocks' corrections." },
  csp_static: { source: 'client', severity: 'degraded', meaning: "The page's Content Security Policy blocks the packed probe and the reduced probe could not run (too large for the URL cap, or it failed): the HTML was analysed instead (comes with static)." },
});

const RETRYABLE = Object.fromEntries(Object.entries(ERROR_CODES).map(([k, v]) => [k, v.retryable]));

/** An error with a stable `code` (see ERROR_CODES); `details` holds what the runner said. */
export class BrandscrapeError extends Error {
  /**
   * @param {ErrorCode} code
   * @param {string} message
   * @param {{cause?: unknown, details?: Record<string, unknown>}} [o]
   */
  constructor(code, message, o = {}) {
    super(message, o.cause === undefined ? undefined : { cause: o.cause });
    this.name = 'BrandscrapeError';
    /** @type {ErrorCode} */
    this.code = code;
    /** @type {boolean} */
    this.retryable = !!RETRYABLE[code];
    /** @type {Record<string, unknown>} */
    this.details = o.details || {};
  }
}

/**
 * @param {unknown} e
 * @param {ErrorCode} [code] also check the code
 * @returns {e is BrandscrapeError}
 */
export function isBrandscrapeError(e, code) {
  return e instanceof BrandscrapeError && (code === undefined || e.code === code);
}

/**
 * The code for a failed run, from what the Scrape.do client recorded (meta.status, meta.error, meta.tries).
 * Order matters: the most specific cause wins.
 * @param {{status?: number|null, error?: string, platformFail?: boolean, tries?: Array<{status?: number|null, error?: string}>}} meta
 * @returns {ErrorCode}
 */
export function codeOfRun(meta = {}) {
  const tries = meta.tries && meta.tries.length ? meta.tries : [meta];
  const statuses = tries.map(t => t.status).concat(meta.status);
  const text = tries.map(t => t.error || '').concat(meta.error || '').join(' | ');
  if (statuses.includes(401)) return 'AUTH_FAILED';
  if (statuses.includes(429)) return 'RATE_LIMITED';
  if (/not allowed for scraping|private, internal or invalid hostname|invalid hostname|not allowed/i.test(text)) return 'DOMAIN_REFUSED';
  if (/request URL is \d+ characters|URI Too Long|Request Header Fields Too Large/i.test(text) || statuses.includes(414) || statuses.includes(431)) return 'REQUEST_TOO_LARGE';
  if (/^network:|\| network:/i.test(text) && !statuses.some(s => typeof s === 'number')) return 'NETWORK';
  if (/probe failed/i.test(text) && !statuses.some(s => typeof s === 'number' && s >= 400)) return 'PROBE_FAILED';
  return 'PAGE_UNREACHABLE';
}
