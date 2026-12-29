// A local runner for development: the same probe in a local Chromium through Playwright. No credits, no proxy,
// no geo; good for working on the probe and the scorer offline from Scrape.do. Playwright is not a dependency:
// pass your own `chromium` (from playwright or playwright-core), or have `playwright` installed for the default.
import { probeSource } from '../probe/index.js';
import { BrandscrapeError } from '../errors.js';

/** @typedef {import('../types.js').Runner} Runner */

/**
 * @param {{
 *   chromium?: {launch(o?: object): Promise<any>},
 *   browser?: any,
 *   launchOptions?: object,
 *   contextOptions?: object,
 *   navigationTimeout?: number
 * }} [o] chromium: a Playwright BrowserType; browser: an already launched Browser (kept open after the run);
 *   launchOptions / contextOptions: passed to Playwright (default context: en-US, America/New_York, light scheme).
 * @returns {Runner}
 */
export function playwrightRunner(o = {}) {
  return {
    name: 'playwright',
    async run(req, { signal }) {
      const t0 = Date.now();
      let browser = o.browser, own = false;
      if (!browser) {
        let chromium = o.chromium;
        if (!chromium) {
          try { chromium = (await import(/* @vite-ignore */ 'playwright')).chromium; } catch (e) {
            throw new BrandscrapeError('RUNNER_FAILED', 'playwrightRunner needs Playwright: npm i -D playwright, or pass { chromium }', { cause: e });
          }
        }
        browser = await /** @type {{launch(o?: object): Promise<any>}} */ (chromium).launch(o.launchOptions || {});
        own = true;
      }
      const ctx = await browser.newContext({ viewport: { width: req.width, height: req.height }, locale: 'en-US', timezoneId: 'America/New_York', colorScheme: 'light', ...(o.contextOptions || {}) });
      const close = () => ctx.close().catch(() => {});
      signal.addEventListener('abort', close, { once: true });
      try {
        const page = await ctx.newPage();
        const res = await page.goto(req.url, { waitUntil: 'load', timeout: o.navigationTimeout || 60000 });
        const status = res ? res.status() : null;
        await page.waitForTimeout(req.wait);
        const probe = await page.evaluate(probeSource({ url: req.url, width: req.width, budget: req.budget }));
        const shot = req.screenshot ? (await page.screenshot({ fullPage: req.screenshot === 'full', type: 'png' })).toString('base64') : null;
        if (!probe || probe.partial) {
          const html = await page.content();
          return { probe: null, html, screenshot: shot, meta: { url: req.url, status, ms: Date.now() - t0, credits: 0, error: 'probe failed: ' + JSON.stringify(probe?.errors || probe).slice(0, 300) } };
        }
        return { probe, html: null, screenshot: shot, meta: { url: req.url, status, ms: Date.now() - t0, credits: 0, warnings: [] } };
      } catch (e) {
        if (signal.aborted) throw signal.reason;
        // net::ERR_NAME_NOT_RESOLVED and friends are the site, not our connection: PAGE_UNREACHABLE, not NETWORK
        return { probe: null, html: null, screenshot: null, meta: { url: req.url, status: null, ms: Date.now() - t0, credits: 0, error: `navigation failed: ${/** @type {Error} */ (e).message}`.slice(0, 300) } };
      } finally {
        signal.removeEventListener('abort', close);
        await close();
        if (own) await browser.close().catch(() => {});
      }
    },
  };
}
