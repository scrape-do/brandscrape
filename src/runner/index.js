// `brandscrape/runners`: browser backends that execute the probe. A runner is {name, run(request, {signal})}
// (see types.js, Runner); capture() takes one as `opts.runner`.
export { scrapeDoRunner } from './scrapedo.js';
export { playwrightRunner } from './playwright.js';
export { buildScrapeDoRequest, probeActions, SCRAPEDO_API } from './request.js';
