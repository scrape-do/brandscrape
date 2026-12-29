export type ErrorCode = "INVALID_URL" | "INVALID_OPTION" | "TOKEN_MISSING" | "AUTH_FAILED" | "RATE_LIMITED" | "REQUEST_TOO_LARGE" | "DOMAIN_REFUSED" | "PAGE_UNREACHABLE" | "BROWSER_UNAVAILABLE" | "PROBE_FAILED" | "NETWORK" | "RUNNER_FAILED" | "TIMEOUT" | "ABORTED" | "PROBE_INVALID" | "PROBE_UNSUPPORTED";
export type ErrorInfo = {
    retryable: boolean;
    meaning: string;
};
export type WarningCode = "gate" | "region_picker" | "redirected" | "url_changed" | "subdomain" | "static" | "narrow_viewport" | "one_screen" | "thin_page" | "blank_page" | "empty_top" | "consent_left" | "budget" | "probe_errors" | "csp_lite" | "csp_static";
export type WarningInfo = {
    source: "probe" | "client";
    severity: "wrong_page" | "degraded" | "info";
    meaning: string;
};
/**
 * A capture warning: the output exists but may describe less, or something other, than the page asked for.
 * `code` is one of WarningCode for this version; treat unknown codes as `degraded`.
 */
export type Warning = {
    code: WarningCode | (string & {});
    msg?: string;
};
/**
 * The probe payload (schema/probe.schema.json): what the in-page script measured. Only the fields the API reads
 * are typed; the rest is open and versioned by `v`.
 */
export type Probe = {
    v: number | "static";
    url: string;
    vw: number;
    vh: number;
    pageH: number | null;
    warnings?: Warning[];
    errors?: Array<{
        phase: string;
        error: string;
        at?: string;
    }>;
    timing?: Record<string, number>;
    env?: {
        iw?: number;
        ih?: number;
        cw?: number;
        sw?: number;
        dpr?: number;
        ready?: string;
        lang?: string;
        tz?: string | null;
    };
    partial?: boolean;
    rendered?: Record<string, any>;
    meta?: Record<string, any>;
    [key: string]: any;
};
/**
 * `#RRGGBB` (canonical colours are upper case)
 */
export type Hex = string;
export type BrandColors = {
    primary: Hex;
    secondary: Hex | null;
    accent: Hex | null;
    background: Hex;
    surface: Hex | null;
    textPrimary: Hex;
    textSecondary: Hex | null;
    link: Hex | null;
    border: Hex | null;
    logo: Hex | null;
    action: Hex | null;
    primaryMeasured?: Hex;
};
export type ButtonSpec = {
    background: string;
    backgroundImage?: string;
    textColor: string;
    borderColor: string | null;
    borderWidth: string | null;
    borderRadius: string;
    padding: string;
    height: string;
    fontFamily: string;
    fontSize: string;
    fontWeight: number;
    letterSpacing?: string;
    textTransform?: string;
    shadow: string | null;
    text: string;
};
export type TypeStyle = {
    family?: string;
    size: string;
    weight?: number;
    lineHeight?: string;
    letterSpacing?: string;
    transform?: string;
};
export type BrandTypography = {
    fontFamilies: {
        heading: string;
        body: string;
        mono: string | null;
    };
    generics: {
        heading: string;
        body: string;
        mono: string | null;
    };
    fontSources: Record<string, string | null>;
    stacks: Record<string, string[] | string | null>;
    fontFiles: {
        heading: string | null;
        body: string | null;
        mono: string | null;
    };
    faceFiles: Array<{
        family: string;
        weight: string;
        style: string;
        url: string;
        by?: string;
    }>;
    scale: {
        display?: TypeStyle;
        h1?: TypeStyle;
        h2?: TypeStyle;
        h3?: TypeStyle;
        h4?: TypeStyle;
        body?: TypeStyle;
        [k: string]: TypeStyle | undefined;
    };
};
/**
 * A node of a section's layout tree: `t` says the kind (leaf, stack, cols, repeat, card, layer); x/y/w/h are page px.
 * Leaves carry `kind` (text, h1..h6, link, button, icon-button, input, image, icon, video, shape, ...) and their paint.
 */
export type WireNode = {
    t: "leaf" | "stack" | "cols" | "repeat" | "card" | "layer";
    x: number;
    y: number;
    w: number;
    h: number;
    [key: string]: any;
};
export type BrandSection = {
    kind: string;
    y: number;
    height: number;
    background: string | null;
    align: string | null;
    heading: Record<string, any> | null;
    text: Record<string, any> | null;
    columns: {
        count: number;
        gap: number;
        rows: number;
    } | null;
    media: Record<string, any> | null;
    card: Record<string, any> | null;
    buttons: any[];
    items: any[];
    wire?: {
        tree: WireNode | null;
        content?: any;
        overflow?: any;
        backdrop?: any;
    };
    [key: string]: any;
};
export type BrandLayout = {
    container: string | null;
    gutter: string | null;
    viewport: number;
    textColumn: string | null;
    sectionPadding: string | null;
    sectionBackgroundChanges: number;
    imageRadius: string | null;
    motion: string | null;
    breakpoints: number[];
    body: {
        fontSize: string;
        lineHeight: string;
        stack: string[] | null;
    };
    nav: Record<string, any> | null;
    header: Array<{
        y: number;
        height: number;
        background: string | null;
        border: string | null;
        sticky: boolean | null;
        groups: any[];
    }> | null;
    bands: Array<{
        y: number;
        height: number;
        background: string | null;
        gradient: string | null;
        image: boolean;
    }> | null;
    sections: BrandSection[];
    footer: Record<string, any> | null;
    label: Record<string, any> | null;
    [key: string]: any;
};
export type BrandLogo = {
    type: "svg" | "img";
    svg: string | null;
    src: string | null;
    alt: string;
    width: number | null;
    height: number | null;
    x: number | null;
    y: number | null;
    colors: Hex[];
    reasons: string[];
    score: number;
    anatomy: string | null;
    markOnly: {
        svg: string;
        width: number;
        height: number;
    } | null;
    tile: {
        color: string;
        radius: string;
    } | null;
    file?: string;
};
export type BrandMeta = {
    source: "browser" | "static";
    probeVersion: number | "static";
    renderedScheme: "light" | "dark";
    lightPass: boolean;
    viewport: [number, number];
    version: string;
    scrapedo: Record<string, any> | null;
    warnings?: Warning[];
    ai?: Record<string, any>;
};
/**
 * brand.json (schema/brand.schema.json).
 */
export type Brand = {
    url: string;
    brandName: string;
    colorScheme: "light" | "dark";
    monochrome: boolean;
    colors: BrandColors;
    shades: {
        primary: Hex[];
    };
    themes?: Record<string, BrandColors>;
    declaredBrandColors: Array<{
        hex: Hex;
        var: string;
    }>;
    palette: Array<{
        hex: Hex;
        weight: number;
        neutral: boolean;
    }>;
    typography: BrandTypography;
    spacing: {
        baseUnit: number;
        scale: number[];
    };
    radius: {
        scale: string[];
        button: string | null;
        input: string | null;
    };
    shadows: string[];
    components: {
        buttonPrimary: ButtonSpec | null;
        buttonSecondary: ButtonSpec | null;
        input: Record<string, any> | null;
    };
    layout: BrandLayout | null;
    logo: BrandLogo | null;
    images: {
        favicon: string | null;
        appleTouchIcon: string | null;
        ogImage: string | null;
        ldLogo: string | null;
    };
    designTokens: Record<string, string>;
    tech: string[];
    copy: {
        h1: string[];
        h2: string[];
        ctas: string[];
    } | null;
    evidence: {
        primary: string[];
        secondary: string[];
        accent: string[];
    };
    confidence: {
        primary: number;
        logo: number;
    };
    personality: Record<string, any> | null;
    meta: BrandMeta;
};
/**
 * What a runner is asked to do: open `url` at width x height, wait, run the probe with this config, maybe screenshot.
 */
export type RunRequest = {
    url: string;
    width: number;
    height: number;
    budget: number;
    wait: number;
    screenshot: false | "viewport" | "full";
    probeVersion: number;
};
/**
 * What a runner returns. `probe` is null when the browser did not run; `html` then holds the page for the static
 * fallback. A runner reports failures here (meta.error, meta.status), it does not throw for them.
 */
export type RunResult = {
    probe: Probe | null;
    html: string | null;
    screenshot: string | null;
    meta: {
        url?: string;
        ms: number;
        credits?: number | null;
        status?: number | null;
        error?: string;
        tries?: any[];
        warnings?: Warning[];
        [key: string]: any;
    };
};
/**
 * A browser backend that can execute the probe. Scrape.do is the default (scrapeDoRunner); playwrightRunner runs a
 * local browser for development. Implementations must honour `ctx.signal`.
 * `html` (optional) fetches the page's HTML without the probe, for capture({static: true}).
 */
export type Runner = {
    name: string;
    run(request: RunRequest, ctx: {
        signal: AbortSignal;
    }): Promise<RunResult>;
    html?(url: string, ctx: {
        signal: AbortSignal;
    }): Promise<{
        status: number;
        body: string;
        meta: Record<string, any>;
    }>;
};
export type ScrapeDoRunnerOptions = {
    token?: string;
    superProxy?: boolean;
    geoCode?: string;
    requestTimeout?: number;
    fetch?: (url: string) => Promise<{
        status: number;
        headers: {
            get(name: string): string | null;
        };
        text(): Promise<string>;
    }>;
};
/**
 * How the probe travels in the request: `packed` (default) gzip-compressed inside a small loader that unpacks and
 * evaluates it; `lite` the reduced probe as it is (no eval; for pages whose Content Security Policy blocks the
 * loader); `plain` the full probe as it is (too long for Scrape.do's URL cap; for runners without one).
 */
export type ProbeTransport = "packed" | "lite" | "plain";
export type ScrapeDoRequestOptions = {
    token?: string;
    width?: number;
    height?: number;
    budget?: number;
    wait?: number;
    screenshot?: false | "viewport" | "full";
    superProxy?: boolean;
    geoCode?: string;
    requestTimeout?: number;
    transport?: ProbeTransport;
};
/**
 * `length` is the length of `url` as sent; `fits` = length <= maxLength (MAX_REQUEST_URL).
 * `params.playWithBrowser` holds the actions as JSON, before encoding.
 */
export type ScrapeDoRequest = {
    method: "GET";
    url: string;
    params: Record<string, string>;
    actions: Array<Record<string, string | number>>;
    transport: ProbeTransport;
    length: number;
    maxLength: number;
    fits: boolean;
};
/**
 * runner: the browser backend (default: Scrape.do with token/superProxy/geoCode/requestTimeout/fetch).
 * fallback: what to do when only HTML comes back ('static' analyses it; 'none' throws BROWSER_UNAVAILABLE).
 * static: skip the browser, fetch the HTML only (1 credit). timeout: overall deadline in ms (all tries).
 */
export type CaptureOptions = {
    runner?: Runner;
    token?: string;
    superProxy?: boolean;
    geoCode?: string;
    requestTimeout?: number;
    fetch?: ScrapeDoRunnerOptions["fetch"];
    width?: number;
    height?: number;
    budget?: number;
    wait?: number;
    screenshot?: false | "viewport" | "full";
    fallback?: "static" | "none";
    static?: boolean;
    signal?: AbortSignal;
    timeout?: number;
};
/**
 * screenshot: base64 PNG or null. meta: what the runner reported (Scrape.do: status, cost, tries, waf, super).
 */
export type Capture = {
    url: string;
    finalUrl: string;
    source: "browser" | "static";
    probe: Probe;
    screenshot: string | null;
    warnings: Warning[];
    meta: {
        runner: string;
        ms: number;
        credits: number | null;
        [key: string]: any;
    };
};
export type ScoreOptions = {
    url?: string;
    meta?: Record<string, any> | null;
    source?: "browser" | "static";
    warnings?: Warning[];
};
export type BrandscrapeOptions = CaptureOptions & {
    ai?: false | {
        provider?: "anthropic";
        apiKey?: string;
        model?: string;
    };
};
export type BrandscrapeResult = {
    brand: Brand;
    probe: Probe;
    screenshot: string | null;
    warnings: Warning[];
    capture: Capture;
};
