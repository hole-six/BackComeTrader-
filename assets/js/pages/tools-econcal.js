/* Economic calendar (/vi|en/tools/economic-calendar). Live data: /data/econ/calendar.json (last week → next week),
   /data/econ/live.json (now − 3 h … now + 6 h, polled every 12 s within −5/+10 min of a high-impact release that still
   waits for its actual), /data/econ/history.json (detail drawer) and /data/econ/<yyyy-mm>.json archives, all written by
   server/integrations/hub-econ.mjs (contract: src/api/tools.md §1). Reloads calendar.json every 60 s while the tab is visible.
   Quick row: date views, search, importance chips, currency chips, "Bộ lọc" button with the number of active filters.
   Filter panel (drawer, bottom sheet on phones): countries by region (search, select all / clear), importance 1–3,
   categories, show economic events / holidays / speeches, time zone (GMT offsets with cities) and the "time left" column.
   Choices are applied with "Áp dụng", "Mặc định" restores the defaults; everything persists in localStorage (try/catch).
   Clicking a row opens its detail drawer: what it measures, frequency, publisher, source, next release, last releases
   with a sparkline. Falls back to the embedded build-time copy when /data fails. */
(function () {
  'use strict';
  var KEY = 'bc_econcal_v3', OLD = 'bc_econcal_v2';
  var IMPN = { low: 1, med: 2, high: 3, hol: 0 };
  var DAY = 864e5, MIN = 6e4;
  var FAST_POLL = 12000, SLOW_POLL = 60000, HOT_BEFORE = 5 * MIN, HOT_AFTER = 10 * MIN;
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p2(n) { return n < 10 ? '0' + n : String(n); }
  function addDays(k, n) { var d = new Date(Date.parse(k + 'T00:00:00Z') + n * DAY); return d.toISOString().slice(0, 10); }
  function dowOf(k) { return new Date(k + 'T00:00:00Z').getUTCDay(); }
  function dmy(k) { return k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4); }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }
  function num(v) { var m = /^[<>]?(-?\d+(?:\.\d+)?)/.exec(String(v || '').replace(/[,\s]/g, '')); return m ? Number(m[1]) : null; }

  function boot() {
    var root = document.querySelector('[data-ecx]');
    var cfgEl = document.getElementById('ecx-config');
    if (!root || !cfgEl) return;
    var cfg = JSON.parse(cfgEl.textContent), S = cfg.s, vi = cfg.lang === 'vi';
    // the panel and its overlay live under <body> (no transformed ancestor can trap position: fixed)
    var panel = root.querySelector('[data-x="panel"]'), ov = root.querySelector('[data-x="ov"]');
    document.body.appendChild(ov); document.body.appendChild(panel);
    var $ = function (k) { var sel = '[data-x="' + k + '"]'; return root.querySelector(sel) || panel.querySelector(sel); };
    var CTY = cfg.countries, ALLC = Object.keys(CTY), CCYS = cfg.curs.concat(['OTHER']);
    var tzOk = function (z) { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch (e) { return false; } };

    // ---------- state (defaults, saved v3, or the v2 choices of the previous page)
    function defaults() { return { imps: ['high', 'med', 'low'], ccys: CCYS.slice(), ctry: null, cats: null, show: { ev: true, hol: true, sp: true }, tz: cfg.tz0, cd: false }; }
    var st = defaults();
    st.view = 'today'; st.q = ''; st.from = ''; st.to = ''; st.open = null;
    (function restore() {
      var s = load(KEY), o = !s && load(OLD);
      if (s) {
        if (Array.isArray(s.imps)) st.imps = s.imps.filter(function (k) { return IMPN[k] > 0; });
        if (Array.isArray(s.ccys)) st.ccys = s.ccys.filter(function (c) { return CCYS.indexOf(c) >= 0; });
        if (Array.isArray(s.ctry)) st.ctry = s.ctry.filter(function (c) { return CTY[c]; });
        if (Array.isArray(s.cats)) st.cats = s.cats.filter(function (c) { return cfg.cats.indexOf(c) >= 0; });
        if (s.show && typeof s.show === 'object') st.show = { ev: s.show.ev !== false, hol: s.show.hol !== false, sp: s.show.sp !== false };
        if (s.tz && tzOk(s.tz)) st.tz = s.tz;
        st.cd = !!s.cd;
        if (s.view && S.tabs[s.view] && s.view !== 'range') st.view = s.view;
      } else if (o) {                                    // previous version: impact chips, currencies, "high only", zone, view
        if (o.hi) st.imps = ['high']; else if (Array.isArray(o.imps) && o.imps.length) st.imps = o.imps.filter(function (k) { return IMPN[k] > 0; });
        if (Array.isArray(o.ccys) && o.ccys.length < cfg.curs.length) st.ccys = o.ccys.filter(function (c) { return CCYS.indexOf(c) >= 0; });
        if (o.tz && tzOk(o.tz)) st.tz = o.tz;
        if (o.view && S.tabs[o.view] && o.view !== 'range') st.view = o.view;
      }
    })();
    function persist() { save({ v: 3, view: st.view === 'range' ? 'today' : st.view, imps: st.imps, ccys: st.ccys, ctry: st.ctry, cats: st.cats, show: st.show, tz: st.tz, cd: st.cd }); }
    function activeCount() {
      var n = 0, d = defaults();
      if (st.ctry) n++;
      if (st.imps.length !== 3) n++;
      if (st.cats) n++;
      if (!st.show.ev || !st.show.hol || !st.show.sp) n++;
      if (st.tz !== d.tz) n++;
      if (st.cd) n++;
      if (st.ccys.length !== CCYS.length) n++;
      return n;
    }

    // ---------- time zones: "(GMT+7) Hà Nội, TP.HCM, Bangkok", sorted by the live offset
    function offMin(tz, ms) {
      try {
        var p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).filter(function (x) { return x.type === 'timeZoneName'; })[0].value;
        var m = /GMT([+-])(\d{1,2}):?(\d{2})?/.exec(p); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
      } catch (e) { return 0; }
    }
    function gmt(min) { if (!min) return 'GMT'; var a = Math.abs(min); return 'GMT' + (min < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + p2(a % 60) : ''); }
    var tzSel = $('tz');
    function fillTz() {
      var now = Date.now(), list = cfg.tzs.slice(), names = {};
      list.forEach(function (z) { names[z[0]] = 1; });
      try {
        var dz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (dz && !names[dz] && tzOk(dz)) list.push([dz, S.tzLocal + ' (' + dz.replace(/_/g, ' ') + ')']);
      } catch (e) { /* old browser */ }
      if (st.tz && !list.some(function (z) { return z[0] === st.tz; })) list.push([st.tz, st.tz.replace(/_/g, ' ')]);
      list = list.filter(function (z) { return tzOk(z[0]); }).map(function (z) { return [z[0], z[1], offMin(z[0], now)]; });
      list.sort(function (a, b) { return a[2] - b[2] || (a[0] === 'UTC' ? -1 : b[0] === 'UTC' ? 1 : a[1].localeCompare(b[1])); });
      tzSel.innerHTML = list.map(function (z) { return '<option value="' + esc(z[0]) + '">(' + gmt(z[2]) + ') ' + esc(z[1]) + '</option>'; }).join('');
    }
    fillTz();

    // ---------- time helpers in the chosen zone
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
        case 'month': { var f = t.slice(0, 8) + '01', y = +t.slice(0, 4), m = +t.slice(5, 7); var nx = m === 12 ? (y + 1) + '-01-01' : y + '-' + p2(m + 1) + '-01'; return { from: f, to: addDays(nx, -1) }; }
        case 'range': return { from: st.from || t, to: st.to || addDays(t, 6) };
        default: return { from: t, to: t };
      }
    }
    function cd(ms) {
      if (ms <= 0) return S.now;
      var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
      return (d ? d + (vi ? ' ngày ' : cfg.lang === 'en' ? 'd ' : ' ' + S.left.d + ' ') : '') + p2(h) + ':' + p2(m) + ':' + p2(x);
    }
    function left(ms) {                                  // "còn 1 giờ 12 phút" / "in 1 h 12 min"
      var L = S.left;
      if (ms <= 0) return L.soon;
      var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
      if (d) return L.pre + d + ' ' + L.d + (h ? ' ' + h + ' ' + L.h : '');
      if (h) return L.pre + h + ' ' + L.h + (m ? ' ' + m + ' ' + L.m : '');
      if (m) return L.pre + m + ' ' + L.m;
      return L.pre + (s % 60) + ' ' + L.s;
    }

    // ---------- data
    var live = null, liveAt = 0, failed = false, months = {}, seen = {}, fresh = {}, firstLoad = true, hist = null, histP = null;
    function getJson(u) { return fetch(u, { cache: 'no-cache', headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function track(list) {
      // an actual that appears between two loads marks the row "just released" for 10 min and flashes it once
      var now = Date.now();
      list.forEach(function (e) {
        if (!firstLoad && e.actual && seen[e.id] === '') fresh[e.id] = { at: now, flashed: false };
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
    function fastRefresh() {
      return getJson(cfg.fast).then(function (j) {
        if (!j || !Array.isArray(j.events) || !live || live.fallback) return refresh();
        var byId = {};
        live.events.forEach(function (e, i) { byId[e.id] = i; });
        j.events.forEach(function (e) { if (byId[e.id] != null) live.events[byId[e.id]] = e; else live.events.push(e); });
        live.generated = j.generated; live.snapshotAt = j.snapshotAt || live.snapshotAt; liveAt = Date.now(); failed = false;
        track(j.events); render();
      }).catch(function () { return refresh(); });
    }
    function needMonths() {
      var r = span();
      if (live && live.from && r.from >= live.from && r.to <= live.to) return Promise.resolve();
      var ms = [], m = r.from.slice(0, 7);
      while (m <= r.to.slice(0, 7) && ms.length < 4) { ms.push(m); var y = +m.slice(0, 4), mo = +m.slice(5, 7); m = mo === 12 ? (y + 1) + '-01' : y + '-' + p2(mo + 1); }
      return Promise.all(ms.map(function (k) {
        if (months[k] && Date.now() - months[k].at < 10 * MIN) return null;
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
    function loadHist() {
      if (hist && Date.now() - hist.at < 5 * MIN) return Promise.resolve(hist);
      if (!histP) histP = getJson(cfg.history).then(function (j) { hist = { at: Date.now(), series: (j && j.series) || {} }; histP = null; return hist; })
        .catch(function () { hist = { at: Date.now() - 4 * MIN, series: {}, failed: true }; histP = null; return hist; });
      return histP;
    }
    // high-impact release within −5/+10 min that still waits for its actual → poll live.json every 12 s
    function waitsActual(e) { return e.impact === 'high' && !e.actual && !e.speech && !e.allDay && !e.tentative && !/speaks|statement|press conference|minutes|meeting/i.test(e.title); }
    function hotNow(now) {
      return ((live && live.events) || []).some(function (e) { var t = Date.parse(e.time); return waitsActual(e) && t - now <= HOT_BEFORE && now - t <= HOT_AFTER; });
    }
    function nextHotStart(now) {
      var best = 0;
      ((live && live.events) || []).forEach(function (e) { var s = Date.parse(e.time) - HOT_BEFORE; if (waitsActual(e) && s > now && (!best || s < best)) best = s; });
      return best;
    }

    // ---------- filters
    function cname(c) { return CTY[c] ? CTY[c][0] : c; }
    function ccyKey(c) { return c === 'ALL' ? 'ALL' : cfg.curs.indexOf(c) >= 0 ? c : 'OTHER'; }
    function pass(e) {
      var hol = e.impact === 'hol';
      if (hol) { if (!st.show.hol) return false; }
      else if (e.speech) { if (!st.show.sp) return false; }
      else if (!st.show.ev) return false;
      if (!hol && st.imps.indexOf(e.impact) < 0) return false;
      if (!hol && st.cats && st.cats.indexOf(e.category || 'other') < 0) return false;
      if (st.ctry && st.ctry.indexOf(e.country) < 0) return false;
      var ck = ccyKey(e.currency);
      if (ck !== 'ALL' && st.ccys.indexOf(ck) < 0) return false;
      if (st.q) {
        var c = CTY[e.country] || [];
        var h = fold(e.title + ' ' + (e.title_vi || '') + ' ' + e.currency + ' ' + (c[0] || '') + ' ' + (c[4] || '') + ' ' + (S.cats[e.category] || ''));
        if (st.q.split(/\s+/).some(function (w) { return w && h.indexOf(w) < 0; })) return false;
      }
      return true;
    }

    // ---------- render
    function flag(c) { return '/assets/img/tools/flags/' + ((CTY[c] && CTY[c][3]) || 'world') + '.svg'; }
    function bars(e) {
      if (e.impact === 'hol') return '<span class="ecx-i hol" title="' + esc(S.imp.hol) + '"><i></i><i></i><i></i></span>';
      var l = S.impShort + ': ' + S.imp[e.impact];
      return '<span class="ecx-i i' + IMPN[e.impact] + '" title="' + esc(l) + '" aria-label="' + esc(l) + '"><i></i><i></i><i></i></span>';
    }
    var nextEv = null, nextHi = null, fastMode = false;
    function rowHtml(e, now) {
      var t = Date.parse(e.time), hol = e.impact === 'hol', open = st.open === e.id;
      var timed = !e.allDay && !e.tentative && !hol;
      var fr = fresh[e.id] && now - fresh[e.id].at < 10 * MIN ? fresh[e.id] : null;
      var isNew = fr || (e.actual && e.released && now - Date.parse(e.released) < 30 * MIN && now - t < 3 * 36e5);
      var flash = fr && !fr.flashed; if (flash) fr.flashed = true;
      var cls = 'ecx-r imp-' + e.impact + (hol ? ' is-hol' : '') + (t <= now && timed ? ' is-past' : '') + (e === nextEv ? ' is-next' : '') + (isNew ? ' is-fresh' : '') + (flash ? ' is-flash' : '') + (!timed ? ' is-allday' : '') + (open ? ' is-open' : '');
      var time;
      if (!timed) time = '<time datetime="' + esc(e.time) + '">' + esc(e.tentative ? S.tentative : S.allDay) + '</time>';
      else if (st.cd && t > now) time = '<time datetime="' + esc(e.time) + '" class="ecx-left" data-left="' + t + '" title="' + esc(hm(t)) + '">' + esc(left(t - now)) + '</time>';
      else time = '<time datetime="' + esc(e.time) + '">' + esc(hm(t)) + '</time>' + (e.actual && t <= now ? '<i class="ecx-pub" title="' + esc(S.published) + '" aria-label="' + esc(S.published) + '"></i>' : '');
      var name = vi ? (e.title_vi || e.title) : e.title, ev;
      if (hol) ev = '<span class="ecx-n"><span class="ecx-nt">' + esc(S.holiday) + ' · ' + esc(S.holidayMkt.replace('{c}', cname(e.country))) + '</span><small class="ecx-en">' + esc(name) + '</small></span>';
      else {
        var link = '';
        if (e.currency === 'USD') (cfg.links || []).some(function (l) { if (new RegExp(l.re, 'i').test(e.title)) { link = l.href; return true; } return false; });
        var sub = vi && e.title_vi && e.title_vi !== e.title ? '<small class="ecx-en" lang="en">' + esc(e.title) + '</small>' : '';
        var tag = '';
        if (e === nextEv && !st.cd) tag = '<em class="ecx-cd" data-cd="' + t + '">' + esc(S.in) + ' ' + cd(t - now) + '</em>';
        else if (isNew) tag = '<em class="ecx-new">' + esc(S.released) + '</em>';
        else if (fastMode && waitsActual(e) && t - now <= HOT_BEFORE && now - t <= HOT_AFTER) tag = '<em class="ecx-livetag">' + esc(S.liveNow) + '</em>';
        else if (t <= now && now - t < 2 * 36e5 && !e.actual && e.forecast) tag = '<em class="ecx-wait">' + esc(S.waiting) + '</em>';
        var cat = e.category ? '<b class="ecx-cat c-' + esc(e.category) + '">' + esc(S.cats[e.category] || '') + '</b>' : '';
        ev = '<span class="ecx-n">' + (link ? '<a class="ecx-nt" href="' + esc(link) + '">' + esc(name) + '</a>' : '<span class="ecx-nt">' + esc(name) + '</span>') + cat + tag + sub + '</span>';
      }
      var b = e.better === 'better' ? ' up' : e.better === 'worse' ? ' dn' : e.better === 'same' ? ' eq' : '';
      var bt = e.better ? ' title="' + esc(S[e.better] || '') + '"' : '';
      var prev = esc(e.previous || '') + (e.revised ? ' <s class="ecx-rev" title="' + esc(S.revised + ' ' + e.revised) + '">→ ' + esc(e.revised) + '</s>' : '');
      var c = '<span class="ecx-c"><img src="' + flag(e.country) + '" alt="" width="20" height="14" loading="lazy" decoding="async"><span class="ecx-cn">' + esc(cname(e.country)) + '</span><small>' + esc(e.currency === 'ALL' ? '' : e.currency) + '</small></span>';
      return '<div class="' + cls + '" data-id="' + esc(e.id) + '" tabindex="0" role="button" aria-expanded="' + open + '" aria-label="' + esc(name + ' — ' + S.det.open) + '"><span class="ecx-t">' + time + '</span>' + c + bars(e) + ev +
        '<span class="ecx-v ecx-a' + b + '"' + bt + ' data-l="' + esc(S.col.actual) + '">' + esc(e.actual || '') + '</span>' +
        '<span class="ecx-v ecx-f" data-l="' + esc(S.col.forecast) + '">' + esc(e.forecast || '') + '</span>' +
        '<span class="ecx-v ecx-p" data-l="' + esc(S.col.previous) + '">' + prev + '</span></div>' + (open ? '<div class="ecx-det" data-det="' + esc(e.id) + '">' + detHtml(e) + '</div>' : '');
    }

    // ---------- detail drawer
    function spark(h) {
      var pts = h.slice().reverse().map(function (r) { return num(r[1]); });
      var ok = pts.filter(function (v) { return v != null; });
      if (ok.length < 2) return '';
      var W = 260, H = 64, P = 8, lo = Math.min.apply(null, ok), hi = Math.max.apply(null, ok), rg = hi - lo || 1, n = pts.length;
      var xy = pts.map(function (v, i) { return v == null ? null : [P + (W - 2 * P) * (n === 1 ? 0.5 : i / (n - 1)), H - P - (H - 2 * P) * (v - lo) / rg]; });
      var line = xy.filter(Boolean).map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
      var dots = xy.map(function (p, i) { return p ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (i === n - 1 ? 3.5 : 2.5) + '"' + (i === n - 1 ? ' class="last"' : '') + '/>' : ''; }).join('');
      return '<figure class="ecx-spark"><figcaption>' + esc(S.det.chart) + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(S.det.chart) + '"><path d="' + line + '"/>' + dots + '</svg></figure>';
    }
    function detHtml(e) {
      var D = S.det, now = Date.now(), t = Date.parse(e.time), c = CTY[e.country] || [e.country];
      var about = e.info && cfg.info[e.info] ? cfg.info[e.info] : D.noAbout;
      var s = hist && hist.series[e.sk];
      var next = '';
      if (t > now && !e.actual && !e.allDay) next = dmy(dayKey(t)) + ' · ' + hm(t);
      else if (s && s.n && Date.parse(s.n) > now) next = dmy(dayKey(Date.parse(s.n))) + ' · ' + hm(Date.parse(s.n));
      else if (!hist) next = '…';
      else next = D.notScheduled;
      var facts = [
        [D.country, '<img src="' + flag(e.country) + '" alt="" width="20" height="14"> ' + esc(c[0])],
        [D.currency, esc(e.currency === 'ALL' ? '—' : e.currency)],
        [D.category, esc(e.impact === 'hol' ? S.holiday : S.cats[e.category || 'other'] || '—')],
        [D.importance, bars(e) + ' ' + esc(S.imp[e.impact] || '')],
        [D.freq, esc((e.freq && S.freq[e.freq]) || '—')],
        [D.org, esc(e.org || '—')],
        [D.source, esc(S.src[e.src] || S.src.ff)],
        [D.next, esc(next)],
      ].map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd></div>'; }).join('');
      var hh;
      if (e.impact === 'hol' || e.speech) hh = '';
      else if (!hist) hh = '<p class="ecx-dnote">' + esc(D.histLoading) + '</p>';
      else if (!s || !s.h.length) hh = '<p class="ecx-dnote">' + esc(D.noHist) + '</p>';
      else {
        var rows = s.h.slice(0, 6).map(function (r) {
          var ms = Date.parse(r[0]);
          return '<tr><td>' + dmy(dayKey(ms)) + '</td><td class="v a">' + esc(r[1] || '—') + '</td><td class="v">' + esc(r[2] || '—') + '</td><td class="v">' + esc(r[3] || '—') + '</td></tr>';
        }).join('');
        hh = '<div class="ecx-hist"><table><thead><tr><th>' + esc(D.date) + '</th><th class="v">' + esc(S.col.actual) + '</th><th class="v">' + esc(S.col.forecast) + '</th><th class="v">' + esc(S.col.previous) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' + spark(s.h.slice(0, 6)) + '</div>';
      }
      return '<div class="ecx-dg"><div class="ecx-dabout"><h4>' + esc(D.about) + '</h4><p>' + esc(about) + '</p><dl class="ecx-facts">' + facts + '</dl></div>' +
        (hh ? '<div class="ecx-dhist"><h4>' + esc(D.history) + '</h4>' + hh + '</div>' : '') + '</div>' +
        '<button type="button" class="ecx-lnk ecx-dclose" data-x="dclose">' + esc(D.close) + '</button>';
    }
    function toggle(id) {
      st.open = st.open === id ? null : id;
      render();
      if (st.open) {
        loadHist().then(function () { var box = root.querySelector('[data-det="' + st.open + '"]'); var e = allEvents().filter(function (x) { return x.id === st.open; })[0]; if (box && e) box.innerHTML = detHtml(e); });
      }
    }

    function render() {
      var now = Date.now(), r = span(), today = todayKey();
      fastMode = hotNow(now);
      // controls
      root.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === st.view)); });
      root.querySelectorAll('[data-imp]').forEach(function (b) { b.setAttribute('aria-pressed', String(st.imps.indexOf(b.getAttribute('data-imp')) >= 0)); });
      root.querySelectorAll('[data-ccy]').forEach(function (b) { var c = b.getAttribute('data-ccy'); b.setAttribute('aria-pressed', String(c === '*' ? st.ccys.length === CCYS.length : st.ccys.indexOf(c) >= 0)); });
      var n = activeCount(), bd = $('badge'); bd.hidden = !n; bd.textContent = String(n);
      $('open').setAttribute('aria-label', S.filters + (n ? ' (' + n + ' ' + S.active + ')' : ''));
      var rg = $('range'); rg.hidden = st.view !== 'range';
      if (st.view === 'range') { if (document.activeElement !== $('from')) $('from').value = r.from; if (document.activeElement !== $('to')) $('to').value = r.to; }
      // status line
      var stx = $('stxt'), stp = $('status');
      var at = live && (live.snapshotAt || live.generated);
      stp.classList.toggle('is-off', !(live && live.pending) && (failed || !!(live && live.fallback)));
      stp.classList.toggle('is-wait', !!(live && live.pending));
      stp.classList.toggle('is-fast', fastMode && !failed);
      stx.textContent = live && live.pending ? S.loading : (failed || (live && live.fallback) ? S.offline + ' · ' : S.live + (fastMode ? ' · ' + S.liveNow : '') + ' · ') + S.updated + ' ' + (at ? hm(Date.parse(at)) + ' ' + dmy(dayKey(Date.parse(at))) : '—');
      $('tzn').textContent = gmt(offMin(st.tz, now)) + (st.cd ? ' · ' + S.countdown : '');
      // events in range
      var all = allEvents();
      var inRange = all.filter(function (e) { var k = dayKey(Date.parse(e.time)); return k >= r.from && k <= r.to; });
      var list = inRange.filter(pass);
      nextEv = all.filter(pass).find(function (e) { return Date.parse(e.time) > now && !e.allDay && !e.tentative && e.impact !== 'hol'; }) || null;
      nextHi = all.filter(pass).find(function (e) { return e.impact === 'high' && Date.parse(e.time) > now && !e.allDay && !e.tentative; }) || null;
      // banner
      var nb = $('next');
      if (nextHi) {
        var nt = Date.parse(nextHi.time);
        nb.hidden = false;
        nb.innerHTML = '<span class="ecx-nk">' + esc(S.next) + '</span><span class="ecx-nm"><img src="' + flag(nextHi.country) + '" alt="" width="20" height="14">' + esc(cname(nextHi.country)) + ' · ' + esc(vi ? nextHi.title_vi || nextHi.title : nextHi.title) + '</span>' +
          '<span class="ecx-nw">' + esc(S.dow[dowOf(dayKey(nt))]) + ' ' + dmy(dayKey(nt)).slice(0, 5) + ' · ' + hm(nt) + '</span><b class="ecx-cd" data-cd="' + nt + '">' + cd(nt - now) + '</b>';
        nb.setAttribute('data-id', nextHi.id);
      } else nb.hidden = true;
      // list grouped by day (sticky day headers)
      var box = $('list');
      if (!inRange.length) { box.innerHTML = '<p class="ecx-empty">' + esc(live && live.pending ? S.loading : S.empty) + '</p>'; return; }
      if (!list.length) { box.innerHTML = '<p class="ecx-empty">' + esc(S.noMatch) + ' <button type="button" class="ecx-go" data-x="resetall">' + esc(S.resetAll) + '</button></p>'; return; }
      var days = [], by = {};
      list.forEach(function (e) { var k = dayKey(Date.parse(e.time)); if (!by[k]) { by[k] = []; days.push(k); } by[k].push(e); });
      var focusId = document.activeElement && document.activeElement.getAttribute && root.contains(document.activeElement) ? document.activeElement.getAttribute('data-id') : null;
      box.innerHTML = days.map(function (k) {
        var hiN = by[k].filter(function (e) { return e.impact === 'high'; }).length;
        return '<section class="ecx-day' + (k === today ? ' is-today' : k < today ? ' is-pastday' : '') + '"><h2 class="ecx-dh"><b>' + esc(S.dow[dowOf(k)]) + ', ' + dmy(k) + '</b>' + (k === today ? '<em>' + esc(S.today) + '</em>' : '') +
          '<small>' + by[k].length + ' ' + esc(S.events) + (hiN ? ' · <span class="ecx-hn">' + hiN + ' ' + esc(S.imp.high.toLowerCase()) + '</span>' : '') + '</small></h2>' +
          by[k].map(function (e) { return rowHtml(e, now); }).join('') + '</section>';
      }).join('');
      if (focusId) { var fr = box.querySelector('.ecx-r[data-id="' + focusId + '"]'); if (fr) fr.focus({ preventScroll: true }); }
    }
    // countdowns tick every second without re-rendering; a release that passes triggers a render
    setInterval(function () {
      var now = Date.now(), again = false;
      root.querySelectorAll('[data-cd]').forEach(function (el) {
        var t = +el.getAttribute('data-cd'), txt = cd(t - now);
        if (t - now < -1000) again = true;
        el.textContent = el.tagName === 'EM' ? S.in + ' ' + txt : txt;
      });
      root.querySelectorAll('[data-left]').forEach(function (el) {
        var t = +el.getAttribute('data-left'), txt = left(t - now);
        if (t - now < -1000) again = true;
        if (el.textContent !== txt) el.textContent = txt;
      });
      if (again) render();
    }, 1000);

    // ---------- filter panel
    var lastFocus = null;
    function fillPanel() {
      panel.querySelectorAll('input[name="ctry"]').forEach(function (i) { i.checked = !st.ctry || st.ctry.indexOf(i.value) >= 0; });
      panel.querySelectorAll('input[name="imp"]').forEach(function (i) { i.checked = st.imps.indexOf(i.value) >= 0; });
      panel.querySelectorAll('input[name="cat"]').forEach(function (i) { i.checked = !st.cats || st.cats.indexOf(i.value) >= 0; });
      panel.querySelectorAll('input[name="show"]').forEach(function (i) { i.checked = !!st.show[i.value]; });
      tzSel.value = st.tz; $('cd').checked = st.cd;
    }
    function readPanel() {
      var pick = function (name) { var a = []; panel.querySelectorAll('input[name="' + name + '"]').forEach(function (i) { if (i.checked) a.push(i.value); }); return a; };
      var c = pick('ctry'), k = pick('cat'), sh = pick('show');
      st.ctry = c.length === ALLC.length ? null : c;
      st.cats = k.length === cfg.cats.length ? null : k;
      st.imps = pick('imp');
      st.show = { ev: sh.indexOf('ev') >= 0, hol: sh.indexOf('hol') >= 0, sp: sh.indexOf('sp') >= 0 };
      if (tzOk(tzSel.value)) st.tz = tzSel.value;
      st.cd = $('cd').checked;
    }
    function filterCountries() {
      var q = fold($('cq').value.trim());
      panel.querySelectorAll('.ecx-cty').forEach(function (l) { l.hidden = !!q && fold(l.getAttribute('data-name') + ' ' + l.textContent).indexOf(q) < 0; });
      panel.querySelectorAll('.ecx-rg').forEach(function (f) { f.hidden = !f.querySelector('.ecx-cty:not([hidden])'); });
    }
    function openPanel() {
      lastFocus = document.activeElement;
      fillPanel(); $('cq').value = ''; filterCountries();
      panel.hidden = false; ov.hidden = false;
      document.documentElement.classList.add('ecx-lock');
      requestAnimationFrame(function () { panel.classList.add('is-in'); ov.classList.add('is-in'); });
      $('close').focus();
    }
    function closePanel() {
      panel.classList.remove('is-in'); ov.classList.remove('is-in');
      panel.hidden = true; ov.hidden = true;
      document.documentElement.classList.remove('ecx-lock');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    panel.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); closePanel(); return; }
      if (ev.key !== 'Tab') return;
      var f = [].slice.call(panel.querySelectorAll('button, input, select')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    });
    $('cq').addEventListener('input', filterCountries);
    ov.addEventListener('click', closePanel);

    // ---------- events
    function go() { persist(); needMonths().then(render); render(); }
    function onClick(ev) {
      var b = ev.target.closest('button');
      if (b && (root.contains(b) || panel.contains(b))) {
        var x = b.getAttribute('data-x');
        if (b.hasAttribute('data-view')) { st.view = b.getAttribute('data-view'); if (st.view === 'range' && !st.from) { var t = todayKey(); st.from = mondayOf(t); st.to = addDays(mondayOf(t), 13); } go(); }
        else if (b.hasAttribute('data-imp')) { var k = b.getAttribute('data-imp'), i = st.imps.indexOf(k); if (i >= 0) st.imps.splice(i, 1); else st.imps.push(k); go(); }
        else if (b.hasAttribute('data-ccy')) {
          var c = b.getAttribute('data-ccy');
          if (c === '*') st.ccys = st.ccys.length === CCYS.length ? [] : CCYS.slice();
          else { var j = st.ccys.indexOf(c); if (j >= 0) st.ccys.splice(j, 1); else st.ccys.push(c); }
          go();
        }
        else if (x === 'go') {
          var f = $('from').value, to = $('to').value;
          if (f && to) { if (to < f) { var y = f; f = to; to = y; } if ((Date.parse(to) - Date.parse(f)) / DAY > 61) to = addDays(f, 61); st.from = f; st.to = to; st.view = 'range'; go(); }
        }
        else if (x === 'open') openPanel();
        else if (x === 'close') closePanel();
        else if (x === 'apply') { readPanel(); closePanel(); go(); }
        else if (x === 'reset') { var d = defaults(); Object.keys(d).forEach(function (kk) { st[kk] = d[kk]; }); fillPanel(); go(); }
        else if (x === 'call' || x === 'cnone') panel.querySelectorAll('.ecx-cty:not([hidden]) input').forEach(function (i) { i.checked = x === 'call'; });
        else if (x === 'resetall') { var d2 = defaults(); Object.keys(d2).forEach(function (kk) { st[kk] = d2[kk]; }); st.q = ''; $('q').value = ''; go(); }
        else if (x === 'dclose') toggle(st.open);
        return;
      }
      if (ev.target.closest('a')) return;                                  // explainer links navigate
      var row = ev.target.closest('.ecx-r[data-id]');
      if (row && root.contains(row) && !ev.target.closest('.ecx-det')) toggle(row.getAttribute('data-id'));
    }
    root.addEventListener('click', onClick);
    panel.addEventListener('click', onClick);
    root.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('ecx-r')) { ev.preventDefault(); toggle(ev.target.getAttribute('data-id')); }
    });
    $('next').addEventListener('click', function () {
      var id = this.getAttribute('data-id'), row = id && root.querySelector('.ecx-r[data-id="' + id + '"]');
      if (!row && nextHi) { st.view = 'week'; go(); row = root.querySelector('.ecx-r[data-id="' + id + '"]'); }
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    var qt = null;
    $('q').addEventListener('input', function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { st.q = fold(v.trim()); render(); }, 120); });
    ['from', 'to'].forEach(function (k) { $(k).addEventListener('keydown', function (e) { if (e.key === 'Enter') $('go').click(); }); });

    // ---------- auto refresh: 60 s while visible; 12 s (live.json) around a high-impact release; at once when the tab comes back
    var timer = null;
    function plan() {
      clearTimeout(timer);
      var now = Date.now(), hot = hotNow(now), delay = hot ? FAST_POLL : SLOW_POLL;
      if (!hot) { var nh = nextHotStart(now); if (nh && nh - now < delay) delay = Math.max(1000, nh - now); }
      timer = setTimeout(poll, delay);
    }
    function poll() {
      if (document.hidden) { plan(); return; }
      (hotNow(Date.now()) ? fastRefresh() : refresh()).then(plan, plan);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - liveAt > (hotNow(Date.now()) ? FAST_POLL : SLOW_POLL)) poll(); });
    live = { events: cfg.fb || [], from: '', to: '', generated: cfg.fbAt, fallback: true, pending: true };
    render();   // fallback copy first (no flash of an empty list), then the live file
    refresh().then(plan, plan);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

// Full calendar: TradingView's own embeddable events widget (their data, shown in their frame), beside our calendar.
(function () {
  var bar = document.querySelector('[data-ecx-src]'), box = document.querySelector('[data-ecx-tv]'), own = document.querySelector('[data-ecx]');
  if (!bar || !box || !own) return;
  var KEY = 'bct-ecal-src', host = box.querySelector('.tradingview-widget-container'), fail = box.querySelector('.ecx-tvfail'), drawn = '';
  function theme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function draw() {
    var t = theme();
    if (drawn === t) return;
    drawn = t;
    host.textContent = '';
    var w = document.createElement('div'); w.className = 'tradingview-widget-container__widget'; host.appendChild(w);
    var s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
    s.async = true;
    s.onerror = function () { drawn = ''; fail.hidden = false; };
    s.textContent = JSON.stringify({
      colorTheme: t, isTransparent: false, width: '100%', height: Math.round(Math.max(560, Math.min(900, window.innerHeight * 0.8))), locale: box.getAttribute('data-lang'),
      importanceFilter: '-1,0,1', countryFilter: 'us,eu,gb,jp,au,nz,ca,ch,cn,de,fr,it,es,in,kr,hk,sg,br,za,mx,ru,tr,id,sa',
    });
    host.appendChild(s);
    fail.hidden = true;
  }
  function show(k) {
    var full = k !== 'own';
    box.hidden = !full; own.hidden = full;
    Array.prototype.forEach.call(bar.querySelectorAll('[data-src]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-src') === (full ? 'full' : 'own'))); });
    if (full) draw();
  }
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('[data-src]');
    if (!b) return;
    var k = b.getAttribute('data-src');
    try { localStorage.setItem(KEY, k); } catch (err) { /* private window */ }
    show(k);
  });
  new MutationObserver(function () { if (!box.hidden) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (err) { /* private window */ }
  show(saved === 'own' ? 'own' : 'full');
})();
