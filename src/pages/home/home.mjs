// T1 — Homepage /vi and /en. Data: src/data/{lang}/static/home.json (extracted from backcom.io SSR + RSC props).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { OWNER_VIDEOS } from '../../config/brand.mjs';
import { join } from 'node:path';
import { esc, img, localizeHtml, data, meta, PAGES, ico, wh, partnerCounts, brokersFromData, BRAND, brandHtml, brandText, brandMark, brandDeep,
  isSupported, isHiddenHref, venueOf, kindSupported, hiddenVenue, supportedNames, joinNames } from './_shared.mjs';
import { applySeo, financialService, faqPage } from '../../lib/seo.mjs';
import { HERO_V2 } from './home-v2.mjs'; // home v2 identity pass (hero copy; docs/research/home-v2/NOTES.md)
import { homeV3Body } from './home-v3.mjs'; // layout v3 composition (docs/brand/LAYOUT-V3.md)

const fmtInt = (n, lang) => '$' + Math.round(n).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 });

// ---------- exchange picker (port of ExchangeSection / CodeChip from chunk 2mxgsw9uqsdo_ module 19125) ----------
const TX = {
  vi: { fresh: 'Chưa có tài khoản', have: 'Đã có tài khoản', steps: 'Hướng Dẫn Nhanh', maxLabel: 'Hoàn tối đa', platformsLabel: 'Nền tảng', guide: 'Xem hướng dẫn chi tiết', signUp: 'Đăng Ký', orCode: 'Hoặc nhập mã giới thiệu khi đăng ký:', ibCode: 'Mã đối tác (IB) của Backcom.io:', ofFees: 'phí giao dịch', ofIb: 'hoa hồng IB', pay: 'Chu kỳ trả', to: 'Nhận vào', noGuide: 'Xem các bước chi tiết ở trang sàn bên dưới.', pickLink: 'Chọn loại link:', openNewCta: 'Xem Các Bước Mở Tài Khoản', priority: 'Đối Tác Ưu Tiên',
    lp: { title: (n) => `Chọn Link Backcom ${n}`, sub: (n, c) => `${n} có ${c} loại link với spread khác nhau — chọn loại phù hợp với chiến lược giao dịch của bạn.`, head: { kind: 'Loại Link', spread: 'Spread', code: 'Mã', rebate: 'Hoàn Phí' }, go: 'Đăng Ký', best: 'Hoàn cao nhất', note: 'Mức hoàn tính trên vàng (XAUUSD).', close: 'Đóng' },
    vid: { btn: 'Video hướng dẫn', close: 'Đóng' },
    why: { btn: 'Vì sao cần Backcom App?', title: 'Vì Sao Hoàn Phí Qua Backcom App?', items: [['Nhận đủ phần hoàn', 'Nhiều sàn không cho hoàn toàn bộ trực tiếp về tài khoản giao dịch của bạn. Backcom.io nhận hoa hồng từ sàn rồi hoàn lại cho bạn qua Backcom App.'], ['Theo dõi hoàn phí', 'Xem rõ từng khoản hoàn phí theo sàn và theo ngày, minh bạch mọi lúc.'], ['Theo dõi volume giao dịch', 'Theo dõi khối lượng giao dịch của bạn ở từng sàn ngay trong App.']], open: 'Mở Backcom App', close: 'Đóng' },
    riskMore: 'Cảnh Báo Rủi Ro', copied: 'Đã Sao Chép' },
  en: { fresh: 'No account yet', have: 'Already have an account', steps: 'Quick Guide', maxLabel: 'Max rebate', platformsLabel: 'Platforms', guide: 'Read the full guide', signUp: 'Sign Up', orCode: 'Or enter the referral code when signing up:', ibCode: 'Backcom.io partner (IB) code:', ofFees: 'of trading fees', ofIb: 'of IB commission', pay: 'Payout', to: 'Paid to', noGuide: 'See the full steps on the broker page below.', pickLink: 'Choose your link:', openNewCta: 'See How To Open An Account', priority: 'Priority Partner',
    lp: { title: (n) => `Choose Backcom Link ${n}`, sub: (n, c) => `${n} has ${c} link types with different spreads — pick the one that fits your trading style.`, head: { kind: 'Link Type', spread: 'Spread', code: 'Code', rebate: 'Rebate' }, go: 'Sign Up', best: 'Highest rebate', note: 'Rebates are quoted on gold (XAUUSD).', close: 'Close' },
    vid: { btn: 'Video guide', close: 'Close' },
    why: { btn: 'Why the Backcom App?', title: 'Why Get Rebates Through The Backcom App?', items: [['Get your full rebate', "Many brokers don't let rebates be paid in full straight to your trading account. Backcom.io receives the commission from the broker and pays it back to you through the Backcom App."], ['Track your rebates', 'See every rebate by broker and by day — transparent, anytime.'], ['Track your trading volume', 'Follow your trading volume on each broker right in the App.']], open: 'Open Backcom App', close: 'Close' },
    riskMore: 'Risk Disclaimer', copied: 'Copied' },
};
const APP = (lang) => (lang === 'vi' ? '/vi/app' : '/app'); // BackComTrader App on our own domain (docs/DECISIONS.md "Identity sweep")
const WHY_ICONS = ['M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2', 'M4 19V9m6 10V5m6 14v-7m4 7H2', 'M3 17l5-5 4 4 8-8m0 0h-5m5 0v5'];

function codeChip(code, label, ui, lang, bare = false) {
  return `<button type="button" data-md-skip data-track="copy_code" data-track-code="${esc(code)}" class="xp-code${bare ? ' xp-code--bare' : ''}" data-copy-code="${esc(code)}" data-copied="${esc(TX[lang].copied)}" data-copy-label="${esc(ui.copy)}" aria-label="${esc(`${label} ${code}`)}">${bare ? '' : `<span class="xp-code__lbl">${esc(label)}</span>`}<span class="xp-code__val">${esc(code)}</span><span class="xp-code__btn"><span class="xp-code__ic">${ico.copy()}</span><span class="xp-code__ok">${ico.check({ size: 12, sw: 2.4 })}</span><span aria-live="polite" class="xp-code__txt">${esc(ui.copy)}</span></span></button>`;
}
const logo = (c, size) => c.logo
  ? `<img src="${esc(img(c.logo.webp || c.logo.src))}" alt="${esc(c.logo.alt)}" width="${size}" height="${size}" loading="lazy" decoding="async" class="xp-logo" style="width:${size}px;height:${size}px">`
  : `<span aria-hidden="true" class="xp-logo xp-logo--empty" style="width:${size}px;height:${size}px"></span>`;
const joined = (t) => { const m = /^([\d.,]+)\s*\+\s*(.+)$/.exec(t || ''); return m ? `<span class="nw">${esc(m[1])}+</span> <span class="nw">${esc(m[2])}</span>` : esc(t); };
const step = (n, inner) => `<li class="xp-step">${n == null ? '<span aria-hidden="true" class="xp-step__dot"><span></span></span>' : `<span class="xp-step__n">${n}</span>`}<div class="xp-step__body">${inner}</div></li>`;
const note = (html, tone = 'warn', cls = '') => `<div class="xp-note xp-note--${tone} ${cls}"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg><div class="xp-html">${localizeHtml(html)}</div></div>`;

function appRow(lang, show, cardId) {
  const t = TX[lang].why;
  return `<div class="xp-app-row"><a href="${APP(lang)}" class="xp-app-btn">${BRAND.name} App ${ico.arrow({ size: 14 })}</a>${show ? `<button type="button" class="xp-why-btn" data-dialog="why-app-${cardId}"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/></svg>${esc(t.btn)}</button>` : ''}</div>`;
}
function whyDialog(lang, cardId) {
  const t = TX[lang].why;
  return `<dialog class="xp-dialog xp-dialog--sm" id="why-app-${cardId}" aria-labelledby="why-app-${cardId}-t"><div class="xp-dialog__in"><span aria-hidden="true" class="xp-glow xp-glow--dlg"></span><div class="xp-dialog__head"><h3 id="why-app-${cardId}-t">${esc(t.title)}</h3><button type="button" class="xp-x" data-close aria-label="${esc(t.close)}">${ico.close()}</button></div>
  <ul class="xp-why">${t.items.map(([a, b], i) => `<li><span aria-hidden="true" class="xp-why__ic">${ico.svg(WHY_ICONS[i], { size: 18, sw: 1.9 })}</span><span><span class="xp-why__t">${esc(a)}</span><span class="xp-why__d">${esc(b)}</span></span></li>`).join('')}</ul>
  <a href="${APP(lang)}" class="hm-btn hm-btn--cta hm-btn--block xp-dialog__cta">${esc(t.open)} ${ico.arrow()}</a></div></dialog>`;
}
function blocks(list, { first = '', lang, show, cardId }) {
  const r = first ? list.findIndex((b) => 'items' in b) : -1;
  let html = `<div class="xp-blocks">${list.map((b, i) => {
    if ('items' in b) return `<ol class="xp-steps">${b.items.map((it, o) => step(b.kind === 'ol' ? o + 1 : null, `<span class="xp-html">${localizeHtml(it)}</span>${i === r && o === 0 ? first : ''}${/Back[cC]om(?:Trader)? App/.test(it) ? appRow(lang, show, cardId) : ''}`)).join('')}</ol>`;
    if (b.kind === 'note') return note(b.html);
    return `<p class="xp-html xp-lead">${localizeHtml(b.html)}</p>`;
  }).join('')}`;
  if (first && r < 0) html += first;
  return html + '</div>';
}
function linkPicker(c, lang, ui, cardId) {
  const t = TX[lang]; const lp = t.lp; const links = c.links || [];
  return `<div class="xp-first"><button type="button" class="hm-btn hm-btn--cta hm-btn--sm" aria-haspopup="dialog" data-dialog="lp-${cardId}">${esc(t.signUp)} ${esc(c.name)} ${ico.arrow({ size: 14 })}</button>
  <dialog class="xp-dialog xp-dialog--lg" id="lp-${cardId}" aria-labelledby="lp-${cardId}-t"><div class="xp-dialog__in"><span aria-hidden="true" class="xp-glow xp-glow--dlg"></span>
  <div class="xp-dialog__head"><h3 id="lp-${cardId}-t">${esc(lp.title(c.name))}</h3><button type="button" class="xp-x" data-close aria-label="${esc(lp.close)}">${ico.close()}</button></div>
  <p class="xp-dialog__sub">${esc(lp.sub(c.name, links.length))}</p>
  <div aria-hidden="true" class="xp-lp-head"><span>${esc(lp.head.kind)}</span><span>${esc(lp.head.spread)}</span><span>${esc(lp.head.code)}</span><span class="r">${esc(lp.head.rebate)}</span><span></span></div>
  <ul class="xp-lp">${links.map((l) => `<li class="xp-lp__row${l.best ? ' is-best' : ''}"><div class="xp-lp__kind"><p>${esc(l.label)}${l.best ? `<span class="xp-lp__best">${esc(lp.best)}</span>` : ''}</p>${l.spread ? `<p class="xp-lp__sp-m">${esc(lp.head.spread)}: ${esc(l.spread)}</p>` : ''}</div>
    <p class="xp-lp__sp">${esc(l.spread ?? '—')}</p><div class="xp-lp__code">${l.code ? codeChip(l.code, lp.head.code, ui, lang, true) : '<span class="dim">—</span>'}</div>
    <p class="xp-lp__rate">${esc(l.perLot ?? '—')}</p><a href="${esc(l.url)}" target="_blank" rel="nofollow noopener" class="xp-lp__go${l.best ? ' is-best' : ''}">${esc(lp.go)} ${ico.arrow({ size: 14 })}</a></li>`).join('')}</ul>
  <p class="xp-dialog__note">${esc(lp.note)}</p></div></dialog></div>`;
}
const wordRe = (e) => /^\d+$/.test(e) ? `(?<!\\d)${e}(?!\\d)` : `(?<![A-Za-z0-9])${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`;

function havePanel(c, lang, ui, cardId, codes, show) {
  const t = TX[lang];
  const x = c.links || [];
  const p = (c.guide?.have || []).map((e) => 'items' in e ? e.items.join(' ') : e.html).join(' ');
  const u = [...new Set(x.flatMap((e) => e.ib ? [e.ib] : []))];
  const g = x.some((e) => e.code && new RegExp(wordRe(e.code)).test(p));
  const f = x.length >= 2 && u.length >= 2 && x.every((e) => e.ib);
  const b = !f && g && x.length >= 2 && x.every((e) => e.code);
  const k = (e) => (f ? e.ib : e.code) ?? '';
  const v = [...new Set(x.map(k))];
  const y = (f || b) && v.length >= 2;
  const sel = Math.max(0, x.findIndex((e) => e.best));
  const L = y && x[sel] ? k(x[sel]) : null;
  const codesHtml = (LL) => codes.length ? `<div class="xp-codes">${codes.map((e) => `<div class="xp-codes__one">${codeChip(LL && v.includes(e.code) ? LL : e.code, e.label, ui, lang)}</div>`).join('')}</div>` : '';
  if (c.guide?.openNew) return `<div class="xp-opennew"><p>${esc(c.guide.openNew)}</p><button type="button" class="xp-opennew__btn" data-tab-go="fresh">${esc(t.openNewCta)}${ico.arrow({ size: 14 })}</button></div>`;
  if (!c.guide || !c.guide.have.length) return `${codesHtml(null)}<p class="xp-noguide">${esc(t.noGuide)}</p>`;
  const replace = (list, LL) => { if (!LL) return list; const re = new RegExp(v.map(wordRe).join('|'), 'g'); const m = (s) => s.replace(re, LL); return list.map((e) => 'items' in e ? { ...e, items: e.items.map(m) } : { ...e, html: m(e.html) }); };
  const picker = y ? `<div class="xp-pick"><p>${esc(t.pickLink)}</p><div role="radiogroup" aria-label="${esc(t.pickLink)}" class="xp-pick__list">${x.map((e, i) => `<button type="button" role="radio" aria-checked="${i === sel}" data-pick="${esc(k(e))}" class="xp-pick__opt">${esc(e.label)}${e.perLot ? `<span class="xp-pick__rate">${esc(e.perLot)}</span>` : ''}</button>`).join('')}</div></div>` : '';
  // Pre-render every variant so the radio only swaps visibility (identical result to the source's re-render).
  const variants = y ? v.map((LL) => `<div data-variant="${esc(LL)}"${LL === L ? '' : ' hidden'}>${codesHtml(LL)}${blocks(replace(c.guide.have, LL), { lang, show, cardId })}</div>`).join('')
    : `${codesHtml(null)}${blocks(c.guide.have, { lang, show, cardId })}`;
  return picker + variants;
}

function exCard(c, i, { lang, ui, note: exNote, crypto }) {
  const t = TX[lang]; const id = `${crypto ? 'c' : 'f'}${i}`;
  const primary = c.cta.find((e) => e.primary); const secondary = c.cta.find((e) => !e.primary);
  const haveCodes = new Set(c.guide?.haveCodes || []);
  const codes = [c.code2 ? { code: c.code2.code, label: t.ibCode } : null, c.code ? { code: c.code.code, label: c.code.label } : null].filter((e) => e && haveCodes.has(e.code));
  const hi = c.rows.find((e) => e.hi)?.val ?? null;
  const kpis = [
    ...(crypto ? c.rows.filter((e) => e.val && e.val !== '—').map((e) => ({ k: e.label.replace(/\s*:\s*$/, ''), v: e.val })) : hi ? [{ k: t.maxLabel, v: hi.replace(/^[^$\d≈~]*?(?=[$\d≈~])/, '') }] : []),
    ...(c.facts?.payout ? [{ k: t.pay, v: c.facts.payout }] : []),
    ...(c.facts?.method ? [{ k: t.to, v: c.facts.method }] : []),
  ];
  const first = (c.links?.length ?? 0) >= 2 ? linkPicker(c, lang, ui, id)
    : `<div class="xp-first xp-first--row">${primary?.href ? `<a href="${esc(primary.href)}" target="_blank" rel="nofollow noopener" class="hm-btn hm-btn--cta hm-btn--sm">${esc(t.signUp)} ${esc(c.name)} ${ico.arrow({ size: 14 })}</a>` : ''}${c.code ? `<div class="xp-first__code"><p>${esc(t.orCode)}</p>${codeChip(c.code.code, c.code.label, ui, lang)}</div>` : ''}</div>`;
  const vids = (OWNER_VIDEOS && OWNER_VIDEOS[c.slug || c.id]) || {}; // owner 2026-12-05: old backcom.io guide videos removed; add own in brand.mjs OWNER_VIDEOS
  const vidBtn = (k) => vids[k] ? `<button type="button" class="xp-vid" data-video="${esc(vids[k].id)}" data-video-title="${esc(vids[k].title)}" data-tab-show="${k}"${k === 'fresh' ? '' : ' hidden'}>${ico.youtube(20)}${esc(t.vid.btn)}</button>` : '';
  const sub = /%/.test(c.cashback.val ?? '') ? (crypto ? t.ofFees : t.ofIb) : hi;
  const needsWhy = JSON.stringify(c.guide || {}).includes(' App') && /Back[cC]om(?:Trader)? App/.test(JSON.stringify(c.guide || {}));
  return `<article class="xp-card" data-card="${i}"${i === 0 ? '' : ' hidden'}>
  <span aria-hidden="true" class="xp-glow"></span>
  <header class="xp-card__head">${logo(c, 56)}<div class="xp-card__id"><div class="xp-card__name"><h3>${esc(c.name)}</h3>${c.priority ? `<span class="xp-priority"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8l2.1 1.5 2.6-.1.8 2.4 2.1 1.5-.8 2.5.8 2.5-2.1 1.5-.8 2.4-2.6-.1L12 18.4l-2.1-1.5-2.6.1-.8-2.4-2.1-1.5.8-2.5-.8-2.5 2.1-1.5.8-2.4 2.6.1z"/><path d="M9.2 10.6l2 2 3.6-3.6"/><path d="M8.5 17.6L7.6 21.5l4.4-1.9 4.4 1.9-.9-3.9"/></svg>${esc(t.priority)}</span>` : ''}</div>
    <p class="xp-card__meta">${c.joined ? joined(c.joined) : ''}</p></div>
    <div class="xp-card__rate"><p class="xp-card__val">${esc(c.cashback.val)}</p><p class="xp-card__valsub">${esc(sub || '')}</p></div></header>
  ${kpis.length ? `<dl class="xp-kpis" style="--n:${kpis.length}">${kpis.map((e) => `<div class="xp-kpi"><dt>${esc(e.k)}</dt><dd>${esc(e.v)}</dd></div>`).join('')}</dl>` : ''}
  ${c.facts?.platforms?.length ? `<p class="xp-plat">${esc(t.platformsLabel)}: <span>${esc(c.facts.platforms.join(' · '))}</span></p>` : ''}
  <div class="xp-guide" data-guide data-md-skip>
    <div class="xp-guide__top"><h4>${esc(t.steps)}</h4>${vidBtn('fresh')}${vidBtn('have')}</div>
    <div role="tablist" class="xp-tabs">${['fresh', 'have'].map((k) => `<button type="button" role="tab" aria-selected="${k === 'fresh'}" data-tab="${k}">${esc(k === 'fresh' ? t.fresh : t.have)}</button>`).join('')}</div>
    <div data-panel="fresh">${c.guide && c.guide.fresh.length ? blocks(c.guide.fresh, { first, lang, show: true, cardId: id }) : `<div class="xp-blocks">${first}</div>`}${c.guide?.note ? note(c.guide.note, 'soft', 'xp-note--gap') : ''}</div>
    <div data-panel="have" hidden>${havePanel(c, lang, ui, id, codes, true)}</div>
    <div class="xp-card__foot">${secondary?.href ? `<a href="${esc(secondary.href)}" class="xp-more">${esc(t.guide)} ${ico.arrow({ size: 14 })}</a>` : ''}${exNote?.html ? `<p class="xp-disc"><span>${exNote.html}</span>${exNote.more && exNote.moreText ? ` <a href="${esc(exNote.more)}">${esc(exNote.moreText)}<span class="sr-only">: ${esc(t.riskMore)}</span></a>` : ''}</p>` : ''}</div>
  </div>
  ${needsWhy ? whyDialog(lang, id) : ''}
</article>`;
}
function exGroup(g, d, lang) {
  const crypto = g.market === 'crypto';
  return `<div class="xp-grid">
  <div role="tablist" aria-orientation="vertical" class="xp-list" data-md-skip>${g.cards.map((c, i) => {
    const sub = c.rows.find((e) => e.hi)?.val ?? c.facts?.payout ?? '';
    return `<button type="button" role="tab" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-pick-card="${i}" class="xp-item"><span aria-hidden="true" class="xp-item__bar"></span>${logo(c, 32)}<span class="xp-item__txt"><span class="xp-item__name">${esc(c.name)}</span><span class="xp-item__sub">${esc(sub)}</span></span><span class="xp-item__val">${esc(c.cashback.val)}</span></button>`;
  }).join('')}</div>
  <div class="xp-cards">${g.cards.map((c, i) => exCard(c, i, { lang, ui: d.ui, note: d.ex.note, crypto })).join('')}</div>
</div>`;
}
function exchangeSection(d, lang) {
  const ex = d.ex;
  const def = (ex.groups.find((g) => g.market === (lang === 'vi' ? 'forex' : 'crypto') && g.cards.length) || ex.groups.find((g) => g.cards.length) || ex.groups[0]).market;
  const tabs = lang === 'vi' ? ex.tabs : [...ex.tabs].sort((a, b) => (a.key === 'crypto' ? -1 : +(b.key === 'crypto')));
  return `<div class="xp" data-xp>
  ${ex.tabs.length > 1 ? `<div role="tablist" aria-label="${esc(ex.title)}" class="xp-mkt" data-md-skip>${tabs.map((tb) => { const n = ex.groups.find((g) => g.market === tb.key)?.cards.length ?? 0; return `<button role="tab" type="button" aria-selected="${tb.key === def}" data-market="${tb.key}" class="xp-mkt__tab">${esc(tb.label)}${n > 0 ? `<span class="xp-mkt__n">${n}</span>` : ''}</button>`; }).join('')}</div>` : ''}
  ${ex.groups.map((g) => `<div role="tabpanel" data-market-panel="${g.market}"${g.market === def ? '' : ' hidden'} class="xp-panel">
    ${g.notice ? `<div class="xp-notice"><p>${esc(g.notice.title)}</p><div>${localizeHtml(g.notice.html)}</div></div>` : ''}
    ${g.cards.length ? exGroup(g, d, lang) : ''}</div>`).join('')}
</div>`;
}

// ---------- compare table (port of CompareRows, chunk module 30164) ----------
function compare(d, lang) {
  const cmp = d.cmp; const bad = cmp.cards.find((e) => e.kind === 'bad'); const good = cmp.cards.find((e) => e.kind !== 'bad');
  const k = lang === 'vi'
    ? { compare: 'So Sánh', kol: 'Trực Tiếp / KOL', scale: ['Trader cá nhân', 'Trader tích cực', 'Trader chuyên nghiệp'], month: 'Bạn nhận lại mỗi tháng', per: '/tháng', est: (e, t) => `Ước tính · ${e} ${t}/lot`, year: (e) => `≈ ${e} mỗi năm`, miss: (e) => `Bỏ lỡ ≈ ${e} mỗi tháng`, crit: [['Hoa Hồng', 'Hoa hồng sàn trả cho mỗi lệnh đi về đâu'], ['Phí Giao Dịch', 'Phần phí bạn đã trả có quay lại không'], ['Hoàn Lại', 'Bạn nhận lại thế nào và trong bao lâu'], ['Minh Bạch', 'Bạn có theo dõi được dòng tiền không']] }
    : { compare: 'Compare', kol: 'Direct / KOL', scale: ['Casual trader', 'Active trader', 'Pro trader'], month: 'You get back per month', per: '/mo', est: (e, t) => `Estimate · ${e} ${t}/lot`, year: (e) => `≈ ${e} per year`, miss: (e) => `Missing out on ≈ ${e} a month`, crit: [['Commission', 'Where the commission on each trade goes'], ['Your Fees', 'Whether the fees you pay come back to you'], ['Getting It Back', 'How and for how long you are paid back'], ['Transparency', 'Whether you can track the money']] };
  const j = d.calc.brokers.find((e) => e.market === 'forex' && e.perLot);
  const lotsOpts = [10, 50, 200]; const sel = 1; const N = j ? lotsOpts[sel] * j.perLot : null;
  const n = Math.max(bad.items.length, good.items.length);
  const ok = (y) => `<span class="cmp-ic${y ? ' is-ok' : ''}">${y ? ico.check() : ico.x()}</span>`;
  const arrowify = (s) => esc(s || '').replace(/\s*→\s*/g, ` ${ico.arrow({ size: 14, cls: 'cmp-arr' })} `);
  const cfg = { perLot: j?.perLot, lang, scale: k.scale, per: k.per, t: { year: k.year('{v}'), miss: k.miss('{v}'), lot: ' lot' } };
  return `<div class="cmp" data-cmp='${esc(JSON.stringify(cfg))}'>
  <div aria-hidden="true" class="cmp-cols"><span></span><span class="cmp-cols__mid"></span><span></span></div>
  <div class="cmp-row cmp-row--head">
    <div class="cmp-crit cmp-crit--head"><div><p class="cmp-title">${esc(k.compare)}</p><p class="cmp-scale" data-cmp-scale>${esc(k.scale[sel])} · ${lotsOpts[sel]} lot${esc(k.per)}</p></div>
      <div role="radiogroup" aria-label="${esc(k.month)}" class="cmp-seg" data-md-skip>${lotsOpts.map((v, i) => `<button type="button" role="radio" aria-checked="${i === sel}" tabindex="${i === sel ? 0 : -1}" title="${esc(k.scale[i])}" data-lots="${v}" data-i="${i}">${v} lot</button>`).join('')}</div></div>
    <div class="cmp-glow cmp-col-h"><p class="cmp-brand">${brandMark(20)}${BRAND.name}</p><p class="cmp-eb cmp-eb--ok">${esc(good.eyebrow)}</p></div>
    <div class="cmp-col-h"><p class="cmp-brand cmp-brand--dim">${esc(k.kol)}</p><p class="cmp-eb cmp-eb--bad">${esc(bad.eyebrow)}</p></div>
  </div>
  <ul class="cmp-list">${Array.from({ length: n }, (_, a) => `<li class="cmp-row"><div class="cmp-crit"><p class="cmp-crit__t">${esc(k.crit[a]?.[0])}</p><p class="cmp-crit__d">${esc(k.crit[a]?.[1])}</p></div>
    <div class="cmp-cell">${ok(true)}<span class="cmp-good">${arrowify(good.items[a])}</span></div><div class="cmp-cell">${ok(false)}<span class="cmp-bad">${arrowify(bad.items[a])}</span></div></li>`).join('')}
    <li class="cmp-row cmp-row--total"><div class="cmp-crit"><p class="cmp-crit__t">${esc(k.month)}</p>${j?.perLot ? `<p class="cmp-crit__d">${esc(k.est(j.name, `$${j.perLot}`))}</p>` : ''}</div>
      <div aria-live="polite" class="cmp-sum"><p class="cmp-sum__v cmp-sum__v--ok"><span data-cmp-month>${N != null ? fmtInt(N, lang) : esc(good.foot.val)}</span>${N != null ? `<span class="cmp-sum__per">${esc(k.per)}</span>` : ''}</p><p class="cmp-sum__s" data-cmp-year>${esc(N != null ? k.year(fmtInt(12 * N, lang)) : good.foot.label)}</p></div>
      <div class="cmp-sum"><p class="cmp-sum__v">${N != null ? '$0' : esc(bad.foot.val)}</p><p class="cmp-sum__s${N != null ? ' is-down' : ''}" data-cmp-miss>${esc(N != null ? k.miss(fmtInt(N, lang)) : bad.foot.label)}</p></div></li>
    ${good.btn ? `<li class="cmp-row cmp-row--cta" data-md-skip><span class="cmp-sp"></span><div class="cmp-ctacell"><a href="${esc(d.cmpCtaHref || '#san')}" class="hm-btn hm-btn--cta hm-btn--block hm-btn--h44">${esc(good.btn.text)} ${ico.arrow()}</a></div><span class="cmp-sp"></span></li>` : ''}
  </ul>
</div>`;
}

// ---------- blog: latest posts. Prefer T5a data (src/data/{lang}/posts) when present, else source snapshot ----------
function latestPosts(ctx, lang, snapshot) {
  const dir = join(ctx.root, 'src/data', lang, 'posts');
  if (existsSync(dir)) {
    try {
      const posts = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
        .filter((p) => p.published && p.title && p.url).sort((a, b) => (b.published + (b.updated || '')).localeCompare(a.published + (a.updated || '')));
      // keep the source's order when every snapshot post exists locally (same slugs), else use the 9 newest
      const bySlug = new Map(posts.map((p) => [p.url, p]));
      if (snapshot.every((s) => bySlug.has(s.href))) return snapshot.map((s) => ({ ...s, img: bySlug.get(s.href).cover || img(s.img) }));
      if (posts.length >= 9) {
        return posts.slice(0, 9).map((p) => ({ href: p.url, img: p.cover, cat: p.category, date: p.published.split('-').reverse().join('/'), title: p.title, desc: p.description }));
      }
    } catch { /* fall back */ }
  }
  return snapshot.map((s) => ({ ...s, img: img(s.img) }));
}

// Home only features articles that are not about a hidden broker / exchange (docs/DECISIONS.md "Supported brokers"); the
// articles themselves stay on the blog. Gaps are filled with the next newest posts.
function supportedPosts(ctx, lang, list) {
  const ok = (p) => !mentionsHidden(p.title) && !mentionsHidden(p.desc);
  const out = list.filter(ok);
  if (out.length >= list.length) return out;
  const dir = join(ctx.root, 'src/data', lang, 'posts');
  if (!existsSync(dir)) return out;
  const have = new Set(out.map((p) => p.href));
  const more = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
    .filter((p) => p.published && p.title && p.url && !have.has(p.url)).sort((a, b) => (b.published + (b.updated || '')).localeCompare(a.published + (a.updated || '')))
    .map((p) => ({ href: p.url, img: p.cover, cat: p.category, date: p.published.split('-').reverse().join('/'), title: p.title, desc: p.description })).filter(ok);
  return [...out, ...more].slice(0, list.length);
}

// Layout v3: the homepage body lives in home-v3.mjs; these parts keep the source behaviour (exchange picker with guides,
// link-type dialogs and copy chips; the KOL compare rows; the supported-broker post selection; the video dialog).
const videoDialog = (lang) => `<dialog class="xp-dialog xp-dialog--video" id="xp-video" aria-label="" data-md-skip><div class="xp-video__head"><p data-video-title></p><button type="button" class="xp-x" data-close aria-label="${esc(TX[lang].vid.close)}">${ico.close()}</button></div><div class="xp-video__frame" data-video-frame></div></dialog>`;
const v3Parts = (lang) => ({ exchangeSection, compare, latestPosts: (c, l, p) => supportedPosts(c, l, latestPosts(c, l, p)), videoDialog: videoDialog(lang) });

// ---------- Supported brokers (docs/DECISIONS.md "Supported brokers", owner 2026-12-02; switch: src/config/brokers.mjs) ----------
// The captured home data stays verbatim; at render time only the supported venues are offered: calculator chips, the broker
// picker (and its market tabs), partner logos, testimonials that name a hidden venue, and the FAQ answers that list venues
// or offer crypto rebates. Counts and venue lists in the copy are handled by data() (_shared.mjs supportedText / countText).
const HIDDEN_NAME_RE = /\b(?:HFM|HF Markets|EC ?Markets|IC Markets|VT ?Markets|Ultima(?: Markets)?|Tickmill|TMGM|OKX|Bybit|BingX|Binance|Bitget|MEXC|Gate(?:\.io)?|KuCoin|Bitunix)\b/gi;
const mentionsHidden = (s) => (String(s || '').match(HIDDEN_NAME_RE) || []).some(hiddenVenue);
const offered = (b) => !hiddenVenue(b.name) && !(b.url && isHiddenHref(b.url));
const FAQ_SUPPORT = {
  vi: { q: /Hỗ Trợ Những Sàn Nào/i, a: (names, n) => `<p>BackComTrader hiện hỗ trợ ${n} sàn Forex: ${names} — hoàn phí tự động trên cả ${n} sàn.</p>` },
  en: { q: /Which Brokers Does BackComTrader Support/i, a: (names, n) => `<p>BackComTrader currently supports ${n} Forex brokers: ${names} — rebates are paid automatically on all ${n}.</p>` },
};
// EN answers that offer crypto rebates, while no exchange is supported (null = the question is dropped)
const FAQ_FOREX_ONLY = {
  en: [
    [/^Is BackComTrader Trustworthy/i, (a) => a.replace(/Forex &(?:amp;)? Crypto rebate services/, 'Forex rebate services')],
    [/^What Rebate Rates/i, () => "<p>Up to 100% of the IB commission the broker pays per lot, depending on the broker and account type. Each broker's exact rate is in the broker list and rebate calculator on this page.</p>"],
    [/^Why Get Rebates/i, (a, names) => `<p>On every lot you trade, the broker pays a commission to its introducing broker (IB). With BackComTrader that commission comes back to you, so your real trading cost goes down while your trading conditions stay exactly the same. Rebates are credited automatically and can be withdrawn anytime. Supports ${names} — transparent, permanent, no hidden fees.</p>`],
    [/^What Is A Rebate/i, (a) => a.replace('a Crypto/Forex broker', 'a Forex broker')],
    [/^Can I Get Rebates If I Already Have/i, () => '<p>Yes. Just switch your IB partner to BackComTrader, or open a new account under BackComTrader. We provide detailed guides for each broker.</p>'],
    [/^How Do Crypto Rebates And Forex Rebates Differ/i, null],
  ],
  vi: [],
};
function supportedHome(d, lang, total) {
  const names = joinNames(supportedNames(), lang);
  if (d.calc?.brokers) d.calc.brokers = d.calc.brokers.filter(offered);
  if (d.ex?.groups) {
    d.ex.groups = d.ex.groups.map((g) => ({ ...g, cards: g.cards.filter(offered) }))
      .filter((g) => g.cards.length || (g.market === 'forex' && kindSupported('forex')) || (g.market === 'crypto' && kindSupported('crypto')));
    const markets = new Set(d.ex.groups.map((g) => g.market));
    d.ex.tabs = (d.ex.tabs || []).filter((t) => markets.has(t.key));
  }
  // "19 brokers & exchanges supported" / "10 sàn Forex đang hỗ trợ" (eco live chip): the exact supported count
  if (typeof d.eco?.live === 'string') {
    d.eco.live = d.eco.live.replace(/^\d+\+?(?= )/, String(total));
    if (!kindSupported('crypto')) d.eco.live = d.eco.live.replace(/brokers (?:&|and) exchanges/, 'brokers');
  }
  if (d.partner?.logos) d.partner.logos = d.partner.logos.filter((l) => !hiddenVenue(String(l.src).split('/').pop().replace(/\.\w+$/, '')));
  if (d.tw?.cols) {
    const keep = (f) => !mentionsHidden(f.role) && !mentionsHidden(f.quote) && (kindSupported('crypto') || !/\bcrypto\b/i.test(f.role));
    const all = d.tw.cols.flat();
    if (!all.every(keep)) {
      const kept = all.filter(keep); const n = d.tw.cols.length;
      d.tw.cols = Array.from({ length: n }, (_, c) => kept.filter((_, i) => i % n === c)).filter((c) => c.length);
    }
  }
  if (d.faq?.items) {
    const sup = FAQ_SUPPORT[lang];
    d.faq.items = d.faq.items.map((it) => (sup && sup.q.test(it.q) ? { ...it, a: sup.a(names, total) } : it));
    if (!kindSupported('crypto')) {
      for (const [q, fn] of FAQ_FOREX_ONLY[lang] || []) {
        d.faq.items = d.faq.items.flatMap((it) => (q.test(it.q) ? (fn ? [{ ...it, a: fn(it.a, names) }] : []) : [it]));
      }
    }
  }
  return d;
}

export default async function (ctx) {
  const out = [];
  const { total } = partnerCounts(ctx);
  for (const lang of ['vi', 'en']) {
    const d = data(ctx, lang, 'home');
    if (d?.hero && HERO_V2[lang]) Object.assign(d.hero, HERO_V2[lang]); // BackComTrader hero copy (home v2)
    if (!d) continue;
    supportedHome(d, lang, total);
    // partner count from data (docs/DECISIONS.md): the "supported exchanges" stat is the total; the "why" stat follows its title.
    // Exact count of the supported venues (docs/DECISIONS.md "Supported brokers", 2026-12-02): "3", not "19+".
    if (d.hero?.stats?.[0]) d.hero.stats[0].value = `${total}`;
    const w0 = d.why?.stats?.[0]; if (w0 && /^\d+\+?$/.test(w0.value || '')) { const n = /(\d+)/.exec(w0.title || '')?.[1]; if (n) { w0.value = `${n}`; w0.sr = `${n}`; } }
    const m = meta(ctx, lang, 'home');
    const url = PAGES.home[lang];
    const html = ctx.renderPage({
      lang, url, title: m.title, description: m.description,
      body: `<main id="main" class="hm-main">${homeV3Body(ctx, d, lang, v3Parts(lang))}</main>`,
      css: ['/assets/css/pages/home.css', '/assets/css/pages/home-v3.css'], js: ['/assets/js/pages/home.js', '/assets/js/pages/home-v3.js'], bodyClass: 'page-home', chrome: 'full',
      alternates: PAGES.home,
    });
    out.push({
      url,
      html: brandHtml(applySeo(html, {
        lang, url, title: brandText(m.title), description: brandText(m.description), alternates: PAGES.home,
        image: m.og || undefined, imageWidth: m.og ? 1200 : undefined, imageHeight: m.og ? 630 : undefined,
        type: 'website', pageType: 'WebPage', replaceJsonLd: true,
        schema: brandDeep([
          financialService({ lang, url, feesUrl: `/${lang}/broker`, brokers: brokersFromData(ctx, lang).map(({ name, url: u }) => ({ name, url: u })) }),
          faqPage(d.faq.items.map((it) => ({ q: it.q, a: localizeHtml(it.a) })), { url }),
        ]),
      })),
    });
  }
  return out;
}
