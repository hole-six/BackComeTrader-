// Bybit V5 affiliate API (public docs: https://bybit-exchange.github.io/docs/v5/affiliate/affiliate-info).
//   GET /v5/user/aff-customer-info?uid=<uid>  -> the client's 30/365-day volume and deposits, when the UID is our client
// Auth headers: X-BAPI-API-KEY, X-BAPI-TIMESTAMP (ms), X-BAPI-RECV-WINDOW and
//   X-BAPI-SIGN = hex(HMAC-SHA256(secret, timestamp + apiKey + recvWindow + queryString)).
// The key must be created on the affiliate account with the affiliate permission. Per-period commission: use the
// affiliate portal export (CSV import); this adapter auto-checks UID links.
import { createHmac } from 'node:crypto';
import { getJson } from './_http.mjs';

export const meta = {
  provider: 'bybit', name: 'Bybit', kind: 'crypto', exchange: 'bybit',
  docs: 'https://bybit-exchange.github.io/docs/v5/affiliate/affiliate-info',
  env: ['BYBIT_AFFILIATE_API_KEY', 'BYBIT_AFFILIATE_API_SECRET'],
  capabilities: ['check_uid'],
};

export function sign(secret, payload) {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function create({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, base = 'https://api.bybit.com' } = {}) {
  const key = env.BYBIT_AFFILIATE_API_KEY;
  const secret = env.BYBIT_AFFILIATE_API_SECRET;
  const configured = Boolean(key && secret);
  const recv = '10000';
  async function call(path, query) {
    const ts = String(now());
    return getJson('bybit', fetchImpl, `${base}${path}?${query}`, {
      headers: { 'X-BAPI-API-KEY': key, 'X-BAPI-TIMESTAMP': ts, 'X-BAPI-RECV-WINDOW': recv, 'X-BAPI-SIGN': sign(secret, ts + key + recv + query), 'X-BAPI-SIGN-TYPE': '2' },
    });
  }
  return {
    meta, configured,
    async checkUid(uid) {
      const j = await call('/v5/user/aff-customer-info', `uid=${encodeURIComponent(uid)}`);
      if (j.retCode !== 0 || !j.result || !j.result.uid) return { linked: false, reason: j.retMsg || `retCode ${j.retCode}`, raw: j };
      const r = j.result;
      return { linked: true, volume_30d: Number(r.tradeVol30Day) || 0, deposit_30d: Number(r.depositAmount30Day) || 0, vip: r.vipLevel || null, kyc: r.KycLevel ?? null, raw: r };
    },
  };
}
