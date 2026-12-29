# Outputs

One run writes one folder, `brandscrape/<domain>/` unless you pass `--out`. Every file comes from the same
measurements, so they agree with each other.

| File | For | Written when |
|---|---|---|
| `DESIGN.md` | coding agents and developers | always |
| `tokens.json` | design tools and theme builds | always |
| `brand.css` | stylesheets | always |
| `guide.html` | people | always |
| `preview.html` | a first look at the measurements | full browser runs (not `--static`, not the reduced probe of `csp_lite`) |
| `brand.json` | programs | always |
| `logo.svg`, or `logo.png` and other image types | anything that needs the logo | a logo was found |
| `logo-mark.svg` | the mark without the wordmark | the logo has a separate mark |
| `assets/icon-N.svg` | the icons `DESIGN.md` names | the page has inline icons |
| `screenshot.png` | checking the result against the page | `--screenshot` |
| `probe.json` | scoring again later (`--from-probe`) | `--save-probe` |

## DESIGN.md

A brief a coding agent can build from. It follows the [DESIGN.md](https://github.com/google-labs-code/design.md)
format and passes `npx @google/design.md lint`:

- a YAML header with the tokens (colours, typography, spacing, radii);
- **Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Components**: the measured values in words;
- **Page structure** (full browser runs): the header rows and every section of the page as a nested layout (rows,
  columns, repeated cards) with positions, widths, gaps, text, fonts, and the addresses of pictures and font files;
- **Do's and Don'ts**.

`DESIGN.md` refers to `logo.svg` and `assets/` next to it. Hand the whole folder to an agent, not the file alone.

## tokens.json

[W3C Design Tokens](https://www.designtokens.org/) (format 2025.10), for design tools and theme builds that read that
format: `color`, `font`, `spacing`, `layout`, `radius` and `shadow` groups.

## brand.css

The same values as CSS custom properties on `:root`: `--brand-color-*`, `--brand-font-*`, `--brand-text-*` (sizes
and weights), `--brand-space-*`, `--brand-radius-*`.

## guide.html

One HTML file for people: colour swatches, type specimens, buttons, a card, spacing, and a to-scale map of the page.
It opens in any browser and loads the site's own fonts from the web when it can.

## preview.html

The page put back together from the measurements alone: every band, box, picture and line of text where it was, in
the site's own fonts. It is a check of what was measured, not a copy of the site, and pictures load from the site.

## brand.json

Everything in one object, with the evidence behind each choice. JSON Schema: [schema/brand.schema.json](../schema/brand.schema.json)
(also `brandscrape/schema/brand.json` from the package).

| Field | What it holds |
|---|---|
| `brandName`, `url` | the brand's name and the page measured |
| `colorScheme`, `monochrome` | light or dark; whether the brand has no real brand colour |
| `colors` | primary, secondary, accent, background, surface, text, link, border, the logo's colour and the main button's fill |
| `palette`, `shades`, `declaredBrandColors` | every measured colour with its weight; shade families; brand colours declared in the CSS |
| `typography` | font families and where they come from, the type scale, and the font files the page loaded |
| `spacing`, `radius`, `shadows` | the spacing unit and scale, corner radii, shadows |
| `components` | primary and secondary button and input: colours, font, height, padding, radius, label |
| `layout` | container, gutters, header rows, the stack of sections with a layout tree each, footer, breakpoints |
| `logo` | the logo as drawn: SVG or image, size, colours, position, and why it was chosen |
| `character` | seven measured traits (corners, contrast, colour, density, type scale, elevation, typefaces), each a word with its number |
| `evidence`, `confidence` | why each colour was chosen, and how sure the choice is |
| `personality` | tone and audience, only with `--ai` (marked `source: "model"`) |
| `meta` | how it was measured: browser or HTML only, credits, warnings, probe and package versions |

## The warnings

When a capture went wrong, the files are still written and `meta.warnings` says what to trust: for example `gate`
(the page was a bot check), `redirected` (another site loaded), `csp_lite` (no section layouts) or `static` (HTML only,
no browser). The full list: [Troubleshooting](troubleshooting.md#warnings).
