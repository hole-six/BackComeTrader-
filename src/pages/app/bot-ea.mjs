// BackComTrader /app — Bot EA (Nam Anh EA, MT5 for Windows) for partners: /app/bot-ea, /vi/app/bot-ea.
// Owner rule (docs/DECISIONS.md "Bot EA partner rule", 2026-12-03): the bot is free for partners only. Partner = an
// Exness / XM / Vantage account linked in the app and approved by an admin, OR an IB registration under our recruitment
// link (Exness, XM or Vantage) approved by an admin. The page shows the two ways, the live checklist and, for eligible users
// only, the Telegram group button. The group URL is NEVER in this HTML or in the JS: assets/js/app/bot-ea.js reads it
// from GET /api/user/bot-ea (server/routes/bot-ea.mjs), which only sends it to eligible users.
import { appPage, both, esc, icon, appUrl } from './_shell.mjs';
import { muse } from './tools-kit.mjs';
import { SUPPORTED, VENUES } from '../../config/brokers.mjs';
import { EA_NAME, PARTNER_CODES } from '../../config/brand.mjs';

const IB_BROKERS = ['exness', 'xm', 'vantage'];
const BROKERS = SUPPORTED.filter((s) => VENUES[s] && VENUES[s].kind === 'forex').map((s) => ({ slug: s, name: VENUES[s].name }));

const S = {
  vi: {
    title: 'Bot EA',
    eyebrow: 'Bot EA · dành cho đối tác',
    h1a: 'Bot EA miễn phí', h1b: 'dành cho đối tác',
    lead: 'Kết nối tài khoản sàn qua link của BackComTrader hoặc đăng ký IB. Khi được duyệt, bạn tải bot miễn phí ngay trên trang này, kèm hướng dẫn sử dụng.',
    locked: 'Chưa mở khoá', unlocked: 'Đã mở khoá', checking: 'Đang kiểm tra…',
    ctaOn: 'Tham gia nhóm Telegram BackComTrader', ctaOff: 'Cần trở thành đối tác',
    ctaHintOn: 'Tải bot ở mục bên dưới. Nhóm Telegram để hỏi đáp và nhận cập nhật.',
    ctaHintOff: 'Hoàn thành 1 trong 2 cách bên dưới để mở khoá.',
    statusTitle: 'Trạng thái của bạn', statusSub: 'Chỉ cần đạt 1 trong 2 điều kiện.',
    condBroker: 'Tài khoản sàn đối tác đã được duyệt', condBrokerNone: 'Chưa có tài khoản Exness, XM hoặc Vantage nào được duyệt',
    condIb: 'Đăng ký IB đã được duyệt', condIbNone: 'Chưa gửi yêu cầu IB',
    ibPending: 'Yêu cầu IB đang chờ duyệt', ibRejected: 'Yêu cầu IB chưa được duyệt', ibApproved: 'Đăng ký IB đã được duyệt',
    resultOn: 'Bạn đã đủ điều kiện dùng Bot EA.', resultOff: 'Bạn chưa đủ điều kiện dùng Bot EA.',
    waysTitle: '2 cách mở khoá Bot EA', waysSub: 'Chọn cách phù hợp với bạn. Cả hai đều miễn phí.',
    way1: 'Cách 1 · Mở tài khoản sàn qua link đối tác', way1Tag: 'Phổ biến',
    w1s1: 'Mở tài khoản Exness, XM hoặc Vantage qua link của BackComTrader', w1s1d: 'Tài khoản phải được mở dưới link / mã đối tác của chúng tôi (Exness: bc1000, XM: BACKCOMTRADER, Vantage: backcomtrader).',
    w1s2: 'Liên kết tài khoản trong App', w1s2d: 'Với XM, nhập Client ID giao dịch. Với Exness, bạn có thể dùng email đăng ký tại sàn.',
    w1s3: 'Chờ admin duyệt', w1s3d: 'Khi tài khoản được duyệt, Bot EA tự mở khoá trên trang này.',
    openAt: 'Mở tài khoản', linkCta: 'Liên kết tài khoản',
    way2: 'Cách 2 · Đăng ký làm đối tác IB', way2Tag: 'Dành cho IB',
    w2s1: 'Đăng ký qua link đối tác của sàn', w2s1d: 'Exness dùng mã doitacsan, Vantage dùng mã backcomtrader. Với XM, đăng ký qua link IB của BackComTrader.',
    w2s2: 'Gửi yêu cầu xác minh', w2s2d: 'Chọn sàn và nhập mã đối tác hiển thị trong cổng IB. Với XM, hãy dùng ID đối tác, khác với Client ID giao dịch.',
    w2s3: 'Chờ admin đối chiếu và duyệt', w2s3d: 'Sau khi được duyệt, bạn có thể dùng Bot EA và xem Đào tạo đối tác.',
    ibCta: 'Đăng ký IB',
    formTitle: 'Tôi đã đăng ký làm IB', selectBroker: 'Sàn đã đăng ký IB',
    fAccount: 'Tài khoản / mã đối tác IB', fAccountPh: 'VD: 12345678 hoặc email đối tác', fNote: 'Ghi chú (không bắt buộc)', fNotePh: 'Ngày đăng ký, email dùng để đăng ký…',
    fSubmit: 'Gửi yêu cầu', fSending: 'Đang gửi…', fSent: 'Đã gửi yêu cầu. Admin sẽ duyệt sớm.',
    fErrAccount: 'Nhập tài khoản hoặc mã đối tác IB (3–64 ký tự, không dấu cách).', fErr: 'Không gửi được yêu cầu. Thử lại sau.',
    fPendingT: 'Yêu cầu đang chờ duyệt', fPendingD: 'Đã gửi {date} · IB {account}',
    fRejectedT: 'Yêu cầu trước chưa được duyệt', fRejectedD: 'Lý do: {reason}. Bạn có thể kiểm tra lại và gửi yêu cầu mới.',
    fApprovedT: 'Đăng ký IB đã được duyệt', fApprovedD: 'IB {account}',
    dlCta: 'Tải bot và xem hướng dẫn',
    gdTitle: 'Cách nhận Bot EA', gdSub: 'Bot EA miễn phí cho đối tác BackComTrader. Làm theo 4 bước:',
    gd1: 'Trở thành đối tác', gd1d: 'Mở tài khoản Exness, XM hoặc Vantage qua link của BackComTrader, hoặc đăng ký làm đối tác IB (xem mục "2 cách mở khoá Bot EA" bên dưới).',
    gd2: 'Liên kết tài khoản và chờ duyệt', gd2d: 'Liên kết tài khoản sàn trong App (hoặc gửi yêu cầu IB). Admin duyệt xong, Bot EA tự mở khoá trên trang này.',
    gd3: 'Gửi số tài khoản MT5 để kích hoạt', gd3d: 'Nhập số tài khoản MT5 sẽ chạy bot ở mục "Kích hoạt Bot EA". Admin kích hoạt xong bạn nhận thông báo.',
    gd4: 'Tải bot và cài vào MT5', gd4d: 'Tải file bot (.ex5) ở mục "Tải Bot EA và hướng dẫn", đọc hướng dẫn, chép vào MT5, bật Algo Trading. Bot chỉ chạy trên MetaTrader 5 (Windows hoặc VPS).',
    dlTitle: 'Tải Bot EA và hướng dẫn', dlSub: 'Tải file bot (.ex5) và đọc hướng dẫn sử dụng. Bot chỉ chạy trên tài khoản MT5 đã được kích hoạt (mục bên dưới).',
    actTitle: 'Kích hoạt Bot EA cho tài khoản MT5', actSub: 'Gắn số tài khoản MT5 sẽ chạy bot. Admin kiểm tra rồi kích hoạt số này, bạn sẽ nhận thông báo khi xong.',
    actPlatform: 'Nền tảng', actAccount: 'Số tài khoản MT5', actAccountPh: 'VD: 12345678',
    actAck: 'Tôi hiểu: số tài khoản đã gắn thì tôi không tự đổi hoặc thu hồi được.',
    actSubmit: 'Gửi yêu cầu kích hoạt', actSending: 'Đang gửi…', actSent: 'Đã gửi yêu cầu kích hoạt. Admin sẽ duyệt sớm.',
    actErrAccount: 'Nhập số tài khoản MT5 (5–12 chữ số).', actErrAck: 'Hãy đánh dấu xác nhận trước khi gửi.', actErrTaken: 'Số tài khoản này đã được gắn cho một yêu cầu khác.',
    actPendingT: 'Yêu cầu kích hoạt đang chờ duyệt', actPendingD: 'Đã gửi {date} · MT5 {account}',
    actActiveT: 'Bot EA đã kích hoạt', actActiveD: 'MT5 {account}. Mở MT5, gắn bot vào biểu đồ và bật Algo Trading.',
    actRejectedT: 'Yêu cầu kích hoạt chưa được duyệt', actRejectedD: 'Lý do: {reason}. Bạn có thể gửi số tài khoản khác.',
    risk: 'Giao dịch CFD và forex có đòn bẩy, rủi ro mất vốn cao. Bot EA là công cụ hỗ trợ, không đảm bảo lợi nhuận. Hãy chạy thử trên tài khoản demo trước.',
    err: 'Không tải được trạng thái. Thử lại sau.', retry: 'Thử lại',
    pausedT: 'Quyền lợi đang tạm khoá', pausedD: 'Từ {date}, Bot EA, indicator và tài nguyên tạm khoá vì tài khoản giao dịch bạn liên kết đã lâu không có giao dịch. Tài khoản App và hoàn phí vẫn hoạt động bình thường. Khi đã giao dịch lại, bấm nút bên dưới để được mở lại.',
    resumeAccount: 'Số tài khoản MT4/MT5 đang giao dịch (không bắt buộc)', resumeAccountPh: 'VD: 12345678', resumeSubmit: 'Tôi đã giao dịch lại', resumeSending: 'Đang gửi…', resumeSent: 'Đã gửi. Admin sẽ kiểm tra giao dịch và mở lại sớm.',
    resumeAskedT: 'Đã gửi yêu cầu mở lại', resumeAskedD: 'Gửi {date}. Admin kiểm tra giao dịch mới của bạn rồi mở lại; bạn sẽ nhận thông báo.', resumeErr: 'Số tài khoản không hợp lệ (3–64 ký tự, không dấu cách).',
  },
  en: {
    title: 'Bot EA',
    eyebrow: 'Bot EA · for partners',
    h1a: 'Free Bot EA', h1b: 'for partners',
    lead: 'Link a broker account opened with the BackComTrader link, or register as an IB. Once approved, you download the bot for free right on this page, with its user guide.',
    locked: 'Locked', unlocked: 'Unlocked', checking: 'Checking…',
    ctaOn: 'Join the BackComTrader Telegram group', ctaOff: 'Become a partner first',
    ctaHintOn: 'Download the bots in the section below. The Telegram group is for questions and updates.',
    ctaHintOff: 'Complete one of the two ways below to unlock it.',
    statusTitle: 'Your status', statusSub: 'You only need one of the two.',
    condBroker: 'Partner broker account approved', condBrokerNone: 'No approved Exness, XM or Vantage account yet',
    condIb: 'IB registration approved', condIbNone: 'No IB request sent yet',
    ibPending: 'IB request awaiting review', ibRejected: 'IB request not approved', ibApproved: 'IB registration approved',
    resultOn: 'You have access to Bot EA.', resultOff: 'You do not have access to Bot EA yet.',
    waysTitle: '2 ways to unlock Bot EA', waysSub: 'Pick the one that suits you. Both are free.',
    way1: 'Way 1 · Open a broker account with our partner link', way1Tag: 'Most popular',
    w1s1: 'Open an Exness, XM or Vantage account with the BackComTrader link', w1s1d: 'The account must be opened under our partner link / code (Exness: bc1000, XM: BACKCOMTRADER, Vantage: backcomtrader).',
    w1s2: 'Link the account in the app', w1s2d: 'For XM, use your trading Client ID. For Exness, you can use your broker account email.',
    w1s3: 'Wait for admin approval', w1s3d: 'Once the account is approved, the Bot EA unlocks on this page.',
    openAt: 'Open account', linkCta: 'Link an account',
    way2: 'Way 2 · Register as an IB', way2Tag: 'For IB partners',
    w2s1: 'Register with the broker’s IB link', w2s1d: 'Use code doitacsan for Exness and backcomtrader for Vantage. For XM, sign up with the BackComTrader IB link.',
    w2s2: 'Send a verification request', w2s2d: 'Select the broker and enter the partner ID from your IB portal. For XM, your partner ID is separate from your trading Client ID.',
    w2s3: 'Wait for verification and approval', w2s3d: 'Once approved, you can use Bot EA and access Partner Training.',
    ibCta: 'Register as an IB',
    formTitle: 'I registered as an IB', selectBroker: 'IB broker',
    fAccount: 'IB account / partner ID', fAccountPh: 'e.g. 12345678 or your partner e-mail', fNote: 'Note (optional)', fNotePh: 'Sign-up date, e-mail used…',
    fSubmit: 'Send request', fSending: 'Sending…', fSent: 'Request sent. An admin will review it soon.',
    fErrAccount: 'Enter your IB account or partner ID (3–64 characters, no spaces).', fErr: 'Could not send the request. Try again later.',
    fPendingT: 'Request awaiting review', fPendingD: 'Sent {date} · IB {account}',
    fRejectedT: 'Your last request was not approved', fRejectedD: 'Reason: {reason}. You can check and send a new request.',
    fApprovedT: 'IB registration approved', fApprovedD: 'IB {account}',
    dlCta: 'Download and read the guide',
    gdTitle: 'How to get the Bot EA', gdSub: 'The Bot EA is free for BackComTrader partners. Four steps:',
    gd1: 'Become a partner', gd1d: 'Open an Exness, XM or Vantage account with the BackComTrader link, or register as an IB partner (see "2 ways to unlock Bot EA" below).',
    gd2: 'Link your account and wait for approval', gd2d: 'Link your broker account in the app (or send an IB request). Once an admin approves it, the Bot EA unlocks on this page.',
    gd3: 'Send your MT5 account number to activate', gd3d: 'Enter the MT5 account number that will run the bot in "Activate the Bot EA". You are notified once an admin has activated it.',
    gd4: 'Download the bot and install it in MT5', gd4d: 'Download the bot file (.ex5) in "Download the Bot EA and its guide", read the guide, copy it into MT5 and turn on Algo Trading. The bot only runs on MetaTrader 5 (Windows or VPS).',
    dlTitle: 'Download the Bot EA and its guide', dlSub: 'Download the bot file (.ex5) and read the user guide. The bot only runs on an activated MT5 account (section below).',
    actTitle: 'Activate the Bot EA for your MT5 account', actSub: 'Bind the MT5 account that will run the bot. An admin checks and activates it, and you are notified when it is done.',
    actPlatform: 'Platform', actAccount: 'MT5 account number', actAccountPh: 'e.g. 12345678',
    actAck: 'I understand: once an account is bound I cannot change or withdraw it myself.',
    actSubmit: 'Send activation request', actSending: 'Sending…', actSent: 'Activation request sent. An admin will review it soon.',
    actErrAccount: 'Enter your MT5 account number (5–12 digits).', actErrAck: 'Tick the confirmation before sending.', actErrTaken: 'This account number is already bound to another request.',
    actPendingT: 'Activation request awaiting review', actPendingD: 'Sent {date} · MT5 {account}',
    actActiveT: 'Bot EA activated', actActiveD: 'MT5 {account}. Open MT5, attach the bot to a chart and turn on Algo Trading.',
    actRejectedT: 'Activation request not approved', actRejectedD: 'Reason: {reason}. You can send a different account number.',
    risk: 'CFD and forex trading is leveraged and carries a high risk of losing money. The Bot EA is a tool and does not guarantee profit. Try it on a demo account first.',
    err: 'Could not load your status. Try again later.', retry: 'Retry',
    pausedT: 'Your perks are paused', pausedD: 'Since {date}, the Bot EA, indicators and resources are paused because the trading account you linked has had no trades for a long time. Your app account and rebates keep working as usual. Once you trade again, press the button below to have them reopened.',
    resumeAccount: 'MT4/MT5 account you trade on (optional)', resumeAccountPh: 'e.g. 12345678', resumeSubmit: 'I am trading again', resumeSending: 'Sending…', resumeSent: 'Sent. An admin will check your trading and reopen them soon.',
    resumeAskedT: 'Reopen request sent', resumeAskedD: 'Sent {date}. An admin checks your new trades and reopens them; you will be notified.', resumeErr: 'Invalid account number (3–64 characters, no spaces).',
  },
};

/** Client strings (the runtime fills the status, the form states and the CTA). */
const CLIENT_KEYS = ['locked', 'unlocked', 'checking', 'ctaOn', 'ctaOff', 'ctaHintOn', 'ctaHintOff', 'condBroker', 'condBrokerNone', 'condIb', 'condIbNone', 'ibPending', 'ibRejected', 'ibApproved', 'resultOn', 'resultOff', 'fSubmit', 'fSending', 'fSent', 'fErrAccount', 'fErr', 'fPendingT', 'fPendingD', 'fRejectedT', 'fRejectedD', 'fApprovedT', 'fApprovedD', 'actSubmit', 'actSending', 'actSent', 'actErrAccount', 'actErrAck', 'actErrTaken', 'dlCta', 'actPendingT', 'actPendingD', 'actActiveT', 'actActiveD', 'actRejectedT', 'actRejectedD', 'err', 'retry', 'pausedT', 'pausedD', 'resumeSubmit', 'resumeSending', 'resumeSent', 'resumeAskedT', 'resumeAskedD', 'resumeErr'];

function body(lang) {
  const s = S[lang];
  const L = lang === 'vi' ? 'vi' : 'en';
  const t = (vi, en) => L === 'vi' ? vi : en;
  const step = (n, t, d, extra = '') => `<li class="be-step"><span class="be-step-n">${n}</span><div class="be-step-b"><p class="be-step-t">${esc(t)}</p><p class="be-step-d">${esc(d)}</p>${extra}</div></li>`;
  const brokerBtns = `<div class="be-brokers">${BROKERS.map((b) => `<a class="be-broker" href="/${L}/go/${b.slug}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="botea_open_${b.slug}"><img src="/assets/img/brand/brokers/${b.slug}.webp" alt="" width="22" height="22" loading="lazy" decoding="async"><span>${esc(b.name)}</span><span class="be-sr">${esc(s.openAt)}</span>${icon('external', 'be-ext')}</a>`).join('')}</div>`;
  const ibButtons = `<div class="be-brokers">${IB_BROKERS.map((broker) => `<a class="ap-btn-ghost be-btn" href="${esc(PARTNER_CODES[broker].ibUrl)}" target="_blank" rel="noopener sponsored" data-botea-ib-link="${broker}" data-track="cta_click" data-track-id="botea_ib_${broker}">${icon('external')}<span>${esc(s.ibCta)} ${esc(VENUES[broker].name)}</span></a>`).join('')}</div>`;
  const cond = (key) => `<li class="be-cond" data-cond="${key}" data-state="wait"><span class="be-tick" aria-hidden="true">${icon('check')}</span><div class="be-cond-b"><p class="be-cond-t">${esc(key === 'broker' ? s.condBroker : s.condIb)}</p><p class="be-cond-d" data-cond-d>${esc(s.checking)}</p></div></li>`;
  const i18n = Object.fromEntries(CLIENT_KEYS.map((k) => [k, s[k]]));
  return `<div class="ap-page be" data-botea data-state="loading">
<script type="application/json" data-botea-i18n>${JSON.stringify(i18n).replace(/</g, '\\u003c')}</script>
<section class="be-hero be-hero--solo keep-dark" aria-labelledby="be-h1">
  <span class="be-hero-glow" aria-hidden="true"></span>
  <div class="be-hero-main">
    <p class="be-eyebrow"><img src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">${esc(s.eyebrow)}</p>
    <h1 id="be-h1" class="be-h1">${esc(s.h1a)} <span class="be-gold">${esc(s.h1b)}</span></h1>
    <p class="be-lead">${esc(s.lead)}</p>
    <div class="be-cta-box">
      <p class="be-pill" data-botea-pill><span class="be-pill-dot"></span><span data-botea-pill-t>${esc(s.checking)}</span></p>
      <a class="be-cta" data-botea-cta role="link" aria-disabled="true" tabindex="-1" target="_blank" rel="noopener">${icon('lock', 'be-cta-ic is-lock')}${icon('telegram', 'be-cta-ic is-tg')}<span data-botea-cta-t>${esc(s.ctaOff)}</span></a>
      <p class="be-cta-hint" data-botea-hint>${esc(s.ctaHintOff)}</p>
      <a class="ap-btn-ghost be-btn" href="#check-account">${t('Tôi đã có tài khoản sàn', 'I already have a broker account')}</a>
    </div>
  </div>
</section>

<section class="ap-card be-guide" id="cach-nhan" aria-labelledby="be-gd-h">
  <header class="be-sec-h"><h2 id="be-gd-h" class="be-h2">${esc(s.gdTitle)}</h2><p class="be-sub">${esc(s.gdSub)}</p></header>
  <ol class="be-steps">
    ${step(1, s.gd1, s.gd1d)}
    ${step(2, s.gd2, s.gd2d)}
    ${step(3, s.gd3, s.gd3d)}
    ${step(4, s.gd4, s.gd4d)}
  </ol>
</section>

<section class="ap-card be-status" id="check-account" aria-labelledby="be-st-h">
  <header class="be-sec-h"><h2 id="be-st-h" class="be-h2">${esc(s.statusTitle)}</h2><p class="be-sub">${esc(s.statusSub)}</p></header>
  <ul class="be-conds">${cond('broker')}${cond('ib')}</ul>
  <p class="be-result" data-botea-result aria-live="polite"></p>
  <div class="be-paused" data-botea-paused hidden>
    <div class="be-ib-state is-rejected" data-botea-paused-state></div>
    <form class="be-form" data-botea-resume-form novalidate>
      <label class="be-field"><span class="be-label">${esc(s.resumeAccount)}</span><input class="be-input" name="account" autocomplete="off" maxlength="64" placeholder="${esc(s.resumeAccountPh)}"></label>
      <p class="be-form-err" data-botea-resume-err role="alert" hidden></p>
      <button type="submit" class="ap-btn be-submit">${icon('send')}<span>${esc(s.resumeSubmit)}</span></button>
    </form>
  </div>
  <div class="be-err" data-botea-err hidden><p>${esc(s.err)}</p><button type="button" class="ap-btn-ghost is-sm" data-botea-retry>${esc(s.retry)}</button></div>
  <div class="be-check">
    <h3 class="be-h3">${t('Kiểm tra tài khoản sàn đã có', 'Check an existing broker account')}</h3>
    <p class="be-sub">${t('Dùng tài khoản Exness, XM hoặc Vantage hiện có. Nếu chưa thấy ở đây, hãy liên kết số tài khoản giao dịch hoặc email đã đăng ký với sàn để được xác minh.', 'Use your existing Exness, XM or Vantage account. If it is missing here, link the trading account number or registered broker email for verification.')}</p>
    <ul class="be-conds" data-botea-accounts aria-live="polite" hidden></ul>
    <div class="be-brokers">
      <a class="ap-btn be-btn" href="${appUrl(lang, '/rebates/connect?type=forex')}">${esc(s.linkCta)}</a>
      <a class="ap-btn-ghost be-btn" href="${appUrl(lang, '/rebates/forex')}">${t('Quản lý tài khoản sàn', 'Manage linked accounts')}</a>
    </div>
  </div>
</section>

<section class="ap-card be-dl" id="tai-bot" data-botea-dl hidden aria-labelledby="be-dl-h">
  <header class="be-sec-h"><h2 id="be-dl-h" class="be-h2">${esc(s.dlTitle)}</h2><p class="be-sub">${esc(s.dlSub)}</p></header>
  <div class="be-dl-grid" data-botea-dl-grid aria-live="polite"></div>
</section>

<section class="ap-card be-act" id="kich-hoat" data-botea-act hidden aria-labelledby="be-act-h">
  <header class="be-sec-h"><h2 id="be-act-h" class="be-h2">${esc(s.actTitle)}</h2><p class="be-sub">${esc(s.actSub)}</p></header>
  <div class="be-ib-state" data-botea-act-state hidden></div>
  <form class="be-form" data-botea-act-form novalidate>
    <label class="be-field"><span class="be-label">${esc(s.actPlatform)}</span><input class="be-input" value="MT5" readonly aria-readonly="true"></label>
    <label class="be-field"><span class="be-label">${esc(s.actAccount)} <b aria-hidden="true">*</b></span><input class="be-input" name="account" inputmode="numeric" autocomplete="off" maxlength="12" required placeholder="${esc(s.actAccountPh)}"></label>
    <label class="be-ack"><input type="checkbox" name="ack"><span>${esc(s.actAck)}</span></label>
    <p class="be-form-err" data-botea-act-err role="alert" hidden></p>
    <button type="submit" class="ap-btn be-submit">${icon('send')}<span>${esc(s.actSubmit)}</span></button>
  </form>
</section>

<section class="be-ways" id="cach-mo-khoa" aria-labelledby="be-ways-h">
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
        ${step(1, s.w2s1, s.w2s1d, ibButtons)}
        ${step(2, s.w2s2, s.w2s2d)}
        ${step(3, s.w2s3, s.w2s3d)}
      </ol>
      <div class="be-ib" id="check-ib" data-botea-ib>
        <label class="be-field"><span class="be-label">${esc(s.selectBroker)}</span><select class="be-input" data-botea-ib-broker>${IB_BROKERS.map((broker) => `<option value="${broker}">${esc(VENUES[broker].name)}</option>`).join('')}</select></label>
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

<p class="be-risk">${icon('alert')}<span>${esc(s.risk)}</span></p>
</div>`;
}

export default async (ctx) => both((lang) => appPage(ctx, {
  wrap: false, lang, path: '/bot-ea', title: S[lang].title, body: body(lang),
  css: ['/assets/css/app/bot-ea.css'], modules: ['/assets/js/app/bot-ea.js'],
}));
