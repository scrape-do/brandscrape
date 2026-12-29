"""Eye check of checker passes: live first screen next to preview.html's first screen, graded right / flawed / broken.

  sample  python -P bench/compare/eyecheck.py sample --audit <audit2.json> --seed <n> --n 40 --out <sample.json>
          The pre-registered draw: the domains whose checker status is "pass", sorted, shuffled with mulberry32(seed)
          (Fisher-Yates, the same generator as pool.mjs), first n (all of them when fewer).
  cards   python -P bench/compare/eyecheck.py cards --sample <sample.json> --shots <previewsim shots dir> --out <dir>
          One PNG per site: the live first screen (left) and preview.html rendered by the fair renderer (right; see
          previewsim.py), both 1440x900 shown at 960x600. Writes <out>/cards/NNN-<domain>.png and
          <out>/eye-sheet-template.csv (card, site, grade, note). The instructions are EYECHECK.txt next to this script.
"""
import argparse, csv, json, os, sys
from PIL import Image, ImageDraw, ImageFont


def mulberry32(seed):
    a = seed & 0xFFFFFFFF

    def r():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (1 | t)) & 0xFFFFFFFF
        t = (t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return r


def shuffle(xs, r):
    a = list(xs)
    for i in range(len(a) - 1, 0, -1):
        j = int(r() * (i + 1))
        a[i], a[j] = a[j], a[i]
    return a


def font(size):
    for f in ('arial.ttf', os.path.join(os.environ.get('WINDIR', ''), 'Fonts', 'arial.ttf'), 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except Exception:
            pass
    return ImageFont.load_default()


def card(live_png, prev_png, title, out):
    W, H, G = 960, 600, 20
    im = Image.new('RGB', (W * 2 + G * 3, H + 90), (233, 233, 236))
    d = ImageDraw.Draw(im)
    d.text((G, 14), title, fill=(20, 20, 20), font=font(26))
    for i, (p, lab) in enumerate(((live_png, 'Live page, first screen (1440x900, US)'), (prev_png, 'preview.html, first screen'))):
        x = G + i * (W + G)
        d.text((x, 54), lab, fill=(70, 70, 70), font=font(18))
        if p and os.path.exists(p):
            s = Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)
            im.paste(s, (x, 80))
        else:
            d.rectangle((x, 80, x + W, 80 + H), outline=(150, 150, 150), width=2)
            d.text((x + 20, 100), 'no image (%s)' % ('no live screenshot' if i == 0 else 'no preview'), fill=(120, 120, 120), font=font(20))
        d.rectangle((x - 1, 79, x + W, 80 + H), outline=(170, 170, 170), width=1)
    im.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['sample', 'cards'])
    ap.add_argument('--audit')
    ap.add_argument('--seed', type=int)
    ap.add_argument('--n', type=int, default=40)
    ap.add_argument('--sample')
    ap.add_argument('--shots')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    if a.cmd == 'sample':
        rows = json.load(open(a.audit, encoding='utf8'))
        passes = sorted(r['domain'].replace('.json', '') for r in rows if r.get('status') == 'pass')
        pick = shuffle(passes, mulberry32(a.seed))[:a.n]
        json.dump({'seed': a.seed, 'from': a.audit, 'passes': len(passes), 'n': len(pick), 'sites': pick}, open(a.out, 'w', encoding='utf8'), indent=1)
        print('passes %d, sampled %d (seed %d)' % (len(passes), len(pick), a.seed))
        return
    s = json.load(open(a.sample, encoding='utf8'))
    os.makedirs(os.path.join(a.out, 'cards'), exist_ok=True)
    with open(os.path.join(a.out, 'eye-sheet-template.csv'), 'w', newline='', encoding='utf8') as fh:
        w = csv.writer(fh)
        w.writerow(['card', 'site', 'grade', 'note'])
        for i, d in enumerate(s['sites'], 1):
            name = '%03d-%s.png' % (i, d)
            card(os.path.join(a.shots, d + '.live.png'), os.path.join(a.shots, d + '.prev.png'), 'card %03d  %s' % (i, d), os.path.join(a.out, 'cards', name))
            w.writerow([name, d, '', ''])
    print('cards %d in %s' % (len(s['sites']), os.path.join(a.out, 'cards')))


if __name__ == '__main__':
    main()
