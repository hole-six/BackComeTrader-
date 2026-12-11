// Supported brokers (docs/DECISIONS.md, owner 2026-12-02): the API offers only Exness, XM and Vantage by default.
// Covers the switch (server/lib/supported.mjs = src/config/brokers.mjs), the seed, the live-DB migration (0003), the public
// and user catalogue, refusals for hidden venues (409 venue_hidden), crypto-only jobs/networks, the admin and mail copy.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { SUPPORTED, parseSupported, createVenues, VENUE_KIND } from '../lib/supported.mjs';
import { loadMigrations, migrate } from '../lib/db.mjs';
import { SEED_FILE, seedExchanges, hideUnsupported } from '../lib/seed.mjs';
import { render, TEMPLATES } from '../mail/templates.mjs';

const PW = 'Secret123';
const SITE_SWITCH = new URL('../../src/config/brokers.mjs', import.meta.url);

async function verified(t, email) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  const r = await c.post('/api/auth/login', { email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}
function multipart(fields, file) {
  const b = '----bct' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: text/csv\r\n\r\n`), Buffer.from(file.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } };
}

describe('supported brokers: the switch', () => {
  test('server list = site list (src/config/brokers.mjs) = exness, xm, vantage', async () => {
    assert.deepEqual([...SUPPORTED], ['exness', 'xm', 'vantage']);
    if (existsSync(SITE_SWITCH)) {
      const site = await import(SITE_SWITCH.href);
      assert.deepEqual([...SUPPORTED], [...site.SUPPORTED], 'server/lib/supported.mjs drifted from src/config/brokers.mjs');
      assert.deepEqual(Object.keys(VENUE_KIND).sort(), Object.keys(site.VENUES).sort());
      for (const [s, v] of Object.entries(site.VENUES)) assert.equal(VENUE_KIND[s], v.kind, s);
    }
  });
  test('SUPPORTED_VENUES override and the venue gate', () => {
    assert.deepEqual(parseSupported(''), ['exness', 'xm', 'vantage']);
    assert.equal(parseSupported('all').length, 19);
    assert.deepEqual(parseSupported('exness, okx;bad!'), ['exness', 'okx']);
    const v = createVenues();
    assert.equal(v.has('exness'), true);
    assert.equal(v.has({ slug: 'okx' }), false);
    assert.equal(v.offered({ slug: 'xm', status: 'inactive' }), false);
    assert.equal(v.kindSupported('crypto'), false);
    assert.equal(v.kindSupported('forex'), true);
    assert.equal(v.sql('e.slug'), "e.slug IN ('exness','xm','vantage')");
  });
});

describe('supported brokers: seed and migration', () => {
  const seed = JSON.parse(readFileSync(SEED_FILE, 'utf8'));
  test('seed file: exactly the 3 active, Exness = bc1000, no old-site link anywhere', () => {
    assert.deepEqual(seed.exchanges.filter((e) => e.status === 'active').map((e) => e.slug), ['exness', 'xm', 'vantage']);
    const ex = seed.exchanges.find((e) => e.slug === 'exness');
    assert.equal(ex.ref_code, 'bc1000');
    assert.equal(ex.auto_link, 'https://one.toexness.com/a/bc1000');
    assert.equal(seed.exchanges.find((e) => e.slug === 'xm').ref_code, 'BACKCOMTRADER', 'XM code (owner 2026-12-04); the client link is still pending owner');
    assert.equal(seed.exchanges.find((e) => e.slug === 'vantage').ref_code, 'backcomtrader', 'Vantage code (owner 2026-12-04)');
    assert.doesNotMatch(JSON.stringify(seed), /backcom\.io|backcomio/i);
    for (const e of seed.exchanges.filter((x) => x.status !== 'active')) assert.deepEqual([e.ref_code, e.auto_link, e.partner_codes.length], [null, null, 0], e.slug);
  });

  test('0003 brings an already-seeded live database to the 3 brokers (history untouched)', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    const all = loadMigrations();
    migrate(db, all.filter((m) => m.version <= 2));
    // the catalogue as the first seed wrote it: every venue active, old-site links and codes
    const ins = db.prepare(`INSERT INTO exchanges (slug, name, status, broker_type, allow_connect, auto_link, ref_code, created_at, updated_at) VALUES (?,?,?,?,?,?,?,1,1)`);
    const pc = db.prepare(`INSERT INTO partner_codes (exchange_id, code, link, is_default, created_at, updated_at) VALUES (?,?,?,1,1,1)`);
    const rows = [['exness', 'forex', 'backcomio', 'https://go.backcom.io/exness?utm_source=web-en'], ['xm', 'forex', 'BCGLOBAL', 'https://go.backcom.io/xm?utm_source=web-en'],
      ['vantage', 'forex', 'supervip', 'https://go.backcom.io/vantage-cao'], ['hfm', 'forex', 'p9o7f2ai25', 'https://go.backcom.io/hfmmarkup'], ['okx', 'crypto', 'VIPBACKCOM', 'https://go.backcom.io/okx']];
    for (const [slug, kind, code, link] of rows) { const id = Number(ins.run(slug, slug, 'active', kind, 1, link, code).lastInsertRowid); pc.run(id, code, link); }
    db.prepare(`INSERT INTO users (uid, email, name, created_at, updated_at) VALUES ('u1','a@x.io','A',1,1)`).run();
    db.prepare(`INSERT INTO user_exchanges (user_id, exchange_id, uid, status, created_at, updated_at) VALUES (1, 5, '1001', 'approved', 1, 1)`).run();
    migrate(db, all.filter((m) => m.version <= 3));
    const ex = Object.fromEntries(db.prepare('SELECT * FROM exchanges').all().map((e) => [e.slug, e]));
    assert.deepEqual(Object.values(ex).filter((e) => e.status === 'active' && e.allow_connect === 1).map((e) => e.slug).sort(), ['exness', 'vantage', 'xm']);
    assert.equal(ex.okx.status, 'inactive');
    assert.equal(ex.hfm.allow_connect, 0);
    assert.equal(ex.exness.ref_code, 'bc1000');
    assert.equal(ex.exness.auto_link, 'https://one.toexness.com/a/bc1000');
    assert.equal(ex.xm.ref_code, 'BCGLOBAL');
    assert.equal(ex.xm.auto_link, 'https://www.xm.com/');
    assert.equal(ex.vantage.auto_link, 'https://www.vantagemarkets.com/');
    const codes = db.prepare('SELECT e.slug, c.code, c.link, c.status, c.is_default FROM partner_codes c JOIN exchanges e ON e.id = c.exchange_id').all();
    assert.deepEqual(codes.filter((c) => c.slug === 'exness' && c.is_default).map((c) => [c.code, c.link, c.status]), [['bc1000', 'https://one.toexness.com/a/bc1000', 'active']]);
    assert.equal(codes.find((c) => c.code === 'backcomio').status, 'inactive');
    assert.doesNotMatch(JSON.stringify([db.prepare('SELECT * FROM exchanges').all(), codes]), /backcom\.io/);
    assert.equal(db.prepare('SELECT status FROM user_exchanges').get().status, 'approved', 'existing links are history: untouched');
  });

  test('every start re-hides venues the switch does not list; a fresh seed follows it', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db, loadMigrations());
    seedExchanges(db, { now: () => 1, venues: createVenues(['exness', 'okx']) });
    assert.equal(db.prepare(`SELECT status FROM exchanges WHERE slug = 'okx'`).get().status, 'active');
    assert.equal(hideUnsupported(db, { now: () => 2, venues: createVenues() }), 1);
    assert.deepEqual(db.prepare(`SELECT slug FROM exchanges WHERE status = 'active' ORDER BY order_id`).all().map((r) => r.slug), ['exness']);
  });
});

describe('supported brokers: API', () => {
  let t, root, alice;
  const id = {};
  before(async () => {
    t = await startApp({ google: false });
    for (const e of ['admin@example.com', 'alice@example.com']) await verified(t, e);
    root = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
    for (const e of (await root.get('/api/admin/exchanges?paginate=false&include_hidden=1')).body.data) id[e.slug] = e.id;
  });
  after(async () => { await t.close(); });

  test('public catalogue lists only Exness, XM and Vantage', async () => {
    const c = t.client();
    const list = (await c.get('/api/exchanges')).body.data;
    assert.deepEqual(list.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.equal(list[0].ref_code, 'bc1000');
    assert.equal(list[0].auto_link, 'https://one.toexness.com/a/bc1000');
    assert.deepEqual((await c.get('/api/exchanges/available')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.deepEqual((await c.get('/api/exchanges?broker_type=crypto')).body.data, []);
    assert.deepEqual((await c.get('/api/exchanges/count')).body.data, { total: 3, crypto: 0, forex: 3 });
    assert.equal((await c.get('/api/exchanges/okx')).status, 404);
    assert.equal((await c.get(`/api/exchanges/${id.hfm}`)).status, 404);
    assert.equal((await c.get('/api/exchanges/vantage')).status, 200);
    assert.deepEqual((await c.get('/api/public/exchange-guides')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.doesNotMatch((await c.get('/api/exchanges')).text, /backcom\.io/);
  });

  test('user API: hidden venues are not offered, new links to them answer 409 venue_hidden', async () => {
    assert.deepEqual((await alice.get('/api/user/exchanges')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.deepEqual((await alice.get('/api/user/user-forex-exchanges/available-exchanges')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.equal((await alice.get('/api/user/dashboard/stats')).body.data.connected_exchanges.total, 3);
    const okx = await alice.post('/api/user/user-exchanges', { exchange_id: id.okx, uid: '1001' });
    assert.equal(okx.status, 409);
    assert.equal(okx.body.message, 'venue_hidden');
    const hfm = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.hfm, connection_data: { mt5_account: '880011' } });
    assert.equal(hfm.status, 409);
    const xm = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.xm, connection_data: { mt5_account: '880011' } });
    assert.equal(xm.status, 201);
  });

  test('UID-transfer withdrawal methods of hidden exchanges are inactive', async () => {
    const nets = (await alice.get('/api/user/networks')).body.data;
    assert.equal(nets.okx_internal_transfer.status, 'inactive');
    assert.equal(nets.binance_internal_transfer.status, 'inactive');
    assert.equal(nets.tron.status, 'active');
    assert.deepEqual((await alice.get('/api/user/chains')).body.data.map((c) => c.code).sort(), ['bsc', 'tron']);
    assert.equal((await root.get('/api/admin/networks')).body.data.bybit_internal_transfer.venue_hidden, true);
  });

  test('rebate import, batches and campaigns refuse hidden venues; forex import for the 3 works', async () => {
    const send = (mp) => root.req('POST', '/api/admin/affiliate/preview-excel', { body: mp.body, headers: mp.headers });
    const hidden = await send(multipart({ exchange_id: id.okx, import_time_from: '2026-11-23', import_time_to: '2026-11-29' }, { name: 'okx.csv', data: 'UID,Commission\n1001,3\n' }));
    assert.equal(hidden.status, 409);
    assert.equal(hidden.body.message, 'venue_hidden');
    const fx = await send(multipart({ exchange_id: id.exness, import_time_from: '2026-11-01', import_time_to: '2026-11-30' }, { name: 'exness.csv', data: 'Account;Lots;Commission\n770011;10;100,00\n' }));
    assert.equal(fx.status, 200, JSON.stringify(fx.body));
    assert.equal(fx.body.data.exchange.broker_type, 'forex');
    assert.equal((await root.post('/api/admin/crypto-payouts', { exchange_id: id.okx, period_from: '2026-11-23', period_to: '2026-11-29' })).status, 409);
    assert.equal((await root.post(`/api/admin/affiliate-data/sync/${id.mexc}`, {})).status, 409);
    const cmp = await root.post('/api/admin/campaigns', { exchange_id: id.okx, title: 'x', link_to_post: '/app/referral', tag: 'On going' });
    assert.deepEqual(cmp.body.errors.exchange_id, ['venue_hidden']);
  });

  test('crypto-only jobs are not scheduled; admin lists the 3 and cannot switch a hidden venue on', async () => {
    assert.deepEqual((await root.get('/api/admin/system/jobs')).body.data.map((j) => j.key).sort(), ['cleanup', 'email_campaigns', 'email_lifecycle', 'pwa_push', 'sheets_export', 'uid_autocheck']);
    assert.deepEqual((await root.get('/api/admin/features')).body.data, { supported: ['exness', 'xm', 'vantage'], crypto: false, forex: true });
    assert.equal((await root.get('/api/admin/me')).body.data.features.crypto, false);
    assert.deepEqual((await root.get('/api/admin/exchanges?paginate=false')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    assert.deepEqual((await root.get('/api/admin/exchanges/filter')).body.data.map((e) => e.slug), ['exness', 'xm', 'vantage']);
    const all = (await root.get('/api/admin/exchanges?paginate=false&include_hidden=1')).body.data;
    assert.equal(all.length, 19);
    assert.equal(all.find((e) => e.slug === 'okx').hidden, true);
    assert.equal((await root.req('PATCH', `/api/admin/exchanges/${id.okx}/status`, { json: { status: 'active' } })).status, 409);
    assert.equal((await root.req('PUT', `/api/admin/exchanges/${id.okx}`, { json: { status: 'active' } })).status, 409);
    const draft = await root.post('/api/admin/exchanges', { name: 'Some Broker', broker_type: 'forex', status: 'active' });
    assert.equal(draft.status, 201);
    assert.equal(draft.body.data.status, 'inactive', 'an unsupported venue is only a draft');
    const integ = (await root.get('/api/admin/integrations')).body.data;
    assert.deepEqual(integ.exchanges.map((x) => x.exchange).sort(), ['exness', 'vantage', 'xm']);
  });

  test('Exness e-mail link (the app sends only {email}): code to that e-mail, verify, admin records the MT account, import matches', async () => {
    const bad = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.exness, connection_data: { email: 'not-an-email' } });
    assert.equal(bad.status, 422);
    const r = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.exness, connection_data: { email: 'Alice.MT5@Example.com' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.data.uid, 'alice.mt5@example.com');
    assert.equal(r.body.data.status, 'pending');
    assert.equal(r.body.data.email_verification_required, true);
    const mail = (await t.mails()).at(-1);
    assert.equal(mail.to, 'alice.mt5@example.com', 'the code goes to the broker account e-mail');
    const code = /\b(\d{6})\b/.exec(mail.text)[1];
    const taken = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.exness, connection_data: { email: 'alice.mt5@example.com' } });
    assert.equal(taken.status, 409);
    assert.equal((await alice.post(`/api/user/user-forex-exchanges/${r.body.data.id}/verify-email`, { code: code === '000000' ? '111111' : '000000' })).status, 422);
    const v = await alice.post(`/api/user/user-forex-exchanges/${r.body.data.id}/verify-email`, { code });
    assert.equal(v.status, 200, JSON.stringify(v.body));
    assert.equal(v.body.data.email_verified, true);
    assert.equal(v.body.data.email_verification_required, false);
    const list = (await alice.get('/api/user/user-forex-exchanges')).body.data.find((x) => x.id === r.body.data.id);
    assert.equal(list.email_verification_required, false);
    // admin approves and records the MT account found in the partner area
    assert.equal((await root.req('PATCH', `/api/admin/user-forex-exchanges/${r.body.data.id}/status`, { json: { status: 'approved', account_number: 'x' } })).status, 422);
    const ap = await root.req('PATCH', `/api/admin/user-forex-exchanges/${r.body.data.id}/status`, { json: { status: 'approved', account_number: '77001122' } });
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    assert.equal(ap.body.data.account_number, '77001122');
    assert.equal(ap.body.data.connection_data.account, '77001122');
    const vipMail = (await t.mails()).filter((m) => m.subject.includes('VIP'));
    assert.equal(vipMail.length, 1);
    assert.equal(vipMail[0].to, 'alice@example.com');
    assert.match(vipMail[0].text, /77001122/);
    assert.match(vipMail[0].text, /https:\/\/t\.me\/backcomtrader_vn/);
    const repeated = await root.req('PATCH', `/api/admin/user-forex-exchanges/${r.body.data.id}/status`, { json: { status: 'approved' } });
    assert.equal(repeated.status, 409);
    assert.equal((await t.mails()).filter((m) => m.subject.includes('VIP')).length, 1);
    const mp = multipart({ exchange_id: id.exness, import_time_from: '2026-11-01', import_time_to: '2026-11-07' }, { name: 'exness.csv', data: 'Client account,Lots,Reward\n77001122,2,20.00\n' });
    const pv = await root.req('POST', '/api/admin/affiliate/preview-excel', { body: mp.body, headers: mp.headers });
    assert.equal(pv.status, 200, JSON.stringify(pv.body));
    const row = pv.body.data.rows.find((x) => x.uid === '77001122');
    assert.equal(row.status, 'valid', JSON.stringify(row));
    assert.equal(row.link_id, r.body.data.id);
    assert.equal(row.user.email, 'alice@example.com');
  });

  test('a forex link by account number never asks for an e-mail code', async () => {
    const r = await alice.post('/api/user/user-forex-exchanges', { exchange_id: id.vantage, connection_data: { mt5_account: '990011', email: 'alice@example.com' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.data.email_verification_required, false);
  });
});

describe('supported brokers: mail copy', () => {
  test('no template names the old site or hidden venues; footer carries BackComTrader contacts', () => {
    for (const name of TEMPLATES) for (const locale of ['vi', 'en']) {
      const m = render(name, { locale, origin: ORIGIN, data: { name: 'Ann', url: ORIGIN + '/app', code: '123456', amount: 5, status: 'approved', exchange: 'XM', uid: '1', broker: 'Exness' } });
      const all = `${m.subject}\n${m.html}\n${m.text}`;
      assert.doesNotMatch(all, /backcom\.io|crypto|binance|okx|bybit/i, `${name}/${locale}`);
      assert.match(all, /backcomtrader\.vn@gmail\.com/);
      assert.match(all, /t\.me\/SP_BackComTrader/);
    }
  });
});
