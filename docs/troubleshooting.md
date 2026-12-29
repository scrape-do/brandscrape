# Troubleshooting

When a URL fails, brandscrape prints its error code, for example `dropbox.com: TOKEN_MISSING: ...`. Codes marked
"retryable" may work on a second try.

## Errors

| Code | What happened | What to do |
|---|---|---|
| `TOKEN_MISSING` | no Scrape.do token was found | set `SCRAPEDO_TOKEN` (or `SCRAPE_DO_TOKEN`), or pass `--token`. A free token: https://dashboard.scrape.do/signup |
| `AUTH_FAILED` | Scrape.do refused the token (HTTP 401) | check the token, and that your plan has credits left |
| `RATE_LIMITED` (retryable) | too many requests at once for your plan (HTTP 429) | run fewer URLs at the same time, then try again |
| `DOMAIN_REFUSED` | Scrape.do does not open this site | brandscrape cannot measure it through Scrape.do; try a local browser ([runners](api.md#runners)) |
| `PAGE_UNREACHABLE` (retryable) | the site did not answer, or answered with an error, on its address and on its `www.` twin | open the URL in a browser to check it works, then try again later |
| `TIMEOUT` (retryable) | `--timeout` passed before the run finished | give it more time, such as `--timeout 180` |
| `NETWORK` (retryable) | the connection to Scrape.do failed | check your internet connection, then try again |
| `PROBE_FAILED` (retryable) | the measuring script broke on the page, and no HTML came back | try again; if it keeps failing, [open an issue](https://github.com/scrape-do/brandscrape/issues) with the URL |
| `BROWSER_UNAVAILABLE` | only HTML came back, and you asked for no fallback | drop `--no-fallback` to get a result from the HTML |
| `REQUEST_TOO_LARGE` | the request was over Scrape.do's size limit | update brandscrape; if it persists, open an issue |
| `INVALID_URL` | the address is not an http(s) URL | give a full address, such as `https://www.dropbox.com` (a bare domain also works) |
| `INVALID_OPTION` | an option has a value out of range | check the option's value in [command line](command-line.md) |
| `RUNNER_FAILED` | a runner of your own broke or returned something unexpected | see [runners](api.md#runners) |
| `ABORTED` | your code cancelled the run | none: it was on purpose |
| `PROBE_INVALID`, `PROBE_UNSUPPORTED` | a saved `probe.json` is incomplete, or from a probe version this release cannot read | capture the page again |

## Warnings

A warning means you got the files, but they may describe less than the page, or another page. They are printed in
the summary and stored in `brand.json` under `meta.warnings`.

| Warning | Meaning | What to do |
|---|---|---|
| `gate` | the page was a bot check, a block page or an age gate | try `--super`; with a local browser, use Scrape.do instead |
| `region_picker` | the page asked for a country or language | pass the country page's own URL, or `--geo` |
| `redirected`, `url_changed`, `subdomain` | another site, address or subdomain was measured | check `url` in `brand.json`; pass the final URL |
| `static` | no browser result: the HTML and CSS were read instead (no layout, no preview) | try again, or try `--super` |
| `csp_lite` | the page's security policy blocked the full script; a reduced one ran (no section layouts, no `preview.html`) | nothing to do: colours, fonts, buttons and logo are measured |
| `csp_static` | the reduced script could not run either; the HTML was read | as for `static` |
| `consent_left` | a consent banner stayed on screen | the banner's colours may show in the result |
| `one_screen`, `thin_page`, `blank_page` | the page was barely one screen, had almost no text, or none | check the URL in a browser; it may need a login or a click |
| `narrow_viewport` | the page was laid out narrower than 1440 pixels | layout widths may be off |
| `empty_top` | nothing visible at the top: the header was not measured | check the header values by eye |
| `budget`, `probe_errors` | part of the measuring ran out of time or failed | try again |

The full catalogue, with what each code means for a program: [library API](api.md#3-warning-catalogue-stable-only-ever-added).

## Other problems

| What you see | What to do |
|---|---|
| `npx` asks to install `github:scrape-do/brandscrape` | answer yes, or use `npx -y` |
| `brandscrape: command not found` after `npm i` | run it as `npx brandscrape`; it is installed in the project, not globally |
| `--ai` fails with `Cannot find package '@anthropic-ai/sdk'` | `npm i @anthropic-ai/sdk zod` in the project where brandscrape is installed, and set `ANTHROPIC_API_KEY` |
| the colours look wrong for a site | run it once more with `--screenshot` and compare; if the page itself is right and the result is not, [open an issue](https://github.com/scrape-do/brandscrape/issues) with the URL |
