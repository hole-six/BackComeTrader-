# T2 — brokers & exchanges: research notes

## Source map (backcom.io → local)
| Source | Local | Notes |
|---|---|---|
| /vi/broker, /en/broker | same | forex hub: `FxTable` + `FxCalc` + `PickCompare` client islands |
| /en/exchange | same | crypto hub: `CxTable` + `CxCalc` + `PickCompare` |
| /vi/exchange | same | "content not available in Vietnamese" page (source serves it, 200) |
| /vi/exchange/{slug} | same (static redirect) | source answers **301 → /en/exchange/{slug}**; reproduced with meta-refresh + `location.replace`, `noindex`, canonical to EN |
| /vi|en/so-sanh-hoan-phi-cac-san | same | rebate comparison (tool page `bct-*`, sortable table) |
| /vi|en/broker/{10 slugs} | same | template `bk2` (BrokerPageClient + RebateCalc forex + BlogRating) |
| /en/exchange/{9 slugs} | same | template `bk2` crypto variant (RebateCalc crypto) |
`/en/compare-rebates` is a 404 on the source (not in routes).

## How the source is built (reverse engineering)
- Next.js (turbopack) RSC. Server markup = Tailwind v4 utilities + page component classes `bk2-*`, `bk4-*`, `bkh-*`, `bk-*`, `bct-*`.
- Client components (names from the RSC import rows): `BrokerPageClient`, `RebateCalc`, `BlogRating`, `CountUp`, `RevealRoot`,
  `HubProvider`, `FxTable`, `FxCalc`, `CxTable`, `CxCalc`, `PickCompare` (chunk `42ujrnudpb9f-.js`), `BlogRating/CountUp/RevealRoot/copyText`
  (`0lndga4314193.js`), comparison `SortTable` + `TocSpy` (`1kz88hnlrw7z_.js`). Full props are in the RSC payload
  (`self.__next_f.push`) — decoded by `devtools/T2-rscparse.cjs`, `T2-props.cjs`.
- Network: the only runtime API on these pages is `GET/POST /api/post-rating?path=…` (star votes, `{success,data:{count,sum}}`)
  and `POST /api/reviews` (Turnstile captcha). **No CORS headers** → cannot be called cross-origin; the local JS calls the same
  relative endpoints (works once deployed on backcom.io) and falls back to the snapshot `initial` counts.
- "Live" rebate table: computed server-side from the Backcom App (spread-based, "làm mới 15 phút/lần"). No public endpoint →
  **snapshotted** at extraction time (values in `src/data/brokers.json`, `pages[url].islands.RebateCalc` + rendered table).

## Formulas / logic re-implemented (assets/js/pages/brokers.js)
- **RebateCalc forex**: month = lots × rate[tier][symbol]; year = 12 × month; lots input clamp 0–100000, range 1–500
  (`--p` = (min(max(lots,1),500)−1)/499); quick 10/50/200; compare bars = lots × rate per tier, bar = rate/maxRate;
  tier picker is a segmented control when ≤3 tiers and every label ≤24 chars, else a listbox combobox (full keyboard:
  arrows, Home/End, PgUp/PgDn, type-ahead 700 ms, Esc, Tab); menu opens upward when there is no room below;
  money format: ≥1000 → `$1,234`, ≥1 → 2 decimals max, <1 → `$0.00`; numbers tween 380 ms cubic-out.
- **RebateCalc crypto**: fees = volume × rate% ; rebate = fees × total%; split rows = fees × part%; year = 12 × rebate
  (prefixed `≤` when `upTo`); default 1,000,000 USD @ 0.05 %; quick $100K/$1M/$10M and 0.02/0.05/0.10 %.
- **FxTable**: search (name or slug), sorts partner (partner first then score), score (score ↓, gold ↓, name),
  gold (gold ↓, score ↓, name), dep (deposit ↑), A–Z; filters daily / deposit ≤ $10 / has FCA or ASIC;
  "only normal-spread links" switches every row to `goldN/maxN/goN` (shared with FxCalc); select ≤3 rows → compare bar →
  quick-compare cards; groups "partner / others" only for the partner sort.
- **FxCalc**: month = gold × lots for 10/50/200, sorted desc, bar = max(2, round(v/top×100))%.
- **CxTable**: sorts score (score, total, joined, name), total, fastest payout (instant<hourly<daily<weekly<monthly), A–Z;
  filters exchange-pays / two payouts / Backcom pays; payout text "every Monday" for weekly with day.
- **CxCalc**: volume ladder 10K…50M (12 steps, default index 6 = $1M), fee rates taker 0.05 / maker 0.02 / spot 0.1 %,
  best = highest total share; per-exchange split bars.
- **SortTable**: default max ↓; first click per column uses name/type asc, score/max desc, freq asc; frequency ranking
  instant < daily < weekly < monthly (accent-insensitive VI/EN regexes); empty values always last; live caption + status.
- **BrokerPageClient**: copy buttons (`data-copy`, label swap 1.6 s), `data-tab` opens the "already have an account" panel,
  `#da-co-tai-khoan|#existing-account` hash opens it, read-more auto-opens when a TOC/hash link points inside it,
  scroll-spy (rootMargin −35%/−55%) for the mobile nav + desktop TOC incl. sub-TOC progressive reveal, reading progress %,
  mobile sticky CTA bar shown when the hero offer card leaves the viewport, account-type slider (buttons + mouse drag),
  review form validation (name 1–40, body 10–4000, ≤1 link, ≥3 s fill time) + POST /api/reviews.
- **BlogRating**: peek stars with hover lift + tooltip label, keyboard, localStorage `bc_rate_<path>`, voter id `bc_voter`.

## Styling approach
The page markup is the source's server markup. Tailwind utility strings were compiled to plain CSS: every distinct class
string gets one generated class (`x` + FNV-1a hash) whose rules are copied from backcom.io's production Tailwind build
(exact values, all breakpoints/variants), see `devtools/T2-css.cjs`. backcom.io's own component CSS (`bk2/bk4/bkh/bk`) is
shipped verbatim. Utility names that the component CSS targets directly are also kept as plain classes (ref-tokens.json).
The JS renderers use the same mapping (`X('…')`), and the CSS step scans the JS for those strings.

## Pipeline (re-run to refresh the snapshot)
```
cd devtools
# 1. download raw HTML into docs/research/T2-brokers-exchanges/raw (curl, see report)  2. JS/CSS chunks into …/js
node T2-extract.cjs   # -> src/data/brokers.json (+ utilities.json, ref-tokens.json)
node T2-assets.cjs    # -> assets/img/brokers/** (content-type verified)
node T2-css.cjs       # -> assets/css/pages/brokers.css
cd .. && node build.mjs --only=src/pages/brokers
```

## Verification (2026-12-01)
- `devtools/T2-compare.cjs`: all 34 routes, 1440 and 390 px — `<main>` height local vs source is **identical (Δ 0 px)** after the
  fixes (earlier −80 px came from Next's inline `<script>` being the last child of `#bk2-body`, which shifts `space-y-20`;
  stripped scripts are now replaced by an inert `<i hidden>`). No horizontal overflow at 390, no broken images, no JS errors.
- `devtools/T2-check.cjs`: calculator (lots chips, tier seg/listbox, symbol listbox, number input, range), guide tabs, copy
  buttons, star rating (localStorage), read-more, hub search/sort/filter/normal-spread toggle/select→compare cards, FxCalc,
  CxTable sort, CxCalc range + fee chips, crypto RebateCalc, comparison-page column sorting. Mobile: sticky CTA bar,
  scroll-spy nav, account slider (`/tmp` scratch scripts).
- Side-by-side screenshots: `shots/sbs-*.png` (source left, local right); full-page shots `shots/src-*.png`, `shots/loc-*.png`.
- Known: `/api/post-rating` and `/api/reviews` 404 on the static server (expected; they work when served from backcom.io).
