/* T4-tools: "Market right now" card on /tools — port of backcom.io MarketNow (module 42984).
   Sessions from tools-fxcore.js (refresh every 30 s); next high-impact event = first future "high" row of the next 7 days
   Source: the live calendar /data/econ/econcal.{lang}.json (server/integrations/hub-econ.mjs; contract in src/api/tools.md), static copy as fallback.
   Offline fallback: the build-time calendar snapshot when no backend answers; the error copy only when both fail. */
(function () {
  'use strict';
  var FX = window.BCFX;
  var T = {
    vi: { open: 'Đang mở', closed: 'Đóng', next: function (n, t) { return 'Phiên kế tiếp: ' + n + ' mở sau ' + t; }, allOpen: 'Cả 4 phiên đang mở',
      weekend: function (n, t) { return 'Thị trường nghỉ cuối tuần · ' + n + ' mở sau ' + t; }, hm: function (h, m) { return h > 0 ? h + ' giờ ' + m + ' phút' : m + ' phút'; },
      none: 'Chưa có tin tác động cao trong 7 ngày tới', err: 'Mở Lịch Kinh Tế để xem tin sắp tới', forecast: 'Dự báo', previous: 'Kỳ trước' },
    en: { open: 'Open', closed: 'Closed', next: function (n, t) { return 'Next: ' + n + ' opens in ' + t; }, allOpen: 'All 4 sessions are open',
      weekend: function (n, t) { return 'Closed for the weekend · ' + n + ' opens in ' + t; }, hm: function (h, m) { return h > 0 ? h + 'h ' + m + 'm' : m + 'm'; },
      none: 'No high-impact events in the next 7 days', err: 'Open the Economic Calendar for upcoming events', forecast: 'Forecast', previous: 'Previous' },
  };
  // a translated language: the same strings from the page config (ui-tools.json js.hub.*), {n} {t} {h} {m} placeholders
  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }
  function fromDict(x) {
    return { open: x.open, closed: x.closed, allOpen: x.allOpen, none: x.none, err: x.err, forecast: x.forecast, previous: x.previous,
      next: function (n, t) { return fill(x.next, { n: n, t: t }); }, weekend: function (n, t) { return fill(x.weekend, { n: n, t: t }); },
      hm: function (h, m) { return h > 0 ? fill(x.hm, { h: h, m: m }) : fill(x.hmM, { m: m }); } };
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function ymd(ms) { return new Date(ms + 252e5).toISOString().slice(0, 10); }
  function boot() {
    var el = document.querySelector('[data-mn-root]');
    if (!el || !FX) return;
    var cfg = JSON.parse(document.getElementById('mn-config').textContent), vi = cfg.lang === 'vi', w = cfg.x ? fromDict(cfg.x) : T[vi ? 'vi' : 'en'];
    var tz = vi ? 'Asia/Ho_Chi_Minh' : (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    var mk = FX.majors(), news = { kind: 'loading' };
    function name(m) { return FX.marketName(m, cfg.lang, cfg.x && cfg.x.market); }
    function render() {
      var now = 3e4 * Math.floor(Date.now() / 3e4);
      el.querySelector('[data-mn=clock]').textContent = FX.clock(now, tz, true);
      var states = mk.map(function (m) { return { m: m, s: FX.state(m, now) }; });
      el.querySelector('[data-mn=sessions]').innerHTML = states.map(function (x) {
        var on = x.s.open === true, win = x.s.window;
        return '<span class="mn-s' + (on ? ' is-on' : '') + '"><span class="mn-s-n">' + esc(name(x.m)) + '</span><span class="mn-s-h">' + (win ? FX.clock(win.open, tz, true) + '–' + FX.clock(win.close, tz, true) : '--:--–--:--') + '</span><span class="mn-s-st">' + esc(on ? w.open : w.closed) + '</span></span>';
      }).join('');
      var hm = function (ts) { var mins = Math.max(0, Math.round((ts - now) / 6e4)); return w.hm(Math.floor(mins / 60), mins % 60); };
      var nx = states.filter(function (x) { return !x.s.open && x.s.until !== null; }).sort(function (a, b) { return a.s.until - b.s.until; })[0];
      el.querySelector('[data-mn=next]').textContent = FX.weekendClosed(now) && nx ? w.weekend(name(nx.m), hm(nx.s.until)) : nx ? w.next(name(nx.m), hm(nx.s.until)) : w.allOpen;
      var box = el.querySelector('[data-mn=news]');
      if (news.kind === 'ok' && news.ev) {
        var ev = news.ev, parts = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone: tz }).formatToParts(ev.ts);
        var dd = (parts.find(function (p) { return p.type === 'day'; }) || {}).value, mm = (parts.find(function (p) { return p.type === 'month'; }) || {}).value;
        box.innerHTML = '<span class="mn-ev"><span class="mn-ev-n">' + esc(ev.cur + ' · ' + ev.name) + '</span><span class="mn-ev-t">' + dd + '/' + mm + ' · ' + FX.clock(ev.ts, tz, true) + '</span></span>' +
          '<span class="mn-muted">' + (ev.forecast !== '—' ? esc(w.forecast + ' ' + ev.forecast) + ' · ' : '') + esc(w.previous + ' ' + ev.previous) + '</span>';
      } else if (news.kind !== 'loading') box.innerHTML = '<span class="mn-muted">' + esc(news.kind === 'error' ? w.err : w.none) + '</span>';
    }
    function pick(j) {
      var rows = (j.days || []).reduce(function (a, d) { return a.concat(d.rows || []); }, []), now = Date.now(), lim = now + 6048e5;
      var a = rows.filter(function (r) { return r.imp === 'high' && Date.parse(r.iso || '') > now && Date.parse(r.iso || '') <= lim; })
        .sort(function (x, y) { return Date.parse(x.iso) - Date.parse(y.iso); })[0];
      news = { kind: 'ok', ev: a ? { ts: Date.parse(a.iso), cur: a.cur || '', name: (vi ? a.name : a.titleEn || a.name) || '', forecast: a.forecast || '—', previous: a.previous || '—' } : null };
      render();
    }

    var get = function (u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    get(cfg.live || '/data/econ/econcal.' + cfg.lang + '.json').catch(function () { return get(cfg.snapshot); })
      .then(function (j) { pick(j.data && j.data.days ? j.data : j); })
      .catch(function () { news = { kind: 'error' }; render(); });
    render();
    setInterval(render, 3e4);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* Layout v3 (docs/brand/LAYOUT-V3.md §12.5): tool-switcher tabs over the market-now panes (ARIA tabs, arrow keys / Home / End),
   hero scene parallax (pointer + scroll, transform only; off for reduced motion and coarse pointers) and the 5-step timeline rail
   that fills gold when it enters the viewport. Pure presentation: the market-now script above keeps writing every pane. */
(function () {
  'use strict';
  var reduce = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  function tabs(root) {
    var list = [].slice.call(root.querySelectorAll('[role=tab]'));
    var panes = list.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
    function sel(i, focus) {
      list.forEach(function (t, j) { var on = j === i; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (panes[j]) { if (on) panes[j].removeAttribute('data-pane-off'); else panes[j].setAttribute('data-pane-off', ''); } });
      if (focus) list[i].focus();
    }
    list.forEach(function (t, i) {
      t.addEventListener('click', function () { sel(i, false); });
      t.addEventListener('keydown', function (e) {
        var n = list.length, k = e.key, j = k === 'ArrowRight' ? (i + 1) % n : k === 'ArrowLeft' ? (i - 1 + n) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
        if (j < 0) return; e.preventDefault(); sel(j, true);
      });
    });
  }
  function parallax() {
    var scene = document.querySelector('[data-v3-parallax]');
    if (!scene || reduce() || (window.matchMedia && matchMedia('(pointer: coarse)').matches)) return;
    var imgs = [].slice.call(scene.querySelectorAll('img')), px = 0, py = 0, raf = 0;
    function paint() { raf = 0; var sy = Math.min(window.scrollY, 900) * 0.08; imgs.forEach(function (im, i) { var dpt = [1, 0.6, 0.35][i] || 0.3; im.style.transform = 'translate3d(' + (px * 12 * dpt).toFixed(1) + 'px,' + (py * 12 * dpt - sy * dpt).toFixed(1) + 'px,0)'; }); }
    function ask() { if (!raf) raf = requestAnimationFrame(paint); }
    window.addEventListener('pointermove', function (e) { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; ask(); }, { passive: true });
    window.addEventListener('scroll', ask, { passive: true });
  }
  function timeline() {
    var tl = document.querySelector('[data-hub-tl]'); if (!tl) return;
    if (!('IntersectionObserver' in window) || reduce()) { tl.classList.add('is-on'); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { tl.classList.add('is-on'); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(tl);
  }
  function init() { var r = document.querySelector('[data-hub-switch]'); if (r) tabs(r); parallax(); timeline(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
