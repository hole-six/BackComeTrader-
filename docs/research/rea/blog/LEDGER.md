# Blog area — reconstruction obligation ledger (backcom.io)

Scope: `/vi/blog`, `/en/blog` (index, search, pagination, categories incl. market filter), author pages, and the article template
(TOC + scroll-spy, reading progress, FAQ, share, rating, related, image zoom, and every embedded block type).
Source of truth: https://backcom.io, researched 2026-12-01 with REA (rea-agents 7.0.0) plus Playwright probes on CDP port 9345.
Machine-readable companions: [`endpoints.json`](endpoints.json), [`test-vectors.json`](test-vectors.json) (190 vectors).

## How to read
Each obligation is numbered, has a stable id (`blog.*`), the behaviour to reproduce (formulas and constants verbatim from the
shipped JS), and citations. Short codes in backticks are REA Evidence aliases (table below); `file:` citations point into
`docs/research/rea/blog/`. The blog's client logic lives in one Turbopack chunk, `_next/static/chunks/1lx-8m-cmp77l.js`
(sha256 `05334338ee5ac2c32595b5bba13a20338791e8b6f3ceab676ac1f7cd83f49f21`), exported with `export-web-scripts` and pretty-printed to `src/1lx-8m-cmp77l.pretty.js`
(line numbers cited as `file:src/1lx-8m-cmp77l.pretty.js:L1-L2`).

## Evidence index
| Alias | Evidence id | What | File |
|---|---|---|---|
| `L` | `ev_b15ac8c164fd2599ddde5668e9307432f7dfb6c67e1b0d1ad9160910f52d8320` | analyze-web-bundle /vi/blog (scripts, endpoints) | `ev/vi-blog-bundle.json` |
| `A` | `ev_65192398e5ee3fe11e59a8f6e20634855ae3b4e3ad13cdb6c85e83c3972c7a16` | analyze-web-bundle article /vi/expectancy-la-gi-trong-trading-cong-thuc | `ev/article-expectancy-bundle.json` |
| `AI` | `ev_c2230bb254e16135a783aca9e76d8da6545f4e5159a8ddf83bb876940b38fd96` | inspect-web-page article (DOM, resources, storage keys) | `ev/article-expectancy-inspect.json` |
| `AS` | `ev_40e1fa34c7955cd9893d0694d77baee05b29aa06a1a6d933d8f0bec0e711b4d2` | inspect-web-page article with script sources (input of export-web-scripts) | `ev/article-expectancy-scripts.json` |
| `SL` | `ev_67353579f1fec0797e3b8a67bfe3dabb8473ee56e43e7759fa20f1b716295ff2` | capture-browser-scenario: /vi/blog search "MT5" -> pg=2 (network) | `ev/scenario-listing-flow.json` |
| `SC` | `ev_61a3d04a512158639f4de9bf96c96a399e3ec330cce53cad5c468d6334edc79b` | capture-browser-scenario: category market filter + /page/2?thi-truong=crypto | `ev/scenario-category-flow.json` |
| `SM` | `ev_615bb0d98d9be00e1703d1aa1e03095d932cd533e85f4bf10ab0fe7db022edce` | capture-browser-scenario 390px: TOC sheet open/jump/close, FAQ exclusive accordion, post-rating GET | `ev/scenario-article-mobile-flow.json` |
| `SD` | `ev_8292159b0fdb3ea271349c203882e5699e8ee952a4ad040f1b22aadbcfd97a7c` | capture-browser-scenario 1440px: copy link, broker carousel next, storage snapshot | `ev/scenario-article-desktop-flow.json` |
| `SK` | `ev_278607127a19417879e65e84ddf707b180116cb6efee9ac698821f6a433912c7` | capture-browser-scenario: checker article (locked, no checker API), carousel, ad info | `ev/scenario-checker-article-flow.json` |
| `H` | `ev_ca8f5b4a40f257957bbc63755d428a00a03ce7037d561197c41368cfc49ed8c2` | inspect-web-network-capture of HAR (8 blog pages, document+API requests) | `ev/blog-flows-har.json` |
| `C` | `ev_48ffbedbc8555a21b5cc6b168cd49a9eb49c7d16451a6798212db312889a87aa` | compare-static-and-observed-endpoints (blog chunk vs HAR): /api/post-rating matched | `ev/compare-endpoints.json` |
| `J` | `ev_a850e2676920ab15fa7d3b97629ffacf431e23d1b3d537a33c31d03882d7e73f` | analyze-javascript-application of blog chunk 1lx-8m-cmp77l.js | `ev/js-app-blog.json` |
| `LA1` | `ev_fe217b4f64636740f5a58cd0283dba7b9aff61359616ff3a7d44f860363cb5a9` | listeners a[data-tocl]: none (native anchor) | `ev/listeners/article-1.json` |
| `LA2` | `ev_4cb7dea8380ddfc9c16e1584a138785f77a55af802ad5f65ae1266197a80e5fc` | listeners mobile TOC button: React click | `ev/listeners/article-2.json` |
| `LA3` | `ev_852e8e1ee6a3b3278625decb4833d54a00a53969a4b5d8fe8201ff2b133038ca` | listeners FAQ summary: none (native <details>) | `ev/listeners/article-3.json` |
| `LA4` | `ev_38508c4739fabbdf2cedc6c61d2c238fee13339f1bf3f158608bd838ee93b440` | listeners #bc-feedback button (React root delegation) | `ev/listeners/article-4.json` |
| `LA5` | `ev_6fd81819460a0981ad95bc52e809d62e143cda09ca7cd805050db8a7acc82d00` | listeners carousel next button: React click | `ev/listeners/article-5.json` |
| `LA6` | `ev_1aa5c247db6ac08e51851485b64f213b281cf13b2569bb704104cb1e79cc1f2e` | listeners ad-info button: React click | `ev/listeners/article-6.json` |
| `LA7` | `ev_470b32206ae07e70ba7afa9a220804d07472cdc995f5258c69b258e8886e343c` | listeners #bc-article: native click (image zoom) at 1lx-8m-cmp77l.js:5483 | `ev/listeners/article-7.json` |
| `LA8` | `ev_e66b4db83dd18bbf1be1c53b14165cc8c689e1c2e440bd5bfdfb02b2702dbdbf` | listeners rating row (React root delegation) | `ev/listeners/article-8.json` |
| `LA9` | `ev_4fd022e9542b6c011383d065d54a0e47c3eff3b334832c3f26411a5e8dfb9a69` | listeners rating star (React root delegation) | `ev/listeners/article-9.json` |
| `LL1` | `ev_c2e388ee311dac8881f598205d93b35e85180f0a9d744e28c28bc8435b77fb9f` | listeners search form: none (native GET form) | `ev/listeners/listing-1.json` |
| `LL2` | `ev_625166a088c5037ce411c91aace1c59aa31a384e1de1f0769259a324aad86c23` | listeners search button: none | `ev/listeners/listing-2.json` |
| `LL3` | `ev_ce9ae79444130e83089d36714825ed5411781dbadd56717bf67db884e5e30674` | listeners search input: only React "invalid" | `ev/listeners/listing-3.json` |
| `LL4` | `ev_dd59ae3c76f9f138ac0a1830cfcbb0343270f87c41472982ecf9e51e4f591bf5` | listeners market chip: none (plain link) | `ev/listeners/listing-4.json` |
| `LL5` | `ev_f88c521a88162c819a7f104398564bd043e8548957cef369f5ef90b3361e0973` | listeners category pagination link: none (plain link) | `ev/listeners/listing-5.json` |
| `LL6` | `ev_168b9dc8b01306ac9a5cca666a88c204919fb3bca1d0a9a15ce31abc92cc5507` | listeners ad banner link: none | `ev/listeners/listing-6.json` |
| `LL7` | `ev_92fa173550be07339573f773ff7aca917b250304e44d2b38a85dddf81fb3b024` | listeners ad-info button: React click | `ev/listeners/listing-7.json` |

All REA records above are merged into the canonical bundle `ev/merged-evidence.json` (validated with `evidence-export`), which is the
input of `build-reconstruction-obligation-ledger` (`ev/ledger-input.json` → `ev/ledger-output.json`).
Supplementary evidence files: `ev/static-block-scan.json` (589 cached article bodies), `ev/static-related.json`, `ev/http-probes.txt`,
`ev/search/*.json` (full result lists), `ev/live-listing/*.json`, `ev/live-articles/*.json` (16 articles), `ev/scrolltest-{1440,390}.json`.

## Obligations

### A. Routing & query state

1. **[ ] Blog index paginates with ?pg=N (9 posts per page)** — `blog.url.index-pagination`
   `/{lang}/blog` page 1 shows 9 posts; `?pg=N` (N≥2) shows posts 9(N-1)+1 … 9N in reverse-chronological order. VI: 268 posts → 30 pages (last page 7). EN: 321 posts → 36 pages (last page 6). `?pg=` is parsed with parseInt: `0`, `-1`, `abc`, `1` render page 1 with canonical `/{lang}/blog`; `2.5` renders page 2 with canonical `?pg=2`. `?pg` above the last page → HTTP 404 page "Không Tìm Thấy Trang" with `robots: noindex`. `/{lang}/blog/page/N` → 301 to `/{lang}/blog?pg=N`.
   - Evidence: `SL`, `H`, `file:ev/http-probes.txt`, `file:ev/live-listing/`
   - Test vectors: `pagination.index`

2. **[ ] Category and author archives paginate with /page/N path segments** — `blog.url.archive-pagination`
   Category pages `/{lang}/blog/{cat}` and author pages `/{lang}/author/{slug}` use `/page/N` (not `?pg`). `/page/1` → 301 to the base URL; a page above the last, or a non-numeric segment, → 404 noindex. Category: 10 posts per page (VI kien-thuc 62 posts = 10×6 + 2 → 7 pages). Author: 12 per page with a per-author partition that is NOT a plain ceil(): observed VI mrdat 65 = 12,12,12,12,17 (5 pages); VI bermouth 118 = 12×9+10 (10 pages); EN mrdat 70 = 12,12,12,12,22; EN bermouth 92 = 12,12,12,12,44; backcom (VI 54, EN 118) and jack (VI 31, EN 41) are NOT paginated (all posts on one page, `/page/2` → 404). Reproduce these partitions from data (see test-vectors `pagination.author`).
   - Evidence: `SC`, `H`, `LL5`, `file:ev/http-probes.txt`, `file:ev/live-listing/`, `file:docs/research/T5b-blog/listing/{vi,en}.json`
   - Test vectors: `pagination.category`, `pagination.author`

3. **[ ] Category market filter ?thi-truong=forex|crypto** — `blog.url.market-filter`
   Category pages show a "Thị trường/Market" chip row: Tất Cả/All (category total), Forex, Crypto, linking to `?thi-truong=forex|crypto` (same Vietnamese param name on EN pages). The active chip has `aria-current="page"`. Pagination keeps the filter: `/{lang}/blog/{cat}/page/2?thi-truong=crypto`. Canonical always points to the unfiltered category root. Counts are per category (VI kien-thuc: 62 / forex 46 / crypto 17; chien-luoc: 6 / 6 / 2) — a post can be both forex and crypto. On the blog index the same chips link to the `/blog/forex` and `/blog/crypto` categories instead.
   - Evidence: `SC`, `LL4`, `file:ev/http-probes.txt`, `file:ev/live-listing/`
   - Test vectors: `filter.market`

4. **[ ] Search is a native GET form to /{lang}/blog?q=** — `blog.url.search-param`
   The hero search is `<form role="search" action="/{lang}/blog" method="get">` with `<input type="text" name="q" placeholder="Tìm kiếm bài viết…">` and a submit button "Tìm kiếm"/"Search". No JS handler (REA listeners: none). Submitting navigates (full document load) to `/{lang}/blog?q=<value>`. Search pagination uses `?q=<q>&pg=N`; links carry `rel="nofollow"`. `q` is ignored on category pages. Empty / whitespace-only `q` renders the normal index. A second hidden form `.bcb-search` exists in the listing sidebar and is never shown (keep hidden or omit).
   - Evidence: `SL`, `LL1`, `LL2`, `LL3`, `H`, `file:ev/http-probes.txt`
   - Test vectors: `search.totals`, `search.order`

5. **[ ] All listing navigation is full document navigation** — `blog.url.full-navigation`
   Pagination, category chips, market chips and search submit are plain `<a>`/form navigations: each step in the REA scenarios produced a new `document` request and no RSC/fetch prefetch requests were observed in the HAR. A static rebuild with ordinary links is faithful; no client-side routing is required.
   - Evidence: `SL`, `SC`, `H`, `LL4`, `LL5`

6. **[ ] Unknown blog/author slugs and out-of-range pages return 404** — `blog.url.404`
   `/vi/blog/khong-ton-tai`, `/vi/author/khong-ton-tai`, `/vi/blog?pg=31`, `/vi/blog?q=MT5&pg=9`, `/vi/blog/kien-thuc/page/8` → HTTP 404, title/H1 "Không Tìm Thấy Trang", `meta robots=noindex`, no canonical.
   - Evidence: `H`, `file:ev/http-probes.txt`

### B. Listing pages

7. **[ ] Blog index page 1 layout: featured + "Mới Cập Nhật" + "Bài Viết Mới Nhất" + topics** — `blog.list.index-layout`
   Page 1 (`/vi/blog`, `/en/blog`): breadcrumb "Trang chủ › Backcom.io Blog", H1 "Kiến Thức Trading, Review Sàn & Hoàn Phí" / "Trading Knowledge, Broker Reviews & Rebates", intro paragraph, hero search, VI-only suggestion chips "Gợi ý:" → `?q=1.1.1.1`, `?q=Trade%20qu%E1%BB%B9`, `?q=VPS`, `?q=MT5` (EN has no chips). Post order newest first: post #1 = large featured card (722px wide at 1440), posts #2-4 = "Mới Cập Nhật"/"Just Updated" row cards (404px), posts #5-9 = "Bài Viết Mới Nhất"/"Latest Articles" grid (2 cards 418px + 3 cards 272px). Then "Khám Phá Theo Chủ Đề"/"Explore By Topic": 10 topic cards (name, "N bài", keyword blurb, link to category). Then pagination. Pages ≥2: single section "Tất Cả Bài Viết" with 9 equal cards (272px).
   - Evidence: `SL`, `file:ev/live-listing/layout_vi_blog.json`, `file:ev/live-listing/vi_blog.json`, `file:ev/live-listing/en_blog.json`
   - Test vectors: `layout.listing`

8. **[ ] Category navigation with live counts and active state** — `blog.list.category-nav`
   Nav "Chuyên mục": groups Market (Tất Cả 268, Forex 224, Crypto 57), Topic (Kiến Thức Cơ Bản 62, Phân Tích Kỹ Thuật 12, Phân Tích Cơ Bản 20, Chiến Lược Giao Dịch 6, Quản Lý Vốn & Tâm Lý 9, Bot & Công Cụ 16, Đánh Giá Sàn 55, Hướng Dẫn Sàn 44, Hoàn Phí & Ưu Đãi 23, Trade Quỹ 21) and By Broker (Exness 23, XM 17, HFM 19, Vantage 17, IC Markets 7). EN: All 321, Forex 209, Crypto 122, Trading Basics 102, Technical Analysis 11, Fundamental Analysis 13, Trading Strategies 8, Risk & Psychology 10, Bots & Tools 12, Reviews 81, Guides 46, Rebates 18, Prop Trading 20, Exness 18, XM 9, HFM 15, Vantage 16, IC Markets 7. Counts are computed from the post data (not hard-coded). Current item: `aria-current="page"` + `bg-accent-soft`. EN-only categories `/en/blog/binance` (8) and `/en/blog/bybit` (6) exist as pages but are not in the nav, so no chip is active there. On a category page the Market group counts become the counts inside that category.
   - Evidence: `SC`, `file:ev/live-listing/vi_blog.json`, `file:ev/live-listing/vi_blog_kien-thuc.json`, `file:ev/live-listing/en_blog_binance.json`
   - Test vectors: `filter.market`, `counts.categories`

9. **[ ] Category page layout (10 per page, same layout on every page)** — `blog.list.category-layout`
   Breadcrumb "Blog › {Category}", H1 category name, description, "{N} bài viết", "Cập nhật dd.mm.yyyy" (date of newest post), search form. Sections "Tiếp Theo Trong Chuyên Mục"/"Next In This Category" (1 featured 722px + 3 row cards 404px) then "Tất Cả Bài {Category}"/"All {Category} Articles" (6 cards 272px). The same 1+3+6 layout is repeated on `/page/N`.
   - Evidence: `SC`, `file:ev/live-listing/layout_vi_blog_kien-thuc.json`, `file:ev/live-listing/layout_vi_blog_kien-thuc_page_2.json`

10. **[ ] Author page layout** — `blog.list.author-layout`
   Breadcrumb "Blog › Tác Giả › {Name}", avatar, H1 name, role line (e.g. "Content Writer Tại Backcom.io", "Founder Of Backcom.io · Crypto Trader Since 2017"), bio sentence with computed totals ("đã viết 65 bài trên blog, chủ yếu về Hướng Dẫn Sàn, Đánh Giá Sàn và Hoàn Phí & Ưu Đãi"), "{N} bài viết", "Cập nhật dd.mm.yyyy", "Đội Ngũ Backcom.io", box "CHỦ ĐỀ VIẾT NHIỀU" (top categories with "N bài"). Page 1: "Bài Mới Của {Name}" (1 featured + 3) then "Tất Cả Bài Của {Name}" (2 + 6 on paginated authors; all remaining posts on non-paginated authors). Page ≥2: 12 equal cards.
   - Evidence: `H`, `file:ev/live-listing/layout_vi_author_mrdat.json`, `file:ev/live-listing/layout_vi_author_backcom.json`, `file:ev/live-listing/en_author_jack.json`

11. **[ ] Post card content and formats** — `blog.list.card`
   Each card is one `<a href="/{lang}/{slug}">` with `<picture>` (webp `<source>` + jpg/png `<img loading="lazy" fetchpriority="low">`, 768×432), category label with a coloured dot (`--dot` CSS var per category, e.g. Bot & Công Cụ `#94a3b8`), date `dd.mm.yyyy`, `<h3>` title, excerpt `<p>` truncated with "…", and "{N} phút đọc"/"{N} min read" with clock icon.
   - Evidence: `SL`, `file:ev/search/vi-q-MT5.json`, `file:ev/live-listing/vi_blog.json`

12. **[ ] Listing sidebar: Backcom App card + Exness ad (sticky)** — `blog.list.sidebar`
   `aside.bcb-side` (`lg:sticky lg:top-24`): card "BACKCOM APP / Theo Dõi Hoàn Phí Mỗi Ngày / Mọi khoản hoàn phí hiện rõ theo từng sàn, từng ngày. Quản lý ví và rút hoàn phí ở cùng một nơi." with CTA "Mở Backcom App" → `https://app.backcom.io/{lang}/register` (`data-track="cta_click" data-track-id="blog_app"`), then the "QUẢNG CÁO" ad label (see blog.ad.label) and the Exness ad banner (see blog.ad.banner, trackId `blog_archive_ad`, utm_medium `blog_archive_ad`).
   - Evidence: `SL`, `LL6`, `LL7`, `file:ev/live-listing/vi_blog.json`

13. **[ ] Search results view and empty state** — `blog.list.search-results`
   With a non-empty `q`, the index replaces the featured/latest sections with "Kết Quả Tìm Kiếm"/"Search Results", the line "Kết quả cho “{q}” — {N} bài viết" / "Results for “{q}” — {N} articles" (no singular form: "— 1 articles"), and a 9-per-page result grid with pagination `?q=..&pg=N`. Zero results: same header with "— 0 bài viết" and the box "Không tìm thấy bài viết nào cho từ khoá này." / "No articles found for this keyword." with no pagination. The query is rendered as escaped text (input `<script>` → 0 results, shown literally). Canonical on search pages = `/{lang}/blog` (page 1) or `/{lang}/blog?pg=N`; robots stay index,follow.
   - Evidence: `SL`, `file:ev/http-probes.txt`, `file:ev/live-listing/vi_blog_q_MT5.json`, `file:ev/live-listing/vi_blog_q_zzzxqv.json`
   - Test vectors: `search.totals`

14. **[ ] Search matching and ranking rules** — `blog.search.algorithm`
   Server-side search. Observed rules: (1) trimmed, case-insensitive and diacritics-insensitive ("hoan phi" = "hoàn phí" = "HOÀN PHÍ" = 122); (2) whitespace-separated terms are ANDed in any order ("phí hoàn" = 122, "MT 5" = 76 > "MT5" = 68); (3) matches title or body content (e.g. /vi/vao-cac-san-bang-1-1-1-1 matches "MT5" without it in title/excerpt); (4) ranking: posts whose title matches come first, each group ordered by publish date descending (MT5: 9 title matches 20.09 → 28.07, then 59 content matches 02.10 → 25.01); (5) the search index stops at posts published ≤ 2026-10-02 — newer posts (e.g. /vi/sideway-la-gi-… 29/11, /vi/expectancy-la-gi-… 21/11) are never returned even for their own title words. A rebuild should reproduce (1)-(4); (5) is a stale-index artefact — decide explicitly (recommended: index all posts, and record the deviation).
   - Evidence: `SL`, `file:ev/http-probes.txt`, `file:ev/search/vi-q-MT5.json`, `file:ev/search/vi-q-sideway.json`, `file:ev/search/vi-q-expectancy.json`, `file:ev/search/vi-q-1_1_1_1.json`
   - Test vectors: `search.totals`, `search.order`

15. **[ ] Listing SEO: canonical, hreflang, robots** — `blog.list.seo`
   Canonical: index p1 `/{lang}/blog`; index pN `/{lang}/blog?pg=N` (parseInt; invalid → root); search pages use the same canonical as without q; category `/page/N` → itself (HTTP: /vi/blog/kien-thuc/page/2 canonical /vi/blog/kien-thuc/page/2); `?pg` on category/author pages is ignored (page 1, canonical = root); `?thi-truong` → canonical = unfiltered root. Author `/page/N` canonical not probed (assume itself, verify). hreflang on index p1: en, vi, ko, id, hi, ur, bn, x-default=/en/blog; on index pN: en=/en/blog, vi=/vi/blog?pg=N, ko=/ko/blog, x-default; on categories vi/en/ko/id + x-default with the translated category slug (kien-thuc ↔ knowledge); on authors vi/en/ko + x-default. No rel=prev/next. robots `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1`; 404s `noindex`.
   - Evidence: `SL`, `SC`, `file:ev/live-listing/`, `file:ev/http-probes.txt`

### C. Article template

16. **[ ] Article header: breadcrumb, title, byline, dates, reading time, compact rating** — `blog.post.header`
   `header#bc-post-top`: breadcrumb "Trang Chủ › {Category}" (category links to `/{lang}/blog/{cat}`), H1 title, author block (avatar + name linking to `/{lang}/author/{slug}`; posts by the editorial account show "Ban Biên Tập Backcom.io" plus "Người Duyệt: Jack Lambo" linking to `/vi/author/jack`), meta line "Đăng {dd/mm/yyyy} · Cập nhật {dd/mm/yyyy} · {N} phút đọc" (EN "Published … · Updated … · {N} min read"; "Cập nhật" only when updated ≠ published). If the post has a rating record, a compact BlogRating is shown (desktop `hidden sm:flex` size 16; mobile `sm:hidden` size 20) followed by a share button. Then a "TÓM TẮT"/"SUMMARY" box with the description, and the cover `<figure data-bc-zoom>` (zoomable).
   - Evidence: `AI`, `SM`, `file:ev/live-articles/strings-vi-gdp.json`, `file:ev/live-articles/strings-en-exness-review.json`
   - Test vectors: `rating.display`

17. **[ ] Desktop TOC aside (≥1025px) with read %, progress bar and back-to-top** — `blog.post.toc-desktop`
   Left aside (228px, visible from 1025px): "MỤC LỤC"/"TABLE OF CONTENTS" + live percentage `[data-read-pct]`, a 3px progress track with `[data-read-fill]` (transform scaleX), ordered list of H2 sections `li.bc-toc-sec > a.bc-toc-h[data-tocl]` with nested `ol.bc-toc-sub` for H3 children, and a link "Lên đầu bài"/"Back to top" → `#bc-post-top`. CSS: `.bc-toc-sec:not(:has(.is-on))>.bc-toc-sub{display:none}`; `.bc-toc-sec:has(.is-on)>.bc-toc-h{color:ink;background:accent-soft;box-shadow:inset 2px 0 0 accent;font-weight:600}`. Link text is the heading text with CSS `capitalize`; words matching /^[a-z]+[A-Z]/ are wrapped in `span.normal-case`.
   - Evidence: `AI`, `LA1`, `file:src/1lx-8m-cmp77l.pretty.js:539-565`, `file:docs/research/T5b-blog/src/css-blog.txt (T5b CSS extraction)`

18. **[ ] TOC scroll-spy (IntersectionObserver, band 15%-30% from top)** — `blog.post.toc-spy`
   TocSpy: collect `a[data-tocl]`, map `decodeURIComponent(a.hash.slice(1))` → element by id; observe them with `new IntersectionObserver(cb, {rootMargin: "-15% 0px -70% 0px"})`. For every entry with `isIntersecting`: remove `is-on` from all TOC links, add `is-on` to the link of that heading, and `window.dispatchEvent(new CustomEvent("bc:toc", {detail:{id}}))`. Nothing happens when no heading is inside the band, so the active item is the LAST heading that entered the band (programmatic jumps that skip a heading keep the previous one). If IntersectionObserver is missing or there are no targets, nothing is highlighted. Measured: at 1440 scrollY 7760 → active `#chi_phi_giao_dich_an_vao_expectancy_nhu_the_nao` and mobile bar "Mục Lục · 6/10".
   - Evidence: `SM`, `LA1`, `file:src/1lx-8m-cmp77l.pretty.js:877-896`, `file:ev/scrolltest-1440.json + scrolltest-390.json`
   - Test vectors: `toc.spy`

19. **[ ] Reading progress formula, top bar, % and minutes left** — `blog.post.reading-progress`
   ReadingProgress(targetId="bc-article"): on load, scroll (passive) and resize (passive), throttled with requestAnimationFrame: `r = article.getBoundingClientRect(); L = r.height − 0.6·innerHeight; c = L<=0 ? 1 : clamp(−r.top / L, 0, 1); pct = Math.round(100·c)`; if pct unchanged since last run, skip. Then set `transform: scaleX(c)` on the fixed top bar (`fixed inset-x-0 top-0 z-[60] h-[3px]`, gradient brand-lime → brand-mint, origin-left) and every `[data-read-fill]`; text of every `[data-read-pct]` = `${pct}%`; every `[data-read-left]` = template `data-tpl` with `{n}` = `max(1, ceil(readMinutes·(1−c)))`. Templates: VI "còn khoảng {n} phút", EN "about {n} min left", label "Đã đọc"/"Read". Initial SSR text = template with n=readMinutes and bars at scaleX(0).
   - Evidence: `SM`, `AI`, `file:src/1lx-8m-cmp77l.pretty.js:793-833`, `file:ev/scrolltest-1440.json + scrolltest-390.json`
   - Test vectors: `reading.progress`

20. **[ ] Mobile/tablet TOC bar + bottom sheet (<1025px)** — `blog.post.toc-mobile`
   BlogTocBar (hidden ≥1025px): sticky nav (`top-[4.75rem]`, `sm:top-20`, z-30, aria-label "Mục lục"/"Table of contents") containing a full-width button `aria-haspopup="dialog"` showing an icon, "{title} · {i}/{N}" (i = index of the top-level section that contains the current `bc:toc` id, default 1) and the current section title (truncate), plus a 2px `[data-read-fill]` bar. Click → `dialog.showModal()` of a bottom sheet (`max-h-[78dvh]`, rounded top 22px, aria-labelledby `bc-toc-sheet-title`): title, "Đã đọc {pct} · còn khoảng {n} phút", close button (aria-label "Đóng"), fill bar, numbered list of sections; the active section is highlighted (`bg-accent-soft font-semibold`, number in accent) and only its H3 children are expanded. Clicking any link or the close button or the backdrop (`e.target === dialog`) closes the sheet; the link then performs normal hash navigation. REA scenario: open → `dialog[open]` visible → link #3 → URL `#bao_cao_gdp_my_ai_cong_bo_khi_nao`, sheet hidden.
   - Evidence: `SM`, `LA2`, `file:src/1lx-8m-cmp77l.pretty.js:553-652`

21. **[ ] Heading anchor ids and TOC data** — `blog.post.headings`
   Each H2/H3 in `.bct-article` wraps its text in `<span id="{slug}">`; slug = lowercase ASCII-folded words joined by `_` with punctuation removed (e.g. "Công Thức Expectancy Từ Tỷ Lệ Thắng Và Risk Reward" → `cong_thuc_expectancy_tu_ty_le_thang_va_risk_reward`; "R-Multiple" keeps the hyphen: `expectancy_theo_r-multiple_vi_sao_tinh_bang_r_de_so_sanh_hon`). The ids come from the source HTML (post JSON `toc`) — do not regenerate them.
   - Evidence: `AI`, `file:ev/live-articles/`, `file:docs/research/T5a-content-scraper/cache/`

22. **[ ] FAQ accordion = exclusive native <details name="bcbf">** — `blog.post.faq`
   Markup `<div class="bcbf"><details class="bcbf-i" name="bcbf" open><summary><h3><span id=…>Q</span></h3></summary><div class="bcbf-a"><p>A</p></div></details>…</div>`. The first item is `open` in the HTML; the shared `name` makes the browser close the others when one opens (REA scenario: open #2 → #2[open] and #1 not open). No JS. Present in 534/589 scanned articles. CSS: open item title in accent; "+"/"−" 28px round icon built from two linear-gradients; hover background surface-2. The FAQ is also emitted as `FAQPage` JSON-LD.
   - Evidence: `SM`, `LA3`, `file:ev/static-block-scan.json`, `file:docs/research/T5b-blog/src/css-blog.txt (T5b CSS extraction)`

23. **[ ] Tables wrapped in .bct-tw with mobile swipe hint** — `blog.post.tables`
   `<div class="bct-tw"><table class="bct-t2">…</table></div>` (510/589 articles; legacy posts also use `figure.wp-block-table`). Wrapper: 1px hairline border, radius 14px, header row surface-2, zebra rows, first column ink/500. ≤640px: cells min-width 8.5rem; when the table has ≥3 columns the table scrolls horizontally and `::after` shows "Vuốt ngang để xem đủ bảng →" (vi) / "Swipe to see the full table →" (en) below it.
   - Evidence: `file:ev/static-block-scan.json`, `file:docs/research/T5b-blog/src/css-blog.txt (T5b CSS extraction)`

24. **[ ] Image lightbox (BlogImageZoom)** — `blog.post.image-zoom`
   A native click listener on `#bc-article` (REA: 1lx-8m-cmp77l.js:5483). Zoomable image = inside `[data-bc-blog-body] .bct-article` or `[data-bc-zoom]`, not inside a link unless the link href ends in .jpg/.jpeg/.png/.webp/.gif/.avif, and rendered width ≥ 160px; zoomable images get `cursor: zoom-in` (also re-applied on window load). Ignore clicks with modifier keys / non-primary button / defaultPrevented. Click → `preventDefault`, gallery = all zoomable images, `dialog.showModal()`, `document.documentElement.style.overflow="hidden"`. Dialog shows counter "{i} / {N}" only when N>1, close button, prev/next buttons (≥640px only, aria "Ảnh trước"/"Ảnh sau"), caption = figcaption text or alt. Hi-res source: linked image href, else the largest `w` candidate of the webp `<source srcset>`, else img srcset, else currentSrc; it is preloaded and swapped in. Keys ArrowLeft/ArrowRight wrap around; touch swipe when |dx|>60 and |dx|>1.5·|dy|; click on backdrop/`[data-bc-zoom-bg]` closes; Escape closes (native dialog). Clicking the image toggles a zoomed state with width = min(max(2·w, naturalWidth), 3·w) scrolled to keep the clicked point centred. Close restores overflow. Measured on /vi/gdp…: 5 zoomable of 16 images, counter "2 / 5" → ArrowRight "3 / 5", zoom width 2621.15px.
   - Evidence: `LA7`, `file:src/1lx-8m-cmp77l.pretty.js:75-193`, `file:ev/live-articles/`
   - Test vectors: `zoom.width`, `zoom.swipe`

25. **[ ] Feedback section: rating + share pill + copy link** — `blog.post.feedback-share`
   `section#bc-feedback` (aria-label "Bài viết có hữu ích không?"/"Was this article helpful?"): text, BlogRating (size 22, `showNone:false`) when the post has a rating record, "Chia sẻ"/"Share" and BlogSharePill: Facebook `https://www.facebook.com/sharer/sharer.php?u={enc(url)}`, Telegram `https://t.me/share/url?url={enc(url)}&text={enc(title)}`, X `https://twitter.com/intent/tweet?url={enc(url)}&text={enc(title)}` (all target=_blank rel=noopener), divider, copy button (aria "Sao chép link"/"Copy link"). Copy uses navigator.clipboard.writeText, falling back to a hidden textarea + `document.execCommand("copy")`; on success the icon becomes a check, the button turns accent and a `role=status` sr-only text says "Đã sao chép" for COPIED_MS = 1600 ms. The header BlogShareButton uses `navigator.share({title,url})` when available, else the same copy flow. url = absolute canonical URL.
   - Evidence: `SD`, `LA4`, `file:src/1lx-8m-cmp77l.pretty.js:438-535`, `file:src/1lx-8m-cmp77l.pretty.js:1040-1058`
   - Test vectors: `share.urls`, `copy.feedback`

26. **[ ] About-the-author box (and reviewer)** — `blog.post.author-box`
   `aside[aria-label="Về Tác Giả"]`: "VỀ TÁC GIẢ", avatar 64px, name, role ("CPO Tại Backcom.io"), bio with computed post count and top 3 categories ("đã viết 118 bài trên blog, chủ yếu về Đánh Giá Sàn, Kiến Thức Cơ Bản và Trade Quỹ"), link "Xem Tất Cả Bài Viết →" to the author page. For editorial-account posts a second block shows the reviewer (Jack Lambo, avatar 40px, bio).
   - Evidence: `AI`, `file:ev/live-articles/strings-vi-gdp.json`

27. **[ ] Risk disclaimer with "Xem thêm / Thu gọn" toggle** — `blog.post.disclaimer`
   Aside: warning icon, "TUYÊN BỐ MIỄN TRỪ TRÁCH NHIỆM", link "Đọc đầy đủ →" `/vi/risk-disclaimer` (EN /en/… , "Read more" summary), a `<details>` whose summary shows "Xem thêm" when closed and "Thu gọn" when open, and the disclaimer paragraph (clamped while closed). Native details, no JS.
   - Evidence: `AI`, `file:ev/live-articles/strings-vi-gdp.json`

28. **[ ] Community CTA block at the end of the article** — `blog.post.community`
   Section "Tham Gia Cộng Đồng Backcom.io": text, buttons "Forex Channel" → `https://t.me/+E1NRq9da-H5hYzA1`, "Crypto Channel" → `https://t.me/+mzGAQIpykOtjYmJl`, "Theo dõi chúng tôi:" Facebook, X, TikTok, YouTube icons, mascot picture (220px, not zoomable). Mobile (<1280px) also shows the "Backcom App" card after it (`a.bc-cta`).
   - Evidence: `AI`, `file:ev/live-articles/strings-vi-gdp.json`

29. **[ ] Related posts (3 cards) + "Xem tất cả"** — `blog.post.related`
   Section after the article: `h2#bc-related-title` "Bài Viết Liên Quan"/"Related Posts", link "Xem tất cả"/"View all" → `/{lang}/blog`, then 3 cards (picture, "{Category} · {dd/mm/yyyy}", title, excerpt, arrow). Selection: use the post JSON `related` list (it is server-chosen and not derivable for legacy posts: e.g. /vi/gdp-… shows 2 Trade Quỹ + 1 Bot posts). For posts whose JSON has no `related`, the observed pattern is the 3 newest posts of the same primary category excluding the current one (e.g. /en/average-entry-price-crypto-futures-formula → okx-funding-rate-schedule-formula, sideways-market-forex-spot-range-trade, how-to-calculate-roe-futures-crypto); 69% of all scanned related cards share the post category. Exact server rule for legacy posts is not recoverable from the client.
   - Evidence: `AI`, `file:ev/static-related.json`
   - Test vectors: `related.rule`

30. **[ ] Right sidebar (≥1280px): app card, broker ratings, sticky ad** — `blog.post.sidebar`
   Visible from 1280px (260px wide): card "BACKCOM APP / Theo Dõi Hoàn Phí Mỗi Ngày" with "Mở Backcom App" (`data-track-id="blog_post_app"`), section "Sàn Forex Uy Tín" (Exness ★4.8/5, HFM ★4.5 …, 4 items), then the ad label + Exness ad banner (trackId `blog_post_ad`, utm_medium `blog_post_ad`) in a sticky container.
   - Evidence: `AI`, `file:ev/live-articles/`

31. **[ ] Structured data per article** — `blog.post.jsonld`
   Two JSON-LD scripts: `@graph` with Organization, WebSite, ImageObject, BreadcrumbList, WebPage, Organization/Person (author, reviewer), BlogPosting, and FAQPage when the post has FAQs. hreflang alternates list vi, en, ko, id + x-default (= EN URL).
   - Evidence: `AI`, `file:ev/live-articles/vi_expectancy… (see live-articles/*.json "ld")`

32. **[ ] Legacy kk-star-ratings markup stays hidden** — `blog.post.legacy-kk`
   292 legacy posts contain a `div.kk-star-ratings` block (with `data-payload` score/count) at the top of the body; it is present in the DOM but not visible (kkVisible = 0 in all probes). Keep it hidden or drop it; use its score/count only as the initial rating data.
   - Evidence: `file:ev/static-block-scan.json`, `file:ev/live-articles/`

### D. Post rating

33. **[ ] Rating widgets render only for posts with a rating record** — `blog.rating.render-condition`
   BlogRating appears (3 instances: header desktop size 16 compact, header mobile size 20 compact, feedback size 22 `showNone:false`) only when the server passes `score`/`count` for the post; in all 16 probed articles this was exactly the set of legacy posts with kk-star data (score/count equal to the kk payload, e.g. /vi/gdp… score 4.7 count 3, /vi/backcom-1-lot-btc-exness 5.0 / 1). Posts without it render the feedback text without stars and make no rating request (HAR: no /api/post-rating for /vi/expectancy…).
   - Evidence: `H`, `SM`, `SK`, `file:ev/live-articles/`

34. **[ ] Live votes fetched once per path and merged with the server score** — `blog.rating.fetch`
   On mount: read `localStorage["bc_rate_" + path]` (own vote, number, default 0). Fetch `GET /api/post-rating?path={encodeURIComponent(path)}` with `cache:"no-store"` — memoised per path in a module Map so the three widgets cause ONE request (HAR/scenarios: exactly one GET per rated page). Response `{success, data:{count,sum}}`; data accepted only if both are finite and ≥0. Display: `count = serverCount + live.count`, `sum = serverScore·serverCount + live.sum`, `avg = count>0 ? sum/count : 0`; text "<b>{avg.toFixed(1)}</b>/5 · {count} lượt|votes", or "Chưa có đánh giá"/"No ratings yet" when count=0 and showNone. Lit stars = own vote, else (compact only) Math.round(avg).
   - Evidence: `SM`, `SK`, `H`, `C`, `J`, `file:src/1lx-8m-cmp77l.pretty.js:342-437`, `file:ev/http-probes.txt`
   - Test vectors: `rating.display`

35. **[ ] Voting: localStorage + POST /api/post-rating + cross-widget sync** — `blog.rating.vote`
   onChange(stars): set own vote; `localStorage["bc_rate_"+path] = String(stars)` (removeItem when 0); dispatch `window` CustomEvent "bc-rate" `{detail:{key, v}}`; get or create voter id `localStorage.bc_voter` (must match `/^[A-Za-z0-9_-]{16,64}$/`, else new = 16 random bytes as 32 hex chars via crypto.getRandomValues); if a voter id exists POST `/api/post-rating` `Content-Type: application/json` body `{"path":path,"stars":stars,"voter":voter}`; a valid `{data:{count,sum}}` reply replaces the memoised GET result and is broadcast with "bc-rate" `{key,v,live}`. Other widgets listen to "bc-rate" (same key) and to the `storage` event (cross-tab). allowClear is true only once the user has voted (clicking the same star again sends 0). NOT exercised live (would write a real vote) — static evidence only.
   - Evidence: `J`, `C`, `file:src/1lx-8m-cmp77l.pretty.js:359-437`
   - Test vectors: `rating.vote`

36. **[ ] Star widget interaction details (PeekRating)** — `blog.rating.widget`
   radiogroup (aria-label "Đánh giá bài viết"/"Rate this post") of 5 radio buttons, aria-label "{i} of 5, {label}" with labels Tệ, Chưa tốt, Ổn, Hay, Rất hay / Poor, Fair, Good, Great, Excellent; roving tabindex. Colours: active #f5b400, idle `color-mix(in srgb, var(--color-ink) 22%, transparent)`, tip surface-3/ink. Hover (mouse) lifts stars ≤ hovered by `translateY(-lift)` (lift 4px, compact 3px) and scales the hovered one 1.15, shows a tooltip with the label centred over the star; pointer press/drag selects by x-position; release commits (same value + allowClear → 0). Keys: ArrowRight/Up +1, ArrowLeft/Down −1 (min 1 unless clear allowed), Home 1, End 5, Backspace/Delete 0 (if allowClear), Space/Enter = focused star. Commit pops the star: WAAPI scale 1→1.3 (offset .35)→1, 300ms, easing cubic-bezier(0.23, 1, 0.32, 1); skipped under prefers-reduced-motion. Hover state resets on window blur / document hidden. CSS vars --pr-size, --pr-gap=round(.22·size), --pr-room, --pr-rise=320ms.
   - Evidence: `LA8`, `LA9`, `file:src/1lx-8m-cmp77l.pretty.js:194-341`

37. **[ ] post-rating API contract and CORS result** — `blog.api.post-rating-cors`
   GET `/api/post-rating?path=/vi/{slug}` → 200 `{"success":true,"data":{"count":0,"sum":0}}`, `Content-Type: application/json`, `cache-control: no-store`. Any path that is not a root-relative path (missing, "abc", "/", contains "?") → 400 `{"success":false,"message":"badPath","data":null}`. Unknown but well-formed paths → 200 zero counts. OPTIONS → 204 `allow: GET, HEAD, OPTIONS, POST`. No `Access-Control-Allow-Origin` on any response → the rebuild (different origin) cannot call backcom.io; it must serve the same contract itself (or render ratings read-only from data).
   - Evidence: `H`, `C`, `file:ev/http-probes.txt`
   - Test vectors: `api.post-rating`

### E. Embedded blocks

38. **[ ] Inventory of embedded block types in article bodies** — `blog.embed.inventory`
   Static scan of all 589 cached article bodies (`[data-bc-blog-body]` up to `#bc-feedback`) + live probe of 16 articles (VI/EN, 15 categories). Block types: paragraphs/lists/headings (`wp-block-*` on legacy posts); `figure` images (586) + cover `[data-bc-zoom]`; `.bct-tw` tables (510); `blockquote` formula/quote boxes (478; `wp-block-quote` 179); `.bcbf` FAQ (534); `p.backcom-note-block` note paragraphs; broker carousel `aside[data-bc-tcx]` (589, every post); broker CTA card `[data-bc-blog="cta"]` (35 posts; 1 per post, 2 in /vi/so-sanh-san-exness-va-xm, 6 in /vi/san-forex-spread-thap-chi-phi-giao-dich and /en/top-low-spread-forex-brokers-optimize-trading-costs); broker checker/calculator `[data-bc-blog="checker"]` (22: functional on the 11 VI posts, locked on the 11 EN posts); YouTube embed `figure.wp-block-embed-youtube` iframe youtube-nocookie (30); Elementor legacy widgets (9 posts: heading, text-editor, image, divider, countdown, button; 8 shortcode); `wp-block-buttons` button link (3); `wp-block-separator` hr (8); hidden legacy `kk-star-ratings` (292). The body element carries flags `data-bc-blog-body="1" data-bc-blog-cta="{count}" data-bc-blog-checker="0|1" data-bc-blog-tcx="1"`.
   - Evidence: `A`, `AI`, `file:ev/static-block-scan.json`, `file:ev/live-articles/`
   - Test vectors: `embeds.inventory`

39. **[ ] Broker carousel "Top sàn Forex uy tín 2026" (data-bc-tcx)** — `blog.embed.tcx`
   `aside[data-bc-tcx="1"][data-bc-tcx-cards="8"][aria-label="Top sàn Forex uy tín 2026"|"Top Trusted Forex Brokers 2026"]` at the end of the body: header "★ Đề xuất"/"★ Recommended" + title, prev/next buttons (aria "Trước"/"Sau", hidden ≤520px), track `[data-track]` of 8 cards `a[data-tcx-card]` (target=_blank rel="sponsored nofollow noopener"): logo 48px (webp + fallback), name, "Điểm đánh giá {rate}", cashback text ("100% hoa hồng IB", XM "90% hoa hồng IB", IC Markets "Hoàn phí $4 / lot"), "Đăng ký (mở tab mới)". Data (name, href, rate): Exness go.backcom.io/exness 4.9; XM go.backcom.io/xm 4.8 (90%); HFM go.backcom.io/hfm 4.7; Vantage go.backcom.io/vantage 4.6; IC Markets https://ic.com/?camp=95095 4.6 (moiLot); VTMarkets https://vtm.pro/la5-com/vi/0kpZyuRX 4.5; ECMarkets go.backcom.io/ecmarkets 4.4; Ultima https://ultgo.com/la-com/ENGLISH/BX0KiiF3 4.4; list filtered by isRetiredName (retired set currently empty). Button click: `track.scrollBy({left: dir · 2 · (cardWidth + 11), behavior: reduced-motion ? "auto" : "smooth"})`, cardWidth = first card offsetWidth (fallback 158).
   - Evidence: `SD`, `SK`, `LA5`, `file:src/1lx-8m-cmp77l.pretty.js:833-876`
   - Test vectors: `tcx.scroll`

40. **[ ] Broker CTA card with promo code copy and daily countdown** — `blog.embed.cta`
   `div[data-bc-blog="cta"][data-broker]`: logo 72px, line HTML (e.g. "Open an <b>Exness</b> account through Backcom.io and get up to <b>100% of the IB commission</b> back on every eligible lot."), "Code:" + dashed code button (`backcomio`, title "Copy code & open registration"): click copies the code (copyText) AND, if `copyUrl` is set, `window.open(copyUrl,"_blank","noopener")`; copied state (solid lime, check icon, "Copied"/"Đã sao chép"/"복사됨" chosen by `document.documentElement.lang`) for 1600ms; sr-only live region. A `role="timer"` row D/H/M/S counts down to the next LOCAL midnight (`setHours(24,0,0,0)`), updated every 1000ms, two-digit padded (aria-label "Time left on today's offer"). Full-width gradient button (brand-mint → brand-lime) with `buttonLabel` → broker register URL, rel="nofollow noopener sponsored", sr-only "(mở tab mới)".
   - Evidence: `A`, `file:src/1lx-8m-cmp77l.pretty.js:653-757`, `file:ev/static-block-scan.json`
   - Test vectors: `cta.countdown`, `copy.feedback`

41. **[ ] Embedded broker checker/calculator: functional on VI posts, LOCKED on EN posts** — `blog.embed.checker`
   `div[data-bc-blog="checker"][data-broker="exness|xm|vantage"]` (22 posts: 11 VI, 11 EN) with anchor spans (`#exness_rebates_calculator`, `#check_backcomio_link`, `#check_partner_email`, `#trade_order_report`) renders the same checker component as the tools pages (chunk `1lyj9-zvj8xkp.js` for Exness, `2e4iq69amhffm.js` for XM/Vantage) with a `locked` prop taken from the post data. EN posts: `locked:true` → the UI is wrapped in `[data-checker-locked] > [inert]` under the notice "Track Your Exness Rebates In The Backcom App — The lookup tool on the website is now locked. Log in to the Backcom App and link your Exness account to track your rebates every day." (bullets Daily rebates / Wallet & withdrawals / All your accounts; buttons "Open Backcom App" / "Log In"; footnote "Completely free, no hidden fees.") and NO API request is made (scenario SK + HAR). VI posts (e.g. /vi/phi-giao-dich-exness, /vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi): `locked:false` → working tabs "Máy Tính" / "Check Backcom" / "Check Email" / "Báo Cáo" plus header "× Backcom.io · Live API". Exness logic (verbatim from the chunk): on mount `GET /api/checkers/exness/symbols` (groups[].symbols[] replace the default instruments ["XAUUSD","EURUSD","GBPUSD","BTCUSD","USOIL"]; first symbol becomes selected). Account types ["Standard","Standard Cent","Pro","Zero","Raw Spread"], default Standard, lots default "1". Calculate: `lots = parseFloat(input) || 0`; lots <= 0 → warning "Nhập số lô hợp lệ."; `GET /api/checkers/exness/calc?type={type}&symbol={symbol}` (cache no-store) → `multipliers` object over tiers k = ["common","common advanced","bronze","silver","gold"] and j = "brilliant". rate = multipliers.brilliant (missing → message "Chưa lấy được bậc đối tác của Backcom.io cho lựa chọn này. Vui lòng thử lại sau."); others = the k values present; otherMin = min(others) or rate; otherMax = max(others) or rate; total = rate·lots; otherMinTotal = otherMin·lots; otherMaxTotal = otherMax·lots; gain = (rate − otherMin)·lots; pct = otherMin > 0 ? Math.round((rate/otherMin − 1)·100) : 0. Only the latest request may update the UI (request counter). Check Backcom: account must match `/^\d{6,}$/` (else "Nhập số tài khoản hợp lệ (chỉ chữ số)."), `GET /api/checkers/exness/backcom?account=…` → `linked`; if linked, parallel `GET /api/checkers/exness/rewards?…` and `/rewards-daily?…`. Check Email: `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` and length ≤ 254 (else "Nhập email hợp lệ."), `POST /api/checkers/exness/email` JSON `{email}` → `{affiliation, accounts[]}`. Report: dates must match `/^\d{4}-\d{2}-\d{2}$/`, from ≤ to, range ≤ 30 days; presets yest / 7d / tweek / lweek / 30d (default 30d ending today); `GET /api/checkers/exness/transactions?account&from&to`; CSV download. Error code → message key: notConfigured → errNotConfigured "Checker chưa được cấu hình.", badInput → err, tooMany → errTooMany, unreachable → errConn, badResponse → errBadResponse, upstreamError → err, anything else → err "Có lỗi xảy ra, thử lại sau.". LIVE STATE 2026-12-01: every probed `/api/checkers/exness/*` GET (symbols, calc) returns HTTP 503 `{"error":"notConfigured"}` without CORS headers, so on the source the VI calculator currently ends in "Checker chưa được cấu hình.". Account/email/report lookups were not exercised (they query real accounts). The full checker belongs to the tools area; the blog obligation is to embed it with the per-post `locked` flag and the same anchors.
   - Evidence: `SK`, `H`, `L`, `A`, `file:ev/static-block-scan.json`, `file:ev/checker-vi-phi-giao-dich-exness.html`, `file:src/1lyj9-zvj8xkp.pretty.js`, `file:ev/http-probes.txt`
   - Test vectors: `checker.calc`, `checker.lock`

42. **[ ] Legacy Elementor evergreen countdown** — `blog.embed.elementor-countdown`
   BlogElementorRuntime: for each `.elementor-countdown-wrapper` inside `[data-bc-blog-body]`: id = closest `.elementor-element[data-id]` data-id; interval = `data-evergreen-interval` seconds; due = `data-date`·1000. If interval>0: reuse `localStorage["{id}-evergreen_due_date"]` when `localStorage["{id}-evergreen_interval"] === String(interval)` and due>0, otherwise due = now + interval·1000 and store both keys (on storage error just use now+interval). Every 1000ms write `.elementor-countdown-days|hours|minutes|seconds` = two-digit floor values of max(0, floor((due−now)/1000)). Seen in 9 posts (e.g. data-id e217602, interval 165540 s → first render 01 21 59 00).
   - Evidence: `file:src/1lx-8m-cmp77l.pretty.js:1009-1039`, `file:ev/static-block-scan.json`
   - Test vectors: `elementor.countdown`

43. **[ ] YouTube embeds** — `blog.embed.youtube`
   `figure.wp-block-embed.wp-block-embed-youtube` with an iframe `https://www.youtube-nocookie.com/embed/{id}?feature=oembed` (30 posts, e.g. /vi/backcom-1-lot-btc-exness). Keep responsive 16:9 wrapper.
   - Evidence: `file:ev/static-block-scan.json`, `file:ev/live-articles/vi_backcom-1-lot-btc-exness.json`

44. **[ ] Legacy button blocks and note paragraphs** — `blog.embed.wp-buttons`
   `.wp-block-buttons > .wp-block-button > a` (e.g. "Tìm Hiểu Thêm Tại Đây" → https://backcom.io/vi/broker) in 3 posts; `p.backcom-note-block` highlighted notes; `.backcom-table .bct-tw` variant without border.
   - Evidence: `file:ev/static-block-scan.json`, `file:docs/research/T5b-blog/src/css-blog.txt (T5b CSS extraction)`

### F. Ads & tracking

45. **[ ] Exness ad banner with random A/B/C/D creative** — `blog.ad.banner`
   ExnessAdBanner(locale, logo, href, rel, trackId): variant index chosen once per page load = `Math.floor(Math.random()*4)` over ["a","b","c","d"] (client-only; SSR renders a `<noscript>` image of variant a). Image `/ads/exness/{v}-{vi|en}.webp` (600×900, aspect 2/3, alt "Exness: hoàn 40% spread qua Backcom.io" / "Exness: get 40% of your spread back via Backcom.io"), header Backcom logo × Exness logo. href gets `&utm_content=ad-{v}` only when it already contains `utm_medium=`; `data-track="cta_click"`, `data-track-id="{trackId}_{v}"`. Observed: listing `blog_archive_ad_c` / `_a`, article `blog_post_ad_a` → `https://go.backcom.io/exness?utm_source=web-vi&utm_medium=blog_post_ad&utm_campaign=broker-exness&utm_content=ad-a`.
   - Evidence: `L`, `LL6`, `file:src/1lx-8m-cmp77l.pretty.js:758-792`, `file:ev/live-listing/`
   - Test vectors: `ad.variant`

46. **[ ] Ad label with "About this ad" tooltip** — `blog.ad.label`
   AdLabel: "QUẢNG CÁO"/"ADVERTISEMENT" + info button (aria "Thông tin về quảng cáo"/"About this ad", aria-expanded). Tooltip (role=tooltip, data-nosnippet) title "Lưu ý trước khi bấm"/"Before you click" and body (verbatim in source: "Đây là quảng cáo của sàn đối tác. Backcom.io là đối tác giới thiệu (IB): …"). Open rules: mouse click → open; touch/pen click → toggle; mouseenter (non-touch) → open; focus-visible → open; blur, mouseleave of the label row, Escape, or pointerdown outside → close.
   - Evidence: `LL7`, `LA6`, `SK`, `file:src/1lx-8m-cmp77l.pretty.js:1-65`

47. **[ ] Tracking attributes and UTM links** — `blog.track.attributes`
   Keep `data-track="cta_click"` + ids: blog_app, blog_archive_ad_{v}, blog_post_app, blog_post_ad_{v}, review_myfxbook_footer, review_trustpilot_footer, footer. Broker links in the "Sàn Forex Uy Tín" list use `utm_source=web-{lang}&utm_medium=blog_post_brokers&utm_campaign=broker-{slug}`.
   - Evidence: `L`, `A`, `file:ev/live-articles/`, `file:ev/live-listing/`

### G. Responsive & motion

48. **[ ] Article breakpoints** — `blog.resp.breakpoints`
   Measured (vi/gdp…): 390/768/1024px → mobile TOC bar visible, left TOC hidden, right sidebar hidden; 1025px → left TOC aside (228px) visible, mobile bar hidden; ≥1280px → right sidebar (260px) visible, article column 664px. Carousel buttons hidden ≤520px. Header rating desktop variant from 640px (sm). No horizontal scroll at 390 (docW = 390).
   - Evidence: `SM`, `SD`, `file:ev/live-articles/`
   - Test vectors: `responsive.article`

49. **[ ] Listing breakpoints** — `blog.resp.listing`
   390px: single column; sidebar (`bcb-side`) stacks under content (358px wide); category nav wraps (no horizontal scroller); no horizontal page scroll. 1440px: sidebar 300px sticky (`lg:top-24`).
   - Evidence: `SL`, `file:ev/live-listing/`

50. **[ ] Reduced-motion handling** — `blog.motion.reduced`
   prefers-reduced-motion: carousel scroll uses behavior "auto"; rating pop animation skipped; FAQ transitions none; zoom image transition none (`motion-reduce:transition-none`).
   - Evidence: `file:src/1lx-8m-cmp77l.pretty.js`, `file:docs/research/T5b-blog/src/css-blog.txt (T5b CSS extraction)`

### H. Global (not blog-owned)

51. **[ ] Every page fetches /cdn-cgi/trace (layout script)** — `blog.global.cdn-trace`
   Observed on every blog page in the HAR; it comes from the shared layout (T0), not from blog components. Listed so the blog rebuild does not duplicate it.
   - Evidence: `H`

## Sampled articles (embedded-block enumeration)
Live-probed (`ev/live-articles/`): vi/expectancy-la-gi-trong-trading-cong-thuc (kiến thức), vi/atr-la-gi-cach-tinh-average-true-range (PTKT),
vi/gdp-la-gi-gdp-my-anh-huong-thi-truong (PTCB), vi/nhoi-lenh-la-gi-duong-am (chiến lược), vi/bot-grid-la-gi-cach-cai-bot-luoi (bot),
vi/san-forex-spread-thap-chi-phi-giao-dich (6 CTA + wp-buttons), vi/so-sanh-san-exness-va-xm (2 CTA), vi/backcom-1-lot-btc-exness (YouTube, CTA),
vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi (checker, Elementor countdown, YouTube), vi/hoan-phi-ic-markets-muc-hoan-moi-lot (hoàn phí),
vi/scaling-plan-la-gi-tang-von-quy (trade quỹ), vi/slippage-crypto-la-gi-cach-giam (crypto), vi/may-tinh-hoan-phi-forex-tinh-tien-hoan-moi-lot,
en/exness-review (CTA, review), en/exness-trading-fees (locked checker), en/access-broker-sites-with-1-1-1-1-app (guide, legacy kk),
en/ftmo-review-rules-fees-payouts (prop trading). Static scan: all 589 cached articles (`ev/static-block-scan.json`).
Note: no article contains a live, working calculator — the only calculator/checker embed is the locked `[data-bc-blog="checker"]` shell.

## REA commands used
analyze-web-bundle, inspect-web-page (+ --include-script-sources), export-web-scripts, inspect-web-event-listeners (16 selectors),
capture-browser-scenario (listing, category, article mobile, article desktop, checker article), inspect-web-network-capture (HAR),
analyze-javascript-application, compare-static-and-observed-endpoints, evidence-export, build-reconstruction-obligation-ledger,
list-browser-targets. `recover-javascript-sources` is unavailable on this Windows host (needs a Linux Wakaru binary), so the chunk was
pretty-printed with `devtools/rea-blog-fmt.cjs` instead; `trace-javascript-semantics` was not needed once the readable chunk existed.

## Known gaps
- POST /api/post-rating was not exercised (would record a real vote); contract is from static code only.
- Search index cutoff (posts after 2026-10-02 not searchable) is a source artefact; the exact server ranking beyond "title matches first, date desc" is inferred.
- Author pagination partition (12/page with an irregular last page; backcom/jack unpaginated) cannot be derived from a formula; it is recorded as data.
- Related posts for legacy posts are server-chosen; use post JSON `related`.
- REA `capture-browser-scenario` mouse clicks timed out on this site (keyboard activation used instead); image zoom was verified with a Playwright probe over CDP (LA7 + `ev/live-articles`), not inside a REA scenario.
- Rendering of the Elementor countdown inside live DOM was not confirmed (present in RSC payload of 9 legacy posts).

## REA ledger result
`build-reconstruction-obligation-ledger` evidence id: `ev_f790ff6dcd0267af008a45c0e059d9d6856bcab111fca2e467d03cb1cd3e49c6`, ledger `rol_99ccfb2f82b776b5c86dc10369294b676309ac8d7cd1b279961a44e94c4b8fcb`, status `unknown`, coverage `partial`.
Summary: total 56, required 56, verified 0; by status unowned 49, out-of-scope 1, unknown 6.
"unowned" is expected (no rebuilt module is bound yet: `manifest.bindings` is empty); "unknown" marks the 6 obligations backed only by static scan files, not by a REA record.
REA also generated 5 obligations directly from the static application graph of the blog chunk (`J`); each maps onto the reviewed list above:
- `obl_2a105a21c154b3c504ada712e83e1ddd86f2df634e52f957b09f909f0d158217` — network endpoint (endpoint) → `blog.rating.fetch`, `blog.rating.vote`, `blog.api.post-rating-cors`
- `obl_3943317d930a4d20ca8c98b2b9658a2941dec55be1ee2bbad6690ce364a179d5` — local-storage (persistence) → `blog.rating.vote` (`bc_rate_{path}`, `bc_voter`) / `blog.embed.elementor-countdown` (`{id}-evergreen_interval`, `{id}-evergreen_due_date`)
- `obl_572f9df10aead27cf51a7568e59dff7429b470ca247bbbf44f68f9573a6df2b3` — local-storage (persistence) → `blog.rating.vote` (`bc_rate_{path}`, `bc_voter`) / `blog.embed.elementor-countdown` (`{id}-evergreen_interval`, `{id}-evergreen_due_date`)
- `obl_abee61eeb03077c3ae73cb4fc48ae46ca8f687a2bed036c690eb5bbab2b3bc44` — /api/post-rating (endpoint) → `blog.rating.fetch`, `blog.rating.vote`, `blog.api.post-rating-cors`
- `obl_b705bb0ea0face949103186163a7571b3385f10c79c678cdead87343f63805c9` — local-storage (persistence) → `blog.rating.vote` (`bc_rate_{path}`, `bc_voter`) / `blog.embed.elementor-countdown` (`{id}-evergreen_interval`, `{id}-evergreen_due_date`)
Full page: `ev/ledger-output.json`. To close an obligation, bind the rebuilt module in `manifest.bindings` with fixtures/verifier results and rerun the command on `ev/ledger-input.json`.
