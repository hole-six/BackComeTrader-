// Branded BackComTrader e-mail templates (gold on graphite), VI + EN, HTML + plain text. Every other registry language
// (src/config/langs.mjs) is rendered in English (tplLang).
// render(name, {locale, origin, data, unsubscribeUrl, prefsUrl}) -> {subject, html, text}. Every interpolated value is HTML-escaped.

import { tplLang } from '../lib/langs.mjs';

export const TEMPLATES = [
  'verify', 'welcome', 'login-alert', 'password-reset', 'rebate-credited', 'withdrawal-status',
  'generic', 'consult-lead', 'test', 'uid-link-status', 'broker-account-approved', 'security-code',
  // customer e-mail system (server/mail/lifecycle.mjs, server/mail/campaigns.mjs; copy in ./templates-lifecycle.mjs)
  'verify-reminder', 'onboarding-1', 'onboarding-2', 'onboarding-3', 'onboarding-4', 'pending-check', 'no-rebate-tips',
  'first-rebate', 'withdraw-reminder', 'monthly-summary', 'inactive', 'referral-signup', 'referral-first-rebate',
  'bot-ea-request', 'bot-ea-unlocked', 'campaign',
];

const C = {
  page: '#0B0B0C', card: '#141416', edge: '#26262A', soft: '#1C1C1F', ink: '#F7F6F2', ink2: '#B8B6AF', ink3: '#8A8880',
  gold: '#FFC72C', goldEdge: '#8A6A12', onGold: '#121110', up: '#3DDC97', down: '#FF6B6B',
};
const FONT = "'Be Vietnam Pro','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// BackComTrader contacts (docs/DECISIONS.md "Socials"); the brokers it offers: Exness, XM, Vantage (server/lib/supported.mjs).
const TELEGRAM = 'https://t.me/SP_BackComTrader';
const TELEGRAM_COMMUNITY = 'https://t.me/backcomtrader_vn';
const EMAIL = 'backcomtrader.vn@gmail.com';
const ZALO = 'https://zalo.me/0826016666';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

export function fmtTime(ms, locale) {
  const d = new Date(ms);
  const s = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
  return s + ' (GMT+7)';
}

export function fmtMoney(amount, currency = 'USD') {
  const n = Number(amount);
  const v = Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(amount ?? '');
  return `${v} ${currency || ''}`.trim();
}

/** Short device description from a User-Agent string (no external parser). */
export function describeUa(ua) {
  const s = String(ua || '');
  if (!s) return 'Unknown device';
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /CocCoc/.test(s) ? 'Cốc Cốc' : /Firefox\//.test(s) ? 'Firefox'
    : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(s) ? 'iOS' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /Mac OS X/.test(s) ? 'macOS'
    : /Linux/.test(s) ? 'Linux' : 'Unknown OS';
  return `${browser} · ${os}`;
}

const T = {
  vi: {
    hello: (n) => (n ? `Xin chào ${n},` : 'Xin chào,'),
    footer: 'Bạn nhận email này vì có tài khoản hoặc yêu cầu tại BackComTrader.',
    support: 'Cần hỗ trợ? Nhắn chúng tôi qua Telegram',
    ignore: 'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.',
    linkHint: 'Nếu nút không hoạt động, sao chép liên kết sau vào trình duyệt:',
    rights: 'BackComTrader. Hoàn phí giao dịch CFD: Exness, XM, Vantage.',
    contact: 'Email',
    unsub: 'Huỷ nhận loại email này',
    prefs: 'Tuỳ chỉnh email',
    why: 'Bạn nhận email này vì đang bật',
    whyAny: 'Email thông báo từ BackComTrader',
  },
  en: {
    hello: (n) => (n ? `Hi ${n},` : 'Hi,'),
    footer: 'You are receiving this email because you have an account or made a request at BackComTrader.',
    support: 'Need help? Message us on Telegram',
    ignore: 'If you did not make this request, you can ignore this email.',
    linkHint: 'If the button does not work, copy this link into your browser:',
    rights: 'BackComTrader. CFD trading rebates: Exness, XM, Vantage.',
    contact: 'Email',
    unsub: 'Unsubscribe from these e-mails',
    prefs: 'E-mail preferences',
    why: 'You get this because you turned on',
    whyAny: 'BackComTrader notification e-mail',
  },
};

const WD_STATUS = {
  vi: { pending: 'Đang chờ duyệt', approved: 'Đã duyệt', processing: 'Đang xử lý', completed: 'Hoàn tất', rejected: 'Bị từ chối', cancelled: 'Đã huỷ' },
  en: { pending: 'Pending review', approved: 'Approved', processing: 'Processing', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled' },
};

// ---------------------------------------------------------------------------------------------------------------
// Layout

function wordmark() {
  return `<span style="font-family:${FONT};font-size:22px;font-weight:800;letter-spacing:-0.3px;color:${C.ink};">BackCom<span style="color:${C.gold};">Trader</span></span>`;
}

function button(label, url) {
  const href = safeUrl(url);
  if (!href || !label) return '';
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px;">
  <tr><td align="center" bgcolor="${C.gold}" style="border-radius:12px;background:${C.gold};">
    <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:${C.onGold};text-decoration:none;border-radius:12px;border:1px solid ${C.goldEdge};">${esc(label)}</a>
  </td></tr>
</table>`;
}

const linkOk = (u) => Boolean(safeUrl(u)) || /^mailto:[^\s<>"']+$/.test(String(u || ''));
function linksBlock(links) {
  const r = (links || []).filter((x) => x && x[0] && linkOk(x[1]));
  if (!r.length) return '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px;">${r.map(([label, url]) => `<tr><td style="padding:4px 0;font-family:${FONT};font-size:15px;line-height:22px;"><span style="color:${C.gold};">&#8594;</span> <a href="${esc(url)}" target="_blank" style="color:${C.gold};text-decoration:underline;">${esc(label)}</a></td></tr>`).join('')}</table>`;
}

function detailsTable(rows) {
  const r = rows.filter((x) => x && x[1] != null && x[1] !== '');
  if (!r.length) return '';
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 4px;border:1px solid ${C.edge};border-radius:12px;background:${C.soft};">
  ${r.map(([k, v, color], i) => `<tr>
    <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.edge};` : ''}font-family:${FONT};font-size:13px;color:${C.ink3};white-space:nowrap;vertical-align:top;">${esc(k)}</td>
    <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.edge};` : ''}font-family:${FONT};font-size:14px;font-weight:600;color:${color || C.ink};text-align:right;word-break:break-word;">${esc(v)}</td>
  </tr>`).join('')}
</table>`;
}

/**
 * Build the HTML + text bodies from one structure.
 * m = {locale, origin, preheader, title, greeting, paras[], button{label,url}, details[[k,v,color]], after[], note, highlight}
 */
function layout(m) {
  const t = T[m.locale] || T.vi;
  const origin = safeUrl(m.origin) || 'https://backcomtrader.vn';
  const p = (s) => `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.ink2};">${esc(s)}</p>`;
  const highlight = m.highlight
    ? `<p style="margin:8px 0 18px;font-family:${FONT};font-size:34px;line-height:40px;font-weight:800;color:${C.gold};">${esc(m.highlight)}</p>` : '';
  const btnUrl = m.button && safeUrl(m.button.url);
  const html = `<!doctype html>
<html lang="${m.locale === 'en' ? 'en' : 'vi'}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${esc(m.title)}</title>
<style>
  body{margin:0;padding:0;background:${C.page};}
  a{color:${C.gold};}
  @media (max-width:620px){ .bct-card{padding:28px 20px !important;} .bct-wrap{padding:16px 10px !important;} .bct-h1{font-size:22px !important;line-height:30px !important;} }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${esc(m.preheader || m.title)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
<tr><td align="center" class="bct-wrap" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
    <tr><td style="padding:0 4px 20px;">
      <a href="${esc(origin)}" target="_blank" style="text-decoration:none;">${wordmark()}</a>
    </td></tr>
    <tr><td class="bct-card" bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.edge};border-top:3px solid ${C.gold};border-radius:16px;padding:36px 36px 30px;">
      <h1 class="bct-h1" style="margin:0 0 18px;font-family:${FONT};font-size:24px;line-height:32px;font-weight:800;color:${C.ink};">${esc(m.title)}</h1>
      ${m.greeting ? `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.ink};">${esc(m.greeting)}</p>` : ''}
      ${highlight}
      ${m.image && safeUrl(m.image) ? `<img src="${esc(m.image)}" alt="" width="528" style="display:block;width:100%;max-width:528px;height:auto;margin:0 0 18px;border:0;border-radius:12px;">` : ''}
      ${(m.paras || []).map(p).join('')}
      ${m.rich || ''}
      ${m.list && m.list.length ? `<ol style="margin:4px 0 16px;padding-left:22px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.ink2};">${m.list.map((x) => `<li style="margin:0 0 8px;">${esc(x)}</li>`).join('')}</ol>` : ''}
      ${linksBlock(m.links)}
      ${detailsTable(m.details || [])}
      ${m.button ? button(m.button.label, m.button.url) : ''}
      ${btnUrl ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:18px;color:${C.ink3};">${esc(t.linkHint)}<br><a href="${esc(btnUrl)}" style="color:${C.gold};word-break:break-all;">${esc(btnUrl)}</a></p>` : ''}
      ${(m.after || []).map(p).join('')}
      ${linksBlock(m.links2)}
      ${m.note ? `<p style="margin:22px 0 0;padding-top:18px;border-top:1px solid ${C.edge};font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};">${esc(m.note)}</p>` : ''}
    </td></tr>
    <tr><td style="padding:22px 8px 0;font-family:${FONT};font-size:12px;line-height:19px;color:${C.ink3};text-align:center;">
      ${esc(t.support)}: <a href="${TELEGRAM}" style="color:${C.gold};text-decoration:none;">${TELEGRAM.slice(8)}</a> · Zalo <a href="${ZALO}" style="color:${C.gold};text-decoration:none;">0826.016.666</a> · ${esc(t.contact)} <a href="mailto:${EMAIL}" style="color:${C.gold};text-decoration:none;">${EMAIL}</a><br>
      ${esc(t.footer)}<br>
      ${m.unsub && safeUrl(m.unsub.url) ? `${esc(m.unsub.label)} · <a href="${esc(m.unsub.url)}" style="color:${C.ink3};">${esc(t.unsub)}</a>${safeUrl(m.unsub.prefs) ? ` · <a href="${esc(m.unsub.prefs)}" style="color:${C.ink3};">${esc(t.prefs)}</a>` : ''}<br>` : ''}
      &copy; ${new Date().getFullYear()} ${esc(t.rights)} · <a href="${esc(origin)}" style="color:${C.ink3};">${esc(origin.replace(/^https?:\/\//, ''))}</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const lines = ['BackComTrader', '', m.title, ''];
  if (m.greeting) lines.push(m.greeting, '');
  if (m.highlight) lines.push(m.highlight, '');
  for (const s of m.paras || []) lines.push(s, '');
  if (m.richText) lines.push(m.richText, '');
  (m.list || []).forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  if ((m.list || []).length) lines.push('');
  const links = (m.links || []).filter((x) => x && x[0] && linkOk(x[1]));
  for (const [label, url] of links) lines.push(`${label}: ${url}`);
  if (links.length) lines.push('');
  for (const [k, v] of (m.details || []).filter((x) => x && x[1] != null && x[1] !== '')) lines.push(`${k}: ${v}`);
  if ((m.details || []).length) lines.push('');
  if (btnUrl) lines.push(`${m.button.label}: ${btnUrl}`, '');
  for (const s of m.after || []) lines.push(s, '');
  for (const [label, url] of (m.links2 || []).filter((x) => x && x[0] && linkOk(x[1]))) lines.push(`${label}: ${url}`);
  if (m.note) lines.push(m.note, '');
  lines.push('--', `${t.support}: ${TELEGRAM} · Zalo 0826.016.666 · ${t.contact} ${EMAIL}`, t.footer);
  if (m.unsub && safeUrl(m.unsub.url)) lines.push(`${m.unsub.label} · ${t.unsub}: ${m.unsub.url}`);
  lines.push(origin);
  return { html, text: lines.join('\n') };
}

// ---------------------------------------------------------------------------------------------------------------
// Templates. Each returns {subject, ...layout fields}.

const BUILD = {
  verify: (L, d) => (L === 'vi' ? {
    subject: 'Xác minh email của bạn - BackComTrader',
    title: 'Xác minh địa chỉ email',
    preheader: 'Bấm nút để kích hoạt tài khoản BackComTrader.',
    paras: ['Cảm ơn bạn đã đăng ký BackComTrader. Bấm nút bên dưới để xác minh email và kích hoạt tài khoản.'],
    button: { label: 'Xác minh email', url: d.url },
    ...(d.code ? { details: [['Hoặc nhập mã này trên trang xác minh', String(d.code), C.gold]] } : {}),
    note: `Liên kết có hiệu lực trong ${d.hours || 48} giờ và chỉ dùng được một lần. ${T.vi.ignore}`,
  } : {
    subject: 'Verify your email - BackComTrader',
    title: 'Verify your email address',
    preheader: 'Click the button to activate your BackComTrader account.',
    paras: ['Thanks for signing up for BackComTrader. Click the button below to verify your email and activate your account.'],
    button: { label: 'Verify email', url: d.url },
    ...(d.code ? { details: [['Or enter this code on the verification page', String(d.code), C.gold]] } : {}),
    note: `This link is valid for ${d.hours || 48} hours and can be used once. ${T.en.ignore}`,
  }),

  welcome: (L, d) => (L === 'vi' ? {
    subject: 'Chào mừng bạn đến với BackComTrader',
    title: 'Tài khoản đã sẵn sàng',
    preheader: 'Bắt đầu nhận hoàn phí cho mỗi lệnh giao dịch.',
    paras: [
      'Chào mừng bạn đến với BackComTrader. Từ giờ bạn có thể liên kết tài khoản Exness, XM, Vantage, theo dõi khối lượng giao dịch và nhận hoàn phí (backcom) định kỳ.',
      'Bước tiếp theo: mở bảng điều khiển, chọn sàn bạn đang giao dịch (Exness, XM hoặc Vantage) và liên kết tài khoản giao dịch.',
    ],
    button: { label: 'Mở bảng điều khiển', url: d.url },
  } : {
    subject: 'Welcome to BackComTrader',
    title: 'Your account is ready',
    preheader: 'Start earning a rebate on every trade.',
    paras: [
      'Welcome to BackComTrader. You can now link your Exness, XM and Vantage accounts, track your trading volume and receive regular rebates.',
      'Next step: open your dashboard, pick the broker you trade on (Exness, XM or Vantage) and link your trading account.',
    ],
    button: { label: 'Open dashboard', url: d.url },
  }),

  'login-alert': (L, d) => (L === 'vi' ? {
    subject: 'Đăng nhập mới vào tài khoản BackComTrader',
    title: 'Phát hiện đăng nhập mới',
    preheader: 'Tài khoản của bạn vừa được đăng nhập từ thiết bị hoặc địa chỉ IP mới.',
    paras: ['Tài khoản của bạn vừa được đăng nhập từ một thiết bị hoặc địa chỉ IP mới.'],
    details: [['Thời gian', d.time], ['Thiết bị', d.device], ['Địa chỉ IP', d.ip], ['Phương thức', d.method === 'google' ? 'Google' : 'Email và mật khẩu']],
    after: ['Nếu đó là bạn, không cần làm gì thêm. Nếu không phải bạn, hãy đổi mật khẩu ngay.'],
    button: { label: 'Đặt lại mật khẩu', url: d.resetUrl },
  } : {
    subject: 'New sign-in to your BackComTrader account',
    title: 'New sign-in detected',
    preheader: 'Your account was just signed in from a new device or IP address.',
    paras: ['Your account was just signed in from a new device or IP address.'],
    details: [['Time', d.time], ['Device', d.device], ['IP address', d.ip], ['Method', d.method === 'google' ? 'Google' : 'Email and password']],
    after: ['If this was you, there is nothing to do. If it was not, change your password now.'],
    button: { label: 'Reset password', url: d.resetUrl },
  }),

  'password-reset': (L, d) => (L === 'vi' ? {
    subject: 'Đặt lại mật khẩu BackComTrader',
    title: 'Đặt lại mật khẩu',
    preheader: 'Liên kết đặt lại mật khẩu của bạn.',
    paras: [d.reason === 'exists'
      ? 'Có người vừa thử đăng ký BackComTrader bằng email này, nhưng email đã có tài khoản. Nếu bạn quên mật khẩu, hãy đặt mật khẩu mới bằng nút bên dưới.'
      : 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Bấm nút bên dưới để chọn mật khẩu mới.'],
    button: { label: 'Đặt mật khẩu mới', url: d.url },
    note: `Liên kết có hiệu lực trong ${d.minutes || 60} phút và chỉ dùng được một lần. Sau khi đổi, mọi phiên đăng nhập cũ sẽ bị đăng xuất. ${T.vi.ignore}`,
  } : {
    subject: 'Reset your BackComTrader password',
    title: 'Reset your password',
    preheader: 'Your password reset link.',
    paras: [d.reason === 'exists'
      ? 'Someone just tried to sign up for BackComTrader with this email, but it already has an account. If you forgot your password, set a new one with the button below.'
      : 'We received a request to reset the password for your account. Click the button below to choose a new password.'],
    button: { label: 'Set a new password', url: d.url },
    note: `This link is valid for ${d.minutes || 60} minutes and can be used once. Changing your password signs out every other session. ${T.en.ignore}`,
  }),

  'rebate-credited': (L, d) => (L === 'vi' ? {
    subject: `Bạn vừa nhận ${fmtMoney(d.amount, d.currency)} hoàn phí`,
    title: 'Hoàn phí đã được cộng',
    preheader: `${fmtMoney(d.amount, d.currency)} đã được cộng vào ví BackComTrader.`,
    highlight: '+' + fmtMoney(d.amount, d.currency),
    paras: ['Khoản hoàn phí giao dịch mới đã được cộng vào ví của bạn.'],
    details: [['Sàn', d.broker], ['Kỳ', d.period], ['Khối lượng', d.volume], ['Số dư hiện tại', d.balance != null ? fmtMoney(d.balance, d.currency) : '']],
    button: { label: 'Xem ví', url: d.url },
  } : {
    subject: `You just received a ${fmtMoney(d.amount, d.currency)} rebate`,
    title: 'Rebate credited',
    preheader: `${fmtMoney(d.amount, d.currency)} was added to your BackComTrader wallet.`,
    highlight: '+' + fmtMoney(d.amount, d.currency),
    paras: ['A new trading rebate was added to your wallet.'],
    details: [['Broker', d.broker], ['Period', d.period], ['Volume', d.volume], ['Current balance', d.balance != null ? fmtMoney(d.balance, d.currency) : '']],
    button: { label: 'View wallet', url: d.url },
  }),

  'withdrawal-status': (L, d) => {
    const st = String(d.status || 'pending').toLowerCase();
    const label = (WD_STATUS[L] || WD_STATUS.vi)[st] || st;
    const color = st === 'completed' || st === 'approved' ? C.up : st === 'rejected' || st === 'cancelled' ? C.down : C.gold;
    return L === 'vi' ? {
      subject: `Yêu cầu rút ${fmtMoney(d.amount, d.currency)}: ${label}`,
      title: 'Cập nhật yêu cầu rút tiền',
      preheader: `Trạng thái yêu cầu rút tiền: ${label}.`,
      paras: [`Yêu cầu rút ${fmtMoney(d.amount, d.currency)} của bạn đã chuyển sang trạng thái "${label}".`],
      details: [['Trạng thái', label, color], ['Số tiền', fmtMoney(d.amount, d.currency)], ['Mạng / phương thức', d.network], ['Địa chỉ ví', d.address], ['Mã giao dịch', d.txid], ['Lý do', d.reason]],
      button: { label: 'Xem lịch sử rút tiền', url: d.url },
    } : {
      subject: `Withdrawal of ${fmtMoney(d.amount, d.currency)}: ${label}`,
      title: 'Withdrawal update',
      preheader: `Withdrawal status: ${label}.`,
      paras: [`Your withdrawal of ${fmtMoney(d.amount, d.currency)} is now "${label}".`],
      details: [['Status', label, color], ['Amount', fmtMoney(d.amount, d.currency)], ['Network / method', d.network], ['Wallet address', d.address], ['Transaction ID', d.txid], ['Reason', d.reason]],
      button: { label: 'View withdrawals', url: d.url },
    };
  },

  generic: (L, d) => ({
    subject: String(d.subject || 'BackComTrader').slice(0, 200),
    title: String(d.title || d.subject || 'BackComTrader').slice(0, 200),
    preheader: String(d.body || '').slice(0, 120),
    paras: String(d.body || '').split(/\n{2,}/).map((s) => s.trim()).filter(Boolean),
    button: d.ctaUrl ? { label: d.ctaLabel || (L === 'vi' ? 'Xem chi tiết' : 'View details'), url: d.ctaUrl } : null,
  }),

  'consult-lead': (L, d) => ({
    subject: `[BackComTrader] Đăng ký tư vấn mới: ${String(d.name || '').slice(0, 60)}`,
    title: 'Đăng ký tư vấn mới',
    greeting: '',
    preheader: `${d.name} · ${d.phone} · ${d.exchange || ''}`,
    paras: ['Một khách vừa gửi biểu mẫu tư vấn / đăng ký hoàn phí trên website.'],
    details: [['Tên', d.name], ['Email', d.email], ['Điện thoại', d.phone], ['Telegram', d.telegram], ['Sàn', d.exchange],
      ['Ngôn ngữ', d.locale], ['Nguồn', d.source], ['Trang', d.page], ['Nội dung', d.note], ['Thời điểm', d.time], ['IP', d.ip], ['Mã lead', d.id != null ? '#' + d.id : '']],
    after: ['Bấm "Trả lời" trong hộp thư để trả lời thẳng cho khách (Reply-To là email của khách).'],
  }),

  'broker-account-approved': (L, d) => {
    const vi = L === 'vi';
    const exchange = d.exchange || (vi ? 'Sàn giao dịch' : 'broker');
    return {
      subject: vi ? '🎉 Chúc mừng bạn đã gia nhập cộng đồng VIP BackComTrader!' : '🎉 Welcome to the BackComTrader VIP community!',
      title: vi
        ? 'Chúc mừng bạn đã trở thành một thành viên VIP trong cộng đồng backcomtrader.vn!'
        : 'Congratulations! You are now a VIP member of the backcomtrader.vn community!',
      preheader: vi
        ? `Tài khoản ${exchange} đã kết nối thành công. Mời bạn vào kênh Telegram BackComTrader.`
        : `Your ${exchange} account is linked. Join the BackComTrader Telegram community.`,
      image: d._o + '/assets/img/mail/vip-fireworks.gif',
      paras: [vi
        ? `Tài khoản ${exchange} của bạn đã được xác minh và kết nối với BackComTrader. Mời bạn theo dõi kênh Telegram BackComTrader của anh Nam Anh để nhận cập nhật từ cộng đồng.`
        : `Your ${exchange} account has been verified and linked to BackComTrader. Follow Nam Anh’s BackComTrader Telegram channel for community updates.`],
      details: [[vi ? 'Sàn' : 'Broker', exchange], [vi ? 'Tài khoản' : 'Account', d.uid], [vi ? 'Trạng thái' : 'Status', vi ? 'Kết nối thành công' : 'Linked', C.up]],
      button: { label: vi ? 'Vào nhóm Telegram BackComTrader' : 'Join the BackComTrader Telegram group', url: TELEGRAM_COMMUNITY },
      links2: [[vi ? 'Xem tài khoản đã kết nối' : 'View linked accounts', d.url]],
    };
  },

  'uid-link-status': (L, d) => {
    if (d.status === 'pending') {
      const vi = L === 'vi';
      const title = vi ? 'Tài khoản sàn đang chờ duyệt' : 'Broker account awaiting review';
      return {
        subject: title,
        title,
        paras: [vi
          ? `Đã nhận diện tài khoản ${d.exchange} của bạn. BackComTrader sẽ thông báo sau khi kiểm tra xong.`
          : `Your ${d.exchange} account was detected. BackComTrader will notify you when the review is complete.`],
        button: { label: vi ? 'Xem trạng thái kết nối' : 'View connection status', url: d.url },
      };
    }
    const okd = d.status === 'approved';
    const label = okd ? (L === 'vi' ? 'Đã duyệt' : 'Approved') : (L === 'vi' ? 'Từ chối' : 'Rejected');
    return L === 'vi' ? {
      subject: `Kết nối ${d.exchange || 'sàn'} (UID ${d.uid || ''}): ${label}`,
      title: okd ? 'Kết nối sàn đã được duyệt' : 'Kết nối sàn chưa được duyệt',
      preheader: `UID ${d.uid || ''} trên ${d.exchange || ''}: ${label}.`,
      paras: [okd
        ? `UID ${d.uid} trên ${d.exchange} đã được xác minh. Hoàn phí của tài khoản này sẽ được cộng vào ví theo lịch chi trả.`
        : `UID ${d.uid} trên ${d.exchange} chưa được duyệt. Bạn có thể sửa lại UID hoặc đăng ký qua link/mã giới thiệu của BackComTrader rồi gửi lại.`],
      details: [['Sàn', d.exchange], ['UID', d.uid], ['Trạng thái', label, okd ? C.up : C.down], ['Lý do', d.reason]],
      button: { label: 'Xem tài khoản đã kết nối', url: d.url },
    } : {
      subject: `${d.exchange || 'Exchange'} link (UID ${d.uid || ''}): ${label}`,
      title: okd ? 'Exchange link approved' : 'Exchange link not approved',
      preheader: `UID ${d.uid || ''} on ${d.exchange || ''}: ${label}.`,
      paras: [okd
        ? `UID ${d.uid} on ${d.exchange} is verified. Its rebates will be credited to your wallet on the payout schedule.`
        : `UID ${d.uid} on ${d.exchange} was not approved. You can correct the UID, or sign up through the BackComTrader link or code, and submit it again.`],
      details: [['Exchange', d.exchange], ['UID', d.uid], ['Status', label, okd ? C.up : C.down], ['Reason', d.reason]],
      button: { label: 'View linked accounts', url: d.url },
    };
  },

  'security-code': (L, d) => (L === 'vi' ? {
    subject: `Mã xác nhận BackComTrader: ${d.code}`,
    title: 'Mã xác nhận của bạn',
    preheader: `Mã ${d.code} có hiệu lực ${d.minutes || 10} phút.`,
    paras: [`Dùng mã dưới đây để ${d.action || 'xác nhận thao tác'}. Mã có hiệu lực ${d.minutes || 10} phút và chỉ dùng được một lần.`],
    details: [['Mã', String(d.code), C.gold], ['Thao tác', d.action], ['Chi tiết', d.summary]],
    after: ['Nếu bạn không yêu cầu mã này, đừng chia sẻ nó với ai và hãy đổi mật khẩu ngay.'],
  } : {
    subject: `BackComTrader confirmation code: ${d.code}`,
    title: 'Your confirmation code',
    preheader: `Code ${d.code}, valid for ${d.minutes || 10} minutes.`,
    paras: [`Use the code below to ${d.action || 'confirm this action'}. It is valid for ${d.minutes || 10} minutes and works once.`],
    details: [['Code', String(d.code), C.gold], ['Action', d.action], ['Details', d.summary]],
    after: ['If you did not ask for this code, do not share it with anyone and change your password now.'],
  }),

  test: (L, d) => (L === 'vi' ? {
    subject: 'Email thử nghiệm - BackComTrader',
    title: 'Gửi email đã hoạt động',
    paras: ['Đây là email thử nghiệm từ máy chủ BackComTrader. Nếu bạn đọc được dòng này, cấu hình Gmail SMTP đã đúng.'],
    details: [['Thời gian', d.time], ['Máy chủ SMTP', d.smtp], ['Người gửi', d.from]],
  } : {
    subject: 'Test email - BackComTrader',
    title: 'Email delivery works',
    paras: ['This is a test email from the BackComTrader server. If you can read this, the Gmail SMTP settings are correct.'],
    details: [['Time', d.time], ['SMTP server', d.smtp], ['Sender', d.from]],
  }),
};

/**
 * Render a template. unsubscribeUrl / prefsUrl (non-transactional mail) add the footer line with the one-click
 * unsubscribe link; data._category names the e-mail category for that line.
 */
export function render(name, { locale = 'vi', origin, data = {}, unsubscribeUrl = null, prefsUrl = null } = {}) {
  const build = BUILD[name] || MORE[name];
  if (!build) throw new Error(`unknown mail template: ${name}`);
  const L = tplLang(locale);
  const o = safeUrl(origin) ? String(origin).replace(/\/+$/, '') : 'https://backcomtrader.vn';
  const m = build(L, { ...data, _o: o });
  const greeting = m.greeting !== undefined ? m.greeting : T[L].hello(data.name);
  const cat = (CATEGORY_LABEL[L] || {})[data._category];
  const unsub = unsubscribeUrl ? { url: unsubscribeUrl, prefs: prefsUrl, label: cat ? `${T[L].why} "${cat}"` : T[L].whyAny } : null;
  const { html, text } = layout({ ...m, greeting, locale: L, origin, unsub });
  return { subject: m.subject, html, text };
}

// ---------------------------------------------------------------------------------------------------------------
// Customer e-mail system (owner request 2026-12-04): lifecycle automations (server/mail/lifecycle.mjs) and broadcast
// campaigns (server/mail/campaigns.mjs). Every template takes d.subject / d.intro (the owner's edited text from
// Admin -> Email Tự Động, setting "email.automations"; {name} {amount} {days} {month} placeholders) and falls back to COPY.

/** E-mail categories a customer can switch off (Settings -> Email); transactional mail has none. */
export const CATEGORY_LABEL = {
  vi: { onboarding: 'Hướng dẫn bắt đầu', activity: 'Nhắc nhở tài khoản & hoàn phí', monthly_report: 'Báo cáo hoàn phí hằng tháng', promotions: 'Ưu đãi & sự kiện' },
  en: { onboarding: 'Getting started', activity: 'Account & rebate reminders', monthly_report: 'Monthly rebate report', promotions: 'Offers & events' },
};

export const EXNESS_LINK = 'https://one.toexness.com/a/bc1000';
export const EXNESS_CODE = 'bc1000';
// XM / Vantage codes (owner 2026-12-04, docs/PARTNER-CODES.md); their links are the site's /{lang}/go/<broker> 302s.
export const XM_CODE = 'BACKCOMTRADER';
export const VANTAGE_CODE = 'backcomtrader';
const appUrl = (L, o, path) => `${o}${L === 'vi' ? '/vi/app' : '/app'}${path}`;
const goUrl = (L, o, broker) => `${o}/${L}/go/${broker}`;
export const fill = (s, d = {}) => String(s ?? '').replace(/\{(\w+)\}/g, (m, k) => (d[k] != null && d[k] !== '' ? String(d[k]) : m));

/** Default subject + opening paragraph per automation key (VI / EN). Admin edits override them. */
export const COPY = {
  verify_reminder_1: {
    vi: { subject: 'Bạn chưa xác minh email BackComTrader', intro: 'Bạn đã đăng ký BackComTrader nhưng chưa xác minh email. Chỉ cần một lần bấm để kích hoạt tài khoản và bắt đầu nhận hoàn phí cho mỗi lệnh giao dịch.' },
    en: { subject: 'Your BackComTrader email is not verified yet', intro: 'You signed up for BackComTrader but have not verified your email yet. One click activates your account so you can start earning a rebate on every trade.' },
  },
  verify_reminder_2: {
    vi: { subject: 'Nhắc lần cuối: xác minh email để kích hoạt tài khoản', intro: 'Tài khoản BackComTrader của bạn vẫn chưa được kích hoạt. Đây là liên kết xác minh mới, có hiệu lực 48 giờ.' },
    en: { subject: 'Last reminder: verify your email to activate your account', intro: 'Your BackComTrader account is still not active. Here is a new verification link, valid for 48 hours.' },
  },
  onboarding_1: {
    vi: { subject: 'Hoàn phí (backcom) là gì và vì sao bạn nên nhận?', intro: 'Mỗi lệnh bạn giao dịch, sàn thu phí (spread / commission). Khi tài khoản sàn của bạn mở qua link đối tác BackComTrader, sàn trả lại cho chúng tôi một phần phí đó, và chúng tôi chuyển lại cho bạn: đó là hoàn phí (backcom). Bạn giao dịch như bình thường, chỉ nhận thêm tiền.' },
    en: { subject: 'What is a trading rebate, and why should you get one?', intro: 'Every trade you place pays the broker a fee (spread / commission). When your broker account is opened through the BackComTrader partner link, the broker pays part of that fee back to us and we pass it on to you: that is your rebate. You trade exactly as before and simply earn more.' },
  },
  onboarding_2: {
    vi: { subject: 'Mở tài khoản Exness nhận hoàn phí trong 5 phút', intro: 'Cách nhanh nhất để bắt đầu nhận hoàn phí là mở tài khoản sàn qua link đối tác của BackComTrader. Làm theo các bước dưới đây:' },
    en: { subject: 'Open an Exness account with rebates in 5 minutes', intro: 'The quickest way to start earning rebates is to open your broker account through the BackComTrader partner link. Follow these steps:' },
  },
  onboarding_3: {
    vi: { subject: 'Đã có tài khoản sàn? Vẫn nhận hoàn phí được', intro: 'Nếu bạn đã có tài khoản Exness, XM hoặc Vantage, bạn vẫn có thể nhận hoàn phí: chuyển tài khoản về mã đối tác BackComTrader (hoặc mở một tài khoản giao dịch mới qua link của chúng tôi) rồi liên kết trong ứng dụng.' },
    en: { subject: 'Already have a broker account? You can still get rebates', intro: 'If you already trade on Exness, XM or Vantage you can still earn rebates: move the account under the BackComTrader partner code (or open a new trading account through our link), then link it in the app.' },
  },
  onboarding_4: {
    vi: { subject: 'Câu hỏi thường gặp về hoàn phí + liên hệ hỗ trợ', intro: 'Bạn đăng ký BackComTrader đã 2 tuần nhưng chưa liên kết tài khoản sàn nào. Dưới đây là các câu hỏi khách hay hỏi nhất. Nếu còn vướng, nhắn chúng tôi: đội hỗ trợ sẽ làm cùng bạn từng bước.' },
    en: { subject: 'Rebate FAQ + how to reach us', intro: 'You joined BackComTrader two weeks ago but have not linked a broker account yet. Here are the questions customers ask most. If anything is unclear, message us and the support team will walk you through it.' },
  },
  pending_check: {
    vi: { subject: 'Chúng tôi đang kiểm tra tài khoản {broker} của bạn', intro: 'Tài khoản {broker} ({uid}) bạn liên kết đang được đối chiếu với dữ liệu đối tác của sàn. Việc này thường xong trong 1–2 ngày làm việc; bạn sẽ nhận email ngay khi có kết quả.' },
    en: { subject: 'We are checking your {broker} account', intro: 'The {broker} account ({uid}) you linked is being matched against the broker\'s partner data. This usually takes 1–2 business days; you will get an e-mail as soon as it is decided.' },
  },
  no_rebate_tips: {
    vi: { subject: 'Chưa thấy hoàn phí? Kiểm tra 3 điều sau', intro: 'Tài khoản sàn của bạn đã được duyệt hơn 2 tuần nhưng chưa có khoản hoàn phí nào. Thường là do một trong các lý do dưới đây:' },
    en: { subject: 'No rebate yet? Check these 3 things', intro: 'Your broker account was approved more than two weeks ago but no rebate has been credited yet. It is usually one of the reasons below:' },
  },
  first_rebate: {
    vi: { subject: 'Chúc mừng! Bạn đã nhận khoản hoàn phí đầu tiên', intro: 'Khoản hoàn phí đầu tiên của bạn đã được cộng vào ví BackComTrader. Từ giờ, mỗi kỳ đối soát bạn sẽ nhận tiếp hoàn phí cho các lệnh đã giao dịch.' },
    en: { subject: 'Congratulations! Your first rebate is in', intro: 'Your first rebate was credited to your BackComTrader wallet. From now on you receive a rebate for your trades every settlement period.' },
  },
  withdraw_reminder: {
    vi: { subject: 'Bạn có {amount} trong ví, có thể rút ngay', intro: 'Số dư ví BackComTrader của bạn đã đủ mức rút tối thiểu. Bạn có thể rút về ví USDT (TRC20 / BEP20) bất cứ lúc nào.' },
    en: { subject: 'You have {amount} in your wallet, ready to withdraw', intro: 'Your BackComTrader wallet balance has reached the withdrawal minimum. You can withdraw to a USDT wallet (TRC20 / BEP20) at any time.' },
  },
  monthly_summary: {
    vi: { subject: 'Báo cáo hoàn phí tháng {month}', intro: 'Đây là tóm tắt hoàn phí của bạn trong tháng {month}.' },
    en: { subject: 'Your rebate report for {month}', intro: 'Here is a summary of your rebates for {month}.' },
  },
  inactive_30: {
    vi: { subject: 'Lâu rồi không gặp bạn trên BackComTrader', intro: 'Đã {days} ngày bạn chưa ghé BackComTrader. Trong thời gian đó có vài chương trình mới bạn có thể quan tâm:' },
    en: { subject: 'We have not seen you on BackComTrader for a while', intro: 'It has been {days} days since your last visit. Here is what is new in the meantime:' },
  },
  inactive_60: {
    vi: { subject: 'Hoàn phí của bạn vẫn đang chờ ở BackComTrader', intro: 'Đã {days} ngày bạn chưa đăng nhập. Mỗi lệnh giao dịch không qua link đối tác là một khoản hoàn phí bị bỏ lỡ. Các chương trình đang chạy:' },
    en: { subject: 'Your rebates are still waiting at BackComTrader', intro: 'You have not signed in for {days} days. Every trade outside the partner link is a rebate missed. Running now:' },
  },
  referral_signup: {
    vi: { subject: 'Có người vừa đăng ký bằng mã giới thiệu của bạn', intro: '{friend} vừa đăng ký BackComTrader bằng mã giới thiệu của bạn. Khi bạn ấy giao dịch, bạn nhận thưởng giới thiệu theo khối lượng.' },
    en: { subject: 'Someone just signed up with your referral code', intro: '{friend} just joined BackComTrader with your referral code. When they trade, you earn a referral reward on their volume.' },
  },
  referral_first_rebate: {
    vi: { subject: 'Người bạn giới thiệu vừa nhận hoàn phí đầu tiên', intro: '{friend}, người bạn giới thiệu, vừa nhận khoản hoàn phí đầu tiên. Thưởng giới thiệu của bạn được tính theo khối lượng giao dịch của bạn ấy và cộng vào ví theo kỳ.' },
    en: { subject: 'Your referral just earned their first rebate', intro: '{friend}, whom you referred, just received their first rebate. Your referral reward is based on their trading volume and credited to your wallet each period.' },
  },
  bot_ea_unlocked: {
    vi: { subject: 'Bot EA đã mở khoá cho bạn', intro: 'Tài khoản sàn của bạn đã được duyệt dưới mã đối tác BackComTrader, nên bạn được dùng miễn phí Bot EA (Nam Anh EA, MT5). Mở trang Bot EA trong ứng dụng để vào nhóm Telegram tải bot.' },
    en: { subject: 'Bot EA is unlocked for you', intro: 'Your broker account is approved under the BackComTrader partner code, so you can use Bot EA (Nam Anh EA, MT5) for free. Open the Bot EA page in the app to join the Telegram group and download it.' },
  },
  bot_ea_request: {
    vi: { subject: 'Đã nhận yêu cầu mở khoá Bot EA', intro: 'Chúng tôi đã nhận yêu cầu mở khoá Bot EA qua đăng ký IB của bạn ({account}). Đội ngũ sẽ kiểm tra trong khu vực đối tác của sàn và báo kết quả qua email, thường trong 1–2 ngày làm việc.' },
    en: { subject: 'Bot EA unlock request received', intro: 'We received your Bot EA unlock request through your IB registration ({account}). The team checks it in the broker\'s partner area and e-mails you the result, usually within 1–2 business days.' },
  },
};

const copy = (key, L, d) => {
  const c = (COPY[key] || {})[L] || {};
  return { subject: fill(d.subject || c.subject, d).slice(0, 200), intro: fill(d.intro || c.intro, d) };
};
const contactRows = (L) => [['Zalo', '0826.016.666'], ['Telegram', TELEGRAM.slice(8)], [L === 'vi' ? 'Email' : 'Email', EMAIL]];
const contactLinks = (L) => [[L === 'vi' ? 'Nhắn Zalo 0826.016.666' : 'Zalo 0826.016.666', ZALO], [(L === 'vi' ? 'Nhắn Telegram ' : 'Telegram ') + TELEGRAM.slice(8), TELEGRAM], [`Email ${EMAIL}`, `mailto:${EMAIL}`]];

/**
 * Markdown-lite for campaigns: **bold**, [text](https://… or /path), ![alt](image) on its own line, blank line =
 * paragraph, "- " lines = bullet list. Input is escaped first; links / images must be https or site-relative.
 */
export function mdToHtml(src, origin = 'https://backcomtrader.vn') {
  const o = String(origin || '').replace(/\/+$/, '');
  const abs = (u) => {
    const x = String(u || '').replace(/&amp;/g, '&');
    if (/^https:\/\/[^\s<>"']+$/i.test(x)) return x;
    if (/^\/(?!\/)[^\s<>"']*$/.test(x)) return o + x;
    return null;
  };
  const inline = (s) => s
    .replace(/\*\*([^*\n]+)\*\*/g, `<strong style="color:${C.ink};font-weight:700;">$1</strong>`)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
      const u = abs(url);
      return u ? `<a href="${esc(u)}" target="_blank" style="color:${C.gold};text-decoration:underline;">${text}</a>` : text;
    });
  const blocks = esc(String(src || '').replace(/\r\n?/g, '\n')).split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const img = /^!\[([^\]\n]*)\]\(([^)\s]+)\)$/.exec(b);
    if (img) {
      const u = abs(img[2]);
      return u ? `<img src="${esc(u)}" alt="${img[1]}" width="528" style="display:block;width:100%;max-width:528px;height:auto;margin:6px 0 18px;border:0;border-radius:12px;">` : '';
    }
    const lines = b.split('\n');
    if (lines.every((l) => /^[-*] /.test(l))) {
      return `<ul style="margin:0 0 14px;padding-left:22px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.ink2};">${lines.map((l) => `<li style="margin:0 0 6px;">${inline(l.slice(2))}</li>`).join('')}</ul>`;
    }
    return `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.ink2};">${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}

export function mdToText(src) {
  return String(src || '').replace(/\r\n?/g, '\n')
    .replace(/^!\[[^\]\n]*\]\([^)\s]+\)$/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    .replace(/\n{3,}/g, '\n\n').trim();
}

const MORE = {
  'verify-reminder': (L, d) => {
    const c = copy(d.step === 2 ? 'verify_reminder_2' : 'verify_reminder_1', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Xác minh email của bạn' : 'Verify your email', preheader: c.intro.slice(0, 110),
      paras: [c.intro],
      button: { label: L === 'vi' ? 'Xác minh email' : 'Verify email', url: d.url },
      ...(d.code ? { details: [[L === 'vi' ? 'Hoặc nhập mã này trên trang xác minh' : 'Or enter this code on the verification page', String(d.code), C.gold]] } : {}),
      note: L === 'vi' ? `Liên kết có hiệu lực trong ${d.hours || 48} giờ. ${T.vi.ignore}` : `The link is valid for ${d.hours || 48} hours. ${T.en.ignore}`,
    };
  },

  'onboarding-1': (L, d) => {
    const c = copy('onboarding_1', L, d);
    return L === 'vi' ? {
      subject: c.subject, title: 'Hoàn phí hoạt động thế nào?', preheader: 'Giao dịch như bình thường, nhận lại một phần phí mỗi lệnh.', paras: [c.intro],
      list: ['Mở (hoặc chuyển) tài khoản Exness, XM hoặc Vantage qua link đối tác BackComTrader.', 'Liên kết số tài khoản giao dịch trong ứng dụng BackComTrader; chúng tôi duyệt trong 1–2 ngày.', 'Giao dịch như bình thường. Hoàn phí được cộng vào ví theo từng kỳ đối soát, rút về USDT bất cứ lúc nào.'],
      after: ['Không mất thêm phí, không thay đổi điều kiện giao dịch: bạn chỉ nhận lại tiền mà trước đây sàn giữ hết.'],
      button: { label: 'Liên kết tài khoản sàn', url: appUrl(L, d._o, '/rebates/connect') },
    } : {
      subject: c.subject, title: 'How rebates work', preheader: 'Trade as usual and get part of every fee back.', paras: [c.intro],
      list: ['Open (or move) an Exness, XM or Vantage account through the BackComTrader partner link.', 'Link the trading account number in the BackComTrader app; we approve it within 1–2 days.', 'Trade as usual. Rebates land in your wallet every settlement period; withdraw to USDT any time.'],
      after: ['No extra cost and no change to your trading conditions: you simply get back money the broker used to keep.'],
      button: { label: 'Link a broker account', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'onboarding-2': (L, d) => {
    const c = copy('onboarding_2', L, d);
    return L === 'vi' ? {
      subject: c.subject, title: 'Mở tài khoản qua link đối tác', preheader: `Link Exness + mã đối tác ${EXNESS_CODE}.`, paras: [c.intro],
      list: [`Mở link Exness của BackComTrader (bên dưới) và đăng ký tài khoản. Nếu được hỏi mã đối tác, nhập ${EXNESS_CODE}.`, 'Xác minh danh tính trên Exness và mở một tài khoản giao dịch (Standard, Pro, Raw Spread… đều được).', 'Vào ứng dụng BackComTrader → Tài khoản sàn → thêm số tài khoản giao dịch vừa mở.', 'Chờ duyệt (1–2 ngày làm việc), rồi giao dịch như bình thường để nhận hoàn phí.'],
      details: [['Link Exness', EXNESS_LINK.replace('https://', '')], ['Mã đối tác', EXNESS_CODE, C.gold]],
      links: [['Mở tài khoản Exness (link đối tác)', EXNESS_LINK], ['Mở tài khoản XM', goUrl(L, d._o, 'xm')], ['Mở tài khoản Vantage', goUrl(L, d._o, 'vantage')]],
      button: { label: 'Liên kết tài khoản trong app', url: appUrl(L, d._o, '/rebates/connect') },
    } : {
      subject: c.subject, title: 'Open an account through the partner link', preheader: `Exness link + partner code ${EXNESS_CODE}.`, paras: [c.intro],
      list: [`Open the BackComTrader Exness link (below) and register. If asked for a partner code, enter ${EXNESS_CODE}.`, 'Verify your identity on Exness and open a trading account (Standard, Pro, Raw Spread… all work).', 'In the BackComTrader app go to Broker accounts and add the new trading account number.', 'Wait for approval (1–2 business days), then trade as usual to earn rebates.'],
      details: [['Exness link', EXNESS_LINK.replace('https://', '')], ['Partner code', EXNESS_CODE, C.gold]],
      links: [['Open an Exness account (partner link)', EXNESS_LINK], ['Open an XM account', goUrl(L, d._o, 'xm')], ['Open a Vantage account', goUrl(L, d._o, 'vantage')]],
      button: { label: 'Link the account in the app', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'onboarding-3': (L, d) => {
    const c = copy('onboarding_3', L, d);
    return L === 'vi' ? {
      subject: c.subject, title: 'Liên kết tài khoản sàn đang có', preheader: 'Chuyển về mã đối tác BackComTrader rồi liên kết trong app.', paras: [c.intro],
      list: [`Exness: trong khu vực cá nhân, mở một tài khoản giao dịch mới qua link đối tác BackComTrader (mã ${EXNESS_CODE}), hoặc nhắn hỗ trợ Exness đề nghị chuyển đối tác sang mã ${EXNESS_CODE}.`, `XM / Vantage: đăng ký tài khoản mới qua link BackComTrader bên dưới (mỗi sàn cho phép nhiều tài khoản); mã đối tác XM ${XM_CODE}, Vantage ${VANTAGE_CODE}.`, 'Vào ứng dụng BackComTrader → Tài khoản sàn → thêm số tài khoản. Nếu chưa đúng mã đối tác, chúng tôi sẽ báo và hướng dẫn bạn sửa.'],
      links: [['Link đối tác Exness', EXNESS_LINK], ['Link XM', goUrl(L, d._o, 'xm')], ['Link Vantage', goUrl(L, d._o, 'vantage')]],
      after: ['Không chắc tài khoản của mình đã đúng đối tác chưa? Gửi số tài khoản qua Zalo hoặc Telegram, chúng tôi kiểm tra giúp.'],
      button: { label: 'Liên kết tài khoản', url: appUrl(L, d._o, '/rebates/connect') },
    } : {
      subject: c.subject, title: 'Link the account you already have', preheader: 'Move it under the BackComTrader partner code, then link it.', paras: [c.intro],
      list: [`Exness: in your personal area open a new trading account through the BackComTrader partner link (code ${EXNESS_CODE}), or ask Exness support to move your partner to ${EXNESS_CODE}.`, `XM / Vantage: register a new account through the BackComTrader link below (each broker allows several accounts); partner code XM ${XM_CODE}, Vantage ${VANTAGE_CODE}.`, 'In the BackComTrader app go to Broker accounts and add the account number. If the partner code is wrong we will tell you how to fix it.'],
      links: [['Exness partner link', EXNESS_LINK], ['XM link', goUrl(L, d._o, 'xm')], ['Vantage link', goUrl(L, d._o, 'vantage')]],
      after: ['Not sure your account is under the right partner? Send us the account number on Zalo or Telegram and we will check.'],
      button: { label: 'Link an account', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'onboarding-4': (L, d) => {
    const c = copy('onboarding_4', L, d);
    return L === 'vi' ? {
      subject: c.subject, title: 'Câu hỏi thường gặp', preheader: 'Hoàn phí bao nhiêu, khi nào nhận, rút thế nào.', paras: [c.intro],
      details: [['Hoàn phí có mất thêm phí?', 'Không. Điều kiện giao dịch giữ nguyên.'], ['Khi nào nhận hoàn phí?', 'Theo kỳ đối soát của sàn, cộng thẳng vào ví.'], ['Rút tiền thế nào?', 'Rút USDT (TRC20 / BEP20) trong app, có mã xác nhận qua email.'], ['Đã có tài khoản sàn?', 'Vẫn nhận được: chuyển về mã đối tác rồi liên kết.']],
      after: ['Liên hệ hỗ trợ:'],
      links2: contactLinks(L),
      button: { label: 'Bắt đầu nhận hoàn phí', url: appUrl(L, d._o, '/rebates/connect') },
    } : {
      subject: c.subject, title: 'Frequently asked questions', preheader: 'How much, when, and how to withdraw.', paras: [c.intro],
      details: [['Does it cost anything?', 'No. Your trading conditions stay the same.'], ['When are rebates paid?', 'Every broker settlement period, straight to your wallet.'], ['How do I withdraw?', 'USDT (TRC20 / BEP20) in the app, confirmed by an e-mailed code.'], ['Already have an account?', 'Still eligible: move it under our partner code and link it.']],
      after: ['Contact support:'],
      links2: contactLinks(L),
      button: { label: 'Start earning rebates', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'pending-check': (L, d) => {
    const c = copy('pending_check', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Đang kiểm tra tài khoản sàn' : 'Checking your broker account', preheader: c.intro.slice(0, 110), paras: [c.intro],
      details: [[L === 'vi' ? 'Sàn' : 'Broker', d.broker], [L === 'vi' ? 'Tài khoản' : 'Account', d.uid], [L === 'vi' ? 'Trạng thái' : 'Status', L === 'vi' ? 'Đang chờ duyệt' : 'Pending review', C.gold]],
      after: [L === 'vi' ? `Muốn duyệt nhanh hơn? Kiểm tra tài khoản đã mở qua link đối tác (Exness: mã ${EXNESS_CODE}) và nhắn chúng tôi số tài khoản.` : `Want it faster? Make sure the account was opened through the partner link (Exness: code ${EXNESS_CODE}) and message us the account number.`],
      links2: contactLinks(L),
      button: { label: L === 'vi' ? 'Xem tài khoản đã liên kết' : 'View linked accounts', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'no-rebate-tips': (L, d) => {
    const c = copy('no_rebate_tips', L, d);
    return L === 'vi' ? {
      subject: c.subject, title: 'Vì sao chưa có hoàn phí?', preheader: 'Giao dịch đúng tài khoản, đúng loại tài khoản.', paras: [c.intro],
      list: [`Bạn giao dịch trên đúng tài khoản đã liên kết${d.uid ? ` (${d.broker} ${d.uid})` : ''} chứ? Lệnh trên tài khoản khác không được tính.`, 'Loại tài khoản: một số loại (ví dụ tài khoản cent, demo, hoặc tài khoản mở trước khi chuyển đối tác) không có hoàn phí.', 'Hoàn phí được cộng theo kỳ đối soát của sàn, nên lệnh của tuần này có thể vào ví ở kỳ sau.'],
      after: ['Vẫn chưa rõ? Nhắn chúng tôi số tài khoản, chúng tôi kiểm tra giúp ngay.'],
      links2: contactLinks(L),
      button: { label: 'Xem tài khoản đã liên kết', url: appUrl(L, d._o, '/rebates/connect') },
    } : {
      subject: c.subject, title: 'Why no rebate yet?', preheader: 'Trade on the right account and account type.', paras: [c.intro],
      list: [`Are you trading on the linked account${d.uid ? ` (${d.broker} ${d.uid})` : ''}? Trades on other accounts do not count.`, 'Account type: some types (cent or demo accounts, or accounts opened before the partner change) earn no rebate.', 'Rebates follow the broker\'s settlement period, so this week\'s trades may arrive next period.'],
      after: ['Still unsure? Send us the account number and we will check right away.'],
      links2: contactLinks(L),
      button: { label: 'View linked accounts', url: appUrl(L, d._o, '/rebates/connect') },
    };
  },

  'first-rebate': (L, d) => {
    const c = copy('first_rebate', L, { ...d, amount: fmtMoney(d.amount, d.currency || 'USDT') });
    return {
      subject: c.subject, title: L === 'vi' ? 'Hoàn phí đầu tiên đã về ví' : 'Your first rebate has arrived', preheader: c.intro.slice(0, 110),
      highlight: '+' + fmtMoney(d.amount, d.currency || 'USDT'), paras: [c.intro],
      details: [[L === 'vi' ? 'Sàn' : 'Broker', d.broker], [L === 'vi' ? 'Số dư ví' : 'Wallet balance', d.balance != null ? fmtMoney(d.balance, d.currency || 'USDT') : ''], [L === 'vi' ? 'Rút tối thiểu' : 'Minimum withdrawal', d.min != null ? fmtMoney(d.min, d.currency || 'USDT') : '']],
      after: [L === 'vi' ? 'Cách rút: mở Ví → Rút tiền, chọn mạng USDT (TRC20 hoặc BEP20), nhập địa chỉ ví và mã xác nhận gửi qua email.' : 'To withdraw: open Wallet → Withdraw, pick the USDT network (TRC20 or BEP20), enter your wallet address and the e-mailed confirmation code.'],
      button: { label: L === 'vi' ? 'Mở ví' : 'Open wallet', url: appUrl(L, d._o, '/rebates/withdraw') },
    };
  },

  'withdraw-reminder': (L, d) => {
    const amount = fmtMoney(d.balance, d.currency || 'USDT');
    const c = copy('withdraw_reminder', L, { ...d, amount });
    return {
      subject: c.subject, title: L === 'vi' ? 'Số dư sẵn sàng để rút' : 'Balance ready to withdraw', preheader: c.intro.slice(0, 110),
      highlight: amount, paras: [c.intro],
      details: [[L === 'vi' ? 'Rút tối thiểu' : 'Minimum withdrawal', d.min != null ? fmtMoney(d.min, d.currency || 'USDT') : ''], [L === 'vi' ? 'Lần rút gần nhất' : 'Last withdrawal', d.last || (L === 'vi' ? 'Chưa có' : 'None yet')]],
      button: { label: L === 'vi' ? 'Rút tiền' : 'Withdraw', url: appUrl(L, d._o, '/rebates/withdraw') },
    };
  },

  'monthly-summary': (L, d) => {
    const c = copy('monthly_summary', L, d);
    const cur = d.currency || 'USDT';
    const rows = (d.brokers || []).map((b) => [b.name, fmtMoney(b.amount, cur)]);
    return {
      subject: c.subject, title: L === 'vi' ? `Hoàn phí tháng ${d.month}` : `Rebates for ${d.month}`, preheader: c.intro.slice(0, 110),
      highlight: fmtMoney(d.total, cur), paras: [c.intro],
      details: [...rows, [L === 'vi' ? 'Tổng tháng' : 'Month total', fmtMoney(d.total, cur), C.gold], [L === 'vi' ? 'Số dư ví' : 'Wallet balance', fmtMoney(d.balance, cur)],
        ...(d.referrals ? [[L === 'vi' ? 'Bạn bè đã giới thiệu' : 'Friends referred', String(d.referrals.count)], [L === 'vi' ? 'Thưởng giới thiệu tháng' : 'Referral rewards this month', fmtMoney(d.referrals.amount, cur)]] : [])],
      button: { label: L === 'vi' ? 'Xem chi tiết hoàn phí' : 'View rebate details', url: appUrl(L, d._o, '/rebates/transactions') },
    };
  },

  inactive: (L, d) => {
    const c = copy(d.days >= 60 ? 'inactive_60' : 'inactive_30', L, d);
    const promos = (d.promos || []).slice(0, 3);
    return {
      subject: c.subject, title: L === 'vi' ? 'Có gì mới ở BackComTrader' : 'What is new at BackComTrader', preheader: c.intro.slice(0, 110), paras: [c.intro],
      links: promos.length ? promos.map((p) => [p.title, p.url]) : [[L === 'vi' ? 'Exness Turbo: thêm tới 5% hoàn phí cho lệnh giữ dưới 5 phút' : 'Exness Turbo: up to 5% extra on trades held under 5 minutes', `${d._o}/${L}/exness-turbo`]],
      after: [L === 'vi' ? 'Nếu bạn đang giao dịch ở tài khoản chưa liên kết, hãy liên kết để không bỏ lỡ hoàn phí.' : 'If you trade on an account that is not linked yet, link it so you do not miss rebates.'],
      button: { label: L === 'vi' ? 'Mở BackComTrader' : 'Open BackComTrader', url: appUrl(L, d._o, '/dashboard') },
    };
  },

  'referral-signup': (L, d) => {
    const c = copy('referral_signup', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Bạn có người được giới thiệu mới' : 'You have a new referral', preheader: c.intro.slice(0, 110), paras: [c.intro],
      details: [[L === 'vi' ? 'Tổng số bạn đã giới thiệu' : 'Total referrals', d.count != null ? String(d.count) : '']],
      after: [L === 'vi' ? 'Nhắc bạn ấy liên kết tài khoản sàn qua link đối tác để cả hai cùng nhận hoàn phí.' : 'Remind them to link a broker account through the partner link so you both earn.'],
      button: { label: L === 'vi' ? 'Xem trang giới thiệu' : 'Open referrals', url: appUrl(L, d._o, '/referral') },
    };
  },

  'referral-first-rebate': (L, d) => {
    const c = copy('referral_first_rebate', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Người bạn giới thiệu đã có hoàn phí' : 'Your referral earned a rebate', preheader: c.intro.slice(0, 110), paras: [c.intro],
      button: { label: L === 'vi' ? 'Xem thưởng giới thiệu' : 'View referral rewards', url: appUrl(L, d._o, '/referral') },
    };
  },

  'bot-ea-request': (L, d) => {
    const c = copy('bot_ea_request', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Đã nhận yêu cầu Bot EA' : 'Bot EA request received', preheader: c.intro.slice(0, 110), paras: [c.intro],
      details: [...(d.broker ? [[L === 'vi' ? 'Sàn' : 'Broker', d.broker]] : []), [L === 'vi' ? 'Tài khoản / mã IB' : 'IB account / code', d.account], [L === 'vi' ? 'Trạng thái' : 'Status', L === 'vi' ? 'Đang chờ duyệt' : 'Pending review', C.gold]],
      button: { label: L === 'vi' ? 'Mở trang Bot EA' : 'Open Bot EA', url: appUrl(L, d._o, '/bot-ea') },
    };
  },

  'bot-ea-unlocked': (L, d) => {
    const c = copy('bot_ea_unlocked', L, d);
    return {
      subject: c.subject, title: L === 'vi' ? 'Bot EA đã mở khoá' : 'Bot EA unlocked', preheader: c.intro.slice(0, 110), paras: [c.intro],
      details: [[L === 'vi' ? 'Tài khoản đối tác' : 'Partner account', d.broker ? `${d.broker} ${d.uid || ''}`.trim() : '']],
      button: { label: L === 'vi' ? 'Mở trang Bot EA' : 'Open Bot EA', url: appUrl(L, d._o, '/bot-ea') },
    };
  },

  // Broadcast campaign: subject, markdown-lite body, optional header image, optional CTA.
  campaign: (L, d) => {
    const img = d.image ? (String(d.image).startsWith('/') ? d._o + d.image : d.image) : null;
    return {
      subject: String(d.subject || 'BackComTrader').slice(0, 200),
      title: String(d.title || d.subject || 'BackComTrader').slice(0, 200),
      preheader: mdToText(d.body).slice(0, 120),
      image: img, rich: mdToHtml(d.body, d._o), richText: mdToText(d.body),
      button: d.ctaUrl ? { label: d.ctaLabel || (L === 'vi' ? 'Xem chi tiết' : 'View details'), url: String(d.ctaUrl).startsWith('/') ? d._o + d.ctaUrl : d.ctaUrl } : null,
    };
  },
};
