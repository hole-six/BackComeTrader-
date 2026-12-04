// Gold price hub: /vi/gia-vang + /en/gold-price (public, indexable, hreflang twins).
// The build bakes no prices: it renders the shell (hero, brand tables, charts, converter, news, daily summary, Telegram
// CTA, FAQ) with "—" placeholders, and assets/js/pages/gold.js fills it from the server job's static files:
//   /data/gold/latest.json            hero (SJC bar, 9999 ring, world XAU/USD + VND/lượng, USD/VND, spread), brand tables, summary
//   /data/gold/history/index.json     chart series list;  /data/gold/history/<id>.json  daily buy/sell OHLC (world: USD/oz)
//   /api/market/stream?syms=FX:XAUUSD live world tick (SSE);  /api/public/gold-config  {telegram_url}
//   /data/news/feed.json              gold headlines (title + source + time + link only)
// Written by server/integrations/hub-gold.mjs. Math and formatting: assets/js/pages/gold-core.js (shared with Node).
import { esc, crumbs, jsonScript, ROUTES, alts, museImg, kick, faqHtml } from './_shared.mjs';
import { applySeo, faqPage, ENTITY, ORIGIN } from '../../lib/seo.mjs';

const TG_DEFAULT = 'https://t.me/backcomtrader16666';
const LW_SRC = '/assets/vendor/lightweight-charts/lightweight-charts.standalone.production.js';
const SOURCES = [
  { name: 'SJC', url: 'https://sjc.com.vn', what: { vi: 'giá công bố, theo Tuổi Trẻ / VnExpress', en: 'published prices, via Tuổi Trẻ / VnExpress' } },
  { name: 'DOJI', url: 'https://doji.vn', what: { vi: 'theo Tuổi Trẻ', en: 'via Tuổi Trẻ' } },
  { name: 'PNJ', url: 'https://www.pnj.com.vn' },
  { name: 'Bảo Tín Minh Châu', url: 'https://btmc.vn' },
  { name: 'Phú Quý', url: 'https://phuquygroup.vn' },
  { name: 'Bảo Tín Mạnh Hải', url: 'https://baotinmanhhai.vn' },
  { name: 'Mi Hồng', url: 'https://www.mihong.vn' },
  { name: 'Ngọc Thẩm', url: 'https://ngoctham.com' },
  { name: 'Vietcombank', url: 'https://www.vietcombank.com.vn', what: { vi: 'tỷ giá USD/VND', en: 'USD/VND rate' } },
  { name: 'Swissquote', url: 'https://www.swissquote.com', what: { vi: 'giá XAU/USD', en: 'XAU/USD price' } },
];

const T = {
  vi: {
    title: 'Giá vàng hôm nay: SJC, nhẫn 9999, vàng thế giới trực tiếp | BackComTrader',
    description: 'Giá vàng hôm nay: vàng miếng SJC, nhẫn trơn 9999 của SJC, DOJI, PNJ, Bảo Tín Minh Châu, Bảo Tín Mạnh Hải, Phú Quý, Mi Hồng, Ngọc Thẩm; vàng thế giới quy đổi VND, biểu đồ và quy đổi lượng, chỉ, gram.',
    crumbs: [{ label: 'Trang chủ', href: '/vi' }, { label: 'Công cụ', href: '/vi/tools' }, { label: 'Giá vàng hôm nay' }], crumbAria: 'Đường dẫn',
    kicker: 'Thị trường', kickerT: 'Giá vàng', h1: 'Giá vàng hôm nay',
    lead: 'Vàng miếng SJC, nhẫn trơn 9999 và vàng thế giới trên một trang: giá mua vào, bán ra, thay đổi so với hôm qua, chênh lệch với thế giới, biểu đồ và công cụ quy đổi.',
    loadingStatus: 'Đang tải giá…',
    hero: { aria: 'Giá vàng chính', sjc: 'Vàng miếng SJC', ring: 'Nhẫn trơn 9999', world: 'Vàng thế giới', worldSub: 'XAU/USD · USD/oz', unitL: '1 lượng', buy: 'Mua vào', sell: 'Bán ra', conv: 'Quy đổi', perLuong: 'đ/lượng',
      spreadSjc: 'Chênh SJC − thế giới', spreadRing: 'Chênh nhẫn − thế giới', fx: 'USD/VND (Vietcombank bán ra)', vsY: 'so với hôm qua' },
    disclaimer: 'Giá tham khảo, có thể khác tại cửa hàng. Giá trong nước lấy từ dữ liệu công khai của các thương hiệu vàng, đơn vị VND/lượng; giá thế giới quy đổi theo tỷ giá Vietcombank, chưa gồm thuế, phí.',
    secs: {
      table: { k: 'Bảng giá', h2: 'Bảng giá vàng theo thương hiệu', p: 'Giá mua vào và bán ra của từng sản phẩm, thay đổi so với giá cuối ngày hôm qua. Bấm tiêu đề cột để sắp xếp.' },
      chart: { k: 'Biểu đồ', h2: 'Biểu đồ giá vàng', p: 'Lịch sử giá trong nước theo ngày, giá vàng thế giới USD/oz và so sánh SJC, nhẫn trơn với giá thế giới quy đổi.' },
      conv: { k: 'Quy đổi', h2: 'Quy đổi vàng sang tiền', p: 'Đổi giữa lượng, chỉ, gram, ounce và VND, USD theo giá hiện tại. Chọn loại giá để tính.' },
      news: { k: 'Tin tức', h2: 'Tin vàng và nhận định', p: 'Tóm tắt thị trường trong ngày và các tin mới nhất về vàng từ báo chí, mở bài gốc tại trang của nguồn.' },
      faq: { k: 'Hỏi đáp', h2: 'Câu hỏi thường gặp về giá vàng' },
    },
    filters: { brand: 'Thương hiệu', region: 'Khu vực', unit: 'Đơn vị', all: 'Tất cả', allRegions: 'Tất cả khu vực', luong: 'Lượng', chi: 'Chỉ' },
    cols: { product: 'Sản phẩm', region: 'Khu vực', buy: 'Mua vào', sell: 'Bán ra', chg: 'Thay đổi' },
    tableLoading: 'Đang tải bảng giá…',
    chart: { tabs: ['Trong nước', 'Thế giới', 'So sánh'], series: 'Sản phẩm', ranges: ['7D', '1M', '3M', '1Y', 'ALL'], rangeLabels: ['7N', '1T', '3T', '1N', 'Tất cả'], aria: 'Khoảng thời gian',
      defaults: [['pnj-sjc-hcm', 'PNJ · Vàng miếng SJC (TP.HCM)'], ['pnj-ring-hcm', 'PNJ · Nhẫn trơn 999.9 (TP.HCM)']], loading: 'Biểu đồ tải khi bạn cuộn tới…' },
    conv: { amount: 'Số lượng', from: 'Từ', basis: 'Tính theo giá', units: { luong: 'Lượng', chi: 'Chỉ', gram: 'Gram', oz: 'Ounce', vnd: 'VND', usd: 'USD' },
      bases: { sjcSell: 'SJC bán ra', sjcBuy: 'SJC mua vào', ringSell: 'Nhẫn 9999 bán ra', world: 'Thế giới quy đổi' }, price: 'Giá dùng để tính', note: '1 lượng = 10 chỉ = 37,5 g = 1,20565 ounce · 1 ounce = 31,1035 g' },
    summary: 'Tóm tắt thị trường', newsH: 'Tin mới về vàng', newsLoading: 'Đang tải tin…',
    tg: { k: 'Cộng đồng', h: 'Nhóm tư vấn giá vàng', p: 'Trao đổi diễn biến giá vàng trong nước và thế giới cùng đội BackComTrader và các nhà đầu tư khác trên Telegram, miễn phí.', cta: 'Tham gia nhóm Telegram' },
    sourcesH: 'Nguồn dữ liệu', sourcesP: 'Dữ liệu công khai từ', sourcesNote: 'BackComTrader không mua bán vàng. Giá trên trang chỉ để tham khảo; hãy hỏi lại giá tại cửa hàng trước khi giao dịch.',
    faq: [
      { q: 'Giá vàng SJC hôm nay bao nhiêu một lượng?', a: 'Giá vàng miếng SJC mua vào và bán ra (VND/lượng) hiển thị ở đầu trang và trong bảng giá theo từng thương hiệu, kèm mức tăng giảm so với hôm qua. Trang lấy dữ liệu công khai của SJC và DOJI (theo bảng giá vàng của báo Tuổi Trẻ, VnExpress), PNJ, Bảo Tín Minh Châu, Bảo Tín Mạnh Hải, Phú Quý, Mi Hồng, Ngọc Thẩm và tự làm mới mỗi phút. Đây là giá tham khảo, có thể khác tại cửa hàng.' },
      { q: '1 lượng vàng bằng bao nhiêu chỉ, bao nhiêu gram?', a: '1 lượng (còn gọi là 1 cây) bằng 10 chỉ, tức 37,5 gram, khoảng 1,20565 ounce. 1 chỉ bằng 3,75 gram. 1 ounce (troy) bằng 31,1035 gram, khoảng 0,8294 lượng.' },
      { q: 'Giá vàng thế giới quy đổi ra VND/lượng được tính thế nào?', a: 'Lấy giá XAU/USD (USD cho 1 ounce) nhân tỷ giá USD/VND bán ra của Vietcombank, rồi nhân 1,20565 (số ounce trong 1 lượng). Con số này chưa gồm thuế, phí nhập khẩu và chi phí gia công.' },
      { q: 'Vì sao giá vàng trong nước cao hơn giá thế giới?', a: 'Nguồn cung vàng miếng trong nước có hạn và việc nhập khẩu vàng nguyên liệu được quản lý chặt, nên giá trong nước không đi theo kịp giá thế giới. Khoảng chênh này thay đổi từng ngày; trang hiển thị chênh lệch SJC − thế giới và nhẫn − thế giới theo VND và phần trăm.' },
      { q: 'Chênh lệch giá mua và giá bán là gì?', a: 'Là khoảng cách giữa giá cửa hàng bán ra (bạn mua) và giá cửa hàng mua vào (bạn bán). Nếu mua rồi bán lại ngay, bạn chịu đúng khoản chênh này, nên giá vàng phải tăng hơn mức chênh thì mới có lãi.' },
      { q: 'Vàng miếng SJC khác nhẫn trơn 9999 như thế nào?', a: 'Cả hai đều có tuổi vàng 99,99%. Vàng miếng SJC là thương hiệu vàng miếng quốc gia, thường có giá cao hơn; nhẫn trơn 9999 do từng thương hiệu (PNJ, Bảo Tín Minh Châu, Phú Quý…) sản xuất, giá thường sát giá thế giới hơn và chênh lệch mua bán khác nhau giữa các cửa hàng.' },
    ],
  },
  en: {
    title: 'Gold Price Today in Vietnam: SJC, 9999 Ring, Spot Gold | BackComTrader',
    description: 'Vietnam gold price today: SJC bars and 9999 rings from SJC, DOJI, PNJ, Bao Tin Minh Chau, Bao Tin Manh Hai, Phu Quy, Mi Hong and Ngoc Tham, spot gold in VND, charts and a tael, chi and gram converter.',
    crumbs: [{ label: 'Home', href: '/en' }, { label: 'Tools', href: '/en/tools' }, { label: 'Gold price today' }], crumbAria: 'Breadcrumb',
    kicker: 'Markets', kickerT: 'Gold price', h1: 'Gold price today in Vietnam',
    lead: 'SJC gold bars, 9999 plain rings and spot gold on one page: buy and sell prices, change since yesterday, the premium over the world price, charts and a converter.',
    loadingStatus: 'Loading prices…',
    hero: { aria: 'Headline gold prices', sjc: 'SJC gold bar', ring: '9999 plain ring', world: 'Spot gold', worldSub: 'XAU/USD · USD/oz', unitL: '1 tael', buy: 'Buy', sell: 'Sell', conv: 'In VND', perLuong: '₫/tael',
      spreadSjc: 'SJC premium over world', spreadRing: 'Ring premium over world', fx: 'USD/VND (Vietcombank sell)', vsY: 'vs yesterday' },
    disclaimer: 'Indicative prices; the price at the store may differ. Domestic prices come from the gold brands’ public data, in VND per tael (lượng); the world price is converted at the Vietcombank rate, before taxes and fees.',
    secs: {
      table: { k: 'Price table', h2: 'Gold prices by brand', p: 'Buy and sell prices for each product, with the change since yesterday’s last price. Click a column header to sort.' },
      chart: { k: 'Charts', h2: 'Gold price charts', p: 'Daily domestic price history, spot gold in USD/oz, and SJC and ring prices compared with the converted world price.' },
      conv: { k: 'Converter', h2: 'Gold value converter', p: 'Convert between tael (lượng), chi, gram, troy ounce and VND or USD at current prices. Pick which price to use.' },
      news: { k: 'News', h2: 'Gold news and outlook', p: 'The day’s market summary and the latest gold headlines from the press; each link opens the original article.' },
      faq: { k: 'FAQ', h2: 'Gold price FAQ' },
    },
    filters: { brand: 'Brand', region: 'Region', unit: 'Unit', all: 'All', allRegions: 'All regions', luong: 'Tael', chi: 'Chi' },
    cols: { product: 'Product', region: 'Region', buy: 'Buy', sell: 'Sell', chg: 'Change' },
    tableLoading: 'Loading the price table…',
    chart: { tabs: ['Domestic', 'World', 'Compare'], series: 'Product', ranges: ['7D', '1M', '3M', '1Y', 'ALL'], rangeLabels: ['7D', '1M', '3M', '1Y', 'All'], aria: 'Time range',
      defaults: [['pnj-sjc-hcm', 'PNJ · SJC gold bar (HCMC)'], ['pnj-ring-hcm', 'PNJ · 999.9 plain ring (HCMC)']], loading: 'The chart loads when you scroll to it…' },
    conv: { amount: 'Amount', from: 'From', basis: 'Price basis', units: { luong: 'Tael', chi: 'Chi', gram: 'Gram', oz: 'Ounce', vnd: 'VND', usd: 'USD' },
      bases: { sjcSell: 'SJC sell', sjcBuy: 'SJC buy', ringSell: '9999 ring sell', world: 'World, converted' }, price: 'Price used', note: '1 tael (lượng) = 10 chi = 37.5 g = 1.20565 oz · 1 troy oz = 31.1035 g' },
    summary: 'Market summary', newsH: 'Latest gold headlines', newsLoading: 'Loading headlines…',
    tg: { k: 'Community', h: 'Gold price advisory group', p: 'Talk through domestic and world gold moves with the BackComTrader team and other investors on Telegram, free of charge.', cta: 'Join the Telegram group' },
    sourcesH: 'Data sources', sourcesP: 'Public data from', sourcesNote: 'BackComTrader does not buy or sell gold. Prices here are for reference only; confirm the price at the store before you trade.',
    faq: [
      { q: 'What is the SJC gold price today?', a: 'The SJC gold bar buy and sell prices (VND per tael) are shown at the top of this page and in the price table by brand, with the change since yesterday. The page uses public data from SJC and DOJI (via the gold boards of Tuoi Tre and VnExpress), PNJ, Bao Tin Minh Chau, Bao Tin Manh Hai, Phu Quy, Mi Hong and Ngoc Tham and refreshes every minute. Prices are indicative and may differ at the store.' },
      { q: 'How many grams are in a tael (lượng) and a chi?', a: 'One tael (lượng, also called cây) is 10 chi, or 37.5 grams, about 1.20565 troy ounces. One chi is 3.75 grams. One troy ounce is 31.1035 grams, about 0.8294 tael.' },
      { q: 'How is the world gold price converted to VND per tael?', a: 'Take XAU/USD (US dollars per troy ounce), multiply by the Vietcombank USD/VND selling rate, then by 1.20565 (troy ounces in one tael). The result excludes import taxes, fees and making charges.' },
      { q: 'Why is gold in Vietnam more expensive than the world price?', a: 'Domestic gold bar supply is limited and imports of raw gold are tightly managed, so local prices do not follow the world price one for one. The gap changes daily; this page shows the SJC and ring premiums over the world price in VND and percent.' },
      { q: 'What is the buy–sell spread?', a: 'It is the gap between the store’s sell price (what you pay) and its buy price (what you get back). If you buy and sell straight away you lose exactly that gap, so gold has to rise by more than the spread before you make a profit.' },
      { q: 'How do SJC bars differ from 9999 plain rings?', a: 'Both are 99.99% gold. SJC is the national gold bar brand and usually trades at a higher price; 9999 plain rings are made by each brand (PNJ, Bao Tin Minh Chau, Phu Quy…), usually track the world price more closely, and their buy–sell spread differs from store to store.' },
    ],
  },
};

const DASH = '—';
const ARROW = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const TG_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M21.4 4.3 2.9 11.4c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.5-1.4ZM8.9 14l8.5-5.4c.4-.3.8-.1.5.2l-7.3 6.6-.3 3.1-1.4-4.5Z"/></svg>';
const LIVE = (lang) => `<span class="gd-live" data-gd-live hidden><span class="gd-live__dot" aria-hidden="true"></span>${lang === 'vi' ? 'Trực tiếp' : 'Live'}</span>`;

function heroCard(kind, h, lang) {
  const title = h[kind];
  if (kind === 'world') {
    return `<article class="gd-card gd-card--world" data-gd-card="world"><header class="gd-card__h"><span class="gd-card__t">${esc(title)}</span>${LIVE(lang)}</header>
<p class="gd-card__sub">${esc(h.worldSub)}</p>
<p class="gd-world"><span class="gd-world__p num" data-gd="world-usd">${DASH}</span><span class="gd-chg num" data-gd="world-chg">${DASH}</span></p>
<p class="gd-card__conv"><span>${esc(h.conv)}</span><b class="num" data-gd="world-vnd">${DASH}</b><span class="gd-card__u">${esc(h.perLuong)}</span></p>
<p class="gd-card__src" data-gd="world-src"></p></article>`;
  }
  return `<article class="gd-card gd-card--${kind}" data-gd-card="${kind}"><header class="gd-card__h"><span class="gd-card__t">${esc(title)}</span><span class="gd-card__unit">${esc(h.unitL)}</span></header>
<dl class="gd-bs"><div class="gd-bs__row"><dt>${esc(h.buy)}</dt><dd><span class="gd-bs__p num" data-gd="${kind}-buy">${DASH}</span><span class="gd-chg num" data-gd="${kind}-chgBuy"></span></dd></div>
<div class="gd-bs__row gd-bs__row--sell"><dt>${esc(h.sell)}</dt><dd><span class="gd-bs__p num" data-gd="${kind}-sell">${DASH}</span><span class="gd-chg num" data-gd="${kind}-chgSell"></span></dd></div></dl>
<p class="gd-card__src" data-gd="${kind}-src"></p></article>`;
}

function body(lang, t) {
  const h = t.hero, s = t.secs, url = ROUTES.gold[lang];
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const convUnits = Object.entries(t.conv.units);
  const sources = SOURCES.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener nofollow">${esc(x.name)}</a>${x.what ? ` <span>(${esc(x.what[lang])})</span>` : ''}</li>`).join('');
  return `<main id="main" class="tl-main tl3 gd" data-gd-root>
<header class="tl3-band gd-band"><div aria-hidden="true" class="tl3-band__fx"><span class="tl3-band__ring"></span><span class="tl3-band__grid"></span></div>
<div class="v3-wrap tl3-band__in">${crumbs(t.crumbs, t.crumbAria)}
<div class="tl3-medal" aria-hidden="true">${museImg('coins', 96, 'tl3-medal__img', true)}</div>
<p class="v3-kicker tl3-band__k"><span class="v3-kicker__n">${esc(t.kicker)} /</span>${esc(t.kickerT)}</p>
<h1 class="tl3-h1">${esc(t.h1)}</h1><p class="tl3-lead">${esc(t.lead)}</p>
<p class="gd-status" data-gd="status" role="status"><span class="gd-status__dot" aria-hidden="true"></span><span data-gd="status-t">${esc(t.loadingStatus)}</span></p>
</div></header>
<div class="v3-wrap--wide tl3-stage gd-stage">
<section class="gd-hero v3-panel" aria-label="${esc(h.aria)}" data-md-skip>
<p class="gd-banner" data-gd="banner" hidden></p>
<div class="gd-hero__grid">${heroCard('sjc', h, lang)}${heroCard('ring', h, lang)}${heroCard('world', h, lang)}</div>
<ul class="gd-hero__foot">
<li class="gd-stat"><span class="gd-stat__k">${esc(h.spreadSjc)}</span><span class="gd-stat__v"><b class="num" data-gd="spread-sjc">${DASH}</b><span class="gd-pill num" data-gd="spread-sjcPct"></span></span></li>
<li class="gd-stat"><span class="gd-stat__k">${esc(h.spreadRing)}</span><span class="gd-stat__v"><b class="num" data-gd="spread-ring">${DASH}</b><span class="gd-pill num" data-gd="spread-ringPct"></span></span></li>
<li class="gd-stat"><span class="gd-stat__k">${esc(h.fx)}</span><span class="gd-stat__v"><b class="num" data-gd="fx">${DASH}</b></span></li>
</ul></section>
<p class="gd-disclaimer"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5h.01"/></svg><span>${esc(t.disclaimer)}</span></p>
</div>

<section class="v3-sec gd-sec" id="bang-gia" aria-labelledby="gd-table-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(1, s.table.k)}<div class="v3-head__row"><h2 id="gd-table-h" class="v3-h2">${esc(s.table.h2)}</h2><p class="v3-lead">${esc(s.table.p)}</p></div></div>
<div class="gd-tools" data-md-skip>
<div class="gd-field gd-field--brands"><span class="gd-field__l" id="gd-brand-l">${esc(t.filters.brand)}</span><div class="gd-chips" role="group" aria-labelledby="gd-brand-l" data-gd="brands"><button type="button" class="gd-chip" aria-pressed="true" data-brand="">${esc(t.filters.all)}</button></div></div>
<label class="gd-field"><span class="gd-field__l">${esc(t.filters.region)}</span><select class="gd-select" data-gd="region">${opt('', t.filters.allRegions, true)}</select></label>
<div class="gd-field"><span class="gd-field__l" id="gd-unit-l">${esc(t.filters.unit)}</span><div class="gd-seg" role="group" aria-labelledby="gd-unit-l" data-gd="unit"><button type="button" aria-pressed="true" data-unit="luong">${esc(t.filters.luong)}</button><button type="button" aria-pressed="false" data-unit="chi">${esc(t.filters.chi)}</button></div></div>
</div>
<div class="gd-tables" data-gd="tables" data-md-skip><p class="gd-empty">${esc(t.tableLoading)}</p></div>
<p class="gd-errs" data-gd="errs" hidden></p>
</div></section>

<section class="v3-sec v3-band gd-sec" id="bieu-do" aria-labelledby="gd-chart-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(2, s.chart.k)}<div class="v3-head__row"><h2 id="gd-chart-h" class="v3-h2">${esc(s.chart.h2)}</h2><p class="v3-lead">${esc(s.chart.p)}</p></div></div>
<div class="gd-chart v3-panel" data-gd="chart" data-lw-src="${LW_SRC}" data-md-skip>
<div class="gd-chart__bar"><div class="gd-tabs" role="tablist" aria-label="${esc(s.chart.h2)}">${t.chart.tabs.map((x, i) => `<button type="button" role="tab" class="gd-tab" aria-selected="${i === 0}" data-tab="${['dom', 'world', 'cmp'][i]}">${esc(x)}</button>`).join('')}</div>
<label class="gd-field gd-field--inline" data-gd="series-wrap"><span class="gd-field__l">${esc(t.chart.series)}</span><select class="gd-select" data-gd="series">${t.chart.defaults.map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<div class="gd-seg gd-seg--range" role="group" aria-label="${esc(t.chart.aria)}" data-gd="range">${t.chart.ranges.map((r, i) => `<button type="button" aria-pressed="${r === '3M'}" data-range="${r}">${esc(t.chart.rangeLabels[i])}</button>`).join('')}</div></div>
<div class="gd-chart__legend" data-gd="legend"></div>
<div class="gd-chart__box"><div class="gd-chart__cv" data-gd="cv"></div><p class="gd-chart__msg" data-gd="chart-msg">${esc(t.chart.loading)}</p></div>
</div></div></section>

<section class="v3-sec gd-sec" id="quy-doi" aria-labelledby="gd-conv-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(3, s.conv.k)}<div class="v3-head__row"><h2 id="gd-conv-h" class="v3-h2">${esc(s.conv.h2)}</h2><p class="v3-lead">${esc(s.conv.p)}</p></div></div>
<div class="gd-conv v3-panel v3-panel--gold" data-gd="conv" data-md-skip>
<div class="gd-conv__in">
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.amount)}</span><input class="gd-input num" type="text" inputmode="decimal" autocomplete="off" value="1" data-gd="amount"></label>
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.from)}</span><select class="gd-select" data-gd="from">${convUnits.map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.basis)}</span><select class="gd-select" data-gd="basis">${Object.entries(t.conv.bases).map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<p class="gd-conv__price"><span>${esc(t.conv.price)}</span><b class="num" data-gd="basis-price">${DASH}</b></p>
</div>
<ul class="gd-conv__out" aria-live="polite">${convUnits.map(([v, l]) => `<li class="gd-out" data-out="${v}"><span class="gd-out__k">${esc(l)}</span><b class="gd-out__v num" data-gd="out-${v}">${DASH}</b></li>`).join('')}</ul>
<p class="gd-conv__note">${esc(t.conv.note)}</p>
</div></div></section>

<section class="v3-sec v3-band gd-sec" id="tin-vang" aria-labelledby="gd-news-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(4, s.news.k)}<div class="v3-head__row"><h2 id="gd-news-h" class="v3-h2">${esc(s.news.h2)}</h2><p class="v3-lead">${esc(s.news.p)}</p></div></div>
<div class="gd-news" data-md-skip>
<article class="gd-sum v3-panel v3-panel--gold" data-gd="summary" hidden><header class="gd-sum__h"><h3 class="v3-h3">${esc(t.summary)}</h3><time class="gd-sum__t num" data-gd="summary-t"></time></header><div class="gd-sum__body" data-gd="summary-body"></div></article>
<div class="gd-feed v3-panel"><h3 class="gd-feed__h">${esc(t.newsH)}</h3><ol class="gd-feed__list" data-gd="news"><li class="gd-empty">${esc(t.newsLoading)}</li></ol></div>
</div></div></section>

<section class="gd-tg-sec" aria-labelledby="gd-tg-h"><div class="v3-wrap--wide"><div class="gd-tg v3-panel v3-panel--gold">
<span class="gd-tg__ic" aria-hidden="true">${TG_ICON}</span>
<div class="gd-tg__tx"><p class="v3-kicker">${esc(t.tg.k)}</p><h2 id="gd-tg-h" class="gd-tg__h">${esc(t.tg.h)}</h2><p class="gd-tg__p">${esc(t.tg.p)}</p></div>
<a class="v3-btn v3-btn--gold v3-btn--lg gd-tg__btn" href="${TG_DEFAULT}" target="_blank" rel="noopener" data-gd="tg">${TG_ICON}<span>${esc(t.tg.cta)}</span>${ARROW}</a>
</div></div></section>

<section class="v3-sec gd-sec gd-faq" id="hoi-dap" aria-labelledby="cau-hoi-thuong-gap"><div class="v3-wrap">
<div class="v3-head">${kick(5, s.faq.k)}</div>
${faqHtml({ id: 'cau-hoi-thuong-gap', h2: s.faq.h2, items: t.faq.map((x) => ({ q: x.q, a: esc(x.a) })) })}
<aside class="gd-sources"><h2 class="gd-sources__h">${esc(t.sourcesH)}</h2><p>${esc(t.sourcesP)}:</p><ul>${sources}</ul><p class="gd-sources__note">${esc(t.disclaimer)} ${esc(t.sourcesNote)}</p></aside>
</div></section>
</main>${jsonScript('gold-config', {
    lang, url,
    data: '/data/gold/latest.json', hist: '/data/gold/history/', news: '/data/news/feed.json', cfg: '/api/public/gold-config',
    stream: '/api/market/stream?syms=FX:XAUUSD', tg: TG_DEFAULT,
    m: M[lang], conv: t.conv, cols: t.cols, filters: t.filters, chart: t.chart, hero: t.hero,
  })}`;
}

// strings only the script needs
const M = {
  vi: { updated: 'Cập nhật', updating: 'Dữ liệu giá vàng đang được cập nhật, vui lòng quay lại sau ít phút.', updatingShort: 'Đang cập nhật', stale: 'Giá cũ', live: 'Trực tiếp',
    noBrand: 'Tạm thời không lấy được giá', noRows: 'Không có sản phẩm khớp bộ lọc.', site: 'Trang của', srcBy: 'Nguồn', at: 'lúc',
    perLuong: 'đ/lượng', perChi: 'đ/chỉ', unitLuong: 'VND/lượng', unitChi: 'VND/chỉ', newsNone: 'Chưa có tin mới về vàng.', newsErr: 'Không tải được tin, thử lại sau.',
    chartNone: 'Chưa có dữ liệu lịch sử cho mục này.', chartErr: 'Dữ liệu biểu đồ đang được cập nhật.', chartLoading: 'Đang tải biểu đồ…',
    buy: 'Mua vào', sell: 'Bán ra', world: 'Thế giới quy đổi', sjc: 'SJC bán ra', ring: 'Nhẫn bán ra', usdOz: 'USD/oz', sortBy: 'Sắp xếp theo', chgVs: 'so với hôm qua', product: 'Sản phẩm' },
  en: { updated: 'Updated', updating: 'Gold prices are being updated; please check back in a few minutes.', updatingShort: 'Updating', stale: 'Stale', live: 'Live',
    noBrand: 'Prices temporarily unavailable', noRows: 'No product matches the filters.', site: 'Website of', srcBy: 'Source', at: 'at',
    perLuong: '₫/tael', perChi: '₫/chi', unitLuong: 'VND/tael', unitChi: 'VND/chi', newsNone: 'No new gold headlines yet.', newsErr: 'Could not load headlines; try again later.',
    chartNone: 'No history for this series yet.', chartErr: 'Chart data is being updated.', chartLoading: 'Loading the chart…',
    buy: 'Buy', sell: 'Sell', world: 'World, converted', sjc: 'SJC sell', ring: 'Ring sell', usdOz: 'USD/oz', sortBy: 'Sort by', chgVs: 'vs yesterday', product: 'Product' },
};

function dataset(lang, url, t) {
  return {
    '@type': 'Dataset', '@id': `${ORIGIN}${url}#dataset`, name: t.h1, description: t.description, url: `${ORIGIN}${url}`,
    inLanguage: lang === 'vi' ? 'vi-VN' : 'en', isAccessibleForFree: true, creator: { '@id': ENTITY.id }, publisher: { '@id': ENTITY.id },
    keywords: lang === 'vi' ? ['giá vàng', 'vàng SJC', 'vàng nhẫn 9999', 'giá vàng thế giới', 'XAU/USD'] : ['gold price', 'SJC gold', '9999 gold ring', 'spot gold', 'XAU/USD'],
    spatialCoverage: { '@type': 'Place', name: lang === 'vi' ? 'Việt Nam' : 'Vietnam' },
    variableMeasured: lang === 'vi' ? ['Giá mua vào (VND/lượng)', 'Giá bán ra (VND/lượng)', 'Giá vàng thế giới (USD/oz)'] : ['Buy price (VND/tael)', 'Sell price (VND/tael)', 'Spot gold (USD/oz)'],
    isBasedOn: SOURCES.map((x) => x.url),
    dateModified: new Date().toISOString().slice(0, 10), // the prices behind the page change every few minutes
    distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${ORIGIN}/data/gold/latest.json` }],
  };
}

export default async function (ctx) {
  const out = [];
  for (const lang of ctx.langs) {
    const t = T[lang], url = ROUTES.gold[lang];
    const html = ctx.renderPage({
      lang, url, title: t.title, description: t.description, body: body(lang, t),
      css: ['/assets/css/pages/tools.css', '/assets/css/pages/gold.css'],
      js: ['/assets/js/pages/gold-core.js', '/assets/js/pages/gold.js'],
      bodyClass: 'page-tools page-gold', chrome: 'full', alternates: alts('gold'),
    });
    out.push({ url, html: applySeo(html, {
      lang, url, title: t.title, description: t.description, alternates: alts('gold'), type: 'website', pageType: 'WebPage',
      breadcrumbs: t.crumbs.slice(1).map((c) => ({ name: c.label, url: c.href || url })),
      schema: [dataset(lang, url, t), faqPage(t.faq, { url })], replaceJsonLd: true,
    }) });
  }
  return out;
}
