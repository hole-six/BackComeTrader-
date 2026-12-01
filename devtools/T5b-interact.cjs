// Exercises every interactive control on a local article page; prints PASS/FAIL lines.
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:4305';
const slug = process.argv[3] || '/vi/sideway-la-gi-thi-truong-di-ngang-forex';
(async () => {
  const b = await chromium.launch();
  const res = [];
  const ok = (n, c, extra = '') => res.push(`${c ? 'PASS' : 'FAIL'} ${n} ${extra}`);
  // desktop
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + slug, { waitUntil: 'load' }); await p.waitForTimeout(800);
  for (const n of [/đồng ý|agree/i]) { const x = p.getByRole('button', { name: n }).first(); if (await x.count()) await x.click().catch(() => {}); }
  // TOC click -> scroll + is-on
  const second = p.locator('.bcp-toc a.bc-toc-h').nth(2);
  const href = await second.getAttribute('href');
  await second.click(); await p.waitForTimeout(1200);
  const on = await p.evaluate(() => [...document.querySelectorAll('.bcp-toc a.is-on')].map(a => a.getAttribute('href')));
  ok('toc click scroll-spy', on.includes(href), JSON.stringify(on));
  const pct = await p.textContent('.bcp-toc [data-read-pct]'); ok('reading pct updates', pct !== '0%', pct);
  const bar = await p.evaluate(() => document.querySelector('[data-read-bar]').style.transform); ok('progress bar', /scaleX\(0\.\d+/.test(bar), bar);
  // FAQ exclusive
  const sums = p.locator('.bcbf summary');
  const nF = await sums.count();
  if (nF > 1) { await sums.nth(1).scrollIntoViewIfNeeded(); await sums.nth(1).click(); await p.waitForTimeout(200);
    const open = await p.evaluate(() => [...document.querySelectorAll('.bcbf details')].map(d => d.open));
    ok('faq exclusive accordion', open.filter(Boolean).length === 1 && open[1], JSON.stringify(open)); }
  // copy link
  const cp = p.locator('.bcp-meta-act [data-copy]');
  await p.evaluate(() => scrollTo(0, 0)); await cp.click(); await p.waitForTimeout(200);
  const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok('copy link', clip.includes('backcom.io' + slug) && await cp.evaluate(e => e.classList.contains('is-copied')), clip);
  // tcx next
  const tr = p.locator('[data-bc-tcx] [data-track]');
  if (await tr.count()) { await tr.scrollIntoViewIfNeeded(); await p.click('[data-bc-tcx] [data-next]'); await p.waitForTimeout(700);
    ok('tcx next scrolls', (await tr.evaluate(e => e.scrollLeft)) > 100); await p.click('[data-bc-tcx] [data-prev]'); await p.waitForTimeout(700); ok('tcx prev', (await tr.evaluate(e => e.scrollLeft)) < 50); }
  // image zoom
  const img = p.locator('.bct-article figure img').first();
  if (await img.count()) { await img.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await img.click(); await p.waitForTimeout(400);
    ok('zoom opens', await p.evaluate(() => document.querySelector('[data-zoom]').open));
    const c1 = await p.textContent('.bcz-count'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); const c2 = await p.textContent('.bcz-count');
    ok('zoom next', c1 !== c2, `${c1} -> ${c2}`); await p.click('.bcz-img'); await p.waitForTimeout(200); ok('zoom in-place', await p.evaluate(() => document.querySelector('.bcz-stage').classList.contains('is-zoomed')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('zoom closes', !(await p.evaluate(() => document.querySelector('[data-zoom]').open))); }
  // ad tooltip
  const info = p.locator('.bcp-side .bcx-adinfo');
  if (await info.count()) { await info.scrollIntoViewIfNeeded(); await info.hover(); await p.waitForTimeout(150); ok('ad tooltip on hover', !(await p.locator('.bcp-side .bcx-adtip').evaluate(e => e.hidden))); }
  const adsrc = await p.getAttribute('.bcp-side [data-ad-img]', 'src'); ok('ad variant', /ad-exness-[abcd]-vi/.test(adsrc), adsrc);
  // disclaimer more
  await p.click('.bcp-disc-more summary'); ok('disclaimer expand', await p.evaluate(() => document.querySelector('.bcp-disc-more').open));
  // broken images
  const broken = await p.evaluate(async () => { const imgs = [...document.images]; for (const i of imgs) { i.loading = 'eager'; } await new Promise(r => setTimeout(r, 2500)); return imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')); });
  ok('no broken images', broken.length === 0, broken.slice(0, 5).join(' '));
  ok('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  // mobile sheet
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const mp = await m.newPage(); await mp.goto(base + slug, { waitUntil: 'load' }); await mp.waitForTimeout(600);
  for (const n of [/đồng ý|agree/i]) { const x = mp.getByRole('button', { name: n }).first(); if (await x.count()) await x.click().catch(() => {}); }
  await mp.click('[data-toc-open]'); await mp.waitForTimeout(400); ok('mobile sheet opens', await mp.evaluate(() => document.querySelector('[data-toc-sheet]').open));
  await mp.click('[data-toc-sheet] .bcp-sheet-a >> nth=2'); await mp.waitForTimeout(1500);
  ok('sheet link closes + navigates', !(await mp.evaluate(() => document.querySelector('[data-toc-sheet]').open)) && (await mp.textContent('[data-toc-n]')) === '3', await mp.textContent('[data-toc-n]'));
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth); ok('mobile no h-scroll', sw <= 390, sw);
  console.log(res.join('\n')); await b.close();
})();
