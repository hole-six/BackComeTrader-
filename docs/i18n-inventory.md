# i18n inventory: what is still English / Vietnamese only (state after the UI-string layer, agent I3)

Languages: `src/config/langs.mjs` = the registry of every language the site can have, 28 today (vi, en = full; the other 26 = translated on demand).
Routing rule (I1, `src/lib/lang-pages.mjs`): a translated language gets a real page only when its data exists, URL = `/<code>` + English path; every
other English URL gets a noindex redirect stub. This file lists what a translator must still produce per source, and how each loader behaves now.

**Live-only rule** (`src/config/live-langs.mjs`): a language other than vi / en is LIVE only when `src/data/<code>/static/home.json` exists. A language that
is not live is invisible: no pages, no redirect stubs, not in the language switcher, hreflang / og:locale, sitemaps, llms.txt, the app / admin menus, and
no CI smoke check, so translators can fill `src/data/<code>/` for weeks without the site noticing. The day `static/home.json` is written the language
switches on everywhere at once, so **write `home.json` last**. nginx rules and `server/lib/langs.mjs` carry the whole registry (harmless for a language
without pages). Preview of the full 28-language UI: `BC_LIVE_LANGS=all BUILD_OUT=dist-preview node build.mjs` (never for a deploy; refused under CI);
`BC_LIVE_ONLY=ko,fr node build.mjs` pins the live set to exactly those languages.

**Add a language later (checklist)**
1. Add its row to `src/config/langs.mjs` (code, native name, `html`, `dir`), a flag `assets/img/brand/lang/<code>.svg` (<2 KB, 640x480 viewBox) + its `.bc-flag--<code>` line in `assets/css/components.css`, an `OG_LOCALES` entry in `src/lib/lang-pages.mjs`.
2. Non-Latin script or RTL: font stack + line-height in `assets/css/base.css` (`--ff-<code>`, `html:lang(...)`), bidi touches in `assets/css/rtl.css`; `dir: 'rtl'` in the registry is all an RTL language needs (layout loads the generated mirrors).
3. `node scripts/sync-lang-lists.mjs` rewrites the language lists of nginx, `deploy.yml` and `server/lib/langs.mjs` from the registry (`--check` runs in CI and in `server/test/nginx.test.mjs`).
4. Translate `src/data/<code>/**` (`node scripts/i18n-check.mjs <code>`, `i18n-check-ui.mjs <code>`), `static/home.json` LAST.
5. `node build.mjs`, `node src/lib/geo.mjs dist --sitemaps --robots`, `node scripts/check-links.mjs dist --quiet`, `node scripts/seo/check.mjs --dist dist --quiet`, `cd server && npm test`; before the next API deploy run `node scripts/sync-lang-lists.mjs` again so `LIVE_CODES` lists the new language.

## 0. Done / ready (nothing left to plan)

| Layer | Files per language | Where the text lives | Check |
|---|---|---|---|
| Page bodies | `src/data/<code>/static/<name>.json` (22 names) | I1 / translator wave 1 | `node scripts/i18n-check.mjs <code>` |
| Public chrome (header, footer, bottom nav, quick menu, widgets, cookie-bar-independent strings, risk bar, disclaimer) | `src/data/<code>/ui.json` (240 translatable keys) | `src/data/en/ui.json` (+ vi) | `node scripts/i18n-check-ui.mjs <code>` |
| Browser scripts (cookie bar, copy toast, signed-in account menu, announcements) | `src/data/<code>/ui-js.json` (43 keys) | generated from the call sites: `node scripts/i18n-ui-sync.mjs --write-js` | same check |

How the build uses them: `src/lib/i18n.mjs` (`uiDict`, `localizeTree`, `tr`), `src/layout/ui-tables.mjs`, `src/layout/nav-data.mjs`; `layout.mjs` adds
`<link rel=preload as=fetch data-bc-i18n>` + `assets/js/i18n.js` ONLY for a language that has a `ui-js.json`; `build.mjs` writes
`dist/assets/i18n/<code>.json` (content hashed URL). vi / en pages load nothing extra. A language without `ui.json` / `ui-js.json` simply shows English.

## 1. Data sources a page type still needs (translators: nothing exists yet)

Sizes are the English half only (what one language has to translate). "Loader today" = what happens for a translated language whose file is missing.

| Source | Size per language | How the language is selected | Page types needing it | Loader today (new language) | File layout translators must produce |
|---|---|---|---|---|---|
| `src/data/tools/pages/<lang>.<name>.json` (hub, account, candlestick, econcal, feargreed, lotsize, sessions) | ~145 KB (7 files) | `readJSON(ctx, "src/data/tools/pages/${lang}.x.json")` in `src/pages/tools/*.mjs` | `/<code>/tools`, `/tools/account-checker`, `/tools/candlestick-patterns`, `/tools/economic-calendar`, `/tools/fear-greed-index`, `/tools/position-size-calculator`, `/tools/forex-market-hours` | `readJSON` (tools/_shared.mjs) now falls back to the `en` file when `<code>` file is missing (`readableLangFile`) | same file names with the language code: `src/data/tools/pages/<code>.<name>.json`, identical JSON shape to `en.<name>.json` |
| `src/data/tools/messages.<lang>.json`, `account.<lang>.json`, `candlestick.<lang>.json` | 10 + 8 + 30 KB | `readJSON(... .${lang}.json)` | the same tool pages (UI messages, 80 candlestick cards) | same fallback to `.en.` | `src/data/tools/messages.<code>.json`, `account.<code>.json`, `candlestick.<code>.json` |
| `src/data/tools/econcal-fallback.json`, `feargreed.json` | 1 file each, language neutral numbers | not language keyed | econcal / feargreed | n/a | none |
| `src/data/promos/*.json` (bonus 80 KB, lamboea 137 KB, turbo 44 KB, meta 16 KB, su-kien-san (vi only), okx-bot, turbo-leaderboard (numbers only)) + `xm-lucky-draw.{vi,en}.html` | **102 KB of English text in 971 keys** (+ 8 KB HTML) | vi / en still read their own half of the shared files (output byte-identical). Any other language: the page modules lay `src/data/<code>/promos-ui.json` over the ENGLISH structure (`overlay()` / `branch()` / `metaOf()` / `ui()` in `src/pages/promos/_shared.mjs`); `ctx.langsFor('promos-ui.json')` decides which languages are built | `/<code>/bonus`, `/bonus/<slug>` (3 en slugs), `/lamboea` + 5 bot pages, `/exness-turbo`, `/okx-bot` (while OKX is hidden: not built), `/xm-lucky-draw` (also needs the HTML file). `su-kien-san` has no English page: not translated | no `promos-ui.json` -> no page for that language (redirect stub); missing key -> English text; `href` leaves -> `/<code>/...`; screenshots stay the English ones | `src/data/<code>/promos-ui.json` = flat `{ "<file>:<path>": text }` with the SAME keys as `src/data/en/promos-ui.json` (HTML kept, `{secs}` style placeholders kept, never translate numbers / brand names; keys `meta:/<path>.title|description` are the page `<title>` / meta description, `*:ui.*` are strings of the page modules) + `src/data/<code>/promos-lucky-draw.html` = copy of `src/data/en/promos-lucky-draw.html`, same tags/attributes, translated text, links `/en/x` -> `/<code>/x`. Generated by `node scripts/i18n-export-promos.mjs` (`--check` = drift test). Check: `node scripts/i18n-check-flat.mjs <code> promos-ui.json promos-lucky-draw.html`. Large file: part files `.i18n-work/<code>/promos/*.json` + `node scripts/i18n-merge-flat.mjs <code> promos` |
| `src/data/brokers.json` (4.2 MB) | `brokers.<slug>.i18n.en` 121 KB + `hub.en` 15 KB + `pages` (en pages 2.1 MB of islands) | per broker `i18n[lang]` and `hub[lang]`; `pages[url]` has `lang` | `/broker`, `/broker/<slug>` (19 brokers), compare pages, header rate ticker (`hub[lang]`), home calculator | ticker / home use `lang -> en -> vi`; broker pages use `tr()` | DONE (X6): `src/data/<code>/brokers-ui.json`, flat overlay on the English data, 99 KB of text for the 3 supported venues; see section X6 (wired in `src/lib/broker-data.mjs`) |
| `src/data/hub/wiki/*.json` (chart hub "Wiki", 180 KB both) | ~90 KB | page objects carry `{vi, en}` keys, built into `/data/hub/wiki/<L>.json` by `pages/chart/hub-wiki.mjs` | `/tools/chart` hub tabs (Wiki) | build iterates `LANGS` of that module (vi, en only) | DONE (X6): `src/data/<code>/wiki-ui.json`, flat overlay, 53 KB of text; see section X6 (wired in `pages/chart/hub-wiki.mjs`) |
| Chart / hub page scripts' own strings (`assets/js/pages/hub-*.js`, `chart-*.js`: ~700 KB, ~1000 `vi`-text lines) | large | inline `T(vi, en)` / `{vi:…, en:…}` per script | `/tools/chart` | detection now maps every non-vi language to English (no Vietnamese leak) | out of scope until the chart is translated: extract per script into `src/data/<code>/ui-js.<script>.json` (loader supports one file today; add a namespace loader first) |
| `src/pages/**` inline tables (see section 2) | ~330 KB of copy | `TABLE[lang]` | all page types below | all `TABLE[lang]` lookups are `tr()` now: new language gets English | extract to `ui.json` keys (same mechanism as `chrome.*`) when the page type is translated |
| Blog: `src/data/<code>/posts/<slug>.json` (en 421 files / 10.7 MB, vi 668 / 11.5 MB), `blog-index.json` (en 456 KB), `authors.json` (19 KB) | per post 10-60 KB | `blog/_data.mjs` reads `src/data/<lang>/posts`, `blog-index.json`, `authors.json` (missing -> `{}`); `blog/_taxonomy.json`, `_postmeta.json`, `_checker-i18n.json` carry `{vi,en}` | `/<code>/blog`, article pages, category pages | `ctx.langsFor('blog-index.json')` (I1) decides; a missing index = no blog | identical layout per language: `src/data/<code>/posts/<slug>.json` (schema in ARCHITECTURE.md), `blog-index.json`, `authors.json`; add the language key to the three `_*.json` maps in `src/pages/blog/` |
| Library: `src/data/library/catalog.json` (7 KB), `books/<slug>.json` (7 books, 3.9 MB, public domain texts), `library/vi/*.json` (48 KB vi translations) | titles + descriptions only (texts stay in the original language) | `lib.title[lang]`, `T[lang]` in `library/index.mjs` / `shared.mjs` (56 KB + 22 KB of copy) | `/<code>/library`, book + reader pages | table lookups via `tr()` | per book `{ title, description }` for the language in `catalog.json`; reader strings -> `ui.json` `library.*` |
| Academy: `src/data/academy/*.json` (436 KB) | inside `/app/hoc-vien` (signed-in app, agent I4) | course JSON is vi + en | app only | not a public page | I4 / app wave |
| Geo / comparison hub: `src/data/geo/entities/*.json` (31 entities, 196 KB), `geo/*.json` tables | summaries `summary[lang]`, field labels | `lib/geo.mjs` (`BACKCOM_EXPLAINER[lang]`, sections per lang) | llms.txt, `/<code>/so-sanh-hoan-phi-cac-san`, compare.backcomtrader.vn | lookups via `tr()`; llms.txt only lists real pages | English facts stay authoritative; translate `summary` + section titles only |
| `src/data/en/static` files outside the 22 | none (en has exactly the 22; `vi/static/forex.json` is vi-only, `en/static/cryptocodes.json` en-only) | `ctx.hasStatic(lang, name)` (I1) | `/forex` (vi), `/crypto-codes` (en) | page exists only where the file exists | n/a |

## 2. Code-resident copy by module (public site, excluding `pages/app`, `pages/admin`)

Counts are lines containing Vietnamese text (proxy for "inline vi + en pairs"); every `TABLE[lang]` is now `tr()`, every `lang === 'en' ? a : b` became `lang !== 'vi'`.

| Module | vi-text lines | KB | Translate by |
|---|---|---|---|
| `pages/chart/_extra-i18n.mjs`, `chart/chart.mjs`, `chart/_hub.mjs` | 66 + 57 + 5 | 24 | `ui.json` `chart.*` + hub scripts (section 1) |
| `pages/brokers/index.mjs`, `v3-layout.mjs`, `lib/broker-videos.mjs` | 60 + 18 + 51 | 20 | `ui.json` `brokers.*` (R, HUBT, CMPT, HUBL, T, IB_COPY, IB_LABELS tables) |
| `pages/library/shared.mjs`, `library/index.mjs`, `rss.mjs` | 59 + 16 | 10 | `ui.json` `library.*` |
| `pages/tools/gold.mjs`, `econcal.mjs`, `hub.mjs`, `_shared.mjs`, `account.mjs` | 53 + 30 + 9 + 9 + 6 | 18 | `ui.json` `tools.*` |
| `pages/home/home-v3.mjs`, `home-v2.mjs`, `home.mjs`, `static.mjs`, `_shared.mjs` | 51 + 14 + 8 + 23 + 19 | 16 | `ui.json` `home.*` (home body text itself is `static/home.json`) |
| `pages/blog/*` | 50 + 19 + 12 + 9 + 6 | 10 | `ui.json` `blog.*` + `_taxonomy.json` |
| `lib/geo.mjs`, `lib/seo.mjs`, `lib/rebate-reading.mjs`, `config/brand.mjs` | 19 + 12 + 8 + 18 | 9 | SEO entity strings (I1) |
| `pages/system/notfound.mjs`, `chrome-routes.mjs` (go pages) | 9 + 5 | 2 | `ui.json` `nf.*`, `go.*` |
| `pages/promos/*` | (data driven, section 1) | | |
| Browser: `assets/js/pages/hub-analysis.js` 65 KB, `hub-training.js` 44 KB, `chart-indicators.js` 30 KB, `hub-quant.js` 27 KB, `chart-hub.js` 16 KB, `hub-notify.js` / `hub-bds.js` / `hub-news.js` ~11 KB each, `hub-settings.js` / `hub-signal.js` / `hub-wiki.js` 7-8 KB, `chart-data.js` 6 KB, `chart-cloud.js` 5 KB, `gold*.js`, `tools-*.js`, `brokers.js`, `blog.js`, `home.js` | | ~320 | `BC.t(key, vi, en)` + `ui-js.<ns>.json` per page script (core pattern exists in `assets/js/core.js`) |

## 3. Rules every wave must keep

- Never put a language-specific string in a page module without going through `tr(table, lang)` or `ui.json`; unknown language -> English, never an error.
- New dictionary keys: add to `src/data/en/ui.json` AND `src/data/vi/ui.json`, then `node scripts/i18n-ui-sync.mjs` must exit 0 (en/vi parity, skeleton drift, JS call sites).
- A translated `ui.json` contains only text keys (no `*.href`, `*.rel`, `*.icon`, `*.img`): links are derived (`/en/x` -> `/<code>/x`, `/app/x` -> `/<code>/app/x`).

## X6. Broker pages and chart-hub Wiki: per-language overlay (agent X6)

vi / en are untouched (build output byte-identical, proven by building with and without the overlay layer). A translated language adds ONE flat file per source; missing key = English; the file is also the switch (no `brokers-ui.json` = no broker pages, only the redirect stubs of `lang-pages.mjs`).

| Source | English catalogue (translate this) | Vietnamese (terminology reference only) | Translator ships | Size of the English text |
|---|---|---|---|---|
| Broker / exchange hubs, 3 supported detail pages, compare page, calculators, `brokers[slug].i18n/hub` | `src/data/en/brokers-ui.json` (1310 keys) | `src/data/vi/brokers-ui.json` (402 keys: structured data + widget wording; page pieces have no 1:1 vi counterpart) | `src/data/<code>/brokers-ui.json` | 99 KB (135 KB file): 416 structured + 894 page pieces. `--all` also exports the 16 hidden venues: 2433 keys, 158 KB |
| Chart hub Wiki (`/data/hub/wiki/<code>.json`) | `src/data/en/wiki-ui.json` (619 keys, 89 concepts) | `src/data/vi/wiki-ui.json` (619 keys) | `src/data/<code>/wiki-ui.json` | 53 KB |

Keys (flat `"key": "text"`, HTML allowed, same tags / `{placeholders}` / `[[wiki-links]]`; numbers, urls, ids, codes, flags, enum keys are never exported):
- brokers: `<slug>:i18n.<path>` and `<slug>:hub.<path>` (e.g. `exness:i18n.faq[2].a`, `xm:hub.gold.tier`) = leaves of `brokers.json`; `t:<hash>` = one piece of text of the BUILT English page (paragraph, heading, list item, cell, button, `alt`/`title`/`aria-label`/`placeholder`, page `<title>` + description, calculator / table wording). `<hash>` = `keyOf(text)`: it is stable while the English text is; a changed English sentence makes a new key and the old translation silently falls back to English until re-exported (`node scripts/i18n-export-brokers.mjs`, then translate the new keys). A text already covered by a `<slug>:` value (FAQ answers, steps, pros / cons, facts) is NOT repeated: its translation is reused through the aligned HTML pieces, so the translated HTML must keep the same tag structure.
- wiki: `meta:title|tagline`, `domain:<id>.t|.s`, `tag:<k>`, `tool:<k>`, `<slug>:title|sum`, `<slug>:body[<i>]` (one body line per key; keep the `## ` / `- ` / `$ ` line marker, `**bold**`, `` `code` ``, and every `[[slug]]` target: only the `|label` is translated; a page whose link set differs keeps its English body and warns).

Code: `src/lib/broker-data.mjs` (`loadBrokerData`: parses `brokers.json`, for each language with a `brokers-ui.json` adds `i18n[code]` / `hub[code]` and `/<code>/...` copies of the English pages; `data.ov.page(p, url)` is called once per page by `src/pages/brokers/index.mjs` AFTER the page is composed, so SEO / FAQ JSON-LD / markup agree; `/en/` links become `/<code>/`; islands `locale` = code; also hosts the capture mode used by the exporter). `src/pages/chart/hub-wiki.mjs` (`wikiTexts`, overlay, one extra `/data/hub/wiki/<code>.json` per language). Exporters: `node scripts/i18n-export-brokers.mjs [--all] [--check]` (runs the real broker build in capture mode, default = supported venues only), `node scripts/i18n-export-wiki.mjs [--check]`. Check a translation: `node scripts/i18n-check-flat.mjs <code> brokers-ui.json` and `... wiki-ui.json` (X5 generic checker: key parity, placeholders, HTML skeleton, brands). Order of keys in the English files = page order, so contiguous slices can be handed to translators and merged with `scripts/i18n-merge-flat.mjs`-style part files.

Not wired here (other owners): text generated by the builder from code tables (`R`, `HUBT`, `CMPT`, `HUBL`, `T` in `pages/brokers/*.mjs`, X2) is exported as normal `t:` keys but is better served by `ui.json` `brokers.*` once X2 moves it (an overlay value is only applied when the text still matches); `chrome.mjs` ticker and `home/home-v3.mjs` read `brokers.json` themselves (`hub[lang] || en|vi`, home-v3 falls to Vietnamese for a new language: use `loadBrokerData` or `|| en` there); `assets/js/pages/hub-wiki.js` only asks for `vi` / `en` (the chart hub passes `ctx.lang` = vi|en) until the chart itself is translated, then it must request `/data/hub/wiki/<code>.json`; `hreflang` alternates of the broker pages list vi / en / own language only; Wiki reading-list and book links point to `/en/...` unless `src/data/<code>/posts/<slug>.json` exists.
