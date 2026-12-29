// What a TypeScript consumer writes. Compiled with tsc --noEmit (npm run test:types); never run.
import brandscrape, {
  capture, score, checkProbe, BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS, scrapeDoRunner, playwrightRunner,
  buildScrapeDoRequest, toDesignMd, writeAll, PROBE_VERSION,
  type Brand, type Capture, type Probe, type Runner, type RunRequest, type RunResult, type Warning, type ErrorCode, type WarningCode,
} from 'brandscrape';
import { probeSource, PROBE_FILE, MAX_REQUEST_URL } from 'brandscrape/probe';
import { scrapeDoRunner as sdr } from 'brandscrape/runners';

async function main(): Promise<void> {
  const ac = new AbortController();
  const cap: Capture = await capture('https://linear.app', { token: 'x', screenshot: 'full', timeout: 120_000, signal: ac.signal, geoCode: 'us' });
  const source: 'browser' | 'static' = cap.source;
  const brand: Brand = score(cap.probe, { url: cap.url, meta: cap.meta, warnings: cap.warnings });
  const legacy: Brand = score(cap.probe, cap.url, { scrapedo: cap.meta });
  const primary: string = brand.colors.primary;
  const secondary: string | null = brand.colors.secondary;
  const heading: string = brand.typography.fontFamilies.heading;
  const sections = brand.layout?.sections.map(s => s.kind) ?? [];
  const firstWarning: Warning | undefined = brand.meta.warnings?.[0];
  console.log(source, primary, secondary, heading, sections, firstWarning?.code, legacy.url, toDesignMd(brand).length);

  const { brand: b2, screenshot, warnings, capture: c2 } = await brandscrape('notion.com', { ai: false, fallback: 'none' });
  const shot: string | null = screenshot;
  console.log(b2.brandName, shot, warnings.length, c2.meta.runner);
  await writeAll(b2, './out');

  try {
    await capture('example.com');
  } catch (e) {
    if (isBrandscrapeError(e)) {
      const code: ErrorCode = e.code;
      const retry: boolean = e.retryable && ERROR_CODES[code].retryable;
      console.log(code, retry, e.details);
    }
    if (e instanceof BrandscrapeError && e.code === 'TIMEOUT') console.log('timeout');
  }

  const severity = WARNINGS['gate'].severity;
  const wc: WarningCode = 'narrow_viewport';
  console.log(severity, wc);

  // a custom runner
  const fake: Runner = {
    name: 'fake',
    async run(req: RunRequest, ctx: { signal: AbortSignal }): Promise<RunResult> {
      const p: Probe = checkProbe(JSON.parse('{}'));
      return { probe: ctx.signal.aborted ? null : p, html: null, screenshot: null, meta: { ms: 1, credits: 0, url: req.url } };
    },
  };
  await capture('x.test', { runner: fake });
  await capture('x.test', { runner: playwrightRunner() });
  await capture('x.test', { runner: scrapeDoRunner({ token: 't', superProxy: true }) });
  await capture('x.test', { runner: sdr({ requestTimeout: 90_000 }) });

  const req = buildScrapeDoRequest('https://example.com/', { screenshot: 'full', geoCode: 'us' });
  const fits: boolean = req.length <= MAX_REQUEST_URL && req.fits;
  console.log(fits, probeSource({ url: 'https://example.com/', width: 1440, budget: 30000 }).length, PROBE_FILE, PROBE_VERSION);

  // misuse the types must catch
  // @ts-expect-error screenshot takes false | 'viewport' | 'full'
  await capture('x.test', { screenshot: 'huge' });
  // @ts-expect-error fallback takes 'static' | 'none'
  await capture('x.test', { fallback: 'html' });
  // @ts-expect-error colors.primary is a string
  const n: number = brand.colors.primary;
  // @ts-expect-error not an error code
  const bad: ErrorCode = 'OOPS';
  console.log(n, bad);
}
void main;
