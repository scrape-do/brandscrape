/** Split CSS into flat [selector, declarations] rules (media blocks flattened; @font-face kept). */
export function cssRules(css: any): {}[][];
/**
 * @param {string} html
 * @param {string} url
 * @param {{fetch?: typeof fetch}} [opts]
 */
export function staticProbe(html: string, url: string, opts?: {
    fetch?: typeof fetch;
}): Promise<{
    v: string;
    url: string;
    vw: number;
    vh: number;
    pageH: any;
    ms: number;
    prefersDark: boolean;
    darkRules: number;
    unreadableSheets: number;
    meta: {
        title: string;
        siteName: string;
        description: string;
        ogImage: string;
        themeColor: {
            c: any;
            media: string;
        }[];
        tileColor: string;
        colorScheme: string;
        lang: string;
        icons: {
            rel: string;
            href: string;
            sizes: string;
            color: string;
        }[];
        ld: {
            type: any;
            name: any;
            logo: any;
            sameAs: any[];
            slogan: any;
        }[];
    };
    rootInfo: {
        bodyFont: any;
        htmlClass: string;
        dataTheme: any;
    };
    rendered: {
        walked: number;
        root: {
            htmlBg: any;
            bodyBg: any;
            bodyColor: any;
        };
        text: {
            main: (string | number)[][];
            header: any[];
            footer: any[];
            code: any[];
            overlay: any[];
        };
        bg: {
            main: (string | number)[][];
            header: any[];
            footer: any[];
            code: any[];
            overlay: any[];
        };
        border: (string | number)[][];
        links: (string | number)[][];
        svgFill: (string | number)[][];
        buttons: {
            tag: string;
            text: string;
            z: string;
            bg: any;
            bgVia: string;
            bgImg: any;
            color: any;
            border: any;
            bw: any;
            radius: any;
            pad: any;
            fs: any;
            fw: string;
            ff: any;
            tt: any;
            shadow: any;
            x: number;
            y: number;
            w: number;
            h: number;
            cls: any;
            icon: boolean;
            on: any;
        }[];
        radius: (string | number)[][];
        shadow: (string | number)[][];
        spacing: (string | number)[][];
        fonts: (string | number)[][];
        paras: any[];
        headings: {
            tag: any;
            ff: any;
            stack: any;
            fs: any;
            fw: string;
            lh: any;
            ls: any;
            tt: any;
            color: any;
            z: string;
            y: number;
            text: string;
        }[];
        inputs: {
            bg: any;
            color: any;
            border: any;
            bw: any;
            radius: any;
            h: number;
            shadow: any;
            z: string;
        }[];
    };
    light: any;
    logos: {
        tag: string;
        x: number;
        y: number;
        w: number;
        h: number;
        alt: string;
        cls: string;
        href: string;
        home: boolean;
        named: boolean;
        inHeader: boolean;
        z: string;
    }[];
    cssVars: {};
    fontFaces: {
        family: any;
        weight: any;
        src: any;
    }[];
    loadedFonts: any[];
    sheets: any[];
    hint: {
        tailwind: number;
        bootstrap: number;
        mui: number;
        chakra: number;
        next: boolean;
        nuxt: boolean;
        shopify: boolean;
        wordpress: boolean;
        webflow: boolean;
        framer: boolean;
        generator: string;
    };
    copy: {
        h1: string[];
        h2: string[];
        ctas: any[];
    };
    structure: any;
}>;
export { isNeutral };
import { isNeutral } from './color.js';
