// Font families, their sources and the type scale.
import { px, round, SYSTEM_FONT } from './util.js';

const leavesIn = (t, acc = []) => { if (!t) return acc; if (t.t === 'leaf') acc.push(t); for (const c of [...(t.children || []), ...(t.items || []), t.child, t.back, t.front].filter(Boolean)) leavesIn(c, acc); return acc; };
const sizeOf = l => px(l.style?.size);
/** The size most of `sizes` share (ties: the larger), when it covers at least half of them; else the median. */
function typical(sizes) {
  const count = {}; for (const s of sizes) count[s] = (count[s] || 0) + 1;
  const [mode, n] = Object.entries(count).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  if (n / sizes.length >= 0.5) return +mode;
  const s = sizes.slice().sort((a, b) => a - b); return s[s.length >> 1];
}
const tokenOf = l => ({ size: round(sizeOf(l)) + 'px', weight: +l.style.weight, lineHeight: l.style.lineHeight, letterSpacing: !l.style.letterSpacing || l.style.letterSpacing === 'normal' ? '0' : l.style.letterSpacing, family: l.style.family, ...(l.style.transform && l.style.transform !== 'none' ? { transform: l.style.transform } : {}) });

/**
 * h2-h4 from the whole page (v6 layout trees) instead of the first screens' tags: h2 = what section titles look
 * like (per section below the hero, its largest h2-h4 heading), h3 and h4 = the next smaller heading sizes inside
 * sections. Needs 3+ titled sections; otherwise the tag-based scale stays.
 * @param {object} scale typography().scale
 * @param {object[]} sections layout.sections with `wire`
 */
export function scaleFromSections(scale, sections) {
  const inner = (sections || []).filter(s => s.wire?.tree && !/^(hero|nav|footer|announcement)$/.test(s.kind));
  const heads = inner.map(s => leavesIn(s.wire.tree).filter(l => /^h[2-4]$/.test(l.kind) && sizeOf(l) > 0 && l.style));
  const titles = heads.map(hs => hs.sort((a, b) => sizeOf(b) - sizeOf(a))[0]).filter(Boolean);
  // three titled sections, or two whose titles agree (a short page), say what a section title looks like
  if (titles.length < 2 || (titles.length === 2 && sizeOf(titles[0]) !== sizeOf(titles[1]))) return scale;
  const out = { ...scale };
  const h2 = typical(titles.map(sizeOf));
  out.h2 = tokenOf(titles.find(l => sizeOf(l) === h2) || titles[0]);
  // smaller headings inside the sections: the next steps down, each the most used size below the one above it
  const rest = heads.flat().filter(l => !titles.includes(l));
  let above = h2;
  for (const k of ['h3', 'h4']) {
    const below = rest.filter(l => sizeOf(l) < above * 0.95 && sizeOf(l) >= px(scale.body?.size || 14));
    if (below.length >= 2) { const s = typical(below.map(sizeOf)); out[k] = tokenOf(below.find(l => sizeOf(l) === s)); above = s; }
    else if (out[k] && px(out[k].size) >= above * 0.95) delete out[k];
    else if (out[k]) above = px(out[k].size);
  }
  return out;
}

/** @param {object} P probe */
export function typography(P) {
  const R = P.rendered;
  const rows = R.fonts.map(([k, w]) => { const [role, family, weight, size] = k.split('|'); return { role, family, weight: +weight, size: px(size), w }; });
  const byFamily = list => { const m = {}; for (const r of list) m[r.family] = (m[r.family] || 0) + r.w; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const body = (byFamily(rows.filter(r => r.role === 'text' && r.size <= 20))[0] || [P.rootInfo.bodyFont[0]])[0];
  const hRows = (R.headings || []).filter(h => h.z !== 'code' && h.z !== 'overlay');
  // the heading family is the one the big headings use: each heading votes with (size / 16)^2
  const hFam = {};
  for (const h of hRows) hFam[h.ff] = (hFam[h.ff] || 0) + (px(h.fs) / 16) ** 2;
  const bigText = rows.filter(r => r.size >= 28 && r.role !== 'code');
  for (const r of bigText) hFam[r.family] = (hFam[r.family] || 0) + (r.size / 16) ** 2;
  const heading = (Object.entries(hFam).filter(([f]) => f && f !== 'null' && f !== 'undefined').sort((a, b) => b[1] - a[1])[0] || [body])[0] || body;
  const mono = (byFamily(rows.filter(r => r.role === 'code'))[0] || [null])[0];

  const faces = P.fontFaces || [];
  const source = f => {
    if (!f) return null;
    if (SYSTEM_FONT.test(f)) return 'system';
    const face = faces.find(x => x.family === f);
    const src = face ? face.src : '';
    const plus = encodeURIComponent(f).replace(/%20/g, '+');
    if (/fonts\.gstatic\.com/.test(src) || P.sheets.some(s => /fonts\.googleapis\.com/.test(s) && s.includes(plus))) return 'google-fonts';
    if (/typekit|use\.adobe/.test(src) || P.sheets.some(s => /typekit\.net/.test(s))) return 'adobe-fonts';
    if (face) return 'self-hosted';
    return P.unreadableSheets ? 'unknown (cross-origin CSS)' : 'unknown';
  };
  const fileOf = f => {
    const face = faces.find(x => x.family === f && (!x.weight || /^(400|normal)$/.test(x.weight)) && x.style !== 'italic') || faces.find(x => x.family === f);
    if (face && face.file) return face.file;
    const m = face && face.src.match(/url\(["']?([^"')]+)/);
    if (!m || m[1].startsWith('data:')) return null;
    try { return new URL(m[1], P.url).href; } catch { return m[1]; }
  };

  const scale = {};
  for (const t of ['H1', 'H2', 'H3', 'H4']) {
    const hs = hRows.filter(h => h.tag === t);
    if (!hs.length) continue;
    // the size this level uses most (ties: the larger), so the token matches most sections
    const count = {}; for (const x of hs) count[px(x.fs)] = (count[px(x.fs)] || 0) + 1;
    const size = +Object.entries(count).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    const h = hs.find(x => px(x.fs) === size);
    scale[t.toLowerCase()] = { size: round(px(h.fs)) + 'px', weight: +h.fw, lineHeight: h.lh, letterSpacing: h.ls === 'normal' ? '0' : h.ls, family: h.ff, ...(h.tt !== 'none' ? { transform: h.tt } : {}) };
  }
  const disp = bigText.sort((a, b) => b.size - a.size)[0];
  if (disp && (!scale.h1 || disp.size > px(scale.h1.size) * 1.15)) scale.display = { size: disp.size + 'px', weight: disp.weight, family: disp.family };
  const bodyRow = (R.paras[0] || [])[0];
  if (bodyRow) { const [f, s, lh, w] = bodyRow.split('|'); scale.body = { size: s, weight: +w, lineHeight: lh, family: f }; }
  else { const t = rows.find(r => r.role === 'text'); if (t) scale.body = { size: t.size + 'px', weight: t.weight, family: t.family }; }
  const small = rows.filter(r => r.role === 'text' && r.size > 0 && r.size < px(scale.body?.size || 16)).sort((a, b) => b.w - a.w)[0];
  if (small) scale.small = { size: small.size + 'px', weight: small.weight, family: small.family };

  // serif or sans: the generic at the end of a measured stack, else the family name
  const SERIF = /serif|times|georgia|garamond|tiempos|means|caslon|baskerville|playfair|merriweather|lora|freight|canela|ogg|domaine|reckless|editorial|publico|noe|gt super|recoleta|fraunces/i;
  const generic = (f, stack) => { if (!f) return null; if (/mono|code|consol|menlo|courier/i.test(f)) return 'monospace'; const g = (stack || []).find(x => /^(serif|sans-serif|monospace)$/i.test(x)); if (g) return g.toLowerCase(); return SERIF.test(f) && !/sans/i.test(f) ? 'serif' : 'sans-serif'; };
  const headStack = (hRows.find(h => h.ff === heading) || {}).stack;
  // the body family's own stack as measured on text (the <body> element may keep the browser default, Times New
  // Roman, while every paragraph sets the brand font)
  const firstIs = (st, f) => Array.isArray(st) && st[0] && st[0].replace(/["']/g, '') === f;
  const bodyStack = [P.rootInfo.bodyFont, ...(P.structure?.sections || []).map(s => s.text?.stack), ...hRows.map(h => h.stack)].find(st => firstIs(st, body)) || [body];
  // every @font-face file of the families the page actually draws with (one per weight and style)
  const used = new Set([heading, body, mono, ...((P.blocks?.styles || []).map(s => s[0]))].filter(Boolean));
  const faceFiles = [...new Map(faces.filter(f => used.has(f.family)).map(f => {
    let url = f.file || null;
    if (!url) { const m = f.src.match(/url\(["']?([^"')]+)/); if (m && !m[1].startsWith('data:')) { try { url = new URL(m[1], P.url).href; } catch { url = null; } } }
    return [`${f.family}|${f.weight}|${f.style || 'normal'}`, { family: f.family, weight: f.weight || '400', style: f.style || 'normal', url }];
  }).filter(([, v]) => v.url)).values()].slice(0, 20);
  // families whose @font-face rule could not be read (cross-origin CSS): match the downloaded files by name
  const token = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const have = new Set(faceFiles.map(f => f.family)), seenUrl = new Set(faceFiles.map(f => f.url));
  for (const fam of used) {
    const t = token(fam).replace(/(web|variable|vf)$/, '');
    if (have.has(fam) || SYSTEM_FONT.test(fam) || t.length < 4) continue;
    for (const u of P.fontFiles || []) {
      let file; try { file = token(decodeURIComponent(u.split(/[?#]/)[0].split('/').pop())); } catch { continue; }
      if (seenUrl.has(u) || !file.includes(t.slice(0, 8))) continue;
      const weight = /thin|hairline/.test(file) ? '100' : /extralight|ultralight/.test(file) ? '200' : /semibold|demibold/.test(file) ? '600' : /extrabold|ultrabold/.test(file) ? '800' : /black|heavy/.test(file) ? '900' : /light/.test(file) ? '300' : /bold/.test(file) ? '700' : /medium/.test(file) ? '500' : '400';
      faceFiles.push({ family: fam, weight, style: /italic|oblique/.test(file) ? 'italic' : 'normal', url: u, by: 'file name' });
      seenUrl.add(u);
    }
  }
  return {
    fontFamilies: { heading, body, mono },
    generics: { heading: generic(heading, headStack), body: generic(body, bodyStack), mono: mono ? 'monospace' : null },
    fontSources: { heading: source(heading), body: source(body), mono: source(mono) },
    fontFiles: { heading: fileOf(heading), body: fileOf(body), mono: fileOf(mono) },
    faceFiles,
    stacks: { heading: headStack || (hRows[0] || {}).stack || null, body: bodyStack.slice(0, 5) },
    scale,
  };
}
