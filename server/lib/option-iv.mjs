// Implied volatility for the free (Yahoo) US ETF option chains. Yahoo's own impliedVolatility field is unusable whenever a
// contract has no live bid/ask: outside the US session it returns placeholders (0.00001, 0.0078, 0.0156, 0.03125, 0.0625,
// 0.125, 0.25, 0.5, 1.0), which once made ATM IV read 3.1 % and removed every near-the-money put. So we solve our own:
//   1. a price per contract: the bid/ask mid while quotes are live, else the last trade (≤ MAX_AGE before the newest trade),
//      paired with the ETF price AT THE TIME OF THAT TRADE (5-minute bars), never with a later price
//   2. Black-Scholes (r = 0, the convention of gexModel) inverted for out-of-the-money contracts only
//   3. one smile per expiry: rolling weighted median over log-moneyness ÷ √T, linear in between, flat outside
// Calls and puts at one strike therefore share one IV, and a strike that did not trade still gets a sensible one.
const YEAR_MS = 365 * 86_400_000;
export const MAX_AGE = 5 * 86_400_000;
const erf = (x) => { const t = 1 / (1 + 0.5 * Math.abs(x)); const r = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : -r; };
const N = (x) => 0.5 * (1 + erf(x / Math.SQRT2));

export function bsPrice(S, K, T, sig, call) {
  const sq = sig * Math.sqrt(T), d1 = Math.log(S / K) / sq + sq / 2, d2 = d1 - sq;
  return call ? S * N(d1) - K * N(d2) : K * N(-d2) - S * N(-d1);
}
/** IV of a price (bisection on [1 %, 500 %]); null when the price is outside the no-arbitrage range. */
export function impliedVol(p, S, K, T, call) {
  if (!(p > 0) || !(S > 0) || !(K > 0) || !(T > 0)) return null;
  let lo = 0.01, hi = 5;
  if (p <= bsPrice(S, K, T, lo, call) || p >= bsPrice(S, K, T, hi, call)) return null;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (bsPrice(S, K, T, m, call) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** ETF price at ms from 5-minute bars [[startSec, close]]: the bar that contains ms, or the last one before it (≤ 20 min). */
export function priceAt(bars, ms) {
  let lo = 0, hi = (bars || []).length - 1, i = -1; const s = ms / 1000;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m][0] <= s) { i = m; lo = m + 1; } else hi = m - 1; }
  while (i >= 0 && !(bars[i][1] > 0)) i--;
  return i >= 0 && s - bars[i][0] <= 1200 ? bars[i][1] : null;
}
/** Rolling weighted median of points {x, iv, w} (sorted by x), window = 5 points. */
export function smooth(pts) {
  return pts.map((p, i) => {
    const w = pts.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a.iv - b.iv), half = w.reduce((s, q) => s + q.w, 0) / 2;
    let acc = 0; for (const q of w) { acc += q.w; if (acc >= half) return { x: p.x, iv: q.iv }; }
    return { x: p.x, iv: p.iv };
  });
}
export function ivAt(smile, x) {
  const n = smile.length; if (!n) return null;
  if (x <= smile[0].x) return smile[0].iv; if (x >= smile[n - 1].x) return smile[n - 1].iv;
  let i = 1; while (smile[i].x < x) i++;
  const a = smile[i - 1], b = smile[i]; return b.x > a.x ? a.iv + (b.iv - a.iv) * (x - a.x) / (b.x - a.x) : b.iv;
}
/** Forward of one expiry from put-call parity on live quotes (median over strikes ≤ 2 % away); null when it cannot be read. */
export function parityForward(contracts, S) {
  const by = new Map();
  for (const c of contracts) { if (!(c.bid > 0) || !(c.ask >= c.bid) || Math.abs(c.k / S - 1) > 0.02) continue; const o = by.get(c.k) || {}; o[c.call ? 'c' : 'p'] = (c.bid + c.ask) / 2; by.set(c.k, o); }
  const f = [...by].filter(([, o]) => o.c && o.p).map(([k, o]) => k + o.c - o.p).sort((a, b) => a - b);
  if (f.length < 3) return null; const m = f[f.length >> 1]; return Math.abs(m / S - 1) <= 0.015 ? m : null;
}
/**
 * One expiry → its smile. contracts: [{k, call, bid, ask, last, lastAt}] (lastAt in ms); ctx: {S, at, bars, exp, live}
 * S/at = the ETF price and its time (used for live quotes), bars = 5-minute bars for trades, exp = expiry in ms.
 */
export function expirySmile(contracts, { S, at, bars, exp, live, newest = at }) {
  const pts = [], F = (live && parityForward(contracts, S)) || S; let quoted = 0, traded = 0; // option quotes lag the ETF price ~15 min: parity gives the price they were made at
  for (const c of contracts) {
    let p = null, s = S, t = at, w = 1;
    if (live && c.bid > 0 && c.ask >= c.bid && (c.ask - c.bid) <= Math.max(0.1, 0.4 * (c.ask + c.bid) / 2)) { p = (c.bid + c.ask) / 2; s = F; w = 2; }
    else if (c.last >= 0.03 && c.lastAt > 0 && c.lastAt >= newest - MAX_AGE) { s = priceAt(bars, c.lastAt); if (!s) continue; p = c.last; t = c.lastAt; w = Math.exp(-(newest - c.lastAt) / 86_400_000); }
    if (p == null || (c.call ? c.k < s : c.k > s)) continue; // out of the money only
    const T = (exp - t) / YEAR_MS; if (T < 1 / 8760) continue; // less than an hour to expiry: a price says nothing about vol
    const iv = impliedVol(p, s, c.k, T, c.call); if (iv == null || iv < 0.02 || iv > 4) continue;
    if (w === 2) quoted++; else traded++;
    pts.push({ x: Math.log(c.k / s) / Math.sqrt(T), iv, w });
  }
  pts.sort((a, b) => a.x - b.x);
  return { smile: pts.length >= 5 ? smooth(pts) : [], quoted, traded };
}
/** ATM volatility from an expiry's smile. */
export const atmOf = (smile) => ivAt(smile, 0);
/**
 * Whole chain → model rows. expiries: [{exp, contracts:[{name, k, call, oi, volume, bid, ask, last, lastAt}]}].
 * Expiries whose own smile is too thin borrow the nearest usable one. Rows without open interest are dropped (they add no
 * gamma). Returns {rows:[{name, oi, iv (percent), exp, vol}], quoted, traded, smiles:Map(exp → atm)}.
 */
export function chainRows(expiries, { S, at, bars, live, size = 100 }) {
  const newest = Math.max(0, ...expiries.flatMap((e) => e.contracts.map((c) => c.lastAt || 0))) || at;
  const fit = expiries.map((e) => ({ e, ...expirySmile(e.contracts, { S, at, bars, live, exp: e.exp, newest }) }));
  const good = fit.filter((f) => f.smile.length), rows = [], atm = {};
  if (!good.length) return { rows, quoted: 0, traded: 0, atm };
  for (const f of fit) {
    const src = f.smile.length ? f : good.reduce((a, b) => (Math.abs(b.e.exp - f.e.exp) < Math.abs(a.e.exp - f.e.exp) ? b : a));
    atm[f.e.exp] = atmOf(src.smile);
    const T = Math.max(1 / 8760, (f.e.exp - at) / YEAR_MS), sq = Math.sqrt(T);
    for (const c of f.e.contracts) {
      if (!(c.oi > 0)) continue;
      rows.push({ name: c.name, oi: c.oi * size, vol: (c.volume || 0) * size, iv: ivAt(src.smile, Math.log(c.k / S) / sq) * 100, exp: f.e.exp });
    }
  }
  return { rows, quoted: fit.reduce((s, f) => s + f.quoted, 0), traded: fit.reduce((s, f) => s + f.traded, 0), atm };
}
