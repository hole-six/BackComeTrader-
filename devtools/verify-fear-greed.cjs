// Live check: does backcomtrader.vn show the same Fear & Greed value as Binance at the same moment?
// Reads, at once and read-only: the "Fear & Greed Index" card on binance.com/<lang>/price/bitcoin (public page, no login;
// the request it makes to Binance's CMC proxy is recorded, never called directly), CoinMarketCap's keyless official API,
// our /data/sentiment/fear-greed.json and our rendered tool page. Saves screenshots + a JSON record.
//
//   NODE_PATH=<global node_modules> node devtools/verify-fear-greed.cjs [--base=https://backcomtrader.vn] [--out=docs/research/fear-greed/live]
//
// Binance caches CMC's answer for several minutes (its payload carries the CMC status timestamp), so right after a CMC
// recompute (every 15 min) Binance can show the previous value for a while: the record keeps both update_time values.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const BASE = val('base') || 'https://backcomtrader.vn';
const OUT = path.resolve(val('out') || path.join(__dirname, '..', 'docs/research/fear-greed/live'));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const b = await chromium.launch();
  const rec = { at: new Date().toISOString() };
  const binance = (async () => {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
    const p = await ctx.newPage();
    let proxy = null;
    p.on('response', async (r) => { if (/\/bapi\/.*fear-and-greed\/latest/.test(r.url())) { try { proxy = (await r.json()).data.body; } catch { /* ignore */ } } });
    await p.goto('https://www.binance.com/vi/price/bitcoin', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(4000);
    const card = p.getByText(/Chỉ số Sợ hãi và Tham lam/).first();
    let shown = null;
    try {
      await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
      const box = await card.boundingBox();
      await p.screenshot({ path: path.join(OUT, `${stamp}-binance.png`), clip: { x: Math.max(0, box.x - 40), y: Math.max(0, box.y - 30), width: 640, height: 300 } });
      shown = await p.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Chỉ số Sợ hãi và Tham lam'); const m = /\n(\d{1,3})\n([^\n]+)/.exec(t.slice(i)); return m ? { value: +m[1], label: m[2] } : null; });
    } catch (e) { rec.binanceError = e.message; }
    rec.binance = { shown, proxy: proxy && proxy.data ? { value: proxy.data.value, update_time: proxy.data.update_time, cls: proxy.data.value_classification, fetched: proxy.status && proxy.status.timestamp } : null };
    await ctx.close();
  })();
  const ours = (async () => {
    const r = await fetch(BASE + '/data/sentiment/fear-greed.json', { cache: 'no-store' }).then((x) => x.json()).catch((e) => ({ error: e.message }));
    rec.ours = r.now ? { value: r.now.v, k: r.now.k, update_time: new Date(r.now.t).toISOString(), src: r.src, api: r.api, written: new Date(r.u).toISOString(), yesterday: r.yesterday && r.yesterday.v, lastWeek: r.lastWeek && r.lastWeek.v, lastMonth: r.lastMonth && r.lastMonth.v } : r;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/vi/tools/chi-so-so-hai-tham-lam', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2500);
    // hide the cookie dialog and the site-wide fixed risk banner so they do not cover the card in the screenshot
    await p.evaluate(() => { document.querySelectorAll('#bcdc').forEach((n) => n.remove()); document.querySelectorAll('body *').forEach((n) => { const cs = getComputedStyle(n); if ((cs.position === 'fixed' || cs.position === 'sticky') && /Cảnh báo Rủi ro|Risk Warning/i.test(n.textContent || '') && n.textContent.length < 400) n.style.display = 'none'; }); });
    rec.oursPage = await p.evaluate(() => { const n = document.querySelector('.fg-num'), l = document.querySelector('.fg-lbl'), d = document.querySelector('.fg-date'); return n ? { value: +n.textContent, label: l && l.textContent, updated: d && d.textContent } : null; });
    await p.locator('.fg-card--gauge').screenshot({ path: path.join(OUT, `${stamp}-backcomtrader-390.png`) }).catch(() => {});
    await ctx.close();
  })();
  const cmc = fetch('https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest').then((x) => x.json()).then((j) => { rec.cmc = { value: j.data.value, update_time: j.data.update_time, cls: j.data.value_classification }; }).catch((e) => { rec.cmc = { error: e.message }; });
  await Promise.all([binance, ours, cmc]);
  await b.close();
  const bv = rec.binance && rec.binance.shown ? rec.binance.shown.value : null;
  rec.match = { binance_vs_page: bv != null && rec.oursPage ? bv === rec.oursPage.value : null, cmc_vs_ours: rec.cmc && rec.ours ? rec.cmc.value === rec.ours.value : null,
    sameCmcReading: rec.binance && rec.binance.proxy && rec.ours ? rec.binance.proxy.update_time === rec.ours.update_time : null };
  fs.writeFileSync(path.join(OUT, `${stamp}.json`), JSON.stringify(rec, null, 2) + '\n');
  console.log(JSON.stringify(rec, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
