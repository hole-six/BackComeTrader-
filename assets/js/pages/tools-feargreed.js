/* T4-tools: Crypto Fear & Greed Index (port of backcom.io /tools/fear-greed-index).
   Data: https://api.alternative.me/fng/?limit=31 (public, sends Access-Control-Allow-Origin: *), the source backcom.io renders
   server-side. The page ships a build-time render + the raw snapshot; the browser fetches live data on load and hourly and
   re-renders. Offline fallback: the snapshot is re-rendered against the current date, so its stale notice shows.
   Runs in the browser and in Node (build-time SSR uses BCFG.render). */
(function (root) {
  'use strict';
  var BANDS = [ // [lo, hi, key, gauge colour, badge gradient from, to, badge text]
    [0, 25, 'bandXfear', 'var(--color-gauge-1)', '#D93636', '#A81E1E', '#fff', 1],
    [26, 46, 'bandFear', 'var(--color-gauge-2)', '#FFB84D', '#F07E0A', 'var(--color-cta-ink)', 2],
    [47, 54, 'bandNeutral', 'var(--color-gauge-3)', '#FFD457', '#F2B50C', 'var(--color-cta-ink)', 3],
    [55, 75, 'bandGreed', 'var(--color-gauge-4)', '#B5E37E', '#7FC23E', 'var(--color-cta-ink)', 4],
    [76, 100, 'bandXgreed', 'var(--color-gauge-5)', '#5BE395', '#1FA862', 'var(--color-cta-ink)', 5],
  ];
  var CLASS_KEY = { 'extreme fear': 'bandXfear', fear: 'bandFear', neutral: 'bandNeutral', greed: 'bandGreed', 'extreme greed': 'bandXgreed' };
  function band(v) { for (var i = 0; i < BANDS.length; i++) if (v <= BANDS[i][1]) return BANDS[i]; return BANDS[4]; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(t, p) { return t.replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); }
  function r1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dateLabel(ts, lang) {
    var d = new Date(ts * 1000), dd = ('0' + d.getUTCDate()).slice(-2), mm = d.getUTCMonth();
    return lang === 'vi' ? dd + '/' + ('0' + (mm + 1)).slice(-2) + '/' + d.getUTCFullYear() : dd + ' ' + MON[mm] + ' ' + d.getUTCFullYear();
  }
  function labelOf(row, M) {
    var k = CLASS_KEY[String(row.value_classification || '').toLowerCase()] || band(row.v)[2];
    return M[k];
  }
  // gauge arc for band b: 0..100 -> 180°..0° on r=100 around (120,120); 0.8° gap at each end (as on the source)
  function pt(deg) { var a = deg * Math.PI / 180; return r1(120 - 100 * Math.cos(a)) + ' ' + r1(120 - 100 * Math.sin(a)); }
  function arcs() {
    var ends = [26, 47, 55, 76, 100];
    return BANDS.map(function (b, i) {
      var a0 = b[0] * 1.8 + 0.8, a1 = ends[i] * 1.8 - 0.8;
      return '<path d="M' + pt(a0) + ' A100 100 0 0 1 ' + pt(a1) + '" fill="none" style="stroke:' + b[3] + '" stroke-width="18" stroke-linecap="butt" opacity="0.9"></path>';
    }).join('');
  }
  // Catmull-Rom (1/6) smoothing as on the source chart
  function smooth(P) {
    var d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function badge(b, text) {
    return '<span class="fg-badge" style="background-image:linear-gradient(to bottom right,' + b[4] + ',' + b[5] + ');color:' + b[6] + '">' + esc(text) + '</span>';
  }

  // alternative.me timestamps are unix seconds, or DD-MM-YYYY with date_format=world
  function tsOf(x) { var m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(x)); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) / 1000 : Number(x); }
  function render(raw, lang, M, nowMs) {
    var rows = (raw || []).map(function (r) { return { v: Number(r.value), ts: tsOf(r.timestamp), value_classification: r.value_classification }; })
      .filter(function (r) { return isFinite(r.v) && isFinite(r.ts); });
    if (!rows.length) return '<p class="fg-empty">' + esc(raw ? M.empty : M.sourceDown) + '</p>';
    var now = rows[0], b = band(now.v), lbl = labelOf(now, M);
    // stale = the newest source date (UTC) is before today (UTC); the index itself changes at 00:00 UTC
    var stale = new Date(now.ts * 1000).toISOString().slice(0, 10) < new Date(nowMs || Date.now()).toISOString().slice(0, 10);
    var angle = (-90 + now.v * 1.8).toFixed(1);
    var gauge = '<svg viewBox="0 0 240 140" class="fg-gauge" role="img" aria-label="' + esc(fmt(M.gaugeAria, { value: now.v, label: lbl })) + '">' + arcs() +
      '<g class="bcfg-needle" style="--bcfg-angle:' + angle + 'deg"><path d="M120 120 L116 116 L120 34 L124 116 Z" class="fg-fill-ink"></path><circle cx="120" cy="120" r="7" class="fg-hub" stroke-width="3"></circle></g>' +
      '<text x="18" y="136" class="fg-axis" font-size="11" font-weight="700">0</text><text x="222" y="136" class="fg-axis" font-size="11" font-weight="700" text-anchor="end">100</text></svg>';
    var read = '<div class="fg-read"><b class="fg-num" style="color:var(--color-gauge-' + b[7] + ')">' + now.v + '</b><span class="fg-lbl" style="color:var(--color-gauge-' + b[7] + ')">' + esc(lbl) + '</span>' +
      '<small class="fg-date">' + esc(M.dataFor) + ' ' + esc(dateLabel(now.ts, lang)) + ' · ' + esc(M.refreshedHourly) + '</small>' +
      (stale ? '<small class="fg-stale">' + esc(fmt(M.staleNotice, { date: dateLabel(now.ts, lang) })) + '</small>' : '') + '</div>';
    var cmp = [[M.cmpNow, 0], [M.cmpYesterday, 1], [M.cmp7d, 7], [M.cmp30d, 30]].filter(function (c) { return rows[c[1]]; }).map(function (c) {
      var r = rows[c[1]], rb = band(r.v);
      return '<li><span class="fg-cmp-l">' + esc(c[0]) + '</span>' + badge(rb, labelOf(r, M)) + '<b style="color:var(--color-gauge-' + rb[7] + ')">' + r.v + '</b></li>';
    }).join('');
    var legend = BANDS.map(function (bb) { return '<li><i style="background:var(--color-gauge-' + bb[7] + ')"></i>' + esc(M[bb[2]]) + ' <em>' + bb[0] + '–' + bb[1] + '</em></li>'; }).join('');
    var hist = rows.slice(0, 30).reverse(), n = hist.length;
    var vals = hist.map(function (r) { return r.v; });
    var hi = Math.max.apply(null, vals), lo = Math.min.apply(null, vals), avg = Math.round(vals.reduce(function (a, x) { return a + x; }, 0) / n);
    var P = hist.map(function (r, i) { return [n > 1 ? i / (n - 1) * 1000 : 500, 200 - r.v * 2]; });
    var line = smooth(P);
    var zones = '<rect x="0" y="148" width="1000" height="52" style="fill:var(--color-gauge-1)" opacity="0.04"></rect><rect x="0" y="106" width="1000" height="42" style="fill:var(--color-gauge-2)" opacity="0.04"></rect><rect x="0" y="90" width="1000" height="16" style="fill:var(--color-gauge-3)" opacity="0.04"></rect><rect x="0" y="48" width="1000" height="42" style="fill:var(--color-gauge-4)" opacity="0.04"></rect><rect x="0" y="0" width="1000" height="48" style="fill:var(--color-gauge-5)" opacity="0.04"></rect>';
    var svg = '<svg viewBox="0 0 1000 200" preserveAspectRatio="none" class="fg-svg" aria-hidden="true"><defs><linearGradient id="bcfg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--color-accent)" stop-opacity="0.12"></stop><stop offset="1" style="stop-color:var(--color-accent)" stop-opacity="0"></stop></linearGradient></defs>' + zones +
      '<path d="' + line + ' L1000.0 200 L0.0 200 Z" fill="url(#bcfg-fill)"></path><path d="' + line + '" fill="none" class="fg-line" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></path></svg>';
    var dots = hist.map(function (r, i) {
      var rb = band(r.v), last = i === n - 1, left = n > 1 ? Math.round(i / (n - 1) * 10000) / 100 : 50;
      return '<span aria-hidden="true" title="' + esc(dateLabel(r.ts, lang) + ' · ' + r.v + ' · ' + labelOf(r, M)) + '" class="fg-dot' + (last ? ' is-last' : '') + '" style="left:' + left + '%;top:' + (100 - r.v) + '%;background:var(--color-gauge-' + rb[7] + ')"></span>';
    }).join('');
    var stats = { days: n, high: hi, low: lo, avg: avg };
    var note = esc(M.sourceNote).replace(/&lt;strong&gt;(.*?)&lt;\/strong&gt;/, '<b>$1</b>')
      .replace(/&lt;source&gt;(.*?)&lt;\/source&gt;/, '<a href="https://alternative.me/crypto/fear-and-greed-index/" rel="nofollow noopener" target="_blank">$1</a>');
    return '<div class="fg-top"><div class="fg-card fg-card--gauge">' + gauge + read + '</div>' +
      '<div class="fg-card fg-card--cmp"><ul class="fg-cmp">' + cmp + '</ul><ul class="fg-legend">' + legend + '</ul></div></div>' +
      '<div class="fg-card fg-hist"><div class="fg-hist-head"><span class="fg-hist-t">' + esc(fmt(M.historyTitle, stats)) + '</span><span class="fg-hist-s">' + esc(fmt(M.historyStats, stats)) + '</span></div>' +
      '<div class="fg-chart"><div class="fg-yaxis"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div class="fg-plot" role="img" aria-label="' + esc(fmt(M.chartAria, stats)) + '">' + svg + dots + '</div></div>' +
      '<div class="fg-xaxis"><span>' + esc(dateLabel(hist[0].ts, lang)) + '</span><span>' + esc(dateLabel(hist[n - 1].ts, lang)) + '</span></div></div>' +
      '<p class="fg-note">' + note + '</p>';
  }

  var api = { render: render, band: band };
  root.BCFG = api;

  if (typeof document === 'undefined') return;
  function boot() {
    var host = document.querySelector('[data-fg-root]');
    if (!host) return;
    var cfg = JSON.parse(document.getElementById('fg-config').textContent);
    var shown = false;
    function load() {
      fetch('https://api.alternative.me/fng/?limit=31', { headers: { accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          if (!j || !Array.isArray(j.data)) throw new Error('shape');
          if (!j.data.length && shown) return; // keep the last good reading
          host.innerHTML = render(j.data, cfg.lang, cfg.m); shown = !!j.data.length;
        })
        .catch(function () { if (!shown) host.innerHTML = render(cfg.snap || null, cfg.lang, cfg.m); });
    }
    load();
    setInterval(load, 3600e3);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
