import { esc } from './seo.mjs';
import { PARTNER_GO, PARTNER_CODES } from '../config/brand.mjs';

// Owner's YouTube guides per broker (Hà Vi, 2026-12-10/11). Customers (Backcom: rebates on the client link) and IB
// partners (partner link) are kept apart, each group with its own signup link.
const GUIDES = {
  exness: {
    client: [
      { id: 'f8z331KGI2Q', vi: 'Mở tài khoản Exness nhận hoàn phí với mã bc1000', en: 'Open an Exness trading account for rebates with bc1000' },
      { id: 'Wrn13rCg8dk', vi: 'Chuyển đối tác Exness để nhận hoàn phí với mã bc1000', en: 'Switch your Exness partner to receive rebates with bc1000' },
      { id: '-zed6CAAxt4', vi: 'Nạp tiền vào tài khoản Exness', en: 'Deposit to your Exness account' },
      { id: 'IxT7Qvn8fDs', vi: 'Rút tiền từ tài khoản Exness', en: 'Withdraw from your Exness account' },
      { id: 'HwzJhi_Xo-g', vi: 'Đăng nhập tài khoản Exness trên MT4 và MT5', en: 'Sign in to your Exness account on MT4 and MT5' },
    ],
    ib: [
      { id: 'KmlZz_2G_8U', vi: 'Mở tài khoản đối tác IB Exness', en: 'Open an Exness IB partner account' },
      { id: 'DimWeVRkeBY', vi: 'Chuyển đối tác IB Exness', en: 'Switch Exness IB partner' },
    ],
  },
  xm: {
    client: [
      { id: 'tHps9eGJyqU', vi: 'Mở tài khoản XM mới và xác thực tài khoản', en: 'Open a new XM account and verify it' },
      { id: 'P61A0EHDvlM', vi: 'Mở thêm tài khoản XM khi đã có tài khoản', en: 'Open an additional XM account when you already have one' },
      { id: '4ogZRPx44I4', vi: 'Nạp và rút tiền tài khoản XM', en: 'Deposit to and withdraw from your XM account' },
    ],
    ib: [],
  },
  // owner's list 2026-12-13: the first two cover customers (Backcom) and IB partners alike
  vantage: {
    client: [
      { id: 'lrePtq8dmB0', vi: 'Mở tài khoản Vantage mới (cho khách Backcom và đối tác IB)', en: 'Open a new Vantage account (for Backcom customers and IB partners)' },
      { id: 'ZP9GRbduGj8', vi: 'Chuyển đối tác Vantage (cả khách và IB)', en: 'Switch your Vantage partner (customers and IBs)' },
      { id: 'PziUbWnD8ww', vi: 'Nạp tiền Vantage từ ngân hàng', en: 'Deposit to Vantage from a bank' },
      { id: 'u0StdOHTv98', vi: 'Rút tiền Vantage về ngân hàng', en: 'Withdraw from Vantage to a bank' },
      { id: 'FEwQ9xln4Tg', vi: 'Nạp tiền Vantage bằng USDT', en: 'Deposit to Vantage with USDT' },
      { id: 'J1w_HStp4ik', vi: 'Rút tiền Vantage bằng USDT', en: 'Withdraw from Vantage with USDT' },
      { id: 'VbZnadw0nRE', vi: 'Cách đổi mật khẩu tài khoản Vantage', en: 'How to change your Vantage password' },
      { id: 'D8NozES1ZS0', vi: 'Nâng cao bảo mật 2FA cho tài khoản Vantage', en: 'Strengthen your Vantage account with 2FA' },
    ],
    ib: [
      { id: 'lrePtq8dmB0', vi: 'Mở tài khoản đối tác IB Vantage', en: 'Open a Vantage IB partner account' },
      { id: 'ZP9GRbduGj8', vi: 'Chuyển đối tác IB Vantage', en: 'Switch Vantage IB partner' },
    ],
  },
};
export const BROKERS_WITH_GUIDES = Object.keys(GUIDES);

const article = (name) => (/^[AEIOUX]/i.test(name) ? 'an' : 'a'); // an Exness, an XM, a Vantage
const list = (videos, lang) => `<ul role="list">${videos.map((video) => `<li><a href="https://youtu.be/${video.id}" target="_blank" rel="noopener">
      <span class="exness-videos__play" aria-hidden="true"></span>
      <span>${esc(video[lang])}<small>YouTube</small></span>
    </a></li>`).join('')}</ul>`;

function group(slug, lang, kind, heading) {
  const vi = lang === 'vi';
  const client = kind === 'client';
  const name = PARTNER_GO[slug].name;
  const codes = PARTNER_CODES[slug];
  const title = client ? (vi ? 'Backcom: dành cho khách hàng' : 'Backcom: for traders') : (vi ? `Đối tác IB ${name}` : `${name} IB partners`);
  const signup = client
    ? { href: PARTNER_GO[slug].href, label: vi ? `Mở tài khoản ${name} (mã ${codes.code})` : `Open ${article(name)} ${name} account (code ${codes.code})` }
    : { href: codes.ibUrl, label: codes.ib ? (vi ? `Đăng ký đối tác IB ${name} (mã ${codes.ib})` : `Join as ${article(name)} ${name} IB (code ${codes.ib})`) : (vi ? `Đăng ký đối tác IB ${name}` : `Join as ${article(name)} ${name} IB`) };
  const videos = GUIDES[slug][kind];
  return `<div class="exness-videos__group" id="${slug}-${client ? 'client' : 'ib'}-guides">
    <${heading}>${title}</${heading}>
    <p class="exness-videos__cta"><a class="v3-btn v3-btn--gold" href="${esc(signup.href)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="${slug}_videos_${kind}_signup">${esc(signup.label)}</a></p>
    ${videos.length ? list(videos, lang) : ''}
  </div>`;
}

/** The broker page shows customer guides. The partner page shows IB guides. */
export function brokerVideos(slug, lang, { partnersOnly = false } = {}) {
  if (!GUIDES[slug]) return '';
  const kind = partnersOnly ? 'ib' : 'client';
  if (!GUIDES[slug][kind].length) return '';
  const vi = lang === 'vi';
  const name = PARTNER_GO[slug].name;
  const id = partnersOnly ? `${slug}-ib-videos` : `${slug}-videos`;
  const heading = partnersOnly ? 'h2' : 'h3';
  const title = partnersOnly
    ? (vi ? `Video hướng dẫn đối tác IB ${name}` : `${name} IB partner video guides`)
    : (vi ? `Video hướng dẫn ${name}` : `${name} video guides`);
  const sub = partnersOnly ? 'h3' : 'h4';
  return `<section id="${id}" class="exness-videos v3-panel" aria-labelledby="${id}-title">
    <${heading} id="${id}-title">${title}</${heading}>
    <p>${vi ? 'Một số video có thể yêu cầu quyền xem trên YouTube.' : 'Some videos may require viewing permission on YouTube.'}</p>
    ${group(slug, lang, kind, sub)}
  </section>`;
}

export const exnessVideos = (lang, options) => brokerVideos('exness', lang, options);

// IB landing blocks on the partner page (owner's copy, 2026-12-11), one per broker; the menu "Đối tác > <broker>" opens
// each one (#ib-exness, #ib-vantage, #ib-xm). `more` gets the IB training page and the broker's IB videos, if any.
const IB_COPY = {
  exness: {
    vi: {
      kicker: 'Đối Tác IB Exness',
      title: 'Cùng BackComTrader Xây Hệ Thống Khách Hàng Exness Của Riêng Bạn',
      chips: ['Diamond IB', '✓ Miễn phí tham gia', '⇅ +5% Extra Com'],
      body: (code) => `Đăng ký IB Exness qua BackComTrader (mã đối tác <strong>${code}</strong>), bạn có link đối tác riêng, tự quản lý khách hàng và nhận hoa hồng IB do Exness chi trả theo chính sách của sàn. Bạn được hưởng cơ chế tốt nhất của sàn, thêm +5% Extra Com, kèm bộ công cụ miễn phí để giữ chân khách: bot EA, indicator, tín hiệu và biểu đồ. Không cần vốn, không cần kinh nghiệm IB, có người hướng dẫn 1-1 từ ngày đầu.`,
      more: (training, videos, sw) => `Có <a href="${training}">lộ trình đào tạo IB riêng</a> và <a href="${videos}">video hướng dẫn từng bước</a>. Bạn đã là IB Exness chưa? <a href="${sw}" target="_blank" rel="noopener">Xem cách chuyển về hệ thống BackComTrader</a>.`,
      about: 'Exness là sàn CFD đa tài sản hoạt động từ năm 2008, cung cấp MT4/MT5 cùng 5 loại tài khoản (bao gồm Standard Cent), phù hợp với nhiều nhóm khách hàng, từ người mới đến trader chuyên nghiệp. Hệ thống đối tác của Exness thống kê minh bạch và thanh toán hoa hồng tự động.',
      cta: 'Đăng ký IB Exness',
    },
    en: {
      kicker: 'Exness IB Partners',
      title: 'Build Your Own Exness Client Network With BackComTrader',
      chips: ['Diamond IB', '✓ Free to join', '⇅ +5% Extra Com'],
      body: (code) => `Join as an Exness IB through BackComTrader (partner code <strong>${code}</strong>) and you get your own partner link, manage your own clients and earn the IB commission Exness pays under its policy. You get the broker's best terms plus a +5% Extra Com, and a free toolkit that keeps clients with you: EA bots, indicators, signals and charts. No capital and no IB experience needed, with 1-to-1 guidance from day one.`,
      more: (training, videos, sw) => `There is an <a href="${training}">IB training path</a> and <a href="${videos}">step-by-step video guides</a>. Already an Exness IB? <a href="${sw}" target="_blank" rel="noopener">See how to move to BackComTrader</a>.`,
      about: 'Exness is a multi-asset CFD broker operating since 2008, offering MT4/MT5 and 5 account types (including Standard Cent), suited to everyone from beginners to professional traders. Its partner system reports transparently and pays commission automatically.',
      cta: 'Join as an Exness IB',
    },
  },
  vantage: {
    vi: {
      kicker: 'Chương Trình Đối Tác IB Vantage',
      title: 'Hợp Tác Cùng BackComTrader – Phát Triển Hệ Thống Khách Hàng Bền Vững',
      chips: ['Cơ chế Tốt', '✓ Miễn phí tham gia', '⇅ Hỗ trợ 1-1'],
      body: (code) => `Khi đăng ký làm đối tác IB Vantage thông qua BackComTrader (mã đối tác <strong>${code}</strong>), Quý đối tác được cấp đường link giới thiệu riêng, chủ động quản lý danh sách khách hàng và nhận hoa hồng IB do Vantage chi trả theo chính sách hiện hành của sàn. Quý đối tác được cung cấp miễn phí bộ công cụ hỗ trợ khách hàng gồm bot EA, indicator, tín hiệu và biểu đồ.`,
      more: (training, videos) => `Chương trình không yêu cầu vốn ban đầu hay kinh nghiệm làm IB; đội ngũ BackComTrader hỗ trợ trực tiếp 1-1 ngay từ khi bắt đầu, kèm <a href="${training}">lộ trình đào tạo IB chuyên biệt</a> và hệ thống <a href="${videos}">video hướng dẫn chi tiết từng bước</a>.`,
      about: 'Vantage (Vantage Markets) là broker CFD đa tài sản thành lập năm 2009, hỗ trợ MT4, MT5 và TradingView với hơn 1.000 sản phẩm. Tài khoản RAW ECN có spread từ 0,0 pip và mức phí giao dịch minh bạch, đáp ứng tốt nhu cầu của trader chuyên nghiệp, scalper và người giao dịch bằng bot EA.',
      cta: 'Đăng ký IB Vantage',
    },
    en: {
      kicker: 'Vantage IB Partner Programme',
      title: 'Partner With BackComTrader – Grow a Lasting Client Network',
      chips: ['Strong terms', '✓ Free to join', '⇅ 1-to-1 support'],
      body: (code) => `Join as a Vantage IB through BackComTrader (partner code <strong>${code}</strong>) and you get your own referral link, manage your client list and earn the IB commission Vantage pays under its current policy. You also get a free client toolkit: EA bots, indicators, signals and charts.`,
      more: (training, videos) => `No starting capital or IB experience is needed; the BackComTrader team supports you 1-to-1 from the start, with a dedicated <a href="${training}">IB training path</a> and <a href="${videos}">step-by-step video guides</a>.`,
      about: 'Vantage (Vantage Markets) is a multi-asset CFD broker founded in 2009, supporting MT4, MT5 and TradingView with over 1,000 products. Its RAW ECN account has spreads from 0.0 pips and transparent trading fees, a good fit for professional traders, scalpers and EA traders.',
      cta: 'Join as a Vantage IB',
    },
  },
  xm: {
    vi: {
      kicker: 'Đối Tác IB XM',
      title: 'Cùng BackComTrader Xây Hệ Thống Khách Hàng XM Của Riêng Bạn',
      chips: ['Cơ Chế Tốt', '✓ Miễn phí tham gia', '⇅ Hỗ trợ 1-1'],
      body: () => 'Đăng ký IB XM qua link đối tác của BackComTrader, bạn có link giới thiệu riêng, tự quản lý khách hàng và nhận hoa hồng IB do XM chi trả theo chính sách của sàn. Đi kèm là bộ công cụ miễn phí để giữ chân khách: bot EA, indicator, tín hiệu và biểu đồ. Không cần vốn, không cần kinh nghiệm IB, có người hướng dẫn 1-1 từ cách lấy link đến cách theo dõi khách hàng.',
      more: (training) => `<a href="${training}">Đào tạo IB riêng</a> và chuỗi bài học IB đa sàn dùng chung một công thức.`,
      about: 'XM là sàn CFD hoạt động hơn 15 năm, phục vụ hơn 20 triệu khách hàng tại 190 quốc gia (theo XM). Mức nạp tối thiểu từ 5 USD cùng nền tảng MT4, MT5, WebTrader và XM App giúp khách hàng mới dễ dàng bắt đầu.',
      cta: 'Đăng ký IB XM',
    },
    en: {
      kicker: 'XM IB Partners',
      title: 'Build Your Own XM Client Network With BackComTrader',
      chips: ['Strong terms', '✓ Free to join', '⇅ 1-to-1 support'],
      body: () => 'Join as an XM IB through BackComTrader\'s partner link and you get your own referral link, manage your own clients and earn the IB commission XM pays under its policy. A free toolkit keeps clients with you: EA bots, indicators, signals and charts. No capital and no IB experience needed, with 1-to-1 guidance from getting your link to tracking your clients.',
      more: (training) => `<a href="${training}">Dedicated IB training</a> and a multi-broker IB course built on one shared formula.`,
      about: 'XM is a CFD broker with over 15 years in operation, serving more than 20 million clients in 190 countries (per XM). A minimum deposit from 5 USD and the MT4, MT5, WebTrader and XM App platforms make it easy for new clients to start.',
      cta: 'Join as an XM IB',
    },
  },
};
export const IB_BLOCK_BROKERS = Object.keys(IB_COPY);
const IB_LABELS = {
  vi: { code: 'Mã IB', copy: (n, c) => `Sao chép mã đối tác IB ${n} ${c}`, link: 'Link đăng ký IB' },
  en: { code: 'IB code', copy: (n, c) => `Copy ${n} IB code ${c}`, link: 'IB signup link' },
};

/** One broker's IB block (owner's copy, the signup button, the IB code to copy if the broker has one, the link). */
export function ibBlock(slug, lang) {
  const t = IB_COPY[slug][lang] || IB_COPY[slug].en;
  const l = IB_LABELS[lang] || IB_LABELS.en;
  const name = PARTNER_GO[slug].name;
  const { ib: code, ibUrl } = PARTNER_CODES[slug];
  const training = `${lang === 'vi' ? '/vi/app' : '/app'}/partner-training`;
  const ibVideos = GUIDES[slug]?.ib || [];
  const switchVideo = ibVideos.find((v) => /chuyển/i.test(v.vi));
  const more = t.more(training, ibVideos.length ? `#${slug}-ib-videos` : null, switchVideo ? `https://youtu.be/${switchVideo.id}` : null);
  const copy = code ? `<button type="button" class="v3-btn v3-btn--line" data-copy="${esc(code)}" aria-label="${esc(l.copy(name, code))}">${l.code}: <strong>${esc(code)}</strong></button>` : '';
  return `<div id="ib-${slug}" class="ib-broker ib-broker--${slug} v3-panel v3-panel--gold" aria-labelledby="ib-${slug}-title">
    <p class="v3-kicker">${t.kicker}</p>
    <h2 id="ib-${slug}-title">${t.title}</h2>
    <ul class="ib-broker__chips" role="list">${t.chips.map((c) => `<li class="v3-chip">${esc(c)}</li>`).join('')}</ul>
    <p>${t.body(esc(code || ''))}</p>
    <p>${more}</p>
    <p class="ib-broker__about">${esc(t.about)}</p>
    <p class="ib-broker__cta"><a class="v3-btn v3-btn--gold" href="${esc(ibUrl)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="partner_ib_${slug}_signup">${t.cta}</a>${copy}</p>
    <p class="ib-broker__link">${l.link}: <a href="${esc(ibUrl)}" target="_blank" rel="nofollow noopener sponsored">${esc(ibUrl)}</a></p>
  </div>`;
}

export const exnessIbBlock = (lang) => ibBlock('exness', lang);
