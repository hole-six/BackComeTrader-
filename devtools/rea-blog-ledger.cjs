// Build test-vectors.json, endpoints.json, the REA ledger input, and LEDGER.md for the blog area.
// node devtools/rea-blog-ledger.cjs            (writes files; run REA separately, then rerun with --ledger <reaOutput.json>)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs/research/rea/blog');
const { EV, F, O, SHA_BLOG } = require('./rea-blog-ledger-data.cjs');
const rd = p => JSON.parse(fs.readFileSync(path.join(OUT, p), 'utf8'));
const args = process.argv.slice(2);
const ledgerOut = args[0] === '--ledger' ? JSON.parse(fs.readFileSync(args[1], 'utf8')) : null;

// ---------------- test vectors ----------------
const TV = [];
const tv = (id, feature, page, inputs, expected, evidence, check) => TV.push({ id, feature, page, inputs, expected, evidence, check });

// reading progress + toc spy from measured scroll tests
for (const w of ['1440', '390']) {
  const s = rd(`ev/scrolltest-${w}.json`);
  s.samples.forEach((x, i) => {
    tv(`reading.progress.${w}.${i}`, 'reading.progress', '/vi/expectancy-la-gi-trong-trading-cong-thuc',
      { viewport: { width: +w, height: s.vh }, articleTop: s.articleTop, articleHeight: s.articleHeight, readMinutes: +s.readMinutes, scrollY: x.scrollY },
      { pct: x.pct[0], readLeftText: x.left, topBarTransformApprox: x.topBar },
      ['SM', 'file:ev/scrolltest-' + w + '.json'],
      'Scroll window to scrollY after layout settles; compare [data-read-pct] text, [data-read-left] text. Formula: L=H-0.6*vh; c=clamp((scrollY-articleTop)/L,0,1); pct=round(100c); left=max(1,ceil(readMinutes*(1-c))). Article height depends on rendered layout, so recompute expected from the local page geometry with the same formula if heights differ.');
    if (x.activeToc) tv(`toc.spy.${w}.${i}`, 'toc.spy', '/vi/expectancy-la-gi-trong-trading-cong-thuc',
      { viewport: { width: +w, height: s.vh }, scrollY: x.scrollY, note: 'single programmatic jump from previous sample' },
      { activeHref: x.activeToc, mobileBarText: x.mobileBar }, ['SM', 'file:ev/scrolltest-' + w + '.json'],
      'a[data-tocl].is-on href; mobile bar text "Mục Lục · i/N <title>". Depends on jump history (active = last heading entering the -15%/-70% band).');
  });
}
// rating display
const rdisp = (id, input, exp) => tv('rating.display.' + id, 'rating.display', 'article with rating', input, exp, ['SM', 'J', F.SRC + ':342-437'], 'Render BlogRating with server score/count and mocked GET data; check text and lit stars.');
rdisp('gdp', { lang: 'vi', score: 4.7, count: 3, live: { count: 0, sum: 0 }, ownVote: 0, compact: true }, { text: '4.7/5 · 3 lượt', litStars: 5 });
rdisp('btc', { lang: 'vi', score: 5, count: 1, live: { count: 0, sum: 0 }, ownVote: 0, compact: true }, { text: '5.0/5 · 1 lượt', litStars: 5 });
rdisp('none-vi', { lang: 'vi', score: 0, count: 0, live: { count: 0, sum: 0 }, ownVote: 0, compact: true, showNone: true }, { text: 'Chưa có đánh giá', litStars: 0 });
rdisp('none-en-feedback', { lang: 'en', score: 0, count: 0, live: { count: 0, sum: 0 }, ownVote: 0, showNone: false }, { text: '', litStars: 0 });
rdisp('merge-live', { lang: 'vi', score: 4.7, count: 3, live: { count: 2, sum: 9 }, ownVote: 0, compact: true }, { text: '4.6/5 · 5 lượt', avg: 4.62, litStars: 5 });
rdisp('own-vote', { lang: 'en', score: 4.7, count: 3, live: { count: 0, sum: 0 }, ownVote: 2, compact: false }, { text: '4.7/5 · 3 votes', litStars: 2, allowClear: true });
rdisp('malformed-live', { lang: 'vi', score: 4.7, count: 3, liveResponse: { success: true, data: { count: -1, sum: 5 } } }, { text: '4.7/5 · 3 lượt', note: 'live data rejected (negative)' });
tv('rating.vote.1', 'rating.vote', 'article with rating', { path: '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', clickStar: 4, localStorageBefore: {} },
  { localStorageAfter: { 'bc_rate_/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong': '4', bc_voter: '/^[0-9a-f]{32}$/' }, request: { method: 'POST', url: '/api/post-rating', headers: { 'Content-Type': 'application/json' }, body: { path: '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', stars: 4, voter: '<bc_voter>' } }, windowEvent: { type: 'bc-rate', detail: { key: 'bc_rate_/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', v: 4 } } },
  ['J', F.SRC + ':359-437'], 'Use a local mock API; never send to backcom.io.');
tv('rating.vote.clear', 'rating.vote', 'article with rating', { path: '/vi/x', ownVote: 4, clickStar: 4 }, { localStorageRemoved: 'bc_rate_/vi/x', requestBodyStars: 0 }, ['J'], 'Same star again clears (allowClear only after a vote).');
tv('rating.vote.badvoter', 'rating.vote', 'article with rating', { localStorageBefore: { bc_voter: 'short' }, clickStar: 3 }, { bc_voterReplacedWith: '/^[0-9a-f]{32}$/' }, ['J'], 'Voter id must match /^[A-Za-z0-9_-]{16,64}$/.');
tv('rating.fetch.dedupe', 'rating.fetch', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', { widgetsOnPage: 3 }, { getRequests: 1, url: '/api/post-rating?path=%2Fvi%2Fgdp-la-gi-gdp-my-anh-huong-thi-truong', cache: 'no-store' }, ['SM', 'H'], 'Count network requests on load.');
tv('rating.fetch.none', 'rating.fetch', '/vi/expectancy-la-gi-trong-trading-cong-thuc', {}, { getRequests: 0, starsRendered: 0, feedbackText: 'Bài viết có hữu ích không?' }, ['H'], 'Posts without rating record make no request.');
// API
for (const [p, st, body] of [['/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', 200, { success: true, data: { count: 0, sum: 0 } }], ['', 400, { success: false, message: 'badPath', data: null }], ['abc', 400, { success: false, message: 'badPath', data: null }], ['/', 400, { success: false, message: 'badPath', data: null }], ['/vi/x?x=1', 400, { success: false, message: 'badPath', data: null }], ['/vi/does-not-exist-xyz', 200, { success: true, data: { count: 0, sum: 0 } }]])
  tv('api.post-rating.' + (p || 'missing').replace(/[^a-z0-9]+/gi, '_'), 'api.post-rating', '/api/post-rating', { method: 'GET', query: p === '' ? {} : { path: p } }, { status: st, json: body, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }, ['H', F.HTTP], 'Call the rebuilt API (source has no CORS).');
// search
const totals = { vi: { MT5: 68, mt5: 68, 'MT 5': 76, 'hoàn phí': 122, 'hoan phi': 122, 'HOÀN PHÍ': 122, 'phí hoàn': 122, 'trade quỹ': 107, 'quỹ trade': 107, '1.1.1.1': 10, VPS: 17, exness: 39, '<script>': 0, sideway: 1, expectancy: 2, 'Risk of ruin': 0, zzzxqv: 0 }, en: { MT5: 51, rebate: 60, sideways: 0, expectancy: 1, exness: 28, zzzxqv: 0 } };
for (const [lang, m] of Object.entries(totals)) for (const [q, n] of Object.entries(m))
  tv(`search.totals.${lang}.${q.replace(/[^a-z0-9]+/gi, '_')}`, 'search.totals', `/${lang}/blog?q=${encodeURIComponent(q)}`, { lang, q }, { total: n, pages: Math.max(0, Math.ceil(n / 9)), header: lang === 'vi' ? `Kết quả cho “${q.trim()}” — ${n} bài viết` : `Results for “${q.trim()}” — ${n} articles`, emptyText: n === 0 ? (lang === 'vi' ? 'Không tìm thấy bài viết nào cho từ khoá này.' : 'No articles found for this keyword.') : null }, ['SL', F.HTTP],
    'Source corpus = posts indexed up to 2026-10-02 (see blog.search.algorithm). If the rebuild indexes all posts, totals for terms present in newer posts will be higher — record the deviation.');
const mt5 = rd('ev/search/vi-q-MT5.json').pages.flatMap(p => p.cards || []);
tv('search.order.vi.MT5', 'search.order', '/vi/blog?q=MT5', { lang: 'vi', q: 'MT5' }, { orderedHrefs: mt5.map(c => c.href), titleMatchGroupSize: 9, page1: mt5.slice(0, 9).map(c => c.href) }, ['SL', F.SRCH], 'Title matches first (date desc), then content matches (date desc).');
tv('search.order.vi.1111', 'search.order', '/vi/blog?q=1.1.1.1', { lang: 'vi', q: '1.1.1.1' }, { orderedHrefs: rd('ev/search/vi-q-1_1_1_1.json').pages.flatMap(p => p.cards || []).map(c => c.href) }, [F.HTTP], '');
// pagination
const pg = (id, page, inputs, exp, ev) => tv('pagination.' + id, id.split('.')[0] === 'index' ? 'pagination.index' : 'pagination.' + id.split('.')[0], page, inputs, exp, ev, 'HTTP status + visible card count + canonical.');
pg('index.p1', '/vi/blog', { pg: null }, { status: 200, cards: 9, canonical: 'https://backcom.io/vi/blog', sections: ['Mới Cập Nhật', 'Bài Viết Mới Nhất', 'Khám Phá Theo Chủ Đề'], paginationLinks: ['1(current)', '2', '3', '…', '30', '›'] }, ['SL']);
pg('index.p2', '/vi/blog?pg=2', { pg: '2' }, { status: 200, cards: 9, canonical: 'https://backcom.io/vi/blog?pg=2', sections: ['Tất Cả Bài Viết'], paginationLinks: ['‹', '1', '2(current)', '3', '4', '…', '30', '›'] }, ['SL']);
pg('index.p30', '/vi/blog?pg=30', { pg: '30' }, { status: 200, cards: 7, paginationLinks: ['‹', '1', '…', '28', '29', '30(current)'] }, ['H']);
pg('index.p31', '/vi/blog?pg=31', { pg: '31' }, { status: 404, robots: 'noindex', h1: 'Không Tìm Thấy Trang' }, [F.HTTP]);
for (const v of ['0', 'abc', '-1', '1']) pg('index.pg_' + v.replace('-', 'm'), '/vi/blog?pg=' + v, { pg: v }, { status: 200, showsPage: 1, canonical: 'https://backcom.io/vi/blog' }, [F.HTTP]);
pg('index.pg_2_5', '/vi/blog?pg=2.5', { pg: '2.5' }, { status: 200, showsPage: 2, canonical: 'https://backcom.io/vi/blog?pg=2' }, [F.HTTP]);
pg('index.redirect', '/vi/blog/page/2', {}, { status: 301, location: 'https://backcom.io/vi/blog?pg=2' }, [F.HTTP]);
pg('index.en', '/en/blog', {}, { totalPosts: 321, pages: 36, lastPageCards: 6 }, ['file:docs/research/T5b-blog/listing/en.json']);
pg('category.kien-thuc', '/vi/blog/kien-thuc', {}, { perPage: [10, 10, 10, 10, 10, 10, 2], total: 62, lastPage: 7, page8Status: 404, page1Redirect: '/vi/blog/kien-thuc/page/1 -> 301 /vi/blog/kien-thuc' }, ['SC', F.HTTP, 'file:ev/search/vi-cat-kien-thuc.json']);
pg('category.crypto-filter', '/vi/blog/kien-thuc?thi-truong=crypto', {}, { total: 17, page2: '/vi/blog/kien-thuc/page/2?thi-truong=crypto', canonical: 'https://backcom.io/vi/blog/kien-thuc' }, ['SC', F.HTTP]);
const LIST = { vi: rd('../../T5b-blog/listing/vi.json'), en: rd('../../T5b-blog/listing/en.json') };
for (const l of ['vi', 'en']) for (const [k, v] of Object.entries(LIST[l].lists)) {
  const per = v.map(p => [p.feat, ...p.rows, ...p.grid].filter(Boolean).length);
  const kind = k.includes('/author/') ? 'author' : (k.endsWith('/blog') ? 'index' : 'category');
  if (kind === 'index') continue;
  tv(`pagination.${kind}.${k.replace(/\//g, '_').replace(/^_/, '')}`, 'pagination.' + kind, k, {}, { perPage: per, total: per.reduce((a, b) => a + b, 0), pages: per.length, pageUrl: per.length > 1 ? `${k}/page/2` : null, firstCards: v[0] ? [v[0].feat, ...v[0].rows, ...v[0].grid].filter(Boolean).slice(0, 4).map(s => `/${l}/${s}`) : [] }, ['file:docs/research/T5b-blog/listing/' + l + '.json', F.HTTP], 'Data snapshot 2026-12-01 (T5b crawl). Totals change as posts are added; the partition rule matters.');
}
// filters / counts
tv('filter.market.kien-thuc', 'filter.market', '/vi/blog/kien-thuc', {}, { chips: [{ label: 'Tất Cả', count: 62, href: '/vi/blog/kien-thuc', current: true }, { label: 'Forex', count: 46, href: '/vi/blog/kien-thuc?thi-truong=forex' }, { label: 'Crypto', count: 17, href: '/vi/blog/kien-thuc?thi-truong=crypto' }] }, ['SC', F.LIST + 'vi_blog_kien-thuc.json'], '');
tv('filter.market.chien-luoc', 'filter.market', '/vi/blog/chien-luoc', {}, { chips: [{ label: 'Tất Cả', count: 6 }, { label: 'Forex', count: 6 }, { label: 'Crypto', count: 2 }] }, [F.LIST + 'vi_blog_chien-luoc.json'], '');
tv('counts.categories.vi', 'counts.categories', '/vi/blog', {}, { 'Tất Cả': 268, Forex: 224, Crypto: 57, 'Kiến Thức Cơ Bản': 62, 'Phân Tích Kỹ Thuật': 12, 'Phân Tích Cơ Bản': 20, 'Chiến Lược Giao Dịch': 6, 'Quản Lý Vốn & Tâm Lý': 9, 'Bot & Công Cụ': 16, 'Đánh Giá Sàn': 55, 'Hướng Dẫn Sàn': 44, 'Hoàn Phí & Ưu Đãi': 23, 'Trade Quỹ': 21, Exness: 23, XM: 17, HFM: 19, Vantage: 17, 'IC Markets': 7 }, [F.LIST + 'vi_blog.json'], 'Counts are derived from data (snapshot).');
tv('counts.categories.en', 'counts.categories', '/en/blog', {}, { All: 321, Forex: 209, Crypto: 122, 'Trading Basics': 102, 'Technical Analysis': 11, 'Fundamental Analysis': 13, 'Trading Strategies': 8, 'Risk & Psychology': 10, 'Bots & Tools': 12, Reviews: 81, Guides: 46, Rebates: 18, 'Prop Trading': 20, Exness: 18, XM: 9, HFM: 15, Vantage: 16, 'IC Markets': 7 }, [F.LIST + 'en_blog_binance.json'], '');
tv('layout.listing.vi_blog', 'layout.listing', '/vi/blog', { viewport: 1440 }, { cardWidths: { featured: 722, rows: [404, 404, 404], latest: [418, 418, 272, 272, 272] } }, [F.LIST + 'layout_vi_blog.json'], 'Approximate widths at 1440px.');
tv('layout.listing.category', 'layout.listing', '/vi/blog/kien-thuc', { viewport: 1440 }, { cards: 10, featured: 1, rows: 3, grid: 6 }, [F.LIST + 'layout_vi_blog_kien-thuc.json'], '');
tv('layout.listing.author', 'layout.listing', '/vi/author/mrdat', { viewport: 1440 }, { page1: { featured: 1, rows: 3, grid: 8 }, page2: { grid: 12 } }, [F.LIST + 'layout_vi_author_mrdat.json'], '');
// zoom
const zw = (w, nat) => Math.min(Math.max(2 * w, nat), 3 * w);
for (const [w, nat] of [[664, 2621.15], [664, 1000], [664, 3000], [358, 1672]]) tv(`zoom.width.${w}_${nat}`, 'zoom.width', 'article', { renderedWidth: w, naturalWidth: nat }, { zoomedWidth: zw(w, nat) }, ['LA7', F.SRC + ':160-170'], 'width = min(max(2w, natural), 3w)');
for (const [dx, dy, exp] of [[-80, 10, 'next'], [80, 10, 'prev'], [50, 0, 'none'], [-80, 60, 'none']]) tv(`zoom.swipe.${dx}_${dy}`, 'zoom.swipe', 'article', { dx, dy }, { action: exp }, ['LA7', F.SRC + ':139-148'], '|dx|>60 && |dx|>1.5|dy|');
tv('zoom.flow.gdp', 'zoom.flow', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', { clickZoomableIndex: 1 }, { zoomableCount: 5, counter: '2 / 5', afterArrowRight: '3 / 5', htmlOverflowWhileOpen: 'hidden', closeButtons: ['Đóng', 'Ảnh trước', 'Ảnh sau'] }, ['LA7', F.ART], '');
// share / copy
const u = 'https://backcom.io/vi/expectancy-la-gi-trong-trading-cong-thuc', t = 'Expectancy Là Gì Trong Trading? Công Thức Và Cách Tính';
tv('share.urls.expectancy', 'share.urls', '/vi/expectancy-la-gi-trong-trading-cong-thuc', { url: u, title: t }, { facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`, telegram: `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}`, x: `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}` }, ['AI', F.SRC + ':502-535'], 'title = document title used by the source share links (observed in live links).');
tv('copy.feedback', 'copy.feedback', 'article', { clickCopy: true }, { clipboard: '<canonical url>', statusText: { vi: 'Đã sao chép', en: 'Copied' }, revertAfterMs: 1600 }, ['SD', F.SRC + ':1040-1058'], '');
// carousel
for (const cw of [158, 200]) tv(`tcx.scroll.${cw}`, 'tcx.scroll', 'article', { cardWidth: cw, button: 'next' }, { scrollByLeft: 2 * (cw + 11) }, ['SD', 'LA5'], 'scrollBy left = dir*2*(cardWidth+11)');
// countdowns
const cd = (iso) => { const n = new Date(iso); const m = new Date(n); m.setHours(24, 0, 0, 0); let s = Math.max(0, Math.floor((m - n) / 1e3)); const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const mi = Math.floor(s / 60); s -= mi * 60; return [d, h, mi, s].map(x => String(x).padStart(2, '0')); };
for (const iso of ['2026-12-01T10:15:30', '2026-12-01T23:59:59', '2026-12-01T00:00:00']) tv(`cta.countdown.${iso.slice(11).replace(/:/g, '')}`, 'cta.countdown', 'article with [data-bc-blog=cta]', { localNow: iso }, { d_h_m_s: cd(iso) }, ['A', F.SRC + ':666-700'], 'Countdown to next local midnight, ticks every 1000ms.');
tv('elementor.countdown.first', 'elementor.countdown', '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi', { dataId: 'e217602', evergreenInterval: 165540, localStorageBefore: {} }, { display: ['01', '21', '59', '00'], localStorageAfter: { 'e217602-evergreen_interval': '165540', 'e217602-evergreen_due_date': '<now+165540000>' } }, [F.SRC + ':1009-1039'], '');
tv('elementor.countdown.resume', 'elementor.countdown', 'same', { localStorageBefore: { 'e217602-evergreen_interval': '165540', 'e217602-evergreen_due_date': '<now+3600000>' } }, { display: ['00', '01', '00', '00'] }, [F.SRC + ':1009-1039'], 'Stored due date reused when interval matches.');
// checker
const calc = (m, lots) => { const k = ['common', 'common advanced', 'bronze', 'silver', 'gold']; const r = m.brilliant; if (r === undefined) return { kind: 'tierMissing' }; const o = k.map(x => m[x]).filter(x => typeof x === 'number'); const mn = o.length ? Math.min(...o) : r, mx = o.length ? Math.max(...o) : r; return { rate: r, total: +(r * lots).toFixed(10), otherMin: mn, otherMax: mx, otherMinTotal: +(mn * lots).toFixed(10), otherMaxTotal: +(mx * lots).toFixed(10), gain: +((r - mn) * lots).toFixed(10), pct: mn > 0 ? Math.round((r / mn - 1) * 100) : 0 }; };
const mults = { common: 4, 'common advanced': 5, bronze: 6, silver: 7, gold: 8, brilliant: 9.6 };
for (const lots of [1, 2.5]) tv('checker.calc.mock_' + lots, 'checker.calc', '/vi/phi-giao-dich-exness (embedded Exness checker)', { type: 'Standard', symbol: 'XAUUSD', lotsInput: String(lots), mockResponse: { multipliers: mults } }, calc(mults, lots), ['file:src/1lyj9-zvj8xkp.pretty.js'], 'Mock GET /api/checkers/exness/calc; values are synthetic, formula is verbatim.');
tv('checker.calc.tierMissing', 'checker.calc', 'embedded checker', { lotsInput: '1', mockResponse: { multipliers: { common: 4 } } }, { message: 'Chưa lấy được bậc đối tác của Backcom.io cho lựa chọn này. Vui lòng thử lại sau.' }, ['file:src/1lyj9-zvj8xkp.pretty.js'], '');
for (const v of ['0', '', 'abc', '-1']) tv('checker.calc.badlots_' + (v || 'empty').replace('-', 'm'), 'checker.calc', 'embedded checker', { lotsInput: v }, { warning: 'Nhập số lô hợp lệ.', request: false }, ['file:src/1lyj9-zvj8xkp.pretty.js'], 'parseFloat(v)||0 <= 0');
tv('checker.calc.live503', 'checker.calc', '/vi/phi-giao-dich-exness', { type: 'Standard', symbol: 'XAUUSD', lotsInput: '1' }, { sourceResponse: { status: 503, json: { error: 'notConfigured' } }, message: 'Checker chưa được cấu hình.' }, [F.HTTP], 'Observed on backcom.io 2026-12-01.');
tv('checker.lock.en', 'checker.lock', '/en/exness-trading-fees', {}, { lockedWrapper: '[data-checker-locked] > [inert]', notice: 'Track Your Exness Rebates In The Backcom App', checkerRequests: 0 }, ['SK', 'H'], '');
tv('checker.lock.vi', 'checker.lock', '/vi/phi-giao-dich-exness', {}, { lockedWrapper: null, tabs: ['Máy Tính', 'Check Backcom', 'Check Email', 'Báo Cáo'], symbolsRequestOnMount: 'GET /api/checkers/exness/symbols' }, ['file:ev/checker-vi-phi-giao-dich-exness.html', 'file:src/1lyj9-zvj8xkp.pretty.js'], 'locked:false in SSR payload');
tv('checker.validate.account', 'checker.validate', 'embedded checker', { cases: { '123456': true, '12345': false, '12a456': false, ' 1234567 ': true } }, { regex: '/^\\d{6,}$/ after trim' }, ['file:src/1lyj9-zvj8xkp.pretty.js'], '');
tv('checker.validate.range', 'checker.validate', 'embedded checker', { cases: [{ from: '2026-11-01', to: '2026-11-30', ok: true }, { from: '2026-11-30', to: '2026-11-01', ok: false, msg: 'errRange' }, { from: '2026-10-01', to: '2026-11-15', ok: false, msg: 'errTooWide' }] }, {}, ['file:src/1lyj9-zvj8xkp.pretty.js'], 'range > 30 days → errTooWide');
// ad
for (const v of ['a', 'b', 'c', 'd']) tv(`ad.variant.${v}`, 'ad.variant', 'article sidebar', { random: v, href: 'https://go.backcom.io/exness?utm_source=web-vi&utm_medium=blog_post_ad&utm_campaign=broker-exness', trackId: 'blog_post_ad', locale: 'vi' }, { href: `https://go.backcom.io/exness?utm_source=web-vi&utm_medium=blog_post_ad&utm_campaign=broker-exness&utm_content=ad-${v}`, image: `/ads/exness/${v}-vi.webp`, dataTrackId: `blog_post_ad_${v}` }, ['L', F.SRC + ':758-792'], '');
// embeds per live article
for (const f of fs.readdirSync(path.join(OUT, 'ev/live-articles')).filter(f => /^(vi|en)_.*\.json$/.test(f))) {
  let j; try { j = rd('ev/live-articles/' + f); } catch { continue; }
  if (!j.embeds) continue;
  tv('embeds.inventory.' + f.replace('.json', ''), 'embeds.inventory', j.url, {}, { bodyFlags: j.bodyFlags, cta: j.embeds.cta, checker: j.embeds.checker, checkerLocked: j.embeds.checkerLocked, faqItems: j.embeds.faqItems, faqOpen: j.embeds.faqOpen, tables: j.embeds.tables, blockquotes: j.embeds.blockquotes, iframes: j.embeds.iframes.length, tcx: j.embeds.tcx, wpButtons: j.embeds.wpButtons.length, tocLinks: j.tocDesktop, readMinutes: j.readLeft[0] && +j.readLeft[0].split('|')[0], ratingWidgets: j.rating.length, relatedCards: j.related, jsonLdTypes: j.ld }, ['AI', 'file:ev/live-articles/' + f], 'Count blocks on the rebuilt page.');
}
// related
tv('related.rule.gdp', 'related.rule', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', {}, { related: ['/vi/cach-vuot-challenge-quy', '/vi/quy-cap-von-uy-tin', '/vi/vps-forex-la-gi-cach-dung-vps-mt5'] }, [F.ART + 'strings-vi-gdp.json'], 'From post JSON `related`.');
tv('related.rule.en-average-entry', 'related.rule', '/en/average-entry-price-crypto-futures-formula', {}, { related: ['/en/okx-funding-rate-schedule-formula', '/en/sideways-market-forex-spot-range-trade', '/en/how-to-calculate-roe-futures-crypto'] }, [F.REL], 'Cache snapshot.');
// responsive
for (const [w, exp] of [[390, { leftToc: false, mobileTocBar: true, rightSidebar: false, carouselButtons: false }], [768, { leftToc: false, mobileTocBar: true, rightSidebar: false, carouselButtons: true }], [1024, { leftToc: false, mobileTocBar: true, rightSidebar: false }], [1025, { leftToc: true, mobileTocBar: false, rightSidebar: false }], [1280, { leftToc: true, mobileTocBar: false, rightSidebar: true }]])
  tv('responsive.article.' + w, 'responsive.article', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', { viewport: w }, { ...exp, horizontalScroll: false }, [F.ART], 'Visibility of components at width.');

fs.writeFileSync(path.join(OUT, 'test-vectors.json'), JSON.stringify({ area: 'blog', generated: '2026-12-01', source: 'https://backcom.io', evidenceIndex: Object.fromEntries(Object.entries(EV).map(([k, v]) => [k, { id: v[0], what: v[1], file: 'docs/research/rea/blog/' + v[2] }])), count: TV.length, vectors: TV }, null, 1));

// ---------------- endpoints ----------------
const endpoints = {
  area: 'blog', generated: '2026-12-01', origin: 'https://backcom.io',
  api: [
    { id: 'post-rating.get', method: 'GET', path: '/api/post-rating', query: { path: 'root-relative post path, encodeURIComponent, e.g. /vi/gdp-la-gi-gdp-my-anh-huong-thi-truong' }, requestOptions: { cache: 'no-store' }, calledBy: 'BlogRating (1lx-8m-cmp77l.js module 53993), once per path per page (memoised Map)', when: 'Only on posts whose SSR passes a rating record (score/count)', response200: { success: true, data: { count: 'int>=0', sum: 'number>=0' } }, response400: { success: false, message: 'badPath', data: null, when: 'path missing, not starting with "/", equal to "/", or containing "?"' }, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, cors: { allowOrigin: null, preflight: '204, allow: GET, HEAD, OPTIONS, POST, no Access-Control-Allow-* headers', result: 'cross-origin calls blocked; rebuild must host its own endpoint' }, observed: true, evidence: ['H', 'C', 'SM', 'SK', F.HTTP] },
    { id: 'post-rating.post', method: 'POST', path: '/api/post-rating', headers: { 'Content-Type': 'application/json' }, body: { path: 'string', stars: 'int 0..5 (0 = clear)', voter: 'localStorage.bc_voter, /^[A-Za-z0-9_-]{16,64}$/ (generated 32 hex chars)' }, response200: { data: { count: 'int', sum: 'number' } }, calledBy: 'BlogRating onChange', observed: false, note: 'Not sent during research (would write a real vote). Static evidence only.', evidence: ['J', F.SRC + ':401-427'] },
  ],
  checkerEmbed: { note: 'Embedded checker on VI posts (locked:false) calls these; EN posts (locked:true) call nothing. All probed GETs return 503 {"error":"notConfigured"} with no CORS headers (2026-12-01).', calls: [
    { method: 'GET', path: '/api/checkers/exness/symbols', when: 'mount (unlocked only)', response: { groups: [{ key: 'string', symbols: ['string'] }] }, observedLive: '503 {"error":"notConfigured"}' },
    { method: 'GET', path: '/api/checkers/exness/calc', query: { type: 'account type', symbol: 'instrument' }, response: { multipliers: { common: 'number', 'common advanced': 'number', bronze: 'number', silver: 'number', gold: 'number', brilliant: 'number' } }, observedLive: '503 {"error":"notConfigured"}' },
    { method: 'GET', path: '/api/checkers/exness/backcom', query: { account: '/^\\d{6,}$/' }, response: { linked: 'boolean', fallback: { processedRebateUsd: 'number|null', rewardUsd: 'number|null', volumeLots: 'number|null' } }, observedLive: 'not called' },
    { method: 'GET', path: '/api/checkers/exness/rewards', query: { account: 'string' }, response: { rewards: { total: 'number', totalLots: 'number', lastPayment: { date: 'string', amount: 'number' }, pending: { volumeLots: 'number', countOrders: 'number' } } }, observedLive: 'not called' },
    { method: 'GET', path: '/api/checkers/exness/rewards-daily', query: { account: 'string' }, response: { daily: [{ date: 'string', reward: 'number', lots: 'number' }] }, observedLive: 'not called' },
    { method: 'POST', path: '/api/checkers/exness/email', body: { email: 'string<=254' }, response: { affiliation: 'boolean', accounts: ['string'] }, observedLive: 'not called' },
    { method: 'GET', path: '/api/checkers/exness/transactions', query: { account: 'string', from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }, observedLive: 'not called' },
    { method: 'GET', path: '/api/checkers/xm/profiles', observedLive: 'not called' }, { method: 'GET', path: '/api/checkers/xm/check', observedLive: 'not called' }, { method: 'GET', path: '/api/checkers/vantage/lookup', observedLive: 'not called' },
  ], errorCodes: { notConfigured: 'errNotConfigured', badInput: 'err', tooMany: 'errTooMany', unreachable: 'errConn', badResponse: 'errBadResponse', upstreamError: 'err' }, evidence: ['L', 'A', 'SK', 'H', 'file:ev/http-probes.txt', 'file:src/1lyj9-zvj8xkp.pretty.js'] },
  staticButNotObservedOnBlog: [
    { method: 'GET?', path: '/api/checkers/exness/symbols', chunk: '_next/static/chunks/1lyj9-zvj8xkp.js', note: 'checker tool (tools area); embedded checker on blog posts is locked, no request observed', evidence: ['L', 'A', 'SK', 'H'] },
    { method: 'POST?', path: '/api/checkers/exness/email', chunk: '_next/static/chunks/1lyj9-zvj8xkp.js', evidence: ['L', 'A'] },
    { method: 'GET?', path: '/api/checkers/xm/profiles', chunk: '_next/static/chunks/2e4iq69amhffm.js', evidence: ['L', 'A'] },
  ],
  documents: [
    { pattern: '/{lang}/blog', query: { q: 'search text (trimmed)', pg: 'int >= 2' }, perPage: 9, outOfRange: 404 },
    { pattern: '/{lang}/blog/page/{n}', redirect: '301 -> /{lang}/blog?pg={n}' },
    { pattern: '/{lang}/blog/{category}', query: { 'thi-truong': 'forex|crypto' }, perPage: 10, ignoredQuery: ['q', 'pg'] },
    { pattern: '/{lang}/blog/{category}/page/{n}', query: { 'thi-truong': 'forex|crypto' }, page1: '301 -> base', outOfRange: 404 },
    { pattern: '/{lang}/author/{slug}', perPage: 12, paginatedAuthors: ['mrdat', 'bermouth'], unpaginatedAuthors: ['backcom', 'jack'] },
    { pattern: '/{lang}/author/{slug}/page/{n}', page1: '301 -> base', outOfRange: 404 },
    { pattern: '/{lang}/{post-slug}', type: 'article' },
  ],
  thirdParty: [
    { url: 'https://www.facebook.com/sharer/sharer.php?u={url}', kind: 'share link' },
    { url: 'https://t.me/share/url?url={url}&text={title}', kind: 'share link' },
    { url: 'https://twitter.com/intent/tweet?url={url}&text={title}', kind: 'share link' },
    { url: 'https://www.youtube-nocookie.com/embed/{id}?feature=oembed', kind: 'iframe embed in 30 posts' },
    { url: 'https://go.backcom.io/{broker}?utm_source=web-{lang}&utm_medium={blog_post_ad|blog_archive_ad|blog_post_brokers}&utm_campaign=broker-{broker}[&utm_content=ad-{a|b|c|d}]', kind: 'tracked broker links' },
    { url: 'https://app.backcom.io/{lang}/register', kind: 'app CTA' },
  ],
  globalNotBlog: [{ method: 'GET', path: '/cdn-cgi/trace', note: 'fetched on every page by the shared layout (Cloudflare); not blog-owned', evidence: ['H'] }],
  navigationModel: 'Full document navigations only; no RSC/prefetch requests observed (scenarios SL, SC; HAR H).',
};
fs.writeFileSync(path.join(OUT, 'endpoints.json'), JSON.stringify(endpoints, null, 1));

// ---------------- REA ledger input ----------------
const evId = a => (EV[a] ? EV[a][0] : null);
const reviewed = O.map(o => {
  const ids = o.ev.map(evId).filter(Boolean);
  return {
    obligation_id: o.id, obligation_version: 1, title: o.title, application_layer: o.layer, family: o.family,
    target: { artifact_sha256: o.js ? SHA_BLOG : null, application_node_id: null, semantic_node_id: null, location: o.files[0] || (o.ev[0] ? EV[o.ev[0]][2] : 'docs/research/rea/blog/LEDGER.md') },
    required: true, required_case_kinds: o.cases, required_original_authority: o.auth, required_fixture_authority: o.ver === 'integration' ? 'integration' : (o.ver === 'live-observation' ? 'live-observation' : 'renderer'), required_verifier_authority: o.ver,
    requires_parser_type: false, dependency_obligation_ids: [], residual_unknown_ids: [], unavailable_authority: ids.length ? [] : ['no REA record; evidence is a file under docs/research/rea/blog (static scan / probe)'],
    required_next_evidence: ids.length ? [] : ['Capture a REA scenario on a page containing this block'], disposition: o.id === 'blog.global.cdn-trace' ? 'out-of-scope' : 'active',
    review_evidence_ids: ids.length ? ids : [EV.AI[0]],
  };
});
fs.writeFileSync(path.join(OUT, 'ev/ledger-input.json'), JSON.stringify({ evidence_bundle: rd('ev/merged-evidence.json'), reviewed_obligations: reviewed, manifest: { bindings: [], contradictions: [] } }));

// ---------------- LEDGER.md ----------------
const cite = o => [...o.ev.map(a => `\`${a}\``), ...o.files.map(f => `\`${f}\``)].join(', ') || '—';
let md = `# Blog area — reconstruction obligation ledger (backcom.io)

Scope: \`/vi/blog\`, \`/en/blog\` (index, search, pagination, categories incl. market filter), author pages, and the article template
(TOC + scroll-spy, reading progress, FAQ, share, rating, related, image zoom, and every embedded block type).
Source of truth: https://backcom.io, researched 2026-12-01 with REA (rea-agents 7.0.0) plus Playwright probes on CDP port 9345.
Machine-readable companions: [\`endpoints.json\`](endpoints.json), [\`test-vectors.json\`](test-vectors.json) (${TV.length} vectors).

## How to read
Each obligation is numbered, has a stable id (\`blog.*\`), the behaviour to reproduce (formulas and constants verbatim from the
shipped JS), and citations. Short codes in backticks are REA Evidence aliases (table below); \`file:\` citations point into
\`docs/research/rea/blog/\`. The blog's client logic lives in one Turbopack chunk, \`_next/static/chunks/1lx-8m-cmp77l.js\`
(sha256 \`${SHA_BLOG}\`), exported with \`export-web-scripts\` and pretty-printed to \`src/1lx-8m-cmp77l.pretty.js\`
(line numbers cited as \`file:src/1lx-8m-cmp77l.pretty.js:L1-L2\`).

## Evidence index
| Alias | Evidence id | What | File |
|---|---|---|---|
${Object.entries(EV).map(([k, v]) => `| \`${k}\` | \`${v[0]}\` | ${v[1]} | \`${v[2]}\` |`).join('\n')}

All REA records above are merged into the canonical bundle \`ev/merged-evidence.json\` (validated with \`evidence-export\`), which is the
input of \`build-reconstruction-obligation-ledger\` (\`ev/ledger-input.json\` → \`ev/ledger-output.json\`).
Supplementary evidence files: \`ev/static-block-scan.json\` (589 cached article bodies), \`ev/static-related.json\`, \`ev/http-probes.txt\`,
\`ev/search/*.json\` (full result lists), \`ev/live-listing/*.json\`, \`ev/live-articles/*.json\` (16 articles), \`ev/scrolltest-{1440,390}.json\`.

## Obligations
`;
let n = 0, cur = '';
for (const o of O) {
  if (o.sec !== cur) { cur = o.sec; md += `\n### ${cur}\n`; }
  n++;
  md += `\n${n}. **[ ] ${o.title}** — \`${o.id}\`\n   ${o.detail}\n   - Evidence: ${cite(o)}${o.vectors.length ? `\n   - Test vectors: ${o.vectors.map(v => '`' + v + '`').join(', ')}` : ''}\n`;
}
md += `
## Sampled articles (embedded-block enumeration)
Live-probed (\`ev/live-articles/\`): vi/expectancy-la-gi-trong-trading-cong-thuc (kiến thức), vi/atr-la-gi-cach-tinh-average-true-range (PTKT),
vi/gdp-la-gi-gdp-my-anh-huong-thi-truong (PTCB), vi/nhoi-lenh-la-gi-duong-am (chiến lược), vi/bot-grid-la-gi-cach-cai-bot-luoi (bot),
vi/san-forex-spread-thap-chi-phi-giao-dich (6 CTA + wp-buttons), vi/so-sanh-san-exness-va-xm (2 CTA), vi/backcom-1-lot-btc-exness (YouTube, CTA),
vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi (checker, Elementor countdown, YouTube), vi/hoan-phi-ic-markets-muc-hoan-moi-lot (hoàn phí),
vi/scaling-plan-la-gi-tang-von-quy (trade quỹ), vi/slippage-crypto-la-gi-cach-giam (crypto), vi/may-tinh-hoan-phi-forex-tinh-tien-hoan-moi-lot,
en/exness-review (CTA, review), en/exness-trading-fees (locked checker), en/access-broker-sites-with-1-1-1-1-app (guide, legacy kk),
en/ftmo-review-rules-fees-payouts (prop trading). Static scan: all 589 cached articles (\`ev/static-block-scan.json\`).
Note: no article contains a live, working calculator — the only calculator/checker embed is the locked \`[data-bc-blog="checker"]\` shell.

## REA commands used
analyze-web-bundle, inspect-web-page (+ --include-script-sources), export-web-scripts, inspect-web-event-listeners (16 selectors),
capture-browser-scenario (listing, category, article mobile, article desktop, checker article), inspect-web-network-capture (HAR),
analyze-javascript-application, compare-static-and-observed-endpoints, evidence-export, build-reconstruction-obligation-ledger,
list-browser-targets. \`recover-javascript-sources\` is unavailable on this Windows host (needs a Linux Wakaru binary), so the chunk was
pretty-printed with \`devtools/rea-blog-fmt.cjs\` instead; \`trace-javascript-semantics\` was not needed once the readable chunk existed.

## Known gaps
- POST /api/post-rating was not exercised (would record a real vote); contract is from static code only.
- Search index cutoff (posts after 2026-10-02 not searchable) is a source artefact; the exact server ranking beyond "title matches first, date desc" is inferred.
- Author pagination partition (12/page with an irregular last page; backcom/jack unpaginated) cannot be derived from a formula; it is recorded as data.
- Related posts for legacy posts are server-chosen; use post JSON \`related\`.
- REA \`capture-browser-scenario\` mouse clicks timed out on this site (keyboard activation used instead); image zoom was verified with a Playwright probe over CDP (LA7 + \`ev/live-articles\`), not inside a REA scenario.
- Rendering of the Elementor countdown inside live DOM was not confirmed (present in RSC payload of 9 legacy posts).
`;
if (ledgerOut) {
  const r = ledgerOut.records ? ledgerOut.records[0] : ledgerOut;
  const nr = r.normalized_result;
  const gen = nr.obligations.filter(x => x.origin === 'generated');
  md += `\n## REA ledger result\n\`build-reconstruction-obligation-ledger\` evidence id: \`${r.evidence_id}\`, ledger \`${nr.ledger_id}\`, status \`${nr.status}\`, coverage \`${nr.coverage.status}\`.
Summary: total ${nr.summary.total}, required ${nr.summary.required}, verified ${nr.summary.verified}; by status ${nr.summary.by_status.filter(s => s.count).map(s => s.key + ' ' + s.count).join(', ')}.
"unowned" is expected (no rebuilt module is bound yet: \`manifest.bindings\` is empty); "unknown" marks the 6 obligations backed only by static scan files, not by a REA record.
REA also generated ${gen.length} obligations directly from the static application graph of the blog chunk (\`J\`); each maps onto the reviewed list above:
${gen.map(g => `- \`${g.obligation_id}\` — ${g.title} (${g.family}) → ${g.title === 'local-storage' ? '`blog.rating.vote` (`bc_rate_{path}`, `bc_voter`) / `blog.embed.elementor-countdown` (`{id}-evergreen_interval`, `{id}-evergreen_due_date`)' : '`blog.rating.fetch`, `blog.rating.vote`, `blog.api.post-rating-cors`'}`).join('\n')}
Full page: \`ev/ledger-output.json\`. To close an obligation, bind the rebuilt module in \`manifest.bindings\` with fixtures/verifier results and rerun the command on \`ev/ledger-input.json\`.\n`;
}
fs.writeFileSync(path.join(OUT, 'LEDGER.md'), md);
console.log('obligations', O.length, 'vectors', TV.length);
