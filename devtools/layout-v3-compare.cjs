// Layout v3 QA: first-screen montages backcom.io vs ours for the 16 key pages, plus per-page checks on ours
// (horizontal scroll, console errors, unsupported broker links, footer socials).
// Usage (from devtools/): node layout-v3-compare.cjs [--ours=http://localhost:4439] [--only=ours|src] [--pages=home-vi,broker]
// Raw shots are cached in --raw (default: ../docs/research/layout-v3/compare/.raw, not committed); montages go to
// ../docs/research/layout-v3/compare/<page>-1440.png (dark row + light row) and <page>-390.png (4 phones).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const OURS = arg('ours', 'http://localhost:4439');
const ONLY = arg('only', '');
const PAGES_ARG = arg('pages', '');
const OUT = path.resolve(__dirname, '../docs/research/layout-v3/compare');
const RAW = path.resolve(arg('raw', path.join(OUT, '.raw')));
fs.mkdirSync(RAW, { recursive: true });

const PAGES = [
  ['home-vi', '/vi'], ['home-en', '/en'], ['broker-hub', '/vi/broker'], ['broker-exness', '/vi/broker/exness'],
  ['broker-vantage', '/vi/broker/vantage'], ['compare', '/vi/so-sanh-hoan-phi-cac-san'], ['tools-hub', '/vi/tools'],
  ['tool-position', '/vi/tools/position-size-calculator'], ['tool-econcal', '/vi/tools/economic-calendar'],
  ['blog-index', '/vi/blog'], ['blog-article', '/vi/phi-giao-dich-exness'], ['promos-bonus', '/vi/bonus'],
  ['promos-events', '/vi/su-kien-san'], ['about', '/vi/about-us'], ['partner', '/vi/partner'], ['signup', '/vi/dang-ky-hoan-phi'],
].filter(([n]) => !PAGES_ARG || PAGES_ARG.split(',').includes(n));

const SUPPORTED = ['exness', 'xm', 'vantage'];
const SOCIAL_OK = ['facebook.com/share/1Bhr6mVALj', 'youtube.com/@backcomtradervn', 't.me/backcomtradervn', 'tiktok.com/@backcomtrader.vn'];

async function shoot(browser, who, url, width, theme, file) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, deviceScaleFactor: 1, colorScheme: theme });
  await ctx.addInitScript((th) => {
    try {
      localStorage.setItem('bc-theme', th);
      localStorage.setItem('bc_disc_v1', String(Date.now()));
      localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
      localStorage.setItem('bc_riskbar_v1', '1');
    } catch (e) {}
  }, theme);
  if (who === 'ours') await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)); });
  let info = null;
  try {
    await page.goto(url, { waitUntil: who === 'src' ? 'domcontentloaded' : 'load', timeout: 60000 });
    await page.evaluate((th) => { document.documentElement.setAttribute('data-theme', th); document.documentElement.classList.toggle('dark', th === 'dark'); }, theme);
    await page.waitForTimeout(who === 'src' ? 4500 : 1500);
    await page.screenshot({ path: file });
    if (who === 'ours') {
      info = await page.evaluate(({ SUPPORTED, SOCIAL_OK }) => {
        const de = document.documentElement;
        const hscroll = de.scrollWidth - de.clientWidth;
        const brokerLinks = [...document.querySelectorAll('a[href*="/broker/"]')].map((a) => a.getAttribute('href'))
          .filter((h) => /\/broker\/([a-z0-9-]+)/.test(h)).map((h) => h.match(/\/broker\/([a-z0-9-]+)/)[1])
          .filter((s) => !SUPPORTED.includes(s));
        const socials = [...document.querySelectorAll('footer a[href]')].map((a) => a.href)
          .filter((h) => /facebook|youtube|t\.me|tiktok|twitter|x\.com|instagram/.test(h));
        const badSocial = socials.filter((h) => !SOCIAL_OK.some((ok) => h.includes(ok)));
        const legacy = (document.body.innerText.match(/backcom\.io/gi) || []).length;
        return { hscroll, brokerLinks: [...new Set(brokerLinks)], socials: [...new Set(socials)], badSocial, legacy };
      }, { SUPPORTED, SOCIAL_OK });
    }
  } catch (e) { errors.push('fail: ' + e.message.split('\n')[0]); }
  await ctx.close();
  return { info, errors: errors.filter((e) => !/\/api\/|Failed to load resource|ERR_FAILED|net::/.test(e)) };
}

(async () => {
  const browser = await chromium.launch();
  const report = {};
  for (const [name, p] of PAGES) {
    report[name] = {};
    for (const who of ['src', 'ours']) {
      if (ONLY && ONLY !== who) continue;
      const url = who === 'src' ? 'https://backcom.io' + p : OURS + p;
      for (const width of [1440, 390]) for (const theme of ['dark', 'light']) {
        const file = path.join(RAW, `${name}-${who}-${width}-${theme}.png`);
        const r = await shoot(browser, who, url, width, theme, file);
        if (who === 'ours') report[name][`${width}-${theme}`] = r;
        console.log(who, name, width, theme, who === 'ours' ? JSON.stringify({ h: r.info && r.info.hscroll, b: r.info && r.info.brokerLinks, bad: r.info && r.info.badSocial, legacy: r.info && r.info.legacy, err: r.errors }) : (r.errors[0] || 'ok'));
      }
    }
    // montages
    const img = (who, w, th) => { const f = path.join(RAW, `${name}-${who}-${w}-${th}.png`); return fs.existsSync(f) ? 'data:image/png;base64,' + fs.readFileSync(f).toString('base64') : ''; };
    const fig = (src, cap, w) => `<figure style="margin:0;width:${w}px"><figcaption style="padding:0 0 6px">${cap}</figcaption>${src ? `<img src="${src}" style="width:100%;display:block;border-radius:6px">` : '<div style="height:200px;background:#555">missing</div>'}</figure>`;
    const pg = await browser.newPage();
    const css = 'margin:0;background:#2b2b31;font:600 15px system-ui;color:#fff;padding:16px';
    await pg.setViewportSize({ width: 720 * 2 + 48, height: 600 });
    await pg.setContent(`<body style="${css}"><p style="margin:0 0 10px">${name} ${p} · 1440 · left backcom.io, right BackComTrader v3</p>${['dark', 'light'].map((th) => `<div style="display:flex;gap:16px;margin-bottom:14px">${fig(img('src', 1440, th), 'backcom.io · ' + th, 720)}${fig(img('ours', 1440, th), 'BackComTrader v3 · ' + th, 720)}</div>`).join('')}</body>`);
    await pg.waitForTimeout(200); await pg.screenshot({ path: path.join(OUT, `${name}-1440.png`), fullPage: true });
    await pg.setViewportSize({ width: 300 * 4 + 80, height: 600 });
    await pg.setContent(`<body style="${css}"><p style="margin:0 0 10px">${name} ${p} · 390</p><div style="display:flex;gap:16px">${fig(img('src', 390, 'dark'), 'backcom.io dark', 300)}${fig(img('ours', 390, 'dark'), 'v3 dark', 300)}${fig(img('src', 390, 'light'), 'backcom.io light', 300)}${fig(img('ours', 390, 'light'), 'v3 light', 300)}</div></body>`);
    await pg.waitForTimeout(200); await pg.screenshot({ path: path.join(OUT, `${name}-390.png`), fullPage: true });
    await pg.close();
  }
  if (ONLY !== 'src') fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 1));
  await browser.close();
})();
