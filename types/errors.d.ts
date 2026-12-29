/**
 * @param {unknown} e
 * @param {ErrorCode} [code] also check the code
 * @returns {e is BrandscrapeError}
 */
export function isBrandscrapeError(e: unknown, code?: ErrorCode): e is BrandscrapeError;
/**
 * The code for a failed run, from what the Scrape.do client recorded (meta.status, meta.error, meta.tries).
 * Order matters: the most specific cause wins.
 * @param {{status?: number|null, error?: string, platformFail?: boolean, tries?: Array<{status?: number|null, error?: string}>}} meta
 * @returns {ErrorCode}
 */
export function codeOfRun(meta?: {
    status?: number | null;
    error?: string;
    platformFail?: boolean;
    tries?: Array<{
        status?: number | null;
        error?: string;
    }>;
}): ErrorCode;
/** @typedef {import('./types.js').ErrorCode} ErrorCode */
/** @typedef {import('./types.js').WarningCode} WarningCode */
/** @typedef {import('./types.js').WarningInfo} WarningInfo */
/** @typedef {import('./types.js').ErrorInfo} ErrorInfo */
/**
 * Every error code brandscrape throws, with whether trying again later can help.
 * @type {Readonly<Record<ErrorCode, ErrorInfo>>}
 */
export const ERROR_CODES: Readonly<Record<ErrorCode, ErrorInfo>>;
/**
 * Every warning code a capture can carry (in capture.warnings and brand.meta.warnings). A warning means the
 * output exists but may describe less, or something other, than the page asked for.
 * severity: `wrong_page` = the output may describe another page; `degraded` = right page, less or less
 * accurate data; `info` = worth knowing, output unaffected.
 * @type {Readonly<Record<WarningCode, WarningInfo>>}
 */
export const WARNINGS: Readonly<Record<WarningCode, WarningInfo>>;
/** An error with a stable `code` (see ERROR_CODES); `details` holds what the runner said. */
export class BrandscrapeError extends Error {
    /**
     * @param {ErrorCode} code
     * @param {string} message
     * @param {{cause?: unknown, details?: Record<string, unknown>}} [o]
     */
    constructor(code: ErrorCode, message: string, o?: {
        cause?: unknown;
        details?: Record<string, unknown>;
    });
    /** @type {ErrorCode} */
    code: ErrorCode;
    /** @type {boolean} */
    retryable: boolean;
    /** @type {Record<string, unknown>} */
    details: Record<string, unknown>;
}
export type ErrorCode = import("./types.js").ErrorCode;
export type WarningCode = import("./types.js").WarningCode;
export type WarningInfo = import("./types.js").WarningInfo;
export type ErrorInfo = import("./types.js").ErrorInfo;
