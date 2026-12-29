"""Shared-field grading: brandscrape's output, graded field by field against a neutral reference visit.

  python -P bench/compare/compare.py --checks bench/compare/CHECKS.md --domains <set.json | calib domains.json>
      --ref <ref dir> --bs <brandscrape outputs dir> --bscap <capture dir(s), comma> --out <dir>
      [--calibrate]

Grades per site and field: right / wrong / missing / flagged (wrong or missing, and brandscrape warned), or n/a when
the reference visit could not be graded. Thresholds are read from the json block of CHECKS.md, whose sha256 must match
CHECKS.sha256 next to it, so a threshold cannot change silently. --calibrate skips that check and prints the raw
distances.
"""
import argparse, base64, hashlib, io, json, math, os, re, sys, urllib.error, urllib.parse, urllib.request
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
FIELDS = ['brand_name', 'logo', 'scheme', 'primary', 'background', 'text', 'heading_font', 'body_font', 'button_fill', 'button_text', 'button_radius']


# ---------- colour ----------
def hex_rgb(h):
    if not isinstance(h, str):
        return None
    m = re.match(r'^\s*#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?\s*$', h)
    if m:
        s = m.group(1)
        if len(s) == 3:
            s = ''.join(c * 2 for c in s)
        return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))
    m = re.match(r'^\s*rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)\s*$', h)
    if m:
        a = m.group(4)
        if a is not None:
            av = float(a[:-1]) / 100 if a.endswith('%') else float(a)
            if av < 0.5:
                return None
        return tuple(int(round(float(m.group(i)))) for i in (1, 2, 3))
    return None


def oklab(rgb):
    """rgb: array (...,3) in 0..255 -> OKLab (...,3) with the toe-corrected lightness Lr."""
    c = np.asarray(rgb, dtype=np.float64) / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    l = 0.4122214708 * c[..., 0] + 0.5363325363 * c[..., 1] + 0.0514459929 * c[..., 2]
    m = 0.2119034982 * c[..., 0] + 0.6806995451 * c[..., 1] + 0.1073969566 * c[..., 2]
    s = 0.0883024619 * c[..., 0] + 0.2817188376 * c[..., 1] + 0.6299787005 * c[..., 2]
    l, m, s = np.cbrt(l), np.cbrt(m), np.cbrt(s)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    # toe-corrected lightness (Lr, as in OKLrab): plain OKLab L is far too steep near black (#000 vs #0A0B0D would be 0.14 apart)
    k1, k2 = 0.206, 0.03
    k3 = (1 + k1) / (1 + k2)
    Lr = 0.5 * (k3 * L - k1 + np.sqrt((k3 * L - k1) ** 2 + 4 * k2 * k3 * L))
    return np.stack([Lr,
                     1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
                     0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s], axis=-1)


def d9(a, b):
    """de() with 9 for a missing colour (never `de() or 9`: a distance of 0.0 is falsy)"""
    d = de(a, b)
    return 9.0 if d is None else d


def de(a, b):
    """OKLab distance between two hex colours (None when either is missing)."""
    x, y = hex_rgb(a), hex_rgb(b)
    if x is None or y is None:
        return None
    return float(np.linalg.norm(oklab(np.array(x)) - oklab(np.array(y))))


def contrast(a, b):
    """WCAG contrast ratio between two hex colours"""
    x, y = hex_rgb(a), hex_rgb(b)
    if x is None or y is None:
        return None
    def lum(c):
        c = [v / 255 for v in c]
        c = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    l1, l2 = sorted([lum(x), lum(y)], reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def chroma(h):
    x = hex_rgb(h)
    if x is None:
        return None
    o = oklab(np.array(x))
    return float(math.hypot(o[1], o[2]))


class Shot:
    """A screenshot as OKLab pixels (nearest-neighbour downsample keeps flat colours exact)."""
    def __init__(self, path, width=480):
        im = Image.open(path).convert('RGB')
        if im.width > width:
            im = im.resize((width, max(1, round(im.height * width / im.width))), Image.NEAREST)
        self.w, self.h = im.width, im.height
        self.lab = oklab(np.asarray(im)).reshape(-1, 3)
        self.n = self.lab.shape[0]

    def share(self, h, tol):
        x = hex_rgb(h)
        if x is None:
            return 0.0
        d = np.linalg.norm(self.lab - oklab(np.array(x)), axis=1)
        return float((d <= tol).sum() / self.n)

    def dark_share(self, l_cut):
        return float((self.lab[:, 0] < l_cut).sum() / self.n)

    def band_share(self, h, tol, frac):
        """share of the top `frac` of the image painted in this colour"""
        x = hex_rgb(h)
        if x is None:
            return 0.0
        rows = max(1, int(self.h * frac))
        band = self.lab[: rows * self.w]
        d = np.linalg.norm(band - oklab(np.array(x)), axis=1)
        return float((d <= tol).sum() / band.shape[0])


# ---------- fonts ----------
SYSTEM = {'applesystem', 'systemui', 'blinkmacsystemfont', 'segoeui', 'uisansserif', 'sfprotext', 'sfprodisplay', 'sfpro', 'helveticaneue', 'helvetica', 'arial', 'roboto', 'sansserif'}


def font_norm(s):
    if not s or not isinstance(s, str):
        return None
    s = s.split(',')[0].strip().strip('"\'').lower()
    s = re.sub(r'^_+', '', s)
    s = re.sub(r'_(fallback_)?[0-9a-f]{5,8}$', '', s)         # next/font hashed names: __Inter_d65c78
    s = re.sub(r'[^a-z0-9]', '', s)
    return s or None


def font_family(n, suffixes):
    """the family without optical-size, weight and packaging suffixes (rebelsansdisplay -> rebelsans)"""
    if not n:
        return n
    changed = True
    while changed:
        changed = False
        for suf in suffixes:
            if n.endswith(suf) and len(n) - len(suf) >= 3:
                n = n[:-len(suf)]
                changed = True
    return n


def font_match(tool, ref_names, T):
    t = font_norm(tool)
    if not t:
        return None
    refs = [font_norm(r) for r in ref_names if font_norm(r)]
    if not refs:
        return None
    if t in refs:
        return True
    suf = T['font_suffixes']
    tf = font_family(t, suf)
    for r in refs:
        rf = font_family(r, suf)
        if tf == rf:
            return True
        # one name is the other plus a short tag (circular vs circularxx, graphik vs graphikweb)
        if min(len(tf), len(rf)) >= 4 and (tf.startswith(rf) or rf.startswith(tf)) and abs(len(tf) - len(rf)) <= T['font_prefix_slack']:
            return True
    if t in SYSTEM and any(r in SYSTEM for r in refs):
        return True
    return False


# ---------- brand name ----------
def letters(s):
    return re.sub(r'[^a-z0-9]', '', (s or '').lower())


def name_check(name, domain, ref):
    if not name or not str(name).strip():
        return None
    n = letters(name)
    if not n:
        return False
    labels = {letters(domain.split('.')[0])}
    try:
        host = urllib.parse.urlparse(ref.get('url') or '').hostname or ''
        parts = host.replace('www.', '').split('.')
        if parts:
            labels.add(letters(parts[0]))
    except Exception:
        pass
    labels.discard('')
    cands = set(labels)
    if ref.get('siteName'):
        cands.add(letters(ref['siteName']))
    for seg in re.split(r'\s[|–—\-:·•]\s|\s\|\s|\|', ref.get('title') or ''):
        if 1 <= len(seg.split()) <= 3:
            cands.add(letters(seg))
    cands.discard('')
    if n in cands:
        return True
    words = len(str(name).split())
    for lab in labels:
        if words <= 4 and len(lab) >= 2 and lab in n:
            return True
        if len(n) >= 3 and n in lab:
            return True
    return False


# ---------- radius ----------
def px(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    m = re.match(r'^\s*([\d.]+(?:e[+-]?\d+)?)\s*(px)?\s*$', str(v), re.I)
    if m:
        return float(m.group(1))
    if re.match(r'^\s*([\d.]+)%', str(v)):
        return 10000.0 if float(re.match(r'^\s*([\d.]+)', str(v)).group(1)) >= 50 else None
    m = re.match(r'^\s*([\d.]+(?:e[+-]?\d+)?)px', str(v), re.I)       # "8px 8px 0 0": the first corner
    return float(m.group(1)) if m else None


def radius_match(tool, ref_r, ref_h, T, tool_h=None):
    t, r = px(tool), px(ref_r)
    if t is None:
        return None
    if r is None:
        r = 0.0
    pill = lambda v, h: v >= T['pill_px'] or (h and v >= h / 2 - 1)
    if pill(r, ref_h) and pill(t, tool_h or ref_h):
        return True
    if pill(r, ref_h) != pill(t, tool_h or ref_h):
        return False
    return abs(t - r) <= max(T['radius_abs_px'], T['radius_rel'] * r)


# ---------- logo ----------
def logo_sources(claims):
    return claims.get('logo')


_SDO = None


def fetch_us(url):
    """GET through Scrape.do with a US exit (1 credit); the token comes from $SCRAPEDO_TOKEN / $SCRAPE_DO_TOKEN or the
    .env file at $BRANDSCRAPE_ENV (default ./.env), and is never printed"""
    global _SDO
    if _SDO is None:
        _SDO = os.environ.get('SCRAPEDO_TOKEN') or os.environ.get('SCRAPE_DO_TOKEN') or ''
        for line in ([] if _SDO else open(os.environ.get('BRANDSCRAPE_ENV', '.env'), encoding='utf8')):
            m = re.match(r'^SCRAPE_DO_TOKEN=(.*)$', line.strip())
            if m:
                _SDO = m.group(1).strip().strip('"' + "'")
    if not _SDO:
        return None, '', 'no token'
    q = urllib.parse.urlencode({'token': _SDO, 'url': url, 'geoCode': 'us'})
    try:
        with urllib.request.urlopen('https://api.scrape.do/?' + q, timeout=90) as r:
            return r.read(), r.headers.get('content-type', ''), r.status
    except urllib.error.HTTPError as e:
        return None, '', 'HTTP %d' % e.code
    except Exception as e:
        return None, '', str(e)[:60]


def logo_check(logo, cache_dir, browser, T, referer=None):
    """Render the logo (SVG markup, data URI or URL) in Chromium on a transparent page; non-blank = enough painted pixels
    that are not one flat box. Returns (verdict, info)."""
    if not logo:
        return None, 'none'
    kind, val = logo
    try:
        if kind == 'svg':
            src = 'data:image/svg+xml;base64,' + base64.b64encode(val.encode('utf8')).decode()
        elif val.startswith('data:'):
            src = val
        else:
            key = hashlib.sha1(val.encode()).hexdigest()[:16]
            f = os.path.join(cache_dir, key + '.bin')
            if not os.path.exists(f):
                # fetched by the browser's own HTTP client with the site as referrer; a refusal from this machine
                # (403, 429, 5xx, network) cannot say whether the URL works for a visitor: not graded
                try:
                    resp = browser.request.get(val, headers={'Referer': referer or val, 'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'}, timeout=25000)
                except Exception as e:
                    return 'na', 'not fetchable from the checking machine: ' + str(e)[:60]
                body, ctype, how = None, '', 'direct'
                if resp.ok:
                    body, ctype = resp.body(), resp.headers.get('content-type', '')
                elif resp.status in (401, 403, 407, 429) or resp.status >= 500:
                    # refused to this machine: fetch it as a US visitor through Scrape.do (plain request, no browser)
                    body, ctype, st = fetch_us(val)
                    how = 'via Scrape.do (US), direct HTTP %d' % resp.status
                    if body is None:
                        return 'na', 'refused to the checking machine (HTTP %d) and via Scrape.do (%s)' % (resp.status, st)
                else:
                    return False, 'HTTP %d' % resp.status
                with open(f, 'wb') as fh:
                    fh.write(body)
                with open(f + '.type', 'w') as fh:
                    fh.write(ctype)
            data = open(f, 'rb').read()
            ctype = open(f + '.type').read() if os.path.exists(f + '.type') else ''
            if 'svg' in ctype or data.lstrip()[:5] in (b'<svg ', b'<?xml') or b'<svg' in data[:300]:
                ctype = 'image/svg+xml'
            elif not ctype.startswith('image/'):
                ctype = 'image/png'
            src = 'data:%s;base64,%s' % (ctype.split(';')[0], base64.b64encode(data).decode())
        page = browser.new_page()
        page.set_viewport_size({'width': 700, 'height': 300})
        try:
            page.set_content('<html><body style="margin:0;background:transparent"><img id="l" style="max-width:600px;max-height:240px;display:block" src="%s"></body></html>' % src)
            page.wait_for_function('() => document.getElementById("l").complete', timeout=8000)
            w, h = page.evaluate('() => { const i = document.getElementById("l"); return [i.naturalWidth, i.naturalHeight]; }')
            if not w or not h:
                return False, 'does not decode'
            png = page.locator('#l').screenshot(omit_background=True)
        finally:
            page.close()
        im = np.asarray(Image.open(io.BytesIO(png)).convert('RGBA')).reshape(-1, 4).astype(np.float64)
        vis = im[im[:, 3] > 32]
        cover = len(vis) / max(1, len(im))
        if cover < T['logo_min_cover'] or len(vis) < T['logo_min_pixels']:
            return False, 'blank (%.4f painted)' % cover
        if cover > 0.995 and vis[:, :3].std(axis=0).max() < T['logo_flat_std']:
            return False, 'one flat box'
        return True, '%dx%d, %.2f painted' % (w, h, cover)
    except Exception as e:
        return False, 'render error: ' + str(e)[:80]


# ---------- claims: brandscrape's values, in the grader's field names ----------
def bs_claims(domain, bs_dir, cap_dirs):
    rec = None
    for d in cap_dirs:
        f = os.path.join(d, domain + '.json')
        if os.path.exists(f):
            rec = json.load(open(f, encoding='utf8'))
    meta = (rec or {}).get('meta') or {}
    c = {'tool': 'brandscrape', 'captured': False, 'source': None, 'latency_ms': (rec or {}).get('wallMs') or meta.get('ms'),
         'credits': meta.get('credits', meta.get('cost')), 'global_flags': [], 'field_flags': {}}
    bf = os.path.join(bs_dir, domain, 'brand.json')
    if not os.path.exists(bf):
        c['error'] = str(meta.get('error') or 'no output')[:200]
        return c
    b = json.load(open(bf, encoding='utf8'))
    col, ff, btn, lo = b.get('colors') or {}, (b.get('typography') or {}).get('fontFamilies') or {}, (b.get('components') or {}).get('buttonPrimary') or {}, b.get('logo') or {}
    svgf = os.path.join(bs_dir, domain, 'logo.svg')
    logo = ('svg', open(svgf, encoding='utf8').read()) if os.path.exists(svgf) else ('svg', lo['svg']) if lo.get('svg') else ('url', lo['src']) if lo.get('src') else None
    c.update({'captured': True, 'source': (b.get('meta') or {}).get('source'), 'brand_name': b.get('brandName'), 'logo': logo,
              'scheme': b.get('colorScheme'), 'primary': col.get('primary'), 'background': col.get('background'), 'text': col.get('textPrimary'),
              'heading_font': ff.get('heading'), 'body_font': ff.get('body'),
              'button_fill': btn.get('background'), 'button_text': btn.get('textColor'), 'button_radius': btn.get('borderRadius'),
              'button_height': px(btn.get('height'))})
    warn = [w.get('code') if isinstance(w, dict) else str(w) for w in ((b.get('meta') or {}).get('warnings') or [])]
    if c['source'] == 'static' and 'static' not in warn:
        warn.append('static')
    c['global_flags'] = sorted(set(w for w in warn if w))
    conf = b.get('confidence') or {}
    c['confidence'] = conf
    return c


def field_flags(c, T):
    """fields the tool itself marked as doubtful"""
    out = set()
    conf = c.get('confidence') or {}
    lo = T['low_confidence']
    if isinstance(conf.get('primary'), (int, float)) and conf['primary'] < lo:
        out.add('primary')
    if isinstance(conf.get('logo'), (int, float)) and conf['logo'] < lo:
        out.add('logo')
    if c.get('global_flags'):
        out.update(FIELDS)
    return out


# ---------- reference ----------
class Shots:
    """The reference visit's screenshots: the first screen and the next three screens (a shot past the end of the page
    repeats the bottom and is dropped)."""
    def __init__(self, ref_dir, domain, page_h, vh):
        self.list = []
        for k, name in enumerate(['vp', 's1', 's2', 's3']):
            p = os.path.join(ref_dir, '%s.%s.png' % (domain, name))
            if os.path.exists(p) and (k == 0 or not page_h or k * vh < page_h - vh * 0.25):
                self.list.append(Shot(p))
        self.first = self.list[0] if self.list else None

    def share(self, colour, tol):
        """(share of the first screen, share of all screens) painted in this colour"""
        if not self.list:
            return 0.0, 0.0
        a = self.first.share(colour, tol)
        allv = [s.share(colour, tol) for s in self.list]
        return a, float(sum(allv) / len(allv))

    def dark_share(self, l_cut):
        return float(sum(s.dark_share(l_cut) for s in self.list) / len(self.list))


def ref_view(domain, ref_dir, T):
    f = os.path.join(ref_dir, domain + '.json')
    if not os.path.exists(f):
        return None, 'no reference visit'
    r = json.load(open(f, encoding='utf8'))
    ref = r.get('ref')
    if not ref:
        return None, 'reference visit failed: ' + str(r.get('error'))[:100]
    if re.search(T['gate_title'], ref.get('title') or '', re.I):
        return None, 'reference visit hit a gate: ' + (ref.get('title') or '')[:60]
    shots = Shots(ref_dir, domain, ref.get('pageH'), ref.get('vh') or 900)
    if not shots.list:
        return None, 'reference visit has no screenshot'
    v = {'raw': ref, 'shots': shots}
    # background: the document's own background (body, else html, else the white canvas) when it shows on enough of the
    # screenshots; else the colour on most sampled points of the four screens, confirmed by the screenshots; else n/a
    v['bg'], v['bg_note'] = [], ''
    doc = ref.get('bodyBg') or ref.get('htmlBg') or '#FFFFFF'
    sampled = ref.get('bgPage') or []
    tot = sum(x['n'] for x in sampled) or 1
    sshare = lambda c: sum(x['n'] for x in sampled if d9(x['c'], c) <= T['bg_dE']) / tot
    cands = [('document', doc)] + [('sampled', x['c']) for x in sampled[:3]]
    for how, c in cands:
        a, b = shots.share(c, T['presence_dE'])
        ss = sshare(c)
        if b >= T['bg_confirm_share'] and ss >= T['bg_sample_share']:
            v['bg'], v['bg_how'] = [c], how
            break
        v['bg_note'] += '%s %s on %.3f of the screens, %.2f of sampled points; ' % (how, c, b, ss)
    # scheme: share of dark pixels over the screens; in the uncertain middle band, the lightness of that background decides
    v['dark_share'] = shots.dark_share(T['dark_L'])
    ds = v['dark_share']
    if ds >= T['dark_share_hi']:
        v['scheme'] = 'dark'
    elif ds < T['dark_share_lo']:
        v['scheme'] = 'light'
    elif v['bg']:
        v['scheme'] = 'dark' if oklab(np.array(hex_rgb(v['bg'][0])))[0] < T['dark_L'] else 'light'
    else:
        v['scheme'] = 'dark' if ds >= 0.5 else 'light'
    # text: the body-text colour with the most characters on that background, and the main heading colour on it
    body, heads = ref.get('body') or [], ref.get('headings') or []
    on_bg = lambda g: bool(v['bg']) and g.get('behind') not in (None, 'image', 'gradient') and d9(g['behind'], v['bg'][0]) <= T['bg_dE'] and (contrast(g.get('color'), g['behind']) or 0) >= T['text_min_contrast']
    tb = [g for g in body if on_bg(g)]
    th = [g for g in heads if on_bg(g)]
    v['text'] = [g['color'] for g in tb[:1] + th[:1] if g.get('color')]
    v['text_body'] = tb[0]['color'] if tb else None
    h = ref.get('h1') or ref.get('largestText') or {}
    v['heading_fonts'] = [h.get('first'), h.get('rendered')] if h else []
    v['body_fonts'] = [body[0].get('first'), body[0].get('rendered')] if body else []
    v['cta'] = (ref.get('cta') or [])[:T['cta_top']]
    return v, None


def present(v, colour, T):
    return v['shots'].share(colour, T['presence_dE'])


def grade_site(domain, cl, v, T, logo_res):
    g, why = {}, {}
    # fields the reference cannot settle are n/a, captured or not
    na = set()
    if not v['bg']:
        na.add('background')
    if not v['text']:
        na.add('text')
    if not [f for f in v['heading_fonts'] if font_norm(f)]:
        na.add('heading_font')
    if not [f for f in v['body_fonts'] if font_norm(f)]:
        na.add('body_font')
    if not v['cta']:
        na.update(['button_fill', 'button_text', 'button_radius'])
    if not cl.get('captured'):
        for k in FIELDS:
            g[k], why[k] = ('n/a', 'reference cannot settle it') if k in na else ('missing', 'not captured')
        return g, why
    ref = v['raw']
    # brand name
    r = name_check(cl.get('brand_name'), domain, ref)
    g['brand_name'] = 'missing' if r is None else 'right' if r else 'wrong'
    why['brand_name'] = '%r vs title %r' % (cl.get('brand_name'), (ref.get('title') or '')[:50])
    # logo
    r, info = logo_res
    g['logo'] = 'missing' if r is None else 'n/a' if r == 'na' else 'right' if r else 'wrong'
    why['logo'] = info
    # scheme
    s = (cl.get('scheme') or '').lower() if isinstance(cl.get('scheme'), str) else ''
    g['scheme'] = 'missing' if s not in ('light', 'dark') else 'right' if s == v['scheme'] else 'wrong'
    why['scheme'] = '%s vs %s (dark share %.2f)' % (s, v['scheme'], v['dark_share'])
    # primary
    p = cl.get('primary')
    if hex_rgb(p) is None:
        g['primary'], why['primary'] = 'missing', 'none'
    else:
        a, b = present(v, p, T)
        cta_hit = any(d9(p, c.get('fill')) <= T['same_dE'] for c in v['cta'])
        hb = v['shots'].first.band_share(p, T['presence_dE'], T['header_band'])
        a = max(a, 0.0)
        chrom = chroma(p) >= T['neutral_chroma']
        if chrom:
            ok = a >= T['presence_vp'] or b >= T['presence_page'] or cta_hit or hb >= T['presence_header']
        else:
            cta_neutral = not v['cta'] or (chroma(v['cta'][0].get('fill')) or 0) < T['neutral_chroma']
            ok = cta_neutral and (a >= T['presence_vp'] or b >= T['presence_page'] or cta_hit or hb >= T['presence_header'])
        g['primary'] = 'right' if ok else 'wrong'
        why['primary'] = '%s %s first %.4f screens %.4f header %.4f cta %s' % (p, 'chromatic' if chrom else 'neutral', a, b, hb, cta_hit)
    # background
    bg = cl.get('background')
    if not v['bg']:
        g['background'], why['background'] = 'n/a', 'reference background not confirmed: ' + v['bg_note']
    elif hex_rgb(bg) is None:
        g['background'], why['background'] = 'missing', 'none'
    else:
        d = min([x for x in (de(bg, c) for c in v['bg']) if x is not None] or [9])
        g['background'] = 'right' if d <= T['bg_dE'] else 'wrong'
        why['background'] = '%s vs %s dE %.3f' % (bg, v['bg'], d)
    # text
    t = cl.get('text')
    if not v['text']:
        g['text'], why['text'] = 'n/a', 'no reference text on the page background'
    elif hex_rgb(t) is None:
        g['text'], why['text'] = 'missing', 'none'
    else:
        d = min([x for x in (de(t, c) for c in v['text']) if x is not None] or [9])
        g['text'] = 'right' if d <= T['text_dE'] else 'wrong'
        why['text'] = '%s vs %s dE %.3f' % (t, v['text'], d)
    # fonts
    for k, refk in (('heading_font', 'heading_fonts'), ('body_font', 'body_fonts')):
        m = font_match(cl.get(k), v[refk], T)
        g[k] = 'n/a' if k in na else 'missing' if not font_norm(cl.get(k)) else 'right' if m else 'wrong'
        why[k] = '%r vs %r' % (cl.get(k), v[refk])
    # button: the reference CTA whose fill is closest, then its text colour and radius
    f = cl.get('button_fill')
    if not v['cta']:
        for k in ('button_fill', 'button_text', 'button_radius'):
            g[k], why[k] = 'n/a', 'no filled CTA on the reference page'
    else:
        if hex_rgb(f) is None:
            g['button_fill'], why['button_fill'] = 'missing', 'none'
            best = v['cta'][0]
        else:
            ds = [(de(f, c.get('fill')) if de(f, c.get('fill')) is not None else 9, i) for i, c in enumerate(v['cta'])]
            d, i = min(ds)
            best = v['cta'][i] if d <= T['same_dE'] else v['cta'][0]
            g['button_fill'] = 'right' if d <= T['same_dE'] else 'wrong'
            why['button_fill'] = '%s vs %s dE %.3f' % (f, [c.get('fill') for c in v['cta']], d)
        tc = cl.get('button_text')
        if hex_rgb(tc) is None:
            g['button_text'], why['button_text'] = 'missing', 'none'
        else:
            d = de(tc, best.get('text'))
            g['button_text'] = 'right' if d is not None and d <= T['button_text_dE'] else 'wrong'
            why['button_text'] = '%s vs %s' % (tc, best.get('text'))
        m = radius_match(cl.get('button_radius'), best.get('radius'), best.get('height'), T)
        g['button_radius'] = 'missing' if m is None else 'right' if m else 'wrong'
        why['button_radius'] = '%s vs %s (h %s)' % (cl.get('button_radius'), best.get('radius'), best.get('height'))
    return g, why


def load_thresholds(path, calibrate):
    txt = open(path, encoding='utf8').read()
    m = re.search(r'```json\n(.*?)\n```', txt, re.S)
    T = json.loads(m.group(1))
    if not calibrate:
        reg = os.path.join(os.path.dirname(path), 'CHECKS.sha256')
        want = open(reg).read().split()[0]
        got = hashlib.sha256(open(path, 'rb').read()).hexdigest()
        if want != got:
            sys.exit('CHECKS.md changed after registration (%s != %s)' % (got, want))
    return T


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--checks', required=True)
    ap.add_argument('--domains', required=True)
    ap.add_argument('--ref', required=True)
    ap.add_argument('--bs', required=True)
    ap.add_argument('--bscap', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--only', default='')
    ap.add_argument('--calibrate', action='store_true')
    a = ap.parse_args()
    T = load_thresholds(a.checks, a.calibrate)
    dj = json.load(open(a.domains, encoding='utf8'))
    if 'categories' in dj:
        sites = [(d, c) for c, ds in dj['categories'].items() for d in ds]
    else:
        sites = [(x['d'], x['cat']) for x in dj.get('A', []) + dj.get('B', [])]
    if a.only:
        keep = set(a.only.split(','))
        sites = [s for s in sites if s[0] in keep]
    os.makedirs(a.out, exist_ok=True)
    cache = os.path.join(a.out, '_logo_cache')
    os.makedirs(cache, exist_ok=True)
    from playwright.sync_api import sync_playwright
    rows = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36')
        for domain, cat in sites:
            v, err = ref_view(domain, a.ref, T)
            row = {'domain': domain, 'cat': cat, 'gradable': v is not None, 'ref_error': err, 'tools': {}}
            for cl in (bs_claims(domain, a.bs, a.bscap.split(',')),):
                flags = field_flags(cl, T) if cl.get('captured') else set()
                if v is None:
                    grades = {k: 'n/a' for k in FIELDS}
                    why = {k: err for k in FIELDS}
                else:
                    logo_res = logo_check(cl.get('logo'), cache, ctx, T, 'https://%s/' % domain) if cl.get('captured') else (None, 'not captured')
                    grades, why = grade_site(domain, cl, v, T, logo_res)
                    for k in FIELDS:
                        if grades[k] in ('wrong', 'missing') and k in flags and cl.get('captured'):
                            grades[k] = 'flagged'
                keep = {k: cl.get(k) for k in ('captured', 'source', 'latency_ms', 'credits', 'proxy', 'status_code', 'global_flags', 'confidence', 'error')}
                keep['claims'] = {k: (cl.get(k) if k != 'logo' else (cl['logo'][0] + ':' + cl['logo'][1][:120]) if cl.get('logo') else None) for k in FIELDS if k in cl or k == 'logo'}
                row['tools'][cl['tool']] = {**keep, 'grades': grades, 'why': why}
            if v is not None:
                row['ref'] = {'scheme': v['scheme'], 'dark_share': round(v['dark_share'], 3), 'bg': v['bg'], 'bg_note': v['bg_note'], 'text': v['text'], 'shots': len(v['shots'].list), 'heading_fonts': v['heading_fonts'], 'body_fonts': v['body_fonts'], 'cta': v['cta'], 'title': v['raw'].get('title'), 'url': v['raw'].get('url'), 'fix': v['raw'].get('fix')}
            rows.append(row)
            print(domain, 'gradable' if v else err, ' '.join('%s:%s' % (t, ''.join(x[0] for x in row['tools'][t]['grades'].values())) for t in row['tools']), flush=True)
        browser.close()
    json.dump(rows, open(os.path.join(a.out, 'grades.json'), 'w', encoding='utf8'), indent=1)
    summarize(rows, a.out)


def summarize(rows, out):
    lines = []
    tools = ['brandscrape']
    n = len(rows)
    gr = [r for r in rows if r['gradable']]
    lines.append('sites %d, gradable %d (reference visit failed or hit a gate on %d)' % (n, len(gr), n - len(gr)))
    for t in tools:
        cap = sum(1 for r in rows if r['tools'][t]['captured'])
        lines.append('%s: captured %d/%d' % (t, cap, n))
    lines.append('')
    lines.append('| field | ' + ' | '.join('%s right / wrong / missing / flagged' % t for t in tools) + ' |')
    lines.append('|---|' + '---|' * len(tools))
    for k in FIELDS:
        cells = []
        for t in tools:
            gs = [r['tools'][t]['grades'][k] for r in gr if r['tools'][t]['grades'][k] != 'n/a']
            cells.append('%d / %d / %d / %d (of %d)' % tuple([gs.count(x) for x in ('right', 'wrong', 'missing', 'flagged')] + [len(gs)]))
        lines.append('| %s | %s |' % (k, ' | '.join(cells)))
    open(os.path.join(out, 'summary.md'), 'w', encoding='utf8').write('\n'.join(lines) + '\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
