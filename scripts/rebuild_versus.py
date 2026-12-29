"""Score rebuilds from several specs (arms) against the same originals.

Dev tool (not shipped). Needs Pillow + numpy and a local Chrome.
  python scripts/rebuild_versus.py tmp/versus --orig tmp/rebuild --arm other=tmp/rebuild-other --arm brandscrape=tmp/rebuild dropbox.com ...
Each arm folder holds <site>/rebuild/index.html. Every rebuild is scored against its own site's original and
against the other sites' originals; the mean of those cross pairs is the baseline its own score must beat.
Writes versus.json and, per site, a strip: original | arm 1 | arm 2 | ...
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rebuild_compare import render, page_height, scores, W, FOLD  # noqa: E402

KEYS = ["fold_ssim", "fold_dE", "bands_dE", "palette_overlap"]


def main():
    args = sys.argv[1:]
    out = args.pop(0)
    orig_root, arms, sites = None, [], []
    while args:
        a = args.pop(0)
        if a == "--orig":
            orig_root = args.pop(0)
        elif a == "--arm":
            name, path = args.pop(0).split("=", 1)
            arms.append((name, path))
        else:
            sites.append(a)
    os.makedirs(out, exist_ok=True)
    origs = {}
    for s in sites:
        o = Image.open(os.path.join(orig_root, s, "original.png")).convert("RGB")
        if o.width != W:
            o = o.resize((W, int(o.height * W / o.width)))
        origs[s] = o
    rebs = {}
    for name, root in arms:
        for s in sites:
            html = os.path.join(root, s, "rebuild", "index.html")
            if not os.path.exists(html):
                continue
            png = os.path.join(out, f"{name}__{s}.png")
            render(html, png, min(max(origs[s].height, FOLD), 16000))
            r = Image.open(png).convert("RGB")
            r = r.crop((0, 0, W, page_height(r)))
            r.save(png)
            rebs[(name, s)] = r
    result = {}
    for (name, s), r in rebs.items():
        own = scores(origs[s], r)
        cross = [scores(origs[o], r) for o in sites if o != s]
        base = {k: round(sum(c[k] for c in cross) / len(cross), 3) for k in KEYS} if cross else {}
        result.setdefault(s, {})[name] = {"own": own, "cross_mean": base}
    with open(os.path.join(out, "versus.json"), "w") as f:
        json.dump(result, f, indent=1)
    # strips: original then each arm, first 2700px, third scale
    for s in sites:
        cols = [("original", origs[s])] + [(n, rebs[(n, s)]) for n, _ in arms if (n, s) in rebs]
        h = 2700
        cw = W // 3
        canvas = Image.new("RGB", ((cw + 16) * len(cols), h // 3), (24, 24, 24))
        for i, (_, img) in enumerate(cols):
            part = img.crop((0, 0, W, min(h, img.height)))
            canvas.paste(part.resize((cw, part.height // 3)), (i * (cw + 16), 0))
        canvas.save(os.path.join(out, f"strip__{s}.png"))
    print(f"{'site':<15}{'arm':<13}{'fold_ssim':>10}{'(cross)':>8}{'fold_dE':>9}{'(cross)':>8}{'bands_dE':>9}{'(cross)':>8}{'palette':>8}{'(cross)':>8}")
    for s in sites:
        for n, _ in arms:
            m = result.get(s, {}).get(n)
            if not m:
                continue
            o, c = m["own"], m["cross_mean"]
            print(f"{s:<15}{n:<13}{o['fold_ssim']:>10}{c.get('fold_ssim', ''):>8}{o['fold_dE']:>9}{c.get('fold_dE', ''):>8}{o['bands_dE']:>9}{c.get('bands_dE', ''):>8}{o['palette_overlap']:>8}{c.get('palette_overlap', ''):>8}")


if __name__ == "__main__":
    main()
