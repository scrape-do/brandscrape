import { cssWhole, radiusStr, linksHome, usableSrc, filtered } from './util.js';

// Wireframes from the probe's visible blocks (v6): the header rows, the logo as drawn, and each section as a
// tree of stacks, columns, repeats and cards, in pixels. Enough for a builder to place every element.

const snap = (v, u = 4) => Math.round(v / u) * u;
const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const bbox = items => {
  const x = Math.min(...items.map(i => i.x)), y = Math.min(...items.map(i => i.y));
  return { x, y, w: Math.max(...items.map(i => i.x + i.w)) - x, h: Math.max(...items.map(i => i.y + i.h)) - y };
};
const inside = (a, c, tol = 2) => a.x >= c.x - tol && a.y >= c.y - tol && a.x + a.w <= c.x + c.w + tol && a.y + a.h <= c.y + c.h + tol;
const area = b => b.w * b.h;

/** Style table row → named fields. */
export function styleOf(B, i) {
  const s = i == null ? null : B.styles[i];
  if (!s) return null;
  return { family: s[0], size: s[1], weight: s[2], color: s[3], lineHeight: s[4], letterSpacing: s[5], transform: s[6], align: s[7], italic: s[8] === 'italic', decoration: s[9] };
}

const hex = c => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || ''); return m ? '#' + [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('') : c; };
/** An outline drawn as a box-shadow ring ("rgb(35, 30, 21) 0px 0px 0px 1px") is a border. */
const ring = sh => { const m = /^(rgba?\([^)]*\)|#[0-9a-f]+) 0px 0px 0px ([\d.]+px)$/i.exec((sh || '').trim()); return m ? `${m[2]} ${hex(m[1])}` : null; };

function ctlKind(c) {
  if (c.it) return 'input';
  if (!c.bd && ring(c.sh)) c.bd = ring(c.sh);
  const underline = c.bd && /^b /.test(c.bd);
  if ((c.bg || (c.bd && !underline)) && c.b[3] >= 24 && c.b[3] <= 96) return 'button';
  if (!c.t && c.ic) return 'icon-button';
  return 'link';
}

/**
 * A control whose fill the rendered button list says comes from a ::before/::after layer (an underline that grows on
 * hover, painted full size but scaled to nothing): the fill does not show. Matched by label and position.
 */
export function pseudoFill(P, c) {
  if (!c.bg) return false;
  const list = [...(P.rendered?.buttons || []), ...(P.light?.buttons || [])];
  const t = String(c.t || '').trim();
  return list.some(b => b.bgVia && b.bgVia.startsWith('::') && String(b.text || '').trim() === t && Math.abs((b.x ?? -99) - c.b[0]) <= 4 && Math.abs((b.y ?? -99) - c.b[1]) <= 4);
}

/**
 * Leaves (text, controls, pictures) and surfaces (painted boxes) from the probe's block dump.
 * Text inside a leaf control belongs to the control; a picture inside one is its icon.
 */
export function leavesOf(P) {
  const B = P.blocks;
  if (!B) return { leaves: [], surfaces: [] };
  const vw = P.vw;
  const box = b => ({ x: b[0], y: b[1], w: b[2], h: b[3] });
  // a fill the same colour as the label is not what shows (an underline or hover layer recorded as the fill): the
  // label would be invisible on it
  const sameInk = c => { const t = styleOf(B, c.s)?.color; return !!(c.bg && t && String(c.bg).split(':')[0].toLowerCase() === String(t).split(':')[0].toLowerCase()); };
  const ctls = B.ctl.map(c => (sameInk(c) || pseudoFill(P, c) ? { ...c, bg: null } : c)).map(c => ({ kind: ctlKind(c), ...box(c.b), text: c.t, style: c.u ? { ...styleOf(B, c.s), decoration: c.u } : styleOf(B, c.s), bg: c.bg || null, border: c.bd || null, radius: c.r ? radiusStr(c.r) : null, shadow: cssWhole(c.sh), pad: c.p || null, icon: c.ic || null, iconSvg: c.isvg || null, iconSrc: c.isrc || null, popup: !!c.pop, href: c.h || null, input: c.it || null, placeholder: c.ph || null, i: c.i ?? null, ...(c.z ? { z: c.z } : {}) }));
  // a link around a whole card is a wrapper, not a leaf: its text and pictures stand for it
  // (a link around a big picture with no text is that picture, not an icon button: the picture stays a leaf)
  // "Skip to content" links show only on keyboard focus: they are not part of the page as it looks
  const skip = c => /^skip to\b/i.test(String(c.text || '').trim());
  const leafCtl = ctls.filter(c => !skip(c)).filter(c => c.kind === 'input' || (c.kind === 'icon-button' && c.h <= 120 && c.w <= 240) || (c.h <= 96 && c.w <= 520));
  const holder = b => leafCtl.find(c => inside(b, c, 3));
  // the text box inside each control (its padding is not spacing between items); none = an icon-only control
  const texts = B.text.filter(t => t.a).map(t => ({ ...box(t.b), t: t.t }));
  for (const c of leafCtl) {
    const tx = texts.filter(t => inside(t, c, 3));
    // the label is what shows, not the accessible name (which may carry screen-reader suffixes)
    if (tx.length) { c.tx = bbox(tx); c.text = tx.map(t => t.t).join(' '); }
    else if (c.kind === 'link') { c.kind = 'icon-button'; c.label = c.text; c.text = ''; } // its label is for screen readers only
  }
  const leaves = [...leafCtl];
  // gradient text: a gradient box the size of a text run whose own colour is empty or transparent paints the glyphs
  // (background-clip: text), not a box behind them
  const clear = c => !c || /:0(\.0+)?$/.test(String(c)) || /^transparent$/i.test(String(c));
  const clipped = new Map();
  for (const sf of B.surf || []) {
    if (!sf.g || sf.bg) continue;
    const t = B.text.find(x => clear(styleOf(B, x.s)?.color) && Math.abs(x.b[0] - sf.b[0]) <= 3 && Math.abs(x.b[1] - sf.b[1]) <= 3 && Math.abs(x.b[2] - sf.b[2]) <= 4 && Math.abs(x.b[3] - sf.b[3]) <= 4);
    if (t) clipped.set(t, sf);
  }
  for (const t of B.text) {
    const b = box(t.b);
    if (t.a && (holder(b) || ctls.some(c => skip(c) && inside(b, c, 3)))) continue;
    let st = t.u ? { ...styleOf(B, t.s), decoration: t.u } : styleOf(B, t.s);
    if (clipped.has(t)) st = { ...st, gradient: cssWhole(clipped.get(t).g) };
    const size = parseFloat(st?.size) || 16;
    const kind = /^h[1-6]$/.test(t.tag) ? t.tag : size >= 28 ? 'title' : t.tag === 'li' ? 'li' : 'text';
    // the browser's own text has the right spaces where the runs were glued ("Intakeand" vs "Intake and")
    const text = t.full && t.full.replace(/\s/g, '') === t.t.replace(/\s/g, '') ? t.full : t.t;
    leaves.push({ kind, ...b, text, style: st, tag: t.tag, i: t.i ?? null, ...(t.z ? { z: t.z } : {}), ...(t.nl?.length && text === t.t ? { nl: t.nl } : {}), ...(t.full && text !== t.full ? { full: t.full } : {}), ...(t.alt ? { accents: [{ text: t.alt.t, style: styleOf(B, t.alt.s) }] } : {}) });
  }
  // a phrase styled apart inside a heading (an inline-block span) is an accent of that heading
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i];
    if (!/^(text|title|h[1-6])$/.test(l.kind) || !l.text) continue;
    const ov = p => { const w = Math.min(l.x + l.w, p.x + p.w) - Math.max(l.x, p.x), h = Math.min(l.y + l.h, p.y + p.h) - Math.max(l.y, p.y); return w > 0 && h > 0 ? (w * h) / area(l) : 0; };
    const same = p => Math.abs((parseFloat(p.style?.size) || 0) - (parseFloat(l.style?.size) || 0)) <= (parseFloat(p.style?.size) || 0) * 0.15;
    const host = leaves.find(p => p !== l && /^(text|title|h[1-6])$/.test(p.kind) && p.text && area(p) > area(l) && (inside(l, p, 3) || (ov(p) >= 0.3 && same(p))));
    if (host) {
      host.ownText = host.ownText ?? host.text;
      (host.accents = host.accents || []).push({ text: l.text, style: l.style, x: l.x, y: l.y, w: l.w, h: l.h });
      // the probe's full text keeps the reading order ("Where teams and agents Ship together")
      host.text = host.full && host.full.includes(l.text) ? host.full : `${host.text} ${l.text}`;
      leaves.splice(i, 1);
    }
  }
  // a plain link inside a paragraph is part of its text
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i];
    if (l.kind !== 'link' || l.bg) continue;
    // the paragraph's own text may leave the link's words out; its full text, read in order, has them in place
    const sq = t => String(t || '').replace(/\s+/g, '');
    const inFull = p => p.full && p.full.includes(l.text) && sq(p.full.replace(l.text, '')) === sq(p.text);
    const para = leaves.find(p => /^(text|li|h[1-6]|title)$/.test(p.kind) && p !== l && inside(l, p, 2) && p.text && l.text && (p.text.includes(l.text) || inFull(p)));
    if (para) {
      if (!para.text.includes(l.text)) { para.text = para.full; delete para.full; }
      (para.links = para.links || []).push({ text: l.text, style: l.style });
      if (para.accents) { para.accents = para.accents.filter(a => a.text !== l.text); if (!para.accents.length) delete para.accents; }
      leaves.splice(i, 1);
    }
  }
  for (const m of B.media) {
    let b = box(m.b);
    if (m.a && holder(b)) continue;
    // contain / scale-down: the picture drawn inside the box, centred, not the box
    if (m.nat && m.nat[0] > 0 && m.nat[1] > 0 && /contain|scale-down/.test(m.fit || '')) {
      let k = Math.min(b.w / m.nat[0], b.h / m.nat[1]); if (m.fit === 'scale-down') k = Math.min(1, k);
      const dw = Math.round(m.nat[0] * k), dh = Math.round(m.nat[1] * k);
      // object-position: "0% 50%", "left center", "12px 0px"
      const [px, py] = (m.op || '50% 50%').split(' ').map((v, i) => /%$/.test(v) ? parseFloat(v) / 100 : /px$/.test(v) ? { px: parseFloat(v) } : v === 'left' || v === 'top' ? 0 : v === 'right' || v === 'bottom' ? 1 : 0.5);
      const off = (p, free) => (typeof p === 'object' ? p.px : free * p);
      if (dw < b.w - 4 || dh < b.h - 4) b = { x: b.x + Math.round(off(px, b.w - dw)), y: b.y + Math.round(off(py ?? 0.5, b.h - dh)), w: dw, h: dh };
    }
    const kind = b.w <= 64 && b.h <= 64 ? 'icon' : m.tag === 'video' ? 'video' : m.tag === 'canvas' || m.tag === 'iframe' ? m.tag : 'image';
    leaves.push({ kind, ...b, tag: m.tag, i: m.i ?? null, ...(m.z ? { z: m.z } : {}), ...(m.filter ? { filter: m.filter } : {}), ...(m.alpha != null ? { alpha: m.alpha } : {}), ...(m.blend ? { blend: m.blend } : {}), ...(m.tag === 'mask' && m.paint ? { paint: m.paint } : {}), src: m.src || m.poster || null, poster: m.poster || null, alt: m.alt || '', fit: m.fit || (m.tag === 'bg' ? m.size : null), radius: m.r || null, svg: m.svg || null, fills: m.fills || null });
  }
  // an icon-only control shows a picture: keep its source
  for (const c of leafCtl) if (c.kind === 'icon-button') { const m = B.media.find(x => x.a && inside(box(x.b), c, 3)); if (m) { c.src = m.src || null; c.svg = m.svg || null; } }
  // full-width boxes stay: inside a section they are panels (a light block on a dark band); sectionWires drops
  // the ones that are the section's own band
  const textFills = new Set(clipped.values());
  // (a box drawn at a few percent opacity, a grain or a sheen, is no panel)
  const raw = B.surf.filter(s => !textFills.has(s) && !(s.alpha != null && s.alpha < 0.3)).map(s => ({ ...box(s.b), tag: s.tag, i: s.i ?? null, ...(s.z ? { z: s.z } : {}), ...(s.alpha != null ? { alpha: s.alpha } : {}), ...(s.blend ? { blend: s.blend } : {}), bg: s.bg || null, border: s.bd || null, shadow: cssWhole(s.sh), gradient: cssWhole(s.g), radius: s.r ? radiusStr(s.r) : null, pad: s.p || null, pos: s.pos || null, image: !!s.bgi, full: s.b[2] >= vw * 0.9 }))
    .filter(s => s.w >= 24 && s.h >= 16);
  // one card is often painted by two nested boxes (the fill on one, the shadow on the other): merge them
  const surfaces = [];
  for (const s of raw) {
    const twin = surfaces.find(o => Math.abs(o.x - s.x) <= 2 && Math.abs(o.y - s.y) <= 2 && Math.abs(o.w - s.w) <= 3 && Math.abs(o.h - s.h) <= 3);
    if (twin) for (const k of ['bg', 'border', 'shadow', 'gradient', 'radius', 'image']) { if (!twin[k] && s[k]) twin[k] = s[k]; }
    else surfaces.push(s);
  }
  return { leaves, surfaces };
}

// ---------- the tree ----------

/** Recursive XY cut: rows first (a horizontal gap no box spans), then columns, else the boxes overlap (layers). */
function cut(items) {
  if (items.length === 1) return items[0];
  const split = (axis) => {
    const p = axis === 'y' ? 'y' : 'x', s = axis === 'y' ? 'h' : 'w';
    const sorted = items.slice().sort((a, b) => a[p] - b[p]);
    const groups = []; let cur = [sorted[0]], end = sorted[0][p] + sorted[0][s];
    // line boxes of neighbouring text overlap a little (tall glyph boxes): up to a quarter of a line is a gap
    for (const it of sorted.slice(1)) { const tol = axis === 'y' && it.text ? Math.min(24, Math.max(2, it[s] * 0.3)) : 2; if (it[p] >= end - tol) { groups.push(cur); cur = [it]; } else cur.push(it); end = Math.max(end, it[p] + it[s]); }
    groups.push(cur);
    return groups;
  };
  // both cuts possible (a grid of cards without painted boxes): take the one with the wider gutter, so the
  // cards stay whole instead of being sliced into a row of icons, a row of titles...
  const rows = split('y'), cols = split('x');
  const widest = (gs, p, s) => Math.max(0, ...gs.slice(1).map((g, i) => Math.min(...g.map(it => it[p])) - Math.max(...gs[i].map(it => it[p] + it[s]))));
  const byRows = rows.length > 1 && !(cols.length > 1 && cols.length <= 8 && widest(cols, 'x', 'w') > widest(rows, 'y', 'h') * 1.5);
  if (byRows) return compress({ t: 'stack', ...bbox(items), children: rows.map(cut) });
  if (cols.length > 1) return compress({ t: 'cols', ...bbox(items), children: cols.map(cut) });
  // overlapping: painted boxes paint first, then pictures, then text and controls; a picture behind text is a backdrop
  // with document order from the probe, later elements paint on top (a scrim over a photo); without it, a guess
  const rank = n => (n.t === 'card' || n.kind === 'shape' ? 0 : /image|video|canvas|iframe/.test(n.kind || '') ? 1 : 2);
  const ordered = items.every(n => n.i != null && n.i >= 0);
  const sorted = items.slice().sort((a, b) => (ordered ? (a.z || 0) - (b.z || 0) || a.i - b.i : rank(a) - rank(b) || area(b) - area(a)));
  const back = sorted[0];
  if (back.t === 'leaf' && /image|video|canvas/.test(back.kind) && sorted.slice(1).every(i => inside(i, back, 8))) return { t: 'layer', ...bbox(items), back, front: cut(sorted.slice(1)) };
  return { t: 'layer', ...bbox(items), children: sorted };
}

/** A shape signature: siblings with the same one are repeats of one template. */
export function sig(n) {
  if (!n) return '';
  if (n.t === 'leaf') return n.kind === 'h1' || n.kind === 'h2' || n.kind === 'h3' || n.kind === 'h4' || n.kind === 'h5' || n.kind === 'h6' || n.kind === 'title' ? 'H' : n.kind === 'li' ? 'text' : n.kind;
  if (n.t === 'card') return 'card(' + sig(n.child) + ')';
  if (n.t === 'repeat') return 'R(' + sig(n.items[0]) + ')';
  if (n.t === 'layer') return 'L(' + (n.back ? sig(n.back) + '>' + sig(n.front) : n.children.map(sig).join(',')) + ')';
  return n.t[0] + '[' + n.children.map(sig).join(',') + ']';
}

/** Cards of one size and paint repeat one template even when their contents differ a little. */
const rkey = n => (n.t === 'card' ? `card:${Math.round(n.w / 12)}:${Math.round(n.h / 12)}:${n.bg}:${n.radius}:${n.border}`
  : n.t === 'leaf' && /button|badge/.test(n.kind) ? `${n.kind}:${n.bg || n.badge?.bg}:${n.border || n.badge?.border}` : sig(n));

/** Runs of 2+ siblings with one signature (and similar widths across a row) become a repeat. */
function compress(node) {
  const across = node.t === 'cols';
  const out = [];
  for (let i = 0; i < node.children.length;) {
    const a = node.children[i], s = rkey(a);
    let j = i + 1;
    while (j < node.children.length && rkey(node.children[j]) === s && (!across || Math.abs(node.children[j].w - a.w) <= Math.max(a.w, node.children[j].w) * 0.18)) j++;
    if (j - i >= 2 && s !== 'text' || j - i >= 3) {
      const items = node.children.slice(i, j);
      const gaps = items.slice(1).map((it, k) => across ? it.x - (items[k].x + items[k].w) : it.y - (items[k].y + items[k].h));
      out.push({ t: 'repeat', dir: across ? 'across' : 'down', ...bbox(items), gap: Math.max(0, Math.round(median(gaps))), items });
    } else out.push(...node.children.slice(i, j));
    i = j;
  }
  if (out.length === 1) return out[0];
  // a column of identical rows of repeats is one grid
  if (!across && out.length >= 2) {
    const grids = [];
    for (const c of out) {
      const prev = grids[grids.length - 1];
      if (c.t === 'repeat' && c.dir === 'across' && prev && prev.t === 'repeat' && prev.dir === 'across' && rkey(prev.items[0]) === rkey(c.items[0]) && Math.abs(prev.items[0].w - c.items[0].w) <= c.items[0].w * 0.18) {
        prev.rows = (prev.rows || 1) + 1; prev.rowGap = c.y - (prev.y + prev.h); prev.items.push(...c.items); Object.assign(prev, bbox([prev, c]));
      } else grids.push(c);
    }
    if (grids.length === 1) return grids[0];
    return { ...node, children: grids };
  }
  return { ...node, children: out };
}

/** Put leaves into their smallest containing card, then cut each level. */
function treeOf(leaves, surfaces) {
  const cards = surfaces.map(s => ({ t: 'card', ...s, kids: [] })).sort((a, b) => area(a) - area(b));
  const nodes = leaves.map(l => ({ t: 'leaf', ...l }));
  const roots = [];
  for (const n of [...nodes, ...cards.slice().reverse()]) {
    const parent = cards.find(c => c !== n && area(c) > area(n) && inside(n, c, 2) && (n.t !== 'card' || area(c) > area(n) * 1.02));
    (parent ? parent.kids : roots).push(n);
  }
  const close = c => {
    const kids = c.kids.map(k => (k.t === 'card' ? close(k) : k)).filter(Boolean);
    delete c.kids;
    if (!kids.length) return c.w * c.h >= 2500 && (c.bg || c.gradient || c.image) ? { t: 'leaf', kind: 'shape', x: c.x, y: c.y, w: c.w, h: c.h, bg: c.bg, gradient: c.gradient, radius: c.radius, border: c.border } : null;
    // a painted box around one line of text is a badge
    if (kids.length === 1 && kids[0].t === 'leaf' && /text|li|link/.test(kids[0].kind) && c.h <= 48) return { ...kids[0], kind: 'badge', badge: { bg: c.bg, border: c.border, radius: c.radius, pad: c.pad }, x: c.x, y: c.y, w: c.w, h: c.h };
    const child = cut(kids);
    const pad = { top: child.y - c.y, right: c.x + c.w - (child.x + child.w), bottom: c.y + c.h - (child.y + child.h), left: child.x - c.x };
    return { ...c, child, inner: pad };
  };
  const top = roots.map(r => (r.t === 'card' ? close(r) : r)).filter(Boolean);
  return top.length ? cut(top) : null;
}

/** Which header strip, section or footer a block belongs to: the first one containing its centre line. */
export function sectionWires(P, sections, headerBottom) {
  const { leaves, surfaces } = leavesOf(P);
  const vw = P.vw;
  // nested sections (a wrapper listed before its parts): a block belongs to the innermost one only
  const owner = new Map();
  for (const l of leaves) {
    const cy = l.y + l.h / 2;
    let best = -1;
    sections.forEach((s, i) => { if (cy >= Math.max(s.y, headerBottom) && cy < s.y + s.height && (best < 0 || s.height <= sections[best].height)) best = i; });
    owner.set(l, best);
  }
  return sections.map((s, si) => {
    const top = Math.max(s.y, headerBottom), bot = s.y + s.height;
    if (bot <= top + 8) return null;
    const mine = l => owner.get(l) === si;
    const full = l => l.kind === 'image' && l.w >= vw * 0.9 && l.h >= s.height * 0.6;
    const ls = leaves.filter(mine).filter(l => !full(l));
    // the backdrop is the full-width picture painted last that has a real source (a lazy-load placeholder under it,
    // a cut "data:" URI, does not stand for the photo)
    const backs = leaves.filter(mine).filter(full);
    const backdrop = backs.filter(l => usableSrc(l.src)).sort((a, b) => (b.i ?? 0) - (a.i ?? 0))[0] || backs[0] || null;
    // a full-width box covering most of the section is its band, not a panel inside it
    const ss = surfaces.filter(sf => sf.y >= top - 2 && sf.y + sf.h <= bot + 2 && !(sf.full && sf.h >= (bot - top) * 0.85));
    if (!ls.length) return backdrop ? { backdrop: assetOf(backdrop), tree: null } : null;
    // content box: what sits inside the viewport (a marquee runs past the edges)
    const onScreen = ls.filter(l => l.x >= -2 && l.x + l.w <= vw + 2);
    const over = ls.length - onScreen.length;
    const cb = onScreen.length ? bbox(onScreen) : bbox(ls);
    return {
      content: { left: Math.round(cb.x), right: Math.round(cb.x + cb.w), width: Math.round(cb.w) },
      overflow: over >= 2 ? 'marquee' : null,
      backdrop: backdrop ? assetOf(backdrop) : null,
      tree: treeOf(ls, ss),
    };
  });
}

export const assetOf = l => ({ kind: l.kind, src: l.src, size: [l.w, l.h], x: l.x, y: l.y, fit: l.fit || null, radius: l.radius || null, alt: l.alt || '' });

// ---------- header rows ----------

const CTL = /^(link|button|icon-button|input)$/;
const letters = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** The name part of a host: "investor.vanguard.com" -> "vanguard", "www.ox.ac.uk" -> "ox". */
export const siteLabel = host => {
  const p = String(host).toLowerCase().replace(/^www\d?\./, '').split('.');
  const i = p.length >= 3 && /^(co|com|ac|gov|org|net|edu)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? p.length - 3 : p.length - 2;
  return letters(p[Math.max(0, i)]);
};

/**
 * Where the logo shows near the top, as row items: home-link groups, pictures inside a link home (a masthead under
 * an ad slot included), and pictures labelled with the site's name ("Vanguard", "Acme logo").
 */
export function logoMarks(P) {
  const B = P.blocks, vw = P.vw, vh = P.vh || 900;
  if (!B) return [];
  const box = b => ({ kind: 'logo', x: b[0], y: b[1], w: b[2], h: b[3] });
  let root = '';
  try { root = siteLabel(new URL(P.url).hostname); } catch { /* no URL */ }
  // a group of text alone is a wordmark only when it names the site ("Personal" / "Business" toggles link home too)
  const named = g => g.parts.some(p => p.tag !== 'text') || (root && letters(g.parts.map(p => p.text).join('')).includes(root));
  const out = (P.logoGroups || []).filter(g => g.y >= -4 && g.y + g.h <= vh && g.h <= 160 && named(g)).map(g => ({ kind: 'logo', x: g.x, y: g.y, w: g.w, h: g.h, home: true }));
  const pic = m => m.b[2] >= 20 && m.b[3] >= 12;
  for (const c of B.ctl || []) {
    if (!linksHome(c.h, P.url) || c.b[1] < -4 || c.b[1] + c.b[3] > vh || c.b[3] > 170 || c.b[2] > 760) continue;
    const m = (B.media || []).filter(x => pic(x) && inside(box(x.b), box(c.b), 3)).sort((a, b) => b.b[2] * b.b[3] - a.b[2] * a.b[3])[0];
    if (m) out.push({ ...box(m.b), home: true });
  }
  for (const m of B.media || []) {
    if (!root || !pic(m) || m.b[1] < -4 || m.b[1] > 300 || m.b[3] > 160 || m.b[0] > vw * 0.6) continue;
    const label = letters(m.alt || (m.svg && (/^<svg[^>]*\saria-label="([^"]*)"/.exec(m.svg)?.[1] || /<title[^>]*>([^<]*)<\/title>/.exec(m.svg)?.[1])) || '').replace(/(logo|homepage|home)$/, '');
    const file = letters(String(m.src || '').split(/[?#]/)[0].split('/').pop());
    // a file named "logo" in the top-left corner is the site's own (partner logos sit lower, in strips)
    if (label === root || (/logo/.test(file) && (file.includes(root.slice(0, 4)) || (m.b[0] < vw * 0.3 && m.b[1] < 200)))) out.push(box(m.b));
  }
  // one per place
  return out.filter((o, i) => !out.slice(0, i).some(p => Math.abs(p.x - o.x) <= 4 && Math.abs(p.y - o.y) <= 4));
}

/**
 * The nav bar's box ({y, h}): the probe's header element when it is on screen; otherwise (no header/nav element,
 * or one that had slid above the page when measured) the first row near the top that holds the logo and two
 * controls, or three controls spread across the page, extended to the painted bar around it. A row lower than 420px
 * (a masthead under an ad slot) counts only when it holds the logo; a utility row directly above or below the logo
 * row joins it; with no such row, the row of a logo standing alone at the top is the header.
 */
export function navBandOf(P, lv) {
  const N = P.structure?.nav;
  if (N && (N.y ?? 0) + N.h > 8) return { y: N.y ?? 0, h: N.h, probe: true };
  if (!P.blocks) return null;
  const vw = P.vw, deep = Math.min(P.vh || 900, 900);
  const { leaves, surfaces } = lv || leavesOf(P);
  // the header sits above the first big headline (an ad slot or a promo strip can push it ~300px down)
  // (a promo strip with a big line above the nav is passed over when a row below it holds the home-link logo)
  const bigs = leaves.filter(l => /^(h1|title)$/.test(l.kind) || (parseFloat(l.style?.size) || 0) >= 32);
  const marks = logoMarks(P);
  const cand = leaves.filter(l => l.y >= -4 && l.y + l.h <= deep && l.h <= 100 && l.w <= vw * 0.7).concat(marks).sort((a, b) => a.y - b.y);
  if (!cand.length) return null;
  const rows = []; let cur = [cand[0]], end = cand[0].y + cand[0].h;
  for (const it of cand.slice(1)) { if (it.y >= end - 2) { rows.push(cur); cur = [it]; } else cur.push(it); end = Math.max(end, it.y + it.h); }
  rows.push(cur);
  const limit = Math.min(Infinity, ...bigs.map(l => l.y));
  const hasLogo = r => r.some(l => l.kind === 'logo');
  const bandOf = (r, prevEnd) => {
    const bb = bbox(r);
    // the painted bar holding the row (full width, or a floating panel), else the row with even margins
    const bar = surfaces.filter(s => s.y >= -4 && s.h <= 200 && s.w >= vw * 0.5 && inside(bb, s, 2)).sort((a, b) => area(a) - area(b))[0];
    if (bar) return { y: Math.max(0, bar.y), h: bar.y + bar.h - Math.max(0, bar.y) };
    const m = Math.max(0, Math.min(16, bb.y - prevEnd));
    return { y: Math.round(bb.y - m), h: Math.round(bb.h + 2 * m) };
  };
  const endOf = k => (k > 0 ? Math.max(...rows[k - 1].map(l => l.y + l.h)) : 0);
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k], bb = bbox(r);
    const ctl = r.filter(l => CTL.test(l.kind)).length;
    const logo = hasLogo(r);
    if (bb.y + bb.h > 420 && !(logo && bb.y < limit)) continue;
    if ((logo && ctl >= 2 && bb.w >= vw * 0.35) || (bb.y + bb.h <= limit && ctl >= 3 && bb.w >= vw * 0.35)) {
      // the logo row right below (or above) a utility row belongs to the same header
      let rs = r, from = k;
      if (!logo) {
        const near = j => rows[j] && hasLogo(rows[j]) && !rows[j].some(l => bigs.includes(l)) && Math.abs((j > k ? bbox(rows[j]).y - (bb.y + bb.h) : bb.y - (bbox(rows[j]).y + bbox(rows[j]).h))) <= 40;
        if (near(k + 1)) rs = [...r, ...rows[k + 1]];
        else if (near(k - 1)) { rs = [...rows[k - 1], ...r]; from = k - 1; }
      }
      return bandOf(rs, endOf(from));
    }
  }
  // no bar of links: a logo standing alone at the top of the page (above any big headline) is the header
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k], bb = bbox(r);
    if (bb.y > 300 || bb.y + bb.h > limit) break;
    if (hasLogo(r) && !r.some(l => bigs.includes(l))) return bandOf(r, endOf(k));
  }
  return null;
}

/**
 * The bars above the content: an announcement or utility row, then the nav. Each row lists its groups of
 * items left to right, with their x positions; items are typed (logo, link, dropdown, button, icon, input, text).
 */
export function headerOf(P, logoGroup) {
  const lv = leavesOf(P);
  const { leaves } = lv;
  const N = navBandOf(P, lv);
  const vw = P.vw;
  const navBottom = N ? N.y + N.h : 0;
  if (!navBottom) return null;
  const all = (P.blocks.surf || []).map(s => ({ x: s.b[0], y: s.b[1], w: s.b[2], h: s.b[3], bg: s.bg || null, border: s.bd || null, pos: s.pos || null }));
  const bands = all.filter(s => s.w >= vw * 0.9 && s.y < navBottom && s.h <= 160 && s.y + s.h <= navBottom + 4).sort((a, b) => a.y - b.y);
  let items = leaves.filter(l => l.y + l.h / 2 < navBottom && l.y + l.h > 0 && l.h < 120);
  if (logoGroup && logoGroup.y + logoGroup.h / 2 < navBottom) items = items.filter(l => !inside(l, logoGroup, 4) && !inside(logoGroup, l, 12)).concat([{ kind: 'logo', x: logoGroup.x, y: logoGroup.y, w: logoGroup.w, h: logoGroup.h }]);
  // spacing is read between what shows: a plain link's text, not its padded box
  items = items.map(l => (l.tx && l.kind === 'link' ? { ...l, box: { x: l.x, w: l.w }, x: l.tx.x, w: l.tx.w, y: l.tx.y, h: l.tx.h } : l));
  if (!items.length) return null;
  // rows: by vertical overlap, cut along the band edges when bands exist
  const edges = bands.map(b => b.y + b.h).filter(e => e < navBottom - 8);
  const rowOf = l => edges.filter(e => l.y + l.h / 2 > e).length;
  const banded = [];
  for (const l of items) (banded[rowOf(l)] = banded[rowOf(l)] || []).push(l);
  // inside a band (or with no bands at all), items that do not overlap vertically are separate rows
  const rows = banded.filter(Boolean).flatMap(r => {
    const s = r.slice().sort((a, b) => a.y - b.y), out = [];
    let cur = [s[0]], end = s[0].y + s[0].h;
    for (const it of s.slice(1)) { if (it.y >= end - 2) { out.push(cur); cur = [it]; } else cur.push(it); end = Math.max(end, it.y + it.h); }
    out.push(cur);
    return out;
  });
  const boxes = rows.map(bbox);
  const bandOf = bb => bands.find(b => b.y <= bb.y + bb.h / 2 && b.y + b.h >= bb.y + bb.h / 2);
  return rows.map((r, ri, all) => {
    const bb = boxes[ri];
    const band = bandOf(bb);
    // rows sharing one painted band split it at the midpoint between them
    const sharing = band ? boxes.map((x, k) => k).filter(k => bandOf(boxes[k]) === band) : [];
    // the main bar without a painted band of its own is as tall as the nav element
    const main = ri === all.length - 1 && !band && N && N.y != null && N.y <= bb.y + 4;
    let y0 = band ? band.y : main ? N.y : bb.y, h0 = band ? band.h : main ? N.h : bb.h;
    if (sharing.length > 1) {
      const k = sharing.indexOf(ri), prev = boxes[sharing[k - 1]], next = boxes[sharing[k + 1]];
      const top = prev ? Math.round((prev.y + prev.h + bb.y) / 2) : band.y, bottom = next ? Math.round((bb.y + bb.h + next.y) / 2) : band.y + band.h;
      y0 = top; h0 = bottom - top;
    }
    const sorted = r.slice().sort((a, b) => a.x - b.x);
    const gaps = sorted.slice(1).map((it, i) => it.x - (sorted[i].x + sorted[i].w));
    const bigGap = Math.max(48, (median(gaps) || 0) * 2.5);
    const groups = []; let g = [sorted[0]];
    sorted.slice(1).forEach((it, i) => { if (gaps[i] > bigGap) { groups.push(g); g = [it]; } else g.push(it); });
    groups.push(g);
    return {
      y: Math.round(y0), height: Math.round(h0), background: band?.bg || null, border: band?.border || null, sticky: band ? /sticky|fixed/.test(band.pos || '') : null,
      groups: groups.map(gr => {
        const b = bbox(gr), c = b.x + b.w / 2;
        const gg = gr.slice(1).map((it, i) => it.x - (gr[i].x + gr[i].w));
        return { align: b.x < vw * 0.2 ? 'left' : b.x + b.w > vw * 0.8 ? 'right' : Math.abs(c - vw / 2) < vw * 0.08 ? 'center' : 'middle', x: Math.round(b.x), width: Math.round(b.w), gap: gg.length ? Math.round(median(gg)) : null, items: gr.map(it => headerItem(it, y0, h0)) };
      }),
    };
  });
}

function headerItem(it, y0, h0) {
  const o = { kind: it.kind === 'link' && it.popup ? 'dropdown' : it.kind, x: Math.round(it.x), y: Math.round(it.y), width: Math.round(it.w), height: Math.round(it.h) };
  if (it.text) o.text = it.text.slice(0, 40);
  if (it.style) o.style = { size: it.style.size, weight: it.style.weight, color: it.style.color, family: it.style.family, transform: it.style.transform !== 'none' ? it.style.transform : null };
  if (it.bg) o.background = it.bg;
  if (it.border) o.border = it.border;
  if (it.radius) o.radius = it.radius;
  if (it.pad) o.padding = it.pad;
  if (it.icon) o.icon = { side: it.icon[0] > it.w / 2 ? 'after' : 'before', size: [it.icon[1], it.icon[2]] };
  if (it.kind === 'icon' || it.kind === 'image' || it.kind === 'icon-button') { o.src = it.src || null; o.svg = it.svg || null; }
  if (it.iconSvg) o.iconSvg = it.iconSvg;
  if (it.iconSrc) o.iconSrc = it.iconSrc;
  if (it.label) o.label = it.label.slice(0, 40);
  if (it.input) o.placeholder = it.placeholder || '';
  return o;
}

// ---------- the logo as drawn ----------

/** The home-link group that holds the chosen logo (or the largest one in the header). */
export function logoGroupOf(P, chosen, navBottom) {
  const gs = (P.logoGroups || []).filter(g => g.parts.some(p => p.tag !== 'text') || g.parts.some(p => p.tag === 'text' && parseFloat(p.fs) >= 14));
  if (chosen?.group) return chosen.group;
  if (!gs.length) return null;
  const hit = chosen && chosen.x != null ? gs.find(g => chosen.x >= g.x - 2 && chosen.x <= g.x + g.w + 2 && (chosen.y == null || (chosen.y >= g.y - 4 && chosen.y <= g.y + g.h + 4))) : null;
  // a logo found on the page outside every home-link group: no group draws it (another link's text is not its wordmark)
  if (chosen && chosen.x != null && chosen.y != null && !hit) return null;
  // prefer the group in the main bar (the lowest row of the header) over a utility row above it
  const inBar = gs.filter(g => !navBottom || (g.y + g.h <= navBottom + 4 && g.y + g.h > navBottom - 120));
  const pick = (hit && inBar.includes(hit) ? hit : null) || inBar.sort((a, b) => b.w * b.h - a.w * a.h)[0] || hit || gs[0];
  return pick;
}

/** One SVG drawing every piece of the group where it sat: tiles, marks, wordmarks, live text. */
export function composeLogo(g) {
  if (!g) return null;
  const el = [];
  let ok = true;
  for (const p of g.parts) {
    if (p.tile) { const rx = Math.min(parseFloat(p.tile.radius) || 0, Math.min(p.tile.w, p.tile.h) / 2); el.push(`<rect x="${p.tile.x}" y="${p.tile.y}" width="${p.tile.w}" height="${p.tile.h}" rx="${rx}" fill="${p.tile.c.split(':')[0]}"/>`); }
    if (p.tag === 'svg') {
      if (!p.svg) { ok = false; continue; }
      let s = p.svg.replace(/^<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height|x|y)="[^"]*"/g, '').replace(/\sstyle="[^"]*"/, '')} x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}">`);
      s = s.replace(/^(<svg[^>]*\s)xmlns="(?!http:\/\/www\.w3\.org\/2000\/svg")[^"]*"/, '$1xmlns="http://www.w3.org/2000/svg"');
      if (!/^<svg[^>]*\sxmlns=/.test(s)) s = s.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
      const c = p.fills && p.fills[0] && p.fills[0][0].split(':')[0];
      if (/currentColor/i.test(s) && c) s = s.replace(/^<svg/, `<svg color="${c}"`);
      if (p.filter && p.filter !== 'none') s = s.replace(/^<svg/, `<svg style="filter:${p.filter.replace(/"/g, '')}"`);
      el.push(s);
    } else if (p.tag === 'img') {
      if (!p.src) { ok = false; continue; }
      el.push(`<image href="${p.src.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>`);
    } else if (p.tag === 'text') {
      const fsz = parseFloat(p.fs) || p.h * 0.8;
      el.push(`<text x="${p.x}" y="${(p.y + p.h / 2 + fsz * 0.35).toFixed(1)}" font-family="${[p.ff, ...(p.stack || []).slice(1)].filter(Boolean).map(f => /\s/.test(f) ? `'${f}'` : f).join(', ')}" font-size="${fsz}" font-weight="${p.fw}" fill="${(p.color || '#000').split(':')[0]}"${p.ls && p.ls !== 'normal' ? ` letter-spacing="${parseFloat(p.ls)}"` : ''}>${p.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`);
    }
  }
  if (!el.length) return null;
  // an SVG that pulls in a remote <image> does not render when loaded through <img>: keep the file URL instead
  const external = g.parts.some(p => p.tag === 'img');
  // the colours it is drawn in: tiles, the main fill of each mark and wordmark, live text
  const colors = [...new Set(g.parts.flatMap(p => [p.tile?.c, p.fills?.[0]?.[0] && filtered(p.fills[0][0].split(':')[0], p.filter), p.tag === 'text' ? p.color : null]).filter(Boolean).map(c => c.split(':')[0].toUpperCase()))];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${g.w}" height="${g.h}" viewBox="0 0 ${g.w} ${g.h}">${el.join('')}</svg>`, complete: ok, external, width: g.w, height: g.h, colors };
}

/** Plain-words account of the pieces: "mark 30x25 on a 40x40 #0061FE tile (radius 8px), wordmark 93x22 12px to its right". */
export function logoAnatomy(g) {
  if (!g) return null;
  const sorted = g.parts.slice().sort((a, b) => a.x - b.x);
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    const gap = prev ? ` ${Math.round(p.x - (prev.tile ? prev.tile.x + prev.tile.w : prev.x + prev.w))}px to its right` : '';
    const what = p.tag === 'text' ? `text "${p.text}" ${p.fs}/${p.fw} ${p.ff}` : i === 0 && g.parts.length > 1 ? `mark ${p.w}x${p.h}` : g.parts.length > 1 ? `wordmark ${p.w}x${p.h}` : `${p.w}x${p.h}`;
    const tile = p.tile ? ` on a ${p.tile.w}x${p.tile.h} ${p.tile.c.split(':')[0].toUpperCase()} tile${parseFloat(p.tile.radius) ? ` (radius ${p.tile.radius})` : ''}` : '';
    return what + tile + gap;
  }).join(', ');
}

export { snap, median, bbox };
