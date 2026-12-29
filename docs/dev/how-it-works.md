# How brandscrape works

brandscrape turns a website URL into a brand guideline: colours, typography, spacing, radii, shadows, buttons, logo,
the layout of every section, and design tokens. It is measured in a real browser and scored by fixed rules; no AI
model is needed.

## In short

```
URL ─▶ a browser at Scrape.do runs the probe (one request, 5 credits) ─▶ 70-420 KB of measurements
                                                                          │
  brand.json · tokens.json · DESIGN.md · preview.html · brand.css · guide.html ◀── score() (rules, about 10 ms)
```

1. **Probe.** A script runs inside the page through Scrape.do's `playWithBrowser` Execute action. It travels
   gzip-compressed (about 34,000 characters, under Scrape.do's request cap of about 64,000); on pages whose Content
   Security Policy blocks it, a reduced probe without page structure runs instead (warning `csp_lite`). Before
   measuring it hides consent banners and welcome modals and undoes their scroll locks, scrolls once to load lazy
   content, and waits for entrance animations and for the page to stop changing. It then records computed styles
   (colours weighted by area, buttons and what sits behind them, headings, links, inputs, logo candidates with their
   painted colours, CSS custom properties, `@font-face` sources and the font files the page downloaded) and every
   element really on screen, in paint order. Open shadow roots are included.
2. **Light theme.** Headless browsers can report a dark colour scheme. When the page reacts to that, the probe removes
   the dark-mode rules, re-runs the theme with a light preference and measures again. Both themes are reported; light
   is canonical.
3. **Score.** Colour evidence is clustered in OKLab and weighted (the main call to action, the logo's colours, links,
   large coloured areas, design-token variables the page really uses). Shades of one hue merge into a family; a page
   with no real brand colour is reported as monochrome. Typography, spacing, radii, shadows and components come from
   the same measurements. Each section becomes a layout tree cut along its gutters, and runs of the same card collapse
   into one template.
4. **Fallback.** Where Scrape.do serves a page without a browser, brandscrape analyses the HTML and its stylesheets
   instead (`meta.source: "static"`) and says so in a warning.
5. **Warnings.** Every degraded capture carries a typed warning code (`gate` for a bot check, `redirected`, `static`,
   `csp_lite`, `consent_left`, `one_screen`, `narrow_viewport` and others), so a program can see what to trust.

The rest of this page is the detail.

## Goals

- **Rebuildable:** the output must be enough for a developer or a coding agent to build a page that looks
  very similar to the original, without seeing it. Tokens alone are not enough, so the guideline also
  describes the page: nav bar, hero layout, the order of sections with their backgrounds, column grids
  and spacing, container width, cards, footer, labels and breakpoints. This is tested directly (Testing).
- **Consistent:** the same page gives the same answer. Every value is measured or chosen by a rule, and each
  choice carries its evidence.
- **Light on your side:** the browser work runs remotely inside Scrape.do's headless browser. Locally it
  only scores a ~50 KB JSON (milliseconds of CPU, no browser, no GPU).
- **No model by default:** an optional step (`--ai`) answers only judgement questions: tone, audience, and
  which measured colour is the brand's primary when the logo and the main button disagree. It picks between
  measured candidates; it never invents values.
- **Standard outputs:** `brand.json`, W3C DTCG `tokens.json` (format 2025.10), Google `DESIGN.md`,
  `brand.css` (custom properties) and a self-contained `guide.html`.

## Pipeline

```
URL ─▶ Scrape.do render (playWithBrowser Execute: probe.js) ─▶ raw probe JSON ─▶ score() ─▶ Brand
          │ the page needs super and Scrape.do drops the browser            │            │ optional judge()
          └▶ static fallback: HTML + linked CSS, no browser ──────────────┘            ▼
                                                                    exports: json, DTCG, DESIGN.md, css, html
```

1. **Probe** (`src/probe/browser.js`, runs in the remote page). Waits for fonts, walks visible elements in
   the first three viewports and records computed styles as weighted histograms: text and background
   colours by zone (main, slim header, footer, code blocks, overlays such as cookie banners), borders,
   radii, shadows, spacing, font use, headings, paragraphs, links, buttons (fill from the element, its
   `::before`/`::after`, or a full-size child; plus the colour behind it), inputs, logo candidates (with
   their painted fill colours), CSS custom properties from readable stylesheets, `@font-face` sources,
   meta tags, JSON-LD Organization data and framework hints. All colours are normalised to sRGB hex
   through a 1x1 canvas, so `oklch()`, `lab()` and `color()` values work.
   **Page structure** (whole page, after a scroll pass that triggers lazy content): the nav bar (height,
   background, sticky, link style, logo position, CTA), the stack of top-level sections (each with its
   background, vertical padding, alignment, heading, column count, images, buttons, repeated cards), the
   dominant container width and side gutter, card styles (repeated siblings with their own surface),
   small uppercase labels, image radius, footer, and `@media` breakpoints.
   **Before measuring** (probe v6): fixed overlays (consent banners, welcome and locale modals) are hidden and
   their scroll locks undone, again whenever one appears later (a watcher stays on until the screenshot);
   scrolling is instant (`scroll-behavior: smooth` would leave the page mid-scroll); after the scroll pass the
   probe waits for 400ms without new DOM nodes (3s at most), then snaps transitions to their end state.
   **Blocks** (probe v6, read last): every element really on screen, after a visibility test that combines the
   opacity chain, the clip box of overflow-hidden ancestors (carousel slides, tab panels), screen-reader-only
   clips and a reveal-on-scroll allowance below the fold. Text runs grouped under their block element (box,
   style from a deduplicated table, a second style for two-tone text, the full text of headings with styled
   phrases); controls (box, paint, padding, label, icon with its markup or URL, menu flag, href); pictures
   (img, video, canvas, iframe, inline svg up to 6 KB, CSS background images, with URL, natural size and
   object-fit/position); painted surfaces (fill, border by side, radius, shadow, gradient, sticky/fixed). Home
   links are kept whole as **logo groups** (mark, wordmark, live text, tiles behind them).
2. **Light pass.** A remote browser may emulate a dark colour scheme. When it does and the page reacts
   (dark media rules or a small inline theme script), the probe deletes the dark media rules, re-runs the
   theme script with a light `matchMedia`, and measures colours again. Both themes are reported; the light
   one is canonical.
3. **Fetch** (`src/scrapedo.js`). `render=true&blockResources=false&returnJSON=true` (blocked CSS would make
   every computed style wrong). A 400 that asks for `super=true` is retried with it. A 200 without
   `actionResults` means the browser was dropped: the returned HTML goes to the static fallback.
4. **Static fallback** (`src/static.js`). Parses the HTML and up to 8 linked stylesheets into the same raw
   shape (declared, not computed: lower confidence, `meta.source = "static"`).
5. **Score** (`src/score/`). Pure functions, no I/O:
   - colours: weighted evidence (background area, text, links, header SVG fills, logo fills, filled
     buttons by prominence, outline buttons, `theme-color`, CSS variables confirmed by use), clustered in
     OKLab (ΔE < 0.05), shade families merged (same hue within 12°, ΔE < 0.13, the logo's member is the face).
     Primary = strongest chromatic family; a page with no real chromatic signal is a monochrome brand
     (main button, else logo, else darkest text). Also reported: `logo` colour, `action` colour (main
     button), declared brand variables.
     **Background** (v6): the body's colour (else html's, else the largest area of the first screens), checked
     against the whole page: at each height the last-painted full-width box shows (a gradient as its mean colour,
     a full-width photo as nothing). The other lightness wins when it shows on more than half of the page, or on
     most of the measured page when body and html paint nothing.
     A button whose fill is the same as what is behind it, inside a border of another colour, is an outline
     button, never the `action` fill. The logo is recorded once, in the rendered theme; when the light pass is
     canonical its colours (fills, tile, the SVG's own fill attributes) are repainted through the header SVG fill
     table both passes measured (same position, same weight).
   - typography: heading, body and mono families with their source (Google Fonts, Adobe Fonts,
     self-hosted, system), the scale (display, h1-h4, body: size, weight, line height, letter spacing).
     With v6 layout trees, h2 = what section titles look like (per section below the hero, its largest h2-h4
     heading; the size at least half of them share, else the median), h3/h4 = the next smaller heading sizes
     inside sections; needs 3+ titled sections, else the first screens' tags. The body stack is the stack
     measured on text whose first family is the body family (the `<body>` element may keep Times New Roman).
   - layout: spacing base unit (largest of 8/6/5/4 that fits 60% of spacing values) and scale, radius
     scale, shadows, primary and secondary button, input.
   - logo: scored candidates (links home, in a header, named logo/brand/domain, alt = brand, top of page,
     size), returned as a standalone SVG or an image URL; fallbacks: JSON-LD logo, apple-touch-icon. With v6
     data, the home-link group holding the chosen candidate is composed into one SVG as drawn (mark + wordmark
     at their offsets) when it shows more than the mark; `logo.anatomy` says what the pieces are, and its colours
     are those of every piece. More candidates from the v6 blocks: the picture inside a home link in the nav bar
     (an img, inline SVG or CSS background image) and a first-screen picture whose alt or aria-label is the brand
     name. A home link is `/`, a locale path or an index/home page on the same site. A candidate inside the nav
     bar is in the header (a fixed header reported as an overlay included); one outside the page (a closed menu)
     counts only when it names the brand; a picture linking to another page of the site that does not name the
     brand is a nav item. Brand names match on letters only; a page name ("Home") is never the brand name.
   - wireframes (`src/score/wire.js`, v6 data): leaves (text, controls, pictures) and surfaces; inline links and
     styled phrases fold into their paragraph or heading; text inside a control is its visible label. The
     header becomes rows (split by painted bands, then by vertical overlap) of left/centre/right groups with
     item positions. Each section becomes a tree by recursive XY cut (rows or columns, whichever gutter is
     wider; overlapping boxes become layers with painted boxes behind pictures behind text), leaves nested in
     their smallest containing card, and runs of siblings with one signature (or cards of one size and paint)
     collapsed into a repeat with each item's text. A block belongs to the innermost of nested sections.
     Dense live-HTML product mock-ups are summarised, not itemised.
     **Nav bar** without a usable header element (none, or one that had slid above the page when measured): the
     first row in the top 420px holding the home-link logo and two controls, or three controls spread over a
     third of the width (above the first big headline), extended to the painted bar around it.
     **Missed sections:** when the probe's stack has under three content sections and either none or one spanning
     more than two screens, that stretch is cut from the blocks: where the shown colour changes and in the middle of
     72px+ empty gaps, never through an element; pieces under 120px or with under two elements join the one above.
     A "footer" that starts in the top half and spans 1.5+ screens is a wrapper, not the footer.
     **Recorded values:** the probe caps long CSS values, so shadows, gradients and transitions keep only their
     whole layers (a curve cut off becomes "0.2s with a cubic-bezier easing curve"); link labels are their first
     line (a second, cut-off copy or "opens in a new tab" is dropped); an item whose only text is its link label
     has it as its title. In DESIGN.md a repeat spells out item 1 as the template and lists items 2..n by text.
6. **`--ai` mode** (`src/ai/`, optional). One structured-output call to a language model with the measured
   candidates described in words. Fields it sets are marked `source: "model"`.
7. **Export** (`src/export/`).

## Output (`brand.json`, abridged)

```json
{
  "url": "https://example.com/", "brandName": "Example", "colorScheme": "light", "monochrome": false,
  "colors": { "primary": "#0061FE", "secondary": null, "accent": null, "background": "#F7F5F2",
              "surface": null, "textPrimary": "#1E1919", "textSecondary": "#736C64", "link": null,
              "border": "#D6D1C9", "logo": "#0061FE", "action": "#0061FE" },
  "themes": { "light": {}, "dark": {} },
  "declaredBrandColors": [{ "hex": "#0061FE", "var": "--brand-blue" }],
  "palette": [{ "hex": "#0061FE", "weight": 139.3, "neutral": false }],
  "typography": { "fontFamilies": {}, "fontSources": {}, "stacks": {}, "scale": {},
                  "faceFiles": [{ "family": "Sharp Grotesk", "weight": "500", "style": "normal", "url": "https://..." }] },
  "layout": { "container": "1344px", "header": [{ "y": 57, "height": 72, "groups": [{ "align": "left", "items": [] }] }],
              "bands": [{ "y": 129, "height": 726, "background": "#F7F5F2" }],
              "sections": [{ "kind": "hero", "y": 129, "height": 726, "wire": { "content": {}, "tree": {} } }] },
  "spacing": { "baseUnit": 4, "scale": [4, 8, 16, 24] },
  "radius": { "scale": ["4px", "12px"], "button": "12px", "input": "8px" },
  "shadows": [],
  "components": { "buttonPrimary": {}, "buttonSecondary": {}, "input": {} },
  "logo": { "type": "svg", "svg": "<svg ...>", "src": null, "width": 140, "height": 25,
            "anatomy": "mark 30x25, wordmark 93x22 17px to its right", "colors": ["#0061FE"], "reasons": [] },
  "images": { "favicon": "", "appleTouchIcon": "", "ogImage": "", "ldLogo": null },
  "designTokens": { "--brand-blue": "#0061FE" },
  "evidence": { "primary": ["button \"Get started\" (96.3)", "logo (25.0)"] },
  "confidence": { "primary": 0.84, "logo": 0.95 },
  "personality": null,
  "meta": { "source": "browser", "renderedScheme": "dark", "lightPass": true, "probeVersion": 8,
            "scrapedo": { "cost": 5, "super": false, "ms": 6200 }, "version": "0.2.1" }
}
```

## Non-goals

Multi-page crawling, hover/focus states, motion, breakpoints, image palettes from photos, a hosted API.

## Testing

- Unit tests (`node --test`): colour maths, each scorer part, exporters, the static fallback, the AI step
  with a stubbed fetch, the CLI on a fixture.
- Regression set: 21 recorded probes in `test/fixtures/` with the expected primary colour per site,
  split into the 13 sites the rules were tuned on and 8 held out. `npm run eval` prints both scores;
  the held-out score is the one to quote.
- **Rebuild test:** for a few sites, a fresh coding agent gets only `DESIGN.md`, the logo and the icons (no
  URL, no screenshot, no `preview.html`) and builds the homepage. Rebuilds and originals are rendered at the
  same viewport and scored (`scripts/rebuild_versus.py`: first-screen SSIM and colour grid, page colour bands,
  palette overlap), each against its own original and against the other sites' as a baseline. Arms compared
  on the same originals: builders given another tool's output (a paid service's JSON output plus the page as
  markdown), builders given our `DESIGN.md`, and `preview.html` (no model) as the ceiling of what the measurements hold. Layout rules are
  tuned on dropbox.com, linear.app and mailchimp.com only; notion.com, hubspot.com and zapier.com are held out.
- Validators: `npx @google/design.md lint` on the generated `DESIGN.md`; the DTCG output is checked
  against the 2025.10 value shapes (colour object, dimension object, numeric line height).
