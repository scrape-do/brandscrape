import fs from 'node:fs';
import path from 'node:path';
import { toDesignMd } from './designmd.js';
import { toDtcg } from './dtcg.js';
import { toCss } from './css.js';
import { toHtml } from './html.js';
import { iconAssets } from './wiremd.js';
import { toPreview } from './preview.js';

export { toDesignMd, toDtcg, toCss, toHtml, toPreview };

/**
 * Write every output for a brand into a folder: brand.json, tokens.json, DESIGN.md, brand.css, guide.html, logo.*,
 * logo-mark.svg (the mark alone, when the logo is a mark + wordmark), assets/icon-N.svg (the icons DESIGN.md names)
 * and preview.html (the page reassembled from the measurements, browser probes only)
 * @param {object} brand Brand from score()
 * @param {string} dir
 * @param {{fetch?: typeof fetch, downloadLogo?: boolean}} [opts]
 * @returns {Promise<string[]>} written file paths
 */
export async function writeAll(brand, dir, opts = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  const put = (name, data) => { const p = path.join(dir, name); fs.writeFileSync(p, data); files.push(p); };
  let logoFile = null;
  if (brand.logo?.svg) { put('logo.svg', brand.logo.svg); logoFile = 'logo.svg'; }
  // the logo bytes the page fetched (probe v8 logo.data): written as they are, no download
  else if (brand.logo?.data && /^data:image\/(png|jpe?g|webp|gif|x-icon|vnd\.microsoft\.icon);base64,/i.test(brand.logo.data)) {
    const m = /^data:image\/([a-z.+-]+);base64,(.*)$/is.exec(brand.logo.data);
    const ext = /jpe?g/.test(m[1]) ? 'jpg' : /icon/.test(m[1]) ? 'ico' : m[1];
    put(`logo.${ext}`, Buffer.from(m[2], 'base64')); logoFile = `logo.${ext}`;
  }
  else if (brand.logo?.src && opts.downloadLogo !== false) {
    try {
      const res = await (opts.fetch || fetch)(brand.logo.src);
      const type = res.headers.get('content-type') || '';
      const ext = /svg/.test(type) ? 'svg' : /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : /jpe?g/.test(type) ? 'jpg' : /ico/.test(type) ? 'ico' : null;
      if (res.ok && ext) { put(`logo.${ext}`, Buffer.from(await res.arrayBuffer())); logoFile = `logo.${ext}`; }
    } catch { /* the logo URL stays in brand.json */ }
  }
  if (brand.logo?.markOnly?.svg) put('logo-mark.svg', brand.logo.markOnly.svg);
  const icons = iconAssets(brand);
  if (icons.size) fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  for (const [svg, name] of icons) put(name, /^<svg[^>]*\sxmlns=/.test(svg) ? svg : svg.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"'));
  const b = logoFile ? { ...brand, logo: { ...brand.logo, file: logoFile } } : brand;
  put('brand.json', JSON.stringify(b, null, 2));
  put('tokens.json', JSON.stringify(toDtcg(b), null, 2));
  put('DESIGN.md', toDesignMd(b));
  put('brand.css', toCss(b));
  put('guide.html', toHtml(b));
  const preview = toPreview(b);
  if (preview) put('preview.html', preview);
  return files;
}
