// Chart hub News jobs (server/integrations/hub-news.mjs): RSS/RDF/Atom parser, topic rules shared with the page, feed
// merge caps, Nasdaq earnings mapping (ET/DST), Kalshi mapping + fallback, and the jobs run through HubData with a fake
// fetch. Fixtures (server/test/fixtures/hub-news/) are trimmed real responses captured 2026-12-03; no network here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData, loadCore } from '../lib/hub-runtime.mjs';
import {
  FEEDS, jobs, parseFeed, parseDate, decodeEntities, cleanText, toItem, topicFor, mergeItems, buildFeed,
  parseMoney, etTs, etDay, nasdaqRow, buildEarnings, NASDAQ, kalshiEvent, kalshiRow, buildKalshi, KALSHI_SEARCH, status, TIERS,
} from '../integrations/hub-news.mjs';

const FX = new URL('./fixtures/hub-news/', import.meta.url);
const fx = (f) => readFileSync(new URL(f, FX), 'utf8');
const fxj = (f) => JSON.parse(fx(f));
const NOW = Date.UTC(2026, 11, 3, 4, 30);           // 2026-12-03 11:30 ICT, just after the fixtures were captured
const S = (iso) => Date.parse(iso) / 1000;
const core = loadCore('hub-news.js');
const silent = { info() {}, warn() {}, error() {} };

/** Minimal job ctx: routes URL → body (string | object | Error), collects writes. */
function fakeCtx(routes, files = {}) {
  const calls = [];
  return {
    calls, files, now: () => NOW,
    async get(url, opts = {}) { calls.push({ url, opts }); const r = typeof routes === 'function' ? routes(url) : routes[url]; if (r instanceof Error) throw r; if (r === undefined) throw new Error(`HTTP 404 ${url}`); return r; },
    async write(rel, obj) { files[rel] = JSON.parse(JSON.stringify(obj)); },
    async read(rel, d) { return files[rel] ?? d; },
  };
}

describe('feed parser', () => {
  test('RSS 2.0 from a VN outlet: CDATA titles, 2-digit year, +07:00, no descriptions', () => {
    const rows = parseFeed(fx('cafef.rss.xml'));
    assert.equal(rows.length, 5);
    assert.deepEqual(rows[0], { title: 'Một cổ phiếu ngân hàng tăng bốc hơn 40% sau 7 phiên, chuyện gì đây?', link: 'https://cafef.vn/mot-co-phieu-ngan-hang-tang-boc-hon-40-sau-7-phien-chuyen-gi-day-188261203105933242.chn', ts: S('2026-12-03T04:04:00Z') });
    for (const r of rows) { assert.ok(!/<|CDATA|&[a-z]+;/i.test(r.title)); assert.match(r.link, /^https:\/\/cafef\.vn\//); assert.ok(Number.isInteger(r.ts)); }
  });

  test('RSS 2.0 (CNBC): &apos; decoded, GMT dates', () => {
    const rows = parseFeed(fx('cnbc.rss.xml'));
    assert.equal(rows.length, 5);
    assert.equal(rows[0].title, "'I did not believe Megaspeed was diverting chips to China,' Jensen Huang says ahead of public hearing");
    assert.equal(rows[0].ts, S('2026-12-03T03:51:36Z'));
    assert.equal(rows[0].link, 'https://www.cnbc.com/2026/12/03/jensen-huang-nvidia-congress-testimony.html');
  });

  test('Atom (YouTube channel): entry titles only, canonical youtu.be links (the page dedupes on URL minus query)', () => {
    const rows = parseFeed(fx('youtube-bloombergtv.atom.xml'));
    assert.equal(rows.length, 4);
    assert.deepEqual(rows[0], { title: 'Huang Makes Surprise Visit to GTC Between Testimonies', link: 'https://youtu.be/e4mSt5RGdLY', ts: S('2026-12-03T00:04:59Z') });
    assert.equal(new Set(rows.map((r) => r.link)).size, 4);
  });

  test('edge cases: US-style local dates with tz, CDATA links, double-encoded entities, GMT+7, RDF dc:date, relative + bad links', () => {
    const xml = `<rss><channel><title>x</title>
      <item><title><![CDATA[Chứng khoán 3-12: VN-Index]]></title><link><![CDATA[https://tuoitre.vn/a-1.htm]]></link><pubDate>12/3/2026 9:41:00 AM</pubDate></item>
      <item><title><![CDATA[VHM rơi về s&#225;t gi&#225; s&#224;n &amp;amp; <b>VIC</b>]]></title><link>https://vietnambiz.vn/b.htm?utm=1&amp;x=2</link><pubDate><![CDATA[Thu, 03 Dec 2026 10:52:30 GMT+7]]></pubDate></item>
      <item><title>Relative</title><link>/news/c.htm</link><pubDate>Wed, 02 Dec 2026 13:15:00 -0500</pubDate></item>
      <item><title>Script</title><link>javascript:alert(1)</link><pubDate>Wed, 02 Dec 2026 13:15:00 -0500</pubDate></item>
      <item><title>No date</title><link>https://x.test/d</link></item>
    </channel></rss>
    <rdf:RDF><item rdf:about="https://www.bis.org/s1"><title>Speech &ndash; policy</title><link>https://www.bis.org/s1</link><dc:title>dup</dc:title><dc:date>2026-12-01T00:00:00Z</dc:date></item></rdf:RDF>`;
    const rows = parseFeed(xml, { tz: '+07:00', base: 'https://example.vn/rss/feed.rss' });
    assert.equal(rows[0].ts, S('2026-12-03T02:41:00Z'));                     // 09:41 ICT
    assert.equal(rows[0].link, 'https://tuoitre.vn/a-1.htm');
    assert.equal(rows[1].title, 'VHM rơi về sát giá sàn & VIC');
    assert.equal(rows[1].link, 'https://vietnambiz.vn/b.htm?utm=1&x=2');
    assert.equal(rows[1].ts, S('2026-12-03T03:52:30Z'));
    assert.equal(rows[2].link, 'https://example.vn/news/c.htm');
    assert.equal(rows[5].title, 'Speech – policy');
    assert.equal(rows[5].ts, S('2026-12-01T00:00:00Z'));
    const feed = { source: 'T', tier: 'news', topic: 'vn-biz' };
    assert.equal(toItem(rows[3], feed), null, 'javascript: link dropped');
    assert.equal(toItem(rows[4], feed), null, 'no date dropped');
    assert.deepEqual(toItem(rows[0], feed), { title: 'Chứng khoán 3-12: VN-Index', url: 'https://tuoitre.vn/a-1.htm', source: 'T', ts: S('2026-12-03T02:41:00Z'), tier: 'news', topic: 'vn-biz' });
    // legacy shape still accepted (pubDate string)
    assert.equal(toItem({ title: ' a  b ', link: 'https://x.test/1', pubDate: 'Wed, 02 Dec 2026 13:15:00 -0500' }, feed).title, 'a b');
  });

  test('entities + dates helpers', () => {
    assert.equal(decodeEntities('c&ocirc;ng b&#7889; &#x1EA1; &amp; &Eacute; &unknown;'), 'công bố ạ & É &unknown;');
    assert.equal(cleanText('<![CDATA[ a <i>b</i>\n c ]]>'), 'a b c');
    assert.equal(parseDate('12/3/2026 12:05:00 AM', '+07:00'), S('2026-12-02T17:05:00Z'));
    assert.equal(parseDate('12/3/2026 12:05:00 PM', '+07:00'), S('2026-12-03T05:05:00Z'));
    assert.equal(parseDate('2026-12-03T10:00:00', '+07:00'), S('2026-12-03T03:00:00Z'));
    assert.ok(Number.isNaN(parseDate('')));
  });
});

describe('topics (the page rules from BCHubNewsCore)', () => {
  test('keyword rule wins, the catch-all falls back to the feed default; Vietnamese "ai" is not AI', () => {
    const vi = { topic: 'vn-biz', lang: 'vi' }, en = { topic: 'crypto' };
    assert.equal(topicFor('Bitcoin vượt 100.000 USD', vi, core), 'crypto');
    assert.equal(topicFor('Ai sẽ thắng thầu dự án?', vi, core), 'vn-biz');
    assert.equal(topicFor('Bán tháo cổ phiếu AI', vi, core), 'tech');
    assert.equal(topicFor('Fed holds rates', { topic: 'markets' }, core), 'markets');
    assert.equal(topicFor('Something neutral', en, core), 'crypto');
    assert.equal(topicFor('Tariff talks with China resume', en, core), 'geopolitics');
    assert.equal(topicFor('anything', { topic: 'vn-biz' }, null), 'vn-biz', 'core missing → feed default');
    for (const f of FEEDS) { assert.ok(TIERS.includes(f.tier), f.url); assert.match(f.url, /^https:\/\//); assert.ok(!/backcom\.io/i.test(f.url)); }
  });
});

describe('feed merge', () => {
  const nowS = NOW / 1000;
  const it = (source, i, ts, url) => ({ title: `${source} ${i}`, url: url || `https://${source}.test/${i}`, source, ts, tier: 'news', topic: 'markets' });

  test('window, future skew, dedupe by URL without query/hash, newest first', () => {
    const out = mergeItems([
      it('a', 1, nowS - 8 * 86400), it('a', 2, nowS + 7200), it('a', 3, nowS + 1800),
      it('a', 4, nowS - 60, 'https://a.test/x?utm=1'), it('b', 5, nowS - 120, 'https://a.test/x#c'), it('b', 6, nowS - 30),
    ], nowS);
    assert.deepEqual(out.map((x) => x.title), ['a 3', 'b 6', 'a 4']);
  });

  test('per-source cap and a fair share of the total cap', () => {
    const big = Array.from({ length: 80 }, (_, i) => it('big', i, nowS - i * 60));
    const mid = Array.from({ length: 30 }, (_, i) => it('mid', i, nowS - i * 60 - 5));
    const quiet = [it('fed', 0, nowS - 5 * 86400)];
    let out = mergeItems([...big, ...mid, ...quiet], nowS);
    assert.equal(out.filter((x) => x.source === 'big').length, 60);
    assert.equal(out.length, 91);
    out = mergeItems([...big, ...mid, ...quiet], nowS, { days: 7, futureSec: 3600, perSource: 60, total: 40 });
    assert.equal(out.length, 40);
    assert.ok(out.some((x) => x.source === 'fed'), 'the quiet source survives the total cap');
    assert.ok(out.filter((x) => x.source === 'big').length <= 20);
    assert.ok(out.every((x, i) => !i || out[i - 1].ts >= x.ts));
  });

  test("the cap is per source + tier: an outlet's video channel keeps its own quota", () => {
    const news = Array.from({ length: 70 }, (_, i) => it('FT', i, nowS - i * 60));
    const vids = Array.from({ length: 5 }, (_, i) => ({ ...it('FT', 100 + i, nowS - 86400 - i), tier: 'video' }));
    const out = mergeItems([...news, ...vids], nowS);
    assert.equal(out.filter((x) => x.tier === 'news').length, 60);
    assert.equal(out.filter((x) => x.tier === 'video').length, 5);
  });
});

describe('news_feed job', () => {
  const feeds = [
    { url: 'https://cafef.test/rss', source: 'CafeF', tier: 'news', topic: 'vn-biz', lang: 'vi' },
    { url: 'https://cnbc.test/rss', source: 'CNBC', tier: 'news', topic: 'markets' },
    { url: 'https://down.test/rss', source: 'Down', tier: 'news', topic: 'markets' },
    { url: 'https://html.test/rss', source: 'Html', tier: 'news', topic: 'markets' },
    { url: 'https://ua.test/rss', source: 'Picky', tier: 'news', topic: 'markets', ua: 'browser', tz: '+07:00' },
  ];
  const tuoitre = '<rss><channel><item><title>Chứng khoán</title><link>https://tuoitre.vn/a.htm</link><pubDate>12/3/2026 9:41:00 AM</pubDate></item></channel></rss>';
  test('buildFeed: partial failures reported, topics + tiers set, browser UA only where a feed asks, ICT for Vietnamese local dates', async () => {
    const ctx = fakeCtx({ 'https://cafef.test/rss': fx('cafef.rss.xml'), 'https://cnbc.test/rss': fx('cnbc.rss.xml'), 'https://down.test/rss': new Error('HTTP 503 down.test'), 'https://html.test/rss': '<!DOCTYPE html><html></html>', 'https://ua.test/rss': tuoitre.replace('tuoitre.vn', 'ua.test') });
    const r = await buildFeed(ctx, feeds);
    assert.equal(r.items.length, 11);
    assert.deepEqual(r.failed.map((f) => f.source).sort(), ['Down', 'Html']);
    assert.equal(r.ok, 3);
    const cn = r.items.find((x) => x.source === 'CNBC' && /Megaspeed/.test(x.title));
    assert.equal(cn.topic, 'geopolitics');
    assert.ok(r.items.every((x) => Object.keys(x).join() === 'title,url,source,ts,tier,topic'));
    assert.ok(ctx.calls.every((c) => c.opts.as === 'text'));
    assert.match(ctx.calls.find((c) => c.url === 'https://ua.test/rss').opts.ua, /^Mozilla\/5\.0/);
    assert.ok(ctx.calls.filter((c) => c.url !== 'https://ua.test/rss').every((c) => !/Mozilla/.test(c.opts.ua || '')));
    // a Vietnamese feed without tz: local "12/3/2026 9:41:00 AM" is ICT
    const vi = await buildFeed(fakeCtx({ 'https://tt.test/rss': tuoitre }), [{ url: 'https://tt.test/rss', source: 'Tuổi Trẻ', tier: 'news', topic: 'vn-biz', lang: 'vi' }]);
    assert.equal(vi.items[0].ts, S('2026-12-03T02:41:00Z'));
  });

  test('job via HubData: writes news/feed.json; when every feed fails it throws and keeps the last good file', async () => {
    const root = mkdtempSync(join(tmpdir(), 'hubnews-'));
    try {
      let down = false;
      const fetchImpl = async (url) => {
        if (down) return new Response('nope', { status: 403 });
        const u = new URL(url);
        const body = u.host === 'www.youtube.com' ? fx('youtube-bloombergtv.atom.xml') : u.host.endsWith('.vn') ? fx('cafef.rss.xml') : fx('cnbc.rss.xml');
        return new Response(body, { status: 200, headers: { 'content-type': 'application/xml' } });
      };
      const hd = new HubData({ root, fetchImpl, now: () => NOW, log: silent, jobs: jobs() });
      const ok = await hd.runJob('news_feed');
      assert.equal(ok.ok, true, ok.error);
      assert.match(ok.info, new RegExp(`^items=\\d+ sources=\\d+ feeds=${FEEDS.length}/${FEEDS.length} failed=0$`));
      const f1 = await hd.store.read('news/feed.json');
      assert.ok(f1.items.length > 0 && f1.items.length <= 1200);
      assert.equal(new Set(f1.items.map((x) => x.url.replace(/[?#].*$/, ''))).size, f1.items.length);
      assert.ok(f1.items.some((x) => x.tier === 'video' && x.url.startsWith('https://youtu.be/')));
      down = true;
      const bad = await hd.runJob('news_feed');
      assert.equal(bad.ok, false);
      assert.match(bad.error, /no feed items/);
      assert.deepEqual(await hd.store.read('news/feed.json'), f1);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});

describe('earnings (Nasdaq)', () => {
  test('money parsing', () => {
    assert.equal(parseMoney('$1.23'), 1.23);
    assert.equal(parseMoney('($0.05)'), -0.05);
    assert.equal(parseMoney('$256,750,928,000'), 256750928000);
    assert.equal(parseMoney('N/A'), null);
    assert.equal(parseMoney(''), null);
    assert.equal(parseMoney(undefined), null);
  });

  test('US Eastern times are DST-correct', () => {
    assert.equal(etTs('2026-12-03', 8), S('2026-12-03T13:00:00Z'));    // EST
    assert.equal(etTs('2026-07-01', 16), S('2026-07-01T20:00:00Z'));   // EDT
    assert.equal(etTs('2026-03-08', 12), S('2026-03-08T16:00:00Z'));   // DST starts 02:00 that day
    assert.equal(etTs('2026-11-01', 8), S('2026-11-01T13:00:00Z'));    // DST ended 02:00 that day
    assert.equal(etDay(NOW), '2026-12-02');                             // 23:30 ET
    assert.equal(etDay(NOW, 3), '2026-12-05');
    assert.equal(etDay(Date.UTC(2026, 11, 31, 12), 1), '2027-01-01');
  });

  test('row mapping matches what the calendar shows', () => {
    const rows = fxj('nasdaq-2026-12-03.json').data.rows.map((r) => nasdaqRow(r, '2026-12-03'));
    assert.deepEqual(rows[0], { ts: S('2026-12-03T13:00:00Z'), title: 'RY — Royal Bank Of Canada', eps_forecast: 2.94, eps_last: 2.76, session: 'pre-market', mcap: 256750928000 });
    assert.deepEqual(rows[1], { ts: S('2026-12-03T21:00:00Z'), title: 'S — SentinelOne, Inc.', eps_forecast: -0.11, eps_last: -0.13, session: 'after-hours', mcap: 9038835700 });
    assert.equal(rows[2].session, '');
    assert.equal(rows[2].ts, S('2026-12-03T17:00:00Z'));
    assert.deepEqual([rows[3].eps_forecast, rows[3].eps_last], [null, null]);
  });

  test('buildEarnings: 7 ET dates with browser headers, weekend null rows, a failed day keeps the previous file’s events', async () => {
    const day = fxj('nasdaq-2026-12-03.json'), weekend = fxj('nasdaq-2026-12-05.json');
    const prev = { events: [{ ts: etTs('2026-12-04', 8), title: 'OLD — Kept', eps_forecast: 1, eps_last: 1, session: 'pre-market', mcap: 1 }, { ts: etTs('2026-11-20', 8), title: 'STALE', session: '' }] };
    const ctx = fakeCtx((url) => url === NASDAQ + '2026-12-03' ? day : url === NASDAQ + '2026-12-04' ? new Error('HTTP 403') : weekend, { 'news/earnings.json': prev });
    const r = await buildEarnings(ctx);
    assert.deepEqual(ctx.calls.map((c) => c.url.slice(-10)), ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
    assert.match(ctx.calls[0].opts.ua, /^Mozilla\/5\.0/);
    assert.equal(ctx.calls[0].opts.headers.origin, 'https://www.nasdaq.com');
    assert.equal(r.events.length, 5);
    assert.deepEqual(r.failed.map((f) => f.slice(0, 10)), ['2026-12-04']);
    assert.ok(r.events.some((e) => e.title === 'OLD — Kept'));
    assert.ok(!r.events.some((e) => e.title === 'STALE'));
    assert.ok(r.events.every((e, i) => !i || r.events[i - 1].ts <= e.ts));
    // the job writes {events}; nothing at all → throw, file untouched
    const j = jobs().find((x) => x.key === 'news_earnings');
    const c2 = fakeCtx(() => weekend);
    await assert.rejects(j.run(c2), /no earnings events/);
    assert.deepEqual(c2.files, {});
    const c3 = fakeCtx((url) => url.endsWith('2026-12-03') ? day : weekend);
    assert.match(await j.run(c3), /^events=4 days=7 failed=0$/);
    assert.equal(c3.files['news/earnings.json'].events.length, 4);
  });
});

describe('kalshi', () => {
  const search = fxj('kalshi-search.json');
  const ev = (t) => search.current_page.find((e) => e.event_ticker === t);

  test('multi-outcome event: p in %, d in points vs the previous day, sorted, ≤ 5, merge key = the page normQ', () => {
    const m = kalshiEvent(ev('KXFEDDECISION-26DEC'), NOW, core);
    assert.equal(m.question, 'Fed decision in December? (On Dec 9, 2026)');
    assert.equal(m.category, 'Economics');
    assert.deepEqual(m.outcomes[0], { label: 'Hike 25bps', p: 94, d: 1 });
    assert.equal(m.outcomes.length, 5);
    assert.ok(m.outcomes.every((o, i) => !i || m.outcomes[i - 1].p >= o.p));
    assert.equal(m.vol24, 1130017);
    assert.equal(m.end, '2026-12-09');
    assert.equal(m.url, 'https://kalshi.com/markets/kxfeddecision');
    assert.equal(m.key, core.tokens('Fed decision in December?').sort().join(' '));
    // a subtitle that only repeats the title is not appended
    assert.equal(kalshiEvent(ev('KXPRESPERSON-28'), NOW, core).question, '2028 U.S. Presidential Election winner?');
    assert.equal(kalshiEvent(ev('KXPRESPERSON-28'), NOW, core).outcomes.length, 5);
  });

  test('single-market event → Yes / No like a one-market Polymarket event; closed markets dropped', () => {
    const m = kalshiEvent(ev('KXGOVTSHUTDOWN-26DEC12'), NOW, null);
    assert.deepEqual(m.outcomes, [{ label: 'Yes', p: 18, d: -3 }, { label: 'No', p: 82, d: null }]);
    assert.equal(m.key, undefined);
    assert.equal(kalshiEvent(ev('KXGOVTSHUTDOWN-26DEC12'), Date.UTC(2026, 11, 13), null), null);
    assert.deepEqual(Object.keys(kalshiRow({ title: 'q' })), ['question', 'category', 'outcomes', 'vol24', 'end', 'url']);
  });

  test('buildKalshi: search endpoint, 15-minute series skipped, sorted by 24 h volume', async () => {
    const ctx = fakeCtx({ [KALSHI_SEARCH]: search });
    const r = await buildKalshi(ctx);
    assert.equal(r.via, 'search');
    assert.deepEqual(r.markets.map((m) => m.url.split('/').pop()), ['kxonionact', 'kxpresperson', 'kxfeddecision', 'kxgovtshutdown']);
    assert.ok(r.markets.every((m) => m.outcomes.every((o) => o.p >= 0 && o.p <= 100)));
  });

  test('fallback to trade-api v2 when the search endpoint fails; sports dropped; unreachable → job throws', async () => {
    const v2 = fxj('kalshi-v2-events.json');
    const ctx = fakeCtx((url) => url === KALSHI_SEARCH ? new Error('HTTP 403 api.elections.kalshi.com') : url.includes('/trade-api/v2/events') ? v2 : undefined);
    const r = await buildKalshi(ctx);
    assert.match(r.via, /^v2 \(search failed: HTTP 403/);
    assert.equal(r.markets.length, 1);
    assert.equal(r.markets[0].url, 'https://kalshi.com/markets/kxgdpyear');
    assert.equal(r.markets[0].category, 'Economics');
    const j = jobs().find((x) => x.key === 'news_kalshi');
    const dead = fakeCtx(() => new Error('HTTP 403'));
    await assert.rejects(j.run(dead), /kalshi unreachable/);
    assert.deepEqual(dead.files, {});
    const live = fakeCtx({ [KALSHI_SEARCH]: search });
    assert.equal(await j.run(live), 'markets=4 via=search');
    assert.equal(live.files['news/kalshi.json'].markets.length, 4);
  });
});

test('jobs(): scheduler contract', () => {
  const js = jobs();
  assert.deepEqual(js.map((j) => [j.key, j.everyMs, j.file]), [['news_feed', 600_000, 'news/feed.json'], ['news_earnings', 900_000, 'news/earnings.json'], ['news_kalshi', 120_000, 'news/kalshi.json']]);
  assert.ok(js.every((j) => typeof j.run === 'function' && j.timeoutMs >= 60_000));
  assert.equal(status({}).feed.ok, true);
});
