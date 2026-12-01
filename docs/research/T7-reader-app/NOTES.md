# T7-reader-app — research notes

## Reference: app.turtletrading.vn/blog?hubtheme=dark (third party — behaviour studied, nothing copied)

Inspected with Playwright (`devtools/T7-inspect1..4.cjs`), desktop 1440 and mobile 390. Screenshots: `shots/src-*.png`.

### Structure / data model
- `app.turtletrading.vn/blog` is a hub shell (title "Turtle Hub", bottom tab bar) that embeds
  `blog.turtletrading.vn/?hubtheme=dark` in an **iframe**. The blog sends CSP `frame-ancestors https://app.turtletrading.vn`.
- Opening the blog top-level on desktop runs `location.replace("https://app.turtletrading.vn/blog"+path)` (bounces into the hub);
  mobile UAs stay standalone. For inspection the redirect was stripped with a Playwright route.
- The blog is **server-rendered HTML** (no `_next` chunks, no JSON API). Requests: document, `ui-v2.css`, `ui-v2.js`
  (only swaps nav emoji for line icons + carries the theme query), `tt-ptr.js` (pull-to-refresh), analytics beacons.
- Search: the **whole post index is inlined** as `var P=[[title, path], ...]` and filtered client-side on `input`
  (substring, lowercase, top 8, "Không thấy bài nào."). No network call.
- Theme: `?hubtheme=dark|light` → `documentElement.dataset.theme`, persisted to `localStorage.tt_theme`, and **re-appended
  to every same-host link** on DOMContentLoaded (`__ttU`/`carry()`); the hub also posts `{type:'hubtheme'}` messages.
- Layout (1440): container 1116px, main column 786px + sidebar 292px (gap 38px). Hero post card (cover 16:9 + 30px title + excerpt
  + date), then list rows (thumb 186×116, date, uppercase title, 2-line excerpt), numbered pagination.
  Sidebar cards: search, "Bài nổi bật" (thumb list), "Chủ đề" tag chips with counts, "Lưu trữ" (year/month tree).
  Body font Inter 16px; article `p` 17px/30px, h1 38px/700; bg `#0e1116`.
- Mobile 390: single column, sidebar moves below the list; header nav becomes a 4-item row.
- Post page: cover, h1, date, long body, sidebar repeated. **No reader settings, no TOC, no progress, no bookmarks** on the blog.
- `wiki.turtletrading.vn` (Quartz) is the sibling "reader": explorer tree, search over `static/contentIndex.json`, dark-mode and
  **reader-mode** buttons (hides side panels), TOC per page, graph view, backlinks.
- "Book" nav item links out to a store page (no in-app book reader).

### What we rebuilt (behaviour → BackCom design system)
| Reference behaviour | Library implementation |
|---|---|
| Hub: hero item + list + sidebar (featured / topics with counts) | `/{lang}/library`: hero + search card, filter panel (type + topic chips with counts, BackCom `.bc-chip` look), featured book card, classics grid, article collections, sidebar "Nổi bật / Chủ đề / Về thư viện" |
| Inline index + client substring search | Diacritic-insensitive token search over a lazily fetched pool `/library-data/hub-{lang}.json` (only fetched on first search/filter); state in `?q=&type=&cat=` |
| Tag pages | Topic chips / sidebar tags filter in place (`?cat=`) with paged results ("Xem thêm", 20 per page) |
| `?hubtheme` + `tt_theme` + link carrying | `?hubtheme=dark|light` applied before first paint, persisted to the site key `bc-theme`, re-appended to all `/…/library` links |
| Wiki reader-mode / TOC / search | Reader: focus mode, TOC drawer, search inside the whole book (`/library-data/<book>.json`) |

### Reader features (new, vanilla JS `assets/js/pages/library-reader.js`)
- Chapter navigation: prev/next bar, end-of-chapter cards, **← / →** keys, **swipe** left/right on touch (>80px, <60px vertical, <700ms).
- TOC drawer (T) with per-chapter progress rings; tabs for Bookmarks and Notes; same-chapter jumps scroll in place.
- Settings panel (Aa): theme auto/light/paper/dark, font sans/serif/mono, size 14–28, line height 1.3–2.2, width 480–960,
  alignment, "dim outside reading zone"; stored in `localStorage["bc-lib:settings"]`, applied before paint (no flash),
  font-size change keeps the current paragraph anchored.
- Progress bar + % + **time left** (chapter and whole book, 230 wpm for English books / 210 wpm for VI articles).
- Resume: position saved (paragraph index) to `bc-lib:pos:<doc>`; reopening shows "Tiếp tục từ vị trí bạn đọc dở" + "Về đầu".
  Hub "Đọc tiếp" shelf and the book page "Đọc tiếp · Chương N" read the same keys (`bc-lib:recent`, `bc-lib:prog:<doc>`).
- Bookmarks (B), highlights in 4 colours + notes on text selection (popup), copy, "find in book", edit/delete by tapping a mark,
  export all notes to clipboard. Highlights are anchored by paragraph index + character offsets (multi-paragraph selections split
  into a group).
- Search inside book: per-code-unit normalisation keeps indexes aligned; results grouped by chapter with snippets; a hit in
  another chapter navigates to `…/<n>?q=…&hit=k`, which marks every match and scrolls to the k-th.
- Focus mode (F): hides site header and bars; Esc exits. Bars auto-hide while scrolling down; tap toggles them on mobile.

## Content
### Project Gutenberg books (`src/data/library/books/*.json`, built by `devtools/T7-gutenberg.cjs`)
`www.gutenberg.org` answered "Temporarily Down for Maintenance" on 2026-12-01, so files came from the official mirror
`http://aleph.gutenberg.org/` and IDs from `GUTINDEX.ALL`. Public-domain status (USA):
| Book | Ebook # | Published | Why PD in the USA |
|---|---|---|---|
| Reminiscences of a Stock Operator — Edwin Lefèvre | 60979 | 1923 | published 1923 (PD since 2019); PG lists it |
| Psychology of the Stock Market — G. C. Selden | 75570 | 1912 | pre-1929 |
| The Psychology of Speculation — Henry Howard Harper | 73647 | 1926 | published 1926 (PD since 2022) |
| The Theory of Stock Exchange Speculation — Arthur Crump | 59518 | 1874 (US ed. 1887) | pre-1929 |
| Memoirs of Extraordinary Popular Delusions (Money Mania chapters) — Charles Mackay | 24518 | 1841/1852 | pre-1929 |

The newer eBook files no longer embed the license, so the full "Project Gutenberg License" text was taken from #24518 and saved
to `src/data/library/gutenberg-license.json`; it is shown in full (collapsible) on every book page, and every chapter links to it.
Parsing: HTML edition → split by `<h2>` between START/END markers using DOM Ranges in Chromium, sanitised to an allow-list,
page numbers removed, Crump sidenotes kept as labels, footnotes collected per chapter into `aside.rd-notes`, images downloaded to
`assets/img/library/<slug>/` (covers downscaled to 480px WebP via canvas). Mackay: only Preface + Mississippi Scheme +
South-Sea Bubble + Tulipomania (the "Money Mania" part); no cover exists, a typographic CSS cover is generated.

### BackCom articles
Read at build time from `src/data/{lang}/posts/*.json` (T5a). Uses `categoryName` (label) / `category` (slug) / `coverCard`.
Grouped into collections by category; each article gets a reader page `/{lang}/library/articles/<slug>` (noindex, links back to
the original post). With no posts the hub shows an empty state linking to `/{lang}/blog`.
