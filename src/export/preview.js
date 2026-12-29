// preview.html: the page put back together from the measurements alone, no model. Every band, painted box,
// picture and text run sits where it was measured, in its own font, colour and size. Not responsive (it is a
// 1:1 snapshot at the measured width), but it shows what the spec knows, and it is a starting point.
import { iconAssets } from './wiremd.js';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = c => { if (!c) return null; const [h, a] = String(c).split(':'); if (!a) return h; const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const border = b => { if (!b) return ''; const m = /^(?:([trbl]+) )?([\d.]+px) (.+)$/.exec(b); if (!m) return ''; const sides = m[1] ? m[1].split('').map(k => ({ t: 'top', r: 'right', b: 'bottom', l: 'left' })[k]) : null; return sides ? sides.map(s => `border-${s}:${m[2]} solid ${col(m[3])};`).join('') : `border:${m[2]} solid ${col(m[3])};`; };
const fontCss = st => !st ? '' : `font-family:'${esc(st.family)}',system-ui,sans-serif;font-size:${st.size};font-weight:${st.weight};${st.gradient ? `background:${esc(st.gradient)};-webkit-background-clip:text;background-clip:text;color:transparent;` : `color:${col(st.color)};`}${st.lineHeight && st.lineHeight !== 'normal' ? `line-height:${st.lineHeight};` : ''}${st.letterSpacing && st.letterSpacing !== 'normal' ? `letter-spacing:${st.letterSpacing};` : ''}${st.italic ? 'font-style:italic;' : ''}${st.transform && st.transform !== 'none' ? `text-transform:${st.transform};` : ''}${st.decoration && /underline/.test(st.decoration) ? 'text-decoration:underline;' : ''}`;
const box = n => `left:${Math.round(n.x)}px;top:${Math.round(n.y)}px;width:${Math.round(n.w)}px;height:${Math.round(n.h)}px;`;

/** Every node of a layout tree, flattened (cards before their content, so they paint underneath). */
function flatten(n, out) {
  if (!n) return out;
  if (n.t === 'leaf') { out.push(n); return out; }
  if (n.t === 'card') { out.push(n); return flatten(n.child, out); }
  if (n.t === 'layer') { flatten(n.back, out); flatten(n.front, out); (n.children || []).forEach(k => flatten(k, out)); return out; }
  for (const k of n.children || n.items || []) flatten(k, out);
  return out;
}

/** A picture URL that can be shown: a real URL, or a whole data:image URI (the probe cuts long ones to "data:"). */
const usable = u => !!u && (!u.startsWith('data:') || (/^data:image\/[a-z0-9+.-]+[;,]/i.test(u) && u.length > 40));
const rad = n => (n.radius ? `border-radius:${n.radius};` : '');
/** Opacity and blend as measured (probe v8): a 5% grain stays a 5% grain, a multiply video stays multiplied. */
const fx = n => `${n.alpha != null && n.alpha < 0.98 ? `opacity:${n.alpha};` : ''}${n.blend && n.blend !== 'normal' ? `mix-blend-mode:${n.blend};` : ''}`;
/** A box's paint: its gradient layered over its fill colour (either may be missing). */
const paintOf = (g, c) => (g ? `background:${esc(g)}${c ? `, ${col(c)}` : ''};` : c ? `background:${col(c)};` : '');
// a photo that does not load drops its src (no broken-image icon or alt text) and shows a striped box instead (only
// then: a transparent picture that loads keeps what is behind it)
const PIC = ` onerror="this.onerror=null;this.alt='';this.removeAttribute('src');this.classList.add('pic')"`;
const ph = (n, label) => `<div class="ph" style="${box(n)}${rad(n)}">${label ? `<span>${esc(label)}</span>` : ''}</div>`;

/** Text with its forced line breaks (probe v8 `nl`: offsets where a <br> or a block inside a heading starts a line). */
const lines = n => (n.nl?.length ? [0, ...n.nl, String(n.text).length].slice(1).map((e, k, a) => esc(String(n.text).slice(k ? a[k - 1] : 0, e).trim())).join('<br>') : esc(n.text));

function leafHtml(n, A) {
  const src = n.svg && A.get(n.svg) ? A.get(n.svg) : usable(n.src) ? n.src : null;
  switch (n.kind) {
    // a video shows its poster, else its first frame; an embedded frame or a canvas is drawn as a placeholder
    case 'video':
      if (usable(n.poster)) return `<img src="${esc(n.poster)}" alt="" style="${box(n)}object-fit:cover;${rad(n)}${fx(n)}">`;
      return src ? `<video src="${esc(src)}" muted playsinline preload="auto" style="${box(n)}object-fit:cover;${rad(n)}${fx(n)}"></video>` : ph(n, 'video');
    // (a canvas is mostly a decorative animated layer: nothing is drawn for it)
    case 'iframe': return usable(n.poster) ? `<img src="${esc(n.poster)}" alt=""${PIC} style="${box(n)}object-fit:cover;${rad(n)}">` : ph(n, 'embedded frame');
    case 'canvas': return '';
    // a photo that does not load (hotlink protection, an expired URL) leaves its striped box, not a broken icon
    case 'image': case 'icon':
      // a CSS-mask picture (probe v8) is its shape painted in the measured colour
      if (n.tag === 'mask' && n.paint && src) return `<div style="${box(n)}background:${col(n.paint)};-webkit-mask:url(&quot;${esc(src)}&quot;) center/contain no-repeat;mask:url(&quot;${esc(src)}&quot;) center/contain no-repeat;${fx(n)}"></div>`;
      return src ? `<img src="${esc(src)}" alt="${esc(n.alt)}"${n.kind === 'image' ? PIC : ''} style="${box(n)}object-fit:${/contain|scale-down/.test(n.fit || '') ? 'contain' : 'cover'};${n.radius ? `border-radius:${n.radius};` : ''}${fx(n)}">` : '';
    case 'shape': return `<div style="${box(n)}background:${n.gradient ? esc(n.gradient) : col(n.bg)};${n.radius ? `border-radius:${n.radius};` : ''}${border(n.border)}"></div>`;
    case 'button': case 'icon-button': case 'input': {
      const icon = n.svg && A.get(n.svg) ? A.get(n.svg) : n.src && !n.src.startsWith('data:') ? n.src : null;
      // the icon at its measured size (a round category picture is as big as its button), else at most 32px
      const [iw, ih] = n.icon && n.icon[1] > 0 && n.icon[2] > 0 ? [Math.min(n.w, n.icon[1]), Math.min(n.h, n.icon[2])] : [Math.min(n.w, 32), Math.min(n.h, 32)];
      const inner = n.kind === 'icon-button' ? (icon ? `<img src="${esc(icon)}" style="position:static;width:${iw}px;height:${ih}px;object-fit:contain;${n.radius ? `border-radius:${n.radius};` : ''}">` : '') : esc(n.text || n.placeholder || '');
      return `<div class="ctl" style="${box(n)}${n.bg ? `background:${col(n.bg)};` : ''}${border(n.border)}${n.radius ? `border-radius:${n.radius};` : ''}${n.shadow ? `box-shadow:${esc(n.shadow)};` : ''}${fontCss(n.style)}">${inner}</div>`;
    }
    case 'badge': return `<div class="ctl" style="${box(n)}${n.badge.bg ? `background:${col(n.badge.bg)};` : ''}${border(n.badge.border)}${n.badge.radius ? `border-radius:${n.badge.radius};` : ''}${fontCss(n.style)}">${esc(n.text)}</div>`;
    default: {
      // text: its measured box is the ink extent; a little slack keeps the same line breaks in a fallback font
      const align = n.style && /center|right/.test(n.style.align) ? `text-align:${n.style.align};` : '';
      const one = !n.nl?.length && n.h < (parseFloat(n.style?.size) || 16) * 1.9 ? 'white-space:nowrap;' : '';
      return `<div class="t" style="left:${Math.round(n.x) - 2}px;top:${Math.round(n.y)}px;width:${Math.round(n.w) + 6}px;${fontCss(n.style)}${align}${one}">${lines(n)}</div>`;
    }
  }
}

/**
 * A heading with phrases styled apart (an inline-block word in another colour or font), drawn as one run of text in
 * reading order: the heading's own words, each phrase as a styled span where it reads. Words of the full text that
 * neither the heading nor a phrase shows (a rotating word waiting its turn) are left out, so nothing is stacked.
 * null when the heading's own words do not line up with its full text.
 */
export function inlineAccents(n) {
  const full = n.full || n.text;
  const own = String(n.ownText ?? '').split(/\s+/).filter(Boolean);
  if (!full || !own.length || !n.accents?.some(a => a.text)) return null;
  const norm = w => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const acc = n.accents.filter(a => a.text).map(a => ({ a, words: String(a.text).split(/\s+/).filter(Boolean).map(norm).filter(Boolean) })).filter(x => x.words.length);
  const toks = String(full).split(/\s+/).filter(Boolean);
  const out = [];
  let oi = 0;
  for (let i = 0; i < toks.length;) {
    if (oi < own.length && norm(own[oi]) === norm(toks[i])) { out.push(esc(toks[i])); oi++; i++; continue; }
    const hit = acc.find(x => x.words.every((w, k) => norm(toks[i + k] || '') === w));
    if (hit) { out.push(`<span style="${fontCss(hit.a.style)}">${esc(toks.slice(i, i + hit.words.length).join(' '))}</span>`); i += hit.words.length; acc.splice(acc.indexOf(hit), 1); continue; }
    i++;
  }
  if (oi < own.length || out.length === own.length) return null;
  const align = n.style && /center|right/.test(n.style.align) ? `text-align:${n.style.align};` : '';
  return `<div class="t" style="left:${Math.round(n.x) - 2}px;top:${Math.round(n.y)}px;width:${Math.round(n.w) + 6}px;${fontCss(n.style)}${align}">${out.join(' ')}</div>`;
}

/**
 * A section the blocks did not reach, drawn from the section stack: its heading, a line of its text and its buttons,
 * stacked from its top padding, centred or at the gutter as measured.
 */
function sketch(s, L, b) {
  if (s.kind === 'nav' || s.kind === 'footer' || !(s.heading || s.text || s.buttons?.length)) return [];
  const W = L.viewport, cw = Math.min(s.contentWidth || parseFloat(L.container) || W - 160, W);
  const left = s.align === 'center' ? Math.round((W - cw) / 2) : parseFloat(L.gutter) || Math.round((W - cw) / 2);
  const align = s.align === 'center' ? 'text-align:center;' : '';
  let y = s.y + (s.paddingY?.[0] ?? 48);
  const out = [];
  const st = (o, fam) => fontCss({ family: o.fontFamily || fam, size: o.fontSize, weight: o.fontWeight || 400, color: o.color, lineHeight: o.lineHeight, letterSpacing: o.letterSpacing });
  if (s.heading?.text) {
    const w = Math.min(cw, parseFloat(s.heading.maxWidth) || cw);
    out.push(`<div class="t" style="left:${s.align === 'center' ? Math.round((W - w) / 2) : left}px;top:${Math.round(y)}px;width:${Math.round(w)}px;${st(s.heading, b.typography?.fontFamilies?.heading)}${align}">${esc(s.heading.text)}</div>`);
    const fs = parseFloat(s.heading.fontSize) || 32, lh = parseFloat(s.heading.lineHeight) || fs * 1.2;
    y += Math.max(1, Math.ceil((String(s.heading.text).length * fs * 0.5) / w)) * lh + 16;
  }
  if (s.text?.sample) {
    const w = Math.min(cw, parseFloat(s.text.maxWidth) || cw);
    out.push(`<div class="t" style="left:${s.align === 'center' ? Math.round((W - w) / 2) : left}px;top:${Math.round(y)}px;width:${Math.round(w)}px;${st(s.text, b.typography?.fontFamilies?.body)}${align}">${esc(s.text.sample)}</div>`);
    const fs = parseFloat(s.text.fontSize) || 16, lh = parseFloat(s.text.lineHeight) || fs * 1.5;
    y += Math.max(1, Math.ceil((String(s.text.sample).length * fs * 0.5) / w)) * lh + 24;
  }
  const pb = b.components?.buttonPrimary;
  let x = left;
  const labels = (s.buttons || []).slice(0, 3);
  const widths = labels.map(t => Math.round(String(t).length * 8.5 + 40));
  if (s.align === 'center') x = Math.round((W - (widths.reduce((a, w) => a + w, 0) + 12 * (labels.length - 1))) / 2);
  labels.forEach((t, k) => {
    const filled = k === 0 && pb;
    out.push(`<div class="ctl" style="left:${x}px;top:${Math.round(y)}px;width:${widths[k]}px;height:44px;${filled && pb.background ? `background:${col(pb.background)};color:${col(pb.textColor)};` : `border:1px solid currentColor;`}${pb?.borderRadius ? `border-radius:${pb.borderRadius};` : ''}font:500 15px system-ui,sans-serif">${esc(t)}</div>`);
    x += widths[k] + 12;
  });
  return out;
}

/**
 * @param {object} b Brand from score() with probe-v6 layout trees
 * @returns {string|null} HTML, or null when the probe had no block data
 */
export function toPreview(b) {
  const L = b.layout;
  // a browser probe whose visible blocks missed the content is sketched from its section stack (heading, text,
  // buttons); a probe with no blocks at all (static, older versions) gets no preview
  if (!L?.sections?.length || !L.viewport || !(L.sections.some(s => s.wire) || (L.bands && L.sections.some(s => s.heading || s.text)))) return null;
  const A = iconAssets(b);
  const W = L.viewport;
  const H = Math.max(...L.sections.map(s => s.y + s.height), 900);
  const faces = (b.typography.faceFiles || []).map(f => `@font-face{font-family:'${esc(f.family)}';src:url("${esc(f.url)}");font-weight:${esc(f.weight)};font-style:${esc(f.style)};font-display:swap}`).join('\n');
  // paint order: bands, section backdrops, then painted boxes and pictures in document order (a panel painted after a
  // background video sits on it), then controls and text on top
  const layers = { band: [], back: [], box: [], media: [], top: [] };
  const mid = [];
  // (probe v8: z is the stacking layer, so a z-index:-1 background paints under everything of its section)
  const paint = (n, html, rank) => mid.push({ k: n.i != null && n.i >= 0 ? (n.z || 0) * 1e6 + n.i : rank ? Infinity : -1, rank, html });
  if (L.bands?.length) for (const bd of L.bands) layers.band.push(`<div style="left:0;top:${bd.y}px;width:${W}px;height:${bd.height}px;${paintOf(bd.gradient, bd.background) || 'background:transparent;'}"></div>`);
  else for (const s of L.sections) layers.band.push(`<div style="left:0;top:${s.y}px;width:${W}px;height:${s.height}px;background:${s.backgroundImage?.css ? esc(s.backgroundImage.css) : col(s.background) || 'transparent'}"></div>`);
  for (const s of L.sections) {
    const bd = s.wire?.backdrop;
    // clipped to its section: a page-tall background picture owned by a thin band must not cover the hero above it
    if (bd?.src && usable(bd.src)) {
      const top = bd.y ?? s.y + Math.max(0, s.height - bd.size[1]);
      layers.back.push(`<div style="left:0;top:${s.y}px;width:${W}px;height:${s.height}px;overflow:hidden"><img src="${esc(bd.src)}" alt="" onerror="this.remove()" style="position:absolute;left:${Math.round(bd.x ?? 0)}px;top:${Math.round(top - s.y)}px;width:${Math.round(bd.size[0] || W)}px;height:${Math.round(bd.size[1])}px;object-fit:cover"></div>`);
    }
  }
  const logoSrc = b.logo ? (b.logo.file || (b.logo.svg ? 'logo.svg' : b.logo.data || b.logo.src)) : null;
  // the logo where it was measured, whole (a home link drawn as an icon button would show it at icon size)
  const lb = logoSrc && b.logo.x != null && b.logo.y != null && b.logo.width && b.logo.height ? { x: b.logo.x, y: b.logo.y, w: b.logo.width, h: b.logo.height } : null;
  // a logo file the browser cannot fetch (hotlink or bot protection) shows the brand name in its place, not a broken icon
  if (lb) {
    const ink = col(b.logo.colors?.find(c => !b.colors?.background || c !== b.colors.background) || b.colors?.textPrimary) || 'currentColor';
    layers.media.push(`<img src="${esc(logoSrc)}" alt="logo" onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex'" style="${box(lb)}object-fit:contain;${b.logo.filter ? `filter:${esc(b.logo.filter)};` : ''}">`
      + `<div class="t" style="${box(lb)}display:none;align-items:center;white-space:nowrap;overflow:hidden;font:700 ${Math.max(12, Math.round(lb.h * 0.6))}px '${esc(b.typography?.fontFamilies?.heading || 'system-ui')}',system-ui,sans-serif;color:${ink}">${esc(b.brandName)}</div>`);
  }
  const onLogo = it => lb && /^(logo|icon-button|image|icon)$/.test(it.kind) && it.x + it.width / 2 >= lb.x - 4 && it.x + it.width / 2 <= lb.x + lb.w + 4 && it.y + it.height / 2 >= lb.y - 4 && it.y + it.height / 2 <= lb.y + lb.h + 4;
  for (const r of L.header || []) {
    if (r.background || r.border) layers.band.push(`<div style="left:0;top:${r.y}px;width:${W}px;height:${r.height}px;${r.background ? `background:${col(r.background)};` : ''}${border(r.border)}"></div>`);
    for (const g of r.groups) for (const it of g.items) {
      const y = it.y != null ? it.y : r.y + (r.height - it.height) / 2;
      const n = { ...it, x: it.box ? it.box.x : it.x, y, w: it.box ? it.box.w : it.width, h: it.height };
      if (onLogo({ ...it, y })) continue;
      if (it.kind === 'logo') { if (logoSrc) layers.media.push(`<img src="${esc(logoSrc)}" alt="logo" style="${box({ x: it.x, y, w: it.width, h: it.height })}">`); continue; }
      const st = it.style ? { family: it.style.family, size: it.style.size, weight: it.style.weight, color: it.style.color, transform: it.style.transform } : null;
      if (it.kind === 'button' || it.kind === 'icon-button' || it.kind === 'input') layers.top.push(leafHtml({ ...n, kind: it.kind, text: it.text, bg: it.background, border: it.border, radius: it.radius, style: st, svg: it.svg, src: it.src }, A));
      else if (it.kind === 'icon' || it.kind === 'image') layers.media.push(leafHtml({ ...n, kind: 'icon' }, A));
      else layers.top.push(`<div class="t" style="left:${Math.round(it.x)}px;top:${Math.round(y)}px;${fontCss(st)};white-space:nowrap">${esc(it.text || '')}${it.kind === 'dropdown' ? ' ▾' : ''}</div>`);
    }
  }
  for (const s of L.sections) {
    if (!s.wire?.tree) { layers.top.push(...sketch(s, L, b)); continue; }
    for (const n of flatten(s.wire?.tree, [])) {
      if (n.t === 'card') paint(n, `<div style="${box(n)}${paintOf(n.gradient, n.bg)}${border(n.border)}${n.radius ? `border-radius:${n.radius};` : ''}${n.shadow ? `box-shadow:${esc(n.shadow)};` : ''}${fx(n)}"></div>`, 0);
      else if (n.kind === 'shape') paint(n, leafHtml(n, A), 0);
      else if (/^(image|icon|video|canvas|iframe)$/.test(n.kind)) paint(n, leafHtml(n, A), 1);
      else if (n.accents?.length) {
        // the heading in reading order with each phrase set apart styled in place; when the words cannot be lined
        // up, the heading's own words, then each phrase where it was drawn
        const inline = inlineAccents(n);
        if (inline) { layers.top.push(inline); continue; }
        layers.top.push(leafHtml({ ...n, text: n.ownText ?? n.text }, A));
        for (const a of n.accents) if (a.x != null) layers.top.push(`<div class="t" style="left:${Math.round(a.x) - 2}px;top:${Math.round(a.y)}px;width:${Math.round(a.w) + 6}px;${fontCss(a.style)}">${esc(a.text)}</div>`);
      } else layers.top.push(leafHtml(n, A));
    }
  }
  const ordered = mid.map((m, j) => ({ ...m, j })).sort((a, b) => a.k - b.k || a.rank - b.rank || a.j - b.j).map(m => m.html);
  const parts = [...layers.band, ...layers.back, ...ordered, ...layers.box, ...layers.media, ...layers.top];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=${W}">
<title>${esc(b.brandName)} preview</title>
<style>
${faces}
html,body{margin:0;background:${col(b.colors.background)}}
.page{position:relative;width:${W}px;height:${H}px;margin:0 auto;overflow:hidden}
.page>*{position:absolute;box-sizing:border-box}
.t{margin:0;white-space:normal;overflow-wrap:break-word}
.ctl{display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden}
.ph{background:repeating-linear-gradient(45deg,rgba(127,127,127,.12) 0 10px,rgba(127,127,127,.2) 10px 20px);display:flex;align-items:center;justify-content:center;overflow:hidden}
.ph span{font:12px system-ui,sans-serif;color:rgba(127,127,127,.9)}
.pic{background:repeating-linear-gradient(45deg,rgba(127,127,127,.12) 0 10px,rgba(127,127,127,.2) 10px 20px)}
</style></head>
<body><div class="page">
${parts.join('\n')}
</div></body></html>
`;
}
