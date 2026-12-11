// Google Sheets report (services/sheets-export.mjs, integrations/google-sheets.mjs, routes/admin-sheets.mjs) against a
// mocked Google (no network): key upload is sealed and never returned, the signed JWT, the tabs and their rows, customer /
// IB split, not-connected users, referrals, permissions, and the job only running when configured.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { parseServiceAccount, sheetIdFrom, col } from '../integrations/google-sheets.mjs';
import { vnTime } from '../services/sheets-export.mjs';

const PW = 'Secret123';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEYFILE = JSON.stringify({ type: 'service_account', project_id: 'p', client_email: 'bct-sheets@p.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' });
const SHEET = '1e0vjDG_A-gupr9sD_6WPvKXBGWaDJPU_G5ar0i3XbzI';

function mockGoogle() {
  const m = { tabs: new Map([['Trang tính1', [['giữ nguyên']]], ['Vantage', [['bảng cũ']]]]), calls: [], requests: [], cells: [], jwtOk: null };
  m.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    m.calls.push(`${init.method || 'GET'} ${u.pathname}`);
    if (u.host === 'oauth2.googleapis.com') {
      const assertion = new URLSearchParams(init.body).get('assertion');
      const [h, p, s] = assertion.split('.');
      m.jwtOk = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(s, 'base64url'));
      m.claims = JSON.parse(Buffer.from(p, 'base64url').toString());
      return json(200, { access_token: 'ya29.test', expires_in: 3600 });
    }
    if (init.headers?.Authorization !== 'Bearer ya29.test') return json(401, { error: { message: 'no auth' } });
    if (!u.pathname.includes(SHEET)) return json(404, { error: { message: 'Requested entity was not found.' } });
    let id = 0;
    const props = () => [...m.tabs.keys()].map((title) => ({ properties: { title, sheetId: ++id } }));
    if (!init.method || init.method === 'GET') return json(200, { properties: { title: 'Bảng' }, sheets: props() });
    const body = JSON.parse(init.body);
    const tabOf = (range) => decodeURIComponent(range).split('!')[0].slice(1, -1).replace(/''/g, "'");
    if (init.method === 'PUT') { m.cells.push([tabOf(u.pathname.split('/values/')[1]), body.values[0][0]]); return json(200, {}); }
    if (u.pathname.endsWith('/values:batchUpdate')) { for (const d of body.data) m.tabs.set(d.range.split('!')[0].slice(1, -1).replace(/''/g, "'"), d.values); return json(200, {}); }
    if (u.pathname.endsWith(':batchUpdate')) {
      m.requests.push(...(body.requests || []));
      const titles = [...m.tabs.keys()];
      for (const r of body.requests || []) if (r.deleteSheet) m.tabs.delete(titles[r.deleteSheet.sheetId - 1]);
      const replies = (body.requests || []).map((r) => (r.addSheet ? (m.tabs.set(r.addSheet.properties.title, []), { addSheet: { properties: { title: r.addSheet.properties.title, sheetId: 100 + m.tabs.size } } }) : {}));
      return json(200, { replies });
    }
    // leftover rows of a longer earlier version: 'Tab'!A{n}:Z{max}
    if (u.pathname.endsWith('values:batchClear')) { for (const r of body.ranges) { const from = Number(/!A(\d+):/.exec(r)[1]); m.tabs.set(tabOf(r), (m.tabs.get(tabOf(r)) || []).slice(0, from - 1)); } return json(200, {}); }
    return json(400, { error: { message: 'unexpected' } });
  };
  return m;
}

describe('Google Sheets helpers', () => {
  test('key file, sheet link, columns, Vietnam time', () => {
    assert.equal(parseServiceAccount(KEYFILE).client_email, 'bct-sheets@p.iam.gserviceaccount.com');
    assert.throws(() => parseServiceAccount('{"type":"authorized_user"}'), /service account/);
    assert.equal(sheetIdFrom(`https://docs.google.com/spreadsheets/d/${SHEET}/edit?gid=0#gid=0`), SHEET);
    assert.equal(sheetIdFrom('nope'), null);
    assert.deepEqual([col(1), col(26), col(27)], ['A', 'Z', 'AA']);
    assert.equal(vnTime(Date.UTC(2026, 11, 11, 17, 5)), '12/12/2026 00:05');
  });
});

describe('Google Sheets report', () => {
  let t, root, m, exId, xmId;
  const reg = async (email, extra = '') => {
    await t.client().post(`/api/auth/register${extra}`, { name: 'u' + email.split('@')[0], email, password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
  };
  const login = async (email) => { const c = t.client(); assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200); return c; };
  const uid = (email) => t.app.db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;

  before(async () => {
    t = await startApp({ google: false });
    m = mockGoogle();
    t.app.sheets.fetchImpl = m.fetch;
    for (const e of ['admin@example.com', 'ann@example.com', 'bob@example.com', 'cy@example.com']) await reg(e);
    root = await login('admin@example.com');
    exId = t.app.db.prepare(`SELECT id FROM exchanges WHERE slug = 'exness'`).get().id;
    xmId = t.app.db.prepare(`SELECT id FROM exchanges WHERE slug = 'xm'`).get().id;
    // ann: an approved XM customer and a pending Exness IB; bob: referred by ann, nothing linked; cy: rejected XM
    t.app.db.prepare('UPDATE users SET phone = ?, zalo = ? WHERE id = ?').run('0901234567', '0901234567', uid('ann@example.com'));
    t.app.db.prepare('UPDATE users SET referred_by = ? WHERE id = ?').run(uid('ann@example.com'), uid('bob@example.com'));
    const ins = t.app.db.prepare(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, account_number, status, reject_reason, rebate_earned_cents, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`);
    const now = t.app.now();
    const xmLink = Number(ins.run(uid('ann@example.com'), xmId, '5551234', null, 'approved', null, 1250, now, now).lastInsertRowid);
    // ann traded 2.5 lots on XM this month; one mail reached her, one failed; she turned promotions off
    t.app.db.prepare('INSERT INTO forex_sync_runs (user_forex_exchange_id, synced_at, lots, rebate_cents, period, source) VALUES (?,?,?,?,?,?)').run(xmLink, now - 86_400_000, 2.5, 450, '2026-12', 'file_import');
    t.app.db.prepare('INSERT INTO forex_sync_runs (user_forex_exchange_id, synced_at, lots, rebate_cents, period, source) VALUES (?,?,?,?,?,?)').run(xmLink, now - 60 * 86_400_000, 9, 800, '2026-10', 'file_import');
    t.app.db.prepare(`INSERT INTO mail_outbox (to_addr, subject, html, text, status, next_attempt_at, created_at, sent_at) VALUES ('ann@example.com', 'Báo cáo tháng', '', '', 'sent', 0, ?, ?)`).run(now, now);
    t.app.db.prepare(`INSERT INTO mail_outbox (to_addr, subject, html, text, status, next_attempt_at, created_at) VALUES ('ann@example.com', 'Khuyến mãi', '', '', 'failed', 0, ?)`).run(now);
    t.app.db.prepare('UPDATE users SET email_categories = ? WHERE id = ?').run(JSON.stringify({ promotions: false }), uid('ann@example.com'));
    const exLink = Number(ins.run(uid('ann@example.com'), exId, 'ann@broker.com', '77001122', 'pending', null, 0, now, now).lastInsertRowid);
    ins.run(uid('cy@example.com'), xmId, '5559999', null, 'rejected', 'not ours', 0, now, now);
    // bob registered as a Vantage IB from the Bot EA page (approved by an admin)
    t.app.db.prepare(`INSERT INTO bot_ea_ib_requests (user_id, broker, ib_account, status, created_at, updated_at, decided_at) VALUES (?,?,?,?,?,?,?)`).run(uid('bob@example.com'), 'vantage', 'VT-5001', 'approved', now, now, now);
    t.app.db.exec('CREATE TABLE IF NOT EXISTS exness_api_checks (link_id INTEGER PRIMARY KEY, result TEXT NOT NULL, checked_at INTEGER NOT NULL)');
    t.app.db.prepare('INSERT INTO exness_api_checks (link_id, result, checked_at) VALUES (?,?,?)').run(exLink, JSON.stringify({ found: true, partner_code: 'doitacsan', accounts: ['77001122'] }), now);
  });
  after(async () => { await t.close(); });

  test('dormant without a key: no job, sync refused', async () => {
    const st = (await root.get('/api/admin/integrations/sheets')).body.data;
    assert.deepEqual([st.configured, st.has_key, st.spreadsheet_id], [false, false, SHEET]);
    assert.equal(t.app.sheets.due(t.app.now(), null), false);
    assert.equal((await root.post('/api/admin/integrations/sheets/sync', {})).status, 409);
  });

  test('key upload: sealed, only the e-mail comes back; a wrong file is refused', async () => {
    assert.equal((await root.post('/api/admin/integrations/sheets/key', { key: '{"type":"x"}' })).status, 422);
    const st = (await root.post('/api/admin/integrations/sheets/key', { key: KEYFILE })).body.data;
    assert.deepEqual([st.configured, st.service_email], [true, 'bct-sheets@p.iam.gserviceaccount.com']);
    const stored = JSON.stringify(t.app.db.prepare('SELECT * FROM settings').all()) + JSON.stringify(t.app.db.prepare('SELECT * FROM audit_log').all());
    assert.ok(!stored.includes('BEGIN PRIVATE KEY') && !stored.includes(privateKey.export({ type: 'pkcs8', format: 'pem' }).split('\n')[1]), 'key stored in clear');
    assert.ok(!JSON.stringify(st).includes('PRIVATE'), 'key returned');
  });

  test('a non-root admin cannot upload a key or sync', async () => {
    t.app.db.prepare(`UPDATE users SET role = 'staff' WHERE email = 'cy@example.com'`).run();
    const staff = await login('cy@example.com');
    assert.notEqual((await staff.post('/api/admin/integrations/sheets/key', { key: KEYFILE })).status, 200);
    assert.notEqual((await staff.post('/api/admin/integrations/sheets/sync', {})).status, 200);
    t.app.db.prepare(`UPDATE users SET role = 'user' WHERE email = 'cy@example.com'`).run();
  });

  test('sync writes every tab with the right rows; other tabs are left alone', async () => {
    const r = (await root.post('/api/admin/integrations/sheets/sync', {})).body.data;
    assert.equal(r.ok, true, r.error);
    assert.equal(m.jwtOk, true);
    assert.equal(m.claims.scope, 'https://www.googleapis.com/auth/spreadsheets');
    assert.deepEqual(m.tabs.get('Trang tính1'), [['giữ nguyên']]);
    for (const tab of ['Tổng quan', 'Người dùng', 'Exness - Khách', 'Exness - IB', 'XM - Khách', 'XM - IB', 'Vantage - Khách', 'Vantage - IB', 'Chưa kết nối', 'Ai giới thiệu ai']) assert.ok(m.tabs.has(tab), tab);
    const users = m.tabs.get('Người dùng');
    const head = users[0];
    const ann = users.find((row) => row[2] === 'ann@example.com');
    assert.equal(ann[head.indexOf('Số điện thoại')], '0901234567');
    assert.match(ann[head.indexOf('XM')], /^Đã duyệt · Khách · 5551234/);
    assert.match(ann[head.indexOf('Exness')], /^Chờ duyệt · IB · 77001122/);
    assert.equal(ann[head.indexOf('Số người đã giới thiệu')], 1);
    assert.equal(ann[head.indexOf('XM: lot 30 ngày')], 2.5, 'only the last 30 days count');
    assert.equal(ann[head.indexOf('Đang giao dịch (30 ngày)')], 'Có');
    assert.deepEqual([ann[head.indexOf('Email khuyến mãi')], ann[head.indexOf('Email báo cáo tháng')], ann[head.indexOf('Tiêu đề email gần nhất')], ann[head.indexOf('Email gửi lỗi')]], ['Không', 'Có', 'Báo cáo tháng', 1]);
    const bob = users.find((row) => row[2] === 'bob@example.com');
    assert.deepEqual([bob[head.indexOf('XM: lot 30 ngày')], bob[head.indexOf('Đang giao dịch (30 ngày)')]], ['', 'Không']);
    assert.equal(m.tabs.get('Exness - IB').length, 2);
    assert.equal(m.tabs.get('Exness - Khách').length, 1);
    const xm = m.tabs.get('XM - Khách');
    assert.equal(xm.length, 3);
    const annXm = xm.find((row) => row[5] === '5551234');
    assert.deepEqual([annXm[xm[0].indexOf('Hoàn phí (USD, tổng)')], annXm[xm[0].indexOf('Hoạt động')], annXm[xm[0].indexOf('Hoàn phí 30 ngày (USD)')]], [12.5, 'Đang giao dịch', 4.5]);
    assert.ok(!m.tabs.has('Vantage'), 'the old single Vantage tab is removed');
    const vib = m.tabs.get('Vantage - IB');
    assert.deepEqual([vib.length, vib[1][2], vib[1][6], vib[1][9]], [2, 'bob@example.com', 'VT-5001', 'Đã duyệt']);
    assert.equal(m.tabs.get('Tổng quan').find((row) => row[0] === 'Vantage')[5], 1, 'Vantage IB approved count');
    const loose = m.tabs.get('Chưa kết nối').map((row) => row[2]);
    assert.ok(loose.includes('bob@example.com') && loose.includes('cy@example.com') && !loose.includes('ann@example.com'));
    const refs = m.tabs.get('Ai giới thiệu ai');
    assert.deepEqual([refs[1][1], refs[1][4]], ['ann@example.com', 'bob@example.com']);
    const summary = m.tabs.get('Tổng quan');
    assert.deepEqual(summary.find((row) => row[0] === 'XM').slice(0, 4), ['XM', 1, 0, 1]);
    const st = (await root.get('/api/admin/integrations/sheets')).body.data;
    assert.ok(st.last_at && !st.last_error);
    assert.equal(t.app.sheets.due(t.app.now(), null), true);
  });

  test('styled like the template: purple header, bands, coloured status chips, filter, tab colours', async () => {
    const req = m.requests;
    assert.ok(req.some((r) => r.addBanding?.bandedRange.rowProperties.headerColor.red > 0.3 && r.addBanding.bandedRange.rowProperties.secondBandColor), 'banding');
    assert.ok(req.some((r) => r.setBasicFilter), 'filter');
    const chips = req.filter((r) => r.addConditionalFormatRule).map((r) => r.addConditionalFormatRule.rule.booleanRule.condition.values[0].userEnteredValue);
    for (const c of ['Đã duyệt', 'Chờ duyệt', 'Từ chối', 'Chưa kết nối', 'Đang giao dịch', 'IB', 'Khách']) assert.ok(chips.includes(c), c);
    assert.ok(req.some((r) => r.updateSheetProperties?.properties.gridProperties?.hideGridlines), 'gridlines hidden');
    assert.ok(req.some((r) => r.updateSheetProperties?.properties.tabColorStyle), 'tab colour');
    const widths = req.filter((r) => r.updateDimensionProperties?.range.dimension === 'COLUMNS').map((r) => r.updateDimensionProperties.properties.pixelSize);
    assert.ok(widths.length > 20 && Math.min(...widths) >= 120, 'roomy columns');
  });

  test('every minute: unchanged data only stamps the time; a change rewrites and restyles only that tab', async () => {
    const before = m.calls.length, reqs = m.requests.length;
    await t.app.sheets.sync();
    const calls = m.calls.slice(before);
    assert.deepEqual(calls.filter((c) => !c.startsWith('POST /token')), [`PUT /v4/spreadsheets/${SHEET}/values/${encodeURIComponent("'Tổng quan'!B2")}`]);
    assert.equal(m.cells.at(-1)[0], 'Tổng quan');
    assert.equal(m.requests.length, reqs, 'no restyle');
    // a new user signs up: the sheet is rewritten; restyled tabs are the ones whose row count changed
    await reg('dan@example.com');
    const r = await t.app.sheets.sync();
    assert.equal(r.changed, true);
    assert.ok(m.tabs.get('Người dùng').some((row) => row[2] === 'dan@example.com'));
    const restyled = m.requests.slice(reqs).filter((x) => x.setBasicFilter).length;
    assert.ok(restyled >= 2 && restyled < 9, `restyled ${restyled} tabs`);
    // a shorter sheet leaves no stale rows behind
    t.app.db.prepare(`DELETE FROM users WHERE email = 'dan@example.com'`).run();
    await t.app.sheets.sync();
    assert.ok(!m.tabs.get('Người dùng').some((row) => row[2] === 'dan@example.com'));
  });

  test('a sheet not shared with the service account shows a clear error, never the key', async () => {
    await root.req('PUT', '/api/admin/integrations/sheets', { json: { spreadsheet: 'https://docs.google.com/spreadsheets/d/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/edit' } });
    const r = (await root.post('/api/admin/integrations/sheets/sync', {})).body.data;
    assert.equal(r.ok, false);
    assert.match(r.error, /not found|check the link/);
    assert.ok(!r.error.includes('PRIVATE'));
    assert.equal((await root.req('PUT', '/api/admin/integrations/sheets', { json: { spreadsheet: 'hello' } })).status, 422);
  });
});
