/** @param {object} R the rendered view */
export function spacingOf(R: object): {
    baseUnit: number;
    scale: any[];
};
/** A ranked button as a component spec. */
export function buttonSpec(b: any): {
    shadow: string;
    letterSpacing?: any;
    textTransform?: any;
    textColor: any;
    borderColor: any;
    borderWidth: any;
    borderRadius: any;
    padding: any;
    fontSize: any;
    fontWeight: number;
    fontFamily: any;
    height: string;
    backgroundImage?: string;
    text: any;
    background: any;
};
/**
 * The text field as drawn. The first screens' fields come first (R.inputs, a field outside the header preferred);
 * without one, the first visible text field anywhere on the page from the v6+ blocks (a newsletter box in the
 * footer, a search field below the fold), never one in a fixed overlay.
 * @param {object} R the rendered view @param {string} background @param {object} [P] the probe, for its blocks
 */
export function inputSpec(R: object, background: string, P?: object): {
    background: any;
    textColor: any;
    borderColor: any;
    borderWidth: any;
    borderRadius: any;
    height: string;
    shadow: string;
    from: string;
} | {
    borderRadius: any;
    height: string;
    shadow: string;
    from: string;
    borderSides?: string;
    background: any;
    textColor: any;
    borderColor: any;
    borderWidth: string;
};
export function radiusScaleOf(R: any): string[];
