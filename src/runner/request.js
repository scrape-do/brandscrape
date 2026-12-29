// The Scrape.do request that runs the probe, as data: what runProbe() sends, built without sending it.
// Other clients can rebuild the exact request from this; test/api.test.js keeps it equal to the
// request the client really sends.
import { probeSource, packedProbe, MAX_REQUEST_URL } from '../probe/index.js';

export const SCRAPEDO_API = 'https://api.scrape.do/';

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
export function probeActions(url, o = {}) {
  const cfg = { url, width: o.width || 1440, budget: o.budget || 30000 };
  const t = o.transport || 'packed';
  const src = t === 'plain' ? probeSource(cfg) : t === 'lite' ? probeSource(cfg, 'lite') : packedProbe(cfg);
  /** @type {Array<Record<string, string|number>>} */
  const actions = [{ Action: 'Wait', Timeout: o.wait || 1500 }, { Action: 'Execute', Execute: src }];
  if (o.screenshot === 'full') actions.push({ Action: 'ScreenShot', fullScreenShot: 'true' });
  else if (o.screenshot) actions.push({ Action: 'ScreenShot' });
  return actions;
}

/**
 * A query value with only what must be escaped escaped. URLSearchParams also escapes the characters RFC 3986 lets
 * stand in a query (`$ , : @ / ?`, and `! ' ( ) *`, which it keeps already), which makes a script 40% longer;
 * `& = + ; # %`, spaces (as `+`), quotes, brackets, braces and everything outside ASCII are still escaped.
 * Scrape.do reads the value back unchanged (tested 2026-12-22).
 * @param {string} s
 */
export function queryValue(s) {
  return encodeURIComponent(s).replace(/%20/g, '+').replace(/%(24|2C|3A|40|2F|3F)/g, m => decodeURIComponent(m));
}

/**
 * Build the Scrape.do GET request that measures `url` (render=true, returnJSON=true, blockResources=false,
 * playWithBrowser = Wait + Execute(probe) [+ ScreenShot]). Without a token the URL carries no token parameter.
 * `length` is the length of the URL that is sent; `fits` says whether it is under MAX_REQUEST_URL (Scrape.do
 * refuses longer requests: see MEASURED_URL_CAP).
 * @param {string} url
 * @param {ScrapeDoRequestOptions} [o]
 * @returns {ScrapeDoRequest}
 */
export function buildScrapeDoRequest(url, o = {}) {
  const width = o.width || 1440, height = o.height || 900;
  const transport = o.transport || 'packed';
  const actions = probeActions(url, { width, budget: o.budget, wait: o.wait, screenshot: o.screenshot, transport });
  const pwb = JSON.stringify(actions);
  /** @type {Record<string, string>} */
  const rest = {
    ...(o.token ? { token: o.token } : {}),
    url, render: 'true', returnJSON: 'true',
    blockResources: 'false', // blocked CSS would make every computed style wrong
    width: String(width), height: String(height),
    timeout: String(o.requestTimeout || 120000),
  };
  if (o.superProxy) rest.super = 'true';
  if (o.geoCode) rest.geoCode = o.geoCode;
  const full = SCRAPEDO_API + '?' + new URLSearchParams(rest) + '&playWithBrowser=' + queryValue(pwb);
  const length = Buffer.byteLength(full);
  return { method: 'GET', url: full, params: { ...rest, playWithBrowser: pwb }, actions, transport, length, maxLength: MAX_REQUEST_URL, fits: length <= MAX_REQUEST_URL };
}
