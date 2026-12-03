/* BackComTrader app — in-app router (ES module, imported by shell.js). Owner request 2026-12-03: "the menu stays put,
 * only the content loads, no jerk".
 *
 * Every app page is still a complete static page (deep links and refresh work as before). When the router is active,
 * a click on a link to another page of the same app (same language) does not reload: the target HTML is fetched
 * (prefetched on hover / touchstart / focus), its <main> content, title, body classes, active nav state, boot data and
 * i18n strings are swapped in, the page's own stylesheets are loaded first (no flash of unstyled content) and its page
 * modules are evaluated again as fresh instances (import with a per-visit ?_r= key), so each page's init runs exactly
 * as on a fresh load. Classic page scripts (/assets/js/pages/*, e.g. the public tool widgets the in-app Tools embed)
 * are run again the same way, in document order before the modules; other classic scripts the page needs load once. A slim gold progress bar shows at once and a skeleton replaces the content when the fetch is slow.
 *
 * Cleanup (no leaks, no duplicate handlers): while a page is current, every listener it adds to a long-lived target
 * (window, document, <html>, <body>, MediaQueryList, the shell outside <main>), every timer and observer it creates and
 * every node it appends to <body> (modals) is recorded. Ownership is decided from the call stack: code running from one
 * of the current page's module URLs. On the next swap all of it is removed / cleared / disconnected, and the API layer
 * drops late answers to requests the old page made (api.js pageGuard), so a slow response cannot paint the new page.
 * Elements inside the old <main> are simply discarded with their listeners.
 *
 * Falls back to a normal navigation for anything else: other language, auth / install / logout pages, admin, the
 * public site, modifier clicks, target=_blank, downloads, [data-no-router], fetch errors, a page with a different shell.
 * Kill switch: localStorage bct_router=0 or ?router=0.
 *
 * Events: window 'app:navigate' {detail:{url, path}} after each swap.
 */
import { boot, addStrings, pageGuard } from './api.js';

const W = window, D = document, H = D.documentElement;
const rawST = W.setTimeout.bind(W), rawCT = W.clearTimeout.bind(W); // router timers: never page-owned, no stack cost
const OFF = (() => { try { return localStorage.getItem('bct_router') === '0' || /[?&]router=0\b/.test(location.search); } catch (e) { return false; } })();
const SUPPORTED = !OFF && 'fetch' in W && 'DOMParser' in W && W.history && history.pushState && typeof Promise !== 'undefined';
const REDUCED = () => W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PREFIX = boot.prefix || (/^\/vi\//.test(location.pathname) ? '/vi/app' : '/app');
// app paths that must load as full pages (different layout or side effects)
const NO_ROUTE = /^\/(?:login|register|logout|verify-email|forgot-password|reset-password|auth|2fa|complete-profile|install|manifest\.json)(?:\/|$)/;
const OUT_RE = /^\/(?:vi|en)\/(?:tools\/chart|blog|library)(?:\/|$)/; // pages with the "Back to the app" button
export const APP_FROM_KEY = 'bct_app_from';

// ----------------------------------------------------------------------------------------- remember the app page for Back
function rememberAppPage() {
  try { sessionStorage.setItem(APP_FROM_KEY, JSON.stringify({ url: location.pathname + location.search + location.hash, t: Date.now() })); } catch (e) { /* storage blocked */ }
}
D.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
  let u; try { u = new URL(a.href, location.href); } catch (x) { return; }
  if (u.origin === location.origin && (a.hasAttribute('data-app-out') || OUT_RE.test(u.pathname))) rememberAppPage();
}, true);

// Cross-document View Transitions (app-nav.css @view-transition) are meant for app -> app loads only. Leaving the app
// (chart, blog, library, public site) skips it: a pending transition toward a page that does not opt in can hold the
// next page's first frames (seen on the chart in Chromium).
W.addEventListener('pageswap', (e) => {
  if (!e.viewTransition) return;
  let u = null; try { u = e.activation && e.activation.entry && new URL(e.activation.entry.url); } catch (x) { u = null; }
  if (!u || u.origin !== location.origin || !(u.pathname === PREFIX || u.pathname.indexOf(PREFIX + '/') === 0)) e.viewTransition.skipTransition();
});

// ----------------------------------------------------------------------------------------- page scope (ownership by stack)
if (W.Error && Error.stackTraceLimit !== undefined && Error.stackTraceLimit < 60) { try { Error.stackTraceLimit = 60; } catch (e) { /* frozen */ } }
let pageUrls = [];          // absolute module URLs of the current page instance
let scope = newScope();
function newScope() { return { listeners: [], timers: new Set(), intervals: new Set(), observers: [], nodes: [], mql: [] }; }
function fromPage() {
  if (!pageUrls.length) return false;
  const s = new Error().stack || '';
  for (let i = 0; i < pageUrls.length; i++) if (s.indexOf(pageUrls[i] + ':') !== -1) return true;
  return false;
}
const mainEl = () => D.getElementById('main');
function longLived(target) {
  if (target === W || target === D || target === H || target === D.body) return true;
  if (typeof Node !== 'undefined' && target instanceof Node) {
    if (!target.isConnected) return false;           // detached / not yet inserted: goes away with its tree
    const m = mainEl(); return !(m && m.contains(target));
  }
  return true;                                       // MediaQueryList, visualViewport, BroadcastChannel …
}
function patch() {
  const ET = W.EventTarget && EventTarget.prototype;
  if (ET && !ET.__bctr) {
    const add = ET.addEventListener;
    ET.addEventListener = function (type, fn, opts) {
      if (fn && longLived(this) && fromPage()) scope.listeners.push([this, type, fn, opts]);
      return add.call(this, type, fn, opts);
    };
    ET.__bctr = 1;
  }
  const MQ = W.MediaQueryList && MediaQueryList.prototype;
  if (MQ && MQ.addListener && !MQ.__bctr) {
    const al = MQ.addListener;
    MQ.addListener = function (fn) { if (fn && fromPage()) scope.mql.push([this, fn]); return al.call(this, fn); };
    MQ.__bctr = 1;
  }
  const st = W.setTimeout, si = W.setInterval;
  W.setTimeout = function () { const id = st.apply(W, arguments); if (fromPage()) scope.timers.add(id); return id; };
  W.setInterval = function () { const id = si.apply(W, arguments); if (fromPage()) scope.intervals.add(id); return id; };
  for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver']) {
    const O = W[name]; if (!O) continue;
    const Wrapped = class extends O { constructor(cb, o) { super(cb, o); if (fromPage()) scope.observers.push(this); } };
    try { Object.defineProperty(Wrapped, 'name', { value: name }); } catch (e) { /* noop */ }
    W[name] = Wrapped;
  }
  const NP = W.Node && Node.prototype;
  if (NP) {
    for (const m of ['appendChild', 'insertBefore']) {
      const f = NP[m];
      NP[m] = function (n) { if (this === D.body && n && n.nodeType === 1 && fromPage()) scope.nodes.push(n); return f.apply(this, arguments); };
    }
  }
  const EP = W.Element && Element.prototype;
  if (EP && EP.append) {
    for (const m of ['append', 'prepend']) {
      const f = EP[m];
      EP[m] = function () { if (this === D.body && fromPage()) for (const n of arguments) if (n && n.nodeType === 1) scope.nodes.push(n); return f.apply(this, arguments); };
    }
  }
}
function cleanup() {
  const s = scope; scope = newScope();
  for (const [t, type, fn, opts] of s.listeners) { try { t.removeEventListener(type, fn, opts); } catch (e) { /* noop */ } }
  for (const [q, fn] of s.mql) { try { q.removeListener(fn); } catch (e) { /* noop */ } }
  s.timers.forEach((id) => clearTimeout(id)); s.intervals.forEach((id) => clearInterval(id));
  for (const o of s.observers) { try { o.disconnect(); } catch (e) { /* noop */ } }
  for (const n of s.nodes) { if (n.parentNode === D.body) n.remove(); }
  // modal leftovers (tools.js modal() locks scrolling on <html>)
  D.querySelectorAll('body > .ap-modal-scrim, body > .pk-modal-scrim').forEach((n) => n.remove());
  if (H.style.overflow === 'hidden') H.style.overflow = '';
  if (D.body.style.overflow === 'hidden') D.body.style.overflow = '';
  return s;
}
let gen = 0;
// URLs of page instances already swapped out: a request such code starts afterwards (an async init resuming after the
// swap, e.g. dashboard.js asking /api/campaigns once its first calls answered) is dropped too.
let deadUrls = [];
function fromDeadPage() {
  if (!deadUrls.length) return false;
  const s = new Error().stack || '';
  for (let i = 0; i < deadUrls.length; i++) if (s.indexOf(deadUrls[i] + ':') !== -1) return true;
  return false;
}
pageGuard.check = () => { if (!fromPage()) return fromDeadPage() ? () => false : null; const g = gen; return () => g === gen; };

// ----------------------------------------------------------------------------------------- fetch + prefetch
const cache = new Map(); // url -> {t, p: Promise<{html, url}>, run}
let runSeq = 0;
const TTL = 30000;
function keyOf(u) { return u.pathname + u.search; }
function getPage(u) {
  const k = keyOf(u), c = cache.get(k);
  if (c && Date.now() - c.t < TTL) return c;
  const e = { t: Date.now(), run: ++runSeq, preloaded: false };
  e.p = fetch(u.pathname + u.search, { credentials: 'same-origin', headers: { Accept: 'text/html', 'X-BCT-Router': '1' } }).then((res) => {
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !/text\/html/.test(ct)) throw new Error('router: ' + res.status);
    const fin = new URL(res.url || u.href, location.href);
    return res.text().then((html) => ({ html, url: fin }));
  });
  e.p.catch(() => cache.delete(k));
  cache.set(k, e);
  return e;
}
function moduleSrcs(doc) {
  return Array.from(doc.querySelectorAll('script[type="module"][src]')).map((s) => new URL(s.getAttribute('src'), location.href))
    .filter((u) => !/\/assets\/js\/app\/shell\.js$/.test(u.pathname));
}
const runUrl = (u, run) => { const x = new URL(u.href); x.searchParams.set('_r', String(run)); return x.href; };
// Classic (non-module) scripts. Pages that embed a public page widget (the in-app Tools reuse the public tool pages)
// carry classic scripts from /assets/js/pages/: those are page-owned, run again on every visit (fresh ?_r= URL, so
// their boot() sees the new DOM; document.readyState is 'complete', so they init at once) and their timers/listeners
// are cleaned up like a module's. Any other classic script the new page needs and the document lacks loads once.
const PAGE_CLASSIC = /^\/assets\/js\/pages\//;
function classicSrcs(doc) {
  return Array.from(doc.querySelectorAll('script[src]')).filter((s) => { const ty = (s.getAttribute('type') || '').trim().toLowerCase(); return !ty || ty === 'text/javascript' || ty === 'application/javascript'; })
    .map((s) => new URL(s.getAttribute('src'), location.href));
}
function loadClassic(href) {
  return new Promise((res) => {
    const s = D.createElement('script'); s.src = href; s.async = false; s.setAttribute('data-router-classic', '');
    s.onload = s.onerror = () => res(); setTimeoutRaw(res, 8000);
    D.head.appendChild(s);
  });
}
function preloadModules(e) {
  if (e.preloaded) return; e.preloaded = true;
  e.p.then(({ html }) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const u of moduleSrcs(doc)) {
      const l = D.createElement('link'); l.rel = 'modulepreload'; l.href = runUrl(u, e.run); l.setAttribute('data-router', ''); D.head.appendChild(l);
    }
    for (const u of classicSrcs(doc)) {
      if (!PAGE_CLASSIC.test(u.pathname)) continue;
      const l = D.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = runUrl(u, e.run); l.setAttribute('data-router', ''); D.head.appendChild(l);
    }
  }).catch(() => {});
}

// ----------------------------------------------------------------------------------------- eligibility
function routable(a, e) {
  if (!a || (e && (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey))) return null;
  if (a.hasAttribute('download') || a.hasAttribute('data-no-router') || a.hasAttribute('data-signout') || a.hasAttribute('data-app-out')) return null;
  const tg = a.getAttribute('target'); if (tg && tg !== '_self') return null;
  const href = a.getAttribute('href'); if (!href || href.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(href)) return null;
  let u; try { u = new URL(a.href, location.href); } catch (x) { return null; }
  if (u.origin !== location.origin) return null;
  if (!(u.pathname === PREFIX || u.pathname.indexOf(PREFIX + '/') === 0)) return null;
  if (PREFIX === '/app' && /^\/vi\//.test(u.pathname)) return null;
  const rest = u.pathname.slice(PREFIX.length) || '/';
  if (NO_ROUTE.test(rest) || /\.\w{2,5}$/.test(rest)) return null;
  if (u.pathname === location.pathname && u.search === location.search && u.hash) return null; // in-page anchor
  return u;
}

// ----------------------------------------------------------------------------------------- progress bar + skeleton
let bar = null, barTimer = 0, skelTimer = 0;
function progress(on) {
  if (!bar) { bar = D.createElement('div'); bar.className = 'ap-progress'; bar.setAttribute('aria-hidden', 'true'); bar.innerHTML = '<i></i>'; D.body.appendChild(bar); }
  const i = bar.firstChild; rawCT(barTimer);
  if (on) {
    bar.classList.remove('is-done'); bar.classList.add('is-on'); i.style.transform = 'scaleX(.08)';
    let p = .08; const tick = () => { p = p + (0.9 - p) * 0.12; i.style.transform = 'scaleX(' + p.toFixed(3) + ')'; barTimer = setTimeoutRaw(tick, 180); };
    barTimer = setTimeoutRaw(tick, 120);
  } else {
    bar.classList.add('is-done'); i.style.transform = 'scaleX(1)';
    barTimer = setTimeoutRaw(() => { bar.classList.remove('is-on'); barTimer = setTimeoutRaw(() => { i.style.transform = 'scaleX(0)'; }, 220); }, 160);
  }
}
const setTimeoutRaw = (f, ms) => rawST(f, ms);
function skeleton() {
  const m = mainEl(); if (!m) return;
  const label = boot.lang === 'vi' ? 'Đang tải trang…' : 'Loading page…';
  gen++; // the old page's DOM is gone from here on: its pending API answers are dropped instead of painting the skeleton
  m.innerHTML = `<div class="ap-content"><div class="ap-rskel" role="status" aria-live="polite" aria-label="${label}"><i></i><i></i><i></i><i></i><i></i></div></div>`;
}

// ----------------------------------------------------------------------------------------- swap
const NAV_SETS = ['.ap-aside .ap-nav', '#ap-drawer .ap-dnav', '.ap-bnav-in', '.ap-header .ap-menu-user'];
let serverBodyCls = D.body.className.split(/\s+/).filter(Boolean);
let navId = 0, current = location.pathname + location.search;
function hard(u) { location.assign(typeof u === 'string' ? u : u.href); }
function readJsonEl(doc, id) { const el = doc.getElementById(id); if (!el) return null; try { return JSON.parse(el.textContent); } catch (e) { return null; } }

async function go(u, o = {}) {
  const id = ++navId;
  H.classList.add('ap-routing');
  progress(true);
  const cur = D.querySelector('#main > .ap-content'); if (cur) cur.classList.add('is-leaving');
  rawCT(skelTimer); skelTimer = setTimeoutRaw(() => { if (id === navId) skeleton(); }, 220);
  let page;
  try {
    const e = getPage(u); preloadModules(e);
    page = await e.p; page.run = e.run; cache.delete(keyOf(u)); // a visit consumes the entry (fresh module instances next time)
  } catch (err) { if (id === navId) hard(u); return; }
  if (id !== navId) return;
  const fin = page.url;
  if (fin.origin !== location.origin || !(fin.pathname === PREFIX || fin.pathname.indexOf(PREFIX + '/') === 0)) { hard(fin); return; }
  const doc = new DOMParser().parseFromString(page.html, 'text/html');
  const nb = readJsonEl(doc, 'ap-boot');
  const newMain = doc.getElementById('main');
  if (!nb || nb.public || nb.lang !== boot.lang || !doc.querySelector('[data-app-root]') || !newMain) { hard(fin.href + u.hash); return; }
  // nav markup must match the current shell (same items) so only classes need syncing
  for (const sel of NAV_SETS) {
    const a = D.querySelector(sel), b = doc.querySelector(sel);
    if (!a !== !b || (a && a.querySelectorAll('a').length !== b.querySelectorAll('a').length)) { hard(fin.href + u.hash); return; }
  }
  // stylesheets: add the new page's ones (in order, before app-v2.css), wait for them, remove the old page's extras later
  const want = Array.from(doc.querySelectorAll('head link[rel="stylesheet"][href]')).map((l) => l.getAttribute('href'));
  const have = Array.from(D.querySelectorAll('head link[rel="stylesheet"][href]'));
  const haveHref = new Set(have.map((l) => l.getAttribute('href')));
  const anchor = have.find((l) => /\/assets\/css\/app\/app-v2\.css/.test(l.getAttribute('href'))) || null;
  const loads = [];
  for (const h of want) {
    if (haveHref.has(h)) continue;
    const l = D.createElement('link'); l.rel = 'stylesheet'; l.href = h;
    loads.push(new Promise((res) => { l.onload = l.onerror = res; setTimeoutRaw(res, 4000); }));
    if (anchor) D.head.insertBefore(l, anchor); else D.head.appendChild(l);
  }
  if (loads.length) await Promise.all(loads);
  if (id !== navId) return;

  const commit = () => {
    // 1. the old page lets go of everything it registered
    cleanup(); gen++; deadUrls = deadUrls.concat(pageUrls).slice(-60); pageUrls = [];
    D.querySelectorAll('script[src]').forEach((s) => { let p = ''; try { p = new URL(s.src).pathname; } catch (e) { /* noop */ } if (PAGE_CLASSIC.test(p)) s.remove(); });
    // 2. stylesheets the new page does not use
    const keep = new Set(want);
    D.querySelectorAll('head link[rel="stylesheet"][href]').forEach((l) => { const h = l.getAttribute('href'); if (/\/assets\/css\/app\//.test(h) && !keep.has(h)) l.remove(); else if (/\/assets\/css\/pages\//.test(h) && !keep.has(h)) l.remove(); });
    // 3. document data
    D.title = doc.title;
    const runtime = D.body.className.split(/\s+/).filter((c) => c && !serverBodyCls.includes(c));
    serverBodyCls = doc.body.className.split(/\s+/).filter(Boolean);
    D.body.className = serverBodyCls.concat(runtime).join(' ');
    Object.keys(boot).forEach((k) => { if (!(k in nb)) delete boot[k]; }); Object.assign(boot, nb);
    const ni = readJsonEl(doc, 'ap-i18n'); if (ni) addStrings(ni);
    for (const idn of ['ap-boot', 'ap-i18n']) { const a = D.getElementById(idn), b = doc.getElementById(idn); if (a && b) a.textContent = b.textContent; }
    for (const rel of ['canonical']) { const a = D.querySelector(`link[rel="${rel}"]`), b = doc.querySelector(`link[rel="${rel}"]`); if (a && b) a.setAttribute('href', b.getAttribute('href')); }
    // 4. active state in the sidebar, drawer, bottom bar and user menu
    for (const sel of NAV_SETS) {
      const A = D.querySelector(sel), B = doc.querySelector(sel); if (!A || !B) continue;
      const la = A.querySelectorAll('a'), lb = B.querySelectorAll('a');
      la.forEach((x, i) => {
        const y = lb[i]; x.className = y.className;
        if (y.hasAttribute('aria-current')) x.setAttribute('aria-current', y.getAttribute('aria-current')); else x.removeAttribute('aria-current');
        const sx = x.querySelector('.ap-dsq'), sy = y.querySelector('.ap-dsq'); if (sx && sy) sx.className = sy.className;
      });
    }
    // 5. content
    const m = mainEl();
    m.replaceChildren(...Array.from(newMain.childNodes).map((n) => D.adoptNode(n)));
    if (!o.pop) history.pushState({ bctr: 1 }, '', fin.pathname + fin.search + u.hash);
    else if (o.replace) history.replaceState({ bctr: 1 }, '', fin.pathname + fin.search + u.hash);
    current = location.pathname + location.search;
    const y = o.y || 0;
    if (u.hash && !o.pop) { const t = D.getElementById(decodeURIComponent(u.hash.slice(1))); if (t) t.scrollIntoView(); else W.scrollTo(0, 0); } else W.scrollTo(0, y);
    try { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); } catch (e) { /* noop */ }
  };
  rawCT(skelTimer);
  try {
    if (D.startViewTransition && !REDUCED() && D.visibilityState === 'visible') {
      const vt = D.startViewTransition(commit);
      await vt.updateCallbackDone;
    } else commit();
  } catch (err) { console.error('[router] swap', err); hard(fin.href + u.hash); return; }

  // 6. shared modules re-bind their page state (rebates.js ROOT / dictionary), then the page modules run as fresh instances
  for (const f of (W.__bctPageHooks || [])) { try { f(); } catch (err) { console.error('[router] page hook', err); } }
  // classic scripts first (document order, as on a fresh load: deferred classic scripts in <head> run before modules)
  const haveClassic = new Set(classicSrcs(D).map((x) => x.pathname + x.search));
  const classic = [], owned = [];
  for (const x of classicSrcs(doc)) {
    if (PAGE_CLASSIC.test(x.pathname)) { const r = runUrl(x, page.run); classic.push(r); owned.push(r); }
    else if (!haveClassic.has(x.pathname + x.search)) classic.push(x.href);
  }
  const mods = moduleSrcs(doc).map((x) => runUrl(x, page.run));
  pageUrls = owned.concat(mods);
  for (const src of classic) await loadClassic(src);
  for (const src of mods) {
    try { await import(src); } catch (err) { console.error('[router] module', src, err); }
  }
  H.classList.remove('ap-routing');
  if (id === navId) progress(false);
  W.dispatchEvent(new CustomEvent('app:navigate', { detail: { url: location.href, path: boot.path } }));
}

// ----------------------------------------------------------------------------------------- wiring
function init() {
  patch();
  // the first page: its module scripts are the ones in the DOM (same URLs the import map resolves to)
  pageUrls = moduleSrcs(D).map((u) => u.href).concat(classicSrcs(D).filter((u) => PAGE_CLASSIC.test(u.pathname)).map((u) => u.href));
  try { history.scrollRestoration = 'manual'; } catch (e) { /* noop */ }
  // pages rewrite their own query with replaceState (?tab=, ?period=): keep 'current' in step so popstate compares right
  const rs = history.replaceState;
  history.replaceState = function () { const before = location.pathname; const r = rs.apply(history, arguments); if (location.pathname === before) current = location.pathname + location.search; return r; };
  const st = history.state && typeof history.state === 'object' ? history.state : {};
  if (!st.bctr) { try { history.replaceState(Object.assign({}, st, { bctr: 1 }), '', location.href); } catch (e) { /* noop */ } }
  const ys = new Map(); // history entry scroll positions (keyed by path+search; good enough for back/forward)
  let sTimer = 0;
  W.addEventListener('scroll', () => { rawCT(sTimer); sTimer = setTimeoutRaw(() => { ys.set(location.pathname + location.search, W.scrollY); }, 120); }, { passive: true });
  D.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]'); const u = routable(a, e); if (!u) return;
    e.preventDefault();
    ys.set(location.pathname + location.search, W.scrollY);
    if (u.pathname === location.pathname && u.search === location.search) { go(u, { pop: true, replace: true }); return; }
    go(u);
  });
  W.addEventListener('popstate', () => {
    if (location.pathname + location.search === current) return; // hash-only entry (in-page anchor)
    const u = new URL(location.href);
    const rest = u.pathname.slice(PREFIX.length) || '/';
    if (!(u.pathname === PREFIX || u.pathname.indexOf(PREFIX + '/') === 0) || NO_ROUTE.test(rest)) { location.reload(); return; }
    go(u, { pop: true, y: ys.get(u.pathname + u.search) || 0 });
  });
  // prefetch on intent: hover (after a short delay), touchstart, keyboard focus
  let hoverT = 0;
  const intent = (e, delay) => {
    const a = e.target.closest && e.target.closest('a[href]'); const u = routable(a, null); if (!u || u.pathname === location.pathname) return;
    rawCT(hoverT);
    const run = () => { const c = getPage(u); preloadModules(c); };
    if (delay) hoverT = setTimeoutRaw(run, delay); else run();
  };
  D.addEventListener('mouseover', (e) => intent(e, 70), { passive: true });
  D.addEventListener('mouseout', () => rawCT(hoverT), { passive: true });
  D.addEventListener('touchstart', (e) => intent(e, 0), { passive: true });
  D.addEventListener('focusin', (e) => intent(e, 0));
  W.BCTRouter = { go: (href) => { const u = new URL(href, location.href); return go(u); }, get pageUrls() { return pageUrls.slice(); }, get scope() { return scope; }, cleanup };
}
if (SUPPORTED && !boot.public) init();
