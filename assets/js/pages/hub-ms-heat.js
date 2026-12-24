/*
 * Market Structure — resting-order heatmap (window.BCMs.heat).
 * Data: /data/hub/depth/<sym>/<day>.json (5-minute columns) + live.json (newest one-minute snapshot), sizes in thousand USD.
 * Colour cells are kept in a small offscreen bitmap (one pixel per bar × price row) that is only rebuilt when data, settings,
 * timeframe or the visible window change; every frame just stretches it. The overlay lies above the candles, so the candle
 * shapes are cut out of the heat layer: they keep their full contrast whatever the palette.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(() => (node ? require('./hub-ms-kit.js') : root.BCMs.kit), root);
  if (node) module.exports = api;
  if (root && root.document) { root.BCMs = root.BCMs || {}; root.BCMs.heat = api; }
})(typeof window !== 'undefined' ? window : null, function (getKit, root) {
  'use strict';
  const COL = 300, DAY = 86400, MAX_BACK = 7;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ================================================================== core (pure)
  const dayKey = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
  /** UTC days [YYYY-MM-DD] that the range t0..t1 (s) needs, oldest first, at most `back` days before today. */
  function dayList(t0, t1, now, back = MAX_BACK) {
    const today = Math.floor(now / DAY), a = Math.max(today - back, Math.floor(Math.max(0, t0) / DAY)), b = Math.min(today, Math.floor(Math.min(t1, now) / DAY)), out = [];
    for (let d = a; d <= b; d++) out.push(dayKey(d * DAY));
    return out;
  }
  /** Move a [k0, values] row from one price step to another; sizes are shared out by overlap, so the total is kept. */
  function rebin(k0, v, from, to) {
    if (from === to || !v.length) return { k0, v };
    const n0 = Math.floor(k0 * from / to + 1e-9), n1 = Math.ceil((k0 + v.length) * from / to - 1e-9), out = new Float32Array(Math.max(1, n1 - n0));
    for (let i = 0; i < v.length; i++) {
      if (!v[i]) continue; const a = (k0 + i) * from, b = a + from;
      for (let k = Math.max(n0, Math.floor(a / to + 1e-9)); k < n1 && k * to < b - 1e-9; k++) out[k - n0] += v[i] * Math.max(0, Math.min(b, (k + 1) * to) - Math.max(a, k * to)) / from;
    }
    return { k0: n0, v: out };
  }
  /** Sum of two rows on the same step. */
  function addRows(a, b) {
    if (!a) return b; if (!b) return a;
    const k0 = Math.min(a.k0, b.k0), v = new Float32Array(Math.max(a.k0 + a.v.length, b.k0 + b.v.length) - k0);
    for (let i = 0; i < a.v.length; i++) v[a.k0 - k0 + i] += a.v[i];
    for (let i = 0; i < b.v.length; i++) v[b.k0 - k0 + i] += b.v[i];
    return { k0, v };
  }
  /** One file column [t, mid, perp, spot] → {t, mid, k0, v} for the chosen source ('perp' | 'spot' | 'both'), or null. */
  function readCol(c, step, to, source) {
    if (!Array.isArray(c) || !(c[0] > 0) || !(c[1] > 0)) return null;
    const row = (r) => (Array.isArray(r) && Array.isArray(r[1]) && r[1].length && isFinite(r[0]) ? rebin(r[0], Float32Array.from(r[1], (x) => (x > 0 ? x : 0)), step, to) : null);
    const r = source === 'perp' ? row(c[2]) : source === 'spot' ? row(c[3]) : addRows(row(c[2]), row(c[3]));
    return r ? { t: c[0], mid: c[1], k0: r.k0, v: r.v } : null;
  }
  /** Files (any order) → columns ascending by time on one price step, no duplicates. */
  function columns(files, source, to) {
    const m = new Map();
    files.forEach((f) => { if (!f || !(f.step > 0) || !Array.isArray(f.cols)) return; f.cols.forEach((c) => { const o = readCol(c, f.step, to, source); if (o) m.set(o.t, o); }); });
    return [...m.values()].sort((a, b) => a.t - b.t);
  }
  /**
   * Columns → Map(bar time → {t, mid, k0, v, ask, n, wall}). v = average over the columns recorded inside the bar, ask = the part
   * of it that stood above mid (null when one column: compare with mid instead). Bars shorter than a column repeat that column.
   * masks: optional per-column wall masks; a cell stays a wall when it was one for at least a quarter of the bar.
   */
  function aggregate(cols, tfSec, step, masks) {
    const out = new Map();
    if (tfSec <= COL) {
      cols.forEach((c, i) => { const o = { t: c.t, mid: c.mid, k0: c.k0, v: c.v, ask: null, n: 1, wall: masks ? masks[i] : null }; for (let t = Math.ceil(c.t / tfSec) * tfSec; t < c.t + COL; t += tfSec) out.set(t, o); });
      return out;
    }
    for (let i = 0; i < cols.length;) {
      const t = Math.floor(cols[i].t / tfSec) * tfSec; let j = i, lo = Infinity, hi = -Infinity, mid = 0;
      for (; j < cols.length && cols[j].t < t + tfSec; j++) { const c = cols[j]; mid += c.mid; if (c.k0 < lo) lo = c.k0; if (c.k0 + c.v.length > hi) hi = c.k0 + c.v.length; }
      const n = j - i, v = new Float32Array(hi - lo), ask = new Float32Array(hi - lo), cnt = masks ? new Uint16Array(hi - lo) : null;
      for (let q = i; q < j; q++) {
        const c = cols[q], off = c.k0 - lo, m = masks && masks[q];
        for (let x = 0; x < c.v.length; x++) { const s = c.v[x] / n; v[off + x] += s; if ((c.k0 + x + 0.5) * step >= c.mid) ask[off + x] += s; if (m && m[x]) cnt[off + x]++; }
      }
      const need = Math.max(1, Math.ceil(n / 4));
      out.set(t, { t, mid: mid / n, k0: lo, v, ask, n, wall: cnt ? Uint8Array.from(cnt, (x) => (x >= need ? 1 : 0)) : null }); i = j;
    }
    return out;
  }
  const askPart = (b, i, step) => (b.ask ? b.ask[i] : (b.k0 + i + 0.5) * step >= b.mid ? b.v[i] : 0);
  /**
   * Walls: a cell that is the largest within ±2 rows, at least `ratio` × the median of the rows 2–7 away and not tiny for its column,
   * and that keeps standing (±1 row drift) for `persist` columns in a row. Returns one Uint8Array mask per column.
   */
  function walls(cols, o = {}) {
    const ratio = o.ratio || 3, persist = o.persist || 3, near = [];
    const hit = cols.map(({ v }) => {
      const n = v.length, h = new Uint16Array(n); let s = 0, c = 0; for (let i = 0; i < n; i++) if (v[i] > 0) { s += v[i]; c++; }
      const floor = c ? s / c / 2 : Infinity;
      for (let i = 0; i < n; i++) {
        const x = v[i]; if (!(x > 0) || x < floor || x < (v[i - 1] || 0) || x < (v[i + 1] || 0) || x < (v[i - 2] || 0) || x < (v[i + 2] || 0)) continue;
        near.length = 0; for (let d = 2; d <= 7; d++) { if (i - d >= 0) near.push(v[i - d]); if (i + d < n) near.push(v[i + d]); }
        if (near.length < 4) continue; near.sort((a, b) => a - b); if (x >= ratio * near[near.length >> 1]) h[i] = 1;
      }
      return h;
    });
    const run = (from, dir) => {
      const r = hit.map((h) => new Uint16Array(h.length));
      for (let q = from; q >= 0 && q < cols.length; q += dir) {
        const p = q - dir, linked = p >= 0 && p < cols.length && Math.abs(cols[p].t - cols[q].t) <= COL * 1.5, off = linked ? cols[q].k0 - cols[p].k0 : 0;
        for (let i = 0; i < hit[q].length; i++) if (hit[q][i]) r[q][i] = 1 + (linked ? Math.max(r[p][i + off - 1] || 0, r[p][i + off] || 0, r[p][i + off + 1] || 0) : 0);
      }
      return r;
    };
    const f = run(0, 1), b = run(cols.length - 1, -1);
    return hit.map((h, q) => Uint8Array.from(h, (x, i) => (x && f[q][i] + b[q][i] - 1 >= persist ? 1 : 0)));
  }
  /** Typical size by distance from mid (in rows), smoothed; used to lift the thin far part of the book. */
  function distProfile(cols, step) {
    const s = [], n = [];
    cols.forEach((c) => { for (let i = 0; i < c.v.length; i++) if (c.v[i] > 0) { const d = Math.floor(Math.abs(c.k0 + i + 0.5 - c.mid / step)); while (s.length <= d) { s.push(0); n.push(0); } s[d] += c.v[i]; n[d]++; } });
    const cs = [0], cn = [0]; for (let d = 0; d < s.length; d++) { cs.push(cs[d] + s[d]); cn.push(cn[d] + n[d]); }
    return s.map((_, d) => { const w = 2 + Math.round(d * 0.15), a = Math.max(0, d - w), b = Math.min(s.length, d + w + 1), k = cn[b] - cn[a]; return k ? (cs[b] - cs[a]) / k : 0; });
  }
  /** Weight per distance row: 1 where the book is thickest, more where it is thin (never above `cap`). */
  function distWeights(prof, cap = 8) { const m = Math.max(0, ...prof); return Float32Array.from(prof, (x) => (x > 0 ? clamp(m / x, 1, cap) : cap)); }
  /** Low / high values for the colour scale from a sample of cell sizes (zeros ignored). mode 'auto' = both by percentile, else high = max. */
  function scaleOf(sample, max, lowPct, highPct, mode, quantile) {
    if (!sample.length) return { lo: 0, hi: 0 };
    const lo = lowPct > 0 ? quantile(sample, lowPct / 100) : 0, hi = mode === 'auto' ? quantile(sample, highPct / 100) : max;
    return { lo, hi: hi > lo ? hi : Math.max(max, lo * 1.0001) };
  }
  /** Size → 0..1; below the cut-off → -1 (not drawn). */
  function norm(v, lo, hi, curve) {
    if (!(v > 0) || v < lo) return -1; if (v >= hi) return 1;
    if (curve === 'log') { const a = Math.max(lo, hi / 1000); return v <= a ? 0 : Math.log(v / a) / Math.log(hi / a); }
    const u = (v - lo) / (hi - lo); return curve === 'linear' ? u : Math.sqrt(u);
  }
  /** Rows to merge so one drawn row is at least minPx tall. */
  function rowFactor(pxPerRow, minPx) { const need = minPx / pxPerRow; for (let m = 1; m < 1e7; m *= 10) for (const f of [1, 2, 3, 5]) if (f * m >= need) return f * m; return 1e7; }
  /** Largest resting size on each side of mid: {bid:{k, v}|null, ask:{k, v}|null}. */
  function topLevels(b, step) {
    const r = { bid: null, ask: null };
    if (b) for (let i = 0; i < b.v.length; i++) { const v = b.v[i], s = (b.k0 + i + 0.5) * step >= b.mid ? 'ask' : 'bid'; if (v > 0 && (!r[s] || v > r[s].v)) r[s] = { k: b.k0 + i, v }; }
    return r;
  }
  /** Palette on a light page: big sizes must be the dark end, or they vanish into the background. */
  function shade(ramp, name, t, light) {
    if (!light) return ramp(name, t);
    if (name === 'spectrum') return ramp(name, t);
    if (name !== 'ember') return ramp(name, 1 - (0.12 + 0.88 * t));
    const c = ramp(name, 0.3 + 0.58 * t), d = clamp((t - 0.7) / 0.3, 0, 1); return [c[0] + (138 - c[0]) * d, c[1] + (12 - c[1]) * d, c[2] + (20 - c[2]) * d].map(Math.round);
  }
  const core = { dayList, rebin, addRows, readCol, columns, aggregate, askPart, walls, distProfile, distWeights, scaleOf, norm, rowFactor, topLevels, shade };

  // ================================================================== text
  const TXT = {
    en: {
      title: 'Resting orders over time', close: 'Close', reset: 'Reset', gScale: 'Colour', gShow: 'Show',
      low: 'Hide the smallest', high: 'Full colour from', lowF: (v) => v + '% of cells', highF: (v) => 'top ' + +(100 - v).toFixed(1) + '%',
      scale: 'Scale by', auto: 'Auto', vmax: 'Largest in view', amax: 'Largest loaded', curve: 'Contrast', sqrt: 'Balanced', linear: 'Linear', log: 'Log',
      pal: 'Palette', pals: { ember: 'Ember', viridis: 'Viridis', deep: 'Deep blue', ocean: 'Ocean', spectrum: 'Spectrum', gold: 'Gold', ink: 'Grey' },
      color: 'Colour by', one: 'Size', side: 'Bid / ask', src: 'Orders from', perp: 'Perp', spot: 'Spot', both: 'Perp + spot',
      view: 'View', heat: 'Heatmap', walls: 'Walls only', live: 'Live book only',
      far: 'Lift far walls', farTip: 'Compare each size with what is usual at that distance from price', smooth: 'Smooth', prof: 'Book bars', profTip: 'Bars of the live book at the right edge', lines: 'Largest walls', linesTip: 'Dashed line at the biggest live size on each side',
      liveCol: 'Extend live book', liveTip: 'Carry the newest snapshot to the right edge', hover: 'Size on hover',
      bid: 'Bid', ask: 'Ask', now: 'live',
      note: (v) => `${v ? v + '. ' : 'Nothing recorded yet for this symbol. '}Book snapshots every minute, averaged per bar, in USD. Resting orders can be pulled at any time. Recording starts when our server does, so older bars stay empty.`,
    },
    vi: {
      title: 'Lệnh chờ theo thời gian', close: 'Đóng', reset: 'Về mặc định', gScale: 'Màu', gShow: 'Hiển thị',
      low: 'Ẩn lệnh nhỏ', high: 'Đậm nhất từ', lowF: (v) => v + '% số ô', highF: (v) => 'top ' + +(100 - v).toFixed(1) + '%',
      scale: 'Thang màu', auto: 'Tự động', vmax: 'Lớn nhất đang xem', amax: 'Lớn nhất đã tải', curve: 'Tương phản', sqrt: 'Cân bằng', linear: 'Tuyến tính', log: 'Log',
      pal: 'Bảng màu', pals: { ember: 'Than hồng', viridis: 'Viridis', deep: 'Xanh đậm', ocean: 'Đại dương', spectrum: 'Cầu vồng', gold: 'Vàng', ink: 'Xám' },
      color: 'Tô theo', one: 'Độ lớn', side: 'Mua / bán', src: 'Lấy lệnh từ', perp: 'Perp', spot: 'Spot', both: 'Perp + spot',
      view: 'Kiểu xem', heat: 'Bản đồ nhiệt', walls: 'Chỉ tường lệnh', live: 'Chỉ sổ lệnh lúc này',
      far: 'Làm rõ tường ở xa', farTip: 'So mỗi mức với độ lớn thường thấy ở khoảng cách đó', smooth: 'Làm mịn', prof: 'Cột sổ lệnh', profTip: 'Thanh ngang của sổ lệnh lúc này ở mép phải', lines: 'Tường lớn nhất', linesTip: 'Đường gạch ở mức lệnh lớn nhất mỗi bên',
      liveCol: 'Kéo dài sổ lệnh', liveTip: 'Kéo ảnh chụp mới nhất tới mép phải', hover: 'Xem số khi rê chuột',
      bid: 'Mua', ask: 'Bán', now: 'lúc này',
      note: (v) => `${v ? v + '. ' : 'Mã này chưa có dữ liệu ghi lại. '}Sổ lệnh chụp mỗi phút, lấy trung bình theo nến, tính bằng USD. Lệnh chờ có thể bị rút bất cứ lúc nào. Dữ liệu chỉ có từ khi máy chủ bắt đầu ghi, nến cũ hơn để trống.`,
    },
  };
  const DEF = { low: 60, high: 99, scale: 'auto', curve: 'sqrt', pal: 'ember', color: 'one', src: 'both', view: 'heat', far: false, smooth: false, prof: true, lines: true, livecol: true, hover: true };
  const OPT = { scale: ['auto', 'vmax', 'amax'], curve: ['sqrt', 'linear', 'log'], pal: ['ember', 'viridis', 'deep', 'ocean', 'spectrum', 'gold', 'ink'], color: ['one', 'side'], src: ['both', 'perp', 'spot'], view: ['heat', 'walls', 'live'] };
  const RANGE = { low: [0, 90], high: [91, 100] };
  const FONT = 'Inter, "Be Vietnam Pro", system-ui, sans-serif';

  // ================================================================== instance
  function create(env) {
    const kit = getKit(), T = TXT[env.lang === 'vi' ? 'vi' : 'en'], sym = String(env.sym).toLowerCase(), P2 = (n) => String(n).padStart(2, '0');
    const bare = (k) => String(k).replace(/^heat_/, '');
    const valid = (k, v) => { if (OPT[k]) return OPT[k].includes(v) ? v : DEF[k]; if (RANGE[k]) return isFinite(v) && v !== null && v !== '' ? clamp(+v, RANGE[k][0], RANGE[k][1]) : DEF[k]; return !!v; };
    const S = {}; Object.keys(DEF).forEach((k) => { S[k] = valid(k, env.store.get('heat_' + k, DEF[k])); });
    const src = () => (env.crypto ? S.src : 'perp');

    const files = new Map(), tried = new Map();   // day → file; day → last request (ms)
    let live = null, vis = null, dead = false, pending = false, ver = 0, prep = null, img = null, layer = null, all = null;

    // ---------- data ----------
    const nowSec = () => Math.floor(Date.now() / 1000);
    const ended = (day) => Date.parse(day + 'T00:00:00Z') + DAY * 1000;
    /** A finished day never changes: keep it once the file was written after midnight. */
    const settled = (day) => { const f = files.get(day); return !!f && f.u >= ended(day); };
    function wanted() { const n = nowSec(), r = vis || [n - Math.min(MAX_BACK * DAY, 220 * env.tfSec()), n]; return dayList(r[0], r[1], n); }
    async function fetchDays(days) {
      await Promise.all(days.map(async (d) => { tried.set(d, Date.now()); let f = null; try { f = await env.srv(`depth/${sym}/${d}.json`, 0, 60000); } catch (e) { /* keep what we have */ } if (f && f.step > 0 && Array.isArray(f.cols)) files.set(d, f); }));
    }
    const missing = (d) => { const t = tried.get(d); return !settled(d) && (!t || (Date.now() - t > (files.has(d) || d === dayKey(nowSec()) ? 55000 : 600000))); };
    async function load() {
      const days = new Set(wanted().filter(missing)); days.add(dayKey(nowSec()));
      const [l] = await Promise.all([env.srv(`depth/${sym}/live.json`, 5 * 60000, 30000).catch(() => null), fetchDays([...days])]);
      if (dead || !env.alive()) return;
      live = l && l.step > 0 && Array.isArray(l.col) ? l : null; changed(); env.redraw();
    }
    /** The visible range reached days that are not loaded: get them once scrolling settles. */
    function need() {
      if (pending || !wanted().some((d) => !tried.has(d))) return; pending = true;
      env.later(async () => { const days = wanted().filter((d) => !tried.has(d)); await fetchDays(days); pending = false; if (dead || !env.alive()) return; changed(); env.redraw(); }, 250);
    }
    function changed() { ver++; prep = null; img = null; all = null; ready(); }
    /** Columns, live book and per-bar averages for the current source and timeframe. */
    function ready() {
      if (prep) return prep;
      const days = [...files.keys()].sort(), last = live || files.get(days[days.length - 1]); if (!last) return null;
      const step = last.step, s = src(), cols = columns(days.map((d) => files.get(d)), s, step), now = live ? readCol(live.col, live.step, step, s) : null;
      if (now) { const t = Math.floor(now.t / COL) * COL; if (!cols.length || t > cols[cols.length - 1].t) cols.push({ t, mid: now.mid, k0: now.k0, v: now.v }); }
      const w = S.far ? distWeights(distProfile(cols, step)) : null;
      const masks = S.view === 'walls' ? walls(cols) : null, lc = cols[cols.length - 1];
      if (now && masks) { const m = masks[masks.length - 1]; now.wall = Uint8Array.from(now.v, (_, i) => m[now.k0 + i - lc.k0] || 0); }   // one snapshot cannot prove a wall: take it from the newest column
      prep = { step, cols, now, w, bars: aggregate(cols, env.tfSec(), step, masks), tops: topLevels(now, step) }; return prep;
    }
    function status() {
      let from = null; files.forEach((f) => { if (f.cols.length && f.cols[0][0] > 0 && (from === null || f.cols[0][0] * 1000 < from)) from = f.cols[0][0] * 1000; });
      // more = the day before the first loaded one was not looked at yet, so `from` is not proven to be the start of the recording
      const prev = from === null ? null : dayKey(from / 1000 - DAY);
      return { from: from === null && live ? live.col[0] * 1000 : from, live: !!live, more: prev !== null && !tried.has(prev) };
    }
    function venues() {
      const days = [...files.keys()].sort(), f = live || files.get(days[days.length - 1]), v = f && f.venues; if (!v) return '';
      const l = (n, a) => (Array.isArray(a) && a.length ? `${n}: ${a.join(', ')}` : ''); return [l(T.perp, v.perp), env.crypto ? l(T.spot, v.spot) : ''].filter(Boolean).join(' · ');
    }

    // ---------- colours ----------
    const hex = (h) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(h) || [0, '80', '80', '80']; return [1, 2, 3].map((i) => parseInt(m[i], 16)); };
    const isLight = (c) => { const [r, g, b] = hex(c.bg); return r * 0.3 + g * 0.59 + b * 0.11 > 140; };
    /** 256 packed pixels (ABGR), opacity rising with size so small orders only tint the page. */
    function lut(c, kind) {
      const light = isLight(c), end = light ? [0, 0, 0] : [255, 255, 255], base = kind === 'ask' ? hex(c.down) : kind === 'bid' ? hex(c.up) : null, out = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        const t = i / 255, top = Math.max(0, t - 0.75) * (light ? 1 : 2), rgb = base ? base.map((x, k) => Math.round(x + (end[k] - x) * top)) : shade(kit.ramp, S.pal, t, light);
        const a = base ? 0.1 + 0.8 * t : light ? 0.08 + 0.78 * Math.pow(t, 0.8) : 0.24 + 0.68 * Math.pow(t, 0.7);
        out[i] = ((Math.round(a * 255) << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
      }
      return out;
    }
    const css = (p, k = 1) => `rgba(${p & 255},${(p >> 8) & 255},${(p >> 16) & 255},${((p >>> 24) / 255 * k).toFixed(3)})`;

    // ---------- drawing ----------
    /** Add one bar's sizes to a column of merged rows. put(row, shown, askShown, full): `full` ignores the walls-only filter. */
    function eachCell(d, b, f, r0, r1, onlyWalls, put) {
      const m = b.mid / d.step, a = Math.max(0, r0 * f - b.k0), z = Math.min(b.v.length, (r1 + 1) * f - b.k0);
      for (let i = a; i < z; i++) {
        let v = b.v[i]; if (!v) continue; const k = b.k0 + i, w = d.w ? d.w[Math.min(d.w.length - 1, Math.floor(Math.abs(k + 0.5 - m)))] : 1;
        const s = askPart(b, i, d.step) * w; v *= w; const on = !onlyWalls || (b.wall && b.wall[i]); put(Math.floor(k / f), on ? v : 0, on ? s : 0, v);
      }
    }
    const thin = (a, max = 5000) => { if (a.length <= max) return a; const s = a.length / max, o = new Float64Array(max); for (let i = 0; i < max; i++) o[i] = a[Math.floor(i * s)]; return o; };
    function overall(d, f) {
      if (all && all.d === d && all.f === f) return all; const cells = []; let max = 0;
      new Set(d.bars.values()).forEach((b) => { const m = new Map(); eachCell(d, b, f, -Infinity, Infinity, false, (r, v) => m.set(r, (m.get(r) || 0) + v)); m.forEach((x) => { cells.push(x); if (x > max) max = x; }); });
      all = { d, f, max, cells: thin(cells) }; return all;
    }
    /** Bitmap for bars i0..i1 and rows r0..r1 plus a margin, so panning reuses it. */
    function build(d, bars, i0, i1, f, r0, r1, c, key) {
      const mx = Math.ceil((i1 - i0 + 1) * 0.3), my = Math.ceil((r1 - r0 + 1) * 0.3), j0 = Math.max(0, i0 - mx), j1 = Math.min(bars.length - 1, i1 + mx), q0 = r0 - my, q1 = r1 + my;
      const n = j1 - j0 + 1, h = q1 - q0 + 1, val = new Float32Array(n * h), ask = S.color === 'side' ? new Float32Array(n * h) : null, only = S.view === 'walls', sizes = [], shown = []; let max = 0;
      for (let j = j0; j <= j1; j++) {
        const b = d.bars.get(bars[j].time); if (!b) continue; const full = new Float32Array(h);
        eachCell(d, b, f, q0, q1, only, (r, v, s, x) => { const p = (q1 - r) * n + j - j0; val[p] += v; if (ask) ask[p] += s; full[q1 - r] += x; });
        if (j < i0 || j > i1) continue;
        for (let r = q1 - r1; r <= q1 - r0; r++) { if (full[r] > 0) sizes.push(full[r]); const x = val[r * n + j - j0]; if (x > 0) { if (only) shown.push(x); if (x > max) max = x; } }
      }
      const o = S.scale === 'amax' ? overall(d, f) : null, sc = scaleOf(o ? o.cells : thin(sizes), o ? o.max : max, S.low, S.high, S.scale, kit.quantile);
      if (only && S.scale === 'auto' && shown.length) sc.hi = Math.max(sc.lo * 1.0001, kit.quantile(shown, S.high / 100));
      const cv = document.createElement('canvas'); cv.width = n; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(n, h), px = new Uint32Array(im.data.buffer);
      const la = S.color === 'side' ? lut(c, 'ask') : lut(c), lb = S.color === 'side' ? lut(c, 'bid') : la;
      for (let p = 0; p < val.length; p++) { const t = norm(val[p], sc.lo, sc.hi, S.curve); if (t >= 0) px[p] = (ask && ask[p] * 2 < val[p] ? lb : la)[Math.round(t * 255)]; }
      g.putImageData(im, 0, 0);
      return { key, cv, j0, j1, q0, q1, f, sc, la, lb, span: i1 - i0, rows: r1 - r0 };
    }
    /** Candle body width the way lightweight-charts rounds it (device px), so the cut-out fits exactly. */
    function bodyWidth(sp, dpr) {
      if (sp >= 2.5 && sp <= 4) return Math.floor(3 * dpr);
      const k = 1 - 0.2 * Math.atan(Math.max(4, sp) - 4) / (Math.PI * 0.5), w = Math.max(Math.floor(dpr), Math.min(Math.floor(sp * k * dpr), Math.floor(sp * dpr)));
      return w >= 2 && w % 2 !== Math.floor(dpr) % 2 ? w - 1 : w;
    }
    function cutCandles(L, v, bars, i0, i1, xOf, sp, dpr) {
      const w = bodyWidth(sp, dpr), wick = Math.max(1, Math.min(Math.floor(dpr), Math.floor(sp * dpr))), pad = sp >= 5 ? Math.max(1, Math.round(dpr)) : 0;
      L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'destination-out'; L.fillStyle = '#000'; L.beginPath();
      for (let i = i0; i <= i1; i++) {
        const b = bars[i], yh = v.Y(b.high), yl = v.Y(b.low), yo = v.Y(b.open), yc = v.Y(b.close); if (yh == null || yl == null || yo == null || yc == null) continue;
        const x = Math.round(xOf(i) * dpr), t = Math.round(Math.min(yo, yc) * dpr), e = Math.round(Math.max(yo, yc) * dpr), l = x - Math.floor(w / 2), hi = Math.round(yh * dpr), lo = Math.round(yl * dpr);
        L.rect(l - pad, t - pad, w + 2 * pad, Math.max(1, e - t + 1) + 2 * pad); L.rect(x - Math.floor(wick / 2) - pad, hi, wick + 2 * pad, Math.max(1, lo - hi));
      }
      L.fill(); L.globalCompositeOperation = 'source-over'; L.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function firstAt(bars, t) { let a = 0, b = bars.length; while (a < b) { const m = (a + b) >> 1; if (bars[m].time < t) a = m + 1; else b = m; } return a; }

    function draw(g, v) {
      if (dead) return; const bars = env.bars(); if (!bars || !bars.length || !(v.W > 0) || !(v.H > 0)) return;
      const i0 = clamp(firstAt(bars, v.t0), 0, bars.length - 1), i1 = clamp(isFinite(v.t1) ? firstAt(bars, v.t1) : bars.length - 1, i0, bars.length - 1), n = nowSec();
      vis = [bars[i0].time, isFinite(v.t1) ? bars[i1].time + v.tfSec : n]; need();
      const d = ready(); if (!d || !(d.cols.length || d.now)) return;
      const pt = v.P(0), pb = v.P(v.H), xa = v.X(bars[i0].time), xb = v.X(bars[i1].time); if (pt == null || pb == null || !(pt > pb) || xa == null || xb == null) return;
      const c = v.c || env.colors(), sp = i1 > i0 ? (xb - xa) / (i1 - i0) : v.barW, xOf = (i) => xa + (i - i0) * sp, step = d.step;
      const f = rowFactor(v.H / ((pt - pb) / step), 3), r0 = Math.floor(pb / step / f), r1 = Math.floor(pt / step / f), y = (r) => v.Y(r * f * step);
      const key = [ver, f, v.tfSec, c.bg, c.up, c.down, bars[0].time, bars.length, bars[bars.length - 1].time].join('|');
      const a = img; if (!a || a.key !== key || i0 < a.j0 || i1 > a.j1 || r0 < a.q0 || r1 > a.q1 || Math.abs(i1 - i0 - a.span) > a.span * 0.08 + 1 || Math.abs(r1 - r0 - a.rows) > a.rows * 0.08 + 1) img = build(d, bars, i0, i1, f, r0, r1, c, key);

      const dpr = (g.getTransform && g.getTransform().a) || 1, w = Math.round(v.W * dpr), h = Math.round(v.H * dpr);
      if (!layer) layer = document.createElement('canvas'); if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
      const L = layer.getContext('2d'); L.setTransform(dpr, 0, 0, dpr, 0, 0); L.clearRect(0, 0, v.W, v.H);
      const wEnd = Math.max(0, Math.min(v.W, xOf(bars.length - 1) + sp / 2));
      if (S.view !== 'live') {
        L.imageSmoothingEnabled = S.smooth || sp * dpr < 1; L.imageSmoothingQuality = 'medium'; paste(L, y, xOf(img.j0) - sp / 2, (img.j1 - img.j0 + 1) * sp);
      }
      if (S.livecol && d.now && wEnd < v.W) liveColumn(L, d, y, r0, r1, S.view === 'live' && !S.prof ? 0.7 : 1, wEnd, v.W);
      if (v.candles !== false && S.view !== 'live') cutCandles(L, v, bars, i0, i1, xOf, sp, dpr);
      g.drawImage(layer, 0, 0, v.W, v.H);
      const pw = S.prof && d.now ? profile(g, v, d, c, y, r0, r1, wEnd) : 0;
      if (S.lines && d.now) levels(g, v, d, c, pw, wEnd);
      if (S.hover && v.cross) hoverBox(g, v, d, c, bars, xOf, sp, i0, wEnd);
    }
    /** Stretch the bitmap; in bands when the price axis is not linear. */
    function paste(L, y, x, w) {
      const rows = img.q1 - img.q0 + 1, yt = y(img.q1 + 1), yb = y(img.q0), ym = y(img.q0 + rows / 2); if (yt == null || yb == null || ym == null) return;
      const parts = Math.abs(ym - (yt + yb) / 2) > 0.75 ? Math.min(rows, 24) : 1;
      for (let i = 0; i < parts; i++) {
        const a = Math.round(rows * i / parts), b = Math.round(rows * (i + 1) / parts), ya = y(img.q1 + 1 - a), ye = y(img.q1 + 1 - b); if (ya == null || ye == null || b <= a) continue;
        L.drawImage(img.cv, 0, a, img.cv.width, b - a, x, ya, w, ye - ya);
      }
    }
    function bookRows(d, r0, r1, raw) {
      const n = r1 - r0 + 1, all2 = new Float32Array(n), ask = new Float32Array(n);
      eachCell(raw ? Object.assign({}, d, { w: null }) : d, d.now, img.f, r0, r1, !raw && S.view === 'walls', (r, v, s) => { all2[r - r0] += v; ask[r - r0] += s; }); return { all: all2, ask };
    }
    function liveColumn(L, d, y, r0, r1, k, x0, x1) {
      const b = bookRows(d, r0, r1), sc = img.sc;
      for (let i = 0; i < b.all.length; i++) {
        const t = norm(b.all[i], sc.lo, sc.hi, S.curve); if (t < 0) continue; const ya = y(r0 + i + 1), ye = y(r0 + i); if (ya == null || ye == null) continue;
        L.fillStyle = css((b.ask[i] * 2 < b.all[i] ? img.lb : img.la)[Math.round(t * 255)], k); L.fillRect(x0, ya, x1 - x0, ye - ya);
      }
    }
    function profile(g, v, d, c, y, r0, r1, wEnd) {
      const b = bookRows(d, r0, r1, true), big = S.view === 'live', maxW = big ? Math.min(220, v.W * 0.3) : Math.min(110, v.W * 0.15); let mx = 0; for (const x of b.all) if (x > mx) mx = x; if (!mx) return 0;
      g.fillStyle = env.rgba(c.bg, big ? 0.35 : 0.55); const x0 = Math.max(v.W - maxW - 4, wEnd), al = x0 > v.W - maxW ? 0.45 : 0.75; g.fillRect(x0, 0, v.W - x0, v.H);   // never over a candle
      for (let i = 0; i < b.all.length; i++) {
        if (!b.all[i]) continue; const ya = y(r0 + i + 1), ye = y(r0 + i); if (ya == null || ye == null) continue; const h = Math.max(1, ye - ya - (ye - ya > 3 ? 1 : 0)), q = maxW / mx, wa = b.ask[i] * q, wb = (b.all[i] - b.ask[i]) * q;
        if (wa > 0) { g.fillStyle = env.rgba(c.down, al); g.fillRect(v.W - wa, ya, wa, h); }
        if (wb > 0) { g.fillStyle = env.rgba(c.up, al); g.fillRect(v.W - wa - wb, ya, wb, h); }
      }
      return maxW + 4;
    }
    function levels(g, v, d, c, pw, wEnd) {
      const put = [['ask', c.down], ['bid', c.up]].map(([s, col]) => { const o = d.tops[s]; if (!o) return null; const yy = v.Y((o.k + 0.5) * d.step); return yy == null ? null : { s, col, o, y: yy, ly: clamp(yy, 10, v.H - 10) }; }).filter(Boolean);
      if (put.length === 2 && put[1].ly - put[0].ly < 19) { const m = clamp((put[0].ly + put[1].ly) / 2, 20, v.H - 20); put[0].ly = m - 9.5; put[1].ly = m + 9.5; }
      g.save(); g.font = `600 11px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
      put.forEach((p) => {
        const off = p.y < 0 ? '↑ ' : p.y > v.H ? '↓ ' : '', text = `${off}${T[p.s]} ${env.fmtPx((p.o.k + 0.5) * d.step)} · ${env.usd(p.o.v * 1000)}`, w = g.measureText(text).width + 12, x = v.W - pw - w - 6 >= wEnd ? v.W - pw - w - 6 : Math.min(96, Math.max(4, v.W - w - 4));   // free space on the right, else left of the newest candles (after the page's level badges)
        if (!off) { g.setLineDash([6, 4]); g.lineWidth = 1.25; g.strokeStyle = p.col; line(g, 0, p.y, v.W); g.setLineDash([]); }
        box(g, x, p.ly - 9, w, 18, 4); g.fillStyle = env.rgba(c.panel, 0.95); g.fill(); g.lineWidth = 1; g.strokeStyle = p.col; g.stroke(); g.fillStyle = c.ink; g.fillText(text, x + 6, p.ly + 0.5);
      });
      g.restore();
    }
    function hoverBox(g, v, d, c, bars, xOf, sp, i0, wEnd) {
      const p = v.cross.price != null ? v.cross.price : v.P(v.cross.y); if (p == null) return;
      const i = Math.round((v.cross.x - xOf(i0)) / sp) + i0, right = v.cross.x >= wEnd, b = right || S.view === 'live' ? (S.livecol || S.prof ? d.now : null) : bars[i] && d.bars.get(bars[i].time); if (!b) return;
      const f = img.f, r = Math.floor(p / d.step / f); let sum = 0, ask = 0;
      for (let k = r * f; k < (r + 1) * f; k++) { const q = k - b.k0; if (q < 0 || q >= b.v.length) continue; sum += b.v[q]; ask += askPart(b, q, d.step); } if (!sum) return;
      const isAsk = ask * 2 >= sum, ya = v.Y((r + 1) * f * d.step), ye = v.Y(r * f * d.step), t = new Date((b === d.now ? b.t : bars[i].time) * 1000);
      const rows = [`${env.usd(sum * 1000)} · ${isAsk ? T.ask : T.bid}`, `${env.fmtPx(r * f * d.step)} – ${env.fmtPx((r + 1) * f * d.step)}`, `${P2(t.getDate())}/${P2(t.getMonth() + 1)} ${P2(t.getHours())}:${P2(t.getMinutes())}${b === d.now ? ' · ' + T.now : ''}`];
      g.save(); g.lineWidth = 1; g.strokeStyle = c.ink; if (ya != null && ye != null) { if (b === d.now) g.strokeRect(wEnd, ya, v.W - wEnd, ye - ya); else g.strokeRect(xOf(i) - sp / 2, ya, sp, ye - ya); }
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `600 12px ${FONT}`; let w = g.measureText(rows[0]).width; g.font = `11px ${FONT}`; w = Math.max(w, g.measureText(rows[1]).width, g.measureText(rows[2]).width) + 16;
      const h = 56, x = v.cross.x + 14 + w > v.W ? v.cross.x - 14 - w : v.cross.x + 14, y = clamp(v.cross.y - h - 10 < 2 ? v.cross.y + 12 : v.cross.y - h - 10, 2, Math.max(2, v.H - h - 2));
      box(g, x, y, w, h, 5); g.fillStyle = env.rgba(c.panel, 0.96); g.fill(); g.strokeStyle = c.grid; g.stroke();
      g.font = `600 12px ${FONT}`; g.fillStyle = isAsk ? c.down : c.up; g.fillText(rows[0], x + 8, y + 13); g.font = `11px ${FONT}`; g.fillStyle = c.ink; g.fillText(rows[1], x + 8, y + 29); g.fillStyle = c.text; g.fillText(rows[2], x + 8, y + 44);
      g.restore();
    }
    const line = (g, x, y, x2) => { const p = Math.round(y) + 0.5; g.beginPath(); g.moveTo(x, p); g.lineTo(x2, p); g.stroke(); };
    function box(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

    // ---------- settings ----------
    const get = (k) => S[bare(k)];
    function set(k, v) {
      k = bare(k); if (!(k in DEF)) return; S[k] = valid(k, v); env.store.set('heat_' + k, S[k]);
      if (['src', 'view', 'far'].includes(k)) changed(); else ver++; env.redraw();
    }
    const values = () => { const o = {}; Object.keys(DEF).forEach((k) => { o['heat_' + k] = S[k]; }); return o; };
    function panel(btn) {
      const seg = (k, label, names) => ({ type: 'seg', k: 'heat_' + k, label, opts: OPT[k].map((o) => [o, names ? names[o] : T[o]]) }), tg = (k, label, tip) => ({ type: 'toggle', k: 'heat_' + k, label, tip });
      return kit.panel(btn, {
        title: T.title, closeLabel: T.close, resetLabel: T.reset, values: values(), onChange: set, onReset: () => { Object.keys(DEF).forEach((k) => { S[k] = DEF[k]; env.store.set('heat_' + k, DEF[k]); }); changed(); env.redraw(); return values(); },
        rows: [seg('view', T.view), env.crypto ? seg('src', T.src) : null,
          { type: 'title', label: T.gScale }, { type: 'range', k: 'heat_low', label: T.low, min: 0, max: 90, step: 1, fmt: T.lowF }, { type: 'range', k: 'heat_high', label: T.high, min: 91, max: 100, step: 0.5, fmt: T.highF },
          seg('scale', T.scale), seg('curve', T.curve), seg('color', T.color), seg('pal', T.pal, T.pals),
          { type: 'title', label: T.gShow }, tg('prof', T.prof, T.profTip), tg('lines', T.lines, T.linesTip), tg('livecol', T.liveCol, T.liveTip), tg('hover', T.hover), tg('far', T.far, T.farTip), tg('smooth', T.smooth),
          { type: 'note', text: T.note(venues()) }].filter(Boolean),
      });
    }
    return { load, draw, panel, get, set, setTf: () => { changed(); env.redraw(); }, status, destroy: () => { dead = true; files.clear(); prep = img = layer = all = null; live = null; } };
  }
  return { core, create, DEFAULTS: DEF };
});
