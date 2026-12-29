/**
 * Write every output for a brand into a folder: brand.json, tokens.json, DESIGN.md, brand.css, guide.html, logo.*,
 * logo-mark.svg (the mark alone, when the logo is a mark + wordmark), assets/icon-N.svg (the icons DESIGN.md names)
 * and preview.html (the page reassembled from the measurements, browser probes only)
 * @param {object} brand Brand from score()
 * @param {string} dir
 * @param {{fetch?: typeof fetch, downloadLogo?: boolean}} [opts]
 * @returns {Promise<string[]>} written file paths
 */
export function writeAll(brand: object, dir: string, opts?: {
    fetch?: typeof fetch;
    downloadLogo?: boolean;
}): Promise<string[]>;
import { toDesignMd } from './designmd.js';
import { toDtcg } from './dtcg.js';
import { toCss } from './css.js';
import { toHtml } from './html.js';
import { toPreview } from './preview.js';
export { toDesignMd, toDtcg, toCss, toHtml, toPreview };
