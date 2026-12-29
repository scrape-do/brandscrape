// W3C Design Tokens Community Group format, 2025.10 (colour objects, dimension objects, unitless line height).
import { hexRgb, alphaOf } from '../color.js';
import { px } from '../score/util.js';

const color = hex => {
  if (!hex || hex === 'transparent') return null;
  const [r, g, b] = hexRgb(hex);
  const v = { colorSpace: 'srgb', components: [r, g, b].map(x => Math.round((x / 255) * 1e4) / 1e4), hex: hex.split(':')[0].toLowerCase() };
  const a = alphaOf(hex); if (a < 1) v.alpha = a;
  return { $type: 'color', $value: v };
};
const dim = v => {
  if (v == null || v === '' || v === 'normal') return null;
  const m = String(v).match(/^(-?[\d.]+)(px|rem)?$/);
  return m ? { $type: 'dimension', $value: { value: +m[1], unit: m[2] || 'px' } } : null;
};
const lh = (v, size) => { if (!v || v === 'normal') return undefined; return /px$/.test(v) && px(size) ? Math.round((px(v) / px(size)) * 100) / 100 : px(v) || undefined; };
const prune = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));

/** Parse one CSS box-shadow layer into a DTCG shadow value. */
function shadowValue(css) {
  const layers = String(css).split(/,(?![^(]*\))/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const layer of layers) {
    const m = layer.match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i);
    const rest = layer.replace(m ? m[0] : '', '').replace('inset', '').trim().split(/\s+/).map(px);
    if (!m || rest.length < 2) continue;
    const [r, g, b, a = 1] = m[0].startsWith('#') ? [...hexRgb(m[0]), 1] : m[0].match(/[\d.]+/g).map(Number);
    if (a === 0) continue;
    out.push({ color: { colorSpace: 'srgb', components: [r, g, b].map(x => Math.round((x / 255) * 1e4) / 1e4), alpha: a }, offsetX: { value: rest[0], unit: 'px' }, offsetY: { value: rest[1], unit: 'px' }, blur: { value: rest[2] || 0, unit: 'px' }, spread: { value: rest[3] || 0, unit: 'px' }, ...(/inset/.test(layer) ? { inset: true } : {}) });
  }
  return out.length ? (out.length === 1 ? out[0] : out) : null;
}

/** @param {object} b Brand from score() */
export function toDtcg(b) {
  const T = b.typography, L = b.layout || {};
  const colors = prune(Object.fromEntries(Object.entries(b.colors).map(([k, v]) => [k, color(v)])));
  if (L.footer?.background) colors.footer = color(L.footer.background);
  const families = prune({ heading: T.fontFamilies.heading && { $type: 'fontFamily', $value: (T.stacks?.heading && T.stacks.heading[0] === T.fontFamilies.heading ? T.stacks.heading : [T.fontFamilies.heading, 'sans-serif']) },
    body: T.fontFamilies.body && { $type: 'fontFamily', $value: [T.fontFamilies.body, 'sans-serif'] }, mono: T.fontFamilies.mono && { $type: 'fontFamily', $value: [T.fontFamilies.mono, 'monospace'] } });
  const type = {};
  for (const [k, v] of Object.entries(T.scale || {})) {
    type[k] = { $type: 'typography', $value: prune({ fontFamily: v.family || (k.startsWith('h') || k === 'display' ? T.fontFamilies.heading : T.fontFamilies.body), fontSize: dim(v.size)?.$value, fontWeight: v.weight, lineHeight: lh(v.lineHeight, v.size), letterSpacing: v.letterSpacing && v.letterSpacing !== '0' ? dim(v.letterSpacing)?.$value : undefined }) };
  }
  const spacing = { base: dim(b.spacing?.baseUnit) };
  (b.spacing?.scale || []).forEach(v => { spacing[String(v)] = dim(v); });
  const layout = prune({ container: dim(L.container), gutter: dim(L.gutter), section: dim(L.sectionPadding) });
  const radius = {};
  (b.radius?.scale || []).forEach(v => { radius[v === '9999px' ? 'full' : String(px(v))] = dim(v); });
  const shadow = {};
  (b.shadows || []).forEach((s, i) => { const v = shadowValue(s); if (v) shadow[String(i + 1)] = { $type: 'shadow', $value: v }; });
  return {
    $description: `${b.brandName} design tokens measured from ${b.url} (brandscrape ${b.meta?.version || ''})`.trim(),
    color: colors, font: { family: families, ...type }, spacing, layout, radius, shadow,
    $extensions: { 'com.brandscrape': { logo: b.logo ? { src: b.logo.src, hasSvg: !!b.logo.svg } : null, breakpoints: L.breakpoints || [], source: b.meta?.source } },
  };
}
