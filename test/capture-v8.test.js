// Probe v8 on recorded captures of pages the v7 probe measured wrong (test/fixtures-v8, live captures of 2026-10-28):
// the header and logo it missed are in the payload now, and the scorer finds them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { score } from '../src/score/index.js';
import { PROBE_VERSION } from '../src/probe/index.js';

const load = d => JSON.parse(fs.readFileSync(new URL(`./fixtures-v8/${d}.json`, import.meta.url), 'utf8'));
const top = (P, y = 150) => P.blocks.text.filter(t => t.b[1] < y && t.b[1] + t.b[3] > 0).map(t => t.t);

test('the recorded payloads are probe v8', () => {
  assert.equal(PROBE_VERSION, 8);
  for (const d of ['nikon.com', 'mercedes-benz.com', 'neon.tech', 'smithsonianmag.com', 'gocardless.com']) assert.equal(load(d).probe.v, 8, d);
});

test('a fixed header inside a 0px-tall overflow box is on screen (nikon.com): its text, nav and home-link logo', () => {
  const { url, meta, probe } = load('nikon.com');
  // v7 reported no text in the top 200px: the overflow box clipped a header that escapes it by position
  assert.ok(top(probe, 200).includes('Business'), top(probe, 200).join(' | '));
  assert.ok(probe.logoGroups.length >= 1);
  const b = score(probe, url, { scrapedo: meta });
  assert.ok(b.layout.header?.length, 'header rows');
  assert.ok(b.logo.reasons.some(r => /links home|in header/.test(r)), b.logo.reasons.join(', '));
});

test('a header drawn by web components (open shadow roots, mercedes-benz.com) is measured', () => {
  const { url, meta, probe } = load('mercedes-benz.com');
  assert.ok(probe.shadowRoots > 10);
  const t = top(probe);
  for (const w of ['Vehicles', 'Design', 'Innovation']) assert.ok(t.includes(w), `${w} in ${t.join(' | ')}`);
  assert.ok(probe.blocks.ctl.some(c => c.b[1] < 150 && c.h && probe.blocks.media.some(m => m.b[0] >= c.b[0] - 2 && m.b[1] >= c.b[1] - 2)), 'the home link with its logo picture');
  const b = score(probe, url, { scrapedo: meta });
  assert.ok(b.layout.header?.length, 'header rows');
  assert.ok(b.logo && (b.logo.svg || b.logo.src), 'a logo');
});

test('display: contents wrappers with overflow: clip no longer hide the page (gocardless.com, a Framer site)', () => {
  const { probe } = load('gocardless.com');
  const t = probe.blocks.text.map(x => x.t);
  // v7: only the header and the footer (47 runs); the hero sits inside 0x0 display: contents boxes that clip
  for (const w of ['The easy way to get paid', 'Get started', 'Contact Sales']) assert.ok(t.some(x => x.includes(w)), `${w} in ${t.join(' | ')}`);
});

test('a word in an inline-block inside a heading stays in the heading (neon.tech)', () => {
  const { probe } = load('neon.tech');
  const h1 = probe.blocks.text.filter(t => t.tag === 'h1');
  assert.equal(h1.length, 1);
  assert.match(h1[0].t, /on Lakebase Postgres\.$/, 'v7: "... on Postgres." plus a separate "Lakebase" run over it');
  assert.ok(!probe.blocks.text.some(t => t.t === 'Lakebase'), 'no stray run');
});

test('a card photo inside its link is a picture, not the link icon (smithsonianmag.com)', () => {
  const { probe } = load('smithsonianmag.com');
  const cards = probe.blocks.ctl.filter(c => c.b[2] > 250 && c.b[3] > 150);
  assert.ok(cards.length >= 3);
  for (const c of cards) assert.equal(c.ic, undefined, `card link at ${c.b} has no icon`);
  const withPhoto = cards.filter(c => probe.blocks.media.some(m => m.a && Math.abs(m.b[0] - c.b[0]) < 4 && Math.abs(m.b[1] - c.b[1]) < 4 && m.src));
  assert.ok(withPhoto.length >= 3, 'their photos are pictures (media, inside a link)');
  // icon-sized pictures still are icons
  assert.ok(probe.blocks.ctl.some(c => c.ic && c.ic[2] <= 64));
});

test('paint layers: the layer key is present only where it differs from plain flow, and sorts behind/over', () => {
  const { probe } = load('nikon.com');
  const all = [...probe.blocks.text, ...probe.blocks.ctl, ...probe.blocks.media, ...probe.blocks.surf];
  assert.ok(all.every(x => x.z === undefined || (Number.isInteger(x.z) && x.z !== 0)));
  assert.ok(all.some(x => x.z), 'some blocks sit in positioned layers');
});
