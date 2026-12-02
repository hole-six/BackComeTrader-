// MEXC Spot API v3 affiliate endpoints (public docs: https://mexcdevelop.github.io/apidocs/spot_v3_en/#rebate-endpoints).
//   GET /api/v3/rebate/affiliate/commission?startTime&endTime&page&pageSize  -> commission per invited UID (USDT)
//   GET /api/v3/rebate/affiliate/referral?uid=<uid>                         -> referral record for one UID
// Auth: X-MEXC-APIKEY header; signature = hex(HMAC-SHA256(secret, the full query string including timestamp)).
import { createHmac } from 'node:crypto';
import { getJson, periodMs } from './_http.mjs';

export const meta = {
  provider: 'mexc', name: 'MEXC', kind: 'crypto', exchange: 'mexc',
  docs: 'https://mexcdevelop.github.io/apidocs/spot_v3_en/#rebate-endpoints',
  env: ['MEXC_AFFILIATE_API_KEY', 'MEXC_AFFILIATE_API_SECRET'],
  capabilities: ['check_uid', 'commissions'],
};

export function sign(secret, query) {
  return createHmac('sha256', secret).update(query).digest('hex');
}

export function create({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, base = 'https://api.mexc.com' } = {}) {
  const key = env.MEXC_AFFILIATE_API_KEY;
  const secret = env.MEXC_AFFILIATE_API_SECRET;
  const configured = Boolean(key && secret);
  async function call(path, params) {
    const q = new URLSearchParams({ ...params, timestamp: String(now()), recvWindow: '10000' }).toString();
    return getJson('mexc', fetchImpl, `${base}${path}?${q}&signature=${sign(secret, q)}`, { headers: { 'X-MEXC-APIKEY': key, 'Content-Type': 'application/json' } });
  }
  const list = (j) => j?.data?.resultList || j?.data?.list || (Array.isArray(j?.data) ? j.data : []);
  return {
    meta, configured,
    async checkUid(uid) {
      const j = await call('/api/v3/rebate/affiliate/referral', { uid: String(uid), page: '1', pageSize: '10' });
      const row = list(j).find((x) => String(x.uid) === String(uid));
      return row ? { linked: true, invited_at: row.inviteTime ? new Date(Number(row.inviteTime)).toISOString() : null, raw: row } : { linked: false, reason: 'not_referred', raw: j };
    },
    async fetchCommissions({ from, to }) {
      const [a, b] = periodMs(from, to);
      const rows = new Map();
      for (let page = 1; page <= 100; page++) {
        const j = await call('/api/v3/rebate/affiliate/commission', { startTime: String(a), endTime: String(b), page: String(page), pageSize: '100' });
        const items = list(j);
        for (const it of items) {
          const uid = String(it.uid);
          const p = rows.get(uid) || { uid, commission: 0, volume: 0, raw: [] };
          const amount = it.total != null ? Number(it.total) : Number(it.spot || 0) + Number(it.futures || 0) + Number(it.etf || 0);
          p.commission = Math.round((p.commission + (Number(amount) || 0)) * 1e6) / 1e6;
          p.raw.push(it);
          rows.set(uid, p);
        }
        const totalPage = Number(j?.data?.totalPage || 0);
        if (!items.length || (totalPage && page >= totalPage)) break;
      }
      return { rows: [...rows.values()].map((r) => ({ ...r, raw: r.raw.slice(0, 20) })), skipped: [] };
    },
  };
}
