/** The top-level comma-separated layers of a CSS value (commas inside parentheses stay in their layer). */
export function cssLayers(v: any): string[];
/**
 * A recorded CSS value (shadow, gradient, transition) with a cut-off tail removed: the probe caps long values, so
 * only the layers whose parentheses close are kept. `max` drops further whole layers to keep it short (the first
 * layer always stays). null when no layer is whole.
 */
export function cssWhole(v: any, max?: number): string;
/** "0.2s cubic-bezier(0.4, 0, 0.2, 1)" as written; a curve cut off in the capture becomes plain words, not half a function. */
export function motionStr(v: any): string;
/** Does this href point at the site's home page ("/", "/en-us", the bare domain)? */
export function isHomeHref(href: any, pageUrl: any): boolean;
/**
 * A link to the home page, or to the measured page itself: a landing page served at a path ("/welcome/", "/home/")
 * links its logo to itself.
 */
export function linksHome(href: any, pageUrl: any): boolean;
/** The SVG markup inside a data:image/svg+xml URI (percent-encoded or base64); null for anything else. */
export function dataSvg(src: any): string;
/**
 * A colour as a CSS filter chain shows it (probe v8 `filter` on logos): invert(), brightness() and grayscale() in
 * order; other functions leave it. A white logo file shown through invert(1) is black on the page.
 */
export function filtered(hex: any, filter: any): any;
export function px(s: any): number;
export function sum(rows: any): any;
export function radiusStr(s: any): any;
export function round(n: any, d?: number): number;
export const SYSTEM_FONT: RegExp;
/** Call-to-action wording. */
export const CTA: RegExp;
/** Navigation chrome that is never the brand's main button. */
export const NAV: RegExp;
/** Cookie and consent banner wording. */
export const CONSENT: RegExp;
export function usableSrc(src: any): boolean;
