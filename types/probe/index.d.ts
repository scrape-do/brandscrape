/**
 * The in-page probe as one JavaScript expression (an async IIFE), compacted (see `compact` above).
 * @param {{url?: string, width?: number, budget?: number}} [cfg] handed to the probe: the URL that was asked for
 *   (to report a redirect), the requested viewport width (to report a narrower one) and the time budget in ms.
 * @param {'full'|'lite'} [variant] `lite` is the reduced probe for pages whose Content Security Policy blocks the
 *   compressed one (no `'unsafe-eval'`): it leaves out the page structure and the visible blocks so that it fits
 *   in the request URL uncompressed. Everything it does return is measured exactly as by the full probe.
 * @returns {string}
 */
export function probeSource(cfg?: {
    url?: string;
    width?: number;
    budget?: number;
}, variant?: "full" | "lite"): string;
/**
 * What the loader returns instead of a probe payload when the page refuses to run it: `loader: 'csp'` when the
 * page's Content Security Policy blocks evaluating the unpacked probe (no `'unsafe-eval'`, or Trusted Types),
 * `loader: 'error'` when the browser could not unpack it at all, `loader: 'navigated'` when the probe failed after the
 * page replaced or left its document.
 * @typedef {{loader: 'csp'|'error'|'navigated', error: string}} LoaderMarker
 */
/**
 * The probe gzip-compressed (base64url) inside a small loader expression: the loader unpacks it with
 * DecompressionStream and evaluates it, and resolves to the probe payload. Where the page's Content Security Policy
 * forbids evaluating a string, the loader resolves to `{loader: 'csp', error}` instead (see LoaderMarker); the
 * client then runs the reduced probe (probeSource(cfg, 'lite')) uncompressed.
 * About a third of the plain probe's size in the request URL, and URL-safe as it is (base64url).
 * @param {{url?: string, width?: number, budget?: number}} [cfg]
 * @returns {string}
 */
export function packedProbe(cfg?: {
    url?: string;
    width?: number;
    budget?: number;
}): string;
/**
 * Any script expression inside the loader (packedProbe is packScript(probeSource(cfg))).
 * @param {string} src a JavaScript expression; the loader resolves to its (awaited) value
 * @returns {string}
 */
export function packScript(src: string): string;
export const PROBE_VERSION: 8;
/**
 * Scrape.do's request cap, measured on 2026-12-22 against api.scrape.do from node:https on fresh connections: a
 * request URL of 64,372 characters is accepted, 64,373 is refused (431 Request Header Fields Too Large; longer ones
 * 414). The cap counts the whole request head (request line plus headers: an extra 8,000-byte header lowered the URL
 * cap by the same amount), so it moves with the headers a client sends.
 */
export const MEASURED_URL_CAP: 64372;
/** The client's ceiling for a request URL: the measured cap less about 7% for headers and drift. */
export const MAX_REQUEST_URL: 60000;
/**
 * What the loader returns instead of a probe payload when the page refuses to run it: `loader: 'csp'` when the
 * page's Content Security Policy blocks evaluating the unpacked probe (no `'unsafe-eval'`, or Trusted Types),
 * `loader: 'error'` when the browser could not unpack it at all, `loader: 'navigated'` when the probe failed after the
 * page replaced or left its document.
 */
export type LoaderMarker = {
    loader: "csp" | "error" | "navigated";
    error: string;
};
