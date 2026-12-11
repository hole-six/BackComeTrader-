// XM Trader Verification API (integrations/xm-partner.mjs, routes/admin-xm.mjs, xm-api-setup.mjs) against a mocked XM
// (no network, made-up tokens): which program an account is under, 401 never read as "not ours", approval guard,
// the customer's state, the setup pairing of token halves, and that no token reaches answers or the database.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { createXmClient, cleanPart, extractPart, pairTokens } from '../integrations/xm-partner.mjs';
import { runSetup } from '../xm-api-setup.mjs';

const PW = 'Secret123';
// made-up halves: the customer token is C1+C2, the IB token is I1+I2
const C1 = 'cLiEnTpArToNeAbCdEf/+12', C2 = 'cLiEnTpArTtWoXyZ987654=';
const I1 = 'iBpArToNeQwErTy/+345678', I2 = 'iBpArTtWoAsDfGh0011223=';
const CLIENT = C1 + C2, IB = I1 + I2;

/** Mock XM: accounts under each program; any other token gets 401. */
function mockXm() {
  const m = { client: new Set(['1111111']), ib: new Set(['2222222']), calls: [] };
  m.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const auth = (init.headers || {}).Authorization || '';
    m.calls.push(u.pathname);
    const login = decodeURIComponent(u.pathname.split('/').pop());
    const program = auth === `Bearer ${CLIENT}` ? 'client' : auth === `Bearer ${IB}` ? 'ib' : null;
    if (!program) return new Response('{"message":"Unauthorized"}', { status: 401 });
    if (!m[program].has(login)) return new Response('{"message":"Not found"}', { status: 404 });
    return new Response(JSON.stringify({ campaignID: 7, serverName: 'XMGlobal-MT5 3', loginID: Number(login), archived: false, validated: true, campaignName: program === 'client' ? 'BACKCOMTRADER' : 'IB', accountType: 'Standard', activationDate: '2026-12-01T00:00:00', signupDate: '2026-11-30T10:00:00' }), { status: 200 });
  };
  return m;
}

describe('XM client', () => {
  const m = mockXm();
  const c = createXmClient({ env: { XM_API_TOKEN_CLIENT: CLIENT, XM_API_TOKEN_IB: IB }, fetchImpl: m.fetch, sleep: async () => {} });
  test('customer program first, then IB; 404 everywhere = not ours', async () => {
    const a = await c.check('1111111');
    assert.deepEqual([a.found, a.program, a.info.campaign, a.info.signup_date], [true, 'client', 'BACKCOMTRADER', '2026-11-30']);
    assert.deepEqual([(await c.check('2222222')).program], ['ib']);
    assert.deepEqual(await c.check('3333333'), { found: false, login: '3333333', answers: { client: 404, ib: 404 } });
    assert.equal((await c.check('12ab')).error, 'invalid_login');
  });
  test('a rejected token is a failed check, never "not ours"', async () => {
    const bad = createXmClient({ env: { XM_API_TOKEN_CLIENT: 'wrongtokenwrongtoken', XM_API_TOKEN_IB: IB }, fetchImpl: m.fetch, sleep: async () => {} });
    assert.equal((await bad.check('3333333')).error, 'unauthorized');
  });
  test('a 200 response needs a trader record matching the requested Client ID', async () => {
    for (const row of [{}, { loginID: 2222222 }]) {
      const xm = createXmClient({ env: { XM_API_TOKEN_CLIENT: CLIENT, XM_API_TOKEN_IB: IB }, fetchImpl: async () => Response.json(row) });
      const result = await xm.check('1111111');
      assert.equal(result.error, 'check_failed');
      assert.equal(result.found, undefined);
    }
  });
  test('without tokens nothing is called', async () => {
    let n = 0;
    const off = createXmClient({ env: {}, fetchImpl: async () => { n++; } });
    assert.equal(off.configured, false);
    assert.equal(n, 0);
  });
  test('a pasted half is cleaned: spaces and a closing full stop', () => {
    assert.equal(cleanPart('  abc/+DEF12 345. '), 'abc/+DEF12345');
  });
  test('the code is picked out of a whole pasted chat message', () => {
    assert.equal(extractPart('Token 1:  ' + C1), C1);
    assert.equal(extractPart('API cho tkhoan của chị Vi: Token Part1: ' + I1 + '. Token 2 gửi về mail ạ'), I1);
    assert.equal(extractPart('@Lê Hòa Please find the second part of the token for your affiliate account: ' + C2 + ' Note that you should treat your token as a password, since it can give access to anyone that has it. Kind regards,'), C2);
    assert.equal(extractPart('Kính gửi đối tác, Vui lòng xem phần thứ hai của mã: ' + I2 + ' Lưu ý rằng bạn nên coi mã thông báo như một mật khẩu. Cái này của IB nha e'), I2);
    assert.equal(extractPart('không có mã nào ở đây'), null);
  });
  test('setup pairing: halves entered the wrong way round are swapped; wrong halves are not accepted', async () => {
    const fetchImpl = mockXm().fetch;
    const swapped = await pairTokens({ parts: { client1: I1, client2: C2, ib1: C1, ib2: I2 }, fetchImpl, sleep: async () => {} });
    assert.equal(swapped.pairing, 'swapped');
    assert.deepEqual(swapped.tokens, { client: CLIENT, ib: IB });
    const wrong = await pairTokens({ parts: { client1: 'nopenopenope1', client2: C2, ib1: I1, ib2: I2 }, fetchImpl, sleep: async () => {} });
    assert.equal(wrong.pairing, 'unconfirmed');
  });
  test('setup writes both tokens, prints no token', async () => {
    const files = {};
    const fs = { readFileSync: (p) => { if (!(p in files)) throw new Error('none'); return files[p]; }, writeFileSync: (p, s) => { files[p] = s; }, chmodSync() {}, mkdirSync() {} };
    const answers = [`Token 1: ${C1}.`, `account: ${C2} Note that`, `Token Part1: ${I1}.`, ` ${I2} `];
    const said = [];
    const code = await runSetup({ args: [], read: async () => answers.shift(), out: (s) => said.push(s), fetchImpl: mockXm().fetch, target: '/etc/x/api.env', fs, isTTY: false, sleep: async () => {} });
    assert.equal(code, 0, said.join('\n'));
    assert.match(files['/etc/x/api.env'], new RegExp(`XM_API_TOKEN_CLIENT=.*${CLIENT.replace(/[+/]/g, '\\$&')}`));
    assert.match(files['/etc/x/api.env'], new RegExp(`XM_API_TOKEN_IB=.*${IB.replace(/[+/]/g, '\\$&')}`));
    assert.ok(!said.join('\n').includes(C2) && !said.join('\n').includes(I1), 'a token half was printed');
  });
});

describe('XM account requests', () => {
  let t, root, m, xmId;
  const reg = async (email) => {
    await t.client().post('/api/auth/register', { name: 'u' + Math.random().toString(36).slice(2, 7), email, password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
  };
  const login = async (email) => { const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200); return c; };
  const ask = async (who, account) => (await who.post('/api/user/user-forex-exchanges', { exchange_id: xmId, connection_data: { account_id: account, email: 'x@example.com' } })).body.data.id;

  before(async () => {
    t = await startApp({ google: false, env: { XM_API_TOKEN_CLIENT: CLIENT, XM_API_TOKEN_IB: IB } });
    m = mockXm();
    t.app.xm.client = createXmClient({ env: { XM_API_TOKEN_CLIENT: CLIENT, XM_API_TOKEN_IB: IB }, fetchImpl: m.fetch, sleep: async () => {} });
    for (const e of ['admin@example.com', 'kim@example.com']) await reg(e);
    root = await login('admin@example.com');
    xmId = t.app.db.prepare(`SELECT id FROM exchanges WHERE slug = 'xm'`).get().id;
  });
  after(async () => { await t.close(); });

  test('an account under our customer program is checked, shown and can be approved', async () => {
    const kim = await login('kim@example.com');
    const id = await ask(kim, '1111111');
    await t.app.xm.verifyLink(id);
    assert.equal((await kim.get('/api/user/user-forex-exchanges')).body.data.find((x) => x.id === id).broker_check, 'found');
    const row = (await root.get('/api/admin/user-forex-exchanges?status=pending')).body.data.user_forex_exchanges.find((x) => x.id === id);
    assert.deepEqual([row.xm_api, row.xm_check.found, row.xm_check.program], [true, true, 'client']);
    assert.equal((await root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved' } })).status, 200);
  });

  test('the IB affiliate can confirm a trading account without granting IB training access', async () => {
    const kim = await login('kim@example.com');
    const id = await ask(kim, '2222222');
    await t.app.xm.verifyLink(id);
    const queue = (await root.get('/api/admin/user-forex-exchanges?status=pending')).body.data.user_forex_exchanges;
    assert.equal(queue.find((row) => row.id === id).xm_check.program, 'ib');
    const wrongId = await root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved', account_number: 'NOT-XM' } });
    assert.deepEqual([wrongId.status, wrongId.body.message], [409, 'xm_client_id_required']);
    assert.equal((await root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved' } })).status, 200);
    assert.equal((await kim.get('/api/user/partner-training')).body.data.eligible, false);
    assert.equal((await kim.post('/api/user/user-forex-exchanges', { exchange_id: xmId, connection_data: { email: 'x@example.com' } })).status, 422);
  });

  test('an account XM does not list cannot be approved; a 401 blocks with "check failed"', async () => {
    const kim = await login('kim@example.com');
    const id = await ask(kim, '3333333');
    await t.app.xm.verifyLink(id);
    assert.equal((await kim.get('/api/user/user-forex-exchanges')).body.data.find((x) => x.id === id).broker_check, 'not_found');
    const r = await root.req('PATCH', `/api/admin/user-forex-exchanges/${id}/status`, { json: { status: 'approved' } });
    assert.deepEqual([r.status, r.body.message], [409, 'xm_not_our_client']);
    t.app.xm.client = createXmClient({ env: { XM_API_TOKEN_CLIENT: 'brokenbrokenbroken', XM_API_TOKEN_IB: 'brokenbrokenbroken2' }, fetchImpl: m.fetch, sleep: async () => {} });
    const id2 = await ask(kim, '4444444');
    const r2 = await root.req('PATCH', `/api/admin/user-forex-exchanges/${id2}/status`, { json: { status: 'approved' } });
    assert.deepEqual([r2.status, r2.body.message], [409, 'xm_check_failed']);
    t.app.xm.client = createXmClient({ env: { XM_API_TOKEN_CLIENT: CLIENT, XM_API_TOKEN_IB: IB }, fetchImpl: m.fetch, sleep: async () => {} });
  });

  test('admin look-up of any account, and the IB program', async () => {
    const r = (await root.post('/api/admin/integrations/xm/check', { login: '2222222' })).body.data;
    assert.deepEqual([r.found, r.program], [true, 'ib']);
    assert.equal((await root.post('/api/admin/integrations/xm/check', { login: 'abc' })).status, 422);
  });

  test('tokens never reach answers or the database', async () => {
    const everything = [
      JSON.stringify((await root.get('/api/admin/integrations/xm')).body),
      JSON.stringify((await root.get('/api/admin/user-forex-exchanges')).body),
      JSON.stringify(t.app.db.prepare('SELECT * FROM xm_api_checks').all()),
      JSON.stringify(t.app.db.prepare('SELECT * FROM audit_log').all()),
      JSON.stringify((await t.client().get('/api/health')).body),
    ].join('\n');
    for (const s of [C1, C2, I1, I2]) assert.ok(!everything.includes(s), 'token leaked');
  });
});
