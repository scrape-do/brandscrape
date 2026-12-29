#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { brandscrape, score, writeAll, isBrandscrapeError, VERSION } from '../src/index.js';

const HELP = `brandscrape ${VERSION}: turn a website into a brand guideline

Usage
  brandscrape <url> [more urls] [options]
  brandscrape --from-probe probe.json [--out dir]

Options
  --out <dir>          output folder (default: ./brandscrape/<domain>)
  --token <token>      Scrape.do token (default: $SCRAPEDO_TOKEN or $SCRAPE_DO_TOKEN)
  --static             skip the browser: HTML + CSS only (1 credit instead of 5, no page structure)
  --super              use Scrape.do's residential proxies
  --geo <cc>           country code for the request (e.g. us, de)
  --screenshot         also save a full-page screenshot.png
  --timeout <seconds>  give up on a URL after this long (all retries included)
  --no-fallback        fail instead of analysing the HTML when no browser result comes back
  --ai                 add tone, audience and a brand-colour judgement with Claude ($ANTHROPIC_API_KEY)
  --json               print brand.json to stdout instead of a summary
  --save-probe         also save the raw probe.json (replay later with --from-probe)
  -h, --help           this help

Writes brand.json, tokens.json (W3C DTCG), DESIGN.md, brand.css, guide.html, preview.html, the logo and assets/.
Exit status: 0 every URL done, 1 a URL failed (its error code is printed), 2 bad usage.`;

class Usage extends Error {}

function args(argv) {
  const o = { urls: [] };
  const val = (i, flag) => { if (i >= argv.length || argv[i].startsWith('--')) throw new Usage(`${flag} needs a value`); return argv[i]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--out') o.out = val(++i, a);
    else if (a === '--token') o.token = val(++i, a);
    else if (a === '--geo') o.geoCode = val(++i, a);
    else if (a === '--from-probe') o.fromProbe = val(++i, a);
    else if (a === '--timeout') { const s = Number(val(++i, a)); if (!(s > 0)) throw new Usage('--timeout takes seconds, e.g. --timeout 180'); o.timeout = Math.round(s * 1000); }
    else if (a === '--static') o.static = true;
    else if (a === '--super') o.superProxy = true;
    else if (a === '--screenshot') o.screenshot = 'full';
    else if (a === '--no-fallback') o.fallback = 'none';
    else if (a === '--ai') o.ai = {};
    else if (a === '--json') o.json = true;
    else if (a === '--save-probe') o.saveProbe = true;
    else if (a.startsWith('-')) throw new Usage(`unknown option ${a}`);
    else o.urls.push(a);
  }
  return o;
}

function summary(b, dir) {
  const c = b.colors, t = b.typography.fontFamilies, L = b.layout;
  const line = (k, v) => console.log(`  ${k.padEnd(11)} ${v}`);
  console.log(`\n${b.brandName}  (${b.url})`);
  line('colours', `primary ${c.primary}${c.secondary ? ` · secondary ${c.secondary}` : ''}${c.accent ? ` · accent ${c.accent}` : ''} · background ${c.background} · text ${c.textPrimary}${b.monochrome ? ' · monochrome' : ''}`);
  line('fonts', `${t.heading}${t.body !== t.heading ? ` / ${t.body}` : ''}${t.mono ? ` / ${t.mono}` : ''}`);
  if (L) line('layout', `container ${L.container || '?'} · ${L.sections.length} sections · nav ${L.nav ? L.nav.height : '-'} · footer ${L.footer ? L.footer.columns + ' cols' : '-'}`);
  line('logo', b.logo ? `${b.logo.type}${b.logo.reasons?.length ? ` (${b.logo.reasons.join(', ')})` : ''}` : 'not found');
  const credits = b.meta.scrapedo?.credits || b.meta.scrapedo?.cost;
  line('source', `${b.meta.source}${credits ? ` · ${credits} credits` : ''}${b.meta.lightPass ? ' · light theme re-measured' : ''}`);
  // capture problems are said out loud: the guideline may describe a gate, another site or one screen of an app
  for (const w of b.meta.warnings || []) line('warning', `${w.code}${w.msg ? ': ' + w.msg : ''}`);
  if (dir) line('written', dir);
}

async function main() {
  const o = args(process.argv.slice(2));
  if (o.help || (!o.urls.length && !o.fromProbe)) { console.log(HELP); process.exit(o.help ? 0 : 2); }
  if (o.fromProbe) {
    const j = JSON.parse(fs.readFileSync(o.fromProbe, 'utf8'));
    const probe = j.probe || j;
    // a saved capture is {url, meta, probe}; a bare probe is the payload itself
    const b = score(probe, { url: j.url || probe.url, meta: j.meta || null });
    if (o.json) { console.log(JSON.stringify(b, null, 2)); return; }
    const dir = o.out || path.join('brandscrape', new URL(b.url).hostname.replace(/^www\./, ''));
    await writeAll(b, dir, { downloadLogo: false });
    summary(b, dir);
    return;
  }
  let failed = 0;
  for (const url of o.urls) {
    try {
      const { brand, probe, screenshot } = await brandscrape(url, o);
      if (o.json) { console.log(JSON.stringify(brand, null, 2)); continue; }
      const dir = o.out && o.urls.length === 1 ? o.out : path.join(o.out || 'brandscrape', new URL(brand.url).hostname.replace(/^www\./, ''));
      await writeAll(brand, dir);
      if (screenshot) fs.writeFileSync(path.join(dir, 'screenshot.png'), Buffer.from(screenshot, 'base64'));
      if (o.saveProbe) fs.writeFileSync(path.join(dir, 'probe.json'), JSON.stringify({ url: brand.url, meta: brand.meta.scrapedo, probe }));
      summary(brand, dir);
    } catch (e) {
      failed++;
      console.error(`\n${url}: ${isBrandscrapeError(e) ? `${e.code}${e.retryable ? ' (retryable)' : ''}: ` : ''}${e.message}`);
      if (isBrandscrapeError(e) && ['TOKEN_MISSING', 'AUTH_FAILED'].includes(e.code)) break; // every other URL would fail the same way
    }
  }
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error(e.message); process.exit(e instanceof Usage ? 2 : 1); });
