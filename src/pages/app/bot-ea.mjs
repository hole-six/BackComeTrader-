// BackComTrader /app — Bot EA (Nam Anh EA, MT5 for Windows) for partners: /app/bot-ea, /vi/app/bot-ea.
// Owner rule (docs/DECISIONS.md "Bot EA partner rule", 2026-12-03): the bot is free for partners only. Partner = an
// Exness / XM / Vantage account linked in the app and approved by an admin, OR an IB registration under our recruitment
// link (Exness "doitacsan") approved by an admin. The page shows the two ways, the live checklist and, for eligible users
// only, the Telegram group button. The group URL is NEVER in this HTML or in the JS: assets/js/app/bot-ea.js reads it
// from GET /api/user/bot-ea (server/routes/bot-ea.mjs), which only sends it to eligible users.
import { appPage, both, esc, icon, appUrl } from './_shell.mjs';
import { muse } from './tools-kit.mjs';
import { SUPPORTED, VENUES } from '../../config/brokers.mjs';
import { EA_NAME } from '../../config/brand.mjs';

const IB_LINK = 'https://one.toexness.com/a/doitacsan';
const BROKERS = SUPPORTED.filter((s) => VENUES[s] && VENUES[s].kind === 'forex').map((s) => ({ slug: s, name: VENUES[s].name }));

const S = {
  vi: {
    title: 'Bot EA',
    eyebrow: `${EA_NAME} · MT5 cho Windows`,
    h1a: 'Bot EA miễn phí', h1b: 'dành cho đối tác',
    lead: 'Theo dõi hoàn phí, vào lệnh, chạy bot và đặt phanh rủi ro cho MT5, tất cả trong một app Windows. Miễn phí cho khách là đối tác của BackComTrader.',
    points: ['Hoàn phí tháng này và hoàn phí đang bỏ lỡ', 'Lệnh đặt trong app vào thẳng MT5 của bạn', '5 bot: lưới vàng, phá kênh Keltner, copy, copy ngược, scalp Heikin Ashi', 'Năm phanh rủi ro chạy ngay trong MT5'],
    meta: 'Windows 10/11 64-bit · cần MT5 · dùng được trên tài khoản demo',
    locked: 'Chưa mở khoá', unlocked: 'Đã mở khoá', checking: 'Đang kiểm tra…',
    ctaOn: 'Tham gia nhóm Telegram tải Bot EA', ctaOff: 'Cần trở thành đối tác',
    ctaHintOn: 'Bot được tải miễn phí trong nhóm Telegram dành riêng cho đối tác.',
    ctaHintOff: 'Hoàn thành 1 trong 2 cách bên dưới để mở khoá.',
    statusTitle: 'Trạng thái của bạn', statusSub: 'Chỉ cần đạt 1 trong 2 điều kiện.',
    condBroker: 'Tài khoản sàn đối tác đã được duyệt', condBrokerNone: 'Chưa có tài khoản Exness, XM hoặc Vantage nào được duyệt',
    condIb: 'Đăng ký IB (doitacsan) đã được duyệt', condIbNone: 'Chưa gửi yêu cầu IB',
    ibPending: 'Yêu cầu IB đang chờ duyệt', ibRejected: 'Yêu cầu IB chưa được duyệt', ibApproved: 'Đăng ký IB đã được duyệt',
    resultOn: 'Bạn là đối tác: Bot EA đã mở khoá.', resultOff: 'Bạn chưa là đối tác.',
    waysTitle: '2 cách trở thành đối tác', waysSub: 'Chọn cách phù hợp với bạn. Cả hai đều miễn phí.',
    way1: 'Cách 1 · Mở tài khoản sàn qua link đối tác', way1Tag: 'Phổ biến',
    w1s1: 'Mở tài khoản Exness, XM hoặc Vantage qua link của BackComTrader', w1s1d: 'Tài khoản phải được mở dưới link / mã đối tác của chúng tôi (Exness: bc1000).',
    w1s2: 'Liên kết tài khoản trong App', w1s2d: 'Nhập số tài khoản MT5 hoặc email tài khoản sàn ở trang Liên kết tài khoản.',
    w1s3: 'Chờ admin duyệt', w1s3d: 'Khi tài khoản được duyệt, Bot EA tự mở khoá trên trang này.',
    openAt: 'Mở tài khoản', linkCta: 'Liên kết tài khoản',
    way2: 'Cách 2 · Đăng ký IB (đối tác Exness)', way2Tag: 'Cho người giới thiệu',
    w2s1: 'Đăng ký làm IB qua link doitacsan', w2s1d: 'Mở khu vực đối tác Exness dưới link tuyển đối tác của BackComTrader.',
    w2s2: 'Gửi yêu cầu bên dưới', w2s2d: 'Điền tài khoản hoặc mã đối tác IB để admin kiểm tra.',
    w2s3: 'Chờ admin duyệt', w2s3d: 'Bạn nhận thông báo trong App, email và Telegram khi được duyệt.',
    ibCta: 'Đăng ký IB (doitacsan)',
    formTitle: 'Tôi đã đăng ký IB (doitacsan)',
    fAccount: 'Tài khoản / mã đối tác IB', fAccountPh: 'VD: 12345678 hoặc email đối tác', fNote: 'Ghi chú (không bắt buộc)', fNotePh: 'Ngày đăng ký, email dùng để đăng ký…',
    fSubmit: 'Gửi yêu cầu', fSending: 'Đang gửi…', fSent: 'Đã gửi yêu cầu. Admin sẽ duyệt sớm.',
    fErrAccount: 'Nhập tài khoản hoặc mã đối tác IB (3–64 ký tự, không dấu cách).', fErr: 'Không gửi được yêu cầu. Thử lại sau.',
    fPendingT: 'Yêu cầu đang chờ duyệt', fPendingD: 'Đã gửi {date} · IB {account}',
    fRejectedT: 'Yêu cầu trước chưa được duyệt', fRejectedD: 'Lý do: {reason}. Bạn có thể kiểm tra lại và gửi yêu cầu mới.',
    fApprovedT: 'Đăng ký IB đã được duyệt', fApprovedD: 'IB {account}',
    featTitle: 'Bạn nhận được gì',
    feats: [['bc-ic-rebate', 'Theo dõi hoàn phí', 'Hoàn phí tháng này và phần đang bỏ lỡ trên từng tài khoản.'], ['bc-ic-platform', 'Vào lệnh nhanh', 'Đặt lệnh trong app, lệnh vào thẳng MT5 của bạn.'], ['bc-ic-ea-bot', '5 bot giao dịch', 'Lưới vàng, phá kênh Keltner, copy, copy ngược và scalp Heikin Ashi.'], ['bc-ic-risk', 'Phanh rủi ro', 'Năm phanh rủi ro chạy ngay trong MT5 để giữ tài khoản an toàn.']],
    more: `Xem chi tiết ${EA_NAME}`,
    risk: 'Giao dịch CFD và forex có đòn bẩy, rủi ro mất vốn cao. Bot EA là công cụ hỗ trợ, không đảm bảo lợi nhuận. Hãy chạy thử trên tài khoản demo trước.',
    err: 'Không tải được trạng thái. Thử lại sau.', retry: 'Thử lại',
  },
  en: {
    title: 'Bot EA',
    eyebrow: `${EA_NAME} · MT5 for Windows`,
    h1a: 'Free Bot EA', h1b: 'for partners',
    lead: 'Track your rebates, place trades, run bots and set risk brakes for MT5, all in one Windows app. Free for customers who are BackComTrader partners.',
    points: ['This month’s rebates and the ones you’re missing', 'Trades placed in the app go straight into your MT5', '5 bots: gold grid, Keltner breakout, copy, reverse copy, Heikin Ashi scalp', 'Five risk brakes that run inside MT5'],
    meta: 'Windows 10/11 64-bit · requires MT5 · works on a demo account',
    locked: 'Locked', unlocked: 'Unlocked', checking: 'Checking…',
    ctaOn: 'Join the Telegram group to get the Bot EA', ctaOff: 'Become a partner first',
    ctaHintOn: 'The bot is downloaded free in the partners-only Telegram group.',
    ctaHintOff: 'Complete one of the two ways below to unlock it.',
    statusTitle: 'Your status', statusSub: 'You only need one of the two.',
    condBroker: 'Partner broker account approved', condBrokerNone: 'No approved Exness, XM or Vantage account yet',
    condIb: 'IB registration (doitacsan) approved', condIbNone: 'No IB request sent yet',
    ibPending: 'IB request awaiting review', ibRejected: 'IB request not approved', ibApproved: 'IB registration approved',
    resultOn: 'You are a partner: Bot EA is unlocked.', resultOff: 'You are not a partner yet.',
    waysTitle: '2 ways to become a partner', waysSub: 'Pick the one that suits you. Both are free.',
    way1: 'Way 1 · Open a broker account with our partner link', way1Tag: 'Most popular',
    w1s1: 'Open an Exness, XM or Vantage account with the BackComTrader link', w1s1d: 'The account must be opened under our partner link / code (Exness: bc1000).',
    w1s2: 'Link the account in the app', w1s2d: 'Enter your MT5 account number or broker e-mail on the Link account page.',
    w1s3: 'Wait for admin approval', w1s3d: 'Once the account is approved, the Bot EA unlocks on this page.',
    openAt: 'Open account', linkCta: 'Link an account',
    way2: 'Way 2 · Register as an IB (Exness partner)', way2Tag: 'For introducers',
    w2s1: 'Register as an IB with the doitacsan link', w2s1d: 'Open your Exness partner area under the BackComTrader recruitment link.',
    w2s2: 'Send the request below', w2s2d: 'Enter your IB account or partner ID so an admin can check it.',
    w2s3: 'Wait for admin approval', w2s3d: 'You are notified in the app, by e-mail and on Telegram when approved.',
    ibCta: 'Register as an IB (doitacsan)',
    formTitle: 'I registered as an IB (doitacsan)',
    fAccount: 'IB account / partner ID', fAccountPh: 'e.g. 12345678 or your partner e-mail', fNote: 'Note (optional)', fNotePh: 'Sign-up date, e-mail used…',
    fSubmit: 'Send request', fSending: 'Sending…', fSent: 'Request sent. An admin will review it soon.',
    fErrAccount: 'Enter your IB account or partner ID (3–64 characters, no spaces).', fErr: 'Could not send the request. Try again later.',
    fPendingT: 'Request awaiting review', fPendingD: 'Sent {date} · IB {account}',
    fRejectedT: 'Your last request was not approved', fRejectedD: 'Reason: {reason}. You can check and send a new request.',
    fApprovedT: 'IB registration approved', fApprovedD: 'IB {account}',
    featTitle: 'What you get',
    feats: [['bc-ic-rebate', 'Rebate tracking', 'This month’s rebates and what you are missing, per account.'], ['bc-ic-platform', 'Fast entries', 'Place trades in the app; they go straight into your MT5.'], ['bc-ic-ea-bot', '5 trading bots', 'Gold grid, Keltner breakout, copy, reverse copy and Heikin Ashi scalp.'], ['bc-ic-risk', 'Risk brakes', 'Five risk brakes that run inside MT5 to keep the account safe.']],
    more: `${EA_NAME} details`,
    risk: 'CFD and forex trading is leveraged and carries a high risk of losing money. The Bot EA is a tool and does not guarantee profit. Try it on a demo account first.',
    err: 'Could not load your status. Try again later.', retry: 'Retry',
  },
};

/** Client strings (the runtime fills the status, the form states and the CTA). */
const CLIENT_KEYS = ['locked', 'unlocked', 'checking', 'ctaOn', 'ctaOff', 'ctaHintOn', 'ctaHintOff', 'condBroker', 'condBrokerNone', 'condIb', 'condIbNone', 'ibPending', 'ibRejected', 'ibApproved', 'resultOn', 'resultOff', 'fSubmit', 'fSending', 'fSent', 'fErrAccount', 'fErr', 'fPendingT', 'fPendingD', 'fRejectedT', 'fRejectedD', 'fApprovedT', 'fApprovedD', 'err', 'retry'];

function body(lang) {
  const s = S[lang];
  const L = lang === 'vi' ? 'vi' : 'en';
  const shot = `/assets/img/promos/lamboea/lamboea-home-${L}-960.webp`;
  const step = (n, t, d, extra = '') => `<li class="be-step"><span class="be-step-n">${n}</span><div class="be-step-b"><p class="be-step-t">${esc(t)}</p><p class="be-step-d">${esc(d)}</p>${extra}</div></li>`;
  const brokerBtns = `<div class="be-brokers">${BROKERS.map((b) => `<a class="be-broker" href="/${L}/go/${b.slug}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="botea_open_${b.slug}"><img src="/assets/img/brand/brokers/${b.slug}.webp" alt="" width="22" height="22" loading="lazy" decoding="async"><span>${esc(b.name)}</span><span class="be-sr">${esc(s.openAt)}</span>${icon('external', 'be-ext')}</a>`).join('')}</div>`;
  const cond = (key) => `<li class="be-cond" data-cond="${key}" data-state="wait"><span class="be-tick" aria-hidden="true">${icon('check')}</span><div class="be-cond-b"><p class="be-cond-t">${esc(key === 'broker' ? s.condBroker : s.condIb)}</p><p class="be-cond-d" data-cond-d>${esc(s.checking)}</p></div></li>`;
  const i18n = Object.fromEntries(CLIENT_KEYS.map((k) => [k, s[k]]));
  return `<div class="ap-page be" data-botea data-state="loading">
<script type="application/json" data-botea-i18n>${JSON.stringify(i18n).replace(/</g, '\\u003c')}</script>
<section class="be-hero keep-dark" aria-labelledby="be-h1">
  <span class="be-hero-glow" aria-hidden="true"></span>
  <div class="be-hero-main">
    <p class="be-eyebrow"><img src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">${esc(s.eyebrow)}</p>
    <h1 id="be-h1" class="be-h1">${esc(s.h1a)} <span class="be-gold">${esc(s.h1b)}</span></h1>
    <p class="be-lead">${esc(s.lead)}</p>
    <div class="be-cta-box">
      <p class="be-pill" data-botea-pill><span class="be-pill-dot"></span><span data-botea-pill-t>${esc(s.checking)}</span></p>
      <a class="be-cta" data-botea-cta role="link" aria-disabled="true" tabindex="-1" target="_blank" rel="noopener">${icon('lock', 'be-cta-ic is-lock')}${icon('telegram', 'be-cta-ic is-tg')}<span data-botea-cta-t>${esc(s.ctaOff)}</span></a>
      <p class="be-cta-hint" data-botea-hint>${esc(s.ctaHintOff)}</p>
    </div>
    <ul class="be-points">${s.points.map((p) => `<li>${icon('checkCircle')}<span>${esc(p)}</span></li>`).join('')}</ul>
    <p class="be-meta">${esc(s.meta)}</p>
  </div>
  <figure class="be-hero-shot"><img src="${shot}" alt="${esc(EA_NAME)}" width="960" height="600" decoding="async" fetchpriority="high"></figure>
</section>

<section class="ap-card be-status" aria-labelledby="be-st-h">
  <header class="be-sec-h"><h2 id="be-st-h" class="be-h2">${esc(s.statusTitle)}</h2><p class="be-sub">${esc(s.statusSub)}</p></header>
  <ul class="be-conds">${cond('broker')}${cond('ib')}</ul>
  <p class="be-result" data-botea-result aria-live="polite"></p>
  <div class="be-err" data-botea-err hidden><p>${esc(s.err)}</p><button type="button" class="ap-btn-ghost is-sm" data-botea-retry>${esc(s.retry)}</button></div>
</section>

<section class="be-ways" aria-labelledby="be-ways-h">
  <header class="be-sec-h"><h2 id="be-ways-h" class="be-h2">${esc(s.waysTitle)}</h2><p class="be-sub">${esc(s.waysSub)}</p></header>
  <div class="be-ways-grid">
    <article class="ap-card be-way" data-way="broker">
      <header class="be-way-h"><span class="be-way-ic">${muse('bc-ic-account-check', 44)}</span><div><span class="be-tag">${esc(s.way1Tag)}</span><h3 class="be-h3">${esc(s.way1)}</h3></div></header>
      <ol class="be-steps">
        ${step(1, s.w1s1, s.w1s1d, brokerBtns)}
        ${step(2, s.w1s2, s.w1s2d, `<a class="ap-btn be-btn" href="${appUrl(lang, '/rebates/connect?type=forex')}">${icon('plus')}<span>${esc(s.linkCta)}</span></a>`)}
        ${step(3, s.w1s3, s.w1s3d)}
      </ol>
    </article>
    <article class="ap-card be-way" data-way="ib">
      <header class="be-way-h"><span class="be-way-ic">${muse('bc-ic-partner', 44)}</span><div><span class="be-tag">${esc(s.way2Tag)}</span><h3 class="be-h3">${esc(s.way2)}</h3></div></header>
      <ol class="be-steps">
        ${step(1, s.w2s1, s.w2s1d, `<a class="ap-btn-ghost be-btn" href="${IB_LINK}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="botea_ib_doitacsan">${icon('external')}<span>${esc(s.ibCta)}</span></a>`)}
        ${step(2, s.w2s2, s.w2s2d)}
        ${step(3, s.w2s3, s.w2s3d)}
      </ol>
      <div class="be-ib" data-botea-ib>
        <div class="be-ib-state" data-botea-ib-state hidden></div>
        <form class="be-form" data-botea-form novalidate>
          <p class="be-form-t">${esc(s.formTitle)}</p>
          <label class="be-field"><span class="be-label">${esc(s.fAccount)} <b aria-hidden="true">*</b></span><input class="be-input" name="ib_account" autocomplete="off" maxlength="64" required placeholder="${esc(s.fAccountPh)}"></label>
          <label class="be-field"><span class="be-label">${esc(s.fNote)}</span><textarea class="be-input" name="note" rows="2" maxlength="1000" placeholder="${esc(s.fNotePh)}"></textarea></label>
          <p class="be-form-err" data-botea-form-err role="alert" hidden></p>
          <button type="submit" class="ap-btn be-submit">${icon('send')}<span>${esc(s.fSubmit)}</span></button>
        </form>
      </div>
    </article>
  </div>
</section>

<section class="be-feats-wrap" aria-labelledby="be-ft-h">
  <header class="be-sec-h"><h2 id="be-ft-h" class="be-h2">${esc(s.featTitle)}</h2></header>
  <ul class="be-feats">${s.feats.map(([ic, t, d]) => `<li class="ap-card be-feat">${muse(ic, 40)}<p class="be-feat-t">${esc(t)}</p><p class="be-feat-d">${esc(d)}</p></li>`).join('')}</ul>
  <p class="be-risk">${icon('alert')}<span>${esc(s.risk)} <a href="/${L}/lamboea">${esc(s.more)}</a></span></p>
</section>
</div>`;
}

export default async (ctx) => both((lang) => appPage(ctx, {
  wrap: false, lang, path: '/bot-ea', title: S[lang].title, body: body(lang),
  css: ['/assets/css/app/bot-ea.css'], modules: ['/assets/js/app/bot-ea.js'],
}));
