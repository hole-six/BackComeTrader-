// T1 — static pages built from the source's server-rendered markup (src/data/{lang}/static/<key>.json, produced by
// devtools/T1-twc.cjs): about, brand assets, contact, partner, community, rebate signup (+ thank-you), referral, VIP,
// copy trading, media kit. Utility class lists were re-expressed as named st-* classes (CSS in home.css, @twc region).
import { esc, data, meta, PAGES, img, seoPage, stepsFromHtml, linksFromHtml, brokersFromData, socialsStatic, hiddenVenue, isHiddenHref, isHiddenPath, SOCIAL, SOCIALS } from './_shared.mjs';
import { consultConfig, consultChannels } from '../../layout/chrome.mjs';
import { howTo, itemList, financialService } from '../../lib/seo.mjs';
import { PARTNER_CODES, PARTNER_GO } from '../../config/brand.mjs';
import { exnessVideos, brokerVideos, ibBlock } from '../../lib/broker-videos.mjs';

const KEYS = ['about', 'brand', 'contact', 'partner', 'community', 'signup', 'signupOk', 'referral', 'vip', 'copy', 'mediakit', 'cryptocodes'];

// /{lang}/go/{telegram,zalo,whatsapp} are local static redirect pages (chrome-routes.mjs); the remaining server redirects
// of backcom.io (no local page) point straight at their targets.
const GO = {
  // our Facebook page (docs/DECISIONS.md "Socials", 2026-12-02; src/config/brand.mjs SOCIALS)
  '/vi/go/facebook': SOCIAL.facebook, '/en/go/facebook': SOCIAL.facebook,
  '/vi/contact': '/vi/contact-us', '/en/contact': '/en/contact-us',
};
// (?<![\w.-]): only a URL that starts here, never the tail of an already local /assets/img/home/brand/... path (the media kit
// download was rewritten twice to /assets/img/home/assets/img/home/brand/kit/... and 404ed)
const ASSET = /(?<![\w.-])(https?:\/\/(?:www\.)?backcom\.io)?\/(?:brand|brokers|wp-content\/uploads|media)\/[^\s"'),]+/g;

export function localize(html) {
  return html
    .replace(/(\s(?:src|srcset|poster|href|data-src)=")([^"]*)"/g, (m, a, v) => a + v.replace(ASSET, (u) => img(u)) + '"')
    .replace(/url\(([^)]+)\)/g, (m, v) => 'url(' + v.replace(/&quot;|"|'/g, '').replace(ASSET, (u) => img(u)) + ')')
    .replace(/href="https?:\/\/(?:www\.)?backcom\.io(\/(?:vi|en)(?:\/[^"]*)?)"/g, 'href="$1"')
    .replace(/href="(\/(?:vi|en)\/(?:go\/[a-z]+|contact))\/?"/g, (m, p) => `href="${GO[p] || p}"`)
    .replace(/href="\/(vi|en)\/"/g, 'href="/$1"');
}

// page specific wiring of the server markup to home.js behaviours
function wire(key, lang, html, ctx) {
  // CountUp (module 9753) server markup <span><span class=sr-only>V</span><span aria-hidden>V</span></span> -> core.js [data-countup]
  html = html.replace(/<span><span class="sr-only">([^<]*\d[^<]*)<\/span><span aria-hidden="true">\1<\/span><\/span>/g, (m, v) => `<span data-countup="${v}">${v}</span>`);
  if (key === 'cryptocodes') {
    // /en/backcom-<exchange> 301-redirects to /en/exchange/<exchange> on the source; link the target directly.
    html = html.replace(/href="\/en\/backcom-([a-z0-9-]+)"/g, 'href="/en/exchange/$1"')
      // referral-code buttons (source CodeCopy component): copy the code, data-state idle -> copied
      .replace(/<button type="button" data-state="idle"([^>]*)><span class="([^"]*)">([^<]+)<\/span>/g,
        (m, a, c, code) => `<button type="button" data-state="idle" data-cc-copy="${code}" aria-label="Copy referral code ${code}"${a}><span class="${c}">${code}</span>`);
  }
  if (key === 'signup') {
    const c = data(ctx, lang, 'consult');
    const cfg = c ? consultConfig(lang, 'page', { thanks: PAGES.signupOk[lang] }) : {};
    html = html.replace('<form class="bcf-form"', `<form class="bcf-form" action="/api/consult" method="post" novalidate data-consult='${esc(JSON.stringify(cfg))}'`);
  }
  if (key === 'brand') {
    for (const cb of data(ctx, lang, 'brandcopy') || []) {
      html = html.replace(`aria-label="${esc(cb.label)}"`, `aria-label="${esc(cb.label)}" data-cb='${esc(JSON.stringify({ text: cb.text, idle: cb.idle, done: cb.done, failed: cb.failed }))}'`);
    }
  }
  if (key === 'partner') {
    const c = data(ctx, lang, 'partnerform');
    if (c) html = html.replace(/<form class="([^"]*)"/, `<form class="$1" action="/api/consult" method="post" data-partner-form='${esc(JSON.stringify(c.copy))}' data-channels='${esc(JSON.stringify(consultChannels(lang)))}' data-ok="pt-form-ok"`);
  }
  if (key === 'community') html = communitySupported(html);
  return socialsStatic(upgrade(key, lang, html));
}

// Community page (docs/DECISIONS.md "Socials" + "Supported brokers", 2026-12-02): the "latest videos" feeds came from
// backcom.io's old YouTube (@backcomio, @backcomvn, @backcomglobal) and TikTok (@backcom.io) accounts, which are not ours, so
// both feed sections are hidden; a channel post that promotes a hidden exchange is dropped; the Telegram channel cards show
// our channel's name (every Telegram link already opens t.me/backcomtrader_vn).
function communitySupported(html) {
  return html
    .replace(/<section\b[^>]*\bid="(?:youtube|tiktok)"[^>]*>[\s\S]*?<\/section>/g, '')
    .replace(/<li\b[^>]*>((?:(?!<li\b|<\/li>)[\s\S])*)<\/li>/g, (li, body) => {
      if (!/href="https:\/\/t\.me\/\w+\/\d+"/.test(body)) return li;
      const words = body.replace(/<[^>]+>/g, ' ').match(/\b[A-Z][A-Za-z.]+\b/g) || [];
      return words.some(hiddenVenue) ? '' : li;
    })
    .replace(/Backcom\.io (?:Trading Club|Global)/g, 'BackComTrader');
}

// UPGRADE-GUIDE (2026-12-01): Muse 3D icons in feature/empty-state slots of 40px+ (docs/brand/muse/MAPPING.md).
// CSS: assets/css/pages/static-upgrade.css (.su-ic, .su-hero, .su-empty).
const museImg = (name, size, alt = '', eager = false) => `<img src="/assets/img/icons3d/${name}.webp" alt="${esc(alt)}" width="${size}" height="${size}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
const VIP_ICONS = ['bc-ic-rebate-256', 'bc-ic-coins-256', 'bc-ic-support-256', 'bc-ic-promo-256']; // max rebate, volume bonus, 1:1 support, VIP gifts
const VIP_HERO_ALT = {
  vi: 'Cá voi vàng 3D bên những đồng xu, biểu tượng chương trình ưu đãi Whale/VIP của BackComTrader',
  en: 'Gold 3D whale over a spill of coins, the symbol of the BackComTrader Whale/VIP programme',
};
const COMING_SOON = { vi: 'Sắp ra mắt', en: 'Coming soon' }; // the source shows its unrendered [bc_coming_soon] shortcode here
function upgrade(key, lang, html) {
  if (key === 'vip') {
    let i = 0;
    html = html.replace(/<span class="st-txt-84"><svg[\s\S]*?<\/svg><\/span>/g, (m) => (i < VIP_ICONS.length ? `<span class="st-txt-84 su-ic">${museImg(VIP_ICONS[i++], 56)}</span>` : m))
      .replace(/<img src="\/assets\/img\/home\/wp\/2025\/12\/bitcoin-king\.png" alt="[^"]*"([^>]*?)class="st-img-37"/, `<img src="/assets/img/icons3d/bc-hero-vip.webp" alt="${esc(VIP_HERO_ALT[lang])}"$1class="st-img-37 su-hero"`);
  }
  if (key === 'copy') {
    html = html.replace(/<span aria-hidden="true" class="st-txt-86"><svg[\s\S]*?<\/svg><\/span><p class="st-text-45">\[bc_coming_soon[^\]]*\]<\/p>/,
      `<span aria-hidden="true" class="st-txt-86 su-ic">${museImg('bc-ic-copy-trade-256', 96)}</span><p class="st-text-45 su-empty">${esc(COMING_SOON[lang])}</p>`);
  }
  return html;
}

// page-type schema per INTEGRATION.md T1 table
// our socials (src/config/brand.mjs SOCIALS, docs/DECISIONS.md "Socials") plus Telegram channels / Zalo; old handles never listed
const COMMUNITY_RE = { test: (u) => SOCIALS.some((so) => so.href === u) || /^https:\/\/(t\.me|zalo\.me)\/[^/]+\/?$/.test(u) };
const h1Of = (html) => ((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function schemaFor(ctx, key, lang, url, html) {
  if (key === 'about') return [financialService({ lang, url: `/${lang}` })];
  if (['signup', 'vip', 'partner', 'referral'].includes(key)) {
    const steps = stepsFromHtml(html);
    return steps.length >= 2 ? [howTo({ url, name: h1Of(html), steps })] : [];
  }
  if (key === 'community') { const l = linksFromHtml(html, COMMUNITY_RE); return l.length ? [itemList(l, { url, name: h1Of(html) })] : []; }
  if (key === 'copy') { const l = linksFromHtml(html, /^\/(vi|en)\/(broker|exchange)\//).filter((x) => !isHiddenHref(x.url)); return l.length ? [itemList(l, { url, name: h1Of(html) })] : []; }
  if (key === 'cryptocodes') return [itemList(brokersFromData(ctx, lang).filter((b) => b.kind === 'crypto'), { url, name: h1Of(html) })];
  return [];
}

export default async function (ctx) {
  const out = [];
  for (const key of KEYS) {
    for (const lang of ['vi', 'en']) {
      const d = data(ctx, lang, key); if (!d) continue;
      const url = PAGES[key][lang]; const m = meta(ctx, lang, key);
      if (isHiddenPath(url)) continue; // crypto referral codes: not built while no exchange is supported (src/config/brokers.mjs)
      let html = wire(key, lang, localize(d.html), ctx);
      if (key === 'partner') {
        const c = data(ctx, lang, 'partnerform');
        html = html.replace(/(<form [^>]*data-partner-form[^>]*>)/, `${localize(partnerOk(c, lang))}$1`);
      }
      const page = ctx.renderPage({
        lang, url, title: m.title, description: m.description,
        // Layout v3 (docs/brand/LAYOUT-V3.md): v3Layout() re-composes the source markup; the schema below reads the source order
        body: `<main id="main" class="st-main st-gen sv3 page-${key}">${v3Layout(key, lang, html, ctx)}</main>`,
        css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css', '/assets/css/pages/static-v3.css'], js: ['/assets/js/pages/home.js'], bodyClass: `page-${key} sv3-body`, chrome: 'full',
        alternates: PAGES[key],
      });
      const schema = schemaFor(ctx, key, lang, url, html);
      out.push({ url, html: await seoPage(ctx, page, { key, lang, url, m, alternates: PAGES[key], schema }) });
    }
  }
  return out;
}

// PartnerForm success state (rendered by the source component after a 2xx response)
function partnerOk(c, lang) {
  if (!c) return '';
  const p = c.copy; const more = (p.okMore || []).map((e) => (typeof e === 'string' ? esc(e) : `<a href="${esc(e.href)}" class="pt-ok__a">${esc(e.text)}</a>`)).join('');
  return `<div id="pt-form-ok" tabindex="-1" role="status" class="pt-ok" hidden><span aria-hidden="true" class="pt-ok__ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="m5 12 5 5 9-10"/></svg></span><p class="pt-ok__t">${esc(p.okTitle)}</p><p class="pt-ok__p">${esc(p.okText)}</p><p class="pt-ok__m">${more}</p></div>`;
}

// ====================================================================================================================
// Layout v3 "Gold Vault" (docs/brand/LAYOUT-V3.md §12.9, docs/DECISIONS.md "Layout redesign v3", 2026-12-02).
// The source markup above keeps every element, id, link, data-track hook, countup, form and details block; v3Layout() only
// moves those fragments into a new composition: a centred display hero with a full-width instrument (S1), numbered section
// heads (S2), bento grids (S3), frameless timelines (S4), spec sheets (S12), a duel (S11), two-pane FAQs (S7), split gold
// CTAs (S8) and index lists (S10). CSS: assets/css/pages/static-v3.css (prefix sv3-). The HowTo/ItemList schema is read
// from the source order before this runs.
// ====================================================================================================================
const VOID_TAG = /^(img|br|hr|input|source|meta|link|wbr|area|col|embed|param|track)$/i;
const TAG_RE = /<([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
// selector: "tag", ".a.b", "#id", "tag.a", "tag#id.a", "[attr]" (one compound, no combinators)
function selTest(sel) {
  const m = /^([a-z][a-z0-9-]*)?((?:[.#][\w-]+)*)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/i.exec(sel);
  if (!m) throw new Error(`v3: bad selector ${sel}`);
  const cls = (m[2].match(/\.[\w-]+/g) || []).map((c) => c.slice(1)); const id = ((m[2].match(/#[\w-]+/) || [])[0] || '').slice(1);
  return (tag, attrs) => {
    if (m[1] && tag.toLowerCase() !== m[1].toLowerCase()) return false;
    if (id && (/\sid="([^"]*)"/.exec(attrs) || [])[1] !== id) return false;
    if (cls.length) { const have = ((/\sclass="([^"]*)"/.exec(attrs) || [])[1] || '').split(/\s+/); if (!cls.every((c) => have.includes(c))) return false; }
    if (m[3]) { const v = new RegExp(`\\s${m[3]}(?:="([^"]*)")?(?=[\\s/>]|$)`).exec(attrs); if (!v || (m[4] !== undefined && v[1] !== m[4])) return false; }
    return true;
  };
}
function closeOf(html, m) {
  const tag = m[1].toLowerCase(); const start = m.index; const openEnd = start + m[0].length;
  const node = { tag, start, openEnd, open: m[0] };
  if (VOID_TAG.test(tag) || /\/\s*$/.test(m[2])) return { ...node, closeStart: openEnd, end: openEnd, outer: m[0], inner: '' };
  const re = new RegExp(`<(/?)${tag}(?=[\\s>/])(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi'); re.lastIndex = openEnd; let depth = 1; let x;
  while ((x = re.exec(html))) {
    if (x[1]) { if (--depth === 0) return { ...node, closeStart: x.index, end: x.index + x[0].length, outer: html.slice(start, x.index + x[0].length), inner: html.slice(openEnd, x.index) }; }
    else if (!/\/>$/.test(x[0])) depth++;
  }
  throw new Error(`v3: unclosed <${tag}>`);
}
function find(html, sel, from = 0) {
  const t = selTest(sel); const re = new RegExp(TAG_RE.source, 'g'); re.lastIndex = from; let m;
  while ((m = re.exec(html))) if (t(m[1], m[2])) return closeOf(html, m);
  return null;
}
function findAll(html, sel) { const out = []; let n; let from = 0; while ((n = find(html, sel, from))) { out.push(n); from = n.end; } return out; }
// top-level element children of a fragment
function kids(html) { const out = []; const re = new RegExp(TAG_RE.source, 'g'); let m; while ((m = re.exec(html))) { const n = closeOf(html, m); out.push(n); re.lastIndex = n.end; } return out; }
const need = (n, what) => { if (!n) throw new Error(`v3: ${what} not found`); return n; };
const take = (html, sel) => need(find(html, sel), sel).outer;
const opt = (html, sel) => { const n = find(html, sel); return n ? n.outer : ''; };
// add classes to the first tag of an element's outer HTML
function addCls(outer, cls) {
  if (!outer) return '';
  return outer.replace(/^<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/, (m, t, a) => (/\sclass="/.test(a) ? `<${t}${a.replace(/\sclass="([^"]*)"/, (x, c) => ` class="${c} ${cls}"`)}>` : `<${t} class="${cls}"${a}>`));
}
// every attribute of an opening tag except class (ids, aria-label, data-*), so a rebuilt wrapper keeps its anchors
const keepAttrs = (open) => (open.replace(/^<[\w-]+|\/?>$/g, '').match(/\s(?!class=)[\w:-]+(?:="[^"]*")?/g) || []).join('');
const inner = (outer) => { const n = kids(outer)[0]; return n ? n.inner : ''; };
// attributes of an element's first tag (aria-labelledby, id …) for the rebuilt wrapper
const attrsOf = (outer) => { const m = /^<[a-zA-Z][w-]*(?:[^>"']|"[^"]*"|'[^']*')*>/.exec(outer || ''); return m ? keepAttrs(m[0]) : ''; };
const unwrap = (outer, drop = '') => { const i = inner(outer); return drop ? i.replace(drop, '') : i; };

const mus = (name, size, alt = '', cls = '', eager = false) => `<img src="/assets/img/icons3d/${name}.webp" alt="${esc(alt)}" width="${size}" height="${size}"${cls ? ` class="${cls}"` : ''}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
const kick = (n, label) => `<p class="v3-kicker sv3-kick"><span class="v3-kicker__n">${String(n).padStart(2, '0')} /</span>${esc(label)}</p>`;
const h2v = (outer) => addCls(outer, 'v3-h2 sv3-h2');
const leadv = (outer) => addCls(outer, 'v3-lead sv3-lead');
// S2 numbered head: kicker, H2 (7 cols) and lead / link (5 cols, bottom aligned)
const head = (n, label, h2, side = '', cls = '') => `<div class="v3-head sv3-head${cls ? ' ' + cls : ''}">${kick(n, label)}<div class="v3-head__row"><div class="sv3-head__h">${h2v(h2)}</div>${side ? `<div class="sv3-head__side">${side}</div>` : ''}</div></div>`;
const sec = (body, { attrs = '', band = false, cls = '', wide = false } = {}) => `<section class="v3-sec sv3-sec${band ? ' v3-band' : ''}${cls ? ' ' + cls : ''}"${attrs}><div class="${wide ? 'v3-wrap--wide' : 'v3-wrap'} sv3-sec__in">${body}</div></section>`;
// S1 display hero: chips -> centred H1 -> lead -> CTA pair -> full-width instrument; a Muse scene floats behind
function hero({ key, crumb = '', chips = '', h1, lead = '', ctas = '', after = '', instr = '', scene = '', attrs = '' }) {
  const sc = scene ? `<div class="sv3-hero__scene" aria-hidden="true">${mus(scene, 520, '', 'sv3-hero__art', true)}${mus('bc-ic-coins-256', 180, '', 'sv3-hero__coin', true)}</div>` : '';
  return `<section class="sv3-hero sv3-hero--${key}"${attrs}><div class="sv3-hero__bg" aria-hidden="true"></div>${sc}<div class="v3-wrap sv3-hero__copy">${crumb ? addCls(crumb, 'sv3-crumb') : ''}${chips ? `<div class="sv3-chips">${chips}</div>` : ''}${addCls(h1, 'sv3-h1')}${lead ? addCls(lead, 'sv3-hero__lead') : ''}${ctas ? `<div class="sv3-ctas">${ctas}</div>` : ''}${after}</div>${instr ? `<div class="v3-wrap--wide sv3-instr">${instr}</div>` : ''}</section>`;
}
const chip = (outer) => addCls(outer, 'v3-chip v3-chip--glass sv3-chip');
const panel = (body, cls = '', attrs = '') => `<div class="v3-panel sv3-panel${cls ? ' ' + cls : ''}"${attrs}>${body}</div>`;
// split gold CTA (S8): copy + CTAs left, art on a lit ring stage right
const splitCta = ({ copy, art = '' }) => `<div class="v3-panel v3-panel--gold sv3-cta"><div class="sv3-cta__copy">${copy}</div>${art ? `<div class="sv3-cta__stage" aria-hidden="true"><span class="sv3-cta__ring"></span>${art}</div>` : ''}</div>`;
// a Muse icon at the start of every <li> of a list (timeline steps)
function stepIcons(listOuter, icons) {
  let i = 0;
  return listOuter.replace(/(<li\b[^>]*>)/g, (m) => (i < icons.length ? `${m}${mus(icons[i++], 72, '', 'sv3-tl__ic')}` : m));
}
const L = {
  about: { story: ['Câu chuyện', 'Our story'], eco: ['Hệ sinh thái', 'Ecosystem'], how: ['Cách hoạt động', 'How it works'], journey: ['Hành trình', 'Journey'], mission: ['Sứ mệnh', 'Mission'], team: ['Đội ngũ', 'Team'] },
  contact: { topics: ['Hỗ trợ', 'Support'], faq: ['Hỏi đáp', 'FAQ'] },
  partner: { who: ['Dành cho ai', 'Who it is for'], get: ['Quyền lợi', 'What you get'], how: ['Quy trình', 'Process'], vs: ['So sánh', 'Compare'], form: ['Đăng ký', 'Apply'], faq: ['Hỏi đáp', 'FAQ'], signUp: ['Đăng ký đối tác IB', 'IB partner signup'] },
  community: { tg: ['Kênh chính thức', 'Official channels'], all: ['Video', 'Videos'] },
  referral: { how: ['Cách hoạt động', 'How it works'] },
  vip: { benefits: ['Đặc quyền', 'Privileges'], volume: ['Thưởng volume', 'Volume bonus'] },
};
const lab = (lang, page, k) => L[page][k][lang === 'en' ? 1 : 0];

// ---------------------------------------------------------------- about
function v3About(html, lang) {
  const h = take(html, 'section.st-sec-1');
  const eco = take(html, 'section#he-sinh-thai');
  const secs = findAll(html, 'section.st-sec-2').map((n) => n.outer);
  const by = (id) => need(secs.find((s) => s.includes(`id="${id}"`)), id);
  const how = by('ab-how'); const mission = by('ab-mission'); const journey = by('ab-journey'); const team = by('ab-team'); const cta = by('ab-cta');
  const story = take(html, 'section.st-sec-3'); const partners = take(html, 'section.st-sec-4');
  const proof = `<div class="sv3-proof">${addCls(take(h, '.bc-ab-show'), 'sv3-proof__show')}</div>${addCls(partners, 'sv3-strip')}`;
  const top = hero({ key: 'about', crumb: take(h, 'nav'), chips: chip(take(h, 'p.st-text-1')), h1: take(h, 'h1'), lead: take(h, 'p.st-text-2'), ctas: inner(take(h, '.st-row-3')), instr: panel(proof, 'sv3-instr__panel'), scene: 'bc-spot-trophy', attrs: attrsOf(h) });
  // 01 story: sticky gold quote left, story right (S12)
  const sCopy = take(story, '.st-row-7'); const sH2 = take(sCopy, 'h2');
  const s1 = sec(`<div class="sv3-split"><div class="sv3-split__a">${head(1, lab(lang, 'about', 'story'), sH2)}${addCls(take(story, 'figure'), 'v3-panel--gold sv3-quote')}</div><div class="sv3-split__b sv3-prose">${unwrap(sCopy, sH2)}</div></div>`, { attrs: attrsOf(story), cls: 'sv3-story' });
  // 02 ecosystem bento (S3): rebates XL with its scene, app LG, academy / tools / club MD
  const tiles = [...findAll(eco, 'a.st-btn-2'), ...findAll(eco, 'a.st-btn-3')].map((n) => n.outer);
  const sizes = ['b-xl', 'b-lg', 'b-md', 'b-md', 'b-md'];
  const bento = `<div class="v3-bento sv3-bento">${tiles.map((t, i) => addCls(i === 0 ? t.replace('bc-eco-rebates-256.webp', 'bc-eco-rebates.webp') : t, `sv3-tile ${sizes[i] || 'b-md'}`)).join('')}</div>`;
  const s2 = sec(head(2, lab(lang, 'about', 'eco'), take(eco, 'h2'), leadv(take(eco, 'p.st-text-3')) + addCls(take(eco, 'a.st-link-2'), 'v3-link')) + bento, { attrs: keepAttrs(find(eco, 'section').open), cls: 'sv3-eco' });
  // 03 how it works: frameless timeline (S4)
  const s3 = sec(head(3, lab(lang, 'about', 'how'), take(how, 'h2'), leadv(opt(how, 'p.st-text-3'))) + stepIcons(addCls(take(how, 'ol'), 'sv3-tl'), ['bc-ic-step-register-256', 'bc-ic-payout-256', 'bc-ic-step-receive-256']), { attrs: attrsOf(how), band: true, cls: 'sv3-how' });
  // 04 journey: year rail
  const s4 = sec(head(4, lab(lang, 'about', 'journey'), take(journey, 'h2'), leadv(opt(journey, 'p.st-text-3'))) + addCls(take(journey, 'ol'), 'sv3-rail'), { attrs: attrsOf(journey), cls: 'sv3-journey' });
  // 05 mission: spec sheet (S12), sticky intro + scene left, hairline index rows right
  const mIcons = ['bc-ic-percent-256', 'bc-ic-platform-256', 'bc-ic-community-256'];
  const mRows = kids(inner(take(mission, '.st-grid-4'))).map((n, i) => `<div class="sv3-spec__row"><span class="sv3-spec__n num">0${i + 1}</span><div class="sv3-spec__t">${n.inner}</div>${mus(mIcons[i] || mIcons[2], 64, '', 'sv3-spec__ic')}</div>`).join('');
  const s5 = sec(`<div class="sv3-spec"><div class="sv3-spec__intro">${head(5, lab(lang, 'about', 'mission'), take(mission, 'h2'))}${mus('bc-eco-club', 360, '', 'sv3-spec__art')}</div><div class="sv3-spec__rows">${mRows}</div></div>`, { attrs: attrsOf(mission), band: true, cls: 'sv3-mission' });
  // 06 team: roster rows (S10)
  const s6 = sec(head(6, lab(lang, 'about', 'team'), take(team, 'h2'), leadv(opt(team, 'p.st-text-3'))) + addCls(take(team, 'ul'), 'sv3-roster'), { attrs: attrsOf(team), cls: 'sv3-team' });
  // final split CTA (S8)
  const card = take(cta, '.st-card-8'); const copy = take(card, '.st-row-15'); const ctaH2 = take(copy, 'h2');
  const s7 = sec(splitCta({ copy: h2v(ctaH2) + unwrap(copy, ctaH2), art: take(card, 'img') }), { attrs: attrsOf(cta), cls: 'sv3-final' });
  return `<div class="sv3-page bc-about">${top}${s1}${s2}${s3}${s4}${s5}${s6}${s7}</div>`;
}

// ---------------------------------------------------------------- contact
function v3Contact(html, lang) {
  const h = take(html, 'section.bc-ct-hero'); const ch = take(html, 'section.st-sec-7');
  const grid = take(html, '.st-grid-16'); const faq = take(html, 'section.st-sec-8'); const follow = take(html, 'section.st-sec-9');
  const chHead = take(ch, '.st-row-43');
  const instr = panel(`<div class="sv3-board__head">${addCls(take(chHead, 'h2'), 'sv3-board__t')}${addCls(take(chHead, 'p'), 'sv3-board__note')}</div><div class="sv3-board__body"><div class="sv3-board__agent v3-inset">${take(h, '.bc-ct-art')}</div>${addCls(take(ch, 'ul'), 'sv3-board__list')}</div>`, 'sv3-board', keepAttrs(find(ch, 'section').open));
  const top = hero({ key: 'contact', crumb: take(h, 'nav'), h1: take(h, 'h1'), lead: take(h, 'p.bc-ct-lead'), ctas: inner(take(h, '.bc-ct-cta')), after: addCls(take(h, 'p.bc-ct-mail'), 'sv3-hero__note'), instr, scene: 'bc-ic-contact', attrs: attrsOf(h) });
  // 01 topics: index rows (S10) + sticky gold consult pane
  const tSec = take(grid, 'section'); const aside = take(grid, 'aside');
  const s1 = sec(head(1, lab(lang, 'contact', 'topics'), take(tSec, 'h2'), leadv(opt(tSec, 'p'))) + `<div class="sv3-pane"><div class="sv3-pane__main">${addCls(take(tSec, 'ul'), 'sv3-index')}</div><div class="sv3-pane__rail">${addCls(aside, 'v3-panel v3-panel--gold sv3-sticky')}</div></div>`, { attrs: attrsOf(tSec), band: true, cls: 'sv3-topics' });
  // 02 FAQ: two-pane (S7), the follow block becomes the help pane
  const fHead = kids(inner(faq))[0].outer;
  const help = `<div class="v3-panel sv3-help sv3-sticky">${mus('bc-ic-faq-256', 88, '', 'sv3-help__ic')}${addCls(follow, 'sv3-help__follow')}</div>`;
  const s2 = sec(head(2, lab(lang, 'contact', 'faq'), take(fHead, 'h2'), leadv(opt(fHead, 'p'))) + `<div class="sv3-pane"><div class="sv3-pane__main sv3-faq">${take(faq, '.st-row-21')}</div><div class="sv3-pane__rail">${help}</div></div>`, { attrs: attrsOf(faq), cls: 'sv3-faqsec' });
  const t = (vi, en) => lang === 'vi' ? vi : en;
  const feedback = `<section id="gop-y" class="v3-sec bc-feedback" aria-labelledby="bc-feedback-t">
  <div class="v3-wrap"><div class="v3-panel bc-feedback__panel">
    <h2 id="bc-feedback-t" class="v3-h2">${t('Góp ý cho BackComTrader', 'Share feedback with BackComTrader')}</h2>
    <form data-site-feedback action="/api/hub/report" method="post">
      <label>${t('Loại phản hồi', 'Feedback type')}<select name="kind">
        <option value="idea">${t('Đề xuất cải thiện', 'Suggestion')}</option>
        <option value="bug">${t('Báo lỗi', 'Report a problem')}</option>
      </select></label>
      <label>${t('Nội dung', 'Message')}<textarea name="message" required minlength="10" maxlength="4000" rows="5"></textarea></label>
      <label>${t('Email để đội ngũ phản hồi (không bắt buộc)', 'Reply email (optional)')}<input type="email" name="contact" autocomplete="email" maxlength="120"></label>
      <div class="bc-feedback__actions"><button class="v3-btn v3-btn--gold" type="submit">${t('Gửi góp ý', 'Send feedback')}</button><p role="status"></p></div>
    </form>
  </div></div></section>`;
  return `<div class="sv3-page bc-contact">${top}${s1}${feedback}${s2}</div>`;
}

// ---------------------------------------------------------------- partner
// An IB signup link can be used without a code, as with XM.
function ibRows(lang) {
  const vi = lang === 'vi';
  return Object.entries(PARTNER_CODES).filter(([, c]) => c.ibUrl).map(([slug, c]) => {
    const n = PARTNER_GO[slug]?.name || slug;
    const copy = c.ib ? `<button type="button" data-copy="${esc(c.ib)}" aria-label="${vi ? `Sao chép mã đối tác IB ${esc(n)} ${esc(c.ib)}` : `Copy ${esc(n)} IB code ${esc(c.ib)}`}" class="st-btn-1 bc-press">${vi ? 'Mã IB' : 'IB code'}: <strong>${esc(c.ib)}</strong></button>` : '';
    const verify = ['exness', 'xm', 'vantage'].includes(slug) ? `<a class="st-btn-1 bc-press" href="${vi ? '/vi' : ''}/app/bot-ea?broker=${esc(slug)}#check-ib">${vi ? `Xác minh IB ${esc(n)}` : `Verify ${esc(n)} IB`}</a>` : '';
    return `<div id="ib-signup-${esc(slug)}" class="sv3-ibrow" data-ib-broker="${esc(slug)}"><a href="${esc(c.ibUrl)}" target="_blank" rel="noopener sponsored" data-track="cta_click" data-track-id="partner_hero_${esc(slug)}_ib" class="st-btn-1 bc-press">${vi ? `Đăng Ký Đối Tác IB ${esc(n)}` : `Join As ${slug === 'vantage' ? 'A' : 'An'} ${esc(n)} IB`}</a>${copy}${verify}</div>`;
  }).join('');
}
function v3Partner(html, lang) {
  const h = take(html, 'section.bc-pt-hero');
  const logos = take(html, 'section.st-sec-10');
  const secs = findAll(html, 'section.st-sec-2').map((n) => n.outer);
  const by = (id) => need(secs.find((s) => s.includes(`id="${id}"`)), id);
  const who = by('pt-who'); const get = by('pt-get'); const how = by('pt-how'); const vs = by('pt-vs'); const form = by('pt-form');
  const faq = take(html, 'section.st-sec-11'); const exch = take(html, 'section.st-sec-7');
  const ctas = kids(inner(take(h, '.bc-pt-cta'))).map((n) => n.outer);
  const ibGuides = `<a class="v3-link" href="#exness-ib-videos">${lang === 'vi' ? 'Video hướng dẫn đối tác IB Exness' : 'Exness IB partner video guides'}</a>`;
  const instr = panel(`<div class="sv3-deck"><div class="sv3-deck__art v3-inset">${take(h, '.bc-pt-art')}</div><div class="sv3-deck__side"><div class="sv3-deck__code v3-inset"><p class="v3-kicker">${esc(lab(lang, 'partner', 'signUp'))}</p><div class="sv3-deck__btns sv3-deck__btns--ib">${ibRows(lang)}</div>${ibGuides}</div>${addCls(logos, 'sv3-deck__logos')}</div></div>`, 'sv3-instr__panel');
  const training = `<a class="v3-btn v3-btn--line" href="${lang === 'vi' ? '/vi/app' : '/app'}/partner-training">${lang === 'vi' ? 'Đào tạo đối tác' : 'Partner training'}</a>`;
  const top = hero({ key: 'partner', crumb: take(h, 'nav'), chips: chip(take(h, 'p.st-text-1')), h1: take(h, 'h1'), lead: take(h, 'p.bc-pt-lead'), ctas: ctas.slice(0, 2).join('') + training, after: addCls(take(h, 'ul.bc-pt-proof'), 'sv3-proofchips'), instr, scene: 'bc-spot-handshake', attrs: attrsOf(h) });
  const s1 = sec(head(1, lab(lang, 'partner', 'who'), take(who, 'h2'), leadv(opt(who, 'p.st-text-3'))) + addCls(take(who, 'ul'), 'sv3-b4'), { attrs: attrsOf(who), cls: 'sv3-who' });
  // 02 spec sheet: the revenue-share card sticky left, the four perks as index rows right
  const gk = kids(inner(take(get, '.st-grid-18'))).map((n) => n.outer);
  const s2 = sec(`<div class="sv3-spec"><div class="sv3-spec__intro">${head(2, lab(lang, 'partner', 'get'), take(get, 'h2'))}${addCls(gk[0], 'v3-panel v3-panel--gold sv3-sticky sv3-feature')}</div><div class="sv3-spec__rows sv3-spec__rows--cards">${gk.slice(1).map((c) => addCls(c, 'sv3-spec__row')).join('')}</div></div>`, { attrs: attrsOf(get), band: true, cls: 'sv3-get' });
  const s3 = sec(head(3, lab(lang, 'partner', 'how'), take(how, 'h2')) + addCls(take(how, 'ol'), 'sv3-tl sv3-tl--4'), { attrs: attrsOf(how), cls: 'sv3-how' });
  // IB blocks per broker (menu Đối tác > Exness / Vantage / XM opens each)
  const ibExness = sec(ibBlock('exness', lang) + exnessVideos(lang, { partnersOnly: true }) + ibBlock('vantage', lang) + brokerVideos('vantage', lang, { partnersOnly: true }) + ibBlock('xm', lang), { cls: 'sv3-ibex' });
  // 04 duel (S11): referral (dim) vs partner programme (gold), VS medallion
  const d = kids(inner(take(vs, '.st-grid-19'))).map((n) => n.outer);
  const s4 = sec(head(4, lab(lang, 'partner', 'vs'), take(vs, 'h2'), leadv(opt(vs, 'p.st-text-25'))) + `<div class="sv3-duel">${addCls(d[0], 'sv3-duel__a')}<span class="sv3-duel__vs" aria-hidden="true">VS</span>${addCls(d[1], 'v3-panel--gold sv3-duel__b')}</div>`, { attrs: attrsOf(vs), band: true, cls: 'sv3-vs' });
  const s5 = sec(`<div class="v3-head sv3-head">${kick(5, lab(lang, 'partner', 'form'))}</div>${addCls(take(form, '.st-card-27'), 'v3-panel sv3-formcard')}`, { attrs: keepAttrs(find(form, 'section').open), cls: 'sv3-form' });
  const fHead = kids(inner(faq))[0].outer;
  const s6 = sec(head(6, lab(lang, 'partner', 'faq'), take(fHead, 'h2'), leadv(opt(fHead, 'p'))) + `<div class="sv3-pane"><div class="sv3-pane__main sv3-faq">${take(faq, '.st-row-21')}</div><div class="sv3-pane__rail"><div class="v3-panel sv3-help sv3-sticky">${mus('bc-ic-partner-256', 88, '', 'sv3-help__ic')}${addCls(exch, 'sv3-help__exch')}</div></div></div>`, { attrs: attrsOf(faq), cls: 'sv3-faqsec' });
  return `<div class="sv3-page bc-partner">${top}${ibExness}${s1}${s2}${s3}${s4}${s5}${s6}</div>`;
}

// ---------------------------------------------------------------- community
function v3Community(html, lang) {
  const h = take(html, 'section.st-sec-12'); const c = take(h, '.st-item-4');
  const secs = findAll(html, 'section.st-sec-7').map((n) => n.outer);
  const tg = need(secs.find((s) => s.includes('id="cm-tg"')), 'cm-tg'); const all = need(secs.find((s) => s.includes('id="cm-all"')), 'cm-all');
  const fin = take(html, 'section.st-sec-14');
  const top = hero({ key: 'community', crumb: take(c, 'nav'), chips: chip(take(c, 'p.st-text-32')), h1: take(c, 'h1'), lead: take(c, 'p.st-text-24'), ctas: inner(take(c, '.st-row-52')), after: addCls(opt(c, 'p.st-text-33'), 'sv3-hero__note'), instr: addCls(take(h, '.bc-cm-tg'), 'v3-panel sv3-feed'), scene: 'bc-ic-community', attrs: attrsOf(h) });
  const tgHead = take(tg, '.st-row-53'); const allHead = take(all, '.st-row-53');
  const s1 = sec(head(1, lab(lang, 'community', 'tg'), take(tgHead, 'h2'), leadv(opt(tgHead, 'p'))) + addCls(take(tg, 'ul'), 'sv3-b4'), { attrs: attrsOf(tg), band: true, cls: 'sv3-tg' });
  const s2 = sec(head(2, lab(lang, 'community', 'all'), take(allHead, 'h2'), leadv(opt(allHead, 'p'))) + addCls(take(all, 'ul'), 'sv3-index sv3-index--links'), { attrs: attrsOf(all), cls: 'sv3-all' });
  const fk = kids(inner(fin)).map((n) => n.outer); const fH2 = take(fk[0], 'h2');
  const s3 = sec(splitCta({ copy: h2v(fH2) + unwrap(fk[0], fH2) + addCls(fk[1], 'sv3-cta__row'), art: mus('bc-ic-telegram-bot', 300, '', 'sv3-cta__art') }), { attrs: attrsOf(fin), cls: 'sv3-final' });
  return `<div class="sv3-page bc-cm">${top}${s1}${s2}${s3}</div>`;
}

// ---------------------------------------------------------------- brand assets
function v3Brand(html) {
  const h = take(html, 'section.st-sec-5'); const c = take(h, '.st-row-17'); const tocN = need(find(html, 'nav.st-box-6'), 'brand toc');
  const labels = Object.fromEntries([...tocN.outer.matchAll(/href="#([\w-]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, '').trim()]));
  const top = hero({ key: 'brand', crumb: take(c, 'nav'), chips: chip(take(c, '.st-pill-5')), h1: take(c, 'h1'), lead: take(c, 'p.st-text-12'), ctas: inner(take(c, '.st-row-18')), after: addCls(opt(c, 'p.st-text-13'), 'sv3-hero__note'), instr: addCls(take(h, '.bc-ba-art'), 'v3-panel sv3-art'), attrs: attrsOf(h) });
  const wrap = need(kids(html)[0], 'brand wrapper');
  let n = 0; let band = false;
  const body = kids(wrap.inner.slice(wrap.inner.indexOf(tocN.outer) + tocN.outer.length)).map((s) => {
    if (s.tag !== 'section') return s.outer;
    const hr = find(s.outer, '.st-row-21'); const h2 = find(s.outer, 'h2'); if (!h2) return s.outer;
    const id = (/\sid="([^"]+)"/.exec(s.open) || [])[1];
    n++; band = !band;
    const side = hr ? kids(hr.inner).filter((k) => k.tag !== 'h2').map((k) => leadv(k.outer)).join('') : '';
    const content = hr ? s.inner.replace(hr.outer, '') : s.inner.replace(h2.outer, '');
    return sec(head(n, labels[id] || '', h2.outer, side) + content, { attrs: keepAttrs(s.open), band, cls: `sv3-ba sv3-ba--${id || 'x'}` });
  }).join('');
  return `<div class="sv3-page bc-ba">${top}<div class="sv3-tocbar">${addCls(tocN.outer, 'sv3-toc')}</div>${body}</div>`;
}

// ---------------------------------------------------------------- referral / VIP (WordPress-era pages)
function v3Referral(html, lang) {
  const h = take(html, 'section.st-box-40'); const g = take(h, '.st-grid-31'); const how = take(html, 'section.st-sec-19');
  const vi = lang === 'vi';
  const title = vi ? 'Thưởng Giới Thiệu Khách Hàng' : 'Customer Referral Rewards';
  const lead = vi ? 'Khách đã liên kết tài khoản sàn và có giao dịch được ghi nhận có thể giới thiệu bạn bè. Thưởng tính theo khối lượng đủ điều kiện của khách được giới thiệu.'
    : 'Customers with a linked broker account and recorded trading activity can invite friends. Rewards follow the eligible volume traded by those friends.';
  const top = hero({ key: 'referral', h1: `<h1>${esc(title)}</h1>`, lead: `<p>${esc(lead)}</p>`, ctas: inner(take(g, '.st-row-61')), scene: 'bc-ic-referral' });
  const hd = take(how, '.st-box-48');
  // the source's lime number artwork gives way to the timeline's outlined numerals + Muse step icons
  const steps = take(how, 'ol').replace(/(<li\b[^>]*>)\s*<img [^>]*class="st-img-36"[^>]*>/g, '$1');
  const s1 = sec(head(1, lab(lang, 'referral', 'how'), take(hd, 'h2'), leadv(opt(hd, 'p'))) + stepIcons(addCls(steps, 'sv3-tl'), ['bc-ic-referral-256', 'bc-ic-step-register-256', 'bc-ic-coins-256']) + addCls(take(how, '.st-row-62'), 'sv3-center'), { attrs: keepAttrs(find(how, 'section').open), band: true, cls: 'sv3-how' });
  return `<div class="sv3-page">${top}${s1}</div>`;
}
function v3Vip(html, lang) {
  const h = take(html, 'section.st-box-40'); const g = take(h, '.st-grid-33');
  const ben = take(html, 'section.st-sec-19'); const vol = take(html, 'section.st-wrap-3'); const stats = take(html, 'section.st-sec-20'); const fin = take(html, 'section.st-sec-21');
  const instr = panel(`<div class="sv3-vault"><div class="sv3-vault__art v3-inset">${take(g, 'img.st-img-37')}</div>${addCls(stats, 'sv3-vault__stats')}</div>`, 'v3-panel--gold sv3-instr__panel');
  const top = hero({ key: 'vip', chips: chip(take(g, '.st-pill-13')), h1: take(g, 'h1'), lead: take(g, '.st-box-50'), ctas: inner(take(g, '.st-row-61')), instr, scene: 'bc-ic-vip' });
  const bh = take(ben, '.st-box-48');
  const s1 = sec(head(1, lab(lang, 'vip', 'benefits'), take(bh, 'h2'), leadv(opt(bh, 'p'))) + addCls(take(ben, '.st-grid-34'), 'sv3-b4'), { attrs: keepAttrs(find(ben, 'section').open), band: true, cls: 'sv3-ben' });
  const vb = take(vol, '.st-box-54');
  const s2 = sec(`<div class="sv3-statement">${head(2, lab(lang, 'vip', 'volume'), take(vb, 'h2'))}${addCls(take(vb, 'p'), 'sv3-statement__p')}</div>`, { cls: 'sv3-vol' });
  const card = take(fin, '.st-card-38');
  const s3 = sec(splitCta({ copy: h2v(take(card, 'h2')) + addCls(take(card, '.st-row-64'), 'sv3-cta__row'), art: mus('bc-hero-vip', 420, '', 'sv3-cta__art') }), { cls: 'sv3-final' });
  return `<div class="sv3-page">${top}${s1}${s2}${s3}</div>`;
}

// ---------------------------------------------------------------- signup + thank-you
function v3Signup(html, lang, ctx) {
  const g = take(html, '.st-grid-29'); const t = take(g, '.st-box-41');
  const c = (data(ctx, lang, 'consult') || {}).copy || {};
  const trust = (c.trust || []).map((x) => `<div class="v3-inset"><dt>${esc(x.label)}</dt><dd class="num">${esc(x.val)}</dd></div>`).join('');
  const chans = consultChannels(lang).map((x) => `<li><a class="v3-btn v3-btn--line" href="${esc(x.href)}"${x.newTab !== false ? ' target="_blank" rel="noopener"' : ''}>${esc(x.name)}</a></li>`).join('');
  const side = `<div class="sv3-signup__side"><div class="sv3-signup__team">${mus('bc-ic-support-256', 64, '', 'sv3-signup__ic')}<div><p class="sv3-signup__name">${esc(c.team || '')}</p><p class="sv3-signup__tag">${esc(c.tag || '')}</p></div></div>${c.intro ? `<p class="sv3-signup__intro">${esc(c.intro)}</p>` : ''}${trust ? `<dl class="sv3-signup__trust">${trust}</dl>` : ''}${c.chatTitle && chans ? `<p class="sv3-signup__chat">${esc(c.chatTitle)}</p><ul class="sv3-signup__chans">${chans}</ul>` : ''}</div>`;
  const instr = panel(`<div class="sv3-signup">${addCls(take(g, '.st-card-31'), 'sv3-signup__form')}${side}</div>`, 'sv3-instr__panel');
  // the source's eyebrow pill is an empty decoration: the chips carry the consult team's own tag and trust figure instead
  const chips = [c.tag, ...(c.trust || []).slice(0, 1).map((x) => `${x.val} ${x.label}`)].filter(Boolean).map((x, i) => `<span class="v3-chip v3-chip--glass sv3-chip">${i ? '' : '<span class="v3-chip__dot"></span>'}${esc(x)}</span>`).join('');
  const top = hero({ key: 'signup', chips, h1: take(t, 'h1'), lead: take(t, 'p'), instr, scene: 'bc-ic-rebate' });
  return `<div class="sv3-page">${top}</div>`;
}
function v3SignupOk(html) {
  const b = take(html, '.st-box-42'); const s = take(b, 'section.st-sec-15'); const duo = take(b, '.st-grid-30'); const soc = take(b, 'section.st-sec-18');
  const sk = kids(inner(s)).map((n) => n.outer);
  const pic = sk.find((x) => x.startsWith('<picture')) || '';
  const h1 = take(s, 'h1'); const ctas = take(s, '.st-row-60');
  const rest = sk.filter((x) => x !== pic && x !== h1 && x !== ctas).join('');
  const top = hero({ key: 'signupOk', chips: pic ? `<span class="sv3-okpic">${pic}</span>` : '', h1, lead: `<div class="sv3-oktext">${rest}</div>`, ctas: inner(ctas), instr: addCls(duo, 'sv3-duo'), scene: 'bc-ic-step-receive' });
  const s1 = sec(addCls(soc, 'v3-panel sv3-okfollow'), { band: true, cls: 'sv3-okend' });
  return `<div class="sv3-page">${top}${s1}</div>`;
}

// ---------------------------------------------------------------- copy trading / media kit
function v3Copy(html) {
  const s = take(html, 'section.st-sec-22'); const t = take(s, '.st-box-55');
  return `<div class="sv3-page">${hero({ key: 'copy', h1: take(t, 'h1'), lead: take(t, 'p'), instr: addCls(take(s, '.st-card-39'), 'v3-panel sv3-empty'), scene: 'bc-eco-copy' })}</div>`;
}
function v3Mediakit(html) {
  const c = take(html, '.st-card-40');
  return `<div class="sv3-page">${hero({ key: 'mediakit', h1: take(c, 'h1'), lead: take(c, 'p'), ctas: inner(take(c, '.st-row-65')), instr: panel(addCls(take(c, '.st-grid-36'), 'sv3-formats'), 'sv3-kit'), scene: 'bc-ic-announcement' })}</div>`;
}

const V3 = { about: v3About, contact: v3Contact, partner: v3Partner, community: v3Community, brand: v3Brand, referral: v3Referral, vip: v3Vip, signup: v3Signup, signupOk: v3SignupOk, copy: v3Copy, mediakit: v3Mediakit };
export function v3Layout(key, lang, html, ctx) {
  const f = V3[key]; if (!f) return html;
  let out;
  try { out = f(html, lang, ctx); } catch (e) { throw new Error(`v3Layout(${key}/${lang}): ${e.message}`); }
  // safety net (other agents edit src/data): every link, id, tracking hook, countup, form field and details block of the
  // source must survive the re-composition; if one is lost, ship the source markup and say so instead of breaking behaviour
  const bag = (h) => [...h.matchAll(/s(href|id|data-track-id|data-countup|name|data-copy|data-cb|data-consult|data-partner-form)="([^"]*)"|<(details)/g)].map((m) => m[3] || `${m[1]}=${m[2]}`);
  const have = bag(out); const lost = [];
  for (const x of bag(html)) { const i = have.indexOf(x); if (i < 0) lost.push(x); else have.splice(i, 1); }
  if (lost.length) { console.warn(`! v3Layout(${key}/${lang}) lost ${lost.length} hook(s) (${lost.slice(0, 4).join(', ')}): source layout shipped`); return html; }
  return out;
}
// shared with legal.mjs / forex.mjs / chrome-routes.mjs
export { find as v3Find, findAll as v3FindAll, kids as v3Kids, addCls as v3AddCls, kick as v3Kick, mus as v3Mus, hero as v3Hero, sec as v3Sec };
