# Shared-field checks: brandscrape against a neutral reference visit

`compare.py` reads the thresholds from the json block below and refuses to grade if this file's sha256 differs from
`CHECKS.sha256`, so a threshold cannot change without a new hash. The thresholds were set on development sites only
(sets A and B): 50 domains (3 per category from A, 2 per category from B, seed 4242), their reference visits and
brandscrape outputs of the A/B captures.

## Ground truth: the reference visit (`refvisit.mjs` + `ref-page.js`, not brandscrape code)

One Scrape.do browser request per domain with the page parameters brandscrape is judged on: `https://<domain>/`,
render, resources not blocked, 1440x900, geoCode us, 1.5 s wait (www.<domain> once when Scrape.do cannot load the bare
domain). The in-page script:
- light preference: the remote browser reports `prefers-color-scheme: dark`; dark/light media conditions are swapped and
  a `light dark` root colour-scheme is set to light, so the page shows its light theme (what brandscrape calls canonical);
- removes blocking overlays and keeps doing so until the last screenshot: modal dialogs and backdrops covering >20%
  (named modal/popup/dialog/newsletter..., or aria-modal), full-screen translucent backdrops, and consent boxes (the
  outermost fixed/sticky box around an accept/reject/got-it button that mentions cookies/consent/privacy/your data);
- records the first visible `h1` (else the biggest text on the first screen), the top three filled CTAs in the first two
  screens (link/button, 1,200-80,000 px2, opaque fill differing from what is behind it, scored by size x first-screen x
  contrast), body and html background colours, a 12x8 grid of "what paints here" points on each of the first four
  screens (topmost picture/background image/gradient/opaque fill; pictures and gradients excluded from the tally), and
  every text run in those screens with its computed family/size/weight/colour and what paints behind it (body text =
  12-24 px, not in a link, button, heading, header, nav or footer; headings = h1-h3);
- then four viewport screenshots: the first screen and the page scrolled by 1, 2 and 3 screens (a full-page screenshot
  leaves scroll-revealed sections blank). A shot past the end of the page is dropped.

A site is **not gradable** (n/a) when the reference visit failed, has no screenshot, or its title is a
gate (`gate_title`). A field is n/a when the reference cannot settle it (below).

## Fields, mapping and checks

Colours are compared as OKLab distance with toe-corrected lightness Lr (as in OKLrab) (plain OKLab puts #000000 and
#0A0B0D 0.14 apart; with Lr 0.059). "Present on the screenshots" = share of pixels within `presence_dE` (screens
downsampled to 480 px wide, nearest neighbour, so flat colours stay exact).

| field | brandscrape (`brand.json`) | right when |
|---|---|---|
| brand name | `brandName` | its letters equal the domain label, the final host's label, `og:site_name`, or a title segment of 1-3 words; or it has at most 4 words and contains the domain label; or (3+ letters) it is contained in the label. A page title used as the name is wrong. |
| logo | `logo.svg` file, else `logo.svg`/`logo.src` | it renders in Chromium as an `<img>` (decodes, non-zero size) and is not blank: painted (alpha>32) share >= `logo_min_cover` and >= `logo_min_pixels`, and not one flat opaque box. URLs are fetched by the browser with the site as referrer; when refused to this machine (401/403/407/429/5xx) once more as a US visitor through Scrape.do; refused both ways = n/a; 404 etc. = wrong. Whether it is the right logo is left to the judges. |
| colour scheme | `colorScheme` | equals the reference scheme: dark-pixel share (Lr < `dark_L`) over the screenshots >= `dark_share_hi` = dark, < `dark_share_lo` = light; in between, the lightness of the reference background decides (none: share >= 0.5 = dark). |
| primary | `colors.primary` | chromatic (OKLab chroma >= `neutral_chroma`): present on >= `presence_vp` of the first screen, or on average >= `presence_page` of the screens, or >= `presence_header` of the header band (top `header_band` of the first screen, where logos sit), or within `same_dE` of a reference CTA fill. Neutral: the same, and only if the reference's top CTA is also neutral (or there is none). |
| background | `colors.background` | within `bg_dE` of the reference background: the document's own background (body, else html, else the white canvas), or else the most-sampled painted colour, whichever comes first that shows on >= `bg_confirm_share` of the screenshot pixels and on >= `bg_sample_share` of the sampled points. None qualifies: n/a. |
| text | `colors.textPrimary` | within `text_dE` of the body-text colour with the most characters on the reference background, or of the heading colour with the most characters on it (groups whose colour has contrast < `text_min_contrast` with what is behind them are misreads and skipped). Neither exists: n/a. |
| heading font | `typography.fontFamilies.heading` | same family as the reference h1's first family or its rendered family (see font names). |
| body font | `typography.fontFamilies.body` | same family as the first or rendered family of the body-text group with the most characters. No body text: n/a. |
| button fill | `components.buttonPrimary.background` | within `same_dE` of one of the reference's top `cta_top` CTA fills. No filled CTA on the reference: n/a (all three button fields). |
| button text | `components.buttonPrimary.textColor` | within `button_text_dE` of the text colour of the CTA matched by fill (else the top CTA). |
| button radius | `components.buttonPrimary.borderRadius` | both pill (>= `pill_px`, or >= half the button height; 50% = pill), or within max(`radius_abs_px`, `radius_rel` x reference) px. |

Font names: first family of a stack, quotes and next/font hashes (`__Inter_d65c78`) removed, lower-cased letters and
digits only. Same family = equal; or equal after stripping `font_suffixes` (optical size, weight and packaging tags:
"GT Walsheim" = "GT Walsheim Medium", "Rebel Sans Display" = "Rebel Sans Text"); or one is the other plus at most
`font_prefix_slack` letters (circular / circularxx); or both are system UI stacks.

## Grades

- **right** / **wrong** as above; **missing**: brandscrape returned nothing for the field, or did not capture the site.
- **flagged**: wrong or missing, and brandscrape itself warned: any warning code in `brand.meta.warnings` (probe and
  client warnings: static, narrow_viewport, one_screen, thin_page, blank_page, redirected, subdomain, url_changed,
  gate, region_picker, consent_left, probe_errors, budget) flags every field; `confidence.primary` < `low_confidence`
  flags primary; `confidence.logo` < `low_confidence` flags logo. A right value stays right when warned.
- **n/a**: not gradable (site or field, see above); excluded from the counts.
- Captured: a `brand.json` (browser, or the static fallback, which always carries the `static` warning).

## Calibration evidence (set A/B only)

- Colour presence: each reference's own top CTA fill (38 sites) vs other sites' chromatic CTA fills far (dE > 0.15)
  from every colour the reference names (1,001 pairs). Threshold 0.002 (first screen or screen average) finds 38/38
  own fills and 3.8% of the foreign ones (0.001: 5.7%, 0.003: 92% / 2.7%). Header band at 0.001: 1.5% of foreign
  fills; it catches small logos (Lyft pink 0.0037, Xiaomi orange 0.0020, Shopify green 0.0015, Toyota red 0.0039) that
  the screen-wide share misses.
- Problems found and fixed in the reference before the thresholds were fixed (by looking at the calibration screenshots): a
  full-page screenshot left scroll-revealed sections black (n26, Xiaomi) -> four scrolled viewport shots; consent
  banners that appear late (Miro, n26, SendGrid "OK, got it") -> a watcher until the last shot and wider button labels;
  hidden skip links, footer links and unstyled SEO links counted as body text -> links, nav, header, footer excluded;
  pictures painted by pseudo-elements read as section colours -> backgrounds confirmed by pixels and by samples; a
  0.0 distance read as "missing" (`de() or 9`) -> `d9()`.
- Confidence threshold 0.5: brandscrape's primary confidence floors at 0.5. Fixed a priori at the midpoint, not tuned.

```json
{
 "presence_dE": 0.03,
 "presence_vp": 0.002,
 "presence_page": 0.002,
 "header_band": 0.18,
 "presence_header": 0.001,
 "same_dE": 0.05,
 "bg_dE": 0.04,
 "bg_confirm_share": 0.05,
 "bg_sample_share": 0.15,
 "text_dE": 0.07,
 "text_min_contrast": 2.0,
 "button_text_dE": 0.07,
 "neutral_chroma": 0.04,
 "dark_L": 0.5,
 "dark_share_lo": 0.4,
 "dark_share_hi": 0.75,
 "cta_top": 2,
 "pill_px": 100,
 "radius_abs_px": 2,
 "radius_rel": 0.25,
 "font_suffixes": ["webfont", "web", "variable", "var", "vf", "regular", "roman", "book", "text", "display", "std", "thin", "extralight", "light", "medium", "semibold", "demibold", "bold", "extrabold", "heavy", "black"],
 "font_prefix_slack": 3,
 "low_confidence": 0.5,
 "logo_min_cover": 0.003,
 "logo_min_pixels": 30,
 "logo_flat_std": 3,
 "gate_title": "^(just a moment|access denied|attention required|403|forbidden|pardon our interruption|are you a robot|security check|captcha)"
}
```
