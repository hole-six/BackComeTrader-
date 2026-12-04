// Chart hub data jobs (Analysis tab files + Training/Quant replay cache). Contract: src/api/hub.md.
//
//   job            cadence                                   writes (under HUB_DATA_DIR, served at /data/)
//   index_pe       daily after 19:20 ICT                     analysis/index-pe/summary.json + <key>.json
//   macro          daily after 06:30 ICT                     analysis/macro.json
//   crypto         hourly                                    analysis/crypto.json
//   us_fund        daily after 02:00 ICT, ≤500 due companies  private cache us-fund/<SYM>.json + analysis/us/<SYM>.json (all ~2,450 every ~5 days)
//   us_stocks      daily after 06:00 ICT (US close + EOD)    analysis/us-stocks.json + us-index.json
//   vn_prices      90 s in VN hours, 30 min outside          analysis/vn-prices.json
//   vn_tick        15 s, Mon–Fri 09:00–15:05 ICT only        analysis/vn-tick.json
//   vn_ohlc        daily after 15:30 ICT                     analysis/vn-ohlc/<SYM>.json
//   vn_fund        every 6 h, ≤400 due symbols, ≤1 req/s private cache vn-fund/<SYM>.json + analysis/vn/<SYM>.json
//   vn_stocks      every 2 h (no per-symbol calls)           analysis/vn-stocks.json
//   vn_news        every 30 min (round-robin, ≤1 req/s)      analysis/vn-news/<SYM>.json
//   vn_events      hourly                                    news/vn-events.json
//   outlook        checks every 5 min; runs after 08:00 + 15:30 ICT and after high-impact US releases   analysis/outlook/<asset>.json + index.json (+ outlook.db)
//   replay_sync    every 6 h                                <HUB_REPLAY_DIR>/<KEY>/<yyyy-mm>.json (private, served by /api/hub/replay/bars)
// Jobs marked heavy (large upstream payloads) never run at the same time, to keep the service under its memory cap.
// Started from index.mjs when JOBS is on and HUB_DATA is not "off". Job modules load lazily, so a broken module only
// fails its own job.
import { join, dirname } from 'node:path';
import { DataStore, dataDirs } from './store.mjs';
import { Net } from './net.mjs';
import { Replay } from './replay.mjs';
import { Scheduler, every, dailyAfterIct, vnHours } from './scheduler.mjs';

const H = 3_600_000, M = 60_000;
const lazy = (file, fn) => async (ctx) => (await import(file))[fn](ctx);

export function hubJobs() {
  return [
    { key: 'index_pe', due: dailyAfterIct(19, 20), heavy: true, run: lazy('./index-pe.mjs', 'build'), timeoutMs: 10 * M, retryMs: 30 * M },
    { key: 'macro', due: dailyAfterIct(6, 30), run: lazy('./macro.mjs', 'build'), timeoutMs: 5 * M, retryMs: 30 * M },
    { key: 'crypto', due: every(H), run: lazy('./crypto.mjs', 'build'), timeoutMs: 5 * M, retryMs: 15 * M },
    { key: 'us_fund', due: dailyAfterIct(2, 0), heavy: true, run: lazy('./us-stocks.mjs', 'buildFundamentals'), timeoutMs: 95 * M, retryMs: 2 * H },
    { key: 'us_stocks', due: dailyAfterIct(6, 0), heavy: true, run: lazy('./us-stocks.mjs', 'build'), timeoutMs: 15 * M, retryMs: 30 * M },
    { key: 'vn_prices', due: (t, lastOk, lastStart) => !lastStart || t - lastStart >= (vnHours(t) ? 90_000 : 30 * M), run: lazy('./vn-prices.mjs', 'buildPrices'), timeoutMs: 60_000, retryMs: 90_000 },
    { key: 'vn_tick', due: (t, lastOk, lastStart) => vnHours(t) && (!lastStart || t - lastStart >= 15_000), run: lazy('./vn-prices.mjs', 'buildTick'), timeoutMs: 30_000, retryMs: 15_000 },
    { key: 'vn_ohlc', due: dailyAfterIct(15, 30), run: lazy('./vn-prices.mjs', 'buildOhlc'), timeoutMs: 60 * M, retryMs: H },
    { key: 'vn_fund', due: every(6 * H), heavy: true, run: lazy('./vn-fundamentals.mjs', 'buildFundamentals'), timeoutMs: 40 * M, retryMs: 2 * H },
    { key: 'vn_stocks', due: every(2 * H), run: lazy('./vn-fundamentals.mjs', 'build'), timeoutMs: 10 * M, retryMs: 30 * M },
    { key: 'vn_news', due: every(30 * M), run: lazy('./vn-fundamentals.mjs', 'buildNews'), timeoutMs: 10 * M, retryMs: 30 * M },
    { key: 'vn_events', due: every(H), run: lazy('./vn-fundamentals.mjs', 'buildEvents'), timeoutMs: 5 * M, retryMs: 30 * M },
    { key: 'outlook', due: every(5 * M), run: lazy('./outlook.mjs', 'build'), timeoutMs: 10 * M, retryMs: 10 * M },
    { key: 'replay_sync', due: every(6 * H), run: (ctx) => ctx.replay.syncAll(), timeoutMs: 20 * M, retryMs: H },
  ];
}

/** Build the hub data context + scheduler for an app (createApp). Nothing runs until start(). */
export function createHubData(app) {
  const dirs = dataDirs(app.config);
  const log = app.log || console;
  const replay = new Replay({ market: app.market, dir: dirs.replay, now: app.now, log });
  const ctx = {
    store: new DataStore({ dir: dirs.data, log }),
    cache: new DataStore({ dir: join(dirname(dirs.replay), 'hubcache'), log }),
    net: new Net({ fetchImpl: app.fetchImpl }),
    market: app.market,
    replay,
    now: app.now,
    log,
    env: app.config.env || {},
  };
  const scheduler = new Scheduler({ jobs: hubJobs(), ctx, now: app.now, log });
  return {
    dirs, ctx, replay, scheduler,
    start() { if (String(ctx.env.HUB_DATA || '').toLowerCase() !== 'off') scheduler.start(); },
    stop() { scheduler.stop(); },
    run: (key) => scheduler.run(key),
    status: () => scheduler.status(),
  };
}
