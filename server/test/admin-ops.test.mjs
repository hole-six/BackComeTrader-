// Endpoints and shapes added while integrating the /admin front-end with this server (task admin-integrate):
// notifications, the merged leads inbox, forex card, GA stub, system live/history/extras, jobs UI fields,
// exchange forms with blank numbers, wallet on UID-link rows, transaction overview counts, and the dev SPA fallback.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const PW = 'Secret123';
async function verified(t, email) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
  return c;
}

describe('admin ops endpoints (admin UI integration)', () => {
  let t, admin, user, exId;
  before(async () => {
    t = await startApp({ google: false, env: { FB_LEADS_INGEST_TOKEN: 'fb-token-123', SUPPORTED_VENUES: 'exness,xm,vantage,form-exchange' } });
    await verified(t, 'admin@example.com');
    await verified(t, 'trader@example.com');
    admin = await login(t, 'admin@example.com');
    user = await login(t, 'trader@example.com');
  });
  after(async () => { await t.close(); });

  test('admin-only: 401 without a session, 403 for a customer', async () => {
    for (const p of ['/api/admin/notifications', '/api/admin/leads', '/api/admin/dashboard/forex', '/api/admin/system/live', '/api/admin/system/history', '/api/admin/analytics/ga']) {
      assert.equal((await t.client().get(p)).status, 401, p);
      assert.equal((await user.get(p)).status, 403, p);
    }
  });

  test('exchange form: blank number fields are ignored; rebate rules are stored', async () => {
    const r = await admin.post('/api/admin/exchanges', { name: 'Form Exchange', broker_type: 'crypto', status: 'active', allow_connect: true, auto_rate: 80, auto_profit: null, manual_rate: '', logo: null,
      rebate_rules: { kind: 'crypto', backcom_pct: 80, exchange_pct: 0, commission_pct: 100, mode: 'approve' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    exId = r.body.data.id;
    assert.equal(r.body.data.rules.backcom_pct, 80);
    assert.equal(r.body.data.rules.mode, 'approve');
    const bad = await admin.post('/api/admin/exchanges', { name: 'Bad', broker_type: 'crypto', auto_rate: 'abc' });
    assert.equal(bad.status, 422);
  });

  test('notifications count the pending queues', async () => {
    const link = await user.post('/api/user/user-exchanges', { exchange_id: exId, uid: '55501234' });
    assert.equal(link.status, 201, JSON.stringify(link.body));
    const n = (await admin.get('/api/admin/notifications')).body.data;
    assert.equal(n.counts['/admin/user-exchanges'], 1);
    assert.ok(n.items.find((x) => x.href === '/admin/user-exchanges' && x.count === 1));
  });

  test('UID-link rows carry the customer wallet (id + balance) for the credit/debit action', async () => {
    let rows = (await admin.get('/api/admin/user-exchanges')).body.data.user_exchanges;
    assert.equal(rows[0].wallet, null);
    await admin.post('/api/admin/wallets', { user_id: rows[0].user.id });
    rows = (await admin.get('/api/admin/user-exchanges')).body.data.user_exchanges;
    assert.ok(rows[0].wallet.id > 0);
    assert.equal(rows[0].wallet.balance, '0.00');
  });

  test('leads inbox merges consult + Facebook leads with filters and counts', async () => {
    const c = await t.client().post('/api/consult', { name: 'Lead One', email: 'lead1@example.com', phone: '0901234567', exchange: 'exness', fillMs: 4000, source: 'popup' });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    const fb = await fetch(t.base + '/api/integrations/fb-leads', { method: 'POST', headers: { Authorization: 'Bearer fb-token-123', 'Content-Type': 'application/json' }, body: JSON.stringify({ leads: [{ name: 'FB Two', phone: '0912345678', group: 'G1', answers: ['a', 'b'] }] }) });
    assert.equal(fb.status, 201);
    const all = (await admin.get('/api/admin/leads')).body.data;
    assert.equal(all.pagination.total, 2);
    assert.deepEqual(all.leads.map((x) => x.source_kind).sort(), ['consult', 'fb']);
    assert.equal(all.leads.find((x) => x.source_kind === 'fb').message, 'a · b');
    assert.equal(all.counts.new, 2);
    assert.equal((await admin.get('/api/admin/leads?source=fb')).body.data.leads.length, 1);
    assert.equal((await admin.get('/api/admin/leads?search=Lead%20One')).body.data.leads[0].name, 'Lead One');
    assert.equal((await admin.get('/api/admin/leads?status=done')).body.data.pagination.total, 0);
  });

  test('forex card, GA stub, system live/history and the enriched system snapshot', async () => {
    const fx = (await admin.get('/api/admin/dashboard/forex')).body.data;
    assert.deepEqual(Object.keys(fx).sort(), ['brokers', 'series', 'top', 'totals']);
    assert.equal((await admin.get('/api/admin/analytics/ga?part=realtime')).body.data.error, 'not_configured');
    const live = (await admin.get('/api/admin/system/live')).body.data;
    for (const k of ['cpu', 'ram_pct', 'cores', 'db_ms', 'queue']) assert.ok(k in live, k);
    const hist = (await admin.get('/api/admin/system/history?range=5m')).body.data;
    assert.equal(hist.range, '5m');
    assert.ok(Array.isArray(hist.points));
    const sys = (await admin.get('/api/admin/system')).body.data;
    assert.equal(sys.db.ok, true);
    assert.ok(Number.isFinite(sys.server.uptime_s));
    assert.ok(sys.status.ok >= 1);
    assert.ok(Array.isArray(sys.exchanges) && sys.exchanges.some((e) => e.name === 'Form Exchange'));
    const jobs = (await admin.get('/api/admin/system/jobs')).body.data;
    assert.ok(jobs.every((j) => j.name && j.schedule && j.next_at));
  });

  test('transaction overview has per-type counts', async () => {
    const o = (await admin.get('/api/admin/transactions/overview?range=30d')).body.data;
    assert.deepEqual(Object.keys(o.counts).sort(), ['cashback', 'deposit', 'referral_reward', 'withdraw']);
  });
});

describe('dev static server: admin SPA fallback', () => {
  let t, dir;
  before(async () => {
    dir = mkdtempSync(join(tmpdir(), 'bct-static-'));
    mkdirSync(join(dir, 'admin'), { recursive: true });
    mkdirSync(join(dir, 'en', 'admin'), { recursive: true });
    writeFileSync(join(dir, 'admin', 'index.html'), '<p>vi admin shell</p>');
    writeFileSync(join(dir, 'en', 'admin', 'index.html'), '<p>en admin shell</p>');
    writeFileSync(join(dir, '404.html'), '<p>404</p>');
    t = await startApp({ google: false, env: { STATIC_DIR: dir } });
  });
  after(async () => { await t.close(); rmSync(dir, { recursive: true, force: true }); });

  test('deep links serve the admin shell; other unknown paths still 404', async () => {
    const vi = await fetch(t.base + '/admin/requests/123');
    assert.equal(vi.status, 200);
    assert.match(await vi.text(), /vi admin shell/);
    const en = await fetch(t.base + '/en/admin/users');
    assert.match(await en.text(), /en admin shell/);
    assert.equal((await fetch(t.base + '/nope/page')).status, 404);
  });
});

describe('env aliases (docs/KEYS.md spellings)', () => {
  test('*_AFF_API_* and ROOT_ADMIN_EMAILS reach the adapters and the root role', async () => {
    const { buildConfig } = await import('../lib/config.mjs');
    const c = buildConfig({ OKX_AFF_API_KEY: 'k', OKX_AFF_API_SECRET: 's', OKX_AFF_API_PASSPHRASE: 'p', GATE_AFF_API_KEY: 'g', ROOT_ADMIN_EMAILS: 'Root@X.com, other@x.com', ADMIN_EMAILS: 'other@x.com' });
    assert.equal(c.env.OKX_AFFILIATE_API_KEY, 'k');
    assert.equal(c.env.OKX_AFFILIATE_API_PASSPHRASE, 'p');
    assert.equal(c.env.GATE_PARTNER_API_KEY, 'g');
    assert.equal(c.rootAdminEmail, 'root@x.com');
    const own = buildConfig({ OKX_AFF_API_KEY: 'alias', OKX_AFFILIATE_API_KEY: 'own' });
    assert.equal(own.env.OKX_AFFILIATE_API_KEY, 'own');
  });
});
