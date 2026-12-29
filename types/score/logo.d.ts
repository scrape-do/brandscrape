/**
 * A name as one string: JSON-LD allows a list of names (["Brooks Running", "Brooks"]) or a language-tagged value
 * ({"@value": "Acme"}); the first usable string wins, anything else is no name.
 * @param {unknown} v @returns {string}
 */
export function nameText(v: unknown): string;
/** @param {object} P probe @param {string} host @returns {string} */
export function brandNameOf(P: object, host: string): string;
/**
 * Home links in the nav bar drawn by a picture (an img, an inline SVG or a CSS background image), from the v6
 * blocks: these catch logos the probe's candidate list misses (background-image logos, links outside <header>).
 */
export function homeLinkLogos(P: any, band: any): {
    tag: string;
    svg: any;
    src: any;
    alt: any;
    href: any;
    x: any;
    y: any;
    w: any;
    h: any;
    home: boolean;
    inHeader: boolean;
    named: boolean;
    fills: any;
    z: string;
    fromBlocks: boolean;
}[];
/**
 * Pictures in the first screen labelled with the brand's name ("Google", "Acme logo"): a logo set in the page
 * rather than in a home link (a search page, a newspaper masthead).
 */
export function labelledLogos(P: any, names: any): any;
/**
 * Home-link groups as logo candidates (the logo as drawn: a wordmark in live text, or a mark the candidate list
 * missed). Only groups that compose completely (every piece has its markup or URL); a group of text alone must name
 * the brand, so a text link "Home" or "Shop" is never taken for a logo.
 */
export function groupLogos(P: any, names: any): {
    tag: string;
    group: any;
    textOnly: any;
    x: any;
    y: any;
    w: any;
    h: any;
    alt: any;
    home: boolean;
    inHeader: boolean;
    named: boolean;
    fills: any[];
    z: string;
    fromGroup: boolean;
}[];
/**
 * The probe measures logo candidates and home-link groups before the visible blocks; a bar that appeared or collapsed
 * in between (a promo strip) shifts them. When home-link candidates match a block picture of the same size and x, the
 * candidates and groups move by that offset, so the logo sits where the header rows put it.
 */
export function alignLogos(P: any): any;
/** The colours an SVG's markup paints: fills and strokes first (most used first), then gradient stops. */
export function svgColors(svg: any, standalone?: boolean): any[];
/**
 * Score the probe's logo candidates; fall back to the JSON-LD logo or the touch icon (flagged).
 * @param {{y: number, h: number}} [band] the nav bar (wire.js navBandOf): a candidate inside it is in the header
 * @returns {object|null} the chosen candidate with `s` (score) and `r` (reasons)
 */
export function pickLogo(P: any, host: any, brandName: any, band?: {
    y: number;
    h: number;
}): object | null;
/**
 * A "tile" the same colour as the bar it sits on is no tile (the link's own white box on a white header): the logo's
 * colours would read as that background.
 */
export function dropFlatTile(l: any, P: any): any;
/**
 * Header SVG fills measured in both passes, matched by position and weight: rendered-pass colour -> light-pass
 * colour. The logo is recorded once, in the rendered theme; this map repaints it in the canonical one.
 */
export function themeFillMap(from: any, to: any): Map<any, any>;
/** A logo candidate or home-link group with its colours (fills, tile, live text, the SVG's own fill attributes) mapped. */
export function rethemeLogo(l: any, map: any): any;
/** An inline <svg> copied out of a page needs xmlns, and currentColor pinned to the colour it had there. */
export function standaloneSvg(svg: any, fills: any): any;
/** Put the mark on its tile: an outer SVG with the tile as a rounded rect and the mark centred on it. */
export function onTile(svg: any, tile: any, w: any, h: any): any;
/**
 * @param {object} lg the chosen candidate
 * @param {object} [drawn] the whole home link composed as drawn (probe v6): {svg, complete, width, height, anatomy, x, y}
 */
export function logoOut(lg: object, drawn?: object): {
    width: any;
    height: any;
    x: any;
    y: any;
    anatomy: any;
    markOnly: {
        svg: any;
        width: any;
        height: any;
    };
    colors: any;
    filter: any;
    tile: {
        color: any;
        radius: any;
    };
    score: any;
    reasons: any;
    data?: any;
    type: any;
    src: any;
    svg: any;
    alt: any;
};
/**
 * A light logo drawn for a dark bar (a white wordmark on a navy header) is invisible on its own. The logo keeps the
 * colour it sat on (`background`); an SVG logo whose every colour is light, on a dark bar, is written on that colour.
 * @param {object|null} logo logoOut()
 * @param {object|null} layout structureOf()
 */
export function logoBackdrop(logo: object | null, layout: object | null): any;
export { isHomeHref };
import { isHomeHref } from './util.js';
