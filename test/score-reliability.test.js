// Reliability fixes from the 400-domain dev sets (A + B): logo choice, header rows, logo colours, missed
// sections, and what preview.html draws. Small synthetic probes; each test names the failure shape it guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/score/index.js';
import { linksHome, dataSvg, usableSrc } from '../src/score/util.js';
import { pickLogo, homeLinkLogos, groupLogos, alignLogos, svgColors, dropFlatTile } from '../src/score/logo.js';
import { navBandOf, logoMarks, siteLabel, leavesOf, sectionWires } from '../src/score/wire.js';
import { scaleFromSections } from '../src/score/typography.js';
import { toPreview, inlineAccents } from '../src/export/preview.js';
import fs from 'node:fs';

const STYLE = ['Inter', '15px', '400', '#111111', 'normal', 'normal', 'none', 'left', 'normal', 'none'];
const probe = (over = {}) => ({
  url: 'https://acme.com/', vw: 1440, vh: 900, pageH: 3000, v: 7,
  structure: { pageBg: '#ffffff', sections: [] }, meta: {}, logos: [], logoGroups: [],
  rendered: {}, blocks: { styles: [STYLE, ['Inter', '48px', '700', '#111111', '56px', 'normal', 'none', 'left', 'normal', 'none']], text: [], ctl: [], media: [], surf: [] },
  ...over,
});
// score() needs the rendered colour view: a recorded probe's, with synthetic blocks and structure
const base = JSON.parse(fs.readFileSync(new URL('./fixtures-v6/dropbox.com.json', import.meta.url), 'utf8')).probe;
const full = P => ({ ...base, light: undefined, ...P, rendered: base.rendered, meta: { ...base.meta, ld: [], siteName: 'Acme', icons: [] } });
const link = (x, y, w, t, h = '/x') => ({ b: [x, y, w, 24], t, h, s: 0, tag: 'a' });
const svgOf = fill => `<svg viewBox="0 0 10 10"><path fill="${fill}" d="M0 0h10v10z"/></svg>`;

test('home links: a landing page that links its logo to itself is home; anchors and other pages are not', () => {
  const u = 'https://sentry.io/welcome/';
  assert.ok(linksHome('https://sentry.io/welcome/', u));
  assert.ok(linksHome('/welcome', u));
  assert.ok(linksHome('/', u));
  for (const h of ['/pricing/', '#main', 'mailto:a@b.c', 'https://other.io/welcome/']) assert.ok(!linksHome(h, u), h);
});

test('data URIs: a whole data:image/svg+xml is an SVG logo; a cut "data:" is no picture', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="4" height="4" fill="#123456"/></svg>';
  assert.equal(dataSvg('data:image/svg+xml,' + encodeURIComponent(svg)), svg);
  assert.equal(dataSvg('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')), svg);
  assert.equal(dataSvg('data:'), null);
  assert.ok(!usableSrc('data:') && usableSrc('https://a.com/x.png') && usableSrc('data:image/svg+xml,' + encodeURIComponent(svg)));
  // the home link drawn by a CSS background from a data URI (cal.com shape)
  const P = probe();
  P.blocks.ctl.push({ b: [169, 26, 101, 22], t: 'Home Acme', h: '/', tag: 'a' }, link(600, 26, 80, 'Pricing'), link(700, 26, 80, 'Docs'));
  P.blocks.media.push({ b: [169, 26, 101, 22], tag: 'bg', src: 'data:image/svg+xml,' + encodeURIComponent(svg), a: 1 });
  const [c] = homeLinkLogos(P, { y: 0, h: 74 });
  assert.equal(c.tag, 'svg');
  assert.equal(c.svg, svg);
});

test('logo: the probe\'s narrow home test is widened (a locale path), and an off-screen copy loses to the masthead', () => {
  const P = probe();
  P.logos.push({ tag: 'svg', svg: svgOf('#ffffff'), x: 672, y: -48, w: 81, h: 24, home: true, inHeader: true, alt: 'Acme Logo', fills: [['#ffffff', 10]] });
  P.logos.push({ tag: 'svg', svg: svgOf('#e7131a'), x: 557, y: 282, w: 311, h: 92, home: false, href: '/en-us', inHeader: true, alt: 'Acme Logo', fills: [['#e7131a', 10]] });
  const lg = pickLogo(P, 'acme.com', 'Acme', null);
  assert.equal(lg.y, 282);
  assert.ok(lg.r.includes('links home'));
});

test('logo: of two home-link copies (white for a dark hero, black for the light bar) the one on screen wins', () => {
  const P = probe();
  P.logos.push({ tag: 'svg', svg: svgOf('#000000'), x: 46, y: 33, w: 154, h: 32, home: true, inHeader: true, alt: 'Acme home', fills: [['#000000', 9]] });
  P.logos.push({ tag: 'svg', svg: svgOf('#ffffff'), x: 20, y: 30, w: 125, h: 26, home: true, inHeader: true, alt: 'Acme home', fills: [['#ffffff', 9]] });
  P.blocks.media.push({ b: [46, 33, 154, 32], tag: 'svg', a: 1 });
  assert.equal(pickLogo(P, 'acme.com', 'Acme', { y: 0, h: 81 }).x, 46);
});

test('logo: a wordmark set in live text in the home link is the logo; a text link that does not name the site is not', () => {
  const part = text => ({ tag: 'text', text, x: 0, y: 0, w: 51, h: 29, ff: 'AcmeSans', stack: ['AcmeSans'], fs: '24px', fw: '400', color: '#ffffff', ls: 'normal' });
  const P = probe({ logoGroups: [{ x: 73, y: 17, w: 51, h: 29, inHeader: true, parts: [part('Acme')] }, { x: 652, y: 153, w: 51, h: 15, inHeader: false, parts: [part('Personal')] }] });
  const gs = groupLogos(P, ['acme']);
  assert.equal(gs.length, 1);
  const b = score(full(P), P.url);
  assert.equal(b.logo.type, 'svg');
  assert.match(b.logo.svg, /<text[^>]*>Acme<\/text>/);
  assert.ok(b.logo.reasons.includes('links home') && b.logo.reasons.includes('in header'));
});

test('logo: candidates measured before a promo bar appeared move to where the blocks show them (input untouched)', () => {
  const P = probe();
  P.logos.push({ tag: 'svg', svg: svgOf('#000'), x: 112, y: 22, w: 101, h: 24, home: true, inHeader: true, fills: [] });
  P.logoGroups.push({ x: 112, y: 22, w: 101, h: 24, inHeader: true, parts: [{ tag: 'svg', svg: svgOf('#000'), x: 0, y: 0, w: 101, h: 24 }] });
  P.blocks.media.push({ b: [112, 64, 101, 24], tag: 'svg', a: 1 });
  const Q = alignLogos(P);
  assert.equal(Q.logos[0].y, 64);
  assert.equal(Q.logoGroups[0].y, 64);
  assert.equal(P.logos[0].y, 22, 'score() stays pure');
});

test('logo colours: every colour the markup paints, direct fills before gradient stops; no tile the colour of its bar', () => {
  const svg = '<svg><defs><linearGradient><stop stop-color="#FFE419"/><stop stop-color="#FFFFFF"/></linearGradient></defs><path fill="url(#g)"/><path fill="#FFE100"/><text style="fill:rgb(21, 3, 1)">N</text><path fill="none"/></svg>';
  assert.deepEqual(svgColors(svg), ['#FFE100', '#150301', '#FFE419', '#FFFFFF']);
  const P = probe();
  P.blocks.surf.push({ b: [0, 0, 1440, 160], bg: '#ffffff', tag: 'nav' });
  const lg = { tag: 'img', x: 16, y: 61, w: 124, h: 40, tile: { c: '#ffffff', w: 124, h: 40, x: 16, y: 61, radius: '0px' }, fills: [] };
  assert.equal(dropFlatTile(lg, P).tile, undefined);
  P.blocks.surf[0].bg = '#000000';
  assert.ok(dropFlatTile(lg, P).tile);
});

test('header: a masthead under an ad slot (below 420px) is the nav bar when its row holds the home-link logo', () => {
  const P = probe({ url: 'https://www.theacme.com/us' });
  P.blocks.surf.push({ b: [0, 0, 1440, 280], bg: '#f7f7f7', tag: 'div' });
  P.blocks.ctl.push({ b: [939, 501, 324, 111], t: 'The Acme - Back to home', h: '/', tag: 'a' });
  P.blocks.media.push({ b: [939, 501, 324, 108], tag: 'svg', svg: svgOf('#052962'), a: 1 });
  for (const [x, t] of [[83, 'News'], [219, 'Opinion'], [355, 'Sport'], [491, 'Culture']]) P.blocks.ctl.push({ b: [x, 568, 136, 52], t, h: '/' + t.toLowerCase(), tag: 'a' });
  const nb = navBandOf(P);
  assert.ok(nb && nb.y <= 501 && nb.y + nb.h >= 612, JSON.stringify(nb));
  const lg = pickLogo(P, 'theacme.com', 'The Acme', nb);
  assert.ok(lg.r.includes('links home') && lg.r.includes('in header'));
});

test('header: a utility row joins the logo row below it; a logo standing alone at the top is the header', () => {
  const P = probe();
  for (const [x, t] of [[400, 'Stores'], [800, 'Help'], [1200, 'Account']]) P.blocks.ctl.push(link(x, 12, 80, t));
  P.blocks.ctl.push({ b: [30, 61, 90, 26], t: 'Acme', h: '/en/us', tag: 'a' });
  P.blocks.media.push({ b: [30, 61, 90, 26], tag: 'svg', svg: svgOf('#111'), a: 1 });
  const nb = navBandOf(P);
  assert.ok(nb.y <= 12 && nb.y + nb.h >= 87, JSON.stringify(nb));
  // only a brand-labelled picture at the top-left, above the hero headline
  const Q = probe({ url: 'https://investor.acme.com/portal' });
  Q.blocks.media.push({ b: [80, 71, 122, 26], tag: 'img', src: 'https://acme.com/acme.svg', alt: 'Acme' });
  Q.blocks.text.push({ b: [80, 246, 528, 120], t: 'Fifty years', tag: 'h1', s: 1 });
  assert.equal(siteLabel('investor.acme.com'), 'acme');
  assert.equal(logoMarks(Q).length, 1);
  const qb = navBandOf(Q);
  assert.ok(qb && qb.y <= 71 && qb.y + qb.h >= 97, JSON.stringify(qb));
  // a big headline in the same row: not a header
  const R = probe();
  R.blocks.media.push({ b: [409, 40, 250, 84], tag: 'img', src: 'https://acme.com/acme-logo.png', alt: 'Acme' });
  R.blocks.text.push({ b: [659, 46, 358, 65], t: 'Bold next steps', tag: 'h1', s: 1 });
  assert.equal(navBandOf(R), null);
});

test('sections: a stretch no section covers is cut from the blocks; one box reported twice is one section', () => {
  const P = probe({ pageH: 4000 });
  P.structure.sections = [{ y: 0, h: 600, tag: 'div', heading: { tag: 'h1', text: 'Hero', size: '48px', weight: '700', color: '#111111' } },
    { y: 3000, h: 400, tag: 'div' }, { y: 3000, h: 400, tag: 'div' }];
  for (let k = 0; k < 4; k++) {
    const y = 800 + k * 500;
    P.blocks.text.push({ b: [100, y, 600, 56], t: `Title ${k}`, tag: 'h2', s: 1 }, { b: [100, y + 80, 600, 40], t: `Body ${k}`, tag: 'p', s: 0 });
  }
  const b = score(full(P), P.url);
  const ys = b.layout.sections.map(s => s.y);
  assert.ok(b.layout.sections.some(s => s.from === 'blocks' && s.y >= 600 && s.y < 3000), ys.join(','));
  assert.equal(ys.filter(y => y === 3000).length, 1);
});

test('bands: a gradient band reads as its mean colour; the nav element\'s own translucent paint fills its row', () => {
  const P = probe({ structure: { pageBg: '#ffffff', sections: [], nav: { y: 0, h: 44, bg: '#1d1d1f:0.80' } } });
  P.blocks.surf.push({ b: [0, 44, 1440, 700], g: 'linear-gradient(rgb(0, 0, 0), rgb(0, 0, 0))', tag: 'div' });
  P.blocks.ctl.push(link(300, 10, 60, 'Store'), link(500, 10, 60, 'Mac'), link(700, 10, 60, 'iPad'));
  const b = score(full(P), P.url);
  assert.equal(b.layout.bands[0].background, '#000000');
  assert.ok(b.layout.header[0].background && b.layout.header[0].background !== '#FFFFFF', JSON.stringify(b.layout.header));
});

test('h2: two section titles that agree are enough on a short page', () => {
  const leaf = (kind, size) => ({ t: 'leaf', kind, style: { size, weight: '600', family: 'Inter', lineHeight: 'normal', letterSpacing: 'normal' } });
  const sec = l => ({ kind: 'content', wire: { tree: l } });
  const scale = { h2: { size: '16px', weight: 500 }, body: { size: '16px' } };
  assert.equal(scaleFromSections(scale, [sec(leaf('h2', '32px')), sec(leaf('h2', '32px'))]).h2.size, '32px');
  assert.equal(scaleFromSections(scale, [sec(leaf('h2', '32px')), sec(leaf('h2', '20px'))]), scale);
});

test('wires: the backdrop is the real photo, not a lazy-load placeholder; a link around a big picture keeps the picture', () => {
  const P = probe();
  P.blocks.media.push({ b: [0, 0, 1440, 765], tag: 'img', src: 'data:', i: 10 }, { b: [0, 130, 1440, 425], tag: 'img', src: 'https://acme.com/hero.jpg', i: 11 });
  P.blocks.text.push({ b: [100, 200, 400, 56], t: 'Rent a car', tag: 'h1', s: 1 });
  const [w] = sectionWires(P, [{ y: 130, height: 425, kind: 'hero' }], 0);
  assert.equal(w.backdrop.src, 'https://acme.com/hero.jpg');
  const Q = probe();
  Q.blocks.ctl.push({ b: [404, 245, 617, 411], t: '', h: '/story', tag: 'a', ic: [0, 617, 411] });
  Q.blocks.media.push({ b: [404, 245, 617, 411], tag: 'img', src: 'https://acme.com/bison.jpg', a: 1 });
  const { leaves } = leavesOf(Q);
  assert.ok(leaves.some(l => l.kind === 'image' && l.src === 'https://acme.com/bison.jpg'));
});

test('wires: a link whose words the heading\'s own text leaves out joins the heading in reading order', () => {
  const P = probe();
  P.blocks.text.push({ b: [32, 515, 873, 131], t: 'Built to scale on Postgres.', full: 'Built to scale on Lakebase Postgres.', tag: 'h1', s: 1 },
    { b: [426, 578, 236, 68], t: 'Lakebase', tag: 'a', s: 1, a: 1 });
  P.blocks.ctl.push({ b: [426, 578, 236, 68], t: 'Lakebase', h: '/lakebase', tag: 'a', s: 1 });
  const { leaves } = leavesOf(P);
  const h = leaves.find(l => l.kind === 'h1');
  assert.equal(h.text, 'Built to scale on Lakebase Postgres.');
  assert.ok(!leaves.some(l => l.kind === 'link' && l.text === 'Lakebase'));
});

test('preview: a heading\'s styled phrase reads in place and a hidden rotating word is left out', () => {
  const st = { family: 'Inter', size: '63px', weight: '500', color: '#fff0de' };
  const n = { kind: 'h1', x: 113, y: 149, w: 402, h: 138, style: st, text: 'API skills_ engineering for your agents', full: 'API skills_ engineering for your agents', ownText: 'API for your agents', accents: [{ text: 'skills', style: { ...st, color: '#ff6c37' }, x: 214, y: 149, w: 134, h: 73 }] };
  const html = inlineAccents(n);
  assert.match(html, /API <span[^>]*color:#ff6c37[^>]*>skills_<\/span> for your agents/);
  assert.ok(!/engineering/.test(html));
});

test('preview: boxes and pictures paint in page order, videos show a poster, frames a placeholder, and a section the blocks missed is sketched', () => {
  const sec = (y, tree, extra = {}) => ({ kind: 'content', y, height: 400, wire: { tree }, ...extra });
  const b = {
    brandName: 'Acme', colors: { background: '#ffffff' }, typography: { faceFiles: [], fontFamilies: {} }, components: {}, logo: { type: 'svg', svg: '<svg/>', x: 20, y: 10, width: 100, height: 30 },
    layout: { viewport: 1440, bands: [], header: [], sections: [
      sec(0, { t: 'layer', x: 0, y: 0, w: 1440, h: 400, children: [
        { t: 'leaf', kind: 'video', x: 0, y: 0, w: 1440, h: 400, src: 'https://acme.com/goo.mp4', poster: null, i: 5 },
        { t: 'card', x: 64, y: 100, w: 600, h: 280, bg: '#111111', i: 9, child: { t: 'leaf', kind: 'iframe', x: 80, y: 120, w: 300, h: 200, src: 'https://player.acme.com', i: 10 } }] }),
      { kind: 'content', y: 400, height: 400, paddingY: [64, 64], align: 'center', heading: { text: 'The easy way to get paid', fontSize: '48px', color: '#111111' }, buttons: ['Get started'] },
    ] },
  };
  const html = toPreview(b);
  assert.ok(html.indexOf('<video') < html.indexOf('background:#111111'), 'the panel painted after the video sits on it');
  assert.match(html, /class="ph"[^>]*><span>embedded frame<\/span>/);
  assert.match(html, /The easy way to get paid/);
  assert.match(html, /<img src="logo.svg" alt="logo" onerror="[^"]*" style="left:20px;top:10px;width:100px;height:30px;/);
  assert.match(html, /display:none;[^"]*">Acme<\/div>/, 'the brand name stands in when the logo file cannot load');
});

test('probe v8: paint order is (z, i), forced line breaks, iframe posters, logos through a CSS filter, gradient tiles', async () => {
  const { filtered } = await import('../src/score/util.js');
  const { logoOut } = await import('../src/score/logo.js');
  assert.equal(filtered('#FFFFFF', 'invert(1)'), '#000000');
  assert.equal(filtered('#1D1D1D', 'brightness(0) invert(1)'), '#FFFFFF');
  const lo = logoOut({ tag: 'img', src: 'https://acme.com/logo.svg', x: 0, y: 0, w: 120, h: 30, filter: 'invert(1)', fills: [['#ffffff', 1]], tile: { c: '#5b8cff', g: 'linear-gradient(#5b8cff, #2a3fd1)', w: 40, h: 40, radius: '8px' }, s: 90, r: [] });
  assert.ok(lo.colors.includes('#000000') && lo.colors.includes('#2A3FD1'), lo.colors.join(','));
  assert.equal(lo.filter, 'invert(1)');
  // a z-index:-1 gradient painted late in page order still sits under the panel
  const P = probe();
  P.blocks.surf.push({ b: [0, 0, 1440, 900], g: 'linear-gradient(red, blue)', tag: 'div', i: 50, z: -1 }, { b: [64, 500, 600, 300], bg: '#111111', tag: 'div', i: 10 });
  P.blocks.text.push({ b: [100, 600, 400, 130], t: 'API skills for your agents', nl: [11], tag: 'h1', s: 1, i: 12 });
  P.blocks.media.push({ b: [700, 500, 600, 300], tag: 'iframe', src: 'https://acme.com/player', poster: 'https://acme.com/poster.jpg', i: 13 });
  const { leaves } = leavesOf(P);
  assert.deepEqual(leaves.find(l => l.kind === 'h1').nl, [11]);
  const b = { brandName: 'Acme', colors: { background: '#ffffff' }, typography: { faceFiles: [] }, logo: null,
    layout: { viewport: 1440, bands: [], header: [], sections: [{ kind: 'hero', y: 0, height: 900, wire: sectionWires(P, [{ y: 0, height: 900, kind: 'hero' }], 0)[0] }] } };
  const html = toPreview(b);
  assert.match(html, />API skills<br>for your agents</);
  assert.match(html, /<img src="https:\/\/acme.com\/poster.jpg"/);
});

test('gradient text: a gradient box the size of a transparent text run paints the glyphs, not a box', () => {
  const P = probe();
  P.blocks.styles.push(['Roobert', '80px', '300', '', '80px', '-2.4px', 'none', 'start', 'normal', 'none']);
  P.blocks.text.push({ b: [89, 333, 453, 101], t: 'any workload', tag: 'div', s: 2, i: 454 });
  P.blocks.surf.push({ b: [89, 333, 453, 101], tag: 'span', g: 'linear-gradient(to right, rgb(155, 82, 251), rgb(184, 255, 215))', i: 455 });
  const { leaves, surfaces } = leavesOf(P);
  assert.match(leaves.find(l => l.text === 'any workload').style.gradient, /^linear-gradient/);
  assert.equal(surfaces.length, 0);
});

test('a logo SVG with a wrong namespace is written with the right one', async () => {
  const { standaloneSvg } = await import('../src/score/logo.js');
  assert.match(standaloneSvg('<svg width="10" xmlns="https://www.w3.org/2000/svg"><path/></svg>'), /^<svg width="10" xmlns="http:\/\/www.w3.org\/2000\/svg">/);
});

test('a site name that is a URL is no brand name; "Skip to content" links are not drawn', async () => {
  const { brandNameOf } = await import('../src/score/logo.js');
  assert.equal(brandNameOf({ meta: { siteName: 'https://www.acme.com', title: 'Home | Acme Ice Cream' } }, 'acme.com'), 'Acme Ice Cream');
  const P = probe();
  P.blocks.ctl.push({ b: [8, 8, 140, 20], t: 'Skip to Content Feed', h: '#feed', tag: 'a' }, link(600, 30, 80, 'News'));
  P.blocks.text.push({ b: [8, 8, 140, 20], t: 'Skip to Content Feed', tag: 'a', s: 0, a: 1 });
  const { leaves } = leavesOf(P);
  assert.ok(!leaves.some(l => /skip to/i.test(l.text || '')));
});

test('palette: a recorded "null" colour never becomes a palette entry ("NULL"), and a pass with no body colour still has ink', () => {
  const P = full(probe());
  P.meta = { ...P.meta, themeColor: [{ c: 'null' }, { c: 'NULL' }] };
  const b = score(P, P.url);
  assert.ok(b.palette.every(p => /^#[0-9A-F]{6}$/i.test(p.hex)), JSON.stringify(b.palette));
  const Q = full(probe());
  Q.rendered = { ...Q.rendered, root: { ...Q.rendered.root, bodyColor: null } };
  const c = score(Q, Q.url);
  assert.match(c.colors.textPrimary, /^#[0-9A-F]{6}$/);
});

test('a fetched SVG file paints its bare shapes black (a class-styled white detail is not the whole logo)', () => {
  const file = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>.st0{fill:#fff}</style><path d="M0 0h5v5z"/><path class="st0" d="M5 5h5v5z"/></svg>';
  assert.deepEqual(svgColors(file, true), ['#FFFFFF', '#000000']);
  assert.deepEqual(svgColors(file), ['#FFFFFF'], 'inline markup is styled by the page: no default');
  assert.deepEqual(svgColors('<svg fill="#123456"><path d="M0 0"/></svg>', true), ['#123456']);
});

test('probe v8 logos: a CSS-mask logo takes the paint colour; the page-fetched bytes stand in for a hotlinked file', async () => {
  const { logoOut } = await import('../src/score/logo.js');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" fill="none"><path fill="#000" d="M0 0h10v10z"/></svg>';
  const m = logoOut({ tag: 'img', src: 'https://acme.com/logo-mask.svg', svgFile: svg, mask: 1, fills: [['#262527', 1]], x: 0, y: 0, w: 120, h: 30, s: 90, r: [] });
  assert.match(m.svg, /fill="#262527"/);
  assert.equal((m.svg.match(/^<svg[^>]*>/)[0].match(/\sfill=/g) || []).length, 1, 'one fill attribute on the root');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const d = logoOut({ tag: 'img', src: 'https://acme.com/logo.png', data: png, x: 0, y: 0, w: 120, h: 30, s: 90, r: [], fills: [] });
  assert.equal(d.data, png);
  const k = logoOut({ tag: 'img', src: 'https://acme.com/logo.png', data: png, mask: 1, fills: [['#ff0000', 1]], x: 0, y: 0, w: 120, h: 30, s: 90, r: [] });
  assert.match(k.svg, /<mask [^>]*mask-type:alpha[\s\S]*<rect [^>]*fill="#ff0000" mask="url\(#/);
});
