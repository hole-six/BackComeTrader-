/* BackComTrader chart — "Định giá" (valuation): index P/E and Shiller CAPE in their own sub-panes.
 * Data: our static snapshots /data/analysis/index-pe/summary.json + /data/analysis/index-pe/<key>.json (daily server job).
 * Pure part (symbol → key, bar alignment, legend text, quick-switch list) is UMD: module.exports in Node for devtools,
 * window.BCValuation in the browser. create(h) is the per-pane runtime, owned by chart-layers.js (same host object `h`).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCValuation = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400;
  const MAX_AGE = 45 * DAY; // an observation older than this (vs the bar) is not carried forward
  const COLORS = { pe: '#42a5f5', cape: '#ffa726', mean: '#8b949e', hi: '#ef5350', lo: '#26a69a' };
  const METRICS = ['pe', 'cape'];

  // ---------- symbol → index key ----------
  // Rule keys (nas100, de40) follow the reference naming; LOCAL maps them to the file names our server writes.
  const KEY_RULES = [
    ['vnindex', /^VNINDEX$/],
    ['vn30', /^VN30(F.*)?$/],
    ['sp500', /^(SP500|SPX500USD|SPX500|US500|SPX|ES|MES)$/],
    ['nas100', /^(XYZ100|NAS100USD|NAS100|US100|NDX|NQ)$/],
    ['jp225', /^(JP225|JP225USD|JP225YJPY|NIKKEI225|NIKKEI|N225)$/],
    ['de40', /^(DE30EUR|DE40EUR|DE30|DE40|GER40|GER30|DAX)$/],
  ];
  const LOCAL = { nas100: 'ndx', de40: 'dax' };
  const symCore = (sym) => String((sym && sym.id) || sym || '').replace(/^[a-z0-9]+:/i, '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  function indexPeKey(sym) { const s = symCore(sym); if (!s) return null; const r = KEY_RULES.find((x) => x[1].test(s)); return r ? r[0] : null; }
  function indexCapeKey(sym) { return indexPeKey(sym) === 'sp500' ? 'sp500_cape' : null; }
  const localKey = (k) => (k ? LOCAL[k] || k : null);
  /** File keys for a chart symbol: { pe: 'vnindex'|…|null, cape: 'sp500_cape'|null } (our server's names). */
  function keysFor(sym) { return { pe: localKey(indexPeKey(sym)), cape: indexCapeKey(sym) }; }

  // ---------- quick-switch list ----------
  // Our chart ids: M:SPX has daily history back to 1927 (best for a long P/E overlay); relay ids for the rest.
  const QUICK = [
    { key: 'vnindex', sym: 'VN:VNINDEX', name: 'VN-Index' },
    { key: 'vn30', sym: 'VN:VN30', name: 'VN30' },
    { key: 'sp500', sym: 'M:SPX', name: 'S&P 500' },
    { key: 'ndx', sym: 'M:NDX', name: 'Nasdaq 100' },
    { key: 'jp225', sym: 'M:N225', name: 'Nikkei 225' },
    { key: 'dax', sym: 'M:DAX', name: 'DAX' },
  ];
  const NAMES = QUICK.reduce((o, q) => { o[q.key] = q.name; return o; }, { sp500_cape: 'S&P 500' });
  /** Indices offered as quick-switch targets: only keys the summary lists, minus the index already shown. */
  function quickList(avail, curKey) {
    const has = avail instanceof Set ? (k) => avail.has(k) : Array.isArray(avail) ? (k) => avail.includes(k) : (k) => !!(avail && avail[k]);
    return QUICK.filter((q) => has(q.key) && q.key !== curKey);
  }

  // ---------- data ----------
  const dayKey = (ms) => Math.floor((ms - 12.75 * 3600000) / 86400000); // daily cache key, same rule as the hub
  const utcSec = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 : NaN; };
  /** Snapshot rows → [{t: UTC-midnight sec, pe}] (pe > 0 only, ascending, one per day). */
  function peRows(json) {
    const out = [];
    for (const r of (json && json.data) || []) { const v = +r.pe; const t = utcSec(r.time); if (!(v > 0) || !Number.isFinite(t)) continue; out.push({ t, pe: v }); }
    out.sort((a, b) => a.t - b.t);
    return out.filter((r, k) => k === out.length - 1 || out[k + 1].t !== r.t);
  }
  /** 10-year band from the snapshot stats: mean10 ‖ mean, std10 ‖ std, pct10 ‖ pct (0–100). */
  function peStats(json) {
    const s = (json && json.stats) || {}; const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
    const mean = num(s.mean10 != null ? s.mean10 : s.mean), std = num(s.std10 != null ? s.std10 : s.std);
    return { last: num(s.last), lastDate: s.last_date || null, mean, std: mean == null ? null : std, pct: num(s.pct10 != null ? s.pct10 : s.pct) };
  }
  /** Alignment: each bar takes the last observation dated before the NEXT bar opens (the last bar: the latest one);
   *  observations more than 45 days older than the bar give whitespace (null). barTimes and row.t in seconds. */
  function peAlign(barTimes, rows, maxAge) {
    const age = maxAge == null ? MAX_AGE : maxAge; const out = new Array(barTimes.length).fill(null);
    let j = -1;
    for (let k = 0; k < barTimes.length; k++) {
      const next = k + 1 < barTimes.length ? barTimes[k + 1] : Infinity;
      while (j + 1 < rows.length && rows[j + 1].t < next) j++;
      if (j < 0) continue;
      const r = rows[j]; if (barTimes[k] - r.t > age) continue;
      out[k] = r.pe;
    }
    return out;
  }
  // ---------- text ----------
  const TXT = {
    vi: { pct: 'phân vị 10N', mean: 'TB10N', hi: '+1σ', lo: '−1σ' },
    en: { pct: '10Y pct', mean: '10Y avg', hi: '+1σ', lo: '−1σ' },
  };
  const tx = (lang) => TXT[lang === 'en' ? 'en' : 'vi'];
  const f2 = (v) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toFixed(2));
  /** Pane legend: "P/E · VN-Index 10.45 · phân vị 10N 1%". */
  function valLegend(metric, name, value, pct, lang) {
    const head = (metric === 'cape' ? 'CAPE' : 'P/E') + (name ? ' · ' + name : '');
    return head + ' ' + f2(value) + (pct == null || !Number.isFinite(+pct) ? '' : ' · ' + tx(lang).pct + ' ' + Math.round(+pct) + '%');
  }
  const meanLabel = (mean, lang) => tx(lang).mean + ' ' + f2(mean);

  // ---------- catalogue (category "valuation"; wording is ours) ----------
  const CATALOG = [
    { id: 'pe', cat: 'valuation', label: 'P/E', desc: { vi: 'P/E của cả chỉ số, đặt cạnh trung bình 10 năm và dải ±1 độ lệch chuẩn (khung D1/W/M)', en: 'Index-wide P/E against its 10-year average and ±1 standard deviation band (D1/W/M)' }, gate: (sym) => !!keysFor(sym).pe },
    { id: 'cape', cat: 'valuation', label: 'CAPE', desc: { vi: 'CAPE (P/E Shiller): giá chia lợi nhuận thực bình quân 10 năm, ít bị bóp méo khi lợi nhuận sụt ở đáy suy thoái', en: 'CAPE (Shiller P/E): price over 10-year average real earnings, less distorted when profits collapse in a recession' }, gate: (sym) => !!keysFor(sym).cape },
  ];

  // ================= browser runtime =================
  const BASE = '/data/analysis/index-pe/';
  let sumP = null; const fileP = {}; const toasted = {};
  function getJson(url) { return fetch(url, { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); }); }
  /** summary.json once per page and day; resolves { ok, items: {key: item}, err }. Never rejects. */
  function summary() {
    if (!sumP) {
      sumP = getJson(BASE + 'summary.json?d=' + dayKey(Date.now())).then((j) => {
        const items = {}; for (const it of (j && j.items) || []) if (it && it.key) items[it.key] = it;
        return { ok: true, items };
      }, (e) => { setTimeout(() => { sumP = null; summary.cur = null; }, 60000); /* retry a failed summary after a minute */ return { ok: false, items: {}, err: e }; });
      sumP.then((s) => { summary.cur = s; });
    }
    return sumP;
  }
  summary.cur = null;
  function series(key) {
    if (!fileP[key]) { fileP[key] = getJson(BASE + encodeURIComponent(key) + '.json?d=' + dayKey(Date.now())); fileP[key].catch(() => { delete fileP[key]; }); }
    return fileP[key];
  }

  function create(h) {
    const { chart, LWC, ctx, T } = h;
    const LANG = ctx.LANG;
    const cell = () => h.cell();
    const esc = ctx.esc, ic = ctx.ic;
    let destroyed = false;
    const st = {}; METRICS.forEach((m) => { st[m] = { key: null, status: 'off', rows: null, stats: null, freq: '', item: null, src: '', aligned: null, series: null, seq: 0, applied: 0 }; });
    const isOn = (m) => !!(cell().ov && cell().ov[m]);
    const dayTf = () => h.tfSec() >= DAY;
    const timeChart = () => !h.isNonTime();
    const wantKey = (m) => (isOn(m) && timeChart() ? keysFor(h.sym())[m] : null);

    function detachOne(m) {
      const s = st[m];
      if (s.series) { try { chart.removeSeries(s.series); } catch (e) { /* gone with its pane */ } s.series = null; }
    }
    function clear(m) { detachOne(m); const s = st[m]; s.seq++; s.key = null; s.status = 'off'; s.rows = null; s.stats = null; s.aligned = null; s.item = null; }
    function align(m) {
      const s = st[m]; if (!s.rows) return;
      const d = h.disp(); const times = d.map((b) => b.time); const vals = peAlign(times, s.rows);
      s.aligned = times.map((t, k) => (vals[k] == null ? { time: t } : { time: t, value: vals[k] }));
      while (s.aligned.length && s.aligned[s.aligned.length - 1].value == null) s.aligned.pop();
      if (s.series) { try { s.series.setData(s.aligned); } catch (e) { /* noop */ } }
    }
    function attachOne(m) {
      const s = st[m];
      if (s.series || s.status !== 'ok' || !s.rows || s.key !== wantKey(m) || !dayTf()) return;
      align(m); if (!s.aligned || !s.aligned.length) return;
      const band = s.stats && s.stats.mean != null ? s.stats : null;
      const ser = chart.addSeries(LWC.LineSeries, {
        color: COLORS[m], lineWidth: 2, lineType: s.freq === 'monthly' ? LWC.LineType.WithSteps : LWC.LineType.Simple,
        priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: true, title: '',
        priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
        autoscaleInfoProvider: (orig) => {
          const r = orig(); if (!band) return r;
          const lo = band.mean - (band.std || 0), hi = band.mean + (band.std || 0);
          if (!r || !r.priceRange) return { priceRange: { minValue: lo, maxValue: hi } };
          return Object.assign({}, r, { priceRange: { minValue: Math.min(r.priceRange.minValue, lo), maxValue: Math.max(r.priceRange.maxValue, hi) } });
        },
      }, chart.panes().length);
      ser.priceScale().applyOptions({ scaleMargins: { top: 0.12, bottom: 0.1 } });
      ser.setData(s.aligned);
      if (band) {
        const X = tx(LANG);
        ser.createPriceLine({ price: band.mean, color: COLORS.mean, lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: true, title: X.mean });
        if (band.std) {
          ser.createPriceLine({ price: band.mean + band.std, color: COLORS.hi, lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, axisLabelVisible: true, title: X.hi });
          ser.createPriceLine({ price: band.mean - band.std, color: COLORS.lo, lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, axisLabelVisible: false, title: X.lo });
        }
      }
      s.series = ser;
    }

    // ---- history backfill: page older price bars until they cover the P/E history (≤ 8 pages, 250 ms apart) ----
    // one run per pane · symbol · TF, shared by P/E and CAPE (it targets the earliest history of the two)
    let fillSig = '', filling = false;
    async function backfill() {
      const sig = h.sym().id + '|' + h.tf();
      if (filling || fillSig === sig || !h.loadOlder) return; fillSig = sig; filling = true;
      try { await fillLoop(sig); } finally { filling = false; if (!destroyed && h.sym().id + '|' + h.tf() !== sig) backfill(); }
    }
    async function fillLoop(sig) {
      const start = () => Math.min(...METRICS.map((m) => (st[m].status === 'ok' && st[m].rows && st[m].rows.length ? st[m].rows[0].t : Infinity)));
      for (let page = 0; page < 8; page++) {
        const b = h.bars(); if (!b.length || start() >= b[0].time) return;
        const first = b[0].time;
        const ok = await h.loadOlder();
        if (destroyed || h.sym().id + '|' + h.tf() !== sig) return;
        if (!ok || !h.bars().length || h.bars()[0].time >= first) return; // history exhausted / source cannot page
        await new Promise((r) => setTimeout(r, 250));
        if (destroyed || h.sym().id + '|' + h.tf() !== sig) return;
      }
    }

    // ---- main entry: (re)evaluate both metrics for the current symbol / TF / chart type ----
    function refresh() {
      if (destroyed) return;
      let need = false, leg = false;
      for (const m of METRICS) {
        const s = st[m]; const want = wantKey(m);
        if (!want) { if (s.series) need = true; if (s.status !== 'off') { clear(m); leg = true; } continue; }
        if (!dayTf()) { if (s.series) { detachOne(m); need = true; } if (s.key !== want) { s.seq++; s.rows = null; s.stats = null; s.item = null; s.key = want; } if (s.status !== 'tf') leg = true; s.status = 'tf'; continue; }
        if (s.key === want && s.rows) {
          s.status = 'ok'; align(m);
          if (!s.series) need = true;
          backfill();
          continue;
        }
        if (s.key === want && s.status === 'loading') continue;
        if (s.series) need = true;
        clear(m); s.key = want; s.status = 'loading'; leg = true; const my = s.seq;
        Promise.all([summary(), series(want).then((j) => j, (e) => ({ __err: e }))]).then(([sum, j]) => {
          if (destroyed || my !== s.seq) return;
          if (j.__err) {
            s.status = sum.ok && !sum.items[want] ? 'na' : 'err';
            if (s.status === 'err' && !toasted[want]) { toasted[want] = 1; ctx.toast(m === 'cape' ? T.valFailCape : T.valFailPe); }
            h.legend(); return;
          }
          const rows = peRows(j); if (!rows.length) { s.status = 'na'; h.legend(); return; }
          s.rows = rows; s.stats = peStats(j); s.freq = j.freq || (sum.items[want] || {}).freq || ''; s.item = sum.items[want] || null;
          s.src = j.source || (s.item && s.item.source) || ''; s.status = 'ok';
          if (!dayTf()) { s.status = 'tf'; h.legend(); return; }
          h.rebuild(); h.legend(); if (!filling) fillSig = ''; backfill();
        });
      }
      if (need) h.rebuild();
      if (need || leg) { h.legend(); h.relayout(); }
    }

    // ---- sub-pane height: stored as a ratio to the price pane (cell.ocPaneSF[metric], 4 dp) ----
    function paneOf(m) { const s = st[m]; if (!s.series) return -1; return chart.panes().findIndex((p) => p.getSeries && p.getSeries().includes(s.series)); }
    function paneSF(pane, base0) {
      for (const m of METRICS) {
        const s = st[m]; if (!s.series || !pane.getSeries || !pane.getSeries().includes(s.series)) continue;
        const r = cell().ocPaneSF && cell().ocPaneSF[m];
        const sf = r > 0 ? Math.max(0.05, r * base0) : null; s.applied = sf || 1; return sf;
      }
      return null;
    }
    function onPaneResize() {
      const panes = chart.panes(); if (panes.length < 2) return;
      let changed = false;
      for (const m of METRICS) {
        const k = paneOf(m); if (k < 1) continue;
        let cur = 0, base = 0; try { cur = panes[k].getStretchFactor(); base = panes[0].getStretchFactor(); } catch (e) { continue; }
        if (!(cur > 0) || !(base > 0) || !(st[m].applied > 0) || Math.abs(cur - st[m].applied) / st[m].applied < 0.01) continue;
        st[m].applied = cur; const c = cell(); c.ocPaneSF = Object.assign({}, c.ocPaneSF || {}); c.ocPaneSF[m] = Math.round(cur / base * 1e4) / 1e4; changed = true;
      }
      if (changed) ctx.save();
    }

    // ---- legend ----
    const displayName = (m) => { const s = st[m]; const k = m === 'cape' ? keysFor(h.sym()).pe : s.key; return NAMES[k] || (s.item && s.item.name) || ''; };
    function lastValue(m) { const s = st[m]; if (s.stats && s.stats.last != null) return s.stats.last; const r = s.rows; return r && r.length ? r[r.length - 1].pe : null; }
    function paneLegendHtml() {
      if (cell().s.legend === false) return '';
      return METRICS.map((m) => {
        const s = st[m]; const idx = paneOf(m); if (idx < 1) return '';
        const nm = displayName(m); const txt = valLegend(m, nm, lastValue(m), s.stats && s.stats.pct, LANG);
        const txtHtml = nm ? esc(txt).split(esc(' · ' + nm)).join(`<span class="ch-val-nm">${esc(' · ' + nm)}</span>`) : esc(txt); // the index name hides on phones
        const tip = s.stats && s.stats.mean != null ? meanLabel(s.stats.mean, LANG) + (s.stats.std ? ' · σ ' + f2(s.stats.std) : '') : '';
        return `<div class="ch-plg" data-pane="${idx}"><div class="ch-lrow ch-val-row" data-ov="${m}"><span class="ch-lyr-dot" style="background:${COLORS[m]}"></span><span class="ch-lname" title="${esc(tip)}">${txtHtml}</span>${s.src ? `<small class="ch-lyr-own" title="${esc(s.src)}">${esc(s.src)}</small>` : ''}<span class="ch-lact"><button type="button" data-ov-rm="${m}" title="${esc(T.remove)}">${ic('x')}</button></span></div></div>`;
      }).join('');
    }
    // rows in the price-pane legend for a valuation overlay that is on but cannot draw here (minute/hour TF)
    function legendHtml() {
      if (cell().s.legend === false) return '';
      return METRICS.filter((m) => st[m].status === 'tf' && isOn(m)).map((m) => `<div class="ch-lrow ch-lyr is-off ch-val-row" data-ov="${m}"><span class="ch-lyr-dot" style="background:${COLORS[m]}"></span><span class="ch-lname">${m === 'cape' ? 'CAPE' : 'P/E'}</span><span class="ch-lyr-v">${esc(T.valTfOnly)}</span><span class="ch-lact"><button type="button" data-ov-rm="${m}" title="${esc(T.remove)}">${ic('x')}</button></span></div>`).join('');
    }

    // ---- menu model (Định giá tab) ----
    function menuInfo() {
      const sym = h.sym(); const keys = keysFor(sym); const sum = summary.cur;
      return {
        keys, sum, loading: !sum, cur: keys.pe,
        has: (k) => !!(sum && sum.ok && k && sum.items[k]),
        status: (m) => st[m].status, on: isOn, dayTf: dayTf(), timeChart: timeChart(),
        quick: sum && sum.ok ? quickList(sum.items, keys.pe) : [],
        item: (k) => (sum && sum.items[k]) || null, name: (k) => NAMES[k] || (sum && sum.items[k] && sum.items[k].name) || k,
      };
    }

    return {
      refresh, attach() { METRICS.forEach(attachOne); }, detach() { METRICS.forEach(detachOne); },
      realign() { let any = false; METRICS.forEach((m) => { if (st[m].status === 'ok' && st[m].rows) { align(m); any = true; } }); return any; },
      paneLegendHtml, legendHtml, paneSF, onPaneResize, menuInfo, summary, state: st,
      count: () => METRICS.filter(isOn).length,
      destroy() { destroyed = true; METRICS.forEach((m) => { st[m].seq++; detachOne(m); }); },
    };
  }

  return { DAY, MAX_AGE, COLORS, METRICS, KEY_RULES, LOCAL, QUICK, NAMES, CATALOG, symCore, indexPeKey, indexCapeKey, localKey, keysFor, quickList, dayKey, utcSec, peRows, peStats, peAlign, valLegend, meanLabel, summary, create };
});
