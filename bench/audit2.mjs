// Checker v2: checker v1 (bench/audit.mjs) with its known false positives and blind spots fixed, and three checks
// against the live page. Definitions: bench/AUDIT2.md. No network.
//   node bench/audit2.mjs <capture dir[,dir2]> --out <dir> [--code <brandscrape root>]
//        [--previews <previewsim.json>] [--refchecks <refchecks.json>]
// --code: the brandscrape whose score() is checked (default: this checkout). --previews: output of
// bench/compare/previewsim.py (preview.html first screen vs the live first screen); --refchecks: output of
// bench/compare/refchecks.py (reference visit). Without them, those checks are reported as skipped (not passed).
// Writes audit2.json and audit2.md (pass / flagged / silently wrong), like v1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const dir = argv[0];
const out = opt('--out') || dir.split(',')[0];
const CODE = path.resolve(opt('--code') || path.join(HERE, '..'));
const { score, toDesignMd } = await import(pathToFileURL(path.join(CODE, 'src/index.js')).href);
const previews = opt('--previews') ? JSON.parse(fs.readFileSync(opt('--previews'), 'utf8')) : null;
const refchecks = opt('--refchecks') ? JSON.parse(fs.readFileSync(opt('--refchecks'), 'utf8')) : null;

// preview_matches thresholds (chosen on hand-labelled development pairs, bench/AUDIT2.md)
const PREVIEW = { minSsim: 0.55, maxDE: 0.20 };

const hex = h => { const m = /^#?([0-9a-f]{6})/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const lum = rgb => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
const contrast = (a, b) => { const x = hex(a), y = hex(b); if (!x || !y) return null; const [l1, l2] = [lum(x), lum(y)].sort((p, q) => q - p); return (l1 + 0.05) / (l2 + 0.05); };
const site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const reg = h => h.split('.').slice(-2).join('.');
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

const STOP = new Set('the and to of for your you with in on our is are more get all a an at by from it this that we be can how what new'.split(' '));
const GATE = /access denied|verify you are (a )?human|complete the captcha|solve the captcha|just a moment\.\.\.|attention required|pardon our interruption|are you a robot|press (&|and) hold|request (was )?blocked|unusual traffic from your|age verification|are you (over|at least) (18|21)|you have been blocked/i;
const CCTLD = /\.(de|fr|ca|es|it|nl|jp|cn|br|mx|in|au|co\.uk|uk|ch|at|be|se|no|dk|fi|pl|pt|ru|tr|kr|ar|cl|co)$/;
// v1's warning -> check map, plus the new checks (a capture the tool warned about cannot be expected to match the page)
const CAPTURE_WARN = ['static', 'narrow_viewport', 'one_screen', 'thin_page', 'blank_page', 'gate', 'region_picker', 'consent_left', 'redirected', 'url_changed'];
const FLAG = {
  captured: ['static'], viewport: ['narrow_viewport'], full_page: ['one_screen', 'thin_page', 'blank_page'],
  right_page: ['redirected', 'subdomain', 'url_changed'], not_blocked: ['gate', 'region_picker'], no_cookie_banner: ['consent_left'],
  sections: ['one_screen', 'thin_page', 'blank_page'], preview_matches: CAPTURE_WARN, button_matches: CAPTURE_WARN, fonts_match: CAPTURE_WARN,
};
const CONSENT_BTN = /^(accept|accept all|accept all cookies|accept cookies|allow all|allow all cookies|reject all|reject|decline|only necessary|necessary only|agree|i agree|agree and close|got it|ok, got it|continue without accepting)$/i;
const COOKIE_WORDS = /cookie|consent|privacy|tracking technologies/i;
const CHAT = /intercom|drift\.com|driftt|app\.hubspot\.com|hubspot.*(conversations|messages)|zdassets|zendesk|livechat|tawk\.to|crisp\.chat|tidio|gorgias|freshchat|olark|chat-widget/i;

function leaves(t, acc = []) {
  if (!t || typeof t !== 'object') return acc;
  if (t.t === 'leaf') { acc.push(t); return acc; }
  for (const v of Object.values(t)) {
    if (Array.isArray(v)) for (const x of v) { if (x && typeof x === 'object' && x.t) leaves(x, acc); }
    else if (v && typeof v === 'object' && v.t) leaves(v, acc);
  }
  return acc;
}

// v2 logo name test. v1 compared the image alt with the domain's first label as whole letter strings, so a right logo
// failed whenever the alt said the brand another way ("Dunkin' Home" on dunkindonuts.com, "Ram logo" on ramtrucks.com,
// "Electronic Frontier Foundation" on eff.org, "Primary Logo" on agoda.com). v2: drop words that name nothing (logo,
// home, link to, header, white...), then the alt names the brand when one of its words (3+ letters) is inside the
// label or the label inside it, when its initials or a short word (2-3 letters) abbreviate the label, or when nothing
// is left (a generic alt says nothing either way).
const GENERIC = new Set('logo logos logotype home homepage page link links to the go back return main primary site website web official brand header nav navigation icon image img svg png full white black dark light color colour mark wordmark small large mobile desktop default new click here of and a an for app'.split(' '));
function altNamesBrand(alt, label) {
  const words = String(alt || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const kept = words.filter(w => !GENERIC.has(w));
  if (!kept.length) return true;
  const joined = kept.join('');
  if (joined.includes(label) || (label.includes(joined) && joined.length >= 3)) return true;
  if (kept.some(w => w.length >= 3 && label.includes(w))) return true;
  const initials = kept.map(w => w[0]).join('');
  if (initials.length >= 2 && (initials === label || label.startsWith(initials))) return true;
  // a 2-3 letter word whose letters run in order through the label from its first letter (hw -> hostelworld, ap -> apnews)
  const abbr = w => { if (w.length < 2 || w.length > 3 || w[0] !== label[0]) return false; let i = 0; for (const ch of w) { const at = label.indexOf(ch, i); if (at < 0) return false; i = at + 1; } return true; };
  return kept.some(abbr);
}

function audit(rec, file) {
  const domain = path.basename(file, '.json');
  const r = { domain, cat: rec.cat || null, checks: {}, notes: [] };
  const fail = (k, why) => { r.checks[k] = 'fail'; r.notes.push(`${k}: ${why}`); };
  const pass = k => { if (!r.checks[k]) r.checks[k] = 'pass'; };
  const skip = (k, why) => { r.checks[k] = 'skipped'; r.notes.push(`${k}: skipped (${why})`); };
  const P = rec.probe;
  if (!P) { fail('captured', rec.static ? 'served without a browser (static fallback)' : String(rec.meta?.error || rec.error?.message || 'no probe').slice(0, 140)); return r; }
  pass('captured');

  const want = site(rec.url), got = site(P.url);
  if (reg(want) !== reg(got) && CCTLD.test(got) && !CCTLD.test(want)) fail('right_page', `redirected to another country's site ${got}`);
  else pass('right_page');
  if ((P.vw || 0) < 1400) fail('viewport', `width ${P.vw}`); else pass('viewport');
  if ((P.pageH || 0) <= 1.3 * (P.vh || 900)) fail('full_page', `page height ${P.pageH} for a ${P.vh} viewport`); else pass('full_page');
  const texts = (P.blocks?.text || []).map(t => t.t || '');
  const ctls = (P.blocks?.ctl || []).map(t => t.t || '');
  const words = texts.join(' ').toLowerCase().match(/[a-zÀ-ɏ]+/g) || [];
  const stopShare = words.length ? words.filter(w => STOP.has(w)).length / words.length : 0;
  if (words.length > 40 && stopShare < 0.05) fail('english', `stop-word share ${stopShare.toFixed(3)}`); else pass('english');
  const gate = [...texts, ...ctls].find(t => GATE.test(t));
  if (gate) fail('not_blocked', `"${gate.slice(0, 70)}"`); else pass('not_blocked');
  const btn = ctls.find(t => CONSENT_BTN.test(t.trim()));
  if (btn && [...texts, ...ctls].some(t => COOKIE_WORDS.test(t))) fail('no_cookie_banner', `button "${btn.trim()}"`); else pass('no_cookie_banner');
  const chat = (P.blocks?.media || []).find(m => m.tag === 'iframe' && CHAT.test(m.src || ''));
  if (chat) fail('no_chat_widget', String(chat.src).slice(0, 90)); else pass('no_chat_widget');

  let b, md;
  try { b = score(P, rec.url, { scrapedo: rec.meta }); md = toDesignMd(b); } catch (e) { fail('scores', String(e.stack || e).slice(0, 200)); return r; }
  pass('scores');
  const L = b.layout || {};
  if (!L.header?.length) fail('header', 'no header rows'); else pass('header');
  const lo = b.logo;
  if (!lo || !(lo.svg || lo.src)) fail('logo', 'no logo');
  else if (!(lo.reasons || []).some(x => /links home|in header/.test(x))) fail('logo', `fallback logo (${(lo.reasons || []).join(', ')})`);
  else {
    const letters = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const label = letters(want.split('.')[0]);
    const file = letters((() => { try { return new URL(lo.src).pathname.split('/').pop(); } catch { return lo.src || ''; } })());
    if (lo.type === 'img' && !altNamesBrand(lo.alt, label) && !file.includes(label)) fail('logo', `image logo named "${lo.alt}"`);
    else pass('logo');
  }
  if (lo?.colors?.length) {
    const y = lo.y ?? 0;
    const band = [...(L.bands || [])].reverse().find(x => x.background && x.y <= y && y < x.y + x.height);
    const row = (L.header || []).find(h => h.background && h.y <= y && y < h.y + h.height);
    const bg = row?.background || band?.background || b.colors?.background;
    const best = Math.max(...lo.colors.map(c => contrast(c, bg) || 21));
    if (best < 1.35) fail('logo_visible', `logo ${lo.colors.join('/')} on ${bg}, contrast ${best.toFixed(2)}`); else pass('logo_visible');
  } else pass('logo_visible');
  const dark = c => lum(hex(c)) < 0.18;
  const base = typeof P.structure?.pageBg === 'string' && hex(P.structure.pageBg) ? P.structure.pageBg : null;
  const painted = (L.bands || []).filter(x => x.background && hex(x.background));
  let darkRows = 0, rows = 0;
  for (let y = 0; y < (P.pageH || 0); y += 10) {
    const cover = painted.filter(x => x.y <= y && y < x.y + x.height).sort((p, q) => p.height - q.height)[0];
    const c = cover?.background || base;
    if (!c) continue;
    rows++; if (dark(c)) darkRows++;
  }
  if (rows && b.colors?.background && hex(b.colors.background)) {
    const share = darkRows / rows;
    if (dark(b.colors.background) ? share < 0.35 : share > 0.65) fail('theme', `background ${b.colors.background} but ${Math.round(share * 100)}% of the page is dark`); else pass('theme');
  } else pass('theme');
  // v2: a content section with no layout tree is empty too (v1 only counted sections whose tree had no leaves, so a
  // capture with no trees at all, gocardless.com, passed with nothing to rebuild from). Not counted: nav, announcement
  // and footer bands (the header and footer describe them) and decorative bands (pictures or spacers with no text or
  // controls, so nothing to lay out). Sections stacked at the same height (carousel slides, scroll-driven panels) count
  // once, as laid out when any of them has a tree.
  const secs = L.sections || [];
  const hasTree = s => !!(s.wire && s.wire.tree && leaves(s.wire.tree).length);
  const stacks = new Map();
  for (const s of secs) {
    if (/^(nav|announcement|footer|decorative)$/.test(s.kind || '')) continue;
    const y = Math.round((s.y || 0) / 10);
    stacks.set(y, (stacks.get(y) || false) || hasTree(s));
  }
  const groups = [...stacks.values()], empty = groups.filter(v => !v).length;
  if (secs.length < 3) fail('sections', `${secs.length} sections`);
  else if (groups.length && empty / groups.length > 0.3) fail('sections', `${empty} of ${groups.length} content sections have no layout`);
  else pass('sections');
  const titles = secs.slice(1).filter(s => s.wire && !/nav|footer|announcement/.test(s.kind))
    .map(s => Math.max(0, ...leaves(s.wire.tree).filter(l => /^h[2-4]$/.test(l.kind)).map(l => parseFloat(l.style?.size) || 0))).filter(v => v > 0);
  const tok = parseFloat(b.typography?.scale?.h2?.size);
  const m = median(titles);
  if (tok && m && titles.length >= 3 && (tok < 0.7 * m || tok > 1.45 * m)) fail('type_scale', `h2 token ${tok}px, section titles median ${m}px`); else pass('type_scale');
  if (!b.monochrome && !b.colors?.primary) fail('primary', 'no primary');
  else if (b.colors?.primary && b.colors.primary === b.colors.background) fail('primary', 'primary equals background');
  else pass('primary');
  const cut = md.split('\n').find(l => /\b(cubic-bezier|rgba?|hsla?|linear-gradient|radial-gradient|var)\([^)]*$/.test(l));
  if (cut) fail('md_truncation', cut.trim().slice(0, 90)); else pass('md_truncation');
  if (/\(see Components\)/.test(md) && !/\*\*Header\*\*/.test(md) && !/## Components[\s\S]*Navigation/i.test(md)) fail('md_nav_pointer', '"see Components" with no header or nav entry'); else pass('md_nav_pointer');

  // v2: preview.html's first screen against the live first screen of the same visit
  if (!previews) skip('preview_matches', 'no --previews');
  else {
    const pv = previews[domain];
    if (!pv || !pv.live) skip('preview_matches', 'no live screenshot');
    else if (!pv.preview) fail('preview_matches', 'no preview.html');
    else if (pv.ssim == null) fail('preview_matches', `preview did not render (${pv.error || 'no image'})`);
    else if (pv.ssim < PREVIEW.minSsim || pv.dE > PREVIEW.maxDE) fail('preview_matches', `first screen ssim ${pv.ssim}, colour dE ${pv.dE}`);
    else pass('preview_matches');
  }
  // v2: the reference visit (an independent browser visit of the same page)
  for (const k of ['button_matches', 'fonts_match']) {
    if (!refchecks) { skip(k, 'no --refchecks'); continue; }
    const rc = refchecks[domain];
    if (!rc || rc[k] === 'n/a') { pass(k); continue; }
    if (rc[k] === 'fail') fail(k, rc.why?.[k === 'button_matches' ? 'button' : 'fonts'] || 'mismatch'); else pass(k);
  }
  r.primary = b.colors?.primary; r.sections = secs.length; r.mdTokens = Math.round(md.length / 4); r.pageH = P.pageH; r.ms = rec.meta?.ms; r.cost = rec.meta?.cost; r.super = !!rec.meta?.super;
  return r;
}

const dirs = dir.split(',');
const byDomain = new Map();
for (const d of dirs) for (const f of fs.readdirSync(d).filter(f => f.endsWith('.json') && !f.startsWith('_') && !/^audit2?\.json$/.test(f))) byDomain.set(f, path.join(d, f));
const results = [...byDomain].map(([f, p]) => {
  let rec;
  try { rec = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return { domain: f, checks: { audit: 'fail' }, notes: [String(e).slice(0, 200)], status: 'fail' }; }
  let r;
  try { r = audit(rec, f); } catch (e) { r = { domain: f, checks: { audit: 'fail' }, notes: [String(e).slice(0, 200)] }; }
  const warned = new Set([...(rec.probe?.warnings || []), ...(rec.meta?.warnings || []), ...(rec.warnings || [])].map(w => typeof w === 'string' ? w : w.code || w.type || ''));
  if (rec.static) warned.add('static');
  for (const [k, v] of Object.entries(r.checks)) if (v === 'fail' && (FLAG[k] || []).some(c => warned.has(c))) r.checks[k] = 'flagged';
  const vals = Object.values(r.checks);
  r.status = vals.includes('fail') ? 'fail' : vals.includes('flagged') ? 'flagged' : 'pass';
  r.warnings = [...warned];
  return r;
});
const keys = [...new Set(results.flatMap(r => Object.keys(r.checks)))];
const count = (k, v = 'fail') => results.filter(r => r.checks[k] === v).length;
const n = s => results.filter(r => r.status === s).length;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'audit2.json'), JSON.stringify(results, null, 1));
const md = `# Checker v2 on ${results.length} captures (${dir})\n\nAll checks pass: **${n('pass')} of ${results.length}** · flagged by the tool: **${n('flagged')}** · silently wrong: **${n('fail')}**\n\n| check | silent fails | flagged | skipped |\n|---|---|---|---|\n` + keys.map(k => `| ${k} | ${count(k)} | ${count(k, 'flagged')} | ${count(k, 'skipped')} |`).join('\n') + '\n\n| domain | cat | status | fails |\n|---|---|---|---|\n' + results.filter(r => r.notes.length).map(r => `| ${r.domain} | ${r.cat || ''} | ${r.status} | ${r.notes.join('; ').replace(/\|/g, '/')} |`).join('\n') + '\n';
fs.writeFileSync(path.join(out, 'audit2.md'), md);
console.log(`v2 clean ${n('pass')}/${results.length}  flagged ${n('flagged')}  silent-fail ${n('fail')}`);
for (const k of keys) console.log(k.padEnd(18), count(k), count(k, 'flagged') ? `(+${count(k, 'flagged')} flagged)` : '', count(k, 'skipped') ? `[${count(k, 'skipped')} skipped]` : '');
