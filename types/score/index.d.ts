/**
 * @param {object} P raw probe (from runProbe or the static fallback)
 * @param {string} [pageUrl]
 * @param {{source?: 'browser'|'static', scrapedo?: object}} [info]
 * @returns {import('../types.js').Brand}
 */
export function score(P: object, pageUrl?: string, info?: {
    source?: "browser" | "static";
    scrapedo?: object;
}): import("../types.js").Brand;
export const VERSION: "0.2.1";
import { colorsFrom } from './colors.js';
import { brandVars } from './colors.js';
import { typography } from './typography.js';
import { structureOf } from './structure.js';
import { characterOf } from './character.js';
export { colorsFrom, brandVars, typography, structureOf, characterOf };
