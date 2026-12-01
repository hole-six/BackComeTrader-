/* T4-tools: "Market right now" card on /tools — port of backcom.io MarketNow (module 42984).
   Sessions from tools-fxcore.js (refresh every 30 s); next high-impact event = first future "high" row of the next 7 days
   Source: GET /api/econcal/week.json?from&to (same-origin relative URL, as on backcom.io; contract in src/api/tools.md).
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
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function ymd(ms) { return new Date(ms + 252e5).toISOString().slice(0, 10); }
  function boot() {
    var el = document.querySelector('[data-mn-root]');
    if (!el || !FX) return;
    var cfg = JSON.parse(document.getElementById('mn-config').textContent), vi = cfg.lang === 'vi', w = T[vi ? 'vi' : 'en'];
    var tz = vi ? 'Asia/Ho_Chi_Minh' : (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    var mk = FX.majors(), news = { kind: 'loading' };
    function name(m) { return FX.marketName(m, cfg.lang); }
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
    var n = Date.now(), q = 'from=' + ymd(n) + '&to=' + ymd(n + 6048e5);
    var get = function (u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    get('/api/econcal/week.json?' + q).catch(function () { return get(cfg.snapshot); })
      .then(function (j) { pick(j.data && j.data.days ? j.data : j); })
      .catch(function () { news = { kind: 'error' }; render(); });
    render();
    setInterval(render, 3e4);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
