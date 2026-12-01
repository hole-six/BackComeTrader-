# SEO + GEO target spec (backcom.io rebuild, VI + EN)

Status: target for the integration phase.
Helpers: `src/lib/seo.mjs` (head tags, JSON-LD, sitemap, robots, lint) and `src/lib/geo.mjs` (Markdown twins, llms.txt).
Enforcement: `scripts/seo/check.mjs`. Baseline: `docs/seo/AUDIT.md`.

"Must" rules fail the check (exit 1). "Should" rules show up as warnings.

## 0. Principles

1. **Clone first.** On cloned pages, keep the source's visible titles, descriptions, H1s and copy 1:1. This spec changes the technical layer only: head tags, JSON-LD, twins, sitemaps and robots. It does not touch the copy, except where the copy breaks a "must" rule (ratings, conflicting facts). Those cases go to the owner.
2. **One entity, one story.** Every machine-readable statement about BackCom comes from `ENTITY` in `src/lib/seo.mjs`: JSON-LD, llms.txt, twins' front matter and OG.
3. **Facts carry a source and a date.** Rebate rates, payout schedules and partner codes are shown with a "checked/updated" date. Comparisons cite sources. Anything that cannot be verified is written as unknown ("chưa xác minh" / "not verified"), never guessed (docs/DECISIONS.md).
4. **No ratings and no invented superlatives in structured data.** No `Review`, `Rating`, `AggregateRating`, `review` or `aggregateRating` anywhere. `graph()` throws on them and `lintJsonLd()` reports them. No "leading", "best", "hàng đầu" or "#1" in JSON-LD descriptions, llms.txt or twins' front matter.
5. **Static output, but server-ready.** Every helper is a pure function `(data) → string|object`, so the same calls can run in a Node server later.

## 1. URLs, canonical, hreflang

| Rule | Level |
|---|---|
| Canonical = `https://backcom.io` + route path from `docs/routes.json`, no trailing slash, exactly one per page | must |
| `<html lang>`: `vi-VN` for `/vi/*`, `en` for `/en/*` (renderPage) | must |
| hreflang only `vi`, `en`, `x-default`. Never ko/fr/id/… (the live site has 15, the rebuild serves 2) | must |
| Self-referencing hreflang equals the canonical | must |
| `x-default` = the EN URL when it exists, otherwise the only version. Same as live (`/` → `/en`) | should |
| Reciprocal: if `/vi/a` says `en=/en/b`, then `/en/b` says `vi=/vi/a`. Slugs may differ (`/vi/blog/hoan-phi` ↔ `/en/blog/rebates`) | must (checked in `--dist` mode) |
| A page with no translation lists only itself + `x-default`. Never point hreflang at a different topic | must |
| Paginated listings `/…/page/N`: self canonical, indexable, no twin, not in llms.txt, not in the sitemap after page 1 | should |
| Reader copies of blog posts (`/{lang}/library/read/*`): `noindex,follow` + `rel=alternate title=original` to the post (T7 already does this) | must |
| VI exchange pages do not exist on live (301 to EN). Do not invent `/vi/exchange/*` hreflang | must |

## 2. Titles and descriptions

Limits:

- **Title:** at most 60 characters, at least 15. The brand suffix ` | Backcom.io` is added only when it still fits (`formatTitle()`).
- **Description:** 70–160 characters, written as a factual answer to the page's main question (who/what, number, date).
- Duplicate titles across indexable pages are reported by `check.mjs`.

Cloned pages keep the source title and description. The patterns below are for new pages (chart, library, AI hub, generated Q&A) and for fallbacks when source metadata is missing.

| Page type | Routes | Title VI | Title EN | Description pattern |
|---|---|---|---|---|
| Home | `/vi`, `/en` | `Backcom Forex – Hoàn Tới 100% Hoa Hồng IB \| Backcom.io` (source) | `Forex Rebates Up To 100% Of IB Commission \| Backcom.io` (source) | Service + share + partner count (from data) + non-custodial |
| Static | about, contact, policies, signup, vip, partner, referral, community, forex, crypto, copy-trading | `{Tên trang} – Backcom.io \| {Lợi ích}` | `{Page name} – Backcom.io \| {Benefit}` | What the page lets the user do, in one sentence |
| Broker hub | `/{lang}/broker` | `Hoàn Phí Forex {năm}: So Sánh {N} Sàn Tới ${max}/Lot` | `Forex Rebates {year}: {N} Brokers Compared, Up To ${max}/Lot` | N, max and min $/lot from data, payout schedules, "cập nhật {date}" |
| Broker / exchange | `/{lang}/broker/{slug}`, `/{lang}/exchange/{slug}` | `Hoàn Phí {Sàn} {năm}: {mức nổi bật} \| Backcom.io` | `{Broker} Rebates {year}: {headline rate} \| Backcom.io` | Rate + unit + payout frequency + partner code |
| Compare | `/{lang}/so-sanh-hoan-phi-cac-san`, `*-vs-*` articles | `So Sánh {A} Và {B}: {tiêu chí} Sau Hoàn` | `{A} vs {B}: {criterion} After Rebates` | The criteria compared + "bảng chi phí ròng" + date |
| Promo hub / detail | `/{lang}/bonus[/*]`, events | `{Tên chương trình} ({trạng thái}) \| Backcom.io` | `{Promotion} ({status}) \| Backcom.io` | Dates (validFrom–validThrough), eligibility, ended/active |
| LamboEA | `/{lang}/lamboea[/*]` | `{Bot}: Bot MT5 Trong LamboEA \| Backcom.io` | `{Bot}: MT5 Bot In LamboEA \| Backcom.io` | Instrument + strategy type, from data |
| Tools hub / tool | `/{lang}/tools[/*]` | `{Công cụ} Miễn Phí: {việc làm được} \| Backcom.io` | `Free {Tool}: {what it does} \| Backcom.io` | Inputs → outputs, "không cần đăng ký" |
| Chart app | `/{lang}/tools/chart` | `Biểu Đồ Giá {XAUUSD, Forex, Crypto} Trực Tuyến \| Backcom.io` | `Live {XAUUSD, Forex, Crypto} Price Chart \| Backcom.io` | Markets + chart types + indicators + free |
| Blog hub / category | `/{lang}/blog[/*]` | `{Chuyên mục}: {chủ đề} \| Backcom.io` | `{Category}: {topics} \| Backcom.io` | What the category covers + number of posts |
| Author | `/{lang}/author/{slug}` | `Bài Viết Của {Tên}` | `Articles By {Name}` | Role + topics + post count |
| Article | `/{lang}/{slug}` | Source title, **no suffix when over 60 characters** (live articles have none) | same | Source description |
| Library hub | `/{lang}/library` | `Thư Viện Trading: Sách Kinh Điển & Bài Viết \| Backcom.io` | `Trading Library: Classic Books & Articles \| Backcom.io` | Free, public domain, reader features |
| Book | `/{lang}/library/{book}` | `{Book title} – {Author} (Đọc Miễn Phí)` | `{Book title} by {Author} (Free To Read)` | Year, author, one-line summary, "phạm vi công cộng" |
| Chapter | `/{lang}/library/{book}/{n}` | `{Chapter title} – {Book title}` | same | First sentence of the chapter, cut to 155 characters |

## 3. Structured data per page type

**One `@graph` per page.** The page modules call `applySeo()` or `seoHead()`, which emit:

- `Organization` with `@id https://backcom.io/#organization` (always the same id and name `Backcom.io`),
- `WebSite` (`/#website`),
- `WebPage` (`{url}#webpage`),
- `BreadcrumbList` (`{url}#breadcrumb`, where position 1 is `/vi` or `/en`, never the bare origin),
- then the page nodes below.

All URLs are absolute https. Dates are ISO 8601. `inLanguage` is `vi-VN` / `en`.

| Page type | `pageType` (WebPage subtype) | Page nodes (`schema:`) | Notes |
|---|---|---|---|
| Home | `WebPage` | `financialService({ feesUrl:'/{lang}/broker', brokers })`, `faqPage()` | FinancialService `@id /#rebate-service`. The broker list comes from data. No address is invented. |
| About | `AboutPage` | `financialService()` | |
| Contact | `ContactPage` | (Organization contactPoint is enough) | |
| Policies, cookie, terms | `WebPage` | none | |
| Signup / VIP / partner / referral | `WebPage` | `howTo()` when numbered steps are shown | |
| Broker hub / exchange hub | `CollectionPage` | `itemList(brokers)`, `comparisonTable()` when the hub shows a rate table, `faqPage()` | |
| Broker / exchange page | `ItemPage` | `rebateOffer({ broker, code, payout, rates, checked, source })`, `howTo(open account)`, `howTo(link existing account)`, `faqPage()` | **Remove the live `Review`/`Rating`.** The `Article` "Hướng dẫn…" may stay as `article({ type:'Article' })` if the guide block is real content. |
| Compare | `WebPage` | `comparisonTable({ columns, rows, sources, dateModified })` (ItemList + Dataset), `faqPage()` | Numbers go in `additionalProperty`, not in names |
| `*-vs-*` / Q&A article | `WebPage` | `article()`, `comparisonTable()` if there is a table, `faqPage()` | |
| Promo hub | `CollectionPage` | `itemList(promos)` | |
| Promo detail / event | `WebPage` | `promotion({ validFrom, validThrough, seller })`, `faqPage()` | An ended promo becomes `availability: Discontinued` automatically |
| LamboEA hub / bot | `CollectionPage` / `ItemPage` | `itemList(bots)` / `softwareApplication({ category:'FinanceApplication', subCategory:'Expert Advisor (MT5)' })` | No performance claims in JSON-LD |
| Tools hub | `CollectionPage` | `itemList(tools)`, `faqPage()` | |
| Tool page | `WebPage` | `softwareApplication({ features })`, `faqPage()`, `howTo()` when there are usage steps | Replaces live `Article` |
| Chart app | `WebPage` | `softwareApplication({ features: chart types, indicators, drawing tools })` | |
| Blog hub | `CollectionPage` | `itemList(latest posts)` | |
| Blog category | `CollectionPage` | `itemList(posts on page)` | |
| Author | `ProfilePage` | `profilePage({ author })` | backcom → editorial Organization (`{author url}#author`). People → `Person` with `worksFor` |
| Article | `WebPage` | `article({ type:'BlogPosting', author, datePublished, dateModified, section, keywords, citations })`, `faqPage()`, `howTo()` only for real step lists | `citations` = external sources linked in the body (ASIC, ESMA, BIS…) |
| Library hub | `CollectionPage` | `itemList(books)` | |
| Book | `ItemPage` | `book({ book, chapterUrl })` | license = Project Gutenberg, author = original author |
| Chapter | `WebPage` | `chapter({ book, chapter, bookUrl })` | |
| 404, styleguide | none | none | `noindex` |

FAQ rule: put a question in `faqPage()` only if the same question text is visible on the page. `check.mjs` warns otherwise.

## 4. Internal linking

| Rule | Level |
|---|---|
| Every indexable page is reachable from at least one hub in ≤ 3 clicks from `/{lang}` (header/footer count as one) | must |
| Visible breadcrumbs (`<nav aria-label="breadcrumb">`) on every page except home. They mirror `BreadcrumbList` | should |
| Broker / exchange page → its hub, the compare page, ≥ 3 related articles (the same broker tag) and the tools that apply (position size, account checker) | should |
| Article → ≥ 1 money page (the broker page of every broker it mentions, the first mention linked) + 3 related articles (`related` in post JSON) + its category | should |
| Compare page → every broker it lists, plus the methodology/sources anchor | must |
| Tool page → the hub + 2 articles that explain the concept | should |
| Library book → chapter list (all chapters linked) + prev/next on chapters | must |
| Anchor text = the target's topic ("hoàn phí Exness", "Exness rebates"), never "click here" / "xem thêm" alone | should |
| Root-relative internal links `/vi/...`, no trailing slash, no tracking parameters on internal links | must |
| Affiliate / partner signup links keep `rel="sponsored nofollow"` + `target="_blank" rel="noopener"` (as live) | must |
| Language switch links point to the hreflang alternate, not to `/en` | must |

## 5. Markdown twins and llms.txt (GEO)

- **Twin URL:** `/{path}.md` (`/vi/broker/exness.md`, `/vi.md`). Generated post-build by `node src/lib/geo.mjs dist` from each page's `<main>`. Every indexable page has one, except `/page/N` listings.
- **Discovery:** every HTML page has `<link rel="alternate" type="text/markdown" href="…/{path}.md">` (from `metaEntries`). llms.txt links to twins.
- **Twin format:**
  1. YAML front matter: `title`, `description`, `url` (canonical HTML), `lang`, `type`, `published`, `updated`, `author`, `alternate_{lang}`, `publisher: Backcom.io`.
  2. Breadcrumb trail.
  3. H1, then the description as a blockquote.
  4. The body: headings, lists, GFM tables, links made absolute, decorative images dropped, alt-text images kept.
  5. FAQ (only the JSON-LD questions not already in the body).
  6. Sources.
  7. A footer with the canonical HTML URL and the update date.
- **Twin content rules:**
  - Interactive widgets (calculators, tabs, chart canvas, forms, buttons, nav, header, footer, aside, dialogs) are dropped.
  - Page modules mark extra noise with `data-md-skip`.
  - Tables must be real `<table>` with `<th>`, so they convert cleanly.
  - Numbers in twins equal the numbers on the page, which come from the same data.
- **`/llms.txt`:**
  - `# Backcom.io`, then the entity summary blockquote (`ENTITY.description` + `nonCustodial`), then the "use the numbers on the broker pages" note (VI + EN) and the twin note.
  - Then sections per language: core, brokers, exchanges, compare, tools, library, promos, blog hubs.
  - Then `## Optional`: policies and all articles, as titles only.
  - Links are absolute `.md` URLs. The ` | Backcom.io` suffix is stripped from link text.
- **`/llms-full.txt`:** the header plus the full twins.
  - Order: core sections of both languages first, articles last.
  - Library chapters and reader copies are excluded.
  - Capped at 8 MB, with an "omitted" marker.
- **`/vi/llms.txt`, `/en/llms.txt`:** one language each.
- **Comparison/Q&A hub** (deferred subdomain, built under `ai/`): each answer page is a twin-first page. The Markdown and the HTML come from the same facts record (src/data/geo/SCHEMA.md). Every number has a `source` and a `checked` date, and unknown fields are listed (`factsToMarkdown()`).

## 6. AI crawler policy (robots.txt)

Default (`robotsTxt()`), in line with the DECISIONS GEO goal of being cited and known by AI:

```
User-agent: *                  Disallow: /api/   Allow: /
# answer engines (live retrieval → citations)
OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, DuckAssistBot, MistralAI-User → Allow
# training crawlers (entity recall in future models)
GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot, Meta-ExternalAgent, Amazonbot, cohere-ai → Allow
Sitemap: https://backcom.io/sitemap.xml
```

- **Owner decision.** `robotsTxt({ training: 'disallow' })` blocks the training crawlers and keeps the answer engines. `blockBots: ['Bytespider']` bans aggressive scrapers. The default is to allow everything, because the user's GEO goal needs presence in models.
- **Closed paths:** `/api/` (future dynamic endpoints, e.g. `/api/account-check`), `/styleguide` (T0) and draft or preview paths. Use a meta `noindex` for them, not only robots, so the noindex is seen.
- **No cloaking.** Bots get the same HTML as users. The Markdown twins are alternates, not replacements.

## 7. Sitemaps

- `/sitemap.xml` is an index: `sitemapIndexXml([{ loc:'/sitemap-vi.xml' }, { loc:'/sitemap-en.xml' }])`.
- Each language file comes from `sitemapXml(entries)`:
  - one `<url>` per indexable page;
  - `<lastmod>` = the real `updated`/`dateModified` from the data, **never the build date**;
  - `xhtml:link` alternates for vi, en and x-default;
  - up to 20 `image:image` entries (cover/OG + in-content figures).
- No `changefreq` or `priority` (Google ignores them).
- Excluded: noindex pages, `/page/N`, reader copies, 404, styleguide and `.md` twins. Twins are found through link alternates and llms.txt.

## 8. Core Web Vitals budget (static site)

The live site already scores well in lab tests (LCP 280–660 ms on desktop). The static rebuild has to stay at or below these budgets on a mobile Moto G Power profile (4× CPU throttle, Slow 4G), measured with Lighthouse or Playwright:

| Metric | Budget (p75 field / lab mobile) |
|---|---|
| LCP | ≤ 2.0 s (field target 2.5 s "good") |
| INP | ≤ 150 ms (chart app: ≤ 200 ms) |
| CLS | ≤ 0.05 |
| TTFB (static, CDN) | ≤ 200 ms |
| HTML per page | ≤ 60 KB gzip (articles ≤ 90 KB). Live is 300–790 KB raw because of the RSC payload. |
| Critical CSS | tokens + base + components + page CSS ≤ 50 KB gzip. Fonts: preload at most 2 woff2 files per language (layout already does this) |
| JS | core.js + page JS ≤ 40 KB gzip. Chart app ≤ 250 KB gzip (vendored lib, loaded only on `/tools/chart`) |
| Images above the fold | 1 LCP image, `fetchpriority="high"`, no `loading="lazy"`, WebP/AVIF, ≤ 120 KB |
| Requests before LCP | ≤ 15 |
| Third-party | none before interaction (no analytics, chat or widgets in the critical path) |

## 9. Images

| Rule | Level |
|---|---|
| Every `<img>` has `alt`. Content images get a descriptive alt in the page language (what it shows + the key number). Decorative ones (logos in a row that is already labelled, icons, dividers) get `alt=""` | must |
| `width` + `height` attributes (or CSS `aspect-ratio`) on every `<img>` | should (CLS) |
| `loading="lazy"` + `decoding="async"` on everything below the fold. The LCP image is eager with `fetchpriority="high"` | should |
| Formats: WebP (AVIF optional) for photos and screenshots, SVG for logos and icons. Max 1920 px wide. `srcset` for images wider than 800 px | should |
| Size: content images ≤ 200 KB, thumbnails ≤ 40 KB | should |
| OG image 1200×630, absolute URL, one per page, ≤ 300 KB JPEG/WebP, with `og:image:alt` | must (absolute) / should |
| File names: descriptive slugs (`bang-hoan-phi-exness.webp`), as on live | should |
| Broker logos keep their brand alt ("Logo Exness"). BackCom's own icons follow `docs/brand/ICON-PROMPTS.md` | should |

## 10. Entity consistency for AI (claims registry)

AI answers repeat whatever is most consistent. These values must be identical everywhere: visible copy where it is generated from data, JSON-LD, llms.txt and twins.

| Attribute | Canonical value | Source of truth |
|---|---|---|
| Name | `Backcom.io` (alternateName `Backcom`, `BackCom`) | `ENTITY.name` |
| Organization `@id` | `https://backcom.io/#organization` | `ENTITY.id` |
| What it is (VI) | "Backcom.io là nền tảng hoàn phí giao dịch (rebate) cho trader. Trader mở tài khoản sàn qua mã đối tác của Backcom.io và được hoàn lại một phần hoa hồng IB mà sàn trả cho đối tác." | `ENTITY.description.vi` (from live llms.txt) |
| What it is (EN) | "Backcom.io is a trading rebate service. Traders open a broker or exchange account under the Backcom.io partner code and receive part of the IB commission back." | `ENTITY.description.en` |
| Non-custodial | "không giữ tiền, không nhận lệnh và không quản lý tài khoản của khách" / "never holds client funds, takes orders or manages accounts" | `ENTITY.nonCustodial` |
| Partner count | **Computed from data** (`src/data/brokers.json` → count of forex brokers + crypto exchanges, currently 10 + 9). Never hard-coded ("15+", "19+", "10+" all appear on live) | T2 data |
| Rebate share | "tới 100% hoa hồng IB (forex)", "tới 60% phí (crypto)" / "up to 100% of IB commission", "up to 60% of crypto fees" | live copy, consistent |
| Per-broker rate, unit, payout, partner code | from broker data, with a `checked` date | `src/data/brokers.json`, `src/data/geo/entities/*.json` |
| Exness partner tier | **Conflict:** VI "Kim cương" vs EN "Brilliant". Owner must confirm one value and both languages must use it | owner |
| Paid out / users | "$8.2M+ / 10K+ traders": keep where live shows it, add a date ("tính đến {date}") when used in JSON-LD or twins | owner |
| Editorial author | `Ban Biên Tập Backcom.io` / `Backcom.io Editorial Team` → `/{lang}/author/backcom` | `ENTITY.editorial` |
| Social profiles | facebook.com/backcom.io, x.com/backcom_io, t.me/BackcomGlobal, youtube.com/@backcomglobal, tiktok.com/@backcom.io | `ENTITY.sameAs` |
| Contact | support@backcom.io | `ENTITY.email` |
| Broker names | One spelling per broker in all languages (`IC Markets`, `VT Markets`, `EC Markets`, `Gate.io`, `KuCoin`). Live mixes `VTMarkets`/`VT Markets` and `ECMarkets`/`EC Markets` | T2 data `name` field |

## 11. Content structure for answer engines

- **Answer first.** Under the H1, put one paragraph (≤ 50 words) that answers the page's main question with the key number and date. Mark it `data-speakable` / class `key-answer` and pass `speakable: '.key-answer'` to `seoHead`.
- **Headings.** One H1. H2s phrased as the questions users ask. No level skips (H2 → H4).
- **Tables.** Put every comparison number in a real `<table>` with `<caption>`, `<th scope>` and units in the headers ("USD/lot").
- **Dates.** Show "Cập nhật {dd/mm/yyyy}" / "Updated {Mon d, yyyy}" near the top. It equals `dateModified`.
- **Sources.** Make the sources section a list of links at the end, with the same URLs passed as `citations` in `article()`.
