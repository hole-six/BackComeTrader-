# T5b-blog: research notes (reverse-engineered from backcom.io, 2026-12-01)

Sources read: SSR HTML of the article, index, category and author pages; the CSS chunks
`3q11agw91vi-c.css` (`.bct-article` typography), `0u0i69g96z7hi.css` (blog body: `.bct-tw`, `.bcbf`, `.bc-toc-*`,
`[data-bc-blog-body]`), `35zm9i7s4no3c.css` (`.peek-rating`), `146oil5vr9n-a.css` (`.bc-xad`); and the JS chunk
`1lx-8m-cmp77l.js`, which holds every blog island. Copies are in `src/chunks/`, and the pretty-printed DOM is in
`src/*-pretty.txt`.

## Article page (`/{lang}/{slug}`)
- Grid: `228px | 1fr | 260px` from 1280px up, `228px | 1fr` from 1025px up, one column below that. Container 1280px, padding `2.5rem 1rem` (1.5rem side padding from 640px).
- **ReadingProgress** (chunk 13664): progress `p = clamp(-rect.top / (rect.height - 0.6*innerHeight))` over `#bc-article`.
  It drives a fixed 3px lime→mint bar, every `[data-read-fill]` (`scaleX`), `[data-read-pct]` and `[data-read-left]`
  (`ceil(minutes*(1-p))`, using the template `còn khoảng {n} phút` / `about {n} min left`). Updates are rAF-throttled.
- **TocSpy** (58552): an IntersectionObserver with `rootMargin: -15% 0px -70% 0px` over the targets of `a[data-tocl]`.
  It adds `.is-on` and dispatches `bc:toc`. CSS shows the `.bc-toc-sub` only for the active section and highlights `.bc-toc-h`.
- **BlogTocBar** (79334): below 1025px, a sticky bar (`top 4.75rem`, `5rem` from 640px) reads `Mục Lục · i/N` plus the
  current section. Tapping it opens a bottom-sheet `<dialog>` with the progress and time left. In the sheet, only the
  current section's sub-list is visible. Tapping a link or the backdrop closes the sheet.
- **BlogSharePill / BlogShareButton** (36459): Facebook sharer, `t.me/share/url?url&text`, `twitter.com/intent/tweet`
  and a copy button (clipboard with an execCommand fallback). The copy shows a check icon for `COPIED_MS = 1600`.
  On mobile the share button uses `navigator.share` and falls back to copy.
- **BlogImageZoom** (90087): images ≥160px wide inside `[data-bc-blog-body] .bct-article` or `[data-bc-zoom]` (the cover)
  open a gallery `<dialog>`. Arrow keys and swipe (>60px, horizontal) step through it. A click on the image zooms to
  `min(max(2w, naturalWidth), 3w)` around the clicked point. It loads the hi-res source from the srcset or `<a href>`.
- **Top brokers carousel** (12912): scroll-snap track. Prev/next call `scrollBy(±2 × (cardWidth+11))`. The default
  cards are Exness 4.9, XM 4.8, HFM 4.7, Vantage 4.6, IC Markets 4.6, VTMarkets 4.5, ECMarkets 4.4 and Ultima 4.4.
- **BlogCta** (84955): broker logo, a promo line, a copyable code (copy, then `window.open(copyUrl)`), a countdown to
  local midnight (`setHours(24,0,0,0)`) and a gradient button.
- **AdLabel** (46591): a tooltip that opens on mouse hover/click or keyboard focus, toggles on touch, and closes on
  Escape or an outside pointerdown. **ExnessAdBanner** (74985): picks a random variant `a|b|c|d`
  (`/ads/exness/{v}-{vi|en}.webp`) and appends `&utm_content=ad-{v}`.
- **BlogRating** (53993): only shown when the post has legacy ratings (header compact `5.0/5 · 1 lượt` and the
  feedback stars). It calls `GET/POST /api/post-rating`, which has no CORS headers, so it cannot be called
  cross-origin. The rebuild keeps the vote in `localStorage` (`bc_rate_{lang/slug}`) and starts from the snapshot score.
- FAQ: `.bcbf > details.bcbf-i[name=bcbf]`. The first item is open and only one is open at a time (native `name`
  attribute, plus a JS fallback).
- Author box: posts reviewed by Jack show the editorial identity ("Ban Biên Tập Backcom.io" / short bio). Legacy posts
  show the author-page identity ("Backcom.io", long bio) and a WordPress gravatar in the header. This varies per post,
  so it is snapshotted to `src/pages/blog/_postmeta.json`.

## Archive pages
- Index `/{lang}/blog`: 9 per page. Page 1 has the featured card, 3 "Mới Cập Nhật" rows and 5 grid cards (xl spans
  3,3,2,2,2). Further pages are `?pg=N` with 9 grid cards. They are server-side on the source and rendered
  client-side here from `/{lang}/blog/posts.json`.
- Category `/{lang}/blog/{cat}`: 10 per page (featured, 3 rows, 6 grid). `/page/N` is pre-rendered statically.
  Category cards carry no category chip. The market filter is `?thi-truong=forex|crypto` (in both languages) and is
  applied client-side. On market pages the topic chips link to `topic?thi-truong={market}`.
- Author `/{lang}/author/{a}`: 12 per page (featured, 3 rows, 8 grid), `/page/N`. `backcom` and `jack` are not
  paginated (all posts on one page). The "Chủ đề viết nhiều" box shows the top 4 topic categories.
- Grid spans (xl, 6 columns): if `n%3==2` the first two span 3. If n is odd the first card also spans both sm columns.
- The featured pill reads: category label on the index, "Mới nhất"/"Latest" on page 1 of a category or author, the date on later pages.
- Card excerpts are cut to 18 words, the featured excerpt to 24, with "…" appended. Full excerpts appear only in the
  related cards, which are snapshotted.
- Search `?q=` runs server-side on the source. The rebuild approximates it client-side: each term must match at a word
  start in the title, description/summary/excerpt, tags or section headings. Matching is accent-sensitive when the query
  has diacritics. Title matches rank first. "MT5" returns 68 results, the same as the source.
- Listing cards use their own reading time (taken from the T5a `blog-index.json` cards), which differs from the
  article header's time.

## Data
- Posts, authors and listing cards come from T5a (`src/data/{lang}/…`), read at build time (`BLOG_DATA_DIR` overrides).
- `src/pages/blog/_taxonomy.json` is built by `devtools/T5b-crawl.cjs` + `devtools/T5b-taxonomy.cjs` from 239 cached
  listing pages. It holds verbatim strings, category labels/colours/icons/hero copy, author heroes, page titles and the
  ordered membership of every listing.
- `src/pages/blog/_postmeta.json` is built by `devtools/T5b-excerpts.cjs` from T5a's raw cache. It holds full
  excerpts, header avatar/name, author-box copy and legacy ratings.
- Assets in `assets/img/blog/`: author avatars, gravatars, sidebar broker logos, the 8 ad variants, the mascot and the
  Backcom logo, all content-type checked.

## Known differences
- Legacy Gutenberg posts lose their inline `style` (line-height:2, padding) because T5a strips attributes, so a few
  old posts render about 8% shorter.
- The account checker (live Exness API tool) is reduced to a launcher card that links to `/{lang}/tools/kiem-tra-tai-khoan`.
- EN related posts reflect T5a's scrape time. The source now lists newer posts.
