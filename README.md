# brandscrape

Turn a website into its brand guide: colours, fonts, spacing, buttons, logo and the layout of every section, measured
in a real browser.

[Where to use it](#where-to-use-it) · [Install](#install) · [Use it](#use-it) · [What it gives you](#what-it-gives-you) ·
[Make it yours](#make-it-yours) · [Docs](docs/README.md)

Copying a brand from a website by hand takes an hour. You pick colours one by one, guess the fonts, measure the
buttons and sketch the layout. brandscrape does it with one command.

It opens the page in a real browser and measures what is painted on the screen, so you get the values the site really
uses, not guesses. Fixed rules turn the measurements into the brand guide: the same measurements always give the same
answer, and each choice comes with the evidence behind it. No AI model is needed.

## Where to use it

| You want | The usual way | With brandscrape |
|---|---|---|
| **A coding agent (an AI that writes code) to build pages in a brand's style** | screenshots and a long prompt; the agent guesses the rest | `DESIGN.md`: the measured colours, fonts and spacing, plus every section's layout with its text and pictures |
| **Design tokens from a live site:** colours, fonts and sizes as a file that design tools read | a colour picker and an afternoon in the browser's developer tools | `tokens.json` in the W3C format, and `brand.css` for stylesheets |
| **A brand sheet for a pitch, an audit or a competitor review** | screenshots and colour codes pasted into slides | `guide.html`: swatches, fonts, buttons, spacing and a map of the page |
| **Brand data for many sites, in your own code** | a scraper and a set of rules for every site | the JavaScript library: `brand.json`, error codes your code can act on, and warnings |

A website shows only part of a brand. For the official rules (logo use, tone of voice, print colours), ask the brand.

## Install

You need [Node.js](https://nodejs.org) 20.3 or newer and [git](https://git-scm.com) (npm uses it to install from
GitHub). brandscrape installs from GitHub; it is not on npm.

Running it on a website needs a Scrape.do token. A free one takes a minute: get it first, as
[Where the pages come from](#where-the-pages-come-from) shows. Then choose one of the two ways:

| To | Command |
|---|---|
| run it with nothing to install | `npx github:scrape-do/brandscrape <url>` |
| add it to your project, then run it there | `npm i github:scrape-do/brandscrape`, then `npx brandscrape <url>` |

Or let an AI coding assistant set it up. Give it this line:

> Set up brandscrape on this computer. Follow https://raw.githubusercontent.com/scrape-do/brandscrape/main/SETUP.md

## Use it

Open a terminal (on Windows, PowerShell) in the folder where you want the results. Put your token in the
environment; it stays set until you close the terminal.

```bash
export SCRAPEDO_TOKEN=your_token          # macOS and Linux
```

```powershell
$env:SCRAPEDO_TOKEN = "your_token"        # Windows PowerShell
```

Then give brandscrape a URL. If `npx` asks to install brandscrape, answer `y`.

```bash
npx github:scrape-do/brandscrape https://www.dropbox.com
```

It prints a short summary: the main colours and fonts, the content width, the number of sections, the menu bar
height, the footer columns, and why it picked the logo.

```
Dropbox  (https://www.dropbox.com/)
  colours     primary #0061FE · secondary #0B2C9E · accent #0077C0 · background #FFFFFF · text #1E1919
  fonts       Sharp Grotesk / Atlas Grotesk Web
  layout      container 1344px · 16 sections · nav 72px · footer 6 cols
  logo        svg (links home, in header, named logo/brand, alt = brand, top of page)
  source      browser · 5 credits
  written     brandscrape/dropbox.com
```

The files are now in `brandscrape/dropbox.com/`. Open `guide.html` in your browser to see the result.

The CLI reads the token from `SCRAPEDO_TOKEN` (or `SCRAPE_DO_TOKEN`), or from `--token <token>`. Scrape.do counts
credits for each page it opens. A normal run costs 5 credits, 10 on pages with a strict security policy (CSP), and 25
when a site needs residential proxies (home internet addresses, which sites block less). On the free plan of 1,000
credits a month, that is roughly 170 to 200 sites. When a page loads badly, brandscrape tries again, and each extra
try is charged. The colours and the section count change when the site changes its page.

| Option | What it does |
|---|---|
| `--out <dir>` | where to write the files (default `./brandscrape/<domain>`) |
| `--token <token>` | the Scrape.do token, instead of `SCRAPEDO_TOKEN` |
| `--json` | print `brand.json` instead of the summary, and write no files |
| `--screenshot` | also save a full-page `screenshot.png` |
| `--geo <cc>` | the country to visit from, for example `--geo de` |
| `--super` | use residential proxies from the start (brandscrape switches to them on its own when a site refuses) |
| `--static` | no browser: read the page's HTML and CSS only. 1 credit, but no layout, no `preview.html` and lower accuracy |
| `--timeout <s>` | give up on a URL after this many seconds |
| `--no-fallback` | fail instead of reading the HTML when no browser result comes back |
| `--save-probe` | also save the raw measurements as `probe.json` |
| `--from-probe <file>` | rebuild the files from a saved `probe.json`, offline and for free |
| `--ai` | optional: tone, audience and a brand-colour check by Claude. Works in a project with `npm i @anthropic-ai/sdk zod` and `ANTHROPIC_API_KEY` |
| `-h`, `--help` | the built-in help |

Give several URLs to do several sites; each goes into a folder named after its domain. For scripts: the exit status is
0 when every URL worked, 1 when one failed (its error code is printed), and 2 for a wrong command. All the details:
[command line](docs/command-line.md).

## Where the pages come from

brandscrape needs a real browser that can open the page. The command uses [Scrape.do](https://scrape.do), a web
scraping API from the team behind brandscrape. Scrape.do opens the page in its browser, gets past consent banners and
most bot checks, and runs brandscrape's measuring script inside the page. Your computer then scores the measurements
and writes the files.

1. Get a [free token](https://dashboard.scrape.do/signup).
2. Put it in `SCRAPEDO_TOKEN`, as in [Use it](#use-it).

From your own code you can also run the browser on your own computer, for free: see [Make it yours](#make-it-yours).
Sites that block bots will then often show a bot check instead of the page, and brandscrape warns you when that
happens.

## What it gives you

| File | What comes out |
|---|---|
| `DESIGN.md` | a brief for coding agents: colours, fonts, spacing, and every section of the page as a layout with its text, pictures and font files. It follows the [DESIGN.md](https://github.com/google-labs-code/design.md) format |
| `tokens.json` | design tokens in the [W3C format](https://www.designtokens.org/): colours, fonts, text sizes, spacing, rounded corners and shadows |
| `brand.css` | the same values as CSS variables (`--brand-*`) |
| `guide.html` | a brand guide for people: swatches, font samples, buttons, spacing and a map of the page |
| `preview.html` | the page rebuilt from the measurements alone, as a first look (full browser runs only) |
| `brand.json` | everything above in one file, with the evidence for each choice ([JSON Schema](schema/brand.schema.json)) |
| `logo.svg` or `logo.png` | the logo as drawn on the page: SVG when the site draws it as SVG, otherwise the site's own image file, usually PNG (a JPEG stays `logo.jpg`) |
| `logo-mark.svg` | the mark alone, when the logo has a separate mark |
| `assets/icon-N.svg` | the icons that `DESIGN.md` refers to |

With `--screenshot` and `--save-probe` you also get `screenshot.png` and `probe.json`. What each file holds:
[outputs](docs/outputs.md).

## How well it works

We tested brandscrape against five open-source tools and one paid API in December 2026. We call the paid API "paid
service 1" and do not name it.

**Brand fields.** We checked 11 fields: name, logo, colour scheme, main colour, background, text colour, heading font,
body font, and the main button's fill, text colour and corners. A field a tool does not return counts as wrong. Share
right on 38 sites:

| Tool | Fields right |
|---|---|
| brandscrape | 82% |
| paid service 1 | 83% |
| [dembrandt](https://www.npmjs.com/package/dembrandt) | 72% |
| [brandmd](https://www.npmjs.com/package/brandmd) | 46% |
| [designlang](https://www.npmjs.com/package/designlang) | 42% |
| [OpenBrand](https://www.npmjs.com/package/openbrand) | 23% |
| [extract-design-system](https://www.npmjs.com/package/extract-design-system) | 13% |

brandscrape and paid service 1 are level. On 5 of the 38 sites, a fault in our test setup cut brandscrape's capture
short; on the other 33 sites, brandscrape got 87% right and paid service 1 got 86%.

**Rebuilding pages.** Coding agents got one tool's output, with no URL and no screenshot, and rebuilt the first
screen of 5 sites. A blind AI judge, which did not know which tool was behind each page, ranked the page built from
brandscrape's `DESIGN.md` first on all 5. It was also the closest to the real page in an image comparison (SSIM, where
1.0 means identical): 0.67, against 0.51 to 0.56 for paid service 1, dembrandt, designlang and brandmd.

**Method.** 40 homepages, 4 drawn at random from each of 10 categories; 38 had a usable reference. Each tool ran its
documented default (the open-source tools in a local browser), and every answer was checked against a separate
browser visit of the same page. The reference visit and the grader are in [bench](bench/README.md).

## Make it yours

brandscrape is also a JavaScript library. Capture and scoring are separate steps, so you can keep a capture and score
it again later, offline and for free. In a project where you ran `npm i github:scrape-do/brandscrape`, put this in a
file such as `brand.mjs` and run `node brand.mjs`. Each capture costs credits, like a run of the command.

```js
import brandscrape, { capture, score, writeAll } from 'brandscrape';

// measure and score (the token comes from SCRAPEDO_TOKEN)
const { brand } = await brandscrape('https://www.dropbox.com');
// write every file
await writeAll(brand, './dropbox');

// or in two steps: capture once, keep `cap` as JSON if you like, and score it as often as you like
const cap = await capture('https://www.dropbox.com');
const again = score(cap.probe, { url: cap.url, meta: cap.meta, warnings: cap.warnings });
```

| You want | Use |
|---|---|
| the browser on your own computer, for 0 credits | `capture(url, { runner: playwrightRunner() })` from `brandscrape/runners`, after `npm i -D playwright` and `npx playwright install chromium` |
| another browser service | a runner of your own: an object with a `run()` method ([runners](docs/api.md#runners)) |
| the measuring script without this client | `brandscrape/probe`: `probeSource()`, `buildScrapeDoRequest()` |
| to check the output in your code | the JSON Schemas `brandscrape/schema/brand.json` and `brandscrape/schema/probe.json` |
| TypeScript | the types ship with the package |
| errors your code can act on | `BrandscrapeError`, with a stable `code` and a `retryable` flag |

The full reference: [library API](docs/api.md).

## Good to know

- **One page per URL.** brandscrape measures the page you give, at 1440 pixels wide. It does not follow links, and it
  does not measure hover states, animations or the mobile layout.
- **Strict security policies.** Some pages forbid scripts like brandscrape's full measuring script (a strict Content
  Security Policy). On those pages a reduced probe runs: no section layouts and no `preview.html`, 10 credits, and the
  warning `csp_lite`.
- **Some domains are refused.** Scrape.do does not open some sites; brandscrape then stops with the error
  `DOMAIN_REFUSED`. A few others come back without a browser; brandscrape then reads the HTML and adds the warning
  `static`.
- **Warnings say what to trust.** When a capture goes wrong (a bot check, a redirect, a page of one screen), you still
  get the files, with a warning code that says what happened.
- **Fonts are listed, not copied.** Font files appear by their web address and are not downloaded. Check each licence
  before you use a font.
- **Speed.** A run usually takes 10 to 40 seconds, most of it waiting for the page to settle.

## Help

[Troubleshooting](docs/troubleshooting.md) explains every error code and warning. For anything else, or for a site it
reads badly, [open an issue](https://github.com/scrape-do/brandscrape/issues). To work on brandscrape itself, start
with [AGENTS.md](AGENTS.md).

## Built on

[node-html-parser](https://github.com/taoqf/node-html-parser) reads pages when no browser result comes back. The
outputs follow the [DESIGN.md](https://github.com/google-labs-code/design.md) format and the
[W3C Design Tokens](https://www.designtokens.org/) format. Made by [Scrape.do](https://scrape.do).

## License

[Apache-2.0](LICENSE). Credits: [NOTICE](NOTICE). The brandscrape and Scrape.do names and logos are not licensed.
