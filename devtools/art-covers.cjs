// Blog covers: re-render every post cover and card from docs/brand/art/templates/cover.html (BackComTrader
// gold cover: bc-cover-plate-dark + post title + category chip + logo, Be Vietnam Pro), at each file's own size,
// to the same path the post JSON references (so no HTML changes). WebP q0.82 (PNG/JPEG paths keep their format).
//
//   node art-covers.cjs                  render all (skips files already rendered by this script, see changed.json)
//   node art-covers.cjs --force          re-render all
//   node art-covers.cjs --only=a,b       only covers whose post slug or path contains a fragment
//   node art-covers.cjs --out=DIR        preview: write to DIR/<basename> instead of in place
//   node art-covers.cjs --limit=N        stop after N files
//
// The originals are reproducible with `node scripts/scrape-posts.mjs --force` (they are not backed up here);
// changed.json in docs/brand/art lists every file with its size before and after.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');

const args = process.argv.slice(2);
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const ONLY = val('only') ? val('only').split(',') : null;
const OUT = val('out');
const LIMIT = +val('limit') || Infinity;
const FORCE = args.includes('--force');
const PORT = 4353;

// Muse icon set inside the plate's ring: by title keyword first, then by category.
const KEYWORD_ICONS = [
  [/copy[ -]?trad/i, 'bc-ic-copy-trade'],
  [/(ea|bot|bots|robot)|lamboea/i, 'bc-ic-ea-bot'],
  [/hoàn phí|hoàn tiền|rebate|cashback|backcom/i, 'bc-ic-rebate'],
  [/lịch kinh tế|calendar|fomc|fed|cpi|nfp|pce|gdp|lãi suất|rate (cut|hike)|pmi|lạm phát|inflation/i, 'bc-ic-economic-calendar'],
  [/giờ giao dịch|trading hours|session|phiên/i, 'bc-ic-market-hours'],
  [/nến|candle|mô hình|pattern|pin ?bar|harami|doji/i, 'bc-ic-candlestick'],
  [/sợ hãi|fear|greed/i, 'bc-ic-fear-greed'],
  [/đòn bẩy|leverage|margin|ký quỹ/i, 'bc-ic-leverage'],
  [/khối lượng|position size|lots?/i, 'bc-ic-lots'],
  [/spread|phí|fee|commission|swap/i, 'bc-ic-spread'],
  [/giấy phép|license|regulat|lừa đảo|scam|uy tín|legit|asic|fca|cysec/i, 'bc-ic-license'],
  [/bảo mật|security|2fa|kyc|passkey|xác minh|verif/i, 'bc-ic-security'],
  [/nạp|rút|deposit|withdraw|thanh toán|payment/i, 'bc-ic-payout'],
  [/vàng|gold|xau/i, 'bc-ic-coins'],
  [/crypto|bitcoin|btc|altcoin|defi|stablecoin|blockchain|futures|binance|okx|bybit|bitget|kucoin|gate|mexc|bingx|whale|token|airdrop|usdt|usdc/i, 'bc-ic-crypto'],
  [/mt4|mt5|ctrader|tradingview|app|nền tảng|platform/i, 'bc-ic-platform'],
  [/so sánh|compare|vs.?/i, 'bc-ic-compare'],
  [/thử thách|challenge|prop|quỹ|funded/i, 'bc-ic-trophy'],
];
const CATEGORY_ICONS = {
  'phan-tich-co-ban': 'bc-ic-economic-calendar', 'fundamental-analysis': 'bc-ic-economic-calendar',
  'kien-thuc': 'bc-ic-academy', knowledge: 'bc-ic-academy',
  'trade-quy': 'bc-ic-trophy', 'prop-trading': 'bc-ic-trophy',
  'phan-tich-ky-thuat': 'bc-ic-candlestick', 'technical-analysis': 'bc-ic-candlestick',
  'hoan-phi': 'bc-ic-rebate', rebates: 'bc-ic-rebate',
  'danh-gia-san': 'bc-ic-brokers', reviews: 'bc-ic-brokers',
  'huong-dan': 'bc-ic-step-register', guides: 'bc-ic-step-register',
  'bot-cong-cu': 'bc-ic-ea-bot', 'bots-tools': 'bc-ic-ea-bot',
  'quan-ly-von': 'bc-ic-security', 'risk-psychology': 'bc-ic-security',
  'chien-luoc': 'bc-ic-chart-tool', strategies: 'bc-ic-chart-tool',
};
function iconFor(p) {
  for (const [re, ic] of KEYWORD_ICONS) if (re.test(p.title)) return ic;
  return CATEGORY_ICONS[p.category] || 'bc-ic-blog';
}

function jobs() {
  const m = new Map();
  for (const p of L.posts()) {
    for (const k of ['cover', 'coverCard']) {
      const u = p[k];
      if (!u) continue;
      const prev = m.get(u);
      // a file shared by a VI and an EN post: use the EN post (the shared source covers are English)
      if (prev && !(prev.lang === 'vi' && p.lang === 'en')) continue;
      m.set(u, { url: u, slug: p.slug, lang: p.lang, title: p.title.trim(), chip: p.categoryName || '', icon: iconFor(p) });
    }
  }
  const out = [];
  for (const j of m.values()) {
    const f = L.abs(j.url);
    if (!fs.existsSync(f)) continue;
    const d = L.dims(f);
    if (!d) continue;
    if (/backcom-og-default/.test(j.url)) Object.assign(j, { variant: 'brand', title: 'Nền tảng hoàn phí giao dịch Forex &amp; Crypto · Trading rebates for Forex &amp; Crypto' });
    out.push({ ...j, file: f, w: d.w, h: d.h });
  }
  return out;
}

(async () => {
  const led = L.ledger();
  let list = jobs();
  if (ONLY) list = list.filter((j) => ONLY.some((o) => j.slug.includes(o) || j.url.includes(o)));
  if (!FORCE && !OUT) list = list.filter((j) => !(led.data[j.url] && led.data[j.url].kind === 'cover'));
  list.sort((a, b) => (a.w * 10000 + a.h) - (b.w * 10000 + b.h) || (a.variant ? 1 : 0) - (b.variant ? 1 : 0));
  list = list.slice(0, LIMIT);
  console.log('covers to render:', list.length);
  const srv = await L.serveRoot(PORT);
  const browser = await chromium.launch();
  const enc = await L.encoder(browser);
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const TPL = `http://127.0.0.1:${PORT}/docs/brand/art/templates/cover.html`;
  await pg.goto(TPL);
  let cur = '', n = 0, before = 0, after = 0, lastBrand = false;
  for (const j of list) {
    const key = j.w + 'x' + j.h;
    if (key !== cur || lastBrand || j.variant) {
      await pg.setViewportSize({ width: j.w, height: j.h });
      await pg.goto(TPL);
      cur = key;
    }
    lastBrand = !!j.variant;
    await pg.evaluate((d) => window.setCover(d), { title: j.title, chip: j.chip, lang: j.lang, variant: j.variant, icon: j.variant ? '' : j.icon });
    const png = await pg.screenshot({ type: 'png' });
    const type = L.mimeOf(j.file);
    const buf = await enc(png, { type, q: type === 'image/jpeg' ? 0.86 : 0.82 });
    const b0 = fs.statSync(j.file).size;
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(path.join(OUT, path.basename(j.file)), buf);
    } else {
      fs.writeFileSync(j.file, buf);
      led.note(j.url, 'cover', b0, buf.length);
    }
    before += b0; after += buf.length; n++;
    if (n % 50 === 0) { console.log(n, '/', list.length); if (!OUT) led.save(); }
  }
  if (!OUT) led.save();
  console.log(`done ${n} covers: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
  await browser.close();
  srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
