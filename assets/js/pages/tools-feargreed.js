/* Crypto Fear & Greed Index tool (/vi/tools/chi-so-so-hai-tham-lam, /en/tools/fear-greed-index, /app/tools/fear-greed-index).
   Data: /data/sentiment/fear-greed.json, written by the API job server/integrations/hub-sentiment.mjs from CoinMarketCap's
   official API (the CMC Crypto Fear and Greed Index, the one Binance shows; ~every 15 min). File shape: see that module.
   The page ships a build-time render + the snapshot file (src/data/tools/feargreed.json); the browser reloads the live
   file on load and every 5 min. Offline: the snapshot is re-rendered against the current time, so its stale notice shows.
   Runs in the browser and in Node (build-time SSR and tests use BCFG.render). */
(function (root) {
  'use strict';
  var KEYS = ['xfear', 'fear', 'neutral', 'greed', 'xgreed'];
  var BAND_MSG = { xfear: 'bandXfear', fear: 'bandFear', neutral: 'bandNeutral', greed: 'bandGreed', xgreed: 'bandXgreed' };
  var DEF_ZONES = [[0, 19, 'xfear'], [20, 39, 'fear'], [40, 59, 'neutral'], [60, 79, 'greed'], [80, 100, 'xgreed']];
  var RANGES = [['7', 7], ['30', 30], ['365', 366]];
  var TZ_MS = 7 * 3600e3; // times are shown in Vietnam time (UTC+7, no DST) on both languages, with the zone named
  var MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MON = MON_EN; // MON: month names of a translated language (setMonths), English otherwise
  function setMonths(a) { MON = Array.isArray(a) && a.length === 12 ? a : MON_EN; }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(t, p) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); }
  function pad(n) { return ('0' + n).slice(-2); }
  function r1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function zonesOf(f) { return f && Array.isArray(f.zones) && f.zones.length === 5 ? f.zones : DEF_ZONES; }
  function keyOf(v, zones) { for (var i = 0; i < zones.length; i++) if (v <= zones[i][1]) return zones[i][2]; return 'xgreed'; }
  function idx(k) { var i = KEYS.indexOf(k); return i < 0 ? 0 : i; }
  function col(k) { return 'var(--color-gauge-' + (idx(k) + 1) + ')'; }
  function label(k, M) { return M[BAND_MSG[k]] || k; }
  // "2026-12-04" → 04/12/2026 | 4 Dec 2026 (short: 04/12 | 4 Dec)
  function dayLabel(day, lang, short) {
    var y = day.slice(0, 4), m = +day.slice(5, 7), d = +day.slice(8, 10);
    if (lang === 'vi') return pad(d) + '/' + pad(m) + (short ? '' : '/' + y);
    return d + ' ' + MON[m - 1] + (short ? '' : ' ' + y);
  }
  function timeLabel(ms, lang) {
    var t = new Date(ms + TZ_MS), hm = pad(t.getUTCHours()) + ':' + pad(t.getUTCMinutes());
    var day = t.toISOString().slice(0, 10);
    return lang === 'vi' ? hm + ' · ' + dayLabel(day, lang) : hm + ', ' + dayLabel(day, lang);
  }
  function chip(k, M) { return '<span class="fg-chip fg-z' + (idx(k) + 1) + '">' + esc(label(k, M)) + '</span>'; }
  function signed(n) { return n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0'; }

  // ---------------------------------------------------------------- gauge (semicircle, centre 120,120, r 100)
  function pt(deg, r) { var a = deg * Math.PI / 180; return r1(120 - r * Math.cos(a)) + ' ' + r1(120 - r * Math.sin(a)); }
  function gauge(f, M) {
    var zones = zonesOf(f), v = f.now.v, k = f.now.k || keyOf(v, zones);
    var arcs = zones.map(function (z, i) {
      var a0 = z[0] * 1.8 + (i ? 0.9 : 0), a1 = (i === zones.length - 1 ? 100 : zones[i + 1][0]) * 1.8 - (i === zones.length - 1 ? 0 : 0.9);
      var on = z[2] === k;
      return '<path class="fg-arc' + (on ? ' is-on' : '') + '" d="M' + pt(a0, 100) + ' A100 100 0 0 1 ' + pt(a1, 100) + '" style="stroke:' + col(z[2]) + '"></path>';
    }).join('');
    var ticks = zones.slice(1).map(function (z) {
      return '<text class="fg-tick" x="' + pt(z[0] * 1.8, 117).split(' ')[0] + '" y="' + pt(z[0] * 1.8, 117).split(' ')[1] + '" text-anchor="middle" dominant-baseline="middle">' + z[0] + '</text>';
    }).join('');
    var angle = (-90 + v * 1.8).toFixed(1);
    return '<svg viewBox="0 0 240 134" class="fg-gauge" role="img" aria-label="' + esc(fmt(M.gaugeAria, { value: v, label: label(k, M) })) + '">' +
      '<path class="fg-track" d="M' + pt(0, 100) + ' A100 100 0 0 1 ' + pt(180, 100) + '"></path>' + arcs + ticks +
      '<g class="bcfg-needle" style="--bcfg-angle:' + angle + 'deg"><path d="M120 120 L116.5 117 L120 40 L123.5 117 Z" class="fg-fill-ink"></path><circle cx="120" cy="120" r="6.5" class="fg-hub" stroke-width="3"></circle></g>' +
      '<text x="20" y="132" class="fg-axis" text-anchor="middle">0</text><text x="220" y="132" class="fg-axis" text-anchor="middle">100</text></svg>';
  }

  // ---------------------------------------------------------------- history chart
  function rowsFor(f, range) {
    var h = (f.history || []).filter(function (r) { return r && isFinite(r[1]); });
    var n = (RANGES.filter(function (x) { return x[0] === String(range); })[0] || RANGES[1])[1];
    return h.slice(-n);
  }
  function smooth(P) {
    var d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function xTicks(rows, lang, range) {
    var n = rows.length, want = range === '7' ? n : 5, out = [];
    if (n < 2) return rows.map(function (r) { return [50, dayLabel(r[0], lang, true)]; });
    for (var i = 0; i < want; i++) {
      var j = Math.round(i * (n - 1) / (want - 1)), r = rows[j];
      var txt = range === '365' ? (lang === 'vi' ? 'T' + (+r[0].slice(5, 7)) + '/' + r[0].slice(2, 4) : MON[+r[0].slice(5, 7) - 1] + ' ' + r[0].slice(2, 4)) : dayLabel(r[0], lang, true);
      out.push([j / (n - 1) * 100, txt]);
    }
    return out;
  }
  function chart(f, lang, M, range) {
    var rows = rowsFor(f, range), zones = zonesOf(f), n = rows.length;
    if (!n) return '<p class="fg-empty">' + esc(M.empty) + '</p>';
    var vals = rows.map(function (r) { return r[1]; });
    var st = { high: Math.max.apply(null, vals), low: Math.min.apply(null, vals), avg: Math.round(vals.reduce(function (a, x) { return a + x; }, 0) / n), days: n };
    var bands = zones.map(function (z, i) {
      var top = i === zones.length - 1 ? 100 : zones[i + 1][0];
      return '<rect x="0" y="' + (100 - top) * 2 + '" width="1000" height="' + (top - z[0]) * 2 + '" style="fill:' + col(z[2]) + '" class="fg-band"></rect>';
    }).join('');
    var grid = zones.slice(1).map(function (z) { return '<line x1="0" x2="1000" y1="' + (100 - z[0]) * 2 + '" y2="' + (100 - z[0]) * 2 + '" class="fg-gridl"></line>'; }).join('');
    var P = rows.map(function (r, i) { return [n > 1 ? i / (n - 1) * 1000 : 500, 200 - r[1] * 2]; });
    var line = n > 60 ? 'M' + P.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L') : smooth(P);
    var svg = '<svg viewBox="0 0 1000 200" preserveAspectRatio="none" class="fg-svg" aria-hidden="true">' + bands + grid +
      '<path d="' + line + ' L1000 200 L0 200 Z" class="fg-area"></path><path d="' + line + '" class="fg-line" vector-effect="non-scaling-stroke"></path></svg>';
    var dots = n <= 31 ? rows.map(function (r, i) {
      var k = keyOf(r[1], zones);
      return '<span aria-hidden="true" class="fg-dot' + (i === n - 1 ? ' is-last' : '') + '" style="left:' + (n > 1 ? r1(i / (n - 1) * 100) : 50) + '%;top:' + (100 - r[1]) + '%;background:' + col(k) + '"></span>';
    }).join('') : '<span aria-hidden="true" class="fg-dot is-last" style="left:100%;top:' + (100 - rows[n - 1][1]) + '%;background:' + col(keyOf(rows[n - 1][1], zones)) + '"></span>';
    var yax = [100].concat(zones.slice(1).map(function (z) { return z[0]; }).reverse(), [0]).map(function (v) { return '<span style="top:' + (100 - v) + '%">' + v + '</span>'; }).join('');
    var xs = xTicks(rows, lang, range).map(function (t, i, a) { return '<span style="left:' + r1(t[0]) + '%" class="' + (i === 0 ? 'is-first' : i === a.length - 1 ? 'is-last' : '') + '">' + esc(t[1]) + '</span>'; }).join('');
    var tabs = RANGES.map(function (r) { return '<button type="button" data-fg-range="' + r[0] + '" aria-pressed="' + (r[0] === String(range)) + '">' + esc(M['range' + r[0]]) + '</button>'; }).join('');
    return '<div class="fg-hist-head"><span class="fg-hist-t">' + esc(M.historyTitle) + '</span><div class="fg-tabs" role="group" aria-label="' + esc(M.historyTitle) + '">' + tabs + '</div></div>' +
      '<p class="fg-hist-s">' + esc(fmt(M.historyStats, st)) + '</p>' +
      '<div class="fg-chart"><div class="fg-yaxis" aria-hidden="true">' + yax + '</div><div class="fg-plot" tabindex="0" role="img" aria-label="' + esc(fmt(M.chartAria, st)) + '">' + svg + dots +
      '<span class="fg-cross" hidden></span><span class="fg-tip" hidden></span></div></div><div class="fg-xaxis" aria-hidden="true">' + xs + '</div>';
  }

  // ---------------------------------------------------------------- whole tool
  function render(f, lang, M, opt) {
    opt = opt || {};
    if (!f || !f.now || !isFinite(f.now.v)) return '<p class="fg-empty">' + esc(f ? M.empty : M.sourceDown) + '</p>';
    var zones = zonesOf(f), now = f.now, k = now.k || keyOf(now.v, zones), nowMs = opt.nowMs || Date.now();
    var cmc = f.src !== 'alternative.me', src = f.source || {};
    var stale = nowMs - now.t > 2 * 3600e3;
    var srcLine = fmt(esc(cmc ? M.sourceCmc : M.sourceAlt), {})
      .replace(/&lt;source&gt;(.*?)&lt;\/source&gt;/, '<a href="' + esc(src.url || (cmc ? 'https://coinmarketcap.com/charts/fear-and-greed-index/' : 'https://alternative.me/crypto/fear-and-greed-index/')) + '" rel="nofollow noopener" target="_blank">$1</a>');
    var read = '<div class="fg-read"><b class="fg-num" style="color:' + col(k) + '">' + now.v + '</b><span class="fg-lbl" style="color:' + col(k) + '">' + esc(label(k, M)) + '</span>' +
      '<div class="fg-meta"><small class="fg-date">' + esc(fmt(M.updated, { time: timeLabel(now.t, lang) })) + ' <span class="fg-tz">' + esc(M.tz) + '</span></small>' +
      '<small class="fg-src">' + srcLine + '</small>' +
      (stale ? '<small class="fg-stale">' + esc(fmt(M.staleNotice, { time: timeLabel(now.t, lang) })) + '</small>' : '') + '</div></div>';
    var cmp = [[M.cmpNow, now, true], [M.cmpYesterday, f.yesterday], [M.cmp7d, f.lastWeek], [M.cmp30d, f.lastMonth]].map(function (c) {
      var r = c[1];
      if (!r) return '<li><span class="fg-cmp-l">' + esc(c[0]) + '</span><span class="fg-cmp-na">—</span></li>';
      var rk = r.k || keyOf(r.v, zones), d = now.v - r.v;
      return '<li' + (c[2] ? ' class="is-now"' : '') + '><span class="fg-cmp-l">' + esc(c[0]) + (r.day ? '<small>' + esc(dayLabel(r.day, lang)) + '</small>' : '') + '</span>' + chip(rk, M) +
        '<b style="color:' + col(rk) + '">' + r.v + '</b>' + (c[2] ? '<i class="fg-d"></i>' : '<i class="fg-d ' + (d > 0 ? 'is-up' : d < 0 ? 'is-down' : '') + '" title="' + esc(M.deltaHint) + '">' + signed(d) + '</i>') + '</li>';
    }).join('');
    var ext = [[M.yearHigh, f.yearHigh], [M.yearLow, f.yearLow]].filter(function (x) { return x[1]; }).map(function (x) {
      var rk = x[1].k || keyOf(x[1].v, zones);
      return '<div class="fg-ext"><span>' + esc(x[0]) + '</span><b style="color:' + col(rk) + '">' + x[1].v + '</b><small>' + esc(label(rk, M)) + ' · ' + esc(dayLabel(x[1].day, lang)) + '</small></div>';
    }).join('');
    var legend = zones.map(function (z) { return '<li' + (z[2] === k ? ' class="is-on"' : '') + '><i style="background:' + col(z[2]) + '"></i>' + esc(label(z[2], M)) + ' <em>' + z[0] + '–' + z[1] + '</em></li>'; }).join('');
    var note = esc(cmc ? M.sourceNote : M.sourceNoteAlt).replace(/&lt;strong&gt;(.*?)&lt;\/strong&gt;/g, '<b>$1</b>')
      .replace(/&lt;source&gt;(.*?)&lt;\/source&gt;/, '<a href="' + esc(src.url || '') + '" rel="nofollow noopener" target="_blank">$1</a>');
    return '<div class="fg-top"><div class="fg-card fg-card--gauge">' + gauge(f, M) + read + '</div>' +
      '<div class="fg-card fg-card--cmp"><ul class="fg-cmp">' + cmp + '</ul>' + (ext ? '<div class="fg-exts">' + ext + '</div>' : '') + '<ul class="fg-legend">' + legend + '</ul></div></div>' +
      '<div class="fg-card fg-hist" data-fg-hist>' + chart(f, lang, M, opt.range || '30') + '</div>' +
      '<p class="fg-note">' + note + '</p>';
  }

  var api = { render: render, chart: chart, rowsFor: rowsFor, keyOf: keyOf, timeLabel: timeLabel, setMonths: setMonths };
  root.BCFG = api;

  if (typeof document === 'undefined') return;
  function boot() {
    var host = document.querySelector('[data-fg-root]');
    if (!host || host.getAttribute('data-fg-on')) return;
    host.setAttribute('data-fg-on', '1');
    var cfg = JSON.parse(document.getElementById('fg-config').textContent);
    var M = cfg.m, lang = cfg.lang, file = cfg.snap || null, range = '30', live = false;
    if (cfg.x && cfg.x.mon) setMonths(cfg.x.mon);
    function paint() { host.innerHTML = render(file, lang, M, { range: range }); }
    function paintChart() { var h = host.querySelector('[data-fg-hist]'); if (h && file) h.innerHTML = chart(file, lang, M, range); }
    host.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-fg-range]');
      if (!b || b.getAttribute('data-fg-range') === range) return;
      range = b.getAttribute('data-fg-range'); paintChart();
      var nb = host.querySelector('[data-fg-range="' + range + '"]'); if (nb) nb.focus();
    });
    // hover / tap read-out on the history chart
    function tip(e) {
      var plot = e.target.closest && e.target.closest('.fg-plot'); if (!plot || !file) return;
      var rows = rowsFor(file, range), n = rows.length; if (!n) return;
      var bx = plot.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - bx.left) / bx.width));
      var i = Math.round(x * (n - 1)), r = rows[i], k = keyOf(r[1], zonesOf(file)), left = n > 1 ? i / (n - 1) * 100 : 50;
      var t = plot.querySelector('.fg-tip'), c = plot.querySelector('.fg-cross');
      c.hidden = false; c.style.left = left + '%'; c.style.top = (100 - r[1]) + '%'; c.style.background = col(k);
      t.hidden = false; t.innerHTML = '<span>' + esc(dayLabel(r[0], lang)) + (i === n - 1 ? ' · ' + esc(M.cmpNow) : '') + '</span><b style="color:' + col(k) + '">' + r[1] + '</b> ' + esc(label(k, M));
      t.style.left = Math.max(12, Math.min(88, left)) + '%';
    }
    function untip(e) { var plot = e.target; if (!plot.classList || !plot.classList.contains('fg-plot')) return; plot.querySelector('.fg-tip').hidden = true; plot.querySelector('.fg-cross').hidden = true; }
    host.addEventListener('pointermove', tip);
    host.addEventListener('pointerdown', tip);
    host.addEventListener('pointerleave', untip, true);
    function load() {
      fetch('/data/sentiment/fear-greed.json', { headers: { accept: 'application/json' }, cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          if (!j || !j.now || !isFinite(j.now.v)) throw new Error('shape');
          if (live && file && file.now.t === j.now.t && file.u === j.u) return;
          file = j; live = true; paint();
        })
        .catch(function () { if (!live) paint(); }); // keep the last good reading; the snapshot shows its stale notice
    }
    load();
    setInterval(load, 300e3);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
