// BackComTrader app — Connect a broker (/app/rebates/connect?type=forex; ?type=crypto only while a crypto venue is
// supported). OWNER: app UI v2. Ledger APP-12, APP-91…APP-94; vectors "connect".
// Supported brokers (docs/DECISIONS.md, owner 2026-12-02): the picker lists only window.BC_SUPPORTED (Exness, XM, Vantage);
// the crypto tab disappears while no crypto venue is supported, and a hidden ?exchange= falls back to the picker.
// Partner links/codes come from #ap-boot partners (src/pages/app/_shell.mjs PARTNERS: Exness bc1000; XM, Vantage pending owner),
// replaced by the admin-edited ones from GET /api/public/brokers when it answers (same endpoint as the site).
// Picker (Crypto/Forex tabs, search, HOT, status), guide panel (rate split, video, docs link, fee table), 3-step flows:
//   crypto  : register via partner link/code -> find UID -> POST /user/user-exchanges {exchange_id, cashback_type:'auto', uid}
//   forex   : email -> POST /user/user-forex-exchanges {exchange_id, connection_data:{email}} -> 6-digit code (Vantage polling)
//   IB      : XM (account only) / HFM (wallet id + account) + email -> instant approval
// No star ratings / 24h volume / trader counts are shown (BackComTrader rule: no unverifiable stats).
import { ROOT, PAGE, LANG, LOCALE, esc, t, appHref, $, $$, get, post, api, icon, ytLogo, exLogo, toast, modal, copyText, whenReady, codeForm, bindCodeForm, forexRef } from './rebates.js';
import { boot } from './api.js';

const SUPPORTED = (window.BC_SUPPORTED && window.BC_SUPPORTED.length ? window.BC_SUPPORTED : ['exness', 'xm', 'vantage']).map(String);
const CRYPTO_SLUGS = ['okx', 'bybit', 'bingx', 'binance', 'bitget', 'mexc', 'gate-io', 'kucoin', 'bitunix', 'blofin', 'lbank'];
const CRYPTO_ON = SUPPORTED.some((x) => CRYPTO_SLUGS.includes(x));
// build-time partners, overridden by the admin-edited ones from GET /api/public/brokers (livePartners, before the list renders)
const PARTNERS = { ...((boot && boot.partners) || {}) };
function livePartners(r) {
  const list = r && r.success && r.data && Array.isArray(r.data.brokers) ? r.data.brokers : [];
  for (const b of list) { if (!b || !b.slug) continue; const p = PARTNERS[b.slug] || {}; PARTNERS[b.slug] = { ...p, name: b.name || p.name, href: b.signup_url || p.href, code: b.partner_code || p.code }; }
}
const slugKey = (e) => String(e.slug || e.name || '').toLowerCase().replace(/\s+markets?$/, '').replace(/[^a-z0-9-]/g, '');
/** true when the venue is offered (src/config/brokers.mjs switch, mirrored in window.BC_SUPPORTED). */
export const venueOn = (e) => SUPPORTED.includes(slugKey(e));
/** owner partner link + code override (docs/PARTNER-CODES.md). */
export function withPartner(e) { const p = PARTNERS[slugKey(e)]; return p ? { ...e, auto_link: p.href, ref_code: p.code, register_url: p.href, pendingOwner: !!p.pending } : e; }

const HOT = ['okx', 'bybit', 'bitget', 'binance'];
const IB = { hfm: { field: 'wallet_id' }, xm: { field: 'client_id', byAccount: true } };
/** Forex/IB email rule er (APP-93, APP-V222..V225). */
export const EMAIL_CONNECT = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
/** IB uid/account rule (APP-V214..V218). */
export const ibDigits = (s) => /^\d{4,12}$/.test(s);
/** Binance UID rule (APP-V219..V221). */
export const binanceUid = (s) => /^\d+$/.test(s);
const VN_ONLY = /vietnam|zalo|0358|\+84|\bVND\b|Backcom (?:Exness|XM|Vantage|HFM)\b|[àáảãạăắằẳẵặâấầẩẫậđèẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;
const C = (k, v) => t(k, v, 'dashboard/exchanges/connect');
const norm = (e) => String(e || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// CFD brokers: the two rates are the same share paid two ways (auto or manual), not two parts to add up
const totalRate = (e) => (e.broker_type === 'forex' ? Math.max(Number(e.auto_rate || 0), Number(e.manual_rate || 0)) : Number(e.auto_rate || 0) + Number(e.manual_rate || 0));
// Per-venue guides exist only for supported venues (src/config/brokers.mjs, docs.mjs writes /docs/guides.json); other
// venues link to the general "Connecting" article instead of a guide page that is not built.
let GUIDES = null;
fetch(`${appHref('/docs')}/guides.json`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : [])).then((l) => { GUIDES = new Set(l.map((x) => String(x.slug))); }).catch(() => { GUIDES = new Set(); });
const docsHref = (e) => { const s = String(e.slug || e.id); return appHref(GUIDES && GUIDES.has(s) ? `/docs/exchanges/${s}` : '/docs/connect'); };
const ytId = (u) => { if (!u) return null; const m = u.trim().match(/^https?:\/\/(?:(?:www|m)\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i); return m ? m[1] : null; };
const feePct = (e, d = 3) => `${Number(e).toLocaleString(LOCALE, { maximumFractionDigits: d })}%`;
const mapEx = (e) => ({ id: String(e.id ?? ''), name: e.name ?? '', slug: e.slug ?? null, logo: e.logo ?? '', auto_link: e.auto_link ?? '', ref_code: e.ref_code ?? '', order_id: Number(e.order_id ?? 0) || 999, broker_type: e.broker_type ?? 'crypto', allow_connect: Number(e.allow_connect ?? 1) === 1 || e.allow_connect === true, auto_rate: Number(e.auto_rate ?? 0), manual_rate: Number(e.manual_rate ?? 0), tutorialUrl: e.tutorialUrl ?? null, uuidGuideUrl: e.uuidGuideUrl ?? null, description: e.description ?? '', detail: e.detail ?? null, spot_maker_fee: e.spot_maker_fee, spot_taker_fee: e.spot_taker_fee, future_maker_fee: e.future_maker_fee, future_taker_fee: e.future_taker_fee, connection_fields: e.connection_fields ?? null });

/** Client validation of the crypto UID form (APP-93): trimmed, required; Binance digits only. Returns i18n message or null. */
export function validateUid(ex, raw) {
  const v = String(raw ?? '').trim();
  if (!v) return C('uid.validation.required');
  if (String(ex.slug) === 'binance' && !binanceUid(v)) return C('uid.validation.invalid_format');
  return null;
}
/** Client validation of the IB flow (eV): returns { field, message } or null. */
export function validateIb(cfg, label, uid, account, email, exName) {
  if (!cfg.byAccount && !ibDigits(uid.trim())) return { field: 'uid', message: C('v2.ib_uid_invalid', { label }) };
  if (!ibDigits(account.trim())) return { field: 'account', message: C('v2.ib_account_invalid') };
  const e = email.trim().toLowerCase();
  if (!e) return { field: 'email', message: C('v2.fx_email_required') };
  if (!EMAIL_CONNECT.test(e)) return { field: 'email', message: C('v2.fx_email_invalid') };
  return null;
}

async function connectPage() {
  const body = $('[data-m-body]', ROOT);
  const q = new URLSearchParams(location.search);
  const st = { loading: true, list: [], userEx: [], userFx: [], guides: {}, kind: q.get('type') === 'forex' || !CRYPTO_ON ? 'forex' : 'crypto', sel: null, search: '', done: null, profileEmail: '' };
  const loadFx = async () => { const r = await get('/user/user-forex-exchanges'); if (r.success && Array.isArray(r.data)) st.userFx = r.data; };
  const loadEx = async () => { const r = await get('/user/user-exchanges'); if (r.success && r.data) st.userEx = Array.isArray(r.data.data) ? r.data.data : []; };
  const inKind = (k) => st.list.filter((e) => (e.broker_type === 'forex') === (k === 'forex'));
  const status = (e) => {
    if (e.broker_type === 'forex') { const n = st.userFx.filter((x) => String(x.exchange?.id ?? x.exchange_id) === e.id); const i = n.find((x) => x.status === 'approved') ?? n.find((x) => x.status === 'pending') ?? n[0]; return i ? { id: i.id, uid: i.connection_data?.email ?? null, status: i.status } : null; }
    const c = st.userEx.filter((x) => String(x.exchange?.id) === e.id); return c.find((x) => x.status === 'approved') ?? c.find((x) => x.status === 'pending') ?? c[0] ?? null;
  };
  const maxLabel = (e) => { const g = st.guides[norm(e.slug)]; return e.broker_type === 'forex' && g?.max_rebate ? g.max_rebate.replace(/\s*\/\s*/g, '/') : totalRate(e) > 0 ? `${totalRate(e)}%` : '—'; };
  const setKind = (k) => { if (k === st.kind) return; st.kind = k; st.done = null; st.search = ''; const L = inKind(k); const f = L.find((e) => e.allow_connect) ?? L[0]; st.sel = f ? f.id : null; const u = new URL(location.href); u.search = `?type=${k}`; history.replaceState(null, '', u); render(); };

  const head = () => { const fx = st.kind === 'forex'; return `<header class="m-dhead m-chead"><div class="m-dhead__l"><a href="${appHref(CRYPTO_ON && !fx ? '/rebates/crypto' : '/rebates/forex')}" class="m-back" aria-label="${esc(C('navigation.back'))}">${icon('left', 'm-ic m-ic--4')}</a><div class="m-min0"><h1 class="m-dh1">${esc(fx ? C('v2.fx_title') : C('v2.title'))}</h1><p class="m-csub">${esc(fx ? C('v2.fx_subtitle') : C('v2.subtitle'))}</p></div></div><a href="${appHref(fx ? '/docs/forex' : '/docs/connect')}" class="m-btn m-btn--ghost m-btn--sm">${icon('book', 'm-ic m-ic--4 is-accent')}${esc(C('v2.how_it_works', 'How it works'))}</a></header>`; };
  const picker = () => {
    const L = inKind(st.kind); const s = st.search.trim().toLowerCase(); const F = s ? L.filter((e) => e.name.toLowerCase().includes(s)) : L;
    return `<aside class="m-pick">${CRYPTO_ON ? '' : `<p class="m-pick__cap"><span>${esc(t('app:hero_partners'))}</span><b>${L.length}</b></p>`}<div class="m-kind" role="tablist"${CRYPTO_ON ? '' : ' hidden'}>${(CRYPTO_ON ? ['crypto', 'forex'] : ['forex']).map((k) => `<button type="button" role="tab" aria-selected="${st.kind === k}" data-kind="${k}" class="${st.kind === k ? 'is-on' : ''}"><span>${k === 'crypto' ? 'Crypto' : 'Forex'}</span><span class="m-kind__n">${inKind(k).length}</span></button>`).join('')}</div>
      <label class="m-pick__search">${icon('search', 'm-ic m-ic--4')}<input type="search" name="exsearch" value="${esc(st.search)}" placeholder="${esc(C('v2.search', 'Search exchanges…'))}" class="m-input m-input--lg"></label>
      <ul class="m-pick__list">${F.map((e) => { const x = status(e), on = e.id === st.sel, hot = HOT.includes(String(e.slug)); const sub = e.allow_connect ? (x?.status === 'approved' ? C('v2.connected', 'Connected') : x?.status === 'pending' ? C('v2.pending', 'Pending review') : C('v2.rebate_up_to', 'Rebate up to')) : e.broker_type === 'forex' ? C('v2.fx_no_stats_badge') : C('uid.locked.badge');
        return `<li><button type="button" class="m-exitem${on ? ' is-on' : ''}${e.allow_connect ? '' : ' is-locked'}" data-ex="${esc(e.id)}" aria-pressed="${on}">${on ? '<span class="m-exitem__bar"></span>' : ''}${exLogo(e.logo, e.name, 36)}<span class="m-exitem__txt"><span class="m-exitem__name"><span class="m-trunc">${esc(e.name)}</span>${hot ? icon('flame', 'm-ic m-ic--35 m-hot') : ''}</span><span class="m-exitem__sub">${esc(sub)}</span></span><span class="m-exitem__rate">${esc(maxLabel(e))}</span>${x?.status === 'approved' ? icon('check', 'm-ic m-ic--4 m-exitem__ok') : ''}</button></li>`; }).join('')}${!F.length ? `<li class="m-pick__empty">${esc(C('select_exchange.empty', { type: st.kind === 'forex' ? 'Forex' : 'Crypto' }))}</li>` : ''}</ul></aside>`;
  };
  const stepDot = (n, done) => `<span class="m-step__n${done ? ' is-done' : ''}">${done ? icon('check', 'm-ic m-ic--4') : n}</span>`;
  const regRow = (e, link, code) => `<div class="m-regrow">${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="m-btn">${esc(C('cashback.register', { exchange: e.name }))}${icon('ext', 'm-ic m-ic--4')}</a>` : ''}${code ? `<button type="button" class="m-refcode" data-copycode="${esc(code)}"><span class="m-refcode__k">${esc(C('cashback.referral_code'))}</span><span class="m-refcode__v">${esc(code)}${icon('copy', 'm-ic m-ic--4')}</span></button>` : ''}</div>`;
  const guideBtns = (e, video) => { const id = ytId(video), ext = !id && video && /^https?:\/\//.test(video) ? video : null; return `<div class="m-gbtns">${id ? `<button type="button" class="m-gbtn" data-video="${id}" data-title="${esc(e.name)}">${ytLogo}${esc(C('v2.video', 'Video guide'))}</button>` : ext ? `<a class="m-gbtn" href="${esc(ext)}" target="_blank" rel="noopener noreferrer">${ytLogo}${esc(C('v2.video'))}</a>` : ''}<a class="m-gbtn" href="${docsHref(e)}">${icon('book', 'm-ic m-ic--4 is-accent')}${esc(C('v2.docs', 'Step-by-step guide'))}</a></div>`; };
  const splitBar = (e) => { const s = e.auto_rate, n = e.manual_rate; return `<div class="m-split"><div class="m-split__bar">${s > 0 ? `<span class="is-ex" style="width:${Math.min(100, s)}%"></span>` : ''}${n > 0 ? `<span class="is-bc" style="width:${Math.min(100 - Math.min(100, s), n)}%"></span>` : ''}</div><div class="m-split__lg">${s > 0 ? `<span><i class="is-ex"></i>${esc(C('v2.by_exchange', { exchange: e.name }))} <b>${s}%</b></span>` : ''}${n > 0 ? `<span><i class="is-bc"></i>${esc(C('v2.by_backcom'))} <b>${n}%</b></span>` : ''}${totalRate(e) === 0 ? '<span>—</span>' : ''}</div></div>`; };
  const feeTable = (e) => {
    const rows = [['Spot', Number(e.spot_maker_fee || 0), Number(e.spot_taker_fee || 0)], ['Futures', Number(e.future_maker_fee || 0), Number(e.future_taker_fee || 0)]].filter((r) => r[1] > 0 || r[2] > 0); if (!rows.length) return '';
    const n = 1 - Math.min(100, totalRate(e)) / 100; const cell = (v) => `<span class="m-fee"><s>${feePct(v)}</s><b>${feePct(v * n, 4)}</b></span>`;
    return `<div class="m-fees"><div class="m-fees__h"><p>${esc(C('v2.fees', 'Trading fees'))}</p><p>${esc(C('v2.fees_after'))}</p></div><table><thead><tr><th>${esc(C('v2.market', 'Market'))}</th><th class="m-r">Maker</th><th class="m-r">Taker</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td class="m-r">${cell(r[1])}</td><td class="m-r">${cell(r[2])}</td></tr>`).join('')}</tbody></table><p class="m-fees__n">${esc(C('v2.fees_note'))}</p></div>`;
  };
  // ---------------------------------------------------------------- crypto panel (ec)
  const cryptoPanel = (e) => {
    const s = status(e), conns = st.userEx.filter((x) => String(x.exchange?.id) === e.id && x.status !== 'rejected');
    const G = s?.status === 'approved', H = s?.status === 'pending', P = conns.filter((x) => x.status === 'approved').length, X = (G || H) && !st.adding;
    const hasAbout = !!((e.description && e.description.length > 20) || (e.detail && e.detail.replace(/<[^>]+>/g, '').trim().length > 20));
    const hero = `<section class="m-hero"><div class="m-hero__glow" aria-hidden="true"></div><div class="m-hero__top"><div class="m-hero__id">${exLogo(e.logo, e.name, 52)}<div class="m-min0"><h2 class="m-hero__name">${esc(e.name)}</h2><div class="m-hero__meta">${G ? `<span class="m-badge m-badge--ok">${icon('check', 'm-ic m-ic--35')}${esc(C('v2.connected'))}${P > 1 ? ` · ${P}` : ''}</span>` : ''}${H ? `<span class="m-badge m-badge--warn">${icon('clock', 'm-ic m-ic--35')}${esc(C('v2.pending'))}</span>` : ''}</div></div></div><div class="m-hero__rate"><p>${esc(C('cashback.total_rate'))}</p><p class="m-hero__pct">${totalRate(e)}<span>%</span></p></div></div><div class="m-hero__split">${splitBar(e)}<p class="m-hero__explain">${esc(C('v2.rate_explain'))}</p></div>${guideBtns(e, e.tutorialUrl)}</section>`;
    let steps;
    if (!e.allow_connect) steps = `<div class="m-lockbox">${icon('warn', 'm-ic m-ic--5')}<span><b>${esc(C('uid.locked.title'))}.</b> ${esc(C('uid.locked.description', { exchange: e.name }))}</span></div>`;
    else {
      const s3 = conns.length > 0 && !st.adding
        ? `<div class="m-s3"><ul class="m-connlist">${conns.map((c) => { const ok = c.status === 'approved'; const inner = `<span class="m-connlist__l"><span class="m-connlist__ic${ok ? '' : ' is-warn'}">${icon(ok ? 'check' : 'clock', 'm-ic m-ic--4')}</span><span class="m-min0"><span class="m-connlist__uid">${esc(c.uid)}</span><span class="m-connlist__st">UID · ${esc(ok ? C('v2.connected') : C('v2.pending'))}</span></span></span>${ok ? icon('right', 'm-ic m-ic--4 is-accent') : ''}`; return `<li>${ok ? `<a href="${appHref('/rebates/crypto/detail')}?id=${encodeURIComponent(c.id)}" class="m-connlist__row">${inner}</a>` : `<div class="m-connlist__row">${inner}</div>`}</li>`; }).join('')}</ul><button type="button" class="m-btn" data-add>+ ${esc(C('v2.fx_add_account'))}</button></div>`
        : `<form class="m-uidform" data-uidform novalidate><div class="m-formerr" role="alert" hidden>${icon('alert', 'm-ic m-ic--5')}<span></span></div><input id="connect-uid" name="uid" class="m-input m-uidin" autocomplete="off" ${String(e.slug) === 'binance' ? 'inputmode="numeric"' : ''} placeholder="${esc(C('uid.placeholder', { exchange: e.name }))}" aria-describedby="connect-uid-msg"><p id="connect-uid-msg" class="m-ferr" hidden></p><div class="m-uidform__f"><button type="submit" class="m-btn m-btn--lg m-btn--wide">${esc(C('navigation.submit'))}</button>${st.adding ? `<button type="button" class="m-btn m-btn--outline m-btn--lg" data-canceladd>${esc(C('v2.fx_cancel_add'))}</button>` : ''}</div></form>`;
      steps = `<ol class="m-steps"><li class="m-step">${stepDot(1, X)}<div class="m-step__b"><p class="m-step__t">${esc(C('v2.s1_title', { exchange: e.name }))}</p><p class="m-step__d">${esc(C('v2.s1_text'))}</p>${regRow(e, e.auto_link, e.ref_code)}<p class="m-step__x">${esc(C('v2.s1_existing', { exchange: e.name }))} <a href="${docsHref(e)}#existing" class="m-inl">${esc(C('v2.read_this', 'Read this first'))}</a></p></div></li>
        <li class="m-step">${stepDot(2, X)}<div class="m-step__b"><p class="m-step__t">${esc(C('v2.s2_title'))}</p><p class="m-step__d">${esc(C('v2.s2_text', { exchange: e.name }))}</p><a href="${e.uuidGuideUrl && /^https?:/.test(e.uuidGuideUrl) ? esc(e.uuidGuideUrl) : `${docsHref(e)}#uid`}" ${e.uuidGuideUrl ? 'target="_blank" rel="noopener noreferrer"' : ''} class="m-step__link">${esc(C('uid.find_uid.link'))}${icon('ext', 'm-ic m-ic--35')}</a></div></li>
        <li class="m-step is-last">${stepDot(3, X)}<div class="m-step__b"><p class="m-step__t">${esc(st.adding ? C('v2.fx_add_title', { exchange: e.name }) : C('v2.s3_title'))}</p>${s3}</div></li></ol>`;
    }
    const about = hasAbout ? `<div class="m-about"><button type="button" class="m-about__btn" data-about aria-expanded="${!!st.about}">${esc(C('v2.about', { exchange: e.name }))}${icon('down', 'm-ic m-ic--4')}</button>${st.about ? `<div class="m-about__body">${e.detail && e.detail.replace(/<[^>]+>/g, '').trim().length > 20 ? sanitize(e.detail) : `<p>${esc(e.description)}</p>`}</div>` : ''}</div>` : '';
    return `<div class="m-panel">${hero}${feeTable(e)}<section class="m-stepcard"><h3 class="m-stepcard__t">${esc(C('v2.steps_title'))}</h3>${steps}</section>${about}</div>`;
  };
  // ---------------------------------------------------------------- forex panel (ed)
  const fx = { adding: false, have: 'new', emailVal: '', touched: false, err: '', errField: '', busy: false, pendingId: null, pendingEmail: '', vantage: null, verified: false, ibUid: '', ibAcc: '', ibEmail: '' };
  // the broker's own answer about this customer's link (only sent once the e-mail is proven theirs)
  let rechecks = 0;
  const brokerCheck = (g, c) => {
    const s = c && c.broker_check; if (!s) return '';
    const waiting = s === 'checking' && rechecks < 5;
    if (waiting) { rechecks++; setTimeout(() => loadFx().then(render), 3000); }
    const vi = LANG !== 'en';
    const paid = Number(c.broker_paid_usd || 0).toFixed(2);
    const xm = norm(g.slug) === 'xm';
    if (xm && (s === 'found' || s === 'not_found')) {
      const t2 = s === 'found'
        ? (vi ? `✓ XM xác nhận tài khoản ${c.uid} thuộc đối tác của chúng tôi. Yêu cầu đang chờ duyệt.` : `✓ XM confirms account ${c.uid} is under our partner account. Your request is waiting for approval.`)
        : (vi ? `✗ XM chưa thấy tài khoản ${c.uid} thuộc đối tác của chúng tôi. Hãy mở tài khoản qua link BackComTrader (mã BACKCOMTRADER) hoặc mở thêm tài khoản theo video hướng dẫn, rồi gửi lại số tài khoản mới.` : `✗ XM does not list account ${c.uid} under our partner account. Open an account through the BackComTrader link (code BACKCOMTRADER), or an additional one as the guide shows, then send the new account number.`);
      return `<p class="m-step__d" role="status"><b>${esc(t2)}</b></p>${s === 'not_found' && c.status === 'pending' ? changeBtn(c.id, vi ? 'Dùng Client ID khác' : 'Use a different Client ID') : ''}`;
    }
    const text = {
      other_code: vi ? `✗ Tài khoản này đang thuộc link giới thiệu khác của ${g.name}, không thuộc chương trình hoàn phí trên web.` : `✗ This account belongs to a different ${g.name} referral link and is not part of this rebate programme.`,
      broker_pays: vi ? `✓ ${g.name} xác nhận. Hoàn phí được ${g.name} trả thẳng vào tài khoản giao dịch của bạn hằng ngày, web không cộng thêm vào ví. ${g.name} đã trả: ${paid} USD.` : `✓ Confirmed by ${g.name}. ${g.name} pays your rebate straight into your trading account every day, so nothing is added to your wallet here. Paid by ${g.name}: ${paid} USD.`,
      found: vi ? `✓ ${g.name} xác nhận email này thuộc đối tác của chúng tôi. Yêu cầu đang chờ duyệt.` : `✓ ${g.name} confirms this e-mail is under our partner account. Your request is waiting for approval.`,
      not_found: vi ? `✗ ${g.name} chưa thấy email này thuộc đối tác của chúng tôi. Hãy dùng đúng email đã đăng ký ${g.name}, hoặc chuyển đối tác theo hướng dẫn ở mục "Tôi đã có tài khoản".` : `✗ ${g.name} does not list this e-mail under our partner account. Use the e-mail you registered at ${g.name}, or change partner as shown under "I already have an account".`,
      checking: waiting ? (vi ? `Đang hỏi ${g.name}…` : `Asking ${g.name}…`) : (vi ? `Chưa hỏi được ${g.name}. Hệ thống sẽ tự kiểm tra lại, bạn không cần làm gì thêm.` : `${g.name} could not be asked yet. We will check again automatically.`),
      check_failed: vi ? 'Chưa xác minh được với XM. Yêu cầu vẫn chờ admin kiểm tra.' : 'XM verification is unavailable. Your request is still awaiting review.',
      client_id_required: vi ? 'Cần nhập Client ID giao dịch XM để xác minh.' : 'Enter your XM trading Client ID to verify the account.',
    }[s];
    const change = c.status === 'pending' && (s === 'not_found' || s === 'other_code' || s === 'client_id_required')
      ? changeBtn(c.id, xm ? (vi ? 'Dùng Client ID khác' : 'Use a different Client ID') : undefined) : '';
    return text ? `<p class="m-step__d" role="status"><b>${esc(text)}</b></p>${change}` : '';
  };
  const changeBtn = (id, label = LANG !== 'en' ? 'Dùng email khác' : 'Use another e-mail') => `<p class="m-step__x"><button type="button" class="m-inl" data-fxchange="${esc(String(id))}">${esc(label)}</button></p>`;
  const forexPanel = (g) => {
    const b = st.guides[norm(g.slug)] ?? null, conns = st.userFx.filter((x) => String(x.exchange?.id ?? x.exchange_id) === g.id && x.status !== 'rejected');
    const Z = conns.filter((x) => x.status === 'approved'), L = conns.find((x) => x.email_verification_required) ?? conns.find((x) => x.status === 'pending') ?? null;
    const ek = b?.ref_code || g.ref_code, eS = b?.register_url || g.auto_link, eC = g.tutorialUrl; // only the admin-set tutorial URL (old backcom.io videos removed)
    const eI = fx.pendingId != null || !!L?.email_verification_required, eA = fx.pendingId ?? L?.id ?? null, eT = fx.pendingEmail || L?.connection_data?.email || '';
    const eZ = !eI && (fx.verified || L?.status === 'pending');
    const eL = g.allow_connect ? Z.length === 0 || fx.adding || eI || eZ : Z.length === 0;
    const ib = IB[norm(g.slug)], ibLabel = ib ? C(`v2.ib.${norm(g.slug)}.uid`) : '';
    const desc = b?.description || g.description;
    const hero = `<section class="m-hero"><div class="m-hero__glow" aria-hidden="true"></div><div class="m-hero__top"><div class="m-hero__id">${exLogo(g.logo, g.name, 52)}<div class="m-min0"><h2 class="m-hero__name">${esc(g.name)}</h2><div class="m-hero__meta">${b?.founded ? `<span>${esc(C('v2.fx_founded'))} <b>${esc(b.founded)}</b></span>` : ''}${b?.regulators?.length ? `<span>${esc(b.regulators.map((r) => r.authority).filter(Boolean).join(' · '))}</span>` : ''}${Z.length ? `<span class="m-badge m-badge--ok">${icon('check', 'm-ic m-ic--35')}${esc(C('v2.connected'))}${Z.length > 1 ? ` · ${Z.length}` : ''}</span>` : ''}</div></div></div><div class="m-hero__rate"><p>${esc(C('v2.fx_rebate'))}</p><p class="m-hero__pct m-hero__pct--fx">${esc(b?.max_rebate || (totalRate(g) > 0 ? `${totalRate(g)}%` : '—'))}</p></div></div>${desc && desc !== g.name ? `<p class="m-hero__desc">${esc(desc)}</p>` : ''}${b?.payout?.length ? `<dl class="m-payout">${b.payout.slice(0, 6).map((p) => `<div><dt>${esc(p.label)}</dt><dd title="${esc(p.value)}">${esc(p.value)}</dd></div>`).join('')}</dl>` : ''}${guideBtns(g, eC)}</section>`;
    const linked = Z.length ? `<section class="m-stepcard"><div class="m-stepcard__hrow"><h3 class="m-stepcard__t">${esc(C('v2.fx_linked_title', { exchange: g.name, n: Z.length }))}</h3>${g.allow_connect && !eL ? `<button type="button" class="m-btn m-btn--sm" data-fxadd>+ ${esc(C('v2.fx_add_account'))}</button>` : ''}</div><ul class="m-connlist">${Z.map((c) => `<li><a class="m-connlist__row" href="${appHref('/rebates/forex/detail')}?id=${encodeURIComponent(c.id)}"><span class="m-connlist__l"><span class="m-connlist__ic">${icon('check', 'm-ic m-ic--4')}</span><span class="m-min0"><span class="m-connlist__uid">${esc(String(c.connection_data?.wallet_id ?? c.connection_data?.client_id ?? c.connection_data?.email ?? forexRef(c)))}</span><span class="m-connlist__st">${esc(ib ? ibLabel : 'Email')} · ${esc(C('v2.fx_since', { date: new Date(c.created_at).toLocaleDateString(LOCALE) }))}</span></span></span><span class="m-connlist__go">${esc(C('v2.fx_view_rebates'))}${icon('right', 'm-ic m-ic--4')}</span></a></li>`).join('')}</ul></section>` : '';
    let card = '';
    if (eL) {
      let inner;
      if (g.allow_connect) {
        const s1 = fx.have === 'new' ? `<p class="m-step__d m-mt3">${esc(C('v2.fx_s1_text', { exchange: g.name }))}</p>${regRow(g, eS, ek)}${pendingNote(g)}` : `<div class="m-s1ex"><p class="m-step__d">${esc(C('v2.fx_existing_intro', { exchange: g.name }))}</p>${existingGuide(g)}<p class="m-step__x">${esc(C('v2.fx_existing_help'))} <a href="mailto:backcomtrader.vn@gmail.com" class="m-inl">backcomtrader.vn@gmail.com</a></p><div class="m-s1ex__f"><span>${esc(C('v2.fx_existing_next'))}</span><a href="${docsHref(g)}#existing" class="m-step__link">${esc(C('v2.fx_existing_full'))}${icon('right', 'm-ic m-ic--35')}</a></div></div>`;
        let s2;
        if (ib && L && L.broker_check && norm(g.slug) === 'xm' && !fx.adding) {
          s2 = brokerCheck(g, L);
        } else if (ib) {
          const fld = (k, val, ph, label) => `<label class="m-fld"><span>${esc(label)}</span><input name="${k}" inputmode="numeric" autocomplete="off" maxlength="12" value="${esc(val)}" placeholder="${esc(ph)}" aria-invalid="${fx.errField === k}" class="m-input m-input--lg m-input--mono"></label>`;
          const dis = fx.busy || (!ib.byAccount && fx.ibUid.length < 4) || fx.ibAcc.length < 4 || !fx.ibEmail.trim();
          s2 = `<form class="m-ibform" data-ibform novalidate><p class="m-step__d">${esc(C(ib.byAccount ? 'v2.ib_s2_text_account' : 'v2.ib_s2_text', { label: ibLabel, exchange: g.name }))}</p><div class="m-ibgrid">${ib.byAccount ? '' : fld('uid', fx.ibUid, C(`v2.ib.${norm(g.slug)}.uid_ph`), ibLabel)}${fld('account', fx.ibAcc, C('v2.ib_account_ph'), C('v2.ib_account'))}</div><label class="m-fld"><span>${esc(C('v2.ib_email_label', { exchange: g.name }))}</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="190" value="${esc(fx.ibEmail)}" placeholder="${esc(C('v2.ib_email_ph'))}" aria-invalid="${fx.errField === 'email'}" aria-describedby="ib-email-help" class="m-input m-input--lg"><span id="ib-email-help" class="m-fld__help">${esc(C('v2.ib_email_help', { exchange: g.name }))}</span></label>${fx.err && fx.errField === 'email' ? `<p class="m-ferr" role="alert">${esc(fx.err)}</p>` : ''}<button type="submit" class="m-btn m-btn--lg" ${dis ? 'disabled' : ''}>${fx.busy ? icon('refresh', 'm-ic m-ic--4 m-spin') : ''}${esc(C('v2.ib_verify'))}</button>${fx.err && fx.errField !== 'email' ? `<p class="m-ferr">${esc(fx.err)}</p>` : ''}<p class="m-step__x">${esc(C(`v2.ib.${norm(g.slug)}.where`))}</p></form>`;
        } else if (eZ) s2 = `<p class="m-step__d">${esc(C('v2.fx_email_done', { email: eT }))}</p>${brokerCheck(g, L ?? conns.find((x) => x.broker_check))}`;
        else if (eI && eA) s2 = `<div class="m-codewrap" data-codewrap="${esc(eA)}">${codeForm(eT, { hint: C('v2.fx_code_hint'), placeholder: C('v2.fx_code_ph'), submit: C('v2.fx_verify') })}</div>${changeBtn(eA)}`;
        else { const valid = EMAIL_CONNECT.test(fx.emailVal.trim()); const bad = !!fx.err || (fx.touched && !valid && fx.emailVal.length > 0);
          s2 = `<form class="m-fxform" data-fxform novalidate><p class="m-step__d">${esc(C('v2.fx_s2_text', { exchange: g.name }))}</p><div class="m-fxform__row"><input name="fxemail" type="email" inputmode="email" autocomplete="email" value="${esc(fx.emailVal)}" placeholder="${esc(C('v2.fx_email_ph', { exchange: g.name }))}" aria-invalid="${bad}" class="m-input m-input--lg"><button type="submit" class="m-btn m-btn--lg" ${fx.busy || !valid || fx.vantage ? 'disabled' : ''}>${fx.busy || fx.vantage ? `${icon('refresh', 'm-ic m-ic--4 m-spin')}${esc(C('v2.fx_checking'))}` : esc(C('v2.fx_connect'))}</button></div>${fx.vantage ? `<div class="m-vantage" role="status" aria-live="polite">${icon('refresh', 'm-ic m-ic--4 m-spin is-accent')}<span>${esc(C('v2.fx_vantage_syncing', { exchange: g.name }))}</span></div>` : ''}${fx.err ? `<p class="m-ferr">${esc(fx.err)}</p>` : fx.touched && fx.emailVal.length > 0 && !valid ? `<p class="m-ferr">${esc(C('v2.fx_email_invalid'))}</p>` : ''}</form>`; }
        inner = `<ol class="m-steps"><li class="m-step">${stepDot(1, eI || eZ)}<div class="m-step__b"><p class="m-step__t">${esc(fx.have === 'existing' ? C('v2.fx_existing_title', { exchange: g.name }) : C('v2.fx_s1_title', { exchange: g.name }))}</p><div class="m-have" role="group" aria-label="${esc(C('v2.fx_have_label', { exchange: g.name }))}">${['new', 'existing'].map((k) => `<button type="button" aria-pressed="${fx.have === k}" data-have="${k}" class="${fx.have === k ? 'is-on' : ''}">${esc(k === 'new' ? C('v2.fx_have_new') : C('v2.fx_have_existing'))}</button>`).join('')}</div>${s1}</div></li>
          <li class="m-step">${stepDot(2, eZ)}<div class="m-step__b"><p class="m-step__t">${esc(ib ? C('v2.ib_s2_title', { exchange: g.name }) : C('v2.fx_s2_title', { exchange: g.name }))}</p>${s2}</div></li>
          <li class="m-step is-last">${stepDot(3, false)}<div class="m-step__b"><p class="m-step__t">${esc(ib ? C('v2.ib_s3_title') : C('v2.fx_s3_title'))}</p><p class="m-step__d">${esc(ib ? C(ib.byAccount ? 'v2.ib_s3_text_account' : 'v2.ib_s3_text', { exchange: g.name, label: ibLabel, months: norm(g.slug) === 'xm' ? 12 : 24 }) : C('v2.fx_s3_text', { exchange: g.name }))}</p>${eZ ? `<a href="${appHref('/rebates/forex')}" class="m-inl m-mt2">${esc(C('v2.fx_view'))}</a>` : ''}</div></li></ol>`;
      } else inner = `<div class="m-nostats"><div class="m-lockbox">${icon('info', 'm-ic m-ic--5')}<span><b>${esc(C('v2.fx_no_stats_title'))}.</b> ${esc(C('v2.fx_no_stats_text', { exchange: g.name }))}</span></div>${eS || ek ? `<div><p class="m-step__t">${esc(C('v2.fx_s1_title', { exchange: g.name }))}</p>${regRow(g, eS, ek)}</div>` : ''}</div>`;
      card = `<section class="m-stepcard"><div class="m-stepcard__hrow"><h3 class="m-stepcard__t">${esc(fx.adding ? C('v2.fx_add_title', { exchange: g.name }) : C('v2.fx_steps_title'))}</h3>${fx.adding ? `<button type="button" class="m-xclose" data-fxcancel aria-label="${esc(C('v2.fx_cancel_add'))}">${icon('x', 'm-ic m-ic--5')}</button>` : ''}</div>${inner}</section>`;
    }
    return `<div class="m-panel">${hero}${linked}${card}</div>`;
  };
  const existingGuide = (g) => {
    if (slugKey(g) === 'exness') { const p = PARTNERS.exness || {}; const link = esc(p.href || ''), code = esc(p.code || ''); return `<div class="ap-xguide" id="existing"><b>${esc(t('app:ex_change_title'))}</b><ol><li>${esc(t('app:ex_change_1'))}</li><li>${esc(t('app:ex_change_2', { link: '§L', code: '§C' })).replace('§L', `<code>${link}</code>`).replace('§C', `<code>${code}</code>`)}</li><li>${esc(t('app:ex_change_3'))}</li></ol><p>${esc(t('app:ex_change_alt'))}</p></div>`; }
    return `<div class="m-exguide">${esc(C('v2.fx_existing_fallback', { exchange: g.name }))}</div>${pendingNote(g)}`;
  };
  const pendingNote = (g) => (g.pendingOwner ? `<p class="ap-pending-note">${icon('info', 'm-ic m-ic--4')}<span>${esc(t('app:pending_owner_note', { exchange: g.name }))}</span></p>` : '');
  const donePanel = (e) => `<div class="m-done"><div class="m-done__ic">${icon('check', 'm-ic')}</div><h2 class="m-done__t">${esc(C('v2.done_title', { exchange: e.name }))}</h2><p class="m-done__d">${esc(C('v2.done_text', { exchange: e.name }))}</p><div class="m-done__f"><a href="${appHref(CRYPTO_ON ? '/rebates/crypto' : '/rebates/forex')}" class="m-btn m-btn--lg">${icon('grid', 'm-ic m-ic--4')}${esc(C('v2.view_accounts'))}</a><button type="button" class="m-btn m-btn--outline m-btn--lg" data-another>${esc(C('v2.connect_another'))}</button></div></div>`;
  function render() {
    document.title = `${st.kind === 'forex' ? C('v2.fx_title') : C('v2.title')} - BackComTrader`;
    let h = head();
    if (st.loading) h += `<div class="m-cload">${icon('refresh', 'm-ic m-ic--6 m-spin is-accent')}</div>`;
    else { const e = st.list.find((x) => x.id === st.sel) ?? null; h += `<div class="m-cgrid">${picker()}<section id="ex-detail" class="m-cdetail">${e ? (st.done ? donePanel(st.done) : e.broker_type === 'forex' ? forexPanel(e) : cryptoPanel(e)) : ''}</section></div>`; }
    const f = document.activeElement; const fName = f && f.name; const pos = f && 'selectionStart' in f ? f.selectionStart : null;
    body.innerHTML = h;
    if (fName) { const n = body.querySelector(`[name="${fName}"]`); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); else if (n.value) { const v = n.value; n.value = ''; n.value = v; } } catch { /* email inputs */ } } } // type=email has no selection API: re-setting the value puts the caret at the end (else typing came out reversed)
    const cw = $('[data-codewrap]', body); if (cw) bindCodeForm(cw, cw.dataset.codewrap, { hint: C('v2.fx_code_hint'), placeholder: C('v2.fx_code_ph'), submit: C('v2.fx_verify'), resend: C('v2.fx_resend'), resendIn: (s) => C('v2.fx_resend_in', { s }), sent: C('v2.fx_sent') }, () => { toast(C('v2.fx_verified')); fx.verified = true; fx.pendingId = null; loadFx().then(render); });
  }
  // ---------------------------------------------------------------- events
  body.addEventListener('click', async (ev) => {
    const k = ev.target.closest('[data-kind]'); if (k) { setKind(k.dataset.kind); return; }
    const x = ev.target.closest('[data-ex]'); if (x) { st.sel = x.dataset.ex; st.done = null; st.adding = false; st.about = false; Object.assign(fx, { adding: false, have: 'new', err: '', errField: '', pendingId: null, verified: false, vantage: null, touched: false, emailVal: '' }); render(); if (window.innerWidth < 1024) document.getElementById('ex-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const cc = ev.target.closest('[data-copycode]'); if (cc) { if (await copyText(cc.dataset.copycode)) { const s = cc.querySelector('svg'); if (s) { s.outerHTML = icon('check', 'm-ic m-ic--4'); setTimeout(render, 1800); } } return; }
    const v = ev.target.closest('[data-video]'); if (v) { modal(`<button type="button" class="m-vclose" data-close aria-label="${esc(C('v2.close'))}">${icon('x', 'm-ic m-ic--5')}</button><div class="m-video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(v.dataset.video)}?autoplay=1&rel=0" title="${esc(v.dataset.title)} — ${esc(C('v2.video'))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`, { label: `${v.dataset.title} — ${C('v2.video')}`, cls: 'm-modal__box--video' }); return; }
    if (ev.target.closest('[data-about]')) { st.about = !st.about; render(); return; }
    if (ev.target.closest('[data-add]')) { st.adding = true; render(); return; }
    if (ev.target.closest('[data-canceladd]')) { st.adding = false; render(); return; }
    if (ev.target.closest('[data-another]')) { st.done = null; render(); return; }
    const hv = ev.target.closest('[data-have]'); if (hv) { fx.have = hv.dataset.have; render(); return; }
    const ch = ev.target.closest('[data-fxchange]');
    if (ch) { api('DELETE', `/user/user-forex-exchanges/${encodeURIComponent(ch.dataset.fxchange)}`).then(() => { Object.assign(fx, { adding: true, pendingId: null, pendingEmail: '', verified: false, emailVal: '', touched: false, err: '', errField: '' }); return loadFx(); }).then(render); return; }
    if (ev.target.closest('[data-fxadd]')) { Object.assign(fx, { adding: true, pendingId: null, pendingEmail: '', verified: false, emailVal: '', touched: false, ibUid: '', ibAcc: '', err: '', errField: '' }); render(); return; }
    if (ev.target.closest('[data-fxcancel]')) { fx.adding = false; fx.err = ''; render(); }
  });
  body.addEventListener('input', (ev) => {
    const n = ev.target.name;
    if (n === 'exsearch') { st.search = ev.target.value; render(); return; }
    if (n === 'fxemail') { fx.emailVal = ev.target.value; fx.err = ''; render(); return; }
    if (n === 'uid' && ev.target.closest('[data-ibform]')) { fx.ibUid = ev.target.value.replace(/\D/g, ''); fx.err = ''; fx.errField = ''; render(); return; }
    if (n === 'account') { fx.ibAcc = ev.target.value.replace(/\D/g, ''); fx.err = ''; fx.errField = ''; render(); return; }
    if (n === 'email' && ev.target.closest('[data-ibform]')) { fx.ibEmail = ev.target.value; fx.ibEmailTouched = true; fx.err = ''; fx.errField = ''; render(); return; }
    if (n === 'uid' && ev.target.closest('[data-uidform]') && ev.target.dataset.touched) uidMsg(ev.target);
  });
  body.addEventListener('focusout', (ev) => { if (ev.target.name === 'fxemail') { fx.touched = true; if (fx.emailVal.length > 0 && !EMAIL_CONNECT.test(fx.emailVal.trim())) render(); /* re-render only to show the error: rebuilding the form on mousedown swallowed the first click on Send code */ } if (ev.target.name === 'uid' && ev.target.closest('[data-uidform]')) { ev.target.dataset.touched = '1'; uidMsg(ev.target); } });
  const uidMsg = (inp) => { const e = st.list.find((x) => x.id === st.sel); const m = validateUid(e, inp.value); const p = $('#connect-uid-msg', body); p.textContent = m || ''; p.hidden = !m; inp.setAttribute('aria-invalid', String(!!m)); return m; };
  body.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const e = st.list.find((x) => x.id === st.sel); if (!e) return;
    if (ev.target.matches('[data-uidform]')) {
      const inp = $('#connect-uid', body); inp.dataset.touched = '1'; if (uidMsg(inp)) { inp.focus(); return; }
      const btn = $('button[type=submit]', ev.target), box = $('.m-formerr', ev.target); btn.disabled = true; inp.disabled = true; btn.textContent = C('navigation.submitting');
      const r = await post('/user/user-exchanges', { exchange_id: e.id, cashback_type: 'auto', uid: inp.value.trim() });
      if (r.success) { st.done = e; st.adding = false; await loadEx(); render(); return; }
      btn.disabled = false; inp.disabled = false; btn.textContent = C('navigation.submit');
      $('span', box).textContent = String(r.message || '').toLowerCase().includes('pending') ? C('errors.pending_connection') : r.message || C('errors.connect_failed'); box.hidden = false;
      const se = r.errors && (r.errors.uid || r.errors['connection_data.uid']); if (se) { const p = $('#connect-uid-msg', body); p.textContent = Array.isArray(se) ? se[0] : String(se); p.hidden = false; }
      return;
    }
    if (ev.target.matches('[data-fxform]')) {
      fx.touched = true; const v = fx.emailVal.trim().toLowerCase(); if (!EMAIL_CONNECT.test(v)) { fx.err = C('v2.fx_email_invalid'); render(); return; }
      await connectEmail(e, v); return;
    }
    if (ev.target.matches('[data-ibform]')) {
      const cfg = IB[norm(e.slug)], label = C(`v2.ib.${norm(e.slug)}.uid`);
      const bad = validateIb(cfg, label, fx.ibUid, fx.ibAcc, fx.ibEmail, e.name); if (bad) { fx.err = bad.message; fx.errField = bad.field; render(); body.querySelector(`[name="${bad.field}"]`)?.focus(); return; }
      fx.busy = true; fx.err = ''; fx.errField = ''; render();
      const em = fx.ibEmail.trim().toLowerCase();
      const r = await post('/user/user-forex-exchanges', { exchange_id: Number(e.id), connection_data: cfg.byAccount ? { account_id: fx.ibAcc.trim(), email: em } : { [cfg.field]: fx.ibUid.trim(), account_id: fx.ibAcc.trim(), email: em } });
      fx.busy = false;
      if (r.success) { toast(cfg.byAccount ? (LANG !== 'en' ? 'Đã gửi yêu cầu xác minh XM.' : 'XM verification request sent.') : C('v2.ib_connected', { exchange: e.name })); fx.adding = false; fx.ibUid = ''; fx.ibAcc = ''; rechecks = 0; await loadFx(); render(); return; }
      const c = r.errors ?? {}, d = Object.keys(c)[0] ?? '', m = d ? String(c[d]?.[0] ?? '') : '';
      fx.errField = d.endsWith('account_id') ? 'account' : d.endsWith('email') ? 'email' : 'uid'; fx.err = /^(ib|fx)_/.test(m) ? C(`v2.${m}`, { label, exchange: e.name }) : m || r.message || C('errors.connect_failed'); render();
    }
  });
  async function connectEmail(e, email) {
    fx.busy = true; fx.err = ''; render();
    const r = await post('/user/user-forex-exchanges', { exchange_id: Number(e.id), connection_data: { email } }); fx.busy = false;
    if (r.success) { if (r.data?.id && r.data.email_verification_required !== false) { fx.pendingId = Number(r.data.id); fx.pendingEmail = email; } else fx.verified = true; fx.vantage = null; fx.adding = false; await loadFx(); render(); return; }
    const a = r.errors ? Object.values(r.errors).flat().map(String)[0] : '';
    if (a === 'fx_vantage_syncing') { fx.vantage = email; render(); pollVantage(e, email); return; }
    const taken = LANG !== 'en' ? `Email này đã được liên kết. Một email đã bao gồm mọi tài khoản giao dịch ${e.name} của email đó.` : `This e-mail is already linked. One e-mail covers all of its ${e.name} trading accounts.`;
    fx.vantage = null; fx.err = a === 'taken' ? taken : /^fx_/.test(a) ? C(`v2.${a}`, { exchange: e.name }) : a === 'invalid' ? C('v2.fx_email_invalid') : a || r.message || C('errors.connect_failed'); render();
  }
  /** Vantage email check: every 10 s for up to 360 s (APP-94). */
  function pollVantage(e, email) {
    const t0 = Date.now();
    const tick = async () => {
      if (fx.vantage !== email) return;
      if (Date.now() - t0 > 36e4) { fx.vantage = null; fx.err = C('v2.fx_broker_unavailable', { exchange: e.name }); render(); return; }
      const r = await get('/user/user-forex-exchanges/vantage-check', { email }); const s = String(r.data?.state ?? '');
      if (s === 'found') { connectEmail(e, email); return; }
      if (['not_found', 'left_ib', 'unavailable'].includes(s)) { fx.vantage = null; fx.err = C(s === 'not_found' ? 'v2.fx_email_not_affiliated' : s === 'left_ib' ? 'v2.fx_email_left_ib' : 'v2.fx_broker_unavailable', { exchange: e.name }); render(); return; }
      setTimeout(tick, 1e4);
    };
    setTimeout(tick, 1e4);
  }
  // ---------------------------------------------------------------- load
  render();
  const [ex] = await Promise.all([get('/exchanges', { paginate: 'false' }), get('/public/brokers').then(livePartners, () => {}), CRYPTO_ON ? loadEx() : null, loadFx(), get('/user/profile').then((r) => { if (r.success && r.data) { st.profileEmail = r.data.email || ''; if (!fx.ibEmail) fx.ibEmail = st.profileEmail; } })]);
  const lst = (ex.success && Array.isArray(ex.data) ? ex.data : []).map(mapEx).filter(venueOn).map(withPartner).sort((a, b) => (a.broker_type === 'forex' && b.broker_type === 'forex' ? 0 : Number(b.allow_connect) - Number(a.allow_connect)) || a.order_id - b.order_id);
  if (!ex.success) toast(C('errors.fetch_failed'), 'error');
  st.list = lst;
  let pre = String(q.get('exchange_id') || q.get('id') || q.get('exchange') || ''); try { pre = pre || localStorage.getItem('pendingExchangeConnect') || ''; localStorage.removeItem('pendingExchangeConnect'); } catch { /* storage blocked */ }
  const s = lst.find((e) => e.id === pre || e.slug === pre); if (s) st.kind = s.broker_type === 'forex' ? 'forex' : 'crypto';
  if (q.get('type') === 'crypto' && !CRYPTO_ON) { const u = new URL(location.href); u.searchParams.set('type', 'forex'); history.replaceState(null, '', u); }
  const L = inKind(st.kind); const o = s ?? L.find((e) => e.allow_connect) ?? L[0]; if (o) st.sel = o.id;
  const g = await get('/public/exchange-guides', { lang: LANG === 'en' ? 'en' : 'vi' }); if (g.success && Array.isArray(g.data)) for (const l of g.data) if (venueOn(l)) st.guides[norm(l.slug)] = withPartner(l);
  st.loading = false; render();
}
/** Sanitiser for exchange detail HTML (allow-list of tags, no attributes except safe hrefs). */
function sanitize(html) {
  const tpl = document.createElement('template'); tpl.innerHTML = String(html);
  const OK = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'H2', 'H3', 'A', 'SPAN', 'CODE']);
  const walk = (n) => { for (const c of [...n.children]) { if (!OK.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; } for (const a of [...c.attributes]) if (!(c.tagName === 'A' && a.name === 'href' && /^https?:/i.test(a.value))) c.removeAttribute(a.name); if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); } walk(c); } };
  walk(tpl.content); return tpl.innerHTML;
}
void VN_ONLY;
if (PAGE === 'connect') whenReady().then(connectPage);
