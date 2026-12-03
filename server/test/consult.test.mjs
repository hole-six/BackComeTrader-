import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const VECTORS = JSON.parse(readFileSync(fileURLToPath(new URL('../../docs/research/rea/home-static/test-vectors.json', import.meta.url)), 'utf8'))
  .vectors.filter((v) => /^TV-CF-\d+$/.test(v.id));

const payload = (inputs, extra = {}) => ({
  name: inputs.name.trim(), email: inputs.email.trim(), phone: inputs.phone.trim(), telegram: inputs.telegram.trim(),
  exchange: inputs.exchange, website: '', locale: 'vi', source: 'page', page: '/vi/dang-ky-hoan-phi', fillMs: 6700, ...extra,
});

describe('POST /api/consult (contract src/api/home-static.md)', () => {
  let t;
  let ip = 0;
  // Each request comes from a fresh IP (X-Real-IP via loopback proxy) so the per-IP limit does not interfere.
  const post = (body, o = {}) => t.client().req('POST', '/api/consult', {
    json: body, headers: { 'X-Real-IP': `10.0.0.${++ip}`, ...(o.headers || {}) }, ...o,
  });
  const leads = () => t.app.db.prepare('SELECT * FROM consult_leads ORDER BY id').all();

  before(async () => { t = await startApp({ google: false }); });
  after(async () => { await t.close(); });
  beforeEach(() => t.app.limiter.buckets.clear());

  test('test vectors loaded', () => assert.equal(VECTORS.length, 8));

  for (const v of VECTORS) {
    test(`${v.id}: ${JSON.stringify(v.inputs).slice(0, 90)}`, async () => {
      const before = leads().length;
      const r = await post(payload(v.inputs));
      const exp = v.expected;
      const required = Object.entries(exp.errors).filter(([, code]) => code === 'required');
      if (exp.submits) {
        assert.equal(r.status, 201);
        assert.equal(r.body.success, true);
        assert.equal(leads().length, before + 1);
      } else if (required.length) {
        // Empty required fields: the source answers 400 badBody.
        assert.equal(r.status, 400);
        assert.deepEqual(r.body, { success: false, message: 'badBody', data: null });
      } else {
        assert.equal(r.status, 422);
        assert.equal(r.body.success, false);
        assert.equal(r.body.message, 'Thông tin đăng ký chưa hợp lệ.');
        assert.equal(r.body.data, null);
        assert.deepEqual(Object.keys(r.body.errors).sort(), Object.keys(exp.errors).sort());
        for (const k of Object.keys(exp.errors)) assert.deepEqual(r.body.errors[k], ['invalid']);
        assert.equal(leads().length, before);
      }
    });
  }

  test('observed 422 shape with fillMs too fast, localised message', async () => {
    const r = await post({ name: 'Ann', email: 'abc@def', phone: '12345', telegram: 'https://t.me/' + 'a'.repeat(70), exchange: '', website: '', locale: 'vi', source: 'page', page: '/vi', fillMs: 100 });
    assert.equal(r.status, 422);
    assert.deepEqual(r.body, {
      success: false, message: 'Thông tin đăng ký chưa hợp lệ.',
      errors: { email: ['invalid'], phone: ['invalid'], telegram: ['invalid'], fillMs: ['too_fast'] }, data: null,
    });
    const en = await post(payload({ name: 'Ann', email: 'a@b.cd', phone: '0123456', telegram: '', exchange: '' }, { locale: 'en', fillMs: 100 }));
    assert.equal(en.body.message, 'Registration details are invalid.');
    assert.deepEqual(en.body.errors, { fillMs: ['too_fast'] });
  });

  test('400 badJson / badBody, 405 on GET', async () => {
    const bad = await t.client().req('POST', '/api/consult', { body: '{"name":', headers: { 'Content-Type': 'application/json' } });
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.body, { success: false, message: 'badJson', data: null });
    const empty = await post({});
    assert.deepEqual([empty.status, empty.body], [400, { success: false, message: 'badBody', data: null }]);
    const get = await t.client().get('/api/consult');
    assert.equal(get.status, 405);
  });

  test('payload stored as sent: telegram unstripped, unknown exchange accepted', async () => {
    const r = await post({ name: 'Ann', email: 'a@b.cd', phone: '0123456', telegram: 'https://t.me/ann', exchange: 'NotAnExchange', website: '', locale: 'en', source: 'popup', page: '/en/rebate-signup', fillMs: 6700 });
    assert.equal(r.status, 201);
    const row = leads().at(-1);
    assert.equal(row.telegram, 'https://t.me/ann');
    assert.equal(row.exchange, 'NotAnExchange');
    assert.equal(row.source, 'popup');
    assert.equal(row.locale, 'en');
    assert.equal(row.page, '/en/rebate-signup');
  });

  test('partner form exchange "Đối tác · <type>" accepted', async () => {
    const r = await post(payload({ name: 'Partner Co', email: 'p@x.co', phone: '+84 912 345 678', telegram: '', exchange: 'Đối tác · IB' }));
    assert.equal(r.status, 201);
  });

  test('app service forms: source vps / trade-quy and the request note are stored, mailed and shown to admins', async () => {
    const n = (await t.mails()).length;
    const note = 'Gói quan tâm: Tiêu chuẩn\nGhi chú: cần VPS gần máy chủ Exness';
    const r = await post(payload({ name: 'Vps User', email: 'vps@x.co', phone: '0912345678', telegram: '@vps', exchange: 'Exness' }, { source: 'vps', page: '/vi/app/vps', note }));
    assert.equal(r.status, 201);
    const row = leads().at(-1);
    assert.deepEqual([row.source, row.page, row.note, row.exchange], ['vps', '/vi/app/vps', note, 'Exness']);
    const sent = (await t.mails()).slice(n);
    assert.ok(sent.length >= 1);
    assert.match(sent[0].text, /cần VPS gần máy chủ Exness/);
    assert.match(sent[0].text, /vps/);
    const fund = await post(payload({ name: 'Fund User', email: 'fund@x.co', phone: '0912345679', telegram: '', exchange: '' }, { source: 'trade-quy', page: '/app/trade-quy', locale: 'en', note: 'x'.repeat(1500) }));
    assert.equal(fund.status, 201);
    const f = leads().at(-1);
    assert.equal(f.source, 'trade-quy');
    assert.equal(f.note.length, 1000, 'note capped at 1000 characters');
    // unknown source values still fall back to "page"; no note stays NULL
    await post(payload({ name: 'Other', email: 'o@x.co', phone: '0912345670', telegram: '', exchange: '' }, { source: 'evil<script>' }));
    assert.deepEqual([leads().at(-1).source, leads().at(-1).note], ['page', null]);
    // admin list (Admin → Đăng Ký Tư Vấn) returns the source and the note
    const PW = 'Secret123';
    await t.client().post('/api/auth/register', { name: 'admin', email: 'admin@example.com', password: PW });
    await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
    const admin = t.client();
    assert.equal((await admin.post('/api/auth/login', { email: 'admin@example.com', password: PW })).status, 200);
    const list = await admin.get('/api/admin/consult?q=vps@x.co');
    assert.equal(list.status, 200);
    const item = list.body.data.items.find((x) => x.email === 'vps@x.co');
    assert.deepEqual([item.source, item.page, item.note], ['vps', '/vi/app/vps', note]);
  });

  test('honeypot: 200 and nothing stored', async () => {
    const before = leads().length;
    const r = await post(payload({ name: 'Bot', email: 'bot@x.co', phone: '0123456', telegram: '', exchange: '' }, { website: 'http://spam' }));
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.equal(leads().length, before);
  });

  test('lead is e-mailed to every ADMIN_EMAILS address with Reply-To = lead', async () => {
    const n = (await t.mails()).length;
    await post(payload({ name: 'Mail Me', email: 'lead@x.co', phone: '0912345678', telegram: '@lead', exchange: 'Exness' }));
    const sent = (await t.mails()).slice(n);
    assert.deepEqual(sent.map((m) => m.to).sort(), ['admin@example.com', 'boss@example.com']);
    assert.equal(sent[0].replyTo, 'lead@x.co');
    assert.match(sent[0].subject, /Mail Me/);
    assert.match(sent[0].text, /0912345678/);
  });

  test('rate limit: 5 per IP per 10 minutes, then 429', async () => {
    const c = t.client();
    const body = payload({ name: 'Ann', email: 'a@b.cd', phone: '0123456', telegram: '', exchange: '' });
    for (let i = 0; i < 5; i++) {
      assert.equal((await c.req('POST', '/api/consult', { json: body, headers: { 'X-Real-IP': '192.0.2.1' } })).status, 201);
    }
    const r = await c.req('POST', '/api/consult', { json: body, headers: { 'X-Real-IP': '192.0.2.1' } });
    assert.equal(r.status, 429);
    assert.equal(r.body.success, false);
  });

  test('foreign origin rejected (no CORS)', async () => {
    const r = await t.client('https://evil.example').req('POST', '/api/consult', { json: payload({ name: 'A', email: 'a@b.cd', phone: '0123456', telegram: '', exchange: '' }) });
    assert.equal(r.status, 403);
  });
});
