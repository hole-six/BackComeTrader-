// Crypto Fear & Greed job (server/integrations/hub-sentiment.mjs), its setup script (server/cmc-setup.mjs) and the tool
// renderer (assets/js/pages/tools-feargreed.js). No network here.
// Fixtures (server/test/fixtures/sentiment/, captured together at captured-at.txt = 2026-12-05T03:11:34Z):
//   cmc-latest.json       CMC Keyless Public API GET /public-api/v3/fear-and-greed/latest
//   cmc-historical.json   CMC Keyless Public API GET /public-api/v3/fear-and-greed/historical?limit=500
//   cmc-web-chart.json    the chart data behind coinmarketcap.com/charts/fear-and-greed-index/ (reference only: its
//                         "historicalValues" now / yesterday / lastWeek / lastMonth / yearlyHigh / yearlyLow)
//   alternative-me.json   api.alternative.me/fng/?limit=400
//   binance-latest.json   the response binance.com/vi/price/bitcoin used for its "Fear & Greed Index" card (2026-12-05
//                         03:12Z): Binance's proxy of CMC /v3/fear-and-greed/latest (docs/research/fear-greed/README.md)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';
import {
  parseCmcLatest, parseCmcHistorical, parseAlt, zoneKey, openDb, storeDaily, storeTick, buildFile, nextDelay, jobs, readFng,
  CMC_HOST, CMC_KEYLESS, ALT_ME, FILE, ZONES, UPDATE_EVERY,
} from '../integrations/hub-sentiment.mjs';
import { runSetup, verifyCmc, writeCmcEnv, scrub, KEY_RE } from '../cmc-setup.mjs';

const FX = new URL('./fixtures/sentiment/', import.meta.url);
const fx = (f) => JSON.parse(readFileSync(new URL(f, FX), 'utf8'));
const NOW = Date.parse(readFileSync(new URL('captured-at.txt', FX), 'utf8').trim());
const silent = { info() {}, warn() {}, error() {} };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

function hub({ routes, env = {}, now = NOW, log = silent }) {
  const dir = mkdtempSync(join(tmpdir(), 'bct-fng-'));
  const calls = [];
  const fetchImpl = async (url, opt = {}) => {
    calls.push({ url, headers: opt.headers || {} });
    for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt);
    return json({ status: { error_code: 404 } }, 404);
  };
  const h = new HubData({ root: join(dir, 'data'), fetchImpl, now: () => now, log, jobs: jobs(), extra: { env: { SENTIMENT_DB_PATH: ':memory:', ...env } } });
  return { h, calls, dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const cmcRoutes = (pre = CMC_KEYLESS) => [
  [new RegExp('^' + pre.replace(/[/.]/g, '\\$&') + '/v3/fear-and-greed/latest'), () => json(fx('cmc-latest.json'))],
  [new RegExp('^' + pre.replace(/[/.]/g, '\\$&') + '/v3/fear-and-greed/historical'), () => json(fx('cmc-historical.json'))],
];

describe('parsers', () => {
  test('CMC latest / historical (official API envelope)', () => {
    assert.deepEqual(parseCmcLatest(fx('cmc-latest.json')), { t: Date.parse('2026-12-05T03:08:10.659Z'), v: 2, cls: 'Extreme fear' });
    const h = parseCmcHistorical(fx('cmc-historical.json'));
    assert.equal(h.length, 500);
    assert.deepEqual(h[0], { day: '2026-12-04', t: 1796342400, v: 3, cls: 'Extreme fear' });
    assert.throws(() => parseCmcLatest({ status: { error_code: 1002, error_message: 'API key missing.' } }), /CMC error 1002: API key missing/);
    assert.throws(() => parseCmcLatest({ data: { value: 'x' }, status: { error_code: '0' } }), /bad shape/);
  });
  test('Binance shows the CMC latest payload unchanged (its card = CMC value + classification)', () => {
    const b = fx('binance-latest.json').data.body;
    const r = parseCmcLatest(b);
    assert.equal(r.v, 2); assert.equal(r.cls, 'Extreme fear');
    assert.equal(zoneKey(r.v, r.cls), 'xfear');
  });
  test('alternative.me', () => {
    const a = parseAlt(fx('alternative-me.json'));
    assert.equal(a.now.v, 9); assert.equal(a.daily.length, 400); assert.equal(a.daily[0].day, '2026-12-05');
  });
  test('official historical = the chart data on coinmarketcap.com (every overlapping day)', () => {
    const off = new Map(parseCmcHistorical(fx('cmc-historical.json')).map((r) => [r.t, r.v]));
    const web = fx('cmc-web-chart.json').data.dataList;
    let n = 0;
    for (const r of web) if (off.has(+r.timestamp)) { n++; assert.equal(off.get(+r.timestamp), r.score, r.timestamp); }
    assert.ok(n >= 390, `overlap ${n}`);
  });
  test('CMC and alternative.me are different indexes (why the source matters)', () => {
    const cmc = new Map(parseCmcHistorical(fx('cmc-historical.json')).map((r) => [r.day, r.v]));
    const alt = parseAlt(fx('alternative-me.json')).daily.filter((r) => cmc.has(r.day));
    const diff = alt.reduce((s, r) => s + Math.abs(r.v - cmc.get(r.day)), 0) / alt.length;
    assert.ok(alt.length > 350 && diff > 5, `mean |Δ| ${diff.toFixed(1)} over ${alt.length} days`);
  });
});

describe('zones', () => {
  test('CMC classification bounds (20 = Fear, 40 = Neutral, 60 = Greed, 80 = Extreme greed) match a year of its labels', () => {
    for (const r of parseCmcHistorical(fx('cmc-historical.json'))) assert.equal(zoneKey(r.v, null, 'cmc'), zoneKey(r.v, r.cls), `${r.day} ${r.v} ${r.cls}`);
    assert.deepEqual([19, 20, 39, 40, 59, 60, 79, 80].map((v) => zoneKey(v, null, 'cmc')), ['xfear', 'fear', 'fear', 'neutral', 'neutral', 'greed', 'greed', 'xgreed']);
  });
  test('alternative.me bounds match its labels', () => {
    for (const r of parseAlt(fx('alternative-me.json')).daily) assert.equal(zoneKey(r.v, null, 'alternative.me'), zoneKey(r.v, r.cls), `${r.day} ${r.v} ${r.cls}`);
  });
  test('zones cover 0–100 without gaps', () => {
    for (const z of Object.values(ZONES)) { assert.equal(z[0][0], 0); assert.equal(z.at(-1)[1], 100); for (let i = 1; i < z.length; i++) assert.equal(z[i][0], z[i - 1][1] + 1); }
  });
});

describe('file', () => {
  test('now / yesterday / last week / last month / year high-low = CoinMarketCap\'s own page', () => {
    const db = openDb(':memory:');
    storeDaily(db, 'cmc', parseCmcHistorical(fx('cmc-historical.json')));
    storeTick(db, 'cmc', parseCmcLatest(fx('cmc-latest.json')), NOW);
    const f = buildFile(db, 'cmc', NOW, 'keyless');
    const ref = fx('cmc-web-chart.json').data.historicalValues;
    const day = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
    assert.equal(f.now.v, ref.now.score);
    for (const [ours, theirs] of [['yesterday', 'yesterday'], ['lastWeek', 'lastWeek'], ['lastMonth', 'lastMonth'], ['yearHigh', 'yearlyHigh'], ['yearLow', 'yearlyLow']]) {
      assert.equal(f[ours].v, ref[theirs].score, ours);
      assert.equal(f[ours].day, day(+ref[theirs].timestamp), ours);
    }
    assert.equal(f.history.length, 366);
    assert.deepEqual(f.history.at(-1), ['2026-12-05', 2]);
    assert.deepEqual(f.history.at(-2), ['2026-12-04', 3]);
    assert.equal(f.src, 'cmc'); assert.equal(f.stale, false); assert.equal(f.now.k, 'xfear');
    assert.deepEqual(f.zones, ZONES.cmc);
    assert.equal(buildFile(db, 'cmc', NOW + 3 * 3600e3).stale, true);
    assert.equal(buildFile(db, 'alternative.me', NOW), null);
  });
  test('nextDelay: 90 s after the next 15-min recompute, within [1, 15] min', () => {
    const up = Date.parse('2026-12-05T03:08:10Z');
    assert.equal(nextDelay(up, Date.parse('2026-12-05T03:11:34Z')), Date.parse('2026-12-05T03:24:40Z') - Date.parse('2026-12-05T03:11:34Z'));
    assert.equal(nextDelay(up, Date.parse('2026-12-05T03:23:30Z')), 70_000);   // 03:24:40 is 70 s away → kept (≥ 1 min)
    assert.equal(nextDelay(up, Date.parse('2026-12-05T03:24:00Z')), UPDATE_EVERY);   // 03:24:40 too close → 03:39:40, capped at 15 min
    assert.equal(nextDelay(up, Date.parse('2026-12-05T09:00:00Z')), Date.parse('2026-12-05T09:09:40Z') - Date.parse('2026-12-05T09:00:00Z'));
    assert.equal(nextDelay(0, NOW), UPDATE_EVERY);
  });
});

describe('job', () => {
  test('keyless: latest + 1-year history → /data/sentiment/fear-greed.json; second run only asks latest', async () => {
    const t = hub({ routes: cmcRoutes() });
    try {
      const r = await t.h.runJob('sentiment_fng');
      assert.equal(r.ok, true, r.error);
      const f = await t.h.store.read(FILE);
      assert.equal(f.src, 'cmc'); assert.equal(f.api, 'keyless'); assert.equal(f.now.v, 2); assert.equal(f.yesterday.v, 3); assert.equal(f.lastMonth.v, 32);
      assert.deepEqual(t.calls.map((c) => c.url), [CMC_KEYLESS + '/v3/fear-and-greed/latest', CMC_KEYLESS + '/v3/fear-and-greed/historical?limit=500']);
      assert.ok(t.calls.every((c) => !Object.keys(c.headers).some((h) => /cmc_pro_api_key/i.test(h))));
      t.calls.length = 0;
      assert.equal((await t.h.runJob('sentiment_fng')).ok, true);
      assert.deepEqual(t.calls.map((c) => c.url), [CMC_KEYLESS + '/v3/fear-and-greed/latest']);
      const g = await readFng(t.h.ctx('x'));
      assert.deepEqual(g, { value: 2, cls: 'Extreme fear', k: 'xfear', src: 'cmc', t: Date.parse('2026-12-05T03:08:10.659Z') });
    } finally { t.done(); }
  });

  test('with CMC_API_KEY: official keyed endpoints and header; a rejected key falls back to keyless and is never logged', async () => {
    const KEY = '0123abcd-4567-89ef-0123-456789abcdef';
    const ok = hub({ routes: cmcRoutes(CMC_HOST), env: { CMC_API_KEY: KEY } });
    try {
      assert.equal((await ok.h.runJob('sentiment_fng')).ok, true);
      assert.equal((await ok.h.store.read(FILE)).api, 'key');
      assert.equal(ok.calls[0].url, CMC_HOST + '/v3/fear-and-greed/latest');
      assert.equal(ok.calls[0].headers['X-CMC_PRO_API_KEY'], KEY);
    } finally { ok.done(); }
    const lines = [];
    const log = { info: (s) => lines.push(s), warn: (s) => lines.push(s), error: (s) => lines.push(s) };
    const bad = hub({ env: { CMC_API_KEY: KEY }, log, routes: [[/^https:\/\/pro-api\.coinmarketcap\.com\/v3\//, () => json({ status: { error_code: 1001, error_message: `This API Key is invalid: ${KEY}` } }, 401)], ...cmcRoutes()] });
    try {
      assert.equal((await bad.h.runJob('sentiment_fng')).ok, true);
      assert.equal((await bad.h.store.read(FILE)).api, 'keyless');
      assert.ok(lines.some((l) => /keyed call failed/.test(l)));
      assert.ok(lines.every((l) => !l.includes(KEY)), 'key leaked into the log');
    } finally { bad.done(); }
  });

  test('CMC down on the first run → alternative.me, labelled; CMC back → CMC again (never mixed)', async () => {
    let up = false;
    const t = hub({ routes: [[/coinmarketcap/, (u) => (up ? cmcRoutes().find(([re]) => re.test(u))[1]() : json({}, 503))], [/alternative\.me/, () => json(fx('alternative-me.json'))]] });
    try {
      assert.equal((await t.h.runJob('sentiment_fng')).ok, true);
      let f = await t.h.store.read(FILE);
      assert.equal(f.src, 'alternative.me'); assert.equal(f.now.v, 9); assert.deepEqual(f.zones, ZONES['alternative.me']); assert.equal(f.source.name, 'alternative.me');
      assert.ok(t.calls.some((c) => c.url === ALT_ME));
      up = true;
      assert.equal((await t.h.runJob('sentiment_fng')).ok, true);
      f = await t.h.store.read(FILE);
      assert.equal(f.src, 'cmc'); assert.equal(f.now.v, 2); assert.equal(f.history.at(-2)[1], 3);
    } finally { t.done(); }
  });

  test('everything down and nothing stored → the job fails and leaves no file', async () => {
    const t = hub({ routes: [[/./, () => json({}, 503)]] });
    try {
      const r = await t.h.runJob('sentiment_fng');
      assert.equal(r.ok, false);
      assert.equal(await t.h.store.read(FILE), null);
    } finally { t.done(); }
  });
});

describe('cmc-setup', () => {
  const KEY = 'fedcba98-7654-3210-fedc-ba9876543210';
  const cmcFetch = (status = 200) => async (url, opt) => {
    assert.equal(opt.headers['X-CMC_PRO_API_KEY'], KEY);
    if (status !== 200) return json({ status: { error_code: 1001, error_message: 'This API Key is invalid.' } }, status);
    if (url.endsWith('/v1/key/info')) return json({ data: { plan: { credit_limit_monthly: 10000 }, usage: { current_month: { credits_used: 12, credits_left: 9988 } } }, status: { error_code: 0 } });
    if (url.endsWith('/v3/fear-and-greed/latest')) return json(fx('cmc-latest.json'));
    throw new Error('unexpected ' + url);
  };
  const memFs = (init = '') => { const st = { body: init, mode: null }; return { st, fs: { readFileSync: () => { if (!st.body) throw new Error('ENOENT'); return st.body; }, writeFileSync: (p, b, o) => { st.body = b; st.mode = o?.mode; }, chmodSync() {}, mkdirSync() {} } }; };

  test('verifies the key, writes CMC_API_KEY (mode 600, other keys kept) and never prints it', async () => {
    const { st, fs } = memFs('PORT=4700\nCMC_API_KEY=old-old-old-old-old-old\nOANDA_ENV=practice\n');
    const out = [], asked = [];
    const code = await runSetup({ args: ['--no-restart'], target: '/x/api.env', fs, fetchImpl: cmcFetch(), out: (s) => out.push(s), read: async (q, mask) => { asked.push(mask); return KEY; } });
    assert.equal(code, 0);
    assert.deepEqual(asked, [true]);   // hidden input
    assert.equal(st.body, `PORT=4700\nCMC_API_KEY=${KEY}\nOANDA_ENV=practice\n`);
    assert.equal(st.mode, 0o600);
    assert.ok(out.join('\n').includes('…3210'));
    assert.ok(!out.join('\n').includes(KEY));
    assert.match(out.join('\n'), /10000 credits\/month \(12 used/);
  });
  test('a rejected key writes nothing', async () => {
    const { st, fs } = memFs('PORT=4700\n');
    const out = [];
    const code = await runSetup({ args: [], target: '/x/api.env', fs, fetchImpl: cmcFetch(401), out: (s) => out.push(s), read: async () => KEY });
    assert.equal(code, 1);
    assert.equal(st.body, 'PORT=4700\n');
    assert.match(out.join('\n'), /rejected the key/);
    assert.ok(!out.join('\n').includes(KEY));
  });
  test('helpers', async () => {
    assert.ok(KEY_RE.test(KEY)); assert.ok(!KEY_RE.test('short')); assert.ok(!KEY_RE.test('has space in it 1234567890'));
    assert.equal(scrub(`bad ${KEY} x`, KEY), 'bad <key> x');
    assert.equal(scrub('id 01234567-89ab-cdef-0123-456789abcdef'), 'id <key>');
    const r = await verifyCmc({ key: KEY, fetchImpl: cmcFetch() });
    assert.deepEqual(r.plan, { limit: 10000, used: 12, left: 9988 }); assert.equal(r.fng.value, 2);
    const { st, fs } = memFs(); writeCmcEnv('/x/api.env', KEY, fs); assert.equal(st.body, `CMC_API_KEY=${KEY}\n`);
  });
});

describe('tool renderer (assets/js/pages/tools-feargreed.js)', async () => {
  await import('../../assets/js/pages/tools-feargreed.js');
  const { BCFG } = globalThis;
  const M = (l) => JSON.parse(readFileSync(new URL(`../../src/data/tools/messages.${l}.json`, import.meta.url), 'utf8')).feargreed;
  const db = openDb(':memory:');
  storeDaily(db, 'cmc', parseCmcHistorical(fx('cmc-historical.json')));
  storeTick(db, 'cmc', parseCmcLatest(fx('cmc-latest.json')), NOW);
  const f = buildFile(db, 'cmc', NOW, 'keyless');

  test('VI: value, 5 zone labels, the four points, source + Vietnam time, 30-day chart by default', () => {
    const h = BCFG.render(f, 'vi', M('vi'), { nowMs: NOW });
    assert.match(h, /<b class="fg-num"[^>]*>2<\/b><span class="fg-lbl"[^>]*>Cực kỳ sợ hãi<\/span>/);
    for (const l of ['Cực kỳ sợ hãi', 'Sợ hãi', 'Trung tính', 'Tham lam', 'Cực kỳ tham lam']) assert.ok(h.includes('>' + l + ' <em>'), l);
    assert.match(h, /Cập nhật 10:08 · 05\/12\/2026/);
    assert.match(h, /Nguồn: <a href="https:\/\/coinmarketcap\.com\/charts\/fear-and-greed-index\/"[^>]*>CoinMarketCap<\/a> · cùng chỉ số hiển thị trên Binance/);
    assert.match(h, /Hôm qua<small>04\/12\/2026<\/small><\/span><span class="fg-chip fg-z1">Cực kỳ sợ hãi<\/span><b[^>]*>3<\/b><i class="fg-d is-down"[^>]*>−1<\/i>/);
    assert.match(h, /Tháng trước<small>05\/11\/2026<\/small><\/span><span class="fg-chip fg-z2">Sợ hãi<\/span><b[^>]*>32<\/b><i class="fg-d is-down"[^>]*>−30<\/i>/);
    assert.match(h, /data-fg-range="30" aria-pressed="true"/);
    assert.ok(!h.includes('fg-stale'));
    assert.match(BCFG.render(f, 'vi', M('vi'), { nowMs: NOW + 3 * 3600e3 }), /fg-stale/);
  });
  test('EN + ranges: 7 points, 30 points, 1 year', () => {
    const h = BCFG.render(f, 'en', M('en'), { nowMs: NOW, range: '365' });
    assert.match(h, /Updated 10:08, 5 Dec 2026 <span class="fg-tz">\(UTC\+7\)<\/span>/);
    assert.match(h, /data-fg-range="365" aria-pressed="true"/);
    assert.equal(BCFG.rowsFor(f, '7').length, 7);
    assert.equal(BCFG.rowsFor(f, '30').length, 30);
    assert.equal(BCFG.rowsFor(f, '365').length, 366);
    assert.equal((BCFG.chart(f, 'en', M('en'), '7').match(/class="fg-dot/g) || []).length, 7);
  });
  test('alternative.me fallback is labelled as a different index', () => {
    const a = parseAlt(fx('alternative-me.json')), d2 = openDb(':memory:');
    storeDaily(d2, 'alternative.me', a.daily.slice(1)); storeTick(d2, 'alternative.me', a.now, NOW);
    const h = BCFG.render(buildFile(d2, 'alternative.me', NOW, 'public'), 'vi', M('vi'), { nowMs: NOW });
    assert.match(h, /Nguồn tạm thời: <a href="https:\/\/alternative\.me\/crypto\/fear-and-greed-index\/"/);
  });
});
