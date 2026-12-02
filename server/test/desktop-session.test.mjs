import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { totp } from '../lib/totp.mjs';
import adapter from '../../devtools/nam-anh-ea-session.cjs';

test('desktop sessions use BackComTrader login, 2FA, and owner-scoped Forex data', async (t) => {
  const testApp = await startApp({ google: false });
  t.after(() => testApp.close());
  const password = 'Fixture123';
  async function register(email) {
    const client = testApp.client();
    assert.equal((await client.post('/api/auth/register', { name: 'Desktop Fixture', email, password })).status, 201);
    const verification = linkFrom((await testApp.mails()).at(-1), '/api/auth/verify?token=');
    assert.equal((await client.get(new URL(verification).pathname + new URL(verification).search)).status, 302);
    assert.equal((await client.post('/api/auth/login', { email, password })).status, 200);
    return client;
  }

  const email = 'desktop-fixture@example.com';
  const owner = await register(email);
  const other = await register('other-fixture@example.com');
  const exchanges = await owner.get('/api/user/user-forex-exchanges/available-exchanges');
  const exchange = exchanges.body.data.find((row) => row.name === 'XM');
  assert(exchange);
  const connection = (account) => ({ exchange_id: exchange.id, connection_data: { mt5_account: account } });
  assert.equal((await owner.post('/api/user/user-forex-exchanges', connection('880021'))).status, 201);
  assert.equal((await other.post('/api/user/user-forex-exchanges', connection('880022'))).status, 201);
  const credit = (address, amountCents) => testApp.app.money.credit(testApp.app.users.byEmail(address), {
    type: 'cashback', amountCents, idemKey: 'desktop-fixture:' + address, source: 'file_import',
  });
  credit(email, 1234);
  credit('other-fixture@example.com', 9999);

  const setup = await owner.post('/api/2fa/setup', { password });
  const secret = setup.body.data.secret;
  assert.equal((await owner.post('/api/2fa/enable', { code: totp(secret, testApp.clock.t) })).status, 200);
  testApp.advance(30_000);
  const desktop = adapter.createSession({
    origin: ORIGIN,
    lang: () => 'en',
    brokerKey: (value) => value.toLowerCase(),
    now: () => testApp.clock.t,
    fetchImpl: (url, options) => {
      const path = new URL(url);
      return fetch(testApp.base + path.pathname + path.search, options);
    },
  });
  assert.equal((await desktop.login({ email, password: 'wrong' })).ok, false);
  assert.equal((await desktop.login({ email, password })).code, 'code_required');
  assert.equal(desktop.status().user, null);
  const validCode = totp(secret, testApp.clock.t);
  assert.equal((await desktop.login({ email, password, code: validCode === '000000' ? '000001' : '000000' })).code, 'code_required');
  assert.equal((await desktop.login({ email, password, code: validCode })).ok, true);
  assert.equal(desktop.status().user.email, email);
  const overview = await desktop.overview();
  assert(overview.ok);
  assert.deepEqual(overview.data.accounts.map(({ broker, login, status }) => [broker, login, status]), [['xm', '880021', 'pending']]);
  assert.equal(overview.data.rebate.currency, 'USDT');
  assert.equal(overview.data.rebate.monthTotal, 12.34);
  assert.deepEqual(overview.data.rebate.daily, [{ date: '2026-12-01', amount: 12.34 }]);
  await desktop.logout();
  assert.equal(desktop.status().user, null);
  assert.equal((await desktop.overview()).ok, false);
  assert.equal((await owner.get('/api/auth/me')).status, 200);
});
