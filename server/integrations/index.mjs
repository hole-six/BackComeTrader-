// Integration registry: partner-API adapters (only providers with a public, documented partner/affiliate API) plus the
// CSV-import-only list, and the status report behind GET /api/admin/integrations. Every key is optional.
import * as okx from './okx.mjs';
import * as bybit from './bybit.mjs';
import * as gate from './gate.mjs';
import * as mexc from './mexc.mjs';

export const ADAPTERS = [okx, bybit, gate, mexc];

// Providers without a public documented partner API we can call server-side: commission comes from the partner
// portal's report export, imported at /admin/affiliate-import (CSV/XLSX). The optional *_PARTNER_API_KEY variables are
// listed so the owner can record a key if the provider later grants API access; no code calls them today.
export const CSV_ONLY = {
  binance: { name: 'Binance', kind: 'crypto', env: ['BINANCE_BROKER_API_KEY', 'BINANCE_BROKER_API_SECRET'], note: 'Affiliate commission export from the Binance referral dashboard (CSV).' },
  bitget: { name: 'Bitget', kind: 'crypto', env: ['BITGET_PARTNER_API_KEY', 'BITGET_PARTNER_API_SECRET', 'BITGET_PARTNER_API_PASSPHRASE'], note: 'Affiliate portal export (CSV/XLSX).' },
  bingx: { name: 'BingX', kind: 'crypto', env: ['BINGX_PARTNER_API_KEY', 'BINGX_PARTNER_API_SECRET'], note: 'Exchange pays the rebate itself (auto mode): import only for records.' },
  kucoin: { name: 'KuCoin', kind: 'crypto', env: ['KUCOIN_PARTNER_API_KEY', 'KUCOIN_PARTNER_API_SECRET', 'KUCOIN_PARTNER_API_PASSPHRASE'], note: 'Exchange pays the rebate itself (auto mode).' },
  bitunix: { name: 'Bitunix', kind: 'crypto', env: ['BITUNIX_PARTNER_API_KEY', 'BITUNIX_PARTNER_API_SECRET'], note: 'Exchange pays the rebate itself (auto mode).' },
  // Exness has an official Partnership API (integrations/exness-partner.mjs + exness-sync.mjs, panel at /admin/integrations);
  // the report export stays the manual fallback.
  exness: { name: 'Exness', kind: 'forex', env: ['EXNESS_PARTNER_API_KEY', 'EXNESS_PARTNER_API_SECRET', 'EXNESS_PARTNER_API_BASE'], note: 'Partnership API (exness-setup.mjs) + fallback: Partner area > Reports export (CSV/XLSX).' },
  xm: { name: 'XM', kind: 'forex', env: ['XM_PARTNER_API_KEY'], note: 'Partners area commission report export.' },
  vantage: { name: 'Vantage', kind: 'forex', env: ['VANTAGE_PARTNER_API_KEY'], note: 'IB portal rebate report export.' },
  hfm: { name: 'HFM', kind: 'forex', env: ['HFM_PARTNER_API_KEY'], note: 'myHF partner area commission report export.' },
  ecmarkets: { name: 'ECMarkets', kind: 'forex', env: ['ECMARKETS_PARTNER_API_KEY'], note: 'IB portal report export.' },
  icmarkets: { name: 'IC Markets', kind: 'forex', env: ['ICMARKETS_PARTNER_API_KEY'], note: 'IB portal report export (fixed $/lot rule).' },
  vtmarkets: { name: 'VT Markets', kind: 'forex', env: ['VTMARKETS_PARTNER_API_KEY'], note: 'IB portal report export.' },
  ultima: { name: 'Ultima', kind: 'forex', env: ['ULTIMA_PARTNER_API_KEY'], note: 'IB portal report export.' },
  tickmill: { name: 'Tickmill', kind: 'forex', env: ['TICKMILL_PARTNER_API_KEY'], note: 'IB room report export.' },
  tmgm: { name: 'TMGM', kind: 'forex', env: ['TMGM_PARTNER_API_KEY'], note: 'IB portal report export.' },
};

export function createIntegrations({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, venues: venues0 = null } = {}) {
  const adapters = new Map(ADAPTERS.map((m) => [m.meta.exchange, m.create({ env, fetchImpl, now })]));
  return {
    adapters,
    /** Adapter for an exchange slug (or null). */
    forExchange(slug) {
      if (venues0 && !venues0.has(slug)) return null; // hidden venue: no partner-API calls
      const a = adapters.get(slug);
      return a && a.configured ? a : null;
    },
    /** GET /api/admin/integrations payload: which keys are set (never the values). Only offered venues are listed. */
    status(config, mailer, venues = null) {
      const has = (k) => Boolean(String(env[k] || '').trim());
      const keys = (list) => list.map((k) => ({ key: k, set: has(k) }));
      return {
        core: [
          { id: 'google_oauth', name: 'Google OAuth (sign-in)', configured: Boolean(config.google.configured), keys: keys(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']) },
          { id: 'gmail_smtp', name: 'Gmail SMTP (transactional mail)', configured: Boolean(mailer?.configured), keys: keys(['SMTP_USER', 'SMTP_APP_PASSWORD']) },
          { id: 'turnstile', name: 'Cloudflare Turnstile (bot check)', configured: Boolean(config.turnstile.secret), keys: keys(['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY']) },
          { id: 'telegram', name: 'Telegram bot (user linking, notifications, admin alerts)', configured: Boolean(config.telegram?.botToken && config.telegram?.botUsername), keys: keys(['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME', 'TELEGRAM_WEBHOOK_SECRET', 'TELEGRAM_ADMIN_CHAT_ID']) },
          { id: 'fb_leads', name: 'Facebook-group lead ingest (Chrome extension)', configured: Boolean(config.fbLeadsToken), keys: keys(['FB_LEADS_INGEST_TOKEN']) },
        ],
        exchanges: [
          ...ADAPTERS.map((m) => ({
            id: m.meta.provider, exchange: m.meta.exchange, name: m.meta.name, kind: m.meta.kind, mode: 'api',
            capabilities: m.meta.capabilities, docs: m.meta.docs, configured: m.meta.env.every(has), keys: keys(m.meta.env),
          })),
          ...Object.entries(CSV_ONLY).map(([slug, p]) => ({
            id: slug, exchange: slug, name: p.name, kind: p.kind, mode: 'csv_import', capabilities: ['csv_import'], note: p.note,
            configured: p.env.every(has), keys: keys(p.env),
          })),
        ].filter((x) => !venues || venues.has(x.exchange)),
      };
    },
  };
}
