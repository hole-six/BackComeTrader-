// BackComTrader app — Withdraw (/app/rebates/withdraw, source /dashboard/withdraw). OWNER: app builder 3.
// Ledger APP-16, APP-101…APP-104; vectors "withdraw". 3 steps (amount, network, whitelisted wallet) + summary, then the
// email OTP (+2FA) confirmation modal with a 5:00 countdown. In demo mode api.js simulates every write: no funds move.
import { ROOT, PAGE, esc, t, appHref, $, $$, get, post, icon, toast, modal, CZ, whenReady, otpInput, bindOtp, storageUrl } from './rebates.js';
import { txNormalize, txIcon, txStatus, networkLabel } from './history.js';

const X = (k, v) => t(k, v, 'dashboard/transactions');
/** Amount validation, zod superRefine order (APP-103, APP-V80..V89). Returns i18n code or null. */
export function withdrawCheck({ amount, available, chain }) {
  const r = Number(amount);
  if (!(r > 0)) return 'amount_required';
  if (r > available) return 'amount_max';
  if (chain && r < chain.minAmount) return `amount_min{min:${chain.minAmount}}`;
  if (chain && r <= chain.fee) return `amount_min{min:${Math.max(chain.minAmount, chain.fee)}}`;
  return null;
}
/** You receive = max(0, amount − fee) (APP-V90..V92). */
export const withdrawReceive = (amount, fee) => Math.max(0, (Number(amount) || 0) - (fee || 0));
/** Quick chip floor(100·x)/100 (APP-V93..V97). */
export const withdrawChip = (available, pct) => { const e = (available * pct) / 100; return e > 0 ? String(Math.floor(100 * e) / 100) : ''; };
/** Address shorten > 18 chars (APP-V98/V99). */
export const shortAddr = (e) => (e.length > 18 ? `${e.slice(0, 8)}…${e.slice(-6)}` : e);
/** OTP / 2FA / recovery rules (APP-V100..V107) and m:ss countdown (APP-V108..V110). */
export const otpOk = (s) => /^\d{6}$/.test(s);
export const twoFaOk = (s, recovery) => (recovery ? /^[A-Za-z0-9]{10}$/ : /^\d{6}$/).test(s);
export const sanitizeRecovery = (s) => String(s ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10);
export const mmss = (e) => `${Math.floor(e / 60)}:${String(e % 60).padStart(2, '0')}`;
const errMsg = (code) => { if (!code) return ''; const m = /^amount_min\{min:(.+)\}$/.exec(code); return m ? X('payout_modal.errors.amount_min', { min: m[1] }) : X(`payout_modal.errors.${code}`); };
const isUid = (c) => !!c && /internal/i.test(c.chain);
const normNet = (e) => { const m = /^internal_transfer_(\w+)$/i.exec(e || ''); return m ? `${m[1].toLowerCase()}_internal_transfer` : e; };
// Supported brokers (docs/DECISIONS.md, owner 2026-12-02): exchange-UID transfers only make sense for crypto exchanges, so a
// UID network is offered only while its exchange is in window.BC_SUPPORTED. USDT payouts to the user's own wallet stay.
const SUPPORTED = (window.BC_SUPPORTED && window.BC_SUPPORTED.length ? window.BC_SUPPORTED : ['exness', 'xm', 'vantage']).map(String);
const uidVenue = (id) => { const m = /^(\w+?)_internal_transfer$/i.exec(normNet(id) || ''); return m ? m[1].toLowerCase().replace(/^gateio$/, 'gate-io') : null; };
/** true when a payout network may be offered: on-chain networks always, exchange-UID networks only for a supported venue. */
export const networkOffered = (id, chain) => !(/internal/i.test(chain || '') || uidVenue(id)) || SUPPORTED.includes(uidVenue(id));
// chain logos (the source serves /images/networks/*.png; BackComTrader draws simple marks, exchange UIDs use the broker logos)
const CHAIN = {
  tron: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#EF0027"/><path fill="#fff" d="M8 9l14 2.5 3 3.3-9.6 11.7zm2.3 1.7l5 12.4.8-7zm6.8 5.6-.7 6 6.5-8zm.8-1.5 5.7-.9-2-2.2zm-1.2-.4 3.8-3.3-8-1.4z"/></svg>',
  bsc: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#F3BA2F"/><path fill="#fff" d="M16 7l2.6 2.6-6.4 6.4-2.6-2.6zm4.4 4.4L23 14l-7 7-2.6-2.6zM9.6 13.4 12.2 16l-2.6 2.6L7 16zm12.8 0L25 16l-2.6 2.6L19.8 16zM16 20.6l2.6 2.6L16 25.8l-2.6-2.6z"/></svg>',
  aptos: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#e8e8e8"/><path fill="#111" d="M8 11h16v1.8H8zm0 4.2h16V17H8zm0 4.2h16v1.8H8z"/></svg>',
  solana: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#14111f"/><defs><linearGradient id="msol" x1="0" x2="1"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs><path fill="url(#msol)" d="M10 10h13l-2 2.4H8zm0 9.6h13l-2 2.4H8zm11-4.8H8l2 2.4h13z"/></svg>',
};
function chainLogo(c, size = 28) {
  const r = Math.round(0.26 * size);
  // 'mchain:<key>', or a network we draw ourselves: the API's default images/networks/*.png files are not shipped
  const key = String(c.image || '').startsWith('mchain:') ? c.image.slice(7) : CHAIN[c.id] ? c.id : /^TRX$/i.test(c.chain || '') ? 'tron' : /^BSC$/i.test(c.chain || '') ? 'bsc' : null;
  if (key && CHAIN[key]) return `<span class="m-chain" style="width:${size}px;height:${size}px;border-radius:${r}px">${CHAIN[key]}</span>`;
  const s = c.image_url || (c.image ? storageUrl(c.image) : '');
  return s ? `<img class="m-chain" src="${esc(s)}" alt="" width="${size}" height="${size}" style="border-radius:${r}px" loading="lazy">` : `<span class="m-chain m-chain--blank" style="width:${size}px;height:${size}px;border-radius:${r}px"></span>`;
}

async function withdrawPage() {
  const body = $('[data-m-body]', ROOT);
  const st = { loading: true, available: 0, recent: [], chains: [], wallets: [], profile: null, form: { amount: '', chainId: '', walletId: '' }, touched: { amount: false }, submitted: false, submitting: false };
  const loadSummary = async () => { const e = await get('/user/transactions/summary', { type: 'withdraw', per_page: 5 }); if (e.success && e.data) { st.available = parseFloat(e.data.summary?.balance?.current || '0') || 0; st.recent = (e.data.transactions?.data ?? []).map(txNormalize); } };
  await Promise.allSettled([loadSummary(),
    get('/user/networks').then((e) => { if (e.success && e.data) st.chains = Object.entries(e.data).filter(([id, a]) => a.status !== 'inactive' && networkOffered(id, a.chain)).map(([id, a]) => ({ id, name: a.name, chain: a.chain || '', fee: Number(a.fee || 0), minAmount: Number(a.min_amount || 0), image: a.image || '', image_url: a.image_url || '' })); }),
    get('/user/whitelist-addresses').then((e) => { if (e.success && e.data) st.wallets = e.data.filter((x) => x.is_active !== false && networkOffered(x.network, '')).map((x) => ({ id: x.id, address: x.address, network: normNet(x.network), label: x.label || '', whitelisted: !!x.is_active })); }),
    get('/user/profile').then((e) => { if (e.success && e.data) st.profile = { email: e.data.email, emailVerified: !!e.data.email_verified_at, twoFactor: !!e.data.two_factor_enabled }; })]);
  st.loading = false;
  const pendingTx = () => st.recent.find((e) => e.kind === 'withdraw' && e.status === 'pending') || null;
  const minAll = () => (st.chains.length ? Math.min(...st.chains.map((e) => e.minAmount)) : 0);
  const blocked = () => (!!st.profile && !st.profile.emailVerified) || !!pendingTx();
  const chain = () => st.chains.find((e) => e.id === st.form.chainId) || null;
  const errors = () => {
    const f = st.form, c = chain(); const e = {};
    if (!f.amount.trim()) e.amount = 'amount_required'; else { const a = withdrawCheck({ amount: f.amount, available: st.available, chain: c }); if (a) e.amount = a; }
    if (!f.chainId) e.chainId = 'network_required';
    if (!f.walletId) e.walletId = 'wallet_required';
    return e;
  };
  const stepCard = (n, title, done, right, inner) => `<section class="m-wstep"><header class="m-wstep__h"><div class="m-wstep__t"><span class="m-wstep__n${done ? ' is-done' : ''}">${done ? icon('check', 'm-ic m-ic--35') : n}</span><h2>${esc(title)}</h2></div>${right || ''}</header>${inner}</section>`;
  function render() {
    const f = st.form, c = chain(), E = errors(), B = blocked(), P = pendingTx(), emailUnverified = !!st.profile && !st.profile.emailVerified;
    const L = Number(f.amount) || 0, fee = c?.fee || 0, recv = withdrawReceive(L, fee);
    const W = L > 0 && L <= st.available && (!c || (L >= c.minAmount && L > c.fee));
    const wallets = c ? st.wallets.filter((w) => w.network === c.id) : []; const G = wallets.find((w) => String(w.id) === f.walletId) || null;
    const valid = !Object.keys(E).length;
    const showAmt = (st.touched.amount || st.submitted) && E.amount;
    let h = `<div class="m-head m-txhead"><div class="m-head__main"><h1 class="m-h1">${esc(X('wd.title'))}</h1><p class="m-sub">${esc(X('wd.subtitle'))}</p></div><a href="${appHref('/rebates/transactions')}" class="m-btn m-btn--ghost">${icon('clock', 'm-ic m-ic--4')}${esc(X('wd.history'))}</a></div>`;
    if (emailUnverified) h += `<div class="m-wban m-wban--warn" role="alert">${icon('mail', 'm-ic m-ic--6')}<div class="m-grow"><p class="m-wban__t">${esc(X('wd.blocked_email_title'))}</p><p class="m-wban__d">${esc(X('wd.blocked_email_desc'))}</p></div><button type="button" class="m-wban__btn" data-resendverify>${esc(X('wd.resend'))}</button></div>`;
    if (!emailUnverified && P) h += `<div class="m-wban m-wban--sky" role="status">${icon('clock', 'm-ic m-ic--6')}<div><p class="m-wban__t">${esc(X('wd.blocked_pending_title'))}</p><p class="m-wban__d">${esc(X('wd.blocked_pending_desc', { amount: CZ(P.amount) }))}</p></div></div>`;
    if (!st.loading && !B && minAll() > 0 && st.available < minAll()) h += `<div class="m-wban m-wban--low">${icon('warn', 'm-ic m-ic--5')}${esc(X('wd.low_balance', { min: minAll() }))}</div>`;
    const groups = [{ key: 'chain', title: X('wd.group_chain'), items: st.chains.filter((e) => !isUid(e)) }, { key: 'uid', title: X('wd.group_uid'), items: st.chains.filter(isUid) }].filter((g) => g.items.length);
    const amountCard = stepCard(1, X('wd.step_amount'), W && !!f.amount, `<span class="m-wavail">${esc(X('wd.available'))}: <button type="button" data-max>$${CZ(st.available)}</button></span>`,
      `<div class="m-wamt"><span>$</span><input id="withdraw-amount" name="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${esc(f.amount)}" ${B ? 'disabled' : ''} aria-label="${esc(X('wd.step_amount'))}" aria-invalid="${!!showAmt}"></div><div class="m-wchips">${[25, 50, 75].map((p) => `<button type="button" data-pct="${p}" ${B || st.available <= 0 ? 'disabled' : ''}>${p}%</button>`).join('')}<button type="button" class="is-max" data-pct="100" ${B || st.available <= 0 ? 'disabled' : ''}>${esc(X('payout_modal.max'))}</button></div>${showAmt ? `<p class="m-ferr" id="amount-err">${esc(errMsg(E.amount))}</p>` : ''}`);
    const netCard = stepCard(2, X('wd.step_network'), !!c, '', `<div class="m-wnets" role="radiogroup" aria-label="${esc(X('wd.step_network'))}">${groups.map((g) => `<div><p class="m-wgroup">${esc(g.title)}</p><div class="m-wgrid">${g.items.map((e) => { const on = e.id === f.chainId, n = st.wallets.filter((w) => w.network === e.id).length; return `<button type="button" role="radio" aria-checked="${on}" data-chain="${esc(e.id)}" class="m-wnet${on ? ' is-on' : ''}" ${B ? 'disabled' : ''}>${chainLogo(e)}<span class="m-wnet__m"><span class="m-wnet__n">${esc(e.name)}</span><span class="m-wnet__f">${esc(e.fee > 0 ? X('wd.fee', { fee: e.fee }) : X('wd.free'))} · ${esc(X('wd.min', { min: e.minAmount }))}</span></span>${n > 0 ? `<span class="m-wnet__c" title="${esc(X('wd.step_wallet'))}">${n}</span>` : ''}</button>`; }).join('')}</div></div>`).join('')}</div>${st.submitted && E.chainId ? `<p class="m-ferr">${esc(errMsg(E.chainId))}</p>` : ''}`);
    const walletInner = c ? (wallets.length ? `<div class="m-wwals" role="radiogroup" aria-label="${esc(X('wd.step_wallet'))}">${wallets.map((w) => { const on = String(w.id) === f.walletId; return `<button type="button" role="radio" aria-checked="${on}" data-wallet="${esc(w.id)}" class="m-wwal${on ? ' is-on' : ''}" ${B ? 'disabled' : ''}><span class="m-wwal__r">${on ? '<span></span>' : ''}</span><span class="m-wwal__m"><span class="m-wwal__l">${esc(w.label || X('payout_modal.unnamed_wallet'))}</span><span class="m-wwal__a">${isUid(c) ? `${esc(X('wd.uid_label'))} ` : ''}${esc(w.address)}</span></span><span class="m-wwal__ok">${icon('shield', 'm-ic m-ic--35')}${esc(X('payout_modal.whitelisted'))}</span></button>`; }).join('')}</div>` : `<div class="m-wnowal"><p>${esc(X('wd.no_wallet_for_network', { network: c.name }))}</p><a href="${appHref('/settings/wallets')}" class="m-btn m-btn--sm">${icon('plus', 'm-ic m-ic--4')}${esc(X('wd.add_wallet'))}</a></div>`) : `<p class="m-wchoose">${esc(X('wd.choose_network_first'))}</p>`;
    const walletCard = stepCard(3, X('wd.step_wallet'), !!G, `<a href="${appHref('/settings/wallets')}" class="m-wmanage">${esc(X('wd.manage_wallets'))}</a>`, `${walletInner}${st.submitted && E.walletId && c ? `<p class="m-ferr">${esc(errMsg(E.walletId))}</p>` : ''}`);
    const recent = `<section class="m-wrecent"><header><h2>${esc(X('wd.recent'))}</h2><a href="${appHref('/rebates/transactions')}">${esc(X('wd.view_all'))}</a></header>${!st.recent.length ? `<p class="m-wrecent__e">${esc(X('wd.recent_empty'))}</p>` : `<ul>${st.recent.map((e) => `<li>${txIcon(e, 32)}<div class="m-grow m-min0"><p class="m-wrecent__a">−$${CZ(e.amount)}</p><p class="m-wrecent__d">${esc(e.createdAt.toLocaleDateString())} ${e.network ? `· ${esc(networkLabel(e.network))}` : ''}</p></div>${txStatus(e.status)}</li>`).join('')}</ul>`}</section>`;
    const summary = `<section class="m-wsum"><div class="m-wsum__glow" aria-hidden="true"></div><h2>${esc(X('wd.summary'))}</h2><dl><div><dt>${esc(X('wd.amount'))}</dt><dd class="m-b">$${CZ(L)}</dd></div><div><dt>${esc(X('wd.network_fee'))}</dt><dd>${c ? (c.fee > 0 ? `−$${CZ(c.fee)}` : esc(X('wd.free'))) : '-'}</dd></div><div><dt>${esc(X('wd.network'))}</dt><dd class="m-trunc">${esc(c?.name ?? '-')}</dd></div><div><dt>${esc(X('wd.to'))}</dt><dd class="m-mono m-xs m-trunc" title="${esc(G?.address ?? '')}">${G ? esc(shortAddr(G.address)) : '-'}</dd></div></dl><div class="m-wsum__recv"><p>${esc(X('wd.you_receive'))}</p><p class="m-wsum__big">$${CZ(recv)}</p>${c && c.fee > 0 ? `<p class="m-wsum__note">${esc(X('wd.fee_note'))}</p>` : ''}</div><button type="submit" form="withdraw-form" class="m-btn m-btn--xl m-btn--block" ${!valid || st.submitting || B ? 'disabled' : ''}>${st.submitting ? `${icon('refresh', 'm-ic m-ic--5 m-spin')}${esc(X('payout_modal.submitting'))}` : esc(X('wd.continue'))}</button><p class="m-wsum__steps">${esc(X('wd.steps_note', { twofa: st.profile?.twoFactor ? X('wd.twofa_suffix') : '' }))}</p></section>`;
    h += `<form id="withdraw-form" class="m-wgridmain" novalidate><div class="m-wmain">${groups.some((g) => g.key === 'uid') ? `<p class="m-whint">${esc(X('wd.uid_only_hint'))} <a href="${appHref('/rebates/connect')}">${esc(X('wd.uid_only_link'))}</a></p>` : `<p class="m-whint">${esc(t('app:wd_usdt_hint'))} <a href="${appHref('/settings/wallets')}">${esc(X('wd.manage_wallets'))}</a></p>`}${amountCard}${netCard}${walletCard}</div><aside class="m-waside">${summary}${recent}</aside></form>`;
    const fa = document.activeElement?.name === 'amount' ? document.activeElement.selectionStart : null;
    body.innerHTML = h;
    if (fa !== null && document.activeElement !== $('#withdraw-amount', body)) { const i = $('#withdraw-amount', body); i.focus(); }
  }
  const setAmount = (v) => { st.form.amount = v; st.touched.amount = true; render(); };
  body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-max]')) { setAmount(withdrawChip(st.available, 100)); return; }
    const p = e.target.closest('[data-pct]'); if (p) { setAmount(withdrawChip(st.available, Number(p.dataset.pct))); return; }
    const c = e.target.closest('[data-chain]'); if (c) { st.form.chainId = c.dataset.chain; const ws = st.wallets.filter((w) => w.network === c.dataset.chain); st.form.walletId = ws.length === 1 ? String(ws[0].id) : ''; render(); return; }
    const w = e.target.closest('[data-wallet]'); if (w) { st.form.walletId = w.dataset.wallet; render(); return; }
    const rv = e.target.closest('[data-resendverify]'); if (rv && st.profile?.email) { rv.disabled = true; const r = await post('/auth/email/resend', { email: st.profile.email }); r.success ? toast(X('wd.resent')) : toast(r.message || X('toast.resend_error'), 'error'); rv.disabled = false; }
  });
  body.addEventListener('input', (e) => { if (e.target.name === 'amount') { st.form.amount = e.target.value; const pos = e.target.value; render(); const i = $('#withdraw-amount', body); i.focus(); i.value = pos; } });
  body.addEventListener('focusout', (e) => { if (e.target.name === 'amount' && !st.touched.amount) { st.touched.amount = true; render(); } });
  body.addEventListener('submit', async (e) => {
    e.preventDefault(); st.submitted = true; st.touched.amount = true;
    if (Object.keys(errors()).length || blocked()) { render(); return; }
    if (!st.profile?.email) { toast(X('toast.email_error'), 'error'); return; }
    const c = chain(), w = st.wallets.find((x) => String(x.id) === st.form.walletId); if (!c || !w) return;
    st.submitting = true; render();
    const r = await post('/user/transactions', { type: 'withdraw', amount: parseFloat(st.form.amount), detail: JSON.stringify({ name: w.label, network: c.id, address: w.address }), whitelist_address_id: w.id ? String(w.id) : undefined });
    st.submitting = false; render();
    if (r.success) { toast(X('toast.otp_sent')); openOtp(X('wd.confirm_line', { amount: CZ(parseFloat(st.form.amount)), wallet: w.label || w.address, network: c.name }), r.demo); } else toast(r.message || X('toast.payout_submit_error'), 'error');
  });
  /** OTP + 2FA confirmation modal (D). */
  function openOtp(summary, demo) {
    const two = !!st.profile?.twoFactor; let expires = Date.now() + 3e5, recovery = false, busy = false, lastKey = '', timer;
    const m = modal(`<h2 class="m-dlg__t">${esc(X('verification_modal.title'))}</h2><p class="m-sr">${esc(X('verification_modal.sent_to'))} ${esc(st.profile.email)}</p><div class="m-otpbox"><div class="m-otpbox__ic">${icon('mail', 'm-ic m-ic--6')}</div><p class="m-otpbox__k">${esc(X('verification_modal.sent_to'))}</p><p class="m-otpbox__e">${esc(st.profile.email)}</p>${summary ? `<p class="m-otpbox__s">${esc(summary)}</p>` : ''}${demo ? '<p class="m-otpbox__demo">Demo: any 6-digit code works. No funds move.</p>' : ''}</div>
      <form class="m-otpform" novalidate>${two ? `<div class="m-otpf" data-f="2fa"><label class="m-label" for="withdraw-2fa" data-2falbl>${esc(X('verification_modal.enter_2fa'))}</label><div data-2fawrap>${otpInput({ id: 'withdraw-2fa', label: X('verification_modal.enter_2fa') })}</div><input id="withdraw-recovery" class="m-input m-input--lg m-input--mono" maxlength="10" autocomplete="off" hidden placeholder="XXXXXXXXXX"><button type="button" class="m-linkbtn m-otpf__tog" data-recovery>${esc(X('verification_modal.enter_recovery'))}</button><p class="m-ferr" data-err="2fa" hidden></p></div>` : ''}
      <div class="m-otpf"><label class="m-label" for="withdraw-otp">${esc(X('verification_modal.enter_otp'))}</label><div class="m-otpf__c">${otpInput({ id: 'withdraw-otp', label: X('verification_modal.enter_otp'), autofocus: !two })}</div><p class="m-ferr" data-err="otp" hidden></p></div>
      <div class="m-otpresend"><p>${esc(X('verification_modal.didnt_receive'))}</p><p data-countdown></p></div>
      <div class="m-otpbtns"><button type="button" class="m-btn m-btn--ghost" data-cancel>${esc(X('verification_modal.cancel'))}</button><button type="submit" class="m-btn" disabled>${esc(X('verification_modal.verify'))}</button></div></form>`, { label: X('verification_modal.title'), onClose: () => clearInterval(timer) });
    const f = $('.m-otpform', m.el), sub = $('button[type=submit]', f), cd = $('[data-countdown]', f);
    const otp = bindOtp($('[data-otp="withdraw-otp"]', f), { onChange: () => { setErr('otp', ''); sync(); } });
    const tf = two ? bindOtp($('[data-otp="withdraw-2fa"]', f), { onChange: () => { setErr('2fa', ''); sync(); } }) : null;
    const rec = $('#withdraw-recovery', f);
    const code2 = () => (two ? (recovery ? rec.value : tf.value) : '');
    const ready = () => otpOk(otp.value) && (!two || twoFaOk(code2(), recovery));
    const setErr = (k, msg) => { const p = $(`[data-err="${k}"]`, f); if (!p) return; p.textContent = msg; p.hidden = !msg; };
    const sync = () => { sub.disabled = !ready() || busy; const key = `${otp.value}|${code2()}`; if (ready() && !busy && key !== lastKey) { lastKey = key; submit(); } };
    const tick = () => { const s = Math.max(0, Math.floor((expires - Date.now()) / 1000)); cd.innerHTML = s > 0 ? `<span class="m-dim4">${esc(X('verification_modal.resend_in'))} ${mmss(s)}</span>` : `<button type="button" class="m-otplink" data-resend>${esc(X('verification_modal.resend_code'))}</button>`; };
    timer = setInterval(tick, 1000); tick();
    if (rec) rec.addEventListener('input', () => { rec.value = sanitizeRecovery(rec.value); setErr('2fa', ''); sync(); });
    f.addEventListener('click', async (ev) => {
      if (ev.target.closest('[data-cancel]') && !busy) { m.close(); return; }
      if (ev.target.closest('[data-recovery]')) { recovery = !recovery; $('[data-2fawrap]', f).hidden = recovery; rec.hidden = !recovery; $('[data-2falbl]', f).textContent = recovery ? X('verification_modal.enter_recovery') : X('verification_modal.enter_2fa'); ev.target.textContent = recovery ? X('verification_modal.enter_2fa') : X('verification_modal.enter_recovery'); setErr('2fa', ''); (recovery ? rec : tf.input).focus(); sync(); return; }
      const rs = ev.target.closest('[data-resend]'); if (rs) { rs.disabled = true; rs.textContent = X('verification_modal.resending'); const r = await post('/user/withdraw/resend-otp', { type: 'withdraw', email: st.profile.email, ...(code2() ? { two_factor_code: code2() } : {}) }); if (r.success) { expires = Date.now() + 3e5; toast(X('toast.new_otp_sent')); setErr('otp', ''); } else toast(r.message || X('toast.resend_error'), 'error'); tick(); }
    });
    f.addEventListener('submit', (ev) => { ev.preventDefault(); if (!otpOk(otp.value)) { setErr('otp', X('verification_modal.errors.enter_otp')); return; } if (two && !twoFaOk(code2(), recovery)) { setErr('2fa', X(recovery ? 'verification_modal.errors.enter_recovery' : 'verification_modal.errors.enter_2fa')); return; } submit(); });
    async function submit() {
      busy = true; m.el.dataset.busy = '1'; sub.disabled = true; sub.innerHTML = `${icon('refresh', 'm-ic m-ic--4 m-spin')}${esc(X('verification_modal.verifying'))}`;
      const r = await post('/user/withdraw/verify-otp', { otp: otp.value, email: st.profile.email, ...(code2() ? { two_factor_code: code2() } : {}) });
      busy = false; delete m.el.dataset.busy; sub.textContent = X('verification_modal.verify'); sub.disabled = !ready();
      if (r.success) { toast(X('toast.payout_success')); m.close(); st.form = { amount: '', chainId: '', walletId: '' }; st.touched.amount = false; st.submitted = false; await loadSummary(); render(); return; }
      const one = (v) => (Array.isArray(v) ? v[0] : v); const e2 = one(r.errors?.two_factor_code), e1 = one(r.errors?.otp);
      if (e2) setErr('2fa', e2); if (e1) setErr('otp', e1); if (!e1 && !e2) setErr('otp', (typeof r.message === 'string' && r.message) || X('verification_modal.errors.invalid_otp'));
      otp.setStatus('error');
    }
  }
  render();
}
if (PAGE === 'withdraw') whenReady().then(withdrawPage);
void $$;
