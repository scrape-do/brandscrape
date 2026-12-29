(async (CFG = {}) => {
  const T0 = performance.now();
  const now = () => Math.round(performance.now() - T0);
  // a time budget: waits shrink and long walks stop early, so the probe always returns what it has
  const BUDGET = CFG.budget || 30000, left = () => BUDGET - now();
  const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
  // instant: scroll-behavior: smooth would turn every jump into a slow animation
  const jump = y => scrollTo({ top: y, left: 0, behavior: 'instant' });
  // back to the top, and stay there: a smooth-scroll library may animate a jump or undo it; every page y is read
  // as viewport y + scrollY, so a page left mid-scroll shifts everything
  const toTop = async () => { for (let k = 0; k < 12; k++) { jump(0); if (document.scrollingElement) document.scrollingElement.scrollTop = 0; await sleep(k ? 60 : 20); if (scrollY === 0) return; } };
  const html = document.documentElement;
  const timing = {}, errors = [], warnings = [], fixes = [], overlays = [];
  const mark = k => { timing[k] = now(); };
  const warn = (code, msg) => { if (!warnings.some(w => w.code === code)) warnings.push({ code, msg: String(msg || '').slice(0, 200) }); };
  const oops = (phase, e) => { if (errors.length < 12) errors.push({ phase, error: String((e && e.message) || e).slice(0, 160), at: String((e && e.stack) || '').split('\n')[1] || '' }); };
  const safe = (phase, fn, dflt) => { try { return fn(); } catch (e) { oops(phase, e); return dflt; } };
  // children as an array: some pages give custom elements a `children` that is not a collection
  // (a shadow host's rendered children: its shadow root's, with each <slot> replaced by what is slotted into it)
  const kidsOf = el => {
    const sr = el && el.shadowRoot, c = sr ? sr.children : el && el.children;
    const out = c && c.length >= 0 ? Array.prototype.slice.call(c) : [];
    return sr ? out.flatMap(k => k.tagName === 'SLOT' ? k.assignedElements({ flatten: true }) : /^(STYLE|SCRIPT|LINK)$/.test(k.tagName) ? [] : [k]) : out;
  };
  const cls = el => (!el ? '' : typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || '').slice(0, 120);
  // open shadow roots (web components) are laid out like the rest of the page: every walk goes through them
  let SR = [];
  const findShadows = () => { const out = []; const walk = r => { const a = r.querySelectorAll('*'); for (let i = 0; i < a.length && out.length < 400; i++) if (a[i].shadowRoot) { out.push(a[i].shadowRoot); walk(a[i].shadowRoot); } }; try { walk(document); } catch (e) {} SR = out; return out; };
  const qsa = sel => { const o = [...document.querySelectorAll(sel)]; for (const r of SR) { try { o.push(...r.querySelectorAll(sel)); } catch (e) {} } return o; };
  // the parent in the rendered tree: a slotted element's slot, a shadow root's host
  const up = el => el.assignedSlot || el.parentElement || (el.parentNode && el.parentNode.host) || null;
  const within = (x, el) => { for (let p = x; p; p = up(p)) if (p === el) return true; return false; };
  // inside one element, the shadow roots of its descendants included
  const qsaIn = (el, sel) => { const o = [...el.querySelectorAll(sel)]; for (const r of SR) if (within(r.host, el)) o.push(...r.querySelectorAll(sel)); return o; };
  const closest = (el, sel) => { let r = el.closest(sel); for (let p = el; !r && SR.length && p;) { const h = p.getRootNode().host; if (!h) break; r = h.closest(sel); p = h; } return r; };
  // every element in document order, each shadow root's content right after its host
  const deepAll = () => { const out = []; const add = r => { const a = r.querySelectorAll('*'); for (let i = 0; i < a.length && out.length < 40000; i++) { out.push(a[i]); if (a[i].shadowRoot) add(a[i].shadowRoot); } }; if (document.body) add(document.body); return out; };
  const shadowText = () => { let n = 0; for (const r of SR) { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode()) && n < 20000) if (t.parentElement && !/^(STYLE|SCRIPT)$/.test(t.parentElement.tagName)) n += t.textContent.trim().length; } return n; };
  const textLen = () => { try { return ((document.body && document.body.innerText) || '').trim().length + (SR.length ? shadowText() : 0); } catch (e) { return 0; } };
  // the site's registrable name: "vanguard" for corporate.vanguard.com, "bbc" for bbc.co.uk
  const SITE = (p => p.slice(p.length >= 3 && p[p.length - 2].length <= 3 && p[p.length - 1].length === 2 ? -3 : -2).join('.'))(location.hostname.replace(/^www\d?\./, '').split('.'));
  const ROOT = SITE.split('.')[0].toLowerCase(), ROOTL = ROOT.replace(/[^a-z0-9]/g, '');
  // asked for a site's root: the page landed on is its home page, so a link to it is a home link too
  const askedRoot = (() => { try { return new URL(CFG.url || location.href).pathname.replace(/\/+$/, '') === ''; } catch (e) { return false; } })();
  const bareHost = h => h.replace(/^www\d?\./, '');
  // every path segment a locale ("/en/us/", "/en-gb") or a home-page word ("/index.html", "/homepage"), as the scorer
  // reads it; or the landed page itself
  const isHomeHref = h => {
    if (!h || h.startsWith('#')) return false;
    try {
      const u = new URL(h, location.href); if (bareHost(u.host) !== bareHost(location.host)) return false;
      const segs = u.pathname.split('/').filter(Boolean).map(x => x.replace(/\.(html?|aspx|php)$/i, ''));
      return (segs.length <= 3 && segs.every(x => /^[a-z]{2}([-_][a-z]{2,4})?$/i.test(x) || /^(home|homepage|index|default|start|startseite|accueil|inicio)$/i.test(x))) || (askedRoot && u.pathname.replace(/\/+$/, '') === location.pathname.replace(/\/+$/, ''));
    } catch (e) { return false; }
  };
  // a home link drawn by a picture: the page's own logo
  const homeLogo = el => qsaIn(el, 'a[href]').some(a => isHomeHref(a.getAttribute('href')) && qsaIn(a, 'img,svg,picture').some(x => x.getBoundingClientRect().width > 8));
  findShadows();
  try { await Promise.race([document.fonts.ready, sleep(Math.min(2500, left()))]); } catch (e) {}
  // a page still rendering (an app shell with no text yet): wait for its text, 8s at most
  for (let t = 0, n = textLen(), same = 0; n < 400 && t < 8000 && same < 3 && left() > 15000; t += 400) { await sleep(400); const m = textLen(); same = m > 40 && m === n ? same + 1 : 0; n = m; }
  // and for a header: no link at the top of the page yet means it is still being rendered (3s at most)
  // (a skip link sits there before the header does: it needs a real size)
  const topLink = () => { try { return qsa('a[href]').some(a => { const r = a.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top + scrollY < 240; }); } catch (e) { return true; } };
  for (let t = 0; t < 3000 && left() > 15000 && !topLink(); t += 300) { await sleep(300); findShadows(); }
  findShadows();
  mark('content');
  // overlays (consent banners, welcome, locale and sign-up modals, chat widgets) cover the page and lock its
  // scroll: hide them, before the scroll pass and again whenever late ones arrive
  const OVERLAY_SEL = '[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=consent i],[id*=onetrust i],[class*=onetrust i],[id*=gdpr i],[class*=gdpr i],[id*=didomi i],[id*=usercentrics i],[id^=sp_message],[class*=osano-cm],[id*=truste i],[class*=cmp i][class*=banner i],[aria-modal=true],[role=dialog],[role=alertdialog],dialog[open],[class*=modal i][class*=open i],[id*=geo i][class*=popup i],[class*=locale i][class*=modal i],[class*=country i][class*=selector i]';
  const CHAT_SEL = '#hubspot-messages-iframe-container,.intercom-lightweight-app,#intercom-container,iframe[name^=intercom],[id^=drift-widget],#drift-frame-controller,#drift-frame-chat,#launcher[title],iframe[src*=zdassets],#chat-widget-container,[class*=chat-widget i],[id*=chat-widget i],#tawk-bubble-container,.crisp-client,#tidio-chat,#gorgias-chat-container,#fc_frame,#olark-wrapper,[id^=attentive_],iframe[id^=attentive],.kl-private-reset-css-Xuajs1,#credential_picker_container';
  const CONSENT_TXT = /cookie|consent|gdpr|tracking technolog|your privacy|privacy (choices|preferences|settings)|terms (of (use|service)|and conditions|& conditions)/i;
  const CONSENT_BTN = /^(accept|reject|decline|deny|allow|agree|i agree|got it|ok|okay|understood|i understand|dismiss|manage|customi[sz]e|cookie settings|preferences|continue without|only (necessary|essential)|(necessary|essential) only)\b/i;
  // in the flow of the page only a yes/no answer counts (a footer has "Cookie settings" links too)
  const CONSENT_ACT = /^(accept|reject|decline|deny|allow|agree|i agree|got it|ok|okay|understood|i understand|continue without)\b/i;
  const consentBox = (el, rx = CONSENT_BTN) => CONSENT_TXT.test((el.innerText || '').slice(0, 4000)) && [...el.querySelectorAll('button,a,[role=button],input[type=button],input[type=submit]')].some(b => { const t = (b.innerText || b.value || '').trim(); return t.length < 40 && rx.test(t); });
  // a box holding <main>, a non-consent h1 or a whole menu is the page itself (a consent dialog may list 40+ vendor links)
  const isPage = el => !!el.querySelector('main') || [...el.querySelectorAll('h1')].some(h => !CONSENT_TXT.test(h.innerText || '')) || (el.querySelectorAll('a').length > 40 && !CONSENT_TXT.test((el.innerText || '').slice(0, 2000)));
  let dismissed = 0;
  // hidden by an attribute rule too: a consent script that rewrites the banner's inline style brings it back otherwise
  let hideRule = null;
  const hide = (el, why, r) => {
    el.style.setProperty('display', 'none', 'important'); el.setAttribute('data-bs-hide', ''); dismissed++;
    if (!hideRule) { hideRule = document.createElement('style'); hideRule.textContent = '[data-bs-hide]{display:none!important}'; (document.head || html).appendChild(hideRule); }
    if (overlays.length < 24) overlays.push({ why, tag: el.tagName.toLowerCase(), id: (el.id || '').slice(0, 40), cls: cls(el).slice(0, 50), b: [r.left, r.top, r.width, r.height].map(Math.round), t: now() });
  };
  // a dialog inside counts only when it is open (a header often holds a closed menu or search dialog)
  const openDialog = el => [...el.querySelectorAll('[aria-modal=true],[role=dialog],[role=alertdialog]')].some(d => { const r = d.getBoundingClientRect(); return r.width > 40 && r.height > 20 && getComputedStyle(d).visibility !== 'hidden'; });
  const unblock = () => {
    const vw = innerWidth, vh = innerHeight, atTop = scrollY < vh * 0.3;
    if (SR.length || document.querySelector('[id*=usercentrics i]')) findShadows();
    for (const el of qsa(CHAT_SEL)) { const r = el.getBoundingClientRect(); if (r.width && !isPage(el)) hide(el, 'chat', r); }
    for (const el of SR.length ? deepAll() : document.querySelectorAll('body *')) {
      const s = getComputedStyle(el), fixed = s.position === 'fixed';
      if (s.display === 'none' || !(fixed || s.position === 'sticky') || s.visibility === 'hidden') continue;
      // (a named consent banner or dialog still fading in is hidden too: it is on screen a moment later)
      if (parseFloat(s.opacity) < 0.05 && !(fixed && el.matches(OVERLAY_SEL))) continue;
      const r = el.getBoundingClientRect(); if (r.width < 40 || r.height < 20 || isPage(el)) continue;
      const big = r.width * r.height >= vw * vh * 0.45, z = parseInt(s.zIndex, 10) || 0;
      const named = el.matches(OVERLAY_SEL) || openDialog(el);
      // the page's own bar (its logo links home, next to a menu) stays, unless it is a consent box
      if ((el.matches('header,nav,[role=banner]') || el.querySelectorAll('a[href]').length >= 3) && r.top < 300 && homeLogo(el) && !consentBox(el)) continue;
      // unnamed layers only count at the top of the page: further down, a fixed box is usually a pinned section
      // of a scroll story (it turns fixed as the page scrolls past it)
      let why = !fixed ? null : named ? 'named' : atTop && big && (z >= 50 || el.tagName === 'IFRAME') ? 'cover' : null;
      // an empty see-through layer over the whole screen: the dimmer behind a modal
      if (!why && atTop && fixed && big && !(el.innerText || '').trim() && (/,\s*0?\.\d+\)$/.test(s.backgroundColor) || (s.backdropFilter || 'none') !== 'none')) why = 'dimmer';
      // a small box in a bottom corner: chat launchers, accessibility and feedback buttons
      if (!why && atTop && fixed && r.width <= 480 && r.height <= 760 && r.bottom >= vh - 200 && (r.right >= vw - 80 || r.left <= 80) && el.querySelectorAll('a').length <= 6 && !el.querySelector('nav') && !el.closest('header,nav')) why = 'corner';
      if (!why && (!big || named) && consentBox(el)) why = 'consent';
      if (!why) continue;
      if (why === 'cover' && r.top <= 2 && r.height <= 220) continue; // a fixed header bar
      // a see-through layer (pointer-events: none) blocks nothing: it only positions what sits in it (a header,
      // a hero background, a toaster)
      if (s.pointerEvents === 'none' && /^(cover|dimmer|corner)$/.test(why)) continue;
      hide(el, why, r);
    }
    // consent and terms banners in the flow of the page (a bar above the header)
    for (const el of document.querySelectorAll(OVERLAY_SEL + ',[id*=banner i],[class*=banner i],[class*=notice i]')) {
      const r = el.getBoundingClientRect(); if (r.width < 200 || r.height < 30 || r.height > 400 || isPage(el)) continue;
      if (consentBox(el, CONSENT_ACT)) hide(el, 'consent', r);
    }
    // scroll locks: overflow hidden on the root, or the body pinned with position: fixed
    if (dismissed) for (const e of [html, document.body]) {
      if (!e) continue; const es = getComputedStyle(e);
      if (es.overflowY === 'hidden') e.style.setProperty('overflow', 'visible', 'important');
      if (es.position === 'fixed') { e.style.setProperty('position', 'static', 'important'); e.style.setProperty('top', 'auto', 'important'); }
    }
    unlock();
  };
  // a page locked to one window (a modal's script clips the root or pins the body with fixed or absolute + inset 0)
  // while the body holds a whole page: release it, whenever it happens
  const unlock = () => {
    const b = document.body;
    if (!b || html.scrollHeight > innerHeight * 1.3 || b.scrollHeight <= innerHeight * 1.3) return;
    for (const e of [html, b]) {
      const es = getComputedStyle(e);
      if (es.overflowY !== 'visible') e.style.setProperty('overflow-y', 'visible', 'important');
      if (/^(fixed|absolute)$/.test(es.position)) { e.style.setProperty('position', 'static', 'important'); e.style.setProperty('inset', 'auto', 'important'); }
      e.style.setProperty('height', 'auto', 'important'); e.style.setProperty('max-height', 'none', 'important');
    }
    if (!fixes.some(f => f.fix === 'unlock')) fixes.push({ fix: 'unlock', to: html.scrollHeight, t: now() });
  };
  safe('unblock', unblock);
  // a modal can open later (on a timer, or on scroll) and lock the page again: keep watching until the
  // screenshot after this script has been taken; throttled, so a page that never stops changing still gets checked
  let ubDue = 0;
  new MutationObserver(() => { if (ubDue) return; ubDue = setTimeout(() => { ubDue = 0; safe('unblock', unblock); }, 250); }).observe(document.body || html, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open', 'aria-modal', 'style'] });
  // a page that scrolls inside a box (an app shell, a snap scroller, a locked body) shows one screen: let the box
  // grow to its content so the whole page is in the document
  // the box gets a fixed height (its content height) and clips: a script that sizes things from the box's height
  // would otherwise grow it without end
  let rolled = null;
  const unroll = () => {
    if (rolled) { const h = rolled.scrollHeight; if (h > rolled.clientHeight && h < Math.max(30000, rolled.clientHeight * 2)) rolled.style.setProperty('height', h + 'px', 'important'); return; }
    if (html.scrollHeight > innerHeight * 1.3) return;
    let box = null, ex = 200;
    for (const el of [document.body, ...document.querySelectorAll('body *')]) {
      if (!el || el.clientHeight < innerHeight * 0.5 || el.clientWidth < innerWidth * 0.5 || el.scrollHeight - el.clientHeight <= ex) continue;
      if (getComputedStyle(el).overflowY === 'visible') continue;
      box = el; ex = el.scrollHeight - el.clientHeight;
    }
    if (!box) return;
    const from = html.scrollHeight, sh = box.scrollHeight;
    for (let p = box; p && p !== document; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (p === box) { p.style.setProperty('overflow', 'hidden', 'important'); p.style.setProperty('height', sh + 'px', 'important'); p.style.setProperty('max-height', 'none', 'important'); }
      else if (ps.overflowY !== 'visible' || ps.overflowX !== 'visible') p.style.setProperty('overflow', 'visible', 'important');
      if (ps.contain !== 'none') p.style.setProperty('contain', 'none', 'important');
      if (ps.position === 'fixed') p.style.setProperty('position', 'absolute', 'important');
    }
    rolled = box;
    fixes.push({ fix: 'unroll', tag: box.tagName.toLowerCase(), cls: cls(box).slice(0, 50), from, to: html.scrollHeight });
  };
  safe('unroll', unroll);
  mark('unblock');
  // scroll pass: lazy sections and reveal-on-scroll content render before anything is measured
  for (let y = 0, i = 0; y < Math.min(html.scrollHeight, 16000) && i < 16 && left() > 12000; y += innerHeight * 0.9, i++) { jump(y); await sleep(90); }
  // content fetched by those sections (personalised cards, carousels) lands next: wait for 400ms without
  // new nodes, 3s at most
  await new Promise(res => { let t = setTimeout(done, 400); const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(done, 400); }); const cap = setTimeout(done, Math.min(3000, Math.max(0, left() - 12000))); function done() { mo.disconnect(); clearTimeout(cap); clearTimeout(t); res(); } mo.observe(document.body || html, { childList: true, subtree: true }); });
  safe('unblock', unblock); safe('unroll', unroll);
  mark('settled');
  // snap every transition to its end state so nothing is measured mid-fade (scroll effects, hover-outs)
  const still = document.createElement('style');
  still.textContent = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important}';
  (document.head || html).appendChild(still);
  // entrance animations (a headline fading in on a delay) jump to their end state too; endless ones
  // (marquees, spinners) cannot finish and are left running
  const finishAnimations = () => { try { for (const a of document.getAnimations()) { try { a.finish(); } catch (e) {} } } catch (e) {} };
  finishAnimations();
  await toTop(); await sleep(230);
  finishAnimations();
  safe('unlock', unlock);
  // the layout width: a scroll-locked or styled root can report a narrower clientWidth than the page uses
  const VW = Math.min(innerWidth, Math.max(html.clientWidth || 0, (document.body && document.body.clientWidth) || 0)) || innerWidth, VH = innerHeight, PAGE_H = Math.max(html.scrollHeight, VH);
  const LIMIT_Y = VH * 3;
  const env = { iw: innerWidth, ih: innerHeight, cw: html.clientWidth, sw: screen.width, dpr: devicePixelRatio, ready: document.readyState, lang: navigator.language, tz: safe('tz', () => Intl.DateTimeFormat().resolvedOptions().timeZone, null) };
  // a stop for long walks: true once the time budget is spent (and says which phase was cut)
  const spent = phase => { if (left() > 0) return false; warn('budget', `time budget spent: ${phase} cut short`); return true; };
  // what the capture says about itself: another site, one screen, a blank page, a gate, leftovers
  const GATE = /access denied|verify (that )?you are (a )?human|are you a robot|just a moment|checking your browser|attention required|pardon our interruption|request (was )?(blocked|rejected)|unusual (traffic|activity)|suspicious activity|automated (access|requests|queries)|you have been blocked|enable (javascript and )?cookies to continue|security check|press (&|and) hold|captcha/i;
  const REGION = /^(please )?(select|choose|pick) (a |your )?(country|region|location|language)/i;
  let emptyTop = false;
  const checks = B => {
    const want = CFG.width || 1440, host = u => { try { return new URL(u).hostname.replace(/^(www\d?|en|us|en-us)\./, ''); } catch (e) { return ''; } };
    // (some sessions report a 1440px window but lay the page out at the screen's 1366px: the layout width counts)
    if (innerWidth < want - 20 || VW < want - 40) warn('narrow_viewport', `laid out at ${Math.min(innerWidth, VW)}px, not ${want}px (screen ${screen.width}px)`);
    const a = CFG.url ? host(CFG.url) : '', b = host(location.href);
    if (a && b && a !== b) warn(a.split('.').slice(-2).join() === b.split('.').slice(-2).join() ? 'subdomain' : 'redirected', `asked for ${a}, landed on ${b}`);
    const tl = textLen();
    if (PAGE_H <= VH * 1.3) warn('one_screen', `the page is ${PAGE_H}px tall for a ${VH}px viewport${fixes.length ? ' after unrolling its scroll box' : ''}`);
    if (tl < 150) warn(tl ? 'thin_page' : 'blank_page', `${tl} characters of text`);
    // a gate is the page's title or headline, or most of a short page; a form's reCAPTCHA notice is not one
    const heads = [document.title, ...qsa('h1').slice(0, 2).map(h => h.innerText || '')].map(t => t.trim()).filter(Boolean);
    const thin = tl < 1500, body = thin && document.body ? (document.body.innerText || '').replace(/[^.\n]*recaptcha[^.\n]*/gi, '') : '';
    const g = [...heads, body].find(t => GATE.test(t)) || ((thin && document.querySelector('iframe[src*=captcha-delivery],iframe[src*=challenges],iframe[src*=hcaptcha]')) || /captcha|challenge|access-denied|blocked|punish/i.test(location.pathname + location.search) ? location.href : null);
    if (g) warn('gate', g.slice(0, 120));
    const rp = [...heads, ...qsa('h2').slice(0, 2).map(h => (h.innerText || '').trim())].find(t => REGION.test(t)) || (/regionpicker|country-?select|choose-?country/i.test(location.href) ? location.href : null);
    if (rp) warn('region_picker', rp.slice(0, 120));
    // consent buttons still on screen after every pass
    const btn = B && B.ctl.find(c => c.t && c.t.length < 40 && CONSENT_ACT.test(c.t) && B.text.some(t => Math.abs(t.b[1] - c.b[1]) < 400 && /cookie|consent|tracking|privacy/i.test(t.t)));
    if (btn) warn('consent_left', `"${btn.t}" at y ${btn.b[1]}`);
    const atTop = x => x.b[1] < 150 && x.b[1] + x.b[3] > 0;
    if (B && tl >= 150 && !B.text.some(atTop) && !B.ctl.some(atTop) && !B.media.some(atTop)) emptyTop = true;
    // the page's own CSS did not apply (a stylesheet that failed to load): browser-default serif text and default
    // blue links; every colour and font measured is the browser's, not the site's
    const failed = [...document.querySelectorAll('link[rel~="stylesheet"]')].filter(l => !l.disabled && !l.sheet).length;
    const serif = /^"?(times new roman|times|serif)"?$/i.test(((document.body && getComputedStyle(document.body).fontFamily) || '').split(',')[0].trim());
    const links = B ? B.ctl.filter(c => c.tag === 'a' && c.s != null) : [], blue = links.filter(c => /^#0000ee/.test((B.styles[c.s] || [])[3] || '')).length;
    if (serif && (failed || (links.length >= 5 && blue >= links.length * 0.5))) unstyled = { failedSheets: failed, blueLinks: blue, links: links.length };
  };
  let unstyled = null;
  try {

  // normalise any CSS colour (rgb, oklch, lab, color(...)) to #rrggbb[:alpha] via a 1x1 canvas
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const ccache = new Map();
  const norm = (s) => {
    if (!s || s === 'transparent' || s === 'rgba(0, 0, 0, 0)' || s === 'none' || s.startsWith('url(')) return null;
    if (ccache.has(s)) return ccache.get(s);
    let v = null;
    try {
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      if (d[3] > 0) v = '#' + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join('') + (d[3] < 255 ? ':' + (d[3] / 255).toFixed(2) : '');
    } catch (e) {}
    ccache.set(s, v); return v;
  };
  const add = (m, k, w) => { if (k == null) return; m[k] = (m[k] || 0) + w; };
  const top = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, w]) => [k, Math.round(w)]);
  const fam = s => (s || '').split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  // the element that actually holds the text (links and buttons often wrap it in a styled span)
  const textEl = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim()) return n.parentElement || el; return el; };

  // zones: code blocks, overlays (cookie / consent / modal), slim header bars, footer, main
  const OVERLAY = OVERLAY_SEL;
  const zone = el => {
    if (closest(el, 'pre,code,kbd,samp,.hljs,.highlight,[class*="language-"],[class*="shiki"],[class*="prism"]')) return 'code';
    if (closest(el, OVERLAY)) return 'overlay';
    const h = closest(el, 'header,nav,[role="banner"],[role="navigation"]');
    if (h && h.getBoundingClientRect().height <= 180) return 'header';
    if (closest(el, 'footer,[role="contentinfo"]')) return 'footer';
    return 'main';
  };
  const behind = el => { for (let p = el.parentElement; p && p !== html; p = p.parentElement) { const ps = getComputedStyle(p); if (ps.backgroundImage !== 'none' && !ps.backgroundImage.includes('gradient')) return 'image'; const c = norm(ps.backgroundColor); if (c && !c.includes(':0.0')) return c; } return null; };
  const btnBg = (el, s) => {
    let c = norm(s.backgroundColor);
    if (c && !c.includes(':0.0')) return { c, via: 'self' };
    // a painted pseudo-element is the fill only when it covers the control (a small circle is an icon)
    for (const p of ['::before', '::after']) { const ps = getComputedStyle(el, p); const pc = norm(ps.backgroundColor); if (ps.content === 'none' || !pc || pc.includes(':0.0')) continue; const r0 = el.getBoundingClientRect(), pw = parseFloat(ps.width), ph = parseFloat(ps.height); if (pw && ph && (pw < r0.width * 0.7 || ph < r0.height * 0.7)) continue; return { c: pc, via: p }; }
    const kid = el.firstElementChild; if (kid) { const r1 = el.getBoundingClientRect(), r2 = kid.getBoundingClientRect(); const kc = norm(getComputedStyle(kid).backgroundColor); if (kc && r2.width >= r1.width * 0.9 && r2.height >= r1.height * 0.9) return { c: kc, via: 'child' }; }
    return { c: c, via: c ? 'self' : null };
  };

  function measure(full) {
    const Z = () => ({ main: {}, header: {}, footer: {}, code: {}, overlay: {} });
    const textColor = Z(), bgColor = Z();
    const borderColor = {}, radius = {}, shadow = {}, spacing = {}, fontUse = {}, svgFill = {}, links = {}, paras = {};
    const buttons = [], inputs = [], headings = [];
    let walked = 0;
    const all = SR.length ? deepAll() : document.body ? document.body.getElementsByTagName('*') : [];
    for (let i = 0; i < all.length && walked < 9000 && ((i & 255) || !spent('styles')); i++) {
      const el = all[i];
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE' || tag === 'META' || tag === 'LINK') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const ay = r.top + scrollY;
      if (ay > LIMIT_Y) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < 0.05) continue;
      walked++;
      const z = zone(el);
      const fold = ay < VH ? 2 : 1;
      const area = Math.min(r.width, VW) * Math.min(r.height, VH) * fold;
      const bg = norm(s.backgroundColor);
      if (bg) add(bgColor[z], bg, area);
      if (s.backgroundImage && s.backgroundImage.includes('gradient')) {
        for (const m of s.backgroundImage.matchAll(/(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|lab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi)) add(bgColor[z], norm(m[1]), area / 4);
      }
      let chars = 0;
      for (const n of el.childNodes) if (n.nodeType === 3) chars += n.textContent.trim().length;
      if (chars > 0) {
        const w = chars * fold;
        add(textColor[z], norm(s.color), w);
        if (full) add(fontUse, [z === 'code' ? 'code' : (/^H[1-6]$/.test(tag) ? 'heading' : 'text'), fam(s.fontFamily)[0] || '', s.fontWeight, s.fontSize].join('|'), w);
      }
      if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && z !== 'overlay') add(borderColor, norm(s.borderTopColor), Math.min(r.width, VW));
      if (full && z !== 'overlay') {
        if (s.borderTopLeftRadius !== '0px' && (bg || parseFloat(s.borderTopWidth) > 0)) add(radius, s.borderTopLeftRadius, 1);
        if (s.boxShadow && s.boxShadow !== 'none') add(shadow, s.boxShadow, 1);
        for (const p of ['paddingTop', 'paddingLeft', 'marginBottom', 'rowGap', 'columnGap']) { const v = parseFloat(s[p]); if (v > 0 && v <= 160) add(spacing, Math.round(v), 1); }
      }
      if (/^(path|circle|rect|polygon|ellipse|line|polyline|text|use)$/i.test(tag) && closest(el, 'svg')) add(svgFill, z === 'header' || closest(el, 'a') && isHomeHref(closest(el, 'a').getAttribute('href')) ? norm(s.fill) : null, r.width * r.height);

      const role = el.getAttribute('role');
      const isBtn = tag === 'BUTTON' || (tag === 'INPUT' && /submit|button/i.test(el.type)) || role === 'button' || tag === 'A';
      if (isBtn && z !== 'code' && r.height >= 20 && r.height <= 120 && r.width >= 20 && r.width <= 640 && buttons.length < 80) {
        const b = btnBg(el, s);
        const looksBtn = tag !== 'A' || b.c || parseFloat(s.borderTopWidth) > 0 || /\b(btn|button|cta)\b/i.test(cls(el));
        if (looksBtn && !(tag === 'A' && !b.c && parseFloat(s.borderTopWidth) === 0 && parseFloat(s.paddingLeft) < 8)) {
          const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
          const ts = getComputedStyle(textEl(el));
          buttons.push({ tag, text, z, bg: b.c, bgVia: b.via, bgImg: s.backgroundImage !== 'none' ? s.backgroundImage.slice(0, 160) : null, color: norm(ts.color),
            border: parseFloat(s.borderTopWidth) > 0 ? norm(s.borderTopColor) : null, bw: s.borderTopWidth, radius: s.borderTopLeftRadius,
            pad: s.paddingTop + ' ' + s.paddingRight, fs: ts.fontSize, fw: ts.fontWeight, ff: fam(ts.fontFamily)[0], tt: ts.textTransform, ls: ts.letterSpacing,
            shadow: s.boxShadow !== 'none' ? s.boxShadow : null, x: Math.round(r.left), y: Math.round(ay), w: Math.round(r.width), h: Math.round(r.height), cls: cls(el).slice(0, 60), icon: !(el.innerText || '').trim(), on: behind(el) });
        }
      }
      if (full && ((tag === 'INPUT' && !/submit|button|hidden|checkbox|radio|range|color|file/i.test(el.type)) || tag === 'TEXTAREA' || tag === 'SELECT') && z !== 'overlay') {
        if (inputs.length < 10) inputs.push({ bg, color: norm(s.color), border: norm(s.borderTopColor), bw: s.borderTopWidth, radius: s.borderTopLeftRadius, h: Math.round(r.height), shadow: s.boxShadow !== 'none' ? s.boxShadow : null, z });
      }
      if (tag === 'A' && z === 'main' && chars > 0) add(links, norm(s.color) + '|' + s.textDecorationLine + '|' + (bg || (el.parentElement ? norm(getComputedStyle(el.parentElement).backgroundColor) : '') || ''), chars);
      if (full && /^H[1-6]$/.test(tag) && headings.length < 30 && z !== 'overlay') {
        headings.push({ tag, ff: fam(s.fontFamily)[0], stack: fam(s.fontFamily).slice(0, 4), fs: s.fontSize, fw: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing, tt: s.textTransform, color: norm(s.color), z, y: Math.round(ay), text: (el.innerText || '').trim().slice(0, 80) });
      }
      if (full && (tag === 'P' || tag === 'LI') && chars > 20 && z === 'main') add(paras, [fam(s.fontFamily)[0], s.fontSize, s.lineHeight, s.fontWeight].join('|'), chars);
    }
    const out = {
      walked, root: { htmlBg: norm(getComputedStyle(html).backgroundColor), bodyBg: document.body ? norm(getComputedStyle(document.body).backgroundColor) : null, bodyColor: document.body ? norm(getComputedStyle(document.body).color) : null },
      text: { main: top(textColor.main, 25), header: top(textColor.header, 10), footer: top(textColor.footer, 8), code: top(textColor.code, 8), overlay: top(textColor.overlay, 5) },
      bg: { main: top(bgColor.main, 25), header: top(bgColor.header, 10), footer: top(bgColor.footer, 8), code: top(bgColor.code, 6), overlay: top(bgColor.overlay, 5) },
      border: top(borderColor, 15), links: top(links, 8), svgFill: top(svgFill, 8), buttons,
    };
    if (full) Object.assign(out, { radius: top(radius, 12), shadow: top(shadow, 8), spacing: top(spacing, 30), fonts: top(fontUse, 40), paras: top(paras, 8), headings, inputs });
    return out;
  }

  // ---------- first pass: the page as rendered ----------
  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const Z0 = () => ({ main: [], header: [], footer: [], code: [], overlay: [] });
  const rendered = safe('measure', () => measure(true), { walked: 0, root: {}, text: Z0(), bg: Z0(), border: [], links: [], svgFill: [], buttons: [], radius: [], shadow: [], spacing: [], fonts: [], paras: [], headings: [], inputs: [] });
  mark('measured');

  // ---------- CSS custom properties, @font-face, stylesheet hrefs ----------
  const cssVars = {}, fontFaceSrc = [], sheets = [];
  let darkRules = 0, unreadable = 0;
  const walkRules = (rules, depth) => {
    for (const rule of rules) {
      if (rule.media && /prefers-color-scheme:\s*dark/.test(rule.media.mediaText)) darkRules++;
      if (rule.cssRules && depth < 3) walkRules(rule.cssRules, depth + 1);
      if (rule.type === 5) {
        // the first font file, resolved against the stylesheet that declares it (not the page)
        const src = rule.style.getPropertyValue('src') || '', m = src.match(/url\(["']?([^"')]+)/);
        let file = null; if (m && !m[1].startsWith('data:')) { try { file = new URL(m[1], (rule.parentStyleSheet && rule.parentStyleSheet.href) || location.href).href; } catch (e) {} }
        fontFaceSrc.push({ family: (rule.style.getPropertyValue('font-family') || '').replace(/["']/g, '').trim(), weight: rule.style.getPropertyValue('font-weight'), style: rule.style.getPropertyValue('font-style') || 'normal', src: src.slice(0, 200), file });
      }
      else if (rule.selectorText && /(^|,)\s*(:root|html|body|:host|\[data-theme[^\]]*\]|\.(light|dark|theme-[\w-]+))\s*(,|$)/.test(rule.selectorText)) {
        for (const p of rule.style) if (p.startsWith('--') && Object.keys(cssVars).length < 800) {
          const v = rule.style.getPropertyValue(p).trim();
          if (v.length < 160 && !cssVars[p]) cssVars[p] = { v, sel: rule.selectorText.slice(0, 40) };
        }
      }
    }
  };
  for (const sh of document.styleSheets) { sheets.push(sh.href || 'inline'); try { walkRules(sh.cssRules, 0); } catch (e) { unreadable++; } }
  const rootCs = getComputedStyle(html), bodyCs = document.body ? getComputedStyle(document.body) : rootCs;
  const varsOut = {};
  for (const [k, o] of Object.entries(cssVars)) {
    const resolved = rootCs.getPropertyValue(k).trim() || bodyCs.getPropertyValue(k).trim() || o.v;
    let c = /^(#|rgb|hsl|oklch|oklab|lab|lch|color\()/i.test(resolved) ? norm(resolved) : null;
    if (!c && /^\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/.test(resolved)) c = norm(`hsl(${resolved})`); // shadcn-style bare HSL
    if (!c && /^\d{1,3}\s*,?\s*\d{1,3}\s*,?\s*\d{1,3}$/.test(resolved)) c = norm(`rgb(${resolved.replace(/\s+/g, ' ').split(/[ ,]+/).join(',')})`);
    varsOut[k] = c ? { v: resolved.slice(0, 60), c } : { v: resolved.slice(0, 60) };
  }
  const loadedFonts = [];
  try { for (const f of document.fonts) if (f.status === 'loaded' && loadedFonts.length < 40) loadedFonts.push(f.family.replace(/["']/g, '') + '|' + f.weight + '|' + f.style); } catch (e) {}
  // font files the page downloaded, readable even when the stylesheet that declares them is cross-origin
  let fontFiles = [];
  try { fontFiles = performance.getEntriesByType('resource').map(e => e.name).filter(u => /\.(woff2?|ttf|otf)(\?|#|$)/i.test(u)).slice(0, 40).map(u => u.slice(0, 300)); } catch (e) {}

  // what is really on screen: cumulative opacity, the clip box of the overflow boxes an element does not escape
  // (carousels, tab panels, marquees) and hidden marks, memoised per ancestor and per kind of child: an absolute
  // child escapes the overflow of ancestors below its containing block, a fixed one escapes all of them
  const CBX = s => s.transform !== 'none' || s.perspective !== 'none' || s.filter !== 'none' || /paint|layout|strict|content/.test(s.contain || '') || /transform|perspective|filter/.test(s.willChange || '') || (s.backdropFilter || 'none') !== 'none';
  const modeOf = s => s.position === 'fixed' ? 2 : s.position === 'absolute' ? 1 : 0;
  const BASE = { op: 1, clip: null, hid: false, bg: null };
  const ancMemo = [new Map(), new Map(), new Map()];
  const ancClear = () => ancMemo.forEach(m => m.clear());
  const anc = (p, m = 0) => {
    if (!p || p === html || p === document.body) return BASE;
    let o = ancMemo[m].get(p); if (o) return o;
    const ps = getComputedStyle(p);
    const hid = p.getAttribute('aria-hidden') === 'true' || p.hasAttribute('inert') || p.hidden;
    // display: contents makes no box: its overflow, opacity and position do nothing (it measures as 0x0)
    if (ps.display === 'contents') { const u = anc(up(p), m); o = hid && !u.hid ? { ...u, hid: true } : u; ancMemo[m].set(p, o); return o; }
    // p is the child's containing block (its overflow clips the child) unless the child is positioned out of it
    const cb = m === 0 || (m === 1 ? ps.position !== 'static' || CBX(ps) : CBX(ps));
    const u = anc(up(p), cb ? modeOf(ps) : m);
    let clip = u.clip;
    // the screen-reader-only pattern: clip: rect(0 0 0 0) or clip-path: inset(50%) on a 1px box
    if (/rect\(0(px)?,? ?0(px)?,? ?0(px)?,? ?0(px)?\)/.test(ps.clip || '') || /inset\(50%\)/.test(ps.clipPath || '')) clip = { l: 0, t: 0, r: 0, b: 0 };
    // (overflow does nothing on an inline box)
    else if ((cb && ps.display !== 'inline' && (ps.overflowX !== 'visible' || ps.overflowY !== 'visible')) || (ps.clipPath && ps.clipPath !== 'none')) {
      const pr = p.getBoundingClientRect();
      clip = clip ? { l: Math.max(clip.l, pr.left), t: Math.max(clip.t, pr.top), r: Math.min(clip.r, pr.right), b: Math.min(clip.b, pr.bottom) } : { l: pr.left, t: pr.top, r: pr.right, b: pr.bottom };
    }
    const own = norm(ps.backgroundColor);
    o = { op: u.op * parseFloat(ps.opacity), clip, hid: u.hid || hid, bg: own && !own.includes(':') ? own : u.bg };
    ancMemo[m].set(p, o); return o;
  };
  // below the fold, opacity 0 is usually a reveal-on-scroll effect that reset when we scrolled back up
  // self: the element's own overflow clips too (a text run inside a 1px clipped span)
  const vis = (el, r, self) => {
    r = r || el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right <= 0 || r.left >= VW || r.bottom + scrollY <= 0) return false;
    const s = getComputedStyle(el);
    if (s.visibility !== 'visible' || s.display === 'none') return false;
    const a = self ? anc(el, 0) : anc(up(el), modeOf(s));
    if ((self ? a.op : a.op * parseFloat(s.opacity)) < 0.05 && (a.hid || r.top + scrollY < VH)) return false;
    if (a.clip) { const iw = Math.min(r.right, a.clip.r) - Math.max(r.left, a.clip.l), ih = Math.min(r.bottom, a.clip.b) - Math.max(r.top, a.clip.t); if (iw < 1 || ih < 1 || iw * ih < r.width * r.height * 0.4) return false; }
    return true;
  };
  // the layer an element paints in at the page level: 2 x the z-index of its outermost stacking context, plus 1
  // when it sits in a positioned (or transformed) box, which paints over the page's plain flow; 0 = plain flow
  const zMemo = new Map();
  const zOf = el => {
    if (!el || el === html || el === document.body) return [0, 0, 0];
    let v = zMemo.get(el); if (v) return v;
    const s = getComputedStyle(el), u = zOf(up(el)), pos = s.position !== 'static', zi = pos ? parseInt(s.zIndex, 10) : NaN;
    v = [u[2] ? u[0] : Number.isFinite(zi) ? zi : 0, u[1] || pos || CBX(s) || parseFloat(s.opacity) < 1 ? 1 : 0, u[2] || Number.isFinite(zi) ? 1 : 0];
    zMemo.set(el, v); return v;
  };
  const layer = el => { const v = zOf(el); return 2 * v[0] + v[1]; };
  // an inline <svg> with the computed paint written in (page CSS often repaints the markup's own fills),
  // and <use> references to sprite symbols copied in so the file stands alone
  const serial = el => {
    const clone = el.cloneNode(true);
    const srcN = [el, ...el.querySelectorAll('*')], dstN = [clone, ...clone.querySelectorAll('*')];
    srcN.forEach((n, i) => {
      const d = dstN[i]; if (!d || !d.setAttribute || !/^(svg|g|path|circle|rect|polygon|ellipse|line|polyline|text|tspan|use)$/i.test(n.tagName)) return;
      const cs = getComputedStyle(n);
      const fc = cs.fill === 'none' ? 'none' : norm(cs.fill);
      if (fc) { d.setAttribute('fill', fc.split(':')[0]); if (fc.includes(':')) d.setAttribute('fill-opacity', fc.split(':')[1]); }
      const sc = cs.stroke && cs.stroke !== 'none' ? norm(cs.stroke) : null;
      if (sc) d.setAttribute('stroke', sc.split(':')[0]);
      if (cs.opacity !== '1') d.setAttribute('opacity', cs.opacity);
      if (cs.display === 'none') d.setAttribute('display', 'none');
    });
    // sprite symbols, looked up in the svg's own tree (a shadow root) and in the document
    const refs = [...clone.querySelectorAll('use')].map(u => (u.getAttribute('href') || u.getAttribute('xlink:href') || '')).filter(h => h.startsWith('#'));
    if (refs.length) { const rt = el.getRootNode(), defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); for (const h of [...new Set(refs)].slice(0, 6)) { const id = h.slice(1); const t = (rt.getElementById ? rt.getElementById(id) : null) || document.getElementById(id); if (t && !clone.querySelector('#' + CSS.escape(id))) defs.appendChild(t.cloneNode(true)); } if (defs.childNodes.length) clone.insertBefore(defs, clone.firstChild); }
    const r = el.getBoundingClientRect();
    if (!clone.getAttribute('viewBox') && r.width) clone.setAttribute('viewBox', `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`);
    const fills = {};
    for (const sh of el.querySelectorAll('path,circle,rect,polygon,ellipse,text,use,g')) { const ss = getComputedStyle(sh); const rr = sh.getBoundingClientRect(); add(fills, ss.fill !== 'none' ? norm(ss.fill) : norm(ss.stroke), rr.width * rr.height); }
    return { svg: clone.outerHTML, fills: top(fills, 5) };
  };
  // a tile painted behind a mark (a light glyph on a coloured square is part of the logo): a fill or a gradient,
  // up to about three times the mark's size
  const tileOf = (el, r, a) => {
    for (let p = up(el), d = 0; p && d < 3; p = up(p), d++) {
      const ps = getComputedStyle(p), pr = p.getBoundingClientRect(), g = /gradient/.test(ps.backgroundImage) ? ps.backgroundImage : null;
      const pc = norm(ps.backgroundColor) || (g ? (g.match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i) || [])[1] && norm(g.match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i)[1]) : null);
      if (pc && !pc.includes(':') && pr.width <= r.width * 3 + 16 && pr.height <= r.height * 3 + 16) { const t = { c: pc, radius: ps.borderTopLeftRadius, w: Math.round(pr.width), h: Math.round(pr.height), x: Math.round(pr.left), y: Math.round(pr.top + scrollY) }; if (g) t.g = g.slice(0, 240); return t; }
      if (a && p === a) break;
    }
    return null;
  };
  // CSS filters between a picture and its link (a dark file shown white through invert(1))
  const filterOf = (el, a) => { const f = []; for (let p = el, d = 0; p && d < 6; p = up(p), d++) { const v = getComputedStyle(p).filter; if (v && v !== 'none') f.push(v); if (p === a) break; } return f.length ? f.join(' ').slice(0, 120) : null; };
  // a picture drawn by CSS: a mask image (painted with the element's background colour) or a background image
  // (a quoted url() may hold escaped quotes: an inline svg data URI, url("data:image/svg+xml,<svg a=\"b\">"))
  const urlIn = v => { const m = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)]*))\s*\)/.exec(v || ''); const u = m && (m[1] ?? m[2] ?? m[3]); return u ? u.replace(/\\(.)/g, '$1').trim() || null : null; };
  const maskOf = s => { const v = s.maskImage && s.maskImage !== 'none' ? s.maskImage : s.webkitMaskImage && s.webkitMaskImage !== 'none' ? s.webkitMaskImage : null; return v ? urlIn(v) : null; };
  // (the link itself may carry the picture: <a class="logo" style="background-image: url(logo.svg)">)
  // the picture CSS draws on an element or its ::before / ::after: {u: file, mask, paint: the colour shown through a mask}
  const cssPic = x => {
    if (x.ownerSVGElement || /^(SVG|IMG)$/i.test(x.tagName)) return null;
    for (const p of [null, '::before', '::after']) {
      const xs = getComputedStyle(x, p); if (p && (xs.content === 'none' || xs.display === 'none')) continue;
      const mk = maskOf(xs), bgu = xs.backgroundImage !== 'none' && !/gradient/.test(xs.backgroundImage) ? urlIn(xs.backgroundImage) : null;
      if (mk || bgu) return { u: mk || bgu, mask: !!mk, paint: mk ? norm(xs.backgroundColor) : null };
    }
    return null;
  };
  const cssPics = a => [a, ...qsaIn(a, '*').slice(0, 40)].filter(x => !!cssPic(x));
  // a data: URI kept whole up to this size (a home-link logo drawn as an inline SVG data URI)
  const BIG = 100000;


  const meta = n => { const m = document.querySelector(`meta[name="${n}"],meta[property="${n}"]`); return m ? m.getAttribute('content') : null; };
  const icons = [...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="mask-icon"],link[rel="manifest"]')].slice(0, 10).map(l => ({ rel: l.rel, href: l.href, sizes: l.getAttribute('sizes'), color: l.getAttribute('color') }));
  const ld = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const j = JSON.parse(s.textContent); for (const x of [].concat(j['@graph'] || j)) if (x && /Organization|Brand|Corporation|WebSite|LocalBusiness|Store/i.test([].concat(x['@type']).join())) ld.push({ type: x['@type'], name: x.name, logo: typeof x.logo === 'object' ? x.logo && x.logo.url : x.logo, sameAs: [].concat(x.sameAs || []).slice(0, 8), slogan: x.slogan || null }); } catch (e) {}
  }
  const hint = {
    tailwind: document.querySelectorAll('[class*="px-"],[class*="py-"],[class*="bg-"],[class*="text-"]').length,
    bootstrap: document.querySelectorAll('.btn-primary,.container-fluid,.navbar-expand-lg').length,
    mui: document.querySelectorAll('[class*="MuiButton"],[class*="MuiBox"]').length,
    chakra: document.querySelectorAll('[class*="chakra-"]').length,
    next: !!document.querySelector('script#__NEXT_DATA__,script[src*="/_next/"]'), nuxt: !!window.__NUXT__,
    shopify: !!window.Shopify, wordpress: !!document.querySelector('link[href*="wp-content"],script[src*="wp-includes"]'),
    webflow: !!html.getAttribute('data-wf-page'), framer: !!document.querySelector('[data-framer-name],script[src*="framer"]'),
    generator: meta('generator'),
  };
  const copy = {
    h1: qsa('h1').slice(0, 2).map(h => h.innerText.trim().replace(/\s+/g, ' ').slice(0, 140)),
    h2: qsa('h2').slice(0, 6).map(h => h.innerText.trim().replace(/\s+/g, ' ').slice(0, 100)),
    ctas: [...new Set(rendered.buttons.filter(b => b.z !== 'overlay').map(b => b.text).filter(Boolean))].slice(0, 12),
  };

  // ---------- second pass: force the light theme when the browser rendered dark ----------
  let light = null;
  const themeScripts = [...document.querySelectorAll('script:not([src])')].filter(s => /prefers-color-scheme/.test(s.textContent) && s.textContent.length < 8000);
  const jsTheme = themeScripts.length > 0;
  const darkMark = html.classList.contains('dark') || /dark/i.test(html.getAttribute('data-theme') || '') || /dark/i.test(html.getAttribute('data-color-mode') || '');
  if (prefersDark && (darkRules > 0 || jsTheme) && left() > 4000) try {
    const removed = [];
    const strip = (list, owner) => { for (let i = list.length - 1; i >= 0; i--) { const r = list[i]; if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) { try { owner.deleteRule(i); removed.push(1); } catch (e) {} } else if (r.cssRules) strip(r.cssRules, r); } };
    for (const sh of document.styleSheets) { try { strip(sh.cssRules, sh); } catch (e) {} }
    html.style.colorScheme = 'light';
    let reran = 0;
    if (jsTheme) {
      const mm = window.matchMedia;
      const fake = (q, m) => ({ matches: m, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } });
      window.matchMedia = q => /prefers-color-scheme:\s*dark/.test(q) ? fake(q, false) : /prefers-color-scheme:\s*light/.test(q) ? fake(q, true) : mm.call(window, q);
      for (const sc of themeScripts) { try { (0, eval)(sc.textContent); reran++; } catch (e) {} }
      window.matchMedia = mm;
    }
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
    light = { removedRules: removed.length, reranScripts: reran, ...measure(false) };
  } catch (e) { oops('light', e); }
  mark('light');

  // logos are read in the canonical theme, like the blocks: after the light pass when there is one (a white
  // logo on a dark header in the rendered theme is a dark logo on the light page)
  // ---------- logo candidates ----------
  const logos = [], seen = new Set(), logoGroups = [];
  try {
  findShadows();
  // pictures inside home links come first: a mega menu full of pictures must not crowd the logo out
  const homeLinks = qsa('a[href]').filter(a => isHomeHref(a.getAttribute('href')));
  const homePics = new Set(homeLinks.flatMap(a => [...qsaIn(a, 'img,svg').filter(x => !x.ownerSVGElement), ...cssPics(a)]));
  const pool = [...homePics, ...qsa('header img, header svg, nav img, nav svg, [class*="logo" i] img, [class*="logo" i] svg, img[alt*="logo" i], img[src*="logo" i], svg[aria-label*="logo" i], [id*="logo" i] svg, [id*="logo" i] img, a img, a svg, svg:has(> title)')];
  for (const el of pool) {
    if (seen.has(el) || logos.length >= (homePics.has(el) ? 20 : 14)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top + scrollY > VH * 1.2) continue;
    const a = closest(el, 'a');
    const home = !!(a && isHomeHref(a.getAttribute('href')));
    const svgTitle = el.tagName.toLowerCase() === 'svg' && el.querySelector('title') ? el.querySelector('title').textContent : '';
    const nameStr = (cls(el) + ' ' + cls(up(el)) + ' ' + (el.getAttribute('alt') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + svgTitle + ' ' + (el.getAttribute('src') || '') + ' ' + (el.id || '')).toLowerCase();
    const named = /logo|brand/.test(nameStr) || (ROOT.length >= 3 && nameStr.includes(ROOT));
    const inHeader = !!closest(el, 'header,nav');
    if (!home && !named && !inHeader) continue;
    const o = { tag: el.tagName.toLowerCase(), x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height),
      // the label that names the brand, when the picture's own alt does not ("Primary Logo" in a link labelled "Agoda home")
      alt: (lbls => lbls.find(x => ROOTL.length >= 3 && x.toLowerCase().replace(/[^a-z0-9]/g, '').includes(ROOTL)) || lbls[0] || '')([el.getAttribute('alt'), el.getAttribute('aria-label'), el.querySelector && el.querySelector('title') ? el.querySelector('title').textContent : '', a && a.getAttribute('aria-label'), a && a.getAttribute('title'), a && home ? (a.innerText || '').trim().slice(0, 60) : ''].map(x => (x || '').trim()).filter(Boolean)),
      cls: (cls(el) + ' ' + cls(up(el))).slice(0, 120), href: a ? a.getAttribute('href') : null, home, named, inHeader, z: zone(el) };
    const cp = cssPic(el);
    // a CSS-drawn logo reads as a picture: its file, and for a mask the colour painted through it
    if (cp) { o.tag = 'img'; o.src = cp.u.length > BIG ? cp.u.slice(0, 5) : cp.u; if (cp.mask) { o.mask = 1; if (cp.paint) o.fills = [[cp.paint, Math.round(r.width * r.height)]]; } }
    else if (o.tag === 'img') o.src = el.currentSrc || el.src;
    else { const sv = serial(el); o.svgLen = sv.svg.length; if (sv.svg.length < (home ? BIG : 30000)) o.svg = sv.svg; o.fills = sv.fills; }
    const tile = tileOf(el, r, a); if (tile) o.tile = tile;
    const flt = filterOf(el, a); if (flt) o.filter = flt;
    logos.push(o);
  }
  // the whole home link: a mark and a wordmark are often separate pieces (two svgs, or a mark and live text);
  // the header may sit below a promo strip or an ad slot, so any home link in the first screen counts
  for (const a of homeLinks) {
    if (logoGroups.length >= 4) break;
    const ar = a.getBoundingClientRect();
    if (ar.top + scrollY > Math.min(VH * 0.75, 700) || ar.left > VW * 0.7) continue;
    const parts = [];
    for (const el of [...qsaIn(a, 'svg,img'), ...cssPics(a)]) {
      if (el.ownerSVGElement) continue;
      const er = el.getBoundingClientRect(); if (er.width < 4 || er.height < 4 || !vis(el, er)) continue;
      const p = { tag: el.tagName.toLowerCase(), x: er.left, y: er.top, w: Math.round(er.width), h: Math.round(er.height) };
      const cp = cssPic(el);
      if (cp) { p.tag = 'img'; p.src = cp.u.length > BIG ? cp.u.slice(0, 5) : cp.u; if (cp.mask) { p.mask = 1; if (cp.paint) p.fills = [[cp.paint, Math.round(er.width * er.height)]]; } }
      else if (p.tag === 'img') { const s0 = el.currentSrc || el.src; p.src = s0 && s0.length > BIG ? s0.slice(0, 5) : s0; } else { const sv = serial(el); if (sv.svg.length < BIG) p.svg = sv.svg; p.fills = sv.fills; }
      const tile = tileOf(el, er, a); if (tile) p.tile = tile;
      const flt = filterOf(el, a); if (flt) p.filter = flt;
      parts.push(p);
    }
    for (const root of [a, ...SR.filter(r => within(r.host, a))]) {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let tn;
      while ((tn = tw.nextNode()) && parts.length < 10) {
        const t = tn.textContent.trim(); const pe = tn.parentElement; if (!t || !pe || closest(pe, 'svg') || /^(STYLE|SCRIPT)$/.test(pe.tagName)) continue;
        const rg = document.createRange(); rg.selectNodeContents(tn); const tr = rg.getBoundingClientRect();
        if (tr.width < 2 || tr.height < 4 || !vis(pe, tr, true)) continue;
        const cs = getComputedStyle(pe);
        parts.push({ tag: 'text', text: t.slice(0, 40), x: tr.left, y: tr.top, w: Math.round(tr.width), h: Math.round(tr.height), ff: fam(cs.fontFamily)[0], stack: fam(cs.fontFamily).slice(0, 4), fs: cs.fontSize, fw: cs.fontWeight, color: norm(cs.color), ls: cs.letterSpacing });
      }
    }
    if (!parts.length) continue;
    // the group box is the union of its pieces (an inline link's own box can be empty)
    const L = Math.min(...parts.map(p => Math.min(p.x, p.tile ? p.tile.x : Infinity))), T = Math.min(...parts.map(p => Math.min(p.y, p.tile ? p.tile.y - scrollY : Infinity)));
    const Rr = Math.max(...parts.map(p => Math.max(p.x + p.w, p.tile ? p.tile.x + p.tile.w : -Infinity))), Bb = Math.max(...parts.map(p => Math.max(p.y + p.h, p.tile ? p.tile.y - scrollY + p.tile.h : -Infinity)));
    if (Rr - L > 560 || Bb - T > 160) continue;
    for (const p of parts) { p.x = Math.round(p.x - L); p.y = Math.round(p.y - T); if (p.tile) { p.tile.x -= Math.round(L); p.tile.y -= Math.round(T + scrollY); } }
    logoGroups.push({ x: Math.round(L), y: Math.round(T + scrollY), w: Math.round(Rr - L), h: Math.round(Bb - T), inHeader: !!closest(a, 'header,nav'), parts });
  }
  } catch (e) { oops('logos', e); }
  // inline-fetch SVG logo files so their colours are known (same-origin or CORS-open only), 3s at most
  await Promise.all(logos.filter(l => l.src && !l.mask && /\.svg(\?|$)/i.test(l.src)).slice(0, 3).map(async l => {
    try { const t = await (await fetch(l.src, { signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined })).text(); if (t.length < 60000) { l.svgFile = t.slice(0, 30000); const f = {}; for (const m of t.matchAll(/(?:fill|stop-color|stroke)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi)) add(f, norm(m[1]), 1); l.fills = top(f, 5); } } catch (e) { l.svgErr = String(e).slice(0, 60); }
  }));
  // the home-link logo file's bytes as a data URI (under 80 KB), read with the page's own cookies and referrer: many
  // image hosts refuse a later download from anywhere else (403, 429); same-origin or CORS-open files only
  await Promise.all(logos.filter(l => l.home && l.src && !/^data:/.test(l.src) && !l.svgFile).slice(0, 2).map(async l => {
    try {
      const res = await fetch(l.src, { signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined, credentials: 'include' });
      const blob = res.ok ? await res.blob() : null;
      if (blob && blob.size < 80000 && /^image\//.test(blob.type)) l.data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
    } catch (e) { l.dataErr = String(e).slice(0, 60); }
  }));

  // ---------- page structure (whole page, in the canonical theme) ----------
  // @lite-cut (the reduced probe for strict-CSP pages, probeSource(cfg, 'lite') in src/probe/index.js, has no page structure)
  const structure = safe('structure', () => {
    const rect = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
    const shown = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05; };
    const ownText = el => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent; return t.trim().replace(/\s+/g, ' '); };
    const solid = c => c && !/:0\.0/.test(c) ? c : null;
    const effBg = el => { for (let p = el; p && p !== html.parentNode; p = p.parentElement) { const c = solid(norm(getComputedStyle(p).backgroundColor)); if (c && !c.includes(':')) return c; } return '#ffffff'; };
    // own colour, else a child that fills the box (inner wrappers often carry the paint), else the ancestors'
    const ownBg = el => {
      let cur = el;
      for (let d = 0; d < 4 && cur; d++) {
        const c = solid(norm(getComputedStyle(cur).backgroundColor));
        if (c && !c.includes(':')) return c;
        const r = cur.getBoundingClientRect();
        // children that share the paint between them: a colour covering 60% of the box wins
        const votes = {};
        for (const k of kidsOf(cur)) { const kc = solid(norm(getComputedStyle(k).backgroundColor)); if (!kc || kc.includes(':')) continue; const kr = k.getBoundingClientRect(); votes[kc] = (votes[kc] || 0) + Math.min(kr.width, r.width) * Math.min(kr.height, r.height); }
        const win = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
        if (win && win[1] >= r.width * r.height * 0.6) return win[0];
        cur = kidsOf(cur).find(k => { const kr = k.getBoundingClientRect(); return kr.width >= r.width * 0.9 && kr.height >= r.height * 0.85; });
      }
      return effBg(el);
    };
    const modeStyle = els => { // most common text style among elements
      const m = {}; let bestK = null;
      for (const e of els) { const st = getComputedStyle(textEl(e)); const k = [st.fontSize, st.fontWeight, norm(st.color), st.textTransform, fam(st.fontFamily)[0]].join('|'); m[k] = (m[k] || 0) + 1; if (!bestK || m[k] > m[bestK]) bestK = k; }
      if (!bestK) return null; const [size, weight, color, tt, family] = bestK.split('|'); return { size, weight, color, tt, family };
    };
    const pageBg = effBg(document.body || html);

    // the section stack: the parent whose full-width children cover the most height; tall wrappers expand
    // a band spans the page, or is a centred container at least 60% wide (gov and news pages keep sections in one)
    const isBand = el => { if (!shown(el)) return false; const r = el.getBoundingClientRect(); return r.height >= 32 && (r.width >= VW * 0.85 || (r.width >= VW * 0.6 && Math.abs(r.left - (VW - r.right)) < VW * 0.08)); };
    // the height the bands cover together: a picture and the layer over it count once
    const union = rs => { let tot = 0, end = -Infinity; for (const r of rs.sort((a, b) => a.top - b.top)) { if (r.bottom <= end) continue; tot += r.bottom - Math.max(r.top, end); end = r.bottom; } return tot; };
    let best = document.body, bestCover = 0;
    const every = SR.length ? deepAll() : document.body ? document.body.getElementsByTagName('*') : [];
    for (let i = 0; i < every.length && i < 12000 && ((i & 255) || !spent('sections')); i++) {
      const el = every[i];
      if (kidsOf(el).length < 2 || /^(SCRIPT|STYLE|SVG|svg|UL|OL|P|A|BUTTON)$/.test(el.tagName)) continue;
      let cover = 0, n = 0;
      const rs = []; for (const k of kidsOf(el)) if (isBand(k)) { rs.push(k.getBoundingClientRect()); n++; }
      cover = union(rs);
      if (n >= 2 && cover > bestCover * 1.02) { best = el; bestCover = cover; }
    }
    // a tall block made of stacked children is a wrapper, not a section (children may sit in a container, with gaps)
    const expand = (el, depth) => {
      const r = el.getBoundingClientRect();
      const kids = kidsOf(el).filter(k => shown(k) && k.getBoundingClientRect().width >= r.width * 0.6 && k.getBoundingClientRect().height >= 32);
      const cover = kids.reduce((a, k) => a + k.getBoundingClientRect().height, 0);
      if (depth < 6 && r.height > VH * 1.5 && kids.length === 1 && cover >= r.height * 0.8 && el.tagName !== 'FOOTER') return expand(kids[0], depth + 1);
      if (depth < 6 && r.height > VH * 1.5 && kids.length >= 2 && cover >= r.height * 0.6 && el.tagName !== 'FOOTER') return kids.flatMap(k => expand(k, depth + 1));
      return [el];
    };
    let stack = kidsOf(best).filter(isBand).flatMap(k => expand(k, 0)).filter(el => el.getBoundingClientRect().height >= 32);
    stack = stack.slice(0, 30);

    const rowOf = el => { // the widest horizontal row inside el: siblings sharing a top edge
      let bestRow = null;
      const pool = [el, ...el.querySelectorAll('div,ul,ol,section,article,nav')].slice(0, 400);
      for (const p of pool) {
        const kids = kidsOf(p).filter(k => shown(k) && k.getBoundingClientRect().width > 60 && k.getBoundingClientRect().height > 30);
        if (kids.length < 2 || kids.length > 12) continue;
        const rs = kids.map(k => k.getBoundingClientRect());
        const top0 = rs[0].top;
        const sameRow = rs.filter(r => Math.abs(r.top - top0) < 12);
        if (sameRow.length < 2) continue;
        const span = Math.max(...sameRow.map(r => r.right)) - Math.min(...sameRow.map(r => r.left));
        if (!bestRow || sameRow.length > bestRow.cols || (sameRow.length === bestRow.cols && span > bestRow.span)) {
          const gaps = []; const sorted = sameRow.slice().sort((a, b) => a.left - b.left);
          for (let i = 1; i < sorted.length; i++) gaps.push(Math.round(sorted[i].left - sorted[i - 1].right));
          bestRow = { cols: sameRow.length, span: Math.round(span), gap: gaps.length ? Math.max(0, Math.min(...gaps)) : 0, rows: Math.ceil(kids.length / sameRow.length), el: p };
        }
      }
      return bestRow;
    };
    const cardOf = (row, secBg) => { // repeated siblings with their own surface
      if (!row) return null;
      const kids = kidsOf(row.el).filter(shown);
      const k = kids[0]; if (!k) return null;
      let el = k;
      for (let d = 0; d < 3 && el; d++) {
        const s = getComputedStyle(el);
        const bg = solid(norm(s.backgroundColor));
        const border = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' ? norm(s.borderTopColor) : null;
        const shadow = s.boxShadow !== 'none' ? s.boxShadow : null;
        if ((bg && bg !== secBg) || border || shadow) {
          // where the card's picture sits relative to its text
          const img = [...el.querySelectorAll('img,picture,video,svg')].map(m => [m, m.getBoundingClientRect()]).filter(([, mr]) => mr.width * mr.height > 1200).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)[0];
          const er = el.getBoundingClientRect();
          let media = null;
          if (img) { const mr = img[1]; media = mr.width >= er.width * 0.6 && mr.top - er.top < 40 ? 'top' : mr.left > er.left + er.width * 0.45 ? 'right' : mr.right < er.left + er.width * 0.55 ? 'left' : mr.width < 64 ? 'icon' : 'inside'; if (mr.width < 64 && mr.height < 64) media = 'icon'; }
          return { bg, border, borderWidth: border ? s.borderTopWidth : null, radius: s.borderTopLeftRadius, shadow, padding: s.paddingTop + ' ' + s.paddingRight, align: s.textAlign, media, mediaSize: img ? [Math.round(img[1].width), Math.round(img[1].height)] : null, w: Math.round(er.width), h: Math.round(er.height) };
        }
        el = el.firstElementChild;
      }
      return null;
    };
    const sections = stack.map(sec => {
      const r = rect(sec), s = getComputedStyle(sec);
      const secBg = ownBg(sec);
      // the colour painted over the most area inside the section (a dark panel inside a white band)
      const paintVotes = {}; let painted = 0;
      for (const d of [...sec.querySelectorAll('div,section,article,aside,ul,li,figure')].slice(0, 400)) { const dc = solid(norm(getComputedStyle(d).backgroundColor)); if (!dc || dc.includes(':')) continue; const dr = d.getBoundingClientRect(); const a = Math.min(dr.width, r.w) * Math.min(dr.height, r.h); if (a < r.w * r.h * 0.15) continue; paintVotes[dc] = (paintVotes[dc] || 0) + a; painted += a; }
      const paint = Object.entries(paintVotes).sort((a, b) => b[1] - a[1])[0];
      const bgImg = s.backgroundImage && s.backgroundImage !== 'none' ? (s.backgroundImage.includes('gradient') ? 'gradient' : 'image') : null;
      const grad = bgImg === 'gradient' ? [...s.backgroundImage.matchAll(/(rgba?\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi)].map(m => norm(m[1])).filter(Boolean).slice(0, 4) : null;
      // content box: union of text and media inside
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, textN = 0;
      const media = [];
      for (const el of sec.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,a,button,span,img,picture,video,svg,input,label,blockquote,figure')) {
        const rr = el.getBoundingClientRect(); if (rr.width < 4 || rr.height < 4 || !shown(el)) continue;
        const isMedia = /^(IMG|PICTURE|VIDEO|svg|SVG|FIGURE)$/.test(el.tagName);
        if (!isMedia && !ownText(el)) continue;
        if (!isMedia) textN++;
        minX = Math.min(minX, rr.left); maxX = Math.max(maxX, rr.right); minY = Math.min(minY, rr.top + scrollY); maxY = Math.max(maxY, rr.bottom + scrollY);
        if (isMedia && rr.width * rr.height > 4000 && media.length < 40) media.push({ tag: el.tagName.toLowerCase(), x: Math.round(rr.left), y: Math.round(rr.top + scrollY), w: Math.round(rr.width), h: Math.round(rr.height), radius: getComputedStyle(el).borderTopLeftRadius, fit: getComputedStyle(el).objectFit });
      }
      const head = sec.querySelector('h1,h2,h3');
      const hs = head ? getComputedStyle(head) : null;
      const fullText = el => (el.innerText || '').trim().replace(/\s+/g, ' ');
      const paras = [...sec.querySelectorAll('p')].filter(p => shown(p) && fullText(p).length > 20).filter((p, i, all) => all.findIndex(q => fullText(q) === fullText(p)) === i).slice(0, 3);
      const para = paras[0];
      const ps = para ? getComputedStyle(para) : null;
      // words inside the heading styled apart (a coloured or italic phrase)
      const accents = head ? [...head.querySelectorAll('span,em,i,strong,mark,b')].filter(x => { const xs = getComputedStyle(x); return fullText(x) && (norm(xs.color) !== norm(hs.color) || xs.fontStyle === 'italic' || xs.fontFamily !== hs.fontFamily); }).slice(0, 3).map(x => { const xs = getComputedStyle(x); return { text: fullText(x).slice(0, 60), color: norm(xs.color), italic: xs.fontStyle === 'italic', family: fam(xs.fontFamily)[0], weight: xs.fontWeight }; }) : [];
      const row = rowOf(sec);
      const btns = [...sec.querySelectorAll('a,button')].filter(b => { const rr = b.getBoundingClientRect(); if (rr.height < 28 || rr.height > 80 || rr.width < 60 || !shown(b)) return false; const bs = getComputedStyle(b); return solid(norm(bs.backgroundColor)) || parseFloat(bs.borderTopWidth) > 0; }).slice(0, 4);
      const covering = media.find(m => m.w >= r.w * 0.9 && m.h >= r.h * 0.6);
      const label = [...sec.querySelectorAll('p,span,div,small')].slice(0, 200).find(el => { const t = ownText(el); if (!t || t.length > 40) return false; const es = getComputedStyle(el); return parseFloat(es.fontSize) <= 14 && (es.textTransform === 'uppercase' || parseFloat(es.letterSpacing) >= 0.5) && el.getBoundingClientRect().top < (head ? head.getBoundingClientRect().top + 4 : Infinity) + 0; });
      const ls = label ? getComputedStyle(label) : null;
      return {
        tag: sec.tagName.toLowerCase(), id: (sec.id || '').slice(0, 40), cls: cls(sec).slice(0, 60),
        y: Math.round(r.y), h: Math.round(r.h), bg: secBg, paint: paint ? { c: paint[0], share: Math.round(100 * paint[1] / (r.w * r.h)) / 100 } : null, bgImg, gradient: grad, coverMedia: covering ? covering.tag : null,
        padTop: Number.isFinite(minY) ? Math.max(0, Math.round(minY - r.y)) : null, padBottom: Number.isFinite(maxY) ? Math.max(0, Math.round(r.y + r.h - maxY)) : null,
        content: Number.isFinite(minX) ? { left: Math.round(minX), right: Math.round(maxX), w: Math.round(maxX - minX) } : null,
        align: hs ? hs.textAlign : null, textN,
        heading: head ? { tag: head.tagName, text: fullText(head).slice(0, 160), size: hs.fontSize, weight: hs.fontWeight, color: norm(hs.color), family: fam(hs.fontFamily)[0], lh: hs.lineHeight, ls: hs.letterSpacing, tt: hs.textTransform, maxW: Math.round(head.getBoundingClientRect().width), accents } : null,
        text: para ? { text: fullText(para).slice(0, 300), size: ps.fontSize, color: norm(ps.color), lh: ps.lineHeight, maxW: Math.round(para.getBoundingClientRect().width), stack: fam(ps.fontFamily).slice(0, 5), more: paras.slice(1).map(p => fullText(p).slice(0, 200)) } : null,
        gradientCss: bgImg === 'gradient' ? s.backgroundImage.slice(0, 240) : null,
        label: label ? { text: ownText(label).slice(0, 40), size: ls.fontSize, weight: ls.fontWeight, ls: ls.letterSpacing, tt: ls.textTransform, color: norm(ls.color), bg: solid(norm(ls.backgroundColor)), radius: ls.borderTopLeftRadius } : null,
        cols: row ? { n: row.cols, rows: row.rows, gap: row.gap, span: row.span } : null,
        card: cardOf(row, secBg),
        media: { n: media.length, largest: media.sort((a, b) => b.w * b.h - a.w * a.h)[0] || null, smallRow: media.filter(m => m.h <= 80 && m.w <= 260).length },
        buttons: btns.map(b => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30)),
        items: row ? kidsOf(row.el).filter(shown).slice(0, 8).map(k => {
          const t = k.querySelector('h2,h3,h4,h5,h6,strong,b');
          const lines = (k.innerText || '').trim().split(/\n+/).map(x => x.trim()).filter(Boolean);
          const title = t ? fullText(t) : lines[0] || '';
          const body = lines.filter(x => x !== title).find(x => x.length > 2) || '';
          const a = k.querySelector('a,button');
          return { title: title.slice(0, 70), text: body.slice(0, 160), media: !!k.querySelector('img,picture,video,svg'), link: a ? fullText(a).slice(0, 30) : null };
        }).filter(x => x.title || x.text) : [],
        details: sec.querySelectorAll('details,[aria-expanded]').length, inputs: sec.querySelectorAll('input:not([type=hidden]),textarea').length,
        links: sec.querySelectorAll('a').length, isHeader: !!sec.closest('header') || sec.tagName === 'HEADER' || !!sec.querySelector(':scope > nav'), isFooter: sec.tagName === 'FOOTER' || !!sec.closest('footer') || !!sec.querySelector(':scope > footer'),
      };
    });

    // nav bar
    // the bar at the top; or, below a promo strip or an ad slot, the bar that holds the home-link logo
    const bars = qsa('header,nav,[role="banner"]').filter(el => { const r = el.getBoundingClientRect(); return shown(el) && r.width >= VW * 0.6 && r.height >= 30 && r.height <= 200; });
    const lg = logoGroups.find(g => g.y < VH * 0.75);
    const navEl = bars.find(el => el.getBoundingClientRect().top + scrollY < 120) || (lg && bars.find(el => { const r = el.getBoundingClientRect(), y = r.top + scrollY; return y <= lg.y + 4 && y + r.height >= lg.y + lg.h - 4 && y < VH * 0.75; }));
    let nav = null;
    if (navEl) {
      const r = navEl.getBoundingClientRect(), s = getComputedStyle(navEl);
      let pos = s.position; for (let p = navEl.parentElement; p && pos === 'static' && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p).position; if (ps === 'sticky' || ps === 'fixed') pos = ps; }
      const links = [...navEl.querySelectorAll('a,button')].filter(a => { const rr = a.getBoundingClientRect(); return shown(a) && rr.width > 8 && rr.top < r.bottom && (a.innerText || '').trim(); });
      const plain = links.filter(a => !solid(norm(getComputedStyle(a).backgroundColor)) && parseFloat(getComputedStyle(a).borderTopWidth) === 0);
      const anchors = plain.filter(a => a.tagName === 'A');
      const xs = plain.map(a => a.getBoundingClientRect().left + a.getBoundingClientRect().width / 2);
      const logoEl = logos[0];
      nav = { y: Math.round(r.top + scrollY), h: Math.round(r.height), bg: solid(norm(s.backgroundColor)) || null, effBg: ownBg(navEl), position: pos, blur: s.backdropFilter && s.backdropFilter !== 'none' ? s.backdropFilter : null,
        borderBottom: parseFloat(s.borderBottomWidth) > 0 ? norm(s.borderBottomColor) : null, shadow: s.boxShadow !== 'none' ? s.boxShadow : null,
        links: plain.length, linkStyle: modeStyle(anchors.length >= 2 ? anchors : plain),
        linksCenter: xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null,
        ctas: links.filter(a => !plain.includes(a)).map(a => (a.innerText || '').trim().slice(0, 24)).slice(0, 3),
        logoX: logoEl ? logoEl.x : null, logoW: logoEl ? logoEl.w : null, items: plain.slice(0, 8).map(a => (a.innerText || '').trim().slice(0, 24)) };
    }

    // footer
    const footEl = [...document.querySelectorAll('footer,[role="contentinfo"]')].filter(shown).pop();
    let footer = null;
    if (footEl) {
      const s = getComputedStyle(footEl);
      const groups = [...footEl.querySelectorAll('ul,div,nav')].filter(g => g.querySelectorAll(':scope > li > a, :scope > a').length >= 3);
      const fl = [...footEl.querySelectorAll('a')].filter(x => shown(x) && (x.innerText || '').trim()).slice(0, 60);
      const heads = [...footEl.querySelectorAll('h2,h3,h4,h5,h6,strong,[class*="title" i],[class*="heading" i]')].filter(x => shown(x) && (x.innerText || '').trim()).slice(0, 20);
      footer = { bg: ownBg(footEl), color: norm(s.color), h: Math.round(footEl.getBoundingClientRect().height), groups: groups.length, linkStyle: modeStyle(fl), headStyle: modeStyle(heads),
        columns: groups.filter(g => !groups.some(o => o !== g && g.contains(o))).slice(0, 8).map(g => {
          // the column title: the nearest short text above the list inside its column
          const gr = g.getBoundingClientRect();
          let h = null;
          for (let p = g; p && p !== footEl && !h; p = p.parentElement) h = [...p.querySelectorAll('h2,h3,h4,h5,h6,strong,p,span,div,button')].find(x => !g.contains(x) && !x.querySelector('a') && (x.innerText || '').trim() && (x.innerText || '').trim().length < 40 && x.getBoundingClientRect().bottom <= gr.top + 4 && x.getBoundingClientRect().left >= gr.left - 8 && x.getBoundingClientRect().left <= gr.left + 40);
          return { title: h ? (h.innerText || '').trim().split(/\n/)[0].slice(0, 30) : '', links: [...g.querySelectorAll('a')].slice(0, 10).map(a => (a.innerText || '').trim().slice(0, 30)) };
        }),
        social: footEl.querySelectorAll('a[href*="twitter"],a[href*="x.com"],a[href*="linkedin"],a[href*="instagram"],a[href*="facebook"],a[href*="youtube"],a[href*="tiktok"],a[href*="github"]').length, newsletter: !!footEl.querySelector('input[type=email],input[name*=mail i]') };
    }

    // container width: centred elements with a max-width, and the content boxes of sections
    const maxW = {};
    for (let i = 0; i < every.length && i < 12000 && ((i & 255) || !spent('containers')); i++) {
      const el = every[i]; const mw = getComputedStyle(el).maxWidth;
      if (!mw.endsWith('px')) continue; const v = Math.round(parseFloat(mw)); if (v < 560 || v > 2000) continue;
      const r = el.getBoundingClientRect(); if (r.width < 400 || Math.abs((r.left) - (VW - r.right)) > 24) continue;
      maxW[v] = (maxW[v] || 0) + 1;
    }
    const breakpoints = {};
    const walkMedia = (rules, d) => { for (const rule of rules) { if (rule.media) for (const m of rule.media.mediaText.matchAll(/(min|max)-width:\s*(\d+(?:\.\d+)?)(px|em|rem)/g)) { const px = Math.round(parseFloat(m[2]) * (m[3] === 'px' ? 1 : 16)); breakpoints[px] = (breakpoints[px] || 0) + 1; } if (rule.cssRules && d < 3) walkMedia(rule.cssRules, d + 1); } };
    for (const sh of document.styleSheets) { try { walkMedia(sh.cssRules, 0); } catch (e) {} }
    const motion = {};
    if (still.sheet) still.sheet.disabled = true; // read the transitions the page sets, not the snap rule
    for (let i = 0; i < every.length && i < 4000; i++) { const s = getComputedStyle(every[i]); if (s.transitionDuration && s.transitionDuration !== '0s') add(motion, s.transitionDuration.split(',')[0] + ' ' + s.transitionTimingFunction.split(',')[0], 1); }
    if (still.sheet) still.sheet.disabled = false;
    const imgRadius = {};
    for (const im of document.querySelectorAll('img,video,picture')) { const r = im.getBoundingClientRect(); if (r.width * r.height < 20000) continue; add(imgRadius, getComputedStyle(im).borderTopLeftRadius, 1); }
    return { pageBg, nav, sections, footer, containers: top(maxW, 6), breakpoints: top(breakpoints, 10), motion: top(motion, 5), imgRadius: top(imgRadius, 5), body: document.body ? { size: getComputedStyle(document.body).fontSize, lh: getComputedStyle(document.body).lineHeight } : null };
  }, null);
  // @lite-end
  //lite: const structure = null;
  mark('structure');

  // ---------- visible blocks: text runs, controls, pictures and painted surfaces, in page coordinates ----------
  // @lite-cut (and no visible blocks)
  // read last, so late bars above the header have settled; styles are deduplicated into a table
  safe('unblock', unblock); await toTop(); await sleep(120); finishAnimations(); findShadows();
  // a bar that hides while the page scrolls down and is still above the page (its home link has slid out): scroll up
  // in slow steps, so a throttled scroll handler sees the way up (a quick down-and-up would hide it instead)
  // (only when no home link shows in the first screen: a compact sticky bar waiting above a visible masthead is normal)
  const slid = () => { const hs = qsa('a[href]').filter(a => isHomeHref(a.getAttribute('href'))).map(a => a.getBoundingClientRect()).filter(r => r.width > 8 && r.height > 4); return hs.some(r => r.bottom <= 2 && r.bottom > -400) && !hs.some(r => r.bottom > 2 && r.top < VH * 0.75); };
  if (safe('slid', slid, false)) {
    for (const y of [240, 160, 80, 0]) { jump(Math.min(y, Math.max(0, html.scrollHeight - VH))); try { window.dispatchEvent(new WheelEvent('wheel', { deltaY: -80 })); } catch (e) {} await sleep(180); }
    await toTop(); await sleep(200); finishAnimations();
    fixes.push({ fix: 'header_back', ok: !safe('slid', slid, true), t: now() });
  }
  ancClear();
  // the first screen still fading in (an entrance animation run by script, not by CSS): wait up to 3s while the
  // opacity of its text keeps rising
  const fade = () => { ancClear(); let sum = 0, low = 0; for (const el of qsa('h1,h2,h3,p,a,button').slice(0, 1500)) { const r = el.getBoundingClientRect(); if (!r.width || r.top >= VH || r.bottom <= 0 || !(el.innerText || '').trim()) continue; const o = Math.min(1, anc(el, 0).op); sum += o; if (o < 0.9) low++; } return [sum, low]; };
  // (stops once nothing has changed for 450ms: a hidden slide stays hidden)
  for (let t = 0, [s0, n0] = safe('fade', fade, [0, 0]), still = 0; n0 && still < 3 && t < 3000 && left() > 3000; t += 150) { await sleep(150); finishAnimations(); const [s1, n1] = safe('fade', fade, [0, 0]); still = s1 - s0 < 0.05 ? still + 1 : 0; s0 = s1; n0 = n1; }
  // a headline revealed by script (lines sliding up inside clipping wrappers) may still be moving: wait up to
  // 3s until every run of the h1 is on screen
  const h1 = qsa('h1')[0];
  const h1Shown = () => { const w = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.textContent.trim() || !n.parentElement) continue; const rg = document.createRange(); rg.selectNodeContents(n); const rr = rg.getBoundingClientRect(); if (rr.width && !vis(n.parentElement, rr, true)) return false; } return true; };
  if (h1 && h1.getBoundingClientRect().top + scrollY < VH) for (let t = 0; t < 3000 && left() > 2000 && !safe('h1', h1Shown, true); t += 150) { await sleep(150); finishAnimations(); ancClear(); }
  // entrance animations that started during the waits (a consent banner sliding in) end now, then the last sweep
  finishAnimations(); safe('unblock', unblock); await toTop(); ancClear(); zMemo.clear();
  const B = { styles: [], text: [], ctl: [], media: [], surf: [] };
  safe('blocks', () => {
    const skey = new Map();
    const MAXY = Math.min(PAGE_H, 16000);
    const sid = cs => { const k = [fam(cs.fontFamily)[0] || '', cs.fontSize, cs.fontWeight, norm(cs.color), cs.lineHeight, cs.letterSpacing, cs.textTransform, cs.textAlign, cs.fontStyle, cs.textDecorationLine].join('|'); let i = skey.get(k); if (i == null) { i = B.styles.length; skey.set(k, i); B.styles.push(k.split('|')); } return i; };
    const R = r => [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)];
    const opaque = c => c && !c.includes(':') ? c : null;
    const border = s => { const w = ['Top', 'Right', 'Bottom', 'Left'].map(k => s['border' + k + 'Style'] !== 'none' && parseFloat(s['border' + k + 'Width']) > 0 && !/:0\.0/.test(norm(s['border' + k + 'Color']) || ':0.0') ? parseFloat(s['border' + k + 'Width']) : 0); if (!w.some(Boolean)) return null; const side = w.every(Boolean) ? '' : ['t', 'r', 'b', 'l'].filter((k, i) => w[i]).join(''); return (side ? side + ' ' : '') + Math.max(...w) + 'px ' + norm(w[0] ? s.borderTopColor : w[2] ? s.borderBottomColor : w[3] ? s.borderLeftColor : s.borderRightColor); };
    const pad = s => [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(v => Math.round(parseFloat(v))).join(' ');
    const urlOf = urlIn;
    const short = (u, big) => !u ? null : u.startsWith('data:') ? (u.length < (big ? BIG : 3000) ? u : 'data:') : u.slice(0, 400);
    const inHome = el => { const a = closest(el, 'a[href]'); return !!(a && isHomeHref(a.getAttribute('href'))); };
    // document order of every element (later paints on top, z-index aside): `i` on every block
    const order = new Map();
    const ALL = SR.length ? deepAll() : document.body ? [...document.body.getElementsByTagName('*')] : [];
    for (let k = 0; k < ALL.length; k++) order.set(ALL[k], k);

    // text: every run of inline content, grouped under its nearest block-level element, in DOM order
    const runs = new Map();
    const roots = [document.body || html, ...SR];
    let tw = document.createTreeWalker(roots.shift(), NodeFilter.SHOW_TEXT);
    const nextText = () => { let n = tw.nextNode(); while (!n && roots.length) { tw = document.createTreeWalker(roots.shift(), NodeFilter.SHOW_TEXT); n = tw.nextNode(); } return n; };
    // a heading or paragraph is one block of text: a word set in an inline-level box inside it (a link with a dotted
    // underline, a rotating word stacked with its hidden siblings) stays in its line instead of floating over it;
    // a painted button inside a paragraph stays a control of its own
    const HP = /^(H[1-6]|P)$/, INL = /^(inline|inline-block|inline-flex|inline-grid|contents)$/;
    const blockOf = pe => {
      let blk = pe;
      while (blk.parentElement && blk !== document.body && /^(inline|contents)$/.test(getComputedStyle(blk).display)) blk = blk.parentElement;
      if (HP.test(blk.tagName)) return blk;
      for (let p = blk.parentElement, d = 0; p && p !== document.body && d < 3; p = p.parentElement, d++) {
        if (HP.test(p.tagName)) { const c = closest(blk, 'a,button,[role="button"]'); return c && p.contains(c) && opaque(norm(getComputedStyle(c).backgroundColor)) ? blk : p; }
        if (!INL.test(getComputedStyle(p).display)) break;
      }
      return blk;
    };
    let tn, seenText = 0, gap = false;
    while ((tn = nextText()) && seenText < 8000 && ((seenText & 255) || !spent('text'))) {
      const t = tn.textContent; if (!t.trim()) { gap = true; continue; } // whitespace between two spans is a space
      const pe = tn.parentElement; if (!pe || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|OPTION)$/.test(pe.tagName) || closest(pe, 'svg')) continue;
      seenText++;
      const rg = document.createRange(); rg.selectNodeContents(tn);
      const rr = rg.getBoundingClientRect(); if (rr.width < 1 || rr.height < 1 || rr.top + scrollY > MAXY || !vis(pe, rr, true)) { gap = false; continue; }
      const blk = blockOf(pe);
      let e = runs.get(blk);
      const st = sid(getComputedStyle(pe));
      if (!e) { e = { el: blk, l: rr.left, t: rr.top, r: rr.right, b: rr.bottom, txt: '', s: st, lb: rr.bottom, lt: rr.top, lr: rr.right }; runs.set(blk, e); }
      else {
        // a run that starts on a new line (after a <br>) is a new word even with no space in the markup
        // a new line (after a <br>, or under a taller word box): a word break, and a line start (U+2028 marks it)
        const nl = rr.top >= e.lb - 2 || (rr.left < e.lr - 2 && rr.top > e.lt + 2);
        if (nl) e.txt += '\u2028';
        else if (gap && !/\s$/.test(e.txt) && !/^\s/.test(t)) e.txt += ' ';
        e.l = Math.min(e.l, rr.left); e.t = Math.min(e.t, rr.top); e.r = Math.max(e.r, rr.right); e.b = Math.max(e.b, rr.bottom);
        // a phrase in another colour or weight inside the same line of text (two-tone headings)
        if (st !== e.s && (!e.alt || e.alt.s === st)) { e.alt = e.alt || { s: st, t: '' }; e.alt.t += (e.alt.t && gap ? ' ' : '') + t; }
      }
      gap = false;
      e.lb = rr.bottom; e.lt = rr.top; e.lr = rr.right;
      e.txt += t;
      // underline comes from the link around the text (text-decoration is not inherited by the span)
      if (!e.u) { const a = closest(pe, 'a'); if (a && pe !== a && getComputedStyle(pe).textDecorationLine === 'none' && /underline/.test(getComputedStyle(a).textDecorationLine)) e.u = 'underline'; }
    }
    for (const e of runs.values()) {
      if (B.text.length >= 3000) break;
      // the text with its forced line starts as offsets (nl): where a <br> or a block inside a heading starts a line
      let tx = ''; const nl = [];
      for (const part of e.txt.split('\u2028')) { const q = part.replace(/\s+/g, ' ').trim(); if (!q) continue; if (tx) { tx += ' '; nl.push(tx.length); } tx += q; }
      const o = { b: [Math.round(e.l), Math.round(e.t + scrollY), Math.round(e.r - e.l), Math.round(e.b - e.t)], s: e.s, tag: e.el.tagName.toLowerCase(), t: tx.slice(0, 240) };
      if (nl.length && nl.length <= 12 && nl[nl.length - 1] < 240) o.nl = nl;
      if (closest(e.el, 'a,button,[role="button"],summary,label')) o.a = 1;
      o.i = order.get(e.el) ?? -1;
      const zl = layer(e.el); if (zl) o.z = zl;
      if (e.u) o.u = e.u;
      if (e.alt && e.alt.t.trim()) o.alt = { s: e.alt.s, t: e.alt.t.trim().replace(/\s+/g, ' ').slice(0, 120) };
      // a heading or paragraph with styled phrases in their own boxes: its whole text, in reading order
      if (/^(H[1-6]|P)$/.test(e.el.tagName) && kidsOf(e.el).length) { const full = (e.el.innerText || '').trim().replace(/\s+/g, ' '); if (full !== o.t && full.length <= 300) o.full = full; }
      B.text.push(o);
    }

    let svgBytes = 0;
    // controls: links, buttons and fields, with their own paint
    for (const el of qsa('a[href],button,[role="button"],input:not([type=hidden]),select,textarea,summary')) {
      if (B.ctl.length >= 700 || spent('controls')) break;
      const r = el.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.top + scrollY > MAXY || !vis(el, r)) continue;
      const s = getComputedStyle(el), bb = btnBg(el, s), bd = border(s);
      const o = { b: R(r), tag: el.tagName.toLowerCase(), i: order.get(el) ?? -1, t: (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 80) };
      if (bb.c) o.bg = bb.c;
      if (bd) o.bd = bd;
      if (s.borderTopLeftRadius !== '0px') o.r = s.borderTopLeftRadius;
      if (s.boxShadow !== 'none') o.sh = s.boxShadow.slice(0, 100);
      if (o.bg || o.bd) o.p = pad(s);
      if ((el.innerText || '').trim()) {
        const te = textEl(el), tcs = getComputedStyle(te); o.s = sid(tcs);
        if (te !== el && tcs.textDecorationLine === 'none' && /underline/.test(s.textDecorationLine)) o.u = 'underline';
      }
      // (a card's photo inside its link is a picture, recorded with the pictures, not the link's icon)
      const ic = qsaIn(el, 'svg,img').find(x => { const xr = x.getBoundingClientRect(); return !x.ownerSVGElement && xr.width > 0 && xr.height <= 64; });
      if (ic) {
        const ir = ic.getBoundingClientRect(); o.ic = [Math.round(ir.left - r.left), Math.round(ir.width), Math.round(ir.height)];
        // the icon itself (arrow, chevron, globe): small inline svgs travel as markup, pictures by URL
        if (ic.tagName.toLowerCase() === 'svg') { const sv = serial(ic); if (sv.svg.length <= 3000 && svgBytes < 200000) { o.isvg = sv.svg; svgBytes += sv.svg.length; } }
        else if (ic.currentSrc || ic.src) o.isrc = (ic.currentSrc || ic.src).slice(0, 400);
      }
      if (el.getAttribute('aria-haspopup') || el.hasAttribute('aria-expanded')) o.pop = 1;
      if (el.tagName === 'A') { try { const u = new URL(el.href); o.h = u.host === location.host ? u.pathname.slice(0, 80) : u.host; } catch (e) {} }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { o.it = el.type || el.tagName.toLowerCase(); o.ph = (el.getAttribute('placeholder') || '').slice(0, 60); o.s = sid(s); }
      const zl = layer(el); if (zl) o.z = zl;
      B.ctl.push(o);
    }

    // pictures (img, video, canvas, iframe, inline svg, CSS background images) and painted surfaces, one walk
    for (let i = 0; i < ALL.length && i < 16000 && ((i & 255) || !spent('pictures')); i++) {
      const el = ALL[i], tag = el.tagName;
      if (el.ownerSVGElement || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|LINK|META|BR|SOURCE|TRACK|PICTURE)$/.test(tag)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top + scrollY > MAXY) continue;
      const s = getComputedStyle(el);
      const isSvg = tag.toLowerCase() === 'svg';
      const bgUrl = s.backgroundImage !== 'none' && !/^(linear|radial|conic|repeating)/.test(s.backgroundImage) ? urlOf(s.backgroundImage) : null;
      const mkUrl = maskOf(s);
      const media = isSvg || /^(IMG|VIDEO|CANVAS|IFRAME|EMBED|OBJECT)$/.test(tag) || bgUrl || mkUrl;
      const bg = opaque(norm(s.backgroundColor)), bd = border(s), sh = s.boxShadow !== 'none' ? s.boxShadow : null, grad = /gradient/.test(s.backgroundImage) ? s.backgroundImage : null;
      const painted = !mkUrl && ((bg && bg !== anc(up(el)).bg) || bd || sh || grad || (bg && /^(fixed|sticky)$/.test(s.position)));
      if (!media && !painted) continue;
      if (!vis(el, r)) continue;
      // how it is composited: its opacity with its ancestors' (a grain texture at 5%), and a blend mode on it or a
      // wrapper close above (a video multiplied into a gradient); both absent when plain
      const alpha = Math.round(anc(up(el), modeOf(s)).op * parseFloat(s.opacity) * 100) / 100;
      let blend = null; for (let p = el, d = 0; p && d < 4 && !blend; p = up(p), d++) { const m = getComputedStyle(p).mixBlendMode; if (m && m !== 'normal') blend = m; }
      const comp = o => { if (alpha < 0.98) o.alpha = alpha; if (blend) o.blend = blend; return o; };
      if (media && B.media.length < 500) {
        const o = { b: R(r), i, tag: isSvg ? 'svg' : mkUrl && !/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(tag) ? 'mask' : bgUrl && !/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(tag) ? 'bg' : tag.toLowerCase() };
        const home = inHome(el);
        if (tag === 'IMG') { o.src = short(el.currentSrc || el.src || el.getAttribute('data-src'), home); o.alt = (el.alt || '').slice(0, 80); o.nat = [el.naturalWidth, el.naturalHeight]; if (s.objectFit !== 'fill') o.fit = s.objectFit; if (s.objectPosition !== '50% 50%') o.op = s.objectPosition; }
        else if (tag === 'VIDEO') { o.src = short(el.currentSrc || (el.querySelector('source') || {}).src || null); o.poster = short(el.poster || null); if (s.objectFit !== 'fill') o.fit = s.objectFit; }
        else if (tag === 'IFRAME') {
          try { o.src = new URL(el.src).host; } catch (e) {}
          // a same-origin frame (an embedded player): its largest picture stands for its first frame
          try { const d = el.contentDocument; if (d) { const p = [...d.querySelectorAll('img,video')].map(x => [x, x.getBoundingClientRect()]).filter(([, xr]) => xr.width * xr.height > 4000).sort((x, y) => y[1].width * y[1].height - x[1].width * x[1].height)[0]; if (p) o.poster = short(p[0].tagName === 'VIDEO' ? p[0].poster : p[0].currentSrc || p[0].src); } } catch (e) {}
        }
        else if (o.tag === 'bg') { o.src = short(bgUrl, home); o.size = s.backgroundSize; o.pos = s.backgroundPosition; }
        // the shape is the mask file, the colour is the element's background colour
        else if (o.tag === 'mask') { o.src = short(mkUrl, home); o.paint = norm(s.backgroundColor); o.size = s.maskSize || s.webkitMaskSize; o.pos = s.maskPosition || s.webkitMaskPosition; }
        else if (isSvg) { const sv = serial(el); if ((sv.svg.length <= 6000 || (home && sv.svg.length < BIG)) && svgBytes < 400000) { o.svg = sv.svg; svgBytes += sv.svg.length; } o.fills = sv.fills.slice(0, 2); }
        if (s.borderTopLeftRadius !== '0px') o.r = s.borderTopLeftRadius;
        if (closest(el, 'a[href],button')) o.a = 1;
        const zl = layer(el); if (zl) o.z = zl;
        if (home) { const flt = filterOf(el, closest(el, 'a[href]')); if (flt) o.filter = flt; }
        B.media.push(comp(o));
      }
      if (painted && B.surf.length < 900 && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|IMG|VIDEO|svg)$/.test(tag) && !isSvg) {
        const o = { b: R(r), i, tag: tag.toLowerCase() };
        if (bg) o.bg = bg; if (bd) o.bd = bd; if (sh) o.sh = sh.slice(0, 100); if (grad) o.g = grad.slice(0, 240);
        if (s.borderTopLeftRadius !== '0px') o.r = s.borderTopLeftRadius;
        if (/^(fixed|sticky)$/.test(s.position)) o.pos = s.position;
        if (bgUrl) o.bgi = 1;
        o.p = pad(s);
        const zl = layer(el); if (zl) o.z = zl;
        B.surf.push(comp(o));
      }
    }
  });
  // @lite-end
  //lite: const B = null;
  const blocks = B;
  mark('blocks');
  safe('checks', () => checks(blocks));

  return {
    v: 8, url: location.href, shadowRoots: SR.length, emptyTop, ...(unstyled ? { unstyled } : {}), logoPass: light ? 'light' : 'rendered', warnings, errors, timing: { ...timing, total: now() }, fixes, overlays, env, dismissed, jsTheme, darkMark, structure, logoGroups, blocks, vw: VW, vh: VH, pageH: PAGE_H, ms: Math.round(performance.now() - T0), prefersDark, darkRules, unreadableSheets: unreadable,
    meta: { title: document.title, siteName: meta('og:site_name'), description: meta('description') || meta('og:description'), ogImage: meta('og:image'),
      themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => ({ c: norm(m.content), media: m.media || null })),
      tileColor: meta('msapplication-TileColor'), colorScheme: meta('color-scheme'), lang: html.lang, icons, ld },
    rootInfo: { bodyFont: document.body ? fam(getComputedStyle(document.body).fontFamily) : [], htmlClass: cls(html).slice(0, 80), dataTheme: html.getAttribute('data-theme') },
    rendered, light, logos, cssVars: varsOut, fontFaces: fontFaceSrc.slice(0, 40), loadedFonts, fontFiles, sheets: sheets.slice(0, 30), hint, copy,
  };
  } catch (e) {
    oops('fatal', e);
    return { v: 8, partial: true, url: location.href, warnings, errors, timing: { ...timing, total: now() }, fixes, overlays, env, dismissed, vw: innerWidth, vh: innerHeight, pageH: html.scrollHeight };
  }
})()
