# SEO / GEO audit: backcom.io (live) and the rebuild (dist/)

Checked 2026-12-01 by S1-seo-geo-foundation.

- **Live site audit:** `devtools/S1-seo-audit.cjs`. It does a raw `fetch` (no JS), a fetch with the GPTBot user-agent, and a Playwright Chromium render at 1440×900 for each page. The raw data is in `docs/research/S1-seo-geo/audit.json` and `audit-extra.json`.
- **Rebuild check:** `node scripts/seo/check.mjs --dist dist`, run read-only against the build team's `dist/` as it was at 10:40.
- **Pages audited (20 live):** `/vi`, `/en`, `/vi/about-us`, `/vi/broker`, `/vi/broker/exness`, `/en/broker/exness`, `/vi/broker/xm`, `/en/exchange/okx` (and `/vi/exchange/okx`), `/vi/so-sanh-hoan-phi-cac-san`, `/vi/tools`, `/vi/tools/position-size-calculator`, `/en/tools/candlestick-patterns`, `/vi/blog`, `/vi/blog/hoan-phi`, `/vi/forex-co-phai-co-bac-khong`, `/en/is-forex-gambling-differences-real-risks`, `/vi/author/backcom`, `/vi/bonus/xm-lucky-draw-event`, `/vi/lamboea/lambo-v10`, `/vi/dang-ky-hoan-phi`.
- **Site files probed:** robots, llms, sitemaps, `.md` twins, feeds and the manifest.

## 1. Site-level files (live)

| URL | Status | Finding |
|---|---|---|
| `/robots.txt` | 200 | WordPress default: `Disallow: /wp-admin/`, `Allow: /wp-admin/admin-ajax.php`, `Sitemap: /sitemap_index.xml`. No AI-crawler rules, so every bot is allowed by default. |
| `/llms.txt` | 200 | Hand-written and good. It has the entity statement (rebate service, non-custodial), a VI section (10 brokers and the about pages), an English section (brokers, 9 exchanges, tools), a 한국어 stub and an Optional section (blogs). Links are absolute and point to HTML, not Markdown. |
| `/llms-full.txt` | 404 | Missing. |
| `/{path}.md` | 404 / 301 | No Markdown twins. `/vi.md` is treated as a slug (301 to `/vi/vi.md`). |
| `/sitemap.xml` | 404 | Only `/sitemap_index.xml` exists. It lists 15 language sitemaps (vi, en, ko, fr, id, th, ja, ms, ar, pt, uz, hi, ur, bn, am). |
| `vi-sitemap.xml` / `en-sitemap.xml` | 200 | 341 / 403 URLs. Each has `<loc>` and some `<lastmod>`, but no `xhtml:link` hreflang and no image entries. |
| `/feed.xml`, `/rss.xml` | 404 | No feed. |
| `/manifest.webmanifest` | 301 | Redirects to `/vi/manifest.webmanifest`. |
| `/` | 301 → `/en` | No language negotiation (no `Vary`). |
| `/vi/broker/` | 308 → `/vi/broker` | Trailing slashes are stripped. Canonical URLs have no slash. |
| `www.backcom.io` | 301 → apex | OK. |
| Response headers | — | Cloudflare. `cache-control: public, max-age=0, s-maxage=60, stale-while-revalidate=600`. No `X-Robots-Tag`. |

## 2. Per-page head tags (live)

All 20 pages:

- **Title:** 31–60 characters. Pattern: `<Keyword phrase> | Backcom.io`, except blog articles, which have no brand suffix (for example "Forex Có Phải Cờ Bạc Không? 5 Điểm Khác Biệt Và Rủi Ro"). The LamboEA page uses ` - Backcom.io`.
- **Description:** 113–157 characters, and every one is unique.
- **Canonical:** self-referencing, absolute, no trailing slash.
- **`<html lang>`:** `vi-VN` / `en-US`. `/vi/exchange/okx` is served in English and redirects (raw 301) to `/en/exchange/okx`, because VI exchange pages do not exist.
- **Robots meta:** `index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1` on most pages. The home pages have no robots meta.
- **OG:** full set on every page: type, site_name, locale, url, title, description, and an image with secure_url/type/width/height/alt. Images are 1200×630 per page (`/og/broker-exness-vi.jpg` …). Tools and authors fall back to `wp-content` images.
- **Twitter:** `summary_large_image`, `twitter:site` and `twitter:creator` = `@backcom_io`.
- **Articles:** `article:published_time` / `article:modified_time` are present.

### Hreflang (live)

| Page group | hreflang set |
|---|---|
| Home, about, broker hub, broker pages, signup | 15 languages + `x-default` (= EN URL) |
| Tools, author, LamboEA | vi, en, ko + `x-default` |
| Compare, bonus, articles | vi, en (+ko) + `x-default` |
| Blog hub | vi, en, ko, id, hi, ur, bn + `x-default` |
| Blog category `/vi/blog/hoan-phi` | maps to `/en/blog/rebates` (the slugs differ per language, and the mapping is correct) |

`x-default` always points to the EN version. The rebuild serves only vi + en, so every other hreflang must be dropped.

## 3. JSON-LD (live)

JSON-LD is present in the raw HTML (server-rendered), so non-JS crawlers see it. GPTBot gets the same 200 response with the same blocks.

| Page type | @types emitted |
|---|---|
| Home `/en` | Organization (+logo ImageObject, ContactPoint), WebSite + SearchAction, WebPage, Service (+Offer, OfferCatalog of 19 broker/exchange Services, Place "Worldwide"), FAQPage (14 Q) |
| About / signup | Organization, WebSite, BreadcrumbList, WebPage, Article + Person |
| Broker hub `/vi/broker` | Organization, WebSite, BreadcrumbList, CollectionPage, ItemList (10 brokers), FAQPage (6) |
| Broker / exchange page | BreadcrumbList, **Review with Rating 4.8/5** (itemReviewed = broker Organization, author Jack Lambo or Backcom.io), Article ("Hướng dẫn chi tiết…", 10+ images), FAQPage (12) |
| Compare `/vi/so-sanh-hoan-phi-cac-san` | Organization, WebSite, WebPage, Article, Person, BreadcrumbList, FAQPage, ItemList (8 brokers with "$X / lot" in the item name) |
| Tools hub | CollectionPage + ItemList, BreadcrumbList, FAQPage |
| Tool page | WebPage + **Article** (no SoftwareApplication), BreadcrumbList, FAQPage |
| Blog hub | Blog + BlogPosting list, BreadcrumbList |
| Blog category | CollectionPage, BreadcrumbList (no ItemList) |
| Article | WebPage, BlogPosting (author = editorial team @id, articleSection, dates), BreadcrumbList, FAQPage |
| Author | ProfilePage, mainEntity Organization (backcom) with InteractionCounter (post count) |
| Bonus detail | BreadcrumbList, Offer (validFrom/validThrough, seller = XM), FAQPage |
| LamboEA bot | WebPage + Article |

### Problems found

1. **Self-serving ratings.**
   - Broker and exchange pages emit `Review` + `reviewRating 4.8/5`, written by BackCom about its own partners.
   - Google does not show self-serving reviews and can treat them as spam.
   - `docs/DECISIONS.md` forbids invented ratings.
   - The rebuild (T2) currently copies them: 28 pages.
2. **The entity is split into several IDs.** The BackCom Organization appears under different `@id`s:
   - `https://backcom.io/en#organization/`, `https://backcom.io/vi#organization/`, `https://backcom.io/#organization`, `https://backcom.io/en#brand`, and the author pages `/vi/author/backcom`.
   - Names vary too: "Backcom.io", "Backcom", "Ban Biên Tập Backcom.io", "Backcom.io Editorial Team", "Backcom.io Team".
   - AI engines and Google then see several entities instead of one.
3. **Inconsistent authors.** The same kind of page credits "Jack Lambo" (Founder), "Backcom.io", "Backcom.io Team" or "Ban Biên Tập Backcom.io".
4. **The WebSite SearchAction** targets `https://backcom.io/en?s={search_term_string}` (the WordPress search). That URL does not exist in the static rebuild.
5. **The breadcrumb home** points to `https://backcom.io` (no language) on the VI pages. It should point to `/vi`.
6. **FAQ JSON-LD does not match the visible FAQ.** On 32 rebuilt pages the JSON-LD questions are not shown word for word. On broker pages, for example, the JSON-LD has "Hoàn phí (backcom) Exness là gì?" but the visible heading is "Câu Hỏi Thường Gặp Về Hoàn Phí Exness" with different questions. Google requires FAQ content to be visible.
7. **Tools are typed as Article.** No WebApplication/SoftwareApplication is emitted for the calculators.
8. **Compare ItemList** puts numbers in names ("ECMarkets — hoàn phí $38 / lot"). There is no Dataset and no per-row properties, so AI engines cannot read the numbers as values.

## 4. Claims and entity consistency (live text)

| Claim | Where | Values seen |
|---|---|---|
| Number of partner brokers/exchanges | `/en` description: "15+ brokers"; `/vi/about-us`: "19+ sàn đối tác"; `/vi` home: "10+ sàn đối tác"; `/vi/broker`: "10 sàn" (forex only) | Routes contain 10 forex brokers + 9 crypto exchanges = 19. "15+" is stale. |
| Paid out / users | `/en`: "$8.2M+ paid to 10K+ traders"; `/vi`: "10K+ trader tin dùng" | Consistent, but unsourced on the page |
| Exness partner tier | VI: "Đối tác Kim cương" (Diamond); EN: "Brilliant-tier partner" | **Conflict.** One of the two is wrong. Needs owner verification. |
| Rebate share | "up to 100% of IB commission (forex)", "up to 60% of crypto fees" | Consistent across home, about and llms.txt |
| Superlatives | "The Leading Rebates Platform", "dịch vụ hoàn phí giao dịch hàng đầu thị trường" | Unsourced. The visible copy stays (1:1 clone), but JSON-LD, llms.txt and twins must not repeat them (DECISIONS: no invented superlatives) |
| Non-custodial statement | llms.txt (VI + EN) | Good. It is reused verbatim as `ENTITY.nonCustodial` in `src/lib/seo.mjs`. |

## 5. Headings, links, images (rendered DOM, live)

- **H1:** exactly one on every rendered page. Some H1s glue words together across a `<br>` ("The Leading Rebates PlatformFor Traders").
- **Before the H1:** a hidden modal "Miễn Trừ Trách Nhiệm" (h3) comes before the H1 in DOM order.
- **Heading skips:** in 5 of 20 pages (blog hub, blog category, author, candlestick tool, signup).
- **Internal links:** 46–117 unique internal paths per page. Most are the header and footer (≈45). In-`<main>` links range from 1 (signup) and 7 (LamboEA) to 52–73 (hubs, broker pages, author).
- **Visible breadcrumbs:** on broker, blog, article, author and bonus pages. Missing on about, compare, tools and LamboEA.
- **Affiliate links:** broker signup links via `go.backcom.io` carry `rel="sponsored nofollow"`, 5–13 per page. Good.
- **Images:**
  - Every `<img>` has an `alt` attribute. 50–80% use `alt=""` (decorative logos and icons).
  - `/en` home: 40 of 148 images have no width/height.
  - Formats are mostly WebP and SVG, some PNG and JPEG. 85–95% use `loading="lazy"`.

## 6. Performance (Playwright, desktop, unthrottled; lab only, not field CWV)

| Metric | Range over 18 rendered pages |
|---|---|
| TTFB | 54–150 ms (Cloudflare edge) |
| LCP | 280–664 ms |
| CLS | 0.001–0.003 |
| Raw HTML | 297–790 KB (Next.js RSC payload inlined; `/vi` 733 KB, `/en` 790 KB) |
| JS (encoded) | 185–227 KB per page |
| CSS (encoded) | 80–199 KB per page |
| Requests | 27–70 |

`/vi` did not reach DOMContentLoaded in headless Chromium within 60 s on three attempts. Its raw HTML is complete (3 JSON-LD blocks, H1 present), so crawlers that do not run JS still get the content. The static rebuild drops the RSC payload and Next.js JS, which should cut HTML weight by about 70–90%.

## 7. Rebuild baseline (`dist/` as built by the team, 2026-12-01 10:40)

Read-only run of `scripts/seo/check.mjs --dist dist`: 1,598 HTML files (including 600 noindex reader copies).

| Issue | Pages | Owner |
|---|---|---|
| `og:image` relative (`/assets/img/brand/og-home-*.jpg`), printed by `layout.mjs` when the page sends none | 407 | T0 (make absolute) or integration (`applySeo`) |
| `Review` + `Rating` JSON-LD copied from live | 28 (all broker/exchange pages) | T2: remove; use `rebateOffer()` |
| JSON-LD `image`/`itemReviewed.image` relative (`/assets/img/brokers/media/...`) | broker pages | T2 |
| BackCom/broker Organization without `name`/`url` | 13 | T2 |
| Two meta descriptions (page passes one in `head` too) | 9 exchange pages | T2 |
| No JSON-LD at all | blog listings 154, author 34, tools 6, library hubs | T5b, T4, T7: integration |
| Title > 60 chars (articles get " \| Backcom.io" appended; live articles have no suffix) | 1,316 warnings | T5b: use `formatTitle()` |
| FAQ JSON-LD not visible on page | 32 | T2 / T5b |
| `<img>` without width/height | 631 | page tickets |
| Heading level skips | 203 | page tickets |
| No Markdown twin / no `text/markdown` alternate | all | integration: `node src/lib/geo.mjs` |
| `llms.txt` (T0, `public/`) copies the live file but uses **relative** links (`/vi/broker`) | 1 | T0 / integration (generated version uses absolute `.md` links) |
| `sitemap-vi.xml` / `sitemap-en.xml`: every `<lastmod>` = build date, `changefreq`/`priority` on every URL, no hreflang | 2 | T0: use `sitemapXml()` with real `updated` dates |
| `robots.txt` (T0): `Allow: /`, `Disallow: /styleguide`, no AI-bot policy | 1 | T0: use `robotsTxt()` |

Blog articles, which use `src/data/*/posts`, already pass every error-level check, for example `/en/is-forex-gambling-differences-real-risks` (0 errors, 3 warnings).

## 8. What to keep from live

- The title and description patterns, which are keyword-led and within length limits.
- Per-page 1200×630 OG images.
- Server-rendered JSON-LD.
- `rel="sponsored nofollow"` on affiliate links.
- The llms.txt entity statement, which is reused verbatim.
- VI↔EN slug mapping through hreflang (different slugs per language).
- `x-default` = EN.
