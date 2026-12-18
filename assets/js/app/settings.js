/* BackComTrader /app — Settings runtime: profile, security (password, email, 2FA), withdrawal wallets, Telegram, emails.
 * OWNER: app builder 2. Ports of pages_dashboard_settings_* (ledger APP-117…APP-122; vectors APP-V200…V210).
 * Demo only until the backend exists: writes go through api.js and land in demoDb in demo mode.
 */
import { api, auth, t, lang, uiLang, appHref, registerMock, loadMock, demoDb, fmt, ls } from './api.js';
import { ready, switchLanguage } from './shell.js';
import { $, $$, h, ok, err, copy, modal, ICON } from './tools.js';

// ============================================================================ pure logic (exact source ports)
const NAME_RESERVED = /\b(?:backcomtrader|backcom|gemback|ibhub|admin|administrator|support|official|moderator|cskh)\b|hỗ trợ|quản trị|chính thức/iu;
const NAME_CTRL = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g;
const NAME_SYM = /[<>"`{}[\]\\|=^~*#$%;]/;
const NAME_LINK = /https?:|:\/\/|www\.|[\p{L}\p{N}]\.[\p{L}]{2,}/iu;
export const nameNorm = (e) => String(e ?? '').normalize('NFC').replace(NAME_CTRL, '').replace(/\s+/g, ' ').trim();
/** Name rule GC (register module GC; APP-119): null = ok, else email | link | symbols | digits | no_letter | reserved | too_long.
 *  BackComTrader adds "backcomtrader" to the reserved words. An unchanged current value is accepted. */
export function nameIssue(e, current, max = 50) {
  const s = nameNorm(e);
  if (!s) return null;
  if (current != null && s === nameNorm(current)) return null;
  if (s.includes('@')) return 'email';
  if (NAME_LINK.test(s)) return 'link';
  if (NAME_SYM.test(s)) return 'symbols';
  if ((s.match(/\d/g) ?? []).length >= 5) return 'digits';
  if (!/\p{L}/u.test(s)) return 'no_letter';
  if (NAME_RESERVED.test(s)) return 'reserved';
  if (s.length > max) return 'too_long';
  return null;
}
/** Change password (security L100-112): required, min 8, confirm must match. */
export function passwordIssue({ identity, password, confirm }) {
  if (!identity || !password || !confirm) return 'required';
  if (password.length < 8) return 'min_length';
  if (password !== confirm) return 'mismatch';
  return null;
}
export const otpOk = (s) => /^\d{6}$/.test(String(s || ''));
/** 2FA disable: 6 digits, or a recovery code (>= 6 chars when toggled; sanitised to A-Z0-9, max 10). */
export const sanitizeRecovery = (s) => String(s ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
export const twoFaOk = (s, recovery) => (recovery ? sanitizeRecovery(s).length >= 6 : /^\d{6}$/.test(String(s || '')));
/** Whitelist add (wallets L280-400): address trimmed required, label <= 100. */
export function walletIssue({ address, label }) {
  if (!String(address || '').trim()) return { address: 'address_required' };
  if (String(label || '').length > 100) return { label: 'label_max' };
  return null;
}
/** Internal-transfer networks (wallets L160-175): x_internal_transfer or internal_transfer_x -> x_internal_transfer. */
export const isInternal = (k) => /_internal_transfer$|^internal_transfer_/i.test(String(k || ''));
export const normNet = (k) => { const m = /^internal_transfer_(.+)$/i.exec(String(k || '')); return m ? `${m[1]}_internal_transfer` : String(k || ''); };
export const shortAddr = (e) => (e.length > 18 ? `${e.slice(0, 8)}…${e.slice(-6)}` : e);
export const logic = { nameIssue, nameNorm, passwordIssue, otpOk, sanitizeRecovery, twoFaOk, walletIssue, isInternal, normNet, shortAddr };

// ============================================================================ demo handlers (mock/settings.json + demoDb)
const M = () => loadMock('settings');
const md = async (k) => (await M())[k].data;
const prof = () => demoDb.get('profile', {}) || {};
const setProf = (o) => demoDb.set('profile', { ...prof(), ...o });
registerMock('GET', '/api/countries', async () => ({ data: await md('GET /countries') }));
registerMock('GET', '/api/geo/country', async () => ({ data: await md('GET /geo/country') }));
registerMock('PUT', '/api/user/profile', async ({ body }) => {
  const errors = {};
  for (const k of ['first_name', 'last_name']) { const v = nameNorm(body[k]); if (!v) errors[k] = ['required']; else if (v.length > 255) errors[k] = ['max']; }
  if (Object.keys(errors).length) return { status: 422, message: 'validation_failed', errors };
  setProf({ first_name: nameNorm(body.first_name), last_name: nameNorm(body.last_name), name: `${nameNorm(body.first_name)} ${nameNorm(body.last_name)}`, country: body.country || null });
  return { message: 'Profile updated', data: prof() };
});
registerMock('POST', '/api/user/avatar', async ({ body }) => { setProf({ avatar: body.avatar || body.library || null }); return { message: 'Avatar updated', data: { avatar: prof().avatar } }; });
registerMock('DELETE', '/api/user/avatar', async () => { setProf({ avatar: null }); return { message: 'Avatar removed', data: {} }; });
// e-mail topics (server/mail): weekly_report was replaced by monthly_report; the demo maps saved / fixture prefs onto the current keys
const EMAIL_CATS = ['onboarding', 'activity', 'monthly_report', 'promotions'];
const emailPrefsDemo = (p) => ({ email_notifications: !p || p.email_notifications !== false, categories: EMAIL_CATS.map((key) => { const c = p && (p.categories || []).find((x) => x.key === key); return { key, enabled: c ? !!c.enabled : true }; }) });
registerMock('GET', '/api/user/email-preferences', async () => ({ data: emailPrefsDemo(demoDb.get('st_email_prefs', null) || (await md('GET /user/email-preferences'))) }));
registerMock('PUT', '/api/user/email-preferences', async ({ body }) => { demoDb.set('st_email_prefs', { email_notifications: !!body.email_notifications, categories: body.categories || [] }); return { message: 'Saved', data: demoDb.get('st_email_prefs') }; });
const tfa = () => demoDb.get('st_2fa', { enabled: false, codes: [] });
registerMock('GET', '/api/2fa/status', async () => ({ data: { two_factor_enabled: tfa().enabled, two_factor_secret: tfa().enabled } }));
registerMock('POST', '/api/2fa/setup', async () => ({ data: await md('POST /2fa/setup') }));
registerMock('POST', '/api/2fa/email-code', async () => ({ message: 'Code sent', data: {} }));
registerMock('POST', '/api/2fa/enable', async ({ body }) => {
  if (!otpOk(body.code)) return { status: 422, message: t('dashboard/settings:modals.fields.code_invalid'), errors: { code: ['invalid'] } };
  if (!body.password && !otpOk(body.email_code)) return { status: 422, message: t('dashboard/settings:setup2fa.auth_failed') };
  const codes = (await md('POST /2fa/enable')).recovery_codes;
  demoDb.set('st_2fa', { enabled: true, codes }); setProf({ two_factor_enabled: true });
  return { message: '2FA enabled', data: { recovery_codes: codes } };
});
registerMock('POST', '/api/2fa/disable', async ({ body }) => {
  const c = body.code || body.recovery_code || '';
  if (!(body.recovery_code ? sanitizeRecovery(c).length >= 6 : otpOk(c))) return { status: 422, message: t('dashboard/settings:modals.disable.failed') };
  demoDb.set('st_2fa', { enabled: false, codes: [] }); setProf({ two_factor_enabled: false });
  return { message: '2FA disabled', data: {} };
});
registerMock('POST', '/api/2fa/recovery-codes/get', async () => ({ data: { recovery_codes: tfa().codes } }));
registerMock('PUT', '/api/auth/change-password', async ({ body }) => {
  const e = passwordIssue({ identity: body.current_password || body.email_code, password: body.password, confirm: body.password_confirmation });
  if (e) return { status: 422, message: e };
  return { message: 'Password changed successfully!', data: {} };
});
registerMock('POST', '/api/auth/email/send-code', async () => ({ message: 'code_sent', data: {} }));
registerMock('GET', '/api/user/networks', async () => ({ message: 'Success.', data: await md('GET /user/networks') }));
const wl = async () => demoDb.get('st_wallets', null) || (await md('GET /user/whitelist-addresses'));
registerMock('GET', '/api/user/whitelist-addresses', async () => ({ data: await wl() }));
registerMock('POST', '/api/user/whitelist-addresses/batch', async ({ body }) => {
  const list = (body.addresses || []).filter((a) => !walletIssue(a));
  if (!list.length) return { status: 422, message: 'validation_failed', errors: { address: ['address_required'] } };
  demoDb.set('st_pending_wallets', list);
  return { message: t('dashboard/settings:whitelist.otp_sent'), data: { count: list.length } };
});
registerMock('POST', '/api/user/whitelist-addresses/verify-otp', async ({ body }) => {
  if (!otpOk(body.otp)) return { status: 422, message: t('dashboard/settings:whitelist.errors.otp_invalid') };
  const cur = await wl();
  const add = demoDb.get('st_pending_wallets', []).map((a, i) => ({ id: Date.now() + i, address: a.address.trim(), network: a.chain, label: a.label || null, is_active: true, created_at: new Date().toISOString() }));
  demoDb.set('st_wallets', [...cur, ...add]); demoDb.del('st_pending_wallets');
  const rv = await reviews(); add.filter((a) => !isInternal(a.network)).forEach((a) => rv.push({ id: a.id + 1, whitelist_address_id: a.id, status: 'needed', code: null }));
  demoDb.set('st_reviews', rv);
  return { message: t('dashboard/settings:whitelist.success'), data: add };
});
registerMock('DELETE', '/api/user/whitelist-addresses/{id}', async ({ params }) => { demoDb.set('st_wallets', (await wl()).filter((a) => String(a.id) !== String(params.id))); return { message: 'Removed', data: {} }; });
const reviews = async () => demoDb.get('st_reviews', null) || (await md('GET /user/wallet-reviews'));
registerMock('GET', '/api/user/wallet-reviews', async () => ({ data: await reviews(), limits: (await M())['GET /user/wallet-reviews'].limits }));
registerMock('POST', '/api/user/wallet-reviews/{id}/code', async () => ({ data: { code: `BCT-${Math.floor(1000 + Math.random() * 9000)}`, expires_at: new Date(Date.now() + 15 * 60e3).toISOString() } }));
registerMock('POST', '/api/user/wallet-reviews/{id}/video', async ({ params }) => { const rv = await reviews(); rv.forEach((r) => { if (String(r.id) === String(params.id)) r.status = 'pending'; }); demoDb.set('st_reviews', rv); return { message: 'Video sent', data: {} }; });
registerMock('POST', '/api/auth/create-telegram-link-token', async () => ({ data: await md('POST /auth/create-telegram-link-token') }));
registerMock('POST', '/api/auth/unlink-telegram', async () => { setProf({ telegram_id: null, telegram_username: null }); return { message: 'Telegram disconnected', data: {} }; });
const tgDemo = () => { const p = prof(); return { configured: true, bot_username: 'backcomtrader_bot', bot_url: 'https://t.me/backcomtrader_bot', linked: !!p.telegram_id, telegram_id: p.telegram_id || null, telegram_username: p.telegram_username || null, blocked: false, categories: demoDb.get('st_tg_cats', null) || TG_CATS.map((key) => ({ key, enabled: key !== 'signal' })) }; };
registerMock('GET', '/api/user/telegram', async () => ({ data: tgDemo() }));
registerMock('PUT', '/api/user/telegram', async ({ body }) => { if (body && Array.isArray(body.categories)) demoDb.set('st_tg_cats', body.categories); return { data: tgDemo() }; });
// Signed-in devices: demo data only for the demo session (api.js "bct_demo_session"), so a real account whose backend
// lacks the endpoint sees the "unavailable" state instead of invented devices.
if (ls.get('bct_demo_session') === '1') {
  const seed = () => {
    const now = Date.now(), ago = (ms) => new Date(now - ms).toISOString(), exp = new Date(now + 27 * 864e5).toISOString(), vi = lang === 'vi';
    return [
      { id: 'demo-this', device: vi ? 'Chrome trên Windows' : 'Chrome on Windows', user_agent: navigator.userAgent, ip: '113.161.42.17', country: 'VN', created_at: ago(3 * 864e5), last_used_at: ago(60e3), expires_at: exp, current: true, persistent: true },
      { id: 'demo-iphone', device: vi ? 'Safari trên iPhone' : 'Safari on iPhone', user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', ip: '27.72.101.8', country: 'VN', created_at: ago(12 * 864e5), last_used_at: ago(5 * 36e5), expires_at: exp, current: false, persistent: true },
      { id: 'demo-mac', device: vi ? 'Firefox trên macOS' : 'Firefox on macOS', user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:132.0) Gecko/20100101 Firefox/132.0', ip: '203.113.130.5', country: 'SG', created_at: ago(20 * 864e5), last_used_at: ago(4 * 864e5), expires_at: exp, current: false, persistent: false },
    ];
  };
  const sessions = () => demoDb.get('st_sessions', null) || demoDb.set('st_sessions', seed());
  registerMock('GET', '/api/auth/sessions', async () => ({ data: { sessions: sessions() } }));
  registerMock('DELETE', '/api/auth/sessions/{id}', async ({ params }) => {
    const all = sessions(); const hit = all.find((s) => String(s.id) === String(params.id));
    if (!hit) return { status: 404, success: false, message: 'not_found' };
    if (hit.current) demoDb.del('st_sessions'); else demoDb.set('st_sessions', all.filter((s) => s !== hit));
    return { data: { revoked: 1, current: !!hit.current } };
  });
  registerMock('POST', '/api/auth/sessions/revoke-all', async ({ body }) => {
    const all = sessions(); const keep = body.include_current ? [] : all.filter((s) => s.current);
    if (body.include_current) demoDb.del('st_sessions'); else demoDb.set('st_sessions', keep);
    return { data: { revoked: all.length - keep.length } };
  });
}

// ============================================================================ helpers
const ST = (k, v) => t(`dashboard/settings:${k}`, v);
const NAME_MSG = (code) => t(`name:${code}`);
const spinBtn = (b, on, label) => { b.disabled = on; if (on) { b.dataset.l = b.innerHTML; b.innerHTML = `${ICON.spin}${h(label || '')}`; } else if (b.dataset.l) b.innerHTML = b.dataset.l; };
const fieldErr = (form, name, msg) => { const e = $(`[data-err="${name}"]`, form); const i = form.elements[name]; if (e) { e.textContent = msg || ''; e.hidden = !msg; } if (i) i.setAttribute('aria-invalid', msg ? 'true' : 'false'); };
const sw = (b, on) => { b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('is-on', !!on); };
let USER = null;

// ============================================================================ Profile
const LIB = ['bc-ic-trophy', 'bc-ic-crypto', 'bc-ic-forex', 'bc-ic-vip', 'bc-ic-rebate', 'bc-ic-coins', 'bc-ic-candlestick', 'bc-ic-ea-bot', 'bc-ic-community', 'bc-ic-lucky-draw'].map((n) => `/assets/img/icons3d/${n}-256.webp`);
async function initProfile(root) {
  const langSel = $('[data-st-lang]', root);
  if (langSel) langSel.addEventListener('change', () => switchLanguage(langSel.value));
  const form = $('[data-st-profile]', root);
  const u = USER || {};
  form.first_name.value = u.first_name || ''; form.last_name.value = u.last_name || ''; form.email.value = u.email || '';
  const orig = { first: u.first_name || '', last: u.last_name || '' };
  const [cs, geo] = await Promise.all([api.get('/api/countries'), u.country ? Promise.resolve(null) : api.get('/api/geo/country')]);
  const sel = form.country;
  const list = (cs.ok && Array.isArray(cs.data) ? cs.data : []).slice().sort((a, b) => a.name.localeCompare(b.name));
  let def = u.country || (geo && geo.ok && geo.data && geo.data.country) || 'US';
  if (uiLang !== 'en') { try { const dn = new Intl.DisplayNames([uiLang], { type: 'region' }); list.forEach((c) => { c.label = dn.of(c.code) || c.name; }); list.sort((a, b) => a.label.localeCompare(b.label, 'vi')); } catch (e) {} }
  sel.innerHTML = list.map((c) => `<option value="${h(c.code)}"${c.code === def ? ' selected' : ''}>${h(c.label || c.name)}</option>`).join('');
  // avatar
  const av = $('[data-st-avatar]', root), rm = $('[data-st-avatar-remove]', root);
  const drawAv = (src) => { av.innerHTML = src ? `<img src="${h(fmt.assetUrl(src))}" alt="">` : `<span>${h(fmt.initial(USER))}</span>`; rm.hidden = !src; };
  drawAv(u.avatar);
  const setAvatar = async (payload, src) => {
    const r = await api.post('/api/user/avatar', payload);
    if (r.ok) { drawAv(src); ok(ST('avatar.updated')); $$('[data-u-avatar]').forEach((e) => { e.innerHTML = `<img src="${h(src)}" alt="">`; }); } else err(ST('avatar.failed'));
  };
  $('[data-st-avatar-lib]', root).addEventListener('click', () => {
    let pick = null;
    const m = modal(`<h2 class="pk-m-t">${h(ST('avatar.library'))}</h2><p class="pk-m-d">${h(ST('avatar.library_hint'))}</p><div class="st-lib">${LIB.map((s) => `<button type="button" class="st-lib-b" data-src="${h(s)}"><img src="${h(s)}" alt="" width="64" height="64" loading="lazy"></button>`).join('')}</div><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn" data-use disabled>${h(ST('avatar.save'))}</button></div>`, { label: ST('avatar.library'), size: 'md' });
    m.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-src]');
      if (b) { pick = b.dataset.src; $$('[data-src]', m.el).forEach((x) => x.classList.toggle('is-on', x === b)); $('[data-use]', m.el).disabled = false; }
      if (e.target.closest('[data-use]') && pick) { m.close(); await setAvatar({ library: pick }, pick); }
    });
  });
  $('[data-st-avatar-file]', root).addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { err(ST('avatar.type')); return; }
    if (f.size > 15 * 1024 * 1024) { err(ST('avatar.too_big')); return; }
    try {
      const url = await cropSquare(f);
      await setAvatar({ avatar: url }, url);
    } catch (x) { err(ST('avatar.decode')); }
  });
  rm.addEventListener('click', async () => { const r = await api.del('/api/user/avatar'); if (r.ok) { drawAv(null); ok(ST('avatar.removed')); } else err(ST('avatar.failed')); });
  // validation (onTouched) + save
  const touched = {};
  const validate = (name) => {
    const v = form[name].value;
    const n = nameNorm(v);
    const msg = !n ? t('auth/register:errors.' + (name === 'first_name' ? 'first_name_required' : 'last_name_required')) : n.length > 255 ? NAME_MSG('too_long') : (() => { const c = nameIssue(v, name === 'first_name' ? orig.first : orig.last); return c ? NAME_MSG(c) : ''; })();
    if (touched[name]) fieldErr(form, name, msg);
    return !msg;
  };
  ['first_name', 'last_name'].forEach((n) => { form[n].addEventListener('blur', () => { touched[n] = true; validate(n); }); form[n].addEventListener('input', () => validate(n)); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); touched.first_name = touched.last_name = true;
    const a = validate('first_name'), b = validate('last_name');
    if (!a || !b) return;
    const btn = $('[data-st-save]', form); spinBtn(btn, true, ST('buttons.saving'));
    const r = await api.put('/api/user/profile', { first_name: nameNorm(form.first_name.value), last_name: nameNorm(form.last_name.value), country: sel.value });
    spinBtn(btn, false);
    if (r.ok) { ok(t('common:success')); orig.first = form.first_name.value; orig.last = form.last_name.value; $$('[data-u-name]').forEach((x) => { x.textContent = `${nameNorm(form.first_name.value)} ${nameNorm(form.last_name.value)}`; }); }
    else { if (r.errors) Object.entries(r.errors).forEach(([k, v]) => fieldErr(form, k, Array.isArray(v) ? v[0] : String(v))); err(typeof r.message === 'string' && r.message !== 'validation_failed' ? r.message : t('common:error')); }
  });
}
/** Center-crop to 512x512 WebP (profile L267-272). */
async function cropSquare(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 512, 512);
    return c.toDataURL('image/webp', 0.9);
  } finally { URL.revokeObjectURL(url); }
}

// ============================================================================ Security
const CD_KEY = (email) => `email_verification_countdown_${email}`;
function codeCountdown(email) { const ts = Number(ls.get(CD_KEY(email)) || 0); return Math.max(0, 60 - Math.floor((Date.now() - ts) / 1000)); }
/** Identity block (password | email code) shared by change-password and 2FA setup (reauth namespace). */
function identityHtml() {
  return `<div class="st-id" data-id-mode="password"><div data-id-pw><label class="pk-field"><span class="ap-label">${h(ST('reauth.password'))}</span><span class="st-pw-w"><input class="ap-input" type="password" name="identity_pw" autocomplete="current-password"><button type="button" class="st-eye" data-eye aria-label="${h(ST('reauth.show'))}">${ICON.info}</button></span></label><button type="button" class="pk-btn-text is-xs" data-id-switch="email">${h(ST('reauth.use_email'))}</button></div>
<div data-id-email hidden><p class="pk-hint" data-id-hint>${h(ST('reauth.email_hint', { email: (USER && USER.email) || '' }))}</p><div class="st-code-row"><input class="ap-input" name="identity_code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"><button type="button" class="ap-btn-ghost is-sm" data-id-send>${h(ST('reauth.send'))}</button></div><button type="button" class="pk-btn-text is-xs" data-id-switch="password">${h(ST('reauth.use_password'))}</button></div></div>`;
}
function bindIdentity(box) {
  const wrap = $('.st-id', box);
  const email = (USER && USER.email) || '';
  let timer = null;
  const tick = () => { const b = $('[data-id-send]', wrap); const s = codeCountdown(email); b.disabled = s > 0; b.textContent = s > 0 ? ST('reauth.resend_in', { s }) : ls.get(CD_KEY(email)) ? ST('reauth.resend') : ST('reauth.send'); if (s <= 0) clearInterval(timer); };
  wrap.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-id-switch]');
    if (s) { const m = s.dataset.idSwitch; wrap.dataset.idMode = m; $('[data-id-pw]', wrap).hidden = m !== 'password'; $('[data-id-email]', wrap).hidden = m !== 'email'; if (m === 'email') { tick(); clearInterval(timer); timer = setInterval(tick, 1000); } }
    if (e.target.closest('[data-eye]')) { const i = $('[name=identity_pw]', wrap); i.type = i.type === 'password' ? 'text' : 'password'; }
    if (e.target.closest('[data-id-send]')) {
      const r = await api.post('/api/2fa/email-code', { email });
      if (r.ok) { ls.set(CD_KEY(email), String(Date.now())); $('[data-id-hint]', wrap).textContent = ST('reauth.sent', { email }); tick(); clearInterval(timer); timer = setInterval(tick, 1000); } else err(ST('reauth.send_failed'));
    }
  });
  return () => (wrap.dataset.idMode === 'password' ? { current_password: $('[name=identity_pw]', wrap).value } : { email_code: $('[name=identity_code]', wrap).value.trim() });
}
// Signed-in devices card: GET /api/auth/sessions, DELETE /api/auth/sessions/:id, POST /api/auth/sessions/revoke-all.
const SS = (k, v) => ST(`tabs.security.sessions.${k}`, v);
const DEV_IC = {
  pc: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.8"/><path d="M8.5 20h7M12 16.5V20"/></svg>',
  phone: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg>',
};
const mobileUa = (s) => /Mobi|Android|iPhone|iPad|iPod/i.test(String(s || ''));
const regionName = (cc) => { if (!cc) return ''; try { return new Intl.DisplayNames([lang === 'vi' ? 'vi' : 'en'], { type: 'region' }).of(String(cc).toUpperCase()) || cc; } catch (e) { return String(cc); } };
const fullDate = (d) => { if (!d) return ''; try { return new Date(d).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(d); } };
function initSessions(root) {
  const card = $('[data-st-sess]', root); if (!card) return;
  const listEl = $('[data-st-sess-list]', card), allBtn = $('[data-st-sess-all]', card);
  let rows = [];
  const toLogin = async () => { try { await auth.logout(); } catch (e) {} location.replace(appHref('/login')); };
  const rowHtml = (s) => {
    const name = s.device || s.user_agent || SS('unknown_device');
    const when = s.current ? SS('active_now') : SS('last_used', { time: fmt.timeAgo(s.last_used_at || s.created_at) });
    const where = [s.ip ? `<code>${h(s.ip)}</code>` : '', s.country ? h(regionName(s.country)) : ''].filter(Boolean).join(' · ');
    const chips = `${s.current ? `<span class="st-verified st-sess-cur">${h(SS('current'))}</span>` : ''}${s.persistent === false ? `<span class="pk-chip">${h(SS('temporary'))}</span>` : ''}`;
    return `<li class="st-w st-sess${s.current ? ' is-current' : ''}"><span class="pk-icsq is-36${s.current ? ' is-accent' : ''}">${mobileUa(s.user_agent || s.device) ? DEV_IC.phone : DEV_IC.pc}</span><div class="pk-minw0 st-w-m"><p class="st-w-t"><span class="st-sess-name" title="${h(s.user_agent || name)}">${h(name)}</span>${chips}</p><p class="st-w-s"><span title="${h(fullDate(s.last_used_at))}">${h(when)}</span>${where ? ` · ${where}` : ''}</p>${s.created_at ? `<p class="st-w-s">${h(SS('signed_in', { date: fullDate(s.created_at) }))}</p>` : ''}</div><button type="button" class="ap-btn-ghost is-sm st-sess-out" data-sess-out="${h(s.id)}">${h(s.current ? SS('revoke_here') : SS('revoke'))}</button></li>`;
  };
  const draw = () => {
    const others = rows.filter((s) => !s.current).length;
    allBtn.hidden = !others;
    if (!rows.length) { listEl.innerHTML = `<p class="pk-dash">${h(SS('empty'))}</p>`; return; }
    listEl.innerHTML = `<ul class="st-wl">${rows.map(rowHtml).join('')}</ul>${others ? '' : `<p class="pk-hint st-sess-note">${h(SS('none_other'))}</p>`}`;
  };
  const load = async () => {
    const r = await api.get('/api/auth/sessions');
    const d = r.ok ? r.data : null;
    const list = d && (Array.isArray(d.sessions) ? d.sessions : Array.isArray(d) ? d : null);
    if (!list) { allBtn.hidden = true; listEl.innerHTML = `<div class="pk-dash">${h(SS('unavailable'))} <button type="button" class="pk-btn-text is-xs" data-sess-retry>${h(SS('retry'))}</button></div>`; return; }
    const ts = (s) => new Date(s.last_used_at || s.created_at || 0).getTime() || 0;
    rows = list.slice().sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || ts(b) - ts(a));
    draw();
  };
  const confirmBox = (title, text, goLabel, extra = '') => modal(`<h2 class="pk-m-t">${h(title)}</h2><p class="pk-m-d">${h(text)}</p>${extra}<p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn is-danger" data-go>${h(goLabel)}</button></div>`, { label: title });
  const fail = (m, cb) => { spinBtn(cb, false); const ee = $('[data-e]', m.el); ee.hidden = false; ee.textContent = SS('failed'); };
  listEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-sess-retry]')) { load(); return; }
    const b = e.target.closest('[data-sess-out]'); if (!b) return;
    const s = rows.find((x) => String(x.id) === b.dataset.sessOut); if (!s) return;
    const m = s.current
      ? confirmBox(SS('confirm_current_title'), SS('confirm_current_text'), SS('confirm'))
      : confirmBox(SS('confirm_one_title'), SS('confirm_one_text', { device: s.device || SS('unknown_device') }), SS('revoke'));
    $('[data-go]', m.el).addEventListener('click', async (ev) => {
      const cb = ev.currentTarget; spinBtn(cb, true);
      const r = await api.del(`/api/auth/sessions/${encodeURIComponent(s.id)}`);
      if (!r.ok) { fail(m, cb); return; }
      m.close();
      if (s.current || (r.data && r.data.current)) { await toLogin(); return; }
      ok(SS('revoked')); rows = rows.filter((x) => x !== s); draw(); load();
    });
  });
  allBtn.addEventListener('click', () => {
    const m = confirmBox(SS('confirm_all_title'), SS('confirm_all_text'), SS('revoke_all'), `<label class="pk-check st-sess-inc"><input type="checkbox" data-inc><span>${h(SS('include_current'))}</span></label>`);
    $('[data-go]', m.el).addEventListener('click', async (ev) => {
      const cb = ev.currentTarget; const inc = $('[data-inc]', m.el).checked; spinBtn(cb, true);
      const r = await api.post('/api/auth/sessions/revoke-all', { include_current: inc });
      if (!r.ok) { fail(m, cb); return; }
      m.close();
      if (inc) { await toLogin(); return; }
      ok(SS('revoked_all', { n: (r.data && r.data.revoked) || 0 })); load();
    });
  });
  load();
}
async function initSecurity(root) {
  const u = USER || {};
  initSessions(root);
  // email verification
  const es = $('[data-st-email-status]', root);
  if (u.email_verified_at) es.innerHTML = `<span class="st-verified">${ICON.check}${h(ST('tabs.security.email.verified'))}</span>`;
  else {
    es.innerHTML = `<button type="button" class="ap-btn-ghost is-sm" data-verify>${h(ST('tabs.security.email.verify'))}</button>`;
    $('[data-verify]', es).addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const r = await api.post('/api/auth/email/resend', { email: u.email });
      if (r.ok) { ok(ST('tabs.security.email.sent')); let s = 60; const iv = setInterval(() => { s -= 1; b.textContent = ST('tabs.security.email.resend_in', { seconds: s }); if (s <= 0) { clearInterval(iv); b.disabled = false; b.textContent = ST('tabs.security.email.verify'); } }, 1000); }
      else { err(ST('tabs.security.email.error')); b.disabled = false; }
    });
  }
  // password
  $('[data-st-pw-open]', root).addEventListener('click', () => {
    const P = (k) => ST(`tabs.security.password.${k}`);
    const m = modal(`<h2 class="pk-m-t">${h(P('title'))}</h2><p class="pk-m-d">${h(P('description'))}</p><form class="pk-m-form" novalidate data-pwf>${identityHtml()}
<label class="pk-field"><span class="ap-label">${h(P('new'))}</span><input class="ap-input" type="password" name="password" autocomplete="new-password"></label>
<label class="pk-field"><span class="ap-label">${h(P('confirm'))}</span><input class="ap-input" type="password" name="confirm" autocomplete="new-password"></label>
<p class="ap-err" data-pw-err hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="submit" class="ap-btn">${h(P('button'))}</button></div></form>`, { label: P('title') });
    const f = $('[data-pwf]', m.el); const getId = bindIdentity(m.el);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = getId(); const pe = $('[data-pw-err]', f);
      const code = passwordIssue({ identity: id.current_password || id.email_code, password: f.password.value, confirm: f.confirm.value });
      if (code) { pe.hidden = false; pe.textContent = P(`errors.${code}`); return; }
      pe.hidden = true;
      const btn = $('[type=submit]', f); spinBtn(btn, true, P('changing'));
      const r = await api.put('/api/auth/change-password', { ...id, password: f.password.value, password_confirmation: f.confirm.value });
      spinBtn(btn, false);
      if (r.ok) { ok(P('success')); m.close(); }
      else { pe.hidden = false; const k = `errors.${r.message}`; pe.textContent = P(k) !== `dashboard/settings:tabs.security.password.${k}` ? P(k) : P('errors.failed'); }
    });
  });
  // 2FA
  const card = $('[data-st-2fa]', root), toggle = $('[data-st-2fa-toggle]', card), box = $('[data-st-2fa-box]', card);
  const TF = (k) => ST(`tabs.security.two_factor.${k}`);
  let enabled = false;
  const draw = () => {
    sw(toggle, enabled); toggle.disabled = false;
    box.innerHTML = `<div class="st-2fa-st ${enabled ? 'is-on' : 'is-off'}"><p class="st-2fa-l"><span class="st-dot"></span>${h(TF(`status.${enabled ? 'enabled' : 'disabled'}`))}</p><p class="st-2fa-m">${h(TF(`message.${enabled ? 'enabled' : 'disabled'}`))}</p>${enabled ? `<div class="st-2fa-btns"><button type="button" class="ap-btn-ghost is-sm" data-codes>${h(TF('recovery_codes.view'))}</button></div>` : ''}</div>`;
  };
  const r = await api.get('/api/2fa/status');
  enabled = !!(r.ok && r.data && r.data.two_factor_enabled);
  draw();
  toggle.addEventListener('click', () => (enabled ? disable2fa() : setup2fa()));
  box.addEventListener('click', (e) => { if (e.target.closest('[data-codes]')) viewCodes(); });
  async function setup2fa() {
    const S2 = (k, v) => ST(`setup2fa.${k}`, v);
    const s = await api.post('/api/2fa/setup');
    if (!s.ok || !s.data) { err(ST('modals.setup.error')); return; }
    const secret = s.data.secret || '', uri = s.data.qr_code_url || '';
    let step = 1, codes = [];
    const m = modal('<div data-wiz></div>', { label: S2('scan_title'), size: 'md' });
    const w = $('[data-wiz]', m.el);
    let getId = null;
    const render = () => {
      const head = `<p class="pk-eyebrow is-muted is-xs">${h(S2('step', { n: step }))}</p>`;
      if (step === 1) w.innerHTML = `${head}<h2 class="pk-m-t">${h(S2('scan_title'))}</h2><p class="pk-m-d">${h(S2('scan_hint'))}</p><div class="st-qr" data-qr><span class="ap-shimmer pk-skel is-qr"></span></div><p class="pk-hint">${h(S2('manual'))}</p><div class="st-secret"><code>${h(secret.replace(/(.{4})/g, '$1 ').trim())}</code><button type="button" class="pk-iconbtn" data-copy-secret aria-label="${h(S2('copy'))}">${ICON.copy}</button></div><div class="pk-m-actions"><button type="button" class="ap-btn" data-next>${h(S2('added'))}</button></div>`;
      if (step === 2) w.innerHTML = `${head}<h2 class="pk-m-t">${h(S2('confirm_title'))}</h2><p class="pk-m-d">${h(S2('confirm_hint'))}</p>${identityHtml()}<div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-back>${h(S2('back'))}</button><button type="button" class="ap-btn" data-next>${h(S2('next'))}</button></div>`;
      if (step === 3) w.innerHTML = `${head}<h2 class="pk-m-t">${h(S2('code_title'))}</h2><p class="pk-m-d">${h(S2('code_hint'))}</p><input class="ap-input st-otp" name="code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"><p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-back>${h(S2('back'))}</button><button type="button" class="ap-btn" data-enable>${h(ST('modals.setup.submit'))}</button></div>`;
      if (step === 4) w.innerHTML = `${head}<h2 class="pk-m-t">${h(S2('codes_title'))}</h2><p class="pk-m-d">${h(S2('codes_hint'))}</p><ul class="st-codes">${codes.map((c) => `<li><code>${h(c)}</code></li>`).join('')}</ul><div class="st-codes-btns"><button type="button" class="ap-btn-ghost is-sm" data-copy-codes>${ICON.copy}${h(S2('copy'))}</button><button type="button" class="ap-btn-ghost is-sm" data-dl>${ICON.download}${h(S2('download'))}</button></div><label class="pk-check"><input type="checkbox" data-saved><span>${h(S2('saved'))}</span></label><div class="pk-m-actions"><button type="button" class="ap-btn" data-done disabled>${h(S2('done'))}</button></div>`;
      if (step === 1) drawQr($('[data-qr]', w), uri);
      if (step === 2) getId = bindIdentity(w);
    };
    let idVal = null;
    m.el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-copy-secret]')) copy(secret, ST('modals.setup.copy_success'));
      if (e.target.closest('[data-back]')) { step -= 1; render(); }
      if (e.target.closest('[data-next]')) { if (step === 2) { idVal = getId(); if (!idVal.current_password && !otpOk(idVal.email_code)) { err(S2('auth_failed')); return; } } step += 1; render(); }
      if (e.target.closest('[data-enable]')) {
        const code = $('[name=code]', w).value.trim(); const ee = $('[data-e]', w);
        if (!otpOk(code)) { ee.hidden = false; ee.textContent = ST('modals.fields.code_invalid'); return; }
        const b = e.target.closest('[data-enable]'); spinBtn(b, true, ST('modals.setup.submitting'));
        const rr = await api.post('/api/2fa/enable', { code, password: idVal && idVal.current_password, email_code: idVal && idVal.email_code });
        spinBtn(b, false);
        if (rr.ok) { codes = (rr.data && rr.data.recovery_codes) || []; enabled = true; draw(); ok(S2('enabled')); step = 4; render(); }
        else { ee.hidden = false; ee.textContent = typeof rr.message === 'string' ? rr.message : ST('modals.setup.failed'); }
      }
      if (e.target.closest('[data-copy-codes]')) copy(codes.join('\n'), ST('tabs.security.two_factor.recovery_codes.modal.copy_success'));
      if (e.target.closest('[data-dl]')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`BackComTrader recovery codes\n\n${codes.join('\n')}\n`], { type: 'text/plain' })); a.download = 'backcomtrader-recovery-codes.txt'; a.click(); }
      if (e.target.closest('[data-done]')) m.close();
    });
    m.el.addEventListener('change', (e) => { if (e.target.matches('[data-saved]')) $('[data-done]', w).disabled = !e.target.checked; });
    render();
  }
  function disable2fa() {
    const DM = (k) => ST(`modals.disable.${k}`);
    let rec = false;
    const m = modal(`<h2 class="pk-m-t">${h(DM('title'))}</h2><p class="pk-m-d">${h(DM('description'))}</p><label class="pk-field"><span class="ap-label" data-lbl>${h(ST('disable2fa.code_label'))}</span><input class="ap-input st-otp" name="code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"></label><button type="button" class="pk-btn-text is-xs" data-rec>${h(ST('disable2fa.use_recovery'))}</button><p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn is-danger" data-go>${h(DM('submit'))}</button></div>`, { label: DM('title') });
    const inp = $('[name=code]', m.el);
    inp.addEventListener('input', () => { if (rec) inp.value = sanitizeRecovery(inp.value); });
    m.el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-rec]')) { rec = !rec; inp.value = ''; inp.maxLength = rec ? 10 : 6; inp.inputMode = rec ? 'text' : 'numeric'; inp.placeholder = rec ? 'XXXXXXXXXX' : '000000'; $('[data-lbl]', m.el).textContent = rec ? ST('disable2fa.recovery_label') : ST('disable2fa.code_label'); e.target.closest('[data-rec]').textContent = rec ? ST('disable2fa.use_app') : ST('disable2fa.use_recovery'); }
      const go = e.target.closest('[data-go]'); if (!go) return;
      const v = inp.value.trim(); const ee = $('[data-e]', m.el);
      if (!twoFaOk(v, rec)) { ee.hidden = false; ee.textContent = ST('modals.fields.code_invalid'); return; }
      spinBtn(go, true, DM('submitting'));
      const rr = await api.post('/api/2fa/disable', rec ? { recovery_code: sanitizeRecovery(v) } : { code: v });
      spinBtn(go, false);
      if (rr.ok) { enabled = false; draw(); m.close(); ok(TF('status.disabled')); } else { ee.hidden = false; ee.textContent = typeof rr.message === 'string' ? rr.message : DM('failed'); }
    });
  }
  function viewCodes() {
    const V = (k) => ST(`modals_view_codes.${k}`);
    const m = modal(`<h2 class="pk-m-t">${h(V('title'))}</h2><p class="pk-m-d">${h(V('description'))}</p><input class="ap-input st-otp" name="code" inputmode="numeric" maxlength="6" placeholder="000000">${identityHtml()}<p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn" data-show>${h(V('submit'))}</button></div><ul class="st-codes" data-list hidden></ul>`, { label: V('title') });
    const getId = bindIdentity(m.el);
    m.el.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-show]')) return;
      const code = $('[name=code]', m.el).value.trim(); const ee = $('[data-e]', m.el);
      if (!otpOk(code)) { ee.hidden = false; ee.textContent = ST('modals.fields.code_invalid'); return; }
      const rr = await api.post('/api/2fa/recovery-codes/get', { code, ...getId() });
      if (rr.ok) { const l = $('[data-list]', m.el); l.hidden = false; l.innerHTML = ((rr.data && rr.data.recovery_codes) || []).map((c) => `<li><code>${h(c)}</code></li>`).join(''); ee.hidden = true; } else { ee.hidden = false; ee.textContent = typeof rr.message === 'string' ? rr.message : ST('modals.disable.error'); }
    });
  }
}
// QR code: qrcode-generator 1.4.4 (cdnjs, pinned) loaded on demand; the manual key is always shown as the fallback.
let qrLib = null;
function drawQr(el, text) {
  if (!text) { el.innerHTML = ''; return; }
  qrLib = qrLib || new Promise((res, rej) => { if (window.qrcode) { res(window.qrcode); return; } const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.integrity = ''; s.crossOrigin = 'anonymous'; s.onload = () => res(window.qrcode); s.onerror = rej; document.head.appendChild(s); });
  qrLib.then((qr) => { const q = qr(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }).catch(() => { el.innerHTML = ''; });
}

// ============================================================================ Withdrawal wallets
async function initWallets(root) {
  // keys live under whitelist.* or (validation/OTP copy) tabs.whitelist.*
  const W = (k, v) => { const a = ST(`whitelist.${k}`, v); return a.includes('whitelist.') ? ST(`tabs.whitelist.${k}`, v) : a; };
  const form = $('[data-st-wadd]', root), sel = form.chain, listEl = $('[data-st-wlist]', root), count = $('[data-st-wcount]', root);
  let nets = {}, wallets = [], revs = [], limits = { max_mb: 60, max_seconds: 120 };
  const load = async () => {
    const [n, w, r] = await Promise.all([api.get('/api/user/networks'), api.get('/api/user/whitelist-addresses'), api.get('/api/user/wallet-reviews')]);
    nets = (n.ok && n.data) || {}; wallets = (w.ok && Array.isArray(w.data) ? w.data : []); revs = (r.ok && Array.isArray(r.data) ? r.data : []);
    if (r.raw && r.raw.limits) limits = r.raw.limits;
    if (!sel.options.length) {
      // exchange-UID networks only while their exchange is supported (docs/DECISIONS.md "Supported brokers"): USDT on-chain stays
      const sup = (window.BC_SUPPORTED && window.BC_SUPPORTED.length ? window.BC_SUPPORTED : ['exness', 'xm', 'vantage']).map(String);
      const act = Object.entries(nets).filter(([k, x]) => x.status === 'active' && (!isInternal(k) || sup.includes(normNet(k).replace(/_internal_transfer$/, '').replace(/^gateio$/, 'gate-io'))));
      const grp = (arr, label) => arr.length ? `<optgroup label="${h(label)}">${arr.map(([k, x]) => `<option value="${h(k)}">${h(x.name)}</option>`).join('')}</optgroup>` : '';
      sel.innerHTML = grp(act.filter(([k]) => !isInternal(k)), 'On-chain') + grp(act.filter(([k]) => isInternal(k)), 'Exchange UID');
    }
    draw();
  };
  const draw = () => {
    count.textContent = ST('wallets_count', { n: wallets.length });
    if (!wallets.length) { listEl.innerHTML = `<p class="pk-dash">${h(W('addresses.no_addresses'))}</p>`; return; }
    listEl.innerHTML = `<ul class="st-wl">${wallets.map((a) => {
      const k = normNet(a.network); const n = nets[k] || nets[a.network];
      const rv = revs.find((x) => String(x.whitelist_address_id) === String(a.id));
      const vs = !isInternal(k) && rv ? rv.status : null;
      const chip = vs ? `<span class="ap-chip is-${vs === 'approved' ? 'verified' : vs === 'rejected' ? 'rejected' : 'pending'}">${h(ST(`verify.state_${vs}`))}</span>` : '';
      return `<li class="st-w"><span class="pk-icsq is-36">${ICON.copy}</span><div class="pk-minw0 st-w-m"><p class="st-w-t">${h(a.label || W('addresses.unnamed_address'))} ${chip}</p><p class="st-w-s"><span>${h(n ? n.name : a.network || W('addresses.unknown'))}</span> · <code title="${h(a.address)}">${h(shortAddr(a.address))}</code></p></div>${vs && vs !== 'approved' && vs !== 'pending' ? `<button type="button" class="ap-btn is-sm" data-verify="${h(rv.id)}">${h(ST('verify.start'))}</button>` : ''}<button type="button" class="pk-iconbtn" data-copy-a="${h(a.address)}" aria-label="Copy">${ICON.copy}</button><button type="button" class="pk-iconbtn is-danger" data-del="${h(a.id)}" aria-label="${h(ST('delete_title'))}">${ICON.trash}</button></li>`;
    }).join('')}</ul>`;
  };
  listEl.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-copy-a]'); if (c) copy(c.dataset.copyA, t('common:copied'));
    const d = e.target.closest('[data-del]');
    if (d) {
      const m = modal(`<h2 class="pk-m-t">${h(ST('delete_title'))}</h2><p class="pk-m-d">${h(ST('delete_confirm'))}</p><p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn is-danger" data-go>${h(t('common:delete'))}</button></div>`, { label: ST('delete_title') });
      $('[data-go]', m.el).addEventListener('click', async (ev) => { const cb = ev.currentTarget; spinBtn(cb, true); const r = await api.del(`/api/user/whitelist-addresses/${d.dataset.del}`); if (r.ok) { m.close(); await load(); } else { const ee = $('[data-e]', m.el); ee.hidden = false; ee.textContent = W('errors.delete_failed'); spinBtn(cb, false); } });
    }
    const v = e.target.closest('[data-verify]'); if (v) verifyWallet(v.dataset.verify);
  });
  async function verifyWallet(id) {
    const V = (k, x) => ST(`verify.${k}`, x);
    const net = sel.options.length ? '' : '';
    const m = modal(`<h2 class="pk-m-t">${h(V('title'))}</h2><p class="pk-m-d">${h(V('why'))}</p><ol class="st-vsteps">${[1, 2, 3, 4].map((n) => `<li>${h(V(`step${n}`, { net: net || 'USDT' }))}</li>`).join('')}</ol>
<div class="st-vcode"><span class="pk-hint">${h(V('code'))}</span><b data-code>—</b><button type="button" class="pk-btn-text is-xs" data-newcode>${h(V('new_code'))}</button></div>
<label class="ap-btn-ghost st-vfile">${ICON.download}<span data-fname>${h(V('choose', { n: limits.max_mb }))}</span><input type="file" accept="video/mp4,video/quicktime" hidden data-file></label>
<p class="pk-hint">${h(V('privacy'))}</p><p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn" data-send disabled>${h(V('send'))}</button></div>`, { label: V('title'), size: 'md' });
    const getCode = async () => { const r = await api.post(`/api/user/wallet-reviews/${id}/code`); $('[data-code]', m.el).textContent = (r.ok && r.data && r.data.code) || '—'; };
    getCode();
    let file = null;
    m.el.addEventListener('click', (e) => { if (e.target.closest('[data-newcode]')) getCode(); });
    $('[data-file]', m.el).addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; const ee = $('[data-e]', m.el); file = null; ee.hidden = true;
      if (!f) return;
      if (!/^video\/(mp4|quicktime)$/.test(f.type)) { ee.hidden = false; ee.textContent = V('only_mp4'); return; }
      if (f.size > limits.max_mb * 1024 * 1024) { ee.hidden = false; ee.textContent = V('too_large', { n: limits.max_mb }); return; }
      file = f; $('[data-fname]', m.el).textContent = f.name; $('[data-send]', m.el).disabled = false;
    });
    $('[data-send]', m.el).addEventListener('click', async (e) => {
      if (!file) return; const b = e.currentTarget; spinBtn(b, true);
      const r = await api.post(`/api/user/wallet-reviews/${id}/video`, { filename: file.name, size: file.size });
      spinBtn(b, false);
      if (r.ok) { ok(V('sent')); m.close(); await load(); } else { const ee = $('[data-e]', m.el); ee.hidden = false; ee.textContent = V('failed'); }
    });
  }
  // add (validation onTouched) -> OTP modal
  const touched = {};
  const validate = () => { const e = walletIssue({ address: form.address.value, label: form.label.value }) || {}; if (touched.address) fieldErr(form, 'address', e.address ? W('add_addresses.address_required') : ''); if (touched.label) fieldErr(form, 'label', e.label ? W('add_addresses.label_max', { n: 100 }) : ''); return !e.address && !e.label; };
  ['address', 'label'].forEach((n) => { form[n].addEventListener('blur', () => { touched[n] = true; validate(); }); form[n].addEventListener('input', validate); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); touched.address = touched.label = true; if (!validate()) return;
    if (USER && !USER.email_verified_at) { err(W('errors.email_not_verified')); return; }
    const entry = { chain: sel.value, address: form.address.value.trim(), label: form.label.value.trim() };
    const btn = $('[data-st-wsubmit]', form); spinBtn(btn, true, ST('buttons.adding'));
    const r = await api.post('/api/user/whitelist-addresses/batch', { addresses: [entry] });
    spinBtn(btn, false);
    if (!r.ok) { err(typeof r.message === 'string' && r.message !== 'validation_failed' ? r.message : W('errors.failed_to_send_otp')); return; }
    ok(W('otp_sent'));
    const O = (k) => W(`otp_modal.${k}`);
    const n = nets[entry.chain];
    const m = modal(`<h2 class="pk-m-t">${h(O('title'))}</h2><p class="pk-m-d">${h(O('sent_to'))} <b>${h((USER && USER.email) || '')}</b>. ${h(O('check_email'))}</p><div class="st-otp-info"><p class="pk-hint">${h(O('address_info'))}</p><p><b>${h(n ? n.name : entry.chain)}</b> · <code>${h(shortAddr(entry.address))}</code></p></div><label class="pk-field"><span class="ap-label">${h(O('otp_label'))}</span><input class="ap-input st-otp" name="otp" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code"></label><p class="ap-err" data-e hidden></p><div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn" data-go>${h(O('verify'))}</button></div>`, { label: O('title') });
    $('[data-go]', m.el).addEventListener('click', async (ev) => {
      const v = $('[name=otp]', m.el).value.trim(); const ee = $('[data-e]', m.el);
      if (!otpOk(v)) { ee.hidden = false; ee.textContent = W('errors.otp_invalid'); return; }
      const cb = ev.currentTarget; spinBtn(cb, true, O('verifying'));
      const rr = await api.post('/api/user/whitelist-addresses/verify-otp', { otp: v });
      spinBtn(cb, false);
      if (rr.ok) { ok(W('success')); m.close(); form.reset(); touched.address = touched.label = false; fieldErr(form, 'address', ''); await load(); }
      else { ee.hidden = false; ee.textContent = typeof rr.message === 'string' ? rr.message : W('errors.verify_failed'); }
    });
  });
  await load();
  setInterval(() => { if (!document.hidden && revs.some((x) => x.status === 'pending')) load(); }, 30000);
}

// ============================================================================ Telegram
// Our bot (server/lib/telegram-bot.mjs): POST /api/auth/create-telegram-link-token -> {token, bot_url} -> open
// t.me/<bot>?start=<token> -> the bot links the chat. While the modal is open the page polls GET /api/user/telegram (the
// source page did not poll, TG-13; this saves the reload). Linked: status, per-category toggles, "Hủy liên kết".
const TG_CATS = ['rebate', 'withdraw', 'account', 'ticket', 'reward', 'announcement', 'signal'];
function initTelegram(root) {
  const body = $('[data-st-tg-body]', root);
  const G = (k) => ST(`tabs.notifications.telegram.${k}`);
  const C = (k) => ST(`tg.${k}`);
  const SEND = '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5z"/></svg>';
  let st = null;
  let poll = 0;
  const load = async () => {
    const r = await api.get('/api/user/telegram');
    const u = USER || {};
    st = r.ok && r.data ? r.data : { configured: true, linked: !!u.telegram_id, telegram_username: u.telegram_username, categories: TG_CATS.map((key) => ({ key, enabled: key !== 'signal' })) };
    return st;
  };
  const draw = () => {
    if (st.linked) {
      body.innerHTML = `<div class="st-tg-on"><span class="st-verified">${ICON.check}${h(G('status.connected'))}</span>${st.telegram_username ? `<span class="st-tg-user">@${h(st.telegram_username)}</span>` : ''}${st.bot_url ? `<a class="ap-btn-ghost is-sm" href="${h(st.bot_url)}" target="_blank" rel="noopener">${SEND}${h(C('open_bot'))}</a>` : ''}</div>`
        + (st.blocked ? `<p class="st-note st-mt">${h(C('blocked'))}</p>` : '')
        + `<p class="st-tg-h st-mt">${h(C('prefs'))}</p><div data-tg-cats>${(st.categories || []).filter((c) => c.key !== 'withdraw').map((c) => `<div class="st-cat"><div class="pk-minw0"><p class="st-cat-t">${h(C('cat.' + c.key))}</p></div><button type="button" class="pk-switch" role="switch" aria-checked="${c.enabled}" aria-label="${h(C('cat.' + c.key))}" data-tg-cat="${h(c.key)}"><span></span></button></div>`).join('')}</div>`
        + `<button type="button" class="ap-btn-ghost is-sm st-mt" data-unlink>${h(G('status.disconnect'))}</button>`;
      $$('[data-tg-cat]', body).forEach((b) => sw(b, b.getAttribute('aria-checked') === 'true'));
    } else {
      body.innerHTML = `<div class="st-tg-box"><p class="st-tg-h">${h(C('benefits'))}</p><ul>${['b1', 'b2', 'b3'].map((b) => `<li>${ICON.check}${h(C(b))}</li>`).join('')}</ul></div>`
        + (st.configured === false ? `<p class="st-note st-mt">${h(C('not_configured'))}</p>` : '')
        + `<button type="button" class="ap-btn is-sm st-mt" data-connect${st.configured === false ? ' disabled' : ''}>${SEND}${h(G('status.connect'))}</button>`;
    }
  };
  const stopPoll = () => { clearInterval(poll); poll = 0; };
  body.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-connect]');
    if (c && !c.disabled) {
      spinBtn(c, true, ST('modals.telegram.linking'));
      const r = await api.post('/api/auth/create-telegram-link-token');
      spinBtn(c, false);
      if (!r.ok || !r.data || !r.data.bot_url) { err(r.status === 503 ? C('not_configured') : G('toast.token_failed')); return; }
      const until = Date.now() + (Number(r.data.expires_in) || 600) * 1000;
      const m = modal(`<h2 class="pk-m-t">${h(ST('modals.telegram.heading'))}</h2><p class="pk-m-d">${h(ST('modals.telegram.description'))}</p><div class="pk-m-actions"><a class="ap-btn" href="${h(r.data.bot_url)}" target="_blank" rel="noopener">${SEND}${h(ST('modals.telegram.link'))}</a></div><p class="st-note st-mt" data-tg-wait>${h(ST('modals.telegram.waiting'))}</p>`, { label: ST('modals.telegram.title'), onClose: stopPoll });
      stopPoll();
      poll = setInterval(async () => {
        if (document.hidden) return;
        if (Date.now() > until) { stopPoll(); const w = $('[data-tg-wait]', m.el); if (w) w.textContent = ST('modals.telegram.expired'); return; }
        const s2 = await load();
        if (s2.linked) { stopPoll(); USER = { ...USER, telegram_id: s2.telegram_id || 'linked', telegram_username: s2.telegram_username }; m.close(); ok(G('toast.linked')); draw(); }
      }, 3000);
      return;
    }
    const sb = e.target.closest('[data-tg-cat]');
    if (sb) {
      const cats = st.categories.map((x) => (x.key === sb.dataset.tgCat ? { ...x, enabled: !x.enabled } : x));
      const prev = st; st = { ...st, categories: cats }; draw();
      const r = await api.put('/api/user/telegram', { categories: cats });
      if (r.ok && r.data) { st = r.data; draw(); } else { st = prev; draw(); err(G('toast.link_error')); }
      return;
    }
    const u = e.target.closest('[data-unlink]');
    if (u) {
      const D2 = (k) => G(`disconnect.confirm.${k}`);
      const pw = (USER || {}).has_password !== false;
      const m = modal(`<h2 class="pk-m-t">${h(D2('title'))}</h2><p class="pk-m-d">${h(D2('message'))}</p>${pw ? `<label class="pk-field"><span class="ap-label">${h(G('disconnect.password'))}</span><input class="ap-input" type="password" name="pw" autocomplete="current-password"></label>` : ''}<div class="pk-m-actions"><button type="button" class="ap-btn-ghost" data-pk-close>${h(ST('buttons.cancel'))}</button><button type="button" class="ap-btn is-danger" data-go>${h(D2('button'))}</button></div>`, { label: D2('title') });
      $('[data-go]', m.el).addEventListener('click', async () => {
        const r = await api.post('/api/auth/unlink-telegram', pw ? { password: $('[name=pw]', m.el).value } : {});
        if (r.ok) { ok(G('toast.disconnected')); USER = { ...USER, telegram_id: null, telegram_username: null }; m.close(); st = { ...st, linked: false, telegram_username: null }; draw(); } else err(G('toast.disconnect_failed'));
      });
    }
  });
  load().then(draw);
}

// ============================================================================ Emails
async function initEmails(root) {
  const E = (k) => ST(`emails.${k}`);
  const master = $('[data-st-master]', root), list = $('[data-st-cats-list]', root);
  const CHART = '<path d="M5 20V12M10 20V8M15 20v-5M20 20V5M3.5 20.5h17"/>';
  const ICONS = { monthly_report: CHART, weekly_report: CHART, promotions: '<path d="M4 11h16v9.5H4zM3 7.5h18V11H3zM12 7.5v13"/><path d="M12 7.5S10.8 3 8.2 3.5C6.4 3.9 6.6 6.6 8.6 7.5M12 7.5s1.2-4.5 3.8-4c1.8.4 1.6 3.1-.4 4"/>', activity: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/>', market: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16"/>', onboarding: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>' };
  const r = await api.get('/api/user/email-preferences');
  if (!r.ok || !r.data) { list.innerHTML = `<p class="pk-dash">${h(E('load_error'))}</p>`; return; }
  let prefs = JSON.parse(JSON.stringify(r.data));
  const draw = () => {
    sw(master, prefs.email_notifications); master.disabled = false;
    list.innerHTML = `${prefs.email_notifications ? '' : `<p class="st-note">${h(E('master_off_note'))}</p>`}${prefs.categories.map((c) => `<div class="st-cat${prefs.email_notifications ? '' : ' is-off'}"><span class="pk-icsq is-40 is-accent"><svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[c.key] || ICONS.activity}</svg></span><div class="pk-minw0"><p class="st-cat-t">${h(ST(`emails.categories.${c.key}.title`))}</p><p class="st-cat-d">${h(ST(`emails.categories.${c.key}.description`))}</p></div><button type="button" class="pk-switch" role="switch" aria-checked="${c.enabled}" aria-label="${h(ST(`emails.categories.${c.key}.title`))}" data-cat="${h(c.key)}"${prefs.email_notifications ? '' : ' disabled'}><span></span></button></div>`).join('')}`;
    $$('[data-cat]', list).forEach((b) => sw(b, b.getAttribute('aria-checked') === 'true'));
    // ?unsub=<category> (link from an e-mail footer): highlight that topic so it is easy to turn off
    const hl = unsub && $(`[data-cat="${CSS.escape(unsub)}"]`, list);
    if (hl) { const row = hl.closest('.st-cat'); row.style.outline = '2px solid #FFC72C'; row.style.outlineOffset = '4px'; row.style.borderRadius = '12px'; }
  };
  const unsub = new URLSearchParams(location.search).get('unsub');
  const save = async (next) => {
    const prev = prefs; prefs = next; draw();
    const res = await api.put('/api/user/email-preferences', prefs);
    if (!res.ok) { prefs = prev; draw(); err(E('save_error')); }
  };
  master.addEventListener('click', () => save({ ...prefs, email_notifications: !prefs.email_notifications }));
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b || b.disabled) return; save({ ...prefs, categories: prefs.categories.map((c) => (c.key === b.dataset.cat ? { ...c, enabled: !c.enabled } : c)) }); });
  draw();
  if (unsub) { const row = $(`[data-cat="${CSS.escape(unsub)}"]`, list); if (row && row.scrollIntoView) row.closest('.st-cat').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

// ============================================================================ boot
const root = $('[data-st]');
if (root) {
  // horizontal tab scroller on mobile: keep the active tab in view
  const on = $('.st-tab.is-on', root); if (on && on.scrollIntoView && window.innerWidth < 1024) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  // Cookie Settings: site consent panel (core.js [data-cookie-settings]); fall back to the policy page if core.js is absent
  const ck = $('[data-st-cookie]', root); if (ck) ck.addEventListener('click', () => { setTimeout(() => { if (!document.querySelector('.bc-ck-panel')) location.href = `/${lang}/${lang === 'vi' ? 'chinh-sach-cookie' : 'cookie-policy'}`; }, 120); });
  ready.then((u) => {
    USER = u || {};
    const k = root.dataset.st;
    ({ profile: initProfile, security: initSecurity, wallets: initWallets, telegram: initTelegram, emails: initEmails })[k]?.(root);
  });
}
