/*
 * Market Structure: footprint layer (window.BCMs.footprint). Taker buy/sell volume per price row and bar, with value area,
 * diagonal imbalances, zones, naked POCs, closed-bar signals and the totals strip under the chart.
 * History = the collector's 5-min day files / 1-min rolling file (data/hub/fp/…), live trades continue after the file's `u`.
 *   core          pure maths (tested in server/test/hub-ms-footprint.test.mjs)
 *   create(env)   one instance per symbol; env and instance contract: see hub-structure.js
 */
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root && root.document) { root.BCMs = root.BCMs || {}; root.BCMs.footprint = mod; }
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), EPS = 1e-9, MAX_ROWS = 6000;

  // ====================================================================================================== core
  // agg  = {t, step, k0, b:[…], s:[…], ver}  one bar; row i covers [(k0+i)*step, (k0+i+1)*step); b/s = taker buy/sell size (coin)
  // view = agg merged m rows at a time, plus everything derived from the rows (see view())
  function niceStep(x) { if (!(x > 0)) return 1; const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return +((f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e).toPrecision(6); }
  const rowOf = (px, step) => Math.floor(px / step + EPS);
  const newAgg = (t, step) => ({ t, step, k0: 0, b: [], s: [], ver: 0 });
  function addCell(a, k, b, s) {
    if (!a.b.length) { a.k0 = k; a.b.push(b); a.s.push(s); a.ver++; return true; }
    let i = k - a.k0; if (i < -MAX_ROWS || i > a.b.length + MAX_ROWS) return false; // a broken print must not allocate millions of rows
    if (i < 0) { const pad = new Array(-i).fill(0); a.b = pad.concat(a.b); a.s = pad.concat(a.s); a.k0 = k; i = 0; }
    while (a.b.length <= i) { a.b.push(0); a.s.push(0); }
    a.b[i] += b; a.s[i] += s; a.ver++; return true;
  }
  /** Add rows of another step: a source row is shared out over the target rows it overlaps, so totals never change. */
  function addRows(a, k0, b, s, step) {
    const same = Math.abs(step - a.step) < step * 1e-6;
    for (let i = 0; i < b.length; i++) {
      const vb = +b[i] || 0, vs = +s[i] || 0; if (!vb && !vs) continue;
      if (same) { addCell(a, k0 + i, vb, vs); continue; }
      const lo = (k0 + i) * step / a.step, hi = (k0 + i + 1) * step / a.step;
      for (let k = Math.floor(lo + 1e-6); k < hi - 1e-6; k++) { const f = (Math.min(hi, k + 1) - Math.max(lo, k)) / (hi - lo); if (f > 1e-6) addCell(a, k, vb * f, vs * f); }
    }
  }
  /** Day files → bars of tfSec. files: [{u, tf, step, bars:[[t,k0,buy,sell]…]}]. The coarsest step wins so no row is invented. */
  function aggregate(files, tfSec, step) {
    files = files.filter((f) => f && f.step > 0 && Array.isArray(f.bars)); const m = new Map(); let u = 0, first = Infinity;
    if (!step) step = files.reduce((x, f) => Math.max(x, f.step), 0);
    files.forEach((f) => {
      if (f.u > u) u = f.u;
      f.bars.forEach((r) => {
        if (!Array.isArray(r) || !Array.isArray(r[2]) || !Array.isArray(r[3]) || !r[2].length) return;
        const t = Math.floor(r[0] / tfSec) * tfSec; let a = m.get(t); if (!a) m.set(t, a = newAgg(t, step)); if (r[0] < first) first = r[0];
        addRows(a, r[1], r[2], r[3], f.step);
      });
    });
    return { bars: m, step, u, first };
  }

  // ---------- rows ----------
  const MERGES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  /** Rows merged into one so that a row is at least minPx tall and a typical bar has at most maxRows rows. prev = last answer
   *  (kept while it is still close to right, so the picture does not flip back and forth when the price scale breathes). */
  function mergeStep(pxPerRow, o) {
    o = o || {}; const min = o.minPx || 10, rows = o.medRows || 0, cap = o.maxRows || Infinity; if (!(pxPerRow > 0)) return o.prev || 1;
    const ok = (m, tol) => m * pxPerRow >= min * tol && rows / m <= cap / tol; const want = MERGES.find((m) => ok(m, 1)) || MERGES[MERGES.length - 1];
    if (o.prev && o.prev !== want && MERGES.includes(o.prev)) { if (o.prev < want ? ok(o.prev, 0.85) : !ok(want, 1.15) && o.prev <= want * 2.5) return o.prev; }
    return want;
  }
  function mergeRows(a, m) {
    if (m === 1) return { k0: a.k0, b: a.b, s: a.s, step: a.step };
    const k0 = Math.floor(a.k0 / m), n = a.b.length ? Math.floor((a.k0 + a.b.length - 1) / m) - k0 + 1 : 0, b = new Array(n).fill(0), s = new Array(n).fill(0);
    for (let i = 0; i < a.b.length; i++) { const j = Math.floor((a.k0 + i) / m) - k0; b[j] += a.b[i]; s[j] += a.s[i]; }
    return { k0, b, s, step: a.step * m };
  }
  /** Highest-volume row; on a tie the one nearest the middle of the bar. */
  function pocRow(vol) { const mid = (vol.length - 1) / 2; let p = 0; for (let i = 1; i < vol.length; i++) if (vol[i] > vol[p] || (vol[i] === vol[p] && Math.abs(i - mid) < Math.abs(p - mid))) p = i; return p; }
  /** [lo, hi] rows around the POC holding at least pct (0..1) of the volume, always adding the heavier neighbour. */
  function valueArea(vol, poc, pct) {
    let tot = 0; for (const v of vol) tot += v; let lo = poc, hi = poc, s = vol[poc] || 0; const want = tot * (pct || 0.7) - tot * 1e-9;
    while (s < want && (lo > 0 || hi < vol.length - 1)) { const dn = lo > 0 ? vol[lo - 1] : -1, up = hi < vol.length - 1 ? vol[hi + 1] : -1; if (up >= dn) s += vol[++hi]; else s += vol[--lo]; }
    return [lo, hi];
  }
  /** Diagonal imbalances, bit mask per row: 1 = buyers (buy here vs sell one row lower), 2 = sellers (sell here vs buy one row
   *  higher). ratio in % (300 = 3×). Rows below `min` (coin) or below 25 % of the bar's average row are noise and never count;
   *  the outermost rows have no diagonal partner on one side and cannot be an imbalance on that side. A row that is heavy both
   *  ways only stands next to thin rows, it favours nobody: no mark. */
  function imbalances(b, s, ratio, min) {
    const n = b.length, out = new Uint8Array(n), r = (ratio || 300) / 100; let tot = 0; for (let i = 0; i < n; i++) tot += b[i] + s[i];
    const floor = Math.max(min || 0, 0.25 * tot / (n || 1)); if (!(floor > 0)) return out;
    for (let i = 0; i < n; i++) { if (i > 0 && b[i] >= floor && b[i] >= r * s[i - 1]) out[i] |= 1; if (i < n - 1 && s[i] >= floor && s[i] >= r * b[i + 1]) out[i] |= 2; if (out[i] === 3) out[i] = 0; }
    return out;
  }
  /** Runs of ≥ minRun rows with the same imbalance → [{lo, hi, dir}] (row indexes, dir 1 buyers, -1 sellers). */
  function stacks(mask, minRun) {
    const out = []; [[1, 1], [2, -1]].forEach(([bit, dir]) => { let run = 0; for (let i = 0; i <= mask.length; i++) { if (i < mask.length && mask[i] & bit) run++; else { if (run >= (minRun || 3)) out.push({ lo: i - run, hi: i - 1, dir }); run = 0; } } });
    return out;
  }
  /** Unfinished auction: the outermost row still traded on both sides (smaller side ≥ 40 % of the larger) with at least an
   *  average row's volume. → {hi, lo} booleans. Uses the finest rows. */
  function unfinished(b, s) {
    const n = b.length; if (n < 4) return { hi: false, lo: false }; let tot = 0; for (let i = 0; i < n; i++) tot += b[i] + s[i];
    const f = (i) => b[i] + s[i] >= tot / n && Math.min(b[i], s[i]) >= 0.4 * Math.max(b[i], s[i]); return { hi: f(n - 1), lo: f(0) };
  }
  /** Low-volume bands: rows ≤ 30 % of the profile's peak with a ≥ 3× heavier node on both sides → [[lo, hi]…]. */
  function voidBands(vol) {
    let mx = 0; for (const v of vol) if (v > mx) mx = v; const low = (v) => v <= 0.3 * mx, out = []; let i = 0;
    while (i < vol.length) {
      if (!low(vol[i])) { i++; continue; } let j = i; while (j + 1 < vol.length && low(vol[j + 1])) j++;
      if (i > 0 && j < vol.length - 1) { const edge = Math.min(vol[i - 1], vol[j + 1]) / 3; let a = i, b = j; while (a <= b && vol[a] > edge) a++; while (b >= a && vol[b] > edge) b--; if (a <= b) out.push([a, b]); }
      i = j + 1;
    }
    return out;
  }
  /** Everything one bar shows at a row merge. o: {va (0..1), ratio (%), minUsd, run}. */
  function view(a, m, o) {
    const r = mergeRows(a, m), n = r.b.length, vol = new Array(n); let buy = 0, sell = 0, pv = 0, mxV = 0, mxD = 0;
    for (let i = 0; i < n; i++) { const b = r.b[i], s = r.s[i], v = vol[i] = b + s; buy += b; sell += s; pv += v * (r.k0 + i + 0.5); if (v > mxV) mxV = v; const d = Math.abs(b - s); if (d > mxD) mxD = d; }
    const tot = buy + sell, poc = pocRow(vol), vwap = tot ? pv / tot * r.step : 0, mask = imbalances(r.b, r.s, o.ratio, o.minUsd > 0 && vwap ? o.minUsd / vwap : 0);
    return { t: a.t, k0: r.k0, step: r.step, b: r.b, s: r.s, vol, n, buy, sell, tot, delta: buy - sell, vwap, mxV, mxD, poc, va: valueArea(vol, poc, o.va), imb: mask, stacks: stacks(mask, o.run) };
  }
  const rowMid = (v, i) => (v.k0 + i + 0.5) * v.step;

  // ---------- levels that extend to the right ----------
  /** marks [{i, lo, hi, dir}] (i = bar index) → same + end: index of the first later bar that trades THROUGH the zone (buyers'
   *  zone: below its low; sellers' zone: above its high), -1 = still standing. Zones already lost at their own close are dropped. */
  function zones(bars, marks, upto) {
    const n = upto == null ? bars.length : upto, out = [];
    marks.forEach((z) => { const own = bars[z.i]; if (!own || (z.dir > 0 ? own.close < z.lo : own.close > z.hi)) return; let j = z.i + 1; while (j < n && !(z.dir > 0 ? bars[j].low < z.lo : bars[j].high > z.hi)) j++; out.push(Object.assign({}, z, { end: j < n ? j : -1 })); });
    return out;
  }
  /** pocs [{i, p}] → same + end: index of the first later bar whose range touches the POC, -1 = never touched ("naked"). */
  function nakedPocs(bars, pocs, upto) {
    const n = upto == null ? bars.length : upto;
    return pocs.map((o) => { let j = o.i + 1; while (j < n && !(bars[j].low <= o.p && bars[j].high >= o.p)) j++; return Object.assign({}, o, { end: j < n ? j : -1 }); });
  }

  // ---------- signals ----------
  // Every threshold is relative to the median of the previous 20 bars (at least 10 needed, partial bars skipped).
  // Bars passed in must be closed. dir 1 = bullish reading, -1 = bearish. The same signal/direction is muted for 3 bars.
  const SIG = {
    win: 20, minWin: 10, mute: 3,
    absorb: { vol: 1.5, zone: 0.25, share: 0.35, side: 0.55, away: 0.5 },
    trap: { delta: 2, pct: 0.08, close: 0.65 },
    div: { gap: 3, delta: 1 },
    mismatch: { delta: 1.5, pct: 0.1, body: 0.5 },
    exh: { vol: 1.2, zone: 0.25, share: 0.2, away: 0.35 },
  };
  function median(arr) { if (!arr.length) return 0; const s = arr.slice().sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }
  /** Volume of the bottom (dir 1) or top (dir -1) part `z` of the bar: {v: share of the bar, hit: share sold into / bought into}. */
  function edgeZone(x, dir, z) { const n = x.b.length, k = Math.max(1, Math.round(n * z)); let b = 0, s = 0; for (let i = 0; i < k; i++) { const j = dir > 0 ? i : n - 1 - i; b += x.b[j]; s += x.s[j]; } const v = b + s, tot = x.buy + x.sell; return { v: tot ? v / tot : 0, hit: v ? (dir > 0 ? s : b) / v : 0 }; }
  /** seq [{t, open, high, low, close, buy, sell, b:[], s:[], partial?}] ascending → [{i, t, type, dir}]
   *  absorb   heavy bar (≥ 1.5× median volume): its outer quarter holds ≥ 35 % of the volume, ≥ 55 % of that hit into the
   *           extreme, yet the bar closes in the other half → the pushing side was absorbed.
   *  trap     bar with |delta| ≥ 2× median (≥ 8 % of its volume) closing near its extreme in the delta's direction, and the NEXT
   *           bar closes beyond that bar's open → those who chased are under water. Marked on the next bar.
   *  div      new 20-bar high (low) at least 3 bars after the previous one, while cumulative delta is lower (higher) than it was
   *           there by more than one median |delta| and the bar's own delta does not confirm.
   *  mismatch clear candle body (≥ half the range) against a delta ≥ 1.5× median and ≥ 10 % of volume.
   *  exh      new 20-bar extreme on less volume than the bar before and ≤ 1.2× median, ≤ 20 % of it in the outer quarter, and a
   *           close at least 35 % of the range off the extreme → nobody left to push. */
  function signals(seq, on) {
    on = on || {}; const out = [], last = {}, n = seq.length, cum = new Array(n); let c = 0; for (let i = 0; i < n; i++) { c += seq[i].buy - seq[i].sell; cum[i] = c; }
    const put = (i, type, dir) => { const k = type + dir; if (last[k] != null && i - last[k] <= SIG.mute) return; last[k] = i; out.push({ i, t: seq[i].t, type, dir }); };
    for (let i = SIG.minWin; i < n; i++) {
      const x = seq[i]; if (x.partial) continue; const from = Math.max(0, i - SIG.win), vols = [], dels = []; let hi = -1, lo = -1;
      for (let j = from; j < i; j++) { const y = seq[j]; if (hi < 0 || y.high >= seq[hi].high) hi = j; if (lo < 0 || y.low <= seq[lo].low) lo = j; if (y.partial) continue; vols.push(y.buy + y.sell); dels.push(Math.abs(y.buy - y.sell)); }
      if (vols.length < SIG.minWin) continue;
      const mv = median(vols), md = median(dels), tot = x.buy + x.sell, d = x.buy - x.sell, rng = x.high - x.low; if (!(tot > 0) || !(rng > 0)) continue;
      const pos = (x.close - x.low) / rng, full = vols.length >= SIG.win * 0.75;
      if (on.absorb !== false && x.b.length >= 4 && tot >= SIG.absorb.vol * mv) for (const dir of [1, -1]) { const e = edgeZone(x, dir, SIG.absorb.zone); if (e.v >= SIG.absorb.share && e.hit >= SIG.absorb.side && (dir > 0 ? pos : 1 - pos) >= SIG.absorb.away) put(i, 'absorb', dir); }
      const p = seq[i - 1];
      if (on.trap !== false && !p.partial && p.high > p.low) {
        const pd = p.buy - p.sell, pt = p.buy + p.sell, pp = (p.close - p.low) / (p.high - p.low), up = pd > 0;
        if (Math.abs(pd) >= SIG.trap.delta * md && Math.abs(pd) >= SIG.trap.pct * pt && (up ? pp : 1 - pp) >= SIG.trap.close && (up ? x.close < p.open : x.close > p.open)) put(i, 'trap', up ? -1 : 1);
      }
      if (on.div !== false && full) {
        if (x.high > seq[hi].high && i - hi >= SIG.div.gap && cum[i] < cum[hi] - SIG.div.delta * md && d <= 0) put(i, 'div', -1);
        if (x.low < seq[lo].low && i - lo >= SIG.div.gap && cum[i] > cum[lo] + SIG.div.delta * md && d >= 0) put(i, 'div', 1);
      }
      if (on.mismatch && Math.abs(d) >= SIG.mismatch.delta * md && Math.abs(d) >= SIG.mismatch.pct * tot && Math.abs(x.close - x.open) >= SIG.mismatch.body * rng && (x.close - x.open) * d < 0) put(i, 'mismatch', d > 0 ? 1 : -1);
      if (on.exh !== false && full && x.b.length >= 4 && tot <= SIG.exh.vol * mv && tot < p.buy + p.sell) {
        for (const dir of [1, -1]) { if (!(dir > 0 ? x.low < seq[lo].low : x.high > seq[hi].high)) continue; if (edgeZone(x, dir, SIG.exh.zone).v <= SIG.exh.share && (dir > 0 ? pos : 1 - pos) >= SIG.exh.away) put(i, 'exh', dir); }
      }
    }
    return out;
  }
  /** Running delta that restarts at 00:00 UTC. seq [{t, buy, sell}] → [cum…] */
  function dayCum(seq) { let day = null, c = 0; return seq.map((x) => { const d = Math.floor(x.t / 86400); if (d !== day) { day = d; c = 0; } return (c += x.buy - x.sell); }); }

  /** At most four characters plus sign, so a number fits half a cell. */
  function fmtQ(v) {
    const n = Math.abs(v), sg = v < 0 ? '-' : ''; if (!(n > 0)) return '0';
    const u = n >= 999.5e6 ? [1e9, 'B'] : n >= 999.5e3 ? [1e6, 'M'] : n >= 999.5 ? [1e3, 'k'] : [1, '']; const x = n / u[0];
    if (u[1]) return sg + (x >= 9.95 ? x.toFixed(0) : x.toFixed(1)) + u[1];
    return x >= 9.95 ? sg + x.toFixed(0) : x >= 0.095 ? sg + x.toFixed(1) : x >= 0.0095 ? sg + x.toFixed(2).replace('0.', '.') : '0';
  }
  const core = { niceStep, rowOf, newAgg, addCell, addRows, aggregate, MERGES, mergeStep, mergeRows, pocRow, valueArea, imbalances, stacks, unfinished, voidBands, view, rowMid, zones, nakedPocs, SIG, median, edgeZone, signals, dayCum, fmtQ };

  // ====================================================================================================== UI text
  const TX = {
    vi: {
      title: 'Cài đặt footprint', reset: 'Đặt lại mặc định', close: 'Đóng', cells: 'Ô giá', style: 'Kiểu hiển thị',
      styles: { bidask: 'Bán × Mua', delta: 'Delta', vol: 'Khối lượng', profile: 'Cột mua/bán', dprofile: 'Cột delta', color: 'Chỉ màu' },
      color: 'Tô màu theo', colors: { delta: 'Delta', vol: 'Khối lượng', none: 'Không' }, unit: 'Đơn vị', merge: 'Gộp hàng giá', auto: 'Tự động', va: 'Vùng giá trị', poc: 'Hiện POC', showva: 'Hiện vùng giá trị',
      imb: 'Mất cân bằng', imbOn: 'Mất cân bằng chéo', imbTip: 'So lệnh mua ở một mức giá với lệnh bán ở mức ngay dưới, và ngược lại.', ratio: 'Tỷ lệ chéo', min: 'Cỡ tối thiểu (nghìn USD)', minHint: '0 = tự lọc hàng quá nhỏ', run: 'Số hàng liên tiếp',
      zones: 'Vùng xếp chồng', zonesTip: 'Nhiều hàng mất cân bằng liền nhau tạo thành vùng, kéo sang phải đến khi giá đi xuyên qua.', unf: 'Phiên chưa kết thúc', unfTip: 'Ở đỉnh hoặc đáy nến vẫn còn cả mua lẫn bán đáng kể, giá có thể quay lại mức đó.', mig: 'Đường nối POC', naked: 'POC chưa chạm lại', nakedTip: 'POC của nến cũ mà giá chưa quay lại, kéo dài đến khi được chạm.',
      sig: 'Tín hiệu (chỉ nến đã đóng)', sigOn: 'Bật tín hiệu', show: 'Hiển thị', shows: { name: 'Dấu + tên', mark: 'Chỉ dấu', off: 'Tắt' },
      s: { absorb: ['Hấp thụ', 'H', 'Khối lượng lớn dồn vào một đầu nến nhưng giá đóng cửa ở nửa bên kia.'], trap: ['Kẹt lệnh', 'K', 'Một bên đuổi giá rất mạnh, nến sau đóng cửa vượt qua giá mở của nến đó nên họ đang lỗ.'], div: ['Phân kỳ', 'P', 'Giá tạo đỉnh hoặc đáy mới 20 nến nhưng delta cộng dồn không đi theo.'], mismatch: ['Nến ngược delta', 'N', 'Thân nến đi một hướng, delta lớn lại nghiêng về hướng kia.'], exh: ['Đuối sức', 'Đ', 'Giá tạo đỉnh hoặc đáy mới 20 nến nhưng khối lượng yếu, rất ít lệnh ở đầu nến rồi giá lùi lại.'] },
      tot: 'Bảng tổng', tvol: 'Khối lượng', tdelta: 'Delta', tpct: 'Delta %', tcum: 'Delta trong ngày', tcumTip: 'Cộng dồn từ 00:00 UTC.', tbs: 'Tỷ lệ mua', tbsTip: 'Phần lệnh mua chủ động trong tổng khối lượng.', dtext: 'Delta trên nến', card: 'Thẻ chi tiết khi rê chuột',
      r: { vol: 'KL', delta: 'Delta', pct: 'Delta %', cum: 'Delta ngày', bs: 'Mua %' }, c: { tot: 'Tổng', buy: 'Mua', sell: 'Bán', delta: 'Delta', pct: 'Delta %' },
      partial: 'Nến chưa đủ dữ liệu', noHist: 'Chưa có lịch sử, chỉ đếm lệnh từ lúc mở trang', src: 'Lệnh khớp thật từ các sàn mà trang đang theo dõi, không phải toàn thị trường.', from: 'Dữ liệu từ {t}.',
    },
    en: {
      title: 'Footprint settings', reset: 'Back to defaults', close: 'Close', cells: 'Price cells', style: 'Cell style',
      styles: { bidask: 'Sell × Buy', delta: 'Delta', vol: 'Volume', profile: 'Buy/sell bars', dprofile: 'Delta bars', color: 'Colour only' },
      color: 'Colour by', colors: { delta: 'Delta', vol: 'Volume', none: 'None' }, unit: 'Unit', merge: 'Rows merged', auto: 'Auto', va: 'Value area', poc: 'Show POC', showva: 'Show value area',
      imb: 'Imbalance', imbOn: 'Diagonal imbalance', imbTip: 'Compares buying at one price with selling one row lower, and the other way round.', ratio: 'Diagonal ratio', min: 'Smallest size (thousand USD)', minHint: '0 = tiny rows are filtered for you', run: 'Rows in a stack',
      zones: 'Stacked zones', zonesTip: 'Several imbalances in a row form a zone that runs right until price trades through it.', unf: 'Unfinished auction', unfTip: 'Both sides were still trading in size at the bar\'s high or low, so price may come back there.', mig: 'POC path', naked: 'Naked POCs', nakedTip: 'POCs of older bars that price has not returned to; the line ends when they are touched.',
      sig: 'Signals (closed bars only)', sigOn: 'Signals on', show: 'Display', shows: { name: 'Mark + name', mark: 'Mark only', off: 'Off' },
      s: { absorb: ['Absorption', 'A', 'Heavy volume piles into one end of the bar, yet it closes in the other half.'], trap: ['Trapped', 'T', 'One side chased hard, then the next bar closed back past that bar\'s open, leaving them at a loss.'], div: ['Divergence', 'D', 'Price makes a new 20-bar high or low but cumulative delta does not follow.'], mismatch: ['Candle vs delta', 'C', 'The candle body goes one way while a large delta leans the other way.'], exh: ['Exhaustion', 'E', 'A new 20-bar high or low on thin volume, with very little trading at the tip before price backs off.'] },
      tot: 'Totals', tvol: 'Volume', tdelta: 'Delta', tpct: 'Delta %', tcum: 'Day delta', tcumTip: 'Running total from 00:00 UTC.', tbs: 'Buy share', tbsTip: 'Taker buying as a share of all volume.', dtext: 'Delta above bars', card: 'Detail card on hover',
      r: { vol: 'Volume', delta: 'Delta', pct: 'Delta %', cum: 'Day delta', bs: 'Buy %' }, c: { tot: 'Total', buy: 'Buy', sell: 'Sell', delta: 'Delta', pct: 'Delta %' },
      partial: 'Bar is missing data', noHist: 'No history yet, counting trades since the page opened', src: 'Real trades from the venues this page follows, not the whole market.', from: 'Data from {t}.',
    },
  };
  const DEF = {
    style: 'bidask', color: 'delta', unit: 'coin', merge: 'auto', va: 70, poc: true, showva: true,
    imbOn: true, ratio: 300, min: 0, run: 3, zones: true, unf: false, mig: false, naked: false,
    sigOn: true, sigShow: 'mark', absorb: true, trap: true, div: true, mismatch: false, exh: true,
    tvol: true, tdelta: true, tpct: false, tcum: true, tbs: false, dtext: false, card: true,
  };
  const LENS = { imb: false, profile: false, void: false }, ROWKEYS = [['tvol', 'vol'], ['tdelta', 'delta'], ['tpct', 'pct'], ['tcum', 'cum'], ['tbs', 'bs']];
  const SIGKEYS = ['absorb', 'trap', 'div', 'mismatch', 'exh'], ROW_H = 16, NUM_W = 46, FONT = 'Inter, system-ui, sans-serif';
  const RAW_MS = 15 * 60000, MIN_KEEP = 12 * 3600, DAY = 86400;

  // ====================================================================================================== instance
  function create(env) {
    const T = TX[env.lang === 'vi' ? 'vi' : 'en'], sym = String(env.sym).toLowerCase();
    const phone = !!(root && root.matchMedia && root.matchMedia('(max-width: 760px), (hover: none)').matches);
    const defaults = () => Object.assign({}, DEF, { card: !phone });
    const S = {}; Object.entries(Object.assign(defaults(), LENS)).forEach(([k, d]) => { const v = env.store.get('fp2_' + k, d); S[k] = typeof v === typeof d ? v : d; }); let imbMin = 250000;

    // ---------- data ----------
    const files = new Map(), pending = new Set(), missAt = new Map(); // key 'YYYY-MM-DD' | 'm1' → file
    let raw = [], liveMin = new Map(), liveFrom = 0, foldStep = 0, wantFrom = 0, dead = false, loaded = false;
    let aggs = new Map(), step = 0, histU = 0, histFirst = Infinity, structVer = 1, cfgVer = 1, P = null, medRows = 0, merge = 0, redrawT = 0, panelRef = null, hoverT = null;
    const alive = () => !dead && env.alive(), tf = () => env.tfSec(), useM1 = () => tf() % 300 !== 0, slot = (sec) => Math.floor(sec / tf()) * tf();
    const dayKey = (sec) => new Date(sec * 1000).toISOString().slice(0, 10), dayEnd = (k) => Date.parse(k + 'T00:00:00Z') + DAY * 1000;
    function wantedKeys() {
      if (useM1()) return ['m1']; const now = Date.now() / 1000, today = Math.floor(now / DAY) * DAY;
      const from = Math.max(today - 7 * DAY, Math.min(wantFrom || Infinity, now - 160 * tf()) - 24 * tf()), out = []; // 24 bars more: the signals' median
      for (let d = today; d > from - DAY; d -= DAY) out.push(dayKey(d)); return out.slice(0, 8);
    }
    const complete = (k) => { const f = files.get(k); return !!f && k !== 'm1' && f.u >= dayEnd(k); };
    async function load() {
      const need = wantedKeys().filter((k) => !complete(k) && !pending.has(k)), today = dayKey(Date.now() / 1000); let changed = false;
      await Promise.all(need.map(async (k) => {
        const fresh = k === 'm1' || k === today; if (!fresh && Date.now() - (missAt.get(k) || 0) < 300000) return; pending.add(k);
        try { const j = await env.srv(`fp/${sym}/${k}.json`, 0, fresh ? 55000 : 600000); if (j && j.step > 0 && Array.isArray(j.bars)) { const old = files.get(k); if (!old || old.u !== j.u) { files.set(k, j); changed = true; } } if (!fresh) missAt.set(k, Date.now()); } catch (e) { /* retried on the next load */ } finally { pending.delete(k); }
      }));
      if (!alive()) return; loaded = true; if (changed || !aggs.size) rebuild(); env.redraw();
    }
    const liveStep = () => { if (step) return step; const r = raw[raw.length - 1]; return r ? niceStep(r[2] * 0.0002) : 0; };
    /** Raw prints older than 15 min → one-minute rows, so a page left open without history files stays small. */
    function fold(force) {
      const cut = force ? raw[raw.length >> 1][0] : Date.now() - RAW_MS; let i = 0; if (!foldStep) foldStep = liveStep();
      for (; i < raw.length && raw[i][0] < cut; i++) { const r = raw[i], t = Math.floor(r[0] / 60000) * 60; let a = liveMin.get(t); if (!a) liveMin.set(t, a = newAgg(t, foldStep)); addCell(a, rowOf(r[2], foldStep), r[1] ? r[3] : 0, r[1] ? 0 : r[3]); }
      if (i) raw = raw.slice(i); const old = Date.now() / 1000 - MIN_KEEP; for (const t of liveMin.keys()) { if (t < old) liveMin.delete(t); else break; }
    }
    // a live print counts only where the history files do not: after their write time, or before their first bucket
    const uncovered = (ms) => ms > histU || ms < histFirst * 1000;
    const getAgg = (t) => { let a = aggs.get(t); if (!a) aggs.set(t, a = newAgg(t, step)); return a; };
    function rebuild() {
      if (raw.length > 1000) fold(); const use = wantedKeys().map((k) => [k, files.get(k)]).filter((x) => x[1]); if (!useM1()) files.forEach((f, k) => { if (k !== 'm1' && !use.some((x) => x[0] === k)) use.push([k, f]); });
      const h = aggregate(use.map((x) => x[1]), tf()), prev = aggs; step = 0;
      histU = use.reduce((m, [k, f]) => Math.max(m, k === 'm1' ? f.u : Math.min(f.u, dayEnd(k))), 0); histFirst = h.first; step = h.step || liveStep(); aggs = h.bars;
      if (step) {
        liveMin.forEach((a, t) => { if (t * 1000 >= histU || (t + 60) <= histFirst) addRows(getAgg(slot(t)), a.k0, a.b, a.s, a.step); });
        raw.forEach((r) => { if (uncovered(r[0])) addCell(getAgg(slot(r[0] / 1000)), rowOf(r[2], step), r[1] ? r[3] : 0, r[1] ? 0 : r[3]); });
      }
      // unchanged bars keep their object, and with it every cached view
      let same = prev.size === aggs.size; const sum = (x) => x.reduce((p, q) => p + q, 0);
      aggs.forEach((a, t) => { const o = prev.get(t); if (o && o.step === a.step && o.k0 === a.k0 && o.b.length === a.b.length && Math.abs(sum(o.b) - sum(a.b)) < 1e-6 && Math.abs(sum(o.s) - sum(a.s)) < 1e-6) aggs.set(t, o); else same = false; });
      if (!same) structVer++;
    }
    function onTrade(t) {
      if (dead || !t || !(t.px > 0) || !(t.sz > 0) || !(t.ts > 0)) return; const buy = t.side === 'buy' ? 1 : 0, l = raw[raw.length - 1]; if (!liveFrom) liveFrom = t.ts;
      if (l && l[0] === t.ts && l[1] === buy && l[2] === t.px) l[3] += t.sz; else raw.push([t.ts, buy, t.px, t.sz]);
      if (raw.length > 60000) fold(true);
      if (!step) step = liveStep();
      if (uncovered(t.ts)) { const bt = slot(t.ts / 1000), isNew = !aggs.has(bt); addCell(getAgg(bt), rowOf(t.px, step), buy ? t.sz : 0, buy ? 0 : t.sz); if (isNew) structVer++; }
      if (!redrawT) redrawT = env.later(() => { redrawT = 0; if (alive()) env.redraw(); }, 700) || 1;
    }

    // ---------- derived, cached ----------
    const vopt = () => ({ va: S.va / 100, ratio: S.ratio, minUsd: S.min * 1000, run: S.run });
    function viewOf(a, m) {
      const c = a.views || (a.views = new Map()), x = c.get(m); if (x && x.ver === a.ver && x.cfg === cfgVer) return x;
      const v = view(a, m, vopt()); v.ver = a.ver; v.cfg = cfgVer; if (!x && c.size > 4) c.delete(c.keys().next().value); c.set(m, v); return v;
    }
    const usdOf = (a) => { if (a.usd && a.usd[0] === a.ver) return a.usd; let b = 0, s = 0; for (let i = 0; i < a.b.length; i++) { const p = (a.k0 + i + 0.5) * a.step; b += a.b[i] * p; s += a.s[i] * p; } return (a.usd = [a.ver, b, s]); };
    const idx = (bars, t) => { let lo = 0, hi = bars.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].time === t) return m; if (bars[m].time < t) lo = m + 1; else hi = m - 1; } return -1; };
    // a bar is partial when trades are missing inside it: before the first history bucket, or between the file's end and the first live print
    function partialOf(t) { const e = (t + tf()) * 1000, s = t * 1000; if (histU) { if (s < histFirst * 1000 && e > histFirst * 1000) return true; const end = liveFrom && liveFrom > histU + 90000 ? liveFrom : 0; return !!end && e > histU && s < end; } return !!liveFrom && s < liveFrom; }
    /** Sequence over all bars: running day delta, signals (fixed row size, so zooming never changes them). Rebuilt when a bar closes or history changes. */
    function prepare(bars) {
      const lastT = bars.length ? bars[bars.length - 1].time : 0, key = structVer + '|' + cfgVer + '|' + lastT + '|' + bars.length + '|' + (bars.length ? bars[0].time : 0); if (P && P.key === key) return P;
      const list = [...aggs.values()].filter((a) => a.b.length && a.t <= lastT).sort((x, y) => x.t - y.t), closed = list.filter((a) => a.t < lastT);
      medRows = median(closed.slice(-200).map((a) => a.b.length)) || (list.length ? list[list.length - 1].b.length : 0);
      const sm = MERGES.find((m) => medRows / m <= 18) || 1, seq = [], cum = new Map();
      closed.forEach((a) => { const i = idx(bars, a.t); if (i < 0) return; const v = viewOf(a, sm), b = bars[i]; seq.push({ t: a.t, i, open: b.open, high: b.high, low: b.low, close: b.close, buy: v.buy, sell: v.sell, b: v.b, s: v.s, partial: partialOf(a.t) }); });
      dayCum(closed.map((a) => { const v = viewOf(a, sm); return { t: a.t, buy: v.buy, sell: v.sell }; })).forEach((c, i) => cum.set(closed[i].t, c));
      const sig = new Map(); if (S.sigOn && S.sigShow !== 'off') signals(seq, { absorb: S.absorb, trap: S.trap, div: S.div, mismatch: S.mismatch, exh: S.exh }).forEach((g) => { const a = sig.get(g.t) || []; a.push(g); sig.set(g.t, a); });
      return (P = { key, list, closed, sig, cum, lastT, lastCum: closed.length ? [closed[closed.length - 1].t, cum.get(closed[closed.length - 1].t)] : null, ext: new Map() });
    }
    function cumOf(a, v) { const c = P.cum.get(a.t); if (c != null) return c; const l = P.lastCum; return (l && Math.floor(l[0] / DAY) === Math.floor(a.t / DAY) ? l[1] : 0) + v.delta; }
    /** Zones and naked POCs of the closed bars at the row size on screen, resolved against closed bars; the live bar is checked while drawing. */
    function extend(bars, m) {
      let e = P.ext.get(m); if (e) return e; const marks = [], pocs = [], n = bars.length - 1;
      P.closed.forEach((a) => { const i = idx(bars, a.t); if (i < 0) return; const v = viewOf(a, m); if (S.zones && S.imbOn) v.stacks.forEach((z) => marks.push({ i, lo: (v.k0 + z.lo) * v.step, hi: (v.k0 + z.hi + 1) * v.step, dir: z.dir })); if (S.naked && v.tot) pocs.push({ i, p: rowMid(v, v.poc) }); });
      e = { zones: zones(bars, marks, n), pocs: nakedPocs(bars, pocs, n) }; P.ext.set(m, e); if (P.ext.size > 4) P.ext.delete(P.ext.keys().next().value); return e;
    }

    // ---------- draw ----------
    const footRows = () => ROWKEYS.filter(([k]) => S[k]), footerHeight = () => footRows().length * ROW_H;
    const q = (v, px) => fmtQ(S.unit === 'usd' ? v * px : v), signed = (v, px) => (v > 0 ? '+' : '') + q(v, px);
    const pctText = (d, tot) => { const p = tot ? d / tot * 100 : 0; return (p > 0 ? '+' : '') + p.toFixed(Math.abs(p) < 9.95 ? 1 : 0) + '%'; };
    function draw(g, v) {
      const bars = env.bars(); if (!bars || !bars.length || !(v.W > 0)) return; const c = v.c || env.colors(), W = v.W, H = v.H - footerHeight(), t0 = v.t0 || 0, t1 = v.t1, rgba = env.rgba;
      if (!useM1() && t0 > 0 && (!wantFrom || t0 < wantFrom)) { wantFrom = t0; if (loaded && wantedKeys().some((k) => !files.has(k) && !pending.has(k) && Date.now() - (missAt.get(k) || 0) > 300000 && k !== dayKey(Date.now() / 1000))) load(); }
      prepare(bars); const live = bars[bars.length - 1]; g.save(); g.lineWidth = 1; g.textBaseline = 'middle';
      if (step && P.list.length) {
        const ref = live.close, y1 = v.Y(ref), y2 = v.Y(ref + step * 20), pxRow = y1 != null && y2 != null ? Math.abs(y1 - y2) / 20 : 0;
        const wide = v.barW >= NUM_W && S.style !== 'color'; merge = S.merge === 'auto' ? mergeStep(pxRow, wide ? { minPx: 10, medRows, maxRows: 60, prev: merge } : { minPx: 3, medRows, maxRows: 28, prev: merge }) : +S.merge || 1;
        const vis = []; P.list.forEach((a) => { if (a.t < t0 || a.t > t1) return; const x = v.X(a.t); if (x == null || x < -v.barW || x > W + v.barW) return; const i = idx(bars, a.t); if (i >= 0) vis.push({ a, x, bar: bars[i], w: viewOf(a, merge) }); });
        g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
        const prof = S.profile || S.void ? profileOf(vis, pxRow) : null; if (prof && S.void) drawVoids(g, v, c, prof, W, rgba);
        const ext = (S.zones && S.imbOn) || S.naked ? extend(bars, merge) : null; if (ext) drawZones(g, v, c, ext, bars, W, H, rgba);
        cells(g, v, c, vis, merge * pxRow, H, rgba); if (S.mig) migration(g, v, c, vis, rgba);
        if (S.imb) bubbles(g, v, c, vis, ref, rgba); if (prof && S.profile) drawProfile(g, v, c, prof, W, H, rgba);
        marks(g, v, c, vis, H, rgba); g.restore();
        if (footerHeight()) footer(g, v, c, vis, W, H, rgba);
        if (S.card && v.cross && v.cross.time != null) { const o = vis.find((o2) => o2.a.t === v.cross.time); if (o) card(g, v, c, o, W, H, rgba); }
      } else if (footerHeight()) footer(g, v, c, [], W, H, rgba);
      if (loaded && !histU && P.list.length < 12) { g.font = `11px ${FONT}`; g.textAlign = 'center'; const w = g.measureText(T.noHist).width + 16; g.fillStyle = rgba(c.panel, 0.92); g.fillRect(W / 2 - w / 2, H - 26, w, 20); g.fillStyle = c.text; g.fillText(T.noHist, W / 2, H - 15.5); }
      g.restore();
    }
    function cells(g, v, c, vis, rowPx, H, rgba) {
      const fw = Math.max(1, Math.min(180, v.barW * (v.barW > 5 ? 0.94 : 1))), slim = fw >= 10 ? (fw >= NUM_W ? 5 : 3) : 0, num = v.barW >= NUM_W && S.style !== 'color' && rowPx >= 9.5, pro = S.style === 'profile' || S.style === 'dprofile', showN = num && (!pro || fw >= 74);
      const one = S.style === 'delta' || S.style === 'vol' || S.style === 'dprofile', half = (fw - slim) / 2, pad = half >= 30 ? 4 : 2, fs = clamp(Math.min(rowPx - 2, one ? 11 : (half - pad - 1) / 1.95), 8, 11); if (showN) g.font = `${fs}px ${FONT}`;
      const gap = rowPx >= 5 ? 1 : 0;
      vis.forEach((o) => {
        const w = o.w, L = Math.round(o.x - fw / 2), cl = L + slim, cw = fw - slim, mid = cl + cw / 2, ys = [], px = w.vwap;
        const yTop = v.Y((w.k0 + w.n) * w.step), yBot = v.Y(w.k0 * w.step); if (yTop == null || yBot == null || yBot < 0 || yTop > H) return;
        // the chart's own candle would shine through the cells: cover it, then draw a slim one on the left edge
        if (fw >= 4) { g.fillStyle = c.bg; g.fillRect(L - 0.5, yTop, fw + 1, yBot - yTop); }
        if (slim) { const up = o.bar.close >= o.bar.open, yh = v.Y(o.bar.high), yl = v.Y(o.bar.low), yo = v.Y(o.bar.open), yc = v.Y(o.bar.close); if (yh != null && yl != null && yo != null && yc != null) { g.fillStyle = up ? c.up : c.down; const cx = L + (slim - 1) / 2; g.fillRect(cx - 0.5, yh, 1, yl - yh); g.fillRect(L, Math.min(yo, yc), slim - 1, Math.max(1, Math.abs(yc - yo))); } }
        for (let i = 0; i <= w.n; i++) ys.push(v.Y((w.k0 + i) * w.step));
        for (let i = 0; i < w.n; i++) {
          const yb = ys[i], ya = ys[i + 1]; if (ya == null || yb == null || yb < 0 || ya > H || !w.vol[i]) continue; const h = Math.max(1, yb - ya - gap), b = w.b[i], s = w.s[i], d = b - s, im = S.imbOn ? w.imb[i] : 0;
          if (S.color === 'delta') { g.fillStyle = rgba(d >= 0 ? c.up : c.down, (pro ? 0.03 : 0.06) + (pro ? 0.1 : num ? 0.34 : 0.62) * Math.sqrt(Math.abs(d) / (w.mxD || 1))); g.fillRect(cl, ya, cw, h); } else if (S.color === 'vol') { g.fillStyle = rgba(c.blue || c.hvl, 0.05 + (pro ? 0.12 : num ? 0.42 : 0.7) * w.vol[i] / (w.mxV || 1)); g.fillRect(cl, ya, cw, h); } else if (!num && !pro) { g.fillStyle = rgba(c.text, 0.18); g.fillRect(cl, ya, cw, h); }
          if (pro && fw >= 8) {
            if (S.style === 'profile') { const mx = Math.max(w.mxV, 1e-12), k = (cw / 2 - 1) / mx; const lo = showN ? 0.3 : 0.5, hi = showN ? 0.6 : 0.95; g.fillStyle = rgba(c.down, im & 2 ? hi : lo); g.fillRect(mid - s * k, ya, s * k, h); g.fillStyle = rgba(c.up, im & 1 ? hi : lo); g.fillRect(mid, ya, b * k, h); } else { const k = (cw / 2 - 1) / (w.mxD || 1), len = Math.abs(d) * k; g.fillStyle = rgba(d >= 0 ? c.up : c.down, showN ? 0.4 : 0.6); g.fillRect(d >= 0 ? mid : mid - len, ya, len, h); }
          }
          if (showN) {
            const ty = ya + h / 2 + 0.5; const chip = (side) => { g.fillStyle = side > 0 ? c.up : c.down; g.fillRect(side > 0 ? mid + 1 : cl, ya, cw / 2 - 1, h); g.fillStyle = c.bg; };
            if (one) { const d1 = S.style !== 'vol'; g.textAlign = 'center'; g.fillStyle = c.ink; g.fillText(d1 ? signed(d, px) : q(w.vol[i], px), mid, ty); if (im) { g.fillStyle = im & 1 ? c.up : c.down; g.fillRect(im & 1 ? cl + cw - 3 : cl, ya, 3, h); } } else if (pro) { g.fillStyle = c.ink; g.textAlign = 'left'; g.fillText(q(s, px), cl + 4, ty); g.textAlign = 'right'; g.fillText(q(b, px), cl + cw - 4, ty); } else { // bars grow from the middle, so their numbers sit on the outer edges
              g.textAlign = 'right'; if (im & 2) chip(-1); else g.fillStyle = s >= b ? c.ink : c.text; g.fillText(q(s, px), mid - pad, ty);
              g.textAlign = 'left'; if (im & 1) chip(1); else g.fillStyle = b >= s ? c.ink : c.text; g.fillText(q(b, px), mid + pad, ty);
            }
          } else if (im && fw >= 7 && !pro) { const e = fw >= 16 ? 3 : 2; if (im & 1) { g.fillStyle = c.up; g.fillRect(cl + cw - e, ya, e, h); } if (im & 2) { g.fillStyle = c.down; g.fillRect(cl, ya, e, h); } }
        }
        if (S.showva && fw >= 6) { const a = ys[w.va[0]], b = ys[w.va[1] + 1]; if (a != null && b != null) { g.fillStyle = rgba(c.accent, 0.75); g.fillRect(L + fw + 0.5, b, fw >= 16 ? 2 : 1, Math.max(1, a - b - gap)); } }
        if (S.poc && w.tot) { const yb = ys[w.poc], ya = ys[w.poc + 1]; if (ya != null && yb != null) { if (fw >= 6 && yb - ya >= 4) { g.strokeStyle = c.accent; if (num) { g.lineWidth = rowPx >= 14 ? 1.5 : 1; g.strokeRect(cl, ya - 0.5, cw, yb - ya); g.lineWidth = 1; } else g.strokeRect(cl + 0.5, ya + 0.5, cw - 1, Math.max(1, yb - ya - gap - 1)); } else { g.fillStyle = c.accent; g.fillRect(cl, (ya + yb) / 2 - 0.5, cw, 1); } } }
        if (S.unf && o.a.t < P.lastT) { const f = o.a.unf && o.a.unf[0] === o.a.ver ? o.a.unf[1] : (o.a.unf = [o.a.ver, unfinished(o.a.b, o.a.s)])[1]; g.strokeStyle = c.warn; g.setLineDash([2, 2]); [[f.hi, yTop - 1.5], [f.lo, yBot + 1.5]].forEach(([on, y]) => { if (on) { g.beginPath(); g.moveTo(L, y); g.lineTo(L + Math.max(fw, 6), y); g.stroke(); } }); g.setLineDash([]); }
      });
    }
    function drawZones(g, v, c, ext, bars, W, H, rgba) {
      const n = bars.length - 1, live = bars[n], half = v.barW / 2, xAt = (i) => v.X(bars[i].time);
      ext.zones.forEach((z) => {
        const end = z.end >= 0 ? z.end : z.i < n && (z.dir > 0 ? live.low < z.lo : live.high > z.hi) ? n : -1; if (bars[z.i].time > v.t1 || (end >= 0 && bars[end].time < v.t0)) return;
        const ya = v.Y(z.hi), yb = v.Y(z.lo); if (ya == null || yb == null || yb < 0 || ya > H) return; const x0 = xAt(z.i), xa = Math.max(0, x0 == null ? 0 : x0 + half), x1 = end >= 0 ? xAt(end) : W, xb = x1 == null ? W : Math.min(W, x1); if (xb <= xa) return;
        const col = z.dir > 0 ? c.up : c.down, h = Math.max(2, yb - ya); g.fillStyle = rgba(col, end < 0 ? 0.15 : 0.06); g.fillRect(xa, ya, xb - xa, h); if (end < 0) { g.fillStyle = rgba(col, 0.7); g.fillRect(xa, z.dir > 0 ? ya + h - 1 : ya, xb - xa, 1); }
      });
      if (S.naked) { ext.pocs.forEach((o) => {
        const end = o.end >= 0 ? o.end : live.low <= o.p && live.high >= o.p ? n : -1; if (end >= 0 && end - o.i < 5) return; if (bars[o.i].time > v.t1 || (end >= 0 && bars[end].time < v.t0)) return;
        const y = v.Y(o.p); if (y == null || y < 0 || y > H) return; const x0 = xAt(o.i), x1 = end >= 0 ? xAt(end) : W, xa = Math.max(0, x0 == null ? 0 : x0 + half); g.strokeStyle = rgba(c.accent, end < 0 ? 0.85 : 0.25); g.setLineDash(end < 0 ? [6, 3] : [2, 4]); g.beginPath(); g.moveTo(xa, y); g.lineTo(x1 == null ? W : x1, y); g.stroke();
      }); g.setLineDash([]); }
    }
    function migration(g, v, c, vis, rgba) {
      const pts = vis.map((o) => [o.x, v.Y(rowMid(o.w, o.w.poc))]).filter((p) => p[1] != null); if (pts.length < 2) return; const cut = v.barW >= NUM_W ? Math.min(180, v.barW * 0.94) / 2 : 0; // wide bars: bridge the gaps only, the line must not cross the numbers
      const path = () => { g.beginPath(); pts.forEach((p, i) => { if (!i) { g.moveTo(p[0], p[1]); return; } if (cut) { g.moveTo(pts[i - 1][0] + cut, pts[i - 1][1]); g.lineTo(p[0] - cut, p[1]); } else g.lineTo(p[0], p[1]); }); g.stroke(); };
      g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = rgba(c.bg, 0.7); path(); g.lineWidth = 1.5; g.strokeStyle = c.pain; path(); g.lineWidth = 1;
    }
    // the bubble threshold is an amount per row, so its row size is fixed (≈ 0.05 % of price) whatever the zoom
    function bubbles(g, v, c, vis, ref, rgba) {
      const m = MERGES.find((x) => x * step >= ref * 0.0004) || 1, wide = v.barW >= NUM_W, dx = wide ? Math.min(180, v.barW * 0.94) / 2 - 2 : 0; vis.forEach((o) => { const w = viewOf(o.a, m); for (let i = 0; i < w.n; i++) { const p = rowMid(w, i), usd = (w.b[i] - w.s[i]) * p; if (Math.abs(usd) < imbMin) continue; const y = v.Y(p); if (y == null) continue; const col = usd > 0 ? c.up : c.down; g.beginPath(); g.arc(o.x - dx, y, clamp(Math.sqrt(Math.abs(usd) / imbMin) * 5, 4, wide ? 10 : 24), 0, Math.PI * 2); g.fillStyle = rgba(col, 0.22); g.fill(); g.strokeStyle = rgba(col, 0.95); g.lineWidth = 1.5; g.stroke(); } }); g.lineWidth = 1;
    }
    let profC = null;
    function profileOf(vis, pxRow) {
      if (!vis.length) return null; const m = mergeStep(pxRow, { minPx: 3 }); let ver = 0; vis.forEach((o) => { ver += o.a.ver; }); const key = [m, vis[0].a.t, vis[vis.length - 1].a.t, vis.length, ver, structVer, S.va].join('|'); if (profC && profC.key === key) return profC;
      const a = newAgg(0, step * m); vis.forEach((o) => { const r = mergeRows(o.a, m); for (let i = 0; i < r.b.length; i++) addCell(a, r.k0 + i, r.b[i], r.s[i]); }); const vol = a.b.map((x, i) => x + a.s[i]), poc = pocRow(vol); return (profC = { key, a, vol, poc, mx: vol[poc] || 1, va: valueArea(vol, poc, S.va / 100), voids: voidBands(vol) });
    }
    function drawVoids(g, v, c, p, W, rgba) { p.voids.forEach(([lo, hi]) => { const ya = v.Y((p.a.k0 + hi + 1) * p.a.step), yb = v.Y((p.a.k0 + lo) * p.a.step); if (ya == null || yb == null) return; g.fillStyle = rgba(c.muted, 0.16); g.fillRect(0, ya, W, Math.max(1, yb - ya)); }); }
    function drawProfile(g, v, c, p, W, H, rgba) {
      const maxW = Math.min(130, W * 0.18), st = p.a.step; for (let i = 0; i < p.vol.length; i++) { const ya = v.Y((p.a.k0 + i + 1) * st), yb = v.Y((p.a.k0 + i) * st); if (ya == null || yb == null || yb < 0 || ya > H) continue; const inV = i >= p.va[0] && i <= p.va[1], len = maxW * p.vol[i] / p.mx, lb = p.vol[i] ? len * p.a.b[i] / p.vol[i] : 0, h = Math.max(1, yb - ya - (yb - ya >= 4 ? 1 : 0)); g.fillStyle = rgba(c.up, inV ? 0.55 : 0.25); g.fillRect(0, ya, lb, h); g.fillStyle = rgba(c.down, inV ? 0.55 : 0.25); g.fillRect(lb, ya, len - lb, h); }
      g.font = `600 10px ${FONT}`; g.textAlign = 'left'; const used = [];
      [['POC', (p.a.k0 + p.poc + 0.5) * st, c.accent], ['VAH', (p.a.k0 + p.va[1] + 1) * st, c.text], ['VAL', (p.a.k0 + p.va[0]) * st, c.text]].forEach(([n, price, col]) => { const y = v.Y(price); if (y == null || y < 0 || y > H) return; g.setLineDash(n === 'POC' ? [] : [4, 3]); g.strokeStyle = rgba(col, 0.8); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); if (used.some((u) => Math.abs(u - y) < 13)) return; used.push(y); const s = `${n} ${env.fmtPx(price)}`, w = g.measureText(s).width + 8, x = maxW + 4; g.fillStyle = rgba(c.panel, 0.9); g.fillRect(x, y - 7, w, 14); g.fillStyle = col === c.accent ? c.accent : c.ink; g.fillText(s, x + 4, y + 0.5); });
    }
    function marks(g, v, c, vis, H, rgba) {
      const dt = S.dtext && v.barW >= 28, named = S.sigShow === 'name', small = v.barW < 13, taken = [];
      for (let q2 = vis.length - 1; q2 >= 0; q2--) {
        const o = vis[q2], w = o.w, yH = v.Y(o.bar.high), yL = v.Y(o.bar.low), rt = v.Y((w.k0 + w.n) * w.step), rb = v.Y(w.k0 * w.step); if (yH == null || yL == null || rt == null || rb == null) continue; let up = Math.max(16, Math.min(yH, rt) - 3), dn = Math.min(H - 16, Math.max(yL, rb) + 3);
        if (dt) { g.font = `600 10px ${FONT}`; g.textAlign = 'center'; g.fillStyle = w.delta >= 0 ? c.up : c.down; g.fillText(signed(w.delta, w.vwap), o.x, up - 6); up -= 14; }
        (P.sig.get(o.a.t) || []).forEach((s) => {
          const col = s.dir > 0 ? c.up : c.down, info = T.s[s.type];
          if (small) { const y = s.dir > 0 ? dn : up, r = 4, k = s.dir > 0 ? 1 : -1; g.fillStyle = col; g.beginPath(); g.moveTo(o.x, y); g.lineTo(o.x - r, y + k * 7); g.lineTo(o.x + r, y + k * 7); g.closePath(); g.fill(); if (s.dir > 0) dn += 9; else up -= 9; return; }
          g.font = `700 9.5px ${FONT}`; let txt = named ? info[0] : info[1], bw = Math.max(13, g.measureText(txt).width + 8); const y = s.dir > 0 ? dn : up - 13; const box = (ww) => [o.x - ww / 2, y, o.x + ww / 2, y + 13], hit = (r) => taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
          if (named && hit(box(bw))) { txt = info[1]; bw = 13; } const r = box(bw); taken.push(r); g.fillStyle = col; rr(g, r[0], r[1], bw, 13, 3); g.fill(); g.fillStyle = c.bg; g.textAlign = 'center'; g.fillText(txt, o.x, y + 7); if (s.dir > 0) dn += 15; else up -= 15;
        });
      }
    }
    function footer(g, v, c, vis, W, H, rgba) {
      const rows = footRows(), fh = rows.length * ROW_H; g.save(); g.beginPath(); g.rect(0, H, W, fh); g.clip(); g.fillStyle = c.panel; g.fillRect(0, H, W, fh);
      const data = vis.map((o) => { const w = o.w; return { o, vol: w.tot, delta: w.delta, pct: w.tot ? w.delta / w.tot : 0, cum: S.tcum ? cumOf(o.a, w) : 0, bs: w.tot ? w.buy / w.tot : 0.5 }; });
      const bw = Math.max(1, v.barW - (v.barW > 4 ? 1 : 0)), txt = v.barW >= 32; g.font = `600 10px ${FONT}`; const lw = rows.length ? Math.max(...rows.map(([, id]) => g.measureText(T.r[id]).width)) + 10 : 0;
      rows.forEach(([, id], r) => {
        const y = H + r * ROW_H, h = ROW_H - 1; g.fillStyle = c.grid; g.fillRect(0, y, W, 1); const abs = data.map((d) => Math.abs(d[id])).sort((a, b) => a - b), top = id === 'pct' ? 0.3 : abs.length ? abs[Math.floor((abs.length - 1) * 0.95)] || 1 : 1; // 95th percentile: one spike must not wash out the row
        data.forEach((d) => {
          const x = d.o.x - v.barW / 2, val = d[id], a = 0.08 + 0.6 * Math.min(1, Math.abs(val) / top); let s;
          if (id === 'bs') { const hb = h * val; g.fillStyle = rgba(c.down, 0.35); g.fillRect(x, y + 1, bw, h - hb); g.fillStyle = rgba(c.up, 0.35); g.fillRect(x, y + 1 + h - hb, bw, hb); s = Math.round(val * 100) + '%'; } else { g.fillStyle = id === 'vol' ? rgba(c.blue || c.hvl, a) : rgba(val >= 0 ? c.up : c.down, a); g.fillRect(x, y + 1, bw, h); s = id === 'vol' ? q(val, d.o.w.vwap) : id === 'pct' ? pctText(d.delta, d.vol) : signed(val, d.o.w.vwap); }
          if (txt && x >= lw - 2) { g.font = `10px ${FONT}`; g.textAlign = 'center'; g.fillStyle = c.ink; g.fillText(s, d.o.x, y + 1 + h / 2 + 0.5); }
        });
        g.fillStyle = rgba(c.panel, 0.94); g.fillRect(0, y + 1, lw, h); g.fillStyle = c.text; g.font = `600 10px ${FONT}`; g.textAlign = 'left'; g.fillText(T.r[id], 5, y + 1 + h / 2 + 0.5);
      });
      g.restore();
    }
    function card(g, v, c, o, W, H, rgba) {
      const w = o.w, px = w.vwap, col = w.delta >= 0 ? c.up : c.down;
      const L = [[T.c.tot, S.unit === 'usd' ? '$' + q(w.tot, px) : q(w.tot, px) + (env.crypto ? ' ' + env.sym : ''), c.ink], [T.c.buy, q(w.buy, px), c.up], [T.c.sell, q(w.sell, px), c.down], [T.c.delta, signed(w.delta, px), col], [T.c.pct, pctText(w.delta, w.tot), col], ['POC', env.fmtPx(rowMid(w, w.poc)), c.accent], ['VAH', env.fmtPx((w.k0 + w.va[1] + 1) * w.step), c.ink], ['VAL', env.fmtPx((w.k0 + w.va[0]) * w.step), c.ink]];
      const sg = P.sig.get(o.a.t) || [], notes = sg.map((s) => [(s.dir > 0 ? '▲ ' : '▼ ') + T.s[s.type][0], s.dir > 0 ? c.up : c.down]); if (partialOf(o.a.t)) notes.push([T.partial, c.warn]);
      const cx = Math.max(o.x, v.cross.x == null ? o.x : v.cross.x), lh = 16; g.font = `600 11px ${FONT}`; const nw = Math.max(0, ...notes.map((n) => g.measureText(n[0]).width)), cw = Math.max(136, nw + 20), ch = (L.length + notes.length) * lh + 12 + (notes.length ? 5 : 0); let x = cx + v.barW / 2 + 12; if (x + cw > W - 4) x = Math.min(o.x, cx) - v.barW / 2 - 12 - cw; x = clamp(x, 4, Math.max(4, W - cw - 4)); const y = clamp((v.cross.y == null ? 60 : v.cross.y) - ch / 2, 4, Math.max(4, H - ch - 4));
      g.fillStyle = rgba(c.panel, 0.97); rr(g, x, y, cw, ch, 5); g.fill(); g.strokeStyle = c.grid; g.stroke();
      L.forEach(([k, s, cl], i) => { const ty = y + 6 + lh * (i + 0.5) + 0.5; g.textAlign = 'left'; g.font = `11px ${FONT}`; g.fillStyle = c.text; g.fillText(k, x + 9, ty); g.textAlign = 'right'; g.font = `600 11px ${FONT}`; g.fillStyle = cl; g.fillText(s, x + cw - 9, ty); });
      if (notes.length) { const y0 = y + 6 + L.length * lh + 2; g.fillStyle = c.grid; g.fillRect(x + 9, y0, cw - 18, 1); g.textAlign = 'left'; notes.forEach(([s, cl], i) => { g.fillStyle = cl; g.fillText(s, x + 9, y0 + 3 + lh * (i + 0.5)); }); }
    }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

    // ---------- settings ----------
    const bare = (k) => String(k).replace(/^fp2_/, '');
    function get(k) { k = bare(k); return k === 'imbMin' ? imbMin : S[k]; }
    function set(k, v) {
      k = bare(k); if (k === 'imbMin') { if (+v > 0) imbMin = +v; env.redraw(); return; } // the page owns and stores this threshold
      if (!(k in S)) return; S[k] = typeof S[k] === 'boolean' ? !!v : typeof S[k] === 'number' ? +v : String(v); env.store.set('fp2_' + k, S[k]); cfgVer++; if (k === 'merge' || k === 'style') merge = 0; env.redraw();
    }
    function panel(btn) {
      const kit = root && root.BCMs && root.BCMs.kit; if (!kit) return null; const opts = (o) => Object.entries(o), tg = (k, label, tip) => ({ type: 'toggle', k, label, tip }), coin = env.crypto ? env.sym : env.lang === 'vi' ? 'Hợp đồng' : 'Units', s = summary();
      const note = (s.hasHistory ? T.from.replace('{t}', new Date(s.from * 1000).toLocaleString(env.lang === 'vi' ? 'vi-VN' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : T.noHist + '.') + ' ' + T.src;
      return (panelRef = kit.panel(btn, {
        title: T.title, closeLabel: T.close, resetLabel: T.reset, values: Object.assign({}, S), onChange: set, onClose: () => { panelRef = null; },
        onReset: () => { Object.entries(defaults()).forEach(([k, v]) => { S[k] = v; env.store.set('fp2_' + k, v); }); cfgVer++; merge = 0; env.redraw(); return Object.assign({}, S); },
        rows: [
          { type: 'title', label: T.cells }, { type: 'seg', k: 'style', label: T.style, opts: opts(T.styles) }, { type: 'seg', k: 'color', label: T.color, opts: opts(T.colors) }, { type: 'seg', k: 'unit', label: T.unit, opts: [['coin', coin], ['usd', 'USD']] },
          { type: 'seg', k: 'merge', label: T.merge, opts: [['auto', T.auto], ['1', '1'], ['2', '2'], ['5', '5'], ['10', '10']] }, { type: 'range', k: 'va', label: T.va, min: 50, max: 95, step: 1, fmt: (v) => v + '%' }, tg('poc', T.poc), tg('showva', T.showva),
          { type: 'title', label: T.imb }, tg('imbOn', T.imbOn, T.imbTip), tg('zones', T.zones, T.zonesTip), { type: 'range', k: 'ratio', label: T.ratio, min: 110, max: 1000, step: 10, fmt: (v) => v + '%' }, { type: 'num', k: 'min', label: T.min, min: 0, max: 100000, step: 1, hint: T.minHint }, { type: 'range', k: 'run', label: T.run, min: 2, max: 5, step: 1 },
          tg('unf', T.unf, T.unfTip), tg('naked', T.naked, T.nakedTip), tg('mig', T.mig),
          { type: 'title', label: T.sig }, tg('sigOn', T.sigOn), { type: 'seg', k: 'sigShow', label: T.show, opts: opts(T.shows) }, ...SIGKEYS.map((k) => tg(k, T.s[k][0], T.s[k][2])),
          { type: 'title', label: T.tot }, tg('tvol', T.tvol), tg('tdelta', T.tdelta), tg('tpct', T.tpct), tg('tcum', T.tcum, T.tcumTip), tg('tbs', T.tbs, T.tbsTip), tg('dtext', T.dtext), tg('card', T.card),
          { type: 'note', text: note },
        ],
      }));
    }

    // ---------- API ----------
    function setTf() { wantFrom = 0; merge = 0; P = null; profC = null; aggs = new Map(); structVer++; rebuild(); return load(); }
    function summary() { let from = Infinity; aggs.forEach((a) => { if (a.t < from) from = a.t; }); if (histU && histFirst > from) from = Math.min(histFirst, liveFrom ? liveFrom / 1000 : Infinity); return { hasHistory: histU > 0, from: isFinite(from) ? Math.floor(from) : null }; }
    function deltaBars() { return [...aggs.values()].filter((a) => a.b.length).sort((x, y) => x.t - y.t).map((a) => { const u = usdOf(a); return { time: a.t, buy: u[1], sell: u[2] }; }); }
    function hover(v) { const t = v && v.cross ? v.cross.time : null; if (t === hoverT) return; hoverT = t; if (S.card) env.redraw(); }
    function destroy() { dead = true; if (panelRef) panelRef.close(); files.clear(); raw = []; liveMin.clear(); aggs = new Map(); P = null; profC = null; }
    return { load, draw, panel, get, set, setTf, destroy, hover, onTrade, summary, deltaBars, footerHeight };
  }
  return { core, create, DEFAULTS: DEF };
});
