"""Compare original screenshots with pages rebuilt from DESIGN.md alone.

Dev tool (not shipped). Needs Pillow + numpy and a local Chrome.
  python scripts/rebuild_compare.py tmp/rebuild dropbox.com linear.app mailchimp.com
For every site folder it renders rebuild/index.html at 1440px, then scores every original against every
rebuild: the diagonal (a site against its own rebuild) should beat the cross pairs, which are the baseline.
Writes compare.json and a side-by-side PNG per site.
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

CHROME = next((p for p in [os.environ.get("CHROME", ""),
                           os.path.join(os.environ.get("PROGRAMFILES", ""), "Google", "Chrome", "Application", "chrome.exe"),
                           "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"]
               if p and os.path.exists(p)), None)
W = 1440
FOLD = 900


def render(html_path, out_png, height):
    url = "file:///" + os.path.abspath(html_path).replace("\\", "/")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--window-size={W},{height}",
                    "--virtual-time-budget=8000", f"--screenshot={os.path.abspath(out_png)}", url],
                   check=True, capture_output=True, timeout=120)


def page_height(img):
    """Crop the render to its content: drop trailing rows that equal the last row (empty canvas)."""
    a = np.asarray(img.convert("RGB")).astype(np.int16)
    last = a[-1]
    diff = np.abs(a - last).sum(axis=(1, 2))
    rows = np.nonzero(diff > 30)[0]
    return int(rows[-1]) + 1 if len(rows) else a.shape[0]


def srgb_to_oklab(rgb):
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
    """Global-window SSIM on grayscale arrays in [0, 255], averaged over 8x8 blocks."""
    a = a.astype(np.float64); b = b.astype(np.float64)
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    h, w = a.shape
    vals = []
    for y in range(0, h - 7, 4):
        for x in range(0, w - 7, 4):
            pa, pb = a[y:y + 8, x:x + 8], b[y:y + 8, x:x + 8]
            ma, mb = pa.mean(), pb.mean()
            va, vb = pa.var(), pb.var()
            cov = ((pa - ma) * (pb - mb)).mean()
            vals.append(((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma ** 2 + mb ** 2 + c1) * (va + vb + c2)))
    return float(np.mean(vals))


def scores(orig, reb):
    o_fold = orig.crop((0, 0, W, min(FOLD, orig.height))).resize((144, 90))
    r_fold = reb.crop((0, 0, W, min(FOLD, reb.height))).resize((144, 90))
    fold_ssim = ssim(np.asarray(o_fold.convert("L")), np.asarray(r_fold.convert("L")))
    # colour layout of the first screen: 16x10 cells, mean OKLab distance
    oc = srgb_to_oklab(np.asarray(o_fold.resize((16, 10), Image.BOX).convert("RGB")).astype(np.float64))
    rc = srgb_to_oklab(np.asarray(r_fold.resize((16, 10), Image.BOX).convert("RGB")).astype(np.float64))
    fold_de = float(np.linalg.norm(oc - rc, axis=-1).mean())
    # colour bands down the whole page: 60 rows by relative position
    ob = srgb_to_oklab(np.asarray(orig.resize((8, 60), Image.BOX).convert("RGB")).astype(np.float64))
    rb = srgb_to_oklab(np.asarray(reb.resize((8, 60), Image.BOX).convert("RGB")).astype(np.float64))
    band_de = float(np.linalg.norm(ob - rb, axis=-1).mean())
    # palette: histogram intersection on a coarse OKLab grid
    def hist(img):
        lab = srgb_to_oklab(np.asarray(img.resize((180, max(1, int(180 * img.height / W)))).convert("RGB")).astype(np.float64)).reshape(-1, 3)
        idx = np.clip(((lab - [0, -0.4, -0.4]) / [1, 0.8, 0.8] * [8, 12, 12]).astype(int), 0, [7, 11, 11])
        h = np.zeros((8, 12, 12)); np.add.at(h, (idx[:, 0], idx[:, 1], idx[:, 2]), 1)
        return h / h.sum()
    palette = float(np.minimum(hist(orig), hist(reb)).sum())
    return {"fold_ssim": round(fold_ssim, 3), "fold_dE": round(fold_de, 3), "bands_dE": round(band_de, 3),
            "palette_overlap": round(palette, 3), "height_ratio": round(reb.height / orig.height, 2)}


def main():
    root, sites = sys.argv[1], sys.argv[2:]
    origs, rebs = {}, {}
    for s in sites:
        d = os.path.join(root, s)
        o = Image.open(os.path.join(d, "original.png")).convert("RGB")
        if o.width != W:
            o = o.resize((W, int(o.height * W / o.width)))
        origs[s] = o
        out = os.path.join(d, "rebuild.png")
        render(os.path.join(d, "rebuild", "index.html"), out, min(max(o.height, FOLD), 16000))
        r = Image.open(out).convert("RGB")
        r = r.crop((0, 0, W, page_height(r)))
        r.save(out)
        rebs[s] = r
        # side by side, first 3000px of each, half scale
        h = min(3000, max(o.height, r.height))
        canvas = Image.new("RGB", (W + 40, h // 2), (24, 24, 24))
        canvas.paste(o.crop((0, 0, W, min(h, o.height))).resize((W // 2, min(h, o.height) // 2)), (0, 0))
        canvas.paste(r.crop((0, 0, W, min(h, r.height))).resize((W // 2, min(h, r.height) // 2)), (W // 2 + 40, 0))
        canvas.save(os.path.join(d, "side_by_side.png"))
    matrix = {o: {r: scores(origs[o], rebs[r]) for r in sites} for o in sites}
    with open(os.path.join(root, "compare.json"), "w") as f:
        json.dump(matrix, f, indent=1)
    print(f"{'original':<16}{'rebuild':<16}{'fold_ssim':>10}{'fold_dE':>9}{'bands_dE':>10}{'palette':>9}{'h_ratio':>9}")
    for o in sites:
        for r in sites:
            m = matrix[o][r]
            tag = "  <- own" if o == r else ""
            print(f"{o:<16}{r:<16}{m['fold_ssim']:>10}{m['fold_dE']:>9}{m['bands_dE']:>10}{m['palette_overlap']:>9}{m['height_ratio']:>9}{tag}")


if __name__ == "__main__":
    main()
