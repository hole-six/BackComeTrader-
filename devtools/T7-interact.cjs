// T7 interaction test: node T7-interact.cjs (server on :4307)
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
const BASE = 'http://localhost:4307';
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const INIT = () => { try { if (!localStorage.getItem('bc_disc_v1')) { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } } catch (e) {} };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(INIT);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text()); });
  const ls = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem('bc-lib:' + k) || 'null'), k);
  const DOC = 'book:reminiscences-of-a-stock-operator';
  await p.goto(BASE + '/vi/library/reminiscences-of-a-stock-operator/1', { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);

  // settings
  await p.click('.rd-bar [data-act=settings]'); await p.waitForTimeout(300);
  ok(await p.isVisible('#rd-settings'), 'settings panel opens');
  await p.screenshot({ path: OUT + '/i-settings.png' });
  await p.click('[data-set=theme][data-val=sepia]'); await p.click('[data-set=font][data-val=serif]');
  await p.click('[data-step=size][data-d="1"]'); await p.click('[data-set=align][data-val=justify]');
  await p.$eval('input[data-set=width]', (r) => { r.value = 760; r.dispatchEvent(new Event('input', { bubbles: true })); });
  const s = await ls('settings');
  ok(s && s.theme === 'sepia' && s.font === 'serif' && s.size === 19 && s.align === 'justify' && s.width === 760, 'settings persisted ' + JSON.stringify(s));
  ok(await p.evaluate(() => document.documentElement.classList.contains('rd-sepia') && getComputedStyle(document.getElementById('rd-text')).fontSize === '19px'), 'sepia + 19px applied');
  await p.screenshot({ path: OUT + '/i-sepia.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(!(await p.isVisible('#rd-settings')), 'Esc closes settings');

  // scroll + progress + time left
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.4)); await p.waitForTimeout(1800);
  const pct = await p.textContent('[data-pct]'), left = await p.textContent('[data-left]');
  ok(parseInt(pct, 10) > 20, 'progress ' + pct + ' / ' + left);
  const pos = await ls('pos:' + DOC); ok(pos && pos.pi > 5, 'position saved pi=' + (pos && pos.pi));

  // bookmark
  await p.keyboard.press('b'); await p.waitForTimeout(200);
  const bm = await ls('bm:' + DOC); ok(bm && bm.length === 1, 'bookmark via B');
  ok((await p.getAttribute('.rd-bar [data-act=bookmark]', 'aria-pressed')) === 'true', 'bookmark button pressed');

  // highlight via selection
  const pi = await p.evaluate(() => {
    const vis = [...document.querySelectorAll('#rd-text p')].find((el) => el.getBoundingClientRect().top > 150 && el.textContent.length > 200);
    const tn = vis.firstChild; const r = document.createRange(); r.setStart(tn, 10); r.setEnd(tn, 80);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); return +vis.dataset.pi;
  });
  await p.waitForTimeout(500);
  ok(await p.isVisible('#rd-selpop'), 'selection popup shows');
  await p.screenshot({ path: OUT + '/i-selpop.png' });
  await p.click('#rd-selpop [data-hl=green]'); await p.waitForTimeout(300);
  let hl = await ls('hl:' + DOC);
  ok(hl && hl.length === 1 && hl[0].pi === pi && hl[0].color === 'green' && hl[0].e - hl[0].s === 70, 'highlight stored ' + JSON.stringify(hl && hl[0] && { pi: hl[0].pi, s: hl[0].s, e: hl[0].e }));
  ok(!!(await p.$('mark.rd-hl--green')), 'mark rendered');
  await p.click('mark.rd-hl'); await p.waitForTimeout(300);
  ok(await p.isVisible('#rd-selpop .rd-selpop__del'), 'edit popup on mark click');
  await p.click('#rd-selpop [data-sel=note]'); await p.waitForTimeout(350);
  await p.fill('[data-note-text]', 'Ghi chu thu nghiem'); await p.click('[data-note-save]'); await p.waitForTimeout(300);
  hl = await ls('hl:' + DOC); ok(hl[0].note === 'Ghi chu thu nghiem', 'note saved');
  ok(!!(await p.$('mark.rd-hl--note')), 'note mark styled');

  // drawer
  await p.keyboard.press('t'); await p.waitForTimeout(400);
  ok(await p.isVisible('#rd-drawer'), 'TOC drawer opens (T)');
  await p.screenshot({ path: OUT + '/i-drawer.png' });
  await p.click('[data-tab=hl]'); await p.waitForTimeout(200);
  ok((await p.$$('[data-list-hl] li')).length === 1, 'notes tab lists highlight');
  await p.screenshot({ path: OUT + '/i-drawer-notes.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // reload -> resume
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  const y = await p.evaluate(() => scrollY);
  ok(y > 1000, 'resume scroll restored y=' + y);
  ok(!!(await p.$('mark.rd-hl--green')), 'highlight re-rendered after reload');
  const toast = await p.textContent('.rd-toast'); ok(/Tiếp tục/.test(toast), 'resume toast: ' + toast);

  // search
  await p.keyboard.press('/'); await p.waitForTimeout(300);
  await p.fill('[data-search-q]', 'bucket shop'); await p.waitForTimeout(1200);
  const sum = await p.textContent('[data-search-sum]'); ok(/\d+ kết quả/.test(sum), 'search: ' + sum);
  await p.screenshot({ path: OUT + '/i-search.png' });
  const other = await p.$('.rd-search__hit:not([data-hit-ch="1"])');
  const ch = await other.getAttribute('data-hit-ch');
  await Promise.all([p.waitForNavigation(), other.click()]); await p.waitForTimeout(900);
  ok(p.url().includes('/' + ch + '?q=bucket'), 'navigated to hit chapter ' + p.url());
  ok((await p.$$('mark.rd-find')).length > 0 && !!(await p.$('mark.rd-find.is-cur')), 'find marks in target chapter');

  // keyboard nav
  await p.keyboard.press('Escape');
  await Promise.all([p.waitForNavigation(), p.keyboard.press('ArrowRight')]);
  ok(p.url().endsWith('/' + (+ch + 1)), 'ArrowRight -> next chapter ' + p.url());
  await Promise.all([p.waitForNavigation(), p.keyboard.press('ArrowLeft')]);
  ok(p.url().endsWith('/' + ch), 'ArrowLeft -> previous chapter');

  // focus
  await p.keyboard.press('f'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.getElementById('rd').classList.contains('is-focus')), 'focus mode on');
  await p.screenshot({ path: OUT + '/i-focus.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(!(await p.evaluate(() => document.getElementById('rd').classList.contains('is-focus'))), 'focus mode off (Esc)');

  // reset reader theme to auto for hub shots
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bc-lib:settings')); s.theme = 'auto'; localStorage.setItem('bc-lib:settings', JSON.stringify(s)); });

  // hub
  await p.goto(BASE + '/vi/library', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  ok(await p.isVisible('[data-continue]'), 'continue-reading shelf visible');
  await p.screenshot({ path: OUT + '/i-hub-continue.png' });
  await p.fill('[data-lib-q]', 'livermore'); await p.waitForTimeout(500);
  const nb = (await p.$$('[data-results-books] .lib-book')).length; ok(nb >= 1, 'hub search livermore -> books ' + nb);
  await p.fill('[data-lib-q]', ''); await p.click('.lib-chip[data-type=article]'); await p.waitForTimeout(300);
  const nr = (await p.$$('[data-results-rows] .lib-row')).length; ok(nr === 20 && await p.isVisible('[data-more]'), 'article filter paged 20 + more (' + nr + ')');
  await p.click('[data-more]'); ok((await p.$$('[data-results-rows] .lib-row')).length === 40, 'load more -> 40');
  ok(p.url().includes('type=article'), 'filter in URL');
  await p.screenshot({ path: OUT + '/i-hub-filter.png' });

  // book page
  await p.goto(BASE + '/vi/library/reminiscences-of-a-stock-operator', { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const lab = await p.textContent('[data-resume-label]');
  ok(/Đọc tiếp/.test(lab), 'book resume label: ' + lab);
  ok(await p.isVisible('[data-annots]'), 'book annotations visible');
  await p.screenshot({ path: OUT + '/i-book.png' });

  // article reader
  await p.goto(BASE + '/vi/library/articles/sideway-la-gi-thi-truong-di-ngang-forex', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  ok(await p.isVisible('.rd-text'), 'article reader renders');
  await p.screenshot({ path: OUT + '/i-article.png' });

  // hubtheme
  await p.goto(BASE + '/en/library?hubtheme=light', { waitUntil: 'networkidle' });
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'light', 'hubtheme=light applied');
  ok((await p.getAttribute('.lib-book__title a', 'href')).includes('hubtheme=light'), 'hubtheme carried on links');
  await p.screenshot({ path: OUT + '/i-hub-light.png' });
  await p.goto(BASE + '/en/library?hubtheme=dark', { waitUntil: 'networkidle' });
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'hubtheme=dark applied');

  // mobile swipe
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await m.addInitScript(INIT);
  const mp = await m.newPage(); mp.on('pageerror', (e) => errs.push('m:' + e.message));
  await mp.goto(BASE + '/vi/library/psychology-of-the-stock-market/3', { waitUntil: 'networkidle' });
  const swipe = (x0, x1) => mp.evaluate(([x0, x1]) => {
    const el = document.getElementById('rd-main'), mk = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(x0)], changedTouches: [mk(x0)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(x1)], bubbles: true }));
  }, [x0, x1]);
  await Promise.all([mp.waitForNavigation(), swipe(300, 80)]);
  ok(mp.url().endsWith('/4'), 'swipe left -> next ' + mp.url());
  await Promise.all([mp.waitForNavigation(), swipe(80, 300)]);
  ok(mp.url().endsWith('/3'), 'swipe right -> prev');
  await mp.click('.rd-bar [data-act=settings]'); await mp.waitForTimeout(400);
  await mp.screenshot({ path: OUT + '/i-m-settings.png' });
  await mp.click('#rd-settings [data-close]'); await mp.waitForTimeout(300);
  await mp.click('.rd-bar [data-act=toc]'); await mp.waitForTimeout(400);
  await mp.screenshot({ path: OUT + '/i-m-drawer.png' });
  const ov = await mp.evaluate(() => document.documentElement.scrollWidth); ok(ov <= 390, 'mobile no horizontal overflow (' + ov + ')');
  console.log('errors:', errs.length ? errs : 'none');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await b.close();
})();
