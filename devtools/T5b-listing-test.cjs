const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:4305';
(async () => {
  const b = await chromium.launch(); const cx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await cx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await cx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const out = []; const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`);
  const grid = () => p.evaluate(() => [...document.querySelectorAll('[data-grid] a')].map(a => a.getAttribute('href').split('/').pop()));
  // index ?pg=2
  await p.goto(B + '/vi/blog?pg=2'); await p.waitForTimeout(1200);
  let g = await grid(); ok('index ?pg=2 renders 9', g.length === 9 && !(await p.$('[data-feat] .bcb-featrow')), g.slice(0, 2).join(','));
  ok('index ?pg=2 title/label', (await p.textContent('[data-list-title]')) === 'Tất Cả Bài Viết' && (await p.textContent('[data-page-label]')) === 'Trang 2 / 30', await p.textContent('[data-page-label]'));
  // compare with source page 2 order
  const src = require('../docs/research/T5b-blog/listing/vi.json').lists['/vi/blog'][1].grid; ok('pg2 order == source', JSON.stringify(src) === JSON.stringify(g), src.slice(0, 2).join(','));
  // search
  await p.goto(B + '/vi/blog'); await p.fill('.bcb-head [data-blog-search] input', 'MT5'); await p.press('.bcb-head [data-blog-search] input', 'Enter'); await p.waitForTimeout(2000);
  ok('search submit -> ?q=', p.url().includes('?q=MT5'), p.url());
  g = await grid(); const head = await p.textContent('.bcb-resulthead').catch(() => '');
  ok('search results', g.length === 9 && /MT5/.test(head), head + ' first=' + g.slice(0, 3).join(','));
  ok('search input keeps q', (await p.inputValue('.bcb-head [data-blog-search] input')) === 'MT5');
  const pgLink = await p.getAttribute('.bcb-pager a.bcb-pg >> nth=0', 'href').catch(() => ''); ok('search pager link', /q=MT5&pg=2/.test(pgLink), pgLink);
  await p.goto(B + '/vi/blog?q=zzzxxqq'); await p.waitForTimeout(1500); ok('search empty state', !!(await p.$('.bcb-empty')), await p.textContent('.bcb-resulthead'));
  await p.goto(B + '/vi/blog?q=Trade%20qu%E1%BB%B9'); await p.waitForTimeout(1500); ok('search diacritics', (await grid()).length > 0, await p.textContent('.bcb-resulthead'));
  // category market filter
  await p.goto(B + '/vi/blog/kien-thuc?thi-truong=forex'); await p.waitForTimeout(1500);
  g = await grid(); const cur = await p.evaluate(() => [...document.querySelectorAll('.bcb-chip.is-cur')].map(a => a.textContent.trim()));
  ok('cat ?thi-truong=forex', g.length > 0 && cur.some(t => t.startsWith('Forex')), cur.join('|') + ' ' + await p.textContent('[data-page-label]'));
  ok('cat filtered stat', /46/.test(await p.textContent('[data-stat-count]')), await p.textContent('[data-stat-count]'));
  // static category pagination
  await p.goto(B + '/vi/blog/kien-thuc/page/2'); await p.waitForTimeout(500);
  g = await grid(); const srcC = require('../docs/research/T5b-blog/listing/vi.json').lists['/vi/blog/kien-thuc'][1]; ok('cat page/2 order == source', JSON.stringify(g) === JSON.stringify(srcC.grid), g.length + ' vs ' + srcC.grid.length);
  // chip nav
  await p.goto(B + '/vi/blog'); await p.click('.bcb-chips a[href="/vi/blog/exness"]'); await p.waitForTimeout(500); ok('chip navigation', p.url().endsWith('/vi/blog/exness'));
  // author pagination
  await p.goto(B + '/vi/author/mrdat/page/2'); await p.waitForTimeout(400); ok('author page 2', (await grid()).length === 12);
  // EN
  await p.goto(B + '/en/blog?q=MT5'); await p.waitForTimeout(2000); ok('EN search', (await grid()).length > 0, await p.textContent('.bcb-resulthead'));
  ok('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(out.join('\n')); await b.close();
})();
