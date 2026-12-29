/** @typedef {import('../types.js').Runner} Runner */
/** @typedef {import('../types.js').ScrapeDoRunnerOptions} ScrapeDoRunnerOptions */
/**
 * @param {ScrapeDoRunnerOptions} [o] token (default: $SCRAPEDO_TOKEN, read when a run starts), superProxy (start on the
 *   residential pool; added automatically when Scrape.do asks), geoCode, requestTimeout (Scrape.do's own `timeout`
 *   parameter per request, default 120000), fetch (a replacement transport, e.g. a stub in tests).
 * @returns {Runner & {html(url: string, ctx: {signal: AbortSignal}): Promise<{status: number, body: string, meta: Record<string, any>}>}}
 */
export function scrapeDoRunner(o?: ScrapeDoRunnerOptions): Runner & {
    html(url: string, ctx: {
        signal: AbortSignal;
    }): Promise<{
        status: number;
        body: string;
        meta: Record<string, any>;
    }>;
};
export type Runner = import("../types.js").Runner;
export type ScrapeDoRunnerOptions = import("../types.js").ScrapeDoRunnerOptions;
