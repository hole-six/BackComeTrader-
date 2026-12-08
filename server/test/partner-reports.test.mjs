// XM / Vantage automation (no broker API exists): importer aliases for their exports, broker postbacks -> forex links,
// the report mailbox (IMAP + MIME -> dry-run preview -> root-code import) and xm-setup / vantage-setup.
// Nothing leaves the machine: the IMAP server is a local fake speaking RFC 3501, the report files are the sample headers
// in fixtures/partner-reports/ (reconstructed from the brokers' public help pages, see docs/research/broker-apis/XM-VANTAGE.md).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { mapHeader, sheetRecords } from '../services/affiliate.mjs';
import { parseCsv } from '../lib/tabular.mjs';
import { parseMessage, authVerdict, parseParams, decodeWords } from '../lib/mime.mjs';
import { ImapClient, scrubImap, imapDate } from '../lib/imap.mjs';
import { detectBroker, detectPeriod, personalLink } from '../integrations/partner-brokers.mjs';
import { normalizeParams, eventKind, scrubPayload } from '../integrations/partner-postback.mjs';
import { runSetup, writeEnvKeys } from '../partner-setup.mjs';
import { parseEnv } from '../lib/config.mjs';

const PW = 'Secret123';
const fixture = (f) => readFileSync(new URL(`./fixtures/partner-reports/${f}`, import.meta.url), 'utf8');
const TOKEN_XM = 'xm-postback-token-'.padEnd(43, 'k');
const TOKEN_VT = 'vt-postback-token-'.padEnd(43, 'v');
const APP_PW = 'abcdefghijklmnop';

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
async function lastCode(t, to) {
  const m = (await t.mails()).filter((x) => x.to === to).at(-1);
  return /\b(\d{6})\b/.exec(m.subject)[1];
}

/** RFC 5322 message with spreadsheet attachments (base64). */
function mail({ from = 'Owner <backcomtrader.vn@gmail.com>', subject, auth = 'mx.google.com; dkim=pass header.i=@gmail.com; spf=pass; dmarc=pass header.from=gmail.com', files = [], forward = null }) {
  const b = 'b1_' + Math.random().toString(16).slice(2);
  const lines = [
    ...(auth ? [`Authentication-Results: ${auth}`] : []),
    `From: ${from}`, 'To: reports@example.com', `Subject: ${subject}`, 'Date: Thu, 3 Dec 2026 08:00:00 +0700', `Message-ID: <${b}@test>`,
    'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${b}"`, '', `--${b}`, 'Content-Type: text/plain; charset=utf-8', '', 'Report attached.', '',
  ];
  for (const f of files) {
    const data = Buffer.from(f.data).toString('base64').replace(/.{76}/g, '$&\r\n');
    lines.push(`--${b}`, `Content-Type: ${f.type || 'text/csv'}; name="${f.name}"`, 'Content-Transfer-Encoding: base64',
      f.rfc2231 ? `Content-Disposition: attachment; filename*=utf-8''${encodeURIComponent(f.name)}` : `Content-Disposition: attachment; filename="${f.name}"`, '', data, '');
  }
  if (forward) lines.push(`--${b}`, 'Content-Type: message/rfc822', '', forward.toString('latin1'), '');
  lines.push(`--${b}--`, '');
  return Buffer.from(lines.join('\r\n'), 'latin1');
}

/** Fake IMAP server: one mailbox, {uid: Buffer}; records the commands it saw (LOGIN redacted). */
async function fakeImap({ messages = {}, password = APP_PW } = {}) {
  const st = { seen: new Set(), commands: [], logins: 0 };
  const srv = net.createServer((sock) => {
    sock.write('* OK fake IMAP ready\r\n');
    let buf = '';
    sock.on('data', (d) => {
      buf += d.toString('latin1');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        const [tag, ...rest] = line.split(' ');
        const cmd = rest.join(' ');
        st.commands.push(/^LOGIN/i.test(cmd) ? 'LOGIN <redacted>' : cmd);
        if (/^LOGIN /i.test(cmd)) {
          st.logins++;
          const m = /^LOGIN "([^"]*)" "([^"]*)"$/i.exec(cmd);
          sock.write(m && m[2] === password ? `${tag} OK logged in\r\n` : `${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
        } else if (/^SELECT/i.test(cmd)) sock.write(`* ${Object.keys(messages).length} EXISTS\r\n${tag} OK [READ-WRITE] SELECT completed\r\n`);
        else if (/^UID SEARCH/i.test(cmd)) sock.write(`* SEARCH ${Object.keys(messages).filter((u) => !st.seen.has(Number(u))).join(' ')}\r\n${tag} OK SEARCH completed\r\n`);
        else if (/^UID FETCH (\d+) \(RFC822\.SIZE\)/i.test(cmd)) {
          const u = Number(/^UID FETCH (\d+)/i.exec(cmd)[1]);
          sock.write(`* 1 FETCH (UID ${u} RFC822.SIZE ${messages[u].length})\r\n${tag} OK FETCH completed\r\n`);
        } else if (/^UID FETCH (\d+) \(BODY\.PEEK\[\]\)/i.test(cmd)) {
          const u = Number(/^UID FETCH (\d+)/i.exec(cmd)[1]);
          sock.write(Buffer.concat([Buffer.from(`* 1 FETCH (UID ${u} BODY[] {${messages[u].length}}\r\n`), messages[u], Buffer.from(`)\r\n${tag} OK FETCH completed\r\n`)]));
        } else if (/^UID STORE (\d+)/i.test(cmd)) { st.seen.add(Number(/^UID STORE (\d+)/i.exec(cmd)[1])); sock.write(`${tag} OK STORE completed\r\n`); }
        else if (/^LOGOUT/i.test(cmd)) { sock.write(`* BYE\r\n${tag} OK LOGOUT completed\r\n`); sock.end(); }
        else sock.write(`${tag} BAD unknown\r\n`);
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  return { st, messages, factory: (o) => new ImapClient({ ...o, connect: () => net.connect(port, '127.0.0.1'), timeoutMs: 5000 }), close: () => new Promise((r) => srv.close(r)) };
}

// ================================================================================================ importer aliases
describe('XM / Vantage report columns', () => {
  test('XM Lot Rebate Statistics: Login + Lots + Lot Rebate (USD), title row and Total row skipped', () => {
    const sheet = parseCsv(fixture('xm-lot-rebate-statistics.csv'));
    const recs = sheetRecords(sheet);
    assert.deepEqual(recs.map((r) => [r.uid, r.fee_profit_cents, r.lots]), [['30212345', 6250, 12.5], ['30212346', 960, 3.2], ['30299999', 500, 1]]);
  });
  test('XM Trader Transactions: rows of one login are summed', () => {
    const recs = sheetRecords(parseCsv(fixture('xm-trader-transactions.csv')));
    assert.deepEqual(recs.map((r) => [r.uid, r.fee_profit_cents, r.lots]), [['30212345', 1750, 3.5], ['30212346', 250, 0.5]]);
  });
  test('Vantage rebate history (help-centre wording): Client Account + Traded Lots + Commission Amount, not Rebate Status', () => {
    const recs = sheetRecords(parseCsv(fixture('vantage-rebate-history.csv')));
    assert.deepEqual(recs.map((r) => [r.uid, r.fee_profit_cents, r.lots]), [['8123456', 3000, 5], ['8123457', 750, 1.25]]);
  });
  test('Vantage rebate report with the client Commission next to the IB Rebate: the Rebate column is the earnings', () => {
    const header = parseCsv(fixture('vantage-rebate-report.csv'))[0];
    const cols = mapHeader(header);
    assert.equal(header[cols.fee_profit], 'Rebate (USD)');
    assert.equal(header[cols.uid], 'Account Number');
    assert.equal(header[cols.lots], 'Traded Lots');
  });
  test('earlier formats still map the same way', () => {
    assert.deepEqual(mapHeader(['Account', 'Lots', 'Reward', 'Fee']), { uid: 0, lots: 1, fee_profit: 2, acc_fee: 3 });
    assert.deepEqual(mapHeader(['Client UID', 'Commission (USDT)', 'Trading volume']), { uid: 0, fee_profit: 1, trading_volume: 2 });
    assert.equal(mapHeader(['MT4/MT5 ID', 'Volume (Lots)', 'Commission ($)']).fee_profit, 2);
    assert.equal(mapHeader(['Trading Account No.', 'Total Lots', 'IB Commission']).uid, 0);
  });
});

// ================================================================================================ helpers
describe('partner helpers', () => {
  test('broker from subject tag, filename, sender domain, forwarded sender', () => {
    assert.equal(detectBroker({ subject: '[Vantage] tuần 1/12' }), 'vantage');
    assert.equal(detectBroker({ subject: 'Fwd: report', filename: 'XM_Lot_Rebate_Statistics.xlsx' }), 'xm');
    assert.equal(detectBroker({ subject: 'Daily report', fromAddress: 'noreply@partners.xm.com' }), 'xm');
    assert.equal(detectBroker({ subject: 'Fwd: report', fromAddress: 'owner@gmail.com', forwardedFrom: ['ib@vantagemarkets.com'] }), 'vantage');
    assert.equal(detectBroker({ subject: 'hello', fromAddress: 'a@b.com' }), null);
  });
  test('period from ISO, compact and day-first dates', () => {
    assert.deepEqual(detectPeriod('[XM] 2026-12-01 2026-12-07'), { from: '2026-12-01', to: '2026-12-07' });
    assert.deepEqual(detectPeriod('no date', 'rebate_20261207-20261201.csv'), { from: '2026-12-01', to: '2026-12-07' });
    assert.deepEqual(detectPeriod('Vantage 01/12/2026 - 07/12/2026'), { from: '2026-12-01', to: '2026-12-07' });
    assert.deepEqual(detectPeriod('XM 2026.12.03'), { from: '2026-12-03', to: '2026-12-03' });
    assert.equal(detectPeriod('account 51234567 lots 3'), null);
  });
  test('personal link adds the sub-ID parameter only when configured', () => {
    assert.equal(personalLink('https://www.vantagemarkets.com/vi/?affid=MzIzNjAxODY=&invitecode=backcomtrader', 'afp', 'ABC123'),
      'https://www.vantagemarkets.com/vi/?affid=MzIzNjAxODY%3D&invitecode=backcomtrader&afp=ABC123');
    assert.equal(personalLink('https://x.test/', null, 'ABC'), null);
    assert.equal(personalLink('https://x.test/', 'bad param', 'ABC'), null);
  });
  test('postback params: aliases, unreplaced macros, event kinds, scrubbed payload', () => {
    const p = normalizeParams({ afp: 'R1', TraderID: '8123456', Email: 'A@B.COM', event: 'Registration', CommissionAmount: '12.5', IsoCountry: 'vn' });
    assert.deepEqual(p, { subid: 'R1', account: '8123456', email: 'a@b.com', event: 'Registration', amount_cents: 1250, country: 'VN' });
    assert.equal(normalizeParams({ afp: '[afp]', login: '{login}', email: '%email%' }).subid, null);
    assert.equal(normalizeParams({ custom_acc: '777', login: '1' }, { accountField: 'custom_acc' }).account, '777');
    assert.equal(eventKind('FTD'), 'ftd');
    assert.equal(eventKind('lead'), 'registration');
    assert.equal(eventKind('click'), 'other');
    assert.equal(scrubPayload({ token: 'x', api_key: 'y', login: '1' }).token, '<redacted>');
  });
  test('MIME: base64 attachment, RFC 2231 file name, encoded subject, forwarded message, auth verdict', () => {
    const inner = mail({ from: 'XM Partners <noreply@xm.com>', subject: 'Lot Rebate Statistics 2026-12-01', auth: null, files: [{ name: 'inner.csv', data: 'Login,Lot Rebate\n1,2\n' }] });
    const raw = mail({ subject: '=?utf-8?B?' + Buffer.from('Báo cáo [XM]').toString('base64') + '?=', files: [{ name: 'báo cáo.csv', data: 'a,b\n', rfc2231: true }], forward: inner });
    const m = parseMessage(raw);
    assert.equal(m.subject, 'Báo cáo [XM]');
    assert.equal(m.fromAddress, 'backcomtrader.vn@gmail.com');
    assert.deepEqual(m.attachments.map((a) => a.filename), ['báo cáo.csv', 'inner.csv']);
    assert.equal(m.attachments[1].data.toString(), 'Login,Lot Rebate\n1,2\n');
    assert.equal(m.forwarded[0].from, 'noreply@xm.com');
    assert.equal(authVerdict(m.authResults), 'pass');
    assert.equal(authVerdict('mx; spf=fail; dmarc=fail'), 'fail');
    assert.equal(authVerdict(''), 'unknown');
    assert.equal(parseParams('attachment; filename*0="a"; filename*1="b.csv"').params.filename, 'ab.csv');
    assert.equal(decodeWords('=?iso-8859-1?Q?caf=E9?='), 'café');
  });
  test('IMAP helpers never show the password', () => {
    assert.equal(scrubImap(`B1 LOGIN "a@b.c" "${APP_PW}"`, APP_PW).includes(APP_PW), false);
    assert.equal(scrubImap('failed abcd efgh ijkl mnop', 'abcdefghijklmnop'), 'failed <secret>');
    assert.equal(imapDate(Date.UTC(2026, 11, 5)), '5-Dec-2026');
  });
});

// ================================================================================================ app
describe('XM / Vantage automation in the app', () => {
  let t, root, alice, bob, xmId, vtId, aliceRef;
  let imap;

  before(async () => {
    t = await startApp({ google: false, env: { XM_POSTBACK_TOKEN: TOKEN_XM, VANTAGE_POSTBACK_TOKEN: TOKEN_VT, VANTAGE_SUBID_PARAM: 'afp',
      REPORT_INBOX_USER: 'reports@example.com', REPORT_INBOX_APP_PASSWORD: APP_PW, REPORT_INBOX_HOST: '127.0.0.1' } });
    for (const e of ['admin@example.com', 'alice@example.com', 'bob@example.com']) await verified(t, e);
    root = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
    bob = await login(t, 'bob@example.com');
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data;
    xmId = ex.find((e) => e.slug === 'xm').id;
    vtId = ex.find((e) => e.slug === 'vantage').id;
    aliceRef = (await alice.get('/api/user/profile')).body.data.referral_code;
  });
  after(async () => { await imap?.close(); await t.close(); });

  test('postback endpoint: unknown broker or wrong token is a plain 404, no Origin needed for the right one', async () => {
    const c = t.client();
    assert.equal((await c.get(`/api/partner/postback/xm/wrong-token`)).status, 404);
    assert.equal((await c.get(`/api/partner/postback/okx/${TOKEN_XM}`)).status, 404);
    assert.equal((await c.get(`/api/partner/postback/vantage/${TOKEN_XM}`)).status, 404, 'tokens are per broker');
    const r = await c.req('POST', `/api/partner/postback/xm/${TOKEN_XM}`, { body: 'event=click', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://evil.test' } });
    assert.equal(r.status, 200);
    assert.equal(r.text, 'OK');
  });

  test('Vantage registration postback with sub-ID = referral code -> pending link marked verified, user + admin told', async () => {
    const r = await t.client().get(`/api/partner/postback/vantage/${TOKEN_VT}?event=registration&afp=${aliceRef}&trader_id=8123456&country=VN`);
    assert.equal(r.status, 200);
    const links = (await alice.get('/api/user/user-forex-exchanges')).body.data;
    const l = links.find((x) => x.exchange.slug === 'vantage');
    assert.equal(l.status, 'pending');
    assert.equal(l.account_number, '8123456');
    assert.equal(l.connection_data.verified_by, 'broker_postback');
    assert.equal(l.connection_data.matched_by, 'subid');
    const notes = (await alice.get('/api/user/notifications')).body.data;
    assert.match(JSON.stringify(notes), /Đã nhận diện tài khoản Vantage 8123456/);
    // same postback again: stored once
    assert.equal((await t.client().get(`/api/partner/postback/vantage/${TOKEN_VT}?event=registration&afp=${aliceRef}&trader_id=8123456`)).text, 'OK duplicate');
    // FTD later: same link, marked ftd, no second link
    await t.client().post(`/api/partner/postback/vantage/${TOKEN_VT}`, { event: 'FTD', afp: aliceRef, trader_id: '8123456', commission: 200 });
    const again = (await alice.get('/api/user/user-forex-exchanges')).body.data.filter((x) => x.exchange.slug === 'vantage');
    assert.equal(again.length, 1);
    assert.equal(again[0].connection_data.ftd, true);
    // the admin list shows both postbacks with their outcome
    const list = (await root.get('/api/admin/partner/postbacks?broker=vantage')).body.data;
    assert.deepEqual(list.map((x) => x.status).sort(), ['already_linked', 'linked_pending']);
  });

  test('XM webhook (JSON envelope) matched by verified e-mail; auto-approve when the owner turns it on', async () => {
    assert.equal((await root.req('PUT', '/api/admin/partner/settings', { json: { xm: { auto_approve: true } } })).status, 200);
    const r = await t.client().post(`/api/partner/postback/xm/${TOKEN_XM}`, { type: 'new_client', data: { login: '30212346', email: 'BOB@example.com' } });
    assert.equal(r.status, 200);
    const l = (await bob.get('/api/user/user-forex-exchanges')).body.data.find((x) => x.exchange.slug === 'xm');
    assert.equal(l.status, 'approved');
    assert.equal(l.connection_data.matched_by, 'email');
    const vipMail = (await t.mails()).filter((m) => m.to === 'bob@example.com' && m.subject.includes('VIP'));
    assert.equal(vipMail.length, 1);
    assert.match(vipMail[0].text, /30212346/);
    await root.req('PUT', '/api/admin/partner/settings', { json: { xm: { auto_approve: false } } });
  });

  test('unknown client -> unmatched (listed to invite); an account linked by someone else -> conflict, never relinked', async () => {
    await t.client().get(`/api/partner/postback/xm/${TOKEN_XM}?event=registration&login=30299999&email=stranger@example.com`);
    const un = (await root.get('/api/admin/partner/postbacks?status=unmatched')).body.data;
    assert.ok(un.some((x) => x.account === '30299999' && x.email === 'stranger@example.com'));
    // bob's XM account reported with alice's sub-ID: conflict
    await t.client().get(`/api/partner/postback/xm/${TOKEN_XM}?event=ftd&subid=${aliceRef}&login=30212346`);
    const all = (await root.get('/api/admin/partner/postbacks?broker=xm')).body.data;
    assert.ok(all.some((x) => x.status === 'conflict' && x.account === '30212346'));
    assert.equal((await alice.get('/api/user/user-forex-exchanges')).body.data.filter((x) => x.exchange.slug === 'xm').length, 0);
    // the stranger signs up later with the same e-mail and verifies it: rematch links the account
    await verified(t, 'stranger@example.com');
    const rm = await root.post('/api/admin/partner/postbacks/rematch', {});
    assert.equal(rm.body.data.linked, 1);
  });

  test('personal links only for brokers with a sub-ID parameter (Vantage afp here)', async () => {
    const links = (await alice.get('/api/user/partner/links')).body.data;
    assert.equal(links.length, 1);
    assert.equal(links[0].broker, 'vantage');
    assert.ok(links[0].link.endsWith(`afp=${aliceRef}`));
  });

  test('report inbox: XM export mailed with [XM] + period -> dry-run preview, owner notified, nothing credited', async () => {
    // alice's Vantage link + bob's XM link are approved for the import
    const vt = (await alice.get('/api/user/user-forex-exchanges')).body.data.find((x) => x.exchange.slug === 'vantage');
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${vt.id}/status`, { json: { status: 'approved' } });
    imap = await fakeImap({ messages: {
      7: mail({ subject: '[XM] Lot Rebate Statistics 2026-12-01 2026-12-07', files: [{ name: 'lot-rebate.csv', data: fixture('xm-lot-rebate-statistics.csv') }] }),
      8: mail({ from: 'Mallory <mallory@evil.test>', subject: '[XM] 2026-12-01 2026-12-07', auth: null, files: [{ name: 'fake.csv', data: 'Login,Lot Rebate\n30212346,9999\n' }] }),
      9: mail({ subject: 'Vantage rebate report', files: [{ name: 'vantage.csv', data: fixture('vantage-rebate-report.csv') }] }),
      10: mail({ subject: 'no attachment here' }),
    } });
    t.app.reportInbox.imapFactory = imap.factory;
    const before = (await bob.get('/api/user/wallet')).body.data.balance;
    const r = await t.app.reportInbox.poll();
    assert.equal(r.mails, 4, JSON.stringify(r));
    assert.equal(r.new_items, 2);
    assert.deepEqual([...imap.st.seen].sort(), [10, 7, 8, 9]);
    assert.ok(!imap.st.commands.some((c) => c.includes(APP_PW)));
    const items = (await root.get('/api/admin/partner/inbox')).body.data;
    const xm = items.find((i) => i.broker === 'xm' && i.status === 'preview');
    assert.equal(xm.period_from, '2026-12-01');
    assert.equal(xm.summary.valid, 1, 'only bob 30212346 is linked');
    assert.equal(xm.summary.no_user, 2);
    assert.equal(items.find((i) => i.sender === 'mallory@evil.test').status, 'rejected');
    assert.equal(items.find((i) => i.broker === 'vantage').status, 'needs_period');
    assert.equal((await bob.get('/api/user/wallet')).body.data.balance, before, 'preview never credits');
    // second poll: everything is \Seen, nothing new
    assert.equal((await t.app.reportInbox.poll()).mails, 0);
  });

  test('report inbox import needs the root e-mail code bound to the same file; a second import is refused', async () => {
    const items = (await root.get('/api/admin/partner/inbox')).body.data;
    const xm = items.find((i) => i.broker === 'xm' && i.status === 'preview');
    const pv = (await root.get(`/api/admin/partner/inbox/${xm.id}/preview`)).body.data;
    assert.equal(pv.totals.valid, 1);
    // XM rule: 90 % of the 9.60 USD lot rebate
    assert.equal(pv.rows.find((x) => x.uid === '30212346').cashback, 8.64);
    assert.equal((await root.post(`/api/admin/partner/inbox/${xm.id}/import`, { email_code: '123456' })).status, 422);
    assert.equal((await root.post('/api/admin/affiliate/import-code', { bound: pv.bound })).status, 200);
    const code = await lastCode(t, 'admin@example.com');
    const imp = await root.post(`/api/admin/partner/inbox/${xm.id}/import`, { email_code: code });
    assert.equal(imp.status, 200, JSON.stringify(imp.body));
    assert.equal(imp.body.data.wallet_credited, 8.64);
    // same idempotency key as a manual import of that account and period
    assert.ok(t.app.db.prepare('SELECT 1 FROM transactions WHERE idem_key = ?').get(`aff:${xmId}:30212346:2026-12-01:2026-12-07`));
    assert.equal((await root.get(`/api/admin/partner/inbox/${xm.id}/preview`)).status, 409);
    assert.equal((await root.get('/api/admin/partner/inbox')).body.data.find((i) => i.id === xm.id).status, 'imported');
  });

  test('report inbox: the admin sets the missing period, then the Vantage file previews', async () => {
    const vt = (await root.get('/api/admin/partner/inbox')).body.data.find((i) => i.broker === 'vantage');
    assert.equal((await root.get(`/api/admin/partner/inbox/${vt.id}/preview`)).status, 422);
    const pv = await root.get(`/api/admin/partner/inbox/${vt.id}/preview?from=2026-12-01&to=2026-12-07`);
    assert.equal(pv.status, 200);
    assert.equal(pv.body.data.rows.find((x) => x.uid === '8123456').fee_profit, 30);
    assert.equal(pv.body.data.item.status, 'preview');
    assert.equal((await root.post(`/api/admin/partner/inbox/${vt.id}/dismiss`, {})).status, 200);
  });

  test('wrong mailbox password: no crash, scrubbed error kept for the admin, backoff', async () => {
    t.app.reportInbox.cfg.pass = 'wrongpassword123';
    const r = await t.app.reportInbox.poll();
    assert.match(r.error, /login refused/);
    const st = (await root.get('/api/admin/partner/status')).body.data;
    assert.equal(st.inbox.configured, true);
    assert.ok(st.inbox.next_after);
    assert.ok(!JSON.stringify(st).includes('wrongpassword123'));
    assert.ok(!JSON.stringify(st).includes(APP_PW));
    assert.ok(!JSON.stringify(st).includes(TOKEN_XM));
    assert.equal(st.postbacks.xm.configured, true);
  });
});

describe('dormant without keys', () => {
  test('no tokens, no mailbox: endpoint 404, no inbox job, status says not configured', async () => {
    const t = await startApp({ google: false });
    try {
      assert.equal((await t.client().get(`/api/partner/postback/xm/${TOKEN_XM}`)).status, 404);
      assert.equal(t.app.reportInbox.configured, false);
      assert.deepEqual(await t.app.reportInbox.poll(), { skipped: 'not_configured' });
      assert.equal('report_inbox' in t.app.jobs.defs, false);
    } finally { await t.close(); }
  });
});

// ================================================================================================ setup script
describe('xm-setup / vantage-setup', () => {
  const memFs = (initial = {}) => {
    const files = { ...initial };
    return { files, readFileSync: (p) => { if (!(p in files)) throw new Error('ENOENT'); return files[p]; }, writeFileSync: (p, d) => { files[p] = String(d); }, chmodSync() {}, mkdirSync() {} };
  };
  const answers = (list) => { const q = [...list]; return async () => q.shift() ?? ''; };

  test('creates the postback token + mailbox keys, URL only in the 600 file, no secret printed', async () => {
    const im = await fakeImap({ messages: { 3: mail({ subject: 'x' }) } });
    try {
      const fs = memFs({ '/etc/bct/api.env': 'PORT=4700\nAPP_ORIGIN=https://backcomtrader.vn\n' });
      const out = [];
      const code = await runSetup({ broker: 'vantage', args: [], read: answers(['y', 'afp', 'y', 'reports@example.com', APP_PW, '127.0.0.1']), out: (s) => out.push(s), target: '/etc/bct/api.env', fs, imapFactory: im.factory });
      assert.equal(code, 0, out.join('\n'));
      const env = parseEnv(fs.files['/etc/bct/api.env']);
      assert.equal(env.PORT, '4700');
      assert.ok(env.VANTAGE_POSTBACK_TOKEN.length >= 40);
      assert.equal(env.VANTAGE_SUBID_PARAM, 'afp');
      assert.equal(env.REPORT_INBOX_APP_PASSWORD, APP_PW);
      const urlFile = Object.keys(fs.files).find((f) => f.endsWith('vantage-postback-url.txt'));
      assert.equal(fs.files[urlFile].trim(), `https://backcomtrader.vn/api/partner/postback/vantage/${env.VANTAGE_POSTBACK_TOKEN}`);
      const printed = out.join('\n');
      assert.ok(!printed.includes(env.VANTAGE_POSTBACK_TOKEN));
      assert.ok(!printed.includes(APP_PW));
      assert.match(printed, /1 unread/);
      // run again: token kept (not rotated) unless --rotate
      const out2 = [];
      await runSetup({ broker: 'vantage', args: ['--postback-only'], read: answers(['']), out: (s) => out2.push(s), target: '/etc/bct/api.env', fs, imapFactory: im.factory });
      assert.equal(parseEnv(fs.files['/etc/bct/api.env']).VANTAGE_POSTBACK_TOKEN, env.VANTAGE_POSTBACK_TOKEN);
      assert.match(out2.join('\n'), /already set/);
    } finally { await im.close(); }
  });

  test('--dry-run tests the mailbox but writes nothing; a refused login writes nothing and does not echo the password', async () => {
    const im = await fakeImap({ messages: {} });
    try {
      const fs = memFs({});
      const out = [];
      assert.equal(await runSetup({ broker: 'xm', args: ['--dry-run'], read: answers(['y', '', 'y', 'reports@example.com', APP_PW, '127.0.0.1']), out: (s) => out.push(s), target: '/x/api.env', fs, imapFactory: im.factory }), 0);
      assert.deepEqual(Object.keys(fs.files), []);
      assert.match(out.join('\n'), /DRY RUN: would write XM_POSTBACK_TOKEN, REPORT_INBOX_USER/);
      const out2 = [];
      assert.equal(await runSetup({ broker: 'xm', args: ['--inbox-only'], read: answers(['y', 'reports@example.com', 'notthepassword1', '127.0.0.1']), out: (s) => out2.push(s), target: '/x/api.env', fs, imapFactory: im.factory }), 1);
      assert.deepEqual(Object.keys(fs.files), []);
      assert.ok(!out2.join('\n').includes('notthepassword1'));
      assert.match(out2.join('\n'), /login refused/);
    } finally { await im.close(); }
  });

  test('writeEnvKeys keeps other lines and quotes values', () => {
    const fs = memFs({ '/a.env': '# c\nA=1\nXM_SUBID_PARAM=old\n' });
    writeEnvKeys('/a.env', { XM_SUBID_PARAM: 's1', B: 'x y' }, fs);
    const env = parseEnv(fs.files['/a.env']);
    assert.equal(env.A, '1'); assert.equal(env.XM_SUBID_PARAM, 's1'); assert.equal(env.B, 'x y');
    assert.ok(fs.files['/a.env'].startsWith('# c\n'));
  });
});
