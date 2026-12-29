import fs from 'node:fs';
import zlib from 'node:zlib';

/** @type {Record<string, string>} */
const cached = {};

/**
 * The compaction every form of the probe gets: line comments and indentation are stripped, and a line ending in
 * `;`, `{` or `,` is joined to the next (after those three a newline never changes the meaning). Nothing else is
 * rewritten.
 * @param {string[]} lines
 */
const compact = lines => lines
  .map(line => line.replace(/^\s+/, ''))
  .filter(line => line && !line.startsWith('//'))
  .map(line => line.replace(/\s+\/\/ [^'"`]*$/, ''))
  // a line still holding a ` // ` comment must keep its newline, or the comment would swallow the next line
  .map(line => line + (/[;{,]$/.test(line) && !/\s\/\/\s/.test(line) ? '' : '\n'))
  .join('')
  .replace(/\n$/, '');

/**
 * The reduced probe's lines: what lies between a `// @lite-cut` line and the next `// @lite-end` is left out, and a
 * `//lite: <code>` line (a comment, so never part of the full probe) becomes `<code>`.
 * @param {string[]} lines
 */
const liteLines = lines => {
  const out = [];
  let cut = false;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('// @lite-cut')) { cut = true; continue; }
    if (t.startsWith('// @lite-end')) { cut = false; continue; }
    if (cut) continue;
    out.push(t.startsWith('//lite: ') ? t.slice(8) : line);
  }
  if (cut) throw new Error('probe source: a // @lite-cut without its // @lite-end');
  return out;
};

/**
 * @param {'full'|'lite'} variant
 * @returns {string}
 */
function compacted(variant) {
  if (!cached[variant]) {
    const lines = fs.readFileSync(new URL('./browser.js', import.meta.url), 'utf8').split(/\r?\n/);
    cached[variant] = compact(variant === 'lite' ? liteLines(lines) : lines);
  }
  return cached[variant];
}

/**
 * The in-page probe as one JavaScript expression (an async IIFE), compacted (see `compact` above).
 * @param {{url?: string, width?: number, budget?: number}} [cfg] handed to the probe: the URL that was asked for
 *   (to report a redirect), the requested viewport width (to report a narrower one) and the time budget in ms.
 * @param {'full'|'lite'} [variant] `lite` is the reduced probe for pages whose Content Security Policy blocks the
 *   compressed one (no `'unsafe-eval'`): it leaves out the page structure and the visible blocks so that it fits
 *   in the request URL uncompressed. Everything it does return is measured exactly as by the full probe.
 * @returns {string}
 */
export function probeSource(cfg, variant = 'full') {
  const src = compacted(variant === 'lite' ? 'lite' : 'full');
  if (!cfg) return src;
  // the probe ends with `})()`: pass the config as its argument
  return src.replace(/\}\)\(\)\s*$/, `})(${JSON.stringify(cfg)})`);
}

/**
 * What the loader returns instead of a probe payload when the page refuses to run it: `loader: 'csp'` when the
 * page's Content Security Policy blocks evaluating the unpacked probe (no `'unsafe-eval'`, or Trusted Types),
 * `loader: 'error'` when the browser could not unpack it at all, `loader: 'navigated'` when the probe failed after the
 * page replaced or left its document.
 * @typedef {{loader: 'csp'|'error'|'navigated', error: string}} LoaderMarker
 */

/**
 * The probe gzip-compressed (base64url) inside a small loader expression: the loader unpacks it with
 * DecompressionStream and evaluates it, and resolves to the probe payload. Where the page's Content Security Policy
 * forbids evaluating a string, the loader resolves to `{loader: 'csp', error}` instead (see LoaderMarker); the
 * client then runs the reduced probe (probeSource(cfg, 'lite')) uncompressed.
 * About a third of the plain probe's size in the request URL, and URL-safe as it is (base64url).
 * @param {{url?: string, width?: number, budget?: number}} [cfg]
 * @returns {string}
 */
export function packedProbe(cfg) {
  return packScript(probeSource(cfg));
}

/**
 * Any script expression inside the loader (packedProbe is packScript(probeSource(cfg))).
 * @param {string} src a JavaScript expression; the loader resolves to its (awaited) value
 * @returns {string}
 */
export function packScript(src) {
  const b64 = zlib.gzipSync(Buffer.from(src, 'utf8'), { level: 9 }).toString('base64url');
  return LOADER.replace('@P@', () => b64);
}

// The loader. The unpacked probe is evaluated with an indirect eval (global scope, as the Execute action itself
// runs); the probe catches its own errors, so an exception here is the loader's: an EvalError (or a Trusted Types
// TypeError) means the page's CSP refused the string, anything else a browser that cannot unpack. Unpacking takes a
// few awaits, so the loader first waits (up to 3 s) for a document element, and when the probe rejects after the
// page replaced or left its document, it says the page navigated (the client then measures again after a longer
// wait, as it does when the browser reports a destroyed context).
const LOADER = '(async()=>{const m=(k,e)=>({loader:k,error:String(e&&e.message||e).slice(0,300)});let t;'
  + 'try{const s=atob("@P@".replace(/-/g,"+").replace(/_/g,"/"));const b=new Uint8Array(s.length);'
  + 'for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);'
  + 't=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text()}catch(e){return m("error",e)}'
  + 'for(let k=0;k<30&&!document.documentElement;k++)await new Promise(r=>setTimeout(r,100));'
  + 'const d=document,u=location.href;'
  + 'let p;try{p=(0,eval)(t)}catch(e){return m(e instanceof EvalError||/unsafe-eval|Content Security Policy|TrustedScript|Trusted Type/i.test(e&&e.message)?"csp":"error",e)}'
  + 'try{return await p}catch(e){if(document!==d||!document.documentElement||location.href!==u)return m("navigated",e);throw e}})()';

export const PROBE_VERSION = 8;

/**
 * Scrape.do's request cap, measured on 2026-12-22 against api.scrape.do from node:https on fresh connections: a
 * request URL of 64,372 characters is accepted, 64,373 is refused (431 Request Header Fields Too Large; longer ones
 * 414). The cap counts the whole request head (request line plus headers: an extra 8,000-byte header lowered the URL
 * cap by the same amount), so it moves with the headers a client sends.
 */
export const MEASURED_URL_CAP = 64372;

/** The client's ceiling for a request URL: the measured cap less about 7% for headers and drift. */
export const MAX_REQUEST_URL = 60000;
