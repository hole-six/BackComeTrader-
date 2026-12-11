// Crypto payout batches from a (mocked) partner API, cross-source idempotency with file imports, jobs, wallet reviews
// (video), uploads + storage, Facebook-lead ingest, exchange/partner-code/campaign CRUD.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { createIntegrations } from '../integrations/index.mjs';

const PW = 'Secret123';
async function verified(t, email) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
  await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
  return c;
}
async function lastCode(t, to) {
  const m = (await t.mails()).filter((x) => x.to === to).at(-1);
  return /\b(\d{6})\b/.exec(m.subject)[1];
}
function multipart(fields, file) {
  const b = '----bct' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (file) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${file.field || 'file'}"; filename="${file.name}"\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`), Buffer.from(file.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } };
}
const send = (c, method, path, mp) => c.req(method, path, { body: mp.body, headers: mp.headers });
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(2048, 2)]);

describe('payouts, reviews, uploads, catalogue', () => {
  let t, root, boss, alice, mexcId, okxId;
  const mexcCalls = [];

  before(async () => {
    t = await startApp({ google: false, env: { FB_LEADS_INGEST_TOKEN: 'ingest-secret-123', SUPPORTED_VENUES: 'all' } });
    for (const e of ['admin@example.com', 'boss@example.com', 'alice@example.com']) await verified(t, e);
    root = await login(t, 'admin@example.com');
    boss = await login(t, 'boss@example.com');
    alice = await login(t, 'alice@example.com');
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data;
    mexcId = ex.find((e) => e.slug === 'mexc').id;
    okxId = ex.find((e) => e.slug === 'okx').id;
    // MEXC partner API, mocked: commission for one linked and one unknown UID
    const fetchImpl = async (url) => {
      mexcCalls.push(url);
      if (String(url).includes('/rebate/affiliate/commission')) {
        return new Response(JSON.stringify({ data: { resultList: [{ uid: '3003', total: '6' }, { uid: '4004', total: '2.5' }], totalPage: 1 } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { resultList: [{ uid: '3003', inviteTime: 1700000000000 }] } }), { status: 200 });
    };
    Object.assign(t.app.integrations, createIntegrations({ env: { MEXC_AFFILIATE_API_KEY: 'k', MEXC_AFFILIATE_API_SECRET: 's' }, fetchImpl, now: t.app.now }));
    const l = await alice.post('/api/user/user-exchanges', { exchange_id: mexcId, uid: '3003' });
    await new Promise((r) => setTimeout(r, 30)); // the async partner check on submit
    const q = (await root.get('/api/admin/user-exchanges?status=pending')).body.data.user_exchanges[0];
    assert.equal(q.auto_check.linked, true, 'partner API confirmed the UID');
    await root.req('PATCH', `/api/admin/user-exchanges/${l.body.data.id}/status`, { json: { status: 'approved' } });
  });
  after(async () => { await t.close(); });

  test('partner-API sync builds a pending batch; root approves with a bound code; credit happens once', async () => {
    const s = await root.post(`/api/admin/affiliate-data/sync/${mexcId}`, { period_from: '2026-11-23', period_to: '2026-11-29' });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assert.equal(s.body.data.inserted, 2);
    const batchId = s.body.data.batch_id;
    const b = (await root.get(`/api/admin/crypto-payouts/${batchId}`)).body.data;
    assert.equal(b.status, 'pending');
    assert.equal(b.backcom_amount, 6);
    assert.deepEqual(b.rows.map((r) => [r.uid, r.status]).sort(), [['3003', 'pending'], ['4004', 'skipped']]);
    assert.equal((await boss.post(`/api/admin/crypto-payouts/${batchId}`, { action: 'approve', email_code: '123456' })).status, 403);
    assert.equal((await boss.post(`/api/admin/crypto-payouts/${batchId}/approve-code`, {})).status, 403);
    await root.post(`/api/admin/crypto-payouts/${batchId}/approve-code`, {});
    const code = await lastCode(t, 'admin@example.com');
    const ap = await root.post(`/api/admin/crypto-payouts/${batchId}`, { action: 'approve', email_code: code });
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    assert.equal(ap.body.data.status, 'approved');
    assert.equal((await alice.get('/api/user/wallet')).body.data.balance, '6.00');
    assert.equal((await root.post(`/api/admin/crypto-payouts/${batchId}`, { action: 'reject' })).status, 409);
    // the same commission in a file for the same period cannot be credited again
    const csv = 'UID,Commission\n3003,6\n';
    const pv = (await send(root, 'POST', '/api/admin/affiliate/preview-excel', multipart({ exchange_id: mexcId, import_time_from: '2026-11-23', import_time_to: '2026-11-29' }, { name: 'm.csv', data: csv }))).body.data;
    assert.equal(pv.rows[0].status, 'duplicate_period');
    assert.equal(pv.rows[0].duplicate.source, 'api');
    // a rebuilt batch for the same week is locked
    assert.equal((await root.post('/api/admin/crypto-payouts', { exchange_id: mexcId, period_from: '2026-11-23', period_to: '2026-11-29' })).status, 409);
    assert.ok(mexcCalls.some((u) => String(u).includes('signature=')));
  });

  test('jobs can be listed, run and disabled', async () => {
    const list = (await root.get('/api/admin/system/jobs')).body.data;
    assert.deepEqual(list.map((j) => j.key).sort(), ['cleanup', 'crypto_weekly', 'email_campaigns', 'email_lifecycle', 'pwa_push', 'sheets_export', 'uid_autocheck']);
    const run = await root.post('/api/admin/system/jobs', { key: 'cleanup', action: 'run' });
    assert.equal(run.body.data.ok, true);
    await root.post('/api/admin/system/jobs', { key: 'crypto_weekly', action: 'disable' });
    t.advance(31_000);
    assert.equal((await root.get('/api/admin/system/jobs')).body.data.find((j) => j.key === 'crypto_weekly').enabled, false);
    assert.equal((await root.get('/api/admin/system')).body.data.ledger, true);
  });

  test('wallet review: code, video upload opens a ticket, reviewer must watch before approving', async () => {
    const wl = await alice.post('/api/user/whitelist-addresses', { network: 'bsc', address: '0xAbC0000000000000000000000000000000000001' });
    await alice.post('/api/user/whitelist-addresses/verify-otp', { otp: await lastCode(t, 'alice@example.com') });
    const rv = await alice.post('/api/user/wallet-reviews', { whitelist_address_id: wl.body.data.id });
    assert.equal(rv.status, 201);
    assert.equal(rv.body.data.status, 'awaiting_video');
    assert.match(rv.body.data.code, /^BCT-[0-9A-F]{6}$/);
    const up = await send(alice, 'POST', `/api/user/wallet-reviews/${rv.body.data.id}/video`, multipart({ seconds: 42 }, { field: 'video', name: 'v.mp4', type: 'video/mp4', data: MP4 }));
    assert.equal(up.status, 200, JSON.stringify(up.body));
    assert.equal(up.body.data.status, 'pending');
    const q = (await root.get('/api/admin/wallet-reviews?status=pending')).body.data;
    assert.equal(q.items.length, 1);
    const id = q.items[0].id;
    assert.equal((await root.post(`/api/admin/wallet-reviews/${id}/decide`, { approve: true })).body.message, 'watch_video_first');
    const vid = await root.get(`/api/admin/wallet-reviews/${id}/video`);
    assert.equal(vid.status, 200);
    const d = await root.post(`/api/admin/wallet-reviews/${id}/decide`, { approve: true });
    assert.equal(d.body.data.status, 'approved');
    const tk = (await alice.get(`/api/user/tickets/${up.body.data.ticket_id}`)).body.data;
    assert.equal(tk.status, 'closed');
    assert.equal(tk.wallet_review.status, 'approved');
  });

  test('uploads: images only (magic bytes), public ones served from /api/storage-file', async () => {
    const bad = await send(root, 'POST', '/api/admin/uploads', multipart({ folder: 'cms' }, { name: 'x.png', type: 'image/png', data: Buffer.from('<svg onload=alert(1)>') }));
    assert.equal(bad.status, 415);
    const ok1 = await send(root, 'POST', '/api/admin/uploads', multipart({ folder: 'cms' }, { name: 'x.png', type: 'image/png', data: PNG }));
    assert.equal(ok1.status, 201);
    const f = await t.client().get(ok1.body.data.url);
    assert.equal(f.status, 200);
    assert.equal(f.headers.get('content-type'), 'image/png');
    assert.equal((await alice.get('/api/storage-file/../../etc/passwd')).status, 404);
    assert.equal((await send(alice, 'POST', '/api/admin/uploads', multipart({}, { name: 'x.png', data: PNG }))).status, 403);
  });

  test('Facebook-lead ingest uses its own bearer token (no Origin) and lands in the inbox', async () => {
    const c = t.client();
    assert.equal((await c.req('POST', '/api/integrations/fb-leads', { json: { leads: [] }, origin: false })).status, 401);
    const r = await c.req('POST', '/api/integrations/fb-leads', { json: { leads: [{ name: 'Minh', phone: '0901', group: 'Forex VN', answers: ['Exness'], fb_profile: 'fb.com/minh' }] }, origin: false, headers: { Authorization: 'Bearer ingest-secret-123' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.inserted, 1);
    const inbox = (await root.get('/api/admin/fb-leads')).body.data;
    assert.equal(inbox.items[0].group, 'Forex VN');
    assert.deepEqual(inbox.groups, ['Forex VN']);
  });

  test('exchange catalogue CRUD, partner codes and campaigns', async () => {
    const e = await root.post('/api/admin/exchanges', { name: 'New Broker', broker_type: 'forex', rebate_rules: { kind: 'forex', ib_share_pct: 80 }, manual_rate: 80, status: 'active' });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    assert.equal(e.body.data.slug, 'new-broker');
    assert.equal((await root.post('/api/admin/exchanges', { name: 'X', broker_type: 'crypto', api_secret: 'oops' })).body.errors.api_secret[0], 'store_in_env');
    const pc = await root.post(`/api/admin/exchanges/${e.body.data.id}/partner-codes`, { code: 'BCT80', link: 'https://partner.example/ref?c=BCT80', is_default: true });
    assert.equal(pc.status, 201);
    assert.equal((await root.get(`/api/admin/exchanges/${e.body.data.id}`)).body.data.ref_code, 'BCT80');
    assert.equal((await root.req('PATCH', `/api/admin/exchanges/${e.body.data.id}/status`, { json: { status: 'inactive' } })).body.data.status, 'inactive');
    assert.equal((await root.req('DELETE', `/api/admin/exchanges/${e.body.data.id}`)).body.message, 'deleted');
    assert.equal((await root.req('DELETE', `/api/admin/exchanges/${mexcId}`)).body.message, 'deactivated', 'an exchange with history is only deactivated');
    const cmp = await root.post('/api/admin/campaigns', { exchange_id: okxId, title: 'Refer friends', title_vi: 'Giới thiệu bạn bè', link_to_post: '/app/referral', tag: 'On going', start_date: '2026-12-01', end_date: '2026-11-01' });
    assert.equal(cmp.body.errors.end_date[0], 'after_start');
    const c2 = await root.post('/api/admin/campaigns', { exchange_id: okxId, title: 'Refer friends', link_to_post: '/app/referral', tag: 'On going', start_date: '2026-12-01', end_date: '2026-12-31' });
    assert.equal(c2.status, 201);
    const pub = (await t.client().get('/api/campaigns')).body.data.campaigns;
    assert.equal(pub[0].title, 'Refer friends');
    assert.equal(pub[0].exchange.name, 'OKX');
    const st = (await root.get('/api/admin/campaigns/statistics')).body.data;
    assert.equal(st.total, 1);
  });
});
