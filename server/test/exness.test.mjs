// Exness Partnership API (integrations/exness-partner.mjs + exness-sync.mjs, routes/admin-exness.mjs, exness-setup.mjs)
// against a mocked API (no network): Ed25519 signing, pagination, mapping to links, dry run, idempotency against manual
// imports, error/backoff, verification + auto-approve, dormancy without keys, and that no key ever reaches logs/state.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createPublicKey, verify as edVerify, createHash } from 'node:crypto';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { createExnessClient, parsePrivateKey, signedHeaders, scrubSecrets, query } from '../integrations/exness-partner.mjs';
import { backoffMs } from '../integrations/exness-sync.mjs';
import { Jobs } from '../jobs.mjs';
import { runSetup, extractSecret } from '../exness-setup.mjs';

const PW = 'Secret123';
const API_KEY = 'exnsk-TESTKEYID0123456789abcdef';
const BASE = 'https://partner-api.example.test';

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32);
  const pub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  return { privateKey, publicKey, hex: Buffer.concat([seed, pub]).toString('hex'), pem: privateKey.export({ format: 'pem', type: 'pkcs8' }) };
}
const KP = keyPair();

/**
 * Mock Exness Partnership API. Verifies every signature (EXN-DATA fields = headers, path+query as sent, body hash,
 * Ed25519 against KP.publicKey). `rewards`, `accounts`, `affiliation` are mutable fixtures; `fail` queues responses.
 */
function mockExness() {
  const m = { calls: [], fail: [], rewards: [], accounts: [], affiliation: {}, clients: 42, clientRows: [], affiliationAsked: [], rebateClients: [], rebateGroups: [] };
  m.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const pathQ = u.pathname + u.search;
    const h = init.headers || {};
    m.calls.push({ method: init.method, path: pathQ, headers: h });
    const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
    const data = JSON.parse(Buffer.from(h['EXN-DATA'] || '', 'base64url').toString('utf8') || '{}');
    const bodyHash = createHash('sha256').update(init.body || '').digest('base64url');
    const sigOk = h['EXN-SIGN'] && edVerify(null, Buffer.from(h['EXN-DATA'], 'base64url'), KP.publicKey, Buffer.from(h['EXN-SIGN'], 'base64url'));
    if (!sigOk || data.api_key !== h['EXN-API-KEY'] || String(data.timestamp) !== h['EXN-TIMESTAMP'] || data.sign_version !== 1 || h['EXN-SIGN-VERSION'] !== '1'
      || data.method !== init.method || data.path !== pathQ || data.body_hash !== bodyHash || data.idempotency_key !== '' || /=/.test(h['EXN-DATA'] + h['EXN-SIGN'])) {
      return json(401, { code: 1001, error_message: 'AUTH_INVALID_SIGNATURE', description: 'signature verification failed' });
    }
    if (m.fail.length) { const f = m.fail.shift(); return json(f.status, f.body, f.headers); }
    const q = u.searchParams;
    const page = (rows) => {
      const limit = Number(q.get('limit') || 100), offset = Number(q.get('offset') || 0);
      return json(200, { data: rows.slice(offset, offset + limit), totals: { count: rows.length } });
    };
    if (u.pathname === '/v1/partnership/partner/default-link') return json(200, { code: 'bc1000', url: 'https://www.exness.com/a/bc1000' });
    if (u.pathname === '/v1/partnership/reports/clients') {
      if (q.get('reg_date_from')) return page(m.clientRows.filter((c) => c.reg_date >= q.get('reg_date_from')));
      if (q.get('limit') === '1') return json(200, { data: [{}], totals: { count: m.clients } });   // the connection test
      return page(m.clientRows);                                                                     // unfiltered: every client
    }
    if (u.pathname === '/v1/partnership/reports/rewards') {
      assert.equal(q.get('aggregate_by'), 'day');
      const from = q.get('reward_date_from'), to = q.get('reward_date_to');
      return page(m.rewards.filter((r) => r.reward_date.slice(0, 10) >= from && r.reward_date.slice(0, 10) <= to));
    }
    if (u.pathname === '/v1/partnership/reports/clients/accounts') {
      const accts = (q.get('client_account') || '').split(',').filter(Boolean);
      const cu = q.get('client_uid');
      return page(m.accounts.filter((a) => (!accts.length || accts.includes(a.client_account)) && (!cu || a.client_uid === cu)));
    }
    if (u.pathname === '/v1/partnership/autorebates/clients') return page(m.rebateClients);
    if (u.pathname === '/v1/partnership/autorebates/groups') return page(m.rebateGroups);
    if (u.pathname === '/v1/partnership/affiliation' && init.method === 'POST') {
      const asked = JSON.parse(init.body).email;
      m.affiliationAsked.push(asked);
      const a = m.affiliation[asked];
      return json(200, a ? { affiliation: true, accounts: a.accounts, client_uid: a.client_uid } : { affiliation: false, accounts: [], client_uid: null });
    }
    return json(404, { code: 'NotFound', message: 'Not found.' });
  };
  return m;
}
const rw = (date, account, reward, extra = {}) => ({ reward_date: `${date}T00:00:00Z`, client_account: account, client_uid: 'abcd1234', link_code: 'bc1000', volume_lots: 1.5, volume_mln_usd: 0.15, reward: reward, reward_usd: reward, currency: 'USD', orders_count: 3, ...extra });

describe('Exness client: signing, keys, pagination, errors', () => {
  test('signs EXN-DATA with Ed25519 (128-hex generated key and PEM), base64url without padding', () => {
    const k = parsePrivateKey(KP.hex);
    const h = signedHeaders({ apiKey: API_KEY, key: k, method: 'get', path: '/v1/partnership/reports/rewards?aggregate_by=day', ts: 1773656070123 });
    const payload = JSON.parse(Buffer.from(h['EXN-DATA'], 'base64url'));
    assert.deepEqual(payload, { api_key: API_KEY, idempotency_key: '', timestamp: 1773656070123, sign_version: 1, method: 'GET', path: '/v1/partnership/reports/rewards?aggregate_by=day', body_hash: '47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU' });
    assert.ok(edVerify(null, Buffer.from(h['EXN-DATA'], 'base64url'), KP.publicKey, Buffer.from(h['EXN-SIGN'], 'base64url')));
    assert.equal(h['EXN-TIMESTAMP'], '1773656070123');
    assert.ok(!/=/.test(h['EXN-DATA']) && !/=/.test(h['EXN-SIGN']));
    // same signature from the PEM form and the "b64:" stored form
    const fromPem = parsePrivateKey('b64:' + Buffer.from(KP.pem).toString('base64'));
    assert.equal(createPublicKey(fromPem).export({ format: 'der', type: 'spki' }).toString('hex'), KP.publicKey.export({ format: 'der', type: 'spki' }).toString('hex'));
    // a key whose public half does not match its seed (copied incompletely / two keys mixed) is refused, without echoing it
    const bad = KP.hex.slice(0, 64) + keyPair().hex.slice(64);
    assert.throws(() => parsePrivateKey(bad), (e) => /public half/.test(e.message) && !e.message.includes(bad.slice(0, 20)));
    assert.throws(() => parsePrivateKey('not-a-key'), /format not recognised/);
    assert.equal(query({ a: ['1', '2'], b: '2026-11-30', c: null }), '?a=1,2&b=2026-11-30');
  });

  test('paginates with limit/offset until totals.count', async () => {
    const m = mockExness();
    for (let i = 0; i < 5; i++) m.rewards.push(rw('2026-11-30', String(1000 + i), '1.00'));
    const c = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE }, fetchImpl: m.fetch, pageSize: 2 });
    assert.equal(c.configured, true);
    const rows = await c.rewards({ from: '2026-11-30', to: '2026-11-30' });
    assert.equal(rows.length, 5);
    assert.deepEqual(m.calls.map((x) => new URL(BASE + x.path).searchParams.get('offset')), ['0', '2', '4']);
    assert.deepEqual(rows[0], { date: '2026-11-30', account: '1000', client_uid: 'abcd1234', partner_code: 'bc1000', lots: 1.5, volume: 150000, reward: '1.00', currency: 'USD', email: null });
  });

  test('429 honours Retry-After, 5xx backs off and gives up, 3001 retries with the empty idempotency header', async () => {
    const m = mockExness();
    const slept = [];
    const c = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE }, fetchImpl: m.fetch, sleep: async (ms) => { slept.push(ms); } });
    m.fail.push({ status: 429, body: { code: 'Throttled', message: 'Too many requests.' }, headers: { 'Retry-After': '2' } });
    assert.equal((await c.ping()).clients, 42);
    assert.deepEqual(slept, [2000]);
    m.fail.push(...Array(4).fill({ status: 504, body: { code: 'ServiceTransportError', message: 'timeout' } }));
    await assert.rejects(c.rewards({ from: '2026-11-30', to: '2026-11-30' }), (e) => e.status === 504 && /ServiceTransportError/.test(e.message));
    assert.deepEqual(slept.slice(1), [1000, 2000, 4000]);
    m.fail.push({ status: 400, body: { code: 3001, error_message: 'REQUEST_INVALID_PARAMETERS', description: 'EXN-IDEMPOTENCY-KEY header missing' } });
    await c.ping();
    assert.equal(m.calls.at(-1).headers['EXN-IDEMPOTENCY-KEY'], '');
    // 401 is not retried and its message carries no key material even when the server echoes it
    m.fail.push({ status: 401, body: { code: 1000, error_message: 'AUTH_INVALID_API_KEY', description: `unknown key ${API_KEY} ${KP.hex}` } });
    await assert.rejects(c.ping(), (e) => e.status === 401 && /AUTH_INVALID_API_KEY/.test(e.message) && !e.message.includes(API_KEY) && !e.message.includes(KP.hex.slice(0, 32)));
  });

  test('401 "timestamp outside allowed window" is signed again with a fresh timestamp; it gives up after 3 retries', async () => {
    const m = mockExness();
    const slept = [];
    let clock = 1_800_000_000_000;
    const c = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE }, fetchImpl: m.fetch, now: () => clock, sleep: async (ms) => { slept.push(ms); clock += ms; } });
    const late = { status: 401, body: { code: 1001, error_message: 'AUTH_INVALID_SIGNATURE', description: 'timestamp outside allowed window' } };
    m.fail.push(late);
    assert.equal((await c.affiliation('a@example.com')).affiliated, false);
    assert.deepEqual(slept, [1000]);
    assert.equal(Number(m.calls[1].headers['EXN-TIMESTAMP']) - Number(m.calls[0].headers['EXN-TIMESTAMP']), 1000);
    m.fail.push(...Array(4).fill(late));
    await assert.rejects(c.ping(), (e) => e.status === 401 && /timestamp outside allowed window \(late request or clock/.test(e.message));
    assert.deepEqual(slept.slice(1), [1000, 2000, 4000]);
    // any other signature problem still fails at once
    const n = m.calls.length;
    m.fail.push({ status: 401, body: { code: 1001, error_message: 'AUTH_INVALID_SIGNATURE', description: 'signature verification failed' } });
    await assert.rejects(c.ping(), /key id \/ private key/);
    assert.equal(m.calls.length, n + 1);
  });

  test('no keys: not configured and never calls the network', async () => {
    let calls = 0;
    const c = createExnessClient({ env: {}, fetchImpl: async () => { calls++; throw new Error('no'); } });
    assert.equal(c.configured, false);
    await assert.rejects(c.ping(), /not_configured/);
    const half = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex }, fetchImpl: async () => { calls++; }, log: { warn() {} } });
    assert.equal(half.configured, false, 'host missing');
    assert.equal(calls, 0);
    assert.equal(scrubSecrets(`x ${API_KEY} y ${KP.hex}`), 'x exnsk-<redacted> y <redacted>');
  });
});

describe('Exness sync and verification (app)', () => {
  let t, root, alice, bob, carol, exId, m, logs, fxAlice, fxBob;
  const verified = async (email) => {
    await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
  };
  const login = async (email) => { const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200); return c; };
  const wallet = async (c) => (await c.get('/api/user/wallet')).body.data.balance;

  before(async () => {
    t = await startApp({ google: false });
    for (const e of ['admin@example.com', 'alice@example.com', 'bob@example.com', 'carol@example.com']) await verified(e);
    root = await login('admin@example.com'); alice = await login('alice@example.com'); bob = await login('bob@example.com'); carol = await login('carol@example.com');
    exId = (await alice.get('/api/exchanges?paginate=false')).body.data.find((e) => e.slug === 'exness').id;
    logs = [];
    const cap = (...a) => logs.push(a.join(' '));
    t.app.exness.app.log = { log: cap, info: cap, warn: cap, error: cap }; // createApp returns a shallow copy: reach the live app
  });
  after(async () => { await t.close(); });

  test('dormant without keys: no jobs, panel says not configured, buttons answer 503', async () => {
    assert.equal(t.app.exness.configured, false);
    assert.ok(!('exness_sync' in t.app.jobs.defs) && !('exness_verify' in t.app.jobs.defs));
    const s = (await root.get('/api/admin/integrations/exness')).body.data;
    assert.equal(s.configured, false);
    assert.equal(s.settings.dry_run, true);
    assert.equal(s.settings.auto_approve, false);
    assert.equal((await root.post('/api/admin/integrations/exness/test', {})).status, 503);
    assert.equal((await t.client().get('/api/health')).body.data.exness, 'not_configured');
    // linking an Exness account without keys does nothing extra
    const r = await carol.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { mt5_account: '33330000' } });
    assert.equal(r.status, 201);
    await new Promise((res) => setTimeout(res, 20));
    assert.equal(t.app.exness.checkFor(r.body.data.id), null);
    await carol.req('DELETE', `/api/user/user-forex-exchanges/${r.body.data.id}`);
  });

  test('configure (mock), links: account check + e-mail check shown on the approval screen', async () => {
    m = mockExness();
    const env = { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE, EXNESS_PARTNER_KEY_EXPIRES: '2026-12-10' };
    // the live app's ExnessSync gets a configured client (what a restart after exness-setup.mjs does) and its jobs
    t.app.exness.client = createExnessClient({ env, fetchImpl: m.fetch, now: t.app.now, sleep: async () => {}, pageSize: 2, log: t.app.exness.app.log });
    t.app.exness.keyExpires = env.EXNESS_PARTNER_KEY_EXPIRES;
    Object.assign(t.app.jobs.defs, new Jobs(t.app.exness.app).defs);
    assert.ok('exness_sync' in t.app.jobs.defs && 'exness_verify' in t.app.jobs.defs);
    m.accounts.push({ client_account: '11110000', client_uid: 'aaaa1111', partner_code: 'bc1000' }, { client_account: '22220000', client_uid: 'bbbb2222', partner_code: 'doitacsan' });
    m.affiliation['alice.exness@example.com'] = { accounts: ['11110000'], client_uid: 'aaaa1111' };
    m.affiliation['bob.exness@example.com'] = { accounts: ['22220000'], client_uid: 'bbbb2222' };
    // the whole customer step: link by broker e-mail, then the 6-digit code that went to that address
    const linkByEmail = async (client, email) => {
      const made = await client.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { email } });
      assert.equal(made.status, 201, made.text);
      const mail = (await t.mails()).filter((x) => x.to === email).at(-1);
      assert.equal((await client.post(`/api/user/user-forex-exchanges/${made.body.data.id}/verify-email`, { code: /\b(\d{6})\b/.exec(mail.subject)[1] })).status, 200);
      return made.body.data.id;
    };
    // an account number alone is no longer a way to link an Exness account
    assert.equal((await alice.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { mt5_account: '11110000' } })).status, 422);
    fxAlice = await linkByEmail(alice, 'alice.exness@example.com');
    fxBob = await linkByEmail(bob, 'bob.exness@example.com');
    await new Promise((res) => setTimeout(res, 40)); // fire-and-forget checks
    const list = (await root.get('/api/admin/user-forex-exchanges?status=pending')).body.data.user_forex_exchanges;
    const a = list.find((x) => x.id === fxAlice), b = list.find((x) => x.id === fxBob);
    assert.equal(a.exness_check.under_partner, true);
    assert.equal(a.exness_check.partner_code, 'bc1000');
    assert.equal(a.exness_check.matched_by, 'email');
    assert.equal(b.exness_check.matched_by, 'email');
    assert.deepEqual(b.exness_check.accounts, ['22220000']);
    assert.equal(b.exness_check.partner_code, 'doitacsan');
    assert.equal(b.exness_check.code_ok, true);
    // auto-approve is OFF by default: still pending
    assert.equal(a.status, 'pending');
    // an e-mail that is not a client
    const c = await linkByEmail(carol, 'carol.none@example.com');
    const chk = (await root.post(`/api/admin/user-forex-exchanges/${c}/exness-check`, {})).body.data;
    assert.equal(chk.found, false);
    assert.equal(chk.under_partner, false);
    // the customer never sees the check
    assert.equal((await carol.get(`/api/user/user-forex-exchanges/${c}`)).body.data.exness_check, undefined);
    const refused = await root.req('PATCH', `/api/admin/user-forex-exchanges/${c}/status`, { json: { status: 'approved' } });
    assert.equal(refused.status, 409);
    assert.match(refused.text, /exness_not_our_client/);
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${c}/status`, { json: { status: 'rejected', reject_reason: 'Không thuộc IB' } });
    for (const id of [fxAlice, fxBob]) assert.equal((await root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved' } })).status, 200);
  });

  test('status + connection test (expiry reminder 14 days before)', async () => {
    const s = (await root.get('/api/admin/integrations/exness')).body.data;
    assert.equal(s.configured, true);
    assert.equal(s.key_id, '…cdef');
    assert.equal(s.key_expires, '2026-12-10');
    assert.equal(s.key_expiry_warning, true);
    assert.ok(!JSON.stringify(s).includes(API_KEY) && !JSON.stringify(s).includes(KP.hex.slice(0, 40)));
    m.rewards.push(rw('2026-11-28', '11110000', '3.00'));
    const r = (await root.post('/api/admin/integrations/exness/test', {})).body.data;
    assert.deepEqual([r.ok, r.clients, r.last_reward_date], [true, 42, '2026-11-28']);
  });

  test('dry run maps accounts (MT account, e-mail link via the API accounts) and credits nothing', async () => {
    m.rewards.length = 0;
    m.rewards.push(rw('2026-11-30', '11110000', '4.00'), rw('2026-11-30', '11110000', '1.00', { client_account_type: 'pro' }), rw('2026-11-30', '22220000', '2.50'),
      rw('2026-11-30', '55550000', '7.00'), rw('2026-11-30', '66660000', '0'));
    const before = await wallet(alice);
    const r = (await root.post('/api/admin/integrations/exness/dry-run', { from: '2026-11-30', to: '2026-11-30' })).body.data;
    assert.equal(r.dry_run, true);
    const by = Object.fromEntries(r.rows.map((x) => [x.account, x]));
    assert.equal(by['11110000'].status, 'would_credit');
    assert.equal(by['11110000'].commission, 5, 'two rows of one account-day are summed');
    assert.equal(by['11110000'].cashback, 5, 'Exness ib_share_pct 100');
    assert.equal(by['22220000'].status, 'would_credit');
    assert.equal(by['22220000'].matched_by, 'api_check');
    assert.equal(by['55550000'].status, 'no_link');
    assert.equal(by['66660000'].status, 'zero');
    assert.equal(r.cashback, 7.5);
    assert.equal(r.no_link_commission, 7);
    assert.equal(await wallet(alice), before);
    assert.equal(t.app.db.prepare(`SELECT COUNT(*) AS n FROM affiliate_data WHERE source = 'api'`).get().n, 0);
    assert.equal((await root.get('/api/admin/integrations/exness')).body.data.last_preview.would_credit, 2);
    // "Đồng bộ ngay" while dry run is on is still a dry run
    const s = (await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-30', to: '2026-11-30' })).body.data;
    assert.equal(s.dry_run, true);
    assert.equal(await wallet(alice), before);
  });

  test('live sync credits once with the manual-import idempotency key; manual import of the same period is refused', async () => {
    const boss = alice; // non-root cannot switch dry run off
    assert.equal((await boss.req('PUT', '/api/admin/integrations/exness/settings', { json: { dry_run: false } })).status, 403);
    assert.equal((await root.req('PUT', '/api/admin/integrations/exness/settings', { json: { dry_run: false } })).body.data.settings.dry_run, false);
    const r = (await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-30', to: '2026-11-30' })).body.data;
    assert.equal(r.dry_run, false);
    assert.equal(r.credited, 2);
    assert.equal(await wallet(alice), '5.00');
    assert.equal(await wallet(bob), '2.50');
    const tx = t.app.db.prepare(`SELECT * FROM transactions WHERE idem_key = ?`).get(`aff:${exId}:11110000:2026-11-30:2026-11-30`);
    assert.equal(tx.source, 'api_batch');
    assert.equal(tx.amount_cents, 500);
    // bob's e-mail link learned its MT account
    assert.equal(t.app.db.prepare('SELECT account_number FROM user_forex_exchanges WHERE id = ?').get(fxBob).account_number, '22220000');
    // customer notified (in-app notification / mail)
    assert.ok((await t.mails()).some((x) => x.to === 'alice@example.com' && /5(\.00)?/.test(x.subject + x.text)));
    // running again: nothing twice
    const again = (await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-30', to: '2026-11-30' })).body.data;
    assert.equal(again.credited, 0);
    assert.equal(again.duplicate, 2);
    assert.equal(await wallet(alice), '5.00');
    // a manual import covering that day (monthly report) is flagged duplicate_period for that account
    const csv = 'uid,trading_volume,fee_profit\n11110000,10,30\n';
    const b = '----x' + Date.now();
    const mp = Buffer.concat([
      ...Object.entries({ exchange_id: exId, import_time_from: '2026-11-01', import_time_to: '2026-11-30' }).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)),
      Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="m.csv"\r\nContent-Type: text/csv\r\n\r\n${csv}\r\n--${b}--\r\n`),
    ]);
    const pv = (await root.req('POST', '/api/admin/affiliate/preview-excel', { body: mp, headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } })).body.data;
    assert.equal(pv.rows[0].status, 'duplicate_period');
    assert.equal(pv.rows[0].duplicate.source, 'api');
  });

  test('a day already imported by hand is skipped by the API sync (no double credit)', async () => {
    // manual import for 2026-11-29 (alice 3.00), then the API reports the same account-day
    const u = t.app.db.prepare(`SELECT id FROM users WHERE email = 'alice@example.com'`).get();
    const exchange = t.app.db.prepare('SELECT * FROM exchanges WHERE id = ?').get(exId);
    const link = t.app.db.prepare('SELECT * FROM user_forex_exchanges WHERE id = ?').get(fxAlice);
    t.app.affiliate.creditRow(exchange, { uid: '11110000', user: { id: u.id }, link_id: link.id, cashback_cents: 300,
      _rec: { trading_volume: 0, lots: 1, fee_profit_cents: 300, acc_fee_cents: 0 }, _calc: { exchange_rebate_cents: 0, fee_cents: 300 } }, { from: '2026-11-29', to: '2026-11-29', source: 'file' });
    assert.equal(await wallet(alice), '8.00');
    m.rewards.push(rw('2026-11-29', '11110000', '3.00'));
    const r = (await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-29', to: '2026-11-29' })).body.data;
    assert.equal(r.credited, 0);
    assert.equal(r.rows[0].status, 'duplicate');
    assert.match(r.rows[0].duplicate_of, /file/);
    assert.equal(await wallet(alice), '8.00');
  });

  test('daily job: catch-up from the cursor, cursor moves only live; failure backs off', async () => {
    const ex = t.app.exness;
    ex.saveState({ cursor: '2026-11-30' });
    t.advance(2 * 86_400_000); // now 2026-12-03 03:00 UTC = 10:00 ICT: days 12-01 and 12-02 are due
    assert.deepEqual(ex.pendingDays(), { from: '2026-12-01', to: '2026-12-02' });
    m.rewards.push(rw('2026-12-01', '11110000', '1.00'), rw('2026-12-02', '11110000', '2.00'));
    assert.equal(ex.due(t.app.now(), null), true);
    const res = await t.app.jobs.run('exness_sync');
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.info.credited, 2);
    assert.equal(ex.state().cursor, '2026-12-02');
    assert.equal(await wallet(alice), '11.00');
    assert.equal(ex.due(t.app.now(), t.app.now()), false, 'once a day');
    // next day: Exness is down -> failure recorded, retried with backoff, cursor unchanged
    t.advance(86_400_000);
    m.fail.push(...Array(8).fill({ status: 503, body: { code: 2, error_message: 'SYSTEM_TEMPORARY_UNAVAILABLE' } }));
    const bad = await t.app.jobs.run('exness_sync');
    assert.equal(bad.ok, false);
    assert.equal(ex.state().fails, 1);
    assert.equal(ex.state().cursor, '2026-12-02');
    assert.equal(ex.due(t.app.now() + 10 * 60_000, t.app.now()), false);
    assert.equal(ex.due(t.app.now() + backoffMs(1), t.app.now()), true);
    m.fail.length = 0;
    t.advance(backoffMs(1));
    assert.equal((await t.app.jobs.run('exness_sync')).ok, true);
    assert.equal(ex.state().fails, 0);
    assert.equal(ex.state().cursor, '2026-12-03');
    // dry run: preview only, cursor stays
    await root.req('PUT', '/api/admin/integrations/exness/settings', { json: { dry_run: true } });
    t.advance(86_400_000);
    m.rewards.push(rw('2026-12-04', '11110000', '9.00'));
    const d = await t.app.jobs.run('exness_sync');
    assert.equal(d.info.dry_run, true);
    assert.equal(ex.state().cursor, '2026-12-03');
    assert.equal(await wallet(alice), '11.00');
  });

  test('auto-approve (owner toggle): matching link with a proven e-mail is approved, others wait', async () => {
    await root.req('PUT', '/api/admin/integrations/exness/settings', { json: { auto_approve: true } });
    m.affiliation['carol.ex@example.com'] = { accounts: ['77770000'], client_uid: 'cccc7777' };
    m.accounts.push({ client_account: '77770000', client_uid: 'cccc7777', partner_code: 'bc1000' }, { client_account: '88880000', client_uid: 'dddd8888', partner_code: 'bc1000' });
    // e-mail link: approved after the customer confirms the e-mail code
    const em = (await carol.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { email: 'carol.ex@example.com' } })).body.data.id;
    await new Promise((res) => setTimeout(res, 30));
    assert.equal(t.app.db.prepare('SELECT status FROM user_forex_exchanges WHERE id = ?').get(em).status, 'pending');
    const mail = (await t.mails()).filter((x) => x.to === 'carol.ex@example.com').at(-1);
    const code = /\b(\d{6})\b/.exec(mail.subject)[1];
    assert.equal((await carol.post(`/api/user/user-forex-exchanges/${em}/verify-email`, { code })).status, 200);
    await new Promise((res) => setTimeout(res, 30));
    const row = t.app.db.prepare('SELECT status, account_number FROM user_forex_exchanges WHERE id = ?').get(em);
    assert.deepEqual([row.status, row.account_number], ['approved', '77770000']);
    const vipMail = (await t.mails()).filter((m) => m.to === 'carol@example.com' && m.subject.includes('VIP'));
    assert.equal(vipMail.length, 1);
    assert.match(vipMail[0].text, /https:\/\/t\.me\/backcomtrader_vn/);
    await root.req('PUT', '/api/admin/integrations/exness/settings', { json: { auto_approve: false } });
  });

  test('keys never reach logs, stored state, settings or API answers', async () => {
    m.fail.push({ status: 401, body: { code: 1000, error_message: 'AUTH_INVALID_API_KEY', description: `key ${API_KEY} secret ${KP.hex}` } });
    const r = (await root.post('/api/admin/integrations/exness/test', {})).body.data;
    assert.equal(r.ok, false);
    const everything = [
      JSON.stringify(r), logs.join('\n'),
      JSON.stringify(t.app.db.prepare('SELECT * FROM settings').all()),
      JSON.stringify(t.app.db.prepare('SELECT * FROM job_runs').all()),
      JSON.stringify(t.app.db.prepare('SELECT * FROM audit_log').all()),
      JSON.stringify(t.app.db.prepare('SELECT * FROM exness_api_checks').all()),
      JSON.stringify((await root.get('/api/admin/integrations/exness')).body),
      JSON.stringify((await root.get('/api/admin/integrations')).body),
    ].join('\n');
    assert.ok(!everything.includes(API_KEY), 'key id leaked');
    assert.ok(!everything.includes(KP.hex.slice(0, 32)), 'private key leaked');
    assert.ok(!everything.includes(KP.hex.slice(64, 96)), 'public half leaked');
  });
});

describe('Exness auto-detection (customer registered at Exness under our link)', () => {
  let t, root, m, ex, exId;
  const reg = async (email) => {
    await t.client().post('/api/auth/register', { name: 'u' + Math.random().toString(36).slice(2, 7), email, password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
  };
  const login = async (email) => { const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200); return c; };
  const uid = (email) => t.app.db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase()).id;
  const links = (email) => t.app.db.prepare('SELECT * FROM user_forex_exchanges WHERE user_id = ?').all(uid(email));

  before(async () => {
    t = await startApp({ google: false });
    for (const e of ['admin@example.com', 'Dave.Mixed@Example.com', 'erin@example.com', 'frank@example.com', 'gina@example.com']) await reg(e);
    root = await login('admin@example.com');
    m = mockExness();
    ex = t.app.exness;
    exId = t.app.db.prepare(`SELECT id FROM exchanges WHERE slug = 'exness'`).get().id;
    // gina linked account 44440000 by hand before the Partnership API was switched on
    const gina = await login('gina@example.com');
    assert.equal((await gina.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { mt5_account: '44440000' } })).status, 201);
    ex.client = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE }, fetchImpl: m.fetch, now: t.app.now, sleep: async () => {} });
    ex.sleep = async () => {};
    m.clientRows.push({ client_uid: 'dddd0001', reg_date: '2026-11-30', client_country: 'VN', volume_lots: 0, reward_usd: '0' }, { client_uid: 'ffff0001', reg_date: '2026-11-30' }, { client_uid: 'xxxx0009', reg_date: '2026-11-29', client_country: 'VN' });
    m.affiliation['dave.mixed@example.com'] = { accounts: ['12340000', '12340001'], client_uid: 'dddd0001' };
    m.affiliation['frank@example.com'] = { accounts: ['44440000'], client_uid: 'ffff0001' };
    m.accounts.push({ client_account: '12340000', client_uid: 'dddd0001', partner_code: 'bc1000' }, { client_account: '12340001', client_uid: 'dddd0001', partner_code: 'bc1000' }, { client_account: '44440000', client_uid: 'ffff0001', partner_code: 'doitacsan' });
  });
  after(async () => { await t.close(); });

  test('single match by verified e-mail (case/whitespace-insensitive) creates one pending link with the accounts; no match / conflict create nothing', async () => {
    const r = await ex.autoDetect();
    assert.equal(r.new_clients, 3);
    assert.equal(r.linked, 1);
    assert.equal(r.conflicts, 1, 'frank: account already linked by gina');
    assert.ok(m.affiliationAsked.includes('dave.mixed@example.com'));
    assert.ok(m.affiliationAsked.every((e) => e === e.trim().toLowerCase()));
    const [l] = links('dave.mixed@example.com');
    assert.equal(l.status, 'pending', 'auto-approve is off by default');
    assert.equal(l.account_number, '12340000');
    assert.ok(l.email_verified_at);
    assert.deepEqual(JSON.parse(l.connection_data).accounts, ['12340000', '12340001']);
    const chk = (await root.get('/api/admin/user-forex-exchanges?status=pending')).body.data.user_forex_exchanges.find((x) => x.id === l.id).exness_check;
    assert.deepEqual([chk.matched_by, chk.partner_code, chk.under_partner], ['auto_detect', 'bc1000', true]);
    assert.equal(links('erin@example.com').length, 0);
    assert.equal(links('frank@example.com').length, 0);
    const n = t.app.db.prepare(`SELECT * FROM notifications WHERE user_id = ? AND type = 'forex_detected'`).all(uid('dave.mixed@example.com'));
    assert.equal(n.length, 1);
    assert.match(n[0].message, /Đã nhận diện tài khoản Exness 12340000/);
    // the client nobody matched is listed for the owner; matched ones are not
    const list = (await root.get('/api/admin/integrations/exness/clients')).body.data;
    assert.deepEqual(list.items.map((x) => x.client_uid), ['xxxx0009'], 'frank (conflict) is a known user; dave matched');
  });

  test('idempotent: a second run creates nothing and does not re-ask recently checked users', async () => {
    const asked = m.affiliationAsked.length;
    const r = await ex.autoDetect();
    assert.equal(r.linked, 0);
    assert.equal(r.checked, 0);
    assert.equal(m.affiliationAsked.length, asked);
    assert.equal(links('dave.mixed@example.com').length, 1);
  });

  test('auto-approve ON: a new matching user is approved; a rejected link is never recreated', async () => {
    t.app.exness.saveSettings({ auto_approve: true });
    await reg('ivy@example.com');
    m.affiliation['ivy@example.com'] = { accounts: ['56780000'], client_uid: 'iiii0001' };
    m.accounts.push({ client_account: '56780000', client_uid: 'iiii0001', partner_code: 'bc1000' });
    m.clientRows.push({ client_uid: 'iiii0001', reg_date: '2026-12-01' });
    const r = await ex.autoDetect();
    assert.equal(r.linked, 1);
    assert.equal(links('ivy@example.com')[0].status, 'approved');
    // dave's link is rejected by the admin; a week later he is not touched again
    const dave = links('dave.mixed@example.com')[0];
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${dave.id}/status`, { json: { status: 'rejected', reject_reason: 'test' } });
    t.advance(8 * 86_400_000);
    const mark = m.affiliationAsked.length;
    const again = await ex.autoDetect();
    const askedNow = m.affiliationAsked.slice(mark);
    assert.equal(links('dave.mixed@example.com').length, 1);
    assert.ok(!askedNow.includes('dave.mixed@example.com'), JSON.stringify(askedNow));
    // erin (not a client) is asked again after a week
    assert.ok(askedNow.includes('erin@example.com'), JSON.stringify(again));
    t.app.exness.saveSettings({ auto_approve: false });
  });

  test('auto-detect OFF: no calls', async () => {
    t.app.exness.saveSettings({ auto_detect: false });
    const calls = m.calls.length;
    assert.deepEqual(await ex.autoDetect(), { skipped: 'auto_detect_off' });
    assert.equal(m.calls.length, calls);
    t.app.exness.saveSettings({ auto_detect: true });
  });
});

describe('exness-setup.mjs', () => {
  function io(answers) {
    const outLines = [];
    const q = [...answers];
    return { out: (s = '') => outLines.push(s), read: async () => q.shift() ?? '', lines: outLines };
  }
  function memFs() {
    const files = new Map();
    return { files, readFileSync: (p) => { if (!files.has(p)) throw new Error('ENOENT'); return files.get(p); }, writeFileSync: (p, d) => files.set(p, d), chmodSync() {}, mkdirSync() {} };
  }

  test('pasted 128-hex key: test call, prints only the summary, writes the env file, never echoes the key', async () => {
    const m = mockExness();
    m.rewards.push(rw(new Date().toISOString().slice(0, 10), '1', '1.00'));
    const fs = memFs();
    fs.files.set('/etc/x/api.env', 'PORT=4700\nSMTP_USER=a@b.c\n');
    const x = io([API_KEY, KP.hex, BASE, '2027-12-01']);
    const code = await runSetup({ args: [], read: x.read, out: x.out, fetchImpl: m.fetch, target: '/etc/x/api.env', fs, isTTY: false });
    assert.equal(code, 0, x.lines.join('\n'));
    assert.ok(x.lines.some((l) => /^ok: 42 clients, last reward date \d{4}-\d{2}-\d{2}/.test(l)), x.lines.join('\n'));
    const body = fs.files.get('/etc/x/api.env');
    assert.match(body, /^PORT=4700$/m);
    assert.match(body, /^SMTP_USER=a@b.c$/m);
    assert.match(body, new RegExp(`^EXNESS_PARTNER_API_SECRET=${KP.hex}$`, 'm'));
    assert.match(body, /^EXNESS_PARTNER_API_BASE=https:\/\/partner-api.example.test$/m);
    assert.match(body, /^EXNESS_PARTNER_KEY_EXPIRES=2027-12-01$/m);
    const printed = x.lines.join('\n');
    assert.ok(!printed.includes(API_KEY) && !printed.includes(KP.hex.slice(0, 32)));
  });

  test('PEM block / JSON key file content is accepted; a failing test call writes nothing and shows no key', async () => {
    assert.equal(extractSecret(KP.pem), 'b64:' + Buffer.from(KP.pem.replace(/\r/g, '').trim() + '\n').toString('base64'));
    assert.equal(extractSecret(JSON.stringify({ api_key: API_KEY, private_key: KP.hex })), KP.hex);
    assert.equal(extractSecret('hello'), null);
    const m = mockExness();
    m.fail.push({ status: 401, body: { code: 1000, error_message: 'AUTH_INVALID_API_KEY', description: `bad ${API_KEY}` } });
    const fs = memFs();
    const x = io([API_KEY, KP.pem, BASE, '']);
    const code = await runSetup({ args: [], read: x.read, out: x.out, fetchImpl: m.fetch, target: '/etc/x/api.env', fs, isTTY: false });
    assert.equal(code, 1);
    assert.equal(fs.files.size, 0);
    const printed = x.lines.join('\n');
    assert.match(printed, /AUTH_INVALID_API_KEY/);
    assert.ok(!printed.includes(API_KEY) && !printed.includes('PRIVATE KEY'));
  });
});

describe('Exness: backfill, new accounts of a proven client, customer answer, overview', () => {
  test('first client pull lists everybody, later ones only new; a proven client keeps matching on a new account', async (context) => {
    const m = mockExness();
    const t = await startApp({ google: false, fetchImpl: m.fetch, env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE } });
    context.after(() => t.close());
    const ex = t.app.exness;
    const asked = [];
    ex.client.clients = async (p) => { asked.push(p.regFrom); return [{ client_uid: 'abcd1234', reg_date: '2020-01-01', country: 'VN' }]; };
    assert.equal(await ex.pullClients(), 1);
    await ex.pullClients();
    assert.equal(asked[0], null);
    assert.match(asked[1], /^\d{4}-\d{2}-\d{2}$/);

    const exchange = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'exness'").get();
    const user = Number(t.app.db.prepare("INSERT INTO users (email, name, email_verified_at, created_at, updated_at, uid) VALUES ('c@example.com', 'C', 1, 1, 1, 'U-C-1')").run().lastInsertRowid);
    const link = Number(t.app.db.prepare("INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, status, email_verified_at, connection_data, created_at, updated_at) VALUES (?, ?, 'c@example.com', 'approved', 1, '{}', 1, 1)").run(user, exchange.id).lastInsertRowid);
    const put = (matchedBy) => t.app.db.prepare('INSERT OR REPLACE INTO exness_api_checks (link_id, result, checked_at) VALUES (?,?,1)').run(link, JSON.stringify({ found: true, code_ok: true, partner_code: 'bc1000', matched_by: matchedBy, client_uid: 'abcd1234', accounts: ['11110000'] }));
    put('email');
    assert.equal(ex.matchLink(exchange.id, { account: '99990000', client_uid: 'abcd1234' }).by, 'client');
    put('account');   // a typed account number proves nothing about the person
    assert.equal(ex.matchLink(exchange.id, { account: '99990000', client_uid: 'abcd1234' }).link, null);

    const row = t.app.db.prepare("SELECT f.*, 'exness' AS ex_slug FROM user_forex_exchanges f WHERE id = ?").get(link);
    assert.equal(ex.customerState(row, 'c@example.com'), 'found');
    assert.equal(ex.customerState({ ...row, email_verified_at: null, uid: 'someone@else.com' }, 'c@example.com'), null);

    ex.client.accounts = async () => [{ account: '1', client_uid: 'a', partner_code: 'bc1000' }, { account: '2', client_uid: 'b', partner_code: 'vibackcom' }];
    ex.client.rewards = async () => [{ partner_code: 'bc1000', reward: '1.50' }, { partner_code: 'vibackcom', reward: '3.00' }];
    const o = await ex.overview();
    assert.deepEqual(o.rows.map((r) => [r.code, r.ours, r.clients, r.reward]), [['vibackcom', false, 1, 3], ['bc1000', true, 1, 1.5]]);
  });
});

describe('Exness client UID length: docs say 8 characters, the live API returns 36', () => {
  test('clients known by the full UID match checks that stored the short one (and the other way round)', async (context) => {
    const t = await startApp({ google: false, fetchImpl: mockExness().fetch, env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE } });
    context.after(() => t.close());
    const ex = t.app.exness;
    const full = (p) => p + '-1111-4222-8333-944455556666';
    const put = (uid) => t.app.db.prepare('INSERT INTO exness_clients (client_uid, reg_date, country, info, first_seen_at, updated_at) VALUES (?,?,?,?,?,?)').run(uid, '2026-12-01', 'VN', '{}', 1, 1);
    for (const p of ['aaaa0001', 'bbbb0002', 'cccc0003']) put(full(p));
    put('dddd0004'); // a client the API reported with the short form
    const user = Number(t.app.db.prepare("INSERT INTO users (email, name, email_verified_at, created_at, updated_at, uid) VALUES ('c@example.com', 'C', 1, 1, 1, 'U-C-9')").run().lastInsertRowid);
    const exchange = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'exness'").get();
    const link = (n, uidValue) => {
      const id = Number(t.app.db.prepare("INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, status, email_verified_at, connection_data, created_at, updated_at) VALUES (?, ?, ?, 'approved', 1, '{}', 1, 1)").run(user, exchange.id, 'x' + n + '@example.com').lastInsertRowid);
      t.app.db.prepare('INSERT INTO exness_api_checks (link_id, result, checked_at) VALUES (?,?,1)').run(id, JSON.stringify({ found: true, client_uid: uidValue, accounts: [] }));
    };
    assert.equal(ex.unmatchedCount(), 4);
    link(1, 'aaaa0001');            // short form of a full-length client
    link(2, full('bbbb0002'));      // same length
    link(3, 'dddd0004-1111-4222-8333-944455556666'); // full form of a short-stored client
    assert.equal(ex.unmatchedCount(), 1, 'only cccc0003 is left');
    assert.deepEqual(ex.unmatchedClients().map((r) => r.client_uid), [full('cccc0003')]);
  });
});

describe('Exness end to end: only our codes, never twice, nobody else\'s money', () => {
  let t, root, m, ex, exId, wallet;
  const client = async (email) => {
    await t.client().post('/api/auth/register', { name: 'u' + Math.random().toString(36).slice(2, 7), email, password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
    const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200); return c;
  };
  const ask = (c, email, extra = {}) => c.post('/api/user/user-forex-exchanges', { exchange_id: exId, connection_data: { email, ...extra } });
  const prove = async (c, id, email) => {
    const mail = (await t.mails()).filter((x) => x.to === email).at(-1);
    assert.equal((await c.post(`/api/user/user-forex-exchanges/${id}/verify-email`, { code: /\b(\d{6})\b/.exec(mail.subject)[1] })).status, 200);
    await new Promise((r) => setTimeout(r, 40));
  };
  const approve = (id, extra = {}) => root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved', ...extra } });
  const row = (id) => t.app.db.prepare('SELECT * FROM user_forex_exchanges WHERE id = ?').get(id);
  const mine = async (c) => (await c.get('/api/user/user-forex-exchanges')).body.data;

  before(async () => {
    t = await startApp({ google: false });
    root = await client('admin@example.com');
    m = mockExness();
    ex = t.app.exness;
    ex.client = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: API_KEY, EXNESS_PARTNER_API_SECRET: KP.hex, EXNESS_PARTNER_API_BASE: BASE }, fetchImpl: m.fetch, now: t.app.now, sleep: async () => {} });
    exId = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'exness'").get().id;
    wallet = (id) => t.app.db.prepare("SELECT COALESCE(SUM(amount_cents), 0) AS c FROM transactions WHERE user_id = ? AND type = 'cashback'").get(id).c / 100;
    const add = (email, uid, account, code) => { m.affiliation[email] = { accounts: [account], client_uid: uid }; m.accounts.push({ client_account: account, client_uid: uid, partner_code: code }); };
    add('web@ex.com', 'uid00001', '10000001', 'bc1000');        // ours, not auto-rebated by Exness
    add('auto@ex.com', 'uid00002', '10000002', 'bc1000');       // ours, Exness pays it itself
    add('other@ex.com', 'uid00003', '10000003', 'vibackcom');   // another link code
    m.rebateClients.push({ client_account: '10000001', client_uid: 'uid00001', rebate_size: { min: 0, max: 0 }, processed_rebate_usd: '0' },
      { client_account: '10000002', client_uid: 'uid00002', rebate_size: { min: 100, max: 100 }, processed_rebate_usd: '12.50' });
  });
  after(async () => { await t.close(); });

  let web, auto, other, webId, autoId;
  test('customers link by e-mail; the owner can approve only clients on bc1000 / doitacsan', async () => {
    web = await client('web@x.com'); auto = await client('auto@x.com'); other = await client('other@x.com');
    const a = (await ask(web, 'web@ex.com')).body.data.id; await prove(web, a, 'web@ex.com');
    const b = (await ask(auto, 'auto@ex.com')).body.data.id; await prove(auto, b, 'auto@ex.com');
    const c = (await ask(other, 'other@ex.com')).body.data.id; await prove(other, c, 'other@ex.com');
    await ex.refreshBrokerRebates();
    assert.equal((await mine(web))[0].broker_check, 'found');
    assert.deepEqual([(await mine(auto))[0].broker_check, (await mine(auto))[0].broker_paid_usd], ['broker_pays', 12.5]);
    assert.equal((await mine(other))[0].broker_check, 'other_code');
    const no = await approve(c);
    assert.equal(no.status, 409); assert.match(no.text, /exness_other_code/);
    assert.match((await approve(a, { account_number: '99999999' })).text, /exness_account_mismatch/);
    assert.equal((await approve(a)).status, 200);
    assert.equal((await approve(b)).status, 200);
    webId = row(a).user_id; autoId = row(b).user_id;
  });

  test('live sync pays only what is ours and not already paid by Exness; a manual import cannot pay it either', async () => {
    m.rewards.push(rw('2026-11-30', '10000001', '4.00', { client_uid: 'uid00001' }), rw('2026-11-30', '10000002', '9.00', { client_uid: 'uid00002' }),
      rw('2026-11-30', '10000001', '5.00', { client_uid: 'uid00001', link_code: 'vibackcom', client_account: '10000009' }));
    await root.req('PUT', '/api/admin/integrations/exness/settings', { json: { dry_run: false } });
    const r = (await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-30', to: '2026-11-30' })).body.data;
    const by = Object.fromEntries(r.rows.map((x) => [x.account, x.status]));
    assert.deepEqual(by, { 10000001: 'credited', 10000002: 'broker_paid', 10000009: 'other_code' });
    assert.deepEqual([wallet(webId), wallet(autoId)], [4, 0]);
    const exchange = t.app.db.prepare('SELECT * FROM exchanges WHERE id = ?').get(exId);
    const preview = t.app.affiliate.evaluate(exchange, [{ row: 1, uid: '10000002', fee_profit_cents: 900, trading_volume: 0, lots: 1, acc_fee_cents: 0 }], { from: '2026-12-01', to: '2026-12-01' });
    assert.equal(preview.rows[0].status, 'paid_by_broker');
    // run again: nothing is paid twice
    await root.post('/api/admin/integrations/exness/sync', { from: '2026-11-30', to: '2026-11-30' });
    assert.equal(wallet(webId), 4);
  });

  test('when the auto-rebate list cannot be read, nothing is credited', async () => {
    m.rewards.push(rw('2026-12-01', '10000001', '3.00', { client_uid: 'uid00001' }));
    const real = ex.client.autorebates;
    ex.client.autorebates = async () => { throw new Error('down'); };
    const r = await root.post('/api/admin/integrations/exness/sync', { from: '2026-12-01', to: '2026-12-01' });
    assert.notEqual(r.status, 200);
    assert.equal(wallet(webId), 4);
    ex.client.autorebates = real;
  });

  test('nobody can claim somebody else\'s commission, or lock them out with an unproven request', async () => {
    const thief = await client('thief@x.com'), victim = await client('victim@x.com');
    m.affiliation['victim@ex.com'] = { accounts: ['10000077'], client_uid: 'uid00077' };
    m.accounts.push({ client_account: '10000077', client_uid: 'uid00077', partner_code: 'bc1000' });
    // a made-up account number next to the victim's e-mail: the number is ignored, the code goes to the victim's inbox
    const made = await ask(thief, 'victim@ex.com', { mt5_account: '123123123' });
    assert.equal(made.status, 201);
    assert.equal(row(made.body.data.id).uid, 'victim@ex.com');
    assert.equal(row(made.body.data.id).account_number, null);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(ex.matchLink(exId, { account: '10000077', client_uid: 'uid00077' }).link, null);
    assert.equal((await mine(thief))[0].broker_check, undefined, 'nothing is told before the e-mail is proven');
    assert.equal((await thief.req('PUT', `/api/user/user-forex-exchanges/${made.body.data.id}`, { json: { connection_data: { mt5_account: '10000077' } } })).status, 409);
    // the real owner of that inbox can still link it: the unproven request steps aside
    const real = await ask(victim, 'victim@ex.com');
    assert.equal(real.status, 201, real.text);
    assert.equal(row(made.body.data.id).status, 'inactive');
    await prove(victim, real.body.data.id, 'victim@ex.com');
    // and once proven, nobody else can take it
    assert.equal((await ask(thief, 'victim@ex.com')).status, 409);
  });

  test('approving moves the cursor back so the waiting days are paid', () => {
    ex.saveState({ cursor: '2026-12-10' });
    ex.requeueFrom(Date.UTC(2026, 11, 3, 5));
    assert.equal(ex.state().cursor, '2026-12-02');
    ex.requeueFrom(Date.UTC(2026, 11, 20));
    assert.equal(ex.state().cursor, '2026-12-02');
  });
});
