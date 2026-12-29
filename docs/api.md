# brandscrape: library API

Three plain functions (`capture`, `score`, `brandscrape`) plus an injectable runner, typed errors with stable codes,
and the measuring script (the probe) shipped as an asset. Network and scoring are separate: `capture()` needs a
browser, `score()` is pure and runs anywhere, so a saved capture can be scored again offline for free.

## 1. Reference

```js
import brandscrape, { capture, score, checkProbe, BrandscrapeError, isBrandscrapeError, ERROR_CODES, WARNINGS } from 'brandscrape';
import { scrapeDoRunner, playwrightRunner, buildScrapeDoRequest } from 'brandscrape/runners';
import { PROBE_VERSION, probeSource, PROBE_FILE, buildScrapeDoRequest } from 'brandscrape/probe';
import { toDesignMd, toDtcg, toCss, toHtml, toPreview, writeAll } from 'brandscrape/export';
import brandSchema from 'brandscrape/schema/brand.json' with { type: 'json' };
```

| Function | In | Out | I/O |
|---|---|---|---|
| `capture(url, opts?)` | URL or bare domain | `Capture` {url, finalUrl, source, probe, screenshot, warnings, meta} | network (runner) |
| `score(probe, {url, meta, source, warnings}?)` | probe payload | `Brand` (brand.json) | none, deterministic |
| `brandscrape(url, opts?)` | URL | {brand, probe, screenshot, warnings, capture} | capture + score (+ AI judge) |
| `checkProbe(x)` | anything | the probe, or throws `PROBE_INVALID` / `PROBE_UNSUPPORTED` | none |
| `buildScrapeDoRequest(url, opts?)` | URL | {method, url, params, actions, transport, length, maxLength, fits} | none |
| `writeAll(brand, dir)` | Brand | file paths (brand.json, tokens.json, DESIGN.md, brand.css, guide.html, preview.html, logo) | disk |

`brandscrape(url, opts)` takes every capture option below, plus `ai: {}` for the optional `--ai` mode (tone, audience
and a brand-colour check by a language model). It needs `npm i @anthropic-ai/sdk zod` and `ANTHROPIC_API_KEY`; the
values it sets are marked `source: "model"` and listed under `meta.ai`.

### capture options

| Option | Default | Meaning |
|---|---|---|
| `runner` | Scrape.do | a `Runner`; see below |
| `token` | `$SCRAPEDO_TOKEN` (alias `$SCRAPE_DO_TOKEN`) | Scrape.do token (default runner), read when the call starts; the CLI also takes `--token` |
| `geoCode`, `superProxy` | none, false | Scrape.do proxy country, residential pool (added automatically when Scrape.do asks) |
| `requestTimeout` | 120000 | Scrape.do's own `timeout` parameter, per request |
| `width`, `height` | 1440, 900 | viewport asked for |
| `wait`, `budget` | 1500, 30000 | ms before the probe runs; the probe's in-page time budget |
| `screenshot` | false | `'viewport'` or `'full'` (base64 PNG in `capture.screenshot`) |
| `fallback` | `'static'` | when only HTML comes back: analyse it (`'static'`) or throw `BROWSER_UNAVAILABLE` (`'none'`) |
| `static` | false | skip the browser, HTML + CSS only (1 credit) |
| `signal` | none | `AbortSignal`; aborts the request in flight and every retry (`ABORTED`) |
| `timeout` | none | overall deadline in ms, all retries included (`TIMEOUT`) |

### Runners

```ts
interface Runner { name: string; run(req: RunRequest, ctx: { signal: AbortSignal }): Promise<RunResult>; html?(url, ctx) }
interface RunRequest { url; width; height; budget; wait; screenshot: false | 'viewport' | 'full'; probeVersion }
interface RunResult { probe: Probe | null; html: string | null; screenshot: string | null; meta: { ms; credits?; status?; error?; tries?; warnings? } }
```

- A runner reports page failures in `meta` (`status`, `error`, `tries`) and does not throw for them; capture() maps
  them to error codes. It must honour `ctx.signal`.
- `scrapeDoRunner({token, superProxy, geoCode, requestTimeout, fetch})`: the default; recovery (super retry, www.
  retry, re-measure after a navigation, narrow-viewport retry, HTML for the fallback) is inside.
- `playwrightRunner({chromium | browser, launchOptions, contextOptions})`: local Chromium, 0 credits, for working
  on the probe and scorer. Playwright is not a dependency: pass your own `chromium`, or install `playwright`
  (`npm i -D playwright`, then `npx playwright install chromium`).

### The probe as an asset (`brandscrape/probe`)

| Export | What |
|---|---|
| `PROBE_VERSION` | payload version this build produces (`v` in the payload) |
| `probeSource(cfg, variant?)` | the compacted script: one expression, an async IIFE taking `{url, width, budget}` and resolving to the payload. `variant: 'lite'` is the reduced probe (no page structure, no visible blocks) for strict-CSP pages |
| `packedProbe(cfg)` | the probe gzip-compressed (base64url) inside a small loader that unpacks and evaluates it: what the Scrape.do request carries (about 33,000 characters instead of 78,000). Where the page's CSP forbids eval it resolves to `{loader: 'csp', error}` instead of a payload; `{loader: 'navigated'}` when the probe failed after the page left its document |
| `PROBE_FILE` | path of the readable source (`src/probe/browser.js`) |
| `PROBE_DEFAULTS` | `{width: 1440, height: 900, budget: 30000, wait: 1500}` |
| `MIN_PROBE_VERSION` | oldest payload version score() reads (6) |
| `probeSha256()` | sha256 of the compacted source: the identity of a probe build (for a script registry) |
| `buildScrapeDoRequest(url, o)` | the exact GET the client sends (a test keeps it equal to `runProbe`'s request). `o.transport`: `packed` (default), `lite` or `plain`; `length` is the URL as sent, `fits` = under `MAX_REQUEST_URL` |
| `MEASURED_URL_CAP` | 64,372: the longest request URL Scrape.do accepted when measured (64,373 gives 431, longer 414). The cap counts the whole request head, so extra headers lower it |
| `MAX_REQUEST_URL` | 60,000: the client's ceiling, about 7% under the measured cap. Requests: packed probe about 34,000, reduced probe about 57,100, plain probe about 94,100 (refused) |
| `queryValue(s)` | how the client encodes `playWithBrowser`: RFC 3986 lets `$ , : @ / ?` stand unescaped in a query, which saves about 17% |

## 2. Error codes (stable; only ever added)

`BrandscrapeError` has `code`, `retryable`, `details` (status, tries, the runner's error) and `cause`.

| Code | Retryable | When |
|---|---|---|
| `INVALID_URL` | no | not an http(s) URL |
| `INVALID_OPTION` | no | an option out of range (`details.option`) |
| `TOKEN_MISSING` | no | no token passed or in the environment; get one at https://scrape.do (free tier: 1,000 credits) |
| `AUTH_FAILED` | no | Scrape.do answered 401 (wrong token, no credits) |
| `RATE_LIMITED` | yes | Scrape.do answered 429 (plan concurrency) |
| `REQUEST_TOO_LARGE` | no | request URL over the cap (414/431, or the client's own check against `MAX_REQUEST_URL`, 60,000) |
| `DOMAIN_REFUSED` | no | Scrape.do will not scrape the host (not allowed, private or invalid hostname) |
| `PAGE_UNREACHABLE` | yes | 502 "not charged" timeouts on the URL and its www./bare twin, or the site's own 4xx/5xx |
| `BROWSER_UNAVAILABLE` | no | only HTML came back and `fallback: 'none'` |
| `PROBE_FAILED` | yes | the probe threw before measuring and no HTML came back |
| `NETWORK` | yes | the connection to the runner failed |
| `RUNNER_FAILED` | no | a runner threw or returned something else than a RunResult |
| `TIMEOUT` | yes | `timeout` passed |
| `ABORTED` | no | the caller's signal fired |
| `PROBE_INVALID` | no | score() got something that is not a complete payload (incl. `partial: true`) |
| `PROBE_UNSUPPORTED` | no | payload `v` outside 6..`PROBE_VERSION` and not `static` |

## 3. Warning catalogue (stable; only ever added)

A warning means the output exists but may describe less than, or something other than, the page asked for.
Unknown codes from a newer probe: treat as `degraded`. `test/api.test.js` fails when the code emits a code that is
not in this table (`WARNINGS` in `src/errors.js`).

| Code | From | Severity | Meaning |
|---|---|---|---|
| `gate` | probe | wrong_page | bot check, block or age gate; the output describes the gate |
| `region_picker` | probe | wrong_page | a country or language picker, not the site |
| `redirected` | probe | wrong_page | the browser landed on another site |
| `url_changed` | client | wrong_page | the URL did not load; its www./bare twin on another host was measured |
| `subdomain` | probe | info | landed on another subdomain of the same site |
| `static` | client | degraded | no browser result: HTML + CSS analysed (declared styles, no layout) |
| `narrow_viewport` | probe | degraded | laid out narrower than the width asked |
| `one_screen` | probe | degraded | page barely taller than one screen (app shell, locked scroll) |
| `thin_page` / `blank_page` | probe | degraded | under 150 characters of text / none |
| `empty_top` | probe | degraded | nothing visible in the top 150 px: the header was not measured (v8) |
| `consent_left` | probe | degraded | a consent banner stayed on screen after every pass |
| `budget` | probe | degraded | the in-page time budget ran out; a phase was cut short |
| `probe_errors` | client | degraded | some probe phases threw; the rest was measured |
| `csp_lite` | client | degraded | the page's Content Security Policy blocks the packed probe (no `'unsafe-eval'`), so the reduced probe measured it: no page structure and no visible blocks (layout sections, wireframes, preview); buttons, logo and colours without the blocks' corrections |
| `csp_static` | client | degraded | the CSP blocks the packed probe and the reduced probe could not run (over the URL cap, or it failed): the HTML was analysed (comes with `static`) |

## 4. Guarantees

- **Deterministic scoring:** `score()` reads only its arguments (no clock, no randomness, no environment); the
  same payload gives byte-identical JSON (tested).
- **No global mutable state:** the only module-level value is the compacted probe source, computed once from a
  file. Concurrent captures with different tokens do not interact (tested).
- **Inputs are not mutated** (tested on the probe).
- **Cancellation:** `signal` and `timeout` abort the socket in flight and stop every retry.

## 5. Versioning

| Thing | Version | Rule |
|---|---|---|
| npm package | semver | breaking API change = major |
| Probe payload | `v` (integer, now 8) | bumped on every probe change; score() reads 6..current |
| Probe schema | `$id` .../probe/1.json | contract v1 for all payload versions; open objects, loose internals |
| brand.json | `$id` .../brand/1.json | additive within v1; a removal, rename or type change is v2 |
| Error and warning codes | n/a | add-only; never renamed |
