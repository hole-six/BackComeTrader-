// Home v3 "Gold Vault" (docs/brand/LAYOUT-V3.md, docs/DECISIONS.md "Layout redesign v3"). Not a page module: the default
// export returns no pages. home.mjs keeps the page shell (data prep, SEO, JSON-LD) and renders homeV3Body() instead of
// the backcom.io composition. Behaviour hooks stay: #bc-hero[data-loop], #bc-calc, #bc-calc-lots, [data-chip],
// [data-calc-*] (now per broker row), #san + the exchange picker, .cmp, .tw-wall, .fq-item, [data-sticky-cta].
// Owner 2026-12-05: three sections are diagrams again, in our own style (not backcom.io's circuit board / orbit): the
// rebate network calculator, the rebate cycle in "Backcom là gì?" and the ecosystem constellation.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc, img, localizeHtml, ico, BRAND, brandMark } from './_shared.mjs';
import { SUPPORTED, VENUES, venueOf } from '../../config/brokers.mjs';
import { geoHubIndex } from '../../config/geo-hub.mjs';

export default async () => [];

const fmtInt = (n, lang) => '$' + Math.round(n).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 });
const M = (name, size = 256) => `/assets/img/icons3d/${name}${size === 256 ? '-256' : ''}.webp`;
const muse = (name, px, cls = '', eager = false) => `<img src="${M(name, px > 128 ? 512 : 256)}" alt="" width="${px}" height="${px}"${eager ? '' : ' loading="lazy"'} decoding="async" class="${cls}">`;
const kick = (n, t) => `<p class="v3-kicker"><span class="v3-kicker__n num">${String(n).padStart(2, '0')} /</span>${esc(t)}</p>`;

const T = {
  vi: {
    chips: ['Trả hoàn phí hằng ngày', 'Đối tác IB chính thức'],
    h1a: 'Backcom Tự Động', h1b: 'Cho Trader Việt', tag: 'Hoàn đến 100% hoa hồng IB / Công cụ và kiến thức miễn phí', // owner hero 2026-12-04
    note: '(Áp dụng khi giao dịch qua mã đối tác của BackComTrader.vn)', promise: 'Bạn tập trung giao dịch, việc hoàn phí để chúng tôi lo.',
    lead: 'BackComTrader chia lại hoa hồng IB trên các giao dịch đủ điều kiện theo từng loại tài khoản.',
    term: { sub: 'Exness · XM · Vantage — tất cả nối về một tài khoản BackComTrader', hint: 'Giao dịch nhiều sàn? Kéo số lot cho từng sàn, tổng hoàn cộng ở giữa.', acct: 'Loại tài khoản', code: 'Mã đối tác', month: 'Hoàn mỗi tháng', year: 'Mỗi năm', pick: 'Chọn', pickAria: 'Sàn đối tác', soon: 'Sắp mở', soonAria: 'Sàn đối tác sắp mở', rateK: 'Mức hoàn ví dụ (USD/lot)', total: 'mỗi tháng', totalSr: 'Tổng hoàn mỗi tháng', yearTot: (v) => `≈ ${v} mỗi năm`, profAria: 'Mức giao dịch mỗi tháng', profiles: ['Giao dịch ít', 'Vừa phải', 'Khối lượng lớn'], foot: 'Mức hoàn tính trên vàng (XAUUSD), theo bảng hoàn của từng sàn. Số thực tế tùy cặp tiền và loại tài khoản.', ofIb: 'hoa hồng IB' },
    ticker: 'Mức hoàn hiện tại', turbo: 'Exness Turbo: +5% hoa hồng lệnh ≤ 5 phút',
    hub: { k: 'Hệ sinh thái', h2: 'Hệ Sinh Thái BackComTrader', sub: 'Hoàn phí, biểu đồ, signal, bot EA, học viện và công cụ: mười hai dịch vụ nối về cùng một tài khoản BackComTrader.', core: 'Một tài khoản · 12 dịch vụ', colA: 'Giao dịch', colB: 'Học và công cụ', isNew: 'Mới',
      rebate: { t: 'Hoàn Phí (Backcom)', d: 'Hoàn đến 100% hoa hồng IB trên Exness, XM, Vantage, trả hằng ngày.' },
      chart: { t: 'Biểu Đồ', d: 'Giao diện kiểu TradingView: nến, chỉ báo, công cụ vẽ ngay trên trình duyệt.', isNew: true },
      signal: { t: 'Signal', d: 'Tín hiệu đa khung với giá vào, dừng lỗ và R:R cho vàng, forex, crypto.' },
      ea: { t: 'Bot EA', d: 'Nhận EA giao dịch tự động, kèm gợi ý VPS để chạy 24/7.' },
      fund: { t: 'Trade Quỹ', d: 'Giao dịch tài khoản quỹ: luật chơi, rủi ro và tư vấn chọn quỹ.', isNew: true },
      gold: { t: 'Giá Vàng', d: 'Giá vàng SJC, PNJ, DOJI và thế giới, cập nhật mỗi 5 phút.', isNew: true },
      academy: { t: 'Học Viện', d: 'Lộ trình CFD cơ bản, có bài kiểm tra, lưu tiến độ.' },
      lib: { t: 'Thư Viện', d: 'Sách và bài đọc về giao dịch, đọc trực tuyến miễn phí.' },
      tools: { t: 'Công Cụ Trader', d: 'Khối lượng vào lệnh, giờ giao dịch, lịch kinh tế, mô hình nến.' },
      ai: { t: 'So Sánh Sàn', d: 'Đối chiếu dữ kiện về sàn và dịch vụ hoàn phí, kèm nguồn.' },
      cmp: { t: 'So Sánh Hoàn Phí', d: 'Mức hoàn của Exness, XM và Vantage đặt cạnh nhau.' },
      app: { t: 'BackComTrader App', d: 'Theo dõi hoàn phí theo sàn, theo ngày và rút về ví.' } },
    cyc: { aria: 'Vòng hoàn phí: sàn trả hoa hồng IB cho BackComTrader, BackComTrader hoàn đến 100% cho bạn, bạn giao dịch và trả phí cho sàn', k: 'Bạn nhận lại', per: '/tháng', cap: (n, b) => `ví dụ ${n} lot trên ${b}`,
      broker: ['Sàn giao dịch', 'Exness · XM · Vantage'], bct: ['BackComTrader', 'IB chính thức'], you: ['Bạn', 'Đăng ký bằng mã đối tác BackComTrader'],
      e1: 'Sàn trả hoa hồng IB', e2: 'Hoàn đến 100% cho bạn', e3: 'Bạn giao dịch, nhận lại phí' },
    how: { k: 'Cách hoạt động', youGet: 'Bạn nhận lại', vol: 'Khối lượng', rate: 'Mức hoàn', rx: 'Phiếu hoàn phí mẫu', paid: 'Trả về tài khoản mỗi ngày' },
    san: { k: 'Chọn sàn', price: 'Hoàn vàng (XAUUSD)', max: 'Hoàn tối đa', pay: 'Chu kỳ trả', to: 'Nhận vào', plat: 'Nền tảng', min: 'Nạp tối thiểu', sign: 'Đăng Ký', guide: 'Xem hướng dẫn chi tiết', featured: 'Đối Tác Ưu Tiên', guideH: 'Hướng dẫn mở tài khoản từng sàn', guideSub: 'Chọn sàn để xem các bước, mã đối tác và video hướng dẫn.' },
    cmp: { k: 'So sánh', back: 'Quay về ví bạn', lost: 'Mất vào phí', vs: 'VS' },
    stats: { k: 'Con số thật' },
    why: { k: 'Vì sao chọn', brokers: ['Hỗ Trợ 3 Sàn Forex', 'Exness, XM và Vantage: ba sàn đối tác chính thức, hoàn phí tự động trên cả ba.'], life: 'Hoàn Phí Trọn Đời' },
    tw: { k: 'Trader nói gì', feed: 'Cộng đồng BackComTrader', on: 'đang hoạt động', spot: 'Chia sẻ nổi bật' },
    blog: { k: 'Kiến thức', all: 'Tất Cả Bài Viết' },
    faq: { k: 'Hỏi đáp', help: 'Vẫn Còn Câu Hỏi?', helpSub: 'Đội ngũ BackComTrader trả lời trong vài phút qua Telegram, Zalo hoặc email.' },
    cta: { k: 'Bắt đầu', h2a: 'Bắt Đầu Nhận', h2b: 'Hoàn Phí Hôm Nay', sub: 'Chọn một trong 3 sàn đối tác, mở tài khoản qua mã BackComTrader và nhận hoàn phí ngay từ lot đầu tiên.', pick: 'Chọn sàn của bạn', perLot: 'hoàn vàng / lot' },
    pt: { k: 'Hợp tác' },
  },
  en: {
    chips: ['Rebates paid daily', 'Official IB partner'],
    h1a: 'Automatic Backcom', h1b: 'For Traders', tag: 'Up to 100% of the IB commission back / Free tools and knowledge', // owner hero 2026-12-04
    note: '(Applies when you trade through BackComTrader.vn partner codes)', promise: 'You focus on trading, we take care of your rebates.',
    lead: 'BackComTrader shares IB commission on eligible trades, with rates that vary by account type.',
    term: { sub: 'Exness · XM · Vantage — all wired into one BackComTrader account', hint: 'Trade on several brokers? Set the lots for each one; the total adds up in the middle.', acct: 'Account type', code: 'Partner code', month: 'Rebate / month', year: 'Per year', pick: 'Select', pickAria: 'Partner brokers', soon: 'Soon', soonAria: 'Partner brokers coming soon', rateK: 'Sample rebate (USD/lot)', total: 'per month', totalSr: 'Total rebate per month', yearTot: (v) => `≈ ${v} per year`, profAria: 'Monthly trading volume', profiles: ['Light trading', 'Moderate', 'High volume'], foot: 'Rebates are quoted on gold (XAUUSD) from each broker’s rebate table. Actual amount depends on symbol and account type.', ofIb: 'of IB commission' },
    ticker: 'Current rebates', turbo: 'Exness Turbo: +5% on trades ≤ 5 min',
    hub: { k: 'Ecosystem', h2: 'The BackComTrader Ecosystem', sub: 'Rebates, charts, signals, EA bots, an academy and trading tools: twelve services wired into one BackComTrader account.', core: 'One account · 12 services', colA: 'Trading', colB: 'Learning and tools', isNew: 'New',
      rebate: { t: 'Rebates (Backcom)', d: 'Up to 100% of the IB commission on Exness, XM and Vantage, paid daily.' },
      chart: { t: 'Chart', d: 'A TradingView-style chart: candles, indicators and drawing tools in your browser.', isNew: true },
      signal: { t: 'Signal', d: 'Multi-timeframe signals with entry, stop loss and R:R for gold, forex and crypto.' },
      ea: { t: 'EA Bot', d: 'Get an automated trading EA, with VPS suggestions to run it 24/7.' },
      fund: { t: 'Funded Trading', d: 'Trading a funded account: the rules, the risks and help choosing a program.', isNew: true },
      gold: { t: 'Gold Price', d: 'SJC, PNJ, DOJI and world gold prices, refreshed every 5 minutes.', isNew: true },
      academy: { t: 'Academy', d: 'Beginner and intermediate CFD courses with quizzes and saved progress.' },
      lib: { t: 'Library', d: 'Trading books and reading, free to read online.' },
      tools: { t: 'Trader Tools', d: 'Position size, market hours, economic calendar, candlestick patterns.' },
      ai: { t: 'Forex Broker Comparisons', d: 'Compare brokers and rebate services using sourced facts.' },
      cmp: { t: 'Rebate Comparison', d: 'Exness, XM and Vantage rebates side by side.' },
      app: { t: 'BackComTrader App', d: 'Track rebates by broker and by day, then withdraw to your wallet.' } },
    cyc: { aria: 'The rebate cycle: the broker pays the IB commission to BackComTrader, BackComTrader returns up to 100% to you, you trade and pay fees to the broker', k: 'You get back', per: '/month', cap: (n, b) => `e.g. ${n} lots on ${b}`,
      broker: ['Broker', 'Exness · XM · Vantage'], bct: ['BackComTrader', 'Official IB'], you: ['You', 'Signed up with a BackComTrader partner code'],
      e1: 'Broker pays the IB commission', e2: 'Up to 100% back to you', e3: 'You trade and get fees back' },
    how: { k: 'How it works', youGet: 'You get back', vol: 'Volume', rate: 'Rebate rate', rx: 'Sample rebate slip', paid: 'Paid to your account daily' },
    san: { k: 'Pick a broker', price: 'Gold rebate (XAUUSD)', max: 'Max rebate', pay: 'Payout', to: 'Paid to', plat: 'Platforms', min: 'Minimum deposit', sign: 'Sign Up', guide: 'Read the full guide', featured: 'Priority Partner', guideH: 'Account guide for each broker', guideSub: 'Pick a broker to see the steps, the partner code and the video guide.' },
    cmp: { k: 'Compare', back: 'Back to your wallet', lost: 'Lost to fees', vs: 'VS' },
    stats: { k: 'Real numbers' },
    why: { k: 'Why us', brokers: ['3 Forex Brokers Supported', 'Exness, XM and Vantage: three official partner brokers, rebates paid automatically on all three.'], life: 'Lifetime Rebates' },
    tw: { k: 'What traders say', feed: 'BackComTrader community', on: 'active now', spot: 'Featured story' },
    blog: { k: 'Learn', all: 'All Posts' },
    faq: { k: 'FAQ', help: 'Still Have Questions?', helpSub: 'The BackComTrader team answers within minutes on Telegram or by email.' },
    cta: { k: 'Get started', h2a: 'Start Getting', h2b: 'Rebates Today', sub: 'Pick one of the 3 partner brokers, open your account with the BackComTrader code and get rebates from your very first lot.', pick: 'Pick your broker', perLot: 'gold rebate / lot' },
    pt: { k: 'Partners' },
  },
};

const ARROW = (s = 16) => ico.arrow({ size: s });

// ---------- data: the 3 supported brokers with their account types (XAUUSD rebate per lot from src/data/brokers.json) ----------
// These are the build-time values. assets/js/broker-live.js replaces them with the admin-edited ones from
// GET /api/public/brokers (same markup, no layout shift): the terminal through its own hooks ([data-calc-card], option
// data-per, then the 'brokers:live' event re-runs the maths in home-v3.js), the other sections through data-bl="<slug>"
// scopes + data-bl-f fields (per, tier, ib); partner codes and signup links are swapped by value everywhere.
let BROKERS = null;
function brokerRecords(ctx) { return BROKERS || (BROKERS = JSON.parse(readFileSync(join(ctx.root, 'src/data/brokers.json'), 'utf8')).brokers || {}); }
export function terminalBrokers(ctx, d, lang) {
  const recs = brokerRecords(ctx);
  const calc = (d.calc?.brokers || []).filter((b) => b.market === 'forex' && b.perLot);
  const cards = (d.ex?.groups || []).flatMap((g) => g.cards || []);
  return SUPPORTED.map((slug) => {
    const rec = recs[slug]; if (!rec) return null;
    const i = rec.i18n?.[lang] || rec.i18n?.vi || {}; const hub = rec.hub?.[lang] || rec.hub?.vi || {};
    const c = calc.find((b) => venueOf(b.name) === slug);
    const card = cards.find((x) => venueOf(x.name) === slug) || null;
    const xau = (i.rebates?.rows || []).find((r) => r.symbol === 'XAUUSD');
    const tiers = (i.rebates?.tiers || []).filter((t) => xau && typeof xau.cells?.[t.key] === 'number').map((t) => ({ key: t.key, label: t.label, perLot: xau.cells[t.key] }));
    const perLot = c?.perLot ?? hub.gold?.amount ?? tiers[0]?.perLot ?? 0;
    const def = tiers.find((t) => t.key === hub.gold?.tierKey && t.perLot === perLot) || tiers.find((t) => t.perLot === perLot) || null;
    if (!def) tiers.unshift({ key: 'default', label: hub.gold?.label || 'Standard', perLot });
    return {
      slug, name: c?.name || hub.name || i.name, perLot, url: c?.url || hub.go?.url || '#san',
      logo: c?.logo ? img(c.logo) : (hub.logo || ''), tiers, tier: (def || tiers[0]).key,
      code: hub.go?.code || card?.code?.code || '', card,
      detail: `/${lang}/broker/${slug}`,
    };
  }).filter(Boolean);
}

function codeChip(code, label, ui, copied) {
  return `<button type="button" data-md-skip data-track="copy_code" data-track-code="${esc(code)}" class="xp-code v3-code" data-copy-code="${esc(code)}" data-copied="${esc(copied)}" data-copy-label="${esc(ui.copy)}" aria-label="${esc(`${label} ${code}`)}"><span class="xp-code__lbl">${esc(label)}</span><span class="xp-code__val">${esc(code)}</span><span class="xp-code__btn"><span class="xp-code__ic">${ico.copy()}</span><span class="xp-code__ok">${ico.check({ size: 12, sw: 2.4 })}</span><span aria-live="polite" class="xp-code__txt">${esc(ui.copy)}</span></span></button>`;
}

// ---------- Rebate network (owner 2026-12-05, co-owner mockup "Backcom thong minh"): a data-driven broker diagram ----------
// Top: "Sắp mở" slots for future brokers (CALC_SLOTS minus the supported ones). Then one node per supported broker
// (src/config/brokers.mjs SUPPORTED + VENUES[slug].color), each wired with an animated current in its brand colour into the
// BackComTrader donut: segments = each broker's share of the total, centre = total per month (sum of all brokers).
// Under it: trading profiles (set every broker's lots at once) and one row per broker with its own lots slider, account
// type (live $/lot), partner code, year figure and CTA (/{lang}/go/<broker>). Formula per broker unchanged from the source
// RebateCalc: month = lots × $/lot, year = 12 × month, rounded to $1. Adding a broker = adding its slug + data.
// Hooks kept for assets/js/broker-live.js: [data-terminal] cfg.brokers[i].name, [data-calc-card] (the row) with .bct-name,
// .bct-logo img, .bct-meta and select[data-acct] (options carry data-per); nodes are data-bl scopes (name / logo).
const CALC_SLOTS = 10; // diagram capacity: SUPPORTED brokers + "Sắp mở" placeholders (never fewer than 3 placeholders)
const CALC_WEIGHT = { exness: 6, xm: 3, vantage: 1 }; // share of a profile's lots per broker (mockup 30 / 15 / 5); others 1
const CALC_PROFILES = [10, 50, 250]; // total lots per month: light / medium / heavy trader (default: medium)
const GOLD = '#FFC72C';
function calcSplit(list, total) {
  const w = list.map((b) => CALC_WEIGHT[b.slug] || 1); const sum = w.reduce((a, x) => a + x, 0) || 1;
  return w.map((x) => Math.round((total * x) / sum));
}
function terminal(ctx, d, lang, list) {
  const t = T[lang].term; const ui = d.calcUi; const c = d.calc;
  const estF = (e) => (lang === 'vi' ? `Ước tính theo mức hoàn ${e}. Số thực tế tùy cặp tiền và loại tài khoản.` : `Estimate at ${e}. Actual amount depends on symbol and account type.`);
  const ctaWith = (v, n) => (lang === 'vi' ? `Nhận ~${v}/tháng với ${n}` : `Get ~${v}/month with ${n}`);
  const pay = (O) => Math.max(0.5, Math.min(1.6, 1.6 - 0.32 * Math.log10(1 + O))).toFixed(2) + 's';
  const per = (v) => `$${v}${ui.perLot}`;
  const prof = CALC_PROFILES.map((tot) => calcSplit(list, tot)); const lots0 = prof[1];
  const go = (b) => `/${lang}/go/${b.slug}`;
  const color = (b) => VENUES[b.slug]?.color || GOLD;
  const logo = (b) => b.logo || `/assets/img/brand/brokers/${b.slug}.webp`;
  const months = list.map((b, i) => lots0[i] * b.perLot); const total = months.reduce((a, x) => a + x, 0);
  const cfg = { lang, perLotSuffix: ui.perLot, suffixForex: c.suffixForex, calcCta: ui.calcCta, t: { estF: estF('{x}'), cta: ctaWith('{v}', '{n}'), year: t.yearTot('{v}') },
    brokers: list.map((b) => ({ name: b.name, slug: b.slug, perLot: b.perLot, url: go(b) })) };
  const copied = lang === 'vi' ? 'Đã Sao Chép' : 'Copied';
  const slots = Math.max(3, CALC_SLOTS - list.length);
  const node = (b, i) => `<li><button type="button" class="bdx-node${i === 0 ? ' is-sel' : ''}" data-chip="${i}" data-bl="${esc(b.slug)}" aria-pressed="${i === 0}" aria-controls="bdx-row-${esc(b.slug)}" aria-label="${esc(`${t.pick} ${b.name}`)}" style="--bc:${color(b)}">
      <span class="bdx-node__logo"><img src="${esc(logo(b))}" alt="" width="40" height="40" decoding="async" data-bl-f="logo"></span>
      <span class="bdx-node__name" data-bl-f="name">${esc(b.name)}</span>
      <span class="bdx-node__amt num" data-node-month>${fmtInt(months[i], lang)}</span>
      <span class="bdx-node__lots num" data-node-lots>${lots0[i]} ${esc(c.suffixForex)}</span>
      <span class="bdx-node__port" aria-hidden="true"></span>
    </button></li>`;
  const row = (b, i) => {
    const L = lots0[i]; const O = L * b.perLot; const sel = i === 0; const id = `bc-calc-lots-${b.slug}`;
    const cb = b.card?.cashback?.val; const payout = b.card?.facts?.payout;
    const meta = [cb ? `${cb} ${t.ofIb}` : '', payout || ''].filter(Boolean).join(' · ');
    return `<li class="bct-card bdx-row${sel ? ' is-sel' : ''}" id="bdx-row-${esc(b.slug)}" data-calc-card="${i}" aria-current="${sel}" style="--bc:${color(b)}">
      <div class="bdx-row__head">
        <button type="button" class="bct-pick" data-row-pick aria-expanded="${sel}"><span class="bct-logo"><img src="${esc(logo(b))}" alt="" width="44" height="44" decoding="async"></span><span class="bct-name">${esc(b.name)}</span></button>
        <p class="bdx-row__val"><span class="num" data-calc-qty>${L} ${esc(c.suffixForex)}</span><span aria-hidden="true">·</span><b class="num"><span aria-hidden="true" data-calc-month>${fmtInt(O, lang)}</span><span class="sr-only" aria-live="${sel ? 'polite' : 'off'}" data-calc-month-sr>${fmtInt(O, lang)}</span></b></p>
      </div>
      <label for="${id}" class="bcx-lbl bdx-lbl"><span class="bcx-lbl__t">${esc(c.labelForex)}</span></label>
      <input id="${id}" type="range" min="0" max="500" step="1" value="${L}" class="bc-range bct-range bdx-range" style="--p:${(L / 500) * 100}%;--pn:${L / 500}" data-calc-range aria-valuetext="${L} ${esc(c.suffixForex)}">
      <div class="bdx-row__rate"><span class="bct-k">${esc(t.rateK)}</span><span class="bct-rate num" data-calc-rate>${esc(per(b.perLot))}</span>
        <span class="bct-sel"><select data-acct aria-label="${esc(`${t.acct} ${b.name}`)}">${b.tiers.map((x) => `<option value="${esc(x.key)}" data-per="${x.perLot}"${x.key === b.tier ? ' selected' : ''}>${esc(x.label)} · $${x.perLot}</option>`).join('')}</select>${ico.chev({ size: 14 })}</span></div>
      <div class="bdx-row__more" data-row-more>
        <div class="bdx-row__sum">
          <span aria-hidden="true" class="bct-pay" data-calc-pay style="--pay:${pay(O)}"></span>
          <div><p class="bct-k">${esc(t.year)}</p><p class="bct-year num"><span aria-hidden="true" data-calc-year>${fmtInt(12 * O, lang)}</span><span class="sr-only" aria-live="${sel ? 'polite' : 'off'}" data-calc-year-sr>${fmtInt(12 * O, lang)}</span></p></div>
          ${meta ? `<p class="bct-meta">${esc(meta)}</p>` : ''}
        </div>
        <p class="bct-est" data-calc-est>${esc(estF(per(b.perLot)))}</p>
        ${b.code ? `<div class="bct-code">${codeChip(b.code, t.code, ui, copied)}</div>` : ''}
        <a href="${esc(go(b))}" target="_blank" rel="nofollow noopener" data-track="broker_signup" data-track-broker="${esc(b.name)}" data-track-lots="${L}" class="v3-btn v3-btn--gold v3-btn--block bct-cta" data-calc-cta><span data-calc-cta-t>${esc(ctaWith(fmtInt(O, lang), b.name))}</span>${ARROW()}</a>
      </div>
    </li>`;
  };
  const R = 84; const C = 2 * Math.PI * R;
  return `<div class="bct bdx" data-terminal='${esc(JSON.stringify(cfg))}' data-md-skip>
    <div class="bdx-head">
      <div class="bct-title"><p class="bct-title__t"><span aria-hidden="true" class="bct-live"></span>${esc(d.hero.calcTitle)}</p><p class="bct-title__s">${esc(t.sub)}</p></div>
      <p class="bdx-hint">${esc(t.hint)}</p>
    </div>
    <div class="bdx-grid">
      <div class="bdx-net" data-net>
        <ul class="bdx-soon" aria-label="${esc(t.soonAria)}">${Array.from({ length: slots }, () => `<li class="bdx-soon__chip"><span class="bdx-soon__dot" aria-hidden="true"></span>${esc(t.soon)}</li>`).join('')}</ul>
        <ul class="bdx-nodes" style="--n:${list.length}" aria-label="${esc(t.pickAria)}">${list.map(node).join('')}</ul>
        <svg class="bdx-wires" aria-hidden="true" data-wires></svg>
        <div class="bdx-core" data-core>
          <span class="bdx-core__halo" aria-hidden="true"></span>
          <svg class="bdx-donut" viewBox="0 0 200 200" aria-hidden="true"><circle class="bdx-donut__track" cx="100" cy="100" r="${R}"/>${list.map((b, i) => `<circle class="bdx-seg" data-seg="${i}" cx="100" cy="100" r="${R}" stroke="${color(b)}" stroke-dasharray="0 ${C.toFixed(2)}"/>`).join('')}<circle class="bdx-donut__inner" cx="100" cy="100" r="70"/></svg>
          <div class="bdx-core__txt">
            <p class="bdx-core__brand">${brandMark(18)}<span>${esc(BRAND.name)}</span></p>
            <p class="bdx-core__total num"><span aria-hidden="true" data-calc-total>${fmtInt(total, lang)}</span><span class="sr-only" aria-live="polite" data-calc-total-sr>${esc(`${t.totalSr} ${fmtInt(total, lang)}`)}</span></p>
            <p class="bdx-core__per">${esc(t.total)}</p>
            <p class="bdx-core__yr num" data-calc-total-year>${esc(t.yearTot(fmtInt(12 * total, lang)))}</p>
          </div>
        </div>
      </div>
      <div class="bdx-ctrl">
        <div class="bdx-prof" role="group" aria-label="${esc(t.profAria)}">${t.profiles.map((p, k) => `<button type="button" data-profile="${prof[k].join(',')}" aria-pressed="${k === 1}"><span>${esc(p)}</span><small class="num">~${CALC_PROFILES[k]} ${esc(c.suffixForex)}</small></button>`).join('')}</div>
        <ol class="bdx-rows">${list.map(row).join('')}</ol>
      </div>
    </div>
    <p class="bct-foot">${esc(t.foot)}</p>
  </div>`;
}

// ---------- 01 ecosystem constellation (owner 2026-12-05): BackComTrader core, 12 service nodes wired into it ----------
// Desktop: two columns of nodes flank the core; assets/js/pages/home-v3.js draws a gold curve from each node to the core
// (dash particles flow while in view; hover / focus lights the node's wire). Phones: core on top, a 2-column node grid on
// a gold bus line. Copy Trade is gone on purpose (owner); the tools row keeps the trader-tool links.
function ecoNodes(lang) {
  const h = T[lang].hub; const L = (p) => `/${lang}${p}`; const app = (p) => (lang === 'vi' ? `/vi/app${p}` : `/app${p}`);
  return [
    ['rebate', `/${lang}/broker`, 'bc-ic-rebate'], ['chart', L('/tools/chart'), 'bc-ic-chart-tool'], ['signal', L('/tools/chart?tab=signal'), 'bc-ic-forex'],
    ['ea', app('/bot-ea'), 'bc-ic-ea-bot'], ['fund', app('/trade-quy'), 'bc-ic-trophy'], ['gold', lang === 'vi' ? '/vi/gia-vang' : '/en/gold-price', 'bc-ic-coins'],
    ['academy', app('/hoc-vien'), 'bc-ic-academy'], ['lib', L('/library'), 'bc-ic-library'], ['tools', L('/tools'), 'bc-ic-calculator'],
    ['ai', geoHubIndex(lang), 'bc-ic-brokers'], ['cmp', L('/so-sanh-hoan-phi-cac-san'), 'bc-ic-compare'], ['app', app('/install'), 'bc-ic-app'],
  ].map(([k, href, icon]) => ({ k, href, icon, ...h[k] }));
}
function accessTiers(lang) {
  const vi = lang === 'vi';
  const appBase = vi ? '/vi/app' : '/app';
  const access = vi ? [
    ['Khách', 'Không cần đăng ký', 'Xem biểu đồ, giá vàng, thư viện, công cụ trader, so sánh sàn, so sánh hoàn phí và hướng dẫn cài App.', 'Khám phá ngay'],
    ['Thành viên', 'Đăng ký BackComTrader miễn phí', 'Đăng nhập để xem Signal trên Biểu đồ.', 'Đăng ký miễn phí'],
    ['Trader liên kết', 'Xác minh tài khoản sàn', 'Thêm Bot EA, Học viện và tải tệp chỉ báo.', 'Xác minh tài khoản'],
    ['Đối tác IB', 'Xác minh IB', 'Mở toàn bộ tài nguyên và video đào tạo riêng cho IB.', 'Đăng ký làm đối tác'],
  ] : [
    ['Guest', 'No sign-up required', 'Explore charts, gold prices, the library, trading tools, broker and rebate comparisons, and the app installation guide.', 'Explore now'],
    ['Member', 'Create a free BackComTrader account', 'Sign in to view signals on the chart.', 'Sign up for free'],
    ['Linked trader', 'Verify your broker account', 'Unlock the EA bot, the Academy, and indicator downloads.', 'Verify your account'],
    ['IB partner', 'Verify your IB status', 'Access all resources and dedicated IB training videos.', 'Apply as a partner'],
  ];
  const actions = [
    ['bc-ic-chart-tool', '#h3-hub-t'],
    ['bc-ic-community', `${appBase}/register?skipIntro=true`],
    ['bc-ic-account-check', `${appBase}/rebates/connect?type=forex`],
    ['bc-ic-partner', `/${lang}/partner#pt-form`],
  ];
  return `<section class="v3-wrap hxe-access" aria-labelledby="hxe-access-title">
    <div class="hxe-access__panel">
      <h3 id="hxe-access-title">${vi ? 'Đặc quyền theo tài khoản' : 'Access by account type'}</h3>
      <ol class="hxe-access__tiers" role="list">${access.map(([title, condition, text, cta], i) => {
        const [icon, href] = actions[i];
        return `<li class="hxe-access__tier">
          <div class="hxe-access__top">
            <span class="hxe-access__icon">${muse(icon, 44)}</span>
            <span class="hxe-access__level">${vi ? 'Cấp' : 'Level'} ${i + 1}</span>
          </div>
          <h4>${esc(title)}</h4>
          <p class="hxe-access__condition">${esc(condition)}</p>
          <p class="hxe-access__benefits">${esc(text)}</p>
          <a class="v3-btn ${i === 1 ? 'v3-btn--gold' : 'v3-btn--line'} hxe-access__cta" href="${esc(href)}"><span>${esc(cta)}</span>${ARROW(16)}</a>
        </li>`;
      }).join('')}</ol>
      <div class="hxe-access__help">
        <a href="${appBase}/bot-ea#check-account">${vi ? 'Đã có tài khoản sàn? Kiểm tra để dùng Bot EA' : 'Already have a broker account? Check EA access'} ${ARROW(14)}</a>
        ${vi ? '<a href="/vi/blog/kien-thuc/bieu-do-mien-phi">Hướng dẫn Chart miễn phí ' + ARROW(14) + '</a>' : ''}
      </div>
    </div>
  </section>`;
}

function ecoSection(d, lang) {
  const h = T[lang].hub; const tl = d.tools; const nodes = ecoNodes(lang); const half = Math.ceil(nodes.length / 2);
  const node = (n, i) => `<li><a href="${esc(n.href)}" class="hxe-node" data-eco-i="${i}" style="--i:${i % half}">
      <span class="hxe-node__ic">${muse(n.icon, 56, 'hxe-node__img')}</span>
      <span class="hxe-node__body"><span class="hxe-node__t">${esc(n.t)}${n.isNew ? `<em class="v3-new">${esc(h.isNew)}</em>` : ''}</span><span class="hxe-node__d">${esc(n.d)}</span></span>
      <span class="hxe-node__port" aria-hidden="true"></span>
    </a></li>`;
  return `<section class="v3-sec h3-eco" aria-labelledby="h3-hub-t">
    <div class="v3-wrap v3-head">${kick(1, h.k)}<div class="v3-head__row"><h2 id="h3-hub-t" class="v3-h2" data-rv>${esc(h.h2)}</h2><p class="v3-lead" data-rv>${esc(h.sub)}</p></div></div>
    <div class="v3-wrap--wide hxe" data-eco>
      <svg class="hxe-wires" aria-hidden="true" data-eco-wires></svg>
      <div class="hxe-core" data-eco-core>
        <span class="hxe-core__ring" aria-hidden="true"></span><span class="hxe-core__ring hxe-core__ring--2" aria-hidden="true"></span>
        <span class="hxe-core__mark">${brandMark(56)}</span>
        <p class="hxe-core__name">${esc(BRAND.name)}</p>
        <p class="hxe-core__k">${esc(h.core)}</p>
      </div>
      <ul class="hxe-col hxe-col--l" aria-label="${esc(h.colA)}">${nodes.slice(0, half).map((n, i) => node(n, i)).join('')}</ul>
      <ul class="hxe-col hxe-col--r" aria-label="${esc(h.colB)}">${nodes.slice(half).map((n, i) => node(n, i + half)).join('')}</ul>
    </div>
    ${accessTiers(lang)}
    ${tl?.items?.length ? `<nav class="v3-wrap hxe-tools" aria-label="${esc(tl.h2)}"><p class="hxe-tools__t">${esc(tl.h2)}</p><ul>${tl.items.map((x) => `<li><a href="${esc(x.href)}">${esc(x.text.split(/\s[—:]\s/)[0])}</a></li>`).join('')}<li><a href="${esc(tl.more.href)}" class="is-more">${esc(tl.more.text)} ${ARROW(14)}</a></li></ul></nav>` : ''}
  </section>`;
}

// ---------- 02 "Backcom là gì?": intro + the rebate cycle diagram, frameless timeline below ----------
// The cycle (owner 2026-12-05): Broker → (pays the IB commission) → BackComTrader → (up to 100% back) → You → (you trade,
// pay fees) → Broker, three nodes on a gold orbit with moving dots; centre = 50 lot × the live Exness $/lot (home-v3.js
// recomputes it on 'brokers:live'). Phones: the same list stacked vertically on a rail with a loop-back line.
function cycle(d, lang, list) {
  const t = T[lang].cyc; const b = list[0]; const lots = 50;
  const amt = b ? fmtInt(lots * b.perLot, lang) : (d.what.amount || '').replace(/^\+/, '');
  const S = 520; const c = S / 2; const R = 190; const rad = (a) => (a * Math.PI) / 180;
  const pt = (a, r = R) => [c + r * Math.cos(rad(a)), c + r * Math.sin(rad(a))];
  const pct = (a) => { const [x, y] = pt(a); return `--x:${((x / S) * 100).toFixed(2)}%;--y:${((y / S) * 100).toFixed(2)}%`; };
  // nodes at -90 / 30 / 150 deg; arcs between them leave a 24 deg gap around each node; arrows point clockwise
  const arc = (a0, a1) => { const [x0, y0] = pt(a0 + 24); const [x1, y1] = pt(a1 - 24); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const arcs = [[-90, 30], [30, 150], [150, 270]].map(([a0, a1]) => arc(a0, a1));
  const icon = (k) => (k === 'bct' ? `<span class="cy-node__ic cy-node__ic--brand">${brandMark(40)}</span>` : `<span class="cy-node__ic">${muse(k === 'broker' ? 'bc-ic-brokers' : 'bc-ic-step-register', 56, 'cy-node__img')}</span>`);
  const items = [
    ['node', -90, 'broker', t.broker], ['edge', -30, '', t.e1], ['node', 30, 'bct', t.bct],
    ['edge', 90, '', t.e2], ['node', 150, 'you', t.you], ['edge', 210, '', t.e3],
  ];
  return `<figure class="cy" data-cycle data-cy-slug="${esc(b?.slug || '')}" data-cy-lots="${lots}" data-rv="rise" aria-label="${esc(t.aria)}">
      <div class="cy-stage">
        <svg class="cy-ring" viewBox="0 0 ${S} ${S}" aria-hidden="true">
          <defs><marker id="cy-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L8 5 L1 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
          <circle class="cy-orbit" cx="${c}" cy="${c}" r="${R + 34}"/><circle class="cy-orbit cy-orbit--in" cx="${c}" cy="${c}" r="${R - 58}"/>
          ${arcs.map((p, i) => `<path id="cy-arc-${i}" class="cy-arc" d="${p}"/><path class="cy-arc__glow" d="${p}"/><path class="cy-arc__run" d="${p}" marker-end="url(#cy-arrow)"/>`).join('')}
          ${arcs.map((_, i) => `<circle class="cy-dot" r="4.5"><animateMotion dur="3.2s" begin="${(i * 0.45).toFixed(2)}s" repeatCount="indefinite" rotate="auto"><mpath href="#cy-arc-${i}"/></animateMotion></circle>`).join('')}
        </svg>
        <div class="cy-center"><p class="cy-center__k">${esc(t.k)}</p><p class="cy-center__amt num"><span data-cy-amt data-countup="+${esc(amt)}">+${esc(amt)}</span><span class="cy-center__per">${esc(t.per)}</span></p><p class="cy-center__cap">${esc(t.cap(lots, b?.name || 'Exness'))}</p></div>
        <ol class="cy-list">${items.map(([kind, a, k, x]) => (kind === 'node'
          ? `<li class="cy-node cy-node--${k}" style="${pct(a)}">${icon(k)}<span class="cy-node__t">${esc(x[0])}</span><span class="cy-node__s">${esc(x[1])}</span></li>`
          : `<li class="cy-edge" style="${pct(a)}"><span class="cy-edge__arrow" aria-hidden="true">${ARROW(12)}</span>${esc(x)}</li>`)).join('')}</ol>
      </div>
    </figure>`;
}

// ---------- 02 how it works: intro + the rebate cycle diagram on top, frameless horizontal timeline below ----------
// v3 (owner feedback 2026-12-02 #4): no step cards. Each step is a big outlined numeral on a gold rail with its Muse icon.
// Owner 2026-12-05: the sample rebate slip became the rebate cycle diagram (cycle() above).
function how(d, lang, list) {
  const w = d.what; const st = d.steps; const t = T[lang].how;
  const icons = ['bc-ic-step-register', 'bc-ic-step-link', 'bc-ic-step-receive'];
  const rates = lang === 'vi'
    ? { url: '/vi/forex', text: 'Xem mức hoàn phí Forex và cách đăng ký' }
    : { url: '/en/so-sanh-hoan-phi-cac-san', text: 'Compare Forex rebate rates' };
  const cta = (a, i) => `<a href="${esc(a.href)}" class="v3-btn ${i === 0 ? 'v3-btn--gold' : 'v3-btn--line'}">${esc(a.text)}${i === 0 ? ARROW() : ''}</a>`;
  return `<section class="v3-sec v3-band h3-how" aria-labelledby="h3-how-t">
    <div class="v3-wrap h3-how__top">
      <div class="h3-how__intro">${kick(2, t.k)}<h2 id="h3-how-t" class="v3-h2" data-rv>${esc(w.h2)}</h2><div class="v3-lead h3-how__lead" data-rv>${w.p.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="h3-how__ctas" data-md-skip>${w.ctas.map(cta).join('')}</div><p class="h3-how__read">${w.read?.href ? `${esc(w.readLabel)} <a href="${esc(w.read.href)}">${esc(w.read.text)}</a> · ` : ''}<a href="${rates.url}">${rates.text}</a></p></div>
      ${cycle(d, lang, list)}
    </div>
    <div class="v3-wrap h3-tl-wrap">
      <div class="h3-tl__head"><h3 class="h3-tl__h" data-rv>${esc(st.h2)}</h3>${st.foot ? `<p class="h3-tl__foot" data-rv><span class="h3-tl__foot-ic">${ico.check({ size: 11 })}</span>${esc(st.foot[0])} — <b>${esc(st.foot[1])}</b></p>` : ''}</div>
      <ol class="h3-tl" data-v3-timeline>
        ${st.items.map((it, i) => `<li class="h3-tl__node bc-spot" data-rv="rise" style="--i:${i}"><div class="h3-tl__mark"><span class="h3-tl__n num" aria-hidden="true">${esc(it.n)}</span><span class="h3-tl__dot" aria-hidden="true"></span>${muse(icons[i] || 'bc-ic-rebate', 72, 'h3-tl__img')}</div><h4><span class="sr-only">${esc(it.n)}. </span>${esc(it.title)}</h4><p>${localizeHtml(it.desc)}</p></li>`).join('')}
      </ol>
    </div>
  </section>`;
}

// ---------- 03 #san: pricing triptych of the 3 brokers + the per-broker guide (exchange picker) ----------
function san(d, lang, list, exchangeSection) {
  const t = T[lang].san; const ui = d.calcUi; const copied = lang === 'vi' ? 'Đã Sao Chép' : 'Copied';
  const feat = Math.max(0, list.findIndex((b) => b.card?.priority)); // one featured column: the first priority partner
  const col = (b, i) => {
    const c = b.card || {}; const f = c.facts || {}; const isF = i === feat;
    const hi = (c.rows || []).find((e) => e.hi)?.val; const tier = b.tiers.find((x) => x.key === b.tier);
    const primary = (c.cta || []).find((e) => e.primary)?.href || b.url;
    const rows = [[t.max, hi && hi.replace(/^[^$\d≈~]*?(?=[$\d≈~])/, '')], [t.pay, f.payout], [t.to, f.method], [t.plat, (f.platforms || []).join(' · ')], [t.min, f.minimum]].filter((r) => r[1]);
    return `<li class="v3-panel h3-plan${isF ? ' v3-panel--gold is-featured' : ''}" data-rv="rise" style="--i:${i}" data-bl="${esc(b.slug)}">
      ${isF && c.priority ? `<p class="h3-plan__badge">${esc(t.featured)}</p>` : ''}
      <div class="h3-plan__head">${b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}" width="56" height="56" loading="lazy" decoding="async" class="h3-plan__logo">` : ''}<div><h3 class="h3-plan__name">${esc(b.name)}</h3>${c.cashback?.val ? `<p class="h3-plan__sub" data-bl-f="ib">${esc(c.cashback.val)} ${esc(T[lang].term.ofIb)}</p>` : ''}</div></div>
      <div class="v3-inset h3-plan__price"><p class="h3-plan__k">${esc(t.price)}</p><p class="h3-plan__v num" data-bl-f="per">$${b.perLot}<span>${esc(ui.perLot)}</span></p>${tier ? `<p class="h3-plan__tier" data-bl-f="tier">${esc(tier.label)}</p>` : ''}</div>
      <dl class="h3-plan__rows">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${b.code ? codeChip(b.code, T[lang].term.code, ui, copied) : ''}
      <a href="${esc(primary)}" target="_blank" rel="nofollow noopener" class="v3-btn ${isF ? 'v3-btn--gold' : 'v3-btn--line'} v3-btn--block">${esc(t.sign)} ${esc(b.name)} ${ARROW()}</a>
      <a href="${esc(b.detail)}" class="h3-plan__more">${esc(t.guide)} ${ARROW(14)}</a>
    </li>`;
  };
  return `<section id="san" class="v3-sec h3-san" aria-labelledby="h3-san-t">
    <div class="v3-wrap v3-head">${kick(3, t.k)}<div class="v3-head__row"><h2 id="h3-san-t" class="v3-h2" data-rv>${esc(d.ex.title)}</h2><div data-rv><p class="v3-lead">${esc(d.ex.sub)}</p><a href="${esc(d.exHead.allHref)}" class="v3-link">${esc(d.exHead.allText)} ${ARROW(14)}</a></div></div></div>
    <ol class="v3-wrap h3-plans">${list.map(col).join('')}</ol>
    <div class="v3-wrap h3-guide">
      <div class="h3-guide__head" data-rv><h3 class="v3-h3">${esc(t.guideH)}</h3><p>${esc(t.guideSub)}</p></div>
      <div data-rv>${exchangeSection(d, lang).replace('aria-orientation="vertical"', 'aria-orientation="horizontal"')}</div>
    </div>
  </section>`;
}

// ---------- 04 compare: "duel" (owner feedback 2026-12-02 #3: not backcom.io's 3-column table) ----------
// Two facing panels: direct / KOL (dim, left) vs BackComTrader (gold, raised, right) with a VS medallion, a shared lots
// switch on top and a wallet meter in each panel. Same data, formula and hooks as the source CompareRows (home.js
// compare(): [data-cmp] config, [data-lots] radios, [data-cmp-scale|month|year|miss]).
function cmpDuel(d, lang) {
  const cmp = d.cmp; const bad = cmp.cards.find((e) => e.kind === 'bad'); const good = cmp.cards.find((e) => e.kind !== 'bad');
  const t = T[lang].cmp;
  const k = lang === 'vi'
    ? { compare: 'So Sánh', kol: 'Trực Tiếp / KOL', scale: ['Trader cá nhân', 'Trader tích cực', 'Trader chuyên nghiệp'], month: 'Bạn nhận lại mỗi tháng', per: '/tháng', est: (e, x) => `Ước tính · ${e} ${x}/lot`, year: (e) => `≈ ${e} mỗi năm`, miss: (e) => `Bỏ lỡ ≈ ${e} mỗi tháng`, crit: ['Hoa Hồng', 'Phí Giao Dịch', 'Hoàn Lại', 'Minh Bạch'] }
    : { compare: 'Compare', kol: 'Direct / KOL', scale: ['Casual trader', 'Active trader', 'Pro trader'], month: 'You get back per month', per: '/mo', est: (e, x) => `Estimate · ${e} ${x}/lot`, year: (e) => `≈ ${e} per year`, miss: (e) => `Missing out on ≈ ${e} a month`, crit: ['Commission', 'Your Fees', 'Getting It Back', 'Transparency'] };
  const j = d.calc.brokers.find((e) => e.market === 'forex' && e.perLot);
  const lotsOpts = [10, 50, 200]; const sel = 1; const N = j ? lotsOpts[sel] * j.perLot : null;
  const n = Math.max(bad.items.length, good.items.length);
  const cfg = { perLot: j?.perLot, lang, scale: k.scale, per: k.per, t: { year: k.year('{v}'), miss: k.miss('{v}'), lot: ' lot' } };
  const row = (ok, txt, a) => `<li class="cmp-row h3-duel__row"><span class="cmp-ic${ok ? ' is-ok' : ''}">${ok ? ico.check() : ico.x()}</span><span><span class="h3-duel__crit">${esc(k.crit[a] || '')}</span><span class="${ok ? 'cmp-good' : 'cmp-bad'}">${esc(String(txt || '').replace(/\s*→\s*/g, ' → '))}</span></span></li>`;
  return `<div class="cmp h3-duel" data-cmp='${esc(JSON.stringify(cfg))}'>
  <div class="h3-duel__bar">
    <div class="h3-duel__q"><p class="cmp-title">${esc(k.compare)}</p><p class="cmp-scale" data-cmp-scale>${esc(k.scale[sel])} · ${lotsOpts[sel]} lot${esc(k.per)}</p></div>
    <div role="radiogroup" aria-label="${esc(k.month)}" class="cmp-seg h3-duel__seg" data-md-skip>${lotsOpts.map((v, i) => `<button type="button" role="radio" aria-checked="${i === sel}" tabindex="${i === sel ? 0 : -1}" title="${esc(k.scale[i])}" data-lots="${v}" data-i="${i}">${v} lot</button>`).join('')}</div>
    ${j?.perLot ? `<p class="cmp-crit__d h3-duel__est" data-cmp-est>${esc(k.est(j.name, `$${j.perLot}`))}</p>` : ''}
  </div>
  <div class="h3-duel__ring">
    <article class="h3-duel__side is-bad" aria-label="${esc(k.kol)}">
      <header class="h3-duel__head"><p class="h3-duel__who">${esc(k.kol)}</p><p class="cmp-eb cmp-eb--bad">${esc(bad.eyebrow)}</p></header>
      <div class="h3-duel__total"><p class="h3-duel__k">${esc(k.month)}</p><p class="cmp-sum__v h3-duel__amt" data-cmp-kol>${N != null ? '$0' : esc(bad.foot.val)}</p><p class="cmp-sum__s is-down" data-cmp-miss>${esc(N != null ? k.miss(fmtInt(N, lang)) : bad.foot.label)}</p></div>
      <div class="h3-duel__meter" aria-hidden="true"><span class="h3-duel__fill"></span><span class="h3-duel__ml">${esc(t.lost)}</span></div>
      <ul class="h3-duel__list">${Array.from({ length: n }, (_, a) => row(false, bad.items[a], a)).join('')}</ul>
    </article>
    <p class="h3-duel__vs" aria-hidden="true"><span>${esc(t.vs)}</span></p>
    <article class="h3-duel__side is-good" aria-label="${esc(BRAND.name)}">
      <span class="h3-duel__halo" aria-hidden="true"></span>
      <header class="h3-duel__head"><p class="h3-duel__who cmp-brand">${brandMark(22)}${esc(BRAND.name)}</p><p class="cmp-eb cmp-eb--ok">${esc(good.eyebrow)}</p></header>
      <div class="h3-duel__total" aria-live="polite"><p class="h3-duel__k">${esc(k.month)}</p><p class="cmp-sum__v cmp-sum__v--ok h3-duel__amt"><span data-cmp-month>${N != null ? fmtInt(N, lang) : esc(good.foot.val)}</span>${N != null ? `<span class="cmp-sum__per">${esc(k.per)}</span>` : ''}</p><p class="cmp-sum__s" data-cmp-year>${esc(N != null ? k.year(fmtInt(12 * N, lang)) : good.foot.label)}</p></div>
      <div class="h3-duel__meter is-full" aria-hidden="true"><span class="h3-duel__fill"></span><span class="h3-duel__ml">${esc(t.back)}</span></div>
      <ul class="h3-duel__list">${Array.from({ length: n }, (_, a) => row(true, good.items[a], a)).join('')}</ul>
      ${good.btn ? `<div class="cmp-cta" data-md-skip><a href="${esc(d.cmpCtaHref || '#san')}" class="v3-btn v3-btn--gold v3-btn--lg v3-btn--block">${esc(good.btn.text)} ${ARROW()}</a></div>` : ''}
    </article>
  </div>
</div>`;
}
function cmpSection(d, lang) {
  return `<section class="v3-sec h3-cmp" aria-labelledby="h3-cmp-t">
    <div class="v3-wrap v3-head h3-cmp__head">${kick(4, T[lang].cmp.k)}<h2 id="h3-cmp-t" class="v3-h2" data-rv>${esc(d.cmpHead.h2)}</h2><p class="v3-lead" data-rv>${esc(d.cmpHead.sub)}</p></div>
    <div class="v3-wrap" data-rv="rise">${cmpDuel(d, lang)}</div>
  </section>`;
}

// ---------- stats band: hero stats (dl.hm-stats) + partner achievements ----------
function statsBand(d, lang) {
  const h = d.hero; const pt = d.partner;
  const top = (pt?.achv || []).find((a) => a.year) || null;
  return `<section class="v3-band h3-stats" aria-label="${esc(T[lang].stats.k)}">
    <div class="v3-wrap--wide h3-stats__in">
      <dl class="hm-stats h3-stats__list">${h.stats.map((s, i) => `<div class="h3-stat${i === 1 ? ' is-key' : ''}" data-rv="rise"><dd class="num">${esc(s.value)}</dd><dt>${esc(s.label)}</dt></div>`).join('')}</dl>
      ${top ? `<div class="h3-stat h3-stat--award" data-rv="rise">${muse('bc-spot-trophy', 64, '')}<p><b>${esc(top.b)}</b><span>${esc(top.s)}</span></p></div>` : ''}
    </div>
  </section>`;
}

// ---------- 05 why: editorial "spec sheet" (owner feedback 2026-12-02 #6: not 4 stat cards, no orbit) ----------
// A sticky intro with a Muse scene on the left; four hairline index rows on the right: big figure, title + text, icon.
// The broker row names the 3 supported brokers with their logos. Countups stay in .wb-val (core.js data-countup).
function whySection(d, lang, list) {
  const why = d.why; const t = T[lang].why; const icons = ['bc-ic-brokers', 'bc-ic-lifetime', 'bc-ic-support', 'bc-ic-transparency'];
  const stats = why.stats.map((s, i) => (i === 0 ? { ...s, value: String(list.length), sr: String(list.length), title: t.brokers[0], desc: t.brokers[1] } : i === 1 ? { ...s, title: t.life } : s));
  const val = (s) => (s.svg ? s.svg + (s.sr ? `<span class="sr-only">${esc(s.sr)}</span>` : '') : (/^\d/.test(s.value) && !s.value.includes('/') ? `<span data-countup="${esc(s.value)}">${esc(s.value)}</span>` : esc(s.value)));
  const logos = `<span class="h3-why__logos">${list.map((b) => `<a href="${esc(b.detail)}" class="h3-why__logo">${b.logo ? `<img src="${esc(b.logo)}" alt="" width="22" height="22" loading="lazy">` : ''}${esc(b.name)}</a>`).join('')}</span>`;
  return `<section class="v3-sec h3-why" aria-labelledby="h3-why-t">
    <div class="v3-wrap h3-why__in">
      <div class="h3-why__intro">${kick(5, t.k)}<h2 id="h3-why-t" class="v3-h2" data-rv>${esc(why.h2)}</h2><p class="v3-lead" data-rv>${esc(why.sub)}</p>
        <div class="h3-why__stage" aria-hidden="true"><span class="h3-why__halo"></span>${muse('bc-ic-security', 320, 'h3-why__scene')}</div></div>
      <ol class="wb-list h3-why__rows">${stats.map((s, i) => `<li class="wb-stat h3-why__row" data-rv="rise" style="--i:${i}"><p class="wb-val num h3-why__val">${val(s)}</p><div class="wb-txt"><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p>${i === 0 ? logos : ''}</div>${muse(icons[i] || 'bc-ic-rebate', 64, 'h3-why__img')}</li>`).join('')}</ol>
    </div>
  </section>`;
}

// ---------- 06 testimonials: spotlight quote + community chat feed (owner feedback 2026-12-02 #7) ----------
// TwTrack behaviour kept on the feed columns ([data-tw-speed], clones >= 1024 px). DECISIONS "NO backcom.io anywhere":
// quotes that name the old company ("Backcom" capitalised as a name) and backcom.io's Myfxbook / Trustpilot review
// links are not shown.
function twSection(d, lang) {
  const tw = d.tw; const t = T[lang].tw; const speeds = [24, 30];
  const all = tw.cols.flat().filter((f) => !/\bBackcom\b(?!Trader)/.test(f.quote));
  const [spot, ...rest] = all;
  const feed = rest.length >= 4 ? rest : all; // few quotes: the spotlight one also appears in the feed, so the loop does not repeat too soon
  const cols = feed.length ? [feed] : [];
  const av = (f, s = 36) => (f.avatar ? `<img src="${esc(img(f.avatar))}" alt="" width="${s}" height="${s}" loading="lazy">` : '<span class="tw-av"></span>');
  const bubble = (f) => `<figure class="tw-card h3-msg"><div class="tw-inner"><figcaption>${av(f)}<span><b>${esc(f.name)}</b><span>${esc(f.role)}</span></span></figcaption><blockquote>${esc(f.quote)}</blockquote></div></figure>`;
  return `<section class="v3-sec v3-band h3-tw" aria-labelledby="h3-tw-t">
    <div class="v3-wrap v3-head h3-tw__head">${kick(6, t.k)}<div class="v3-head__row"><h2 id="h3-tw-t" class="v3-h2" data-rv>${esc(tw.h2)}</h2><div data-rv><p class="v3-lead">${esc(tw.sub)}</p><div class="tw-joined h3-tw__joined"><span class="tw-joined__av">${tw.joinAvatars.map((a) => `<img src="${esc(img(a))}" alt="" width="32" height="32" loading="lazy">`).join('')}</span><span><b>${esc(tw.joinCount)}</b> <span>${esc(tw.joinLabel)}</span></span></div></div></div></div>
    <div class="v3-wrap h3-tw__grid">
      ${spot ? `<figure class="h3-spot" data-rv="rise"><p class="h3-spot__k">${esc(t.spot)}</p><span class="h3-spot__q" aria-hidden="true">“</span><blockquote class="h3-spot__text">${esc(spot.quote)}</blockquote><figcaption class="h3-spot__by">${av(spot, 52)}<span><b>${esc(spot.name)}</b><span>${esc(spot.role)}</span></span></figcaption>${tw.note ? `<p class="tw-note">${esc(tw.note)}</p>` : ''}</figure>` : ''}
      <div class="h3-feed" data-rv="rise">
        <div class="h3-feed__bar"><span class="h3-feed__mark">${brandMark(26)}</span><span class="h3-feed__t"><b>${esc(t.feed)}</b><span><span class="h3-feed__on" aria-hidden="true"></span>${esc(tw.joinCount)} · ${esc(t.on)}</span></span></div>
        <div class="tw-wall h3-tw__wall">${cols.map((col, ci) => `<div class="tw-col"><div class="tw-track" data-tw-speed="${speeds[ci] || 26}">${col.map(bubble).join('')}</div></div>`).join('')}</div>
      </div>
    </div>
  </section>`;
}

// ---------- 07 blog: magazine (lead + 2 features + index list) ----------
function blogV3(ctx, d, lang, latestPosts) {
  const b = d.blog; const posts = latestPosts(ctx, lang, b.posts); const t = T[lang].blog;
  const [lead, f1, f2, ...rest] = posts; const list = rest.slice(0, 4);
  const meta = (p) => `<span class="h3-post__meta"><span class="h3-post__cat">${esc(p.cat)}</span><span class="num">${esc(p.date)}</span></span>`;
  const pic = (p, cls, w = 1200, h = 675) => p.img ? `<img src="${esc(p.img)}" alt="${esc(p.title)}" width="${w}" height="${h}" loading="lazy" decoding="async" class="${cls}">` : `<span class="${cls} bl-ph"></span>`;
  const feat = (p) => p ? `<a href="${esc(p.href)}" class="v3-panel h3-post h3-post--feat" data-rv="rise"><span class="v3-inset h3-post__img">${pic(p, 'h3-post__pic')}</span><span class="h3-post__body">${meta(p)}<span class="h3-post__t">${esc(p.title)}</span></span></a>` : '';
  const all = b.links[b.links.length - 1];
  return `<section class="v3-sec h3-blog" aria-labelledby="h3-blog-t">
    <div class="v3-wrap v3-head">${kick(7, t.k)}<div class="v3-head__row"><h2 id="h3-blog-t" class="v3-h2" data-rv>${esc(b.h2)}</h2><div data-rv><p class="v3-lead">${esc(b.sub)}</p><nav class="h3-blog__cats">${b.links.slice(0, -1).map((l) => `<a href="${esc(l.href)}" class="v3-chip">${esc(l.text)}</a>`).join('')}${all ? `<a href="${esc(all.href)}" class="v3-link">${esc(all.text)} ${ARROW(14)}</a>` : ''}</nav></div></div></div>
    <div class="v3-wrap--wide h3-mag">
      ${lead ? `<a href="${esc(lead.href)}" class="v3-panel h3-post h3-post--lead" data-rv="rise"><span class="v3-inset h3-post__img">${pic(lead, 'h3-post__pic')}</span><span class="h3-post__body">${meta(lead)}<span class="h3-post__t">${esc(lead.title)}</span><span class="h3-post__d">${esc(lead.desc)}</span></span></a>` : ''}
      <div class="h3-mag__side">${feat(f1)}${feat(f2)}</div>
      <ol class="v3-panel h3-index">${list.map((p, i) => `<li data-rv><a href="${esc(p.href)}" class="h3-index__row"><span class="h3-index__n num">${String(i + 1).padStart(2, '0')}</span><span class="h3-index__main"><span class="h3-index__t">${esc(p.title)}</span>${meta(p)}</span><span class="h3-index__go" aria-hidden="true">${ARROW(18)}</span></a></li>`).join('')}</ol>
    </div>
  </section>`;
}

// ---------- 08 FAQ: head + contacts on top, questions in two accordion columns ----------
function faqSection(d, lang) {
  const fq = d.faq; const t = T[lang].faq;
  return `<section class="v3-sec v3-band h3-faq" aria-labelledby="h3-faq-t">
    <div class="v3-wrap">
      <div class="v3-head h3-faq__head">${kick(8, t.k)}<div class="v3-head__row"><h2 id="h3-faq-t" class="v3-h2" data-rv>${esc(fq.h2)}</h2><p class="v3-lead" data-rv>${esc(fq.sub)}</p></div></div>
      <div class="h3-faq__grid">
      <div class="fq-list h3-faq__list" data-faq>
        ${fq.items.length > 6 ? '<input type="checkbox" id="bc-faq-more" class="sr-only fq-more-cb" data-md-skip>' : ''}
        ${fq.items.map((it, i) => `<details data-rv class="fq-item h3-faq__item"${i === 0 ? ' open' : ''}${i >= 6 ? ' data-more' : ''}><summary><span class="fq-n num">${String(i + 1).padStart(2, '0')}</span><span class="fq-q">${esc(it.q)}</span><span class="fq-tg">${ico.chev()}</span></summary><div class="fq-a">${localizeHtml(it.a)}</div></details>`).join('')}
        ${fq.items.length > 6 ? `<label for="bc-faq-more" class="fq-more" data-md-skip>${esc(fq.more)} ${ico.chev()}</label>` : ''}
      </div>
      <aside class="v3-panel v3-panel--gold h3-faq__help" data-rv="rise">${muse('bc-ic-faq', 72, 'h3-faq__img')}<h3 class="v3-h3">${esc(d.calcUi.faqCta || t.help)}</h3><p>${esc(t.helpSub)}</p>
        <ul class="h3-faq__contacts">${fq.contacts.map((c) => `<li><a href="${esc(c.href)}"${c.href.startsWith('mailto:') ? '' : ' target="_blank"'} rel="noopener" class="h3-faq__contact"><span class="h3-faq__cic">${c.svg}</span><span class="h3-faq__ct"><b>${esc(c.title)}</b><span>${esc(c.desc)}</span></span>${ico.ext({ size: 14 })}</a></li>`).join('')}</ul>
        <a href="${esc(d.hero.ctas[1]?.href || `/${lang}`)}" class="v3-btn v3-btn--gold v3-btn--block">${esc(d.hero.ctas[1]?.text || '')} ${ARROW()}</a></aside>
      </div>
    </div>
  </section>`;
}

// ---------- final split CTA + partner row ----------
// Owner feedback 2026-12-02 #5: the "Trải Nghiệm Hoàn Phí Minh Bạch" app-phone section is removed from the homepage.
// The closing panel is a rebate CTA: copy + the 3 broker quick picks (live $/lot, own signup link and tracking) +
// CTAs, on a lit stage with the Muse wallet (every lot returns to your wallet).
function finalCta(ctx, d, lang, list) {
  const pt = d.partner; const t = T[lang].cta; const ui = d.calcUi;
  const pick = (b) => `<li><a href="${esc(b.url)}" target="_blank" rel="nofollow noopener" data-track="broker_signup" data-track-broker="${esc(b.name)}" data-track-id="home_final" class="h3-final__pick" data-bl="${esc(b.slug)}">${b.logo ? `<img src="${esc(b.logo)}" alt="" width="40" height="40" loading="lazy">` : ''}<span><b>${esc(b.name)}</b><span class="num" data-bl-f="per">$${b.perLot}${esc(ui.perLot)}</span></span>${ARROW(16)}</a></li>`;
  return `<section class="v3-sec h3-final" aria-labelledby="h3-final-t">
    <div class="v3-wrap--wide">
      <div class="v3-panel v3-panel--gold h3-final__panel" data-rv="rise">
        <div class="h3-final__copy">
          ${kick(9, t.k)}
          <h2 id="h3-final-t" class="v3-h2">${esc(t.h2a)} <span class="v3-gold">${esc(t.h2b)}</span></h2>
          <p class="v3-lead">${esc(t.sub)}</p>
          <p class="h3-final__k">${esc(t.pick)} · ${esc(t.perLot)}</p>
          <ul class="h3-final__picks">${list.map(pick).join('')}</ul>
          <div class="h3-final__ctas" data-md-skip><a href="#san" class="v3-btn v3-btn--gold v3-btn--lg">${esc(d.hero.sticky)} ${ARROW()}</a>${d.hero.ctas[1] ? `<a href="${esc(d.hero.ctas[1].href)}" class="v3-btn v3-btn--line v3-btn--lg">${esc(d.hero.ctas[1].text)}</a>` : ''}</div>
        </div>
        <div class="h3-final__stage" aria-hidden="true">
          <span class="h3-final__halo"></span><span class="h3-final__ring"></span><span class="h3-final__ring h3-final__ring--2"></span>
          <img src="${M('bc-ic-payout', 512)}" alt="" width="512" height="512" loading="lazy" decoding="async" class="h3-final__img" data-v3-depth="0.5">
          <img src="${M('bc-ic-coins', 512)}" alt="" width="512" height="512" loading="lazy" decoding="async" class="h3-final__coin" data-v3-depth="1.1">
          <p class="h3-final__chip v3-chip"><span class="v3-chip__dot"></span>${esc(T[lang].how.paid)}</p>
        </div>
      </div>
      ${pt ? `<div class="v3-panel h3-pt" data-rv="rise"><div class="h3-pt__copy"><p class="v3-kicker">${esc(T[lang].pt.k)}</p><h3 class="v3-h3">${esc(pt.h2a)} <span class="v3-gold">${esc(pt.h2b)}</span></h3><p>${esc(pt.p)}</p></div>
        <ul class="h3-pt__achv">${pt.achv.map((a) => `<li>${a.img ? `<img src="${esc(img(a.img))}" alt="" width="40" height="40" loading="lazy">` : ''}<span><b>${esc(a.b)}</b><span>${esc(a.s)}</span></span></li>`).join('')}</ul>
        <div class="h3-pt__ctas" data-md-skip>${pt.ctas.map((a, i) => `<a href="${esc(a.href)}" class="v3-btn ${i === 0 ? 'v3-btn--gold' : 'v3-btn--line'}">${esc(a.text)}${i === 0 ? ARROW() : ''}</a>`).join('')}</div></div>` : ''}
      ${pt?.quick?.length ? `<nav aria-label="${esc(pt.quickLabel || '')}" class="hm-quick h3-quick">${pt.quick.map((q) => `<a href="${esc(q.href)}">${esc(q.text)}</a>`).join('')}</nav>` : ''}
    </div>
  </section>`;
}

// ---------- hero ----------
function hero(ctx, d, lang, list) {
  const h = d.hero; const t = T[lang];
  const cta = (a, i) => `<a href="${esc(a.href)}" class="v3-btn ${i === 0 ? 'v3-btn--gold v3-btn--lg' : 'v3-btn--glass v3-btn--lg'}">${esc(a.text)}${i === 0 ? ARROW() : ''}</a>`;
  const ui = d.calcUi;
  const tick = [...list.map((b) => { const tier = b.tiers.find((x) => x.key === b.tier); return `<li data-bl="${esc(b.slug)}"><b>${esc(b.name)}</b>${tier ? ` <span data-bl-f="tier">${esc(tier.label)}</span>` : ''} <span class="num v3-up" data-bl-f="per">$${b.perLot}${esc(ui.perLot)}</span></li>`; }),
    ...h.stats.slice(1).map((s) => `<li><span class="num">${esc(s.value)}</span> <span>${esc(s.label)}</span></li>`)];
  return `<section id="bc-hero" data-loop class="h3-hero">
    <div class="h3-scene" aria-hidden="true" data-v3-parallax>
      <span class="h3-floor"></span><span class="h3-halo"></span>
      <img src="${M('bc-hero-home', 512)}" srcset="/assets/img/icons3d/bc-hero-home-768.webp 768w, ${M('bc-hero-home', 512)} 1536w" sizes="(max-width: 639px) 250px, 720px" alt="" width="1536" height="1024" fetchpriority="high" decoding="async" class="h3-scene__main" data-v3-depth="0.6">
      <img src="${M('bc-ic-coins', 512)}" alt="" width="512" height="512" decoding="async" class="h3-scene__a" data-v3-depth="1.2">
      <img src="${M('bc-ic-rebate', 512)}" alt="" width="512" height="512" decoding="async" class="h3-scene__b" data-v3-depth="1.6">
    </div>
    <div class="v3-wrap h3-hero__head">
      <ul class="h3-chips">
        ${t.chips.map((c) => `<li class="v3-chip v3-chip--glass"><span class="v3-chip__dot" aria-hidden="true"></span>${esc(c)}</li>`).join('')}
      </ul>
      <h1 class="h3-h1"><span class="v3-gold">${esc(t.h1a)}</span> <span class="h3-h1__b">${esc(t.h1b)}</span></h1>${t.tag ? `<p class="h3-tag">${esc(t.tag)}</p>` : ''}${t.note ? `<p class="h3-note">${esc(t.note)}</p>` : ''}${t.promise ? `<p class="h3-promise">${esc(t.promise)}</p>` : ''}
      <p class="h3-lead">${esc(t.lead)}</p>
      <div class="hm-ctas h3-ctas" data-md-skip>${h.ctas.map(cta).join('')}</div>
    </div>
    <div id="bc-calc" class="v3-wrap--wide h3-term">${terminal(ctx, d, lang, list)}</div>
    <div class="v3-wrap--wide h3-ticker" data-md-skip><p class="h3-ticker__k"><span aria-hidden="true" class="bct-live"></span>${esc(t.ticker)}</p><ul class="h3-ticker__list">${tick.join('')}<li><a href="/${lang}/exness-turbo" class="h3-ticker__turbo">${esc(t.turbo)} ${ARROW(12)}</a></li></ul></div>
  </section>`;
}

/** The v3 homepage body. parts = helpers from home.mjs that keep the source behaviour (exchange picker, compare, posts). */
export function homeV3Body(ctx, d, lang, parts) {
  const list = terminalBrokers(ctx, d, lang);
  const { exchangeSection, compare, latestPosts, videoDialog } = parts;
  return `<div class="hm h3" data-home>
  <div aria-hidden="true" class="hm-sticky" data-sticky-cta data-md-skip><a href="#san" tabindex="-1" class="hm-btn hm-btn--cta hm-btn--block hm-sticky__a">${esc(d.hero.sticky)} ${ico.arrow()}</a></div>
  ${hero(ctx, d, lang, list)}
  ${ecoSection(d, lang)}
  ${how(d, lang, list)}
  ${san(d, lang, list, exchangeSection)}
  ${cmpSection(d, lang)}
  ${statsBand(d, lang)}
  ${whySection(d, lang, list)}
  ${twSection(d, lang)}
  ${blogV3(ctx, d, lang, latestPosts)}
  ${faqSection(d, lang)}
  ${finalCta(ctx, d, lang, list)}
  ${videoDialog}
</div>`;
}
