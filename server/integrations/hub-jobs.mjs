// Starts the chart hub data jobs (server/lib/hub-runtime.mjs scheduler) from Jobs.start(): market (hub-market.mjs), news
// (hub-news.mjs), real estate (hub-bds.mjs), on-chain BTC/ETH series (hub-onchain.mjs), the live economic calendar (hub-econ.mjs),
// gold prices + the daily gold summary (hub-gold.mjs), the crypto Fear & Greed index (hub-sentiment.mjs), order-book depth history (hub-depth.mjs), the liquidation map (hub-liqmap.mjs) and the trade/liquidation collector (hub-collector.mjs). Output root: HUB_DATA_DIR, default <dir of
// DB_PATH>/data (production: /var/lib/backcomtrader/data, served by nginx at /data/). Env switches: HUB_DATA=off (all),
// HUB_COLLECTOR=off (collector only). Each module is optional: one that fails to load is logged and skipped.
import { dirname, isAbsolute, join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';

export function hubDataRoot(config) {
  const env = config.env || {};
  if (env.HUB_DATA_DIR) return env.HUB_DATA_DIR;
  return config.dbPath && config.dbPath !== ':memory:' && isAbsolute(config.dbPath) ? join(dirname(config.dbPath), 'data') : null;
}

/** Returns the running HubData (or null when disabled). Never throws. */
export function startHubData(app) {
  const env = app.config.env || {}, log = app.log;
  const root = hubDataRoot(app.config);
  if (env.HUB_DATA === 'off' || !root) { log.info?.(`[hub-data] disabled (${env.HUB_DATA === 'off' ? 'HUB_DATA=off' : 'no data root'})`); return null; }
  const hub = new HubData({ root, fetchImpl: app.fetchImpl, log, extra: { market: app.market || null, env, notifier: app.notifier || null, telegram: app.telegram || null } });
  (async () => {
    const jobs = [], services = [];
    for (const [file, pick] of [['./hub-market.mjs', 'jobs'], ['./hub-news.mjs', 'jobs'], ['./hub-bds.mjs', 'jobs'], ['./hub-onchain.mjs', 'jobs'], ['./hub-econ.mjs', 'jobs'], ['./hub-gold.mjs', 'jobs'], ['./hub-sentiment.mjs', 'jobs'], ['./hub-depth.mjs', 'jobs'], ['./hub-liqmap.mjs', 'jobs'], ['./hub-collector.mjs', 'service']]) {
      try {
        const m = await import(file);
        if (pick === 'jobs' && typeof m.jobs === 'function') jobs.push(...m.jobs());
        if (pick === 'service' && typeof m.service === 'function' && env.HUB_COLLECTOR !== 'off') services.push(m.service());
      } catch (e) { log.error?.(`[hub-data] ${file} not loaded: ${e.message}`); }
    }
    for (const j of jobs) hub.jobs.set(j.key, { ...j, timer: null, running: false, fails: 0, last: null });
    hub.services.push(...services);
    await hub.start();
    log.info?.(`[hub-data] root ${root}: ${jobs.length} jobs, ${services.length} services`);
  })().catch((e) => log.error?.(`[hub-data] start failed: ${e.message}`));
  return hub;
}
