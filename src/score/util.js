// Shared helpers for the scorer.
import { hexRgb, rgbHex } from '../color.js';

export const px = s => parseFloat(s) || 0;
/** Sum of the weights of [key, weight] rows (never 0, so it can divide). */
export const sum = rows => rows.reduce((a, [, w]) => a + w, 0) || 1;
export const radiusStr = s => (px(s) >= 999 ? '9999px' : s);
export const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** The top-level comma-separated layers of a CSS value (commas inside parentheses stay in their layer). */
export function cssLayers(v) {
  const out = []; let depth = 0, cur = '';
  for (const ch of String(v ?? '')) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const balanced = s => { let d = 0; for (const ch of s) { if (ch === '(') d++; else if (ch === ')' && --d < 0) return false; } return d === 0; };
/**
 * A recorded CSS value (shadow, gradient, transition) with a cut-off tail removed: the probe caps long values, so
 * only the layers whose parentheses close are kept. `max` drops further whole layers to keep it short (the first
 * layer always stays). null when no layer is whole.
 */
export function cssWhole(v, max = Infinity) {
  if (v == null || v === '') return null;
  const whole = [];
  for (const l of cssLayers(v)) { if (!balanced(l)) break; whole.push(l); }
  if (!whole.length) return null;
  let s = whole[0];
  for (const l of whole.slice(1)) { if (s.length + 2 + l.length > max) break; s += ', ' + l; }
  return s;
}
/** "0.2s cubic-bezier(0.4, 0, 0.2, 1)" as written; a curve cut off in the capture becomes plain words, not half a function. */
export function motionStr(v) {
  if (!v) return null;
  const whole = cssWhole(v);
  if (whole) return whole;
  const m = /^(\S+)\s+([a-z-]+)\(/i.exec(String(v).trim());
  return m ? `${m[1]} with a ${m[2]} easing curve` : null;
}

export const SYSTEM_FONT = /^(-apple-system|blinkmacsystemfont|system-ui|segoe ui|roboto|helvetica( neue)?|arial|sans-serif|serif|monospace|ui-sans-serif|ui-serif|ui-monospace|times new roman|times|georgia|sf pro( display| text)?|menlo|consolas|courier( new)?)$/i;
/** Call-to-action wording. */
export const CTA = /\b(sign ?up|get started|start|try|free|buy|shop|book|demo|join|subscribe|download|contact sales|talk to sales|create|order|apply|register|get|learn more|explore)\b/i;
/** Navigation chrome that is never the brand's main button. */
export const NAV = /^(log ?in|sign ?in|menu|main navigation menu|close|open|next|previous|prev|×|x|skip to .*)$/i;
/** Cookie and consent banner wording. */
export const CONSENT = /\b(accept|reject|decline|agree|consent|cookies?|allow( all)?|only necessary|necessary only|got it|i understand|manage (preferences|settings)|dismiss)\b/i;

/** Does this href point at the site's home page ("/", "/en-us", the bare domain)? */
export function isHomeHref(href, pageUrl) {
  if (href == null || href === '' || /^#/.test(href)) return false; // an in-page anchor (skip link) is not the home link
  try {
    const u = new URL(href, pageUrl), p = new URL(pageUrl);
    const site = h => h.replace(/^www\d?\./, '').split('.').slice(-2).join('.');
    // every path segment is a locale ("us", "en-gb") or a home-page word ("/us/en/index.html", "/de.html", "/homepage")
    const segs = u.pathname.split('/').filter(Boolean).map(s => s.replace(/\.(html?|aspx|php)$/i, ''));
    return site(u.hostname) === site(p.hostname) && segs.length <= 3 && segs.every(s => /^[a-z]{2}([-_][a-z]{2,4})?$/i.test(s) || /^(home|homepage|index|default|start|startseite|accueil|inicio)$/i.test(s));
  } catch { return false; }
}

/**
 * A link to the home page, or to the measured page itself: a landing page served at a path ("/welcome/", "/home/")
 * links its logo to itself.
 */
export function linksHome(href, pageUrl) {
  if (isHomeHref(href, pageUrl)) return true;
  if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) return false;
  try {
    const u = new URL(href, pageUrl), p = new URL(pageUrl);
    const host = h => h.replace(/^www\d?\./, ''), path = x => x.pathname.replace(/\/+$/, '');
    return host(u.hostname) === host(p.hostname) && path(u) === path(p);
  } catch { return false; }
}

/** A picture URL worth keeping: a real URL or a whole data:image URI (the probe cuts long ones to a bare "data:"). */
export const usableSrc = src => !!src && (!/^data:/i.test(src) || (/^data:image\/[a-z0-9+.-]+[;,]/i.test(src) && src.length > 40));

/** The SVG markup inside a data:image/svg+xml URI (percent-encoded or base64); null for anything else. */
export function dataSvg(src) {
  const m = /^data:image\/svg\+xml(;[^,]*)?,([\s\S]*)$/i.exec(src || '');
  if (!m) return null;
  let s;
  try { s = /;base64/i.test(m[1] || '') ? (typeof atob === 'function' ? atob(m[2]) : Buffer.from(m[2], 'base64').toString('utf8')) : decodeURIComponent(m[2]); }
  catch { s = m[2].replace(/%([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))); }
  s = s.trim();
  return /^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(s) && /<\/svg>$/i.test(s) ? s.replace(/^<\?xml[^>]*>\s*/i, '') : null;
}

/**
 * A colour as a CSS filter chain shows it (probe v8 `filter` on logos): invert(), brightness() and grayscale() in
 * order; other functions leave it. A white logo file shown through invert(1) is black on the page.
 */
export function filtered(hex, filter) {
  if (!hex || !filter || filter === 'none') return hex;
  let c = hexRgb(hex);
  for (const m of String(filter).matchAll(/([a-z-]+)\(\s*([\d.]+)(%?)\s*\)/gi)) {
    const v = parseFloat(m[2]) / (m[3] ? 100 : 1), fn = m[1].toLowerCase();
    if (fn === 'invert') c = c.map(x => x * (1 - v) + (255 - x) * v);
    else if (fn === 'brightness') c = c.map(x => x * v);
    else if (fn === 'grayscale') { const g = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; c = c.map(x => x * (1 - v) + g * v); }
  }
  return rgbHex(c);
}
