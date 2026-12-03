// REA of the owner's academy (lab.tradingmientrung.com/app/hoc-tap, owner-confirmed rights) via the signed-in
// REA login browser (CDP 9350). Read-only: no forms, no progress clicks. Output: docs/research/rea/academy/raw/
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'docs/research/rea/academy/raw');
const BASE = 'https://lab.tradingmientrung.com';
const COURSES = ['391d598c-c2e4-4f49-8936-b816dda6bcf3', '6ab09e99-1860-4d49-8677-76c032c3ebb2', '63e2fa1a-5797-54e5-b20f-742336fb82aa'];
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const ctx = b.contexts()[0];
  const p = await ctx.newPage();
  const imgs = new Set();
  const index = [];
  for (const cid of COURSES) {
    await p.goto(`${BASE}/app/hoc-tap/khoa/${cid}`, { waitUntil: 'networkidle' }).catch(() => {});
    await p.waitForTimeout(1500);
    const course = await p.evaluate(() => {
      const main = document.querySelector('main');
      const cards = [...main.querySelectorAll('a')].filter(a => /hoc-tap\/[0-9a-f-]{36}$/.test(a.href)).map(a => ({ href: a.href, text: a.innerText.trim(), html: a.innerHTML }));
      const filters = [...main.querySelectorAll('button')].map(x => x.innerText.trim()).filter(Boolean);
      return { title: main.querySelector('h1')?.innerText.trim(), desc: main.querySelector('h1')?.parentElement?.querySelector('p')?.innerText.trim(), filters, cards, mainHtml: main.innerHTML };
    });
    course.id = cid; course.lessons = [];
    console.log('COURSE', course.title, course.cards.length);
    for (const [i, card] of course.cards.entries()) {
      const lid = card.href.split('/').pop();
      await p.goto(card.href, { waitUntil: 'networkidle' }).catch(() => {});
      await p.waitForTimeout(1200);
      const head = await p.evaluate(() => {
        const main = document.querySelector('main');
        const h1 = main.querySelector('h1');
        const hero = h1?.closest('section,div');
        return { crumb: hero?.querySelector('p,span,div')?.innerText.trim(), title: h1?.innerText.trim(), desc: [...(hero?.querySelectorAll('p') || [])].map(x => x.innerText.trim()).filter(Boolean), heroHtml: hero?.innerHTML,
          tabs: [...main.querySelectorAll('button')].map(x => x.innerText.trim()).filter(t => t && t.length < 40) };
      });
      const tabNames = await p.evaluate(() => { const body = document.querySelector('[class*="tabBody"]'); const bar = body?.parentElement; return [...(bar?.querySelectorAll('button') || [])].map(x => x.innerText.trim()).filter(t => t && t.length < 40); });
      const tabs = [];
      const names = tabNames.length ? tabNames : ['Kiến thức'];
      for (const name of names) {
        const btn = p.locator('[class*="paper"] button', { hasText: name }).first();
        if (await btn.count()) { await btn.click().catch(() => {}); await p.waitForTimeout(700); }
        const t = await p.evaluate(() => {
          const body = document.querySelector('[class*="tabBody"]');
          const list = [...(body?.querySelectorAll('img') || [])].map(x => x.currentSrc || x.src);
          return { html: body?.innerHTML || '', text: body?.innerText || '', imgs: list };
        });
        t.imgs.forEach(u => imgs.add(u));
        tabs.push({ name, ...t });
      }
      const paper = await p.evaluate(() => { const s = document.querySelector('[class*="paper"]'); return { html: s?.innerHTML || '', text: s?.innerText || '' }; });
      const lesson = { id: lid, order: i + 1, card: card.text, ...head, tabs, paperHtml: paper.html, paperText: paper.text };
      fs.writeFileSync(path.join(OUT, `${cid}__${String(i + 1).padStart(2, '0')}__${lid}.json`), JSON.stringify(lesson, null, 1));
      course.lessons.push({ id: lid, order: i + 1, title: head.title, tabs: names });
      console.log(' ', i + 1, head.title, names.join('|'), tabs.map(t => t.text.length).join('/'));
    }
    fs.writeFileSync(path.join(OUT, `${cid}__course.json`), JSON.stringify(course, null, 1));
    index.push({ id: cid, title: course.title, desc: course.desc, lessons: course.lessons });
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ capturedAt: new Date().toISOString(), courses: index, images: [...imgs] }, null, 1));
  console.log('IMAGES', imgs.size);
  await p.close(); await b.close().catch(() => {});
})();
