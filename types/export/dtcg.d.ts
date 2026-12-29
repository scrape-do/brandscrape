/** @param {object} b Brand from score() */
export function toDtcg(b: object): {
    $description: string;
    color: {
        [k: string]: any;
    };
    font: {
        family: {
            [k: string]: any;
        };
    };
    spacing: {
        base: {
            $type: string;
            $value: {
                value: number;
                unit: string;
            };
        };
    };
    layout: {
        [k: string]: any;
    };
    radius: {};
    shadow: {};
    $extensions: {
        'com.brandscrape': {
            logo: {
                src: any;
                hasSvg: boolean;
            };
            breakpoints: any;
            source: any;
        };
    };
};
