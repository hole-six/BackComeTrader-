# T5a content scraper: research notes

Script: `scripts/scrape-posts.mjs` (zero-dep Node 18+, global `fetch` plus a small HTML tokenizer and tree builder in the same file).
Run: `node scripts/scrape-posts.mjs` (resumable). Flags: `--force` (rewrite existing post JSON), `--refetch` (ignore the HTML cache),
`--only=<slug fragment>`, `--no-images`. On Git Bash set `MSYS_NO_PATHCONV=1` before passing `--only=/vi/...`.
Run report: `docs/research/T5a-content-scraper/scrape-report.json`. Last run log: `run.log`.

## How backcom.io serves posts
- Next.js App Router (RSC). Every article is fully server-rendered, so plain `fetch` is enough and no browser is needed.
- Content source is a headless WordPress instance (`/wp-json/wp/v2/posts` is public, but it lists only 220 posts and its
  `content.rendered` still carries kk-star-ratings/elementor junk). The Next page is the source of truth: it holds 589 articles and
  processed content, so the scraper reads the rendered page and not the WP API.
- Article DOM (what the scraper reads):
  - `article#bc-article > header#bc-post-top`: breadcrumb, with the category chip linking to `/{lang}/blog/<cat>`. Then the `h1`, the author
    link (`/author/<slug>`), "Người Duyệt/Reviewed by" (the reviewer), `<time>` and "N phút đọc / N min read".
  - The summary box follows (label "Tóm tắt"/"Summary" + `p.text-lead`). It goes to `summaryLabel`/`summary`.
  - `figure[data-bc-zoom] img` is the cover (the same as og:image).
  - `div[data-bc-blog-body]` holds the body: one or more `.bct-article` chunks (WordPress HTML, with headings as `<h2><span id>`)
    interleaved with React components:
    - `[data-bc-blog=cta][data-broker]` is the broker CTA: logo, pitch, a "Mã:" code button, a countdown and a signup link.
    - `[data-bc-blog=checker][data-broker]` is the live account-checker widget (tabs: calculator / check backcom / check email / report),
      with a locked variant (`data-checker-locked`). Its leading `<span id>`s are TOC anchors.
    - `aside[data-bc-tcx]` is the "★ Đề xuất / Top sàn Forex uy tín 2026" broker carousel, appended to every post.
    - Legacy Elementor templates (`[data-elementor-type]`, ids 8460/8590/10416) are the same broker CTA built in Elementor.
      Id 9042 is an empty shortcode.
  - JSON-LD: `@graph` with BreadcrumbList, WebPage (`reviewedBy`), BlogPosting (`articleSection` = "Primary, Secondary"),
    Person/Organization authors, plus a separate `FAQPage`.
  - `<link rel="alternate" hrefLang="vi|en|x-default">` gives the VI/EN counterpart (the slugs differ per language).
  - TOC: the mobile `<dialog>` sheet has the full nested `<ol>` (h2, with h3 nested). In 39 posts the TOC ids are not on the headings
    (the WP headings use custom ids). The scraper re-links them by heading text, so every TOC id now resolves.
  - Related: `section` containing `h2#bc-related-title`.
  - Author box under the post ("Về Tác Giả" / "About the author") gives a role and short bio, stored as `boxRole`/`boxBio` in authors.json.

## Output contract (as written)
Post JSON = ARCHITECTURE.md contract plus these extra fields (all optional for T5b):
`seoTitle` (the `<title>`), `excerpt` (listing-card excerpt), `categoryName`, `categories` (slugs: primary first, then secondary
such as `forex`/`crypto`, mapped from articleSection names), `reviewer` (author slug), `publishedAt`/`updatedAt` (full ISO),
`listReadingMinutes` (listing cards show a smaller number than the article header, so both are kept), `coverAlt`,
`coverCard` (the 480w `-card.webp` thumbnail that listings use), `summaryLabel`/`summary`, `blocks` (which data-blocks occur), `images`,
`source`.
- `tags` = articleSection names other than the primary category (for example `["Forex"]`).
- `alternates` = `{vi, en}` hreflang paths. Every one exists in routes.json (verified: 0 missing).
- `related` = slugs of related posts, filtered to existing article routes.

### Body HTML (`html`)
Semantic tags only, with no classes. Headings carry ids (`<h2 id>`). Images are rewritten to `/assets/img/posts/...`. Internal links
`https://backcom.io/{vi,en}/...` are rewritten to root-relative. External/partner links (go.backcom.io, one.toexness.com/a/backcomio,
ic.com/?camp=95095, vtm.pro/..., ultgo.com/..., hfviet.com ?refid=...) are kept verbatim. Source redirect links that are not local
routes are resolved to their target once at scrape time: `/vi/go/telegram` and `/en/go/telegram` go to `https://t.me/TM_Backcom`, and `/en/go/whatsapp` goes to `https://wa.me/backcomio`.
A bare `https://backcom.io/` becomes `/{lang}`. Two internal targets are left as they are because the source serves them but they are not in
routes.json (and so not in the sitemap): `/vi/phi-giao-dich-bitget-cap-nhat-moi-nhat-2026` (linked 3 times) and `/en/thi-truong/crypto` (linked 2 times). Tables use `data-align` (from
`has-text-align-*`). Source components become simple blocks:

| block | markup |
|---|---|
| `table` | `<div data-block="table"><table>...` (horizontal-scroll wrapper; the source class is `.bct-tw`) |
| `faq` | `<div data-block="faq"><details><summary><h3 id>Q</h3></summary><div data-role="answer">...</div></details>...` (the first `<details open>` is kept as on the source) |
| `broker-cta` | `<aside data-block="broker-cta" data-broker="Exness" data-code="backcomio" data-copy-url="https://one.toexness.com/a/backcomio"><img><p>pitch</p><p data-role="code">Mã: <code>backcomio</code></p><div data-role="timer" aria-label></div><a data-role="button" href target=_blank rel>Đăng Ký Tài Khoản Exness</a></aside>` (`data-source="elementor"` when it came from the legacy template) |
| `checker` | `<div data-block="checker" data-broker="exness" [data-locked]><span id>...<ul data-role="tabs"><li>Máy Tính</li>...</ul><p><a data-role="button" href="/vi/tools/kiem-tra-tai-khoan?broker=exness">...</a></p></div>`: mount T4's account checker here, or keep the link |
| `top-brokers` | `<aside data-block="top-brokers" aria-label><p data-role="badge">★ Đề xuất</p><p data-role="title">...</p><ul><li><a href target rel><img><strong>Exness</strong><span data-role="rating">4.9</span><span data-role="label">100% hoa hồng IB</span><span data-role="cta">Đăng ký</span></a></li>...</ul></aside>` |
| `video` | `<figure data-block="video"><iframe src="https://www.youtube-nocookie.com/embed/..." ...></figure>` |
| `button` | `<p data-block="button"><a data-role="button" href>Label</a></p>` (WP button blocks) |

### Interactive behaviour reverse-engineered from `/_next/static/chunks/1lx-8m-cmp77l.js` (for T5b to rebuild in vanilla JS)
- Broker CTA countdown: counts down to the next local midnight: `end = new Date(); end.setHours(24,0,0,0)`. It splits the gap into
  D/H/M/S, zero-pads each to 2 digits, writes into `b[data-u=d|h|m|s]`, and ticks every 1000 ms. Labels "D H M S".
  aria-label "Thời gian còn lại của ưu đãi hôm nay".
- Broker CTA code button (title "Sao chép mã & mở link đăng ký"): `navigator.clipboard.writeText(code)`, falling back to a hidden textarea with
  `execCommand('copy')`. It shows a "copied" state (solid lime background) for `COPIED_MS = 1600` ms, writes to an aria-live status span,
  then `window.open(copyUrl, '_blank', 'noopener')`. copyUrl is the signup link, the same as the `a[data-role=button]` href.
- Top-brokers carousel prev/next: `track.scrollBy({left: dir * (cardWidth + 11) * 2, behavior: reducedMotion ? 'auto' : 'smooth'})`.
  The card width is 158px (142px under 520px). The buttons are hidden under 520px, where the track uses scroll-snap.
- Reading progress (`ReadingProgress targetId="bc-article"`): `rect = article.getBoundingClientRect(); span = rect.height - 0.6*innerHeight;
  p = span <= 0 ? 1 : clamp(-rect.top / span, 0, 1)`. It sets `transform: scaleX(p)` on every `[data-read-fill]` and `${round(p*100)}%` on
  `[data-read-pct]`, and "còn khoảng {n} phút" with `n = max(1, ceil(readingMinutes * (1-p)))` on `[data-read-left]`. Updates are
  rAF-throttled on scroll/resize.

## Blog listing (`src/data/{lang}/blog-index.json`)
- `/vi/blog` (and `/en/blog`) layout: hero with h1 (accent `<span>`), intro, search box with suggestions (VI: 1.1.1.1, Trade quỹ, VPS, MT5),
  chip rows (Thị Trường / Chủ Đề / Theo Sàn, with counts and `--dot` colours), a featured card and a side list ("Mới Cập Nhật" plus date),
  "Bài Viết Mới Nhất" grid, pager, "Khám Phá Theo Chủ Đề" topic cards (with an inline SVG icon and description), and a sidebar
  (Backcom App box, category list with counts, ad slot).
- Pagination: main blog `?pg=N`; categories and authors `/page/N`; 9 cards per page (`pagePattern` in the JSON). Page 1 of the
  main blog = featured + 3 side + 5 grid. Category and author pages repeat the featured/side layout on every page. `pages[i]`
  lists every card shown on source page i+1, and `posts` is the de-duplicated full order. The paginated URLs are not in routes.json:
  T5b should paginate client-side or add the routes.
- Category pages also have a market filter `?thi-truong=forex|crypto` (the same parameter on EN). Filter with `post.categories`.
- Search is server-side `?q=` on the source. Rebuild it client-side over the posts JSON.
- `cards[slug]` = listing-card data (title, excerpt, date, readingMinutes, categoryName, cover, coverCard, coverAlt) for every post.
- Counts verified against the source chips: VI 268 (all 17 categories match their counts), EN 321 (all 19 categories match).

## Authors (`src/data/{lang}/authors.json`)
mrdat (Datji), bermouth (Bermouth), backcom (Ban Biên Tập Backcom.io / Backcom.io Editorial Team), jack (Jack Lambo).
Fields: slug, name, role, bio, avatar (local), url, seoTitle, description, jobTitle, chips, postCount, topicsTitle, topics
(name/count/dot), featured, side, listTitle, totalPages, pagePattern, posts (full ordered slug list from all /page/N pages),
alternates, boxRole/boxBio (the box under posts).

## Images
- 3,471 unique image URLs (post bodies, covers, card thumbnails, CTA/carousel logos, author avatars, the sidebar ad). All of them are on backcom.io
  (`/media/...`, `/wp-content/uploads/...`, `/brand/...`, `/anh/...`, `/ads/...`). They are saved under `assets/img/posts/` with the source path
  kept (`/wp-content/uploads/` becomes `uploads/`), so names never collide.
- The origin keeps a `.webp` sibling for most PNG/JPEG uploads (`foo.png` next to `foo.webp`, the same image and 5-10x smaller: for example 2.0 MB PNG vs 196 KB WebP).
  The scraper uses the sibling when it exists and falls back to the original otherwise. The real type is verified by magic bytes plus content-type.
  Files are written atomically (`.part`, then rename). Files that nothing references any more are pruned at the end of a full run.

## Not articles
`/en/refer-a-friend`, `/en/rebate-signup`, `/en/ma-gioi-thieu-backcom-crypto` are root-level EN routes that make-routes.mjs assigned to
T5-blog. On the source they are landing pages: the EN equivalents of the VI referral program (`/vi/chuong-trinh-gioi-thieu`), rebate signup
(`/vi/dang-ky-hoan-phi`) and the crypto referral code pages. They have no `#bc-article`, so no Post JSON is written for them. They should
move to T1 (static pages).

## Last full run (node scripts/scrape-posts.mjs --force)
- Routes: 592 root-level T5 slugs, of which 589 are articles. Post JSON written: VI 268/268, EN 321/324 (the 3 missing are the non-article landing pages above).
  0 fetch failures. 239 extra listing/pagination pages read for blog-index and authors.
- Images: 3,471/3,471 OK, of which 1,494 used the WebP sibling. 325 MB in assets/img/posts (3,458 webp + 11 png + 1 svg).
- Checks (devtools/T5a-validate.cjs, output in validate.json): every contract field is present. Every TOC id resolves. Every alternate and related
  slug exists. Every img src is local and the file exists. There are no class/style/script/svg leftovers. The category counts match the source chips.
- Text-fidelity check: the whitespace-stripped text of the source .bct-article chunks equals the text of our html in 589/589 posts (ratio 1.000).
- Smoke render (devtools/T5a-smoke.cjs, screenshots in shots/): 4 posts at 1440 and 390 with all images loading. T5b CSS must give
  `iframe` a `max-width:100%` (YouTube embeds are width=800) and wrap tables in a horizontal scroller (`[data-block=table]`).
- Resume: a second run without --force writes 0 files and keeps all images.
- Cache: the raw HTML is cached gzipped in cache/ (71 MB). Delete it, or pass --refetch, to pull fresh content.
