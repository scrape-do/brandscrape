// An abortable GET with a fetch-like result, over node:http(s). Same behaviour as httpGet in ../scrapedo.js
// (1 MB header limit: Scrape.do passes the target's headers through and some exceed undici's 16 KB; gzip, deflate
// and br bodies), plus an AbortSignal that destroys the socket.
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';

/**
 * @param {string} url
 * @param {{signal?: AbortSignal, timeout?: number, maxHeaderSize?: number}} [o]
 * @returns {Promise<{status: number, headers: {get(k: string): string|null}, text(): Promise<string>}>}
 */
export function get(url, { signal, timeout = 330000, maxHeaderSize = 1 << 20 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const mod = url.startsWith('http:') ? http : https;
    const req = mod.get(url, { maxHeaderSize, headers: { 'accept-encoding': 'gzip, deflate, br' } }, res => {
      const enc = String(res.headers['content-encoding'] || '');
      const body = /\bbr\b/.test(enc) ? res.pipe(zlib.createBrotliDecompress()) : /gzip/.test(enc) ? res.pipe(zlib.createGunzip()) : /deflate/.test(enc) ? res.pipe(zlib.createInflate()) : res;
      /** @type {Buffer[]} */
      const chunks = [];
      body.on('data', c => chunks.push(c));
      body.on('error', reject);
      body.on('end', () => {
        signal?.removeEventListener('abort', onAbort);
        const text = Buffer.concat(chunks).toString('utf8');
        const headers = { get: (/** @type {string} */ k) => { const v = res.headers[String(k).toLowerCase()]; return v == null ? null : [].concat(/** @type {any} */ (v)).join(', '); } };
        resolve({ status: res.statusCode || 0, headers, text: async () => text });
      });
    });
    const onAbort = () => req.destroy(signal?.reason instanceof Error ? signal.reason : new Error('aborted'));
    signal?.addEventListener('abort', onAbort, { once: true });
    req.setTimeout(timeout, () => req.destroy(new Error(`no answer in ${Math.round(timeout / 1000)}s`)));
    req.on('error', e => { signal?.removeEventListener('abort', onAbort); reject(e); });
  });
}
