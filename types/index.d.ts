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
export function capture(url: string, opts?: CaptureOptions): Promise<Capture>;
/**
 * Check that a value is a probe payload score() can read; returns it unchanged.
 * @param {unknown} probe
 * @returns {Probe}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
export function checkProbe(probe: unknown): Probe;
/**
 * Score a probe payload into a brand: pure, no I/O, the same payload always gives the same brand.
 * @overload
 * @param {Probe} probe
 * @param {ScoreOptions} [options] url: the page asked for (default probe.url); meta: the runner's report (kept as
 *   brand.meta.scrapedo); source: 'browser'|'static' (default from probe.v); warnings (default: probe + meta warnings).
 * @returns {Brand}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
export function score(probe: Probe, options?: ScoreOptions): Brand;
/**
 * The 0.1 form, kept working: no warnings are merged into brand.meta.
 * @overload
 * @param {Probe} probe
 * @param {string|undefined} url
 * @param {{source?: 'browser'|'static', scrapedo?: object|null}} [info]
 * @returns {Brand}
 * @throws {BrandscrapeError} PROBE_INVALID, PROBE_UNSUPPORTED
 */
export function score(probe: Probe, url: string | undefined, info?: {
    source?: "browser" | "static";
    scrapedo?: object | null;
}): Brand;
/**
 * Measure a website and return its brand guideline: capture() then score(), and the AI judge when asked.
 * @param {string} url
 * @param {BrandscrapeOptions} [opts] every capture() option, plus `ai` (tone, audience and a brand-colour judgement;
 *   needs `npm i @anthropic-ai/sdk zod` and ANTHROPIC_API_KEY).
 * @returns {Promise<BrandscrapeResult>}
 * @throws {BrandscrapeError} see capture()
 */
export function brandscrape(url: string, opts?: BrandscrapeOptions): Promise<BrandscrapeResult>;
export default brandscrape;
export type Brand = import("./types.js").Brand;
export type BrandColors = import("./types.js").BrandColors;
export type BrandTypography = import("./types.js").BrandTypography;
export type BrandLayout = import("./types.js").BrandLayout;
export type BrandSection = import("./types.js").BrandSection;
export type BrandLogo = import("./types.js").BrandLogo;
export type BrandMeta = import("./types.js").BrandMeta;
export type ButtonSpec = import("./types.js").ButtonSpec;
export type TypeStyle = import("./types.js").TypeStyle;
export type WireNode = import("./types.js").WireNode;
export type Hex = import("./types.js").Hex;
export type Probe = import("./types.js").Probe;
export type Warning = import("./types.js").Warning;
export type WarningCode = import("./types.js").WarningCode;
export type WarningInfo = import("./types.js").WarningInfo;
export type ErrorCode = import("./types.js").ErrorCode;
export type ErrorInfo = import("./types.js").ErrorInfo;
export type Capture = import("./types.js").Capture;
export type CaptureOptions = import("./types.js").CaptureOptions;
export type ScoreOptions = import("./types.js").ScoreOptions;
export type BrandscrapeOptions = import("./types.js").BrandscrapeOptions;
export type BrandscrapeResult = import("./types.js").BrandscrapeResult;
export type Runner = import("./types.js").Runner;
export type RunRequest = import("./types.js").RunRequest;
export type RunResult = import("./types.js").RunResult;
export type ScrapeDoRunnerOptions = import("./types.js").ScrapeDoRunnerOptions;
export type ScrapeDoRequest = import("./types.js").ScrapeDoRequest;
export type ScrapeDoRequestOptions = import("./types.js").ScrapeDoRequestOptions;
import { runProbe } from './scrapedo.js';
import { fetchPage } from './scrapedo.js';
import { staticProbe } from './static.js';
import { writeAll } from './export/index.js';
import { toDesignMd } from './export/index.js';
import { toDtcg } from './export/index.js';
import { toCss } from './export/index.js';
import { toHtml } from './export/index.js';
import { toPreview } from './export/index.js';
import { VERSION } from './score/index.js';
import { PROBE_VERSION } from './probe/index.js';
import { BrandscrapeError } from './errors.js';
import { isBrandscrapeError } from './errors.js';
import { ERROR_CODES } from './errors.js';
import { WARNINGS } from './errors.js';
import { scrapeDoRunner } from './runner/scrapedo.js';
import { playwrightRunner } from './runner/playwright.js';
import { buildScrapeDoRequest } from './runner/request.js';
export { runProbe, fetchPage, staticProbe, writeAll, toDesignMd, toDtcg, toCss, toHtml, toPreview, VERSION, PROBE_VERSION, BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS, scrapeDoRunner, playwrightRunner, buildScrapeDoRequest };
