// BackComTrader user app (/app, VI under /vi/app) — shared shell. OWNER: app builder 1 (shell + auth + dashboard).
// Rebuild of app.backcom.io's DashboardLayout (REA ledger docs/research/rea/app/LEDGER.md APP-52…APP-68, APP-133).
//
// ── Public API for the other app builders (stable) ───────────────────────────────────────────────────────────────────
//   import { appPage, authPage, appUrl, both, T, icon, esc, NAV } from './_shell.mjs';
//
//   export default async (ctx) => both((lang) => appPage(ctx, {
//     lang, path: '/rebates/crypto',             // app path WITHOUT the /app prefix (also used for the active nav item)
//     title: T(lang)('dashboard/navigation:crypto_list'),
//     body: '<div class="ap-page">…</div>',      // page HTML; shell wraps it in <main> + content column
//     css: ['/assets/css/app/crypto.css'],      // app.css is always included first
//     modules: ['/assets/js/app/crypto.js'],    // ES modules (type=module); shell.js is always loaded first
//     i18n: ['dashboard/exchanges'],            // namespaces embedded for the client t() (common + navigation always)
//     wrap: true,                               // false = body is NOT wrapped in <div class="ap-page">
//   }));
//
//   appUrl(lang, '/rebates/crypto')  -> '/app/rebates/crypto' (en) | '/vi/app/rebates/crypto' (vi)
//   T(lang)('dashboard:home.kpi.earned', {vars}) -> string from the captured source i18n (+ BackComTrader overrides)
//   icon('bell', 'h-5') -> inline SVG (see ICONS keys)
//   both(fn) -> [fn('en'), fn('vi')]
//
// Client side, page modules import the data layer and the shell runtime:
//   import { api, t, fmt, rules, lang } from '/assets/js/app/api.js';
//   import { ready } from '/assets/js/app/shell.js';      // ready: Promise<user> (after auth guard)
//
// URL scheme (docs/research/rea/app/ROUTEMAP.md): EN at /app/…, VI at /vi/app/… (mirrors the source: EN root, VI /vi).
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandText } from '../../config/brand.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const I18N_DIR = join(ROOT, 'docs', 'research', 'rea', 'app');

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const LANGS = ['en', 'vi'];
export const both = (fn) => LANGS.map((l) => fn(l));
export const appUrl = (lang, path = '') => (lang === 'vi' ? '/vi/app' : '/app') + (path === '/' ? '' : path);
export const VERSION = '1';

// ---------------------------------------------------------------------------------------------------------------------
// i18n: the captured next-i18next stores (28 namespaces) + BackComTrader overrides/additions.
// ---------------------------------------------------------------------------------------------------------------------
const SRC = {};
for (const l of LANGS) {
  try { SRC[l] = JSON.parse(readFileSync(join(I18N_DIR, `i18n-${l}.json`), 'utf8')); } catch { SRC[l] = {}; }
}

// Strings the captured stores do not hold (register namespace, app-only additions). Same key scheme "ns:path".
const EXTRA = {
  en: {
    'app:demo_badge': 'Demo data',
    'app:demo_title': 'No backend answered, so this page shows clearly fake demo data.',
    'app:loading_tagline': 'Trade Smarter, Earn More',
    'app:loading': 'Loading...',
    'app:skip': 'Skip to content',
    'app:menu': 'Menu',
    'app:language': 'Language',
    'app:live_title': 'Live prices from Binance',
    'app:connecting': 'Connecting…',
    'app:market_prices': 'Market prices',
    'app:change_24h': '24h change',
    'app:light_mode': 'Light mode',
    'app:dark_mode': 'Dark mode',
    'app:switch_light': 'Switch to light mode',
    'app:switch_dark': 'Switch to dark mode',
    'app:light': 'Light',
    'app:dark': 'Dark',
    'app:version_title': 'BackComTrader App V2',
    'app:hero_title_1': 'TRADE MORE.',
    'app:hero_title_2': 'PAY LESS.',
    'app:hero_text': 'You pay the exchange every day and get nothing back. With BackComTrader, every trade pays you back.',
    'app:hero_partners': 'Partner of top exchanges',
    'app:hero_proof': 'Up to 100% rebate · 19 partners',
    'app:time_ago_now': 'just now',
    'app:banner_ref_1': 'Refer friends',
    'app:banner_ref_2': 'Earn up to $100 per referral',
    'app:banner_okx_1': 'OKX fee rebate',
    'app:banner_okx_2': 'Get trading fees back on every trade',
    'app:campaign_close': 'Close',
    'app:campaign_join': 'Join',
    'auth/register:title': 'Sign Up',
    'auth/register:subtitle': 'Welcome! Please enter your details',
    'auth/register:google.continue': 'Sign up with Google',
    'auth/register:google.or': 'or sign up with email',
    'auth/register:form.first_name.label': 'First name',
    'auth/register:form.first_name.placeholder': 'Enter your first name',
    'auth/register:form.last_name.label': 'Last name',
    'auth/register:form.last_name.placeholder': 'Enter your last name',
    'auth/register:form.email.label': 'Email address',
    'auth/register:form.email.placeholder': 'Enter your email address',
    'auth/register:form.phone.label': 'Phone Number',
    'auth/register:form.phone.placeholder': '912 345 678',
    'auth/register:form.telegram_username.label': 'Telegram Username',
    'auth/register:form.telegram_username.placeholder': 'username',
    'auth/register:form.optional': '(Optional)',
    'auth/register:form.next': 'Continue',
    'auth/register:form.password.title': 'Create your password',
    'auth/register:form.password.subtitle': 'Use 8 or more characters with upper case, lower case and a number.',
    'auth/register:form.password.label': 'Password',
    'auth/register:form.password.placeholder': 'Create a password',
    'auth/register:form.confirm_password.label': 'Confirm password',
    'auth/register:form.confirm_password.placeholder': 'Re-enter your password',
    'auth/register:form.password.requirements': 'Password must contain:',
    'auth/register:form.password.rules.min': 'At least 8 characters',
    'auth/register:form.password.rules.upper': 'One upper case letter',
    'auth/register:form.password.rules.lower': 'One lower case letter',
    'auth/register:form.password.rules.number': 'One number',
    'auth/register:form.referral_code.label': 'Referral code',
    'auth/register:form.referral_code.optional': '(Optional)',
    'auth/register:form.referral_code.placeholder': 'Enter referral code',
    'auth/register:form.terms': 'I agree to the Terms of Service and Privacy Policy',
    'auth/register:form.submit': 'Create account',
    'auth/register:form.submitting': 'Creating account...',
    'auth/register:footer.have_account': 'Already have an account?',
    'auth/register:footer.sign_in': 'Sign in now',
    'auth/register:form.forgot_password': 'Forgot password?',
    'auth/register:actions.back': 'Back',
    'auth/register:errors.first_name_required': 'First name is required',
    'auth/register:errors.last_name_required': 'Last name is required',
    'auth/register:errors.email_required': 'Email is required',
    'auth/register:errors.email_invalid': 'Please enter a valid email address',
    'auth/register:errors.phone_required': 'Phone number is required',
    'auth/register:errors.phone_invalid': 'Please enter a valid phone number',
    'auth/register:errors.password_min': 'Password must be at least 8 characters',
    'auth/register:errors.password_uppercase': 'Password must contain an upper case letter',
    'auth/register:errors.password_lowercase': 'Password must contain a lower case letter',
    'auth/register:errors.password_number': 'Password must contain a number',
    'auth/register:errors.confirm_password_required': 'Please confirm your password',
    'auth/register:errors.passwords_not_match': 'Passwords do not match',
    'auth/register:errors.terms_required_message': 'You must accept the terms to continue',
    'auth/register:errors.registration_failed_generic': 'Registration failed. Please try again.',
    'auth/register:errors.registration_success_verify': 'Account created! Please verify your email.',
    'auth/register:intro.sign_in': 'Sign in',
    'name:email': 'Name cannot contain an email address',
    'name:link': 'Name cannot contain a link or website',
    'name:symbols': 'Name cannot contain special symbols',
    'name:digits': 'Name cannot contain a long number',
    'name:no_letter': 'Name must contain letters',
    'name:reserved': 'Name cannot include Backcom, Admin, Support…',
    'name:too_long': 'Name must be 50 characters or fewer',
    'auth/verify:title': 'Verify your email',
    'auth/complete:title': 'Complete your profile',
    'auth/logout:signing_out': 'Signing you out…',
    'auth/2fa:back': 'Back to sign in',
    'auth/demo:hint': 'Demo mode: no backend answered. Any valid email and password signs you in as the demo user.',
  },
  vi: {
    'app:demo_badge': 'Dữ liệu demo',
    'app:demo_title': 'Không có máy chủ phản hồi nên trang này hiển thị dữ liệu demo (giả, chỉ để minh hoạ).',
    'app:loading_tagline': 'Giao dịch thông minh, nhận nhiều hơn',
    'app:loading': 'Đang tải...',
    'app:skip': 'Bỏ qua tới nội dung',
    'app:menu': 'Menu',
    'app:language': 'Ngôn ngữ',
    'app:live_title': 'Giá trực tiếp từ Binance',
    'app:connecting': 'Đang kết nối…',
    'app:market_prices': 'Giá thị trường',
    'app:change_24h': 'Thay đổi 24 giờ',
    'app:light_mode': 'Chế độ sáng',
    'app:dark_mode': 'Chế độ tối',
    'app:switch_light': 'Chuyển sang chế độ sáng',
    'app:switch_dark': 'Chuyển sang chế độ tối',
    'app:light': 'Sáng',
    'app:dark': 'Tối',
    'app:version_title': 'BackComTrader App V2',
    'app:hero_title_1': 'TRADE MORE.',
    'app:hero_title_2': 'PAY LESS.',
    'app:hero_text': 'Ngày nào bạn cũng trả phí cho sàn mà chẳng nhận lại gì. Với BackComTrader, mỗi lệnh đều được hoàn.',
    'app:hero_partners': 'Đối tác các sàn hàng đầu',
    'app:hero_proof': 'Hoàn phí tới 100% · 19 đối tác',
    'app:time_ago_now': 'vừa xong',
    'app:banner_ref_1': 'Giới thiệu bạn bè',
    'app:banner_ref_2': 'Nhận tới $100 mỗi lượt giới thiệu',
    'app:banner_okx_1': 'Hoàn phí OKX',
    'app:banner_okx_2': 'Nhận lại phí giao dịch trên mọi lệnh',
    'app:campaign_close': 'Đóng',
    'app:campaign_join': 'Tham gia',
    'auth/register:title': 'Đăng ký',
    'auth/register:subtitle': 'Chào mừng! Vui lòng nhập thông tin của bạn',
    'auth/register:google.continue': 'Đăng ký bằng Google',
    'auth/register:google.or': 'hoặc đăng ký bằng email',
    'auth/register:form.first_name.label': 'Tên',
    'auth/register:form.first_name.placeholder': 'Nhập tên của bạn',
    'auth/register:form.last_name.label': 'Họ',
    'auth/register:form.last_name.placeholder': 'Nhập họ của bạn',
    'auth/register:form.email.label': 'Địa chỉ email',
    'auth/register:form.email.placeholder': 'Nhập địa chỉ email của bạn',
    'auth/register:form.phone.label': 'Số điện thoại',
    'auth/register:form.phone.placeholder': '912 345 678',
    'auth/register:form.telegram_username.label': 'Telegram Username',
    'auth/register:form.telegram_username.placeholder': 'username',
    'auth/register:form.optional': '(Tùy chọn)',
    'auth/register:form.next': 'Tiếp tục',
    'auth/register:form.password.title': 'Tạo mật khẩu',
    'auth/register:form.password.subtitle': 'Dùng từ 8 ký tự, có chữ hoa, chữ thường và số.',
    'auth/register:form.password.label': 'Mật khẩu',
    'auth/register:form.password.placeholder': 'Tạo mật khẩu',
    'auth/register:form.confirm_password.label': 'Xác nhận mật khẩu',
    'auth/register:form.confirm_password.placeholder': 'Nhập lại mật khẩu',
    'auth/register:form.password.requirements': 'Mật khẩu cần có:',
    'auth/register:form.password.rules.min': 'Ít nhất 8 ký tự',
    'auth/register:form.password.rules.upper': 'Một chữ hoa',
    'auth/register:form.password.rules.lower': 'Một chữ thường',
    'auth/register:form.password.rules.number': 'Một chữ số',
    'auth/register:form.referral_code.label': 'Mã giới thiệu',
    'auth/register:form.referral_code.optional': '(Tùy chọn)',
    'auth/register:form.referral_code.placeholder': 'Nhập mã giới thiệu',
    'auth/register:form.terms': 'Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật',
    'auth/register:form.submit': 'Tạo tài khoản',
    'auth/register:form.submitting': 'Đang tạo tài khoản...',
    'auth/register:footer.have_account': 'Bạn đã có tài khoản?',
    'auth/register:footer.sign_in': 'Đăng nhập ngay',
    'auth/register:form.forgot_password': 'Quên mật khẩu?',
    'auth/register:actions.back': 'Quay lại',
    'auth/register:errors.first_name_required': 'Vui lòng nhập tên',
    'auth/register:errors.last_name_required': 'Vui lòng nhập họ',
    'auth/register:errors.email_required': 'Vui lòng nhập email',
    'auth/register:errors.email_invalid': 'Vui lòng nhập email hợp lệ',
    'auth/register:errors.phone_required': 'Vui lòng nhập số điện thoại',
    'auth/register:errors.phone_invalid': 'Số điện thoại không hợp lệ',
    'auth/register:errors.password_min': 'Mật khẩu phải có ít nhất 8 ký tự',
    'auth/register:errors.password_uppercase': 'Mật khẩu phải có chữ hoa',
    'auth/register:errors.password_lowercase': 'Mật khẩu phải có chữ thường',
    'auth/register:errors.password_number': 'Mật khẩu phải có chữ số',
    'auth/register:errors.confirm_password_required': 'Vui lòng xác nhận mật khẩu',
    'auth/register:errors.passwords_not_match': 'Mật khẩu không khớp',
    'auth/register:errors.terms_required_message': 'Bạn cần đồng ý điều khoản để tiếp tục',
    'auth/register:errors.registration_failed_generic': 'Đăng ký thất bại. Vui lòng thử lại.',
    'auth/register:errors.registration_success_verify': 'Đã tạo tài khoản! Vui lòng xác minh email.',
    'auth/register:intro.sign_in': 'Đăng nhập',
    'name:email': 'Tên không được chứa địa chỉ email',
    'name:link': 'Tên không được chứa đường link hoặc website',
    'name:symbols': 'Tên không được chứa ký tự đặc biệt',
    'name:digits': 'Tên không được chứa dãy số dài',
    'name:no_letter': 'Tên phải có chữ cái',
    'name:reserved': 'Tên không được dùng chữ Backcom, Admin, Hỗ Trợ…',
    'name:too_long': 'Tên tối đa 50 ký tự',
    'auth/verify:title': 'Xác minh email',
    'auth/complete:title': 'Hoàn tất hồ sơ',
    'auth/logout:signing_out': 'Đang đăng xuất…',
    'auth/2fa:back': 'Quay lại đăng nhập',
    'auth/demo:hint': 'Chế độ demo: không có máy chủ phản hồi. Email và mật khẩu hợp lệ bất kỳ sẽ đăng nhập vào tài khoản demo.',
  },
};

function lookup(lang, key) {
  if (EXTRA[lang] && key in EXTRA[lang]) return EXTRA[lang][key];
  const i = key.indexOf(':');
  const ns = i < 0 ? 'common' : key.slice(0, i);
  const path = i < 0 ? key : key.slice(i + 1);
  let o = SRC[lang] && SRC[lang][ns];
  for (const p of path.split('.')) { if (o == null) break; o = o[p]; }
  return typeof o === 'string' ? o : undefined;
}
export const interp = (s, vars) => (vars ? String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);

/** T(lang)(key, vars) — falls back to EN, then to the key. Brand wording rule applied (Backcom.io -> BackComTrader). */
export function T(lang) {
  return (key, vars) => {
    let s = lookup(lang, key);
    if (s === undefined) s = lookup('en', key);
    if (s === undefined) return key;
    return brandText(interp(s, vars));
  };
}

/** Flat dictionary of whole namespaces (and EXTRA keys) for the client runtime. */
export function dict(lang, namespaces = []) {
  const out = {};
  const flat = (prefix, o) => {
    for (const [k, v] of Object.entries(o || {})) {
      const key = prefix + k;
      if (v && typeof v === 'object') flat(key + '.', v);
      else if (typeof v === 'string') out[key] = brandText(v);
    }
  };
  for (const ns of namespaces) {
    const src = (SRC[lang] && SRC[lang][ns]) || (SRC.en && SRC.en[ns]);
    if (src) flat(ns + ':', src);
  }
  for (const src of [EXTRA.en, EXTRA[lang]]) {
    for (const [k, v] of Object.entries(src)) {
      const ns = k.slice(0, k.indexOf(':'));
      if (ns === 'app' || ns === 'name' || namespaces.includes(ns)) out[k] = brandText(v);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Icons (stroke icons drawn for BackComTrader; RebateIcon path is the source's own custom icon).
// ---------------------------------------------------------------------------------------------------------------------
const P = {
  home: '<path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-6h-5.6v6H5A1.5 1.5 0 0 1 3.5 19z"/>',
  rebate: '<path d="M20.5 12a8.5 8.5 0 1 1-2.49-6.01"/><path d="M20.5 3.5v3.2h-3.2"/><path d="M14.4 9.3c-.4-.8-1.3-1.3-2.4-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.3 5 4.1 0 1.1-1 1.9-2.5 1.9-1.2 0-2.1-.5-2.5-1.4M12 6.8V8m0 8v1.2"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
  gift: '<path d="M4 11h16v9.5H4zM3 7.5h18V11H3zM12 7.5v13"/><path d="M12 7.5S10.8 3 8.2 3.5C6.4 3.9 6.6 6.6 8.6 7.5M12 7.5s1.2-4.5 3.8-4c1.8.4 1.6 3.1-.4 4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.6c2.4-.3 4.4 1.1 4.9 4.4"/>',
  academy: '<path d="m2.5 9 9.5-4.5L21.5 9 12 13.5z"/><path d="M6.5 11v5c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4v-5M21.5 9v5.5"/>',
  tools: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  support: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="m6 6 3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5"/>',
  settings: '<path d="M10.3 3.5h3.4l.6 2.4 1.7 1 2.4-.7 1.7 2.9-1.8 1.7v2l1.8 1.7-1.7 2.9-2.4-.7-1.7 1-.6 2.4h-3.4l-.6-2.4-1.7-1-2.4.7-1.7-2.9 1.8-1.7v-2L3.9 9.1l1.7-2.9 2.4.7 1.7-1z"/><circle cx="12" cy="12" r="3"/>',
  blog: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  book: '<path d="M3.5 5.5c2.8-1 5.6-1 8.5.8v13c-2.9-1.8-5.7-1.8-8.5-.8zM20.5 5.5c-2.8-1-5.6-1-8.5.8v13c2.9-1.8 5.7-1.8 8.5-.8z"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  external: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  logout: '<path d="M14 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H14M10 12h10M16.5 8.5 20 12l-3.5 3.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.4 7.6A16.6 16.6 0 0 0 2.5 12S6 18 12 18a9 9 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  bitcoin: '<path d="M8 5.5h5.5a3 3 0 0 1 0 6H8zM8 11.5h6.5a3 3 0 0 1 0 6H8zM8 4v16M10.5 3.5v2M13 3.5v2M10.5 18.5v2M13 18.5v2"/>',
  chartLine: '<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 2.5 4.5-6"/>',
  history: '<path d="M4.2 13A8 8 0 1 0 6.5 6.4L4 9"/><path d="M4 4.5V9h4.5M12 8v4.5l3 2"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v2.5"/><rect x="4" y="7.5" width="16.5" height="12" rx="2"/><path d="M16 13.5h1.5"/>',
  cash: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  arrowRight: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.5-5.2 3.4-8.3 1.6 1 2.6 2.6 2.7 4.4 1.2-.9 1.9-2.4 1.8-4.4 3 1.8 5.1 5.1 5.1 8.3 0 3.6-2.6 6.2-6.5 6.2z"/>',
  list: '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  arrows: '<path d="M4.5 8.5h14L15 5M19.5 15.5h-14L9 19"/>',
  coins: '<ellipse cx="9" cy="7" rx="5.5" ry="2.5"/><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7M3.5 11v4c0 1.4 2.5 2.5 5.5 2.5 1 0 2-.1 2.8-.4"/><circle cx="16.5" cy="15.5" r="4"/>',
  layers: '<path d="m12 3.5 8.5 4.5L12 12.5 3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  grid4: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/>',
  telegram: '<path d="M21 4 3 11l6.5 2.5L18 7l-6.5 7.5L17 20z"/>',
  send: '<path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5z"/>',
  shield: '<path d="M12 3.5 4.5 6.5v5.2c0 4.4 3.2 7.8 7.5 8.8 4.3-1 7.5-4.4 7.5-8.8V6.5z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  bellRing: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0M3 7.5A9.5 9.5 0 0 1 5.5 4M21 7.5A9.5 9.5 0 0 0 18.5 4"/>',
  megaphone: '<path d="M4 10v4h3l7 4.5v-13L7 10zM17.5 9a4 4 0 0 1 0 6"/>',
  ticket: '<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z"/>',
  chat: '<path d="M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1.1-3.3A7.9 7.9 0 0 1 4 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
  checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.3 2.3 4.7-4.8"/>',
  xCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17h.01"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.7-6 7.5-6s6.7 2.2 7.5 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  crown: '<path d="M5 16 3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z" fill="currentColor" stroke="none"/>',
  google: '<path fill="#4285F4" stroke="none" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"/><path fill="#34A853" stroke="none" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" stroke="none" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10z"/><path fill="#EA4335" stroke="none" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/>',
};
export const ICONS = Object.keys(P);
export function icon(name, cls = '', attrs = '') {
  const body = P[name] || P.home;
  return `<svg class="ap-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${attrs ? ' ' + attrs : ''}>${body}</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Navigation (APP-53, APP-54, APP-56). Paths are app paths (no /app prefix).
// ---------------------------------------------------------------------------------------------------------------------
export const NAV = [
  { key: 'dashboard', label: 'dashboard/navigation:dashboard', href: '/dashboard', icon: 'home' },
  { key: 'rebates', label: 'dashboard/navigation:exchanges', icon: 'rebate', sub: [
    { label: 'dashboard/navigation:crypto_list', href: '/rebates/crypto', icon: 'bitcoin' },
    { label: 'dashboard/navigation:forex_exchanges', href: '/rebates/forex', icon: 'chartLine' },
    { label: 'dashboard/navigation:transactions', href: '/rebates/transactions', icon: 'arrows' },
    { label: 'dashboard/navigation:withdraw', href: '/rebates/withdraw', icon: 'download' },
  ] },
  { key: 'turbo', label: 'dashboard/navigation:exness_turbo', href: '/exness-turbo', icon: 'bolt', highlight: 'exness', badge: { text: 'dashboard/navigation:badge_new', cls: 'lg-exness-badge' } },
  { key: 'rewards', label: 'dashboard/navigation:reward_hub', icon: 'gift', badge: { icon: 'flame', cls: 'ap-flame' }, sub: [
    { label: 'dashboard/navigation:tasks', href: '/rewards/tasks', icon: 'list' },
    { label: 'dashboard/navigation:rewards', href: '/rewards/shop', icon: 'gift' },
  ] },
  { key: 'referral', label: 'dashboard/navigation:referral', href: '/referral', icon: 'users' },
  { key: 'academy', label: 'dashboard/navigation:academy', href: '/academy', icon: 'academy' },
  { key: 'tools', label: 'dashboard/navigation:tools', href: '/tools', icon: 'tools' },
  { key: 'support', label: 'dashboard/navigation:support', href: '/support', icon: 'support' },
  { key: 'settings', label: 'dashboard/navigation:settings', href: '/settings', icon: 'settings' },
];
export const RESOURCES = [
  { key: 'blog', label: 'dashboard/navigation:menu.blog', href: (lang) => `/${lang}/blog`, icon: 'blog', external: true },
  { key: 'docs', label: 'dashboard/navigation:menu.documentation', href: '/docs', icon: 'book' },
  { key: 'install', label: 'dashboard/navigation:install.menu', href: '/install', icon: 'download' },
];
export const BOTTOM = [
  { label: 'dashboard/navigation:exchanges', href: '/rebates/crypto', icon: 'rebate' },
  { label: 'dashboard/navigation:transactions', href: '/rebates/transactions', icon: 'arrows' },
  { label: 'dashboard/navigation:dashboard', href: '/dashboard', icon: 'logo' },
  { label: 'dashboard/navigation:reward_hub', href: '/rewards/tasks', icon: 'gift', badge: true },
  { label: 'dashboard/navigation:settings', href: '/settings', icon: 'settings' },
];
// Active rule eH(href) (APP-53): exact match, or prefix match for settings/docs/tools only.
const PREFIX_ACTIVE = new Set(['/settings', '/docs', '/tools']);
export const isActive = (path, href) => path === href || (PREFIX_ACTIVE.has(href) && path.startsWith(href + '/'));

const LOGO_DARK = '/assets/img/brand/logo-horizontal-on-dark.svg';
const LOGO_LIGHT = '/assets/img/brand/logo-horizontal-on-light.svg';
const LOGO_MARK = '/assets/img/brand/logo-mark.svg';
const FLAG = (code) => `/assets/img/brand/lang/${code === 'vi' ? 'vi' : 'en'}.svg`;
const LANG_NAMES = { en: 'English', vi: 'Tiếng Việt' };

function sidebar(lang, path, t) {
  const items = NAV.map((it) => {
    if (it.sub) {
      const on = it.sub.some((s) => s.href === path);
      const badge = it.badge ? (it.badge.icon ? `<span class="ap-nav-badge is-icon ${it.badge.cls}">${icon(it.badge.icon)}</span>` : '') : '';
      return `<li class="ap-nav-group${on ? ' is-open' : ''}" data-group="${it.key}"><button type="button" class="lg-item ap-nav-item${on ? ' is-current' : ''}" aria-expanded="${on}" data-group-toggle="${it.key}" title="${esc(t(it.label))}">${icon(it.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(it.label))}</span>${badge}${icon('chevronDown', 'ap-nav-chev')}</button>`
        + `<ul class="ap-nav-sub"${on ? '' : ' hidden'}>${it.sub.map((s) => `<li><a href="${appUrl(lang, s.href)}" class="lg-item lg-sub ap-nav-subitem${s.href === path ? ' lg-item-active' : ''}"${s.href === path ? ' aria-current="page"' : ''}>${icon(s.icon, 'ap-nav-ic-sm')}<span class="ap-nav-label">${esc(t(s.label))}</span></a></li>`).join('')}</ul></li>`;
    }
    const on = isActive(path, it.href);
    const cls = it.highlight === 'exness' ? `lg-item-exness${on ? ' is-on' : ''}` : on ? 'lg-item-active' : '';
    const badge = it.badge && !it.badge.icon ? `<span class="ap-nav-badge ${it.badge.cls}">${esc(t(it.badge.text))}</span>` : '';
    return `<li><a href="${appUrl(lang, it.href)}" class="lg-item ap-nav-item ${cls}"${on ? ' aria-current="page"' : ''} title="${esc(t(it.label))}">${icon(it.icon, 'ap-nav-ic')}<span class="ap-nav-label${it.highlight === 'exness' ? ' lg-exness-text' : ''}">${esc(t(it.label))}</span>${badge}</a></li>`;
  }).join('');
  const res = RESOURCES.map((r) => {
    if (r.external) return `<a href="${r.href(lang)}" target="_blank" rel="noopener" class="lg-item ap-nav-item" title="${esc(t(r.label))}">${icon(r.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(r.label))}</span>${icon('external', 'ap-nav-ext')}</a>`;
    const on = isActive(path, r.href) || path.startsWith(r.href + '/');
    return `<a href="${appUrl(lang, r.href)}" class="lg-item ap-nav-item${on ? ' lg-item-active' : ''}"${on ? ' aria-current="page"' : ''} title="${esc(t(r.label))}">${icon(r.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(r.label))}</span></a>`;
  }).join('');
  return `<aside class="ap-aside" aria-label="${esc(t('app:menu'))}"><div class="lg-glass keep-dark ap-aside-in">
<div class="ap-brand"><a href="${appUrl(lang, '/dashboard')}" class="ap-brand-link" aria-label="BackComTrader"><img class="ap-logo-full" src="${LOGO_DARK}" alt="BackComTrader" width="130" height="20"><img class="ap-logo-mark" src="${LOGO_MARK}" alt="BackComTrader" width="28" height="28"></a></div>
<nav class="ap-nav"><ul role="list" class="ap-nav-list">${items}</ul>
<div class="ap-res"><div class="ap-res-title"><span>${esc(t('dashboard/navigation:menu.resources'))}</span></div>${res}
<div class="ap-ver" title="${esc(t('app:version_title'))}"><span class="ap-ver-full">App V2</span><span class="ap-ver-short">V2</span></div>
<button type="button" class="lg-item ap-nav-item ap-collapse" data-collapse aria-pressed="false">${icon('chevronLeft', 'ap-nav-ic ap-collapse-l')}${icon('chevronRight', 'ap-nav-ic ap-collapse-r')}<span class="ap-nav-label">${esc(t('dashboard/navigation:menu.collapse'))}</span></button></div></nav></div></aside>`;
}

function langMenu(lang, cls, t) {
  const opts = LANGS.map((c) => `<button type="button" role="menuitemradio" aria-checked="${c === lang}" class="ap-menu-item${c === lang ? ' is-on' : ''}" data-lang="${c}"><img src="${FLAG(c)}" alt="" class="ap-flag" width="20" height="20"><span>${LANG_NAMES[c]}</span>${c === lang ? '<span class="ap-dot-on"></span>' : ''}</button>`).join('');
  return `<div class="ap-dd ${cls}" data-dd><button type="button" class="lg-item ap-langbtn" aria-haspopup="menu" aria-expanded="false" data-dd-btn aria-label="${esc(t('app:language'))}"><img src="${FLAG(lang)}" alt="" class="ap-flag" width="20" height="20"><span>${lang.toUpperCase()}</span></button><div class="lg-glass-menu ap-menu ap-menu-lang" role="menu" hidden>${opts}</div></div>`;
}

function themeBtn(t, labeled = false) {
  return `<button type="button" class="ap-theme" data-theme-toggle aria-label="${esc(t('app:switch_light'))}" title="${esc(t('app:light_mode'))}" data-l-light="${esc(t('app:switch_light'))}" data-l-dark="${esc(t('app:switch_dark'))}" data-t-light="${esc(t('app:light_mode'))}" data-t-dark="${esc(t('app:dark_mode'))}">${icon('sun', 'ap-ic-sun')}${icon('moon', 'ap-ic-moon')}${labeled ? `<span class="ap-theme-l" data-light="${esc(t('app:light'))}" data-dark="${esc(t('app:dark'))}">${esc(t('app:light'))}</span>` : ''}</button>`;
}

function ticker(t) {
  return `<div class="ap-tick" role="region" aria-label="${esc(t('app:market_prices'))}" data-ticker data-l-change="${esc(t('app:change_24h'))}"><span class="ap-live" data-live title="${esc(t('app:connecting'))}" data-l-live="${esc(t('app:live_title'))}" data-l-wait="${esc(t('app:connecting'))}"><span class="ap-live-dot"></span>Live</span><div class="lg-marquee-mask ap-tick-mask"><div class="ap-tick-skel" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div></div>`;
}

function avatar(cls) { return `<span class="ap-avatar ${cls}" data-u-avatar><span data-u-initial>U</span></span>`; }

function header(lang, t) {
  return `<header class="lg-glass ap-header"><div class="ap-header-in">${ticker(t)}
<span class="ap-demo" data-demo-badge hidden title="${esc(t('app:demo_title'))}">${esc(t('app:demo_badge'))}</span>
${langMenu(lang, 'ap-dd-lang', t)}${themeBtn(t)}
<div class="ap-dd ap-dd-bell" data-dd data-bell><button type="button" class="lg-item ap-bell" aria-label="${esc(t('dashboard/navigation:notifications.title'))}" aria-haspopup="dialog" aria-expanded="false" data-dd-btn>${icon('bell')}<span class="ap-badge" data-bell-badge hidden></span></button>
<div class="ap-notif" role="dialog" aria-label="${esc(t('dashboard/navigation:notifications.title'))}" hidden><div class="ap-notif-head"><div class="ap-notif-ttl"><span>${esc(t('dashboard/navigation:notifications.title'))}</span><span class="ap-notif-count" data-notif-count hidden data-tpl="${esc(t('dashboard/navigation:notifications.unread_count', { count: '{n}' }))}"></span></div><button type="button" class="ap-notif-all" data-notif-readall hidden>${esc(t('dashboard/navigation:notifications.mark_all_read'))}</button></div>
<div class="ap-notif-list" data-notif-list data-empty="${esc(t('dashboard/navigation:notifications.empty'))}"><div class="ap-notif-skel"><i></i><i></i><i></i></div></div>
<div class="ap-notif-foot"><a href="${appUrl(lang, '/notifications')}" class="ap-notif-view">${esc(t('dashboard/navigation:notifications.view_all'))}${icon('arrowRight')}</a></div></div></div>
<div class="ap-dd ap-dd-user" data-dd><button type="button" class="lg-item ap-userbtn" aria-haspopup="menu" aria-expanded="false" data-dd-btn>${avatar('is-36')}<span class="ap-user-txt"><span class="ap-user-name" data-u-name>&nbsp;</span><span class="ap-user-mail" data-u-email>&nbsp;</span></span></button>
<div class="lg-glass-menu ap-menu ap-menu-user" role="menu" hidden><div class="ap-menu-head">${avatar('is-40')}<div class="ap-menu-who"><p class="ap-user-name" data-u-name>&nbsp;</p><p class="ap-user-mail" data-u-email>&nbsp;</p></div></div>
<div class="ap-menu-body"><a role="menuitem" href="${appUrl(lang, '/settings')}" class="ap-menu-item">${icon('settings')}${esc(t('dashboard/navigation:menu.settings'))}</a><a role="menuitem" href="${appUrl(lang, '/logout')}" class="ap-menu-item is-danger" data-signout>${icon('logout')}${esc(t('dashboard/navigation:menu.sign_out'))}</a></div></div></div>
</div></header>`;
}

function mobileTop(lang, t) {
  const opts = LANGS.map((c) => `<button type="button" role="menuitemradio" aria-checked="${c === lang}" class="ap-menu-item is-sm${c === lang ? ' is-on' : ''}" data-lang="${c}"><img src="${FLAG(c)}" alt="" class="ap-flag is-16" width="16" height="16">${LANG_NAMES[c]}</button>`).join('');
  const dots = [4, 10, 16].flatMap((y) => [4, 10, 16].map((x) => `<circle cx="${x}" cy="${y}" r="2"/>`)).join('');
  return `<div class="ap-mtop" data-mtop><div class="ap-mtop-in"><a href="${appUrl(lang, '/dashboard')}" class="ap-mtop-logo" aria-label="BackComTrader"><img class="ap-logo-d" src="${LOGO_DARK}" alt="BackComTrader" width="118" height="18"><img class="ap-logo-l" src="${LOGO_LIGHT}" alt="BackComTrader" width="118" height="18"></a>
<div class="ap-mtop-r"><span class="ap-demo is-sm" data-demo-badge hidden title="${esc(t('app:demo_title'))}">Demo</span><div class="ap-dd" data-dd><button type="button" class="ap-mlang" aria-haspopup="menu" aria-expanded="false" data-dd-btn aria-label="${esc(t('app:language'))}"><img src="${FLAG(lang)}" alt="" class="ap-flag is-18" width="18" height="18"><span>${lang.toUpperCase()}</span></button><div class="lg-glass-menu ap-menu ap-menu-mlang" role="menu" hidden>${opts}</div></div>
${themeBtn(t)}<a href="${appUrl(lang, '/notifications')}" class="ap-msq" aria-label="${esc(t('dashboard/navigation:notifications.title'))}">${icon('bell')}<span class="ap-badge" data-bell-badge hidden></span></a>
<button type="button" class="ap-msq" data-drawer-open aria-label="${esc(t('app:menu'))}" aria-expanded="false" aria-controls="ap-drawer"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" class="ap-dots">${dots}</svg></button></div></div></div>`;
}

function bottomBar(lang, path, t) {
  return `<div class="lg-glass keep-dark ap-bnav"><nav class="ap-bnav-in" aria-label="${esc(t('app:menu'))}">${BOTTOM.map((b) => {
    const on = isActive(path, b.href);
    const ic = b.icon === 'logo' ? `<img src="${LOGO_MARK}" alt="" class="ap-bnav-logo" width="20" height="20">` : icon(b.icon, 'ap-bnav-ic');
    return `<a href="${appUrl(lang, b.href)}" class="ap-bnav-item${on ? ' is-on' : ''}"${on ? ' aria-current="page"' : ''}>${on ? '<span class="ap-bnav-pill" aria-hidden="true"></span>' : ''}<span class="ap-bnav-icw">${on ? '<span class="ap-bnav-glow" aria-hidden="true"></span>' : ''}${ic}${b.badge ? `<span class="ap-bnav-flame" aria-hidden="true">${icon('flame')}</span>` : ''}</span><span class="ap-bnav-l">${esc(t(b.label))}</span></a>`;
  }).join('')}</nav></div>`;
}

function drawer(lang, path, t) {
  const sq = (on, inner) => `<span class="ap-dsq${on ? ' is-on' : ''}">${inner}</span>`;
  const items = NAV.map((it) => {
    if (it.sub) {
      const on = it.sub.some((s) => s.href === path);
      const badge = it.badge && it.badge.icon ? `<span class="ap-nav-badge is-icon ${it.badge.cls}">${icon(it.badge.icon)}</span>` : '';
      return `<li class="ap-nav-group${on ? ' is-open' : ''}" data-group="${it.key}"><button type="button" class="lg-item ap-ditem${on ? ' is-current' : ''}" aria-expanded="${on}" data-group-toggle="${it.key}">${sq(on, icon(it.icon))}<span class="ap-nav-label">${esc(t(it.label))}</span>${badge}${icon('chevronDown', 'ap-nav-chev')}</button>`
        + `<ul class="ap-dsub"${on ? '' : ' hidden'}>${it.sub.map((s) => `<li><a href="${appUrl(lang, s.href)}" class="lg-item lg-sub ap-dsubitem${s.href === path ? ' lg-item-active' : ''}"${s.href === path ? ' aria-current="page"' : ''}>${icon(s.icon, 'ap-nav-ic-sm')}<span>${esc(t(s.label))}</span></a></li>`).join('')}</ul></li>`;
    }
    const on = isActive(path, it.href);
    const ex = it.highlight === 'exness';
    const cls = ex ? `lg-item-exness${on ? ' is-on' : ''}` : on ? 'lg-item-active' : '';
    const badge = it.badge && !it.badge.icon ? `<span class="ap-nav-badge ${it.badge.cls}">${esc(t(it.badge.text))}</span>` : '';
    return `<li><a href="${appUrl(lang, it.href)}" class="lg-item ap-ditem ${cls}"${on ? ' aria-current="page"' : ''}>${ex ? `<span class="ap-dsq lg-exness-chip">${icon(it.icon)}</span>` : sq(on, icon(it.icon))}<span class="ap-nav-label${ex ? ' lg-exness-text' : ''}">${esc(t(it.label))}</span>${badge}</a></li>`;
  }).join('');
  const res = RESOURCES.map((r) => {
    if (r.external) return `<li><a href="${r.href(lang)}" target="_blank" rel="noopener" class="lg-item ap-ditem">${sq(false, icon(r.icon))}<span>${esc(t(r.label))}</span>${icon('external', 'ap-nav-ext')}</a></li>`;
    const on = path === r.href || path.startsWith(r.href + '/');
    return `<li><a href="${appUrl(lang, r.href)}" class="lg-item ap-ditem${on ? ' lg-item-active' : ''}"${on ? ' aria-current="page"' : ''}>${sq(on, icon(r.icon))}<span>${esc(t(r.label))}</span></a></li>`;
  }).join('');
  return `<div class="ap-drawer-scrim" data-drawer-scrim hidden></div><div id="ap-drawer" class="keep-dark ap-drawer" role="dialog" aria-modal="true" aria-label="${esc(t('app:menu'))}" hidden><div class="ap-drawer-in">
<div class="ap-drawer-top"><img src="${LOGO_DARK}" alt="BackComTrader" width="124" height="19" class="ap-drawer-logo"><button type="button" class="ap-drawer-x" data-drawer-close aria-label="${esc(t('common:close'))}">${icon('x')}</button></div>
<a href="${appUrl(lang, '/settings')}" class="ap-dprof">${avatar('is-44')}<span class="ap-dprof-txt"><span class="ap-dprof-row"><span class="ap-dprof-name" data-u-name>&nbsp;</span><span class="ap-dprof-tier" data-u-tierchip hidden></span></span><span class="ap-dprof-mail" data-u-email>&nbsp;</span></span>${icon('chevronRight', 'ap-dprof-chev')}</a>
<nav class="ap-dnav" aria-label="${esc(t('app:menu'))}"><ul class="ap-dlist">${items}</ul><p class="ap-dres">${esc(t('dashboard/navigation:menu.resources'))}</p><ul class="ap-dlist">${res}</ul></nav>
<div class="ap-dver" title="${esc(t('app:version_title'))}">App V2</div>
<div class="ap-dfoot"><div class="ap-dlang" role="group" aria-label="${esc(t('app:language'))}">${LANGS.map((c) => `<button type="button" data-lang="${c}" aria-pressed="${c === lang}" class="${c === lang ? 'is-on' : ''}"><img src="${FLAG(c)}" alt="" class="ap-flag is-16" width="16" height="16">${c.toUpperCase()}</button>`).join('')}</div>${themeBtn(t)}<a href="${appUrl(lang, '/logout')}" class="ap-dout" data-signout>${icon('logout')}${esc(t('dashboard/navigation:menu.sign_out'))}</a></div>
</div></div>`;
}

function splash(t) {
  return `<div class="ap-splash" data-splash aria-live="polite"><div class="ap-splash-in"><span class="ap-splash-mark"><img src="${LOGO_MARK}" alt="" width="64" height="64"><span class="ap-splash-dots"><i></i><i></i><i></i></span></span><p class="ap-splash-t">${esc(t('app:loading_tagline'))}</p><p class="ap-splash-s">${esc(t('app:loading'))}</p></div></div>`;
}

// Inline head script: theme ("theme" = source key, "bc-theme" = site key), skin switch (?skin=source|gold), sidebar
// collapse is in-memory only (source behaviour) so it is not restored here.
const HEAD_BOOT = `<script>(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}},s=function(k,v){try{localStorage.setItem(k,v)}catch(e){}};var t=g('theme')||g('bc-theme');t=t==='light'?'light':'dark';d.setAttribute('data-theme',t);var q=new URLSearchParams(location.search),k=q.get('skin');if(k==='source'||k==='gold')s('bct_skin',k);var sk=g('bct_skin')==='source'?'source':'gold';d.setAttribute('data-skin',sk);d.classList.add('ap-boot')})();</script>`;

// Import map: page modules import './shell.js' / '/assets/js/app/api.js' without the ?v= cache key while the page loads
// them with it. Without this map the browser would run two instances of shell.js (double click handlers, double polling).
function importMap() {
  let files = [];
  try { files = readdirSync(join(ROOT, 'assets', 'js', 'app')).filter((f) => f.endsWith('.js')); } catch (e) {}
  const imports = {};
  for (const f of files) imports['/assets/js/app/' + f] = '/assets/js/app/' + f + '?v=' + VERSION;
  return '<script type="importmap">' + JSON.stringify({ imports }) + '</script>';
}

function apiMeta() {
  return '<meta name="bct-api-base" content="">';
}

/** Shared document builder used by appPage and authPage. */
function doc(ctx, { lang, path, title, description = '', body, css = [], modules = [], i18n = [], bodyClass = '', head = '', publicPage = false }) {
  const url = appUrl(lang, path);
  const alternates = { en: appUrl('en', path), vi: appUrl('vi', path) };
  const namespaces = Array.from(new Set(['common', 'dashboard/navigation', ...i18n]));
  const boot = { lang, path, prefix: appUrl(lang, ''), alt: alternates, public: !!publicPage, v: VERSION };
  const mods = ['/assets/js/app/shell.js', ...modules].map((m) => `<script type="module" src="${m}?v=${VERSION}"></script>`).join('\n');
  const html = ctx.renderPage({
    lang, url, title, description, chrome: 'none', alternates,
    bodyClass: `ap ${bodyClass}`.trim(),
    css: ['/assets/css/app/app.css?v=' + VERSION, ...css.map((c) => c + (c.includes('?') ? '' : '?v=' + VERSION))],
    js: [],
    head: `${apiMeta()}\n${importMap()}\n<meta name="robots" content="noindex, nofollow">\n${HEAD_BOOT}\n${head}`,
    body: `${body}
<script type="application/json" id="ap-boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>
<script type="application/json" id="ap-i18n">${JSON.stringify(dict(lang, namespaces)).replace(/</g, '\\u003c')}</script>
<div id="bc-ck-root" data-lang="${lang}"></div>
${mods}`,
  });
  return { url, html };
}

/** Signed-in app page with the full shell (sidebar, header + ticker, mobile top bar, bottom tab bar, drawer). */
export function appPage(ctx, o) {
  const { lang, path, body, wrap = true } = o;
  const t = T(lang);
  const inner = wrap ? `<div class="ap-page">${body}</div>` : body;
  const shellHtml = `<a href="#main" class="ap-skip">${esc(t('app:skip'))}</a>${splash(t)}
<div class="ap-root" data-app-root>
<div class="ap-bg" aria-hidden="true"></div><div class="ap-bg-dim" aria-hidden="true"></div><div class="lg-ambient lg-grain ap-ambient" aria-hidden="true"></div>
${sidebar(lang, path, t)}
${header(lang, t)}
${mobileTop(lang, t)}
<main id="main" class="ap-main"><div class="ap-content dash-enter">${inner}</div></main>
${bottomBar(lang, path, t)}
${drawer(lang, path, t)}
</div>`;
  return doc(ctx, { ...o, body: shellHtml, bodyClass: `ap-app ${o.bodyClass || ''}` });
}

/** Public page (auth screens): no app chrome, no auth guard. Body is the full page content. */
export function authPage(ctx, o) {
  return doc(ctx, { ...o, publicPage: true, bodyClass: `ap-public ${o.bodyClass || ''}` });
}

// Build walker imports every .mjs under src/pages: this module renders no pages itself.
export default async () => [];
