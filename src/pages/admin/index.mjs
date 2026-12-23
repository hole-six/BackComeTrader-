// BackComTrader admin panel (/admin VI, /en/admin EN, /<code>/admin for every language with src/data/<code>/admin-ui.json). OWNER: admin-ui.
// One static HTML shell per route and language (assets/js/admin/routes.js: 85 routes incl. BackComTrader additions).
// The shell = the original admin layout (REA docs/research/rea/admin/screens.md §0): fixed w-72 sidebar with the 7
// collapsible groups, sticky h-16 top bar (burger, search, notifications, user pill with the gold VIP chip), main
// py-10. The page body is rendered client-side by assets/js/admin/app.js (router) from the admin API or DEMO data,
// so no account data is ever baked into the build. Dynamic segments are emitted as "_" placeholders
// (/admin/requests/_/) and need the SPA fallback in docs/research/admin-ui/nginx-admin.conf for deep links.
// Pages are noindex (robots meta) so the GEO post-build skips them.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logoSvg } from '../../layout/logo.mjs';
import { assetHref, aiChatTag } from '../../layout/layout.mjs';
import { LANG_LIST, LANGS as REGISTRY, adminLangCodes, readCatalog, isRtl } from '../../config/app-langs.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { navFor, ROUTES, navLabel: navLabelRaw, isSitePath } = await import(pathToFileURL(join(ROOT, 'assets/js/admin/routes.js')).href);
// Supported brokers (docs/DECISIONS.md): the ONE switch. The sidebar drops crypto-only links while no crypto venue is
// offered, and the page sets window.BC_SUPPORTED for assets/js/admin/venues.js.
const { kindSupported, supportedScript } = await import(pathToFileURL(join(ROOT, 'src/config/brokers.mjs')).href);
const NAV = navFor({ crypto: kindSupported('crypto') });
const { icon } = await import(pathToFileURL(join(ROOT, 'assets/js/admin/icons.js')).href);

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const V = '20261206-editorial';
const ADMIN_LANGS = adminLangCodes();
// admin URL: VI /admin, every other language /<code>/admin
const href = (lang, p) => (lang === 'vi' ? '' : '/' + lang) + p;
// app URL: EN /app, VI /vi/app, other /<code>/app (an app language not built yet is a redirect stub to the English app)
const appHref = (lang, p) => (lang === 'en' ? '/app' : `/${lang}/app`) + p;
// text of a new language: its catalogue maps the ENGLISH source text to the translation (assets/js/admin/core.js tr() on the client)
const CATS = new Map();
const tr = (lang, en) => { if (lang === 'vi' || lang === 'en') return en; if (!CATS.has(lang)) CATS.set(lang, readCatalog(lang, 'admin-ui')); const v = CATS.get(lang)[en]; return typeof v === 'string' && v ? v : en; };
const navLabel = (s, lang) => navLabelRaw(s, lang, (en) => tr(lang, en));
const placeholder = (p) => p.replace(/:(\w+)/g, '_');
const L = (lang, vi, en) => (lang === 'vi' ? vi : lang === 'en' ? en : tr(lang, en));
const navActive = (path, h) => (h === '/admin' ? path === '/admin' : path === h || path.startsWith(h + '/'));

function longest(path, items) {
  let best = null;
  for (const it of items) for (const h of it.children ? it.children.map((c) => c.href) : [it.href]) if (h && navActive(path, h) && (!best || h.length > best.length)) best = h;
  return best;
}

function sidebar(lang, path) {
  const all = NAV.flatMap((g) => g.items);
  const act = longest(path, all);
  const groups = NAV.map((g) => {
    const items = g.items.map((it) => {
      if (it.children) {
        const has = it.children.some((c) => c.href === act);
        return `<li class="ad-nav-p${has ? ' has-active is-open' : ''}"><button type="button" class="ad-nav-a" data-nav-p aria-expanded="${has}">${icon(it.icon)}<span>${esc(navLabel(it.name, lang))}</span>${icon('chevronRight', 'ad-chev')}</button><ul class="ad-nav-sub">${it.children.map((c) => `<li><a class="ad-nav-a${c.href === act ? ' is-active' : ''}" href="${href(lang, c.href)}" data-nav data-href="${c.href}"${c.href === act ? ' aria-current="page"' : ''}><span>${esc(navLabel(c.name, lang))}</span></a></li>`).join('')}</ul></li>`;
      }
      const on = it.href === act;
      return `<li><a class="ad-nav-a${on ? ' is-active' : ''}" href="${href(lang, it.href)}" data-nav data-href="${it.href}"${on ? ' aria-current="page"' : ''}>${icon(it.icon)}<span>${esc(navLabel(it.name, lang))}</span>${it.added ? `<span class="ad-nav-new">${L(lang, 'Mới', 'New')}</span>` : ''}<span class="ad-nav-cnt" data-count="${it.href}" hidden></span></a></li>`;
    }).join('');
    const closed = g.collapsed && !g.items.some((it) => it.href === act || it.children?.some((c) => c.href === act));
    return `<div class="ad-nav-g${closed ? ' is-closed' : ''}" data-group="${g.id}"><button type="button" class="ad-nav-gh" data-nav-g="${g.id}" aria-expanded="${!closed}"><span>${esc(navLabel(g.title, lang))}</span>${icon('chevronDown')}</button><ul class="ad-nav-gl">${items}</ul></div>`;
  }).join('');
  return `<aside class="ad-side" id="ad-side" aria-label="${L(lang, 'Điều hướng admin', 'Admin navigation')}">
<div class="ad-side-top"><a class="ad-logo" href="${href(lang, isSitePath(path) ? '/admin' : '/admin')}" data-nav data-logo>${logoSvg('BackComTrader')}<span class="ad-sr">BackComTrader</span></a><span class="ad-logo-tag">Admin</span><button type="button" class="ad-side-x" data-drawer-close><span class="ad-sr">Close sidebar</span>${icon('x')}</button></div>
<nav class="ad-nav" aria-label="Admin">${groups}</nav>
<div class="ad-side-foot"><span class="ad-side-out"><a href="${appHref(lang, '/dashboard')}">${icon('userCircle', 's3')} BackComTrader App</a><a href="/${lang}">${icon('home', 's3')} ${L(lang, 'Trang chủ', 'Home')}</a></span><span>v1 · ${V.slice(0, 8)}</span></div>
</aside>`;
}

function topbar(lang, route) {
  const group = NAV.find((g) => g.items.some((it) => (it.children ? it.children.some((c) => navActive(route.path.replace(/:.*$/, ''), c.href)) : navActive(route.path.replace(/\/:.*$/, ''), it.href))));
  return `<header class="ad-top">
<button type="button" class="ad-burger" data-drawer-open aria-controls="ad-side"><span class="ad-sr">Open sidebar</span>${icon('menu', 's6')}</button>
<div class="ad-crumb"><span data-crumb-g>${group ? esc(navLabel(group.title, lang)) : ''}</span>${icon('chevronRight')}<b data-crumb>${esc(navLabel(route.title, lang))}</b></div>
<button type="button" class="ad-search" data-cmd aria-label="${L(lang, 'Tìm kiếm', 'Search')}">${icon('search')}<span>${L(lang, 'Tìm trang, khách, giao dịch…', 'Search pages, customers, transactions…')}</span><kbd class="ad-kbd">Ctrl K</kbd></button>
<div class="ad-top-r">
<span class="ad-demo" data-demo hidden title="${L(lang, 'Không có backend trả lời nên trang đang hiện dữ liệu demo giả rõ ràng.', 'No backend answered, so this page shows clearly fake demo data.')}">Demo<span>&nbsp;${L(lang, 'data', 'data')}</span></span>
<a class="ad-ib ad-hide-sm" href="/${lang}" title="${L(lang, 'Trang chủ', 'Home')}" data-x-home><span class="ad-sr">${L(lang, 'Trang chủ', 'Home')}</span>${icon('home')}</a>
<a class="ad-ib ad-hide-sm" href="${appHref(lang, '/dashboard')}" title="BackComTrader App" data-x-app><span class="ad-sr">BackComTrader App</span>${icon('userCircle')}</a>
<label class="ad-ib ad-hide-sm ad-langsel" title="${L(lang, 'Ngôn ngữ', 'Language')}">${icon('translate')}<select class="ad-lang-sel" data-lang-sel aria-label="${L(lang, 'Ngôn ngữ', 'Language')}">${LANG_LIST.map((l) => `<option value="${l.code}"${l.code === lang ? ' selected' : ''}>${esc(l.name)}${ADMIN_LANGS.includes(l.code) ? '' : ' · EN'}</option>`).join('')}</select></label>
<button type="button" class="ad-ib" data-theme-toggle aria-label="${L(lang, 'Đổi giao diện sáng / tối', 'Toggle light / dark')}"><span data-th-dark>${icon('sun')}</span><span data-th-light hidden>${icon('moon')}</span></button>
<button type="button" class="ad-ib" data-notif aria-expanded="false" aria-haspopup="true"><span class="ad-sr">Notifications</span>${icon('bell')}<span class="ad-dot" data-notif-dot hidden></span></button>
<span class="ad-vdiv" aria-hidden="true"></span>
<button type="button" class="ad-pill" data-user aria-expanded="false" aria-haspopup="true"><span class="ad-av" data-u-initial>A</span><span class="ad-pill-n" data-u-name>Admin</span><span class="ad-vip">VIP 1</span></button>
</div>
</header>`;
}

const HEAD_BOOT = `<script>(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}},s=function(k,v){try{localStorage.setItem(k,v)}catch(e){}};var t=g('theme')||g('bc-theme');d.setAttribute('data-theme',t==='light'?'light':'dark');var q=new URLSearchParams(location.search),k=q.get('skin');if(k==='source'||k==='gold')s('bct_skin',k);d.setAttribute('data-skin',g('bct_skin')==='source'?'source':'gold');d.classList.add('ad-checking')})();</script>`;

// ---- docs/KEYS.md (backend agent) -> HTML for /admin/integrations/keys (tiny Markdown subset; no deps)
function md(src) {
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|#[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const slug = (s) => s.toLowerCase().replace(/[`*]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const out = []; const lines = src.replace(/\r/g, '').split('\n'); let i = 0; let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { closeList(); const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { closeList(); const n = h[1].length; out.push(`<h${n} id="${slug(h[2])}">${inline(h[2])}</h${n}>`); i++; continue; }
    if (/^\|/.test(l)) { closeList(); const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]); const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()); out.push(`<table><thead><tr>${cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); continue; }
    const li = l.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/);
    if (li) { const t = li[1] ? 'ol' : 'ul'; if (list !== t) { closeList(); out.push(`<${t}>`); list = t; } out.push(`<li>${inline(li[2])}</li>`); i++; continue; }
    if (!l.trim()) { closeList(); i++; continue; }
    closeList(); const buf = [l]; i++; while (i < lines.length && lines[i].trim() && !/^(#|```|\||\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])) buf.push(lines[i++]); out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  closeList();
  return out.join('\n');
}
const KEYS_MD = join(ROOT, 'docs', 'KEYS.md');
// "NO backcom.io anywhere" (docs/DECISIONS.md): the guide's notes about leftovers of the old site name it neutrally.
const neutral = (s) => s.replace(/(của|và|cho) backcom\.io\b/gi, '$1 site cũ').replace(/backcom\.io's/gi, "the old site's").replace(/(?:https?:\/\/)?(?:[\w-]+\.)?backcom\.io\b/gi, 'the old site');
const keysHtml = existsSync(KEYS_MD) ? md(neutral(readFileSync(KEYS_MD, 'utf8'))) : '';

function page(lang, route) {
  const url = href(lang, placeholder(route.path));
  const title = navLabel(route.title, lang);
  const langs = LANG_LIST.map((l) => ({ c: l.code, n: l.name, b: ADMIN_LANGS.includes(l.code) ? 1 : 0 }));
  const bootJson = JSON.stringify({ lang, dir: isRtl(lang) ? 'rtl' : 'ltr', route: route.path, title, v: V, langs }).replace(/</g, '\\u003c');
  const alt = (l) => (l === 'vi' ? '' : '/' + l) + placeholder(route.path);
  return { url, html: `<!doctype html>
<html lang="${lang === 'vi' ? 'vi' : REGISTRY[lang].html}"${isRtl(lang) ? ' dir="rtl"' : ''} data-theme="dark" data-skin="gold">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="same-origin">
<meta name="theme-color" content="#0B0B0C">
<title>${esc(title)} - BackComTrader Admin</title>
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/assets/img/brand/favicon.svg" type="image/svg+xml">
${ADMIN_LANGS.map((l) => `<link rel="alternate" hreflang="${l === 'vi' ? 'vi' : REGISTRY[l].html}" href="${alt(l)}">`).join('')}
<link rel="preload" href="/assets/fonts/be-vietnam-pro-400-vietnamese.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assetHref('/assets/css/fonts.css')}">
<link rel="stylesheet" href="${assetHref('/assets/css/tokens.css')}">
<link rel="stylesheet" href="${assetHref('/assets/css/admin/admin.css')}"><link rel="stylesheet" href="${assetHref('/assets/css/app/support.css')}"><link rel="stylesheet" href="${assetHref('/assets/css/app/support-widget.css')}"><link rel="stylesheet" href="${assetHref('/assets/css/admin/support.css')}">${isRtl(lang) ? `<link rel="stylesheet" href="${assetHref('/assets/css/rtl/admin/admin.css')}"><link rel="stylesheet" href="${assetHref('/assets/css/admin/rtl-admin.css')}">` : ''}
<link rel="modulepreload" href="/assets/js/admin/app.js?v=${V}">
${HEAD_BOOT}
${supportedScript()}
<noscript><style>.ad-checking .ad-gate{display:none}.ad-checking .ad-shell{visibility:visible}</style></noscript>
</head>
<body class="ad-body">
<a class="ad-skip" href="#ad-main">${L(lang, 'Bỏ qua tới nội dung', 'Skip to content')}</a>
<div class="ad-gate" id="ad-gate" role="status" aria-live="polite"><div><div class="ad-spin" style="margin:0 auto"></div><p class="ad-gate-msg" data-gate-msg>${L(lang, 'Đang kiểm tra quyền admin…', 'Checking admin access…')}</p></div></div>
<div class="ad-shell">
${sidebar(lang, route.path.replace(/\/:.*$/, ''))}
<div class="ad-scrim" data-drawer-close hidden></div>
<div class="ad-wrap">
${topbar(lang, route)}
<main id="ad-main" class="ad-main" tabindex="-1"><div class="ad-page" id="ad-page" data-screen="${route.screen}"><header class="ad-ph"><div class="ad-ph-l"><h1 class="ad-ph-t">${esc(title)}</h1><p class="ad-ph-d"><span class="ad-sk-line w40"></span></p></div></header><div class="ad-stack"><span class="ad-sk-line h8"></span><span class="ad-sk-line h8 w80"></span><span class="ad-sk-line h8 w60"></span></div><noscript><p class="ad-note warn">${L(lang, 'Trang admin cần JavaScript.', 'The admin panel needs JavaScript.')}</p></noscript></div></main>
</div>
</div>
<div id="ad-toasts" class="ad-toasts" aria-live="polite"></div>
${route.screen === 'keysDoc' && keysHtml ? `<template id="ad-keys-doc">${keysHtml}</template>` : ''}
<script type="application/json" id="ad-boot">${bootJson}</script>
<script type="module" src="/assets/js/admin/app.js?v=${V}"></script>
${aiChatTag()}
</body>
</html>
` };
}

export default async function adminPages() {
  const out = [];
  for (const lang of ADMIN_LANGS) for (const r of ROUTES) out.push(page(lang, r));
  // catalogues of the new admin languages, fetched by assets/js/admin/core.js (flat { "English text": "translation" })
  for (const code of ADMIN_LANGS) if (!REGISTRY[code].full) out.push({ url: `/assets/i18n/${code}/admin-ui.json`, html: JSON.stringify(readCatalog(code, 'admin-ui')) });
  return out;
}
