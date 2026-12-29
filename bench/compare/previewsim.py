"""preview.html vs the live first screen: render both first screens and measure how alike they are.

  python -P bench/compare/previewsim.py --caps <capture dir> --outputs <outputs dir> --out <result.json>
      [--shots <dir for the PNGs>] [--only a.com,b.com] [--conc 6]

Live first screen: the capture's own full-page screenshot (same visit as the measurements), scaled to 1440 px wide,
top 900 px. Preview first screen: <outputs>/<domain>/preview.html rendered the way a person opening it would see it
(the "fair renderer", also used for the eye-check cards):
  - Playwright Chromium, viewport 1440x900, scale 1, locale en-US;
  - the user agent of desktop Chrome 141 on Windows, not "HeadlessChrome" (image CDNs refuse the headless one: a third
    of the rejects in an early eye check were pictures the CDN refused);
  - served over http://127.0.0.1 (a normal origin, as a local web server would serve it), not file://;
  - wait for the load event, then network idle (at most 15 s) and fonts, then 800 ms, then a viewport screenshot.
Metrics (both 1440x900 images scaled to 144x90): ssim = mean SSIM of 8x8 windows on grey levels (as in
scripts/rebuild_compare.py); dE = mean OKLab distance of a 16x10 grid of mean colours.
Writes {domain: {ssim, dE, preview: bool, live: bool, error}} to --out.
"""
import argparse, asyncio, functools, http.server, json, os, sys, threading
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
W, H = 1440, 900


def oklab(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    l = 0.4122214708 * c[..., 0] + 0.5363325363 * c[..., 1] + 0.0514459929 * c[..., 2]
    m = 0.2119034982 * c[..., 0] + 0.6806995451 * c[..., 1] + 0.1073969566 * c[..., 2]
    s = 0.0883024619 * c[..., 0] + 0.2817188376 * c[..., 1] + 0.6299787005 * c[..., 2]
    l, m, s = np.cbrt(l), np.cbrt(m), np.cbrt(s)
    return np.stack([0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
                     1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
                     0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s], axis=-1)


def ssim(a, b):
    a = a.astype(np.float64); b = b.astype(np.float64)
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    h, w = a.shape
    vals = []
    for y in range(0, h - 7, 4):
        for x in range(0, w - 7, 4):
            pa, pb = a[y:y + 8, x:x + 8], b[y:y + 8, x:x + 8]
            ma, mb = pa.mean(), pb.mean()
            cov = ((pa - ma) * (pb - mb)).mean()
            vals.append(((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma ** 2 + mb ** 2 + c1) * (pa.var() + pb.var() + c2)))
    return float(np.mean(vals))


def metrics(live, prev):
    a, b = live.resize((144, 90), Image.BOX), prev.resize((144, 90), Image.BOX)
    s = ssim(np.asarray(a.convert('L')), np.asarray(b.convert('L')))
    ga = oklab(np.asarray(a.resize((16, 10), Image.BOX).convert('RGB')).astype(np.float64))
    gb = oklab(np.asarray(b.resize((16, 10), Image.BOX).convert('RGB')).astype(np.float64))
    return round(s, 4), round(float(np.linalg.norm(ga - gb, axis=-1).mean()), 4)


def live_first_screen(png):
    im = Image.open(png).convert('RGB')
    if im.width != W:
        im = im.resize((W, max(1, round(im.height * W / im.width))), Image.LANCZOS)
    first = Image.new('RGB', (W, H), 'white')
    first.paste(im.crop((0, 0, W, min(H, im.height))), (0, 0))
    return first


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k):
        pass


def serve(root):
    h = functools.partial(Quiet, directory=root)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


async def render_previews(domains, outputs, shots, conc):
    """the fair renderer: returns {domain: error or None}; writes <shots>/<domain>.prev.png"""
    from playwright.async_api import async_playwright
    srv = serve(outputs)
    port = srv.server_address[1]
    errs = {}
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1, user_agent=UA, locale='en-US')
        q = list(domains)

        async def worker():
            while q:
                d = q.pop(0)
                out = os.path.join(shots, d + '.prev.png')
                page = await ctx.new_page()
                try:
                    await page.goto('http://127.0.0.1:%d/%s/preview.html' % (port, d), wait_until='load', timeout=45000)
                    try:
                        await page.wait_for_load_state('networkidle', timeout=15000)
                    except Exception:
                        pass
                    try:
                        await page.evaluate('() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))])')
                    except Exception:
                        pass
                    await page.wait_for_timeout(800)
                    await page.screenshot(path=out)
                    errs[d] = None
                except Exception as e:
                    errs[d] = str(e)[:160]
                finally:
                    await page.close()
        await asyncio.gather(*[worker() for _ in range(conc)])
        await br.close()
    srv.shutdown()
    return errs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--caps', required=True)
    ap.add_argument('--outputs', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--shots')
    ap.add_argument('--only', default='')
    ap.add_argument('--conc', type=int, default=6)
    ap.add_argument('--rerender', action='store_true')
    a = ap.parse_args()
    shots = a.shots or os.path.join(os.path.dirname(os.path.abspath(a.out)), 'preview-shots')
    os.makedirs(shots, exist_ok=True)
    doms = sorted(f[:-5] for f in os.listdir(a.caps) if f.endswith('.json') and not f.startswith('_') and f != 'audit.json')
    if a.only:
        keep = set(a.only.split(','))
        doms = [d for d in doms if d in keep]
    have_prev = [d for d in doms if os.path.exists(os.path.join(a.outputs, d, 'preview.html'))]
    todo = [d for d in have_prev if a.rerender or not os.path.exists(os.path.join(shots, d + '.prev.png'))]
    errs = asyncio.run(render_previews(todo, a.outputs, shots, a.conc)) if todo else {}
    res = json.load(open(a.out, encoding='utf8')) if os.path.exists(a.out) and not a.rerender else {}
    for d in doms:
        live_png = os.path.join(a.caps, d + '.png')
        prev_png = os.path.join(shots, d + '.prev.png')
        r = {'live': os.path.exists(live_png), 'preview': os.path.exists(os.path.join(a.outputs, d, 'preview.html')), 'error': errs.get(d)}
        if r['live']:
            lf = os.path.join(shots, d + '.live.png')
            if not os.path.exists(lf):
                live_first_screen(live_png).save(lf)
        if r['live'] and r['preview'] and os.path.exists(prev_png):
            r['ssim'], r['dE'] = metrics(Image.open(os.path.join(shots, d + '.live.png')).convert('RGB'), Image.open(prev_png).convert('RGB'))
        res[d] = r
    json.dump(res, open(a.out, 'w', encoding='utf8'), indent=1)
    n = [r for r in res.values() if 'ssim' in r]
    print('pairs measured %d of %d (no preview %d, no live screenshot %d, render errors %d)' % (len(n), len(res), sum(1 for r in res.values() if not r['preview']), sum(1 for r in res.values() if not r['live']), sum(1 for r in res.values() if r.get('error'))))


if __name__ == '__main__':
    main()
