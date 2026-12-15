// T5b-blog: article page template (all root-level /{lang}/{slug} posts). Mirrors backcom.io BlogPost layout.
import { esc, dec, t2h, I, S, AUTHOR_POST, AVATARS, HEADER_AVATARS, SIDE_BROKERS, TCX, tcxLogo, fmtSlash, isoTime, tocText, coverAttrs } from './_shared.mjs';
import { excerptLong } from './_data.mjs';
import { supportedPost } from './_supported.mjs';
import { isHiddenHref } from '../../config/brokers.mjs';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tr as trLang, hrefFor } from '../../lib/i18n.mjs';
import { uiTree, tpl } from '../../lib/ui-tree.mjs';

export default async () => [];

const ORIGIN = 'https://backcomtrader.vn';
// small inline phrases: src/data/<code>/ui-misc.json "blog.i.*" (English fills any gap of a translated language)
const BI = (lang) => uiTree(lang, 'blog.i');

// ---------------------------------------------------------------- TOC
function tocTree(toc) {
  const tree = [];
  for (const it of toc) {
    if (!it || !it.id || !it.text) continue;
    if ((it.level || 2) <= 2 || !tree.length) tree.push({ item: it, children: [] });
    else tree[tree.length - 1].children.push({ item: it, children: [] });
  }
  return tree;
}

function tocDesktop(tree, s) {
  if (!tree.length) return '';
  const li = tree.map((n) => `<li data-toc-sec class="bc-toc-sec"><a href="#${esc(n.item.id)}" data-tocl class="bcp-toc-a bc-toc-h">${tocText(n.item.text)}</a>${n.children.length ? `<ol class="bc-toc-sub">${n.children.map((c) => `<li><a href="#${esc(c.item.id)}" data-tocl class="bcp-toc-a bcp-toc-a--sub">${tocText(c.item.text)}</a></li>`).join('')}</ol>` : ''}</li>`).join('');
  return `<aside class="bcp-toc-col"><nav aria-label="${esc(s.tocTitle)}" class="bcp-toc">
<div class="bcp-toc-head"><p class="bcp-kicker">${I.list('bcp-ic16')}${esc(s.tocTitle)}</p><span data-read-pct class="bcp-toc-pct">0%</span></div>
<div aria-hidden="true" class="bcp-toc-track"><div data-read-fill class="bcp-fill"></div></div>
<ol class="bcp-toc-list">${li}</ol>
<a href="#bc-post-top" class="bcp-toc-top">${I.up('bcp-ic14')}${esc(s.backTop)}</a>
</nav></aside>`;
}

function tocMobile(tree, s, minutes) {
  if (!tree.length) return '';
  const first = tree[0];
  const sheet = tree.map((n, i) => `<li><a href="#${esc(n.item.id)}" data-toc-i="${i}" class="bcp-sheet-a${i === 0 ? ' is-cur' : ''}"><span class="bcp-sheet-n">${i + 1}</span><span>${tocText(n.item.text)}</span></a>${n.children.length ? `<ol class="bcp-sheet-sub"${i === 0 ? '' : ' hidden'}>${n.children.map((c) => `<li><a href="#${esc(c.item.id)}" data-toc-sub>${tocText(c.item.text)}</a></li>`).join('')}</ol>` : ''}</li>`).join('');
  const ids = tree.map((n) => [n.item.id, ...n.children.map((c) => c.item.id)].join(' '));
  return `<nav aria-label="${esc(s.tocNav)}" class="bcp-tocbar" data-tocbar>
<button type="button" aria-haspopup="dialog" class="bcp-tocbar-btn" data-toc-open>
<span class="bcp-tocbar-row"><span aria-hidden="true" class="bcp-tocbar-ic">${I.list('bcp-ic16')}</span>
<span class="bcp-tocbar-txt"><span class="bcp-tocbar-k">${esc(s.tocTitle)} · <span data-toc-n>1</span>/${tree.length}</span><span class="bcp-tocbar-t" data-toc-cur>${tocText(first.item.text)}</span></span>${I.chevDown('bcp-ic18 bcp-dim')}</span>
<span aria-hidden="true" class="bcp-tocbar-track"><span data-read-fill class="bcp-fill"></span></span>
</button></nav>
<dialog aria-labelledby="bc-toc-sheet-title" class="bcp-sheet" data-toc-sheet data-toc-groups="${esc(JSON.stringify(ids))}">
<span aria-hidden="true" class="bcp-sheet-grip"></span>
<div class="bcp-sheet-head"><div><p id="bc-toc-sheet-title" class="bcp-sheet-title">${esc(s.tocTitle)}</p><p class="bcp-sheet-meta">${esc(s.read)} <span data-read-pct>0%</span> · <span data-read-left="${minutes}" data-tpl="${esc(s.leftTpl)}">${esc(s.leftTpl.replace('{n}', minutes))}</span></p></div>
<button type="button" aria-label="${esc(s.close)}" class="bcp-sheet-x" data-toc-close>${I.close('bcp-ic18')}</button></div>
<span aria-hidden="true" class="bcp-sheet-track"><span data-read-fill class="bcp-fill"></span></span>
<ol class="bcp-sheet-list">${sheet}</ol>
</dialog>`;
}

// ---------------------------------------------------------------- share
function sharePill(url, title, s, { large = false, withText = false } = {}) {
  const u = encodeURIComponent(url);
  const tt = encodeURIComponent(title);
  const sz = large ? ' bcp-sh--lg' : '';
  return `<div role="group" aria-label="${esc(s.share)}" class="bcp-share">
<a href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener" aria-label="Facebook" class="bcp-sh${sz}">${I.fb('bcp-shi')}</a>
<a href="https://t.me/share/url?url=${u}&amp;text=${tt}" target="_blank" rel="noopener" aria-label="Telegram" class="bcp-sh${sz}">${I.tg('bcp-shi')}</a>
<a href="https://twitter.com/intent/tweet?url=${u}&amp;text=${tt}" target="_blank" rel="noopener" aria-label="X" class="bcp-sh${sz}">${I.x('bcp-shi bcp-shi--x')}</a>
<span aria-hidden="true" class="bcp-share-sep"></span>
<button type="button" aria-label="${esc(s.copy)}" data-copy="${esc(url)}" data-copied-label="${esc(s.copied)}" class="bcp-sh${sz}${withText ? ' bcp-sh--txt' : ''}">${I.link('bcp-shi bcp-ic-link')}${I.check('bcp-shi bcp-ic-ok')}${withText ? `<span aria-hidden="true" class="bcp-sh-label" data-copy-text="${esc(s.copy)}">${esc(s.copy)}</span>` : ''}</button>
<span role="status" class="sr-only"></span>
</div>`;
}

// ---------------------------------------------------------------- rating (BlogRating: only for posts whose server data carries a
// rating record {score, count}, i.e. the legacy kk-star posts; count may be 0 -> "Chưa có đánh giá")
export const hasRating = (p) => !!(p.rating && Number.isFinite(Number(p.rating.score)) && Number.isFinite(Number(p.rating.count)));
function ratingWidget(p, s, size, compact, { showNone = true, cls = '' } = {}) {
  if (!hasRating(p)) return '';
  const score = Number(p.rating.score) || 0;
  const count = Number(p.rating.count) || 0;
  const room = (compact ? 3 : 4) + Math.round(size * 0.9);
  const lit = compact ? Math.round(count > 0 ? score : 0) : 0;
  const stars = s.rateLabels.map((lab, i) => `<button type="button" class="peek-rating__star" role="radio" aria-checked="false" aria-label="${i + 1} of 5, ${esc(lab)}" data-v="${i + 1}" tabindex="${i ? -1 : 0}"><span class="peek-rating__lift"><span class="peek-rating__glyph" data-lit="${i < lit}">${I.ratingStar(size)}</span></span></button>`).join('');
  const txt = count > 0 ? `<b>${score.toFixed(1)}</b>/5 · ${count} ${esc(s.votes)}` : showNone ? esc(s.noVotes) : '';
  return `<div class="bcp-rate${compact ? ' bcp-rate--c' : ''}${cls ? ` ${cls}` : ''}" data-md-skip data-rate="${esc(p.url || `/${p.lang}/${p.slug}`)}" data-score="${score}" data-count="${count}" data-compact="${compact ? 1 : 0}" data-show-none="${showNone ? 1 : 0}" data-votes="${esc(s.votes)}" data-none="${esc(s.noVotes)}" data-labels="${esc(JSON.stringify(s.rateLabels))}">
<div${compact ? ` style="margin-top:-${room}px"` : ''}><div role="radiogroup" aria-label="${esc(s.rateAria)}" class="peek-rating" style="--pr-size:${size}px;--pr-gap:${Math.round(size * 0.22)}px;--pr-room:${room}px;--pr-lift:${compact ? 3 : 4}px"><div class="peek-rating__row"><span class="peek-rating__tip" aria-hidden="true"></span>${stars}</div></div></div>
<span class="bcp-rate-txt" aria-live="polite">${txt}</span></div>`;
}

// ---------------------------------------------------------------- body transforms (T5a cleaned markup -> source look)
function renderTcx(inner, s, lang) {
  const badge = (inner.match(/<p data-role="badge">([\s\S]*?)<\/p>/) || [])[1];
  const title = (inner.match(/<p data-role="title">([\s\S]*?)<\/p>/) || [])[1];
  let cards = [...inner.matchAll(/<li><a href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/li>/g)].map((m) => {
    const b = m[2];
    const name = dec((b.match(/<strong>([\s\S]*?)<\/strong>/) || [])[1] || '');
    return {
      href: dec(m[1]), name,
      logo: (b.match(/<img[^>]*src="([^"]*)"/) || [])[1] || tcxLogo(name),
      // the card's data-role="rating" (backcom.io's own score) is never read or shown (docs/DECISIONS.md "Ratings")
      label: dec((b.match(/data-role="label">([\s\S]*?)</) || [])[1] || ''),
      cta: dec((b.match(/data-role="cta">([\s\S]*?)</) || [])[1] || s.tcxCta),
    };
  });
  if (!cards.length) cards = TCX.map((c) => ({ ...c, href: c.href.replace(/^\/vi\/go\//, `/${lang}/go/`), label: offerText(c, lang), cta: s.tcxCta }));
  const ttl = title ? dec(title) : s.tcxTitle;
  const cardHtml = cards.map((c) => `<a data-tcx-card href="${esc(c.href)}" target="_blank" rel="sponsored nofollow noopener" class="bcp-tcx-card">
<span class="bcp-tcx-logo"><img src="${esc(c.logo)}" alt="${esc(c.name)}" width="48" height="48" loading="lazy" decoding="async"></span>
<span class="bcp-tcx-name">${esc(c.name)}</span>
<span class="bcp-tcx-label">${esc(c.label)}</span>
<span class="bcp-tcx-cta">${esc(c.cta)}${I.arrow('bcp-tcx-arrow')}<span class="sr-only"> ${esc(s.newTab)}</span></span></a>`).join('');
  return `<aside data-bc-tcx="1" data-bc-tcx-cards="${cards.length}" aria-label="${esc(ttl)}" class="bcp-tcx" data-md-skip>
<div class="bcp-tcx-head"><div><span class="bcp-tcx-badge">${esc(badge ? dec(badge) : s.tcxBadge)}</span><strong class="bcp-tcx-title">${esc(ttl)}</strong></div>
<div class="bcp-tcx-nav"><button type="button" aria-label="${esc(s.prev)}" data-prev class="bcp-tcx-btn">${I.prev('bcp-ic17')}</button><button type="button" aria-label="${esc(s.next)}" data-next class="bcp-tcx-btn">${I.next('bcp-ic17')}</button></div></div>
<div data-track class="bcp-tcx-track">${cardHtml}</div></aside>`;
}

function renderBrokerCta(attrs, inner, s) {
  const broker = dec((attrs.match(/data-broker="([^"]*)"/) || [])[1] || '');
  const code = dec((attrs.match(/data-code="([^"]*)"/) || [])[1] || '');
  const copyUrl = dec((attrs.match(/data-copy-url="([^"]*)"/) || [])[1] || '');
  const logo = (inner.match(/<img[^>]*src="([^"]*)"/) || [])[1] || tcxLogo(broker);
  const line = (inner.match(/<p>([\s\S]*?)<\/p>/) || [])[1] || '';
  const codeLabel = ((inner.match(/<p data-role="code">([\s\S]*?)<code>/) || [])[1] || s.codeLabel).trim();
  const btn = inner.match(/<a ([^>]*)data-role="button"[^>]*>([\s\S]*?)<\/a>/) || inner.match(/<a ([^>]*)>([\s\S]*?)<\/a>/);
  const href = btn ? dec((btn[1].match(/href="([^"]*)"/) || [])[1] || '') : copyUrl;
  const label = btn ? btn[2] : broker;
  // legacy Elementor CTAs carry an evergreen countdown (widget id + interval, BlogElementorRuntime); React CTAs count to midnight
  const tm = inner.match(/<div data-role="timer"([^>]*)>/);
  const evId = tm ? dec((tm[1].match(/data-elementor-id="([^"]*)"/) || [])[1] || '') : '';
  const evInt = tm ? dec((tm[1].match(/data-evergreen-interval="([^"]*)"/) || [])[1] || '') : '';
  const evDate = tm ? dec((tm[1].match(/data-date="([^"]*)"/) || [])[1] || '') : '';
  const UNIT = { d: 'days', h: 'hours', m: 'minutes', s: 'seconds' };
  const units = [['d', 'D'], ['h', 'H'], ['m', 'M'], ['s', 'S']].map(([u, l]) => `<span class="bcp-cta-unit elementor-countdown-item"><b data-u="${u}" class="elementor-countdown-digits elementor-countdown-${UNIT[u]}">00</b><i>${l}</i></span>`).join('');
  const timer = evId
    ? `<div class="elementor-element bcp-cta-ev" data-id="${esc(evId)}"><div role="timer" aria-label="${esc(s.timer)}" class="bcp-cta-timer elementor-countdown-wrapper" data-evergreen-interval="${esc(evInt)}" data-date="${esc(evDate)}">${units}</div></div>`
    : `<div role="timer" aria-label="${esc(s.timer)}" class="bcp-cta-timer" data-midnight>${units}</div>`;
  const kind = /data-source="elementor"/.test(attrs) ? 'data-bc-legacy="elementor-cta"' : 'data-bc-blog="cta"';
  return `<div ${kind} data-broker="${esc(broker)}" class="bcp-cta" data-md-skip>
<div class="bcp-cta-top">${logo ? `<span class="bcp-cta-logo"><img src="${esc(logo)}" alt="${esc(broker)}" width="72" height="72" loading="lazy" decoding="async"></span>` : ''}
<div class="bcp-cta-main"><p class="bcp-cta-line">${line}</p>${code ? `<p class="bcp-cta-codeline">${esc(dec(codeLabel))}<button type="button" class="bcp-cta-code" data-code="${esc(code)}"${copyUrl ? ` data-open="${esc(copyUrl)}"` : ''} title="${esc(s.copyCodeTitle)}"><b>${esc(code)}</b>${I.copy('bcp-ic15 bcp-ic-link')}${I.check('bcp-ic15 bcp-ic-ok')}<span class="bcp-cta-copied" hidden>${esc(s.copied)}</span></button><span role="status" aria-live="polite" class="sr-only"></span></p>` : ''}</div></div>
${timer}
<a href="${esc(href)}" target="_blank" rel="nofollow noopener sponsored" class="bcp-cta-btn">${/data-source="elementor"/.test(attrs) ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" class="bcp-ic15"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>' : ''}${label}<span class="sr-only"> ${esc(s.newTab)}</span></a></div>`;
}

// ---------------------------------------------------------------- embedded broker checker ([data-bc-blog="checker"])
// Same component as the source (chunks 1lyj9-zvj8xkp.js / 2e4iq69amhffm.js): VI posts get the working checker (it calls the
// same-origin /api/checkers/{broker}/* routes, contract in src/api/blog.md), EN posts are LOCKED: the UI sits in [inert]
// under the "Track your rebates in the BackComTrader App" notice and makes no request.
// checker wording: src/data/<code>/ui-misc.json "blog.ck.*" (brokers exness / xm / vantage, chrome, lock)
const CK = (lang) => uiTree(lang, 'blog.ck');
const CK_ICON = {
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14v4"/>',
  backcom: '<path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="m9 11 3 3L22 4"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
  report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
};
const ckIcon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="bcp-ck-tabic" aria-hidden="true">${CK_ICON[k]}</svg>`;
const BRAND = { exness: 'Exness', xm: 'XM', vantage: 'Vantage' };
let ckSeq = 0;
const ckField = (label, input, cls = '') => `<label class="bcp-ck-f${cls}"><span class="bcp-ck-l">${esc(label)}</span>${input}</label>`;
const ckBtn = (act, label) => `<button type="button" class="bcp-ck-btn" data-act="${act}"><span>${esc(label)}</span></button>`;

function checkerUi(broker, lang, tabs, id) {
  const L = CK(lang);
  const head = `<div class="bcp-checker-head"><span class="bcp-checker-brand">${esc(BRAND[broker] || broker)} <span aria-hidden="true">×</span> BackComTrader</span><span class="bcp-checker-live"><span></span>Live API</span></div>`;
  if (broker === 'xm' || broker === 'vantage') {
    const x = L[broker];
    const input = broker === 'xm'
      ? `<input id="${id}-id" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(x.idPlaceholder)}" aria-label="${esc(x.ariaId)}" data-f="id">`
      : `<input id="${id}-email" type="email" autocomplete="email" maxlength="254" placeholder="${esc(BI(lang).emailPh)}" aria-label="${esc(x.ariaEmail)}" data-f="email">`;
    return `<div class="bcp-checker" data-checker="${broker}">${head}
<p class="bcp-ck-d">${x.desc}</p>
<div class="bcp-ck-row">${ckField(broker === 'xm' ? 'MT5 Login ID' : x.emailLabel, input, ' bcp-ck-f--grow')}${ckBtn('lookup', x.btnLabel)}</div>
<p class="bcp-ck-note">${esc(x.note)}</p></div>`;
  }
  const x = L.exness;
  const keys = ['calc', 'backcom', 'email', 'report'];
  const label = (k, i) => tabs[i] || (k === 'calc' ? x.tabCalc : k === 'report' ? x.tabReport : k === 'backcom' ? 'Check BackComTrader' : 'Check Email');
  const tabBtns = keys.map((k, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-controls="${id}-panel-${k}" id="${id}-tab-${k}" tabindex="${i ? -1 : 0}" data-tab="${k}" class="bcp-ck-tab${i === 0 ? ' is-on' : ''}">${ckIcon(k)}<span>${esc(label(k, i))}</span></button>`).join('');
  const opt = (v, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(v)}</option>`;
  const acc = (suffix) => `<input id="${id}-${suffix}" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(x.phAccount)}" data-f="${suffix}">`;
  const presets = [['yest', x.presetYest], ['7d', x.preset7d], ['tweek', x.presetTweek], ['lweek', x.presetLweek], ['30d', x.preset30d]];
  return `<div class="bcp-checker" data-checker="exness">${head}
<div role="tablist" aria-label="${esc(x.ariaTabs)}" class="bcp-checker-tabs">${tabBtns}</div>
<section id="${id}-panel-calc" role="tabpanel" aria-labelledby="${id}-tab-calc" data-panel="calc"><div class="bcp-ck-grid">
${ckField(x.fieldAccountType, `<select data-f="type">${['Standard', 'Standard Cent', 'Pro', 'Zero', 'Raw Spread'].map((v, i) => opt(v, !i)).join('')}</select>`, ' bcp-ck-f--full')}
${ckField(x.fieldSymbol, `<select data-f="symbol">${['XAUUSD', 'EURUSD', 'GBPUSD', 'BTCUSD', 'USOIL'].map((v, i) => opt(v, !i)).join('')}</select>`)}
${ckField(x.fieldLots, '<input type="number" inputmode="decimal" min="0.01" step="0.01" value="1" data-f="lots">')}
</div>${ckBtn('calc', x.btnCalc)}</section>
<section id="${id}-panel-backcom" role="tabpanel" aria-labelledby="${id}-tab-backcom" data-panel="backcom" hidden>${ckField(x.fieldAccount, acc('account'), ' bcp-ck-f--full')}${ckBtn('backcom', x.btnCheck)}</section>
<section id="${id}-panel-email" role="tabpanel" aria-labelledby="${id}-tab-email" data-panel="email" hidden>${ckField(x.fieldEmail, `<input id="${id}-email" type="email" autocomplete="email" maxlength="254" placeholder="${esc(x.phEmail)}" data-f="email">`, ' bcp-ck-f--full')}${ckBtn('email', x.btnCheck)}</section>
<section id="${id}-panel-report" role="tabpanel" aria-labelledby="${id}-tab-report" data-panel="report" hidden>${ckField(x.fieldAccount, acc('rep-acc'), ' bcp-ck-f--full')}
<div role="group" aria-label="${esc(x.ariaPresets)}" class="bcp-ck-presets">${presets.map(([k, l]) => `<button type="button" aria-pressed="false" data-preset="${k}">${esc(l)}</button>`).join('')}</div>
<div class="bcp-ck-grid">${ckField(x.fieldFrom, '<input type="date" data-f="from">')}${ckField(x.fieldTo, '<input type="date" data-f="to">')}</div>
${ckBtn('report', x.btnReport)}<p class="bcp-ck-slow">${esc(x.slowReport)}</p></section>
<p class="bcp-ck-note">${esc(x.note)}</p></div>`;
}

function renderChecker(attrs, inner, s, lang) {
  const broker = dec((attrs.match(/data-broker="([^"]*)"/) || [])[1] || 'exness').toLowerCase();
  const locked = /data-locked="true"/.test(attrs);
  const tabs = [...inner.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => dec(m[1]));
  const anchors = [...inner.matchAll(/<span id="[^"]*"><\/span>/g)].map((m) => m[0]).join('');
  const id = `bcck${++ckSeq}`;
  const L = CK(lang);
  const i18n = broker === 'exness' ? L.exness : L[broker] || {};
  const box = `<div class="bcp-ck-wrap">${checkerUi(broker, lang, tabs, id)}<div aria-live="polite" aria-busy="false" class="bcp-ck-out" data-out></div></div>`;
  if (locked) {
    const k = { ...L.lock, openHref: hrefFor(lang, '/app/register'), loginHref: hrefFor(lang, '/app/login') };
    const b = BRAND[broker] || broker;
    return `<div data-bc-blog="checker" data-broker="${esc(broker)}" data-locked="true" class="bcp-ck" data-md-skip>${anchors}
<div data-checker-locked class="bcp-lock"><div inert aria-hidden="true" class="bcp-lock-ui">${box}</div>
<div class="bcp-lock-card" role="note"><p class="bcp-lock-t">${esc(k.title.replace('{b}', b))}</p><p class="bcp-lock-d">${esc(k.desc.replace('{b}', b))}</p>
<ul class="bcp-lock-ul">${k.bullets.map((x) => `<li>${I.check('bcp-ic14')}${esc(x)}</li>`).join('')}</ul>
<div class="bcp-lock-btns"><a href="${esc(k.openHref)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="checker_lock_app" class="bc-cta bcp-lock-open">${esc(k.open)}</a><a href="${esc(k.loginHref)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="checker_lock_login" class="bcp-lock-login">${esc(k.login)}</a></div>
<p class="bcp-lock-foot">${esc(k.foot)}</p></div></div></div>`;
  }
  return `<div data-bc-blog="checker" data-broker="${esc(broker)}" class="bcp-ck" data-md-skip data-lang="${lang}" data-i18n="${esc(JSON.stringify(i18n))}">${anchors}${box}</div>`;
}

// Upgrade pass (docs/brand/UPGRADE-GUIDE.md "Tables"): a column whose every filled body cell is a figure ($5, 0,8 pip,
// 1:1000, 40%) gets class bct-num on all its cells (header included), so CSS right-aligns it in the tabular number face.
// The first column (row labels) and tables with row/col spans are left as they are. Text and values are untouched.
const NUM_CELL = /^(?:~|≈|<|>|≤|≥|±|từ\s|from\s|up to\s|tới\s)?\s*[+\-−]?\s*[$€£]?\s*[+\-−]?\d[\d.,]*(?:\s?(?:%|USD|USDT|pips?|lots?|x|đ|₫|k|K|M|B|ms|s))?(?:\s?\/\s?(?:lot|lots|tháng|năm|ngày|month|year|day))?\*{0,2}$|^1:\d[\d.,]*$/i;
const NUM_EMPTY = /^(?:|-|—|–|n\/a)$/i;
const cellText = (h) => dec(h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')).replace(/\s+/g, ' ').trim();
function markNumCols(inner) {
  if (/\b(?:rowspan|colspan)=/.test(inner)) return inner;
  const rows = [...inner.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((c) => ({ tag: c[1], txt: cellText(c[3]) })));
  const body = rows.filter((r) => r.length && r.every((c) => c.tag === 'td'));
  if (body.length < 2) return inner;
  const cols = new Set();
  const n = Math.max(...rows.map((r) => r.length));
  for (let i = 1; i < n; i++) {
    const vals = body.map((r) => (r[i] ? r[i].txt : '')).filter((t) => !NUM_EMPTY.test(t));
    if (vals.length >= 2 && vals.every((t) => NUM_CELL.test(t))) cols.add(i);
  }
  if (!cols.size) return inner;
  return inner.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (tr) => {
    let i = -1;
    return tr.replace(/<(td|th)\b([^>]*)>/g, (m, tag, attrs) => {
      i++;
      if (!cols.has(i)) return m;
      return /\bclass="/.test(attrs) ? `<${tag}${attrs.replace(/\bclass="/, 'class="bct-num ')}>` : `<${tag} class="bct-num"${attrs}>`;
    });
  });
}

export function transformBody(html, s, lang) {
  let out = String(html || '');
  // tables: source wraps them in .bct-tw (scroll + card)
  out = out.replace(/<div data-block="table"([^>]*)>/g, '<div class="bct-tw" data-block="table"$1>');
  out = out.replace(/(<div class="bct-tw"[^>]*>)\s*<table(?![^>]*class=)/g, '$1<table class="bct-t2"');
  out = out.replace(/<table class="bct-t2"([^>]*)>([\s\S]*?)<\/table>/g, (all, a, inner) => `<table class="bct-t2"${a}>${markNumCols(inner)}</table>`);
  // FAQ accordion: .bcbf > details.bcbf-i[name=bcbf] (first open) > summary > h3 ; .bcbf-a
  out = out.replace(/<div data-block="faq"([^>]*)>([\s\S]*?)<\/div>\s*(?=<h[1-6]|<aside|<p|<div|<figure|<ul|<ol|<blockquote|$)/g, (all, a, inner) => {
    let i = 0;
    const body = inner.replace(/<details(\s+open)?>/g, () => `<details class="bcbf-i" name="bcbf"${i++ === 0 ? ' open' : ''}>`).replace(/<div data-role="answer">/g, '<div class="bcbf-a">');
    return `<div class="bcbf" data-block="faq"${a}>${body}</div>\n`;
  });
  out = out.replace(/<div data-role="answer">/g, '<div class="bcbf-a">');
  out = out.replace(/<details>(?=<summary><h3)/g, '<details class="bcbf-i" name="bcbf">');
  // broker CTA
  out = out.replace(/<aside data-block="broker-cta"([^>]*)>([\s\S]*?)<\/aside>/g, (all, a, inner) => renderBrokerCta(a, inner, s));
  // embedded broker checker (functional on VI posts, locked on EN posts)
  out = out.replace(/<div data-block="checker"([^>]*)>([\s\S]*?<\/p>)\s*<\/div>/g, (all, a, inner) => renderChecker(a, inner, s, lang));
  // elementor promo / generic CTA cards + legacy Gutenberg buttons (.wp-block-buttons > .wp-block-button > a) + videos
  out = out.replace(/<aside data-block="cta"/g, '<aside class="bcp-elcta" data-block="cta"');
  out = out.replace(/<p data-block="button">([\s\S]*?)<\/p>/g, '<div class="wp-block-buttons bcp-btnp" data-block="button" data-md-skip><div class="wp-block-button">$1</div></div>');
  out = out.replace(/<a ([^>]*)data-role="button"/g, '<a class="wp-block-button__link bcp-btn" $1data-role="button"');
  out = out.replace(/<figure data-block="video">/g, '<figure class="wp-block-embed wp-block-embed-youtube bcp-video" data-block="video">');
  out = out.replace(/<iframe ([^>]*)src="https:\/\/www\.youtube\.com\/embed\//g, '<iframe $1src="https://www.youtube-nocookie.com/embed/');
  // top brokers carousel is rendered outside .bct-article (like the source)
  let tcx = '';
  out = out.replace(/<aside data-block="top-brokers"[^>]*>([\s\S]*?)<\/aside>/g, (all, inner) => { if (!tcx) tcx = renderTcx(inner, s, lang); return ''; });
  // images inside the body are zoomable; first image eager is not needed (cover is eager)
  out = out.replace(/<img (?![^>]*loading=)/g, '<img loading="lazy" ');
  // old absolute links to backcom.io pages -> local
  out = out.replace(/href="https?:\/\/(?:www\.)?backcom\.io(\/(?:vi|en)(?:[\/?#][^"]*)?)"/g, 'href="$1"');
  return { html: out.trim(), tcx };
}

// links that are not editorial sources (own site, socials, partner signup links)
const NOT_CITATION = /^https?:\/\/([a-z0-9-]+\.)*(backcom\.io|t\.me|facebook\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|youtube-nocookie\.com|youtu\.be|ic\.com|vtm\.pro|ultgo\.com|zalo\.me|wa\.me)(\/|$)/i;

// Rebate offer shown instead of a self-scored star rating (docs/DECISIONS.md: no invented ratings). Same wording as the
// top-brokers carousel (factual partner payout), e.g. "100% hoa hồng IB" / "Hoàn phí $4 / lot".
export function offerLabel(slug, lang) {
  const b = TCX.find((x) => x.name.toLowerCase().replace(/\s+/g, '') === String(slug).toLowerCase().replace(/[\s-]+/g, ''));
  if (!b) return '';
  return offerText(b, lang);
}
function offerText(b, lang) {
  return b.lot ? tpl(BI(lang).tcxLot, { lot: b.lot }) : tpl(BI(lang).tcxPct, { pct: b.pct });
}

// Author bios on the source end with computed totals ("đã viết 65 bài trên blog, chủ yếu về A, B và C" /
// "has written 70 articles on the blog, mostly about A, B and C"). Recompute them from the post data.
export function authorBio(blog, slug, bio) {
  if (!bio || !slug) return bio || '';
  const posts = blog.authorPosts(slug);
  if (!posts.length) return bio;
  const { tax, lang } = blog;
  const top = tax.order.map((s) => tax.cats[s]).filter((c) => c && c.group === 'topic')
    .map((c, i) => ({ c, i, n: posts.filter((p) => blog.inCat(p, c.slug)).length })).filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 3).map((x) => dec(x.c.label));
  const list = top.length > 1 ? `${top.slice(0, -1).join(', ')} ${BI(lang).and} ${top[top.length - 1]}` : top[0] || '';
  const b = dec(bio);
  if (lang === 'vi') return b.replace(/(đã (?:viết|đăng)) \d+ bài trên blog(, chủ yếu về [^.]+)?\./, (m, v) => `${v} ${posts.length} bài trên blog${list ? `, chủ yếu về ${list}` : ''}.`);
  return b.replace(/(has (?:written|published)|with) \d+ articles? on the blog(, mostly about [^.]+)?\./, (m, v) => `${v} ${posts.length} ${posts.length === 1 ? 'article' : 'articles'} on the blog${list ? `, mostly about ${list}` : ''}.`);
}

// ---------------------------------------------------------------- page
export function renderArticle(blog, p, guideLinks = []) {
  // supported brokers only (docs/DECISIONS.md "Supported brokers" 2026-12-02): hidden-venue widgets / CTAs leave the body
  p = supportedPost(p);
  const { lang, t } = blog;
  const s = trLang(S, lang);
  const url = `/${lang}/${p.slug}`;
  const abs = ORIGIN + url;
  const cat = blog.primaryCat(p);
  const catLabel = cat ? cat.label : dec(p.categoryName || '');
  const catDot = cat ? cat.dot || cat.color || '#57a6ff' : '#57a6ff';
  const tree = tocTree(p.toc);
  const minutes = p.readingMinutes;
  const auth = blog.authors[p.author] || { slug: p.author, name: p.author };
  // reviewed (newer) posts by the editorial account show the editorial name/bio; legacy posts show the author page data
  const ov = p.reviewer ? (trLang(AUTHOR_POST, lang) || {})[p.author] || {} : {};
  const box = p.authorBox || {};
  const aName = p.headAuthor || ov.name || auth.name || p.author;
  const bName = box.n || aName;
  const aRole = box.n ? box.r : ov.role !== undefined ? ov.role : auth.role || '';
  const aBio = authorBio(blog, p.author, box.n ? box.b : ov.bio || auth.bio || '');
  const aAvatarBox = AVATARS[p.author] || ov.avatar || auth.avatarLocal || '';
  const aAvatarHead = p.headAvatar || HEADER_AVATARS[p.author] || aAvatarBox;
  const rev = p.reviewer && p.reviewer !== p.author ? blog.authors[p.reviewer] : null;
  const revRole = rev ? rev.role || '' : '';
  const shareTitle = p.seoTitle ? p.seoTitle.replace(/\s*[|–-]\s*(?:BackComTrader|Backcom(?:\.io)?)\s*$/i, '') /* brand:keep */ : p.title;
  const { html: bodyHtml, tcx } = transformBody(p.html, s, lang);

  // ---- header: v3 "wide hero" (docs/brand/LAYOUT-V3.md §12.8): centred crumbs + category chip + reading-time chip, display
  // title, a byline strip, then the cover as a wide plate. The cover stays inside #bc-article (image zoom gallery).
  const cover = p.cover ? `<figure data-bc-zoom class="bcp-cover"><img ${coverAttrs(p, '(max-width:639px) calc(100vw - 2rem), (max-width:1279px) calc(100vw - 4rem), 1080px')} width="1920" height="1080" alt="${esc(p.coverAlt || p.title)}" loading="eager" fetchpriority="high" decoding="async"></figure>` : '';
  const head = `<header id="bc-post-top" class="bcp-head"><div class="bcp-hero">
<div class="bcp-hero-top"><nav aria-label="breadcrumbs" class="bcp-crumbs"><ol>
<li><a href="/${lang}">${esc(s.home)}</a><span aria-hidden="true" class="bcp-dim">›</span></li>
${catLabel ? `<li><a class="bcp-crumb-chip" href="/${lang}/blog/${esc(cat ? cat.slug : p.category)}"><span aria-hidden="true" class="bcp-dot7" style="background:${esc(catDot)}"></span>${t2h(catLabel)}</a></li>` : ''}
</ol></nav><span class="bcp-hero-chip" data-md-skip>${I.clock('bcp-ic14')}${minutes} ${esc(s.minRead)}</span>${tree.length ? `<span class="bcp-hero-chip" data-md-skip>${I.list('bcp-ic14')}${tree.length} ${esc(BI(lang).sections)}</span>` : ''}</div>
<h1 class="bcp-h1">${t2h(p.title)}</h1>
<div class="bcp-meta">
<div class="bcp-byline"><img src="${esc(aAvatarHead)}" alt="" width="40" height="40" class="bcp-byline-av">
<div class="bcp-byline-txt"><p class="bcp-byline-name"><a href="/${lang}/author/${esc(p.author)}" rel="author">${t2h(aName)}</a>${I.verified(s.verified)}</p>
${rev ? `<p class="bcp-byline-sub">${esc(s.reviewer)} <a href="/${lang}/author/${esc(rev.slug)}">${t2h(rev.name)}</a></p>` : ''}
<p class="bcp-byline-sub bcp-byline-date"><span>${esc(s.published)} <time datetime="${esc(isoTime(p))}">${fmtSlash(p.published)}</time></span>${p.updated && p.updated !== p.published ? `<span aria-hidden="true">·</span><span>${esc(s.updated)} <time datetime="${esc(p.updatedAt || p.updated)}">${fmtSlash(p.updated)}</time></span>` : ''}<span aria-hidden="true">·</span><span>${minutes} ${esc(s.minRead)}</span></p></div></div>
<div class="bcp-meta-act" data-md-skip>${ratingWidget(p, s, 16, true)}${hasRating(p) ? '<span aria-hidden="true" class="bcp-vsep"></span>' : ''}${sharePill(abs, shareTitle, s)}</div>
<div class="bcp-meta-m" data-md-skip>${ratingWidget(p, s, 20, true)}<button type="button" aria-label="${esc(s.share)}" class="bcp-sharebtn" data-share="${esc(abs)}" data-share-title="${esc(shareTitle)}" data-copied-label="${esc(s.copied)}">${I.share('bcp-ic19 bcp-ic-link')}${I.check('bcp-ic19 bcp-ic-ok')}</button><span role="status" class="sr-only"></span></div>
</div></div>${cover}</header>`;

  const summary = p.summary ? `<div class="bcp-summary"><p class="bcp-kicker">${I.summary('bcp-ic16')}${esc(p.summaryLabel || s.summary)}</p><p class="bcp-summary-t">${t2h(p.summary)}</p></div>` : '';

  // ---- after-body blocks
  const feedback = `<section id="bc-feedback" aria-label="${esc(s.feedback)}" class="bcp-feedback" data-md-skip>
<div class="bcp-feedback-l"><p class="bcp-feedback-q">${esc(s.feedback)}</p>${ratingWidget(p, s, 22, false, { showNone: false })}</div>
<div class="bcp-feedback-r"><span class="bcp-dimcap">${esc(s.share)}</span>${sharePill(abs, shareTitle, s, { large: true, withText: true })}</div></section>`;

  const authorBox = `<aside aria-label="${esc(s.about)}" class="bcp-abox">
<p class="bcp-abox-k">${esc(s.about)}</p>
<div class="bcp-abox-row"><img src="${esc(aAvatarBox)}" alt="" width="64" height="64" loading="lazy" decoding="async" class="bcp-abox-av">
<div class="bcp-abox-txt"><p class="bcp-abox-name"><a href="/${lang}/author/${esc(p.author)}">${t2h(bName)}</a></p>${aRole ? `<p class="bcp-abox-role">${t2h(aRole)}</p>` : ''}${aBio ? `<p class="bcp-abox-bio">${t2h(aBio)}</p>` : ''}
<p class="bcp-abox-more"><a href="/${lang}/author/${esc(p.author)}">${esc(s.viewAll)} →</a></p></div></div>
${rev ? `<div class="bcp-abox-rev"><img src="${esc(AVATARS[rev.slug] || rev.avatarLocal || '')}" alt="" width="40" height="40" loading="lazy" decoding="async" class="bcp-abox-av2">
<div class="bcp-abox-txt"><p class="bcp-abox-revl">${esc(s.reviewerBox)} <a href="/${lang}/author/${esc(rev.slug)}">${t2h(rev.name)}</a>${revRole ? `<span> · ${t2h(revRole)}</span>` : ''}</p>${rev.bio ? `<p class="bcp-abox-bio">${t2h(rev.bio)}</p>` : ''}</div></div>` : ''}
</aside>`;

  const disc = `<aside class="bcp-disc"><div class="bcp-disc-head">${I.warn('bcp-ic16')}<span>${esc(s.discTitle)}</span><a href="${esc(s.discHref)}">${esc(s.discRead)} →</a></div>
<details class="bcp-disc-more"><summary><span class="bcp-more">${esc(s.more)}</span><span class="bcp-less">${esc(s.less)}</span>${I.chevDownB('bcp-ic14')}</summary></details>
<p class="bcp-disc-t">${esc(s.disc)}</p></aside>`;

  const socIcon = { fb: I.fbFill, tg: I.tgFill, x: I.xFill, tt: I.ttFill, yt: I.ytFill };
  const community = `<section class="bcp-com" data-md-skip><div class="bcp-com-in">
<h3 class="bcp-com-h">${esc(s.comTitle)} <span class="bcp-accent">${esc(s.comAccent)}</span>${s.comTail ? ` ${esc(s.comTail)}` : ''}</h3>
<p class="bcp-com-p">${esc(s.comDesc)}</p>
<div class="bcp-com-btns">${s.comBtns.map((b) => `<a href="${esc(b.href)}" target="_blank" rel="noopener" class="bcp-com-btn">${I.tgSolid('bcp-ic16')}<span>${esc(b.label)}</span></a>`).join('')}</div>
<div class="bcp-com-soc"><span>${esc(s.follow)}</span>${s.socials.map(([h, l, k]) => `<a href="${esc(h)}" target="_blank" rel="noopener" aria-label="${esc(l)}">${socIcon[k]('bcp-ic16')}</a>`).join('')}</div></div>
<img src="/assets/img/blog/mascot.webp" alt="BackComTrader mascot" width="300" height="300" loading="lazy" decoding="async" class="bcp-com-mascot"></section>`;

  const app = (extra) => `<div class="bcp-app${extra}" data-md-skip><p class="bcp-kicker bcp-kicker--plain">${esc(t.app ? t.app.kicker : 'BackComTrader App')}</p><p class="bcp-app-t">${t2h(t.app.title)}</p><p class="bcp-app-d">${t2h(t.app.desc)}</p>
<a href="${esc(t.app.href)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="blog_post_app" class="bc-cta bcp-app-btn">${t2h(t.app.cta)}${I.arrowR('bcp-ic16')}</a></div>`;

  const sideBrokers = `<section class="bcp-sbro"><p class="bcp-sbro-t"><span aria-hidden="true"></span>${esc(s.brokersTitle)}</p><ul>${SIDE_BROKERS.map((b) => `<li><a href="${b.slug === 'exness' ? 'https://one.toexness.com/a/bc1000' : `https://go.backcom.io/${b.slug}?utm_source=web-${lang}&amp;utm_medium=blog_post_brokers&amp;utm_campaign=broker-${b.slug}`}" target="_blank" rel="nofollow noopener sponsored">
<img src="${esc(b.logo)}" alt="${esc(b.name)}" width="36" height="36" loading="lazy"><span class="bcp-sbro-m"><span class="bcp-sbro-n">${esc(b.name)}</span><span class="bcp-sbro-r">${esc(offerLabel(b.slug, lang))}</span></span>${I.chevR('bcp-ic14 bcp-dim')}</a></li>`).join('')}</ul></section>`;

  const side = `<aside class="bcp-side" data-md-skip><div class="bcp-side-in">${app('')}${sideBrokers}<div class="bcp-side-sticky">${adSlot(t, lang, 'blog_post_ad')}</div></div></aside>`;

  // ---- related
  const rel = (p.related || []).map((r) => blog.posts.get(r)).filter(Boolean).slice(0, 3);
  while (rel.length < 3) {
    const pool = (cat ? blog.catPosts(cat.slug) : blog.all).filter((q) => q.slug !== p.slug && !rel.includes(q));
    if (!pool.length) break;
    rel.push(pool[0]);
  }
  // v3: related posts as a snap carousel of large cover cards (prev / next in blog.js [data-rel-carousel])
  const related = rel.length ? `<section aria-labelledby="bc-related-title" class="bcp-rel" data-rel-carousel>
<div class="bcp-rel-head"><div><p class="v3-kicker"><span class="v3-kicker__n">${BI(lang).keepReading} /</span>${esc(catLabel ? dec(catLabel) : s.related)}</p><h2 id="bc-related-title" class="bcp-rel-h">${esc(s.related)}</h2></div>
<div class="bcp-rel-ctl"><button type="button" class="bcp-rel-btn" data-rel-prev aria-label="${esc(s.prev)}">${I.prev('bcp-ic18')}</button><button type="button" class="bcp-rel-btn" data-rel-next aria-label="${esc(s.next)}">${I.next('bcp-ic18')}</button><a href="/${lang}/blog" class="bcp-rel-all">${esc(s.seeAll)}${I.arrowR('bcp-ic16')}</a></div></div>
<div class="bcp-rel-grid">${rel.map((q) => relCard(blog, q, s)).join('')}</div></section>` : '';

  // v3 reading layout: #bc-article holds the wide hero, then the 3-column reading grid (TOC rail | column | rail); the
  // mobile TOC chip floats (sticky) over the column. Reading progress, zoom and the TOC spy still key on #bc-article.
  const body = `<main id="main" tabindex="-1" class="bcp-main bcp-v3">
<div class="bcp-wrap">
<div aria-hidden="true" class="bcp-hero-bg"><span class="bcp-hero-glow"></span><span class="bcp-hero-dots"></span></div>
<div aria-hidden="true" class="bcp-progress"><div data-read-bar class="bcp-progress-bar"></div></div>
<article id="bc-article" class="bcp-article" data-read-minutes="${minutes}">
${head}
${tocMobile(tree, s, minutes)}
<div class="bcp-grid${tree.length ? '' : ' bcp-grid--notoc'}">
${tocDesktop(tree, s)}
<div class="bcp-col">
${summary}
<div data-bc-blog-body="1" data-bc-blog-cta="${(bodyHtml.match(/data-bc-blog="cta"/g) || []).length}" data-bc-blog-checker="${/data-bc-blog="checker"/.test(bodyHtml) ? 1 : 0}" data-bc-blog-tcx="${tcx ? 1 : 0}"><div class="bct-article">${bodyHtml}</div>${tcx}</div>
<dialog aria-label="${esc(s.zoom)}" class="bcz" data-md-skip data-zoom data-close-label="${esc(s.close)}" data-prev-label="${esc(s.zoomPrev)}" data-next-label="${esc(s.zoomNext)}"></dialog>
${feedback}
${authorBox}
${disc}
${community}
${app(' bcp-app--inline')}
</div>
${side}
</div>
</article>
${guideLinks.length ? `<nav class="bcp-guide-links" aria-label="${BI(lang).guidesAria}">
${guideLinks.map(({ url: href, title }) => `<a class="bcp-rel-all" href="${esc(href)}">${esc(title)}${I.arrowR('bcp-ic16')}</a>`).join('')}
</nav>` : ''}
${related}
</div>
</main>`;

  // ---- SEO (applied in blog.mjs through src/lib/seo.mjs applySeo): BlogPosting + FAQPage, breadcrumbs, article meta.
  // External sources linked in the body become the article's citations.
  const citations = [...new Set([...p.html.matchAll(/<a\b[^>]*?href="(https?:\/\/[^"]+)"/g)].map((m) => dec(m[1])).filter((h) => !NOT_CITATION.test(h) && !isHiddenHref(h)))].slice(0, 20);
  const authorObj = p.author === 'backcom' ? 'backcom' : { slug: p.author, name: auth.name || aName, image: aAvatarBox, jobTitle: auth.jobTitle || undefined, bio: auth.bio, sameAs: auth.sameAs };
  const seo = {
    type: 'article', pageType: 'WebPage', image: p.cover || undefined, imageAlt: p.coverAlt || p.title, imageWidth: p.cover ? 1920 : undefined, imageHeight: p.cover ? 1080 : undefined,
    published: p.publishedAt || p.published, modified: p.updatedAt || p.updated || p.published, section: catLabel ? dec(catLabel) : undefined, tags: p.tags.map(dec), author: aName,
    breadcrumbs: [{ name: dec(t.blogName), url: `/${lang}/blog` }, ...(cat ? [{ name: dec(cat.label), url: `/${lang}/blog/${cat.slug}` }] : []), { name: dec(p.title), url }],
    article: { type: 'BlogPosting', url, headline: dec(p.title), description: p.description || p.summary || '', image: p.cover ? [{ src: p.cover, w: 1920, h: 1080, alt: p.coverAlt || p.title }] : undefined,
      datePublished: p.publishedAt || p.published, dateModified: p.updatedAt || p.updated || p.published, author: authorObj, section: catLabel ? dec(catLabel) : undefined, keywords: p.tags.map(dec), citations },
    // FAQPage questions use the visible <summary> text (the source JSON-LD sometimes differs in quote marks)
    faq: (() => {
      const vis = [...bodyHtml.matchAll(/<summary>\s*<h3[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => dec(m[1].replace(/<[^>]+>/g, '').replace(/&#8217;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#039;|&#39;/g, "'")).trim());
      return vis.length === p.faq.length ? p.faq.map((f, i) => ({ q: vis[i] || f.q, a: f.a })) : p.faq;
    })(),
  };
  const headHtml = p.cover ? `<link rel="preload" as="image" href="${esc(p.cover)}" fetchpriority="high">` : '';

  const alternates = { [lang]: url };
  for (const [l, h] of Object.entries(p.alternates || {})) if (h && (l === 'vi' || l === 'en')) alternates[l] = h;
  return { url, body, head: headHtml, alternates, seo, title: p.seoTitle || p.title, description: p.description || p.summary || '' };
}
export function adSlot(t, lang, trackId) {
  const ad = t.ad || {};
  // Exness signup = the owner's partner link (docs/DECISIONS.md "Exness partner codes"); go.backcom.io links keep their utm_medium
  const href = (ad.href || 'https://one.toexness.com/a/bc1000').replace(/utm_medium=[^&]+/, `utm_medium=${trackId}`);
  return `<div class="bcx-adslot"><div class="bcx-adlabel" data-adtip><p>${esc(ad.label || '')}</p>
<button type="button" aria-label="${esc(ad.info || '')}" aria-expanded="false" class="bcx-adinfo">${I.info('bcp-ic16')}</button>
<div role="tooltip" data-nosnippet class="bcx-adtip" hidden><p class="bcx-adtip-t">${I.warn2('bcp-ic15')}${esc(ad.tipTitle || '')}</p><p class="bcx-adtip-b">${esc(ad.tipBody || '')}</p></div></div>
<a href="${esc(href)}" target="_blank" rel="nofollow noopener sponsored" data-track="cta_click" data-track-id="${esc(trackId)}" class="bcx-ad" data-ad-lang="${lang}">
<span class="bcx-ad-top"><img src="/assets/img/brand/logo-backcomtrader-on-dark.png" alt="BackComTrader" width="104" height="16" loading="lazy" class="bcx-ad-logo"><span aria-hidden="true" class="bcx-ad-x">×</span><img src="/assets/img/blog/exness.jpeg" alt="Exness" width="26" height="26" loading="lazy" class="bcx-ad-ex"></span>
<span class="bcx-ad-img"><img src="/assets/img/blog/ad-exness-a-${lang}.webp" alt="${esc(ad.alt || '')}" width="600" height="900" loading="lazy" decoding="async" data-ad-img></span></a></div>`;
}

function relCard(blog, q, s) {
  const c = blog.primaryCat(q);
  return `<a href="/${blog.lang}/${esc(q.slug)}" class="bcx-card bcx-card--rel">
<img ${coverAttrs(q, 'auto, (max-width:639px) 112px, (max-width:1023px) calc(50vw - 34px), (max-width:1279px) calc(33.33vw - 30px), 398px')} alt="${esc(q.coverAlt || q.title)}" width="768" height="432" loading="lazy" decoding="async" class="bcx-card-img">
<span class="bcx-card-body"><span class="bcx-card-meta">${c ? `<span class="bcx-card-cat"><span aria-hidden="true" class="bcx-dot" style="background:${esc(c.dot || c.color)}"></span>${t2h(c.label)}</span><span aria-hidden="true">·</span>` : ''}<span>${fmtSlash(q.published)}</span></span>
<span class="bcx-card-title">${t2h(q.title)}</span>
<span class="bcx-card-ex">${t2h(excerptLong(q))}</span>
<span class="bcx-card-min">${I.clock('bcp-ic14')}${q.listMinutes} ${esc(s.minRead)}</span></span></a>`;
}
