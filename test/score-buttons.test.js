// The main button from the visible blocks: the most prominent filled call to action of the
// first screens, never a nav row, a cookie button, a chat launcher, an icon or a promo strip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mainButtonOf } from '../src/score/buttons.js';
import { pickLogo, logoBackdrop } from '../src/score/logo.js';

const STYLES = [['Inter', '15px', '600', '#ffffff', 'normal', 'normal', 'none', 'center', 'normal', 'none'], ['Inter', '13px', '400', '#212121', 'normal', 'normal', 'none', 'left', 'normal', 'none']];
const probe = () => ({ url: 'https://acme.com/', vw: 1440, vh: 900, pageH: 3000, v: 8, structure: { pageBg: '#ffffff', sections: [], nav: { y: 0, h: 72 } },
  meta: {}, logos: [], logoGroups: [], blocks: { styles: STYLES, text: [], ctl: [], media: [], surf: [] } });
const btn = (P, b, t, bg, extra = {}) => { P.blocks.ctl.push({ b, t, bg, s: 0, r: '8px', p: '12 24 12 24', tag: 'a', i: P.blocks.ctl.length + 10, ...extra }); P.blocks.text.push({ b: [b[0] + 24, b[1] + 12, b[2] - 48, b[3] - 24], t, s: 0, tag: 'span', a: 1 }); };

test('main button: the big filled hero CTA beats a header pill, a cookie button and a chat launcher', () => {
  const P = probe();
  btn(P, [1240, 16, 110, 40], 'Sign up', '#111111');
  btn(P, [495, 466, 220, 52], 'Try Acme free', '#509ee3');
  btn(P, [1100, 820, 180, 48], 'Accept all cookies', '#000000');
  btn(P, [1350, 820, 60, 60], 'Open chat', '#ff0066');
  const m = mainButtonOf(P, '#FFFFFF');
  assert.equal(m.text, 'Try Acme free');
  assert.equal(m.background, '#509EE3');
  assert.equal(m.textColor, '#FFFFFF');
  assert.equal(m.borderRadius, '8px');
  assert.equal(m.padding, '12px 24px');
});

test('main button: a row of four alike is navigation; a cut 40-character label and an unlabelled icon are not buttons', () => {
  const P = probe();
  for (const [x, t] of [[20, 'NEW'], [120, 'FURNITURE'], [240, 'OUTDOOR'], [360, 'OFFICE']]) btn(P, [x, 136, 90, 40], t, '#737373');
  btn(P, [0, 100, 600, 46], 'FIRST ORDER: 50% OFF & FREE SHIPPING OVE', '#daefc6');
  P.blocks.ctl.push({ b: [700, 300, 48, 48], t: 'Next slide', bg: '#ffffff', tag: 'button', i: 99 });
  assert.equal(mainButtonOf(P, '#FFFFFF'), null);
  btn(P, [143, 529, 300, 52], 'Donate', '#d54400');
  assert.equal(mainButtonOf(P, '#FFFFFF').text, 'Donate');
});

test('main button: a fill the label cannot be read on (an underline layer recorded as the fill) is not the button', () => {
  const P = probe();
  P.blocks.styles.push(['Inter', '15px', '600', '#ffffff', 'normal', 'normal', 'none', 'center', 'normal', 'none']);
  btn(P, [374, 300, 120, 44], 'Lucid Air', '#ffffff', { s: 2 });
  assert.equal(mainButtonOf(P, '#000000'), null);
});

test('logo: the full wordmark beats the monogram in a sticky bar; a big hero picture that does not link home is no logo', () => {
  const P = probe();
  P.logos.push({ tag: 'img', src: 'https://acme.com/r-icon.svg', x: 132, y: 356, w: 42, h: 42, home: true, inHeader: true, named: true, alt: 'Acme logo', fills: [] });
  P.logos.push({ tag: 'img', src: 'https://acme.com/logo-wordmark.svg', x: 563, y: 265, w: 300, h: 76, home: true, inHeader: false, named: true, alt: 'Acme.com - Free things', fills: [] });
  assert.equal(pickLogo(P, 'acme.com', 'Acme', { y: 356, h: 42 }).w, 300);
  const Q = probe();
  Q.logos.push({ tag: 'img', src: 'https://acme.com/lead.jpg', x: 333, y: 228, w: 343, h: 193, home: false, inHeader: true, named: true, alt: 'Acme Labs 100 years', fills: [] });
  Q.meta.ld = [{ logo: 'https://acme.com/logo.svg' }];
  assert.match(pickLogo(Q, 'acme.com', 'Acme', null).r[0], /fallback/);
});

test('logo: a white SVG logo on a dark bar keeps its bar colour and is written on it', () => {
  const logo = { type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#fff" d="M0 0h10v10z"/></svg>', x: 20, y: 20, width: 100, height: 24, colors: ['#FFFFFF'], reasons: [] };
  const out = logoBackdrop(logo, { header: [{ y: 0, height: 64, background: '#14181c' }], bands: [] });
  assert.equal(out.background, '#14181C');
  assert.ok(out.backdrop);
  assert.match(out.svg, /<rect [^>]*fill="#14181C"/);
  const dark = logoBackdrop({ ...logo, colors: ['#111111'] }, { header: [{ y: 0, height: 64, background: '#ffffff' }], bands: [] });
  assert.ok(!dark.backdrop && dark.svg === logo.svg);
});

test('a fill the rendered list says comes from a ::after layer (a hover underline) is no fill: no button, no red nav boxes', async () => {
  const { pseudoFill } = await import('../src/score/wire.js');
  const P = probe();
  btn(P, [113, 66, 101, 34], 'About Canon', '#be000b');
  P.rendered = { buttons: [{ text: 'About Canon', bg: '#be000b', bgVia: '::after', x: 113, y: 66 }] };
  assert.ok(pseudoFill(P, P.blocks.ctl[0]));
  assert.equal(mainButtonOf(P, '#FFFFFF'), null);
});
