// Network-facing parts with stubbed fetch: the Scrape.do client, the static fallback, the AI judge, the CLI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runProbe } from '../src/scrapedo.js';
import { staticProbe } from '../src/static.js';
import { score } from '../src/score/index.js';
import { judge } from '../src/ai/index.js';
import { askModel, DEFAULT_MODEL } from '../src/ai/provider.js';

const reply = (status, body, cost = '5') => ({ status, headers: new Map([['scrape.do-request-cost', cost]]), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const stubFetch = replies => { const calls = []; const f = async url => { calls.push(String(url)); return replies.shift(); }; f.calls = calls; return f; };

test('runProbe retries with super when the API asks, and parses actionResults', async () => {
  const fetch = stubFetch([
    reply(400, 'This domain requires super=true. Please add super=true parameter to your request.', null),
    reply(200, { statusCode: 200, actionResults: [{ action: 'Wait', success: true }, { action: 'Execute', success: true, response: { v: 5, url: 'https://x.test/' } }] }, '25'),
  ]);
  const r = await runProbe('https://x.test/', { token: 't', fetch });
  assert.equal(r.probe.v, 5);
  assert.equal(r.meta.super, true);
  assert.equal(r.meta.cost, 25);
  assert.match(fetch.calls[0], /blockResources=false/);
  assert.match(fetch.calls[1], /super=true/);
});

test('runProbe reports a dropped browser and hands back the HTML', async () => {
  const fetch = stubFetch([reply(200, { statusCode: 200, networkRequests: [], content: '<html><title>x</title></html>' }, '10')]);
  const r = await runProbe('https://x.test/', { token: 't', fetch });
  assert.equal(r.probe, null);
  assert.equal(r.meta.dropped, true);
  assert.match(r.html, /<title>x<\/title>/);
});

test('runProbe surfaces a refused domain as an error', async () => {
  const fetch = stubFetch([reply(400, { StatusCode: 400, Message: ['The target URL is not allowed for scraping.'] }, null)]);
  const r = await runProbe('https://x.test/', { token: 't', fetch });
  assert.equal(r.probe, null);
  assert.match(r.meta.error, /not allowed/);
});

test('static fallback reads brand colours, fonts, logo and variables from HTML + CSS', async () => {
  const html = `<html><head><title>Acme | Rockets</title><meta property="og:site_name" content="Acme">
    <link rel="stylesheet" href="/main.css"><style>:root{--brand-primary:#E4572E}</style></head>
    <body><header><a href="/" class="logo"><svg viewBox="0 0 10 10"><title>Acme</title><path fill="#E4572E" d="M0 0h10v10H0z"/></svg></a></header>
    <h1>Rockets for everyone</h1><a class="btn btn-primary" href="/start">Start</a></body></html>`;
  const css = `body{background:#FFFDF8;color:#1B1B1B;font-family:"Acme Sans",Arial,sans-serif}
    h1{font-family:"Acme Display",serif;font-size:56px;font-weight:700}
    .btn-primary{background-color:var(--brand-primary);color:#fff;border-radius:999px;padding:12px 24px}
    @font-face{font-family:"Acme Sans";src:url(/f/acme-sans.woff2) format("woff2")}`;
  const fetch = async () => ({ ok: true, text: async () => css });
  const p = await staticProbe(html, 'https://acme.test/', { fetch });
  const b = score(p, 'https://acme.test/', { source: 'static' });
  assert.equal(b.colors.primary, '#E4572E');
  assert.equal(b.colors.background, '#FFFDF8');
  assert.equal(b.typography.fontFamilies.heading, 'Acme Display');
  assert.equal(b.typography.fontSources.body, 'self-hosted');
  assert.equal(b.logo.type, 'svg');
  assert.equal(b.brandName, 'Acme');
  assert.equal(b.layout, null);
  assert.equal(b.meta.source, 'static');
});

const brand = () => { const { url, probe } = JSON.parse(fs.readFileSync(new URL('./fixtures/lego.com.json', import.meta.url), 'utf8')); return score(probe, url); };

test('judge applies a confident pick of another measured candidate and records it', async () => {
  const b = brand();
  const ask = async ({ candidates }) => ({ stop: 'end_turn', usage: { input_tokens: 900, output_tokens: 60 }, verdict: {
    personality: { tone: 'playful', energy: 'high', audience: 'families and fans', voice: 'Warm and upbeat.' },
    primary: { choice: candidates.findIndex(c => c.hex.toUpperCase() === '#E3000B' || /logo/.test(c.label)), confidence: 'high', reason: 'The logo red is the identity colour.' } } });
  const j = await judge(b, { ask });
  assert.equal(j.personality.tone, 'playful');
  assert.equal(j.personality.source, 'model');
  assert.notEqual(j.colors.primary, b.colors.primary);
  assert.equal(j.colors.primaryMeasured, b.colors.primary);
  assert.deepEqual(j.meta.ai.changed, ['colors.primary']);
  assert.equal(b.colors.primaryMeasured, undefined, 'the input brand is not mutated');
});

test('judge keeps the measured primary on low confidence and on refusal', async () => {
  const b = brand();
  const low = await judge(b, { ask: async () => ({ stop: 'end_turn', usage: null, verdict: { personality: { tone: 'bold', energy: 'high', audience: 'x', voice: 'y' }, primary: { choice: 1, confidence: 'low', reason: 'unsure' } } }) });
  assert.equal(low.colors.primary, b.colors.primary);
  const refused = await judge(b, { ask: async () => ({ stop: 'refusal', usage: null, verdict: null, error: 'refused' }) });
  assert.equal(refused.colors.primary, b.colors.primary);
  assert.equal(refused.personality, null);
  assert.equal(refused.meta.ai.stop, 'refusal');
});

test('the --ai provider sends a low-effort structured request with the default model and reads parsed_output', async () => {
  let sent;
  const client = { messages: { parse: async req => { sent = req; return { stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, parsed_output: { ok: true } }; } } };
  const r = await askModel({ facts: 'f', candidates: [{ hex: '#000000', label: 'x' }] }, { client });
  assert.equal(sent.model, DEFAULT_MODEL);
  assert.equal(sent.output_config.effort, 'low');
  assert.ok(sent.output_config.format);
  assert.deepEqual(r.verdict, { ok: true });
});

test('CLI writes every output from a recorded probe', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'brandscrape-cli-'));
  const bin = new URL('../bin/brandscrape.js', import.meta.url);
  const fixture = new URL('./fixtures/notion.com.json', import.meta.url);
  const stdout = execFileSync(process.execPath, [bin.pathname.replace(/^\/([A-Z]:)/, '$1'), '--from-probe', fixture.pathname.replace(/^\/([A-Z]:)/, '$1'), '--out', out], { encoding: 'utf8' });
  assert.match(stdout, /Notion/);
  for (const f of ['brand.json', 'tokens.json', 'DESIGN.md', 'brand.css', 'guide.html']) assert.ok(fs.existsSync(path.join(out, f)), f);
  fs.rmSync(out, { recursive: true, force: true });
});
