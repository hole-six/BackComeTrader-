/* BackComTrader /app — Reward Hub runtime: Tasks (/rewards/tasks) and Rewards shop (/rewards/shop). OWNER: app builder 2.
 * Exact ports of the source app pages_dashboard_tasks / pages_dashboard_rewards logic (ledger APP-107…APP-111,
 * vectors APP-V118…V148, V268, V269). Data only through api.js; demo handlers below are backed by mock/rewards.json
 * and keep demo writes (check-in, claims, redemptions) in demoDb (localStorage, bct_demo_rw_*).
 */
import { api, t, lang, appHref, registerMock, loadMock, demoDb } from './api.js';
import { ready } from './shell.js';
import { $, $$, h, ptsFmt, ptsShort, countUp, ok, err, modal, seg, coin, ICON } from './tools.js';

// ============================================================================ pure logic (exported for parity checks)
const ymd = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
/** Check-in state (pages_dashboard_tasks L178-186): done today / current day (wraps after max) / days done. */
export function checkinState(status, max = 7, nowMs = Date.now()) {
  const s = new Date(nowMs), n = ymd(s), l = ymd(new Date(nowMs - 864e5));
  const r = status && status.last_checkin ? String(status.last_checkin).slice(0, 10) : null;
  const i = Number((status && status.streak) ?? 0);
  // BackComTrader API: the server's own day (Vietnam time) decides; it sends checked_in_today and the live streak
  if (status && typeof status.checked_in_today === 'boolean') {
    if (status.checked_in_today) return { doneToday: true, current: i, done: i };
    if (i > 0) { const e = i + 1 > max ? 1 : i + 1; return { doneToday: false, current: e, done: e === 1 ? 0 : i }; }
    return { doneToday: false, current: 1, done: 0 };
  }
  if (r === n) return { doneToday: true, current: i, done: i };
  if (r === l) { const e = i + 1 > max ? 1 : i + 1; return { doneToday: false, current: e, done: e === 1 ? 0 : i }; }
  return { doneToday: false, current: 1, done: 0 };
}
/** Points for day d: array config (index d-1) or map config ("d"). */
export const pointsForDay = (cfg, d) => (Array.isArray(cfg) ? cfg[d - 1] ?? 0 : (cfg && cfg[String(d)]) ?? 0);
/** HH:MM:SS until the next 00:00 UTC (live countdown, L169). */
export function untilUtcMidnight(nowMs = Date.now(), resetAt = null) {
  const a = new Date(nowMs); a.setUTCHours(24, 0, 0, 0);
  const at = resetAt && Date.parse(resetAt) > nowMs ? Date.parse(resetAt) : a.getTime();
  const s = Math.max(0, Math.floor((at - nowMs) / 1e3));
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
const VOL_TASK = /^([a-z0-9]+)_(\d+(?:\.\d+)?)m_volume$/i;
/** Task kind from event.type (L257, L527). Only "volume" tasks are listed (T = ["volume"]). */
export function taskKind(type) {
  const n = VOL_TASK.exec(type || '');
  return n ? { kind: 'volume', exchange: n[1].toLowerCase(), level: parseFloat(n[2]) } : { kind: type === 'social' ? 'social' : 'special' };
}
/** Unclaimable reason -> i18n key (L257-270). */
export function taskReason(reason) {
  const a = reason || '';
  if (!a) return null;
  if (a === 'Telegram not linked') return 'v2.r_tg_link';
  if (a === 'Please join our Telegram group') return 'v2.r_tg_join';
  if (a.startsWith('No approved exchange')) return 'v2.r_first';
  const s = /^Need (\d+) approved exchanges with volume, have (\d+)/.exec(a);
  if (s) return `v2.r_need_ex{need:${s[1]},have:${s[2]}}`;
  if (a === 'Event not started') return 'v2.r_not_started';
  if (a === 'Event ended') return 'v2.r_ended';
  return 'other';
}
/** Reward item state v(item, points) (rewards L307). */
export const rewardState = (item, points) => (item.remaining_stock <= 0 ? 'out' : item.limit_per_user > 0 && item.user_remaining_limit != null && item.user_remaining_limit <= 0 ? 'limit' : points < item.point ? 'short' : 'ok');
/** Progress bar width % = min(100, max(2, points / cost * 100)) (L318). */
export const rewardProgress = (points, cost) => Math.min(100, Math.max(2, points / cost * 100));
/** Display name p(item, lang) (tasks L29). */
export const rewardName = (item, l = lang) => (item.type === 'cash' && item.cash_amount ? `Voucher ${item.cash_amount} USDT` : l === 'vi' ? item.name : item.en_name || item.name);
/** Redeemable g(item): in stock and per-user limit not reached. */
export const redeemable = (e) => e.remaining_stock > 0 && !(e.limit_per_user > 0 && e.user_remaining_limit != null && e.user_remaining_limit <= 0);
/** Gift recipient rule (zod superRefine L369-375): cash needs nothing, swag needs >= 10 chars (trimmed). */
export const recipientOk = (isCash, info) => isCash || String(info || '').trim().length >= 10;
/** Points card: affordable list, next reward, points missing (tasks L45-50). */
export function nextReward(inv, points) {
  const s = (inv || []).filter(redeemable).sort((a, b) => a.point - b.point);
  const next = s.find((e) => e.point > points) || null;
  return { affordable: s.filter((e) => e.point <= points), next, missing: next ? next.point - points : 0, pct: next ? Math.min(100, Math.max(2, points / next.point * 100)) : 100 };
}
/** Volume task groups per exchange (component U): current level, next target, claimable sum, sort. */
export function volumeGroups(items) {
  const m = new Map();
  items.forEach((x) => { if (!m.has(x.exchange)) m.set(x.exchange, []); m.get(x.exchange).push(x); });
  return Array.from(m.entries()).map(([ex, list]) => {
    list.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    const reasons = list.filter((e) => e.status === 'unclaimable').map((e) => e.reason || '');
    const notConnected = reasons.some((e) => e.startsWith('No approved'));
    const haves = reasons.map((e) => /have ([\d.]+)M/.exec(e)).filter(Boolean).map((e) => parseFloat(e[1]));
    const doneMax = list.filter((e) => e.status !== 'unclaimable').reduce((a, e) => Math.max(a, e.level ?? 0), 0);
    const current = haves.length ? Math.max(...haves) : doneMax;
    const next = list.find((e) => e.status === 'unclaimable') || null;
    const claimable = list.filter((e) => e.status === 'claimable');
    return { ex, list, notConnected, current, next, claimable, pts: claimable.reduce((a, e) => a + e.ev.reward_point, 0) };
  }).sort((a, b) => b.claimable.length - a.claimable.length || b.current - a.current);
}
/** Points history totals (rewards L513): reward_deduction rows excluded. */
export function ledgerTotals(rows) {
  const p = (rows || []).filter((e) => e.type !== 'reward_deduction');
  return { rows: p, earned: p.reduce((a, e) => a + Number(e.points_earned || 0), 0), spent: p.reduce((a, e) => a + Number(e.points_spent || 0), 0) };
}
export const logic = { checkinState, pointsForDay, untilUtcMidnight, taskKind, taskReason, rewardState, rewardProgress, rewardName, redeemable, recipientOk, nextReward, volumeGroups, ledgerTotals, ptsShort, ptsFmt };

// ============================================================================ demo handlers (mock/rewards.json + demoDb)
const M = () => loadMock('rewards');
const pts0 = async () => (await M())['GET /user/wallet'].data.reward_points;
const getPts = async () => demoDb.get('rw_points', null) ?? (await pts0());
const addPts = async (n) => demoDb.set('rw_points', (await getPts()) + n);
const hist = () => demoDb.get('rw_hist', []);
const pushHist = (row) => demoDb.set('rw_hist', [{ id: Date.now(), created_at: new Date().toISOString(), points_earned: 0, points_spent: 0, status: 'Complete', ...row }, ...hist()]);
registerMock('GET', '/api/user/wallet', async () => { const d = (await M())['GET /user/wallet'].data; return { message: 'Success.', data: { ...d, reward_points: await getPts() } }; });
registerMock('GET', '/api/user/checkin/config', async () => ({ message: 'Success.', data: (await M())['GET /user/checkin/config'].data }));
registerMock('GET', '/api/user/checkin/status', async () => ({ message: 'Success.', data: demoDb.get('rw_checkin', null) || (await M())['GET /user/checkin/status'].data }));
registerMock('POST', '/api/user/checkin', async () => {
  const cfg = (await M())['GET /user/checkin/config'].data;
  const st = demoDb.get('rw_checkin', null) || (await M())['GET /user/checkin/status'].data;
  const s = checkinState(st, cfg.max_streak || 7);
  if (s.doneToday) return { status: 422, message: 'You have already checked in today.' };
  const today = pointsForDay(cfg.points_per_day, s.current);
  demoDb.set('rw_checkin', { streak: s.current, last_checkin: new Date().toISOString().slice(0, 10), next_reset: null });
  await addPts(today);
  pushHist({ type: 'checkin', points_earned: today, note: `Daily check-in day ${s.current}` });
  return { message: 'Checked in.', data: { streak: s.current, today } };
});
async function eventsNow() {
  const base = (await M())['GET /user/events'].data;
  const claimed = demoDb.get('rw_claimed', []);
  const all = [...base.claimable, ...base.unclaimable, ...base.claimed];
  const out = { claimable: [], unclaimable: [], claimed: [] };
  all.forEach((x) => { const st = claimed.includes(String(x.event.id)) ? 'claimed' : x.status; out[st].push({ ...x, status: st }); });
  return out;
}
registerMock('GET', '/api/user/events', async () => ({ message: 'Success.', data: await eventsNow() }));
registerMock('POST', '/api/user/events/{id}/claim', async ({ params }) => {
  const ev = await eventsNow();
  const hit = ev.claimable.find((x) => String(x.event.id) === String(params.id));
  if (!hit) return ev.claimed.some((x) => String(x.event.id) === String(params.id)) ? { status: 422, message: 'Task already claimed' } : { status: 422, message: 'Requirements not met' };
  demoDb.set('rw_claimed', [...demoDb.get('rw_claimed', []), String(params.id)]);
  await addPts(hit.event.reward_point);
  pushHist({ type: 'event', points_earned: hit.event.reward_point, note: hit.event.en_title, event: { title: hit.event.title, en_title: hit.event.en_title } });
  return { message: 'Claimed.', data: { points: hit.event.reward_point } };
});
async function inventoryNow() {
  const red = demoDb.get('rw_redeemed', {});
  return (await M())['GET /user/redemption/inventory'].data.map((x) => {
    const n = red[x.id] || 0;
    return { ...x, remaining_stock: x.remaining_stock - n, redeemed_count: x.redeemed_count + n, user_redeemed_count: x.user_redeemed_count + n, user_remaining_limit: x.limit_per_user > 0 ? Math.max(0, (x.user_remaining_limit ?? x.limit_per_user) - n) : x.user_remaining_limit };
  });
}
registerMock('GET', '/api/user/redemption/inventory', async () => ({ message: 'Success.', data: await inventoryNow() }));
registerMock('POST', '/api/user/redemption/redeem', async ({ body }) => {
  const inv = await inventoryNow();
  const item = inv.find((x) => String(x.id) === String(body.item_id));
  if (!item) return { status: 404, message: 'Item not found' };
  const p = await getPts();
  const st = rewardState(item, p);
  if (st === 'out') return { status: 422, message: 'Out of stock' };
  if (st === 'limit') return { status: 422, message: 'You have reached the limit for this item' };
  if (st === 'short') return { status: 422, message: 'Insufficient points' };
  if (item.type !== 'cash' && !recipientOk(false, body.shipping_address)) return { status: 422, message: 'validation_failed', errors: { shipping_address: ['fill_recipient_info'] } };
  const red = demoDb.get('rw_redeemed', {}); red[item.id] = (red[item.id] || 0) + 1; demoDb.set('rw_redeemed', red);
  await addPts(-item.point);
  pushHist({ type: item.type, points_spent: item.point, status: item.type === 'cash' ? 'Complete' : 'Pending', note: item.en_name, inventory: { type: item.type, cash_amount: item.cash_amount, name: item.name, en_name: item.en_name }, shipping_address: body.shipping_address || null });
  return { message: 'Item redeemed successfully', data: { cash_amount: item.type === 'cash' ? item.cash_amount : null } };
});
registerMock('GET', '/api/user/redemption/history', async () => {
  const d = (await M())['GET /user/redemption/history'].data;
  const rows = [...hist(), ...d.data];
  return { message: 'Success.', data: { data: rows, pagination: { current_page: 1, total_pages: 1, per_page: 100, total: rows.length } } };
});

// ============================================================================ shared UI
const TK = (k, v) => t(`dashboard/tasks:${k}`, v);
const RW = (k, v) => t(`dashboard/rewards:${k}`, v);
const plural = (key, count, vars = {}) => { const k = `${key}_${count === 1 ? 'one' : 'other'}`; const s = t(k, { count, ...vars }); return s === k ? t(key, { count, ...vars }) : s; };
const errMsg = (r) => String((r && r.message) || '').replace(/^(Failed to claim task|Failed to checkin|API returned status \d+): /, '');
const state = { points: 0, inventory: null };

function renderPoints() {
  const card = $('[data-rw-points]'); if (!card || state.inventory === null) return;
  const el = $('[data-rw-pts]', card);
  if (!el.dataset.done) { el.dataset.done = '1'; el.textContent = ''; countUp(el, state.points, (x) => ptsFmt(x)); } else el.textContent = ptsFmt(state.points);
  const { affordable, next, missing, pct } = nextReward(state.inventory, state.points);
  const foot = $('[data-rw-next]', card);
  foot.innerHTML = next
    ? `<div class="rw-next-row"><span class="rw-next-n">${h(RW('rk.next', { name: rewardName(next) }))}</span><span class="rw-next-v">${h(ptsFmt(state.points))} / ${h(ptsFmt(next.point))}</span></div><div class="pk-bar"><span style="width:${pct}%"></span></div><p class="rw-next-m">${h(RW('rk.missing', { n: ptsFmt(missing) }))}${affordable.length ? ` · <span class="t-primary">${h(plural('dashboard/rewards:rk.affordable', affordable.length))}</span>` : ''}</p>`
    : `<p class="rw-next-m t-primary">${h(affordable.length ? plural('dashboard/rewards:rk.affordable', affordable.length) : RW('rk.no_items'))}</p>`;
}
async function loadPoints() {
  const [w, inv] = await Promise.all([api.get('/api/user/wallet'), api.get('/api/user/redemption/inventory')]);
  if (w.ok && w.data) state.points = Number(w.data.reward_points) || 0; else if (!w.ok) err(RW('failed_to_load_wallet'));
  state.inventory = inv.ok && Array.isArray(inv.data) ? inv.data : [];
  renderPoints();
}

// ============================================================================ Tasks page
let ciTimer = null;
async function initTasks(root) {
  const ciRoot = $('[data-rw-checkin]', root);
  const loadCheckin = async () => {
    const [c, s] = await Promise.all([api.get('/api/user/checkin/config'), api.get('/api/user/checkin/status')]);
    renderCheckin(ciRoot, c.ok ? c.data : null, s.ok ? s.data : null);
    // the server's day boundary (next_reset) when it sends one, else 00:00 UTC (source)
    const at = s.ok && !s.demo && s.data && s.data.next_reset ? new Date(s.data.next_reset) : null;
    if (at && !isNaN(at.getTime())) $('[data-rw-ci-hint]', ciRoot).textContent = TK('v2.checkin_hint_at', { time: at.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' }) });
  };
  // local time of 00:00 UTC (hint)
  const mid = new Date(); mid.setUTCHours(24, 0, 0, 0);
  $('[data-rw-ci-hint]', ciRoot).textContent = TK('v2.checkin_hint', { time: mid.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' }) });
  ciRoot.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rw-checkin-btn]'); if (!b || b.disabled) return;
    b.disabled = true; b.innerHTML = `${ICON.spin}${b.innerHTML.replace(/<svg[\s\S]*?<\/svg>/, '')}`;
    const r = await api.post('/api/user/checkin');
    if (r.ok) { ok(TK('v2.checkin_ok', { points: ptsFmt((r.data && r.data.today) || 0) })); }
    else if (/already/i.test(errMsg(r))) err(TK('v2.checkin_already'));
    else if (r.status === 429 || /too many/i.test(errMsg(r))) err(TK('v2.rate_limited'));
    else err(errMsg(r) || TK('checkin_failed'));
    await Promise.all([loadCheckin(), loadPoints()]);
  });
  const tasksRoot = $('[data-rw-tasks]', root);
  const loadTasks = async () => {
    const r = await api.get('/api/user/events', { group_by: 'claim_status' });
    if (!r.ok) { tasksRoot.innerHTML = `<p class="pk-dash">${h(TK('v2.load_failed'))}</p>`; return; }
    const items = [];
    for (const st of ['claimable', 'unclaimable', 'claimed']) for (const x of (r.data && r.data[st]) || []) {
      const k = taskKind(x.event.type);
      items.push({ key: String(x.event.id), ev: x.event, status: st, reason: x.reason || '', ...k });
    }
    renderTasks(tasksRoot, items.filter((x) => x.kind === 'volume'), { onClaim: claim, others: items.filter((x) => x.kind !== 'volume' && x.ev.type !== 'checkin' && x.reason !== 'use_checkin') });
  };
  const claim = async (task) => {
    const r = await api.post(`/api/user/events/${encodeURIComponent(task.key)}/claim`);
    if (r.ok) { ok(TK('v2.claim_ok', { points: ptsFmt(task.ev.reward_point), task: lang === 'vi' ? task.ev.title || task.ev.en_title : task.ev.en_title || task.ev.title })); }
    else if (r.status === 429 || /too many/i.test(errMsg(r))) { err(TK('v2.rate_limited')); await Promise.all([loadTasks(), loadPoints()]); return false; }
    else if (/already claimed/i.test(errMsg(r))) err(TK('already_claimed'));
    else { err(errMsg(r) || TK('task_claim_failed')); await loadTasks(); return false; }
    await Promise.all([loadTasks(), loadPoints()]);
    return true;
  };
  await Promise.all([loadPoints(), loadCheckin(), loadTasks()]);
}

function renderCheckin(root, cfg, status) {
  const has = !!cfg && !!status;
  const max = (cfg && cfg.max_streak) || 7;
  const S = checkinState(status, max);
  const P = (d) => pointsForDay(cfg && cfg.points_per_day, d);
  const act = $('[data-rw-ci-action]', root);
  clearInterval(ciTimer);
  if (has && S.doneToday) {
    const reset = status && status.next_reset;
    act.innerHTML = `<span class="rw-next-in">${ICON.check}${h(TK('v2.next_in'))} <span class="rw-cd" data-rw-cd>${untilUtcMidnight(Date.now(), reset)}</span></span>`;
    ciTimer = setInterval(() => { const c = $('[data-rw-cd]', act); if (c) c.textContent = untilUtcMidnight(Date.now(), reset); }, 1000);
  } else if (has) {
    const label = TK('v2.checkin_btn', { points: '\x01' }).split('\x01');
    act.innerHTML = `<button type="button" class="ap-btn is-sm rw-ci-btn" data-rw-checkin-btn>${ICON.check}<span>${h(label[0])}<b>${h(ptsFmt(P(S.current)))}</b>${h(label[1] || '')}</span></button>`;
  } else act.innerHTML = '';
  $('[data-rw-days]', root).innerHTML = Array.from({ length: max }, (_, i) => {
    const d = i + 1, done = has && d <= S.done, cur = has && d === S.current && !S.doneToday, last = d === max;
    return `<li class="rw-day${cur ? ' is-cur' : done ? ' is-done' : last ? ' is-last' : ''}"><span class="rw-day-n"><span class="pk-sm-only">${d}</span><span class="pk-sm-up">${h(TK('day_number', { day: d }))}</span></span><span class="rw-day-ic">${done ? ICON.check : last ? ICON.gift : coin('is-16' + (cur ? '' : ' is-dim'))}</span><span class="rw-day-pts">${has ? `<span class="pk-sm-only">${h(ptsShort(P(d)))}</span><span class="pk-sm-up">${h(ptsFmt(P(d)))}</span>` : '-'}</span></li>`;
  }).join('');
  $('[data-rw-ci-foot]', root).textContent = !has ? '' : S.doneToday ? TK('v2.streak_done', { n: S.current }) : S.done > 0 ? TK('v2.streak_keep', { n: S.done }) : TK('v2.streak_start');
}

// exchange display data for volume groups (names as the source, logos from our broker assets)
const EXN = {
  // supported brokers first (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage)
  exness: ['Exness', '/assets/img/brand/brokers/exness.webp'], xm: ['XM', '/assets/img/brand/brokers/xm.webp'], vantage: ['Vantage', '/assets/img/brand/brokers/vantage.webp'],
  okx: ['OKX', '/assets/img/brokers/wp-content/uploads/2025/06/okx-logo.png'], bybit: ['Bybit', '/assets/img/brokers/wp-content/uploads/2025/07/bybit-logo-white-1-1024x1024.png'],
  binance: ['Binance', '/assets/img/brokers/wp-content/uploads/2025/06/binance-square.png'], bingx: ['BingX', '/assets/img/brokers/wp-content/uploads/2025/09/bingx.png'],
  bitget: ['Bitget', '/assets/img/brokers/wp-content/uploads/2025/09/bitget.png'], mexc: ['MEXC', '/assets/img/brokers/wp-content/uploads/2025/09/mexc-square.png'],
  kucoin: ['KuCoin', '/assets/img/brokers/wp-content/uploads/2025/09/kucoin-square.png'], gateio: ['Gate.io', '/assets/img/brokers/wp-content/uploads/2025/12/gateio.png'],
};
const usdShort = (e) => `$${ptsShort(Math.round(e))}`; // Z(e) = "$" + FT(round(e))

function otherTasks(list) {
  if (!list.length) return '';
  const name = (e) => (lang === 'vi' ? e.title || e.en_title : e.en_title || e.title) || '';
  const desc = (e) => (lang === 'vi' ? e.description || e.en_description : e.en_description || e.description) || '';
  const safe = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
  return `<div class="rw-other"><h3 class="rw-other-h">${h(TK('v2.other_title'))}</h3><ul class="pk-list">${list.map((x) => {
    const link = safe(x.ev.social_link);
    const act = x.status === 'claimed' ? `<span class="rw-other-done">${ICON.check}${h(TK('claimed'))}</span>`
      : x.status === 'claimable' ? `${link ? `<a class="ap-btn-ghost is-sm" href="${h(link)}" target="_blank" rel="noopener noreferrer">${h(TK('start'))}</a>` : ''}<button type="button" class="ap-btn is-sm" data-claim="${h(x.key)}">${h(TK('claim'))}</button>`
        : `<span class="rw-other-lock">${h(TK('v2.locked'))}</span>`;
    return `<li class="rw-other-row"><span class="pk-icsq is-36">${x.kind === 'social' ? ICON.users : ICON.gift}</span><div class="pk-minw0 rw-other-m"><p class="rw-other-t">${h(name(x.ev))}</p>${desc(x.ev) ? `<p class="rw-other-d">${h(desc(x.ev))}</p>` : ''}</div><span class="rw-other-p">+${h(ptsShort(x.ev.reward_point))}</span><div class="rw-other-a">${act}</div></li>`;
  }).join('')}</ul></div>`;
}
function renderTasks(root, items, { onClaim, others = [] }) {
  const groups = volumeGroups(items);
  if (!groups.length && !others.length) { root.innerHTML = `<p class="pk-dash">${h(TK('v2.all_done'))}</p>`; return; }
  let busy = null;
  root.innerHTML = (groups.length ? '' : otherTasks(others)) + (!groups.length ? '' : `<div class="rw-vgrid">${groups.map((g) => {
    const [name, logo] = EXN[g.ex] || [g.ex.charAt(0).toUpperCase() + g.ex.slice(1), null];
    const target = g.next ? g.next.level : 0;
    const pct = target ? Math.min(100, g.current / target * 100) : 100;
    const headR = g.claimable.length > 1
      ? `<button type="button" class="ap-btn is-sm" data-claim-all="${h(g.ex)}">${h(TK('v2.claim_all', { pts: ptsShort(g.pts) }))}</button>`
      : g.notConnected ? `<a class="ap-btn-ghost is-sm" href="${appHref('/rebates/connect')}?type=forex&amp;exchange=${encodeURIComponent(g.ex)}">${h(TK('v2.cta_connect'))}</a>` : '';
    return `<article class="rw-vcard${g.claimable.length ? ' is-hot' : ''}"><header class="rw-vhead"><span class="ap-logo-tile is-36">${logo ? `<img src="${logo}" alt="" loading="lazy">` : h(name[0])}</span><div class="pk-minw0"><p class="rw-vname">${h(name)}</p><p class="rw-vsub">${g.notConnected ? h(TK('v2.vol_not_connected')) : `${h(TK('v2.vol_current'))} <b>${h(usdShort(1e6 * g.current))}</b>`}</p></div>${headR}</header>
${g.next && !g.notConnected ? `<div class="rw-vprog"><div class="rw-vprog-l"><span>${h(TK('v2.vol_next', { target: `$${target}M` }))}</span><span>${h(TK('v2.vol_left', { left: usdShort(1e6 * Math.max(0, target - g.current)) }))}</span></div><div class="pk-bar is-sm"><span style="width:${Math.max(2, pct)}%"></span></div></div>` : ''}
<ul class="rw-levels">${g.list.map((x) => {
      const c = x.status === 'claimable', d = x.status === 'claimed';
      const inner = `<span class="rw-lv-v">$${x.level}M</span><span class="rw-lv-p">${d ? ICON.check : ''}+${h(ptsShort(x.ev.reward_point))}</span>`;
      return `<li>${c ? `<button type="button" class="rw-lv is-claim" data-claim="${h(x.key)}" title="${h(TK('claim'))}" aria-label="${h(`${TK('claim')} $${x.level}M · ${ptsFmt(x.ev.reward_point)}`)}">${inner}</button>` : `<div class="rw-lv${d ? ' is-done' : ''}" title="${h(d ? TK('claimed') : TK('v2.locked'))}">${inner}</div>`}</li>`;
    }).join('')}</ul></article>`;
  }).join('')}</div>${otherTasks(others)}`);
  const byKey = new Map([...items, ...others].map((x) => [x.key, x]));
  root.onclick = async (e) => {
    if (busy) return;
    const one = e.target.closest('[data-claim]');
    const all = e.target.closest('[data-claim-all]');
    if (one) { busy = one; $$('[data-claim],[data-claim-all]', root).forEach((b) => { b.disabled = true; }); const sp = one.querySelector('.rw-lv-p'); if (sp) sp.innerHTML = ICON.spin; else one.insertAdjacentHTML('afterbegin', ICON.spin); await onClaim(byKey.get(one.getAttribute('data-claim'))); busy = null; }
    else if (all) {
      busy = all; const g = groups.find((x) => x.ex === all.getAttribute('data-claim-all'));
      $$('[data-claim],[data-claim-all]', root).forEach((b) => { b.disabled = true; }); all.insertAdjacentHTML('afterbegin', ICON.spin);
      for (const x of g.claimable) { if (!(await onClaim(x))) break; }
      busy = null;
    }
  };
}

// ============================================================================ Rewards shop
const fmtDate = (s) => { const d = new Date(s); if (isNaN(d.getTime())) return ''; const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
function voucherArt(item, big) {
  if (item.type === 'cash' && item.cash_amount) return `<div class="rw-art is-cash${big ? ' is-lg' : ''}"><div class="rw-ticket"><span class="rw-ticket-v">${h(item.cash_amount)}</span><span class="rw-ticket-u">USDT</span></div></div>`;
  return `<div class="rw-art is-gift${big ? ' is-lg' : ''}"><img src="/assets/img/icons3d/bc-ic-promo-256.webp" alt="" width="${big ? 96 : 64}" height="${big ? 96 : 64}" loading="lazy"></div>`;
}
function itemCard(item) {
  const st = rewardState(item, state.points);
  const low = item.remaining_stock > 0 && item.remaining_stock <= 10;
  const pct = rewardProgress(state.points, item.point);
  const foot = st === 'ok' ? `<button type="button" class="ap-btn is-sm rw-redeem" data-open="${h(item.id)}">${h(RW('v2.redeem'))}</button>`
    : st === 'short' ? `<div><div class="pk-bar is-sm is-soft"><span style="width:${pct}%"></span></div><p class="rw-short">${h(RW('v2.short', { n: ptsFmt(item.point - state.points) }))}</p></div>`
      : `<p class="rw-oos">${h(RW(st === 'out' ? 'out_of_stock' : 'reached_user_limit'))}</p>`;
  return `<article class="rw-item is-${st}"><button type="button" class="rw-art-btn" data-open="${h(item.id)}" aria-label="${h(rewardName(item))}">${voucherArt(item)}</button>
<div class="rw-item-b"><div class="rw-item-top"><h3 class="rw-item-t">${h(rewardName(item))}</h3><span class="rw-left${st === 'out' ? ' is-out' : low ? ' is-low' : ''}">${h(st === 'out' ? RW('v2.sold_out') : RW('items_left', { count: item.remaining_stock }))}</span></div>
<p class="rw-price">${coin('is-14')}${h(ptsFmt(item.point))}</p><div class="rw-item-f">${foot}</div></div></article>`;
}
function initShop(root) {
  const shop = $('[data-rw-shop]', root), histEl = $('[data-rw-history]', root), filters = $('[data-rw-filters]', root);
  const f = { kind: 'all', afford: false };
  const render = () => {
    const inv = state.inventory || [];
    let list = inv.slice();
    if (f.afford) list = list.filter((x) => rewardState(x, state.points) === 'ok');
    const cash = list.filter((x) => x.type === 'cash'), swag = list.filter((x) => x.type !== 'cash');
    const sec = (title, hint, arr) => arr.length ? `<section class="rw-sec"><h2 class="pk-h2">${h(title)}</h2><p class="pk-hint">${h(hint)}</p><div class="rw-grid">${arr.map(itemCard).join('')}</div></section>` : '';
    let html = '';
    if (f.kind !== 'swag') html += sec(RW('v2.sec_cash'), RW('v2.sec_cash_hint'), cash);
    if (f.kind !== 'cash') html += sec(RW('v2.sec_swag'), RW('v2.sec_swag_hint'), swag);
    shop.innerHTML = html || `<p class="pk-dash">${h(f.afford ? RW('v2.none_affordable') : RW('no_rewards_available'))}</p>`;
  };
  seg($('.pk-seg', filters), 'data-kind', (k) => { f.kind = k; render(); });
  $('[data-afford]', filters).addEventListener('change', (e) => { f.afford = e.target.checked; render(); });
  shop.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openRedeem((state.inventory || []).find((x) => String(x.id) === b.getAttribute('data-open')), render); });
  // tabs Rewards | Points history (?tab=history)
  const tabs = $('[data-rw-tabs]', root);
  const show = (tab) => {
    $$('[data-tab]', tabs).forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
    shop.hidden = tab !== 'shop'; filters.hidden = tab !== 'shop'; histEl.hidden = tab !== 'history';
    if (tab === 'history' && !histEl.dataset.loaded) loadHistory(histEl);
  };
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; show(b.dataset.tab); const u = new URL(location.href); if (b.dataset.tab === 'history') u.searchParams.set('tab', 'history'); else u.searchParams.delete('tab'); history.replaceState(null, '', u); });
  if (new URLSearchParams(location.search).get('tab') === 'history') show('history');
  loadPoints().then(render);
  state.rerender = render;
}
function openRedeem(item, rerender) {
  if (!item) return;
  const isCash = item.type === 'cash';
  const st = rewardState(item, state.points);
  const after = state.points - item.point;
  const desc = lang === 'vi' ? item.description : item.en_description || item.description;
  const row = (l, v, strong) => `<div class="rw-m-row"><span>${h(l)}</span><span class="${strong ? 'is-strong' : ''}">${v}</span></div>`;
  const m = modal(`<div class="rw-m">${voucherArt(item, true)}<h2 class="rw-m-t">${h(rewardName(item))}</h2>${desc ? `<p class="rw-m-d">${h(desc)}</p>` : isCash ? `<p class="rw-m-d">${h(RW('v2.cash_desc', { amount: item.cash_amount }))}</p>` : ''}
<div class="rw-m-rows">${row(RW('v2.price'), `${coin('is-14')}${h(ptsFmt(item.point))}`)}${row(RW('v2.you_have'), h(ptsFmt(state.points)))}${st === 'ok' ? row(RW('v2.after'), h(ptsFmt(after)), true) : ''}</div>
${!isCash && st === 'ok' ? `<label class="pk-field rw-m-addr"><span class="ap-label">${h(RW('recipient_information'))}</span><textarea class="ap-input" rows="3" data-addr placeholder="${h(RW('recipient_info_placeholder'))}"></textarea><span class="pk-hint">${h(RW('recipient_info_hint'))}</span><span class="ap-err" data-addr-err hidden></span></label>` : ''}
<p class="ap-err" data-m-err hidden></p>
<div class="rw-m-actions">${st === 'ok' ? `<button type="button" class="ap-btn is-lg" data-confirm>${h(RW('v2.confirm', { points: ptsFmt(item.point) }))}</button>` : st === 'short' ? `<a class="ap-btn-ghost is-lg" href="${appHref('/rewards/tasks')}">${h(RW('v2.short_cta', { n: ptsFmt(item.point - state.points) }))}</a>` : `<p class="rw-oos">${h(RW(st === 'out' ? 'out_of_stock' : 'reached_user_limit'))}</p>`}</div></div>`, { label: rewardName(item) });
  const addr = $('[data-addr]', m.el), addrErr = $('[data-addr-err]', m.el);
  let touched = false;
  const validate = () => { const okv = recipientOk(isCash, addr ? addr.value : ''); if (addr && touched) { addrErr.hidden = okv; addrErr.textContent = okv ? '' : RW('fill_recipient_info'); addr.setAttribute('aria-invalid', !okv); } return okv; };
  if (addr) { addr.addEventListener('blur', () => { touched = true; validate(); }); addr.addEventListener('input', validate); }
  const btn = $('[data-confirm]', m.el);
  if (btn) btn.addEventListener('click', async () => {
    touched = true; if (!validate()) return;
    btn.disabled = true; m.el.dataset.busy = '1'; btn.innerHTML = `${ICON.spin}${h(RW('processing'))}`;
    const r = await api.post('/api/user/redemption/redeem', { item_id: parseInt(item.id, 10), quantity: 1, ...(isCash ? {} : { shipping_address: addr.value.trim() }) });
    delete m.el.dataset.busy;
    if (r.ok) {
      m.body.innerHTML = `<div class="rw-m is-done">${ICON.check.replace('ap-ic', 'ap-ic rw-done-ic')}<h2 class="rw-m-t">${h(RW('v2.done_title'))}</h2><p class="rw-m-d">${h(RW('v2.done_name', { name: rewardName(item) }))}</p><p class="rw-m-note">${h(isCash ? RW('v2.done_cash', { amount: (r.data && r.data.cash_amount) ?? item.cash_amount }) : RW('v2.done_swag'))}</p>
<div class="rw-m-2"><a class="ap-btn-ghost" href="${isCash ? appHref('/rebates/withdraw') : `${appHref('/rewards/shop')}?tab=history`}">${h(isCash ? RW('v2.go_withdraw') : RW('v2.go_history'))}</a><button type="button" class="ap-btn" data-pk-close>${h(RW('v2.close'))}</button></div></div>`;
      await loadPoints(); if (rerender) rerender(); const hEl = $('[data-rw-history]'); if (hEl) delete hEl.dataset.loaded;
    } else {
      btn.disabled = false; btn.textContent = RW('v2.confirm', { points: ptsFmt(item.point) });
      const e = $('[data-m-err]', m.el); e.hidden = false;
      e.textContent = r.status === 429 || /too many/i.test(errMsg(r)) ? RW('v2.rate_limited') : (r.errors && r.errors.shipping_address) ? RW('fill_recipient_info') : errMsg(r) || RW('failed_to_redeem');
    }
  });
}
async function loadHistory(el) {
  el.dataset.loaded = '1';
  el.innerHTML = `<section class="ap-card rw-ledger"><div class="pk-stack is-pad">${'<span class="ap-shimmer pk-skel is-h14 is-wfull"></span>'.repeat(5)}</div></section>`;
  const rows = [];
  for (let p = 1; p <= 20; p++) {
    const r = await api.get('/api/user/redemption/history', { per_page: 100, page: p });
    if (!r.ok) { err(RW('failed_to_load_redemption_history')); break; }
    const d = r.data || {}; rows.push(...(d.data || []));
    if (!d.pagination || p >= d.pagination.total_pages) break;
  }
  const { rows: list, earned, spent } = ledgerTotals(rows);
  let filter = 'all', shown = 30;
  const label = (e) => {
    if (e.type === 'cash' || e.type === 'swag') { const i = e.inventory; return RW('v2.led_redeem', { name: i ? (e.type === 'cash' && i.cash_amount ? `Voucher ${Number(i.cash_amount)} USDT` : lang === 'vi' ? i.name : i.en_name || i.name) : e.note }); }
    if (e.type === 'checkin') return RW('v2.led_checkin');
    if (e.type === 'telegram_activity') return RW('v2.led_telegram');
    return (e.event && (lang === 'vi' ? e.event.title || e.event.en_title : e.event.en_title || e.event.title)) || e.note;
  };
  const chip = (s) => { const k = s === 'Complete' ? 'complete' : s === 'Delivery' ? 'delivery' : 'pending'; return `<span class="rw-st is-${k}">${h(RW(`v2.st_${k}`))}</span>`; };
  const ic = (e) => (e.type === 'cash' ? ICON.download : e.type === 'swag' ? ICON.gift : e.type === 'checkin' ? ICON.check : ICON.users);
  const draw = () => {
    const b = list.filter((e) => (filter === 'earn' ? Number(e.points_earned) > 0 : filter !== 'spend' || Number(e.points_spent) > 0));
    const body = !b.length ? `<p class="pk-dash">${h(filter === 'spend' ? RW('havent_redeemed') : RW('v2.ledger_empty'))}</p>`
      : `<ul class="pk-list">${b.slice(0, shown).map((e) => { const earn = Number(e.points_earned) > 0; const addr = e.type === 'swag' && e.shipping_address ? String(e.shipping_address) : ''; return `<li class="rw-led"><span class="pk-icsq is-36">${ic(e)}</span><div class="pk-minw0 rw-led-m"><div class="rw-led-t"><p>${h(label(e))}</p>${e.type === 'swag' ? chip(String(e.status)) : ''}</div><p class="rw-led-s">${h(fmtDate(e.created_at))}${e.type === 'cash' && e.inventory && e.inventory.cash_amount ? ` · ${h(RW('v2.led_cash', { amount: Number(e.inventory.cash_amount) }))}` : ''}${addr ? ` · ${h(addr)}` : ''}</p></div><span class="rw-led-v${earn ? ' t-primary' : ''}">${earn ? `+${h(ptsFmt(Number(e.points_earned)))}` : `−${h(ptsFmt(Number(e.points_spent)))}`}</span></li>`; }).join('')}</ul>${b.length > shown ? `<button type="button" class="pk-more" data-more>${h(RW('v2.more', { n: b.length - shown }))}</button>` : ''}`;
    el.innerHTML = `<section class="ap-card rw-ledger"><header class="rw-ledger-h"><div><h2 class="pk-h2">${h(RW('v2.ledger_title'))}</h2><p class="pk-hint">${h(RW('v2.ledger_sum', { earned: ptsFmt(earned), spent: ptsFmt(spent) }))}</p></div><div class="ap-tabs" role="tablist">${['all', 'earn', 'spend'].map((k) => `<button type="button" role="tab" class="ap-tab" aria-selected="${k === filter}" data-f="${k}">${h(RW(`v2.f_${k}`))}</button>`).join('')}</div></header><div class="rw-ledger-b">${body}</div></section>`;
  };
  el.onclick = (e) => { const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; shown = 30; draw(); } if (e.target.closest('[data-more]')) { shown += 50; draw(); } };
  draw();
}

// ============================================================================ boot
const root = $('[data-rw]');
if (root) ready.then(() => { if (root.dataset.rw === 'tasks') initTasks(root); else initShop(root); });
