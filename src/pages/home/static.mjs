// T1 — static pages built from the source's server-rendered markup (src/data/{lang}/static/<key>.json, produced by
// devtools/T1-twc.cjs): about, brand assets, contact, partner, community, rebate signup (+ thank-you), referral, VIP,
// copy trading, media kit. Utility class lists were re-expressed as named st-* classes (CSS in home.css, @twc region).
import { esc, data, meta, PAGES, img, seoPage, stepsFromHtml, linksFromHtml, brokersFromData, socialsStatic, hiddenVenue, isHiddenHref, isHiddenPath, SOCIAL, SOCIALS } from './_shared.mjs';
import { consultConfig, consultChannels } from '../../layout/chrome.mjs';
import { howTo, itemList, financialService } from '../../lib/seo.mjs';

const KEYS = ['about', 'brand', 'contact', 'partner', 'community', 'signup', 'signupOk', 'referral', 'vip', 'copy', 'mediakit', 'cryptocodes'];

// /{lang}/go/{telegram,zalo,whatsapp} are local static redirect pages (chrome-routes.mjs); the remaining server redirects
// of backcom.io (no local page) point straight at their targets.
const GO = {
  // our Facebook page (docs/DECISIONS.md "Socials", 2026-12-02; src/config/brand.mjs SOCIALS)
  '/vi/go/facebook': SOCIAL.facebook, '/en/go/facebook': SOCIAL.facebook,
  '/vi/contact': '/vi/contact-us', '/en/contact': '/en/contact-us',
};
const ASSET = /(https?:\/\/(?:www\.)?backcom\.io)?\/(?:brand|brokers|wp-content\/uploads|media)\/[^\s"'),]+/g;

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
// our channel's name (every Telegram link already opens t.me/backcomtradervn).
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
        body: `<main id="main" class="st-main st-gen page-${key}">${html}</main>`,
        css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css'], js: ['/assets/js/pages/home.js'], bodyClass: `page-${key}`, chrome: 'full',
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
