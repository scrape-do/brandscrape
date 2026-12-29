// score(): raw probe JSON -> Brand. Pure, deterministic, no network, no model.
import { flat, isNeutral, dE } from '../color.js';
import { colorsFrom, brandVars } from './colors.js';
import { typography, scaleFromSections } from './typography.js';
import { spacingOf, radiusScaleOf, buttonSpec, inputSpec } from './layout.js';
import { brandNameOf, pickLogo, logoOut, themeFillMap, rethemeLogo, alignLogos, dropFlatTile, logoBackdrop } from './logo.js';
import { logoGroupOf, composeLogo, logoAnatomy, navBandOf } from './wire.js';
import { structureOf, pageCover } from './structure.js';
import { radiusStr, cssWhole } from './util.js';
import { mainButtonOf, WIDGET } from './buttons.js';
import { characterOf } from './character.js';

export const VERSION = '0.2.1';
const HEX6 = /^#[0-9A-F]{6}$/i;

/**
 * @param {object} P raw probe (from runProbe or the static fallback)
 * @param {string} [pageUrl]
 * @param {{source?: 'browser'|'static', scrapedo?: object}} [info]
 * @returns {import('../types.js').Brand}
 */
export function score(P, pageUrl, info = {}) {
  // logo candidates measured before a bar moved the page are put where the visible blocks are (a copy, never the input)
  P = alignLogos(P);
  const R = P.rendered;
  const host = new URL(pageUrl || P.url).hostname.replace(/^www\./, '');
  const brandName = brandNameOf(P, host);
  const nb = P.blocks ? navBandOf(P) : null;
  // canonical colours = the light theme when the probe measured one; the logo, recorded once in the rendered theme,
  // is repainted through the header SVG fills both passes measured
  const lightView = P.light ? { ...R, ...P.light, root: P.light.root } : null;
  // (probe v8 with logoPass "light" read the logo after the light pass: its colours are already the canonical ones)
  const repaint = lightView && P.logoPass !== 'light' ? themeFillMap(R.svgFill, P.light.svgFill) : null;
  const lg = rethemeLogo(dropFlatTile(pickLogo(P, host, brandName, nb), P), repaint);
  const vars = brandVars(P.cssVars);
  const group = rethemeLogo(logoGroupOf(P, lg, nb ? nb.y + nb.h : 0), repaint);

  // the blocks are read last, after any light pass: their cover belongs to the canonical view
  const cover = pageCover(P);
  let main = colorsFrom(lightView || R, P, { logo: lg, vars, cover });
  // a "background" that is the brand colour itself (a green hero band over half a white page): the page is the neutral
  // that shows on a fifth of it or more, and the brand colour stays the primary
  if (!main.mono && main.colors.primary && dE(main.colors.primary, main.colors.background) < 0.03) {
    const neutral = cover.filter(([h]) => isNeutral(h)).sort((p, q) => q[1] - p[1])[0];
    if (neutral && neutral[1] >= (P.pageH || 0) * 0.2) main = colorsFrom(lightView || R, P, { logo: lg, vars, cover, background: neutral[0] });
  }
  const rendered = lightView ? colorsFrom(R, P, { logo: lg, vars }) : main;
  const themes = lightView && rendered.scheme !== main.scheme ? { [main.scheme]: main.colors, [rendered.scheme]: rendered.colors } : undefined;
  const { pb, sb } = main.buttons;
  // the main button as it showed (probe v6+ blocks): the most prominent filled call to action of the first screens; the
  // rendered-view ranking stays the fallback and still votes for the colours
  const mainBtn = P.blocks ? mainButtonOf(P, main.colors.background) : null;
  const { y: _y, behind: _behind, ...mainSpec } = mainBtn || {};
  // with blocks and no such button, the rendered ranking's pick stands only when it looks like a button (not a promo
  // strip, a card link or a label the probe cut at 40 characters)
  const btnLike = b => b && String(b.text || '').trim().length >= 2 && String(b.text || '').trim().length < 40 && b.h <= 96 && b.w <= (P.vw || 1440) * 0.5 && !WIDGET.test(b.text || '');
  const pbOut = P.blocks && !mainBtn && !btnLike(pb) ? null : pb;
  const icons = P.meta.icons || [];
  const layout = structureOf(P, main.colors, { logoGroup: group });
  const type = typography(P);
  if (layout?.sections) type.scale = scaleFromSections(type.scale, layout.sections);
  const input = inputSpec(R, main.colors.background, P);
  const logo = logoBackdrop(logoOut(lg, group && { ...composeLogo(group), anatomy: logoAnatomy(group), x: group.x, y: group.y }), layout);
  // where the logo links (the home page as a full URL; null for a logo taken from JSON-LD or the touch icon)
  if (logo) logo.href = absUrl(lg?.href, P.url);

  const brand = {
    url: P.url, brandName, colorScheme: main.scheme, monochrome: main.mono,
    colors: main.colors,
    shades: main.shades,
    themes,
    declaredBrandColors: [...new Map(vars.filter(v => !isNeutral(v.hex)).sort((a, b) => b.good - a.good).map(v => [v.hex, { hex: v.hex, var: v.name }])).values()].slice(0, 6),
    // every palette entry is a #RRGGBB colour (the brand schema's hex)
    palette: main.palette.filter(p => HEX6.test(p.hex)),
    typography: type,
    spacing: spacingOf(R),
    radius: { scale: radiusScaleOf(R), button: mainBtn ? mainSpec.borderRadius : pbOut ? radiusStr(pbOut.radius) : null, input: input?.borderRadius || null },
    shadows: [...new Set(R.shadow.map(([s]) => cssWhole(s)).filter(Boolean))].slice(0, 3),
    components: { buttonPrimary: mainBtn ? mainSpec : buttonSpec(pbOut), buttonSecondary: buttonSpec(sb), input },
    layout,
    logo,
    images: {
      favicon: (icons.find(i => /icon/.test(i.rel) && /svg/.test(i.href)) || icons.find(i => /icon/.test(i.rel)) || {}).href || null,
      appleTouchIcon: (icons.find(i => /apple-touch/.test(i.rel)) || {}).href || null,
      ogImage: P.meta.ogImage || null,
      ldLogo: ((P.meta.ld || []).find(x => x.logo) || {}).logo || null,
    },
    designTokens: Object.fromEntries(Object.entries(P.cssVars || {}).filter(([, v]) => v.c).slice(0, 120).map(([k, v]) => [k, flat(v.c, main.colors.background)])),
    tech: Object.entries(P.hint || {}).filter(([, v]) => v && v !== 0).map(([k, v]) => (typeof v === 'string' ? `${k}: ${v}` : k)),
    copy: P.copy || null,
    evidence: main.evidence,
    confidence: { primary: main.confidence, logo: lg ? Math.min(1, Math.max(0, lg.s / 100)) : 0 },
    character: null,
    personality: null,
    meta: {
      source: info.source || 'browser', probeVersion: P.v, renderedScheme: rendered.scheme, lightPass: !!P.light,
      viewport: [P.vw, P.vh], scrapedo: info.scrapedo || null, version: VERSION,
    },
  };
  // measured from the brand itself, so it is computed last
  brand.character = characterOf(brand);
  return brand;
}

/** A link as a full URL against the page (null when there is none or it does not parse). */
function absUrl(href, base) {
  if (!href || typeof href !== 'string') return null;
  try { return new URL(href, base).href; } catch { return null; }
}

export { colorsFrom, brandVars, typography, structureOf, characterOf };
