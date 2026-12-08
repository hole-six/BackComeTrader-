// Public market-data relay for the chart (no session, GET only, no secrets):
//   GET /api/market/symbols                       catalog rows [id, name, exchange, category(, extra)]
//   GET /api/market/sources                       {oanda: {on, env, syms: [ids served by OANDA], extra: [OA:* rows]},
//                                                  spot: {src: 'swissquote', syms}} — which feed the chart should pick (60 s cache)
//   GET /api/market/bars?sym=VN:HPG&tf=5m&limit=1000[&to=<unix s>]   -> {sym, tf, bars:[{t,o,h,l,c,v}], note?, src?}
//       tf: 1m 5m 15m 30m 1h 1d, plus 4h 1w for OANDA-served symbols (lib/market/oanda.mjs)
//   GET /api/market/candles?src=hl|bn&ref=xyz:GOLD&tf=5m&limit=1000 -> {at, bars:[[t,o,h,l,c,v]]} cached Hyperliquid /
//       Binance candles for a chart's first page (lib/market/candles.mjs)
//   GET /api/market/quotes?syms=VN:HPG,US:AAPL    -> {<id>: {last, prev, chgPct, t}}
//   GET /api/market/stream?syms=VN:HPG,FX:EURUSD  -> text/event-stream; each message is a JSON array of ticks
//       {s, p, t, pc} (lib/market/stream.mjs: server polls only watched symbols, 1-3 s, while their market is open).
//       Heartbeat comment every 20 s (nginx proxy_read_timeout is 60 s); X-Accel-Buffering: no; ≤ 4 streams per IP.
// Symbols must match SYM_RE and be in the catalog, so no request parameter reaches an upstream URL unchecked.
// Per-IP limit on top of the global /api limiter: 240 requests/min (a 16-pane layout polling every 20 s uses ~50).
import { ok, fail, sendJson } from '../lib/http.mjs';
import { Market, SYM_RE, TFS, UpstreamError } from '../lib/market/index.mjs';
import { MarketStream } from '../lib/market/stream.mjs';
import { Oanda } from '../lib/market/oanda.mjs';
import { CandleCache } from '../lib/market/candles.mjs';

const PER_MIN = 240;
const STREAM_MAX_SYMS = 60;
// many VN users share one public IP (carrier-grade NAT, offices): keep the per-IP cap generous; STREAM_TOTAL bounds the server
export const STREAM_PER_IP = 40;
const STREAM_TOTAL = 400;

export function registerMarketRoutes(route, app) {
  // OANDA (optional; OANDA_API_TOKEN + OANDA_ACCOUNT_ID): the token stays here, browsers only talk to /api/market/*
  const oc = app.config?.oanda;
  if (!app.oanda && oc?.configured) { app.oanda = new Oanda({ ...oc, fetchImpl: app.fetchImpl, now: app.now, log: app.log }); app.oanda.start(); }
  const market = app.market || (app.market = new Market({ db: app.db, fetchImpl: app.fetchImpl, now: app.now, log: app.log, oanda: app.oanda }));
  if (app.oanda && !market.oanda) market.oanda = app.oanda;
  const stream = app.marketStream || (app.marketStream = new MarketStream(market, { now: app.now, log: app.log }));
  const streamsByIp = new Map();
  const sweeper = setInterval(() => market.sweep(), 10 * 60_000);
  sweeper.unref?.();

  const limited = (ctx) => {
    const g = app.limiter.hit('mkt:' + ctx.ip, PER_MIN, 60_000);
    if (g.allowed) return false;
    fail(ctx.res, 429, 'too_many_requests', null, { retry_after: g.retryAfter }, { 'Retry-After': String(g.retryAfter) });
    return true;
  };
  const upstreamFail = (ctx, e) => {
    if (e instanceof UpstreamError && e.status === 404) return fail(ctx.res, 404, 'unknown_symbol');
    app.log.warn?.('[market]', e.message);
    return fail(ctx.res, 502, 'upstream_unavailable');
  };

  route('GET', '/api/market/symbols', (ctx) => {
    if (limited(ctx)) return;
    sendJson(ctx.res, 200, { success: true, message: null, data: market.catalog() }, { 'Cache-Control': 'public, max-age=86400' });
  });

  route('GET', '/api/market/sources', (ctx) => {
    if (limited(ctx)) return;
    sendJson(ctx.res, 200, { success: true, message: null, data: market.sources() }, { 'Cache-Control': 'public, max-age=60' });
  });

  route('GET', '/api/market/bars', async (ctx) => {
    if (limited(ctx)) return;
    const q = ctx.url.searchParams;
    const sym = String(q.get('sym') || '');
    const tf = String(q.get('tf') || '');
    if (!SYM_RE.test(sym)) return fail(ctx.res, 400, 'bad_symbol');
    if (!market.symbol(sym)) return fail(ctx.res, 404, 'unknown_symbol');
    if (!Object.hasOwn(TFS, tf) || !market.tfAllowed(market.symbol(sym), tf)) return fail(ctx.res, 400, 'bad_timeframe', null, { allowed: Object.keys(TFS).filter((k) => market.tfAllowed(market.symbol(sym), k)) });
    const limit = q.has('limit') ? Number(q.get('limit')) : 500;
    if (!Number.isInteger(limit) || limit < 1 || limit > 5000) return fail(ctx.res, 400, 'bad_limit');
    let to = null;
    if (q.has('to') && q.get('to') !== '') {
      to = Number(q.get('to'));
      const nowS = app.now() / 1000;
      if (!Number.isInteger(to) || to < 946684800 || to > nowS + 2 * 86400) return fail(ctx.res, 400, 'bad_to');
    }
    try {
      const data = await market.bars(sym, tf, { limit, to });
      const hist = to && to < app.now() / 1000 - TFS[tf];
      sendJson(ctx.res, 200, { success: true, message: null, data }, { 'Cache-Control': hist ? 'public, max-age=3600' : 'public, max-age=10' });
    } catch (e) { upstreamFail(ctx, e); }
  });

  const candles = app.candles || (app.candles = new CandleCache({ fetchImpl: app.fetchImpl, now: app.now, log: app.log }));
  candles.start();
  route('GET', '/api/market/candles', async (ctx) => {
    if (limited(ctx)) return;
    const q = ctx.url.searchParams;
    const src = String(q.get('src') || ''), ref = String(q.get('ref') || ''), tf = String(q.get('tf') || '');
    const limit = Number(q.get('limit') || 1000);
    if (!candles.valid(src, ref, tf) || !Number.isInteger(limit) || limit < 1 || limit > 1500) return fail(ctx.res, 400, 'bad_request');
    try {
      sendJson(ctx.res, 200, { success: true, message: null, data: await candles.get(src, ref, tf, limit) }, { 'Cache-Control': 'public, max-age=2' });
    } catch (e) { upstreamFail(ctx, e); }
  });

  route('GET', '/api/market/stream', (ctx) => {
    if (limited(ctx)) return;
    const ids = [...new Set(String(ctx.url.searchParams.get('syms') || '').split(',').map((s) => s.trim()).filter(Boolean))];
    if (!ids.length || ids.length > STREAM_MAX_SYMS) return fail(ctx.res, 400, 'bad_symbols');
    if (ids.some((s) => !SYM_RE.test(s))) return fail(ctx.res, 400, 'bad_symbol');
    const known = ids.filter((s) => market.symbol(s));
    if (!known.length) return fail(ctx.res, 404, 'unknown_symbol');
    const mine = streamsByIp.get(ctx.ip) || 0;
    if (mine >= STREAM_PER_IP || stream.clients.size >= STREAM_TOTAL) return fail(ctx.res, 429, 'too_many_streams', null, { retry_after: 30 }, { 'Retry-After': '30' });
    streamsByIp.set(ctx.ip, mine + 1);
    const res = ctx.res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
    const NL2 = '\n\n';
    res.write('retry: 3000' + NL2);
    let done = false;
    let unsub = null;
    const hb = setInterval(() => { if (!done) res.write(': hb' + NL2); }, 20_000);
    hb.unref?.();
    const end = () => {
      if (done) return; done = true;
      clearInterval(hb); unsub?.();
      const n = (streamsByIp.get(ctx.ip) || 1) - 1; if (n > 0) streamsByIp.set(ctx.ip, n); else streamsByIp.delete(ctx.ip);
      try { res.end(); } catch { /* closed */ }
    };
    unsub = stream.subscribe(known, (ticks) => { if (!done) res.write('data: ' + JSON.stringify(ticks) + NL2); }, end); // end: server shutdown
    ctx.req.on('close', end);
    res.on('error', end);
  });

  route('GET', '/api/market/quotes', async (ctx) => {
    if (limited(ctx)) return;
    const ids = [...new Set(String(ctx.url.searchParams.get('syms') || '').split(',').map((s) => s.trim()).filter(Boolean))];
    if (!ids.length || ids.length > 40) return fail(ctx.res, 400, 'bad_symbols');
    if (ids.some((s) => !SYM_RE.test(s))) return fail(ctx.res, 400, 'bad_symbol');
    const known = ids.filter((s) => market.symbol(s));
    try {
      const data = await market.quotes(known);
      if (known.length && !Object.keys(data).length) return fail(ctx.res, 502, 'upstream_unavailable');
      ok(ctx.res, data);
    } catch (e) { upstreamFail(ctx, e); }
  });
}
