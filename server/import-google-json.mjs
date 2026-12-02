#!/usr/bin/env node
// Import a Google OAuth "client_secret_*.json" (downloaded from Google Cloud Console) into the API env file,
// so the owner never has to paste the secret anywhere.
//
// Usage (on the server, as root):
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/import-google-json.mjs /root/client_secret_XXXX.json
//   sudo systemctl restart backcomtrader-api
//   shred -u /root/client_secret_XXXX.json      # remove the JSON afterwards
//
// Env file: $CONFIG_FILE or /etc/backcomtrader/api.env (created with mode 600 if missing). Existing keys are updated
// in place; other lines are preserved. The secret is never printed.
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('usage: import-google-json.mjs <client_secret_*.json>');
  process.exit(1);
}
const raw = JSON.parse(readFileSync(file, 'utf8'));
const c = raw.web || raw.installed;
if (!c || !c.client_id || !c.client_secret) {
  console.error('not a Google OAuth client JSON (missing web.client_id / web.client_secret)');
  process.exit(1);
}

const ENV = process.env.CONFIG_FILE || '/etc/backcomtrader/api.env';
mkdirSync(dirname(ENV), { recursive: true });
const lines = existsSync(ENV) ? readFileSync(ENV, 'utf8').split(/\r?\n/) : [];
const origin = (lines.find((l) => /^APP_ORIGIN=/.test(l)) || 'APP_ORIGIN=https://backcomtrader.vn').split('=').slice(1).join('=').trim();
const want = {
  GOOGLE_CLIENT_ID: c.client_id,
  GOOGLE_CLIENT_SECRET: c.client_secret,
  GOOGLE_REDIRECT_URI: `${origin.replace(/\/$/, '')}/api/auth/google/callback`,
};
for (const [k, v] of Object.entries(want)) {
  const i = lines.findIndex((l) => l.startsWith(k + '='));
  if (i >= 0) lines[i] = `${k}=${v}`; else lines.push(`${k}=${v}`);
}
if (!lines.some((l) => /^APP_ORIGIN=/.test(l))) lines.push(`APP_ORIGIN=${origin}`);
writeFileSync(ENV, lines.filter((l, i, a) => !(l === '' && i === a.length - 1)).join('\n') + '\n', { mode: 0o600 });
chmodSync(ENV, 0o600);

const redirects = c.redirect_uris || [];
console.log(`ok: GOOGLE_CLIENT_ID=${c.client_id}`);
console.log('ok: GOOGLE_CLIENT_SECRET=******** (written, not shown)');
console.log(`ok: GOOGLE_REDIRECT_URI=${want.GOOGLE_REDIRECT_URI}`);
if (!redirects.includes(want.GOOGLE_REDIRECT_URI)) {
  console.warn(`warning: this redirect URI is not in the client's authorised redirect URIs: ${redirects.join(', ')}`);
}
console.log(`env file: ${ENV} (mode 600). Next: systemctl restart backcomtrader-api, then delete the JSON file.`);
