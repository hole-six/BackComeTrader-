// Branded BackComTrader e-mail templates (gold on graphite), VI + EN, HTML + plain text.
// render(name, {locale, origin, data}) -> {subject, html, text}. Every interpolated value is HTML-escaped.

export const TEMPLATES = [
  'verify', 'welcome', 'login-alert', 'password-reset', 'rebate-credited', 'withdrawal-status',
  'generic', 'consult-lead', 'test', 'uid-link-status', 'security-code',
];

const C = {
  page: '#0B0B0C', card: '#141416', edge: '#26262A', soft: '#1C1C1F', ink: '#F7F6F2', ink2: '#B8B6AF', ink3: '#8A8880',
  gold: '#FFC72C', goldEdge: '#8A6A12', onGold: '#121110', up: '#3DDC97', down: '#FF6B6B',
};
const FONT = "'Be Vietnam Pro','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// BackComTrader contacts (docs/DECISIONS.md "Socials"); the brokers it offers: Exness, XM, Vantage (server/lib/supported.mjs).
const TELEGRAM = 'https://t.me/backcomtradervn';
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
    rights: 'BackComTrader. Hoàn phí giao dịch Forex: Exness, XM, Vantage.',
    contact: 'Email',
  },
  en: {
    hello: (n) => (n ? `Hi ${n},` : 'Hi,'),
    footer: 'You are receiving this email because you have an account or made a request at BackComTrader.',
    support: 'Need help? Message us on Telegram',
    ignore: 'If you did not make this request, you can ignore this email.',
    linkHint: 'If the button does not work, copy this link into your browser:',
    rights: 'BackComTrader. Forex trading rebates: Exness, XM, Vantage.',
    contact: 'Email',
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
      ${(m.paras || []).map(p).join('')}
      ${detailsTable(m.details || [])}
      ${m.button ? button(m.button.label, m.button.url) : ''}
      ${btnUrl ? `<p style="margin:14px 0 0;font-family:${FONT};font-size:12px;line-height:18px;color:${C.ink3};">${esc(t.linkHint)}<br><a href="${esc(btnUrl)}" style="color:${C.gold};word-break:break-all;">${esc(btnUrl)}</a></p>` : ''}
      ${(m.after || []).map(p).join('')}
      ${m.note ? `<p style="margin:22px 0 0;padding-top:18px;border-top:1px solid ${C.edge};font-family:${FONT};font-size:13px;line-height:20px;color:${C.ink3};">${esc(m.note)}</p>` : ''}
    </td></tr>
    <tr><td style="padding:22px 8px 0;font-family:${FONT};font-size:12px;line-height:19px;color:${C.ink3};text-align:center;">
      ${esc(t.support)}: <a href="${TELEGRAM}" style="color:${C.gold};text-decoration:none;">t.me/backcomtradervn</a> · Zalo <a href="${ZALO}" style="color:${C.gold};text-decoration:none;">0826.016.666</a> · ${esc(t.contact)} <a href="mailto:${EMAIL}" style="color:${C.gold};text-decoration:none;">${EMAIL}</a><br>
      ${esc(t.footer)}<br>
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
  for (const [k, v] of (m.details || []).filter((x) => x && x[1] != null && x[1] !== '')) lines.push(`${k}: ${v}`);
  if ((m.details || []).length) lines.push('');
  if (btnUrl) lines.push(`${m.button.label}: ${btnUrl}`, '');
  for (const s of m.after || []) lines.push(s, '');
  if (m.note) lines.push(m.note, '');
  lines.push('--', `${t.support}: ${TELEGRAM} · Zalo 0826.016.666 · ${t.contact} ${EMAIL}`, t.footer, origin);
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

  'uid-link-status': (L, d) => {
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

export function render(name, { locale = 'vi', origin, data = {} } = {}) {
  const build = BUILD[name];
  if (!build) throw new Error(`unknown mail template: ${name}`);
  const L = locale === 'en' ? 'en' : 'vi';
  const m = build(L, data);
  const greeting = m.greeting !== undefined ? m.greeting : T[L].hello(data.name);
  const { html, text } = layout({ ...m, greeting, locale: L, origin });
  return { subject: m.subject, html, text };
}
