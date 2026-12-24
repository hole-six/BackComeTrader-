/* BackComTrader /app — Bot EA (Nam Anh EA) partner page runtime (/app/bot-ea, /vi/app/bot-ea).
 * Reads GET /api/user/bot-ea (server/routes/bot-ea.mjs): eligibility, the reasons and the IB request. The Telegram group
 * link only exists in that response for eligible users; it is never in the page HTML or in this file.
 * Router contract: export init(root?) -> cleanup and cleanup(); the module also runs itself on a direct page load.
 * init is idempotent per root, so a client router that imports this module and then calls init() does not double-wire.
 */
import { api, lang, registerMock, appHref } from './api.js';
import { ready } from './shell.js';

// Demo mode (static host without the API): always the locked state, never a link.
registerMock('GET', '/api/user/indicators', async () => ({ data: { partner: false, email_verified: true, items: [], links: {} } }));
registerMock('GET', '/api/user/bot-ea', async () => ({ data: { eligible: false, reasons: { broker_approved: [], ib_approved: false }, ib_request: null, brokers: ['exness', 'xm', 'vantage'] } }));
registerMock('POST', '/api/user/bot-ea/ib-request', async ({ body }) => ({ status: 201, data: { id: 1, broker: body.broker, ib_account: body.ib_account, note: body.note || null, status: 'pending', reject_reason: null, created_at: new Date().toISOString() } }));

registerMock('POST', '/api/user/bot-ea/resume-request', async () => ({ status: 201, data: { resume_requested_at: new Date().toISOString() } }));
registerMock('POST', '/api/user/bot-ea/activation', async ({ body }) => ({ status: 201, data: { id: 1, platform: 'mt5', account: body.account, status: 'pending', reject_reason: null, created_at: new Date().toISOString() } }));

const ACCOUNT_RE = /^[A-Za-z0-9@._+-]{3,64}$/;
const MT_RE = /^\d{5,12}$/;
const ICON = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : v[k]));
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

/** Pure view model from the API payload (exported for tests). */
export function viewModel(d) {
  const r = (d && d.reasons) || {};
  const brokers = Array.isArray(r.broker_approved) ? r.broker_approved : [];
  const ib = (d && d.ib_request) || null;
  const url = d && d.eligible ? safeUrl(d.telegram_url) : null;
  const ibRequests = Array.isArray(d?.ib_requests) ? d.ib_requests : ib ? [ib] : [];
  return { eligible: Boolean(d && d.eligible && url), url, brokers, ib, ibRequests, ibLinks: d?.ib_links, ibApproved: Boolean(r.ib_approved), accounts: Array.isArray(d?.linked_accounts) ? d.linked_accounts : [], activation: d && d.eligible ? d.activation || null : null, paused: (d && !d.eligible && d.paused) || null };
}

let active = null; // { root, abort } of the wired page

export function cleanup() {
  if (!active) return;
  active.abort.abort();
  if (active.root) delete active.root.__botea;
  active = null;
}

export async function init(rootArg) {
  const root = rootArg || document.querySelector('[data-botea]');
  if (!root) return cleanup;
  if (root.__botea) return cleanup; // already wired (direct load + router)
  if (active && active.root !== root) cleanup();
  const abort = new AbortController();
  root.__botea = true;
  active = { root, abort };
  const on = (el, ev, fn) => el && el.addEventListener(ev, fn, { signal: abort.signal });
  const $ = (s) => root.querySelector(s);
  let S = {};
  try { S = JSON.parse(($('[data-botea-i18n]') || {}).textContent || '{}'); } catch (e) { S = {}; }
  const dateFmt = (iso) => { try { return new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; } };

  const cta = $('[data-botea-cta]');
  const form = $('[data-botea-form]');
  const brokerSelect = $('[data-botea-ib-broker]');
  const preferredBroker = new URLSearchParams(location.search).get('broker');
  if (Array.from(brokerSelect.options).some((option) => option.value === preferredBroker)) brokerSelect.value = preferredBroker;
  const formErr = $('[data-botea-form-err]');
  const ibState = $('[data-botea-ib-state]');
  const linkedAccounts = $('[data-botea-accounts]');
  const accountStatus = lang === 'vi'
    ? { pending: 'Đang xác minh', approved: 'Đã duyệt', rejected: 'Chưa được duyệt' }
    : { pending: 'Under review', approved: 'Approved', rejected: 'Not approved' };
  const act = $('[data-botea-act]');
  const dl = $('[data-botea-dl]');
  const actForm = $('[data-botea-act-form]');
  const actState = $('[data-botea-act-state]');
  const actErr = $('[data-botea-act-err]');
  let latestView;
  const paused = $('[data-botea-paused]');
  const pausedState = $('[data-botea-paused-state]');
  const resumeForm = $('[data-botea-resume-form]');
  const resumeErr = $('[data-botea-resume-err]');
  const brokerLabel = (broker) => ({ xm: 'XM', vantage: 'Vantage' }[broker] || 'Exness');

  function setCond(key, state, text) {
    const li = root.querySelector(`[data-cond="${key}"]`); if (!li) return;
    li.dataset.state = state;
    li.querySelector('[data-cond-d]').textContent = text;
  }

  function paint(vm) {
    latestView = vm;
    root.dataset.state = vm.eligible ? 'unlocked' : 'locked';
    $('[data-botea-pill-t]').textContent = vm.eligible ? S.unlocked : S.locked;
    $('[data-botea-cta-t]').textContent = vm.eligible ? S.ctaOn : S.ctaOff;
    $('[data-botea-hint]').textContent = vm.eligible ? S.ctaHintOn : S.ctaHintOff;
    cta.classList.toggle('is-on', vm.eligible);
    if (vm.eligible) { cta.href = vm.url; cta.removeAttribute('aria-disabled'); cta.removeAttribute('tabindex'); cta.setAttribute('data-track', 'cta_click'); cta.setAttribute('data-track-id', 'botea_telegram'); }
    else { cta.removeAttribute('href'); cta.setAttribute('aria-disabled', 'true'); cta.setAttribute('tabindex', '-1'); }
    // checklist
    if (vm.brokers.length) setCond('broker', 'ok', vm.brokers.map((b) => `${b.name || b.broker} · ${b.account || ''}`.trim()).join(', '));
    else setCond('broker', 'wait', S.condBrokerNone);
    linkedAccounts.hidden = vm.accounts.length === 0;
    linkedAccounts.innerHTML = vm.accounts.map((account) =>
      `<li class="be-cond" data-state="${account.status === 'approved' ? 'ok' : account.status === 'rejected' ? 'rejected' : 'pending'}">
        <div class="be-cond-b"><p class="be-cond-t">${esc(account.name)} · ${esc(account.account)}</p>
        <p class="be-cond-d">${esc([accountStatus[account.status], account.reject_reason].filter(Boolean).join(' · '))}</p></div>
      </li>`).join('');
    const ib = vm.ib;
    if (vm.ibApproved) setCond('ib', 'ok', vm.ibRequests.filter((r) => r.status === 'approved').map((r) => `${brokerLabel(r.broker)} · ${r.ib_account}`).join(', '));
    else if (ib && ib.status === 'pending') setCond('ib', 'pending', `${S.ibPending} · ${brokerLabel(ib.broker)}`);
    else if (ib && ib.status === 'rejected') setCond('ib', 'rejected', `${S.ibRejected} · ${brokerLabel(ib.broker)}${ib.reject_reason ? ' · ' + ib.reject_reason : ''}`);
    else setCond('ib', 'wait', S.condIbNone);
    $('[data-botea-result]').textContent = vm.eligible ? S.resultOn : vm.paused ? '' : S.resultOff;
    paintPaused(vm);

    if (vm.ibLinks) {
      for (const option of brokerSelect.options) option.disabled = !vm.ibLinks[option.value];
      if (brokerSelect.selectedOptions[0]?.disabled) brokerSelect.value = Object.keys(vm.ibLinks)[0] || '';
      for (const link of root.querySelectorAll('[data-botea-ib-link]')) {
        const url = safeUrl(vm.ibLinks[link.dataset.boteaIbLink]);
        link.hidden = !url;
        if (url) link.href = url;
      }
    }
    paintIb(vm);
    paintAct(vm);
  }

  // Download list: every library item tagged "Bot EA" (Admin → Chỉ báo & Bot EA, Loại = Bot EA), so a new bot appears here by itself.
  let botsLoaded = false;
  async function paintBots() {
    const grid = $('[data-botea-dl-grid]');
    if (!grid || botsLoaded) return;
    botsLoaded = true;
    let r; try { r = await api.get('/api/user/indicators'); } catch (e) { r = null; }
    const items = ((r && r.data && r.data.items) || []).filter((i) => (i.tags || []).some((tg) => String(tg).toLowerCase() === 'bot ea'));
    const vi = lang === 'vi';
    if (!items.length) { botsLoaded = false; const d = $('[data-botea-dl]'); if (d) d.hidden = true; return; }
    const esc2 = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    grid.innerHTML = items.map((i) => {
      const c = (i.content && (vi ? i.content.vi : (i.content.en && i.content.en.summary ? i.content.en : i.content.vi))) || {};
      const name = (vi ? i.name : i.name_en || i.name) || '';
      const short = i.short_name || name;
      return '<a class="be-dl-card" href="' + esc2(appHref('/chi-bao') + '#' + i.slug) + '" data-track="cta_click" data-track-id="botea_dl_' + esc2(i.slug) + '"><span class="be-dl-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/></svg></span><span class="be-dl-b"><span class="be-dl-t">' + esc2(short) + (i.version ? ' <span class="be-dl-v">v' + esc2(i.version) + '</span>' : '') + '</span><span class="be-dl-d">' + esc2(c.summary || '') + '</span><span class="be-dl-go">' + esc2(S.dlCta || '') + '</span></span></a>';
    }).join('');
  }

  // Activation box: only for eligible users. Form when there is no request or the last one was rejected.
  function paintAct(vm) {
    act.hidden = !vm.eligible;
    if (dl) dl.hidden = !vm.eligible;
    if (vm.eligible) paintBots();
    if (!vm.eligible) return;
    const a = vm.activation;
    const show = (cls, ic, t, d) => { actState.className = `be-ib-state ${cls}`; actState.innerHTML = `${ic}<div><p class="be-ib-state-t">${esc(t)}</p><p class="be-ib-state-d">${esc(d)}</p></div>`; actState.hidden = false; };
    if (a && a.status === 'pending') { show('is-pending', ICON.clock, S.actPendingT, fill(S.actPendingD, { date: dateFmt(a.created_at), account: a.account })); actForm.hidden = true; }
    else if (a && a.status === 'active') { show('is-approved', ICON.ok, S.actActiveT, fill(S.actActiveD, { account: a.account })); actForm.hidden = true; }
    else if (a && a.status === 'rejected') { show('is-rejected', ICON.x, S.actRejectedT, fill(S.actRejectedD, { reason: a.reject_reason || '—' })); actForm.hidden = false; }
    else { actState.hidden = true; actForm.hidden = false; }
  }

  // Paused for not trading (an admin decision after e-mail reminders): what happened, and the "I am trading again" request.
  function paintPaused(vm) {
    if (!paused) return;
    const p = vm.paused;
    paused.hidden = !p;
    if (!p) return;
    if (p.resume_requested_at) {
      pausedState.className = 'be-ib-state is-pending';
      pausedState.innerHTML = `${ICON.clock}<div><p class="be-ib-state-t">${esc(S.resumeAskedT)}</p><p class="be-ib-state-d">${esc(fill(S.resumeAskedD, { date: dateFmt(p.resume_requested_at) }))}</p></div>`;
      resumeForm.hidden = true;
    } else {
      pausedState.className = 'be-ib-state is-rejected';
      pausedState.innerHTML = `${ICON.x}<div><p class="be-ib-state-t">${esc(S.pausedT)}</p><p class="be-ib-state-d">${esc(fill(S.pausedD, { date: dateFmt(p.paused_at) }))}</p></div>`;
      resumeForm.hidden = false;
    }
  }

  function paintIb(vm) {
    const ib = vm.ibRequests.find((request) => (request.broker || 'exness') === brokerSelect.value);
    // IB request box: form when there is no request or the last one was rejected
    const showState = (cls, ic, t, d) => { ibState.className = `be-ib-state ${cls}`; ibState.innerHTML = `${ic}<div><p class="be-ib-state-t">${esc(t)}</p><p class="be-ib-state-d">${esc(d)}</p></div>`; ibState.hidden = false; };
    if (ib && ib.status === 'pending') { showState('is-pending', ICON.clock, S.fPendingT, fill(S.fPendingD, { date: dateFmt(ib.created_at), account: ib.ib_account })); form.hidden = true; }
    else if (ib && ib.status === 'approved') { showState('is-approved', ICON.ok, S.fApprovedT, fill(S.fApprovedD, { account: ib.ib_account })); form.hidden = true; }
    else if (ib && ib.status === 'rejected') { showState('is-rejected', ICON.x, S.fRejectedT, fill(S.fRejectedD, { reason: ib.reject_reason || '—' })); form.hidden = false; }
    else { ibState.hidden = true; form.hidden = !brokerSelect.value; }
  }

  async function load() {
    $('[data-botea-err]').hidden = true;
    const r = await api.get('/api/user/bot-ea');
    if (abort.signal.aborted) return;
    if (!r.ok || !r.data) {
      root.dataset.state = 'locked';
      $('[data-botea-pill-t]').textContent = S.locked;
      $('[data-botea-err]').hidden = false;
      return;
    }
    paint(viewModel(r.data));
  }

  on(cta, 'click', (e) => { if (!cta.classList.contains('is-on')) e.preventDefault(); });
  on($('[data-botea-retry]'), 'click', load);
  on(brokerSelect, 'change', () => {
    form.reset();
    formErr.hidden = true;
    if (latestView) paintIb(latestView);
  });
  on(form, 'submit', async (e) => {
    e.preventDefault();
    const account = form.ib_account.value.trim();
    const note = form.note.value.trim();
    formErr.hidden = true;
    if (!ACCOUNT_RE.test(account)) { formErr.textContent = S.fErrAccount; formErr.hidden = false; form.ib_account.focus(); return; }
    const btn = form.querySelector('[type=submit]'); const label = btn.querySelector('span');
    const broker = brokerSelect.value;
    if (!broker) return;
    btn.disabled = true; brokerSelect.disabled = true; label.textContent = S.fSending;
    let r;
    try { r = await api.post('/api/user/bot-ea/ib-request', { broker, ib_account: account, note }); } catch (err) { r = { ok: false }; }
    if (abort.signal.aborted) return;
    btn.disabled = false; brokerSelect.disabled = false; label.textContent = S.fSubmit;
    if (!r.ok && r.status !== 409) {
      formErr.textContent = r.errors && r.errors.ib_account ? S.fErrAccount : S.fErr; formErr.hidden = false; return;
    }
    if (r.ok) { form.reset(); if (window.BC && window.BC.toast) window.BC.toast(S.fSent); }
    await load();
  });

  on(actForm, 'submit', async (e) => {
    e.preventDefault();
    const account = actForm.account.value.replace(/\s+/g, '');
    actErr.hidden = true;
    const fail = (text, field) => { actErr.textContent = text; actErr.hidden = false; if (field) field.focus(); };
    if (!MT_RE.test(account)) return fail(S.actErrAccount, actForm.account);
    if (!actForm.ack.checked) return fail(S.actErrAck, actForm.ack);
    const btn = actForm.querySelector('[type=submit]'); const label = btn.querySelector('span');
    btn.disabled = true; label.textContent = S.actSending;
    let r;
    try { r = await api.post('/api/user/bot-ea/activation', { account, ack: true }); } catch (err) { r = { ok: false }; }
    if (abort.signal.aborted) return;
    btn.disabled = false; label.textContent = S.actSubmit;
    const code = r && r.message;
    if (!r.ok && r.status !== 409) return fail(r.errors && r.errors.account ? S.actErrAccount : r.errors && r.errors.ack ? S.actErrAck : S.fErr);
    if (!r.ok && code === 'account_taken') return fail(S.actErrTaken, actForm.account);
    if (r.ok) { actForm.reset(); if (window.BC && window.BC.toast) window.BC.toast(S.actSent); }
    await load();
  });

  on(resumeForm, 'submit', async (e) => {
    e.preventDefault();
    const account = resumeForm.account.value.replace(/\s+/g, '');
    resumeErr.hidden = true;
    if (account && !ACCOUNT_RE.test(account)) { resumeErr.textContent = S.resumeErr; resumeErr.hidden = false; resumeForm.account.focus(); return; }
    const btn = resumeForm.querySelector('[type=submit]'); const label = btn.querySelector('span');
    btn.disabled = true; label.textContent = S.resumeSending;
    let r;
    try { r = await api.post('/api/user/bot-ea/resume-request', account ? { account } : {}); } catch (err) { r = { ok: false }; }
    if (abort.signal.aborted) return;
    btn.disabled = false; label.textContent = S.resumeSubmit;
    if (!r.ok && r.status !== 409) { resumeErr.textContent = r.errors && r.errors.account ? S.resumeErr : S.fErr; resumeErr.hidden = false; return; }
    if (r.ok) { resumeForm.reset(); if (window.BC && window.BC.toast) window.BC.toast(S.resumeSent); }
    await load();
  });

  await load();
  return cleanup;
}

// Direct page load (the server-rendered page carries [data-botea]).
const direct = document.querySelector('[data-botea]');
if (direct) ready.then(() => init(direct));
