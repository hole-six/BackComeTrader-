/* Economic calendar (/vi|en/tools/economic-calendar). Live data: /data/econ/calendar.json (last week → next week) and
   /data/econ/<yyyy-mm>.json archives, written by server/integrations/hub-econ.mjs (contract: src/api/tools.md §1).
   Reloads every 60 s while the tab is visible; the next release gets a countdown; rows whose actual just arrived are
   marked; actual is green/red against the forecast (server "better" flag). Views: yesterday / today / tomorrow / this week /
   next week / custom range; filters: impact, currencies (majors + CNY), search, "high impact only"; time zone selector
   (default Asia/Ho_Chi_Minh), all remembered in localStorage. Falls back to the embedded build-time copy when /data fails. */
(function () {
  'use strict';
  var KEY = 'bc_econcal_v2';
  var IMPN = { low: 1, med: 2, high: 3, hol: 0 };
  var FLAG = { us: 'us.country', gb: 'gb.country', au: 'au.country', ca: 'ca.country', ch: 'ch.country', jp: 'jp', cn: 'cn', de: 'de', eu: 'eu', nz: 'nz', fr: 'fr', it: 'it', es: 'es', world: 'world' };
  var DAY = 864e5;
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p2(n) { return n < 10 ? '0' + n : String(n); }
  function addDays(k, n) { var d = new Date(Date.parse(k + 'T00:00:00Z') + n * DAY); return d.toISOString().slice(0, 10); }
  function dowOf(k) { return new Date(k + 'T00:00:00Z').getUTCDay(); }
  function dmy(k) { return k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4); }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }

  function boot() {
    var root = document.querySelector('[data-ecx]');
    var cfgEl = document.getElementById('ecx-config');
    if (!root || !cfgEl) return;
    var cfg = JSON.parse(cfgEl.textContent), S = cfg.s, vi = cfg.lang === 'vi';
    var $ = function (k) { return root.querySelector('[data-x="' + k + '"]'); };
    var saved = load();
    var tzOk = function (z) { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch (e) { return false; } };
    var st = {
      view: saved.view && S.tabs[saved.view] && saved.view !== 'range' ? saved.view : 'today',
      imps: Array.isArray(saved.imps) && saved.imps.length ? saved.imps : ['high', 'med', 'low'],
      ccys: Array.isArray(saved.ccys) ? saved.ccys : cfg.curs.slice(),
      hi: !!saved.hi, q: '', tz: saved.tz && tzOk(saved.tz) ? saved.tz : 'Asia/Ho_Chi_Minh', from: '', to: '',
    };
    // the device zone joins the list when it is not there
    var tzSel = $('tz');
    try {
      var dz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (dz && cfg.tzs.indexOf(dz) < 0) { var o = document.createElement('option'); o.value = dz; o.textContent = S.tzLocal + ' (' + dz.replace(/_/g, ' ') + ')'; tzSel.appendChild(o); }
      if (st.tz && !tzSel.querySelector('option[value="' + st.tz + '"]')) { var o2 = document.createElement('option'); o2.value = st.tz; o2.textContent = st.tz; tzSel.appendChild(o2); }
    } catch (e) { /* old browser */ }
    tzSel.value = st.tz;
    $('hi').checked = st.hi;

    // ---------- time zone helpers
    var fmtCache = {};
    function fmt(tz) {
      if (!fmtCache[tz]) fmtCache[tz] = {
        day: new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }),
        hm: new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      };
      return fmtCache[tz];
    }
    function dayKey(ms) { return fmt(st.tz).day.format(new Date(ms)); }
    function hm(ms) { return fmt(st.tz).hm.format(new Date(ms)); }
    function todayKey() { return dayKey(Date.now()); }
    function mondayOf(k) { return addDays(k, -((dowOf(k) + 6) % 7)); }
    function span() {
      var t = todayKey();
      switch (st.view) {
        case 'yesterday': return { from: addDays(t, -1), to: addDays(t, -1) };
        case 'tomorrow': return { from: addDays(t, 1), to: addDays(t, 1) };
        case 'week': return { from: mondayOf(t), to: addDays(mondayOf(t), 6) };
        case 'week2': return { from: addDays(mondayOf(t), 7), to: addDays(mondayOf(t), 13) };
        case 'range': return { from: st.from || t, to: st.to || addDays(t, 6) };
        default: return { from: t, to: t };
      }
    }

    // ---------- data
    var live = null, liveAt = 0, failed = false, months = {}, seen = {}, fresh = {}, firstLoad = true;
    function getJson(u) { return fetch(u, { cache: 'no-cache', headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function track(list) {
      // an actual that appears between two loads marks the row "just released" for 10 min
      var now = Date.now();
      list.forEach(function (e) {
        if (!firstLoad && e.actual && seen[e.id] === '') fresh[e.id] = now;
        seen[e.id] = e.actual || '';
      });
    }
    function refresh() {
      return getJson(cfg.live).then(function (j) {
        if (!j || !Array.isArray(j.events)) throw new Error('bad');
        live = j; liveAt = Date.now(); failed = false; track(j.events); firstLoad = false;
      }).catch(function () { failed = true; if (live) live.pending = false; })
        .then(function () { return needMonths(); }).then(render);
    }
    function needMonths() {
      var r = span();
      if (live && live.from && r.from >= live.from && r.to <= live.to) return Promise.resolve();
      var ms = [], m = r.from.slice(0, 7);
      while (m <= r.to.slice(0, 7) && ms.length < 4) { ms.push(m); var y = +m.slice(0, 4), mo = +m.slice(5, 7); m = mo === 12 ? (y + 1) + '-01' : y + '-' + p2(mo + 1); }
      return Promise.all(ms.map(function (k) {
        if (months[k] && Date.now() - months[k].at < 10 * 6e4) return null;
        return getJson(cfg.month.replace('{m}', k)).then(function (j) { months[k] = { at: Date.now(), events: j.events || [] }; }).catch(function () { months[k] = { at: Date.now(), events: [] }; });
      }));
    }
    function allEvents() {
      var byId = {}, out = [];
      Object.keys(months).forEach(function (k) { months[k].events.forEach(function (e) { byId[e.id] = e; }); });
      ((live && live.events) || []).forEach(function (e) { byId[e.id] = e; });   // live wins over archives
      Object.keys(byId).forEach(function (id) { out.push(byId[id]); });
      return out.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : (IMPN[b.impact] || 0) - (IMPN[a.impact] || 0); });
    }

    // ---------- filters
    function pass(e) {
      if (st.hi) { if (e.impact !== 'high') return false; }
      else if (e.impact !== 'hol' && st.imps.indexOf(e.impact) < 0) return false;
      if (e.currency !== 'ALL' && st.ccys.indexOf(e.currency) < 0) return false;
      if (st.q) { var h = fold(e.title + ' ' + (e.title_vi || '') + ' ' + e.currency); if (st.q.split(/\s+/).some(function (w) { return w && h.indexOf(w) < 0; })) return false; }
      return true;
    }

    // ---------- render
    function flag(c) { return '/assets/img/tools/flags/' + (FLAG[c] || 'world') + '.svg'; }
    function cd(ms) {
      if (ms <= 0) return S.now;
      var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
      return (d ? d + (vi ? ' ngày ' : 'd ') : '') + p2(h) + ':' + p2(m) + ':' + p2(x);
    }
    var nextEv = null, nextHi = null;
    function rowHtml(e, now) {
      var t = Date.parse(e.time), n = IMPN[e.impact];
      var time = e.allDay ? S.allDay : e.tentative ? S.tentative : hm(t);
      var isNew = fresh[e.id] && now - fresh[e.id] < 10 * 6e4 || (e.actual && e.released && now - Date.parse(e.released) < 30 * 6e4 && now - t < 3 * 36e5);
      var cls = 'ecx-r imp-' + e.impact + (t <= now && !e.allDay ? ' is-past' : '') + (e === nextEv ? ' is-next' : '') + (isNew ? ' is-fresh' : '') + (e.allDay ? ' is-allday' : '');
      var bars = e.impact === 'hol' ? '<span class="ecx-i hol" title="' + esc(S.imp.hol) + '">⛱</span>'
        : '<span class="ecx-i i' + n + '" title="' + esc(S.impact + ': ' + S.imp[e.impact]) + '" aria-label="' + esc(S.impact + ': ' + S.imp[e.impact]) + '"><i></i><i></i><i></i></span>';
      var name = vi ? (e.title_vi || e.title) : e.title;
      var link = '';
      if (e.currency === 'USD') (cfg.links || []).some(function (l) { if (new RegExp(l.re, 'i').test(e.title)) { link = l.href; return true; } return false; });
      var sub = vi && e.title_vi && e.title_vi !== e.title ? '<small class="ecx-en" lang="en">' + esc(e.title) + '</small>' : '';
      var tag = '';
      if (e === nextEv) tag = '<em class="ecx-cd" data-cd="' + t + '">' + esc(S.in) + ' ' + cd(t - now) + '</em>';
      else if (isNew) tag = '<em class="ecx-new">' + esc(S.released) + '</em>';
      else if (t <= now && now - t < 2 * 36e5 && !e.actual && e.forecast && e.impact !== 'hol') tag = '<em class="ecx-wait">' + esc(S.waiting) + '</em>';
      var b = e.better === 'better' ? ' up' : e.better === 'worse' ? ' dn' : e.better === 'same' ? ' eq' : '';
      var bt = e.better ? ' title="' + esc(S[e.better] || '') + '"' : '';
      var prev = esc(e.previous || '') + (e.revised ? ' <s class="ecx-rev" title="' + esc(S.revised + ' ' + e.revised) + '">→ ' + esc(e.revised) + '</s>' : '');
      return '<div class="' + cls + '" data-id="' + esc(e.id) + '"><span class="ecx-t"><time datetime="' + esc(e.time) + '">' + esc(time) + '</time></span>' +
        '<span class="ecx-c"><img src="' + flag(e.country) + '" alt="" width="20" height="20" loading="lazy" decoding="async">' + esc(e.currency === 'ALL' ? (vi ? 'Toàn cầu' : 'All') : e.currency) + '</span>' + bars +
        '<span class="ecx-n">' + (link ? '<a class="ecx-nt" href="' + esc(link) + '">' + esc(name) + '</a>' : '<span class="ecx-nt">' + esc(name) + '</span>') + tag + sub + '</span>' +
        '<span class="ecx-v ecx-a' + b + '"' + bt + ' data-l="' + esc(S.col.actual) + '">' + esc(e.actual || '') + '</span>' +
        '<span class="ecx-v ecx-f" data-l="' + esc(S.col.forecast) + '">' + esc(e.forecast || '') + '</span>' +
        '<span class="ecx-v ecx-p" data-l="' + esc(S.col.previous) + '">' + prev + '</span></div>';
    }
    function render() {
      var now = Date.now(), r = span(), today = todayKey();
      // controls
      root.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === st.view)); });
      root.querySelectorAll('[data-imp]').forEach(function (b) { b.setAttribute('aria-pressed', String(!st.hi && st.imps.indexOf(b.getAttribute('data-imp')) >= 0 || st.hi && b.getAttribute('data-imp') === 'high')); b.disabled = st.hi; });
      root.querySelectorAll('[data-ccy]').forEach(function (b) { var c = b.getAttribute('data-ccy'); b.setAttribute('aria-pressed', String(c === '*' ? st.ccys.length === cfg.curs.length : st.ccys.indexOf(c) >= 0)); });
      var rg = $('range'); rg.hidden = st.view !== 'range';
      if (st.view === 'range') { if (document.activeElement !== $('from')) $('from').value = r.from; if (document.activeElement !== $('to')) $('to').value = r.to; }
      // status line
      var stx = $('stxt'), stp = $('status');
      var at = live && (live.snapshotAt || live.generated);
      stp.classList.toggle('is-off', !(live && live.pending) && (failed || !!(live && live.fallback)));
      stp.classList.toggle('is-wait', !!(live && live.pending));
      stx.textContent = live && live.pending ? S.loading : (failed || (live && live.fallback) ? S.offline + ' · ' : S.live + ' · ') + S.updated + ' ' + (at ? hm(Date.parse(at)) + ' ' + dmy(dayKey(Date.parse(at))) : '—');
      // events in range
      var all = allEvents();
      var inRange = all.filter(function (e) { var k = dayKey(Date.parse(e.time)); return k >= r.from && k <= r.to; });
      var list = inRange.filter(pass);
      nextEv = all.filter(pass).find(function (e) { return Date.parse(e.time) > now && !e.allDay && !e.tentative; }) || null;
      nextHi = all.find(function (e) { return e.impact === 'high' && Date.parse(e.time) > now && !e.allDay && !e.tentative && (e.currency === 'ALL' || st.ccys.indexOf(e.currency) >= 0); }) || null;
      // banner
      var nb = $('next');
      if (nextHi) {
        var nt = Date.parse(nextHi.time);
        nb.hidden = false;
        nb.innerHTML = '<span class="ecx-nk">' + esc(S.next) + '</span><span class="ecx-nm"><img src="' + flag(nextHi.country) + '" alt="" width="18" height="18">' + esc(nextHi.currency) + ' · ' + esc(vi ? nextHi.title_vi || nextHi.title : nextHi.title) + '</span>' +
          '<span class="ecx-nw">' + esc(S.dow[dowOf(dayKey(nt))]) + ' ' + dmy(dayKey(nt)).slice(0, 5) + ' · ' + hm(nt) + '</span><b class="ecx-cd" data-cd="' + nt + '">' + cd(nt - now) + '</b>';
        nb.setAttribute('data-id', nextHi.id);
      } else nb.hidden = true;
      // list grouped by day (sticky day headers)
      var box = $('list');
      if (!inRange.length) { box.innerHTML = '<p class="ecx-empty">' + esc(live && live.pending ? S.loading : S.empty) + '</p>'; return; }
      if (!list.length) { box.innerHTML = '<p class="ecx-empty">' + esc(S.noMatch) + ' <button type="button" class="ecx-go" data-x="reset">' + esc(S.reset) + '</button></p>'; return; }
      var days = [], by = {};
      list.forEach(function (e) { var k = dayKey(Date.parse(e.time)); if (!by[k]) { by[k] = []; days.push(k); } by[k].push(e); });
      box.innerHTML = days.map(function (k) {
        var hiN = by[k].filter(function (e) { return e.impact === 'high'; }).length;
        return '<section class="ecx-day' + (k === today ? ' is-today' : k < today ? ' is-pastday' : '') + '"><h3 class="ecx-dh"><b>' + esc(S.dow[dowOf(k)]) + ', ' + dmy(k) + '</b>' + (k === today ? '<em>' + esc(S.today) + '</em>' : '') +
          '<small>' + by[k].length + ' ' + esc(S.events) + (hiN ? ' · <span class="ecx-hn">' + hiN + ' ' + esc(S.imp.high.toLowerCase()) + '</span>' : '') + '</small></h3>' +
          by[k].map(function (e) { return rowHtml(e, now); }).join('') + '</section>';
      }).join('');
    }
    // countdowns tick every second without re-rendering; a release that passes triggers a render
    setInterval(function () {
      var now = Date.now(), again = false;
      root.querySelectorAll('[data-cd]').forEach(function (el) {
        var t = +el.getAttribute('data-cd'), txt = cd(t - now);
        if (t - now < -1000) again = true;
        el.textContent = el.tagName === 'EM' ? S.in + ' ' + txt : txt;
      });
      if (again) render();
    }, 1000);

    // ---------- events
    function persist() { save({ view: st.view === 'range' ? 'today' : st.view, imps: st.imps, ccys: st.ccys, hi: st.hi, tz: st.tz }); }
    function go() { persist(); needMonths().then(render); render(); }
    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b.hasAttribute('data-view')) { st.view = b.getAttribute('data-view'); if (st.view === 'range' && !st.from) { var t = todayKey(); st.from = mondayOf(t); st.to = addDays(mondayOf(t), 13); } go(); }
      else if (b.hasAttribute('data-imp')) { var k = b.getAttribute('data-imp'), i = st.imps.indexOf(k); if (i >= 0) { if (st.imps.length > 1) st.imps.splice(i, 1); } else st.imps.push(k); go(); }
      else if (b.hasAttribute('data-ccy')) {
        var c = b.getAttribute('data-ccy');
        if (c === '*') st.ccys = st.ccys.length === cfg.curs.length ? [] : cfg.curs.slice();
        else { var j = st.ccys.indexOf(c); if (j >= 0) st.ccys.splice(j, 1); else st.ccys.push(c); }
        go();
      }
      else if (b.getAttribute('data-x') === 'go') {
        var f = $('from').value, to = $('to').value;
        if (f && to) { if (to < f) { var x = f; f = to; to = x; } if ((Date.parse(to) - Date.parse(f)) / DAY > 61) to = addDays(f, 61); st.from = f; st.to = to; st.view = 'range'; go(); }
      }
      else if (b.getAttribute('data-x') === 'reset') { st.imps = ['high', 'med', 'low']; st.ccys = cfg.curs.slice(); st.hi = false; st.q = ''; $('q').value = ''; $('hi').checked = false; go(); }
    });
    $('next').addEventListener('click', function () {
      var id = this.getAttribute('data-id'), row = id && root.querySelector('.ecx-r[data-id="' + id + '"]');
      if (!row && nextHi) { st.view = 'week'; go(); row = root.querySelector('.ecx-r[data-id="' + id + '"]'); }
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    var qt = null;
    $('q').addEventListener('input', function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { st.q = fold(v.trim()); render(); }, 120); });
    $('hi').addEventListener('change', function () { st.hi = this.checked; go(); });
    tzSel.addEventListener('change', function () { if (tzOk(this.value)) { st.tz = this.value; go(); } });
    ['from', 'to'].forEach(function (k) { $(k).addEventListener('keydown', function (e) { if (e.key === 'Enter') $('go').click(); }); });

    // ---------- auto refresh: every 60 s while visible, at once when the tab comes back
    setInterval(function () { if (!document.hidden) refresh(); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - liveAt > 60000) refresh(); });
    live = { events: cfg.fb || [], from: '', to: '', generated: cfg.fbAt, fallback: true, pending: true };
    render();   // fallback copy first (no flash of an empty list), then the live file
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
