/*! BackComTrader — gold price hub core (/vi/gia-vang, /en/gold-price).
 * Pure helpers shared by the page (assets/js/pages/gold.js) and Node (server tests, server/integrations/hub-gold.mjs via
 * loadCore('gold-core.js')): unit constants and conversion, world → VND/lượng, spread, number/time formatting, news filter,
 * table sorting, chart range filter. No DOM, no network. UMD: window.BCGoldCore in the browser, module.exports in Node.
 *
 * Units: 1 lượng (tael) = 10 chỉ = 37.5 g = 1.20565 troy oz; 1 troy oz = 31.1034768 g.
 * Domestic prices are integers in VND per lượng. World price is USD per troy ounce.
 */
(function (factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BCGoldCore = api;
})(function () {
  'use strict';

  var LUONG_G = 37.5;
  var CHI_PER_LUONG = 10;
  var OZ_G = 31.1034768;
  var OZ_PER_LUONG = 1.20565; // world VND/lượng = USD/oz × USD/VND × 1.20565 (the backend uses the same factor)
  var UNIT_G = { luong: LUONG_G, chi: LUONG_G / CHI_PER_LUONG, gram: 1, oz: OZ_G };
  var UNITS = ['luong', 'chi', 'gram', 'oz'];

  var num = function (v) { return typeof v === 'number' && isFinite(v); };

  // ---------- conversion ----------
  /** quantity in `from` unit → quantity in `to` unit (luong | chi | gram | oz) */
  function convertUnits(q, from, to) {
    if (!num(q) || !UNIT_G[from] || !UNIT_G[to]) return null;
    return q * UNIT_G[from] / UNIT_G[to];
  }
  /** price per lượng → price per `unit` */
  function pricePerUnit(perLuong, unit) {
    if (!num(perLuong) || !UNIT_G[unit]) return null;
    return perLuong * UNIT_G[unit] / LUONG_G;
  }
  /** VND value of q `unit` at a per-lượng price */
  function valueVnd(q, unit, perLuong) {
    var l = convertUnits(q, unit, 'luong');
    return l == null || !num(perLuong) ? null : l * perLuong;
  }
  /** world USD/oz → VND/lượng (rounded to the dong) */
  function worldVnd(usdPerOz, usdvnd) {
    if (!num(usdPerOz) || !num(usdvnd) || usdPerOz <= 0 || usdvnd <= 0) return null;
    return Math.round(usdPerOz * usdvnd * OZ_PER_LUONG);
  }
  /** domestic − world (both VND/lượng): { vnd, pct } (pct relative to the world price) */
  function spread(domestic, world) {
    if (!num(domestic) || !num(world) || world <= 0) return null;
    return { vnd: domestic - world, pct: (domestic - world) / world * 100 };
  }
  /**
   * Converter: amount in `from` (luong | chi | gram | oz | vnd | usd) at `perLuong` VND and `usdvnd` →
   * { luong, chi, gram, oz, vnd, usd } (null where a rate is missing).
   */
  function convertAll(amount, from, perLuong, usdvnd) {
    var out = { luong: null, chi: null, gram: null, oz: null, vnd: null, usd: null };
    if (!num(amount)) return out;
    var luong = null;
    if (UNIT_G[from]) luong = convertUnits(amount, from, 'luong');
    else if (from === 'vnd') luong = num(perLuong) && perLuong > 0 ? amount / perLuong : null;
    else if (from === 'usd') luong = num(perLuong) && perLuong > 0 && num(usdvnd) && usdvnd > 0 ? amount * usdvnd / perLuong : null;
    if (luong != null) UNITS.forEach(function (u) { out[u] = convertUnits(luong, 'luong', u); });
    out.vnd = from === 'vnd' ? amount : (luong != null && num(perLuong) ? luong * perLuong : null);
    out.usd = from === 'usd' ? amount : (out.vnd != null && num(usdvnd) && usdvnd > 0 ? out.vnd / usdvnd : null);
    return out;
  }

  // ---------- formatting ----------
  var nfCache = {};
  function nf(lang, min, max) {
    var k = lang + min + '-' + max;
    if (!nfCache[k]) nfCache[k] = new Intl.NumberFormat(lang !== 'vi' ? 'en-US' : 'vi-VN', { minimumFractionDigits: min, maximumFractionDigits: max });
    return nfCache[k];
  }
  var MINUS = '−';
  /** 137500000 → "137.500.000" (vi) / "137,500,000" (en) */
  function fmtInt(n, lang) { return num(n) ? nf(lang, 0, 0).format(Math.round(n)).replace('-', MINUS) : '—'; }
  /** fixed / max decimals */
  function fmtNum(n, lang, maxD, minD) { return num(n) ? nf(lang, minD == null ? 0 : minD, maxD == null ? 2 : maxD).format(n).replace('-', MINUS) : '—'; }
  function fmtUsd(n, lang, d) { d = d == null ? 2 : d; return num(n) ? nf(lang, d, d).format(n).replace('-', MINUS) : '—'; }
  /** signed change: "+500.000", "−200.000", "0" */
  function fmtChg(n, lang, d) {
    if (!num(n)) return '—';
    var s = d ? nf(lang, d, d).format(Math.abs(n)) : nf(lang, 0, 0).format(Math.round(Math.abs(n)));
    return (n > 0 ? '+' : n < 0 ? MINUS : '') + s;
  }
  function fmtPct(n, lang, d, signed) {
    if (!num(n)) return '—';
    d = d == null ? 1 : d;
    var s = nf(lang, d, d).format(Math.abs(n)) + '%';
    return (signed ? (n > 0 ? '+' : n < 0 ? MINUS : '') : (n < 0 ? MINUS : '')) + s;
  }
  /** compact VND: 137500000 → "137,5 tr" (vi) / "137.5M" (en); used on chart axes */
  function fmtCompactVnd(n, lang) {
    if (!num(n)) return '—';
    var a = Math.abs(n), sign = n < 0 ? MINUS : '';
    if (a >= 1e9) return sign + nf(lang, 0, 2).format(a / 1e9) + (lang !== 'vi' ? 'B' : ' tỷ');
    if (a >= 1e6) return sign + nf(lang, 0, 2).format(a / 1e6) + (lang !== 'vi' ? 'M' : ' tr');
    if (a >= 1e3) return sign + nf(lang, 0, 1).format(a / 1e3) + (lang !== 'vi' ? 'K' : ' ng');
    return sign + nf(lang, 0, 0).format(a);
  }
  var TZ = 'Asia/Ho_Chi_Minh';
  var dtfCache = {};
  function parts(sec) {
    if (!dtfCache.p) dtfCache.p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var o = {};
    dtfCache.p.formatToParts(new Date(sec * 1000)).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  /** unix seconds → "10:15 04/12/2026" (Vietnam time); opts.time / opts.date to drop a part */
  function fmtTime(sec, lang, opts) {
    if (!num(sec) || sec <= 0) return '—';
    var p = parts(sec), o = opts || {};
    var t = p.hour + ':' + p.minute, d = p.day + '/' + p.month + (o.year === false ? '' : '/' + p.year);
    if (o.date === false) return t;
    if (o.time === false) return d;
    return t + ' ' + d;
  }
  /** "YYYY-MM-DD" of a unix time in Vietnam */
  function vnDay(sec) { var p = parts(sec); return p.year + '-' + p.month + '-' + p.day; }
  /** relative time: "3 phút trước" / "3 min ago" */
  function ago(sec, nowMs, lang, X) { // X: strings of a translated language (page config "x" = ui-tools.json js.gold.*), vi / en stay inline
    if (!num(sec) || sec <= 0) return '';
    var s = Math.max(0, Math.round((nowMs == null ? Date.now() : nowMs) / 1000 - sec)), en = lang !== 'vi';
    if (X && X.ago) {
      var f = function (t, n) { return String(t).replace('{n}', n); };
      if (s < 60) return X.ago.now;
      if (s < 3600) return f(X.ago.min, Math.floor(s / 60));
      if (s < 86400) { var xh = Math.floor(s / 3600); return f(xh === 1 ? X.ago.hour1 : X.ago.hours, xh); }
      var xd = Math.floor(s / 86400); return f(xd === 1 ? X.ago.day1 : X.ago.days, xd);
    }
    if (s < 60) return en ? 'just now' : 'vừa xong';
    if (s < 3600) { var m = Math.floor(s / 60); return en ? m + ' min ago' : m + ' phút trước'; }
    if (s < 86400) { var h = Math.floor(s / 3600); return en ? h + (h === 1 ? ' hour ago' : ' hours ago') : h + ' giờ trước'; }
    var d = Math.floor(s / 86400); return en ? d + (d === 1 ? ' day ago' : ' days ago') : d + ' ngày trước';
  }
  /** parse a typed number: vi "2,5" / "1.000.000", en "2.5" / "1,000,000" */
  function parseNum(str, lang) {
    var s = String(str == null ? '' : str).replace(/[\s _]/g, '');
    if (!s) return null;
    if (lang !== 'vi') s = s.replace(/,/g, '');
    else if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.$/.test(s)) return null;
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  // ---------- labels ----------
  var REGIONS = {
    vi: { HCM: 'TP.HCM', HN: 'Hà Nội', DN: 'Đà Nẵng', MT: 'Miền Tây', TN: 'Tây Nguyên', DNB: 'Đông Nam Bộ', '': 'Toàn quốc' },
    en: { HCM: 'Ho Chi Minh City', HN: 'Hanoi', DN: 'Da Nang', MT: 'Mekong Delta', TN: 'Central Highlands', DNB: 'Southeast', '': 'Nationwide' },
  };
  function regionLabel(code, lang, fallback, X) {
    var t = REGIONS[lang !== 'vi' ? 'en' : 'vi'];
    var c = code == null ? '' : String(code);
    if (X && X.region) { var xr = c === '' ? X.region.all : X.region[c]; if (xr) return xr; }
    return Object.prototype.hasOwnProperty.call(t, c) ? t[c] : (fallback || c);
  }

  // ---------- news ----------
  // Gold-related headline: vàng / gold / XAU / SJC / kim loại quý / bullion / precious metal, as whole words;
  // a proper name ending in "Gold" (a real-estate project, a company) is not gold news.
  var GOLD_RE = /(^|[^\p{L}\p{N}])(vàng|gold|xau(?:usd)?|sjc|kim loại quý|bullion|precious metals?|nhẫn trơn)(?=$|[^\p{L}\p{N}])/iu;
  var NAME_GOLD_RE = /(^|\s)(?!(?:Why|How|The|Spot|Buy|Sell|And|Is|As|For|On|In|Of|Than|Says?|Silver|Bitcoin)\s)\p{Lu}\p{Ll}+ Gold(?=\s*$|\s*[,;:)–—-])/u;
  function isGoldNews(title) {
    var t = String(title || '');
    if (!GOLD_RE.test(t)) return false;
    if (NAME_GOLD_RE.test(t) && !/(vàng|xau|sjc|bullion|precious|kim loại quý)/i.test(t)) return false;
    return true;
  }
  function goldNews(items, max) {
    var out = [];
    (items || []).forEach(function (it) { if (it && it.title && /^https?:\/\//.test(it.url || '') && isGoldNews(it.title)) out.push(it); });
    out.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    var seen = {}, res = [];
    for (var i = 0; i < out.length && res.length < (max || 8); i++) {
      var k = String(out[i].title).toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
      if (seen[k]) continue;
      seen[k] = 1; res.push(out[i]);
    }
    return res;
  }

  // ---------- config ----------
  var TG_DEFAULT = 'https://t.me/backcomtrader_vn';
  /** only https://t.me/<path> links are accepted; anything else → the default group */
  function telegramUrl(u, fallback) {
    var s = String(u == null ? '' : u).trim();
    return /^https:\/\/t\.me\/[A-Za-z0-9_][A-Za-z0-9_+\-\/]*(\?[A-Za-z0-9_=&\-]*)?$/.test(s) ? s : (fallback || TG_DEFAULT);
  }

  // ---------- table ----------
  /** sort rows by key (product | region | buy | sell | chg) asc/desc; nulls always last; stable */
  function sortRows(rows, key, dir, lang) {
    var d = dir === 'desc' ? -1 : 1;
    var val = function (r) {
      if (key === 'chg') return num(r.chgSell) ? r.chgSell : (num(r.chgBuy) ? r.chgBuy : null);
      if (key === 'region') return regionLabel(r.region, lang, r.regionName);
      return r[key];
    };
    return (rows || []).map(function (r, i) { return { r: r, i: i, v: val(r) }; }).sort(function (a, b) {
      var an = a.v == null || a.v === '', bn = b.v == null || b.v === '';
      if (an && bn) return a.i - b.i;
      if (an) return 1;
      if (bn) return -1;
      var c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), lang !== 'vi' ? 'en' : 'vi');
      return c ? c * d : a.i - b.i;
    }).map(function (x) { return x.r; });
  }

  // ---------- history ----------
  var RANGE_DAYS = { '7D': 7, '1M': 31, '3M': 92, '1Y': 366, 'ALL': 0 };
  /** keep the rows ([ 'YYYY-MM-DD', … ]) of the last `range` counted back from the newest row */
  function sliceRange(days, range) {
    var n = RANGE_DAYS[range];
    if (!days || !days.length || !n) return days || [];
    var last = Date.parse(days[days.length - 1][0] + 'T00:00:00Z');
    var from = last - (n - 1) * 86400000;
    return days.filter(function (r) { return Date.parse(r[0] + 'T00:00:00Z') >= from; });
  }
  /** world-xau row [d, o, h, l, c, usdvnd, vndPerLuong] → VND/lượng (stored value, else computed) */
  function worldRowVnd(row) {
    if (!row) return null;
    if (num(row[6])) return row[6];
    return worldVnd(row[4], row[5]);
  }

  return {
    LUONG_G: LUONG_G, CHI_PER_LUONG: CHI_PER_LUONG, OZ_G: OZ_G, OZ_PER_LUONG: OZ_PER_LUONG, UNIT_G: UNIT_G, UNITS: UNITS, TZ: TZ,
    TG_DEFAULT: TG_DEFAULT, RANGE_DAYS: RANGE_DAYS, REGIONS: REGIONS,
    convertUnits: convertUnits, pricePerUnit: pricePerUnit, valueVnd: valueVnd, worldVnd: worldVnd, spread: spread, convertAll: convertAll,
    fmtInt: fmtInt, fmtNum: fmtNum, fmtUsd: fmtUsd, fmtChg: fmtChg, fmtPct: fmtPct, fmtCompactVnd: fmtCompactVnd, fmtTime: fmtTime, vnDay: vnDay, ago: ago, parseNum: parseNum,
    regionLabel: regionLabel, isGoldNews: isGoldNews, goldNews: goldNews, telegramUrl: telegramUrl, sortRows: sortRows, sliceRange: sliceRange, worldRowVnd: worldRowVnd,
  };
});
