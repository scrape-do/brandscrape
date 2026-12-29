import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { score } from '../src/score/index.js';
import { toDtcg, toDesignMd, toCss, toHtml, writeAll } from '../src/export/index.js';

const fixture = site => { const { url, probe } = JSON.parse(fs.readFileSync(new URL(`./fixtures/${site}.json`, import.meta.url), 'utf8')); return score(probe, url); };
const SITES = ['dropbox.com', 'linear.app', 'mailchimp.com', 'basecamp.com'];

function walkTokens(node, fn, p = []) {
  if (node && typeof node === 'object' && '$value' in node) return fn(node, p.join('.'));
  for (const [k, v] of Object.entries(node || {})) if (!k.startsWith('$') && v && typeof v === 'object') walkTokens(v, fn, [...p, k]);
}

test('tokens.json follows the DTCG 2025.10 value shapes', () => {
  for (const site of SITES) {
    let n = 0;
    walkTokens(toDtcg(fixture(site)), (t, name) => {
      n++;
      assert.ok(t.$type, `${site} ${name} has no $type`);
      if (t.$type === 'color') {
        assert.equal(t.$value.colorSpace, 'srgb', name);
        assert.equal(t.$value.components.length, 3, name);
        assert.ok(t.$value.components.every(x => x >= 0 && x <= 1), name);
        assert.match(t.$value.hex, /^#[0-9a-f]{6}$/, name);
      }
      if (t.$type === 'dimension') { assert.equal(typeof t.$value.value, 'number', name); assert.match(t.$value.unit, /^(px|rem)$/, name); }
      if (t.$type === 'typography') {
        assert.equal(typeof t.$value.fontSize.value, 'number', name);
        if ('lineHeight' in t.$value) assert.equal(typeof t.$value.lineHeight, 'number', name);
      }
      if (t.$type === 'fontFamily') assert.ok(Array.isArray(t.$value) || typeof t.$value === 'string', name);
    });
    assert.ok(n > 20, `${site}: only ${n} tokens`);
  }
});

test('DESIGN.md has the front matter, the sections in the spec order, and no unfilled values', () => {
  const ORDER = ['Overview', 'Colors', 'Typography', 'Layout', 'Elevation & Depth', 'Shapes', 'Components', "Do's and Don'ts"];
  for (const site of SITES) {
    const md = toDesignMd(fixture(site));
    assert.ok(md.startsWith('---\nversion: alpha\n'), site);
    const heads = [...md.matchAll(/^## (.+)$/gm)].map(m => m[1]).filter(h => ORDER.includes(h));
    assert.deepEqual(heads, ORDER, site);
    assert.ok(md.includes('## Page structure'), site);
    assert.doesNotMatch(md, /\bundefined\b|: null\b|NaN/, site);
  }
});

test('brand.css and guide.html render without holes', () => {
  const b = fixture('dropbox.com');
  const css = toCss(b);
  assert.match(css, /--brand-color-primary: #0061FE;/);
  assert.doesNotMatch(css, /undefined|null/);
  const html = toHtml(b);
  assert.match(html, /<title>Dropbox brand guideline<\/title>/);
  assert.doesNotMatch(html, /\bundefined\b/);
});

test('writeAll writes the six outputs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brandscrape-'));
  const b = fixture('linear.app');
  b.logo = { ...b.logo, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#5E6AD2"/></svg>' };
  await writeAll(b, dir, { downloadLogo: false });
  assert.deepEqual(fs.readdirSync(dir).sort(), ['DESIGN.md', 'brand.css', 'brand.json', 'guide.html', 'logo.svg', 'tokens.json']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'brand.json'), 'utf8')).logo.file, 'logo.svg');
  fs.rmSync(dir, { recursive: true, force: true });
});
