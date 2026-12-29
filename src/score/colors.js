// Colour roles from weighted evidence. Pure: probe view in, roles out.
import { alphaOf, flat, dE, contrast, isNeutral, oklab, hueGap, luminance, colorsIn } from '../color.js';
import { sum, CTA, NAV, CONSENT, round } from './util.js';
import { mainButtonOf } from './buttons.js';
import { svgColors } from './logo.js';

const VAR_GOOD = { brand: 3, primary: 2, accent: 2, cta: 2, core: 1, main: 1 };
const VAR_BAD = /^(hover|pressed|active|disabled|focus|error|danger|warning|warn|success|info|invalid|inverse|inverted|tint|subtle|muted|light|lighter|lightest|dark|darker|darkest|avatar|chart|shadow|overlay|scrim|gray|grey|neutral|slate|zinc|stone|black|white|placeholder|skeleton|selection|code|syntax|alpha|translucent|transparent|faded|weak|soft|ring|outline|visited|[1-9]0{1,2}|50|950)$/;
// first name segments of third-party widgets whose variables are not the site's design tokens
const VAR_LIBS = /^(swiper|slick|toastify|tippy|plyr|splide|glide|flickity|nprogress|rsbs|reach|vjs|video|mapbox|leaflet|pswp|fancybox|lightbox|intercom|hs|onetrust|ot|cc|klaro|wp|bs|tw|ring|toast|sonner|chakra|mantine|mui|ant|el|v|q|rdp|react|swal|select2|flatpickr|datepicker)$/;

/**
 * CSS custom properties whose names mark them as brand colours, with a score per name.
 * @param {Record<string, {v: string, c?: string}>} cssVars
 */
export function brandVars(cssVars) {
  const out = [];
  for (const [name, v] of Object.entries(cssVars || {})) {
    if (!v.c || alphaOf(v.c) < 0.9) continue;
    const toks = name.toLowerCase().replace(/^--/, '').split(/[-_]+|(?<=[a-z])(?=[A-Z])/).filter(Boolean);
    if (toks.some(t => VAR_BAD.test(t)) || VAR_LIBS.test(toks[0])) continue;
    const good = toks.reduce((a, t) => a + (VAR_GOOD[t] || 0), 0);
    if (good) out.push({ hex: v.c.split(':')[0].toUpperCase(), good, name });
  }
  return out;
}

/**
 * Page background of a view: the body's (else html's, else the largest painted area near the top), unless the
 * whole-page cover (structure.js pageCover: which colour shows at each height) says the page is mostly the other
 * lightness. Then the most-shown colour of the lightness that covers most of the page.
 * @param {[string, number][]} [cover] [hex, px] by area
 * @param {number} [pageH]
 */
export function backgroundOf(V, cover, pageH) {
  const bg = backgroundPick(V, cover, pageH);
  if (!cover?.length || !pageH || isNeutral(bg)) return bg;
  // a coloured "background" (a brand-colour hero, a guess from the top screens) gives way to the neutral that shows
  // about as much of the page: the page is white with purple bands, not purple
  const areaOf = test => cover.filter(([h]) => test(h)).reduce((n, [, v]) => n + v, 0);
  const own = areaOf(h => dE(h, bg) < 0.03);
  // ... of the lightness most of the page shows (a dark navy page stays dark)
  const dark = h => luminance(h) < 0.2;
  const darkMost = areaOf(dark) > areaOf(h => !dark(h));
  const neutral = cover.filter(([h]) => isNeutral(h) && dark(h) === darkMost).sort((p, q) => q[1] - p[1])[0];
  if (neutral && neutral[1] >= pageH * 0.2 && neutral[1] >= own * 0.75) return neutral[0];
  return bg;
}

function backgroundPick(V, cover, pageH) {
  const bgTop = (V.bg.main[0] || [])[0];
  const body = V.root.bodyBg && alphaOf(V.root.bodyBg) > 0.5 ? V.root.bodyBg : null;
  const root = flat(body || V.root.htmlBg || bgTop || '#ffffff', '#ffffff');
  if (!cover?.length || !pageH) return root;
  const dark = h => luminance(h) < 0.2;
  const areaOf = test => cover.filter(([h]) => test(h)).reduce((a, [, v]) => a + v, 0);
  const shown = areaOf(() => true);
  // body and html paint nothing (the root colour was only a guess from the top of the page): the lightness that
  // shows most wins, when at least 40% of the page is measured (not hidden by photos)
  const declared = !!(body || V.root.htmlBg);
  const otherArea = areaOf(h => dark(h) !== dark(root));
  if (!declared && shown >= pageH * 0.4 && otherArea > shown / 2) return cover.find(([h]) => dark(h) !== dark(root))[0];
  // a declared body colour gives way only when the other lightness shows on more than half of the page
  if (otherArea > pageH / 2) return cover.find(([h]) => dark(h) !== dark(root))[0];
  // the body's own colour barely shows, while its lightness fills most of the page: the shade that shows most
  if (areaOf(h => dE(h, root) < 0.03) < pageH * 0.05 && areaOf(h => dark(h) === dark(root)) > pageH / 2) return cover.find(([h]) => dark(h) === dark(root))[0];
  return root;
}

/** Buttons with their fill resolved and a prominence score. */
export function rankButtons(V, vh, background) {
  const F = h => flat(h, background);
  return (V.buttons || [])
    .filter(b => b.z !== 'overlay' && b.z !== 'code' && !NAV.test(b.text) && !CONSENT.test(b.text) && b.h >= 24 && b.w >= 24)
    .map(b => {
      let bg = b.bg ? F(b.bg) : null, via = b.bgVia;
      if ((!bg || alphaOf(b.bg || '') < 0.5) && b.bgImg && b.bgImg.includes('gradient')) { const stops = colorsIn(b.bgImg); if (stops.length) { bg = F(stops[0]); via = 'gradient'; } }
      // filled = its fill stands out from what is behind it (page, section, or a photo)
      const behind = b.on === 'image' ? null : b.on ? F(b.on) : background;
      // a fill the same as what is behind it, inside a border of another colour, is an outline button
      const outline = !!(b.border && bg && dE(F(b.border), bg) > 0.04);
      const filled = !!bg && (behind === null || dE(bg, behind) > 0.04 || dE(bg, background) > 0.04 || (via === 'self' && CTA.test(b.text) && b.z === 'main' && !outline));
      const fold = b.y < vh ? 1.6 : 1;
      const cta = CTA.test(b.text) ? 2 : 1;
      const zone = b.z === 'main' ? 1.3 : b.z === 'header' ? 1.1 : 0.6;
      const icon = b.icon ? 0.5 : 1;
      return { ...b, bgF: bg, via, colorF: F(b.color), borderF: b.border ? F(b.border) : null, filled, prom: fold * cta * zone * icon * Math.sqrt(b.w * b.h) / 10 };
    });
}

/**
 * Colour roles for one rendered view (as rendered, or the forced light pass).
 * @param {object} V view: root, bg, text, links, svgFill, border, buttons
 * @param {{vh: number, meta: object}} P probe-level fields
 * @param {{logo: object|null, vars: ReturnType<typeof brandVars>, cover?: [string, number][]}} ctx cover: whole-page colour cover
 *   (only for the view the blocks were measured in)
 */
export function colorsFrom(V, P, ctx) {
  const background = ctx.background || backgroundOf(V, ctx.cover, P.pageH);
  const scheme = luminance(background) < 0.2 ? 'dark' : 'light';
  const F = h => flat(h, background);
  // the body's text colour; a pass that recorded none (a light pass on a page with no body colour) reads as plain ink
  const bodyInk = F(V.root.bodyColor) || (luminance(background) < 0.2 ? '#FFFFFF' : '#000000');
  const ev = [];
  // only real colours vote: a recorded "null" or a keyword would flatten to a non-hex palette entry ("NULL")
  const push = (hex, w, src) => { const f = F(hex); if (f && /^#[0-9A-F]{6}$/i.test(f) && w > 0) ev.push({ hex: f, w, src }); };

  const bgRows = [...V.bg.main, ...V.bg.header], bgTot = sum(bgRows);
  for (const [h, a] of bgRows) push(h, 40 * a / bgTot, 'background area');
  const txRows = [...V.text.main, ...V.text.header], txTot = sum(txRows);
  for (const [h, w] of txRows) push(h, 12 * w / txTot, 'text');
  const lkTot = sum(V.links);
  for (const [k, w] of V.links) push(k.split('|')[0], 10 * w / lkTot, 'link');
  const svTot = sum(V.svgFill);
  for (const [h, w] of V.svgFill) push(h, 15 * w / svTot, 'header svg');

  // the logo's weight goes to its coloured fills (a black wordmark next to a coral mark: the coral is the
  // brand); a multicolour logo (3+ hues, none dominant) describes the palette, not one primary
  let logoColor = null;
  // the logo's colours: its painted fills plus the tile it sits on (a light glyph on a blue square is a blue logo)
  // (a logo file the probe measured no fills for: the colours its markup paints, equal weights)
  const own = ctx.logo?.fills?.length ? ctx.logo.fills : (ctx.logo?.svg ? svgColors(ctx.logo.svg) : svgColors(ctx.logo?.svgFile, true)).slice(0, 4).map(h => [h, 1]);
  const lf = [...(ctx.logo?.tile ? [[ctx.logo.tile.c, ctx.logo.tile.w * ctx.logo.tile.h]] : []), ...own];
  const fills = lf.length ? lf : null;
  if (fills) {
    const hues = fills.filter(([h]) => !isNeutral(F(h)));
    const rows = hues.length ? hues : fills, t = sum(rows);
    const multi = hues.length >= 3 && hues.every(([, w]) => w / t < 0.5);
    for (const [h, w] of rows) push(h, (multi ? 8 : 25) * w / t, multi ? 'logo (multicolour)' : 'logo');
    logoColor = F(rows.slice().sort((a, b) => b[1] - a[1])[0][0]);
  }
  for (const t of P.meta.themeColor || []) if (t.c && (scheme === 'dark') === /dark/.test(t.media || '')) push(t.c, 5, 'meta theme-color');

  // the main button as the visible blocks show it (probe v6+, canonical view only): a call to action the rendered
  // button list missed still votes
  const btns = rankButtons(V, P.vh, background);
  // ... only when the rendered button list holds no filled button at all (it missed the page's buttons)
  const mb = ctx.cover && P.blocks && !btns.some(b => b.filled) ? mainButtonOf(P, background) : null;
  if (mb && !isNeutral(mb.background)) push(mb.background, mb.y < (P.vh || 900) ? 60 : 30, `main button "${mb.text}"`);
  for (const b of btns) if (b.filled) push(b.bgF, 4 * b.prom, `button "${b.text || 'icon'}"`);
  for (const b of btns) if (!b.filled && b.borderF && !isNeutral(b.borderF)) push(b.borderF, 1.5 * b.prom, `outline button "${b.text}"`);

  // design-token vars confirm colours the page uses; an unused var counts only when it is a brand var
  let varTot = 0;
  const usage = ev.slice();
  for (const v of ctx.vars) {
    if (isNeutral(v.hex)) continue;
    const used = usage.filter(e => dE(e.hex, v.hex) < 0.03).reduce((a, e) => a + e.w, 0);
    const w = used > 0.5 ? Math.min(used * 1.5, 6 * v.good, 30) : (v.good >= 3 ? 4 : 0);
    if (!w) continue;
    if (varTot + w > 60) break;
    varTot += w;
    push(v.hex, w, `css var ${v.name}${used > 0.5 ? ' (used)' : ' (unused)'}`);
  }

  // cluster (ΔE < 0.05), then merge shade families (same hue, close); the logo's member is the face
  const clusters = [];
  for (const e of ev.sort((a, b) => b.w - a.w)) {
    let c = clusters.find(x => dE(x.hex, e.hex) < 0.05);
    if (c) { c.w += e.w; c.srcs[e.src] = (c.srcs[e.src] || 0) + e.w; }
    else { c = { hex: e.hex, w: e.w, srcs: { [e.src]: e.w }, logo: false }; clusters.push(c); }
    if (/^logo/.test(e.src)) c.logo = true;
  }
  const chroma = [];
  for (const c of clusters.filter(x => !isNeutral(x.hex) && oklab(x.hex).L > 0.12).sort((a, b) => b.w - a.w)) {
    const fam = chroma.find(f => dE(f.hex, c.hex) < 0.13 && hueGap(f.hex, c.hex) < 12);
    if (!fam) { chroma.push({ ...c, srcs: { ...c.srcs }, shades: [] }); continue; }
    fam.shades.push(c.hex); fam.w += c.w;
    for (const [s, w] of Object.entries(c.srcs)) fam.srcs[s] = (fam.srcs[s] || 0) + w;
    if (c.logo && !fam.logo) { fam.shades = fam.shades.filter(x => x !== c.hex).concat(fam.hex); fam.hex = c.hex; fam.logo = true; }
  }
  chroma.sort((a, b) => b.w - a.w);
  const filledBtns = btns.filter(b => b.filled && !b.icon).sort((a, b) => b.prom - a.prom);
  const topBtn = filledBtns[0];

  let primary = chroma[0], mono = false;
  if (!primary || primary.w < 6) {
    mono = true; // monochrome brand: a strong main button, else the logo colour, else the darkest text
    const logoNeutral = fills && F(fills[0][0]);
    const cand = [topBtn && contrast(topBtn.bgF, background) >= 3 && { hex: topBtn.bgF, src: `button "${topBtn.text}"` },
      logoNeutral && contrast(logoNeutral, background) >= 3 && { hex: logoNeutral, src: 'logo colour' }].filter(Boolean)[0];
    const darkText = V.text.main.map(([h]) => F(h)).find(h => contrast(h, background) >= 7);
    const fb = cand || (darkText && { hex: darkText, src: 'main text colour' });
    primary = fb ? { hex: fb.hex, w: primary ? primary.w : 0, srcs: { [fb.src + ' (monochrome brand)']: 1 }, shades: [] } : { hex: bodyInk, w: 0, srcs: { 'body text (no brand colour found)': 0 }, shades: [] };
  }
  const rest = chroma.filter(c => dE(c.hex, primary.hex) > 0.1);
  const secondary = rest[0] && rest[0].w > Math.max(primary.w * 0.08, 2) ? rest[0] : null;
  const accent = rest.find(c => c !== secondary && (!secondary || dE(c.hex, secondary.hex) > 0.1) && c.w > Math.max(primary.w * 0.04, 1.5)) || null;

  // primary text = the highest-contrast colour among those carrying >= 10% of the text
  const textMain = V.text.main.map(([h, w]) => [F(h), w]).filter(([h]) => contrast(h, background) >= 3);
  const txSum = textMain.reduce((a, [, w]) => a + w, 0) || 1;
  const strong = textMain.filter(([, w]) => w / txSum >= 0.1).sort((a, b) => contrast(b[0], background) - contrast(a[0], background));
  const textPrimary = strong[0] ? strong[0][0] : textMain[0] ? textMain[0][0] : bodyInk;
  const textSecondary = (textMain.find(([h]) => dE(h, textPrimary) > 0.05) || [])[0] || null;
  const surface = V.bg.main.map(([h]) => F(h)).find(h => dE(h, background) > 0.015 && isNeutral(h) && contrast(h, background) < 1.6) || null;
  const border = V.border.map(([h]) => F(h)).find(h => isNeutral(h) && dE(h, background) > 0.03) || null;
  // link: main-content links that sit on the page background
  const linkRow = V.links.map(([k, w]) => { const [c, deco, on] = k.split('|'); return { c: F(c), deco, on: on ? F(on) : background, w }; })
    .find(l => dE(l.on, background) < 0.05 && contrast(l.c, background) >= 2.5 && dE(l.c, textPrimary) > 0.05);

  const pb = filledBtns.find(b => dE(b.bgF, primary.hex) < 0.08) || topBtn;
  // secondary: an outlined button first, else a filled one in another colour, else a main-area text button
  const others = btns.filter(b => b !== pb && !b.icon).sort((a, b) => b.prom - a.prom);
  const sb = others.find(b => !b.filled && b.borderF && dE(b.borderF, background) > 0.04)
    || others.find(b => b.filled && pb && dE(b.bgF, pb.bgF) > 0.08)
    || others.find(b => !b.filled && b.z === 'main' && CTA.test(b.text));
  const explain = c => Object.entries(c.srcs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, w]) => `${s} (${w.toFixed(1)})`);
  const conf = (a, b) => round(a && a.w ? a.w / (a.w + (b ? b.w : 0)) : 0, 2);
  return {
    scheme, mono,
    colors: {
      primary: primary.hex, secondary: secondary?.hex || null, accent: accent?.hex || null, background, surface,
      textPrimary, textSecondary, link: linkRow ? linkRow.c : null, border,
      logo: logoColor, action: topBtn ? topBtn.bgF : null,
    },
    shades: { primary: primary.shades || [] },
    palette: clusters.sort((a, b) => b.w - a.w).slice(0, 10).map(c => ({ hex: c.hex, weight: round(c.w), neutral: isNeutral(c.hex) })),
    buttons: { pb, sb },
    confidence: mono ? 0.5 : conf(primary, rest[0]),
    evidence: { primary: explain(primary), secondary: secondary ? explain(secondary) : [], accent: accent ? explain(accent) : [] },
  };
}
