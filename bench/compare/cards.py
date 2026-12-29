"""Judge cards: one PNG per site, the reference screenshot on top and brandscrape's values in a panel below (KEY.json
maps each card to its site; judges grade per JUDGE.txt, unblind.mjs tallies the sheets).

  python -P bench/compare/cards.py --set bench-out/sets/C.json --ref bench-out/C-ref
      --bs bench-out/C-out --bscap bench-out/C
      --out bench-out/judge --n 10 --seed <n> [--only a.com,b.com]

Every value is normalised before drawing, so the card shows values, not formatting: hex as upper-case
#RRGGBB, font names split into words with a capital first letter, radius as whole px or "pill", one style for missing
values, every logo (inline SVG, data URI or URL, fetched beforehand) drawn through the same <img> box on the declared
background.
"""
import argparse, base64, csv, hashlib, html, json, os, random, re, sys, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare as C  # noqa: E402

FIELDS = [('brand_name', 'Brand name'), ('logo', 'Logo'), ('scheme', 'Colour scheme'), ('primary', 'Primary colour'),
          ('background', 'Background colour'), ('text', 'Text colour'), ('heading_font', 'Heading font'),
          ('body_font', 'Body font'), ('button', 'Primary button')]


def hexn(v):
    x = C.hex_rgb(v)
    return '#%02X%02X%02X' % x if x else None


def fontn(v):
    if not v or not isinstance(v, str):
        return None
    s = v.split(',')[0].strip().strip('"\'')
    s = re.sub(r'^_+', '', s)
    s = re.sub(r'_(Fallback_)?[0-9a-fA-F]{5,8}$', '', s)
    s = re.sub(r'(?<=[a-z0-9])(?=[A-Z])', ' ', s)
    s = re.sub(r'[-_]+', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return ' '.join(w[:1].upper() + w[1:] for w in s.split(' ')) or None


def radiusn(v, h=None):
    p = C.px(v)
    if p is None:
        return None
    if p >= 22 or (h and p >= h / 2 - 1):
        return 'pill'
    return '%dpx' % round(p)


def logo_src(logo, cache):
    """the logo as a data URI, fetched once and cached (None when it cannot be fetched)"""
    if not logo:
        return None
    kind, val = logo
    if kind == 'svg':
        return 'data:image/svg+xml;base64,' + base64.b64encode(val.encode('utf8')).decode()
    if val.startswith('data:'):
        return val
    key = hashlib.sha1(val.encode()).hexdigest()[:16]
    f = os.path.join(cache, key + '.bin')
    if not os.path.exists(f):
        try:
            req = urllib.request.Request(val, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36', 'Accept': 'image/*,*/*'})
            with urllib.request.urlopen(req, timeout=25) as r:
                data, ctype = r.read(), r.headers.get('content-type', '')
            open(f, 'wb').write(data)
            open(f + '.type', 'w').write(ctype)
        except Exception:
            return None
    data = open(f, 'rb').read()
    ctype = open(f + '.type').read() if os.path.exists(f + '.type') else ''
    if 'svg' in ctype or b'<svg' in data[:400]:
        ctype = 'image/svg+xml'
    elif not ctype.startswith('image/'):
        ctype = 'image/png'
    return 'data:%s;base64,%s' % (ctype.split(';')[0], base64.b64encode(data).decode())


NONE = '<span class="none">none</span>'


def panel(title, cl, cache):
    e = html.escape
    if not cl.get('captured'):
        cl = {}
    name = (cl.get('brand_name') or '').strip()
    bg = hexn(cl.get('background'))
    src = logo_src(cl.get('logo'), cache)
    sw = lambda k: ('<div class="sw"><div class="chip" style="background:%s"></div><div class="hex">%s</div></div>' % (hexn(cl.get(k)), hexn(cl.get(k)))) if hexn(cl.get(k)) else '<div class="sw"><div class="chip missing"></div><div class="hex">%s</div></div>' % NONE
    fill, tcol, rad = hexn(cl.get('button_fill')), hexn(cl.get('button_text')), radiusn(cl.get('button_radius'), cl.get('button_height'))
    r_css = '22px' if rad == 'pill' else (rad or '0px')
    if fill or tcol:
        btn = '<div class="btn" style="background:%s;color:%s;border-radius:%s;%s">Button</div>' % (fill or 'transparent', tcol or '#000000', r_css, '' if fill else 'border:2px dashed #999;')
    else:
        btn = '<div class="btn missing">%s</div>' % NONE
    cap = 'fill %s &middot; text %s &middot; radius %s' % (fill or NONE, tcol or NONE, rad or NONE)
    scheme = cl.get('scheme') if cl.get('scheme') in ('light', 'dark') else None
    logo_box = ('<div class="logo" style="background:%s"><img src="%s"></div>' % (bg or '#FFFFFF', src)) if src else '<div class="logo empty">%s</div>' % NONE
    rows = [
        ('Brand name', e(name[:70]) if name else NONE),
        ('Logo', logo_box + ('<div class="cap">drawn on the declared background %s</div>' % (bg or NONE))),
        ('Colour scheme', scheme or NONE),
        ('Colours', '<div class="sws"><div><div class="lab">primary</div>%s</div><div><div class="lab">background</div>%s</div><div><div class="lab">text</div>%s</div></div>' % (sw('primary'), sw('background'), sw('text'))),
        ('Heading font', e(fontn(cl.get('heading_font')) or '') or NONE),
        ('Body font', e(fontn(cl.get('body_font')) or '') or NONE),
        ('Primary button', btn + '<div class="cap">%s</div>' % cap),
    ]
    return '<div class="panel"><h2>%s</h2><table>%s</table></div>' % (title, ''.join('<tr><th>%s</th><td>%s</td></tr>' % r for r in rows))


CSS = '''
body{margin:0;background:#E9E9EC;font-family:Arial,Helvetica,sans-serif;color:#1A1A1A;width:1240px}
.wrap{padding:20px}
.top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}
.top h1{font-size:22px;margin:0}.top span{font-size:14px;color:#555}
.ref{width:1200px;height:750px;object-fit:cover;object-position:top;display:block;border:1px solid #AAA;background:#FFF}
.panels{display:flex;gap:20px;margin-top:20px}
.panel{flex:1;background:#FFF;border:1px solid #BBB;border-radius:6px;padding:14px 16px}
.panel h2{margin:0 0 10px;font-size:20px}
table{border-collapse:collapse;width:100%}th{text-align:left;font-size:13px;color:#555;font-weight:normal;width:120px;vertical-align:top;padding:9px 6px 9px 0}
td{font-size:16px;padding:9px 0;border-top:1px solid #EEE}th{border-top:1px solid #EEE}
.none{color:#999;font-style:italic}
.logo{width:320px;height:96px;display:flex;align-items:center;justify-content:center;border:1px solid #CCC}
.logo img{max-width:290px;max-height:72px;display:block}.logo.empty{border:2px dashed #CCC;background:#FAFAFA}
.cap{font-size:12px;color:#666;margin-top:5px;font-family:Consolas,monospace}
.sws{display:flex;gap:14px}.lab{font-size:12px;color:#666;margin-bottom:3px}
.chip{width:110px;height:52px;border:1px solid #BBB}.chip.missing{border:2px dashed #CCC;background:#FAFAFA}
.hex{font-family:Consolas,monospace;font-size:14px;margin-top:4px}
.btn{width:170px;height:44px;display:flex;align-items:center;justify-content:center;font-size:15px;font-family:Arial,Helvetica,sans-serif;box-sizing:border-box}
.btn.missing{border:2px dashed #CCC;background:#FAFAFA;border-radius:0}
'''


def main():
    ap = argparse.ArgumentParser()
    for k in ('--set', '--ref', '--bs', '--bscap', '--out'):
        ap.add_argument(k, required=True)
    ap.add_argument('--n', type=int, default=10)
    ap.add_argument('--seed', type=int, required=True)
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    cats = json.load(open(a.set, encoding='utf8'))['categories']
    rnd = random.Random(a.seed)
    os.makedirs(os.path.join(a.out, 'cards'), exist_ok=True)
    cache = os.path.join(a.out, '_logo_cache')
    os.makedirs(cache, exist_ok=True)
    # stratified sample: n per category among sites whose reference visit has a first-screen screenshot
    picked = []
    for cat, ds in cats.items():
        ok = [d for d in ds if os.path.exists(os.path.join(a.ref, d + '.vp.png'))]
        picked += [(d, cat) for d in rnd.sample(ok, min(a.n, len(ok)))]
    rnd.shuffle(picked)
    key = {'seed': a.seed, 'created': None, 'sites': {}}
    if a.only:
        picked = [p for p in picked if p[0] in set(a.only.split(','))]
    from playwright.sync_api import sync_playwright
    import datetime
    key['created'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_page(viewport={'width': 1240, 'height': 900})
        for i, (d, cat) in enumerate(picked, 1):
            claims = C.bs_claims(d, a.bs, a.bscap.split(','))
            shot = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(a.ref, d + '.vp.png'), 'rb').read()).decode()
            doc = '<html><head><meta charset="utf-8"><style>%s</style></head><body><div class="wrap"><div class="top"><h1>%s</h1><span>card %03d &middot; first screen of the live page (1440x900, US)</span></div><img class="ref" src="%s"><div class="panels">%s%s</div></div></body></html>' % (
                CSS, html.escape(d), i, shot, panel('Extracted values', claims, cache), '')
            page.set_content(doc)
            try:
                page.wait_for_function('() => [...document.images].every(i => i.complete)', timeout=10000)
            except Exception:
                pass
            fname = '%03d-%s.png' % (i, d)
            page.screenshot(path=os.path.join(a.out, 'cards', fname), full_page=True)
            key['sites'][d] = {'card': fname, 'cat': cat, 'tool1': 'brandscrape'}
            print(fname, flush=True)
        br.close()
    if not a.only:
        json.dump(key, open(os.path.join(a.out, 'KEY.json'), 'w', encoding='utf8'), indent=1)
        with open(os.path.join(a.out, 'judge-sheet-template.csv'), 'w', newline='', encoding='utf8') as fh:
            w = csv.writer(fh)
            w.writerow(['site', 'field', 'tool1', 'note'])
            for d, cat in sorted(picked, key=lambda p: key['sites'][p[0]]['card']):
                for _, label in FIELDS:
                    w.writerow([d, label, '', ''])


if __name__ == '__main__':
    main()
