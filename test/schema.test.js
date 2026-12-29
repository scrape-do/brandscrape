// The JSON contracts: schema/probe.schema.json and schema/brand.schema.json against real payloads and outputs.
// Fixtures are v6 probes, schema-samples/ holds a v7 capture (dev set), and a static brand is built from inline HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { score, staticProbe } from '../src/index.js';

const load = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const brandSchema = load('../schema/brand.schema.json');
const probeSchema = load('../schema/probe.schema.json');
const validBrand = ajv.compile(brandSchema);
const validProbe = ajv.compile(probeSchema);
const why = v => (v.errors || []).slice(0, 5).map(e => `${e.instancePath} ${e.message}`).join('; ');

const captures = [
  ...['fixtures', 'fixtures-v6', 'schema-samples'].flatMap(d => fs.readdirSync(new URL(`./${d}/`, import.meta.url)).filter(f => f.endsWith('.json')).map(f => ({ name: `${d}/${f}`, ...load(`./${d}/${f}`) }))),
];

test('schemas are draft 2020-12 with versioned ids', () => {
  for (const s of [brandSchema, probeSchema]) {
    assert.equal(s.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.match(s.$id, /\/brandscrape\/(brand|probe)\/\d+\.json$/);
  }
});

test('every recorded probe matches the probe schema (v6 fixtures, v7 sample)', () => {
  assert.ok(captures.length >= 22, `${captures.length} captures`);
  assert.ok(captures.some(c => c.probe.v === 7), 'a v7 payload is covered');
  for (const c of captures) assert.ok(validProbe(c.probe), `${c.name}: ${why(validProbe)}`);
});

test('a partial probe is valid, and a probe without its measurements is not', () => {
  assert.ok(validProbe({ v: 7, partial: true, url: 'https://x.test/', warnings: [], errors: [{ phase: 'fatal', error: 'x is not a function' }], timing: { total: 40 } }), why(validProbe));
  const { probe } = captures.find(c => c.probe.v === 7);
  const { rendered, ...noRendered } = probe;
  assert.equal(validProbe(noRendered), false);
  assert.equal(validProbe({ ...probe, warnings: [{ msg: 'no code' }] }), false);
});

test('every fixture scores to a brand.json that matches the brand schema', () => {
  for (const c of captures) {
    const b = score(c.probe, { url: c.url, meta: c.meta });
    assert.ok(validBrand(b), `${c.name}: ${why(validBrand)}`);
  }
});

test('a static-fallback brand (no layout) matches the brand schema', async () => {
  const html = `<html><head><title>Acme | Rockets</title><meta property="og:site_name" content="Acme">
    <style>:root{--brand-primary:#E4572E}body{background:#FFFDF8;color:#1B1B1B;font-family:"Acme Sans",Arial}
    .btn-primary{background-color:var(--brand-primary);color:#fff;border-radius:999px;padding:12px 24px}</style></head>
    <body><header><a href="/" class="logo"><svg viewBox="0 0 10 10"><title>Acme</title><path fill="#E4572E" d="M0 0h10v10H0z"/></svg></a></header>
    <h1>Rockets for everyone</h1><a class="btn btn-primary" href="/start">Start</a></body></html>`;
  const p = await staticProbe(html, 'https://acme.test/', { fetch: async () => ({ ok: false }) });
  assert.ok(validProbe(p), why(validProbe));
  const b = score(p, { url: 'https://acme.test/', warnings: [{ code: 'static', msg: 'test' }] });
  assert.equal(b.layout, null);
  assert.ok(validBrand(b), why(validBrand));
});

test('the brand schema rejects what consumers could not use', () => {
  const c = captures[0];
  const b = score(c.probe, { url: c.url, meta: c.meta });
  assert.equal(validBrand({ ...b, colors: { ...b.colors, primary: null } }), false, 'primary is required and a colour');
  assert.equal(validBrand({ ...b, palette: [{ hex: 'NULL', weight: 1, neutral: false }] }), false, 'a palette entry must be a colour');
  assert.equal(validBrand({ ...b, meta: { ...b.meta, source: 'model' } }), false);
  const { colors, ...noColors } = b;
  assert.equal(validBrand(noColors), false);
  assert.ok(validBrand({ ...b, someNewField: 1 }), 'additive fields are allowed within a contract version');
});
