// BackComTrader app — public auth pages. OWNER: app builder 1.
// Rebuild of app.backcom.io /login, /register, /forgot-password, /auth/reset-password, /auth/verify-email,
// /auth/complete-profile, /auth/google, /auth/logout and / (REA ledger APP-1…APP-8, APP-51, APP-126…APP-130).
// Logic (validation, 2FA step, Google start, redirects) lives in /assets/js/app/auth.js; calls go through api.js.
import { authPage, both, forLangs, activeLang, T, icon, esc, appUrl } from './_shell.mjs';
import { LANG_LIST } from '../../config/app-langs.mjs'; // live languages only

const LOGO = '/assets/img/brand/logo-horizontal-on-dark.svg';
const LOGO_L = '/assets/img/brand/logo-horizontal-on-light.svg';
const FLAG = (c) => `/assets/img/brand/lang/${c}.svg`;
// Supported brokers only (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage; src/config/brokers.mjs).
const PARTNERS = ['exness.svg', 'xm.svg', 'vantage.png'];
const NS = ['auth/login', 'auth/forgot-password', 'auth/reset-password', 'auth/complete-profile', 'auth/register', 'auth/verify', 'auth/complete', 'auth/logout', 'auth/2fa', 'auth/demo'];

// Countries offered for phone / country (dial code, national-number length range used by the client phone rule).
export const COUNTRIES = [
  ['VN', 'Việt Nam', 'Vietnam', '84'], ['US', 'Hoa Kỳ', 'United States', '1'], ['GB', 'Vương quốc Anh', 'United Kingdom', '44'],
  ['SG', 'Singapore', 'Singapore', '65'], ['TH', 'Thái Lan', 'Thailand', '66'], ['ID', 'Indonesia', 'Indonesia', '62'],
  ['MY', 'Malaysia', 'Malaysia', '60'], ['PH', 'Philippines', 'Philippines', '63'], ['KH', 'Campuchia', 'Cambodia', '855'],
  ['LA', 'Lào', 'Laos', '856'], ['AU', 'Úc', 'Australia', '61'], ['JP', 'Nhật Bản', 'Japan', '81'], ['KR', 'Hàn Quốc', 'South Korea', '82'],
  ['CN', 'Trung Quốc', 'China', '86'], ['TW', 'Đài Loan', 'Taiwan', '886'], ['HK', 'Hồng Kông', 'Hong Kong', '852'],
  ['IN', 'Ấn Độ', 'India', '91'], ['AE', 'UAE', 'United Arab Emirates', '971'], ['DE', 'Đức', 'Germany', '49'], ['FR', 'Pháp', 'France', '33'],
  ['CA', 'Canada', 'Canada', '1'], ['RU', 'Nga', 'Russia', '7'], ['TR', 'Thổ Nhĩ Kỳ', 'Turkey', '90'], ['NG', 'Nigeria', 'Nigeria', '234'],
  ['BR', 'Brazil', 'Brazil', '55'],
];

function langDd(lang0, t) {
  const lang = activeLang(lang0);
  const names = Object.fromEntries(LANG_LIST.map((l) => [l.code, l.name]));
  return `<div class="ap-dd au-lang" data-dd><button type="button" class="au-langbtn" aria-haspopup="menu" aria-expanded="false" data-dd-btn aria-label="${esc(t('app:language'))}"><img src="${FLAG(lang)}" alt="" width="20" height="20" class="ap-flag"><span>${names[lang]}</span>${icon('chevronDown')}</button>
<div class="lg-glass-menu ap-menu ap-menu-lang" role="menu" hidden>${LANG_LIST.map((l) => l.code).map((c) => `<button type="button" role="menuitemradio" aria-checked="${c === lang}" class="ap-menu-item${c === lang ? ' is-on' : ''}" data-lang="${c}"><img src="${FLAG(c)}" alt="" class="ap-flag" width="20" height="20"><span>${names[c]}</span>${c === lang ? '<span class="ap-dot-on"></span>' : ''}</button>`).join('')}</div></div>`;
}

function hero(t) {
  const logos = PARTNERS.map((f) => `<img src="/assets/img/home/brokers/wide/${f}" alt="" height="22" loading="lazy" decoding="async">`).join('');
  return `<aside class="au-hero" aria-hidden="false"><div class="au-hero-fx" aria-hidden="true"><i></i><i></i></div>
<p class="au-proof"><img src="/assets/img/icons3d/bc-ic-coins-256.webp" alt="" width="28" height="28"><b>${esc(t('app:hero_proof'))}</b></p>
<picture class="au-hero-img"><img src="/assets/img/icons3d/bc-hero-app.webp" alt="" width="300" height="300" loading="lazy" decoding="async"></picture>
<h2 class="au-hl"><span>${esc(t('app:hero_title_1'))}</span><span class="is-accent">${esc(t('app:hero_title_2'))}</span></h2>
<p class="au-hero-p">${esc(t('app:hero_text'))}</p>
<p class="au-partners-t">${esc(t('app:hero_partners'))}</p>
<div class="lg-marquee-mask au-partners"><div class="lg-marquee au-partners-track" style="--lg-marquee-duration:28s"><div>${logos}</div><div aria-hidden="true">${logos}</div></div></div></aside>`;
}

function intro(lang, t, kind) {
  const isLogin = kind === 'login';
  return `<section class="au-intro" data-intro><picture class="au-intro-img"><img src="/assets/img/icons3d/bc-hero-app-256.webp" alt="" width="260" height="260" loading="lazy" decoding="async"></picture>
<h2 class="au-hl is-intro"><span>${esc(t('app:hero_title_1'))}</span><span class="is-accent">${esc(t('app:hero_title_2'))}</span></h2>
<p class="au-hero-p">${esc(t('app:hero_text'))}</p>
<button type="button" class="ap-btn au-intro-btn" data-intro-go>${esc(isLogin ? t('auth/login:form.submit') : t('auth/register:title'))}</button>
<p class="au-alt">${isLogin ? `${esc(t('auth/login:footer.no_account'))} <a href="${appUrl(lang, '/register')}?skipIntro=true">${esc(t('auth/login:footer.sign_up'))}</a>` : `${esc(t('auth/register:footer.have_account'))} <a href="${appUrl(lang, '/login')}">${esc(t('auth/register:footer.sign_in'))}</a>`}</p></section>`;
}

const top = (lang, t, back = false) => `<header class="au-top">${back ? `<button type="button" class="au-back" data-intro-back hidden>${icon('arrowRight', 'au-back-ic')}${esc(t('auth/register:actions.back'))}</button>` : '<span></span>'}${langDd(lang, t)}</header>`;
const brand = (lang) => `<a href="${appUrl(lang, "/")}" class="au-logo" aria-label="BackComTrader"><img src="${LOGO}" alt="BackComTrader" width="150" height="23" class="au-logo-d"><img src="${LOGO_L}" alt="BackComTrader" width="150" height="23" class="au-logo-l"></a>`;
const bg = '<div class="au-bg" aria-hidden="true"><i></i><i></i><i></i></div>';
const err = (name) => `<p class="ap-err" data-err="${name}" hidden></p>`;
const alertBox = '<div class="au-alert" data-alert hidden role="alert"><span class="au-alert-ic"></span><p data-alert-text></p><button type="button" class="au-alert-act" data-alert-act hidden></button></div>';
const demoNote = (t) => `<p class="au-demo" data-demo-note hidden>${esc(t('auth/demo:hint'))}</p>`;
const googleLink = (lang, label) => `<a class="au-google" data-google data-no-router href="${appUrl(lang, '/auth/google/start')}?locale=${lang}&amp;remember=1">${icon('google', 'au-g-ic')}<span>${esc(label)}</span></a>`;
const pwField = (id, name, label, ph, auto) => `<div class="au-f"><label class="ap-label" for="${id}">${esc(label)}</label><div class="au-pw"><input class="ap-input au-in" id="${id}" name="${name}" type="password" autocomplete="${auto}" placeholder="${esc(ph)}"><button type="button" class="au-eye" data-eye-for="${id}" aria-label="Show password">${icon('eye', 'au-eye-on')}${icon('eyeOff', 'au-eye-off')}</button></div>${err(name)}</div>`;

// ------------------------------------------------------------------------------------------------- pages
function loginPage(lang) {
  const t = T(lang); const L = (k, v) => esc(t('auth/login:' + k, v));
  const twofa = `<form class="au-form" data-2fa hidden novalidate>
  <div class="au-2fa-ic">${icon('shield')}</div><h1 class="au-title">${esc(t('common:two_factor.title'))}</h1><p class="au-sub">${esc(t('common:two_factor.description'))}</p>
  <div class="au-f"><label class="ap-label" for="tf-code" data-code-label data-l-app="${esc(t('common:two_factor.code_label'))}" data-l-rec="${esc(t('common:two_factor.recovery_label'))}">${esc(t('common:two_factor.code_label'))}</label><input class="ap-input au-in au-code" id="tf-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" data-l-ph-app="000000" data-l-ph-rec="ABCDE12345"><p class="au-hint" data-rec-hint hidden>${esc(t('common:two_factor.recovery_hint'))}</p>${err('code')}</div>
  <button type="button" class="au-link" data-toggle-rec data-l-app="${esc(t('common:two_factor.use_app'))}" data-l-rec="${esc(t('common:two_factor.use_recovery'))}">${esc(t('common:two_factor.use_recovery'))}</button>
  <button type="submit" class="ap-btn au-submit" data-l-busy="${esc(t('common:two_factor.verifying'))}">${esc(t('common:two_factor.verify'))}</button>
  <button type="button" class="au-link is-muted" data-2fa-back>${esc(t('auth/2fa:back'))}</button>
  <span data-l-code-req="${esc(t('common:two_factor.code_required'))}" data-l-rec-req="${esc(t('common:two_factor.recovery_required'))}" data-l-invalid="${L('errors.invalid_verification_code')}" hidden></span>
</form>`;
  const form = `<form class="au-form" data-login novalidate>
  <div class="au-f"><label class="ap-label" for="email">${L('form.email.label')}</label><div class="au-sugwrap"><input class="ap-input au-in" id="email" name="email" type="text" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="${L('form.email.placeholder')}" aria-autocomplete="list" aria-controls="email-sug" aria-expanded="false"><button type="button" class="au-clear" data-clear="email" aria-label="Clear" hidden>${icon('x')}</button><ul class="au-sug" id="email-sug" role="listbox" hidden></ul></div>${err('email')}</div>
  ${pwField('password', 'password', t('auth/login:form.password.label'), t('auth/login:form.password.placeholder'), 'current-password')}
  <div class="au-row"><label class="au-switch"><input type="checkbox" name="remember" data-remember checked><span class="au-switch-t" aria-hidden="true"></span><span>${L('form.remember')}</span></label><a href="${appUrl(lang, '/forgot-password')}" class="au-link">${L('form.forgot_password')}</a></div>
  <button type="submit" class="ap-btn au-submit" data-l-busy="${L('form.submitting')}">${esc(t('common:buttons.signIn'))}</button>
  <div class="au-or"><span>${L('google.or')}</span></div>
  ${googleLink(lang, t('auth/login:google.continue'))}
  <p class="au-alt">${L('footer.no_account')} <a href="${appUrl(lang, '/register')}?skipIntro=true">${L('footer.sign_up')}</a></p>
  <span data-msgs data-email-required="${L('errors.email_required')}" data-email-invalid="${L('errors.email_invalid')}" data-password-required="${L('errors.password_required')}" data-invalid="${L('errors.invalid_credentials')}" data-unverified="${L('errors.email_not_verified')}" data-verify-now="${L('actions.verify_now')}" data-network="${L('errors.network_error')}" data-g-admin="${L('google.err_admin')}" data-g-cancelled="${L('google.err_cancelled')}" data-g-suspended="${L('google.err_suspended')}" data-g-throttled="${L('google.err_throttled')}" data-g-unverified="${L('google.err_unverified')}" data-g-failed="${L('google.failed')}" data-success="${L('success.login_successful')}" hidden></span>
</form>`;
  return `${bg}${top(lang, t, true)}<main id="main" class="au-wrap"><div class="au-card is-split" data-auth="login">
<section class="au-side">${intro(lang, t, 'login')}<div class="au-panel" data-panel>${brand(lang)}<div data-step-login><h1 class="au-title">${L('title')}</h1><p class="au-sub">${L('subtitle')}</p>${alertBox}${demoNote(t)}${form}</div>${twofa}</div></section>
${hero(t)}</div></main>`;
}

function registerPage(lang) {
  const t = T(lang); const R = (k, v) => esc(t('auth/register:' + k, v));
  const opts = COUNTRIES.map(([c, vi, en, d]) => `<option value="${c}" data-dial="${d}"${c === 'VN' ? ' selected' : ''}>${esc(lang === 'vi' ? vi : en)} (+${d})</option>`).join('');
  const pw = ['min', 'upper', 'lower', 'number'].map((k) => `<li data-rule="${k}">${icon('check')}<span>${R('form.password.rules.' + k)}</span></li>`).join('');
  const step1 = `<div class="au-step" data-step="1">
  <div class="au-grid2"><div class="au-f"><label class="ap-label" for="firstName">${R('form.first_name.label')}</label><input class="ap-input au-in" id="firstName" name="firstName" autocomplete="given-name" placeholder="${R('form.first_name.placeholder')}">${err('firstName')}</div>
  <div class="au-f"><label class="ap-label" for="lastName">${R('form.last_name.label')}</label><input class="ap-input au-in" id="lastName" name="lastName" autocomplete="family-name" placeholder="${R('form.last_name.placeholder')}">${err('lastName')}</div></div>
  <div class="au-f"><label class="ap-label" for="email">${R('form.email.label')}</label><div class="au-sugwrap"><input class="ap-input au-in" id="email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="${R('form.email.placeholder')}" aria-autocomplete="list" aria-controls="email-sug" aria-expanded="false"><ul class="au-sug" id="email-sug" role="listbox" hidden></ul></div>${err('email')}</div>
  <div class="au-f"><label class="ap-label" for="phone">${R('form.phone.label')}</label><div class="au-phone"><label class="au-cc"><span class="au-cc-flag" data-cc-flag>VN</span><span data-cc-dial>+84</span>${icon('chevronDown')}<select name="country" data-cc aria-label="Country code">${opts}</select></label><input class="au-phone-in" id="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="${R('form.phone.placeholder')}"></div>${err('phone')}</div>
  <div class="au-f"><label class="ap-label" for="telegram">${R('form.telegram_username.label')} <small>${R('form.optional')}</small></label><div class="au-at"><span>@</span><input class="ap-input au-in" id="telegram" name="telegram_username" autocomplete="off" placeholder="${R('form.telegram_username.placeholder')}"></div></div>
</div>`;
  const step2 = `<div class="au-step" data-step="2" hidden>
  <p class="au-step-t">${R('form.password.title')}</p><p class="au-step-d">${R('form.password.subtitle')}</p>
  ${pwField('password', 'password', t('auth/register:form.password.label'), t('auth/register:form.password.placeholder'), 'new-password')}
  <ul class="au-rules" data-rules aria-label="${R('form.password.requirements')}">${pw}</ul>
  ${pwField('confirmPassword', 'confirmPassword', t('auth/register:form.confirm_password.label'), t('auth/register:form.confirm_password.placeholder'), 'new-password')}
  <div class="au-f"><label class="ap-label" for="referralCode">${R('form.referral_code.label')} <small>${R('form.referral_code.optional')}</small></label><input class="ap-input au-in" id="referralCode" name="referralCode" autocomplete="off" placeholder="${R('form.referral_code.placeholder')}"></div>
  <label class="au-check"><input type="checkbox" name="terms" data-terms><span class="au-check-b" aria-hidden="true">${icon('check')}</span><span>${R('form.terms')}</span></label>${err('terms')}
</div>`;
  const form = `<form class="au-form" data-register novalidate>${step1}${step2}
  <div class="au-dots" aria-hidden="true"><i class="is-on" data-dot="1"></i><i data-dot="2"></i></div>
  <div class="au-btns"><button type="button" class="ap-btn-ghost au-prev" data-prev hidden>${R('actions.back')}</button><button type="button" class="ap-btn au-submit" data-next>${R('form.next')}</button><button type="submit" class="ap-btn au-submit" data-create hidden data-l-busy="${R('form.submitting')}">${R('form.submit')}</button></div>
  <p class="au-alt is-sm">${R('footer.have_account')} <a href="${appUrl(lang, '/login')}">${R('footer.sign_in')}</a></p>
  <p class="au-alt is-sm"><a href="${appUrl(lang, '/forgot-password')}" class="is-muted">${R('form.forgot_password')}</a></p>
  <span data-msgs data-first-required="${R('errors.first_name_required')}" data-last-required="${R('errors.last_name_required')}" data-email-required="${R('errors.email_required')}" data-email-invalid="${R('errors.email_invalid')}" data-phone-required="${R('errors.phone_required')}" data-phone-invalid="${R('errors.phone_invalid')}" data-pw-min="${R('errors.password_min')}" data-pw-upper="${R('errors.password_uppercase')}" data-pw-lower="${R('errors.password_lowercase')}" data-pw-number="${R('errors.password_number')}" data-confirm-required="${R('errors.confirm_password_required')}" data-mismatch="${R('errors.passwords_not_match')}" data-terms="${R('errors.terms_required_message')}" data-failed="${R('errors.registration_failed_generic')}" data-ok="${R('errors.registration_success_verify')}" ${['email', 'link', 'symbols', 'digits', 'no_letter', 'reserved', 'too_long'].map((k) => `data-name-${k.replace('_', '-')}="${esc(t('name:' + k))}"`).join(' ')} hidden></span>
</form>`;
  return `${bg}${top(lang, t)}<main id="main" class="au-wrap"><div class="au-card is-split" data-auth="register">
<section class="au-side"><div class="au-panel" data-panel>${brand(lang)}<h1 class="au-title">${R('title')}</h1><p class="au-sub">${R('subtitle')}</p>${alertBox}${demoNote(t)}
${googleLink(lang, t('auth/register:google.continue'))}<div class="au-or is-text"><span>${R('google.or')}</span></div>${form}</div></section>
${hero(t)}</div></main>`;
}

function simpleCard(lang, kind, inner) {
  const t = T(lang);
  return `${bg}${top(lang, t)}<main id="main" class="au-wrap"><div class="au-card is-single" data-auth="${kind}"><div class="au-panel">${brand(lang)}${inner}</div></div></main>`;
}

function forgotPage(lang) {
  const t = T(lang); const F = (k, v) => esc(t('auth/forgot-password:' + k, v)); const L = (k, v) => esc(t('auth/login:' + k, v));
  return simpleCard(lang, 'forgot', `<h1 class="au-title">${F('title')}</h1><p class="au-sub">${F('footer.remember')} <a href="${appUrl(lang, '/login')}" class="au-link">${F('footer.back_to_login')}</a></p>${alertBox}${demoNote(t)}
<form class="au-form" data-forgot novalidate><p class="au-lead">${F('subtitle')}</p>
<div class="au-f"><label class="ap-label" for="email">${F('form.email.label')}</label><input class="ap-input au-in" id="email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="${F('form.email.placeholder')}">${err('email')}</div>
<button type="submit" class="ap-btn au-submit" data-l-busy="${F('form.submitting')}">${F('form.submit')}</button></form>
<div class="au-done" data-done hidden><span class="au-done-ic">${icon('mail')}</span><h2 class="au-done-t">${L('forgot_password.check_email')}</h2><p class="au-done-d">${L('forgot_password.success_message')}</p><p class="au-done-tip">${L('forgot_password.spam_tip')}</p>
<button type="button" class="ap-btn-ghost au-resend" data-resend data-l="${L('forgot_password.resend')}" data-l-in="${L('forgot_password.resend_in', { time: '{s}' })}">${L('forgot_password.resend')}</button><a href="${appUrl(lang, '/login')}" class="au-link">${L('forgot_password.back_to_login')}</a></div>
<span data-msgs data-email-required="${F('errors.email_required')}" data-email-invalid="${F('errors.email_invalid')}" data-not-found="${L('forgot_password.not_found')}" data-failed="${F('errors.send_failed')}" data-ok="${F('success.email_sent')}" hidden></span>`);
}

function resetPage(lang) {
  const t = T(lang); const P = (k, v) => esc(t('auth/reset-password:' + k, v));
  return simpleCard(lang, 'reset', `<h1 class="au-title">${P('title')}</h1><p class="au-sub">${P('footer.remember')} <a href="${appUrl(lang, '/login')}" class="au-link">${P('footer.sign_in')}</a></p>${alertBox}${demoNote(t)}
<form class="au-form" data-reset novalidate><p class="au-lead">${P('subtitle')}</p>
${pwField('password', 'password', t('auth/reset-password:form.password.label'), t('auth/reset-password:form.password.placeholder'), 'new-password')}
${pwField('confirmPassword', 'confirmPassword', t('auth/reset-password:form.confirm_password.label'), t('auth/reset-password:form.confirm_password.placeholder'), 'new-password')}
<button type="submit" class="ap-btn au-submit" data-l-busy="${P('form.submitting')}">${P('form.submit')}</button></form>
<span data-msgs data-pw-required="${P('errors.password_required')}" data-pw-min="${P('errors.password_min')}" data-confirm-required="${P('errors.confirm_required')}" data-mismatch="${P('errors.passwords_not_match')}" data-invalid-token="${P('errors.invalid_token')}" data-failed="${P('errors.failed')}" data-done="${P('success.done')}" data-redirect="${P('success.redirect')}" hidden></span>`);
}

function verifyPage(lang) {
  const t = T(lang); const G = (k, v) => esc(t('common:email_gate.' + k, v));
  return simpleCard(lang, 'verify', `<div class="au-2fa-ic">${icon('mail')}</div><h1 class="au-title">${G('title')}</h1><p class="au-sub">${G('subtitle')}</p>${alertBox}${demoNote(t)}
<form class="au-form" data-verify novalidate><p class="au-lead">${G('hint')} <b data-v-email></b></p>
<div class="au-f"><input class="ap-input au-in au-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="${G('placeholder')}" aria-label="${G('placeholder')}">${err('code')}</div>
<button type="submit" class="ap-btn au-submit">${G('submit')}</button>
<button type="button" class="au-link" data-v-resend data-l="${G('resend')}" data-l-in="${G('resend_in', { s: '{s}' })}">${G('resend')}</button>
<a href="${appUrl(lang, '/logout')}" class="au-link is-muted">${G('logout')}</a></form>
<span data-msgs data-invalid="${G('invalid')}" data-sent="${G('sent')}" data-send-failed="${G('send_failed')}" data-verified="${G('verified')}" hidden></span>`);
}

function completePage(lang) {
  const t = T(lang); const C = (k, v) => esc(t('auth/complete-profile:' + k, v));
  const opts = COUNTRIES.map(([c, vi, en]) => `<option value="${c}">${esc(lang === 'vi' ? vi : en)}</option>`).join('');
  return simpleCard(lang, 'complete', `<h1 class="au-title">${C('title')}</h1><p class="au-sub">${C('subtitle')}</p>${alertBox}
<form class="au-form" data-complete novalidate>
<div class="au-grid2"><div class="au-f"><label class="ap-label" for="firstName">${esc(t('auth/register:form.first_name.label'))}</label><input class="ap-input au-in" id="firstName" name="firstName" autocomplete="given-name">${err('firstName')}</div>
<div class="au-f"><label class="ap-label" for="lastName">${esc(t('auth/register:form.last_name.label'))}</label><input class="ap-input au-in" id="lastName" name="lastName" autocomplete="family-name">${err('lastName')}</div></div>
<div class="au-f"><label class="ap-label" for="country">${C('form.country.label')}</label><select class="ap-input au-in" id="country" name="country"><option value="">${C('form.country.placeholder')}</option>${opts}</select>${err('country')}</div>
<div class="au-f"><label class="ap-label" for="birth">${C('form.birth.label')}</label><input class="ap-input au-in" id="birth" name="birth" type="date">${err('birth')}</div>
<div class="au-f"><span class="ap-label">${C('form.gender.label')}</span><div class="au-seg" role="radiogroup">${['male', 'female', 'other'].map((g) => `<label><input type="radio" name="gender" value="${g}"><span>${C('form.gender.' + g)}</span></label>`).join('')}</div>${err('gender')}</div>
<button type="submit" class="ap-btn au-submit">${C('form.submit')}</button></form>
<span data-msgs data-first-required="${C('errors.first_name_required')}" data-last-required="${C('errors.last_name_required')}" data-country="${C('errors.country_required')}" data-gender="${C('errors.gender_required')}" data-birth="${C('errors.birth_invalid')}" data-failed="${C('errors.failed')}" data-ok="${C('success')}" ${['email', 'link', 'symbols', 'digits', 'no_letter', 'reserved', 'too_long'].map((k) => `data-name-${k.replace('_', '-')}="${esc(t('name:' + k))}"`).join(' ')} hidden></span>`);
}

function busyPage(lang, kind, text) {
  const t = T(lang);
  return `${bg}<main id="main" class="au-wrap"><div class="au-busy" data-auth="${kind}"><span class="au-spin" aria-hidden="true"></span><p>${esc(text)}</p><a href="${appUrl(lang, '/login')}" class="au-link" data-busy-back hidden>${esc(t('auth/login:google.back'))}</a></div></main>`;
}

const page = (ctx, lang, path, title, body, kind) => authPage(ctx, {
  lang, path, title: `${title} | BackComTrader`, body, css: ['/assets/css/app/auth.css'], modules: ['/assets/js/app/auth.js'], i18n: NS, bodyClass: `au-page au-${kind}`,
});

export default async (ctx) => {
  const out = [];
  await forLangs((lang) => {
    const t = T(lang);
    out.push(page(ctx, lang, '/login', t('auth/login:meta.title'), loginPage(lang), 'login'));
    out.push(page(ctx, lang, '/register', t('auth/register:title'), registerPage(lang), 'register'));
    out.push(page(ctx, lang, '/forgot-password', t('auth/forgot-password:title'), forgotPage(lang), 'forgot'));
    for (const p of ['/reset-password', '/auth/reset-password']) out.push(page(ctx, lang, p, t('auth/reset-password:meta.title'), resetPage(lang), 'reset'));
    for (const p of ['/verify-email', '/auth/verify-email']) out.push(page(ctx, lang, p, t('common:email_gate.title'), verifyPage(lang), 'verify'));
    for (const p of ['/complete-profile', '/auth/complete-profile']) out.push(page(ctx, lang, p, t('auth/complete-profile:title'), completePage(lang), 'complete'));
    out.push(page(ctx, lang, '/auth/google', t('auth/login:google.title'), busyPage(lang, 'google', t('auth/login:google.signing_in')), 'google'));
    for (const p of ['/logout', '/auth/logout']) out.push(page(ctx, lang, p, t('dashboard/navigation:menu.sign_out'), busyPage(lang, 'logout', t('auth/logout:signing_out')), 'logout'));
    out.push(page(ctx, lang, '/', 'BackComTrader App', busyPage(lang, 'root', t('app:loading')), 'root'));
  });
  return out;
};
