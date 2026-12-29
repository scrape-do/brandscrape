// Spacing, radii, shadows and the measured components.
import { flat } from '../color.js';
import { px, radiusStr, cssWhole } from './util.js';

/** @param {object} R the rendered view */
export function spacingOf(R) {
  const sp = R.spacing.map(([v, n]) => [+v, n]).filter(([v]) => v >= 4);
  const total = sp.reduce((a, [, n]) => a + n, 0) || 1;
  let baseUnit = 4;
  for (const u of [8, 6, 5, 4]) {
    const fit = sp.filter(([v]) => v % u === 0).reduce((a, [, n]) => a + n, 0) / total;
    if (fit >= 0.6) { baseUnit = u; break; }
  }
  const scale = [...new Set(sp.filter(([v]) => v % baseUnit === 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([v]) => v))].sort((a, b) => a - b);
  return { baseUnit, scale };
}

export const radiusScaleOf = R => [...new Set(R.radius.map(([v]) => (px(v) >= 999 ? 9999 : Math.round(px(v)))).filter(v => v > 0))].sort((a, b) => a - b).slice(0, 6).map(v => v + 'px');

/** A ranked button as a component spec. */
export function buttonSpec(b) {
  if (!b) return null;
  return {
    text: b.text, background: b.filled ? b.bgF : 'transparent', ...(b.via === 'gradient' && cssWhole(b.bgImg) ? { backgroundImage: cssWhole(b.bgImg) } : {}),
    textColor: b.colorF, borderColor: b.borderF || null, borderWidth: b.borderF ? b.bw : null, borderRadius: radiusStr(b.radius),
    padding: b.pad, fontSize: b.fs, fontWeight: +b.fw, fontFamily: b.ff || null, height: b.h + 'px',
    ...(b.tt && b.tt !== 'none' ? { textTransform: b.tt } : {}), ...(b.ls && b.ls !== 'normal' ? { letterSpacing: b.ls } : {}), shadow: cssWhole(b.shadow),
  };
}

const TEXT_FIELD = /^(text|email|search|tel|url|password|number|textarea|select|select-one|date)$/i;

/**
 * The text field as drawn. The first screens' fields come first (R.inputs, a field outside the header preferred);
 * without one, the first visible text field anywhere on the page from the v6+ blocks (a newsletter box in the
 * footer, a search field below the fold), never one in a fixed overlay.
 * @param {object} R the rendered view @param {string} background @param {object} [P] the probe, for its blocks
 */
export function inputSpec(R, background, P) {
  const inp = (R.inputs || []).find(i => i.z !== 'header') || (R.inputs || [])[0];
  if (inp) {
    return {
      background: inp.bg ? flat(inp.bg, background) : 'transparent', textColor: flat(inp.color, background), borderColor: px(inp.bw) > 0 && inp.border ? flat(inp.border, background) : null,
      borderWidth: inp.bw, borderRadius: radiusStr(inp.radius), height: inp.h + 'px', shadow: cssWhole(inp.shadow), from: 'first screens',
    };
  }
  const B = P?.blocks;
  const c = (B?.ctl || []).filter(x => x.it && TEXT_FIELD.test(x.it) && !x.z && x.b[2] >= 60 && x.b[3] >= 20 && x.b[3] <= 96).sort((a, b) => a.b[1] - b.b[1] || a.b[0] - b.b[0])[0];
  if (!c) return null;
  const st = B.styles?.[c.s] || [];
  // border "[sides ]Wpx #hex": a field drawn by a bottom rule only keeps it as its border
  const bd = c.bd && /^(?:([trbl]+) )?([\d.]+px) (#[0-9a-f]{6}(?::[\d.]+)?)/i.exec(c.bd);
  const hex = h => (h && /^#[0-9a-f]{6}/i.test(h) ? flat(h, background) : null);
  return {
    background: c.bg ? flat(c.bg, background) : 'transparent', textColor: hex(st[3]) || flat('#000000', background),
    borderColor: bd ? hex(bd[3]) : null, borderWidth: bd ? bd[2] : null, ...(bd && bd[1] ? { borderSides: bd[1] } : {}),
    borderRadius: radiusStr(c.r || '0px'), height: c.b[3] + 'px', shadow: cssWhole(c.sh), from: 'page',
  };
}
