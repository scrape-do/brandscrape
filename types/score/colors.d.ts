/**
 * CSS custom properties whose names mark them as brand colours, with a score per name.
 * @param {Record<string, {v: string, c?: string}>} cssVars
 */
export function brandVars(cssVars: Record<string, {
    v: string;
    c?: string;
}>): {
    hex: string;
    good: any;
    name: string;
}[];
/**
 * Page background of a view: the body's (else html's, else the largest painted area near the top), unless the
 * whole-page cover (structure.js pageCover: which colour shows at each height) says the page is mostly the other
 * lightness. Then the most-shown colour of the lightness that covers most of the page.
 * @param {[string, number][]} [cover] [hex, px] by area
 * @param {number} [pageH]
 */
export function backgroundOf(V: any, cover?: [string, number][], pageH?: number): any;
/** Buttons with their fill resolved and a prominence score. */
export function rankButtons(V: any, vh: any, background: any): any;
/**
 * Colour roles for one rendered view (as rendered, or the forced light pass).
 * @param {object} V view: root, bg, text, links, svgFill, border, buttons
 * @param {{vh: number, meta: object}} P probe-level fields
 * @param {{logo: object|null, vars: ReturnType<typeof brandVars>, cover?: [string, number][]}} ctx cover: whole-page colour cover
 *   (only for the view the blocks were measured in)
 */
export function colorsFrom(V: object, P: {
    vh: number;
    meta: object;
}, ctx: {
    logo: object | null;
    vars: ReturnType<typeof brandVars>;
    cover?: [string, number][];
}): {
    scheme: string;
    mono: boolean;
    colors: {
        primary: any;
        secondary: any;
        accent: any;
        background: any;
        surface: any;
        textPrimary: any;
        textSecondary: any;
        link: any;
        border: any;
        logo: any;
        action: any;
    };
    shades: {
        primary: any;
    };
    palette: {
        hex: any;
        weight: number;
        neutral: boolean;
    }[];
    buttons: {
        pb: any;
        sb: any;
    };
    confidence: number;
    evidence: {
        primary: string[];
        secondary: string[];
        accent: string[];
    };
};
