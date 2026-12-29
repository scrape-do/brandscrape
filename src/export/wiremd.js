// Wireframes (probe v6) as Markdown: the header rows and each section's layout tree, nested lists with
// positions, gaps and styles, so a builder can place every element without seeing the page.
import { sig } from '../score/wire.js';
import { cssWhole } from '../score/util.js';

const col = c => { if (!c) return null; const [h, a] = String(c).split(':'); const H = h.toUpperCase(); return a && +a < 0.98 ? `${H} at ${Math.round(+a * 100)}%` : H; };
const qt = s => s == null ? '""' : `"${String(s).replace(/"/g, "'").slice(0, 300)}${String(s).length > 300 ? '…' : ''}"`;
const r0 = v => (v && v !== '0px' ? v : null);
const pad = p => (!p ? null : (() => { const [t, r, b, l] = p.split(' ').map(Number); return t === b && r === l ? (t === r ? `${t}px` : `${t}px ${r}px`) : `${t}px ${r}px ${b}px ${l}px`; })());
const border = b => { if (!b) return null; const m = /^(?:([trbl]+) )?([\d.]+px) (.+)$/.exec(b); if (!m) return b; const side = { t: 'top', b: 'bottom', l: 'left', r: 'right' }; return `${m[2]} ${col(m[3])} ${m[1] ? m[1].split('').map(k => side[k]).join('/') + ' ' : ''}border`; };

/** "40px/400 Sharp Grotesk #1E1919 italic uppercase" */
export function font(st) {
  if (!st) return '';
  const bits = [`${st.size}/${st.weight}`, st.family, col(st.color)];
  if (st.lineHeight && st.lineHeight !== 'normal') bits.push(`line ${st.lineHeight}`);
  if (st.letterSpacing && st.letterSpacing !== 'normal' && parseFloat(st.letterSpacing) !== 0) bits.push(`tracking ${st.letterSpacing}`);
  if (st.italic) bits.push('italic');
  if (st.transform && st.transform !== 'none') bits.push(st.transform);
  if (st.decoration && /underline/.test(st.decoration)) bits.push('underlined');
  return bits.filter(Boolean).join(' ');
}

/** Stable names for inline SVG icons, shared by DESIGN.md and the files written next to it. */
export function iconAssets(brand) {
  const map = new Map();
  const walk = n => {
    if (!n) return;
    if (n.t === 'leaf') {
      if (n.svg && /^(icon|image|icon-button)$/.test(n.kind) && !map.has(n.svg)) map.set(n.svg, `assets/icon-${map.size + 1}.svg`);
      if (n.iconSvg && !map.has(n.iconSvg)) map.set(n.iconSvg, `assets/icon-${map.size + 1}.svg`);
      return;
    }
    if (n.t === 'card') return walk(n.child);
    if (n.t === 'layer') { walk(n.back); walk(n.front); (n.children || []).forEach(walk); return; }
    (n.children || n.items || []).forEach(walk);
  };
  for (const row of brand.layout?.header || []) for (const g of row.groups) for (const it of g.items) for (const s of [it.svg, it.iconSvg]) if (s && !map.has(s)) map.set(s, `assets/icon-${map.size + 1}.svg`);
  for (const s of brand.layout?.sections || []) walk(s.wire?.tree);
  return map;
}

/** " (assets/icon-3.svg)" or " (https://...)" for the icon inside a control, when it was captured. */
const iconRef = (n, A) => (n.iconSvg && A.get(n.iconSvg) ? ` (${A.get(n.iconSvg)})` : n.iconSrc && !n.iconSrc.startsWith('data:') ? ` (${n.iconSrc})` : '');

function leaf(n, A) {
  const st = n.style;
  switch (n.kind) {
    case 'button': return `button ${qt(n.text)}: ${n.bg ? col(n.bg) + ' fill' : 'no fill'}${n.border ? ', ' + border(n.border) : ''}, ${font(st)}, ${n.w}x${n.h}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.pad ? `, padding ${pad(n.pad)}` : ''}${n.icon ? `, ${n.icon[1]}px icon${iconRef(n, A)} ${n.icon[0] > n.w / 2 ? 'after' : 'before'} the text` : ''}`;
    case 'link': return `${n.popup ? 'menu' : 'link'} ${qt(n.text || '(icon)')}: ${font(st)}${n.border ? ', ' + border(n.border) : ''}${n.icon ? `, ${n.icon[1]}px icon${iconRef(n, A)} ${n.icon[0] > n.w / 2 ? 'after' : 'before'}` : ''}${n.popup ? ', opens a menu' : ''}`;
    case 'icon-button': return `icon button${n.label ? ` ${qt(n.label)}` : ''} ${n.w}x${n.h}${n.bg ? `, ${col(n.bg)} fill` : ''}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.svg && A.get(n.svg) ? ` (${A.get(n.svg)})` : n.src && !n.src.startsWith('data:') ? ` (${n.src})` : ''}`;
    case 'input': return `field ${n.placeholder ? qt(n.placeholder) : `(${n.input})`}: ${n.w}x${n.h}${n.bg ? `, ${col(n.bg)} fill` : ''}${n.border ? ', ' + border(n.border) : ''}${r0(n.radius) ? `, radius ${n.radius}` : ''}`;
    case 'icon': return `icon ${n.w}x${n.h}${n.svg && A.get(n.svg) ? ` (${A.get(n.svg)})` : n.src && !n.src.startsWith('data:') ? ` (${n.src})` : n.fills?.[0] ? ` in ${col(n.fills[0][0])}` : ''}`;
    case 'image': case 'video': case 'canvas': case 'iframe':
      return `${n.tag === 'bg' ? 'background picture' : n.kind === 'image' && n.tag === 'svg' ? 'illustration' : n.kind} ${n.w}x${n.h}${n.fit ? `, ${n.fit}` : ''}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.svg && A.get(n.svg) ? ` (${A.get(n.svg)})` : n.src && !n.src.startsWith('data:') ? `: ${n.src}` : n.kind === 'canvas' ? ' (animated canvas)' : ''}${n.alt ? ` alt ${qt(n.alt)}` : ''}`;
    case 'shape': return `shape ${n.w}x${n.h}: ${n.gradient ? '`' + cssWhole(n.gradient, 160) + '`' : col(n.bg)}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.border ? ', ' + border(n.border) : ''}`;
    case 'badge': return `badge ${qt(n.text)}: ${font(st)} on ${n.badge.bg ? col(n.badge.bg) : 'no fill'}${n.badge.border ? ', ' + border(n.badge.border) : ''}${r0(n.badge.radius) ? `, radius ${n.badge.radius}` : ''}${n.badge.pad ? `, padding ${pad(n.badge.pad)}` : ''}`;
    default: return `${n.kind === 'title' ? 'heading' : n.kind === 'li' ? 'list item' : n.kind} ${qt(n.text)}: ${font(st)}${st && /center|right/.test(st.align) ? `, ${st.align === 'center' ? 'centred' : 'right-aligned'}` : ''}, ${n.w}px wide${n.accents?.length ? `; ${n.accents.map(a => `${qt(a.text)} set apart in ${font(a.style)}`).join(', ')}` : ''}${n.links?.length ? `; ${n.links.map(l => qt(l.text)).join(', ')} inside it ${n.links.length > 1 ? 'are links' : 'is a link'} (${font(n.links[0].style)})` : ''}`;
  }
}

/** The texts and pictures of one repeat cell, in order: "Partner · Your files are now… · Connect now". */
function cellText(n, A) {
  const out = [];
  const walk = x => {
    if (!x) return;
    if (x.t === 'leaf') { if (x.text) out.push(qt(x.text.slice(0, 240))); else if (x.svg && A.get(x.svg)) out.push(A.get(x.svg)); else if (x.src && !x.src.startsWith('data:')) out.push(x.src); return; }
    if (x.t === 'card') return walk(x.child);
    if (x.t === 'layer') { walk(x.back); walk(x.front); (x.children || []).forEach(walk); return; }
    (x.children || x.items || []).forEach(walk);
  };
  walk(n);
  return out.join(' · ');
}

/** Leaf count, share of small (≤13px or icon) leaves, sample texts and colours inside a node. */
function density(n) {
  const d = { leaves: 0, small: 0, texts: [], sizes: new Set(), colors: new Set(), fills: new Set() };
  const walk = x => {
    if (!x) return;
    if (x.t === 'leaf') {
      d.leaves++;
      const fs = parseFloat(x.style?.size) || 0;
      if (x.kind === 'icon' || x.kind === 'icon-button' || (fs && fs <= 13)) d.small++;
      if (x.text && d.texts.length < 12) d.texts.push(x.text);
      if (fs) d.sizes.add(x.style.size);
      if (x.style?.color) d.colors.add(col(x.style.color));
      return;
    }
    if (x.t === 'card') { if (x.bg) d.fills.add(col(x.bg)); return walk(x.child); }
    if (x.t === 'layer') { walk(x.back); walk(x.front); (x.children || []).forEach(walk); return; }
    (x.children || x.items || []).forEach(walk);
  };
  walk(n);
  return { ...d, sizes: [...d.sizes].sort((a, b) => parseFloat(a) - parseFloat(b)).slice(0, 4), colors: [...d.colors], fills: [...d.fills] };
}

const alignOf = n => {
  const kids = n.children || [];
  if (kids.length < 2) return null;
  const c = n.x + n.w / 2;
  const centred = kids.every(k => Math.abs(k.x + k.w / 2 - c) <= 10) && kids.some(k => k.w < n.w - 40);
  const right = !centred && kids.every(k => Math.abs(k.x + k.w - (n.x + n.w)) <= 6) && kids.some(k => k.w < n.w - 40);
  return centred ? 'centred' : right ? 'right-aligned' : null;
};

/**
 * One node as nested list lines. `ox` is the section's content left (x positions are given from there).
 * @returns {string[]}
 */
export function nodeLines(n, A, ox, depth = 0) {
  const ind = '  '.repeat(depth);
  if (!n) return [];
  if (depth > 9) return [`${ind}- (more nested content)`];
  // a product UI drawn in live HTML (dozens of small labels and icons) is summarised, not itemised
  if (n.t !== 'leaf' && depth >= 1) {
    const d = density(n);
    if (d.leaves > 35 && d.small / d.leaves > 0.6) return [`${ind}- an interface mock-up ${n.w}x${n.h} at x +${Math.round(n.x - ox)}${n.t === 'card' ? ` (${n.bg ? col(n.bg) + ' fill' : 'no fill'}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.border ? ', ' + border(n.border) : ''})` : ''}: ${d.leaves} small elements (${d.texts.slice(0, 10).map(t => qt(t.slice(0, 30))).join(', ')}…), text ${d.sizes.join('/')} in ${d.colors.slice(0, 3).join(', ')}${d.fills.length ? `, panels ${d.fills.slice(0, 3).join(', ')}` : ''}. Draw it as a simplified screenshot-like panel.`];
  }
  const at = x => `x +${Math.round(x - ox)}`;
  if (n.t === 'leaf') return [`${ind}- ${leaf(n, A)}`];
  if (n.t === 'card') {
    const head = `${ind}- card ${n.w}x${n.h}: ${n.gradient ? '`' + cssWhole(n.gradient, 160) + '`' : n.bg ? col(n.bg) + ' fill' : 'no fill'}${n.border ? ', ' + border(n.border) : ''}${r0(n.radius) ? `, radius ${n.radius}` : ''}${n.shadow ? `, shadow \`${n.shadow}\`` : ''}${n.image ? ', background picture' : ''}, content inset ${n.inner.top}px ${n.inner.right}px ${n.inner.bottom}px ${n.inner.left}px:`;
    return [head, ...nodeLines(n.child, A, n.x + n.inner.left, depth + 1)];
  }
  if (n.t === 'layer') {
    if (n.back) return [`${ind}- layered: ${leaf(n.back, A)}, with on top (inset ${Math.round(n.front.y - n.back.y)}px from its top):`, ...nodeLines(n.front, A, n.back.x, depth + 1)];
    return [`${ind}- overlapping, back to front, in a ${Math.round(n.w)}x${Math.round(n.h)} box at x +${Math.round(n.x - ox)}:`, ...n.children.flatMap(k => {
      const kl = nodeLines(k, A, ox, depth + 1);
      if (kl.length) kl[0] = kl[0].replace(/^(\s*)- /, `$1- [at x +${Math.round(k.x - ox)}, ${Math.round(k.y - n.y)}px down] `);
      return kl;
    })];
  }
  if (n.t === 'repeat') {
    const first = n.items[0], cols = n.dir === 'across' ? n.items.length / (n.rows || 1) : 1;
    const simple = first.t === 'leaf';
    const what = n.dir === 'across'
      ? `${n.rows > 1 ? `grid of ${n.items.length}: ${Math.round(cols)} across x ${n.rows} rows` : `${n.items.length} side by side`}, each ${first.w}px wide, ${n.gap}px apart${n.rows > 1 ? `, rows ${n.rowGap}px apart` : ''}, from ${at(n.x)}`
      : `${n.items.length} stacked, ${n.gap}px apart`;
    // items of one kind can still differ in width: then each width is given
    const varied = n.items.some(it => Math.abs(it.w - first.w) > first.w * 0.1);
    if (simple) return [`${ind}- ${what.replace(`each ${first.w}px wide, `, varied ? '' : `each ${first.w}px wide, `)}, each a ${leaf({ ...first, text: null, src: null, svg: null, alt: '' }, A).replace(/ "\(icon\)"| ""/, '').replace(/, \d+x\d+(?=,|$)/, varied ? '' : '$&')}: ${n.items.slice(0, 16).map(it => (it.text ? qt(it.text.slice(0, 160)) + (varied ? ` (${it.w}px)` : '') : it.svg && A.get(it.svg) ? A.get(it.svg) : it.src && !it.src.startsWith('data:') ? it.src : `${it.w}x${it.h}`)).join(', ')}${n.items.length > 16 ? ', …' : ''}`];
    // item 1 is spelled out as the template; the rest are listed by their own text only (no recap of item 1)
    return [`${ind}- ${what}; each item is laid out like item 1:`, ...nodeLines(first, A, first.x, depth + 2), `${ind}  - items 2 to ${n.items.length}, same layout, their own text: ${n.items.slice(1, 12).map((it, i) => `${i + 2}) ${cellText(it, A)}`).join('; ')}${n.items.length > 12 ? '; …' : ''}`];
  }
  if (n.t === 'stack') {
    const al = alignOf(n);
    const lines = [`${ind}- column ${n.w}px wide at ${at(n.x)}${al ? `, ${al}` : ''}, top to bottom:`];
    n.children.forEach((k, i) => {
      const gap = i ? Math.round(k.y - (n.children[i - 1].y + n.children[i - 1].h)) : 0;
      const kl = nodeLines(k, A, ox, depth + 1);
      if (i && kl.length) kl[0] = kl[0].replace(/^(\s*)- /, `$1- ↓${gap}px, `);
      if (!al && kl.length && Math.abs(k.x - n.x) > 8) kl[0] = kl[0].replace(/^(\s*)- /, `$1- at ${at(k.x)}, `);
      lines.push(...kl);
    });
    return lines;
  }
  if (n.t === 'cols') {
    const lines = [`${ind}- ${n.children.length} columns side by side, top edges ${n.children.every(k => Math.abs(k.y - n.y) < 6) ? 'aligned' : Math.abs(n.children[0].y + n.children[0].h / 2 - (n.y + n.h / 2)) < 8 ? 'centred on each other' : 'staggered'}:`];
    n.children.forEach(k => {
      const kl = nodeLines(k, A, ox, depth + 1);
      if (kl.length) kl[0] = kl[0].replace(/^(\s*)- /, `$1- [${at(k.x)}, ${k.w}px${Math.abs(k.y - n.y) >= 6 ? `, ${Math.round(k.y - n.y)}px down` : ''}] `);
      lines.push(...kl);
    });
    return lines;
  }
  return [];
}

/** The header rows: background, height and each group of items with x positions. */
export function headerLines(rows, A) {
  return rows.map((r, i) => {
    const kind = i < rows.length - 1 ? 'top bar' : 'main bar';
    const head = `- ${kind}: y ${r.y}, ${r.height}px tall${r.background ? `, ${col(r.background)}` : ''}${r.border ? ', ' + border(r.border) : ''}${r.sticky ? ', sticky' : ''}.`;
    // each item carries its own x (where its text or box starts); a single "apart" figure contradicted them
    const groups = r.groups.map(g => `  - ${g.align} group from x ${g.x}, ${g.width}px wide: ${g.items.map(it => `${headerItem(it, A)} @x ${it.x}`).join('; ')}`);
    return [head, ...groups].join('\n');
  }).join('\n');
}

function headerItem(it, A) {
  const st = it.style ? `${it.style.size}/${it.style.weight}${it.style.color ? ' ' + col(it.style.color) : ''}${it.style.transform ? ' ' + it.style.transform : ''}` : '';
  switch (it.kind) {
    case 'logo': return `the logo (${it.width}x${it.height}) at x ${it.x}`;
    case 'button': return `button ${qt(it.text)} (${it.background ? col(it.background) + ' fill' : 'no fill'}${it.border ? ', ' + border(it.border) : ''}, ${st}, ${it.width}x${it.height}${r0(it.radius) ? `, radius ${it.radius}` : ''}${it.padding ? `, padding ${pad(it.padding)}` : ''})`;
    case 'dropdown': return `menu ${qt(it.text)} with a ${it.icon ? it.icon.size[0] + 'px ' : ''}chevron${iconRef(it, A)} (${st})`;
    case 'icon': case 'icon-button': return `${it.label ? qt(it.label) + ' as an ' : ''}icon ${it.width}x${it.height}${it.svg && A.get(it.svg) ? ` (${A.get(it.svg)})` : it.src && !it.src.startsWith('data:') ? ` (${it.src})` : ''}`;
    case 'image': return `image ${it.width}x${it.height}${it.src ? ` (${it.src})` : ''}`;
    case 'input': return `search field ${qt(it.placeholder || '')} ${it.width}x${it.height}`;
    case 'link': return `${qt(it.text || '(icon)')}${it.icon ? ` with a ${it.icon.size[0]}px icon${iconRef(it, A)} ${it.icon.side}` : ''} (${st})`;
    default: return `text ${qt(it.text || '')} (${st})`;
  }
}

export { sig, col };
