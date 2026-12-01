# QA report: final build (2026-12-01)

Run by the qa-build agent (port 4341). This was the only full build. Every number below comes from the final build, after
all fixes in §9. Logs are in `docs/research/QA/final-2026-12-01/`.

## 1. Summary

| Check | Result |
|---|---|
| Full build (`node build.mjs`) | **1,885 pages**, 0 module errors, 0 duplicate routes, about 20 s |
| Route coverage vs `docs/routes.json` | **758 / 758** routes present (0 missing) |
| Internal link check (href, src, srcset, poster, data-src over 2,291 HTML files incl. the AI hub) | **348,269 refs, 0 broken** |
| GEO post-build | 967 Markdown twins, 613 noindex pages skipped, `llms.txt` + `llms-full.txt` + `{vi,en}/llms.txt`, 3 sitemaps, `robots.txt` |
| Sitemap / llms.txt URLs resolving locally | 967 / 967 sitemap URLs, 1,934 / 1,934 llms links |
| SEO self-test (`scripts/seo/check.mjs`) | **50 passed, 0 failed** |
| SEO dist check (`--dist dist`, 1,872 main-site pages) | **0 errors**, 3,053 warnings (all of the allowed kinds, §4) |
| AI hub (`scripts/geo/generate.mjs` + `validate.mjs`) | **OK: all checks passed**. 16,320 Q&A records (VI 6,932, EN 9,388), 415 pages, 138,880 fact refs, 140,278 numbers and 18,770 derivations re-verified, 6,472 links |
| Parity suites (7) | **all pass**, see §5 |
| Console-error and 375 px overflow sweep (70 pages × 375 + 1440) | **0 uncaught page errors, 0 pages with horizontal overflow**. 14 console errors, all expected no-backend 404s (§6) |

## 2. Pipeline run

```bash
node scripts/make-routes.mjs                     # 758 routes
node build.mjs                                   # built 1885 pages -> dist/
node src/lib/geo.mjs dist --sitemaps --robots    # 967 twins, llms*, sitemaps, robots.txt
node scripts/geo/generate.mjs && node scripts/geo/validate.mjs
node scripts/geo/mount.mjs                       # ai/ -> dist/ai/ (40 MB), /ai/index.html -> html/index.html
```

- `dist/` is 719 MB, mostly images.
- `geo.mjs` warns that it overwrites the `robots.txt` copied from `public/`. That is expected.
  - `public/robots.txt` is only a fallback for builds that skip the GEO step.
- The AI hub lives at `/ai/` until its subdomain is chosen. It uses relative links only.
  - Its canonicals point at `GEO_HUB_BASE`, which defaults to `https://compare.backcom.io`.

## 3. Route coverage and links

Tool: `devtools/qa-final-links.cjs`. Output: `links.json`.

- All 758 routes resolve, including the extra routes added by `make-routes.mjs`:
  - `/vi/canh-bao-rui-ro` and `/en/risk-warning`;
  - the thank-you pages;
  - `/{vi,en}/go/{telegram,zalo,whatsapp}`.
- Internal references: 0 broken. Canonical and alternate `<link>`s are skipped, because those are absolute production URLs by
  design.
- Two absolute `https://backcom.io/...` links have no local page. Both are on `/vi/su-kien-san`:
  - `/vi/bybit-airdrop-nhan-thuong-20-khi-tao-tai-khoan-bybit`
  - `/vi/su-kien-bybit-moi-ban-be-nhan-bonus-bybit`
  - These are posts the source links to but does not list in its sitemap (PROMO-31, accepted by T3 and T0's redirect map).

## 4. SEO / GEO

**Dist check.** `node scripts/seo/check.mjs --dist dist` returned 0 errors on 1,872 pages. `dist/ai/` and `dist/styleguide/`
are excluded on purpose:

- the hub is a separate origin, checked by `validate.mjs`;
- the styleguide is an internal page (noindex, Disallowed in robots.txt).

Warnings by kind:

| Count | Warning | Status |
|---:|---|---|
| 971 | title > 60 chars | cloned article titles (the source has them too) |
| 759 | `<img>` without width/height | cloned copy and shared header/footer images |
| 319 | heading level skips | cloned copy |
| 309 | images without `loading` | mostly shared header/footer images (T0) |
| 188 / 121 | no vi / no en alternate | pages that exist in one language only (EN-only exchanges, VI-only programs, untranslated posts) |
| 164 + 154 | Person `author` without `url` | historical public-domain book authors in the library; no sourced URL exists |
| 66 | title < 30 chars | short cloned titles |
| 2 | description < 50 chars | short cloned descriptions |

**Twins.** Spot checks of `/vi/broker/exness.md`, `/en/tools/position-size-calculator.md` and `/vi/xm-lucky-draw.md`:

- calculator inputs, tab labels and buttons are gone;
- rate tables, steps and FAQ remain;
- front matter says `publisher: BackComTrader`.

**JSON-LD.** On every page:

- Organization and WebSite are named **BackComTrader**, with `alternateName` ["Backcom.io", "Backcom", "BackCom"];
- the logo is the 512 px tile;
- there is no Review or Rating anywhere (the checker rejects them).

## 5. Parity suites (one server, `http://localhost:4341`, final build)

| Suite | Result | Notes |
|---|---|---|
| `parity-home-static.cjs` | **294 / 294** | HS-001…HS-058, every test vector (calculator, compare, consult form, payload, responses, theme, consent, …) |
| `parity-brokers.cjs` | **82 / 82** | TV-001…TV-030, BRK rules, SEO-1…SEO-8 |
| `parity-promos.cjs` | **249 / 249** | PROMO-01…34, routes, persistence, responsive at 4 widths, SEO |
| `parity-tools.cjs` | **321 / 321** | test vectors 142 / 142 |
| `parity-blog.cjs` | **53 pass, 0 fail, 1 manual** | the manual item is a visual TOC highlight check, done by screenshot in the blog task |
| `parity-chart.cjs` | **125 / 125** | perf: 5,000 bars + 9 indicators, rebuild 150 ms, frame median 16.7 ms, p95 16.8 ms; no Turtle requests; no page errors |
| `parity-library.cjs` | **91 / 91** | R-HUB-1…9, R-THEME, R-RESP, R-PTR, reader, Mackay, VI summaries |
| **Total** | **1,215 automated checks pass, 0 fail** | |

Every suite aborts non-localhost requests or mocks `/api/*`. Nothing was sent to backcom.io.

**First pass, before the harness updates.** Run against the same build:

| Suite | First pass | Why it failed |
|---|---|---|
| home-static | 284 / 294 | theme-color and brand copy |
| brokers | 75 / 82 | brand in the vectors |
| tools | 316 / 321 | candlestick golden SVG colours |
| chart | 124 / 125 | magnet test, see below |

Every one of those failures was a deliberate re-skin difference or a flaky test, not a regression.

**Harness changes.** The harnesses now apply the binding re-skin to the expected values. Logic, numbers and geometry are
still compared as captured.

- **home-static:** theme-color `#08090b` → `#0B0B0C` and `#eff1ea` → `#F6F5F1`; brand strings "Backcom" / "Backcom.io" →
  "BackComTrader" in HS-009, HS-011, HS-014 and HS-042.
- **brokers** and **blog:** the captured vectors are read through the same rename regex as `src/config/brand.mjs`
  (`LEGACY_RE`). The blog harness's own brand literals were updated too.
- **tools:** the candlestick golden SVGs are compared with fill, stroke and style attributes dropped. Colours are theme
  tokens now; geometry and structure still match exactly.
- **chart, C-DRAW-2 (magnet):** the test clicked 6 px *below* the bar high. On live data the close was 3 px from the click,
  so the magnet correctly snapped to the close. The test now clicks 6 px *above* the high, where no other O/L/C value can
  be nearer. `devtools/qa-final-magnet.cjs` reproduces this.

## 6. Console errors and overflow sweep

Tool: `devtools/qa-final-sweep.cjs`. Output: `sweep.json` and `sweep.txt`.

**Pages.** 70 representative pages, each at 375 × 812 and 1440 × 900:

- home and static pages, legal pages and `/go/*`;
- broker and exchange hubs and detail pages, compare;
- all promos and all tools, chart VI + EN;
- blog hub, category, author and 4 articles;
- library hub, books, book, chapter, article and contact;
- 404, styleguide, and 4 AI-hub pages.

**Results:**

- Uncaught page errors: **0**
- Horizontal overflow at 375 px: **0 pages**
- Failed local requests or console errors: **14**, all expected without a backend:
  - `GET /api/post-rating?path=…` (404) on 5 broker/exchange detail pages × 2 viewports. The rating block falls back to the
    stored score (`src/api/brokers.md`, `src/api/blog.md`).
  - `GET /api/econcal/week.json` (404) on `/vi/tools` and `/en/tools` × 2. "Market right now" falls back to the build-time
    snapshot (`src/api/tools.md`).
  - These are the same-origin calls the source makes. They go away once the backend serves those routes.
- External requests aborted by the sweep: 132. That noise comes from blocking third parties and is not counted.

## 7. AI comparison hub

- Regenerated with `node scripts/geo/generate.mjs` and validated: all checks passed.
- Mounted at `dist/ai/`.
- BackCom's own entity is displayed as **BackComTrader** in names, headings, answer prose, summaries, `llms.txt` and JSON-LD.
  `alternateName` keeps "Backcom.io".
- Facts are unchanged. Quoted fact values that contain the old name stay verbatim, for example the payout schedule
  "40% every Monday from Backcom.io", and the website and source URLs stay as captured.
- The "is X the same as Backcom.io?" questions keep the old name, because that is what people search for. Their answers say
  "BackComTrader (formerly Backcom.io)".

## 8. Owner decisions and open items (not fixable by QA)

1. **"Backcom" as a generic Vietnamese word.** In VI copy, "Backcom" also means "rebate" ("Nhận Backcom 100%",
   "Backcom Exness"). The site-wide rename turns it into the brand:
   - the VI home title reads "BackComTrader Forex – Hoàn Tới 100% Hoa Hồng IB | BackComTrader";
   - 31 pages have the brand twice in `<title>` (12 VI library, 9 VI broker, plus a few static pages);
   - video titles read "Nhận BackComTrader 100%".
   - Fixing this needs a generic-term exception in `brandText` (src/config/brand.mjs) or reworded VI copy, and the owner has
     to choose which.
2. **Partner count copy.** VI home says "Hỗ Trợ 10+ Sàn Forex" (forex count from data). Every generic phrase says 19+.
3. **Analytics.** GA4-lite is not shipped. The Meta Pixel queue starts after marketing consent and loads only on non-local
   hosts.
4. **Raster art still shows the old wordmark.** About 3,000 recoloured article covers, tool screenshots, promo banners, and
   the LamboEA app screenshots ("Backcom.io") need new artwork.
5. **Real accounts keep their names.** Telegram group names ("Backcom.io Trading Club") and the t.me handles are real
   accounts. The visible labels are renamed; the accounts themselves still say Backcom.
6. **Domain.** `ORIGIN` / `BRAND.domain` are still `backcom.io` (canonicals, twins, sitemaps) until the new domain is bought.
   The Turnstile site key only works on backcom.io.
7. **Brokers data.** ECMarkets, Ultima, VT Markets and 8 exchanges have no sourced official URL in `src/data/brokers.json`.
   They are emitted as Brand nodes.
8. **Test lead.** The 2026-12-01 test lead (HS-059) still has to be deleted on the backcom.io side.
9. **Stale QA scripts.** `devtools/QA2-library-*.cjs` and `QA2-chart-interact.cjs` test the old hub UI and collapsed indicator
   lists. They are superseded by `parity-library.cjs` and `parity-chart.cjs`, and were not run.
10. **Backend.** Every `/api/*` route in `src/api/*.md`, plus real 302s for `/{lang}/go/*`. See README "What needs a backend".

## 9. Fixes made in this QA pass

| File (owner) | Fix |
|---|---|
| `src/lib/seo.mjs` (S1) | `ENTITY.name` → `BRAND.name` (BackComTrader), legacy names as `alternateName`, entity prose, editorial name, robots header, logo → `icon-512.png` (512 px). `formatTitle` no longer appends the brand when the title already names it in a legacy spelling. Added `serviceType` + `provider` to the `financialService` OfferCatalog and `serviceType` to `comparisonTable` rows (removed 121 warnings). Added `inLanguage` + `bookFormat` to the chapter `isPartOf` Book, and `url` to software Offers. |
| `src/lib/geo.mjs` (S1) | (1) A `$1` back-reference bug in the twin header: a description containing "$100" corrupted the H1, for example in `xm-lucky-draw.md`. It now uses a function replacer. (2) Linked images `[![alt](src) text](href)` were broken in 662 twins because the image's `](` was escaped. Fixed, and brackets are stripped from alt text. (3) The publisher and link-text suffix follow the entity name. |
| `scripts/seo/check.mjs` (S1) | Self-test expectations updated to the new brand. The dist mode skips `dist/ai/` (separate origin) and `dist/styleguide/` (internal, noindex). |
| `scripts/geo/generate.mjs` (G3) | BackCom's entity is displayed as BackComTrader (name, aliases, summaries, prose). Facts and quoted values are unchanged. |
| `scripts/geo/mount.mjs` (new, QA) | Copies `ai/` to `dist/ai/` and adds the `/ai/` index redirect. |
| `scripts/serve.mjs` (T0) | MIME types for `.md`, `.jsonl`, `.webmanifest` and `.pdf`. |
| `src/pages/brokers/index.mjs` (T2) | The 9 `/vi/exchange/*` redirect stubs get a self canonical and `lang="vi-VN"`, the same pattern as the blog stubs. They were the last 9 SEO errors. |
| `assets/css/consult.css` (T0/T1) | The last lime glow (`#8dff08b3` on the consult submit button) now uses the gold `--color-cta` token. |
| `devtools/parity-{home-static,brokers,tools,blog,chart}.cjs` | Re-skin-aware expectations and the deterministic magnet test (§5). |
| `devtools/qa-final-{links,sweep,magnet}.cjs` (new, QA) | Route and link checker, console/overflow sweep, and the magnet diagnostic. |
| `README.md` (new) | Project README. |
