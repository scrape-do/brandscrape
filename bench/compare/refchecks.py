"""Reference-visit checks for checker v2 (bench/audit2.mjs): button_matches and fonts_match for brandscrape's output.

  python -P bench/compare/refchecks.py --caps <capture dir> --outputs <outputs dir> --ref <reference dir> --out <json>

Uses the reference visit and the colour/font helpers of compare.py (thresholds from bench/compare/CHECKS.md):
  button_matches  pass: the primary button's fill is within same_dE of one of the reference's top cta_top CTA fills;
                  fail: another fill, or no primary button while the reference has a filled CTA; n/a: no filled CTA on
                  the reference, no reference.
  fonts_match     pass: the heading family matches the reference h1 (first or rendered family) or any reference heading
                  group (h1-h3 text runs) with >= 20% of heading characters, AND the body family matches the body-text
                  group with the most characters or any body group with >= 20% of body characters. Same family =
                  compare.py's font rule, plus trailing weight numbers dropped (HelveticaNeueLTW05-75Bold =
                  HelveticaNeueLTW05-65Medium). fail: a family matches none, or is missing; n/a: no reference text.
Writes {domain: {button_matches: pass|fail|n/a, fonts_match: pass|fail|n/a, why: {...}}}.
"""
import argparse, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare as C  # noqa: E402

SHARE = 0.2


def fam(n, T):
    n = C.font_norm(n)
    if not n:
        return None
    f = C.font_family(n, T['font_suffixes'])
    f2 = re.sub(r'\d+$', '', f)
    f2 = C.font_family(f2, T['font_suffixes']) if f2 else f
    return f2 if len(f2) >= 3 else f


def match(tool, refs, T):
    t = C.font_norm(tool)
    if not t:
        return None
    refs = [r for r in refs if C.font_norm(r)]
    if not refs:
        return None
    if C.font_match(tool, refs, T):
        return True
    tf = fam(tool, T)
    return any(tf == fam(r, T) for r in refs)


def check(domain, caps, outputs, refdir, T):
    out = {'why': {}}
    cl = C.bs_claims(domain, outputs, [caps])
    if not cl.get('captured'):
        return {'button_matches': 'n/a', 'fonts_match': 'n/a', 'why': {'all': 'no output'}}
    v, err = C.ref_view(domain, refdir, T)
    if v is None:
        return {'button_matches': 'n/a', 'fonts_match': 'n/a', 'why': {'all': err}}
    ref = v['raw']
    # button
    if not v['cta']:
        out['button_matches'], out['why']['button'] = 'n/a', 'no filled CTA on the reference'
    elif C.hex_rgb(cl.get('button_fill')) is None:
        out['button_matches'], out['why']['button'] = 'fail', 'no primary button; reference CTA %s' % v['cta'][0].get('fill')
    else:
        d = min(C.d9(cl['button_fill'], c.get('fill')) for c in v['cta'])
        out['button_matches'] = 'pass' if d <= T['same_dE'] else 'fail'
        out['why']['button'] = '%s vs %s dE %.3f' % (cl['button_fill'], [c.get('fill') for c in v['cta']], d)
    # fonts
    h = ref.get('h1') or ref.get('largestText') or {}
    hrefs = [h.get('first'), h.get('rendered')] + [g.get('first') for g in (ref.get('headings') or []) if g.get('share', 0) >= SHARE]
    body = ref.get('body') or []
    brefs = ([body[0].get('first'), body[0].get('rendered')] if body else []) + [g.get('first') for g in body if g.get('share', 0) >= SHARE]
    mh, mb = match(cl.get('heading_font'), hrefs, T), match(cl.get('body_font'), brefs, T)
    if not [r for r in hrefs if C.font_norm(r)] and not [r for r in brefs if C.font_norm(r)]:
        out['fonts_match'] = 'n/a'
    else:
        parts = []
        if [r for r in hrefs if C.font_norm(r)]:
            parts.append(mh is True)
        if [r for r in brefs if C.font_norm(r)]:
            parts.append(mb is True)
        out['fonts_match'] = 'pass' if all(parts) else 'fail'
    out['why']['fonts'] = 'heading %r vs %r; body %r vs %r' % (cl.get('heading_font'), sorted(set(x for x in hrefs if x)), cl.get('body_font'), sorted(set(x for x in brefs if x)))
    out['heading_ok'], out['body_ok'] = mh, mb
    return out


def main():
    ap = argparse.ArgumentParser()
    for k in ('--caps', '--outputs', '--ref', '--out'):
        ap.add_argument(k, required=True)
    ap.add_argument('--checks', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'CHECKS.md'))
    a = ap.parse_args()
    T = C.load_thresholds(a.checks, True)
    doms = sorted(f[:-5] for f in os.listdir(a.caps) if f.endswith('.json') and not f.startswith('_') and f != 'audit.json')
    res = {d: check(d, a.caps, a.outputs, a.ref, T) for d in doms}
    json.dump(res, open(a.out, 'w', encoding='utf8'), indent=1)
    for k in ('button_matches', 'fonts_match'):
        vals = [r[k] for r in res.values()]
        print('%s: pass %d, fail %d, n/a %d' % (k, vals.count('pass'), vals.count('fail'), vals.count('n/a')))


if __name__ == '__main__':
    main()
