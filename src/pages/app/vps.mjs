// BackComTrader /app — Thuê VPS (VPS rental for MT5 / EA): /app/vps, /vi/app/vps. Bot EA group, sidebar child 2
// (src/pages/app/_shell.mjs NAV_GROUPS). Owner 2026-12-03: the primary CTA is our forex VPS partner HostingViet
// (affiliate link: src/config/brand.mjs VPS_PARTNER, rel="sponsored", disclosure shown). No partner prices or specs are
// copied here: the plan cards are BackComTrader's own sizing suggestions for MT5, and the price is "see HostingViet".
// Second option: a request form ("need BackComTrader to install MT5 + EA?") -> POST /api/consult, source "vps".
import { both, esc, icon } from './_shell.mjs';
import { hero, features, steps, faq, risk, leadForm, contactFields, servicePage, secHead, partnerBtn, partnerNote, FORM_STRINGS } from './_services.mjs';
import { VPS_PARTNER } from '../../config/brand.mjs';

const PLANS = ['basic', 'standard', 'pro'];
const partner = (s) => ({ href: VPS_PARTNER.href, label: s.pLabel, trackId: 'vps_hostingviet', note: s.pNote, disclosure: s.pDisclose });
const S = {
  vi: {
    title: 'Thuê VPS cho MT5 & EA',
    description: 'VPS Windows chạy MT5 và Bot EA 24/7: thuê VPS Forex tại HostingViet, đối tác khuyên dùng của BackComTrader, và nhờ chúng tôi cài MT5 + EA.',
    eyebrow: 'Bot EA · Thuê VPS',
    h1a: 'VPS chạy MT5 & EA', h1b: '24/7 không cần bật máy',
    lead: 'Đặt MT5 và EA trên một máy chủ Windows luôn bật trong trung tâm dữ liệu. Lệnh của EA được xử lý liên tục, kể cả khi máy tính của bạn tắt hay mất mạng.',
    points: ['Thuê VPS Forex tại HostingViet, đối tác khuyên dùng của BackComTrader', 'BackComTrader hỗ trợ cài MT5, gắn EA và kiểm tra lệnh', 'Hỏi đáp nhanh với đội ngũ qua Telegram'],
    pLabel: 'Thuê VPS Forex tại HostingViet', pNote: 'Đối tác khuyên dùng của BackComTrader.',
    pDisclose: 'Link đối tác: BackComTrader có thể nhận hoa hồng, giá của bạn không đổi.',
    ctaForm: 'Nhờ BackComTrader cài MT5 + EA', ctaTg: 'Hỏi nhanh qua Telegram', trackId: 'vps',
    whyTitle: 'Vì sao nên chạy EA trên VPS?', whySub: 'EA chỉ giao dịch khi MT5 đang mở và có kết nối. VPS giữ cho cả hai luôn sẵn sàng.',
    why: [
      { img: 'bc-ic-market-hours', t: 'Chạy liên tục 24/7', d: 'Thị trường mở gần như suốt tuần; EA trên VPS không bỏ lỡ tín hiệu vì máy tính tắt hay ngủ.' },
      { img: 'bc-ic-instant', t: 'Độ trễ thấp', d: 'Đường truyền trung tâm dữ liệu thường đưa lệnh tới máy chủ sàn nhanh và đều hơn mạng gia đình.' },
      { img: 'bc-ic-platform', t: 'Không cần bật máy tính', d: 'Tắt máy, mang laptop đi: MT5 vẫn chạy trên VPS và bạn theo dõi bằng điện thoại.' },
      { img: 'bc-ic-security', t: 'Ổn định hơn ở nhà', d: 'Nguồn điện và đường truyền của trung tâm dữ liệu ổn định hơn, ít gián đoạn do mất điện, mất mạng.' },
    ],
    offerTitle: 'BackComTrader hỗ trợ gì', offerSub: 'Bạn thuê VPS tại đối tác; phần cài đặt chúng tôi cùng làm với bạn.',
    offer: [
      { img: 'bc-ic-ea-bot', t: 'Cài MT5 & EA', d: 'Cài MT5 của sàn bạn dùng lên VPS; nếu bạn là đối tác, cài luôn EA của BackComTrader.' },
      { img: 'bc-ic-support', t: 'Gắn EA & kiểm tra', d: 'Đăng nhập tài khoản sàn, gắn EA lên biểu đồ, kiểm tra AutoTrading và nhật ký lệnh.' },
      { img: 'bc-ic-spread', t: 'Chọn cấu hình vừa đủ', d: 'Gợi ý cấu hình theo số tài khoản MT5 và EA bạn chạy, không thuê thừa.' },
      { img: 'bc-ic-telegram-bot', t: 'Hỗ trợ qua Telegram', d: 'Có vấn đề với VPS hay EA, nhắn cho đội ngũ BackComTrader trên Telegram.' },
    ],
    plansTitle: 'Cấu hình gợi ý cho MT5', plansSub: 'Mức tối thiểu tham khảo do BackComTrader gợi ý theo cách bạn chạy EA. Chọn gói tương đương khi thuê; cấu hình và giá thực tế xem tại HostingViet.',
    indicative: 'Tham khảo', quote: 'Xem cấu hình và giá tại HostingViet', help: 'Nhờ cài đặt gói này', popular: 'Phổ biến',
    planNames: { basic: 'Cơ bản', standard: 'Tiêu chuẩn', pro: 'Chuyên nghiệp' },
    planFor: { basic: '1–2 terminal MT5, một EA', standard: '3–4 terminal MT5, nhiều EA / cặp tiền', pro: '6 terminal MT5 trở lên, chạy song song' },
    specs: { basic: ['1 vCPU', '2 GB RAM', '30 GB SSD'], standard: ['2 vCPU', '4 GB RAM', '60 GB SSD'], pro: ['4 vCPU', '8 GB RAM', '100 GB SSD'] },
    osLabel: 'Hệ điều hành', os: 'Windows',
    stepsTitle: 'Bắt đầu trong 4 bước', stepsSub: 'Phần lớn người dùng chạy được EA ngay trong ngày thuê VPS.',
    steps: [
      { t: 'Thuê VPS Forex', d: 'Chọn gói tại HostingViet theo cấu hình gợi ý ở trên và nhận thông tin đăng nhập VPS.' },
      { t: 'Gửi yêu cầu hỗ trợ', d: 'Cần giúp cài đặt? Điền biểu mẫu bên dưới hoặc nhắn Telegram cho BackComTrader.' },
      { t: 'Cài MT5 và đăng nhập', d: 'Cài MT5 của sàn bạn dùng (Exness, XM, Vantage) và đăng nhập tài khoản giao dịch.' },
      { t: 'Gắn EA và chạy', d: 'Gắn EA lên biểu đồ, bật AutoTrading và kiểm tra lệnh chạy ổn định.' },
    ],
    faqTitle: 'Câu hỏi thường gặp',
    faq: [
      ['VPS là gì và khác gì máy tính ở nhà?', 'VPS (máy chủ ảo) là một máy tính Windows chạy trong trung tâm dữ liệu, luôn bật và có đường truyền ổn định. Bạn điều khiển nó qua Remote Desktop từ máy tính hoặc điện thoại, giống như ngồi trước một máy tính khác.'],
      ['Tôi có cần VPS nếu chỉ giao dịch tay?', 'Không bắt buộc. VPS hữu ích nhất khi bạn chạy EA hoặc cần MT5 mở liên tục (lệnh theo dõi bằng script, cảnh báo). Nếu chỉ vào lệnh tay vài giờ mỗi ngày, máy tính hay điện thoại của bạn là đủ.'],
      ['Vì sao BackComTrader khuyên dùng HostingViet?', 'HostingViet có dòng VPS Forex chạy Windows dành cho MT4/MT5. Đây là link đối tác: BackComTrader có thể nhận hoa hồng khi bạn thuê qua link, giá bạn trả không đổi. Bạn vẫn tự chọn gói và thanh toán trực tiếp với HostingViet.'],
      ['Một VPS chạy được bao nhiêu tài khoản MT5?', 'Tùy cấu hình và số EA, biểu đồ đang mở. Bảng cấu hình gợi ý ở trên ghi số terminal tham khảo; gửi biểu mẫu nếu bạn muốn chúng tôi tư vấn cụ thể.'],
      ['Giá thuê VPS bao nhiêu?', 'Giá do nhà cung cấp niêm yết và có thể thay đổi. Xem cấu hình và giá hiện tại tại HostingViet trước khi thuê.'],
      ['VPS có giúp EA lãi hơn không?', 'Không. VPS chỉ giúp EA chạy ổn định, liên tục và vào lệnh với độ trễ thấp hơn; kết quả giao dịch vẫn phụ thuộc vào chiến lược, thị trường và cách bạn quản lý rủi ro.'],
    ],
    formTitle: 'Cần BackComTrader cài MT5 + EA giúp?', formSub: 'Để lại thông tin, đội ngũ liên hệ hỗ trợ cài đặt MT5, gắn EA trên VPS của bạn.',
    fPlan: 'Cấu hình quan tâm', fBroker: 'Sàn đang dùng', fNote: 'Ghi chú', fNotePh: 'Đã thuê VPS chưa, số tài khoản MT5 muốn chạy, EA đang dùng…',
    brokerOther: 'Sàn khác / chưa có tài khoản', planUnsure: 'Chưa rõ, cần tư vấn',
    risk: 'Giao dịch CFD có đòn bẩy và rủi ro mất vốn cao. VPS giúp EA chạy ổn định nhưng không làm tăng lợi nhuận hay đảm bảo kết quả giao dịch. Hãy thử EA trên tài khoản demo trước.',
  },
  en: {
    title: 'VPS rental for MT5 & EA',
    description: 'A Windows VPS that runs MT5 and your Bot EA 24/7: get a forex VPS at HostingViet, BackComTrader\'s recommended partner, and let us install MT5 + EA.',
    eyebrow: 'Bot EA · VPS rental',
    h1a: 'A VPS for MT5 & EA', h1b: 'running 24/7, PC off',
    lead: 'Put MT5 and your EA on an always-on Windows server in a data centre. Your EA keeps working even when your own computer is off or offline.',
    points: ['Get a forex VPS at HostingViet, BackComTrader\'s recommended partner', 'BackComTrader helps install MT5, attach the EA and check trades', 'Quick answers from the team on Telegram'],
    pLabel: 'Get a forex VPS at HostingViet', pNote: 'BackComTrader\'s recommended partner.',
    pDisclose: 'Partner link: BackComTrader may earn a commission; your price is unchanged.',
    ctaForm: 'Have BackComTrader install MT5 + EA', ctaTg: 'Ask us on Telegram', trackId: 'vps',
    whyTitle: 'Why run an EA on a VPS?', whySub: 'An EA only trades while MT5 is open and connected. A VPS keeps both available.',
    why: [
      { img: 'bc-ic-market-hours', t: 'Runs 24/7', d: 'Markets are open almost all week; an EA on a VPS does not miss signals because your PC is off or asleep.' },
      { img: 'bc-ic-instant', t: 'Low latency', d: 'A data-centre connection usually gets orders to the broker\'s servers faster and more consistently than a home connection.' },
      { img: 'bc-ic-platform', t: 'No PC left on', d: 'Turn your computer off or take your laptop with you: MT5 keeps running on the VPS and you check it from your phone.' },
      { img: 'bc-ic-security', t: 'More stable than home', d: 'Data-centre power and networks are more reliable, with fewer interruptions from power or internet cuts.' },
    ],
    offerTitle: 'What BackComTrader offers', offerSub: 'You rent the VPS from our partner; we help you set it up.',
    offer: [
      { img: 'bc-ic-ea-bot', t: 'MT5 & EA install', d: 'Install your broker\'s MT5 on the VPS; for partners we also install the BackComTrader EA.' },
      { img: 'bc-ic-support', t: 'Attach & check the EA', d: 'Log in to your broker account, attach the EA to the chart, check AutoTrading and the trade journal.' },
      { img: 'bc-ic-spread', t: 'Right-sized setup', d: 'A suggested configuration for the number of MT5 accounts and EAs you run, so you do not overpay.' },
      { img: 'bc-ic-telegram-bot', t: 'Support on Telegram', d: 'Any issue with the VPS or the EA, message the BackComTrader team on Telegram.' },
    ],
    plansTitle: 'Suggested configurations for MT5', plansSub: 'Indicative minimums suggested by BackComTrader for how you run your EA. Pick an equivalent plan when you rent; see the actual configurations and prices at HostingViet.',
    indicative: 'Indicative', quote: 'See configurations and prices at HostingViet', help: 'Get setup help for this', popular: 'Popular',
    planNames: { basic: 'Basic', standard: 'Standard', pro: 'Professional' },
    planFor: { basic: '1–2 MT5 terminals, one EA', standard: '3–4 MT5 terminals, several EAs / pairs', pro: '6+ MT5 terminals running side by side' },
    specs: { basic: ['1 vCPU', '2 GB RAM', '30 GB SSD'], standard: ['2 vCPU', '4 GB RAM', '60 GB SSD'], pro: ['4 vCPU', '8 GB RAM', '100 GB SSD'] },
    osLabel: 'OS', os: 'Windows',
    stepsTitle: 'Get started in 4 steps', stepsSub: 'Most users have their EA running on the day they rent the VPS.',
    steps: [
      { t: 'Rent a forex VPS', d: 'Pick a HostingViet plan matching the suggested configuration above and receive your VPS login.' },
      { t: 'Ask for help', d: 'Need help with the setup? Fill in the form below or message BackComTrader on Telegram.' },
      { t: 'Install MT5 and log in', d: 'Install your broker\'s MT5 (Exness, XM, Vantage) and log in to your trading account.' },
      { t: 'Attach the EA and run', d: 'Attach the EA to the chart, turn on AutoTrading and check it runs smoothly.' },
    ],
    faqTitle: 'Frequently asked questions',
    faq: [
      ['What is a VPS and how is it different from my PC?', 'A VPS (virtual private server) is a Windows computer running in a data centre, always on with a stable connection. You control it over Remote Desktop from your computer or phone, as if you were sitting at another PC.'],
      ['Do I need a VPS if I only trade manually?', 'Not necessarily. A VPS is most useful when you run an EA or need MT5 open all the time (script-managed orders, alerts). If you only place trades by hand a few hours a day, your computer or phone is enough.'],
      ['Why does BackComTrader recommend HostingViet?', 'HostingViet offers a Windows forex VPS line for MT4/MT5. This is a partner link: BackComTrader may earn a commission when you rent through it, and your price is unchanged. You choose the plan and pay HostingViet directly.'],
      ['How many MT5 accounts can one VPS run?', 'It depends on the configuration and on how many EAs and charts are open. The suggested configurations above give an indicative number of terminals; send the form if you want specific advice.'],
      ['How much does a VPS cost?', 'Prices are set by the provider and can change. Check the current configurations and prices at HostingViet before you rent.'],
      ['Will a VPS make my EA more profitable?', 'No. A VPS only keeps the EA running reliably, around the clock and with lower latency; trading results still depend on the strategy, the market and your risk management.'],
    ],
    formTitle: 'Need BackComTrader to install MT5 + EA?', formSub: 'Leave your details and the team will help you install MT5 and attach the EA on your VPS.',
    fPlan: 'Configuration of interest', fBroker: 'Your broker', fNote: 'Note', fNotePh: 'Have you rented a VPS yet, how many MT5 accounts, which EA…',
    brokerOther: 'Other broker / no account yet', planUnsure: 'Not sure, need advice',
    risk: 'CFD trading is leveraged and carries a high risk of losing money. A VPS keeps an EA running reliably but does not increase profit or guarantee results. Try any EA on a demo account first.',
  },
};

function plans(s) {
  const p = partner(s);
  const card = (k) => `<li class="ap-card sv-plan${k === 'standard' ? ' is-pop' : ''}">
    <div class="sv-plan-h"><p class="sv-plan-n">${esc(s.planNames[k])}</p>${k === 'standard' ? `<span class="sv-tag is-gold">${esc(s.popular)}</span>` : ''}<span class="sv-tag">${esc(s.indicative)}</span></div>
    <p class="sv-plan-for">${esc(s.planFor[k])}</p>
    <ul class="sv-specs" role="list">${s.specs[k].map((x) => `<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}<li>${icon('check')}<span>${esc(s.osLabel)}: ${esc(s.os)}</span></li></ul>
    <p class="sv-price">${esc(s.quote)}</p>
    ${partnerBtn(p, 'sv-plan-btn')}
    <button type="button" class="ap-btn-ghost sv-plan-btn" data-sv-pick="plan" data-value="${k}">${icon('settings')}<span>${esc(s.help)}</span></button>
  </li>`;
  return `<section class="sv-sec" aria-labelledby="sv-plans-h">${secHead('sv-plans-h', s.plansTitle, s.plansSub)}<ul class="sv-plans" role="list">${PLANS.map(card).join('')}</ul>${partnerNote(p)}</section>`;
}

function body(lang) {
  const s = S[lang];
  const fields = [
    ...contactFields(lang),
    { name: 'plan', label: s.fPlan, type: 'select', note: s.fPlan, options: [...PLANS.map((k) => [k, s.planNames[k]]), ['unsure', s.planUnsure]] },
    { name: 'broker', label: s.fBroker, type: 'select', note: s.fBroker, exchange: true, options: [['Exness', 'Exness'], ['XM', 'XM'], ['Vantage', 'Vantage'], ['other', s.brokerOther]] },
    { name: 'note', label: s.fNote, type: 'textarea', note: s.fNote, placeholder: s.fNotePh, wide: true },
  ];
  return [
    hero({ ...s, partner: partner(s) }),
    features('sv-why-h', s.whyTitle, s.whySub, s.why),
    plans(s),
    features('sv-offer-h', s.offerTitle, s.offerSub, s.offer, 'is-offer'),
    steps('sv-steps-h', s.stepsTitle, s.stepsSub, s.steps),
    faq('sv-faq-h', s.faqTitle, s.faq),
    leadForm({ ...FORM_STRINGS[lang], formTitle: s.formTitle, formSub: s.formSub }, 'vps', fields),
    risk(s.risk),
  ].join('\n');
}

export default async (ctx) => both((lang) => servicePage(ctx, lang, {
  path: '/vps', title: S[lang].title, description: S[lang].description, body: body(lang), strings: FORM_STRINGS[lang],
}));
