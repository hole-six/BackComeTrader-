/* BackComTrader /app — Referral program runtime (/referral). OWNER: app builder 2.
 * Port of pages_dashboard_referral (ledger APP-112, APP-113; vectors APP-V111…V117, V271).
 */
import { api, t, lang, registerMock, loadMock, demoDb, fmt } from './api.js';
import { ready } from './shell.js';
import { $, $$, h, countUp, ok, err, seg, ICON } from './tools.js';

// ============================================================================ pure logic
/** Per-friend milestones (L151-160): below min -> 0; else min(floor(volume/1M), max); reward = milestones x rate. */
export function milestones(volume, cfg = {}) {
  const per = cfg.per ?? 10, maxM = cfg.maxM ?? 10, min = cfg.min ?? 1e6;
  const v = volume || 0;
  const m = v < min ? 0 : Math.min(Math.floor(v / 1e6), maxM);
  const maxed = m >= maxM;
  return { milestones: m, reward: m * per, maxed, left: maxed ? 0 : (m + 1) * 1e6 - v, partialPct: maxed ? 0 : v % 1e6 / 1e6 * 100 };
}
/** Segment fill for bar index r (0-based): full when r < milestones, partial on the current one (volume mod 1M). */
export const segmentFill = (r, f) => (r < f.milestones ? 100 : r !== f.milestones || f.maxed ? 0 : f.total_volume % 1e6 / 1e6 * 100);
/** Friends list filter + sort (search by name or uid; Most volume | Newest). */
export function friendsView(list, q, sort) {
  const e = String(q || '').trim().toLowerCase();
  return list.filter((x) => !e || (x.name || '').toLowerCase().includes(e) || String(x.uid).toLowerCase().includes(e))
    .sort((a, b) => (sort === 'volume' ? b.total_volume - a.total_volume : String(b.date_joined || '').localeCompare(String(a.date_joined || ''))));
}
/** M(e): compact without $ for the minimum (1,000,000 -> "1M"). */
export const minFmt = (e) => (e >= 1e6 ? `${+(e / 1e6).toFixed(2)}M` : e >= 1e3 ? `${+(e / 1e3).toFixed(2)}K` : String(+e.toFixed(2)));
export const logic = { milestones, segmentFill, friendsView, minFmt };

// ============================================================================ demo handlers
const M = () => loadMock('referral');
registerMock('GET', '/api/user/referral/reward-summary', async () => {
  const d = (await M())['GET /user/referral/reward-summary'].data;
  const claimed = demoDb.get('rf_claimed', 0);
  return { message: 'Reward summary retrieved successfully', data: { ...d, claimed_reward: d.claimed_reward + claimed, pending_reward: Math.max(0, d.pending_reward - claimed) } };
});
registerMock('GET', '/api/user/referral/referred-users', async () => ({ message: 'Referred users retrieved successfully', data: (await M())['GET /user/referral/referred-users'].data }));
registerMock('POST', '/api/user/referral/claim-reward', async () => {
  const d = (await M())['GET /user/referral/reward-summary'].data;
  const pending = Math.max(0, d.pending_reward - demoDb.get('rf_claimed', 0));
  if (pending <= 0) return { message: 'Nothing to claim', data: { total_claimed: 0 } };
  demoDb.set('rf_claimed', demoDb.get('rf_claimed', 0) + pending);
  return { message: 'Reward claimed', data: { total_claimed: pending } };
});

// ============================================================================ UI
const R = (k, v) => t(`dashboard/referral:${k}`, v);
async function init(root) {
  let users = null, sum = null, q = '', sort = 'volume', claiming = false;
  const load = async () => {
    const [u, s] = await Promise.all([api.get('/api/user/referral/referred-users'), api.get('/api/user/referral/reward-summary')]);
    users = u.ok && Array.isArray(u.data) ? u.data : [];
    if (s.ok && s.data) sum = s.data; else { sum = sum || {}; err(R('error_loading_data')); }
    draw();
  };
  const cfg = () => { const c = (sum && sum.referral_config) || {}; return { per: c.referral_reward_per_million ?? 10, maxM: c.referral_max_volume_millions ?? 10, min: c.min_volume ?? 1e6 }; };
  const enriched = () => (users || []).map((e) => {
    const total_volume = Number(e.volume ?? e.total_volume ?? 0);
    const c = cfg();
    const progress = milestones(total_volume, { ...c, maxM: c.maxM > 0 ? c.maxM : Infinity });
    return { ...e, ...progress, date_joined: e.joined_at ?? e.date_joined, total_volume, reward: Number(e.reward ?? progress.reward) };
  });
  function draw() {
    const c = cfg();
    const list = enriched();
    const earning = list.filter((e) => e.reward > 0).length;
    const pending = Number(sum.pending_reward ?? 0);
    $('[data-rf-eligibility]', root).hidden = sum.trading_customer !== false;
    // subtitle + step 3 with live config
    const sub = $('.pk-sub', root); if (sub) sub.textContent = R('v2.subtitle', { rate: c.per, max: fmt.money(c.per * c.maxM, 0) });
    const s3 = $('[data-rf-step3]', root); if (s3) s3.textContent = R('v2.step3_d', { rate: c.per, max: fmt.money(c.per * c.maxM, 0) });
    // claim card
    const pv = $('[data-rf-pending]', root); pv.textContent = ''; pv.parentElement.classList.toggle('is-on', pending > 0); countUp(pv, pending, (x) => fmt.money(x));
    $('[data-rf-claimed]', root).textContent = R('v2.claimed_so_far', { amount: fmt.money(sum.claimed_reward ?? 0) });
    const btn = $('[data-rf-claim]', root);
    btn.disabled = claiming || pending <= 0;
    btn.innerHTML = claiming ? `${ICON.spin}${h(R('v2.claiming'))}` : h(pending > 0 ? R('v2.claim_btn', { amount: fmt.money(pending) }) : R('v2.nothing'));
    root.querySelector('.rf-claim').classList.toggle('is-glow', pending > 0);
    // KPIs
    const total = Number(sum.total_referred_users ?? list.length);
    const k = (key, val, hint) => { const v = $(`[data-kpi="${key}"]`, root); v.innerHTML = ''; v.textContent = val; $(`[data-kpi-hint="${key}"]`, root).textContent = hint; };
    k('friends', String(total), R('v2.kpi_friends_hint', { n: earning }));
    k('volume', fmt.volume(sum.total_volume ?? 0), R('v2.kpi_volume_hint'));
    k('total', `${fmt.money(sum.total_reward ?? 0)} USDT`, R('v2.kpi_total_hint'));
    // list
    $('[data-rf-count]', root).textContent = `· ${list.length}`;
    const view = friendsView(list, q, sort);
    const box = $('[data-rf-list]', root);
    const date = (d) => (d ? new Date(d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-');
    if (!list.length) box.innerHTML = `<div class="rf-empty"><span class="rf-empty-ic"><img src="/assets/img/icons3d/bc-ic-referral-256.webp" alt="" width="56" height="56" loading="lazy"></span><p class="rf-empty-t">${h(R('v2.empty_title'))}</p><p class="rf-empty-d">${h(R('v2.empty_desc', { min: minFmt(c.min) }))}</p></div>`;
    else if (!view.length) box.innerHTML = `<p class="rf-none">${h(R('v2.no_results'))}</p>`;
    else box.innerHTML = `<ul class="rf-friends">${view.map((e) => `<li class="rf-friend"><div class="rf-f-top"><span class="rf-av">${h((e.name || e.uid || '?').trim().charAt(0).toUpperCase())}</span><div class="pk-minw0 rf-f-who"><p class="rf-f-name">${h(e.name || e.uid)}</p><p class="rf-f-meta">UID ${h(e.uid)} · ${h(R('v2.joined', { date: date(e.date_joined) }))}</p></div><div class="rf-f-r"><p class="rf-f-rew${e.reward > 0 ? ' is-on' : ''}">${h(fmt.money(e.reward))} USDT</p><p class="rf-f-max">${h(R('v2.of_max', { max: fmt.money(c.per * c.maxM, 0) }))}</p></div></div>
<div class="rf-segs" role="img" aria-label="${e.milestones}/${c.maxM}">${Array.from({ length: c.maxM }, (_, r) => { const p = segmentFill(r, e); return `<span class="rf-seg">${r < e.milestones ? '<i class="is-full"></i>' : p > 0 ? `<i class="is-part" style="width:${p}%"></i>` : ''}</span>`; }).join('')}</div>
<div class="rf-f-foot"><span>${h(fmt.volume(e.total_volume))} volume</span>${e.maxed ? `<span class="rf-maxed">${ICON.check}${h(R('v2.maxed'))}</span>` : `<span class="rf-next">${h(e.milestones === 0 ? R('v2.below_min', { min: minFmt(c.min) }) : R('v2.next', { left: fmt.volume(e.left), rate: c.per }))}</span>`}</div></li>`).join('')}</ul>`;
  }
  $('[data-rf-search]', root).addEventListener('input', (e) => { q = e.target.value; if (users) draw(); });
  seg($('.rf-list-tools .pk-seg', root), 'data-sort', (v) => { sort = v; if (users) draw(); });
  $('[data-rf-claim]', root).addEventListener('click', async () => {
    if (claiming || Number((sum && sum.pending_reward) || 0) <= 0) return;
    claiming = true; draw();
    try {
      const r = await api.post('/api/user/referral/claim-reward');
      const n = Number((r.data && r.data.total_claimed) ?? 0);
      if (r.ok) { if (n > 0) ok(R('v2.claim_ok', { amount: fmt.money(n) })); else (window.BC && window.BC.toast ? window.BC.toast(R('v2.claim_none')) : null); claiming = false; await load(); return; }
      err(r.message || R('claim_failed'));
    } catch (e) { err(R('claim_error')); }
    claiming = false; draw();
  });
  await load();
}

const root = $('[data-rf]');
if (root) ready.then(() => init(root));
