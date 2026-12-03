/* BackComTrader /app — Bot EA group service pages: Thuê VPS (/app/vps) and Trade quỹ (/app/trade-quy).
 * Markup: src/pages/app/_services.mjs (+ vps.mjs, trade-quy.mjs). The request form posts to POST /api/consult
 * (server/routes/consult.mjs): name, email, phone, telegram, exchange (VPS broker), source "vps" / "trade-quy", page, fillMs,
 * website (honeypot) and a note composed from the page's own fields (plan / broker / experience / account size / note).
 * The lead lands in Admin → Đăng Ký Tư Vấn, the Telegram admin alert and the owner e-mail.
 * Router contract: export init(root?) -> cleanup and cleanup(); the module also runs itself on a direct page load.
 */
import { api, lang } from './api.js';
import { ready } from './shell.js';

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const URL_RE = /(https?:\/\/|www\.|\.[a-z]{2,}\/)/i;
const MIN_FILL_MS = 1600; // server minimum is 1500 ms (consult.mjs MIN_FILL_MS)
const NOTE_MAX = 1000;
const REDUCED = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pure field checks (exported for tests). Returns {field: messageKey}. */
export function validate(v, required = []) {
  const e = {};
  const digits = String(v.phone || '').replace(/\D/g, '');
  const tg = String(v.telegram || '').replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, '');
  if (!v.name || v.name.length > 80 || URL_RE.test(v.name)) e.name = 'errName';
  if (!v.email || v.email.length > 191 || !EMAIL_RE.test(v.email)) e.email = 'errEmail';
  if (!/^\+?[0-9 ().-]+$/.test(v.phone || '') || digits.length < 6 || digits.length > 15 || v.phone.length > 32) e.phone = 'errPhone';
  if (tg && (tg.length > 64 || URL_RE.test(tg))) e.telegram = 'errTelegram';
  for (const k of required) if (!v[k]) e[k] = 'errRequired';
  return e;
}

/** The lead note: one "Label: value" line per filled [data-note] field, in page order (exported for tests). */
export function composeNote(parts) {
  return parts.filter((p) => p && p.value).map((p) => `${p.label}: ${p.value}`).join('\n').slice(0, NOTE_MAX);
}

let active = null;
export function cleanup() {
  if (!active) return;
  active.abort.abort();
  if (active.root) delete active.root.__sv;
  active = null;
}

export async function init(rootArg) {
  const root = rootArg || document.querySelector('[data-sv]');
  if (!root) return cleanup;
  if (root.__sv) return cleanup;
  if (active && active.root !== root) cleanup();
  const abort = new AbortController();
  root.__sv = true;
  active = { root, abort };
  const on = (el, ev, fn) => el && el.addEventListener(ev, fn, { signal: abort.signal });
  const $ = (s) => root.querySelector(s);
  let S = {};
  try { S = JSON.parse(($('[data-sv-i18n]') || {}).textContent || '{}'); } catch (e) { S = {}; }
  const form = $('[data-sv-form]'), done = $('[data-sv-done]'), err = $('[data-sv-err]');
  if (!form) return cleanup;
  const card = $('#sv-form');
  let t0 = Date.now();
  let user = null;

  const prefill = () => {
    if (!user) return;
    if (form.name && !form.name.value && user.name) form.name.value = String(user.name).slice(0, 80);
    if (form.email && !form.email.value && user.email) form.email.value = user.email;
  };
  const goForm = (focusSel) => {
    if (!card) return;
    card.scrollIntoView({ behavior: REDUCED() ? 'auto' : 'smooth', block: 'start' });
    const target = (focusSel && form.querySelector(focusSel)) || Array.from(form.querySelectorAll('.sv-input')).find((x) => !x.value) || form.querySelector('.sv-input');
    if (target) setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, REDUCED() ? 0 : 350);
  };

  // CTA jumps + "choose this configuration" buttons
  on(root, 'click', (e) => {
    const j = e.target.closest('[data-sv-jump]');
    if (j) { e.preventDefault(); goForm(); return; }
    const p = e.target.closest('[data-sv-pick]');
    if (p) {
      const sel = form.querySelector(`[name="${p.dataset.svPick}"]`);
      if (sel) { sel.value = p.dataset.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      if (form.hidden) showForm();
      goForm('[name="phone"]');
      return;
    }
    if (e.target.closest('[data-sv-again]')) { showForm(); goForm(); }
  });

  const fieldErr = (name, key) => {
    const p = form.querySelector(`[data-ferr="${name}"]`), input = form.querySelector(`[name="${name}"]`);
    if (p) { p.textContent = key ? (S[key] || key) : ''; p.hidden = !key; }
    if (input) { if (key) { input.setAttribute('aria-invalid', 'true'); if (p) { p.id = `sv-err-${name}`; input.setAttribute('aria-describedby', p.id); } } else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); } }
  };
  const clearErrs = () => { form.querySelectorAll('[data-ferr]').forEach((p) => fieldErr(p.dataset.ferr, null)); err.hidden = true; };
  on(form, 'input', (e) => { if (e.target.name && e.target.getAttribute('aria-invalid')) fieldErr(e.target.name, null); });
  on(form, 'change', (e) => { if (e.target.name && e.target.getAttribute('aria-invalid')) fieldErr(e.target.name, null); });

  function showForm() {
    form.reset(); clearErrs(); prefill();
    done.hidden = true; form.hidden = false; t0 = Date.now();
  }

  on(form, 'submit', async (e) => {
    e.preventDefault();
    clearErrs();
    const val = (n) => (form[n] && typeof form[n].value === 'string' ? form[n].value.trim() : '');
    const v = { name: val('name'), email: val('email'), phone: val('phone'), telegram: val('telegram') };
    const required = [];
    form.querySelectorAll('select[required], textarea[required]').forEach((el) => { v[el.name] = el.value.trim(); required.push(el.name); });
    const errs = validate(v, required);
    const keys = Object.keys(errs);
    if (keys.length) {
      keys.forEach((k) => fieldErr(k, errs[k]));
      err.textContent = S.errFix; err.hidden = false;
      const first = form.querySelector(`[name="${keys[0]}"]`); if (first) first.focus();
      return;
    }
    const noteParts = Array.from(form.querySelectorAll('[data-note]')).map((el) => ({
      label: el.dataset.note,
      value: el.tagName === 'SELECT' ? (el.value ? el.options[el.selectedIndex].text : '') : el.value.trim(),
    }));
    const ex = form.querySelector('[data-exchange]');
    const exchange = ex && ex.value && ex.value !== 'other' ? ex.value.slice(0, 64) : '';
    const btn = form.querySelector('[type=submit]'), label = btn.querySelector('span');
    btn.disabled = true; label.textContent = S.sending; form.setAttribute('aria-busy', 'true');
    const elapsed = Date.now() - t0;
    if (elapsed < MIN_FILL_MS) await wait(MIN_FILL_MS - elapsed);
    const payload = {
      name: v.name, email: v.email, phone: v.phone, telegram: v.telegram, exchange, website: form.website ? form.website.value : '', locale: lang === 'vi' ? 'vi' : 'en',
      source: form.dataset.source, page: location.pathname, fillMs: Date.now() - t0, note: composeNote(noteParts),
    };
    let r;
    try { r = await api.post('/api/consult', payload); } catch (x) { r = { ok: false, status: 0 }; }
    if (abort.signal.aborted) return;
    btn.disabled = false; label.textContent = S.submit; form.removeAttribute('aria-busy');
    if (r && r.ok) {
      form.hidden = true; done.hidden = false;
      try { done.focus({ preventScroll: true }); } catch (x) { /* noop */ }
      done.scrollIntoView({ behavior: REDUCED() ? 'auto' : 'smooth', block: 'center' });
      if (window.BC && window.BC.toast) window.BC.toast(S.doneTitle);
      return;
    }
    if (r && r.status === 422 && r.errors) {
      const map = { name: 'errName', email: 'errEmail', phone: 'errPhone', telegram: 'errTelegram' };
      const fk = Object.keys(r.errors).filter((k) => map[k]);
      fk.forEach((k) => fieldErr(k, map[k]));
      err.textContent = fk.length ? S.errFix : S.errSend; err.hidden = false;
      return;
    }
    err.textContent = r && r.status === 429 ? S.errRate : S.errSend; err.hidden = false;
  });

  ready.then((u) => { if (abort.signal.aborted) return; user = u; prefill(); });
  return cleanup;
}

// Direct page load (and each router visit: the module is evaluated again as a fresh instance).
const direct = document.querySelector('[data-sv]');
if (direct) init(direct);
