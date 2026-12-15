/*! BackComTrader — gold price hub (/vi/gia-vang, /en/gold-price). Page module over gold-core.js (BCGoldCore).
 * Data (static files written by server/integrations/hub-gold.mjs; shell + strings in src/pages/tools/gold.mjs):
 *   latest.json every 60 s (hero, brand tables, summary) · history/index.json + history/<id>.json when the chart is near ·
 *   live XAU/USD over SSE /api/market/stream?syms=FX:XAUUSD (falls back to the 60 s polling; closed on pagehide) ·
 *   /data/news/feed.json when the news section is near (gold headlines: title, source, time, link) ·
 *   /api/public/gold-config → Telegram group URL (https://t.me/ only; the HTML default stays on failure).
 * Degrades to a clear "updating" state when latest.json is missing (404) or unreadable.
 */
(function () {
  'use strict';
  var C = window.BCGoldCore;
  var root = document.querySelector('[data-gd-root]');
  var cfgEl = document.getElementById('gold-config');
  if (!C || !root || !cfgEl) return;
  var cfg;
  try { cfg = JSON.parse(cfgEl.textContent); } catch (e) { return; }
  var lang = cfg.lang !== 'vi' ? 'en' : 'vi', M = cfg.m, X = cfg.x || null; // X: strings of a translated language (ui-tools.json js.gold.*)
  var num = function (v) { return typeof v === 'number' && isFinite(v); };
  var q = function (k, el) { return (el || root).querySelector('[data-gd="' + k + '"]'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var setText = function (el, s) { if (el && el.textContent !== s) el.textContent = s; };

  var S = { latest: null, loadedAt: 0, failed: false, live: null, unit: 'luong', brand: '', region: '', sort: { key: '', dir: 'desc' } };

  // ------------------------------------------------------------------ fetch helpers
  function getJSON(url, noCache) {
    return fetch(url, { cache: noCache ? 'no-cache' : 'default', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function whenNear(el, fn) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fn(); }
    }, { rootMargin: '400px 0px' });
    io.observe(el);
  }

  // ------------------------------------------------------------------ hero
  function hero() { return (S.latest && S.latest.hero) || {}; }
  function usdvnd() { var f = hero().fx; return f && num(f.usdvnd) ? f.usdvnd : null; }
  // world price: the live tick when it is newer than the file, else the file
  function world() {
    var w = hero().world || null, fx = usdvnd();
    var live = S.live && (!w || !num(w.t) || S.live.t >= w.t) ? S.live : null;
    var usd = live ? live.p : (w && num(w.usd) ? w.usd : null);
    if (usd == null) return null;
    var prev = w && num(w.prevClose) ? w.prevClose : null;
    var chg = prev != null ? usd - prev : (w && num(w.chg) ? w.chg : null);
    var pct = prev != null ? (usd - prev) / prev * 100 : (w && num(w.chgPct) ? w.chgPct : null);
    var vnd = live || !(w && num(w.vnd)) ? C.worldVnd(usd, fx) : w.vnd;
    return { usd: usd, chg: chg, pct: pct, vnd: vnd, t: live ? live.t : (w && w.t), src: w && w.src, live: !!live };
  }
  function chgHtml(el, v, d) {
    if (!el) return;
    el.classList.remove('is-up', 'is-down', 'is-flat');
    if (!num(v)) { el.textContent = ''; return; }
    el.classList.add(v > 0 ? 'is-up' : v < 0 ? 'is-down' : 'is-flat');
    el.textContent = (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + C.fmtChg(v, lang, d);
    el.title = M.chgVs;
  }
  var lastWorld = null;
  function renderHero() {
    var h = hero();
    ['sjc', 'ring'].forEach(function (k) {
      var o = h[k] || {};
      setText(q(k + '-buy'), C.fmtInt(o.buy, lang));
      setText(q(k + '-sell'), C.fmtInt(o.sell, lang));
      chgHtml(q(k + '-chgBuy'), o.chgBuy);
      chgHtml(q(k + '-chgSell'), o.chgSell);
      setText(q(k + '-src'), o.srcName ? M.srcBy + ': ' + o.srcName + (o.via ? (X && X.via ? ' ' + X.via + ' ' : lang !== 'vi' ? ' via ' : ' theo ') + o.via : '') + (num(o.t) ? ' · ' + C.fmtTime(o.t, lang) : '') : (S.latest ? '' : M.updatingShort + '…'));
      var card = root.querySelector('[data-gd-card="' + k + '"]');
      if (card) card.classList.toggle('is-empty', !num(o.buy) && !num(o.sell));
    });
    var w = world();
    var pEl = q('world-usd');
    setText(pEl, w ? C.fmtUsd(w.usd, lang) : '—');
    if (w && lastWorld != null && w.usd !== lastWorld && pEl) {
      pEl.classList.remove('is-tick-up', 'is-tick-down');
      void pEl.offsetWidth; // restart the flash
      pEl.classList.add(w.usd > lastWorld ? 'is-tick-up' : 'is-tick-down');
    }
    lastWorld = w ? w.usd : null;
    var cEl = q('world-chg');
    if (cEl) {
      chgHtml(cEl, w && w.chg, 2);
      if (w && num(w.pct)) cEl.textContent += ' (' + C.fmtPct(w.pct, lang, 2, true) + ')';
    }
    setText(q('world-vnd'), w && num(w.vnd) ? C.fmtInt(w.vnd, lang) : '—');
    setText(q('world-src'), w ? (w.src ? M.srcBy + ': ' + (w.src === 'swissquote' ? 'Swissquote' : w.src) + ' · ' : '') + C.fmtTime(w.t, lang) : '');
    var liveEl = root.querySelector('[data-gd-live]');
    if (liveEl) liveEl.hidden = !(w && w.live && Date.now() / 1000 - w.t < 90);
    // spread (recomputed against the live world price)
    var sp = h.spread || {};
    var sjc = w && h.sjc && num(h.sjc.sell) ? C.spread(h.sjc.sell, w.vnd) : (num(sp.sjc) ? { vnd: sp.sjc, pct: sp.sjcPct } : null);
    var ring = w && h.ring && num(h.ring.sell) ? C.spread(h.ring.sell, w.vnd) : (num(sp.ring) ? { vnd: sp.ring, pct: sp.ringPct } : null);
    setText(q('spread-sjc'), sjc ? C.fmtChg(sjc.vnd, lang) + ' ' + M.perLuong : '—');
    setText(q('spread-sjcPct'), sjc && num(sjc.pct) ? C.fmtPct(sjc.pct, lang, 1, true) : '');
    setText(q('spread-ring'), ring ? C.fmtChg(ring.vnd, lang) + ' ' + M.perLuong : '—');
    setText(q('spread-ringPct'), ring && num(ring.pct) ? C.fmtPct(ring.pct, lang, 1, true) : '');
    setText(q('fx'), usdvnd() ? C.fmtInt(usdvnd(), lang) : '—');
    renderConv();
  }
  var heroQueued = false;
  function queueHero() { if (heroQueued) return; heroQueued = true; requestAnimationFrame(function () { heroQueued = false; renderHero(); }); }

  function renderStatus() {
    var st = q('status'), t = q('status-t'), banner = q('banner');
    var L = S.latest;
    if (!L) {
      if (S.failed) { setText(t, M.updatingShort + '…'); st && st.setAttribute('data-state', 'off'); if (banner) { banner.hidden = false; banner.textContent = M.updating; } }
      return;
    }
    if (banner) banner.hidden = true;
    var up = num(L.updated) ? L.updated : Date.parse(L.generated) / 1000;
    var age = Date.now() / 1000 - up;
    setText(t, M.updated + ' ' + C.fmtTime(up, lang) + ' · ' + C.ago(up, Date.now(), lang, X));
    if (st) st.setAttribute('data-state', age < 1800 ? 'ok' : 'stale');
  }

  // ------------------------------------------------------------------ brand tables
  function allItems() {
    var out = [];
    ((S.latest && S.latest.brands) || []).forEach(function (b) { (b.items || []).forEach(function (it) { out.push(it); }); });
    return out;
  }
  function renderFilters() {
    var brands = (S.latest && S.latest.brands) || [];
    var box = q('brands');
    if (box) {
      if (S.brand && !brands.some(function (b) { return b.id === S.brand; })) S.brand = '';
      var html = '<button type="button" class="gd-chip" aria-pressed="' + (S.brand === '') + '" data-brand="">' + esc(cfg.filters.all) + '</button>';
      brands.forEach(function (b) {
        html += '<button type="button" class="gd-chip' + (b.ok === false && !(b.items || []).length ? ' is-off' : '') + '" aria-pressed="' + (S.brand === b.id) + '" data-brand="' + esc(b.id) + '">' + esc(b.name || b.id) + '</button>';
      });
      box.innerHTML = html;
    }
    var sel = q('region');
    if (sel) {
      var seen = {}, codes = [];
      allItems().forEach(function (it) {
        if (S.brand && it.brand !== S.brand) return;
        var c = it.region == null ? '' : String(it.region);
        if (!seen[c]) { seen[c] = 1; codes.push(c); }
      });
      var order = ['HN', 'HCM', 'DN', 'MT', 'TN', 'DNB', ''];
      codes.sort(function (a, b) { return (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99); });
      if (S.region && codes.indexOf(S.region) < 0) S.region = '';
      sel.innerHTML = '<option value="">' + esc(cfg.filters.allRegions) + '</option>' + codes.map(function (c) {
        return '<option value="' + esc(c || '_') + '">' + esc(C.regionLabel(c, lang, undefined, X)) + '</option>';
      }).join('');
      sel.value = S.region;
    }
  }
  var SORT_KEYS = ['product', 'region', 'buy', 'sell', 'chg'];
  function chgCell(it, f) {
    var b = it.chgBuy, s = it.chgSell;
    var one = function (v, lbl) {
      if (!num(v)) return '';
      var cls = v > 0 ? 'is-up' : v < 0 ? 'is-down' : 'is-flat';
      return '<span class="gd-chg ' + cls + '">' + (lbl ? '<i>' + esc(lbl) + '</i>' : '') + (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + esc(C.fmtChg(v / f, lang)) + '</span>';
    };
    if (!num(b) && !num(s)) return '<span class="gd-muted">—</span>';
    if (b === s || !num(b) || !num(s)) return one(num(s) ? s : b, '');
    return one(b, M.buy) + one(s, M.sell);
  }
  function renderTables() {
    var box = q('tables');
    if (!box) return;
    var L = S.latest;
    if (!L) {
      if (S.failed) box.innerHTML = '<p class="gd-empty">' + esc(M.updating) + '</p>';
      return;
    }
    var f = S.unit === 'chi' ? 10 : 1;
    var unitLbl = S.unit === 'chi' ? M.unitChi : M.unitLuong;
    var cols = cfg.cols;
    var head = function () {
      return '<thead><tr>' + SORT_KEYS.map(function (k) {
        var on = S.sort.key === k;
        var aria = on ? (S.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
        var lbl = cols[k] + (k === 'buy' || k === 'sell' ? '' : '');
        return '<th scope="col" class="gd-th gd-th--' + k + '" aria-sort="' + aria + '"><button type="button" data-sort="' + k + '" aria-label="' + esc(M.sortBy + ' ' + cols[k]) + '">' + esc(lbl) +
          '<span class="gd-sort" aria-hidden="true">' + (on ? (S.sort.dir === 'asc' ? '↑' : '↓') : '↕') + '</span></button></th>';
      }).join('') + '</tr></thead>';
    };
    var out = '', shown = 0;
    (L.brands || []).forEach(function (b) {
      if (S.brand && b.id !== S.brand) return;
      var items = (b.items || []).filter(function (it) { return !S.region || (S.region === '_' ? !it.region : it.region === S.region); });
      if (!items.length) {
        if (b.ok === false && !(b.items || []).length) {
          out += '<section class="gd-brand gd-brand--off"><header class="gd-brand__h"><h3 class="gd-brand__n">' + esc(b.name || b.id) + '</h3><span class="gd-badge gd-badge--off">' + esc(M.noBrand) + '</span></header></section>';
        }
        return;
      }
      if (S.sort.key) items = C.sortRows(items, S.sort.key, S.sort.dir, lang);
      shown += items.length;
      var meta = (num(b.t) ? '<time class="gd-brand__t num">' + esc(M.updated + ' ' + C.fmtTime(b.t, lang)) + '</time>' : '') +
        (b.stale || b.ok === false ? '<span class="gd-badge gd-badge--stale">' + esc(M.stale) + '</span>' : '') +
        // republished price (the dealer's own board is not reachable): name the newspaper whose public widget we read
        (b.via ? (/^https:\/\//.test(b.viaUrl || '') ? '<a class="gd-brand__site gd-brand__via" href="' + esc(b.viaUrl) + '" target="_blank" rel="noopener nofollow">' : '<span class="gd-brand__site gd-brand__via">') + esc((lang !== 'vi' ? 'via ' : 'theo ') + b.via) + (/^https:\/\//.test(b.viaUrl || '') ? '</a>' : '</span>') : '') +
        (/^https:\/\//.test(b.site || '') ? '<a class="gd-brand__site" href="' + esc(b.site) + '" target="_blank" rel="noopener nofollow" aria-label="' + esc(M.site + ' ' + (b.name || b.id)) + '">' + esc(String(b.site).replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a>' : '');
      out += '<section class="gd-brand"><header class="gd-brand__h"><h3 class="gd-brand__n">' + esc(b.name || b.id) + '</h3><span class="gd-brand__u">' + esc(unitLbl) + '</span><span class="gd-brand__meta">' + meta + '</span></header>' +
        '<div class="gd-tbl-wrap"><table class="gd-tbl"><caption class="gd-sr">' + esc((b.name || b.id) + ' · ' + unitLbl) + '</caption>' + head() + '<tbody>' +
        items.map(function (it) {
          var buy = num(it.buy) ? C.fmtInt(it.buy / f, lang) : '—', sell = num(it.sell) ? C.fmtInt(it.sell / f, lang) : '—';
          return '<tr><th scope="row" class="gd-td gd-td--product" data-label="' + esc(cols.product) + '"><span class="gd-prod">' + esc(it.product) + '</span>' + (it.purity && String(it.product || '').indexOf(it.purity) < 0 ? '<span class="gd-purity">' + esc(it.purity) + '</span>' : '') + '</th>' +
            '<td class="gd-td gd-td--region" data-label="' + esc(cols.region) + '">' + esc(C.regionLabel(it.region, lang, it.regionName, X)) + '</td>' +
            '<td class="gd-td gd-td--buy num" data-label="' + esc(cols.buy) + '">' + buy + '</td>' +
            '<td class="gd-td gd-td--sell num" data-label="' + esc(cols.sell) + '">' + sell + '</td>' +
            '<td class="gd-td gd-td--chg num" data-label="' + esc(cols.chg) + '">' + chgCell(it, f) + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    });
    box.innerHTML = out && shown ? out : out + '<p class="gd-empty">' + esc(M.noRows) + '</p>';
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-brand')) { S.brand = t.getAttribute('data-brand'); renderFilters(); renderTables(); return; }
    if (t.hasAttribute('data-sort')) {
      var k = t.getAttribute('data-sort');
      if (S.sort.key === k) S.sort.dir = S.sort.dir === 'asc' ? 'desc' : 'asc';
      else S.sort = { key: k, dir: k === 'product' || k === 'region' ? 'asc' : 'desc' };
      renderTables();
      var again = root.querySelector('[data-sort="' + k + '"]');
      if (again) again.focus();
      return;
    }
    if (t.hasAttribute('data-unit')) {
      S.unit = t.getAttribute('data-unit');
      q('unit').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); });
      renderTables();
      return;
    }
    if (t.hasAttribute('data-range')) { CH.range = t.getAttribute('data-range'); t.parentNode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); }); drawChart(); return; }
    if (t.hasAttribute('data-tab')) { setTab(t.getAttribute('data-tab')); }
  });
  var regionSel = q('region');
  if (regionSel) regionSel.addEventListener('change', function () { S.region = regionSel.value; renderTables(); });

  // ------------------------------------------------------------------ converter
  var convEls = { amount: q('amount'), from: q('from'), basis: q('basis') };
  function basisPrice() {
    var h = hero(), b = convEls.basis ? convEls.basis.value : 'sjcSell';
    if (b === 'sjcSell') return h.sjc ? h.sjc.sell : null;
    if (b === 'sjcBuy') return h.sjc ? h.sjc.buy : null;
    if (b === 'ringSell') return h.ring ? h.ring.sell : null;
    var w = world(); return w ? w.vnd : null;
  }
  function renderConv() {
    if (!convEls.amount) return;
    var amt = C.parseNum(convEls.amount.value, lang), from = convEls.from.value, p = basisPrice();
    convEls.amount.setAttribute('aria-invalid', String(convEls.amount.value.trim() !== '' && amt == null));
    setText(q('basis-price'), num(p) ? C.fmtInt(p, lang) + ' ' + M.perLuong : '—');
    var r = C.convertAll(amt, from, num(p) ? p : null, usdvnd());
    var fmt = {
      luong: function (v) { return C.fmtNum(v, lang, 4); }, chi: function (v) { return C.fmtNum(v, lang, 3); },
      gram: function (v) { return C.fmtNum(v, lang, 3); }, oz: function (v) { return C.fmtNum(v, lang, 4); },
      vnd: function (v) { return C.fmtInt(v, lang) + ' ₫'; }, usd: function (v) { return '$' + C.fmtUsd(v, lang); },
    };
    Object.keys(fmt).forEach(function (k) {
      var el = q('out-' + k);
      setText(el, num(r[k]) ? fmt[k](r[k]) : '—');
      if (el) el.parentNode.classList.toggle('is-from', k === from);
    });
  }
  ['amount', 'from', 'basis'].forEach(function (k) { if (convEls[k]) convEls[k].addEventListener(k === 'amount' ? 'input' : 'change', renderConv); });

  // ------------------------------------------------------------------ summary
  function renderSummary() {
    var box = q('summary'), s = S.latest && S.latest.summary;
    if (!box) return;
    var text = s && typeof s[lang] === 'string' ? s[lang].trim() : '';
    box.hidden = !text;
    if (!text) return;
    setText(q('summary-body'), text);
    var t = q('summary-t');
    if (t && num(s.at)) { t.textContent = C.fmtTime(s.at, lang); t.setAttribute('datetime', new Date(s.at * 1000).toISOString()); }
  }

  // ------------------------------------------------------------------ latest.json
  function loadLatest() {
    return getJSON(cfg.data, true).then(function (d) {
      if (!d || typeof d !== 'object' || (!d.hero && !d.brands)) throw new Error('bad data');
      S.latest = d; S.failed = false; S.loadedAt = Date.now();
      renderFilters(); renderTables(); renderHero(); renderSummary(); renderStatus();
    }).catch(function () {
      S.failed = true; S.loadedAt = Date.now();
      if (!S.latest) { renderTables(); renderHero(); }
      renderStatus();
    });
  }

  // ------------------------------------------------------------------ live world tick (SSE)
  var es = null, esFails = 0;
  function startStream() {
    if (es || !window.EventSource || !cfg.stream) return;
    try { es = new EventSource(cfg.stream); } catch (e) { es = null; return; }
    es.onmessage = function (ev) {
      esFails = 0;
      var arr; try { arr = JSON.parse(ev.data); } catch (e) { return; }
      if (!Array.isArray(arr)) return;
      for (var i = arr.length - 1; i >= 0; i--) {
        var x = arr[i];
        if (x && x.s === 'FX:XAUUSD' && num(x.p) && x.p > 0) { S.live = { p: x.p, t: num(x.t) ? x.t : Date.now() / 1000 }; queueHero(); break; }
      }
    };
    es.onerror = function () {
      // the browser retries on its own; after repeated failures fall back to the 60 s polling only
      if (++esFails >= 3 || (es && es.readyState === 2)) stopStream();
    };
  }
  function stopStream() { if (es) { es.close(); es = null; } }
  window.addEventListener('pagehide', stopStream);
  window.addEventListener('pageshow', function (e) { if (e.persisted) { esFails = 0; startStream(); loadLatest(); } });

  // ------------------------------------------------------------------ charts (lightweight-charts, lazy)
  var CH = { el: q('chart'), lw: null, chart: null, series: [], tab: 'dom', range: '3M', id: 'pnj-sjc-hcm', hist: {}, index: null, ready: false };
  function loadLW() {
    if (window.LightweightCharts) return Promise.resolve(window.LightweightCharts);
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = CH.el.getAttribute('data-lw-src');
      s.async = true;
      s.onload = function () { window.LightweightCharts ? res(window.LightweightCharts) : rej(new Error('lw')); };
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function hist(id) {
    if (!CH.hist[id]) CH.hist[id] = getJSON(cfg.hist + encodeURIComponent(id) + '.json').catch(function (e) { delete CH.hist[id]; throw e; });
    return CH.hist[id];
  }
  function cssv(n, fb) { var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || fb; }
  function theme() {
    return {
      text: cssv('--color-ink-4', '#9a9a9a'), grid: cssv('--color-hairline', 'rgba(127,127,127,.15)'), gold: cssv('--color-accent', '#FFC72C'),
      blue: cssv('--color-info', '#6CB4FF'), ink: cssv('--color-series-2', '#8E9AAF'), up: cssv('--color-up', '#33D17A'), down: cssv('--color-down', '#FF5F57'),
    };
  }
  function chartMsg(s) { var m = q('chart-msg'); if (m) { m.textContent = s || ''; m.hidden = !s; } }
  function initChart() {
    if (!CH.el) return;
    chartMsg(M.chartLoading);
    loadLW().then(function (LW) {
      CH.lw = LW;
      var th = theme();
      CH.chart = LW.createChart(q('cv'), {
        autoSize: true,
        layout: { background: { type: LW.ColorType.Solid, color: 'transparent' }, textColor: th.text, fontFamily: 'Inter, "Be Vietnam Pro", system-ui, sans-serif', fontSize: 12, attributionLogo: true },
        grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } },
        rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.08 } },
        timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
        crosshair: { mode: LW.CrosshairMode.Magnet },
        handleScroll: { vertTouchDrag: false },
        localization: { locale: lang !== 'vi' ? 'en-US' : 'vi-VN', priceFormatter: function (v) { return CH.tab === 'world' ? C.fmtUsd(v, lang) : C.fmtCompactVnd(v, lang); } },
      });
      CH.chart.subscribeCrosshairMove(legend);
      CH.ready = true;
      drawChart();
      getJSON(cfg.hist + 'index.json').then(function (ix) { CH.index = ix; fillSeries(); }).catch(function () {});
    }).catch(function () { chartMsg(M.chartErr); });
  }
  function fillSeries() {
    var sel = q('series');
    if (!sel || !CH.index || !Array.isArray(CH.index.series)) return;
    var groups = {}, order = [];
    CH.index.series.forEach(function (s) {
      if (!s || !s.id || s.kind === 'world' || s.brand === 'world') return;
      var b = s.brandName || brandName(s.brand);
      if (!groups[b]) { groups[b] = []; order.push(b); }
      groups[b].push(s);
    });
    if (!order.length) return;
    sel.innerHTML = order.map(function (b) {
      return '<optgroup label="' + esc(b) + '">' + groups[b].map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (s.id === CH.id ? ' selected' : '') + '>' + esc(b + ' · ' + s.product + (s.region ? ' (' + C.regionLabel(s.region, lang, undefined, X) + ')' : '')) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    if (sel.value !== CH.id) { CH.id = sel.value; drawChart(); }
  }
  function brandName(id) {
    var b = ((S.latest && S.latest.brands) || []).filter(function (x) { return x.id === id; })[0];
    return b ? b.name : String(id || '').toUpperCase();
  }
  var seriesSel = q('series');
  if (seriesSel) seriesSel.addEventListener('change', function () { CH.id = seriesSel.value; drawChart(); });
  function setTab(tab) {
    CH.tab = tab;
    root.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === tab)); });
    var w = q('series-wrap'); if (w) w.hidden = tab !== 'dom';
    drawChart();
  }
  function clearSeries() { CH.series.forEach(function (s) { CH.chart.removeSeries(s.api); }); CH.series = []; }
  function line(label, color, data, opts) {
    var LW = CH.lw;
    var api = CH.chart.addSeries(opts && opts.area ? LW.AreaSeries : LW.LineSeries, Object.assign(opts && opts.area
      ? { lineColor: color, topColor: color + '55', bottomColor: color + '05', lineWidth: 2 }
      : { color: color, lineWidth: 2 }, { priceLineVisible: false, lastValueVisible: true, crosshairMarkerRadius: 4 }, opts && opts.dash ? { lineStyle: LW.LineStyle.Dashed } : {}));
    api.setData(data);
    CH.series.push({ api: api, label: label, color: color, data: data });
  }
  var pts = function (days, idx, fn) {
    var out = [];
    (days || []).forEach(function (r) { var v = fn ? fn(r) : r[idx]; if (num(v)) out.push({ time: r[0], value: v }); });
    return out;
  };
  var drawSeq = 0;
  function drawChart() {
    if (!CH.ready) return;
    var seq = ++drawSeq, tab = CH.tab, th = theme();
    var hex = function (c, fb) { return /^#[0-9a-f]{6}$/i.test(c) ? c : fb; };
    var gold = hex(th.gold, '#FFC72C'), blue = hex(th.blue, '#5B8DEF'), ink = hex(th.ink, '#9A9AA0');
    var need = tab === 'dom' ? [CH.id] : tab === 'world' ? ['world-xau'] : ['pnj-sjc-hcm', 'pnj-ring-hcm', 'world-xau'];
    chartMsg(M.chartLoading);
    Promise.all(need.map(function (id) { return hist(id).then(function (d) { return d; }, function () { return null; }); })).then(function (res) {
      if (seq !== drawSeq) return;
      clearSeries();
      var r = function (d) { return d && Array.isArray(d.days) ? C.sliceRange(d.days, CH.range) : []; };
      if (tab === 'dom') {
        var d = r(res[0]);
        line(M.sell, gold, pts(d, 8));
        line(M.buy, blue, pts(d, 4));
      } else if (tab === 'world') {
        line('XAU/USD', gold, pts(r(res[0]), 4), { area: true });
      } else {
        line(M.sjc, gold, pts(r(res[0]), 8));
        line(M.ring, blue, pts(r(res[1]), 8));
        line(M.world, ink, pts(r(res[2]), 0, C.worldRowVnd), { dash: true });
      }
      CH.chart.applyOptions({ localization: { priceFormatter: function (v) { return tab === 'world' ? C.fmtUsd(v, lang) : C.fmtCompactVnd(v, lang); } } });
      var any = CH.series.some(function (s) { return s.data.length; });
      chartMsg(any ? '' : (res.every(function (x) { return !x; }) ? M.chartErr : M.chartNone));
      CH.chart.timeScale().fitContent();
      legend(null);
    });
  }
  function legend(p) {
    var box = q('legend');
    if (!box || !CH.series.length) { if (box) box.innerHTML = ''; return; }
    var time = p && p.time ? p.time : null;
    var fmt = function (v) { return CH.tab === 'world' ? C.fmtUsd(v, lang) + ' USD/oz' : C.fmtInt(v, lang) + ' ' + M.perLuong; };
    var date = '';
    var items = CH.series.map(function (s) {
      var v = null;
      if (time && p.seriesData) { var x = p.seriesData.get(s.api); v = x ? x.value : null; }
      else if (s.data.length) { v = s.data[s.data.length - 1].value; date = date || s.data[s.data.length - 1].time; }
      return '<span class="gd-leg"><i style="background:' + esc(s.color) + '"></i>' + esc(s.label) + ' <b class="num">' + (num(v) ? esc(fmt(v)) : '—') + '</b></span>';
    });
    var t = time || date;
    var dl = typeof t === 'string' ? t.split('-').reverse().join('/') : '';
    box.innerHTML = (dl ? '<span class="gd-leg gd-leg--d num">' + esc(dl) + '</span>' : '') + items.join('');
  }
  document.addEventListener('bc:theme', function () {
    if (!CH.chart) return;
    var th = theme();
    CH.chart.applyOptions({ layout: { textColor: th.text }, grid: { vertLines: { color: th.grid }, horzLines: { color: th.grid } } });
    drawChart();
  });

  // ------------------------------------------------------------------ news
  function loadNews() {
    var list = q('news');
    if (!list) return;
    getJSON(cfg.news).then(function (f) {
      var items = C.goldNews(f && f.items, 8);
      if (!items.length) { list.innerHTML = '<li class="gd-empty">' + esc(M.newsNone) + '</li>'; return; }
      var now = Date.now();
      list.innerHTML = items.map(function (it) {
        return '<li class="gd-nw"><a href="' + esc(it.url) + '" target="_blank" rel="noopener nofollow"><span class="gd-nw__t">' + esc(it.title) + '</span><span class="gd-nw__m"><b>' + esc(it.source || '') + '</b>' +
          (num(it.ts) ? '<time datetime="' + new Date(it.ts * 1000).toISOString() + '" title="' + esc(C.fmtTime(it.ts, lang)) + '">' + esc(C.ago(it.ts, now, lang, X)) + '</time>' : '') + '</span></a></li>';
      }).join('');
    }).catch(function () { list.innerHTML = '<li class="gd-empty">' + esc(M.newsErr) + '</li>'; });
  }

  // ------------------------------------------------------------------ Telegram group link
  function loadTelegram() {
    var a = q('tg');
    if (!a || !cfg.cfg) return;
    getJSON(cfg.cfg, true).then(function (r) {
      var u = r && r.success && r.data ? r.data.telegram_url : null;
      a.href = C.telegramUrl(u, cfg.tg);
    }).catch(function () { a.href = C.telegramUrl(a.getAttribute('href'), cfg.tg); });
  }

  // ------------------------------------------------------------------ boot
  renderConv();
  loadLatest().then(startStream);
  loadTelegram();
  whenNear(CH.el, initChart);
  whenNear(q('news'), loadNews);
  setInterval(function () {
    if (document.visibilityState === 'hidden') return;
    loadLatest();
  }, 60000);
  setInterval(function () { renderStatus(); var l = root.querySelector('[data-gd-live]'); if (l && S.live && Date.now() / 1000 - S.live.t > 90) l.hidden = true; }, 30000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - S.loadedAt > 60000) loadLatest();
  });
})();
