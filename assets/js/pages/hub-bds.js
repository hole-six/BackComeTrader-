/*! BackComTrader chart hub — "Khác → BĐS / Real estate" tab (module id "bds").
 * Behaviour rebuilt from docs/research/rea/turtle-hub/analysis-news-bds/LEDGER.md (HUB-analysis-news-bds-77…94, 99);
 * no third-party code, text or data. Views (URL param b_v): map (national map + district screener) · trend ·
 * prov-<slug> (province) · dist-<slug> (district).
 * The map is our own tile map of Vietnam's 34 provinces (after the 2025 merger) with the Hoàng Sa and Trường Sa
 * archipelagos labelled as Vietnamese territory. Everything reads our own static JSON, written nightly by the server job
 * server/integrations/hub-bds.mjs (aggregated public asking prices; contract src/api/hub.md):
 *   /data/bds/summary.json · /data/bds/districts.json · /data/bds/trend/<region>.json · /data/bds/province/<slug>.json
 * Without it the map shows grey tiles with the legend and an honest notice.
 */
(function () {
  'use strict';

  // =============================== pure core ===============================
  var CATS = ['dat', 'nha-rieng', 'chung-cu'];
  var THRESH = { dat: [15, 30, 50, 80, 130], 'nha-rieng': [20, 40, 70, 110, 170], 'chung-cu': [18, 28, 42, 60, 85] };
  var AREA = { 'chung-cu': 65, 'nha-rieng': 55 };
  function bucket(v, cat) {
    if (v == null || !isFinite(v)) return -1;
    var t = THRESH[cat] || THRESH.dat;
    for (var i = 0; i < t.length; i++) if (v < t[i]) return i;
    return 5;
  }
  function legendLabels(br, fmt) {
    var f = fmt || String;
    return ['<' + f(br[0])].concat(br.slice(0, 4).map(function (b, i) { return f(b) + '–' + f(br[i + 1]); }), ['>' + f(br[4]), '—']);
  }
  function legend(cat) { return legendLabels(THRESH[cat] || THRESH.dat); }
  function provBreaks(values) {
    var s = values.filter(function (v) { return v != null && isFinite(v); }).sort(function (a, b) { return a - b; }), n = s.length;
    if (n < 2) return null;
    var out = [];
    for (var i = 1; i <= 5; i++) {
      var v = s[Math.min(n - 1, Math.floor(i / 6 * n))];
      if (out.length && v <= out[out.length - 1]) v = Math.round((out[out.length - 1] + 0.1) * 10) / 10;
      out.push(v);
    }
    return out;
  }
  function bucketBy(v, br) { if (v == null || !br) return -1; for (var i = 0; i < br.length; i++) if (v < br[i]) return i; return 5; }
  function nice(v) { return v >= 100 ? Math.round(v / 5) * 5 : v >= 20 ? Math.round(v) : Math.round(v * 10) / 10; }
  function spanYears(series) {
    var best = 0;
    series.forEach(function (s) {
      var a = s[0], b = s[1]; if (!a || !b) return;
      var y = (+b.slice(0, 4) - +a.slice(0, 4)) + (+b.slice(5, 7) - +a.slice(5, 7)) / 12;
      if (y > best) best = y;
    });
    return Math.max(1, Math.round(best));
  }
  function trendCh(first, last) { return first > 0 && last != null ? Math.round((last / first - 1) * 1000) / 10 : null; }
  function grossYield(rentPerMonth, pricePerM2, cat, area) {
    var a = area || AREA[cat]; if (!a || !rentPerMonth || !pricePerM2) return null;
    return Math.round(rentPerMonth * 12 / (pricePerM2 * a) * 10000) / 100;
  }
  function inRange(v, lo, hi) { if (lo == null && hi == null) return true; if (v == null) return false; return (lo == null || v >= lo) && (hi == null || v <= hi); }
  function sortRows(rows, key, dir) {
    var m = dir === 'asc' ? 1 : -1;
    return rows.slice().sort(function (x, y) {
      var a = x[key], b = y[key];
      if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
      return m * (typeof a === 'string' ? a.localeCompare(b, 'vi') : a - b);
    });
  }
  // HUB-92 quarterly resample of [date, median, min, max, n] points: mean of medians, min of mins, max of maxes, sum of n
  function quarterly(points) {
    var out = [], idx = {};
    (points || []).forEach(function (p) {
      var y = +String(p[0]).slice(0, 4), q = Math.floor((+String(p[0]).slice(5, 7) - 1) / 3), k = y + 'Q' + q, b = idx[k];
      if (!b) { b = idx[k] = { d: y + '-' + ('0' + (q * 3 + 1)).slice(-2) + '-01', s: 0, c: 0, lo: null, hi: null, n: 0 }; out.push(b); }
      if (p[1] != null) { b.s += +p[1]; b.c++; }
      if (p[2] != null) b.lo = b.lo == null ? +p[2] : Math.min(b.lo, +p[2]);
      if (p[3] != null) b.hi = b.hi == null ? +p[3] : Math.max(b.hi, +p[3]);
      b.n += +(p[4] || 0);
    });
    return out.filter(function (b) { return b.c; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).map(function (b) { return [b.d, Math.round(b.s / b.c * 10) / 10, b.lo, b.hi, b.n]; });
  }
  var CORE = { quarterly: quarterly, CATS: CATS, THRESH: THRESH, bucket: bucket, legend: legend, legendLabels: legendLabels, provBreaks: provBreaks, bucketBy: bucketBy, nice: nice, spanYears: spanYears, trendCh: trendCh, grossYield: grossYield, inRange: inRange, sortRows: sortRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
  if (typeof window === 'undefined') return;
  window.BCHubBdsCore = CORE;

  // =============================== UI ===============================
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var DATA = '/data/bds/';
  // our tile map: [slug, name, short, col, row]
  var PROV = [
    ['lai-chau', 'Lai Châu', 'LCu', 1, 0], ['lao-cai', 'Lào Cai', 'LCa', 2, 0], ['tuyen-quang', 'Tuyên Quang', 'TQ', 3, 0], ['cao-bang', 'Cao Bằng', 'CB', 4, 0],
    ['dien-bien', 'Điện Biên', 'ĐB', 0, 1], ['son-la', 'Sơn La', 'SL', 1, 1], ['phu-tho', 'Phú Thọ', 'PT', 2, 1], ['thai-nguyen', 'Thái Nguyên', 'TN', 3, 1], ['lang-son', 'Lạng Sơn', 'LS', 4, 1],
    ['ha-noi', 'Hà Nội', 'HN', 2, 2], ['bac-ninh', 'Bắc Ninh', 'BN', 3, 2], ['quang-ninh', 'Quảng Ninh', 'QNi', 4, 2],
    ['ninh-binh', 'Ninh Bình', 'NB', 2, 3], ['hung-yen', 'Hưng Yên', 'HY', 3, 3], ['hai-phong', 'Hải Phòng', 'HP', 4, 3],
    ['thanh-hoa', 'Thanh Hóa', 'TH', 2, 4], ['nghe-an', 'Nghệ An', 'NA', 2, 5], ['ha-tinh', 'Hà Tĩnh', 'HT', 3, 6], ['quang-tri', 'Quảng Trị', 'QT', 3, 7],
    ['hue', 'Huế', 'Huế', 4, 8], ['da-nang', 'Đà Nẵng', 'ĐN', 4, 9], ['quang-ngai', 'Quảng Ngãi', 'QNg', 4, 10], ['gia-lai', 'Gia Lai', 'GL', 4, 11],
    ['dak-lak', 'Đắk Lắk', 'ĐL', 4, 12], ['lam-dong', 'Lâm Đồng', 'LĐ', 3, 13], ['khanh-hoa', 'Khánh Hòa', 'KH', 4, 13],
    ['tay-ninh', 'Tây Ninh', 'TNi', 1, 14], ['tp-hcm', 'TP.HCM', 'HCM', 2, 14], ['dong-nai', 'Đồng Nai', 'ĐNa', 3, 14],
    ['an-giang', 'An Giang', 'AG', 0, 15], ['dong-thap', 'Đồng Tháp', 'ĐT', 1, 15], ['vinh-long', 'Vĩnh Long', 'VL', 2, 15],
    ['ca-mau', 'Cà Mau', 'CM', 0, 16], ['can-tho', 'Cần Thơ', 'CT', 1, 16]
  ];
  var PAL = ['#2fbf71', '#8fd14f', '#ffc72c', '#ff9f1a', '#ff6a3d', '#e5383b'];
  var LINE_PAL = ['#FFC72C', '#6CB4FF', '#33D17A', '#FF5F57', '#a78bfa', '#FF9F1A', '#4dd0e1', '#f06292', '#9BD65A', '#ba68c8', '#ffd457', '#4fc3f7', '#81c784', '#e57373', '#90a4ae', '#ffb74d', '#7986cb'];

  function mount(el, ctx) {
    var L = ctx.lang === 'en' ? 'en' : 'vi', T = function (vi, en) { return L === 'en' ? en : vi; }, signal = ctx.signal;
    var NF = L === 'en' ? 'en-US' : 'vi-VN', nf1 = new Intl.NumberFormat(NF, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    function f1(v) { return v == null || !isFinite(v) ? '—' : nf1.format(v); }
    var CATN = { dat: T('Đất', 'Land'), 'nha-rieng': T('Nhà riêng', 'House'), 'chung-cu': T('Chung cư', 'Apartment') };
    var cache = {};
    function getJson(url) {
      if (cache[url]) return cache[url];
      var p = fetch(url, { signal: signal, headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); });
      cache[url] = p; p.catch(function () { delete cache[url]; }); return p;
    }
    el.innerHTML = '<div class="bd"><nav class="bd-bar"><span class="bd-brand"><svg viewBox="0 0 24 24"><path d="M3 21V9l6-4v16M9 21V3l12 6v12M13 11h4M13 15h4"/></svg>' + T('Bất động sản', 'Real estate') + '</span>' +
      '<span class="bd-links"><a href="#" data-v="map">🗺 ' + T('Toàn quốc', 'Country') + '</a><a href="#" data-v="trend">📈 ' + T('Xu hướng', 'Trends') + '</a></span></nav><main class="bd-main" data-main></main>' +
      '<p class="bd-foot">' + T('Giá rao bán (giá chào), không phải giá giao dịch. Chỉ để tham khảo.', 'Asking prices, not transaction prices. Reference only.') + '</p><div class="bd-tip" hidden></div></div>';
    var root = el.firstChild, main = root.querySelector('[data-main]'), tip = root.querySelector('.bd-tip'), cleanups = [];
    function onCleanup(f) { cleanups.push(f); }
    function go(v, initial) {
      cleanups.splice(0).forEach(function (f) { f(); });
      if (!initial) ctx.setParam('b_v', v === 'map' ? null : v);
      root.querySelectorAll('[data-v]').forEach(function (a) { var on = a.getAttribute('data-v') === v || (v !== 'trend' && a.getAttribute('data-v') === 'map'); a.classList.toggle('on', on); });
      var fresh = main.cloneNode(false); main.replaceWith(fresh); main = fresh;  // drop the previous view's listeners
      main.scrollTop = 0; tip.hidden = true;
      if (v === 'trend') viewTrend();
      else if (/^prov-/.test(v)) viewProv(v.slice(5));
      else if (/^dist-/.test(v)) viewDist(v.slice(5));
      else viewMap();
    }
    root.addEventListener('click', function (e) { var a = e.target.closest('[data-v]'); if (a) { e.preventDefault(); go(a.getAttribute('data-v')); } }, { signal: signal });
    function showTip(e, html, flipAt) {
      tip.innerHTML = html; tip.hidden = false;
      var pr = root.getBoundingClientRect(), x = e.clientX - pr.left + 12, y = e.clientY - pr.top + 12;
      if (e.clientX > window.innerWidth - (flipAt || 150)) x = e.clientX - pr.left - tip.offsetWidth - 12;
      tip.style.left = Math.max(4, x) + 'px'; tip.style.top = y + 'px';
    }
    function legendHtml(labels, caption) {
      return '<div class="bd-leg"><div class="bd-sw">' + labels.map(function (lb, i) { return '<span><i style="background:' + (i < 6 ? PAL[i] : 'var(--color-inert)') + '"></i>' + esc(lb) + '</span>'; }).join('') + '</div><small>' + esc(caption) + '</small></div>';
    }
    function catBtns(active, avail) {
      return '<div class="bd-cats">' + CATS.map(function (c) { var dis = avail && !avail[c]; return '<button data-cat="' + c + '"' + (c === active ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + (dis ? ' disabled' : '') + '>' + CATN[c] + (dis ? ' —' : '') + '</button>'; }).join('') + '</div>';
    }
    function emptyNote() {
      return '<div class="bd-empty"><img src="/assets/img/icons3d/bc-empty-state.webp" alt="" width="64" height="64" loading="lazy" onerror="this.remove()"><p>' + T('Chưa đủ tin rao để tính giá cho mục này. Số liệu (giá rao công khai, tổng hợp theo quận/huyện) được cập nhật mỗi đêm.', 'Not enough listings to price this yet. The figures (public asking prices, aggregated by district) are updated every night.') + '</p></div>';
    }

    // ---------- national map + screener ----------
    function viewMap() {
      var cat = 'dat';
      main.innerHTML = '<section class="bd-card bd-mapc"><h2>' + T('Hồ sơ tỉnh/thành (34)', 'Province profiles (34)') + '</h2><p class="bd-mute">' + T('Màu theo giá rao trung vị của các quận/huyện; bấm một tỉnh để xem hồ sơ.', 'Coloured by the median asking price of its districts; click a province for its profile.') + '</p>' +
        '<div data-cats></div><div class="bd-map" data-map></div><div data-leg></div><div data-note></div></section>' +
        '<p class="bd-center"><a href="#" class="bd-btn" data-v="trend">📈 ' + T('Biểu đồ xu hướng giá theo thời gian (so sánh tỉnh và quận)', 'Price trends over time (compare provinces and districts)') + '</a></p>' +
        '<h2 class="bd-h2">' + T('Bảng giá rao theo quận/huyện', 'Asking prices by district') + '</h2><div data-scr></div>';
      var summary = null;
      function drawMap() {
        main.querySelector('[data-cats]').innerHTML = catBtns(cat);
        var by = {}; ((summary && summary.provinces) || []).forEach(function (p) { by[p.slug] = p; });
        var S = 34, G = 4, W = 8 * (S + G), H = 17 * (S + G) + 4;
        var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + T('Bản đồ giá rao theo tỉnh', 'Asking-price map by province') + '">';
        PROV.forEach(function (p) {
          var d = by[p[0]], v = d && d.price ? d.price[cat] : null, b = bucket(v, cat), x = p[3] * (S + G), y = p[4] * (S + G);
          svg += '<g class="bd-pv" data-slug="' + p[0] + '" tabindex="0" role="button" aria-label="' + esc(p[1]) + '"><rect x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" rx="6" style="fill:' + (b < 0 ? 'var(--color-inert)' : PAL[b]) + '"/><text x="' + (x + S / 2) + '" y="' + (y + S / 2 + 4) + '" text-anchor="middle">' + esc(p[2]) + '</text></g>';
        });
        [[T('Q.Đ. Hoàng Sa', 'Paracel Is.'), 5.6, 7.6], [T('Q.Đ. Trường Sa', 'Spratly Is.'), 5.6, 13.6]].forEach(function (a) {
          var x = a[1] * (S + G), y = a[2] * (S + G);
          svg += '<g class="bd-arch"><rect x="' + x + '" y="' + y + '" width="' + (2.3 * (S + G)) + '" height="' + (1.3 * (S + G)) + '" rx="6"/><text x="' + (x + 1.15 * (S + G)) + '" y="' + (y + 20) + '" text-anchor="middle">' + esc(a[0]) + '</text><text x="' + (x + 1.15 * (S + G)) + '" y="' + (y + 34) + '" text-anchor="middle">(' + T('Việt Nam', 'Vietnam') + ')</text></g>';
        });
        main.querySelector('[data-map]').innerHTML = svg + '</svg>';
        main.querySelector('[data-leg]').innerHTML = legendHtml(legend(cat), T('tr/m² (giá rao, trung vị các quận)', 'million VND/m² (asking, median of districts)'));
        main.querySelector('[data-note]').innerHTML = summary ? '' : emptyNote();
      }
      var mapEl;
      main.addEventListener('click', function (e) {
        var c = e.target.closest('[data-cat]'); if (c && c.closest('.bd-mapc')) { cat = c.getAttribute('data-cat'); drawMap(); return; }
        var g = e.target.closest('.bd-pv'); if (g) go('prov-' + g.getAttribute('data-slug'));
      });
      main.addEventListener('keydown', function (e) { var g = e.target.closest('.bd-pv'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go('prov-' + g.getAttribute('data-slug')); } });
      main.addEventListener('mousemove', function (e) {
        var g = e.target.closest('.bd-pv'); if (!g) { tip.hidden = true; return; }
        var p = PROV.find(function (x) { return x[0] === g.getAttribute('data-slug'); }), d = summary && (summary.provinces || []).find(function (x) { return x.slug === p[0]; });
        var v = d && d.price ? d.price[cat] : null, n = d && d.cnt ? d.cnt[cat] : 0, html = '<b>' + esc(p[1]) + '</b><br>';
        if (v != null) html += f1(v) + ' tr/m² · ' + n + T(' quận/huyện', ' districts') + (n < 2 ? ' · ' + T('mẫu mỏng', 'thin sample') : '');
        else if (d && d.has) html += T('chưa có giá loại này', 'no price for this type');
        else html += T('chưa có dữ liệu giá', 'no price data');
        showTip(e, html, 150);
      });
      main.addEventListener('mouseleave', function () { tip.hidden = true; });
      drawMap();
      getJson(DATA + 'summary.json').then(function (j) { summary = j; drawMap(); }).catch(function () {});
      screener(main.querySelector('[data-scr]'));
    }
    function screener(box) {
      var sort = { key: 'p', dir: 'desc' }, rows = [];
      box.innerHTML = '<div class="bd-grid"><details class="bd-side" open><summary>' + T('Bộ lọc', 'Filters') + ' ▾</summary><div class="bd-side-in"><button class="bd-btn bd-btn-block" data-reset>↺ ' + T('Xóa bộ lọc', 'Clear filters') + '</button>' +
        '<h4>' + T('Tìm khu vực', 'Area') + '</h4><input type="search" data-f="q" placeholder="' + T('Cầu Giấy, Hải Châu…', 'District or province…') + '">' +
        '<h4>' + T('Loại hình', 'Type') + '</h4>' + CATS.map(function (c) { return '<label class="bd-chk"><input type="checkbox" data-c="' + c + '"> ' + CATN[c] + '</label>'; }).join('') +
        '<h4>' + T('Tỉnh/thành', 'Province') + '</h4><select multiple size="6" data-prov></select>' +
        [['p', T('Giá (tr/m²)', 'Price (m VND/m²)')], ['cagr', T('Tăng giá (%/năm)', 'Growth (%/yr)')], ['y', T('Lợi suất cho thuê (%)', 'Rental yield (%)')]].map(function (r) { return '<h4>' + r[1] + '</h4><div class="bd-rg"><input type="number" step="any" data-n="' + r[0] + '_min" placeholder="' + T('từ', 'from') + '"><input type="number" step="any" data-n="' + r[0] + '_max" placeholder="' + T('đến', 'to') + '"></div>'; }).join('') +
        '<p class="bd-mute">' + T('Lợi suất gộp ước tính = tiền thuê × 12 ÷ (giá/m² × diện tích điển hình: chung cư 65 m², nhà 55 m²), trước chi phí.', 'Estimated gross yield = rent × 12 ÷ (price/m² × typical area: apartment 65 m², house 55 m²), before costs.') + '</p></div></details>' +
        '<section class="bd-res"><div class="bd-rbar"><b data-count>…</b></div><div class="bd-twrap"><table class="bd-t"><thead><tr>' +
        [['district', T('Quận/huyện', 'District')], ['province', T('Tỉnh/thành', 'Province')], ['catLabel', T('Loại', 'Type')], ['p', T('Giá (tr/m²)', 'Price (m/m²)'), 1], ['cagr', T('Tăng giá (%/năm)', 'Growth (%/yr)'), 1], ['y', T('Lợi suất (%)', 'Yield (%)'), 1], ['verdict', T('Định giá tương đối', 'Relative value')]]
          .map(function (c) { return '<th data-sort="' + c[0] + '"' + (c[2] ? ' class="r"' : '') + '>' + c[1] + '<i></i></th>'; }).join('') + '</tr></thead><tbody data-tb></tbody></table></div></section></div>';
      if (window.innerWidth <= 720) box.querySelector('.bd-side').open = false;
      var tb = box.querySelector('[data-tb]'), provSel = box.querySelector('[data-prov]');
      var VERD = { cheap: ['🟢', T('Thuê hỗ trợ giá', 'Rent supports the price')], fair: ['🟡', T('Cân bằng', 'Balanced')], rich: ['🔴', T('Kỳ vọng cao', 'High expectations')] };
      function nv(k) { var i = box.querySelector('[data-n="' + k + '"]'); return i && i.value !== '' ? +i.value : null; }
      function sp() {
        var s = new URLSearchParams(), q = box.querySelector('[data-f=q]').value.trim();
        if (q) s.set('q', q);
        var cats = [].slice.call(box.querySelectorAll('[data-c]:checked')).map(function (x) { return x.getAttribute('data-c'); }); if (cats.length) s.set('cat', cats.join(','));
        var pv = [].slice.call(provSel.selectedOptions).map(function (o) { return o.value; }); if (pv.length) s.set('prov', pv.join(','));
        box.querySelectorAll('[data-n]').forEach(function (i) { if (i.value !== '') s.set(i.getAttribute('data-n'), i.value); });
        s.set('sort', sort.key + '_' + sort.dir); return s;
      }
      function apply() {
        var q = box.querySelector('[data-f=q]').value.trim().toLowerCase(), cats = [].slice.call(box.querySelectorAll('[data-c]:checked')).map(function (x) { return x.getAttribute('data-c'); }), pv = [].slice.call(provSel.selectedOptions).map(function (o) { return o.value; });
        var out = rows.filter(function (r) {
          if (q && (r.district + ' ' + r.province).toLowerCase().indexOf(q) < 0) return false;
          if (cats.length && cats.indexOf(r.cat) < 0) return false;
          if (pv.length && pv.indexOf(r.provinceSlug) < 0) return false;
          return inRange(r.p, nv('p_min'), nv('p_max')) && inRange(r.cagr, nv('cagr_min'), nv('cagr_max')) && inRange(r.y, nv('y_min'), nv('y_max'));
        });
        out = sortRows(out, sort.key, sort.dir);
        box.querySelector('[data-count]').textContent = new Intl.NumberFormat(NF).format(out.length) + T(' chuỗi', ' series');
        // 467 light rows (7 short cells): rendered whole up to 600 rows — measured on a 4× throttled phone, windowing this
        // table scrolled worse (32 vs 57 fps) and opened no faster; BCHub.vrows takes over if the list grows past that
        scrOut = out;
        if (!vb) { var V = window.BCHub && window.BCHub.vrows; vb = V ? V(tb, { cols: 7, rowH: 30, threshold: 600, html: function (i) { return rowHtml(scrOut[i]); } }) : { update: function (n) { tb.innerHTML = scrOut.slice(0, n).map(rowHtml).join(''); }, destroy: function () {} }; onCleanup(function () { vb.destroy(); }); }
        vb.update(out.length);
        if (!out.length) tb.innerHTML = '<tr><td colspan="7" class="bd-none">' + (rows.length ? T('Không có khu vực nào thỏa tiêu chí.', 'No area matches.') : emptyNote()) + '</td></tr>';
        box.querySelectorAll('th[data-sort]').forEach(function (th) { var on = th.getAttribute('data-sort') === sort.key; th.classList.toggle('on', on); th.querySelector('i').textContent = on ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''; });
        var cur = new URLSearchParams(location.search), drop = []; cur.forEach(function (v, k) { if (/^b_s_/.test(k)) drop.push(k); }); drop.forEach(function (k) { ctx.setParam(k, null); });
        sp().forEach(function (v, k) { ctx.setParam('b_s_' + k, v); });
      }
      var scrOut = [], vb = null;
      function rowHtml(r) {
          var v = VERD[r.verdict];
          return '<tr><td><a href="#" class="bd-acc" data-v="dist-' + esc(r.slug) + '">' + esc(r.district) + '</a></td><td>' + esc(r.province) + '</td><td><a href="#" class="bd-chip" data-catlink="' + esc(r.cat) + '">' + esc(CATN[r.cat] || r.catLabel) + '</a></td><td class="r">' + f1(r.p) + '</td><td class="r ' + (r.cagr == null ? '' : r.cagr >= 0 ? 'up' : 'dn') + '">' + (r.cagr == null ? '—' : (r.cagr >= 0 ? '+' : '') + f1(r.cagr)) + '</td><td class="r">' + f1(r.y) + '</td><td>' + (v ? '<span class="bd-v bd-v-' + r.verdict + '">' + v[0] + ' ' + v[1] + '</span>' : '—') + '</td></tr>';
      }
      var applyT = 0; // text filters: 150 ms after the last keystroke once the list is long
      box.addEventListener('input', function (e) { if (!e.target.closest('.bd-side')) return; clearTimeout(applyT); if (rows.length > 300 && e.target.tagName === 'INPUT' && /^(text|search|number)$/.test(e.target.type)) applyT = setTimeout(apply, 150); else apply(); });
      box.addEventListener('change', function (e) { var t = e.target; if (t.closest('.bd-side') && !(t.tagName === 'INPUT' && /^(text|search|number)$/.test(t.type))) apply(); });
      box.addEventListener('click', function (e) {
        var th = e.target.closest('th[data-sort]'); if (th) { var k = th.getAttribute('data-sort'); sort = sort.key === k ? { key: k, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' }; apply(); return; }
        if (e.target.closest('[data-reset]')) { box.querySelectorAll('.bd-side input').forEach(function (i) { if (i.type === 'checkbox') i.checked = false; else i.value = ''; }); [].forEach.call(provSel.options, function (o) { o.selected = false; }); sort = { key: 'p', dir: 'desc' }; apply(); return; }
        var cl = e.target.closest('[data-catlink]'); if (cl) { e.preventDefault(); var c = cl.getAttribute('data-catlink'), boxes = box.querySelectorAll('[data-c]'), sel = [].slice.call(box.querySelectorAll('[data-c]:checked')).map(function (x) { return x.getAttribute('data-c'); }), only = sel.length === 1 && sel[0] === c; boxes.forEach(function (b) { b.checked = !only && b.getAttribute('data-c') === c; }); apply(); }
      });
      getJson(DATA + 'districts.json').then(function (j) {
        rows = (j.rows || j).map(function (r) { return { slug: r.slug, district: r.district, province: r.province, provinceSlug: r.province_slug, cat: r.cat, catLabel: r.cat_label, p: r.price, cagr: r.cagr, span: r.span, n: r.listings, y: r.yield, z: r.yield_z, verdict: r.verdict }; });
        var pv = {}; rows.forEach(function (r) { pv[r.provinceSlug] = r.province; });
        provSel.innerHTML = Object.keys(pv).sort(function (a, b) { return pv[a].localeCompare(pv[b], 'vi'); }).map(function (k) { return '<option value="' + esc(k) + '">' + esc(pv[k]) + '</option>'; }).join('');
        var s = new URLSearchParams(); new URLSearchParams(location.search).forEach(function (v, k) { if (/^b_s_/.test(k)) s.set(k.slice(4), v); });
        if (s.get('q')) box.querySelector('[data-f=q]').value = s.get('q');
        (s.get('cat') || '').split(',').forEach(function (c) { var b = box.querySelector('[data-c="' + c + '"]'); if (b) b.checked = true; });
        var ps = (s.get('prov') || '').split(','); [].forEach.call(provSel.options, function (o) { o.selected = ps.indexOf(o.value) >= 0; });
        box.querySelectorAll('[data-n]').forEach(function (i) { var v = s.get(i.getAttribute('data-n')); if (v != null) i.value = v; });
        var so = (s.get('sort') || '').match(/^(.+)_(asc|desc)$/); if (so) sort = { key: so[1], dir: so[2] };
        apply();
      }).catch(function () { rows = []; apply(); });
    }

    // ---------- trend page (HUB-87…89) ----------
    function viewTrend() {
      main.innerHTML = '<section class="bd-trend"><h1>' + T('Xu hướng giá rao theo thời gian', 'Asking-price trends over time') + '</h1><p class="bd-mute" data-sub></p>' +
        '<div class="bd-tbar"><div class="bd-dd"><button class="bd-ddb" data-ddb aria-haspopup="listbox" aria-expanded="false"></button><div class="bd-ddp" role="listbox" hidden></div></div><div data-tcats></div></div>' +
        '<section class="bd-card"><div class="bd-tchart" data-chart></div><p class="bd-mute">' + T('Bấm chú giải để ẩn/hiện một đường.', 'Click a legend entry to hide/show a line.') + '</p></section>' +
        '<section class="bd-card"><h3 data-ttitle></h3><div class="bd-tscroll"><table class="bd-t" data-ttable></table></div></section></section>';
      var region = ctx.param('b_r') || 'vn', cat = 'chung-cu', regions = null, data = null, hidden = {};
      var ddb = main.querySelector('[data-ddb]'), ddp = main.querySelector('.bd-ddp');
      function regionName(k) { if (k === 'vn') return '🇻🇳 ' + T('Toàn quốc', 'Whole country'); var r = (regions || []).find(function (x) { return x.slug === k; }); return r ? r.name + ' (' + r.n + ')' : k; }
      function drawDd() {
        ddb.textContent = regionName(region) + ' ▾';
        ddp.innerHTML = '<button role="option" data-r="vn"' + (region === 'vn' ? ' aria-selected="true" class="on"' : '') + '>' + regionName('vn') + '</button><div class="bd-sep">──── ' + T('theo tỉnh', 'by province') + ' ────</div>' +
          (regions || []).map(function (r) { return '<button role="option" data-r="' + esc(r.slug) + '"' + (r.slug === region ? ' aria-selected="true" class="on"' : '') + '>' + esc(r.name) + ' (' + r.n + ')</button>'; }).join('');
      }
      function openDd(o) { ddp.hidden = !o; ddb.setAttribute('aria-expanded', String(o)); if (o) { var s = ddp.querySelector('.on'); if (s) s.scrollIntoView({ block: 'nearest' }); } }
      ddb.addEventListener('click', function () { openDd(ddp.hidden); });
      ddp.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (!b) return; region = b.getAttribute('data-r'); ctx.setParam('b_r', region === 'vn' ? null : region); openDd(false); load(); });
      var outside = function (e) { if (!e.target.closest('.bd-dd')) openDd(false); }, esck = function (e) { if (e.key === 'Escape') openDd(false); };
      document.addEventListener('click', outside); root.addEventListener('keydown', esck); var offK = typeof ctx.onKey === 'function' ? ctx.onKey(esck) : null;
      onCleanup(function () { document.removeEventListener('click', outside); root.removeEventListener('keydown', esck); if (typeof offK === 'function') offK(); });
      main.querySelector('[data-tcats]').addEventListener('click', function (e) { var b = e.target.closest('[data-cat]'); if (!b || b.disabled) return; cat = b.getAttribute('data-cat'); hidden = {}; draw(); });
      function load() {
        drawDd();
        getJson(DATA + 'trend/' + region + '.json').then(function (j) { data = j; draw(); }).catch(function () { data = null; draw(); });
      }
      function draw() {
        var series = data ? (data.series || []) : [], avail = {}; series.forEach(function (s) { avail[s.cat] = 1; });
        if (data && !avail[cat]) cat = CATS.find(function (c) { return avail[c]; }) || cat;
        main.querySelector('[data-tcats]').innerHTML = catBtns(cat, data ? avail : null);
        main.querySelector('[data-sub]').textContent = data ? (data.note || '') + (data.as_of ? ' · ' + T('cập nhật ', 'as of ') + data.as_of : '') + ' · ' + series.length + T(' chuỗi', ' series') : '';
        var ss = series.filter(function (s) { return s.cat === cat; });
        if (!ss.length) { main.querySelector('[data-chart]').innerHTML = emptyNote(); main.querySelector('[data-ttitle]').textContent = regionName(region) + ' · ' + CATN[cat]; main.querySelector('[data-ttable]').innerHTML = ''; return; }
        lineChart(main.querySelector('[data-chart]'), ss, region === 'vn' ? 2 : 1.8);
        var N = spanYears(ss.map(function (s) { return [s.points[0][0], s.points[s.points.length - 1][0]]; }));
        main.querySelector('[data-ttitle]').textContent = regionName(region).replace(/ \(\d+\)$/, '') + ' · ' + CATN[cat] + ' — ' + T('mới nhất + %' + N + ' năm', 'latest + %' + N + ' yrs');
        var rowsT = ss.map(function (s) { var f = s.points[0][1], l = s.points[s.points.length - 1][1]; return { name: s.name, last: l, first: f, ch: trendCh(f, l) }; }).sort(function (a, b) { return b.last - a.last; });
        main.querySelector('[data-ttable]').innerHTML = '<thead><tr><th>' + (region === 'vn' ? T('Tỉnh', 'Province') : T('Quận/huyện', 'District')) + '</th><th class="r">' + T('Giá mới nhất', 'Latest') + '</th><th class="r">%' + N + T(' năm', ' yrs') + '</th><th class="r">' + T('Đầu chuỗi', 'First') + '</th></tr></thead><tbody>' +
          rowsT.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td class="r">' + f1(r.last) + ' tr/m²</td><td class="r ' + (r.ch >= 0 ? 'up' : 'dn') + '">' + (r.ch == null ? '—' : Math.round(r.ch) + '%') + '</td><td class="r">' + f1(r.first) + ' tr/m²</td></tr>'; }).join('') + '</tbody>';
      }
      function lineChart(host, ss, lw) {
        var mobile = window.innerWidth < 768, W = Math.max(300, host.clientWidth || 600), H = mobile ? 360 : 420, PL = 44, PR = mobile ? 10 : 150, PT = 10, PB = 26;
        var all = []; ss.forEach(function (s) { s.points.forEach(function (p) { all.push(p); }); });
        var t0 = Math.min.apply(null, all.map(function (p) { return Date.parse(p[0]); })), t1 = Math.max.apply(null, all.map(function (p) { return Date.parse(p[0]); }));
        var vis = ss.filter(function (s) { return !hidden[s.name]; }), vals = []; vis.forEach(function (s) { s.points.forEach(function (p) { vals.push(p[1]); }); });
        var lo = Math.min.apply(null, vals.concat([Infinity])), hi = Math.max.apply(null, vals.concat([-Infinity])); if (!isFinite(lo)) { lo = 0; hi = 1; } var pad = (hi - lo) * 0.06 || 1; lo = Math.max(0, lo - pad); hi += pad;
        var X = function (t) { return PL + (W - PL - PR) * (t - t0) / Math.max(1, t1 - t0); }, Y = function (v) { return PT + (H - PT - PB) * (hi - v) / (hi - lo); };
        var s = '<svg width="' + W + '" height="' + H + '" class="bd-lc">';
        for (var g = 0; g <= 4; g++) { var gv = lo + (hi - lo) * g / 4; s += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(gv) + '" y2="' + Y(gv) + '" class="bd-grid"/><text x="' + (PL - 6) + '" y="' + (Y(gv) + 3) + '" text-anchor="end">' + Math.round(gv) + '</text>'; }
        for (var yr = new Date(t0).getUTCFullYear() + 1; yr <= new Date(t1).getUTCFullYear(); yr++) s += '<text x="' + X(Date.UTC(yr, 0, 1)) + '" y="' + (H - 8) + '" text-anchor="middle">' + yr + '</text>';
        ss.forEach(function (se, i) { if (hidden[se.name]) return; s += '<path d="' + se.points.map(function (p, j) { return (j ? 'L' : 'M') + X(Date.parse(p[0])).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('') + '" fill="none" stroke="' + LINE_PAL[i % 17] + '" stroke-width="' + lw + '"/>'; if (se.points.length === 1) s += '<circle cx="' + X(Date.parse(se.points[0][0])).toFixed(1) + '" cy="' + Y(se.points[0][1]).toFixed(1) + '" r="3.5" fill="' + LINE_PAL[i % 17] + '"/>'; });
        s += '<line class="bd-hl" y1="' + PT + '" y2="' + (H - PB) + '" visibility="hidden"/></svg>';
        var leg = '<div class="bd-tleg' + (mobile ? ' below' : '') + '">' + ss.map(function (se, i) { return '<button data-ln="' + esc(se.name) + '"' + (hidden[se.name] ? ' class="off"' : '') + '><i style="background:' + LINE_PAL[i % 17] + '"></i>' + esc(se.name) + '</button>'; }).join('') + '</div>';
        host.innerHTML = '<div class="bd-lcw">' + s + leg + '</div>';
        host.querySelector('.bd-tleg').addEventListener('click', function (e) { var b = e.target.closest('[data-ln]'); if (!b) return; var n = b.getAttribute('data-ln'); hidden[n] = !hidden[n]; lineChart(host, ss, lw); });
        var svg = host.querySelector('svg'), hl = svg.querySelector('.bd-hl');
        svg.addEventListener('mousemove', function (e) {
          var rc = svg.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top, tt = t0 + (px - PL) / (W - PL - PR) * (t1 - t0), best = null;
          vis.forEach(function (se) { se.points.forEach(function (p) { var d = Math.abs(X(Date.parse(p[0])) - px) + Math.abs(Y(p[1]) - py) * 0.5; if (!best || d < best.d) best = { d: d, se: se, p: p }; }); });
          if (!best || tt < t0 - 1e9) return;
          hl.setAttribute('x1', X(Date.parse(best.p[0]))); hl.setAttribute('x2', X(Date.parse(best.p[0]))); hl.setAttribute('visibility', 'visible');
          var dt = new Date(best.p[0]);
          showTip(e, '<b>' + esc(best.se.name) + '</b>' + (best.p[4] ? ' · ' + best.p[4] + T(' tin', ' listings') : '') + '<br>' + (dt.getUTCMonth() + 1) + '/' + dt.getUTCFullYear() + ': ' + f1(best.p[1]) + ' tr/m²' + (best.p[2] != null ? '<br><span class="bd-mute">' + f1(best.p[2]) + '–' + f1(best.p[3]) + '</span>' : ''), 170);
        });
        svg.addEventListener('mouseleave', function () { hl.setAttribute('visibility', 'hidden'); tip.hidden = true; });
      }
      var rz = 0, onR = function () { clearTimeout(rz); rz = setTimeout(draw, 200); };
      window.addEventListener('resize', onR);
      var offT = ctx.onTheme(draw);
      onCleanup(function () { window.removeEventListener('resize', onR); clearTimeout(rz); if (typeof offT === 'function') offT(); });
      getJson(DATA + 'trend/regions.json').then(function (j) { regions = j.regions || j; drawDd(); }).catch(function () { regions = []; drawDd(); });
      load();
    }

    // ---------- province page (HUB-90/91) ----------
    function viewProv(slug) {
      var p = PROV.find(function (x) { return x[0] === slug; }) || [slug, slug];
      var cat = 'dat';
      main.innerHTML = '<section class="bd-prov"><a href="#" class="bd-back" data-v="map">← ' + T('Bản đồ toàn quốc', 'Country map') + '</a><h1>' + esc(p[1]) + '</h1><p class="bd-mute" data-ptype></p><div data-tags></div><p data-intro></p>' +
        '<section class="bd-card"><h2>' + T('Bản đồ giá ', 'Price map — ') + esc(p[1]) + '</h2><div data-pcats></div><div class="bd-dmap" data-dmap></div><div data-pleg></div><div class="bd-dlist" data-dlist></div></section><div data-sections></div></section>';
      var prov = null;
      function draw() {
        main.querySelector('[data-pcats]').innerHTML = catBtns(cat);
        var ds = prov && prov.districts ? prov.districts : [], vals = ds.map(function (d) { return d.price ? d.price[cat] : null; }), br = provBreaks(vals);
        main.querySelector('[data-dmap]').innerHTML = ds.length ? ds.map(function (d) { var v = d.price ? d.price[cat] : null, b = bucketBy(v, br); return '<button class="bd-dt" data-dname="' + esc(d.name) + '" data-dv="' + (v == null ? '' : v) + '"' + (v == null ? ' disabled' : ' data-v="dist-' + esc(d.slug) + '"') + ' style="background:' + (b < 0 ? 'var(--color-inert)' : PAL[b]) + '">' + esc(d.name) + '</button>'; }).join('') : emptyNote();
        main.querySelector('[data-pleg]').innerHTML = br ? legendHtml(legendLabels(br, nice), T('tr/m² (giá rao · thang riêng theo tỉnh)', 'million VND/m² (asking · own scale per province)')) : '';
        main.querySelector('[data-dlist]').innerHTML = ds.map(function (d) { return '<a href="#" data-v="dist-' + esc(d.slug) + '">' + esc(d.name) + ' ›</a>'; }).join('');
      }
      main.addEventListener('click', function (e) { var c = e.target.closest('[data-cat]'); if (c) { cat = c.getAttribute('data-cat'); draw(); } });
      main.addEventListener('mousemove', function (e) { var b = e.target.closest('.bd-dt'); if (!b) { tip.hidden = true; return; } var v = b.getAttribute('data-dv'); showTip(e, '<b>' + esc(b.getAttribute('data-dname')) + '</b><br>' + (v ? f1(+v) + ' tr/m²' : T('chưa có giá', 'no price')), 130); });
      draw();
      getJson(DATA + 'province/' + slug + '.json').then(function (j) {
        prov = j; draw();
        main.querySelector('[data-ptype]').textContent = j.type || '';
        main.querySelector('[data-tags]').innerHTML = (j.tags || []).map(function (t) { return '<span class="bd-tag">' + esc(t) + '</span>'; }).join('');
        main.querySelector('[data-intro]').textContent = j.intro || '';
        main.querySelector('[data-sections]').innerHTML = (j.sections || []).map(function (s) { return '<section class="bd-sec"><h2>' + esc(s.title) + '</h2><p>' + esc(s.body) + '</p></section>'; }).join('');
      }).catch(function () {});
    }

    // ---------- district page (HUB-92…94) ----------
    // /data/bds/districts.json (summary rows) + /data/bds/district/<slug>.json
    //   {tags[], sections[{title, body}] (our own text), as_of, as_of_alt, series[{cat, points[[date, median, min, max, n]]}], series_alt[{cat, points[[date, median]]}]}
    function viewDist(slug) {
      main.innerHTML = '<section class="bd-prov"><a href="#" class="bd-back" data-v="map">← ' + T('Bản đồ toàn quốc', 'Country map') + '</a><h1 data-dt>' + esc(slug) + '</h1><div data-dtags></div>' +
        '<section class="bd-card"><div class="bd-twrap"><table class="bd-t" data-dtab></table></div>' +
        '<p class="bd-mute">' + T('Lợi suất: tiền thuê × 12 ÷ (giá/m² × diện tích điển hình), trước chi phí (~20–30%). Định giá tương đối so sánh tăng giá bán với tăng giá thuê (z-score toàn quốc, cùng loại hình).', 'Yield: rent × 12 ÷ (price/m² × typical area), before costs (~20–30%). Relative value compares sale-price growth with rent growth (country-wide z-score, same type).') + '</p></section>' +
        '<section class="bd-card" data-dchart-card hidden><h2>' + T('Giá rao theo quý', 'Asking price by quarter') + '</h2><div class="bd-dchart" data-dchart></div><p class="bd-mute" data-dnote></p></section>' +
        '<div data-dsections></div></section>';
      getJson(DATA + 'districts.json').then(function (j) {
        var rows = (j.rows || j).filter(function (r) { return r.slug === slug; });
        if (!rows.length) throw new Error('none');
        main.querySelector('[data-dt]').textContent = rows[0].district + ' · ' + rows[0].province;
        var VERD = { cheap: '🟢 ' + T('Thuê hỗ trợ giá', 'Rent supports the price'), fair: '🟡 ' + T('Cân bằng', 'Balanced'), rich: '🔴 ' + T('Kỳ vọng cao', 'High expectations') };
        main.querySelector('[data-dtab]').innerHTML = '<thead><tr><th>' + T('Loại hình', 'Type') + '</th><th class="r">' + T('Giá mới nhất', 'Latest') + '</th><th class="r">' + T('Tăng giá (%/năm)', 'Growth (%/yr)') + '</th><th class="r">' + T('Số tin', 'Listings') + '</th><th class="r">' + T('Lợi suất', 'Yield') + '</th><th>' + T('Định giá', 'Value') + '</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td>' + esc(CATN[r.cat] || r.cat_label) + '</td><td class="r">' + f1(r.price) + ' tr/m²</td><td class="r">' + (r.cagr == null ? '—' : (r.cagr >= 0 ? '+' : '') + f1(r.cagr) + '% /' + f1(r.span) + T(' năm', ' yrs')) + '</td><td class="r">' + (r.listings || '—') + '</td><td class="r">' + (r.yield == null ? '—' : f1(r.yield) + '%') + '</td><td>' + (VERD[r.verdict] || '—') + '</td></tr>'; }).join('') + '</tbody>';
      }).catch(function () { main.querySelector('[data-dtab]').outerHTML = emptyNote(); });
      getJson(DATA + 'district/' + slug + '.json').then(function (d) {
        // HUB-94 tags + description sections (our own text only)
        main.querySelector('[data-dtags]').innerHTML = (d.tags || []).map(function (t) { return '<span class="bd-tag">' + esc(t) + '</span>'; }).join('');
        main.querySelector('[data-dsections]').innerHTML = (d.sections || []).map(function (x) { return '<section class="bd-sec"><h2>' + esc(x.title) + '</h2><p>' + esc(x.body) + '</p></section>'; }).join('');
        // HUB-92 chart: a line per category (main source), dashed lines from the second source, quarterly resample
        var main1 = (d.series || []).map(function (x) { return { cat: x.cat, alt: false, pts: quarterly(x.points) }; }).filter(function (x) { return x.pts.length; });
        var alt = (d.series_alt || []).map(function (x) { return { cat: x.cat, alt: true, pts: quarterly(x.points) }; }).filter(function (x) { return x.pts.length; });
        if (!main1.length) return;
        main.querySelector('[data-dchart-card]').hidden = false;
        main.querySelector('[data-dnote]').textContent = T('Nguồn chính cập nhật ', 'Main source as of ') + (d.as_of || '—') + (alt.length ? T(' · nguồn đối chiếu (nét đứt) cập nhật ', ' · comparison source (dashed) as of ') + (d.as_of_alt || '—') : '');
        var host = main.querySelector('[data-dchart]');
        function draw() { distChart(host, main1.concat(alt)); }
        draw();
        var rz = 0, onR = function () { clearTimeout(rz); rz = setTimeout(draw, 200); };
        window.addEventListener('resize', onR);
        var offT = ctx.onTheme(draw);
        onCleanup(function () { window.removeEventListener('resize', onR); clearTimeout(rz); if (typeof offT === 'function') offT(); });
      }).catch(function () { /* no district file: table only */ });
    }
    function distChart(host, ss) {
      var W = Math.max(300, host.clientWidth || 600), H = window.innerWidth < 768 ? 280 : 320, PL = 44, PR = 10, PT = 10, PB = 26;
      var all = []; ss.forEach(function (x) { x.pts.forEach(function (p) { all.push(p); }); });
      var t0 = Math.min.apply(null, all.map(function (p) { return Date.parse(p[0]); })), t1 = Math.max.apply(null, all.map(function (p) { return Date.parse(p[0]); }));
      var vals = all.map(function (p) { return p[1]; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.08 || 1; lo = Math.max(0, lo - pad); hi += pad;
      var X = function (t) { return t1 === t0 ? (PL + W - PR) / 2 : PL + (W - PL - PR) * (t - t0) / (t1 - t0); }, Y = function (v) { return PT + (H - PT - PB) * (hi - v) / (hi - lo); };
      var col = { dat: LINE_PAL[0], 'nha-rieng': LINE_PAL[1], 'chung-cu': LINE_PAL[2] };
      var s = '<svg width="' + W + '" height="' + H + '" class="bd-lc bd-dlc">';
      for (var g = 0; g <= 4; g++) { var gv = lo + (hi - lo) * g / 4; s += '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + Y(gv) + '" y2="' + Y(gv) + '" class="bd-grid"/><text x="' + (PL - 6) + '" y="' + (Y(gv) + 3) + '" text-anchor="end">' + Math.round(gv) + '</text>'; }
      for (var yr = new Date(t0).getUTCFullYear() + 1; yr <= new Date(t1).getUTCFullYear(); yr++) s += '<text x="' + X(Date.UTC(yr, 0, 1)) + '" y="' + (H - 8) + '" text-anchor="middle">' + yr + '</text>';
      ss.forEach(function (x) { s += '<path data-dcat="' + x.cat + (x.alt ? '-alt' : '') + '" d="' + x.pts.map(function (p, j) { return (j ? 'L' : 'M') + X(Date.parse(p[0])).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('') + '" fill="none" stroke="' + (col[x.cat] || LINE_PAL[3]) + '" stroke-width="' + (x.alt ? 1.4 : 2) + '"' + (x.alt ? ' stroke-dasharray="5 4"' : '') + '/>'; if (x.pts.length === 1) s += '<circle cx="' + X(Date.parse(x.pts[0][0])).toFixed(1) + '" cy="' + Y(x.pts[0][1]).toFixed(1) + '" r="' + (x.alt ? 3 : 4) + '"' + (x.alt ? ' fill="none" stroke-width="1.4" stroke="' : ' fill="') + (col[x.cat] || LINE_PAL[3]) + '"/>'; });
      s += '<line class="bd-hl" y1="' + PT + '" y2="' + (H - PB) + '" visibility="hidden"/></svg>';
      var cats = []; ss.forEach(function (x) { if (!x.alt && cats.indexOf(x.cat) < 0) cats.push(x.cat); });
      host.innerHTML = '<div class="bd-lcw">' + s + '<div class="bd-tleg below">' + cats.map(function (c) { return '<span><i style="background:' + (col[c] || LINE_PAL[3]) + '"></i>' + esc(CATN[c] || c) + '</span>'; }).join('') + '</div></div>';
      var svg = host.querySelector('svg'), hl = svg.querySelector('.bd-hl'), touchT = 0;
      function hover(e) {
        var rc = svg.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top, best = null;
        ss.forEach(function (x) { x.pts.forEach(function (p) { var dd = Math.abs(X(Date.parse(p[0])) - px) + Math.abs(Y(p[1]) - py) * 0.5; if (!best || dd < best.d) best = { d: dd, x: x, p: p }; }); });
        if (!best) return;
        var xx = X(Date.parse(best.p[0])); hl.setAttribute('x1', xx); hl.setAttribute('x2', xx); hl.setAttribute('visibility', 'visible');
        var dt = new Date(best.p[0]), qn = Math.floor(dt.getUTCMonth() / 3) + 1;
        showTip(e, '<b>' + esc(CATN[best.x.cat] || best.x.cat) + (best.x.alt ? ' · ' + T('nguồn đối chiếu', 'comparison') : '') + '</b><br>Q' + qn + '/' + dt.getUTCFullYear() + ': ' + f1(best.p[1]) + ' tr/m²' + (best.p[2] != null && best.p[3] != null ? '<br><span class="bd-mute">' + f1(best.p[2]) + '–' + f1(best.p[3]) + '</span>' : ''), 170);
      }
      // touch: delay the hover so a scroll swipe does not flash tooltips
      svg.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') { clearTimeout(touchT); var ev = { clientX: e.clientX, clientY: e.clientY }; touchT = setTimeout(function () { hover(ev); }, 250); } else hover(e); });
      svg.addEventListener('pointerleave', function () { clearTimeout(touchT); hl.setAttribute('visibility', 'hidden'); tip.hidden = true; });
    }

    go(ctx.param('b_v') || 'map', true);
    return function () { cleanups.splice(0).forEach(function (f) { f(); }); tip.hidden = true; };
  }

  var cleanupFn = null;
  var def = {
    id: 'bds',
    mount: function (el, ctx) { el.classList.add('bd-host'); cleanupFn = mount(el, ctx); },
    unmount: function () { if (cleanupFn) cleanupFn(); cleanupFn = null; }
  };
  if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
  else (window.BCHubQueue = window.BCHubQueue || []).push(def);
})();
