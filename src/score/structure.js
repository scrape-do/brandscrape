// Page structure: nav, the section stack, container, footer, breakpoints. Enough to rebuild the layout.
import { flat, dE, contrast, colorsIn, alphaOf, hexRgb, rgbHex } from '../color.js';
import { px, cssWhole, motionStr } from './util.js';
import { sectionWires, headerOf, navBandOf, leavesOf } from './wire.js';

const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const snap = (v, u = 4) => Math.round(v / u) * u;
/**
 * A link's label as it reads: its first line. A link's text can carry a second, cut-off copy of itself or
 * screen-reader notes on further lines ("Email Tracking Software\nEmail ", "AEO Grader\nopens in a new tab").
 */
export const label = t => String(t ?? '').split(/\n/).map(x => x.replace(/\s+/g, ' ').trim()).find(Boolean) || '';
const linkLabels = list => [...new Set((list || []).map(label).filter(Boolean))];
const itemTitles = s => (s.items || []).map(x => (typeof x === 'string' ? x : x.title)).filter(Boolean);

/** What kind of block a section is, from its measurements alone. */
export function kindOf(s, i, n, vw) {
  const head = (s.heading?.text || '').toLowerCase();
  const items = itemTitles(s).join(' ').toLowerCase();
  if (s.isFooter || s.tag === 'footer') return 'footer';
  if (s.isHeader || (i <= 2 && s.y < 220 && s.h < 200 && s.links >= 3)) return 'nav';
  if (i <= 1 && s.y < 120 && s.h < 72 && s.textN <= 4) return 'announcement';
  if (!s.textN && !(s.media?.n)) return 'decorative';
  if (s.media?.smallRow >= 4 || (s.media?.n >= 5 && s.cols?.n >= 4 && (s.media.largest?.h || 0) <= 160 && s.textN <= 6)) return 'logo-strip';
  if (s.details >= 3 || /faq|frequently asked|questions/.test(head)) return 'faq';
  if (/pricing|plans?\b|per month|\/mo/.test(head + ' ' + items)) return 'pricing';
  if (/testimonial|what (our )?customers|love[sd]? by|reviews|trusted by/.test(head)) return 'testimonials';
  if (s.inputs >= 1 && s.h < 520 && s.textN < 12) return 'form';
  if (s.cols?.n >= 3 && (s.card || s.textN >= 6)) return 'feature-grid';
  const big = s.media?.largest;
  if (big && big.w >= 260 && big.h >= 180 && s.heading) return s.coverMedia ? 'media-hero' : 'split';
  if (s.h < 480 && s.buttons?.length && s.heading) return 'cta-band';
  if (s.heading && s.textN <= 3 && s.h < 260) return 'heading';
  return 'content';
}

function mediaSide(s, vw) {
  const m = s.media?.largest;
  if (!m || m.w < 200) return null;
  if (s.coverMedia || m.w >= vw * 0.8) return 'full-bleed';
  const cx = m.x + m.w / 2;
  if (m.y > s.y + s.h * 0.45 && Math.abs(cx - vw / 2) < vw * 0.15) return 'below';
  return cx < vw * 0.42 ? 'left' : cx > vw * 0.58 ? 'right' : 'center';
}

/** The flat colour a gradient averages to (its stops, weighted by opacity), or null when it is all transparent. */
export function gradientMean(css, over = '#ffffff') {
  const stops = colorsIn(css).filter(c => alphaOf(c) >= 0.05);
  if (!stops.length) return null;
  const rgb = [0, 0, 0]; let a = 0;
  for (const c of stops) { const w = alphaOf(c); hexRgb(c).forEach((v, i) => { rgb[i] += v * w; }); a += w; }
  return flat(rgbHex(rgb.map(v => v / a)) + `:${Math.min(1, a / stops.length)}`, over);
}

/**
 * Which colour shows how much of the page (v6 blocks): at each height, the last-painted full-width box with a
 * fill (a gradient counts as its mean colour; photos do not count), else the page's own background.
 * @returns {[string, number][]} [hex, px] by area, largest first; [] without blocks
 */
export function pageCover(P) {
  const { cells, step } = coverCells(P);
  const area = new Map();
  for (const c of cells) if (c && c !== PHOTO) area.set(c, (area.get(c) || 0) + step);
  // near-identical shades count together, under the most common one
  const rows = [...area].sort((a, b) => b[1] - a[1]), out = [];
  for (const [h, px] of rows) { const o = out.find(([k]) => dE(k, h) < 0.02); if (o) o[1] += px; else out.push([h, px]); }
  return out.sort((a, b) => b[1] - a[1]);
}

const PHOTO = 'photo';
/** The colour shown at each 4px of page height (null: nothing painted, 'photo': a full-width picture). */
export function coverCells(P) {
  const B = P.blocks, H = Math.round(P.pageH || 0), vw = P.vw;
  const step = 4;
  if (!B || !H) return { cells: [], step };
  const n = Math.ceil(H / step);
  const base = typeof P.structure?.pageBg === 'string' && alphaOf(P.structure.pageBg) > 0.5 ? flat(P.structure.pageBg, '#ffffff') : null;
  const cells = new Array(n).fill(base);
  // full-width photos and videos hide what is under them: those heights count for no colour
  // (probe v8: a box at under half opacity, a grain or a sheen, does not set the colour that shows)
  const boxes = [...(B.surf || []).filter(s => s.b[2] >= vw * 0.9 && (s.bg || s.g) && !(s.alpha != null && s.alpha < 0.5)),
    ...(B.media || []).filter(m => m.b[2] >= vw * 0.9 && m.b[3] >= 100 && /^(img|video|bg|canvas|picture)$/.test(m.tag)).map(m => ({ ...m, photo: true }))]
    .sort((a, b) => (a.z || 0) - (b.z || 0) || (a.i ?? 0) - (b.i ?? 0)); // paint order: stacking layer (probe v8), then page order
  for (const s of boxes) {
    const y0 = Math.max(0, Math.floor(s.b[1] / step)), y1 = Math.min(n, Math.ceil((s.b[1] + s.b[3]) / step));
    for (let k = y0; k < y1; k++) {
      if (s.photo) { cells[k] = PHOTO; continue; }
      const under = cells[k] && cells[k] !== PHOTO ? cells[k] : '#FFFFFF';
      const c = s.bg && alphaOf(s.bg) >= 0.5 ? flat(s.bg, under) : s.g ? gradientMean(s.g, under) : null;
      if (c) cells[k] = c;
    }
  }
  return { cells, step };
}

/**
 * Sections cut from the blocks between y0 and y1, for stretches the probe's section stack missed or lumped into
 * one: cut where the shown colour changes (band edges) and in the middle of empty gaps of 72px or more, never
 * through an element; pieces under 120px or with fewer than 2 elements join the piece above.
 */
export function blockSections(P, y0, y1, lv, cover, F, min = 2) {
  const { leaves } = lv;
  const mine = leaves.filter(l => l.y + l.h / 2 >= y0 && l.y + l.h / 2 < y1 && l.h < y1 - y0);
  if (mine.length < 4) return [];
  const { cells, step } = cover;
  const cuts = new Set();
  for (let k = Math.ceil(y0 / step) + 1; k < Math.min(cells.length, Math.floor(y1 / step)); k++) if (cells[k] !== cells[k - 1]) cuts.add(k * step);
  const iv = mine.map(l => [l.y, l.y + l.h]).sort((a, b) => a[0] - b[0]);
  let end = iv[0][1];
  for (const [a, b] of iv.slice(1)) { if (a - end >= 72) cuts.add(Math.round((a + end) / 2)); end = Math.max(end, b); }
  const clear = y => !mine.some(l => l.y < y - 2 && l.y + l.h > y + 2);
  const edges = [y0, ...[...cuts].filter(y => y > y0 + 8 && y < y1 - 8 && clear(y)).sort((a, b) => a - b), y1];
  const count = ([a, b]) => mine.filter(l => l.y + l.h / 2 >= a && l.y + l.h / 2 < b).length;
  const pieces = [];
  for (let i = 1; i < edges.length; i++) {
    const p = [edges[i - 1], edges[i]], last = pieces[pieces.length - 1];
    if (last && (count(last) < 2 || last[1] - last[0] < 120 || count(p) < 2 || p[1] - p[0] < 120)) last[1] = p[1]; else pieces.push(p);
  }
  if (pieces.length < min) return [];
  return pieces.map(([a, b]) => {
    const ls = mine.filter(l => l.y + l.h / 2 >= a && l.y + l.h / 2 < b);
    const shown = {}; for (let k = Math.floor(a / step); k < Math.ceil(b / step); k++) { const c = cells[k]; if (c && c !== PHOTO) shown[c] = (shown[c] || 0) + 1; }
    const bg = Object.entries(shown).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    const top = Math.min(...ls.map(l => l.y)), bottom = Math.max(...ls.map(l => l.y + l.h));
    const h = ls.filter(l => /^(h[1-3]|title)$/.test(l.kind) && l.text && l.style).sort((x, y) => x.y - y.y)[0];
    return {
      kind: 'content', y: Math.round(a), height: Math.round(b - a), background: bg ? F(bg) : null, backgroundImage: null,
      paddingY: [snap(Math.max(0, top - a), 4), snap(Math.max(0, b - bottom), 4)], align: null, contentWidth: null, label: null,
      heading: h ? { level: /^h/.test(h.kind) ? h.kind : 'div', text: h.text, fontSize: h.style.size, fontWeight: +h.style.weight, color: F(h.style.color), fontFamily: h.style.family, lineHeight: h.style.lineHeight, letterSpacing: h.style.letterSpacing, maxWidth: null, accents: [] } : null,
      text: null, columns: null, card: null, media: null, buttons: [], items: [], from: 'blocks',
    };
  });
}

/**
 * @param {object} P probe (v5+, with P.structure)
 * @param {{background: string}} colors canonical colour roles
 * @param {{logoGroup?: object}} [opts] the home-link group drawn as the logo (probe v6)
 */
export function structureOf(P, colors, opts = {}) {
  const S = P.structure;
  if (!S) return null;
  const vw = P.vw;
  const F = h => (h ? flat(h, colors.background) : null);

  // container: the widest centred max-width used at least twice (a narrower one is the text column)
  const cands = (S.containers || []).map(([w, n]) => [+w, n]).filter(([w]) => w <= vw);
  const wide = cands.filter(([w, n]) => w >= 900 && n >= 2).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || cands.filter(([w]) => w >= 900)[0];
  const narrow = cands.filter(([w]) => w < 900).sort((a, b) => b[1] - a[1])[0];
  const widths = (S.sections || []).map(s => s.content?.w).filter(w => w && w > 400 && w < vw * 0.98);
  const container = wide ? wide[0] : narrow && !widths.some(w => w > narrow[0] * 1.3) ? narrow[0] : (widths.length ? snap(median(widths), 8) : null);
  const textColumn = narrow && container && narrow[0] < container ? narrow[0] : null;
  const lefts = (S.sections || []).map(s => s.content?.left).filter(x => x != null && x >= 8 && x < vw / 3); // 0 = full-bleed media, not a gutter
  const gutter = lefts.length ? Math.max(0, snap(Math.min(...lefts), 4)) : null;

  const secs = (S.sections || []).map((s, i, all) => {
    let kind = kindOf(s, i, all.length, vw);
    if (kind === 'footer' && s.h > 1.5 * (P.vh || 900) && s.y < (P.pageH || 0) / 2) kind = 'content';
    // when the heading cannot be read on the band colour, the band is painted inside (a panel): use that paint
    let bg = F(s.bg);
    const ink = s.heading?.color || s.text?.color;
    if (ink && s.paint && contrast(F(ink), bg) < 2 && contrast(F(ink), F(s.paint.c)) >= 3) bg = F(s.paint.c);
    const card = s.card && s.card.h >= 100 && s.card.w >= 140 ? s.card : null; // a row of small bordered buttons is not a card
    // an item whose only text is its own link label has that label as its title, not as body text
    const items = (s.items || []).map(x => (typeof x === 'string' ? { title: x, text: '' } : !x.title && x.text && x.text === x.link ? { ...x, title: x.text, text: '' } : x)).filter(x => x.title || x.text);
    return {
      kind, y: s.y, height: s.h,
      background: bg,
      backgroundImage: s.bgImg === 'gradient' ? { type: 'gradient', colors: (s.gradient || []).map(F), css: cssWhole(s.gradientCss) } : s.bgImg === 'image' || s.coverMedia ? { type: 'image' } : null,
      paddingY: [s.padTop, s.padBottom].map(v => (v == null ? null : snap(v, 4))),
      align: s.align === 'center' ? 'center' : s.align ? 'left' : null,
      contentWidth: s.content ? snap(Math.min(s.content.w, vw), 8) : null,
      label: s.label ? { text: s.label.text, fontSize: s.label.size, fontWeight: +s.label.weight, letterSpacing: s.label.ls, textTransform: s.label.tt !== 'none' ? s.label.tt : null, color: F(s.label.color), background: F(s.label.bg), radius: s.label.radius } : null,
      heading: s.heading ? {
        level: s.heading.tag.toLowerCase(), text: s.heading.text, fontSize: s.heading.size, fontWeight: +s.heading.weight, color: F(s.heading.color), fontFamily: s.heading.family,
        lineHeight: s.heading.lh, letterSpacing: s.heading.ls, maxWidth: s.heading.maxW || null,
        accents: (s.heading.accents || []).map(a => ({ text: a.text, color: F(a.color), italic: a.italic, fontFamily: a.family, fontWeight: +a.weight })),
      } : null,
      text: s.text ? { sample: s.text.text, more: s.text.more || [], fontSize: s.text.size, color: F(s.text.color), lineHeight: s.text.lh, maxWidth: s.text.maxW } : null,
      columns: s.cols ? { count: s.cols.n, rows: s.cols.rows, gap: s.cols.gap } : null,
      card: card ? { background: F(card.bg), border: card.border ? `${card.borderWidth} solid ${F(card.border)}` : null, radius: card.radius, shadow: card.shadow, padding: card.padding, align: card.align, media: card.media, mediaSize: card.mediaSize || null, size: [card.w, card.h] } : null,
      media: s.media?.n ? { count: s.media.n, side: mediaSide(s, vw), largest: s.media.largest ? [s.media.largest.w, s.media.largest.h] : null, radius: s.media.largest?.radius || null, logos: s.media.smallRow || 0 } : null,
      buttons: s.buttons || [], items,
    };
  }).filter((s, i) => !(s.kind === 'nav' && i > 1) && s.height >= 32)
    // the same box reported twice (nested wrappers of one size) is one section
    .filter((s, i, all) => !all.slice(0, i).some(o => Math.abs(o.y - s.y) <= 2 && Math.abs(o.height - s.height) <= 2));
  // the probe's section stack missed the page (no content sections, or under three with one spanning more than 1.5
  // screens): that stretch is cut from the blocks instead
  if (P.blocks) {
    const vh = P.vh || 900, isContent = s => !['nav', 'footer', 'announcement', 'decorative'].includes(s.kind);
    const content = secs.filter(isContent);
    const nb = navBandOf(P), top = nb ? nb.y + nb.h : 0;
    const foot = secs.find(s => s.kind === 'footer' && s.y > top);
    const lv = leavesOf(P), cover = coverCells(P);
    if (!content.length) {
      const parts = blockSections(P, top, foot ? foot.y : P.pageH, lv, cover, F);
      const at = foot ? secs.indexOf(foot) : secs.length;
      secs.splice(at, 0, ...parts);
    } else if (content.length < 3) for (const s of content) {
      if (s.height <= 1.5 * vh) continue;
      const parts = blockSections(P, Math.max(s.y, top), s.y + s.height, lv, cover, F);
      if (parts.length >= 2) secs.splice(secs.indexOf(s), 1, ...parts);
    }
    // stretches no section covers (a stack that starts below the hero or stops early, or parts dropped as pieces of
    // the header): cut from the blocks too, between the nav bar and the footer
    const end = foot ? foot.y : S.footer?.h ? P.pageH - S.footer.h : P.pageH;
    const iv = secs.filter(x => x.height > 0).map(x => [x.y, x.y + x.height]).sort((p, q) => p[0] - q[0]);
    const gaps = []; let at = top;
    for (const [p, q] of iv) { if (p - at >= 240 && p <= end) gaps.push([at, Math.min(p, end)]); at = Math.max(at, q); }
    if (end - at >= 240) gaps.push([at, end]);
    const added = gaps.flatMap(([p, q]) => blockSections(P, p, q, lv, cover, F, 1));
    if (added.length) { secs.push(...added); secs.sort((p, q) => p.y - q.y); }
  }
  // the hero: the first section after the nav with the page's h1 or a display-size heading
  const hero = secs.find(s => !['nav', 'announcement', 'logo-strip', 'footer', 'decorative'].includes(s.kind) && s.heading && (s.heading.level === 'h1' || px(s.heading.fontSize) >= 36));
  if (hero && secs.indexOf(hero) <= 3) { hero.layout = hero.media?.side || (hero.align === 'center' ? 'centered' : 'text-only'); hero.kind = 'hero'; }

  // section rhythm: vertical whitespace between content and section edges
  const pads = secs.filter(s => !['nav', 'footer', 'logo-strip', 'decorative', 'announcement'].includes(s.kind)).flatMap(s => s.paddingY).filter(v => v != null && v >= 24 && v <= 240);

  const N = S.nav;
  const items = N ? linkLabels(N.items) : [];
  const navBottom = N ? N.h + (secs.find(s => s.kind === 'announcement')?.height || 0) : 0;
  const nav = N ? {
    height: N.h + 'px', background: F(N.bg || N.effBg), sticky: N.position === 'sticky' || N.position === 'fixed', blur: N.blur,
    // a nav with no fill of its own that sits on top of the hero's first pixels overlays it
    overlaysHero: !!(hero && !N.bg && hero.y < navBottom - 4),
    borderBottom: N.borderBottom ? F(N.borderBottom) : null, shadow: N.shadow,
    logo: N.logoX == null ? null : N.logoX > vw * 0.35 && N.logoX < vw * 0.6 ? 'center' : 'left',
    links: { count: items.length, items, position: N.linksCenter == null ? null : N.linksCenter > vw * 0.62 ? 'right' : N.linksCenter > vw * 0.38 ? 'center' : 'left',
      fontSize: N.linkStyle?.size || null, fontWeight: N.linkStyle ? +N.linkStyle.weight : null, color: F(N.linkStyle?.color), textTransform: N.linkStyle?.tt !== 'none' ? N.linkStyle?.tt || null : null, fontFamily: N.linkStyle?.family || null },
    ctas: linkLabels(N.ctas),
  } : null;

  const Ft = S.footer;
  const groups = Ft ? (Ft.columns || []).map(c => ({ ...c, title: c.title ? label(c.title) : c.title, links: linkLabels(c.links) })).filter(c => c.links.length) : [];
  const footer = Ft ? {
    background: F(Ft.bg), textColor: F(Ft.linkStyle?.color || Ft.color), columns: groups.length || Ft.groups, height: Ft.h + 'px',
    linkStyle: Ft.linkStyle ? { fontSize: Ft.linkStyle.size, fontWeight: +Ft.linkStyle.weight, color: F(Ft.linkStyle.color) } : null,
    headingStyle: Ft.headStyle ? { fontSize: Ft.headStyle.size, fontWeight: +Ft.headStyle.weight, color: F(Ft.headStyle.color) } : null,
    groups, social: Ft.social > 0, newsletter: !!Ft.newsletter,
  } : null;

  // v6 probes: every element placed (header rows, and a layout tree per section)
  let header = null, bands = null;
  if (P.blocks) {
    // the full-width boxes the page really paints, in document order (a section's colour may start below its top)
    // a gradient band's colour is the mean of its stops (what a logo or text on it is read against)
    bands = P.blocks.surf.filter(s => s.b[2] >= vw * 0.9 && (s.bg || s.g) && !(s.alpha != null && s.alpha < 0.5)).map(s => ({ y: s.b[1], height: s.b[3], background: s.bg ? F(s.bg) : s.g ? gradientMean(s.g, colors.background) : null, gradient: cssWhole(s.g), image: !!s.bgi }));
    const nb = navBandOf(P);
    const navEnd = nb ? nb.y + nb.h : 0;
    header = headerOf(P, opts.logoGroup);
    // the nav element's own paint (a translucent bar drawn by the element itself, not a separate box) for its row
    if (header && N?.bg) {
      const ny = N.y ?? 0, row = header.find(r => !r.background && r.y >= ny - 4 && r.y + r.height <= ny + N.h + 4);
      if (row) row.background = F(N.bg);
    }
    const wires = sectionWires(P, secs, navEnd);
    secs.forEach((s, i) => { if (wires[i]) s.wire = wires[i]; });
  }

  const labels = secs.map(s => s.label).filter(Boolean);
  const bgSeq = secs.map(s => s.background);
  const changes = bgSeq.filter((c, i) => i && c && bgSeq[i - 1] && dE(c, bgSeq[i - 1]) > 0.03).length;
  const bodyStack = (S.sections || []).map(s => s.text?.stack).find(st => st && st.length);

  return {
    viewport: vw,
    container: container ? container + 'px' : null,
    textColumn: textColumn ? textColumn + 'px' : null,
    gutter: gutter != null ? gutter + 'px' : null,
    sectionPadding: pads.length ? snap(median(pads), 8) + 'px' : null,
    sectionBackgroundChanges: changes,
    nav, header, bands, sections: secs, footer,
    label: labels[0] || null,
    breakpoints: (S.breakpoints || []).filter(([v, n]) => n >= 2 && +v >= 320 && +v <= 2000).map(([v]) => +v).sort((a, b) => a - b).slice(0, 6),
    imageRadius: (S.imgRadius || [])[0] ? S.imgRadius[0][0] : null,
    motion: (S.motion || []).map(([m]) => motionStr(m)).find(Boolean) || null,
    // (left out when the probe measured no body text: the schema's body is an object)
    ...(S.body ? { body: { fontSize: S.body.size, lineHeight: S.body.lh, stack: bodyStack || null } } : {}),
  };
}

export { px };
