/* T4-tools: Economic calendar — port of backcom.io component 77942.
   Data: the source server-renders an `initial` payload covering today±30 days. Here that payload is the build-time
   snapshot (/{lang}/tools/economic-calendar/econcal.json, same shape; contract in src/api/tools.md). Exactly as the source,
   the client only calls the same-origin API when the requested range is outside `initial` (or initial failed):
   /api/econcal then /api/econcal/week.json, starting from the endpoint that last succeeded, memoised per "from|to".
   Offline fallback (static host, no /api): whatever part of the range the snapshot holds, else the source's "empty" copy.
   Views: day / this week / next week / custom range (≤31 days, ±30 days around today); impact + currency filters;
   VI shows Vietnam time as published, EN converts to the viewer's time zone (days grouped by UTC date). */
(function () {
  'use strict';
  var CURS = ['AUD', 'CAD', 'CHF', 'CNY', 'EUR', 'GBP', 'JPY', 'NZD', 'USD'];
  var DOW = ['dowSun', 'dowMon', 'dowTue', 'dowWed', 'dowThu', 'dowFri', 'dowSat'];
  var IMP = [{ v: 'all', k: 'impAll' }, { v: 'med', k: 'impMed' }, { v: 'high', k: 'impHigh' }];
  var IMPC = { low: 'l', medium: 'm', high: 'h' };
  function p2(n) { return n < 10 ? '0' + n : String(n); }
  function utc(d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); }
  function add(d, n) { var r = new Date(utc(d) + 864e5 * n); return r.getUTCFullYear() + '-' + p2(r.getUTCMonth() + 1) + '-' + p2(r.getUTCDate()); }
  function diff(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
  function dow(d) { return new Date(utc(d)).getUTCDay(); }
  function monday(d) { return add(d, -((dow(d) + 6) % 7)); }
  function dmy(d) { return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }
  function weekOf(today, k) { var f = add(monday(today), 7 * k); return { from: f, to: add(f, 6) }; }
  function clampRange(a, b, bd) {
    var lo = a <= b ? a : b, hi = a <= b ? b : a;
    var f = lo < bd.min ? bd.min : lo > bd.max ? bd.max : lo, t = hi > bd.max ? bd.max : hi < bd.min ? bd.min : hi;
    return { from: f, to: diff(f, t) > 30 ? add(f, 30) : t };
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(t, p) { return t.replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); }
  var EP = ['/api/econcal', '/api/econcal/week.json'];
  window.BCEC = { monday: monday, weekOf: weekOf, clampRange: clampRange, add: add, diff: diff };
  function dateIn(tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

  function boot() {
    var el = document.querySelector('[data-ec-root]');
    if (!el) return;
    var cfg = JSON.parse(document.getElementById('ec-config').textContent);
    var I = cfg.m, T = cfg.t, isVi = cfg.lang === 'vi';
    var today = isVi ? dateIn('Asia/Ho_Chi_Minh') : new Date().toISOString().slice(0, 10);
    var bounds = { today: today, min: add(today, -30), max: add(today, 30) };
    var initial = null, initialP = null, epIndex = 0, cache = new Map(), data = { days: [] }, loading = true;
    var st = { view: 'week', k: 0, day: today, imp: 'all', cur: 'USD', range: { from: today, to: weekOf(today, 1).to } };
    var wk = { min: Math.ceil(diff(monday(today), monday(bounds.min)) / 7), max: Math.floor(diff(monday(today), monday(bounds.max)) / 7) };
    // viewer time zone (EN only)
    var zone = null, tf = null;
    if (!isVi) {
      try {
        var z = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (z) {
          var off = -new Date().getTimezoneOffset(), a = Math.abs(off), mm = a % 60;
          zone = { zone: z.replace(/_/g, ' '), offset: 'UTC' + (off >= 0 ? '+' : '-') + Math.floor(a / 60) + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') };
          tf = { time: new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
            day: new Intl.DateTimeFormat('en-GB', { timeZone: z, weekday: 'short', day: '2-digit', month: 'short' }),
            key: new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit' }) };
        }
      } catch (e) { zone = null; tf = null; }
    }
    var tzP = el.querySelector('[data-ec=tz]');
    if (tzP) tzP.textContent = zone ? fmt(I.tzNotice, zone) : '';

    function current() { return st.view === 'range' ? clampRange(st.range.from, st.range.to, bounds) : weekOf(today, st.k); }
    function slice(r) {
      return { from: r.from, to: r.to, days: (initial.days || []).filter(function (d) { return d.key >= r.from && d.key <= r.to; }) };
    }
    function loadInitial() {
      if (!initialP) {
        initialP = fetch(cfg.snapshot, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (j) { var d = j && j.data ? j.data : j; initial = { from: d.from, to: d.to, days: d.days || [], failed: !!d.failed || !d.days }; })
          .catch(function () { initial = { from: '', to: '', days: [], failed: true }; });
      }
      return initialP;
    }
    // source M(): same-origin endpoints in order, starting from the index that last succeeded; non-2xx moves on
    function api(q) {
      var start = epIndex;
      function attempt(i) {
        if (i >= EP.length) return Promise.reject(new Error('econcal: all endpoints failed'));
        var idx = (start + i) % EP.length;
        return fetch(EP[idx] + '?' + q, { headers: { accept: 'application/json' } })
          .then(function (x) { if (!x.ok) throw new Error(x.status); return x.json(); })
          .then(function (j) { epIndex = idx; return j; }, function () { return attempt(i + 1); });
      }
      return attempt(0);
    }
    function fetchRange(r) {
      return loadInitial().then(function () {
        if (!initial.failed && r.from >= initial.from && r.to <= initial.to) return slice(r);
        return api('from=' + r.from + '&to=' + r.to + '&locale=' + cfg.lang).catch(function (e) {
          var part = initial.failed ? null : slice(r);
          if (part && part.days.length) return part; // offline: the part of the range the snapshot holds
          throw e;
        });
      });
    }
    function refresh() {
      var r = current(), key = r.from + '|' + r.to;
      if (cache.has(key)) { data = cache.get(key); render(); return; }
      loading = true; render();
      fetchRange(r).then(function (d) { cache.set(key, d); data = d; })
        .catch(function () { data = { from: r.from, to: r.to, days: [], failed: true }; })
        .then(function () { loading = false; if (current().from + '|' + current().to === key) render(); });
    }
    function setWeek(k) { if (k < wk.min || k > wk.max) return; st.view = 'week'; st.k = k; refresh(); }
    function setRange(r) { st.range = clampRange(r.from, r.to, bounds); st.view = 'range'; refresh(); }

    function rowHtml(row, off, dayKey, useTf) {
      var time = row.time, small = '';
      if (useTf && tf) {
        var t = new Date(row.iso);
        if (!isNaN(t.getTime())) { time = tf.time.format(t); if (tf.key.format(t) !== dayKey) small = '<small>' + esc(tf.day.format(t)) + '</small>'; }
      }
      var past = row.iso ? Date.parse(row.iso) < Date.now() : row.past;
      return '<div class="ec-r' + (past ? ' p' : '') + '"' + (off ? ' hidden' : '') + '><time class="ec-t" datetime="' + esc(row.iso) + '">' + esc(time) + small + '</time>' +
        '<span class="ec-c"><i>' + esc(row.flag) + '</i>' + esc(row.cur) + '</span>' +
        '<span class="ec-i ' + IMPC[row.imp] + '" title="' + esc(row.imp) + '"><i></i><i></i><i></i></span>' +
        '<span class="ec-n">' + (row.href ? '<a href="' + esc(row.href) + '">' + esc(row.name) + '</a>' : esc(row.name)) + '</span>' +
        '<span class="ec-v a' + (row.trend === 'up' ? ' up' : row.trend === 'down' ? ' dn' : '') + '" data-l="' + esc(T.actual) + '">' + esc(row.actual) + '</span>' +
        '<span class="ec-v" data-l="' + esc(T.forecast) + '">' + esc(row.forecast) + '</span>' +
        '<span class="ec-v v3" data-l="' + esc(T.previous) + '">' + esc(row.previous) + '</span></div>';
    }

    function render() {
      var r = current(), days = [];
      for (var i = 0; i <= diff(r.from, r.to); i++) days.push(add(r.from, i));
      var byKey = new Map((data.days || []).map(function (d) { return [d.key, d]; }));
      var sel = new Set(st.view === 'day' ? [st.day] : days);
      // day strip
      el.querySelector('[data-ec=prev]').disabled = st.k - 1 < wk.min;
      el.querySelector('[data-ec=next]').disabled = st.k + 1 > wk.max;
      el.querySelector('[data-ec=days]').innerHTML = days.map(function (d) {
        var dd = byKey.get(d), isT = d === today, isPast = d < today, inSel = sel.has(d), on = st.view === 'day' && d === st.day;
        var cls = 'ec-day tl-press' + (on ? ' is-on' : inSel ? ' is-sel' : '') + (isT && !on ? ' is-today' : '') + (isPast && !inSel && !on ? ' is-past' : '');
        return '<button type="button" class="' + cls + '" data-day="' + d + '" aria-pressed="' + on + '"><span>' + esc(I[DOW[dow(d)]]) + '</span><b' + (isT || on ? ' class="is-acc"' : '') + '>' + d.slice(8, 10) + '/' + d.slice(5, 7) + '</b>' +
          (dd && dd.high > 0 ? '<i title="' + esc(fmt(I.highImpact, { count: dd.high })) + '"></i>' : '') + '</button>';
      }).join('');
      var wl = el.querySelector('[data-ec=weeklabel]');
      wl.hidden = st.view !== 'week'; wl.textContent = dmy(r.from) + ' → ' + dmy(r.to);
      var active = st.view === 'day' ? (st.day === today ? 'day' : '') : st.view === 'range' ? 'range' : st.k === 0 ? 'week' : st.k === 1 ? 'week2' : '';
      el.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('is-on', b.dataset.view === active); });
      el.querySelectorAll('[data-imp]').forEach(function (b) { b.classList.toggle('is-on', b.dataset.imp === st.imp); });
      el.querySelectorAll('[data-cur]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cur === st.cur)); });
      var rp = el.querySelector('[data-ec=range]');
      rp.hidden = st.view !== 'range';
      if (st.view === 'range') {
        var fi = el.querySelector('[data-ec=from]'), ti = el.querySelector('[data-ec=to]');
        [fi, ti].forEach(function (x) { x.min = bounds.min; x.max = bounds.max; });
        if (document.activeElement !== fi) fi.value = st.range.from;
        if (document.activeElement !== ti) ti.value = st.range.to;
        el.querySelector('[data-ec=viewing]').innerHTML = esc(I.viewingRange).replace(/&lt;b&gt;(.*?)&lt;\/b&gt;/g, '<b>$1</b>').replace(/\{(\w+)\}/g, function (m, k) {
          return { from: dmy(r.from), to: dmy(r.to), days: diff(r.from, r.to) + 1 }[k];
        });
      }
      // list
      var list = el.querySelector('[data-ec=list]');
      list.classList.toggle('is-busy', loading);
      list.setAttribute('aria-busy', String(loading));
      if (data.failed) { list.innerHTML = '<p class="ec-empty">' + esc(I.empty) + '</p>'; return; }
      var ds = (data.days || []).slice();
      var order = ds.filter(function (d) { return d.key >= today; }).sort(function (a, b) { return a.key < b.key ? -1 : 1; })
        .concat(ds.filter(function (d) { return d.key < today; }).sort(function (a, b) { return a.key > b.key ? -1 : 1; }));
      var any = false;
      var blocks = order.map(function (d) {
        var inView = st.view === 'day' ? d.key === st.day : d.key >= r.from && d.key <= r.to, vis = 0;
        var rows = d.rows.map(function (row) {
          var off = (st.imp !== 'all' && (st.imp === 'high' ? row.imp !== 'high' : row.imp !== 'high' && row.imp !== 'medium')) || (st.cur !== 'all' && row.cur !== st.cur);
          if (!off) vis++;
          return [row, off];
        });
        var dOff = !inView || vis === 0;
        if (!dOff) any = true;
        var isT = d.key === today, isPast = d.key < today;
        return '<div class="ec-d' + (isT ? ' t' : '') + '"' + (dOff ? ' hidden' : '') + '><div class="ec-h"><b>' + esc(I[DOW[dow(d.key)]]) + '</b><span>' + dmy(d.key) + '</span>' +
          (isT ? '<em>' + esc(I.viewDay) + '</em>' : isPast ? '<em>' + esc(I.badgeReleased) + '</em>' : '') + '</div>' +
          rows.map(function (x) { return rowHtml(x[0], x[1], d.key, !dOff && !x[1]); }).join('') + '</div>';
      }).join('');
      list.innerHTML = '<p class="ec-nomatch"' + (any ? ' hidden' : '') + '>' + esc(I.noMatch) + '</p>' +
        '<div class="ec-hd"' + (any ? '' : ' hidden') + '><span>' + esc(T.time) + '</span><span>' + esc(T.cur) + '</span><span aria-hidden="true"></span><span>' + esc(T.event) + '</span><span class="v">' + esc(T.actual) + '</span><span class="v">' + esc(T.forecast) + '</span><span class="v">' + esc(T.previous) + '</span></div>' + blocks;
    }

    el.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || !el.contains(b)) return;
      if (b.dataset.day) { st.day = b.dataset.day; st.k = diff(monday(today), monday(st.day)) / 7; st.view = 'day'; refresh(); }
      else if (b.dataset.ec === 'prev') setWeek(st.k - 1);
      else if (b.dataset.ec === 'next') setWeek(st.k + 1);
      else if (b.dataset.view === 'day') { st.day = today; st.k = 0; st.view = 'day'; refresh(); }
      else if (b.dataset.view === 'week') setWeek(0);
      else if (b.dataset.view === 'week2') setWeek(1);
      else if (b.dataset.view === 'range') setRange(st.range);
      else if (b.dataset.ec === 'show') setRange(inputs());
      else if (b.dataset.imp) { st.imp = b.dataset.imp; render(); }
      else if (b.dataset.cur) { st.cur = b.dataset.cur; render(); }
    });
    // the two date inputs mirror st.range (controlled), so reading both is the source's b(changed, other)
    function inputs() {
      var f = el.querySelector('[data-ec=from]').value || st.range.from, tt = el.querySelector('[data-ec=to]').value || st.range.to;
      return { from: f, to: tt };
    }
    el.querySelector('[data-ec=from]').addEventListener('change', function () { setRange(inputs()); });
    el.querySelector('[data-ec=to]').addEventListener('change', function () { setRange(inputs()); });
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
