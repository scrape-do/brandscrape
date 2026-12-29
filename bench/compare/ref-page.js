(async () => {
  const out = { v: 2, url: location.href, title: document.title, vw: innerWidth, vh: innerHeight, dark: matchMedia('(prefers-color-scheme: dark)').matches, errors: [], fix: [] };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  try { await Promise.race([document.fonts.ready, sleep(3000)]); } catch (e) { out.errors.push('fonts ' + e); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = c => { if (!c) return null; cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  // light preference: the remote browser may emulate a dark colour scheme; most visitors (and both tools' canonical
  // output) see the light page. Swap dark/light in prefers-color-scheme media rules and attributes, and render the UA
  // defaults light when the page supports both schemes.
  if (out.dark) {
    const swap = t => t.replace(/prefers-color-scheme\s*:\s*(dark|light)/gi, (m, v) => 'prefers-color-scheme: ' + (v.toLowerCase() === 'dark' ? 'light' : 'dark'));
    const walk = rules => { for (const r of rules) { try { if (r.media && /prefers-color-scheme/i.test(r.media.mediaText)) { r.media.mediaText = swap(r.media.mediaText); out.fix.push('rule'); } if (r.cssRules) walk(r.cssRules); } catch (e) { out.fix.push('rule-error'); } } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { out.fix.push('unreadable'); } }
    for (const el of document.querySelectorAll('link[media], style[media], source[media]')) { const m = el.getAttribute('media'); if (/prefers-color-scheme/i.test(m)) { el.setAttribute('media', swap(m)); out.fix.push('attr'); } }
    const cs = getComputedStyle(document.documentElement).colorScheme || '';
    if (/dark/.test(cs) && /light/.test(cs)) { document.documentElement.style.colorScheme = 'light'; out.fix.push('color-scheme'); }
    const cl = (document.documentElement.className + ' ' + (document.body && document.body.className) + ' ' + document.documentElement.getAttribute('data-theme')).toLowerCase();
    out.jsDark = /\bdark\b|theme-dark|dark-mode/.test(cl);
    await sleep(300);
  }
  // blocking overlays: modal dialogs and their backdrops, and consent banners (a fixed box with cookie wording and an
  // accept/decline button) hide the page; take them out and undo their scroll lock
  const hideOverlays = () => {
    const OVER = /modal|popup|pop-up|overlay|dialog|newsletter|signup|sign-up|subscribe|interstitial/i;
    const pos = el => getComputedStyle(el).position;
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el); if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect(); const cover = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / (innerWidth * innerHeight);
      const named = OVER.test((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '') + ' ' + (el.getAttribute('role') || '')) || el.getAttribute('aria-modal') === 'true';
      if (named && cover > 0.2) { el.style.setProperty('display', 'none', 'important'); out.fix.push('modal ' + ((el.id || el.className || el.tagName) + '').slice(0, 40)); continue; }
      const bga = rgba(s.backgroundColor);
      if (cover > 0.8 && bga && bga[3] >= 0.15 && bga[3] <= 0.95 && !(el.innerText || '').trim()) { el.style.setProperty('display', 'none', 'important'); out.fix.push('backdrop'); }
    }
    const CONSENT_BTN = /^(ok,?\s*)?(got it|i agree|agree( and close)?|accept( all)?( cookies)?|allow( all)?( cookies)?|reject( all)?( cookies)?|decline( all| optional)?|deny( all)?|dismiss|close|continue|only necessary|necessary only|ok|okay|adjust preferences|cookie settings|manage (cookies|preferences))[.!]?$/i;
    for (const b of document.querySelectorAll('button, a, [role="button"]')) {
      if (!CONSENT_BTN.test((b.innerText || b.getAttribute('aria-label') || '').trim())) continue;
      let top = null; for (let e = b.parentElement; e && e !== document.body; e = e.parentElement) { const p = pos(e); if (p === 'fixed' || p === 'sticky') top = e; }
      if (top && getComputedStyle(top).display === 'none') continue;
      if (top && /cookie|consent|privacy|your data|tracking/i.test((top.innerText || '').slice(0, 3000)) && top.getBoundingClientRect().height < innerHeight * 0.8) { top.style.setProperty('display', 'none', 'important'); out.fix.push('consent ' + ((top.id || top.className || top.tagName) + '').slice(0, 40)); }
    }
    if (out.fix.some(f => /^(modal|consent)/.test(f))) for (const e of [document.documentElement, document.body]) if (e && getComputedStyle(e).overflow === 'hidden') e.style.setProperty('overflow', 'visible', 'important');
  };
  try { hideOverlays(); } catch (e) { out.errors.push('overlay ' + e); }
  window.__refHide = () => { try { hideOverlays(); } catch (e) { /* keep going */ } };
  const watch = setInterval(window.__refHide, 400); setTimeout(() => clearInterval(watch), 45000);
  const hex = c => { const a = rgba(c); if (!a || a[3] < 0.5) return null; return '#' + a.slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(); };
  const alpha = c => { const a = rgba(c); return a ? a[3] : 0; };
  const fams = s => (s || '').split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const loaded = new Set(), declared = new Set();
  try { document.fonts.forEach(f => { const n = f.family.replace(/^["']|["']$/g, '').toLowerCase(); declared.add(n); if (f.status === 'loaded') loaded.add(n); }); } catch (e) { out.errors.push('fontset ' + e); }
  // the family that most likely painted the text: the first that is a loaded web font, or not a web font at all
  const rendered = list => list.find(f => loaded.has(f.toLowerCase()) || !declared.has(f.toLowerCase())) || list[0] || null;
  const visible = el => {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    if (r.right < 0 || r.left > innerWidth || r.bottom + scrollY < 0) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.1) return false; if (s.clip && s.clip !== 'auto' && /rect\(0/.test(s.clip)) return false; if (s.clipPath && /inset\(50%/.test(s.clipPath)) return false; }
    return true;
  };
  const font = el => { const s = getComputedStyle(el), f = fams(s.fontFamily); return { family: s.fontFamily.slice(0, 200), first: f[0] || null, rendered: rendered(f), size: s.fontSize, weight: s.fontWeight, color: hex(s.color), text: (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), y: Math.round(el.getBoundingClientRect().top + scrollY) }; };
  // what shows at a point: the topmost element that paints (a picture, a background image or gradient, an opaque fill)
  const paintAt = (x, y, skip) => {
    let stack = []; try { stack = document.elementsFromPoint(x, y); } catch (e) { return null; }
    for (const e of stack) {
      if (skip && skip.contains(e) && e !== skip) continue;
      if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg)$/i.test(e.tagName) && e !== skip) return 'image';
      const s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') return /gradient/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage) ? 'gradient' : 'image';
      if (alpha(s.backgroundColor) >= 0.9) return hex(s.backgroundColor);
    }
    return hex(getComputedStyle(document.documentElement).backgroundColor) || hex(getComputedStyle(document.body).backgroundColor) || '#FFFFFF';
  };
  try {
    const h1 = [...document.querySelectorAll('h1')].find(e => visible(e) && (e.innerText || '').trim());
    out.h1 = h1 ? { ...font(h1), behind: null } : null;
    let big = null, bigSize = 0;
    for (const el of document.querySelectorAll('body *')) {
      if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = el.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) continue;
      const sz = parseFloat(getComputedStyle(el).fontSize); if (sz > bigSize && visible(el)) { bigSize = sz; big = el; }
    }
    out.largestText = big ? font(big) : null;
  } catch (e) { out.errors.push('heading ' + e); }
  // most prominent filled call to action in the first two screens
  try {
    const lum = h => { const c = rgba(h).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const behindUp = el => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage && /url\(/.test(s.backgroundImage)) return 'image'; if (alpha(s.backgroundColor) >= 0.9) return hex(s.backgroundColor); } return hex(getComputedStyle(document.documentElement).backgroundColor) || '#FFFFFF'; };
    const cands = [];
    for (const el of document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]')) {
      const r = el.getBoundingClientRect(); const area = r.width * r.height;
      if (area < 1200 || area > 80000 || r.height > 120 || r.top + scrollY > 2 * innerHeight || !visible(el)) continue;
      const label = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
      if (label.length < 2 || label.length > 40) continue;
      let fillEl = el, s = getComputedStyle(el);
      if (alpha(s.backgroundColor) < 0.9) { const kid = [...el.querySelectorAll('*')].find(k => { const kr = k.getBoundingClientRect(); return kr.width >= r.width * 0.9 && kr.height >= r.height * 0.9 && alpha(getComputedStyle(k).backgroundColor) >= 0.9; }); if (!kid) continue; fillEl = kid; s = getComputedStyle(kid); }
      const fill = hex(s.backgroundColor); if (!fill) continue;
      const back = behindUp(el.parentElement);
      const c = back && back !== 'image' ? contrast(fill, back) : 3;
      if (back && back !== 'image' && c < 1.15) continue;
      const textEl = [...el.querySelectorAll('*')].find(k => [...k.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) || el;
      cands.push({ fill, text: hex(getComputedStyle(textEl).color), radius: s.borderTopLeftRadius, height: Math.round(r.height), width: Math.round(r.width), label: label.slice(0, 40), y: Math.round(r.top + scrollY), behind: back, score: Math.round(Math.sqrt(area) * (r.top < innerHeight ? 2 : 1) * Math.min(c, 5)) });
    }
    out.cta = cands.sort((a, b) => b.score - a.score).slice(0, 3);
  } catch (e) { out.errors.push('cta ' + e); }
  // the first four screens, scrolled one at a time: what shows on a grid of points (the visible background), and every
  // text run in view with what shows behind it. Body text: not a link, button or heading, not in a header, nav or footer.
  try {
    out.htmlBg = hex(getComputedStyle(document.documentElement).backgroundColor); out.bodyBg = document.body ? hex(getComputedStyle(document.body).backgroundColor) : null;
    const tally = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    const first = new Map(), page = new Map(), groups = new Map(), heads = new Map(), done = new Set();
    const H = document.documentElement.scrollHeight;
    out.pageH = H;
    for (let s = 0; s < 4 && (s === 0 || s * innerHeight < H); s++) {
      scrollTo({ top: s * innerHeight, behavior: 'instant' }); await sleep(s ? 500 : 50);
      if (s) try { hideOverlays(); } catch (e) { /* later overlays */ }
      for (let i = 1; i <= 12; i++) for (let j = 1; j <= 8; j++) { const b = paintAt(innerWidth * i / 13, innerHeight * j / 9); if (b) { tally(page, b); if (!s) tally(first, b); } }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(), k = 0; n && k < 30000; n = walker.nextNode(), k++) {
        const t = n.textContent.trim(); if (t.length < 2) continue;
        const el = n.parentElement; if (!el || done.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|CODE|PRE|OPTION)$/.test(el.tagName)) continue;
        const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
        done.add(el);
        if (!visible(el)) continue;
        const st = getComputedStyle(el), sz = parseFloat(st.fontSize);
        const behind = paintAt(Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width, 40) / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), el);
        const f = fams(st.fontFamily);
        const len = el.closest('h1, h2, h3') ? 0 : t.length;
        if (el.closest('h1, h2, h3')) {
          const key = [f[0], st.color, behind].join('|');
          const g = heads.get(key) || { first: f[0] || null, rendered: rendered(f), color: hex(st.color), behind, chars: 0, size: st.fontSize, sample: t.slice(0, 40) };
          g.chars += t.length; heads.set(key, g); continue;
        }
        if (sz < 12 || sz > 24 || el.closest('a, button, [role="button"], header, nav, footer, [role="navigation"], [role="contentinfo"], label, select')) continue;
        const key = [f[0], st.fontSize, st.fontWeight, st.color, behind].join('|');
        const g = groups.get(key) || { first: f[0] || null, rendered: rendered(f), family: st.fontFamily.slice(0, 160), size: st.fontSize, weight: st.fontWeight, color: hex(st.color), behind, chars: 0, sample: t.slice(0, 50) };
        g.chars += len; groups.set(key, g);
      }
    }
    scrollTo({ top: 0, behavior: 'instant' }); await sleep(600);
    const top = m => [...m].filter(([k]) => k !== 'image' && k !== 'gradient').sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ c, n }));
    out.bgFirst = top(first).slice(0, 4); out.bgPage = top(page).slice(0, 4);
    const tot = [...page.values()].reduce((a, b) => a + b, 0) || 1;
    out.imageShare = +(((page.get('image') || 0) + (page.get('gradient') || 0)) / tot).toFixed(3);
    const total = [...groups.values()].reduce((a, g) => a + g.chars, 0) || 1;
    out.body = [...groups.values()].sort((a, b) => b.chars - a.chars).slice(0, 8).map(g => ({ ...g, share: +(g.chars / total).toFixed(3) }));
    const htot = [...heads.values()].reduce((a, g) => a + g.chars, 0) || 1;
    out.headings = [...heads.values()].sort((a, b) => b.chars - a.chars).slice(0, 5).map(g => ({ ...g, share: +(g.chars / htot).toFixed(3) }));
  } catch (e) { out.errors.push('scan ' + e); }
  out.url = location.href; out.title = document.title;
  out.siteName = (document.querySelector('meta[property="og:site_name"]') || {}).content || null;
  return out;
})()
