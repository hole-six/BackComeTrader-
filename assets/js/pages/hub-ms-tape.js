/*
 * Market Structure: the full Big Tape window (window.BCMs.tape) — large taker trades across markets.
 * History = the collector's files /data/hub/tape/<sym>/recent.json (server/integrations/hub-collector.mjs), re-read every
 * 31 s while the window is open and visible; the page's live trades (its own symbol, spot venues included) are merged in.
 * Loaded by assets/js/pages/hub-structure.js after hub-ms-kit.js. Pure logic in `core`: server/test/hub-ms-tape.test.mjs.
 */
(function (root, factory) {
  const mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root && root.document) { root.BCMs = root.BCMs || {}; root.BCMs.tape = mod; }
})(typeof window !== 'undefined' ? window : null, function (win) {
  'use strict';
  const SYMS = ['BTC', 'ETH', 'SOL', 'GLD', 'SLV', 'SPY', 'QQQ', 'USO'];
  // = TAPE.big of the collector: trades from this size are kept for days, smaller ones for at most 2 hours
  const FLOOR = { BTC: 250000, ETH: 100000, SOL: 50000, GLD: 50000, SLV: 50000, SPY: 50000, QQQ: 50000, USO: 50000 };
  const LIVE_MIN = 10000, LIVE_CAP = 6000, CHUNK = 300, MAX_AGE = 15 * 60000, TTL = 30000;
  const VENUES = {
    binance_perp: ['Binance', 'BN'], binance_spot: ['Binance spot', 'BN·S'], coinbase_spot: ['Coinbase spot', 'CB·S'],
    bybit: ['Bybit', 'BY'], okx: ['OKX', 'OKX'], hl: ['Hyperliquid', 'HL'],
  };
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const rnd = (x, dp) => { const f = 10 ** dp; return Math.round(x * f) / f; };

  // ---------- size ladder: 1-2-5 from $10k to $50M, plus the market's own history floor ----------
  const floorOf = (m) => (m === 'all' ? Math.max(...SYMS.map((s) => FLOOR[s])) : FLOOR[m] || 50000);
  function ladder(m) {
    const out = []; for (let e = 4; e <= 7; e++) for (const s of [1, 2, 5]) out.push(s * 10 ** e);
    const f = floorOf(m); if (!out.includes(f)) out.push(f);
    return out.sort((a, b) => a - b);
  }
  function ladderIndex(steps, v) { let best = 0, bd = Infinity; steps.forEach((s, i) => { const d = Math.abs(Math.log(s / Math.max(1, v))); if (d < bd) { bd = d; best = i; } }); return best; }
  /** Markets whose history does not reach back at this minimum: [[sym, floor]…] */
  const shortKept = (m, min) => (m === 'all' ? SYMS : [m]).filter((s) => min < floorOf(s)).map((s) => [s, floorOf(s)]);

  // ---------- rows ----------
  const venueId = (v) => { v = String(v || '').toLowerCase(); return v === 'binance' ? 'binance_perp' : v === 'coinbase' ? 'coinbase_spot' : v; };
  const isSpot = (r) => /_spot$/.test(r.venue);
  /** One clean row or null. px/sz are rounded like the collector does, so the same trade gets the same key from both sources. */
  function norm(t, sym) {
    if (!t || !(t.ts > 0 && t.px > 0 && t.sz > 0) || (t.side !== 'buy' && t.side !== 'sell')) return null;
    const px = rnd(t.px, t.px >= 1000 ? 2 : 4), sz = rnd(t.sz, 6), venue = venueId(t.venue), usd = Math.round(isNum(t.usd) ? t.usd : t.px * t.sz);
    return { sym, ts: t.ts, venue, side: t.side, px, sz, usd, k: `${sym}|${t.ts}|${venue}|${t.side}|${px}|${sz}` };
  }
  const byTs = (a, b) => a.ts - b.ts;
  function sorted(rows) { for (let i = 1; i < rows.length; i++) if (rows[i].ts < rows[i - 1].ts) return rows.sort(byTs); return rows; }
  /** History file rows → {rows ascending, keys} */
  function index(raw, sym) { const rows = []; for (const t of raw || []) { const r = norm(t, sym); if (r) rows.push(r); } return { rows: sorted(rows), keys: new Set(rows.map((r) => r.k)) }; }
  /** History + live rows, ascending. A trade the file already has is not added again (equal fills inside the file all stay). */
  function merge(ix, live) {
    const add = sorted(live.filter((r) => !ix.keys.has(r.k))); if (!add.length) return ix.rows;
    const a = ix.rows, out = []; let i = 0;
    for (const r of add) { while (i < a.length && a[i].ts <= r.ts) out.push(a[i++]); out.push(r); }
    while (i < a.length) out.push(a[i++]);
    return out;
  }
  /** Add a live row. Hyperliquid replays its latest trades on every reconnect: an older row that is already there is dropped. */
  function pushLive(live, r) {
    if (r.venue === 'hl') for (let i = live.length - 1; i >= 0; i--) if (live[i].venue === 'hl') { if (r.ts < live[i].ts && live.some((x) => x.k === r.k)) return false; break; }
    live.push(r); return true;
  }
  /** Bound the live buffer: over the cap the oldest small rows go first. */
  function trimLive(live, floor, cap = LIVE_CAP) {
    if (live.length <= cap) return live;
    const target = Math.floor(cap * 0.7); let big = Math.min(target, live.reduce((n, r) => n + (r.usd >= floor), 0)), small = target - big; const out = [];
    for (let i = live.length - 1; i >= 0; i--) if (live[i].usd >= floor ? big-- > 0 : small-- > 0) out.push(live[i]);
    return out.reverse();
  }

  // ---------- filter, summary, days ----------
  /** f: {min, side:'all'|'buy'|'sell', type:'all'|'perp'|'spot', from, to} (ms, from ≤ ts < to) */
  function filter(rows, f) {
    const from = f.from || 0, to = f.to || Infinity, min = f.min || 0;
    return rows.filter((r) => r.usd >= min && r.ts >= from && r.ts < to && (!f.side || f.side === 'all' || r.side === f.side) && (!f.type || f.type === 'all' || isSpot(r) === (f.type === 'spot')));
  }
  function summary(rows) {
    let buy = 0, sell = 0, top = null;
    for (const r of rows) { if (r.side === 'buy') buy += r.usd; else sell += r.usd; if (!top || r.usd > top.usd) top = r; }
    return { n: rows.length, buy, sell, net: buy - sell, share: buy + sell > 0 ? buy / (buy + sell) : null, top };
  }
  const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  /** Local day → [from, to) in ms; 'all' → everything. Calendar arithmetic, so days with a clock change are right too. */
  function dayRange(day, now) {
    if (day === 'all') return [0, Infinity];
    const [y, m, d] = (day === 'today' ? dayKey(now) : day).split('-').map(Number);
    return [new Date(y, m - 1, d).getTime(), day === 'today' ? Infinity : new Date(y, m - 1, d + 1).getTime()];
  }
  /** Earlier local days that have rows, newest first (rows ascending; jumps from day to day by binary search). */
  function dayList(rows, now) {
    const out = []; let hi = rows.length, end = dayRange('today', now)[0];
    for (;;) {
      let lo = 0, h = hi; while (lo < h) { const m = (lo + h) >> 1; if (rows[m].ts < end) lo = m + 1; else h = m; }
      if (!lo) return out;
      const k = dayKey(rows[lo - 1].ts); out.push(k); hi = lo; end = dayRange(k)[0];
    }
  }

  // ---------- formats ----------
  const num = (v, dp, min) => v.toLocaleString('en-US', { minimumFractionDigits: min == null ? dp : min, maximumFractionDigits: dp });
  const amount = (v) => (v >= 1e6 ? '$' + +(v / 1e6).toFixed(2) + 'M' : '$' + +(v / 1e3).toFixed(1) + 'k');
  const price = (v) => num(v, v >= 1e4 ? 1 : v >= 100 ? 2 : 3);
  const size = (v) => (v >= 1000 ? num(v, 0) : v >= 100 ? num(v, 1) : v >= 1 ? num(v, 2) : num(v, 4, 2));
  /** [date 'dd/mm' or '' when today, 'HH:MM', ':SS'] in local time */
  function when(ts, todayStart) { const d = new Date(ts); return [ts >= todayStart ? '' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`, ':' + pad(d.getSeconds())]; }
  /** Row tint 0–4 by how many times the minimum the trade is. */
  const tint = (usd, min) => { const x = usd / (min || 1); return x >= 20 ? 4 : x >= 10 ? 3 : x >= 5 ? 2 : x >= 2 ? 1 : 0; };
  /** How many rows are new on top of what is shown; -1 = not a plain prepend (redraw everything). */
  function prepended(shown, view, max = 400) {
    if (!shown.length) return -1;
    for (let n = 0; n <= max && n < view.length; n++) {
      if (view[n].k !== shown[0]) continue;
      let i = 0; while (i < shown.length && n + i < view.length && view[n + i].k === shown[i]) i++;
      if (i === shown.length) return n;
    }
    return -1;
  }
  /** 'live' = fed within 2 minutes; 'quiet' = older data; 'off' = nothing or no connection. at = newest feed time. */
  function status({ u, liveAt, now, online, lost }) { const at = Math.max(u || 0, liveAt || 0); return { at, state: !at || online === false ? 'off' : now - at <= 120000 ? 'live' : lost ? 'off' : 'quiet' }; }

  const core = { SYMS, FLOOR, CHUNK, LIVE_CAP, VENUES, floorOf, ladder, ladderIndex, shortKept, venueId, isSpot, norm, index, merge, pushLive, trimLive, filter, summary, dayKey, dayRange, dayList, amount, price, size, when, tint, prepended, status };

  // ================================================================== UI
  const L = {
    vi: {
      title: 'Big Tape', sub: 'Lệnh khớp lớn trên nhiều thị trường', close: 'Đóng', all: 'Tất cả', market: 'Thị trường', type: 'Loại', perp: 'Perp', spot: 'Spot', side: 'Chiều', buy: 'Mua', sell: 'Bán', min: 'Từ', minA: 'Giá trị lệnh tối thiểu',
      day: 'Ngày', today: 'Hôm nay', allDays: 'Mọi ngày', n: 'Số lệnh', net: 'Chênh lệch', top: 'Lớn nhất', time: 'Giờ', venue: 'Sàn', size: 'Khối lượng', value: 'Giá trị', price: 'Giá', more: 'Xem thêm {n} lệnh', up: '↑ Về đầu', list: 'Danh sách lệnh lớn',
      live: 'Trực tiếp', upd: 'Cập nhật', off: 'Mất kết nối', offAt: 'Mất kết nối, dữ liệu đến', loading: 'Đang tải…', share: 'Mua {b}%, bán {s}%',
      none: 'Chưa tải được dữ liệu lệnh lớn. Trang sẽ tự thử lại.', empty: 'Không có lệnh nào từ {m} trở lên với bộ lọc này. Hãy giảm mức tối thiểu hoặc chọn ngày khác.',
      kept: 'Lệnh nhỏ ({l}) chỉ được lưu tối đa 2 giờ gần nhất.', under: '{s} dưới {v}', since: 'Dữ liệu từ {d}. Sàn: {v}.', sinceAll: 'Lưu 3 ngày với BTC, ETH, SOL; tối đa 14 ngày với thị trường khác. Sàn: {v}.',
      etf: 'Giá vàng, bạc, dầu và chỉ số là giá hợp đồng perp tương ứng, không phải lệnh mua bán ETF.', spotN: 'Lệnh spot chỉ có từ lúc bạn mở trang.', miss: 'Chưa có dữ liệu: {l}.',
      names: { GLD: 'Vàng', SLV: 'Bạc', USO: 'Dầu' },
    },
    en: {
      title: 'Big Tape', sub: 'Large trades across markets', close: 'Close', all: 'All', market: 'Market', type: 'Type', perp: 'Perp', spot: 'Spot', side: 'Side', buy: 'Buy', sell: 'Sell', min: 'From', minA: 'Minimum trade value',
      day: 'Day', today: 'Today', allDays: 'All days', n: 'Trades', net: 'Net', top: 'Largest', time: 'Time', venue: 'Venue', size: 'Size', value: 'Value', price: 'Price', more: 'Show {n} more', up: '↑ Top', list: 'List of large trades',
      live: 'Live', upd: 'Updated', off: 'Offline', offAt: 'Offline, data up to', loading: 'Loading…', share: 'Buy {b}%, sell {s}%',
      none: 'Large trades could not be loaded. The page keeps trying.', empty: 'No trades of {m} or more match these filters. Lower the minimum or pick another day.',
      kept: 'Small trades ({l}) are kept for the last 2 hours at most.', under: '{s} under {v}', since: 'Data since {d}. Venues: {v}.', sinceAll: 'Kept 3 days for BTC, ETH, SOL and up to 14 days for the other markets. Venues: {v}.',
      etf: 'Gold, silver, oil and index prices are those of the matching perp contracts, not ETF trades.', spotN: 'Spot trades are only listed from the moment you opened this page.', miss: 'No data yet: {l}.',
      names: { GLD: 'Gold', SLV: 'Silver', USO: 'Oil' },
    },
  };
  const NAMES = { SPY: 'S&P 500', QQQ: 'Nasdaq 100' };

  const CSS = `
.mst-m .msk-card{width:min(1080px,100%);max-width:none;height:min(860px,92vh);max-height:none;display:flex;flex-direction:column;overflow:hidden}
.mst-m .msk-card>header{flex:none}
.mst-m .msk-mbody{flex:1;min-height:0;max-height:none;display:flex;flex-direction:column;padding:0;overflow:hidden auto;font-size:12px;font-variant-numeric:tabular-nums;color:var(--color-ink-2,var(--color-ink))}
.mst-m :focus-visible{outline:2px solid var(--color-focus,var(--color-accent));outline-offset:1px}
.mst-m .mst-list:focus-visible{outline-offset:-2px}
.mst-m .is-up{color:var(--color-up)}.mst-m .is-down{color:var(--color-down)}
.mst-c{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 16px}
.mst-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--color-hairline);border-radius:6px;background:var(--color-page)}
.mst-m .mst-seg button{height:24px;padding:0 10px;border:0;border-radius:4px;background:none;font-family:inherit;font-size:11.5px;font-weight:600;color:var(--color-ink-dim);cursor:pointer;white-space:nowrap}
.mst-m .mst-seg button:hover{color:var(--color-ink)}
.mst-m .mst-seg button[aria-pressed=true]{background:color-mix(in srgb,var(--color-accent) 16%,transparent);color:var(--color-accent)}
.mst-c select{height:30px;padding:0 8px;border:1px solid var(--color-hairline);border-radius:6px;background:var(--color-page);color:var(--color-ink);font-family:inherit;font-size:12px;font-weight:600}
.mst-m .mst-ms{display:none}
.mst-min{display:flex;align-items:center;gap:8px;flex:1 1 220px;max-width:340px;color:var(--color-ink-dim)}
.mst-min b{min-width:62px;color:var(--color-accent);font-size:12.5px;white-space:nowrap}
.mst-min input{flex:1;min-width:0;height:24px;margin:0;accent-color:var(--color-accent);cursor:pointer}
.mst-live{display:inline-flex;align-items:center;gap:6px;margin-inline-start:auto;font-size:11px;color:var(--color-ink-dim);white-space:nowrap}
.mst-live i{width:7px;height:7px;border-radius:50%;background:var(--color-ink-dim)}
.mst-live[data-s=live] i{background:var(--color-up);animation:mst-p 2s ease-in-out infinite}
.mst-live[data-s=off] i{background:var(--color-down)}
@keyframes mst-p{50%{opacity:.35}}
.mst-s{flex:none;display:flex;flex-wrap:wrap;gap:6px 26px;margin:0;padding:9px 16px 8px;border-top:1px solid var(--color-hairline)}
.mst-s div{min-width:0}.mst-s dt{font-size:10.5px;color:var(--color-ink-dim)}
.mst-s dd{margin:1px 0 0;font-size:14px;font-weight:650;color:var(--color-ink);white-space:nowrap}
.mst-s dd.is-up{color:var(--color-up)}.mst-s dd.is-down{color:var(--color-down)}
.mst-s dd small{font-size:11px;font-weight:500;color:var(--color-ink-dim)}
.mst-bar{flex:none;display:flex;gap:2px;height:5px;margin:0 16px 10px;border-radius:3px;overflow:hidden;background:var(--color-hairline)}
.mst-bar i{display:block;height:100%}.mst-bar i:first-child{background:var(--color-up)}.mst-bar i:last-child{background:var(--color-down)}
.mst-list{flex:1 0 200px;min-height:0;height:0;overflow:hidden auto;overflow-anchor:none;border-block:1px solid var(--color-hairline);scrollbar-width:thin}
.mst-list table{width:100%;border-collapse:separate;border-spacing:0}
.mst-list th{position:sticky;top:0;z-index:1;height:28px;padding:0 10px;background:var(--color-surface-1);border-bottom:1px solid var(--color-hairline);font-size:10.5px;font-weight:600;color:var(--color-ink-dim);text-align:start;white-space:nowrap}
.mst-list td{height:26px;padding:0 10px;border-bottom:1px solid color-mix(in srgb,var(--color-hairline) 55%,transparent);white-space:nowrap;background:color-mix(in srgb,var(--mst-k) var(--mst-t),transparent)}
.mst-list :is(th,td):first-child{padding-inline-start:16px}.mst-list :is(th,td):last-child{padding-inline-end:16px}
.mst-list tr{--mst-k:var(--color-up);--mst-t:0%}.mst-list tr.s{--mst-k:var(--color-down)}
.mst-list tr.t1{--mst-t:5%}.mst-list tr.t2{--mst-t:10%}.mst-list tr.t3{--mst-t:17%}.mst-list tr.t4{--mst-t:26%}
.mst-list tbody tr:hover td{box-shadow:inset 0 0 0 99px color-mix(in srgb,var(--color-ink) 5%,transparent)}
.mst-list tr.new td:first-child{animation:mst-n 2.4s ease-out}
@keyframes mst-n{from{box-shadow:inset 3px 0 var(--color-accent)}to{box-shadow:inset 3px 0 transparent}}
.mst-list .n{text-align:end}.mst-list .d{color:var(--color-ink-dim)}
.mst-list .sd{color:var(--mst-k);font-weight:650}.mst-list .sd span{display:inline-block;width:14px;font-size:9px}
.mst-list td.v{color:var(--mst-k);font-weight:650}.mst-list tr:is(.t3,.t4) td.v{font-weight:800}
.mst-list .vb{display:inline-block;padding:1px 6px;border:1px solid var(--color-hairline);border-radius:4px;background:var(--color-page);font-size:10.5px;color:var(--color-ink-2,var(--color-ink))}
.mst-list .vb.sp{border-style:dashed;border-color:var(--color-ink-dim)}.mst-list .vs{display:none}
.mst-list .mst-more{display:block;margin:10px auto;height:30px;padding:0 16px;border:1px solid var(--color-hairline);border-radius:6px;background:var(--color-page);font-family:inherit;font-size:12px;font-weight:600;color:var(--color-accent);cursor:pointer}
.mst-list .mst-more[hidden]{display:none}
.mst-e{margin:0;padding:44px 24px;text-align:center;font-size:12.5px;line-height:1.5;color:var(--color-ink-dim)}
.mst-f{flex:none;display:flex;align-items:flex-start;gap:12px;padding:8px 16px 10px;font-size:11px;line-height:1.45;color:var(--color-ink-dim)}
.mst-f p{flex:1;margin:0}.mst-f b{font-weight:600;color:var(--color-warn,var(--color-ink))}
.mst-m .mst-f button{flex:none;padding:2px 0;border:0;background:none;font-family:inherit;font-size:11px;font-weight:600;color:var(--color-accent);cursor:pointer;white-space:nowrap}
@media (max-width:760px){
.mst-m .msk-card{height:94vh;height:94dvh}
.mst-c{gap:8px;padding:8px 12px}.mst-c .mst-mk{display:none}.mst-m .mst-ms{display:block}
.mst-c select{flex:1 1 40%;min-width:0;height:34px;font-size:13px}.mst-m .mst-seg button{height:28px}
.mst-min{flex:1 1 100%;max-width:none}.mst-min input{height:30px}.mst-m header [data-sub]{display:none}
.mst-s{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:6px 10px;padding:8px 12px}.mst-s dd{font-size:13px}.mst-s .tp{grid-column:1/-1;display:flex;align-items:baseline;gap:8px}
.mst-bar{margin:0 12px 8px}.mst-f{padding:7px 12px 9px;font-size:10.5px}
.mst-list .sz,.mst-list .vl{display:none}.mst-list .vs{display:inline}.mst-list .old .ss{display:none}
.mst-list :is(th,td){padding:0 5px}.mst-list td{height:30px}
.mst-list :is(th,td):first-child{padding-inline-start:12px}.mst-list :is(th,td):last-child{padding-inline-end:12px}
}
@media (prefers-reduced-motion:reduce){.mst-live i,.mst-list tr.new td:first-child{animation:none!important}}`;

  function create(env) {
    const kit = win.BCMs.kit, esc = kit.esc, T = L[env.lang] || L.en, doc = win.document;
    const nameOf = (s) => T.names[s] || NAMES[s] || s;
    const files = {}, merged = {}, minBy = Object.assign({}, env.store.get('tape2_min', {}));
    let live = [], liveAt = 0, liveDirty = false, W = null;
    if (!doc.getElementById('ms-tape-css')) { const st = doc.createElement('style'); st.id = 'ms-tape-css'; st.textContent = CSS; doc.head.appendChild(st); }

    // ---------- data ----------
    const markets = () => (W.market === 'all' ? SYMS : [W.market]);
    async function loadSym(s) {
      const path = `tape/${s.toLowerCase()}/recent.json`;
      let j = await env.srv(path, MAX_AGE, TTL);
      // the collector rewrites a file only when a trade came in: in a quiet market an old file is still the right list
      if (!j) j = await env.srv(path, 0, TTL);
      const f = files[s] || (files[s] = { ix: { rows: [], keys: new Set() }, u: 0 }), ok = !!j && Array.isArray(j.rows);
      f.done = true; f.lost = !ok;
      if (ok && f.raw !== j) { f.raw = j; f.u = +j.u || 0; f.ix = index(j.rows, s); delete merged[s]; }
    }
    async function refresh() {
      const w = W; if (!w) return; w.polled = Date.now();
      await Promise.all(markets().map((s) => loadSym(s).then(() => { if (W === w && env.alive()) schedule(); }, () => {})));
    }
    function rowsOf(s) {
      if (!merged[s]) { const ix = files[s] ? files[s].ix : { rows: [], keys: new Set() }; merged[s] = s === env.sym ? merge(ix, live) : ix.rows; }
      return merged[s];
    }

    // ---------- window ----------
    const seg = (k, label, opts, cls) => `<span class="mst-seg${cls ? ' ' + cls : ''}" data-g="${k}" role="group" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" data-k="${k}" data-v="${v}">${esc(l)}</button>`).join('')}</span>`;
    function html() {
      const ms = [['all', T.all]].concat(SYMS.map((s) => [s, nameOf(s)]));
      return `<div class="mst-c">${seg('market', T.market, ms, 'mst-mk')}<select class="mst-ms" data-sel="market" aria-label="${esc(T.market)}">${ms.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>
        <select data-sel="day" aria-label="${esc(T.day)}"></select>
        ${seg('side', T.side, [['all', T.all], ['buy', T.buy], ['sell', T.sell]])}${seg('type', T.type, [['all', T.all], ['perp', T.perp], ['spot', T.spot]])}
        <label class="mst-min"><span>${esc(T.min)}</span><b data-r="min"></b><input type="range" min="0" step="1" aria-label="${esc(T.minA)}"></label></div>
        <dl class="mst-s" data-r="sum"></dl><div class="mst-bar" data-r="bar" role="img"></div>
        <div class="mst-list" data-r="list" tabindex="0" role="region" aria-label="${esc(T.list)}"><table><thead><tr><th scope="col">${esc(T.time)}</th><th scope="col">${esc(T.market)}</th><th scope="col">${esc(T.venue)}</th><th scope="col">${esc(T.side)}</th><th scope="col" class="n sz">${esc(T.size)}</th><th scope="col" class="n">${esc(T.value)}</th><th scope="col" class="n">${esc(T.price)}</th></tr></thead><tbody></tbody></table><p class="mst-e" data-r="empty" hidden></p><button type="button" class="mst-more" data-more hidden></button></div>
        <div class="mst-f"><p data-r="note"></p><button type="button" data-top>${esc(T.up)}</button></div>`;
    }
    function open(o) {
      if (W) return;
      const m = kit.modal({ title: T.title, sub: T.sub, html: html(), cls: 'mst-m', closeLabel: T.close, onClose: () => { win.clearInterval(w.tick); win.clearTimeout(w.t); if (W === w) W = null; } });
      const w = { m, r: {}, market: SYMS.includes(env.sym) ? env.sym : 'all', side: 'all', type: 'all', day: 'all', limit: CHUNK, shown: [], sig: '', polled: 0, t: 0 };
      W = w; m.body.querySelectorAll('[data-r]').forEach((n) => { w.r[n.dataset.r] = n; });
      const lv = w.r.live = doc.createElement('span'); lv.className = 'mst-live'; lv.innerHTML = '<i aria-hidden="true"></i><span></span>'; m.el.querySelector('header [data-x]').before(lv);
      w.tb = m.body.querySelector('tbody'); w.rg = m.body.querySelector('input[type=range]');
      setMarket(w.market, o && o.minUsd);
      m.body.addEventListener('click', onClick); m.body.addEventListener('change', onChange);
      w.rg.addEventListener('input', () => { w.min = w.steps[+w.rg.value]; minBy[w.market] = w.min; minLabel(); reset(); schedule(); });
      // one timer: live rows once a second, the files every 31 s (all markets: every 62 s, eight files); nothing while hidden
      w.tick = win.setInterval(() => {
        if (!env.alive()) return m.close(); if (doc.hidden) return;
        if (Date.now() - w.polled >= (w.market === 'all' ? 62000 : 31000)) refresh();
        if (liveDirty && markets().includes(env.sym)) paint(); else paintLive();
      }, 1000);
    }
    function setMarket(mk, minUsd) {
      const w = W; w.market = mk; w.steps = ladder(mk);
      const i = ladderIndex(w.steps, minUsd || minBy[mk] || floorOf(mk)); w.min = w.steps[i]; w.rg.max = w.steps.length - 1; w.rg.value = i;
      minLabel(); reset(); w.m.body.querySelector('select[data-sel=market]').value = mk; paint(); refresh();
    }
    function minLabel() { W.r.min.textContent = '≥ ' + amount(W.min); W.rg.setAttribute('aria-valuetext', amount(W.min)); }
    function reset() { W.limit = CHUNK; W.shown = []; W.r.list.scrollTop = 0; }
    function schedule() { const w = W; if (w && !w.t) w.t = win.setTimeout(() => { w.t = 0; if (W === w) paint(); }, 40); }
    function onClick(e) {
      const b = e.target.closest('button'); if (!b || !W) return;
      if (b.dataset.k === 'market') { if (b.dataset.v !== W.market) setMarket(b.dataset.v); return; }
      if (b.dataset.k) { W[b.dataset.k] = b.dataset.v; reset(); return paint(); }
      if ('more' in b.dataset) { W.limit += CHUNK; return paint(); }
      if ('top' in b.dataset) { W.r.list.scrollTop = 0; W.r.list.focus({ preventScroll: true }); }
    }
    function onChange(e) {
      if (!W) return; const k = e.target.dataset.sel;
      if (k === 'market') return setMarket(e.target.value);
      if (k === 'day') { W.day = e.target.value; reset(); return paint(); }
      if (e.target === W.rg) env.store.set('tape2_min', minBy);
    }

    // ---------- painting ----------
    const usd = (v) => env.usd(v);
    const sideTxt = (s) => `<span aria-hidden="true">${s === 'buy' ? '▲' : '▼'}</span>${esc(s === 'buy' ? T.buy : T.sell)}`;
    function rowHtml(r, t0, fresh) {
      const [d, hm, ss] = when(r.ts, t0), v = VENUES[r.venue] || [r.venue, r.venue];
      return `<tr class="${r.side === 'buy' ? 'b' : 's'} t${tint(r.usd, W.min)}${fresh ? ' new' : ''}"><td class="${d ? 'old' : ''}">${d ? `<span class="d">${d}</span> ` : ''}${hm}<span class="ss">${ss}</span></td><td>${esc(nameOf(r.sym))}</td><td><span class="vb${isSpot(r) ? ' sp' : ''}" title="${esc(v[0])}"><span class="vl">${esc(v[0])}</span><span class="vs">${esc(v[1])}</span></span></td><td class="sd">${sideTxt(r.side)}</td><td class="n sz">${size(r.sz)}</td><td class="n v">${esc(usd(r.usd))}</td><td class="n">${price(r.px)}</td></tr>`;
    }
    function paintLive() {
      const w = W, ms = markets(), fs = ms.map((s) => files[s]).filter(Boolean), el = w.r.live;
      const st = status({ u: Math.max(0, ...fs.map((f) => f.u)), liveAt: ms.includes(env.sym) ? liveAt : 0, now: Date.now(), online: win.navigator.onLine, lost: fs.length > 0 && fs.every((f) => f.lost) });
      const wait = !st.at && win.navigator.onLine !== false && !(fs.length === ms.length && fs.every((f) => f.done));
      const at = st.at ? when(st.at, dayRange('today', Date.now())[0]) : null, tm = at ? `${at[0] ? at[0] + ' ' : ''}${at[1]}${at[2]}` : '';
      const txt = wait ? T.loading : st.state === 'live' ? `${T.live} · ${tm}` : st.state === 'quiet' ? `${T.upd} ${tm}` : tm ? `${T.offAt} ${tm}` : T.off;
      el.dataset.s = wait ? 'wait' : st.state; if (el.lastElementChild.textContent !== txt) el.lastElementChild.textContent = txt;
      return wait;
    }
    function paint() {
      const w = W; if (!w) return;
      if (liveDirty) { liveDirty = false; live = trimLive(live, floorOf(env.sym)); delete merged[env.sym]; }
      const now = Date.now(), ms = markets(), all = ms.map(rowsOf), spot = ms.includes(env.sym) && live.some(isSpot), t0 = dayRange('today', now)[0];
      const type = spot ? w.type : 'all';
      // days: from all rows of the market, so the list does not change while the slider moves
      const days = [...new Set([].concat(...all.map((rows) => dayList(rows, now))))].sort().reverse(); if (w.day !== 'all' && w.day !== 'today' && !days.includes(w.day)) w.day = 'all';
      const dsig = dayKey(now) + days.join(), ds = w.m.body.querySelector('select[data-sel=day]');
      if (dsig !== w.dsig) { w.dsig = dsig; const f = new Intl.DateTimeFormat(env.lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit' }); ds.innerHTML = [['all', T.allDays], ['today', T.today]].concat(days.map((d) => [d, f.format(dayRange(d)[0])])).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); }
      ds.value = w.day;
      w.m.body.querySelector('[data-g=type]').hidden = !spot; w.m.body.querySelector('[data-g=type]').style.display = spot ? '' : 'none';
      w.m.body.querySelectorAll('button[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (b.dataset.k === 'type' ? type : w[b.dataset.k]))));

      const [from, to] = dayRange(w.day, now), base = all.map((rows) => filter(rows, { min: w.min, type, from, to }));
      const both = base.length > 1 ? [].concat(...base).sort(byTs) : base[0], view = (w.side === 'all' ? both.slice() : both.filter((r) => r.side === w.side)).reverse();
      const wait = paintLive(); paintSum(summary(both), summary(view), t0); paintRows(view, t0, wait, all.every((x) => !x.length)); paintNote(all, spot);
    }
    // buy/sell/net always compare both sides; the count and the largest trade follow the side filter
    function paintSum(s, v, t0) {
      const cell = (l, val, cls, c2) => `<div class="${c2 || ''}"><dt>${esc(l)}</dt><dd class="${cls || ''}">${val}</dd></div>`, t = v.top, w = t && when(t.ts, t0);
      W.r.sum.innerHTML = cell(T.n, num(v.n, 0)) + cell(T.buy, esc(usd(s.buy)), 'is-up') + cell(T.sell, esc(usd(s.sell)), 'is-down') + cell(T.net, esc((s.net > 0 ? '+' : '') + usd(s.net)), s.net > 0 ? 'is-up' : s.net < 0 ? 'is-down' : '')
        + cell(T.top, t ? `${esc(usd(t.usd))} <small><span class="${t.side === 'buy' ? 'is-up' : 'is-down'}">${sideTxt(t.side).replace('</span>', '</span> ')}</span> · ${esc(nameOf(t.sym))} · ${esc((VENUES[t.venue] || [t.venue])[0])} · ${w[0] ? w[0] + ' ' : ''}${w[1]}</small>` : '—', '', 'tp');
      const b = W.r.bar, pc = s.share == null ? null : Math.round(s.share * 100), lab = pc == null ? '' : T.share.replace('{b}', pc).replace('{s}', 100 - pc);
      b.innerHTML = pc == null ? '' : `<i style="width:${(s.share * 100).toFixed(1)}%"></i><i style="flex:1"></i>`; b.title = lab; b.setAttribute('aria-label', lab || '—');
    }
    function paintRows(view, t0, wait, nothing) {
      const w = W, box = w.r.list, tb = w.tb, sig = [w.market, w.side, w.type, w.day, w.min, t0].join(), same = sig === w.sig; w.sig = sig;
      const n = same ? prepended(w.shown, view) : -1, down = box.scrollTop > 4;
      if (n > 0) {
        const h = box.scrollHeight, top = box.scrollTop;
        tb.insertAdjacentHTML('afterbegin', view.slice(0, n).map((r) => rowHtml(r, t0, true)).join(''));
        // reading further down: keep every shown row and the reading position; at the top: keep the list at its limit
        if (down) { w.limit = Math.max(w.limit, w.shown.length + n); box.scrollTop = top + box.scrollHeight - h; } else while (tb.rows.length > w.limit) tb.deleteRow(-1);
      }
      if (n >= 0) { const have = tb.rows.length; if (have < Math.min(w.limit, view.length)) tb.insertAdjacentHTML('beforeend', view.slice(have, w.limit).map((r) => rowHtml(r, t0)).join('')); } else {
        // full redraw (filter change, or the file added rows in the middle): the first visible row stays where it is
        let key = null, off = 0;
        if (same && down && tb.rows.length) { const head = box.querySelector('thead').offsetHeight, i = [...tb.rows].findIndex((r) => r.offsetTop + r.offsetHeight > box.scrollTop + head); if (i >= 0) { key = w.shown[i]; off = tb.rows[i].offsetTop - box.scrollTop; } }
        const at = key ? view.findIndex((r) => r.k === key) : -1; if (at >= 0) w.limit = Math.max(w.limit, at + w.shown.length - w.shown.indexOf(key));
        tb.innerHTML = view.slice(0, w.limit).map((r) => rowHtml(r, t0)).join('');
        if (at >= 0) box.scrollTop = tb.rows[at].offsetTop - off;
      }
      w.shown = view.slice(0, tb.rows.length).map((r) => r.k);
      const left = view.length - tb.rows.length, more = box.querySelector('[data-more]'); if (left <= 0 && doc.activeElement === more) box.focus({ preventScroll: true });
      more.hidden = left <= 0; more.textContent = T.more.replace('{n}', num(Math.min(CHUNK, left), 0));
      const e = w.r.empty; e.hidden = view.length > 0; box.querySelector('table').hidden = !view.length;
      if (!view.length) e.textContent = nothing ? (wait ? T.loading : T.none) : T.empty.replace('{m}', amount(w.min));
    }
    function paintNote(all, spot) {
      const w = W, ms = markets(), out = [], kept = shortKept(w.market, w.min), venues = new Set(), etf = ms.some((s) => !['BTC', 'ETH', 'SOL'].includes(s));
      if (kept.length) {
        const by = new Map(); kept.forEach(([s, f]) => by.set(f, (by.get(f) || []).concat(nameOf(s))));
        out.push(`<b>${esc(T.kept.replace('{l}', [...by].map(([f, l]) => T.under.replace('{s}', l.join(', ')).replace('{v}', amount(f))).join('; ')))}</b>`);
      }
      all.forEach((rows) => rows.forEach((r) => venues.add(r.venue)));
      const names = [...new Set([...venues].map((v) => (VENUES[v] || [v])[0]))].sort().join(', ');
      if (names) { const o = when(all[0][0] ? all[0][0].ts : 0, dayRange('today', Date.now())[0]); out.push(esc((w.market === 'all' ? T.sinceAll : T.since.replace('{d}', `${o[0] ? o[0] + ' ' : ''}${o[1]}`)).replace('{v}', names))); }
      if (spot) out.push(esc(T.spotN)); if (etf) out.push(esc(T.etf));
      const miss = ms.filter((s) => files[s] && files[s].done && !rowsOf(s).length); if (miss.length && miss.length < ms.length) out.push(esc(T.miss.replace('{l}', miss.map(nameOf).join(', '))));
      const h = out.join(' '); if (h !== w.note) { w.note = h; w.r.note.innerHTML = h; }
    }

    return {
      open,
      onTrade(t) {
        if (!t || !(t.usd >= LIVE_MIN)) return; const r = norm(t, env.sym); if (!r || !pushLive(live, r)) return;
        liveAt = Date.now(); liveDirty = true; if (live.length > LIVE_CAP * 1.5) live = trimLive(live, floorOf(env.sym));
      },
      destroy() { if (W) W.m.close(); live = []; },
    };
  }
  return { core, create };
});
