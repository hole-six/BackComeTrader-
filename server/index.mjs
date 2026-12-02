#!/usr/bin/env node
// BackComTrader API entry point. `node server/index.mjs` (systemd: backcomtrader-api.service).
import { loadConfig } from './lib/config.mjs';
import { createApp, VERSION } from './app.mjs';

const config = loadConfig();
const app = createApp({ config });

app.mailer.start();
if (config.jobs) app.jobs.start();
app.server.listen(config.port, config.host, () => {
  const ok = (b) => (b ? 'configured' : 'NOT CONFIGURED (503)');
  console.log(`[api] BackComTrader API v${VERSION} on http://${config.host}:${config.port}`);
  console.log(`[api] origin ${config.appOrigin} | env ${config.envFile} (${config.envFileStatus}) | db ${config.dbPath}`);
  console.log(`[api] google: ${ok(config.google.configured)} | mail: ${ok(app.mailer.configured)} | admins: ${config.adminEmails.length} | root: ${config.rootAdminEmail || 'none'} | jobs: ${config.jobs ? 'on' : 'off'}`);
  if (config.staticDir) console.log(`[api] dev static files from ${config.staticDir}`);
});

let closing = false;
async function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`[api] ${sig}: shutting down`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  try { await app.close(); } catch (e) { console.error(e); }
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
