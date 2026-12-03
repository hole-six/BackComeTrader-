// verify-chart-sync — do our chart candles match the public source TradingView itself shows? (docs/research/chart-data/SYNC-AUDIT.md)
//
// Runs the shipped assets/js/pages/chart-core.js + chart-data.js in Node (tiny window/document shim, real network) and compares
// the LAST CLOSED candles they produce with the underlying public source fetched directly:
//   crypto   BINANCE:BTCUSDT / ETHUSDT (Binance spot klines) and HL:BTC (Hyperliquid candles) — must match EXACTLY (exit 1 if not)
//   session  XAUUSD / EURUSD (Hyperliquid xyz perps): same 1 h candles minus weekend bars; daily = 17:00 New York day
//   relay    /api/market (--api=https://backcomtrader.vn by default): FX:EURUSD daily vs Yahoo hourly folded on 17:00 NY,
//            US:AAPL daily vs Yahoo daily, VN:HPG daily vs VNDirect — reported as deltas (the relay caches for 15-60 s)
//   proxies  gold: our XAUUSD vs COMEX GC=F (Yahoo, 10 min late) and PAXG / XAUT tokens — the basis, in % (informational)
// --latency[=20]  also listens N seconds to the live sources and prints source-event → received lag per feed
//                 (Binance kline/aggTrade event time, Hyperliquid trade time, relay SSE tick time) — clock skew included.
// Usage (from the repo root or devtools/):  node devtools/verify-chart-sync.cjs [--api=https://backcomtrader.vn] [--latency=20]
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const API = arg('api', 'https://backcomtrader.vn');
const LAT = arg('latency', false);
const UA = 'Mozilla/5.0 (compatible; chart-sync-check/1.0)';

// ---------- load the shipped client code ----------
const realFetch = globalThis.fetch;
globalThis.window = globalThis;
globalThis.document = { hidden: false, documentElement: { lang: 'en' }, addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.fetch = (u, o) => realFetch(/^\//.test(u) ? API + u : u, Object.assign({}, o, { headers: Object.assign({ 'User-Agent': UA }, (o && o.headers) || {}) }));
window.BCChartCore = require(path.join(ROOT, 'assets/js/pages/chart-core.js'));
require(path.join(ROOT, 'assets/js/pages/chart-data.js'));
const D = window.BCChartData, C = window.BCChartCore;

const rows = []; let hardFail = 0;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
const pct = (a, b) => (b ? ((a - b) / b * 100) : NaN);
function rec(group, name, ok, info, hard) { rows.push({ group, name, ok, info }); if (!ok && hard) hardFail++; console.log(`${ok ? '✓' : hard ? '✗' : '·'} [${group}] ${name}${info ? ' — ' + info : ''}`); }
const getJ = async (u, o) => { const r = await realFetch(u, Object.assign({ headers: { 'User-Agent': UA } }, o)); if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); };
const hl = (body) => getJ('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json', 'User-Agent': UA }, body: JSON.stringify(body) });
const nowS = () => Date.now() / 1000;
const closedOnly = (bars, sec) => bars.filter((b) => b.time + sec <= nowS() - 2);
const same = (a, b) => a.time === b.time && ['open', 'high', 'low', 'close'].every((k) => a[k] === b[k]) && Math.abs(a.volume - b.volume) <= 1e-9 * Math.max(1, b.volume);

async function crypto() {
  for (const sym of ['BTCUSDT', 'ETHUSDT']) {
    for (const tf of ['1m', '5m', '1h', '4h', '1d', '1w']) {
      const ours = await D.getBars(sym, tf, { limit: 200 });
      const raw = await getJ(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${tf}&limit=200`).catch(() => getJ(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${tf}&limit=200`));
      const src = raw.map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
      const sec = D.tfSecOf(tf); const a = closedOnly(ours, sec).slice(-150), m = new Map(src.map((b) => [b.time, b]));
      const bad = a.filter((b) => !m.has(b.time) || !same(b, m.get(b.time)));
      rec('crypto', `BINANCE:${sym} ${tf} last ${a.length} closed candles = Binance spot klines`, a.length > 50 && !bad.length, bad.length ? `${bad.length} differ, first ${iso(bad[0].time)}` : `last ${iso(a[a.length - 1].time)} close ${a[a.length - 1].close}`, true);
    }
  }
  const f = D.feedOf(D.resolve('BTCUSDT'));
  rec('crypto', 'BTCUSDT feed is Binance SPOT (api.binance.com/api/v3 + stream.binance.com)', f.provider === 'binance' && D.providers.binance.label === 'Binance', f.srcLabel, true);
  for (const tf of ['15m', '1h', '1d']) {
    const ours = await D.getBars('HL:BTC', tf, { limit: 200 }).catch(() => null);
    if (!ours) { rec('crypto', `HL:BTC ${tf}`, false, 'HL universe not loaded (resolve HL:BTC needs loadUniverse)', false); continue; }
    const sec = D.tfSecOf(tf);
    const raw = (await hl({ type: 'candleSnapshot', req: { coin: 'BTC', interval: tf, startTime: (Math.floor(nowS()) - 210 * sec) * 1000, endTime: Date.now() } })).map((c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v }));
    const a = closedOnly(ours, sec).slice(-150), m = new Map(raw.map((b) => [b.time, b]));
    const bad = a.filter((b) => !m.has(b.time) || !same(b, m.get(b.time)));
    rec('crypto', `HL:BTC ${tf} (perp) = Hyperliquid candles`, a.length > 50 && !bad.length, bad.length ? `${bad.length} differ` : `label "${D.feedOf(D.resolve('HL:BTC')).srcLabel}"`, true);
  }
}

async function session() {
  for (const [sym, coin] of [['XAUUSD', 'xyz:GOLD'], ['EURUSD', 'xyz:EUR']]) {
    const ours = await D.getBars(sym, '1h', { limit: 500 });
    const raw = (await hl({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: Date.now() - 520 * 3600e3, endTime: Date.now() } })).map((c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v }));
    const a = closedOnly(ours, 3600), m = new Map(raw.map((b) => [b.time, b]));
    const bad = a.filter((b) => !m.has(b.time) || !same(b, m.get(b.time)));
    const weekend = raw.filter((b) => !C.marketLive('fx', b.time)).length, leaked = a.filter((b) => !C.marketLive('fx', b.time)).length;
    rec('session', `${sym} 1h = ${coin} candles, ${weekend} weekend bars dropped`, !bad.length && !leaked, bad.length ? `${bad.length} differ` : `src "${D.feedOf(D.resolve(sym)).srcLabel}"`, true);
    const d = await D.getBars(sym, '1d', { limit: 30 });
    const okLbl = d.every((b) => b.time % 86400 === 0 && ![0, 6].includes(new Date(b.time * 1000).getUTCDay()));
    // the last full session day rebuilt independently from the raw hours
    const last = d[d.length - 2]; const hrs = raw.filter((b) => C.marketLive('fx', b.time) && C.tradingDay(b.time, 'fx') === last.time);
    const exp = hrs.length ? { o: hrs[0].open, h: Math.max(...hrs.map((b) => b.high)), l: Math.min(...hrs.map((b) => b.low)), c: hrs[hrs.length - 1].close } : null;
    const match = exp && exp.o === last.open && exp.h === last.high && exp.l === last.low && exp.c === last.close;
    rec('session', `${sym} 1d bars are 17:00 New York days (no weekend days); ${iso(last.time).slice(0, 10)} = its 1 h bars`, okLbl && match, exp ? `O ${last.open} H ${last.high} L ${last.low} C ${last.close}` : 'no hours', true);
    const w = await D.getBars(sym, '1w', { limit: 10 });
    rec('session', `${sym} 1w bars start Monday (Sun 17:00 NY session)`, w.every((b) => new Date(b.time * 1000).getUTCDay() === 1), w.slice(-3).map((b) => iso(b.time).slice(0, 10)).join(', '), true);
  }
}

async function relay() {
  // FX daily: relay vs Yahoo hourly folded on the 17:00 NY day
  try {
    const ours = await D.getBars('FX:EURUSD', '1d', { limit: 20 }).catch(async () => { await D.loadUniverse(); return D.getBars('FX:EURUSD', '1d', { limit: 20 }); });
    const j = await getJ(`https://query1.finance.yahoo.com/v8/finance/chart/EURUSD%3DX?interval=60m&range=10d`);
    const r = j.chart.result[0]; const q = r.indicators.quote[0];
    const hrs = r.timestamp.map((t, i) => ({ time: t, open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i], volume: 0 })).filter((b) => b.close != null && C.marketLive('fx', b.time));
    const days = C.aggregateSession(hrs, '1d', 'fx');
    const cmp = closedOnly(ours, 86400).slice(-4).map((b) => { const y = days.find((x) => x.time === b.time); return y ? Math.max(...['open', 'high', 'low', 'close'].map((k) => Math.abs(pct(b[k], +(+y[k]).toPrecision(7))))) : NaN; });
    rec('relay', 'FX:EURUSD 1d (relay) vs Yahoo 1 h folded on 17:00 NY — max |Δ| % of the last 4 days', cmp.every((x) => x < 0.02), cmp.map((x) => isNaN(x) ? 'n/a' : x.toFixed(4) + '%').join(' '), false);
  } catch (e) { rec('relay', 'FX:EURUSD 1d', false, e.message, false); }
  for (const [id, url, map] of [
    ['US:AAPL', 'https://query1.finance.yahoo.com/v8/finance/chart/AAPL?interval=1d&range=1mo', (j) => { const r = j.chart.result[0], q = r.indicators.quote[0]; return r.timestamp.map((t, i) => ({ time: Math.floor((t + r.meta.gmtoffset) / 86400) * 86400, close: q.close[i] })); }],
    ['VN:HPG', `https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol=HPG&from=${Math.floor(nowS()) - 40 * 86400}&to=${Math.floor(nowS())}`, (j) => j.t.map((t, i) => ({ time: Math.floor(t / 86400) * 86400, close: +j.c[i] }))],
  ]) {
    try {
      await D.loadUniverse();
      const ours = await D.getBars(id, '1d', { limit: 30 });
      const src = map(await getJ(url)); const m = new Map(src.map((b) => [b.time, b.close]));
      const d = closedOnly(ours, 86400).slice(-10).map((b) => (m.has(b.time) ? Math.abs(pct(b.close, +(+m.get(b.time)).toPrecision(7))) : NaN));
      rec('relay', `${id} 1d closes vs ${new URL(url).host} — |Δ| % of the last 10 days`, d.every((x) => x < 0.01), d.map((x) => (isNaN(x) ? 'n/a' : x.toFixed(3))).join(' '), false);
    } catch (e) { rec('relay', id, false, e.message, false); }
  }
}

async function proxies() {
  try {
    const q = await D.getQuotes(['XAUUSD']);
    const g = await getJ('https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?interval=1m&range=1d').catch(() => null);
    const paxg = await getJ('https://api.binance.com/api/v3/ticker/price?symbol=PAXGUSDT');
    const xaut = await getJ('https://api.binance.com/api/v3/ticker/price?symbol=XAUTUSDT').catch(() => null);
    const x = q.XAUUSD && q.XAUUSD.last;
    const parts = [`XAUUSD (HL xyz:GOLD) ${x}`];
    if (g) parts.push(`GC=F ${g.chart.result[0].meta.regularMarketPrice} (${pct(x, g.chart.result[0].meta.regularMarketPrice).toFixed(2)}%, futures, 10 min late)`);
    parts.push(`PAXG ${+paxg.price} (${pct(x, +paxg.price).toFixed(2)}%)`);
    if (xaut) parts.push(`XAUT ${+xaut.price} (${pct(x, +xaut.price).toFixed(2)}%)`);
    rec('proxy', 'gold basis (our XAUUSD minus the other gold prices, %)', true, parts.join(' · '), false);
  } catch (e) { rec('proxy', 'gold basis', false, e.message, false); }
}

// ---------- latency: source event time -> received here (ms), per feed ----------
async function latency(sec) {
  const out = {};
  const add = (k, ms) => { (out[k] = out[k] || []).push(ms); };
  const ws1 = new WebSocket('wss://stream.binance.com:9443/stream?streams=btcusdt@kline_1m/btcusdt@aggTrade');
  ws1.onmessage = (e) => { const m = JSON.parse(e.data).data; if (m.e === 'kline') add('Binance kline_1m (E)', Date.now() - m.E); else add('Binance aggTrade (T)', Date.now() - m.T); };
  const ws2 = new WebSocket('wss://api.hyperliquid.xyz/ws');
  ws2.onopen = () => { ws2.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin: 'xyz:GOLD' } })); ws2.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin: 'BTC' } })); };
  const seen = new Set(); // the first message per coin is a snapshot of recent trades, not live ones
  ws2.onmessage = (e) => { const m = JSON.parse(e.data); if (m.channel !== 'trades' || !m.data.length) return; const c = m.data[0].coin; if (!seen.has(c)) { seen.add(c); return; } for (const t of m.data) add(`Hyperliquid trades ${t.coin}`, Date.now() - t.time); };
  const ac = new AbortController();
  (async () => {
    try {
      const r = await realFetch(API + '/api/market/stream?syms=FX:EURUSD,FX:USDJPY,FUT:GC,US:AAPL,VN:HPG,M:SPX', { signal: ac.signal });
      if (!r.ok) { add('relay SSE: HTTP ' + r.status, NaN); return; }
      const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value);
        let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = /^data: (.*)$/m.exec(ev); if (m) for (const k of JSON.parse(m[1])) add(`relay SSE ${k.s} (source time)`, Date.now() - k.t * 1000); }
      }
    } catch (e) { /* aborted */ }
  })();
  await new Promise((r) => setTimeout(r, sec * 1000));
  ws1.close(); ws2.close(); ac.abort();
  const med = (a) => { const s = a.filter((x) => !isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  for (const [k, a] of Object.entries(out)) rec('latency', k, true, `n=${a.length} median ${Math.round(med(a))} ms · p90 ${Math.round(a.filter((x) => !isNaN(x)).sort((x, y) => x - y)[Math.floor(a.length * 0.9)] || NaN)} ms`, false);
}

(async () => {
  await D.loadUniverse().catch(() => null);
  for (const [name, fn] of [['crypto', crypto], ['session', session], ['relay', relay], ['proxies', proxies]]) {
    try { await fn(); } catch (e) { rec(name, 'run', false, e.stack.split('\n').slice(0, 2).join(' '), name === 'crypto'); }
  }
  if (LAT) await latency(LAT === true ? 20 : +LAT);
  console.log(`\n${rows.filter((r) => r.ok).length}/${rows.length} ok · hard failures (crypto/session must match exactly): ${hardFail}`);
  process.exit(hardFail ? 1 : 0);
})();
