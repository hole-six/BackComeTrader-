// Broker display fields (owner request 2026-12-02: "Admin must be able to edit these numbers and what is displayed").
// Covers migration 0004 + the seed backfill, GET /api/public/brokers (no auth, active offered brokers only, Cache-Control,
// weak ETag / 304), the admin display endpoints under exchanges.read / exchanges.write (validation, the account-types
// repeater, partner-code sync, hidden venues) and the audit row of every save.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { loadMigrations, migrate } from '../lib/db.mjs';
import { SEED_FILE, seedExchanges, seedDisplay, applyOwnerPartnerCodes, VANTAGE_LINK } from '../lib/seed.mjs';
import { displayFields } from '../lib/broker-display.mjs';

const PW = 'Secret123';
const XM_CLIENT_LINK = 'https://affs.click/oetd7';
const XM_IB_LINK = 'https://clicks.pipaffiliates.com/c?c=723646&l=vi&p=101';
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
const put = (c, path, json) => c.req('PUT', path, { json });

describe('broker display: seed + migration 0004', () => {
  test('the seed carries the display fields from src/data/brokers.json (Exness = bc1000)', () => {
    const seed = JSON.parse(readFileSync(SEED_FILE, 'utf8'));
    const by = Object.fromEntries(seed.exchanges.map((e) => [e.slug, e]));
    const ex = by.exness.display;
    assert.equal(by.exness.ref_code, 'bc1000');
    assert.equal(by.exness.auto_link, 'https://one.toexness.com/a/bc1000');
    assert.deepEqual(ex.account_types.map((t) => [t.key, t.per_lot_usd, t.default]), [['standard', 7.96, true], ['standard_plus', 13.5, false], ['pro', 3.47, false], ['raw', 3, false], ['standard_cent', 0.0796, false]]);
    assert.equal(ex.ib_share_pct, 100);
    assert.equal(ex.payout_cadence, 'daily');
    assert.deepEqual([ex.ib_code, ex.ib_url], ['doitacsan', 'https://one.toexness.com/a/doitacsan']);
    assert.deepEqual(by.xm.display.account_types.filter((t) => t.default).map((t) => [t.name, t.per_lot_usd]), [['Standard / Standard Micro', 18]]);
    assert.equal(by.xm.display.ib_share_pct, 90);
    assert.equal(by.xm.ref_code, 'BACKCOMTRADER');
    assert.equal(by.xm.auto_link, XM_CLIENT_LINK);
    assert.deepEqual([by.xm.display.ib_code, by.xm.display.ib_url], [null, XM_IB_LINK]);
    assert.deepEqual(by.xm.display.aliases.ib_codes, []);
    assert.equal(by.vantage.ref_code, 'backcomtrader');
    assert.equal(by.vantage.auto_link, VANTAGE_LINK);
    assert.deepEqual([by.vantage.display.ib_code, by.vantage.display.ib_url], ['backcomtrader', VANTAGE_LINK]);
    assert.deepEqual(by.vantage.display.account_types.filter((t) => t.default).map((t) => [t.key, t.name, t.per_lot_usd]), [['supervip', 'Standard — link Backcom Cao', 18]]);
    for (const s of ['xm', 'vantage']) assert.match(by[s].auto_link, /^https:\/\//, `${s}: the seed links to the broker, not to a site path`);
    for (const e of seed.exchanges.filter((x) => x.status !== 'active')) assert.equal(e.display, null, e.slug);
  });

  test('owner partner codes 2026-12-04: the live XM / Vantage rows move off the old codes once, admin edits survive', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db, loadMigrations());
    seedExchanges(db, { now: () => 1 });
    seedDisplay(db, { now: () => 1 });
    // the live rows as they were before the owner sent the codes
    const id = (s) => db.prepare('SELECT id FROM exchanges WHERE slug = ?').get(s).id;
    const old = { xm: ['BCGLOBAL', 'https://www.xm.com/'], vantage: ['supervip', 'https://www.vantagemarkets.com/'] };
    for (const [s, [code, link]] of Object.entries(old)) {
      db.prepare(`UPDATE exchanges SET ref_code = ?, auto_link = ?, ib_code = NULL, ib_url = NULL, display_aliases = ? WHERE slug = ?`).run(code, link, JSON.stringify({ codes: [code], links: [link], ib_codes: [], ib_links: [] }), s);
      db.prepare('DELETE FROM partner_codes WHERE exchange_id = ?').run(id(s));
      db.prepare(`INSERT INTO partner_codes (exchange_id, code, label, link, is_default, status, created_at, updated_at) VALUES (?,?,?,?,1,'active',1,1)`).run(id(s), code, 'web-en', link);
    }
    const exBefore = db.prepare(`SELECT ref_code, auto_link, ib_code, ib_url FROM exchanges WHERE slug = 'exness'`).get();
    assert.equal(applyOwnerPartnerCodes(db, { now: () => 5 }), 2);
    const row = (s) => db.prepare('SELECT * FROM exchanges WHERE slug = ?').get(s);
    const xm = row('xm'); const v = row('vantage');
    assert.deepEqual([xm.ref_code, xm.auto_link, xm.ib_code, xm.ib_url], ['BACKCOMTRADER', XM_CLIENT_LINK, null, XM_IB_LINK]);
    assert.deepEqual([v.ref_code, v.auto_link, v.ib_code, v.ib_url], ['backcomtrader', VANTAGE_LINK, 'backcomtrader', VANTAGE_LINK]);
    assert.deepEqual(JSON.parse(xm.display_aliases).codes, ['BCGLOBAL'], 'the old code is announced so the static pages swap it');
    assert.deepEqual(JSON.parse(v.display_aliases).codes, ['supervip', 'standard']);
    assert.deepEqual(JSON.parse(v.display_aliases).links, ['https://www.vantagemarkets.com/']);
    const codes = (s) => db.prepare('SELECT code, link, is_default, status FROM partner_codes WHERE exchange_id = ? ORDER BY id').all(id(s)).map((c) => ({ ...c }));
    assert.deepEqual(codes('vantage'), [{ code: 'supervip', link: 'https://www.vantagemarkets.com/', is_default: 0, status: 'active' }, { code: 'backcomtrader', link: VANTAGE_LINK, is_default: 1, status: 'active' }]);
    assert.deepEqual(codes('xm').filter((c) => c.is_default).map((c) => c.code), ['BACKCOMTRADER']);
    assert.deepEqual(db.prepare(`SELECT ref_code, auto_link, ib_code, ib_url FROM exchanges WHERE slug = 'exness'`).get(), exBefore, 'Exness is not touched');
    // idempotent, and a later admin edit is never overwritten
    assert.equal(applyOwnerPartnerCodes(db, { now: () => 6 }), 0);
    db.prepare(`UPDATE exchanges SET ref_code = 'vnew', ib_code = NULL WHERE slug = 'vantage'`).run();
    assert.equal(applyOwnerPartnerCodes(db, { now: () => 7 }), 0);
    assert.deepEqual([row('vantage').ref_code, row('vantage').ib_code], ['vnew', null]);
  });

  test('0010 separates XM client and IB signup for the existing XM row', () => {
    const db = new DatabaseSync(':memory:');
    try {
      const migrations = loadMigrations();
      migrate(db, migrations.filter((m) => m.version < 10));
      seedExchanges(db);
      seedDisplay(db);
      const row = () => db.prepare("SELECT id, ref_code, auto_link, ib_code, ib_url FROM exchanges WHERE slug = 'xm'").get();
      db.prepare("UPDATE exchanges SET auto_link = 'https://www.xm.com/', ib_code = 'DOITACSAN', ib_url = 'https://affs.click/fd5EX' WHERE slug = 'xm'").run();
      db.prepare("UPDATE partner_codes SET link = 'https://www.xm.com/' WHERE exchange_id = ? AND is_default = 1").run(row().id);
      const other = () => db.prepare("SELECT slug, ref_code, auto_link, ib_code, ib_url FROM exchanges WHERE slug IN ('exness', 'vantage') ORDER BY slug").all();
      const before = other();

      assert.deepEqual(migrate(db, migrations.filter((m) => m.version <= 10)), ['0010_xm_signup_links.sql']);
      assert.deepEqual([row().ref_code, row().auto_link, row().ib_code, row().ib_url], ['BACKCOMTRADER', XM_CLIENT_LINK, null, XM_IB_LINK]);
      assert.equal(db.prepare('SELECT link FROM partner_codes WHERE exchange_id = ? AND is_default = 1').get(row().id).link, XM_CLIENT_LINK);
      assert.deepEqual(other(), before);
      assert.deepEqual(migrate(db, migrations.filter((m) => m.version <= 10)), []);
    } finally {
      db.close();
    }
  });

  test('0004 on an already-seeded live database: the start-up backfill fills the 3 brokers, admin edits survive restarts', () => {
    const db = new DatabaseSync(':memory:');
    const all = loadMigrations();
    migrate(db, all.filter((m) => m.version <= 3));
    seedExchanges(db, { now: () => 1 }); // a live DB seeded before 0004
    migrate(db, all);
    const cols = db.prepare('PRAGMA table_info(exchanges)').all().map((c) => c.name);
    for (const c of ['ib_share_pct', 'payout_cadence', 'payout_time', 'payout_time_en', 'ib_code', 'ib_url', 'account_types', 'highlight', 'display_aliases']) assert.ok(cols.includes(c), c);
    assert.equal(db.prepare(`SELECT account_types FROM exchanges WHERE slug = 'exness'`).get().account_types, null);
    assert.equal(seedDisplay(db, { now: () => 2 }), 3);
    const ex = db.prepare(`SELECT * FROM exchanges WHERE slug = 'exness'`).get();
    assert.equal(JSON.parse(ex.account_types)[0].per_lot_usd, 7.96);
    assert.equal(ex.ib_code, 'doitacsan');
    // an admin save is never overwritten by the next start
    db.prepare(`UPDATE exchanges SET account_types = '[]', ib_share_pct = 50 WHERE slug = 'exness'`).run();
    assert.equal(seedDisplay(db, { now: () => 3 }), 0);
    assert.equal(db.prepare(`SELECT ib_share_pct FROM exchanges WHERE slug = 'exness'`).get().ib_share_pct, 50);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM exchanges WHERE account_types IS NOT NULL`).get().n, 3, 'hidden venues get no display data');
  });

  test('validation of the account-types repeater and links', () => {
    const ok = displayFields({ account_types: [{ name: 'Standard', per_lot_usd: '7,5' }, { name: 'Standard', per_lot_usd: 3, default: true }] });
    assert.deepEqual(ok.e, {});
    assert.deepEqual(JSON.parse(ok.f.account_types).map((t) => [t.key, t.per_lot_usd, t.default]), [['standard', 7.5, false], ['standard_2', 3, true]]);
    const bad = displayFields({ account_types: [{ name: '', per_lot_usd: -1 }], signup_url: 'javascript:alert(1)', ib_url: '//evil.example', partner_code: 'a b', ib_share_pct: 101, payout_cadence: 'hourly' });
    assert.deepEqual(Object.keys(bad.e).sort(), ['account_types.0.name', 'account_types.0.per_lot_usd', 'ib_share_pct', 'ib_url', 'partner_code', 'payout_cadence', 'signup_url'].sort());
    assert.deepEqual(displayFields({ account_types: 'nope' }).e, { account_types: ['invalid'] });
    assert.deepEqual(displayFields({ account_types: Array.from({ length: 13 }, (_, i) => ({ name: 'T' + i, per_lot_usd: 1 })) }).e, { account_types: ['too_many'] });
    assert.equal(displayFields({ signup_url: '/vi/go/xm' }).f.auto_link, '/vi/go/xm', 'site paths are allowed');
  });
});

describe('GET /api/public/brokers + admin display edits', () => {
  let t, admin, staff;
  before(async () => {
    t = await startApp({ google: false, env: { ADMIN_EMAILS: 'admin@example.com' } });
    await verified(t, 'admin@example.com');
    await verified(t, 'user@example.com');
    admin = await login(t, 'admin@example.com');
    staff = await login(t, 'user@example.com');
  });
  after(async () => { await t.close(); });

  test('public, cached, active offered brokers only, in sort order', async () => {
    const r = await t.client().get('/api/public/brokers');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /^public, max-age=60\b/);
    assert.match(r.headers.get('etag'), /^W\/"[\w-]{20,}"$/);
    const list = r.body.data.brokers;
    assert.deepEqual(list.map((b) => b.slug), ['exness', 'xm', 'vantage']);
    const ex = list[0];
    assert.deepEqual([ex.name, ex.partner_code, ex.signup_url, ex.per_lot_usd, ex.ib_share_pct, ex.payout_cadence], ['Exness', 'bc1000', 'https://one.toexness.com/a/bc1000', 7.96, 100, 'daily']);
    assert.deepEqual([ex.ib_code, ex.ib_url], ['doitacsan', 'https://one.toexness.com/a/doitacsan']);
    assert.equal(ex.account_types.length, 5);
    assert.deepEqual([list[1].partner_code, list[1].per_lot_usd, list[2].partner_code, list[2].per_lot_usd], ['BACKCOMTRADER', 18, 'backcomtrader', 18]);
    for (const k of ['id', 'rebate_rules', 'api_config', 'auto_rate', 'display_aliases']) assert.ok(!(k in ex), `no internal field ${k}`);
    // conditional request
    const again = await t.client().get('/api/public/brokers', { headers: { 'If-None-Match': r.headers.get('etag') } });
    assert.equal(again.status, 304);
    assert.equal(again.text, '');
  });

  test('display endpoints need an admin with exchanges.read / exchanges.write', async () => {
    assert.equal((await t.client().get('/api/admin/exchanges/exness/display')).status, 401);
    assert.equal((await staff.get('/api/admin/exchanges/exness/display')).status, 403);
    assert.equal((await put(staff, '/api/admin/exchanges/exness/display', { ib_share_pct: 1 })).status, 403);
    const g = await admin.get('/api/admin/exchanges/exness/display');
    assert.equal(g.status, 200);
    assert.equal(g.body.data.partner_code, 'bc1000');
    assert.equal(g.body.data.active, true);
  });

  test('an admin edit changes the public endpoint immediately and is audited', async () => {
    const before = await t.client().get('/api/public/brokers');
    const cur = (await admin.get('/api/admin/exchanges/exness/display')).body.data;
    const types = cur.account_types.map((x) => (x.key === 'standard' ? { ...x, per_lot_usd: 9.5, note: 'test' } : x));
    const r = await put(admin, '/api/admin/exchanges/exness/display', {
      account_types: types, ib_share_pct: 95, payout_cadence: 'weekly', payout_time: '10h (UTC+7)', partner_code: 'bcnew1', signup_url: 'https://one.toexness.com/a/bcnew1', highlight: true, sort: 1,
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.per_lot_usd, 9.5);
    const after = await t.client().get('/api/public/brokers', { headers: { 'If-None-Match': before.headers.get('etag') } });
    assert.equal(after.status, 200, 'the ETag changed');
    const ex = after.body.data.brokers.find((b) => b.slug === 'exness');
    assert.deepEqual([ex.per_lot_usd, ex.ib_share_pct, ex.payout_cadence, ex.payout_time, ex.partner_code, ex.signup_url, ex.highlight], [9.5, 95, 'weekly', '10h (UTC+7)', 'bcnew1', 'https://one.toexness.com/a/bcnew1', true]);
    assert.equal(ex.account_types.find((x) => x.key === 'standard').note, 'test');
    assert.deepEqual(ex.replaces.codes, ['bc1000'], 'the old code is announced so the static pages swap it');
    assert.deepEqual(ex.replaces.links, ['https://one.toexness.com/a/bc1000']);
    // the default partner code follows; the old one stays as a non-default row
    const codes = (await admin.get('/api/admin/exchanges/exness/partner-codes')).body.data;
    assert.deepEqual(codes.filter((c) => c.is_default).map((c) => [c.code, c.link]), [['bcnew1', 'https://one.toexness.com/a/bcnew1']]);
    assert.ok(codes.some((c) => c.code === 'bc1000' && !c.is_default));
    // audit: one exchange.display row with [before, after]
    const log = t.app.db.prepare(`SELECT * FROM audit_log WHERE action = 'exchange.display' ORDER BY id DESC LIMIT 1`).get();
    assert.equal(log.actor_email, 'admin@example.com');
    assert.equal(log.target_type, 'exchange');
    const p = JSON.parse(log.payload);
    assert.deepEqual(p.ib_share_pct, [100, 95]);
    assert.deepEqual(p.ref_code, ['bc1000', 'bcnew1']);
    assert.ok(JSON.parse(p.account_types[1]).some((x) => x.per_lot_usd === 9.5));
    // the catalogue's guide endpoint (app connect flow) follows too
    const g = (await t.client().get('/api/public/exchange-guides')).body.data.find((x) => x.slug === 'exness');
    assert.deepEqual([g.ref_code, g.signup], ['bcnew1', 'https://one.toexness.com/a/bcnew1']);
    // a save with nothing new writes nothing
    const n = t.app.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
    assert.equal((await put(admin, '/api/admin/exchanges/exness/display', { ib_share_pct: 95 })).body.message, 'unchanged');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n, n);
  });

  test('invalid values are 422 and change nothing', async () => {
    const r = await put(admin, '/api/admin/exchanges/xm/display', { account_types: [{ name: 'X', per_lot_usd: 'abc' }], signup_url: 'javascript:x' });
    assert.equal(r.status, 422);
    assert.ok(r.body.errors['account_types.0.per_lot_usd']);
    assert.ok(r.body.errors.signup_url);
    const xm = (await t.client().get('/api/public/brokers')).body.data.brokers.find((b) => b.slug === 'xm');
    assert.equal(xm.per_lot_usd, 18);
  });

  test('inactive brokers leave the public list; hidden venues cannot be switched on', async () => {
    assert.equal((await put(admin, '/api/admin/exchanges/vantage/display', { active: false })).status, 200);
    let list = (await t.client().get('/api/public/brokers')).body.data.brokers.map((b) => b.slug);
    assert.deepEqual(list, ['exness', 'xm']);
    assert.equal((await put(admin, '/api/admin/exchanges/vantage/display', { active: true })).status, 200);
    list = (await t.client().get('/api/public/brokers')).body.data.brokers.map((b) => b.slug);
    assert.deepEqual(list, ['exness', 'xm', 'vantage']);
    const hfm = await put(admin, '/api/admin/exchanges/hfm/display', { active: true });
    assert.equal(hfm.status, 409);
    assert.equal(hfm.body.message, 'venue_hidden');
  });

  test('the catalogue PUT accepts the display fields too and refreshes the public list', async () => {
    const xm = (await admin.get('/api/admin/exchanges/xm')).body.data;
    assert.equal(xm.display.partner_code, 'BACKCOMTRADER');
    const r = await put(admin, `/api/admin/exchanges/${xm.id}`, { name: 'XM', broker_type: 'forex', ib_share_pct: 80 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const pub = (await t.client().get('/api/public/brokers')).body.data.brokers.find((b) => b.slug === 'xm');
    assert.equal(pub.ib_share_pct, 80);
  });
});
