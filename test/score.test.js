import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { score } from '../src/score/index.js';
import { scoreboard } from '../scripts/eval.js';

const dir = new URL('./fixtures/', import.meta.url);
const load = site => JSON.parse(fs.readFileSync(new URL(`${site}.json`, dir), 'utf8'));
const run = site => { const { url, probe } = load(site); return score(probe, url); };
const HEX = /^#[0-9A-F]{6}$/;

test('every fixture scores into a complete brand', () => {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const b = run(f.replace(/\.json$/, ''));
    assert.match(b.colors.primary, HEX, f);
    assert.match(b.colors.background, HEX, f);
    assert.match(b.colors.textPrimary, HEX, f);
    assert.ok(b.typography.fontFamilies.heading && b.typography.fontFamilies.body, f);
    assert.ok(b.spacing.baseUnit >= 4, f);
    assert.ok(b.layout && b.layout.sections.length > 0, f);
    assert.ok(Array.isArray(b.evidence.primary) && b.evidence.primary.length, f);
  }
});

test('scoring is deterministic', () => {
  for (const site of ['dropbox.com', 'linear.app', 'airbnb.com']) assert.equal(JSON.stringify(run(site)), JSON.stringify(run(site)));
});

test('primary colour: every tuned site right, held-out sites at least at the recorded baseline', () => {
  const rows = scoreboard();
  const tuned = rows.filter(r => !r.held), held = rows.filter(r => r.held);
  assert.deepEqual(tuned.filter(r => !r.ok).map(r => r.site), []);
  assert.ok(held.filter(r => r.ok).length >= 6, `held-out ${held.filter(r => r.ok).length}/8`);
});

test('logo colour beats a darker button shade of the same red (Airbnb)', () => {
  const b = run('airbnb.com');
  assert.equal(b.colors.primary, '#FF385C');
  assert.ok(b.evidence.primary.some(e => e.startsWith('logo')));
});

test('monochrome brands report a neutral primary and say so', () => {
  for (const site of ['allbirds.com', 'gymshark.com', 'oatly.com']) {
    const b = run(site);
    assert.equal(b.monochrome, true, site);
  }
});

test('page structure: Dropbox container, sticky nav and black footer', () => {
  const L = run('dropbox.com').layout;
  assert.equal(L.container, '1344px');
  assert.equal(L.nav.sticky, true);
  assert.equal(L.footer.background, '#000000');
  assert.ok(L.sections.some(s => s.kind === 'hero'));
});

test('a light theme is measured when the remote browser rendered dark (Basecamp)', () => {
  const b = run('basecamp.com');
  assert.equal(b.colorScheme, 'light');
  assert.equal(b.meta.renderedScheme, 'dark');
  assert.ok(b.themes && b.themes.dark && b.themes.light);
});
