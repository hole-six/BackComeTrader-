// /vi/forex (legacy Elementor page) -> src/data/vi/static/forex.json : intro article (inline-styled source HTML) + broker carousel data
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
(async () => {
  const html = fs.readFileSync(path.join(ROOT, 'docs/research/T1-home-static/raw/vi_forex.main.html'), 'utf8');
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent(`<!doctype html><html><body>${html}</body></html>`, { waitUntil: 'domcontentloaded' });
  const d = await p.evaluate(() => {
    const T = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const intro = document.querySelector('main [style*="max-width:900px"]');
    const car = document.querySelector('.e-n-carousel');
    const settings = JSON.parse(car.closest('[data-settings]').getAttribute('data-settings'));
    const head = car.closest('.e-con.e-parent') || document;
    const title = T(document.querySelector('.elementor-widget-heading h2'));
    const more = T([...document.querySelectorAll('.elementor-heading-title')].find((e) => /Xem Toàn Bộ/.test(e.textContent)));
    const cards = [...car.querySelectorAll('.swiper-slide')].map((s) => {
      const pic = s.querySelector('picture'); const img = s.querySelector('img');
      const ps = [...s.querySelectorAll('p.elementor-heading-title')].map(T);
      const btns = [...s.querySelectorAll('a.elementor-button')];
      const code = btns.find((a) => !a.getAttribute('href') && !/HOT/.test(a.textContent));
      const hot = btns.some((a) => /HOT/.test(a.textContent));
      const links = btns.filter((a) => a.getAttribute('href'));
      const num = s.querySelector('.elementor-counter-number');
      const rows = []; for (let i = 1; i + 1 < ps.length; i += 2) rows.push([ps[i], ps[i + 1]]);
      return {
        logo: { webp: pic && pic.querySelector('source') ? pic.querySelector('source').getAttribute('srcset') : null, src: img.getAttribute('src'), alt: img.getAttribute('alt') },
        name: T(s.querySelector('h3')), joined: { to: num ? +num.getAttribute('data-to-value') : null, duration: num ? +num.getAttribute('data-duration') : 2000, suffix: T(s.querySelector('.elementor-counter-number-suffix')) },
        codeLabel: ps[0], code: code ? T(code) : null, rows, hot,
        links: links.map((a) => ({ text: T(a), href: a.getAttribute('href'), external: a.getAttribute('target') === '_blank' })),
      };
    });
    // registration popups (#elementor-popup-modal-<id>) opened by "#elementor-action:...popup:open" links
    const popups = {};
    document.querySelectorAll('[id^="elementor-popup-modal-"]').forEach((m) => {
      const id = m.id.replace('elementor-popup-modal-', '');
      const pic = m.querySelector('picture'); const img = m.querySelector('img');
      const ps = [...m.querySelectorAll('p')].map(T).filter(Boolean);
      const links = [...m.querySelectorAll('a[href^="http"]')];
      const head = ps.slice(1, 5); const cells = ps.slice(5);
      const rows = links.map((a, i) => ({ type: cells[i * 3], spread: cells[i * 3 + 1], rebate: cells[i * 3 + 2], href: a.getAttribute('href'), text: T(a) }));
      popups[id] = { logo: { webp: pic && pic.querySelector('source') ? pic.querySelector('source').getAttribute('srcset') : null, src: img && img.getAttribute('src'), alt: img && img.getAttribute('alt') }, title: T(m.querySelector('h2')), desc: ps[0], head, rows };
    });
    cards.forEach((c) => c.links.forEach((l) => { const mm = /popup%3Aopen%26settings%3D([^&]+)/.exec(l.href); if (mm) { try { l.popup = String(JSON.parse(atob(decodeURIComponent(mm[1]))).id); } catch (e) {} } }));
    return { intro: intro.outerHTML, title, more, popups, settings: { perView: +settings.slides_to_show, perViewTablet: +settings.slides_to_show_tablet, perViewMobile: +settings.slides_to_show_mobile, gap: settings.image_spacing_custom.size, gapMobile: settings.image_spacing_custom_mobile.size, offset: settings.offset_width.size, offsetMobile: settings.offset_width_mobile.size, autoplay: settings.autoplay === 'yes', speed: settings.autoplay_speed, loop: settings.infinite === 'yes', pauseOnHover: settings.pause_on_hover === 'yes' }, cards };
  });
  await b.close();
  fs.writeFileSync(path.join(ROOT, 'src/data/vi/static/forex.json'), JSON.stringify(d, null, 1));
  console.log(d.title, d.more, d.cards.length, JSON.stringify(d.cards[0]));
})();
