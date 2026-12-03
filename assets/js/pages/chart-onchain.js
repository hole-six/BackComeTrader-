/* BackComTrader chart — "Onchain": daily on-chain series for BTC and ETH (NUPL, MVRV and its percentile, realized price,
 * exchange flows, active addresses, hash rate, Puell …), each drawn as its own series, most in their own sub-pane.
 * Data: our static files /data/hub/onchain/index.json + /data/hub/onchain/<btc|eth>/<metric>.json, written every 6 h by
 * server/integrations/hub-onchain.mjs from the Coin Metrics Community API (daily values, not real time).
 * Pure part (symbol → asset, day alignment, NUPL zones, number formats) is UMD: module.exports in Node for devtools,
 * window.BCOnchain in the browser. create(h) is the per-pane runtime, owned by chart-layers.js (same host object `h`).
 * Per-pane flags: cell.ov['oc_<id>'] (shared with the other data overlays); sub-pane heights: cell.ocPaneSF['oc_<id>'].
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCOnchain = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400;
  const KP = 'oc_';
  const key = (id) => KP + id;
  const BOTH = ['btc', 'eth'], BTC = ['btc'];

  // ---------- catalogue (menu order). pane 'main' = on the price pane; file = data file it reads ----------
  const CATALOG = [
    { id: 'nupl', short: 'NUPL', color: '#facc15', assets: BOTH, file: 'nupl', fmt: 'pct',
      name: { vi: 'NUPL — lãi/lỗ chưa chốt của toàn mạng', en: 'NUPL — network-wide unrealized profit/loss' },
      desc: { vi: 'Phần vốn hóa đang “lãi trên giấy”: 1 − vốn hóa thực / vốn hóa thị trường. Màu theo vùng tâm lý', en: 'Share of market cap held as paper profit: 1 − realized cap / market cap. Coloured by sentiment zone' } },
    { id: 'mvrv', short: 'MVRV', color: '#f0b90b', assets: BOTH, file: 'mvrv', refs: [[1, '#26a69a', '1.0'], [3.5, '#ef5350', '3.5']],
      name: { vi: 'MVRV — vốn hóa thị trường / vốn hóa thực', en: 'MVRV — market cap / realized cap' },
      desc: { vi: 'Dưới 1: giá thấp hơn giá vốn trung bình của toàn mạng; trên 3.5: vùng quá nóng trong lịch sử', en: 'Below 1: price under the network’s average cost basis; above 3.5: historically overheated' } },
    { id: 'mvrvp', short: 'MVRV %', color: '#e3a008', assets: BOTH, file: 'mvrvp', fmt: 'pct', refs: [[10, '#26a69a', '10%'], [90, '#ef5350', '90%']],
      name: { vi: 'Phân vị MVRV (so với toàn bộ lịch sử)', en: 'MVRV percentile (vs all history)' },
      desc: { vi: 'MVRV hôm nay đứng ở phân vị bao nhiêu so với mọi ngày trước đó (từ năm thứ 2 của dữ liệu)', en: 'Where today’s MVRV ranks among every earlier day (from the second year of data on)' } },
    { id: 'mvrvz', short: 'MVRV-Z', color: '#fb923c', assets: BOTH, file: 'mvrvz', refs: [[0, '#8b949e', '0'], [7, '#ef5350', '7']],
      name: { vi: 'MVRV Z-Score', en: 'MVRV Z-Score' },
      desc: { vi: '(Vốn hóa thị trường − vốn hóa thực) / độ lệch chuẩn của vốn hóa thị trường tới ngày đó', en: '(Market cap − realized cap) / standard deviation of market cap up to that day' } },
    { id: 'rprice', short: 'Realized', color: '#9b6dff', assets: BOTH, file: 'rprice', pane: 'main',
      name: { vi: 'Giá thực (realized price) — trên biểu đồ giá', en: 'Realized price — on the price pane' },
      desc: { vi: 'Giá vốn trung bình của mọi đồng coin theo lần di chuyển cuối trên chuỗi', en: 'Average cost basis of all coins, valued when they last moved on-chain' } },
    { id: 'rpbands', short: 'RP bands', color: '#42a5f5', assets: BOTH, file: 'rprice', pane: 'main', mult: [[1, '#9b6dff', 0], [2, '#42a5f5', 2], [3, '#ef5350', 2]],
      name: { vi: 'Dải giá thực ×1 / ×2 / ×3 — trên biểu đồ giá', en: 'Realized price bands ×1 / ×2 / ×3 — on the price pane' },
      desc: { vi: 'Giá thực nhân 1, 2 và 3 lần: các mốc định giá thường gặp ở đáy và đỉnh chu kỳ', en: 'Realized price times 1, 2 and 3: levels often seen at cycle bottoms and tops' } },
    { id: 'nf', short: 'Net flow', color: '#26a69a', assets: BOTH, file: 'nf', kind: 'hist', fmt: 'vol',
      name: { vi: 'Dòng ròng vào/ra sàn', en: 'Exchange net flow' },
      desc: { vi: 'Coin nạp vào sàn trừ coin rút ra mỗi ngày. Đỏ: nạp ròng (áp lực bán), xanh: rút ròng', en: 'Coins deposited to exchanges minus coins withdrawn, per day. Red: net inflow (sell pressure), green: net outflow' } },
    { id: 'nfp', short: 'Flow 7D/30D', color: '#26a69a', assets: BOTH, file: 'nfp', fmt: 'pct2', two: ['#26a69a', '#ff9800'], refs: [[0, '#8b949e', '0%']],
      name: { vi: 'Áp lực dòng sàn 7 ngày / 30 ngày (%)', en: 'Exchange flow pressure 7D / 30D (%)' },
      desc: { vi: 'Dòng ròng cộng dồn 7 và 30 ngày, tính bằng % số dư trên sàn lúc đầu kỳ. Dương: coin đang đổ về sàn', en: '7- and 30-day cumulative net flow as % of the exchange balance at the start. Positive: coins moving onto exchanges' } },
    { id: 'res', short: 'Reserve (M)', color: '#42a5f5', assets: BOTH, file: 'res', fmt: 'vol', div: 1e6,
      name: { vi: 'Số dư trên sàn', en: 'Exchange balance' },
      desc: { vi: 'Tổng số coin nằm trong ví các sàn mà Coin Metrics theo dõi', en: 'Coins held in the exchange wallets Coin Metrics tracks' } },
    { id: 'aa', short: 'Active addr (K)', color: '#26c6da', assets: BOTH, file: 'aa', fmt: 'vol', div: 1e3,
      name: { vi: 'Địa chỉ hoạt động', en: 'Active addresses' },
      desc: { vi: 'Số địa chỉ gửi hoặc nhận trong ngày', en: 'Addresses that sent or received during the day' } },
    { id: 'hr', short: 'Hash rate', color: '#ff9800', assets: BTC, file: 'hr', unit: ' EH/s',
      name: { vi: 'Hash rate (EH/s)', en: 'Hash rate (EH/s)' },
      desc: { vi: 'Sức mạnh tính toán ước tính của mạng Bitcoin', en: 'Estimated computing power securing Bitcoin' } },
    { id: 'puell', short: 'Puell', color: '#ab47bc', assets: BTC, file: 'puell', refs: [[0.5, '#26a69a', '0.5'], [4, '#ef5350', '4']],
      name: { vi: 'Puell Multiple', en: 'Puell Multiple' },
      desc: { vi: 'Doanh thu phát hành của thợ đào hôm nay so với trung bình 365 ngày', en: 'Miners’ issuance revenue today against its 365-day average' } },
  ];
  const BY_ID = CATALOG.reduce((o, c) => { o[c.id] = c; return o; }, {});
  const IDS = CATALOG.map((c) => c.id);
  const owns = (k) => typeof k === 'string' && k.indexOf(KP) === 0 && !!BY_ID[k.slice(KP.length)];

  // ---------- symbol → asset ----------
  const symCore = (sym) => String((sym && sym.id) || sym || '').replace(/^[a-z0-9]+:/i, '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  /** 'btc' | 'eth' | null. Spot and perps quoted in USD stablecoins (BTCUSDT, HL:BTC, ETHUSDC, BTCUSD …). */
  function assetOf(sym) {
    if (sym && sym.cat && sym.cat !== 'crypto') return null;
    const s = symCore(sym);
    if (/^(BTC|XBT)(USDT|USDC|USD|FDUSD|PERP|USDTPERP)?$/.test(s)) return 'btc';
    if (/^ETH(USDT|USDC|USD|FDUSD|PERP|USDTPERP)?$/.test(s)) return 'eth';
    return null;
  }

  // ---------- data ----------
  const utcSec = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 : NaN; };
  /** File rows [[d, v (, v2)]] → [{t: UTC-midnight sec, v, v2}] ascending (non-finite values → null). */
  function rowsOf(json) {
    const out = [];
    for (const r of (json && json.rows) || []) {
      const t = utcSec(r[0]); if (!Number.isFinite(t)) continue;
      const v = r[1] == null || !Number.isFinite(+r[1]) ? null : +r[1], v2 = r.length > 2 && r[2] != null && Number.isFinite(+r[2]) ? +r[2] : null;
      if (v == null && v2 == null) continue;
      out.push({ t, v, v2 });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }
  /** Exact-day alignment (no carry-forward): each bar gets the row of its own UTC day, else null. */
  function alignDaily(barTimes, rows) {
    const m = new Map(); for (const r of rows) m.set(Math.floor(r.t / DAY), r);
    return barTimes.map((t) => m.get(Math.floor(t / DAY)) || null);
  }
  // NUPL sentiment zones (value as a ratio)
  const ZONES = [
    { max: 0, key: 'cap', color: '#ef5350', vi: 'Đầu hàng', en: 'Capitulation' },
    { max: 0.25, key: 'hope', color: '#fb923c', vi: 'Hy vọng / sợ hãi', en: 'Hope / fear' },
    { max: 0.5, key: 'opt', color: '#facc15', vi: 'Lạc quan / lo âu', en: 'Optimism / anxiety' },
    { max: 0.75, key: 'belief', color: '#26a69a', vi: 'Niềm tin / phủ nhận', en: 'Belief / denial' },
    { max: Infinity, key: 'eup', color: '#42a5f5', vi: 'Hưng phấn / tham lam', en: 'Euphoria / greed' },
  ];
  const nuplZone = (v) => (v == null || !Number.isFinite(v) ? null : ZONES.find((z) => v < z.max) || ZONES[ZONES.length - 1]);

  // ---------- number formats ----------
  function compact(v) {
    if (v == null || !Number.isFinite(+v)) return '—'; const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e9) return s + (a / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return s + (a / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return s + (a / 1e3).toFixed(1) + 'K';
    return s + a.toFixed(a >= 100 ? 0 : 2);
  }
  /** Value text for a catalogue entry (raw file value; NUPL is a ratio shown as %). */
  function fmtVal(def, v) {
    if (v == null || !Number.isFinite(+v)) return '—';
    if (def.id === 'nupl') return (v * 100).toFixed(1) + '%';
    if (def.fmt === 'pct') return (+v).toFixed(1) + '%';
    if (def.fmt === 'pct2') return ((v >= 0 ? '+' : '') + (+v).toFixed(2)) + '%';
    if (def.fmt === 'vol') return (def.kind === 'hist' && v > 0 ? '+' : '') + compact(+v);
    if (def.pane === 'main') return '$' + (+v).toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : 2 });
    return (+v).toFixed(v >= 100 ? 0 : 2) + (def.unit || '');
  }
  const dm = (t) => { const d = new Date(t * 1000); return d.getUTCDate() + '/' + (d.getUTCMonth() + 1); };

  // ================= browser runtime =================
  const BASE = '/data/hub/onchain/';
  const dayKey = (ms) => Math.floor(ms / 21600000); // files are rewritten every 6 h
  let idxP = null; const fileP = {}; const toasted = {};
  function getJson(url) { return fetch(url, { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); }); }
  /** index.json once per page and 6 h; resolves { ok, assets, err }. Never rejects. */
  function index() {
    if (!idxP) {
      idxP = getJson(BASE + 'index.json?d=' + dayKey(Date.now())).then((j) => ({ ok: true, assets: (j && j.assets) || {}, source: (j && j.source) || '' }),
        (e) => { setTimeout(() => { idxP = null; index.cur = null; }, 60000); return { ok: false, assets: {}, err: e }; });
      idxP.then((s) => { index.cur = s; });
    }
    return idxP;
  }
  index.cur = null;
  /** One file per asset + metric, shared by every pane (in-flight de-duplicated). */
  function file(asset, metric) {
    const k = asset + '/' + metric;
    if (!fileP[k]) { fileP[k] = getJson(BASE + k + '.json?d=' + dayKey(Date.now())).then((j) => ({ rows: rowsOf(j), source: j.source || '' })); fileP[k].catch(() => { delete fileP[k]; }); }
    return fileP[k];
  }

  function create(h) {
    const { chart, LWC, ctx, T } = h;
    const LANG = ctx.LANG === 'en' ? 'en' : 'vi';
    const cell = () => h.cell();
    const esc = ctx.esc, ic = ctx.ic;
    let destroyed = false;
    const st = {}; IDS.forEach((id) => { st[id] = { status: 'off', want: '', rows: null, src: '', series: [], refs: [], seq: 0, applied: 0, last: null }; });
    const isOn = (id) => !!(cell().ov && cell().ov[key(id)]);
    const isD1 = () => h.tf() === '1d';
    const timeChart = () => !h.isNonTime();
    /** What overlay `id` should show here: '' (off), 'asset' (not BTC/ETH or not this coin), 'tf' (not D1), else '<asset>'. */
    function wantOf(id) {
      if (!isOn(id) || !timeChart()) return '';
      const a = assetOf(h.sym()); if (!a || !BY_ID[id].assets.includes(a)) return 'asset';
      return isD1() ? a : 'tf';
    }

    function detachOne(id) {
      const s = st[id];
      for (const ser of s.series) { try { chart.removeSeries(ser); } catch (e) { /* gone with its pane */ } }
      s.series = [];
    }
    function points(id) {
      const s = st[id], def = BY_ID[id]; if (!s.rows) return null;
      const times = h.disp().map((b) => b.time); const al = alignDaily(times, s.rows);
      const lines = def.two ? [[], []] : def.mult ? def.mult.map(() => []) : [[]];
      let lastK = -1;
      times.forEach((t, k) => {
        const r = al[k];
        if (def.two) { lines[0].push(r && r.v != null ? { time: t, value: r.v } : { time: t }); lines[1].push(r && r.v2 != null ? { time: t, value: r.v2 } : { time: t }); }
        else if (def.mult) def.mult.forEach((m, i) => lines[i].push(r && r.v != null ? { time: t, value: r.v * m[0] } : { time: t }));
        else if (!r || r.v == null) lines[0].push({ time: t });
        else if (id === 'nupl') { const z = nuplZone(r.v); lines[0].push({ time: t, value: r.v * 100, color: z.color }); }
        else if (def.kind === 'hist') lines[0].push({ time: t, value: r.v, color: r.v > 0 ? '#ef5350' : '#26a69a' });
        else lines[0].push({ time: t, value: def.div ? r.v / def.div : r.v });
        if (r) lastK = k;
      });
      // trailing whitespace after the last day with data would stretch nothing; drop it
      lines.forEach((ln) => { while (ln.length && ln[ln.length - 1].value == null) ln.pop(); });
      s.last = lastK >= 0 ? al[lastK] : null;
      return lines;
    }
    function align(id) {
      const s = st[id]; if (!s.series.length) return;
      const lines = points(id); if (!lines) return;
      s.series.forEach((ser, i) => { try { ser.setData(lines[i] || []); } catch (e) { /* noop */ } });
    }
    // axis labels go through the chart-wide price formatter, so sub-panes plot readable magnitudes (NUPL %, K, M)
    const priceFormat = (def) => (def.pane === 'main' ? undefined : { type: 'price', precision: 2, minMove: 0.01 });
    function attachOne(id) {
      const s = st[id], def = BY_ID[id];
      if (s.series.length || s.status !== 'ok' || !s.rows || s.want !== wantOf(id)) return;
      const lines = points(id); if (!lines || !lines.some((l) => l.length)) return;
      const main = def.pane === 'main';
      const pane = main ? 0 : chart.panes().length;
      const pf = priceFormat(def);
      const base = { lineWidth: 2, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: true, title: '' };
      const mk = (kind, opts, data) => {
        const ser = chart.addSeries(kind, Object.assign({}, base, pf ? { priceFormat: pf } : {}, opts), pane);
        ser.setData(data); s.series.push(ser); return ser;
      };
      if (def.mult) def.mult.forEach((m, i) => mk(LWC.LineSeries, Object.assign({ color: m[1], lineWidth: i ? 1 : 2, lineStyle: m[2] ? LWC.LineStyle.Dashed : LWC.LineStyle.Solid, lastValueVisible: i === 0 }, i ? { autoscaleInfoProvider: () => null } : {}), lines[i]));
      else if (def.two) def.two.forEach((c, i) => mk(LWC.LineSeries, { color: c, lineWidth: i ? 1 : 2, lineStyle: i ? LWC.LineStyle.Dashed : LWC.LineStyle.Solid }, lines[i]));
      else if (def.kind === 'hist') mk(LWC.HistogramSeries, { color: def.color, base: 0 }, lines[0]);
      else mk(LWC.LineSeries, { color: def.color }, lines[0]);
      const first = s.series[0];
      if (!main) first.priceScale().applyOptions({ scaleMargins: { top: 0.12, bottom: 0.12 } });
      const refs = id === 'nupl' ? [[0, '#8b949e', '0%'], [25, '#fb923c', '25%'], [50, '#facc15', '50%'], [75, '#42a5f5', '75%']] : def.refs || [];
      refs.forEach((r) => first.createPriceLine({ price: r[0], color: r[1], lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: true, title: '' }));
    }

    // ---- main entry: (re)evaluate every on-chain overlay for the current symbol / TF / chart type ----
    function refresh() {
      if (destroyed) return;
      let need = false, leg = false;
      for (const id of IDS) {
        const s = st[id]; const want = wantOf(id);
        if (want === '' || want === 'asset' || want === 'tf') {
          if (s.series.length) { detachOne(id); need = true; }
          const stat = want === '' ? 'off' : want;
          if (s.status !== stat || s.want !== want) { s.seq++; s.status = stat; s.want = want; s.rows = null; leg = true; }
          continue;
        }
        if (s.want === want && s.rows) { s.status = 'ok'; if (s.series.length) align(id); else need = true; continue; }
        if (s.want === want && s.status === 'loading') continue;
        if (s.series.length) { detachOne(id); need = true; }
        s.want = want; s.rows = null; s.status = 'loading'; leg = true; const my = ++s.seq;
        file(want, BY_ID[id].file).then((j) => {
          if (destroyed || my !== s.seq) return;
          if (!j.rows.length) { s.status = 'na'; h.legend(); return; }
          s.rows = j.rows; s.src = j.source; s.status = 'ok';
          h.rebuild(); h.legend(); h.relayout();
        }, () => {
          if (destroyed || my !== s.seq) return;
          s.status = 'err'; const tk = want + '/' + id;
          if (!toasted[tk]) { toasted[tk] = 1; ctx.toast(((T.ocFail || 'Could not load {name}') + '').replace('{name}', BY_ID[id].short)); }
          h.legend();
        });
      }
      if (need) h.rebuild();
      if (need || leg) { h.legend(); h.relayout(); }
    }
    function realign() { let any = false; IDS.forEach((id) => { if (st[id].series.length) { align(id); any = true; } }); return any; }

    // ---- sub-pane height: stored as a ratio to the price pane (cell.ocPaneSF['oc_<id>'], 4 dp) ----
    const subIds = () => IDS.filter((id) => BY_ID[id].pane !== 'main');
    function paneOf(id) { const s = st[id]; if (!s.series.length) return -1; return chart.panes().findIndex((p) => p.getSeries && p.getSeries().includes(s.series[0])); }
    function paneSF(pane, base0) {
      for (const id of subIds()) {
        const s = st[id]; if (!s.series.length || !pane.getSeries || !pane.getSeries().includes(s.series[0])) continue;
        const r = cell().ocPaneSF && cell().ocPaneSF[key(id)];
        const sf = r > 0 ? Math.max(0.05, r * base0) : null; s.applied = sf || 1; return sf;
      }
      return null;
    }
    function onPaneResize() {
      const panes = chart.panes(); if (panes.length < 2) return;
      let changed = false;
      for (const id of subIds()) {
        const k = paneOf(id); if (k < 1) continue;
        let cur = 0, base = 0; try { cur = panes[k].getStretchFactor(); base = panes[0].getStretchFactor(); } catch (e) { continue; }
        if (!(cur > 0) || !(base > 0) || !(st[id].applied > 0) || Math.abs(cur - st[id].applied) / st[id].applied < 0.01) continue;
        st[id].applied = cur; const c = cell(); c.ocPaneSF = Object.assign({}, c.ocPaneSF || {}); c.ocPaneSF[key(id)] = Math.round(cur / base * 1e4) / 1e4; changed = true;
      }
      if (changed) ctx.save();
    }

    // ---- legend ----
    function lastText(id) {
      const s = st[id], def = BY_ID[id], r = s.last; if (!r) return '—';
      if (def.two) return '7D ' + fmtVal(def, r.v) + ' · 30D ' + fmtVal(def, r.v2);
      return fmtVal(def, r.v);
    }
    function nameText(id) {
      const def = BY_ID[id], r = st[id].last;
      if (id === 'nupl' && r) { const z = nuplZone(r.v); return 'NUPL · ' + z[LANG]; }
      return def.short;
    }
    const rmBtn = (id) => `<span class="ch-lact"><button type="button" data-ov-rm="${key(id)}" title="${esc(T.remove)}">${ic('x')}</button></span>`;
    function rowHtml(id, extraCls) {
      const s = st[id], def = BY_ID[id], r = s.last;
      const dot = id === 'nupl' && r ? nuplZone(r.v).color : def.color;
      return `<div class="ch-lrow ch-lyr ch-oc-row${extraCls || ''}" data-ov="${key(id)}"><span class="ch-lyr-dot" style="background:${dot}"></span><span class="ch-lname" title="${esc(def.name[LANG])}">${esc(nameText(id))}</span><span class="ch-lyr-v">${esc(lastText(id))}${r ? `<small class="ch-oc-d"> · ${dm(r.t)}</small>` : ''}</span>${rmBtn(id)}</div>`;
    }
    function paneLegendHtml() {
      if (cell().s.legend === false) return '';
      return subIds().map((id) => { const k = paneOf(id); return k < 1 ? '' : `<div class="ch-plg" data-pane="${k}">${rowHtml(id)}</div>`; }).join('');
    }
    // price-pane legend: the price-pane overlays, plus a dimmed row for every overlay that is on but cannot draw here
    function legendHtml() {
      if (cell().s.legend === false) return '';
      return IDS.map((id) => {
        const s = st[id], def = BY_ID[id]; if (!isOn(id)) return '';
        if (def.pane === 'main' && s.series.length) return rowHtml(id);
        const why = s.status === 'tf' ? T.ocTfOnly : s.status === 'asset' ? (def.assets.length === 1 ? T.ocBtcOnly : T.ocNA) : s.status === 'err' || s.status === 'na' ? T.ocNoData : '';
        if (!why) return '';
        return `<div class="ch-lrow ch-lyr is-off ch-oc-row" data-ov="${key(id)}"><span class="ch-lyr-dot" style="background:${def.color}"></span><span class="ch-lname">${esc(def.short)}</span><span class="ch-lyr-v">${esc(why)}</span>${rmBtn(id)}</div>`;
      }).join('');
    }

    return {
      refresh, realign, paneLegendHtml, legendHtml, paneSF, onPaneResize, state: st,
      attach() { IDS.forEach(attachOne); }, detach() { IDS.forEach(detachOne); },
      owns, count: () => IDS.filter(isOn).length,
      clearAll() { const c = cell(); if (!c.ov) return; IDS.forEach((id) => delete c.ov[key(id)]); if (!Object.keys(c.ov).length) delete c.ov; },
      destroy() { destroyed = true; IDS.forEach((id) => { st[id].seq++; detachOne(id); }); },
    };
  }

  // ---------- "Onchain" tab of the indicator menu (chart.js renders it with this) ----------
  /** o: { cell, sym, tf, nonTime, T, LANG, esc, ic } → <li> rows. Checkboxes carry data-oc="<id>", switch buttons data-ocsw. */
  function menuHtml(o) {
    const { T, esc, ic } = o; const L = o.LANG === 'en' ? 'en' : 'vi';
    const note = (txt) => `<li class="ch-inote">${ic('info')}<span>${esc(txt)}</span></li>`;
    if (o.nonTime) return note(T.stNonTime);
    const a = assetOf(o.sym); const I = index.cur;
    if (!I) index().then(o.rerender || (() => {}));
    const rows = [note(T.ocIntro)];
    if (!a) {
      rows.push(note(T.ocNA));
      rows.push(`<li class="ch-val-quick">${[['BTCUSDT', 'BTC'], ['ETHUSDT', 'ETH']].map((q) => `<button type="button" class="ch-btn ch-btn-ghost" data-ocsw="${q[0]}">${esc(T.ocOpen + ' ' + q[1])}</button>`).join('')}</li>`);
      return rows.join('');
    }
    const meta = I && I.ok && I.assets[a] ? I.assets[a].metrics || {} : null;
    for (const def of CATALOG) {
      const on = !!(o.cell.ov && o.cell.ov[key(def.id)]); const ok = def.assets.includes(a);
      const m = meta && meta[def.file];
      const val = !m ? '' : def.two ? '7D ' + fmtVal(def, m.value[0]) + ' · 30D ' + fmtVal(def, m.value[1]) : def.mult ? fmtVal(BY_ID.rprice, m.value) : fmtVal(def, m.value);
      const sub = !ok ? T.ocBtcOnly : m ? val + ' · ' + dm(utcSec(m.last)) : '';
      rows.push(`<li class="ch-iitem ch-val-opt ch-oc-opt${on ? ' is-on' : ''}${ok ? '' : ' is-dis'}"><label><input type="checkbox" data-oc="${def.id}"${on ? ' checked' : ''}${ok ? '' : ' disabled'}><b style="color:${def.color}">${esc(def.short)}</b><span class="ch-iname">${esc(def.name[L])}<small>${esc(def.desc[L])}</small>${sub ? `<small class="ch-oc-val">${esc(sub)}</small>` : ''}</span></label></li>`);
    }
    if (o.tf !== '1d') rows.push(note(T.ocForceD1Hint));
    if (I && !I.ok) rows.push(note(T.ocPreparing));
    return rows.join('');
  }

  return { DAY, KP, key, owns, CATALOG, BY_ID, IDS, ZONES, symCore, assetOf, utcSec, rowsOf, alignDaily, nuplZone, compact, fmtVal, index, file, create, menuHtml };
});
