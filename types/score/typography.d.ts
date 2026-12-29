/**
 * h2-h4 from the whole page (v6 layout trees) instead of the first screens' tags: h2 = what section titles look
 * like (per section below the hero, its largest h2-h4 heading), h3 and h4 = the next smaller heading sizes inside
 * sections. Needs 3+ titled sections; otherwise the tag-based scale stays.
 * @param {object} scale typography().scale
 * @param {object[]} sections layout.sections with `wire`
 */
export function scaleFromSections(scale: object, sections: object[]): any;
/** @param {object} P probe */
export function typography(P: object): {
    fontFamilies: {
        heading: any;
        body: any;
        mono: string;
    };
    generics: {
        heading: any;
        body: any;
        mono: string;
    };
    fontSources: {
        heading: string;
        body: string;
        mono: string;
    };
    fontFiles: {
        heading: any;
        body: any;
        mono: any;
    };
    faceFiles: any[];
    stacks: {
        heading: any;
        body: any;
    };
    scale: {
        display: {
            size: string;
            weight: any;
            family: any;
        };
        body: {
            size: any;
            weight: number;
            lineHeight: any;
            family: any;
        } | {
            size: string;
            weight: any;
            family: any;
            lineHeight?: undefined;
        };
        small: {
            size: string;
            weight: any;
            family: any;
        };
    };
};
