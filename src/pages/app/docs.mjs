// BackComTrader /app — Documentation centre (source /dashboard/docs/**). Ledger APP-43…APP-46, APP-123.
// Articles render server-side from the captured docs namespace (13 sections of typed blocks). Blocks of type "live"
// (networks, rates, guides, check-in, vouchers) are filled at runtime from the same APIs (tools.js, docs runtime).
// Exchange guides are built from our own broker data (src/data/brokers.json, 19 partners) + the guide templates.
// Source screenshots inside articles carry the old lime UI, so they are not shipped: each figure keeps its caption
// in a framed placeholder until the screenshots are re-shot from this app (docs/DECISIONS.md, raster artwork rule).
import { appPage, both, forLangs, appBrand, PARTNERS } from './_shell.mjs';
import { T, esc, icon, readJSON, muse, KIT_CSS, KIT_JS, link } from './tools-kit.mjs';
import { isSupported, kindSupported } from '../../config/brokers.mjs';
import { SECTIONS, FOLDERS, CRYPTO_RE, TELEGRAM_DOC } from './_docs-v2.mjs';

const SRC = { en: readJSON('docs/research/rea/app/i18n-en.json')['dashboard/docs'], vi: readJSON('docs/research/rea/app/i18n-vi.json')['dashboard/docs'] };
// App v2 (docs/DECISIONS.md "Supported brokers"): while no crypto venue is supported, Quick Start / How Rebates Work /
// Connecting use the forex-broker articles of _docs-v2.mjs, the folder blurbs follow, and every other article drops its
// crypto-only blocks and list / step / FAQ items. The source text stays in docs/research (internal, not shipped).
if (!kindSupported('crypto')) {
  const off = (x) => CRYPTO_RE.test(typeof x === 'string' ? x : JSON.stringify(x));
  for (const l of ['en', 'vi']) {
    const D0 = SRC[l]; if (!D0) continue;
    const secs = Object.values(D0.sections || {});
    D0.sections = secs.map((s) => {
      if (SECTIONS[l][s.id]) return SECTIONS[l][s.id];
      const blocks = [];
      for (const b of s.blocks || []) {
        if (b.t === 'list' || b.t === 'steps' || b.t === 'faq') { const items = b.items.filter((it) => !off(it)); if (items.length) blocks.push({ ...b, items }); continue; }
        if (b.t === 'live' || !off(b)) blocks.push(b);
      }
      // a heading left with nothing under it before the next heading is dropped too
      const clean = blocks.filter((b, i) => b.t !== 'h' || (blocks[i + 1] && blocks[i + 1].t !== 'h'));
      return { ...s, lead: s.lead && off(s.lead) ? '' : s.lead, blocks: clean };
    });
    D0.folders = (D0.folders || []).map((f) => (FOLDERS[l][f.id] ? { ...f, desc: FOLDERS[l][f.id] } : f));
  }
}
// Telegram: the article for our bot (server/lib/telegram-bot.mjs) in every mode; the captured one describes the old site's bot.
for (const l of ['en', 'vi']) {
  const D0 = SRC[l]; if (!D0) continue;
  D0.sections = (Array.isArray(D0.sections) ? D0.sections : Object.values(D0.sections || {})).map((s) => (s.id === 'telegram' ? TELEGRAM_DOC[l] : s));
}
// Owner 2026-12-17: deposits / withdrawals are hidden for now (money goes straight to the broker). The guide drops the Balance,
// Withdraw and Withdrawal wallets articles, the "Wallet & Withdrawals" folder, and every block / list item / step / FAQ item that
// talks about withdrawing, wallets, balances or the transaction history. The source text stays in docs/research.
const PAYOUT_ID = new Set(['balance', 'withdraw', 'wallets', 'referral']); // 'referral': customer referral closed (owner 2026-12-21)
const REFERRAL_RE = /\/dashboard\/referral|docs\/referral|\/app\/referral|referral (?:code|reward|page|program)|mã giới thiệu của bạn|thưởng giới thiệu|trang giới thiệu|chương trình giới thiệu/i;
const PAYOUT_RE = /withdraw|rút tiền|lệnh rút|ví rút|ví usdt|usdt wallet|\bwallets?\b|số dư|\bbalance\b|transaction history|lịch sử giao dịch|\/dashboard\/(?:transactions|withdraw)|settings\/wallets|payout/i;
for (const l of ['en', 'vi']) {
  const D0 = SRC[l]; if (!D0) continue;
  const off = (x) => { const t = typeof x === 'string' ? x : JSON.stringify(x); return PAYOUT_RE.test(t) || REFERRAL_RE.test(t); };
  D0.sections = D0.sections.filter((x) => !PAYOUT_ID.has(x.id)).map((x) => {
    const blocks = [];
    for (const b of x.blocks || []) {
      if (b.t === 'list' || b.t === 'steps' || b.t === 'faq') { const items = b.items.filter((it) => !off(it)); if (items.length) blocks.push({ ...b, items }); continue; }
      if (b.t === 'live' && b.k === 'networks') continue;
      if (!off(b)) blocks.push(b);
    }
    const clean = blocks.filter((b, i) => b.t !== 'h' || (blocks[i + 1] && blocks[i + 1].t !== 'h'));
    // lead: keep only the sentences that do not talk about payouts
    const lead = String(x.lead || '').split(/(?<=[.!?])\s+/).filter((t) => t && !off(t)).join(' ');
    return { ...x, lead, blocks: clean };
  });
  D0.folders = (D0.folders || []).filter((f) => f.id !== 'wallet').map((f) => (f.id === 'rewards' ? { ...f, items: (f.items || []).filter((i) => i !== 'referral'), title: String(f.title || '').replace(/s*&s*(Giới Thiệu|Referralw*)/i, ''), desc: String(f.desc || '').replace(/,? (và|and) (giới thiệu bạn bè|referrals?)/i, '') } : f));
}
const BROKERS = readJSON('src/data/brokers.json').brokers;
const FOLDER_IC = { start: 'bolt', rebates: 'arrows', exchanges: 'layers', wallet: 'wallet', account: 'shield', rewards: 'gift', help: 'support' };
const CSS = [KIT_CSS];
const JS = [KIT_JS];
const NS = []; // the client strings docs pages need come from #pk-i18n (strings() below), not the whole source namespace

const D = (lang) => SRC[lang] || SRC.en;
const interp = (s, v = {}) => String(s ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in v ? v[k] : m));
const tx = (s) => appBrand(String(s ?? '')); // app rule: every standalone "Backcom" is the company (_shell.mjs)

// Inline markdown used by the docs blocks: **bold**, *em*, [text](/dashboard/...) links (mapped to /app routes).
const ROUTE_MAP = [
  [/^\/dashboard\/exchanges\/connect/, '/rebates/connect'], [/^\/dashboard\/exchanges(?=$|[?#])/, kindSupported('crypto') ? '/rebates/crypto' : '/rebates/forex'], [/^\/dashboard\/exchanges\//, kindSupported('crypto') ? '/rebates/crypto/' : '/rebates/forex/'],
  [/^\/dashboard\/forex-exchanges/, '/rebates/forex'], [/^\/dashboard\/transactions/, '/rebates/transactions'], [/^\/dashboard\/withdraw/, '/rebates/withdraw'],
  [/^\/dashboard\/tasks/, '/rewards/tasks'], [/^\/dashboard\/rewards/, '/rewards/shop'], [/^\/dashboard\/campaigns/, '/events'],
  [/^\/dashboard\/support\/create/, '/support/new'], [/^\/dashboard\/install-app/, '/install'], [/^\/dashboard(?=\/|$)/, ''],
];
export function mapHref(lang, href) {
  // source public auth pages (/login, /register, /forgot-password, /auth/<step>) live under the app prefix here
  const au = href.match(/^\/(?:auth\/)?(login|register|forgot-password|reset-password|verify-email|complete-profile)(?=$|[?#])(.*)$/);
  if (au) return link(lang, '/' + au[1]) + au[2];
  if (!href.startsWith('/dashboard')) return href;
  const [p, q = ''] = href.split(/(?=[?#])/);
  for (const [re, to] of ROUTE_MAP) if (re.test(p)) return link(lang, (p.replace(re, to) || '/dashboard')) + q;
  return link(lang, p) + q;
}
function md(lang, s) {
  let h = esc(tx(s));
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, href) => `<a href="${esc(mapHref(lang, href.replace(/&amp;/g, '&')))}">${txt}</a>`);
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return h;
}

let fig = 0;
function block(lang, b, toc) {
  switch (b.t) {
    case 'h': { const id = `s-${toc.length + 1}`; toc.push({ id, x: tx(b.x) }); return `<h2 id="${id}" class="dc-h">${md(lang, b.x)}</h2>`; }
    case 'p': return `<p class="dc-p">${md(lang, b.x)}</p>`;
    case 'list': return `<ul class="dc-list">${b.items.map((x) => `<li>${md(lang, x)}</li>`).join('')}</ul>`;
    case 'note': return `<div class="dc-note is-${esc(b.tone || 'info')}">${icon(b.tone === 'warn' ? 'alert' : 'checkCircle')}<p>${md(lang, b.x)}</p></div>`;
    case 'steps': return `<ol class="dc-steps" start="${b.start || 1}">${b.items.map((s, i) => `<li class="dc-step"><span class="pk-num">${(b.start || 1) + i}</span><div class="pk-minw0"><h3 class="dc-step-h">${md(lang, s.h)}</h3><p class="dc-p">${md(lang, s.x)}</p></div></li>`).join('')}</ol>`;
    case 'img': { fig += 1; return `<figure class="dc-fig"><div class="dc-fig-ph" role="img" aria-label="${esc(tx(b.alt || ''))}">${icon('layers')}<span>${esc(tx(b.alt || ''))}</span></div>${b.caption ? `<figcaption>${md(lang, b.caption)}</figcaption>` : ''}</figure>`; }
    case 'live': return `<div class="dc-live" data-dc-live="${esc(b.k)}"><p class="dc-live-badge">${icon('chartLine')}${esc(D(lang).live.badge)}</p><div class="dc-live-body"><p class="pk-hint">${esc(D(lang).live.loading)}</p></div></div>`;
    case 'faq': return `<div class="dc-faq">${b.items.map((f) => `<details class="pk-acc"><summary>${md(lang, f.q)}${icon('chevronDown')}</summary><div class="pk-acc-b"><p class="dc-p">${md(lang, f.a)}</p></div></details>`).join('')}</div>`;
    default: return '';
  }
}

function folders(lang) { return D(lang).folders; }
function sectionById(lang, id) { return D(lang).sections.find((s) => s.id === id); }
function folderOf(lang, id) { return folders(lang).find((f) => f.items.includes(id)); }
const order = (lang) => folders(lang).flatMap((f) => f.items);

function sideNav(lang, current) {
  const t = T(lang);
  const fl = folders(lang).map((f) => {
    const items = f.id === 'exchanges'
      ? `<li><a class="dc-nav-a${current === 'exchanges' ? ' is-on' : ''}" href="${link(lang, '/docs/exchanges')}">${esc(D(lang).folders_ui.all_guides)}</a></li>`
      : f.items.map((id) => { const s = sectionById(lang, id); return s ? `<li><a class="dc-nav-a${current === id ? ' is-on' : ''}" href="${link(lang, `/docs/${id}`)}"${current === id ? ' aria-current="page"' : ''}>${esc(tx(s.title))}</a></li>` : ''; }).join('');
    return `<li class="dc-nav-f"><p class="dc-nav-h">${icon(FOLDER_IC[f.id] || 'book')}${esc(tx(f.title))}</p><ul>${items}</ul></li>`;
  }).join('');
  return `<ul class="dc-nav">${fl}</ul>`;
}

function crumbs(lang, parts) {
  const t = T(lang);
  return `<nav class="pk-crumbs is-xs" aria-label="Breadcrumb"><a href="${link(lang, '/docs')}">${esc(t('dashboard/docs:title'))}</a>${parts.map((p) => `${icon('chevronRight')}${p.href ? `<a href="${p.href}">${esc(p.x)}</a>` : `<span aria-current="page">${esc(p.x)}</span>`}`).join('')}</nav>`;
}

function search(lang) {
  const t = T(lang);
  return `<label class="pk-search dc-search">${icon('search')}<input type="search" data-dc-search placeholder="${esc(t('dashboard/docs:search'))}" aria-label="${esc(t('dashboard/docs:search'))}"></label><div class="dc-results" data-dc-results hidden></div>`;
}

// ---------------------------------------------------------------- index
function indexBody(lang) {
  const t = T(lang);
  const ui = D(lang).folders_ui;
  const guides = guideList();
  const card = (f, wide = false) => {
    const items = f.id === 'exchanges'
      ? `<div class="dc-logos">${guides.slice(0, 6).map((g) => `<img src="${esc(g.logo)}" alt="${esc(g.name)}" width="28" height="28" loading="lazy">`).join('')}<span class="dc-logos-n">${esc(interp(ui.guides_count, { n: guides.length }))}</span></div>`
      : `<ul class="dc-fitems">${f.items.map((id) => { const s = sectionById(lang, id); return s ? `<li><a href="${link(lang, `/docs/${id}`)}">${esc(tx(s.title))}${icon('chevronRight')}</a></li>` : ''; }).join('')}</ul>`;
    const foot = f.id === 'exchanges'
      ? `<a class="dc-fopen" href="${link(lang, '/docs/exchanges')}">${esc(ui.all_guides)}${icon('arrowRight')}</a>`
      : `<a class="dc-fopen" href="${link(lang, `/docs/${f.items[0]}`)}">${esc(interp(ui.open, { n: f.items.length }))}${icon('arrowRight')}</a>`;
    return `<section class="ap-card dc-folder${wide ? ' is-wide' : ''}"><div class="dc-fhead"><span class="pk-icsq is-40">${icon(FOLDER_IC[f.id] || 'book')}</span><div class="pk-minw0"><h2 class="dc-ft">${esc(tx(f.title))}</h2><p class="dc-fd">${esc(tx(f.desc))}</p></div></div>${items}${foot}</section>`;
  };
  const fl = folders(lang);
  return `<div class="ap-page dc" data-dc="index">
<section class="ap-card dc-hero"><span class="dc-hero-glow" aria-hidden="true"></span><h1 class="dc-hero-h">${esc(t('dashboard/docs:title'))}</h1><p class="dc-hero-s">${esc(t('dashboard/docs:subtitle'))}</p>${search(lang)}</section>
<div class="dc-grid">${fl.slice(0, -1).map((f) => card(f)).join('')}${card(fl[fl.length - 1], true)}</div>
</div>`;
}

// ---------------------------------------------------------------- article
function articleBody(lang, id) {
  const t = T(lang);
  const s = sectionById(lang, id);
  const f = folderOf(lang, id);
  const toc = [];
  fig = 0;
  const html = s.blocks.map((b) => block(lang, b, toc)).join('\n');
  const ord = order(lang);
  const i = ord.indexOf(id);
  const prev = i > 0 ? sectionById(lang, ord[i - 1]) : null;
  const next = i < ord.length - 1 ? sectionById(lang, ord[i + 1]) : null;
  const ui = D(lang).folders_ui;
  const pn = `<nav class="dc-pn">${prev ? `<a class="ap-card dc-pn-a" href="${link(lang, `/docs/${prev.id}`)}"><span class="dc-pn-l">${icon('chevronLeft')}${esc(ui.prev)}</span><span class="dc-pn-t">${esc(tx(prev.title))}</span></a>` : '<span></span>'}${next ? `<a class="ap-card dc-pn-a is-next" href="${link(lang, `/docs/${next.id}`)}"><span class="dc-pn-l">${esc(ui.next)}${icon('chevronRight')}</span><span class="dc-pn-t">${esc(tx(next.title))}</span></a>` : ''}</nav>`;
  return `<div class="ap-page dc dc-wrap" data-dc="article" data-id="${esc(id)}">
${crumbs(lang, [{ x: tx(f.title), href: link(lang, `/docs/${f.items[0]}`) }, { x: tx(s.title) }])}
<div class="dc-layout"><aside class="dc-side"><div class="dc-side-in">${sideNav(lang, id)}</div></aside>
<article class="dc-article"><details class="ap-card dc-mnav"><summary>${icon('book')}${esc(t('dashboard/docs:title'))}${icon('chevronRight')}</summary><div class="dc-mnav-b">${sideNav(lang, id)}</div></details>
<p class="pk-eyebrow">${esc(tx(f.title))}</p><h1 class="dc-h1">${esc(tx(s.title))}</h1>${s.lead ? `<p class="dc-lead">${md(lang, s.lead)}</p>` : ''}
<div class="dc-body">${html}</div>${pn}</article></div>
</div>`;
}

// ---------------------------------------------------------------- exchange guides
function guideList() {
  // Supported-venues switch (docs/DECISIONS.md, src/config/brokers.mjs): guides of hidden venues are not built or linked.
  return Object.values(BROKERS).filter((b) => isSupported(b.slug)).map((b) => {
    const e = b.i18n.en || b.i18n.vi; const v = b.i18n.vi || e;
    const rate = (o) => { const m = String((o.offer || [])[2] || '').match(/(up to |≈ )?(\$?[\d.]+(?:%|\/lot)?)/); return m ? m[2].replace(/(\$[\d.]+)\$[\d.]+/, '$1') : ''; };
    return { slug: b.slug, kind: b.kind, name: e.name, logo: e.logo, signup: { en: e.signup, vi: v.signup }, code: e.code, rate: rate(e), offer: { en: e.offer || [], vi: v.offer || [] }, prosCons: { en: e.prosCons, vi: v.prosCons }, url: { en: e.url, vi: v.url } };
  });
}

function guidesIndex(lang) {
  const t = T(lang);
  const g = guideList();
  const live = D(lang).live;
  const grp = (kind, title) => !g.some((x) => x.kind === kind) ? '' : `<section class="dc-ggroup"><h2 class="pk-h2">${esc(title)}</h2><div class="dc-gcards">${g.filter((x) => x.kind === kind).map((x) => `<a class="ap-card dc-gcard" href="${link(lang, `/docs/exchanges/${x.slug}`)}"><img src="${esc(x.logo)}" alt="" width="36" height="36" loading="lazy"><span class="dc-gname">${esc(x.name)}</span><span class="dc-grate">${esc(x.rate)}</span></a>`).join('')}</div></section>`;
  const title = D(lang).exchange_guide.breadcrumb;
  return `<div class="ap-page dc dc-wrap" data-dc="guides">
${crumbs(lang, [{ x: tx(title) }])}
<header class="pk-head"><div class="pk-head-l"><h1 class="pk-h1">${esc(lang === 'vi' ? 'Hướng Dẫn Theo Sàn' : 'Exchange Guides')}</h1><p class="pk-sub">${esc(tx(D(lang).folders.find((f) => f.id === 'exchanges').desc))}</p></div></header>
${grp('crypto', live.crypto_group)}${grp('forex', live.forex_group)}
</div>`;
}

function guidePage(lang, x) {
  const t = T(lang);
  const G = x.kind === 'forex' ? { ...D(lang).exchange_guide, ...D(lang).forex_guide } : D(lang).exchange_guide;
  // owner partner links + codes (docs/PARTNER-CODES.md; Exness bc1000, XM BACKCOMTRADER (client link pending owner), Vantage backcomtrader) override the site data
  if (PARTNERS[x.slug]) x = { ...x, code: PARTNERS[x.slug].code };
  const v = { exchange: x.name, code: x.code, total: x.rate.replace('%', ''), label: x.slug === 'hfm' ? 'Wallet ID' : x.slug === 'xm' ? 'Client ID' : '' };
  const idFlow = (x.slug === 'hfm' || x.slug === 'xm') ? D(lang).forex_guide.id_flow : null;
  const S = idFlow ? { ...G, ...idFlow, uid_steps: idFlow.uid_steps.map((s) => s.replace('{{where}}', idFlow.where[x.slug])) } : G;
  const steps = (arr) => `<ol class="dc-steps is-sm">${arr.map((s, i) => `<li class="dc-step"><span class="pk-num">${i + 1}</span><p class="dc-p">${esc(tx(interp(s, v)))}</p></li>`).join('')}</ol>`;
  const toc = [];
  const h = (txt) => { const id = `g-${toc.length + 1}`; toc.push({ id, x: txt }); return `<h2 id="${id}" class="dc-h">${esc(txt)}</h2>`; };
  const pc = x.prosCons && x.prosCons[lang];
  const pros = pc && (pc.pros || pc.pro || []);
  const cons = pc && (pc.cons || pc.con || []);
  const proscons = Array.isArray(pros) && pros.length ? `${h(G.wp_proscons)}<div class="dc-two"><div class="ap-card dc-pc is-pro"><p class="dc-pc-h">${esc(G.wp_pros)}</p><ul>${pros.map((p) => `<li>${icon('checkCircle')}${esc(tx(typeof p === 'string' ? p : p.text || ''))}</li>`).join('')}</ul></div><div class="ap-card dc-pc is-con"><p class="dc-pc-h">${esc(G.wp_cons)}</p><ul>${(cons || []).map((p) => `<li>${icon('xCircle')}${esc(tx(typeof p === 'string' ? p : p.text || ''))}</li>`).join('')}</ul></div></div>` : '';
  const uid = x.kind === 'crypto'
    ? `${h(interp(G.uid_title, v))}<div class="dc-two"><div class="ap-card dc-uid"><p class="pk-eyebrow is-muted is-xs">${esc(G.uid_app)}</p>${steps(G.uid_app_steps)}</div><div class="ap-card dc-uid"><p class="pk-eyebrow is-muted is-xs">${esc(G.uid_web)}</p>${steps(G.uid_web_steps)}</div></div><div class="dc-note is-info">${icon('checkCircle')}<p>${esc(tx(interp(G.uid_note, v)))}</p></div>`
    : `${h(interp(S.uid_title, v))}${steps(S.uid_steps)}<div class="dc-note is-info">${icon('checkCircle')}<p>${esc(tx(interp(S.uid_note, v)))}</p></div>`;
  const connectHref = link(lang, `/rebates/connect?type=${x.kind}`);
  const others = guideList().filter((o) => o.slug !== x.slug && o.kind === x.kind).slice(0, 6);
  const faqItems = (S.faq || G.faq).map((f) => `<details class="pk-acc"><summary>${esc(tx(interp(f.q, v)))}${icon('chevronDown')}</summary><div class="pk-acc-b"><p class="dc-p">${esc(tx(interp(f.a, v)))}</p></div></details>`).join('');
  return `<div class="ap-page dc dc-wrap" data-dc="guide" data-slug="${esc(x.slug)}">
${crumbs(lang, [{ x: tx(D(lang).exchange_guide.breadcrumb), href: link(lang, '/docs/exchanges') }, { x: x.name }])}
<article class="dc-article is-guide">
<section class="ap-card dc-ghero"><div class="dc-ghero-top"><img class="dc-glogo" src="${esc(x.logo)}" alt="" width="56" height="56"><div class="pk-minw0"><h1 class="dc-h1 is-guide">${esc(tx(interp(G.page_title, v)))}</h1><p class="dc-lead">${esc(tx(interp(S.lead || G.lead, v)))}</p></div>
<div class="dc-gtotal"><p class="pk-eyebrow is-muted is-xs">${esc(G.total)}</p><p class="dc-gtotal-v">${esc(x.rate)}</p></div></div>
<a class="ap-btn is-sm" href="${connectHref}">${esc(tx(interp(G.cta_connect || D(lang).exchange_guide.cta_connect, v)))}${icon('arrowRight')}</a></section>
${h(tx(interp(S.register_title || G.register_title, v)))}${steps(S.register_steps || G.register_steps)}
<div class="dc-note is-info">${icon('checkCircle')}<p>${esc(tx(G.wp_incognito || D(lang).exchange_guide.wp_incognito))}</p></div>
<div class="dc-reg"><a class="ap-btn-ghost is-sm" href="${esc((PARTNERS[x.slug] || {}).href || x.signup[lang])}" target="_blank" rel="noopener sponsored">${esc(tx(interp(D(lang).exchange_guide.open_register, v)))}${icon('external')}</a><span class="dc-refcode">${esc(D(lang).exchange_guide.ref_code)} <code>${esc(x.code)}</code></span></div>
${h(tx(interp(S.existing_title || G.existing_title, v)))}<p class="dc-p">${esc(tx(interp(S.existing_text || G.existing_text, v)))}</p><ul class="dc-list">${(S.existing_options || G.existing_options).map((o) => `<li>${esc(tx(interp(o, v)))}</li>`).join('')}</ul>
<div class="dc-note is-warn">${icon('alert')}<p>${esc(tx(interp(S.existing_warn || G.existing_warn, v)))}</p></div>
${uid}
${h(tx(interp(S.connect_title || G.connect_title, v)))}${steps(S.connect_steps || G.connect_steps)}<a class="dc-cta" href="${connectHref}">${esc(tx(interp(D(lang).exchange_guide.cta_connect, v)))}${icon('arrowRight')}</a>
${h(G.rates_title)}<p class="dc-p">${esc(tx(interp(G.rates_text, v)))}</p><ul class="dc-list">${x.offer[lang].slice(0, 6).filter((o) => !/CFD|IB|đối tác|partner/i.test(o)).map((o) => `<li>${esc(tx(o.replace(/(\$[\d.]+)\$[\d.]+/, '$1')))}</li>`).join('')}</ul>
${proscons}
${h(G.faq_title)}<div class="dc-faq">${faqItems}</div>
<p class="dc-full"><a href="${esc(x.url[lang] || '#')}">${esc(G.wp_full.replace('backcom.io', 'BackComTrader'))}${icon('external')}</a></p>
<section class="dc-others"><h2 class="pk-eyebrow is-muted is-xs">${esc(G.others)}</h2><div class="dc-gcards is-sm">${others.map((o) => `<a class="ap-card dc-gcard" href="${link(lang, `/docs/exchanges/${o.slug}`)}"><img src="${esc(o.logo)}" alt="" width="28" height="28" loading="lazy"><span class="dc-gname">${esc(o.name)}</span><span class="dc-grate">${esc(o.rate)}</span></a>`).join('')}</div></section>
</article></div>`;
}

export default async (ctx) => {
  const out = [];
  const strings = (lang) => { const o = { 'dashboard/docs:no_results': tx(D(lang).no_results) }; for (const [k, v] of Object.entries(D(lang).folders_ui)) o[`dashboard/docs:folders_ui.${k}`] = tx(v); for (const [k, v] of Object.entries(D(lang).live)) o[`dashboard/docs:live.${k}`] = tx(v); if (!kindSupported('crypto')) for (const k of Object.keys(o)) if (CRYPTO_RE.test(o[k])) delete o[k]; return `<script type="application/json" id="pk-i18n">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`; };
  const page = (lang, path, title, body) => appPage(ctx, { wrap: false, lang, path, title, body: body + strings(lang), css: CSS, modules: JS, i18n: NS, bodyClass: 'dc-page' });
  out.push(...both((lang) => page(lang, '/docs', T(lang)('dashboard/docs:title'), indexBody(lang))));
  for (const s of SRC.en.sections) out.push(...both((lang) => page(lang, `/docs/${s.id}`, `${tx(sectionById(lang, s.id).title)} | ${T(lang)('dashboard/docs:title')}`, articleBody(lang, s.id))));
  out.push(...both((lang) => page(lang, '/docs/exchanges', `${lang === 'vi' ? 'Hướng Dẫn Theo Sàn' : 'Exchange Guides'} | ${T(lang)('dashboard/docs:title')}`, guidesIndex(lang))));
  for (const x of guideList()) out.push(...both((lang) => page(lang, `/docs/exchanges/${x.slug}`, tx(interp((x.kind === 'forex' ? D(lang).forex_guide : D(lang).exchange_guide).page_title, { exchange: x.name })), guidePage(lang, x))));
  // search index + guide list for the client (search box, live "rates"/"guides" blocks)
  await forLangs((lang) => {
    const idx = [];
    for (const f of folders(lang)) for (const id of f.items) {
      const sec = sectionById(lang, id); if (!sec) continue;
      const text = sec.blocks.map((b) => [b.x, b.h, ...(b.items || []).map((i) => (typeof i === 'string' ? i : [i.h, i.x, i.q, i.a].join(' ')))].join(' ')).join(' ').replace(/\*\*|\[|\]\([^)]*\)/g, '').replace(/\s+/g, ' ');
      idx.push({ href: link(lang, `/docs/${id}`), title: tx(sec.title), folder: tx(f.title), text: tx(text).slice(0, 2400) });
    }
    for (const x of guideList()) idx.push({ href: link(lang, `/docs/exchanges/${x.slug}`), title: tx(interp((x.kind === 'forex' ? D(lang).forex_guide : D(lang).exchange_guide).page_title, { exchange: x.name })), folder: tx(D(lang).exchange_guide.breadcrumb), text: x.name });
    out.push({ url: link(lang, '/docs/search.json'), html: JSON.stringify(idx) });
    out.push({ url: link(lang, '/docs/guides.json'), html: JSON.stringify(guideList().map((x) => ({ slug: x.slug, kind: x.kind, name: x.name, logo: x.logo, rate: x.rate, href: link(lang, `/docs/exchanges/${x.slug}`) }))) });
  });
  return out;
};
