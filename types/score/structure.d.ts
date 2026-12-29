/** What kind of block a section is, from its measurements alone. */
export function kindOf(s: any, i: any, n: any, vw: any): "footer" | "nav" | "announcement" | "decorative" | "logo-strip" | "faq" | "pricing" | "testimonials" | "form" | "feature-grid" | "media-hero" | "split" | "cta-band" | "heading" | "content";
/** The flat colour a gradient averages to (its stops, weighted by opacity), or null when it is all transparent. */
export function gradientMean(css: any, over?: string): any;
/**
 * Which colour shows how much of the page (v6 blocks): at each height, the last-painted full-width box with a
 * fill (a gradient counts as its mean colour; photos do not count), else the page's own background.
 * @returns {[string, number][]} [hex, px] by area, largest first; [] without blocks
 */
export function pageCover(P: any): [string, number][];
/** The colour shown at each 4px of page height (null: nothing painted, 'photo': a full-width picture). */
export function coverCells(P: any): {
    cells: any[];
    step: number;
};
/**
 * Sections cut from the blocks between y0 and y1, for stretches the probe's section stack missed or lumped into
 * one: cut where the shown colour changes (band edges) and in the middle of empty gaps of 72px or more, never
 * through an element; pieces under 120px or with fewer than 2 elements join the piece above.
 */
export function blockSections(P: any, y0: any, y1: any, lv: any, cover: any, F: any, min?: number): {
    kind: string;
    y: number;
    height: number;
    background: any;
    backgroundImage: any;
    paddingY: number[];
    align: any;
    contentWidth: any;
    label: any;
    heading: {
        level: any;
        text: any;
        fontSize: any;
        fontWeight: number;
        color: any;
        fontFamily: any;
        lineHeight: any;
        letterSpacing: any;
        maxWidth: any;
        accents: any[];
    };
    text: any;
    columns: any;
    card: any;
    media: any;
    buttons: any[];
    items: any[];
    from: string;
}[];
/**
 * @param {object} P probe (v5+, with P.structure)
 * @param {{background: string}} colors canonical colour roles
 * @param {{logoGroup?: object}} [opts] the home-link group drawn as the logo (probe v6)
 */
export function structureOf(P: object, colors: {
    background: string;
}, opts?: {
    logoGroup?: object;
}): {
    body?: {
        fontSize: any;
        lineHeight: any;
        stack: any;
    };
    viewport: any;
    container: string;
    textColumn: string;
    gutter: string;
    sectionPadding: string;
    sectionBackgroundChanges: any;
    nav: {
        height: string;
        background: any;
        sticky: boolean;
        blur: any;
        overlaysHero: boolean;
        borderBottom: any;
        shadow: any;
        logo: string;
        links: {
            count: number;
            items: any[];
            position: string;
            fontSize: any;
            fontWeight: number;
            color: any;
            textTransform: any;
            fontFamily: any;
        };
        ctas: any[];
    };
    header: {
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
    bands: any;
    sections: any;
    footer: {
        background: any;
        textColor: any;
        columns: any;
        height: string;
        linkStyle: {
            fontSize: any;
            fontWeight: number;
            color: any;
        };
        headingStyle: {
            fontSize: any;
            fontWeight: number;
            color: any;
        };
        groups: any;
        social: boolean;
        newsletter: boolean;
    };
    label: any;
    breakpoints: any;
    imageRadius: any;
    motion: any;
};
export function label(t: any): string;
export { px };
import { px } from './util.js';
