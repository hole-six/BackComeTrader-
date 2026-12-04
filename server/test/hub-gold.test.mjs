// Gold price hub job (server/integrations/hub-gold.mjs). Fixtures (server/test/fixtures/gold/) are real answers captured
// 2026-12-04 ~10:07 ICT from the VPS: PNJ current + one day of PNJ history, the BTMC price fragment, the Phú Quý and Mi Hồng
// boards, Vietcombank's rate XML and a Swissquote XAU/USD quote. sjc-synthetic.json is NOT captured (sjc.com.vn answers the
// VPS with a Cloudflare challenge): it follows the PriceService shape so the parser stays ready. No network here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';
import {
  parsePnj, parsePnjHistory, parseBtmc, parsePhuQuy, parseMiHong, parseSjc, parseVcb, vnTime, num, classify, tableRows,
  openDb, storeQuote, storeHistoryDay, prevClose, storeWorld, buildLatest, historyFile, worldFile, historyIndex, nextDelay,
  dueSlot, summaryText, runSummary, refresh, jobs, URLS, LUONG_OZ, BUSY_MS, QUIET_MS, BACKFILL_PER_RUN, kvGet, ictDay,
} from '../integrations/hub-gold.mjs';

const FX = new URL('./fixtures/gold/', import.meta.url);
const raw = (f) => readFileSync(new URL(f, FX), 'utf8');
const fxj = (f) => JSON.parse(raw(f));
const NOW = Date.UTC(2026, 11, 4, 3, 10);            // 2026-12-04 10:10 ICT, just after the capture
const silent = { info() {}, warn() {}, error() {} };
const ICT = 7 * 3600_000;
const at = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h, mi) - ICT; // ms of an ICT wall-clock time

describe('helpers', () => {
  test('vnTime reads the dealers\' ICT formats', () => {
    assert.equal(vnTime('04/12/2026 09:01:57'), at(2026, 12, 4, 9, 1) / 1000 + 57);
    assert.equal(vnTime('Giá vàng cập nhật lần cuối lúc 10:07 04/12/2026'), at(2026, 12, 4, 10, 7) / 1000);
    assert.equal(vnTime('nothing'), null);
  });
  test('num: thousands separators, trailing deltas, contact text', () => {
    assert.equal(num('13,500,000 ▲ 50,000, (0.37%)'), 13_500_000);
    assert.equal(num('133.700', { dotThousands: true }), 133_700);
    assert.equal(num('13150'), 13150);
    assert.equal(num('26,490.00'), 26490);
    assert.equal(num('Liên hệ'), null);
    assert.equal(num(''), null);
  });
  test('classify skips silver and coins, finds SJC bars, rings, jewellery', () => {
    assert.equal(classify('Bạc thỏi Phú Quý 999'), null);
    assert.equal(classify('ĐỒNG XU VRTL 0.1'), null);
    assert.deepEqual(classify('VÀNG MIẾNG SJC'), { kind: 'bar', slug: 'sjc' });
    assert.equal(classify('Nhẫn tròn Phú Quý 999.9').kind, 'ring');
    assert.equal(classify('Vàng 750 (18K)', '18K').kind, 'jewelry');
    assert.equal(classify('Vàng 375 (9K)', '9K').kind, 'jewelry');
    assert.equal(classify('Vàng nguyên liệu mua ngoài 99.99').kind, 'raw');
  });
  test('tableRows splits rows and cells', () => {
    assert.deepEqual(tableRows('<table><tr><td>A</td><td><b>1</b><br>x</td></tr><tr><th>B</th></tr></table>'), [['A', '1 x'], ['B']]);
  });
});

describe('parsers (units normalised to đồng per lượng)', () => {
  test('PNJ current: thousand đồng per chỉ × 10 000', () => {
    const r = parsePnj(fxj('pnj-00.json'));
    assert.equal(r.t, vnTime('04/12/2026 09:01:57'));
    const sjc = r.items.find((i) => i.id === 'pnj-sjc-hcm');
    assert.deepEqual([sjc.buy, sjc.sell, sjc.kind, sjc.region], [133_500_000, 137_500_000, 'bar', 'HCM']);
    const ring = r.items.find((i) => i.id === 'pnj-ring-hcm');
    assert.deepEqual([ring.buy, ring.sell, ring.kind], [129_000_000, 134_000_000, 'ring']);
    assert.equal(r.items.find((i) => i.id === 'pnj-vang-750-18k-hcm').sell, 99_750_000);
    assert.ok(!r.items.some((i) => i.code === 'RAW_9900'));
    assert.equal(r.items.find((i) => i.kind === 'raw').sell, null); // buy-only row
    assert.equal(r.items.length, 19);
  });
  test('PNJ history: thousand đồng per lượng, TPHCM + nữ trang + nguyên liệu, mapped by name / alias', () => {
    const cur = parsePnj(fxj('pnj-00.json'));
    const known = {}; for (const i of cur.items) { known['name:' + i.product] = i.id; known['code:' + i.code] = i.id; }
    const h = parsePnjHistory(fxj('pnj-hist-20261203.json'), known);
    assert.equal(h['pnj-sjc-hcm'].length, 6);
    assert.deepEqual(h['pnj-sjc-hcm'][0], [vnTime('03/12/2026 07:57:31'), 130_400_000, 134_900_000]);
    assert.deepEqual(h['pnj-sjc-hcm'].at(-1), [vnTime('03/12/2026 11:04:02'), 132_000_000, 136_000_000]);
    assert.deepEqual(h['pnj-ring-hcm'].at(-1).slice(1), [127_000_000, 132_000_000]);
    assert.equal(h['pnj-vang-nguyen-lieu-mua-ngoai-99-99-hcm'].at(-1)[2], null);
    assert.equal(Object.keys(h).length, 19);
  });
  test('BTMC: thousand đồng per chỉ, Hà Nội, coins skipped, "Liên hệ" = null', () => {
    const r = parseBtmc(raw('btmc.html'));
    assert.equal(r.t, vnTime('04/12/2026 09:09'));
    const by = Object.fromEntries(r.items.map((i) => [i.id, i]));
    assert.deepEqual([by['btmc-sjc-hn'].buy, by['btmc-sjc-hn'].sell], [131_500_000, 137_500_000]);
    assert.equal(by['btmc-nhan-tron-tron-bao-tin-minh-chau-999-9-hn'].kind, 'ring');
    assert.equal(by['btmc-vang-he-thong-999-9-hn'].sell, null);
    assert.ok(!r.items.some((i) => /xu/i.test(i.product)));
    assert.equal(r.items.length, 8);
  });
  test('Phú Quý: đồng per chỉ × 10, silver skipped', () => {
    const r = parsePhuQuy(raw('phuquy.html'));
    assert.equal(r.t, vnTime('10:07 04/12/2026'));
    const sjc = r.items.find((i) => i.id === 'phuquy-sjc-hn');
    assert.deepEqual([sjc.buy, sjc.sell], [131_700_000, 137_500_000]);
    assert.ok(!r.items.some((i) => /bạc/i.test(i.product)));
    assert.equal(r.items.length, 10);
  });
  test('Mi Hồng: đồng per chỉ × 10, per-row time, change text ignored', () => {
    const r = parseMiHong(raw('mihong.html'));
    assert.equal(r.t, vnTime('04/12/2026 08:36'));
    const sjc = r.items.find((i) => i.id === 'mihong-sjc-hcm');
    assert.deepEqual([sjc.buy, sjc.sell, sjc.region], [135_000_000, 136_500_000, 'HCM']);
    assert.equal(r.items.find((i) => i.id === 'mihong-950-hcm').sell, null);
    assert.equal(r.items.length, 10);
  });
  test('SJC PriceService shape (synthetic): branches → regions, silver skipped', () => {
    const r = parseSjc(fxj('sjc-synthetic.json'));
    assert.deepEqual(r.items.map((i) => i.id), ['sjc-sjc-hcm', 'sjc-vang-nhan-sjc-99-99-1-chi-2-chi-5-chi-hcm', 'sjc-sjc-hn']);
    assert.equal(r.items[0].sell, 137_500_000);
    assert.equal(r.items[1].kind, 'ring');
  });
  test('Vietcombank XML: USD buy / transfer / sell + M/D/YYYY time', () => {
    assert.deepEqual(parseVcb(raw('vcb.xml')), { buy: 26080, transfer: 26110, sell: 26490, t: at(2026, 12, 4, 9, 59) / 1000 + 53 });
    assert.equal(parseVcb('<ExrateList></ExrateList>'), null);
  });
});

describe('storage + derived values', () => {
  const it = (buy, sell, t = 1) => ({ id: 'pnj-sjc-hcm', brand: 'pnj', product: 'Vàng miếng SJC 999.9', kind: 'bar', purity: '999.9', region: 'HCM', buy, sell, t });
  test('ticks only on change, daily OHLC, previous-day close', () => {
    const db = openDb(':memory:');
    const d1 = at(2026, 12, 3, 9, 0), d2 = at(2026, 12, 4, 9, 0);
    storeQuote(db, it(130e6, 134e6, d1 / 1000), d1);
    storeQuote(db, it(130e6, 134e6, d1 / 1000), d1 + 300_000);                 // unchanged: no tick
    storeQuote(db, it(132e6, 136e6, d1 / 1000 + 3600), d1 + 3_600_000);
    storeQuote(db, it(131e6, 135e6, d1 / 1000 + 7200), d1 + 7_200_000);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM tick').get().n, 3);
    assert.deepEqual(historyFile(db, 'pnj-sjc-hcm').days, [['2026-12-03', 130e6, 132e6, 130e6, 131e6, 134e6, 136e6, 134e6, 135e6]]);
    storeQuote(db, it(133.5e6, 137.5e6, d2 / 1000), d2);
    assert.deepEqual(prevClose(db, 'pnj-sjc-hcm', '2026-12-04'), { buy: 131e6, sell: 135e6 });
    const L = buildLatest(db, { nowMs: d2, states: { pnj: { ok: true, at: d2 / 1000 } }, world: { usd: 3700, t: 1, src: 'swissquote' }, fx: { sell: 26490, buy: 26080, transfer: 26110 } });
    assert.deepEqual([L.hero.sjc.chgBuy, L.hero.sjc.chgSell, L.hero.sjc.src], [2.5e6, 2.5e6, 'pnj']);
    // world converted = XAU/USD × USD/VND (VCB sell) × 1.20565; spread = SJC sell − converted
    const vnd = Math.round(3700 * 26490 * LUONG_OZ);
    assert.equal(L.hero.world.vnd, vnd);
    assert.equal(L.hero.world.vndChi, Math.round(vnd / 10));
    assert.equal(L.hero.spread.sjc, 137.5e6 - vnd);
    assert.equal(L.hero.spread.sjcPct, +((137.5e6 - vnd) / vnd * 100).toFixed(2));
    assert.equal(L.brands[0].id, 'pnj');
    assert.equal(L.brands[0].items[0].chgSell, 2.5e6);
    assert.ok(L.sources.find((s) => s.id === 'doji' && !s.ok));
  });
  test('backfilled days never overwrite a day we hold', () => {
    const db = openDb(':memory:');
    const d = at(2026, 12, 3, 9, 0);
    storeQuote(db, it(1.3e8, 1.34e8, d / 1000), d);
    assert.equal(storeHistoryDay(db, 'pnj-sjc-hcm', '2026-12-03', [[d / 1000, 1, 2]]), false);
    assert.equal(storeHistoryDay(db, 'pnj-sjc-hcm', '2026-12-02', [[d / 1000 - 86400, 1.29e8, 1.33e8], [d / 1000 - 80000, 1.28e8, null]]), true);
    assert.deepEqual(historyFile(db, 'pnj-sjc-hcm').days[0], ['2026-12-02', 1.29e8, 1.29e8, 1.28e8, 1.28e8, 1.33e8, 1.33e8, 1.33e8, 1.33e8]);
  });
  test('world day OHLC + converted series', () => {
    const db = openDb(':memory:');
    storeWorld(db, '2026-12-04', 3700, 26490, 'swissquote'); storeWorld(db, '2026-12-04', 3710, null, 'swissquote'); storeWorld(db, '2026-12-04', 3695, 26500, 'swissquote');
    const f = worldFile(db);
    assert.deepEqual(f.days, [['2026-12-04', 3700, 3710, 3695, 3695, 26500, Math.round(3695 * 26500 * LUONG_OZ)]]);
    assert.equal(historyIndex(db, NOW).series.at(-1).id, 'world-xau');
  });
});

describe('cadence + summary', () => {
  test('5 min from 07:30 to 22:00 ICT, hourly (or until 07:30) otherwise', () => {
    assert.equal(nextDelay(at(2026, 12, 4, 10, 0)), BUSY_MS);
    assert.equal(nextDelay(at(2026, 12, 4, 7, 30)), BUSY_MS);
    assert.equal(nextDelay(at(2026, 12, 4, 22, 0)), QUIET_MS);
    assert.equal(nextDelay(at(2026, 12, 4, 7, 0)), 30 * 60_000);
    assert.equal(nextDelay(at(2026, 12, 4, 2, 0)), QUIET_MS);
  });
  test('slots 08:30 and 15:30 ICT, not after 3 h', () => {
    assert.equal(dueSlot(at(2026, 12, 4, 8, 29)), null);
    assert.equal(dueSlot(at(2026, 12, 4, 8, 31)).id, 'am');
    assert.equal(dueSlot(at(2026, 12, 4, 15, 30)).id, 'pm');
    assert.equal(dueSlot(at(2026, 12, 4, 19, 0)), null);
  });
  test('summary text is deterministic VI + EN', () => {
    const latest = { hero: { sjc: { buy: 133.5e6, sell: 137.5e6, chgSell: 500_000, srcName: 'PNJ' }, ring: { buy: 129e6, sell: 134e6, chgSell: 0, srcName: 'PNJ' }, world: { usd: 3699.74, chgPct: 0.26, vnd: 118.2e6 }, fx: { usdvnd: 26490 }, spread: { sjc: 19.3e6, sjcPct: 16.33 } } };
    const s = summaryText(latest, 'am', at(2026, 12, 4, 8, 30));
    assert.equal(s.vi.split('\n')[0], 'Giá vàng sáng 04/12/2026 (08:30)');
    assert.match(s.vi, /Vàng miếng SJC \(PNJ\): mua 133,5 – bán 137,5 triệu đồng\/lượng \(tăng 0,5 triệu so với hôm qua\)/);
    assert.match(s.vi, /Nhẫn trơn 9999 \(PNJ\): .*không đổi/);
    assert.match(s.vi, /Chênh lệch SJC so với thế giới: 19,3 triệu đồng\/lượng \(16,33%\)/);
    assert.match(s.en, /SJC gold bar \(PNJ\): buy 133.5 – sell 137.5 million VND\/tael \(up 0.5M vs yesterday\)/);
    assert.match(s.vi, /Giá tham khảo/);
    assert.deepEqual(summaryText(latest, 'am', at(2026, 12, 4, 8, 30)), s);
  });
});

// ---------------------------------------------------------------- full runs with a fake upstream
function fakeFetch(over = {}) {
  const calls = [];
  const body = (url) => {
    if (url in over) return over[url];
    if (url === URLS.pnj) return [200, raw('pnj-00.json')];
    if (url.startsWith(URLS.pnjHist)) return [200, url.endsWith('20261203') ? raw('pnj-hist-20261203.json') : '{"locations":[]}'];
    if (url === URLS.btmc) return [200, raw('btmc.html')];
    if (url === URLS.phuquy) return [200, raw('phuquy.html')];
    if (url === URLS.mihong) return [200, raw('mihong.html')];
    if (url === URLS.sjc) return [403, '<title>Just a moment...</title>'];
    if (url === URLS.vcb) return [200, raw('vcb.xml')];
    if (url === URLS.cnnd) return [200, raw('cnnd.json')];
    if (url === URLS.vne) return [200, raw('vnexpress.json')];
    if (url === URLS.dantri) return [200, raw('dantri.json')];
    if (url === URLS.btmh) return [200, raw('btmh.html')];
    if (url === URLS.ngoctham) return [200, raw('ngoctham.html')];
    if (url === URLS.sq) return [200, raw('sq-xau.json')];
    return [404, 'no'];
  };
  const f = async (url) => { calls.push(url); const [status, b] = body(url); return new Response(b, { status }); };
  f.calls = calls;
  return f;
}

describe('job runs', () => {
  test('refresh writes latest + history, keeps last-good data on failures, backfills gently', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gold-'));
    try {
      const fetchImpl = fakeFetch();
      let now = NOW;
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl, now: () => now, log: silent, extra: { env: { GOLD_DB_PATH: ':memory:' } } });
      const [prices] = jobs({ paceMs: 0 });
      hub.jobs.set(prices.key, { ...prices, timer: null, running: false, fails: 0, last: null });
      const r = await hub.runJob('gold_prices');
      assert.equal(r.ok, true, r.error);
      assert.match(r.info, /brands=8\/8 via=\[sjc<cnnd,doji<cnnd\] checks=5 world=swissquote/);
      const L = JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8'));
      assert.deepEqual(L.brands.map((b) => b.id), ['sjc', 'doji', 'pnj', 'btmc', 'btmh', 'phuquy', 'mihong', 'ngoctham']);
      // SJC's own site is Cloudflare-challenged: its published prices come from Tuổi Trẻ's gold board, labelled as such
      const sjcB = L.brands[0];
      assert.deepEqual([sjcB.via, sjcB.viaUrl, sjcB.ok], ['Tuổi Trẻ', 'https://tuoitre.vn/gia-vang-hom-nay.html', true]);
      assert.match(L.sources.find((x) => x.id === 'sjc').note, /^direct: HTTP 403/);
      assert.deepEqual([L.hero.sjc.src, L.hero.sjc.srcName, L.hero.sjc.via, L.hero.sjc.id, L.hero.sjc.sell], ['sjc', 'SJC', 'Tuổi Trẻ', 'sjc-sjc-hcm', 137_500_000]);
      assert.equal(L.brands[1].items.find((i) => i.id === 'doji-nhan-tron-9999-hung-thinh-vuong-vn').sell, 136_200_000);
      assert.equal(L.brands.find((b) => b.id === 'btmh').via, null);
      assert.equal(L.brands.find((b) => b.id === 'ngoctham').items.find((i) => i.id === 'ngoctham-sjc-hcm').sell, 136_000_000);
      assert.deepEqual(L.checks.mismatches, []);
      assert.equal(L.hero.ring.id, 'pnj-ring-hcm');
      assert.equal(L.hero.fx.usdvnd, 26490);
      assert.ok(Math.abs(L.hero.world.usd - 3703.045) < 0.01);
      assert.equal(L.hero.world.vnd, Math.round(L.hero.world.usd * 26490 * LUONG_OZ));
      // backfill: BACKFILL_PER_RUN days, 2026-12-03 has data → yesterday's close gives today's change
      assert.equal(fetchImpl.calls.filter((u) => u.startsWith(URLS.pnjHist)).length, BACKFILL_PER_RUN);
      assert.equal(L.brands[2].items.find((i) => i.id === 'pnj-sjc-hcm').chgSell, 137_500_000 - 136_000_000);
      assert.equal(fetchImpl.calls.filter((u) => u === URLS.cnnd).length, 1); // one shared fetch for SJC, DOJI and the checks
      const h = JSON.parse(readFileSync(join(dir, 'data/gold/history/pnj-sjc-hcm.json'), 'utf8'));
      assert.deepEqual(h.days.map((d) => d[0]), ['2026-12-03', '2026-12-04']);
      const idx = JSON.parse(readFileSync(join(dir, 'data/gold/history/index.json'), 'utf8'));
      assert.ok(idx.series.some((s) => s.id === 'world-xau'));
      // second run 5 min later: PNJ down, SJC not retried (6 h), VCB not re-asked (30 min), last-good PNJ kept as stale
      const f2 = fakeFetch({ [URLS.pnj]: [500, 'down'] });
      hub.fetchImpl = f2; now += BUSY_MS;
      const r2 = await hub.runJob('gold_prices');
      assert.equal(r2.ok, true, r2.error);
      assert.ok(!f2.calls.includes(URLS.sjc));
      assert.ok(!f2.calls.includes(URLS.vcb));
      const L2 = JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8'));
      const pnj = L2.brands.find((b) => b.id === 'pnj');
      assert.deepEqual([pnj.ok, pnj.stale, pnj.items.length], [false, true, 19]);
      assert.equal(L2.hero.sjc.sell, 137_500_000);
      // every source down → the run fails (scheduler backs off), files stay
      hub.fetchImpl = async () => new Response('x', { status: 503 }); now += BUSY_MS;
      const r3 = await hub.runJob('gold_prices');
      assert.equal(r3.ok, false);
      assert.equal(JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8')).updated, L2.updated);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('summary: written once per slot, posted to the admin chats and the gold group', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gold-'));
    try {
      const sent = { admin: [], group: [] };
      let now = at(2026, 12, 4, 8, 25);
      const extra = {
        env: { GOLD_DB_PATH: ':memory:', TELEGRAM_GOLD_CHAT_ID: '-1001234567890' },
        notifier: { admin: (t) => sent.admin.push(t) },
        telegram: { configured: true, send: async (t, chat) => { sent.group.push([chat, t]); return 1; } },
      };
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: fakeFetch(), now: () => now, log: silent, extra });
      for (const j of jobs({ paceMs: 0 })) hub.jobs.set(j.key, { ...j, timer: null, running: false, fails: 0, last: null });
      assert.equal((await hub.runJob('gold_prices')).ok, true);
      assert.equal((await hub.runJob('gold_summary')).info, 'no slot due');
      now = at(2026, 12, 4, 8, 30) + 45_000;
      const r = await hub.runJob('gold_summary');
      assert.equal(r.ok, true, r.error);
      assert.match(r.info, /2026-12-04 am written, sent=\[admin,gold-group\]/);
      assert.equal(sent.admin.length, 1);
      assert.equal(sent.group[0][0], '-1001234567890');
      assert.match(sent.admin[0], /^Giá vàng sáng 04\/12\/2026 \(08:30\)/);
      const L = JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8'));
      assert.equal(L.summary.slot, 'am');
      assert.equal(JSON.parse(readFileSync(join(dir, 'data/gold/summary.json'), 'utf8')).day, '2026-12-04');
      now += 5 * 60_000;
      assert.match((await hub.runJob('gold_summary')).info, /already done/);
      assert.equal(sent.admin.length, 1);
      // the next price run keeps the summary in latest.json
      now += 60_000;
      assert.equal((await hub.runJob('gold_prices')).ok, true);
      assert.equal(JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8')).summary.slot, 'am');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('summary refuses stale prices', async () => {
    const reads = { 'gold/latest.json': { updated: at(2026, 12, 4, 5, 0) / 1000, hero: { sjc: { buy: 1, sell: 2 } } } };
    const ctx = { now: () => at(2026, 12, 4, 8, 31), read: async (k) => reads[k], write: async () => {}, log: silent, env: {}, store: { root: '/x/data' } };
    await assert.rejects(runSummary(ctx, { dbPath: ':memory:' }), /older than 2 h/);
    assert.equal(ictDay(at(2026, 12, 4, 0, 30)), '2026-12-04');
    assert.equal(kvGet(openDb(':memory:'), 'none', 7), 7);
  });
});

describe('gold Telegram button setting', () => {
  test('GET /api/public/gold-config serves the admin setting "gold"; only https://t.me/ links are accepted', async () => {
    const { startApp, linkFrom, ORIGIN } = await import('./helpers.mjs');
    const t = await startApp({ google: false });
    try {
      const pub = await t.client().get('/api/public/gold-config');
      assert.equal(pub.status, 200);
      assert.equal(pub.body.data.telegram_url, 'https://t.me/backcomtrader16666');
      await t.client().post('/api/auth/register', { name: 'admin', email: 'admin@example.com', password: 'Secret123' });
      await t.client().get(linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=').replace(ORIGIN, ''));
      const admin = t.client();
      assert.equal((await admin.post('/api/auth/login', { email: 'admin@example.com', password: 'Secret123' })).status, 200);
      for (const bad of ['javascript:alert(1)', 'http://t.me/x', 'https://evil.example/t.me/x', ''])
        assert.equal((await admin.req('PUT', '/api/admin/settings', { json: { key: 'gold', value: { telegram_url: bad } } })).status, 422, bad);
      const ok = await admin.req('PUT', '/api/admin/settings', { json: { key: 'gold', value: { telegram_url: 'https://t.me/+GoldGroup_1' } } });
      assert.equal(ok.status, 200, JSON.stringify(ok.body));
      assert.equal((await t.client().get('/api/public/gold-config')).body.data.telegram_url, 'https://t.me/+GoldGroup_1');
      assert.ok((await admin.get('/api/admin/settings')).body.data.some((s) => s.key === 'gold'));
    } finally { await t.close(); }
  });
});

describe('gold-telegram-setup.mjs', () => {
  test('setEnvKey sets, replaces and removes TELEGRAM_GOLD_CHAT_ID, keeping other lines', async () => {
    const { setEnvKey, KEY } = await import('../gold-telegram-setup.mjs');
    const a = setEnvKey('# keys\nTELEGRAM_BOT_TOKEN=x\n', KEY, '-1001234567890');
    assert.equal(a, '# keys\nTELEGRAM_BOT_TOKEN=x\nTELEGRAM_GOLD_CHAT_ID=-1001234567890\n');
    assert.equal(setEnvKey(a, KEY, '-100999'), '# keys\nTELEGRAM_BOT_TOKEN=x\nTELEGRAM_GOLD_CHAT_ID=-100999\n');
    assert.equal(setEnvKey(a, KEY, null), '# keys\nTELEGRAM_BOT_TOKEN=x\n');
  });
});

// Republished feeds captured 2026-12-04 ~11:17 ICT from the VPS: Tuổi Trẻ's gold widget JSON (eth.cnnd.vn), VnExpress's
// (gw.vnexpress.net), Dân Trí's (webapi.dantri.com.vn), plus trimmed copies of the Bảo Tín Mạnh Hải and Ngọc Thẩm boards.
describe('SJC / DOJI / BTMH / Ngọc Thẩm sources', async () => {
  const g = await import('../integrations/hub-gold.mjs');
  test('Tuổi Trẻ feed: SJC company prices by zone, DOJI, BTMH; zone suffix stripped, per-lượng đồng', () => {
    const c = g.parseCnnd(fxj('cnnd.json'));
    assert.deepEqual(Object.keys(c).sort(), ['btmc', 'btmh', 'doji', 'pnj', 'sjc']);
    assert.equal(c.sjc.t, vnTime('04/12/2026 09:18'));
    const sjc = Object.fromEntries(c.sjc.items.map((i) => [i.id, i]));
    assert.deepEqual([sjc['sjc-sjc-hcm'].buy, sjc['sjc-sjc-hcm'].sell, sjc['sjc-sjc-hcm'].product], [133_500_000, 137_500_000, 'Vàng SJC 1L, 10L, 1KG']);
    assert.equal(sjc['sjc-sjc-mb'].regionName, 'Miền Bắc');
    assert.equal(sjc['sjc-vang-sjc-5-chi-hcm'].sell, 137_520_000);
    assert.equal(sjc['sjc-vang-nhan-sjc-99-99-1-chi-2-chi-5-chi-hcm'].kind, 'ring');
    assert.deepEqual(c.doji.items.map((i) => i.id), ['doji-sjc-vn', 'doji-kim-tt-avpl-vn', 'doji-nhan-tron-9999-hung-thinh-vuong-vn', 'doji-nu-trang-9999-vn', 'doji-nu-trang-999-vn', 'doji-nu-trang-99-vn']);
    assert.equal(c.doji.items[1].product, 'Kim TT/AVPL');
    assert.ok(!c.btmh.items.some((i) => /tiểu kim cát/i.test(i.product))); // a 1-chỉ product listed per piece
  });
  test('VnExpress feed: SJC company prices, thousand đồng per lượng, daily', () => {
    const v = g.parseVne(fxj('vnexpress.json'));
    assert.equal(v.t, vnTime('04/12/2026'));
    assert.deepEqual(v.items.find((i) => i.id === 'sjc-sjc-hcm').sell, 137_500_000);
    assert.equal(v.items.find((i) => i.id === 'sjc-nu-trang-99-hcm').buy, 128_446_000);
  });
  test('Dân Trí feed: one source, UTC time', () => {
    const d = g.parseDantri(fxj('dantri.json'), 'doji');
    assert.equal(d.t, Date.UTC(2026, 11, 3, 13, 59, 55) / 1000 | 0);
    assert.equal(d.items.find((i) => i.id === 'doji-sjc-vn').sell, 136_000_000);
    assert.deepEqual(g.parseDantri([], 'doji'), { t: null, items: [] });
  });
  test('Bảo Tín Mạnh Hải board: thousand đồng per chỉ, silver skipped, purity kept', () => {
    const b = g.parseBtmh(raw('btmh.html'));
    assert.equal(b.t, vnTime('2026-12-04 10:32:53'));
    const sjc = b.items.find((i) => i.id === 'btmh-sjc-hn');
    assert.deepEqual([sjc.buy, sjc.sell, sjc.purity], [133_500_000, 137_500_000, '99.99']);
    assert.equal(b.items.find((i) => i.id === 'btmh-kim-gia-bao-24k-hn').sell, 136_200_000);
    assert.ok(!b.items.some((i) => /bạc|ngân/i.test(i.product)));
    assert.equal(b.items.length, 8);
  });
  test('Ngọc Thẩm board: đồng per chỉ, AM/PM time', () => {
    const n = g.parseNgocTham(raw('ngoctham.html'));
    assert.equal(n.t, vnTime('04/12/2026 10:32'));
    assert.equal(vnTime('04/12/2026 02:05 PM'), vnTime('04/12/2026 14:05'));
    assert.deepEqual(n.items.map((i) => [i.id, i.sell]).at(-1), ['ngoctham-sjc-hcm', 136_000_000]);
    assert.equal(n.items[0].kind, 'ring');
  });
  test('cross-check: same price from two sources > 1% apart (ids matched without the region), copies hours apart skipped', () => {
    const a = [{ id: 'btmh-sjc-hn', sell: 137_500_000 }, { id: 'btmh-x-hn', sell: 100 }];
    const b = [{ id: 'btmh-sjc-vn', sell: 135_000_000 }, { id: 'btmh-x-vn', sell: 100.5 }];
    assert.deepEqual(g.crossCheck([{ a: 'BTMH', b: 'BTMH·Tuổi Trẻ', itemsA: a, itemsB: b }]), [{ id: 'btmh-sjc-hn', a: 'BTMH', b: 'BTMH·Tuổi Trẻ', av: 137_500_000, bv: 135_000_000, diffPct: 1.85 }]);
    assert.deepEqual(g.crossCheck([{ a: 'x', b: 'y', itemsA: a, itemsB: b, tA: 0 + 1, tB: 3 * 3600 + 2 }]), []);
  });
  test('fallbacks: Tuổi Trẻ down → SJC from VnExpress, DOJI from Dân Trí; a stale copy is refused; mismatches logged', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gold-'));
    try {
      const warns = [];
      const log = { info() {}, error() {}, warn: (m) => warns.push(String(m)) };
      const fetchImpl = fakeFetch({ [URLS.cnnd]: [503, 'down'], [URLS.btmh]: [200, raw('btmh.html').replace(/13\.750/g, '13.950')] });
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl, now: () => NOW, log, extra: { env: { GOLD_DB_PATH: ':memory:' } } });
      const [prices] = jobs({ paceMs: 0 });
      hub.jobs.set(prices.key, { ...prices, timer: null, running: false, fails: 0, last: null });
      const r = await hub.runJob('gold_prices');
      assert.equal(r.ok, true, r.error);
      assert.match(r.info, /via=\[sjc<vne,doji<dantri\]/);
      const L = JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8'));
      assert.deepEqual([L.brands[0].via, L.brands[1].via], ['VnExpress', 'Dân Trí']);
      assert.equal(L.hero.sjc.via, 'VnExpress');
      // a fresh BTMH board vs no Tuổi Trẻ copy: no check; then Dân Trí 3 days old is refused
      const later = Date.UTC(2026, 11, 6, 3, 0);
      const hub2 = new HubData({ root: join(dir, 'data2'), fetchImpl: fakeFetch({ [URLS.cnnd]: [503, 'down'] }), now: () => later, log, extra: { env: { GOLD_DB_PATH: ':memory:' } } });
      const [p2] = jobs({ paceMs: 0 });
      hub2.jobs.set(p2.key, { ...p2, timer: null, running: false, fails: 0, last: null });
      const r2 = await hub2.runJob('gold_prices');
      const L2 = JSON.parse(readFileSync(join(dir, 'data2/gold/latest.json'), 'utf8'));
      assert.equal(L2.sources.find((x) => x.id === 'doji').ok, false, r2.info);
      assert.match(L2.sources.find((x) => x.id === 'doji').error, /dantri: stale/);
      // mismatch: BTMH board says 139.5 M for SJC bars while Tuổi Trẻ's copy says 137.5 M
      const f3 = fakeFetch({ [URLS.btmh]: [200, raw('btmh.html').replace(/13\.750/g, '13.950')] });
      const hub3 = new HubData({ root: join(dir, 'data3'), fetchImpl: f3, now: () => NOW, log, extra: { env: { GOLD_DB_PATH: ':memory:' } } });
      const [p3] = jobs({ paceMs: 0 });
      hub3.jobs.set(p3.key, { ...p3, timer: null, running: false, fails: 0, last: null });
      const r3 = await hub3.runJob('gold_prices');
      assert.match(r3.info, /MISMATCH=1/);
      assert.ok(warns.some((w) => /gold cross-check: btmh-sjc-hn sell Bảo Tín Mạnh Hải=139500000 vs Bảo Tín Mạnh Hải·Tuổi Trẻ=137500000 \(1\.45% apart\)/.test(w)), warns.join('\n'));
      assert.equal(JSON.parse(readFileSync(join(dir, 'data3/gold/latest.json'), 'utf8')).checks.mismatches[0].id, 'btmh-sjc-hn');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('SJC history from VnExpress', () => {
  test('30-day chart fills earlier days of the SJC company series → yesterday-based change for the hero', async () => {
    const g = await import('../integrations/hub-gold.mjs');
    const h = g.vneHistory(fxj('vnexpress.json'), '2026-12-04');
    assert.deepEqual(h['sjc-sjc-hcm'][0], ['2026-12-03', 132_000_000, 136_000_000]);
    assert.ok(!h['sjc-sjc-hcm'].some((d) => d[0] === '2026-12-04'));
    const dir = mkdtempSync(join(tmpdir(), 'gold-'));
    try {
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: fakeFetch(), now: () => NOW, log: silent, extra: { env: { GOLD_DB_PATH: ':memory:' } } });
      const [p] = jobs({ paceMs: 0 });
      hub.jobs.set(p.key, { ...p, timer: null, running: false, fails: 0, last: null });
      assert.equal((await hub.runJob('gold_prices')).ok, true);
      const L = JSON.parse(readFileSync(join(dir, 'data/gold/latest.json'), 'utf8'));
      assert.equal(L.hero.sjc.chgSell, 1_500_000);
      const f = JSON.parse(readFileSync(join(dir, 'data/gold/history/sjc-sjc-hcm.json'), 'utf8'));
      assert.ok(f.days.length >= 20, String(f.days.length));
      assert.equal(f.days.at(-1)[0], '2026-12-04');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
