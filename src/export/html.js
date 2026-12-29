// guide.html: a self-contained, human-readable brand guideline page.
import { contrast } from '../color.js';
import { px } from '../score/util.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ink = hex => (hex && contrast(hex, '#000000') > contrast(hex, '#FFFFFF') ? '#111111' : '#FFFFFF');
const fontStack = (name, fb) => (name ? `"${esc(name)}", ${fb}` : fb);

function swatch(label, hex, note) {
  if (!hex) return '';
  return `<figure class="sw"><div style="background:${esc(hex)};color:${ink(hex)}">${esc(hex)}</div><figcaption><b>${esc(label)}</b>${note ? `<span>${esc(note)}</span>` : ''}</figcaption></figure>`;
}
function button(s) {
  if (!s) return '';
  const bg = s.backgroundImage || (s.background === 'transparent' ? 'transparent' : s.background);
  return `<span class="btn" style="background:${esc(bg)};color:${esc(s.textColor)};border:${s.borderColor ? `${esc(s.borderWidth || '1px')} solid ${esc(s.borderColor)}` : '0'};border-radius:${esc(s.borderRadius)};padding:${esc(s.padding)};font-size:${esc(s.fontSize)};font-weight:${esc(s.fontWeight)};${s.textTransform ? `text-transform:${esc(s.textTransform)};` : ''}${s.shadow ? `box-shadow:${esc(s.shadow)};` : ''}font-family:${fontStack(s.fontFamily, 'inherit')}">${esc(s.text || 'Button')}</span>`;
}

/** @param {object} b Brand from score() */
export function toHtml(b) {
  const c = b.colors, T = b.typography, L = b.layout || {}, comp = b.components || {};
  const faces = Object.entries(T.fontFiles || {}).filter(([, u]) => u).map(([role, u]) => `@font-face{font-family:"${esc(T.fontFamilies[role])}";src:url("${esc(u)}");font-display:swap}`).join('\n');
  const logo = b.logo ? (b.logo.svg ? `<img alt="${esc(b.brandName)} logo" src="data:image/svg+xml;utf8,${encodeURIComponent(b.logo.svg)}">` : b.logo.src ? `<img alt="${esc(b.brandName)} logo" src="${esc(b.logo.src)}">` : '') : '';
  const roles = [['primary', 'Primary'], ['secondary', 'Secondary'], ['accent', 'Accent'], ['action', 'Main button'], ['logo', 'Logo'], ['background', 'Background'], ['surface', 'Surface'], ['textPrimary', 'Text'], ['textSecondary', 'Text, secondary'], ['link', 'Links'], ['border', 'Borders']];
  const seen = new Set();
  const colorRow = roles.map(([k, label]) => { const v = c[k]; if (!v || (seen.has(v) && ['action', 'logo'].includes(k))) return ''; seen.add(v); return swatch(label, v); }).join('');
  const scale = Object.entries(T.scale || {}).map(([k, v]) => `<div class="spec"><code>${esc(k)} · ${esc(v.size)} / ${esc(v.weight)}${v.lineHeight && v.lineHeight !== 'normal' ? ' · ' + esc(v.lineHeight) : ''}</code><div style="font-family:${fontStack(v.family || (k === 'body' || k === 'small' ? T.fontFamilies.body : T.fontFamilies.heading), 'system-ui, sans-serif')};font-size:${esc(v.size)};font-weight:${esc(v.weight)};line-height:${v.lineHeight && v.lineHeight !== 'normal' ? esc(v.lineHeight) : 1.2};letter-spacing:${esc(v.letterSpacing || 0)}">${k === 'body' || k === 'small' ? 'The quick brown fox jumps over the lazy dog. 0123456789' : esc(((L.sections || []).find(s => s.heading?.level === k)?.heading?.text) || b.brandName)}</div></div>`).join('');
  const total = (L.sections || []).reduce((a, s) => a + s.height, 0) || 1;
  const map = (L.sections || []).map(s => `<div class="band" style="height:${Math.max(18, Math.round((s.height / total) * 900))}px;background:${esc(s.backgroundImage?.type === 'gradient' ? `linear-gradient(${s.backgroundImage.colors.join(',')})` : s.background || '#fff')};color:${ink(s.background || '#fff')}"><b>${esc(s.kind)}</b>${s.heading ? ` · ${esc(s.heading.text.slice(0, 60))}` : ''}${s.columns && s.columns.count > 1 ? ` · ${s.columns.count} cols` : ''}${s.layout ? ` · ${esc(s.layout)}` : s.media?.side ? ` · media ${esc(s.media.side)}` : ''}</div>`).join('');
  const card = (L.sections || []).map(s => s.card).find(Boolean);
  const radii = (b.radius?.scale || []).map(r => `<div class="rad" style="border-radius:${esc(r)}"><code>${esc(r)}</code></div>`).join('');
  const space = (b.spacing?.scale || []).map(v => `<div class="sp"><i style="width:${Math.min(v, 160)}px"></i><code>${v}px</code></div>`).join('');
  const shadows = (b.shadows || []).map(s => `<div class="sh" style="box-shadow:${esc(s)}"></div>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.brandName)} brand guideline</title>
<style>
${faces}
:root{--ink:#16181d;--muted:#5d6470;--line:#e3e5e8;--paper:#ffffff;--wash:#f5f6f7}
@media (prefers-color-scheme:dark){:root{--ink:#e8eaed;--muted:#9aa1ab;--line:#2c3036;--paper:#141619;--wash:#1b1e22}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1080px;margin:0 auto;padding:40px 16px 80px}h1{font-size:28px;margin:0}h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:44px 0 14px;border-top:1px solid var(--line);padding-top:18px}
header{display:flex;align-items:center;gap:20px;flex-wrap:wrap}header .logo{background:${esc(c.background)};border:1px solid var(--line);border-radius:10px;padding:14px 18px}header .logo img{max-height:44px;max-width:220px;display:block}
.meta{color:var(--muted);font-size:13px}.grid{display:flex;flex-wrap:wrap;gap:14px}
.sw{margin:0;width:150px}.sw div{height:84px;border-radius:10px;border:1px solid var(--line);display:flex;align-items:flex-end;padding:8px;font:12px ui-monospace,monospace}.sw figcaption{font-size:13px;margin-top:6px}.sw span{display:block;color:var(--muted);font-size:12px}
.spec{padding:12px 0;border-bottom:1px solid var(--line);overflow:hidden}.spec code{color:var(--muted);font-size:12px}
.stage{background:${esc(c.background)};color:${esc(c.textPrimary)};border:1px solid var(--line);border-radius:12px;padding:28px;display:flex;gap:16px;flex-wrap:wrap;align-items:center}
.btn{display:inline-block;line-height:1.2}
.card{background:${esc(card?.background || c.surface || c.background)};border:${esc(card?.border || '1px solid ' + (c.border || '#ddd'))};border-radius:${esc(card?.radius || '12px')};box-shadow:${esc(card?.shadow || 'none')};padding:${esc(card?.padding || '20px')};width:280px;min-height:150px}
.card .ph{height:90px;border-radius:${esc(L.imageRadius || '8px')};background:${esc(c.surface || '#e9e9e9')};opacity:.8;margin-bottom:10px;border:1px solid rgba(127,127,127,.2)}
.map{border:1px solid var(--line);border-radius:12px;overflow:hidden}.band{display:flex;align-items:center;padding:0 12px;font-size:12px;border-bottom:1px solid rgba(127,127,127,.25);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rad{width:86px;height:64px;background:${esc(c.primary)};opacity:.9;display:flex;align-items:flex-end;padding:6px}.rad code{font-size:11px;color:${ink(c.primary)}}
.sp{display:flex;align-items:center;gap:8px;font-size:12px}.sp i{display:block;height:12px;background:${esc(c.primary)};border-radius:2px}
.sh{width:120px;height:80px;border-radius:10px;background:#fff}
table{border-collapse:collapse;width:100%;font-size:14px}td{padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}td:first-child{color:var(--muted);width:180px}
.nav{display:flex;align-items:center;justify-content:space-between;height:${esc(L.nav?.height || '64px')};padding:0 20px;background:${esc(L.nav?.background || c.background)};border-bottom:${L.nav?.borderBottom ? '1px solid ' + esc(L.nav.borderBottom) : '0'};border-radius:10px}
.nav a{color:${esc(L.nav?.links?.color || c.textPrimary)};font-size:${esc(L.nav?.links?.fontSize || '14px')};font-weight:${esc(L.nav?.links?.fontWeight || 400)};text-decoration:none;margin:0 10px}
</style></head><body><main>
<header><div class="logo">${logo || `<b>${esc(b.brandName)}</b>`}</div><div><h1>${esc(b.brandName)}</h1><div class="meta">${esc(b.url)} · ${esc(b.colorScheme)}${b.monochrome ? ' · monochrome' : ''} · measured by brandscrape ${esc(b.meta?.version || '')}</div></div></header>

<h2>Colours</h2><div class="grid">${colorRow}</div>
${b.evidence?.primary?.length ? `<p class="meta">Primary chosen from: ${esc(b.evidence.primary.join('; '))}</p>` : ''}

<h2>Typography</h2>
<table><tr><td>Headings</td><td><b>${esc(T.fontFamilies.heading)}</b> <span class="meta">${esc(T.fontSources?.heading || '')}</span></td></tr><tr><td>Body</td><td><b>${esc(T.fontFamilies.body)}</b> <span class="meta">${esc(T.fontSources?.body || '')}</span></td></tr>${T.fontFamilies.mono ? `<tr><td>Code</td><td><b>${esc(T.fontFamilies.mono)}</b></td></tr>` : ''}</table>
${scale}

<h2>Components</h2>
${L.nav ? `<div class="nav"><span>${logo ? logo.replace('<img', '<img style="max-height:28px;vertical-align:middle"') : esc(b.brandName)}</span><span>${(L.nav.links.items || []).slice(0, 6).map(t => `<a>${esc(t)}</a>`).join('')}</span><span>${button(comp.buttonPrimary ? { ...comp.buttonPrimary, text: L.nav.ctas[0] || comp.buttonPrimary.text, padding: '8px 14px', fontSize: '14px' } : null)}</span></div><br>` : ''}
<div class="stage">${button(comp.buttonPrimary)}${button(comp.buttonSecondary)}${comp.input ? `<span style="display:inline-block;width:220px;height:${esc(comp.input.height)};background:${esc(comp.input.background)};border:${esc(comp.input.borderWidth)} solid ${esc(comp.input.borderColor)};border-radius:${esc(comp.input.borderRadius)}"></span>` : ''}<div class="card" style="color:${ink(card?.background || c.surface || c.background)}"><div class="ph"></div><b style="font-family:${fontStack(T.fontFamilies.heading, 'inherit')}">Card title</b><div style="font-size:14px;opacity:.75">Card text in the body style.</div></div></div>

<h2>Layout</h2>
<table>
<tr><td>Container</td><td>${esc(L.container || '–')}${L.gutter ? ` · gutter ${esc(L.gutter)}` : ''} · viewport ${esc(L.viewport || '')}px</td></tr>
<tr><td>Section padding</td><td>${esc(L.sectionPadding || '–')}</td></tr>
<tr><td>Breakpoints</td><td>${esc((L.breakpoints || []).map(v => v + 'px').join(', ') || '–')}</td></tr>
<tr><td>Spacing</td><td><div class="grid" style="flex-direction:column;gap:6px">${space}</div></td></tr>
<tr><td>Radii</td><td><div class="grid">${radii || '–'}</div></td></tr>
<tr><td>Shadows</td><td><div class="grid">${shadows || 'none'}</div></td></tr>
</table>

<h2>Page map</h2>
<div class="map">${map || '<div class="band">no structure measured</div>'}</div>
<p class="meta">Each band is a section of the homepage, drawn to scale with its measured background.</p>
</main></body></html>
`;
}
