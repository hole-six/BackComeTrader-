// Shared page shell. OWNER: T0-foundation. Signature is a frozen contract — every page module calls it.
//
// renderPage({
//   lang: 'vi' | 'en',
//   url: '/vi/broker/exness',          // canonical local path (no trailing slash)
//   title: 'Hoàn phí Exness | BackComTrader',
//   description: '...',
//   body: '<main>...</main>',          // page-specific HTML (everything between header and footer)
//   css: ['/assets/css/pages/brokers.css'],
//   js: ['/assets/js/pages/brokers.js'],
//   bodyClass: 'page-broker',
//   chrome: 'full' | 'app' | 'none',   // full = site header+footer; app = slim header, no footer (chart/reader); none = bare
//   alternates: { vi: '/vi/...', en: '/en/...' }, // for hreflang + language switcher
//   head: '',                          // extra raw <head> HTML (JSON-LD, preload...)
// }) => full HTML document string
//
// Page bodies should wrap their content in <main id="main"> (skip link target). Site-wide behaviour hooks
// (accordions, tabs, toasts, copy buttons, reveal-on-scroll, count-up…) are documented at the top of
// /assets/js/core.js; shared component classes live in /assets/css/components.css (see /styleguide).
import { header, footer, overlays } from './chrome.mjs';
import { applyRedirects } from './redirects.mjs';
import { BRAND, brandHtml, brandText } from '../config/brand.mjs';
import { pageTitle } from '../lib/seo-titles.mjs';
import { stripHiddenLinks, supportedScript } from '../config/brokers.mjs';
import { LANGS } from '../config/langs.mjs';
import { jsDictTags } from '../lib/i18n.mjs';
import { homeFallbacks, hreflangOf, ogLocale } from '../lib/lang-pages.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Content-hash version on our own CSS / JS URLs (/assets/x.js -> /assets/x.js?h=<8 hex of the file>): nginx serves an
// ?h= asset with a one-year immutable Cache-Control (deploy/nginx-backcomtrader.vn.conf), so a repeat visit loads
// scripts and styles from the browser cache without a single revalidation round trip, and a changed file gets a new URL.
const ASSET_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const assetVer = new Map();
// CI rewrites shipped JS/CSS after the build (scripts/brand/scrub-dist.mjs, deploy/guards/*.pl): their source is part of
// every version, so a changed rewrite rule also gives every asset a new URL
const POST_BUILD = ['scripts/brand/scrub-dist.mjs', 'scripts/brand/no-forex.mjs', 'deploy/guards/socials.pl', 'deploy/guards/applinks.pl'].map((p) => { try { return readFileSync(ASSET_ROOT + p); } catch { return ''; } });
export function assetHref(path) {
  if (!/^\/assets\/[\w./-]+\.(?:css|js|mjs)$/.test(path)) return path;
  let v = assetVer.get(path);
  if (v === undefined) {
    try {
      const h = createHash('sha1').update(readFileSync(ASSET_ROOT + path.slice(1)));
      for (const rule of POST_BUILD) h.update(rule);
      v = h.digest('hex').slice(0, 8);
    } catch { v = ''; }
    assetVer.set(path, v);
  }
  return v ? `${path}?h=${v}` : path;
}
// AI assistant (docs/ai-assistant.md): one deferred script; it injects its stylesheet and imports the Markdown renderer
// only when the assistant is enabled, so both URLs travel as data attributes (content-hashed like every asset).
export function aiChatTag() {
  return `<script src="${assetHref('/assets/js/ai-chat.js')}" data-css="${assetHref('/assets/css/ai-chat.css')}" data-md="${assetHref('/assets/js/app/indicator-md.js')}" defer></script>`;
}
function versioned(html) {
  return html.replace(/((?:src|href)=")(\/assets\/[\w./-]+\.(?:css|js|mjs))(")/g, (_m, a, p, z) => a + assetHref(p) + z);
}

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// owner's Meta Pixel id (docs/KEYS.md): set META_PIXEL_ID at build time; core.js loads nothing without it
const PIXEL = /^\d{6,20}$/.test(process.env.META_PIXEL_ID || '') ? process.env.META_PIXEL_ID : '';
// default share image: our own asset on the main domain (docs/DECISIONS.md "NO backcom.io anywhere")
const OG = { vi: `${BRAND.origin}/assets/img/brand/og-home-vi.jpg`, en: `${BRAND.origin}/assets/img/brand/og-home-en.jpg` };

// Google consent mode defaults, applied before any tag (source inline script #1). Only queues into dataLayer:
// no third-party request is made by this snippet. A valid stored bc_consent_v1 choice is re-applied as an update.
const CONSENT_DEFAULTS = "<script>(function(){window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',region:['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IS','IE','IT','LV','LI','LT','LU','MT','NL','NO','PL','PT','RO','SK','SI','ES','SE','GB','CH']});try{var o=JSON.parse(localStorage.getItem('bc_consent_v1')||'null');if(o&&o.rev===2&&typeof o.ts==='number'&&Date.now()-o.ts<=31536000000){var g=function(b){return b===true?'granted':'denied'};gtag('consent','update',{analytics_storage:g(o.analytics),ad_storage:g(o.marketing),ad_user_data:g(o.marketing),ad_personalization:g(o.marketing)})}}catch(e){}})();</script>";

// live languages (own home page exists): the switcher sends a language without this exact page there (src/lib/lang-pages.mjs)
const HOME_FALLBACK = homeFallbacks();

// dir=rtl pages (every registry language with dir "rtl": ar, ur, fa, he): mirrored overrides generated by scripts/gen-rtl.mjs (assets/css/rtl/core.css + one file per page
// stylesheet that needs it, same relative path), then the hand-written assets/css/rtl.css (icon flips, bidi, fonts).
const rtlSheets = (css) => ['/assets/css/rtl/core.css', ...css.map((h) => h.replace(/^\/assets\/css\//, '/assets/css/rtl/')).filter((h) => h.startsWith('/assets/css/rtl/') && existsSync(ASSET_ROOT + h.slice(1))), '/assets/css/rtl.css']
  .map((h) => `<link rel="stylesheet" href="${h}">`).join('\n') + '\n';

export function renderPage(o) {
  const {
    lang = 'vi', url = '/', title = BRAND.name, description = '', body = '',
    css = [], js = [], bodyClass = '', chrome = 'full', alternates = {}, head = '', manifest = '/site.webmanifest',
  } = o;
  const alt = Object.entries(alternates)
    .map(([l, href]) => `<link rel="alternate" hreflang="${hreflangOf(l)}" href="https://backcomtrader.vn${href}">`).join('\n');
  const xdef = alternates.en ? `\n<link rel="alternate" hreflang="x-default" href="https://backcomtrader.vn${alternates.en}">` : '';
  const hasOg = /property="og:image"/.test(head);
  const guestSupport = chrome === 'full' || chrome === 'app';
  // Brand wording rule (src/config/brand.mjs): "Backcom.io"/products -> BackComTrader, the generic word "Backcom" stays;
  // URLs, e-mails, codes, handles and channel names untouched. One site suffix in the title.
  const T = pageTitle(title, url); const D = brandText(description);
  return versioned(`<!doctype html>
<html lang="${lang === 'vi' ? 'vi-VN' : (LANGS[lang]?.html || 'en')}"${LANGS[lang]?.dir === 'rtl' ? ' dir="rtl"' : ''} data-theme="dark" data-scroll-behavior="smooth">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(T)}</title>
<meta name="description" content="${esc(D)}">
<meta name="theme-color" content="${BRAND.themeColor.dark}">
<meta name="application-name" content="${BRAND.short}">
<meta name="apple-mobile-web-app-title" content="${BRAND.short}">
<link rel="canonical" href="https://backcomtrader.vn${url}">
${alt}${xdef}
<meta property="og:title" content="${esc(T)}">
<meta property="og:description" content="${esc(D)}">
<meta property="og:url" content="https://backcomtrader.vn${url}">
<meta property="og:site_name" content="${BRAND.name}">
<meta property="og:locale" content="${ogLocale(lang)}">
${hasOg ? '' : `<meta property="og:image" content="${OG[lang] || OG.en}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n`}<meta name="twitter:card" content="summary_large_image">
${PIXEL ? `<meta name="bc-meta-pixel" content="${PIXEL}">
` : ''}<link rel="icon" href="/assets/img/brand/favicon.svg" type="image/svg+xml" sizes="any">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/img/brand/apple-icon.png" sizes="180x180">
<link rel="manifest" href="${esc(manifest)}">
<script>(function(){var d=document.documentElement,s=null;try{s=localStorage.getItem('bc-theme')}catch(e){}var t=s==='light'?'light':'dark';d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'${BRAND.themeColor.light}':'${BRAND.themeColor.dark}')})();</script>
${chrome === 'none' ? '' : CONSENT_DEFAULTS}
${supportedScript()}
<link rel="preload" href="/assets/fonts/be-vietnam-pro-400-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/be-vietnam-pro-600-latin.woff2" as="font" type="font/woff2" crossorigin media="(min-width: 64rem)">
${lang === 'vi' ? '<link rel="preload" href="/assets/fonts/be-vietnam-pro-400-vietnamese.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="/assets/fonts/be-vietnam-pro-600-vietnamese.woff2" as="font" type="font/woff2" crossorigin media="(min-width: 64rem)">\n' : ''}<link rel="stylesheet" href="/assets/css/fonts.css">
<link rel="stylesheet" href="/assets/css/tokens.css">
<link rel="stylesheet" href="/assets/css/base.css">
<link rel="stylesheet" href="/assets/css/components.css">
${css.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
${guestSupport ? '<link rel="stylesheet" href="/assets/css/app/support.css"><link rel="stylesheet" href="/assets/css/app/support-widget.css">' : ''}
${LANGS[lang]?.dir === 'rtl' ? rtlSheets(css) : ''}${jsDictTags(lang).head}${brandHtml(head)}
</head>
<body class="${esc(bodyClass)} chrome-${chrome}">
${brandHtml(stripHiddenLinks(`${chrome === 'none' ? '' : header({ lang, url, alternates, chrome, homeFallback: o.homeFallback || HOME_FALLBACK })}
${applyRedirects(body)}
${chrome === 'full' ? footer({ lang, url }) : ''}
${overlays({ lang, url, chrome })}`))}
<script src="/assets/js/core.js" defer></script>
${jsDictTags(lang).script}${chrome === 'none' ? '' : '<script src="/assets/js/site-auth.js" defer></script>\n'}${js.map((s) => `<script src="${s}" defer></script>`).join('\n')}
${chrome === 'full' ? '<script src="/assets/js/broker-live.js" defer></script>\n' : ''}${chrome === 'none' ? '' : '<script src="/assets/js/announce.js" defer></script>\n'}${guestSupport ? `<script type="module" src="${assetHref('/assets/js/guest-support.js')}"></script>
${aiChatTag()}` : ''}</body>
</html>`);
}

export { esc };
