/* BackComTrader app — auth pages runtime (ES module). OWNER: app builder 1.
 * Ports the source app pages_login / pages_register / forgot / reset / verify-email / complete-profile / auth/google /
 * auth/logout (REA ledger APP-126…APP-130). All network calls go through api.js (demo fallback included).
 * Pure helpers exported for the parity suite: safeCallback, phoneRule, loginErrors.
 */
import { api, auth, lang, uiLang, boot, appHref, ls, ss, rules, isDemo } from './api.js';
import { toast } from './shell.js';

const D = document, W = window;
const $ = (s, r = D) => r.querySelector(s);
const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
const root = $('[data-auth]');
const kind = root && root.dataset.auth;
const q = new URLSearchParams(location.search);
const msgs = () => ($('[data-msgs]') || { dataset: {} }).dataset;
// sign-in / sign-up pages: drop the public header's cached signed-out answer (assets/js/site-auth.js, 60 s)
if (root) { try { sessionStorage.removeItem('bct_me_v1'); } catch (e) { /* storage blocked */ } }

// ------------------------------------------------------------------------------------------------ helpers
/** The trading chart (all hub tabs live on it). Its callback is honoured for everyone, admins included. */
const CHART_RE = /^\/(vi|en)\/tools\/chart(\/|$|\?|#)/;
/** callbackUrl must be a same-origin app, admin or chart path; anything else falls back to the dashboard. */
export function safeCallback(cb) {
  const v = String(cb || '');
  if (!/^\/(?!\/)/.test(v) || /\\/.test(v) || /^\/api\//.test(v)) return appHref('/dashboard');
  if (/^\/(?:vi\/)?app(\/|$|\?|#)/.test(v) || /^\/(?:vi\/|en\/)?admin(\/|$|\?|#)/.test(v)) return v;
  if (CHART_RE.test(v)) return v; // the chart requires sign-in: nginx sends visitors here with ?callbackUrl=/vi/tools/chart…
  if (/^\/dashboard/.test(v)) return appHref(v.replace(/^\/dashboard/, '') || '/dashboard'); // source-style paths
  return appHref('/dashboard');
}
/** The legacy local account signs in with this username (see server/lib/roles.mjs). */
export const LOCAL_ADMIN_USERNAME = 'administrator';
/** Login form errors (zod schema of pages_login): e-mail (or the local admin username) required + FH regex, password required. */
export function loginErrors(email, password) {
  const e = {}; const v = String(email || '').trim();
  if (!v) e.email = 'email_required'; else if (v.toLowerCase() !== LOCAL_ADMIN_USERNAME && !rules.EMAIL_RE.test(v)) e.email = 'email_invalid';
  if (!password) e.password = 'password_required';
  return e;
}
const PHONE_LEN = { VN: [9, 10], US: [10, 10], CA: [10, 10], GB: [10, 10], SG: [8, 8], TH: [8, 9], ID: [9, 12], MY: [9, 10], PH: [10, 10], KH: [8, 9], LA: [8, 10], AU: [9, 9], JP: [10, 10], KR: [9, 10], CN: [11, 11], TW: [9, 9], HK: [8, 8], IN: [10, 10], AE: [9, 9], DE: [10, 11], FR: [9, 9], RU: [10, 10], TR: [10, 10], NG: [10, 10], BR: [10, 11] };
/** Phone rule (stand-in for libphonenumber isValid): national digits for the country, E.164 ≤ 15 digits, ≤ 32 chars. */
export function phoneRule(country, dial, raw) {
  const digits = String(raw || '').replace(/[\s().-]/g, '');
  if (!digits) return { ok: false, code: 'required' };
  if (!/^\+?\d+$/.test(digits)) return { ok: false, code: 'invalid' };
  let nat = digits.replace(/^\+/, '');
  if (digits.startsWith('+')) { if (!nat.startsWith(dial)) return { ok: false, code: 'invalid' }; nat = nat.slice(dial.length); }
  nat = nat.replace(/^0+/, '');
  const [a, b] = PHONE_LEN[country] || [6, 14];
  const e164 = `+${dial}${nat}`;
  if (nat.length < a || nat.length > b || e164.length - 1 > 15 || e164.length > 32) return { ok: false, code: 'invalid' };
  return { ok: true, e164 };
}
function setErr(name, text) {
  const p = $(`[data-err="${name}"]`); if (!p) return;
  p.textContent = text || ''; p.hidden = !text;
  const input = D.getElementsByName(name)[0] || D.getElementById(name);
  if (input) input.setAttribute('aria-invalid', text ? 'true' : 'false');
}
function clearErrs() { $$('[data-err]').forEach((p) => { p.hidden = true; p.textContent = ''; }); $$('[aria-invalid=true]').forEach((i) => i.setAttribute('aria-invalid', 'false')); }
function alertMsg(text, type = 'error', action) {
  const a = $('[data-alert]'); if (!a) { toast(text, { type }); return; }
  a.hidden = !text; a.className = 'au-alert is-' + type; $('[data-alert-text]', a).textContent = text || '';
  const b = $('[data-alert-act]', a);
  if (action) { b.hidden = false; b.textContent = action.label; b.onclick = action.run; } else { b.hidden = true; b.onclick = null; }
}
function busy(btn, on) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; if (btn.dataset.lBusy) btn.textContent = btn.dataset.lBusy; }
  else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
}
function showDemoNote() { const n = $('[data-demo-note]'); if (n && isDemo()) n.hidden = false; }
W.addEventListener('bct:demo', showDemoNote);

// password eye toggles
D.addEventListener('click', (e) => {
  const b = e.target.closest('[data-eye-for]'); if (!b) return;
  const i = D.getElementById(b.dataset.eyeFor); const show = i.type === 'password';
  i.type = show ? 'text' : 'password'; b.classList.toggle('is-on', show);
});

// mobile intro step (login, register): shown < 1024 px unless ?skipIntro=true
function initIntro() {
  const intro = $('[data-intro]'); if (!intro) return;
  const back = $('[data-intro-back]');
  const show = (on) => { root.classList.toggle('is-intro', on); if (back) back.hidden = on || W.innerWidth >= 1024; };
  const returning = q.has('google_error') || q.has('error') || q.get('two_factor') === '1' || q.get('2fa') === '1';
  const skip = returning || q.get('skipIntro') === 'true' || W.innerWidth >= 1024;
  show(!skip);
  $('[data-intro-go]').addEventListener('click', () => { show(false); const f = $('[data-panel] input'); if (f) f.focus(); });
  if (back) back.addEventListener('click', () => show(true));
}

// email domain suggestions (login + register)
function initSuggest(input) {
  const list = $('#email-sug'); if (!input || !list) return;
  const clear = $('[data-clear="email"]');
  let items = [], idx = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); idx = -1; };
  const render = () => {
    items = rules.emailSuggest(input.value);
    if (clear) clear.hidden = !input.value;
    if (!items.length || D.activeElement !== input) { close(); return; }
    list.innerHTML = items.map((s, i) => `<li role="option" id="sug-${i}" data-sug="${s}"${i === idx ? ' aria-selected="true"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/></svg><span>${s.replace(/[&<>]/g, '')}</span></li>`).join('');
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('input', () => { idx = -1; render(); });
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(items.length - 1, idx + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); render(); }
    else if (e.key === 'Enter' && idx >= 0) { e.preventDefault(); input.value = items[idx]; close(); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('mousedown', (e) => { const li = e.target.closest('[data-sug]'); if (li) { e.preventDefault(); input.value = li.dataset.sug; close(); input.dispatchEvent(new Event('input')); } });
  if (clear) clear.addEventListener('click', () => { input.value = ''; clear.hidden = true; input.focus(); input.dispatchEvent(new Event('input')); });
}

// Keep OAuth as a user-initiated navigation, including in the installed web app.
function initGoogle({ remember, referral } = {}) {
  const link = $('[data-google]');
  const callback = q.get('callbackUrl');
  function updateLink() {
    if (q.get('demo') === '1' || ss.get('bct_mode') === 'demo') {
      const params = new URLSearchParams({ demo: '1' });
      if (callback) params.set('callbackUrl', safeCallback(callback));
      link.href = appHref('/auth/google') + '?' + params;
      return;
    }
    link.href = auth.googleStartUrl({
      remember: remember?.checked ?? true,
      ref: referral?.value.trim(),
      next: callback ? safeCallback(callback) : '',
    });
  }
  updateLink();
  remember?.addEventListener('change', updateLink);
  referral?.addEventListener('input', updateLink);
  link.addEventListener('click', updateLink);
}

/** Where to go after sign-in: an explicit callbackUrl wins; otherwise admins land on the admin panel, users on the dashboard. */
async function nextUrl(user, cbOverride) {
  // Admins land on the admin panel from every login form. Preserve admin deep links and chart return URLs.
  let u = user && (user.role || (user.user && user.user.role)) ? user : null;
  if (!u) u = await auth.me(true).catch(() => null);
  const role = u && (u.role || (u.user && u.user.role));
  const isAdmin = role === 'admin' || role === 'staff' || role === 'editor' || (u && (u.is_admin || u.root));
  const cb = cbOverride || q.get('callbackUrl');
  if (isAdmin) {
    if (cb && /^\/(?:[a-z]{2}\/)?admin(\/|$|\?|#)/.test(cb)) return cb;
    if (cb && CHART_RE.test(cb) && !/\\/.test(cb)) return cb;
    const l = boot.lang;
    if (l === 'vi' || !l) return /^\/(en|app)\b/.test(location.pathname) && !/^\/vi\//.test(location.pathname) && document.documentElement.lang.startsWith('en') ? '/en/admin' : '/admin';
    return (boot.adminLangs || []).includes(l) ? `/${l}/admin` : '/en/admin';
  }
  return safeCallback(cb || '');
}
async function redirectIfSignedIn() {
  const u = await auth.me();
  if (u) location.replace(await nextUrl(u));
  return u;
}

// ------------------------------------------------------------------------------------------------ login (APP-126)
function initLogin() {
  initIntro(); showDemoNote();
  const form = $('[data-login]'), m = msgs();
  const email = form.elements.email, pw = form.elements.password, remember = $('[data-remember]');
  remember.checked = ls.get('rememberMe') !== 'false'; // "Ghi nhớ đăng nhập" defaults to ON (365-day refresh token)
  remember.addEventListener('change', () => { ls.set('rememberMe', String(remember.checked)); });
  initSuggest(email); initGoogle({ remember });
  // ?google_error (source) and ?error (backend v1) messages, ?verified=1
  const ge = q.get('google_error') || ({ google_access_denied: 'cancelled', google_state: 'failed', google_failed: 'failed', google_email_unverified: 'unverified', account_disabled: 'suspended', too_many_requests: 'throttled' })[q.get('error') || ''];
  if (ge) alertMsg(m['g' + ge[0].toUpperCase() + ge.slice(1)] || m.gFailed);
  if (q.get('verified') === '1') alertMsg(m.success, 'ok');
  const temp = ss.get('pending_2fa_token');
  if (temp && q.get('2fa') === '1') show2fa(temp);
  // Google sign-in of a 2FA account: the API keeps the pending sign-in in a short cookie and sends ?two_factor=1
  // (POST /api/2fa/verify reads that cookie when temp_token is empty)
  else if (q.get('two_factor') === '1') show2fa(temp || '');
  redirectIfSignedIn();
  email.addEventListener('input', () => setErr('email', '')); pw.addEventListener('input', () => setErr('password', ''));
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs(); alertMsg('');
    const errs = loginErrors(email.value, pw.value);
    const text = { email_required: m.emailRequired, email_invalid: m.emailInvalid, password_required: m.passwordRequired };
    if (Object.keys(errs).length) { for (const [k, v] of Object.entries(errs)) setErr(k, text[v]); return; }
    const btn = $('button[type=submit]', form); busy(btn, true);
    const r = await auth.login(email.value.trim(), pw.value, remember.checked);
    busy(btn, false); showDemoNote();
    if (r.ok && r.data && r.data.two_factor_required) { ss.set('pending_2fa_token', r.data.temp_token); show2fa(r.data.temp_token); return; }
    if (r.ok) { toast(m.success); location.assign(await nextUrl(r.data && r.data.user)); return; }
    if (r.message === 'email_not_verified' || /not verified/i.test(r.message || '')) {
      alertMsg(m.unverified, 'warn', { label: m.verifyNow, run: async () => { await auth.resendVerification(email.value.trim()); location.assign(appHref('/verify-email') + '?email=' + encodeURIComponent(email.value.trim())); } });
      return;
    }
    if (r.status === 0) { alertMsg(m.network); return; }
    if (r.errors && r.errors.email && r.status === 422) { setErr('email', m.emailInvalid); return; }
    alertMsg(r.status === 429 ? m.gThrottled : m.invalid);
  });
}
function show2fa(temp) {
  const f = $('[data-2fa]'); const loginStep = $('[data-step-login]');
  loginStep.hidden = true; f.hidden = false;
  const input = f.elements.code, sp = $('span[data-l-code-req]', f).dataset, label = $('[data-code-label]', f), tog = $('[data-toggle-rec]', f), hint = $('[data-rec-hint]', f);
  let rec = false;
  const mode = () => {
    input.value = ''; input.maxLength = rec ? 10 : 6; input.inputMode = rec ? 'text' : 'numeric'; input.placeholder = rec ? input.dataset.lPhRec : input.dataset.lPhApp;
    label.textContent = rec ? label.dataset.lRec : label.dataset.lApp; tog.textContent = rec ? tog.dataset.lApp : tog.dataset.lRec; hint.hidden = !rec; setErr('code', '');
  };
  tog.onclick = () => { rec = !rec; mode(); input.focus(); };
  input.oninput = () => { input.value = rec ? input.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 10) : input.value.replace(/\D/g, '').slice(0, 6); setErr('code', ''); };
  $('[data-2fa-back]', f).onclick = () => { ss.del('pending_2fa_token'); f.hidden = true; loginStep.hidden = false; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (rec ? !rules.RECOVERY_RE.test(v) : !rules.OTP_RE.test(v)) { setErr('code', rec ? sp.lRecReq : sp.lCodeReq); return; }
    const btn = $('button[type=submit]', f); busy(btn, true);
    const r = await auth.verify2fa(temp, v, rec); busy(btn, false);
    if (r.ok) { ss.del('pending_2fa_token'); const nx = r.data && r.data.next; location.assign(nx && !q.get('callbackUrl') ? await nextUrl(r.data && r.data.user, nx) : await nextUrl(r.data && r.data.user)); return; }
    setErr('code', sp.lInvalid);
  };
  mode(); input.focus();
}

// ------------------------------------------------------------------------------------------------ register (APP-127)
function initRegister() {
  showDemoNote();
  const form = $('[data-register]'), m = msgs(), el = form.elements;
  const ref = q.get('referral_code') || q.get('ref'); if (ref) el.referralCode.value = ref;
  try { const tg = JSON.parse(ls.get('telegram_user') || 'null'); if (tg && tg.username) el.telegram_username.value = tg.username; } catch (e) {}
  initSuggest(el.email); initGoogle({ referral: el.referralCode });
  redirectIfSignedIn();
  const cc = $('[data-cc]'), phone = D.getElementById('phone');
  const syncCc = () => { const o = cc.selectedOptions[0]; $('[data-cc-dial]').textContent = '+' + o.dataset.dial; $('[data-cc-flag]').textContent = cc.value; };
  cc.addEventListener('change', syncCc); syncCc();
  const nameMsg = (code) => m['name' + code.split('_').map((s) => s[0].toUpperCase() + s.slice(1)).join('')];
  let step = 1, submitting = false;
  const next = $('[data-next]'), create = $('[data-create]'), prev = $('[data-prev]');
  const step1Ready = () => el.firstName.value.trim().length > 0 && el.lastName.value.trim().length > 0 && rules.ASCII_RE.test(el.email.value.trim()) && rules.EMAIL_RE.test(el.email.value.trim());
  const pwState = () => rules.pwChecklist(el.password.value);
  const step2Ready = () => { const c = pwState(); return c.min && c.upper && c.lower && c.number && el.password.value === el.confirmPassword.value && el.terms.checked; };
  const sync = () => {
    next.disabled = !step1Ready();
    const c = pwState(); $$('[data-rule]').forEach((li) => li.classList.toggle('is-ok', !!c[li.dataset.rule]));
    create.disabled = submitting || !step2Ready();
  };
  form.addEventListener('input', (e) => { if (e.target.name) setErr(e.target.name, ''); if (e.target.id === 'phone') setErr('phone', ''); sync(); });
  form.addEventListener('change', sync);
  const go = (n) => {
    step = n;
    $$('[data-step]').forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
    $$('[data-dot]').forEach((d) => d.classList.toggle('is-on', Number(d.dataset.dot) === n));
    next.hidden = n !== 1; create.hidden = n !== 2; prev.hidden = n !== 2;
    const f = $(`[data-step="${n}"] input`); if (f) f.focus();
  };
  const validate1 = () => {
    clearErrs(); let ok = true;
    for (const [name, req] of [['firstName', m.firstRequired], ['lastName', m.lastRequired]]) {
      const v = el[name].value; if (!v.trim()) { setErr(name, req); ok = false; continue; }
      const code = rules.nameRule(v); if (code) { setErr(name, nameMsg(code)); ok = false; }
    }
    const em = el.email.value.trim();
    if (!em) { setErr('email', m.emailRequired); ok = false; } else if (!rules.ASCII_RE.test(em) || !rules.EMAIL_RE.test(em)) { setErr('email', m.emailInvalid); ok = false; }
    const ph = phoneRule(cc.value, cc.selectedOptions[0].dataset.dial, phone.value);
    if (!ph.ok) { setErr('phone', ph.code === 'required' ? m.phoneRequired : m.phoneInvalid); ok = false; }
    return ok ? ph.e164 : null;
  };
  next.addEventListener('click', () => { if (validate1()) go(2); });
  prev.addEventListener('click', () => go(1));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (step === 1) { if (validate1()) go(2); return; }
    clearErrs();
    const c = pwState(); const p = el.password.value;
    if (!c.min) setErr('password', m.pwMin); else if (!c.upper) setErr('password', m.pwUpper); else if (!c.lower) setErr('password', m.pwLower); else if (!c.number) setErr('password', m.pwNumber);
    if (!el.confirmPassword.value) setErr('confirmPassword', m.confirmRequired); else if (el.confirmPassword.value !== p) setErr('confirmPassword', m.mismatch);
    if (!el.terms.checked) setErr('terms', m.terms);
    if (!step2Ready()) return;
    const e164 = validate1(); if (!e164) { go(1); return; }
    const body = { first_name: rules.normName(el.firstName.value), last_name: rules.normName(el.lastName.value), email: el.email.value.trim(), phone: e164, telegram_username: el.telegram_username.value.trim().replace(/^@/, '') || undefined, password: p, password_confirmation: el.confirmPassword.value, referral_code: el.referralCode.value.trim() || undefined, locale: uiLang };
    submitting = true;
    form.setAttribute('aria-busy', 'true');
    busy(create, true);
    let r;
    try { r = await auth.register(body); }
    catch { alertMsg(m.failed); return; }
    finally {
      submitting = false;
      form.removeAttribute('aria-busy');
      busy(create, false); showDemoNote(); sync();
    }
    if (r.ok) {
      toast(m.ok);
      if (r.demo || (r.data && r.data.user && r.data.user.email_verified_at)) location.assign(appHref('/dashboard'));
      else location.assign(appHref('/verify-email') + '?email=' + encodeURIComponent(body.email));
      return;
    }
    const er = r.errors || {};
    const map = { first_name: 'firstName', last_name: 'lastName', email: 'email', phone: 'phone', password: 'password', password_confirmation: 'confirmPassword' };
    let shown = false;
    for (const [k, v] of Object.entries(er)) { if (map[k]) { setErr(map[k], Array.isArray(v) ? String(v[0]) : String(v)); shown = true; if (['first_name', 'last_name', 'email', 'phone'].includes(k)) go(1); } }
    if (!shown) alertMsg(typeof r.message === 'string' && r.status !== 0 ? r.message : m.failed);
  });
  sync(); go(1);
}

// ------------------------------------------------------------------------------------------------ forgot / reset (APP-128)
function initForgot() {
  showDemoNote();
  const form = $('[data-forgot]'), m = msgs(), email = form.elements.email;
  let until = 0, timer = 0;
  const done = $('[data-done]'), resend = $('[data-resend]');
  const tick = () => { const s = Math.ceil((until - Date.now()) / 1000); if (s > 0) { resend.disabled = true; resend.textContent = resend.dataset.lIn.replace('{s}', `0:${String(s).padStart(2, '0')}`); timer = setTimeout(tick, 1000); } else { resend.disabled = false; resend.textContent = resend.dataset.l; } };
  const send = async () => {
    const v = email.value.trim();
    const r = await auth.forgot(v); showDemoNote();
    if (r.ok) { form.hidden = true; done.hidden = false; alertMsg(''); until = Date.now() + 60000; clearTimeout(timer); tick(); return true; }
    if (r.status === 404 || (r.errors && r.errors.email && /not.?found|exist/i.test(String(r.errors.email)))) alertMsg(m.notFound); else if (r.errors && r.errors.email) setErr('email', m.emailInvalid); else alertMsg(m.failed);
    return false;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs();
    const v = email.value.trim();
    if (!v) { setErr('email', m.emailRequired); return; }
    if (!rules.EMAIL_RE.test(v)) { setErr('email', m.emailInvalid); return; }
    const btn = $('button[type=submit]', form); busy(btn, true); await send(); busy(btn, false);
  });
  resend.addEventListener('click', () => { if (!resend.disabled) send(); });
}
function initReset() {
  showDemoNote();
  const form = $('[data-reset]'), m = msgs(), el = form.elements;
  const token = q.get('token') || '', email = q.get('email') || '';
  if (!token) alertMsg(m.invalidToken);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs();
    let ok = true;
    if (!el.password.value) { setErr('password', m.pwRequired); ok = false; } else if (el.password.value.length < 8) { setErr('password', m.pwMin); ok = false; }
    if (!el.confirmPassword.value) { setErr('confirmPassword', m.confirmRequired); ok = false; } else if (el.confirmPassword.value !== el.password.value) { setErr('confirmPassword', m.mismatch); ok = false; }
    if (!ok) return;
    if (!token) { alertMsg(m.invalidToken); return; }
    const btn = $('button[type=submit]', form); busy(btn, true);
    const r = await auth.reset({ token, email, password: el.password.value, password_confirmation: el.confirmPassword.value });
    busy(btn, false); showDemoNote();
    if (r.ok) { alertMsg(`${m.done} ${m.redirect}`, 'ok'); btn.disabled = true; setTimeout(() => location.assign(appHref('/login')), 2000); return; }
    alertMsg(r.message === 'invalid_token' ? m.invalidToken : m.failed);
  });
}

// ------------------------------------------------------------------------------------------------ verify email (APP-5, common:email_gate)
async function initVerify() {
  showDemoNote();
  const form = $('[data-verify]'), m = msgs();
  const u = await auth.me();
  const email = (u && u.email) || q.get('email') || '';
  if (!u && !email) { location.replace(appHref('/login') + '?callbackUrl=' + encodeURIComponent(location.pathname)); return; }
  if (u && u.email_verified_at) { location.replace(appHref('/dashboard')); return; }
  $('[data-v-email]').textContent = email;
  if (q.get('error')) alertMsg(m.invalid);
  const resend = $('[data-v-resend]'); let until = 0, tm = 0;
  const tick = () => { const s = Math.ceil((until - Date.now()) / 1000); if (s > 0) { resend.disabled = true; resend.textContent = resend.dataset.lIn.replace('{s}', s); tm = setTimeout(tick, 1000); } else { resend.disabled = false; resend.textContent = resend.dataset.l; } };
  const send = async () => {
    const r = u ? await auth.sendEmailCode(email) : await auth.resendVerification(email);
    if (r.ok) { alertMsg(m.sent, 'ok'); until = Date.now() + 60000; clearTimeout(tm); tick(); if (u) ss.set('email_code_sent_' + u.id, '1'); } else alertMsg(m.sendFailed);
  };
  resend.addEventListener('click', () => { if (!resend.disabled) send(); });
  if (u && !ss.get('email_code_sent_' + u.id)) send();
  const input = form.elements.code;
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); setErr('code', ''); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!rules.OTP_RE.test(input.value)) { setErr('code', m.invalid); return; }
    const r = await auth.verifyEmailCode(email, input.value);
    if (r.ok) { toast(m.verified); await auth.me(true); location.assign(appHref('/dashboard')); } else setErr('code', m.invalid);
  });
}

// ------------------------------------------------------------------------------------------------ complete profile (APP-128)
async function initComplete() {
  const u = await auth.me();
  if (!u) { location.replace(appHref('/login') + '?callbackUrl=' + encodeURIComponent(location.pathname)); return; }
  const form = $('[data-complete]'), m = msgs(), el = form.elements;
  el.firstName.value = u.first_name || ''; el.lastName.value = u.last_name || ''; if (u.country) el.country.value = u.country; if (u.birth) el.birth.value = String(u.birth).slice(0, 10);
  const nameMsg = (code) => m['name' + code.split('_').map((s) => s[0].toUpperCase() + s.slice(1)).join('')];
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs(); let ok = true;
    for (const [name, req] of [['firstName', m.firstRequired], ['lastName', m.lastRequired]]) {
      const v = el[name].value; if (!v.trim()) { setErr(name, req); ok = false; continue; }
      const code = rules.nameRule(v, name === 'firstName' ? u.first_name : u.last_name); if (code) { setErr(name, nameMsg(code)); ok = false; }
    }
    if (!el.country.value) { setErr('country', m.country); ok = false; }
    if (!rules.birthRule(el.birth.value)) { setErr('birth', m.birth); ok = false; }
    const g = form.querySelector('input[name=gender]:checked');
    if (!g) { setErr('gender', m.gender); ok = false; }
    if (!ok) return;
    const r = await api.put('/api/user/profile', { first_name: rules.normName(el.firstName.value), last_name: rules.normName(el.lastName.value), country: el.country.value, birth: el.birth.value, gender: g.value });
    if (r.ok || r.demo) { toast(m.ok); location.assign(appHref('/dashboard')); } else alertMsg(m.failed);
  });
}

// ------------------------------------------------------------------------------------------------ google callback, logout, root
async function initGoogleCallback() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const body = {}; if (hash.get('h')) body.h = hash.get('h'); if (q.get('code')) body.code = q.get('code');
  if (q.get('error')) { location.replace(appHref('/login') + '?google_error=' + (q.get('error') === 'access_denied' ? 'cancelled' : 'failed')); return; }
  const r = await auth.googleExchange(body);
  if (r.ok && r.data && r.data.two_factor_required) { ss.set('pending_2fa_token', r.data.temp_token); location.replace(appHref('/login') + '?2fa=1'); return; }
  if (r.ok) { location.replace(safeCallback(q.get('callbackUrl'))); return; }
  const back = $('[data-busy-back]'); if (back) back.hidden = false;
  location.replace(appHref('/login') + '?google_error=' + encodeURIComponent((r.data && r.data.code) || 'failed'));
}
async function initLogout() { await auth.logout(); location.replace(appHref('/login')); }
async function initRoot() { const u = await auth.me(); location.replace(u ? appHref('/dashboard') : appHref('/login')); }

const INIT = { login: initLogin, register: initRegister, forgot: initForgot, reset: initReset, verify: initVerify, complete: initComplete, google: initGoogleCallback, logout: initLogout, root: initRoot };
if (INIT[kind]) INIT[kind]();
