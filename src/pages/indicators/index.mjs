// Public teaser of the indicator library (owner request 2026-12-05): /vi/chi-bao and /en/indicators. Names, texts,
// YouTube guides and install steps are public (good for search); the files are not: every download button leads to the
// app page /{vi/}app/chi-bao?i=<slug>, where the app shell asks logged-out visitors to sign in first (callbackUrl keeps
// the item). The HTML is prerendered from the seed content (server/lib/indicator-seed.mjs) so crawlers see it;
// assets/js/pages/indicators-public.js then swaps in the live list from GET /api/public/indicators (admin edits).
import { INDICATOR_SEEDS } from '../../../server/lib/indicator-seed.mjs';
import { libraryHtml, detailHtml, describe } from '../../../assets/js/app/indicators-view.js';
import { mergeLinks } from '../../../server/lib/indicator-links.mjs';
import { tr as trLang } from '../../lib/i18n.mjs';

const URLS = { vi: '/vi/chi-bao', en: '/en/indicators' };
// MT4 / MT5 pages (owner 2026-12-05): the same library filtered by platform, with the MetaTrader download block and the
// "Bắt đầu từ A–Z" guide on top.
const PAGES = [
  { pf: '', path: '' },
  { pf: 'MT5', path: '/mt5', seo: { vi: { title: 'Tải MetaTrader 5 + chỉ báo MT5 miễn phí, hướng dẫn A–Z', desc: 'Tải MetaTrader 5 chính thức cho Windows, Mac, điện thoại và chỉ báo MT5 miễn phí cho vàng XAUUSD. Hướng dẫn A–Z: mở tài khoản, đăng nhập, cài chỉ báo.' }, en: { title: 'Download MetaTrader 5 + free MT5 indicators, A–Z guide', desc: 'Official MetaTrader 5 downloads for Windows, Mac and phones plus free MT5 indicators for gold (XAUUSD). A–Z guide: open an account, log in, install.' } } },
  { pf: 'MT4', path: '/mt4', seo: { vi: { title: 'Tải MetaTrader 4 + chỉ báo MT4 miễn phí, hướng dẫn A–Z', desc: 'Tải MetaTrader 4 chính thức cho Windows, Mac, điện thoại và chỉ báo MT4 miễn phí. Hướng dẫn A–Z: mở tài khoản, đăng nhập, cài chỉ báo vào MT4.' }, en: { title: 'Download MetaTrader 4 + free MT4 indicators, A–Z guide', desc: 'Official MetaTrader 4 downloads for Windows, Mac and phones plus free MT4 indicators. A–Z guide: open an account, log in, install indicators in MT4.' } } },
];
const SEO = {
  vi: { title: 'Chỉ báo MT5 miễn phí: vùng cung cầu, xu hướng vàng XAUUSD', desc: 'Chỉ báo MT5 miễn phí cho thành viên: vùng cung cầu đa khung, xu hướng, kháng cự, hỗ trợ vàng XAUUSD. Có video và hướng dẫn cài đặt từng bước.' },
  en: { title: 'Free MT5 indicators: supply & demand, gold (XAUUSD) trend', desc: 'Free MT5 indicators for members: multi-timeframe supply and demand zones, trend, resistance and support for gold (XAUUSD). Video guides and install steps.' },
};
const BUILT = '2026-12-05T00:00:00.000Z';

/** Seed -> the API item shape (public). */
export function seedItems() {
  return INDICATOR_SEEDS.map((s, i) => {
    const f = { platform: s.platform, version: s.file.version, notes: s.file.notes, notes_en: s.file.notes_en, name: s.file.name, size: s.file.size, sha256: s.file.sha256, updated_at: BUILT, ext: 'ex5' };
    return {
      id: i + 1, slug: s.slug, name: s.name, name_en: s.name_en, author: s.author, platform: s.platform, platforms: [s.platform], symbol: s.symbol,
      tags: s.tags, youtube_id: '', cover_url: '',
      variants: { MT5: { youtube_id: s.platform === 'MT5' ? s.youtube_id : '', notes: '', notes_en: '' }, MT4: { youtube_id: s.platform === 'MT4' ? s.youtube_id : '', notes: '', notes_en: '' } },
      videos: { MT5: s.platform === 'MT5' ? s.youtube_id : '', MT4: s.platform === 'MT4' ? s.youtube_id : '' }, featured: s.featured, visibility: s.visibility, partners_only: false, downloads: 0,
      is_new: true, version: s.file.version, file: f, files_by_platform: { [s.platform]: f },
      changelog: [{ platform: s.platform, version: s.file.version, notes: s.file.notes, notes_en: s.file.notes_en, date: BUILT }],
      content: { vi: s.content_vi, en: s.content_en },
    };
  }).sort((a, b) => Number(b.featured) - Number(a.featured));
}

export default async function (ctx) {
  const items = seedItems();
  const links = mergeLinks(null);
  return PAGES.flatMap((pg) => ctx.langs.map((lang) => {
    const url = trLang(URLS, lang) + pg.path;
    const seo = pg.seo ? pg.seo[lang] : trLang(SEO, lang);
    const vctx = { lang, mode: 'public', appBase: lang === 'vi' ? '/vi/app' : '/app', platform: pg.pf, links, hrefs: { all: trLang(URLS, lang), mt5: trLang(URLS, lang) + '/mt5', mt4: trLang(URLS, lang) + '/mt4' } };
    const shown = pg.pf ? items.filter((it) => (it.platforms || [it.platform]).includes(pg.pf)) : items;
    const ld = {
      '@context': 'https://schema.org', '@type': 'ItemList', name: seo.title,
      itemListElement: shown.map((it, i) => ({
        '@type': 'ListItem', position: i + 1,
        item: {
          '@type': 'SoftwareApplication', name: it.name, applicationCategory: 'FinanceApplication', operatingSystem: (it.platforms || ['MT5']).map((x) => (x === 'MT4' ? 'MetaTrader 4' : 'MetaTrader 5')).join(', '),
          softwareVersion: it.version, description: describe(it, lang), offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', url: `https://backcomtrader.vn${url}#${it.slug}` },
          url: `https://backcomtrader.vn${url}#${it.slug}`, author: { '@type': 'Person', name: it.author, ...(it.author === 'Nam Anh Investor' ? { url: 'https://www.youtube.com/@Namanhinvestor' } : {}) },
        },
      })),
    };
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'BackComTrader', item: `https://backcomtrader.vn/${lang}` },
      { '@type': 'ListItem', position: 2, name: lang === 'vi' ? 'Chỉ báo' : 'Indicators', item: `https://backcomtrader.vn${trLang(URLS, lang)}` },
      ...(pg.pf ? [{ '@type': 'ListItem', position: 3, name: lang === 'vi' ? `Tải Metatrader ${pg.pf.slice(2)}` : `Download MetaTrader ${pg.pf.slice(2)}`, item: `https://backcomtrader.vn${url}` }] : []),
    ] };
    const safe = (v) => JSON.stringify(v).replace(/</g, '\u003c');
    const json = (id, v) => `<script type="application/json" id="${id}">${safe(v)}</script>`;
    const main = `<main id="main" class="ib ib-public" data-ib-public data-lang="${lang}" data-platform="${pg.pf}">
<div class="ib-libview" data-ib-lib>${libraryHtml(items, vctx)}</div>
<div class="ib-prerendered" hidden>${shown.map((it) => detailHtml(it, vctx, { h1: 'h2' })).join('\n')}</div>
</main>
${json('ib-seed', items)}
${json('ib-links', links)}`;
    const html = ctx.renderPage({
      lang, url, title: seo.title, description: seo.desc, body: main, chrome: 'full',
      alternates: { vi: URLS.vi + pg.path, en: URLS.en + pg.path },
      css: ['/assets/css/app/chi-bao.css'],
      head: `<script type="module" src="/assets/js/pages/indicators-public.js"></script>
${[...(shown.length ? [ld] : []), crumbs].map((x) => `<script type="application/ld+json">${safe(x)}</script>`).join('\n')}
<meta property="og:type" content="website">`,
    });
    return { url, html };
  }));
}
