// Server-side bars for the chart hub alert engine (server/lib/hub-alerts.mjs), keyed by the CHART symbol id, plus the
// indicator math the indicator alerts need. Sources are the ones the chart itself uses (public, keyless):
//   bn   Binance spot klines       <BASE>USDT                     api.binance.com (data-api.binance.vision fallback)
//   hl   Hyperliquid candleSnapshot HL:<COIN>, xyz:<X> (HIP-3)     api.hyperliquid.xyz/info
//   mkt  our /api/market relay      VN:, US:, FUT:, FX:, M:         server/lib/market (VNDirect / Yahoo, cached)
// Bars are normalised to {t (open, unix s), o, h, l, c, v}, ascending. Ratio symbols (R:A,B) are not alertable.

// Built-in chart ids (assets/js/pages/chart-data.js SYMBOLS) that are not "<BASE>USDT" on Binance.
const HL_XYZ = {
  XAUUSD: 'xyz:GOLD', XAGUSD: 'xyz:SILVER', WTI: 'xyz:CL', BRENT: 'xyz:BRENTOIL', COPPER: 'xyz:COPPER', NATGAS: 'xyz:NATGAS',
  EURUSD: 'xyz:EUR', GBPUSD: 'xyz:GBP', USDJPY: 'xyz:JPY', US500: 'xyz:SP500', NAS100: 'xyz:XYZ100', JP225: 'xyz:JP225', KR200: 'xyz:KR200',
  AAPL: 'xyz:AAPL', NVDA: 'xyz:NVDA', TSLA: 'xyz:TSLA', MSFT: 'xyz:MSFT', AMZN: 'xyz:AMZN', GOOGL: 'xyz:GOOGL', META: 'xyz:META',
};
const MKT_FX = { AUDUSD: 1, USDCAD: 1, USDCHF: 1, NZDUSD: 1, EURJPY: 1 };
const FALLBACK = { XAUUSD: { src: 'bn', ref: 'PAXGUSDT' } };
export const TF_SEC = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '12h': 43200, '1d': 86400, '1w': 604800 };
const BN = ['https://api.binance.com/api/v3', 'https://data-api.binance.vision/api/v3'];
const HL = 'https://api.hyperliquid.xyz/info';
// relay timeframes: aggregate the others from these
const MKT_BASE = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '1h', '4h': '1h', '12h': '1h', '1d': '1d', '1w': '1d' };

/** Chart symbol id -> {src, ref} or null (not alertable / unknown). `market` = the Market relay (catalog check). */
export function resolveKey(id, market = null) {
  id = String(id || '').trim();
  if (!id || id.length > 40 || /^R:/i.test(id)) return null;
  if (HL_XYZ[id]) return { src: 'hl', ref: HL_XYZ[id] };
  if (MKT_FX[id]) return { src: 'mkt', ref: 'FX:' + id };
  const m = /^(HL|VN|US|FUT|FX|M):([A-Za-z0-9._^=&-]{1,24})$/.exec(id);
  if (m) {
    if (m[1] === 'HL') return /^[A-Za-z0-9]{1,20}$/.test(m[2]) ? { src: 'hl', ref: m[2] } : null;
    if (market && !market.symbol(id)) return null;
    return { src: 'mkt', ref: id };
  }
  if (/^[A-Z0-9]{2,20}USDT$/.test(id)) return { src: 'bn', ref: id };
  return null;
}

export function aggregate(bars, sec) {
  const out = [];
  for (const b of bars) {
    const t = sec === 604800 ? b.t - ((Math.floor(b.t / 86400) + 3) % 7) * 86400 : Math.floor(b.t / sec) * sec; // weeks start Monday
    const last = out[out.length - 1];
    if (last && last.t === t) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.v += b.v; }
    else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
  }
  return out;
}

export class Feeds {
  constructor({ fetchImpl = globalThis.fetch, now = Date.now, market = null, log = console, timeoutMs = 8000 } = {}) {
    Object.assign(this, { fetchImpl, now, market, log, timeoutMs });
    this.cache = new Map(); // key -> {exp, p}
  }

  async json(url, init) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const r = await this.fetchImpl(url, { ...init, signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'BackComTrader-alerts/1.0', ...(init?.headers || {}) } });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${new URL(url).host}`), { status: r.status });
      return await r.json();
    } finally { clearTimeout(tm); }
  }

  async bnKlines(ref, tf, limit) {
    let err;
    for (const base of BN) {
      try {
        const rows = await this.json(`${base}/klines?symbol=${encodeURIComponent(ref)}&interval=${tf}&limit=${limit}`);
        return rows.map((k) => ({ t: Math.floor(k[0] / 1000), o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
      } catch (e) { err = e; if (e.status === 400) break; }
    }
    throw err;
  }

  async hlCandles(ref, tf, limit) {
    const sec = TF_SEC[tf];
    const end = this.now();
    const rows = await this.json(HL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: ref, interval: tf, startTime: end - (limit + 2) * sec * 1000, endTime: end } }) });
    return (rows || []).map((x) => ({ t: Math.floor(x.t / 1000), o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).slice(-limit);
  }

  async mktBars(ref, tf, limit) {
    if (!this.market) throw new Error('market relay not available');
    const base = MKT_BASE[tf];
    const mult = TF_SEC[tf] / TF_SEC[base];
    const { bars } = await this.market.bars(ref, base, { limit: Math.min(5000, Math.ceil(limit * mult) + mult) });
    const norm = bars.map((b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0 }));
    return (mult > 1 ? aggregate(norm, TF_SEC[tf]) : norm).slice(-limit);
  }

  /** Ascending bars (the last one may still be forming). Cached ~15 s (1m) / a quarter of the bar (others). */
  async bars(id, tf, limit = 300) {
    const k = resolveKey(id, this.market);
    if (!k || !TF_SEC[tf]) throw new Error(`not alertable: ${id}`);
    const ck = `${id}|${tf}|${limit}`;
    const hit = this.cache.get(ck);
    const t = this.now();
    if (hit && hit.exp > t) return hit.p;
    const fetchOne = (s) => (s.src === 'bn' ? this.bnKlines(s.ref, tf, limit) : s.src === 'hl' ? this.hlCandles(s.ref, tf, limit) : this.mktBars(s.ref, tf, limit));
    const p = fetchOne(k).catch((e) => (FALLBACK[id] ? fetchOne(FALLBACK[id]) : Promise.reject(e)));
    this.cache.set(ck, { exp: t + (tf === '1m' ? 15_000 : Math.min(120_000, TF_SEC[tf] * 250)), p });
    p.catch(() => this.cache.delete(ck));
    if (this.cache.size > 2000) for (const [key, v] of this.cache) if (v.exp < t) this.cache.delete(key);
    return p;
  }

  /** {last, hi, lo, t} over the 1m bars that closed or traded after `sinceSec` (hi/lo catch wicks between two passes). */
  async price(id, sinceSec) {
    const bars = await this.bars(id, '1m', 5);
    if (!bars.length) throw new Error(`no bars for ${id}`);
    const recent = bars.filter((b) => b.t + 60 > sinceSec);
    const use = recent.length ? recent : bars.slice(-1);
    return { last: bars[bars.length - 1].c, hi: Math.max(...use.map((b) => b.h)), lo: Math.min(...use.map((b) => b.l)), t: bars[bars.length - 1].t };
  }
}

// ------------------------------------------------------------------------------------------------ indicator math
export function ema(v, n) {
  // seeded with the SMA of the first n values; leading nulls (MACD line before the slow EMA exists) are skipped
  const k = 2 / (n + 1); const out = new Array(v.length).fill(null); let e = null, s = 0, cnt = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i]; if (x == null) continue;
    if (e == null) { s += x; cnt++; if (cnt === n) { e = s / n; out[i] = e; } continue; }
    e = x * k + e * (1 - k); out[i] = e;
  }
  return out;
}
export function sma(v, n) {
  const out = new Array(v.length).fill(null); let s = 0;
  for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
export function wma(v, n) {
  const out = new Array(v.length).fill(null); const den = n * (n + 1) / 2;
  for (let i = n - 1; i < v.length; i++) {
    let s = 0, ok = true;
    for (let j = 0; j < n; j++) { const x = v[i - j]; if (x == null) { ok = false; break; } s += x * (n - j); }
    if (ok) out[i] = s / den;
  }
  return out;
}
/** Wilder RSI. */
export function rsi(c, n) {
  const out = new Array(c.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1]; const up = d > 0 ? d : 0, dn = d < 0 ? -d : 0;
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return out;
}
export function atr(bars, n) {
  const out = new Array(bars.length).fill(null); let a = null, s = 0;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], pc = bars[i - 1].c; const tr = Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    if (i <= n) { s += tr; if (i === n) { a = s / n; out[i] = a; } } else { a = (a * (n - 1) + tr) / n; out[i] = a; }
  }
  return out;
}
function stdev(v, n) {
  const out = new Array(v.length).fill(null);
  for (let i = n - 1; i < v.length; i++) { let m = 0; for (let j = i - n + 1; j <= i; j++) m += v[j]; m /= n; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (v[j] - m) ** 2; out[i] = Math.sqrt(s / n); }
  return out;
}

export const IND_DEFAULTS = {
  rsi_level: { len: 14, level: 30 }, rsi_wma: { len: 14, wma: 45 }, price_ema: { len: 34 }, ema_ema: { fast: 34, slow: 89 },
  macd_signal: { fast: 12, slow: 26, signal: 9 }, price_band: { len: 20, mult: 2, type: 'bb' },
};

/** Defaults merged with the rule's params; every numeric param must be > 0 and sane. */
export function indParams(kind, params) {
  const d = IND_DEFAULTS[kind]; if (!d) return null;
  const p = { ...d };
  for (const [k, v] of Object.entries(params || {})) {
    if (!(k in d)) continue;
    if (k === 'type') { if (v === 'bb' || v === 'kc') p.type = v; continue; }
    const n = Number(v); if (Number.isFinite(n) && n > 0 && n <= 1000) p[k] = k === 'mult' || k === 'level' ? n : Math.round(n);
  }
  if (kind === 'rsi_level' && p.level >= 100) p.level = d.level;
  return p;
}

/**
 * Evaluate one indicator rule on CLOSED bars (the caller drops the forming bar). Returns the crossing on the last bar:
 * {dir: 'up'|'down', text} or null. "up" = the first series crosses above the second (price leaves the band upward).
 */
export function indicatorCross(kind, params, bars) {
  const p = indParams(kind, params); if (!p || bars.length < 3) return null;
  const c = bars.map((b) => b.c);
  let a, b;
  if (kind === 'rsi_level') { a = rsi(c, p.len); b = c.map(() => p.level); }
  else if (kind === 'rsi_wma') { a = rsi(c, p.len); b = wma(a, p.wma); }
  else if (kind === 'price_ema') { a = c; b = ema(c, p.len); }
  else if (kind === 'ema_ema') { a = ema(c, p.fast); b = ema(c, p.slow); }
  else if (kind === 'macd_signal') { const f = ema(c, p.fast), s = ema(c, p.slow); a = c.map((_, i) => (f[i] == null || s[i] == null ? null : f[i] - s[i])); b = ema(a, p.signal); }
  else if (kind === 'price_band') {
    const mid = p.type === 'kc' ? ema(c, p.len) : sma(c, p.len);
    const w = p.type === 'kc' ? atr(bars, p.len).map((x) => (x == null ? null : x * p.mult)) : stdev(c, p.len).map((x) => (x == null ? null : x * p.mult));
    const i = c.length - 1, j = i - 1;
    if ([mid[i], mid[j], w[i], w[j]].some((x) => x == null)) return null;
    const up0 = mid[j] + w[j], up1 = mid[i] + w[i], lo0 = mid[j] - w[j], lo1 = mid[i] - w[i];
    if (c[j] <= up0 && c[i] > up1) return { dir: 'up', value: c[i], ref: up1 };
    if (c[j] >= lo0 && c[i] < lo1) return { dir: 'down', value: c[i], ref: lo1 };
    return null;
  } else return null;
  const i = c.length - 1, j = i - 1;
  if ([a[i], a[j], b[i], b[j]].some((x) => x == null)) return null;
  const eps = 1e-9 * Math.max(1, Math.abs(b[j])); // two series that converged to the same value count as touching
  if (a[j] <= b[j] + eps && a[i] > b[i]) return { dir: 'up', value: a[i], ref: b[i] };
  if (a[j] >= b[j] - eps && a[i] < b[i]) return { dir: 'down', value: a[i], ref: b[i] };
  return null;
}

/** Human label: "RSI(14) cắt xuống 30", "EMA34 cắt lên EMA89", "Giá đóng ngoài dải Bollinger(20)" … */
export function indText(kind, params, dir, lang = 'vi') {
  const p = indParams(kind, params) || {};
  const vi = lang !== 'en';
  const x = dir === 'up' ? (vi ? 'cắt lên' : 'crosses above') : (vi ? 'cắt xuống' : 'crosses below');
  switch (kind) {
    case 'rsi_level': return `RSI(${p.len}) ${x} ${p.level}`;
    case 'rsi_wma': return `RSI(${p.len}) ${x} WMA(${p.wma})`;
    case 'price_ema': return `${vi ? 'Giá' : 'Price'} ${x} EMA${p.len}`;
    case 'ema_ema': return `EMA${p.fast} ${x} EMA${p.slow}`;
    case 'macd_signal': return `MACD(${p.fast},${p.slow}) ${x} signal(${p.signal})`;
    case 'price_band': return `${vi ? 'Giá đóng ngoài dải' : 'Close outside'} ${p.type === 'kc' ? 'Keltner' : 'Bollinger'}(${p.len}) ${dir === 'up' ? '↑' : '↓'}`;
    default: return kind;
  }
}
