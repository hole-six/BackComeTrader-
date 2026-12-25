// Exness Partnership API client (official docs: https://www.exness-api.com/, OpenAPI
// https://www.exness-api.com/openapi/partnership.public.yaml "Exness Partner API" v1.1.0; notes in
// docs/research/exness-api/README.md).
//
// Auth (https://www.exness-api.com/authentication/request-signing): every request is signed with an Ed25519 private key.
//   EXN-DATA = base64url(JSON {api_key, idempotency_key: "", timestamp (ms, number), sign_version: 1, method, path+query
//              exactly as sent, body_hash = base64url(sha256(body))}), no "=" padding
//   EXN-SIGN = base64url(Ed25519(decoded EXN-DATA bytes)); plus EXN-API-KEY, EXN-TIMESTAMP, EXN-SIGN-VERSION: 1.
//   No token exchange, no nonce. The official Node example sends no EXN-IDEMPOTENCY-KEY header on GET, the signing page
//   lists it as required-but-empty: we follow the example and, if the server answers 3001 REQUEST_INVALID_PARAMETERS,
//   retry once with the empty header and keep using it.
// Host: there is no fixed host; the owner copies it from the DNS widget in Key Management (EXNESS_PARTNER_API_BASE).
// Limits: 600 requests / 60 s per partner (all keys), POST /affiliation 100 / 60 s; 429 carries Retry-After (s).
//
// Env (written by server/exness-setup.mjs into /etc/backcomtrader/api.env, mode 600):
//   EXNESS_PARTNER_API_KEY      key identifier (exnsk-…)
//   EXNESS_PARTNER_API_SECRET   private signing key: 128 hex chars as Exness generates it (seed + public key), or
//                               "b64:" + base64 of a PKCS#8 PEM ("I'll use my own public key")
//   EXNESS_PARTNER_API_BASE     https origin from the DNS widget
//   EXNESS_PARTNER_KEY_EXPIRES  YYYY-MM-DD (admin reminder 14 days before), optional
//   EXNESS_PARTNER_CODES        our partner link codes, default bc1000,doitacsan
// Nothing is called while any of the first three is missing (configured = false).
import { createHash, createPrivateKey, createPublicKey, sign as edSign } from 'node:crypto';

export const OUR_CODES = ['bc1000', 'doitacsan'];
export const PATHS = Object.freeze({
  defaultLink: '/v1/partnership/partner/default-link',
  clients: '/v1/partnership/reports/clients',
  accounts: '/v1/partnership/reports/clients/accounts',
  rewards: '/v1/partnership/reports/rewards',
  affiliation: '/v1/partnership/affiliation',
  rebateClients: '/v1/partnership/autorebates/clients',
  rebateGroups: '/v1/partnership/autorebates/groups',
  partnerState: '/v1/partnership/partner-tier/partner-state',
  lotCommission: '/v1/partnership/lot-commission',
});
const PKCS8_ED25519_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const EMPTY_HASH = createHash('sha256').update('').digest('base64url'); // 47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU

export class ExnessError extends Error {
  constructor(message, { status = null, code = null, retryAfterMs = null } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Parse the private signing key. Accepts the 128-hex value Exness generates (32-byte seed + 32-byte public key; the
 * public half is checked against the seed), a bare 64-hex seed, a PKCS#8 PEM, or "b64:" + base64(PEM).
 * Returns a KeyObject; throws a message that never contains the key.
 */
export function parsePrivateKey(secret) {
  let s = String(secret || '').trim();
  if (!s) throw new Error('private key missing');
  if (s.startsWith('b64:')) s = Buffer.from(s.slice(4), 'base64').toString('utf8').trim();
  let key;
  if (/^[0-9a-f]{128}$/i.test(s) || /^[0-9a-f]{64}$/i.test(s)) {
    const raw = Buffer.from(s, 'hex');
    key = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, raw.subarray(0, 32)]), format: 'der', type: 'pkcs8' });
    if (raw.length === 64) {
      const pub = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32);
      if (!pub.equals(raw.subarray(32))) throw new Error('private key does not match its public half (copied incompletely?)');
    }
  } else if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s)) {
    try { key = createPrivateKey(s.replace(/\\n/g, '\n')); } catch { throw new Error('private key PEM could not be read'); }
  } else throw new Error('private key format not recognised (expected 128 hex characters or a PEM file)');
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('an Ed25519 private key is required');
  return key;
}

/** Signed headers for one request (pure; `ts` injectable for tests). */
export function signedHeaders({ apiKey, key, method, path, body = '', ts, idemHeader = false }) {
  const payload = Buffer.from(JSON.stringify({
    api_key: apiKey, idempotency_key: '', timestamp: ts, sign_version: 1, method: method.toUpperCase(), path,
    body_hash: body ? createHash('sha256').update(body).digest('base64url') : EMPTY_HASH,
  }));
  const h = {
    'EXN-API-KEY': apiKey, 'EXN-TIMESTAMP': String(ts), 'EXN-SIGN-VERSION': '1',
    'EXN-DATA': payload.toString('base64url'), 'EXN-SIGN': edSign(null, payload, key).toString('base64url'),
    Accept: 'application/json',
  };
  if (idemHeader) h['EXN-IDEMPOTENCY-KEY'] = '';
  return h;
}

/** Remove secrets (and anything shaped like one) from text before it is stored, logged or shown. */
export function scrubSecrets(text, secrets = []) {
  let t = String(text ?? '');
  for (const s of secrets) if (s && String(s).length >= 6) t = t.split(String(s)).join('<redacted>');
  return t.replace(/exnsk-[A-Za-z0-9_-]+/g, 'exnsk-<redacted>').replace(/\b[0-9a-f]{64,}\b/gi, '<redacted>')
    .replace(/-----BEGIN[\s\S]*?(-----END[^-]*-----|$)/g, '<redacted>').replace(/EXN-SIGN[^,;\n]*/g, 'EXN-SIGN <redacted>');
}

/** Build a query string exactly as it is sent and signed (arrays: comma-joined, explode=false). */
export function query(params) {
  const parts = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    const val = Array.isArray(v) ? v.map((x) => encodeURIComponent(String(x))).join(',') : encodeURIComponent(String(v));
    parts.push(`${encodeURIComponent(k)}=${val}`);
  }
  return parts.length ? '?' + parts.join('&') : '';
}

const day10 = (v) => (v ? String(v).slice(0, 10) : null);
const dec = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function normaliseBase(v) {
  let s = String(v || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || (u.pathname && u.pathname !== '/')) return null;
    return u.origin;
  } catch { return null; }
}

export function createExnessClient({ env = {}, fetchImpl = globalThis.fetch, now = Date.now, log = console, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pageSize = 1000, maxPages = 200 } = {}) {
  const apiKey = String(env.EXNESS_PARTNER_API_KEY || '').trim();
  const secret = String(env.EXNESS_PARTNER_API_SECRET || '').trim();
  const base = normaliseBase(env.EXNESS_PARTNER_API_BASE);
  let key = null, keyError = null;
  if (apiKey && secret) { try { key = parsePrivateKey(secret); } catch (e) { keyError = e.message; } }
  const configured = Boolean(apiKey && key && base);
  if (apiKey && secret && !configured) log.warn?.(`[exness] partner API not active: ${keyError || 'EXNESS_PARTNER_API_BASE missing or invalid'}`);
  const secrets = [apiKey, secret, secret.startsWith('b64:') ? secret.slice(4) : null].filter(Boolean);
  let idemHeader = false;
  const stats = { requests: 0 };

  async function request(method, path, { body = null, attempt = 0 } = {}) {
    if (!configured) throw new ExnessError('exness_not_configured', { code: 'not_configured' });
    const text = body ? JSON.stringify(body) : '';
    const headers = signedHeaders({ apiKey, key, method, path, body: text, ts: now(), idemHeader });
    headers['User-Agent'] = 'BackComTrader-PartnerSync/1.0'; // docs: clients SHOULD identify the integration (not part of the signed data)
    if (text) headers['Content-Type'] = 'application/json';
    stats.requests++;
    let r;
    try {
      r = await fetchImpl(base + path, { method, headers, body: text || undefined, redirect: 'error', signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (attempt < 3) { await sleep(1000 * 2 ** attempt); return request(method, path, { body, attempt: attempt + 1 }); }
      throw new ExnessError(`Exness API unreachable (${scrubSecrets(e.message, secrets)})`, { code: 'network' });
    }
    const raw = await r.text();
    let j = null;
    try { j = raw ? JSON.parse(raw) : null; } catch { /* not JSON */ }
    if (r.ok) {
      if (j === null) throw new ExnessError(`Exness API HTTP ${r.status}: response is not JSON`, { status: r.status, code: 'bad_response' });
      return j;
    }
    const code = j?.code ?? null;
    const name = j?.error_message || (typeof code === 'string' ? code : null);
    const detail = j?.description || j?.message || '';
    // 3001: the server wants the (empty) EXN-IDEMPOTENCY-KEY header after all
    if (code === 3001 && !idemHeader && attempt === 0) { idemHeader = true; return request(method, path, { body, attempt: 1 }); }
    // 1001 "timestamp outside allowed window": the request reached Exness too late (or its clock was off). It was refused before
    // being processed, so signing it again with a fresh timestamp is safe, POST included. A bad key or signature is not retried.
    const staleTs = r.status === 401 && /timestamp/i.test(detail) && /window|expired|too old/i.test(detail);
    const retryable = r.status === 429 || r.status >= 500 || staleTs;
    let wait = null;
    if (r.status === 429) {
      const ra = r.headers.get?.('Retry-After');
      if (ra && /^\d+$/.test(ra)) wait = Number(ra) * 1000;
      else if (j?.retry_after && Date.parse(j.retry_after)) wait = Math.max(0, Date.parse(j.retry_after) - now());
      wait = Math.min(wait ?? 5000, 120_000);
    } else if (retryable) wait = 1000 * 2 ** attempt;
    if (retryable && attempt < 3) { await sleep(wait); return request(method, path, { body, attempt: attempt + 1 }); }
    const hint = staleTs ? ' (late request or clock, the key itself is not refused)' : r.status === 401 ? ' (key id / private key / expiry / allowed IP)' : r.status === 403 ? ' (scope: Partnership read-only "partnership.all:read")' : '';
    throw new ExnessError(scrubSecrets(`Exness API HTTP ${r.status}${name ? ' ' + (typeof code === 'number' ? `${code} ` : '') + name : ''}${detail ? ': ' + String(detail).slice(0, 200) : ''}${hint}`, secrets),
      { status: r.status, code: name || `http_${r.status}`, retryAfterMs: wait });
  }

  /** All rows of an offset-paginated report (limit/offset; stops at totals.count or a short page). */
  async function paged(path, params, size = pageSize) {
    const out = [];
    for (let page = 0, offset = 0; page < maxPages; page++) {
      const j = await request('GET', path + query({ ...params, limit: size, offset }));
      const rows = Array.isArray(j?.data) ? j.data : [];
      out.push(...rows);
      const total = Number(j?.totals?.count);
      offset += rows.length;
      if (!rows.length || rows.length < size || (Number.isFinite(total) && offset >= total)) return { rows: out, totals: j?.totals || null };
    }
    throw new ExnessError(`Exness API: more than ${maxPages} pages for ${path}`, { code: 'too_many_pages' });
  }

  return {
    configured, base, secrets, stats,
    authMode: configured ? 'ed25519' : null,
    keyIdHint: apiKey ? '…' + apiKey.slice(-4) : null,
    keyError,
    request, paged,

    /** Read-only connection test: default link, client count, latest reward day in the last 10 days. */
    async ping() {
      const link = await request('GET', PATHS.defaultLink);
      const c = await request('GET', PATHS.clients + query({ limit: 1, offset: 0 }));
      const to = new Date(now()).toISOString().slice(0, 10);
      const from = new Date(now() - 10 * 86_400_000).toISOString().slice(0, 10);
      const r = await request('GET', PATHS.rewards + query({ aggregate_by: 'day', reward_date_from: from, reward_date_to: to, limit: pageSize, offset: 0 }));
      const last = (r?.data || []).map((x) => day10(x.reward_date)).filter(Boolean).sort().at(-1) || null;
      return { default_code: link?.code || null, clients: Number(c?.totals?.count ?? (c?.data || []).length) || 0, last_reward_date: last };
    },

    /** Partner reward per client trading account per UTC day in [from, to] (GET /reports/rewards?aggregate_by=day). */
    async rewards({ from, to }) {
      const { rows } = await paged(PATHS.rewards, { aggregate_by: 'day', reward_date_from: from, reward_date_to: to });
      return rows.map((x) => ({
        date: day10(x.reward_date), account: x.client_account ? String(x.client_account) : null, client_uid: x.client_uid || null,
        partner_code: x.link_code || null, lots: dec(x.volume_lots), volume: dec(x.volume_mln_usd) * 1e6,
        // reward_usd first (the wallet is in USDT); `reward` is in the partner account currency
        reward: x.reward_usd ?? (String(x.currency || 'USD').toUpperCase() === 'USD' ? x.reward : null), currency: 'USD', email: null,
      }));
    },

    /** The partner's current tier (GET /partner-tier/partner-state): { tier_id, tier_name, tier_key (lower case, matches the lot-commission keys) }. */
    async partnerTier() {
      const r = await request('GET', PATHS.partnerState);
      const name = String(r?.tier_name || '').trim();
      return { tier_id: r?.tier_id ?? null, tier_name: name || null, tier_key: name.toLowerCase() || null };
    },

    /**
     * Reward per lot by tier for one instrument and account type (GET /lot-commission). `multipliers` is keyed by the lower-case
     * tier name; a missing key means "no rate in this answer" (not zero). Returns { symbol, account_type, multipliers }.
     */
    async lotCommission({ symbol, accountType }) {
      const r = await request('GET', PATHS.lotCommission + query({ symbol, account_type: accountType }));
      const m = r && typeof r.multipliers === 'object' && r.multipliers ? r.multipliers : {};
      const multipliers = {};
      for (const [k, v] of Object.entries(m)) { const n = Number(v); if (Number.isFinite(n)) multipliers[String(k).toLowerCase()] = n; }
      return { symbol: r?.symbol || symbol, account_type: r?.account_type || accountType, multipliers };
    },

    /**
     * Exness's own automatic rebate: which trading accounts the broker already pays back, and which link codes have an
     * automatic group. A size that cannot be read counts as paid (never risk paying the same commission twice).
     */
    async autorebates() {
      const sizeOf = (x) => { const s = x.rebate_size; const v = s && typeof s === 'object' ? Number(s.max ?? s.min) : Number(s ?? x.rebate_percent); return Number.isFinite(v) ? v : 100; };
      const [clients, groups] = [await paged(PATHS.rebateClients, {}, 100), await paged(PATHS.rebateGroups, {}, 100)];
      return {
        accounts: clients.rows.filter((x) => x.client_account).map((x) => ({ account: String(x.client_account), client_uid: x.client_uid || null, size: sizeOf(x), paid_usd: Number(x.processed_rebate_usd) || 0 })),
        codes: groups.rows.filter((x) => x.link_code && String(x.group_type).toUpperCase() === 'AUTO' && sizeOf(x) > 0).map((x) => String(x.link_code).toLowerCase()),
      };
    },

    /** POST /affiliation: is the client with this e-mail ours? (own limit: 100 requests / 60 s) */
    async affiliation(email) {
      const a = await request('POST', PATHS.affiliation, { body: { email: String(email).trim().toLowerCase() } });
      return { affiliated: Boolean(a?.affiliation), accounts: (a?.accounts || []).map(String).filter(Boolean), client_uid: a?.client_uid || null };
    },

    /** Clients report rows registered since regFrom (no e-mail: the API does not expose client contacts). */
    async clients({ regFrom = null, regTo = null } = {}) {
      const { rows } = await paged(PATHS.clients, { reg_date_from: regFrom, reg_date_to: regTo });
      return rows.filter((x) => x.client_uid).map((x) => ({
        client_uid: String(x.client_uid), reg_date: day10(x.reg_date), country: x.client_country || null, partner_account: x.partner_account || null,
        volume_lots: dec(x.volume_lots), reward_usd: dec(x.reward_usd), kyc_passed: x.kyc_passed ?? null, ftd_received: x.ftd_received ?? null, status: x.client_status || null,
      }));
    },

    /** Trading accounts (with the partner link code each is attributed through). */
    async accounts({ accounts = [], clientUid = null } = {}) {
      const params = {};
      if (accounts.length) params.client_account = accounts.slice(0, 100);
      if (clientUid) params.client_uid = [clientUid];
      const { rows } = await paged(PATHS.accounts, params);
      return rows.map((x) => ({ account: x.client_account ? String(x.client_account) : null, client_uid: x.client_uid || null, partner_code: x.partner_code || null, type: x.client_account_type || null }));
    },

    /** Is this client ours? E-mail -> POST /affiliation; MT account -> client accounts report; then the link code. */
    async findClient({ email = null, account = null, client_uid: clientUid = null } = {}) {
      let accounts = [], uid = null, matched = null, codes = [];
      if (account) {
        const rows = await this.accounts({ accounts: [String(account)] });
        if (rows.length) { matched = 'account'; uid = rows[0].client_uid; accounts = rows.map((r) => r.account); codes = rows.map((r) => r.partner_code); }
      }
      if (!matched && email) {
        const a = await this.affiliation(email);
        if (a.affiliated) { matched = 'email'; uid = a.client_uid; accounts = a.accounts; }
      }
      if (!matched && clientUid) {
        const rows = await this.accounts({ clientUid: String(clientUid).slice(0, 8) });
        if (rows.length) { matched = 'client_uid'; uid = rows[0].client_uid; accounts = rows.map((r) => r.account); codes = rows.map((r) => r.partner_code); }
      }
      if (!matched) return null;
      if (!codes.length && accounts.length) codes = (await this.accounts({ accounts })).map((r) => r.partner_code);
      const ours = codes.map((c) => String(c || '').toLowerCase()).find((c) => OUR_CODES.includes(c));
      return { matched_by: matched, client_uid: uid, accounts: [...new Set(accounts.filter(Boolean))], partner_code: ours || codes.find(Boolean) || null, email: matched === 'email' ? String(email).toLowerCase() : null };
    },
  };
}
