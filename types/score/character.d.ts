/** corners: the main button's radius (else the input's, else the most used one), against the control's height */
export function cornersOf(brand: any): {
    label: string;
    px: number;
    from: string;
};
/** contrast: WCAG ratio of the main text on the page background */
export function contrastOf(colors: any): {
    label: string;
    ratio: number;
};
/** colour: chroma and hue of the primary in OKLCH; a monochrome brand is neutral whatever its primary */
export function colorOf(brand: any): {
    label: string;
    chroma: number;
    hue: number;
    temperature: string;
};
/** density: the median vertical padding of the page's sections */
export function densityOf(layout: any): {
    label: string;
    sectionPadding: number;
};
/** type scale: the largest headline (display, else h1) over the body size */
export function typeScaleOf(typography: any): {
    label: string;
    ratio: number;
    from: string;
};
/** elevation: distinct box shadows on the first screens, and whether the main button carries one */
export function elevationOf(brand: any): {
    label: string;
    shadows: any;
    buttonShadow: boolean;
};
/** typefaces: the generic class of the heading and body families */
export function typefacesOf(typography: any): {
    label: string;
    heading: any;
    body: any;
    sameFamily: boolean;
};
/**
 * The measured character of a scored brand. Each axis is null when its measurement is missing.
 * @param {object} brand a brand from score() (colors, components, radius, typography, layout, shadows)
 */
export function characterOf(brand: object): {
    summary: string;
    corners: {
        label: string;
        px: number;
        from: string;
    };
    contrast: {
        label: string;
        ratio: number;
    };
    color: {
        label: string;
        chroma: number;
        hue: number;
        temperature: string;
    };
    density: {
        label: string;
        sectionPadding: number;
    };
    typeScale: {
        label: string;
        ratio: number;
        from: string;
    };
    elevation: {
        label: string;
        shadows: any;
        buttonShadow: boolean;
    };
    typefaces: {
        label: string;
        heading: any;
        body: any;
        sameFamily: boolean;
    };
};
