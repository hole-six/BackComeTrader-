// Macro outlook engine (chart hub Phân tích → Vĩ mô, Signal macro card). Pure functions, no I/O: the job in
// server/lib/hubdata/outlook.mjs gathers the inputs and stores the result. Owner request 2026-12-04; decision:
// docs/DECISIONS.md "Macro outlook: deterministic engine + optional AI summary".
//
// Method (transparent, every number comes from the inputs; nothing is invented):
//   1. factors: each turns one real series into a signal s in [-1, +1] (+ = the measured thing is rising / high), with the
//      value, its date and its source label. Missing inputs → the factor is skipped (coverage drops, confidence too).
//   2. per asset, weights w (sign = how the factor moves that asset): contribution = w·s / Σ|w| (available factors),
//      score = Σ contributions in [-1, +1].
//   3. verdict: score ≥ +0.15 Tích cực / Positive, ≤ −0.15 Tiêu cực / Negative, else Trung tính / Neutral.
//      main-scenario probability: directional 52 + 40·|score| (≤ 85); neutral 50 + 10·(1 − |score|/0.15).
//      confidence: coverage · (0.20 + 0.30·agreement + 0.30·min(1, |score|/0.6)) (neutral: coverage · (0.25 + 0.25·balance)),
//      clamped 15–85 %. agreement = share of |contributions| pointing the verdict's way.
//   4. state (whole market): risk = 0.35·(−VIX) + 0.35·S&P 500 trend + 0.15·(−DXY) + 0.15·BTC trend → ≥ 0.2 Risk-on,
//      ≤ −0.2 Risk-off, else Neutral.
//   5. text from templates with the actual numbers: why (top factors), wrong-if (levels computed from the series:
//      20-session high/low, SMA50, volume vs its 20-session average, the next scheduled high-impact release), sectors
//      (rule table on the factor values), change log vs the previous runs.
export const ENGINE = 'bct-outlook-1';
export const HORIZON = { vi: '1–3 tháng', en: '1–3 months' };
export const DISCLAIMER = { vi: 'Không phải lời khuyên đầu tư.', en: 'Not investment advice.' };
export const THRESH = 0.15;
const DAY = 86_400_000, ICT = 7 * 3_600_000;

// ------------------------------------------------------------------------------------------------ formatting
const clip = (x, lo = -1, hi = 1) => (x == null || !Number.isFinite(x) ? 0 : Math.max(lo, Math.min(hi, x)));
const r = (x, d = 2) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const NF = {};
export function fmt(v, d = 2, lang = 'vi') {
  if (v == null || !Number.isFinite(v)) return '—';
  const k = lang + d;
  NF[k] ||= new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  return NF[k].format(v).replace('-', '−');
}
/** Signed: "+1,25" / "−0,40". */
export const sfmt = (v, d = 2, lang = 'vi') => (v == null || !Number.isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d, lang));
/** dd/mm from a YYYY-MM-DD string or ms (ICT calendar day). */
export function dm(x) {
  if (x == null) return '—';
  if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) return `${x.slice(8, 10)}/${x.slice(5, 7)}`;
  const d = new Date((typeof x === 'number' ? x : Date.parse(x)) + ICT);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
/** dd/mm hh:mm ICT. */
export function dmt(ms) {
  const d = new Date((typeof ms === 'number' ? ms : Date.parse(ms)) + ICT);
  return `${dm(ms)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
const isoDay = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
const L2 = (vi, en) => ({ vi, en });
/** A release value as published ("1,710K", "0.3%") in Vietnamese number format ("1.710K", "0,3%"). */
export const viNum = (x) => String(x ?? '').replace(/(\d),(\d{3})/g, '$1#$2').replace(/(\d)\.(\d)/g, '$1,$2').replace(/#/g, '.');

// ------------------------------------------------------------------------------------------------ series statistics
/** bars [{t (s), o, h, l, c, v}] ascending → statistics used by the factors and the levels. null when < 25 bars. */
export function stats(bars) {
  const b = (bars || []).filter((x) => x && Number.isFinite(+x.c) && +x.c > 0);
  if (b.length < 25) return null;
  const c = b.map((x) => +x.c), n = c.length, last = c[n - 1];
  const sma = (k) => (n >= k ? c.slice(-k).reduce((a, x) => a + x, 0) / k : null);
  const back = (k) => (n > k ? c[n - 1 - k] : null);
  const rets = []; for (let i = Math.max(1, n - 60); i < n; i++) rets.push(Math.log(c[i] / c[i - 1]));
  const m = rets.reduce((a, x) => a + x, 0) / rets.length;
  const vol = Math.sqrt(rets.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, rets.length - 1));
  const w20 = b.slice(-20), vs = b.map((x) => +x.v || 0);
  const hasVol = vs.slice(-20).every((v) => v > 0);
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    last, date: isoDay(b[n - 1].t), t: b[n - 1].t,
    chg5: back(5) ? (last / back(5) - 1) * 100 : null, chg20: back(20) ? (last / back(20) - 1) * 100 : null, chg60: back(60) ? (last / back(60) - 1) * 100 : null,
    d20: back(20) != null ? last - back(20) : null, d60: back(60) != null ? last - back(60) : null,
    sma50: sma(50), sma200: sma(200), vol,
    hi20: Math.max(...w20.map((x) => +(x.h ?? x.c))), lo20: Math.min(...w20.map((x) => +(x.l ?? x.c))),
    v5: hasVol ? avg(vs.slice(-5)) : null, v20: hasVol ? avg(vs.slice(-20)) : null,
  };
}

/** Trend signal: half momentum (20-session log return in units of its own 20-session volatility / 1.5), half position vs SMA50/200. */
export function trendSignal(st) {
  if (!st || st.chg20 == null) return null;
  const z = Math.log(1 + st.chg20 / 100) / (Math.max(st.vol, 1e-6) * Math.sqrt(20));
  const sm = clip(z / 1.5);
  let stt;
  if (st.sma50 == null) stt = 0;
  else if (st.sma200 == null) stt = st.last > st.sma50 ? 0.5 : -0.5;
  else stt = st.last > st.sma50 ? (st.sma50 > st.sma200 ? 1 : 0.5) : (st.sma50 < st.sma200 ? -1 : -0.5);
  return r(0.5 * sm + 0.5 * stt, 3);
}

// ------------------------------------------------------------------------------------------------ calendar helpers
const NUM_RE = /^\s*([-+−]?[\d,]*\.?\d+)\s*([KMBT%])?/i;
/** "1,710K" → 1710, "4.3%" → 4.3, "-149.50B" → -149.5 (unit kept apart). */
export function relNum(s) {
  const m = NUM_RE.exec(String(s ?? '').replace('−', '-'));
  if (!m) return null;
  const v = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
}
/**
 * US releases of the last `days` with actual + forecast, by kind: growth (activity / employment / confidence, `better` =
 * stronger economy), inflation (hot = actual above forecast). Events: hub-econ Event shape.
 */
export function surprises(events, now, days = 45) {
  const from = now - days * DAY, seen = new Set();
  const out = { growth: { better: 0, worse: 0, same: 0, n: 0, last: null }, inflation: { hot: 0, cool: 0, same: 0, n: 0, last: null } };
  const rows = (events || []).filter((e) => e && e.country === 'us' && e.impact !== 'low' && e.impact !== 'hol' && e.actual && e.forecast && Date.parse(e.time) >= from && Date.parse(e.time) <= now)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  for (const e of rows) {
    const key = e.id || e.sk + e.time; if (seen.has(key)) continue; seen.add(key);
    if (['activity', 'employment', 'confidence'].includes(e.category) && ['better', 'worse', 'same'].includes(e.better)) {
      const g = out.growth; g[e.better]++; g.n++; if (e.impact === 'high' || !g.last || g.last.impact !== 'high') g.last = e;
    } else if (e.category === 'inflation') {
      const a = relNum(e.actual), f = relNum(e.forecast); if (a == null || f == null) continue;
      const k = a > f ? 'hot' : a < f ? 'cool' : 'same', g = out.inflation; g[k]++; g.n++; g.last = e;
    }
  }
  return out;
}
const FED_RE = /federal funds rate|fed interest rate decision|fomc statement/i;
/** Next scheduled high-impact US release after `now` (FOMC first when one is listed), from the calendar + history `n`. */
export function nextEvent(events, now, series = null) {
  const fut = (events || []).filter((e) => e && e.country === 'us' && e.impact === 'high' && !e.actual && Date.parse(e.time) > now + 10 * 60_000).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const fed = fut.find((e) => FED_RE.test(e.title));
  if (fed) return { ...fed, fed: true };
  if (series) { // FOMC listed only in the per-series history (next time `n`)
    const fedPast = (events || []).find((e) => e && e.country === 'us' && FED_RE.test(e.title) && e.sk && series[e.sk]?.n);
    if (fedPast && Date.parse(series[fedPast.sk].n) > now) return { ...fedPast, time: series[fedPast.sk].n, actual: '', forecast: '', fed: true };
  }
  if (!fut.length) return null;
  // releases at the same minute (payrolls, unemployment and earnings at 08:30 ET): the headline series first
  const same = fut.filter((e) => e.time === fut[0].time);
  return same.find((e) => KEY_RE.test(e.title)) || same[0];
}
const KEY_RE = /non-?farm|^(?:core )?cpi|core pce|^gdp|ism (?:manufacturing|services)|retail sales/i;

// ------------------------------------------------------------------------------------------------ factors
// Each factor: { id, s, at, src, val, fact: {vi, en}, tag(sign) → {vi, en}, inval(side) → {vi, en} | null }
// inval(side): the condition that would move this factor the given way (+1 up / −1 down) beyond its recent range.
const SRC = {
  relay: (y) => `Yahoo Finance (${y})`,
};
function priceFactor(id, st, name, src, digits = 2) {
  const s = trendSignal(st); if (s == null) return null;
  const pos = (lang) => {
    const a = [];
    const side = (ma) => (st.last > ma ? (lang === 'vi' ? 'trên' : 'above') : (lang === 'vi' ? 'dưới' : 'below'));
    if (st.sma50 != null) a.push(`${side(st.sma50)} SMA50 (${fmt(st.sma50, digits, lang)})`);
    if (st.sma200 != null) a.push(`${side(st.sma200)} SMA200 (${fmt(st.sma200, digits, lang)})`);
    return a.join(', ');
  };
  return {
    id, s, at: st.date, src, val: st.last, st, name,
    fact: L2(`${name.vi} ${fmt(st.last, digits, 'vi')} (${dm(st.date)}): ${sfmt(st.chg20, 1, 'vi')}% trong 20 phiên, ${pos('vi')}.`,
      `${name.en} ${fmt(st.last, digits, 'en')} (${dm(st.date)}): ${sfmt(st.chg20, 1, 'en')}% over 20 sessions, ${pos('en')}.`),
    tag: (sg) => (sg > 0 ? L2(`${name.vi} trong xu hướng tăng`, `a ${name.en} uptrend`) : L2(`${name.vi} trong xu hướng giảm`, `a ${name.en} downtrend`)),
    own: (sg) => (sg > 0 ? L2('xu hướng giá tăng', 'the price uptrend') : L2('xu hướng giá giảm', 'the price downtrend')),
    inval: null,
  };
}

/**
 * All factors from the gathered inputs.
 * I = { now, st: {DXY, US10Y, US13W, VIX, SPX, NDX, RUT, VNINDEX, VN30, VN30F1M, GC, CL, USDVND, BTC} (stats() results),
 *       fred: {ID: {raw, date}}, pe: {key: {stats, name, source}}, cot: {GOLD, WTI, SP500, US100, BTC},
 *       crypto: {funding, fng: {value, cls}}, gold: {usdvnd, at}, events, history }
 */
export function factors(I) {
  const F = {}, st = I.st || {}, fred = I.fred || {};
  const add = (f) => { if (f && Number.isFinite(f.s)) F[f.id] = f; };
  const relay = (y) => SRC.relay(y);
  // own-price trends
  add(priceFactor('trend_vn', st.VNINDEX, L2('VN-Index', 'VN-Index'), 'VNDirect dchart (VNINDEX)'));
  add(priceFactor('trend_us', st.SPX, L2('S&P 500', 'S&P 500'), relay('^GSPC')));
  add(priceFactor('trend_ndx', st.NDX, L2('Nasdaq-100', 'Nasdaq-100'), relay('^NDX')));
  add(priceFactor('trend_gold', st.GC, L2('Vàng COMEX (GC)', 'COMEX gold (GC)'), relay('GC=F'), 1));
  add(priceFactor('trend_oil', st.CL, L2('Dầu WTI (CL)', 'WTI crude (CL)'), relay('CL=F')));
  add(priceFactor('trend_usd', st.DXY, L2('Chỉ số USD (DXY)', 'US dollar index (DXY)'), relay('DX-Y.NYB')));
  add(priceFactor('trend_btc', st.BTC, L2('Bitcoin', 'Bitcoin'), 'Binance BTCUSDT (1D)', 0));

  // DXY momentum (macro driver for every non-USD asset)
  const dx = st.DXY;
  if (dx && dx.chg20 != null) add({
    id: 'dxy', s: r(clip(dx.chg20 / 2), 3), at: dx.date, src: relay('DX-Y.NYB'), val: dx.last,
    fact: L2(`DXY ${fmt(dx.last, 2, 'vi')} (${dm(dx.date)}), ${sfmt(dx.chg20, 1, 'vi')}% trong 20 phiên${dx.sma50 ? `, ${dx.last > dx.sma50 ? 'trên' : 'dưới'} SMA50 ${fmt(dx.sma50, 2, 'vi')}` : ''}.`,
      `DXY ${fmt(dx.last, 2, 'en')} (${dm(dx.date)}), ${sfmt(dx.chg20, 1, 'en')}% over 20 sessions${dx.sma50 ? `, ${dx.last > dx.sma50 ? 'above' : 'below'} its SMA50 ${fmt(dx.sma50, 2, 'en')}` : ''}.`),
    tag: (sg) => (sg > 0 ? L2('USD mạnh lên', 'a stronger dollar') : L2('USD suy yếu', 'a weaker dollar')),
    inval: (side) => (side > 0 ? L2(`DXY đóng cửa trên đỉnh 20 phiên ${fmt(dx.hi20, 2, 'vi')}`, `DXY closes above its 20-session high ${fmt(dx.hi20, 2, 'en')}`)
      : L2(`DXY đóng cửa dưới đáy 20 phiên ${fmt(dx.lo20, 2, 'vi')}`, `DXY closes below its 20-session low ${fmt(dx.lo20, 2, 'en')}`)),
  });
  // US 10-year yield: 20-session change in points
  const ty = st.US10Y;
  if (ty && ty.d20 != null) add({
    id: 'us10y', s: r(clip(ty.d20 / 0.3), 3), at: ty.date, src: relay('^TNX'), val: ty.last,
    fact: L2(`Lợi suất trái phiếu Mỹ 10 năm ${fmt(ty.last, 2, 'vi')}% (${dm(ty.date)}), ${sfmt(ty.d20, 2, 'vi')} điểm % trong 20 phiên.`,
      `US 10-year Treasury yield ${fmt(ty.last, 2, 'en')}% (${dm(ty.date)}), ${sfmt(ty.d20, 2, 'en')} pt over 20 sessions.`),
    tag: (sg) => (sg > 0 ? L2('lợi suất Mỹ tăng', 'rising US yields') : L2('lợi suất Mỹ giảm', 'falling US yields')),
    inval: (side) => (side > 0 ? L2(`lợi suất 10 năm Mỹ vượt ${fmt(Math.max(ty.hi20, ty.last + 0.15), 2, 'vi')}%`, `the US 10-year yield rises above ${fmt(Math.max(ty.hi20, ty.last + 0.15), 2, 'en')}%`)
      : L2(`lợi suất 10 năm Mỹ xuống dưới ${fmt(Math.min(ty.lo20, ty.last - 0.15), 2, 'vi')}%`, `the US 10-year yield falls below ${fmt(Math.min(ty.lo20, ty.last - 0.15), 2, 'en')}%`)),
  });
  // VIX level
  const vx = st.VIX;
  if (vx) add({
    id: 'vix', s: r(clip((vx.last - 18) / 6), 3), at: vx.date, src: relay('^VIX'), val: vx.last,
    fact: L2(`VIX ${fmt(vx.last, 2, 'vi')} (${dm(vx.date)}), ${vx.last >= 22 ? 'vùng căng thẳng (≥ 22)' : vx.last <= 15 ? 'vùng bình lặng (≤ 15)' : 'vùng trung bình (15–22)'}; ${sfmt(vx.d20, 2, 'vi')} điểm trong 20 phiên.`,
      `VIX ${fmt(vx.last, 2, 'en')} (${dm(vx.date)}), ${vx.last >= 22 ? 'stress zone (≥ 22)' : vx.last <= 15 ? 'calm zone (≤ 15)' : 'middle zone (15–22)'}; ${sfmt(vx.d20, 2, 'en')} pts over 20 sessions.`),
    tag: () => (vx.last >= 22 ? L2('biến động (VIX) cao', 'high volatility (VIX)') : vx.last > 18 ? L2('biến động (VIX) trên trung bình', 'above-average volatility (VIX)') : vx.last <= 15 ? L2('biến động (VIX) thấp', 'low volatility (VIX)') : L2('biến động (VIX) dịu', 'subdued volatility (VIX)')),
    inval: (side) => (side > 0 ? L2(`VIX đóng cửa trên ${fmt(Math.max(22, vx.last + 3), 1, 'vi')}`, `VIX closes above ${fmt(Math.max(22, vx.last + 3), 1, 'en')}`)
      : L2(`VIX xuống dưới ${fmt(Math.min(15, vx.last - 3), 1, 'vi')}`, `VIX falls below ${fmt(Math.min(15, vx.last - 3), 1, 'en')}`)),
  });
  // real yield (FRED DFII10)
  const ry = fred.DFII10;
  if (ry && Number.isFinite(ry.raw)) add({
    id: 'realyield', s: r(clip((ry.raw - 1.5) / 1.0), 3), at: ry.date, src: 'FRED DFII10', val: ry.raw,
    fact: L2(`Lợi suất thực 10 năm (TIPS) ${fmt(ry.raw, 2, 'vi')}% (FRED, ${dm(ry.date)}), ${ry.raw > 2 ? 'cao' : ry.raw < 1 ? 'thấp' : 'trung bình'} so với mốc 1,5%.`,
      `10-year real yield (TIPS) ${fmt(ry.raw, 2, 'en')}% (FRED, ${dm(ry.date)}), ${ry.raw > 2 ? 'high' : ry.raw < 1 ? 'low' : 'moderate'} vs the 1.5% mark.`),
    tag: (sg) => (sg > 0 ? L2('lợi suất thực cao', 'high real yields') : L2('lợi suất thực thấp', 'low real yields')),
    inval: (side) => (side > 0 ? L2(`lợi suất thực 10 năm vượt ${fmt(ry.raw + 0.25, 2, 'vi')}%`, `the 10-year real yield rises above ${fmt(ry.raw + 0.25, 2, 'en')}%`)
      : L2(`lợi suất thực 10 năm xuống dưới ${fmt(ry.raw - 0.25, 2, 'vi')}%`, `the 10-year real yield falls below ${fmt(ry.raw - 0.25, 2, 'en')}%`)),
  });
  // Fed policy path: 2y yield vs effective fed funds (FRED) + 13-week bill change (60 sessions)
  const d2 = fred.DGS2, ff = fred.DFF, tb = st.US13W;
  if (d2 && ff && Number.isFinite(d2.raw) && Number.isFinite(ff.raw)) {
    const spread = d2.raw - ff.raw, bill = tb && tb.d60 != null ? tb.d60 : null;
    const s = clip(bill == null ? spread / 0.5 : 0.5 * (spread / 0.5) + 0.5 * (bill / 0.3));
    add({
      id: 'policy', s: r(s, 3), at: d2.date, src: 'FRED DGS2, DFF' + (bill != null ? ' + ' + relay('^IRX') : ''), val: spread,
      fact: L2(`Lợi suất 2 năm ${fmt(d2.raw, 2, 'vi')}% so với lãi suất Fed hiệu dụng ${fmt(ff.raw, 2, 'vi')}% (chênh ${sfmt(spread, 2, 'vi')} điểm, ${dm(d2.date)})${bill != null ? `; tín phiếu 13 tuần ${fmt(tb.last, 2, 'vi')}% (${sfmt(bill, 2, 'vi')} điểm trong 60 phiên)` : ''}, cho thấy thị trường ${s > 0.15 ? 'định giá lãi suất cao hơn/giữ lâu' : s < -0.15 ? 'định giá Fed hạ lãi suất' : 'chưa nghiêng rõ về hướng lãi suất'}.`,
        `2-year yield ${fmt(d2.raw, 2, 'en')}% vs the effective fed funds rate ${fmt(ff.raw, 2, 'en')}% (spread ${sfmt(spread, 2, 'en')} pt, ${dm(d2.date)})${bill != null ? `; 13-week bill ${fmt(tb.last, 2, 'en')}% (${sfmt(bill, 2, 'en')} pt over 60 sessions)` : ''}, i.e. the market ${s > 0.15 ? 'prices higher-for-longer rates' : s < -0.15 ? 'prices Fed rate cuts' : 'has no clear lean on rates'}.`),
      tag: (sg) => (sg > 0 ? L2('kỳ vọng Fed giữ lãi suất cao', 'expectations of tighter Fed policy') : L2('kỳ vọng Fed nới lỏng', 'expectations of Fed easing')),
      inval: (side) => (side > 0 ? L2(`lợi suất 2 năm Mỹ vượt ${fmt(d2.raw + 0.25, 2, 'vi')}%`, `the US 2-year yield rises above ${fmt(d2.raw + 0.25, 2, 'en')}%`)
        : L2(`lợi suất 2 năm Mỹ xuống dưới ${fmt(d2.raw - 0.25, 2, 'vi')}%`, `the US 2-year yield falls below ${fmt(d2.raw - 0.25, 2, 'en')}%`)),
    });
  }
  // calendar surprises (last 45 days, US)
  const sp = surprises(I.events, I.now);
  const g = sp.growth;
  if (g.n >= 3) {
    const e = g.last;
    add({
      id: 'growth', s: r(clip((g.better - g.worse) / g.n * 1.5), 3), at: e ? e.time.slice(0, 10) : null, src: 'Forex Factory + Nasdaq (BackComTrader econ calendar)', val: g.better - g.worse,
      fact: L2(`Số liệu tăng trưởng/việc làm Mỹ 45 ngày qua: ${g.better} lần tốt hơn dự báo, ${g.worse} lần kém hơn, ${g.same} lần bằng${e ? ` (gần nhất: ${e.title_vi || e.title} ${viNum(e.actual)} so với dự báo ${viNum(e.forecast)}, ${dm(e.time)})` : ''}.`,
        `US growth/jobs data over 45 days: ${g.better} beat the forecast, ${g.worse} missed, ${g.same} in line${e ? ` (latest: ${e.title} ${e.actual} vs ${e.forecast} expected, ${dm(e.time)})` : ''}.`),
      tag: (sg) => (sg > 0 ? L2('kinh tế Mỹ tốt hơn dự báo', 'US data beating forecasts') : L2('kinh tế Mỹ kém dự báo', 'US data missing forecasts')),
      inval: null,
    });
  }
  const inf = sp.inflation, cpi = fred.CPIAUCSL;
  if (inf.n >= 2) {
    const e = inf.last;
    add({
      id: 'inflation', s: r(clip((inf.hot - inf.cool) / inf.n * 1.5), 3), at: e ? e.time.slice(0, 10) : null, src: 'Forex Factory + Nasdaq' + (cpi ? ' + FRED CPIAUCSL' : ''), val: inf.hot - inf.cool,
      fact: L2(`Lạm phát Mỹ 45 ngày qua: ${inf.hot} lần cao hơn dự báo, ${inf.cool} lần thấp hơn, ${inf.same} lần bằng${e ? ` (gần nhất: ${e.title_vi || e.title} ${viNum(e.actual)}, dự báo ${viNum(e.forecast)}, ${dm(e.time)})` : ''}${cpi ? `; CPI so với cùng kỳ ${fmt(cpi.raw, 2, 'vi')}% (tháng ${cpi.date.slice(5, 7)}/${cpi.date.slice(0, 4)})` : ''}.`,
        `US inflation over 45 days: ${inf.hot} above forecast, ${inf.cool} below, ${inf.same} in line${e ? ` (latest: ${e.title} ${e.actual} vs ${e.forecast} expected, ${dm(e.time)})` : ''}${cpi ? `; CPI y/y ${fmt(cpi.raw, 2, 'en')}% (${cpi.date.slice(0, 7)})` : ''}.`),
      tag: (sg) => (sg > 0 ? L2('lạm phát Mỹ nóng hơn dự báo', 'hotter-than-expected US inflation') : L2('lạm phát Mỹ hạ nhiệt', 'cooling US inflation')),
      inval: null,
    });
  }
  // USD/VND (60 sessions) + Vietcombank selling rate from the gold job
  const fx = st.USDVND;
  if (fx && fx.chg60 != null) add({
    id: 'usdvnd', s: r(clip(fx.chg60 / 1.5), 3), at: fx.date, src: relay('USDVND=X') + (I.gold?.usdvnd ? ' + Vietcombank' : ''), val: fx.last,
    fact: L2(`USD/VND ${fmt(fx.last, 0, 'vi')} (${dm(fx.date)}), ${sfmt(fx.chg60, 2, 'vi')}% trong 60 phiên${I.gold?.usdvnd ? `; Vietcombank bán ra ${fmt(I.gold.usdvnd, 0, 'vi')} (${dmt(I.gold.at)})` : ''}.`,
      `USD/VND ${fmt(fx.last, 0, 'en')} (${dm(fx.date)}), ${sfmt(fx.chg60, 2, 'en')}% over 60 sessions${I.gold?.usdvnd ? `; Vietcombank sells at ${fmt(I.gold.usdvnd, 0, 'en')} (${dmt(I.gold.at)})` : ''}.`),
    tag: (sg) => (sg > 0 ? L2('tỷ giá USD/VND tăng', 'a rising USD/VND rate') : L2('tỷ giá USD/VND hạ', 'a falling USD/VND rate')),
    inval: (side) => (side > 0 ? L2(`USD/VND vượt đỉnh 20 phiên ${fmt(fx.hi20, 0, 'vi')}`, `USD/VND rises above its 20-session high ${fmt(fx.hi20, 0, 'en')}`)
      : L2(`USD/VND xuống dưới đáy 20 phiên ${fmt(fx.lo20, 0, 'vi')}`, `USD/VND falls below its 20-session low ${fmt(fx.lo20, 0, 'en')}`)),
  });
  // VN participation: 5-session volume vs 20-session average, signed by the 5-session move
  const vn = st.VNINDEX;
  if (vn && vn.v5 && vn.v20 && vn.chg5 != null) {
    const ratio = vn.v5 / vn.v20;
    add({
      id: 'part_vn', s: r(clip((ratio - 1) / 0.3) * (vn.chg5 >= 0 ? 1 : -1), 3), at: vn.date, src: 'VNDirect dchart (VNINDEX)', val: ratio,
      fact: L2(`Khối lượng VN-Index TB 5 phiên ${fmt(vn.v5 / 1e6, 0, 'vi')} triệu cp = ${fmt(ratio * 100, 0, 'vi')}% TB 20 phiên, chỉ số ${sfmt(vn.chg5, 1, 'vi')}% trong 5 phiên (${dm(vn.date)}).`,
        `VN-Index 5-session average volume ${fmt(vn.v5 / 1e6, 0, 'en')}M shares = ${fmt(ratio * 100, 0, 'en')}% of the 20-session average, index ${sfmt(vn.chg5, 1, 'en')}% over 5 sessions (${dm(vn.date)}).`),
      tag: (sg) => (sg > 0 ? L2('dòng tiền xác nhận chiều tăng', 'volume confirming the rise') : L2('dòng tiền nghiêng về bán', 'volume leaning to selling')),
      inval: null,
    });
  }
  // US breadth proxy: Russell 2000 vs S&P 500 (20 sessions)
  const ru = st.RUT, spx = st.SPX;
  if (ru && spx && ru.chg20 != null && spx.chg20 != null) {
    const diff = ru.chg20 - spx.chg20;
    add({
      id: 'breadth_us', s: r(clip(diff / 3), 3), at: ru.date, src: relay('^RUT, ^GSPC'), val: diff,
      fact: L2(`Russell 2000 ${sfmt(ru.chg20, 1, 'vi')}% so với S&P 500 ${sfmt(spx.chg20, 1, 'vi')}% trong 20 phiên (chênh ${sfmt(diff, 1, 'vi')} điểm %, ${dm(ru.date)}): ${diff >= 0 ? 'đà tăng lan rộng' : 'đà tăng tập trung ở cổ phiếu lớn'}.`,
        `Russell 2000 ${sfmt(ru.chg20, 1, 'en')}% vs S&P 500 ${sfmt(spx.chg20, 1, 'en')}% over 20 sessions (gap ${sfmt(diff, 1, 'en')} pt, ${dm(ru.date)}): ${diff >= 0 ? 'broad participation' : 'gains concentrated in large caps'}.`),
      tag: (sg) => (sg > 0 ? L2('độ rộng thị trường tốt', 'broad market participation') : L2('độ rộng thị trường hẹp', 'narrow market breadth')),
      inval: null,
    });
  }
  // valuation percentiles (index P/E files)
  const peF = (id, keys, label) => {
    const items = keys.map((k) => I.pe?.[k]).filter((x) => x && x.stats && Number.isFinite(x.stats.pct10));
    if (!items.length) return;
    const pct = items.reduce((a, x) => a + x.stats.pct10, 0) / items.length;
    const one = (x, lang) => `P/E ${x.name} ${fmt(x.stats.last, 1, lang)} (${dm(x.stats.last_date)}), ${lang === 'vi' ? 'phân vị 10 năm' : '10-year percentile'} ${fmt(x.stats.pct10, 0, lang)}%, ${lang === 'vi' ? 'TB 10 năm' : '10-year mean'} ${fmt(x.stats.mean10, 1, lang)}`;
    add({
      id, s: r(clip((50 - pct) / 40), 3), at: items[0].stats.last_date, src: items.map((x) => x.source).filter((v, i, a) => a.indexOf(v) === i).join(', '), val: pct,
      fact: L2(items.map((x) => one(x, 'vi')).join('; ') + '.', items.map((x) => one(x, 'en')).join('; ') + '.'),
      tag: (sg) => (sg > 0 ? L2('định giá P/E rẻ so với 10 năm', 'a cheap P/E vs 10 years') : L2('định giá P/E cao so với 10 năm', 'a rich P/E vs 10 years')),
      inval: null,
    });
  };
  peF('val_vn', ['vnindex', 'vn30'], L2('VN-Index', 'VN-Index'));
  peF('val_us', ['sp500', 'ndx'], L2('S&P 500/Nasdaq', 'S&P 500/Nasdaq'));
  // CFTC positioning: contrarian only at the extremes of the 3-year COT index (≥ 80 crowded long, ≤ 20 crowded short)
  for (const [id, k, nm] of [['cot_gold', 'GOLD', 'vàng/gold'], ['cot_oil', 'WTI', 'dầu WTI/WTI crude'], ['cot_us', 'SP500', 'S&P 500 e-mini'], ['cot_btc', 'BTC', 'Bitcoin CME']]) {
    const c = I.cot?.[k]; if (!c || !Number.isFinite(c.index)) continue;
    const s = c.index >= 80 ? -(c.index - 80) / 20 : c.index <= 20 ? (20 - c.index) / 20 : 0;
    const [vi, en] = nm.split('/');
    add({
      id, s: r(clip(s), 3), at: c.date, src: 'CFTC Commitments of Traders', val: c.index,
      fact: L2(`CFTC (${dm(c.date)}): vị thế ròng nhà đầu cơ ${vi} ${sfmt(c.net, 0, 'vi')} hợp đồng, chỉ số COT ${fmt(c.index, 0, 'vi')}/100 (3 năm)${c.index >= 80 ? ' — vùng đông người mua' : c.index <= 20 ? ' — vùng đông người bán' : ''}.`,
        `CFTC (${dm(c.date)}): speculators' net ${en} position ${sfmt(c.net, 0, 'en')} contracts, COT index ${fmt(c.index, 0, 'en')}/100 (3 years)${c.index >= 80 ? ' — crowded long' : c.index <= 20 ? ' — crowded short' : ''}.`),
      tag: (sg) => (sg > 0 ? L2(`vị thế đầu cơ ${vi} đã bán quá đông`, `crowded-short ${en} positioning`) : sg < 0 ? L2(`vị thế đầu cơ ${vi} mua quá đông`, `crowded-long ${en} positioning`) : L2(`vị thế đầu cơ ${vi} cân bằng`, `balanced ${en} positioning`)),
      inval: null,
    });
  }
  // crypto sentiment + funding (fng: hub-sentiment.mjs → positioning grid; CoinMarketCap, the index Binance shows)
  const FNG_VI = { xfear: 'cực kỳ sợ hãi', fear: 'sợ hãi', neutral: 'trung tính', greed: 'tham lam', xgreed: 'cực kỳ tham lam' };
  const fng = I.crypto?.fng;
  if (fng && Number.isFinite(+fng.value)) {
    const v = +fng.value, s = v <= 20 ? 0.6 : v >= 80 ? -0.6 : (v - 50) / 50 * 0.4;
    add({
      id: 'fng', s: r(s, 3), at: I.crypto.at ? new Date(I.crypto.at).toISOString().slice(0, 10) : null, src: `${fng.src === 'cmc' ? 'CoinMarketCap' : 'alternative.me'} Fear & Greed`, val: v,
      fact: L2(`Chỉ số Fear & Greed crypto ${v} (${FNG_VI[fng.k] || fng.cls})${v <= 20 ? ': sợ hãi cực độ, thường là vùng bán tháo cạn' : v >= 80 ? ': tham lam cực độ, dễ điều chỉnh' : ''}.`,
        `Crypto Fear & Greed ${v} (${fng.cls})${v <= 20 ? ': extreme fear, often a washed-out zone' : v >= 80 ? ': extreme greed, prone to pullbacks' : ''}.`),
      tag: (sg) => (sg > 0 ? L2('tâm lý crypto đã bi quan cực độ', 'washed-out crypto sentiment') : L2('tâm lý crypto hưng phấn', 'euphoric crypto sentiment')),
      inval: null,
    });
  }
  const fu = I.crypto?.funding;
  if (Number.isFinite(fu)) add({
    id: 'funding', s: r(-clip((fu - 0.0001) / 0.0002), 3), at: I.crypto.at ? new Date(I.crypto.at).toISOString().slice(0, 10) : null, src: 'Binance, Bybit, OKX, Hyperliquid funding', val: fu,
    fact: L2(`Funding BTC perp trung bình ${fmt(fu * 100, 4, 'vi')}%/kỳ (mốc trung tính 0,0100%): ${fu > 0.0002 ? 'phe long trả phí cao, đòn bẩy đông' : fu < 0 ? 'phe short trả phí' : 'đòn bẩy không quá đông'}.`,
      `Average BTC perp funding ${fmt(fu * 100, 4, 'en')}% per period (neutral 0.0100%): ${fu > 0.0002 ? 'longs pay a high rate, crowded leverage' : fu < 0 ? 'shorts pay' : 'leverage not crowded'}.`),
    tag: (sg) => (sg > 0 ? L2('đòn bẩy phái sinh chưa quá đông', 'uncrowded derivatives leverage') : L2('đòn bẩy phái sinh quá đông', 'crowded derivatives leverage')),
    inval: null,
  });
  return F;
}

// ------------------------------------------------------------------------------------------------ assets
// w: weight per factor (sign = how a rising factor moves the asset). price: the series for levels. hs: how a hawkish
// US data surprise (hotter inflation / stronger data than forecast) moves the asset (+1 up, −1 down).
export const ASSETS = {
  vn: { own: 'trend_vn', name: L2('VN-Index', 'VN-Index'), long: L2('Chứng khoán Việt Nam (VN-Index, VN30, VN30F1M)', 'Vietnam equities (VN-Index, VN30, VN30F1M)'), price: 'VNINDEX', alt: 'VN30F1M', digits: 2, hs: -1,
    w: { trend_vn: 1.5, val_vn: 1.0, part_vn: 0.5, usdvnd: -1.0, dxy: -0.8, us10y: -0.6, vix: -0.6, policy: -0.4, growth: 0.4 } },
  us: { own: 'trend_us', name: L2('S&P 500', 'S&P 500'), long: L2('Chứng khoán Mỹ (S&P 500, Nasdaq-100)', 'US equities (S&P 500, Nasdaq-100)'), price: 'SPX', alt: 'NDX', digits: 2, hs: -1,
    w: { trend_us: 1.5, val_us: 0.8, breadth_us: 0.5, vix: -1.0, us10y: -0.8, realyield: -0.4, policy: -0.6, growth: 0.8, inflation: -0.6, cot_us: 0.3, dxy: -0.3 } },
  gold: { own: 'trend_gold', name: L2('Vàng', 'Gold'), long: L2('Vàng (XAU/USD, COMEX GC)', 'Gold (XAU/USD, COMEX GC)'), price: 'GC', digits: 1, hs: -1,
    w: { trend_gold: 1.5, realyield: -1.2, dxy: -1.0, us10y: -0.4, vix: 0.4, policy: -0.5, inflation: 0.3, cot_gold: 0.5 } },
  usd: { own: 'trend_usd', name: L2('Đồng USD', 'US dollar'), long: L2('Đồng USD (DXY) và tỷ giá USD/VND', 'US dollar (DXY) and USD/VND'), price: 'DXY', alt: 'USDVND', digits: 2, hs: 1,
    w: { trend_usd: 1.5, policy: 1.0, us10y: 0.6, inflation: 0.5, growth: 0.6, vix: 0.4 } },
  oil: { own: 'trend_oil', name: L2('Dầu thô', 'Crude oil'), long: L2('Dầu thô (WTI, Brent)', 'Crude oil (WTI, Brent)'), price: 'CL', digits: 2, hs: 1,
    w: { trend_oil: 1.5, growth: 0.8, dxy: -0.5, vix: -0.4, cot_oil: 0.5 } },
  crypto: { own: 'trend_btc', name: L2('Bitcoin', 'Bitcoin'), long: L2('Crypto (Bitcoin dẫn dắt)', 'Crypto (led by Bitcoin)'), price: 'BTC', digits: 0, hs: -1,
    w: { trend_btc: 1.5, dxy: -0.8, us10y: -0.5, realyield: -0.4, vix: -0.6, policy: -0.6, fng: 0.4, funding: 0.4, cot_btc: 0.3, trend_ndx: 0.4 } },
};
export const ASSET_KEYS = Object.keys(ASSETS);
const PRICE_NAME = { VNINDEX: L2('VN-Index', 'VN-Index'), VN30F1M: L2('VN30F1M', 'VN30F1M'), SPX: L2('S&P 500', 'S&P 500'), NDX: L2('Nasdaq-100', 'Nasdaq-100'), GC: L2('Vàng COMEX', 'COMEX gold'), DXY: L2('DXY', 'DXY'), USDVND: L2('USD/VND', 'USD/VND'), CL: L2('Dầu WTI', 'WTI crude'), BTC: L2('Bitcoin', 'Bitcoin') };

export const VERDICTS = {
  pos: { vi: 'Tích cực', en: 'Positive', sign: 1 },
  neu: { vi: 'Trung tính', en: 'Neutral', sign: 0 },
  neg: { vi: 'Tiêu cực', en: 'Negative', sign: -1 },
};
export const STATES = {
  risk_on: { vi: 'Risk-on', en: 'Risk-on' },
  neutral: { vi: 'Neutral', en: 'Neutral' },
  risk_off: { vi: 'Risk-off', en: 'Risk-off' },
};

/** Whole-market risk state from the factor signals (see header). */
export function riskState(F) {
  const parts = [['vix', -0.35], ['trend_us', 0.35], ['dxy', -0.15], ['trend_btc', 0.15]].filter(([k]) => F[k]);
  if (parts.length < 2) return { key: 'neutral', score: 0, parts: [] };
  const wsum = parts.reduce((a, [, w]) => a + Math.abs(w), 0);
  const score = parts.reduce((a, [k, w]) => a + w * F[k].s, 0) / wsum;
  return { key: score >= 0.2 ? 'risk_on' : score <= -0.2 ? 'risk_off' : 'neutral', score: r(score, 3), parts: parts.map(([k, w]) => ({ id: k, w, s: F[k].s })) };
}

/** Score one asset → verdict, probability, confidence, ranked contributions. */
export function scoreAsset(key, F) {
  const A = ASSETS[key], all = Object.entries(A.w);
  const totalW = all.reduce((a, [, w]) => a + Math.abs(w), 0);
  const avail = all.filter(([id]) => F[id]);
  const availW = avail.reduce((a, [, w]) => a + Math.abs(w), 0);
  if (!avail.length || availW / totalW < 0.35) return null; // too little data for a call
  const contribs = avail.map(([id, w]) => ({ id, w, s: F[id].s, pts: r(w * F[id].s / availW, 4) }));
  const score = r(contribs.reduce((a, c) => a + c.pts, 0), 4);
  const vk = score >= THRESH ? 'pos' : score <= -THRESH ? 'neg' : 'neu', sign = VERDICTS[vk].sign;
  const absSum = contribs.reduce((a, c) => a + Math.abs(c.pts), 0) || 1;
  const coverage = availW / totalW;
  let prob, conf;
  if (sign) {
    const agree = contribs.filter((c) => Math.sign(c.pts) === sign).reduce((a, c) => a + Math.abs(c.pts), 0) / absSum;
    prob = Math.min(85, Math.round(52 + 40 * Math.abs(score)));
    conf = Math.round(100 * coverage * (0.2 + 0.3 * agree + 0.3 * Math.min(1, Math.abs(score) / 0.6)));
  } else {
    const balance = 1 - Math.abs(score) / absSum;
    prob = Math.round(50 + 10 * (1 - Math.abs(score) / THRESH));
    conf = Math.round(100 * coverage * (0.25 + 0.25 * balance));
  }
  conf = Math.max(15, Math.min(85, conf));
  contribs.sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts));
  return { key, verdict: vk, score, prob, confidence: conf, coverage: r(coverage, 3), contribs };
}

// ------------------------------------------------------------------------------------------------ text: why / wrong-if / sectors
const verdictWord = (vk, lang) => VERDICTS[vk][lang].toLowerCase();
/** Short phrase for a factor in this asset's text (its own price trend without repeating the name). */
const tagOf = (key, F, id, lang) => { const f = F[id]; return (ASSETS[key].own === id && f.own ? f.own(f.s) : f.tag(f.s))[lang]; };

/** "Vì sao": up to 4 factors pushing the verdict's way (by size), then the largest one pushing against it. */
export function whyBullets(S, F, lang) {
  const sign = VERDICTS[S.verdict].sign;
  const pick = sign ? S.contribs.filter((c) => Math.sign(c.pts) === sign && Math.abs(c.pts) >= 0.005).slice(0, 4) : S.contribs.slice(0, 4);
  const opp = sign ? S.contribs.find((c) => Math.sign(c.pts) === -sign && Math.abs(c.pts) >= 0.01) : null;
  const one = (c, against) => {
    const f = F[c.id], eff = c.pts > 0 ? (lang === 'vi' ? 'hỗ trợ' : 'supports') : (lang === 'vi' ? 'gây áp lực' : 'weighs');
    return { id: c.id, pts: c.pts, against: !!against, text: `${f.fact[lang].replace(/\.$/, '')} → ${eff} (${sfmt(c.pts, 2, lang)})`, src: f.src, at: f.at };
  };
  const out = pick.map((c) => one(c, false));
  if (opp && !pick.includes(opp)) out.push(one(opp, true));
  return out;
}

/** Price invalidation level for an asset from its series stats. */
function priceInval(key, I, vk, lang) {
  const A = ASSETS[key], st = I.st?.[A.price]; if (!st) return null;
  const nm = PRICE_NAME[A.price][lang], d = A.digits;
  const vtx = st.v20 ? (st.v20 >= 1e6 ? fmt(st.v20 / 1e6, 1, lang) + (lang === 'vi' ? ' triệu' : 'M') : fmt(st.v20, 0, lang)) : null;
  const vol = vtx ? (lang === 'vi' ? ` với khối lượng trên TB 20 phiên (${vtx})` : ` on volume above its 20-session average (${vtx})`) : '';
  const alt = A.alt && A.alt !== 'NDX' && I.st?.[A.alt];
  const altTxt = (lvl, w) => (alt ? `; ${PRICE_NAME[A.alt][lang]} ${w} ${fmt(lvl(alt), A.alt === 'USDVND' ? 0 : 1, lang)}` : '');
  const lowL = (s) => Math.min(s.lo20, s.sma50 ?? s.lo20), highL = (s) => Math.max(s.hi20, s.sma50 ?? s.hi20);
  if (vk === 'pos') return lang === 'vi' ? `${nm} đóng cửa dưới ${fmt(lowL(st), d, lang)} (mức thấp hơn giữa đáy 20 phiên và SMA50)${vol}${altTxt(lowL, 'dưới')}` : `${nm} closes below ${fmt(lowL(st), d, lang)} (the lower of the 20-session low and SMA50)${vol}${altTxt(lowL, 'below')}`;
  if (vk === 'neg') return lang === 'vi' ? `${nm} đóng cửa trên ${fmt(highL(st), d, lang)} (mức cao hơn giữa đỉnh 20 phiên và SMA50)${vol}${altTxt(highL, 'trên')}` : `${nm} closes above ${fmt(highL(st), d, lang)} (the higher of the 20-session high and SMA50)${vol}${altTxt(highL, 'above')}`;
  return lang === 'vi' ? `${nm} đóng cửa ngoài biên 20 phiên ${fmt(st.lo20, d, lang)}–${fmt(st.hi20, d, lang)} hai phiên liên tiếp${vol}` : `${nm} closes outside its 20-session range ${fmt(st.lo20, d, lang)}–${fmt(st.hi20, d, lang)} two sessions in a row${vol}`;
}

/** Event invalidation: the next high-impact US release / FOMC, with the side that would hurt the call. */
function eventInval(key, I, vk, lang, ev) {
  if (!ev) return null;
  const A = ASSETS[key], sign = VERDICTS[vk].sign, when = dmt(ev.time) + ' ICT';
  const title = lang === 'vi' ? ev.title_vi || ev.title : ev.title;
  if (ev.fed) {
    const ff = I.fred?.DFF;
    const hurt = sign === 0 ? null : (A.hs * sign > 0 ? 'dovish' : 'hawkish'); // a hawkish Fed hurts assets with hs < 0
    const rate = ff ? (lang === 'vi' ? ` (lãi suất hiệu dụng hiện ${fmt(ff.raw, 2, lang)}%)` : ` (effective rate now ${fmt(ff.raw, 2, lang)}%)`) : '';
    if (!hurt) return lang === 'vi' ? `quyết định FOMC ${when} bất ngờ thay đổi lãi suất${rate}` : `the FOMC decision on ${when} surprises with a rate change${rate}`;
    return lang === 'vi' ? `FOMC ${when} ra tín hiệu ${hurt === 'hawkish' ? 'thắt chặt (giữ cao/tăng lãi suất) mạnh hơn dự kiến' : 'nới lỏng (hạ lãi suất) nhanh hơn dự kiến'}${rate}`
      : `the FOMC on ${when} turns ${hurt === 'hawkish' ? 'more hawkish (hold high/hike) than expected' : 'more dovish (cut) than expected'}${rate}`;
  }
  const fc = ev.forecast ? (lang === 'vi' ? ` dự báo ${viNum(ev.forecast)}` : ` forecast ${ev.forecast}`) : '';
  if (!sign) return lang === 'vi' ? `${title} (${when}) lệch mạnh khỏi${fc || ' dự báo'}` : `${title} (${when}) deviates sharply from the${fc || ' forecast'}`;
  // hawkish side of this release: `better` convention (econ-class.direction), unemployment-type series reversed
  const dir = /unemployment|jobless|claims/i.test(ev.title) ? -1 : 1;
  const hurtSurprise = -sign * A.hs; // +1: a hawkish surprise hurts the call
  const above = hurtSurprise * dir > 0;
  return lang === 'vi' ? `${title} (${when}) ra ${above ? 'cao hơn' : 'thấp hơn'} rõ rệt so với${fc || ' dự báo'}` : `${title} (${when}) comes in clearly ${above ? 'above' : 'below'} the${fc || ' forecast'}`;
}

/** "Nhận định sai nếu": price level, the largest non-price driver, the next event (or the second driver). */
export function wrongIf(key, S, F, I, lang, ev) {
  const out = [], sign = VERDICTS[S.verdict].sign;
  const p = priceInval(key, I, S.verdict, lang); if (p) out.push(p);
  const drivers = S.contribs.filter((c) => F[c.id].inval && (sign ? Math.sign(c.pts) === sign : true));
  const flip = (c) => {
    const w = ASSETS[key].w[c.id];
    // the call breaks when the factor moves so that its contribution turns against the verdict
    const side = sign ? -sign * Math.sign(w) : -Math.sign(c.pts || w);
    return F[c.id].inval(side)[lang];
  };
  if (drivers[0]) out.push(flip(drivers[0]));
  const e = eventInval(key, I, S.verdict, lang, ev);
  if (e) out.push(e);
  for (const c of drivers.slice(1)) { if (out.length >= 3) break; out.push(flip(c)); }
  return out.slice(0, 3);
}

// sector rules: [assets, factor id, condition(s) → side, entries by side]
const SECT = [
  [['vn'], 'usdvnd', 0.25, {
    up: [['Xuất khẩu (dệt may, thủy sản, gỗ)', 'Exporters (textiles, seafood, wood)', 'benefit', 'doanh thu USD quy đổi được nhiều VND hơn', 'USD revenue converts into more VND'],
      ['Doanh nghiệp nợ USD, nhập khẩu nguyên liệu (điện, hàng không, thép)', 'USD borrowers and input importers (power, airlines, steel)', 'hurt', 'chi phí nợ và nguyên liệu tính bằng VND tăng', 'debt and input costs rise in VND']],
    down: [['Doanh nghiệp nợ USD, nhập khẩu nguyên liệu', 'USD borrowers and input importers', 'benefit', 'chi phí quy đổi giảm', 'lower VND costs'], ['Xuất khẩu (dệt may, thủy sản, gỗ)', 'Exporters (textiles, seafood, wood)', 'hurt', 'doanh thu quy đổi giảm', 'lower VND revenue']] }],
  [['vn'], 'us10y', 0.3, {
    up: [['Bất động sản', 'Real estate', 'hurt', 'mặt bằng lãi suất toàn cầu tăng gây sức ép lên lãi vay', 'higher global rates pressure borrowing costs'], ['Chứng khoán (môi giới)', 'Brokerages', 'hurt', 'dòng vốn ngoại kém hấp dẫn hơn', 'foreign flows become less attractive']],
    down: [['Bất động sản', 'Real estate', 'benefit', 'áp lực lãi vay giảm', 'easing pressure on borrowing costs'], ['Chứng khoán (môi giới)', 'Brokerages', 'benefit', 'khẩu vị rủi ro và thanh khoản cải thiện', 'better risk appetite and liquidity']] }],
  [['vn', 'us', 'oil'], 'trend_oil', 0.3, {
    up: [['Dầu khí', 'Oil & gas', 'benefit', 'giá bán đầu ra cao hơn', 'higher selling prices'], ['Hàng không, vận tải', 'Airlines, transport', 'hurt', 'chi phí nhiên liệu tăng', 'higher fuel costs']],
    down: [['Hàng không, vận tải', 'Airlines, transport', 'benefit', 'chi phí nhiên liệu giảm', 'lower fuel costs'], ['Dầu khí', 'Oil & gas', 'hurt', 'giá bán thấp hơn', 'lower selling prices']] }],
  [['us'], 'us10y', 0.3, {
    up: [['Công nghệ tăng trưởng', 'Growth tech', 'hurt', 'dòng tiền tương lai bị chiết khấu mạnh hơn', 'future cash flows discounted harder'], ['Ngân hàng', 'Banks', 'benefit', 'biên lãi ròng cải thiện', 'wider net interest margins']],
    down: [['Công nghệ tăng trưởng', 'Growth tech', 'benefit', 'lãi suất chiết khấu thấp hơn', 'lower discount rates'], ['Bất động sản (REIT)', 'Real estate (REITs)', 'benefit', 'chi phí vốn giảm', 'cheaper funding']] }],
  [['us'], 'vix', 0.3, {
    up: [['Phòng thủ (tiện ích, tiêu dùng thiết yếu, y tế)', 'Defensives (utilities, staples, health care)', 'benefit', 'dòng tiền tìm nơi an toàn', 'money seeks safety'], ['Bán dẫn, vốn hóa nhỏ', 'Semiconductors, small caps', 'hurt', 'beta cao, nhạy với căng thẳng', 'high beta, stress-sensitive']],
    down: [['Bán dẫn, vốn hóa nhỏ', 'Semiconductors, small caps', 'benefit', 'khẩu vị rủi ro cao', 'strong risk appetite'], ['Phòng thủ (tiện ích, tiêu dùng thiết yếu)', 'Defensives (utilities, staples)', 'hurt', 'bị bán để chuyển sang nhóm tăng trưởng', 'sold in favour of growth']] }],
  [['us', 'oil'], 'growth', 0.3, {
    up: [['Công nghiệp, vật liệu', 'Industrials, materials', 'benefit', 'nhu cầu kinh tế mạnh hơn dự báo', 'demand stronger than expected']],
    down: [['Công nghiệp, vật liệu', 'Industrials, materials', 'hurt', 'nhu cầu yếu hơn dự báo', 'demand weaker than expected']] }],
  [['us', 'usd'], 'dxy', 0.3, {
    up: [['Tập đoàn đa quốc gia (doanh thu nước ngoài lớn)', 'Multinationals (large foreign sales)', 'hurt', 'doanh thu ngoại tệ quy đổi ra USD giảm', 'foreign sales translate into fewer dollars']],
    down: [['Tập đoàn đa quốc gia (doanh thu nước ngoài lớn)', 'Multinationals (large foreign sales)', 'benefit', 'doanh thu ngoại tệ quy đổi ra USD tăng', 'foreign sales translate into more dollars']] }],
  [['usd'], 'trend_usd', 0.3, {
    up: [['Xuất khẩu Việt Nam', 'Vietnamese exporters', 'benefit', 'tỷ giá có lợi khi bán hàng bằng USD', 'a favourable rate on USD sales'], ['Hàng hóa (vàng, dầu) và thị trường mới nổi', 'Commodities (gold, oil) and emerging markets', 'hurt', 'định giá bằng USD đắt hơn với người mua ngoài Mỹ', 'dearer in USD for non-US buyers']],
    down: [['Hàng hóa (vàng, dầu) và thị trường mới nổi', 'Commodities (gold, oil) and emerging markets', 'benefit', 'USD yếu hỗ trợ giá và dòng vốn', 'a weak dollar supports prices and flows'], ['Xuất khẩu Việt Nam', 'Vietnamese exporters', 'hurt', 'doanh thu quy đổi giảm', 'lower converted revenue']] }],
  [['gold'], 'trend_gold', 0.3, {
    up: [['Khai thác vàng', 'Gold miners', 'benefit', 'biên lợi nhuận mở rộng theo giá vàng', 'margins widen with the gold price'], ['Bán lẻ vàng trang sức', 'Jewellery retail', 'hurt', 'giá cao làm chậm sức mua trang sức', 'high prices slow jewellery demand']],
    down: [['Bán lẻ vàng trang sức', 'Jewellery retail', 'benefit', 'giá vốn thấp hơn, sức mua cải thiện', 'lower input costs, better demand'], ['Khai thác vàng', 'Gold miners', 'hurt', 'biên lợi nhuận thu hẹp', 'margins shrink']] }],
  [['oil'], 'trend_oil', 0.3, {
    up: [['Hóa chất, nhựa', 'Chemicals, plastics', 'hurt', 'nguyên liệu đầu vào đắt hơn', 'dearer feedstock']],
    down: [['Hóa chất, nhựa', 'Chemicals, plastics', 'benefit', 'nguyên liệu đầu vào rẻ hơn', 'cheaper feedstock']] }],
  [['crypto'], 'trend_btc', 0.3, {
    up: [['Cổ phiếu liên quan crypto (sàn, khai thác)', 'Crypto-linked stocks (exchanges, miners)', 'benefit', 'doanh thu theo giá và khối lượng giao dịch', 'revenue tracks prices and volumes'], ['Altcoin (beta cao)', 'Altcoins (high beta)', 'benefit', 'thường khuếch đại xu hướng của BTC', 'usually amplify the BTC trend']],
    down: [['Altcoin (beta cao)', 'Altcoins (high beta)', 'hurt', 'thường giảm mạnh hơn BTC', 'usually fall harder than BTC'], ['Cổ phiếu liên quan crypto (sàn, khai thác)', 'Crypto-linked stocks (exchanges, miners)', 'hurt', 'doanh thu theo giá và khối lượng giảm', 'revenue falls with prices and volumes']] }],
];
/** "Ngành": rule table on the factor values (≤ 4 entries, strongest driver first). */
export function sectors(key, F) {
  const hits = [];
  for (const [assets, id, thr, sides] of SECT) {
    if (!assets.includes(key) || !F[id] || Math.abs(F[id].s) < thr) continue;
    const side = F[id].s > 0 ? 'up' : 'down', f = F[id];
    for (const [vi, en, effect, wvi, wen] of sides[side]) hits.push({ s: Math.abs(f.s), sector: L2(vi, en), effect, why: L2(`${f.tag(f.s).vi}: ${wvi}`, `${f.tag(f.s).en}: ${wen}`), factor: id });
  }
  hits.sort((a, b) => b.s - a.s);
  const seen = new Set(), out = [];
  for (const h of hits) { if (seen.has(h.sector.vi)) continue; seen.add(h.sector.vi); const { s, ...x } = h; out.push(x); if (out.length >= 4) break; }
  return out;
}

// ------------------------------------------------------------------------------------------------ headline / summary / change log
export function headline(key, S, F, lang) {
  const A = ASSETS[key], sign = VERDICTS[S.verdict].sign;
  const top = S.contribs.find((c) => (sign ? Math.sign(c.pts) === sign : true) && Math.abs(c.pts) > 0) || S.contribs[0];
  const opp = S.contribs.find((c) => c !== top && Math.sign(c.pts) === -(sign || Math.sign(top.pts)) && Math.abs(c.pts) >= 0.01);
  const t = tagOf(key, F, top.id, lang), o = opp ? tagOf(key, F, opp.id, lang) : null;
  if (lang === 'vi') return `${A.name.vi} ${verdictWord(S.verdict, 'vi')} ${HORIZON.vi}: ${t} ${top.pts > 0 ? 'hỗ trợ' : 'gây áp lực'}${o ? `, ${o} ${opp.pts > 0 ? 'đỡ giá' : 'là rủi ro'}` : ''}`;
  return `${A.name.en} ${verdictWord(S.verdict, 'en')} over ${HORIZON.en}: ${t} ${top.pts > 0 ? 'supports' : 'weighs'}${o ? `, ${o} ${opp.pts > 0 ? 'cushions' : 'is the risk'}` : ''}`;
}

export function scenario(key, S, I, lang) {
  const A = ASSETS[key], st = I.st?.[A.price], nm = PRICE_NAME[A.price][lang], d = A.digits;
  if (S.verdict === 'pos') return lang === 'vi' ? `${nm} giữ xu hướng tăng${st ? `, kiểm định lại đỉnh 20 phiên ${fmt(st.hi20, d, lang)}` : ''}` : `${nm} keeps rising${st ? `, retesting its 20-session high ${fmt(st.hi20, d, lang)}` : ''}`;
  if (S.verdict === 'neg') return lang === 'vi' ? `${nm} chịu áp lực giảm${st ? `, có thể về đáy 20 phiên ${fmt(st.lo20, d, lang)}` : ''}` : `${nm} stays under pressure${st ? `, possibly back to its 20-session low ${fmt(st.lo20, d, lang)}` : ''}`;
  return lang === 'vi' ? `${nm} đi ngang${st ? ` trong biên ${fmt(st.lo20, d, lang)}–${fmt(st.hi20, d, lang)}` : ''}` : `${nm} moves sideways${st ? ` within ${fmt(st.lo20, d, lang)}–${fmt(st.hi20, d, lang)}` : ''}`;
}

export function summary(key, S, F, I, state, lang) {
  const sign = VERDICTS[S.verdict].sign, n = S.contribs.length;
  const sup = S.contribs.filter((c) => (sign ? Math.sign(c.pts) === sign : c.pts !== 0)).slice(0, 2).map((c) => tagOf(key, F, c.id, lang));
  const opp = sign ? S.contribs.find((c) => Math.sign(c.pts) === -sign && Math.abs(c.pts) >= 0.01) : null;
  const st = STATES[state][lang];
  if (lang === 'vi') return `Điểm tổng hợp ${sfmt(S.score, 2, 'vi')} (thang −1 đến +1) từ ${n} yếu tố có dữ liệu → nhận định ${verdictWord(S.verdict, 'vi')} cho ${HORIZON.vi}, độ tự tin ${S.confidence}%. Kịch bản chính (${S.prob}%): ${scenario(key, S, I, 'vi')}. ${sup.length ? `Lực chính: ${sup.join(' và ')}.` : ''}${opp ? ` Rủi ro ngược chiều: ${tagOf(key, F, opp.id, 'vi')}.` : ''} Thị trường chung đang ở trạng thái ${st}.`;
  return `Composite score ${sfmt(S.score, 2, 'en')} (scale −1 to +1) from ${n} factors with data → ${verdictWord(S.verdict, 'en')} over ${HORIZON.en}, confidence ${S.confidence}%. Main scenario (${S.prob}%): ${scenario(key, S, I, 'en')}. ${sup.length ? `Main drivers: ${sup.join(' and ')}.` : ''}${opp ? ` Opposing risk: ${tagOf(key, F, opp.id, 'en')}.` : ''} The broad market state is ${st}.`;
}

/**
 * Change log vs earlier runs. prev = previous run record { at, verdict, prob, confidence, score, contribs: [{id, pts}],
 * vals: {id: val} }; hist = older runs (newest first) for the streak and the week-ago comparison.
 */
export function changeLog(key, S, F, now, prev, hist = [], lang = 'vi') {
  const vi = lang === 'vi', V = (k) => VERDICTS[k][lang];
  if (!prev) return vi ? `Bản nhận định đầu tiên của hệ thống cho ${ASSETS[key].name.vi} (${dmt(now)}); các lần cập nhật sau sẽ ghi lại thay đổi so với bản này.` : `First system outlook for ${ASSETS[key].name.en} (${dmt(now)}); later updates will log the changes against it.`;
  const parts = [];
  if (prev.verdict !== S.verdict) parts.push(vi ? `Đổi nhận định từ ${V(prev.verdict)} sang ${V(S.verdict)} so với bản ${dmt(prev.at)}` : `Call changed from ${V(prev.verdict)} to ${V(S.verdict)} since ${dmt(prev.at)}`);
  else {
    let since = prev.at; for (const h of hist) { if (h.verdict !== S.verdict) break; since = h.at; }
    parts.push(vi ? `Giữ nhận định ${V(S.verdict)} (từ ${dmt(since)})` : `${V(S.verdict)} call kept (since ${dmt(since)})`);
  }
  const dp = S.prob - prev.prob, dc = S.confidence - prev.confidence;
  parts.push(vi ? `xác suất kịch bản chính ${prev.prob}% → ${S.prob}% (${sfmt(dp, 0, 'vi')}), độ tự tin ${prev.confidence}% → ${S.confidence}% (${sfmt(dc, 0, 'vi')})` : `main-scenario probability ${prev.prob}% → ${S.prob}% (${sfmt(dp, 0, 'en')}), confidence ${prev.confidence}% → ${S.confidence}% (${sfmt(dc, 0, 'en')})`);
  const before = Object.fromEntries((prev.contribs || []).map((c) => [c.id, c.pts]));
  const moved = S.contribs.map((c) => ({ id: c.id, d: c.pts - (before[c.id] ?? 0), was: before[c.id], now: c.pts })).filter((x) => Math.abs(x.d) >= 0.02).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2);
  const newIds = S.contribs.filter((c) => before[c.id] == null).map((c) => c.id), lost = (prev.contribs || []).filter((c) => !F[c.id]).map((c) => c.id);
  let tail = '';
  if (moved.length) tail = (vi ? 'Thay đổi chính: ' : 'Main moves: ') + moved.map((x) => `${tagOf(key, F, x.id, lang)} (${vi ? 'đóng góp' : 'contribution'} ${x.was == null ? '—' : sfmt(x.was, 2, lang)} → ${sfmt(x.now, 2, lang)})`).join('; ') + '.';
  else tail = vi ? 'Các yếu tố thay đổi không đáng kể (mỗi yếu tố < 0,02 điểm).' : 'No factor moved materially (each < 0.02 pts).';
  if (newIds.length) tail += vi ? ` Thêm dữ liệu: ${newIds.length} yếu tố.` : ` New data: ${newIds.length} factor(s).`;
  if (lost.length) tail += vi ? ` Thiếu dữ liệu lần này: ${lost.length} yếu tố.` : ` Missing this time: ${lost.length} factor(s).`;
  const wk = hist.find((h) => now - h.at >= 6.5 * DAY);
  if (wk) tail += vi ? ` So với 1 tuần trước (${dmt(wk.at)}): ${V(wk.verdict)} ${wk.prob}% → ${V(S.verdict)} ${S.prob}%.` : ` Versus a week ago (${dmt(wk.at)}): ${V(wk.verdict)} ${wk.prob}% → ${V(S.verdict)} ${S.prob}%.`;
  return `${parts.join(vi ? '; ' : '; ')}. ${tail}`;
}

// ------------------------------------------------------------------------------------------------ one asset, full card
/**
 * Build the outlook card for one asset (both languages). prev/hist from the history store (newest first).
 * Returns null when there is too little data for a call.
 */
export function buildOutlook(key, F, I, { prev = null, hist = [], state = 'neutral', ev = null } = {}) {
  const S = scoreAsset(key, F); if (!S) return null;
  const A = ASSETS[key], now = I.now;
  const why = { vi: whyBullets(S, F, 'vi'), en: whyBullets(S, F, 'en') };
  const sources = [...new Set(S.contribs.map((c) => F[c.id].src))];
  return {
    v: 1, engine: ENGINE, asset: key, name: A.name, long: A.long, updated: new Date(now).toISOString(),
    horizon: HORIZON, verdict: { key: S.verdict, ...VERDICTS[S.verdict] }, state: { key: state, ...STATES[state] },
    score: S.score, prob: S.prob, confidence: S.confidence, coverage: S.coverage,
    headline: { vi: headline(key, S, F, 'vi'), en: headline(key, S, F, 'en'), by: 'rules' },
    summary: { vi: summary(key, S, F, I, state, 'vi'), en: summary(key, S, F, I, state, 'en'), by: 'rules' },
    scenario: { vi: scenario(key, S, I, 'vi'), en: scenario(key, S, I, 'en') },
    why: why.vi.map((b, i) => ({ id: b.id, pts: b.pts, against: b.against, vi: b.text, en: why.en[i].text, src: b.src, at: b.at })),
    wrong_if: (() => { const a = wrongIf(key, S, F, I, 'vi', ev), b = wrongIf(key, S, F, I, 'en', ev); return a.map((vi, i) => ({ vi, en: b[i] })); })(),
    sectors: sectors(key, F),
    changes: { vi: changeLog(key, S, F, now, prev, hist, 'vi'), en: changeLog(key, S, F, now, prev, hist, 'en') },
    factors: S.contribs.map((c) => ({ id: c.id, w: c.w, s: c.s, pts: c.pts, val: r(F[c.id].val, 6), at: F[c.id].at, src: F[c.id].src, vi: F[c.id].fact.vi, en: F[c.id].fact.en })),
    next_event: ev ? { title: ev.title, title_vi: ev.title_vi || ev.title, time: ev.time, forecast: ev.forecast || null, fed: !!ev.fed } : null,
    sources, disclaimer: DISCLAIMER,
    _score: S, // stripped before writing (history record)
  };
}
