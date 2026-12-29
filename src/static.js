// Static fallback: HTML + linked CSS -> the same raw shape the browser probe returns (declared, not computed).
// Used when Scrape.do serves a domain without a browser, or on request (cheaper, less accurate, no layout).
import { parse } from 'node-html-parser';
import { parseColor, isNeutral } from './color.js';

const MAX_SHEETS = 8, MAX_CSS = 2_000_000;
const add = (m, k, w) => { if (k == null) return; m[k] = (m[k] || 0) + w; };
const top = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, w]) => [k, Math.round(w)]);
/** A declared font-weight as a number (keywords and variables resolved to a default). */
const fw = (w, dflt) => String({ normal: 400, bold: 700, bolder: 700, lighter: 300 }[String(w || '').trim()] || parseInt(w, 10) || dflt);
// a declared family list without CSS keywords; a bare generic only counts when nothing else is named
const fam = s => {
  const all = (s || '').split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(x => x && !/^(inherit|initial|unset|revert|var\(.*)$/i.test(x));
  const named = all.filter(x => !/^(serif|sans-serif|monospace|system-ui|ui-sans-serif|ui-serif|ui-monospace|cursive|fantasy)$/i.test(x));
  return named.length ? all : [];
};

/** Split CSS into flat [selector, declarations] rules (media blocks flattened; @font-face kept). */
export function cssRules(css) {
  const out = [];
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(src))) {
    const sel = m[1].trim().replace(/^.*@media[^{]*\{/, '').trim();
    const decls = {};
    for (const d of m[2].split(';')) { const i = d.indexOf(':'); if (i > 0) decls[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim().replace(/\s*!important$/, ''); }
    out.push([sel, decls]);
  }
  return out;
}

/**
 * @param {string} html
 * @param {string} url
 * @param {{fetch?: typeof fetch}} [opts]
 */
export async function staticProbe(html, url, opts = {}) {
  const doc = parse(html, { comment: false, blockTextElements: { script: true, noscript: false, style: true, pre: true } });
  const abs = h => { try { return new URL(h, url).href; } catch { return null; } };
  const meta = n => { const el = doc.querySelector(`meta[name="${n}"]`) || doc.querySelector(`meta[property="${n}"]`); return el ? el.getAttribute('content') : null; };

  // ---------- CSS: inline <style> + up to 8 linked sheets (direct fetch, no credits) ----------
  const sheets = [];
  let css = doc.querySelectorAll('style').map(s => s.text).join('\n');
  const links = doc.querySelectorAll('link[rel~="stylesheet"]').map(l => abs(l.getAttribute('href'))).filter(Boolean);
  let unreadable = 0;
  await Promise.all(links.slice(0, MAX_SHEETS).map(async href => {
    sheets.push(href);
    try { const r = await (opts.fetch || fetch)(href); if (!r.ok) { unreadable++; return; } const t = await r.text(); css += '\n' + t.slice(0, MAX_CSS); } catch { unreadable++; }
  }));
  const rules = cssRules(css);

  // ---------- custom properties (one level of var() resolution) ----------
  const raw = {};
  for (const [sel, d] of rules) if (/(^|,)\s*(:root|html|body)\s*(,|$)/.test(sel)) for (const [k, v] of Object.entries(d)) if (k.startsWith('--') && !(k in raw)) raw[k] = v;
  const resolve = v => String(v || '').replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_, n, fb) => raw[n] ?? fb ?? '');
  const cssVars = {};
  for (const [k, v] of Object.entries(raw).slice(0, 800)) { const r = resolve(resolve(v)).trim(); const c = parseColor(r); cssVars[k] = c ? { v: r.slice(0, 60), c } : { v: r.slice(0, 60) }; }

  // ---------- declarations -> the probe's histograms ----------
  const bg = {}, text = {}, border = {}, radius = {}, shadow = {}, spacing = {}, fontUse = {}, linkC = {};
  const headings = [], buttons = [], inputs = [];
  let bodyBg = null, bodyColor = null, bodyFont = [];
  const fontFaces = [];
  for (const [sel, d0] of rules) {
    if (/^@font-face/.test(sel)) { fontFaces.push({ family: (d0['font-family'] || '').replace(/["']/g, '').trim(), weight: d0['font-weight'] || '', src: (d0.src || '').slice(0, 200) }); continue; }
    if (sel.startsWith('@') || /:(hover|focus|active|visited|disabled)|::?(before|after|placeholder|selection)/.test(sel)) continue;
    const d = {}; for (const [k, v] of Object.entries(d0)) d[k] = resolve(v);
    const bgc = parseColor(d['background-color'] || (d.background && d.background.match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))/i)?.[1]) || '');
    const col = parseColor(d.color || '');
    const isBody = /(^|,)\s*(html|body)\s*(,|$)/.test(sel);
    if (isBody) { bodyBg = bodyBg || bgc; bodyColor = bodyColor || col; if (d['font-family']) bodyFont = fam(d['font-family']); }
    const w = isBody ? 50 : /(^|[\s,>])(main|section|header|hero|footer)\b|hero|banner/.test(sel) ? 6 : 1;
    if (bgc) add(bg, bgc, w * 100000);
    if (col) add(text, col, isBody ? 40 : /(^|[\s,>])(p|h[1-6])\b/.test(sel) ? 8 : 1);
    if (d['border-color'] || d.border) { const bc = parseColor(d['border-color'] || (d.border.match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/i) || [])[1] || ''); if (bc) add(border, bc, 1); }
    if (d['border-radius']) add(radius, d['border-radius'].split(/\s+/)[0], 1);
    if (d['box-shadow'] && d['box-shadow'] !== 'none') add(shadow, d['box-shadow'], 1);
    for (const p of ['padding', 'padding-top', 'padding-left', 'margin-bottom', 'gap', 'row-gap', 'column-gap']) if (d[p]) { const v = parseFloat(d[p]); if (v > 0 && v <= 160 && /px/.test(d[p])) add(spacing, Math.round(v), 1); }
    if (d['font-family']) add(fontUse, [/(^|[\s,>])h[1-6]\b/.test(sel) ? 'heading' : /code|pre|mono/.test(sel) ? 'code' : 'text', fam(d['font-family'])[0], fw(d['font-weight'], 400), d['font-size'] || '16px'].join('|'), isBody ? 50 : 2);
    if (/(^|[\s,>])a(\s|$|,|:|\[|\.)/.test(sel) && col && !/btn|button/.test(sel)) add(linkC, `${col}|${d['text-decoration'] || 'none'}|`, 3);
    const hm = sel.match(/(^|[\s,>])(h[1-4])\s*$/);
    if (hm && (d['font-size'] || d['font-family'])) headings.push({ tag: hm[2].toUpperCase(), ff: fam(d['font-family'])[0] || null, stack: fam(d['font-family']).slice(0, 4), fs: d['font-size'] || null, fw: fw(d['font-weight'], 700), lh: d['line-height'] || 'normal', ls: d['letter-spacing'] || 'normal', tt: d['text-transform'] || 'none', color: col, z: 'main', y: 0, text: '' });
    if (/btn|button|cta/i.test(sel) && bgc && buttons.length < 40) {
      buttons.push({ tag: 'A', text: /primary|cta|main/i.test(sel) ? 'Get started' : 'Button', z: 'main', bg: bgc, bgVia: 'self', bgImg: null, color: col || '#ffffff', border: parseColor(d['border-color'] || '') || null, bw: d['border-width'] || '0px', radius: d['border-radius'] || '0px', pad: d.padding || '12px 20px', fs: d['font-size'] || '16px', fw: fw(d['font-weight'], 500), ff: fam(d['font-family'])[0] || null, tt: d['text-transform'] || 'none', shadow: null, x: 0, y: /primary|cta|main/i.test(sel) ? 100 : 1200, w: 160, h: 44, cls: sel.slice(0, 60), icon: false, on: null });
    }
    if (/(^|[\s,>])(input|textarea)\b/.test(sel) && (bgc || d['border-radius']) && inputs.length < 5) inputs.push({ bg: bgc, color: col, border: parseColor(d['border-color'] || '') || '#cccccc', bw: d['border-width'] || '1px', radius: d['border-radius'] || '0px', h: 44, shadow: null, z: 'main' });
  }
  // headings without a font-family inherit the body's
  for (const h of headings) { if (!h.ff) h.ff = bodyFont[0] || null; if (!h.fs) h.fs = { H1: '40px', H2: '32px', H3: '24px', H4: '20px' }[h.tag]; }

  // ---------- logos ----------
  const host = new URL(url).hostname.replace(/^www\./, ''), root = host.split('.')[0];
  const logos = [];
  for (const el of doc.querySelectorAll('header img, header svg, nav img, nav svg, a img, a svg, img, svg').slice(0, 300)) {
    if (logos.length >= 10) break;
    const a = el.closest('a');
    const href = a ? a.getAttribute('href') : null;
    let home = false; try { const u = new URL(href || '#', url); home = !!href && u.host === new URL(url).host && /^\/?([a-z]{2}([-_][a-z]{2})?\/?)?$/i.test(u.pathname); } catch {}
    const name = [el.getAttribute('class'), el.parentNode?.getAttribute?.('class'), el.getAttribute('alt'), el.getAttribute('aria-label'), el.getAttribute('src'), el.getAttribute('id'), el.tagName === 'SVG' ? el.querySelector('title')?.text : ''].join(' ').toLowerCase();
    const named = /logo|brand/.test(name) || (root.length >= 3 && name.includes(root));
    const inHeader = !!el.closest('header') || !!el.closest('nav');
    if (!home && !named && !inHeader) continue;
    const o = { tag: el.tagName.toLowerCase(), x: 24, y: 24, w: parseFloat(el.getAttribute('width')) || 120, h: parseFloat(el.getAttribute('height')) || 32, alt: el.getAttribute('alt') || el.getAttribute('aria-label') || '', cls: (el.getAttribute('class') || '').slice(0, 80), href, home, named, inHeader, z: 'header' };
    if (o.tag === 'img') o.src = abs(el.getAttribute('src') || el.getAttribute('data-src') || '');
    else {
      o.svg = el.toString().slice(0, 30000);
      const f = {};
      for (const m of o.svg.matchAll(/(?:fill|stop-color|stroke)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi)) add(f, parseColor(m[1]), 1);
      if (!Object.keys(f).length) { // painted by CSS: look up rules that target its classes
        const classes = [el, el.parentNode, a].flatMap(n => (n && n.getAttribute ? (n.getAttribute('class') || '').split(/\s+/) : [])).filter(c => c.length > 2);
        for (const [sel, d] of rules) if (classes.some(c => sel.includes('.' + c))) { const c = parseColor(resolve(d.fill || d.color || '')); if (c) add(f, c, 1); }
      }
      o.fills = top(f, 5);
    }
    logos.push(o);
  }
  const svgFill = {};
  for (const l of logos) for (const [c, w] of l.fills || []) add(svgFill, c, w * 100);

  const icons = doc.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="mask-icon"],link[rel="manifest"]').slice(0, 10).map(l => ({ rel: l.getAttribute('rel'), href: abs(l.getAttribute('href')), sizes: l.getAttribute('sizes'), color: l.getAttribute('color') }));
  const ld = [];
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try { const j = JSON.parse(s.text); for (const x of [].concat(j['@graph'] || j)) if (x && /Organization|Brand|Corporation|WebSite|LocalBusiness|Store/i.test([].concat(x['@type']).join())) ld.push({ type: x['@type'], name: x.name, logo: typeof x.logo === 'object' ? x.logo && x.logo.url : x.logo, sameAs: [].concat(x.sameAs || []).slice(0, 8), slogan: x.slogan || null }); } catch {}
  }
  const view = {
    walked: 0, root: { htmlBg: null, bodyBg: bodyBg || '#ffffff', bodyColor: bodyColor || '#111111' },
    text: { main: top(text, 25), header: [], footer: [], code: [], overlay: [] },
    bg: { main: top(bg, 25), header: [], footer: [], code: [], overlay: [] },
    border: top(border, 15), links: top(linkC, 8), svgFill: top(svgFill, 8), buttons,
    radius: top(radius, 12), shadow: top(shadow, 8), spacing: top(spacing, 30), fonts: top(fontUse, 40), paras: [], headings, inputs,
  };
  return {
    v: 'static', url, vw: 1440, vh: 900, pageH: null, ms: 0, prefersDark: false, darkRules: 0, unreadableSheets: unreadable,
    meta: { title: doc.querySelector('title')?.text || '', siteName: meta('og:site_name'), description: meta('description') || meta('og:description'), ogImage: meta('og:image'),
      themeColor: doc.querySelectorAll('meta[name="theme-color"]').map(m => ({ c: parseColor(m.getAttribute('content')), media: m.getAttribute('media') || null })),
      tileColor: meta('msapplication-TileColor'), colorScheme: meta('color-scheme'), lang: doc.querySelector('html')?.getAttribute('lang') || null, icons, ld },
    rootInfo: { bodyFont, htmlClass: '', dataTheme: null },
    rendered: view, light: null, logos, cssVars, fontFaces: fontFaces.slice(0, 40), loadedFonts: [], sheets,
    hint: { tailwind: (html.match(/class="[^"]*\b(px|py|bg|text)-/g) || []).length, bootstrap: /btn-primary|navbar-expand/.test(html) ? 1 : 0, mui: 0, chakra: 0, next: /\/_next\//.test(html), nuxt: /__NUXT__/.test(html), shopify: /cdn\.shopify\.com|Shopify\./.test(html), wordpress: /wp-content|wp-includes/.test(html), webflow: /data-wf-page/.test(html), framer: /framer/.test(html), generator: meta('generator') },
    copy: { h1: doc.querySelectorAll('h1').slice(0, 2).map(h => h.text.trim().replace(/\s+/g, ' ').slice(0, 140)), h2: doc.querySelectorAll('h2').slice(0, 6).map(h => h.text.trim().replace(/\s+/g, ' ').slice(0, 100)), ctas: [] },
    structure: null,
  };
}

export { isNeutral };
