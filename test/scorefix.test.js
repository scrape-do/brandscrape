// Spec-level fixes from the 200-domain audit: whole CSS values, the inferred nav bar, logo choice, the page
// background from the whole page, section-title type tokens, outline buttons, link labels and item titles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { score } from '../src/score/index.js';
import { toDesignMd } from '../src/export/index.js';
import { cssWhole, motionStr } from '../src/score/util.js';
import { navBandOf, headerOf } from '../src/score/wire.js';
import { pickLogo, isHomeHref, brandNameOf, themeFillMap, rethemeLogo } from '../src/score/logo.js';
import { backgroundOf, rankButtons } from '../src/score/colors.js';
import { pageCover, label } from '../src/score/structure.js';
import { scaleFromSections } from '../src/score/typography.js';

const load = (dir, site) => JSON.parse(fs.readFileSync(new URL(`./${dir}/${site}.json`, import.meta.url), 'utf8'));
const run = (dir, site) => { const { url, probe } = load(dir, site); return score(probe, url); };

// a minimal v6 probe: blocks only, no structure.nav
const probe = (over = {}) => ({
  url: 'https://acme.com/', vw: 1440, vh: 900, pageH: 3000, v: 6,
  structure: { pageBg: '#ffffff', sections: [] }, meta: {}, logos: [], logoGroups: [],
  blocks: { styles: [['Inter', '15px', '400', '#111111', 'normal', 'normal', 'none', 'left', 'normal', 'none']], text: [], ctl: [], media: [], surf: [] },
  ...over,
});
const link = (x, y, w, t, h = '/x') => ({ b: [x, y, w, 24], t, h, s: 0, tag: 'a' });

test('a CSS value the probe cut off keeps only its whole layers; a cut transition curve becomes words', () => {
  assert.equal(cssWhole('rgba(0, 11, 80, 0.1) 6px 6px 0px 0px, rgb(255, 255, 255) 1px 1px 1px 0px inset, rgba(0, 11, 80'),
    'rgba(0, 11, 80, 0.1) 6px 6px 0px 0px, rgb(255, 255, 255) 1px 1px 1px 0px inset');
  assert.equal(cssWhole('linear-gradient(rgba(0, 0, '), null);
  assert.equal(cssWhole('linear-gradient(red, blue), radial-gradient(green, white)', 30), 'linear-gradient(red, blue)', 'max drops whole layers, never cuts one');
  assert.equal(motionStr('0.2s cubic-bezier(0.4'), '0.2s with a cubic-bezier easing curve');
  assert.equal(motionStr('0.3s ease-in-out'), '0.3s ease-in-out');
});

test('DESIGN.md never ends a line inside a CSS function (recorded fixtures)', () => {
  const cut = /\b(cubic-bezier|rgba?|hsla?|linear-gradient|radial-gradient|var)\([^)]*$/;
  for (const site of ['dropbox.com', 'mailchimp.com']) {
    const md = toDesignMd(run('fixtures-v6', site));
    assert.equal(md.split('\n').find(l => cut.test(l)), undefined, site);
  }
});

test('no header element: the nav bar is the top row holding three spread controls, inside its painted bar', () => {
  const P = probe();
  P.blocks.ctl.push(link(40, 30, 80, 'Shop'), link(600, 30, 80, 'About'), link(1300, 30, 80, 'Log in'));
  P.blocks.surf.push({ b: [0, 10, 1440, 64], bg: '#fafafa', tag: 'div', i: 1 });
  // a hero headline and its buttons below must not be taken for the header
  P.blocks.text.push({ b: [200, 300, 900, 64], t: 'Big headline', tag: 'h1', s: 0 });
  assert.deepEqual(navBandOf(P), { y: 10, h: 64 });
  const rows = headerOf(P, null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].groups.flatMap(g => g.items).length, 3);
});

test('a header element that slid above the page is replaced by the row the blocks show', () => {
  const P = probe({ structure: { pageBg: '#ffffff', sections: [], nav: { y: -80, h: 80 } } });
  P.blocks.ctl.push(link(40, 20, 80, 'A'), link(600, 20, 80, 'B'), link(1300, 20, 80, 'C'));
  const nb = navBandOf(P);
  assert.ok(nb && nb.y >= 0 && nb.y + nb.h >= 44, JSON.stringify(nb));
});

test('home links: locale and index paths are home; other pages are not', () => {
  const u = 'https://www.acme.com/';
  for (const h of ['/', '/en-us', '/us/en/index.html', '/de.html', 'https://acme.com/homepage', '/it/it.html']) assert.ok(isHomeHref(h, u), h);
  for (const h of ['/pricing', '/pages/gift-guide', 'https://other.com/', '#main']) assert.ok(!isHomeHref(h, u), h);
});

test('logo: a home link drawn by a CSS background image counts; an off-page or nav-item picture does not', () => {
  const P = probe();
  P.blocks.ctl.push({ b: [24, 20, 160, 32], t: 'Acme home', h: '/', tag: 'a' }, link(600, 24, 80, 'Shop'), link(700, 24, 80, 'Deals'));
  P.blocks.media.push({ b: [24, 20, 160, 32], tag: 'bg', src: 'https://acme.com/img/acme-logo.svg', a: 1 });
  // a flavour picture in a closed menu above the page, and a nav-item image linking elsewhere
  P.logos.push({ tag: 'img', x: 30, y: -700, w: 110, h: 150, alt: 'Pineapple', src: 'p.jpg', inHeader: true, named: false, home: false, fills: [] });
  P.logos.push({ tag: 'img', x: 380, y: 30, w: 82, h: 15, alt: 'Gift Guide', src: 'gift-guide-header.png', inHeader: true, named: true, home: false, href: '/pages/gift-guide', fills: [] });
  const lg = pickLogo(P, 'acme.com', 'Acme', navBandOf(P));
  assert.equal(lg.src, 'https://acme.com/img/acme-logo.svg');
  assert.ok(lg.r.includes('links home') && lg.r.includes('in header'));
});

test('logo: a picture labelled with the brand name on the first screen is the logo when no home link shows one', () => {
  const P = probe();
  P.blocks.media.push({ b: [584, 258, 272, 92], tag: 'svg', svg: '<svg aria-label="Acme" viewBox="0 0 272 92"><path d="M0 0h1v1z"/></svg>', a: 0 });
  const lg = pickLogo(P, 'acme.com', 'Acme', null);
  assert.ok(lg && /aria-label="Acme"/.test(lg.svg));
});

test('brand name: a page name such as "Home" is passed over for the site name in the title', () => {
  assert.equal(brandNameOf({ meta: { siteName: 'Home', title: 'Home | LaCroix' } }, 'lacroixwater.com'), 'LaCroix');
});

test('logo colours recorded in the dark pass are repainted in the light theme (Basecamp)', () => {
  const { probe: P } = load('fixtures', 'basecamp.com');
  const map = themeFillMap(P.rendered.svgFill, P.light.svgFill);
  const lg = rethemeLogo(P.logos[0], map);
  assert.notEqual(lg.fills[0][0].toLowerCase(), '#e1e5e8');
  assert.ok(!/#e1e5e8/i.test(lg.svg || ''), 'the fill attributes inside the SVG are repainted too');
  assert.notDeepEqual(run('fixtures', 'basecamp.com').logo.colors, ['#E1E5E8']);
});

test('page background: the lightness that covers most of the page beats a guess from the top screens', () => {
  const V = { root: { bodyBg: null, htmlBg: null }, bg: { main: [['#0f1015', 9]] } };
  assert.equal(backgroundOf(V), '#0F1015');
  assert.equal(backgroundOf(V, [['#FFFFFF', 7000], ['#0F1015', 1000]], 8000), '#FFFFFF');
  // a declared body colour gives way only when the other lightness shows on more than half of the page
  const W = { root: { bodyBg: '#ffffff', htmlBg: null }, bg: { main: [] } };
  assert.equal(backgroundOf(W, [['#000000', 4000], ['#FFFFFF', 3600]], 8000), '#FFFFFF');
  assert.equal(backgroundOf(W, [['#000000', 13000]], 13000), '#000000');
});

test('page cover: the last-painted full-width box shows; full-width photos count for nothing', () => {
  const P = probe({ pageH: 2000 });
  P.blocks.surf.push({ b: [0, 0, 1440, 2000], bg: '#ffffff', i: 1 }, { b: [0, 0, 1440, 1000], bg: '#000000', i: 2 });
  P.blocks.media.push({ b: [0, 1500, 1440, 500], tag: 'img', src: 'x.jpg', i: 3 });
  const c = Object.fromEntries(pageCover(P));
  assert.equal(c['#000000'], 1000);
  assert.equal(c['#FFFFFF'], 500);
});

test('h2 is what section titles look like across the page, not the first screens\' h2 tags', () => {
  const leaf = (kind, size) => ({ t: 'leaf', kind, style: { size, weight: '600', family: 'Inter', lineHeight: 'normal', letterSpacing: 'normal' } });
  const sec = (...ls) => ({ kind: 'content', wire: { tree: { t: 'stack', children: ls } } });
  const scale = { h2: { size: '12px', weight: 500 }, h3: { size: '40px', weight: 600 }, body: { size: '16px' } };
  const out = scaleFromSections(scale, [{ kind: 'hero', wire: { tree: leaf('h1', '64px') } },
    sec(leaf('h2', '48px'), leaf('h3', '24px')), sec(leaf('h2', '48px'), leaf('h3', '24px')), sec({ t: 'card', child: leaf('h2', '48px') }), sec(leaf('h2', '36px'), leaf('h4', '20px'))]);
  assert.equal(out.h2.size, '48px');
  assert.equal(out.h3.size, '24px', 'the next size down inside sections, not a larger tag-based h3');
  assert.equal(scaleFromSections(scale, [sec(leaf('h2', '48px'))]), scale, 'fewer than 3 titled sections: unchanged');
});

test('a white CTA inside an orange border on a white page is an outline button, not the action fill (HubSpot)', () => {
  const { probe: P } = load('fixtures', 'hubspot.com');
  const V = P.rendered;
  const white = rankButtons(V, P.vh, '#FFFFFF').find(b => /Get started free/.test(b.text) && b.border);
  assert.equal(white.filled, false);
  assert.equal(run('fixtures', 'hubspot.com').colors.action, '#FF4800');
});

test('link labels read as shown: the first line, no cut-off copy (HubSpot footer)', () => {
  assert.equal(label('Email Tracking Software\nEmail '), 'Email Tracking Software');
  assert.equal(label('AEO Grader\nopens in a new tab\n'), 'AEO Grader');
  const f = run('fixtures', 'hubspot.com').layout.footer;
  assert.ok(f.groups.flatMap(g => g.links).every(l => !/\n/.test(l)));
});

test('no section stack from the probe: sections are cut from the blocks along band edges and gaps', async () => {
  const { structureOf } = await import('../src/score/structure.js');
  const P = probe({ pageH: 2400 });
  const t = (y, txt, tag = 'p') => ({ b: [200, y, 600, 30], t: txt, tag, s: 0 });
  P.blocks.surf.push({ b: [0, 0, 1440, 1200], bg: '#ffffff', i: 1 }, { b: [0, 1200, 1440, 1200], bg: '#111111', i: 2 });
  P.blocks.text.push(t(200, 'One', 'h2'), t(260, 'a'), t(320, 'b'), t(1400, 'Two', 'h2'), t(1460, 'c'), t(1520, 'd'));
  const L = structureOf(P, { background: '#FFFFFF' });
  const parts = L.sections.filter(s => s.from === 'blocks');
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.map(s => s.background), ['#FFFFFF', '#111111']);
  assert.deepEqual(parts.map(s => s.heading?.text), ['One', 'Two']);
});

test('Dropbox: body stack is the paragraphs\' stack, and an item whose text is its link label is a title', () => {
  const b = run('fixtures-v6', 'dropbox.com');
  assert.equal(b.typography.stacks.body[0], 'Atlas Grotesk Web');
  const items = b.layout.sections.flatMap(s => s.items || []);
  const sol = items.find(i => i.link === 'Solutions');
  assert.ok(sol && sol.title === 'Solutions' && !sol.text);
});
