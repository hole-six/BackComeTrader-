// Compare N sample articles: source vs local (structure + geometry). node T5b-sample.cjs [n=20] [seed]
const { chromium } = require('playwright');
const routes = require('../docs/routes.json').filter(r => r.ticket === 'T5-blog' && r.path.split('/').length === 3 && !/refer-a-friend|rebate-signup|ma-gioi-thieu-backcom-crypto/.test(r.path));
const n = +(process.argv[2] || 20); let seed = +(process.argv[3] || 7);
const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const vi = routes.filter(r => r.lang === 'vi'), en = routes.filter(r => r.lang === 'en');
const pick = (arr, k) => { const a = [...arr], o = []; while (o.length < k && a.length) o.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return o; };
const sample = [...pick(vi, n / 2), ...pick(en, n / 2)];
async function metrics(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1200);
  for (let y = 0; y < 40000; y += 2000) { await page.evaluate(y => scrollTo(0, y), y); await page.waitForTimeout(25); }
  return page.evaluate(() => {
    const art = document.querySelector('#bc-article'); const body = document.querySelector('[data-bc-blog-body]');
    const t = (s) => (document.querySelector(s) || {}).textContent?.replace(/\s+/g, ' ').trim() || '';
    return {
      h1: t('h1'), crumb: t('nav[aria-label=breadcrumbs] li:nth-child(2)'),
      h2: body ? body.querySelectorAll('.bct-article h2').length : -1, h3: body ? body.querySelectorAll('.bct-article h3').length : -1,
      p: body ? body.querySelectorAll('.bct-article p').length : -1, img: body ? body.querySelectorAll('.bct-article img').length : -1,
      tables: body ? body.querySelectorAll('.bct-article table').length : -1, faq: document.querySelectorAll('details.bcbf-i').length,
      toc: document.querySelectorAll('a[data-tocl]').length, tcx: document.querySelectorAll('[data-bc-tcx] [data-tcx-card]').length,
      cta: document.querySelectorAll('[data-bc-blog=cta], .e-parent:has(.elementor-widget-countdown)').length,
      iframes: body ? body.querySelectorAll('iframe').length : -1,
      bodyH: body ? Math.round(body.getBoundingClientRect().height) : 0,
      related: [...document.querySelectorAll('section[aria-labelledby=bc-related-title] a[href]')].map(a => a.getAttribute('href').split('/').pop()).filter(Boolean).filter((v, i, s) => s.indexOf(v) === i).slice(0, 4),
      author: t('a[rel=author]'), reviewer: t('#bc-post-top p:nth-of-type(2) a'), date: t('#bc-post-top time'),
      brokenImgs: [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('loading') !== 'lazy').length,
    };
  });
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const ps = await ctx.newPage(), pl = await ctx.newPage();
  let fails = 0;
  for (const r of sample) {
    let s, l;
    try { [s, l] = await Promise.all([metrics(ps, r.source), metrics(pl, 'http://localhost:4305' + r.path)]); } catch (e) { console.log('ERR', r.path, e.message.slice(0, 80)); continue; }
    const diffs = [];
    for (const k of ['h1', 'crumb', 'h2', 'h3', 'img', 'tables', 'faq', 'toc', 'tcx', 'iframes', 'author', 'reviewer', 'date']) if (String(s[k]) !== String(l[k])) diffs.push(`${k}: ${JSON.stringify(s[k])} vs ${JSON.stringify(l[k])}`);
    if (Math.abs(s.p - l.p) > 2) diffs.push(`p: ${s.p} vs ${l.p}`);
    if (s.cta !== l.cta) diffs.push(`cta: ${s.cta} vs ${l.cta}`);
    if (JSON.stringify(s.related.slice(0, 3)) !== JSON.stringify(l.related.slice(0, 3))) diffs.push(`related: ${s.related.slice(0, 3)} vs ${l.related.slice(0, 3)}`);
    const dh = s.bodyH ? (l.bodyH - s.bodyH) / s.bodyH : 0; if (Math.abs(dh) > 0.04) diffs.push(`bodyH ${s.bodyH} vs ${l.bodyH} (${(dh * 100).toFixed(1)}%)`);
    if (l.brokenImgs) diffs.push(`local broken imgs ${l.brokenImgs}`);
    if (diffs.length) fails++;
    console.log((diffs.length ? 'DIFF ' : 'OK   ') + r.path + (diffs.length ? '\n     ' + diffs.join('\n     ') : ` (bodyH ${s.bodyH}/${l.bodyH})`));
  }
  console.log(`${sample.length - fails}/${sample.length} identical on checked metrics`);
  await b.close();
})();
