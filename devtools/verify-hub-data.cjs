// Chart hub server data check (src/api/hub.md "Signal + Market Structure" + News rows): the Signal board, asset cards,
// Market Structure and the News tab read our /data/hub/* and /data/news/* files and show real data, not empty states.
// Usage (from devtools/): node verify-hub-data.cjs [--base=http://127.0.0.1:4391] [--shots=<dir>]
// The live chart is sign-in only: point --base at a local build of src/pages/chart served by chart-mobile-serve.cjs with
// /api and /data proxied to the live site (or the live site with a signed-in profile).
const { chromium } = require('playwright');
const path = require('path');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const BASE = arg('base', 'http://127.0.0.1:4391');
const SHOTS = arg('shots', '');
const results = [];
const rec = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`); };
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { /* noop */ } });
  const data = new Map(); // /data path (and /api/hub/list/<board>) -> status
  p.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/data/') || u.pathname.startsWith('/api/hub/list/')) data.set(u.pathname, r.status()); });
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  const got = (re) => [...data.entries()].filter(([k, v]) => re.test(k) && v === 200).map(([k]) => k);
  const text = (sel) => p.evaluate((s) => { const n = document.querySelector(s); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);

  // ---- Signal board
  await p.goto(`${BASE}/vi/tools/chart?tab=signal&sig=all`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.BCHubSigTest && BCHubSigTest.state().board && BCHubSigTest.state().board.coin > 0, null, { timeout: 30000 });
  const t0 = Date.now();
  await p.click('[data-more="coin"]').catch(() => {}); // the board shows 5 rows per table until expanded
  await p.waitForFunction(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].filter((tr) => /LONG|SHORT|FLAT/.test(tr.innerText)).length >= 10, null, { timeout: 30000 }).catch(() => {});
  const coinRows = await p.evaluate(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].filter((tr) => /LONG|SHORT|FLAT/.test(tr.innerText)).length);
  rec('board: 10 perp rows filled from /data/hub/signals/bundle.json', coinRows >= 10 && got(/signals\/bundle\.json$/).length, `${coinRows} rows in ${Date.now() - t0} ms`);
  await p.waitForTimeout(1500);
  const spotRows = await p.evaluate(() => [...document.querySelectorAll('[data-tbl="spot"] tbody tr')].filter((tr) => /LONG|FLAT/.test(tr.innerText)).length);
  rec('board: spot rows filled from the list API /api/hub/list/signal-spot (fallback /data/hub/signals/spot.json)', spotRows >= 5 && got(/signals\/spot\.json$|^\/api\/hub\/list\/signal-spot$/).length, `${spotRows} visible rows`);
  const stock = await p.evaluate(() => ["vn", "us"].map((k) => [...document.querySelectorAll('[data-tbl="' + k + '"] tbody tr')].filter((tr) => /LONG|FLAT/.test(tr.innerText)).length));
  rec('board: VN + US stock tables from the list API (fallback signals/vn.json + us.json)', stock[0] >= 5 && stock[1] >= 5 && got(/signals.vn.json$|^\/api\/hub\/list\/signal-vn$/).length && got(/signals.us.json$|^\/api\/hub\/list\/signal-us$/).length, 'VN ' + stock[0] + ', US ' + stock[1] + ' visible rows');
  const vn30 = await p.evaluate(() => { const tr = document.querySelector('[data-tbl="coin"] tr[data-row="vn30f1m"]'); return tr ? tr.innerText.replace(/\s+/g, ' ') : ''; });
  rec('board: VN30F1M row computed by the server', /LONG|SHORT|FLAT/.test(vn30), vn30.slice(0, 90));
  await shot(p, 'signal-board');

  // ---- Signal asset page (BTC)
  await p.goto(`${BASE}/vi/tools/chart?tab=signal&sig=btc`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForSelector('[data-k="posKv"] .sig-kvr', { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(6000);
  const macro = await text('[data-k="macro"]');
  rec('macro badge from /data/hub/macro/state.json', /Risk|Neutral/.test(macro) && got(/macro\/state\.json$/).length, macro);
  const pos = await text('[data-k="posKv"]');
  rec('positioning card: COT from the server (no "cần máy chủ")', /COT/.test(pos) && !/cần máy chủ/.test(pos) && got(/positioning\/grid\.json$/).length, pos);
  const opt = await text('[data-k="optKv"]');
  rec('options card: Net GEX from /data/hub/gex/btc/today.json', /Net GEX\s*-?\$/.test(opt) && got(/gex\/btc\/today\.json$/).length, opt.slice(0, 120));
  const wsince = await text('[data-k="wsince"]'), wrows = await p.evaluate(() => document.querySelectorAll('[data-k="wrows"] .sig-wrow').length);
  rec('large taker trades seeded from the collector (24 h)', /24 giờ/.test(wsince) && wrows > 0, `${wsince} · ${wrows} rows`);
  const news = await p.evaluate(() => document.querySelectorAll('[data-k="news"] .sig-nrow').length);
  rec('related news from /data/news/feed.json', news > 0, `${news} headlines`);
  await shot(p, 'signal-btc');
  // TradFi asset: COT works, options stay honestly empty
  await p.goto(`${BASE}/vi/tools/chart?tab=signal&sig=gold`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const gpos = await text('[data-k="posKv"]'), gopt = await text('[data-k="optKv"]');
  rec('GOLD: COT shown, options card says no public options data', /COT\s*\d/.test(gpos) && /Chưa có dữ liệu quyền chọn/.test(gopt), `${gpos} | ${gopt}`);

  // ---- Market Structure (BTC)
  await p.goto(`${BASE}/vi/tools/chart?tab=structure&ms=BTC&mtf=1h`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForSelector('[data-k="regime"] .ms-rcell', { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(8000);
  const reg = await text('[data-k="regime"]');
  rec('regime strip: COT cell filled', /COT[^0-9]*\d/.test(reg) && !/cần máy chủ/.test(reg), reg);
  const tapes = await text('[data-k="tapes"]'), trows = await p.evaluate(() => document.querySelectorAll('[data-k="tapel"] .ms-trow').length);
  rec('Big Tape seeded with 3 days from the collector', /3 ngày/.test(tapes) && got(/tape\/btc\/recent\.json$/).length, `${tapes} · ${trows} rows ≥ threshold`);
  rec('realized liquidations loaded from liq/btc/<day>.json', got(/liq\/btc\/\d{4}-\d{2}-\d{2}\.json$/).length > 0, got(/liq\/btc\//).join(', '));
  rec('GEX snapshot from the server', got(/gex\/btc\/today\.json$/).length > 0);
  await shot(p, 'structure-btc');

  // ---- Market Structure (SPY): free delayed ETF chain → GEX + strikes
  await p.goto(`${BASE}/vi/tools/chart?tab=structure&ms=SPY&mtf=1h`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(8000);
  const ban = await p.evaluate(() => { const b = document.querySelector('[data-k="banner"]'); return b && !b.hidden ? b.textContent : ''; });
  rec('SPY: GEX from /data/hub/gex/spy/today.json (no paid-feed banner)', got(/gex.spy.today.json$/).length && !/paid feed|trả phí|cần/.test(ban), ban || 'no banner');
  await shot(p, 'structure-spy');

  // ---- News tab
  await p.goto(`${BASE}/vi/tools/chart?tab=news&n_s=news`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const srcs = await p.evaluate(() => [...new Set([...document.querySelectorAll('.nw-main a[href^="http"]')].map((a) => new URL(a.href).host.replace(/^www\./, '')))]);
  const ours = srcs.filter((h) => /vnexpress|cafef|tuoitre|thanhnien|vietnambiz|vietstock|vneconomy|cnbc|wsj|bloomberg|ft\.com|bbc|coindesk|cointelegraph|theblock|decrypt|federalreserve|sec\.gov|ecb|bis\.org|youtu/.test(h));
  rec('News: items from /data/news/feed.json (our outlets)', ours.length >= 3 && got(/news\/feed\.json$/).length, ours.slice(0, 12).join(', '));
  await shot(p, 'news');
  await p.goto(`${BASE}/vi/tools/chart?tab=news&n_s=pred`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const kal = await p.evaluate(() => (document.querySelector('.nw-main').innerText.match(/Kalshi/g) || []).length);
  rec('Predictions: Kalshi markets from /data/news/kalshi.json', kal > 1 && got(/news\/kalshi\.json$/).length, `${kal} Kalshi mentions`);
  await p.goto(`${BASE}/vi/tools/chart?tab=news&n_s=cal`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(6000);
  const eps = await p.evaluate(() => (document.querySelector('.nw-main').innerText.match(/EPS/g) || []).length);
  rec('Calendar: US earnings from /data/news/earnings.json', got(/news\/earnings\.json$/).length > 0, `${eps} EPS rows visible`);
  await shot(p, 'news-cal');

  await b.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
