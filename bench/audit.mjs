// Automatic reliability checks on recorded captures. No network.
//   node bench/audit.mjs <dir with <domain>.json captures> [--out <dir>]
// Each capture is {url, cat?, meta, probe}. Writes audit.json and audit.md next to the captures (or to --out).
import fs from 'node:fs';
import path from 'node:path';
import { score, toDesignMd } from '../src/index.js';

const dir = process.argv[2];
const oi = process.argv.indexOf('--out');
const out = oi > 0 ? process.argv[oi + 1] : dir;

const hex = h => { const m = /^#?([0-9a-f]{6})/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const lum = rgb => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
const contrast = (a, b) => { const x = hex(a), y = hex(b); if (!x || !y) return null; const [l1, l2] = [lum(x), lum(y)].sort((p, q) => q - p); return (l1 + 0.05) / (l2 + 0.05); };
const site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const reg = h => h.split('.').slice(-2).join('.');
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

const STOP = new Set('the and to of for your you with in on our is are more get all a an at by from it this that we be can how what new'.split(' '));
// block and gate pages only; "protected by reCAPTCHA" notices and country pickers in headers/footers are normal page furniture
const GATE = /access denied|verify you are (a )?human|complete the captcha|solve the captcha|just a moment\.\.\.|attention required|pardon our interruption|are you a robot|press (&|and) hold|request (was )?blocked|unusual traffic from your|age verification|are you (over|at least) (18|21)|you have been blocked/i;
const CCTLD = /\.(de|fr|ca|es|it|nl|jp|cn|br|mx|in|au|co\.uk|uk|ch|at|be|se|no|dk|fi|pl|pt|ru|tr|kr|ar|cl|co)$/;
// a failing check counts as "flagged" when the tool itself warned about it (probe v7 warnings, client warnings)
const FLAG = {
  captured: ['static'], viewport: ['narrow_viewport'], full_page: ['one_screen', 'thin_page', 'blank_page'],
  right_page: ['redirected', 'subdomain', 'url_changed'], not_blocked: ['gate', 'region_picker'], no_cookie_banner: ['consent_left'],
};
// a consent banner = a consent-style button plus cookie wording somewhere on the page (footer links alone are fine)
const CONSENT_BTN = /^(accept|accept all|accept all cookies|accept cookies|allow all|allow all cookies|reject all|reject|decline|only necessary|necessary only|agree|i agree|agree and close|got it|ok, got it|continue without accepting)$/i;
const COOKIE_WORDS = /cookie|consent|privacy|tracking technologies/i;
const CHAT = /intercom|drift\.com|driftt|app\.hubspot\.com|hubspot.*(conversations|messages)|zdassets|zendesk|livechat|tawk\.to|crisp\.chat|tidio|gorgias|freshchat|olark|chat-widget/i;

// every node with a `t` is a tree node, wherever it hangs (children, items, template, card child/inner, layer back/front)
function leaves(t, acc = []) {
  if (!t || typeof t !== 'object') return acc;
  if (t.t === 'leaf') { acc.push(t); return acc; }
  for (const v of Object.values(t)) {
    if (Array.isArray(v)) for (const x of v) { if (x && typeof x === 'object' && x.t) leaves(x, acc); }
    else if (v && typeof v === 'object' && v.t) leaves(v, acc);
  }
  return acc;
}

function audit(rec, file) {
  const domain = path.basename(file, '.json');
  const r = { domain, cat: rec.cat || null, checks: {}, notes: [] };
  const fail = (k, why) => { r.checks[k] = 'fail'; r.notes.push(`${k}: ${why}`); };
  const pass = k => { if (!r.checks[k]) r.checks[k] = 'pass'; };
  const P = rec.probe;
  if (!P) { fail('captured', rec.static ? 'served without a browser (static fallback)' : String(rec.meta?.error || 'no probe').slice(0, 140)); return r; }
  pass('captured');

  // capture checks
  // a brand's own redirect (bmw.com -> bmwusa.com, burgerking.com -> bk.com) is the right page; a jump to another country's site is not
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

  // spec checks
  let b, md;
  try { b = score(P, rec.url, { scrapedo: rec.meta }); md = toDesignMd(b); } catch (e) { fail('scores', String(e.stack || e).slice(0, 200)); return r; }
  pass('scores');
  const L = b.layout || {};
  if (!L.header?.length) fail('header', 'no header rows'); else pass('header');
  const lo = b.logo;
  if (!lo || !(lo.svg || lo.src)) fail('logo', 'no logo');
  else if (!(lo.reasons || []).some(x => /links home|in header/.test(x))) fail('logo', `fallback logo (${(lo.reasons || []).join(', ')})`);
  else {
    // an image logo whose alt names something else (glossier: "Gift Guide"); letters only, either name may contain the other,
    // generic alts ("logo", "home") say nothing either way
    const letters = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const label = letters(want.split('.')[0]);
    const alt = letters(lo.alt);
    const file = letters((() => { try { return new URL(lo.src).pathname.split('/').pop(); } catch { return lo.src || ''; } })());
    const generic = !alt || /^(logo|home|homepage|brand|sitelogo|companylogo|header|link)$/.test(alt) || /^(logo|home)/.test(alt) && alt.length < 9;
    const named = n => n && (n.includes(label) || label.includes(n));
    if (lo.type === 'img' && !generic && !named(alt) && !file.includes(label)) fail('logo', `image logo named "${lo.alt}"`);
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
  // page background vs the area the bands actually paint
  // what shows at each height of the page: the most specific (shortest) painted band covering it, else the page background;
  // then dark vs light share of the page height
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
  const secs = L.sections || [];
  const empty = secs.filter(s => s.wire && leaves(s.wire.tree).length === 0).length;
  if (secs.length < 3) fail('sections', `${secs.length} sections`);
  else if (empty / secs.length > 0.3) fail('sections', `${empty} of ${secs.length} sections empty`);
  else pass('sections');
  // the h2 token should match what section titles look like: per section (not hero, nav or footer), its largest heading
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
  r.primary = b.colors?.primary; r.sections = secs.length; r.mdTokens = Math.round(md.length / 4); r.pageH = P.pageH; r.ms = rec.meta?.ms; r.cost = rec.meta?.cost; r.super = !!rec.meta?.super;
  return r;
}

// several capture dirs may be given, comma-separated; a later dir's capture of a domain replaces an earlier one
const dirs = dir.split(',');
const byDomain = new Map();
for (const d of dirs) for (const f of fs.readdirSync(d).filter(f => f.endsWith('.json') && !f.startsWith('_') && f !== 'audit.json')) byDomain.set(f, path.join(d, f));
const results = [...byDomain].map(([f, p]) => {
  let rec;
  try { rec = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return { domain: f, checks: { audit: 'fail' }, notes: [String(e).slice(0, 200)], status: 'fail' }; }
  let r;
  try { r = audit(rec, f); } catch (e) { r = { domain: f, checks: { audit: 'fail' }, notes: [String(e).slice(0, 200)] }; }
  const warned = new Set([...(rec.probe?.warnings || []), ...(rec.meta?.warnings || [])].map(w => typeof w === 'string' ? w : w.code || w.type || ''));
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
const clean = n('pass');
fs.writeFileSync(path.join(out, 'audit.json'), JSON.stringify(results, null, 1));
let md = `# Audit of ${results.length} captures (${dir})\n\nAll checks pass: **${clean} of ${results.length}** · flagged by the tool (warned, nothing silent): **${n('flagged')}** · silently wrong: **${n('fail')}**\n\n| check | silent fails | flagged |\n|---|---|---|\n` + keys.map(k => `| ${k} | ${count(k)} | ${count(k, 'flagged')} |`).join('\n') + '\n\n| domain | cat | status | fails |\n|---|---|---|---|\n' + results.filter(r => r.notes.length).map(r => `| ${r.domain} | ${r.cat || ''} | ${r.status} | ${r.notes.join('; ').replace(/\|/g, '/')} |`).join('\n') + '\n';
fs.writeFileSync(path.join(out, 'audit.md'), md);
console.log(`clean ${clean}/${results.length}  flagged ${n('flagged')}  silent-fail ${n('fail')}`);
for (const k of keys) console.log(k.padEnd(18), count(k), count(k, 'flagged') ? `(+${count(k, 'flagged')} flagged)` : '');
