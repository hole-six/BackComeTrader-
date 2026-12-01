# BackCom — architecture contract (read before touching anything)

Goal: a 1:1 rebuild of backcom.io (owned by the user — copy real text, images, logos, partner codes, links)
in plain HTML + CSS + vanilla JS, VI + EN, every page in `docs/routes.json`, plus two new BackCom utilities
re-implemented from scratch in the BackCom brand: a trading chart app (`/{lang}/tools/chart`) and a
book/article reader hub (`/{lang}/library`), modelled on app.turtletrading.vn's UI/UX and behaviour
(Turtle is a third party: do NOT copy its code, logo, name, images or text — rebuild the behaviour).

## Stack
- Output is static HTML/CSS/JS in `dist/`. No frameworks, no bundler, no Tailwind, no React.
- `build.mjs` (zero-dep Node) imports every `src/pages/**/*.mjs`; each module's `default export async (ctx) => [{url, html}]`
  returns its pages. `html` comes from `ctx.renderPage({...})` (signature in `src/layout/layout.mjs`, frozen).
- Third-party JS only where a real library is needed (charts): load a pinned version from cdnjs/jsdelivr/unpkg,
  or vendor the file into `assets/vendor/`. Prefer vendoring for the chart lib.
- Build: `node build.mjs` (or `node build.mjs --only=<path fragment>`). Serve: `node scripts/serve.mjs <port>`.
- Dev tooling (not shipped): `devtools/` has Playwright 1.61.1 + chromium installed. Write your Node scripts
  as `devtools/<ticket>-*.cjs` and run `node devtools/<file>.cjs` (CommonJS, `require('playwright')`).
  Each agent launches its OWN browser via the Playwright library. Do not use a shared browser MCP.
- Each agent uses its own serve port: T0 4300, T1 4301, T2 4302, T3 4303, T4 4304, T5 4305, T6 4306, T7 4307, QA 4310-4311.

## File ownership (never edit another ticket's files; if you need a shared change, note it in your report)
| Ticket | Owns |
|---|---|
| T0-foundation | `src/layout/*`, `assets/css/{fonts,base,components}.css` (tokens.css already extracted — extend, don't rename), `assets/js/core.js`, `assets/fonts/*`, `assets/img/brand/*`, `public/*` (favicon, robots, 404, llms.txt, sitemaps), `src/pages/system/*`, `scripts/serve.mjs` (`src/layout/redirects.mjs` = map of backcom.io server redirects applied to page bodies) |
| T1-home-static | `src/pages/home/*`, `assets/css/pages/home.css`, `assets/js/pages/home.js`, `assets/img/home/*`, `src/data/*/static/*` |
| T2-brokers-exchanges | `src/pages/brokers/*`, `assets/{css,js}/pages/brokers.*`, `assets/img/brokers/*`, `src/data/brokers.json` |
| T3-promos-events | `src/pages/promos/*`, `assets/{css,js}/pages/promos.*`, `assets/img/promos/*`, `src/data/promos/*` |
| T4-tools | `src/pages/tools/*`, `assets/{css,js}/pages/tools*`, `assets/img/tools/*`, `src/data/tools/*` (NOT tools/chart) |
| T5a-content-scraper | `scripts/scrape-posts.mjs`, `src/data/{vi,en}/posts/*.json`, `src/data/{vi,en}/authors.json`, `src/data/{vi,en}/blog-index.json`, `assets/img/posts/*` |
| T5b-blog | `src/pages/blog/*`, `assets/{css,js}/pages/blog.*`, `assets/img/blog/*` |
| T6-chart-app | `src/pages/chart/*`, `assets/{css,js}/pages/chart*`, `assets/vendor/*`, `assets/img/chart/*` |
| T7-reader-app | `src/pages/library/*`, `assets/{css,js}/pages/library*`, `src/data/library/*`, `assets/img/library/*` |
Research notes/screenshots: `docs/research/<ticket>/`. QA/integration (`devtools/qa-*.cjs`, `docs/research/QA/`) runs the only full `node build.mjs`.
Not in routes.json but generated (and in the sitemap): `/{lang}/library/<book>` and `/{lang}/library/<book>/<n>` (T7).

## Design system (source of truth = backcom.io production CSS)
- Tokens in `assets/css/tokens.css` are verbatim from backcom.io: `--color-page`, `--color-surface-1..3`, `--color-ink`,
  `--color-ink-2..4`, `--color-ink-dim`, `--color-accent` (#8dff08 lime), `--color-nav` (#08ffb5 mint), `--color-hairline`,
  `--color-edge`, `--color-up`, `--color-down`, `--radius-*`, `--text-*`, `--font-sans` (Be Vietnam Pro), `--font-mono`
  (JetBrains Mono). Light theme = `html[data-theme=light]`. Always use tokens, never raw hex in page CSS.
- Source class prefix `bc-*` (e.g. `.bc-glass`, `.bc-chip-on`, `.bc-range`): T0 ports shared ones into components.css.
  Page tickets port page-specific rules into their page CSS. Re-express Tailwind utility soup as semantic classes.
- Mobile-first, must work at 375px with no horizontal scroll; check 375, 768, 1280, 1920.

## Data contracts
Post JSON (`src/data/{lang}/posts/<slug>.json`, written by T5a, read by T5b):
```json
{ "slug": "xm-co-uy-tin-khong", "lang": "vi", "url": "/vi/xm-co-uy-tin-khong", "title": "...", "description": "...",
  "category": "...", "tags": ["..."], "author": "author-slug", "published": "2026-05-01", "updated": "2026-11-20",
  "readingMinutes": 8, "cover": "/assets/img/posts/<slug>.webp", "toc": [{"id":"...","text":"...","level":2}],
  "html": "<h2 id=...>...</h2><p>...</p>", "faq": [{"q":"...","a":"..."}], "related": ["slug"], "alternates": {"en": "/en/..."} }
```
`src/data/{lang}/authors.json`: `[{ "slug", "name", "bio", "avatar", "url" }]`. Blog listing pages (`/blog`, `/blog/*`) are built
by T5b from these files. Article `html` keeps the source's semantic markup with images rewritten to local paths and internal
links rewritten to local paths (they are the same paths, so mostly unchanged).

## Links
Internal links stay root-relative (`/vi/...`). Routes in `docs/routes.json` all exist locally. External links (broker signup
with partner codes, Telegram, socials) stay exactly as on the source.

## Definition of done (per ticket)
1. Every route assigned to the ticket in `docs/routes.json` is generated (VI + EN).
2. `node build.mjs --only=<your src/pages dir>` succeeds with no errors.
3. Desktop (1440) and mobile (390) screenshots of the local page compared side by side with the source
   (for T6/T7: with app.turtletrading.vn) for representative pages; largest differences fixed.
4. Every interactive control works (menus, tabs, filters, calculators, search, theme, language switch).
5. Report: routes done, files written, checks run, known gaps.
