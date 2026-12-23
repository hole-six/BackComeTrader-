// Config loader: dotenv-style file + process.env (process.env wins, so systemd's EnvironmentFile and shell exports
// override the file). File lookup: $CONFIG_FILE, else /etc/backcomtrader/api.env, else server/.env.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, isAbsolute } from 'node:path';
import { parseSupported } from './supported.mjs';

export const SERVER_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const SYSTEM_ENV_FILE = '/etc/backcomtrader/api.env';
export const LOCAL_ENV_FILE = join(SERVER_DIR, '.env');

/** Parse a dotenv / systemd EnvironmentFile body into a plain object. */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let val = line.slice(eq + 1).trim();
    if (val.startsWith('"')) {
      const m = /^"((?:[^"\\]|\\.)*)"/.exec(val);
      val = m ? m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) : val.slice(1);
    } else if (val.startsWith("'")) {
      const end = val.indexOf("'", 1);
      val = end > 0 ? val.slice(1, end) : val.slice(1);
    } else {
      const hash = val.search(/\s#/);
      if (hash >= 0) val = val.slice(0, hash).trim();
    }
    out[key] = val;
  }
  return out;
}

/** Serialise one value so that both this parser and systemd read it back unchanged. */
export function quoteEnv(v) {
  const s = String(v ?? '');
  if (/^[A-Za-z0-9_@.,:/+=\-]*$/.test(s)) return s;
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
}

export function findEnvFile(env = process.env) {
  if (env.CONFIG_FILE) return env.CONFIG_FILE;
  if (existsSync(SYSTEM_ENV_FILE)) return SYSTEM_ENV_FILE;
  return LOCAL_ENV_FILE;
}

/** Read the env file (silently skipping a missing or unreadable one) and merge process.env over it. */
export function loadEnv(env = process.env) {
  const file = findEnvFile(env);
  let fromFile = {};
  let fileStatus = 'missing';
  try {
    fromFile = parseEnv(readFileSync(file, 'utf8'));
    fileStatus = 'loaded';
  } catch (e) {
    fileStatus = e.code === 'EACCES' ? 'unreadable' : 'missing';
  }
  return { vars: { ...fromFile, ...env }, file, fileStatus };
}

const list = (s) => String(s || '').split(/[,\s;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);

// Relative DB_PATH values resolve against the project root (so server/data/app.db works from any cwd).
function resolveDbPath(p) {
  if (!p) return join(SERVER_DIR, 'data', 'app.db');
  if (p === ':memory:' || isAbsolute(p) || p.startsWith('/')) return p;
  return join(dirname(SERVER_DIR), p);
}

/**
 * docs/KEYS.md and .env.example name the partner keys *_AFF_API_* (and ROOT_ADMIN_EMAILS); the adapters in
 * server/integrations read *_AFFILIATE_API_* / *_PARTNER_API_* / *_BROKER_API_* (and ROOT_ADMIN_EMAIL). Both spellings
 * work: an alias fills the adapter's name only when that name is not set itself.
 */
export const ENV_ALIASES = {
  OKX_AFF_API_KEY: 'OKX_AFFILIATE_API_KEY', OKX_AFF_API_SECRET: 'OKX_AFFILIATE_API_SECRET', OKX_AFF_API_PASSPHRASE: 'OKX_AFFILIATE_API_PASSPHRASE',
  BYBIT_AFF_API_KEY: 'BYBIT_AFFILIATE_API_KEY', BYBIT_AFF_API_SECRET: 'BYBIT_AFFILIATE_API_SECRET',
  MEXC_AFF_API_KEY: 'MEXC_AFFILIATE_API_KEY', MEXC_AFF_API_SECRET: 'MEXC_AFFILIATE_API_SECRET',
  GATE_AFF_API_KEY: 'GATE_PARTNER_API_KEY', GATE_AFF_API_SECRET: 'GATE_PARTNER_API_SECRET',
  BINANCE_AFF_API_KEY: 'BINANCE_BROKER_API_KEY', BINANCE_AFF_API_SECRET: 'BINANCE_BROKER_API_SECRET',
  BITGET_AFF_API_KEY: 'BITGET_PARTNER_API_KEY', BITGET_AFF_API_SECRET: 'BITGET_PARTNER_API_SECRET', BITGET_AFF_API_PASSPHRASE: 'BITGET_PARTNER_API_PASSPHRASE',
  BINGX_AFF_API_KEY: 'BINGX_PARTNER_API_KEY', BINGX_AFF_API_SECRET: 'BINGX_PARTNER_API_SECRET',
  KUCOIN_AFF_API_KEY: 'KUCOIN_PARTNER_API_KEY', KUCOIN_AFF_API_SECRET: 'KUCOIN_PARTNER_API_SECRET', KUCOIN_AFF_API_PASSPHRASE: 'KUCOIN_PARTNER_API_PASSPHRASE',
};
export function applyEnvAliases(vars = {}) {
  const out = { ...vars };
  for (const [from, to] of Object.entries(ENV_ALIASES)) if (out[from] && !out[to]) out[to] = out[from];
  if (out.ROOT_ADMIN_EMAILS && !out.ROOT_ADMIN_EMAIL) out.ROOT_ADMIN_EMAIL = list(out.ROOT_ADMIN_EMAILS)[0] || '';
  return out;
}

/** Build the typed config object from raw variables. Never throws for missing optional features. */
export function buildConfig(vars = {}) {
  vars = applyEnvAliases(vars);
  const appOrigin = String(vars.APP_ORIGIN || 'http://localhost:4700').replace(/\/+$/, '');
  let origin;
  try { origin = new URL(appOrigin).origin; } catch { origin = 'http://localhost:4700'; }
  const secure = origin.startsWith('https://');
  const smtpPort = Number(vars.SMTP_PORT || 465);
  const cfg = {
    port: Number(vars.PORT || 4700),
    host: vars.HOST || '127.0.0.1',
    appOrigin: origin,
    secureCookies: secure,
    sessionSecret: vars.SESSION_SECRET || '',
    // access-token lifetime (server/lib/sessions.mjs); default 15 min. Shorten only for local tests.
    accessTtlMs: Number(vars.ACCESS_TOKEN_TTL_S) > 0 ? Number(vars.ACCESS_TOKEN_TTL_S) * 1000 : 15 * 60 * 1000,
    google: {
      clientId: vars.GOOGLE_CLIENT_ID || '',
      clientSecret: vars.GOOGLE_CLIENT_SECRET || '',
      redirectUri: vars.GOOGLE_REDIRECT_URI || origin + '/api/auth/google/callback',
      authUrl: vars.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: vars.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
      jwksUrl: vars.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs',
    },
    smtp: {
      host: vars.SMTP_HOST || 'smtp.gmail.com',
      port: smtpPort,
      secure: vars.SMTP_SECURE ? vars.SMTP_SECURE === 'true' : smtpPort === 465,
      user: vars.SMTP_USER || '',
      // Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of the secret.
      pass: String(vars.SMTP_APP_PASSWORD || '').replace(/\s+/g, ''),
      fromName: vars.MAIL_FROM_NAME || 'BackComTrader',
      // sender address when the SMTP login is not an address (Brevo / Amazon SES / Resend: docs/KEYS.md); default SMTP_USER
      from: String(vars.MAIL_FROM || '').trim(),
    },
    // outbox pacing for non-transactional mail (server/mail/pacing.mjs); the admin can override in Admin -> Email
    mail: {
      dailyLimit: Number(vars.MAIL_DAILY_LIMIT) > 0 ? Number(vars.MAIL_DAILY_LIMIT) : 300,
      transactionalReserve: Number(vars.MAIL_TRANSACTIONAL_RESERVE) >= 0 && vars.MAIL_TRANSACTIONAL_RESERVE !== undefined && vars.MAIL_TRANSACTIONAL_RESERVE !== '' ? Number(vars.MAIL_TRANSACTIONAL_RESERVE) : 100,
      hourlyCap: Number(vars.MAIL_HOURLY_CAP) > 0 ? Number(vars.MAIL_HOURLY_CAP) : 30,
      warmupStart: Number(vars.MAIL_WARMUP_START) > 0 ? Number(vars.MAIL_WARMUP_START) : 100,
      warmupStep: Number(vars.MAIL_WARMUP_STEP) >= 0 && vars.MAIL_WARMUP_STEP ? Number(vars.MAIL_WARMUP_STEP) : 25,
    },
    dbPath: resolveDbPath(vars.DB_PATH),
    adminEmails: list(vars.ADMIN_EMAILS),
    staticDir: vars.STATIC_DIR || '',
    editorialStaticDir: vars.EDITORIAL_STATIC_DIR || '',
    trustProxy: vars.TRUST_PROXY ? vars.TRUST_PROXY !== 'false' : true,
    // ---- rebate platform (all optional)
    rootAdminEmail: String(vars.ROOT_ADMIN_EMAIL || '').trim().toLowerCase(),
    walletReviewers: list(vars.WALLET_REVIEWERS),
    adminRequire2fa: vars.ADMIN_REQUIRE_2FA === 'true',
    uploadDir: vars.UPLOAD_DIR || '',
    // Telegram bot (server/lib/telegram.mjs, telegram-bot.mjs). mode: webhook (production) | polling (dev fallback,
    // TELEGRAM_MODE=polling: getUpdates long-polling, no public URL needed) | off.
    telegram: {
      botToken: String(vars.TELEGRAM_BOT_TOKEN || '').trim(),
      botUsername: String(vars.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, ''),
      supportUsername: String(vars.TELEGRAM_SUPPORT_USERNAME || '').trim().replace(/^@/, '').toLowerCase(),
      adminChatId: vars.TELEGRAM_ADMIN_CHAT_ID || '',
      ptktChatId: /^-100\d+$/.test(vars.TELEGRAM_PTKT_CHAT_ID || '') ? vars.TELEGRAM_PTKT_CHAT_ID : '',
      webhookSecret: String(vars.TELEGRAM_WEBHOOK_SECRET || '').trim(),
      mode: ['webhook', 'polling', 'off'].includes(vars.TELEGRAM_MODE) ? vars.TELEGRAM_MODE : 'webhook',
      apiBase: vars.TELEGRAM_API_BASE || 'https://api.telegram.org',
    },
    turnstile: { siteKey: vars.TURNSTILE_SITE_KEY || '', secret: vars.TURNSTILE_SECRET_KEY || '' },
    // OANDA v20 chart data feed (server/lib/market/oanda.mjs; written by oanda-setup.mjs). env: practice (fxTrade Practice,
    // default) | live. price: M (mid candles, default) | BA (bid/ask, averaged). Optional: without it the chart keeps its
    // public sources.
    oanda: {
      token: String(vars.OANDA_API_TOKEN || '').trim(),
      accountId: String(vars.OANDA_ACCOUNT_ID || '').trim(),
      env: vars.OANDA_ENV === 'live' ? 'live' : 'practice',
      price: vars.OANDA_PRICE === 'BA' ? 'BA' : 'M',
    },
    fbLeadsToken: vars.FB_LEADS_INGEST_TOKEN || '',
    jobs: vars.JOBS ? vars.JOBS !== 'false' : true,
    rateLimitPerMin: Number(vars.API_RATE_LIMIT_PER_MIN || 600),
    // offered brokers / exchanges (server/lib/supported.mjs; default exness, xm, vantage)
    supportedVenues: parseSupported(vars.SUPPORTED_VENUES),
    // raw variables, read by server/integrations/* for optional partner-API keys
    env: vars,
  };
  cfg.rootAdminEmail ||= cfg.adminEmails[0] || '';
  if (!cfg.uploadDir) cfg.uploadDir = cfg.dbPath === ':memory:' ? '' : join(dirname(cfg.dbPath), 'uploads');
  cfg.google.configured = Boolean(cfg.google.clientId && cfg.google.clientSecret && cfg.google.redirectUri);
  cfg.smtp.configured = Boolean(cfg.smtp.host && cfg.smtp.user && cfg.smtp.pass);
  cfg.oanda.configured = Boolean(cfg.oanda.token && cfg.oanda.accountId);
  return cfg;
}

export function loadConfig(env = process.env) {
  const { vars, file, fileStatus } = loadEnv(env);
  const cfg = buildConfig(vars);
  cfg.envFile = file;
  cfg.envFileStatus = fileStatus;
  return cfg;
}
