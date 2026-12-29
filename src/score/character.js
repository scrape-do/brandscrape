// The look of a brand as measured numbers with a word for each: corners, contrast, colour, density, type scale,
// elevation and typefaces. A deterministic stand-in for adjectives a model would guess ("modern", "playful"):
// every label is a threshold over a value brand.json already holds, and the value travels with the label.
//
// Thresholds are fixed constants, set on 555 development homepages, so a label says
// where a site sits among real sites, not what it "feels like". They are part of the contract: changing one is a minor
// version, and the numeric values stay so a consumer can apply its own cut.
import { oklab, contrast as wcag, isNeutral } from '../color.js';

const HEX = /^#[0-9A-F]{6}$/i;
const r2 = n => Math.round(n * 100) / 100;
/** a CSS length as a number, NaN when absent ("", null, "normal") */
const px = s => { const n = parseFloat(s); return Number.isFinite(n) ? n : NaN; };

/** corners: the main button's radius (else the input's, else the most used one), against the control's height */
export function cornersOf(brand) {
  const btn = brand.components?.buttonPrimary;
  const inp = brand.components?.input;
  const from = btn?.borderRadius ? 'buttonPrimary' : inp?.borderRadius ? 'input' : brand.radius?.scale?.length ? 'radius.scale' : null;
  if (!from) return null;
  const raw = from === 'buttonPrimary' ? btn.borderRadius : from === 'input' ? inp.borderRadius : brand.radius.scale[0];
  const r = px(raw);
  if (!Number.isFinite(r)) return null;
  // a percentage radius rounds the ends of a wide control: 25% or more reads as a pill
  if (/%\s*$/.test(String(raw))) return { label: r === 0 ? 'square' : r >= 25 ? 'pill' : 'rounded', px: null, from };
  const h = px((from === 'buttonPrimary' ? btn : from === 'input' ? inp : {})?.height);
  const pill = r >= 999 || (Number.isFinite(h) && h > 0 && r >= h / 2 - 1);
  const label = r === 0 ? 'square' : pill ? 'pill' : r <= 6 ? 'soft' : 'rounded';
  return { label, px: r >= 999 ? 9999 : r2(r), from };
}

/** contrast: WCAG ratio of the main text on the page background */
export function contrastOf(colors) {
  if (!HEX.test(colors?.textPrimary || '') || !HEX.test(colors?.background || '')) return null;
  const ratio = r2(wcag(colors.textPrimary, colors.background));
  return { label: ratio >= 15 ? 'high' : ratio >= 7 ? 'medium' : 'low', ratio };
}

/** colour: chroma and hue of the primary in OKLCH; a monochrome brand is neutral whatever its primary */
export function colorOf(brand) {
  const p = brand.colors?.primary;
  if (!HEX.test(p || '')) return null;
  const o = oklab(p);
  const chroma = Math.round(o.C * 1000) / 1000;
  if (brand.monochrome || isNeutral(p)) return { label: 'neutral', chroma, hue: null, temperature: 'neutral' };
  const hue = Math.round(o.H);
  // warm: reds, oranges, yellows (OKLCH hue under 115 degrees, or magenta-red from 330); cool: greens through violets
  const temperature = hue < 115 || hue >= 330 ? 'warm' : 'cool';
  return { label: o.C >= 0.18 ? 'vivid' : o.C >= 0.1 ? 'balanced' : 'muted', chroma, hue, temperature };
}

/** density: the median vertical padding of the page's sections */
export function densityOf(layout) {
  const pad = px(layout?.sectionPadding);
  if (!Number.isFinite(pad)) return null;
  return { label: pad >= 96 ? 'airy' : pad >= 56 ? 'balanced' : 'compact', sectionPadding: pad };
}

/** type scale: the largest headline (display, else h1) over the body size */
export function typeScaleOf(typography) {
  const top = typography?.scale?.display || typography?.scale?.h1;
  const body = typography?.scale?.body;
  const a = px(top?.size), b = px(body?.size);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return null;
  const ratio = r2(a / b);
  return { label: ratio >= 4 ? 'dramatic' : ratio >= 2.5 ? 'moderate' : 'restrained', ratio, from: typography.scale.display ? 'display' : 'h1' };
}

/** elevation: distinct box shadows on the first screens, and whether the main button carries one */
export function elevationOf(brand) {
  const shadows = (brand.shadows || []).length;
  const button = !!brand.components?.buttonPrimary?.shadow;
  return { label: shadows === 0 && !button ? 'flat' : shadows >= 2 ? 'layered' : 'subtle', shadows, buttonShadow: button };
}

/** typefaces: the generic class of the heading and body families */
export function typefacesOf(typography) {
  const g = typography?.generics || {};
  const heading = g.heading || null, body = g.body || null;
  if (!heading && !body) return null;
  const sameFamily = !!(typography.fontFamilies?.heading && typography.fontFamilies.heading === typography.fontFamilies.body);
  const label = heading === 'serif' && body === 'serif' ? 'serif' : heading === 'serif' ? 'serif headings' : heading === 'monospace' || body === 'monospace' ? 'monospace' : body === 'serif' ? 'serif body' : 'sans-serif';
  return { label, heading, body, sameFamily };
}

/**
 * The measured character of a scored brand. Each axis is null when its measurement is missing.
 * @param {object} brand a brand from score() (colors, components, radius, typography, layout, shadows)
 */
export function characterOf(brand) {
  const out = {
    corners: cornersOf(brand),
    contrast: contrastOf(brand.colors),
    color: colorOf(brand),
    density: densityOf(brand.layout),
    typeScale: typeScaleOf(brand.typography),
    elevation: elevationOf(brand),
    typefaces: typefacesOf(brand.typography),
  };
  const words = [
    out.corners && `${out.corners.label} corners`,
    out.contrast && `${out.contrast.label} contrast`,
    out.color && (out.color.label === 'neutral' ? 'neutral colour' : `${out.color.label} ${out.color.temperature} colour`),
    out.density && `${out.density.label} spacing`,
    out.typeScale && `${out.typeScale.label} type scale`,
    out.typefaces && out.typefaces.label,
    `${out.elevation.label} surfaces`,
  ].filter(Boolean);
  return { ...out, summary: words.join(', ') };
}
