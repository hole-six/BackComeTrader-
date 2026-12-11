#!/usr/bin/env node
// BackComTrader API entry point. `node server/index.mjs` (systemd: backcomtrader-api.service).
import net from 'node:net';
import dns from 'node:dns';
import { loadConfig } from './lib/config.mjs';

// The VPS has no IPv6 route and api.telegram.org answers slowly from VN: Node's happy-eyeballs 250 ms per-address
// timeout then fails with ETIMEDOUT. Connect over IPv4 only, without the per-address cutoff.
net.setDefaultAutoSelectFamily(false);
dns.setDefaultResultOrder('ipv4first');
import { createApp, VERSION } from './app.mjs';
import { UPDATES } from './lib/telegram-bot.mjs';

const config = loadConfig();
const app = createApp({ config });

app.mailer.start();
if (config.jobs) app.jobs.start();
if (config.jobs) app.hubdata.start(); // chart hub data files (HUB_DATA=off disables)
if (config.telegram.mode === 'polling') app.bot.startPolling(); // dev fallback: no public webhook URL needed
// webhook mode: ask Telegram again when the bot needs more update kinds (e.g. chat_member for the group welcome)
else if (app.telegram.webhookConfigured && app.bot.meta('webhook_updates') !== UPDATES.join(',')) {
  // only when Telegram already delivers to this server (a dev copy with the same secret never takes the webhook over)
  app.bot.webhookInfo().then((w) => (w.matches ? app.bot.setWebhook().then(() => console.log('[telegram] webhook updated:', UPDATES.join(','))) : null))
    .catch((e) => console.warn('[telegram] webhook update failed:', e.message));
}
app.server.listen(config.port, config.host, () => {
  const ok = (b) => (b ? 'configured' : 'NOT CONFIGURED (503)');
  console.log(`[api] BackComTrader API v${VERSION} on http://${config.host}:${config.port}`);
  console.log(`[api] origin ${config.appOrigin} | env ${config.envFile} (${config.envFileStatus}) | db ${config.dbPath}`);
  console.log(`[api] google: ${ok(config.google.configured)} | mail: ${ok(app.mailer.configured)} | admins: ${config.adminEmails.length} | root: ${config.rootAdminEmail || 'none'} | jobs: ${config.jobs ? 'on' : 'off'}`);
  const tg = config.telegram;
  console.log(`[api] telegram: ${tg.botToken ? `@${tg.botUsername || '?'} (${tg.mode}${tg.webhookSecret || tg.mode !== 'webhook' ? '' : ', no webhook secret'})` : 'NOT CONFIGURED'} | admin chats: ${app.telegram.adminChatIds.length}`);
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
