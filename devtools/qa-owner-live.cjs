// Live owner-checklist audit (docs/OWNER-REQUESTS.md): raw-HTML greps + rendered-link checks + chart mobile bars.
// Usage (from devtools/): node qa-owner-live.cjs [--base=https://backcomtrader.vn] [--out=report.json] [--shots=dir]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'https://backcomtrader.vn').replace(/\/$/, '');
const OUT = arg('out', '');
const SHOTS = arg('shots', '');

const PAGES = [
  '/vi', '/en', '/vi/broker', '/vi/broker/exness', '/vi/broker/xm', '/vi/broker/vantage', '/vi/so-sanh-hoan-phi-cac-san',
  '/vi/tools', '/vi/tools/chart', '/vi/library', '/vi/blog', '/vi/sideway-la-gi-thi-truong-di-ngang-forex',
  '/vi/cach-tinh-lot-xm-theo-loai-tai-khoan', '/vi/about-us', '/vi/contact-us', '/vi/partner', '/vi/cong-dong',
  '/en/community', '/vi/vip', '/vi/term-of-service', '/vi/privacy-policy', '/vi/app/login', '/admin', '/ai/',
  '/en/broker', '/en/about-us', '/en/contact-us', '/en/partner', '/vi/lamboea', '/vi/xm-lucky-draw', '/vi/exness-turbo',
];
const GREP = {
  'backcom.io': /backcom\.io/gi,
  'app.backcom.io': /app\.backcom\.io/gi,
  'go.backcom.io': /go\.backcom\.io/gi,
  'Jack Lambo': /jack\s+lambo/gi,
  'Lambo Club': /lambo\s+club/gi,
  '0358 phone': /0358[.\s-]?\d{3}[.\s-]?\d{3}/g,
  'support@backcom': /support@backcom/gi,
  TM_Backcom: /TM_Backcom/gi,
  BackcomTradingClub: /BackcomTradingClub/gi,
  BackcomGlobal: /BackcomGlobal/gi,
  BackcomOfficialBot: /BackcomOfficialBot/gi,
  'wa.me/backcomio': /wa\.me\/backcomio/gi,
  'x.com/backcom': /(?:\/\/|\b)(?:x|twitter)\.com\/backcom/gi,
  'giao dịch CFD forex': /giao dịch CFD forex/gi,
};
const HIDDEN = ['hfm', 'icmarkets', 'ecmarkets', 'vtmarkets', 'ultima', 'tickmill', 'tmgm', 'okx', 'bybit', 'binance', 'bitget', 'bingx', 'mexc', 'gate', 'kucoin', 'bitunix'];
const HIDDEN_NAMES = /\b(HFM|IC Markets|ECMarkets|EC Markets|VT Markets|Ultima|Tickmill|TMGM|OKX|Bybit|Binance|Bitget|BingX|MEXC|Gate\.io|KuCoin|Bitunix)\b/g;
const HIDDEN_LINK = new RegExp(`href="[^"]*(?:/(?:broker|exchange|go)/(?:${HIDDEN.join('|')})[\\w-]*|go\\.backcom\\.io/(?:${HIDDEN.join('|')}))[^"]*"`, 'gi');
const OWN_SOCIAL = [
  'https://www.facebook.com/share/1Bhr6mVALj/', 'https://www.youtube.com/@backcomtradervn', 'https://www.tiktok.com/@backcomtrader.vn',
  'https://t.me/backcomtradervn', 'https://wa.me/qr/7RCHRXO2AWDYB1', 'https://zalo.me/0826016666',
];
const SOCIAL_RE = /^https?:\/\/(?:www\.|m\.)?(facebook\.com|fb\.com|youtube\.com|youtu\.be|tiktok\.com|t\.me|telegram\.me|wa\.me|api\.whatsapp\.com|zalo\.me|x\.com|twitter\.com|instagram\.com)\b/i;
const SHARE_RE = /sharer|share\?|intent\/|\/share\/url|send\?text|t\.me\/share/i;

async function fetchText(u) {
  const r = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 owner-audit' } });
  return { status: r.status, url: r.url, text: await r.text() };
}
const metaRefresh = (h) => ((h.match(/http-equiv="refresh"\s+content="\d+;\s*url=([^"]+)"/i) || [])[1] || '');

(async () => {
  const report = { base: BASE, at: new Date().toISOString(), pages: [], go: {}, chartMobile: null };
  // go pages
  for (const g of ['exness', 'xm', 'vantage', 'zalo', 'whatsapp', 'telegram', 'facebook', 'youtube', 'tiktok']) {
    for (const lang of ['vi', 'en']) {
      try { const r = await fetchText(`${BASE}/${lang}/go/${g}`); report.go[`/${lang}/go/${g}`] = { status: r.status, to: metaRefresh(r.text) }; } catch (e) { report.go[`/${lang}/go/${g}`] = { error: String(e) }; }
    }
  }
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  for (const p of PAGES) {
    const rec = { path: p, status: 0, hits: {}, hiddenLinks: [], hiddenNames: {}, ogImage: '', exness: { ok: 0, bad: [] }, socialsForeign: [], shares: 0, mailto: [], tel: [], doitacsan: false, names: {} };
    try {
      const r = await fetchText(BASE + p);
      rec.status = r.status; rec.finalUrl = r.url.replace(BASE, '');
      const h = r.text;
      for (const [k, re] of Object.entries(GREP)) { const m = h.match(re); if (m) rec.hits[k] = m.length; }
      rec.hiddenLinks = [...new Set((h.match(HIDDEN_LINK) || []))].slice(0, 12);
      for (const m of h.matchAll(HIDDEN_NAMES)) rec.hiddenNames[m[1]] = (rec.hiddenNames[m[1]] || 0) + 1;
      rec.ogImage = (h.match(/property="og:image"\s+content="([^"]+)"/) || [])[1] || '';
      rec.metaDesc = (h.match(/name="description"\s+content="([^"]+)"/) || [])[1] || '';
      rec.title = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    } catch (e) { rec.error = String(e); }
    if (p === '/ai/' || p === '/admin') { report.pages.push(rec); continue; }
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
      await page.waitForTimeout(800);
      const links = await page.$$eval('a[href]', (as) => as.map((a) => ({ href: a.href, text: (a.textContent || '').trim().slice(0, 60) })));
      for (const l of links) {
        const href = l.href;
        if (/exness/i.test(href)) {
          if (/\/go\/exness\b/.test(href) || /toexness\.com\/a\/(bc1000|doitacsan)\b/.test(href) || /\/broker\/exness|exness-turbo|\/exness[-\w]*$|\/tag\/|\/blog\//i.test(href) || /exness\.com\/?$/.test(href)) rec.exness.ok++;
          else if (/toexness|exness\.com|go\.backcom/i.test(href)) rec.exness.bad.push(href);
        }
        if (/doitacsan/.test(href)) rec.doitacsan = true;
        if (SOCIAL_RE.test(href)) {
          if (SHARE_RE.test(href)) rec.shares++;
          else if (!OWN_SOCIAL.includes(href.replace(/\?.*$/, '') ) && !OWN_SOCIAL.includes(href)) rec.socialsForeign.push(href);
        }
        if (/^mailto:/i.test(href)) rec.mailto.push(href.replace(/\?.*/, ''));
        if (/^tel:/i.test(href)) rec.tel.push(href);
      }
      rec.socialsForeign = [...new Set(rec.socialsForeign)];
      rec.mailto = [...new Set(rec.mailto)];
      rec.tel = [...new Set(rec.tel)];
      rec.exness.bad = [...new Set(rec.exness.bad)];
      const txt = await page.evaluate(() => document.body.innerText);
      for (const n of ['Nam Anh', 'Hà Vi', 'Jack Lambo', 'backcomtrader.vn@gmail.com', '0826', 'Kênh chính thức', 'Official channels']) if (txt.includes(n)) rec.names[n] = true;
      rec.cfd = /giao dịch CFD/i.test(txt) || /CFD trading|trading CFDs|CFDs/i.test(txt);
    } catch (e) { rec.renderError = String(e); }
    await page.close();
    report.pages.push(rec);
    process.stdout.write('.');
  }
  // chart mobile: only one bottom bar on the Chart tab
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const mp = await mctx.newPage();
  await mp.goto(`${BASE}/vi/tools/chart`, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await mp.waitForTimeout(2500);
  report.chartMobile = await mp.evaluate(() => {
    const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { display: cs.display, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0 && r.width > 0, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; };
    const H = innerHeight;
    const bars = [...document.querySelectorAll('nav, footer, [class*=bar]')].map((el) => ({ el, r: el.getBoundingClientRect(), cs: getComputedStyle(el) }))
      .filter((x) => x.cs.display !== 'none' && x.r.height > 30 && x.r.height < 120 && x.r.width > innerWidth * 0.8 && x.r.bottom > H - 140 && x.r.top < H)
      .map((x) => `${x.el.tagName.toLowerCase()}.${String(x.el.className).split(' ').join('.')} [${Math.round(x.r.top)}-${Math.round(x.r.bottom)}]`);
    const acts = ['wl', 'ind', 'draw', 'alerts'].map((m) => { const b = [...document.querySelectorAll(`[data-m="${m}"]`)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }); return [m, !!b]; });
    return { vh: H, mnav: vis(document.querySelector('.ch-mnav')), hubBar: vis(document.querySelector('.hub-bar')), bottomBars: bars, actionsReachable: Object.fromEntries(acts) };
  });
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await mp.screenshot({ path: path.join(SHOTS, 'chart-mobile-390.png') }); }
  await browser.close();
  const json = JSON.stringify(report, null, 1);
  if (OUT) fs.writeFileSync(OUT, json);
  console.log('\n' + json);
})();
