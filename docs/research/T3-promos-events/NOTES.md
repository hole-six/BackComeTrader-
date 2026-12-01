# T3 promos & events — research notes

Source: backcom.io (Next.js app router + Turbopack, Tailwind v4). All T3 pages are server-rendered; the only client
code is a handful of React components. No T3 page makes a data request after load (checked with Playwright request logs:
`shots/src-*.net.txt`), so all data is snapshotted into `src/data/promos/*.json`.

## Route → module map
| Route(s) | Module | Data |
|---|---|---|
| /vi/bonus, /en/bonus, /{lang}/bonus/<slug> (5 vi, 3 en) | src/pages/promos/bonus.mjs | bonus.json (extracted by devtools/T3-extract-bonus.cjs) |
| /{lang}/exness-turbo | exness-turbo.mjs | turbo.json + turbo-leaderboard.json (devtools/T3-extract-turbo.cjs [--live]) |
| /{lang}/lamboea + 5 bots | lamboea.mjs | lamboea.json (devtools/T3-extract-lamboea.cjs) |
| /{lang}/xm-lucky-draw | xm-lucky-draw.mjs | xm-lucky-draw.{vi,en}.html (verbatim `.ld` WordPress block) |
| /vi/su-kien-san | su-kien-san.mjs | su-kien-san.json |
| /{lang}/okx-bot | okx-bot.mjs | okx-bot.json |
Titles/descriptions for every route: meta.json (from source `<head>`).

## Reverse-engineered logic (re-implemented in assets/js/pages/promos.js)
### Exness Turbo — chunk `/_next/static/chunks/0a8czr9l5p4b8.js`
* Module 46519 (shared model):
  * `TURBO_TIERS = [{maxSeconds:60,pct:5},{120,4},{180,3},{240,2},{300,1}]`; tier = first with `secs <= maxSeconds`; >300s → none.
  * `turboEstimate(lots, rate, pct)` → `rebate = lots*rate`, `bonus = rebate*pct/100`, `total = rebate+bonus`.
  * `turboPeriod(now)`: start `2026-10-31T17:00:00Z` (= 01/11 00:00 VN), end `2027-04-28T23:59:59Z`.
    before start → `soon` (target = start); after end → `ended`; else month/year of `now+7h`, clamped to ≥ 11/2026,
    target = `Date.UTC(y, m, 1) - 7h - 1s` (last second of the VN month), capped at end. Label `{m}` is zero-padded.
  * `usd(n)` = `$` + `toLocaleString('en-US', 2 decimals)`.
* TurboCountdown: ticks every 1s via `useSyncExternalStore`; SSR renders `--`; ended state shows the thank-you text.
* TurboBoostGauge: SVG 260×186, angle(s) = `150 + 240*clamp(s,0,360)/360`, point = `(130 + r cos, 124 + r sin)`;
  36 arcs of 10s (r=102, stroke 14), tiers 0–4 = first 30 arcs with opacities `[1,.8,.62,.46,.32]` when lit (else .1),
  arcs 30–35 are the red "off" zone (.9 lit / .16 unlit); 37 ticks (major every 6, r 112→119/115); labels 60…300 at r 80;
  needle r 78→114. Gear buttons map to seconds `[45,90,150,210,270]`. On first view (IntersectionObserver .6) and on
  "Nhấn Ga" it plays: →0 (220ms easeOutCubic) →352 (1250ms easeInOutCubic) →343→352→345 (70ms linear each) →gear (950ms
  back-ease `1+2.2(e-1)^3+1.2(e-1)^2`); gear click animates 650ms back-ease. Centre: 5 bars lit = pct, "+N%" or "0%",
  `m:ss · <row>` / `≥ 301 giây`. Example text template `{secs}/{rate}/{bonus}` uses the gold Standard rate.
* TurboCalculator: lots range 1–300 (default 20), account std/pro/raw with live XAUUSD rates from props
  (`std 7.96, pro 3.47, raw 3`, "liveAt 09:10 01/12/2026" — snapshot), hold tier buttons (default ≤60s).
* TurboJoin: two tabs (fresh/have) synced to `location.hash` (`#dang-ky` / `#chuyen-doi-tac`, EN `#sign-up` / `#switch-partner`)
  via `history.replaceState`, ArrowLeft/Right/Home/End keyboard; first step of the first list gets the Exness signup button +
  copy field; any step text containing the signup URL gets a "Link đối tác" copy field; copy shows a tick for 1600ms;
  YouTube video in a `<dialog>` (youtube-nocookie, autoplay, iframe removed on close).
* Leaderboard: server-rendered (refreshes hourly on the source, "Cập nhật HH:MM"). No public API (tried /api/turbo*: 404).
  Snapshot in turbo-leaderboard.json; re-run `node devtools/T3-extract-turbo.cjs --live` before a deploy to refresh.
  Top 10 shown, rest inside `<details>` ("Xem Hạng 11–N"), ranks 1–3 use the source medal SVGs, rank 1 row on exness-wash.

### XM Lucky Draw — inline script `#bc-ld-js` (ported verbatim)
* `.ld[data-start=2026-10-01T00:00:00+07:00][data-end=2026-10-31T23:59:59+07:00]`, 1s interval:
  before → "Sự kiện bắt đầu sau" + time to start; running → "Thời gian còn lại" + time to end; ended → "Chương trình đã kết thúc",
  zeros, `data-phase=ended` (boxes dim to .45), interval cleared. Today (01/12/2026) → ended.
* Copy button (`data-code`, `.is-ok` 1800ms, execCommand fallback), YouTube lightbox `#ld-vbox` (Esc / backdrop closes,
  body scroll locked), join tabs are pure CSS radio inputs (`#ldjoin1/#ldjoin2`).

### LamboEA — chunk `09jkxcbyl-5dt.js`
* LamboFeatures: tablist Terminal/Tracker/Tài Khoản, ArrowLeft/Right/Home/End, panels `hidden`.
* LamboAgent: vertical tablist of 5 steps, ArrowUp/Down/Left/Right/Home/End, 5 stacked screenshots cross-fading
  (opacity .2s), only the active image carries alt text.
* Icon set (module 33598) copied into lamboea.mjs.

### Bonus pages
* Pure SSR (no client logic) besides FAQ `<details>`; spotlight cards use the bc-spot pointer glow (`--fx-x/--fx-y`).
* Detail pages: sticky aside (`top: var(--bk2-top)+12px`), mobile bottom bar `#bnp-mbar` below 1024px.
* EN has only 3 detail pages (no v-race, no xm-doi-ticket) — matches the source and routes.json.

## CSS findings
* Unlayered base rules on the source beat Tailwind's layered utilities:
  `:where(h1){letter-spacing:-.015em}`, `:where(h1,h2,h3){text-wrap:balance}` and
  `:where(a,button,[role=button]).bg-cta{background-image:linear-gradient(324deg,#08ffb5 0%,#8dff08 42%)}` — reproduced in promos.css
  (scoped to `.pr`). T0 may want these in base.css for every page.
* `.turbo-grad-text`, `.bc-cf*`, `.lb-lux-*`, `.bk2*`, `.bnp*`, `.ld*` rules ported; Tailwind utility soup re-expressed as
  `pr-* / bn-* / tb-* / lb-* / lbb-* / ev-* / okx*` classes. Raw hex only in the single page-palette block (colours with no token).

## Assets (assets/img/promos/…, all verified image/* 200)
bonus/ (banners vi+en, broker logos, v-race converted png→webp), lamboea/ (5 screens ×2 langs ×2 sizes, 5 agent steps ×2×2,
6 logo SVGs), turbo/ (exness.svg, logo-backcom.png, og), okx/, xm-lucky-draw/, events/.

## Tooling
devtools/T3-shoot.cjs (screens + text + net log, hides fixed overlays), T3-measure.cjs (computed styles),
t3/rules.cjs (which CSS rules match), t3/tiles.sh + ffmpeg montages, T3-interact.cjs (25 interaction checks +
overflow at 375/768/1280/1920 on all 29 routes), T3-tokenize-css.cjs (hex → tokens).
