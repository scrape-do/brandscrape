// Colour maths. Colours travel as "#RRGGBB" or "#RRGGBB:alpha" (the probe's format).

/** @param {string} h */
export const hexRgb = h => { const m = h.replace('#', '').split(':')[0]; return [0, 2, 4].map(i => parseInt(m.slice(i, i + 2), 16)); };
/** @param {string} h */
export const alphaOf = h => (h.includes(':') ? parseFloat(h.split(':')[1]) : 1);
/** @param {number[]} c */
export const rgbHex = c => '#' + c.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const unlin = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

const okCache = new Map();
/** OKLab with chroma; cached. @param {string} hex */
export function oklab(hex) {
  const key = hex.split(':')[0].toUpperCase();
  if (okCache.has(key)) return okCache.get(key);
  const [r, g, b] = hexRgb(key).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const o = { L, A, B, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 };
  okCache.set(key, o);
  return o;
}
/** Euclidean distance in OKLab (0 = same, ~0.02 = barely visible). */
export const dE = (x, y) => { const a = oklab(x), b = oklab(y); return Math.hypot(a.L - b.L, a.A - b.A, a.B - b.B); };
export const hueGap = (x, y) => { const d = Math.abs(oklab(x).H - oklab(y).H); return Math.min(d, 360 - d); };
const relLum = hex => { const [r, g, b] = hexRgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const luminance = relLum;
/** WCAG contrast ratio. */
export const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const isNeutral = hex => oklab(hex).C < 0.035;
/** Composite a translucent colour over a background; returns opaque "#RRGGBB". */
export function flat(hex, over) {
  if (!hex) return null;
  const a = alphaOf(hex);
  if (a >= 0.999) return hex.split(':')[0].toUpperCase();
  const c = hexRgb(hex), o = hexRgb(over || '#ffffff');
  return rgbHex(c.map((v, i) => v * a + o[i] * (1 - a)));
}

const NAMED = {
  black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF', yellow: '#FFFF00',
  orange: '#FFA500', purple: '#800080', gray: '#808080', grey: '#808080', silver: '#C0C0C0', navy: '#000080',
  teal: '#008080', maroon: '#800000', olive: '#808000', lime: '#00FF00', aqua: '#00FFFF', fuchsia: '#FF00FF',
  pink: '#FFC0CB', whitesmoke: '#F5F5F5', gainsboro: '#DCDCDC', lightgray: '#D3D3D3', darkgray: '#A9A9A9',
};
const num = (s, scale = 1) => (s.endsWith('%') ? (parseFloat(s) / 100) * scale : parseFloat(s));
const hsl2rgb = (h, s, l) => {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
};
const oklab2rgb = (L, A, B) => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(unlin);
};

/**
 * Parse a CSS colour (hex, rgb[a], hsl[a], oklch, oklab, a few names) to "#RRGGBB[:alpha]".
 * Returns null for transparent, currentColor, var() and anything it cannot read.
 * @param {string} input
 */
export function parseColor(input) {
  if (!input) return null;
  const s = String(input).trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none' || s === 'currentcolor' || s.startsWith('var(') || s === 'inherit') return null;
  const withA = (rgb, a) => { if (a != null && a <= 0) return null; const h = rgbHex(rgb); return a != null && a < 0.999 ? `${h}:${(+a).toFixed(2)}` : h; };
  if (NAMED[s]) return NAMED[s];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return withA(rgb, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : null);
  }
  m = s.match(/^(rgba?|hsla?|oklch|oklab)\(([^)]*)\)$/);
  if (!m) return null;
  const parts = m[2].replace(/\s*\/\s*/, ' / ').split(/[\s,]+/).filter(Boolean);
  const slash = parts.indexOf('/');
  const alphaStr = slash >= 0 ? parts[slash + 1] : (parts.length === 4 ? parts[3] : null);
  const v = slash >= 0 ? parts.slice(0, slash) : parts.slice(0, 3);
  const a = alphaStr != null ? num(alphaStr) : null;
  if (v.length < 3 || v.some(x => x === 'none')) return null;
  if (m[1].startsWith('rgb')) return withA(v.map(x => num(x, 255)), a);
  if (m[1].startsWith('hsl')) return withA(hsl2rgb(parseFloat(v[0]), num(v[1]), num(v[2])), a);
  if (m[1] === 'oklab') return withA(oklab2rgb(num(v[0]), num(v[1], 0.4), num(v[2], 0.4)), a);
  const L = num(v[0]), C = num(v[1], 0.4), H = parseFloat(v[2]) * Math.PI / 180;
  return withA(oklab2rgb(L, C * Math.cos(H), C * Math.sin(H)), a);
}

/** Every colour inside a CSS value such as a gradient, in order. */
export function colorsIn(value) {
  const out = [];
  for (const m of String(value || '').matchAll(/(rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|#[0-9a-f]{3,8}\b)/gi)) {
    const c = parseColor(m[1]); if (c) out.push(c);
  }
  return out;
}
