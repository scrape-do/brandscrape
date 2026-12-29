// The page's main button from the visible blocks (probe v6+): the most prominent filled call to action of the first
// screens, read off what really showed, never a nav pill, a cookie button or a chat launcher.
import { flat, contrast, dE, alphaOf, isNeutral } from '../color.js';
import { CTA, NAV, CONSENT, radiusStr, cssWhole } from './util.js';
import { styleOf, pseudoFill } from './wire.js';
import { gradientMean } from './structure.js';

const inside = (a, c, tol = 2) => a[0] >= c[0] - tol && a[1] >= c[1] - tol && a[0] + a[2] <= c[0] + c[2] + tol && a[1] + a[3] <= c[1] + c[3] + tol;
const same = (a, c) => Math.abs(a[0] - c[0]) <= 2 && Math.abs(a[1] - c[1]) <= 2 && Math.abs(a[2] - c[2]) <= 3 && Math.abs(a[3] - c[3]) <= 3;
const area = b => b[2] * b[3];
/** Launchers that float over every page: chat, messaging, accessibility and feedback widgets. */
export const WIDGET = /\b(chat|messag\w*|accessibility|feedback|help ?center|support widget)\b/i;
/** Carousel and media controls named for screen readers ("Next slide", "Pause"). */
const SLIDER = /\b(slides?|carousel)\b|^(previous|next|prev|pause|play|stop)$/i;
/** A control's label: its first line, spaces collapsed. */
const label = c => String(c.t || '').split(/\n/).map(s => s.replace(/\s+/g, ' ').trim()).find(Boolean) || '';

/** "12px 24px" from the probe's padding ("12 24 12 24"), else from where the label sits in the box. */
function padOf(c, run) {
  if (c.p) { const v = c.p.split(/\s+/).map(n => parseFloat(n) || 0); const [t, r = t, b = t, l = r] = v; return t === b && r === l ? `${t}px ${r}px` : `${t}px ${r}px ${b}px ${l}px`; }
  if (!run) return '0px';
  const v = Math.max(0, Math.round(run.b[1] - c.b[1])), hz = Math.max(0, Math.round(run.b[0] - c.b[0]));
  return `${v}px ${hz}px`;
}

/** Paint order of a block (probe v8: stacking layer, then page order). */
const order = x => (x.z || 0) * 1e6 + (x.i ?? 0);

/**
 * What shows behind a box: of the opaque surfaces and pictures holding it that paint before it, the last painted;
 * else the smallest holder; else the page colour.
 */
function behindOf(P, c, background) {
  const B = P.blocks, b = c.b;
  const holders = [
    ...(B.surf || []).filter(s => (s.bg && alphaOf(s.bg) >= 0.9) || s.g || s.bgi).map(s => ({ b: s.b, o: order(s), c: s.bgi ? 'image' : s.bg && alphaOf(s.bg) >= 0.9 ? flat(s.bg, background) : gradientMean(s.g, background) })),
    ...(B.media || []).filter(m => /^(img|video|bg|picture|canvas)$/.test(m.tag) && area(m.b) >= 20000).map(m => ({ b: m.b, o: order(m), c: 'image' })),
  ].filter(h => h.c && inside(b, h.b) && !same(b, h.b) && area(h.b) > area(b) * 1.2);
  const before = c.i != null ? holders.filter(h => h.o < order(c)).sort((x, y) => y.o - x.o) : [];
  return (before[0] || holders.sort((x, y) => area(x.b) - area(y.b))[0])?.c || background;
}

/**
 * @param {object} P probe with blocks
 * @param {string} background the page background (canonical)
 * @returns {object|null} a component spec like layout.js buttonSpec, with `y`, `score` and `behind`
 */
export function mainButtonOf(P, background) {
  const B = P.blocks;
  if (!B?.ctl?.length) return null;
  const vw = P.vw || 1440, vh = P.vh || 900;
  const nav = P.structure?.nav;
  const navBottom = nav ? (nav.y ?? 0) + nav.h : 0;
  const cands = [];
  for (const c of B.ctl) {
    const [x, y, w, h] = c.b;
    const text = label(c);
    if (!c.bg || alphaOf(c.bg) < 0.9 || c.it || pseudoFill(P, c)) continue;
    // (40 characters is where the probe cuts a label: a cut label is a promo strip or a card, not a button)
    if (text.length < 2 || text.length >= 40 || NAV.test(text) || CONSENT.test(text) || /^skip to\b/i.test(text) || SLIDER.test(text)) continue;
    if (h < 24 || h > 96 || w < 40 || w > vw * 0.5 || w * h < 1200 || w * h > 80000) continue;
    if (y + h <= 0 || y > 2 * vh || x + w <= 0 || x >= vw) continue;
    // a launcher in the bottom corner of the screen (chat, accessibility), whatever it says
    if (WIDGET.test(text) || (x > vw * 0.85 && y > vh * 0.7 && y < vh && w < 220)) continue;
    // the label as drawn: a control with no visible text inside (an icon, a slider arrow named for screen readers)
    // is no call to action; its style is the control's own, else the text run's
    const run = (B.text || []).find(t => inside(t.b, c.b, 3) && String(t.t || '').trim());
    if (!run && c.tag !== 'input') continue;
    const st = styleOf(B, c.s ?? run?.s) || {};
    const fill = flat(c.bg, background);
    // the label must read on the fill: an underline or hover layer recorded as the fill does not; a label colour the
    // probe did not record is the one of black and white that reads on the fill
    const ink = st.color ? flat(st.color, fill) : contrast('#FFFFFF', fill) >= contrast('#000000', fill) ? '#FFFFFF' : '#000000';
    if (ink && contrast(ink, fill) < 1.5) continue;
    const behind = behindOf(P, c, background);
    const k = behind === 'image' ? 3 : contrast(fill, behind);
    if (behind !== 'image' && (k < 1.15 || dE(fill, behind) < 0.04)) continue;
    cands.push({ c, text, st, fill, ink, behind, k, x, y, w, h, run });
  }
  if (!cands.length) return null;
  // a row of four or more alike (category pills, tabs, a filter bar) is navigation, not the call to action
  const alike = a => cands.filter(o => Math.abs(o.y - a.y) <= 4 && Math.abs(o.h - a.h) <= 2 && dE(o.fill, a.fill) < 0.02).length;
  const scored = cands.filter(a => alike(a) < 4 || CTA.test(a.text)).map(a => {
    const header = navBottom && a.y + a.h / 2 <= navBottom;
    // prominence: size, the first screen, how it stands out (capped: a black button is not twice as main as an orange
    // one), call-to-action wording, a fill in colour (the brand's button), and the main area over the nav bar
    const s =Math.sqrt(a.w * a.h) * (a.y < vh ? 2 : 1) * Math.min(a.k, 3) * (CTA.test(a.text) ? 1.3 : 1) * (isNeutral(a.fill) ? 1 : 1.4) * (header ? 0.8 : 1);
    return { ...a, s };
  }).sort((p, q) => q.s - p.s);
  const top = scored[0];
  if (!top) return null;
  const c = top.c, st = top.st;
  const bd = c.bd && /^([\d.]+px) (.+)$/.exec(c.bd);
  return {
    text: top.text, background: top.fill, textColor: top.ink, borderColor: bd ? flat(bd[2], top.fill) : null, borderWidth: bd ? bd[1] : null,
    borderRadius: radiusStr(c.r || '0px'), padding: padOf(c, top.run),
    fontSize: st.size || `${Math.round(Math.max(12, Math.min(20, top.h * 0.36)))}px`, fontWeight: st.weight ? +st.weight : 400, fontFamily: st.family || null, height: `${top.h}px`,
    ...(st.transform && st.transform !== 'none' ? { textTransform: st.transform } : {}), ...(st.letterSpacing && st.letterSpacing !== 'normal' ? { letterSpacing: st.letterSpacing } : {}),
    shadow: cssWhole(c.sh), y: top.y, behind: top.behind,
  };
}
