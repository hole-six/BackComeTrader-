// Live economic calendar job (server/integrations/hub-econ.mjs) + its VI dictionary (server/lib/econ-vi.mjs).
// Fixtures (server/test/fixtures/econ/) are real responses captured 2026-12-03 ~09:45 UTC from the VPS: the Forex Factory
// weekly XML (29 Nov – 5 Dec 2026) and Nasdaq economic events for date=2026-12-01/02/03/04 (descriptions blanked).
// No network here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';
import { viTitle, titleCountry } from '../lib/econ-vi.mjs';
import {
  parseFfXml, parseNasdaq, matchRows, num, unitOf, betterFlag, cleanVal, zonedMs, openDb, storeFf, storeNasdaq, eventsBetween,
  legacySnapshot, hotEvent, jobs, refresh, FF_THIS, FF_NEXT, NASDAQ_ECON, HOT_MS, EVERY_MS,
  FAST_MS, nextDelay, seriesHistory, buildHistory, nasdaqImpact, writeOutputs, impactOf, AHEAD_PER_RUN,
} from '../integrations/hub-econ.mjs';
import { category, direction, infoKey, frequency, publisher, classify, nasdaqCountry, COUNTRIES, REGIONS, CATS, INFO_RULES } from '../lib/econ-class.mjs';
import { INFO } from '../lib/econ-info.mjs';

const FX = new URL('./fixtures/econ/', import.meta.url);
const raw = (f) => readFileSync(new URL(f, FX));
const fxj = (f) => JSON.parse(raw(f).toString('utf8'));
const NOW = Date.UTC(2026, 11, 3, 9, 45);           // 2026-12-03 16:45 ICT, when the fixtures were captured
const silent = { info() {}, warn() {}, error() {} };

function loaded() {
  const db = openDb(':memory:'), dirty = new Set();
  storeFf(db, parseFfXml(raw('ff_thisweek.xml')), NOW, dirty);
  storeNasdaq(db, parseNasdaq(fxj('nasdaq-2026-12-01.json'), '2026-11-30'), '2026-11-30', NOW, dirty);
  storeNasdaq(db, parseNasdaq(fxj('nasdaq-2026-12-02.json'), '2026-12-01'), '2026-12-01', NOW, dirty);
  storeNasdaq(db, parseNasdaq(fxj('nasdaq-2026-12-04.json'), '2026-12-03'), '2026-12-03', NOW, dirty);
  return { db, dirty, ev: eventsBetween(db, Date.UTC(2026, 10, 29), Date.UTC(2026, 11, 6)) };
}
const find = (ev, ccy, title, day) => ev.find((e) => e.currency === ccy && e.title === title && (!day || e.time.startsWith(day)));

describe('parsers', () => {
  test('Forex Factory XML (windows-1252, UTC times)', () => {
    const list = parseFfXml(raw('ff_thisweek.xml'));
    assert.equal(list.length, 107);
    assert.deepEqual(list[0], { title: 'OPEC-JMMC Meetings', ccy: 'ALL', t: Date.UTC(2026, 10, 29, 10, 15), allDay: false, tentative: false, impact: 'med', forecast: '', previous: '' });
    const gdp = list.find((e) => e.ccy === 'AUD' && e.title === 'GDP q/q');
    assert.equal(gdp.t, Date.UTC(2026, 11, 2, 0, 30));
    assert.equal(gdp.impact, 'high');
    assert.deepEqual([gdp.forecast, gdp.previous], ['0.5%', '0.4%']);
    assert.equal(list.find((e) => e.title === '10-y Bond Auction').previous, '2.77');   // "2.77|3.2" → first figure
  });

  test('All Day / Tentative markers', () => {
    const xml = '<weeklyevents><event><title>Bank Holiday</title><country>JPY</country><date><![CDATA[12-07-2026]]></date><time><![CDATA[All Day]]></time><impact><![CDATA[Holiday]]></impact><forecast /><previous /></event>' +
      '<event><title>BOJ Policy Rate</title><country>JPY</country><date><![CDATA[12-08-2026]]></date><time><![CDATA[Tentative]]></time><impact><![CDATA[High]]></impact><forecast><![CDATA[0.75%]]></forecast><previous /></event></weeklyevents>';
    const [a, b] = parseFfXml(xml);
    assert.equal(a.allDay, true); assert.equal(a.impact, 'hol'); assert.equal(a.t, Date.UTC(2026, 11, 7));
    assert.equal(b.tentative, true); assert.equal(b.allDay, false); assert.equal(b.impact, 'high');
  });

  test('Nasdaq rows: every known country, US-Eastern wall clock → UTC, &nbsp; → empty, 24H → all day', () => {
    const rows = parseNasdaq(fxj('nasdaq-2026-12-02.json'), '2026-12-01');
    const by = (c) => rows.filter((r) => r.country === c);
    assert.deepEqual(by('in').map((r) => r.ccy).slice(0, 1), ['INR']);
    assert.ok(by('in').some((r) => r.title === 'HSBC India Manufacturing PMI'));
    for (const [c, ccy] of [['br', 'BRL'], ['kr', 'KRW'], ['za', 'ZAR'], ['ru', 'RUB'], ['hk', 'HKD'], ['eu', 'EUR'], ['de', 'EUR'], ['us', 'USD']]) {
      assert.ok(by(c).length > 0, c); assert.ok(by(c).every((r) => r.ccy === ccy), c);
    }
    assert.equal(parseNasdaq({ data: { rows: [{ gmt: '08:00', country: 'Atlantis', eventName: 'GDP', actual: '1', consensus: '', previous: '' }] } }, '2026-12-01').length, 0);
    const ism = rows.find((r) => r.title === 'ISM Manufacturing PMI');
    assert.equal(ism.t, Date.UTC(2026, 11, 1, 15, 0));     // 10:00 EST
    assert.deepEqual([ism.actual, ism.consensus, ism.previous], ['55.4', '55.0', '55.5']);
    assert.equal(rows.find((r) => r.title === 'FOMC Member Bowman Speaks').actual, '');
    assert.equal(parseNasdaq(fxj('nasdaq-2026-12-03.json'), '2026-12-02').length, 0);   // "No record found"
    const jp = parseNasdaq(fxj('nasdaq-2026-12-01.json'), '2026-11-30').find((r) => r.title === 'Construction Orders');
    assert.equal(jp.allDay, true);
  });

  test('zonedMs handles US daylight saving', () => {
    assert.equal(zonedMs('2026-07-01', 8, 30, 'America/New_York'), Date.UTC(2026, 6, 1, 12, 30));
    assert.equal(zonedMs('2026-12-04', 8, 30, 'America/New_York'), Date.UTC(2026, 11, 4, 13, 30));
  });

  test('values: num / unit / better-worse', () => {
    assert.equal(num('1,720K'), 1720); assert.equal(num('-0.3%'), -0.3); assert.equal(num('3.12|2.5'), 3.12); assert.equal(num(''), null); assert.equal(num('&nbsp;'), null);
    assert.equal(cleanVal('&nbsp;'), '');
    assert.equal(unitOf('', '7.44M'), 'M'); assert.equal(unitOf('55.4'), '');
    assert.equal(betterFlag('ISM Manufacturing PMI', '55.4', '55.0', '55.5'), 'better');
    assert.equal(betterFlag('Unemployment Claims', '200K', '192K', '189K'), 'worse');      // jobless: higher is worse
    assert.equal(betterFlag('Unemployment Rate', '2.4%', '2.4%', '2.4%'), 'same');
    assert.equal(betterFlag('Commodity Prices y/y', '8.1%', '', '12.5%'), 'worse');          // no forecast: vs previous
    assert.equal(betterFlag('ECB President Lagarde Speaks', '', '', ''), null);
    assert.equal(betterFlag('10-y Bond Auction', '2.80', '', '2.77'), null);
  });
});

describe('VI names (deterministic dictionary)', () => {
  test('common releases', () => {
    assert.equal(viTitle('Non-Farm Employment Change'), 'Bảng lương phi nông nghiệp (NFP)');
    assert.equal(viTitle('CPI m/m'), 'Chỉ số giá tiêu dùng (CPI) (tháng)');
    assert.equal(viTitle('Core CPI Flash Estimate y/y'), 'CPI lõi sơ bộ (năm)');
    assert.equal(viTitle('German Final Manufacturing PMI'), 'PMI sản xuất Đức chính thức');
    assert.equal(viTitle('Prelim GDP q/q'), 'Tổng sản phẩm quốc nội (GDP) sơ bộ (quý)');
    assert.equal(viTitle('Federal Funds Rate'), 'Quyết định lãi suất Fed');
    assert.equal(viTitle('Cash Rate'), 'Quyết định lãi suất RBA');
    assert.equal(viTitle('ISM Services PMI'), 'PMI dịch vụ ISM');
    assert.equal(viTitle('Unemployment Claims'), 'Đơn xin trợ cấp thất nghiệp lần đầu');
    assert.equal(viTitle('RatingDog Services PMI'), 'PMI dịch vụ RatingDog');
    assert.equal(viTitle('S&P Global Manufacturing & Services PMI'), null);
    assert.equal(viTitle('10-y Bond Auction'), 'Đấu giá trái phiếu 10 năm');
    assert.equal(viTitle('Fed Chair Powell Speaks'), 'Chủ tịch Fed Powell phát biểu');
    assert.equal(viTitle('German Buba President Nagel Speaks'), 'Chủ tịch Bundesbank Nagel phát biểu');
  });
  test('unknown names stay English (null)', () => {
    assert.equal(viTitle('Overseas Trade Index q/q'), null);
    assert.equal(viTitle('German Buba Vice President Buch Speaks'), null);
    assert.equal(viTitle(''), null);
  });
  test('EUR country from the title', () => {
    assert.equal(titleCountry('German Prelim CPI m/m'), 'de');
    assert.equal(titleCountry('Final Manufacturing PMI'), null);
  });
});

describe('merge: schedule + actuals', () => {
  test('actuals land on the schedule events (currency, time, title, forecast/previous)', () => {
    const { ev } = loaded();
    const ezCpi = find(ev, 'EUR', 'CPI Flash Estimate y/y');
    // inflation below the forecast is bad for the currency (currency-impact convention)
    assert.deepEqual([ezCpi.actual, ezCpi.forecast, ezCpi.previous, ezCpi.impact, ezCpi.src, ezCpi.better], ['3.7%', '3.8%', '4.0%', 'med', 'ff+nasdaq', 'worse']);
    assert.deepEqual([ezCpi.category, ezCpi.info, ezCpi.freq, ezCpi.org], ['inflation', 'cpi', 'm', 'Eurostat']);
    const core = find(ev, 'EUR', 'Core CPI Flash Estimate y/y');
    assert.equal(core.actual, '2.4%');                                // the y/y row (consensus 2.6%), not the m/m one
    const ism = find(ev, 'USD', 'ISM Manufacturing PMI');
    assert.deepEqual([ism.actual, ism.better, ism.title_vi], ['55.4', 'better', 'PMI sản xuất ISM']);
    const aud = find(ev, 'AUD', 'GDP q/q');
    assert.deepEqual([aud.actual, aud.impact, aud.time], ['0.3%', 'high', '2026-12-02T00:30:00.000Z']);
    const de = find(ev, 'EUR', 'German Final Manufacturing PMI');
    assert.deepEqual([de.country, de.actual], ['de', '55.1']);
    assert.equal(find(ev, 'USD', 'JOLTS Job Openings').unit, 'M');
  });

  test('Nasdaq-only rows: kept once, low impact inside the schedule weeks, ambiguous m/m+y/y twins dropped', () => {
    const { ev } = loaded();
    const ch = find(ev, 'CHF', 'Official Reserves Assets');
    assert.deepEqual([ch.src, ch.impact, ch.actual], ['nasdaq', 'low', '878.8B']);
    assert.equal(ev.filter((e) => e.currency === 'EUR' && e.title === 'CPI').length, 0);   // two Nasdaq "CPI" rows, both matched/ambiguous
    const ids = new Set(ev.map((e) => e.id)); assert.equal(ids.size, ev.length);
  });

  test('re-applying the same day is idempotent; a later "previous" becomes revised', () => {
    const { db } = loaded();
    const n = eventsBetween(db, 0, Date.UTC(2027, 0, 1)).length;
    storeNasdaq(db, parseNasdaq(fxj('nasdaq-2026-12-02.json'), '2026-12-01'), '2026-12-01', NOW + 1, new Set());
    assert.equal(eventsBetween(db, 0, Date.UTC(2027, 0, 1)).length, n);
    const list = parseFfXml(raw('ff_thisweek.xml'));
    list.find((e) => e.ccy === 'USD' && e.title === 'ISM Manufacturing PMI').previous = '55.6';
    storeFf(db, list, NOW + 2, new Set());
    const ism = eventsBetween(db, 0, Date.UTC(2027, 0, 1)).find((e) => e.title === 'ISM Manufacturing PMI');
    assert.deepEqual([ism.previous, ism.revised, ism.actual], ['55.5', '55.6', '55.4']);
  });

  test('a vanished schedule event without an actual is removed; one with an actual stays', () => {
    const { db } = loaded();
    const list = parseFfXml(raw('ff_thisweek.xml')).filter((e) => !(e.ccy === 'USD' && (e.title === 'ISM Services PMI' || e.title === 'ISM Manufacturing PMI')));
    const r = storeFf(db, list, NOW + 3, new Set());
    const ev = eventsBetween(db, 0, Date.UTC(2027, 0, 1));
    assert.equal(r.removed, 1);
    assert.ok(!find(ev, 'USD', 'ISM Services PMI'));
    assert.ok(find(ev, 'USD', 'ISM Manufacturing PMI'));
  });

  test('matchRows never pairs across currencies or EUR countries', () => {
    const ev = [{ id: 'a', ccy: 'EUR', country: 'de', title: 'German Final Services PMI', t: 0, forecast: '54.0', previous: '54.0' }];
    assert.equal(matchRows(ev, [{ ccy: 'EUR', country: 'fr', title: 'HCOB France Services PMI', t: 0, actual: '1', consensus: '54.0', previous: '54.0' }]).pairs.length, 0);
    assert.equal(matchRows(ev, [{ ccy: 'EUR', country: 'de', title: 'HCOB Germany Services PMI', t: 60_000, actual: '54.2', consensus: '54.0', previous: '52.5' }]).pairs.length, 1);
    // times 31 min apart: paired only when title, forecast and previous all agree
    const far = 31 * 60_000;
    assert.equal(matchRows(ev, [{ ccy: 'EUR', country: 'de', title: 'HCOB Germany Services PMI', t: far, actual: '54.2', consensus: '54.0', previous: '54.0' }]).pairs.length, 1);
    assert.equal(matchRows(ev, [{ ccy: 'EUR', country: 'de', title: 'HCOB Germany Services PMI', t: far, actual: '54.2', consensus: '54.0', previous: '52.5' }]).pairs.length, 0);
  });

  test('legacy snapshot shape (consumers: hub alerts, chart band, hub News, /tools tile)', () => {
    const { ev } = loaded();
    const vi = legacySnapshot(ev, 'vi', NOW), en = legacySnapshot(ev, 'en', NOW);
    const day = vi.data.days.find((d) => d.key === '2026-12-02');
    const gdp = day.rows.find((r) => r.cur === 'AUD' && r.imp === 'high');
    assert.deepEqual(gdp, { iso: '2026-12-02T07:30:00+07:00', time: '07:30', cur: 'AUD', flag: '🇦🇺', imp: 'high', name: 'Tổng sản phẩm quốc nội (GDP) (quý)', actual: '0.3%', forecast: '0.5%', previous: '0.4%', past: true, titleEn: 'GDP q/q', trend: 'down' });
    assert.ok(day.high >= 1);
    const egdp = en.data.days.find((d) => d.key === '2026-12-02').rows.find((r) => r.cur === 'AUD' && r.imp === 'high');
    assert.equal(egdp.iso, '2026-12-02T00:30:00+00:00'); assert.equal(egdp.name, 'GDP q/q');
    assert.ok(Date.parse(gdp.iso) === Date.parse(egdp.iso));
  });

  test('hot window: a high-impact release ±15 min without its actual', () => {
    const { db } = loaded();
    const chf = Date.UTC(2026, 11, 2, 7, 30);       // CHF CPI m/m, high, no actual in the fixtures
    assert.equal(hotEvent(db, chf - 10 * 60_000)?.title, 'CPI m/m');
    assert.equal(hotEvent(db, chf + 20 * 60_000), null);
    assert.equal(hotEvent(Object.assign(db), Date.UTC(2026, 10, 30, 1, 5)), null);   // BOJ Ueda speech never waits for an actual
  });
});

describe('job through HubData (fake network)', () => {
  function net() {
    const calls = [];
    let ffStatus = 200;
    const fetchImpl = async (url, opts = {}) => {
      calls.push({ url, headers: opts.headers || {} });
      if (url === FF_THIS) return ffStatus === 304 || opts.headers?.['if-none-match'] === 'W/"ff1"' ? new Response(null, { status: 304 }) : new Response(raw('ff_thisweek.xml'), { status: 200, headers: { etag: 'W/"ff1"', 'last-modified': 'Thu, 03 Dec 2026 08:42:18 GMT' } });
      if (url === FF_NEXT) return new Response('<html>404</html>', { status: 404 });
      if (url.startsWith(NASDAQ_ECON)) {
        const d = url.slice(NASDAQ_ECON.length);
        try { return new Response(raw(`nasdaq-${d}.json`), { status: 200, headers: { 'content-type': 'application/json' } }); } catch { return new Response(JSON.stringify({ data: null, status: { rCode: 200 } }), { status: 200 }); }
      }
      return new Response('nope', { status: 500 });
    };
    return { calls, fetchImpl, set304: () => { ffStatus = 304; } };
  }

  test('one run writes calendar.json, month archives, index and the legacy files; next run is conditional', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const n = net();
      let t = NOW;
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: n.fetchImpl, now: () => t, log: silent, jobs: [], extra: { pauseMs: 0, env: { ECON_DB_PATH: ':memory:' } } });
      const [job] = jobs();
      hub.jobs.set(job.key, { ...job, timer: null, running: false, fails: 0, last: null });
      const res = await hub.runJob('econ_calendar');
      assert.equal(res.ok, true, res.error);
      assert.match(res.info, /ff_this=107/);
      assert.match(res.info, /shift=1/);
      const cal = await hub.store.read('econ/calendar.json');
      assert.equal(cal.v, 1);
      assert.equal(cal.from, '2026-11-23'); assert.equal(cal.to, '2026-12-13');
      assert.ok(Date.parse(cal.generated) === NOW);
      const ism = cal.events.find((e) => e.currency === 'USD' && e.title === 'ISM Manufacturing PMI');
      assert.deepEqual([ism.actual, ism.better, ism.impact], ['55.4', 'better', 'high']);   // key US release: raised on output (feed says med)
      for (const e of cal.events) {
        assert.match(e.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
        assert.ok(['low', 'med', 'high', 'hol'].includes(e.impact));
        assert.equal(typeof e.title_vi, 'string');
      }
      const nov = await hub.store.read('econ/2026-11.json'), dec = await hub.store.read('econ/2026-12.json');
      assert.ok(nov.events.length > 0 && dec.events.length > 0);
      assert.deepEqual((await hub.store.read('econ/index.json')).months.map((m) => m.month), ['2026-11', '2026-12']);
      const vi = await hub.store.read('econ/econcal.vi.json');
      assert.ok(vi.data.days.length >= 5 && vi.data.days[0].rows[0].iso.endsWith('+07:00'));
      // US-Eastern 2026-12-03 is fetched as date=2026-12-04 (the observed one-day shift)
      assert.ok(n.calls.some((c) => c.url === NASDAQ_ECON + '2026-12-04'));
      assert.ok(n.calls.some((c) => c.url === FF_NEXT));
      // second run 6 min later: Forex Factory not due (10 min), Nasdaq again
      n.calls.length = 0; t = NOW + 6 * 60_000;
      assert.equal((await hub.runJob('econ_calendar')).ok, true);
      assert.ok(!n.calls.some((c) => c.url === FF_THIS));
      // 11 min later: conditional request → 304
      n.calls.length = 0; t = NOW + 17 * 60_000;
      const r3 = await hub.runJob('econ_calendar');
      const ff = n.calls.find((c) => c.url === FF_THIS);
      assert.equal(ff.headers['if-none-match'], 'W/"ff1"');
      assert.match(r3.info, /ff_this=304/);
      assert.equal((await hub.store.read('econ/calendar.json')).events.length, cal.events.length);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('cadence: 1 min while a high-impact release is near, else 5 min', async () => {
    const rt = { db: openDb(':memory:'), hot: null };
    const [job] = jobs();
    assert.equal(job.nextMs(), EVERY_MS);
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const n = net();
      const at = Date.UTC(2026, 11, 2, 7, 20);    // 10 min before CHF CPI (high)
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: n.fetchImpl, now: () => at, log: silent, extra: { pauseMs: 0, env: {} } });
      storeFf(rt.db, parseFfXml(raw('ff_thisweek.xml')), at, new Set());
      const info = await refresh(hub.ctx('econ_calendar'), rt);
      assert.match(info, /hot=CHF CPI m\/m/);
      assert.equal(rt.hot.title, 'CPI m/m');
      // a hot run asks Nasdaq only for that release's US-Eastern day
      assert.deepEqual(n.calls.filter((c) => c.url.startsWith(NASDAQ_ECON)).map((c) => c.url), [NASDAQ_ECON + '2026-12-03']);
      assert.equal(HOT_MS, 60_000);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('ECON_NASDAQ=off: schedule only', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const n = net();
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: n.fetchImpl, now: () => NOW, log: silent, extra: { pauseMs: 0, env: { ECON_NASDAQ: 'off', ECON_DB_PATH: ':memory:' } } });
      const info = await refresh(hub.ctx('econ_calendar'), { db: null, hot: null });
      assert.ok(!n.calls.some((c) => c.url.startsWith(NASDAQ_ECON)));
      assert.match(info, /ff_this=107/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('week ahead', () => {
  test('key US releases show as top importance, others keep the source rating', () => {
    assert.equal(impactOf('Crude Oil Inventories', 'us', 'low'), 'high');
    assert.equal(impactOf('Existing Home Sales', 'us', 'low'), 'high');
    assert.equal(impactOf('ADP Weekly Employment Change', 'us', 'low'), 'low');
    assert.equal(impactOf('Crude Oil Inventories', 'ca', 'low'), 'low');
    assert.equal(impactOf('Trade Balance', 'us', 'med'), 'med');
  });

  test('upcoming days are asked, a few per run, without marking them as filled', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const urls = [];
      const fetchImpl = async (url) => { urls.push(url); return url.startsWith(NASDAQ_ECON) ? new Response(JSON.stringify({ data: null, status: { rCode: 200 } }), { status: 200 }) : new Response('<html>404</html>', { status: 404 }); };
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl, now: () => NOW, log: silent, extra: { pauseMs: 0, env: {} } });
      const rt = { db: openDb(':memory:'), hot: null };
      await refresh(hub.ctx('econ_calendar'), rt);
      const asked = () => urls.filter((u) => u.startsWith(NASDAQ_ECON)).map((u) => u.slice(NASDAQ_ECON.length));
      // US-Eastern today is 2026-12-03, date query = ET date + 1: ET 4, 5, 6 Dec → date=5, 6, 7
      for (const d of ['2026-12-05', '2026-12-06', '2026-12-07']) assert.ok(asked().includes(d), d);
      assert.ok(!asked().includes('2026-12-08'));
      assert.equal(AHEAD_PER_RUN, 3);
      assert.equal(rt.db.prepare("SELECT COUNT(*) AS n FROM state WHERE k IN ('nqr:2026-12-04', 'nqx:2026-12-04')").get().n, 0);
      urls.length = 0;
      await refresh(hub.ctx('econ_calendar'), rt);   // next run: the following three days
      for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) assert.ok(asked().includes(d), d);
      assert.ok(!asked().includes('2026-12-05'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('classification tables (server/lib/econ-class.mjs)', () => {
  test('category: every title of the fixtures gets one of the 9 keys, the common releases the expected one', () => {
    const titles = new Set(parseFfXml(raw('ff_thisweek.xml')).map((e) => e.title));
    for (const f of ['nasdaq-2026-12-01.json', 'nasdaq-2026-12-02.json', 'nasdaq-2026-12-04.json']) for (const r of parseNasdaq(fxj(f), '2026-12-01')) titles.add(r.title);
    for (const t of titles) assert.ok(CATS.includes(category(t)), t);
    const want = {
      employment: ['Non-Farm Employment Change', 'Unemployment Rate', 'Unemployment Claims', 'ADP Non-Farm Employment Change', 'Average Hourly Earnings m/m', 'JOLTS Job Openings', 'Claimant Count Change', 'Employment Change', 'Challenger Job Cuts'],
      activity: ['GDP q/q', 'ISM Manufacturing PMI', 'Final Services PMI', 'Retail Sales m/m', 'Industrial Production m/m', 'Durable Goods Orders m/m', 'Building Permits', 'Crude Oil Inventories', 'Housing Starts', 'Factory Orders m/m', 'Durables Excluding Transport'],
      inflation: ['CPI m/m', 'Core CPI m/m', 'German Prelim CPI m/m', 'PPI m/m', 'Core PCE Price Index m/m', 'CPI Flash Estimate y/y', 'ISM Manufacturing Prices', 'Prelim UoM Inflation Expectations', 'Import Prices m/m'],
      credit: ['Consumer Credit m/m', 'M4 Money Supply m/m', 'Mortgage Approvals', 'Private Sector Credit m/m', 'BoE Consumer Credit', 'Monetary Base y/y'],
      cb: ['Federal Funds Rate', 'FOMC Statement', 'FOMC Meeting Minutes', 'Cash Rate', 'Official Bank Rate', 'BOJ Policy Rate', 'Main Refinancing Rate', 'ECB Press Conference', 'Fed Chair Powell Speaks', 'ECB President Lagarde Speaks', "Fed's Balance Sheet", 'Interest Rate Decision', 'Beige Book', 'German Buba President Nagel Speaks'],
      confidence: ['CB Consumer Confidence', 'Prelim UoM Consumer Sentiment', 'ZEW Economic Sentiment', 'Ifo Business Climate', 'GfK Consumer Climate', 'Tankan Manufacturing Index', 'Italian Business Confidence', 'KOF Economic Barometer', 'IBD/TIPP Economic Optimism'],
      balance: ['Trade Balance', 'Current Account', 'Federal Budget Balance', 'Goods Trade Balance', 'Current Account % of GDP', 'Federal Fiscal Deficit', 'Exports', 'Official Reserves Assets', 'TIC Long-Term Purchases'],
      bonds: ['10-y Bond Auction', '30-y Bond Auction', '3-Month Bill Auction', 'German 5-Year Bobl Auction', 'French 12-Month BTF Auction', 'Spanish 6-Month Letras Auction', '5-Year Treasury Gilt Auction'],
      other: ['Bank Holiday', 'OPEC Meetings', 'CFTC EUR speculative net positions', 'Spanish Parliamentary Election', 'President Trump Speaks', 'Treasury Sec Bessent Speaks'],
    };
    for (const [cat, list] of Object.entries(want)) for (const t of list) assert.equal(category(t), cat, t);
    assert.equal(category('Milk Auctions'), 'activity');        // plural "Auctions" of dairy, not a bond
    assert.equal(category('French Car Registration'), 'activity');
    assert.equal(infoKey('Italian Car Registration'), 'vehicle_sales');
    assert.equal(category('Foreign Exchange Flows'), 'balance');
  });

  test('direction table (good for the currency): higher is better for growth, jobs, inflation and rates; lower for jobless, deficits, debt', () => {
    for (const t of ['Unemployment Rate', 'Unemployment Claims', 'Initial Jobless Claims', 'Continuing Jobless Claims', 'Claimant Count Change', 'Challenger Job Cuts', 'Federal Fiscal Deficit', 'Gross Debt-to-GDP ratio', 'Spanish Unemployment Change']) assert.equal(direction(t), -1, t);
    for (const t of ['Non-Farm Employment Change', 'GDP q/q', 'Retail Sales m/m', 'ISM Manufacturing PMI', 'Trade Balance', 'Federal Budget Balance', 'Average Hourly Earnings m/m', 'Wage Price Index q/q', 'Commodity Prices y/y', 'GDT Price Index', 'Halifax HPI m/m', 'CB Consumer Confidence', 'Building Permits', 'Current Account',
      'CPI m/m', 'Core CPI y/y', 'German Prelim CPI m/m', 'PPI m/m', 'Core PCE Price Index m/m', 'HICP', 'Import Prices m/m', 'GDP Price Index q/q', 'ISM Manufacturing Prices', 'Unit Labor Costs q/q', 'Prelim UoM Inflation Expectations',
      'Federal Funds Rate', 'Cash Rate', 'Official Bank Rate', 'Main Refinancing Rate', 'BOJ Policy Rate', 'Interest Rate Decision']) assert.equal(direction(t), 1, t);
    for (const t of ['Fed Chair Powell Speaks', '10-y Bond Auction', 'Crude Oil Inventories', 'FOMC Statement', 'MPC Official Bank Rate Votes', 'CFTC EUR speculative net positions', 'Official Reserves Assets', 'Natural Gas Storage', "Fed's Balance Sheet"]) assert.equal(direction(t), 0, t);
    // betterFlag follows it: hotter inflation / a bigger hike = good for the currency (green); more jobless / wider deficit = red
    assert.equal(betterFlag('CPI m/m', '0.4%', '0.3%', '0.4%'), 'better');
    assert.equal(betterFlag('CPI m/m', '0.2%', '0.3%', '0.4%'), 'worse');
    assert.equal(betterFlag('PPI m/m', '0.5%', '0.2%', '0.1%'), 'better');
    assert.equal(betterFlag('Unemployment Rate', '4.3%', '4.1%', '4.1%'), 'worse');
    assert.equal(betterFlag('Unemployment Claims', '180K', '192K', '189K'), 'better');
    assert.equal(betterFlag('Federal Fiscal Deficit', '9,543.70B', '', '7,144.13B'), 'worse');
    assert.equal(betterFlag('Federal Funds Rate', '4.50%', '4.25%', '4.25%'), 'better');
    assert.equal(betterFlag('Federal Funds Rate', '4.00%', '4.25%', '4.25%'), 'worse');
    assert.equal(betterFlag('Non-Farm Employment Change', '250K', '180K', '150K'), 'better');
  });

  test('description key, frequency, publisher', () => {
    const k = (t) => infoKey(t);
    assert.deepEqual(['CPI m/m', 'Core CPI m/m', 'Non-Farm Employment Change', 'Unemployment Claims', 'Continuing Jobless Claims', 'GDP q/q', 'ISM Services PMI', 'Non-Manufacturing PMI', 'HSBC Manufacturing & Services PMI', 'Federal Funds Rate', 'FOMC Meeting Minutes', 'Fed Chair Powell Speaks', '10-y Bond Auction', '4-Week Bill Auction', 'Bank Holiday', 'Milk Auctions', 'Current Account % of GDP'].map(k),
      ['cpi', 'core_cpi', 'nfp', 'claims', 'cont_claims', 'gdp', 'pmi_svc', 'pmi_svc', 'pmi_comp', 'rate_decision', 'minutes', 'speech', 'bond_auction', 'bill_auction', 'holiday', 'dairy', 'current_account']);
    for (const [key] of INFO_RULES) { assert.ok(INFO[key], `text for ${key}`); assert.ok(INFO[key].vi.length > 40 && INFO[key].en.length > 40, key); }
    assert.deepEqual(['Unemployment Claims', 'CPI m/m', 'GDP q/q', 'CPI y/y', 'Federal Funds Rate', 'Fed Chair Powell Speaks', 'Redbook y/y', 'Tankan Manufacturing Index'].map((t) => frequency(t)), ['w', 'm', 'q', 'm', 'mt', '', 'w', 'q']);
    assert.equal(publisher('CPI m/m', 'us'), 'BLS');
    assert.equal(publisher('Non-Farm Employment Change', 'us'), 'BLS');
    assert.equal(publisher('Unemployment Claims', 'us'), 'U.S. Department of Labor');
    assert.equal(publisher('Advance GDP q/q', 'us'), 'BEA');
    assert.equal(publisher('ISM Manufacturing PMI', 'us'), 'ISM');
    assert.equal(publisher('German Final Manufacturing PMI', 'de'), 'HCOB / S&P Global');
    assert.equal(publisher('Manufacturing PMI', 'cn'), 'NBS');
    assert.equal(publisher('CPI q/q', 'au'), 'ABS');
    assert.equal(publisher('Cash Rate', 'au'), 'RBA');
    assert.equal(publisher('BoE Consumer Credit', 'gb'), 'Bank of England');
    assert.equal(publisher('BCB Focus Market Readout', 'br'), '');
    assert.equal(publisher('Fed Chair Powell Speaks', 'us'), '');
    assert.deepEqual(classify('Fed Chair Powell Speaks', 'us'), { cat: 'cb', speech: true, info: 'speech', freq: '', org: '', dir: 0 });
  });

  test('countries: Nasdaq spellings, regions, currencies', () => {
    assert.deepEqual(nasdaqCountry('Euro Zone'), { code: 'eu', ccy: 'EUR' });
    assert.deepEqual(nasdaqCountry('South Korea'), { code: 'kr', ccy: 'KRW' });
    assert.deepEqual(nasdaqCountry(' United Kingdom '), { code: 'gb', ccy: 'GBP' });
    assert.equal(nasdaqCountry('Atlantis'), null);
    for (const [code, c] of Object.entries(COUNTRIES)) { assert.ok(REGIONS.includes(c.region), code); assert.match(c.ccy, /^[A-Z]{3}$/); assert.ok(c.vi && c.en); }
    assert.equal(nasdaqImpact({ title: 'Bank Holiday', ccy: 'USD', country: 'us' }, true), 'hol');
    assert.equal(nasdaqImpact({ title: 'Official Reserves Assets', ccy: 'CHF', country: 'ch' }, true), 'low');
    assert.equal(nasdaqImpact({ title: 'HSBC India Manufacturing PMI', ccy: 'INR', country: 'in' }, true), 'med');
    assert.equal(nasdaqImpact({ title: 'CPI', ccy: 'INR', country: 'in' }, true), 'low');   // never "high" outside the majors
  });

  test('events carry category / info / freq / org / series key; other countries are kept; the legacy files stay majors-only', () => {
    const { ev } = loaded();
    const nfpLike = find(ev, 'USD', 'ISM Manufacturing PMI');
    assert.deepEqual([nfpLike.category, nfpLike.info, nfpLike.freq, nfpLike.org], ['activity', 'pmi_mfg', 'm', 'ISM']);
    assert.match(nfpLike.sk, /^s[0-9a-z]+$/);
    const lag = find(ev, 'EUR', 'ECB President Lagarde Speaks');
    assert.equal(lag?.speech ?? true, true);
    const india = ev.filter((e) => e.country === 'in');
    assert.ok(india.length > 0 && india.every((e) => e.currency === 'INR'));
    assert.ok(ev.some((e) => e.country === 'br') && ev.some((e) => e.country === 'za'));
    for (const e of ev) assert.ok(CATS.includes(e.category), e.title);
    const vi = legacySnapshot(ev, 'vi', NOW);
    assert.ok(vi.data.days.every((d) => d.rows.every((r) => ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY', 'All'].includes(r.cur))));
  });
});

describe('history (drawer: last releases)', () => {
  const D = 86_400_000, T0 = Date.UTC(2026, 11, 10, 13, 30);
  test('own releases first, then Nasdaq twins followed backwards by value', () => {
    const own = [{ t: T0, act: '', fc: '0.3%', pv: '0.2%' }];                 // the upcoming CPI m/m: previous 0.2%
    const raw = [
      { t: T0 - 30 * D, act: '0.2%', cons: '0.3%', pv: '0.4%' }, { t: T0 - 30 * D, act: '2.9%', cons: '3.0%', pv: '3.1%' },   // m/m + y/y twins
      { t: T0 - 61 * D, act: '0.4%', cons: '0.3%', pv: '0.1%' }, { t: T0 - 61 * D, act: '3.1%', cons: '3.0%', pv: '2.8%' },
      { t: T0 - 91 * D, act: '2.8%', cons: '2.8%', pv: '2.7%' }, { t: T0 - 91 * D, act: '0.1%', cons: '0.2%', pv: '0.3%' },
    ];
    const h = seriesHistory(own, raw, T0 - D);
    assert.deepEqual(h.map((r) => r.act), ['0.2%', '0.4%', '0.1%']);
    assert.deepEqual(h.map((r) => r.t), [T0 - 30 * D, T0 - 61 * D, T0 - 91 * D]);
    // a released own event comes first, and raw rows of the same release are not repeated
    const h2 = seriesHistory([{ t: T0, act: '0.5%', fc: '0.3%', pv: '0.2%' }], [...raw, { t: T0, act: '0.5%', cons: '0.3%', pv: '0.2%' }], T0 + D);
    assert.deepEqual(h2.map((r) => r.act), ['0.5%', '0.2%', '0.4%', '0.1%']);
    // twins that cannot be told apart stop the chain
    assert.deepEqual(seriesHistory(own, [{ t: T0 - 30 * D, act: '0.2%', cons: '', pv: '' }, { t: T0 - 30 * D, act: '0.2%', cons: '', pv: '' }], T0).map((r) => r.act), []);
    // single rows are taken as they are (revisions), at most 8
    const many = Array.from({ length: 12 }, (_, i) => ({ t: T0 - (i + 1) * 7 * D, act: String(200 + i) + 'K', cons: '', pv: '1K' }));
    assert.equal(seriesHistory([{ t: T0, act: '', fc: '', pv: '199K' }], many, T0).length, 8);
  });

  test('buildHistory over the fixtures: series of the calendar window, next release time', () => {
    const { db, ev } = loaded();
    const h = buildHistory(db, ev, NOW);
    const ism = find(ev, 'USD', 'ISM Manufacturing PMI');
    assert.deepEqual(h[ism.sk].h[0].slice(1), ['55.4', '55.0', '55.5']);
    const svc = find(ev, 'USD', 'ISM Services PMI');            // released after NOW: no history yet, next = its time
    assert.equal(h[svc.sk].n, svc.time);
    assert.ok(!Object.values(h).some((s) => !s.h.length && !s.n));
  });
});

describe('near-real-time around high-impact releases', () => {
  const at = Date.UTC(2026, 11, 2, 7, 28);                  // 2 min before CHF CPI m/m (high, no actual in the fixtures)
  test('cadence: 15 s within ±5 min, 1 min within ±15 min, else 5 min', () => {
    const hot = { t: Date.UTC(2026, 11, 2, 7, 30) };
    assert.equal(nextDelay(hot, at), FAST_MS);
    assert.equal(nextDelay(hot, hot.t + 5 * 60_000), FAST_MS);
    assert.equal(nextDelay(hot, hot.t + 6 * 60_000), HOT_MS);
    assert.equal(nextDelay(hot, hot.t - 12 * 60_000), HOT_MS);
    assert.equal(nextDelay(null, at), EVERY_MS);
    assert.equal(FAST_MS, 15_000);
  });

  test('a fast run: one Nasdaq date, no retries; nothing new → live.json only; 429 → back-off', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const calls = [];
      let status = 200, t = at;
      const fetchImpl = async (url) => {
        calls.push(url);
        if (url.startsWith(NASDAQ_ECON)) return status === 429 ? new Response('slow down', { status: 429 }) : new Response(JSON.stringify({ data: { rows: [] } }), { status: 200 });
        return new Response(null, { status: 304 });
      };
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl, now: () => t, log: silent, extra: { pauseMs: 0, env: {} } });
      const rt = { db: openDb(':memory:'), hot: null };
      storeFf(rt.db, parseFfXml(raw('ff_thisweek.xml')), at - 60_000, new Set());
      const { setState } = await import('../integrations/hub-econ.mjs');
      for (const k of ['ff_this', 'ff_next']) setState(rt.db, k, { at });          // schedule not due
      const ctx = hub.ctx('econ_calendar');
      let info = await refresh(ctx, rt);                                           // first run: full set
      assert.equal(rt.hot.title, 'CPI m/m');
      assert.equal(nextDelay(rt.hot, t), FAST_MS);
      assert.equal(calls.filter((u) => u.startsWith(NASDAQ_ECON)).length, 1);
      const live = await hub.store.read('econ/live.json');
      assert.equal(live.hot.fast, true);
      assert.ok(live.events.some((e) => e.id === rt.hot.id));
      assert.ok(await hub.store.read('econ/calendar.json'));
      t += 15_000;
      info = await refresh(ctx, rt);
      assert.match(info, /light/);                                                 // 15 s later, nothing new
      // Nasdaq says 429: one call only (no retries in a fast run), then a back-off that skips Nasdaq
      calls.length = 0; status = 429; t += 15_000;
      info = await refresh(ctx, rt);
      assert.equal(calls.filter((u) => u.startsWith(NASDAQ_ECON)).length, 1);
      calls.length = 0; t += 15_000;
      info = await refresh(ctx, rt);
      assert.match(info, /nasdaq backoff/);
      assert.equal(calls.filter((u) => u.startsWith(NASDAQ_ECON)).length, 0);
      status = 200; t += 5 * 60_000;
      info = await refresh(ctx, rt);
      assert.doesNotMatch(info, /backoff/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('a full run writes history.json for the drawer', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'econ-'));
    try {
      const hub = new HubData({ root: join(dir, 'data'), fetchImpl: async () => new Response('', { status: 500 }), now: () => NOW, log: silent, extra: {} });
      const { db } = loaded();
      await writeOutputs(hub.ctx('econ_calendar'), db, { now: NOW, dirty: new Set(), sources: {} });
      const hist = await hub.store.read('econ/history.json');
      const cal = await hub.store.read('econ/calendar.json');
      const ism = cal.events.find((e) => e.currency === 'USD' && e.title === 'ISM Manufacturing PMI');
      assert.equal(hist.series[ism.sk].h[0][1], '55.4');
      assert.ok(await hub.store.read('econ/live.json'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
