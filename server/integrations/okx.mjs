// OKX Affiliate REST API (public docs: https://www.okx.com/docs-v5/en/#affiliate-rest-api).
//   GET /api/v5/affiliate/invitee/detail?uid=<uid>  -> is this UID one of our invitees (join time, KYC, accFee, volMonth)?
// Auth headers: OK-ACCESS-KEY, OK-ACCESS-PASSPHRASE, OK-ACCESS-TIMESTAMP (ISO ms) and
//   OK-ACCESS-SIGN = base64(HMAC-SHA256(secret, timestamp + METHOD + requestPath-with-query + body)).
// Create a read-only API key on the affiliate (main) account. Per-period commission per invitee is not exposed by this
// endpoint, so crediting uses the affiliate dashboard export (CSV import); this adapter auto-checks UID links.
import { createHmac } from 'node:crypto';
import { getJson } from './_http.mjs';

export const meta = {
  provider: 'okx', name: 'OKX', kind: 'crypto', exchange: 'okx',
  docs: 'https://www.okx.com/docs-v5/en/#affiliate-rest-api',
  env: ['OKX_AFFILIATE_API_KEY', 'OKX_AFFILIATE_API_SECRET', 'OKX_AFFILIATE_API_PASSPHRASE'],
  capabilities: ['check_uid'],
};

export function sign(secret, prehash) {
  return createHmac('sha256', secret).update(prehash).digest('base64');
}

export function create({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, base = 'https://www.okx.com' } = {}) {
  const key = env.OKX_AFFILIATE_API_KEY;
  const secret = env.OKX_AFFILIATE_API_SECRET;
  const pass = env.OKX_AFFILIATE_API_PASSPHRASE;
  const configured = Boolean(key && secret && pass);
  async function call(path) {
    const ts = new Date(now()).toISOString();
    return getJson('okx', fetchImpl, base + path, {
      headers: { 'OK-ACCESS-KEY': key, 'OK-ACCESS-PASSPHRASE': pass, 'OK-ACCESS-TIMESTAMP': ts, 'OK-ACCESS-SIGN': sign(secret, ts + 'GET' + path), Accept: 'application/json' },
    });
  }
  return {
    meta, configured,
    async checkUid(uid) {
      const j = await call(`/api/v5/affiliate/invitee/detail?uid=${encodeURIComponent(uid)}`);
      const d = Array.isArray(j.data) ? j.data[0] : null;
      if (String(j.code) !== '0' || !d) return { linked: false, reason: j.msg || `code ${j.code}`, raw: j };
      return {
        linked: true, joined_at: d.joinTime ? new Date(Number(d.joinTime)).toISOString() : null, kyc: Boolean(d.kycTime),
        volume_month: Number(d.volMonth) || 0, acc_fee: Number(d.accFee) || 0, affiliate_code: d.affiliateCode || null, raw: d,
      };
    },
  };
}
