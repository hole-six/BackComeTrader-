// QA visual pass (qa-visual): screenshots of ~30 representative pages, local dist (dark + light) and backcom.io
// (source, read-only GETs) at 1440 and 390, plus automated checks: leftover lime/mint, gold text below AA,
// broken images, horizontal scroll, old brand name in visible text.
//   node qa-visual-shots.cjs [--port=4342] [--src] [--no-local] [--only=key1,key2] [--w=1440,390] [--themes=dark,light]
// Output: docs/research/qa-visual/shots/<key>.<loc-dark|loc-light|src>.<w>.png and report.json (merged per run).
// Safety: on the source every non-GET request is aborted, trackers are aborted, nothing is submitted.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const PORT = arg('port', '4342');
const DO_SRC = process.argv.includes('--src');
const DO_LOCAL = !process.argv.includes('--no-local');
const ONLY = arg('only', '').split(',').filter(Boolean);
const WIDTHS = arg('w', '1440,390').split(',').map(Number);
const THEMES = arg('themes', 'dark,light').split(',');
const OUT = path.resolve(__dirname, '../docs/research/qa-visual/shots');
const AI_ROOT = path.resolve(__dirname, '../ai/html');
fs.mkdirSync(OUT, { recursive: true });

// key, group, local path, source path (null = no source equivalent)
const PAGES = [
  ['home-vi', 'home', '/vi', '/vi'],
  ['home-en', 'home', '/en', '/en'],
  ['about-vi', 'static', '/vi/about-us', '/vi/about-us'],
  ['partner-vi', 'static', '/vi/partner', '/vi/partner'],
  ['forex-vi', 'static', '/vi/forex', '/vi/forex'],
  ['vip-vi', 'static', '/vi/vip', '/vi/vip'],
  ['contact-en', 'static', '/en/contact-us', '/en/contact-us'],
  ['signup-vi', 'static', '/vi/dang-ky-hoan-phi', '/vi/dang-ky-hoan-phi'],
  ['brokers-vi', 'brokers', '/vi/broker', '/vi/broker'],
  ['exness-vi', 'brokers', '/vi/broker/exness', '/vi/broker/exness'],
  ['okx-en', 'brokers', '/en/exchange/okx', '/en/exchange/okx'],
  ['compare-vi', 'brokers', '/vi/so-sanh-hoan-phi-cac-san', '/vi/so-sanh-hoan-phi-cac-san'],
  ['turbo-vi', 'promos', '/vi/exness-turbo', '/vi/exness-turbo'],
  ['luckydraw-vi', 'promos', '/vi/xm-lucky-draw', '/vi/xm-lucky-draw'],
  ['lamboea-vi', 'promos', '/vi/lamboea', '/vi/lamboea'],
  ['bonus-en', 'promos', '/en/bonus', '/en/bonus'],
  ['tools-vi', 'tools', '/vi/tools', '/vi/tools'],
  ['possize-vi', 'tools', '/vi/tools/position-size-calculator', '/vi/tools/position-size-calculator'],
  ['econcal-en', 'tools', '/en/tools/economic-calendar', '/en/tools/economic-calendar'],
  ['feargreed-vi', 'tools', '/vi/tools/chi-so-so-hai-tham-lam', '/vi/tools/chi-so-so-hai-tham-lam'],
  ['hours-vi', 'tools', '/vi/tools/gio-giao-dich-forex', '/vi/tools/gio-giao-dich-forex'],
  ['blog-vi', 'blog', '/vi/blog', '/vi/blog'],
  ['blogcat-en', 'blog', '/en/blog', '/en/blog'],
  ['post-vi', 'blog', '/vi/sideway-la-gi-thi-truong-di-ngang-forex', '/vi/sideway-la-gi-thi-truong-di-ngang-forex'],
  ['author-vi', 'blog', '/vi/author/mrdat', '/vi/author/mrdat'],
  ['chart-vi', 'apps', '/vi/tools/chart', null],
  ['library-vi', 'apps', '/vi/library', null],
  ['libbook-en', 'apps', null, null], // resolved at runtime: first book link on /en/library
  ['notfound', 'system', '/404.html', '/vi/this-page-does-not-exist-qa'],
  ['aihub-vi', 'system', 'AI:/vi/index.html', null],
];

const CAP = { 1440: 6400, 390: 11000 };
const TRACKERS = /googletagmanager|google-analytics|doubleclick|facebook\.(net|com)|tiktok|clarity\.ms|hotjar|connect\.facebook|analytics/;

const CHECKS = () => {
  const lime = [];
  const isLime = (c) => { const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m) return false; const [r, g, b, a] = [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]]; if (a < 0.05) return false; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 60 || g !== mx) return false; const h = ((b - r) / (mx - mn) + 2) * 60; return h >= 75 && h <= 170 && mx > 120; };
  const desc = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className.baseVal ?? el.className).split(' ').filter(Boolean).slice(0, 2).join('.')}`;
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && !(el instanceof SVGSVGElement) && !el.closest('[data-qa-svg]')) { /* inline svg shapes checked below */ }
    const cs = getComputedStyle(el);
    if (cs.display === 'none') continue;
    for (const p of ['color', 'background-color', 'border-top-color', 'border-left-color', 'fill', 'stroke', 'outline-color']) {
      if (p === 'outline-color' && cs.outlineStyle === 'none') continue;
      if (p.startsWith('border') && parseFloat(cs[p.replace('color', 'width')]) === 0) continue;
      if (isLime(cs[p])) lime.push(`${desc(el)} ${p} ${cs[p]}`);
    }
    for (const p of ['backgroundImage', 'boxShadow', 'textShadow']) {
      const v = cs[p]; if (v && v !== 'none' && /rgb/.test(v)) for (const c of v.match(/rgba?\([^)]+\)/g) || []) if (isLime(c)) { lime.push(`${desc(el)} ${p} ${c}`); break; }
    }
  }
  const parse = (c) => { const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c[3] > 0.9) return c; } return parse(getComputedStyle(document.body).backgroundColor); };
  const lowAA = [];
  for (const el of document.querySelectorAll('body *')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.5) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const c = parse(cs.color); if (!c || c[3] < 0.5) continue;
    const bg = bgOf(el); if (!bg) continue;
    const L1 = lum(c), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    const need = big ? 3 : 4.5;
    // all coloured text must pass AA; neutral greys are reported only below 3:1 (cloned muted copy is often 4.0-4.5)
    const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
    const coloured = mx - mn >= 40;
    if (ratio < (coloured ? need : 3)) lowAA.push(`${desc(el)} ${cs.color} on rgb(${bg.slice(0, 3)}) ${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 40)}"`);
  }
  const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src') && !/^https?:\/\/(?!localhost)/.test(i.src)).map((i) => i.getAttribute('src'));
  const bgBroken = [];
  const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
  const wide = sw > cw + 1 ? [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > cw + 2 && r.width > 0 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 5).map(desc) : [];
  const brandHits = document.body.innerText.match(/.{0,30}\b(?:Backcom(?:\.io)?|BackCom(?!Trader)(?:\.io)?|BACKCOM(?!TRADER))\b.{0,20}/g) || [];
  return { lime: [...new Set(lime)].slice(0, 40), limeCount: lime.length, lowAA: [...new Set(lowAA)].slice(0, 30), lowAACount: lowAA.length, broken: [...new Set(broken)], bgBroken, hscroll: sw > cw + 1, wide, brand: brandHits.length, brandHits: brandHits.slice(0, 8), title: document.title, height: document.documentElement.scrollHeight };
};

async function settle(page) {
  await page.evaluate(async () => {
    document.querySelectorAll('[data-rv],.rv,.reveal').forEach((e) => e.classList.add('is-in', 'rv-in', 'in'));
    const H = Math.min(document.body.scrollHeight, 30000);
    for (let y = 0; y < H; y += 450) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); }
    window.scrollTo(0, 0);
    /* no forced eager: sizes=auto + eager breaks srcset selection */
    await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
  }).catch(() => {});
  await page.waitForTimeout(900);
  // second pass: some listings re-render their cards client-side after load (new lazy imgs)
  await page.evaluate(async () => {
    /* no forced eager: sizes=auto + eager breaks srcset selection */
    await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
    await Promise.race([Promise.all([...document.images].filter((i) => i.complete && i.naturalWidth).map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]);
  }).catch(() => {});
  await page.waitForTimeout(300);
}

async function shoot(page, file, w) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 2000);
  await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, CAP[w]) }, timeout: 90000 });
}

(async () => {
  const reportFile = path.join(OUT, 'report.json');
  let report = {}; try { report = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch {}
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-dev-shm-usage'] });
  const list = PAGES.filter(([k]) => !ONLY.length || ONLY.includes(k));

  if (DO_LOCAL) for (const theme of THEMES) for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: theme });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now()));
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
      } catch {}
      document.documentElement.setAttribute('data-theme', t);
    }, theme);
    await ctx.route('**/*', async (r) => {
      const u = r.request().url();
      if (u.startsWith('http://aihub.local/')) {
        let p = decodeURIComponent(new URL(u).pathname); if (p.endsWith('/')) p += 'index.html';
        const f = path.join(AI_ROOT, p);
        if (!f.startsWith(AI_ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '404' });
        const ext = path.extname(f); const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
        return r.fulfill({ status: 200, contentType: types[ext] || 'application/octet-stream', body: fs.readFileSync(f) });
      }
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      // public read-only market feeds used by the chart and library app pages; everything else (incl. backcom.io) is aborted
      if (r.request().method() === 'GET' && /(hyperliquid\.xyz|binance\.(com|vision)|frankfurter|ecb\.europa|i\.ytimg\.com)/.test(u)) return r.continue();
      return r.abort();
    });
    const page = await ctx.newPage();
    for (const [key, , lp] of list) {
      let url = lp;
      if (key === 'libbook-en') {
        await page.goto(`http://localhost:${PORT}/en/library`, { waitUntil: 'domcontentloaded' });
        url = await page.evaluate(() => { const a = [...document.querySelectorAll('a[href^="/en/library/"]')].map((x) => x.getAttribute('href')).find((h) => /^\/en\/library\/[^/]+\/\d+\/?$/.test(h) || /^\/en\/library\/(?!page|tag|archive|books|contact)[^/]+\/?$/.test(h)); return a; });
        if (!url) { console.log('no book link'); continue; }
        url = url.split('?')[0];
      }
      const full = url.startsWith('AI:') ? `http://aihub.local${url.slice(3)}` : `http://localhost:${PORT}${url}`;
      try {
        const resp = await page.goto(full, { waitUntil: 'load', timeout: 90000 });
        if (key === 'chart-vi') await page.waitForTimeout(3500);
        await settle(page);
        const checks = await page.evaluate(CHECKS);
        const file = path.join(OUT, `${key}.loc-${theme}.${w}.png`);
        await shoot(page, file, w);
        report[`${key}|loc-${theme}|${w}`] = { key, url, status: resp && resp.status(), theme, w, ...checks };
        console.log(`${key} ${theme} ${w} [${resp && resp.status()}] lime=${checks.limeCount} lowAA=${checks.lowAACount} broken=${checks.broken.length} hscroll=${checks.hscroll} brand=${checks.brand}`);
      } catch (e) { console.log(`ERR ${key} ${theme} ${w}: ${e.message.split('\n')[0]}`); }
      fs.writeFileSync(reportFile, JSON.stringify(report, null, 1));
    }
    await ctx.close();
  }

  if (DO_SRC) for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc-theme', 'dark'); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch {} });
    await ctx.route('**/*', (r) => (r.request().method() !== 'GET' || TRACKERS.test(r.request().url()) ? r.abort() : r.continue()));
    const page = await ctx.newPage();
    for (const [key, , , sp] of list) {
      if (!sp) continue;
      const file = path.join(OUT, `${key}.src.${w}.png`);
      if (fs.existsSync(file) && !process.argv.includes('--force')) continue;
      try {
        await page.goto(`https://backcom.io${sp}`, { waitUntil: 'load', timeout: 90000 });
        await settle(page);
        await page.evaluate(() => { for (const s of ['#bcdc', '[data-consent]', '.bc-cookie', '#bc-consent']) document.querySelectorAll(s).forEach((e) => e.remove()); }).catch(() => {});
        await shoot(page, file, w);
        console.log(`src ${key} ${w} ok`);
      } catch (e) { console.log(`ERR src ${key} ${w}: ${e.message.split('\n')[0]}`); }
    }
    await ctx.close();
  }
  await browser.close();
})();
