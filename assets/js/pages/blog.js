/* T5b-blog behaviour: vanilla re-implementation of the backcom.io blog islands (chunk 1lx-8m-cmp77l.js + checkers
   1lyj9-zvj8xkp.js / 2e4iq69amhffm.js), obligations in docs/research/rea/blog/LEDGER.md:
   ReadingProgress, TocSpy (+ "bc:toc"), BlogTocBar sheet, FAQ, BlogSharePill / BlogShareButton, BlogImageZoom, top-brokers
   carousel, BlogCta (copy code + midnight countdown), BlogElementorRuntime (evergreen countdown), BlogRating
   (GET/POST /api/post-rating, bc_rate_{path}, bc_voter), embedded broker checkers (/api/checkers/*), AdLabel + ExnessAdBanner,
   and the archive features (search ?q= over every post, index ?pg=N, category ?thi-truong=, out-of-range -> 404).
   backcom.io APIs are same-origin only (no CORS): the calls below use the same relative URLs as the source and fall back to
   read-only data / the support chat channels when no backend answers (contract: src/api/blog.md). */
(function () {
  'use strict';
  var d = document, w = window;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var COPIED_MS = 1600;
  var reduced = function () { return !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var lsGet = function (k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { if (v == null) w.localStorage.removeItem(k); else w.localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var pad2 = function (n) { return n < 10 ? '0' + n : String(n); };
  var fill = function (t, p) { return String(t == null ? '' : t).replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); };
  var isObj = function (o) { return typeof o === 'object' && o !== null && !Array.isArray(o); };
  var htmlLang = (d.documentElement.getAttribute('lang') || 'vi').slice(0, 2);
  var SUPPORT = htmlLang === 'en'
    ? [['https://t.me/SP_BackComTrader', 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp'], ['mailto:backcomtrader.vn@gmail.com', 'Email']]
    : [['https://zalo.me/0826016666', 'Zalo 0826016666'], ['https://t.me/SP_BackComTrader', 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp']];
  var OFFLINE = htmlLang === 'en' ? 'The data server cannot be reached right now. Message our support team for a manual check:' : 'Chưa kết nối được máy chủ dữ liệu. Bạn có thể nhắn đội hỗ trợ để được kiểm tra thủ công:';
  function supportHtml() { return '<p class="bcp-ck-off">' + esc(OFFLINE) + '</p><p class="bcp-ck-sup">' + SUPPORT.map(function (s) { return '<a href="' + esc(s[0]) + '" target="_blank" rel="noopener">' + esc(s[1]) + '</a>'; }).join('') + '</p>'; }

  function copyText(text) {
    function fallback() {
      var t = d.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      d.body.appendChild(t); t.select(); var ok = false; try { ok = d.execCommand('copy'); } catch (e) { ok = false; } t.remove(); return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
  }
  function flashCopied(btn, label) {
    btn.classList.add('is-copied');
    var st = btn.parentNode && btn.parentNode.querySelector('[role=status]');
    if (st) st.textContent = label || '';
    var txt = btn.querySelector('[data-copy-text]');
    if (txt) txt.textContent = label || txt.textContent;
    clearTimeout(btn._t);
    btn._t = setTimeout(function () {
      btn.classList.remove('is-copied');
      if (st) st.textContent = '';
      if (txt) txt.textContent = txt.getAttribute('data-copy-text');
    }, COPIED_MS);
  }

  /* ============================================================ article */
  var article = d.getElementById('bc-article');
  if (article) {
    /* ---- ReadingProgress: L = H - 0.6*vh; c = L<=0 ? 1 : clamp(-top/L); pct = round(100c); left = max(1, ceil(min*(1-c))) */
    (function () {
      var fills = $$('[data-read-fill]'), pcts = $$('[data-read-pct]'), lefts = $$('[data-read-left]'), bar = $('[data-read-bar]');
      var raf = 0, last = -1;
      function upd() {
        raf = 0;
        var r = article.getBoundingClientRect();
        var span = r.height - 0.6 * w.innerHeight;
        var c = span <= 0 ? 1 : Math.min(1, Math.max(0, -r.top / span));
        var pc = Math.round(c * 100);
        if (pc === last) return; last = pc;
        var tf = 'scaleX(' + c + ')';
        if (bar) bar.style.transform = tf;
        fills.forEach(function (f) { f.style.transform = tf; });
        pcts.forEach(function (e) { e.textContent = pc + '%'; });
        lefts.forEach(function (e) { var n = Math.max(1, Math.ceil((Number(e.getAttribute('data-read-left')) || 0) * (1 - c))); e.textContent = (e.getAttribute('data-tpl') || '{n}').replace('{n}', n); });
      }
      var on = function () { if (!raf) raf = requestAnimationFrame(upd); };
      upd(); w.addEventListener('scroll', on, { passive: true }); w.addEventListener('resize', on, { passive: true });
    })();

    /* ---- TocSpy (IntersectionObserver band -15%/-70%) + BlogTocBar + bottom sheet */
    (function () {
      var links = $$('a[data-tocl]');
      var map = {};
      links.forEach(function (a) { var id = decodeURIComponent(a.hash.slice(1)); (map[id] = map[id] || []).push(a); });
      var sheet = $('[data-toc-sheet]');
      var groups = []; try { groups = JSON.parse(sheet ? sheet.getAttribute('data-toc-groups') : '[]').map(function (g) { return g.split(' '); }); } catch (e) { }
      var curN = $('[data-toc-n]'), curT = $('[data-toc-cur]');
      function setActive(id) {
        links.forEach(function (a) { a.classList.remove('is-on'); });
        (map[id] || []).forEach(function (a) { a.classList.add('is-on'); });
        var a = (map[id] || [])[0];
        var nav = a && a.closest('.bcp-toc');
        if (nav) { var ar = a.getBoundingClientRect(), nr = nav.getBoundingClientRect(); if (ar.top < nr.top + 60 || ar.bottom > nr.bottom - 40) nav.scrollTop += ar.top - nr.top - nr.height / 3; }
        w.dispatchEvent(new CustomEvent('bc:toc', { detail: { id: id } }));
      }
      // BlogTocBar listens to bc:toc: "{title} · {i}/{N}" = top-level section that contains the id
      w.addEventListener('bc:toc', function (e) {
        var id = e.detail && e.detail.id, gi = 0;
        groups.forEach(function (g, i) { if (g.indexOf(id) >= 0) gi = i; });
        if (curN) curN.textContent = gi + 1;
        if (sheet) $$('.bcp-sheet-a', sheet).forEach(function (el, i) {
          el.classList.toggle('is-cur', i === gi);
          var sub = el.parentNode.querySelector('.bcp-sheet-sub'); if (sub) sub.hidden = i !== gi;
          if (i === gi && curT) curT.innerHTML = el.lastElementChild.innerHTML;
        });
      });
      var targets = Object.keys(map).map(function (id) { return d.getElementById(id); }).filter(Boolean);
      if (targets.length && 'IntersectionObserver' in w) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); }); }, { rootMargin: '-15% 0px -70% 0px' });
        targets.forEach(function (t) { io.observe(t); });
      }
      if (sheet) {
        var open = $('[data-toc-open]');
        if (open) open.addEventListener('click', function () { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); });
        var close = function () { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); };
        sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.closest('[data-toc-close]') || e.target.closest('a[href^="#"]')) close(); });
      }
      function openFor(hash) {
        var el = hash && d.getElementById(decodeURIComponent(hash.slice(1)));
        var det = el && el.closest('details');
        if (det && !det.open) det.open = true;
      }
      w.addEventListener('hashchange', function () { openFor(location.hash); });
      openFor(location.hash);
    })();

    /* ---- FAQ: exclusive <details name="bcbf"> (native); JS fallback for browsers without the name attribute */
    $$('.bcbf').forEach(function (box) {
      box.addEventListener('toggle', function (e) {
        var t = e.target; if (!t.open || t.tagName !== 'DETAILS') return;
        $$('details', box).forEach(function (o) { if (o !== t && o.open) o.open = false; });
      }, true);
    });

    /* ---- scrollable tables (mobile): hide the right-edge fade once the end is reached (CSS .bct-tw.is-end) */
    $$('[data-bc-blog-body] .bct-tw').forEach(function (wrap) {
      var t = $('table', wrap); if (!t) return;
      var upd = function () { var s = getComputedStyle(t).overflowX === 'auto' ? t : wrap; wrap.classList.toggle('is-end', s.scrollLeft + s.clientWidth >= s.scrollWidth - 2); };
      t.addEventListener('scroll', upd, { passive: true }); wrap.addEventListener('scroll', upd, { passive: true }); w.addEventListener('resize', upd, { passive: true }); upd();
    });

    /* ---- BlogSharePill copy link / BlogShareButton (navigator.share, else copy) */
    $$('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () { copyText(b.getAttribute('data-copy')).then(function (ok) { if (ok) flashCopied(b, b.getAttribute('data-copied-label')); }); });
    });
    $$('[data-share]').forEach(function (b) {
      b.addEventListener('click', function () {
        var url = b.getAttribute('data-share'), title = b.getAttribute('data-share-title');
        if (typeof navigator.share === 'function') { navigator.share({ title: title, url: url }).catch(function () { }); return; }
        copyText(url).then(function (ok) { if (ok) flashCopied(b, b.getAttribute('data-copied-label')); });
      });
    });

    /* ---- top-brokers carousel: scrollBy(dir * 2 * (cardWidth + 11)) */
    $$('[data-bc-tcx]').forEach(function (box) {
      var track = $('[data-track]', box);
      $$('[data-prev],[data-next]', box).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var card = $('[data-tcx-card]', track), cw = (card && card.offsetWidth) || 158;
          track.scrollBy({ left: (btn.hasAttribute('data-prev') ? -1 : 1) * 2 * (cw + 11), behavior: reduced() ? 'auto' : 'smooth' });
        });
      });
    });

    /* ---- BlogCta: countdown to the next LOCAL midnight + copy code (and open the registration link) */
    function paintUnits(el, s) {
      var v = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
      $$('b[data-u]', el).forEach(function (b) { b.textContent = pad2(v[b.getAttribute('data-u')]); });
    }
    $$('[data-midnight]').forEach(function (el) {
      function tick() { var now = new Date(), end = new Date(now.getTime()); end.setHours(24, 0, 0, 0); paintUnits(el, Math.max(0, Math.floor((end - now) / 1000))); }
      tick(); setInterval(tick, 1000);
    });
    var COPIED = { en: 'Copied', vi: 'Đã sao chép', ko: '복사됨' };
    $$('.bcp-cta-code').forEach(function (b) {
      b.addEventListener('click', function () {
        copyText(b.getAttribute('data-code')).then(function (ok) {
          if (!ok) return;
          var label = COPIED[htmlLang] || COPIED.en;
          b.classList.add('is-copied'); var c = $('.bcp-cta-copied', b); if (c) { c.textContent = label; c.hidden = false; }
          var st = b.parentNode.querySelector('[role=status]'); if (st) st.textContent = label;
          clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('is-copied'); if (c) c.hidden = true; if (st) st.textContent = ''; }, COPIED_MS);
        });
        var u = b.getAttribute('data-open'); if (u) w.open(u, '_blank', 'noopener');
      });
    });

    /* ---- BlogElementorRuntime: evergreen countdown, localStorage {id}-evergreen_interval / {id}-evergreen_due_date */
    $$('[data-bc-blog-body] .elementor-countdown-wrapper').forEach(function (wrap) {
      var host = wrap.closest('.elementor-element[data-id]');
      var id = host ? host.getAttribute('data-id') : '';
      var interval = Number(wrap.getAttribute('data-evergreen-interval')) || 0;
      var now = Date.now();
      var due = (Number(wrap.getAttribute('data-date')) || 0) * 1000;
      if (interval > 0) {
        var kI = id + '-evergreen_interval', kD = id + '-evergreen_due_date';
        var storedDue = Number(lsGet(kD)) || 0;
        if (lsGet(kI) === String(interval) && storedDue > 0) due = storedDue;
        else { due = now + interval * 1000; lsSet(kI, String(interval)); lsSet(kD, String(due)); }
      }
      var U = ['days', 'hours', 'minutes', 'seconds'];
      function paint(t) {
        var s = Math.max(0, Math.floor((due - t) / 1000));
        var v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
        U.forEach(function (u, i) { var el = $('.elementor-countdown-' + u, wrap); if (el) el.textContent = pad2(v[i]); });
      }
      paint(now); setInterval(function () { paint(Date.now()); }, 1000);
    });

    /* ---- BlogRating (PeekRating x3: header desktop/mobile compact, feedback) ---- */
    var RATE_MEMO = {};
    var validLive = function (x) { return isObj(x) && isFinite(x.count) && isFinite(x.sum) && Number(x.count) >= 0 && Number(x.sum) >= 0 ? { count: Number(x.count), sum: Number(x.sum) } : null; };
    function fetchLive(path) {
      // one GET per path (memoised), cache: no-store; offline / no backend -> null (server score shown read-only)
      if (!(path in RATE_MEMO)) {
        RATE_MEMO[path] = fetch('/api/post-rating?path=' + encodeURIComponent(path), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return validLive(j && j.data); }).catch(function () { return null; });
      }
      return RATE_MEMO[path];
    }
    var VOTER_RE = /^[A-Za-z0-9_-]{16,64}$/;
    function voterId() {
      var v = lsGet('bc_voter');
      if (v && VOTER_RE.test(v)) return v;
      var a = new Uint8Array(16);
      if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(a); else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
      v = Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
      lsSet('bc_voter', v);
      return lsGet('bc_voter') === v ? v : null;
    }
    $$('[data-rate]').forEach(function (box) {
      var path = box.getAttribute('data-rate'), key = 'bc_rate_' + path;
      var labels = []; try { labels = JSON.parse(box.getAttribute('data-labels')); } catch (e) { }
      var score = Number(box.getAttribute('data-score')) || 0, count = Number(box.getAttribute('data-count')) || 0;
      var compact = box.getAttribute('data-compact') === '1', showNone = box.getAttribute('data-show-none') === '1';
      var lift = compact ? 3 : 4;
      var stars = $$('.peek-rating__star', box), glyphs = $$('.peek-rating__glyph', box), lifts = $$('.peek-rating__lift', box), tip = $('.peek-rating__tip', box);
      var group = $('[role=radiogroup]', box), txt = $('.bcp-rate-txt', box);
      var own = Number(lsGet(key)) || 0, live = null, hover = null, drag = false;
      function render() {
        var c = count + (live ? live.count : 0), sum = score * count + (live ? live.sum : 0), avg = c > 0 ? sum / c : 0;
        if (txt) txt.innerHTML = c > 0 ? '<b>' + avg.toFixed(1) + '</b>/5 · ' + c + ' ' + esc(box.getAttribute('data-votes')) : showNone ? esc(box.getAttribute('data-none')) : '';
        var lit = hover != null ? hover + 1 : own || (compact ? Math.round(avg) : 0);
        var focusI = own ? own - 1 : 0;
        glyphs.forEach(function (g, i) { g.setAttribute('data-lit', String(i < lit)); });
        stars.forEach(function (s, i) { s.setAttribute('aria-checked', String(i + 1 === own)); s.tabIndex = i === focusI ? 0 : -1; });
        lifts.forEach(function (l, i) { l.style.transform = hover != null && !reduced() && i <= hover ? 'translateY(-' + lift + 'px)' + (i === hover ? ' scale(1.15)' : '') : ''; });
        if (tip) {
          if (hover != null) { tip.textContent = labels[hover] || String(hover + 1); var sw = stars[0].offsetWidth, gap = parseFloat(getComputedStyle(group).getPropertyValue('--pr-gap')) || 0; tip.style.transform = 'translate(calc(' + ((sw + gap) * hover + sw / 2) + 'px - 50%),0)'; tip.setAttribute('data-show', 'true'); }
          else tip.setAttribute('data-show', 'false');
        }
      }
      function pop(v) {
        var g = glyphs[v - 1];
        if (!g || reduced() || typeof g.animate !== 'function') return;
        g.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
      function change(v) {
        own = v; hover = null;
        lsSet(key, v ? String(v) : null);
        render(); if (v) pop(v);
        w.dispatchEvent(new CustomEvent('bc-rate', { detail: { key: key, v: v } }));
        var voter = voterId();
        if (!voter) return;
        fetch('/api/post-rating', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: path, stars: v, voter: voter }) })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { var lv = validLive(j && j.data); if (!lv) return; RATE_MEMO[path] = Promise.resolve(lv); w.dispatchEvent(new CustomEvent('bc-rate', { detail: { key: key, v: v, live: lv } })); })
          .catch(function () { /* offline: the vote stays local (localStorage) */ });
      }
      var commit = function (i) { var v = i + 1; change(v === own && own > 0 ? 0 : v); };
      var idxAt = function (x) {
        var r0 = stars[0].getBoundingClientRect(), r4 = stars[stars.length - 1].getBoundingClientRect();
        var f = (x - r0.left) / Math.max(1, r4.right - r0.left);
        return Math.max(0, Math.min(stars.length - 1, Math.floor(f * stars.length)));
      };
      group.addEventListener('pointerdown', function (e) { if (e.button !== 0) return; drag = true; hover = idxAt(e.clientX); render(); try { group.setPointerCapture(e.pointerId); } catch (x) { } });
      group.addEventListener('pointermove', function (e) {
        if (drag) { hover = idxAt(e.clientX); render(); return; }
        if (e.pointerType !== 'mouse') return;
        var s = e.target.closest && e.target.closest('.peek-rating__star'); var i = stars.indexOf(s);
        if (i >= 0 && i !== hover) { hover = i; render(); }
      });
      group.addEventListener('pointerup', function (e) { if (!drag) return; drag = false; var i = idxAt(e.clientX); hover = null; commit(i); });
      group.addEventListener('pointercancel', function () { drag = false; hover = null; render(); });
      group.addEventListener('pointerleave', function () { if (!drag && hover != null) { hover = null; render(); } });
      group.addEventListener('keydown', function (e) {
        var allowClear = own > 0, cur = own, v = null;
        var focused = stars.indexOf(d.activeElement);
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = Math.min(5, cur + 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = Math.max(allowClear ? 0 : 1, cur - 1);
        else if (e.key === 'Home') v = 1;
        else if (e.key === 'End') v = 5;
        else if ((e.key === 'Backspace' || e.key === 'Delete') && allowClear) v = 0;
        else if (e.key === ' ' || e.key === 'Enter') { if (focused >= 0) { e.preventDefault(); commit(focused); stars[Math.max(0, own - 1)].focus(); } return; }
        if (v == null) return;
        e.preventDefault();
        if (v !== own) change(v);
        stars[Math.max(0, own - 1)].focus();
      });
      w.addEventListener('blur', function () { if (hover != null) { hover = null; drag = false; render(); } });
      d.addEventListener('visibilitychange', function () { if (d.hidden && hover != null) { hover = null; render(); } });
      w.addEventListener('bc-rate', function (e) { var x = e.detail || {}; if (x.key !== key) return; own = Number(x.v) || 0; if (x.live) live = x.live; render(); });
      w.addEventListener('storage', function (e) { if (e.key === key) { own = Number(e.newValue) || 0; render(); } });
      render();
      fetchLive(path).then(function (lv) { if (lv) { live = lv; render(); } });
    });

    /* ---- BlogImageZoom ---- */
    (function () {
      var dlg = $('[data-zoom]'); if (!dlg || !dlg.showModal) return;
      var IMG_RE = /\.(?:jpe?g|png|webp|gif|avif)(?:[?#].*)?$/i;
      var ok = function (img) {
        if (!img.closest('[data-bc-blog-body] .bct-article, [data-bc-zoom]')) return false;
        var a = img.closest('a');
        return (!a || IMG_RE.test(a.getAttribute('href') || '')) && img.getBoundingClientRect().width >= 160;
      };
      var largest = function (ss) {
        var best = '', bw = -1;
        String(ss || '').split(',').forEach(function (c) { var p = c.trim().split(/\s+/); var wv = parseInt(p[1], 10) || 0; if (p[0] && wv > bw) { bw = wv; best = p[0]; } });
        return best;
      };
      var hiRes = function (img) {
        var a = img.closest('a'); if (a && IMG_RE.test(a.getAttribute('href') || '')) return a.href;
        var pic = img.closest('picture'), src = pic && pic.querySelector('source[type="image/webp"][srcset]');
        return (src && largest(src.getAttribute('srcset'))) || largest(img.getAttribute('srcset')) || img.currentSrc || img.src;
      };
      var list = [], idx = -1, zoomed = false, sx = null;
      var L = { close: dlg.getAttribute('data-close-label'), prev: dlg.getAttribute('data-prev-label'), next: dlg.getAttribute('data-next-label') };
      dlg.innerHTML = '<div class="bcz-in" data-bc-zoom-bg><div class="bcz-top" data-bc-zoom-bg><span class="bcz-count"></span><button type="button" class="bcz-btn" data-x aria-label="' + esc(L.close) + '"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="18" height="18"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
        '<div class="bcz-stage" data-bc-zoom-bg><button type="button" class="bcz-btn bcz-prev" aria-label="' + esc(L.prev) + '"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" class="bcz-btn bcz-next" aria-label="' + esc(L.next) + '"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="m9 18 6-6-6-6"/></svg></button></div>' +
        '<p class="bcz-cap" data-bc-zoom-bg><span></span></p></div>';
      var stage = $('.bcz-stage', dlg), big = d.createElement('img'), cnt = $('.bcz-count', dlg), cap = $('.bcz-cap span', dlg);
      function show(i) {
        var img = list[i]; if (!img) return;
        if (!big.parentNode) { big.className = 'bcz-img'; big.alt = ''; big.decoding = 'async'; big.draggable = false; stage.insertBefore(big, stage.firstChild); }
        idx = i; zoomed = false; stage.classList.remove('is-zoomed'); big.style.width = '';
        var hi = hiRes(img);
        big.src = img.currentSrc || img.src; big.alt = img.alt || '';
        if (hi && hi !== big.src) { var pre = new Image(); pre.onload = function () { if (list[idx] === img) big.src = hi; }; pre.src = hi; }
        var fc = img.closest('figure'); var c = fc && fc.querySelector('figcaption'); var t = (c && c.textContent.trim()) || (img.alt || '').trim();
        cap.textContent = t;
        cnt.textContent = list.length > 1 ? (i + 1) + ' / ' + list.length : '';
        $('.bcz-prev', dlg).hidden = $('.bcz-next', dlg).hidden = list.length < 2;
      }
      var step = function (k) { if (list.length > 1 && idx >= 0) show((idx + k + list.length) % list.length); };
      var mark = function () { $$('img', article).forEach(function (i) { if (ok(i)) i.style.cursor = 'zoom-in'; }); };
      mark(); w.addEventListener('load', mark);
      article.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var img = e.target.closest && e.target.closest('img');
        if (!img || dlg.contains(img) || !ok(img)) return;
        e.preventDefault();
        list = $$('img', article).filter(function (i) { return !dlg.contains(i) && ok(i); });
        show(Math.max(0, list.indexOf(img)));
        if (!dlg.open) { dlg.showModal(); d.documentElement.style.overflow = 'hidden'; }
      });
      dlg.addEventListener('close', function () { d.documentElement.style.overflow = ''; zoomed = false; });
      dlg.addEventListener('click', function (e) {
        if (e.target.closest('[data-x]')) return dlg.close();
        if (e.target.closest('.bcz-prev')) return step(-1);
        if (e.target.closest('.bcz-next')) return step(1);
        if (e.target === big) {
          if (zoomed) { zoomed = false; stage.classList.remove('is-zoomed'); big.style.width = ''; return; }
          var r = big.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
          var wpx = Math.min(Math.max(2 * r.width, big.naturalWidth), 3 * r.width);
          zoomed = true; stage.classList.add('is-zoomed'); big.style.width = wpx + 'px';
          stage.scrollLeft = fx * stage.scrollWidth - stage.clientWidth / 2; stage.scrollTop = fy * stage.scrollHeight - stage.clientHeight / 2;
          return;
        }
        if (e.target === dlg || e.target.hasAttribute('data-bc-zoom-bg')) dlg.close();
      });
      dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });
      dlg.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = !zoomed && e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
      dlg.addEventListener('touchend', function (e) { var t = sx, r = e.changedTouches[0]; sx = null; if (!t || !r) return; var dx = r.clientX - t.x, dy = r.clientY - t.y; if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1); });
    })();

    /* ---- embedded broker checkers ---- */
    $$('[data-bc-blog="checker"]').forEach(function (root) { if (root.getAttribute('data-locked') !== 'true') initChecker(root); });
  }

  /* ============================================================ checker (Exness / XM / Vantage) */
  function initChecker(root) {
    var broker = root.getAttribute('data-broker');
    var T = {}; try { T = JSON.parse(root.getAttribute('data-i18n') || '{}'); } catch (e) { }
    var out = $('[data-out]', root), seq = 0;
    var money = function (v) { return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var num = function (v, k) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k }); };
    var getJSON = function (r) { return r.json().catch(function () { return null; }); };
    var ERR = broker === 'xm'
      ? { notConfigured: 'errNotConfigured', badInput: 'errInvalid', tooMany: 'errTooMany', unreachable: 'errConn', badResponse: 'errBadResponse', upstreamError: 'errReady' }
      : broker === 'vantage'
        ? { notConfigured: 'errNotConfigured', badInput: 'errEmail', tooMany: 'errTooMany', unreachable: 'errConn', badResponse: 'errBadResponse', upstreamError: 'errLookup' }
        : { notConfigured: 'errNotConfigured', badInput: 'err', tooMany: 'errTooMany', unreachable: 'errConn', badResponse: 'errBadResponse', upstreamError: 'err' };
    var DEF = broker === 'xm' ? 'errReady' : broker === 'vantage' ? 'errLookup' : 'err';
    var errKey = function (j) { var e = isObj(j) ? j.error : null; return typeof e === 'string' && ERR[e] ? ERR[e] : DEF; };
    var CLOSE = '<button type="button" class="bcp-ck-x" data-close aria-label="' + esc(T.close || T.ariaClose || 'Close') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" width="15" height="15" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
    function card(kind, inner, data) {
      out.innerHTML = '<div class="bcp-ck-res bcp-ck-res--' + kind + '" data-kind="' + kind + '"' + (data ? " data-result='" + esc(JSON.stringify(data)) + "'" : '') + '>' + CLOSE + inner + '</div>';
      var r = out.firstChild; if (r && r.scrollIntoView) r.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'nearest' });
    }
    var line = function (icon, text) { return '<p class="bcp-ck-msg"><span aria-hidden="true" class="bcp-ck-ic' + (icon === '✓' ? ' is-ok' : '') + '">' + icon + '</span><span>' + text + '</span></p>'; };
    function error(k, offline) { card('error', line('!', esc(T[k] || T.err || k)) + (offline ? supportHtml() : ''), { error: k }); }
    function warn(k, desc) { card('warn', line('!', esc(T[k] || k)) + (desc ? '<p class="bcp-ck-d">' + esc(T[desc] || '') + '</p>' : ''), { warn: k }); }
    var cta = function (label, href) { return '<a class="bc-cta bcp-ck-cta" href="' + esc(href || (broker === 'exness' ? 'https://one.toexness.com/a/bc1000' : '/' + (document.documentElement.lang.indexOf('vi') === 0 ? 'vi' : 'en') + '/go/' + broker)) + '" target="_blank" rel="nofollow noopener"><span>' + esc(label) + '</span></a>'; };
    out.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) { seq++; out.innerHTML = ''; } });
    function busy(btn, on) {
      if (!btn) return;
      btn.disabled = on; out.setAttribute('aria-busy', String(on));
      var sp = $('span', btn); if (!sp) return;
      if (on) { btn._l = sp.textContent; sp.textContent = T.checking || '…'; } else if (btn._l) sp.textContent = btn._l;
    }
    // fetch failed / non-JSON (static hosting, no backend): source shows its generic error; we add the chat channels
    function run(btn, fn) {
      var my = ++seq; busy(btn, true);
      return fn(my).catch(function () { if (my === seq) error(broker === 'exness' ? 'err' : 'errConn', true); }).then(function () { if (my === seq) busy(btn, false); });
    }

    if (broker === 'xm' || broker === 'vantage') {
      var input = $(broker === 'xm' ? '[data-f="id"]' : '[data-f="email"]', root), btn0 = $('[data-act="lookup"]', root);
      var profiles = [{ id: 2, label: 'IB2' }];
      if (broker === 'xm') fetch('/api/checkers/xm/profiles', { cache: 'no-store' }).then(getJSON).then(function (j) {
        var p = isObj(j) && Array.isArray(j.profiles) ? j.profiles.filter(function (x) { return isObj(x) && Math.trunc(Number(x.id)) === 2; }).map(function (x) { return { id: 2, label: x.label || 'IB2' }; }) : [];
        if (p.length) profiles = p;
      }).catch(function () { });
      var lookup = function () {
        var v = (input.value || '').trim();
        if (!v) return error('errEmpty');
        if (broker === 'xm' && !/^\d{4,12}$/.test(v)) return error('errInvalid');
        if (broker === 'vantage' && !(v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))) return error('errEmail');
        run(btn0, function (my) {
          if (broker === 'xm') {
            return Promise.all(profiles.map(function (p) {
              return fetch('/api/checkers/xm/check?' + new URLSearchParams({ id: v, profile: String(p.id) }), { cache: 'no-store' })
                .then(function (r) { return getJSON(r).then(function (b) { return { ok: r.ok, body: b }; }); }).catch(function () { return { ok: false, body: null, net: true }; });
            })).then(function (rs) {
              if (my !== seq) return;
              if (rs.every(function (r) { return !r.ok; })) { var off = rs.every(function (r) { return r.net || r.body == null; }); return error(off ? 'errConn' : errKey(rs[0].body), off); }
              var synced = rs.filter(function (r) { return r.ok && isObj(r.body) && r.body.synced; });
              if (!synced.length) return error('errReady');
              var found = synced.filter(function (r) { return r.body.found; });
              if (!found.length) return card('notFound', line('!', esc(T.notFound)) + '<p class="bcp-ck-d">' + esc(v) + ' ' + esc(T.notFoundSub) + '</p>' + cta(htmlLang === 'en' ? 'Open an XM account' : 'Mở tài khoản XM'));
              var tr = isObj(found[0].body.trader) ? found[0].body.trader : {};
              card('found', line('✓', esc(T.found)) + '<dl class="bcp-ck-dl">' + (tr.registrationDate ? '<dt>' + esc(T.regDate) + '</dt><dd>' + esc(tr.registrationDate) + '</dd>' : '') + (tr.accountType ? '<dt>' + esc(T.accType) + '</dt><dd>' + esc(tr.accountType) + '</dd>' : '') + '</dl><p class="bcp-ck-d">' + esc(T.shareNote) + '</p>', { found: true });
            });
          }
          return fetch('/api/checkers/vantage/lookup?' + new URLSearchParams({ q: v }), { cache: 'no-store' }).then(function (r) {
            return getJSON(r).then(function (j) {
              if (my !== seq) return;
              if (j == null) return error('errConn', true);
              if (!r.ok) return error(errKey(j));
              var accs = Array.isArray(j.accounts) ? j.accounts.filter(isObj) : [];
              var tot = isObj(j.totals) ? j.totals : {};
              if (!accs.length && !Number(tot.rebate)) return card('notFound', line('!', esc(T.notFound)) + '<p class="bcp-ck-d">' + esc(T.notFoundDesc) + '</p>' + cta(T.ctaGuide, '/' + htmlLang + '/broker/vantage'));
              card('found', line('✓', esc(T.found)) + '<dl class="bcp-ck-dl"><dt>' + esc(T.accounts) + '</dt><dd>' + accs.map(function (a) { return esc(a.mt5_account || ''); }).join(', ') + '</dd><dt>' + esc(T.totalLabel) + '</dt><dd>' + money(Number(tot.rebate) || 0) + '</dd></dl>', { found: true });
            });
          });
        });
      };
      btn0.addEventListener('click', lookup);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); lookup(); } });
      return;
    }

    // ---- Exness: tabs Máy Tính / Check BackComTrader / Check Email / Báo Cáo
    var tabs = $$('[role=tab]', root), panels = $$('[role=tabpanel]', root);
    function selectTab(k, focus) {
      tabs.forEach(function (t) { var on = t.getAttribute('data-tab') === k; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.classList.toggle('is-on', on); if (on && focus) t.focus(); });
      panels.forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== k; });
      seq++; out.innerHTML = '';
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { selectTab(t.getAttribute('data-tab')); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
        if (j >= 0) { e.preventDefault(); selectTab(tabs[j].getAttribute('data-tab'), true); }
      });
    });
    var f = function (k) { return $('[data-f="' + k + '"]', root); };
    var CAT = { metals: 'catMetals', oil: 'catOil', crypto: 'catCrypto', forex: 'catForex', indices: 'catIndices', stocks: 'catStocks' };
    // instruments from GET /api/checkers/exness/symbols replace the defaults (first symbol selected)
    fetch('/api/checkers/exness/symbols').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var groups = isObj(j) && Array.isArray(j.groups) ? j.groups.filter(function (g) { return isObj(g) && typeof g.key === 'string' && g.key && Array.isArray(g.symbols); }).map(function (g) { return { key: g.key, symbols: g.symbols.filter(function (s) { return typeof s === 'string' && s; }) }; }).filter(function (g) { return g.symbols.length; }) : [];
      if (!groups.length) return;
      var sel = f('symbol');
      sel.innerHTML = groups.map(function (g) { return '<optgroup label="' + esc(T[CAT[g.key]] || g.key) + '">' + g.symbols.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') + '</optgroup>'; }).join('');
      sel.value = groups[0].symbols[0];
    }).catch(function () { });

    var TIERS = ['common', 'common advanced', 'bronze', 'silver', 'gold'], TOP = 'brilliant';
    $('[data-act="calc"]', root).addEventListener('click', function () {
      var btn = this, lots = parseFloat(f('lots').value) || 0, type = f('type').value, sym = f('symbol').value;
      if (lots <= 0) return warn('errLots');
      run(btn, function (my) {
        return fetch('/api/checkers/exness/calc?' + new URLSearchParams({ type: type, symbol: sym }), { cache: 'no-store' }).then(function (r) {
          return r.json().then(function (j) {
            if (my !== seq) return;
            if (!r.ok) return error(errKey(j));
            var m = isObj(j) && isObj(j.multipliers) ? j.multipliers : null;
            if (!m) return error('errBadResponse');
            if (typeof m[TOP] !== 'number') return error('tierMissing');
            var rate = m[TOP], others = TIERS.filter(function (k) { return typeof m[k] === 'number'; }).map(function (k) { return m[k]; });
            var oMin = others.length ? Math.min.apply(null, others) : rate, oMax = others.length ? Math.max.apply(null, others) : rate;
            var c = { rate: rate, total: rate * lots, otherMin: oMin, otherMax: oMax, otherMinTotal: oMin * lots, otherMaxTotal: oMax * lots, gain: (rate - oMin) * lots, pct: oMin > 0 ? Math.round((rate / oMin - 1) * 100) : 0 };
            card('calc', '<p class="bcp-ck-k">' + (T.calcYouGet || '') + '</p><p class="bcp-ck-sub">' + esc(fill(T.calcSub, { 0: lots, 1: sym, 2: type, 3: money(c.rate) })) + '</p>' +
              '<div class="bcp-ck-boxes"><div class="bcp-ck-box is-top"><span class="bcp-ck-bl">BackComTrader</span><span class="bcp-ck-bv" data-k="total">' + money(c.total) + '</span><span class="bcp-ck-bt">' + esc(T.calcHighest) + '</span></div>' +
              '<div class="bcp-ck-box"><span class="bcp-ck-bl">' + esc(T.calcOthers) + '</span><span class="bcp-ck-bv" data-k="others">' + (c.otherMin === c.otherMax ? money(c.otherMinTotal) : money(c.otherMinTotal) + ' – ' + money(c.otherMaxTotal)) + '</span><span class="bcp-ck-bt">' + esc(T.calcVaries) + '</span></div></div>' +
              (c.gain > 0 ? '<p class="bcp-ck-gap" data-k="gap">' + fill(T.calcGap, { 0: money(c.gain), 1: c.pct }) + '</p>' : '') + cta(T.calcCta), c);
          });
        });
      });
    });
    $('[data-act="backcom"]', root).addEventListener('click', function () {
      var btn = this, acc = (f('account').value || '').trim();
      if (!/^\d{6,}$/.test(acc)) return warn('errAccount');
      run(btn, function (my) {
        var qs = new URLSearchParams({ account: acc });
        return fetch('/api/checkers/exness/backcom?' + qs, { cache: 'no-store' }).then(function (r) {
          return r.json().then(function (j) {
            if (my !== seq) return;
            if (!r.ok) return error(errKey(j));
            if (!isObj(j) || j.linked !== true) return card('notLinked', line('!', esc(T.notLinked)) + '<p class="bcp-ck-d">' + esc(fill(T.notLinkedDesc, { 0: acc })) + '</p>' + cta(T.ctaRegister), { linked: false });
            var fb = isObj(j.fallback) ? j.fallback : {};
            var get = function (u) { return fetch(u + '?' + qs, { cache: 'no-store' }).then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; }); };
            return Promise.all([get('/api/checkers/exness/rewards'), get('/api/checkers/exness/rewards-daily')]).then(function (res) {
              if (my !== seq) return;
              var rw = isObj(res[0]) && isObj(res[0].rewards) ? res[0].rewards : null;
              var total = rw ? Number(rw.total) || 0 : Number(fb.processedRebateUsd != null ? fb.processedRebateUsd : fb.rewardUsd) || 0;
              var lotsT = rw ? Number(rw.totalLots) || 0 : Number(fb.volumeLots) || 0;
              var lp = rw && isObj(rw.lastPayment) && typeof rw.lastPayment.amount === 'number' ? rw.lastPayment : null;
              var pend = rw && isObj(rw.pending) ? rw.pending : { volumeLots: 0, countOrders: 0 };
              var hasP = Number(pend.volumeLots) > 0 || Number(pend.countOrders) > 0;
              card('linked', line('✓', esc(fill(T.linked, { 0: acc }))) + '<div class="bcp-ck-boxes"><div class="bcp-ck-box is-top"><span class="bcp-ck-bl">' + esc(T.totalLabel) + '</span><span class="bcp-ck-bv">' + money(total) + '</span><span class="bcp-ck-bt">' + esc(fill(T.totalSub, { 0: num(lotsT, 2) })) + '</span></div>' +
                (lp ? '<div class="bcp-ck-box"><span class="bcp-ck-bl">' + esc(T.lastPayment) + '</span><span class="bcp-ck-bv">' + money(lp.amount) + '</span><span class="bcp-ck-bt">' + esc(String(lp.date).slice(0, 10)) + '</span></div>' : '') + '</div>' +
                '<p class="bcp-ck-d"><b>' + esc(T.pendingLabel) + ':</b> ' + esc(hasP ? fill(T.pendingText, { 0: num(pend.volumeLots, 2), 1: num(pend.countOrders, 0) }) : T.pendingEmpty) + '</p>', { linked: true, total: total, totalLots: lotsT });
            });
          });
        });
      });
    });
    $('[data-act="email"]', root).addEventListener('click', function () {
      var btn = this, em = (f('email').value || '').trim();
      if (!(em.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))) return warn('errEmail');
      run(btn, function (my) {
        return fetch('/api/checkers/exness/email', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em }) }).then(function (r) {
          return r.json().then(function (j) {
            if (my !== seq) return;
            if (!r.ok) return error(errKey(j));
            if (!isObj(j)) return error('errBadResponse');
            var accs = Array.isArray(j.accounts) ? j.accounts.filter(function (a) { return typeof a === 'string'; }) : [];
            if (j.affiliation === true) return card('emailYes', line('✓', esc(T.emailYes)) + '<p class="bcp-ck-d">' + esc(T.emailAccounts) + '</p><p class="bcp-ck-d"><b>' + (accs.length ? accs.map(esc).join(', ') : esc(T.emailNoAccounts)) + '</b></p>', { affiliation: true, accounts: accs });
            card('emailNo', line('!', esc(T.emailNo)) + '<p class="bcp-ck-d">' + esc(T.emailNoDesc) + '</p>' + cta(T.ctaRegister), { affiliation: false });
          });
        });
      });
    });
    // report: presets yest / 7d / tweek / lweek / 30d (default 30d ending today), range <= 30 days, CSV download
    var ymd = function (t) { return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()); };
    function preset(k) {
      var t = new Date(); t.setHours(0, 0, 0, 0); var a = t.getTime(), from, to = new Date(a);
      if (k === 'yest') { from = new Date(a - 864e5); to = from; }
      else if (k === '7d') from = new Date(a - 6 * 864e5);
      else if (k === '30d') from = new Date(a - 29 * 864e5);
      else if (k === 'tweek') from = new Date(a - (t.getDay() + 6) % 7 * 864e5);
      else { from = new Date(a - ((t.getDay() + 6) % 7 + 7) * 864e5); to = new Date(from.getTime() + 6 * 864e5); }
      f('from').value = ymd(from); f('to').value = ymd(to); f('from').max = f('to').max = ymd(t);
      $$('[data-preset]', root).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-preset') === k)); });
    }
    preset('30d');
    $$('[data-preset]', root).forEach(function (b) { b.addEventListener('click', function () { preset(b.getAttribute('data-preset')); }); });
    ['from', 'to'].forEach(function (k) { f(k).addEventListener('input', function () { $$('[data-preset]', root).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); }); });
    $('[data-act="report"]', root).addEventListener('click', function () {
      var btn = this, acc = (f('rep-acc').value || '').trim(), from = f('from').value, to = f('to').value, re = /^\d{4}-\d{2}-\d{2}$/;
      if (!/^\d{6,}$/.test(acc)) return warn('errAccount');
      if (!re.test(from) || !re.test(to) || from > to) return warn('errRange');
      if ((Date.parse(to) - Date.parse(from)) / 864e5 > 30) return warn('errTooWide', 'errTooWideDesc');
      run(btn, function (my) {
        return fetch('/api/checkers/exness/transactions?' + new URLSearchParams({ account: acc, from: from, to: to }), { cache: 'no-store' }).then(function (r) {
          return r.json().then(function (j) {
            if (my !== seq) return;
            if (!r.ok) return error(errKey(j));
            var rows = isObj(j) && Array.isArray(j.rows) ? j.rows.filter(isObj) : [];
            if (!rows.length) return card('noOrders', line('!', esc(T.noOrders)) + '<p class="bcp-ck-d">' + esc(fill(T.noOrdersDesc, { 0: acc, 1: from, 2: to })) + '</p>', { rows: 0 });
            var tot = rows.reduce(function (s, x) { s.reward += Number(x.reward) || 0; s.lots += Number(x.lots) || 0; return s; }, { reward: 0, lots: 0 });
            var shown = rows.slice(0, 60);
            card('report', '<p class="bcp-ck-k">' + esc(T.reportLabel) + ' #' + esc(acc) + '</p><p class="bcp-ck-sub">' + esc(from) + ' → ' + esc(to) + '</p>' +
              '<div class="bcp-ck-boxes"><div class="bcp-ck-box"><span class="bcp-ck-bl">' + esc(T.statOrders) + '</span><span class="bcp-ck-bv">' + num(rows.length, 0) + '</span></div><div class="bcp-ck-box is-top"><span class="bcp-ck-bl">' + esc(T.statReward) + '</span><span class="bcp-ck-bv">' + money(tot.reward) + '</span></div><div class="bcp-ck-box"><span class="bcp-ck-bl">' + esc(T.chVolume) + '</span><span class="bcp-ck-bv">' + num(tot.lots, 2) + '</span></div></div>' +
              '<div class="bcp-ck-tw"><table><thead><tr><th>' + esc(T.colCloseDate) + '</th><th>Symbol</th><th>Lots</th><th>' + esc(T.chReward) + '</th></tr></thead><tbody>' + shown.map(function (x) { return '<tr><td>' + esc(String(x.close || x.date || '').slice(0, 10)) + '</td><td>' + esc(x.symbol || '') + '</td><td>' + num(x.lots, 4) + '</td><td>' + money(Number(x.reward) || 0) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
              (rows.length > shown.length ? '<p class="bcp-ck-d">' + esc(fill(T.tableNote, { 0: shown.length, 1: num(rows.length, 0) })) + '</p>' : '') +
              '<button type="button" class="bcp-ck-csv" data-csv>' + esc(fill(T.csvButton, { 0: num(rows.length, 0) })) + '</button>', { rows: rows.length });
            var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
            $('[data-csv]', out).addEventListener('click', function () {
              var lines = [[T.colCloseDate, 'Order ID', 'Symbol', T.colAccountType, 'Lots', T.colVolumeMlnUsd, T.colRewardUsd].join(',')];
              rows.forEach(function (x) { lines.push([x.close || x.date, x.orderId, x.symbol, x.type, x.lots, x.volumeMlnUsd, x.reward].map(q).join(',')); });
              var url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })), a = d.createElement('a');
              a.href = url; a.download = 'bao-cao-lenh-' + acc + '-' + from + '_' + to + '.csv'; d.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            });
          });
        });
      });
    });
    ['account', 'rep-acc', 'email'].forEach(function (k) {
      var el = f(k), act = k === 'email' ? 'email' : k === 'account' ? 'backcom' : 'report';
      if (el) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('[data-act="' + act + '"]', root).click(); } });
    });
  }

  /* ============================================================ shared: AdLabel tooltip + ExnessAdBanner variant */
  $$('[data-adtip]').forEach(function (box) {
    var btn = $('button', box), tip = $('[role=tooltip]', box), ptype = '';
    var set = function (v) { tip.hidden = !v; btn.setAttribute('aria-expanded', String(v)); };
    btn.addEventListener('pointerdown', function (e) { ptype = e.pointerType; });
    btn.addEventListener('click', function () { var p = ptype; ptype = ''; set(p === 'touch' || p === 'pen' ? tip.hidden : true); });
    btn.addEventListener('mouseenter', function () { if (ptype !== 'touch' && ptype !== 'pen') set(true); });
    btn.addEventListener('focus', function () { try { if (btn.matches(':focus-visible')) set(true); } catch (e) { } });
    btn.addEventListener('blur', function () { set(false); });
    box.addEventListener('mouseleave', function () { set(false); });
    d.addEventListener('pointerdown', function (e) { if (!box.contains(e.target)) set(false); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  });
  (function () {
    var v = ['a', 'b', 'c', 'd'][Math.floor(Math.random() * 4)];
    $$('a.bcx-ad').forEach(function (a) {
      var img = $('[data-ad-img]', a), lang = a.getAttribute('data-ad-lang') || 'vi';
      if (img) img.src = '/assets/img/blog/ad-exness-' + v + '-' + lang + '.webp';
      var h = a.getAttribute('href') || '';
      if (h.indexOf('utm_medium=') >= 0) a.setAttribute('href', h + '&utm_content=ad-' + v);
      a.setAttribute('data-track-id', (a.getAttribute('data-track-id') || '') + '_' + v);
    });
  })();

  /* ============================================================ v3: hero scene parallax (docs/brand/LAYOUT-V3.md §8)
     pointer offset x depth (<= 12 px) + scroll x 0.08, rAF-throttled, transform only; off for reduced motion / coarse pointers */
  (function () {
    var scene = $('[data-v3-parallax]');
    if (!scene || reduced() || (w.matchMedia && w.matchMedia('(pointer: coarse)').matches)) return;
    var layers = $$('[data-v3-depth]', scene), px = 0, py = 0, raf = 0;
    function paint() {
      raf = 0;
      var sy = Math.min(w.scrollY, 900) * 0.08;
      layers.forEach(function (l) { var k = Number(l.getAttribute('data-v3-depth')) || 1; l.style.transform = 'translate3d(' + (px * 12 * k / 1.6).toFixed(1) + 'px,' + (py * 12 * k / 1.6 - sy * k).toFixed(1) + 'px,0)'; });
    }
    var req = function () { if (!raf) raf = requestAnimationFrame(paint); };
    w.addEventListener('pointermove', function (e) { px = e.clientX / w.innerWidth - 0.5; py = e.clientY / w.innerHeight - 0.5; req(); }, { passive: true });
    w.addEventListener('scroll', req, { passive: true });
  })();

  /* ============================================================ v3: related-posts carousel (prev / next by one card) */
  $$('[data-rel-carousel]').forEach(function (box) {
    var track = $('.bcp-rel-grid', box), prev = $('[data-rel-prev]', box), next = $('[data-rel-next]', box);
    if (!track || !prev || !next) return;
    var upd = function () {
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2; next.disabled = track.scrollLeft >= max;
      box.classList.toggle('is-static', max <= 0);
    };
    var go = function (dir) { var c = track.firstElementChild, step = c ? c.getBoundingClientRect().width + 20 : track.clientWidth * 0.8; track.scrollBy({ left: dir * step, behavior: reduced() ? 'auto' : 'smooth' }); };
    prev.addEventListener('click', function () { go(-1); }); next.addEventListener('click', function () { go(1); });
    track.addEventListener('scroll', upd, { passive: true }); w.addEventListener('resize', upd, { passive: true }); upd();
  });

  /* ============================================================ archive: search / ?pg= / ?thi-truong= */
  var editorialTopic = d.querySelector('[data-editor-topic]');
  if (editorialTopic) {
    var editorSearch = editorialTopic.querySelector('[data-editor-search]');
    var editorSort = editorialTopic.querySelector('[data-editor-sort]');
    var editorPlatform = editorialTopic.querySelector('[data-editor-platform]');
    var editorGroup = editorialTopic.querySelector('select[data-editor-group]');
    var editorCount = editorialTopic.querySelector('[data-editor-count]');
    var editorResults = editorialTopic.querySelector('[data-editor-results]');
    var editorEmpty = editorialTopic.querySelector('[data-editor-empty]');
    var guides = Array.from(editorResults.querySelectorAll('[data-editor-item]')).map(function (el) {
      return { el: el, text: fold(el.dataset.editorText), date: el.dataset.editorDate, group: el.dataset.editorGroup };
    });
    var filterGuides = function () {
      var terms = fold(editorSearch.value).trim().split(/\s+/);
      var ordered = editorSort.value === 'recent'
        ? guides.slice().sort(function (a, b) { return b.date.localeCompare(a.date); })
        : guides;
      var platform = editorPlatform ? editorPlatform.value : '';
      var group = editorGroup ? editorGroup.value : '';
      var count = 0;
      ordered.forEach(function (guide) {
        var matches = (!platform || guide.text.includes(platform)) && (!group || guide.group === group);
        guide.el.hidden = !matches || !terms.every(function (term) { return guide.text.includes(term); });
        if (!guide.el.hidden) count++;
        editorResults.appendChild(guide.el);
      });
      editorEmpty.hidden = count > 0;
      if (editorCount) editorCount.textContent = count + ' bài';
    };
    editorialTopic.querySelector('[data-editor-controls]').hidden = false;
    editorSearch.addEventListener('input', filterGuides);
    editorSort.addEventListener('change', filterGuides);
    if (editorPlatform) editorPlatform.addEventListener('change', filterGuides);
    if (editorGroup) editorGroup.addEventListener('change', filterGuides);
    filterGuides();
  }

  var bootEl = d.getElementById('bcb-boot');
  if (!bootEl) return;
  var B; try { B = JSON.parse(bootEl.textContent); } catch (e) { return; }
  var lang = B.lang, T2 = B.t || {};
  var qs = new URLSearchParams(location.search);
  var q = (qs.get('q') || '').trim();
  var pg = parseInt(qs.get('pg') || '', 10); if (!(pg >= 1)) pg = 1;
  var mkt = (qs.get('thi-truong') || '').trim().toLowerCase();
  if (mkt !== 'forex' && mkt !== 'crypto') mkt = '';
  $$('[data-blog-search] input[name=q]').forEach(function (i) { if (B.kind === 'index') i.value = q; });
  var needs = (B.kind === 'index' && (q || pg > 1)) || (B.kind === 'cat' && mkt && B.group === 'topic');
  if (!needs) return;

  // docs/DECISIONS.md "Main domain" (2026-12-02): canonical URLs use https://backcomtrader.vn, the same origin the static
  // pages get from src/lib/seo.mjs (the client used to rewrite ?pg=N canonicals to backcom.io)
  var ORIGIN = 'https://backcomtrader.vn';
  function setCanonical(path) {
    var abs = ORIGIN + path, c = $('link[rel=canonical]'), hv = $('link[rel=alternate][hreflang="' + lang + '"]'), og = $('meta[property="og:url"]');
    if (c) c.href = abs; if (hv) hv.href = abs; if (og) og.content = abs;
  }
  // out-of-range page -> the site's 404 page (HTTP 404 on the source): noindex, no canonical
  function notFound() {
    d.documentElement.style.visibility = 'hidden';
    var paint = function (html) {
      html = html.replace(/<link[^>]+rel="canonical"[^>]*>/gi, '').replace(/<link[^>]+hreflang="[^"]*"[^>]*>/gi, '');
      if (!/name="robots"/.test(html)) html = html.replace(/<head>/i, '<head><meta name="robots" content="noindex">');
      d.open(); d.write(html); d.close();
    };
    fetch(lang === 'en' ? '/en/404.html' : '/404.html').then(function (r) { if (!r.ok && r.status !== 404) throw 0; return r.text(); }).then(paint).catch(function () {
      d.documentElement.style.visibility = '';
      var c = $('link[rel=canonical]'); if (c) c.remove();
      var m = d.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; d.head.appendChild(m);
      var main = $('main'); if (main) main.innerHTML = '<div class="bcb-wrap"><h1 class="bcb-h1">' + esc(T2.notFound || 'Not found') + '</h1></div>';
      d.title = T2.notFound || d.title;
    });
  }

  var grid = $('[data-grid]'), pagerBox = $('[data-pager]'), feat = $('[data-feat]'), title = $('[data-list-title]'), plabel = $('[data-page-label]');
  if (grid) grid.classList.add('is-loading');
  function fold(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  var fmt = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; };
  var CLOCK = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="bcp-ic14"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var ARROW = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="bcp-ic16"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
  function imgAttrs(p, sizes) { return p.ic && p.i && p.ic !== p.i ? 'src="' + esc(p.i) + '" srcset="' + esc(p.ic) + ' 480w, ' + esc(p.i) + ' 1920w" sizes="' + esc(sizes) + '"' : 'src="' + esc(p.i || p.ic) + '"'; }
  function spans(n) {
    var o = []; for (var i = 0; i < n; i++) o.push(2);
    if (n % 3 === 2) { o[0] = 3; o[1] = 3; } else if (n % 3 === 1) { if (n >= 4) { o[0] = o[1] = o[2] = o[3] = 3; } else o[0] = 6; }
    return o.map(function (x, i) { return 'bcx-x' + x + (i === 0 && n % 2 === 1 ? ' bcx-sm2' : ''); });
  }
  function catHtml(C, p, cls) { var c = B.kind === 'cat' ? null : C[p.c]; return c ? '<span class="' + cls + '"><span aria-hidden="true" class="bcx-dot" style="background:' + esc(c.d) + '"></span>' + esc(c.l) + '</span>' : ''; }
  function gridCard(C, p, cls) {
    var ch = catHtml(C, p, 'bcx-card-cat');
    var href = p.u || '/' + lang + '/' + p.s;
    return '<a href="' + esc(href) + '" class="bcx-card bcx-card--grid bc-spot ' + cls + '"><img ' + imgAttrs(p, 'auto, (max-width:639px) 112px, (max-width:1023px) calc(50vw - 34px), 418px') + ' alt="' + esc(p.a || p.t) + '" width="1920" height="1080" loading="lazy" fetchpriority="low" decoding="async" class="bcx-card-img">' +
      '<span class="bcx-card-body"><span class="bcx-card-meta">' + (ch ? ch + '<span aria-hidden="true">·</span>' : '') + '<span>' + fmt(p.d) + '</span></span><h3 class="bcx-card-title">' + esc(p.t) + '</h3><p class="bcx-card-ex">' + esc(p.e) + '</p><span class="bcx-card-min">' + CLOCK + p.m + ' ' + esc(T2.minRead) + '</span></span><span aria-hidden="true" class="bcx-card-go">' + ARROW + '</span></a>';
  }
  // v3 lead story (same markup as src/pages/blog/_listing.mjs featCard)
  function featCard(p, pill) {
    return '<a href="/' + lang + '/' + esc(p.s) + '" class="bcb-feat bc-spot"><span class="bcb-feat-img"><img ' + imgAttrs(p, '(max-width:1023px) calc(100vw - 72px), 760px') + ' alt="' + esc(p.a || p.t) + '" width="1920" height="1080" decoding="async"></span><span class="bcb-feat-body"><span class="bcb-feat-meta"><span class="bcb-pill">' + esc(pill) + '</span><span>' + fmt(p.d) + '</span><span aria-hidden="true">•</span><span>' + p.m + ' ' + esc(T2.minRead) + '</span></span><h3 class="bcb-feat-title">' + esc(p.t) + '</h3><p class="bcb-feat-ex">' + esc(p.e2) + '</p>' + (T2.read ? '<span class="bcb-feat-go">' + esc(T2.read) + ARROW + '</span>' : '') + '</span></a>';
  }
  function rowCard(C, p) {
    return '<a href="/' + lang + '/' + esc(p.s) + '" class="bcb-row"><img ' + imgAttrs(p, 'auto, (max-width:639px) 112px, 128px') + ' alt="' + esc(p.a || p.t) + '" width="1920" height="1080" loading="lazy" fetchpriority="low" decoding="async"><span class="bcb-row-body">' + catHtml(C, p, 'bcb-row-cat') + '<h3 class="bcb-row-title">' + esc(p.t) + '</h3><span class="bcb-row-ex">' + esc(p.e) + '</span><span class="bcb-row-date">' + fmt(p.d) + ' · ' + p.m + ' ' + esc(T2.minRead) + '</span></span></a>';
  }
  function pager(cur, total, href, nofollow) {
    if (total <= 1) return '';
    var rel = nofollow ? ' rel="nofollow"' : '';
    var set = {}; [1, total, cur - 2, cur - 1, cur, cur + 1, cur + 2].forEach(function (n) { if (n >= 1 && n <= total) set[n] = 1; });
    if (cur <= 3) [1, 2, 3].forEach(function (n) { if (n <= total) set[n] = 1; });
    var nums = Object.keys(set).map(Number).sort(function (a, b) { return a - b; }), o = [], last = 0;
    nums.forEach(function (n) { if (last && n - last > 1) o.push('<span class="bcb-pg bcb-pg--dots">…</span>'); o.push(n === cur ? '<span aria-current="page" class="bcb-pg is-cur">' + n + '</span>' : '<a class="bcb-pg" href="' + esc(href(n)) + '"' + rel + '>' + n + '</a>'); last = n; });
    return '<nav class="bcb-pager">' + (cur > 1 ? '<a class="bcb-pg" href="' + esc(href(cur - 1)) + '"' + rel + '>‹</a>' : '') + o.join('') + (cur < total ? '<a class="bcb-pg" href="' + esc(href(cur + 1)) + '"' + rel + '>›</a>' : '') + '</nav>';
  }
  // v3 numbered heads: once the lead story section is gone (?pg=N, ?q=), the feed becomes section 01
  function renumber() { var n = $('.bcb-main .v3-kicker__n'); if (n && feat && !feat.innerHTML.trim()) n.textContent = '01 /'; }
  function paintGrid(C, list) {
    renumber();
    var sp = spans(list.length);
    grid.innerHTML = list.map(function (p, i) { return gridCard(C, p, sp[i]); }).join('');
    grid.classList.remove('is-loading');
  }
  var getJ = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var jobs = [getJ('/' + lang + '/blog/posts.json')];
  if (B.kind === 'index' && q) jobs.push(getJ('/' + lang + '/blog/search.json'));
  Promise.all(jobs).then(function (res) {
    var data = res[0], C = data.cats || {}, P = data.posts || [];
    if (B.kind === 'index' && q) return runSearch(C, P, res[1]);
    if (B.kind === 'index') return renderIndexPage(C, P);
    return renderCatFiltered(C, P);
  }).catch(function () { if (grid) grid.classList.remove('is-loading'); });

  function renderIndexPage(C, P) {
    var per = B.per, total = Math.max(1, Math.ceil(P.length / per));
    if (pg > total) return notFound();
    var list = P.slice((pg - 1) * per, pg * per);
    if (feat) feat.innerHTML = '';
    if (title) title.textContent = T2.all || T2.latest;
    if (plabel) plabel.textContent = (T2.pageTpl || '').replace('{n}', pg).replace('{t}', total);
    paintGrid(C, list);
    pagerBox.innerHTML = pager(pg, total, function (n) { return n === 1 ? B.base : B.base + '?pg=' + n; });
    setCanonical(B.base + '?pg=' + pg);
  }

  // Search (source: server-side ?q=): trimmed, case- and diacritics-insensitive, whitespace-separated terms ANDed in any
  // order, matched in the title or the content; title matches first, each group by publish date (newest first).
  // Unlike the source (index frozen at 2026-10-02) every post is searchable.
  function runSearch(C, P, S) {
    var terms = fold(q).split(/\s+/).filter(Boolean);
    var has = function (h) { for (var i = 0; i < terms.length; i++) if (h.indexOf(terms[i]) < 0) return false; return true; };
    var bySlug = {}; P.forEach(function (p, i) { bySlug[p.s] = { p: p, i: i }; });
    var inTitle = [], other = [];
    ((S && S.posts) || []).forEach(function (row) {
      var hit = bySlug[row[0]]; if (!hit) return;
      if (has(row[1])) inTitle.push(hit); else if (has(row[1] + ' ' + row[2])) other.push(hit);
    });
    var newSearch = d.getElementById('bct-editorial-search');
    if (newSearch) {
      JSON.parse(newSearch.textContent).forEach(function (post, index) {
        (post.titleMatch ? inTitle : other).push({ p: post, i: P.length + index });
      });
    }
    var byDate = function (a, b) { return a.p.d < b.p.d ? 1 : a.p.d > b.p.d ? -1 : a.i - b.i; };
    var res = inTitle.sort(byDate).concat(other.sort(byDate)).map(function (x) { return x.p; });
    var per = B.per, total = Math.max(1, Math.ceil(res.length / per));
    if (res.length && pg > total || !res.length && pg > 1) return notFound();
    if (feat) feat.innerHTML = '';
    if (title) title.textContent = T2.results;
    if (plabel) plabel.remove();
    var head = d.createElement('p'); head.className = 'bcb-resulthead'; head.setAttribute('data-result-line', '');
    head.innerHTML = esc(T2.resultsFor) + ' <b>“' + esc(q) + '”</b> — ' + esc((T2.postsTpl || '{n}').replace('{n}', res.length));
    grid.parentNode.insertBefore(head, grid);
    if (pg > 1) setCanonical(B.base + '?pg=' + pg);
    if (!res.length) { renumber(); var em = d.createElement('p'); em.className = 'bcb-empty'; em.textContent = T2.empty; grid.replaceWith(em); pagerBox.innerHTML = ''; return; }
    paintGrid(C, res.slice((pg - 1) * per, pg * per));
    pagerBox.innerHTML = pager(pg, total, function (n) { return B.base + '?q=' + encodeURIComponent(q) + (n > 1 ? '&pg=' + n : ''); }, true);
    d.title = '“' + q + '” – ' + d.title;
  }

  // ?thi-truong=forex|crypto on topic categories; pagination keeps the filter on /page/N paths
  function renderCatFiltered(C, P) {
    var list = P.filter(function (p) { return p.k.indexOf(B.cat) >= 0 && p.k.indexOf(mkt) >= 0; });
    var per = B.per, total = Math.max(1, Math.ceil(list.length / per)), cur = B.page || 1;
    if (cur > total) return notFound();
    var slice = list.slice((cur - 1) * per, cur * per);
    var f = slice[0], rows = slice.slice(1, 4), rest = slice.slice(4);
    if (feat) {
      var sideTitle = feat.querySelector('.bcb-side-h'), kick = feat.querySelector('.bcb-kicker');
      feat.innerHTML = f ? (kick ? kick.outerHTML : '') + '<div class="bcb-featrow">' + featCard(f, cur === 1 ? T2.latest : fmt(f.d)) + (rows.length ? '<section class="bcb-side-list"><div class="bcb-side-head">' + (T2.picks ? '<span class="bcb-side-k">' + esc(T2.picks) + '</span>' : '') + '<h2 class="bcb-side-h">' + (sideTitle ? esc(sideTitle.textContent) : '') + '</h2></div><div class="bcb-rows">' + rows.map(function (p) { return rowCard(C, p); }).join('') + '</div></section>' : '') + '</div>' : '';
    }
    if (plabel) plabel.textContent = (T2.pageTpl || '').replace('{n}', cur).replace('{t}', total);
    paintGrid(C, rest);
    pagerBox.innerHTML = pager(cur, total, function (n) { return (n === 1 ? B.base : B.base + '/page/' + n) + '?thi-truong=' + mkt; }, true);
    var cnt = $('[data-stat-count]'); if (cnt) cnt.textContent = (T2.postsTpl || '{n}').replace('{n}', list.length);
    $$('[data-mkt]').forEach(function (a) { var on = a.getAttribute('data-mkt') === mkt; a.classList.toggle('is-cur', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
})();
