// brand.css: the brand as CSS custom properties, ready to drop into a stylesheet.

const slug = s => String(s).replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const fam = (name, fallback) => (name ? `${/\s/.test(name) ? `"${name}"` : name}, ${fallback}` : null);

/** @param {object} b Brand from score() */
export function toCss(b) {
  const T = b.typography, L = b.layout || {}, out = [];
  const add = (k, v) => { if (v != null && v !== '') out.push(`  --brand-${k}: ${v};`); };
  for (const [k, v] of Object.entries(b.colors)) add(`color-${slug(k)}`, v ? v.split(':')[0] : null);
  if (L.footer) { add('color-footer', L.footer.background); add('color-on-footer', L.footer.textColor); }
  add('font-heading', fam(T.fontFamilies.heading, 'sans-serif'));
  add('font-body', fam(T.fontFamilies.body, 'sans-serif'));
  add('font-mono', fam(T.fontFamilies.mono, 'monospace'));
  for (const [k, v] of Object.entries(T.scale || {})) { add(`text-${k}-size`, v.size); add(`text-${k}-weight`, v.weight); if (v.lineHeight && v.lineHeight !== 'normal') add(`text-${k}-line-height`, v.lineHeight); }
  add('space-base', b.spacing?.baseUnit != null ? b.spacing.baseUnit + 'px' : null);
  (b.spacing?.scale || []).forEach((v, i) => add(`space-${i + 1}`, v + 'px'));
  add('container', L.container); add('gutter', L.gutter); add('section-padding', L.sectionPadding);
  (b.radius?.scale || []).forEach((v, i) => add(`radius-${i + 1}`, v));
  add('radius-button', b.radius?.button);
  (b.shadows || []).forEach((v, i) => add(`shadow-${i + 1}`, v));
  return `/* ${b.brandName}: measured from ${b.url} by brandscrape */\n:root {\n${out.join('\n')}\n}\n`;
}
