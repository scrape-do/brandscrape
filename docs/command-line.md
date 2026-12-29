# Command line

```bash
brandscrape <url> [more urls] [options]
brandscrape --from-probe probe.json [--out dir]
```

Without installing, put `npx github:scrape-do/brandscrape` where this page says `brandscrape`. Installed in a
project (`npm i github:scrape-do/brandscrape`), use `npx brandscrape`.

## The token

Every run that opens a page needs a Scrape.do token. Get a free one at https://dashboard.scrape.do/signup, then put it
in the environment:

```bash
export SCRAPEDO_TOKEN=your_token          # macOS and Linux
$env:SCRAPEDO_TOKEN = "your_token"        # Windows PowerShell
```

`SCRAPE_DO_TOKEN` works too, and `--token <token>` overrides both.

## Options

| Option | What it does |
|---|---|
| `--out <dir>` | where to write the files. Default: `./brandscrape/<domain>`, without `www.` (`brandscrape/dropbox.com`). With several URLs, each gets a folder `<dir>/<domain>` |
| `--token <token>` | the Scrape.do token, instead of `SCRAPEDO_TOKEN` |
| `--json` | print `brand.json` to the terminal instead of the summary, and write no files |
| `--screenshot` | also save a full-page `screenshot.png` of the visit that was measured |
| `--geo <cc>` | the country to visit from, as a two-letter code: `us`, `de`, `jp` |
| `--super` | use Scrape.do's residential proxies from the start. brandscrape switches to them by itself when a site refuses the first try |
| `--static` | no browser: read the HTML and CSS only. 1 credit, but no page layout, no preview and lower accuracy |
| `--timeout <seconds>` | give up on a URL after this long, retries included |
| `--no-fallback` | fail with `BROWSER_UNAVAILABLE` instead of reading the HTML when no browser result comes back |
| `--save-probe` | also save the raw measurements as `probe.json` |
| `--from-probe <file>` | score a saved `probe.json` again: no browser, no network, no credits |
| `--ai` | add tone, audience and a brand-colour check by Claude. Needs `npm i @anthropic-ai/sdk zod` in the same project and `ANTHROPIC_API_KEY`. Off by default |
| `-h`, `--help` | the built-in help |

## What a run costs

| Run | Scrape.do credits |
|---|---|
| a normal page | 5 |
| a page that loads badly (without its stylesheets, a reload while measuring, a narrow window): one more try | 5 more for each extra try |
| a page with a strict security policy (CSP): a reduced probe runs, in two requests | 10 |
| a site that needs residential proxies (it refused the first try, or showed a bot check) | 25 for the try through them |
| `--static` | 1 |
| `--from-probe` | 0 |

The summary line `source` shows what a run cost. The free plan has 1,000 credits a month: roughly 170 to 200 sites.

## Save once, score again for free

The measurements of a page (the probe) and the scoring are separate. Keep the probe, and you can score it again
later, for example after you update brandscrape:

```bash
brandscrape https://www.dropbox.com --save-probe
brandscrape --from-probe brandscrape/dropbox.com/probe.json --out dropbox-again
```

## Exit status

| Code | Meaning |
|---|---|
| 0 | every URL worked |
| 1 | at least one URL failed; its error code is printed (see [Troubleshooting](troubleshooting.md)) |
| 2 | a wrong command, such as an unknown option |

After `TOKEN_MISSING` or `AUTH_FAILED`, brandscrape stops: every other URL would fail the same way.
