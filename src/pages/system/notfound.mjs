import { CONTACT } from '../../config/brand.mjs';
import { LANG_CODES, NEW_LANG_CODES } from '../../lib/lang-pages.mjs';
import { langView, hrefFor, readDict } from '../../lib/i18n.mjs';
import { uiTree } from '../../lib/ui-tree.mjs';

// 404 page (matches backcom.io's not-found page). Emits /404.html (VI, served by scripts/serve.mjs for any
// missing path) and /en/404.html; the VI document swaps itself for the EN one when the missing path is under /en/.
// OWNER: T0-foundation.
const I = {
  doc: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path><path d="M9 13h6"></path><path d="M9 17h4"></path></svg>',
  chart: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"></path><path d="m7 15 4-4 3 3 5-6"></path></svg>',
  calc: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"></rect><path d="M8 7h8"></path><path d="M8 12h2"></path><path d="M14 12h2"></path><path d="M8 16h2"></path><path d="M14 16h2"></path></svg>',
  phone: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M11 18h2"></path></svg>',
  warn: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"></path><path d="M12 17h.01"></path><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"></path></svg>',
  search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>',
};
const P = '/assets/img/brand/partners/';
const PARTNERS = [['exness', 'Exness', 'exness-300x300.jpeg', '$7.96'], ['xm', 'XM', 'xm-300x300.png', '$18'], ['hfm', 'HFM', 'hfm-300x300.jpg', '$18'], ['vantage', 'Vantage', 'idQAXq_VIl_logos.webp', '$18']];

// Wording: src/data/<code>/ui-misc.json "nf.*" (any language falls back to English). Links / icons / the article choice stay here.
const NF_LINKS = {
  vi: { reads: ['/vi/cach-dang-nhap-exness-khi-bi-chan', '/vi/hoan-phi-exness-muc-hoan-cach-tinh-va-thoi-gian-nhan', '/vi/backcom-1-lot-btc-exness'],
    most: [['/vi/broker', I.chart], ['/vi/tools', I.calc], ['/vi/blog', I.doc], ['/vi/app/register', I.phone]],
    helpLinks: [['https://zalo.me/0826016666', 'Zalo 0826016666'], [CONTACT.telegram, 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp']] },
  en: { reads: ['/en/exness-review', '/en/exness-rebate-rates-calculation-payout-time', '/en/access-broker-sites-with-1-1-1-1-app'],
    most: [['/en/broker', I.chart], ['/en/tools', I.calc], ['/en/blog', I.doc], ['/app/register', I.phone]],
    helpLinks: [[CONTACT.telegram, 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp'], ['mailto:support%40backcom.io', 'Email']] },
};
const T = langView((lang) => {
  const x = uiTree(lang, 'nf', 'ui-misc.json'); const l = NF_LINKS[lang] || NF_LINKS.en; const h = (u) => (NF_LINKS[lang] ? u : hrefFor(lang, u));
  return { ...x, reads: l.reads.map((u, i) => [h(u), x.reads[i]]), most: l.most.map(([u, ic], i) => [h(u), ic, x.most[i].a, x.most[i].b]),
    helpLinks: l.helpLinks.map(([u, t]) => [u, t === 'Email' ? x.email : t]) };
}, 'notfound.T');

function body(lang) {
  const t = T[lang];
  const ext = (h) => (/^https?:|^mailto:/.test(h) ? ' target="_blank" rel="noopener"' : '');
  return `<main id="main" tabindex="-1"><div class="bc-nf">
<section class="bc-nf-hero">
<p class="bc-nf-chip">${I.warn}<span>${t.chip}</span><code data-nf-path>/${lang}/…</code></p>
<p aria-hidden="true" class="bc-nf-num">404</p>
<span class="bc-nf-art"><img src="/assets/img/icons3d/bc-empty-state.webp" width="440" height="440" alt="${t.alt}" decoding="async"></span>
<h1 class="bc-nf-h1">${t.h1}</h1>
<p class="bc-nf-lead">${t.lead}</p>
<form role="search" class="bc-nf-search bc-input-group" action="/${lang}/blog" method="get"><label for="bc-nf-q" class="sr-only">${t.sLabel}</label>${I.search}<input id="bc-nf-q" type="search" name="q" placeholder="${t.sPh}" autocomplete="off"><button type="submit" class="bc-btn bc-btn--cta bc-cta">${t.sBtn}</button></form>
</section>
<div class="bc-nf-grid">
<section class="bc-nf-box"><h2>${t.readsH}</h2><p>${t.readsP}</p><ul class="bc-nf-posts">${t.reads.map(([h, x]) => `<li><a class="bc-nf-post" href="${h}"><span class="bc-nf-post-ic" aria-hidden="true">${I.doc}</span><span class="bc-nf-post-b"><span class="bc-nf-post-t">${x}</span><span class="bc-nf-post-u">${h}</span></span><span class="bc-nf-tag">${t.blogTag}</span></a></li>`).join('')}</ul></section>
<section class="bc-nf-box"><h2>${t.partnersH}</h2><p>${t.partnersP}</p><ul class="bc-nf-partners">${PARTNERS.map(([s, n, img, v]) => `<li><a class="bc-broker-row" href="/${lang}/broker/${s}" data-track="cta_click" data-track-id="404_partner_${s}"><img src="${P + img}" alt="${n}" width="36" height="36" loading="lazy"><span class="bc-broker-row-name">${n}</span><span class="bc-broker-row-val">${t.upTo} <b>${v}</b>/lot</span></a></li>`).join('')}</ul></section>
</div>
<section style="margin-top:2.5rem"><h2 class="t-small t-ink-3" style="font-weight:600">${t.mostH}</h2><div class="bc-nf-tiles">${t.most.map(([h, ic, a, b]) => `<a class="bc-nf-tile" href="${h}"${ext(h)}><span class="bc-card-ic" aria-hidden="true">${ic}</span><span><span class="t-small t-ink" style="display:block;font-weight:600">${a}</span><span class="t-caption t-ink-4" style="display:block">${b}</span></span></a>`).join('')}</div></section>
<section class="bc-nf-help"><p class="t-small t-ink-3">${t.help}</p><div style="display:flex;flex-wrap:wrap;gap:.5rem">${t.helpLinks.map(([h, x]) => `<a class="bc-btn bc-btn--outline bc-btn--md bc-btn--square" href="${h}"${ext(h)}>${x}</a>`).join('')}</div><a class="bc-btn bc-btn--cta bc-btn--md bc-btn--square bc-cta" href="/${lang}">${t.home}</a></section>
</div></main>
<script>(function(){var p=location.pathname,c=document.querySelector('[data-nf-path]'),q=document.getElementById('bc-nf-q');if(c)c.textContent=p;if(q){var s=decodeURIComponent(p.split('/').filter(Boolean).slice(1).join(' ')).replace(/[-_/]+/g,' ').replace(/\\.html?$/,'').trim();if(s)q.value=s}})();</script>`;
}

// every language but Vietnamese shows the English 404 page, unless it has its own wording: a translated language with "nf.title" in
// src/data/<code>/ui-misc.json gets /<code>/404.html and the Vietnamese document swaps itself for that one.
const NON_VI = LANG_CODES.filter((c) => c !== 'vi').join('|');
const OWN = NEW_LANG_CODES.filter((c) => readDict(c, 'ui-misc.json')['nf.title']);
const SWAP_TAIL = `.then(function(r){return r.text()}).then(function(t){document.open();document.write(t);document.close()}).catch(function(){document.documentElement.style.visibility=''})}</script>`;

export default async function (ctx) {
  const swap = '<meta name="robots" content="noindex"><script>' + (OWN.length
    ? `var m=location.pathname.match(/^\\/(${NON_VI})(\\/|$)/);if(m&&location.pathname!=='/en/404.html'){document.documentElement.style.visibility='hidden';fetch(${JSON.stringify(OWN)}.indexOf(m[1])>=0?'/'+m[1]+'/404.html':'/en/404.html')`
    : `if(/^\\/(${NON_VI})(\\/|$)/.test(location.pathname)&&location.pathname!=='/en/404.html'){document.documentElement.style.visibility='hidden';fetch('/en/404.html')`) + SWAP_TAIL;
  return ['vi', 'en', ...OWN].map((lang) => ({
    url: lang === 'vi' ? '/404.html' : `/${lang}/404.html`,
    html: ctx.renderPage({ lang, url: `/${lang}`, title: T[lang].title, description: T[lang].lead, body: body(lang), bodyClass: 'page-404', head: lang === 'vi' ? swap : '<meta name="robots" content="noindex">' }),
  }));
}
