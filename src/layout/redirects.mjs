// Server-side redirects that backcom.io answers with 301/302 (verified with curl, 2026-12-01). A static host cannot
// redirect, so renderPage rewrites links in page bodies straight to the final target. Added by QA-1 integration.
// Only paths that are NOT local routes belong here.
// /{vi,en}/go/{telegram,zalo,whatsapp} are local static redirect pages now (src/pages/home/chrome-routes.mjs), so links keep
// the /go/* path like the source; only /go/facebook (no local page) is rewritten to its target here.
import { CONTACT } from '../config/brand.mjs';

const GO = { facebook: CONTACT.facebook };
const EXACT = {
  // 301 legacy slugs
  '/en/okx': '/en/exchange/okx', '/en/bybit': '/en/exchange/bybit', '/en/binance': '/en/exchange/binance',
  '/en/bitget': '/en/exchange/bitget', '/en/bingx': '/en/exchange/bingx', '/en/mexc': '/en/exchange/mexc',
  '/en/gate': '/en/exchange/gate-io', '/en/kucoin': '/en/exchange/kucoin',
  '/vi/cac-loai-tai-khoan-exness': '/vi/cac-loai-tai-khoan-exness-so-sanh-chi-tiet',
  '/vi/danh-gia-san-vantage-2026-san-vantage-co-uy-tin-khong': '/vi/vantage-co-uy-tin-khong',
  '/vi/3-buoc-chuyen-doi-tac-backcom-vantage': '/vi/chuyen-ib-doi-tac-vantage-nhan-hoan-phi-giao-dich',
  '/vi/cach-nhan-backcom-vantage-khi-da-co-tai-khoan': '/vi/chuyen-ib-doi-tac-vantage-nhan-hoan-phi-giao-dich',
  '/vi/contact': '/vi/contact-us', '/en/contact': '/en/contact-us',
  // noindex taxonomy page on the source -> the blog's client-side market filter
  '/en/thi-truong/crypto': '/en/blog?market=crypto', '/vi/thi-truong/crypto': '/vi/blog?thi-truong=crypto',
  '/vi/lbank-bonus-futures-2258-usdt-khong-kyc-2': '/vi/blog/crypto',
  // noindex articles that are not part of the rebuilt route set (not in the sitemaps) -> keep pointing at production
  '/vi/phi-giao-dich-bitget-cap-nhat-moi-nhat-2026': 'https://backcom.io/vi/phi-giao-dich-bitget-cap-nhat-moi-nhat-2026',
  '/vi/bybit-airdrop-nhan-thuong-20-khi-tao-tai-khoan-bybit': 'https://backcom.io/vi/bybit-airdrop-nhan-thuong-20-khi-tao-tai-khoan-bybit',
  '/vi/su-kien-bybit-moi-ban-be-nhan-bonus-bybit': 'https://backcom.io/vi/su-kien-bybit-moi-ban-be-nhan-bonus-bybit',
};
const CHECKER = { vi: '/vi/tools/kiem-tra-tai-khoan', en: '/en/tools/account-checker' };

export function redirectTarget(path) {
  const p = path.replace(/\/+$/, '');
  if (EXACT[p]) return EXACT[p];
  let m = /^\/[a-z]{2}\/go\/([a-z]+)$/.exec(p); // any site language (src/config/langs.mjs)
  if (m && GO[m[1]]) return GO[m[1]];
  m = /^\/([a-z]{2})\/([a-z0-9]+)-checker$/.exec(p); // 301 -> account checker with ?san=<broker>
  if (m) return `${CHECKER[m[1]] || `/${m[1]}/tools/account-checker`}?san=${m[2]}`;
  // 301 -> /en/exchange/<slug>; verified list only, other /en/backcom-* paths are real articles
  m = /^\/en\/backcom-(binance|okx|bybit|bingx|kucoin|mexc|bitget)$/.exec(p);
  if (m) return `/en/exchange/${m[1]}`;
  return null;
}

// Rewrite href="..." attributes whose path is a known redirect. Keeps a #hash when the target has none.
export function applyRedirects(html) {
  return html.replace(/(\shref=)(["'])(\/[a-z]{2}\/[^"'#?\s]*)([?#][^"']*)?\2/g, (all, a, q, path, rest = '') => {
    const t = redirectTarget(path);
    if (!t) return all;
    const hash = rest.includes('#') ? rest.slice(rest.indexOf('#')) : '';
    return `${a}${q}${t}${t.includes('#') || t.startsWith('http') ? '' : hash}${q}`;
  });
}
