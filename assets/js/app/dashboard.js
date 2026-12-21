/* BackComTrader /app/dashboard runtime (ES module). OWNER: app UI v2.
 * Dashboard logic (REA ledger APP-69…APP-81) on the v2 bento: balance hero, rebate trend chart, KPIs, the 3 supported
 * broker cards (Exness, XM, Vantage: docs/DECISIONS.md "Supported brokers"), recent activity, next steps and For you.
 * Pure functions are exported for the parity suite (devtools/parity-app-4371.cjs): monthBuckets, monthLabel, aggregate,
 * yTick, kpis, accountRows, brokerRows, nextSteps, activityDate, forexRef, niceTicks.
 */
import { api, auth, t, lang, fmt, ls, appHref, isDemo } from './api.js';
import { ready, toast } from './shell.js';

const D = document, W = window;
const $ = (s, r = D) => r.querySelector(s);
const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x) => { const n = typeof x === 'number' ? x : parseFloat(x); return Number.isFinite(n) ? n : 0; };
const money = fmt.money;
const reduce = () => W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------------------------------- pure ports
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const SOURCE_COLORS = ['#8DFF08', '#08FFB5', '#38BDF8', '#A78BFA'];
export const SOURCE_OTHER = '#6B7280';
/** Buckets: every month from the 1st of (now − period) to the current month, UTC keys "Mon YYYY". */
export function monthBuckets(period, now = new Date()) {
  const s0 = new Date(now.getTime());
  if (period === '6m') s0.setMonth(s0.getMonth() - 6); else if (period === '1y') s0.setFullYear(s0.getFullYear() - 1); else s0.setMonth(s0.getMonth() - 3);
  const out = []; const r = new Date(Date.UTC(s0.getUTCFullYear(), s0.getUTCMonth(), 1));
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  while (r.getTime() <= end) { out.push(`${MONTHS[r.getUTCMonth()]} ${r.getUTCFullYear()}`); r.setUTCMonth(r.getUTCMonth() + 1); }
  return out;
}
/** X label: EN month short, VI "T<n>"; "/YY" suffix when the range spans 2 years and period is 1y. */
export function monthLabel(key, l, withYear) {
  const [m, y] = key.split(' '); const i = MONTHS.indexOf(m); const base = l === 'vi' ? `T${i + 1}` : m;
  return withYear ? `${base}/${y.slice(2)}` : base;
}
/** Aggregate API rows into chart rows: top-4 exchanges by summed value + "__other". */
export function aggregate(data, period, l = 'en', colors = SOURCE_COLORS, otherColor = SOURCE_OTHER, otherLabel = 'Other', now = new Date()) {
  const byMonth = new Map((data || []).map((e) => [e.month, e]));
  const sums = new Map();
  for (const row of data || []) for (const ex of row.exchanges || []) sums.set(ex.name, (sums.get(ex.name) || 0) + Number(ex.value || 0));
  const names = Array.from(sums.entries()).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const top = names.slice(0, 4), hasOther = names.length > 4;
  const keys = monthBuckets(period, now);
  const multiYear = new Set(keys.map((k) => k.split(' ')[1])).size > 1;
  const rows = keys.map((k) => {
    const src = byMonth.get(k);
    const r = { key: k, label: monthLabel(k, l, multiYear && period === '1y'), total: Number(src ? src.total : 0) };
    for (const n of top) r[n] = 0;
    if (hasOther) r.__other = 0;
    for (const ex of (src && src.exchanges) || []) { if (top.includes(ex.name)) r[ex.name] = Number(r[ex.name]) + Number(ex.value || 0); else r.__other = Number(r.__other) + Number(ex.value || 0); }
    return r;
  });
  const series = [...top.map((n, i) => ({ key: n, name: n, color: colors[i] })), ...(hasOther ? [{ key: '__other', name: otherLabel, color: otherColor }] : [])];
  return { rows, series, total: rows.reduce((a, r) => a + Number(r.total), 0) };
}
/** Y-axis tick formatter: >=1000 "$x.xk" (>=10000 no decimals) else "$x". */
export const yTick = (v) => (v >= 1e3 ? `$${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : `$${v}`);
/** Recharts-like nice ticks for [0, max] with 5 ticks, integers only. */
export function niceTicks(max, count = 5) {
  if (!(max > 0)) return [0, 1, 2, 3, 4];
  const rough = max / (count - 1); const p = Math.pow(10, Math.floor(Math.log10(rough)));
  let step = [1, 2, 2.5, 4, 5, 10].map((m) => m * p).find((s) => s >= rough) || 10 * p;
  step = Math.max(1, Math.ceil(step));
  return Array.from({ length: count }, (_, i) => i * step);
}
/** Forex account reference shown in My Accounts. */
export const forexRef = (cd) => { const c = cd || {}; return String(c.client_uid ?? c.mt5_account ?? c.mt4_account ?? c.account ?? c.account_id ?? c.email ?? ''); };
// Crypto venues: hidden while none is in window.BC_SUPPORTED (src/config/brokers.mjs), so the crypto endpoints are skipped.
const CRYPTO_SLUGS = ['okx', 'bybit', 'bingx', 'binance', 'bitget', 'mexc', 'gate-io', 'kucoin', 'bitunix'];
export const SUPPORTED = (W.BC_SUPPORTED && W.BC_SUPPORTED.length ? W.BC_SUPPORTED : ['exness', 'xm', 'vantage']).map(String);
export const cryptoOn = () => SUPPORTED.some((s) => CRYPTO_SLUGS.includes(s));
const slugOf = (name) => String(name || '').toLowerCase().replace(/\s+markets?$/, '').replace(/[^a-z0-9-]/g, '');
/** Dashboard KPI + balance values (APP-72/73). stats values accept {value} objects or plain numbers. */
export function kpis(summary, stats, forex, crypto) {
  const v = (x) => (x && typeof x === 'object' ? num(x.value) : num(x));
  const available = summary ? parseFloat(summary.balance && summary.balance.current) || 0 : 0;
  const earned = summary ? Number(summary.balance && summary.balance.total_earned) || 0 : 0;
  const pending = v(stats && stats.pending_cashback), volume = v(stats && stats.total_volume);
  const fx = (forex || []).reduce((a, f) => ({ rebate: a.rebate + num(f.rebate_earned) + num(f.broker_paid_usd), lots: a.lots + num(f.trading_lots) + num(f.broker_lots) }), { rebate: 0, lots: 0 });
  const vc = (crypto || []).filter((e) => fmt.statusGroup(e.status) === 'verified').length;
  const vf = (forex || []).filter((e) => fmt.statusGroup(e.status) === 'verified').length;
  return {
    available, withdrawn: Number((summary && summary.withdraw && summary.withdraw.completed) || 0), withdrawing: Number((summary && summary.withdraw && summary.withdraw.pending) || 0),
    earned, pending, volume, forexRebate: fx.rebate, lots: fx.lots, activeCrypto: vc, activeForex: vf,
  };
}
/** Broker cards (v2): one row per supported broker with its linked forex accounts, best status, earned and lots. */
export function brokerRows(forex, supported = SUPPORTED) {
  const rank = { verified: 3, pending: 2, rejected: 1, inactive: 0 };
  return supported.filter((s) => !CRYPTO_SLUGS.includes(s)).map((slug) => {
    const acc = (forex || []).filter((e) => slugOf(e.exchange && (e.exchange.slug || e.exchange.name)) === slug);
    const best = acc.map((e) => fmt.statusGroup(e.status)).sort((a, b) => rank[b] - rank[a])[0] || 'none';
    return { slug, accounts: acc, status: best, earned: acc.reduce((a, e) => a + num(e.rebate_earned) + num(e.broker_paid_usd), 0), lots: acc.reduce((a, e) => a + num(e.trading_lots) + num(e.broker_lots), 0), ref: acc[0] ? forexRef(acc[0].connection_data) : '', id: acc[0] && acc[0].id };
  });
}
/** Next steps (v2): ordered checklist from the profile and the linked brokers; done items move to the end. */
export function nextSteps(u, forex, supported = SUPPORTED) {
  const user = u || {}; const brokers = supported.filter((s) => !CRYPTO_SLUGS.includes(s)).length;
  const linked = new Set((forex || []).filter((e) => fmt.statusGroup(e.status) !== 'rejected').map((e) => slugOf(e.exchange && (e.exchange.slug || e.exchange.name)))).size;
  const list = [
    { key: 'verify', ic: 'mail', done: user.email_verified_at != null },
    linked ? { key: 'more', ic: 'plus', done: linked >= brokers, n: linked, hrefKey: 'connect' } : { key: 'connect', ic: 'plus', done: false },
    { key: 'telegram', ic: 'send', done: !!user.telegram_id },
    { key: 'twofa', ic: 'shield', done: !!user.two_factor_enabled },
    { key: 'refer', ic: 'users', done: false },
  ];
  return [...list.filter((x) => !x.done), ...list.filter((x) => x.done)];
}
/** My Accounts rows: crypto + forex, sorted by earned desc, top 5. */
export function accountRows(crypto, forex) {
  const rows = [
    ...(crypto || []).map((e) => ({ kind: 'crypto', id: e.id, name: (e.exchange && e.exchange.name) || '—', logo: e.exchange && e.exchange.logo, ref: e.uid ? `UID ${e.uid}` : '', earned: num(e.total_exchange_cashback_amount) + num(e.total_backcom_cashback_amount), status: e.status })),
    ...(forex || []).map((e) => ({ kind: 'forex', id: e.id, name: (e.exchange && e.exchange.name) || '—', logo: e.exchange && e.exchange.logo, ref: forexRef(e.connection_data), earned: num(e.rebate_earned) + num(e.broker_paid_usd), status: e.status })),
  ];
  return rows.sort((a, b) => b.earned - a.earned).slice(0, 5);
}
/** Recent Activity date: "Today, 19:07" / "Yesterday, 19:07" / "Nov 29, 19:07" (+year when not this year). */
export function activityDate(iso, l, today, yesterday, now = new Date()) {
  const a = new Date(iso), y = new Date(now.getTime()); y.setDate(now.getDate() - 1);
  const loc = l === 'vi' ? 'vi-VN' : 'en-US';
  const time = a.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false });
  if (a.toDateString() === now.toDateString()) return `${today}, ${time}`;
  if (a.toDateString() === y.toDateString()) return `${yesterday}, ${time}`;
  return a.toLocaleDateString(loc, { day: '2-digit', month: 'short', year: a.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + `, ${time}`;
}
export const STATUS = { completed: ['completed', 't-primary'], pending: ['pending', 't-amber'], approved: ['approved', 't-sky'], rejected: ['failed', 't-red'] };

// ------------------------------------------------------------------------------------------- helpers
function countUp(el, to, format, animate) {
  if (!animate || reduce() || !(to > 0)) { el.textContent = format(to); return; }
  const t0 = performance.now(), dur = 900;
  const step = (now) => { const p = Math.min(1, (now - t0) / dur); el.textContent = format(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const logoTile = (name, logo) => `<span class="ap-logo-tile is-36">${logo ? `<img src="${esc(fmt.assetUrl(logo))}" alt="" width="22" height="22" decoding="async">` : esc(String(name || '?')[0].toUpperCase())}</span>`;
const cssVar = (n) => getComputedStyle(D.documentElement).getPropertyValue(n).trim();
function openModal(tpl) {
  const frag = tpl.content.cloneNode(true); const scrim = frag.firstElementChild; D.body.appendChild(frag);
  const prev = D.activeElement; D.documentElement.style.overflow = 'hidden';
  const close = () => { scrim.remove(); D.documentElement.style.overflow = ''; D.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  D.addEventListener('keydown', onKey);
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) close(); });
  const f = scrim.querySelector('button, a[href]'); if (f) f.focus();
  return { scrim, close };
}

// ------------------------------------------------------------------------------------------- welcome + balance
function renderWelcome(u) {
  const g = $('[data-greeting]'); g.textContent = g.dataset[fmt.greetingKey()];
  const tb = fmt.tierBadge(u.tier); const tier = $('[data-tier]');
  tier.textContent = tb.text; tier.className = 'dw-tier is-' + tb.style;
  const uid = $('[data-uid]');
  if (u.uid) {
    uid.hidden = false; $('[data-uid-v]').textContent = u.uid;
    uid.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(u.uid); } catch (e) { return; }
      toast(uid.dataset.lCopied);
      const ic = $('[data-uid-ic]'); const old = ic.innerHTML;
      ic.innerHTML = '<svg class="ap-ic t-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
      setTimeout(() => { ic.innerHTML = old; }, 1500);
    });
  }
}
let hidden = ls.get('dashboard_balance_hidden') === '1';
const balanceEls = [];
function maskEl(el, value, animateTo) {
  el.classList.add('db-mask'); el.dataset.value = value;
  el.style.transitionDuration = '320ms';
  balanceEls.push(el);
  applyMask(el, true, animateTo);
}
function applyMask(el, first, animateTo) {
  const v = el.dataset.value;
  el.setAttribute('aria-hidden', hidden ? 'true' : 'false');
  el.classList.toggle('is-hidden', hidden);
  clearTimeout(el._mt);
  if (hidden) el._mt = setTimeout(() => { el.textContent = fmt.maskDigits(v); }, reduce() || first ? 0 : 320);
  else if (first && animateTo != null) countUp(el, animateTo, (x) => money(x), true);
  else el.textContent = v;
}
function syncEye() {
  const b = $('[data-eye]');
  b.setAttribute('aria-pressed', String(hidden));
  b.setAttribute('aria-label', hidden ? b.dataset.lShow : b.dataset.lHide);
  $('[data-eye-ic]').innerHTML = hidden
    ? '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.4 7.6A16.6 16.6 0 0 0 2.5 12S6 18 12 18a9 9 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
    : '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ic = $('[data-eye-ic]'); ic.classList.remove('db-eye-spin'); void ic.offsetWidth; ic.classList.add('db-eye-spin');
}
function renderBalance(k) {
  const wrap = $('[data-bal-wrap]');
  wrap.innerHTML = '<span class="db-cur">$</span><span data-bal></span>';
  maskEl($('[data-bal]', wrap), money(k.available), k.available);
  const wd = $('[data-withdrawn]'); if (wd) { wd.innerHTML = '<span>$</span><span></span>'; maskEl(wd.lastChild, money(k.withdrawn)); } // block hidden (owner 2026-12-17)
  const wi = $('[data-withdrawing]'); if (wi) { wi.innerHTML = '<span>$</span><span></span>'; maskEl(wi.lastChild, money(k.withdrawing)); }
}
$('[data-eye]').addEventListener('click', () => {
  hidden = !hidden; ls.set('dashboard_balance_hidden', hidden ? '1' : '0');
  balanceEls.forEach((el) => applyMask(el, false)); syncEye();
});
syncEye();

function setKpi(id, value, hint, animateTo) {
  const card = $(`[data-kpi="${id}"]`); const v = $('[data-v]', card);
  if (animateTo != null) countUp(v, animateTo, (x) => '$' + money(x), true); else v.textContent = value;
  $('[data-h]', card).textContent = hint;
}

// ------------------------------------------------------------------------------------------- chart (APP-74…76)
const chart = { period: '6m', data: null, loading: true, agg: null, seq: 0 };
const chartRoot = $('[data-chart]');
function palette() {
  const c = [1, 2, 3, 4].map((i) => cssVar(`--ap-chart-${i}`)).map((x, i) => x || SOURCE_COLORS[i]);
  return { colors: c, other: cssVar('--ap-chart-o') || SOURCE_OTHER };
}
async function loadChart(p) {
  const seq = ++chart.seq; chart.loading = true; chart.period = p;
  $$('[data-period]', chartRoot).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.period === p)));
  const plot = $('[data-plot]', chartRoot); if (chart.data) plot.classList.add('is-refetch');
  const r = await api.get('/api/user/dashboard/cashback-chart', { period: p });
  if (seq !== chart.seq) return;
  chart.data = r.ok && Array.isArray(r.data) ? r.data : [];
  chart.loading = false; plot.classList.remove('is-refetch');
  drawChart();
}
function drawChart() {
  if (!chart.data) return;
  const pal = palette();
  const agg = chart.agg = aggregate(chart.data, chart.period, lang, pal.colors, pal.other, chartRoot.dataset.lOther);
  $('[data-total]', chartRoot).textContent = '$' + money(agg.total);
  const empty = !chart.loading && agg.total === 0;
  $('[data-legend]', chartRoot).innerHTML = agg.series.length && !empty ? agg.series.map((s) => `<li><span style="background:${s.color}"></span>${esc(s.name)}</li>`).join('') : '';
  const plot = $('[data-plot]', chartRoot);
  if (empty) { plot.innerHTML = $('[data-empty]', chartRoot).innerHTML; return; }
  const W0 = Math.max(200, Math.round(plot.clientWidth || 600)), H0 = Math.max(180, Math.round(plot.clientHeight || 220));
  const m = { t: 4, r: 4, b: 24, l: 48 };
  const pw = W0 - m.l - m.r, ph = H0 - m.t - m.b;
  const maxV = Math.max(0, ...agg.rows.map((r) => agg.series.reduce((a, s) => a + Number(r[s.key] || 0), 0)));
  const ticks = niceTicks(maxV); const top = ticks[ticks.length - 1] || 1;
  const y = (v) => m.t + ph - (v / top) * ph;
  const n = agg.rows.length, cat = pw / n, bw = Math.min(36, cat * (1 - 0.28));
  let svg = `<svg class="dc-svg" width="${W0}" height="${H0}" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="${esc($('.ap-card-title', chartRoot).textContent)}">`;
  for (const tv of ticks) svg += `<line x1="${m.l}" x2="${W0 - m.r}" y1="${y(tv).toFixed(1)}" y2="${y(tv).toFixed(1)}" class="dc-grid"/><text x="${m.l - 8}" y="${(y(tv) + 4).toFixed(1)}" text-anchor="end" class="dc-axis">${yTick(tv)}</text>`;
  agg.rows.forEach((r, i) => {
    const cx = m.l + cat * i + cat / 2, x = cx - bw / 2;
    svg += `<rect class="dc-hit" x="${(m.l + cat * i).toFixed(1)}" y="${m.t}" width="${cat.toFixed(1)}" height="${ph}" data-i="${i}"/>`;
    let acc = 0;
    agg.series.forEach((s, si) => {
      const v = Number(r[s.key] || 0); if (v <= 0) { return; }
      const y1 = y(acc + v), y0 = y(acc); acc += v; const h = Math.max(0, y0 - y1);
      if (si === agg.series.length - 1 && h > 0) {
        const rr = Math.min(5, h, bw / 2);
        svg += `<path d="M${x.toFixed(1)},${y0.toFixed(1)}V${(y1 + rr).toFixed(1)}Q${x.toFixed(1)},${y1.toFixed(1)} ${(x + rr).toFixed(1)},${y1.toFixed(1)}H${(x + bw - rr).toFixed(1)}Q${(x + bw).toFixed(1)},${y1.toFixed(1)} ${(x + bw).toFixed(1)},${(y1 + rr).toFixed(1)}V${y0.toFixed(1)}Z" fill="${s.color}" class="dc-bar"/>`;
      } else svg += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${s.color}" class="dc-bar"/>`;
    });
    svg += `<text x="${cx.toFixed(1)}" y="${H0 - 4}" text-anchor="middle" class="dc-axis">${esc(r.label)}</text>`;
  });
  svg += '</svg><div class="lg-glass-menu dc-tip" hidden></div><div class="dc-cursor" hidden></div>';
  plot.innerHTML = svg;
  const tip = $('.dc-tip', plot), cur = $('.dc-cursor', plot);
  const show = (i) => {
    const r = agg.rows[i]; if (!r) return;
    cur.hidden = false; cur.style.left = (m.l + cat * i) + 'px'; cur.style.width = cat + 'px'; cur.style.top = m.t + 'px'; cur.style.height = ph + 'px';
    tip.innerHTML = `<p class="dc-tip-k">${esc(r.key)}</p><p class="dc-tip-t">$${money(Number(r.total))}</p><ul>${agg.series.filter((s) => Number(r[s.key]) > 0).map((s) => `<li><span><i style="background:${s.color}"></i>${esc(s.name)}</span><span>$${money(Number(r[s.key]))}</span></li>`).join('')}</ul>`;
    tip.hidden = false;
    const cx = m.l + cat * i + cat / 2; const tw = tip.offsetWidth;
    let left = cx + 14; if (left + tw > W0) left = cx - 14 - tw; tip.style.left = Math.max(0, left) + 'px'; tip.style.top = '8px';
  };
  $$('.dc-hit', plot).forEach((h) => { h.addEventListener('mouseenter', () => show(+h.dataset.i)); h.addEventListener('click', () => show(+h.dataset.i)); });
  plot.addEventListener('mouseleave', () => { tip.hidden = true; cur.hidden = true; });
}
$$('[data-period]', chartRoot).forEach((b) => b.addEventListener('click', () => { if (b.dataset.period !== chart.period || !chart.data) loadChart(b.dataset.period); }));
if (W.ResizeObserver) { let rw = 0; new ResizeObserver((e) => { const w = Math.round(e[0].contentRect.width); if (w !== rw) { rw = w; if (chart.data && !chart.loading) drawChart(); } }).observe($('[data-plot]', chartRoot)); }
W.addEventListener('bc:theme', () => { if (chart.data) drawChart(); });

// ------------------------------------------------------------------------------------------- broker cards + activity + next steps
const SVG = (p) => `<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5z"/>',
  shield: '<path d="M12 3.5 4.5 6.5v5.2c0 4.4 3.2 7.8 7.5 8.8 4.3-1 7.5-4.4 7.5-8.8V6.5z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.6c2.4-.3 4.4 1.1 4.9 4.4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
};
function renderBrokers(forex) {
  const box = $('[data-brokers]'); if (!box) return; const L = box.dataset;
  for (const r of brokerRows(forex)) {
    const card = $(`[data-broker="${r.slug}"]`, box); if (!card) continue;
    const st = r.status === 'verified' ? ['verified', L.lConnected] : r.status === 'pending' ? ['pending', L.lPending] : r.status === 'rejected' ? ['rejected', L.lRejected] : ['inactive', L.lNone];
    card.dataset.status = r.status;
    $('[data-st]', card).innerHTML = `<span class="ap-chip is-${st[0]}">${esc(st[1])}</span>`;
    $('[data-ref]', card).textContent = r.accounts.length ? `${r.ref}${r.accounts.length > 1 ? ' · ' + L.lAccounts.replace('{n}', r.accounts.length) : ''}` : '—';
    $('[data-earned]', card).textContent = '$' + money(r.earned);
    $('[data-lots]', card).textContent = money(r.lots);
    const main = $('[data-main]', card);
    if (r.status === 'verified' || r.status === 'pending') { main.textContent = main.dataset.lView; main.href = r.id != null && r.status === 'verified' ? appHref('/rebates/forex/detail') + '?id=' + encodeURIComponent(r.id) : main.dataset.hrefView; }
    else main.textContent = main.dataset.lConnect;
  }
}
function bindCodeCopy() {
  $$('[data-copy-code]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copyCode); } catch (e) { return; }
    toast(b.dataset.lCopied); b.classList.add('is-copied'); setTimeout(() => b.classList.remove('is-copied'), 1400);
  }));
}
function renderSteps(u, forex) {
  const box = $('[data-steps]'); if (!box) return;
  const L = $('.dns-i18n', box).dataset; const tpl = $('[data-step-tpl]', box); const list = $('[data-steps-list]', box);
  const steps = nextSteps(u, forex); const todo = steps.filter((x) => !x.done).length;
  list.innerHTML = '';
  for (const s of steps) {
    const li = tpl.content.firstElementChild.cloneNode(true); const a = $('.dns-a', li);
    if (s.done) li.classList.add('is-done');
    a.href = L['href' + (s.hrefKey || s.key)[0].toUpperCase() + (s.hrefKey || s.key).slice(1)];
    $('.dns-ic', li).innerHTML = SVG(s.done ? IC.check : IC[s.ic] || IC.plus);
    $('.dns-t', li).textContent = L[s.key];
    $('.dns-d', li).textContent = (L[s.key + 'D'] || '').replace('{n}', s.n || 0);
    if (s.done) a.setAttribute('aria-label', `${L[s.key]} ✓`);
    list.appendChild(li);
  }
  const prog = $('[data-steps-prog]', box); prog.hidden = false; prog.textContent = `${steps.length - todo}/${steps.length}`;
  prog.style.setProperty('--p', `${Math.round(((steps.length - todo) / steps.length) * 100)}%`);
  if (!todo) list.insertAdjacentHTML('afterbegin', `<li class="dns-all">${esc(L.done)}</li>`);
}
function renderActivity(items, failed) {
  const body = $('[data-act-body]'); const ds = body.dataset;
  if (failed) { body.innerHTML = `<div class="ap-state is-error"><img src="/assets/img/icons3d/bc-ic-risk-256.webp" alt="" width="84" height="84" loading="lazy"><p class="ap-state-t">${esc(ds.lError)}</p><button type="button" class="ap-btn-ghost is-sm" data-retry>${esc(ds.lRetry)}</button></div>`; $('[data-retry]', body).addEventListener('click', () => location.reload()); return; }
  if (!items.length) { body.innerHTML = `<div class="ap-state dact-state"><img src="/assets/img/icons3d/bc-empty-state.webp" alt="" width="84" height="84" loading="lazy"><p class="ap-state-t dact-empty">${esc(ds.empty)}</p><p class="ap-state-d">${esc(ds.emptyD)}</p></div>`; return; }
  body.innerHTML = `<ul class="dact-list">${items.map((e) => {
    const wd = e.type === 'withdraw', ref = String(e.type) === 'referral_reward';
    const st = STATUS[e.status] || STATUS.pending;
    const title = wd ? ds.lWithdraw : ref ? ds.lReferral : (e.exchange && e.exchange.name) || ds.lCashback;
    const ic = wd || ref
      ? `<span class="dact-ic ${wd ? 'is-wd' : 'is-ref'}"><img src="/assets/img/icons3d/${wd ? 'bc-ic-daily-payout-256' : 'bc-ic-community-256'}.webp" alt="" width="36" height="36" decoding="async"></span>`
      : logoTile(title, e.exchange && e.exchange.logo);
    return `<li class="dact-row">${ic}<div class="dact-mid"><p class="dact-t">${esc(title)}</p><p class="dact-d">${esc(activityDate(e.created_at, lang, ds.lToday, ds.lYesterday))}</p></div><div class="dact-r"><p class="dact-amt ${wd ? 'is-wd' : 'is-in'}">${wd ? '−' : '+'}$${money(Math.abs(parseFloat(e.amount) || 0))}</p><p class="dact-st ${st[1]}" data-status="${esc(e.status)}">${esc(ds['st' + st[0][0].toUpperCase() + st[0].slice(1)])}</p></div></li>`;
  }).join('')}</ul>`;
}

// ------------------------------------------------------------------------------------------- For You (APP-79)
function initCarousel() {
  const car = $('[data-carousel]'); const slides = $$('[data-slide]', car); const dots = $$('[data-dot]', car);
  let i = 0, timer = 0, paused = false;
  const go = (n) => {
    i = (n + slides.length) % slides.length;
    slides.forEach((s, k) => { s.classList.toggle('is-on', k === i); s.setAttribute('aria-hidden', String(k !== i)); s.tabIndex = k === i ? 0 : -1; });
    dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
  };
  const play = () => { clearInterval(timer); timer = setInterval(() => { if (!paused && !D.hidden) go(i + 1); }, 5000); };
  dots.forEach((d) => d.addEventListener('click', () => { go(+d.dataset.dot); play(); }));
  car.addEventListener('mouseenter', () => { paused = true; }); car.addEventListener('mouseleave', () => { paused = false; });
  let x0 = null, dragged = false;
  car.addEventListener('pointerdown', (e) => { x0 = e.clientX; dragged = false; });
  car.addEventListener('pointerup', (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) { dragged = true; go(i + (dx < 0 ? 1 : -1)); play(); } });
  car.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); dragged = false; } }, true);
  play();
}
const safeHtml = (html) => {
  const tpl = D.createElement('template'); tpl.innerHTML = String(html || '');
  const ok = new Set(['P', 'B', 'STRONG', 'I', 'EM', 'U', 'BR', 'UL', 'OL', 'LI', 'A', 'H2', 'H3', 'H4', 'SPAN', 'IMG', 'BLOCKQUOTE']);
  const walk = (n) => { for (const c of Array.from(n.children)) { if (!ok.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; } for (const a of Array.from(c.attributes)) { const nm = a.name.toLowerCase(); if (!['href', 'src', 'alt', 'title'].includes(nm) || /^\s*javascript:/i.test(a.value)) c.removeAttribute(a.name); } if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); } walk(c); } };
  walk(tpl.content); return tpl.innerHTML;
};
function campaignView(c) {
  const vi = lang === 'vi';
  return { title: vi && c.title_vi ? c.title_vi : c.title, content: vi && c.content_vi ? c.content_vi : c.content || '', thumb: fmt.assetUrl(vi && c.thumbnail_vi ? c.thumbnail_vi : c.thumbnail) || '/assets/img/icons3d/bc-cover-plate.webp' };
}
const dm = (d) => new Date(d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit' });
function renderCampaigns(list) {
  const box = $('[data-camps]');
  if (!list.length) { box.innerHTML = `<p class="dfy-none">${esc(box.dataset.empty)}</p>`; return; }
  box.innerHTML = `<ul class="dfy-list">${list.slice(0, 4).map((c, i) => { const v = campaignView(c); return `<li><button type="button" class="dfy-item" data-camp="${i}"><span class="dfy-th"><img src="${esc(v.thumb)}" alt="" loading="${i < 2 ? 'eager' : 'lazy'}"></span><span class="dfy-m"><span class="dfy-t">${esc(v.title)}</span><span class="dfy-d"><svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>${esc(dm(c.start_date))} - ${esc(dm(c.end_date))}</span></span></button></li>`; }).join('')}</ul>`;
  $$('[data-camp]', box).forEach((b) => b.addEventListener('click', () => {
    const c = list[+b.dataset.camp]; const v = campaignView(c);
    const { scrim, close } = openModal($('[data-camp-dialog]'));
    $('[data-c-thumb]', scrim).src = v.thumb; $('[data-c-title]', scrim).textContent = v.title;
    $('[data-c-start]', scrim).textContent = new Date(c.start_date).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
    $('[data-c-end]', scrim).textContent = new Date(c.end_date).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
    $('[data-c-content]', scrim).innerHTML = safeHtml(v.content);
    const cta = $('[data-c-cta]', scrim); const link = c.link_to_post || '';
    const internal = /^\/(vi\/)?app\//.test(link);
    cta.textContent = /^https?:\/\//i.test(link) || internal ? cta.dataset.lJoin : cta.dataset.lClose;
    $('[data-camp-close]', scrim).addEventListener('click', close);
    cta.addEventListener('click', () => {
      if (internal) { location.assign(appHref(link.replace(/^\/(vi\/)?app/, ''))); return; }
      if (/^https?:\/\//i.test(link)) W.open(link, '_blank', 'noopener');
      close();
    });
  }));
}

// ------------------------------------------------------------------------------------------- Telegram prompt + verify banner (APP-80/81)
function maybeTelegramPrompt(u) {
  if (u.telegram_id) return;
  const snooze = Number(ls.get('tg_link_prompt_snooze_until') || 0);
  if (snooze > Date.now()) return;
  if (W.__bctNoTgPrompt || new URLSearchParams(location.search).has('notg')) return;
  // BackComTrader: prompt only while our bot is configured (GET /api/user/telegram -> configured), so nobody is sent to a
  // bot that does not exist yet. Same 3-day snooze as the source (TG-21/TG-22).
  if (isDemo()) { openTgPrompt(); return; }
  api.get('/api/user/telegram').then((r) => { if (r.ok && r.data && r.data.configured && !r.data.linked) openTgPrompt(); });
}
function openTgPrompt() {
  setTimeout(() => {
    const template = $('[data-tg-dialog]');
    if (!template || $('[data-drawer-scrim]:not([hidden]), .ap-modal-scrim')) return;
    const { scrim, close } = openModal(template);
    $('[data-tg-close]', scrim).addEventListener('click', close);
    $('[data-tg-later]', scrim).addEventListener('click', () => { ls.set('tg_link_prompt_snooze_until', String(Date.now() + 259200000)); close(); });
  }, 1200);
}
function verifyBanner(u) {
  if (u.email_verified_at !== null || u.telegram_id) return;
  const ban = $('[data-verify-banner]'); ban.hidden = false;
  const btn = $('[data-verify-resend]', ban); const key = 'email_verification_countdown_' + u.email;
  let tm = 0;
  const tick = () => {
    const until = Number(ls.get(key) || 0), s = Math.ceil((until - Date.now()) / 1000);
    if (s > 0) { btn.disabled = true; btn.textContent = btn.dataset.lIn.replace('{s}', s); tm = setTimeout(tick, 1000); } else { btn.disabled = false; btn.textContent = btn.dataset.lResend; }
  };
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = btn.dataset.lSending;
    const r = await auth.resendVerification(u.email);
    toast(r.ok ? btn.dataset.lOk : btn.dataset.lErr, { type: r.ok ? 'ok' : 'error' });
    if (r.ok) ls.set(key, String(Date.now() + 60000));
    clearTimeout(tm); tick();
  });
  $('[data-verify-dismiss]', ban).addEventListener('click', () => { ban.hidden = true; });
  tick();
}

// ------------------------------------------------------------------------------------------- boot
initCarousel();
bindCodeCopy();
ready.then(async (u) => {
  if (!u) return;
  renderWelcome(u);
  // Source (APP-69/81): the page re-reads GET /user/profile for email_verified_at when the user has no telegram_id; the
  // layout's user can be older than this answer, so the banner can show even though the layout gate let the user in.
  if (!u.telegram_id) api.get('/api/user/profile').then((r) => { const p = r.ok && r.data ? r.data.user || r.data : null; verifyBanner(p ? { ...u, email_verified_at: p.email_verified_at === undefined ? u.email_verified_at : p.email_verified_at, email: p.email || u.email } : u); });
  maybeTelegramPrompt(u);
  loadChart('6m');
  // The overview and connected accounts use independent reads. Start them together after authentication.
  const [sumR, statR, [fR, cR]] = await Promise.all([
    api.get('/api/user/transactions/summary'), api.get('/api/user/dashboard/stats'),
    Promise.allSettled([api.get('/api/user/user-forex-exchanges'), cryptoOn() ? api.get('/api/user/user-exchanges') : Promise.resolve(null)]),
  ]);
  if (!sumR.ok || !statR.ok) toast(t('dashboard:toast.loading_error'), { type: 'error' });
  const summary = sumR.ok && sumR.data ? sumR.data.summary : null;
  const txs = sumR.ok && sumR.data && sumR.data.transactions ? sumR.data.transactions.data || [] : [];
  const stats = statR.ok ? statR.data : null;
  const forex = fR.status === 'fulfilled' && fR.value.ok && Array.isArray(fR.value.data) ? fR.value.data : [];
  const crypto = cR.status === 'fulfilled' && cR.value && cR.value.ok && cR.value.data ? (cR.value.data.data || cR.value.data || []) : [];
  const k = kpis(summary, stats, forex, crypto);
  renderBalance(k);
  const linked = brokerRows(forex).filter((r) => r.status === 'verified').length;
  setKpi('earned', null, k.pending > 0 ? t('dashboard:home.kpi.pending', { amount: '$' + money(k.pending) }) : t('dashboard:home.kpi.earned_hint'), k.earned);
  setKpi('forex', null, t('dashboard:home.kpi.forex_hint'), k.forexRebate);
  setKpi('lots', money(k.lots), t('app:kpi_lots_hint'));
  setKpi('accounts', String(k.activeCrypto + k.activeForex), t('app:kpi_accounts_hint', { n: linked }));
  renderActivity(txs.slice(0, 7), !sumR.ok);
  renderBrokers(forex);
  renderSteps(u, forex);
  const camp = await api.get('/api/campaigns');
  const list = camp.ok && camp.data && Array.isArray(camp.data.campaigns) ? camp.data.campaigns : [];
  renderCampaigns(list.filter((c) => c.tag === 'Backcom' || c.exchange_name === 'Backcom').sort((a, b) => new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date)));
  D.documentElement.setAttribute('data-dash-ready', '1');
  W.dispatchEvent(new CustomEvent('dash:ready', { detail: { kpis: k, demo: isDemo() } }));
});
