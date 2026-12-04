// Customer e-mail system: pacing (warm-up, hourly cap, jitter, per-user cap, auto-pause), priority queueing,
// lifecycle triggers (windows, stop conditions, idempotency, OFF by default), segments, unsubscribe token + headers,
// preference enforcement, campaigns, admin auth. No network: fake SMTP transport, in-memory DB, fixed clock.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { buildConfig } from '../lib/config.mjs';
import { Mailer } from '../mail/sender.mjs';
import { Pacer, pacingDefaults, isThrottle, vnHour, cleanPacing } from '../mail/pacing.mjs';
import { unsubToken, readUnsubToken, allowed } from '../mail/prefs.mjs';
import { render, mdToHtml, TEMPLATES } from '../mail/templates.mjs';
import { cleanSegment, resolveSegment } from '../mail/campaigns.mjs';
import { startApp, fakeTransport, quietLog, ORIGIN } from './helpers.mjs';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
// 2026-12-01 10:00 ICT (03:00 UTC): inside the 08:00-21:00 sending window
const T0 = Date.UTC(2026, 11, 1, 3, 0, 0);

function rig({ cfg = {}, random = () => 0.5 } = {}) {
  const clock = { t: T0 };
  const db = openDb(':memory:');
  const config = buildConfig({ APP_ORIGIN: ORIGIN, SMTP_USER: 'bot@gmail.com', SMTP_APP_PASSWORD: 'abcdabcdabcdabcd' });
  const tr = fakeTransport();
  const mailer = new Mailer({ db, config, transport: tr, now: () => clock.t, retryDelays: [1000, 2000], log: quietLog });
  const pauses = [];
  const conf = { ...pacingDefaults({}), ...cfg };
  mailer.pacer = new Pacer({ db, now: () => clock.t, random, config: () => conf, onPause: (p) => pauses.push(p) });
  const bulk = (to, i = 0, o = {}) => mailer.enqueue({ to, subject: `Hello ${i}`, html: '<p>x</p>', text: 'x', template: 'campaign', priority: 2, ...o });
  const tx = (to, i = 0) => mailer.enqueue({ to, subject: `Code ${i}`, html: '<p>x</p>', text: 'x', template: 'security-code' });
  return { db, mailer, tr, clock, pauses, conf, bulk, tx, pacer: mailer.pacer, advance: (ms) => { clock.t += ms; } };
}

describe('pacing', () => {
  test('transactional goes out at once; bulk one at a time with a 60-180 s random gap', async () => {
    const r = rig();
    for (let i = 0; i < 5; i++) r.bulk(`u${i}@x.com`, i, { userId: 100 + i });
    r.tx('a@x.com');
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 2, 'transactional + one bulk');
    assert.equal(r.tr.sent[0].subject, 'Code 0', 'transactional first');
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 2, 'gap not elapsed');
    r.advance(119_000); // random 0.5 -> 120 s gap
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 2);
    r.advance(1_000);
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 3);
  });

  test('jitter stays inside [gap_min_s, gap_max_s]', () => {
    for (const x of [0, 0.25, 0.999999]) {
      const r = rig({ random: () => x });
      const g = r.pacer.gapMs();
      assert.ok(g >= 60_000 && g <= 180_000, `${g}`);
    }
    assert.equal(rig({ random: () => 0 }).pacer.gapMs(), 60_000);
    assert.equal(rig({ random: () => 1 }).pacer.gapMs(), 180_000);
  });

  test('hourly cap', async () => {
    const r = rig({ cfg: { hourly_cap: 3, gap_min_s: 5, gap_max_s: 5 } });
    for (let i = 0; i < 6; i++) r.bulk(`h${i}@x.com`, i, { userId: 200 + i });
    for (let i = 0; i < 10; i++) { await r.mailer.flush(); r.advance(10_000); }
    assert.equal(r.tr.sent.length, 3, 'capped at 3 within the hour');
    assert.equal(r.pacer.canSendBulk().reason, 'hourly_cap');
    r.advance(HOUR);
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 4);
  });

  test('quiet hours: no bulk between 21:00 and 08:00 ICT, transactional still sent', async () => {
    const r = rig();
    r.clock.t = Date.UTC(2026, 11, 1, 15, 0, 0); // 22:00 ICT
    assert.equal(vnHour(r.clock.t), 22);
    r.bulk('q@x.com', 1, { userId: 1 });
    r.tx('q2@x.com');
    await r.mailer.flush();
    assert.deepEqual(r.tr.sent.map((m) => m.to), ['q2@x.com']);
    assert.equal(r.pacer.canSendBulk().reason, 'quiet_hours');
    r.clock.t = Date.UTC(2026, 11, 2, 1, 0, 0); // 08:00 ICT next day
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 2);
  });

  test('warm-up: starts at 100/day, +25 after each clean sending day, capped at limit - reserve; an error day does not ramp', async () => {
    const r = rig({ cfg: { daily_limit: 300, transactional_reserve: 100, warmup_start: 100, warmup_step: 25 } });
    assert.equal(r.pacer.snapshot().state.bulk_cap_today, 100);
    const day = (n) => { r.clock.t = T0 + n * DAY; };
    const sendOne = async () => { r.bulk(`w${r.clock.t}@x.com`, r.clock.t, { userId: r.clock.t }); await r.mailer.flush(); };
    await sendOne();
    day(1); assert.equal(r.pacer.snapshot().state.bulk_cap_today, 125);
    await sendOne();
    day(2); assert.equal(r.pacer.snapshot().state.bulk_cap_today, 150);
    day(3); assert.equal(r.pacer.snapshot().state.bulk_cap_today, 150, 'no bulk on day 2: no ramp on day 3');
    await sendOne();
    r.tr.failNext = 1; r.tr.failWith = { message: 'connection reset' };
    r.tx('e@x.com'); await r.mailer.flush();
    day(4); assert.equal(r.pacer.snapshot().state.bulk_cap_today, 150, 'SMTP error on day 3: no ramp');
    for (let d = 5; d < 20; d++) { await sendOne(); day(d); }
    assert.equal(r.pacer.snapshot().state.bulk_cap_today, 200, 'never above daily_limit - reserve');
  });

  test('daily cap: transactional over the reserve shrinks the bulk budget', async () => {
    const r = rig({ cfg: { daily_limit: 30, transactional_reserve: 10, warmup_start: 15, gap_min_s: 5, gap_max_s: 5, hourly_cap: 500, user_gap_hours: 0 } });
    assert.equal(r.pacer.bulkLeftToday(), 15);
    for (let i = 0; i < 18; i++) r.tx(`t${i}@x.com`, i);
    await r.mailer.flush();
    assert.equal(r.pacer.bulkLeftToday(), 12, 'min(15, 30 - 18)');
  });

  test('per-user cap: 1 bulk mail per 48 h and 3 per week; rows slide to the next allowed slot', async () => {
    const r = rig({ cfg: { gap_min_s: 5, gap_max_s: 5 } });
    r.bulk('p@x.com', 1, { userId: 7 });
    await r.mailer.flush();
    r.bulk('p@x.com', 2, { userId: 7 });
    r.advance(10_000);
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 1);
    const row = r.db.prepare(`SELECT next_attempt_at FROM mail_outbox WHERE subject = 'Hello 2'`).get();
    assert.equal(row.next_attempt_at, T0 + 48 * HOUR, 'slid to 48 h after the first');
    // week cap: three sends spaced 48 h, the 4th waits until 7 days after the first
    const db = r.db;
    db.prepare('DELETE FROM mail_outbox').run();
    const ins = db.prepare(`INSERT INTO mail_outbox (to_addr, subject, html, text, status, attempts, next_attempt_at, created_at, sent_at, priority, user_id) VALUES ('p@x.com','s','h','t','sent',1,0,0,?,2,9)`);
    ins.run(T0 - 6 * DAY); ins.run(T0 - 4 * DAY); ins.run(T0 - 2 * DAY - HOUR);
    assert.equal(r.pacer.userNextAllowed(9, T0), T0 - 6 * DAY + 7 * DAY);
    assert.equal(r.pacer.userNextAllowed(10, T0), 0, 'other users unaffected');
  });

  test('auto-pause on a throttling answer: 6 h, then 12 h, then 24 h; owner alerted; transactional continues slowly', async () => {
    const r = rig({ cfg: { gap_min_s: 5, gap_max_s: 5, user_gap_hours: 0 } });
    assert.ok(isThrottle({ responseCode: 421, message: '421 4.7.0 Try again later' }));
    assert.ok(isThrottle({ responseCode: 550, response: '550 5.4.5 Daily user sending quota exceeded' }));
    assert.ok(!isThrottle({ responseCode: 550, message: '550 5.1.1 no such user' }));
    r.bulk('a@x.com', 1, { userId: 1 });
    r.tr.failNext = 1; r.tr.failWith = { message: '421 4.7.0 Try again later', responseCode: 421 };
    await r.mailer.flush();
    assert.equal(r.pauses.length, 1);
    assert.equal(r.pauses[0].hours, 6);
    const s = r.pacer.snapshot();
    assert.ok(s.state.paused_until && s.state.pause_reason === 'smtp_throttle');
    // paused: bulk waits, transactional one per 20 s
    r.advance(2000);
    r.tx('t1@x.com', 1); r.tx('t2@x.com', 2);
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 1, 'one transactional, then the 20 s slow pace');
    r.advance(20_000);
    await r.mailer.flush();
    assert.equal(r.tr.sent.length, 2);
    assert.equal(r.tr.sent.filter((m) => m.subject.startsWith('Hello')).length, 0, 'no bulk while paused');
    // after 6 h: second throttle -> 12 h, third -> 24 h (cap)
    r.advance(6 * HOUR);
    r.tr.failNext = 1; r.tr.failWith = { message: 'rate limited', responseCode: 450 };
    await r.mailer.flush();
    assert.equal(r.pauses.at(-1).hours, 12);
    r.advance(12 * HOUR + MIN);
    r.clock.t = Date.UTC(2026, 11, 2, 4, 0, 0); // keep inside sending hours
    r.pacer.state().paused_until = null;
    r.tr.failNext = 1; r.tr.failWith = { message: '454 4.7.0 Too many login attempts', responseCode: 454 };
    r.bulk('b@x.com', 2, { userId: 2 });
    await r.mailer.flush();
    assert.equal(r.pauses.at(-1).hours, 24);
    r.pacer.resume();
    assert.equal(r.pacer.snapshot().state.paused_until, null);
  });

  test('bounce spike pauses bulk sending', async () => {
    const r = rig({ cfg: { gap_min_s: 5, gap_max_s: 5, user_gap_hours: 0, hourly_cap: 100 } });
    r.tr.failNext = 5; r.tr.failWith = { message: '550 5.1.1 The email account does not exist', responseCode: 550 };
    for (let i = 0; i < 6; i++) r.bulk(`bad${i}@x.com`, i, { userId: 50 + i });
    for (let i = 0; i < 6; i++) { await r.mailer.flush(); r.advance(6000); }
    assert.equal(r.pauses.length, 1);
    assert.equal(r.pauses[0].reason, 'bounce_spike');
  });

  test('same bulk message to the same address within 7 days is dropped; transactional never', () => {
    const r = rig();
    assert.ok(r.bulk('d@x.com', 1));
    assert.equal(r.bulk('d@x.com', 1), null);
    assert.ok(r.bulk('d@x.com', 2));
    assert.ok(r.tx('d@x.com', 1));
    assert.ok(r.tx('d@x.com', 1));
  });

  test('priority: lifecycle before broadcast; ETA spreads a large queue over several days', async () => {
    const r = rig({ cfg: { gap_min_s: 5, gap_max_s: 5 } });
    r.bulk('b@x.com', 1, { userId: 1 });
    r.mailer.enqueue({ to: 'l@x.com', subject: 'Life', html: 'h', text: 't', priority: 1, userId: 2 });
    await r.mailer.flush();
    assert.equal(r.tr.sent[0].to, 'l@x.com');
    const eta = r.pacer.eta(600);
    assert.ok(eta > T0 + 2 * DAY, 'more than two days for 600 mails at 100/day + warm-up');
    assert.ok(r.pacer.eta(10) < T0 + HOUR);
    assert.equal(r.pacer.eta(0), null);
  });

  test('admin pacing edits are validated', () => {
    const base = pacingDefaults({});
    assert.deepEqual(cleanPacing({ hourly_cap: 20 }, base).errors, {});
    assert.ok(cleanPacing({ gap_min_s: 200, gap_max_s: 100 }, base).errors.gap_max_s);
    assert.ok(cleanPacing({ transactional_reserve: 400 }, base).errors.transactional_reserve);
    assert.ok(cleanPacing({ hourly_cap: 'x' }, base).errors.hourly_cap);
  });
});

describe('unsubscribe token, templates', () => {
  const key = Buffer.alloc(32, 7);
  test('token round-trip; tampering and other keys fail', () => {
    const t = unsubToken(key, 42, 'promotions', 'c9');
    assert.deepEqual(readUnsubToken(key, t), { userId: 42, category: 'promotions', campaignId: 9, automation: null });
    assert.equal(readUnsubToken(Buffer.alloc(32, 8), t), null);
    assert.equal(readUnsubToken(key, t.slice(0, -2) + 'xx'), null);
    const forged = Buffer.from('43.promotions.').toString('base64url') + t.slice(t.indexOf('.'));
    assert.equal(readUnsubToken(key, forged), null);
    assert.equal(readUnsubToken(key, unsubToken(key, 1, 'bogus')), null);
    assert.deepEqual(readUnsubToken(key, unsubToken(key, 3, 'onboarding', 'aonboarding_3')).automation, 'onboarding_3');
  });

  test('allowed(): transactional ignores opt-outs; everything else needs verified + master + category', () => {
    const u = { status: 'active', email: 'a@x.com', email_verified_at: 1, email_notifications: 1, email_categories: '{"promotions":false}' };
    assert.equal(allowed(u, 'transactional'), true);
    assert.equal(allowed(u, 'promotions'), false);
    assert.equal(allowed(u, 'onboarding'), true);
    assert.equal(allowed({ ...u, email_notifications: 0 }, 'onboarding'), false);
    assert.equal(allowed({ ...u, email_verified_at: null }, 'onboarding'), false, 'never unverified addresses');
    assert.equal(allowed({ ...u, email: 'administrator@local.invalid' }, 'transactional'), false);
  });

  test('every new template renders VI + EN with the unsubscribe footer, under Gmail\'s 100 KB clip', () => {
    for (const name of TEMPLATES) {
      for (const locale of ['vi', 'en']) {
        const m = render(name, { locale, origin: ORIGIN, data: { name: 'An', _category: 'onboarding', body: 'x', subject: 's' }, unsubscribeUrl: ORIGIN + '/api/mail/unsubscribe?t=abc', prefsUrl: ORIGIN + '/vi/app/settings/emails' });
        assert.ok(Buffer.byteLength(m.html) < 100_000, `${name} ${locale} size`);
        assert.ok(m.html.includes('/api/mail/unsubscribe?t=abc'), `${name} ${locale} unsubscribe link`);
        assert.ok(m.text.includes('/api/mail/unsubscribe?t=abc'));
      }
    }
    assert.match(render('onboarding-2', { locale: 'vi', origin: ORIGIN, data: {} }).html, /one\.toexness\.com\/a\/bc1000/);
    assert.match(render('onboarding-2', { locale: 'en', origin: ORIGIN, data: {} }).html, /backcomtrader\.vn\/en\/go\/vantage/);
    assert.match(render('onboarding-4', { locale: 'vi', origin: ORIGIN, data: {} }).text, /t\.me\/backcomtrader16666/);
    assert.match(render('onboarding-1', { locale: 'en', origin: ORIGIN, data: { subject: 'Custom {name}', name: 'Bo' } }).subject, /^Custom Bo$/);
    assert.ok(!/backcom\.io/i.test(TEMPLATES.map((n) => render(n, { locale: 'vi', origin: ORIGIN, data: {} }).html).join('')));
  });

  test('markdown-lite body: bold, safe links, images, bullets; no script or javascript: URLs', () => {
    const h = mdToHtml('**Big** [ok](/vi/x) [bad](javascript:alert(1)) <script>x</script>\n\n![](/api/storage-file/a.png)\n\n- one\n- two', ORIGIN);
    assert.match(h, /<strong[^>]*>Big<\/strong>/);
    assert.match(h, /href="https:\/\/backcomtrader\.vn\/vi\/x"/);
    assert.ok(!h.includes('javascript:alert(1)"'));
    assert.ok(!h.includes('<script>'));
    assert.match(h, /<img src="https:\/\/backcomtrader\.vn\/api\/storage-file\/a\.png"/);
    assert.match(h, /<li[^>]*>one<\/li>/);
  });
});

// ------------------------------------------------------------------------------------------------ app level
describe('lifecycle, segments, campaigns, unsubscribe, admin', () => {
  let t, app, admin, staff, customer;
  const PW = 'Secret123';
  const mk = (email, o = {}) => {
    const u = app.users.create({ email, name: o.name || email.split('@')[0], passwordHash: 'x', locale: o.locale || 'vi', verified: o.verified !== false });
    const sets = [];
    const args = [];
    for (const [k, v] of Object.entries(o.cols || {})) { sets.push(`${k} = ?`); args.push(v); }
    if (sets.length) app.db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...args, u.id);
    return app.users.byId(u.id);
  };
  const login = async (email) => {
    const c = t.client();
    assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
    return c;
  };
  const register = async (email) => {
    await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
    const u = app.users.byEmail(email);
    app.users.markVerified(u.id);
    return u;
  };
  const outbox = (where = '1=1', ...a) => app.db.prepare(`SELECT * FROM mail_outbox WHERE ${where} ORDER BY id`).all(...a);
  const exId = (slug) => app.db.prepare('SELECT id FROM exchanges WHERE slug = ?').get(slug).id;
  const link = (u, slug, status, o = {}) => app.db.prepare(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, status, decided_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`)
    .run(u.id, exId(slug), o.uid || String(Math.floor(Math.random() * 1e9)), status, o.decided_at ?? null, o.created_at ?? app.now(), app.now());

  before(async () => {
    t = await startApp({ google: false });
    app = t.app;
    await register('admin@example.com');
    await register('staff@example.com');
    await register('cust@example.com');
    app.db.prepare(`UPDATE users SET role = 'staff' WHERE email = 'staff@example.com'`).run();
    admin = await login('admin@example.com');
    staff = await login('staff@example.com');
    customer = await login('cust@example.com');
    await t.mails();
    t.transport.sent.length = 0;
  });
  after(async () => { await t.close(); });

  test('admin endpoints: 401 without a session, 403 for a customer and for staff', async () => {
    const paths = [['GET', '/api/admin/email/overview'], ['PUT', '/api/admin/email/pacing'], ['POST', '/api/admin/email/pacing/resume'],
      ['GET', '/api/admin/email/automations'], ['PUT', '/api/admin/email/automations/onboarding_1'], ['GET', '/api/admin/email/automations/onboarding_1/preview'],
      ['POST', '/api/admin/email/automations/onboarding_1/test'], ['GET', '/api/admin/email/campaigns'], ['POST', '/api/admin/email/campaigns'],
      ['POST', '/api/admin/email/segment-count'], ['POST', '/api/admin/email/preview'], ['POST', '/api/admin/email/test'], ['POST', '/api/admin/announcements/1/email']];
    for (const [m, p] of paths) {
      const json = m === 'GET' ? undefined : {};
      assert.equal((await t.client().req(m, p, { json })).status, 401, `${m} ${p}`);
      assert.equal((await customer.req(m, p, { json })).status, 403, `${m} ${p}`);
      assert.equal((await staff.req(m, p, { json })).status, 403, `${m} ${p}`);
    }
  });

  test('every automation is OFF by default: a run queues nothing', async () => {
    const u = mk('fresh@example.com', { cols: { email_verified_at: app.now() - 2 * DAY } });
    assert.equal(app.lifecycle.list().every((a) => a.enabled === false), true);
    assert.deepEqual(app.lifecycle.run(), { queued: 0, by: {} });
    assert.equal(outbox('user_id = ?', u.id).length, 0);
  });

  test('verify reminders: +24 h and +72 h windows, new link + code, never twice, stop once verified', async () => {
    const now = app.now();
    const a = mk('unv1@example.com', { verified: false, cols: { created_at: now - 30 * HOUR } });
    const b = mk('unv2@example.com', { verified: false, cols: { created_at: now - 80 * HOUR } });
    const c = mk('unv3@example.com', { verified: false, cols: { created_at: now - 5 * HOUR } });
    const old = mk('unv4@example.com', { verified: false, cols: { created_at: now - 20 * DAY } });
    app.lifecycle.setConfig('verify_reminder_1', { enabled: true });
    app.lifecycle.setConfig('verify_reminder_2', { enabled: true });
    const r = app.lifecycle.run();
    assert.equal(r.by.verify_reminder_1, 1);
    assert.equal(r.by.verify_reminder_2, 1);
    assert.equal(outbox('user_id = ?', a.id)[0].automation, 'verify_reminder_1');
    assert.equal(outbox('user_id = ?', b.id)[0].automation, 'verify_reminder_2');
    assert.equal(outbox('user_id = ?', c.id).length, 0, 'too early');
    assert.equal(outbox('user_id = ?', old.id).length, 0, 'too old');
    const row = outbox('user_id = ?', a.id)[0];
    assert.equal(row.priority, 1);
    assert.match(row.text, /\/api\/auth\/verify\?token=/);
    assert.ok(!row.headers, 'verification reminders are transactional: no unsubscribe');
    assert.equal(app.lifecycle.run().queued, 0, 'idempotent');
    // b verifies before the outbox sends it: skipped
    app.users.markVerified(b.id);
    for (let i = 0; i < 4; i++) { await t.mails(); t.advance(4 * MIN); }
    assert.equal(outbox('user_id = ?', b.id)[0].status, 'skipped');
    assert.equal(outbox('user_id = ?', a.id)[0].status, 'sent');
    app.lifecycle.setConfig('verify_reminder_1', { enabled: false });
    app.lifecycle.setConfig('verify_reminder_2', { enabled: false });
  });

  test('onboarding series: right step per window, stops when a broker account is linked, respects the category opt-out', async () => {
    const now = app.now();
    const d1 = mk('ob1@example.com', { cols: { email_verified_at: now - 30 * HOUR } });
    const d3 = mk('ob3@example.com', { cols: { email_verified_at: now - 4 * DAY } });
    const linked = mk('ob-linked@example.com', { cols: { email_verified_at: now - 30 * HOUR } });
    link(linked, 'exness', 'pending');
    const optedOut = mk('ob-out@example.com', { cols: { email_verified_at: now - 30 * HOUR, email_categories: '{"onboarding":false}' } });
    const later = mk('ob-later@example.com', { cols: { email_verified_at: now - 30 * HOUR } });
    for (const k of ['onboarding_1', 'onboarding_3', 'onboarding_7', 'onboarding_14']) app.lifecycle.setConfig(k, { enabled: true });
    app.lifecycle.run();
    assert.equal(outbox('user_id = ?', d1.id)[0].automation, 'onboarding_1');
    assert.equal(outbox('user_id = ?', d3.id)[0].automation, 'onboarding_3');
    assert.equal(outbox('user_id = ?', linked.id).length, 0);
    assert.equal(outbox('user_id = ?', optedOut.id).length, 0);
    const row = outbox('user_id = ?', d1.id)[0];
    const h = JSON.parse(row.headers);
    assert.match(h['List-Unsubscribe'], /^<https:\/\/backcomtrader\.vn\/api\/mail\/unsubscribe\?t=[\w.-]+>$/);
    assert.equal(h['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.match(row.html, /Huỷ nhận loại email này/);
    // `later` links an account after queueing: stop condition re-checked at send time
    link(later, 'xm', 'pending');
    for (let i = 0; i < 12; i++) { await t.mails(); t.advance(4 * MIN); }
    assert.equal(outbox('user_id = ?', later.id)[0].status, 'skipped');
    assert.equal(outbox('user_id = ?', d1.id)[0].status, 'sent');
    const sent = t.transport.sent.find((m) => m.to === 'ob1@example.com');
    assert.equal(sent.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    // day 3 for d1: per-user cap (48 h) holds the next step until then
    t.advance(2 * DAY);
    app.lifecycle.run();
    assert.equal(outbox('user_id = ? AND automation = ?', d1.id, 'onboarding_3').length, 1);
    for (const k of ['onboarding_1', 'onboarding_3', 'onboarding_7', 'onboarding_14']) app.lifecycle.setConfig(k, { enabled: false });
  });

  test('care triggers: pending > 48 h, first rebate, withdrawal reminder; owner-edited subject', async () => {
    const now = app.now();
    const p = mk('pend@example.com', { cols: { email_verified_at: now - 10 * DAY } });
    link(p, 'exness', 'pending', { created_at: now - 50 * HOUR, uid: '777001' });
    const fresh = mk('pend2@example.com', { cols: { email_verified_at: now - 10 * DAY } });
    link(fresh, 'exness', 'pending', { created_at: now - 10 * HOUR, uid: '777002' });
    const rich = mk('rich@example.com', { cols: { email_verified_at: now - 40 * DAY } });
    await app.money.credit(rich, { type: 'cashback', amountCents: 2500, idemKey: 'test:rich:1', source: 'admin_manual', exchangeId: exId('exness') });
    app.lifecycle.setConfig('pending_check', { enabled: true });
    app.lifecycle.setConfig('first_rebate', { enabled: true, subject_vi: 'Tiền về rồi {name}!' });
    app.lifecycle.setConfig('withdraw_reminder', { enabled: true });
    app.lifecycle.run();
    assert.equal(outbox('user_id = ?', p.id)[0].automation, 'pending_check');
    assert.match(outbox('user_id = ?', p.id)[0].text, /777001/);
    assert.equal(outbox('user_id = ?', fresh.id).length, 0);
    const fr = outbox('user_id = ?', rich.id);
    assert.equal(fr.length, 1, 'one bulk mail per user at a time');
    assert.equal(fr[0].automation, 'first_rebate');
    assert.equal(fr[0].subject, 'Tiền về rồi rich!');
    assert.match(fr[0].text, /25\.00 USDT/);
    // two days later (per-user cap passed): the withdrawal reminder (balance 25 >= min 10)
    for (let i = 0; i < 40; i++) { await t.mails(); t.advance(3 * MIN); }
    t.advance(2 * DAY);
    app.lifecycle.run();
    assert.equal(outbox('user_id = ? AND automation = ?', rich.id, 'withdraw_reminder').length, 1);
    t.advance(DAY);
    app.lifecycle.run();
    assert.equal(outbox('user_id = ? AND automation = ?', rich.id, 'withdraw_reminder').length, 1, 'not again within 30 days');
    for (const k of ['pending_check', 'first_rebate', 'withdraw_reminder']) app.lifecycle.setConfig(k, { enabled: false });
  });

  test('quiet hours: the lifecycle run does nothing between 21:00 and 08:00 ICT', () => {
    const keep = t.clock.t;
    t.clock.t = Date.UTC(2026, 11, 20, 16, 0, 0); // 23:00 ICT
    app.lifecycle.setConfig('inactive_30', { enabled: true });
    assert.equal(app.lifecycle.run().skipped, 'quiet_hours');
    app.lifecycle.setConfig('inactive_30', { enabled: false });
    t.clock.t = keep;
  });

  test('segments: not doing backcom, by broker, active, inactive, emails, locale; opt-outs excluded', async () => {
    const now = app.now();
    const nb = mk('seg-nb@example.com', { locale: 'en' });
    const xm = mk('seg-xm@example.com');
    link(xm, 'xm', 'approved', { decided_at: now });
    const act = mk('seg-act@example.com');
    link(act, 'vantage', 'approved', { decided_at: now });
    await app.money.credit(act, { type: 'cashback', amountCents: 100, idemKey: 'test:act:1', source: 'admin_manual', exchangeId: exId('vantage') });
    const idle = mk('seg-idle@example.com', { cols: { last_login_at: now - 100 * DAY } });
    const out = mk('seg-out@example.com', { cols: { email_categories: '{"promotions":false}' } });
    mk('seg-unv@example.com', { verified: false });
    const ids = (seg, loc = '') => resolveSegment(app.db, cleanSegment(seg), loc, app.now()).users.map((u) => u.id);
    assert.ok(ids({ type: 'not_backcom' }).includes(nb.id));
    assert.ok(!ids({ type: 'not_backcom' }).includes(xm.id));
    assert.deepEqual(ids({ type: 'broker', broker: 'xm' }), [xm.id]);
    assert.ok(ids({ type: 'active' }).includes(act.id) && !ids({ type: 'active' }).includes(xm.id));
    assert.ok(ids({ type: 'inactive', days: 90 }).includes(idle.id));
    assert.ok(!ids({ type: 'inactive', days: 90 }).includes(xm.id));
    assert.deepEqual(ids({ type: 'emails', emails: ['SEG-XM@example.com', 'nobody@example.com', 'seg-unv@example.com'] }), [xm.id]);
    assert.equal(resolveSegment(app.db, cleanSegment({ type: 'emails', emails: ['seg-xm@example.com', 'nobody@example.com'] }), '', now).unmatched, 1);
    assert.ok(ids({ type: 'all' }, 'en').every((id) => app.users.byId(id).locale === 'en'));
    const all = resolveSegment(app.db, cleanSegment({ type: 'all' }), '', now);
    assert.ok(!all.users.some((u) => u.id === out.id) && all.opted_out >= 1);
    assert.ok(!all.users.some((u) => u.email === 'seg-unv@example.com'), 'never unverified');
    assert.throws(() => cleanSegment({ type: 'broker', broker: 'binance' }));
    assert.throws(() => cleanSegment({ type: 'nope' }));
  });

  test('campaign: preview + test to the admin, send now queues paced priority-2 mail, counts, cancel; one-click unsubscribe', async () => {
    const content = { subject: 'Sự kiện tháng 12', body: 'Nhận **thưởng**. [Xem](/vi/promos)', cta_label: 'Xem', cta_url: '/vi/promos', locale: '' };
    const pv = await admin.post('/api/admin/email/preview', content);
    assert.equal(pv.status, 200);
    assert.match(pv.body.data.html, /<strong[^>]*>thưởng<\/strong>/);
    assert.ok(pv.body.data.size_bytes < 100_000);
    const before = t.transport.sent.length;
    const ts = await admin.post('/api/admin/email/test', content);
    assert.deepEqual(ts.body.data, { to: 'admin@example.com' });
    await t.mails();
    assert.ok(t.transport.sent.slice(before).some((m) => m.to === 'admin@example.com' && /^\[TEST\] Sự kiện tháng 12/.test(m.subject)), 'test mail sent at once');
    const cnt = await admin.post('/api/admin/email/segment-count', { segment: { type: 'broker', broker: 'xm' }, locale: '' });
    assert.equal(cnt.body.data.recipients, 1);
    const bad = await admin.post('/api/admin/email/campaigns', { ...content, body: '[x](javascript:alert(1))', segment: { type: 'all' } });
    assert.equal(bad.status, 422);
    const c = await admin.post('/api/admin/email/campaigns', { ...content, segment: { type: 'all' }, send: 'now' });
    assert.equal(c.status, 201);
    const id = c.body.data.id;
    assert.equal(c.body.data.status, 'sending');
    const rows = outbox('campaign_id = ?', id);
    assert.ok(rows.length >= 5);
    assert.ok(rows.every((r) => r.priority === 2 && r.category === 'promotions' && JSON.parse(r.headers)['List-Unsubscribe-Post']));
    assert.ok(!rows.some((r) => r.to_addr === 'seg-out@example.com'), 'opted-out customer not queued');
    // one-click unsubscribe from the List-Unsubscribe URL (no Origin header, like Gmail)
    const target = rows.find((r) => r.to_addr === 'seg-xm@example.com');
    const url = JSON.parse(target.headers)['List-Unsubscribe'].slice(1, -1).replace(ORIGIN, '');
    const page = await t.client().get(url);
    assert.equal(page.status, 200);
    assert.match(page.text, /Huỷ nhận email\?/);
    const oc = await t.client().req('POST', url, { body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, origin: false });
    assert.equal(oc.status, 200);
    const xm = app.users.byEmail('seg-xm@example.com');
    assert.equal(allowed(xm, 'promotions'), false);
    assert.equal(allowed(xm, 'onboarding'), true, 'only that category');
    assert.equal(outbox('id = ?', target.id)[0].status, 'skipped');
    const bogus = await t.client().req('POST', '/api/mail/unsubscribe?t=abc.def', { body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, origin: false });
    assert.equal(bogus.status, 400);
    // paced: the first flush sends at most one bulk mail
    const sentBefore = t.transport.sent.length;
    await t.mails();
    assert.ok(t.transport.sent.length - sentBefore <= 1);
    const det = (await admin.get(`/api/admin/email/campaigns/${id}`)).body.data;
    assert.equal(det.counts.unsubscribed, 1);
    assert.ok(det.counts.queued >= 1);
    assert.ok(det.eta_at);
    const ov = (await admin.get('/api/admin/email/overview')).body.data;
    assert.ok(ov.pacing.queue.broadcast >= 1);
    assert.equal(ov.pacing.config.daily_limit, 300);
    const cancel = await admin.post(`/api/admin/email/campaigns/${id}/cancel`, {});
    assert.equal(cancel.body.data.status, 'cancelled');
    assert.equal(outbox(`campaign_id = ? AND status = 'queued'`, id).length, 0);
  });

  test('scheduled campaign starts from the job tick; announcement can be e-mailed', async () => {
    const at = new Date(app.now() + 2 * HOUR).toISOString();
    const c = await admin.post('/api/admin/email/campaigns', { subject: 'Hẹn giờ', body: 'Nội dung', segment: { type: 'broker', broker: 'vantage' }, send: 'schedule', scheduled_at: at });
    assert.equal(c.body.data.status, 'scheduled');
    assert.equal(app.campaigns.tick().started.length, 0);
    t.advance(2 * HOUR + MIN);
    assert.equal(app.campaigns.tick().started[0].id, c.body.data.id);
    const ann = await admin.post('/api/admin/announcements', { title: 'Khuyến mãi lớn', body: 'Chi tiết **hấp dẫn**', audience: 'all', starts_at: app.now() - HOUR, ends_at: app.now() + DAY, active: true });
    const r = await admin.post(`/api/admin/announcements/${ann.body.data.id}/email`, { segment: { type: 'all' }, locale: 'vi', when: 'now' });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.campaign.announcement_id, ann.body.data.id);
    assert.equal(r.body.data.campaign.subject, 'Khuyến mãi lớn');
  });

  test('automations admin: list, toggle, edit text, preview, test to own address', async () => {
    const l = (await admin.get('/api/admin/email/automations')).body.data;
    assert.ok(l.automations.length >= 15);
    const ob = l.automations.find((a) => a.key === 'onboarding_1');
    assert.equal(ob.enabled, false);
    assert.ok(ob.defaults.subject.vi && ob.defaults.subject.en);
    const u = await admin.req('PUT', '/api/admin/email/automations/onboarding_1', { json: { enabled: true, subject_en: 'Welcome aboard' } });
    assert.equal(u.body.data.enabled, true);
    assert.equal(u.body.data.subject.en, 'Welcome aboard');
    const pv = await admin.get('/api/admin/email/automations/onboarding_1/preview?locale=en');
    assert.equal(pv.body.data.subject, 'Welcome aboard');
    const ts = await admin.post('/api/admin/email/automations/monthly_summary/test', { locale: 'vi' });
    assert.equal(ts.body.data.to, 'admin@example.com');
    assert.equal((await admin.req('PUT', '/api/admin/email/automations/nope', { json: {} })).status, 404);
    await admin.req('PUT', '/api/admin/email/automations/onboarding_1', { json: { enabled: false, subject_en: '' } });
    assert.equal(app.lifecycle.config('onboarding_1').subject.en, app.lifecycle.config('onboarding_1').defaults.subject.en, 'empty = default');
  });

  test('settings -> email: the four categories; transactional mail ignores them', async () => {
    const g = await customer.get('/api/user/email-preferences');
    assert.deepEqual(g.body.data.categories.map((c) => c.key), ['onboarding', 'activity', 'monthly_report', 'promotions']);
    const p = await customer.req('PUT', '/api/user/email-preferences', { json: { categories: [{ key: 'monthly_report', enabled: false }] } });
    assert.equal(p.body.data.categories.find((c) => c.key === 'monthly_report').enabled, false);
    const cust = app.users.byEmail('cust@example.com');
    assert.equal(allowed(cust, 'monthly_report'), false);
    assert.equal(allowed(cust, 'transactional'), true);
  });
});
