// Flow: static pages (VI) — interactive controls on each page type + cookie consent flows.
const summary = `JSON.stringify({path: location.pathname, title: document.title, h1: document.querySelector('h1')?.textContent.trim(), canonical: document.querySelector('link[rel=canonical]')?.href, alternates: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(l=>l.hreflang+'='+new URL(l.href).pathname), forms: [...document.querySelectorAll('main form')].map(f=>f.className+':'+[...f.elements].map(e=>e.name||e.type).join(',')), buttons: [...document.querySelectorAll('main button')].map(b=>(b.getAttribute('aria-label')||b.textContent).trim().slice(0,40)).slice(0,30), details: document.querySelectorAll('main details').length, dialogs: document.querySelectorAll('main dialog').length, copy: [...document.querySelectorAll('main [data-copy]')].map(e=>e.dataset.copy).slice(0,10), downloads: [...document.querySelectorAll('main a[download], main a[href$=".zip"], main a[href$=".png"], main a[href$=".svg"], main a[href$=".pdf"]')].map(a=>a.getAttribute('href')).slice(0,30), tracks: [...new Set([...document.querySelectorAll('main [data-track]')].map(e=>e.dataset.track+(e.dataset.trackId?':'+e.dataset.trackId:'')))].slice(0,40), ext: [...new Set([...document.querySelectorAll('main a[href^=http]')].map(a=>a.getAttribute('href')))].slice(0,30), rv: document.querySelectorAll('[data-rv]').length, countups: [...document.querySelectorAll('main .sr-only')].map(e=>e.textContent).slice(0,12)})`;
const ck = `JSON.stringify({bar: !!document.querySelector('.bc-ck-bar'), panel: !!document.querySelector('.bc-ck-panel'), switches: [...document.querySelectorAll('.bc-ck-panel input[role=switch]')].map(i=>i.id.split('-').pop()+':'+i.checked), overflow: document.documentElement.style.overflow, consent: localStorage.getItem('bc_consent_v1'), gaCookies: document.cookie.split('; ').filter(c=>/^_ga/.test(c)).map(c=>c.split('=')[0])})`;
module.exports = {
  viewport: { width: 1440, height: 900 },
  clearStorage: true,
  steps: [
    { id: 'home-load', do: 'goto', url: 'https://backcom.io/vi', ms: 1500, read: { ck } },
    { id: 'disclaimer-esc', do: 'press', sel: '#bcdc', key: 'Escape', ms: 600, read: { ck, disc: `localStorage.getItem('bc_disc_v1')` } },
    { id: 'cookie-customize', do: 'click', sel: '.bc-ck-bar .bc-ck-btn.is-quiet', ms: 400, read: { ck } },
    { id: 'cookie-toggle-marketing', do: 'click', sel: '.bc-ck-panel li:nth-child(3) .bc-ck-row', ms: 200, read: { ck } },
    { id: 'cookie-esc', do: 'press', sel: '.bc-ck-panel', key: 'Escape', ms: 300, read: { ck } },
    { id: 'cookie-customize-2', do: 'click', sel: '.bc-ck-bar .bc-ck-btn.is-quiet', ms: 300, read: { ck } },
    { id: 'cookie-save', do: 'click', sel: '.bc-ck-panel .bc-ck-btn.is-cta', ms: 400, read: { ck } },
    { id: 'cookie-reopen-hash', do: 'goto', url: 'https://backcom.io/vi#cai-dat-cookie', ms: 1200, read: { ck } },
    { id: 'cookie-reject-all', do: 'click', sel: '.bc-ck-panel .bc-ck-foot .bc-ck-btn.is-line >> nth=0', ms: 400, read: { ck } },
    { id: 'cookie-footer-btn', do: 'click', sel: 'footer [data-cookie-settings]', ms: 400, read: { ck } },
    { id: 'cookie-accept-all', do: 'click', sel: '.bc-ck-panel .bc-ck-foot .bc-ck-btn.is-line >> nth=1', ms: 400, read: { ck } },
    { id: 'cookie-preview', do: 'goto', url: 'https://backcom.io/vi?cookie-preview', ms: 1500, read: { ck, tag: `document.querySelector('.bc-ck-tag')?.textContent || null` } },
    { id: 'about', do: 'goto', url: 'https://backcom.io/vi/about-us', ms: 1200, read: { summary } },
    { id: 'contact', do: 'goto', url: 'https://backcom.io/vi/contact-us', ms: 1200, read: { summary } },
    { id: 'vip', do: 'goto', url: 'https://backcom.io/vi/vip', ms: 2500, read: { summary } },
    { id: 'partner', do: 'goto', url: 'https://backcom.io/vi/partner', ms: 1200, read: { summary } },
    { id: 'partner-submit-empty', do: 'click', sel: 'main form button[type=submit]', ms: 300, read: { s: `JSON.stringify({valid: document.querySelector('main form').checkValidity(), firstInvalid: document.querySelector('main form :invalid')?.name, msg: document.querySelector('main form :invalid')?.validationMessage})` } },
    { id: 'partner-chip', do: 'click', sel: 'main form .bc-pt-chip >> nth=2', ms: 200, read: { s: `JSON.stringify([...document.querySelectorAll('main form input[name=partnerType]')].map(i=>i.value+':'+i.checked))` } },
    { id: 'partner-bad-phone', do: 'fill', sel: 'main form input[name=phone]', value: 'abc', ms: 100, read: { s: `JSON.stringify({phoneValid: document.querySelector('main form input[name=phone]').validity.valid, pattern: document.querySelector('main form input[name=phone]').pattern})` } },
    { id: 'referral', do: 'goto', url: 'https://backcom.io/vi/chuong-trinh-gioi-thieu', ms: 1200, read: { summary } },
    { id: 'signup', do: 'goto', url: 'https://backcom.io/vi/dang-ky-hoan-phi', ms: 1200, read: { summary } },
    { id: 'signup-success', do: 'goto', url: 'https://backcom.io/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', ms: 1200, read: { summary, robots: `document.querySelector('meta[name=robots]')?.content`, text: `document.querySelector('main')?.innerText.slice(0,1500)` } },
    { id: 'copy-trading', do: 'goto', url: 'https://backcom.io/vi/copy-trading', ms: 1200, read: { summary } },
    { id: 'community', do: 'goto', url: 'https://backcom.io/vi/cong-dong', ms: 1200, read: { summary } },
    { id: 'community-tiktok-load', do: 'click', sel: 'main [data-track-id=community_tiktok_load] >> nth=0', ms: 2500, read: { s: `JSON.stringify({frames: document.querySelectorAll('.bc-cm-tt-frame').length, embedScript: !!document.querySelector('script[src="https://www.tiktok.com/embed.js"]'), iframes: [...document.querySelectorAll('.bc-cm-tt-frame iframe')].map(f=>f.src.slice(0,80))})` } },
    { id: 'brand', do: 'goto', url: 'https://backcom.io/vi/brand-assets', ms: 1200, read: { summary, copyBtns: `JSON.stringify([...document.querySelectorAll('main button[aria-label]')].map(b=>b.getAttribute('aria-label')+'|'+b.textContent.trim()).slice(0,20))` } },
    { id: 'brand-copy', do: 'click', sel: 'main button.bc-press[aria-label] >> nth=0', ms: 200, read: { s: `JSON.stringify([...document.querySelectorAll('main button.bc-press[aria-label]')].slice(0,3).map(b=>b.textContent.trim()+'|'+b.querySelector('[role=status]')?.textContent))` } },
    { id: 'brand-copy-reset', do: 'wait', ms: 2100, read: { s: `JSON.stringify([...document.querySelectorAll('main button.bc-press[aria-label]')].slice(0,3).map(b=>b.textContent.trim()))` } },
    { id: 'media-kit', do: 'goto', url: 'https://backcom.io/vi/media-kit', ms: 1200, read: { summary } },
    { id: 'privacy', do: 'goto', url: 'https://backcom.io/vi/privacy-policy', ms: 1200, read: { summary, toc: `JSON.stringify([...document.querySelectorAll('main nav a[href^="#"], main aside a[href^="#"]')].map(a=>a.getAttribute('href')).slice(0,30))` } },
    { id: 'privacy-print', do: 'eval', js: `(()=>{let called=0;window.print=()=>{called++};const b=document.querySelector('.bc-ldoc-btn');b&&b.click();return {btn: b?b.textContent.trim():null, printCalled: called}})()` },
    { id: 'cookie-policy', do: 'goto', url: 'https://backcom.io/vi/chinh-sach-cookie', ms: 1200, read: { summary } },
    { id: 'risk', do: 'goto', url: 'https://backcom.io/vi/risk-disclaimer', ms: 1200, read: { summary } },
    { id: 'tos', do: 'goto', url: 'https://backcom.io/vi/term-of-service', ms: 1200, read: { summary } }
  ]
};
