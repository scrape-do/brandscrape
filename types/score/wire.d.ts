/** Style table row → named fields. */
export function styleOf(B: any, i: any): {
    family: any;
    size: any;
    weight: any;
    color: any;
    lineHeight: any;
    letterSpacing: any;
    transform: any;
    align: any;
    italic: boolean;
    decoration: any;
};
/**
 * A control whose fill the rendered button list says comes from a ::before/::after layer (an underline that grows on
 * hover, painted full size but scaled to nothing): the fill does not show. Matched by label and position.
 */
export function pseudoFill(P: any, c: any): boolean;
/**
 * Leaves (text, controls, pictures) and surfaces (painted boxes) from the probe's block dump.
 * Text inside a leaf control belongs to the control; a picture inside one is its icon.
 */
export function leavesOf(P: any): {
    leaves: any[];
    surfaces: any[];
};
/** A shape signature: siblings with the same one are repeats of one template. */
export function sig(n: any): any;
/** Which header strip, section or footer a block belongs to: the first one containing its centre line. */
export function sectionWires(P: any, sections: any, headerBottom: any): any;
/**
 * Where the logo shows near the top, as row items: home-link groups, pictures inside a link home (a masthead under
 * an ad slot included), and pictures labelled with the site's name ("Vanguard", "Acme logo").
 */
export function logoMarks(P: any): any;
/**
 * The nav bar's box ({y, h}): the probe's header element when it is on screen; otherwise (no header/nav element,
 * or one that had slid above the page when measured) the first row near the top that holds the logo and two
 * controls, or three controls spread across the page, extended to the painted bar around it. A row lower than 420px
 * (a masthead under an ad slot) counts only when it holds the logo; a utility row directly above or below the logo
 * row joins it; with no such row, the row of a logo standing alone at the top is the header.
 */
export function navBandOf(P: any, lv: any): {
    y: number;
    h: number;
} | {
    y: any;
    h: any;
    probe: boolean;
};
/**
 * The bars above the content: an announcement or utility row, then the nav. Each row lists its groups of
 * items left to right, with their x positions; items are typed (logo, link, dropdown, button, icon, input, text).
 */
export function headerOf(P: any, logoGroup: any): {
    y: number;
    height: number;
    background: any;
    border: any;
    sticky: boolean;
    groups: {
        align: string;
        x: number;
        width: number;
        gap: number;
        items: {
            kind: any;
            x: number;
            y: number;
            width: number;
            height: number;
        }[];
    }[];
}[];
/** The home-link group that holds the chosen logo (or the largest one in the header). */
export function logoGroupOf(P: any, chosen: any, navBottom: any): any;
/** One SVG drawing every piece of the group where it sat: tiles, marks, wordmarks, live text. */
export function composeLogo(g: any): {
    svg: string;
    complete: boolean;
    external: any;
    width: any;
    height: any;
    colors: any[];
};
/** Plain-words account of the pieces: "mark 30x25 on a 40x40 #0061FE tile (radius 8px), wordmark 93x22 12px to its right". */
export function logoAnatomy(g: any): any;
export function assetOf(l: any): {
    kind: any;
    src: any;
    size: any[];
    x: any;
    y: any;
    fit: any;
    radius: any;
    alt: any;
};
export function siteLabel(host: any): string;
export function snap(v: any, u?: number): number;
export function median(a: any): any;
export function bbox(items: any): {
    x: number;
    y: number;
    w: number;
    h: number;
};
