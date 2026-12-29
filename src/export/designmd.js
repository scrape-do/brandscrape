// DESIGN.md (Google's format: YAML tokens + prose sections) detailed enough to rebuild a look-alike page.
import { px } from '../score/util.js';
import { dE } from '../color.js';
import { nodeLines, headerLines, iconAssets } from './wiremd.js';

const q = v => (v == null ? null : /^[\w#.%-]+$/.test(String(v)) && !/^(true|false|null|yes|no|on|off)$/i.test(String(v)) && !/^#/.test(String(v)) ? String(v) : JSON.stringify(String(v)));
const pxv = v => (v == null || v === '' ? null : /^-?[\d.]+$/.test(String(v)) ? `${v}px` : String(v));
/** line-height as a plain ratio ("24px" over a 16px font -> 1.5) */
const lhRatio = (lh, fs) => { if (!lh || lh === 'normal') return null; const v = px(lh), f = px(fs); return f && /px$/.test(lh) ? Math.round((v / f) * 100) / 100 : v || null; };
const quote = s => `"${String(s).replace(/"/g, "'")}"`;

function yamlBlock(obj, indent = 0) {
  const pad = ' '.repeat(indent);
  let out = '';
  for (const [k, v] of Object.entries(obj)) {
    if (v == null || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) continue;
    if (typeof v === 'object' && !Array.isArray(v)) out += `${pad}${k}:\n${yamlBlock(v, indent + 2)}`;
    else if (Array.isArray(v)) out += `${pad}${k}: [${v.map(x => q(x)).join(', ')}]\n`;
    else out += `${pad}${k}: ${typeof v === 'number' ? v : q(v)}\n`;
  }
  return out;
}

const typo = t => t && ({ fontFamily: t.family || undefined, fontSize: t.size, fontWeight: Number.isFinite(+t.weight) ? +t.weight : undefined, lineHeight: lhRatio(t.lineHeight, t.size) ?? undefined, letterSpacing: t.letterSpacing && t.letterSpacing !== '0' && t.letterSpacing !== 'normal' ? t.letterSpacing : undefined });
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== undefined));

/** @param {object} b Brand from score() */
export function toDesignMd(b) {
  const A = iconAssets(b);
  const c = b.colors, T = b.typography, L = b.layout || {}, comp = b.components || {};
  const G = T.generics || {};
  const colors = clean({
    primary: c.primary, secondary: c.secondary, tertiary: c.accent, neutral: c.background, surface: c.surface,
    'on-surface': c.textPrimary, 'on-surface-variant': c.textSecondary, outline: c.border, link: c.link,
    'logo-color': c.logo && c.logo !== c.primary ? c.logo : null, action: c.action && c.action !== c.primary ? c.action : null,
    'on-primary': comp.buttonPrimary?.textColor || null,
    ...(L.footer?.background ? { footer: L.footer.background, 'on-footer': L.footer.textColor } : {}),
  });
  // every section background the page uses gets a token, so the page structure only references tokens
  let band = 0;
  for (const s of L.sections || []) {
    if (!s.background || Object.values(colors).some(v => dE(v, s.background) < 0.02)) continue;
    colors[`band-${++band}`] = s.background;
  }
  const scale = T.scale || {};
  const typography = {};
  for (const [k, name] of [['display', 'display'], ['h1', 'h1'], ['h2', 'h2'], ['h3', 'h3'], ['h4', 'h4'], ['body', 'body-md'], ['small', 'body-sm']]) {
    if (!scale[k]) continue;
    typography[name] = clean(typo({ ...scale[k], family: scale[k].family || (k.startsWith('h') || k === 'display' ? T.fontFamilies.heading : T.fontFamilies.body) }));
  }
  if (L.label) typography['label-caps'] = clean({ fontFamily: T.fontFamilies.body, fontSize: L.label.fontSize, fontWeight: L.label.fontWeight, letterSpacing: L.label.letterSpacing !== 'normal' ? L.label.letterSpacing : undefined });
  if (L.nav?.links?.fontSize) typography['nav-link'] = clean({ fontFamily: L.nav.links.fontFamily || T.fontFamilies.body, fontSize: L.nav.links.fontSize, fontWeight: L.nav.links.fontWeight });
  if (comp.buttonPrimary) typography.button = clean({ fontFamily: comp.buttonPrimary.fontFamily || T.fontFamilies.body, fontSize: comp.buttonPrimary.fontSize, fontWeight: comp.buttonPrimary.fontWeight });

  const radii = (b.radius?.scale || []).filter(r => r !== '9999px');
  const rounded = {};
  ['sm', 'md', 'lg', 'xl'].forEach((k, i) => { if (radii[i]) rounded[k] = radii[i]; });
  if ((b.radius?.scale || []).includes('9999px') || b.radius?.button === '9999px') rounded.full = '9999px';
  const card = (L.sections || []).map(s => s.card).find(Boolean);
  if (card?.radius && card.radius !== '0px') rounded.card = card.radius;
  if (b.radius?.button) rounded.button = b.radius.button;
  if (L.imageRadius && L.imageRadius !== '0px') rounded.image = L.imageRadius;
  const spacing = { base: pxv(b.spacing?.baseUnit) };
  ['xs', 'sm', 'md', 'lg', 'xl', '2xl'].forEach((k, i) => { const v = (b.spacing?.scale || [])[i]; if (v) spacing[k] = pxv(v); });
  if (L.container) spacing.container = L.container;
  if (L.textColumn) spacing['text-column'] = L.textColumn;
  if (L.gutter) spacing.gutter = L.gutter;
  if (L.sectionPadding) spacing.section = L.sectionPadding;

  const ref = hex => { if (!hex || hex === 'transparent') return hex; const e = Object.entries(colors).find(([, v]) => v === hex); return e ? `{colors.${e[0]}}` : hex; };
  const tok = hex => { const r = ref(hex); return r && r.startsWith('{') ? `${hex} ${r.replace(/[{}]/g, '').replace('colors.', '')}` : hex; };
  const btn = (s, typoKey) => s && clean({ backgroundColor: s.background === 'transparent' ? '{colors.neutral}' : ref(s.background), textColor: ref(s.textColor), typography: typoKey, rounded: s.borderRadius, padding: s.padding, height: s.height });
  const components = clean({
    'button-primary': btn(comp.buttonPrimary, comp.buttonPrimary ? '{typography.button}' : null),
    'button-secondary': btn(comp.buttonSecondary, comp.buttonPrimary ? '{typography.button}' : null),
    'input': comp.input && clean({ backgroundColor: comp.input.background === 'transparent' ? '{colors.neutral}' : ref(comp.input.background), textColor: ref(comp.input.textColor), rounded: comp.input.borderRadius, height: comp.input.height }),
    'nav': L.nav && clean({ backgroundColor: ref(L.nav.background), textColor: ref(L.nav.links?.color), typography: L.nav.links?.fontSize ? '{typography.nav-link}' : null, height: L.nav.height }),
    'card': card && clean({ backgroundColor: card.background ? ref(card.background) : '{colors.neutral}', rounded: card.radius, padding: card.padding }),
    'footer': L.footer && clean({ backgroundColor: ref(L.footer.background), textColor: ref(L.footer.textColor) }),
  });

  const front = { version: 'alpha', name: b.brandName, description: `Design system measured from ${b.url} by brandscrape ${b.meta?.version || ''}`.trim(), colors, typography, rounded, spacing, components };
  let md = `---\n${yamlBlock(front)}---\n\n`;

  // ---------- Overview ----------
  const tone = b.personality ? ` Tone: ${[b.personality.tone, b.personality.energy && b.personality.energy + ' energy'].filter(Boolean).join(', ')}${b.personality.audience ? `, for ${b.personality.audience}` : ''}.` : '';
  md += `## Overview\n\n${b.brandName}: a ${b.colorScheme} ${b.monochrome ? 'monochrome ' : ''}interface`;
  md += ` set in ${T.fontFamilies.heading} (${G.heading || 'sans-serif'})${T.fontFamilies.body && T.fontFamilies.body !== T.fontFamilies.heading ? ` for headings and ${T.fontFamilies.body} (${G.body || 'sans-serif'}) for text` : ''}`;
  md += `, on a ${b.spacing?.baseUnit || 4}px grid${L.container ? ` inside a ${L.container} container` : ''}.${tone}\n`;
  if (b.character?.summary) md += `Measured character: ${b.character.summary} (thresholds and values in brand.json \`character\`).\n`;
  if (b.themes) md += `The site also ships a ${Object.keys(b.themes).find(k => k !== b.colorScheme)} theme (see brand.json \`themes\`).\n`;
  if (!L.sections?.length) md += `Page structure was not measured (${b.meta?.source === 'static' ? 'static analysis, no browser' : 'no layout data'}).\n`;

  // ---------- Colors ----------
  md += '\n## Colors\n\n';
  const role = { primary: 'Primary: the brand colour, main buttons and highlights', secondary: 'Secondary', tertiary: 'Tertiary accent', neutral: 'Page background', surface: 'Raised surfaces, cards and alternate sections', 'on-surface': 'Main text and headings', 'on-surface-variant': 'Secondary text', outline: 'Borders and dividers', link: 'Inline links', 'logo-color': 'Logo colour', action: 'Main call-to-action fill', 'on-primary': 'Text on primary buttons', footer: 'Footer background', 'on-footer': 'Footer text' };
  for (const [k, v] of Object.entries(colors)) md += `- **${role[k] || (k.startsWith('band-') ? `Section background (${k})` : k)} (${v})**\n`;
  if (b.evidence?.primary?.length) md += `\nPrimary was chosen from: ${b.evidence.primary.join('; ')}.\n`;

  // ---------- Typography ----------
  md += '\n## Typography\n\n';
  const fb = g => (g === 'serif' ? 'Georgia, "Times New Roman", serif' : g === 'monospace' ? 'ui-monospace, Menlo, monospace' : 'system-ui, -apple-system, "Segoe UI", sans-serif');
  md += `- Headings: **${T.fontFamilies.heading}**, a ${G.heading || 'sans-serif'} face${T.fontSources?.heading ? ` (${T.fontSources.heading})` : ''}; fallback ${fb(G.heading)}.\n`;
  md += `- Body: **${T.fontFamilies.body}**, a ${G.body || 'sans-serif'} face${T.fontSources?.body ? ` (${T.fontSources.body})` : ''}; fallback ${fb(G.body)}.\n`;
  if (T.fontFamilies.mono) md += `- Code: **${T.fontFamilies.mono}**.\n`;
  for (const [k, v] of Object.entries(scale)) md += `- ${k}: ${v.size} / ${v.weight}${v.lineHeight ? `, line height ${v.lineHeight}` : ''}${v.letterSpacing && v.letterSpacing !== '0' ? `, letter spacing ${v.letterSpacing}` : ''}${v.transform ? `, ${v.transform}` : ''}${v.family && v.family !== T.fontFamilies.heading && v.family !== T.fontFamilies.body ? ` in ${v.family}` : ''}\n`;
  if (L.label) md += `- Eyebrow labels above headings: ${L.label.fontSize} / ${L.label.fontWeight}${L.label.textTransform ? ', ' + L.label.textTransform : ''}${L.label.letterSpacing && L.label.letterSpacing !== 'normal' ? `, letter spacing ${L.label.letterSpacing}` : ''}, colour ${L.label.color}${L.label.background ? `, on a ${L.label.background} pill (radius ${L.label.radius})` : ''}.\n`;
  const accent = (L.sections || []).flatMap(s => s.heading?.accents || [])[0];
  if (accent) md += `- Headings may set a phrase apart: ${quote(accent.text)} is ${accent.italic ? 'italic, ' : ''}${accent.color}${accent.fontFamily && accent.fontFamily !== T.fontFamilies.heading ? `, in ${accent.fontFamily}` : ''}.\n`;
  if (T.faceFiles?.length) md += `- Font files the site serves (its own @font-face rules; check the licence before reusing them):\n${T.faceFiles.map(f => `  - ${f.family} ${f.weight}${f.style !== 'normal' ? ' ' + f.style : ''}: ${f.url}`).join('\n')}\n`;

  // ---------- Layout ----------
  md += '\n## Layout\n\n';
  if (L.container) md += `- Content sits in a centred **${L.container}** container${L.gutter ? ` with a ${L.gutter} side gutter` : ''}, designed at a ${L.viewport}px viewport.${L.textColumn ? ` Centred text blocks are narrower: at most ${L.textColumn}.` : ''}\n`;
  if (L.sectionPadding) md += `- Sections breathe with about **${L.sectionPadding}** of vertical padding (per-section values below).\n`;
  md += `- Spacing steps: ${(b.spacing?.scale || []).map(v => v + 'px').join(', ')} (base ${b.spacing?.baseUnit}px).\n`;
  if (L.breakpoints?.length) md += `- Breakpoints in the CSS: ${L.breakpoints.map(v => v + 'px').join(', ')}.\n`;
  if (L.sections?.length) {
    const distinct = [...new Set(L.sections.map(s => s.background).filter(Boolean))];
    md += `- ${L.sections.length} sections use ${distinct.length} background colours (${distinct.join(', ')}); adjacent sections differ ${L.sectionBackgroundChanges} times. Each section's colour is in Page structure.\n`;
  }
  if (L.motion) md += `- Transitions: ${L.motion}.\n`;

  md += '\n## Elevation & Depth\n\n';
  md += b.shadows?.length ? b.shadows.map(s => `- \`${s}\``).join('\n') + '\n' : '- Flat: no box shadows in use.\n';

  md += '\n## Shapes\n\n';
  md += `- Corner radii in use: ${(b.radius?.scale || []).join(', ') || 'none (square corners)'}.\n`;
  if (b.radius?.button) md += `- Buttons: ${b.radius.button}${b.radius.button === '9999px' ? ' (pill)' : ''}.\n`;
  if (card) md += `- Cards: ${card.radius}.\n`;
  md += `- Images: ${L.imageRadius || '0px'}.\n`;

  // ---------- Components ----------
  md += '\n## Components\n\n';
  if (b.logo) md += `- **Logo**: ${b.logo.file ? `\`${b.logo.file}\` (next to this file)` : b.logo.svg ? '`logo.svg` (next to this file)' : b.logo.src || 'none'}${b.logo.width ? `, shown ${b.logo.width}x${b.logo.height}px` : ''}${L.nav?.logo ? ` at the ${L.nav.logo} of the navigation bar` : ''}${b.logo.colors?.length ? `, colours ${b.logo.colors.join(', ')}` : ''}${b.logo.anatomy ? `. As drawn: ${b.logo.anatomy}` : ''}${b.logo.markOnly ? '; `logo-mark.svg` is the mark alone' : ''}.\n`;
  const P = comp.buttonPrimary, S = comp.buttonSecondary;
  if (P) md += `- **Primary button** (${quote(P.text)}): ${tok(P.background)}${P.backgroundImage ? ` (${P.backgroundImage})` : ''} fill, ${P.textColor} text, ${P.fontSize}/${P.fontWeight}${P.textTransform ? ' ' + P.textTransform : ''}, padding ${P.padding}, height ${P.height}, radius ${P.borderRadius}${P.borderColor ? `, ${P.borderWidth || '1px'} ${P.borderColor} border` : ''}${P.shadow ? `, shadow ${P.shadow}` : ''}.\n`;
  if (S) md += `- **Secondary button** (${quote(S.text)}): ${S.background === 'transparent' ? 'no fill (the section shows through)' : `${tok(S.background)} fill`}, ${S.textColor} text${S.borderColor ? `, ${S.borderWidth || '1px'} ${S.borderColor} border` : ''}, radius ${S.borderRadius}, padding ${S.padding}, height ${S.height}.\n`;
  if (comp.input) md += `- **Input**: ${comp.input.background} fill, ${comp.input.borderWidth} ${comp.input.borderColor} border, radius ${comp.input.borderRadius}, height ${comp.input.height}.\n`;
  if (L.header?.length) md += `- **Header**, top to bottom (x from the left edge of a ${L.viewport}px page):\n${headerLines(L.header, A).replace(/^/gm, '  ')}\n`;
  if (L.nav && !L.header?.length) {
    const n = L.nav;
    md += `- **Navigation bar**: ${n.height} tall, ${n.background} background${n.sticky ? ', sticky at the top' : ''}${n.overlaysHero ? ', transparent and laid over the top of the hero' : ''}${n.blur ? ` with ${n.blur}` : ''}${n.borderBottom ? `, ${n.borderBottom} bottom border` : ''}${n.shadow ? ', shadow' : ''}. Logo ${n.logo || 'left'}; ${n.links.count} text links ${n.links.position ? `grouped ${n.links.position}` : ''}: ${n.links.items.join(', ')}; ${n.links.fontSize}/${n.links.fontWeight} ${n.links.color}${n.ctas.length ? `. Buttons at the right: ${n.ctas.join(', ')}` : ''}.\n`;
  }
  if (card) md += `- **Card**: ${card.background || 'transparent'} surface${card.border ? `, ${card.border}` : ''}, radius ${card.radius}, padding ${card.padding}${card.shadow ? `, shadow ${card.shadow}` : ''}, about ${card.size[0]}x${card.size[1]}px${card.media ? `; its picture sits ${card.media === 'top' ? 'on top' : card.media === 'icon' ? 'as a small icon above the title' : `to the ${card.media} of the text`}${card.mediaSize ? ` (${card.mediaSize.join('x')})` : ''}` : ''}.\n`;
  if (L.footer) {
    const f = L.footer;
    md += `- **Footer**: ${f.background} background, ${f.columns} link columns${f.headingStyle ? ` with ${f.headingStyle.fontSize}/${f.headingStyle.fontWeight} ${f.headingStyle.color} titles` : ''}, links ${f.linkStyle ? `${f.linkStyle.fontSize} ${f.linkStyle.color}` : ''}${f.social ? ', social icons' : ''}${f.newsletter ? ', a newsletter field' : ''}.\n`;
    if (f.groups?.length) md += f.groups.map(g => `  - ${g.title || 'Column'}: ${g.links.join(', ')}`).join('\n') + '\n';
  }

  // ---------- Page structure ----------
  if (L.sections?.length) {
    md += '\n## Page structure\n\nThe homepage, top to bottom, at a ' + L.viewport + 'px viewport. Text is quoted as it appears on the page.' +
      (L.sections.some(s => s.wire) ? ` Each section lists its layout as nested columns and stacks: "x +N" is measured from the section's content left edge (inside a card, from the card's content edge), "↓N" is the gap above an element, and a text width is the measured width of its longest line (give text boxes a few px of slack so lines break in the same places). Positions are for a ${L.viewport}px wide page${L.viewport < 1440 && L.viewport > 1400 ? ' (a 1440px window minus its scrollbar): centre that width in a wider window' : ''}.` : '') + '\n\n';
    L.sections.forEach((s, i) => {
      const n = `${i + 1}. `;
      if (s.kind === 'nav') { md += `${n}**Navigation bar** (see Components).\n`; return; }
      if (s.wire && s.kind !== 'nav') {
        // empty page background above the section (after the header or the previous section)
        const prevEnd = i ? L.sections[i - 1].y + L.sections[i - 1].height : (L.header?.length ? L.header.at(-1).y + L.header.at(-1).height : 0);
        const gap = s.y - prevEnd > 8 && s.y > prevEnd ? Math.round(s.y - prevEnd) : 0;
        // the colour that shows in that gap: a wider painted band around it, else the page
        const mid = prevEnd + gap / 2, around = (L.bands || []).filter(bd => bd.y <= mid && bd.y + bd.height >= mid).pop();
        md += wireSection(s, n, A, gap, gap ? (around?.background || c.background) : null);
        return;
      }
      if (s.kind === 'decorative') { md += `${n}**Decorative band**: ${tok(s.background)}${s.backgroundImage?.css ? `, ${s.backgroundImage.css}` : ''}, ${s.height}px tall, no content.\n`; return; }
      const bits = [];
      bits.push(`background ${tok(s.background)}${s.backgroundImage ? (s.backgroundImage.type === 'gradient' ? ` with \`${s.backgroundImage.css || `linear-gradient(${s.backgroundImage.colors.join(', ')})`}\`` : ' under a full-bleed photo or video') : ''}`);
      bits.push(`${s.height}px tall`);
      if (s.paddingY && s.paddingY.some(v => v)) bits.push(`content starts ${s.paddingY[0] ?? 0}px below the top and ends ${s.paddingY[1] ?? 0}px above the bottom`);
      const side = s.layout || s.media?.side;
      if (side) bits.push(side === 'right' ? 'text on the left, media on the right' : side === 'left' ? 'media on the left, text on the right' : side === 'below' ? 'text centred above the media' : side === 'full-bleed' ? 'media fills the band' : side === 'centered' ? 'centred text' : side);
      if (s.media?.largest) bits.push(`largest media ${s.media.largest.join('x')}${s.media.radius && s.media.radius !== '0px' ? `, radius ${s.media.radius}` : ''}`);
      if (s.media?.logos >= 4) bits.push(`a row of ${s.media.logos} customer logos`);
      if (s.align) bits.push(`text aligned ${s.align}`);
      if (s.label) bits.push(`eyebrow ${quote(s.label.text)}`);
      if (s.heading) {
        const acc = s.heading.accents?.length ? `, with ${s.heading.accents.map(a => `${quote(a.text)} ${a.italic ? 'italic ' : ''}in ${a.color}`).join(' and ')}` : '';
        bits.push(`${s.heading.level} ${quote(s.heading.text)} (${s.heading.fontSize}/${s.heading.fontWeight}, ${s.heading.color}${s.heading.maxWidth ? `, ${s.heading.maxWidth}px wide` : ''}${acc})`);
      }
      if (s.text) bits.push(`text ${s.text.fontSize} ${s.text.color}${s.text.maxWidth ? `, ${s.text.maxWidth}px wide` : ''}: ${quote(s.text.sample)}${s.text.more?.length ? `; then ${s.text.more.map(quote).join('; ')}` : ''}`);
      if (s.columns && s.columns.count > 1) bits.push(`${s.columns.count} columns${s.columns.rows > 1 ? ` x ${s.columns.rows} rows` : ''}${s.columns.gap ? `, ${s.columns.gap}px apart` : ''}`);
      if (s.card) bits.push(`each item is a card: ${s.card.background || 'no fill'}${s.card.border ? ', ' + s.card.border : ''}, radius ${s.card.radius}${s.card.shadow ? ', shadow' : ''}, ${s.card.size.join('x')}${s.card.media ? `, picture ${s.card.media === 'top' ? 'on top' : s.card.media === 'icon' ? 'as an icon' : 'on the ' + s.card.media}${s.card.mediaSize ? ` (${s.card.mediaSize.join('x')})` : ''}` : ''}`);
      if (s.items?.length) bits.push(`items: ${s.items.map(it => `${quote(it.title)}${it.text ? ` (${it.text})` : ''}${it.link ? ` → ${quote(it.link)}` : ''}`).join('; ')}`);
      if (s.buttons?.length) bits.push(`buttons: ${s.buttons.map(quote).join(', ')}`);
      md += `${n}**${s.kind.replace(/-/g, ' ')}**: ${bits.join('; ')}.\n`;
    });
  }

  md += "\n## Do's and Don'ts\n\n";
  md += `- Do use ${c.primary} for the main action${c.action && c.action !== c.primary ? ` (the site's buttons use ${c.action})` : ''} and keep it rare elsewhere.\n`;
  md += `- Do keep text ${c.textPrimary} on ${c.background}${c.textSecondary ? `, with ${c.textSecondary} for secondary text` : ''}.\n`;
  if (b.radius?.button) md += `- Do keep button corners at ${b.radius.button}.\n`;
  md += `- Don't introduce fonts beyond ${[...new Set([T.fontFamilies.heading, T.fontFamilies.body, T.fontFamilies.mono].filter(Boolean))].join(', ')}.\n`;
  if (b.monochrome) md += "- Don't add colour accents the brand doesn't use; it is monochrome.\n";
  return md;
}

/** A section from its wireframe: the band, then the layout tree as a nested list. */
function wireSection(s, n, A, gapAbove = 0, gapColor = null) {
  const w = s.wire, t = w.tree;
  const bg = s.backgroundImage?.type === 'gradient' ? `${s.background} with \`${s.backgroundImage.css || s.backgroundImage.colors.join(', ')}\`` : s.background;
  const bits = [`band ${bg}`, `from y ${s.y} (page top)${gapAbove ? `, after ${gapAbove}px of empty ${gapColor || ''} page above it` : ''}, ${s.height}px tall`];
  if (w.backdrop) bits.push(`under a full-bleed ${w.backdrop.kind} ${w.backdrop.size.join('x')}${w.backdrop.y != null ? ` covering the band from ${Math.max(0, Math.round(w.backdrop.y - s.y))}px below its top` : ''}${w.backdrop.fit ? ` (${w.backdrop.fit})` : ''}${w.backdrop.src && !w.backdrop.src.startsWith('data:') ? `: ${w.backdrop.src}` : ''}`);
  if (t) bits.push(`content from x ${w.content.left} to ${w.content.right} (${w.content.width}px wide), starting ${Math.max(0, Math.round(t.y - s.y))}px below the band's top and ending ${Math.max(0, Math.round(s.y + s.height - (t.y + t.h)))}px above its bottom`);
  if (w.overflow) bits.push('a row runs past both edges of the page (a scrolling marquee or carousel)');
  let out = `${n}**${s.kind.replace(/-/g, ' ')}**: ${bits.join('; ')}.\n`;
  if (t) out += nodeLines(t, A, w.content.left, 0).map(l => '   ' + l).join('\n') + '\n';
  return out;
}
