/* T4-tools: Candlestick pattern flashcards — port of backcom.io CandlestickExplorerShell (module 42858).
   Group filter + accent-insensitive search with aliases, flip card -> dialog with a deterministic example chart
   (CRC32-seeded LCG, same as the source), entry/SL/TP levels and a 4-step trade guide. Deep link: #nen-<slug>.
   Runs in the browser and in Node (build renders the card fronts with BCCS.front). */
(function (root) {
  'use strict';
  var GROUPS = ['bull', 'bear', 'cont', 'neutral', 'price'];
  var GKEY = { all: 'groupAll', bull: 'groupBull', bear: 'groupBear', cont: 'groupCont', neutral: 'groupNeutral', price: 'groupPrice' };
  var ALIAS = { bua: { vi: ['Nến rút chân'], ko: ['해머'] }, 'bua-nguoc': { ko: ['인버티드 해머'] }, 'nhan-chim-tang': { vi: ['Nến bao trùm tăng'] }, 'nhan-chim-giam': { vi: ['Nến bao trùm giảm'] },
    'xuyen-thau': { vi: ['Nến xuyên', 'Piercing pattern'], en: ['Piercing pattern'], ko: ['피어싱 패턴'] }, 'sao-mai': { ko: ['모닝스타'] }, 'day-nhip': { ko: ['트위저 바텀'] }, 'sao-bang': { ko: ['슈팅스타'] },
    'sao-hom': { ko: ['이브닝스타'] }, 'dinh-nhip': { ko: ['트위저 탑'] }, 'harami-tang': { vi: ['Mẹ bồng con'] }, 'harami-giam': { vi: ['Mẹ bồng con'] }, 'con-xoay': { vi: ['Nến con quay'] },
    'doji-chan-dai': { en: ['Rickshaw man'], ko: ['릭쇼맨'] }, 'pin-bar-tang': { vi: ['Pinbar tăng', 'Pinocchio bar'], en: ['Pinocchio bar'], ko: ['피노키오 바'] },
    'pin-bar-giam': { vi: ['Pinbar giảm', 'Pinocchio bar'], en: ['Pinocchio bar'], ko: ['피노키오 바'] }, 'khoang-trong-tang': { vi: ['Gap tăng', 'Cửa sổ tăng giá'], en: ['Gap up'], ko: ['갭 상승'] },
    'khoang-trong-giam': { vi: ['Gap giảm', 'Cửa sổ giảm giá'], en: ['Gap down'], ko: ['갭 하락'] }, 'hai-day': { vi: ['Đáy đôi', 'Mô hình chữ W', '2 đáy'], en: ['W pattern'], ko: ['쌍바닥', 'W 패턴'] },
    'hai-dinh': { vi: ['Đỉnh đôi', 'Mô hình chữ M', '2 đỉnh'], en: ['M pattern'], ko: ['쌍봉', 'M 패턴'] }, 'vai-dau-vai': { en: ['Head and shoulders top'], ko: ['헤드 앤 숄더 천장'] },
    'vai-dau-vai-nguoc': { en: ['Head and shoulders bottom'], ko: ['헤드 앤 숄더 바닥'] } };
  var AKA = { vi: 'Tên gọi khác', en: 'Also known as' }, XS = null; // XS: strings of a translated language (page config "x", ui-tools.json js.cs.*)
  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  function hay(p) { return norm(p.name + ' ' + p.en + ' ' + p.slug.replace(/-/g, ' ')); }
  function aliasHay(slug) { var a = ALIAS[slug]; return a ? norm([].concat(a.vi || [], a.en || [], a.ko || []).join(' | ')) : ''; }
  var STOP = /\b(?:mo hinh|mau nen|mau|nen|cach doc|y nghia|la gi|candlesticks?|candles?|patterns?|chart)\b/g;
  function matcher(cards, query) {
    var q = norm(query.trim());
    if (!q) return function () { return true; };
    var useAlias = q.length >= 3 && q.replace(STOP, ' ').trim() !== '';
    var direct = function (p) { return hay(p).indexOf(q) >= 0 || (useAlias && aliasHay(p.slug).indexOf(q) >= 0); };
    if (cards.some(direct)) return direct;
    var toks = q.replace(STOP, ' ').replace(/\b2\b/g, 'hai').replace(/\b3\b/g, 'ba').split(/\s+/).filter(Boolean);
    if (!toks.length) return function () { return true; };
    return function (p) {
      var h = hay(p) + ' | ' + aliasHay(p.slug), words = h.split(/[^a-z0-9]+/);
      return toks.every(function (t) { return t.length === 1 ? words.indexOf(t) >= 0 : t.length === 2 ? words.some(function (w) { return w.indexOf(t) === 0; }) : h.indexOf(t) >= 0; });
    };
  }
  function filter(cards, st) { var m = matcher(cards, st.query || ''); return cards.filter(function (p) { return (st.group === 'all' || p.group === st.group) && m(p); }); }
  // CRC32-seeded LCG (identical sequence to the source)
  var CRC = (function () { var t = new Uint32Array(256); for (var i = 0; i < 256; i++) { var n = i; for (var k = 0; k < 8; k++) n = (n & 1) ? 0xedb88320 ^ (n >>> 1) : n >>> 1; t[i] = n >>> 0; } return t; })();
  function rng(str) {
    var bytes = new TextEncoder().encode(str), c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    var s = BigInt(((0xffffffff ^ c) >>> 0));
    return function () { s = (1103515245n * s + 12345n) & 2147483647n; return Number(s % 1000n) / 1e3; };
  }
  function dirOf(p) {
    if (p.dir) return p.dir;
    var s = p.slug;
    return s === 'doji' || s === 'con-xoay' ? 'none' : s === 'marubozu-tang' || s === 'tam-phap-tang' ? 'long' : s === 'marubozu-giam' || s === 'tam-phap-giam' ? 'short' : p.group === 'bull' ? 'long' : p.group === 'bear' ? 'short' : 'none';
  }
  var f14 = function (n) { return String(Number(n.toPrecision(14))); };
  var g1 = function (n) { return Math.round(10 * n) / 10; };
  var b1 = function (n) { return f14(g1(n)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(t, p) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in p ? String(p[k]) : m; }); }
  var UP = 'var(--color-up)', DN = 'var(--color-down)';

  function miniCandles(c) {
    var W = 26 * c.length, y = function (v) { return 118 - v / 100 * 116; };
    return '<svg viewBox="0 0 ' + W + ' 120" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet" class="cs-mini">' + c.map(function (k, i) {
      var o = k[0], cl = k[1], h = k[2], l = k[3], x = 26 * i + 13, col = cl === o ? 'var(--color-chart-label)' : cl > o ? UP : DN, top = y(Math.max(o, cl)), hh = Math.max(2, y(Math.min(o, cl)) - top);
      return '<g><line x1="' + f14(x) + '" y1="' + f14(y(h)) + '" x2="' + f14(x) + '" y2="' + f14(y(l)) + '" style="stroke:' + col + '" stroke-width="2"></line><rect x="' + f14(x - 7) + '" y="' + f14(top) + '" width="14" height="' + f14(hh) + '" style="fill:' + col + '" rx="1.5"></rect></g>';
    }).join('') + '</svg>';
  }
  function miniPath(p) {
    var e = p.path, n = e.length, mn = Math.min.apply(null, e), mx = Math.max.apply(null, e);
    var xw = p.xw && p.xw.length === n - 1 ? p.xw : Array.from({ length: n - 1 }, function () { return 1; });
    var cum = [0]; xw.forEach(function (w) { cum.push(cum[cum.length - 1] + w); });
    var tot = cum[cum.length - 1];
    var X = function (t) { var i = Math.floor(t), fr = t - i; return g1((cum[Math.min(i, n - 1)] + (fr > 0 && i < n - 1 ? (cum[i + 1] - cum[i]) * fr : 0)) / tot * 142 + 4); };
    var Y = function (v) { return g1(8 + (1 - (v - mn) / Math.max(0.001, mx - mn)) * 104); };
    var tl = p.tl || [], pts = [];
    for (var i = 0; i < n; i++) pts.push(b1(X(i)) + ',' + b1(Y(e[i])));
    var col = e[n - 1] > e[0] ? UP : DN, a = tl[0], b = tl[1], s = '';
    if (a && b) s += '<polygon points="' + b1(X(a[0])) + ',' + b1(Y(a[1])) + ' ' + b1(X(a[2])) + ',' + b1(Y(a[3])) + ' ' + b1(X(b[2])) + ',' + b1(Y(b[3])) + ' ' + b1(X(b[0])) + ',' + b1(Y(b[1])) + '" style="fill:var(--color-accent-wash)"></polygon>';
    if (p.neck !== null && p.neck !== 0 && p.neck !== undefined) s += '<line x1="4" y1="' + b1(Y(p.neck)) + '" x2="146" y2="' + b1(Y(p.neck)) + '" style="stroke:var(--color-mark)" stroke-width="1.4" stroke-dasharray="4 3" opacity=".9"></line>';
    s += '<polyline points="' + pts.slice(0, n - 1).join(' ') + '" fill="none" class="cs-stroke-ink3" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" opacity=".85"></polyline>';
    s += '<polyline points="' + pts[n - 2] + ' ' + pts[n - 1] + '" fill="none" stroke="' + col + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"></polyline>';
    tl.forEach(function (t) {
      var x0 = t[0], y0 = t[1], x1 = t[2], y1 = t[3], x2 = Math.min(n - 1, x1 + 1), y2 = y1 + (y1 - y0) / Math.max(1, x1 - x0) * (x2 - x1);
      s += '<g><line x1="' + b1(X(x0)) + '" y1="' + b1(Y(y0)) + '" x2="' + b1(X(x1)) + '" y2="' + b1(Y(y1)) + '" class="cs-stroke-acc" stroke-width="2" stroke-linecap="round"></line><line x1="' + b1(X(x1)) + '" y1="' + b1(Y(y1)) + '" x2="' + b1(X(x2)) + '" y2="' + b1(Y(y2)) + '" class="cs-stroke-acc" stroke-width="1.4" stroke-dasharray="3 3" opacity=".6"></line></g>';
    });
    for (var j = 1; j < n - 1; j++) s += '<circle cx="' + b1(X(j)) + '" cy="' + b1(Y(e[j])) + '" r="2" class="cs-dotc" stroke-width="1.2"></circle>';
    return '<svg viewBox="0 0 150 120" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet" class="cs-mini">' + s + '</svg>';
  }
  function badge(p, M) { return '<span class="cs-badge cs-badge--' + p.group + '">' + esc(M[GKEY[p.group]]) + '</span>'; }
  function front(p, isEn, M) {
    var art = p.candles ? miniCandles(p.candles) : p.path ? miniPath(p) : '';
    var dots = [1, 2, 3].map(function (i) { return '<i aria-hidden="true"' + (i <= p.tin ? ' class="on"' : '') + '></i>'; }).join('');
    return '<span class="cs-front">' + badge(p, M).replace('cs-badge ', 'cs-badge cs-badge--abs ') + '<span class="cs-art">' + art + '</span><b class="cs-name">' + esc(isEn ? p.en : p.name) + '</b>' +
      (isEn ? '' : '<i class="cs-en">' + esc(p.en) + '</i>') + '<span role="img" aria-label="' + esc(fmt(M.reliabilityAria, { tin: p.tin })) + '" class="cs-rel">' + dots + '</span><span class="cs-view">' + esc(M.viewChart) + '</span></span>';
  }
  // ---- big example chart (exact port) ----
  function priceSeries(p) {
    var t = p.path, lv = p.lv;
    if (!t || t.length < 2 || !lv) return null;
    var r = rng(p.slug), c = [];
    for (var i = 0; i < t.length - 1; i++) {
      var a = t[i], b = t[i + 1];
      for (var k = 0; k < 4; k++) {
        var o = a + k / 4 * (b - a), cl = a + (k + 1) / 4 * (b - a), j = (r() - 0.5) * Math.abs(b - a) * 0.28;
        o += j; cl += 0.6 * j;
        var w = Math.max(0.8, 0.55 * Math.abs(cl - o) + 0.9), h = Math.max(o, cl) + w * r(), l = Math.min(o, cl) - w * r();
        c.push([o, cl, h, l, 0]);
      }
    }
    return { c: c, f: -1, t: -1, e: lv[0], s: lv[1], p: lv[2], n: p.neck ? p.neck : null, l: p.tl && p.tl.length ? p.tl : null };
  }
  function candleSeries(p) {
    var t = p.candles, first = t && t[0];
    if (!t || !first) return null;
    var dir = dirOf(p), r = rng(p.slug), pre = dir === 'long' ? -1 : dir === 'short' ? 1 : -1;
    if (p.group === 'cont') pre = dir === 'long' ? 1 : -1;
    var post = dir === 'long' ? 1 : dir === 'short' ? -1 : 0, c = [], v = 50, i;
    for (i = 0; i < 6; i++) { var o = v, cl = o + pre * (2.6 * (0.55 + 0.9 * r())), h = Math.max(o, cl) + 2.6 * (0.15 + 0.45 * r()), l = Math.min(o, cl) - 2.6 * (0.15 + 0.45 * r()); c.push([o, cl, h, l, 0]); v = cl; }
    var base = v - first[0] / 100 * 20, fi = c.length;
    t.forEach(function (k) { c.push([k[0] / 100 * 20 + base, k[1] / 100 * 20 + base, k[2] / 100 * 20 + base, k[3] / 100 * 20 + base, 1]); });
    var ti = c.length - 1, last = c[ti];
    if (!last) return null;
    v = last[1];
    var hi = -Infinity, lo = Infinity;
    c.slice(fi).forEach(function (k) { if (k[2] > hi) hi = k[2]; if (k[3] < lo) lo = k[3]; });
    var pad = (hi - lo) * 0.06 + 0.4, en = null, sl = null;
    if (dir === 'long') { en = hi + pad; sl = lo - pad; } else if (dir === 'short') { en = lo - pad; sl = hi + pad; }
    var tp = en === null || sl === null ? null : en + (en - sl) * 2;
    if (post !== 0) for (i = 0; i < 5; i++) { var o2 = v, c2 = o2 + post * (2.6 * (0.7 + 1.05 * r())), h2 = Math.max(o2, c2) + 2.6 * (0.12 + 0.4 * r()), l2 = Math.min(o2, c2) - 2.6 * (0.12 + 0.4 * r()); c.push([o2, c2, h2, l2, 0]); v = c2; }
    else for (i = 0; i < 5; i++) { var o3 = v, c3 = o3 + (r() - 0.5) * 2.6 * 1.1, h3 = Math.max(o3, c3) + 2.6 * (0.2 + 0.5 * r()), l3 = Math.min(o3, c3) - 2.6 * (0.2 + 0.5 * r()); c.push([o3, c3, h3, l3, 0]); v = c3; }
    return { c: c, f: fi, t: ti, e: en, s: sl, p: tp, n: null, l: null };
  }
  function bigChart(S, lab) {
    var c = S.c, n = c.length, lo = Infinity, hi = -Infinity;
    c.forEach(function (k) { if (k[2] > hi) hi = k[2]; if (k[3] < lo) lo = k[3]; });
    [S.e, S.s, S.p].forEach(function (v) { if (v != null) { if (v > hi) hi = v; if (v < lo) lo = v; } });
    var pad = (hi - lo) * 0.08; hi += pad; lo -= pad;
    var step = 558 / n, bw = Math.max(4, 0.56 * step), Y = function (v) { return 14 + (1 - (v - lo) / Math.max(0.001, hi - lo)) * 266; }, R = function (v) { return Math.round(10 * v) / 10; };
    var s = '<svg class="bc-cs-big" viewBox="0 0 620 300" role="img" preserveAspectRatio="xMidYMid meet">';
    if (S.f >= 0) { var x0 = S.f * step, x1 = (S.t + 1) * step; s += '<rect x="' + R(x0) + '" y="6" width="' + R(x1 - x0) + '" height="282" style="fill:color-mix(in srgb,var(--color-brand-lime) 7%,transparent);stroke:color-mix(in srgb,var(--color-brand-lime) 32%,transparent)" stroke-width="1" stroke-dasharray="4 3" rx="4"/>'; }
    if (S.l && S.l.length) {
      var cx = function (q) { return Math.min(n - 1, Math.max(0, Math.round(4 * q))) * step + step / 2; };
      S.l.forEach(function (t) {
        var off = (t[4] || 'h') === 'h' ? 1.5 : -1.5, ax = cx(t[0]), bx = cx(t[2]), ay = t[1] + off, by = t[3] + off, sl = (by - ay) / Math.max(1, bx - ax), ex = Math.min(558, bx + 4.8 * step), ey = by + sl * (ex - bx);
        s += '<line x1="' + R(ax) + '" y1="' + R(Y(ay)) + '" x2="' + R(bx) + '" y2="' + R(Y(by)) + '" style="stroke:var(--color-accent)" stroke-width="1.8" opacity=".95"/><line x1="' + R(bx) + '" y1="' + R(Y(by)) + '" x2="' + R(ex) + '" y2="' + R(Y(ey)) + '" style="stroke:var(--color-accent)" stroke-width="1.4" stroke-dasharray="5 4" opacity=".7"/>';
      });
    }
    var lines = [];
    if (S.n !== null && S.n !== undefined) lines.push([S.n, 'var(--color-info)', lab.neck, 1.4, '', 0.9]);
    if (S.e !== null && S.e !== undefined) { lines.push([S.e, 'var(--color-accent)', lab.entry, 1.2, '5 4', 0.85]); lines.push([S.s, 'var(--color-down)', lab.sl, 1.2, '5 4', 0.85]); lines.push([S.p, 'var(--color-up)', lab.tp, 1.2, '5 4', 0.85]); }
    var used = [];
    lines.forEach(function (L) {
      var y = R(Y(L[0])), ty = y;
      for (var k = 0; k < 4; k++) { var hit = used.find(function (u) { return Math.abs(u - ty) < 12; }); if (hit === undefined) break; ty = ty <= hit ? hit - 12 : hit + 12; }
      used.push(ty);
      s += '<line x1="0" y1="' + y + '" x2="558" y2="' + y + '" style="stroke:' + L[1] + '" stroke-width="' + L[3] + '"' + (L[4] ? ' stroke-dasharray="' + L[4] + '"' : '') + ' opacity="' + L[5] + '"/>';
      s += '<text x="564" y="' + R(ty + 3.5) + '" style="fill:' + L[1] + '" font-size="' + (L[2].length > 9 ? '9.5' : '11') + '" font-weight="700">' + L[2] + '</text>';
    });
    c.forEach(function (k, i) {
      var o = k[0], cl = k[1], x = i * step + step / 2, col = Math.abs(cl - o) < 0.15 ? 'var(--color-ink-dim)' : cl > o ? 'var(--color-up)' : 'var(--color-down)', op = k[4] ? '1' : '.5', top = Y(Math.max(o, cl)), hh = Math.max(1.6, Y(Math.min(o, cl)) - top);
      s += '<line x1="' + R(x) + '" y1="' + R(Y(k[2])) + '" x2="' + R(x) + '" y2="' + R(Y(k[3])) + '" style="stroke:' + col + '" stroke-width="1.4" opacity="' + op + '"/><rect x="' + R(x - bw / 2) + '" y="' + R(top) + '" width="' + R(bw) + '" height="' + R(hh) + '" style="fill:' + col + '" opacity="' + op + '" rx="1"/>';
    });
    return s + '</svg>';
  }
  function guideKeys(p, dir) {
    var cont = p.group === 'cont' || p.nature === 'cont';
    if (p.group === 'price') { var D = dir === 'long' ? 'Long' : 'Short'; return { example: 'price' + D + (cont ? 'Cont' : 'Rev') + 'Example', steps: [1, 2, 3, 4].map(function (i) { return 'price' + D + 'Step' + i; }) }; }
    if (dir === 'none') return { example: 'exNone', steps: ['noneStep1', 'noneStep2', 'noneStep3', 'noneStep4'] };
    return { example: 'ex' + (dir === 'long' ? 'Long' : 'Short') + (cont ? 'Cont' : 'Rev'), steps: [1, 2, 3, 4].map(function (i) { return dir + 'Step' + i; }) };
  }
  function escLabel(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function detail(p, isEn, lang, M) {
    var aka = (ALIAS[p.slug] && ALIAS[p.slug][lang]) || [];
    var head = '<div class="cs-dh"><b>' + esc(isEn ? p.en : p.name) + '</b>' + (isEn ? '' : '<i>' + esc(p.en) + '</i>') + badge(p, M).replace('cs-badge ', 'cs-badge cs-badge--end ') +
      (aka.length ? '<span class="cs-aka">' + esc((XS && XS.aka) || AKA[lang] || AKA.en) + ': <span>' + esc(aka.join(', ')) + '</span></span>' : '') + '</div>';
    var S = p.group === 'price' ? priceSeries(p) : candleSeries(p);
    var chart = S ? bigChart(S, { neck: escLabel(M.labelNeck), entry: escLabel(M.labelEntry), sl: escLabel(M.labelSl), tp: escLabel(M.labelTp) }) : '';
    var g = guideKeys(p, dirOf(p)), vars = { name: isEn ? p.en : p.name, moc: p.neck ? M.necklineWord : M.flagWord };
    var body = '<p class="cs-ex"><b>' + esc(M.example) + ':</b> ' + esc(fmt(M[g.example], vars)) + '</p>' +
      '<div class="cs-two"><p><em>' + esc(M.identify) + '</em>' + esc(p.identify) + '</p><p><em>' + esc(M.meaning) + '</em>' + esc(p.meaning) + '</p></div>' +
      '<h4 class="cs-gt">' + esc(M.guideTitle) + '</h4><ol class="cs-steps">' + g.steps.map(function (k) { return '<li>' + esc(fmt(M[k], vars)) + '</li>'; }).join('') + '</ol>' +
      '<p class="cs-warn"><b>' + esc(M.warn) + ':</b> ' + esc(p.caution) + '</p>';
    return head + '<div class="cs-chartbox"><div class="cs-chartin">' + chart + '</div></div>' + body;
  }
  function counts(cards) { var t = { bull: 0, bear: 0, cont: 0, neutral: 0, price: 0 }; cards.forEach(function (c) { t[c.group]++; }); return [{ group: 'all', count: cards.length }].concat(GROUPS.map(function (g) { return { group: g, count: t[g] }; })); }

  root.BCCS = { front: front, detail: detail, filter: filter, counts: counts, GKEY: GKEY, rng: rng };

  if (typeof document === 'undefined') return;
  function boot() {
    var el = document.querySelector('[data-cs-root]');
    if (!el) return;
    var cfg = JSON.parse(document.getElementById('cs-config').textContent);
    var cards = cfg.cards, M = cfg.m, lang = cfg.lang, isEn = lang === 'en'; XS = cfg.x || null;
    var st = { group: 'all', query: '' }, open = null, opener = null, userClosed = false;
    var dlg = el.querySelector('[data-cs=dialog]'), scrim = el.querySelector('[data-cs=scrim]'), body = el.querySelector('[data-cs=body]'), empty = el.querySelector('[data-cs=empty]');
    var prevOverflow = '';
    function apply() {
      var vis = new Set(filter(cards, st).map(function (c) { return c.slug; }));
      el.querySelectorAll('[data-slug]').forEach(function (n) { n.hidden = !vis.has(n.dataset.slug); });
      empty.hidden = vis.size > 0;
      el.querySelectorAll('[data-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.group === st.group)); });
      if (open && !vis.has(open)) close();
    }
    function show(slug) {
      var p = cards.find(function (c) { return c.slug === slug; });
      if (!p) return;
      open = slug;
      body.innerHTML = detail(p, isEn, lang, M);
      dlg.hidden = false; scrim.hidden = false;
      el.querySelectorAll('[data-slug] > button').forEach(function (b) { b.setAttribute('aria-expanded', String(b.parentNode.dataset.slug === slug)); });
      prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
      dlg.querySelector('[data-cs-close]').focus();
    }
    function close() {
      if (!open) return;
      open = null; userClosed = true; dlg.hidden = true; scrim.hidden = true; body.innerHTML = '';
      document.body.style.overflow = prevOverflow;
      el.querySelectorAll('[data-slug] > button').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
      if (opener) { opener.focus(); opener = null; }
    }
    el.addEventListener('click', function (e) {
      var g = e.target.closest('[data-group]');
      if (g) { st.group = g.dataset.group; apply(); return; }
      var card = e.target.closest('[data-slug] > button');
      if (card) { opener = card; show(card.parentNode.dataset.slug); return; }
      if (e.target.closest('[data-cs-close]') || e.target === scrim) close();
    });
    el.querySelector('[data-cs=q]').addEventListener('input', function (e) { st.query = e.target.value; apply(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    // deep link #nen-<slug>: read on load and on hashchange, never written; ignored once the user has closed a dialog
    function fromHash() { if (userClosed) return; var h = location.hash; if (h.indexOf('#nen-') === 0) { var s = decodeURIComponent(h.slice(5)); if (cards.some(function (c) { return c.slug === s; })) show(s); } }
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
