/* T2-brokers-exchanges — vanilla re-implementation of backcom.io's broker/exchange client components
   (reverse-engineered from /_next/static/chunks/42ujrnudpb9f-.js, 0lndga4314193.js, 1kz88hnlrw7z_.js):
   BrokerPageClient (copy, tabs, read-more, scroll-spy, read progress, mobile bar, reviews, account slider),
   RebateCalc (forex per-lot + crypto fee-share), BlogRating (peek stars), CountUp,
   FxTable / FxCalc / CxTable / CxCalc / PickCompare (hub tables with search, sort, filters, compare),
   SortTable (rebate comparison page). Data comes from <script id="t2-islands"> (snapshot of the RSC props). */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var main = doc.querySelector('main.t2-page');
  if (!main) return;
  var LANG = main.dataset.lang || 'en';
  var BC = window.BC; // core.js: BC.t(key, vi, en, vars); other languages get their text from /assets/i18n/<code>.json (src/data/<code>/ui-brokers-js.json)
  var islands = {};
  try { islands = JSON.parse((doc.getElementById('t2-islands') || {}).textContent || '{}'); } catch (e) {}
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- class mapping: same rule as devtools/T2-extract.cjs (kept semantic classes + one generated class per utility set)
  var KEEP = /^(bk2-|bk4-|bkh-|bk-|bkc-|bct-|bc-|bcx-|bcx$|bk2$|bkh$|is-|group|peer|peek-rating|rv-|xp-|not-prose|prose)/;
  // utility names that backcom.io's verbatim component CSS targets directly (kept as plain classes too)
  var REF = ["bg-surface-1","border-dashed","sm:ml-auto","text-body","text-lead","cursor-pointer","flex","flex-1","flex-col","gap-1","gap-2","grow","items-center","items-end","max-w-full","min-w-0","mx-auto","relative","rounded-2xl","rounded-3xl","text-[14px]","text-base","text-center","w-full"];
  function hash(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  function X(s) {
    var t = s.split(/\s+/).filter(Boolean), keep = [], u = [];
    t.forEach(function (x) { if (KEEP.test(x)) keep.push(x); else { u.push(x); if (REF.indexOf(x) >= 0) keep.push(x); } });
    if (u.length) keep.push('x' + hash(u.join(' ')));
    return keep.join(' ');
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(tpl, o) { return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return k in o ? String(o[k]) : m; }); }
  function clamp(v, a, b) { return isFinite(v) ? Math.min(b, Math.max(a, v)) : a; }
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }

  // ---- icons (from backcom.io icon module)
  var IC = {
    arrow: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    copy: '<svg class="bk-copy-ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    copyOk: '<svg class="bk-copy-ok" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"/></svg>',
    tick: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    chev: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="bk4-chev"><path d="m6 9 6 6 6-6"/></svg>',
    check: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="bk4-opt-check"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    ctaArrow: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  // ---- clipboard (copyText + COPIED_MS from source)
  var COPIED_MS = 1600;
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
    function fallback() {
      var a = doc.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0';
      doc.body.appendChild(a); a.select(); var ok = false; try { ok = doc.execCommand('copy'); } catch (e) {} a.remove(); return ok;
    }
  }

  // ---- number formats (y, w, p, x from source)
  function money(e) { return e >= 1e3 ? '$' + Math.round(e).toLocaleString('en-US') : e >= 1 ? '$' + (Math.round(100 * e) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '$' + e.toFixed(2); }
  function num(e) { return e.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function money2(e) { return e >= 1e3 ? '$' + Math.round(e).toLocaleString('en-US') : '$' + (Math.round(100 * e) / 100).toLocaleString('en-US'); }
  function dollars(e) { return '$' + Number(e.toFixed(2)).toString(); }
  function kfmt(s) { return s >= 1e6 ? '$' + s / 1e6 + 'M' : '$' + s / 1e3 + 'K'; }
  // animated value (useTween N: cubic ease-out, 380ms)
  function tween(el, from, to, fmtFn, ms) {
    ms = reduced ? 0 : (ms || 380);
    if (el._raf) cancelAnimationFrame(el._raf);
    var t0 = performance.now();
    function step(t) {
      var o = ms === 0 ? 1 : Math.min(1, (t - t0) / ms), v = from + (to - from) * (1 - Math.pow(1 - o, 3));
      el.textContent = fmtFn(v); el._v = v;
      if (o < 1) el._raf = requestAnimationFrame(step);
    }
    el._raf = requestAnimationFrame(step);
  }

  /* =====================================================================================
     BrokerPageClient
     ===================================================================================== */
  function brokerPage() {
    var bk2 = $('.bk2');
    if (!bk2) return;
    $$('.bk2 [data-copy]').forEach(function (e) {
      e.addEventListener('click', function () {
        var t = e.dataset.copy || '', a = e.querySelector('.bk2-copy-lbl span');
        if (e.classList.contains('is-done')) return;
        var l = a ? a.textContent : '';
        copyText(t).then(function (ok) {
          if (!ok) return;
          if (a) a.textContent = e.dataset.done || l;
          e.classList.add('is-done');
          setTimeout(function () { if (a) a.textContent = l; e.classList.remove('is-done'); }, COPIED_MS);
        });
      });
    });
    $$('.bk2 [data-tab]').forEach(function (e) {
      e.addEventListener('click', function () { var t = doc.getElementById(e.dataset.tab || ''); if (t && t.tagName === 'INPUT') t.checked = true; });
    });
    var d = decodeURIComponent(location.hash.slice(1));
    if ((d === 'da-co-tai-khoan' || d === 'existing-account') && !doc.getElementById(d)) {
      var g2 = doc.getElementById('bk2g2');
      if (g2) { g2.checked = true; var sec = g2.closest('section'); if (sec) sec.scrollIntoView({ block: 'start' }); }
    }
    // read more
    var m = $('.bk2 .bk2-more'), xt = m && m.querySelector('.bk2-more-t'), body = m && m.querySelector('.bk2-more-body');
    if (m && xt && body) {
      if (body.scrollHeight <= body.clientHeight + 24) m.classList.add('is-short');
      var openFor = function (id) { var t = id ? doc.getElementById(id) : null; if (t && body.contains(t) && !xt.checked) { xt.checked = true; return true; } return false; };
      doc.addEventListener('click', function (ev) { var a = ev.target.closest && ev.target.closest('a[href^="#"]'); if (a) openFor(decodeURIComponent((a.getAttribute('href') || '').slice(1))); }, true);
      window.addEventListener('hashchange', function () { openFor(decodeURIComponent(location.hash.slice(1))); });
      if (openFor(d)) { var tg = doc.getElementById(d); if (tg) tg.scrollIntoView({ block: 'start' }); }
      xt.addEventListener('change', function () { if (!xt.checked && m.getBoundingClientRect().top < 0) { var s = m.closest('section'); if (s) s.scrollIntoView({ block: 'start' }); } });
    }
    // scroll spy + toc sub progress
    var spies = $$('.bk2 [data-spy]');
    var targets = spies.map(function (e) { return doc.getElementById(e.dataset.spy || ''); }).filter(Boolean);
    var sub = $('.bk2-toc-sub[data-prog]');
    var subLis = sub ? $$(':scope > li', sub) : [];
    var subIds = subLis.map(function (li) { return li.dataset.id || ''; });
    var subOwner = sub ? sub.dataset.tocSub || '' : '';
    var k = -1, inOwner = false;
    if (targets.length && 'IntersectionObserver' in window) {
      subIds.forEach(function (id) { var el = doc.getElementById(id); if (el && targets.indexOf(el) < 0) targets.push(el); });
      var io = new IntersectionObserver(function (entries) {
        var changed = false;
        entries.forEach(function (t) {
          if (sub && t.target.id === subOwner) { inOwner = t.isIntersecting; k = inOwner ? Math.max(k, 0) : -1; changed = true; }
          else if (sub && t.isIntersecting) { var i = subIds.indexOf(t.target.id); if (i >= 0) { inOwner = true; k = Math.max(k, i); changed = true; } }
        });
        if (changed) { var upto = inOwner ? k : -1; subLis.forEach(function (li, i) { li.classList.toggle('is-open', i <= upto); }); if (sub) sub.toggleAttribute('data-any', upto >= 0); }
        entries.forEach(function (a) {
          if (!a.isIntersecting || spies.every(function (e) { return e.dataset.spy !== a.target.id; })) return;
          spies.forEach(function (e) { e.classList.toggle('is-on', e.dataset.spy === a.target.id); });
          spies.filter(function (e) { return e.classList.contains('is-on') && e.offsetParent !== null; }).forEach(function (e) {
            var list = e.closest('.bk2-toc-list');
            if (!list) { var nav = e.closest('ul'); if (nav && nav.scrollWidth > nav.clientWidth) { nav.scrollLeft = e.offsetLeft - (nav.clientWidth - e.offsetWidth) / 2; } return; }
            var s = list.getBoundingClientRect(), r = e.getBoundingClientRect();
            if (r.top < s.top) list.scrollTop -= s.top - r.top + 8; else if (r.bottom > s.bottom) list.scrollTop += r.bottom - s.bottom + 8;
          });
        });
      }, { rootMargin: '-35% 0px -55% 0px' });
      targets.forEach(function (t) { io.observe(t); });
    }
    // read progress
    var bodyEl = doc.getElementById('bk2-body'), fills = $$('.bk2 [data-read-fill]'), pcts = $$('.bk2 [data-read-pct]');
    if (bodyEl && fills.length + pcts.length > 0) {
      var raf = 0, last = -1;
      var upd = function () {
        raf = 0;
        var s = bodyEl.getBoundingClientRect(), a = s.height - 0.6 * innerHeight, l = a <= 0 ? 1 : Math.min(1, Math.max(0, -s.top / a)), n = Math.round(100 * l);
        if (n === last) return; last = n;
        fills.forEach(function (e) { e.style.transform = 'scaleX(' + l + ')'; });
        pcts.forEach(function (e) { e.textContent = n + '%'; });
      };
      var req = function () { if (!raf) raf = requestAnimationFrame(upd); };
      upd(); addEventListener('scroll', req, { passive: true }); addEventListener('resize', req, { passive: true });
    }
    // mobile sticky bar shows once the hero offer card scrolled away
    var cta = doc.getElementById('bk2-cta'), bar = doc.getElementById('bk2-mbar');
    if (cta && bar && 'IntersectionObserver' in window) {
      var setVar = function (on) { if (on && bar.offsetHeight > 0) { root.setAttribute('data-bk-mbar', ''); root.style.setProperty('--bk-mbar-h', bar.offsetHeight + 'px'); } else { root.removeAttribute('data-bk-mbar'); root.style.removeProperty('--bk-mbar-h'); } };
      new IntersectionObserver(function (en) { var e = en[0]; if (!e) return; bar.hidden = e.isIntersecting || e.boundingClientRect.top > 0; setVar(!bar.hidden); }).observe(cta);
    }
    // review form -> POST /api/reviews (same endpoint as backcom.io; captcha only exists on the origin)
    var MSG = {
      get ok() { return BC.t('brokers.msg.ok', 'Đã nhận đánh giá, đang chờ duyệt.', 'Review received — pending moderation.'); },
      get fail() { return BC.t('brokers.msg.fail', 'Chưa gửi được đánh giá. Vui lòng thử lại.', 'Could not submit your review. Please try again.'); },
      get fast() { return BC.t('brokers.msg.fast', 'Bạn gửi hơi nhanh — vui lòng đợi vài giây rồi gửi lại.', 'That was a bit fast — please wait a few seconds and try again.'); },
      get limit() { return BC.t('brokers.msg.limit', 'Bạn đã gửi quá nhiều đánh giá. Vui lòng thử lại sau.', 'Too many reviews submitted. Please try again later.'); },
      get invalid() { return BC.t('brokers.msg.invalid', 'Đánh giá chưa hợp lệ: tên 1–40 ký tự, nội dung 10–4000 ký tự, tối đa 1 đường dẫn.', 'Review not valid: name 1–40 characters, review 10–4000 characters, at most 1 link.'); },
      get chat() { return BC.t('brokers.msg.chat', 'Bạn có thể gửi đánh giá cho đội hỗ trợ qua', 'You can send your review to our support team via'); }
    };
    var started = Date.now();
    $$('.bk2-rvform').forEach(function (f) {
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var note = f.querySelector('.bk2-rvnote'), btn = f.querySelector('button[type=submit]'), fd = new FormData(f);
        var r = function (k) { return Number(fd.get('r_' + k)) || undefined; };
        var payload = { exchange: f.dataset.exchange, authorName: String(fd.get('author') || '').trim(), body: String(fd.get('comment') || '').trim(), categoryRatings: { management: r('management'), spread: r('spread'), platform: r('platform'), withdrawal: r('withdrawal') }, fillMs: Date.now() - started, website: String(fd.get('website') || '') };
        var links = (payload.body.match(/https?:\/\//g) || []).length;
        // no review backend on this host (static build): keep the verbatim fail message and offer the support chat instead
        var offline = function () { if (!note || f.querySelector('[data-rv-fallback]')) return; var p = doc.createElement('p'); p.setAttribute('data-rv-fallback', ''); p.className = note.className.split(/\s+/).filter(function (c) { return c !== 'bk2-rvnote' && c !== X('text-accent') && c !== X('text-down'); }).join(' '); p.style.marginTop = '6px'; p.innerHTML = esc(MSG.chat) + ' <a href="https://t.me/SP_BackComTrader" target="_blank" rel="noopener" style="color:var(--color-accent);text-decoration:underline">Telegram</a> · <a href="https://zalo.me/0826016666" target="_blank" rel="noopener" style="color:var(--color-accent);text-decoration:underline">Zalo</a>'; note.insertAdjacentElement('afterend', p); };
        var show = function (msg, ok) { if (note) { note.textContent = msg; note.classList.toggle(X('text-accent'), ok); note.classList.toggle(X('text-down'), !ok); note.style.color = ok ? 'var(--color-accent)' : 'var(--color-down)'; } };
        if (payload.authorName.length < 1 || payload.authorName.length > 40 || payload.body.length < 10 || payload.body.length > 4000 || links > 1) return show(MSG.invalid, false);
        if (payload.fillMs < 3000) return show(MSG.fast, false);
        if (btn) btn.disabled = true;
        fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(function (res) {
          if (res.status === 201) { show(MSG.ok, true); f.reset(); return; }
          if (btn) btn.disabled = false;
          if (res.status === 429) return show(MSG.limit, false);
          if (res.status === 422) return res.json().catch(function () { return {}; }).then(function (j) { show(j.errors && j.errors.fillMs && String(j.errors.fillMs).indexOf('too_fast') >= 0 ? MSG.fast : MSG.invalid, false); });
          show(MSG.fail, false); if (res.status === 404 || res.status === 405 || res.status >= 500) offline();
        }, function () { if (btn) btn.disabled = false; show(MSG.fail, false); offline(); });
      });
    });
    // account-type slider
    $$('.bk2 [data-slider]').forEach(function (e) {
      var tr = e.querySelector('[data-acct-track]'); if (!tr) return;
      var snav = e.querySelector('[data-snav]'), prev = e.querySelector('[data-prev]'), next = e.querySelector('[data-next]');
      var upd = function () {
        var max = tr.scrollWidth - tr.clientWidth, can = max > 4, x = Math.abs(tr.scrollLeft), l = can && x > 4, r = can && x < max - 4;
        if (snav) snav.hidden = !can; tr.toggleAttribute('data-l', l); tr.toggleAttribute('data-r', r);
        if (prev) prev.disabled = !l; if (next) next.disabled = !r;
      };
      var go = function (dir) { var li = tr.querySelector(':scope > li'), gap = parseFloat(getComputedStyle(tr).columnGap) || 16; tr.scrollBy({ left: dir * (li ? li.offsetWidth + gap : 0.8 * tr.clientWidth), behavior: reduced ? 'auto' : 'smooth' }); };
      if (prev) prev.addEventListener('click', function () { go(-1); });
      if (next) next.addEventListener('click', function () { go(1); });
      var drag = null, moved = false;
      tr.addEventListener('pointerdown', function (ev) { if (ev.pointerType === 'mouse' && ev.button === 0) drag = { x: ev.clientX, left: tr.scrollLeft, moved: false, id: ev.pointerId }; });
      tr.addEventListener('pointermove', function (ev) {
        if (!drag || ev.pointerId !== drag.id) return;
        var dx = ev.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 4) return;
        if (!drag.moved) { drag.moved = true; tr.setPointerCapture(ev.pointerId); tr.classList.add('is-drag'); }
        tr.scrollLeft = drag.left - dx; ev.preventDefault();
      });
      var end = function (ev) { if (drag && ev.pointerId === drag.id) { if (drag.moved) { moved = true; tr.classList.remove('is-drag'); if (tr.hasPointerCapture(ev.pointerId)) tr.releasePointerCapture(ev.pointerId); setTimeout(function () { moved = false; }, 0); } drag = null; } };
      tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
      tr.addEventListener('click', function (ev) { if (moved) { ev.preventDefault(); ev.stopPropagation(); } }, true);
      tr.addEventListener('dragstart', function (ev) { ev.preventDefault(); });
      tr.addEventListener('scroll', upd, { passive: true });
      if ('ResizeObserver' in window) new ResizeObserver(upd).observe(tr);
      upd();
    });
  }

  /* =====================================================================================
     Symbol pictograms (component p in the calc chunk)
     ===================================================================================== */
  var IMG = '/assets/img/brokers';
  var FLAG = { USD: 'us', EUR: 'eu', GBP: 'gb', JPY: 'jp', AUD: 'au', CAD: 'ca', CHF: 'ch', NZD: 'nz', CNY: 'cn' };
  var CRYPTO = ['btc', 'eth', 'bnb', 'ltc', 'doge', 'bch', 'ada', 'xtz', 'eos', 'uni', 'dash'];
  var PATHS = {
    bars: '<path d="M8.2 5h7.6l1.3 5.2H6.9z"/><path d="M3.3 12.2h7.4l1.1 5.6H2z"/><path d="M13.3 12.2h7.4l1.3 5.6h-9.8z"/>',
    drop: '<path d="M12 3c3.6 4.4 5.6 7.6 5.6 10.4a5.6 5.6 0 0 1-11.2 0C6.4 10.6 8.4 7.4 12 3Zm-2.6 10.3a.9.9 0 0 0-.9.9 3.5 3.5 0 0 0 3.5 3.5.9.9 0 0 0 0-1.8 1.7 1.7 0 0 1-1.7-1.7.9.9 0 0 0-.9-.9Z" fill-rule="evenodd"/>',
    barrel: '<path d="M6 3.5h12a1 1 0 0 1 0 2h-.6v4.8h.6a1 1 0 0 1 0 2h-.6v4.9h.6a1 1 0 0 1 0 2H6a1 1 0 0 1 0-2h.6v-4.9H6a1 1 0 0 1 0-2h.6V5.5H6a1 1 0 0 1 0-2Zm6 5.2c-1.5 1.9-2.3 3.1-2.3 4.1a2.3 2.3 0 0 0 4.6 0c0-1-.8-2.2-2.3-4.1Z" fill-rule="evenodd"/>',
    chart: '<path d="M4 18.5h16a1 1 0 0 1 0 2H4a1 1 0 0 1-1-1v-15a1 1 0 0 1 2 0v14Zm3.3-4.2 3.4-3.6 2.6 2.2 4.6-5.3a1 1 0 1 1 1.5 1.3l-5.2 6a1 1 0 0 1-1.4.1L10.8 13l-2.1 2.3a1 1 0 0 1-1.4-1Z"/>'
  };
  function pic(src, cls) { return '<span class="' + X('bk2-sym-pic block rounded-full bg-cover bg-center ' + (cls || '')) + '" style="background-image:url(' + src + ')"></span>'; }
  function disc(bg, p) { return '<span class="' + X('bk2-sym-pic grid size-[22px] place-items-center rounded-full') + '" style="background:' + bg + '"><svg viewBox="0 0 24 24" width="14" height="14" fill="#fff" aria-hidden="true">' + p + '</svg></span>'; }
  function pair(b, q) { return '<span class="' + X('relative block size-[22px]') + '">' + pic(IMG + '/symbols/flags/' + b + '.svg', 'absolute top-0 left-0 size-[15px]') + pic(IMG + '/symbols/flags/' + q + '.svg', 'bk2-sym-q absolute right-0 bottom-0 size-[15px]') + '</span>'; }
  function symIcon(symbol) {
    var s = String(symbol).toUpperCase(), h = null;
    if (s === 'XAUUSD') h = disc('#f2c12e', PATHS.bars);
    else if (s === 'XAGUSD') h = disc('#b9bec5', PATHS.bars);
    else if (s === 'USOIL' || s === 'OIL') h = disc('#4a2420', PATHS.drop);
    else if (s === 'UKOIL') h = disc('#2c3138', PATHS.barrel);
    else if (s === 'INDICES') h = disc('#2f5bd3', PATHS.chart);
    else if (s === 'FX_ALL' || s === 'FX_MAJORS') h = pair('eu', 'us');
    else if (s === 'CRYPTO_ALL') h = pic(IMG + '/symbols/crypto/btc.svg', 'size-[22px]');
    else if (/^[A-Z]{6}$/.test(s) && FLAG[s.slice(0, 3)] && FLAG[s.slice(3)]) h = pair(FLAG[s.slice(0, 3)], FLAG[s.slice(3)]);
    else if (/USD$/.test(s)) { var c = s.slice(0, -3).toLowerCase(); c = c === 'dsh' ? 'dash' : c; if (CRYPTO.indexOf(c) >= 0) h = pic(IMG + '/symbols/crypto/' + c + '.svg', 'size-[22px]'); }
    return h ? '<span aria-hidden="true" class="' + X('bk2-sym inline-block shrink-0') + '">' + h + '</span>' : '<span aria-hidden="true" class="' + X('inline-block w-[22px] shrink-0') + '"></span>';
  }
  function tierIcon(t, lg) {
    var st = t.hue ? ' style="--k:' + t.hue + '"' : '';
    if (t.art && t.art.length) return '<span aria-hidden="true" class="' + (lg ? 'bk4-tiles' : 'bk4-tiles bk4-tiles--sm') + '">' + t.art.map(function (a) { return '<span class="' + (lg ? 'bk4-tile' : 'bk4-tile bk4-tile--sm') + '"' + st + '><span class="bk4-art" style="background-image:url(' + a + ')"></span></span>'; }).join('') + '</span>';
    if (t.icon) return '<span aria-hidden="true" class="' + (lg ? 'bk4-tic bk4-tic--lg' : 'bk4-tic') + '"' + st + '>' + t.icon + '</span>';
    return '';
  }

  /* =====================================================================================
     Listbox picker (component k): combobox button + listbox with full keyboard support
     ===================================================================================== */
  function picker(id, labelId, opts, value, onChange) {
    var b = Math.max(0, opts.findIndex(function (o) { return o.key === value; })), cur = opts[b];
    var html = '<div class="' + X('relative mt-2.5') + '" data-pick="' + id + '">' +
      '<button type="button" id="' + id + '" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '-lb" aria-labelledby="' + labelId + ' ' + id + '" class="bk4-pick">' + (cur ? cur.lead : '') + '<span class="' + X('min-w-0 flex-1 truncate') + '">' + esc(cur ? cur.label : '') + '</span>' + IC.chev + '</button>' +
      '<ul id="' + id + '-lb" role="listbox" aria-labelledby="' + labelId + '" tabindex="-1" class="bk4-menu">' +
      opts.map(function (o, i) { return '<li id="' + id + '-o' + i + '" data-i="' + i + '" role="option" aria-selected="' + (i === b) + '" class="bk4-opt">' + o.lead + '<span class="' + X('min-w-0 flex-1 truncate') + '">' + esc(o.label) + '</span>' + (o.meta ? '<span class="' + (o.hot ? 'bk4-opt-meta is-hot' : 'bk4-opt-meta') + '">' + esc(o.meta) + '</span>' : '') + IC.check + '</li>'; }).join('') +
      '</ul></div>';
    return { html: html, bind: function (scope) {
      var wrap = scope.querySelector('[data-pick="' + id + '"]'), btn = wrap.querySelector('button'), lb = wrap.querySelector('ul');
      var open = false, act = b, typed = { s: '', t: 0 }, n = opts.length - 1;
      var setAct = function (i) { act = clamp(i, 0, n); $$('li', lb).forEach(function (li, j) { li.toggleAttribute('data-act', open && j === act); }); btn.setAttribute('aria-activedescendant', open ? id + '-o' + act : ''); var a = lb.querySelector('[data-i="' + act + '"]'); if (a && open) a.scrollIntoView({ block: 'nearest' }); };
      var show = function (i) {
        var r = wrap.getBoundingClientRect(), need = Math.min(340, 52 * opts.length + 14), below = innerHeight - r.bottom;
        lb.toggleAttribute('data-up', below < need + 12 && r.top > below);
        open = true; lb.setAttribute('data-open', ''); btn.setAttribute('aria-expanded', 'true'); setAct(i);
      };
      var hide = function () { open = false; lb.removeAttribute('data-open'); btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); };
      var pick = function (i) { var o = opts[i]; hide(); if (o) onChange(o.key); };
      btn.addEventListener('click', function () { open ? hide() : show(b); });
      btn.addEventListener('keydown', function (e) {
        var k = e.key, mv = function (i) { e.preventDefault(); open ? setAct(i) : show(i); };
        if (k === 'ArrowDown') { if (open && e.altKey) return; return mv(open ? act + 1 : b); }
        if (k === 'ArrowUp') { if (open && e.altKey) { e.preventDefault(); return pick(act); } return mv(open ? act - 1 : b); }
        if (k === 'Home') return mv(0);
        if (k === 'End') return mv(n);
        if (k === 'PageDown' && open) return mv(act + 10);
        if (k === 'PageUp' && open) return mv(act - 10);
        if (k === 'Enter' || k === ' ') { e.preventDefault(); return open ? pick(act) : show(b); }
        if (k === 'Escape' && open) { e.preventDefault(); return hide(); }
        if (k === 'Tab' && open) return pick(act);
        if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          var now = Date.now(); typed.s = now - typed.t > 700 ? k.toLowerCase() : typed.s + k.toLowerCase(); typed.t = now;
          var from = open ? act : b;
          for (var i = 0; i < opts.length; i++) { var j = (from + (typed.s.length > 1 ? i : i + 1)) % opts.length; if (opts[j].label.toLowerCase().indexOf(typed.s) === 0) return mv(j); }
        }
      });
      $$('li', lb).forEach(function (li, i) { li.addEventListener('pointermove', function () { if (act !== i) setAct(i); }); li.addEventListener('click', function () { pick(i); }); });
      doc.addEventListener('pointerdown', function (e) { if (open && !wrap.contains(e.target)) hide(); });
    } };
  }

  /* =====================================================================================
     RebateCalc
     ===================================================================================== */
  function rebateCalc() {
    var props = (islands.RebateCalc || [])[0], box = $('.bk4-calc');
    if (!props || !box) return;
    if (props.kind === 'forex') forexCalc(box, props); else cryptoCalc(box, props);
  }
  function forexCalc(box, P) {
    var tiers = P.tiers, rows = P.rows, s = P.s, cta = P.cta, uid = 'rc' + hash(location.pathname);
    var st = { tier: P.tier, sym: P.symbol, lots: 10 };
    var seg = tiers.length <= 3 && tiers.every(function (t) { return t.label.length <= 24; });
    var bigEl = null, yrEl = null, prevBig = null, prevYr = null;
    function render() {
      var f = rows.find(function (r) { return r.symbol === st.sym; }) || rows[0];
      var rate = f ? f.cells[st.tier] : undefined, C = rate === undefined ? 0 : st.lots * rate;
      var E = (Math.min(Math.max(st.lots, 1), 500) - 1) / 499;
      var I = f ? tiers.filter(function (t) { return f.cells[t.key] !== undefined; }).map(function (t) { return Object.assign({}, t, { rate: f.cells[t.key] }); }) : [];
      var T = I.reduce(function (m, t) { return Math.max(m, t.rate); }, 0);
      var tierPick = seg ? null : picker(uid + '-t', uid + '-tl', tiers.map(function (t) { var v = f && f.cells[t.key]; return { key: t.key, label: t.label, lead: tierIcon(t, true), meta: v === undefined ? '—' : money(v) + s.perLot, hot: v !== undefined && v === T }; }), st.tier, function (k) { st.tier = k; render(); });
      var symPick = picker(uid + '-s', uid + '-sl', rows.map(function (r) { var v = r.cells[st.tier]; return { key: r.symbol, label: r.label, lead: '<span class="bk4-tile bk4-tile--sym">' + symIcon(r.symbol) + '</span>', meta: v === undefined ? '—' : money(v) + s.perLot }; }), st.sym, function (k) { st.sym = k; render(); });
      var lot = s.lot || 'lot';
      var h = '<div class="' + X('space-y-6 p-5 sm:p-7') + '"><div><p id="' + uid + '-tl" class="' + X('text-small font-medium text-ink-3') + '">' + esc(s.tier) + '</p>' +
        (seg ? '<div class="bk4-seg ' + X('mt-2.5') + '" role="group" aria-labelledby="' + uid + '-tl">' + tiers.map(function (t) { return '<button type="button" data-tier="' + t.key + '" aria-pressed="' + (t.key === st.tier) + '" class="' + X('bk4-seg-btn inline-flex items-center justify-center gap-1.5') + '">' + tierIcon(t) + esc(t.label) + '</button>'; }).join('') + '</div>' : tierPick.html) +
        '</div><div><p id="' + uid + '-sl" class="' + X('text-small font-medium text-ink-3') + '">' + esc(s.symbol) + '</p>' + symPick.html + '</div>' +
        '<div><div class="' + X('flex items-baseline justify-between gap-3') + '"><label for="' + uid + '-lots" class="' + X('text-small font-medium text-ink-3') + '">' + esc(s.lots) + '</label><input type="number" inputmode="decimal" min="0" max="100000" step="1" value="' + st.lots + '" aria-label="' + esc(s.lots) + '" class="' + X('bk4-num w-24 text-right') + '" data-num></div>' +
        '<div class="' + X('bk4-rangewrap relative mt-4') + '" style="--p:' + (100 * E) + '%;--pn:' + E + '"><input id="' + uid + '-lots" type="range" min="1" max="500" step="1" value="' + Math.min(st.lots, 500) + '" class="' + X('bk4-range w-full') + '" data-range><span aria-hidden="true" class="bk4-bubble">' + num(st.lots) + ' ' + esc(lot) + '</span></div>' +
        '<div aria-hidden="true" class="' + X('mt-1 flex justify-between text-micro text-ink-4 tabular-nums') + '"><span>1</span><span>500+</span></div>' +
        '<div class="' + X('mt-3 flex flex-wrap items-center gap-2') + '"><span class="' + X('text-caption text-ink-4') + '">' + esc(s.quick) + '</span>' + [10, 50, 200].map(function (v) { return '<button type="button" aria-pressed="' + (st.lots === v) + '" class="bk4-chip-btn" data-lots="' + v + '">' + v + ' ' + esc(lot) + '</button>'; }).join('') + '</div></div></div>' +
        '<div class="' + X('bk4-calc-out flex flex-col justify-between gap-6 border-t border-hairline p-5 sm:p-7 md:rounded-tr-[calc(1.5rem-1px)] md:border-t-0 md:border-l') + '" aria-live="polite"><div><p class="' + X('text-small font-medium text-ink-3') + '">' + esc(s.result) + '</p>' +
        (rate === undefined ? '<p class="' + X('mt-3 text-body text-ink-3') + '">' + esc(s.none) + '</p>' :
          '<p class="' + X('mt-2 flex flex-wrap items-baseline gap-x-2') + '"><span class="' + X('bk4-big text-h1 font-semibold text-accent tabular-nums') + '" data-big>' + money(prevBig == null ? C : prevBig) + '</span><span class="' + X('text-body text-ink-3') + '">' + esc(s.month) + '</span></p>' +
          '<p class="' + X('mt-1 text-lead font-semibold text-ink tabular-nums') + '">≈ <span data-yr>' + money(prevYr == null ? 12 * C : prevYr) + '</span> <span class="' + X('text-body font-normal text-ink-3') + '">' + esc(s.year) + '</span></p>' +
          '<p class="' + X('bk4-formula mt-4 inline-flex flex-wrap items-center gap-x-2 rounded-lg px-3 py-1.5 text-caption text-ink-3 tabular-nums') + '"><span>' + num(st.lots) + ' ' + esc(lot) + '</span><span aria-hidden="true">×</span><span>' + money(rate) + esc(s.perLot) + '</span><span class="' + X('text-ink-4') + '">· ' + esc(f ? f.label : '') + '</span></p>') +
        '</div>' +
        (s.cmp && I.length > 1 ? '<div><p class="' + X('text-caption font-medium text-ink-4') + '">' + esc(s.cmp) + '</p><ul class="' + X('mt-2 space-y-1') + '">' + I.map(function (t) { return '<li><button type="button" aria-pressed="' + (t.key === st.tier) + '" class="bk4-cmpbar" data-tier="' + t.key + '"><span class="' + X('flex items-center justify-between gap-3') + '"><span class="' + X('flex min-w-0 items-center gap-2') + '">' + tierIcon(t) + '<span class="' + X('truncate') + '">' + esc(t.label) + '</span></span><span class="' + X('shrink-0 font-semibold tabular-nums') + '">' + money(st.lots * t.rate) + '</span></span><span aria-hidden="true" class="bk4-track"><span class="bk4-fill" style="transform:scaleX(' + (T > 0 ? t.rate / T : 0) + ')"></span></span></button></li>'; }).join('') + '</ul></div>' : '') +
        (cta ? '<a href="' + esc(cta.href) + '"' + (cta.target ? ' target="' + cta.target + '"' : '') + (cta.rel ? ' rel="' + cta.rel + '"' : '') + ' class="' + X('bk2-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cta px-5 text-small font-semibold text-cta-ink') + '">' + esc(cta.label) + IC.ctaArrow + '</a>' : '') +
        '</div><div class="' + X('bk4-calc-foot border-t border-hairline px-5 py-4 sm:px-7 md:col-span-2') + '"><p class="' + X('text-caption leading-relaxed text-ink-4') + '">' + esc(s.note) + ' ' + esc(s.risk) + '</p></div>';
      var focus = doc.activeElement && box.contains(doc.activeElement) ? (doc.activeElement.matches('[data-range]') ? '[data-range]' : doc.activeElement.matches('[data-num]') ? '[data-num]' : doc.activeElement.id ? '#' + doc.activeElement.id : null) : null;
      box.innerHTML = h;
      if (focus) { var fe = box.querySelector(focus); if (fe) { fe.focus(); if (fe.matches('[data-num]')) { try { var L = fe.value.length; fe.setSelectionRange(L, L); } catch (e) {} } } }
      if (tierPick) tierPick.bind(box);
      symPick.bind(box);
      $$('[data-tier]', box).forEach(function (b) { b.addEventListener('click', function () { st.tier = b.dataset.tier; render(); }); });
      $$('[data-lots]', box).forEach(function (b) { b.addEventListener('click', function () { st.lots = +b.dataset.lots; render(); }); });
      var rng = $('[data-range]', box), nm = $('[data-num]', box);
      var rngWas = rng.value; // React value tracking: an input event that leaves the value unchanged does not fire onChange
      rng.addEventListener('input', function () { if (rng.value === rngWas) return; rngWas = rng.value; st.lots = Number(rng.value); render(); });
      nm.addEventListener('input', function () { st.lots = clamp(Number(nm.value), 0, 1e5); render(); });
      bigEl = $('[data-big]', box); yrEl = $('[data-yr]', box);
      if (bigEl) { tween(bigEl, prevBig == null ? C : prevBig, C, money); prevBig = C; }
      if (yrEl) { tween(yrEl, prevYr == null ? 12 * C : prevYr, 12 * C, money); prevYr = 12 * C; }
    }
    render();
  }
  function cryptoCalc(box, P) {
    var n = P.s, uid = 'rc' + hash(location.pathname), st = { vol: 1e6, rate: 0.05 };
    var vals = { fees: null, reb: null };
    function render() {
      var m = st.vol * st.rate / 100, x = m * P.total / 100;
      var h = '<div class="' + X('space-y-6 p-5 sm:p-7') + '"><div><label for="' + uid + '-vol" class="' + X('text-small font-medium text-ink-3') + '">' + esc(n.volume) + '</label><input id="' + uid + '-vol" type="number" inputmode="decimal" min="0" step="1000" value="' + st.vol + '" class="' + X('bk4-num mt-2.5 w-full') + '" data-vol>' +
        '<div class="' + X('mt-3 flex flex-wrap items-center gap-2') + '"><span class="' + X('text-caption text-ink-4') + '">' + esc(n.quick) + '</span>' + [1e5, 1e6, 1e7].map(function (v) { return '<button type="button" aria-pressed="' + (st.vol === v) + '" class="bk4-chip-btn" data-v="' + v + '">' + kfmt(v) + '</button>'; }).join('') + '</div></div>' +
        '<div><label for="' + uid + '-rate" class="' + X('text-small font-medium text-ink-3') + '">' + esc(n.rate) + '</label><div class="' + X('relative mt-2.5') + '"><input id="' + uid + '-rate" type="number" inputmode="decimal" min="0" max="1" step="0.005" value="' + st.rate + '" class="' + X('bk4-num w-full pr-10') + '" data-rate><span aria-hidden="true" class="' + X('pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-small text-ink-4') + '">%</span></div>' +
        '<div class="' + X('mt-3 flex flex-wrap items-center gap-2') + '"><span class="' + X('text-caption text-ink-4') + '">' + esc(n.quick) + '</span>' + [0.02, 0.05, 0.1].map(function (v) { return '<button type="button" aria-pressed="' + (st.rate === v) + '" class="bk4-chip-btn" data-r="' + v + '">' + v.toFixed(2) + '%</button>'; }).join('') + '</div>' +
        '<p class="' + X('mt-2.5 text-caption text-ink-4') + '">' + esc(n.rateHint) + '</p></div></div>' +
        '<div class="' + X('bk4-calc-out flex flex-col justify-between gap-6 border-t border-hairline p-5 sm:p-7 md:border-t-0 md:border-l') + '" aria-live="polite"><div>' +
        '<p class="' + X('flex items-baseline justify-between gap-3 text-small text-ink-3') + '"><span>' + esc(n.fees) + '</span><span class="' + X('font-semibold text-ink tabular-nums') + '"><span data-fees>' + money(vals.fees == null ? m : vals.fees) + '</span> ' + esc(n.month) + '</span></p>' +
        '<p class="' + X('mt-5 text-small font-medium text-ink-3') + '">' + esc(n.result) + '</p>' +
        '<p class="' + X('mt-2 flex flex-wrap items-baseline gap-x-2') + '"><span class="' + X('bk4-big text-h1 font-semibold text-accent tabular-nums') + '" data-reb>' + money(vals.reb == null ? x : vals.reb) + '</span><span class="' + X('text-body text-ink-3') + '">' + esc(n.month) + '</span></p>' +
        '<ul class="' + X('mt-4 divide-y divide-hairline border-y border-hairline') + '">' + P.split.map(function (e) { return '<li class="' + X('flex items-center justify-between gap-3 py-2.5 text-small tabular-nums') + '"><span class="' + X('flex min-w-0 items-center gap-2.5 text-ink-3') + '"><span aria-hidden="true" class="' + X('size-2.5 shrink-0 rounded-[3px] ' + (e.backcom ? 'bg-accent' : 'bg-ink-4')) + '"></span><span class="' + X('truncate') + '">' + e.percent + '% ' + esc(e.label) + '</span></span><span class="' + X('font-semibold text-ink') + '">' + money(m * e.percent / 100) + '</span></li>'; }).join('') +
        '<li class="' + X('flex items-center justify-between gap-3 py-2.5 text-small tabular-nums') + '"><span class="' + X('text-ink-3') + '">' + esc(n.year) + '</span><span class="' + X('font-semibold text-ink') + '">' + (P.upTo ? '≤ ' : '') + money(12 * x) + '</span></li></ul></div></div>' +
        '<div class="' + X('bk4-calc-foot border-t border-hairline px-5 py-4 sm:px-7 md:col-span-2') + '"><p class="' + X('text-caption leading-relaxed text-ink-4') + '">' + esc(n.risk) + '</p></div>';
      var foc = doc.activeElement && box.contains(doc.activeElement) ? (doc.activeElement.matches('[data-vol]') ? '[data-vol]' : doc.activeElement.matches('[data-rate]') ? '[data-rate]' : null) : null;
      box.innerHTML = h;
      if (foc) $(foc, box).focus();
      $$('[data-v]', box).forEach(function (b) { b.addEventListener('click', function () { st.vol = +b.dataset.v; render(); }); });
      $$('[data-r]', box).forEach(function (b) { b.addEventListener('click', function () { st.rate = +b.dataset.r; render(); }); });
      $('[data-vol]', box).addEventListener('input', function (e) { st.vol = clamp(Number(e.target.value), 0, 1e12); render(); });
      $('[data-rate]', box).addEventListener('input', function (e) { st.rate = clamp(Number(e.target.value), 0, 1); render(); });
      tween($('[data-fees]', box), vals.fees == null ? m : vals.fees, m, money); vals.fees = m;
      tween($('[data-reb]', box), vals.reb == null ? x : vals.reb, x, money); vals.reb = x;
    }
    render();
  }

  /* =====================================================================================
     BlogRating (peek-rating stars + /api/post-rating)
     ===================================================================================== */
  function ratings() {
    var props = (islands.BlogRating || [])[0];
    var group = $('.peek-rating');
    if (!props || !group) return;
    var L = {
      labels: [BC.t('brokers.rate.l1', 'Tệ', 'Poor'), BC.t('brokers.rate.l2', 'Chưa tốt', 'Fair'), BC.t('brokers.rate.l3', 'Ổn', 'Good'), BC.t('brokers.rate.l4', 'Hay', 'Great'), BC.t('brokers.rate.l5', 'Rất hay', 'Excellent')],
      votes: BC.t('brokers.rate.votes', 'lượt bình chọn của độc giả', 'reader votes'), none: BC.t('brokers.rate.none', 'Chưa có bình chọn của độc giả', 'No reader votes yet')
    };
    if (props.tx && props.tx.labels) L = Object.assign({}, L, props.tx);
    var key = 'bc_rate_' + props.id, mine = 0, live = props.initial || null;
    try { mine = Number(localStorage.getItem(key)) || 0; } catch (e) {}
    var stars = $$('.peek-rating__star', group), glyphs = $$('.peek-rating__glyph', group), lifts = $$('.peek-rating__lift', group), tip = $('.peek-rating__tip', group);
    var out = group.parentElement && group.parentElement.parentElement ? group.parentElement.parentElement.querySelector('[aria-live]') : null;
    function paint(hover) {
      var v = hover || mine;
      glyphs.forEach(function (g, i) { g.setAttribute('data-lit', i < v ? 'true' : 'false'); });
      lifts.forEach(function (l, i) { l.style.transform = hover && i === hover - 1 ? 'translateY(-6px) scale(1.18)' : ''; });
      stars.forEach(function (s, i) { s.setAttribute('aria-checked', String(mine === i + 1)); s.tabIndex = (mine === 0 ? i === 0 : mine === i + 1) ? 0 : -1; });
      if (tip) {
        if (hover) { var s = stars[hover - 1], row = s.parentElement.getBoundingClientRect(), r = s.getBoundingClientRect(); tip.textContent = L.labels[hover - 1]; tip.style.transform = 'translateX(' + (r.left - row.left + r.width / 2 - tip.offsetWidth / 2) + 'px)'; tip.setAttribute('data-show', 'true'); }
        else tip.setAttribute('data-show', 'false');
      }
    }
    function summary() {
      if (!out) return;
      var c = (props.count || 0) + (live ? live.count : 0), sum = (props.score || 0) * (props.count || 0) + (live ? live.sum : 0);
      out.innerHTML = c > 0 ? '<b class="' + X('font-semibold text-ink-2') + '">' + (sum / c).toFixed(1) + '</b>/5 · ' + c + ' ' + L.votes : esc(L.none);
    }
    function set(v) {
      mine = v; paint(0);
      try { v ? localStorage.setItem(key, String(v)) : localStorage.removeItem(key); } catch (e) {}
      var voter = null;
      try { voter = localStorage.getItem('bc_voter'); if (!voter || !/^[A-Za-z0-9_-]{16,64}$/.test(voter)) { var a = new Uint8Array(16); crypto.getRandomValues(a); voter = Array.prototype.map.call(a, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); localStorage.setItem('bc_voter', voter); } } catch (e) {}
      if (voter && v) fetch('/api/post-rating', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: props.id, stars: v, voter: voter }) }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.data && isFinite(j.data.count)) { live = j.data; summary(); } }).catch(function () {});
    }
    stars.forEach(function (s, i) {
      s.addEventListener('pointerenter', function () { paint(i + 1); });
      s.addEventListener('click', function () { set(mine === i + 1 ? 0 : i + 1); });
    });
    group.addEventListener('pointerleave', function () { paint(0); });
    group.addEventListener('keydown', function (e) {
      var t = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') t = Math.min(5, Math.max(1, mine + 1));
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') t = Math.max(1, mine - 1);
      else if (e.key === 'Home') t = 1; else if (e.key === 'End') t = 5;
      else if (e.key === 'Backspace' || e.key === 'Delete') t = 0;
      else if (e.key === ' ' || e.key === 'Enter') { var i = stars.indexOf(e.target); if (i < 0) return; t = mine === i + 1 ? 0 : i + 1; }
      if (t === null) return;
      e.preventDefault(); set(t); (stars[Math.max(t, 1) - 1] || stars[0]).focus();
    });
    paint(0);
    // live counts: same-origin relative GET exactly as the source (backcom.io's /api sends no CORS headers, so only a same-origin
    // backend can answer; contract in src/api/brokers.md). No backend -> non-2xx / network error -> the snapshot stays (read-only).
    fetch('/api/post-rating?path=' + encodeURIComponent(props.id), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.data && isFinite(j.data.count)) { live = j.data; summary(); } }).catch(function () {});
  }

  /* =====================================================================================
     CountUp: <span><span class="sr-only">$7.96</span><span aria-hidden>$7.96</span></span>
     ===================================================================================== */
  function countUps() {
    if (reduced || !('IntersectionObserver' in window)) return;
    var sr = X('sr-only');
    var vals = (islands.CountUp || []).map(function (c) { return c.value; });
    $$('span > span.' + sr.split(' ').pop() + ' + span[aria-hidden="true"]').forEach(function (el) {
      var txt = el.textContent.trim();
      if (vals.length && vals.indexOf(txt) < 0 && vals.indexOf('$' + txt) < 0) return;
      var m = /^([^\d]*)([\d.,]+)(.*)$/.exec(txt); if (!m) return;
      var pre = m[1], raw = m[2], post = m[3], sep = LANG === 'vi' ? ['.', ','] : [',', '.'];
      // "$7.96" on a VI page is a USD decimal, not "796" with a VI thousands dot: a separator followed by 1–2 digits is a
      // decimal point, whatever the page language (the hero rate showed "$796" before this)
      var dm = /^\d+([.,])\d{1,2}$/.exec(raw); if (dm) sep = [dm[1] === '.' ? ',' : '.', dm[1]];
      var v = Number(raw.split(sep[0]).join('').replace(sep[1], '.')), dec = (raw.split(sep[1])[1] || '').length, grouped = raw.indexOf(sep[0]) >= 0;
      if (!isFinite(v)) return;
      var first = true;
      var io = new IntersectionObserver(function (en) {
        var was = first; first = false;
        if (was && performance.now() > 1200 && en.some(function (e) { return e.isIntersecting && e.intersectionRatio > 0; })) { io.disconnect(); return; }
        if (en.some(function (e) { return e.isIntersecting && e.intersectionRatio >= 0.4; })) {
          io.disconnect();
          var t0 = performance.now();
          var step = function (t) {
            var l = Math.min(1, (t - t0) / 1400), s = v * (1 - Math.pow(1 - l, 3));
            el.textContent = pre + (grouped ? s.toLocaleString(LANG === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s.toFixed(dec).replace('.', sep[1])) + post;
            if (l < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      }, { threshold: [0, 0.4] });
      io.observe(el);
    });
  }

  /* =====================================================================================
     Hub (HubProvider state shared by FxTable/CxTable, FxCalc and PickCompare)
     ===================================================================================== */
  var hub = { normal: false, sel: [], open: false, subs: [] };
  function hubSet(p) { Object.assign(hub, p); if (hub.sel.length === 0) hub.open = false; hub.subs.forEach(function (f) { f(); }); }
  function hubToggle(slug) { var s = hub.sel.indexOf(slug) >= 0 ? hub.sel.filter(function (x) { return x !== slug; }) : hub.sel.length >= 3 ? hub.sel : hub.sel.concat(slug); hubSet({ sel: s }); }
  function scrollToId(id) { requestAnimationFrame(function () { var e = doc.getElementById(id); if (e) e.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }); }
  var REL = ' target="_blank" rel="nofollow noopener sponsored"';
  function logo(src, name) { return '<span class="' + X('grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-hairline bg-surface-2 text-micro font-semibold text-ink-3') + '">' + (src ? '<img src="' + esc(src) + '" alt="" aria-hidden="true" width="40" height="40" loading="lazy" class="' + X('size-full object-cover') + '">' : esc(name.slice(0, 2).toUpperCase())) + '</span>'; }
  function checkBtn(on, disabled, label, slug) { return '<button type="button" class="bkh-check" aria-pressed="' + on + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (disabled ? ' disabled' : '') + ' data-sel="' + esc(slug) + '">' + IC.tick + '</button>'; }
  function codeBtn(code, prefix, label, done) { var t = fmt(label, { code: code }); return '<button type="button" class="bkh-code" aria-label="' + esc(t) + '" title="' + esc(t) + '" data-code="' + esc(code) + '" data-done-label="' + esc(done) + '">' + (prefix ? '<span class="' + X('text-ink-4 xl:hidden') + '">' + esc(prefix) + '</span>' : '') + '<span class="' + X('truncate font-mono text-ink-2') + '">' + esc(code) + '</span>' + IC.copy + '<span class="' + X('sr-only') + '" aria-live="polite"></span></button>'; }
  // factual pill next to the name (broker type / operating since); the source's self-scored star badge is not rendered
  function factBadge(text, title) { return text ? '<span class="bkh-fact ' + X('shrink-0') + '" title="' + esc(title) + '">' + esc(text) + '</span>' : ''; }
  function chips(label, keys, names, on, attr) { return '<div role="group" aria-label="' + esc(label) + '" class="' + X('bkh-chips flex min-w-0 items-center gap-1.5 overflow-x-auto') + '"><span class="' + X('shrink-0 pr-0.5 text-caption text-ink-4') + '">' + esc(label) + '</span>' + keys.map(function (k) { return '<button type="button" aria-pressed="' + on(k) + '" class="' + X('bk4-chip-btn shrink-0 whitespace-nowrap') + '" ' + attr + '="' + k + '">' + esc(names[k]) + '</button>'; }).join('') + '</div>'; }
  function searchBox(label, ph, val) { return '<label class="' + X('relative block w-full sm:w-52') + '"><span class="' + X('sr-only') + '">' + esc(label) + '</span><span class="' + X('pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-4') + '">' + IC.search + '</span><input type="search" class="bkh-q" placeholder="' + esc(ph) + '" value="' + esc(val) + '" autocomplete="off" data-q></label>'; }
  function emptyBox(text, reset) { return '<div class="' + X('bkh-empty rounded-2xl border border-dashed border-edge bg-surface-1 p-8 text-center') + '"><p class="' + X('text-small text-ink-3') + '">' + esc(text) + '</p><button type="button" class="' + X('mt-3 rounded-xl border border-edge px-4 py-2 text-small font-semibold text-ink hover:border-accent-edge') + '" data-reset>' + esc(reset) + '</button></div>'; }
  function cmpCard(title, href, rows) { return '<div class="' + X('flex flex-col gap-2 rounded-2xl border border-hairline bg-surface-1 p-5 text-small') + '"><a href="' + esc(href) + '" class="' + X('text-title font-semibold text-ink hover:text-accent') + '">' + esc(title) + '</a><dl class="' + X('mt-1 space-y-2') + '">' + rows.map(function (r) { return '<div class="' + X('flex items-baseline justify-between gap-3 border-t border-hairline pt-2 first:border-t-0 first:pt-0') + '"><dt class="' + X('text-ink-4') + '">' + esc(r[0]) + '</dt><dd class="' + X('text-right font-medium text-ink-2 tabular-nums') + '">' + r[1] + '</dd></div>'; }).join('') + '</dl></div>'; }
  function cmpBar(names, t) { if (hub.sel.length === 0) return ''; return '<div class="' + X('bkh-cmpbar flex items-center gap-3 px-4 py-3') + '" role="region" aria-label="' + esc(t.picked) + '"><p class="' + X('min-w-0 flex-1 truncate text-small text-ink-3') + '">' + esc(t.picked) + ': <b class="' + X('font-semibold text-ink') + '">' + esc(names) + '</b></p><button type="button" class="' + X('bk2-cta shrink-0 rounded-xl bg-cta px-4 py-2.5 text-small font-semibold text-cta-ink') + '" data-cmp-open>' + esc(hub.open ? t.hide : fmt(t.compare, { n: hub.sel.length })) + '</button><button type="button" class="' + X('shrink-0 rounded-xl border border-edge px-3 py-2.5 text-small text-ink-3 hover:text-ink') + '" data-cmp-clear>' + esc(t.clear) + '</button></div>'; }
  // upgrade pass (docs/brand/UPGRADE-GUIDE.md "Tables"): factual best value of a column among the listed rows (all ties
  // are marked; null when fewer than two rows have a value or all values are equal). dir 1 = highest, -1 = lowest.
  // Used on the ink-coloured columns (highest max rebate, lowest deposit, most traders); the gold rebate column is
  // already the gold key figure of every row, so it is not marked again.
  function bestOf(list, f, dir) {
    var v = list.map(f).filter(function (x) { return typeof x === 'number' && isFinite(x); });
    if (v.length < 2) return null;
    var b = dir < 0 ? Math.min.apply(null, v) : Math.max.apply(null, v);
    return v.every(function (x) { return x === b; }) ? null : b;
  }
  function bestCls(v, b) { return b !== null && v === b ? ' bk-best' : ''; }
  // the sticky hub table header sits under the sticky filter bar: expose the bar height as --bkh-bar-h
  function barHeight(wrap) {
    var set = function () { var bb = $('.bkh-bar', wrap); if (bb) wrap.style.setProperty('--bkh-bar-h', bb.offsetHeight + 'px'); };
    set();
    if (!wrap.hasAttribute('data-bar-h')) { wrap.setAttribute('data-bar-h', ''); window.addEventListener('resize', set, { passive: true }); }
  }
  function bindCommon(wrap, rerender) {
    barHeight(wrap);
    $$('[data-sel]', wrap).forEach(function (b) { b.addEventListener('click', function () { hubToggle(b.dataset.sel); }); });
    $$('.bkh-code', wrap).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.hasAttribute('data-done')) return;
        copyText(b.dataset.code).then(function (ok) {
          if (!ok) return;
          var old = b.innerHTML; b.setAttribute('data-done', ''); b.innerHTML = IC.copyOk + esc(b.dataset.doneLabel) + '<span class="' + X('sr-only') + '" aria-live="polite">' + esc(b.dataset.doneLabel) + '</span>';
          setTimeout(function () { b.removeAttribute('data-done'); b.innerHTML = old; }, COPIED_MS);
        });
      });
    });
    var o = $('[data-cmp-open]', wrap); if (o) o.addEventListener('click', function () { var was = hub.open; hubSet({ open: !was }); if (!was) scrollToId('hub-cmp'); });
    var c = $('[data-cmp-clear]', wrap); if (c) c.addEventListener('click', function () { hubSet({ sel: [], open: false }); });
  }
  // wrap an island's SSR siblings so the vanilla renderer can own them (display:contents keeps layout identical)
  function claim(first, count) {
    var w = doc.createElement('div'); w.style.display = 'contents';
    first.parentNode.insertBefore(w, first);
    var n = first;
    for (var i = 0; i < count && n; i++) { var nx = n.nextElementSibling; w.appendChild(n); n = nx; }
    return w;
  }

  function fxHub() {
    var P = (islands.FxTable || [])[0]; if (!P) return;
    var bar = $('.bkh-bar'); if (!bar) return;
    var t = P.t, rows = P.rows, A = P.base || '/' + P.locale + '/broker', B = P.locale === 'vi' ? 'da-co-tai-khoan' : 'existing-account';
    // SSR: .bkh-bar, .bkh-table, notes [, #hub-cmp, cmpbar]
    var wrap = claim(bar, 3);
    var st = { sort: 'partner', filters: [], q: '' };
    var STRONG = ['FCA', 'ASIC'], SORTS = ['partner', 'max', 'gold', 'dep', 'az'], FILTERS = ['daily', 'dep', 'top'];
    var byName = function (a, b) { return a.name.localeCompare(b.name, 'en'); };
    var G = function (e) { return hub.normal ? e.goldN : e.gold; }, M = function (e) { return hub.normal ? e.maxN : e.max; };
    var gAmt = function (e) { var g = G(e); return g && g !== 'unknown' ? g.amount : -1; };
    var mAmt = function (e) { var m = M(e); return m && m !== 'unknown' ? m.amount : -1; };
    var exactAmt = function (F) { return function (e) { var g = F(e); return g && g !== 'unknown' && !g.est ? g.amount : null; }; };
    var best = { max: null, dep: null };
    // no score: ties fall back to the highest rebate on any symbol, then the gold rebate, then the name
    var maxFirst = function (a, b) { return mAmt(b) - mAmt(a) || gAmt(b) - gAmt(a) || byName(a, b); };
    var CMP = { partner: function (a, b) { return Number(b.partner) - Number(a.partner) || maxFirst(a, b); }, max: maxFirst, gold: function (a, b) { return gAmt(b) - gAmt(a) || mAmt(b) - mAmt(a) || byName(a, b); }, dep: function (a, b) { return (a.dep == null ? Infinity : a.dep) - (b.dep == null ? Infinity : b.dep) || mAmt(b) - mAmt(a) || byName(a, b); }, az: byName };
    function row(e) {
      var on = hub.sel.indexOf(e.slug) >= 0, n = G(e), i = M(e), r = hub.normal ? e.goN : e.go, o = A + '/' + e.slug, full = !on && hub.sel.length >= 3;
      return '<li class="bkh-row bkh-fx' + (on ? ' is-sel' : '') + '"><div data-a="sel">' + checkBtn(on, full, full ? t.full : fmt(t.sel, { name: e.name }), e.slug) + '</div>' +
        '<div data-a="name" class="' + X('flex items-center gap-3') + '">' + logo(e.logo, e.name) + '<div class="' + X('min-w-0') + '"><div class="' + X('flex min-w-0 items-center gap-2') + '"><a href="' + o + '" class="' + X('truncate text-body font-semibold text-ink hover:text-accent') + '">' + esc(e.name) + '</a>' + factBadge(e.type, (t.typeLabel || t.cols.type) + ': ' + e.type) + '</div>' + (r && r.code ? '<div class="' + X('mt-1 flex') + '">' + codeBtn(r.code, t.code, t.copy, t.copied) + '</div>' : '') + '</div></div>' +
        '<div data-a="gold"><span class="bkh-lbl">' + esc(t.cols.gold) + '</span>' + (n === 'unknown' ? '<p class="' + X('text-title font-semibold text-ink-3') + '">' + esc(t.unknown) + '</p><p class="' + X('truncate text-caption text-ink-4') + '" title="' + esc(t.unknownTier) + '">' + esc(t.unknownTier) + '</p>' : n ? '<p class="' + X('flex items-baseline gap-1 tabular-nums') + '"><span class="' + X('text-h4 leading-tight font-semibold text-accent') + '">' + (n.est ? '≈' : '') + dollars(n.amount) + '</span><span class="' + X('text-small text-ink-3') + '">' + esc(t.perLot) + '</span></p><p class="' + X('line-clamp-2 text-caption leading-snug text-ink-3') + '" title="' + esc(n.tier) + '">' + esc(n.tier) + '</p>' : '<p class="' + X('text-body text-ink-4') + '">' + esc(t.none) + '</p>') + '</div>' +
        '<div data-a="max"><span class="bkh-lbl">' + esc(t.cols.max) + '</span>' + (i && i !== 'unknown' ? '<p class="' + X('text-small font-semibold text-ink-2 tabular-nums') + (i.est ? '' : bestCls(i.amount, best.max)) + '">' + (i.est ? '≈' : '') + dollars(i.amount) + '</p><p class="' + X('line-clamp-2 text-caption leading-snug text-ink-4') + '" title="' + esc(i.label) + '">' + esc(i.label) + '</p>' : '<p class="' + X('text-small text-ink-4') + '">' + esc(i === 'unknown' ? t.unknown : t.none) + '</p>') + '</div>' +
        '<div data-a="ib"><span class="bkh-lbl">' + esc(t.cols.ib) + '</span><p class="' + X('text-small font-semibold text-ink tabular-nums') + '">' + esc(e.ib == null ? t.none : e.ib) + '</p></div>' +
        '<div data-a="pay"><span class="bkh-lbl">' + esc(t.cols.pay) + '</span><p class="' + X('text-small text-ink-2') + '">' + esc(e.pay == null ? t.none : e.pay) + '</p>' + (e.payT ? '<p class="' + X('line-clamp-2 text-caption leading-snug text-ink-4') + '">' + esc(e.payT) + '</p>' : '') + '</div>' +
        '<div data-a="lic"><span class="bkh-lbl">' + esc(t.cols.lic) + '</span><p class="' + X('line-clamp-2 text-caption leading-snug ' + (e.lic.length ? 'text-ink-3' : 'text-ink-4')) + '"' + (e.lic.length ? ' title="' + esc(e.lic.join(' · ')) + '"' : '') + '>' + (e.lic.length ? e.lic.map(function (l, k) { return (k > 0 ? ' · ' : '') + '<span' + (STRONG.indexOf(l) >= 0 ? ' class="' + X('font-semibold text-ink') + '"' : '') + '>' + esc(l) + '</span>'; }).join('') : esc(t.noLic)) + '</p></div>' +
        '<div data-a="dep"><span class="bkh-lbl">' + esc(t.cols.dep) + '</span><p class="' + X('text-small text-ink-2 tabular-nums') + (e.dep == null ? '' : bestCls(e.dep, best.dep)) + '">' + (e.dep == null ? esc(t.none) : '$' + e.dep.toLocaleString('en-US')) + '</p></div>' +
        '<div data-a="act" class="' + X('flex flex-col gap-2') + '">' + (r ? '<a href="' + esc(r.ext ? r.url : o + r.url) + '"' + (r.ext ? REL : '') + ' class="' + X('bk2-cta flex min-h-10 items-center justify-center rounded-xl bg-cta px-3 text-small font-semibold text-cta-ink') + '">' + esc(t.cta) + '</a>' : '') +
        '<span class="' + X('flex items-center justify-between gap-2 text-caption whitespace-nowrap') + '"><a href="' + o + '" class="' + X('font-semibold text-accent hover:underline') + '">' + esc(t.detail) + '</a><a href="' + o + '#' + B + '" class="' + X('text-ink-3 hover:text-ink') + '">' + esc(t.existing) + '</a></span></div></li>';
    }
    function render() {
      var q = st.q.trim().toLowerCase();
      var list = rows.filter(function (e) { return (!q || e.name.toLowerCase().indexOf(q) >= 0 || e.slug.indexOf(q) >= 0) && (st.filters.indexOf('daily') < 0 || e.daily) && (st.filters.indexOf('dep') < 0 || (e.dep != null && e.dep <= 10)) && (st.filters.indexOf('top') < 0 || e.top); }).sort(CMP[st.sort]);
      best = { max: bestOf(list, exactAmt(M), 1), dep: bestOf(list, function (e) { return e.dep; }, -1) };
      var groups = st.sort === 'partner' && list.some(function (e) { return e.partner; }) ? [{ key: 'pin', label: t.sorts.partner, rows: list.filter(function (e) { return e.partner; }) }, { key: 'rest', label: t.others, rows: list.filter(function (e) { return !e.partner; }) }].filter(function (g) { return g.rows.length; }) : [{ key: 'all', label: null, rows: list }];
      var picked = rows.filter(function (e) { return hub.sel.indexOf(e.slug) >= 0; });
      var focusQ = doc.activeElement && doc.activeElement.matches && doc.activeElement.matches('[data-q]') && wrap.contains(doc.activeElement);
      var h = '<div class="' + X('bkh-bar rounded-2xl border border-hairline p-3') + '"><div class="' + X('flex flex-wrap items-center gap-x-4 gap-y-3') + '">' + searchBox(t.q, t.qPh, st.q) + chips(t.sortBy, SORTS, t.sorts, function (k) { return st.sort === k; }, 'data-sort') + chips(t.filterBy, FILTERS, t.filters, function (k) { return st.filters.indexOf(k) >= 0; }, 'data-filter') +
        '<button type="button" aria-pressed="' + hub.normal + '" class="' + X('bkh-toggle inline-flex min-h-10 items-center gap-2.5 text-small font-semibold text-ink xl:ml-auto') + '" data-normal><span class="bkh-switch" aria-hidden="true"></span>' + esc(t.normal) + '</button>' +
        '<span class="' + X('text-caption text-ink-4 tabular-nums') + '" aria-live="polite">' + esc(fmt(t.count, { n: list.length, total: rows.length })) + '</span></div></div>' +
        '<div class="' + X('bkh-table mt-3') + '"><div class="bkh-head bkh-fx" aria-hidden="true"><span data-a="sel">' + esc(t.cols.sel) + '</span><span data-a="name">' + esc(t.cols.nameCode) + '</span><span data-a="gold">' + esc(t.cols.gold) + '</span><span data-a="max">' + esc(t.cols.max) + '</span><span data-a="ib">' + esc(t.cols.ib) + '</span><span data-a="pay">' + esc(t.cols.pay) + '</span><span data-a="lic">' + esc(t.cols.lic) + '</span><span data-a="dep">' + esc(t.cols.dep) + '</span><span data-a="act"></span></div>' +
        (list.length === 0 ? emptyBox(t.empty, t.reset) : groups.map(function (g) { return (g.label ? '<p class="bkh-group' + (g.key === 'pin' ? ' is-pin' : '') + '">' + esc(g.label) + '</p>' : '') + '<ul class="bkh-list" aria-label="' + esc(g.label ? t.label + ' · ' + g.label : t.label) + '">' + g.rows.map(row).join('') + '</ul>'; }).join('')) + '</div>' +
        '<div class="' + X('mt-3 space-y-1 text-caption leading-relaxed text-ink-4') + '"><p>' + esc(st.sort === 'partner' ? t.partnerLine : fmt(t.sortLine, { sort: t.sorts[st.sort] })) + ' · ' + esc(hub.normal ? t.onlyNormal : t.withMarkup) + '</p><p>' + esc(t.foot) + '</p></div>' +
        (hub.open && picked.length ? '<div id="hub-cmp" class="' + X('bkh-hub-sec mt-5') + '"><p class="' + X('text-micro font-semibold tracking-wider text-ink-3 uppercase') + '">' + esc(t.cmpTitle) + '</p><div class="' + X('mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3') + '">' + picked.map(function (e) {
          var s = G(e), a = M(e);
          return cmpCard(e.name, A + '/' + e.slug, [[t.cols.gold, s === 'unknown' ? esc(t.unknown) : s ? '<span class="' + X('text-accent') + '">' + (s.est ? '≈' : '') + dollars(s.amount) + esc(t.perLot) + '</span><span class="' + X('block text-caption font-normal text-ink-4') + '">' + esc(s.tier) + '</span>' : esc(t.none)], [t.cols.max, a === 'unknown' ? esc(t.unknown) : a ? esc(dollars(a.amount) + ' · ' + a.label) : esc(t.none)], [t.cols.ib, esc(e.ib == null ? t.none : e.ib)], [t.cols.pay, esc([e.pay, e.payT].filter(Boolean).join(' · ') || t.none)], [t.cols.lic, esc(e.lic.length ? e.lic.join(' · ') : t.noLic)], [t.cols.dep, e.dep == null ? esc(t.none) : '$' + e.dep.toLocaleString('en-US')], [t.cols.type, esc(e.type || t.none)]]);
        }).join('') + '</div></div>' : '') + cmpBar(picked.map(function (e) { return e.name; }).join(', '), t);
      wrap.innerHTML = h;
      var qi = $('[data-q]', wrap);
      if (focusQ) { qi.focus(); var L = qi.value.length; try { qi.setSelectionRange(L, L); } catch (e) {} }
      qi.addEventListener('input', function () { st.q = qi.value; render(); });
      $$('[data-sort]', wrap).forEach(function (b) { b.addEventListener('click', function () { st.sort = b.dataset.sort; render(); }); });
      $$('[data-filter]', wrap).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.filter; st.filters = st.filters.indexOf(k) >= 0 ? st.filters.filter(function (x) { return x !== k; }) : st.filters.concat(k); render(); }); });
      $('[data-normal]', wrap).addEventListener('click', function () { hubSet({ normal: !hub.normal }); });
      var rs = $('[data-reset]', wrap); if (rs) rs.addEventListener('click', function () { st.filters = []; st.q = ''; render(); });
      bindCommon(wrap, render);
    }
    hub.subs.push(render);
    render();
  }

  function fxCalc() {
    var T = (islands.FxCalc || [])[0], P = (islands.FxTable || [])[0];
    if (!T || !P) return;
    var t = T.t, rows = P.rows;
    // SSR root: rounded-3xl card holding the "lots" chip group + ol
    var ol = $$('ol[aria-live="polite"]').find(function (o) { return o.querySelector('.bkh-track'); });
    if (!ol) return;
    var box = ol.parentElement, lots = 10;
    function render() {
      var r = rows.map(function (e) { var g = hub.normal ? e.goldN : e.gold; return { r: e, g: g, v: g && g !== 'unknown' ? g.amount * lots : null }; }).sort(function (a, b) { return (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || a.r.name.localeCompare(b.r.name, 'en'); });
      var c = r[0] && r[0].v || 1;
      box.innerHTML = '<div class="' + X('flex flex-wrap items-center gap-x-4 gap-y-3') + '"><div role="group" aria-label="' + esc(t.lots) + '" class="' + X('flex flex-wrap items-center gap-2') + '"><span class="' + X('pr-1 text-small text-ink-3') + '">' + esc(t.lots) + '</span>' + [10, 50, 200].map(function (v) { return '<button type="button" aria-pressed="' + (lots === v) + '" class="bk4-chip-btn" data-l="' + v + '">' + v + ' ' + esc(t.lot) + '</button>'; }).join('') + '</div><span class="' + X('text-caption text-ink-4 sm:ml-auto') + '">' + esc(hub.normal ? t.modeOn : t.modeOff) + '</span></div>' +
        '<ol class="' + X('mt-6 space-y-3.5') + '" aria-live="polite">' + r.map(function (o, n) {
          var e = o.r, s = o.g, l = o.v;
          return '<li class="' + X('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[200px_minmax(0,1fr)_120px]') + '"><div class="' + X('min-w-0') + '"><p class="' + X('truncate text-small font-semibold text-ink') + '">' + esc(e.name) + '</p><p class="' + X('truncate text-micro text-ink-4') + '">' + esc(s === 'unknown' ? t.unknown : s ? s.tier : '') + '</p></div>' +
            '<p class="' + X('text-right text-small font-semibold text-ink tabular-nums sm:order-last') + '">' + (l == null ? '<span class="' + X('font-normal text-ink-4') + '">' + esc(s === 'unknown' ? t.unknown : '—') + '</span>' : (s && s !== 'unknown' && s.est ? '≈' : '') + money2(l) + esc(t.perMonth)) + '</p>' +
            '<div class="' + X('bkh-track col-span-2 sm:col-span-1') + '" aria-hidden="true"><span class="' + (n === 0 ? 'is-top' : 'is-on') + '" style="width:' + (l == null ? '0%' : Math.max(2, Math.round(l / c * 100)) + '%') + '"></span></div></li>';
        }).join('') + '</ol><p class="' + X('mt-5 border-t border-hairline pt-4 text-caption leading-relaxed text-ink-4') + '">' + esc(t.note) + '</p>';
      $$('[data-l]', box).forEach(function (b) { b.addEventListener('click', function () { lots = +b.dataset.l; render(); }); });
    }
    hub.subs.push(render);
    render();
  }

  function pickCompare() {
    var picks = islands.PickCompare || [];
    if (!picks.length) return;
    var btns = $$('button').filter(function (b) { return picks.some(function (p) { return b.textContent.trim() === p.label; }); });
    btns.forEach(function (b) {
      var p = picks.find(function (x) { return x.label === b.textContent.trim(); });
      b.addEventListener('click', function () { hubSet({ sel: p.slugs.slice(0, 3), open: true }); scrollToId('hub-cmp'); });
    });
  }

  function cxHub() {
    var P = (islands.CxTable || [])[0]; if (!P) return;
    var bar = $('.bkh-bar'); if (!bar) return;
    var wrap = claim(bar, 3);
    var t = P.t, rows = P.rows, cad = P.cad, every = P.every, days = P.days, base = P.base || '/en/exchange';
    var st = { sort: 'total', filters: [], q: '' };
    var C = { instant: 0, hourly: 1, daily: 2, weekly: 3, monthly: 4 };
    var fastest = function (e) { return Math.min(e.ex ? C[e.ex.cadence] : 9, e.bc ? C[e.bc.cadence] : 9); };
    var byName = function (a, b) { return a.name.localeCompare(b.name, 'en'); };
    var jn = function (e) { return e.joined || 0; };
    var best = { joined: null };
    var CMP = { total: function (a, b) { return b.total - a.total || jn(b) - jn(a) || byName(a, b); }, fast: function (a, b) { return fastest(a) - fastest(b) || b.total - a.total || byName(a, b); }, joined: function (a, b) { return jn(b) - jn(a) || b.total - a.total || byName(a, b); }, az: byName };
    var cadTxt = function (p) { return p.cadence === 'weekly' && p.day ? fmt(every, { day: days[p.day] || '' }) : cad[p.cadence].toLowerCase(); };
    function row(e) {
      var on = hub.sel.indexOf(e.slug) >= 0, r = base + '/' + e.slug, o = e.upTo ? t.upTo : '', full = !on && hub.sel.length >= 3;
      return '<li class="bkh-row bkh-cx' + (on ? ' is-sel' : '') + '"><div data-a="sel">' + checkBtn(on, full, full ? t.full : fmt(t.sel, { name: e.name }), e.slug) + '</div>' +
        '<div data-a="name" class="' + X('flex items-center gap-3') + '">' + logo(e.logo, e.name) + '<div class="' + X('min-w-0') + '"><div class="' + X('flex min-w-0 items-center gap-2') + '"><a href="' + r + '" class="' + X('truncate text-body font-semibold text-ink hover:text-accent') + '">' + esc(e.name) + '</a>' + factBadge(e.since ? fmt(t.since, { y: e.since }) : '', e.since ? fmt(t.since, { y: e.since }) : '') + '</div><p class="' + X('text-caption leading-snug text-ink-4') + '">' + esc(e.hq || '') + '</p></div></div>' +
        '<div data-a="total"><span class="bkh-lbl">' + esc(t.cols.total) + '</span><p class="' + X('flex items-baseline gap-1 tabular-nums') + '">' + (o ? '<span class="' + X('text-caption text-ink-3') + '">' + esc(o) + '</span>' : '') + '<span class="' + X('text-h4 leading-tight font-semibold text-accent') + '">' + e.total + '%</span></p><p class="' + X('text-caption text-ink-4') + '">' + esc(t.ofFees) + '</p></div>' +
        '<div data-a="split"><span class="bkh-lbl">' + esc(t.cols.split) + '</span><span class="' + X('bkh-split mt-1') + '" aria-hidden="true">' + (e.ex ? '<span class="is-ex" style="flex-grow:' + e.ex.pct + '"></span>' : '') + (e.bc ? '<span class="is-bc" style="flex-grow:' + e.bc.pct + '"></span>' : '') + '</span><ul class="' + X('mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2') + '">' + (e.ex ? '<li class="' + X('inline-flex items-center gap-1.5') + '"><span class="bkh-dot is-ex" aria-hidden="true"></span>' + esc(fmt(t.exTxt, { p: e.ex.pct, name: e.name, cad: cadTxt(e.ex) })) + '</li>' : '') + (e.bc ? '<li class="' + X('inline-flex items-center gap-1.5') + '"><span class="bkh-dot is-bc" aria-hidden="true"></span>' + esc(fmt(t.bcTxt, { p: e.bc.pct, cad: cadTxt(e.bc) })) + '</li>' : '') + '</ul></div>' +
        '<div data-a="joined"><span class="bkh-lbl">' + esc(t.cols.joined) + '</span><p class="' + X('text-small text-ink-2 tabular-nums') + (e.joined == null ? '' : bestCls(e.joined, best.joined)) + '">' + (e.joined == null ? esc(t.none) : e.joined.toLocaleString('en-US') + '+') + '</p></div>' +
        '<div data-a="code"><span class="bkh-lbl">' + esc(t.cols.code) + '</span>' + (e.go && e.go.code ? '<div class="' + X('flex') + '">' + codeBtn(e.go.code, null, t.copy, t.copied) + '</div>' : '<p class="' + X('text-caption text-ink-4') + '">' + esc(t.none) + '</p>') + '</div>' +
        '<div data-a="act" class="' + X('flex flex-col gap-2') + '">' + (e.go ? '<a href="' + esc(e.go.url) + '"' + REL + ' class="' + X('bk2-cta flex min-h-10 items-center justify-center rounded-xl bg-cta px-3 text-small font-semibold text-cta-ink') + '">' + esc(fmt(t.cta, { pre: o, p: e.total })) + '</a>' : '') +
        '<span class="' + X('flex items-center justify-between gap-2 text-caption whitespace-nowrap') + '"><a href="' + r + '" class="' + X('font-semibold text-accent hover:underline') + '">' + esc(t.detail) + '</a><a href="' + esc(e.guide) + '" class="' + X('text-ink-3 hover:text-ink') + '">' + esc(t.guide) + '</a></span></div></li>';
    }
    function render() {
      var q = st.q.trim().toLowerCase(), f = st.filters;
      var list = rows.filter(function (e) { return (!q || e.name.toLowerCase().indexOf(q) >= 0 || e.slug.indexOf(q) >= 0) && (f.indexOf('auto') < 0 || !!e.ex) && (f.indexOf('two') < 0 || (!!e.ex && !!e.bc)) && (f.indexOf('bc') < 0 || !!e.bc); }).sort(CMP[st.sort]);
      best = { joined: bestOf(list, function (e) { return e.joined; }, 1) };
      var picked = rows.filter(function (e) { return hub.sel.indexOf(e.slug) >= 0; });
      var focusQ = doc.activeElement && doc.activeElement.matches && doc.activeElement.matches('[data-q]') && wrap.contains(doc.activeElement);
      wrap.innerHTML = '<div class="' + X('bkh-bar rounded-2xl border border-hairline p-3') + '"><div class="' + X('flex flex-wrap items-center gap-x-4 gap-y-3') + '">' + searchBox(t.q, t.qPh, st.q) + chips(t.sortBy, ['total', 'fast', 'joined', 'az'], t.sorts, function (k) { return st.sort === k; }, 'data-sort') + chips(t.filterBy, ['auto', 'two', 'bc'], t.filters, function (k) { return f.indexOf(k) >= 0; }, 'data-filter') +
        '<span class="' + X('text-caption text-ink-4 tabular-nums xl:ml-auto') + '" aria-live="polite">' + esc(fmt(t.count, { n: list.length, total: rows.length })) + '</span></div></div>' +
        '<div class="' + X('bkh-table mt-3') + '"><div class="bkh-head bkh-cx" aria-hidden="true"><span data-a="sel">' + esc(t.cols.sel) + '</span><span data-a="name">' + esc(t.cols.name) + '</span><span data-a="total">' + esc(t.cols.total) + '</span><span data-a="split">' + esc(t.cols.split) + '</span><span data-a="joined">' + esc(t.cols.joined) + '</span><span data-a="code">' + esc(t.cols.code) + '</span><span data-a="act"></span></div>' +
        (list.length === 0 ? emptyBox(t.empty, t.reset) : '<ul class="bkh-list" aria-label="' + esc(t.label) + '">' + list.map(row).join('') + '</ul>') + '</div>' +
        '<div class="' + X('mt-3 space-y-1 text-caption leading-relaxed text-ink-4') + '"><p>' + esc(fmt(t.sortLine, { sort: t.sorts[st.sort] })) + '</p><p>' + esc(t.foot) + '</p></div>' +
        (hub.open && picked.length ? '<div id="hub-cmp" class="' + X('bkh-hub-sec mt-5') + '"><p class="' + X('text-micro font-semibold tracking-wider text-ink-3 uppercase') + '">' + esc(t.cmpTitle) + '</p><div class="' + X('mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3') + '">' + picked.map(function (e) {
          return cmpCard(e.name, base + '/' + e.slug, [[t.cols.total, '<span class="' + X('text-accent') + '">' + (e.upTo ? esc(t.upTo) : '') + e.total + '%</span>'], [t.exPays, esc(e.ex ? e.ex.pct + '% · ' + cadTxt(e.ex) : t.none)], [t.bcPays, esc(e.bc ? e.bc.pct + '% · ' + cadTxt(e.bc) : t.none)], [t.cols.since || 'Since', e.since == null ? esc(t.none) : String(e.since)], [t.cols.joined, e.joined == null ? esc(t.none) : e.joined.toLocaleString('en-US') + '+'], [t.cols.code, e.go && e.go.code ? codeBtn(e.go.code, null, t.copy, t.copied) : esc(t.none)]]);
        }).join('') + '</div></div>' : '') + cmpBar(picked.map(function (e) { return e.name; }).join(', '), t);
      var qi = $('[data-q]', wrap);
      if (focusQ) { qi.focus(); var L = qi.value.length; try { qi.setSelectionRange(L, L); } catch (e) {} }
      qi.addEventListener('input', function () { st.q = qi.value; render(); });
      $$('[data-sort]', wrap).forEach(function (b) { b.addEventListener('click', function () { st.sort = b.dataset.sort; render(); }); });
      $$('[data-filter]', wrap).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.filter; st.filters = f.indexOf(k) >= 0 ? f.filter(function (x) { return x !== k; }) : f.concat(k); render(); }); });
      var rs = $('[data-reset]', wrap); if (rs) rs.addEventListener('click', function () { st.filters = []; st.q = ''; render(); });
      bindCommon(wrap, render);
    }
    hub.subs.push(render);
    render();
  }

  function cxCalc() {
    var P = (islands.CxCalc || [])[0]; if (!P) return;
    var range = doc.getElementById('cx-vol'); if (!range) return;
    var box = range.closest('.' + X('rounded-3xl border border-hairline bg-surface-1 p-5 sm:p-7').split(' ').pop()) || range.parentElement.parentElement.parentElement.parentElement;
    // rows/cad/days are RSC path references to the CxTable props in the source payload
    var CT = (islands.CxTable || [])[0] || {};
    var t = P.t, rows = Array.isArray(P.rows) ? P.rows : CT.rows || [], cad = typeof P.cad === 'object' ? P.cad : CT.cad, every = P.every || CT.every, days = Array.isArray(P.days) ? P.days : CT.days;
    var E = [1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6, 25e5, 5e6, 1e7, 25e6, 5e7], TICKS = [0, 3, 6, 9, 11], RATES = [{ key: 'taker', pct: 0.05 }, { key: 'maker', pct: 0.02 }, { key: 'spot', pct: 0.1 }];
    var st = { i: 6, rate: 'taker' };
    var cadTxt = function (p) { return p.cadence === 'weekly' && p.day ? fmt(every, { day: days[p.day] || '' }) : cad[p.cadence].toLowerCase(); };
    var join = function (a, sep) { return a.length <= 1 ? a[0] || '' : a.slice(0, -1).join(', ') + sep + a[a.length - 1]; };
    function render() {
      var m = E[st.i], fee = m * RATES.find(function (r) { return r.key === st.rate; }).pct / 100;
      var b = rows.slice().sort(function (a, c) { return c.total - a.total || a.name.localeCompare(c.name, 'en'); });
      var top = b[0] ? b[0].total : 0, best = b.filter(function (e) { return e.total === top; }), g = best.some(function (e) { return e.upTo; }) ? t.upTo : '', get = fee * top / 100;
      var N = function (p) { return money2(fee * p / 100); };
      var foc = doc.activeElement && doc.activeElement.id === 'cx-vol';
      box.innerHTML = '<div class="' + X('grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10') + '"><div><div class="' + X('flex items-baseline justify-between gap-3') + '"><label for="cx-vol" class="' + X('text-small font-semibold text-ink') + '">' + esc(t.vol) + '</label><output for="cx-vol" class="' + X('text-title font-semibold text-ink tabular-nums') + '">' + money2(m) + '<span class="' + X('text-small font-normal text-ink-3') + '">' + esc(t.perMonth) + '</span></output></div>' +
        '<input id="cx-vol" type="range" min="0" max="' + (E.length - 1) + '" step="1" value="' + st.i + '" aria-valuetext="' + esc(money2(m) + t.perMonth) + '" class="' + X('bkh-range mt-3 w-full') + '">' +
        '<div class="' + X('mt-1 flex justify-between text-micro text-ink-4 tabular-nums') + '" aria-hidden="true">' + TICKS.map(function (i) { return '<span>' + kfmt(E[i]) + '</span>'; }).join('') + '</div></div>' +
        '<div><p class="' + X('text-small font-semibold text-ink') + '">' + esc(t.rate) + '</p><div role="group" aria-label="' + esc(t.rate) + '" class="' + X('mt-3 flex flex-wrap gap-2') + '">' + RATES.map(function (r) { return '<button type="button" aria-pressed="' + (st.rate === r.key) + '" class="bk4-chip-btn" data-rk="' + r.key + '">' + esc(t.rates[r.key]) + ' <span class="' + X('font-normal opacity-70') + '">' + r.pct + '%</span></button>'; }).join('') + '</div></div></div>' +
        '<dl class="' + X('mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:grid-cols-3') + '" aria-live="polite"><div class="' + X('flex flex-col gap-1 bg-surface-2 p-4 sm:p-5') + '"><dt class="' + X('text-caption text-ink-4') + '">' + esc(t.youPay) + '</dt><dd class="' + X('text-h4 font-semibold text-ink tabular-nums') + '">' + money2(fee) + '<span class="' + X('text-small font-normal text-ink-3') + '">' + esc(t.perMonth) + '</span></dd></div>' +
        '<div class="' + X('flex flex-col gap-1 bg-surface-2 p-4 sm:p-5') + '"><dt class="' + X('text-caption text-ink-4') + '">' + esc(t.youGet) + '</dt><dd class="' + X('text-h4 font-semibold text-accent tabular-nums') + '">' + esc(g) + money2(get) + '<span class="' + X('text-small font-normal text-ink-3') + '">' + esc(t.perMonth) + '</span></dd><dd class="' + X('text-caption text-ink-3') + '">' + esc(fmt(t.bestOn, { p: top, names: join(best.map(function (e) { return e.name; }), t.and) })) + '</dd></div>' +
        '<div class="' + X('col-span-2 flex flex-col gap-1 bg-surface-2 p-4 sm:col-span-1 sm:p-5') + '"><dt class="' + X('text-caption text-ink-4') + '">' + esc(t.perYear) + '</dt><dd class="' + X('text-h4 font-semibold text-ink tabular-nums') + '">≈ ' + esc(g) + money2(12 * get) + '</dd></div></dl>' +
        '<div class="' + X('mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-ink-3') + '"><span class="' + X('inline-flex items-center gap-1.5') + '"><span class="bkh-dot is-ex" aria-hidden="true"></span>' + esc(t.legendEx) + '</span><span class="' + X('inline-flex items-center gap-1.5') + '"><span class="bkh-dot is-bc" aria-hidden="true"></span>' + esc(t.legendBc) + '</span><span class="' + X('inline-flex items-center gap-1.5') + '"><span class="bkh-dot is-rest" aria-hidden="true"></span>' + esc(t.legendRest) + '</span></div>' +
        '<ol class="' + X('mt-4 space-y-4') + '">' + b.map(function (e) {
          var s = e.upTo ? t.upTo : '', parts = [e.ex ? fmt(t.exAmt, { v: N(e.ex.pct), name: e.name, cad: cadTxt(e.ex) }) : null, e.bc ? fmt(t.bcAmt, { v: s + N(e.bc.pct), cad: cadTxt(e.bc) }) : null].filter(Boolean);
          return '<li class="' + X('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[140px_minmax(0,1fr)_128px]') + '"><p class="' + X('truncate text-small font-semibold text-ink') + '">' + esc(e.name) + '</p><p class="' + X('text-right text-small font-semibold text-ink tabular-nums sm:order-last') + '">' + esc(s) + N(e.total) + '<span class="' + X('font-normal text-ink-4') + '">' + esc(t.perMonth) + '</span></p>' +
            '<div class="' + X('col-span-2 min-w-0 sm:col-span-1') + '"><div class="' + X('bkh-track is-fees') + '" aria-hidden="true">' + (e.ex ? '<span class="is-ex" style="width:' + e.ex.pct + '%"></span>' : '') + (e.bc ? '<span class="is-bc" style="width:' + e.bc.pct + '%"></span>' : '') + '</div><p class="' + X('mt-1.5 text-caption leading-snug text-ink-4') + '"><span class="' + X('font-semibold text-ink-3') + '">' + esc(fmt(t.share, { p: s + e.total })) + '</span> — ' + esc(parts.join(' + ')) + '</p></div></li>';
        }).join('') + '</ol>' +
        '<div class="' + X('mt-3 hidden grid-cols-[140px_minmax(0,1fr)_128px] gap-x-4 sm:grid') + '" aria-hidden="true"><span></span><div class="' + X('flex justify-between text-micro text-ink-4 tabular-nums') + '"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>' + esc(fmt(t.axis, { p: 100 })) + '</span></div><span></span></div>' +
        '<p class="' + X('mt-5 border-t border-hairline pt-4 text-caption leading-relaxed text-ink-4') + '">' + esc(t.note) + '</p>';
      var rg = doc.getElementById('cx-vol');
      if (foc) rg.focus();
      rg.addEventListener('input', function () { st.i = Number(rg.value); render(); });
      $$('[data-rk]', box).forEach(function (bt) { bt.addEventListener('click', function () { st.rate = bt.dataset.rk; render(); }); });
    }
    render();
  }

  /* =====================================================================================
     SortTable (rebate comparison page) + TocSpy
     ===================================================================================== */
  function sortTable() {
    var P = (islands.SortTable || []).find(function (p) { return p.lang && p.rows; }); if (!P) return;
    var table = $('.bct-tool table') || $('table'); if (!table) return;
    var tbody = table.tBodies[0], trs = Array.prototype.slice.call(tbody.rows);
    if (trs.length !== P.rows.length) return;
    var rows = P.rows.map(function (r, i) { return Object.assign({}, r, { tr: trs[i] }); });
    var DEF = { key: 'max', dir: 'desc' }, FIRST = { name: 'asc', type: 'asc', lic: 'desc', max: 'desc', freq: 'asc' };
    var HOW = {
      az: function (d) { return d === 'asc' ? BC.t('brokers.sort.azAsc', 'từ A đến Z', 'A to Z') : BC.t('brokers.sort.azDesc', 'từ Z đến A', 'Z to A'); },
      num: function (d) { return d === 'asc' ? BC.t('brokers.sort.numAsc', 'từ thấp đến cao', 'low to high') : BC.t('brokers.sort.numDesc', 'từ cao đến thấp', 'high to low'); },
      freq: function (d) { return d === 'asc' ? BC.t('brokers.sort.freqAsc', 'trả thường xuyên nhất trước', 'most frequent first') : BC.t('brokers.sort.freqDesc', 'trả thưa nhất trước', 'least frequent first'); },
      caption: function (n, by, how) { return BC.t('brokers.sort.caption', 'Hoàn phí tối đa mỗi lot của {n} sàn forex, đang sắp theo {by}, {how}.', 'Maximum per-lot rebate across {n} forex brokers, sorted by {by}, {how}.', { n: n, by: by, how: how }); },
      announce: function (by, how) { return BC.t('brokers.sort.announce', 'Đã sắp theo {by}, {how}.', 'Sorted by {by}, {how}.', { by: by, how: how }); }
    };
    var how = function (k, d) { return (k === 'name' || k === 'type' ? HOW.az : k === 'freq' ? HOW.freq : HOW.num)(d); };
    var freqRank = function (e) {
      var t = e.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
      if (t.trim() === '') return Infinity;
      return /tuc thi|lap tuc|instant|real[\s-]?time/.test(t) ? 0 : /ngay|daily|\bday\b/.test(t) ? 1 : /tuan|week/.test(t) ? 2 : /thang|month/.test(t) ? 3 : Infinity;
    };
    var empty = function (e, k) { return k === 'name' ? e.name.trim() === '' : k === 'type' ? e.type.trim() === '' : k === 'lic' ? !(e.lic > 0) : k === 'max' ? !(e.maxnum > 0) : !isFinite(freqRank(e.freq)); };
    var coll = new Intl.Collator(P.lang === 'vi' ? 'vi' : 'en', { sensitivity: 'base', numeric: true });
    var state = null;
    var cap = table.querySelector('caption'), status = doc.createElement('p');
    status.className = X('sr-only'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    table.parentNode.insertBefore(status, table.nextSibling);
    var label = function (k) { var c = P.columns.find(function (x) { return x.key === k; }); return c ? c.label : k; };
    var ths = Array.prototype.slice.call(table.tHead.rows[0].cells);
    var ARROW = { none: '<path d="M3.5 4.75 6 2.25l2.5 2.5M3.5 7.25 6 9.75l2.5-2.5"></path>', asc: '<path d="M6 10V2M2.75 5.25 6 2l3.25 3.25"></path>', desc: '<path d="M6 2v8M2.75 6.75 6 10l3.25-3.25"></path>' };
    function apply() {
      var g = state || DEF;
      var list = state === null ? rows : rows.slice().sort(function (a, b) {
        var ea = empty(a, g.key), eb = empty(b, g.key), l = g.dir === 'asc' ? 1 : -1;
        if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
        var v = g.key === 'name' ? coll.compare(a.name, b.name) : g.key === 'type' ? coll.compare(a.type, b.type) : g.key === 'lic' ? a.lic - b.lic : g.key === 'max' ? a.maxnum - b.maxnum : freqRank(a.freq) - freqRank(b.freq);
        return l * v;
      });
      list.forEach(function (r) { tbody.appendChild(r.tr); });
      P.columns.forEach(function (c, i) {
        var th = ths[i]; if (!th || !c.key) return;
        var on = c.key === g.key, svg = th.querySelector('svg');
        if (on) th.setAttribute('aria-sort', g.dir === 'asc' ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
        if (svg) { svg.innerHTML = ARROW[on ? g.dir : 'none']; svg.setAttribute('class', X(on ? 'flex-none' : 'flex-none opacity-40')); }
      });
      if (cap) cap.textContent = g.key === DEF.key && g.dir === DEF.dir ? P.caption : HOW.caption(rows.length, label(g.key), how(g.key, g.dir));
    }
    P.columns.forEach(function (c, i) {
      var th = ths[i], btn = th && th.querySelector('button'); if (!btn || !c.key) return;
      btn.addEventListener('click', function () {
        var g = state || DEF, nx = { key: c.key, dir: c.key !== g.key ? FIRST[c.key] : g.dir === 'asc' ? 'desc' : 'asc' };
        state = nx; apply(); status.textContent = HOW.announce(label(c.key), how(c.key, nx.dir));
      });
    });
  }
  function tocSpy() {
    var links = $$('a[data-tocl]'); if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {}; links.forEach(function (a) { var id = decodeURIComponent(a.hash.slice(1)); (map[id] = map[id] || []).push(a); });
    var io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { links.forEach(function (a) { a.classList.remove('is-on'); }); (map[e.target.id] || []).forEach(function (a) { a.classList.add('is-on'); }); } }); }, { rootMargin: '-15% 0px -70% 0px' });
    Object.keys(map).forEach(function (id) { var el = doc.getElementById(id); if (el) io.observe(el); });
  }

  /* =====================================================================================
     TrackClicks (backcom.io module 13409, site-wide on the source): UTM capture in sessionStorage bc_ad_src, campaign
     rewrite of Exness partner links, utm_* forwarding to app.backcom.io, click analytics (dataLayer / gtag / fbq).
     Ported from the shipped chunk; guarded so a later site-wide copy in core.js does not bind twice.
     ===================================================================================== */
  function trackClicks() {
    // core.js (T0) now ships the site-wide TrackClicks port (it exposes BC.trackInfer): defer to it, run only as a fallback
    if (window.__bcTrackClicks || (window.BC && window.BC.trackInfer)) return;
    window.__bcTrackClicks = true;
    var CAMP = {} /* backcom.io's Exness ad campaign 44806 is not ours (docs/DECISIONS.md: Exness partner codes) */, BASE = { exness: 'https://one.toexness.com/a/bc1000/' };
    var GO = /(^|\.)(go\.backcom\.io|ic\.com|ultgo\.com)$/i, EXH = /(^|\.)(toexness\.com|exnessonelink\.com)$/i, EXD = /(^|\.)exness\.[a-z]+$/i;
    var KEY = 'bc_ad_src', KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'fbclid'];
    var UTM = KEYS.filter(function (k) { return k !== 'fbclid'; }), CODE = /^[A-Za-z0-9_-]{1,40}$/;
    function isExness(u) { return (u.protocol === 'https:' || u.protocol === 'http:') && (EXH.test(u.hostname) || (EXD.test(u.hostname) && /^\/a\/[^/]+/i.test(u.pathname))); }
    function lookup(map, k) { for (var key in map) if (Object.prototype.hasOwnProperty.call(map, key) && key.trim().toLowerCase() === k) return map[key]; return ''; }
    function pack(src, luc) { var o = { luc: luc }; KEYS.forEach(function (k) { var v = src[k]; if (typeof v === 'string' && v.trim()) o[k] = v.trim().slice(0, 500); }); return o.utm_source || o.utm_campaign || o.fbclid ? o : null; }
    function url(h, base) { try { var u = new URL(h, base); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null; } catch (e) { return null; } }
    function store() { try { return window.sessionStorage; } catch (e) { return null; } }
    var mem = null, seen = '';
    function capture() {
      try {
        var href = location.href; if (href === seen) return; seen = href;
        var q = new URLSearchParams(location.search), raw = {};
        KEYS.forEach(function (k) { var v = q.get(k); if (v !== null) raw[k] = v; });
        var o = pack(raw, Date.now()); if (!o) return;
        mem = o; var st = store(); if (st) try { st.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      } catch (e) {}
    }
    function stored() {
      var st = store(); if (!st) return null;
      try { var v = st.getItem(KEY); if (!v) return null; var o = JSON.parse(v); if (!o || typeof o !== 'object') return null; return pack(o, typeof o.luc === 'number' && isFinite(o.luc) ? o.luc : 0); } catch (e) { return null; }
    }
    function campaignLink(h, src, base) {
      var c = src && src.utm_campaign ? src.utm_campaign.trim().toLowerCase() : '';
      var code = c ? String(lookup(CAMP, c)).trim() : '';
      if (!code || !CODE.test(code)) return null;
      var u = url(h, base); if (!u) return null;
      if (u.hostname.toLowerCase() === 'go.backcom.io') { var t = lookup(BASE, u.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()); u = t ? url(t) : null; if (!u) return null; }
      if (!isExness(u) || !/^\/a\/bc1000\/?$/i.test(u.pathname)) return null;
      u.pathname = u.pathname.replace(/\/?$/, '/'); u.searchParams.set('campaign', code);
      var out = u.toString(); return out === new URL(h, base).toString() ? null : out;
    }
    function appLink(h, src, base) {
      var u = url(h, base); if (!u || u.hostname.toLowerCase() !== 'app.backcom.io') return null;
      var has = false; u.searchParams.forEach(function (v, k) { if (k.toLowerCase().indexOf('utm_') === 0) has = true; }); if (has) return null;
      var n = false; UTM.forEach(function (k) { if (src[k]) { u.searchParams.set(k, src[k]); n = true; } });
      return n ? u.toString() : null;
    }
    function rewrite(a) {
      try {
        capture(); var src = mem || stored(); if (!src) return;
        var h = a.getAttribute('href'); if (!h) return;
        var r = campaignLink(h, src, location.href) || appLink(h, src, location.href);
        if (r) a.setAttribute('href', r);
      } catch (e) {}
    }
    function event(h) {
      var u; try { u = new URL(h, location.origin); } catch (e) { return null; }
      if (isExness(u)) return { name: 'broker_signup', params: { broker: 'exness', link_url: u.href } };
      if (GO.test(u.hostname) || u.searchParams.has('camp')) return { name: 'broker_signup', params: { broker: u.hostname === 'go.backcom.io' ? u.pathname.replace(/^\/+|\/+$/g, '') : u.hostname.replace(/^www\./, ''), link_url: u.href } };
      if (u.hostname === 'app.backcom.io') return { name: 'app_open', params: { link_url: u.href } };
      var same = u.hostname === location.hostname || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      if (same && /-checker\/?$/.test(u.pathname)) return { name: 'checker_open', params: { checker: u.pathname.split('/').filter(Boolean).pop() || '' } };
      if (same && /\/(dang-ky-hoan-phi|rebate-signup|register-rebate|contact|lien-he)\/?$/.test(u.pathname)) return { name: 'consult_open', params: { link_url: u.pathname } };
      return null;
    }
    var link = function (t) { return t instanceof Element ? t.closest('a[href]') : null; };
    doc.addEventListener('click', function (e) {
      var t = e.target; if (!t || !(t instanceof Element)) return;
      var a = link(t), tr = t.closest('[data-track]:not([data-track=""])'), ev = null;
      if (tr) {
        var p = {};
        Object.keys(tr.dataset).forEach(function (k) { var v = tr.dataset[k]; if (k.indexOf('track') === 0 && k !== 'track' && v) p[k.slice(5).replace(/^./, function (c) { return c.toLowerCase(); })] = v; });
        ev = { name: tr.dataset.track, params: p };
      } else if (a) ev = event(a.getAttribute('href') || '');
      if (ev) {
        var sec = (tr || t).closest('section'), hd = sec && sec.querySelector('h1, h2');
        var params = Object.assign({}, ev.params, { section: ((hd && hd.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 60), page: location.pathname });
        try {
          if (window.dataLayer && window.dataLayer.push) window.dataLayer.push(Object.assign({ event: ev.name }, params));
          if (typeof window.gtag === 'function') window.gtag('event', ev.name, params);
          if (typeof window.fbq === 'function') { if (ev.name === 'broker_signup') window.fbq('track', 'Lead', params); else window.fbq('trackCustom', ev.name, params); }
        } catch (e2) {}
      }
      if (a) rewrite(a);
    }, true);
    var aux = function (e) { var a = link(e.target); if (a) rewrite(a); };
    doc.addEventListener('auxclick', aux, true);
    doc.addEventListener('contextmenu', aux, true);
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(capture, { timeout: 3e3 }); else setTimeout(capture, 1);
  }

  /* upgrade pass (docs/brand/UPGRADE-GUIDE.md "Mobile"): tables that scroll sideways fade their cut-off right edge
     (data-fade-r, styled in brokers-upgrade.css) until the reader reaches the end. Visual only. */
  function scrollFades() {
    $$('.bk2-tablewrap, .bct-tool table, .bk2-prose table', main).forEach(function (t) {
      var el = t.tagName === 'TABLE' && !/auto|scroll/.test(getComputedStyle(t).overflowX) ? t.parentElement : t;
      if (!el || el.hasAttribute('data-fade')) return;
      el.setAttribute('data-fade', '');
      var upd = function () { var max = el.scrollWidth - el.clientWidth; el.toggleAttribute('data-fade-r', max > 2 && el.scrollLeft < max - 2); };
      el.addEventListener('scroll', upd, { passive: true });
      window.addEventListener('resize', upd, { passive: true });
      upd();
    });
  }

  function run(f) { try { f(); } catch (e) { if (window.console) console.error('[brokers]', f.name, e); } }
  function ratingsReady() { BC.i18n.ready(ratings); } // the vote line reads its text at once: wait for the language dictionary (immediate for vi / en)
  [trackClicks, brokerPage, rebateCalc, ratingsReady, countUps, fxHub, fxCalc, cxHub, cxCalc, pickCompare, sortTable, tocSpy, scrollFades].forEach(run);
})();
/* Utility sets composed at runtime (scanned by devtools/T2-css.cjs together with every X('...') literal):
T2_EXTRA_CLASSES = ['bk2-sym-pic block rounded-full bg-cover bg-center absolute top-0 left-0 size-[15px]', 'bk2-sym-pic block rounded-full bg-cover bg-center bk2-sym-q absolute right-0 bottom-0 size-[15px]', 'bk2-sym-pic block rounded-full bg-cover bg-center size-[22px]', 'size-2.5 shrink-0 rounded-[3px] bg-accent', 'size-2.5 shrink-0 rounded-[3px] bg-ink-4', 'line-clamp-2 text-caption leading-snug text-ink-3', 'line-clamp-2 text-caption leading-snug text-ink-4', 'flex-none', 'flex-none opacity-40', 'text-accent', 'text-down']
*/
