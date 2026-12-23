// AI assistant Lisa (server/routes/ai.mjs, server/lib/ai/*; docs/ai-assistant.md): scopes, retrieval, answer trailer,
// spend × multiplier and the budget stop, conversations, feedback, section suggestions (cached), admin settings,
// knowledge CRUD and "dạy lại", and the key never reaching a response.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { scopeOf } from '../lib/ai/scopes.mjs';
import { costUsd } from '../lib/ai/provider.mjs';
import { parseAnswer, parseQuestions } from '../lib/ai/prompt.mjs';
import { ftsQuery, parseSiteMd, chunkSections, normPath } from '../lib/ai/kb.mjs';

const PW = 'Secret123';
const KEY = 'TESTKEY-' + 'z'.repeat(16) + '==';

test('scopes: path (+ hub tab) -> page role', () => {
  const cases = [
    ['/vi', 'site'], ['/vi/', 'site'], ['/en/about-us', 'site'], ['/admin', 'admin'], ['/en/admin/users', 'admin'],
    ['/vi/tools/chart', 'chart'], ['/vi/tools/chart?tab=signal', 'chart'], ['/vi/app/bot-ea', 'bot_ea'], ['/vi/chi-bao', 'bot_ea'],
    ['/vi/app/dashboard', 'app'], ['/app/rebates/forex', 'app'], ['/vi/broker/exness', 'broker'], ['/en/hfm-review', 'broker'],
    ['/vi/blog', 'blog'], ['/vi/backcom-la-gi-hoan-phi-giao-dich', 'blog'], ['/vi/library/x', 'blog'],
  ];
  for (const [p, s] of cases) assert.equal(scopeOf(p), s, p);
  assert.equal(scopeOf('/vi/tools/chart', 'signal'), 'signal');
});

test('cost: input, cached and output tokens at the Deploy price', () => {
  const c = costUsd('deepseek-ai/deepseek-v4.1-flash-1214', { prompt_tokens: 1_000_000, completion_tokens: 1_000_000, prompt_tokens_details: { cached_tokens: 500_000 } });
  assert.equal(Math.round(c * 1e6) / 1e6, 0.4015);
});

test('answer trailer: sources, follow-ups, summary, hand-over stripped from the text', () => {
  const a = parseAnswer('Bạn mở **Exness** qua link [Exness](/vi/broker/exness) [1].\n\n---\nNGUON: 1, 3\nGOIY: Mã đối tác là gì? | Bao lâu được duyệt?\nYCHINH: Khách hỏi mở Exness.\nGAPNV: khong');
  assert.equal(a.content, 'Bạn mở **Exness** qua link [Exness](/vi/broker/exness) .');
  assert.deepEqual(a.used, [1, 3]);
  assert.deepEqual(a.followups, ['Mã đối tác là gì?', 'Bao lâu được duyệt?']);
  assert.equal(a.summary, 'Khách hỏi mở Exness.');
  assert.equal(a.handoff, false);
  assert.equal(parseAnswer('Không rõ.\nGAPNV: co').handoff, true);
  assert.match(parseAnswer('Giao dịch forex có rủi ro').content, /CFD/, 'no "forex" wording');
  assert.deepEqual(parseQuestions('1. Câu một là gì?\n- Câu hai ra sao?\nCâu ba thế nào?\n'), ['Câu một là gì?', 'Câu hai ra sao?', 'Câu ba thế nào?']);
});

test('knowledge: markdown twin parsing, chunks, query words', () => {
  const doc = parseSiteMd('---\ntitle: "T | BackComTrader"\nurl: https://backcomtrader.vn/vi/x\nlang: vi\ntype: article\n---\n\n[Trang chủ](https://backcomtrader.vn/vi) › [Blog](https://x)\n\n# Tiêu đề\n\nMở đầu ![ảnh](https://a/b.webp) có [link](https://y).\n\n## Phần A\n\nNội dung A.\n');
  assert.equal(doc.h1, 'Tiêu đề');
  assert.deepEqual(doc.sections, [{ heading: '', text: 'Mở đầu có link.' }, { heading: 'Phần A', text: 'Nội dung A.' }]);
  assert.equal(chunkSections([{ heading: 'h', text: 'a'.repeat(3000) }]).length, 3);
  const q = ftsQuery('Làm sao để nhận hoàn phí Exness?');
  assert.match(q, /"hoàn phí"/);
  assert.match(q, /"exness"/);
  assert.doesNotMatch(q, /"làm"|"sao"|"để"/, 'stop words dropped');
  assert.match(ftsQuery('backcom là gì'), /"hoàn phí"/, 'synonyms');
  assert.equal(normPath('https://backcomtrader.vn/vi/X/?a=1'), '/vi/x');
});

describe('AI routes', () => {
  let t, admin, alice, site, calls;
  let reply = () => 'Bạn mở tài khoản qua [trang Exness](/vi/broker/exness).\n---\nNGUON: 1\nGOIY: Mã đối tác Exness? | Khi nào được duyệt?\nYCHINH: Khách hỏi cách nhận hoàn phí Exness.\nGAPNV: khong';
  const usage = { prompt_tokens: 10_000, completion_tokens: 2_000, prompt_tokens_details: { cached_tokens: 0 } }; // 0.001 + 0.0007 = 0.0017 USD
  const rewrites = [];
  const translations = [];
  const rwUsage = { prompt_tokens: 1_000, completion_tokens: 100 }; // 0.0001 + 0.000035 USD
  const fakeFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.messages[0].content.startsWith('Bạn chuẩn bị truy vấn')) { // the query-rewrite step
      rewrites.push(body);
      const q = body.messages[1].content.split('Câu hỏi cuối: ').pop();
      const content = /[가-힣]/.test(q) ? 'NN: ko\nCAU: Làm sao nhận hoàn phí Exness?\nTIM: hoàn phí Exness\nTIM: rebate Exness\nSAU: khong' : q === 'còn XM?' ? 'CAU: Làm sao nhận hoàn phí XM?\nTIM: hoàn phí XM\nTIM: mã đối tác XM\nSAU: khong' : `CAU: ${q}\nTIM: ${q}\nSAU: khong`;
      return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: rwUsage }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (body.messages[0].content.startsWith('Translate each line')) { // fixed widget texts into another language, once
      translations.push(body);
      const src = JSON.parse(body.messages[1].content);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(src.map((x) => `KO ${x}`)) }, finish_reason: 'stop' }], usage: rwUsage }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    calls.push({ url, init, body });
    return new Response(JSON.stringify({ choices: [{ message: { content: reply(body) }, finish_reason: 'stop' }], usage }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  async function verified(email) {
    await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
    const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
    await t.client().get(link.replace(ORIGIN, ''));
    const c = t.client();
    assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
    return c;
  }

  before(async () => {
    site = mkdtempSync(join(tmpdir(), 'bct-ai-'));
    mkdirSync(join(site, 'vi', 'broker'), { recursive: true });
    writeFileSync(join(site, 'vi', 'broker', 'exness.md'), '---\ntitle: "Exness"\nurl: https://backcomtrader.vn/vi/broker/exness\nlang: vi\ntype: website\n---\n\n# Hoàn phí Exness\n\nMở tài khoản Exness qua link BackComTrader để nhận hoàn phí hằng ngày. Mã đối tác bc1000.\n\n## Cách đổi đối tác\n\nVào Personal Area, chọn đổi đối tác và nhập mã bc1000.\n');
    writeFileSync(join(site, 'vi', 'bai-viet-rsi-la-gi.md'), '---\ntitle: "RSI"\nurl: https://backcomtrader.vn/vi/bai-viet-rsi-la-gi\nlang: vi\ntype: article\n---\n\n# RSI là gì\n\nRSI đo động lượng giá.\n\n## Vùng quá mua quá bán\n\nRSI trên 70 là quá mua, dưới 30 là quá bán.\n');
    // a page in another language: only its built HTML exists (no .md twin in the index)
    mkdirSync(join(site, 'ko', 'broker', 'exness'), { recursive: true });
    writeFileSync(join(site, 'ko', 'broker', 'exness', 'index.html'), '<!doctype html><html lang="ko"><head><title>Exness 리베이트 | BackComTrader</title></head><body><header><h2>메뉴</h2></header><main><h1>Exness 리베이트</h1><p>BackComTrader 링크로 Exness 계정을 열고 매일 리베이트를 받으세요. 파트너 코드 bc1000.</p><h2>이미 Exness로 거래 중이신가요?</h2><p>Exness 개인 공간에서 파트너 변경을 요청하고 파트너 코드 bc1000을 입력하세요. 승인 후 새 거래 계좌를 여세요.</p></main></body></html>');
    t = await startApp({ google: false, env: { DEPLOY_API_KEY: KEY } });
    t.app.ai.provider.fetch = fakeFetch;
    t.app.ai.kb.siteDir = site;
    await t.app.ai.kb.syncSite({ force: true });
    admin = await verified('admin@example.com');
    alice = await verified('alice@example.com');
    calls = [];
  });
  after(async () => { await t?.close(); rmSync(site, { recursive: true, force: true }); });

  test('config per page; the admin role only for admins; no key -> disabled', async () => {
    const c = (await t.client().get('/api/ai/config?path=/vi/broker/exness')).body.data;
    assert.equal(c.enabled, true);
    assert.equal(c.scope, 'broker');
    assert.equal(c.name, 'Lisa');
    assert.equal(c.suggestions.length, 4);
    assert.equal((await t.client().get('/api/ai/config?path=/admin')).body.data.enabled, false);
    assert.equal((await alice.get('/api/ai/config?path=/admin')).body.data.enabled, false);
    assert.equal((await admin.get('/api/ai/config?path=/admin')).body.data.enabled, true);
    assert.equal((await t.client().get('/api/ai/config?path=/vi/tools/chart&tab=signal')).body.data.scope, 'signal');
    assert.equal((await t.client().get('/api/ai/config?path=/en/about-us')).body.data.lang, 'en');
  });

  test('chat: knowledge in the prompt, sources, follow-ups, conversation kept, spend × 2', async () => {
    const r = await t.client().post('/api/ai/chat', { path: '/vi/broker/exness', title: 'Exness', lang: 'vi', message: 'Làm sao nhận hoàn phí Exness?', context: { section: 'Cách đổi đối tác' } });
    assert.equal(r.status, 200, r.text);
    const d = r.body.data;
    assert.match(d.conversation_id, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(d.message.content, 'Bạn mở tài khoản qua [trang Exness](/vi/broker/exness).');
    // [1] is the team's verified knowledge (it always comes first), here the built-in "existing Exness account" steps
    assert.deepEqual(d.message.sources, [{ title: 'Đã có tài khoản Exness thì nhận hoàn phí thế nào (đổi đối tác sang bc1000)', url: '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi' }]);
    assert.deepEqual(d.message.followups, ['Mã đối tác Exness?', 'Khi nào được duyệt?']);
    assert.equal(d.handoff_suggested, false);
    const sent = calls.at(-1);
    assert.equal(sent.url, 'https://api-cdn.deploy.com/api/v1/chat/completions');
    assert.equal(sent.init.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(sent.body.model, 'deepseek-ai/deepseek-v4.1-flash-1214');
    const sys = sent.body.messages[0].content;
    assert.match(sys, /Cách đổi đối tác/);
    assert.match(sys, /bc1000/);
    assert.match(sys, /PHẦN ĐANG XEM/);
    assert.ok(sys.indexOf('[ĐÃ KIỂM DUYỆT]') < sys.indexOf('[PHẦN ĐANG XEM]'), 'verified knowledge before the page section');
    assert.ok(!JSON.stringify(r.body).includes(KEY), 'the key is never returned');

    // second turn: same conversation, history sent, summary carried
    const r2 = await t.client().post('/api/ai/chat', { path: '/vi/broker/exness', lang: 'vi', message: 'còn XM?', conversation_id: d.conversation_id });
    assert.equal(r2.body.data.conversation_id, d.conversation_id);
    const msgs = calls.at(-1).body.messages;
    assert.equal(msgs.length, 4); // system + previous user + previous answer + new question
    assert.match(msgs[0].content, /Khách hỏi cách nhận hoàn phí Exness/);
    const restored = (await t.client().get(`/api/ai/conversations/${d.conversation_id}`)).body.data;
    assert.equal(restored.messages.length, 4);

    const ov = (await admin.get('/api/admin/ai/overview')).body.data;
    assert.equal(ov.real_usd, 0.00367, 'two answers + two rewrites');
    assert.equal(ov.spent_usd, 0.00734, 'shown spend = real × 2');
    // the follow-up "còn XM?" was rewritten into a standalone question and that is what the main model sees
    assert.match(rewrites.at(-1).messages[1].content, /Lịch sử gần đây:[\s\S]*hoàn phí Exness/);
    assert.ok(msgs[0].content.includes('CÂU HỎI ĐẦY ĐỦ (đã hiểu từ ngữ cảnh): Làm sao nhận hoàn phí XM?'));
    assert.equal(ov.multiplier, 2);
    assert.equal(ov.budget_usd, 20);
    assert.equal(ov.questions_total, 2);
    assert.equal(ov.days.length, 30);
    assert.equal(ov.days.at(-1).questions, 2);
  });

  test('answer links: only pages that exist, app routes and the support channels', async () => {
    const keep = reply;
    reply = () => 'Xem [Exness](/vi/broker/exness), [bài cũ](/vi/khong-ton-tai), [lạ](https://evil.example/x), [Zalo](https://zalo.me/0826016666), [app](/vi/app/support), [đủ](https://backcomtrader.vn/vi/broker/exness).\n---\nNGUON: 0\nGOIY: a? | b?\nYCHINH: x\nGAPNV: khong';
    const r = (await t.client().post('/api/ai/chat', { path: '/vi', message: 'link?' })).body.data;
    assert.equal(r.message.content, 'Xem [Exness](/vi/broker/exness), bài cũ, lạ, [Zalo](https://zalo.me/0826016666), [app](/vi/app/support), [đủ](/vi/broker/exness).');
    assert.deepEqual(r.message.sources, []);
    reply = keep;
  });


  test('every site language: widget texts translated once and cached, answers in the language the person writes', async () => {
    const c = (await t.client().get('/api/ai/config?path=/ko/broker/exness&lang=ko')).body.data;
    assert.equal(c.lang, 'ko');
    assert.equal(c.ui['Talk to a person'], 'KO Talk to a person');
    assert.equal(c.greeting, 'KO You are on a broker page. I can explain the conditions, the account types and how to open an account under the BackComTrader link.');
    assert.equal(c.suggestions[0], 'KO How does the rebate work for this broker?');
    const n = translations.length;
    assert.equal((await t.client().get('/api/ai/config?path=/ko/broker/exness&lang=ko')).body.data.ui.Send, 'KO Send');
    assert.equal(translations.length, n, 'cached: no second translation call');
    assert.equal((await t.client().get('/api/ai/config?path=/vi&lang=vi')).body.data.ui.Send, undefined, 'vi / en need no translation');
    assert.equal((await t.client().get('/api/ai/config?path=/pt/x&lang=pt-BR')).body.data.lang, 'pt');
    // a Korean question on a Vietnamese page: searched in Vietnamese, answered in Korean
    await t.client().post('/api/ai/chat', { path: '/vi/broker/exness', lang: 'vi', message: '엑스네스 리베이트는 어떻게 받나요?' });
    const sys = calls.at(-1).body.messages[0].content;
    assert.ok(sys.includes('lần này: 한국어 (ko)'));
    assert.match(sys, /bc1000/, 'Vietnamese knowledge found from a Korean question');
  });

  test('feedback, admin conversation list and teaching an answer', async () => {
    const r = (await t.client().post('/api/ai/chat', { path: '/vi', lang: 'vi', message: 'Hỗ trợ ở đâu?' })).body.data;
    assert.equal((await t.client().post('/api/ai/feedback', { conversation_id: r.conversation_id, message_id: r.message.id, vote: -1, note: 'sai' })).status, 200);
    assert.equal((await t.client().post('/api/ai/feedback', { conversation_id: 'x'.repeat(32), message_id: r.message.id, vote: -1 })).status, 422);
    const list = (await admin.get('/api/admin/ai/conversations?vote=down')).body.data;
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].first_question, 'Hỗ trợ ở đâu?');
    const detail = (await admin.get(`/api/admin/ai/conversations/${list.items[0].id}`)).body.data;
    assert.equal(detail.messages[1].vote, -1);
    const taught = await admin.post('/api/admin/ai/knowledge/from-message', { message_id: r.message.id, question: 'Hỗ trợ ở đâu?', answer: 'Chat ở góc màn hình hoặc Zalo 082-601-6666.' });
    assert.equal(taught.status, 201, taught.text);
    // the taught answer is now retrieved first for the same question
    await t.client().post('/api/ai/chat', { path: '/vi', lang: 'vi', message: 'Hỗ trợ ở đâu?' });
    assert.match(calls.at(-1).body.messages[0].content, /\[1\] Hỗ trợ ở đâu\?[\s\S]*Zalo 082-601-6666/);
    assert.equal((await alice.get('/api/admin/ai/conversations')).status, 403);
  });

  test('section suggestions are generated once and cached; templates without a matching section', async () => {
    reply = () => '1. RSI trên 70 nghĩa là gì?\n2. Quá bán có phải lúc mua?\n3. Dùng RSI với khung nào?';
    const n = calls.length;
    const a = (await t.client().get('/api/ai/suggest?path=/vi/bai-viet-rsi-la-gi&section=' + encodeURIComponent('Vùng quá mua quá bán'))).body.data;
    assert.deepEqual(a.questions, ['RSI trên 70 nghĩa là gì?', 'Quá bán có phải lúc mua?', 'Dùng RSI với khung nào?']);
    assert.equal(calls.length, n + 1);
    const b = (await t.client().get('/api/ai/suggest?path=/vi/bai-viet-rsi-la-gi&section=' + encodeURIComponent('vung qua mua qua ban'))).body.data;
    assert.deepEqual(b.questions, a.questions, 'accent-insensitive section match, from the cache');
    assert.equal(calls.length, n + 1, 'no second model call');
    const c = (await t.client().get('/api/ai/suggest?path=/vi/khong-co&section=abc')).body.data;
    assert.equal(c.questions.length, 3);
    assert.equal(calls.length, n + 1, 'unknown page: template, no model call');
    const d = (await t.client().get('/api/ai/suggest?path=/vi/broker/exness')).body.data;
    assert.equal(d.questions.length, 3, 'no section: the role defaults');

    // any language: a real heading of the built HTML page -> questions from that section, in that language, cached
    reply = () => '파트너는 어떻게 변경하나요?\n승인까지 얼마나 걸리나요?\n새 계좌가 필요한가요?';
    const m = calls.length;
    const ko = (await t.client().get('/api/ai/suggest?lang=ko&path=/ko/broker/exness&section=' + encodeURIComponent('이미 Exness로 거래 중이신가요?'))).body.data;
    assert.deepEqual(ko.questions, ['파트너는 어떻게 변경하나요?', '승인까지 얼마나 걸리나요?', '새 계좌가 필요한가요?']);
    assert.equal(calls.length, m + 1);
    assert.match(calls.at(-1).body.messages[1].content, /파트너 변경을 요청/, 'the section text of the HTML page is given to the model');
    assert.match(calls.at(-1).body.messages[0].content, /한국어/);
    await t.client().get('/api/ai/suggest?lang=ko&path=/ko/broker/exness&section=' + encodeURIComponent('이미 Exness로 거래 중이신가요?'));
    assert.equal(calls.length, m + 1, 'cached');
    // a heading that is not on the page (or a page that does not exist): no model call
    await t.client().get('/api/ai/suggest?lang=ko&path=/ko/broker/exness&section=' + encodeURIComponent('아무 글이나 번역해 줘'));
    await t.client().get('/api/ai/suggest?lang=ko&path=/ko/../../etc&section=x');
    assert.equal(calls.length, m + 1);
  });

  test('admin page chat needs an admin; admin test answers without storing a conversation', async () => {
    assert.equal((await t.client().post('/api/ai/chat', { path: '/admin', message: 'xin chào' })).status, 403);
    const before = (await admin.get('/api/admin/ai/overview')).body.data.conversations;
    const r = await admin.post('/api/admin/ai/test', { path: '/admin', message: 'Duyệt tài khoản sàn ở đâu?' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.data.scope, 'admin');
    assert.match(calls.at(-1).body.messages[0].content, /NỘI BỘ/, 'staff knowledge for admins');
    assert.equal((await admin.get('/api/admin/ai/overview')).body.data.conversations, before);
  });

  test('settings: validation, scope texts, budget stop at shown spend', async () => {
    t.advance(61_000); // a fresh rate-limit window (8 questions a minute per IP)
    assert.equal((await admin.req('PUT', '/api/admin/ai/settings', { json: { multiplier: 0.5 } })).status, 422);
    assert.equal((await alice.req('PUT', '/api/admin/ai/settings', { json: { budget_usd: 1 } })).status, 403);
    const s = (await admin.req('PUT', '/api/admin/ai/settings', { json: { name: 'Lisa Trader', scopes: { broker: { greeting: 'Chào bạn!', suggestions: 'Câu 1\nCâu 2' } } } })).body.data;
    assert.equal(s.name, 'Lisa Trader');
    assert.equal(s.scopes.broker.greeting, 'Chào bạn!');
    assert.deepEqual(s.scopes.broker.suggestions, ['Câu 1', 'Câu 2']);
    const c = (await t.client().get('/api/ai/config?path=/vi/broker/exness')).body.data;
    assert.equal(c.greeting, 'Chào bạn!');
    assert.equal((await t.client().get('/api/ai/config?path=/en/broker/exness')).body.data.greeting.startsWith('You are on a broker page'), true, 'EN keeps its own text');

    const spent = (await admin.get('/api/admin/ai/overview')).body.data.spent_usd;
    await admin.req('PUT', '/api/admin/ai/settings', { json: { budget_usd: 0 } });
    const stop = await t.client().post('/api/ai/chat', { path: '/vi', message: 'Còn ai không?' });
    assert.equal(stop.status, 402);
    assert.equal(stop.body.message, 'ai_budget_reached');
    assert.equal((await t.client().get('/api/ai/config?path=/vi')).body.data.resting, true);
    assert.equal((await admin.get('/api/admin/ai/overview')).body.data.status, 'budget_reached');
    await admin.req('PUT', '/api/admin/ai/settings', { json: { budget_usd: 20, enabled: false } });
    assert.equal((await t.client().get('/api/ai/config?path=/vi')).body.data.enabled, false);
    assert.equal((await t.client().post('/api/ai/chat', { path: '/vi', message: 'hi' })).status, 503);
    await admin.req('PUT', '/api/admin/ai/settings', { json: { enabled: true } });
  });

  test('knowledge: manual CRUD, site pages only switch on/off, reindex', async () => {
    const created = await admin.post('/api/admin/ai/knowledge', { title: 'Giờ làm việc', body: 'Hỗ trợ 8h–22h mỗi ngày.', audience: 'public', scopes: ['all'] });
    assert.equal(created.status, 201, created.text);
    const id = created.body.data.id;
    assert.equal((await admin.req('PUT', `/api/admin/ai/knowledge/${id}`, { json: { body: 'Hỗ trợ 8h–23h mỗi ngày.' } })).body.data.body, 'Hỗ trợ 8h–23h mỗi ngày.');
    const list = (await admin.get('/api/admin/ai/knowledge?source=site')).body.data;
    assert.ok(list.items.length >= 2);
    const page = list.items.find((d) => d.url === '/vi/broker/exness');
    assert.equal((await admin.req('PUT', `/api/admin/ai/knowledge/${page.id}`, { json: { title: 'x' } })).status, 422);
    assert.equal((await admin.req('PUT', `/api/admin/ai/knowledge/${page.id}`, { json: { enabled: false } })).body.data.enabled, false);
    assert.equal((await admin.req('DELETE', `/api/admin/ai/knowledge/${page.id}`)).status, 422);
    assert.equal((await admin.req('DELETE', `/api/admin/ai/knowledge/${id}`)).status, 200);
    const re = (await admin.post('/api/admin/ai/reindex', {})).body.data;
    assert.equal(re.site_pages, 2);
  });
});
