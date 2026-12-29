// The default runner: the probe runs inside Scrape.do's headless browser (one request, 5 credits; 25 with super).
// Recovery (super retry, www. retry, re-measure after a navigation, narrow-viewport retry, HTML for the static
// fallback) lives in runProbe (../scrapedo.js); this adapter adds the token check, cancellation and the runner shape.
import { runProbe, fetchPage } from '../scrapedo.js';
import { BrandscrapeError } from '../errors.js';
import { get } from './http.js';

/** @typedef {import('../types.js').Runner} Runner */
/** @typedef {import('../types.js').ScrapeDoRunnerOptions} ScrapeDoRunnerOptions */

/**
 * @param {ScrapeDoRunnerOptions} [o] token (default: $SCRAPEDO_TOKEN, read when a run starts), superProxy (start on the
 *   residential pool; added automatically when Scrape.do asks), geoCode, requestTimeout (Scrape.do's own `timeout`
 *   parameter per request, default 120000), fetch (a replacement transport, e.g. a stub in tests).
 * @returns {Runner & {html(url: string, ctx: {signal: AbortSignal}): Promise<{status: number, body: string, meta: Record<string, any>}>}}
 */
export function scrapeDoRunner(o = {}) {
  const token = () => {
    const t = o.token || process.env.SCRAPEDO_TOKEN || process.env.SCRAPE_DO_TOKEN;
    if (!t) throw new BrandscrapeError('TOKEN_MISSING', 'A Scrape.do token is required: pass { token } or set SCRAPEDO_TOKEN (free tier at https://scrape.do).');
    return t;
  };
  /** every request of a run goes through here, so an abort stops the one in flight and every retry after it */
  const transport = (/** @type {AbortSignal} */ signal) => (/** @type {string} */ u) => {
    if (signal.aborted) return Promise.reject(signal.reason);
    if (!o.fetch) return get(u, { signal });
    return new Promise((resolve, reject) => {
      const stop = () => reject(signal.reason);
      signal.addEventListener('abort', stop, { once: true });
      /** @type {NonNullable<ScrapeDoRunnerOptions['fetch']>} */ (o.fetch)(u).then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
    });
  };
  return {
    name: 'scrapedo',
    async run(req, { signal }) {
      const r = await runProbe(req.url, {
        token: token(), superProxy: o.superProxy, geoCode: o.geoCode, timeout: o.requestTimeout, fetch: transport(signal),
        width: req.width, height: req.height, budget: req.budget, wait: req.wait, screenshot: req.screenshot,
      });
      return { ...r, meta: { ...r.meta, runner: 'scrapedo' } };
    },
    async html(url, { signal }) {
      return fetchPage(url, { token: token(), superProxy: o.superProxy, geoCode: o.geoCode, fetch: transport(signal) });
    },
  };
}
