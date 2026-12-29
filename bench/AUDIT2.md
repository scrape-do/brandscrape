# Checker v2 (`bench/audit2.mjs`)

Checker v1 (`bench/audit.mjs`) with its known false positives and blind spots fixed, plus three checks against the
live page. The statuses are the same as v1: pass, flagged (a check failed, but brandscrape warned) and silently wrong.
A check v2 cannot run (no live screenshot, no reference input) is `skipped` and does not fail the site.

```bash
node bench/audit2.mjs <capture dir[,dir2]> --out <dir> [--code <brandscrape root>]
     [--previews <previewsim.json>] [--refchecks <refchecks.json>]
```

`--previews` is the output of `bench/compare/previewsim.py`, `--refchecks` the output of `bench/compare/refchecks.py`.
Without them, those checks are reported as skipped.

## What changed from v1

| check | v1 | v2 |
|---|---|---|
| logo (name test) | an image logo fails when its alt, as one letter string, neither contains nor is contained in the domain's first label | words that name nothing are dropped first (logo, home, link to, header, white, primary, website, app...); the alt names the brand when nothing is left, when a word of 3+ letters is inside the label, when its initials abbreviate the label (Electronic Frontier Foundation = eff), or when a 2-3 letter word runs through the label from its first letter (hw = hostelworld, AP = apnews). File-name test unchanged. |
| sections | > 30% of sections have a layout tree with no leaves; a section with no tree at all counted as fine | content sections only (not nav, announcement, footer or decorative bands); a section with no tree or no leaves is empty; sections stacked at one height (carousel slides, scroll panels) count once, laid out if any has a tree; fail when > 30% of content sections are empty |
| preview_matches (new) | - | preview.html's first screen vs the live first screen of the same visit (the capture's own screenshot): fail when SSIM (144x90 grey, 8x8 windows) < 0.55 or the mean OKLab distance of a 16x10 colour grid > 0.20, or when there is no preview.html or it does not render. `bench/compare/previewsim.py`, fair renderer below. |
| button_matches (new) | - | the primary button's fill within 0.05 (OKLab, toe-corrected L) of one of the reference visit's top two filled CTAs (`compare/CHECKS.md`); fail on another fill or no button where the reference has one; n/a passes. `bench/compare/refchecks.py` |
| fonts_match (new) | - | heading family = the reference h1 family or any reference heading group with >= 20% of heading characters, and body family = the top body-text group or any with >= 20%; the `CHECKS.md` font rule, plus trailing weight numbers dropped. Same script. |

Flags: preview_matches, button_matches and fonts_match count as flagged when the capture carries static,
narrow_viewport, one_screen, thin_page, blank_page, gate, region_picker, consent_left, redirected or url_changed;
sections when it carries one_screen, thin_page or blank_page; the v1 map is unchanged otherwise.

## Fair renderer (preview_matches and the eye-check cards)

Playwright Chromium, viewport 1440x900, scale 1, locale en-US, the user agent of desktop Chrome 141 on Windows (not
"HeadlessChrome", which image CDNs refuse), preview.html served over `http://127.0.0.1` (not file://), the load
event, then network idle (at most 15 s), fonts, 800 ms, and a viewport screenshot.

## How the thresholds were chosen

On 80 hand-labelled pairs from development sites (live first screen next to preview.html, graded right, flawed or
broken per `compare/EYECHECK.txt`):

- **Preview:** SSIM < 0.55 or colour distance > 0.20 caught 10 of 11 broken and 18 of 49 flawed previews, and failed
  2 of 20 right ones: the largest caught-minus-false rate of the thresholds tried. Subtle flaws (overlapping words, a
  widget over the content) do not show at 144x90, so the eye check stays.
- **Button:** comparing the fill alone caught as many wrong buttons as fill plus text colour or radius, with fewer
  false fails.
