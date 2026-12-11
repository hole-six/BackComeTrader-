import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { render, TEMPLATES, describeUa, fmtMoney } from '../mail/templates.mjs';
import { Mailer, MailNotConfiguredError } from '../mail/sender.mjs';
import { openDb } from '../lib/db.mjs';
import { buildConfig } from '../lib/config.mjs';
import { fakeTransport, quietLog } from './helpers.mjs';

const ORIGIN = 'https://backcomtrader.vn';
const SAMPLE = {
  verify: { name: 'Ann', url: ORIGIN + '/api/auth/verify?token=abc', hours: 48 },
  welcome: { name: 'Ann', url: ORIGIN + '/app/dashboard' },
  'login-alert': { name: 'Ann', time: '01/12/2026 10:00 (GMT+7)', ip: '203.0.113.9', device: 'Chrome · Windows', method: 'password', resetUrl: ORIGIN + '/app/forgot-password' },
  'password-reset': { name: 'Ann', url: ORIGIN + '/app/auth/reset-password?token=abc', minutes: 60 },
  'rebate-credited': { name: 'Ann', amount: 42.1, currency: 'USD', broker: 'Exness', period: '2026-11-01 ~ 2026-11-07', balance: 512.4, url: ORIGIN + '/app/wallet' },
  'withdrawal-status': { name: 'Ann', amount: 100, currency: 'USDT', status: 'completed', network: 'TRC20', address: 'TQ…9xF', txid: 'abc123', url: ORIGIN + '/app/wallet' },
  generic: { name: 'Ann', subject: 'Maintenance notice', body: 'Line one.\n\nLine two.', ctaUrl: ORIGIN + '/vi', ctaLabel: 'Open' },
  'consult-lead': { name: 'Ann', email: 'a@b.cd', phone: '0123456', telegram: '@ann', exchange: 'XM', locale: 'vi', source: 'page', page: '/vi/dang-ky-hoan-phi', id: 7, time: 'now', ip: '1.2.3.4' },
  test: { time: 'now', smtp: 'smtp.gmail.com:465', from: 'x@gmail.com' },
  'uid-link-status': { name: 'Ann', exchange: 'OKX', uid: '123456', status: 'rejected', reason: 'UID not under our code', url: ORIGIN + '/app/accounts' },
  'broker-account-approved': { name: 'Ann', exchange: 'Exness', uid: '123456', url: ORIGIN + '/app/rebates/connect' },
  'security-code': { name: 'Ann', code: '123456', minutes: 10, action: 'confirm a withdrawal', summary: '50.00 USDT to TRC20' },
  // customer e-mail system (server/mail/lifecycle.mjs, campaigns.mjs)
  'verify-reminder': { name: 'Ann', step: 2, url: ORIGIN + '/api/auth/verify?token=abc', code: '123456', hours: 48 },
  'onboarding-1': { name: 'Ann' },
  'onboarding-2': { name: 'Ann' },
  'onboarding-3': { name: 'Ann' },
  'onboarding-4': { name: 'Ann' },
  'pending-check': { name: 'Ann', broker: 'Exness', uid: '12345678' },
  'no-rebate-tips': { name: 'Ann', broker: 'Exness', uid: '12345678' },
  'first-rebate': { name: 'Ann', amount: 12.4, currency: 'USDT', broker: 'Exness', balance: 12.4, min: 10 },
  'withdraw-reminder': { name: 'Ann', balance: 48.2, currency: 'USDT', min: 10 },
  'monthly-summary': { name: 'Ann', month: '11/2026', brokers: [{ name: 'Exness', amount: 31.5 }], total: 31.5, balance: 52.1, referrals: { count: 2, amount: 1.5 } },
  inactive: { name: 'Ann', days: 35, promos: [{ title: 'Exness Turbo', url: ORIGIN + '/vi/exness-turbo' }] },
  'referral-signup': { name: 'Ann', friend: 'Minh T.', count: 3 },
  'referral-first-rebate': { name: 'Ann', friend: 'Minh T.' },
  'bot-ea-request': { name: 'Ann', account: 'IB12345' },
  'bot-ea-unlocked': { name: 'Ann', broker: 'Exness', uid: '12345678' },
  campaign: { name: 'Ann', subject: 'Khuyến mãi tháng 12', body: 'Nhận **thưởng 20%**. [Xem](/vi/promos)\n\n- Một\n- Hai', ctaUrl: ORIGIN + '/vi/promos', ctaLabel: 'Xem ngay' },
};

describe('mail templates', () => {
  for (const name of TEMPLATES) {
    for (const locale of ['vi', 'en']) {
      test(`${name} (${locale}) renders HTML + text`, () => {
        const m = render(name, { locale, origin: ORIGIN, data: SAMPLE[name] });
        assert.ok(m.subject && m.subject.length < 200, 'subject');
        assert.match(m.html, /^<!doctype html>/);
        assert.match(m.html, /<meta name="viewport"/, 'responsive viewport');
        assert.match(m.html, /max-width:600px/, 'fluid 600px container');
        assert.match(m.html, /@media \(max-width:620px\)/, 'mobile media query');
        assert.match(m.html, /#FFC72C/, 'gold brand colour');
        assert.match(m.html, /BackCom<span[^>]*>Trader<\/span>/, 'wordmark');
        assert.ok(m.text.includes('BackComTrader'));
        assert.ok(!m.text.includes('<'), 'text part has no HTML');
        if (SAMPLE[name].url) {
          assert.ok(m.html.includes(SAMPLE[name].url.replace(/&/g, '&amp;')), 'button link in HTML');
          assert.ok(m.text.includes(SAMPLE[name].url), 'link in text');
        }
      });
    }
  }

  test('VI copy uses Vietnamese, EN copy uses English', () => {
    assert.match(render('verify', { locale: 'vi', origin: ORIGIN, data: SAMPLE.verify }).subject, /Xác minh/);
    assert.match(render('verify', { locale: 'en', origin: ORIGIN, data: SAMPLE.verify }).subject, /Verify/);
    assert.match(render('withdrawal-status', { locale: 'vi', origin: ORIGIN, data: SAMPLE['withdrawal-status'] }).text, /Hoàn tất/);
    assert.match(render('rebate-credited', { locale: 'en', origin: ORIGIN, data: SAMPLE['rebate-credited'] }).subject, /42\.10 USD/);
  });

  test('VIP approval keeps the community link in both formats', () => {
    for (const locale of ['vi', 'en']) {
      const m = render('broker-account-approved', { locale, origin: ORIGIN, data: SAMPLE['broker-account-approved'] });
      assert.match(m.subject, /VIP/);
      assert.match(m.html, /\/assets\/img\/mail\/vip-fireworks\.gif/);
      assert.match(m.html, /href="https:\/\/t\.me\/backcomtrader_VN"/);
      assert.match(m.text, /https:\/\/t\.me\/backcomtrader_VN/);
    }
    const pending = render('uid-link-status', { data: { exchange: 'Exness', status: 'pending' } });
    assert.match(pending.subject, /chờ duyệt/);
    assert.doesNotMatch(pending.html, /vip-fireworks|backcomtrader_VN/);
  });

  test('user data is escaped and javascript: links are dropped', () => {
    const m = render('generic', {
      locale: 'en', origin: ORIGIN,
      data: { name: '<script>alert(1)</script>', subject: 'Hi "you"', body: '<img src=x onerror=alert(1)>', ctaUrl: 'javascript:alert(1)' },
    });
    assert.ok(!m.html.includes('<script>alert'));
    assert.ok(!m.html.includes('<img src=x'));
    assert.ok(m.html.includes('&lt;script&gt;'));
    assert.ok(!m.html.includes('javascript:'));
  });

  test('helpers', () => {
    assert.equal(describeUa('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'), 'Chrome · Windows');
    assert.equal(describeUa('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1'), 'Safari · iOS');
    assert.equal(fmtMoney(1234.5, 'USDT'), '1,234.50 USDT');
  });
});

describe('mail queue', () => {
  const setup = (transport, smtp = {}) => {
    let now = 1_000_000;
    const db = openDb(':memory:');
    const config = buildConfig({ APP_ORIGIN: ORIGIN, SMTP_USER: 'bot@gmail.com', SMTP_APP_PASSWORD: 'abcdabcdabcdabcd', ...smtp });
    const mailer = new Mailer({ db, config, transport, now: () => now, retryDelays: [1000, 5000], log: quietLog });
    return { db, mailer, advance: (ms) => { now += ms; } };
  };

  test('sends from "BackComTrader" <SMTP_USER> with html + text', async () => {
    const tr = fakeTransport();
    const { mailer } = setup(tr);
    mailer.send('welcome', { to: 'a@b.cd', locale: 'en', data: { name: 'A', url: ORIGIN + '/app/dashboard' }, replyTo: 'r@x.com' });
    const s = await mailer.flush();
    assert.deepEqual(s, { sent: 1, retried: 0, failed: 0 });
    assert.equal(tr.sent[0].from, '"BackComTrader" <bot@gmail.com>');
    assert.equal(tr.sent[0].to, 'a@b.cd');
    assert.equal(tr.sent[0].replyTo, 'r@x.com');
    assert.ok(tr.sent[0].html && tr.sent[0].text);
  });

  test('retries temporary failures with backoff, then delivers', async () => {
    const tr = fakeTransport();
    tr.failNext = 2;
    const { db, mailer, advance } = setup(tr);
    mailer.send('test', { to: 'a@b.cd', data: {} });
    assert.deepEqual(await mailer.flush(), { sent: 0, retried: 1, failed: 0 });
    assert.deepEqual(await mailer.flush(), { sent: 0, retried: 0, failed: 0 }, 'not due yet');
    advance(1000);
    assert.deepEqual(await mailer.flush(), { sent: 0, retried: 1, failed: 0 });
    advance(5000);
    assert.deepEqual(await mailer.flush(), { sent: 1, retried: 0, failed: 0 });
    const row = db.prepare('SELECT * FROM mail_outbox').get();
    assert.equal(row.status, 'sent');
    assert.equal(row.attempts, 3);
  });

  test('gives up after the last retry; permanent 5xx fails at once', async () => {
    const tr = fakeTransport();
    tr.failNext = 99;
    const { db, mailer, advance } = setup(tr);
    mailer.send('test', { to: 'a@b.cd', data: {} });
    await mailer.flush(); advance(1000);
    await mailer.flush(); advance(5000);
    assert.deepEqual(await mailer.flush(), { sent: 0, retried: 0, failed: 1 });
    assert.equal(db.prepare('SELECT status FROM mail_outbox').get().status, 'failed');

    const tr2 = fakeTransport();
    tr2.failNext = 1;
    tr2.failWith = { message: '550 no such user', responseCode: 550 };
    const b = setup(tr2);
    b.mailer.send('test', { to: 'nobody@b.cd', data: {} });
    assert.deepEqual(await b.mailer.flush(), { sent: 0, retried: 0, failed: 1 });
  });

  test('not configured: enqueue throws MailNotConfiguredError, trySend returns null', () => {
    const db = openDb(':memory:');
    const mailer = new Mailer({ db, config: buildConfig({}), log: quietLog });
    assert.equal(mailer.configured, false);
    assert.throws(() => mailer.send('test', { to: 'a@b.cd', data: {} }), MailNotConfiguredError);
    assert.equal(mailer.trySend('test', { to: 'a@b.cd', data: {} }), null);
  });
});
