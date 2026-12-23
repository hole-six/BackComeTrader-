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
import { brandText, PARTNER_GO, PARTNER_CODES, BRAND } from '../../config/brand.mjs';
import { kindSupported } from '../../config/brokers.mjs';
import { assetHref, aiChatTag } from '../../layout/layout.mjs';
import { appLangCodes, adminLangCodes, readCatalog, LANGS as REGISTRY, LANG_CODES, isRtl } from '../../config/app-langs.mjs';

const CRYPTO_ON = kindSupported('crypto');
const CRYPTO_STR = /\bcrypto|\bokx\b|bybit|binance|bitget|bingx|mexc|kucoin|gate\.io|bitunix|blofin|lbank|exchange uids?\b|uid sàn|\bhfm\b|hotforex|ic markets|ec ?markets|vt ?markets|ultima|tickmill|tmgm/i;

// Inside the app every standalone "Backcom" names the company or its product (the app, its balance, its team, its link
// and referral code), never the generic word for a rebate, so the app goes one step past the site-wide brandText
// heuristic (docs/DECISIONS.md brand wording rule). Lower-case domains (backcom.io) and handles (@BackcomOfficialBot)
// are not matched. APP_BRAND_KEEP lists keys that must keep the legacy word (the reserved-name rule quotes it).
const APP_BRAND_KEEP = new Set(['name:reserved', 'app:nav_backcom']);
// NO backcom.io anywhere (docs/DECISIONS.md, owner 2026-12-02): the source copy's own host and demo addresses become ours.
const noLegacy = (b) => b.replace(/demo@backcom\.io/gi, 'demo@example.com').replace(/\b(?:https?:\/\/)?app(?:-v2)?\.backcom\.io\b/gi, 'backcomtrader.vn/app').replace(/\b(?:https?:\/\/)?(?:www\.|go\.)?backcom\.io\b/gi, 'backcomtrader.vn');
export const appBrand = (s, key) => { const b = brandText(s); return APP_BRAND_KEEP.has(key) || typeof b !== 'string' ? b : noLegacy(b.replace(/\bBackcom\b(?!Trader)/g, 'BackComTrader')); };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const I18N_DIR = join(ROOT, 'docs', 'research', 'rea', 'app');

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The hand-written dictionaries below (SRC / EXTRA) exist for vi and en only.
const BASE_LANGS = ['en', 'vi'];
/** Every language that has real app pages: en, vi and each new language with src/data/<code>/app-ui.json. */
export const LANGS = appLangCodes();

// Building a NEW language reuses every page module unchanged: both() runs the module's builder with lang 'en' (so its
// own 'vi'/'en' tables and conditionals keep working, English being the fallback) while BUILD_LANG is set. T(), appUrl()
// and the shell then resolve 'en' to the language being built. vi / en are built exactly as before.
let BUILD_LANG = null;
const eff = (lang) => (lang === 'en' && BUILD_LANG ? BUILD_LANG : lang);
export const both = (fn) => LANGS.map((l) => {
  if (BASE_LANGS.includes(l)) return fn(l);
  BUILD_LANG = l;
  try { return fn('en'); } finally { BUILD_LANG = null; }
});
/** Async loop over every app language (for modules that build pages with await or a plain loop); same semantics as both(). */
export async function forLangs(fn) {
  for (const l of LANGS) {
    if (BASE_LANGS.includes(l)) { await fn(l); continue; }
    BUILD_LANG = l;
    try { await fn('en'); } finally { BUILD_LANG = null; }
  }
}
/** App URL: EN /app, VI /vi/app, any other language /<code>/app. */
const urlOf = (lang, path = '') => (lang === 'en' ? '/app' : `/${lang}/app`) + (path === '/' ? '' : path);
export const appUrl = (lang, path = '') => urlOf(eff(lang), path);
/** <html lang>-independent code of the language being rendered ('en' inside a new-language build is that language). */
export const activeLang = eff;
/** Catalogues of the new languages (flat "ns:key" -> text), read once per language. */
const OVERLAY = new Map();
const overlay = (lang) => {
  if (!OVERLAY.has(lang)) OVERLAY.set(lang, BASE_LANGS.includes(lang) ? {} : readCatalog(lang, 'app-ui'));
  return OVERLAY.get(lang);
};
export const VERSION = '3'; // '2' was served with a one-year immutable cache for ~2.5 h on 2026-12-03 (nginx ?v= rule, now ?h=): new URLs
// Trading-account signup links and codes exposed to the app via #ap-boot (boot.partners).
export const PARTNERS = Object.freeze({
  exness: { name: 'Exness', href: PARTNER_GO.exness.href, code: BRAND.referralCode, pending: false },
  xm: { name: 'XM', href: PARTNER_GO.xm.href, code: PARTNER_CODES.xm.code, pending: false },
  vantage: { name: 'Vantage', href: PARTNER_GO.vantage.href, code: PARTNER_CODES.vantage.code, pending: false },
});

// ---------------------------------------------------------------------------------------------------------------------
// i18n: the captured next-i18next stores (28 namespaces) + BackComTrader overrides/additions.
// ---------------------------------------------------------------------------------------------------------------------
const SRC = {};
for (const l of BASE_LANGS) {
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
    'app:hero_title_1': 'SAME TRADES,',
    'app:hero_title_2': 'LOWER COSTS',
    'app:hero_text': 'Receive rebates on eligible trades through your linked broker account.',
    'app:hero_partners': 'Partner of top exchanges',
    'app:hero_proof': 'Up to 100% rebate · 19 partners',
    'app:time_ago_now': 'just now',
    'app:banner_ref_1': 'Refer friends',
    'app:banner_ref_2': 'Earn up to $100 per referral',
    'app:banner_turbo_1': 'Exness Turbo',
    'app:banner_turbo_2': 'Up to 5% extra on trades held 5 minutes or less',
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
    'app:hero_title_1': 'SAME TRADES,',
    'app:hero_title_2': 'LOWER COSTS',
    'app:hero_text': 'Nhận hoàn phí cho giao dịch đủ điều kiện qua tài khoản sàn đã liên kết.',
    'app:hero_partners': 'Đối tác các sàn hàng đầu',
    'app:hero_proof': 'Hoàn phí tới 100% · 19 đối tác',
    'app:time_ago_now': 'vừa xong',
    'app:banner_ref_1': 'Giới thiệu bạn bè',
    'app:banner_ref_2': 'Nhận tới $100 mỗi lượt giới thiệu',
    'app:banner_turbo_1': 'Exness Turbo',
    'app:banner_turbo_2': 'Thêm tới 5% cho lệnh giữ từ 5 phút trở xuống',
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

// App v2 (owner 2026-12-02): grouped sidebar, forex-broker scope (docs/DECISIONS.md "Supported brokers": Exness, XM,
// Vantage only), bento dashboard, broker cards and next steps. Crypto-only strings of the source are no longer used.
const V2 = {
  en: {
    'app:sec_overview': 'Overview', 'app:sec_rebates': 'Rebates', 'app:sec_rewards': 'Rewards', 'app:sec_learn': 'Learn & tools', 'app:sec_account': 'Account',
    'app:nav_rebates': 'Broker Rebates', 'app:nav_tasks': 'Daily Tasks', 'app:nav_shop': 'Rewards Shop', 'app:nav_connect': 'Connect a broker',
    'app:side_title': 'Your brokers', 'app:side_text': 'Rebates on Exness, XM and Vantage, tracked in one place.', 'app:side_cta': 'Connect a broker',
    'app:menu_profile': 'Profile', 'app:menu_security': 'Security', 'app:menu_support': 'Support', 'app:menu_wallets': 'Withdrawal wallets',
    'app:menu_legacy_admin': 'This legacy account opens the customer app. To open the admin panel, sign out and sign in with the configured admin email.',
    'app:menu_home': 'Home', 'app:menu_chart': 'Chart', 'app:menu_admin': 'Admin panel',
    'app:bn_home': 'Home', 'app:bn_overview': 'Overview', 'app:bn_more': 'More', 'app:bn_rebates': 'Rebates', 'app:bn_connect': 'Connect', 'app:nav_connect_broker': 'Link broker account', 'app:bn_history': 'History', 'app:bn_rewards': 'Rewards',
    'app:nav_announcements': 'Announcements', 'app:nav_live_support': 'Online support',
    'app:hero_proof': 'Rebates on Exness · XM · Vantage', 'dashboard/tools:categories.sentiment': 'Sentiment', 'dashboard/support:create.subject_ph': 'e.g. My Exness rebate for last week is missing', 'dashboard/settings:nav.wallets_desc': 'Whitelisted USDT wallets', 'dashboard/transactions:wd.subtitle': 'Send your rebates in USDT to a whitelisted wallet you own', 'dashboard/transactions:v2.search': 'Search ID, broker, account, amount', 'dashboard/exchanges/connect:v2.search': 'Search brokers…', 'app:hero_partners': 'Supported brokers',
    'app:hero_text': 'Receive rebates on eligible trades through your linked broker account.',
    'app:brk_title': 'Your brokers', 'app:brk_sub': 'Exness, XM and Vantage: status, rebates and quick actions', 'app:brk_connected': 'Connected', 'app:brk_pending': 'Pending review',
    'app:brk_rejected': 'Rejected', 'app:brk_none': 'Not connected', 'app:brk_earned': 'Rebates earned', 'app:brk_lots': 'Lots traded', 'app:brk_accounts': '{{n}} account(s)',
    'app:brk_view': 'View rebates', 'app:brk_connect': 'Connect', 'app:brk_open': 'Open account', 'app:brk_code': 'Partner code', 'app:brk_turbo': 'Exness Turbo',
    'app:brk_copy': 'Copy partner code', 'app:brk_copied': 'Partner code copied', 'app:brk_pending_owner': 'Official site (partner link coming soon)',
    'app:ns_title': 'Next steps', 'app:ns_sub': 'Finish these to get the most out of your rebates', 'app:ns_done': 'All set: you are earning rebates on every trade.',
    'app:ns_verify': 'Verify your email', 'app:ns_verify_d': 'Needed for security alerts.',
    'app:ns_connect': 'Connect your first broker', 'app:ns_connect_d': 'Exness, XM or Vantage: rebates start with your next trade.',
    'app:ns_more': 'Connect another broker', 'app:ns_more_d': '{{n}} of 3 supported brokers connected.',
    'app:ns_telegram': 'Link Telegram', 'app:ns_telegram_d': 'One-tap login and instant rebate alerts.',
    'app:ns_wallet': 'Add a USDT payout wallet', 'app:ns_wallet_d': 'TRC20 or BEP20 address for withdrawals.',
    'app:ns_2fa': 'Turn on two-factor authentication', 'app:ns_2fa_d': 'Protect your account with an authenticator app.',
    'app:ns_refer': 'Invite a friend', 'app:ns_refer_d': 'Earn USDT on your friends’ trading volume.',
    'app:kpi_lots': 'Lots Traded', 'app:kpi_lots_hint': 'Across Exness, XM and Vantage', 'app:kpi_accounts_hint': '{{n}} of 3 brokers connected',
    'app:qa_connect': 'Connect broker', 'app:qa_turbo': 'Exness Turbo',
    'app:acc_title': 'Accounts', 'app:fy_title': 'For you', 'app:retry': 'Try again', 'app:load_error': 'We could not load this section.',
    'app:empty_activity_d': 'Rebates and rewards will appear here.', 'app:chart_legend': 'By broker',
    'app:balance_sub': 'Available to withdraw', 'app:support_title': 'Need help?', 'app:support_text': 'Telegram, Zalo or email: we answer every day.',
    'app:ex_change_title': 'Already have an Exness account? Change your partner', 'app:ex_change_1': 'Open Exness live chat (Personal Area → Support) and ask to "Change partner".',
    'app:ex_change_2': 'When the form asks for the partner link, paste {{link}} (partner code {{code}}).', 'app:ex_change_3': 'Wait for the confirmation email from Exness, then connect the account here with the same email.',
    'app:ex_change_alt': 'Or open a new Exness account through the link above.',
    'app:pending_owner_note': 'Our {{exchange}} partner link is coming soon. Until then the button opens the official {{exchange}} website; contact support to link an account.',
    'app:wd_usdt_hint': 'Withdrawals are paid in USDT to a wallet you own and have verified (TRC20 or BEP20).',
    'app:wallet_note': 'Add a USDT wallet you own (TRON TRC20 or BSC BEP20). After adding it, record a short video to verify it: you can withdraw to it once it is approved.',
    'dashboard:home.chart.subtitle': 'Rebates from Exness, XM and Vantage, by month',
    'dashboard:home.chart.empty_hint': 'Connect Exness, XM or Vantage and trade to start earning rebates.',
    'dashboard:home.accounts.view_forex': 'All broker rebates',
    'dashboard/navigation:referral': 'Referral Rewards',
    'dashboard/referral:v2.title': 'Customer Referral Rewards',
    'dashboard/referral:v2.subtitle': 'Customers with recorded trading volume can refer friends. Rewards are based on the eligible volume traded by the friends you refer.',
    'dashboard/referral:v2.step1_d': 'Send it to friends who trade forex.',
    'dashboard/referral:v2.step2_d': 'They register with your code and connect Exness, XM or Vantage.',
    'dashboard/referral:v2.step3_d': 'The rate is {{rate}} USDT per 1M USD of eligible volume. The reward follows the recorded volume and your programme limits.',
    'dashboard/referral:v2.eligible': 'Eligible brokers', 'dashboard/referral:v2.kpi_volume_hint': 'On Exness, XM and Vantage',
    'dashboard/referral:v2.below_min': 'Rewards start at {{min}} USD volume', 'dashboard/referral:v2.claim_none': 'No new rewards available yet.',
    'dashboard/referral:v2.empty_desc': 'Share your code. Rewards start once they reach {{min}} USD of volume.',
    'dashboard/referral:faq.a1': 'Share your referral code with friends. When they sign up and trade on Exness, XM or Vantage, you earn rewards based on their trading volume.',
    'dashboard/referral:faq.a3': 'Eligible brokers: Exness, XM and Vantage.', 'dashboard/referral:faq.q3': 'Which brokers are eligible?',
    'dashboard/referral:rule_3': 'Earn 10 USDT for every 1M USD trading volume on Exness, XM or Vantage', 'dashboard/referral:rule_5': 'Eligible brokers: Exness, XM, Vantage',
    'dashboard/tasks:v2.cta_connect': 'Connect broker', 'dashboard/tasks:v2.r_first': 'Needs an approved broker account with trading volume.',
    'dashboard/tasks:v2.r_need_ex': 'Needs {{need}} approved brokers with volume. You have {{have}}.', 'dashboard/tasks:v2.vol_not_connected': 'No approved account on this broker yet.',
  },
  vi: {
    'app:sec_overview': 'Tổng quan', 'app:sec_rebates': 'Hoàn phí', 'app:sec_rewards': 'Phần thưởng', 'app:sec_learn': 'Học & công cụ', 'app:sec_account': 'Tài khoản',
    'app:nav_rebates': 'Hoàn Phí Sàn', 'app:nav_tasks': 'Nhiệm Vụ', 'app:nav_shop': 'Đổi Thưởng', 'app:nav_connect': 'Kết nối sàn',
    'app:side_title': 'Sàn của bạn', 'app:side_text': 'Hoàn phí Exness, XM và Vantage, theo dõi tại một nơi.', 'app:side_cta': 'Kết nối sàn',
    'app:menu_profile': 'Hồ sơ', 'app:menu_security': 'Bảo mật', 'app:menu_support': 'Hỗ trợ', 'app:menu_wallets': 'Ví rút tiền',
    'app:menu_legacy_admin': 'Đây là tài khoản cũ dùng để vào app khách hàng. Để vào trang quản trị, hãy đăng xuất và đăng nhập bằng email quản trị đã cấu hình.',
    'app:menu_home': 'Trang chủ', 'app:menu_chart': 'Biểu đồ', 'app:menu_admin': 'Trang quản trị',
    'app:bn_home': 'Trang chủ', 'app:bn_overview': 'Tổng quan', 'app:bn_more': 'Thêm', 'app:bn_rebates': 'Hoàn phí', 'app:bn_connect': 'Kết nối', 'app:nav_connect_broker': 'Kết nối tài khoản sàn', 'app:bn_history': 'Lịch sử', 'app:bn_rewards': 'Thưởng',
    'app:nav_announcements': 'Thông báo tổng', 'app:nav_live_support': 'Hỗ trợ trực tuyến',
    'app:hero_proof': 'Hoàn phí Exness · XM · Vantage', 'dashboard/tools:categories.sentiment': 'Tâm lý thị trường', 'dashboard/support:create.subject_ph': 'Ví dụ: Thiếu hoàn phí Exness tuần trước', 'dashboard/settings:nav.wallets_desc': 'Ví USDT đã whitelist', 'dashboard/transactions:wd.subtitle': 'Chuyển hoàn phí bằng USDT về ví whitelist của chính bạn', 'dashboard/transactions:v2.search': 'Tìm mã, sàn, tài khoản, số tiền', 'dashboard/exchanges/connect:v2.search': 'Tìm sàn…', 'app:hero_partners': 'Sàn được hỗ trợ',
    'app:hero_text': 'Nhận hoàn phí cho giao dịch đủ điều kiện qua tài khoản sàn đã liên kết.',
    'app:brk_title': 'Sàn của bạn', 'app:brk_sub': 'Exness, XM và Vantage: trạng thái, hoàn phí và thao tác nhanh', 'app:brk_connected': 'Đã kết nối', 'app:brk_pending': 'Đang duyệt',
    'app:brk_rejected': 'Bị từ chối', 'app:brk_none': 'Chưa kết nối', 'app:brk_earned': 'Đã hoàn', 'app:brk_lots': 'Số lot', 'app:brk_accounts': '{{n}} tài khoản',
    'app:brk_view': 'Xem hoàn phí', 'app:brk_connect': 'Kết nối', 'app:brk_open': 'Mở tài khoản', 'app:brk_code': 'Mã đối tác', 'app:brk_turbo': 'Exness Turbo',
    'app:brk_copy': 'Sao chép mã đối tác', 'app:brk_copied': 'Đã sao chép mã đối tác', 'app:brk_pending_owner': 'Trang chính thức (link đối tác sắp có)',
    'app:ns_title': 'Bước tiếp theo', 'app:ns_sub': 'Hoàn tất để nhận hoàn phí tốt nhất', 'app:ns_done': 'Đã xong: bạn đang nhận hoàn phí trên mọi lệnh.',
    'app:ns_verify': 'Xác minh email', 'app:ns_verify_d': 'Cần để nhận cảnh báo bảo mật.',
    'app:ns_connect': 'Kết nối sàn đầu tiên', 'app:ns_connect_d': 'Exness, XM hoặc Vantage: hoàn phí bắt đầu từ lệnh tiếp theo.',
    'app:ns_more': 'Kết nối thêm sàn', 'app:ns_more_d': 'Đã kết nối {{n}}/3 sàn được hỗ trợ.',
    'app:ns_telegram': 'Liên kết Telegram', 'app:ns_telegram_d': 'Đăng nhập một chạm và nhận thông báo hoàn phí ngay.',
    'app:ns_wallet': 'Thêm ví nhận USDT', 'app:ns_wallet_d': 'Địa chỉ TRC20 hoặc BEP20 để rút tiền.',
    'app:ns_2fa': 'Bật xác thực hai lớp', 'app:ns_2fa_d': 'Bảo vệ tài khoản bằng ứng dụng xác thực.',
    'app:ns_refer': 'Mời bạn bè', 'app:ns_refer_d': 'Nhận USDT theo khối lượng giao dịch của bạn bè.',
    'app:kpi_lots': 'Số Lot Đã Giao Dịch', 'app:kpi_lots_hint': 'Tổng Exness, XM và Vantage', 'app:kpi_accounts_hint': 'Đã kết nối {{n}}/3 sàn',
    'app:qa_connect': 'Kết nối sàn', 'app:qa_turbo': 'Exness Turbo',
    'app:acc_title': 'Tài khoản', 'app:fy_title': 'Dành cho bạn', 'app:retry': 'Thử lại', 'app:load_error': 'Không tải được mục này.',
    'app:empty_activity_d': 'Hoàn phí và phần thưởng sẽ hiện ở đây.', 'app:chart_legend': 'Theo sàn',
    'app:balance_sub': 'Có thể rút', 'app:support_title': 'Cần hỗ trợ?', 'app:support_text': 'Telegram, Zalo hoặc email: chúng tôi trả lời mỗi ngày.',
    'app:ex_change_title': 'Đã có tài khoản Exness? Đổi đối tác', 'app:ex_change_1': 'Mở live chat Exness (Khu vực cá nhân → Hỗ trợ) và yêu cầu "Đổi đối tác".',
    'app:ex_change_2': 'Khi biểu mẫu hỏi link đối tác, dán {{link}} (mã đối tác {{code}}).', 'app:ex_change_3': 'Chờ Exness xác nhận qua email, rồi quay lại đây kết nối tài khoản bằng chính email đó.',
    'app:ex_change_alt': 'Hoặc mở tài khoản Exness mới qua link ở trên.',
    'app:pending_owner_note': 'Link đối tác {{exchange}} của chúng tôi sắp có. Trong lúc chờ, nút sẽ mở trang chính thức của {{exchange}}; liên hệ hỗ trợ để liên kết tài khoản.',
    'app:wd_usdt_hint': 'Rút tiền bằng USDT về ví của chính bạn đã được xác minh (TRC20 hoặc BEP20).',
    'app:wallet_note': 'Thêm ví USDT của chính bạn (TRON TRC20 hoặc BSC BEP20). Sau khi thêm, quay một video ngắn để xác minh: bạn rút được về ví này khi ví được duyệt.',
    'dashboard:home.chart.subtitle': 'Hoàn phí từ Exness, XM và Vantage theo tháng',
    'dashboard:home.chart.empty_hint': 'Kết nối Exness, XM hoặc Vantage và giao dịch để bắt đầu nhận hoàn phí.',
    'dashboard:home.accounts.view_forex': 'Xem hoàn phí sàn',
    'dashboard/navigation:referral': 'Thưởng giới thiệu',
    'dashboard/referral:v2.title': 'Thưởng Giới Thiệu Khách Hàng',
    'dashboard/referral:v2.subtitle': 'Khách hàng đã giao dịch có thể mời bạn bè và nhận thưởng theo khối lượng giao dịch đủ điều kiện của người được giới thiệu.',
    'dashboard/referral:v2.step1_d': 'Gửi cho bạn bè đang giao dịch forex.',
    'dashboard/referral:v2.step2_d': 'Bạn bè đăng ký bằng mã của bạn và kết nối Exness, XM hoặc Vantage.',
    'dashboard/referral:v2.step3_d': 'Tỷ lệ thưởng là {{rate}} USDT trên mỗi 1M USD khối lượng đủ điều kiện, tính theo khối lượng ghi nhận và giới hạn của chương trình.',
    'dashboard/referral:v2.eligible': 'Sàn áp dụng', 'dashboard/referral:v2.kpi_volume_hint': 'Trên Exness, XM và Vantage',
    'dashboard/referral:v2.below_min': 'Thưởng bắt đầu từ {{min}} USD khối lượng', 'dashboard/referral:v2.claim_none': 'Chưa có thưởng mới.',
    'dashboard/referral:v2.empty_desc': 'Chia sẻ mã của bạn. Thưởng bắt đầu khi bạn bè đạt {{min}} USD khối lượng.',
    'dashboard/referral:faq.a1': 'Chia sẻ mã giới thiệu với bạn bè. Khi họ đăng ký và giao dịch trên Exness, XM hoặc Vantage, bạn nhận thưởng theo khối lượng giao dịch của họ.',
    'dashboard/referral:faq.a3': 'Sàn áp dụng: Exness, XM và Vantage.', 'dashboard/referral:faq.q3': 'Sàn nào được áp dụng?',
    'dashboard/referral:rule_3': 'Nhận 10 USDT cho mỗi 1M USD khối lượng trên Exness, XM hoặc Vantage', 'dashboard/referral:rule_5': 'Sàn áp dụng: Exness, XM, Vantage',
    'dashboard/tasks:v2.cta_connect': 'Kết nối sàn', 'dashboard/tasks:v2.r_first': 'Cần một tài khoản sàn đã duyệt có khối lượng giao dịch.',
    'dashboard/tasks:v2.r_need_ex': 'Cần {{need}} sàn đã duyệt có khối lượng. Bạn đang có {{have}}.', 'dashboard/tasks:v2.vol_not_connected': 'Chưa có tài khoản được duyệt trên sàn này.',
  },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], V2[l]);
// Featured sidebar items (owner 2026-12-03): five gold entries right under Overview, then Blog and the library.
const NAVX = {
  en: { 'app:nav_backcom': 'Backcom', 'app:nav_chart': 'Chart', 'app:nav_signal': 'Signal', 'app:nav_botea': 'Bot EA', 'app:nav_ind': 'Indicators',
    'app:nav_blog': 'Blog', 'app:nav_library': 'Library', 'app:nav_guides': 'Guides', 'app:sec_featured': 'Featured', 'app:nav_loading': 'Loading page…',
    'app:grp_toggle': 'Show or hide', 'app:nav_ind_mt4': 'Download MT4', 'app:nav_ind_mt5': 'Download MT5', 'app:nav_ea_free': 'Free EA', 'app:nav_vps': 'VPS rental', 'app:nav_fund': 'Funded trading', 'app:nav_partner_training': 'Partner training' },
  vi: { 'app:nav_backcom': 'Backcom', 'app:nav_chart': 'Biểu đồ', 'app:nav_signal': 'Signal', 'app:nav_botea': 'Bot EA', 'app:nav_ind': 'Chỉ báo',
    'app:nav_blog': 'Blog', 'app:nav_library': 'Tài liệu', 'app:nav_guides': 'Hướng dẫn', 'app:sec_featured': 'Nổi bật', 'app:nav_loading': 'Đang tải trang…',
    'app:grp_toggle': 'Mở hoặc thu gọn', 'app:nav_ind_mt4': 'Tải Metatrader 4', 'app:nav_ind_mt5': 'Tải Metatrader 5', 'app:nav_ea_free': 'Tặng EA', 'app:nav_vps': 'Thuê VPS', 'app:nav_fund': 'Trade quỹ', 'app:nav_partner_training': 'Đào tạo đối tác' },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], NAVX[l]);
// App audit 2026-12-03 (docs/research/rea/app/AUDIT-2026-12-03.md): check-in day boundary from the API, admin tasks list,
// events page.
const AUDIT = {
  en: { 'dashboard/tasks:v2.checkin_hint_at': 'A new day starts at {{time}} your time. Missing a day restarts from day 1.', 'dashboard/tasks:v2.other_title': 'More tasks',
    'app:events_title': 'Events', 'app:events_sub': 'BackComTrader campaigns and broker promotions running now and coming up.', 'app:events_all': 'All', 'app:events_empty': 'No events right now. New campaigns will show up here.',
    'app:events_failed': 'Could not load events. Please try again.', 'app:events_view_all': 'All events', 'app:events_ongoing': 'Ongoing', 'app:events_upcoming': 'Upcoming', 'app:events_ended': 'Ended',
    'app:turbo_waiting': 'Your Exness account is connected. BackComTrader reconciles Exness Turbo once a month from Exness order reports; the trades and bonus of this period show up here after that, and the bonus is paid to your wallet by day {{day}} of the next month.' },
  vi: { 'dashboard/tasks:v2.checkin_hint_at': 'Ngày mới bắt đầu lúc {{time}} (giờ của bạn). Bỏ lỡ một ngày sẽ tính lại từ ngày 1.', 'dashboard/tasks:v2.other_title': 'Nhiệm vụ khác',
    'app:events_title': 'Tổng Hợp Sự Kiện', 'app:events_sub': 'Chương trình của BackComTrader và khuyến mãi của sàn đang và sắp diễn ra.', 'app:events_all': 'Tất cả', 'app:events_empty': 'Hiện chưa có sự kiện nào. Chương trình mới sẽ hiện ở đây.',
    'app:events_failed': 'Không tải được sự kiện. Vui lòng thử lại.', 'app:events_view_all': 'Tất cả sự kiện', 'app:events_ongoing': 'Đang diễn ra', 'app:events_upcoming': 'Sắp diễn ra', 'app:events_ended': 'Đã kết thúc',
    'app:turbo_waiting': 'Tài khoản Exness của bạn đã được kết nối. BackComTrader đối soát Exness Turbo mỗi tháng từ báo cáo lệnh của Exness; lệnh và thưởng của kỳ này sẽ hiện ở đây sau khi đối soát, thưởng trả vào ví trước ngày {{day}} tháng sau.' },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], AUDIT[l]);
// Language selector (Settings > Profile). The app language is the URL prefix; the choice is also saved on the account.
const LANGSTR = {
  en: {
    'dashboard/settings:language.title': 'Language',
    'dashboard/settings:language.description': 'Choose the language of the app. It is also used for your e-mails and notifications. Languages without a translated app yet open in English.',
    'dashboard/settings:language.label': 'App language',
    'dashboard/settings:language.fallback': 'English',
  },
  vi: {
    'dashboard/settings:language.title': 'Ngôn ngữ',
    'dashboard/settings:language.description': 'Chọn ngôn ngữ của ứng dụng. Ngôn ngữ này cũng được dùng cho email và thông báo của bạn. Ngôn ngữ chưa có bản dịch ứng dụng sẽ mở bằng tiếng Anh.',
    'dashboard/settings:language.label': 'Ngôn ngữ ứng dụng',
    'dashboard/settings:language.fallback': 'Tiếng Anh',
  },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], LANGSTR[l]);
// Withdrawal-wallet strings the captured store lacks (the page showed raw keys): owner-neutral copy, USDT wallets only.
const WL = {"en":{"title":"Withdrawal Wallets","description":"USDT wallets you own that withdrawals can be sent to.","addresses.title":"Your wallets","addresses.no_addresses":"No wallets yet. Add a USDT wallet below.","addresses.unknown":"Unknown network","addresses.unnamed_address":"Unnamed wallet","add_addresses.title":"Add a wallet","add_addresses.network":"Network","add_addresses.address":"Wallet address","add_addresses.address_placeholder":"Paste your USDT address","add_addresses.label":"Label","add_addresses.address_required":"Please enter a wallet address","add_addresses.label_max":"Label must be 100 characters or fewer","errors.delete_failed":"Could not remove the wallet. Please try again.","errors.email_not_verified":"Verify your email before adding a wallet.","errors.failed_to_send_otp":"Could not send the code. Please try again.","errors.otp_invalid":"Enter the 6-digit code from your email.","errors.verify_failed":"Verification failed. Please try again.","otp_sent":"We sent a 6-digit code to your email.","success":"Wallet added."},"vi":{"title":"Ví Rút Tiền","description":"Các ví USDT của chính bạn mà tiền rút có thể chuyển tới.","addresses.title":"Ví của bạn","addresses.no_addresses":"Chưa có ví nào. Thêm ví USDT ở bên dưới.","addresses.unknown":"Mạng không xác định","addresses.unnamed_address":"Ví chưa đặt tên","add_addresses.title":"Thêm ví","add_addresses.network":"Mạng","add_addresses.address":"Địa chỉ ví","add_addresses.address_placeholder":"Dán địa chỉ USDT của bạn","add_addresses.label":"Nhãn","add_addresses.address_required":"Vui lòng nhập địa chỉ ví","add_addresses.label_max":"Nhãn tối đa 100 ký tự","errors.delete_failed":"Không xoá được ví. Vui lòng thử lại.","errors.email_not_verified":"Hãy xác minh email trước khi thêm ví.","errors.failed_to_send_otp":"Không gửi được mã. Vui lòng thử lại.","errors.otp_invalid":"Nhập mã 6 số trong email của bạn.","errors.verify_failed":"Xác minh thất bại. Vui lòng thử lại.","otp_sent":"Chúng tôi đã gửi mã 6 số tới email của bạn.","success":"Đã thêm ví."}};
for (const l of BASE_LANGS) for (const [k, v] of Object.entries(WL[l])) EXTRA[l]['dashboard/settings:whitelist.' + k] = v;
// Settings > Security > Signed-in devices (GET/DELETE /api/auth/sessions, POST /api/auth/sessions/revoke-all).
const SESS = {
  en: {
    title: 'Signed-in devices', description: 'Browsers and devices that are signed in to your account. Sign out any device you do not recognise.',
    current: 'This device', active_now: 'Active now', last_used: 'Active {{time}}', signed_in: 'Signed in {{date}}', temporary: 'Until browser closes',
    unknown_device: 'Unknown device', revoke: 'Sign out device', revoke_here: 'Sign out here', revoke_all: 'Sign out all other devices',
    confirm_one_title: 'Sign out this device?', confirm_one_text: '{{device}} will need to sign in again.',
    confirm_current_title: 'Sign out on this device?', confirm_current_text: 'You will be signed out here right away and taken to the sign-in page.',
    confirm_all_title: 'Sign out all other devices?', confirm_all_text: 'Every other browser and device will need to sign in again. You stay signed in here.',
    include_current: 'Also sign out this device', confirm: 'Sign out',
    revoked: 'Device signed out', revoked_all: 'Signed out {{n}} device(s)', none_other: 'No other devices are signed in.',
    empty: 'No signed-in devices to show.', unavailable: 'The device list is not available right now. Please try again later.',
    failed: 'Could not sign out the device. Please try again.', retry: 'Try again',
  },
  vi: {
    title: 'Thiết bị đã đăng nhập', description: 'Các trình duyệt và thiết bị đang đăng nhập vào tài khoản của bạn. Hãy đăng xuất thiết bị bạn không nhận ra.',
    current: 'Thiết bị này', active_now: 'Đang hoạt động', last_used: 'Hoạt động {{time}}', signed_in: 'Đăng nhập lúc {{date}}', temporary: 'Đến khi đóng trình duyệt',
    unknown_device: 'Thiết bị không xác định', revoke: 'Đăng xuất thiết bị', revoke_here: 'Đăng xuất tại đây', revoke_all: 'Đăng xuất tất cả thiết bị khác',
    confirm_one_title: 'Đăng xuất thiết bị này?', confirm_one_text: '{{device}} sẽ phải đăng nhập lại.',
    confirm_current_title: 'Đăng xuất trên thiết bị này?', confirm_current_text: 'Bạn sẽ bị đăng xuất ngay tại đây và chuyển tới trang đăng nhập.',
    confirm_all_title: 'Đăng xuất tất cả thiết bị khác?', confirm_all_text: 'Mọi trình duyệt và thiết bị khác sẽ phải đăng nhập lại. Bạn vẫn giữ đăng nhập trên thiết bị này.',
    include_current: 'Đăng xuất cả thiết bị này', confirm: 'Đăng xuất',
    revoked: 'Đã đăng xuất thiết bị', revoked_all: 'Đã đăng xuất {{n}} thiết bị', none_other: 'Không có thiết bị nào khác đang đăng nhập.',
    empty: 'Chưa có thiết bị nào để hiển thị.', unavailable: 'Hiện chưa xem được danh sách thiết bị. Vui lòng thử lại sau.',
    failed: 'Không đăng xuất được thiết bị. Vui lòng thử lại.', retry: 'Thử lại',
  },
};
for (const l of BASE_LANGS) for (const [k, v] of Object.entries(SESS[l])) EXTRA[l]['dashboard/settings:tabs.security.sessions.' + k] = v;

// Telegram (our bot, server/lib/telegram-bot.mjs): link with t.me/<bot>?start=<token>, no Mini App and no Telegram login,
// so the source's "Mini App" / "one-tap login" copy is replaced. docs/research/rea/telegram-bot/LEDGER.md (TG-3, TG-23).
const TG = {
  en: {
    'common:telegram_link.description': 'Get rebate and account updates on Telegram, and look up your rebates with one command.',
    'common:telegram_link.quick_login': 'Instant rebate alerts', 'common:telegram_link.benefit_1': 'Broker account approvals and support replies',
    'common:telegram_link.benefit_2': '/rebates and /ref right in the chat', 'common:telegram_link.link_button': 'Link now',
    'dashboard/settings:nav.telegram_desc': 'Link Telegram to get notifications from the BackComTrader bot',
    'dashboard/settings:tabs.notifications.telegram.description': 'Link Telegram to get rebate and account notifications from the BackComTrader bot.',
    'dashboard/settings:modals.telegram.title': 'Link Telegram', 'dashboard/settings:modals.telegram.heading': 'Open the bot to finish',
    'dashboard/settings:modals.telegram.description': 'Tap the button to open the BackComTrader bot in Telegram, then tap Start. The link code works once, for 10 minutes.',
    'dashboard/settings:modals.telegram.link': 'Open Telegram', 'dashboard/settings:modals.telegram.waiting': 'Waiting for Telegram… this page updates by itself.',
    'dashboard/settings:modals.telegram.expired': 'The link code expired. Close this window and tap "Link Telegram" again.',
    'dashboard/settings:tg.benefits': 'Benefits of linking:', 'dashboard/settings:tg.b1': 'Instant rebate alerts',
    'dashboard/settings:tg.b2': 'Broker account approvals and support replies', 'dashboard/settings:tg.b3': 'Rebates and referral stats with /rebates, /ref',
    'dashboard/settings:tg.not_configured': 'The BackComTrader Telegram bot is being set up. Please check back soon.',
    'dashboard/settings:tg.prefs': 'Notifications on Telegram', 'dashboard/settings:tg.saved': 'Saved',
    'dashboard/settings:tg.blocked': 'Telegram reports that the bot is blocked. Open the bot and tap Start (or /start) to receive notifications again.',
    'dashboard/settings:tg.open_bot': 'Open the bot', 'dashboard/settings:tg.cat.rebate': 'Rebates credited',
    'dashboard/settings:tg.cat.withdraw': 'Withdrawal status', 'dashboard/settings:tg.cat.account': 'Broker account reviews',
    'dashboard/settings:tg.cat.ticket': 'Support replies', 'dashboard/settings:tg.cat.reward': 'Rewards', 'dashboard/settings:tg.cat.announcement': 'News and announcements',
    'dashboard/settings:tg.cat.signal': 'Chart signals (LONG / SHORT)',
    'app:ns_telegram_d': 'Instant rebate alerts on Telegram.',
  },
  vi: {
    'common:telegram_link.description': 'Nhận thông báo hoàn phí và tài khoản ngay trên Telegram, xem hoàn phí chỉ bằng một lệnh.',
    'common:telegram_link.quick_login': 'Báo hoàn phí tức thì', 'common:telegram_link.benefit_1': 'Báo duyệt tài khoản sàn và phản hồi hỗ trợ',
    'common:telegram_link.benefit_2': 'Lệnh /rebates, /ref ngay trong chat', 'common:telegram_link.link_button': 'Liên kết ngay',
    'dashboard/settings:nav.telegram_desc': 'Liên kết Telegram để nhận thông báo từ bot BackComTrader',
    'dashboard/settings:tabs.notifications.telegram.description': 'Liên kết Telegram để nhận thông báo hoàn phí và tài khoản từ bot BackComTrader.',
    'dashboard/settings:modals.telegram.title': 'Liên kết Telegram', 'dashboard/settings:modals.telegram.heading': 'Mở bot để hoàn tất',
    'dashboard/settings:modals.telegram.description': 'Bấm nút bên dưới để mở bot BackComTrader trong Telegram, rồi bấm Start. Mã liên kết dùng một lần trong 10 phút.',
    'dashboard/settings:modals.telegram.link': 'Mở Telegram', 'dashboard/settings:modals.telegram.waiting': 'Đang chờ Telegram… trang sẽ tự cập nhật.',
    'dashboard/settings:modals.telegram.expired': 'Mã liên kết đã hết hạn. Đóng cửa sổ này và bấm "Liên kết Telegram" lần nữa.',
    'dashboard/settings:tabs.notifications.telegram.status.connect': 'Liên kết Telegram', 'dashboard/settings:tabs.notifications.telegram.status.disconnect': 'Hủy liên kết',
    'dashboard/settings:tabs.notifications.telegram.disconnect.confirm.button': 'Hủy liên kết', 'dashboard/settings:tabs.notifications.telegram.disconnect.confirm.title': 'Hủy liên kết Telegram?',
    'dashboard/settings:tabs.notifications.telegram.toast.disconnected': 'Đã hủy liên kết Telegram',
    'dashboard/settings:tg.benefits': 'Lợi ích khi liên kết:', 'dashboard/settings:tg.b1': 'Báo hoàn phí tức thì',
    'dashboard/settings:tg.b2': 'Báo duyệt tài khoản sàn và phản hồi hỗ trợ', 'dashboard/settings:tg.b3': 'Xem hoàn phí, giới thiệu bằng /rebates, /ref',
    'dashboard/settings:tg.not_configured': 'Bot Telegram BackComTrader đang được thiết lập. Vui lòng quay lại sau.',
    'dashboard/settings:tg.prefs': 'Thông báo qua Telegram', 'dashboard/settings:tg.saved': 'Đã lưu',
    'dashboard/settings:tg.blocked': 'Telegram báo bot đang bị chặn. Mở bot và bấm Start (hoặc /start) để nhận thông báo lại.',
    'dashboard/settings:tg.open_bot': 'Mở bot', 'dashboard/settings:tg.cat.rebate': 'Hoàn phí được cộng',
    'dashboard/settings:tg.cat.withdraw': 'Trạng thái rút tiền', 'dashboard/settings:tg.cat.account': 'Duyệt tài khoản sàn',
    'dashboard/settings:tg.cat.ticket': 'Phản hồi hỗ trợ', 'dashboard/settings:tg.cat.reward': 'Đổi thưởng', 'dashboard/settings:tg.cat.announcement': 'Tin tức và thông báo chung',
    'dashboard/settings:tg.cat.signal': 'Tín hiệu Chart (LONG / SHORT)',
    'app:ns_telegram_d': 'Nhận báo hoàn phí tức thì qua Telegram.',
  },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], TG[l]);
// E-mail topics (server/mail): the weekly report became a monthly one; activity reminders were widened.
const EMAILCAT = {
  en: {
    'dashboard/settings:emails.categories.monthly_report.title': 'Monthly Rebate Report',
    'dashboard/settings:emails.categories.monthly_report.description': "On the 1st: last month's rebates by broker and referrals.",
    'dashboard/settings:emails.categories.activity.description': 'First rebate, accounts awaiting approval, tips when no rebate yet, referrals.',
  },
  vi: {
    'dashboard/settings:emails.categories.monthly_report.title': 'Báo Cáo Hoàn Phí Hằng Tháng',
    'dashboard/settings:emails.categories.monthly_report.description': 'Ngày 1 mỗi tháng: hoàn phí tháng trước theo từng sàn và giới thiệu.',
    'dashboard/settings:emails.categories.activity.description': 'Hoàn phí đầu tiên, tài khoản đang chờ duyệt, mẹo khi chưa có hoàn phí, giới thiệu bạn bè.',
  },
};
for (const l of BASE_LANGS) Object.assign(EXTRA[l], EMAILCAT[l]);

function lookup(lang, key) {
  if (!BASE_LANGS.includes(lang)) { const o = overlay(lang)[key]; return typeof o === 'string' && o ? o : undefined; } // new language: its catalogue only (T falls back to en)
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
    const L = eff(lang);
    globalThis.__APP_I18N_USED?.add(key); // scripts/i18n-export-app.mjs: which strings a build really shows
    let s = lookup(L, key);
    if (s === undefined) s = lookup('en', key);
    if (s === undefined) return key;
    return appBrand(interp(s, vars), key);
  };
}

/** Flat dictionary of whole namespaces (and EXTRA keys) for the client runtime. A new language = the English dictionary
 *  with the keys its catalogue translates replaced (English is the fallback for every missing key). */
export function dict(lang, namespaces = []) {
  const L = eff(lang);
  if (BASE_LANGS.includes(L)) { const d = dictBase(L, namespaces); if (globalThis.__APP_I18N_USED) for (const k of Object.keys(d)) globalThis.__APP_I18N_USED.add(k); return d; }
  const out = dictBase('en', namespaces);
  const o = overlay(L);
  for (const k of Object.keys(out)) if (typeof o[k] === 'string' && o[k]) out[k] = appBrand(o[k], k);
  return out;
}
/** Every string the app can show, as the flat catalogue translators work from (scripts/i18n-export-app.mjs ->
 *  src/data/{en,vi}/app-ui.json). lang 'en' | 'vi'; vi falls back to the English text per key, exactly like T(). */
export function exportCatalog(lang) {
  const ns = new Set(Object.keys(SRC.en || {}));
  for (const k of Object.keys(EXTRA.en)) ns.add(k.slice(0, k.indexOf(':')));
  const en = dictBase('en', [...ns]);
  if (lang === 'en') return en;
  const t = T(lang);
  return Object.fromEntries(Object.keys(en).map((k) => [k, t(k)]));
}
function dictBase(lang, namespaces = []) {
  const out = {};
  const flat = (prefix, o) => {
    for (const [k, v] of Object.entries(o || {})) {
      const key = prefix + k;
      if (v && typeof v === 'object') flat(key + '.', v);
      else if (typeof v === 'string') out[key] = appBrand(v, key);
    }
  };
  for (const ns of namespaces) {
    const src = (SRC[lang] && SRC[lang][ns]) || (SRC.en && SRC.en[ns]);
    if (src) flat(ns + ':', src);
  }
  for (const src of [EXTRA.en, EXTRA[lang]]) {
    for (const [k, v] of Object.entries(src)) {
      const ns = k.slice(0, k.indexOf(':'));
      if (ns === 'app' || ns === 'name' || namespaces.includes(ns)) out[k] = appBrand(v, k);
    }
  }
  // Supported brokers (docs/DECISIONS.md): while no crypto venue is supported, crypto-only source strings are not shipped
  // in the page dictionary (no screen uses them; the app's own "app:" strings, e.g. the Binance market-data label, stay).
  if (!CRYPTO_ON) for (const k of Object.keys(out)) if (!k.startsWith('app:') && CRYPTO_STR.test(out[k])) delete out[k];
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
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="13" rx="2"/><path d="M12 17.5V21M9 21h6"/>',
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
  candles: '<path d="M7 3.5v3M7 15.5v5M17 3.5v5M17 17.5v3"/><rect x="5" y="6.5" width="4" height="9" rx="1"/><rect x="15" y="8.5" width="4" height="9" rx="1"/>',
  signal: '<path d="M12 12.5v8"/><circle cx="12" cy="10.5" r="2"/><path d="M8.2 6.8a5.4 5.4 0 0 0 0 7.4M15.8 6.8a5.4 5.4 0 0 1 0 7.4M5.3 4a9.4 9.4 0 0 0 0 13M18.7 4a9.4 9.4 0 0 1 0 13"/>',
  server: '<rect x="3.5" y="4" width="17" height="7" rx="2"/><rect x="3.5" y="13" width="17" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5.5a2.5 2.5 0 0 0 3 3.6M16 6.5h2.5a2.5 2.5 0 0 1-3 3.6M12 13.5V17M9 20.5h6M10 17h4v3.5h-4z"/>',
  bot: '<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4.5V8M9 13h.01M15 13h.01M9.5 16.5h5M2.5 12.5v3M21.5 12.5v3"/><circle cx="12" cy="3.8" r=".9"/>',
  wave: '<path d="M3 12h2.5l2-5 3.5 10 3-8 2 3h5"/>',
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
// Navigation v2 (APP-53, APP-54, APP-56; app v2 redesign 2026-12-02). Paths are app paths (no /app prefix).
// Grouped sidebar: Overview · Rebates · Rewards · Learn & tools · Account, then Resources. Only forex-broker features
// (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage); the crypto list and exchange-connect entries are gone.
// ---------------------------------------------------------------------------------------------------------------------
// Overview (owner 2026-12-03): Tổng Quan, then five gold featured items (Backcom = broker rebates, chart, Signal tab of the
// chart hub, Bot EA, the indicator library), then Blog and the library. `site` items leave the app (same tab;
// the chart / blog / library pages show a Back button to the app page the user came from, assets/js/site-auth.js).
const chartHref = (q) => (lang) => `/${lang === 'vi' ? 'vi' : 'en'}/tools/chart${q}`;
export const NAV_GROUPS = [
  { key: 'overview', label: 'app:sec_overview', items: [
    { key: 'dashboard', label: 'dashboard/navigation:dashboard', href: '/dashboard', icon: 'home' },
    { key: 'rebates', label: 'app:nav_backcom', href: '/rebates/forex', icon: 'rebate', gold: true, match: ['/rebates/forex'] },
    { key: 'partner-training', label: 'app:nav_partner_training', href: '/partner-training', icon: 'book' },
    { key: 'chart', label: 'app:nav_chart', site: chartHref('?tab=chart'), icon: 'candles', gold: true },
    { key: 'signal', label: 'app:nav_signal', site: chartHref('?tab=signal'), icon: 'signal', gold: true },
    // Bot EA group (owner 2026-12-03): expandable gold row (navGroup) with Tặng EA (the partner-gated free EA page),
    // Thuê VPS and Trade quỹ. Same slugs in both languages, like every other app route.
    { key: 'botea', label: 'app:nav_botea', icon: 'bot', gold: true, children: [
      { key: 'botea-free', label: 'app:nav_ea_free', href: '/bot-ea', icon: 'gift', prefix: true },
      { key: 'vps', label: 'app:nav_vps', href: '/vps', icon: 'server' },
      { key: 'fund', label: 'app:nav_fund', href: '/trade-quy', icon: 'trophy' },
    ] },
    // Chỉ báo group (owner 2026-12-05): its own section, the indicator library (src/pages/app/chi-bao.mjs), no longer the
    // chart's indicator menu. The label opens /chi-bao (every platform); the chevron alone opens / closes MT4 + MT5.
    { key: 'indicators', label: 'app:nav_ind', href: '/chi-bao', icon: 'wave', gold: true, children: [
      { key: 'ind-mt4', label: 'app:nav_ind_mt4', href: '/chi-bao/mt4', icon: 'chartLine' },
      { key: 'ind-mt5', label: 'app:nav_ind_mt5', href: '/chi-bao/mt5', icon: 'candles' },
    ] },
    { key: 'blog', label: 'app:nav_blog', site: (lang) => `/${lang}/blog`, icon: 'blog' },
    { key: 'library', label: 'app:nav_library', site: (lang) => `/${lang}/library`, icon: 'book' },
  ] },
  { key: 'rebates', label: 'app:sec_rebates', items: [
    { key: 'connect', label: 'app:nav_connect_broker', href: '/rebates/connect?type=forex', icon: 'plus' },
    // Owner 2026-12-17: History (/rebates/transactions) and Withdraw (/rebates/withdraw) are removed from the menus: rebates are
    // received through the broker, not paid out here. The pages and API still exist; to bring the entries back, restore
    // { key: 'transactions', label: 'dashboard/navigation:transactions', href: '/rebates/transactions', icon: 'arrows' } and
    // { key: 'withdraw', label: 'dashboard/navigation:withdraw', href: '/rebates/withdraw', icon: 'wallet' }.
    { key: 'turbo', label: 'dashboard/navigation:exness_turbo', href: '/exness-turbo', icon: 'bolt', highlight: 'exness', badge: { text: 'dashboard/navigation:badge_new', cls: 'lg-exness-badge' } },
  ] },
  { key: 'learn', label: 'app:sec_learn', items: [
    { key: 'academy', label: 'dashboard/navigation:academy', href: '/hoc-vien', icon: 'academy', prefix: true, match: ['/academy'] }, // Học viện (src/pages/app/hoc-vien.mjs)
    { key: 'tools', label: 'dashboard/navigation:tools', href: '/tools', icon: 'tools', prefix: true },
  ] },
  { key: 'account', label: 'app:sec_account', items: [
    { key: 'announcements', label: 'app:nav_announcements', href: '/notifications', icon: 'bell' },
    { key: 'support', label: 'app:nav_live_support', href: '/support', icon: 'support', prefix: true },
    { key: 'settings', label: 'dashboard/navigation:settings', href: '/settings', icon: 'settings', prefix: true },
  ] },
];
export const NAV = NAV_GROUPS.flatMap((g) => g.items.flatMap((it) => it.children || [it]));
// Lower links group: Blog, the library and the chart moved up into Overview (owner 2026-12-03); the app's own help
// centre (/docs) stays here as "Guides" so the library keeps the "Tài liệu" label alone.
export const RESOURCES = [
  { key: 'docs', label: 'app:nav_guides', href: '/docs', icon: 'list' },
  { key: 'install', label: 'dashboard/navigation:install.menu', href: '/install', icon: 'download' },
  // Cross-links out of the app (same tab): public site home and the admin panel (admin/staff/editor only;
  // rendered hidden with data-admin-link, shell.js reveals it after /me). The chart link is kept for the user menu only.
  { key: 'home', label: 'app:menu_home', href: (lang) => `/${lang}`, icon: 'home', site: true },
  { key: 'chart', label: 'app:menu_chart', href: chartHref('?tab=chart'), icon: 'candles', site: true, menuOnly: true },
  { key: 'admin', label: 'app:menu_admin', href: (lang) => (lang === 'vi' ? '/admin' : adminLangCodes().includes(lang) ? `/${lang}/admin` : '/en/admin'), icon: 'shield', site: true, adminOnly: true },
];
const SITE_LINKS = Object.fromEntries(RESOURCES.filter((r) => r.site).map((r) => [r.key, r]));
// The last item opens the existing full app menu, including account linking and settings.
export const BOTTOM = [
  { label: 'app:bn_home', site: SITE_LINKS.home.href, icon: 'home' },
  { label: 'app:bn_overview', href: '/dashboard', icon: 'grid4' },
  { label: 'app:bn_rebates', href: '/rebates/forex', icon: 'rebate', match: ['/rebates/forex'] },
  { label: 'app:nav_botea', href: '/bot-ea', icon: 'bot', match: ['/bot-ea'] },
  { label: 'app:nav_chart', site: chartHref('?tab=chart'), icon: 'candles', gold: true },
];
// Active rule: exact match, the item's own match list (detail pages, connect flow), or a prefix for sections with sub-pages.
const PREFIX_ACTIVE = new Set(['/settings', '/docs', '/tools', '/academy', '/hoc-vien', '/support']);
export const isActive = (path, href, match) => {
  const p = String(href).split('?')[0];
  if (path === p) return true;
  if (match && match.some((m) => path === m || path.startsWith(m + '/'))) return true;
  return PREFIX_ACTIVE.has(p) && path.startsWith(p + '/');
};

const LOGO_DARK = '/assets/img/brand/logo-horizontal-on-dark.svg';
const LOGO_LIGHT = '/assets/img/brand/logo-horizontal-on-light.svg';
const LOGO_MARK = '/assets/img/brand/logo-mark.svg';
const FLAG = (code) => REGISTRY[code]?.flag || '/assets/img/brand/lang/en.svg';
const LANG_NAMES = Object.fromEntries(LANG_CODES.map((c) => [c, REGISTRY[c].name]));
// the language menus list the whole registry: a language without app pages yet links to the redirect stub of the English app
const MENU_LANGS = LANG_CODES;
const BROKER_LOGOS = [['exness', 'Exness'], ['xm', 'XM'], ['vantage', 'Vantage']];

const itemOn = (path, it) => !it.site && (isActive(path, it.href, it.match) || (it.prefix && path.startsWith(it.href + '/')));
// Expandable group (Bot EA): a <button aria-expanded aria-controls> row + an indented child list. Rendered open when the
// current page is one of the children; assets/js/app/shell.js restores the remembered state (localStorage), animates it,
// re-syncs it after in-app router swaps (the router only syncs <a> classes) and turns it into a flyout on the collapsed rail.
function navGroup(lang, path, t, it, kind) {
  const drawer = kind === 'drawer';
  const on = it.children.some((c) => itemOn(path, c));
  const id = `ap-grp-${it.key}-${drawer ? 'd' : 's'}`;
  const label = esc(t(it.label));
  const ic = drawer ? `<span class="ap-dsq${on ? ' is-on' : ''}${it.gold ? ' ap-gold-sq' : ''}">${icon(it.icon)}</span>` : icon(it.icon, 'ap-nav-ic');
  const kids = it.children.map((c) => {
    const con = itemOn(path, c);
    return `<li><a href="${appUrl(lang, c.href)}" class="lg-item ${drawer ? 'ap-ditem' : 'ap-nav-item'} ap-grp-item${con ? ' lg-item-active' : ''}"${con ? ' aria-current="page"' : ''} data-nav="${c.key}">${icon(c.icon, 'ap-grp-ic')}<span class="ap-nav-label">${esc(t(c.label))}</span></a></li>`;
  }).join('');
  // Parent that is itself a page (Chỉ báo, owner 2026-12-05): the label is a link to the all-items page and the chevron is
  // its own button (aria-expanded) that only opens / closes the children.
  if (it.href) {
    const pon = isActive(path, it.href);
    const plink = `<a href="${appUrl(lang, it.href)}" class="lg-item ${drawer ? 'ap-ditem' : 'ap-nav-item'} ap-grp-link${it.gold ? ' ap-gold' : ''}${pon ? ' lg-item-active' : ''}"${pon ? ' aria-current="page"' : ''} data-nav="${it.key}"${drawer ? '' : ` title="${label}"`}>${drawer ? `<span class="ap-dsq${pon || on ? ' is-on' : ''}${it.gold ? ' ap-gold-sq' : ''}">${icon(it.icon)}</span>` : icon(it.icon, 'ap-nav-ic')}<span class="ap-nav-label">${label}</span></a>`;
    const exp = esc(t('app:grp_toggle'));
    return `<li class="ap-grp ap-grp--link${on ? ' has-active is-open' : ''}" data-navgrp="${it.key}"><div class="ap-grp-row">${plink}<button type="button" class="ap-grp-btn ap-grp-chevbtn${it.gold ? ' ap-gold' : ''}" aria-expanded="${on}" aria-controls="${id}" aria-label="${exp}: ${label}" data-grp-btn>${icon('chevronDown', 'ap-grp-chev')}</button></div><div class="ap-grp-panel" id="${id}" role="group" aria-label="${label}"><ul role="list" class="ap-grp-list">${kids}</ul></div></li>`;
  }
  return `<li class="ap-grp${on ? ' has-active' : ''}" data-navgrp="${it.key}"><button type="button" class="lg-item ${drawer ? 'ap-ditem' : 'ap-nav-item'} ap-grp-btn${it.gold ? ' ap-gold' : ''}${on ? ' is-current' : ''}" aria-expanded="${on}" aria-controls="${id}" data-grp-btn${drawer ? '' : ` title="${label}"`}>${ic}<span class="ap-nav-label">${label}</span>${icon('chevronDown', 'ap-grp-chev')}</button><div class="ap-grp-panel" id="${id}" role="group" aria-label="${label}"><ul role="list" class="ap-grp-list">${kids}</ul></div></li>`;
}

function navItem(lang, path, t, it, kind) {
  if (it.children) return navGroup(lang, path, t, it, kind);
  const on = itemOn(path, it);
  const ex = it.highlight === 'exness';
  const base = kind === 'drawer' ? 'lg-item ap-ditem' : 'lg-item ap-nav-item';
  const cls = (ex ? `lg-item-exness${on ? ' is-on' : ''}` : on ? 'lg-item-active' : '') + (it.gold ? ' ap-gold' : '');
  const badge = it.badge && !it.badge.icon ? `<span class="ap-nav-badge ${it.badge.cls}">${esc(t(it.badge.text))}</span>` : '';
  const flame = it.flame ? `<span class="ap-nav-badge is-icon ap-flame" aria-hidden="true">${icon('flame')}</span>` : '';
  const ic = kind === 'drawer' ? `<span class="ap-dsq${on ? ' is-on' : ''}${ex ? ' lg-exness-chip' : ''}${it.gold ? ' ap-gold-sq' : ''}">${icon(it.icon)}</span>` : icon(it.icon, 'ap-nav-ic');
  // site items leave the app (chart / blog / library): data-app-out lets shell.js remember this app page for the Back button
  const href = it.site ? it.site(lang) : appUrl(lang, it.href);
  return `<li><a href="${href}" class="${base} ${cls}"${on ? ' aria-current="page"' : ''}${it.site ? ' data-app-out' : ''} data-nav="${it.key}"${kind === 'drawer' ? '' : ` title="${esc(t(it.label))}"`}>${ic}<span class="ap-nav-label${ex ? ' lg-exness-text' : ''}">${esc(t(it.label))}</span>${flame}${badge}${it.key === 'support' ? '<span class="ap-nav-badge" data-support-badge hidden></span>' : ''}</a></li>`;
}

function sideCard(lang, t) {
  return `<a href="${appUrl(lang, '/rebates/connect?type=forex')}" class="ap-side-card"><span class="ap-side-logos" aria-hidden="true">${BROKER_LOGOS.map(([s]) => `<img src="/assets/img/brand/brokers/${s}.webp" alt="" width="26" height="26" loading="lazy" decoding="async">`).join('')}</span><span class="ap-side-t">${esc(t('app:side_title'))}</span><span class="ap-side-d">${esc(t('app:side_text'))}</span><span class="ap-side-cta">${esc(t('app:side_cta'))}${icon('arrowRight')}</span></a>`;
}

function sidebar(lang, path, t) {
  const groups = NAV_GROUPS.map((g) => `<p class="ap-nav-sec" id="ap-sec-${g.key}"><span>${esc(t(g.label))}</span></p><ul role="list" class="ap-nav-list" aria-labelledby="ap-sec-${g.key}">${g.items.map((it) => navItem(lang, path, t, it, 'side')).join('')}</ul>`).join('');
  const res = RESOURCES.filter((r) => !r.menuOnly).map((r) => {
    if (r.external) return `<a href="${r.href(lang)}" target="_blank" rel="noopener" class="lg-item ap-nav-item" title="${esc(t(r.label))}">${icon(r.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(r.label))}</span>${icon('external', 'ap-nav-ext')}</a>`;
    if (r.site) return `<a href="${r.href(lang)}" class="lg-item ap-nav-item" title="${esc(t(r.label))}"${r.adminOnly ? ' data-admin-link hidden' : ''}>${icon(r.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(r.label))}</span></a>`;
    const on = isActive(path, r.href) || path.startsWith(r.href + '/');
    return `<a href="${appUrl(lang, r.href)}" class="lg-item ap-nav-item${on ? ' lg-item-active' : ''}"${on ? ' aria-current="page"' : ''} title="${esc(t(r.label))}">${icon(r.icon, 'ap-nav-ic')}<span class="ap-nav-label">${esc(t(r.label))}</span></a>`;
  }).join('');
  return `<aside class="ap-aside" aria-label="${esc(t('app:menu'))}"><div class="keep-dark ap-aside-in">
<div class="ap-brand"><a href="${appUrl(lang, '/dashboard')}" class="ap-brand-link" aria-label="BackComTrader"><img class="ap-logo-full" src="${LOGO_DARK}" alt="BackComTrader" width="138" height="21"><img class="ap-logo-mark" src="${LOGO_MARK}" alt="BackComTrader" width="28" height="28"></a></div>
<nav class="ap-nav" aria-label="${esc(t('app:menu'))}">${groups}
${sideCard(lang, t)}
<div class="ap-res"><div class="ap-res-title"><span>${esc(t('dashboard/navigation:menu.resources'))}</span></div>${res}
<div class="ap-ver" title="${esc(t('app:version_title'))}"><span class="ap-ver-full">App V2</span><span class="ap-ver-short">V2</span></div>
<button type="button" class="lg-item ap-nav-item ap-collapse" data-collapse aria-pressed="false">${icon('chevronLeft', 'ap-nav-ic ap-collapse-l')}${icon('chevronRight', 'ap-nav-ic ap-collapse-r')}<span class="ap-nav-label">${esc(t('dashboard/navigation:menu.collapse'))}</span></button></div></nav></div></aside>`;
}

function langMenu(lang, cls, t) {
  const opts = MENU_LANGS.map((c) => `<button type="button" role="menuitemradio" aria-checked="${c === lang}" class="ap-menu-item${c === lang ? ' is-on' : ''}" data-lang="${c}"><img src="${FLAG(c)}" alt="" class="ap-flag" width="20" height="20"><span>${LANG_NAMES[c]}</span>${c === lang ? '<span class="ap-dot-on"></span>' : ''}</button>`).join('');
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
  const mi = (href, ic, label, extra = '') => `<a role="menuitem" href="${appUrl(lang, href)}" class="ap-menu-item"${extra}>${icon(ic)}${esc(label)}</a>`;
  const si = (k) => { const r = SITE_LINKS[k]; return `<a role="menuitem" href="${r.href(lang)}" class="ap-menu-item"${r.adminOnly ? ' data-admin-link hidden' : ''}${r.key === 'chart' ? ' data-app-out' : ''}>${icon(r.icon)}${esc(t(r.label))}</a>`; };
  return `<header class="ap-header"><div class="ap-header-in">${ticker(t)}
<span class="ap-demo" data-demo-badge hidden title="${esc(t('app:demo_title'))}">${esc(t('app:demo_badge'))}</span>
${langMenu(lang, 'ap-dd-lang', t)}${themeBtn(t)}
<div class="ap-dd ap-dd-bell" data-dd data-bell><button type="button" class="lg-item ap-bell" aria-label="${esc(t('dashboard/navigation:notifications.title'))}" aria-haspopup="dialog" aria-expanded="false" data-dd-btn>${icon('bell')}<span class="ap-badge" data-bell-badge hidden></span></button>
<div class="ap-notif" role="dialog" aria-label="${esc(t('dashboard/navigation:notifications.title'))}" hidden><div class="ap-notif-head"><div class="ap-notif-ttl"><span>${esc(t('dashboard/navigation:notifications.title'))}</span><span class="ap-notif-count" data-notif-count hidden data-tpl="${esc(t('dashboard/navigation:notifications.unread_count', { count: '{n}' }))}"></span></div><button type="button" class="ap-notif-all" data-notif-readall hidden>${esc(t('dashboard/navigation:notifications.mark_all_read'))}</button></div>
<div class="ap-notif-list" data-notif-list data-empty="${esc(t('dashboard/navigation:notifications.empty'))}"><div class="ap-notif-skel"><i></i><i></i><i></i></div></div>
<div class="ap-notif-foot"><a href="${appUrl(lang, '/notifications')}" class="ap-notif-view">${esc(t('dashboard/navigation:notifications.view_all'))}${icon('arrowRight')}</a></div></div></div>
<div class="ap-dd ap-dd-user" data-dd><button type="button" class="lg-item ap-userbtn" aria-haspopup="menu" aria-expanded="false" data-dd-btn>${avatar('is-36')}<span class="ap-user-txt"><span class="ap-user-name" data-u-name>&nbsp;</span><span class="ap-user-mail" data-u-email>&nbsp;</span></span>${icon('chevronDown', 'ap-user-chev')}</button>
<div class="lg-glass-menu ap-menu ap-menu-user" role="menu" hidden><div class="ap-menu-head">${avatar('is-44')}<div class="ap-menu-who"><p class="ap-user-name" data-u-name>&nbsp;</p><p class="ap-user-mail" data-u-email>&nbsp;</p><p class="ap-menu-meta"><span class="ap-menu-tier" data-u-tierchip hidden></span><span class="ap-menu-uid" data-u-uid></span></p></div></div>
<p class="ap-menu-note" data-legacy-admin-note hidden>${esc(t('app:menu_legacy_admin'))}</p>
<div class="ap-menu-body">${mi('/settings/profile', 'user', t('app:menu_profile'))}${mi('/settings/security', 'shield', t('app:menu_security'))}${mi('/support', 'support', t('app:menu_support'))}</div>
<div class="ap-menu-body is-foot">${si('admin')}${si('home')}${si('chart')}</div>
<div class="ap-menu-body is-foot">${mi('/settings', 'settings', t('dashboard/navigation:menu.settings'))}${mi('/logout', 'logout', t('dashboard/navigation:menu.sign_out'), ' data-signout').replace('class="ap-menu-item"', 'class="ap-menu-item is-danger"')}</div></div></div>
</div></header>`;
}

function mobileTop(lang, t) {
  const opts = MENU_LANGS.map((c) => `<button type="button" role="menuitemradio" aria-checked="${c === lang}" class="ap-menu-item is-sm${c === lang ? ' is-on' : ''}" data-lang="${c}"><img src="${FLAG(c)}" alt="" class="ap-flag is-16" width="16" height="16">${LANG_NAMES[c]}</button>`).join('');
  return `<div class="ap-mtop" data-mtop><div class="ap-mtop-in"><a href="${appUrl(lang, '/dashboard')}" class="ap-mtop-logo" aria-label="BackComTrader"><img class="ap-logo-d" src="${LOGO_DARK}" alt="BackComTrader" width="118" height="18"><img class="ap-logo-l" src="${LOGO_LIGHT}" alt="BackComTrader" width="118" height="18"></a>
<div class="ap-mtop-r"><span class="ap-demo is-sm" data-demo-badge hidden title="${esc(t('app:demo_title'))}">Demo</span><div class="ap-dd" data-dd><button type="button" class="ap-mlang" aria-haspopup="menu" aria-expanded="false" data-dd-btn aria-label="${esc(t('app:language'))}"><img src="${FLAG(lang)}" alt="" class="ap-flag is-18" width="18" height="18"><span>${lang.toUpperCase()}</span></button><div class="lg-glass-menu ap-menu ap-menu-mlang" role="menu" hidden>${opts}</div></div>
${themeBtn(t)}<a href="${appUrl(lang, '/notifications')}" class="ap-msq" aria-label="${esc(t('dashboard/navigation:notifications.title'))}">${icon('bell')}<span class="ap-badge" data-bell-badge hidden></span></a>
<button type="button" class="ap-msq ap-mav" data-drawer-open aria-label="${esc(t('app:menu'))}" aria-expanded="false" aria-controls="ap-drawer">${avatar('is-28')}</button></div></div></div>`;
}

function bottomBar(lang, path, t) {
  return `<div class="keep-dark ap-bnav"><nav class="ap-bnav-in" aria-label="${esc(t('app:menu'))}">${BOTTOM.map((b) => {
    const on = !b.site && isActive(path, b.href, b.match);
    const ic = icon(b.icon, 'ap-bnav-ic');
    return `<a href="${b.site ? b.site(lang) : appUrl(lang, b.href)}" class="ap-bnav-item${b.fab ? ' is-fab' : ''}${b.gold ? ' is-gold' : ''}${on ? ' is-on' : ''}"${on ? ' aria-current="page"' : ''}${b.site ? ' data-app-out' : ''}><span class="ap-bnav-icw">${ic}${b.badge ? `<span class="ap-bnav-flame" aria-hidden="true">${icon('flame')}</span>` : ''}</span><span class="ap-bnav-l">${esc(t(b.label))}</span></a>`;
  }).join('')}<button type="button" class="ap-bnav-item" data-drawer-open aria-expanded="false" aria-controls="ap-drawer"><span class="ap-bnav-icw">${icon('list', 'ap-bnav-ic')}</span><span class="ap-bnav-l">${esc(t('app:bn_more'))}</span></button></nav></div>`;
}

function drawer(lang, path, t) {
  const groups = NAV_GROUPS.map((g) => `<p class="ap-dres">${esc(t(g.label))}</p><ul class="ap-dlist">${g.items.map((it) => navItem(lang, path, t, it, 'drawer')).join('')}</ul>`).join('');
  const res = RESOURCES.filter((r) => !r.menuOnly).map((r) => {
    const sq = `<span class="ap-dsq">${icon(r.icon)}</span>`;
    if (r.external) return `<li><a href="${r.href(lang)}" target="_blank" rel="noopener" class="lg-item ap-ditem">${sq}<span>${esc(t(r.label))}</span>${icon('external', 'ap-nav-ext')}</a></li>`;
    if (r.site) return `<li${r.adminOnly ? ' data-admin-link hidden' : ''}><a href="${r.href(lang)}" class="lg-item ap-ditem">${sq}<span>${esc(t(r.label))}</span></a></li>`;
    const on = path === r.href || path.startsWith(r.href + '/');
    return `<li><a href="${appUrl(lang, r.href)}" class="lg-item ap-ditem${on ? ' lg-item-active' : ''}"${on ? ' aria-current="page"' : ''}><span class="ap-dsq${on ? ' is-on' : ''}">${icon(r.icon)}</span><span>${esc(t(r.label))}</span></a></li>`;
  }).join('');
  return `<div class="ap-drawer-scrim" data-drawer-scrim hidden></div><div id="ap-drawer" class="keep-dark ap-drawer" role="dialog" aria-modal="true" aria-label="${esc(t('app:menu'))}" hidden><div class="ap-drawer-in">
<div class="ap-drawer-top"><img src="${LOGO_DARK}" alt="BackComTrader" width="124" height="19" class="ap-drawer-logo"><button type="button" class="ap-drawer-x" data-drawer-close aria-label="${esc(t('common:close'))}">${icon('x')}</button></div>
<a href="${appUrl(lang, '/settings')}" class="ap-dprof">${avatar('is-44')}<span class="ap-dprof-txt"><span class="ap-dprof-row"><span class="ap-dprof-name" data-u-name>&nbsp;</span><span class="ap-dprof-tier" data-u-tierchip hidden></span></span><span class="ap-dprof-mail" data-u-email>&nbsp;</span></span>${icon('chevronRight', 'ap-dprof-chev')}</a>
<nav class="ap-dnav" aria-label="${esc(t('app:menu'))}">${groups}<p class="ap-dres">${esc(t('dashboard/navigation:menu.resources'))}</p><ul class="ap-dlist">${res}</ul></nav>
<div class="ap-dver" title="${esc(t('app:version_title'))}">App V2</div>
<div class="ap-dfoot"><div class="ap-dlang" role="group" aria-label="${esc(t('app:language'))}">${MENU_LANGS.map((c) => `<button type="button" data-lang="${c}" aria-pressed="${c === lang}" class="${c === lang ? 'is-on' : ''}"><img src="${FLAG(c)}" alt="" class="ap-flag is-16" width="16" height="16">${c.toUpperCase()}</button>`).join('')}</div>${themeBtn(t)}<a href="${appUrl(lang, '/logout')}" class="ap-dout" data-signout>${icon('logout')}${esc(t('dashboard/navigation:menu.sign_out'))}</a></div>
</div></div>`;
}

function splash(t) {
  return `<div class="ap-splash" data-splash aria-live="polite"><div class="ap-splash-in"><span class="ap-splash-mark"><img src="${LOGO_MARK}" alt="" width="64" height="64"><span class="ap-splash-dots"><i></i><i></i><i></i></span></span><p class="ap-splash-t">${esc(t('app:loading_tagline'))}</p><p class="ap-splash-s">${esc(t('app:loading'))}</p></div></div>`;
}

// Inline head script: theme ("theme" = source key, "bc-theme" = site key), skin switch (?skin=source|gold), sidebar
// collapse is in-memory only (source behaviour) so it is not restored here. pagereveal: a cross-document View Transition
// (opted in here, not in app-nav.css: Chromium 149 never paints the next page of a cross-document transition, so only
// Chrome/Edge 158+ and non-Chromium engines opt in) that has not finished after 900 ms is skipped.
const HEAD_BOOT = `<script>(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}},s=function(k,v){try{localStorage.setItem(k,v)}catch(e){}};var t=g('theme')||g('bc-theme');t=t==='light'?'light':'dark';d.setAttribute('data-theme',t);var q=new URLSearchParams(location.search),k=q.get('skin');if(k==='source'||k==='gold')s('bct_skin',k);var sk=g('bct_skin')==='source'?'source':'gold';d.setAttribute('data-skin',sk);d.classList.add('ap-boot');var cv=navigator.userAgent.match(/Chrom(?:e|ium).(\\d+)/);if(!cv||+cv[1]>=158){var vt=document.createElement('style');vt.textContent='@view-transition{navigation:auto}@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}';document.head.appendChild(vt)}addEventListener('pagereveal',function(e){var v=e.viewTransition;if(v)setTimeout(function(){try{v.skipTransition()}catch(x){}},900)})})();</script>`;

// Map relative imports and explicit script URLs to the same version, so the browser runs one app shell per document.
function importMap() {
  let files = [];
  try { files = readdirSync(join(ROOT, 'assets', 'js', 'app')).filter((f) => f.endsWith('.js')); } catch (e) {}
  const imports = {};
  for (const f of files) {
    const path = '/assets/js/app/' + f;
    imports[path] = assetHref(path);
  }
  return '<script type="importmap">' + JSON.stringify({ imports }) + '</script>';
}

function apiMeta() {
  return '<meta name="bct-api-base" content="">';
}

/** Shared document builder used by appPage and authPage. */
function doc(ctx, { lang, path, title, description = '', body, css = [], modules = [], i18n = [], bodyClass = '', head = '', manifest, publicPage = false }) {
  lang = eff(lang);
  const url = appUrl(lang, path);
  // every registry language: the real page, or the redirect stub of the English app (src/lib/lang-pages.mjs)
  const alt = Object.fromEntries(LANG_CODES.map((c) => [c, urlOf(c, path)]));
  const alternates = Object.fromEntries(LANGS.map((c) => [c, alt[c]])); // <link rel=alternate>: real pages only (never a stub)
  const namespaces = Array.from(new Set(['common', 'dashboard/navigation', ...i18n]));
  const boot = { lang, dir: isRtl(lang) ? 'rtl' : 'ltr', path, prefix: appUrl(lang, ''), alt, built: LANGS, adminLangs: adminLangCodes(), public: !!publicPage, v: VERSION, partners: PARTNERS, support: { email: BRAND.email, telegram: BRAND.handles.telegramSupport } };
  const mods = ['/assets/js/app/shell.js', ...modules].map((m) => `<script type="module" src="${assetHref(m)}"></script>`).join('\n');
  const html = ctx.renderPage({
    lang, url, title, description, chrome: 'none', alternates, manifest,
    bodyClass: `ap ${bodyClass}`.trim(),
    // app-v2.css is the v2 polish layer: loaded after the page styles so every screen shares the same surfaces, forms, tables and states.
    css: [...new Set(['/assets/css/app/app.css', ...css, '/assets/css/app/app-v2.css', '/assets/css/app/app-nav.css',
      ...(!publicPage ? ['/assets/css/app/support.css', '/assets/css/app/support-widget.css'] : [])])],
    js: publicPage ? [] : ['/assets/js/announce.js'], // admin announcement banner (once per page load)
    // own og:image (absolute, our domain) so the layout never falls back to a legacy default image URL
    head: `${apiMeta()}\n${importMap()}\n<meta name="robots" content="noindex, nofollow">\n<meta property="og:image" content="${BRAND.origin}/assets/img/brand/og-home-${lang === 'vi' ? 'vi' : 'en'}.jpg">\n${HEAD_BOOT}\n${head}`,
    body: `${body}
<script type="application/json" id="ap-boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>
<script type="application/json" id="ap-i18n">${JSON.stringify(dict(lang, namespaces)).replace(/</g, '\\u003c')}</script>
<div id="bc-ck-root" data-lang="${lang}"></div>
${mods}
${publicPage ? '' : aiChatTag()}`, // aiChatTag: AI assistant (docs/ai-assistant.md), next to the support chat
  });
  return { url, html };
}

/** Signed-in app page with the full shell (sidebar, header + ticker, mobile top bar, bottom tab bar, drawer). */
export function appPage(ctx, o0) {
  const o = { ...o0, lang: eff(o0.lang) };
  const { lang, path, body, wrap = true } = o;
  const t = T(lang);
  const inner = wrap ? `<div class="ap-page">${body}</div>` : body;
  const shellHtml = `<a href="#main" class="ap-skip">${esc(t('app:skip'))}</a>${splash(t)}
<div class="ap-root" data-app-root>
<div class="ap-bg" aria-hidden="true"></div><div class="ap-ambient" aria-hidden="true"></div>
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
export function authPage(ctx, o) { // doc() resolves the language
  return doc(ctx, { ...o, publicPage: true, bodyClass: `ap-public ${o.bodyClass || ''}` });
}

// Build walker imports every .mjs under src/pages: this module renders no pages itself.
export default async () => [];
