// Probe v6 wireframes: the logo as drawn, header rows, section layout trees, and what DESIGN.md says about them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { score } from '../src/score/index.js';
import { toDesignMd, writeAll } from '../src/export/index.js';

const dir = new URL('./fixtures-v6/', import.meta.url);
const run = site => { const { url, probe } = JSON.parse(fs.readFileSync(new URL(`${site}.json`, dir), 'utf8')); return score(probe, url); };
const nodes = (n, out = []) => {
  if (!n) return out;
  out.push(n);
  for (const k of [...(n.children || []), ...(n.items || [])]) nodes(k, out);
  for (const k of [n.child, n.front, n.back]) nodes(k, out);
  return out;
};
const allNodes = b => b.layout.sections.flatMap(s => nodes(s.wire?.tree));

test('the logo is the whole home link: mark and wordmark composed where they sit (Dropbox)', () => {
  const b = run('dropbox.com');
  assert.match(b.logo.anatomy, /mark 30x25.*wordmark 93x22/);
  assert.equal((b.logo.svg.match(/<svg/g) || []).length, 3, 'outer svg + mark + wordmark');
  assert.ok(b.logo.width >= 120 && b.logo.height <= 44);
  assert.ok(b.logo.markOnly && /<svg/.test(b.logo.markOnly.svg));
});

test('header rows: announcement bar, then the nav with its left and right groups (Dropbox)', () => {
  const H = run('dropbox.com').layout.header;
  assert.equal(H.length, 2);
  assert.equal(H[0].background, '#deebff');
  const main = H[1];
  const left = main.groups.find(g => g.align === 'left'), right = main.groups.find(g => g.align === 'right');
  assert.equal(left.items[0].kind, 'logo');
  assert.ok(left.items.some(i => i.kind === 'dropdown' && i.text === 'Products'));
  const cta = right.items[right.items.length - 1];
  assert.equal(cta.kind, 'button'); assert.equal(cta.text, 'Get started'); assert.equal(cta.background, '#0061fe');
});

test('screen-reader text and late modals stay out; icon-only links are icons (Mailchimp)', () => {
  const { probe } = JSON.parse(fs.readFileSync(new URL('mailchimp.com.json', dir), 'utf8'));
  assert.ok(!probe.blocks.text.some(t => /Make Mailchimp work for you/.test(t.t)), 'the personalisation modal was hidden');
  const main = run('mailchimp.com').layout.header.at(-1);
  const items = main.groups.flatMap(g => g.items);
  assert.ok(!items.some(i => i.kind === 'link' && i.text === 'Search'));
  assert.ok(items.some(i => i.kind === 'button' && /Start Free Trial/.test(i.text) && i.background === '#ffe01b'));
});

test('cards of one size repeat one template, with their own titles (Mailchimp)', () => {
  const b = run('mailchimp.com');
  const reps = allNodes(b).filter(n => n.t === 'repeat' && n.items[0].t === 'card');
  assert.ok(reps.length >= 1);
  const texts = reps.flatMap(r => r.items.flatMap(c => nodes(c).filter(n => n.t === 'leaf' && n.text).map(n => n.text)));
  assert.ok(texts.includes('Design with ease'));
  assert.ok(allNodes(b).some(n => n.t === 'leaf' && n.kind === 'image' && /^https:\/\//.test(n.src)));
});

test('DESIGN.md places every element and writes the icons it names', async () => {
  const b = run('dropbox.com');
  const md = toDesignMd(b);
  assert.match(md, /- \*\*Header\*\*/);
  assert.match(md, /As drawn: mark 30x25/);
  assert.match(md, /Font files the site serves/);
  assert.match(md, /image \d+x\d+.*: https:\/\/fjord\.dropboxstatic\.com/);
  assert.match(md, /↓\d+px, /);
  assert.ok(!/undefined|NaN|\[object Object\]/.test(md));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-wire-'));
  await writeAll(b, out, { downloadLogo: false });
  assert.ok(fs.existsSync(path.join(out, 'logo-mark.svg')));
  const named = [...md.matchAll(/assets\/icon-\d+\.svg/g)].map(m => m[0]);
  assert.ok(named.length > 0);
  for (const f of new Set(named)) assert.ok(fs.existsSync(path.join(out, f)), f);
  // preview.html: the page reassembled from the measurements, pictures by URL, fonts by @font-face
  const pv = fs.readFileSync(path.join(out, 'preview.html'), 'utf8');
  assert.match(pv, /class="page"/);
  assert.match(pv, /<img src="https:\/\/fjord\.dropboxstatic\.com/);
  assert.match(pv, /@font-face\{font-family:'Sharp Grotesk/);
  assert.match(pv, />Get started</);
  fs.rmSync(out, { recursive: true, force: true });
});
