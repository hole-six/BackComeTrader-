// BackComTrader app — Transaction History (/app/rebates/transactions, source /dashboard/transactions). OWNER: app builder 3.
// Ledger APP-15, APP-95…APP-100; vectors "transactions" (normaliser Um, kind group JC, network label w, period label,
// CSV export L, day-group net, range filter). Also exports the tx row/icon/status helpers used by the withdraw page.
import { ROOT, PAGE, LANG, LOCALE, esc, t, appHref, $, $$, get, icon, kpi, countUp, emptyState, searchBox, tabs, toast, modal, exLogo, storageUrl, CZ, copyText, whenReady } from './rebates.js';

const X = (k, v) => t(k, v, 'dashboard/transactions');
const KINDS = ['cashback', 'withdraw', 'referral_reward', 'bonus', 'weekly_bonus', 'deposit'];
/** Transaction normaliser Um() (APP-96, APP-V149..V152). */
export function txNormalize(e) {
  let m = e.detail; if (typeof m === 'string') { try { m = JSON.parse(m); } catch { m = null; } }
  const g = String(e.type || '').toLowerCase(); const kind = KINDS.includes(g) ? g : g === 'referral' ? 'referral_reward' : 'other';
  const status = ['completed', 'approved', 'pending', 'rejected'].includes(e.status) ? e.status : 'pending';
  const p = e.note ? e.note.match(/(\d{4}-\d{2}-\d{2}).*?~.*?(\d{4}-\d{2}-\d{2})/) : null;
  return { id: String(e.id), code: String(e.transaction_id || e.id), kind, amount: Math.abs(parseFloat(e.amount) || 0), outgoing: kind === 'withdraw', status, createdAt: new Date(e.created_at), updatedAt: e.updated_at ? new Date(e.updated_at) : null, source: e.exchange?.name ?? null, sourceLogo: e.exchange?.logo ?? null, uid: e.user_exchange?.uuid ?? null, period: p ? { from: p[1], to: p[2] } : null, network: e.whitelist_address?.network ?? m?.network ?? null, address: e.whitelist_address?.address ?? m?.address ?? null, txid: e.onchain_transaction_id || null, note: e.note || null, reason: m && typeof m === 'object' ? m.reason ?? null : null };
}
/** Kind group JC() (APP-V153..V157). */
export const txGroup = (k) => (k === 'cashback' ? 'cashback' : k === 'withdraw' ? 'withdraw' : 'reward');
const NET = { tron: 'TRC20', bsc: 'BEP20', solana: 'Solana', aptos: 'Aptos', eth: 'ERC20', erc20: 'ERC20' };
const EXN = { binance: 'Binance', bybit: 'Bybit', okx: 'OKX', mexc: 'MEXC', bingx: 'BingX', bitget: 'Bitget', kucoin: 'KuCoin' };
/** Network label w() (APP-V158..V164). */
export function networkLabel(e) { if (!e) return null; const x = e.toLowerCase(); if (NET[x]) return NET[x]; const n = /^(?:internal_transfer_(\w+)|(\w+)_internal_transfer)$/.exec(x); if (n) { const k = n[1] || n[2]; return `${EXN[k] ?? k.toUpperCase()} UID`; } return e; }
const C = (e, l, y) => { const [r, s, a] = e.split('-'); const i = l === 'vi' ? `${a}/${s}` : `${s}/${a}`; return y ? `${i}/${r}` : i; };
/** Period label parts for v2.period (APP-V165..V167). */
export const periodParts = (from, to, lang = LANG) => { const same = from.slice(0, 4) === to.slice(0, 4); return { from: C(from, lang, !same), to: C(to, lang, true) }; };
const periodText = (tx) => (tx.period ? X('v2.period', periodParts(tx.period.from, tx.period.to)) : null);
/** CSV (APP-99, APP-V168/V169). */
export const CSV_HEADER = 'date,transaction_id,type,status,amount_usd,source,uid,period_from,period_to,network,address,txid';
const cell = (e) => `"${String(e ?? '').replace(/"/g, '""')}"`;
export const csvRow = (e) => [e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt, e.code, e.kind, e.status, (e.outgoing ? -e.amount : e.amount).toFixed(2), e.source, e.uid, e.period?.from, e.period?.to, e.network, e.address, e.txid].map(cell).join(',');
export const csvFilename = (d = new Date()) => `backcomtrader-transactions-${d.toISOString().slice(0, 10)}.csv`;
export function exportCsv(list) {
  const blob = new Blob([`﻿${[CSV_HEADER, ...list.map(csvRow)].join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = csvFilename(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(X('v2.csv_done'));
}
/** Day net (rejected excluded, withdraw negative) (APP-V170). */
export const dayNet = (items) => items.reduce((n, x) => (x.status !== 'rejected' ? n + (x.outgoing ? -x.amount : x.amount) : n), 0);
/** Range filter start (local time) (APP-V171..V175). */
export function rangeStart(range, nowMs = Date.now()) { if (range === 'all') return 0; const d = new Date(nowMs); range === 'last7' ? d.setDate(d.getDate() - 7) : range === 'last30' ? d.setDate(d.getDate() - 30) : range === 'last90' ? d.setDate(d.getDate() - 90) : d.setFullYear(d.getFullYear() - 1); return d.getTime(); }
/** Explorer link for on-chain proof (detail modal). */
export function explorer(network, txid) {
  if (!network || !txid) return null; const n = network.toUpperCase();
  return n.includes('TRC') || n.includes('TRON') ? `https://tronscan.org/#/transaction/${txid}` : n.includes('BEP') || n.includes('BSC') ? `https://bscscan.com/tx/${txid}` : n.includes('ERC') || n.includes('ETH') ? `https://etherscan.io/tx/${txid}` : n.includes('ARB') ? `https://arbiscan.io/tx/${txid}` : n.includes('POLYGON') || n.includes('MATIC') ? `https://polygonscan.com/tx/${txid}` : n.includes('SOL') ? `https://solscan.io/tx/${txid}` : n.includes('TON') ? `https://tonviewer.com/transaction/${txid}` : n.includes('APT') ? `https://explorer.aptoslabs.com/txn/${txid}` : null;
}
// Muse 3D icons replace the source's /images/tx/*.png renders (docs/brand/muse/MAPPING.md).
const TXI = { withdraw: 'bc-ic-payout', deposit: 'bc-ic-coins', referral_reward: 'bc-ic-referral', bonus: 'bc-ic-promo', weekly_bonus: 'bc-ic-promo', other: 'bc-ic-rebate' };
const plate = (src, size) => `<span class="m-txplate" style="width:${size}px;height:${size}px"><img src="/assets/img/icons3d/${src}-256.webp" alt="" width="${size}" height="${size}" loading="lazy" decoding="async"></span>`;
export function txIcon(tx, size = 38) { const i = tx.kind === 'cashback' ? (tx.source ? null : 'bc-ic-rebate') : TXI[tx.kind] ?? 'bc-ic-rebate'; return i ? plate(i, size) : exLogo(storageUrl(tx.sourceLogo), tx.source ?? '', size); }
export const txStatus = (s, cls = '') => `<span class="m-txst m-txst--${s} ${cls}"><span class="m-txst__dot"></span>${esc(X(`v2.status.${s}`))}</span>`;
const title = (tx) => (tx.kind === 'cashback' ? tx.source || X('v2.types.cashback') : X(`v2.types.${tx.kind}`));
const amountTxt = (tx) => `${tx.outgoing ? '−' : '+'}$${CZ(tx.amount)}`;
function row(tx) {
  const time = tx.createdAt.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
  const sub = [tx.kind === 'cashback' ? X('v2.types.cashback') : null, tx.uid ? `UID ${tx.uid}` : null, periodText(tx), tx.kind === 'withdraw' && tx.network ? networkLabel(tx.network) : null, time].filter(Boolean).join(' · ');
  return `<li><button type="button" class="m-txrow" data-tx="${esc(tx.id)}">${txIcon(tx)}<div class="m-txrow__m"><p class="m-txrow__t">${esc(title(tx))}</p><p class="m-txrow__s">${esc(sub)}</p></div><div class="m-txrow__r"><p class="m-txamt${tx.status === 'rejected' ? ' is-rej' : tx.outgoing ? ' is-out' : ''}">${amountTxt(tx)}</p>${txStatus(tx.status, 'm-mt05')}</div></button></li>`;
}
/** Detail sheet (QZ). */
export function openTx(tx) {
  const l = (d) => (d ? d.toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short', hour12: false }) : '-');
  const copy = (v) => `<button type="button" class="m-copyv" data-copyv="${esc(v)}"><span>${esc(v)}</span>${icon('copy', 'm-ic m-ic--35')}</button>`;
  const ex = explorer(tx.network, tx.txid);
  const rows = [[X('v2.detail.id'), copy(tx.code)], [X('v2.detail.type'), esc(X(`v2.types.${tx.kind}`))], [X('v2.detail.status'), txStatus(tx.status)], tx.source ? [X('v2.detail.source'), esc(tx.source)] : null, tx.uid ? [X('v2.detail.uid'), copy(tx.uid)] : null, tx.period ? [X('v2.detail.period'), `${esc(C(tx.period.from, LANG, true))} → ${esc(C(tx.period.to, LANG, true))}`] : null, tx.network ? [X('v2.detail.network'), esc(networkLabel(tx.network))] : null, tx.address ? [X('v2.detail.address'), copy(tx.address)] : null, tx.txid ? [X('v2.detail.txid'), `<div class="m-stack1">${copy(tx.txid)}${ex ? `<a href="${esc(ex)}" target="_blank" rel="noopener noreferrer" class="m-explorer">${esc(X('v2.detail.explorer'))}${icon('ext', 'm-ic m-ic--35')}</a>` : ''}</div>`] : null, [X('v2.detail.created'), esc(l(tx.createdAt))], tx.updatedAt && tx.updatedAt.getTime() !== tx.createdAt.getTime() ? [X('v2.detail.updated'), esc(l(tx.updatedAt))] : null, tx.note && !tx.period ? [X('v2.detail.note'), `<span class="m-pre">${esc(tx.note)}</span>`] : null].filter(Boolean);
  const proof = tx.kind === 'withdraw' && ['approved', 'completed'].includes(tx.status) ? `<div class="m-proof">${icon('shield', 'm-ic m-ic--5 is-accent')}<div><p class="m-proof__t">${esc(X('v2.detail.txid'))}</p><p class="m-proof__d">${tx.txid ? (ex ? `<a href="${esc(ex)}" target="_blank" rel="noopener noreferrer" class="m-explorer">${esc(X('v2.detail.explorer'))}${icon('ext', 'm-ic m-ic--35')}</a>` : esc(tx.txid)) : '—'}</p></div></div>` : '';
  const m = modal(`<button type="button" class="m-sheetx" data-close aria-label="${esc(t('common:close'))}">${icon('x', 'm-ic m-ic--4')}</button><h2 class="m-sr">${esc(X('v2.detail.title'))}</h2><div class="m-txd"><div class="m-txd__head"><div class="m-txd__ic">${txIcon(tx, 52)}</div><p class="m-txd__ttl">${esc(title(tx))}</p><p class="m-txd__amt${tx.status === 'rejected' ? ' is-rej' : tx.outgoing ? ' is-out' : ''}">${amountTxt(tx)}</p><div class="m-txd__st">${txStatus(tx.status)}</div></div>${proof}${tx.status === 'rejected' ? `<div class="m-txd__rej"><p>${esc(X('v2.detail.reason'))}</p><p>${esc(tx.reason || '-')}</p></div>` : ''}<dl class="m-txd__dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`, { side: 'right', label: X('v2.detail.title'), cls: 'm-sheet' });
  m.el.addEventListener('click', async (e) => { const b = e.target.closest('[data-copyv]'); if (b && await copyText(b.dataset.copyv)) { toast(X('v2.detail.copied')); const s = b.querySelector('svg'); s.outerHTML = icon('check', 'm-ic m-ic--35 is-accent'); setTimeout(() => { const n = b.querySelector('svg'); if (n) n.outerHTML = icon('copy', 'm-ic m-ic--35'); }, 1500); } });
}
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

async function historyPage() {
  if (new URLSearchParams(location.search).get('showPayoutModal')) { location.replace(appHref('/rebates/withdraw')); return; }
  const body = $('[data-m-body]', ROOT);
  const st = { loading: true, refreshing: false, rows: [], summary: null, tab: 'all', status: 'all', range: 'all', source: 'all', q: '', visible: 40 };
  const load = async (refresh) => {
    refresh ? (st.refreshing = true) : (st.loading = true); render();
    try {
      const s = []; let sum = null;
      for (let e = 1; e <= 25; e++) {
        const o = await get('/user/transactions/summary', { page: e, per_page: 200 });
        if (!o.success || !o.data) { if (e === 1) throw new Error('load'); break; }
        if (e === 1) sum = o.data.summary ?? null;
        const d = o.data.transactions?.data ?? []; s.push(...d.map(txNormalize));
        const c = Number(o.data.transactions?.pagination?.total_pages || 1); if (e >= c || d.length < 200) break;
      }
      s.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()); st.rows = s; st.summary = sum; if (refresh) toast(X('toast.refresh_success'));
    } catch { toast(X('toast.loading_error'), 'error'); }
    st.loading = false; st.refreshing = false; render();
  };
  const filtered = () => {
    const from = rangeStart(st.range), q = st.q.trim().toLowerCase();
    return st.rows.filter((a) => (st.tab === 'all' || txGroup(a.kind) === st.tab) && (st.status === 'all' || a.status === st.status) && (st.source === 'all' || a.source === st.source) && a.createdAt.getTime() >= from && (!q || [a.code, a.source, a.uid, a.address, a.txid, a.amount.toFixed(2)].some((v) => v && String(v).toLowerCase().includes(q))));
  };
  const dayLabel = (d) => { const n = new Date(), y = new Date(); y.setDate(n.getDate() - 1); return dayKey(d) === dayKey(n) ? X('v2.today') : dayKey(d) === dayKey(y) ? X('v2.yesterday') : d.toLocaleDateString(LOCALE, { weekday: 'short', day: '2-digit', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  const sel = (name, value, opts, label, cls = '') => `<select class="m-select m-txsel ${cls}" name="${name}" aria-label="${esc(label)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  function render() {
    const S = st.summary, bal = parseFloat(S?.balance?.current || '0') || 0;
    const sources = Array.from(new Set(st.rows.map((e) => e.source).filter(Boolean))).sort();
    const counts = { all: st.rows.length, cashback: st.rows.filter((e) => txGroup(e.kind) === 'cashback').length, withdraw: st.rows.filter((e) => txGroup(e.kind) === 'withdraw').length, reward: st.rows.filter((e) => txGroup(e.kind) === 'reward').length };
    const list = filtered(); const active = st.tab !== 'all' || st.status !== 'all' || st.source !== 'all' || st.range !== 'all' || !!st.q;
    let h = `<div class="m-head m-txhead"><div class="m-head__main"><div class="m-head__row"><h1 class="m-h1">${esc(X('v2.title'))}</h1>${st.loading ? '' : `<span class="m-count">${st.rows.length}</span>`}</div><p class="m-sub">${esc(X('v2.subtitle'))}</p></div><div class="m-head__actions"><button type="button" class="m-btn m-btn--ghost" data-export ${st.loading || !list.length ? 'disabled' : ''}>${icon('download', 'm-ic m-ic--4')}${esc(X('v2.export'))}</button><button type="button" class="m-btn m-btn--ghost m-btn--icon" data-refresh aria-label="${esc(X('v2.refresh'))}" title="${esc(X('v2.refresh'))}" ${st.loading || st.refreshing ? 'disabled' : ''}>${icon('refresh', `m-ic m-ic--4${st.refreshing ? ' m-spin' : ''}`)}</button><a href="${appHref('/rebates/withdraw')}" class="m-btn m-btn--star">${icon('arrowUpR', 'm-ic m-ic--4')}${esc(X('v2.withdraw'))}</a></div></div>`;
    h += `<div class="m-kpis">${kpi({ icon: 'money', accent: true, label: X('v2.kpi.earned'), loading: st.loading, value: `$${CZ(S?.balance?.total_earned || 0)}`, count: Number(S?.balance?.total_earned || 0), format: 'money', hint: X('v2.kpi.earned_hint') })}${kpi({ icon: 'wallet', label: X('v2.kpi.available'), loading: st.loading, value: `$${CZ(bal)}`, count: bal, format: 'money', hint: X('v2.kpi.available_hint') })}${kpi({ icon: 'coinsSwap', label: X('v2.kpi.withdrawn'), loading: st.loading, value: `$${CZ(S?.withdraw?.completed || 0)}`, count: Number(S?.withdraw?.completed || 0), format: 'money', hint: X('v2.kpi.withdrawn_hint') })}${kpi({ icon: 'clock', label: X('v2.kpi.pending'), loading: st.loading, value: `$${CZ(S?.withdraw?.pending || 0)}`, count: Number(S?.withdraw?.pending || 0), format: 'money', hint: X('v2.kpi.pending_hint') })}</div>`;
    h += `<div class="m-tabsbar m-txbar">${tabs(['all', 'cashback', 'withdraw', 'reward'].map((k) => [k, X(`v2.tabs.${k}`), st.loading ? null : counts[k]]), st.tab, 'kind')}<div class="m-txfilters"><div class="m-txfilters__q">${searchBox(st.q, X('v2.search'))}</div>${sel('status', st.status, [['all', X('v2.status_all')], ...['completed', 'approved', 'pending', 'rejected'].map((k) => [k, X(`v2.status.${k}`)])], X('v2.status_all'))}${sel('range', st.range, ['all', 'last7', 'last30', 'last90', 'lastYear'].map((k) => [k, X(`v2.range.${k}`)]), X('v2.range.all'))}${sources.length > 1 ? sel('source', st.source, [['all', X('v2.exchange_all')], ...sources.map((s) => [s, s])], X('v2.exchange_all'), 'm-txsel--wide') : ''}</div></div>`;
    if (st.loading) h += `<div class="m-txsk">${Array.from({ length: 6 }, () => '<div class="m-sk" style="height:56px;border-radius:12px"></div>').join('')}</div>`;
    else if (!st.rows.length) h += emptyState({ ic: 'clock', title: X('v2.empty_title'), desc: X('v2.empty_desc') });
    else if (!list.length) h += emptyState({ ic: 'clock', title: X('v2.no_results'), action: active ? `<button type="button" class="m-btn m-btn--ghost" data-clearall>${esc(X('v2.clear'))}</button>` : '' });
    else {
      const groups = []; for (const x of list.slice(0, st.visible)) { const k = dayKey(x.createdAt); let g = groups[groups.length - 1]; if (!g || g.key !== k) { g = { key: k, date: x.createdAt, items: [], net: 0 }; groups.push(g); } g.items.push(x); if (x.status !== 'rejected') g.net += x.outgoing ? -x.amount : x.amount; }
      h += `<div class="m-txwrap"><div class="m-txlist">${groups.map((g) => `<section class="m-txday"><header class="m-txday__h"><h2>${esc(dayLabel(g.date))}</h2><span class="${g.net >= 0 ? 'is-pos' : ''}"><span class="m-txday__k">${esc(X('v2.net'))}</span>${g.net >= 0 ? '+' : '−'}$${CZ(Math.abs(g.net))}</span></header><ul>${g.items.map(row).join('')}</ul></section>`).join('')}</div><div class="m-txmore"><p>${esc(X('v2.showing', { shown: Math.min(st.visible, list.length), total: list.length }))}</p>${st.visible < list.length ? `<button type="button" class="m-btn m-btn--ghost" data-more>${esc(X('v2.load_more'))}</button>` : ''}</div></div>`;
    }
    const f = document.activeElement?.name === 'q' ? document.activeElement.selectionStart : null;
    body.innerHTML = h; countUp(body);
    if (f != null) { const i = $('input[name=q]', body); if (i) { i.focus(); i.setSelectionRange(f, f); } }
  }
  body.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tabs="kind"] [data-tab]'); if (tb) { st.tab = tb.dataset.tab; st.visible = 40; render(); return; }
    if (e.target.closest('[data-export]')) { exportCsv(filtered()); return; }
    if (e.target.closest('[data-refresh]')) { load(true); return; }
    if (e.target.closest('[data-more]')) { st.visible += 40; render(); return; }
    if (e.target.closest('[data-clear]')) { st.q = ''; st.visible = 40; render(); return; }
    if (e.target.closest('[data-clearall]')) { Object.assign(st, { tab: 'all', status: 'all', source: 'all', range: 'all', q: '', visible: 40 }); render(); return; }
    const r = e.target.closest('[data-tx]'); if (r) { const tx = st.rows.find((x) => x.id === r.dataset.tx); if (tx) openTx(tx); }
  });
  body.addEventListener('input', (e) => { if (e.target.name === 'q') { st.q = e.target.value; st.visible = 40; render(); } });
  body.addEventListener('change', (e) => { const n = e.target.name; if (['status', 'range', 'source'].includes(n)) { st[n] = e.target.value; st.visible = 40; render(); } });
  render(); load();
}
if (PAGE === 'transactions') whenReady().then(historyPage);
void $$;
