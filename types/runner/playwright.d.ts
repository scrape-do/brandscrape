/** @typedef {import('../types.js').Runner} Runner */
/**
 * @param {{
 *   chromium?: {launch(o?: object): Promise<any>},
 *   browser?: any,
 *   launchOptions?: object,
 *   contextOptions?: object,
 *   navigationTimeout?: number
 * }} [o] chromium: a Playwright BrowserType; browser: an already launched Browser (kept open after the run);
 *   launchOptions / contextOptions: passed to Playwright (default context: en-US, America/New_York, light scheme).
 * @returns {Runner}
 */
export function playwrightRunner(o?: {
    chromium?: {
        launch(o?: object): Promise<any>;
    };
    browser?: any;
    launchOptions?: object;
    contextOptions?: object;
    navigationTimeout?: number;
}): Runner;
export type Runner = import("../types.js").Runner;
