/*
 * Market Structure: liquidation map (window.BCMs.liqmap).
 *  - openMap(): the big window, liquidation size by price with cumulative curves, from /data/hub/liqmap/<sym>.json.
 *  - draw(): horizontal bars at the right edge of the price chart (same file; the page's OI estimate when there is no fresh file).
 * Real positions (Hyperliquid, GMX) and the whole-market estimate are never added together: they are always labelled and scaled apart.
 * Loaded by assets/js/pages/hub-structure.js after hub-ms-kit.js. Pure maths in `core`: server/test/hub-ms-liqmap.test.mjs.
 */
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root && root.document) { root.BCMs = root.BCMs || {}; root.BCMs.liqmap = mod; }
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  const MAX_AGE = 30 * 60e3, EST_PCT = 0.0025, NICE = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

  // ================================================================== core
  // Bucket: {k, lo, hi, L:[≤5x, 6–10x, 11–20x, >20x, GMX], S:[same], long, short, nL:[HL, GMX], nS:[HL, GMX]} (USD notional, position counts)
  const blank = (k, step) => ({ k, lo: k * step, hi: (k + 1) * step, L: [0, 0, 0, 0, 0], S: [0, 0, 0, 0, 0], long: 0, short: 0, nL: [0, 0], nS: [0, 0] });
  /** Which parts of a file may be shown as current. A source with its own scan time is judged on that time. */
  function sources(file, now, maxAge) {
    const age = maxAge || MAX_AGE, ok = (u) => num(u) > 0 && now - u <= age;
    if (!file || !Array.isArray(file.bins) || !(file.step > 0)) return { state: 'none', hl: false, gmx: false, u: 0 };
    const hl = !!file.hl && ok(file.hl.u || file.u) && ok(file.u), gmx = !!file.gmx && ok(file.gmx.u || file.u) && ok(file.u);
    return { state: hl || gmx ? 'ok' : 'old', hl, gmx, u: file.u, hlU: (file.hl && file.hl.u) || file.u, gmxU: (file.gmx && file.gmx.u) || file.u };
  }
  /** File rows → sorted buckets of the wanted sources ({hl, gmx}). */
  function buckets(file, want) {
    const m = new Map(), step = file.step;
    file.bins.forEach((r) => {
      if (!Array.isArray(r) || !isFinite(r[0]) || (r[1] !== 1 && r[1] !== -1)) return;
      const v = [want.hl ? num(r[2]) : 0, want.hl ? num(r[3]) : 0, want.hl ? num(r[4]) : 0, want.hl ? num(r[5]) : 0, want.gmx ? num(r[6]) : 0], tot = v.reduce((a, b) => a + b, 0); if (!(tot > 0)) return;
      let b = m.get(r[0]); if (!b) m.set(r[0], b = blank(r[0], step));
      const long = r[1] === 1, arr = long ? b.L : b.S, n = long ? b.nL : b.nS; v.forEach((x, i) => { arr[i] += x; });
      b[long ? 'long' : 'short'] += tot; if (want.hl) n[0] += num(r[7]); if (want.gmx) n[1] += num(r[8]);
    });
    return [...m.values()].sort((a, b) => a.k - b.k);
  }
  /** Merge g neighbouring buckets into one (aligned to multiples of g, so the edges do not move while scrolling). */
  function group(rows, g, step) {
    if (g <= 1) return rows; const m = new Map();
    rows.forEach((r) => { const k = Math.floor(r.k / g); let b = m.get(k); if (!b) m.set(k, b = blank(k, step * g)); for (let i = 0; i < 5; i++) { b.L[i] += r.L[i]; b.S[i] += r.S[i]; } b.long += r.long; b.short += r.short; for (let i = 0; i < 2; i++) { b.nL[i] += r.nL[i]; b.nS[i] += r.nS[i]; } });
    return [...m.values()].sort((a, b) => a.k - b.k);
  }
  /** Drop what the price already went through since the scan: longs above the price and shorts below it no longer stand. */
  function standing(rows, price) {
    return rows.map((r) => {
      const noL = r.long && r.lo >= price, noS = r.short && r.hi <= price; if (!noL && !noS) return r;
      const o = Object.assign({}, r); if (noL) { o.L = [0, 0, 0, 0, 0]; o.long = 0; o.nL = [0, 0]; } if (noS) { o.S = [0, 0, 0, 0, 0]; o.short = 0; o.nS = [0, 0]; } return o;
    }).filter((r) => r.long || r.short);
  }
  const windowed = (rows, lo, hi) => rows.filter((r) => r.hi > lo && r.lo < hi);
  /** USD liquidated when the price goes from `price` straight to `p` (longs on the way down, shorts on the way up). A bucket that is
   *  only partly crossed counts pro rata; the bucket holding the price counts only on its own side of the price. */
  function between(rows, price, p) {
    let sum = 0; const down = p < price;
    rows.forEach((r) => {
      const v = down ? r.long : r.short; if (!v) return;
      const a = down ? r.lo : Math.max(r.lo, price), b = down ? Math.min(r.hi, price) : r.hi; if (b <= a) return;
      sum += v * clamp((down ? b - Math.max(a, p) : Math.min(b, p) - a) / (b - a), 0, 1);
    });
    return sum;
  }
  const swept = (rows, price, pct) => between(rows, price, price * (1 + pct / 100));
  /** Running totals away from the price: {long:[[price, usd]…] going down, short:[…] going up}, each starting at [price, 0]. */
  function cumulative(rows, price) {
    const long = [[price, 0]], short = [[price, 0]]; let a = 0, b = 0;
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i].long && rows[i].lo < price) { const top = Math.min(rows[i].hi, price); if (top < long[long.length - 1][0]) long.push([top, a]); long.push([rows[i].lo, a += rows[i].long]); }
    for (let i = 0; i < rows.length; i++) if (rows[i].short && rows[i].hi > price) { const bot = Math.max(rows[i].lo, price); if (bot > short[short.length - 1][0]) short.push([bot, b]); short.push([rows[i].hi, b += rows[i].short]); }
    return { long, short };
  }
  /** The strongest zones of one side, largest first: runs of up to `width` neighbouring buckets holding the most USD, never overlapping.
   *  One width for all, so a wide weak stretch cannot outrank a real peak. dist = % from the price to the USD-weighted middle. */
  function clusters(rows, price, side, o) {
    const width = (o && o.width) || 3, want = (o && o.n) || 3, key = side > 0 ? 'long' : 'short', at = new Map(rows.filter((r) => r[key] > 0).map((r) => [r.k, r])), out = [];
    while (at.size && out.length < want) {
      let best = null;
      // a run starts at a filled bucket; on equal sums the shorter span wins, so empty edges are never part of a zone
      at.forEach((_, k0) => { let usd = 0, end = k0; for (let k = k0; k < k0 + width; k++) { const r = at.get(k); if (r) { usd += r[key]; end = k; } } if (!best || usd > best.usd * (1 + 1e-9)) best = { k0, end, usd }; });
      let pv = 0, n = 0; const w = at.get(best.k0).hi - at.get(best.k0).lo, lo = at.get(best.k0).lo;
      for (let k = best.k0; k <= best.end; k++) { const r = at.get(k); if (!r) continue; at.delete(k); pv += r[key] * (r.lo + r.hi) / 2; const c = side > 0 ? r.nL : r.nS; n += c[0] + c[1]; }
      const mid = pv / best.usd; out.push({ side, lo, hi: lo + (best.end - best.k0 + 1) * w, usd: best.usd, price: mid, dist: (mid / price - 1) * 100, n });
    }
    return out;
  }
  /** How many file steps make one cluster bucket (0.25% of the price). */
  const clusterGroup = (step, price) => Math.max(1, Math.round(price * EST_PCT / step));
  /** Stacked segments of one bucket: [[part, from, to]…]; by 'lev' (0–4 = leverage groups then GMX) or 'side' ('long'|'short'). */
  function stack(r, by) {
    const out = []; let y = 0;
    (by === 'lev' ? [0, 1, 2, 3, 4].map((i) => [i, r.L[i] + r.S[i]]) : [['long', r.long], ['short', r.short]]).forEach(([id, v]) => { if (v > 0) out.push([id, y, y += v]); });
    return out;
  }
  /** The page's estimate [[price, usd, side]…] → buckets 0.25% of the price wide. Each point is shared between the two nearest
   *  buckets by distance, else points that fall unevenly on the grid would draw a comb that is not in the model. */
  function estBuckets(rows, price) {
    const step = price * EST_PCT, m = new Map(); if (!(step > 0)) return { step: 0, rows: [] };
    const add = (k, v, side) => { if (!(v > 0)) return; let b = m.get(k); if (!b) m.set(k, b = blank(k, step)); b[side > 0 ? 'long' : 'short'] += v; };
    (rows || []).forEach(([p, v, side]) => { if (!(p > 0) || !(v > 0)) return; const f = p / step - 0.5, k = Math.floor(f); add(k, v * (1 - (f - k)), side); add(k + 1, v * (f - k), side); });
    return { step, rows: [...m.values()].sort((a, b) => a.k - b.k) };
  }
  function niceStep(raw) { if (!(raw > 0)) return 1; const e = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / e; return (NICE.find((n) => n >= f - 1e-9) || 10) * e; }
  /** Axis top for n equal divisions. */
  const niceTop = (max, n) => niceStep(max / n) * n;
  /** Smallest tidy multiple of the file step that gives at least `want` steps per bucket. */
  function niceGroup(want) { const w = Math.ceil(Math.max(1, want)); let e = 1; for (;;) { for (const n of [1, 2, 4, 5, 8]) if (n * e >= w) return n * e; e *= 10; } }
  /** Bar strength 0..1: 0 = hidden (below the cut-off), 1 = at or above the brightest point. cut, bright in % of max. */
  const strength = (v, max, cut, bright) => (!(v > 0) || !(max > 0) || v < max * cut / 100 ? 0 : clamp(v / (max * Math.max(1, bright) / 100), 0.02, 1));
  const pctText = (p, d) => { const n = +Math.abs(p).toFixed(d == null ? 1 : d); return (n === 0 ? '' : p < 0 ? '−' : '+') + n.toFixed(d == null ? 1 : d) + '%'; };
  const core = { MAX_AGE, sources, buckets, group, standing, windowed, between, swept, cumulative, clusters, clusterGroup, stack, estBuckets, niceStep, niceTop, niceGroup, strength, pctText };

  // ================================================================== text
  const TXT = {
    vi: {
      title: 'Bản đồ thanh lý', close: 'Đóng', reset: 'Về mặc định', sym: 'Mã', src: 'Nguồn', both: 'Cả hai', range: 'Khoảng giá', by: 'Màu theo', lev: 'Đòn bẩy', side: 'Long/short', est: 'Ước tính toàn thị trường',
      price: 'Giá hiện tại', down: 'Giá giảm, long bị thanh lý', up: 'Giá tăng, short bị thanh lý', cl: 'Cụm long lớn nhất', cs: 'Cụm short lớn nhất', none: 'Không có trong khoảng này',
      cum: 'Cộng dồn từ giá hiện tại', cumL: 'Cộng dồn long', cumS: 'Cộng dồn short', perBar: 'USD bị thanh lý ở mỗi mức giá (mỗi cột {w})', perBarS: 'USD mỗi cột ({w})', cumAxis: 'USD cộng dồn', cumAxisS: 'Cộng dồn',
      estLeg: 'Ước tính toàn thị trường: thang riêng, đỉnh {v} mỗi 0,25% giá', estRow: 'Ước tính (thang riêng)', pos: 'Số vị thế', scrub: 'Di chuyển theo giá', noBar: 'Không có vị thế ở mức này',
      loading: 'Đang tải dữ liệu…', noFile: 'Chưa có dữ liệu vị thế cho {s}.', oldFile: 'Dữ liệu vị thế của {s} đã cũ ({a}) nên không hiển thị.', estHint: 'Có thể bật “Ước tính toàn thị trường” để xem số ước tính.', estOnly: 'Đường đang vẽ là số ước tính, không phải vị thế thật.',
      fHl: 'Hyperliquid: đọc {w} ví trong 24 giờ, thấy {p} vị thế {s}, bằng khoảng {c} OI trên sàn này. Lần đọc mới nhất: {a}; các ví được đọc lần lượt nên có vị thế đã đọc từ tối đa 90 phút trước.', fFar: 'Vị thế không có giá thanh lý hoặc cách giá hơn {b}% không có trong biểu đồ.', fGmx: 'GMX: {p} vị thế ({a}).', fOldHl: 'Dữ liệu Hyperliquid đã cũ nên không tính vào.', fOldGmx: 'Dữ liệu GMX đã cũ nên không tính vào.',
      fLiq: 'Giá thanh lý của Hyperliquid là số của chính sàn.', fLiqG: 'Giá thanh lý của GMX là số ước tính.', fCross: 'Với cross margin, giá thanh lý thay đổi theo cả tài khoản.', fLow: 'Tổng ở đây thấp hơn toàn thị trường vì chỉ gồm các vị thế đọc được, không có Binance, Bybit, OKX.', fPx: 'Giá của {s} ở đây là giá thị trường trên Hyperliquid.',
      ago: '{n} phút trước', agoH: '{n} giờ trước', now: 'vừa xong',
      pSrc: 'Cột theo giá', pReal: 'Vị thế thật', pEst: 'Ước tính', pOff: 'Tắt', pZones: 'Vùng nhiệt theo thời gian (ước tính)', pCut: 'Ẩn mức nhỏ hơn', pBright: 'Đậm nhất từ', pScale: 'So với mức lớn nhất', pView: 'Đang xem', pAll: 'Tất cả', pColor: 'Tô màu', pPal: 'Một dải màu', pRamp: 'Dải màu', pShow: 'Hiện', pLook: 'Hiển thị',
      pCum: 'Đường cộng dồn', pTop: 'Cụm lớn nhất', pHover: 'Số khi rê chuột', pNote: 'Vị thế thật lấy từ Hyperliquid và GMX. Khi chưa có dữ liệu mới, biểu đồ dùng số ước tính từ OI và ghi rõ là ước tính.', cReal: 'Thanh lý: vị thế thật', cEst: 'Thanh lý: ước tính từ OI', cNo: 'chưa có vị thế thật',
    },
    en: {
      title: 'Liquidation map', close: 'Close', reset: 'Back to default', sym: 'Symbol', src: 'Source', both: 'Both', range: 'Price range', by: 'Colour by', lev: 'Leverage', side: 'Long/short', est: 'Whole-market estimate',
      price: 'Current price', down: 'Price falls, longs liquidated', up: 'Price rises, shorts liquidated', cl: 'Largest long cluster', cs: 'Largest short cluster', none: 'None in this range',
      cum: 'Cumulative from the current price', cumL: 'Cumulative longs', cumS: 'Cumulative shorts', perBar: 'USD liquidated at each price ({w} per bar)', perBarS: 'USD per bar ({w})', cumAxis: 'Cumulative USD', cumAxisS: 'Cumulative',
      estLeg: 'Whole-market estimate: own scale, peak {v} per 0.25% of price', estRow: 'Estimate (own scale)', pos: 'Positions', scrub: 'Move along the price', noBar: 'No positions at this price',
      loading: 'Loading data…', noFile: 'No position data for {s} yet.', oldFile: 'The position data for {s} is too old ({a}), so it is not shown.', estHint: 'You can switch on “Whole-market estimate” to see estimated numbers.', estOnly: 'The line drawn is an estimate, not real positions.',
      fHl: 'Hyperliquid: {w} wallets read in 24 hours, {p} {s} positions found, about {c} of the open interest on that exchange. Latest read: {a}; wallets are read in turn, so some positions were read up to 90 minutes ago.', fFar: 'Positions without a liquidation price, or more than {b}% away from the price, are not in the chart.', fGmx: 'GMX: {p} positions ({a}).', fOldHl: 'The Hyperliquid data is too old and is left out.', fOldGmx: 'The GMX data is too old and is left out.',
      fLiq: 'Hyperliquid liquidation prices are the exchange’s own numbers.', fLiqG: 'GMX liquidation prices are estimates.', fCross: 'With cross margin, the liquidation price moves with the whole account.', fLow: 'Totals here are below the whole market: only the positions we can read are counted, not Binance, Bybit or OKX.', fPx: '{s} prices here are the market price on Hyperliquid.',
      ago: '{n} min ago', agoH: '{n} h ago', now: 'just now',
      pSrc: 'Bars by price', pReal: 'Real positions', pEst: 'Estimate', pOff: 'Off', pZones: 'Heat zones over time (estimate)', pCut: 'Hide levels below', pBright: 'Brightest from', pScale: 'Compare with the largest', pView: 'In view', pAll: 'Overall', pColor: 'Colour', pPal: 'One palette', pRamp: 'Palette', pShow: 'Show', pLook: 'Display',
      pCum: 'Cumulative line', pTop: 'Largest clusters', pHover: 'Value on hover', pNote: 'Real positions come from Hyperliquid and GMX. When there is no fresh data the chart uses the estimate from open interest and says so.', cReal: 'Liquidations: real positions', cEst: 'Liquidations: estimate from OI', cNo: 'no real positions yet',
    },
  };
  const DEF = { src: 'real', zones: false, cut: 3, bright: 70, scale: 'view', pal: 'ember', color: 'side', side: 'both', cum: false, top: true, hover: true };
  const MDEF = { m_src: 'both', m_range: 10, m_by: 'side', m_est: false };
  const MAIN = ['BTC', 'ETH', 'SOL', 'HYPE'], ETF = ['SPY', 'QQQ', 'GLD', 'SLV', 'USO'], LEV = ['≤5x', '6–10x', '11–20x', '>20x', 'GMX'];
  // Leverage is ordered, so one hue from quiet to strong; GMX (leverage not split) gets its own hue. Checked for contrast and colour-blind separation.
  const LEVC = { dark: ['#7a5814', '#ad7e20', '#e0ab35', '#ffe7a3', '#8f7bf0'], light: ['#d0a239', '#b27f1b', '#835a0c', '#4c3204', '#6d4fd0'] };
  const FONT = 'Inter, "Be Vietnam Pro", system-ui, sans-serif';

  // ---------- colour helpers ----------
  const hex = (h) => { const s = String(h || '').trim().replace('#', ''), f = s.length === 3 ? s.replace(/./g, '$&$&') : s.slice(0, 6), n = parseInt(f, 16); return /^[0-9a-f]{6}$/i.test(f) ? [n >> 16, (n >> 8) & 255, n & 255] : [128, 128, 128]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const isLight = (c) => lum(hex(c.bg)) > 0.4;
  /** The site's long/short colours are picked for dark; on light backgrounds deepen them until they reach 3.4:1. */
  function onBg(h, bg) { let c = hex(h); const L = lum(hex(bg)); if (L > 0.4) for (let i = 0; i < 24 && (L + 0.05) / (lum(c) + 0.05) < 3.4; i++) c = c.map((v) => v * 0.94); return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); }

  const CSS = `
.ms-lmap .msk-card { width: min(1480px, 96vw); max-width: none; height: min(900px, 94vh); max-height: none; display: flex; flex-direction: column; }
.ms-lmap .msk-mbody { flex: 1 1 auto; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px 12px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--color-ink-2); }
.ms-lmap .msk-mbody > * { flex-shrink: 0; }
.lm-bar { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; }
.lm-f { display: inline-flex; align-items: center; gap: 6px; } .lm-f > span:first-child { color: var(--color-ink-dim); font-size: 11px; }
.lm-seg { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--color-hairline); border-radius: 5px; overflow: hidden; background: var(--color-surface-2); }
.lm-seg button { font: inherit; font-size: 11.5px; font-weight: 600; height: 28px; padding: 0 10px; border: 0; background: none; color: var(--color-ink-dim); cursor: pointer; }
.lm-seg button:hover { color: var(--color-ink); } .lm-seg button[aria-pressed=true] { color: var(--color-accent); background: color-mix(in srgb, var(--color-accent) 14%, transparent); }
.lm-seg button:focus-visible { outline: 2px solid var(--color-focus, var(--color-accent)); outline-offset: -2px; }
.lm-chk { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; min-height: 28px; } .lm-chk input { accent-color: var(--color-accent); width: 15px; height: 15px; margin: 0; }
.lm-sum { display: grid; grid-template-columns: minmax(100px, .6fr) 1.5fr 1.5fr 1fr 1fr; border: 1px solid var(--color-hairline); border-radius: 6px; background: var(--color-hairline); gap: 1px; overflow: hidden; }
.lm-sum > div { background: var(--color-surface-1); padding: 7px 10px; min-width: 0; } .lm-sum h4 { margin: 0 0 3px; font-size: 11px; font-weight: 500; color: var(--color-ink-dim); }
.lm-sum b { font-size: 14px; font-weight: 650; color: var(--color-ink); white-space: nowrap; } .lm-sum small { font-size: 11px; color: var(--color-ink-dim); white-space: nowrap; }
.lm-sw { display: flex; flex-wrap: wrap; gap: 2px 16px; } .lm-sw span { white-space: nowrap; } .lm-dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-inline-end: 5px; vertical-align: 0; }
.lm-note { margin: 0; padding: 7px 10px; border: 1px solid color-mix(in srgb, var(--color-warn) 45%, var(--color-hairline)); border-radius: 5px; background: color-mix(in srgb, var(--color-warn) 9%, transparent); color: var(--color-ink); } .lm-note[hidden] { display: none; }
.ms-lmap .lm-plot { position: relative; flex: 1 1 320px; min-height: 300px; border-radius: 6px; touch-action: pan-y; cursor: crosshair; } .lm-plot canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.lm-plot:has(input:focus-visible) { outline: 2px solid var(--color-focus, var(--color-accent)); outline-offset: 2px; }
.lm-plot input { position: absolute; left: 0; bottom: 0; width: 100%; height: 20px; margin: 0; opacity: 0; pointer-events: none; }
.lm-tip { position: absolute; top: 62px; z-index: 2; box-sizing: border-box; width: 236px; padding: 8px 10px; border: 1px solid var(--color-hairline); border-radius: 6px; background: var(--color-surface-2); box-shadow: 0 8px 24px #0005; pointer-events: none; font-size: 11.5px; } .lm-tip[hidden] { display: none; }
.lm-tip p { display: flex; justify-content: space-between; gap: 10px; margin: 2px 0 0; color: var(--color-ink-2); } .lm-tip p b { color: var(--color-ink); font-weight: 650; } .lm-tip .lm-th { font-weight: 650; color: var(--color-ink); } .lm-th small { display: block; font-weight: 500; color: var(--color-ink-dim); }
.lm-tip hr { border: 0; border-top: 1px solid var(--color-hairline); margin: 6px 0 4px; }
.lm-leg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: var(--color-ink-2); } .lm-leg i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-inline-end: 5px; vertical-align: -1px; } .lm-leg i.ln { height: 0; width: 16px; border-radius: 0; border-top: 2px solid; vertical-align: 3px; } .lm-leg i.ds { border-top-style: dashed; }
.lm-foot { margin: 0; font-size: 11px; line-height: 1.5; color: var(--color-ink-dim); }
@media (max-width: 760px) {
  .ms-lmap { padding: 0; } .ms-lmap .msk-card { width: 100%; height: 100%; border: 0; border-radius: 0; } .ms-lmap .msk-mbody { padding: 8px 10px 12px; }
  .lm-bar { gap: 6px 10px; } .lm-seg button { padding: 0 8px; height: 32px; } .lm-f > span:first-child { display: none; }
  .lm-sum { grid-template-columns: 1fr 1fr; } .lm-sum > div:nth-child(-n+3) { grid-column: 1 / -1; } .lm-sum > div:first-child { display: flex; align-items: baseline; gap: 8px; } .lm-sum > div:first-child h4 { margin: 0; }
  .lm-sum b { font-size: 13px; } .ms-lmap .lm-plot { flex: 0 0 340px; } .lm-tip { width: 184px; }
}`;

  function create(env) {
    const T = TXT[env.lang] || TXT.en, page = String(env.sym || '').toUpperCase(), fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => (o[k] == null ? '—' : o[k]));
    const kit = () => root.BCMs.kit, get = (k) => env.store.get('lmap_' + k, k in DEF ? DEF[k] : MDEF[k]), store = (k, v) => env.store.set('lmap_' + k, v);
    const file = (sym) => env.srv(`liqmap/${sym.toLowerCase()}.json`, 0, 55000).catch(() => null);
    const count = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'));
    const ago = (u) => { const m = Math.max(0, Math.round((Date.now() - u) / 60e3)); return m < 1 ? T.now : m < 120 ? fill(T.ago, { n: m }) : fill(T.agoH, { n: Math.round(m / 60) }); };
    let data = null, tried = false, est = null, estAt = 0, win = null, dead = false, memo = {};
    const livePx = () => { const b = env.bars() || []; return b.length ? +b[b.length - 1].close : 0; };
    /** The page's estimate, re-read at most once a minute (every 5 s until it exists). */
    function estimate() { const n = Date.now(); if (n - estAt > (est ? 60000 : 5000)) { estAt = n; let r = null; try { r = env.liqModel(); } catch (e) { /* not ready */ } est = r && r.length ? r : null; memo.est = null; } return est; }

    // ================================================================== on-chart layer
    async function load() { const f = await file(page); if (dead || !env.alive()) return; data = f; tried = true; estAt = 0; env.redraw(); }
    /** Buckets behind the bars: {kind:'real'|'est', step, rows, price} or null. */
    function layerData() {
      const src = get('src'); if (src === 'off') return null; const price = livePx() || (data && data.px); if (!(price > 0)) return null;
      if (src === 'real') {
        const s = sources(data, Date.now()); if (s.state === 'ok') { const key = [data.u, s.hl, s.gmx, Math.floor(price / data.step)].join(); if (memo.rk !== key) { memo.rk = key; memo.real = { kind: 'real', step: data.step, rows: standing(buckets(data, s), price), cover: s.hl && data.hl.cover, id: key }; } memo.real.price = price; return memo.real; }
        if (!tried) return null;
      }
      const m = estimate(); if (!m) return null;
      if (!memo.est || Math.abs(memo.est.at / price - 1) > 0.001) { const e = estBuckets(m, price); memo.est = { kind: 'est', step: e.step, rows: standing(e.rows, price), at: price, id: 'e' + estAt + price }; }
      memo.est.price = price; memo.est.fallback = src === 'real'; return memo.est;
    }
    const barsW = (W) => Math.round(Math.min(W * 0.18, 190));
    function drawTag(g, c, txt, col, right, y, H) {
      g.font = `600 11px ${FONT}`; const w = g.measureText(txt).width + 10, x = Math.max(2, right - w), top = clamp(y, 1, H - 17);
      g.fillStyle = env.rgba(c.panel || c.bg, 0.88); g.fillRect(x, top, w, 16); g.fillStyle = col; g.fillRect(x, top, 2, 16); g.fillStyle = c.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 6, top + 8.5);
      return top;
    }
    function draw(g, v) {
      const d = layerData(); if (!d || !d.rows.length) return; const { W, H, Y } = v, c = v.c || env.colors(), a = v.P(0), b = v.P(H); if (a == null || b == null) return;
      const hi = Math.max(a, b), lo = Math.min(a, b), show = get('side'), long = show !== 'short', short = show !== 'long', light = isLight(c), colL = onBg(c.liqLong, c.bg), colS = onBg(c.liqShort, c.bg), maxW = barsW(W);
      const grp = niceGroup(4 * (hi - lo) / Math.max(1, H) / d.step); if (memo.gk !== d.id + grp) { memo.gk = d.id + grp; memo.rows = group(d.rows, grp, d.step); }
      const val = (r) => (long ? r.long : 0) + (short ? r.short : 0), all = memo.rows, vis = windowed(all, lo, hi); let max = 0; (get('scale') === 'all' ? all : vis).forEach((r) => { max = Math.max(max, val(r)); });
      const cut = get('cut'), bright = get('bright'), pal = get('color') === 'pal' && get('pal'), ramp = pal && kit().ramp, half = d.kind === 'est' ? 0.75 : 1;
      g.save();
      for (const r of vis) {
        const tot = val(r), s = strength(tot, max, cut, bright); if (!s) continue; const y1 = Y(r.hi), y2 = Y(r.lo); if (y1 == null || y2 == null) continue;
        const h = Math.max(1, y2 - y1 - (y2 - y1 >= 3 ? 1 : 0)); let x = W;
        if (pal) { const w = Math.max(1, maxW * tot / max), q = ramp(pal, light ? 0.8 * (1 - s) : 0.12 + 0.88 * s); g.fillStyle = `rgba(${q[0]},${q[1]},${q[2]},${(0.45 + 0.5 * s) * half})`; g.fillRect(W - w, y1, w, h); continue; }
        for (const [val1, col] of [[long ? r.long : 0, colL], [short ? r.short : 0, colS]]) { if (!val1) continue; const w = Math.max(1, maxW * val1 / max); x -= w; g.fillStyle = env.rgba(col, (0.3 + 0.6 * s) * half); g.fillRect(x, y1, w, h); }
      }
      if (get('cum')) drawCum(g, v, d, c, lo, hi, long && colL, short && colS, maxW);
      if (get('top')) drawTops(g, v, d, c, lo, hi, long && colL, short && colS, maxW);
      const cap = d.kind === 'real' ? T.cReal + (d.cover ? ` · ${(d.cover * 100).toFixed(d.cover < 0.1 ? 1 : 0)}% OI Hyperliquid` : '') : T.cEst + (d.fallback ? ` (${T.cNo})` : '');
      g.font = `500 10px ${FONT}`; const cw = g.measureText(cap).width + 10; g.fillStyle = env.rgba(c.bg, 0.86); g.fillRect(W - cw, H - 16, cw, 15); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = c.text; g.fillText(cap, W - 5, H - 8);
      if (get('hover')) drawHover(g, v, d, c, colL, colS, maxW);
      g.restore();
    }
    function drawCum(g, v, d, c, lo, hi, colL, colS, maxW) {
      const cu = cumulative(d.rows, d.price), end = (pts, p, dir) => { let r = 0; for (const [q, x] of pts) { if (dir * (q - p) > 0) break; r = x; } return r; };
      const vL = colL && d.price > lo ? end(cu.long, lo, -1) : 0, vS = colS && d.price < hi ? end(cu.short, hi, 1) : 0, top = Math.max(vL, vS); if (!(top > 0)) return;
      [[cu.long, colL, vL], [cu.short, colS, vS]].forEach(([pts, col, tot]) => {
        if (!col || !tot) return; const path = () => { g.beginPath(); pts.forEach(([p, u], i) => { const y = v.Y(p); if (y == null) return; const x = v.W - maxW * Math.min(1.05, u / top); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); };
        g.save(); g.beginPath(); g.rect(v.W - maxW * 1.02 - 1, 0, maxW * 1.02 + 1, v.H); g.clip(); path(); g.strokeStyle = env.rgba(c.bg, 0.7); g.lineWidth = 3.5; g.stroke(); path(); g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); g.restore();
        const y = pts === cu.long ? v.H - 36 : 4; drawTag(g, c, 'Σ ' + env.usd(tot), col, v.W - 4, y, v.H);
      });
    }
    function tops(d, lo, hi, sides) {
      const rows = windowed(group(d.rows, d.kind === 'est' ? 1 : clusterGroup(d.step, d.price), d.step), lo, hi);
      return sides.map((s) => clusters(rows, d.price, s).find((x) => x.price > lo && x.price < hi)).filter(Boolean);
    }
    function drawTops(g, v, d, c, lo, hi, colL, colS, maxW) {
      let last = null;
      tops(d, lo, hi, [colS && -1, colL && 1].filter(Boolean)).forEach((t) => {
        const y = v.Y(t.price); if (y == null) return; const col = t.side > 0 ? colL : colS;
        g.setLineDash([5, 4]); g.strokeStyle = env.rgba(col, 0.75); g.lineWidth = 1; g.beginPath(); g.moveTo(0, Math.round(y) + 0.5); g.lineTo(v.W - maxW - 4, Math.round(y) + 0.5); g.stroke(); g.setLineDash([]);
        let ty = y - 18; if (ty < 1) ty = y + 2; if (last != null && Math.abs(ty - last) < 18) ty = Math.max(y + 2, last + 18);
        last = drawTag(g, c, `${d.kind === 'est' ? '≈ ' : ''}${t.side > 0 ? 'L' : 'S'} ${env.usd(t.usd)} · ${env.fmtPx(t.price)} (${pctText(t.dist)})`, col, v.W - maxW - 6, ty, v.H);
      });
    }
    /** What the pointer is on: {price, lo, hi, long, short, n, cum, dist, est} when it is over the bars, else null. */
    function hover(v) {
      const x = v && v.cross; if (!x || x.price == null || x.x < v.W - barsW(v.W) - 24 || x.x > v.W) return null; const d = layerData(); if (!d || !memo.rows) return null;
      const r = memo.rows.find((q) => x.price >= q.lo && x.price < q.hi); if (!r) return null; const down = (r.lo + r.hi) / 2 < d.price;
      return { price: x.price, lo: r.lo, hi: r.hi, long: r.long, short: r.short, n: r.nL[0] + r.nL[1] + r.nS[0] + r.nS[1], cum: between(d.rows, d.price, down ? r.lo : r.hi), dist: (((r.lo + r.hi) / 2) / d.price - 1) * 100, down, est: d.kind === 'est' };
    }
    function drawHover(g, v, d, c, colL, colS, maxW) {
      const h = hover(v), side = get('side'); if (!h) return; const e = h.est ? '≈ ' : '', L = [[`${env.fmtPx(h.lo)} – ${env.fmtPx(h.hi)}`, pctText(h.dist), null]];
      if (h.long && side !== 'short') L.push(['Long', e + env.usd(h.long), colL]); if (h.short && side !== 'long') L.push(['Short', e + env.usd(h.short), colS]); if (L.length < 2) return;
      if (h.n) L.push([T.pos, count(h.n), null]); L.push([h.down ? T.cumL : T.cumS, e + env.usd(h.cum), null]);
      g.font = `600 11px ${FONT}`; const w = Math.max(...L.map((r) => g.measureText(r[0]).width + g.measureText(r[1]).width)) + 40, hh = L.length * 16 + 10, x = Math.max(2, v.W - maxW - w - 8), y = clamp(v.cross.y - hh / 2, 2, Math.max(2, v.H - hh - 2));
      const y1 = v.Y(h.hi), y2 = v.Y(h.lo); if (y1 != null && y2 != null) { g.strokeStyle = env.rgba(c.ink, 0.8); g.lineWidth = 1; g.strokeRect(v.W - maxW - 0.5, y1 - 0.5, maxW, Math.max(2, y2 - y1)); }
      g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, hh, 5); else g.rect(x, y, w, hh); g.fillStyle = env.rgba(c.panel || c.bg, 0.96); g.fill(); g.strokeStyle = c.grid; g.stroke(); g.textBaseline = 'middle';
      L.forEach(([k, t, col], i) => { const ty = y + 13 + i * 16; if (col) { g.fillStyle = col; g.fillRect(x + 8, ty - 4, 7, 7); } g.textAlign = 'left'; g.fillStyle = i ? c.text : c.ink; g.font = `${i ? 500 : 600} 11px ${FONT}`; g.fillText(k, x + (col ? 20 : 8), ty); g.textAlign = 'right'; g.fillStyle = c.ink; g.font = `600 11px ${FONT}`; g.fillText(t, x + w - 8, ty); });
    }
    function set(k, v) { store(k, v); env.redraw(); if (win && k in MDEF) win.paint(); }
    function panel(btn) {
      const vals = () => Object.keys(DEF).reduce((o, k) => { o[k] = get(k); return o; }, {}), NM = env.lang === 'vi' ? { ember: 'Than hồng', deep: 'Xanh đậm', ocean: 'Đại dương', spectrum: 'Cầu vồng', gold: 'Vàng', ink: 'Xám' } : { deep: 'Deep blue', ink: 'Grey' }, names = Object.keys(kit().RAMPS).map((k) => [k, NM[k] || k[0].toUpperCase() + k.slice(1)]);
      return kit().panel(btn, {
        title: T.title, closeLabel: T.close, resetLabel: T.reset, values: vals(), onChange: set, onReset: () => { Object.keys(DEF).forEach((k) => store(k, DEF[k])); env.redraw(); return vals(); },
        rows: [
          { type: 'seg', k: 'src', label: T.pSrc, opts: [['real', T.pReal], ['est', T.pEst], ['off', T.pOff]] }, { type: 'seg', k: 'side', label: T.pShow, opts: [['both', T.both], ['long', 'Long'], ['short', 'Short']] },
          { type: 'toggle', k: 'zones', label: T.pZones }, { type: 'title', label: T.pLook },
          { type: 'seg', k: 'color', label: T.pColor, opts: [['side', T.side], ['pal', T.pPal]] }, { type: 'seg', k: 'pal', label: T.pRamp, opts: names }, { type: 'seg', k: 'scale', label: T.pScale, opts: [['view', T.pView], ['all', T.pAll]] },
          { type: 'range', k: 'cut', label: T.pCut, min: 0, max: 40, step: 1, fmt: (v) => v + '%' }, { type: 'range', k: 'bright', label: T.pBright, min: 20, max: 100, step: 5, fmt: (v) => v + '%' },
          { type: 'toggle', k: 'cum', label: T.pCum }, { type: 'toggle', k: 'top', label: T.pTop }, { type: 'toggle', k: 'hover', label: T.pHover }, { type: 'note', text: T.pNote },
        ],
      });
    }

    // ================================================================== big window
    function openMap() {
      if (win) return win; const K = kit(), esc = K.esc;
      if (!document.getElementById('ms-liqmap-css')) { const s = document.createElement('style'); s.id = 'ms-liqmap-css'; s.textContent = CSS; document.head.appendChild(s); }
      let sym = page, f = null, got = false, seq = 0, hov = null, view = null, G = null; const syms = MAIN.slice(); if (!syms.includes(page)) syms.push(page);
      const mo = K.modal({ title: T.title, closeLabel: T.close, cls: 'ms-lmap', onClose: stop, html: `<div class="lm-bar"></div><div class="lm-sum"></div><p class="lm-note" role="status" hidden></p><div class="lm-plot"><canvas aria-hidden="true"></canvas><div class="lm-tip" hidden></div><input type="range" min="0" max="1" step="1" value="0" aria-label="${esc(T.scrub)}"></div><div class="lm-leg"></div><p class="lm-foot"></p>` });
      const q = (s) => mo.body.querySelector(s), bar = q('.lm-bar'), plot = q('.lm-plot'), cv = q('canvas'), tip = q('.lm-tip'), scrub = q('.lm-plot input');
      const seg = (k, label, opts, cur) => `<span class="lm-f"><span>${esc(label)}</span><span class="lm-seg" role="group" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" data-k="${k}" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</span></span>`;
      const price = () => (sym === page && livePx()) || (f && num(f.px)) || 0;
      const fmtOwn = (p) => p.toLocaleString('en-US', p >= 1000 ? { maximumFractionDigits: p < 10000 ? 1 : 0 } : p >= 10 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { minimumFractionDigits: 3, maximumFractionDigits: 3 });
      const px = (p) => (sym === page ? String(env.fmtPx(p)) : fmtOwn(p)), estRows = () => (sym === page && (get('m_est') || (got && sources(f, Date.now()).state !== 'ok')) ? estimate() : null); // no real positions: the estimate is all there is, and the note says so

      function stop() { clearInterval(timer); ro.disconnect(); win = null; }
      async function fetchSym() { const my = ++seq, r = await file(sym); if (my !== seq || !win) return; f = r; got = true; paint(); }
      async function probe() { for (const s of ETF) { if (syms.includes(s)) continue; const r = await file(s); if (!win) return; if (r && sources(r, Date.now()).state !== 'none') { syms.push(s); syms.sort((a, b) => MAIN.concat(ETF).indexOf(a) - MAIN.concat(ETF).indexOf(b)); controls(); } } }
      /** Redraw the controls only when they change: replacing them on every tick would drop the keyboard focus. */
      function controls() {
        const s = sources(f, Date.now()), canEst = sym === page && !!estimate(), html = seg('sym', T.sym, syms.map((x) => [x, x]), sym) + (s.gmx ? seg('m_src', T.src, [['hl', 'Hyperliquid'], ['gmx', 'GMX'], ['both', T.both]], get('m_src')) : '') + seg('m_range', T.range, [5, 10, 20, 40].map((r) => [r, `±${r}%`]), get('m_range')) + seg('m_by', T.by, [['side', T.side], ['lev', T.lev]], get('m_by')) + (canEst ? `<label class="lm-chk"><input type="checkbox" data-est${get('m_est') ? ' checked' : ''}>${esc(T.est)}</label>` : '');
        if (bar._h === html) return; const a = document.activeElement, back = a && bar.contains(a) ? (a.dataset.k ? `[data-k="${a.dataset.k}"][data-v="${a.dataset.v}"]` : '[data-est]') : null; bar._h = html; bar.innerHTML = html; const n = back && bar.querySelector(back); if (n) n.focus();
      }
      function model() {
        const s = sources(f, Date.now()), P = price(), want = s.gmx ? { hl: s.hl && get('m_src') !== 'gmx', gmx: get('m_src') !== 'hl' } : { hl: s.hl, gmx: false }; if (!want.hl && !want.gmx && s.state === 'ok') want.hl = s.hl, want.gmx = !s.hl;
        const base = s.state === 'ok' && P ? standing(buckets(f, want), P) : [], e = estRows(), eb = e && P ? estBuckets(e, P) : null, r = +get('m_range') || 10;
        return { s, P, want, base, step: s.state === 'ok' ? f.step : 0, est: eb && { step: eb.step, rows: standing(eb.rows, P) }, lo: P * (1 - r / 100), hi: P * (1 + r / 100), r };
      }
      function paint() {
        if (dead || !env.alive()) { mo.close(); return; } controls(); const M = view = model(), c = env.colors(), ok = M.s.state === 'ok', colL = onBg(c.liqLong, c.panel || c.bg), colS = onBg(c.liqShort, c.panel || c.bg);
        mo.setSub(sym + (ok ? ' · ' + (M.want.hl && M.want.gmx ? 'Hyperliquid + GMX' : M.want.hl ? 'Hyperliquid' : 'GMX') + ' · ' + ago(M.want.hl ? M.s.hlU : M.s.gmxU) : ''));
        const note = q('.lm-note'), msg = !got ? T.loading : ok ? '' : (M.s.state === 'old' ? fill(T.oldFile, { s: sym, a: ago(f.u) }) : fill(T.noFile, { s: sym })) + ' ' + (M.est ? T.estOnly : sym === page && estimate() ? T.estHint : ''); note.hidden = !msg; if (note.textContent !== msg) note.textContent = msg;
        const top = ok ? [1, -1].map((sd) => clusters(windowed(group(M.base, clusterGroup(M.step, M.P), M.step), M.lo, M.hi), M.P, sd).find((x) => x.price > M.lo && x.price < M.hi)) : []; M.top = top.filter(Boolean);
        const dot = (col) => `<i class="lm-dot" style="background:${col}"></i>`, sw = (sg) => [1, 3, 5].map((p) => `<span><small>${sg < 0 ? '−' : '+'}${p}%</small> <b>${env.usd(swept(M.base, M.P, sg * p))}</b></span>`).join(''), cl = (t) => (t ? `<b>${env.usd(t.usd)}</b> <small>${esc(px(t.price))} (${pctText(t.dist)})</small>` : `<small>${esc(T.none)}</small>`);
        const sum = q('.lm-sum'); sum.hidden = !ok; sum.style.display = ok ? '' : 'none';
        if (ok) sum.innerHTML = `<div><h4>${esc(T.price)}</h4><b>${esc(px(M.P))}</b></div><div><h4>${dot(colL)}${esc(T.down)}</h4><div class="lm-sw">${sw(-1)}</div></div><div><h4>${dot(colS)}${esc(T.up)}</h4><div class="lm-sw">${sw(1)}</div></div><div><h4>${dot(colL)}${esc(T.cl)}</h4>${cl(top[0])}</div><div><h4>${dot(colS)}${esc(T.cs)}</h4>${cl(top[1])}</div>`;
        q('.lm-foot').textContent = ok ? foot(M) : ''; render(); legend(M, c, colL, colS); if (hov != null) showTip(hov);
      }
      function foot(M) {
        const h = f.hl || {}, g = f.gmx, out = []; const c = num(h.cover) * 100;
        if (M.want.hl) out.push(fill(T.fHl, { w: count(h.wallets), p: count(h.positions), c: c > 0 ? c.toFixed(c < 10 ? 1 : 0) + '%' : '—', s: sym, a: ago(M.s.hlU) })); else if (!M.s.hl) out.push(T.fOldHl);
        if (M.want.gmx) out.push(fill(T.fGmx, { p: count(g.positions), a: ago(M.s.gmxU) })); else if (g && !M.s.gmx) out.push(T.fOldGmx);
        if (M.want.hl) out.push(T.fLiq); if (M.want.gmx) out.push(T.fLiqG); if (M.want.hl) out.push(T.fCross); out.push(fill(T.fFar, { b: Math.round((num(f.band) || 0.4) * 100) }), T.fLow); if (ETF.includes(sym) && sym !== page) out.push(fill(T.fPx, { s: sym })); return out.join(' ');
      }
      function legend(M, c, colL, colS) {
        const lev = LEVC[isLight(c) ? 'light' : 'dark'], box = (col, t) => `<span><i style="background:${col}"></i>${esc(t)}</span>`, ln = (col, t, d) => `<span><i class="ln${d ? ' ds' : ''}" style="border-color:${col}"></i>${esc(t)}</span>`; let h = '';
        if (M.s.state === 'ok') h = (get('m_by') === 'lev' ? LEV.map((l, i) => ((i < 4 ? M.want.hl : M.want.gmx) ? box(lev[i], l) : '')).join('') : box(colL, 'Long') + box(colS, 'Short')) + ln(colL, T.cumL) + ln(colS, T.cumS);
        if (M.est && G && G.estTop) h += ln(c.text, fill(T.estLeg, { v: env.usd(G.estTop) }), true); q('.lm-leg').innerHTML = h;
      }
      function render() {
        const W = plot.clientWidth, H = plot.clientHeight, M = view; if (!W || !H || !M) return; const dpr = root.devicePixelRatio || 1; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const g = cv.getContext('2d'), c = env.colors(), sf = c.panel || c.bg; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); G = null; if (!M.P || (!M.base.length && !M.est)) { tip.hidden = true; return; }
        const small = W < 560, x0 = small ? 46 : 58, x1 = W - (small ? 46 : 58), y0 = 54, y1 = H - 36, pw = x1 - x0, ph = y1 - y0, X = (p) => x0 + (p - M.lo) / (M.hi - M.lo) * pw, colL = onBg(c.liqLong, sf), colS = onBg(c.liqShort, sf), lev = LEVC[isLight(c) ? 'light' : 'dark'], real = M.base.length > 0;
        const step = real ? M.step : M.est.step, grp = real ? niceGroup((M.hi - M.lo) / step / (pw / (small ? 4 : 6))) : 1, w = step * grp, rows = windowed(real ? group(M.base, grp, step) : M.est.rows, M.lo, M.hi), at = new Map(rows.map((r) => [r.k, r])), cum = cumulative(M.base, M.P);
        let mx = 0; if (real) rows.forEach((r) => { mx = Math.max(mx, r.long + r.short); }); const cmx = Math.max(between(M.base, M.P, M.lo), between(M.base, M.P, M.hi)), N = 5, topL = niceTop(mx, N), topR = niceTop(cmx, N), yL = (v) => y1 - v / topL * ph, yR = (v) => y1 - v / topR * ph;
        G = { x0, x1, y0, y1, w, k0: Math.floor(M.lo / w), k1: Math.ceil(M.hi / w) - 1, at, real, X }; g.lineJoin = 'round'; g.textBaseline = 'middle';
        // grid + axes: both scales share the same five divisions
        g.font = `500 ${small ? 10 : 11}px ${FONT}`; g.lineWidth = 1;
        for (let i = 0; i <= N; i++) { const y = Math.round(y1 - i / N * ph) + 0.5; g.strokeStyle = env.rgba(c.grid, i ? 0.8 : 1); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.fillStyle = c.text; if (mx) { g.textAlign = 'right'; g.fillText(env.usd(topL * i / N), x0 - 6, y); } if (cmx) { g.textAlign = 'left'; g.fillText(env.usd(topR * i / N), x1 + 6, y); } }
        const wText = M.P * 1 ? fmtW(w) : ''; g.fillStyle = c.text; if (mx) { g.textAlign = 'left'; g.fillText(fill(small ? T.perBarS : T.perBar, { w: wText }), 0, 8); } if (cmx) { g.textAlign = 'right'; g.fillText(small ? T.cumAxisS : T.cumAxis, W, 8); }
        const st = niceStep((M.hi - M.lo) / Math.max(2, Math.floor(pw / (small ? 60 : 96)))); g.textAlign = 'center';
        for (let p = Math.ceil(M.lo / st) * st; p <= M.hi; p += st) { const x = X(p), tw = g.measureText(px(p)).width / 2; if (x - tw < 0 || x + tw > W) continue; g.strokeStyle = c.grid; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y1 + 4); g.stroke(); g.fillStyle = c.text; g.fillText(px(p), x, y1 + 13); }
        [-1, -0.5, 0.5, 1].forEach((q1) => { const x = X(M.P * (1 + q1 * M.r / 100)); g.textAlign = q1 === -1 ? 'left' : q1 === 1 ? 'right' : 'center'; g.fillStyle = c.text; g.fillText(pctText(q1 * M.r, M.r === 5 && Math.abs(q1) < 1 ? 1 : 0), x, y1 + 28); }); g.textAlign = 'center';
        g.save(); g.beginPath(); g.rect(x0, y0 - 1, pw, ph + 1); g.clip();
        (M.top || []).forEach((t) => { g.fillStyle = env.rgba(t.side > 0 ? colL : colS, 0.1); g.fillRect(X(t.lo), y0, X(t.hi) - X(t.lo), ph); });
        // the curves in this window: fill below the bars, line above them
        const curve = (pts, far) => { g.beginPath(); pts.forEach(([p, v], i) => { if (i) g.lineTo(X(p), yR(v)); else g.moveTo(X(p), yR(v)); }); g.lineTo(X(far), yR(pts[pts.length - 1][1])); };
        const curves = cmx ? [[cum.long, colL, M.lo], [cum.short, colS, M.hi]] : []; curves.forEach(([pts, col, far]) => { const e = far < M.P ? Math.min(far, pts[pts.length - 1][0]) : Math.max(far, pts[pts.length - 1][0]); curve(pts, e); g.lineTo(X(e), y1); g.lineTo(X(M.P), y1); g.closePath(); g.fillStyle = env.rgba(col, 0.09); g.fill(); });
        if (real) { const by = get('m_by'); rows.forEach((r) => {
          const xa = X(r.lo), bw = X(r.hi) - xa, gap = bw > 4 ? Math.min(2, bw * 0.2) : 0; stack(r, by).forEach(([id, a, b]) => { const ya = yL(a), yb = yL(b), hh = ya - yb; g.fillStyle = by === 'lev' ? lev[id] : id === 'long' ? colL : colS; g.fillRect(xa + gap / 2, yb, Math.max(1, bw - gap), Math.max(0.5, hh - (a > 0 && hh > 3 ? 1 : 0))); }); }); }
        curves.forEach(([pts, col, far]) => { const e = far < M.P ? Math.min(far, pts[pts.length - 1][0]) : Math.max(far, pts[pts.length - 1][0]); curve(pts, e); g.strokeStyle = env.rgba(sf, 0.85); g.lineWidth = 4; g.stroke(); curve(pts, e); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); });
        if (M.est) { const er = windowed(M.est.rows, M.lo, M.hi); let em = 0; er.forEach((r) => { em = Math.max(em, r.long + r.short); }); G.estTop = em; G.estStep = M.est.step; G.estAt = new Map(M.est.rows.map((r) => [r.k, r]));
          if (em) { const path = () => { g.beginPath(); const ka = Math.floor(M.lo / M.est.step), kb = Math.ceil(M.hi / M.est.step); for (let k = ka; k <= kb; k++) { const r = G.estAt.get(k), y = y1 - (r ? r.long + r.short : 0) / em * ph * 0.94, x = X((k + 0.5) * M.est.step); if (k === ka) g.moveTo(x, y); else g.lineTo(x, y); } }; path(); g.strokeStyle = env.rgba(sf, 0.8); g.lineWidth = 3.5; g.stroke(); g.setLineDash([5, 3]); path(); g.strokeStyle = c.text; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); } }
        g.restore();
        // labels above the plot: price on the first line, clusters on the second (third when they would touch)
        const xp = X(M.P); g.strokeStyle = c.ink; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(Math.round(xp) + 0.5, 32); g.lineTo(Math.round(xp) + 0.5, y1); g.stroke(); g.setLineDash([]);
        g.font = `650 11px ${FONT}`; const lab = `${small ? '' : T.price + ' '}${px(M.P)}`, lw = g.measureText(lab).width + 12; g.fillStyle = c.ink; g.fillRect(xp - lw / 2, 16, lw, 16); g.fillStyle = sf; g.textAlign = 'center'; g.fillText(lab, xp, 24.5);
        let used = null; (M.top || []).forEach((t) => { const txt = small ? `${t.side > 0 ? 'L' : 'S'} ${env.usd(t.usd)}` : `${t.side > 0 ? 'L' : 'S'} ${env.usd(t.usd)} · ${px(t.price)} (${pctText(t.dist)})`, tw = g.measureText(txt).width + 10, x = clamp((X(t.lo) + X(t.hi)) / 2, x0 + tw / 2, x1 - tw / 2); let y = 44; if (Math.abs(x - xp) < (tw + 4) / 2) { const s = t.side > 0 ? -1 : 1; const nx = xp + s * (tw / 2 + 5); draw1(nx); return; } draw1(x); function draw1(cx) { if (used && Math.abs(cx - used[0]) < (tw + used[1]) / 2 + 4) y = 60; used = [cx, tw]; const col = t.side > 0 ? colL : colS; g.fillStyle = env.rgba(sf, 0.9); g.fillRect(cx - tw / 2, y - 8, tw, 16); g.fillStyle = env.rgba(col, 0.2); g.fillRect(cx - tw / 2, y - 8, tw, 16); g.fillStyle = c.ink; g.fillText(txt, cx, y + 0.5); } });
        if (hov != null) { const p = clamp(hov, G.k0, G.k1), xa = Math.max(x0, X(p * w)), xb = Math.min(x1, X((p + 1) * w)); g.fillStyle = env.rgba(c.ink, 0.1); g.fillRect(xa, y0, xb - xa, ph); g.strokeStyle = env.rgba(c.ink, 0.45); g.lineWidth = 1; g.strokeRect(Math.round(xa) + 0.5, y0 + 0.5, Math.max(1, Math.round(xb - xa) - 1), ph - 1); }
        scrub.min = G.k0; scrub.max = G.k1;
      }
      const fmtW = (w) => '$' + (w >= 1 ? +w.toFixed(w < 10 ? 2 : 0) : +w.toPrecision(2)).toLocaleString('en-US');
      function showTip(k) {
        if (!G) { tip.hidden = true; return; } hov = clamp(k, G.k0, G.k1); render(); if (!G) return; const M = view, c = env.colors(), sf = c.panel || c.bg, colL = onBg(c.liqLong, sf), colS = onBg(c.liqShort, sf), lev = LEVC[isLight(c) ? 'light' : 'dark'], lo = hov * G.w, hi = lo + G.w, mid = (lo + hi) / 2, r = G.at.get(hov), down = mid < M.P;
        const row = (k1, v, col) => `<p><span>${col ? `<i class="lm-dot" style="background:${col}"></i>` : ''}${esc(k1)}</span><b>${esc(v)}</b></p>`; let h = `<div class="lm-th">${esc(px(lo))} – ${esc(px(hi))}<small>${pctText((mid / M.P - 1) * 100, 2)}</small></div>`, say = `${px(lo)} – ${px(hi)}`;
        if (G.real) {
          if (r) { if (r.long) h += row('Long', env.usd(r.long), colL); if (r.short) h += row('Short', env.usd(r.short), colS); h += '<hr>'; LEV.forEach((l, i) => { const v = r.L[i] + r.S[i]; if (v) h += row(i < 4 ? l : 'GMX', env.usd(v), lev[i]); }); const nh = r.nL[0] + r.nS[0], ng = r.nL[1] + r.nS[1]; h += row(T.pos, count(nh + ng)) + '<hr>'; say += `, long ${env.usd(r.long)}, short ${env.usd(r.short)}`; } else { h += `<p>${esc(T.noBar)}</p><hr>`; say += ', ' + T.noBar; }
          const cu = env.usd(between(M.base, M.P, down ? Math.max(0, lo) : hi)); h += row(down ? T.cumL : T.cumS, cu, down ? colL : colS); say += `, ${T.cum} ${cu}`;
        }
        if (G.estAt) { const e = G.estAt.get(Math.floor(mid / G.estStep)); h += row(T.estRow, '≈ ' + env.usd(e ? e.long + e.short : 0)); }
        tip.innerHTML = h; tip.hidden = false; const x = G.X(mid), tw = tip.offsetWidth, W = plot.clientWidth; tip.style.left = clamp(x < W / 2 ? x + G.w / 2 * (G.X(1) - G.X(0)) + 12 : x - tw - 12, 2, W - tw - 2) + 'px'; scrub.value = hov; scrub.setAttribute('aria-valuetext', say);
      }
      function clearTip() { hov = null; tip.hidden = true; render(); }
      const point = (e) => { if (!G) return; const r = plot.getBoundingClientRect(), x = e.clientX - r.left; if (x < G.x0 - 4 || x > G.x1 + 4) { if (e.pointerType === 'mouse') clearTip(); return; } const k = Math.floor((view.lo + clamp((x - G.x0) / (G.x1 - G.x0), 0, 1) * (view.hi - view.lo)) / G.w); if (k !== hov || tip.hidden) showTip(k); };
      plot.addEventListener('pointerdown', point); plot.addEventListener('pointermove', point); plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') clearTip(); });
      scrub.addEventListener('focus', () => { if (scrub.matches(':focus-visible') && G && hov == null) showTip(Math.floor(view.P / G.w)); }); scrub.addEventListener('input', () => showTip(+scrub.value)); scrub.addEventListener('blur', clearTip);
      bar.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; hov = null; tip.hidden = true; const { k, v } = b.dataset; if (k === 'sym') { if (v === sym) return; sym = v; f = null; got = false; paint(); fetchSym(); } else { store(k, k === 'm_range' ? +v : v); paint(); } });
      bar.addEventListener('change', (e) => { if (e.target.matches('[data-est]')) { store('m_est', e.target.checked); paint(); } });
      const ro = new ResizeObserver(() => { render(); if (hov != null) showTip(hov); }); ro.observe(plot);
      // the price moves all the time, the file about once a minute
      let n = 0; const timer = setInterval(() => { if (dead || !env.alive()) { mo.close(); return; } if (++n % 12 === 0) fetchSym(); else paint(); }, 5000);
      win = { close: mo.close, paint, el: mo.el }; paint(); fetchSym().then(probe); return win;
    }

    return { load, draw, hover, panel, openMap, get, set, setTf() { /* bars are by price: nothing depends on the timeframe */ }, destroy() { dead = true; if (win) win.close(); data = est = null; memo = {}; } };
  }
  return { core, create };
});
