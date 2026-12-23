// Telegram bot: webhook secret check, account linking (token, /start, unlink), every command, inline menu, per-chat rate
// limit, user notifications (with category opt-out and blocked chats), admin alerts and the admin endpoints, all against
// a mocked Bot API (no network). docs/research/rea/telegram-bot/LEDGER.md lists the obligations.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { webhookPathFor, parseChatIds } from '../lib/telegram.mjs';
import { COMMANDS, TYPE_CATEGORY, CATEGORIES } from '../lib/telegram-bot.mjs';

const PW = 'Secret123';
const TOKEN = '123456:TEST-token_abc';
const SECRET = 'whsec_' + 'x'.repeat(40);
const PATH = webhookPathFor(SECRET);
const ADMIN_CHATS = '-1001111,-1002222';

/** Mock Bot API: records every call; sendMessage to a chat in `blocked` answers 403. */
async function startMockTelegram() {
  const calls = [];
  const blocked = new Set();
  let msgId = 0;
  const srv = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url);
    const send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (!m || m[1] !== TOKEN) return send(401, { ok: false, error_code: 401, description: 'Unauthorized' });
    const params = raw ? JSON.parse(raw) : {};
    calls.push({ method: m[2], params });
    switch (m[2]) {
      case 'getMe': return send(200, { ok: true, result: { id: 42, is_bot: true, username: 'backcomtrader_bot' } });
      case 'sendMessage':
        if (blocked.has(String(params.chat_id))) return send(403, { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' });
        return send(200, { ok: true, result: { message_id: ++msgId, chat: { id: params.chat_id }, text: params.text } });
      case 'getChatMember': return send(200, { ok: true, result: { status: Number(params.user_id) === 9001 ? 'administrator' : 'member', user: { id: params.user_id } } });
      case 'getWebhookInfo': return send(200, { ok: true, result: { url: `${ORIGIN}/api/telegram/webhook/${PATH}`, pending_update_count: 0 } });
      default: return send(200, { ok: true, result: true });
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return {
    base: `http://127.0.0.1:${srv.address().port}`, calls, blocked,
    sent: (chatId) => calls.filter((c) => c.method === 'sendMessage' && (chatId === undefined || String(c.params.chat_id) === String(chatId))),
    last: (chatId) => calls.filter((c) => c.method === 'sendMessage' && String(c.params.chat_id) === String(chatId)).at(-1)?.params,
    clear() { calls.length = 0; },
    close: () => new Promise((r) => srv.close(r)),
  };
}

async function verified(t, email, extra = {}) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW, ...extra });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  const r = await c.post('/api/auth/login', { email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}

describe('telegram: not configured', () => {
  let t;
  before(async () => { t = await startApp({ google: false }); });
  after(async () => { await t.close(); });

  test('/api/health reports telegram not_configured; webhook answers 401; linking answers 503', async () => {
    const h = await t.client().get('/api/health');
    assert.equal(h.body.data.telegram, 'not_configured');
    for (const p of ['/api/telegram/webhook', '/api/telegram/webhook/abc', `/api/telegram/webhook/${PATH}`]) {
      const r = await t.client().req('POST', p, { json: { update_id: 1 }, origin: false });
      assert.equal(r.status, 401, p);
      assert.equal(r.body.message, 'unauthorized');
    }
    await verified(t, 'nobot@example.com');
    const c = await login(t, 'nobot@example.com');
    const r = await c.post('/api/auth/create-telegram-link-token', {});
    assert.equal(r.status, 503);
    assert.equal(r.body.message, 'telegram_not_configured');
    const s = await c.get('/api/user/telegram');
    assert.equal(s.body.data.configured, false);
    assert.equal(s.body.data.linked, false);
    assert.equal(t.app.notifier.admin('x'), false);
  });
});

test('connected support bot is scoped to the support account and supports all three reply modes', async (context) => {
  const tg = await startMockTelegram();
  context.after(() => tg.close());
  const t = await startApp({ google: false, env: {
    TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_WEBHOOK_SECRET: SECRET, TELEGRAM_BOT_USERNAME: 'backcomtrader_bot',
    TELEGRAM_API_BASE: tg.base, TELEGRAM_SUPPORT_USERNAME: '@SP_BackComTrader',
  } });
  context.after(() => t.close());
  const owner = { id: 9009, username: 'SP_BackComTrader', is_bot: false };
  const other = { id: 9010, username: 'unrelated_user', is_bot: false };
  let updateId = 0;
  const hook = async fields => {
    const r = await t.client().req('POST', `/api/telegram/webhook/${PATH}`, {
      json: { update_id: ++updateId, ...fields }, origin: false, headers: { 'X-Telegram-Bot-Api-Secret-Token': SECRET },
    });
    assert.equal(r.status, 200);
  };
  const connect = (user, id, allowed = true) => hook({
    business_connection: { id, user, is_enabled: allowed, rights: { can_reply: allowed } },
  });
  const command = (text, from = owner) => hook({ message: { text, from, chat: { id: from.id, type: 'private' } } });
  const customer = (id, connection = 'support', extra = {}) => hook({
    business_message: {
      business_connection_id: connection, from: { id }, chat: { id, type: 'private' },
      date: t.clock.t / 1000, text: 'Chào anh', ...extra,
    },
  });
  const sent = () => tg.sent().filter(call => call.params.business_connection_id);

  await connect(other, 'unrelated');
  await command('/vangmat', other);
  await customer(61, 'unrelated');
  await connect(owner, 'support');
  await customer(61);
  assert.equal(sent().length, 0);

  await command('/vangmat');
  await Promise.all([customer(61), customer(61)]);
  await customer(62, 'unrelated');
  await customer(owner.id);
  await customer(63, 'support', { from: { id: 63, is_bot: true } });
  assert.equal(sent().length, 1);
  assert.equal(sent()[0].params.business_connection_id, 'support');
  assert.equal(sent()[0].params.chat_id, '61');
  assert.equal(sent()[0].params.parse_mode, undefined);
  assert.match(sent()[0].params.text, /082-601-6666/);
  await command('/online');
  await customer(64);
  assert.equal(sent().length, 1);

  await command('/giohotro 08:00 18:00');
  await customer(65); // 10:00 in Vietnam
  assert.equal(sent().length, 1);
  t.advance(9 * 3600000);
  await customer(65, 'support', { text: undefined, sticker: {} });
  assert.equal(sent().length, 2);
  await command('/giohotro 18:00 08:00'); // night shift, 19:00 is open
  await customer(66);
  assert.equal(sent().length, 2);
  await command('/chaokhach');
  await customer(66);
  await customer(67, 'support', { date: t.clock.t / 1000 - 600 });
  assert.equal(sent().length, 3);
  await command('/trangthaihotro');
  assert.match(tg.last(owner.id).text, /Luôn chào/);

  await connect(owner, 'support', false);
  await customer(68);
  await connect(owner, 'reconnected');
  await customer(68, 'reconnected');
  assert.equal(sent().length, 3);
});

describe('telegram bot', () => {
  let t, tg, alice, root, aliceId, exnessId, xmId;
  let upd = 1000;
  const CHAT = 777001; // alice's private chat (= her Telegram user id)
  const from = (id = CHAT, extra = {}) => ({ id, is_bot: false, first_name: 'Alice', username: 'alice_tg', language_code: 'vi', ...extra });
  const hook = (update, { secret = SECRET, path = PATH } = {}) => t.client().req('POST', `/api/telegram/webhook/${path}`, {
    json: { update_id: ++upd, ...update }, origin: false, headers: secret ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {},
  });
  const say = async (txt, chatId = CHAT, f = from(chatId), chatType = 'private') => {
    const r = await hook({ message: { message_id: upd, date: 1, chat: chatType === 'private' ? { id: chatId, type: 'private', first_name: f.first_name, username: f.username } : { id: chatId, type: chatType, title: 'BCT Ops' }, from: f, text: txt } });
    assert.equal(r.status, 200);
    await t.app.telegram.idle();
    return tg.last(chatId);
  };
  const tap = async (data, chatId = CHAT) => {
    const r = await hook({ callback_query: { id: 'cq' + upd, from: from(chatId), data, message: { message_id: 1, chat: { id: chatId, type: 'private' } } } });
    assert.equal(r.status, 200);
    await t.app.telegram.idle();
    return tg.last(chatId);
  };
  const flush = () => t.app.telegram.idle();
  const linkAlice = async () => {
    const r = await alice.post('/api/auth/create-telegram-link-token', {});
    assert.equal(r.status, 200);
    const m = await say(`/start ${r.body.data.token}`);
    assert.match(m.text, /Liên kết thành công/);
  };

  before(async () => {
    tg = await startMockTelegram();
    t = await startApp({
      google: false,
      env: { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: '@backcomtrader_bot', TELEGRAM_WEBHOOK_SECRET: SECRET, TELEGRAM_ADMIN_CHAT_ID: ADMIN_CHATS, TELEGRAM_API_BASE: tg.base },
    });
    t.app.telegram.minGapMs = 0;
    for (const e of ['admin@example.com', 'alice@example.com']) await verified(t, e);
    root = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
    aliceId = (await alice.get('/api/user/profile')).body.data.id;
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data;
    exnessId = ex.find((e) => e.slug === 'exness').id;
    xmId = ex.find((e) => e.slug === 'xm').id;
  });
  after(async () => { await t.close(); await tg.close(); });
  beforeEach(() => { t.app.limiter.buckets.clear(); tg.clear(); });

  test('config helpers: admin chat ids, webhook path, health', async () => {
    assert.deepEqual(parseChatIds('-1001, 123 ;@chan_name, bad id'), ['-1001', '123', '@chan_name']);
    assert.equal(PATH.length, 32);
    assert.equal(webhookPathFor(''), '');
    assert.deepEqual(t.app.telegram.adminChatIds, ['-1001111', '-1002222']);
    assert.equal(t.app.telegram.username, 'backcomtrader_bot');
    assert.equal((await t.client().get('/api/health')).body.data.telegram, 'configured');
    assert.deepEqual(COMMANDS.vi.map((c) => c[0]), COMMANDS.en.map((c) => c[0]));
    for (const c of ['start', 'help', 'rebates', 'accounts', 'ref', 'support', 'lang', 'unlink']) assert.ok(COMMANDS.vi.some((x) => x[0] === c), c);
    // Owner 2026-12-17: /balance and /withdraw are hidden (not listed, not accepted).
    for (const c of ['balance', 'withdraw']) assert.ok(!COMMANDS.vi.some((x) => x[0] === c) && !COMMANDS.en.some((x) => x[0] === c), c);
    for (const cat of Object.values(TYPE_CATEGORY)) assert.ok(CATEGORIES.includes(cat));
  });

  test('webhook: 401 without the secret header, with a wrong header or a wrong path; 200 with both, no Origin needed', async () => {
    assert.equal((await hook({ message: { chat: { id: 1, type: 'private' }, from: from(1), text: '/help' } }, { secret: null })).status, 401);
    assert.equal((await hook({}, { secret: 'wrong' })).status, 401);
    assert.equal((await hook({}, { path: 'a'.repeat(32) })).status, 401);
    assert.equal((await t.client().req('POST', '/api/telegram/webhook', { json: {}, origin: false })).status, 401);
    assert.equal(tg.sent().length, 0);
    const ok = await hook({ message: { message_id: 1, date: 1, chat: { id: 5, type: 'private' }, from: from(5), text: '/help' } });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body, { ok: true });
    await flush();
    assert.equal(tg.sent(5).length, 1);
    // duplicate delivery of the same update_id is ignored
    const dup = { update_id: upd, message: { message_id: 1, date: 1, chat: { id: 5, type: 'private' }, from: from(5), text: '/help' } };
    await t.client().req('POST', `/api/telegram/webhook/${PATH}`, { json: dup, origin: false, headers: { 'X-Telegram-Bot-Api-Secret-Token': SECRET } });
    await flush();
    assert.equal(tg.sent(5).length, 1);
    assert.equal((await t.client().req('POST', `/api/telegram/webhook/${PATH}`, { body: '{bad', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRET }, origin: false })).status, 400);
  });

  test('/start without a token: welcome with link instructions; data commands politely ask to link first', async () => {
    const w = await say('/start');
    assert.match(w.text, /Chào mừng bạn đến với BackComTrader Bot/);
    assert.equal(w.parse_mode, 'HTML');
    assert.equal(w.reply_markup.inline_keyboard[0][0].url, `${ORIGIN}/vi/app/settings/telegram`);
    for (const c of ['/rebates', '/accounts', '/ref', '/unlink']) {
      const m = await say(c);
      assert.match(m.text, /chưa liên kết tài khoản BackComTrader/, c);
    }
    for (const c of ['/balance', '/withdraw']) assert.match((await say(c)).text, /chưa hiểu lệnh/, c);
    // An English Telegram client still gets Vietnamese (EN only via /lang or an EN site account)
    const en = await say('/start', 888, from(888, { language_code: 'en' }));
    assert.match(en.text, /Chào mừng bạn đến với BackComTrader Bot/);
    assert.equal(en.reply_markup.inline_keyboard[0][0].url, `${ORIGIN}/vi/app/settings/telegram`);
    const sup = await say('/support');
    for (const s of ['0826.016.666', 'backcomtrader.vn@gmail.com', 't.me/SP_BackComTrader']) assert.ok(sup.text.includes(s), s);
    assert.doesNotMatch(JSON.stringify(tg.calls), /backcom\.io|BackcomOfficialBot/i);
  });

  test('link: token (10 min, single use) -> /start <token> links the chat; Settings sees it; bad, used and expired tokens fail', async () => {
    const r = await alice.post('/api/auth/create-telegram-link-token', {});
    assert.equal(r.status, 200);
    const { token, bot_url, expires_in } = r.body.data;
    assert.match(token, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(bot_url, `https://t.me/backcomtrader_bot?start=${token}`);
    assert.equal(expires_in, 600);
    // a newer token replaces the older one
    const r2 = await alice.post('/api/auth/create-telegram-link-token', {});
    assert.match((await say(`/start ${token}`)).text, /không hợp lệ hoặc đã hết hạn/);
    assert.match((await say('/start not-a-real-token-123456')).text, /không hợp lệ/);
    const ok = await say(`/start ${r2.body.data.token}`);
    assert.match(ok.text, /Liên kết thành công/);
    assert.match(ok.text, /al\*\*\*@example\.com/);
    assert.ok(ok.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'm:rebates'));
    assert.match((await say(`/start ${r2.body.data.token}`)).text, /không hợp lệ/); // single use
    const p = (await alice.get('/api/user/profile')).body.data;
    assert.equal(p.telegram_id, String(CHAT));
    assert.equal(p.telegram_username, 'alice_tg');
    const s = (await alice.get('/api/user/telegram')).body.data;
    assert.equal(s.linked, true);
    assert.equal(s.bot_username, 'backcomtrader_bot');
    assert.deepEqual(s.categories.map((c) => c.enabled), CATEGORIES.map((key) => key !== 'signal'));
    // expiry
    const r3 = await alice.post('/api/auth/create-telegram-link-token', {});
    t.advance(10 * 60_000 + 1);
    assert.match((await say(`/start ${r3.body.data.token}`, 999, from(999))).text, /không hợp lệ hoặc đã hết hạn/);
    // linked /start greets by name
    assert.match((await say('/start')).text, /Xin chào/);
    // tokens need a session and are rate limited
    assert.equal((await t.client().post('/api/auth/create-telegram-link-token', {})).status, 401);
    for (let i = 0; i < 10; i++) await alice.post('/api/auth/create-telegram-link-token', {});
    assert.equal((await alice.post('/api/auth/create-telegram-link-token', {})).status, 429);
  });

  test('/rebates (3 brokers, 7/30 days), /accounts, /ref, /help, /lang; /balance and /withdraw are not accepted', async () => {
    const u = t.app.users.byId(aliceId);
    t.app.money.credit(u, { type: 'cashback', amountCents: 1234, idemKey: 'tg-test-1', source: 'file_import', exchangeId: exnessId });
    t.app.money.credit(u, { type: 'cashback', amountCents: 500, idemKey: 'tg-test-2', source: 'file_import', exchangeId: xmId });
    t.advance(10 * 86_400_000);
    t.app.money.credit(u, { type: 'cashback', amountCents: 300, idemKey: 'tg-test-3', source: 'file_import', exchangeId: exnessId });
    // Owner 2026-12-17: /balance and /withdraw are hidden (not listed, not accepted).
    assert.match((await say('/balance')).text, /chưa hiểu lệnh/);
    const reb = await say('/rebates');
    assert.match(reb.text, /<b>Exness<\/b>: 7 ngày 3\.00 · 30 ngày 15\.34/);
    assert.match(reb.text, /<b>XM<\/b>: 7 ngày 0\.00 · 30 ngày 5\.00/);
    assert.match(reb.text, /<b>Vantage<\/b>: 7 ngày 0\.00 · 30 ngày 0\.00/);
    assert.match(reb.text, /Tổng<\/b>: 7 ngày 3\.00 · 30 ngày 20\.34/);
    assert.doesNotMatch(reb.text, /OKX|Bybit|HFM|Binance/);
    assert.match((await say('/accounts')).text, /chưa kết nối tài khoản sàn nào/);
    const fx = await alice.post('/api/user/user-forex-exchanges', { exchange_id: xmId, connection_data: { mt5_account: '880011' } });
    assert.ok([200, 201].includes(fx.status), JSON.stringify(fx.body));
    assert.match((await say('/accounts')).text, /<b>XM<\/b> 880011: Đang chờ duyệt/);
    assert.match((await say('/withdraw')).text, /chưa hiểu lệnh/);
    const ref = await say('/ref');
    const code = (await alice.get('/api/user/profile')).body.data.referral_code;
    assert.ok(ref.text.includes(`${ORIGIN}/app/register?ref=${code}`));
    assert.match(ref.text, /Đã giới thiệu: 0 người/);
    assert.match((await say('/help')).text, /\/rebates/);
    assert.match((await say('/whatever')).text, /chưa hiểu lệnh/);
    assert.match((await say('hello')).text, /chưa hiểu lệnh/);
    // /lang -> English, then commands answer in English
    const pick = await say('/lang');
    assert.deepEqual(pick.reply_markup.inline_keyboard[0].map((b) => b.callback_data), ['lang:vi', 'lang:en']);
    assert.match((await tap('lang:en')).text, /Switched to English/);
    assert.match((await say('/balance')).text, /I did not get that/);
    assert.match((await tap('m:rebates')).text, /<b>Exness<\/b>: 7 days 3\.00/);
    assert.ok(tg.calls.some((c) => c.method === 'answerCallbackQuery'));
    await tap('lang:vi');
  });

  test('rate limit: 20 actions a minute per chat, one polite note, then silence', async () => {
    for (let i = 0; i < 20; i++) await say('/support');
    assert.equal(tg.sent(CHAT).length, 20);
    assert.match((await say('/support')).text, /thao tác hơi nhanh/);
    await say('/support');
    assert.equal(tg.sent(CHAT).length, 21);
    t.advance(61_000);
    assert.match((await say('/support')).text, /Hỗ trợ BackComTrader/);
  });

  test('groups: /id answers with the chat id (admin chat id helper); personal commands are private-only', async () => {
    assert.match((await say('/id', -1003333, from(1), 'supergroup')).text, /Chat ID: <code>-1003333<\/code>/);
    assert.match((await say('/rebates@backcomtrader_bot', -1003333, from(1), 'supergroup')).text, /chỉ dùng trong chat riêng/);
    await say('/rebates@other_bot', -1003333, from(1), 'supergroup');
    assert.equal(tg.sent(-1003333).length, 2);
    await say('just chatting', -1003333, from(1), 'supergroup');
    assert.equal(tg.sent(-1003333).length, 2);
    const st = (await root.get('/api/admin/telegram')).body.data;
    assert.ok(st.recent_chats.some((c) => c.chat_id === '-1003333' && c.type === 'supergroup' && c.title === 'BCT Ops'));
  });

  test('group welcome: /chaomung by a group admin in a topic; joins are greeted there once, batched, and alerted to admins', async () => {
    const G = -1009999;
    const group = { id: G, type: 'supergroup', title: 'BackComTrader VN', is_forum: true };
    const cmd = (text, who) => hook({ message: { message_id: ++upd, date: 1, chat: group, from: who, text, is_topic_message: true, message_thread_id: 77 } });
    const boss = from(9001, { first_name: 'Hà Vi', username: 'havi' });
    // a plain member cannot turn it on
    await cmd('/chaomung', from(9002, { first_name: 'Bob' }));
    await flush();
    assert.match(tg.last(G).text, /Chỉ quản trị viên/);
    // made an admin of the group: the welcome switches itself on (General topic), no command needed
    await hook({ my_chat_member: { chat: group, from: boss, date: 1, old_chat_member: { status: 'member', user: { id: 42, is_bot: true } }, new_chat_member: { status: 'administrator', user: { id: 42, is_bot: true } } } });
    assert.deepEqual([t.app.bot.welcomeConf().enabled, t.app.bot.welcomeConf().thread_id], [true, null]);
    // topic not known yet: a join is not greeted in General (admins are still told)
    const mark = tg.calls.length;
    await hook({ chat_member: { chat: group, from: from(5010), date: 1, old_chat_member: { status: 'left', user: from(5010) }, new_chat_member: { status: 'member', user: from(5010, { first_name: 'Sớm' }) } } });
    await t.app.bot.flushJoins();
    await flush();
    assert.equal(tg.calls.slice(mark).filter((c) => (c.method === 'sendPhoto' || c.method === 'sendMessage') && String(c.params.chat_id) === String(G)).length, 0, 'no greeting outside the topic');
    // any message in "Hỏi Đáp - Buôn Chuyện" teaches the bot its thread id; another topic does not
    const inTopic = (thread, name) => hook({ message: { message_id: ++upd, date: 1, chat: group, from: from(5011), text: 'hello', is_topic_message: true, message_thread_id: thread, reply_to_message: { message_id: thread, date: 1, chat: group, forum_topic_created: { name, icon_color: 1 } } } });
    await inTopic(12, 'Nội Quy & Cảnh Báo');
    assert.equal(t.app.bot.welcomeConf().thread_id, null);
    await inTopic(55, 'Hỏi Đáp - Buôn Chuyện');
    assert.equal(t.app.bot.welcomeConf().thread_id, 55);
    // admin-alert chats never get greetings
    await hook({ chat_member: { chat: { id: -1001111, type: 'supergroup', title: 'Ops' }, from: from(5009), date: 1, old_chat_member: { status: 'left', user: from(5009) }, new_chat_member: { status: 'member', user: from(5009) } } });
    assert.equal(t.app.bot.pendingJoins.length, 0);
    // a group admin moves it to a topic
    await cmd('/chaomung', boss);
    await flush();
    assert.match(tg.last(G).text, /Đã bật/);
    assert.equal(tg.last(G).message_thread_id, 77);
    tg.clear();
    const serviceUser = from(777000, { first_name: 'Telegram', is_bot: false });
    await hook({ message: { message_id: ++upd, date: 1, chat: group, from: boss, new_chat_members: [serviceUser] } });
    await hook({ chat_member: { chat: group, from: boss, date: 1, old_chat_member: { status: 'left', user: serviceUser }, new_chat_member: { status: 'member', user: serviceUser } } });
    assert.equal(t.app.bot.pendingJoins.length, 0);
    await t.app.bot.flushJoins();
    assert.equal(tg.calls.length, 0, 'system accounts trigger neither a greeting nor an admin alert');
    // two joins (one seen twice: service message + chat_member update) and a bot -> one greeting in the topic
    await hook({ message: { message_id: ++upd, date: 1, chat: group, from: from(5002, { first_name: 'Lan' }), new_chat_members: [from(5002, { first_name: 'Lan' }), { id: 6000, is_bot: true, first_name: 'SpamBot' }, serviceUser] } });
    await hook({ chat_member: { chat: group, from: from(5002), date: 1, old_chat_member: { status: 'left', user: from(5002) }, new_chat_member: { status: 'member', user: from(5002, { first_name: 'Lan' }) } } });
    await hook({ chat_member: { chat: group, from: from(5003), date: 1, old_chat_member: { status: 'left', user: from(5003) }, new_chat_member: { status: 'member', user: from(5003, { first_name: 'Minh', username: 'minh_fx' }) } } });
    await hook({ chat_member: { chat: group, from: from(5004), date: 1, old_chat_member: { status: 'member', user: from(5004) }, new_chat_member: { status: 'left', user: from(5004) } } });
    t.app.bot.setMeta('welcome_photo', JSON.stringify({ v: '1', file_id: 'AgACachedBanner' }));
    const photos = () => tg.calls.filter((c) => c.method === 'sendPhoto' && String(c.params.chat_id) === String(G));
    assert.equal(photos().length, 0, 'batched, not yet sent');
    await t.app.bot.flushJoins();
    await flush();
    const greet = photos();
    assert.equal(greet.length, 1);
    const g = greet[0].params;
    assert.equal(g.message_thread_id, 77);
    assert.equal(g.photo, 'AgACachedBanner', 'the uploaded banner is reused by file_id');
    assert.match(g.caption, /Chào mừng .*Lan.*Minh/s);
    assert.doesNotMatch(g.caption, /Telegram/);
    assert.ok(g.caption.length < 250 && !g.caption.includes('\n') && !g.caption.toLowerCase().includes('backcomtrader.vn'), g.caption);
    assert.ok(g.caption.endsWith('đến với cộng đồng <b>BackComTrader</b>') && !g.caption.includes('SpamBot'));
    const buttons = g.reply_markup.inline_keyboard.flat();
    assert.ok(buttons.some((b) => b.url === 'https://one.toexness.com/a/bc1000'), JSON.stringify(buttons));
    assert.deepEqual(buttons.map((b) => b.text), ['📈 Mở Tài Khoản Exness', '📈 Mở Tài Khoản XM', '📈 Mở Tài Khoản Vantage', '👤 Contact Admin', '🖥️ VPS giá rẻ, khoẻ', '💎 Đăng Ký Đối Tác Cao Cấp Exness']);
    assert.ok(g.reply_markup.inline_keyboard.every((row) => row.length === 1), 'one button per row');
    assert.ok(buttons.some((b) => b.url.endsWith('/app/vps')) && buttons.some((b) => b.url === 'https://t.me/SP_BackComTrader'));
    assert.equal(tg.sent(G).length, 0, 'no extra text message');
    for (const admin of ['-1001111', '-1002222']) assert.match(tg.last(admin).text, /Thành viên mới vào nhóm BackComTrader VN \(2\)[\s\S]*@minh_fx/);
    const st = (await root.get('/api/admin/telegram')).body.data.welcome;
    assert.deepEqual([st.enabled, st.topic, st.count], [true, true, 2]);
    await cmd('/tatchaomung', boss);
    await flush();
    await hook({ chat_member: { chat: group, from: from(5005), date: 1, old_chat_member: { status: 'left', user: from(5005) }, new_chat_member: { status: 'member', user: from(5005) } } });
    assert.equal(t.app.bot.pendingJoins.length, 0, 'off');
  });

  test('notifications: rebate, withdrawal, account link approved/rejected, ticket reply, reward; category opt-out; broadcast opt-out', async () => {
    const u = () => t.app.users.byId(aliceId);
    // rebate credited (the affiliate service's notifier call)
    t.app.affiliate.notifyCredit(aliceId, 2500, { id: exnessId, name: 'Exness' }, '2026-11');
    await flush();
    let m = tg.last(CHAT);
    assert.match(m.text, /Đã cộng hoàn phí/);
    assert.match(m.text, /25\.00 USDT hoàn phí Exness/);
    assert.equal(m.reply_markup.inline_keyboard[0][0].url, `${ORIGIN}/vi/app/rebates/transactions`);
    // UID / account link decided by an admin (HTTP)
    const fxId = (await alice.get('/api/user/user-forex-exchanges')).body.data.find?.((x) => x.uid === '880011' || x.account_number === '880011')?.id
      ?? t.app.db.prepare(`SELECT id FROM user_forex_exchanges WHERE user_id = ? ORDER BY id DESC`).get(aliceId).id;
    const ap = await root.req('PATCH', `/api/admin/user-forex-exchanges/${fxId}/status`, { json: { status: 'approved' } });
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    await flush();
    assert.match(tg.last(CHAT).text, /Tài khoản CFD đã được duyệt/);
    const fx2 = await alice.post('/api/user/user-forex-exchanges', { exchange_id: exnessId, connection_data: { mt5_account: '990022' } });
    const fx2Id = fx2.body.data?.id ?? t.app.db.prepare(`SELECT id FROM user_forex_exchanges WHERE user_id = ? ORDER BY id DESC`).get(aliceId).id;
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${fx2Id}/status`, { json: { status: 'rejected', reject_reason: 'Sai mã đối tác' } });
    await flush();
    assert.match(tg.last(CHAT).text, /bị từ chối[\s\S]*Sai mã đối tác/);
    // ticket reply (HTTP)
    const tk = await alice.post('/api/user/tickets', { subject: 'Hoàn phí tháng 11', category: 'rebate', content: 'Xin chào' });
    const tkId = tk.body.data.id;
    await root.post(`/api/admin/tickets/${tkId}/contents`, { content: 'Đã kiểm tra' });
    await flush();
    m = tg.last(CHAT);
    assert.match(m.text, /Hỗ trợ đã trả lời/);
    assert.equal(m.reply_markup.inline_keyboard[0][0].url, `${ORIGIN}/vi/app/support/ticket?id=${tkId}`);
    // withdrawal status + reward update (the notifier types the admin routes send)
    t.app.notifier.user(u(), 'transaction_rejected', 'Yêu cầu rút bị từ chối, tiền đã hoàn về ví: 10.00 USDT', { link: '/app/wallet' });
    await flush();
    assert.match(tg.last(CHAT).text, /Giao dịch bị từ chối/);
    t.app.notifier.user(u(), 'reward', 'Áo BackComTrader: Delivery', { link: '/app/rewards' });
    await flush();
    assert.match(tg.last(CHAT).text, /Cập nhật đổi thưởng/);
    // opt out of withdrawals: no Telegram message, the in-app row is still written
    const put = await alice.req('PUT', '/api/user/telegram', { json: { categories: [{ key: 'withdraw', enabled: false }] } });
    assert.equal(put.body.data.categories.find((c) => c.key === 'withdraw').enabled, false);
    const before = tg.sent(CHAT).length;
    t.app.notifier.user(u(), 'transaction_completed', 'Rút tiền hoàn tất: 10.00 USDT', { link: '/app/wallet' });
    await flush();
    assert.equal(tg.sent(CHAT).length, before);
    assert.equal(t.app.db.prepare(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND type = 'transaction_completed'`).get(aliceId).n, 1);
    // admin broadcast to linked users; opting out of announcements removes the user
    let dry = await root.post('/api/admin/telegram/broadcast', { text: 'Khuyến mãi tháng 12', dry_run: true });
    assert.equal(dry.body.data.recipients, 1);
    const bc = await root.post('/api/admin/telegram/broadcast', { text: 'Khuyến mãi tháng 12' });
    assert.equal(bc.status, 202);
    await flush();
    assert.match(tg.last(CHAT).text, /Thông báo[\s\S]*Khuyến mãi tháng 12/);
    await alice.req('PUT', '/api/user/telegram', { json: { categories: [{ key: 'announcement', enabled: false }] } });
    dry = await root.post('/api/admin/telegram/broadcast', { text: 'x', dry_run: true });
    assert.equal(dry.body.data.recipients, 0);
    assert.equal((await alice.post('/api/admin/telegram/broadcast', { text: 'x' })).status, 403);
    await alice.req('PUT', '/api/user/telegram', { json: { categories: CATEGORIES.map((key) => ({ key, enabled: true })) } });
    // a user who blocked the bot: 403 marks the chat, later notifications are skipped
    tg.blocked.add(String(CHAT));
    t.app.notifier.user(u(), 'cashback', 'x', {});
    await flush();
    assert.ok(t.app.db.prepare('SELECT blocked_at FROM telegram_chats WHERE chat_id = ?').get(String(CHAT)).blocked_at);
    tg.clear();
    t.app.notifier.user(u(), 'cashback', 'y', {});
    await flush();
    assert.equal(tg.sent(CHAT).length, 0);
    tg.blocked.delete(String(CHAT));
    await say('/help'); // talking to the bot again clears the block
    assert.equal(t.app.db.prepare('SELECT blocked_at FROM telegram_chats WHERE chat_id = ?').get(String(CHAT)).blocked_at, null);
  });

  test('new registration alerts go to the configured admin chats only', async () => {
    const r = await t.client().post('/api/auth/register', { name: 'Telegram Signup', email: 'telegram-signup@example.com', password: PW });
    assert.equal(r.status, 201);
    await flush();
    for (const id of ['-1001111', '-1002222']) assert.match(tg.last(id).text, /Khách đăng ký mới #\d+: Telegram Signup · telegram-signup@example\.com/);
    assert.equal(tg.sent(CHAT).length, 0);
    tg.clear();
    await t.client().post('/api/auth/register', { name: 'Telegram Signup', email: 'telegram-signup@example.com', password: PW });
    await flush();
    assert.equal(tg.sent().length, 0);
  });

  test('only opted-in linked customers receive fresh Chart signals once', async () => {
    const prefs = (enabled) => alice.req('PUT', '/api/user/telegram', { json: { categories: [{ key: 'signal', enabled }] } });
    await linkAlice();
    const push = t.app.pwaPush;
    const bundle = (side, lifetime = 6) => {
      const now = t.app.now();
      return { u: now, engine: 'bct-pivot-v2', coins: { btc: { g: [{ s: side, p: 91230, t: now - lifetime * 60_000 }] } } };
    };
    t.advance(10 * 60_000);
    await prefs(false);
    tg.clear();
    push.importSignal(bundle(1), t.app.now());
    assert.equal(await push.flushTelegramSignals(), 0);
    await prefs(true);
    assert.equal(await push.flushTelegramSignals(), 0);
    t.advance(6 * 60_000);
    const alerts = bundle(1);
    push.importSignal(alerts, t.app.now());
    push.importSignal(alerts, t.app.now());
    assert.equal(await push.flushTelegramSignals(), 1);
    assert.equal(await push.flushTelegramSignals(), 0);
    assert.equal(tg.sent(CHAT).length, 1);
    assert.match(tg.last(CHAT).text, /BTC LONG/);
    assert.match(tg.last(CHAT).reply_markup.inline_keyboard[0][0].url, /\/tools\/chart\?tab=signal&sig=btc$/);
    assert.equal(tg.sent('-1001111').length, 0);
    t.advance(6 * 60_000);
    push.importSignal(bundle(0), t.app.now());
    assert.equal(await push.flushTelegramSignals(), 1);
    assert.match(tg.last(CHAT).text, /BTC SHORT/);
    t.advance(6 * 60_000);
    push.importSignal(bundle(1), t.app.now());
    await prefs(false);
    assert.equal(await push.flushTelegramSignals(), 0);
    push.importSignal(bundle(0, 60), t.app.now());
    assert.equal(await push.flushTelegramSignals(), 0);
  });

  test('confirmed S/R alerts show the matching entry and reach each Telegram chat only once', async () => {
    const prefs = enabled => alice.req('PUT', '/api/user/telegram', { json: { categories: [{ key: 'signal', enabled }] } });
    const { pwaPush: push, telegram } = t.app;
    const adminIds = telegram.adminChatIds;
    const min = 60_000;
    const signal = { s: 1, p: 91230, t: t.app.now() - 4 * min, x: 90700, entry: 91100 };
    const btc = { g: [signal], triggerReadAt: t.app.now() };
    const importBundle = coins => push.importSignal({ u: t.app.now(), engine: 'bct-pivot-v2', coins }, t.app.now());

    await prefs(false);
    importBundle({ btc });
    assert.equal(await push.flushTelegramSignals(), 0);
    t.advance(min);
    importBundle({ btc });
    assert.equal(await push.flushTelegramSignals(), 0);
    btc.triggerReadAt = t.app.now();
    btc.g.push({ s: 0, p: 90000, t: t.app.now(), entry: 90500 });
    importBundle({ btc });
    importBundle({ btc });
    assert.equal(await push.flushTelegramSignals(), 2);
    assert.equal(await push.flushTelegramSignals(), 0);
    assert.equal(tg.sent(CHAT).length, 0);
    for (const id of adminIds) {
      const message = tg.last(id);
      assert.match(message.text, /Tín hiệu S\/R · BTC LONG/);
      assert.match(message.text, /Điểm vào S\/R: 91\.100\nGiá tín hiệu: 91\.230\nDừng lỗ ban đầu: 90\.700\nNến xác nhận: M5/);
      assert.match(message.reply_markup.inline_keyboard[0][0].url, /\/vi\/tools\/chart\?tab=signal&sig=btc$/);
    }

    await prefs(true);
    t.advance(15 * min);
    const vnSignal = { s: 0, p: 1250, t: t.app.now() - 14 * min, x: 1260, entry: 1255 };
    const vn30f1m = { g: [vnSignal], triggerMin: 15, triggerReadAt: t.app.now() };
    telegram.adminChatIds = [...adminIds, String(CHAT)];
    try {
      importBundle({ vn30f1m });
      assert.equal(await push.flushTelegramSignals(), 0);
      t.advance(min);
      vn30f1m.triggerReadAt = t.app.now();
      importBundle({ vn30f1m });
      assert.equal(await push.flushTelegramSignals(), 3);
      assert.equal(await push.flushTelegramSignals(), 0);
      assert.equal(tg.sent(CHAT).length, 1);
      assert.match(tg.last(CHAT).text, /VN30F1M SHORT[\s\S]*Nến xác nhận: M15/);
    } finally {
      telegram.adminChatIds = adminIds;
      await prefs(false);
    }
  });

  test('PTKT copies new confirmed Chart signals to the configured topic only', async () => {
    const groupId = -1003456789;
    const thread = 23;
    const { pwaPush: push, config, bot } = t.app;
    const post = (text, user = 9001, topic = thread, id = groupId, extra = {}) => hook({ message: {
      chat: { id, type: 'supergroup' }, from: from(user),
      is_topic_message: true, message_thread_id: topic, text, ...extra,
    } });
    const bundle = (side, age, symbol = 'gold') => {
      const now = t.app.now();
      return { u: now, engine: 'bct-pivot-v2', coins: { [symbol]: { g: [{ s: side, p: 2500, t: now - age * 60_000 }] } } };
    };
    config.telegram.ptktChatId = String(groupId);
    try {
      await post('/batptkt', 9002);
      await post('/batptkt', 9001, 1);
      await post('/batptkt', 9001, thread, groupId - 1);
      assert.equal(bot.ptktDestination(), null);
      assert.equal(tg.sent().length, 0);

      await post('/batptkt@backcomtrader_bot');
      assert.equal(tg.last(groupId).message_thread_id, thread);
      tg.clear();
      push.importSignal(bundle(1, 6), t.app.now()); // already closed when the topic was enabled
      assert.equal(await push.flushTelegramSignals(), 0);
      t.advance(7 * 60_000);
      push.importSignal(bundle(1, 4), t.app.now()); // candle forming
      assert.equal(await push.flushTelegramSignals(), 0);
      for (const side of [1, 0]) {
        const signal = bundle(side, 6);
        push.importSignal(signal, t.app.now());
        push.importSignal(signal, t.app.now());
        assert.equal(await push.flushTelegramSignals(), 1);
      }
      const messages = tg.sent(groupId).map(call => call.params);
      assert.equal(messages.length, 2);
      assert.deepEqual(messages.map(msg => msg.message_thread_id), [thread, thread]);
      assert.match(messages[0].text, /XAUUSD LONG/);
      assert.match(messages[1].text, /XAUUSD SHORT/);
      assert.equal(tg.sent('-1001111').length, 0);

      t.advance(7 * 60_000);
      const tickers = { silver: 'XAGUSD', btc: 'BTCUSD', wti: 'WTI (OIL)' };
      for (const symbol of [...Object.keys(tickers), 'eth', 'us100']) push.importSignal(bundle(1, 6, symbol), t.app.now());
      const excluded = t.app.db.prepare("SELECT id FROM pwa_events WHERE topic='signal' AND symbol='eth' ORDER BY source_at DESC LIMIT 1").get().id;
      const queue = t.app.db.prepare('SELECT status FROM telegram_ptkt_delivery WHERE event_id=? AND chat_id=?');
      assert.equal(queue.get(excluded, String(groupId)), undefined);
      // A delivery queued before this filter was installed must also be blocked.
      t.app.db.prepare('INSERT INTO telegram_ptkt_delivery (event_id, chat_id, thread_id, next_at) VALUES (?,?,?,?)')
        .run(excluded, String(groupId), thread, t.app.now());
      assert.equal(await push.flushTelegramSignals(), 3);
      assert.equal(queue.get(excluded, String(groupId)).status, 'failed');
      const added = tg.sent(groupId).slice(2).map(call => call.params);
      assert.equal(added.length, 3);
      assert(added.every(msg => msg.message_thread_id === thread));
      for (const label of Object.values(tickers)) assert(added.some(msg => msg.text.includes(`${label} LONG`)));

      t.advance(7 * 60_000);
      push.importSignal(bundle(0, 6), t.app.now());
      await post('/tatptkt');
      assert.equal(bot.ptktDestination(), null);
      await post('', 9001, thread, groupId, { forum_topic_edited: { name: '🔥 PTKT Gold' } });
      assert.equal(await push.flushTelegramSignals(), 0);
      assert.equal(bot.ptktDestination(), null);
    } finally {
      config.telegram.ptktChatId = '';
      t.app.db.prepare("DELETE FROM telegram_meta WHERE key='ptkt_signals'").run();
    }
  });

  test('admin alerts go to every TELEGRAM_ADMIN_CHAT_ID: new consult lead, withdrawal, UID link, failed job, failed mail', async () => {
    const r = await t.client().req('POST', '/api/consult', { json: { name: 'Lead A', email: 'lead@x.co', phone: '0912345678', telegram: '@lead', exchange: 'Exness', website: '', locale: 'vi', source: 'page', page: '/vi/dang-ky-hoan-phi', fillMs: 6700 } });
    assert.equal(r.status, 201);
    await flush();
    for (const id of ['-1001111', '-1002222']) assert.match(tg.last(id).text, /Lead tư vấn mới #\d+: Lead A · 0912345678 · Exness/);
    assert.equal(tg.sent(CHAT).length, 0);
    await alice.post('/api/user/user-forex-exchanges', { exchange_id: xmId, connection_data: { mt5_account: '770033' } });
    await flush();
    assert.match(tg.last('-1001111').text, /Yêu cầu liên kết tài khoản XM mới: .*alice@example\.com/);
    t.app.notifier.admin(`Yêu cầu rút tiền mới #9: 10.00 USDT · alice@example.com · TRC20`);
    await flush();
    assert.match(tg.last('-1002222').text, /Yêu cầu rút tiền mới/);
    t.app.jobs.defs.__boom = { due: () => false, run: async () => { throw new Error('boom'); } };
    await t.app.jobs.run('__boom');
    delete t.app.jobs.defs.__boom;
    await flush();
    assert.match(tg.last('-1001111').text, /Tác vụ nền __boom lỗi: boom/);
    t.app.mailer.onFailed({ id: 5, template: 'generic', to_addr: 'someone@example.com' }, '550 mailbox unavailable');
    await flush();
    assert.match(tg.last('-1001111').text, /Mail #5 gửi thất bại .*so\*\*\*@example\.com.*550/);
    // admin alert text is HTML-escaped
    t.app.notifier.admin('<b>x</b> & y');
    await flush();
    assert.match(tg.last('-1001111').text, /&lt;b&gt;x&lt;\/b&gt; &amp; y/);
  });

  test('admin Integrations: status, set webhook (+ commands VI/EN), test alert; permissions', async () => {
    assert.equal((await alice.get('/api/admin/telegram')).status, 403);
    const st = (await root.get('/api/admin/telegram')).body.data;
    assert.equal(st.token_set, true);
    assert.equal(st.bot_username, 'backcomtrader_bot');
    assert.equal(st.webhook_secret_set, true);
    assert.equal(st.admin_chats, 2);
    assert.equal(st.webhook.matches, true);
    assert.ok(st.last_update_at);
    assert.ok(st.linked_users >= 1);
    assert.ok(!JSON.stringify(st).includes(TOKEN) && !JSON.stringify(st).includes(SECRET) && !JSON.stringify(st).includes(PATH));
    const wh = await root.post('/api/admin/telegram/webhook', {});
    assert.equal(wh.status, 200, JSON.stringify(wh.body));
    const set = tg.calls.find((c) => c.method === 'setWebhook').params;
    assert.equal(set.url, `${ORIGIN}/api/telegram/webhook/${PATH}`);
    assert.ok(set.allowed_updates.includes('chat_member'), 'joins need chat_member updates');
    assert.equal(set.secret_token, SECRET);
    const cmds = tg.calls.filter((c) => c.method === 'setMyCommands');
    assert.equal(cmds.length, 3);
    assert.equal(cmds.find((c) => c.params.language_code === 'vi').params.commands[1].description, 'Hoàn phí 7 và 30 ngày');
    assert.ok(wh.body.data.webhook_set_at);
    tg.clear();
    const tst = await root.post('/api/admin/telegram/test', {});
    assert.equal(tst.status, 200);
    assert.equal(tst.body.data.results.length, 2);
    await flush();
    assert.match(tg.last('-1001111').text, /Tin thử từ BackComTrader/);
    const logs = (await root.get('/api/admin/audit-log?target_type=telegram')).body.data.items.map((x) => x.action);
    assert.ok(logs.includes('telegram.webhook') && logs.includes('telegram.test'));
    const integ = (await root.get('/api/admin/integrations')).body.data.core.find((x) => x.id === 'telegram');
    assert.equal(integ.configured, true);
    assert.deepEqual(integ.keys.map((k) => k.key), ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME', 'TELEGRAM_WEBHOOK_SECRET', 'TELEGRAM_ADMIN_CHAT_ID']);
  });

  test('telegram-setup.mjs: token format, webhook URL, registerBot (setWebhook + commands + descriptions), no token in errors', async () => {
    const { TOKEN_RE, webhookUrl, registerBot } = await import('../telegram-setup.mjs');
    assert.ok(TOKEN_RE.test('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw'));
    assert.ok(!TOKEN_RE.test('not-a-token') && !TOKEN_RE.test('123:short'));
    assert.equal(webhookUrl('https://backcomtrader.vn/', PATH), `https://backcomtrader.vn/api/telegram/webhook/${PATH}`);
    const { Telegram } = await import('../lib/telegram.mjs');
    const client = new Telegram({ token: TOKEN, webhookSecret: SECRET, apiBase: tg.base });
    tg.clear();
    const info = await registerBot(client, ORIGIN);
    assert.equal(info.url, `${ORIGIN}/api/telegram/webhook/${PATH}`);
    const m = tg.calls.map((c) => c.method);
    assert.deepEqual(m.filter((x) => x === 'setMyCommands').length, 3);
    assert.ok(m.includes('setWebhook') && m.includes('setMyDescription') && m.includes('setMyShortDescription'));
    assert.match(tg.calls.find((c) => c.method === 'setMyDescription' && c.params.language_code === 'vi').params.description, /Zalo 0826\.016\.666/);
    const bad = new Telegram({ token: '999:bad', apiBase: tg.base });
    await assert.rejects(bad.call('getMe'), (e) => e.code === 401 && !String(e.message).includes('999:bad'));
    const down = new Telegram({ token: TOKEN, apiBase: 'http://127.0.0.1:9' });
    await assert.rejects(down.call('getMe'), (e) => !String(e.message).includes(TOKEN));
  });

  test('unlink: from the bot (/unlink + confirm) and from Settings (password required, chat informed)', async () => {
    const ask = await say('/unlink');
    assert.deepEqual(ask.reply_markup.inline_keyboard[0].map((b) => b.callback_data), ['unlink:yes', 'unlink:no']);
    assert.match((await tap('unlink:no')).text, /Đã giữ liên kết/);
    assert.match((await tap('unlink:yes')).text, /Đã hủy liên kết/);
    assert.equal((await alice.get('/api/user/profile')).body.data.telegram_id, null);
    assert.match((await say('/rebates')).text, /chưa liên kết/);
    // link again, then unlink from the web
    await linkAlice();
    assert.equal((await alice.post('/api/auth/unlink-telegram', {})).status, 422);
    const bad = await alice.post('/api/auth/unlink-telegram', { password: 'Wrong123' });
    assert.equal(bad.status, 422);
    assert.deepEqual(bad.body.errors, { password: ['invalid'] });
    tg.clear();
    const okr = await alice.post('/api/auth/unlink-telegram', { password: PW });
    assert.equal(okr.status, 200);
    assert.equal(okr.body.message, 'Telegram disconnected');
    await flush();
    assert.match(tg.last(CHAT).text, /đã hủy liên kết với Telegram này/);
    const s = (await alice.get('/api/user/telegram')).body.data;
    assert.equal(s.linked, false);
    tg.clear();
    t.app.notifier.user(t.app.users.byId(aliceId), 'cashback', 'z', {});
    await flush();
    assert.equal(tg.sent(CHAT).length, 0);
    // one Telegram account belongs to one BackComTrader user: linking it to another user moves it
    await linkAlice();
    await verified(t, 'bob@example.com');
    const bob = await login(t, 'bob@example.com');
    const bt = await bob.post('/api/auth/create-telegram-link-token', {});
    await say(`/start ${bt.body.data.token}`);
    assert.equal((await alice.get('/api/user/profile')).body.data.telegram_id, null);
    assert.equal((await bob.get('/api/user/profile')).body.data.telegram_id, String(CHAT));
  });
});
