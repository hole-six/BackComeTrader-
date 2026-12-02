// Gate.io API v4 rebate endpoints (public docs: https://www.gate.io/docs/developers/apiv4/en/#rebate).
//   GET /api/v4/rebate/partner/commission_history?from&to&limit&offset  -> per-user commission records (partner program)
//   GET /api/v4/rebate/user/sub_relation?user_id_list=<uid>             -> is the UID in our referral tree?
// Auth headers: KEY, Timestamp (seconds) and
//   SIGN = hex(HMAC-SHA512(secret, METHOD + "\n" + /api/v4/path + "\n" + query + "\n" + hex(SHA512(body)) + "\n" + timestamp)).
// Only USDT commission records are imported; other assets come back in `skipped` for manual handling.
import { createHmac, createHash } from 'node:crypto';
import { getJson, periodMs } from './_http.mjs';

export const meta = {
  provider: 'gate', name: 'Gate.io', kind: 'crypto', exchange: 'gate-io',
  docs: 'https://www.gate.io/docs/developers/apiv4/en/#rebate',
  env: ['GATE_PARTNER_API_KEY', 'GATE_PARTNER_API_SECRET'],
  capabilities: ['check_uid', 'commissions'],
};

export function sign(secret, { method, path, query = '', body = '', ts }) {
  const bodyHash = createHash('sha512').update(body).digest('hex');
  return createHmac('sha512', secret).update(`${method}\n${path}\n${query}\n${bodyHash}\n${ts}`).digest('hex');
}

export function create({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, base = 'https://api.gateio.ws' } = {}) {
  const key = env.GATE_PARTNER_API_KEY;
  const secret = env.GATE_PARTNER_API_SECRET;
  const configured = Boolean(key && secret);
  async function call(path, query) {
    const ts = String(Math.floor(now() / 1000));
    return getJson('gate', fetchImpl, `${base}${path}?${query}`, {
      headers: { KEY: key, Timestamp: ts, SIGN: sign(secret, { method: 'GET', path, query, ts }), Accept: 'application/json' },
    });
  }
  return {
    meta, configured,
    async checkUid(uid) {
      const j = await call('/api/v4/rebate/user/sub_relation', `user_id_list=${encodeURIComponent(uid)}`);
      const row = (j.list || []).find((x) => String(x.uid) === String(uid));
      return row && Number(row.belong) !== 0 ? { linked: true, type: row.type ?? null, raw: row } : { linked: false, reason: 'not_in_tree', raw: j };
    },
    async fetchCommissions({ from, to }) {
      const [a, b] = periodMs(from, to);
      const rows = new Map();
      const skipped = [];
      for (let page = 0; page < 50; page++) {
        const list = await call('/api/v4/rebate/partner/commission_history', `from=${Math.floor(a / 1000)}&to=${Math.floor(b / 1000)}&limit=1000&offset=${page * 1000}`);
        const items = Array.isArray(list) ? list : list.list || [];
        for (const it of items) {
          if (String(it.commission_asset || '').toUpperCase() !== 'USDT') { skipped.push(it); continue; }
          const uid = String(it.user_id);
          const p = rows.get(uid) || { uid, commission: 0, volume: 0, raw: [] };
          p.commission = Math.round((p.commission + Number(it.commission_amount || 0)) * 1e6) / 1e6;
          p.raw.push(it);
          rows.set(uid, p);
        }
        if (items.length < 1000) break;
      }
      return { rows: [...rows.values()].map((r) => ({ ...r, raw: r.raw.slice(0, 20) })), skipped };
    },
  };
}
