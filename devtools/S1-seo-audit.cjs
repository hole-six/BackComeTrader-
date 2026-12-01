// S1-seo-geo-foundation: audit what backcom.io emits for SEO/GEO on representative pages.
// Usage (from devtools/): node S1-seo-audit.cjs [outFile]
// Writes JSON to ../docs/research/S1-seo-geo/audit.json (default). Read-only against the live site.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ORIGIN = 'https://backcom.io';
const PAGES = process.env.S1_PAGES ? process.env.S1_PAGES.split(',') : [
  '/vi', '/en', '/vi/about-us', '/vi/broker', '/vi/broker/exness', '/en/broker/exness',
  '/vi/exchange/okx', '/vi/so-sanh-hoan-phi-cac-san', '/vi/tools', '/vi/tools/position-size-calculator',
  '/en/tools/candlestick-patterns', '/vi/blog', '/vi/blog/hoan-phi', '/vi/forex-co-phai-co-bac-khong',
  '/en/is-forex-gambling-differences-real-risks', '/vi/author/backcom', '/vi/bonus/xm-lucky-draw-event',
  '/vi/lamboea/lambo-v10', '/vi/dang-ky-hoan-phi',
];
const TEXT_FILES = [
  '/robots.txt', '/llms.txt', '/llms-full.txt', '/sitemap.xml', '/sitemap_index.xml', '/vi/sitemap.xml',
  '/en/sitemap.xml', '/sitemap-vi.xml', '/.well-known/ai.txt', '/ai.txt', '/manifest.webmanifest', '/manifest.json',
  '/vi.md', '/vi/broker/exness.md', '/humans.txt', '/feed.xml', '/rss.xml', '/vi/rss.xml', '/vi/feed',
];
const UA_BOTS = {
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
};

function rawSignals(html) {
  const m = (re) => (html.match(re) || [])[1] || null;
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((x) => x[1]);
  return {
    bytes: Buffer.byteLength(html),
    title: m(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: m(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i),
    canonical: m(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i),
    hreflangCount: (html.match(/hreflang=/gi) || []).length,
    jsonLdBlocks: ld.length,
    h1InRaw: (html.match(/<h1[\s>]/gi) || []).length,
    textInRaw: html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length,
  };
}

async function fetchText(url, ua) {
  try {
    const r = await fetch(url, { redirect: 'manual', headers: ua ? { 'user-agent': ua } : {} });
    const body = r.status < 300 ? await r.text() : '';
    return {
      status: r.status, location: r.headers.get('location'), type: r.headers.get('content-type'),
      xRobots: r.headers.get('x-robots-tag'), cache: r.headers.get('cache-control'), server: r.headers.get('server'),
      vary: r.headers.get('vary'), linkHeader: r.headers.get('link'), body,
    };
  } catch (e) { return { error: String(e) }; }
}

(async () => {
  const out = { origin: ORIGIN, checked: new Date().toISOString(), files: {}, pages: [] };
  for (const f of TEXT_FILES) {
    const r = await fetchText(ORIGIN + f);
    const html = /<html/i.test(r.body || '');
    out.files[f] = { status: r.status, type: r.type, location: r.location, isHtmlShell: html, xRobots: r.xRobots,
      head: html ? '(html page)' : (r.body || '').slice(0, 4000), length: (r.body || '').length };
  }
  // Bare root redirect behaviour
  out.rootRedirect = await fetchText(ORIGIN + '/').then((r) => ({ status: r.status, location: r.location, vary: r.vary }));
  out.trailingSlash = await fetchText(ORIGIN + '/vi/broker/').then((r) => ({ status: r.status, location: r.location }));
  out.wwwRedirect = await fetchText('https://www.backcom.io/vi').then((r) => ({ status: r.status, location: r.location, error: r.error }));

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  for (const p of PAGES) {
    const url = ORIGIN + p;
    const raw = await fetchText(url);
    const rawBot = await fetchText(url, UA_BOTS.gptbot);
    const page = await ctx.newPage();
    const reqs = [];
    page.on('response', async (res) => {
      try {
        const h = res.headers();
        reqs.push({ url: res.url(), type: res.request().resourceType(), size: +(h['content-length'] || 0) });
      } catch {}
    });
    await page.addInitScript(() => {
      window.__lcp = 0; window.__cls = 0;
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });
    let status = null;
    try {
      const resp = await page.goto(url, { waitUntil: process.env.S1_WAIT || 'networkidle', timeout: 60000 });
      status = resp && resp.status();
    } catch (e) { status = 'timeout'; }
    await page.waitForTimeout(800);
    const data = await page.evaluate((origin) => {
      const q = (s) => document.querySelector(s);
      const metas = {};
      document.querySelectorAll('meta[property], meta[name]').forEach((m) => {
        const k = m.getAttribute('property') || m.getAttribute('name');
        if (/^(og:|twitter:|article:|robots|googlebot|description|keywords|author|theme-color|viewport|application-name|format-detection|google-site-verification|msvalidate)/.test(k)) metas[k] = m.getAttribute('content');
      });
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => {
        try { return JSON.parse(s.textContent); } catch (e) { return { __parseError: String(e), raw: s.textContent.slice(0, 200) }; }
      });
      const types = [];
      const walk = (o) => {
        if (Array.isArray(o)) return o.forEach(walk);
        if (o && typeof o === 'object') { if (o['@type']) types.push([].concat(o['@type']).join('+')); Object.values(o).forEach(walk); }
      };
      walk(ld);
      const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({ l: +h.tagName[1], t: h.textContent.trim().replace(/\s+/g, ' ').slice(0, 90), vis: !!(h.offsetWidth || h.offsetHeight) }));
      let skips = 0; for (let i = 1; i < heads.length; i++) if (heads[i].l - heads[i - 1].l > 1) skips++;
      const links = [...document.querySelectorAll('a[href]')];
      const internal = new Set(), external = new Set(); let nofollow = 0, sponsored = 0, blank = 0, inMain = 0, emptyText = 0;
      const main = q('main');
      links.forEach((a) => {
        const u = new URL(a.getAttribute('href'), location.href);
        const rel = (a.getAttribute('rel') || '');
        if (/nofollow/.test(rel)) nofollow++; if (/sponsored/.test(rel)) sponsored++;
        if (a.target === '_blank') blank++;
        if (!a.textContent.trim() && !a.getAttribute('aria-label') && !a.querySelector('img[alt]:not([alt=""])')) emptyText++;
        if (u.origin === origin) { internal.add(u.pathname); if (main && main.contains(a)) inMain++; } else if (/^https?:/.test(u.protocol)) external.add(u.host);
      });
      const imgs = [...document.querySelectorAll('img')];
      const imgInfo = {
        total: imgs.length,
        noAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
        emptyAlt: imgs.filter((i) => i.getAttribute('alt') === '').length,
        noDims: imgs.filter((i) => !i.getAttribute('width') || !i.getAttribute('height')).length,
        lazy: imgs.filter((i) => i.loading === 'lazy').length,
        formats: imgs.reduce((acc, i) => { const s = (i.currentSrc || i.src || ''); const ext = (s.match(/\.(webp|avif|png|jpe?g|svg|gif)(\?|$)/i) || [])[1] || (s.includes('/_next/image') ? 'next-image' : 'other'); acc[ext] = (acc[ext] || 0) + 1; return acc; }, {}),
        samplesAlt: imgs.slice(0, 6).map((i) => i.getAttribute('alt')),
      };
      const crumbsVisible = !!q('nav[aria-label*="readcrumb" i], [class*="breadcrumb" i], ol[itemtype*="BreadcrumbList"]');
      const nav = performance.getEntriesByType('navigation')[0] || {};
      return {
        htmlLang: document.documentElement.lang,
        title: document.title, titleLen: document.title.length,
        description: (q('meta[name="description"]') || {}).content || null,
        canonical: (q('link[rel="canonical"]') || {}).href || null,
        hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => `${l.hreflang}=${l.getAttribute('href')}`),
        altLinks: [...document.querySelectorAll('link[rel="alternate"]:not([hreflang])')].map((l) => `${l.type}=${l.getAttribute('href')}`),
        metas, ldTypes: types, ld, headings: heads, headingSkips: skips,
        h1: heads.filter((h) => h.l === 1).map((h) => h.t),
        links: { total: links.length, internalUnique: internal.size, internalInMain: inMain, externalHosts: [...external].slice(0, 25), nofollow, sponsored, blank, emptyText, sampleInternal: [...internal].slice(0, 60) },
        imgs: imgInfo, crumbsVisible, hasMain: !!main,
        words: (main || document.body).innerText.split(/\s+/).filter(Boolean).length,
        timing: { ttfb: Math.round(nav.responseStart || 0), dcl: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0), lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(3) },
        transfer: performance.getEntriesByType('resource').reduce((a, r) => { a.n++; a.kb += (r.transferSize || 0) / 1024; if (r.initiatorType === 'script') a.jsKb += (r.encodedBodySize || 0) / 1024; if (r.initiatorType === 'css' || /\.css/.test(r.name)) a.cssKb += (r.encodedBodySize || 0) / 1024; if (r.initiatorType === 'img') a.imgKb += (r.encodedBodySize || 0) / 1024; return a; }, { n: 0, kb: (nav.transferSize || 0) / 1024, jsKb: 0, cssKb: 0, imgKb: 0 }),
      };
    }, ORIGIN);
    for (const k of ['kb', 'jsKb', 'cssKb', 'imgKb']) data.transfer[k] = Math.round(data.transfer[k]);
    out.pages.push({
      path: p, status, headers: { xRobots: raw.xRobots, cache: raw.cache, server: raw.server, type: raw.type, link: raw.linkHeader },
      raw: rawSignals(raw.body || ''), rawGptbot: { status: rawBot.status, ...rawSignals(rawBot.body || '') },
      requests: reqs.length, ...data,
    });
    console.log(`${status} ${p} title=${data.titleLen} ld=[${[...new Set(data.ldTypes)].join(',')}] hreflang=${data.hreflang.length} h1=${data.h1.length} lcp=${data.timing.lcp}`);
    await page.close();
  }
  await browser.close();
  const file = process.argv[2] || path.join(__dirname, '..', 'docs', 'research', 'S1-seo-geo', 'audit.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  console.log('wrote', file);
})();
