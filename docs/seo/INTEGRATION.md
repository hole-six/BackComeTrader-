# SEO/GEO integration: wiring the helpers into the page modules

This is for the integration phase, after the build team (T0–T7) has finished its pages. It covers:

- the helpers: `src/lib/seo.mjs` and `src/lib/geo.mjs`;
- the spec: `docs/seo/SPEC.md`;
- the checker: `scripts/seo/check.mjs`;
- the baseline: `docs/seo/AUDIT.md` §7.

Each step names the file, its owner and the exact change. None of these edits were made by S1, because the files belong to their tickets.

## 0. Pipeline (after integration)

```bash
node build.mjs                                   # page modules -> dist/
node src/lib/geo.mjs dist --sitemaps --robots    # .md twins, llms.txt, llms-full.txt, {lang}/llms.txt, sitemaps, robots.txt
node scripts/seo/check.mjs                       # unit self-test of seo.mjs + geo.mjs (50 checks)
node scripts/seo/check.mjs --dist dist --quiet   # every built page; exit 1 on any error
```

Integration is done when:

- the `--dist` run has **0 errors**;
- warnings are limited to `img` width/height, heading skips on cloned copy, and `faq` on pages whose copy the owner has not yet aligned.

Useful filters:

- `--only=/vi/broker` checks one section;
- `--json` gives machine output;
- `--strict` fails on warnings too.

In Git Bash, prefix commands that use `--only=/…` with `MSYS_NO_PATHCONV=1`. Otherwise the path is rewritten.

## 1. The one pattern every page module uses

```js
import { applySeo, breadcrumbs, faqPage /* + the builders for this page type */ } from '../../lib/seo.mjs';

const html = ctx.renderPage({ lang, url, title, description, body, css, js, alternates, chrome, bodyClass });
return {
  url,
  html: applySeo(html, {
    lang, url, title, description, alternates,           // the same values given to renderPage
    image, imageAlt, imageWidth, imageHeight,             // absolute or root-relative; omit -> brand OG image
    type: 'website' | 'article',                          // og:type (+ article:* tags)
    published, modified, author, section, tags,           // articles / dated pages
    pageType: 'WebPage' | 'CollectionPage' | 'ItemPage' | 'AboutPage' | 'ContactPage' | 'ProfilePage',
    breadcrumbs: [{ name, url }, …, { name: currentName, url }],   // home crumb is added automatically
    schema: [ /* page nodes, see §3 */ ],
    speakable: '.key-answer',                             // optional: answer-first paragraph
    replaceJsonLd: true,                                  // drop the module's old ad-hoc <script type=ld+json>
    robots: 'noindex,follow',                             // only for noindex pages
  }),
};
```

What `applySeo()` does:

1. It removes every head tag it is about to set (title, description, canonical, all hreflang, all `og:*`, `twitter:*`, `article:*`, robots), whatever `layout.mjs` printed.
2. It inserts the full set, including x-default, an absolute og:image and the `text/markdown` alternate.
3. It inserts **one** JSON-LD `@graph`: Organization, WebSite, WebPage, BreadcrumbList, then your `schema`.

The result does not depend on future layout changes.

`seoHead(page)` is an alternative: pass its output as renderPage's `head:`. It prints only the tags that `LAYOUT_OWNS` (in seo.mjs) says the layout does not print. Use it only if `applySeo` cannot be used, and keep `LAYOUT_OWNS` in sync with `layout.mjs`.

Rules that apply to every module:

- Do not hand-write `<script type="application/ld+json">` any more. Build the nodes with the helpers so `graph()` can merge `@id`s and reject ratings.
- Keep the visible title, description and H1 exactly as cloned. For new pages, use `formatTitle()`.
- Wrap the page content in `<main id="main">` (the layout contract). `geo.mjs` builds the twin from `<main>`.
- Add `data-md-skip` to interactive or noisy blocks inside `<main>`: calculators' input forms, tab buttons, CTA banners, sliders, "copy code" buttons, chart canvas wrappers. Result tables and text stay.
- Use the data files for numbers (rates, counts, dates). Never type a number into JSON-LD by hand.

## 2. Shared / foundation changes (T0 and the orchestrator)

| # | File (owner) | Change | Why |
|---|---|---|---|
| 0.1 | `src/layout/layout.mjs` (T0) | Line 24: make `OG` absolute: `https://backcom.io/assets/img/brand/og-home-vi.jpg` / `-en.jpg` | 407 pages currently get a relative `og:image` (AUDIT §7). `applySeo` fixes pages that use it; this fixes the rest. |
| 0.2 | `src/layout/layout.mjs` (T0) | Optional: add `<link rel="alternate" type="text/markdown" href="https://backcom.io${url}.md">` when the page is indexable | Twin discovery on pages that do not call `applySeo` |
| 0.3 | `public/robots.txt` (T0) | Replace it with the output of `robotsTxt({ disallow: ['/api/', '/styleguide'] })`, or delete it and let `geo.mjs --robots` generate it | AI-crawler policy, SPEC §6 |
| 0.4 | `public/llms.txt` (T0) | **Delete it.** `geo.mjs` generates `/llms.txt` after the build with the same entity text plus absolute `.md` links for every page. If T0 keeps it, the CLI overwrites `dist/llms.txt` and prints a warning. | Single source; the T0 file uses relative links |
| 0.5 | `src/pages/system/sitemap.mjs` (T0) | Delete it, or keep it only as a fallback. `geo.mjs --sitemaps` overwrites its output with indexable-only URLs, real `lastmod` dates, hreflang and images. To keep a module instead, rewrite it with `sitemapXml()`, using the per-page `updated` dates from the data (never `new Date()`). | AUDIT §7: every lastmod is currently the build date |
| 0.6 | `src/pages/system/notfound.mjs` / `styleguide.mjs` (T0) | Pass the result through `applySeo(html, { url, title, robots: 'noindex,follow', markdownTwin: false })` | Keep both out of the index, the twins and the sitemaps |
| 0.7 | `build.mjs` (orchestrator) | Optional, only if modules emit twins themselves: add `\|\| url.endsWith('.md')` to the raw-file extension test on line 39 | `geo.mjs` post-build does not need this |
| 0.8 | Logo (T0) | Add a ≥ 512 px square logo tile (the live site has `/brand/kit/backcomio-icon-tile-dark.png`, 1024×1024), then set `ENTITY.logo` in seo.mjs to it | Organization logo; 180 px works but is small |

## 3. Per page module

Every row uses the §1 pattern. "Remove" means delete the module's current ad-hoc JSON-LD (`replaceJsonLd: true` also removes it from the output).

### T1: `src/pages/home/home.mjs` (home + static pages)

- **Today:** line 438 sends `head: <meta og:image> + FAQPage JSON-LD`. Static pages are built from `PAGES` in `_shared.mjs`.
- **Change:** call `applySeo` with `image: m.og` and `replaceJsonLd: true`, and the per-page settings below.

| Page key | pageType | breadcrumbs | schema |
|---|---|---|---|
| home | `WebPage` | none | `financialService({ lang, url, feesUrl: \`/${lang}/broker\`, brokers: brokersFromData })`, `faqPage(faq)` |
| about-us | `AboutPage` | [Về chúng tôi / About] | `financialService({ lang, url: \`/${lang}\` })` |
| contact-us | `ContactPage` | [Liên hệ / Contact] | none |
| dang-ky-hoan-phi / rebate-signup, vip, partner, referral | `WebPage` | [name] | `howTo({ url, name, steps })` when the page shows numbered steps |
| privacy, terms, risk, cookie, brand-assets, media-kit | `WebPage` | [name] | none |
| forex, crypto, copy-trading, community | `WebPage` | [name] | `itemList(brokers or links shown)` |

- `brokersFromData` = `[{ name, url }]` read from `src/data/brokers.json`. This is the same list the page shows, so the partner count is never hard-coded.

### T2: `src/pages/brokers/index.mjs` (hubs, broker pages, exchange pages, compare)

- **Today:** line 24 re-emits the live JSON-LD (`p.head.ld`). That includes **`Review` + `Rating 4.8`**, relative `image` URLs and Organization nodes without name/url. Exchange pages also print a second meta description.
- **Change:**
  1. Stop emitting `p.head.ld`.
  2. Remove the extra `<meta name="description">` from `head`.
  3. Call `applySeo` with `replaceJsonLd: true`:

| Page | pageType | breadcrumbs | schema |
|---|---|---|---|
| `/{lang}/broker`, `/{lang}/exchange` | `CollectionPage` | [Sàn forex / Forex brokers] | `itemList(rows.map(r => ({ name: r.name, url: r.url })), { url, name })`, `comparisonTable({ url, name, columns: [{ key:'gold', label:'XAUUSD', unit:'USD/lot' }, { key:'payout', label: lang==='vi'?'Lịch trả':'Payout' }, …], rows, sources: rows.map(r => r.url), dateModified })`, `faqPage(visibleFaq)` |
| `/{lang}/broker/{slug}`, `/{lang}/exchange/{slug}` | `ItemPage` | [Hub name, Broker name] (VI crumb text in Vietnamese: today the VI JSON-LD says "Brokers") | `rebateOffer({ lang, url, broker: { name, website, logo, type }, code, payout, rates: rateTable.map(x => ({ name: \`${x.symbol} ${x.account}\`, value: x.rebate, unit: 'USD/lot' })), checked, source: url })`, `howTo({ url, name: 'Mở tài khoản …', steps })`, `howTo({ url, name: 'Đã có tài khoản …', steps })` (pass `id: 'howto-link'` so the second HowTo gets its own `@id`), `faqPage(visibleFaq)`, and optionally `article({ type:'Article', url, headline: guideTitle, author: { slug:'jack', name:'Jack Lambo', jobTitle:'Founder' }, datePublished, dateModified, image: guideImages })` |
| `/{lang}/so-sanh-hoan-phi-cac-san` | `WebPage` | [So sánh / Compare] | `comparisonTable(...)` (numbers in properties, not in names), `article({ type:'Article', author:'backcom', … })`, `faqPage(visibleFaq)` |

Notes for T2:

- `visibleFaq` = only the Q&A pairs rendered on the page. The live JSON-LD FAQ (12 items) differs from the visible FAQ. Use the visible one, or render the JSON-LD items as a visible FAQ block.
- All image URLs passed to the helpers may be root-relative, because the helpers make them absolute.
- Use one spelling per broker name across VI/EN (`VT Markets`, `EC Markets`, `IC Markets`, `KuCoin`); SPEC §10.

### T3: `src/pages/promos/*.mjs`

- **`_shared.mjs`:** replace `breadcrumbLd(lang, list)` with breadcrumbs passed to `applySeo`, mapped as `list.map(it => ({ name: it.text, url: it.href }))`. Once every caller has moved, `breadcrumbLd` can be deleted.
- **`bonus.mjs`:**
  - hub: `pageType: 'CollectionPage'`, `schema: [itemList(promos)]`;
  - detail (line 126): replace `faqLd` with `faqPage(faq.items)`, and add `promotion({ url, name: m.title, description: m.description, image, validFrom, validThrough, seller: { name: brokerName, url: \`/${lang}/broker/${brokerSlug}\` } })`.
  - An ended promo then gets `availability: Discontinued` automatically.
- **`xm-lucky-draw.mjs`, `exness-turbo.mjs`:** same as a bonus detail page.
- **LamboEA (when built):**
  - hub: `itemList(bots)`;
  - bot: `softwareApplication({ url, name, description, category: 'FinanceApplication', subCategory: 'Expert Advisor (MT5)', features })`.
  - Never put performance or return figures in JSON-LD.

### T4: `src/pages/tools/_shared.mjs` (one renderPage call, line 93, for all tools)

- Add an `seo` field to each tool's config and call `applySeo` once in `_shared.mjs`:
  - tool: `pageType: 'WebPage'`, `breadcrumbs: [{ name: toolsHubName, url: \`/${lang}/tools\` }, { name, url }]`, `schema: [softwareApplication({ url, name, description, features }), faqPage(visibleFaq), howTo(...)]`. Include `howTo` only if steps are shown.
  - hub `/{lang}/tools`: `CollectionPage` + `itemList(tools)`.
- Mark the calculator form, controls and the live widgets with `data-md-skip`. Keep the explanation text and the example tables.

### T5b: `src/pages/blog/_article.mjs`, `_listing.mjs`, `blog.mjs`

- **`_article.mjs` lines 279–300:** replace the hand-built `ld` array with `schema: [article({ type: 'BlogPosting', url, headline: p.title, description: p.description, image: p.cover, datePublished: p.published, dateModified: p.updated, author: authorObj || 'backcom', section: p.category, keywords: p.tags, citations: externalSourceLinks }), faqPage(p.faq)]`, plus `breadcrumbs: [{ name: blogName, url: \`/${lang}/blog\` }, { name: categoryName, url: categoryUrl }, { name: p.title, url }]`, `type: 'article'`, `published: p.published`, `modified: p.updated`, `section: p.category`, `tags: p.tags`.
- **`_article.mjs` line 305 (title):** live articles have **no** brand suffix. Use `p.seoTitle || p.title` as is. If you want the suffix, use `formatTitle(p.seoTitle || p.title)`, which adds ` | Backcom.io` only when the result stays ≤ 60 characters (1,316 titles are over 60 today).
- **`blog.mjs` line 33:** wrap the page in `applySeo` (it already passes `r.head`). Pass `replaceJsonLd: true` once `_article.mjs` stops emitting its own JSON-LD.
- **Listings (`_listing.mjs`):**
  - blog hub and categories: `pageType: 'CollectionPage'`, `schema: [itemList(postsOnThisPage.map(p => ({ name: p.title, url: p.url, image: p.cover })), { url })]`;
  - `/page/N`: same, with self canonical.
- **Author pages:** `pageType` is set by `profilePage()`. Use `schema: [profilePage({ url, name: title, author: authorJsonEntry })]` and `type: 'profile'`. `author.slug === 'backcom'` becomes the editorial Organization automatically.

### T6: `src/pages/chart/chart.mjs` (line 209)

- Call `applySeo` with `pageType: 'WebPage'`, `breadcrumbs: [{ name: toolsHub, url: \`/${lang}/tools\` }, { name: I18N[lang].title, url }]`, and `schema: [softwareApplication({ url, name, description, features: ['Candlestick, Heikin-Ashi, line', 'SMA, EMA, Bollinger, VWAP, RSI, MACD, Stochastic, ATR', 'Drawing tools', 'XAUUSD, Forex, indices, crypto'] })]`.
- Put a short `<main>` text block (what the chart does, data sources, keyboard shortcuts) outside the canvas, so the twin has content. Mark the canvas wrapper `data-md-skip`.

### T7: `src/pages/library/index.mjs`

| Page | Change |
|---|---|
| Hub (line 233) | `pageType: 'CollectionPage'`, `schema: [itemList(books.map(b => ({ name: b.title, url: bookUrl(lang, b), image: b.cover.src })), { url })]` |
| Book (line 304) | Replace the inline `ld` with `schema: [book({ url, lang, book, chapterUrl: (n) => chapterUrl(lang, book, n) })]`, `pageType: 'ItemPage'`, `type: 'book'`, `breadcrumbs: [{ name: libName, url: \`/${lang}/library\` }, { name: book.title, url }]` |
| Chapter (line 461) | `schema: [chapter({ url, book, chapter: ch, bookUrl: bookUrl(lang, book) })]`, `breadcrumbs: [lib, book, chapter]` |
| Reader copy of a post (line 490) | Keep `noindex,follow`. With `applySeo`, pass `robots: 'noindex,follow', markdownTwin: false`. Keep the `rel=alternate title=original` link (applySeo leaves links without hreflang/type alone) |

## 4. After wiring: verify

1. Run `node scripts/seo/check.mjs`. It must report 50 passed.
2. Run `node build.mjs && node src/lib/geo.mjs dist --sitemaps --robots`.
3. Run `node scripts/seo/check.mjs --dist dist --quiet` and fix every `E` line. The most likely ones:
   - `[jsonld] … Review is not allowed`: T2 still emits the live JSON-LD.
   - `[og] og:image not absolute`: the page did not go through `applySeo` and T0 step 0.1 is not done.
   - `[hreflang] not reciprocal`: the VI and EN alternates of a pair disagree; fix the `alternates` map.
   - `[entity] BackCom Organization uses @id …`: a hand-written Organization node; use `organization()` or `ref(ENTITY.id)`.
4. Spot-check three twins (`dist/vi/broker/exness.md`, `dist/en/tools/position-size-calculator.md`, one article). The numbers in the twin tables must match the page. Tab labels, buttons and calculator inputs must be gone (add `data-md-skip` where they are not).
5. Validate one page of each type in Google's Rich Results Test and validator.schema.org after deploy. Locally, `check.mjs` covers shape, required properties, dates, absolute URLs, `@id` consistency and the ban on ratings.

## 5. Open items for the owner (not decidable by integration)

| Item | Where | Needed |
|---|---|---|
| Exness partner tier: VI "Kim cương" vs EN "Brilliant" | broker page copy and meta | One verified value for both languages |
| Partner count: "15+" (EN home), "19+" (about), "10+" (VI home) | home/about copy | Accept "computed from data" (currently 19 = 10 brokers + 9 exchanges) |
| Ratings 4.8/5 on broker pages | live JSON-LD | Confirm removal (DECISIONS forbids invented ratings; Google ignores self-serving reviews) |
| AI training crawlers | robots.txt | Default allow (GEO goal). Switch with `--robots=disallow-training` |
| Superlatives in visible copy ("Leading", "hàng đầu") | home/about copy | Keep visible (clone) or soften. They are kept out of JSON-LD and llms.txt either way |
| "$8.2M+ paid / 10K+ traders" | home | Add an "as of" date if it should appear in JSON-LD or twins |
