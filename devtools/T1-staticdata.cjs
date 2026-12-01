// Extract data for T1 static pages from the saved SSR <main> of backcom.io -> src/data/{lang}/static/<key>.json
// usage: node T1-staticdata.cjs [key...]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'docs/research/T1-home-static/raw');
const SRC = {
  privacy: { vi: 'vi_privacy-policy', en: 'en_privacy-policy' },
  terms: { vi: 'vi_term-of-service', en: 'en_term-of-service' },
  cookie: { vi: 'vi_chinh-sach-cookie', en: 'en_cookie-policy' },
  risk: { vi: 'vi_risk-disclaimer', en: 'en_risk-disclaimer' },
  about: { vi: 'vi_about-us', en: 'en_about-us' },
  brand: { vi: 'vi_brand-assets', en: 'en_brand-assets' },
  contact: { vi: 'vi_contact-us', en: 'en_contact-us' },
  partner: { vi: 'vi_partner', en: 'en_partner' },
  community: { vi: 'vi_cong-dong', en: 'en_community' },
  signup: { vi: 'vi_dang-ky-hoan-phi', en: 'en_rebate-signup' },
  signupOk: { vi: 'vi_dang-ky-hoan-phi-giao-dich-thanh-cong', en: 'en_rebate-signup-success' },
  referral: { vi: 'vi_chuong-trinh-gioi-thieu', en: 'en_refer-a-friend' },
  vip: { vi: 'vi_vip', en: 'en_vip' },
  copy: { vi: 'vi_copy-trading', en: 'en_copy-trading' },
  mediakit: { vi: 'vi_media-kit', en: 'en_media-kit' },
  forex: { vi: 'vi_forex' },
};
// Keep only semantic class tokens (source bc-* / bcf-* / state classes); drop Tailwind utilities.
const KEEP = /^(bc-|bcf|is-|has-|tl-|bc$)/;

const EXTRACT = {
  // legal docs: the .bc-ldoc block is already semantic markup
  legal: () => {
    const doc = document.querySelector('.bc-ldoc');
    return { html: window.__clean(doc).outerHTML };
  },
  raw: () => ({ html: window.__clean(document.querySelector('main')).innerHTML }),
};

(async () => {
  const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SRC);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const key of keys) {
    for (const [lang, file] of Object.entries(SRC[key])) {
      const html = fs.readFileSync(path.join(RAW, `${file}.main.html`), 'utf8');
      await page.setContent(`<!doctype html><html><body>${html}</body></html>`, { waitUntil: 'domcontentloaded' });
      await page.evaluate((keep) => {
        const re = new RegExp(keep);
        window.__clean = (el) => {
          const c = el.cloneNode(true);
          [c, ...c.querySelectorAll('[class]')].forEach((n) => {
            if (!n.getAttribute || !n.hasAttribute('class')) return;
            const k = (n.getAttribute('class') || '').split(/\s+/).filter((x) => re.test(x));
            if (k.length) n.setAttribute('class', k.join(' ')); else n.removeAttribute('class');
          });
          c.querySelectorAll('[style=""]').forEach((n) => n.removeAttribute('style'));
          return c;
        };
      }, KEEP.source);
      const kind = ['privacy', 'terms', 'cookie', 'risk'].includes(key) ? 'legal' : 'raw';
      const data = await page.evaluate(EXTRACT[kind]);
      const out = path.join(ROOT, 'src/data', lang, 'static', `${key}.json`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(data, null, 1));
      console.log(key, lang, JSON.stringify(data).length);
    }
  }
  await browser.close();
})();
