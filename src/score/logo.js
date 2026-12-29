// Brand name and logo choice.
import { isHomeHref, linksHome, usableSrc, dataSvg, filtered } from './util.js';
import { composeLogo } from './wire.js';
import { flat, dE, colorsIn, contrast } from '../color.js';

export { isHomeHref };

/**
 * A name as one string: JSON-LD allows a list of names (["Brooks Running", "Brooks"]) or a language-tagged value
 * ({"@value": "Acme"}); the first usable string wins, anything else is no name.
 * @param {unknown} v @returns {string}
 */
export function nameText(v) {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) { for (const x of v) { const s = nameText(x); if (s) return s; } return ''; }
  if (v && typeof v === 'object') return nameText(v['@value'] ?? v.name ?? '');
  return '';
}

/** @param {object} P probe @param {string} host @returns {string} */
export function brandNameOf(P, host) {
  const ld = (P.meta.ld || []).find(x => nameText(x.name) && /Organization|Corporation|Brand|Store|LocalBusiness/.test([].concat(x.type).join()));
  if (ld) return nameText(ld.name);
  // a page name ("Home", "Welcome") is not the site's name
  const generic = s => /^(home|home ?page|welcome|index|official (web)?site|default|start)$/i.test(String(s || '').trim());
  // (a site name that is a URL or a bare host, "https://www.acme.com", is no name)
  const urlish = v => /^(https?:)?\/\//i.test(String(v || '').trim()) || /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/?$/i.test(String(v || '').trim());
  const site = nameText(P.meta.siteName);
  if (site && !generic(site) && !urlish(site)) return site;
  const parts = nameText(P.meta.title).split(/\s[|–—\-:·]\s/).map(s => s.trim()).filter(p => p && !generic(p));
  const root = host.split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const L = p => p.toLowerCase().replace(/[^a-z0-9]/g, '');
  return parts.find(p => L(p).includes(root) || (L(p).length >= 4 && root.startsWith(L(p)))) || parts[parts.length > 1 ? parts.length - 1 : 0] || host.split('.')[0];
}

const letters = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const within = (b, c, tol = 3) => b[0] >= c[0] - tol && b[1] >= c[1] - tol && b[0] + b[2] <= c[0] + c[2] + tol && b[1] + b[3] <= c[1] + c[3] + tol;

/**
 * Home links in the nav bar drawn by a picture (an img, an inline SVG or a CSS background image), from the v6
 * blocks: these catch logos the probe's candidate list misses (background-image logos, links outside <header>).
 */
export function homeLinkLogos(P, band) {
  const B = P.blocks;
  if (!B || !band) return [];
  const bottom = band.y + band.h;
  const out = [];
  for (const c of B.ctl || []) {
    if (!linksHome(c.h, P.url) || c.b[1] + c.b[3] / 2 > bottom || c.b[1] + c.b[3] <= 0) continue;
    // (a chevron or flag in an edition link "/us" is an icon, under 24px both ways; a mark is bigger in one direction)
    const m = (B.media || []).filter(x => within(x.b, c.b) && (x.svg || usableSrc(x.src)) && x.b[2] >= 20 && x.b[3] >= 12 && (x.b[2] >= 24 || x.b[3] >= 24))
      .sort((a, b) => b.b[2] * b.b[3] - a.b[2] * a.b[3])[0];
    if (!m) continue;
    // a CSS background drawn from a data:image/svg+xml URI is an SVG logo
    const svg = m.svg || dataSvg(m.src);
    out.push({ tag: svg ? 'svg' : 'img', svg: svg || null, src: svg ? null : m.src, alt: m.alt || c.t || '', href: c.h || null, x: m.b[0], y: m.b[1], w: m.b[2], h: m.b[3],
      home: true, inHeader: true, named: /logo|brand/i.test(`${m.src || ''} ${c.t || ''}`), fills: m.fills || [], z: 'header', fromBlocks: true });
  }
  return out;
}

/** The label a picture carries: its alt, or an inline SVG's aria-label / <title>. */
const labelOf = m => m.alt || (m.svg && (/^<svg[^>]*\saria-label="([^"]*)"/.exec(m.svg)?.[1] || /<title[^>]*>([^<]*)<\/title>/.exec(m.svg)?.[1])) || '';

/**
 * Pictures in the first screen labelled with the brand's name ("Google", "Acme logo"): a logo set in the page
 * rather than in a home link (a search page, a newspaper masthead).
 */
export function labelledLogos(P, names) {
  const B = P.blocks;
  if (!B) return [];
  return (B.media || []).filter(m => m.b[1] >= 0 && m.b[1] < (P.vh || 900) && m.b[2] >= 40 && m.b[3] >= 12 && (m.svg || usableSrc(m.src))).filter(m => {
    const l = letters(labelOf(m)).replace(/(logo|homepage|home)$/, '');
    if (l && names.some(n => n && l === n)) return true;
    // a picture file named "logo" in the top-left corner (a CSS background with no label) is the site's own
    const file = letters(String(m.src || '').split(/[?#]/)[0].split('/').pop());
    return /logo/.test(file) && m.b[0] < P.vw * 0.3 && m.b[1] < 200;
  }).map(m => ({ tag: m.svg || dataSvg(m.src) ? 'svg' : 'img', svg: m.svg || dataSvg(m.src) || null, src: m.svg || dataSvg(m.src) ? null : m.src, alt: labelOf(m), x: m.b[0], y: m.b[1], w: m.b[2], h: m.b[3],
    home: false, inHeader: false, named: true, fills: m.fills || [], z: 'main', fromBlocks: true }));
}

/**
 * Home-link groups as logo candidates (the logo as drawn: a wordmark in live text, or a mark the candidate list
 * missed). Only groups that compose completely (every piece has its markup or URL); a group of text alone must name
 * the brand, so a text link "Home" or "Shop" is never taken for a logo.
 */
export function groupLogos(P, names) {
  const out = [];
  for (const g of P.logoGroups || []) {
    const c = composeLogo(g);
    if (!c || !c.complete || c.external || g.y + g.h <= 0) continue;
    const text = g.parts.filter(p => p.tag === 'text').map(p => p.text).join(' ');
    const textOnly = g.parts.every(p => p.tag === 'text');
    const t = letters(text);
    if (textOnly && !(t && names.some(n => n && (t.includes(n) || (t.length >= 4 && n.includes(t)))))) continue;
    out.push({ tag: 'group', group: g, textOnly, x: g.x, y: g.y, w: g.w, h: g.h, alt: text, home: true, inHeader: !!g.inHeader, named: false, fills: [], z: 'header', fromGroup: true });
  }
  return out;
}

/**
 * The probe measures logo candidates and home-link groups before the visible blocks; a bar that appeared or collapsed
 * in between (a promo strip) shifts them. When home-link candidates match a block picture of the same size and x, the
 * candidates and groups move by that offset, so the logo sits where the header rows put it.
 */
export function alignLogos(P) {
  const media = P.blocks?.media;
  if (!media || !(P.logos || []).length) return P;
  const dys = [];
  for (const l of P.logos) {
    if (!(l.home || l.inHeader) || l.w < 20) continue;
    const m = media.filter(x => (x.tag === l.tag || (l.tag === 'img' && x.tag === 'bg')) && Math.abs(x.b[2] - l.w) <= 2 && Math.abs(x.b[3] - l.h) <= 2 && Math.abs(x.b[0] - l.x) <= 3)
      .sort((a, b) => Math.abs(a.b[1] - l.y) - Math.abs(b.b[1] - l.y))[0];
    if (m) dys.push(m.b[1] - l.y);
  }
  if (!dys.length) return P;
  const count = new Map(); for (const d of dys) count.set(d, (count.get(d) || 0) + 1);
  const [dy, n] = [...count].sort((a, b) => b[1] - a[1])[0];
  if (!dy || n * 2 < dys.length) return P;
  return { ...P,
    logos: P.logos.map(l => ({ ...l, y: l.y + dy, ...(l.tile ? { tile: { ...l.tile, y: l.tile.y + dy } } : {}) })),
    logoGroups: (P.logoGroups || []).map(g => ({ ...g, y: g.y + dy })) };
}

const NAMED = { white: '#FFFFFF', black: '#000000', red: '#FF0000', blue: '#0000FF', green: '#008000', yellow: '#FFFF00', orange: '#FFA500', purple: '#800080', gray: '#808080', grey: '#808080', navy: '#000080' };
function hex6(c) {
  c = String(c).trim().toLowerCase();
  if (NAMED[c]) return NAMED[c];
  let m = /^#([0-9a-f]{3})$/.exec(c);
  if (m) return '#' + m[1].split('').map(x => x + x).join('').toUpperCase();
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(c);
  if (m) return m[2] === '00' ? null : '#' + m[1].toUpperCase();
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/.exec(c);
  if (m) return m[4] != null && parseFloat(m[4]) === 0 ? null : '#' + [m[1], m[2], m[3]].map(v => Math.min(255, +v).toString(16).padStart(2, '0')).join('').toUpperCase();
  return null;
}

/** The colours an SVG's markup paints: fills and strokes first (most used first), then gradient stops. */
export function svgColors(svg, standalone = false) {
  if (!svg) return [];
  const direct = new Map(), stops = new Map();
  for (const m of String(svg).matchAll(/(?:^|[\s;"'{])(fill|stroke|stop-color)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|[a-z]+)/gi)) {
    const h = hex6(m[2]);
    if (!h) continue;
    const t = m[1].toLowerCase() === 'stop-color' ? stops : direct;
    t.set(h, (t.get(h) || 0) + 1);
  }
  // a file shown through <img> is drawn on its own: a shape with no fill, no style and no class, under no group or root
  // that sets one, paints black (mozilla's "lockup-black.svg" sets only its white details)
  if (standalone && !/<(svg|g)\b[^>]*\sfill=/i.test(svg)) {
    const bare = [...String(svg).matchAll(/<(path|rect|circle|ellipse|polygon|polyline|text)\b([^>]*)>/gi)].filter(m => !/\s(fill|style|class)=/i.test(m[2])).length;
    if (bare) direct.set('#000000', (direct.get('#000000') || 0) + bare);
  }
  const by = t => [...t].sort((a, b) => b[1] - a[1]).map(([h]) => h);
  return [...new Set([...by(direct), ...by(stops)])];
}

/**
 * Score the probe's logo candidates; fall back to the JSON-LD logo or the touch icon (flagged).
 * @param {{y: number, h: number}} [band] the nav bar (wire.js navBandOf): a candidate inside it is in the header
 * @returns {object|null} the chosen candidate with `s` (score) and `r` (reasons)
 */
export function pickLogo(P, host, brandName, band) {
  // (a caller may hand over a JSON-LD name list or object: one string from here on)
  brandName = nameText(brandName) || host.split('.')[0];
  // the brand's first real word, letters only ("The Coca-Cola Company" -> "cocacola")
  const bn = letters(brandName.split(/\s+/).find(w => letters(w).length >= 3 && !/^(the|inc|llc|ltd|co|company|group)$/i.test(letters(w))) || brandName);
  const root = letters(host.split('.')[0]);
  const inBand = l => band && l.y != null && l.h != null && l.y + l.h / 2 >= band.y - 4 && l.y + l.h / 2 <= band.y + band.h + 4;
  // the probe's own home test is narrower than ours (a locale path, a landing page that links its logo to itself)
  const listed = (P.logos || []).map(l => (l.home || !linksHome(l.href, P.url) ? l : { ...l, home: true }));
  const same = (a, b) => Math.abs(a.x - b.x) <= 3 && Math.abs(a.y - b.y) <= 3;
  const extra = homeLinkLogos(P, band).filter(e => !listed.some(l => same(l, e) && l.home));
  extra.push(...labelledLogos(P, [bn, root]).filter(e => ![...listed, ...extra].some(l => same(l, e))));
  extra.push(...groupLogos(P, [bn, root]).filter(e => ![...listed, ...extra].some(l => l.x != null && l.x >= e.x - 3 && l.x <= e.x + e.w + 3 && Math.abs(l.y - e.y) <= e.h)));
  // the blocks hold only what really showed: of two home-link copies (a white one for a dark hero, a black one for the
  // light bar) the one drawn on screen is the logo
  const media = P.blocks?.media || [];
  const shown = l => l.fromBlocks || l.fromGroup || media.some(m => Math.abs(m.b[2] - l.w) <= 2 && Math.abs(m.b[3] - l.h) <= 2 && Math.abs(m.b[0] - l.x) <= 3);
  const anyShown = [...listed, ...extra].some(l => (l.home || l.inHeader) && l.w >= 20 && shown(l));
  const ranked = [...listed, ...extra].map(l => {
    let s = 0; const r = [];
    if (anyShown && media.length && !shown(l)) { s -= 30; r.push('not shown'); }
    const header = l.inHeader || inBand(l);
    if (l.home) { s += 40; r.push('links home'); }
    if (header) { s += 15; r.push('in header'); }
    if (l.named) { s += 25; r.push('named logo/brand'); }
    const alt = letters(l.alt);
    if (alt && ((bn && alt.includes(bn)) || (root && alt.includes(root)))) { s += 15; r.push('alt = brand'); }
    // a picture inside a link to another page of the site is a nav item ("Gift Guide"), unless it names the brand
    const fileNames = root && letters(String(l.src || '').split(/[?#]/)[0].split('/').pop()).includes(root);
    if (!l.home && l.href && !isHomeHref(l.href, P.url) && !/^(#|javascript:)/i.test(l.href) && !r.includes('alt = brand') && !fileNames) {
      try { if (new URL(l.href, P.url).hostname.replace(/^www\./, '') === new URL(P.url).hostname.replace(/^www\./, '')) { s -= 30; r.push('links elsewhere'); } } catch { /* not a URL */ }
    }
    const off = l.y + l.h <= 0 || l.x + l.w <= 0 || l.x >= P.vw;
    if (l.y < 160 && !off && l.x < P.vw * 0.5) { s += 15; r.push('top of page'); }
    // a fixed header is reported as an overlay zone: inside the nav bar it is still the header
    if (l.z === 'overlay' && !inBand(l)) s -= 40;
    // outside the page (a closed menu, a slid-away bar): only a copy named after the brand still stands for the logo
    const file = letters(String(l.src || '').split(/[?#]/)[0].split('/').pop());
    // ... and loses to a copy on screen (a sticky mini bar that slid away vs the masthead)
    if (off) { s -= !r.includes('alt = brand') && !(root && file.includes(root)) ? 60 : 20; r.push('off screen'); }
    if (l.y > P.vh) s -= 30;
    if (l.w < 20 || l.h < 12) { s -= 25; r.push('tiny'); }
    // a newspaper masthead links home and can be wide
    // (a big picture that does not link home is a hero or a card photo, whatever its alt says)
    if ((l.home ? l.w > 720 : l.w > 420) || l.h > 160) { s -= l.home ? 25 : 50; r.push('too big'); }
    // a wordmark set in live text (the home link "Uber" in the brand's font) is drawn as text
    if (l.tag === 'group' && l.textOnly) { s -= 10; r.push('live text'); }
    return { ...l, s, r };
  }).sort((a, b) => b.s - a.s || a.y - b.y);
  // the full wordmark beats the icon: of two home links that name the brand, a picture three times the size of the
  // top one, close behind it, is the logo (a masthead over a sticky bar's monogram)
  const top = ranked[0];
  const named = l => l.home && (l.r.includes('named logo/brand') || l.r.includes('alt = brand'));
  if (top && named(top) && top.w && top.h) {
    const big = ranked.find(l => l !== top && named(l) && l.s >= top.s - 20 && l.w * l.h >= top.w * top.h * 3 && !l.r.includes('too big') && !l.r.includes('off screen') && !l.r.includes('not shown'));
    if (big) return { ...big, r: [...big.r, 'full wordmark'] };
  }
  if (top && top.s >= 30) return top;
  const ldLogo = ((P.meta.ld || []).find(x => x.logo) || {}).logo;
  const touch = ((P.meta.icons || []).find(i => /apple-touch/.test(i.rel)) || {}).href;
  if (ldLogo || touch) return { tag: 'img', src: ldLogo || touch, alt: brandName, w: null, h: null, s: 0, r: [ldLogo ? 'fallback: JSON-LD Organization.logo' : 'fallback: apple-touch-icon'], fills: [] };
  return null;
}

/**
 * A "tile" the same colour as the bar it sits on is no tile (the link's own white box on a white header): the logo's
 * colours would read as that background.
 */
export function dropFlatTile(l, P) {
  if (!l?.tile || !P.blocks) return l;
  const t = l.tile, c = flat(t.c, '#ffffff');
  const behind = (P.blocks.surf || []).filter(s => s.bg && s.b[2] * s.b[3] > t.w * t.h * 1.5 && s.b[0] <= t.x + 2 && s.b[1] <= t.y + 2 && s.b[0] + s.b[2] >= t.x + t.w - 2 && s.b[1] + s.b[3] >= t.y + t.h - 2)
    .sort((a, b) => a.b[2] * a.b[3] - b.b[2] * b.b[3])[0];
  const under = behind ? behind.bg : P.structure?.nav?.bg || P.structure?.pageBg;
  if (!under || dE(c, flat(under, '#ffffff')) >= 0.02) return l;
  const { tile, ...rest } = l;
  return rest;
}

/**
 * Header SVG fills measured in both passes, matched by position and weight: rendered-pass colour -> light-pass
 * colour. The logo is recorded once, in the rendered theme; this map repaints it in the canonical one.
 */
export function themeFillMap(from, to) {
  const m = new Map();
  (from || []).forEach(([h, w], i) => { const t = (to || [])[i]; if (h && t && t[1] === w && t[0] !== h) m.set(String(h).toLowerCase(), t[0]); });
  return m;
}

/** A logo candidate or home-link group with its colours (fills, tile, live text, the SVG's own fill attributes) mapped. */
export function rethemeLogo(l, map) {
  if (!l || !map || !map.size) return l;
  const tr = h => { if (!h) return h; const [hex, a] = String(h).split(':'); const t = map.get(hex.toLowerCase()); return t ? (a ? `${t}:${a}` : t) : h; };
  const out = { ...l };
  if (l.fills) out.fills = l.fills.map(([h, w]) => [tr(h), w]);
  if (l.tile) out.tile = { ...l.tile, c: tr(l.tile.c) };
  if (l.color) out.color = tr(l.color);
  for (const k of ['svg', 'svgFile']) if (l[k]) out[k] = l[k].replace(/#[0-9a-f]{6}(?![0-9a-f])/gi, h => map.get(h.toLowerCase()) || h);
  if (l.parts) out.parts = l.parts.map(p => rethemeLogo(p, map));
  return out;
}

/** The stops of a gradient tile (probe v8 `tile.g`), as hex. */
const tileStops = t => (t?.g ? colorsIn(t.g).map(c => flat(c, '#ffffff')).filter(Boolean) : []);

/** An inline <svg> copied out of a page needs xmlns, and currentColor pinned to the colour it had there. */
export function standaloneSvg(svg, fills) {
  if (!svg) return null;
  // a file's prolog (XML declaration, doctype, comments) goes: the root <svg> comes first, so it can be nested or tiled
  svg = String(svg).replace(/^\s*(<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->|\s)*/i, '');
  // (a page may write a wrong namespace, "https://www.w3.org/2000/svg": inline it renders, as a file it does not)
  let out = svg.replace(/^(<svg[^>]*\s)xmlns="(?!http:\/\/www\.w3\.org\/2000\/svg")[^"]*"/, '$1xmlns="http://www.w3.org/2000/svg"')
    .replace(/^<svg(?![^>]*\sxmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"');
  const c = fills && fills[0] && fills[0][0].split(':')[0];
  if (/currentColor/i.test(out) && c && !/^<svg[^>]*\scolor=/.test(out)) out = out.replace(/^<svg/, `<svg color="${c}"`);
  return out;
}

/** Put the mark on its tile: an outer SVG with the tile as a rounded rect and the mark centred on it. */
export function onTile(svg, tile, w, h) {
  if (!svg || !tile) return svg;
  const W = tile.w, H = tile.h, rx = Math.min(parseFloat(tile.radius) || 0, Math.min(W, H) / 2);
  const inner = svg.replace(/^<svg([^>]*)>/, (m, attrs) => `<svg${attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '')} x="${(W - w) / 2}" y="${(H - h) / 2}" width="${w}" height="${h}">`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" rx="${rx}" fill="${tile.c.split(':')[0]}"/>${inner}</svg>`;
}

/**
 * @param {object} lg the chosen candidate
 * @param {object} [drawn] the whole home link composed as drawn (probe v6): {svg, complete, width, height, anatomy, x, y}
 */
export function logoOut(lg, drawn) {
  if (!lg && !(drawn && drawn.svg && drawn.complete && !drawn.external)) return null;
  // (an SVG file the probe fetched counts only when whole: the probe keeps 30,000 characters of it)
  const whole = t => (t && /<\/svg>\s*$/i.test(t) ? t : null);
  // the logo file as the page fetched it (probe v8 logos[].data): its bytes, so nothing depends on hotlinking
  const own = lg ? lg.svg || whole(lg.svgFile) || dataSvg(lg.data) : null;
  let svg = lg ? standaloneSvg(own, lg.fills) : null;
  // a CSS-mask logo (probe v8 mask: 1): the file is only the shape, the colour is the paint through it
  const paint = lg?.mask && lg.fills?.[0]?.[0] ? lg.fills[0][0].split(':')[0] : null;
  if (paint && svg) svg = svg.replace(/(fill|stroke)(\s*[:=]\s*["']?)(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|black|white)/gi, (m, k, sep) => `${k}${sep}${paint}`).replace(/^<svg(?![^>]*\sfill=)/, `<svg fill="${paint}"`);
  else if (paint && lg.w && lg.h && /^data:image\//i.test(lg.data || '')) {
    const id = 'm' + Math.round(lg.w * 7 + lg.h);
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lg.w}" height="${lg.h}" viewBox="0 0 ${lg.w} ${lg.h}"><defs><mask id="${id}" style="mask-type:alpha"><image href="${lg.data.replace(/"/g, '%22')}" width="${lg.w}" height="${lg.h}" preserveAspectRatio="xMidYMid meet"/></mask></defs><rect width="${lg.w}" height="${lg.h}" fill="${paint}" mask="url(#${id})"/></svg>`;
  }
  const mark = lg && lg.tile && svg ? onTile(svg, lg.tile, lg.w, lg.h) : svg;
  // the composed group replaces a lone mark when it draws more than the mark (a wordmark beside it)
  const useDrawn = drawn && drawn.svg && drawn.complete && !drawn.external && (!lg || drawn.width * drawn.height > (lg.tile ? lg.tile.w * lg.tile.h : lg.w * lg.h) * 1.3 || !mark);
  return {
    type: useDrawn ? 'svg' : lg.tag, src: useDrawn ? null : lg.src || null, svg: useDrawn ? drawn.svg : mark, alt: lg?.alt || '',
    // the bytes the page fetched for an image logo (probe v8), when no SVG stands for it
    ...(!useDrawn && !mark && lg?.data && /^data:image\//i.test(lg.data) ? { data: lg.data } : {}),
    width: useDrawn ? drawn.width : lg.tile ? lg.tile.w : lg.w, height: useDrawn ? drawn.height : lg.tile ? lg.tile.h : lg.h,
    x: useDrawn ? drawn.x : lg.x ?? null, y: useDrawn ? drawn.y : lg.y ?? null,
    anatomy: drawn?.anatomy || null,
    markOnly: useDrawn && mark ? { svg: mark, width: lg.tile ? lg.tile.w : lg.w, height: lg.tile ? lg.tile.h : lg.h } : null,
    colors: useDrawn && drawn.colors?.length ? drawn.colors : lg ? [...new Set([...(lg.tile ? [lg.tile.c, ...tileStops(lg.tile)] : []), ...[...(lg.fills || []).map(([h]) => h)
      // the measured fills are the main ones; a file or markup may paint more (the black name beside a yellow mark);
      // a picture shown through a CSS filter (probe v8) is the colour the filter makes of it
      .concat(lg.svg ? svgColors(lg.svg) : svgColors(lg.svgFile, true))].map(h => filtered(h.split(':')[0].toUpperCase(), lg.filter))].map(h => h.split(':')[0].toUpperCase()))].slice(0, 8) : [],
    filter: !useDrawn && lg?.filter && lg.filter !== 'none' ? lg.filter : null,
    tile: lg?.tile ? { color: lg.tile.c.split(':')[0].toUpperCase(), radius: lg.tile.radius } : null,
    score: lg?.s ?? 0, reasons: lg?.r || ['the home link as drawn'],
  };
}

/**
 * A light logo drawn for a dark bar (a white wordmark on a navy header) is invisible on its own. The logo keeps the
 * colour it sat on (`background`); an SVG logo whose every colour is light, on a dark bar, is written on that colour.
 * @param {object|null} logo logoOut()
 * @param {object|null} layout structureOf()
 */
export function logoBackdrop(logo, layout) {
  if (!logo || logo.y == null || !layout) return logo;
  const y = logo.y + (logo.height || 0) / 2;
  const row = (layout.header || []).find(h => h.background && h.y <= y && y < h.y + h.height);
  const band = [...(layout.bands || [])].reverse().find(b => b.background && b.y <= y && y < b.y + b.height);
  const bg = row?.background || band?.background || null;
  if (!bg) return logo;
  const out = { ...logo, background: bg.split(':')[0].toUpperCase() };
  const cs = (logo.colors || []).filter(c => /^#[0-9A-F]{6}$/i.test(c));
  const light = cs.length && cs.every(c => contrast(c, '#FFFFFF') < 1.6);
  if (light && logo.svg && contrast(cs[0], out.background) >= 3 && logo.width && logo.height) {
    const pad = Math.max(4, Math.round(logo.height * 0.25));
    out.svg = onTile(logo.svg, { c: out.background, w: logo.width + 2 * pad, h: logo.height + 2 * pad, radius: '0px' }, logo.width, logo.height);
    out.backdrop = true;
  }
  return out;
}
