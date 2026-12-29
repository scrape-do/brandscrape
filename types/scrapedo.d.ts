/** @param {{token?: string}} opts */
export function resolveToken(opts?: {
    token?: string;
}): string;
/**
 * GET over node:http(s) with a fetch-like result. Scrape.do passes the target's response headers through, and some
 * sites send more than the 16 KB that fetch (undici) accepts: fetch then fails with UND_ERR_HEADERS_OVERFLOW.
 * @param {string} url
 * @param {{timeout?: number, maxHeaderSize?: number}} [o]
 * @returns {Promise<{status: number, headers: {get(k: string): string|null}, text(): Promise<string>}>}
 */
export function httpGet(url: string, { timeout, maxHeaderSize }?: {
    timeout?: number;
    maxHeaderSize?: number;
}): Promise<{
    status: number;
    headers: {
        get(k: string): string | null;
    };
    text(): Promise<string>;
}>;
/** `https://www.example.com/` for a bare domain (example.com, example.co.uk), else null */
export function wwwOf(url: any): string;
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
export function runProbe(url: string, opts?: {
    token?: string;
    superProxy?: boolean;
    screenshot?: false | "viewport" | "full";
    width?: number;
    height?: number;
    timeout?: number;
    geoCode?: string;
    fetch?: Function;
    budget?: number;
    wait?: number;
    superRetry?: boolean;
    transport?: import("./types.js").ProbeTransport;
}): Promise<{
    probe: object | null;
    html: string | null;
    screenshot: string | null;
    meta: object;
}>;
/**
 * Plain fetch through Scrape.do (no browser, 1 credit; 10 with super).
 * @param {string} url
 * @param {{token?: string, superProxy?: boolean, fetch?: Function, geoCode?: string}} [opts]
 */
export function fetchPage(url: string, opts?: {
    token?: string;
    superProxy?: boolean;
    fetch?: Function;
    geoCode?: string;
}): Promise<{
    status: any;
    body: any;
    meta: {
        status: any;
        cost: number;
        ms: number;
        super: any;
        waf: any;
    };
}>;
