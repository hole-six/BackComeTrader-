/*! BackComTrader chart hub — "Phân tích / Analysis" tab (module id "analysis").
 * Behaviour rebuilt from docs/research/rea/turtle-hub/analysis-news-bds/LEDGER.md (HUB-analysis-news-bds-1…54, 95–100);
 * no third-party code, text or data. Views (URL param a_v): vn (VN stock screener) · crypto (crypto fundamentals) ·
 * us (US stocks + stock page: charts + DCF card) · compare · pe (index valuation P/E + CAPE) · macro-<slug> (vn30, us500,
 * crypto, gold, wti, usd: outlook card + data panel) · ticker-<SYM> (VN ticker page: tiles, 15-year charts, valuation, technical chart, ratios, news).
 * Data (our own, never the reference backend):
 *   browser, keyless: DefiLlama lite/protocols2 + overview/fees (revenue, holders revenue), CoinGecko simple/price,
 *                     alternative.me Fear & Greed, World Bank indicators, BCChartData quotes (Hyperliquid/Binance)
 *   our server jobs (static JSON, stubs in server/integrations/hub-analysis.mjs, contract src/api/hub.md):
 *                     /data/analysis/vn-stocks.json, vn-prices.json, vn-tick.json, us-stocks.json (| us-index.json), us/<SYM>.json,
 *                     vn/<SYM>.json, vn-ohlc/<SYM>.json, vn-news/<SYM>.json, crypto.json,
 *                     index-pe/summary.json + index-pe/<key>.json, macro.json, outlook/<asset>.json + outlook/index.json
 * The pure core (formulas + vectors) is exported for devtools/parity-hub-analysis-news-bds.cjs.
 */
(function () {
  'use strict';

  // =============================== pure core ===============================
  var DAY = 864e5;
  function num(v) { return v == null || v === '' || !isFinite(+v) ? null : +v; }
  function r1(x) { return Math.round(x * 10) / 10; }

  // HUB-2 valuation zone (strict 20 / 80)
  var ZONES = {
    cheap: { vi: ['Rẻ hơn lịch sử', 'Rẻ'], en: ['Cheap vs history', 'Cheap'] },
    mid: { vi: ['Trong vùng bình thường', 'Bình thường'], en: ['Within the normal range', 'Normal'] },
    rich: { vi: ['Đắt hơn lịch sử', 'Đắt'], en: ['Expensive vs history', 'Rich'] },
    none: { vi: ['Chưa đủ dữ liệu', '—'], en: ['Not enough data', '—'] }
  };
  function zone(pct, lang) {
    var L = lang === 'en' ? 'en' : 'vi';
    if (pct == null || !isFinite(pct)) return ['mid'].concat(ZONES.none[L]);
    var k = pct < 20 ? 'cheap' : pct > 80 ? 'rich' : 'mid';
    return [k].concat(ZONES[k][L]);
  }
  // linear interpolation quantile on a sorted array
  function quantile(s, q) {
    if (!s.length) return null;
    var pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  }
  function monthEnd(rows) {
    var out = [], last = null;
    rows.forEach(function (r) { var m = r.time.slice(0, 7); if (m === last) out[out.length - 1] = r; else { out.push(r); last = m; } });
    return out;
  }
  function windowRows(rows, w) {
    if (!rows.length || w === 'all') return rows.slice();
    var l = rows[rows.length - 1].time, cut = (+l.slice(0, 4) - (+w)) + l.slice(4, 10);
    return rows.filter(function (r) { return r.time >= cut; });
  }
  function windowStats(series, w) {
    var rows = (series || []).filter(function (r) { return r && r.pe > 0; });
    if (!rows.length) return null;
    var win = windowRows(rows, w), me = monthEnd(win);
    if (me.length < 24) return null;
    var vals = me.map(function (r) { return r.pe; }), n = vals.length;
    var mean = vals.reduce(function (a, b) { return a + b; }, 0) / n;
    var std = Math.sqrt(vals.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / n);
    var last = rows[rows.length - 1].pe, below = 0, eq = 0;
    vals.forEach(function (v) { if (v < last) below++; else if (v === last) eq++; });
    return { last: last, mean: mean, std: std, pct: 100 * (below + eq / 2) / n, n: n };
  }
  function dayKey(nowMs) { return Math.floor((nowMs - 12.75 * 36e5) / DAY); }
  function yAxis(values, ms) {
    var s = values.filter(function (v) { return v != null && isFinite(v); }).sort(function (a, b) { return a - b; });
    if (!s.length) return { lo: 0, hi: 1, clipped: false };
    var lo, hi, max = s[s.length - 1];
    if (s.length > 50) { lo = quantile(s, 0.01); hi = quantile(s, 0.99); } else { lo = s[0]; hi = max; }
    if (ms && ms.mean != null) { lo = Math.min(lo, ms.mean - ms.std); hi = Math.max(hi, ms.mean + ms.std); }
    if (max <= hi * 1.15) hi = Math.max(hi, max);
    var span = hi - lo, pad = span ? span * 0.08 : 1;
    lo = Math.max(0, lo - pad); hi = hi + pad;
    return { lo: lo, hi: hi, clipped: max > hi };
  }
  function xStep(y0, y1, W) { return Math.max(1, Math.ceil((y1 - y0 + 1) / Math.max(2, Math.floor(W / 90)))); }
  function chartH(W) { return Math.round(Math.min(320, Math.max(220, 0.42 * W))); }
  // HUB-14 bounded margin of safety
  function disc(iv, price) {
    iv = num(iv); price = num(price);
    if (iv == null || price == null || iv <= 0 || price <= 0) return null;
    var d = (iv - price) / Math.max(iv, price) * 100;
    return r1(Math.max(-100, Math.min(100, d))) + 0;
  }
  // HUB-12 range filter: null passes only without bounds; inclusive
  function inRange(v, rg) {
    var lo = rg[0], hi = rg[1];
    if (lo == null && hi == null) return true;
    if (v == null) return false;
    return (lo == null || v >= lo) && (hi == null || v <= hi);
  }
  // HUB-20 VN trading hours Mon–Fri 09:00–15:05 ICT (minutes 540…905 inclusive) whatever the browser zone
  function vnHours(nowMs) {
    var d = new Date(nowMs + 7 * 36e5), dow = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    return dow >= 1 && dow <= 5 && m >= 540 && m <= 905;
  }
  function cmpVal(a, b) { return typeof a === 'string' || typeof b === 'string' ? String(a).localeCompare(String(b), 'vi') : a - b; }
  // HUB-13 nulls last in both directions
  function sortRows(rows, key, dir) {
    var m = dir === 'asc' ? 1 : -1;
    return rows.slice().sort(function (x, y) {
      var a = x[key], b = y[key], an = a == null || a === '', bn = b == null || b === '';
      if (an && bn) return 0; if (an) return 1; if (bn) return -1;
      return m * cmpVal(a, b);
    });
  }
  // HUB-37 US: null = −Infinity
  function sortUs(rows, key, asc) {
    var m = asc ? 1 : -1;
    return rows.slice().sort(function (x, y) {
      var a = x[key], b = y[key];
      if (typeof a === 'string' || typeof b === 'string') return m * String(a || '').localeCompare(String(b || ''));
      a = a == null ? -Infinity : a; b = b == null ? -Infinity : b;
      return a === b ? 0 : m * (a < b ? -1 : 1);
    });
  }
  // HUB-15 one-click strategies (filter values; labels/descriptions are our own words)
  var PRESETS = {
    cheap_quality: { v: { 'roe-min': 15, 'nm-min': 10, 'de-max': 1, 'yd-min': 5, 'pe-max': 20 }, vi: ['Chất lượng, giá hợp lý', 'ROE ≥15%, biên LN ≥10%, nợ/VCSH ≤1, trả cổ tức ≥5 năm, P/E ≤20.'], en: ['Quality at a fair price', 'ROE ≥15%, net margin ≥10%, D/E ≤1, ≥5 dividend years, P/E ≤20.'] },
    deep_value: { v: { 'pb-max': 1, 'pe-max': 10, 'de-max': 1.5 }, vi: ['Giá trị sâu', 'P/B ≤1, P/E ≤10, nợ/VCSH ≤1,5 — rẻ theo tài sản và lợi nhuận.'], en: ['Deep value', 'P/B ≤1, P/E ≤10, D/E ≤1.5 — cheap on assets and earnings.'] },
    garp: { v: { 'pg-min': 15, 'rg-min': 10, 'roe-min': 15, 'pe-max': 20 }, vi: ['Tăng trưởng giá hợp lý (GARP)', 'LN 5 năm ≥15%/năm, DT ≥10%/năm, ROE ≥15%, P/E ≤20.'], en: ['Growth at a reasonable price', '5-year profit ≥15%/yr, revenue ≥10%/yr, ROE ≥15%, P/E ≤20.'] },
    quality: { v: { 'roe-min': 20, 'nm-min': 15, 'fcf-positive': true }, vi: ['Chất lượng cao', 'ROE ≥20%, biên LN ≥15% và dòng tiền tự do dương.'], en: ['High quality', 'ROE ≥20%, net margin ≥15% and positive free cash flow.'] },
    dividend: { v: { 'dy-min': 5, 'yd-min': 5, 'roe-min': 10 }, vi: ['Cổ tức', 'Lợi suất cổ tức ≥5%, trả ≥5 năm, ROE ≥10%.'], en: ['Dividend', 'Dividend yield ≥5%, paid ≥5 years, ROE ≥10%.'] },
    magic: { v: { 'roic-min': 15, 'ev-max': 8 }, vi: ['Công thức kỳ diệu', 'ROIC ≥15% và EV/EBITDA ≤8 — sinh lời cao, định giá thấp.'], en: ['Magic formula', 'ROIC ≥15% and EV/EBITDA ≤8 — high returns, low valuation.'] },
    growth: { v: { 'pg-min': 25, 'rg-min': 15, 'roe-min': 15 }, vi: ['Tăng trưởng mạnh', 'LN 5 năm ≥25%/năm, DT ≥15%/năm, ROE ≥15%.'], en: ['Strong growth', '5-year profit ≥25%/yr, revenue ≥15%/yr, ROE ≥15%.'] },
    bank: { v: { 'roe-min': 18, 'pb-max': 2 }, vi: ['Ngân hàng', 'ROE ≥18% và P/B ≤2 — khung lọc phù hợp nhóm ngân hàng.'], en: ['Banks', 'ROE ≥18% and P/B ≤2 — a screen suited to banks.'] }
  };
  // HUB-32 three-stage DCF
  function dcf3(base, g1, r, gT) {
    var cf = base, pv = 0, t;
    for (t = 1; t <= 5; t++) { cf *= 1 + g1; pv += cf / Math.pow(1 + r, t); }
    for (t = 6; t <= 10; t++) { cf *= 1 + (g1 + (gT - g1) * (t - 5) / 5); pv += cf / Math.pow(1 + r, t); }
    return pv + cf * (1 + gT) / (r - gT) / Math.pow(1 + r, 10);
  }
  function dcfSchedule(base, g1, r, gT) {
    var cf = base, out = [];
    for (var t = 1; t <= 10; t++) { cf *= 1 + (t <= 5 ? g1 : g1 + (gT - g1) * (t - 5) / 5); out.push({ t: t, cf: cf, pv: cf / Math.pow(1 + r, t), phase: t <= 5 ? 1 : 2 }); }
    return out;
  }
  function impliedShares(d, netcash) { return (dcf3(d.base, d.g1, d.r, d.gT) + Math.max(0, netcash || 0)) / d.iv; }
  function scenarioIv(d, netcash, g, shares) {
    var sh = shares || impliedShares(d, netcash);
    return (dcf3(d.base, g, d.r, d.gT) + Math.max(0, netcash || 0)) / sh;
  }
  // HUB-33 verdict: MOS 30 %
  var MOS = 0.3;
  function verdict(price, iv, lang) {
    var ivSafe = iv * (1 - MOS), margin = (ivSafe - price) / price * 100, en = lang === 'en';
    var badge = margin > 0 ? (en ? 'Below safe price +' : 'Dưới giá an toàn +') + Math.round(margin) + '%' : (en ? 'Above safe price ' : 'Trên giá an toàn ') + Math.round(margin) + '%';
    return {
      ivSafe: ivSafe, margin: margin, badge: badge,
      band: price > iv ? 'expensive' : price > ivSafe ? 'fair' : 'cheap',
      warn: margin > 200 ? 'iv-abnormally-high' : margin < -80 ? 'price-many-times-iv' : null
    };
  }
  // USD price tiers (live tiles) and compact USD
  function fmtUSD(n) {
    if (n == null || !isFinite(n)) return '—';
    var a = Math.abs(n);
    if (a >= 100) return Math.round(n).toLocaleString('en-US');
    if (a >= 1) return n.toFixed(2);
    if (a >= 0.01) return n.toFixed(4);
    return String(+n.toPrecision(2));
  }
  function fmtUsdC(v) {
    if (v == null || !isFinite(v)) return '—';
    var a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e12) return s + (a / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return s + (a / 1e9).toFixed(1) + 'B';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + (a / 1e3).toFixed(1) + 'K';
    return s + Math.round(a);
  }
  // HUB-54 header search score ladder
  function searchScore(q, c) {
    q = String(q || '').trim().toLowerCase(); if (!q) return 0;
    var s = String(c.s || '').toLowerCase(), n = String(c.n || '').toLowerCase(), g = String(c.slug || '').toLowerCase();
    if (s === q) return 100; if (s.indexOf(q) === 0) return 80; if (s.indexOf(q) >= 0) return 60;
    if (n.indexOf(q) === 0) return 50; if (c.c && g && g.indexOf(q) === 0) return 45;
    if (n.indexOf(q) >= 0) return 30; if (c.c && g && g.indexOf(q) >= 0) return 25;
    return 0;
  }
  function searchRank(q, list) {
    return list.map(function (c) { return { c: c, score: searchScore(q, c) }; }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || String(a.c.s).localeCompare(String(b.c.s)); }).slice(0, 8);
  }
  // HUB-42/43 compare
  function cmpBest(vals, better) {
    var best = -1, valid = 0;
    vals.forEach(function (v, i) {
      if (v == null || !isFinite(v)) return; valid++;
      if (best < 0 || (better === 'lower' ? v < vals[best] : v > vals[best])) best = i;
    });
    return valid >= 2 ? best : -1;
  }
  function cmpYRange(y) {
    var v = y.filter(function (x) { return x != null && isFinite(x); });
    var lo0 = Math.min.apply(null, v.concat([0])), hi = Math.max.apply(null, v), span = (hi - lo0) || 1;
    return [lo0 - span * 0.05, hi + span * 0.18];
  }
  // HUB-20 live price overlay from the daily baseline (idempotent)
  function overlay(row, live) {
    var p0 = row._p0, k = live != null && p0 ? live / p0 : null;
    var p = k ? live : p0, f = function (b) { return b == null ? null : k ? b * k : b; };
    var mc = f(row._mc0);
    return { p: p, mc: mc, pe: f(row._pe0), pb: f(row._pb0), ps: f(row._ps0), disc: disc(row.iv, p), mc_iv: mc != null && row.iv && p ? mc * row.iv / p : null };
  }
  // HUB-17 list snapshot helpers
  function lsNorm(a, b) {
    var n = function (q) { return String(q || '').replace(/^\?/, '').split('&').filter(Boolean).sort().join('&'); };
    return n(a) === n(b);
  }
  function lsParams(url, saved, nowMs) {
    var q = String(url || '').replace(/^\?/, ''), sp = new URLSearchParams(q);
    var hasSort = false; sp.forEach(function (v, k) { if (/(^|_)sort$/.test(k)) hasSort = true; });
    if (hasSort) return q;
    if (saved && saved.q && nowMs - saved.t < 6 * 36e5) return saved.q;
    return q;
  }
  // HUB-27 watchlist CSV
  function csvField(s) { s = String(s); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function wlCsv(lists) {
    var out = '﻿watchlist,symbol\r\n';
    Object.keys(lists).sort(function (a, b) { return a.localeCompare(b); }).forEach(function (name) {
      (lists[name] || []).forEach(function (s) { out += csvField(name) + ',' + csvField(s) + '\r\n'; });
    });
    return out;
  }
  function wlSlug(name) {
    return String(name).replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'list';
  }
  function csvParse(text) {
    var rows = [], row = [], f = '', q = false, i, c;
    text = String(text).replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
  }
  function wlImport(lists, text) {
    var rows = csvParse(text), added = 0, touched = {};
    if (rows.length && /^watchlist$/i.test((rows[0][0] || '').trim()) && /^symbol$/i.test((rows[0][1] || '').trim())) rows.shift();
    rows.forEach(function (r) {
      var name = (r[0] || '').trim(), sym = (r[1] || '').trim().toUpperCase();
      if (!name || !sym) return;
      var l = lists[name] = lists[name] || [];
      touched[name] = 1;
      if (l.indexOf(sym) < 0) { l.push(sym); added++; }
    });
    return { lists: Object.keys(touched).length, added: added };
  }

  // HUB-46 average growth (CAGR, %) over the full years of a money series: first and last positive full-year values
  function cagr(vals, partialLast) {
    var v = (vals || []).slice(0, partialLast ? -1 : undefined), i0 = -1, i1 = -1;
    for (var i = 0; i < v.length; i++) if (v[i] != null && isFinite(v[i]) && v[i] > 0) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0 || i1 <= i0) return null;
    return (Math.pow(v[i1] / v[i0], 1 / (i1 - i0)) - 1) * 100;
  }
  function lastVal(vals) { for (var i = (vals || []).length - 1; i >= 0; i--) if (vals[i] != null && isFinite(vals[i])) return vals[i]; return null; }
  // HUB-48 simple moving average (null until n values)
  function sma(arr, n) { var out = [], s = 0; for (var i = 0; i < arr.length; i++) { s += arr[i]; if (i >= n) s -= arr[i - n]; out.push(i >= n - 1 ? s / n : null); } return out; }
  // HUB-49 ticker news date: today / yesterday / N days ago (< 7) / dd/mm, dd/mm/yyyy after 90 days (Vietnam time)
  function newsAge(ts, nowMs, lang) {
    var en = lang === 'en', ict = function (ms) { var d = new Date(ms + 7 * 36e5); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
    var days = Math.round((ict(nowMs) - ict(ts * 1000)) / DAY), d = new Date(ts * 1000 + 7 * 36e5);
    var dm = ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2);
    if (days <= 0) return en ? 'today' : 'hôm nay';
    if (days === 1) return en ? 'yesterday' : 'hôm qua';
    if (days < 7) return days + (en ? ' days ago' : ' ngày trước');
    return days > 90 ? dm + '/' + d.getUTCFullYear() : dm;
  }
  function cut(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; }
  // HUB-45 price badge: stale when the price is older than 7 days
  function priceStale(ts, nowMs) { return ts != null && nowMs - ts * 1000 > 7 * DAY; }
  // HUB-45 change label "±x (±y.yy%)" against the reference price
  function chgLabel(p, ref, fmt) {
    if (p == null || !ref) return null;
    var d = p - ref, pc = d / ref * 100, s = d > 0 ? '+' : d < 0 ? '−' : '';
    return s + (fmt ? fmt(Math.abs(d)) : Math.abs(d)) + ' (' + s + Math.abs(pc).toFixed(2) + '%)';
  }
  // HUB-34/47 VN ticker scenarios (our rule): good = growth held, medium = growth −30 %, bad = growth −50 % and discount ×1.1
  function vnScenarios(d) { return [['good', d.g1, d.r], ['medium', d.g1 * 0.7, d.r], ['bad', d.g1 * 0.5, d.r * 1.1]]; }
  function scenarioIvR(d, netcash, g, r, shares) {
    var sh = shares || impliedShares(d, netcash);
    return (dcf3(d.base, g, r, d.gT) + Math.max(0, netcash || 0)) / sh;
  }
  // Residual income model for banks / securities firms / insurers (server vn-fundamentals rimValuation, same arithmetic):
  // ROE_1 for 5 years, fading linearly to the long-run ROE over years 6–10; book value grows by ROE × (1 − payout);
  // terminal = year-10 residual income as a perpetuity growing at g. Value per share = B0 + Σ PV(RI) + PV(terminal).
  function rimValue(d) {
    var B = d.b0, v = d.b0, t, roe;
    for (t = 1; t <= 10; t++) {
      roe = t <= 5 ? d.roe1 : d.roe1 + (d.roeL - d.roe1) * (t - 5) / 5;
      v += (roe - d.ke) * B / Math.pow(1 + d.ke, t);
      B *= 1 + roe * (1 - d.payout);
    }
    return v + (d.roeL - d.ke) * B / (d.ke - d.g) / Math.pow(1 + d.ke, 10);
  }
  // Crypto project page: daily [ms, value] points → calendar-month sums [{m: 'YYYY-MM', v}], oldest first (UTC months)
  function monthSums(points) {
    var by = {}, keys = [];
    (points || []).forEach(function (p) { if (!p || p[1] == null || !isFinite(p[1])) return; var d = new Date(+p[0] < 1e12 ? p[0] * 1000 : +p[0]), k = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); if (!(k in by)) { by[k] = 0; keys.push(k); } by[k] += +p[1]; });
    return keys.sort().map(function (k) { return { m: k, v: by[k] }; });
  }
  // sum of the daily values dated within the last 365 days of the series (its own last point as "now")
  function sum365(points) {
    var ok = (points || []).filter(function (p) { return p && p[1] != null && isFinite(p[1]); }); if (!ok.length) return null;
    var ms = function (p) { return +p[0] < 1e12 ? p[0] * 1000 : +p[0]; }, end = ms(ok[ok.length - 1]), s = 0;
    ok.forEach(function (p) { if (end - ms(p) < 365 * 864e5) s += +p[1]; });
    return s;
  }
  // change over a window of a [ms, v] series: (last / value at or before now − days) − 1, in %
  function chgOver(points, days) {
    var ok = (points || []).filter(function (p) { return p && p[1] > 0; }); if (ok.length < 2) return null;
    var ms = function (p) { return +p[0] < 1e12 ? p[0] * 1000 : +p[0]; }, last = ok[ok.length - 1], cut = ms(last) - days * 864e5, base = null;
    for (var i = ok.length - 1; i >= 0; i--) if (ms(ok[i]) <= cut) { base = ok[i]; break; }
    return base ? (last[1] / base[1] - 1) * 100 : null;
  }
  // HUB-53 regime labels (only used if a regime is ever shown): [label, tone]
  var REGIMES = {
    'risk-on': ['Ưa rủi ro', 'Risk-on', 'up'], 'strong-risk-on': ['Ưa rủi ro mạnh', 'Strong risk-on', 'up'], neutral: ['Trung tính', 'Neutral', 'flat'],
    'risk-off': ['Né rủi ro', 'Risk-off', 'dn'], 'strong-risk-off': ['Né rủi ro mạnh', 'Strong risk-off', 'dn'],
    'safe-haven-up': ['Trú ẩn tăng', 'Safe-haven bid', 'up'], 'safe-haven-down': ['Trú ẩn giảm', 'Safe-haven fading', 'dn'],
    bullish: ['Tăng', 'Bullish', 'up'], bearish: ['Giảm', 'Bearish', 'dn']
  };
  function regimeLabel(key, lang) { var r = REGIMES[key]; return r ? [r[lang === 'en' ? 1 : 0], r[2]] : [String(key == null ? '—' : key), 'flat']; }
  // HUB-39 retry plan: 2 retries spaced 2.5 s, never on 404
  function shouldRetry(status, attempt) { return status !== 404 && attempt < 2; }

  // Macro outlook cards (/data/analysis/outlook/<asset>.json, server/lib/hubdata/outlook.mjs): macro page slug → asset key
  var OUTLOOK_KEY = { vn30: 'vn', us500: 'us', crypto: 'crypto', gold: 'gold', wti: 'oil', usd: 'usd' };
  function olTone(v) { return v === 'pos' ? 'up' : v === 'neg' ? 'dn' : 'flat'; }
  // "dd/mm hh:mm" in Vietnam time (the server writes UTC ISO times)
  function olTime(iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return '—';
    var d = new Date(t + 7 * 36e5), p = function (n) { return ('0' + n).slice(-2); };
    return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }
  // the one-line header: "Nhận định vĩ mô: Tiêu cực 1–3 tháng · trạng thái Risk-off · độ tự tin 68% · cập nhật 04/12 15:30"
  function outlookLine(o, lang) {
    var L = lang === 'en' ? 'en' : 'vi';
    if (!o || !o.verdict) return L === 'en' ? 'Macro outlook: —' : 'Nhận định vĩ mô: —';
    return (L === 'en' ? 'Macro outlook: ' : 'Nhận định vĩ mô: ') + o.verdict[L] + ' ' + o.horizon[L] + ' · ' + (L === 'en' ? 'state ' : 'trạng thái ') + o.state[L] +
      ' · ' + (L === 'en' ? 'confidence ' : 'độ tự tin ') + o.confidence + '% · ' + (L === 'en' ? 'updated ' : 'cập nhật ') + olTime(o.updated);
  }
  // why the server ran: "slot 08:00 ICT" | "release: <title>" | "init" | "manual"
  function olReason(r, lang) {
    var en = lang === 'en', m = /^slot (\d\d:\d\d)/.exec(r || '');
    if (m) return (en ? 'Scheduled ' : 'Định kỳ ') + m[1];
    if (/^release: /.test(r || '')) return (en ? 'After: ' : 'Sau tin: ') + r.slice(9);
    if (r === 'init') return en ? 'First run' : 'Bản đầu tiên';
    return en ? 'Manual run' : 'Chạy thủ công';
  }

  var CORE = {
    cagr: cagr, lastVal: lastVal, sma: sma, newsAge: newsAge, cut: cut, priceStale: priceStale, chgLabel: chgLabel, vnScenarios: vnScenarios,
    scenarioIvR: scenarioIvR, rimValue: rimValue, monthSums: monthSums, sum365: sum365, chgOver: chgOver, regimeLabel: regimeLabel, shouldRetry: shouldRetry,
    zone: zone, quantile: quantile, monthEnd: monthEnd, windowRows: windowRows, windowStats: windowStats, dayKey: dayKey,
    yAxis: yAxis, xStep: xStep, chartH: chartH, disc: disc, inRange: inRange, vnHours: vnHours, sortRows: sortRows, sortUs: sortUs,
    PRESETS: PRESETS, dcf3: dcf3, dcfSchedule: dcfSchedule, impliedShares: impliedShares, scenarioIv: scenarioIv, verdict: verdict,
    fmtUSD: fmtUSD, fmtUsdC: fmtUsdC, searchScore: searchScore, searchRank: searchRank, cmpBest: cmpBest, cmpYRange: cmpYRange,
    overlay: overlay, lsNorm: lsNorm, lsParams: lsParams, wlCsv: wlCsv, wlSlug: wlSlug, csvParse: csvParse, wlImport: wlImport,
    OUTLOOK_KEY: OUTLOOK_KEY, outlookLine: outlookLine, olTime: olTime, olTone: olTone, olReason: olReason
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
  if (typeof window === 'undefined') return;
  window.BCHubAnalysisCore = CORE;

  // =============================== UI ===============================
  function textLike(t) { return t && t.tagName === 'INPUT' && /^(text|search|number)$/.test(t.type); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var DATA = '/data/analysis/';
  var INDEX_ORDER = ['vnindex', 'vn30', 'sp500', 'sp500_cape', 'ndx', 'jp225', 'dax'];
  var MACROS = [
    { slug: 'vn30', vi: 'VN30', en: 'VN30', pe: 'vnindex,vn30', quotes: [], wb: 'VN' },
    { slug: 'us500', vi: 'S&P 500', en: 'S&P 500', pe: 'sp500', quotes: ['US500', 'NAS100'], wb: 'US' },
    { slug: 'crypto', vi: 'Crypto', en: 'Crypto', quotes: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], fng: true },
    { slug: 'gold', vi: 'Vàng', en: 'Gold', quotes: ['XAUUSD', 'XAGUSD'] },
    { slug: 'wti', vi: 'Dầu WTI', en: 'WTI oil', quotes: ['WTI', 'BRENT'] },
    { slug: 'usd', vi: 'USD / Tỷ giá', en: 'USD / FX', quotes: [], chart: 'M:DXY', fred: ['DFF', 'DGS2', 'DGS10', 'T10Y2Y', 'DTWEXBGS', 'CPIAUCSL'] }
  ];
  var MOAT = { wide: ['Rộng', 'Wide'], narrow: ['Hẹp', 'Narrow'], none: ['Không', 'None'], eroding: ['Xói mòn', 'Eroding'] };
  var ICON = {
    vn: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    crypto: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 8h4.5a2 2 0 010 4H9h5a2 2 0 010 4H9V8zM11 6v2M11 16v2"/></svg>',
    us: '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    macro: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>',
    cmp: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M4 20h16"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 20V8M6 13l6-6 6 6M4 4h16"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 108-8H7M7 1v6h6"/></svg>'
  };

  function mount(el, ctx) {
    var L = ctx.lang === 'en' ? 'en' : 'vi', T = function (vi, en) { return L === 'en' ? en : vi; };
    var NF = L === 'en' ? 'en-US' : 'vi-VN';
    var nf0 = new Intl.NumberFormat(NF, { maximumFractionDigits: 0 });
    var nf1 = new Intl.NumberFormat(NF, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    var nf2 = new Intl.NumberFormat(NF, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function f0(v) { return v == null || !isFinite(v) ? '—' : nf0.format(v); }
    function f1(v) { return v == null || !isFinite(v) ? '—' : nf1.format(v); }
    function f2(v) { return v == null || !isFinite(v) ? '—' : nf2.format(v); }
    function sgn1(v) { return v == null ? '—' : (v >= 0 ? '+' : '') + nf1.format(v); }
    var signal = ctx.signal;
    var cache = {};
    function getJson(url, opt) {
      opt = opt || {};
      if (!opt.fresh && cache[url]) return cache[url];
      var p = fetch(url, { signal: signal, cache: opt.fresh ? 'no-cache' : 'default', headers: { accept: 'application/json' } })
        .then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); });
      if (!opt.fresh) { cache[url] = p; p.catch(function () { delete cache[url]; }); }
      return p;
    }
    // HUB-39 fetch with 2 retries spaced 2.5 s, except on 404 (memoised on success like getJson)
    function getJsonRetry(url) {
      if (cache[url]) return cache[url];
      var p = new Promise(function (res, rej) {
        (function attempt(n) {
          fetch(url, { signal: signal, headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); })
            .then(res, function (e) { if (signal && signal.aborted) return rej(e); if (shouldRetry(e.status, n)) setTimeout(function () { attempt(n + 1); }, 2500); else rej(e); });
        })(0);
      });
      cache[url] = p; p.catch(function () { delete cache[url]; });
      return p;
    }
    // optional hub-data adapter: BCHubData.json(url) if it exists, else a plain fetch to the public keyless URL
    function pubJson(url) {
      var d = ctx.data || window.BCHubData;
      if (d && typeof d.json === 'function') return d.json(url, { signal: signal });
      return getJson(url);
    }

    el.innerHTML = '<div class="an" data-an-root>' +
      '<header class="an-head">' +
        '<nav class="an-nav" aria-label="' + T('Phân tích', 'Analysis') + '">' +
          '<button class="an-nv" data-go="vn">' + ICON.vn + '<span>' + T('Cổ phiếu', 'VN stocks') + '</span></button>' +
          '<button class="an-nv" data-go="crypto">' + ICON.crypto + '<span>Crypto</span></button>' +
          '<button class="an-nv" data-go="us">' + ICON.us + '<span>' + T('Cổ phiếu Mỹ', 'US stocks') + '</span></button>' +
          '<button class="an-nv an-nv-m" data-go="compare">' + ICON.cmp + '<span>' + T('So sánh', 'Compare') + '</span></button>' +
          '<div class="an-dd"><button class="an-nv" data-dd aria-haspopup="true" aria-expanded="false">' + ICON.macro + '<span>' + T('Vĩ mô', 'Macro') + '</span><i class="an-car">▾</i></button>' +
            '<div class="an-ddm" role="menu" hidden>' + MACROS.map(function (m) { return '<button role="menuitem" data-go="macro-' + m.slug + '">' + esc(m[L]) + '</button>'; }).join('') +
            '<hr><button role="menuitem" data-go="pe">' + T('Định giá chỉ số (P/E)', 'Index valuation (P/E)') + '</button></div></div>' +
        '</nav>' +
        '<div class="an-search">' + ICON.search + '<input type="search" data-hs autocomplete="off" spellcheck="false" placeholder="' + T('Tìm mã hoặc tên…', 'Search a symbol or name…') + '" aria-label="' + T('Tìm mã', 'Search') + '"><div class="an-sugg" role="listbox" hidden></div></div>' +
        '<nav class="an-nav an-nav2"><button class="an-nv" data-go="compare">' + ICON.cmp + '<span>' + T('So sánh', 'Compare') + '</span></button></nav>' +
      '</header>' +
      '<main class="an-main" data-main></main>' +
      '<footer class="an-foot"><p><b>' + T('Lưu ý:', 'Note:') + '</b> ' + T('Dữ liệu tổng hợp tự động từ nguồn công khai, có thể sai hoặc trễ. Chỉ để nghiên cứu, không phải khuyến nghị đầu tư.', 'Data is compiled automatically from public sources and may be wrong or late. Research only, not investment advice.') + '</p></footer>' +
    '</div>';
    var root = el.firstChild, main = root.querySelector('[data-main]');
    // Esc: the hub withholds document keydown while a module tab is open, so use ctx.onKey (fallback: root keydown)
    function onEsc(fn) { var h = function (e) { if (e.key === 'Escape') fn(); }; if (typeof ctx.onKey === 'function') ctx.onKey(h); root.addEventListener('keydown', h, { signal: signal }); }
    var footEl = root.querySelector('.an-foot'); footEl.remove();
    var view = null, viewCleanup = [], ddMenu = root.querySelector('.an-ddm'), ddBtn = root.querySelector('[data-dd]');

    function closeDd() { ddMenu.hidden = true; ddBtn.setAttribute('aria-expanded', 'false'); }
    root.addEventListener('click', function (e) {
      var dd = e.target.closest('[data-dd]');
      if (dd) { var open = ddMenu.hidden; ddMenu.hidden = !open; ddBtn.setAttribute('aria-expanded', String(open)); return; }
      var go = e.target.closest('[data-go]');
      if (go && root.contains(go) && !go.closest('[data-main]')) { closeDd(); show(go.getAttribute('data-go')); }
    }, { signal: signal });
    document.addEventListener('click', function (e) { if (!e.target.closest('.an-dd')) closeDd(); }, { signal: signal });
    onEsc(closeDd);

    function setNav(v) {
      root.querySelectorAll('.an-head [data-go]').forEach(function (b) {
        var g = b.getAttribute('data-go'), on = g === v || (g === 'macro' && /^macro/.test(v)) || (g === 'vn' && /^ticker-/.test(v)) || (g === 'crypto' && /^coin-/.test(v)) || (g === 'us' && /^us-/.test(v));
        b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      ddBtn.classList.toggle('on', /^macro-|^pe$/.test(v));
    }
    function show(v, initial) {
      viewCleanup.splice(0).forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
      view = v; setNav(v);
      if (!initial) ctx.setParam('a_v', v);
      ctx.store.set('view', v);
      // fresh <main> per view: drops every listener the previous view attached to it
      var fresh = main.cloneNode(false); main.replaceWith(fresh); main = fresh;
      main.addEventListener('scroll', closePop, { passive: true, signal: signal });
      main.scrollTop = 0;
      if (v === 'vn') viewVn();
      else if (v === 'crypto') viewCrypto();
      else if (v === 'us') viewUs();
      else if (/^us-/.test(v)) { viewUs(); usDetail(v.slice(3).toUpperCase()); } // shareable US stock page (a_v=us-<SYM>)
      else if (v === 'compare') viewCompare();
      else if (v === 'pe') viewPe();
      else if (/^macro-/.test(v)) viewMacro(v.slice(6));
      else if (/^ticker-/.test(v)) viewTicker(v.slice(7));
      else if (/^coin-/.test(v)) viewCoin(v.slice(5));
      else viewCrypto();
      main.appendChild(footEl);
    }
    function onCleanup(f) { viewCleanup.push(f); }

    // ---------- shared table helpers ----------
    function proxyScroll(wrap) {
      // HUB-22 sticky proxy scrollbar (sticky at the bottom of the scroller, mirrors the table's horizontal scroll)
      var bar = document.createElement('div'); bar.className = 'an-pbar'; bar.innerHTML = '<div></div>';
      wrap.after(bar);
      var lock = false;
      function sync() {
        var t = wrap.firstElementChild; if (!t) return;
        bar.firstChild.style.width = t.scrollWidth + 'px';
        bar.style.display = t.scrollWidth > wrap.clientWidth + 1 ? '' : 'none';
        bar.scrollLeft = wrap.scrollLeft;
      }
      wrap.addEventListener('scroll', function () { if (lock) { lock = false; return; } lock = true; bar.scrollLeft = wrap.scrollLeft; }, { passive: true });
      bar.addEventListener('scroll', function () { if (lock) { lock = false; return; } lock = true; wrap.scrollLeft = bar.scrollLeft; }, { passive: true });
      var ro = new ResizeObserver(sync); ro.observe(wrap); onCleanup(function () { ro.disconnect(); });
      return sync;
    }
    // long tables (owner 2026-12-04 "big lists are laggy"): only the rows near the viewport are in the DOM (BCHub.vrows,
    // chart-hub.js); a body with ≤ threshold rows (default 100) is rendered whole as before
    function vbody(tbody, cols, html, rowH, threshold) {
      var V = window.BCHub && window.BCHub.vrows;
      var v = V ? V(tbody, { cols: cols, html: html, rowH: rowH, threshold: threshold })
        : { update: function (n) { var h = []; for (var i = 0; i < n; i++) h.push(html(i)); tbody.innerHTML = h.join(''); }, destroy: function () {} };
      onCleanup(function () { v.destroy(); });
      return v;
    }
    // typing in a filter of a long list re-filters 150 ms after the last keystroke (short lists: at once)
    function settle(fn, n) { var t = 0; return function () { clearTimeout(t); if (n() > 300) t = setTimeout(fn, 150); else fn(); }; }
    function moatPill(m) { return m && MOAT[m] ? '<span class="an-moat an-moat-' + m + '">' + MOAT[m][L === 'en' ? 1 : 0] + '</span>' : '<span class="an-mute">—</span>'; }
    function emptyCard(title, body, actions) {
      return '<div class="an-empty"><img src="/assets/img/icons3d/bc-ic-chart-tool-256.webp" alt="" width="72" height="72" loading="lazy" onerror="this.remove()"><h3>' + title + '</h3><p>' + body + '</p>' + (actions || '') + '</div>';
    }
    function snapshot(list, qFn) {
      // HUB-17 per-list session snapshot {t, q, y, x}
      var key = 'bct.ls:' + list, timer = 0;
      function save() {
        clearTimeout(timer);
        timer = setTimeout(function () {
          try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), q: qFn(), y: main.scrollTop, x: (main.querySelector('.an-twrap') || {}).scrollLeft || 0 })); } catch (e) { /* storage blocked */ }
        }, 300);
      }
      ['scroll', 'input', 'change', 'click'].forEach(function (ev) { main.addEventListener(ev, save, { passive: true, signal: signal }); });
      onCleanup(function () { clearTimeout(timer); ['scroll', 'input', 'change', 'click'].forEach(function (ev) { main.removeEventListener(ev, save); }); });
      return {
        read: function () { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { return null; } },
        restore: function (snap, q) {
          if (!snap || !lsNorm(snap.q, q)) return;
          var t0 = Date.now(), cancel = false;
          var stop = function () { cancel = true; };
          ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { main.addEventListener(ev, stop, { once: true, passive: true }); });
          (function tick() {
            if (cancel) return;
            if (main.scrollHeight - main.clientHeight >= snap.y || Date.now() - t0 > 8000) {
              main.scrollTop = snap.y; var w = main.querySelector('.an-twrap'); if (w) w.scrollLeft = snap.x || 0; return;
            }
            setTimeout(tick, 80);
          })();
        }
      };
    }
    function myParams(prefix) {
      var out = new URLSearchParams();
      new URLSearchParams(location.search).forEach(function (v, k) { if (k.indexOf(prefix) === 0) out.set(k.slice(prefix.length), v); });
      return out;
    }
    function writeParams(prefix, sp) {
      var cur = new URLSearchParams(location.search), keys = [];
      cur.forEach(function (v, k) { if (k.indexOf(prefix) === 0) keys.push(k); });
      keys.forEach(function (k) { ctx.setParam(k, null); });
      sp.forEach(function (v, k) { ctx.setParam(prefix + k, v); });
    }

    // ---------- watchlists (HUB-24…28) ----------
    var WL_KEY = 'watchlists.v1';
    function wlLoad() {
      var s = ctx.store.get(WL_KEY, null);
      if (Array.isArray(s)) s = { active: 'Default', lists: { Default: s } };
      if (!s || typeof s !== 'object' || !s.lists) s = { active: null, lists: {} };
      return s;
    }
    var wl = wlLoad();
    function wlSave() { ctx.store.set(WL_KEY, wl); }
    function wlHas(sym) { return Object.keys(wl.lists).some(function (n) { return wl.lists[n].indexOf(sym) >= 0; }); }
    var wlListeners = [];
    function wlChanged() { wlSave(); wlListeners.forEach(function (f) { f(); }); }
    window.addEventListener('storage', function (e) { if (e.key && /watchlists\.v1$/.test(e.key)) { wl = wlLoad(); wlListeners.forEach(function (f) { f(); }); } }, { signal: signal });
    function askName(msg, def) { var n = window.prompt(msg, def || ''); return n == null ? null : n.trim() || null; }
    var pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; } }
    document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target) && !e.target.closest('[data-star],[data-bulk]')) closePop(); }, { signal: signal });
    onEsc(closePop);
    function placePop(btn, node) {
      closePop(); pop = node; node.className = 'an-pop'; root.appendChild(node);
      var r = btn.getBoundingClientRect(), pr = root.getBoundingClientRect(), h = node.offsetHeight, w = node.offsetWidth;
      var top = r.bottom + 6 + h < window.innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
      var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
      node.style.top = (top - pr.top) + 'px'; node.style.left = (left - pr.left) + 'px';
    }
    function starClick(btn, sym) {
      var names = Object.keys(wl.lists);
      if (!names.length) {
        var n = askName(T('Tên watchlist mới:', 'New watchlist name:'), T('Danh sách 1', 'List 1'));
        if (!n) return;
        wl.lists[n] = [sym]; wl.active = n; wlChanged(); return;
      }
      if (names.length === 1) {
        var l = wl.lists[names[0]], i = l.indexOf(sym);
        if (i >= 0) l.splice(i, 1); else l.push(sym);
        wlChanged(); return;
      }
      var node = document.createElement('div');
      function draw() {
        node.innerHTML = '<div class="an-pop-h">' + esc(sym) + '<button data-x aria-label="×">×</button></div>' +
          Object.keys(wl.lists).sort().map(function (nm) { return '<label><input type="checkbox" data-l="' + esc(nm) + '"' + (wl.lists[nm].indexOf(sym) >= 0 ? ' checked' : '') + '> ' + esc(nm) + ' <span class="an-mute">(' + wl.lists[nm].length + ')</span></label>'; }).join('') +
          '<button class="an-btn an-btn-sm" data-new>+ ' + T('Tạo mới và thêm', 'Create new + add') + '</button>';
      }
      draw();
      node.addEventListener('change', function (e) { var nm = e.target.getAttribute('data-l'); if (!nm) return; var l = wl.lists[nm], i = l.indexOf(sym); if (e.target.checked && i < 0) l.push(sym); if (!e.target.checked && i >= 0) l.splice(i, 1); wlChanged(); draw(); });
      node.addEventListener('click', function (e) {
        if (e.target.closest('[data-x]')) closePop();
        if (e.target.closest('[data-new]')) { var n = askName(T('Tên watchlist mới:', 'New watchlist name:')); if (!n) return; if (wl.lists[n]) { alert(T('Tên đã tồn tại.', 'That name already exists.')); return; } wl.lists[n] = [sym]; wlChanged(); draw(); }
      });
      placePop(btn, node);
    }
    function download(name, text) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    function today() { return new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); }

    // =================== VN stock screener (HUB-11…28) ===================
    var VN_RANGES = [['disc', T('Biên an toàn (%)', 'Margin of safety (%)'), T('+ = rẻ hơn giá trị nội tại', '+ = below intrinsic value')], ['pe', 'P/E'], ['pb', 'P/B'], ['ps', 'P/S'], ['ev', 'EV/EBITDA'], ['roe', 'ROE (%)'], ['roic', 'ROIC (%)']];
    var VN_MINS = [['roa', 'ROA (%) ≥'], ['nm', T('Biên LN ròng (%) ≥', 'Net margin (%) ≥')], ['dy', T('Cổ tức (%)', 'Dividend yield (%)'), 'range'], ['yd', T('Số năm trả cổ tức ≥', 'Dividend years ≥')], ['mc', T('Vốn hóa (tỷ)', 'Market cap (bn)'), 'range'], ['vol', T('Khối lượng ≥', 'Volume ≥')], ['de', T('Nợ/VCSH ≤', 'D/E ≤'), 'max'], ['rg', T('Tăng DT 5 năm (%) ≥', '5y revenue growth (%) ≥')], ['pg', T('Tăng LN 5 năm (%) ≥', '5y profit growth (%) ≥')]];
    var VN_COLS = [
      ['star', '★'], ['s', T('Mã', 'Symbol')], ['ex', T('Sàn', 'Exch.')], ['n', T('Tên', 'Name')], ['ind', T('Ngành', 'Industry')], ['moat', 'Moat'],
      ['p', T('Giá', 'Price'), 0], ['iv', T('Giá trị nội tại', 'Intrinsic value'), 0], ['disc', T('Biên an toàn %', 'Margin of safety %'), 's'], ['mc', T('Vốn hóa (tỷ)', 'Mkt cap (bn)'), 0],
      ['mc_iv', T('VH định giá (tỷ)', 'Value cap (bn)'), 0], ['pe', 'P/E', 1], ['pb', 'P/B', 1], ['roe', 'ROE', 1], ['roic', 'ROIC', 1], ['nm', T('Biên LN', 'Net margin'), 1],
      ['dy', T('Cổ tức', 'Div. yield'), 1], ['yd', T('Năm trả CT', 'Div. years'), 0], ['de', T('Nợ/VCSH', 'D/E'), 2], ['rg', T('Tăng DT 5Y', 'Rev. 5Y'), 1], ['pg', T('Tăng LN 5Y', 'Profit 5Y'), 1]
    ];
    function vnRow(r) {
      var o = {
        s: r.s || r.symbol, n: r.n || r.name || '', ex: r.ex || r.exchange || '', ind: r.ind || r.industry || '', moat: r.moat || null,
        p: num(r.p != null ? r.p : r.price), iv: num(r.iv), mc: num(r.mc), pe: num(r.pe), pb: num(r.pb), ps: num(r.ps), ev: num(r.ev),
        roe: num(r.roe), roic: num(r.roic), roa: num(r.roa), nm: num(r.nm), dy: num(r.dy), yd: num(r.yd), vol: num(r.vol), de: num(r.de),
        rg: num(r.rg != null ? r.rg : r.rg5), pg: num(r.pg != null ? r.pg : r.pg5), fcf: !!r.fcf
      };
      o._p0 = o.p; o._mc0 = o.mc; o._pe0 = o.pe; o._pb0 = o.pb; o._ps0 = o.ps;
      o.disc = disc(o.iv, o.p); o.mc_iv = o.mc != null && o.iv && o.p ? o.mc * o.iv / o.p : null;
      return o;
    }
    var vnData = null;
    function loadVn() { return vnData ? Promise.resolve(vnData) : getJson(DATA + 'vn-stocks.json').then(function (j) { vnData = (Array.isArray(j) ? j : j.rows || []).map(vnRow); return vnData; }); }

    function viewVn() {
      main.innerHTML = '<section class="an-hero"><h1>' + T('Phân tích cơ bản cổ phiếu Việt Nam', 'Vietnam stock fundamentals') + '</h1><p class="an-lead" data-lead>' + T('Đang tải…', 'Loading…') + '</p></section>' +
        '<div class="an-grid">' +
        '<details class="an-side" data-side open><summary>' + T('Bộ lọc', 'Filters') + ' <i class="an-car">▾</i></summary><div class="an-side-in">' +
          '<button class="an-btn an-btn-block" data-reset>' + ICON.reset + T('Xóa bộ lọc', 'Clear filters') + '</button>' +
          '<div class="an-fs"><h4>' + ICON.star + ' Watchlist</h4><select data-wl-sel></select><div class="an-wlbtn">' +
            '<button data-wl="new" title="' + T('Tạo watchlist', 'New list') + '">' + ICON.plus + '</button><button data-wl="ren" title="' + T('Đổi tên', 'Rename') + '">' + ICON.edit + '</button><button data-wl="del" title="' + T('Xóa', 'Delete') + '">' + ICON.trash + '</button>' +
            '<button data-wl="exp" title="' + T('Xuất CSV', 'Export CSV') + '">' + ICON.down + '</button><button data-wl="imp" title="' + T('Nhập CSV', 'Import CSV') + '">' + ICON.up + '</button><button data-wl="chart" title="' + T('Mở trên biểu đồ', 'Open on chart') + '">' + ICON.chart + '</button>' +
            '<input type="file" accept=".csv,text/csv" multiple hidden data-wl-file></div>' +
            '<label class="an-chk"><input type="checkbox" data-f="wl"> ' + T('Chỉ xem watchlist đang chọn', 'Only the selected watchlist') + '</label><p class="an-hint" data-wl-hint></p></div>' +
          '<div class="an-fs"><h4>' + T('Chiến lược (1 click)', 'Strategy (1 click)') + '</h4><select data-preset><option value="">— ' + T('Không', 'None') + ' —</option>' +
            Object.keys(PRESETS).map(function (k) { return '<option value="' + k + '">' + esc(PRESETS[k][L][0]) + '</option>'; }).join('') + '</select><p class="an-hint" data-preset-desc></p></div>' +
          '<div class="an-fs"><h4>' + T('Tìm mã / tên', 'Symbol / name') + '</h4><input type="search" data-f="q" placeholder="FPT, MBB…"></div>' +
          '<div class="an-fs"><h4>' + T('Sàn', 'Exchange') + '</h4><div class="an-box">' + ['HOSE', 'HNX', 'UPCOM'].map(function (x) { return '<label class="an-chk"><input type="checkbox" data-ex="' + x + '"> ' + x + '</label>'; }).join('') + '</div><p class="an-hint">' + T('Bỏ chọn hết = xem tất cả', 'None ticked = all') + '</p></div>' +
          '<div class="an-fs"><h4>' + T('Ngành', 'Industry') + '</h4><select multiple size="6" data-ind></select><p class="an-hint">' + T('Ctrl/Cmd-click để chọn nhiều', 'Ctrl/Cmd-click to pick several') + '</p></div>' +
          '<div class="an-fs"><h4>Moat</h4>' + ['wide', 'narrow', 'none', 'eroding', 'null'].map(function (m) { return '<label class="an-chk"><input type="checkbox" data-moat="' + m + '"> ' + (m === 'null' ? T('Chưa phân tích', 'Not analysed') : MOAT[m][L === 'en' ? 1 : 0]) + '</label>'; }).join('') + '</div>' +
          VN_RANGES.map(function (r) { return '<div class="an-fs"><h4>' + r[1] + '</h4><div class="an-rg"><input type="number" step="any" data-n="' + r[0] + '-min" placeholder="' + T('từ', 'from') + '"><input type="number" step="any" data-n="' + r[0] + '-max" placeholder="' + T('đến', 'to') + '"></div>' + (r[2] ? '<p class="an-hint">' + r[2] + '</p>' : '') + '</div>'; }).join('') +
          VN_MINS.map(function (r) {
            if (r[2] === 'range') return '<div class="an-fs"><h4>' + r[1] + '</h4><div class="an-rg"><input type="number" step="any" data-n="' + r[0] + '-min" placeholder="' + T('từ', 'from') + '"><input type="number" step="any" data-n="' + r[0] + '-max" placeholder="' + T('đến', 'to') + '"></div></div>';
            return '<div class="an-fs"><h4>' + r[1] + '</h4><input type="number" step="any" data-n="' + r[0] + (r[2] === 'max' ? '-max' : '-min') + '"></div>';
          }).join('') +
          '<label class="an-chk"><input type="checkbox" data-n="fcf-positive"> ' + T('Chỉ FCF dương', 'Positive FCF only') + '</label>' +
        '</div></details>' +
        '<section class="an-res"><div class="an-rbar"><b data-count>…</b><span class="an-mute">' + T('Bấm tiêu đề cột để sắp xếp · ★ trong tiêu đề để thêm/bớt cả nhóm đang lọc', 'Click a header to sort · ★ in the header adds/removes all filtered rows') + '</span></div>' +
          '<div class="an-twrap"><table class="an-t an-t-vn"><thead><tr>' + VN_COLS.map(function (c) {
            if (c[0] === 'star') return '<th class="an-c-star"><button data-bulk title="' + T('Thêm/bớt cả nhóm vào watchlist', 'Bulk add/remove to a watchlist') + '">★</button></th>';
            return '<th data-sort="' + c[0] + '"' + (c[2] != null ? ' class="r"' : '') + '>' + c[1] + '<i></i></th>';
          }).join('') + '</tr></thead><tbody data-tb></tbody></table></div></section></div>';

      var side = main.querySelector('[data-side]');
      if (ctx.isMobile() || window.innerWidth <= 720) side.open = false;
      var tb = main.querySelector('[data-tb]'), countEl = main.querySelector('[data-count]');
      var indSel = main.querySelector('[data-ind]'), wlSel = main.querySelector('[data-wl-sel]');
      var sort = { key: 'mc', dir: 'desc' }, rows = [], filtered = [];
      var syncBar = proxyScroll(main.querySelector('.an-twrap'));
      var snap = snapshot('vn', function () { return buildQuery().toString(); });

      function q(sel) { return main.querySelector(sel); }
      function nv(k) { var i = q('[data-n="' + k + '"]'); return i ? num(i.value) : null; }
      function readF() {
        return {
          q: (q('[data-f=q]').value || '').trim().toLowerCase(),
          ex: [].slice.call(main.querySelectorAll('[data-ex]:checked')).map(function (x) { return x.getAttribute('data-ex'); }),
          ind: [].slice.call(indSel.selectedOptions).map(function (o) { return o.value; }),
          moat: [].slice.call(main.querySelectorAll('[data-moat]:checked')).map(function (x) { return x.getAttribute('data-moat'); }),
          wl: q('[data-f=wl]').checked, fcf: q('[data-n="fcf-positive"]').checked
        };
      }
      function apply() {
        var f = readF(), act = wl.active && wl.lists[wl.active], set = act ? new Set(act) : null;
        filtered = rows.filter(function (r) {
          if (f.q && (r.s + ' ' + r.n).toLowerCase().indexOf(f.q) < 0) return false;
          if (f.ex.length && f.ex.indexOf(r.ex) < 0) return false;
          if (f.ind.length && f.ind.indexOf(r.ind) < 0) return false;
          if (f.moat.length && f.moat.indexOf(r.moat || 'null') < 0) return false;
          if (f.wl && (!set || !set.has(r.s))) return false;
          if (f.fcf && !r.fcf) return false;
          var i, k;
          for (i = 0; i < VN_RANGES.length; i++) {
            k = VN_RANGES[i][0];
            if (k === 'disc') { var lo = nv('disc-min'), hi = nv('disc-max'); if ((lo != null && (r.disc == null || r.disc < lo)) || (hi != null && (r.disc == null || r.disc > hi))) return false; continue; }
            if (!inRange(r[k], [nv(k + '-min'), nv(k + '-max')])) return false;
          }
          if (!inRange(r.dy, [nv('dy-min'), nv('dy-max')]) || !inRange(r.mc, [nv('mc-min'), nv('mc-max')])) return false;
          var mins = ['roa', 'nm', 'yd', 'vol', 'rg', 'pg'];
          for (i = 0; i < mins.length; i++) { var m = nv(mins[i] + '-min'); if (m != null && (r[mins[i]] == null || r[mins[i]] < m)) return false; }
          var de = nv('de-max'); if (de != null && (r.de == null || r.de > de)) return false;
          return true;
        });
        filtered = sortRows(filtered, sort.key, sort.dir);
        render(); writeParams('s_', buildQuery());
      }
      function cell(r, c) {
        var k = c[0], v = r[k];
        if (k === 'star') return '<td class="an-c-star"><button data-star="' + esc(r.s) + '" class="' + (wlHas(r.s) ? 'on' : '') + '" aria-label="★">' + ICON.star + '</button></td>';
        if (k === 's') return '<td class="an-sym"><a href="#" data-ticker="' + esc(r.s) + '">' + esc(r.s) + '</a></td>';
        if (k === 'n') return '<td class="an-name" title="' + esc(r.n) + '">' + esc(r.n) + '</td>';
        if (k === 'ind') return '<td><a href="#" class="an-ind" data-ind-link="' + esc(r.ind) + '">' + esc(r.ind) + '</a></td>';
        if (k === 'moat') return '<td>' + moatPill(r.moat) + '</td>';
        if (k === 'ex') return '<td>' + esc(r.ex) + '</td>';
        if (k === 'disc') return '<td class="r ' + (v == null ? '' : v >= 0 ? 'up' : 'dn') + '" data-c="disc">' + (v == null ? '—' : sgn1(v) + '%') + '</td>';
        var dp = c[2], txt = dp === 2 ? f2(v) : dp === 1 ? f1(v) : f0(v);
        return '<td class="r" data-c="' + k + '">' + txt + '</td>';
      }
      var vb = null;
      function render() {
        countEl.textContent = nf0.format(filtered.length) + ' ' + T('mã', 'stocks');
        if (!vb) vb = vbody(tb, VN_COLS.length, function (i) { var r = filtered[i]; return '<tr data-s="' + esc(r.s) + '">' + VN_COLS.map(function (c) { return cell(r, c); }).join('') + '</tr>'; }, 38);
        vb.update(filtered.length);
        if (!filtered.length) tb.innerHTML = '<tr><td colspan="' + VN_COLS.length + '" class="an-none">' + T('Không có mã nào thỏa tiêu chí.', 'No stock matches the criteria.') + '</td></tr>';
        main.querySelectorAll('th[data-sort]').forEach(function (th) { var on = th.getAttribute('data-sort') === sort.key; th.classList.toggle('on', on); th.querySelector('i').textContent = on ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''; th.setAttribute('aria-sort', on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'); });
        var bulk = q('[data-bulk]'); bulk.disabled = !filtered.length; bulk.classList.toggle('on', filtered.some(function (r) { return wlHas(r.s); }));
        syncBar();
      }
      function buildQuery() {
        var sp = new URLSearchParams(), f = readF();
        if (f.q) sp.set('q', q('[data-f=q]').value.trim());
        if (f.ind.length) sp.set('ind', f.ind.join('|'));
        main.querySelectorAll('[data-n]').forEach(function (i) { if (i.type === 'number' && i.value !== '') sp.set(i.getAttribute('data-n').replace('-', '_'), i.value); });
        if (f.fcf) sp.set('fcf', '1');
        if (f.wl) sp.set('wl', '1');
        if (wl.active && wl.lists[wl.active]) sp.set('wl_name', wl.active);
        if (f.ex.length) sp.set('ex', f.ex.join(','));
        if (f.moat.length) sp.set('moat', f.moat.join(','));
        sp.set('sort', sort.key + '_' + sort.dir);
        return sp;
      }
      function loadQuery(sp) {
        if (sp.get('q')) q('[data-f=q]').value = sp.get('q');
        main.querySelectorAll('[data-n]').forEach(function (i) { var k = i.getAttribute('data-n').replace('-', '_'); if (i.type === 'number' && sp.get(k) != null) i.value = sp.get(k); });
        if (sp.get('fcf') === '1') q('[data-n="fcf-positive"]').checked = true;
        if (sp.get('wl') === '1') q('[data-f=wl]').checked = true;
        if (sp.get('wl_name') && wl.lists[sp.get('wl_name')]) { wl.active = sp.get('wl_name'); wlSave(); }
        (sp.get('ex') || '').split(',').filter(Boolean).forEach(function (x) { var c = q('[data-ex="' + x + '"]'); if (c) c.checked = true; });
        (sp.get('moat') || '').split(',').filter(Boolean).forEach(function (x) { var c = q('[data-moat="' + x + '"]'); if (c) c.checked = true; });
        var inds = (sp.get('ind') || '').split('|').filter(Boolean);
        [].forEach.call(indSel.options, function (o) { o.selected = inds.indexOf(o.value) >= 0; });
        var so = (sp.get('sort') || 'mc_desc').match(/^(.+)_(asc|desc)$/); if (so) sort = { key: so[1], dir: so[2] };
      }
      function clearAll() {
        main.querySelectorAll('.an-side input').forEach(function (i) { if (i.type === 'checkbox') i.checked = false; else if (i.type !== 'file') i.value = ''; });
        [].forEach.call(indSel.options, function (o) { o.selected = false; });
        q('[data-preset]').value = ''; q('[data-preset-desc]').textContent = '';
      }
      function wlUi() {
        var names = Object.keys(wl.lists).sort();
        wlSel.innerHTML = '<option value="">— ' + T('Tất cả mã', 'All stocks') + ' —</option>' + names.map(function (n) { return '<option value="' + esc(n) + '"' + (n === wl.active ? ' selected' : '') + '>' + esc(n) + ' (' + wl.lists[n].length + ')</option>'; }).join('');
        q('[data-wl-hint]').textContent = !names.length ? T('Chưa có watchlist nào — bấm + để tạo.', 'No watchlist yet — press + to create one.')
          : !wl.active || !wl.lists[wl.active] ? names.length + ' ' + T('watchlist đã tạo', 'watchlists created') : wl.lists[wl.active].length + ' ' + T('mã trong', 'symbols in') + ' "' + wl.active + '"';
        tb.querySelectorAll('[data-star]').forEach(function (b) { b.classList.toggle('on', wlHas(b.getAttribute('data-star'))); });
      }
      wlListeners.push(function () { wlUi(); if (q('[data-f=wl]').checked) apply(); else render(); });
      onCleanup(function () { wlListeners.length = 0; });

      function bulk(btn) {
        var syms = filtered.map(function (r) { return r.s; }), node = document.createElement('div');
        function draw() {
          var names = Object.keys(wl.lists).sort();
          node.innerHTML = '<div class="an-pop-h">' + T('Cả nhóm: ', 'Bulk: ') + nf0.format(syms.length) + ' ' + T('mã đang lọc', 'filtered') + '<button data-x aria-label="×">×</button></div>' +
            (names.length ? names.map(function (n) {
              var l = wl.lists[n], add = syms.filter(function (s) { return l.indexOf(s) < 0; }).length, rem = syms.length - add;
              return '<div class="an-pop-row"><span>' + esc(n) + '</span><button class="an-btn an-btn-sm" data-add="' + esc(n) + '"' + (add ? '' : ' disabled') + '>+' + add + '</button><button class="an-btn an-btn-sm" data-rem="' + esc(n) + '"' + (rem ? '' : ' disabled') + '>−' + rem + '</button></div>';
            }).join('') : '<p class="an-mute">' + T('Chưa có watchlist — tạo mới bên dưới.', 'No watchlist yet — create one below.') + '</p>') +
            '<button class="an-btn an-btn-sm" data-newall>+ ' + T('Tạo watchlist mới từ ' + syms.length + ' mã', 'New list from all ' + syms.length) + '</button>';
        }
        draw();
        node.addEventListener('click', function (e) {
          var t = e.target.closest('button'); if (!t) return;
          if (t.hasAttribute('data-x')) return closePop();
          var n = t.getAttribute('data-add'), m = t.getAttribute('data-rem');
          if (n) { var l = wl.lists[n], toAdd = syms.filter(function (s) { return l.indexOf(s) < 0; }); if (!confirm(T('Thêm ' + toAdd.length + ' mã vào "' + n + '"?', 'Add ' + toAdd.length + ' symbols to "' + n + '"?'))) return; toAdd.forEach(function (s) { l.push(s); }); wlChanged(); draw(); }
          if (m) { var l2 = wl.lists[m], rm = syms.filter(function (s) { return l2.indexOf(s) >= 0; }); if (!confirm(T('Bỏ ' + rm.length + ' mã khỏi "' + m + '"?', 'Remove ' + rm.length + ' symbols from "' + m + '"?'))) return; wl.lists[m] = l2.filter(function (s) { return rm.indexOf(s) < 0; }); wlChanged(); draw(); }
          if (t.hasAttribute('data-newall')) { var nm = askName(T('Tên watchlist mới:', 'New watchlist name:')); if (!nm) return; if (wl.lists[nm]) { alert(T('Tên đã tồn tại.', 'That name already exists.')); return; } wl.lists[nm] = syms.slice(); wl.active = nm; wlChanged(); draw(); }
        });
        placePop(btn, node);
      }

      var applySoon = settle(apply, function () { return rows.length; });
      main.addEventListener('input', function (e) { if (e.target.closest('.an-side') && !e.target.matches('[data-wl-file]')) { if (textLike(e.target)) applySoon(); else apply(); } }, { signal: signal });
      main.addEventListener('change', function (e) {
        var t = e.target;
        if (t.matches('[data-preset]')) {
          var p = PRESETS[t.value]; clearAll(); t.value = p ? t.value : '';
          if (p) { Object.keys(p.v).forEach(function (k) { var i = q('[data-n="' + k + '"]'); if (!i) return; if (i.type === 'checkbox') i.checked = !!p.v[k]; else i.value = p.v[k]; }); q('[data-preset-desc]').textContent = p[L][1]; }
          apply(); return;
        }
        if (t.matches('[data-wl-sel]')) { wl.active = t.value || null; wlChanged(); apply(); return; }
        if (t.matches('[data-wl-file]')) {
          var files = [].slice.call(t.files || []), msgs = [], tot = { files: 0, lists: 0, added: 0 };
          Promise.all(files.map(function (fl) { return fl.text().then(function (txt) { var r = wlImport(wl.lists, txt); tot.files++; tot.lists += r.lists; tot.added += r.added; }).catch(function (err) { msgs.push(fl.name + ': ' + err.message); }); }))
            .then(function () { wlChanged(); alert(T('Đã nhập ', 'Imported ') + tot.files + T(' tệp, ', ' files, ') + tot.lists + T(' danh sách, +', ' lists, +') + tot.added + T(' mã.', ' symbols.') + (msgs.length ? '\n' + msgs.join('\n') : '')); t.value = ''; });
          return;
        }
        if (t.closest('.an-side') && !textLike(t)) apply();
      }, { signal: signal });
      main.addEventListener('click', function (e) {
        var t = e.target;
        var th = t.closest('th[data-sort]');
        if (th) { var k = th.getAttribute('data-sort'); sort = sort.key === k ? { key: k, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' }; apply(); return; }
        var st = t.closest('[data-star]'); if (st) { starClick(st, st.getAttribute('data-star')); return; }
        var bk = t.closest('[data-bulk]'); if (bk) { bulk(bk); return; }
        if (t.closest('[data-reset]')) { clearAll(); sort = { key: 'mc', dir: 'desc' }; apply(); return; }
        var il = t.closest('[data-ind-link]');
        if (il) {
          e.preventDefault(); var name = il.getAttribute('data-ind-link'), sel = [].slice.call(indSel.selectedOptions).map(function (o) { return o.value; });
          var only = sel.length === 1 && sel[0] === name;
          [].forEach.call(indSel.options, function (o) { o.selected = !only && o.value === name; });
          apply(); main.querySelector('.an-res').scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
        }
        var oc = t.closest('[data-open-chart]'); if (oc) { e.preventDefault(); ctx.openChart(oc.getAttribute('data-open-chart')); return; }
        var tk = t.closest('[data-ticker]'); if (tk) { e.preventDefault(); show('ticker-' + tk.getAttribute('data-ticker')); return; }
        var w = t.closest('[data-wl]');
        if (w) {
          var a = w.getAttribute('data-wl'), names = Object.keys(wl.lists);
          if (a === 'new') { var n = askName(T('Tên watchlist mới:', 'New watchlist name:')); if (!n) return; if (wl.lists[n]) { alert(T('Tên đã tồn tại.', 'That name already exists.')); return; } wl.lists[n] = []; wl.active = n; wlChanged(); }
          if (a === 'ren') { if (!wl.active) { alert(T('Chọn một watchlist trước.', 'Select a watchlist first.')); return; } var nn = askName(T('Tên mới:', 'New name:'), wl.active); if (!nn || nn === wl.active) return; if (wl.lists[nn]) { alert(T('Tên đã tồn tại.', 'That name already exists.')); return; } wl.lists[nn] = wl.lists[wl.active]; delete wl.lists[wl.active]; wl.active = nn; wlChanged(); }
          if (a === 'del') { if (!wl.active) { alert(T('Chọn một watchlist trước.', 'Select a watchlist first.')); return; } if (!confirm(T('Xóa "' + wl.active + '" (' + wl.lists[wl.active].length + ' mã)? Không thể hoàn tác.', 'Delete "' + wl.active + '" (' + wl.lists[wl.active].length + ' symbols)? This cannot be undone.'))) return; delete wl.lists[wl.active]; wl.active = null; wlChanged(); apply(); }
          if (a === 'exp') {
            if (!names.length) { alert(T('Chưa có watchlist.', 'No watchlist yet.')); return; }
            var one = wl.active && wl.lists[wl.active], data = one ? {} : wl.lists; if (one) data[wl.active] = wl.lists[wl.active];
            download(one ? 'backcomtrader-watchlist-' + wlSlug(wl.active) + '-' + today() + '.csv' : 'backcomtrader-watchlists-' + today() + '.csv', wlCsv(data));
          }
          if (a === 'imp') q('[data-wl-file]').click();
          if (a === 'chart') {
            var syms = [], nm2 = wl.active;
            if (wl.active && wl.lists[wl.active]) syms = wl.lists[wl.active].slice();
            else { names.forEach(function (x) { wl.lists[x].forEach(function (s) { if (syms.indexOf(s) < 0) syms.push(s); }); }); nm2 = T('Watchlist phân tích', 'Analysis watchlist'); }
            if (!syms.length) { alert(T('Watchlist đang trống.', 'The watchlist is empty.')); return; }
            window.open('/' + L + '/tools/chart?wl=' + encodeURIComponent(syms.join(',')) + '&wlname=' + encodeURIComponent(nm2), '_blank', 'noopener');
          }
        }
      }, { signal: signal });

      loadVn().then(function (data) {
        rows = data;
        var inds = {}; rows.forEach(function (r) { if (r.ind) inds[r.ind] = 1; });
        indSel.innerHTML = Object.keys(inds).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).map(function (i) { return '<option>' + esc(i) + '</option>'; }).join('');
        q('[data-lead]').textContent = nf0.format(rows.length) + T(' mã trên HOSE / HNX / UPCOM. Lọc theo tiêu chí, bấm mã để mở biểu đồ.', ' stocks on HOSE / HNX / UPCOM. Filter by criteria; click a symbol to open its chart.');
        var s0 = snap.read(), qs = lsParams(myParams('s_').toString(), s0, Date.now());
        loadQuery(new URLSearchParams(qs)); wlUi(); apply(); snap.restore(s0, buildQuery().toString());
        var bySym = {}; rows.forEach(function (x) { bySym[x.s] = x; });
        startVnPollers(function () { tb.querySelectorAll('tr[data-s]').forEach(function (tr) { var r = bySym[tr.getAttribute('data-s')]; if (!r) return; ['p', 'disc', 'mc', 'mc_iv', 'pe', 'pb'].forEach(function (k) { var td = tr.querySelector('[data-c="' + k + '"]'); if (!td) return; td.textContent = k === 'disc' ? (r.disc == null ? '—' : sgn1(r.disc) + '%') : (k === 'pe' || k === 'pb') ? f1(r[k]) : f0(r[k]); if (k === 'disc') td.className = 'r ' + (r.disc == null ? '' : r.disc >= 0 ? 'up' : 'dn'); }); }); });
      }).catch(function (err) {
        countEl.textContent = '0 ' + T('mã', 'stocks'); q('[data-lead]').textContent = '';
        if (err && err.status === 404) {
          main.querySelector('.an-grid').outerHTML = emptyCard(T('Dữ liệu cổ phiếu Việt Nam đang chờ nguồn được cấp phép', 'Vietnam stock data is waiting for a licensed feed'),
            T('Báo cáo tài chính và giá trong phiên của cổ phiếu VN cần một nguồn dữ liệu có giấy phép. Bộ lọc, chiến lược, watchlist và định giá đã sẵn sàng và sẽ tự hiện khi máy chủ có dữ liệu.', 'Vietnamese financial statements and intraday prices need a licensed data feed. The screener, strategies, watchlists and valuation are ready and appear as soon as the server has the data.'),
            '<div class="an-row"><button class="an-btn an-btn-gold" data-go="crypto">Crypto</button><button class="an-btn" data-go="pe">' + T('Định giá chỉ số', 'Index valuation') + '</button><button class="an-btn" data-go="us">' + T('Cổ phiếu Mỹ', 'US stocks') + '</button></div>');
          main.querySelectorAll('.an-empty [data-go]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-go')); }); });
        } else tb.innerHTML = '<tr><td colspan="' + VN_COLS.length + '" class="an-none">' + T('Lỗi tải dữ liệu: ', 'Data load error: ') + esc(err && err.message) + '</td></tr>';
      });
    }
    // HUB-20 pollers: whole-market snapshot every 90 s, fast tick every 15 s in VN hours (prices ×1000)
    function startVnPollers(onUpdate) {
      var lastUpd = null, snapP = {}, fastP = {};
      function applyLive() {
        (vnData || []).forEach(function (r) {
          var live = fastP[r.s] != null ? fastP[r.s] : snapP[r.s] != null ? snapP[r.s] : null;
          var o = overlay(r, live); r.p = o.p; r.mc = o.mc; r.pe = o.pe; r.pb = o.pb; r.ps = o.ps; r.disc = o.disc; r.mc_iv = o.mc_iv;
        });
        onUpdate();
      }
      function snapPoll() {
        getJson(DATA + 'vn-prices.json', { fresh: true }).then(function (j) {
          if (!j || j.updated_at === lastUpd) return; lastUpd = j.updated_at; snapP = j.prices || {}; applyLive();
        }).catch(function () { /* no snapshot yet */ });
      }
      function fastPoll() {
        if (!vnHours(Date.now())) return;
        getJson(DATA + 'vn-tick.json', { fresh: true }).then(function (j) {
          var p = (j && j.prices) || {}; fastP = {}; Object.keys(p).forEach(function (k) { if (p[k] != null) fastP[k] = p[k] * 1000; }); applyLive();
        }).catch(function () { /* no fast tick yet */ });
      }
      snapPoll(); fastPoll();
      var a = ctx.every(snapPoll, 90000), b = ctx.every(fastPoll, 15000);
      onCleanup(function () { if (typeof a === 'function') a(); else clearInterval(a); if (typeof b === 'function') b(); else clearInterval(b); });
    }

    // =================== VN ticker page (HUB-45…50) ===================
    // Data (licensed VN feed, our server; missing file → honest notice, never invented numbers):
    //   /data/analysis/vn/<SYM>.json  {s, n, ex, ind, profile, ref, vol, hi, lo, price_ts, years[], partial, series{…18 keys}, iv, dcfIn{base,g1,r,gT,netcash,shares,method},
    //                                  ratios{years[4], rows[[key, value×4]]}}
    //   /data/analysis/vn-ohlc/<SYM>.json  {bars:[[t, o, h, l, c, v], …]}  5 years daily
    //   /data/analysis/vn-news/<SYM>.json  {items:[{title, url, source, ts, preview}]}
    var VN_CHARTS = [
      ['rev', T('Doanh thu', 'Revenue'), 'm', T('Tỷ đồng', 'VND bn'), T('Tăng đều > 10%/năm là tốt; đi ngang hoặc giảm cần tìm nguyên nhân.', 'Steady > 10 %/year is good; flat or falling needs a reason.')],
      ['np', T('Lợi nhuận sau thuế', 'Net profit'), 'm', T('Tỷ đồng', 'VND bn'), T('Nên tăng cùng doanh thu; lợi nhuận bất thường một năm cần loại trừ.', 'Should follow revenue; strip one-off years.')],
      ['eps', 'EPS', 'm', 'VND', T('Tăng đều nghĩa là lợi nhuận trên mỗi cổ phiếu không bị pha loãng.', 'Steady growth means profit per share is not diluted.')],
      ['fcf', T('Dòng tiền tự do', 'Free cash flow'), 'm', T('Tỷ đồng', 'VND bn'), T('Dương phần lớn các năm là tốt.', 'Positive in most years is good.')],
      ['mc', T('Vốn hóa', 'Market cap'), 'm', T('Tỷ đồng', 'VND bn'), T('So với lợi nhuận để thấy thị trường trả giá bao nhiêu.', 'Compare with profit to see what the market pays.')],
      ['gm', T('Biên lợi nhuận gộp', 'Gross margin'), 'pct', '%', T('Ổn định qua chu kỳ cho thấy lợi thế cạnh tranh.', 'Stable through the cycle hints at an edge.')],
      ['icr', T('Khả năng trả lãi', 'Interest cover'), 'x', T('lần', '×'), T('> 5 lần an toàn · 2–5 theo dõi · < 2 rủi ro.', '> 5× safe · 2–5 watch · < 2 risky.')],
      ['roe', 'ROE', 'pct', '%', T('Lợi nhuận / vốn chủ cuối năm. > 15% tốt · 10–15% trung bình · < 10% yếu.', 'Profit / closing equity. > 15 % good · 10–15 % average · < 10 % weak.')],
      ['roic', 'ROIC', 'pct', '%', T('Lợi nhuận hoạt động sau thuế / (vốn chủ + vay) bình quân. Cao hơn chi phí vốn (~10–12%) là tạo giá trị.', 'After-tax operating profit / average (equity + borrowings). Above the cost of capital (~10–12 %) creates value.')],
      ['eq', T('Vốn chủ sở hữu (gồm cổ đông thiểu số)', 'Equity (incl. minorities)'), 'm', T('Tỷ đồng', 'VND bn'), T('Tăng dần nhờ lợi nhuận giữ lại là tốt.', 'Growing from retained profit is good.')],
      ['sh', T('Số cổ phiếu lưu hành', 'Shares outstanding'), 'x', T('triệu', 'million'), T('Tăng nhanh nghĩa là bị pha loãng.', 'Fast growth means dilution.')],
      ['de', T('Nợ phải trả / vốn chủ (D/E)', 'Liabilities / equity (D/E)'), 'x', T('lần', '×'), T('Tổng nợ phải trả / vốn chủ. < 0,5 an toàn · 0,5–1 bình thường · > 2 rủi ro (trừ ngân hàng).', 'Total liabilities / equity. < 0.5 safe · 0.5–1 normal · > 2 risky (not banks).')],
      ['payout', T('Tỷ lệ chi trả cổ tức', 'Payout ratio'), 'pct', '%', T('30–70% cân bằng giữa chia và giữ lại.', '30–70 % balances paying and keeping.')],
      ['dy', T('Tỷ suất cổ tức', 'Dividend yield'), 'pct', '%', T('So với lãi tiết kiệm.', 'Compare with deposit rates.')],
      ['dso', T('Số ngày thu tiền', 'Days sales outstanding'), 'x', T('ngày', 'days'), T('Tăng dần là dấu hiệu khó thu tiền.', 'Rising means slower collection.')],
      ['dio', T('Số ngày tồn kho', 'Days inventory'), 'x', T('ngày', 'days'), T('Tăng dần là hàng chậm bán.', 'Rising means slower-moving stock.')],
      ['cr', T('Thanh toán hiện hành', 'Current ratio'), 'x', T('lần', '×'), T('> 1,5 an toàn · 1–1,5 theo dõi · < 1 căng.', '> 1.5 safe · 1–1.5 watch · < 1 tight.')],
      ['at', T('Vòng quay tài sản', 'Asset turnover'), 'x', T('lần', '×'), T('> 1 nhẹ vốn · 0,5–1 bình thường · < 0,3 nặng vốn.', '> 1 light · 0.5–1 normal · < 0.3 capital-heavy.')]
    ];
    function viewTicker(sym) {
      sym = String(sym || '').toUpperCase();
      main.innerHTML = '<section class="an-detail an-tick" data-tick="' + esc(sym) + '"><p><a href="#" class="an-back" data-tback>' + T('← Danh sách cổ phiếu', '← Stock list') + '</a></p><div data-th><p class="an-mute">' + T('Đang tải…', 'Loading…') + '</p></div></section>';
      main.querySelector('[data-tback]').addEventListener('click', function (e) { e.preventDefault(); show('vn'); });
      var host = main.querySelector('[data-th]');
      Promise.all([
        loadVn().catch(function () { return []; }),
        getJsonRetry(DATA + 'vn/' + encodeURIComponent(sym) + '.json').then(function (j) { return j; }, function (e) { return { _err: e.status || 0 }; })
      ]).then(function (p) {
        var row = p[0].find(function (x) { return x.s === sym; }), tj = p[1];
        if (!row && tj._err != null) {
          host.innerHTML = emptyCard(T('Chưa có dữ liệu cho ', 'No data for ') + esc(sym),
            T('Trang mã cổ phiếu Việt Nam cần nguồn báo cáo tài chính và giá được cấp phép. Khi có nguồn, trang này tự hiển thị.', 'VN ticker pages need a licensed feed of financial statements and prices. The page fills in once that feed exists.'),
            '<div class="an-row"><button class="an-btn an-btn-gold" data-go="crypto">Crypto</button><button class="an-btn" data-go="pe">' + T('Định giá chỉ số', 'Index valuation') + '</button></div>');
          host.querySelectorAll('.an-empty [data-go]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-go')); }); });
          return;
        }
        var t = Object.assign({ s: sym }, row || {}, tj._err == null ? tj : {});
        var ref = num(t.ref), p0 = num(row ? row.p : t.p), live = { p: p0, ts: num(t.price_ts) };
        host.innerHTML =
          '<header class="an-th"><h1><span class="an-tsym">' + esc(sym) + '</span> <button class="an-tstar' + (wlHas(sym) ? ' on' : '') + '" data-star="' + esc(sym) + '" aria-label="★">' + ICON.star + '</button> <span class="an-tname">— ' + esc(t.n || '') + '</span></h1>' +
          '<p class="an-tmeta">' + [t.ex, t.ind].filter(Boolean).map(esc).join(' · ') + ' · <a href="#" data-tchart>' + T('Xem trên chart →', 'Open on the chart →') + '</a></p>' +
          (t.profile ? '<div class="an-tprof"><p class="an-clamp" data-prof>' + esc(t.profile) + '</p><button class="an-linkbtn" data-more>' + T('Xem thêm', 'More') + '</button></div>' : '') + '</header>' +
          '<div class="an-ttiles" data-tiles></div><p class="an-tbadge" data-badge hidden></p>' +
          '<div data-tbody></div>';
        var tiles = host.querySelector('[data-tiles]'), badge = host.querySelector('[data-badge]');
        function paintTiles() {
          var ch = chgLabel(live.p, ref, f0), up = live.p != null && ref ? live.p >= ref : null;
          tiles.innerHTML = '<div class="an-tile"><span>' + T('Giá', 'Price') + '</span><b data-tp>' + f0(live.p) + '</b>' + (ch ? '<em class="' + (up ? 'up' : 'dn') + '" data-tchg>' + ch + '</em>' : '') + '</div>' +
            '<div class="an-tile"><span>' + T('Khối lượng', 'Volume') + '</span><b>' + f0(num(t.vol)) + '</b></div>' +
            '<div class="an-tile"><span title="' + T('Cao nhất 52 tuần', '52-week high') + '">' + T('Cao nhất', 'High') + ' ⓘ</span><b>' + f0(num(t.hi)) + '</b></div>' +
            '<div class="an-tile"><span title="' + T('Thấp nhất 52 tuần', '52-week low') + '">' + T('Thấp nhất', 'Low') + ' ⓘ</span><b>' + f0(num(t.lo)) + '</b></div>';
          if (live.ts) {
            var d = new Date(live.ts * 1000 + 7 * 36e5), st = priceStale(live.ts, Date.now());
            badge.hidden = false; badge.classList.toggle('an-stale', st);
            badge.textContent = T('Giá cập nhật lúc ', 'Price updated at ') + ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '/' + d.getUTCFullYear() + ' ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2) + (st ? T(' — dữ liệu cũ hơn 7 ngày', ' — data older than 7 days') : '');
          }
        }
        var ticker = {};
        paintTiles();
        host.querySelector('[data-tchart]').addEventListener('click', function (e) { e.preventDefault(); ctx.openChart(sym); });
        var more = host.querySelector('[data-more]'); if (more) more.addEventListener('click', function () { var pr = host.querySelector('[data-prof]'), open = pr.classList.toggle('an-open'); more.textContent = open ? T('Thu gọn', 'Less') : T('Xem thêm', 'More'); });
        host.querySelector('[data-star]').addEventListener('click', function () { starClick(this, sym); this.classList.toggle('on', wlHas(sym)); });
        var body = host.querySelector('[data-tbody]');
        if (tj._err != null) {
          body.innerHTML = '<div class="an-card an-tnote" data-tnodata>' + T('Báo cáo tài chính 15 năm, định giá và biểu đồ kỹ thuật cho mã này cần nguồn dữ liệu được cấp phép; chưa có, nên không hiển thị số liệu nào.', 'The 15-year statements, valuation and technical chart for this symbol need a licensed data feed; none is connected, so no figures are shown.') + '</div>';
        } else {
          // HUB-46 15-year grid (18 charts, 2 columns, 1 column ≤ 640 px)
          var years = t.years || [], k = 0, grid = VN_CHARTS.map(function (c) {
            var vals = (t.series || {})[c[0]]; if (!vals) return '';
            var fmt = c[2] === 'pct' ? function (v) { return f1(v) + '%'; } : c[2] === 'x' ? f1 : f0;
            return seriesCard(++k, c[1], years, vals, c[2], c[4], !!t.partial, c[3], fmt);
          }).join('');
          body.innerHTML = (grid ? '<section class="an-sec" data-tgrid><h2 class="an-h2b">' + T('Phân tích cơ bản ' + years.length + ' năm', years.length + '-year fundamentals') + '</h2><p class="an-mute">' + T('Ngành: ', 'Industry: ') + esc(t.ind || '—') + (t.partial ? ' · ' + T('* năm hiện tại chưa đủ (cột mờ)', '* current partial year (faded)') : '') + '</p><div class="an-scg an-scg2">' + grid + '</div></section>' : '') +
            '<section class="an-sec" data-tval></section><section class="an-sec" data-ttech hidden></section><section class="an-sec" data-tratios></section><section class="an-sec" data-tnews hidden></section>';
          // HUB-47 valuation with VN parameters, re-computed on every live price
          var valHost = body.querySelector('[data-tval]');
          function paintVal() {
            if (!t.iv || !live.p) { valHost.innerHTML = valuationCard({ s: sym, n: t.n, p: live.p, iv: t.iv, noValReason: t.noValReason }, true); return; }
            var d = t.dcfIn || {}, v = verdict(live.p, t.iv, L), rim = d.method === 'RIM';
            var bandTxt = { expensive: T('Trên giá trị nội tại', 'Above intrinsic value'), fair: T('Trong vùng định giá', 'Within the valuation range'), cheap: T('Dưới biên an toàn', 'Below the margin of safety') }[v.band];
            var pc = function (x) { return x != null ? nf1.format(x * 100) + '%' : '—'; };
            var sh = d.shares || (d.base ? impliedShares({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: t.iv }, d.netcash) : null);
            var NAMES = { good: T('Tốt — tăng trưởng giữ nguyên', 'Good — growth held'), medium: T('Trung bình — tăng trưởng giảm 30%', 'Medium — growth −30 %'), bad: T('Xấu — tăng trưởng giảm 50%, chiết khấu cao hơn', 'Bad — growth −50 %, higher discount') };
            valHost.innerHTML = '<div class="an-card an-val"><h3>' + (rim ? T('Định giá (RIM — thu nhập thặng dư)', 'Valuation (RIM — residual income)') : T('Định giá (DCF 3 giai đoạn)', 'Valuation (3-stage DCF)')) + '</h3>' +
              (rim ? '<p class="an-mute" data-tmethod>' + T('Ngân hàng, chứng khoán, bảo hiểm: dòng tiền tự do không phản ánh hoạt động (tiền gửi, cho vay chạy qua dòng tiền kinh doanh), nên định giá theo giá trị sổ sách cộng phần lợi nhuận vượt chi phí vốn chủ.', 'Banks, brokers and insurers: free cash flow does not describe the business (deposits and loans run through operating cash flow), so the value is book value plus the profit earned above the cost of equity.') + '</p>' : '') +
              '<div class="an-tiles"><div><span>' + T('Giá hợp lý', 'Fair value') + '</span><b>' + f0(t.iv) + '</b></div><div><span>' + T('Giá mua an toàn (−30%)', 'Safe price (−30%)') + '</span><b>' + f0(v.ivSafe) + '</b></div><div><span>' + T('Giá thị trường', 'Market price') + '</span><b>' + f0(live.p) + '</b><em class="' + (v.margin > 0 ? 'up' : 'dn') + '">' + esc(v.badge) + '</em></div></div>' +
              '<div class="an-verdict an-v-' + v.band + '" data-tverdict>' + T('Giá thị trường ', 'Market price ') + f0(live.p) + (live.p > t.iv ? ' > ' : ' ≤ ') + T('giá trị nội tại ', 'intrinsic value ') + f0(t.iv) + ' → <b>' + bandTxt + '</b><small>' + T('Quan sát dữ liệu, không phải khuyến nghị giao dịch.', 'A data observation, not a trading recommendation.') + '</small></div>' +
              (!rim && d.base && sh ? '<h4>' + T('Kịch bản — độ nhạy theo tăng trưởng', 'Scenarios — growth sensitivity') + '</h4><div class="an-scen" data-tscen>' + vnScenarios(d).map(function (sc) {
                var siv = scenarioIvR({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: t.iv }, d.netcash, sc[1], sc[2], sh), dv = (siv - live.p) / live.p * 100;
                return '<div class="an-card"><span>' + NAMES[sc[0]] + ' · g ' + nf1.format(sc[1] * 100) + '%</span><b>' + f0(siv) + '</b><em class="' + (dv >= 0 ? 'up' : 'dn') + '">' + sgn1(dv) + '% ' + T('so với giá', 'vs price') + '</em></div>';
              }).join('') + '</div>' : '') +
              (rim ? '<ul class="an-params" data-trim><li>' + T('Giá trị sổ sách mỗi cổ phiếu (BVPS, báo cáo gần nhất)', 'Book value per share (BVPS, latest report)') + ': ' + f0(d.b0) + '</li><li>' + T('ROE giai đoạn đầu (bình quân 3 năm)', 'Initial ROE (3-year average)') + ': ' + pc(d.roe1) + '</li><li>' + T('ROE dài hạn', 'Long-run ROE') + ': ' + pc(d.roeL) + '</li><li>' + T('Lãi suất kỳ vọng (chi phí vốn chủ)', 'Cost of equity') + ': ' + pc(d.ke) + '</li><li>' + T('Tăng trưởng dài hạn', 'Long-run growth') + ': ' + pc(d.g) + '</li><li>' + T('Tỷ lệ trả cổ tức tiền mặt (bình quân 5 năm)', 'Cash payout ratio (5-year average)') + ': ' + pc(d.payout) + '</li><li>' + T('Biên an toàn', 'Margin of safety') + ': 30%</li></ul></div>' :
              '<ul class="an-params"><li>' + T('Cơ sở', 'Base') + ': ' + (d.base ? f0(d.base) + T(' tỷ', ' bn') + ' (' + esc(d.method || T('FCF bình quân 5 năm', '5-year average FCF')) + ')' : '—') + '</li><li>g1: ' + (d.g1 != null ? nf1.format(d.g1 * 100) + '%' : '—') + '</li><li>gT: ' + (d.gT != null ? nf1.format(d.gT * 100) + '%' : '—') + '</li><li>' + T('Lãi suất chiết khấu (theo ngành)', 'Discount rate (by industry)') + ': ' + (d.r != null ? nf1.format(d.r * 100) + '%' : '—') + '</li><li>' + T('Số cổ phiếu (từ vốn điều lệ)', 'Shares (from charter capital)') + ': ' + (sh ? f0(sh * 1000) + T(' triệu', ' million') : '—') + '</li><li>' + T('Tiền mặt ròng (chỉ cộng khi dương)', 'Net cash (added only when positive)') + ': ' + (d.netcash != null ? f0(d.netcash) : '—') + '</li><li>' + T('Biên an toàn', 'Margin of safety') + ': 30%</li></ul></div>');
          }
          paintVal();
          // HUB-50 ratios for the last 4 fiscal years (scrolls horizontally on mobile)
          var rt = t.ratios, rh = body.querySelector('[data-tratios]');
          if (rt && rt.years && rt.rows && rt.rows.length) {
            var RN = {}; VN_CHARTS.forEach(function (c) { RN[c[0]] = c[1]; }); RN.pe = 'P/E'; RN.pb = 'P/B'; RN.ps = 'P/S'; RN.ev = 'EV/EBITDA'; RN.nm = T('Biên LN ròng', 'Net margin'); RN.roa = T('ROA (tài sản bình quân)', 'ROA (average assets)');
            RN.roe = T('ROE (vốn chủ bình quân)', 'ROE (average equity)'); RN.eps = T('EPS 4 quý (VND)', 'EPS, 4 quarters (VND)'); RN.bvps = T('Giá trị sổ sách / CP (VND)', 'Book value per share (VND)'); RN.dy = T('Tỷ suất cổ tức (%)', 'Dividend yield (%)'); RN.de = T('Nợ phải trả / Vốn chủ', 'Liabilities / equity');
            var yrs = rt.years.slice(-4);
            rh.innerHTML = '<h2 class="an-h2b">' + T('Chỉ số tài chính (4 năm gần nhất)', 'Key ratios (last 4 fiscal years)') + '</h2><p class="an-mute">' + T('P/E, P/B theo giá đóng cửa cuối năm; ROE, ROA theo vốn và tài sản bình quân đầu–cuối năm.', 'P/E and P/B at the year-end close; ROE and ROA on average opening/closing equity and assets.') + '</p><div class="an-twrap"><table class="an-t an-rt" data-rt><thead><tr><th>' + T('Chỉ số', 'Ratio') + '</th>' + yrs.map(function (y) { return '<th class="r">' + esc(y) + '</th>'; }).join('') + '</tr></thead><tbody>' +
              rt.rows.map(function (r) { var fm = r[0] === 'eps' || r[0] === 'bvps' ? f0 : f2; return '<tr><td>' + esc(RN[r[0]] || r[0]) + '</td>' + r.slice(1).slice(-4).map(function (v) { return '<td class="r">' + fm(num(v)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
          } else rh.remove();
          // HUB-48 5-year technical chart: hidden on 404, error or < 30 bars
          getJson(DATA + 'vn-ohlc/' + encodeURIComponent(sym) + '.json').then(function (j) {
            var bars = (j && j.bars) || []; if (bars.length < 30) return;
            var th = body.querySelector('[data-ttech]'); th.hidden = false;
            th.innerHTML = '<h2 class="an-h2b">' + T('Biểu đồ kỹ thuật 5 năm', '5-year technical chart') + '</h2>' + techChart(bars) + '<p><a href="#" data-tfull>' + T('Xem chart đầy đủ →', 'Open the full chart →') + '</a></p>';
            th.querySelector('[data-tfull]').addEventListener('click', function (e) { e.preventDefault(); ctx.openChart(sym); });
          }).catch(function () { /* section stays hidden */ });
          // HUB-49 ticker news: hidden until data arrives; stays hidden on 404, error or zero items
          getJson(DATA + 'vn-news/' + encodeURIComponent(sym) + '.json').then(function (j) {
            var items = (j && (j.items || j)) || []; if (!items.length) return;
            var nh = body.querySelector('[data-tnews]'); nh.hidden = false;
            nh.innerHTML = '<h2 class="an-h2b">' + T('Tin liên quan', 'Related news') + '</h2><ul class="an-tnl">' + items.map(function (it) {
              return '<li><a href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(it.title) + '</a><span class="an-mute">' + esc(it.source || '') + ' · <span data-age>' + newsAge(it.ts, Date.now(), L) + '</span></span>' + (it.preview ? '<p>' + esc(cut(it.preview, 200)) + '</p>' : '') + '</li>';
            }).join('') + '</ul>';
          }).catch(function () { /* hidden */ });
          ticker.paintVal = paintVal;
        }
        // HUB-45 live overlay: snapshot every 90 s, fast tick every 15 s in VN hours (change from the reference price)
        var lastUpd = null;
        function snapPoll() {
          getJson(DATA + 'vn-prices.json', { fresh: true }).then(function (j) {
            if (!j || j.updated_at === lastUpd || !j.prices || j.prices[sym] == null) return; lastUpd = j.updated_at;
            live.p = +j.prices[sym]; var ts = Date.parse(j.updated_at); if (isFinite(ts)) live.ts = ts / 1000; paintTiles(); if (ticker.paintVal) ticker.paintVal();
          }).catch(function () { /* none yet */ });
        }
        function fastPoll() {
          if (!vnHours(Date.now())) return;
          getJson(DATA + 'vn-tick.json', { fresh: true }).then(function (j) {
            var v = j && j.prices && j.prices[sym]; if (v == null) return; live.p = v * 1000; if (j.t) live.ts = j.t; paintTiles(); if (ticker.paintVal) ticker.paintVal();
          }).catch(function () { /* none yet */ });
        }
        snapPoll(); fastPoll();
        var a = ctx.every(snapPoll, 90000), b = ctx.every(fastPoll, 15000);
        onCleanup(function () { if (typeof a === 'function') a(); else clearInterval(a); if (typeof b === 'function') b(); else clearInterval(b); });
      });
    }
    // HUB-48 close area + SMA 200 (≥ 250 bars) + volume bars in a second row
    function techChart(bars) {
      var W = 760, H1 = 220, H2 = 70, pl = 52, pr = 10, pt = 10, n = bars.length;
      var cl = bars.map(function (b) { return +b[4]; }), vo = bars.map(function (b) { return +b[5] || 0; }), ma = n >= 250 ? sma(cl, 200) : null;
      var lo = Math.min.apply(null, cl), hi = Math.max.apply(null, cl); if (hi === lo) hi = lo + 1;
      var vmax = Math.max.apply(null, vo.concat([1])), x = function (i) { return pl + (W - pl - pr) * i / Math.max(1, n - 1); }, y = function (v) { return pt + (H1 - pt - 14) * (hi - v) / (hi - lo); };
      var line = cl.map(function (v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
      var s = '<svg class="an-tech" viewBox="0 0 ' + W + ' ' + (H1 + H2) + '" role="img" aria-label="' + T('Giá đóng cửa 5 năm', '5-year close') + '">';
      [lo, (lo + hi) / 2, hi].forEach(function (g) { s += '<line class="an-gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g).toFixed(1) + '" y2="' + y(g).toFixed(1) + '"/><text class="an-yl" x="' + (pl - 4) + '" y="' + (y(g) + 3).toFixed(1) + '" text-anchor="end">' + f0(g) + '</text>'; });
      s += '<polygon class="an-tarea" points="' + x(0).toFixed(1) + ',' + (H1 - 14) + ' ' + line + ' ' + x(n - 1).toFixed(1) + ',' + (H1 - 14) + '"/><polyline class="an-tline" points="' + line + '"/>';
      if (ma) s += '<polyline class="an-tma" data-sma points="' + ma.map(function (v, i) { return v == null ? null : x(i).toFixed(1) + ',' + y(v).toFixed(1); }).filter(Boolean).join(' ') + '"/>';
      var bw = Math.max(1, (W - pl - pr) / n * 0.8);
      s += vo.map(function (v, i) { var h = v / vmax * (H2 - 8); return '<rect class="an-tvol" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + (H1 + H2 - h).toFixed(1) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(1) + '"/>'; }).join('');
      var y0 = new Date(bars[0][0] * 1000).getUTCFullYear(), y1 = new Date(bars[n - 1][0] * 1000).getUTCFullYear();
      for (var yy = y0 + 1; yy <= y1; yy++) { var ts = Date.UTC(yy, 0, 1) / 1000, ix = bars.findIndex(function (b) { return b[0] >= ts; }); if (ix > 0) s += '<text class="an-yl" x="' + x(ix).toFixed(1) + '" y="' + (H1 - 2) + '" text-anchor="middle">' + yy + '</text>'; }
      return s + '</svg><p class="an-lg2"><span class="an-k an-k-c"></span>' + T('Giá đóng cửa', 'Close') + (ma ? ' <span class="an-k an-k-m"></span>SMA 200' : '') + ' <span class="an-k an-k-v"></span>' + T('Khối lượng', 'Volume') + '</p>';
    }

    // =================== Crypto project page (our own view; public keyless sources, fetched by the browser) ===================
    // Row from our crypto.json; CoinGecko coins/markets (price, supply, FDV, 24 h); daily closes from Binance (else CoinGecko);
    // DefiLlama summary/fees (daily fees + revenue → monthly bars and the 1-year fees total) and TVL history (protocol/<slug>,
    // or v2/historicalChainTvl/<Chain> for chains). Every block hides itself on error. No fair value: token valuation
    // models rest on hand-picked constants, and we never invent numbers.
    var GK = 'https://api.coingecko.com/api/v3/', LL = 'https://api.llama.fi/';
    function usdC(v) { return v == null || !isFinite(v) ? '—' : (v < 0 ? '−$' : '$') + fmtUsdC(Math.abs(v)); }
    function lineChart(pts, opt) {
      opt = opt || {};
      var W = 760, H = opt.h || 220, pl = 58, pr = 10, pt = 10, pb = 18, n = pts.length;
      var vals = pts.map(function (p) { return p[1]; }), ma = opt.sma && n >= opt.sma + 20 ? sma(vals, opt.sma) : null;
      var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if (opt.zero) lo = Math.min(0, lo); if (hi === lo) hi = lo + 1;
      var t0 = pts[0][0], t1 = pts[n - 1][0] || t0 + 1;
      var x = function (tm) { return pl + (W - pl - pr) * (tm - t0) / Math.max(1, t1 - t0); }, y = function (v) { return pt + (H - pt - pb) * (hi - v) / (hi - lo); };
      var line = pts.map(function (p) { return x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1); }).join(' '), fy = opt.fmt || usdC;
      var s = '<svg class="an-tech" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.label || '') + '">';
      [lo, (lo + hi) / 2, hi].forEach(function (g) { s += '<line class="an-gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g).toFixed(1) + '" y2="' + y(g).toFixed(1) + '"/><text class="an-yl" x="' + (pl - 4) + '" y="' + (y(g) + 3).toFixed(1) + '" text-anchor="end">' + fy(g) + '</text>'; });
      s += '<polygon class="an-tarea" points="' + x(t0).toFixed(1) + ',' + (H - pb) + ' ' + line + ' ' + x(t1).toFixed(1) + ',' + (H - pb) + '"/><polyline class="an-tline" points="' + line + '"/>';
      if (ma) s += '<polyline class="an-tma" data-sma points="' + ma.map(function (v, i) { return v == null ? null : x(pts[i][0]).toFixed(1) + ',' + y(v).toFixed(1); }).filter(Boolean).join(' ') + '"/>';
      var d0 = new Date(t0), months = Math.max(1, Math.round((t1 - t0) / (30.4 * 864e5))), step = Math.max(1, Math.ceil(months / 8));
      for (var k = 1; k <= months; k += step) {
        var dt = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + k, 1); if (dt > t1) break;
        var dd = new Date(dt);
        s += '<text class="an-yl" x="' + x(dt).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + ('0' + (dd.getUTCMonth() + 1)).slice(-2) + '/' + String(dd.getUTCFullYear()).slice(-2) + '</text>';
      }
      return s + '</svg>';
    }
    function monthBars(fees, rev) {
      var W = 760, H = 200, pl = 58, pr = 10, pt = 10, pb = 22, all = {};
      fees.forEach(function (x) { (all[x.m] = all[x.m] || {}).f = x.v; }); rev.forEach(function (x) { (all[x.m] = all[x.m] || {}).r = x.v; });
      var ms = Object.keys(all).sort().slice(-24); if (!ms.length) return '';
      var hi = Math.max.apply(null, ms.map(function (m) { return Math.max(all[m].f || 0, all[m].r || 0); }).concat([1]));
      var bw = (W - pl - pr) / ms.length, y = function (v) { return pt + (H - pt - pb) * (hi - v) / hi; };
      var s = '<svg class="an-tech" data-cbars viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + T('Phí và doanh thu theo tháng', 'Monthly fees and revenue') + '">';
      [0, hi / 2, hi].forEach(function (g) { s += '<line class="an-gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g).toFixed(1) + '" y2="' + y(g).toFixed(1) + '"/><text class="an-yl" x="' + (pl - 4) + '" y="' + (y(g) + 3).toFixed(1) + '" text-anchor="end">' + usdC(g) + '</text>'; });
      ms.forEach(function (m, i) {
        var a = all[m], x0 = pl + i * bw, last = i === ms.length - 1;
        if (a.f != null && a.f > 0) s += '<rect class="an-cbf' + (last ? ' part' : '') + '" x="' + (x0 + bw * 0.1).toFixed(1) + '" y="' + y(a.f).toFixed(1) + '" width="' + (bw * 0.38).toFixed(1) + '" height="' + (H - pb - y(a.f)).toFixed(1) + '"><title>' + m + ' · ' + T('phí', 'fees') + ' ' + usdC(a.f) + '</title></rect>';
        if (a.r != null && a.r > 0) s += '<rect class="an-cbr' + (last ? ' part' : '') + '" x="' + (x0 + bw * 0.5).toFixed(1) + '" y="' + y(a.r).toFixed(1) + '" width="' + (bw * 0.38).toFixed(1) + '" height="' + (H - pb - y(a.r)).toFixed(1) + '"><title>' + m + ' · ' + T('doanh thu', 'revenue') + ' ' + usdC(a.r) + '</title></rect>';
        if (i % Math.ceil(ms.length / 8) === 0 || last) s += '<text class="an-yl" x="' + (x0 + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + m.slice(5) + '/' + m.slice(2, 4) + '</text>';
      });
      return s + '</svg>';
    }
    function viewCoin(slug) {
      main.innerHTML = '<section class="an-detail an-coin" data-coin-page="' + esc(slug) + '"><p><a href="#" class="an-back" data-cback>' + T('← Danh sách crypto', '← Crypto list') + '</a></p><div data-ch><p class="an-mute"><span class="an-skel"></span>' + T('Đang tải…', 'Loading…') + '</p></div></section>';
      main.querySelector('[data-cback]').addEventListener('click', function (e) { e.preventDefault(); show('crypto'); });
      var host = main.querySelector('[data-ch]'), alive = true; onCleanup(function () { alive = false; });
      loadCrypto().then(function (rows) {
        if (!alive) return;
        var r = rows.find(function (x) { return x.slug === slug; });
        if (!r) {
          host.innerHTML = emptyCard(T('Không tìm thấy dự án ', 'Project not found: ') + esc(slug), T('Dự án này không có trong danh sách crypto hiện tại (cần doanh thu và vốn hóa trên 10 triệu USD).', 'This project is not in the current crypto list (it needs revenue and a market cap above US$10 M).'), '<div class="an-row"><button class="an-btn an-btn-gold" data-cl>' + T('Về danh sách', 'Back to the list') + '</button></div>');
          host.querySelector('[data-cl]').addEventListener('click', function () { show('crypto'); });
          return;
        }
        var chain = r.cat === 'Chain', usdM = function (v) { return v == null ? '—' : usdC(v * 1e6); };
        host.innerHTML = '<header class="an-th"><h1><span class="an-tsym">' + esc(r.s) + '</span> <span class="an-tname">— ' + esc(r.n) + '</span></h1>' +
          '<p class="an-tmeta">' + T('Loại: ', 'Category: ') + esc(r.cat || '—') + ' · ' + T('Mã: ', 'Id: ') + esc(r.slug) + ' · <a href="#" data-cchart>' + T('Xem trên chart →', 'Open on the chart →') + '</a></p></header>' +
          '<div class="an-ttiles" data-ctiles><div class="an-tile"><span>' + T('Giá', 'Price') + '</span><b data-cp>' + (r.p == null ? '—' : '$' + fmtUSD(r.p)) + '</b><em data-c24 hidden></em></div>' +
            '<div class="an-tile"><span title="' + T('Giá × cung lưu hành', 'Price × circulating supply') + '">' + T('Vốn hóa', 'Market cap') + ' ⓘ</span><b data-cmc>' + usdM(r.mc) + '</b></div>' +
            '<div class="an-tile"><span title="' + T('Số token đang lưu hành', 'Tokens in circulation') + '">' + T('Cung lưu hành', 'Circulating supply') + ' ⓘ</span><b data-csup>—</b></div>' +
            '<div class="an-tile"><span title="' + T('Giá × tổng cung (khi mọi token đã phát hành)', 'Price × total supply (once every token is issued)') + '">' + T('Vốn hóa pha loãng (FDV)', 'Fully diluted value (FDV)') + ' ⓘ</span><b data-cfdv>—</b></div></div>' +
          '<section class="an-sec"><h2 class="an-h2b">' + T('Hoạt động kinh doanh', 'Business') + '</h2><div class="an-ttiles">' +
            '<div class="an-tile"><span title="' + T('Tổng phí người dùng trả trong 365 ngày', 'Fees users paid over 365 days') + '">' + T('Phí 1 năm', 'Fees, 1 year') + ' ⓘ</span><b data-cfees>—</b></div>' +
            '<div class="an-tile"><span title="' + T('Phần phí giữ lại cho giao thức trong 365 ngày', 'Share of fees kept by the protocol over 365 days') + '">' + T('Doanh thu 1 năm', 'Revenue, 1 year') + ' ⓘ</span><b>' + usdM(r.rev) + '</b></div>' +
            '<div class="an-tile"><span title="' + T('Vốn hóa ÷ doanh thu 1 năm', 'Market cap ÷ 1-year revenue') + '">P/E ⓘ</span><b>' + f1(r.pe) + '</b></div>' +
            '<div class="an-tile"><span title="' + T('Doanh thu chia cho người nắm giữ token trong 1 năm ÷ vốn hóa', 'Revenue paid to token holders over 1 year ÷ market cap') + '">' + T('Lợi suất thực', 'Real yield') + ' ⓘ</span><b>' + (r.ry == null ? '—' : f1(r.ry) + '%') + '</b><em class="an-mute">' + T('/năm', '/year') + '</em></div></div></section>' +
          '<section class="an-sec" data-cprice hidden></section><section class="an-sec" data-cfeesec hidden></section><section class="an-sec" data-ctvl hidden></section>' +
          '<section class="an-sec"><div class="an-card an-tnote" data-cnoval><b>' + T('Định giá', 'Valuation') + '</b><p class="an-mute">' + T('Chúng tôi không đưa ra "giá trị nội tại" cho token: các mô hình định giá token (theo cung tiền, theo TVL, theo hạng dự án) dựa trên hằng số tự chọn, nên trang chỉ hiển thị số liệu đo được: P/E theo doanh thu, lợi suất thực và TVL.', 'We do not publish an "intrinsic value" for tokens: token valuation models (money supply, TVL, project tiers) rest on hand-picked constants, so the page shows measured figures only: revenue P/E, real yield and TVL.') + '</p></div></section>';
        host.querySelector('[data-cchart]').addEventListener('click', function (e) { e.preventDefault(); ctx.openChart(r.s + 'USDT'); });
        // CoinGecko snapshot + 1-year chart
        if (r.gecko) {
          getJson(GK + 'coins/markets?vs_currency=usd&ids=' + encodeURIComponent(r.gecko)).then(function (j) {
            var m = j && j[0]; if (!alive || !m) return;
            if (m.current_price != null) host.querySelector('[data-cp]').textContent = '$' + fmtUSD(m.current_price);
            var c = num(m.price_change_percentage_24h), e24 = host.querySelector('[data-c24]');
            if (c != null) { e24.hidden = false; e24.className = c >= 0 ? 'up' : 'dn'; e24.textContent = sgn1(c) + '% 24h'; }
            if (m.market_cap) host.querySelector('[data-cmc]').textContent = usdC(m.market_cap);
            if (m.circulating_supply) host.querySelector('[data-csup]').textContent = fmtUsdC(m.circulating_supply);
            if (m.fully_diluted_valuation) host.querySelector('[data-cfdv]').textContent = usdC(m.fully_diluted_valuation);
          }).catch(function () { /* the tiles keep the screener values */ });
        }
        {
          // daily closes: Binance spot <SYM>USDT (keyless, generous limits), else CoinGecko market_chart (needs the id)
          getJson('https://api.binance.com/api/v3/klines?symbol=' + encodeURIComponent(r.s + 'USDT') + '&interval=1d&limit=365').then(function (k) {
            var pts = (Array.isArray(k) ? k : []).map(function (x) { return [+x[0], +x[4]]; }).filter(function (p) { return p[1] > 0; });
            if (pts.length < 30) throw new Error('short');
            return { prices: pts };
          }).catch(function () { return r.gecko ? getJson(GK + 'coins/' + encodeURIComponent(r.gecko) + '/market_chart?vs_currency=usd&days=365&interval=daily') : null; }).then(function (j) {
            var pts = ((j && j.prices) || []).filter(function (p) { return p && p[1] > 0; }); if (!alive || pts.length < 30) return;
            var sec = host.querySelector('[data-cprice]'); sec.hidden = false;
            sec.innerHTML = '<h2 class="an-h2b">' + T('Biểu đồ giá (1 năm)', 'Price chart (1 year)') + '</h2>' + lineChart(pts, { sma: 200, label: T('Giá 1 năm', '1-year price') }) +
              '<p class="an-lg2"><span class="an-k an-k-c"></span>' + T('Giá (USD)', 'Price (USD)') + (pts.length >= 220 ? ' <span class="an-k an-k-m"></span>' + T('SMA 200 (xu hướng dài hạn)', 'SMA 200 (long-term trend)') : '') + '</p>';
          }).catch(function () { /* hidden */ });
        }
        // DefiLlama fees + revenue (daily) → monthly bars and the 1-year fees total
        if (r.slug) {
          var fq = function (dt) { return getJson(LL + 'summary/fees/' + encodeURIComponent(r.slug) + '?dataType=' + dt + '&excludeTotalDataChartBreakdown=true').then(function (j) { return (j && j.totalDataChart) || []; }, function () { return []; }); };
          Promise.all([fq('dailyFees'), fq('dailyRevenue')]).then(function (p) {
            if (!alive || (!p[0].length && !p[1].length)) return;
            var f1y = sum365(p[0]); if (f1y != null) host.querySelector('[data-cfees]').textContent = usdC(f1y);
            var svg = monthBars(monthSums(p[0]), monthSums(p[1])); if (!svg) return;
            var sec = host.querySelector('[data-cfeesec]'); sec.hidden = false;
            sec.innerHTML = '<h2 class="an-h2b">' + T('Lịch sử phí và doanh thu', 'Fees and revenue history') + '</h2>' + svg +
              '<p class="an-lg2"><span class="an-k an-k-f"></span>' + T('Phí người dùng trả', 'Fees paid by users') + ' <span class="an-k an-k-r"></span>' + T('Doanh thu giữ lại cho giao thức', 'Revenue kept by the protocol') + '</p><p class="an-hint">' + T('Mỗi cột là tổng một tháng (USD). Tháng hiện tại chưa đủ ngày nên cột thấp hơn.', 'Each bar is one month (USD). The current month is incomplete, so its bars are lower.') + '</p>';
          });
          var tvlUrl = chain ? LL + 'v2/historicalChainTvl/' + encodeURIComponent(r.n) : LL + 'protocol/' + encodeURIComponent(r.slug);
          getJson(tvlUrl).then(function (j) {
            var arr = Array.isArray(j) ? j : (j && j.tvl) || [], cut = Date.now() - 2 * 365 * 864e5;
            var pts = arr.map(function (x) { return [+x.date * 1000, +(x.tvl != null ? x.tvl : x.totalLiquidityUSD)]; }).filter(function (p) { return p[0] >= cut && p[1] > 0; });
            if (!alive || pts.length < 30) return;
            var sec = host.querySelector('[data-ctvl]'); sec.hidden = false;
            var c30 = chgOver(pts, 30), c1y = chgOver(pts, 365), sg = function (v) { return v == null ? '—' : '<b class="' + (v >= 0 ? 'up' : 'dn') + '">' + sgn1(v) + '%</b>'; };
            sec.innerHTML = '<h2 class="an-h2b">' + T('Lịch sử TVL', 'TVL history') + '</h2>' + lineChart(pts, { zero: true, label: 'TVL' }) +
              '<p class="an-scf">' + T('30 ngày: ', '30 days: ') + sg(c30) + ' · ' + T('1 năm: ', '1 year: ') + sg(c1y) + ' · ' + T('Hiện tại: ', 'Now: ') + '<b>' + usdC(pts[pts.length - 1][1]) + '</b></p>';
          }).catch(function () { /* hidden */ });
        }
      }).catch(function (e) { if (alive) host.innerHTML = '<p class="an-none">' + T('Không tải được dữ liệu, thử lại sau. ', 'Could not load the data, try again later. ') + esc(e && e.message) + '</p>'; });
    }

    // =================== Crypto fundamentals (HUB-29…31) ===================
    var cryptoData = null;
    function loadCrypto() {
      if (cryptoData) return Promise.resolve(cryptoData);
      return getJson(DATA + 'crypto.json').then(function (j) { cryptoData = (j.rows || j).map(function (r) { return Object.assign({}, r); }); return cryptoData; })
        .catch(function () { return buildCryptoFromPublic().then(function (rows) { cryptoData = rows; return rows; }); });
    }
    // DefiLlama (TVL, mcap, category, gecko id; revenue and holders revenue 1y) + CoinGecko price, all keyless (ACAO *)
    function buildCryptoFromPublic() {
      var LL = 'https://api.llama.fi/';
      return Promise.all([
        pubJson(LL + 'lite/protocols2?b=2'),
        pubJson(LL + 'overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyRevenue'),
        pubJson(LL + 'overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyHoldersRevenue').catch(function () { return { protocols: [] }; })
      ]).then(function (res) {
        var lite = res[0], groups = {};
        function g(key) { return groups[key] = groups[key] || { tvl: 0, cats: {}, revCats: {}, rev: null, hrev: null }; }
        (lite.parentProtocols || []).forEach(function (p) { var x = g(p.id); x.name = p.name; x.sym = p.symbol; x.gecko = p.gecko_id; x.mcap = p.mcap; x.slug = String(p.id).replace('parent#', ''); });
        (lite.protocols || []).forEach(function (p) {
          var key = p.parentProtocol || 'id:' + p.defillamaId, x = g(key);
          x.tvl += p.tvl || 0; if (p.category) x.cats[p.category] = (x.cats[p.category] || 0) + (p.tvl || 1);
          if (!p.parentProtocol) { x.name = p.name; x.sym = p.symbol; x.gecko = p.geckoId; x.mcap = p.mcap; x.slug = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
        });
        function addRev(list, f) { (list || []).forEach(function (p) { var key = p.parentProtocol || 'id:' + p.defillamaId; if (!groups[key]) return; var v = num(p.total1y); if (v == null) return; groups[key][f] = (groups[key][f] || 0) + v; if (f === 'rev' && p.category) groups[key].revCats[p.category] = (groups[key].revCats[p.category] || 0) + Math.max(v, 1); }); }
        addRev(res[1].protocols, 'rev'); addRev(res[2].protocols, 'hrev');
        var rows = Object.keys(groups).map(function (k) { return groups[k]; }).filter(function (x) { return x.gecko && x.mcap > 1e7 && x.sym && x.sym !== '-' && x.rev != null; });
        rows.sort(function (a, b) { return b.mcap - a.mcap; }); rows = rows.slice(0, 250);
        return rows.map(function (x) {
          var cw = Object.keys(x.revCats).length ? x.revCats : x.cats, cat = Object.keys(cw).sort(function (a, b) { return cw[b] - cw[a]; })[0] || '';
          var mc = x.mcap / 1e6, rev = x.rev != null ? x.rev / 1e6 : null;
          return { s: String(x.sym).toUpperCase(), n: x.name, slug: x.slug, gecko: x.gecko, cat: cat, p: null, mc: mc, rev: rev, tvl: x.tvl ? x.tvl / 1e6 : null,
            pe: rev > 0 ? mc / rev : null, ry: x.hrev != null && x.mcap ? x.hrev / x.mcap * 100 : null, moat: null };
        });
      }).then(function (rows) {
        var ids = rows.map(function (r) { return r.gecko; }), chunks = [];
        for (var i = 0; i < ids.length; i += 125) chunks.push(ids.slice(i, i + 125));
        return Promise.all(chunks.map(function (c) { return pubJson('https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&ids=' + encodeURIComponent(c.join(','))).catch(function () { return {}; }); }))
          .then(function (parts) { var px = Object.assign.apply(null, [{}].concat(parts)); rows.forEach(function (r) { if (px[r.gecko]) r.p = px[r.gecko].usd; }); return rows; });
      });
    }
    var CR_COLS = [['s', 'Symbol'], ['n', T('Tên', 'Name')], ['cat', T('Loại', 'Category')], ['p', T('Giá ($)', 'Price ($)'), 'usd'], ['mc', T('Vốn hóa (M$)', 'Mkt cap (M$)'), 0],
      ['rev', T('Doanh thu 1 năm (M$)', 'Revenue 1y (M$)'), 1], ['tvl', 'TVL (M$)', 0], ['pe', 'P/E', 1], ['ry', T('Lợi suất thực (%)', 'Real yield (%)'), 1], ['moat', 'Moat']];
    function viewCrypto() {
      main.innerHTML = '<section class="an-hero"><h1>' + T('Phân tích cơ bản crypto', 'Crypto fundamentals') + '</h1><p class="an-lead">' + T('Doanh thu, TVL và định giá của các dự án DeFi — dữ liệu công khai DefiLlama và CoinGecko. P/E = vốn hóa ÷ doanh thu 1 năm; lợi suất thực = doanh thu chia cho người nắm token ÷ vốn hóa.', 'Revenue, TVL and valuation of DeFi projects — public DefiLlama and CoinGecko data. P/E = market cap ÷ 1-year revenue; real yield = revenue paid to token holders ÷ market cap.') + '</p></section>' +
        '<div class="an-grid"><details class="an-side" data-side open><summary>' + T('Bộ lọc', 'Filters') + ' <i class="an-car">▾</i></summary><div class="an-side-in">' +
        '<button class="an-btn an-btn-block" data-reset>' + ICON.reset + T('Xóa bộ lọc', 'Clear filters') + '</button>' +
        '<div class="an-fs"><h4>' + T('Tìm dự án', 'Project') + '</h4><input type="search" data-f="q" placeholder="Aave, UNI…"></div>' +
        '<div class="an-fs"><h4>' + T('Loại', 'Category') + '</h4><select multiple size="7" data-cat></select></div>' +
        '<div class="an-fs"><h4>Moat</h4><p class="an-hint">' + T('Chưa phân tích (không dùng nội dung AI).', 'Not analysed (no AI-written content).') + '</p></div>' +
        [['pe', 'P/E'], ['ry', T('Lợi suất thực (%/năm)', 'Real yield (%/yr)')], ['mc', T('Vốn hóa (M$)', 'Market cap (M$)')]].map(function (r) { return '<div class="an-fs"><h4>' + r[1] + '</h4><div class="an-rg"><input type="number" step="any" data-n="' + r[0] + '-min" placeholder="' + T('từ', 'from') + '"><input type="number" step="any" data-n="' + r[0] + '-max" placeholder="' + T('đến', 'to') + '"></div></div>'; }).join('') +
        '<div class="an-fs"><h4>' + T('Doanh thu 1 năm (M$) ≥', 'Revenue 1y (M$) ≥') + '</h4><input type="number" step="any" data-n="rev-min"></div>' +
        '<div class="an-fs"><h4>TVL (M$) ≥</h4><input type="number" step="any" data-n="tvl-min"></div>' +
        '</div></details><section class="an-res"><div class="an-rbar"><b data-count>…</b><span class="an-mute" data-src>' + T('Nguồn: DefiLlama, CoinGecko', 'Source: DefiLlama, CoinGecko') + '</span></div>' +
        '<div class="an-twrap"><table class="an-t"><thead><tr>' + CR_COLS.map(function (c) { return '<th data-sort="' + c[0] + '"' + (c[2] != null ? ' class="r"' : '') + '>' + c[1] + '<i></i></th>'; }).join('') + '</tr></thead><tbody data-tb><tr><td colspan="10" class="an-none"><span class="an-skel"></span>' + T('Đang tải dữ liệu công khai…', 'Loading public data…') + '</td></tr></tbody></table></div></section></div>';
      var side = main.querySelector('[data-side]'); if (window.innerWidth <= 720) side.open = false;
      var tb = main.querySelector('[data-tb]'), catSel = main.querySelector('[data-cat]'), countEl = main.querySelector('[data-count]');
      var rows = [], sort = { key: 'mc', dir: 'desc' }, syncBar = proxyScroll(main.querySelector('.an-twrap'));
      var snap = snapshot('crypto', function () { return buildQuery().toString(); });
      function nv(k) { var i = main.querySelector('[data-n="' + k + '"]'); return i ? num(i.value) : null; }
      function buildQuery() {
        var sp = new URLSearchParams(), qv = main.querySelector('[data-f=q]').value.trim();
        if (qv) sp.set('q', qv);
        var cats = [].slice.call(catSel.selectedOptions).map(function (o) { return o.value; }); if (cats.length) sp.set('cat', cats.join('|'));
        main.querySelectorAll('[data-n]').forEach(function (i) { if (i.value !== '') sp.set(i.getAttribute('data-n').replace('-', '_'), i.value); });
        sp.set('sort', sort.key + '_' + sort.dir); return sp;
      }
      function apply() {
        var qv = main.querySelector('[data-f=q]').value.trim().toLowerCase(), cats = [].slice.call(catSel.selectedOptions).map(function (o) { return o.value; });
        var out = rows.filter(function (r) {
          if (qv && (r.s + ' ' + r.n + ' ' + (r.slug || '')).toLowerCase().indexOf(qv) < 0) return false;
          if (cats.length && cats.indexOf(r.cat) < 0) return false;
          if (!inRange(r.pe, [nv('pe-min'), nv('pe-max')]) || !inRange(r.ry, [nv('ry-min'), nv('ry-max')]) || !inRange(r.mc, [nv('mc-min'), nv('mc-max')])) return false;
          var rv = nv('rev-min'); if (rv != null && (r.rev == null || r.rev < rv)) return false;
          var tv = nv('tvl-min'); if (tv != null && (r.tvl == null || r.tvl < tv)) return false;
          return true;
        });
        out = sortRows(out, sort.key, sort.dir);
        countEl.textContent = nf0.format(out.length) + ' ' + T('dự án', 'projects');
        crOut = out;
        // ≤ 250 light rows: whole (measured: windowing a list this short costs more scroll smoothness than it saves)
        if (!crVb) crVb = vbody(tb, CR_COLS.length, function (i) { return crRow(crOut[i]); }, 38, 300);
        crVb.update(out.length);
        if (!out.length) tb.innerHTML = '<tr><td colspan="10" class="an-none">' + T('Không có dự án nào thỏa tiêu chí.', 'No project matches the criteria.') + '</td></tr>';
        main.querySelectorAll('th[data-sort]').forEach(function (th) { var on = th.getAttribute('data-sort') === sort.key; th.classList.toggle('on', on); th.querySelector('i').textContent = on ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''; });
        writeParams('c_', buildQuery()); syncBar();
      }
      var crOut = [], crVb = null;
      function crRow(r) {
          return '<tr><td class="an-sym"><a href="#" data-coin="' + esc(r.slug || '') + '" title="' + T('Mở trang dự án', 'Open the project page') + '">' + esc(r.s) + '</a></td><td class="an-name">' + esc(r.n) + '</td><td><a href="#" class="an-ind" data-cat-link="' + esc(r.cat) + '">' + esc(r.cat) + '</a></td>' +
            '<td class="r">' + (r.p == null ? '—' : r.p.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })) + '</td><td class="r">' + f0(r.mc) + '</td><td class="r">' + f1(r.rev) + '</td><td class="r">' + f0(r.tvl) + '</td><td class="r">' + f1(r.pe) + '</td><td class="r">' + f1(r.ry) + '</td><td>' + moatPill(r.moat) + '</td></tr>';
      }
      var applySoon = settle(apply, function () { return rows.length; });
      main.addEventListener('input', function (e) { if (e.target.closest('.an-side')) { if (textLike(e.target)) applySoon(); else apply(); } }, { signal: signal });
      main.addEventListener('change', function (e) { if (e.target.closest('.an-side') && !textLike(e.target)) apply(); }, { signal: signal });
      main.addEventListener('click', function (e) {
        var th = e.target.closest('th[data-sort]');
        if (th) { var k = th.getAttribute('data-sort'); sort = sort.key === k ? { key: k, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' }; apply(); return; }
        if (e.target.closest('[data-reset]')) { main.querySelectorAll('.an-side input').forEach(function (i) { i.value = ''; }); [].forEach.call(catSel.options, function (o) { o.selected = false; }); sort = { key: 'mc', dir: 'desc' }; apply(); return; }
        var cl = e.target.closest('[data-cat-link]');
        if (cl) { e.preventDefault(); var c = cl.getAttribute('data-cat-link'), sel = [].slice.call(catSel.selectedOptions).map(function (o) { return o.value; }), only = sel.length === 1 && sel[0] === c; [].forEach.call(catSel.options, function (o) { o.selected = !only && o.value === c; }); apply(); return; }
        var oc = e.target.closest('[data-open-chart]'); if (oc) { e.preventDefault(); ctx.openChart(oc.getAttribute('data-open-chart')); return; }
        var cn = e.target.closest('[data-coin]'); if (cn && cn.getAttribute('data-coin')) { e.preventDefault(); show('coin-' + cn.getAttribute('data-coin')); }
      }, { signal: signal });
      loadCrypto().then(function (data) {
        rows = data;
        var cats = {}; rows.forEach(function (r) { if (r.cat) cats[r.cat] = 1; });
        catSel.innerHTML = Object.keys(cats).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
        var s0 = snap.read(), sp = new URLSearchParams(lsParams(myParams('c_').toString(), s0, Date.now()));
        if (sp.get('q')) main.querySelector('[data-f=q]').value = sp.get('q');
        var cs = (sp.get('cat') || '').split('|'); [].forEach.call(catSel.options, function (o) { o.selected = cs.indexOf(o.value) >= 0; });
        main.querySelectorAll('[data-n]').forEach(function (i) { var v = sp.get(i.getAttribute('data-n').replace('-', '_')); if (v != null) i.value = v; });
        var so = (sp.get('sort') || '').match(/^(.+)_(asc|desc)$/); if (so) sort = { key: so[1], dir: so[2] };
        apply(); snap.restore(s0, buildQuery().toString());
      }).catch(function (err) { tb.innerHTML = '<tr><td colspan="10" class="an-none">' + T('Không tải được dữ liệu, thử lại sau. ', 'Could not load the data, try again later. ') + esc(err && err.message) + '</td></tr>'; });
    }

    // =================== US stocks (HUB-32…40) ===================
    var US_COLS = [['s', T('Mã', 'Symbol')], ['n', T('Công ty', 'Company')], ['sector', T('Ngành', 'Sector')], ['moat', 'Moat'], ['p', T('Giá ($)', 'Price ($)'), 2], ['iv', T('Giá trị nội tại', 'Intrinsic value'), 2],
      ['dcf', 'DCF ±%', 's'], ['mc', T('Vốn hóa', 'Mkt cap'), 'usd'], ['pe', 'P/E', 1], ['pb', 'P/B', 1], ['roe', 'ROE', 1], ['nm', T('Biên LN', 'Net margin'), 1], ['dy', T('Cổ tức', 'Div. yield'), 1], ['de', T('Nợ/VCSH', 'D/E'), 2], ['rg', T('Tăng DT', 'Rev. growth'), 's'], ['pg', T('Tăng LN', 'Profit growth'), 's']];
    var usData = null;
    function loadUs() {
      // HUB-39 full screener file; when it is missing, the reduced index (fewer filters) is used
      if (usData) return Promise.resolve(usData);
      var reduced = false;
      return getJsonRetry(DATA + 'us-stocks.json').catch(function (e) { if (e.status !== 404) throw e; reduced = true; return getJsonRetry(DATA + 'us-index.json').catch(function () { throw e; }); }).then(function (j) {
        usData = (j.rows || j).map(function (r) { var o = Object.assign({}, r); o.dcf = o.iv && o.p ? (o.iv - o.p) / o.p * 100 : null; return o; }); usData.updated = j.updated || null; usData.reduced = reduced; return usData;
      });
    }
    function viewUs() {
      main.innerHTML = '<section class="an-hero"><h1>' + T('Cổ phiếu Mỹ — phân tích cơ bản', 'US stocks — fundamentals') + '</h1><p class="an-lead" data-lead>…</p>' +
        '<label class="an-symbox">' + ICON.search + '<input data-usbox placeholder="' + T('Nhập mã Mỹ (AAPL, MSFT…) rồi Enter', 'Type a US symbol (AAPL, MSFT…) and press Enter') + '"></label></section><div data-us></div>';
      var box = main.querySelector('[data-us]');
      main.querySelector('[data-usbox]').addEventListener('keydown', function (e) { if (e.key === 'Enter' && this.value.trim()) usDetail(this.value.trim().toUpperCase()); });
      loadUs().then(function (rows) {
        main.querySelector('[data-lead]').textContent = rows.length + T(' mã', ' stocks') + (rows.updated ? T(' · cập nhật ', ' · updated ') + rows.updated : '');
        var sort = { key: 'mc', asc: false };
        box.innerHTML = '<div class="an-grid"><details class="an-side" open><summary>' + T('Bộ lọc', 'Filters') + ' <i class="an-car">▾</i></summary><div class="an-side-in"><button class="an-btn an-btn-block" data-reset>' + ICON.reset + T('Xóa lọc', 'Clear') + '</button>' +
          '<div class="an-fs"><h4>' + T('Tìm', 'Search') + '</h4><input type="search" data-f="q"></div>' +
          '<div class="an-fs"><h4>' + T('Ngành', 'Sector') + '</h4><select multiple size="5" data-sector>' + rows.map(function (r) { return r.sector; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort().map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join('') + '</select><p class="an-hint">' + T('Ctrl/Cmd-click để chọn nhiều', 'Ctrl/Cmd-click to pick several') + '</p></div>' +
          (rows.reduced ? '' : '<div class="an-fs"><h4>Moat</h4>' + ['wide', 'narrow', 'none', 'eroding', 'null'].map(function (m) { return '<label class="an-chk"><input type="checkbox" data-umoat="' + m + '"> ' + (m === 'null' ? T('Chưa phân tích', 'Not analysed') : MOAT[m][L === 'en' ? 1 : 0]) + '</label>'; }).join('') + '</div>') +
          [['dcf', 'DCF ±%'], ['pe', 'P/E'], ['pb', 'P/B'], ['ps', 'P/S'], ['roe', 'ROE (%)'], ['dy', T('Cổ tức (%)', 'Div. yield (%)')], ['mcb', T('Vốn hóa (tỷ $)', 'Mkt cap ($bn)')]].map(function (r) { return '<div class="an-fs"><h4>' + r[1] + '</h4><div class="an-rg"><input type="number" step="any" data-n="' + r[0] + '-min" placeholder="' + T('từ', 'from') + '"><input type="number" step="any" data-n="' + r[0] + '-max" placeholder="' + T('đến', 'to') + '"></div></div>'; }).join('') +
          [['roa', 'ROA ≥'], ['nm', T('Biên LN ≥', 'Net margin ≥')], ['gm', T('Biên gộp ≥', 'Gross margin ≥')], ['rg', T('Tăng DT 3 năm ≥', 'Rev. growth 3y ≥')], ['pg', T('Tăng LN 3 năm ≥', 'Profit growth 3y ≥')]].map(function (r) { return '<div class="an-fs"><h4>' + r[1] + '</h4><input type="number" step="any" data-n="' + r[0] + '-min"></div>'; }).join('') +
          '<div class="an-fs"><h4>' + T('Nợ/VCSH ≤', 'D/E ≤') + '</h4><input type="number" step="any" data-n="de-max"></div><label class="an-chk"><input type="checkbox" data-n="fcf3"> ' + T('FCF dương 3 năm liền', 'FCF positive 3 years in a row') + '</label>' +
          '</div></details><section class="an-res"><div class="an-rbar"><b data-count></b></div><div class="an-twrap"><table class="an-t"><thead><tr>' + US_COLS.map(function (c) { return '<th data-sort="' + c[0] + '"' + (c[2] != null ? ' class="r"' : '') + '>' + c[1] + '<i></i></th>'; }).join('') + '</tr></thead><tbody data-tb></tbody></table></div></section></div>';
        if (window.innerWidth <= 720) box.querySelector('.an-side').open = false;
        var tb = box.querySelector('[data-tb]'), syncBar = proxyScroll(box.querySelector('.an-twrap'));
        function nv(k) { var i = box.querySelector('[data-n="' + k + '"]'); return i ? num(i.value) : null; }
        function pass(r) {
          var qv = box.querySelector('[data-f=q]').value.trim().toLowerCase();
          if (qv && (r.s + ' ' + r.n).toLowerCase().indexOf(qv) < 0) return false;
          var secs = [].slice.call(box.querySelector('[data-sector]').selectedOptions).map(function (o) { return o.value; });
          if (secs.length && secs.indexOf(r.sector) < 0) return false;
          var moats = [].slice.call(box.querySelectorAll('[data-umoat]:checked')).map(function (x) { return x.getAttribute('data-umoat'); });
          if (moats.length && moats.indexOf(r.moat || 'null') < 0) return false;
          var vals = { dcf: r.dcf, pe: r.pe, pb: r.pb, ps: r.ps, roe: r.roe, dy: r.dy, mcb: r.mc != null ? r.mc / 1e9 : null };
          for (var k in vals) { var lo = nv(k + '-min'), hi = nv(k + '-max'); if ((lo != null || hi != null) && (vals[k] == null || (lo != null && vals[k] < lo) || (hi != null && vals[k] > hi))) return false; }
          var mins = ['roa', 'nm', 'gm', 'rg', 'pg'];
          for (var i = 0; i < mins.length; i++) { var m = nv(mins[i] + '-min'); if (m != null && (r[mins[i]] == null || r[mins[i]] < m)) return false; }
          var de = nv('de-max'); if (de != null && (r.de == null || r.de > de)) return false;
          if (box.querySelector('[data-n=fcf3]').checked && !r.fcf3) return false;
          return true;
        }
        function draw() {
          var out = sortUs(rows.filter(pass), sort.key, sort.asc);
          box.querySelector('[data-count]').textContent = nf0.format(out.length) + T(' mã', ' stocks');
          usOut = out;
          if (!usVb) usVb = vbody(tb, US_COLS.length, function (i) { return usRow(usOut[i]); }, 38);
          usVb.update(out.length);
          if (!out.length) tb.innerHTML = '<tr><td colspan="16" class="an-none">' + T('Không có mã nào thỏa tiêu chí.', 'No stock matches the criteria.') + '</td></tr>';
          box.querySelectorAll('th[data-sort]').forEach(function (th) { var on = th.getAttribute('data-sort') === sort.key; th.classList.toggle('on', on); th.querySelector('i').textContent = on ? (sort.asc ? ' ▲' : ' ▼') : ''; });
          syncBar();
        }
        var usOut = [], usVb = null;
        function usRow(r) {
            return '<tr>' + US_COLS.map(function (c) {
              var k = c[0], v = r[k];
              if (k === 's') return '<td class="an-sym"><a href="#" data-us-sym="' + esc(r.s) + '">' + esc(r.s) + '</a></td>';
              if (k === 'n' || k === 'sector') return '<td class="an-name">' + esc(v) + '</td>';
              if (k === 'moat') return '<td>' + moatPill(v) + '</td>';
              if (k === 'mc') return '<td class="r">$' + fmtUsdC(v) + '</td>';
              if (c[2] === 's') return '<td class="r ' + (v == null ? '' : v >= 0 ? 'up' : 'dn') + '">' + (v == null ? '—' : sgn1(v) + '%') + '</td>';
              return '<td class="r">' + (c[2] === 2 ? f2(v) : f1(v)) + '</td>';
            }).join('') + '</tr>';
        }
        var drawSoon = settle(draw, function () { return rows.length; });
        box.addEventListener('input', function (e) { if (textLike(e.target)) drawSoon(); else draw(); }); box.addEventListener('change', function (e) { if (!textLike(e.target)) draw(); });
        box.addEventListener('click', function (e) {
          var th = e.target.closest('th[data-sort]');
          if (th) { var k = th.getAttribute('data-sort'); sort = sort.key === k ? { key: k, asc: !sort.asc } : { key: k, asc: k === 's' || k === 'n' || k === 'sector' }; draw(); return; }
          if (e.target.closest('[data-reset]')) { box.querySelectorAll('.an-side input').forEach(function (i) { if (i.type === 'checkbox') i.checked = false; else i.value = ''; }); [].forEach.call(box.querySelector('[data-sector]').options, function (o) { o.selected = false; }); draw(); return; }
          var a = e.target.closest('[data-us-sym]'); if (a) { e.preventDefault(); usDetail(a.getAttribute('data-us-sym')); }
        });
        draw();
      }).catch(function (err) {
        main.querySelector('[data-lead]').textContent = '';
        box.innerHTML = err && err.status === 404 ? emptyCard(T('Dữ liệu cổ phiếu Mỹ đang được máy chủ chuẩn bị', 'US stock data is being prepared by our server'),
          T('Báo cáo tài chính lấy từ SEC EDGAR (miễn phí nhưng phải chạy trên máy chủ). Bảng lọc, định giá DCF 3 giai đoạn và kịch bản đã sẵn sàng.', 'Financial statements come from SEC EDGAR (free, but it must run on our server). The screener, the 3-stage DCF and the scenarios are ready.'))
          : '<p class="an-none">' + T('Lỗi tải, hãy tải lại trang.', 'Load error, reload the page.') + '</p>';
      });
    }
    // HUB-40 US stock page: one card per series with any value; money in USD (compact), percentages as lines
    var US_CHARTS = [
      ['rev', T('Doanh thu', 'Revenue'), 'm', T('Tăng đều qua các năm là dấu hiệu tốt.', 'Steady growth year after year is a good sign.')],
      ['ni', T('Lợi nhuận ròng', 'Net income'), 'm', T('Nên tăng cùng chiều với doanh thu.', 'Should move with revenue.')],
      ['fcf', T('Dòng tiền tự do', 'Free cash flow'), 'm', T('Dương và tăng: doanh nghiệp tự tạo tiền.', 'Positive and rising: the business funds itself.')],
      ['capex', T('Chi đầu tư (capex)', 'Capital spending'), 'm', T('Giá trị tuyệt đối; cao so với dòng tiền là nặng vốn.', 'Absolute value; high versus cash flow means capital-heavy.'), Math.abs],
      ['equity', T('Vốn chủ sở hữu', 'Equity'), 'm', T('Tăng dần cho thấy lợi nhuận được giữ lại.', 'Rising equity shows retained profit.')],
      ['buyback', T('Mua lại cổ phiếu ròng', 'Net buybacks'), 'm', T('Dương = trả tiền cho cổ đông bằng mua lại.', 'Positive = cash returned through buybacks.'), function (v) { return -v; }],
      ['gm', T('Biên lợi nhuận gộp', 'Gross margin'), 'pct', T('Ổn định hoặc tăng: có sức định giá.', 'Stable or rising: pricing power.')],
      ['om', T('Biên lợi nhuận hoạt động', 'Operating margin'), 'pct', T('Trên 15% là tốt với đa số ngành.', 'Above 15% is good for most sectors.')],
      ['nm', T('Biên lợi nhuận ròng', 'Net margin'), 'pct', T('Trên 10% là tốt.', 'Above 10% is good.')],
      ['roe', 'ROE', 'pct', T('Trên 15% đều đặn là tốt; ROE rất cao ở cổ phiếu Mỹ thường do mua lại cổ phiếu làm vốn chủ nhỏ lại.', 'Consistently above 15% is good; very high ROE in US stocks often comes from buybacks shrinking equity.')],
      ['de', T('Nợ vay / vốn chủ', 'Borrowings / equity'), 'x', T('Nợ vay ngắn + dài hạn / vốn chủ. < 0,5 an toàn · 0,5–1 bình thường · > 2 rủi ro (trừ ngân hàng, tiện ích).', 'Short + long-term borrowings / equity. < 0.5 safe · 0.5–1 normal · > 2 risky (not banks, utilities).')],
      ['at', T('Vòng quay tài sản', 'Asset turnover'), 'x', T('Doanh thu / tổng tài sản bình quân. > 1 nhẹ vốn · < 0,3 nặng vốn.', 'Revenue / average total assets. > 1 capital-light · < 0.3 capital-heavy.')]
    ];
    // HUB-40 extra: 4-year statement tables from us/<SYM>.json "fin" (USD); [key, label, sign flip]
    var US_FIN = [
      [T('Kết quả kinh doanh', 'Income statement'), [['rev', T('Doanh thu', 'Revenue')], ['gp', T('Lợi nhuận gộp', 'Gross profit')], ['opInc', T('Lợi nhuận hoạt động', 'Operating income')], ['ni', T('Lợi nhuận ròng', 'Net income')], ['dilShares', T('Số cổ phiếu pha loãng bình quân', 'Diluted shares (average)'), 0, 1]]],
      [T('Cân đối kế toán', 'Balance sheet'), [['assets', T('Tổng tài sản', 'Total assets')], ['equity', T('Vốn chủ sở hữu', 'Equity')], ['debt', T('Nợ vay', 'Borrowings')], ['cash', T('Tiền và đầu tư ngắn hạn', 'Cash and short-term investments')]]],
      [T('Dòng tiền', 'Cash flow'), [['ocf', T('Dòng tiền kinh doanh', 'Operating cash flow')], ['capex', T('Chi đầu tư (capex)', 'Capital spending')], ['fcf', T('Dòng tiền tự do', 'Free cash flow')], ['buyback', T('Mua lại cổ phiếu ròng', 'Net buybacks'), 1], ['div', T('Cổ tức đã trả', 'Dividends paid')]]]
    ];
    function usFinTables(fj) {
      if (!fj.fin || !fj.years) return '';
      var yrs = fj.years;
      return '<section class="an-sec" data-us-fin><h3 class="an-h2b">' + T('Báo cáo tài chính (' + yrs.length + ' năm, USD)', 'Financial statements (' + yrs.length + ' years, USD)') + '</h3>' + US_FIN.map(function (g) {
        var rows = g[1].filter(function (r) { return (fj.fin[r[0]] || []).some(function (v) { return v != null; }); });
        if (!rows.length) return '';
        return '<h4>' + esc(g[0]) + '</h4><div class="an-twrap"><table class="an-t an-rt"><thead><tr><th>' + T('Khoản mục', 'Line') + '</th>' + yrs.map(function (y) { return '<th class="r">' + esc(y) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td>' + esc(r[1]) + '</td>' + (fj.fin[r[0]] || []).map(function (v) { if (v == null) return '<td class="r">—</td>'; var x = r[2] ? -v : v; return '<td class="r">' + (r[3] ? fmtUsdC(x) : usdC(x)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      }).join('') + '</section>';
    }
    // HUB-40 extra: KPI tiles from the screener row + the statements file (price tile refreshed by the 1-year bars)
    function usTiles(r, fj) {
      var fin = fj && fj.fin, L = fin && fin.rev ? fin.rev.length - 1 : -1, d = r.dcfIn || {};
      var om = fj && fj.series && fj.series.om ? lastVal(fj.series.om) : null;
      var sr = (fj && fj.series) || {}, fcfL = L >= 0 ? fin.fcf[L] : lastVal(sr.fcf || []), revL = L >= 0 ? fin.rev[L] : lastVal(sr.rev || []);
      var fcfM = fcfL != null && revL > 0 ? fcfL / revL * 100 : null;
      var divPs = L >= 0 && fin.div[L] != null && r.mc && r.p ? fin.div[L] / (r.mc / r.p) : null;
      var tile = function (k, v, sub, attr) { return '<div class="an-tile"' + (attr || '') + '><span>' + k + '</span><b>' + v + '</b>' + (sub ? '<em class="an-mute">' + sub + '</em>' : '') + '</div>'; };
      var pc = function (v) { return v == null ? '—' : f1(v) + '%'; }, sg = function (v) { return v == null ? '—' : sgn1(v) + '%'; };
      return '<div class="an-ttiles an-ustiles" data-us-tiles>' +
        tile(T('Giá (USD)', 'Price (USD)'), r.p == null ? '—' : '$' + f2(r.p), '', ' data-us-price') + tile(T('Vốn hóa', 'Market cap'), r.mc == null ? '—' : usdC(r.mc)) +
        tile(T('52 tuần cao', '52-week high'), '<span data-us-hi>—</span>') + tile(T('52 tuần thấp', '52-week low'), '<span data-us-lo>—</span>') +
        tile('P/E', f1(r.pe), 'P/B ' + f1(r.pb) + ' · P/S ' + f1(r.ps)) + tile('ROE', pc(r.roe), 'ROA ' + pc(r.roa)) +
        tile(T('Biên LN ròng', 'Net margin'), pc(r.nm), T('Gộp ', 'Gross ') + pc(r.gm) + T(' · HĐ ', ' · Op. ') + pc(om)) +
        tile(T('Tăng trưởng DT', 'Revenue growth'), sg(r.rg), T('LN ', 'NI ') + sg(r.pg) + T(' (CAGR 3 năm)', ' (3-year CAGR)')) +
        tile(T('Nợ vay / VCSH', 'Borrowings / equity'), r.de == null ? '—' : f2(r.de), T('Tiền ròng ', 'Net cash ') + (d.netcash == null ? '—' : usdC(d.netcash))) +
        tile(T('Cổ tức', 'Dividend'), pc(r.dy), divPs == null ? '' : '$' + f2(divPs) + T('/năm', '/year')) +
        tile(T('Biên FCF', 'FCF margin'), pc(fcfM), T('FCF / doanh thu năm gần nhất', 'FCF / latest revenue')) + '</div>';
    }
    function fmtAxis(v, kind) { return kind === 'pct' ? f0(v) + '%' : kind === 'm' ? fmtUsdC(v) : f1(v); }
    // shared chart card (US multi-year grid, VN 15-year grid): bars for money, a line for ratios; the partial year is darker
    function seriesCard(n, title, years, vals, kind, help, partial, unit, fmtV) {
      var W = 360, H = 170, pl = 46, pr = 8, pt = 12, pb = 22;
      var ok = vals.filter(function (v) { return v != null && isFinite(v); });
      if (!ok.length) return '';
      var lo = Math.min(0, Math.min.apply(null, ok)), hi = Math.max(0, Math.max.apply(null, ok)); if (hi === lo) hi = lo + 1;
      var y = function (v) { return pt + (H - pt - pb) * (hi - v) / (hi - lo); }, bw = (W - pl - pr) / years.length, svg = '';
      var fv = fmtV || function (v) { return fmtAxis(v, kind); };
      [lo, (lo + hi) / 2, hi].forEach(function (g) { svg += '<line class="an-gl" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g).toFixed(1) + '" y2="' + y(g).toFixed(1) + '"/><text class="an-yl" x="' + (pl - 4) + '" y="' + (y(g) + 3).toFixed(1) + '" text-anchor="end">' + fv(g) + '</text>'; });
      svg += '<line class="an-axis" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>';
      var pts = [], every = Math.ceil(years.length / 8);
      years.forEach(function (yr, i) {
        var v = vals[i], cx = pl + i * bw + bw / 2, last = partial && i === years.length - 1;
        if (v != null && isFinite(v)) {
          if (kind === 'pct' || kind === 'x') pts.push([cx, y(v), last, yr, v]);
          else { var y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v)); svg += '<rect class="an-sb' + (v < 0 ? ' neg' : '') + (last ? ' part' : '') + '" x="' + (cx - bw * 0.32).toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(1, y1 - y0).toFixed(1) + '" rx="2"><title>' + esc(yr) + ': ' + fv(v) + '</title></rect>'; }
        }
        if (i % every === 0 || i === years.length - 1) svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(years.length > 6 ? "'" + String(yr).slice(-2) : yr) + (last ? '*' : '') + '</text>';
      });
      if (pts.length) svg += '<polyline class="an-sl" points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' +
        pts.map(function (p) { return '<circle class="an-sd' + (p[2] ? ' part' : '') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6"><title>' + esc(p[3]) + ': ' + fv(p[4]) + '</title></circle>'; }).join('');
      var lv = lastVal(vals), g = kind === 'm' ? cagr(vals, partial) : null, ny = years.length - (partial ? 1 : 0);
      return '<figure class="an-card an-sc" data-sc="' + n + '"><figcaption>' + n + '. ' + esc(title) + (unit ? ' <span class="an-mute">(' + esc(unit) + ')</span>' : '') + '</figcaption>' +
        '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">' + svg + '</svg>' +
        '<p class="an-scf">' + T('Mới nhất: ', 'Latest: ') + '<b>' + (lv == null ? '—' : fv(lv)) + '</b>' +
        (g != null ? ' · ' + T('Tăng trưởng bình quân ' + ny + ' năm: ', 'Average growth over ' + ny + ' years: ') + '<b class="' + (g >= 0 ? 'up' : 'dn') + '">' + sgn1(g) + '%</b>' : '') + '</p>' +
        (help ? '<p class="an-sch">' + esc(help) + '</p>' : '') + '</figure>';
    }
    function usDetail(sym) {
      var dlg = document.createElement('div'); dlg.className = 'an-drawer'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', sym);
      dlg.innerHTML = '<div class="an-drawer-in"><button class="an-x" data-x aria-label="×">×</button><div data-usd><p class="an-mute">' + T('Đang tải…', 'Loading…') + '</p></div></div>';
      root.appendChild(dlg);
      function close() { if (!dlg.isConnected) return; dlg.remove(); if (view === 'us-' + sym) { view = 'us'; ctx.setParam('a_v', 'us'); ctx.store.set('view', 'us'); } }
      if (view !== 'us-' + sym) { view = 'us-' + sym; ctx.setParam('a_v', view); }
      dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-x]') || e.target.closest('[data-back]')) { e.preventDefault(); close(); } });
      onEsc(close);
      onCleanup(close);
      var host = dlg.querySelector('[data-usd]');
      // HUB-39 screener row and the per-symbol statements file in parallel (moat analysis is AI text: out of scope)
      Promise.all([
        loadUs().catch(function () { return []; }),
        getJsonRetry(DATA + 'us/' + encodeURIComponent(sym) + '.json').then(function (j) { return j; }, function (e) { return { _err: e.status || 0 }; })
      ]).then(function (p) {
        if (!dlg.isConnected) return;
        var r = p[0].find(function (x) { return x.s === sym; }), fj = p[1];
        if (!r && fj._err === 404) { host.innerHTML = '<p class="an-none" data-us-none>' + T('Chưa có dữ liệu cơ bản cho ', 'No fundamental data for ') + esc(sym) + '. <a href="#" data-back>' + T('← Về danh sách', '← Back to the list') + '</a></p>'; return; }
        if (!r && fj._err != null) { host.innerHTML = '<p class="an-none" data-us-err>' + T('Lỗi tải, hãy tải lại trang.', 'Load error, reload the page.') + '</p>'; return; }
        var head = '<h2>' + esc(sym) + ' <span class="an-mute">— ' + esc((r && r.n) || fj.n || '') + '</span></h2>' + (fj.desc ? '<p class="an-desc">' + esc(fj.desc) + '</p>' : '');
        var charts = '';
        if (fj._err == null && fj.years && fj.series) {
          var k = 0;
          charts = US_CHARTS.map(function (c) {
            var raw = fj.series[c[0]]; if (!raw || !raw.some(function (v) { return v != null; })) return '';
            var vals = raw.map(function (v) { return v == null ? null : c[4] ? c[4](v) : v; });
            return seriesCard(++k, c[1], fj.years, vals, c[2], c[3], false, c[2] === 'm' ? 'USD' : c[2] === 'pct' ? '%' : T('lần', '×'));
          }).join('');
          if (charts) charts = '<section class="an-sec" data-us-charts><h3 class="an-h2b">' + T('Phân tích cơ bản ' + fj.years.length + ' năm', fj.years.length + '-year fundamentals') + '</h3><div class="an-scg">' + charts + '</div></section>';
        } else charts = '<p class="an-hint" data-us-nocharts>' + T('Chưa có báo cáo nhiều năm cho mã này.', 'No multi-year statements for this symbol yet.') + '</p>';
        host.innerHTML = head + (r ? usTiles(r, fj._err == null ? fj : null) : '') + '<section class="an-sec" data-us-price-chart hidden></section>' + charts + (r ? valuationCard(r, true) : '') + (fj._err == null ? usFinTables(fj) : '');
        // 1-year daily closes from our market relay (Yahoo EOD): price chart + 52-week range; hidden on any error
        getJson('/api/market/bars?sym=' + encodeURIComponent('US:' + sym) + '&tf=1d&limit=260').then(function (j) {
          var bars = (j && j.data && j.data.bars) || []; if (!dlg.isConnected || bars.length < 30) return;
          var pts = bars.filter(function (b) { return b.c > 0; }).map(function (b) { return [b.t * 1000, b.c]; });
          var hi = Math.max.apply(null, bars.map(function (b) { return b.h || b.c; })), lo = Math.min.apply(null, bars.filter(function (b) { return (b.l || b.c) > 0; }).map(function (b) { return b.l || b.c; }));
          var eh = host.querySelector('[data-us-hi]'), el = host.querySelector('[data-us-lo]'); if (eh) eh.textContent = '$' + f2(hi); if (el) el.textContent = '$' + f2(lo);
          var sec = host.querySelector('[data-us-price-chart]'); if (!sec) return; sec.hidden = false;
          sec.innerHTML = '<h3 class="an-h2b">' + T('Biểu đồ giá (1 năm)', 'Price chart (1 year)') + '</h3>' + lineChart(pts, { sma: 200, fmt: function (v) { return '$' + f0(v); }, label: T('Giá 1 năm', '1-year price') }) +
            '<p class="an-lg2"><span class="an-k an-k-c"></span>' + T('Giá đóng cửa (USD)', 'Close (USD)') + (pts.length >= 220 ? ' <span class="an-k an-k-m"></span>SMA 200' : '') + ' · <a href="#" data-us-chart>' + T('Xem chart đầy đủ →', 'Open the full chart →') + '</a></p>';
          sec.querySelector('[data-us-chart]').addEventListener('click', function (e) { e.preventDefault(); ctx.openChart(sym); });
        }).catch(function () { /* hidden */ });
      });
    }
    // HUB-33/34/35 valuation card
    function valuationCard(r, noHead) {
      var d = r.dcfIn || {}, price = r.p, iv = r.iv;
      if (!iv || !price) return (noHead ? '' : '<h2>' + esc(r.s) + ' — ' + esc(r.n) + '</h2>') + '<div class="an-card"><b>' + T('Chưa định giá', 'Not valued yet') + '</b><p class="an-mute">' + esc(r.noValReason || T('Thiếu giá trị nội tại hoặc giá.', 'Missing intrinsic value or price.')) + '</p></div>';
      var v = verdict(price, iv, L), sh = d.shares || (d.base ? impliedShares({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: iv }, d.netcash) : null);
      var scen = d.base ? [[T('Thận trọng', 'Conservative'), Math.max(0, d.g1 - 0.03)], [T('Cơ sở', 'Base'), d.g1], [T('Lạc quan', 'Optimistic'), d.g1 + 0.03]] : [];
      var bandTxt = { expensive: T('Trên giá trị nội tại', 'Above intrinsic value'), fair: T('Trong vùng định giá', 'Within the valuation range'), cheap: T('Dưới biên an toàn', 'Below the margin of safety') }[v.band];
      var sched = d.base ? dcfSchedule(d.base, d.g1, d.r, d.gT) : [];
      var maxCf = Math.max.apply(null, sched.map(function (x) { return x.cf; }).concat([1]));
      var npat = /^NPAT/.test(d.method || ''), mLbl = npat ? T('Lợi nhuận sau thuế bình quân 3 năm', '3-year average net income') : T('Dòng tiền tự do (FCF) bình quân 3 năm', '3-year average free cash flow');
      return (noHead ? '' : '<h2>' + esc(r.s) + ' <span class="an-mute">— ' + esc(r.n) + '</span></h2>') + '<section class="an-card an-val"><h3>' + T('Định giá (DCF 3 giai đoạn)', 'Valuation (3-stage DCF)') + '</h3>' +
        '<p class="an-mute" data-umethod>' + (npat ? T('Chiết khấu lợi nhuận sau thuế: dòng tiền tự do 3 năm qua không ổn định (có năm âm hoặc thấp hơn một nửa lợi nhuận), hoặc là ngân hàng / bảo hiểm.', 'Discounting net income: free cash flow over the last 3 years was unreliable (a negative year or below half of net income), or the company is a bank / insurer.') : T('Chiết khấu dòng tiền tự do. Tăng trưởng giai đoạn đầu = bình quân CAGR 3 năm của doanh thu và lợi nhuận, có trần theo ngành.', 'Discounting free cash flow. Early growth = average of the 3-year revenue and net income CAGR, capped by sector.')) + '</p>' +
        '<div class="an-tiles"><div><span>' + T('Giá hợp lý', 'Fair value') + '</span><b>' + f2(iv) + '</b></div><div><span>' + T('Giá mua an toàn (−30%)', 'Safe price (−30%)') + '</span><b>' + f2(v.ivSafe) + '</b></div><div><span>' + T('Giá thị trường', 'Market price') + '</span><b>' + f2(price) + '</b><em class="' + (v.margin > 0 ? 'up' : 'dn') + '">' + esc(v.badge) + '</em></div></div>' +
        '<div class="an-verdict an-v-' + v.band + '">' + T('Giá thị trường ', 'Market price ') + f2(price) + (price > iv ? ' > ' : ' ≤ ') + T('giá trị nội tại ', 'intrinsic value ') + f2(iv) + ' → <b>' + bandTxt + '</b><small>' + T('Quan sát dữ liệu, không phải khuyến nghị giao dịch.', 'A data observation, not a trading recommendation.') + '</small></div>' +
        (v.warn ? '<p class="an-warn">' + (v.warn === 'iv-abnormally-high' ? T('Giá hợp lý cao bất thường — kiểm tra lại giả định.', 'Fair value is abnormally high — check the assumptions.') : T('Giá gấp nhiều lần giá hợp lý.', 'The price is many times the fair value.')) + '</p>' : '') +
        (scen.length ? '<h4>' + T('Kịch bản — độ nhạy theo tăng trưởng', 'Scenarios — growth sensitivity') + '</h4><div class="an-scen">' + scen.map(function (s) {
          var siv = scenarioIv({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: iv }, d.netcash, s[1], sh), dv = (siv - price) / price * 100;
          return '<div class="an-card"><span>' + s[0] + ' · g ' + nf1.format(s[1] * 100) + '%</span><b>' + f2(siv) + '</b><em class="' + (dv >= 0 ? 'up' : 'dn') + '">' + sgn1(dv) + '% ' + T('so với giá', 'vs price') + '</em></div>';
        }).join('') + '</div><p class="an-hint">' + T('Khoảng cách giữa các kịch bản càng rộng, định giá càng phụ thuộc giả định.', 'The wider the spread, the more the value depends on assumptions.') + '</p>' : '') +
        (sched.length ? '<h4>' + T('Dòng tiền dự phóng (triệu)', 'Projected cash flow (millions)') + '</h4><svg class="an-proj" viewBox="0 0 400 140" role="img">' + sched.map(function (x, i) {
          var w = 14, x0 = 10 + i * 39, h1 = x.cf / maxCf * 110, h2 = x.pv / maxCf * 110;
          return '<rect x="' + x0 + '" y="' + (120 - h1) + '" width="' + w + '" height="' + h1 + '" class="an-ph' + x.phase + '"/><rect x="' + (x0 + w + 2) + '" y="' + (120 - h2) + '" width="' + w + '" height="' + h2 + '" class="an-ppv"/><text x="' + (x0 + w) + '" y="134" text-anchor="middle">' + x.t + '</text>';
        }).join('') + '</svg>' : '') +
        '<ul class="an-params"><li>' + T('Cơ sở', 'Base') + ': ' + (d.base ? fmtUsdC(d.base) + ' USD (' + mLbl + ')' : '—') + '</li><li>g1: ' + (d.g1 != null ? nf1.format(d.g1 * 100) + '%' : '—') + '</li><li>gT: ' + (d.gT != null ? nf1.format(d.gT * 100) + '%' : '—') + '</li><li>' + T('Lãi suất chiết khấu (theo ngành)', 'Discount rate (by sector)') + ': ' + (d.r != null ? nf1.format(d.r * 100) + '%' : '—') + '</li><li>' + T('Số cổ phiếu', 'Shares') + ': ' + (sh ? fmtUsdC(sh) : '—') + '</li><li>' + T('Tiền mặt ròng (chỉ cộng khi dương)', 'Net cash (added only when positive)') + ': ' + (d.netcash != null ? fmtUsdC(d.netcash) : '—') + '</li><li>' + T('Biên an toàn', 'Margin of safety') + ': 30%</li></ul>' +
        '<p class="an-hint">' + T('Chỉ để tham khảo.', 'Reference only.') + '</p></section>';
    }

    // =================== Compare (HUB-41…44) ===================
    var CMP_ROWS = {
      stocks: [['p', T('Giá', 'Price')], ['mc', T('Vốn hóa', 'Mkt cap')], ['pe', 'P/E', 'lower'], ['pb', 'P/B', 'lower'], ['roe', 'ROE', 'higher'], ['roic', 'ROIC', 'higher'], ['dy', T('Cổ tức', 'Div. yield'), 'higher'], ['de', T('Nợ/VCSH', 'D/E'), 'lower'], ['nm', T('Biên LN', 'Net margin'), 'higher'], ['rg', T('Tăng DT', 'Rev. growth'), 'higher'], ['pg', T('Tăng LN', 'Profit growth'), 'higher']],
      crypto: [['p', T('Giá', 'Price')], ['mc', T('Vốn hóa', 'Mkt cap')], ['rev', T('Doanh thu', 'Revenue'), 'higher'], ['tvl', 'TVL', 'higher'], ['pe', 'P/E', 'lower'], ['ry', T('Lợi suất', 'Yield'), 'higher']]
    };
    function viewCompare() {
      var sp = myParams('cmp_'), domain = sp.get('domain') === 'stocks' ? 'stocks' : 'crypto', picks = (sp.get('symbols') || '').split(',').filter(Boolean).slice(0, 5);
      main.innerHTML = '<section class="an-hero"><h1>' + T('So sánh cùng ngành', 'Side-by-side compare') + '</h1><p class="an-lead">' + T('Chọn 2–5 mã để so sánh các chỉ số; ô tốt nhất mỗi hàng được tô sáng.', 'Pick 2–5 symbols to compare; the best cell in each row is highlighted.') + '</p></section>' +
        '<div class="an-card an-cmpc"><div class="an-seg" role="tablist"><button role="tab" data-dom="stocks">' + T('Cổ phiếu', 'Stocks') + '</button><button role="tab" data-dom="crypto">Crypto</button></div>' +
        '<label class="an-lbl">' + T('Thêm mã', 'Add symbol') + '</label><div class="an-search an-cmp-in">' + ICON.search + '<input data-cin autocomplete="off" placeholder="' + T('Gõ mã hoặc tên…', 'Type a symbol or name…') + '"><div class="an-sugg" hidden></div></div>' +
        '<div class="an-chips" data-chips></div><button class="an-btn an-btn-block" data-clear>' + T('Xóa tất cả', 'Clear all') + '</button></div><div data-cmp-out></div>';
      var inp = main.querySelector('[data-cin]'), sugg = main.querySelector('.an-cmp-in .an-sugg'), out = main.querySelector('[data-cmp-out]');
      var list = [], tmr = 0, hideT = 0;
      function save() { var p = new URLSearchParams(); p.set('domain', domain); if (picks.length) p.set('symbols', picks.join(',')); writeParams('cmp_', p); }
      function load() {
        main.querySelectorAll('[data-dom]').forEach(function (b) { var on = b.getAttribute('data-dom') === domain; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
        out.innerHTML = '<p class="an-none"><span class="an-skel"></span></p>';
        (domain === 'stocks' ? loadVn() : loadCrypto()).then(function (rows) { list = rows; draw(); }).catch(function () { list = []; out.innerHTML = emptyCard(T('Chưa có dữ liệu cho nhóm này', 'No data for this group yet'), domain === 'stocks' ? T('Dữ liệu cổ phiếu VN đang chờ nguồn được cấp phép. Hãy thử nhóm Crypto.', 'Vietnam stock data is waiting for a licensed feed. Try the Crypto group.') : T('Thử lại sau.', 'Try again later.')); chips(); });
      }
      function chips() { main.querySelector('[data-chips]').innerHTML = picks.length ? picks.map(function (s) { return '<span class="an-chip">' + esc(s) + '<button data-rm="' + esc(s) + '" aria-label="×">×</button></span>'; }).join('') : '<span class="an-mute">' + T('Chưa chọn mã nào.', 'Nothing picked yet.') + '</span>'; }
      function draw() {
        chips(); save();
        var sel = picks.map(function (s) { return list.find(function (r) { return r.s === s; }); }).filter(Boolean);
        if (sel.length < 2) { out.innerHTML = '<div class="an-card an-cmp-empty">' + T('Chọn ít nhất 2 mã để bắt đầu so sánh.', 'Pick at least 2 symbols to start comparing.') + '</div>'; return; }
        var rowsDef = CMP_ROWS[domain];
        var html = '<div class="an-twrap"><table class="an-t an-cmp"><thead><tr><th>' + T('Chỉ số', 'Metric') + '</th>' + sel.map(function (r) { return '<th class="r"><a href="#" data-open-chart="' + esc(domain === 'crypto' ? r.s + 'USDT' : r.s) + '">' + esc(r.s) + '</a><small>' + esc(String(r.n).slice(0, 40)) + '</small></th>'; }).join('') + '</tr></thead><tbody>' +
          rowsDef.map(function (m) {
            var vals = sel.map(function (r) { return r[m[0]]; }), best = m[2] ? cmpBest(vals, m[2]) : -1;
            return '<tr><td>' + m[1] + (m[2] ? ' <span class="an-mute">' + (m[2] === 'lower' ? '↓' : '↑') + '</span>' : '') + '</td>' + vals.map(function (v, i) { return '<td class="r' + (i === best ? ' an-best' : '') + '">' + (m[0] === 'p' && domain === 'crypto' ? fmtUSD(v) : m[0] === 'mc' ? f0(v) : f1(v)) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div><div class="an-bars">';
        rowsDef.filter(function (m) { return m[2]; }).forEach(function (m) { html += barChart(m[1], sel.map(function (r) { return r.s; }), sel.map(function (r) { return r[m[0]]; })); });
        out.innerHTML = html + '</div>';
      }
      function add(s) { if (picks.indexOf(s) >= 0) return; if (picks.length >= 5) { alert(T('Tối đa 5 mã.', 'At most 5 symbols.')); return; } picks.push(s); inp.value = ''; sugg.hidden = true; draw(); }
      function suggest() {
        var qv = inp.value.trim().toLowerCase();
        if (!qv) { sugg.hidden = true; return; }
        var m = list.filter(function (r) { return picks.indexOf(r.s) < 0 && (r.s + ' ' + r.n + ' ' + (r.slug || '')).toLowerCase().indexOf(qv) >= 0; }).slice(0, 8);
        sugg.innerHTML = m.length ? m.map(function (r) { return '<button data-pick="' + esc(r.s) + '"><b>' + esc(r.s) + '</b> <span>' + esc(r.n) + '</span><i>' + esc(r.ind || r.cat || '') + '</i></button>'; }).join('') : '<p class="an-mute">' + T('Không tìm thấy', 'Not found') + '</p>';
        sugg.hidden = false;
      }
      inp.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(suggest, 100); });
      inp.addEventListener('focus', suggest);
      inp.addEventListener('blur', function () { hideT = setTimeout(function () { sugg.hidden = true; }, 150); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var f = sugg.querySelector('[data-pick]'); if (f) add(f.getAttribute('data-pick')); } });
      main.addEventListener('mousedown', function (e) { if (e.target.closest('[data-pick]')) e.preventDefault(); }, { signal: signal });
      main.addEventListener('click', function (e) {
        var p = e.target.closest('[data-pick]'); if (p) { clearTimeout(hideT); add(p.getAttribute('data-pick')); return; }
        var rm = e.target.closest('[data-rm]'); if (rm) { picks = picks.filter(function (s) { return s !== rm.getAttribute('data-rm'); }); draw(); return; }
        if (e.target.closest('[data-clear]')) { picks = []; draw(); return; }
        var d = e.target.closest('[data-dom]'); if (d && d.getAttribute('data-dom') !== domain) { domain = d.getAttribute('data-dom'); picks = []; save(); load(); return; }
        var oc = e.target.closest('[data-open-chart]'); if (oc) { e.preventDefault(); ctx.openChart(oc.getAttribute('data-open-chart')); }
      }, { signal: signal });
      load();
    }
    function barChart(title, labels, vals) {
      var W = 320, H = 260, pl = 40, pr = 8, pt = 26, pb = 26, rg = cmpYRange(vals), y = function (v) { return pt + (H - pt - pb) * (rg[1] - v) / (rg[1] - rg[0]); };
      var valid = vals.filter(function (v) { return v != null && isFinite(v); }), avg = valid.length ? valid.reduce(function (a, b) { return a + b; }, 0) / valid.length : null;
      var bw = (W - pl - pr) / labels.length;
      var s = '<figure class="an-card an-bar"><figcaption>' + esc(title) + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">';
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(0) + '" y2="' + y(0) + '" class="an-axis"/>';
      labels.forEach(function (lb, i) {
        var v = vals[i], x = pl + i * bw + bw * 0.18, w = bw * 0.64;
        if (v != null && isFinite(v)) { var y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v)); s += '<rect class="an-s' + i + '" x="' + x + '" y="' + y0 + '" width="' + w + '" height="' + Math.max(1, y1 - y0) + '" rx="3"/><text x="' + (x + w / 2) + '" y="' + (y0 - 4) + '" text-anchor="middle" class="an-bv">' + f1(v) + '</text>'; }
        s += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(lb) + '</text>';
      });
      if (avg != null) s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(avg) + '" y2="' + y(avg) + '" class="an-avg"/><text x="' + (W - pr) + '" y="' + (y(avg) - 4) + '" text-anchor="end" class="an-avgt">' + T('TB: ', 'avg: ') + f1(avg) + '</text>';
      return s + '</svg></figure>';
    }

    // =================== Index valuation (HUB-1…10) ===================
    function viewPe() {
      main.innerHTML = '<section class="an-detail"><div class="an-pe-title"><span class="an-big">P/E</span> — ' + T('Định giá chỉ số', 'Index valuation') + '<p class="an-mute">' + T('Cập nhật hằng ngày.', 'Updated daily.') + '</p></div><div data-pe></div></section>';
      peCard(main.querySelector('[data-pe]'), null, T('P/E chỉ số so với lịch sử', 'Index P/E vs history'));
    }
    function peCard(host, subset, title) {
      var keys = subset ? subset.split(',') : INDEX_ORDER.slice();
      if (keys.indexOf('sp500') >= 0 && keys.indexOf('sp500_cape') < 0) keys.splice(keys.indexOf('sp500') + 1, 0, 'sp500_cape');
      var st = { w: '10', sel: keys[0], reqT: 0, reqC: 0, items: [], series: {} };
      host.innerHTML = '<section class="an-card an-pe" tabindex="-1"><h2 class="an-h2">' + esc(title) + '</h2><div class="an-pe-w"><span class="an-mute">' + T('So với', 'Window') + '</span>' +
        ['5', '10', '20', 'all'].map(function (w) { return '<button data-w="' + w + '"' + (w === st.w ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + (w === 'all' ? T('Tất cả', 'All') : w + T(' năm', ' yrs')) + '</button>'; }).join('') +
        '</div><div class="an-twrap"><table class="an-t an-pet"><thead><tr><th>' + T('Chỉ số', 'Index') + '</th><th class="r">' + T('Hiện tại', 'Current') + '</th><th class="r">' + T('TB', 'Mean') + '</th><th class="r an-sd">±1σ</th><th class="r">' + T('Phân vị', 'Percentile') + '</th><th class="r">' + T('Đánh giá', 'Zone') + '</th></tr></thead><tbody data-ptb><tr><td colspan="6" class="an-none"><span class="an-skel"></span></td></tr></tbody></table></div>' +
        '<div class="an-pec"><h3 data-ctitle></h3><div class="an-pesvg" data-svg></div><div class="an-leg"><span><i class="l1"></i><b data-lg>P/E</b></span><span><i class="l2"></i>' + T('Trung bình', 'Mean') + '</span><span><i class="l3"></i>±1σ</span></div><p class="an-mute an-note" data-note></p></div></section>';
      var card = host.querySelector('.an-pe'), ptb = host.querySelector('[data-ptb]');
      function rowStats(it) {
        if (st.w === '10' && it.stats && it.stats.mean10 != null) return { last: it.stats.last, mean: it.stats.mean10, std: it.stats.std10, pct: it.stats.pct10 };
        var s = st.series[it.key]; if (s && s.data) return windowStats(s.data, st.w) || { last: it.stats && it.stats.last, mean: null, std: null, pct: null };
        return 'pending';
      }
      function table() {
        var t = ++st.reqT;
        var need = st.w === '10' ? [] : st.items.filter(function (it) { return !st.series[it.key]; });
        paint();
        Promise.all(need.map(function (it) { return series(it.key).catch(function () { return null; }); })).then(function () { if (t === st.reqT) paint(); });
      }
      function paint() {
        ptb.innerHTML = st.items.map(function (it) {
          var s = rowStats(it), pend = s === 'pending', z = zone(pend ? null : s.pct, L);
          var name = esc(it.name) + (it.proxy ? ' <span class="an-proxy" title="' + esc(it.basis || '') + '">proxy</span>' : '');
          return '<tr tabindex="0" data-k="' + esc(it.key) + '"' + (it.key === st.sel ? ' class="sel" aria-selected="true"' : '') + '><td>' + name + '</td><td class="r"><b>' + f2(it.stats && it.stats.last) + '</b></td>' +
            (pend ? '<td class="r">…</td><td class="r an-sd">…</td><td class="r">…</td><td class="r">…</td>' :
            '<td class="r">' + f1(s.mean) + '</td><td class="r an-sd">' + (s.mean == null ? '—' : f1(s.mean - s.std) + '–' + f1(s.mean + s.std)) + '</td>' +
            '<td class="r"><span class="an-pct">' + (s.pct == null ? '—' : Math.round(s.pct) + '%') + '<span class="an-trk"><i style="left:' + Math.max(0, Math.min(100, s.pct || 0)) + '%"></i></span></span></td>' +
            '<td class="r"><span class="an-zone an-z-' + (s.pct == null ? 'none' : z[0]) + '"><span class="zl">' + esc(z[1]) + '</span><span class="zs">' + esc(z[2]) + '</span></span></td>') + '</tr>';
        }).join('');
      }
      function series(key) {
        if (st.series[key]) return Promise.resolve(st.series[key]);
        return getJson(DATA + 'index-pe/' + key + '.json?d=' + dayKey(Date.now())).then(function (j) { st.series[key] = j; return j; });
      }
      function chart() {
        var t = ++st.reqC, it = st.items.find(function (x) { return x.key === st.sel; }); if (!it) return;
        var isCape = it.metric === 'cape';
        host.querySelector('[data-ctitle]').textContent = isCape ? it.name : it.name + ' — P/E';
        host.querySelector('[data-lg]').textContent = isCape ? 'CAPE' : 'P/E';
        series(it.key).then(function (j) { if (t === st.reqC) drawChart(j, it); }).catch(function () { if (t !== st.reqC) return; host.querySelector('[data-svg]').innerHTML = ''; host.querySelector('[data-note]').textContent = T('Không tải được, thử lại sau.', 'Could not load, try again later.'); });
      }
      var lastDraw = null;
      function drawChart(j, it) {
        lastDraw = [j, it];
        var svgHost = host.querySelector('[data-svg]'), note = host.querySelector('[data-note]');
        var rows = windowRows((j.data || []).filter(function (r) { return r.pe > 0; }), st.w);
        var srcHtml = T('Nguồn: ', 'Source: ') + (j.source_url ? '<a href="' + esc(j.source_url) + '" target="_blank" rel="noopener nofollow">' + esc(j.source || j.source_url) + '</a>' : esc(j.source || '—'));
        if (rows.length < 2) { svgHost.innerHTML = ''; note.innerHTML = T('Không đủ dữ liệu cho giai đoạn này.', 'Not enough data for this period.'); return; }
        var ms = windowStats(j.data, st.w), W = Math.max(320, svgHost.clientWidth || 320), H = chartH(W), PL = 38, PR = 10, PT = 10, PB = 24;
        var vals = rows.map(function (r) { return r.pe; }), ax = yAxis(vals, ms), t0 = Date.parse(rows[0].time), t1 = Date.parse(rows[rows.length - 1].time);
        var X = function (t) { return PL + (W - PL - PR) * (t - t0) / Math.max(1, t1 - t0); }, Y = function (v) { return PT + (H - PT - PB) * (ax.hi - Math.max(ax.lo, Math.min(ax.hi, v))) / (ax.hi - ax.lo); };
        var cs = getComputedStyle(root), acc = cs.getPropertyValue('--color-accent').trim() || '#FFC72C';
        var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" class="an-pesv">';
        for (var g = 0; g <= 4; g++) { var gv = ax.lo + (ax.hi - ax.lo) * g / 4, gy = Y(gv); s += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + gy + '" y2="' + gy + '" class="an-grid"/><text x="' + (PL - 6) + '" y="' + (gy + 3) + '" text-anchor="end">' + (gv < 10 ? gv.toFixed(1) : Math.round(gv)) + '</text>'; }
        var y0 = +rows[0].time.slice(0, 4), y1 = +rows[rows.length - 1].time.slice(0, 4), stp = xStep(y0, y1, W);
        for (var yr = y0 + 1; yr <= y1; yr++) { if ((yr - y0) % stp) continue; var tx = X(Date.UTC(yr, 0, 1)); if (tx < PL || tx > W - PR) continue; s += '<text x="' + tx + '" y="' + (H - 6) + '" text-anchor="middle">' + yr + '</text>'; }
        if (ms) s += '<rect x="' + PL + '" y="' + Y(ms.mean + ms.std) + '" width="' + (W - PL - PR) + '" height="' + Math.max(0, Y(ms.mean - ms.std) - Y(ms.mean + ms.std)) + '" fill="' + acc + '" fill-opacity=".12"/><line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(ms.mean) + '" y2="' + Y(ms.mean) + '" class="an-mean" stroke-dasharray="5 4"/>';
        var d = rows.map(function (r, i) { return (i ? 'L' : 'M') + X(Date.parse(r.time)).toFixed(1) + ' ' + Y(r.pe).toFixed(1); }).join('');
        var lr = rows[rows.length - 1];
        s += '<path d="' + d + '" fill="none" stroke="' + acc + '" stroke-width="1.6"/><circle cx="' + X(t1) + '" cy="' + Y(lr.pe) + '" r="3.5" fill="' + acc + '"/>';
        s += '<g class="an-hov" hidden><line class="an-hl" y1="' + PT + '" y2="' + (H - PB) + '"/><circle r="3.5" fill="' + acc + '"/></g></svg><div class="an-tip" hidden></div>';
        svgHost.innerHTML = s;
        var mx = vals.reduce(function (a, b) { return Math.max(a, b); }, 0), mxRow = rows.find(function (r) { return r.pe === mx; });
        note.innerHTML = srcHtml + (ax.clipped ? T(' · trục cắt đỉnh ', ' · axis clipped at ') + mx.toFixed(1) + ' (' + dmy(mxRow.time) + ')' : '');
        var svg = svgHost.querySelector('svg'), hov = svg.querySelector('.an-hov'), tip = svgHost.querySelector('.an-tip'), times = rows.map(function (r) { return Date.parse(r.time); });
        function move(e) {
          var rc = svg.getBoundingClientRect(), px = (e.clientX - rc.left) * W / rc.width, tt = t0 + (px - PL) / (W - PL - PR) * (t1 - t0);
          var lo = 0, hi = times.length - 1; while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (times[mid] < tt) lo = mid; else hi = mid; }
          var i = Math.abs(times[lo] - tt) <= Math.abs(times[hi] - tt) ? lo : hi, r = rows[i], hx = X(times[i]), hy = Y(r.pe);
          hov.hidden = false; hov.querySelector('line').setAttribute('x1', hx); hov.querySelector('line').setAttribute('x2', hx); hov.querySelector('circle').setAttribute('cx', hx); hov.querySelector('circle').setAttribute('cy', hy);
          tip.hidden = false; tip.textContent = dmy(r.time) + ' · ' + (it.metric === 'cape' ? 'CAPE ' : 'P/E ') + r.pe.toFixed(2);
          var tw = tip.offsetWidth, left = Math.max(0, Math.min(rc.width - tw, hx * rc.width / W - tw / 2)); tip.style.left = left + 'px';
        }
        svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
        svg.addEventListener('pointerleave', function () { hov.hidden = true; tip.hidden = true; });
      }
      function dmy(s) { return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4); }
      card.addEventListener('click', function (e) {
        var w = e.target.closest('[data-w]');
        if (w) { if (w.getAttribute('data-w') === st.w) return; st.w = w.getAttribute('data-w'); card.querySelectorAll('[data-w]').forEach(function (b) { var on = b === w; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); table(); chart(); return; }
        var tr = e.target.closest('tr[data-k]'); if (tr) { st.sel = tr.getAttribute('data-k'); paint(); chart(); }
      });
      card.addEventListener('keydown', function (e) { var tr = e.target.closest('tr[data-k]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.sel = tr.getAttribute('data-k'); paint(); chart(); var n = card.querySelector('tr[data-k="' + st.sel + '"]'); if (n) n.focus(); } });
      var rz = 0; function onResize() { clearTimeout(rz); rz = setTimeout(function () { if (lastDraw) drawChart(lastDraw[0], lastDraw[1]); }, 150); }
      window.addEventListener('resize', onResize, { signal: signal });
      var offTheme = ctx.onTheme(function () { if (lastDraw) drawChart(lastDraw[0], lastDraw[1]); });
      onCleanup(function () { clearTimeout(rz); window.removeEventListener('resize', onResize); if (typeof offTheme === 'function') offTheme(); });
      getJson(DATA + 'index-pe/summary.json?d=' + dayKey(Date.now())).then(function (j) {
        var byKey = {}; (j.items || []).forEach(function (it) { byKey[it.key] = it; });
        st.items = keys.map(function (k) { return byKey[k]; }).filter(Boolean);
        if (!st.items.length) throw Object.assign(new Error('empty'), { status: 404 });
        if (!byKey[st.sel]) st.sel = st.items[0].key;
        table(); chart();
      }).catch(function (err) {
        card.innerHTML = '<h2 class="an-h2">' + esc(title) + '</h2>' + emptyCard(T('Dữ liệu P/E chỉ số đang được máy chủ chuẩn bị', 'Index P/E data is being prepared by our server'),
          T('Chuỗi P/E (S&P 500 và CAPE từ bộ dữ liệu Shiller, Nikkei, VN-Index/VN30) được cập nhật bằng tác vụ hằng ngày trên máy chủ. Bảng phân vị, vùng định giá và biểu đồ sẽ tự hiện khi có dữ liệu.', 'P/E series (S&P 500 and CAPE from the Shiller dataset, Nikkei, VN-Index/VN30) are refreshed by a daily server job. The percentile table, zones and chart appear once the data is there.') + (err && err.status !== 404 ? ' (' + esc(err.message) + ')' : ''));
      });
    }

    // =================== Macro outlook card (rules engine on the server; optional AI summary, labelled) ===================
    function outlookCard(el, o) {
      var tone = olTone(o.verdict.key), ai = o.headline && o.headline.by === 'ai';
      var li = function (items, cls) { return '<ul class="' + cls + '">' + items.join('') + '</ul>'; };
      var why = (o.why || []).map(function (b) {
        return '<li' + (b.against ? ' class="an-ol-against"' : '') + '>' + (b.against ? '<em>' + T('Ngược chiều', 'Against') + '</em> ' : '') + esc(b[L]) +
          '<small>' + esc(b.src || '') + (b.at ? ' · ' + esc(b.at.slice(8, 10) + '/' + b.at.slice(5, 7)) : '') + '</small></li>';
      });
      var wrong = (o.wrong_if || []).map(function (w) { return '<li>' + esc(w[L]) + '</li>'; });
      var sect = (o.sectors || []).map(function (s) {
        var c = s.effect === 'benefit' ? 'up' : s.effect === 'hurt' ? 'dn' : 'flat';
        return '<li><b class="an-ol-eff ' + c + '">' + (s.effect === 'benefit' ? T('Hưởng lợi', 'Benefits') : s.effect === 'hurt' ? T('Bất lợi', 'Hurt') : T('Trái chiều', 'Mixed')) + '</b><span><strong>' + esc(s.sector[L]) + '</strong> — ' + esc(s.why[L]) + '</span></li>';
      });
      var hist = (o.history || []).map(function (h) {
        var v = { pos: [T('Tích cực', 'Positive'), 'up'], neu: [T('Trung tính', 'Neutral'), 'flat'], neg: [T('Tiêu cực', 'Negative'), 'dn'] }[h.verdict] || ['—', 'flat'];
        return '<li class="an-ol-h-' + v[1] + '"><time>' + esc(olTime(h.at)) + '</time><b class="' + v[1] + '">' + esc(v[0]) + '</b><span>' + h.prob + '% · ' + T('tự tin ', 'conf. ') + h.confidence + '%</span><small>' + esc(olReason(h.reason, L)) + (h.by === 'ai' ? ' · AI' : '') + '</small></li>';
      });
      var news = ai && o.ai && o.ai.news && o.ai.news.length ? '<details class="an-ol-news"><summary>' + T('Tin đã đưa cho AI (' + o.ai.news.length + ')', 'Headlines given to the AI (' + o.ai.news.length + ')') + '</summary><ul>' +
        o.ai.news.map(function (n) { return '<li><a href="' + esc(n.url) + '" target="_blank" rel="noopener nofollow">' + esc(n.title) + '</a> <small>' + esc(n.source || '') + '</small></li>'; }).join('') + '</ul></details>' : '';
      el.innerHTML = '<details class="an-card an-ol an-ol-' + tone + '" open data-ol>' +
        '<summary class="an-ol-line"><span>' + T('Nhận định vĩ mô', 'Macro outlook') + ':</span> <b class="' + tone + '">' + esc(o.verdict[L]) + '</b> ' + esc(o.horizon[L]) +
          ' <i>·</i> ' + T('trạng thái', 'state') + ' <b>' + esc(o.state[L]) + '</b> <i>·</i> ' + T('độ tự tin', 'confidence') + ' <b>' + o.confidence + '%</b> <i>·</i> ' + T('cập nhật', 'updated') + ' ' + esc(olTime(o.updated)) + '</summary>' +
        '<div class="an-ol-body">' +
          '<div class="an-ol-tiles">' +
            '<div class="an-ol-v ' + tone + '"><span>' + T('Nhận định', 'Verdict') + '</span><b>' + esc(o.verdict[L]) + '</b><small>' + esc(o.long[L]) + '</small></div>' +
            '<div><span>' + T('Kỳ hạn', 'Horizon') + '</span><b>' + esc(o.horizon[L]) + '</b><small>' + T('Điểm tổng hợp', 'Composite score') + ' ' + (o.score > 0 ? '+' : '') + String(o.score.toFixed(2)).replace('.', L === 'vi' ? ',' : '.') + '</small></div>' +
            '<div><span>' + T('Độ tự tin', 'Confidence') + '</span><b>' + o.confidence + '%</b><i class="an-ol-meter"><i style="width:' + o.confidence + '%"></i></i></div>' +
            '<div><span>' + T('Xác suất kịch bản chính', 'Main-scenario probability') + '</span><b>' + o.prob + '%</b><small>' + esc(o.scenario[L]) + '</small></div>' +
          '</div>' +
          '<h3 class="an-ol-head">' + esc(o.headline[L]) + '</h3>' +
          (ai ? '<p class="an-ol-ai">' + esc(o.ai && o.ai.label ? o.ai.label[L] : T('Tóm tắt do AI viết từ dữ liệu', 'Summary written by AI from the data')) + (o.ai && o.ai.model ? ' · ' + esc(o.ai.model) : '') + '</p>' : '') +
          '<p class="an-ol-sum">' + esc(o.summary[L]) + '</p>' +
          '<div class="an-ol-cols">' +
            '<section><h4>' + T('Vì sao', 'Why') + '</h4>' + li(why, 'an-ol-why') + '</section>' +
            '<section><h4>' + T('Nhận định sai nếu', 'Wrong if') + '</h4>' + li(wrong, 'an-ol-wrong') + '</section>' +
          '</div>' +
          (sect.length ? '<section><h4>' + T('Ngành', 'Sectors') + '</h4>' + li(sect, 'an-ol-sect') + '</section>' : '') +
          '<section class="an-ol-chg"><h4>' + T('Thay đổi so với các lần trước', 'Changes vs earlier updates') + '</h4><p>' + esc(o.changes[L]) + '</p></section>' +
          news +
          '<div class="an-ol-foot"><button type="button" class="an-btn an-btn-sm" data-ol-hist aria-expanded="false"><span>' + T('Xem lịch sử nhận định', 'Show outlook history') + '</span> (' + hist.length + ')</button>' +
            '<small>' + T('Nguồn: ', 'Sources: ') + esc((o.sources || []).join(' · ')) + '</small></div>' +
          '<ol class="an-ol-hist" hidden>' + hist.join('') + '</ol>' +
          '<p class="an-ol-disc">' + esc(o.disclaimer ? o.disclaimer[L] : T('Không phải lời khuyên đầu tư.', 'Not investment advice.')) + ' ' +
            T('Nhận định được tính tự động bằng quy tắc minh bạch trên số liệu thật (08:00, 15:30 và sau tin quan trọng của Mỹ).', 'Computed automatically by transparent rules on real data (08:00, 15:30 ICT and after major US releases).') + '</p>' +
        '</div></details>';
      var hb = el.querySelector('[data-ol-hist]'), hl = el.querySelector('.an-ol-hist');
      hb.addEventListener('click', function () { hl.hidden = !hl.hidden; hb.setAttribute('aria-expanded', String(!hl.hidden)); hb.firstElementChild.textContent = hl.hidden ? T('Xem lịch sử nhận định', 'Show outlook history') : T('Ẩn lịch sử nhận định', 'Hide outlook history'); });
      var det = el.querySelector('[data-ol]');
      if (ctx.store.get('ol-closed', false)) det.open = false;
      det.addEventListener('toggle', function () { ctx.store.set('ol-closed', !det.open); });
    }
    function outlookStrip(el, idx, cur) {
      var names = {}; MACROS.forEach(function (m) { if (OUTLOOK_KEY[m.slug]) names[OUTLOOK_KEY[m.slug]] = m; });
      el.innerHTML = '<nav class="an-ol-strip" aria-label="' + T('Nhận định các thị trường', 'Outlook by market') + '">' + (idx.assets || []).map(function (a) {
        var m = names[a.asset]; if (!m) return '';
        var tone = olTone(a.verdict), v = { pos: T('Tích cực', 'Positive'), neu: T('Trung tính', 'Neutral'), neg: T('Tiêu cực', 'Negative') }[a.verdict];
        return '<button type="button" data-go="macro-' + m.slug + '"' + (a.asset === cur ? ' class="on" aria-current="page"' : '') + '><span>' + esc(m[L]) + '</span><b class="' + tone + '">' + esc(v) + ' ' + a.prob + '%</b></button>';
      }).join('') + '</nav>';
    }

    // =================== Macro pages (HUB-51…53) — outlook card + data panel ===================
    function viewMacro(slug) {
      var m = MACROS.find(function (x) { return x.slug === slug; }) || MACROS[0];
      var okey = OUTLOOK_KEY[m.slug];
      main.innerHTML = '<section class="an-detail"><h1 class="an-mh1">' + esc(m[L]) + ' <span class="an-mute">— ' + T('bối cảnh vĩ mô', 'macro context') + '</span></h1>' +
        '<p class="an-mute">' + T('Nhận định tính bằng quy tắc trên số liệu thật, có nguồn và thời điểm cho từng con số.', 'Outlook computed by rules on real data, with a source and a date for every number.') + ' · <a href="#" data-chart-link>' + T('Xem biểu đồ kỹ thuật →', 'Open the technical chart →') + '</a></p>' +
        '<div data-ol-strip></div><div data-outlook><div class="an-card an-ol-skel"><span class="an-skel"></span></div></div>' +
        '<details class="an-card an-macro" open><summary>' + T('Bảng số liệu vĩ mô', 'Macro data panel') + '</summary><div class="an-mgrid" data-mgrid><span class="an-skel"></span></div></details>' +
        (m.pe ? '<div data-pe></div><p><a href="#" data-go-pe>' + T('Xem P/E của tất cả chỉ số →', 'See the P/E of every index →') + '</a></p>' : '') +
        '<p class="an-info">' + T('Chỉ để tham khảo, không phải khuyến nghị đầu tư.', 'Reference only, not investment advice.') + '</p></section>';
      main.querySelector('[data-chart-link]').addEventListener('click', function (e) { e.preventDefault(); ctx.openChart(m.chart || m.quotes[0] || (m.slug === 'vn30' ? 'US500' : 'XAUUSD')); });
      var gp = main.querySelector('[data-go-pe]'); if (gp) gp.addEventListener('click', function (e) { e.preventDefault(); show('pe'); });
      var olEl = main.querySelector('[data-outlook]'), stripEl = main.querySelector('[data-ol-strip]');
      getJson(DATA + 'outlook/' + okey + '.json', { fresh: true }).then(function (o) { if (olEl.isConnected) outlookCard(olEl, o); }).catch(function () {
        olEl.innerHTML = '<div class="an-card an-ol-empty"><p class="an-mute">' + T('Nhận định vĩ mô đang được máy chủ chuẩn bị (cập nhật 08:00 và 15:30 hằng ngày).', 'The macro outlook is being prepared by our server (updated 08:00 and 15:30 ICT daily).') + '</p></div>';
      });
      getJson(DATA + 'outlook/index.json', { fresh: true }).then(function (idx) { if (stripEl.isConnected) outlookStrip(stripEl, idx, okey); }).catch(function () {});
      stripEl.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); show(b.getAttribute('data-go')); } });
      if (m.pe) peCard(main.querySelector('[data-pe]'), m.pe, T('Định giá P/E so với lịch sử', 'P/E valuation vs history'));
      var grid = main.querySelector('[data-mgrid]'), tiles = [];
      function paint() { grid.innerHTML = tiles.length ? tiles.map(function (t) { return '<div class="an-mt"><span>' + esc(t[0]) + '</span><b class="' + (t[2] || '') + '">' + esc(t[1]) + '</b><small>' + esc(t[3] || '') + '</small></div>'; }).join('') : '<p class="an-mute">' + T('Chưa có số liệu.', 'No figures yet.') + '</p>'; }
      var jobs = [];
      var CD = window.BCChartData;
      if (m.quotes.length && CD && CD.getQuotes) jobs.push(CD.getQuotes(m.quotes).then(function (q) {
        m.quotes.forEach(function (id) { var x = q[id]; if (!x) return; var sy = CD.resolve(id); tiles.push([(sy && (L === 'vi' && sy.vi ? sy.vi : sy.name)) || id, fmtUSD(x.last), x.chgPct >= 0 ? 'up' : 'dn', (x.chgPct >= 0 ? '+' : '') + (x.chgPct != null ? x.chgPct.toFixed(2) : '—') + '% 24h']); });
      }).catch(function () {}));
      // Fear & Greed: our server file (CoinMarketCap, the index Binance shows), alternative.me when it is missing
      var FNGK = { xfear: T('Cực kỳ sợ hãi', 'Extreme fear'), fear: T('Sợ hãi', 'Fear'), neutral: T('Trung tính', 'Neutral'), greed: T('Tham lam', 'Greed'), xgreed: T('Cực kỳ tham lam', 'Extreme greed') };
      if (m.fng) jobs.push(fetch('/data/sentiment/fear-greed.json', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (f) {
        if (f && f.now && isFinite(f.now.v) && Date.now() - (f.u || 0) < 6 * 3600000) { tiles.push(['Fear & Greed', String(f.now.v), f.now.v >= 55 ? 'up' : f.now.v <= 45 ? 'dn' : '', (FNGK[f.now.k] || f.now.cls) + ' · ' + (f.src === 'cmc' ? 'CoinMarketCap' : f.src)]); return; }
        return pubJson('https://api.alternative.me/fng/?limit=1').then(function (j) { var d = j.data && j.data[0]; if (d) tiles.push(['Fear & Greed', d.value, +d.value >= 55 ? 'up' : +d.value <= 45 ? 'dn' : '', d.value_classification + ' · alternative.me']); });
      }).catch(function () {}));
      if (m.wb) {
        [['NY.GDP.MKTP.KD.ZG', T('Tăng trưởng GDP', 'GDP growth')], ['FP.CPI.TOTL.ZG', T('Lạm phát CPI', 'CPI inflation')]].forEach(function (ind) {
          jobs.push(pubJson('https://api.worldbank.org/v2/country/' + m.wb + '/indicator/' + ind[0] + '?format=json&per_page=8').then(function (j) {
            var row = (j[1] || []).find(function (x) { return x.value != null; }); if (row) tiles.push([ind[1] + ' (' + m.wb + ')', row.value.toFixed(1) + '%', '', row.date + ' · World Bank']);
          }).catch(function () {}));
        });
      }
      jobs.push(getJson(DATA + 'macro.json').then(function (j) { (j.series || []).filter(function (s) { return m.fred ? m.fred.indexOf(s.id) >= 0 : !s.for || s.for.indexOf(m.slug) >= 0; }).forEach(function (s) { tiles.push([s[L] || s.name, s.value, '', (s.date || '') + ' · ' + (s.source || 'FRED')]); }); }).catch(function () {}));
      // paint as each source answers (a slow third-party API must not hold back our own figures), and once more at the end
      jobs.forEach(function (j) { j.then(function () { if (tiles.length) paint(); }); });
      Promise.all(jobs).then(paint);
    }

    // =================== header search (HUB-54) ===================
    var hs = root.querySelector('[data-hs]'), hsBox = root.querySelector('.an-head .an-sugg'), hsList = null, hsIdx = -1, hsT = 0, hsHide = 0;
    function hsLoad() {
      if (hsList) return Promise.resolve(hsList);
      return Promise.all([loadVn().catch(function () { return []; }), loadCrypto().catch(function () { return []; })]).then(function (r) {
        hsList = r[0].map(function (x) { return { s: x.s, n: x.n, ind: x.ind }; }).concat(r[1].map(function (x) { return { s: x.s, n: x.n, slug: x.slug, c: 1, ind: x.cat }; }));
        return hsList;
      });
    }
    function hsRender() {
      var qv = hs.value;
      hsLoad().then(function (list) {
        if (qv !== hs.value) return;
        var res = searchRank(qv, list); hsIdx = -1;
        if (!qv.trim()) { hsBox.hidden = true; return; }
        hsBox.innerHTML = res.length ? res.map(function (x, i) { return '<button role="option" data-i="' + i + '" data-hsym="' + esc(x.c.s) + '" data-hc="' + (x.c.c ? 1 : 0) + '"><span>' + (x.c.c ? '🪙' : '📈') + '</span><b>' + esc(x.c.s) + '</b><em>' + esc(x.c.n) + '</em><i>' + esc(x.c.ind || '') + '</i></button>'; }).join('') : '<p class="an-mute">' + T('Không tìm thấy', 'No results') + '</p>';
        hsBox.hidden = false;
      });
    }
    function hsOpen(btn) {
      hsBox.hidden = true; hs.value = ''; hs.blur();
      var sym = btn.getAttribute('data-hsym');
      if (btn.getAttribute('data-hc') === '1') { show('crypto'); setTimeout(function () { var i = main.querySelector('[data-f=q]'); if (i) { i.value = sym; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 0); }
      else { show('vn'); setTimeout(function () { var i = main.querySelector('[data-f=q]'); if (i) { i.value = sym; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 0); }
    }
    hs.addEventListener('focus', function () { hsLoad(); if (hs.value) hsRender(); }, { signal: signal });
    hs.addEventListener('input', function () { clearTimeout(hsT); hsT = setTimeout(hsRender, 80); }, { signal: signal });
    hs.addEventListener('blur', function () { hsHide = setTimeout(function () { hsBox.hidden = true; }, 150); }, { signal: signal });
    hs.addEventListener('keydown', function (e) {
      var items = hsBox.querySelectorAll('[data-hsym]');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); hsIdx = (hsIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach(function (b, i) { b.classList.toggle('on', i === hsIdx); }); }
      else if (e.key === 'Enter') { var b = items[hsIdx >= 0 ? hsIdx : 0]; if (b) { e.preventDefault(); hsOpen(b); } }
      else if (e.key === 'Escape') hs.blur();
    }, { signal: signal });
    hsBox.addEventListener('mousedown', function (e) { e.preventDefault(); }, { signal: signal });
    hsBox.addEventListener('click', function (e) { var b = e.target.closest('[data-hsym]'); if (b) { clearTimeout(hsHide); hsOpen(b); } }, { signal: signal });

    // initial view: URL wins, else remembered view, else VN screener when its data exists, else crypto
    var v0 = ctx.param('a_v') || ctx.store.get('view', null);
    if (v0) show(v0, true);
    else getJson(DATA + 'vn-stocks.json').then(function () { show('vn', true); }).catch(function () { show('crypto', true); });
    return function cleanup() { viewCleanup.splice(0).forEach(function (f) { try { f(); } catch (e) { /* ignore */ } }); closePop(); };
  }

  var cleanupFn = null;
  var def = {
    id: 'analysis',
    mount: function (el, ctx) { el.classList.add('an-host'); cleanupFn = mount(el, ctx); },
    unmount: function () { if (cleanupFn) cleanupFn(); cleanupFn = null; }
  };
  if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
  else (window.BCHubQueue = window.BCHubQueue || []).push(def);
})();
