/* BackComTrader — MT4 / MT5 page "kit" (owner 2026-12-05): the prominent "Tải phần mềm MetaTrader" block (official
 * MetaQuotes downloads per device + the partner brokers' platform pages) and the numbered "Bắt đầu từ A–Z" guide with
 * troubleshooting and support. Pure HTML strings (no DOM): used by the app pages /app/chi-bao/mt4|mt5 and the public
 * pages /vi/chi-bao/mt4|mt5, /en/indicators/mt4|mt5 (prerendered by the build).
 * links = GET /api/user|public/indicators -> links (server/lib/indicator-links.mjs, editable in Admin → Chỉ Báo).
 * A link starting with "/" is a path on our site: the language prefix is added here.
 */
import { escHtml as esc } from './indicator-md.js';
import { icon, videoFacade } from './indicators-view.js';

const D = {
  win: '<path d="M3.5 5.6 10.5 4.6v7H3.5zM11.8 4.4 20.5 3v8.6h-8.7zM3.5 12.8h7v7l-7-1zM11.8 12.8h8.7V21l-8.7-1.3z" fill="currentColor" stroke="none"/>',
  mac: '<path d="M15.6 3.2c.1 1.1-.3 2.2-1 3-.7.8-1.7 1.3-2.7 1.2-.1-1.1.4-2.2 1-2.9.7-.8 1.8-1.3 2.7-1.3zM19.6 16.9c-.5 1.1-.7 1.6-1.4 2.6-.9 1.4-2.2 3.1-3.8 3.1-1.4 0-1.8-.9-3.7-.9s-2.3.9-3.7.9c-1.6 0-2.8-1.6-3.7-3-2.6-3.9-2.8-8.5-1.2-10.9 1.1-1.7 2.9-2.7 4.6-2.7 1.7 0 2.8.9 4.2.9 1.4 0 2.2-.9 4.2-.9 1.5 0 3.1.8 4.2 2.2-3.7 2-3.1 7.3.3 8.7z" fill="currentColor" stroke="none"/>',
  android: '<path d="M7 9.5h10v8a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 17.5zM4.5 10v6M19.5 10v6M9.5 19v2.5M14.5 19v2.5M7.5 8.5a4.5 4.5 0 0 1 9 0zM8.5 4l1.3 2M15.5 4l-1.3 2"/>',
  ios: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5s1.1-6.1 3.4-8.5z"/>',
  tg: '<path d="m21 4.5-3 15c-.2 1-.9 1.3-1.8.8l-4.6-3.4-2.2 2.1c-.2.2-.5.4-.9.4l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.2 13.4l-4.6-1.4c-1-.3-1-1 .2-1.5l17.9-6.9c.8-.3 1.6.2 1.3 1.4z" fill="currentColor" stroke="none"/>',
  zalo: '<rect x="3" y="4" width="18" height="15" rx="4"/><path d="M8 9h4l-4 5h4M15 9v5M15 11.5h2.5"/>',
};
const ic = (k) => `<svg class="ib-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${D[k]}</svg>`;

const T = {
  vi: {
    dlTitle: 'Tải phần mềm MetaTrader {n}', dlSub: 'Bản chính thức từ MetaQuotes, miễn phí. Chọn đúng thiết bị của bạn:',
    win: 'Windows', winD: 'Khuyên dùng · chạy được chỉ báo', mac: 'macOS', macD: 'Bản MetaQuotes cho Mac', android: 'Android', androidD: 'Google Play', ios: 'iPhone / iPad', iosD: 'App Store', web: 'Web Terminal', webD: 'Giao dịch trên trình duyệt',
    official: 'Trang tải chính thức MetaTrader {n}', fromBroker: 'Hoặc tải MT{n} từ sàn đối tác', brokerHint: 'Mở tài khoản luôn dùng link đối tác của BackComTrader ở bước 1.',
    note: 'Chỉ báo (.ex{n}) chỉ chạy trên MetaTrader {n} bản máy tính: Windows (hoặc Mac qua bản MetaQuotes chạy trên Wine). Ứng dụng MT{n} trên điện thoại và Web Terminal không cài được chỉ báo.',
    azTitle: 'Bắt đầu từ A–Z', azSub: 'Làm lần lượt 7 bước, mất khoảng 10 phút. Kẹt ở đâu, bấm “Cần hỗ trợ?” ở bước 7.',
    s1: 'Mở tài khoản sàn qua link đối tác', s1d: 'Chọn một sàn bên dưới và đăng ký bằng link của BackComTrader (Exness mã đối tác bc1000). Nhớ chọn tài khoản loại MT{n}.',
    s2: 'Tải và cài MetaTrader {n}', s2d: 'Máy tính Windows: tải bản Windows ở trên, mở file và bấm Next đến khi xong. Mac: dùng bản macOS. Điện thoại chỉ để xem lệnh, không chạy được chỉ báo.',
    s3: 'Đăng nhập MT{n} bằng tài khoản sàn', s3d: 'Trong MT{n} chọn File → Login to Trade Account, nhập số tài khoản (login), mật khẩu giao dịch và Server. Tên server nằm trong email sàn gửi khi mở tài khoản và trong khu vực cá nhân của sàn (mục tài khoản → thông tin tài khoản / thông tin MT{n}). Gõ tên sàn vào ô Server để tìm nhanh.',
    s4: 'Tải chỉ báo ở bên dưới', s4d: 'Chọn chỉ báo, xem video hướng dẫn rồi bấm “Tải miễn phí (.ex{n})”.', s4b: 'Xem danh sách chỉ báo',
    s5: 'Cài chỉ báo vào MT{n}', s5d: 'File → Open Data Folder → {q} → Indicators → dán file .ex{n} vào. Quay lại MT{n}, ở Navigator bấm chuột phải Indicators → Refresh, rồi kéo chỉ báo thả vào biểu đồ và bấm OK.',
    s6: 'Gặp lỗi? Xem cách xử lý', s7: 'Cần hỗ trợ?', s7d: 'Đội ngũ BackComTrader hỗ trợ miễn phí, cài giúp qua Ultraview / TeamViewer nếu cần.',
    q1: 'Không thấy chỉ báo trong Navigator', a1: 'Kiểm tra file nằm đúng thư mục {q} → Indicators của đúng bản MT{n} đang mở (mỗi bản MT có thư mục dữ liệu riêng). Bấm Refresh hoặc tắt và mở lại MT{n}.',
    q2: 'Máy Mac hoặc điện thoại không chạy được file .ex{n}', a2: 'Ứng dụng MT{n} trên điện thoại không hỗ trợ chỉ báo tự cài. Trên Mac, dùng bản MetaQuotes cho macOS; nếu vẫn lỗi, dùng máy Windows hoặc thuê VPS Windows để chạy 24/7.', a2b: 'Thuê VPS Windows',
    q3: 'Trình duyệt hoặc antivirus chặn file', a3: 'File .ex{n} là chỉ báo đã biên dịch, không phải chương trình. Chọn “Giữ lại / Keep”, hoặc thêm thư mục {q} vào danh sách ngoại lệ. Đối chiếu mã SHA-256 trên trang chỉ báo để chắc chắn đúng file.',
    q4: 'Nhầm MT4 với MT5', a4: 'File .ex4 chỉ chạy trên MT4, .ex5 chỉ chạy trên MT5. Kiểm tra tên phần mềm ở thanh tiêu đề (MetaTrader 4 hay 5) và tải đúng bản chỉ báo.', a4b: 'Mở trang Tải MetaTrader {o}',
    vidTitle: 'Video hướng dẫn cài đặt MetaTrader {n}', vidBy: 'Video của Nam Anh Investor: xem một lần là làm theo được.', customDefault: 'Bản cài từ sàn',
    q5: 'Không đăng nhập được MT{n}', a5: 'Thường do sai server hoặc dùng mật khẩu nhà đầu tư. Kiểm tra lại server trong email của sàn và dùng mật khẩu giao dịch (master password).',
    tg: 'Telegram', zalo: 'Zalo', mail: 'Email', step: 'Bước',
  },
  en: {
    dlTitle: 'Download MetaTrader {n}', dlSub: 'Official MetaQuotes builds, free. Pick your device:',
    win: 'Windows', winD: 'Recommended · runs indicators', mac: 'macOS', macD: 'MetaQuotes build for Mac', android: 'Android', androidD: 'Google Play', ios: 'iPhone / iPad', iosD: 'App Store', web: 'Web Terminal', webD: 'Trade in the browser',
    official: 'Official MetaTrader {n} download page', fromBroker: 'Or get MT{n} from a partner broker', brokerHint: 'Always open the account with the BackComTrader partner link in step 1.',
    note: 'Indicators (.ex{n}) only run in the desktop MetaTrader {n}: Windows (or a Mac with MetaQuotes’ Wine-based build). The MT{n} phone apps and the Web Terminal cannot install indicators.',
    azTitle: 'Start from A to Z', azSub: 'Seven steps, about ten minutes. Stuck anywhere? Use “Need help?” in step 7.',
    s1: 'Open a broker account with our partner link', s1d: 'Pick a broker below and sign up with the BackComTrader link (Exness partner code bc1000). Choose an MT{n} account type.',
    s2: 'Download and install MetaTrader {n}', s2d: 'Windows PC: download the Windows build above, open it and press Next until it finishes. Mac: use the macOS build. Phones are for watching trades only: they cannot run indicators.',
    s3: 'Log in to MT{n} with your broker account', s3d: 'In MT{n} choose File → Login to Trade Account and enter the account number (login), the trading password and the Server. The server name is in the e-mail the broker sent when the account was opened and in the broker’s personal area (account → account / MT{n} details). Type the broker’s name in the Server box to find it.',
    s4: 'Download an indicator below', s4d: 'Pick an indicator, watch its video guide and press “Free download (.ex{n})”.', s4b: 'See the indicators',
    s5: 'Install the indicator in MT{n}', s5d: 'File → Open Data Folder → {q} → Indicators → paste the .ex{n} file. Back in MT{n}, right-click Indicators in the Navigator → Refresh, then drag the indicator onto a chart and press OK.',
    s6: 'Something wrong? Fixes', s7: 'Need help?', s7d: 'The BackComTrader team helps for free, and can install it for you over Ultraview / TeamViewer.',
    q1: 'The indicator is not in the Navigator', a1: 'Check that the file is in {q} → Indicators of the MT{n} you have open (each MT installation has its own data folder). Press Refresh or restart MT{n}.',
    q2: 'My Mac or phone cannot run the .ex{n} file', a2: 'The MT{n} phone apps do not support custom indicators. On a Mac use MetaQuotes’ macOS build; if it still fails, use a Windows PC or rent a Windows VPS that runs 24/7.', a2b: 'Rent a Windows VPS',
    q3: 'The browser or antivirus blocked the file', a3: 'An .ex{n} file is a compiled indicator, not a program. Choose “Keep”, or add the {q} folder to the exceptions. Compare the SHA-256 on the indicator page to be sure it is the right file.',
    q4: 'MT4 and MT5 mixed up', a4: '.ex4 files only run in MT4 and .ex5 files only in MT5. Check the title bar (MetaTrader 4 or 5) and download the matching indicator.', a4b: 'Open Download MetaTrader {o}',
    vidTitle: 'MetaTrader {n} install guide video', vidBy: 'By Nam Anh Investor: watch once and follow along.', customDefault: 'Broker installer',
    q5: 'I cannot log in to MT{n}', a5: 'Usually the wrong server or the investor (read-only) password. Check the server in the broker’s e-mail and use the trading (master) password.',
    tg: 'Telegram', zalo: 'Zalo', mail: 'E-mail', step: 'Step',
  },
};
const BROKERS = [['exness', 'Exness'], ['xm', 'XM'], ['vantage', 'Vantage']];

export function kitHtml(pf, ctx) {
  const L = ctx.lang === 'en' ? 'en' : 'vi';
  const n = pf === 'MT4' ? '4' : '5';
  const o = n === '4' ? '5' : '4';
  const q = n === '4' ? 'MQL4' : 'MQL5';
  const f = (s) => String(s).replace(/\{n\}/g, n).replace(/\{o\}/g, o).replace(/\{q\}/g, q);
  const s = Object.fromEntries(Object.entries(T[L]).map(([k, v]) => [k, f(v)]));
  const links = ctx.links || {};
  const pl = links[`mt${n}`] || {};
  const href = (u) => (u && u.startsWith('/') ? `/${L}${u}` : u || '#');
  const ext = (u) => (u && !u.startsWith('/') ? ' target="_blank" rel="noopener nofollow"' : '');
  const dev = (k, label, desc, primary = false) => (pl[k] ? `<a class="ib-dev${primary ? ' is-primary' : ''}" href="${esc(href(pl[k]))}"${ext(pl[k])} data-track="cta_click" data-track-id="mt${n}_${k}">${ic(k === 'windows' ? 'win' : k)}<span><b>${esc(label)}</b><small>${esc(desc)}</small></span></a>` : '');
  const vid = (/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/.exec(pl.video || '') || [])[1] || (/^[A-Za-z0-9_-]{11}$/.test(pl.video || '') ? pl.video : '');
  const go = (b) => `/${L}/go/${b}`;
  const appBase = ctx.appBase || (L === 'vi' ? '/vi/app' : '/app');
  const sp = links.support || {};
  const zaloNum = String(sp.zalo || '').replace(/\D/g, '');
  const step = (i, title, body, extra = '') => `<li class="ib-az-step"><span class="ib-az-n">${i}</span><div class="ib-az-b"><h3 class="ib-az-t">${esc(title)}</h3>${body ? `<p class="ib-az-d">${esc(body)}</p>` : ''}${extra}</div></li>`;
  const qa = (qq, aa, extra = '') => `<details class="ib-qa"><summary><span>${esc(qq)}</span>${icon('chev', 'ib-qa-chev')}</summary><div class="ib-md"><p>${esc(aa)}</p>${extra}</div></details>`;
  const platPage = ctx.mode === 'public' ? `/${L}/${L === 'vi' ? 'chi-bao' : 'indicators'}/mt${o}` : `${appBase}/chi-bao/mt${o}`;
  return `<section class="ib-kit keep-dark" aria-labelledby="ib-kit-h">
  <div class="ib-kit-head"><span class="ib-kit-logo" aria-hidden="true">MT${n}</span><div><h2 class="ib-h2" id="ib-kit-h">${esc(s.dlTitle)}</h2><p class="ib-sub">${esc(s.dlSub)}</p></div></div>
  <div class="ib-kit-grid">
  <div class="ib-kit-dl"><div class="ib-devs">${dev('windows', s.win, s.winD, true)}${dev('mac', s.mac, s.macD)}${dev('android', s.android, s.androidD)}${dev('ios', s.ios, s.iosD)}${dev('web', s.web, s.webD)}</div>
  ${pl.custom ? `<a class="ib-kit-custom" href="${esc(href(pl.custom))}"${ext(pl.custom)}>${icon('download')}<span>${esc(pl.custom_label || s.customDefault)}</span></a>` : ''}
  ${pl.official ? `<a class="ib-kit-official" href="${esc(href(pl.official))}"${ext(pl.official)}>${icon('shield')}${esc(s.official)} ↗</a>` : ''}
  </div>
  ${vid ? `<div class="ib-kit-vid"><p class="ib-kit-vt">${icon('play')}${esc(s.vidTitle)}</p>${videoFacade(vid, s.vidTitle, L, 'kit', s.vidTitle)}<p class="ib-kit-vh">${esc(s.vidBy)}</p></div>` : ''}
  </div>
  <p class="ib-kit-note">${icon('alert')}<span>${esc(s.note)}</span></p>
  <div class="ib-kit-brokers"><p class="ib-kit-bt">${esc(s.fromBroker)}</p><div class="ib-kit-bl">${BROKERS.map(([b, name]) => { const u = links.brokers?.[b]?.[`mt${n}`]; return u ? `<a class="ib-broker" href="${esc(href(u))}"${ext(u)} data-track="cta_click" data-track-id="mt${n}_broker_${b}"><img src="/assets/img/brand/brokers/${b}.webp" alt="" width="22" height="22" loading="lazy" decoding="async"><span>${esc(name)}</span></a>` : ''; }).join('')}</div><p class="ib-kit-bh">${esc(s.brokerHint)}</p></div>
</section>
<section class="ib-az" aria-labelledby="ib-az-h">
  <header><h2 class="ib-h2" id="ib-az-h">${esc(s.azTitle)}</h2><p class="ib-sub">${esc(s.azSub)}</p></header>
  <ol class="ib-az-list">
    ${step(1, s.s1, s.s1d, `<div class="ib-az-btns">${BROKERS.map(([b, name]) => `<a class="ib-broker is-go" href="${go(b)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="indicators_open_${b}"><img src="/assets/img/brand/brokers/${b}.webp" alt="" width="22" height="22" loading="lazy" decoding="async"><span>${esc(name)}</span>${b === 'exness' ? '<em>bc1000</em>' : ''}</a>`).join('')}</div>`)}
    ${step(2, s.s2, s.s2d, `<div class="ib-az-btns">${pl.windows ? `<a class="ib-mini" href="${esc(href(pl.windows))}"${ext(pl.windows)}>${ic('win')}Windows</a>` : ''}${pl.mac ? `<a class="ib-mini" href="${esc(href(pl.mac))}"${ext(pl.mac)}>${ic('mac')}macOS</a>` : ''}</div>`)}
    ${step(3, s.s3, s.s3d)}
    ${step(4, s.s4, s.s4d, `<div class="ib-az-btns"><a class="ib-mini is-gold" href="#ib-list" data-ib-jump="ib-list">${icon('download')}${esc(s.s4b)}</a></div>`)}
    ${step(5, s.s5, s.s5d)}
    ${step(6, s.s6, '', `<div class="ib-faq">${qa(s.q1, s.a1)}${qa(s.q2, s.a2, `<p><a href="${appBase}/vps">${esc(s.a2b)} →</a></p>`)}${qa(s.q3, s.a3)}${qa(s.q4, s.a4, `<p><a href="${platPage}">${esc(s.a4b)} →</a></p>`)}${qa(s.q5, s.a5)}</div>`)}
    ${step(7, s.s7, s.s7d, `<div class="ib-az-btns">${sp.telegram ? `<a class="ib-help is-tg" href="${esc(sp.telegram)}" target="_blank" rel="noopener">${ic('tg')}<span>${esc(s.tg)}<small>${esc(sp.telegram.replace(/^https:\/\//, ''))}</small></span></a>` : ''}${zaloNum ? `<a class="ib-help is-zalo" href="https://zalo.me/${zaloNum}" target="_blank" rel="noopener">${ic('zalo')}<span>${esc(s.zalo)}<small>${esc(sp.zalo)}</small></span></a>` : ''}${sp.email ? `<a class="ib-help" href="mailto:${esc(sp.email)}">${icon('mail')}<span>${esc(s.mail)}<small>${esc(sp.email)}</small></span></a>` : ''}</div>`)}
  </ol>
</section>`;
}
