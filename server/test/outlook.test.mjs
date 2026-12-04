// Macro outlook (server/lib/outlook/engine.mjs, ai.mjs, server/lib/hubdata/outlook.mjs) on RECORDED inputs
// (test/fixtures/outlook/inputs.json: our relay's daily bars + Binance BTC klines + our /data files, recorded 2026-12-04).
// The AI layer runs against a mocked Messages API (fake client, and the real SDK over a fake fetch). Nothing leaves the machine.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../lib/outlook/engine.mjs';
import * as AI from '../lib/outlook/ai.mjs';
import * as J from '../lib/hubdata/outlook.mjs';
import { fakeCtx, REC } from './fixtures/outlook/ctx.mjs';

const H = 3_600_000, DAY = 24 * H;
const bars = (closes, vol = 100) => closes.map((c, i) => ({ t: 1_700_000_000 + i * 86400, o: c, h: c * 1.01, l: c * 0.99, c, v: vol }));
const ramp = (n, from, step) => Array.from({ length: n }, (_, i) => from + step * i);
const recBars = (id) => REC.bars[id].map((a) => ({ t: a[0], o: a[1], h: a[2], l: a[3], c: a[4], v: a[5] }));
const ict = (iso) => Date.parse(iso + '+07:00');

describe('engine: series and factors', () => {
  test('stats: last, 20-session change, SMA50/200, 20-session range, volume averages', () => {
    const s = E.stats(bars(ramp(260, 100, 1)));
    assert.equal(s.last, 359);
    assert.ok(Math.abs(s.chg20 - (359 / 339 - 1) * 100) < 1e-9);
    assert.equal(s.sma50, (310 + 359) / 2);
    assert.equal(s.sma200, (160 + 359) / 2);
    assert.ok(Math.abs(s.hi20 - 359 * 1.01) < 1e-9 && Math.abs(s.lo20 - 340 * 0.99) < 1e-9);
    assert.equal(s.v20, 100);
    assert.equal(E.stats(bars(ramp(10, 1, 1))), null, 'fewer than 25 bars → no stats');
  });
  test('trend signal: positive in an uptrend, negative in a downtrend, within [-1, 1]', () => {
    const up = E.trendSignal(E.stats(bars(ramp(260, 100, 0.5).map((c, i) => c + (i % 3)))));
    const dn = E.trendSignal(E.stats(bars(ramp(260, 300, -0.5).map((c, i) => c + (i % 3)))));
    assert.ok(up > 0.5 && up <= 1, `up ${up}`);
    assert.ok(dn < -0.5 && dn >= -1, `dn ${dn}`);
  });
  test('factors from the recorded inputs carry the real values, dates and sources', () => {
    const st = E.stats(recBars('M:DXY'));
    const F = E.factors({ now: REC.now, st: { DXY: st }, fred: {}, events: [] });
    assert.equal(F.dxy.val, st.last);
    assert.equal(F.dxy.s, Math.round(Math.max(-1, Math.min(1, st.chg20 / 2)) * 1000) / 1000, 'DXY rule: 20-session % change / 2, clipped');
    assert.equal(F.dxy.at, st.date);
    assert.match(F.dxy.src, /Yahoo Finance \(DX-Y\.NYB\)/);
    assert.ok(F.dxy.fact.vi.includes(E.fmt(st.last, 2, 'vi')) && F.dxy.fact.en.includes(E.fmt(st.last, 2, 'en')));
  });
  test('valuation rule: (50 − 10-year percentile) / 40; COT contrarian only beyond 80 / 20', () => {
    const F = E.factors({ now: 0, st: {}, pe: { vnindex: { name: 'VN-Index', source: 'X', stats: { last: 10, last_date: '2026-12-03', pct10: 10, mean10: 15 } } }, cot: { GOLD: { index: 90, net: 5, date: '2026-11-24' }, WTI: { index: 50, net: 1, date: '2026-11-24' } }, events: [] });
    assert.equal(F.val_vn.s, 1);
    assert.equal(F.cot_gold.s, -0.5);
    assert.equal(F.cot_oil.s, 0);
  });
  test('calendar surprises: growth by `better`, inflation hot/cool from actual vs forecast, last 45 days only', () => {
    const now = Date.parse('2026-12-04T00:00:00Z');
    const ev = (id, d, category, actual, forecast, better) => ({ id, time: new Date(now - d * DAY).toISOString(), country: 'us', impact: 'high', title: id, category, actual, forecast, better });
    const s = E.surprises([ev('a', 1, 'activity', '4.3%', '3.4%', 'better'), ev('b', 2, 'employment', '92K', '120K', 'worse'), ev('c', 3, 'inflation', '0.4%', '0.3%', 'better'),
      ev('d', 4, 'inflation', '3.0%', '3.1%', 'worse'), ev('e', 5, 'inflation', '1,710K', '1,710K', 'same'), ev('old', 60, 'activity', '1', '0', 'better')], now);
    assert.deepEqual([s.growth.better, s.growth.worse, s.growth.n], [1, 1, 2]);
    assert.deepEqual([s.inflation.hot, s.inflation.cool, s.inflation.same], [1, 1, 1]);
    assert.equal(E.relNum('1,710K'), 1710);
    assert.equal(E.viNum('1,710.5K'), '1.710,5K');
  });
  test('next event: FOMC first, else the headline release of the earliest slot', () => {
    const now = Date.parse('2026-12-04T00:00:00Z'), at = (h) => new Date(now + h * H).toISOString();
    const evs = [{ country: 'us', impact: 'high', title: 'Average Hourly Earnings m/m', time: at(13), actual: '' }, { country: 'us', impact: 'high', title: 'Non-Farm Employment Change', time: at(13), actual: '' }, { country: 'us', impact: 'high', title: 'CPI m/m', time: at(100), actual: '' }];
    assert.equal(E.nextEvent(evs, now).title, 'Non-Farm Employment Change');
    assert.equal(E.nextEvent([...evs, { country: 'us', impact: 'high', title: 'Federal Funds Rate', time: at(200), actual: '' }], now).fed, true);
    assert.equal(E.nextEvent([], now), null);
  });
});

describe('engine: scoring, thresholds, templates', () => {
  // synthetic factor set: only `s` and text hooks matter for the score
  const f = (id, s, extra = {}) => ({ id, s, at: '2026-12-04', src: 'test', val: s, fact: { vi: `${id} ${s}.`, en: `${id} ${s}.` }, tag: () => ({ vi: id, en: id }), inval: (side) => ({ vi: `${id} ${side > 0 ? 'lên' : 'xuống'}`, en: `${id} ${side > 0 ? 'up' : 'down'}` }), ...extra });
  const allGold = (s) => Object.fromEntries(Object.keys(E.ASSETS.gold.w).map((id) => [id, f(id, s)]));
  test('score = Σ w·s / Σ|w|; verdict at ±0.15; probability and confidence formulas', () => {
    const F = allGold(0); F.trend_gold = f('trend_gold', 1); // only the price trend (w 1.5) pushes up
    const W = Object.values(E.ASSETS.gold.w).reduce((a, w) => a + Math.abs(w), 0);
    const S = E.scoreAsset('gold', F);
    assert.ok(Math.abs(S.score - 1.5 / W) < 1e-4);
    assert.equal(S.verdict, 1.5 / W >= 0.15 ? 'pos' : 'neu');
    const neg = E.scoreAsset('gold', { ...allGold(0), trend_gold: f('trend_gold', -1), dxy: f('dxy', 1) }); // DXY up is bad for gold
    assert.equal(neg.verdict, 'neg');
    assert.equal(neg.prob, Math.min(85, Math.round(52 + 40 * Math.abs(neg.score))));
    const agree = 1; // every non-zero contribution points down
    assert.equal(neg.confidence, Math.max(15, Math.min(85, Math.round(100 * (0.2 + 0.3 * agree + 0.3 * Math.min(1, Math.abs(neg.score) / 0.6))))));
    const neu = E.scoreAsset('gold', allGold(0));
    assert.equal(neu.verdict, 'neu');
    assert.equal(neu.prob, 60);
  });
  test('too little data (< 35 % of the weight) → no call', () => {
    assert.equal(E.scoreAsset('gold', { trend_gold: f('trend_gold', 1) }), null);
  });
  test('risk state: VIX, S&P trend, DXY, BTC trend → Risk-on / Risk-off / Neutral', () => {
    assert.equal(E.riskState({ vix: f('vix', -1), trend_us: f('trend_us', 1), dxy: f('dxy', -1), trend_btc: f('trend_btc', 1) }).key, 'risk_on');
    assert.equal(E.riskState({ vix: f('vix', 1), trend_us: f('trend_us', -1) }).key, 'risk_off');
    assert.equal(E.riskState({ vix: f('vix', 0.1), trend_us: f('trend_us', 0) }).key, 'neutral');
  });
  test('wrong-if: price level from the 20-session range / SMA50 with the volume rule, then the main driver, then the next release', () => {
    const st = E.stats(bars(ramp(260, 100, 1), 2_000_000));
    const I = { now: Date.parse('2026-12-04T00:00:00Z'), st: { GC: st }, fred: {} };
    const F = { ...allGold(0), trend_gold: f('trend_gold', 1, { inval: null }), realyield: f('realyield', -1) }; // price trends have no driver threshold (the price level covers them)
    const S = E.scoreAsset('gold', F);
    assert.equal(S.verdict, 'pos');
    const ev = { title: 'CPI m/m', title_vi: 'CPI tháng', time: '2026-12-10T13:30:00.000Z', forecast: '0.3%', country: 'us' };
    const w = E.wrongIf('gold', S, F, I, 'vi', ev);
    assert.equal(w.length, 3);
    assert.ok(w[0].includes(E.fmt(Math.min(st.lo20, st.sma50), 1, 'vi')) && /khối lượng trên TB 20 phiên \(2,0 triệu\)/.test(w[0]), w[0]);
    assert.equal(w[1], 'realyield lên', 'real yield (weight −1.2) rising breaks a positive gold call');
    assert.match(w[2], /CPI tháng \(10\/12 20:30 ICT\) ra cao hơn rõ rệt so với dự báo 0,3%/, 'hawkish CPI surprise hurts gold (hs −1)');
    const usdS = E.scoreAsset('usd', { trend_usd: f('trend_usd', 1), policy: f('policy', 1), us10y: f('us10y', 1), inflation: f('inflation', 0), growth: f('growth', 0), vix: f('vix', 0) });
    assert.match(E.wrongIf('usd', usdS, { trend_usd: f('trend_usd', 1), policy: f('policy', 1), us10y: f('us10y', 1), inflation: f('inflation', 0), growth: f('growth', 0), vix: f('vix', 0) }, { now: I.now, st: {} }, 'en', ev).find((x) => /CPI/.test(x)), /below/, 'a soft CPI hurts a positive USD call');
  });
  test('sectors: rule table on factor values', () => {
    const F = E.factors({ now: 0, st: { USDVND: { ...E.stats(bars(ramp(260, 25000, 10))), chg60: 2 } }, events: [] });
    const sec = E.sectors('vn', F);
    assert.deepEqual(sec.map((x) => [x.sector.en, x.effect]).slice(0, 2), [['Exporters (textiles, seafood, wood)', 'benefit'], ['USD borrowers and input importers (power, airlines, steel)', 'hurt']]);
    assert.match(sec[0].why.vi, /tỷ giá USD\/VND tăng/);
    assert.deepEqual(E.sectors('gold', {}), []);
  });
  test('change log: first run, kept call with the factor that moved, changed call, week-ago comparison', () => {
    const now = Date.parse('2026-12-04T08:30:00Z');
    const F = { ...allGold(0), trend_gold: f('trend_gold', -1), dxy: f('dxy', 1) };
    const S = E.scoreAsset('gold', F);
    assert.match(E.changeLog('gold', S, F, now, null, [], 'vi'), /Bản nhận định đầu tiên/);
    const prev = { at: now - 7 * H, verdict: 'neg', prob: S.prob - 3, confidence: S.confidence + 2, contribs: [{ id: 'trend_gold', pts: -0.05 }, { id: 'dxy', pts: S.contribs.find((c) => c.id === 'dxy').pts }] };
    const week = { at: now - 7 * DAY, verdict: 'neu', prob: 55 };
    const kept = E.changeLog('gold', S, F, now, prev, [{ at: now - 2 * DAY, verdict: 'neg' }, week], 'vi');
    assert.match(kept, /Giữ nhận định Tiêu cực \(từ /);
    assert.match(kept, new RegExp(`xác suất kịch bản chính ${prev.prob}% → ${S.prob}% \\(\\+3\\)`));
    assert.match(kept, /Thay đổi chính: trend_gold \(đóng góp −0,05 → /);
    assert.match(kept, /So với 1 tuần trước .*Trung tính 55% → Tiêu cực/);
    assert.match(E.changeLog('gold', S, F, now, { ...prev, verdict: 'pos' }, [], 'en'), /Call changed from Positive to Negative/);
  });
});

describe('job: schedule, files, history', () => {
  test('slots 08:00 / 15:30 ICT and release triggers', () => {
    assert.equal(J.lastSlot(ict('2026-12-04T09:00:00')), ict('2026-12-04T08:00:00'));
    assert.equal(J.lastSlot(ict('2026-12-04T07:59:00')), ict('2026-12-03T15:30:00'));
    assert.equal(J.lastSlot(ict('2026-12-04T16:00:00')), ict('2026-12-04T15:30:00'));
    const now = ict('2026-12-04T21:00:00');
    assert.equal(J.dueReason({ now, lastRun: ict('2026-12-04T15:31:00'), calendar: { events: [] } }), null);
    assert.equal(J.dueReason({ now, lastRun: ict('2026-12-04T15:00:00'), calendar: null }), 'slot 15:30 ICT');
    const cal = { events: [{ impact: 'high', country: 'us', actual: '150K', title: 'Non-Farm Employment Change', time: new Date(ict('2026-12-04T20:30:00')).toISOString() }] };
    assert.equal(J.dueReason({ now, lastRun: ict('2026-12-04T15:31:00'), calendar: cal }), 'release: Non-Farm Employment Change');
    assert.equal(J.dueReason({ now: ict('2026-12-04T20:31:00'), lastRun: ict('2026-12-04T15:31:00'), calendar: cal }), null, 'waits ≥ 3 min after the release');
    assert.equal(J.dueReason({ now, lastRun: 0, filesMissing: true }), 'init');
  });

  test('a run writes one card per asset class + index, with sourced, dated numbers', async () => {
    const ctx = fakeCtx();
    const info = await J.build(ctx, { force: true, reason: 'test' });
    assert.equal(info.ai, 'off');
    const files = readdirSync(join(ctx.dir, 'analysis/outlook')).sort();
    assert.deepEqual(files, ['crypto.json', 'gold.json', 'index.json', 'oil.json', 'us.json', 'usd.json', 'vn.json']);
    const idx = await ctx.store.readJson('analysis/outlook/index.json');
    assert.equal(idx.assets.length, 6);
    for (const key of E.ASSET_KEYS) {
      const c = await ctx.store.readJson(`analysis/outlook/${key}.json`);
      assert.ok(['pos', 'neu', 'neg'].includes(c.verdict.key) && c.prob >= 50 && c.prob <= 85 && c.confidence >= 15 && c.confidence <= 85, key);
      assert.ok(c.why.length >= 3, `${key}: ≥ 3 evidence bullets`);
      assert.equal(c.wrong_if.length, 3, `${key}: 3 invalidation conditions`);
      assert.ok(c.why.every((b) => b.src && /^\d{4}-\d{2}-\d{2}$/.test(b.at) && /\d/.test(b.vi) && /\d/.test(b.en)), `${key}: every bullet has a number, a source and a date`);
      assert.ok(c.headline.vi && c.summary.vi.includes(`${c.confidence}%`) && c.summary.en.includes(`${c.prob}%`));
      assert.equal(c.headline.by, 'rules');
      assert.equal(c.history.length, 1);
      assert.deepEqual(c.disclaimer, E.DISCLAIMER);
      assert.equal(c._score, undefined);
    }
    const vn = await ctx.store.readJson('analysis/outlook/vn.json');
    assert.ok(vn.wrong_if[0].vi.includes('VN30F1M'), 'VN card also gives the VN30F1M level');
  });

  test('scheduled runs: skip inside a slot, run after the next slot with a change log, history grows', async () => {
    const t0 = ict('2026-12-04T15:35:00');
    const ctx = fakeCtx({ now: t0 });
    const a = await J.build(ctx);
    assert.equal(a.reason, 'init');
    assert.equal((await J.build(ctx)).skipped, true);
    ctx.setNow(ict('2026-12-05T08:01:00'));
    const b = await J.build(ctx);
    assert.equal(b.reason, 'slot 08:00 ICT');
    const gold = await ctx.store.readJson('analysis/outlook/gold.json');
    assert.equal(gold.history.length, 2);
    assert.match(gold.changes.vi, /^Giữ nhận định|^Đổi nhận định/);
    assert.match(gold.changes.vi, /xác suất kịch bản chính \d+% → \d+%/);
  });

  test('missing inputs: a dropped series lowers coverage; too little data keeps the last files', async () => {
    const ctx = fakeCtx({ drop: ['M:VIX', 'BTC'] });
    const info = await J.build(ctx, { force: true });
    assert.deepEqual(info.missing.sort(), ['BTC', 'VIX']);
    const us = await ctx.store.readJson('analysis/outlook/us.json');
    assert.ok(!us.factors.some((x) => x.id === 'vix') && us.coverage < 1);
    const before = await ctx.store.readJson('analysis/outlook/index.json');
    const dead = fakeCtx({ drop: Object.values(J.BARS).concat('BTC'), files: { 'analysis/macro.json': null, 'analysis/index-pe/summary.json': null, 'hub/positioning/grid.json': null, 'econ/calendar.json': null, 'econ/2026-12.json': null, 'econ/2026-11.json': null, 'hub/positioning/cot/GOLD.json': null, 'hub/positioning/cot/WTI.json': null, 'hub/positioning/cot/SP500.json': null, 'hub/positioning/cot/BTC.json': null } });
    await assert.rejects(J.build(dead, { force: true }), /only 0 assets/);
    assert.ok(before.assets.length === 6);
  });
});

describe('AI narrative (optional layer)', () => {
  const cardOf = async () => { const ctx = fakeCtx(); await J.build(ctx, { force: true }); return ctx.store.readJson('analysis/outlook/gold.json'); };
  const fromReq = (req) => { const x = JSON.parse(req.messages[0].content.slice(req.messages[0].content.indexOf('{'))); return goodAnswer({ verdict: x.verdict, confidence: x.confidence_pct, prob: x.main_scenario_probability_pct, scenario: x.main_scenario, name: x.asset }); };
  const goodAnswer = (c) => ({
    headline_vi: `Vàng ${c.verdict.vi.toLowerCase()} trong 1–3 tháng khi USD và lợi suất thực gây sức ép`,
    summary_vi: `Mô hình quy tắc cho nhận định ${c.verdict.vi.toLowerCase()} với vàng trong 1–3 tháng, độ tự tin ${c.confidence}%. Kịch bản chính có xác suất ${c.prob}%: ${c.scenario.vi}. Đồng USD mạnh và lợi suất thực cao là hai lực cản lớn nhất.`,
    headline_en: `Gold ${c.verdict.en.toLowerCase()} over 1–3 months as the dollar and real yields weigh`,
    summary_en: `The rule-based model gives gold a ${c.verdict.en.toLowerCase()} outlook over 1–3 months with ${c.confidence}% confidence. The main scenario carries ${c.prob}%: ${c.scenario.en}. A strong dollar and high real yields are the main headwinds.`,
  });
  const client = (fn) => ({ calls: [], beta: { messages: { create: async function (req) { this.parent.calls.push(req); return fn(req); } } } });
  const mk = (fn) => { const c = client(fn); c.beta.messages.parent = c; return c; };
  const reply = (obj, extra = {}) => ({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }], usage: { input_tokens: 3000, output_tokens: 500 }, ...extra });

  test('number check: readings under both formats, roundings allowed, stray numbers caught', () => {
    assert.deepEqual(AI.readings('1.659,55').sort(), [1.65955, 1659.55].sort((a, b) => a - b));
    const allowed = AI.allowedNumbers({ a: 'VN-Index 1.659,55 (04/12), +3,6%', url: 'https://x.test/123456' });
    assert.deepEqual(AI.strayNumbers('VN-Index 1.660 (04/12), +3,6%, VN30', allowed), []);
    assert.deepEqual(AI.strayNumbers('mục tiêu 1.800 trong 5 tuần; 123456', allowed), ['1.800', '5', '123456']);
  });

  test('valid answer → AI headline + summary (labelled), evidence stays deterministic', async () => {
    const c = await cardOf();
    const api = mk((req) => reply(fromReq(req)));
    const ctx = fakeCtx({ env: { ANTHROPIC_API_KEY: 'test-key' }, aiClient: api });
    const info = await J.build(ctx, { force: true });
    assert.equal(info.ai.ok, 6);
    assert.equal(api.calls.length, 6, 'one call per asset per run');
    const req = api.calls[0];
    assert.equal(req.model, 'claude-sonnet-5-5');
    assert.equal(req.output_config.format.type, 'json_schema');
    assert.ok(!JSON.stringify(req).includes('test-key'));
    const g = await ctx.store.readJson('analysis/outlook/gold.json');
    assert.equal(g.headline.by, 'ai');
    assert.equal(g.ai.label.vi, 'Tóm tắt do AI viết từ dữ liệu');
    assert.equal(g.ai.rules.headline.by, 'rules', 'the deterministic text is kept next to the AI one');
    assert.deepEqual(g.why.map((b) => b.id), c.why.map((b) => b.id));
    assert.ok(info.ai.cost > 0 && info.ai.spent_month === info.ai.cost);
  });

  test('fallbacks: invented number, refusal, max_tokens, API error, not JSON → deterministic text', async () => {
    const c = await cardOf();
    const bad = { ...goodAnswer(c), summary_vi: goodAnswer(c).summary_vi + ' Mục tiêu 9.999 USD.' };
    const cases = [
      [() => reply(bad), /numbers not in the facts: 9\.999/],
      [() => reply('{}', { stop_reason: 'refusal', stop_details: { category: 'general_harms' } }), /refusal/],
      [() => reply('{"headline_vi":', { stop_reason: 'max_tokens' }), /max_tokens/],
      [() => { const e = new Error('overloaded'); e.status = 529; throw e; }, /request failed/],
      [() => reply('not json'), /not JSON/],
      [() => reply({ ...goodAnswer(c), summary_en: goodAnswer(c).summary_en.replace(c.verdict.en.toLowerCase(), 'mixed') }), /does not state the verdict/],
    ];
    for (const [fn, why] of cases) {
      const r = await AI.narrate({ client: mk(fn), cfg: AI.aiConfig({ ANTHROPIC_API_KEY: 'k' }), card: c, budget: null, log: { warn() {} } });
      assert.equal(r.ok, false); assert.match(r.reason, why);
    }
    const ctx = fakeCtx({ env: { ANTHROPIC_API_KEY: 'k' }, aiClient: mk(() => reply(bad)) });
    await J.build(ctx, { force: true });
    const g = await ctx.store.readJson('analysis/outlook/gold.json');
    assert.equal(g.headline.by, 'rules'); assert.equal(g.ai, undefined);
  });

  test('monthly budget: no call once the worst case would pass the cap', async () => {
    const api = mk(() => { throw new Error('must not be called'); });
    const ctx = fakeCtx({ env: { ANTHROPIC_API_KEY: 'k', OUTLOOK_AI_BUDGET_USD: '0.01' }, aiClient: api });
    const info = await J.build(ctx, { force: true });
    assert.equal(api.calls.length, 0);
    assert.match(info.ai.reasons[0], /monthly budget 0\.01 USD reached/);
    assert.equal(AI.aiConfig({}).enabled, false, 'no key → AI off');
    assert.equal(AI.aiConfig({ ANTHROPIC_API_KEY: 'k', OUTLOOK_AI: 'off' }).enabled, false);
    assert.ok(Math.abs(AI.costUsd('claude-sonnet-5-5', { input_tokens: 1e6, output_tokens: 1e6 }) - 12) < 1e-9);
  });

  test('real SDK over a fake fetch: Messages API request shape, key only in the auth header', async () => {
    const c = await cardOf();
    const seen = [];
    const fetchImpl = async (url, init) => {
      seen.push({ url: String(url), headers: Object.fromEntries(new Headers(init.headers).entries()), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(goodAnswer(c)) }], usage: { input_tokens: 2000, output_tokens: 400 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const cfg = AI.aiConfig({ ANTHROPIC_API_KEY: 'sk-test-123' });
    const r = await AI.narrate({ client: await AI.makeClient(cfg, fetchImpl), cfg, card: c, budget: null });
    assert.equal(r.ok, true, r.reason);
    assert.equal(seen.length, 1);
    assert.match(seen[0].url, /\/v1\/messages/);
    assert.ok(seen[0].headers['x-api-key'] === 'sk-test-123' || seen[0].headers.authorization === 'Bearer sk-test-123', 'key sent only as the auth header');
    assert.match(seen[0].headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
    assert.equal(seen[0].body.model, 'claude-sonnet-5-5');
    assert.equal(seen[0].body.fallbacks, 'default');
    assert.equal(seen[0].body.output_config.effort, 'low');
    assert.ok(!JSON.stringify(seen[0].body).includes('sk-test-123'));
  });
});

describe('ai-setup.mjs (hidden key prompt)', () => {
  const run = async (status, answers) => {
    const { runSetup } = await import('../ai-setup.mjs');
    const files = {}, lines = [];
    const fs = { readFileSync: (p) => { if (!(p in files)) throw new Error('ENOENT'); return files[p]; }, writeFileSync: (p, b) => { files[p] = b; }, chmodSync() {}, mkdirSync() {} };
    files['/x/api.env'] = 'PORT=4700\nOTHER=1\n';
    const asked = [];
    const read = async (q, mask) => { asked.push([q, !!mask]); return answers.shift() ?? ''; };
    const fetchImpl = async () => new Response(JSON.stringify(status === 200 ? { id: 'claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5', type: 'model' } : { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status, headers: { 'content-type': 'application/json' } });
    const code = await runSetup({ args: [], read, out: (s) => lines.push(s), fetchImpl, target: '/x/api.env', fs });
    return { code, files, out: lines.join('\n'), asked };
  };
  const KEY = 'sk-ant-api03-' + 'a'.repeat(40) + 'WXYZ';
  test('writes the three keys (mode 600 path), keeps other lines, never prints the key', async () => {
    const r = await run(200, [KEY, '', '15']);
    assert.equal(r.code, 0);
    assert.equal(r.asked[0][1], true, 'the key prompt is masked');
    assert.match(r.files['/x/api.env'], /^PORT=4700\nOTHER=1\nANTHROPIC_API_KEY=.+\nOUTLOOK_AI_MODEL=claude-sonnet-5-5\nOUTLOOK_AI_BUDGET_USD=15\n$/);
    assert.ok(!r.out.includes(KEY) && r.out.includes('…WXYZ'));
    assert.match(r.out, /≈ 450 calls ≈ 6\.30 USD\/month/);
  });
  test('rejected key → nothing written, key not echoed', async () => {
    const r = await run(401, [KEY, '', '']);
    assert.equal(r.code, 1);
    assert.equal(r.files['/x/api.env'], 'PORT=4700\nOTHER=1\n');
    assert.match(r.out, /rejected the key/);
    assert.ok(!r.out.includes(KEY));
  });
});
