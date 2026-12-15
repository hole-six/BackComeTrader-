/* T4-tools: forex session engine — exact port of backcom.io module 99967 (market list, DST-aware session windows
   clipped to the interbank week 17:00 Sun → 17:00 Fri New York, overlaps, 15-minute EURUSD activity profile). */
(function (root) {
  'use strict';
  var MARKETS = [
    { key: 'vietnam', viOnly: true, nameVi: 'Việt Nam', nameEn: 'Vietnam', flag: 'vn', tz: 'Asia/Ho_Chi_Minh', open: 8, close: 17, major: false },
    { key: 'sydney', nameVi: 'Sydney', nameEn: 'Sydney', flag: 'au.country', tz: 'Australia/Sydney', open: 7, close: 16, major: true, color: '#5B8DEF' },
    { key: 'tokyo', nameVi: 'Tokyo', nameEn: 'Tokyo', flag: 'jp', tz: 'Asia/Tokyo', open: 9, close: 18, major: true, color: '#E4605F' },
    { key: 'hongkong', nameVi: 'Hong Kong', nameEn: 'Hong Kong', flag: 'hk.country', tz: 'Asia/Hong_Kong', open: 8, close: 17, major: false },
    { key: 'shanghai', nameVi: 'Thượng Hải', nameEn: 'Shanghai', flag: 'cn', tz: 'Asia/Shanghai', open: 8, close: 17, major: false },
    { key: 'shenzhen', nameVi: 'Thâm Quyến', nameEn: 'Shenzhen', flag: 'cn', tz: 'Asia/Shanghai', open: 8, close: 17, major: false },
    { key: 'mumbai', nameVi: 'Mumbai', nameEn: 'Mumbai', flag: 'in.country', tz: 'Asia/Kolkata', open: 9, close: 18, major: false },
    { key: 'frankfurt', nameVi: 'Frankfurt', nameEn: 'Frankfurt', flag: 'de', tz: 'Europe/Berlin', open: 8, close: 17, major: false },
    { key: 'zurich', nameVi: 'Zurich', nameEn: 'Zurich', flag: 'ch.country', tz: 'Europe/Zurich', open: 9, close: 18, major: false },
    { key: 'london', nameVi: 'London', nameEn: 'London', flag: 'gb.country', tz: 'Europe/London', open: 8, close: 17, major: true, color: '#F2A33C' },
    { key: 'newyork', nameVi: 'New York', nameEn: 'New York', flag: 'us.country', tz: 'America/New_York', open: 8, close: 17, major: true, color: '#8E7AE6' },
    { key: 'toronto', nameVi: 'Toronto', nameEn: 'Toronto', flag: 'ca.country', tz: 'America/Toronto', open: 8, close: 17, major: false },
  ];
  var isGlobal = function (l) { return l !== 'vi'; }; // every language but Vietnamese shows the international market list
  var majors = function (list) { return (list || MARKETS).filter(function (m) { return m.major; }); };
  var WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  var fmtCache = new Map();
  function parts(ts, tz) {
    var f = fmtCache.get(tz);
    if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }); fmtCache.set(tz, f); }
    var o = {};
    f.formatToParts(new Date(ts)).forEach(function (p) { o[p.type] = p.value; });
    var h = o.hour === '24' ? '00' : o.hour, wd = o.weekday || '';
    return { year: +o.year, month: +o.month, day: +o.day, hour: +h, minute: +o.minute, second: +o.second, weekday: WD[wd] || 0, weekdayShort: wd };
  }
  function offsetMin(ts, tz) { var p = parts(ts, tz); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ts) / 6e4); }
  function zonedTs(y, mo, d, h, mi, tz) { var s = Date.UTC(y, mo - 1, d, h, mi), o = offsetMin(s, tz), o2 = offsetMin(s - 6e4 * o, tz); return s - 6e4 * o2; }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var NY = 'America/New_York';
  function forexWeek(ts) {
    var p = parts(ts, NY), sun = Date.UTC(p.year, p.month - 1, p.day - p.weekday);
    var at = function (k, h) { var d = new Date(sun + 864e5 * k); return zonedTs(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, 0, NY); };
    var fri = at(5, 17);
    return ts >= fri ? { open: at(7, 17), close: at(12, 17) } : { open: at(0, 17), close: fri };
  }
  function windows(m, ts) {
    var raw = [];
    for (var k = -2; k <= 3; k++) {
      var p = parts(ts + 864e5 * k, m.tz), o = zonedTs(p.year, p.month, p.day, m.open, 0, m.tz), c = zonedTs(p.year, p.month, p.day, m.close, 0, m.tz), wd = parts(o, m.tz).weekday;
      if (wd !== 0 && wd !== 6) raw.push({ open: o, close: c });
    }
    raw.sort(function (a, b) { return a.open - b.open; });
    var out = [];
    raw.forEach(function (w) { var fw = forexWeek(w.open), a = Math.max(w.open, fw.open), b = Math.min(w.close, fw.close); if (b > a) out.push({ open: a, close: b }); });
    return out;
  }
  function state(m, ts) {
    var ws = windows(m, ts), cur = null, next = null;
    for (var i = 0; i < ws.length; i++) { var w = ws[i]; if (ts >= w.open && ts < w.close) { cur = w; break; } if (ts < w.open) { next = w; break; } }
    if (cur) return { open: true, until: cur.close, window: cur };
    if (!next) for (var j = 0; j < ws.length; j++) if (ws[j].open > ts) { next = ws[j]; break; }
    return { open: false, until: next ? next.open : null, window: next };
  }
  function dayStart(ts, tz) { var p = parts(ts, tz); return zonedTs(p.year, p.month, p.day, 0, 0, tz); }
  var PROFILE = {
    bst: [.568, .456, .42, .504, .549, .484, .506, .475, .445, .381, .377, .364, .367, .34, .337, .322, .316, .29, .305, .329, .388, .362, .408, .44, .615, .567, .594, .599, .717, .645, .631, .625, .692, .638, .616, .62, .626, .554, .55, .548, .552, .51, .496, .533, .58, .542, .574, .656, .707, .702, .781, .785, .83, .774, .979, .933, 1, .905, .866, .956, .931, .81, .774, .701, .68, .62, .592, .559, .581, .504, .491, .484, .513, .478, .454, .488, .461, .415, .414, .477, .333, .241, .181, .157, .03, .045, .075, .08, .212, .161, .148, .146, .209, .183, .206, .273],
    gmt: [.438, .377, .424, .489, .559, .492, .491, .456, .444, .399, .408, .386, .366, .363, .341, .319, .298, .307, .292, .319, .334, .341, .366, .415, .446, .452, .43, .428, .584, .545, .581, .621, .75, .663, .668, .648, .662, .617, .619, .6, .587, .551, .556, .566, .562, .528, .55, .584, .622, .547, .571, .68, .745, .738, 1, .875, .898, .809, .968, .933, .989, .904, .886, .961, .893, .795, .775, .704, .744, .663, .635, .617, .616, .55, .527, .542, .547, .48, .492, .552, .459, .381, .36, .413, .271, .218, .142, .162, .077, .104, .119, .156, .244, .17, .18, .18],
  };
  function activity(ts, tz, list) {
    var prof = PROFILE[offsetMin(ts, 'Europe/London') === 60 ? 'bst' : 'gmt'];
    var mk = majors(list), d0 = dayStart(ts, tz), d1 = d0 + 864e5, cnt = new Array(96).fill(0);
    mk.forEach(function (m) {
      windows(m, ts).forEach(function (w) {
        var a = Math.max(w.open, d0), b = Math.min(w.close, d1);
        if (b <= a) return;
        for (var i = 0; i < 96; i++) { var s = d0 + 9e5 * i; if (Math.min(b, s + 9e5) - Math.max(a, s) > 0) cnt[i]++; }
      });
    });
    var nowI = Math.min(95, Math.floor((ts - d0) / 9e5)), out = [];
    for (var i = 0; i < 96; i++) {
      var c = cnt[i], v = prof[Math.floor((((d0 + 9e5 * i) % 864e5) + 864e5) % 864e5 / 9e5)] || 0, mins = 15 * i;
      out.push({ level: Math.min(3, c), openCount: c, isNow: i === nowI, heightPct: c ? Math.round(6 + 94 * v) : 8, volume: v, volumePct: Math.round(100 * v), label: pad(Math.floor(mins / 60)) + ':' + pad(mins % 60) });
    }
    return out;
  }
  function overlaps(ts, tz, list) {
    var mk = majors(list), d0 = dayStart(ts, tz), d1 = d0 + 864e5, cuts = new Set([d0, d1]), segs = [];
    mk.forEach(function (m) { windows(m, ts).forEach(function (w) { var a = Math.max(w.open, d0), b = Math.min(w.close, d1); if (b > a) { segs.push({ key: m.key, open: a, close: b }); cuts.add(a); cuts.add(b); } }); });
    var c = Array.from(cuts).sort(function (a, b) { return a - b; }), res = [];
    for (var i = 0; i < c.length - 1; i++) {
      var a = c[i], b = c[i + 1];
      if (b <= a) continue;
      var keys = mk.filter(function (m) { return segs.some(function (s) { return s.key === m.key && s.open < b && s.close > a; }); }).map(function (m) { return m.key; });
      if (keys.length < 2) continue;
      var last = res[res.length - 1];
      if (last && last.end === a && last.keys.join() === keys.join()) last.end = b; else res.push({ start: a, end: b, keys: keys });
    }
    return res;
  }
  function progress(st, ts) {
    var len = st.window ? st.window.close - st.window.open : 0;
    return Math.max(0, Math.min(1, st.open && len && st.window ? (ts - st.window.open) / len : st.until ? 1 - Math.min(1, (st.until - ts) / 864e5) : 0));
  }
  function clock(ts, tz, h24) { var p = parts(ts, tz), h = p.hour; if (h24) return pad(h) + ':' + pad(p.minute); var ap = h >= 12 ? 'PM' : 'AM', x = h % 12; if (x === 0) x = 12; return x + ':' + pad(p.minute) + ' ' + ap; }
  function duration(ms) { if (ms < 0) ms = 0; var s = Math.floor(ms / 1e3), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + 'd ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s % 60); }
  function offsetLabel(min) { var a = Math.abs(min), h = Math.floor(a / 60), m = a % 60; return 'GMT' + (min < 0 ? '-' : '+') + h + (m ? ':' + (m < 10 ? '0' : '') + m : ''); }
  function weekendClosed(ts, list) { return !majors(list).some(function (m) { return state(m, ts).open; }); }
  function marketName(m, l, names) { return names && names[m.key] ? names[m.key] : isGlobal(l) ? m.nameEn : m.nameVi; } // names: city names of a translated language (page config x.market)
  function forLocale(l) { var g = isGlobal(l); return MARKETS.filter(function (m) { return !(g && m.viOnly); }); }
  var ALIASES = { 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv' };
  function viewerTz() { var z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { z = ''; } z = z || 'UTC'; return ALIASES[z] || z; }
  root.BCFX = { MARKETS: MARKETS, majors: majors, parts: parts, offsetMin: offsetMin, forexWeek: forexWeek, windows: windows, state: state, dayStart: dayStart,
    activity: activity, overlaps: overlaps, progress: progress, clock: clock, duration: duration, offsetLabel: offsetLabel, weekendClosed: weekendClosed,
    marketName: marketName, forLocale: forLocale, isGlobal: isGlobal, viewerTz: viewerTz, pad: pad };
})(typeof window !== 'undefined' ? window : globalThis);
