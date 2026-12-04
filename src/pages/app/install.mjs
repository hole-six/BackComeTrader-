// Public installation guide for the two localized BackComTrader PWAs.
import { appUrl, authPage, both, esc, icon } from './_shell.mjs';
import { KIT_JS, readJSON } from './tools-kit.mjs';

const GUIDES = {
  vi: {
    title: 'Cài BackComTrader',
    intro: 'Thêm BackComTrader dưới dạng ứng dụng web (PWA) để mở nhanh từ màn hình chính hoặc thanh Dock.',
    open: 'Mở BackComTrader', language: 'English', guideTitle: 'Hướng dẫn theo thiết bị', current: 'Thiết bị của bạn',
    help: 'Không thấy nút cài đặt?',
    answer: 'Nếu đang mở trong Zalo, Facebook hoặc Messenger, hãy sao chép liên kết rồi mở bằng Safari trên iPhone/iPad hoặc Chrome trên Android. Trên máy tính, dùng Chrome, Edge hoặc Safari trên macOS Sonoma 14 trở lên.',
    helpLogin: 'Sau khi cài, mở biểu tượng BackComTrader và đăng nhập ngay trong ứng dụng.',
    steps: {
      ios: [
        ['Mở bằng Safari', 'Truy cập trang này trong Safari trên iPhone hoặc iPad.'],
        ['Bấm Chia sẻ', 'Tìm biểu tượng hình vuông có mũi tên lên. Nếu thanh địa chỉ ẩn nút này, bấm dấu ba chấm để mở menu.'],
        ['Thêm vào màn hình chính', 'Cuộn danh sách tác vụ rồi chọn Thêm vào màn hình chính (Add to Home Screen). Nếu mục này bị ẩn, cuộn xuống Sửa tác vụ để thêm.'],
        ['Bật Mở dưới dạng ứng dụng web', 'Nếu Safari hiện tùy chọn này, hãy bật nó rồi bấm Thêm. Mở biểu tượng BackComTrader từ màn hình chính.'],
      ],
      android: [
        ['Mở bằng Chrome', 'Truy cập trang này trong Chrome trên điện thoại hoặc máy tính bảng Android.'],
        ['Mở menu ⋮', 'Chọn Cài đặt và tạo lối tắt (Install and create shortcut) hoặc Thêm vào màn hình chính.'],
        ['Chọn Cài đặt', 'Xác nhận Cài đặt ứng dụng rồi mở BackComTrader từ màn hình chính hoặc danh sách ứng dụng.'],
      ],
      desktop: [
        ['Chrome', 'Bấm biểu tượng Cài đặt ở thanh địa chỉ. Nếu biểu tượng chưa hiện, mở ⋮ → Truyền, lưu và chia sẻ → Cài đặt trang dưới dạng ứng dụng.'],
        ['Microsoft Edge', 'Mở ⋯ → Công cụ khác → Ứng dụng → Cài đặt trang web này dưới dạng ứng dụng.'],
        ['Xác nhận cài đặt', 'Sau khi cài, mở BackComTrader từ Start, trình khởi chạy hoặc biểu tượng ứng dụng mà trình duyệt tạo.'],
      ],
      mac: [
        ['Mở bằng Safari', 'Truy cập trang này trong Safari trên macOS Sonoma 14 trở lên.'],
        ['Chọn Thêm vào Dock', 'Mở Tệp → Thêm vào Dock, hoặc bấm Chia sẻ → Thêm vào Dock.'],
        ['Bấm Thêm', 'Mở BackComTrader từ Dock, thư mục Ứng dụng hoặc Spotlight. Nếu dùng Chrome hoặc Edge, làm theo hướng dẫn máy tính bên dưới.'],
      ],
    },
  },
  en: {
    title: 'Install BackComTrader',
    intro: 'Add BackComTrader as a web app (PWA) and open it directly from your Home Screen, launcher, or Dock.',
    open: 'Open BackComTrader', language: 'Tiếng Việt', guideTitle: 'Choose your device', current: 'Your device',
    help: 'Can’t find the install option?',
    answer: 'If you opened this page in Zalo, Facebook, or Messenger, copy the link and open it in Safari on iPhone or iPad, or Chrome on Android. On a computer, use Chrome, Edge, or Safari on macOS Sonoma 14 or later.',
    helpLogin: 'After installing, open the BackComTrader icon and sign in from within the app.',
    steps: {
      ios: [
        ['Open in Safari', 'Visit this page in Safari on your iPhone or iPad.'],
        ['Tap Share', 'Look for the square with an upward arrow. If the toolbar hides it, open the More menu.'],
        ['Select Add to Home Screen', 'Scroll through the actions. If the action is missing, scroll down to Edit Actions and add it.'],
        ['Turn on Open as Web App', 'If Safari shows this option, turn it on, then tap Add. Open BackComTrader from your Home Screen.'],
      ],
      android: [
        ['Open in Chrome', 'Visit this page in Chrome on your Android phone or tablet.'],
        ['Open the ⋮ menu', 'Choose Install and create shortcut or Add to Home screen.'],
        ['Choose Install', 'Confirm the installation, then open BackComTrader from your Home screen or app list.'],
      ],
      desktop: [
        ['Chrome', 'Select the Install icon in the address bar, or open ⋮ → Cast, save, and share → Install page as app.'],
        ['Microsoft Edge', 'Open ⋯ → More tools → Apps → Install this site as an app.'],
        ['Confirm installation', 'Open BackComTrader from Start, your launcher, or the app shortcut created by the browser.'],
      ],
      mac: [
        ['Open in Safari', 'Visit this page in Safari on macOS Sonoma 14 or later.'],
        ['Choose Add to Dock', 'Use File → Add to Dock or Share → Add to Dock.'],
        ['Click Add', 'Open BackComTrader from the Dock, Applications, or Spotlight. For Chrome or Edge, follow the computer guide below.'],
      ],
    },
  },
};

const DEVICES = [
  { key: 'ios', title: 'iPhone / iPad', browser: 'Safari', iconName: 'phone' },
  { key: 'android', title: 'Android', browser: 'Chrome', iconName: 'phone' },
  { key: 'mac', title: 'Mac', browser: 'Safari', iconName: 'monitor' },
  { key: 'desktop', title: 'Windows / Linux / ChromeOS', browser: 'Chrome / Edge', iconName: 'monitor' },
];

const steps = (items) => `<ol class="in-steps">${items.map(([title, text]) => `<li><strong>${esc(title)}</strong><p>${esc(text)}</p></li>`).join('')}</ol>`;

function body(lang) {
  const copy = GUIDES[lang];
  const other = lang === 'vi' ? 'en' : 'vi';
  const installUrl = appUrl(lang, '/install');
  const cards = DEVICES.map(({ key, title, browser, iconName }) => `<details class="in-guide ap-card" id="guide-${key}" name="bct-pwa-device" data-in-card="${key}"${key === 'ios' ? ' open' : ''}>
    <summary><span class="in-guide-ic">${icon(iconName)}</span><span><strong>${title}</strong><small>${browser}</small></span><span class="in-badge" data-in-badge="${key}" hidden>${esc(copy.current)}</span>${icon('chevronDown', 'in-guide-chevron')}</summary>
    ${steps(copy.steps[key])}
  </details>`).join('');
  return `<main id="main" class="in" data-in>
<header class="in-top"><a href="${appUrl(lang, '/dashboard')}" class="in-brand"><img src="/assets/img/brand/icon-192.png" width="32" height="32" alt="">BackComTrader</a><a class="in-lang" href="${appUrl(other, '/install')}" lang="${other}" hreflang="${other}">${esc(copy.language)}</a></header>
<section class="in-hero ap-card" aria-labelledby="in-title">
  <div class="in-copy">
    <h1 id="in-title">${esc(copy.title)}</h1>
    <p class="in-lead">${esc(copy.intro)}</p>
    <p class="in-device" data-in-device hidden></p>
    <div class="in-actions">
      <button type="button" class="ap-btn" data-in-install hidden>${icon('download')}${esc(copy.title)}</button>
      <a class="ap-btn" href="#in-guides" data-in-how>${esc(copy.guideTitle)} ${icon('arrowRight')}</a>
      <a class="in-open" href="${appUrl(lang, '/dashboard')}">${esc(copy.open)}</a>
    </div>
    <div class="in-assist">
      <button type="button" class="ap-btn-ghost" data-in-copy data-url="${installUrl}" hidden>${esc(lang === 'vi' ? 'Sao chép liên kết' : 'Copy link')}</button>
      <p data-in-status role="status" hidden></p>
    </div>
  </div>
  <div class="in-art" aria-hidden="true"><div class="in-orbit"></div><img src="/assets/img/brand/icon-512.png" width="144" height="144" alt=""></div>
</section>
<section id="in-guides" class="in-guides" aria-labelledby="in-guides-title">
  <h2 id="in-guides-title">${esc(copy.guideTitle)}</h2>
  <div class="in-cards" data-in-cards>${cards}</div>
  <p class="in-after">${esc(copy.helpLogin)}</p>
  <details class="in-help ap-card"><summary>${esc(copy.help)}${icon('chevronDown')}</summary><p>${esc(copy.answer)}</p></details>
</section>
</main>`;
}

export default async (ctx) => {
  const base = readJSON('public/app-manifest.webmanifest');
  const vi = {
    ...base, id: '/vi/app/', lang: 'vi',
    description: 'BackComTrader: hoàn phí Exness, XM, Vantage và rút tiền.',
    start_url: '/vi/app/dashboard?source=pwa', scope: '/vi/app/',
    shortcuts: [{ name: 'Tổng quan', url: '/vi/app/dashboard?source=pwa' }, { name: 'Rút tiền', url: '/vi/app/rebates/withdraw?source=pwa' }],
  };
  return [
    ...both((lang) => authPage(ctx, {
      lang, path: '/install', title: GUIDES[lang].title, description: GUIDES[lang].intro, body: body(lang),
      css: ['/assets/css/app/install.css'], modules: [KIT_JS], bodyClass: 'in-page',
      manifest: lang === 'vi' ? '/vi/app/manifest.json' : '/app-manifest.webmanifest',
    })),
    { url: '/vi/app/manifest.json', html: JSON.stringify(vi, null, 2) },
  ];
};
