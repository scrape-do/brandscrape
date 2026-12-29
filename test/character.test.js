// The measured character of a brand: each axis is a threshold over a value brand.json already holds, the value travels
// with the label, and the same brand always gets the same words. Also the brand-name guard the logo scorer relies on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { score } from '../src/index.js';
import { characterOf, cornersOf, contrastOf, colorOf, densityOf, typeScaleOf, elevationOf, typefacesOf } from '../src/score/character.js';
import { nameText, pickLogo } from '../src/score/logo.js';

const load = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));

test('corners: square, soft, rounded and pill from the main button against its height', () => {
  const b = (r, h = '40px') => ({ components: { buttonPrimary: { borderRadius: r, height: h } } });
  assert.equal(cornersOf(b('0px')).label, 'square');
  assert.equal(cornersOf(b('4px')).label, 'soft');
  assert.equal(cornersOf(b('12px')).label, 'rounded');
  assert.equal(cornersOf(b('20px')).label, 'pill');
  assert.equal(cornersOf(b('9999px')).px, 9999);
  assert.equal(cornersOf(b('50%')).label, 'pill');
  assert.equal(cornersOf({ components: {}, radius: { scale: ['8px'] } }).from, 'radius.scale');
  assert.equal(cornersOf({ components: {} }), null);
});

test('contrast, colour, density, type scale, elevation and typefaces read the values they name', () => {
  assert.deepEqual(contrastOf({ textPrimary: '#111111', background: '#FFFFFF' }).label, 'high');
  assert.equal(contrastOf({ textPrimary: '#777777', background: '#FFFFFF' }).label, 'low');
  assert.equal(contrastOf({ textPrimary: null, background: '#FFFFFF' }), null);

  assert.equal(colorOf({ colors: { primary: '#0061FE' } }).label, 'vivid');
  assert.equal(colorOf({ colors: { primary: '#0061FE' } }).temperature, 'cool');
  assert.equal(colorOf({ colors: { primary: '#E4572E' } }).temperature, 'warm');
  assert.equal(colorOf({ monochrome: true, colors: { primary: '#111111' } }).label, 'neutral');

  assert.equal(densityOf({ sectionPadding: '120px' }).label, 'airy');
  assert.equal(densityOf({ sectionPadding: '64px' }).label, 'balanced');
  assert.equal(densityOf({ sectionPadding: '32px' }).label, 'compact');
  assert.equal(densityOf({}), null);

  const ts = (h1, body) => ({ scale: { h1: { size: h1 }, body: { size: body } } });
  assert.equal(typeScaleOf(ts('72px', '16px')).label, 'dramatic');
  assert.equal(typeScaleOf(ts('48px', '16px')).label, 'moderate');
  assert.equal(typeScaleOf(ts('32px', '16px')).label, 'restrained');

  assert.equal(elevationOf({ shadows: [], components: {} }).label, 'flat');
  assert.equal(elevationOf({ shadows: ['a'], components: {} }).label, 'subtle');
  assert.equal(elevationOf({ shadows: ['a', 'b'], components: {} }).label, 'layered');

  assert.equal(typefacesOf({ generics: { heading: 'serif', body: 'sans-serif' } }).label, 'serif headings');
  assert.equal(typefacesOf({ generics: { heading: 'sans-serif', body: 'sans-serif' } }).label, 'sans-serif');
  assert.equal(typefacesOf({}), null);
});

test('score() adds a character with a summary, and the same probe gives the same words', () => {
  for (const site of ['dropbox.com', 'linear.app', 'airbnb.com']) {
    const rec = load(`./fixtures/${site}.json`);
    const run = () => { const o = score(rec.probe, { url: rec.url, meta: rec.meta }); return (o.brand || o).character; };
    const c = run();
    assert.ok(c && typeof c.summary === 'string' && c.summary.length > 10, `${site}: ${c?.summary}`);
    assert.deepEqual(run(), c, `${site} is deterministic`);
    assert.deepEqual(characterOf((score(rec.probe, { url: rec.url, meta: rec.meta }).brand) || score(rec.probe, { url: rec.url, meta: rec.meta })), c);
  }
});

test('brand names from JSON-LD objects or arrays never crash the logo scorer', () => {
  assert.equal(nameText('  Brooks Running '), 'Brooks Running');
  assert.equal(nameText({ '@value': 'Brooks Running' }), 'Brooks Running');
  assert.equal(nameText(['', { name: 'Brooks Running' }]), 'Brooks Running');
  assert.equal(nameText(42), '42');
  assert.equal(nameText(null), '');
  const P = { url: 'https://brooksrunning.com/', vw: 1440, vh: 900, logos: [], logoGroups: [], meta: {} };
  for (const name of [{ name: 'Brooks Running' }, ['Brooks Running'], 7, null]) assert.doesNotThrow(() => pickLogo(P, 'brooksrunning.com', name, null));
});
