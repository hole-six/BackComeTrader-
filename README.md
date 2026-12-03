# BackComTrader (backcom.io rebuild)

A static rebuild of **backcom.io**, a forex and crypto trading-rebate site, in plain HTML, CSS and vanilla JS. It covers
Vietnamese and English, every route in `docs/routes.json` (758 routes, 1,885 generated pages), and is re-skinned to the new
**BackComTrader** brand: gold on graphite, with backcom.io's own layout, spacing, type and motion kept.

On top of the clone it adds:

- a trading **chart app** at `/{lang}/tools/chart`;
- a **reading hub** at `/{lang}/library`;
- a GEO/SEO layer: JSON-LD, Markdown twins, `llms.txt` and sitemaps;
- an **AI comparison hub** (`ai/`, mounted at `/ai/`) built from a sourced facts dataset.

The chart app and the reading hub are modelled on app.turtletrading.vn's behaviour but rebuilt from scratch. No Turtle
code, text or assets are used.

The binding decisions are in `docs/DECISIONS.md` and the architecture contract is in `ARCHITECTURE.md`. The latest QA numbers
are in `docs/QA-REPORT.md`.

## Requirements

- Node 24 (zero-dependency build; the system Node 24.15 works).
- For the test suites only: Playwright 1.61 with Chromium, already installed in `devtools/node_modules`.
- For REA only: the portable Node 24.23 plus rea-agents, called through `bash devtools/rea.sh` (see below).

## Build and serve

The full pipeline, run from the project root:

```bash
node scripts/make-routes.mjs                     # docs/routes.json from the backcom.io sitemaps + app/extra routes
node build.mjs                                   # wipes dist/ and renders every src/pages/**/*.mjs module
node src/lib/geo.mjs dist --sitemaps --robots    # Markdown twins (.md), llms.txt, llms-full.txt, sitemaps, robots.txt
node scripts/geo/generate.mjs                    # AI comparison hub -> ai/
node scripts/geo/validate.mjs                    # hub checks (facts, numbers, links); must print "OK: all checks passed"
node scripts/geo/mount.mjs                       # copy ai/ -> dist/ai/ (served at /ai/)
node scripts/serve.mjs 4341                      # http://localhost:4341  (/vi, /en, /ai/html/index.html)
```

Notes:

- Run `geo.mjs` **after** every full build. Without it, `dist/` has no sitemap or `llms.txt` (the old
  `public/llms.txt` and the sitemap module are retired), and `public/robots.txt` is left unpatched.
- A partial build keeps the rest of `dist/`: `MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/brokers`. In Git Bash,
  keep `MSYS_NO_PATHCONV=1` on any command whose argument starts with `/`.
- `dist/` is plain static files. Any static host works. Serve `.md` as `text/markdown` and `.webmanifest` as
  `application/manifest+json`.

## Folder map

| Path | What it holds |
|---|---|
| `build.mjs` | Static site generator. Every page module exports `default async (ctx) => [{ url, html }]`. |
| `src/layout/` | `layout.mjs` (`renderPage`, the frozen page shell), `chrome.mjs` (header, footer, drawer, consult modal), `nav-data.mjs`, `logo.mjs`, `redirects.mjs` (backcom.io server redirects applied to page bodies). |
| `src/config/brand.mjs` | The BackComTrader brand constants plus `brandText` / `brandHtml`. The layout runs the visible-text rename on every page. |
| `src/pages/` | One folder per area: `home` (home, static and legal pages, `/go/*`), `brokers` (forex brokers, exchanges, compare), `promos`, `tools`, `blog` (articles, categories, authors), `chart`, `library`, `system` (404, styleguide). |
| `src/data/` | JSON the pages render from: `brokers.json`, `promos/`, `tools/`, `library/`, `{vi,en}/posts/*.json` (articles), `{vi,en}/static/`, `geo/entities/` (sourced facts for the AI hub). |
| `src/lib/seo.mjs`, `src/lib/geo.mjs` | SEO helpers (`applySeo`, JSON-LD builders, one entity definition) and the GEO post-build (twins, llms, sitemaps). Spec: `docs/seo/SPEC.md`, wiring: `docs/seo/INTEGRATION.md`. |
| `src/api/*.md`, `src/api/blog-rating.mjs` | API contracts for the future same-origin backend, plus a reference handler for `/api/post-rating`. |
| `assets/` | `css/` (`tokens.css`, `base.css`, `components.css`, `pages/*`), `js/` (`core.js`, `pages/*`), `fonts/`, `img/` (`brand/`, `icons3d/` Muse gold set, per-area images), `vendor/`. |
| `public/` | Copied to the dist root as-is: favicon, webmanifest, fonts, and a fallback robots.txt. |
| `ai/` | Generated AI comparison hub: `data/` (entities.json, qa.jsonl with 16k Q&A records, comparisons.json), `md/`, `html/`, `llms.txt`. |
| `scripts/` | `make-routes.mjs`, `serve.mjs`, `scrape-posts.mjs` (article scraper), `seo/check.mjs`, `geo/{generate,validate,mount}.mjs`. |
| `devtools/` | Dev-only Playwright tooling, not shipped: extraction scripts per ticket (`T0-*` … `T7-*`), REA helpers (`rea-*.cjs`, `rea.sh`), parity suites (`parity-*.cjs`) and QA scripts (`qa-*.cjs`). |
| `docs/` | `DECISIONS.md`, `INTEGRATION-TODO.md`, `REA.md`, `routes.json`, `QA-REPORT.md`, `seo/`, `brand/` (BRAND.md, tokens-v2, logo, Muse icon mapping), `research/` (per-ticket notes, screenshots and REA ledgers). |

## How a page is made

1. A module in `src/pages/<area>/` reads its JSON from `src/data/`.
2. It renders the body and calls `ctx.renderPage({ lang, url, title, description, body, css, js, alternates, chrome })`.
3. It passes the result through `applySeo(html, {...})` from `src/lib/seo.mjs`. This sets the canonical, hreflang, OG and
   Twitter tags and one JSON-LD `@graph`.

Rules every module follows:

- Page CSS uses the tokens in `assets/css/tokens.css`. Never raw hex.
- Interactive widgets carry `data-md-skip` so the Markdown twin keeps only the content.
- No self-scored ratings or `Review` markup.

## Regenerating data

All data was captured from backcom.io on 2026-12-01. The scripts below re-read the saved captures under `docs/research/`
(offline) unless a flag says otherwise. Run them from `devtools/` unless noted.

| Data | Command | Output |
|---|---|---|
| Routes | `node scripts/make-routes.mjs` (root) | `docs/routes.json` (reads `docs/research/sitemaps/{vi,en}.xml`) |
| Articles, authors, blog index, post images | `node scripts/scrape-posts.mjs [--force] [--refetch] [--only=slug] [--repair]` (root) | `src/data/{vi,en}/posts/*.json`, `authors.json`, `blog-index.json`, `assets/img/posts/` |
| Home page | `node T1-homedata.cjs vi` / `en` | `src/data/{lang}/static/home.json` |
| Static pages | `node T1-staticdata.cjs [key…]` | `src/data/{lang}/static/<key>.json` |
| Brokers and exchanges | `node T2-extract.cjs`, then `node T2-css.cjs` and **`node reskin-pages-b.cjs`** (re-applies the gold palette to the regenerated CSS) | `src/data/brokers.json`, `assets/css/pages/brokers.css` |
| Promos | `node T3-extract-turbo.cjs [--live]`, `T3-extract-bonus.cjs`, `T3-extract-lamboea.cjs` | `src/data/promos/*.json` (Turbo rates and leaderboard are dated snapshots) |
| Tools copy | `node T4-extract.cjs` | `src/data/tools/pages/*.json` |
| Economic calendar | live: `server/integrations/hub-econ.mjs` writes `/data/econ/*`; build fallback: `node scripts/market/econcal-fallback.mjs` | `src/data/tools/econcal-fallback.json` |
| Fear & greed snapshot | `node T4-snapshot.cjs` | `feargreed.json` |
| Library books (public domain) | `node T7-gutenberg.cjs [cacheDir]` | `src/data/library/books/*.json`, `assets/img/library/` |
| AI hub facts | edit `src/data/geo/entities/*.json` (schema: `src/data/geo/SCHEMA.md`, every field needs a `source` URL and a `checked` date), then run `generate` + `validate` | `ai/` |

After regenerating any data: run `node build.mjs`, the GEO post-build, and the parity suite for that area.

## GEO / SEO layer and the AI comparison hub

**Main site.** `applySeo` gives every page one JSON-LD graph: Organization "BackComTrader" (legacy names kept as
`alternateName`), WebSite, WebPage, BreadcrumbList and the page nodes. Ratings are rejected.

The post-build `geo.mjs` writes:

- a Markdown twin next to every indexable page (`/vi/broker/exness` → `/vi/broker/exness.md`);
- `llms.txt`, `llms-full.txt` and `{lang}/llms.txt`;
- `sitemap.xml` plus per-language sitemaps with real `lastmod` and hreflang;
- `robots.txt`, which allows AI crawlers and disallows `/api/` and `/styleguide`.

To check it: `node scripts/seo/check.mjs` runs the unit self-test (50 checks), and `node scripts/seo/check.mjs --dist dist`
checks every built page (`dist/ai` and `dist/styleguide` are excluded on purpose).

**AI comparison hub.** `scripts/geo/generate.mjs` turns the sourced facts in `src/data/geo/entities/` into about 16,000
VI/EN question-and-answer records, pairwise comparisons, rankings on a single measurable field, and entity pages, as
Markdown, HTML and JSON.

- Every number in an answer is a fact reference (with source URL and check date) or a derivation that
  `validate.mjs` recomputes.
- Unknown facts are skipped, never guessed.
- BackCom's own entity is displayed as **BackComTrader**. Facts quoted from backcom.io keep their original wording.
- Vietnamese pages carry no crypto-exchange content, mirroring backcom.io's policy.

The hub uses relative links, so it can be mounted anywhere. Today it is at `/ai/`. The planned home is a subdomain (name
still open). Set `GEO_HUB_BASE=https://<subdomain>` before `generate.mjs` to set its canonical URLs.

## REA (reverse engineering the source logic)

REA ("Reverse Engineer Anything", rea-agents 7.0.0) produced the behaviour ledgers and test vectors that the parity suites
check. Usage is in `docs/REA.md`:

```bash
node devtools/rea-browser.cjs 9334 https://backcom.io/vi/tools/position-size-calculator &   # Chromium with CDP (from devtools/)
bash devtools/rea.sh list-browser-targets http://127.0.0.1:9334 --json
bash devtools/rea.sh analyze-web-bundle http://127.0.0.1:9334 <targetId> --observation-ms 3000 --detail summary \
  --evidence_output docs/research/<ticket>/<page>-bundle.json
```

- `capture-browser-scenario` is broken in this install. Drive flows with Playwright over CDP instead.
- Ledgers and vectors live in `docs/research/rea/<area>/` (`LEDGER.md`, `test-vectors.json`, `endpoints.json`).
- **Never submit real forms to backcom.io.** Any probe must be deliberately invalid.

## Tests

Start one server (`node scripts/serve.mjs 4341`), then run the suites from `devtools/`, one at a time to save RAM:

| Suite | Command |
|---|---|
| Home and static pages, site chrome | `node parity-home-static.cjs --base=http://localhost:4341` |
| Brokers and exchanges | `node parity-brokers.cjs --base=http://localhost:4341` |
| Promos | `node parity-promos.cjs http://localhost:4341` |
| Tools | `BASE=http://localhost:4341 node parity-tools.cjs` |
| Blog | `BASE=http://localhost:4341 node parity-blog.cjs` |
| Chart app | `PORT=4341 node parity-chart.cjs` |
| Library | `node parity-library.cjs 4341` |
| Route coverage and internal links | `node qa-final-links.cjs` |
| Console errors and 375 px overflow (70 pages) | `node qa-final-sweep.cjs --base=http://localhost:4341` |

The suites abort every non-localhost request and mock the `/api/*` calls, so nothing reaches backcom.io.

## What needs a backend

backcom.io's APIs send no CORS headers. The static build therefore calls the same relative URLs the source calls, and falls
back gracefully: chat channels, read-only values or dated snapshots. A future Node server on the same origin (Hono or
Express, data moved to a DB) implements the contracts in `src/api/`.

| Route | Today (static) | Contract |
|---|---|---|
| `POST /api/consult` (consult modal, rebate signup, partner form) | 404 → "failed" message plus Zalo / Telegram / WhatsApp links | `src/api/home-static.md` |
| `/{lang}/go/{telegram,zalo,whatsapp}` | static noindex redirect pages; should become real 302s | `src/api/home-static.md` |
| `GET/POST /api/post-rating`, `/api/checkers/*`, `POST /api/reviews` | stored score shown read-only, local vote; checker shows support links; review form falls back to chat (and needs its own Turnstile key) | `src/api/blog.md`, `src/api/brokers.md`, reference handler `src/api/blog-rating.mjs` |
| `POST /api/account-check` (Turnstile, polling) | result card with support channels | `src/api/tools.md` |
| `GET /api/econcal`, `/api/econcal/week.json` | 61-day build-time snapshot | `src/api/tools.md` |
| Turbo rates (refreshed every 15 min) and leaderboard (hourly), promo offers | dated JSON snapshots | `src/api/promos.md` |
| Live broker rate tables | build-time data from `src/data/brokers.json` | `src/api/brokers.md` |

Also deferred to the dynamic phase: accounts, rebate dashboards, live rates, the new domain (`BRAND.domain` and `ORIGIN` in
`src/lib/seo.mjs` still say backcom.io), and the hub subdomain.
