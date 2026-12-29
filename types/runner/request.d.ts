/** @typedef {import('../types.js').ScrapeDoRequest} ScrapeDoRequest */
/** @typedef {import('../types.js').ScrapeDoRequestOptions} ScrapeDoRequestOptions */
/** @typedef {import('../types.js').ProbeTransport} ProbeTransport */
/**
 * The browser actions for one capture: wait, run the probe, optionally screenshot.
 * transport: `packed` (default) sends the probe gzip-compressed inside a small loader (packedProbe); `lite` sends
 * the reduced probe as it is (no eval: for pages whose Content Security Policy blocks the loader); `plain` sends the
 * full probe as it is (for a runner without a URL cap: it is about 110,000 characters encoded).
 * @param {string} url the page (handed to the probe so it can report a redirect)
 * @param {{width?: number, budget?: number, wait?: number, screenshot?: false|'viewport'|'full', transport?: ProbeTransport}} [o]
 * @returns {Array<Record<string, string|number>>}
 */
export function probeActions(url: string, o?: {
    width?: number;
    budget?: number;
    wait?: number;
    screenshot?: false | "viewport" | "full";
    transport?: ProbeTransport;
}): Array<Record<string, string | number>>;
/**
 * A query value with only what must be escaped escaped. URLSearchParams also escapes the characters RFC 3986 lets
 * stand in a query (`$ , : @ / ?`, and `! ' ( ) *`, which it keeps already), which makes a script 40% longer;
 * `& = + ; # %`, spaces (as `+`), quotes, brackets, braces and everything outside ASCII are still escaped.
 * Scrape.do reads the value back unchanged (tested 2026-12-22).
 * @param {string} s
 */
export function queryValue(s: string): string;
/**
 * Build the Scrape.do GET request that measures `url` (render=true, returnJSON=true, blockResources=false,
 * playWithBrowser = Wait + Execute(probe) [+ ScreenShot]). Without a token the URL carries no token parameter.
 * `length` is the length of the URL that is sent; `fits` says whether it is under MAX_REQUEST_URL (Scrape.do
 * refuses longer requests: see MEASURED_URL_CAP).
 * @param {string} url
 * @param {ScrapeDoRequestOptions} [o]
 * @returns {ScrapeDoRequest}
 */
export function buildScrapeDoRequest(url: string, o?: ScrapeDoRequestOptions): ScrapeDoRequest;
export const SCRAPEDO_API: "https://api.scrape.do/";
export type ScrapeDoRequest = import("../types.js").ScrapeDoRequest;
export type ScrapeDoRequestOptions = import("../types.js").ScrapeDoRequestOptions;
export type ProbeTransport = import("../types.js").ProbeTransport;
