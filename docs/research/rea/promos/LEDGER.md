# Promos area: reconstruction obligation ledger (REA evidence)

Scope: `/bonus` with its 5 detail pages, `/lamboea` with its 5 EA pages, `/exness-turbo`, `/okx-bot`, `/xm-lucky-draw` and `/su-kien-san`, in VI and EN (29 routes; see `docs/routes.json`, ticket T3).
Source: backcom.io, captured 2026-12-01 between 03:20 and 04:10 UTC. Tool: rea-agents 7.0.0 (`bash devtools/rea.sh`).
REA ledger: `ledger.json`, evidence `ev_92c7766d2ce11122b57f8dfb85debb5029ceb498cdf1f75403eda87fa4896e05`, ledger_id `rol_aa37752249a8b29aad6bb60019cd5923bb11f1fa6ddf7dbf1e5254b53f001b71`.
- The ledger has 48 obligations: the 34 reviewed obligations below, plus 14 that REA derived from the shipped JS. Those 14 are localStorage keys and the `/cdn-cgi/trace` call, listed in §9.
- Status is `unowned` for 36, `blocked` (only on dependencies) for 9 and `unknown` (data on the server side) for 3. Nothing is verified yet, because no rebuild exists.

Machine-readable files in this folder:
- `test-vectors.json`: 87 vectors with fields feature, page, inputs and expected, each carrying evidence ids.
- `endpoints.json`: network, external links and persistence.
- `obligations.json`: the source list behind this ledger.

## How to read the evidence ids

| Short name | Evidence id | Bundle file (this folder) | What it is |
|---|---|---|---|
| turboPage | ev_c2c7ac05…736fa (record ev_c2c7ac05288c3d64ae93845faec9bbea2af53870446af0c6ded93e5d3d54ab57) | exness-turbo-page.json | inspect-web-page with all 28 script sources (inline + chunks) |
| turboBundle | ev_f0e7bfa21b0c776b3e1ca3235faa77eda7be61c3e5e084eacc511ff66803c5f4 | exness-turbo-bundle.json | analyze-web-bundle: 30 scripts, 0 endpoints, 1 unresolved fetch candidate |
| turboCalcVi | ev_0c4929b7f2237237c554f22a180fcdee4190459f0dc6832e43e7aa147ee09e13 | exness-turbo-calc-scenario.json | VI scenario: lots, account, tier, gauge gear, tabs, leaderboard expand, copy, Nhấn Ga |
| turboEn | ev_92465a46d4766c7d28f1ec46fbae2fd9a1050e610f93ebeb6258d625fe062862 | exness-turbo-en-scenario.json | EN scenario: lot edges 1/300/37, Raw, tier 4/5, gear 5, End key, video dialog |
| turboHashM | ev_b8b497ce1557b1767516b76892ff5ca3fa13daa86538f46fcac913668547e80d | exness-turbo-vi-hash-m-scenario.json | 390px load with `#chuyen-doi-tac` |
| turboCompare | ev_cf918a73fced8c440bcccb58f0b7574d0cc6445a9b1be0f3ee3ed0d493702017 | compare-endpoints-exness-turbo.json | compare-static-and-observed-endpoints (JS app ev_615dfbe0… vs HAR ev_9eb21732…) |
| ldVi / ldViCopyFail / ldViM / ldEn | ev_19a18c14fa2c…, ev_69287b3839e3…, ev_c5cc6749f480…, ev_d2bf6cae6c6b… | xm-lucky-draw-*-scenario.json | Lucky-draw tabs, copy, video, countdown (VI, VI copy-reject, VI 390px, EN) |
| lamboLoad / lamboVi / lamboEn | ev_34a0b58c6dc9…, ev_a417847ed044…, ev_d5d293c7bddd… | lamboea-*-scenario.json | Hub with response bodies, then feature tabs, agent steps, FAQ |
| v10 / keltner / haScalp / lamboCopy | ev_6932dff4ab85…, ev_296edbd9b676…, ev_2b408450571e…, ev_5ea10a6365aa… | lambo-v10/keltner-break/ha-scalp/lambo-copy-vi-scenario.json | EA template instances |
| bonusVi / bonusEn | ev_df59aa594475…, ev_0047749f8779… | bonus-vi/en-scenario.json | Bonus hub |
| vantage / vantageM / ticket / nap100 / ldEvent / vrace | ev_989b10db69fe…, ev_17e9e27c2887…, ev_9e6e55533…, ev_83297dac5bb8…, ev_b1f0f5909624…, ev_5957e38e16bc… | bonus-*-scenario.json | Bonus detail template instances (vantageM = 390px) |
| okx / suKien | ev_ac36ecf68edf…, ev_d596f03dff75… | okx-bot-vi / su-kien-san-vi-scenario.json | Static pages |
| ldtb | ev_13715ad0785e7fd67d1cc96156f619ea6227689ac041b9ca74835b0ebb106b4a | ldtb-persist-vi-scenario.json | Turbo top-bar close, reload, risk-bar close, storage keys |
| HARs | turbo ev_9eb21732…, lucky-draw ev_3433244d…, lamboea ev_99f1605c…, bonus ev_bcaf0929… | har/*-har-evidence.json | inspect-web-network-capture |
| Listeners | see `listeners/*.json` (15 files, ids also in test-vectors.json → listenerEvidence) | listeners/ | inspect-web-event-listeners per control |

Full ids are in `devtools/rea-promos-build.cjs` (`EV` map). Recovered readable modules are in `modules/`, extracted with `devtools/rea-promos-mod.cjs` from scripts that `export-web-scripts` exported to `scripts-exness-turbo/`, `scripts-xm-lucky-draw/` and `scripts-lamboea/`.

---

## 1. Global elements on every promo page

**PROMO-01: Exness Turbo top bar `#ldtb` (persistence).** Evidence: ldtb, turboPage, listener `ldtbClose` (no direct listener, because the close click is delegated to the document).
- Markup comes first in `<body>`: `<div class="ldtb ldtb--turbo" id="ldtb" role="region" aria-label="Exness Turbo – Thưởng Thêm Cho Lệnh Đóng Trong 5 Phút" data-start="2026-10-01T00:00:00+07:00" data-end="2027-04-28T23:59:59Z">`. Inside it:
  - `a.ldtb-link[href=/vi/exness-turbo]`, containing `.ldtb-ico` (bolt svg), `.ldtb-tag` (`<span class=ldtb-ex>Exness</span> Turbo`), `.ldtb-sep`, `.ldtb-txt` ("Thưởng thêm tới <b>+5% hoa hồng</b> cho lệnh Exness đóng trong 5 phút"), `.ldtb-short` ("<b>+5% hoa hồng</b> lệnh ≤ 5 phút") and `.ldtb-go` ("Xem Chi Tiết" + arrow).
  - `button.ldtb-x#ldtbClose[aria-label="Đóng thông báo"]` with the text "×".
- The EN `aria-label` is "Exness Turbo – Extra Rewards On 5-Minute Trades". The EN link text is "Up to +5% extra on your rebate for Exness trades closed within 5 minutes", the short text is "+5% extra on trades ≤ 5 min", and the button reads "See Details".
- Inline `<head>` script (verbatim): `var u=parseInt(localStorage.getItem('bc_turbo_bar_until')||'0',10);if(u>Date.now()||Date.now()>Date.parse('2027-04-28T23:59:59Z'))document.documentElement.classList.add('ldtb-off');` inside try/catch. CSS: `.ldtb-off #ldtb{display:none!important}`.
- Close button, as a document-level delegated click on `#ldtbClose`:
  - It runs `preventDefault`, `stopPropagation` and `off()`, which adds `ldtb-off` and clears the timer.
  - It then sets `localStorage.bc_turbo_bar_until = String(Date.now()+7*864e5)`.
- The turbo variant has no `#ldtb-cd`, so no countdown runs in the bar. The `L` labels are empty strings.
- Test vectors (observed): close, then reload → the bar stays hidden, and storage holds `bc_disc_v1`, `bc_riskbar_v1` and `bc_turbo_bar_until`. With now > 2027-04-28T23:59:59Z the bar is hidden.

**PROMO-02: top-bar responsive layout and motion.** Evidence: turboHashM, ldtb, CSS.
- At ≤860px: padding becomes `8px 40px 8px 12px` at 13px, `.ldtb-txt` is hidden, `.ldtb-short` shows inline and `.ldtb-sep` is hidden.
- At ≤600px: the link no longer wraps (8px gap), `.ldtb-go` is hidden and `.ldtb-cd` gets `3px 8px` padding.
- The `:before` sweep runs `animation: 1.9s cubic-bezier(.16,1,.3,1) .7s both ldtb-sweep` (translate 0→560%, skew -20deg). Under `prefers-reduced-motion: reduce` it uses `display:none`.

**PROMO-33: dependency on T0 globals.** Evidence: ldtb, turboCalcVi, listeners `bcdc-ok` and `bc-rb-x`.
- On first load a modal disclaimer `#bcdc` ("Miễn Trừ Trách Nhiệm", button `#bcdc-ok` "ĐỒNG Ý") covers every promo page and blocks clicks. A click on a calculator button timed out until the dialog was dismissed.
- The dialog uses `bc_disc_v1` with a TTL of 2592000000 ms. Escape also dismisses it, and Tab is trapped inside it.
- The risk bar `#bc-rb` uses `bc_riskbar_v1='1'`.
- These are owned by T0. T3 pages must include the shared layout so the same blocking and persistence hold.

## 2. Exness Turbo (`/vi/exness-turbo`, `/en/exness-turbo`)
Client components come from chunk `/_next/static/chunks/0a8czr9l5p4b8.js`: TurboCalculator 78273, TurboJoin 75373, TurboCountdown 95999, TurboBoostGauge 96880, helpers 46519 and copy 9752. Copies are in `modules/exness-turbo-*.js`.

**PROMO-03: tier table (verbatim).** Evidence: turboPage, turboCalcVi.
`TURBO_TIERS=[{maxSeconds:60,pct:5},{maxSeconds:120,pct:4},{maxSeconds:180,pct:3},{maxSeconds:240,pct:2},{maxSeconds:300,pct:1}]`.
`turboTierFor(s) = (!Number.isFinite(s)||s<0) ? null : TURBO_TIERS.find(t => s<=t.maxSeconds) ?? null`.
`turboBonus(rate,s) = tier===null || !isFinite(rate) || rate<=0 ? 0 : rate*tier.pct/100`.
Test vectors with rate 7.96:

| Hold (s) | Bonus |
|---|---|
| 0, 45, 60 | $0.40 |
| 61, 120 | $0.32 |
| 150, 180 | $0.24 |
| 181, 240 | $0.16 |
| 270, 300 | $0.08 |
| 301, -1, NaN | $0.00 (tier null) |

A hold of exactly 300 s still earns +1%.

**PROMO-04: estimate formula (verbatim).** Evidence: turboPage, turboCalcVi, turboEn.
`turboEstimate(lots,rate,pct){ rebate=max(0,lots)*max(0,rate); bonus=rebate*max(0,pct)/100; total=rebate+bonus }`.
`usd(v) = "$" + v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})`, so 1234567.891 → "$1,234,567.89" and 2.9452 → "$2.95". Rounding happens only at display time.

**PROMO-05: calculator UI.** Evidence: turboCalcVi, turboEn, listeners `tb-lots`, `acct-pro` and `gear-3` (React root delegation in 06wssonxhfb4y.js).
- Slider `input#tb-lots type=range min=1 max=300 step=1`, default 20, followed by `<output for=tb-lots>`. The output reads "{n} lot" in VI and "{n} lots" in EN, and EN shows "1 lots" without singularizing.
- Account buttons (`aria-pressed`, default `std`): Standard (dot bg-accent), Pro (bg-nav), Raw & Zero (bg-info). Each shows `usd(rate)+" / lot"`.
- Hold buttons show the labels `≤ 60s`, `61–120s`, `121–180s`, `181–240s`, `241–300s` with `+5%`…`+1%`, default index 0.
- The result card has `aria-live=polite`. It shows:
  - "Hoa hồng Exness trả" (EN "Rebate paid by Exness") followed by the account label and `usd(rebate)`.
  - "Thưởng Exness Turbo +p%" followed by `+usd(bonus) / tháng` (EN "/ month").
  - "Tổng nhận mỗi tháng" (EN "Total per month") followed by `usd(total)`.
  - A note.
- Observed vectors (`test-vectors.json` TV-001…011):

| Lots | Account | Tier | Rebate | Bonus | Total |
|---|---|---|---|---|---|
| 20 | std | +5% | $159.20 | +$7.96 | $167.16 |
| 100 | std | +5% | $796.00 | +$39.80 | $835.80 |
| 100 | pro | +5% | $347.00 | +$17.35 | $364.35 |
| 100 | pro | +4% | $347.00 | +$13.88 | $360.88 |
| 1 | std | +5% | $7.96 | +$0.40 | $8.36 |
| 1 | raw | +5% | $3.00 | +$0.15 | $3.15 |
| 1 | raw | +1% | $3.00 | +$0.03 | $3.03 |
| 300 | raw | +1% | $900.00 | +$9.00 | $909.00 |
| 37 | raw | +1% | $111.00 | +$1.11 | $112.11 |
| 37 | std | +1% | $294.52 | +$2.95 | $297.47 |
| 37 | std | +2% | $294.52 | +$5.89 | $300.41 |

- Layout: `lg:grid-cols-[1.25fr_1fr]`, stacking to one column below lg.

**PROMO-06: rates are server data.** Evidence: turboCalcVi, turboEn, turboCompare.
- The props are `rates:{std:7.96,pro:3.47,raw:3,liveAt:"10:10 01/12/2026"}`, with EN `liveAt:"03:10 UTC, 1 Dec 2026"`.
- Note text: "Hoa hồng vàng (XAUUSD) theo bảng live của Exness lúc {liveAt}, làm mới 15 phút một lần."
- Between captures `liveAt` changed from 09:10 to 10:10. The page is ISR (`s-maxage=60, stale-while-revalidate=600`), and the browser makes no fetch.
- The hero "02" card and the gauge use `rate:7.96`, the Standard rate.
- Rebuild: put these values in `src/data/promos/turbo.json` with a build timestamp. VI formats the time in VN time ("HH:MM DD/MM/YYYY") and EN in UTC ("HH:MM UTC, D Mon YYYY").

**PROMO-07: period countdown.** Evidence: turboPage, turboCalcVi, turboEn.
- `turboPeriod(now)` (verbatim):
  - Before `2026-10-31T17:00:00Z`, the state is `soon` with that instant as target.
  - After `2027-04-28T23:59:59Z`, the state is `ended`.
  - Otherwise the state is `live`. The month and year come from `new Date(now+7h)` in UTC. If `12*y+m < 24323`, the period is forced to 2026-11. The target is `min(Date.UTC(y,m,1) - 7h - 1000ms, end)`, the last second of the VN month.
- `turboCountdownParts(ms)`: `[floor(t/86400), floor(t%86400/3600), floor(t%3600/60), t%60]` with `t=max(0,floor(ms/1000))`.
- Each unit renders as `padStart(2,"0")` with labels ngày/giờ/phút/giây (EN days/hrs/min/sec).
- The label is `live`, "Kỳ Tháng {m}/{y} chốt sổ sau" where `{m}` is zero-padded (EN "Period {m}/{y} closes in"); `soon`, "Exness Turbo bắt đầu sau"; or `ended`, "Exness Turbo đã kết thúc. Cảm ơn bạn đã tham gia." The ended state renders only the paragraph plus the sub-line, with no boxes.
- Sub-line: "Diễn ra 01/11/2026 – 28/04/2027."
- It ticks every 1000 ms (`setInterval`, seconds resolution). The SSR or no-JS state shows "--" in each box and an empty label. The countdown has `role="timer"`.
- Observed at 2026-12-01 ~03:35:59Z: "Kỳ Tháng 12/2026 chốt sổ sau 30 ngày 13 giờ 24 phút 01 giây".
- Vectors TV-026…034 cover the boundaries:

| Now (UTC) | Result |
|---|---|
| 2026-10-31T16:59:59Z | soon, 0,0,0,1 |
| 2026-10-31T17:00:00Z | live 11/2026, target 2026-11-30T16:59:59Z, 29,23,59,59 |
| 2027-04-15T00:00:00Z | live 04/2027, target capped at 2027-04-28T23:59:59Z |

**PROMO-08: boost gauge geometry.** Evidence: turboPage, turboCalcVi, turboEn.
- SVG `viewBox="0 0 260 186"`. Polar point `l(deg,r) = [(130+r·cos).toFixed(2), (124+r·sin).toFixed(2)]`. Angle `i(s) = 150 + 240*clamp(s,0,360)/360`.
- 36 arc segments. Segment k covers seconds `10k+1.4 … 10k+8.6` at radius 102 with stroke width 14. Its tier is `floor(k/6)` for k<30, otherwise -1 (`stroke-down`, red).
  - Opacity when lit (`10k < value`): `[1,.8,.62,.46,.32][tier]`, or .9 for red.
  - Opacity when unlit: .1, or .16 for red.
- 37 ticks from r112 inward to r102+17 (major, every 6th, `stroke-ink-4` 1.6) or r102+13 (`stroke-hairline` 1).
- Labels 60, 120, 180, 240 and 300 sit at r80 in 10px mono. The needle runs from r78 to r114, `stroke-ink` 4.
- Centre stack:
  - 5 pills, lit when `index < pct`.
  - "Turbo" or "Hết Turbo" (EN "Turbo Off").
  - `+{pct}%`, or "0%" in red.
  - `m:ss · {row label}`, or "≥ 301 giây" (EN "≥ 301 sec").
- Radial glow opacity is `pct/5`.
- Gear buttons "Phút 1…5" (EN "Min 1…5") show `+5%…+1%` in a group labelled "Chọn phút đóng lệnh" (EN "Pick the minute you close in"). An sr-only live line reads "{row}: +{pct}% hoa hồng".
- Example line: "1 lot vàng Standard giữ {secs} giây: hoa hồng $7.96, thưởng thêm {bonus}.". The gears demo 45, 90, 150, 210 and 270 s, so the bonus is $0.40, $0.32, $0.24, $0.16 or $0.08. Gear 3 (150 s, $0.24) was observed in VI and gear 5 (270 s, $0.08) in EN.

**PROMO-09: gauge motion.** Evidence: turboCalcVi, turboEn.
- Easings:
  - x(t) = 1-(1-t)^3
  - h(t) = t<.5 ? 4t^3 : 1-(-2t+2)^3/2
  - m(t) = 1+2.2(t-1)^3+1.2(t-1)^2 (overshoot)
  - u(t) = t
- Intro, run once when 60% visible (IntersectionObserver threshold .6, then disconnect): [0, 220ms, x], [352, 1250ms, h], [343, 70ms, u], [352, 70, u], [345, 70, u], [gearSeconds[sel], 950ms, m].
- A gear click jumps straight to `[gearSeconds[n], 650ms, m]`. The "Nhấn Ga" / "Rev It" button (title "Chạy lại kim từ 0 tới 6 phút") replays the intro.
- Each new animation cancels the previous rAF (cancellation case). Under `prefers-reduced-motion` the needle sets the final value at once. The readout uses `Math.round(value)`.

**PROMO-10: join tabs.** Evidence: turboCalcVi, turboEn, turboHashM, listener `tab-have`.
- Tabs are `fresh` and `have`, with anchors `{fresh:"dang-ky", have:"chuyen-doi-tac"}` (EN `{fresh:"sign-up", have:"switch-partner"}`).
- The selected tab is `hash === #anchors.have ? have : hash === #anchors.fresh ? fresh : (last clicked ?? "fresh")`, kept in sync through a `hashchange` subscription.
- A click runs `history.replaceState(state, "", "#"+anchor)` without a scroll jump. The observed final URL was `…/exness-turbo#chuyen-doi-tac`, with history length 2 and no new entry.
- Keyboard: ArrowRight or ArrowLeft toggles, Home selects fresh, End selects have, and focus moves to the tab (observed: End gave `#switch-partner`). Selected tab `tabIndex=0`, the other −1. Panels have `role=tabpanel hidden`.
- Hero links "Mở Tài Khoản Exness" (`#dang-ky`) and "Chuyển đối tác về Backcom.io" (`#chuyen-doi-tac`) select a tab through the hash.
- Loading with `#chuyen-doi-tac` selects `have` (observed at 390px).

**PROMO-11: copy chips.** Evidence: turboCalcVi, turboEn, listener `data-copy` (none on the button, because the click is delegated on the TurboJoin root).
- Markup: `.bc-cf-row > .bc-cf-lbl + .bc-cf-val + button.bc-cf-copy[data-copy][aria-label="Sao chép: Mã giới thiệu"]` (EN "Copy: …"). Values are `backcomio` and `https://one.toexness.com/a/backcomio`.
- `copyText`: try `navigator.clipboard.writeText`. If that is missing or throws, use a readonly fixed `opacity:0` textarea with `select()` and `execCommand("copy")`.
- On success add `.is-done` for `COPIED_MS=1600`. Clicks are ignored while `.is-done` is set.
- Observed `.is-done` in headless, where the fallback path ran.

**PROMO-12: video dialog.** Evidence: turboEn.
- The button "Video Hướng Dẫn" (EN "Video Guide") calls `dialog.showModal()` and mounts `<iframe src="https://www.youtube-nocookie.com/embed/{id}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen>`.
- The dialog is `w-[min(880px,calc(100vw-24px))]` with a blurred black/70 backdrop.
- It closes on a backdrop click (`target===currentTarget`), the close button (aria "Đóng"/"Close") or Esc. `onClose` unmounts the iframe.
- Video ids: VI fresh `YRZq7vX2gkc`, VI have `btm2jAxmcB0`, EN fresh `bMIuK2nJ0fk`, EN have `g_Tc_Kw1SdM`.

**PROMO-13: leaderboard (server data, hourly).** Evidence: turboCalcVi, turboPage.
- Header: "Kỳ Tháng 12/2026" and "**29** tài khoản có thưởng · Cập nhật 10:09 01/12/2026", followed by a note and the CTA "Kết Nối App Để Nhận Thưởng" linking to app.backcom.io/vi/login.
- Table columns: Hạng, Tài Khoản (`427***70`: 3 digits, `***`, last 2), Lệnh ≤ 5 phút, Lot (2 dp), Thưởng dự kiến ($, 2 dp).
- Rows 1–10 are visible. `<details class="group/more">` holds rows 11–N, with the summary "Xem Hạng 11–{N}".
- Sorting is by reward descending. The data changed between 09:48, 10:09 and 10:35: ranks 9 and 10 changed. A static rebuild therefore needs a snapshot JSON (rows plus `updatedAt`) and must render the summary label from N.
- Footnote about provisional numbers and masking.

**PROMO-14: native `<details>` accordions on all promo pages.** Evidence: lamboVi, vantage, ticket, v10, listener `lambo-faq-summary` (no JS).
- The first FAQ item has `open`. Items are independent and have no `name`. The "+" icon rotates via `group-open`.
- Lists: FAQ on turbo (6 items), lamboea (7), bonus details (5–6), plus the EA risk/requirements lists (all collapsed).

## 3. XM Lucky Draw (`/vi/xm-lucky-draw`, `/en/xm-lucky-draw`)
Legacy Elementor content sits inside `.bc-elx`, with the inline script `#bc-ld-js`. CSS is in `0lux2klsmsnyd.css`.

**PROMO-15: countdown.** Evidence: ldVi, ldEn, ldViM.
- `.ld[data-start="2026-10-01T00:00:00+07:00"][data-end="2026-10-31T23:59:59+07:00"]`.
- `tick()` runs every 1000 ms and has three branches:
  - `now<st`: `data-phase=before` and label `L.before`.
  - `now<=en`: `running` and `L.running`.
  - Otherwise: `ended`, label `L.ended`, paint 0 and `clearInterval`.
- Cells are `[data-u=d|h|m|s]` with zero padding (days padded to 2 as well).
- Labels: VI "Sự kiện bắt đầu sau" / "Thời gian còn lại" / "Chương trình đã kết thúc"; EN "Starts in" / "Time remaining" / "Promotion has ended".
- The server HTML ships `data-phase="running"` and the label "Sự kiện bắt đầu sau 00 ngày…"; the first tick corrects it.
- Observed 2026-12-01: "Chương trình đã kết thúc 00 ngày 00 giờ 00 phút 00 giây". CSS: `.ld[data-phase=ended] .ld-count-boxes{opacity:.45}`.

**PROMO-16: join tabs (CSS only).** Evidence: ldVi, listener `ld-label-ldjoin2` (none).
- `input.ld-jr[type=radio][name=ldjoin]#ldjoin1[checked]` and `#ldjoin2` are visually hidden. Labels are "Chưa có tài khoản XM" and "Đã có tài khoản XM".
- `#ldjoinN:checked ~ .ld-jpanelN{display:block}`. The active label gets the lime→mint gradient.
- Observed: clicking label 2 showed the panel with the 5 steps, the link "Tạo tài khoản dưới mã BCGLOBAL", "Video: chuyển đối tác", and links to `/vi/cach-chuyen-ib-doi-tac-xm-de-nhan-hoan-phi` and `/vi/xm-checker`. Clicking back restored panel 1.

**PROMO-17: copy code.** Evidence: ldVi, ldViCopyFail, listener `ld-copy`.
- `button.ld-copy[data-code=BCGLOBAL]`. When `navigator.clipboard.writeText` exists, it is called; on success `.is-ok` is added for 1800 ms, which shows `.ld-copy-ok` "Đã chép" and hides the icon.
- **Rejection is silent**: `.catch(function(){})`, with no fallback. Observed: no `.is-ok` within 3 s in a headless profile without clipboard permission.
- The `execCommand` fallback runs only when the clipboard API is absent. This differs from Turbo (PROMO-11) and must be kept as is.

**PROMO-18: video lightbox.** Evidence: ldVi, listeners `ld-vid` and `ld-vclose`.
- Buttons are `.ld-vid[data-v]`: `2lIVW3ZmeAA` ("Video: đăng ký mới") and `m54aacypP4Q` ("Video: chuyển đối tác").
- A click sets the frame's innerHTML to `<iframe data-lazyloaded="1" src="about:blank" data-src="https://www.youtube-nocookie.com/embed/{id}?autoplay=1&rel=0" …>` plus `<noscript>`, unhides `#ld-vbox` (dialog "Video hướng dẫn") and sets `body.style.overflow='hidden'`.
- `[data-vclose]` (backdrop and ×) or Escape closes it: hidden, frame emptied, overflow reset.
- **Observed defect: no request to youtube-nocookie is ever made, because no lazy-loader swaps in `data-src`.** A faithful rebuild has the same DOM; the decision is recorded in Gaps.

**PROMO-19: lucky-draw mechanics (content).** Evidence: ldVi, ldEn, ldEvent.
- Prize: 5 winners × $100 = $500, "Không xếp hạng, không đua top".
- All 4 conditions are required within 01/10–31/10/2026 (VN):
  1. Deposit ≥ $100.
  2. 0.5 lot Standard **or** 1.5 lot Ultra Low.
  3. Registered and traded under code BCGLOBAL.
  4. Only GOLD / FX / BTCUSD volume counts.
- Flow: you qualify, XM compiles the list after the end date, and 5 winners are drawn at random.
- There is no on-page draw, no randomizer and no leaderboard. The eligibility vectors are TV-067…069.
- The `/bonus/xm-lucky-draw-event` card page is the bonus-template version of the same program.

**PROMO-20: ElementorRuntime.** Evidence: ldVi (module 23535 in `0m8nmpi5wemqo.js`).
- It re-executes `.bc-elx script:not([data-bc-ran])` once. When `window.__bcElxParsed===1`, existing scripts are only marked as run.
- It also wires `.e-n-tabs`, `.eael-adv-accordion`, carousels, popups and forms. No promo page uses these apart from the `.ld` script.
- Rebuild: run the `.ld` logic exactly once.

## 4. LamboEA hub (`/vi/lamboea`, `/en/lamboea`)
Chunk `09jkxcbyl-5dt.js`: LamboFeatures 41968, LamboAgent 98347 (`modules/lamboea-*.js`).

**PROMO-21: feature tabs.** Evidence: lamboVi, lamboLoad, listener `lambo-tab-tracker`.
- Tabs are `terminal`, `tracker` and `accounts`, labelled "Terminal", "Tracker" and "Tài Khoản" (EN "Accounts"). The tablist has 3 columns.
- Keyboard: ArrowRight goes to `(i+1)%n` and ArrowLeft to `(i-1+n)%n`; Home and End are supported; focus follows.
- Observed sequence: click Tracker, then ArrowRight gives Accounts, then ArrowRight wraps to Terminal.
- Each panel holds a title, body, 3–4 bullet points and a screenshot (`srcSet` 661w/1322w) with a caption note.

**PROMO-22: agent 5-step guide.** Evidence: lamboVi, listener `lambo-step-1`.
- A vertical tablist (`aria-orientation=vertical`) with numbered steps:
  1. "Mở Một Biểu Đồ Mới Cho Agent"
  2. "Tìm LamboEA_Agent Trong Navigator"
  3. "Kéo Thả Vào Biểu Đồ Mới"
  4. "Giữ Nguyên Và Bấm OK"
  5. "Kiểm Tra Agent Đã Chạy"
- Keyboard: ArrowDown or ArrowRight goes to the next step, ArrowUp or ArrowLeft to the previous one, with wrap; Home and End are supported.
- All 5 `ShotImg` sit in one grid cell. The active one is `opacity-100`, the others `opacity-0 hidden`, with a 200 ms opacity transition. Only the active image has alt text ("Hướng Dẫn Gắn Agent, Bước N: …").
- Observed: step 3, ArrowDown gives 4, End gives 5, ArrowRight wraps to 1.
- Images: `/lamboea/lamboea-agent-{1..5}-{vi|en}-{661|1322}.webp`.

**PROMO-23: hub content and data.** Evidence: lamboVi, lamboEn.
- Download CTA "Tải LamboEA Cho Windows" links to `https://download.backcom.io/lamboea/LamboEA-Setup.exe`. Below it: "Bản 1.0.0 · Windows 10/11 64-bit · cần MT5 và tài khoản Backcom.io · ~114 MB", plus the SmartScreen note.
- Bot library cards, each with a "Xem Chi Tiết Bot" link to `/vi/lamboea/{slug}`:

| Bot | Version | Status | Line |
|---|---|---|---|
| Lambo V10 | v1.1.0 | Đang Mở | "chạy tiền thật từ 20/10/2026" |
| Keltner Break | v1.7.0 | Chỉ Demo | |
| Lambo Copy | v1.0.0 | Chỉ Demo | |
| Lambo Mirror | v1.2.0 | Chỉ Demo | |
| HA Scalp | v1.1.0 | Sắp Lên Kệ | |

- Also: the five "Bộ An Toàn" brakes, requirements, FAQ (7), support links (`https://t.me/jacklambo`, `https://t.me/BackcomTradingClub`) and JSON-LD `SoftwareApplication`.

## 5. EA detail pages (`/lamboea/{lambo-v10,keltner-break,lambo-copy,lambo-mirror,ha-scalp}`)

**PROMO-24: EA template.** Evidence: v10, keltner, haScalp, lamboCopy.
- Page parts:
  - Breadcrumb Trang Chủ / LamboEA / {Bot}.
  - Status badge and one-liner.
  - CTA "Tải LamboEA Để Cài Bot". It is absent on HA Scalp, which has status Sắp Lên Kệ.
  - Spec list: Mã, Khung, Kiểu, Loại Bot, Bản.
  - The note "Số đo của bot … chỉ xem trong app LamboEA".
  - "Bot Chạy Thế Nào".
  - Risk-level card (Rất Cao / Cao …), repeated near the bottom.
  - "Rủi Ro Cần Biết" `<details>` list, collapsed (V10 4, Keltner 6, Copy 4, Mirror 5).
  - "Nhật Ký Phiên Bản" with dates.
  - "Cần Có Để Chạy" (some items are `<details>`).
  - "Cài Bot Vào MT5".
  - "Các Bot Khác", the other 4 bots with status badges.
  - The risk warning.
- **There are no performance stats, equity charts or numbers on the web.** The page says the figures exist only in the app. The `<path>` elements are icons, not charts, and there is no canvas. This is a negative obligation: do not invent charts.

## 6. Bonus hub and bonus details

**PROMO-25: hub `/{lang}/bonus`.** Evidence: bonusVi, bonusEn.
- Stats dl: "2 Ưu đãi đang chạy" and "2 Sàn có ưu đãi" (EN "Live offers" / "Brokers with offers").
- "Đang Diễn Ra" holds two cards:
  - Vantage · Khối Lượng, badge MỚI, "X3 Điểm VC LevelUP", until 28/02/2027.
  - XM · Nạp Tiền, badge HOT, "Nạp 100% + Bonus tới $1,700", "Không giới hạn".
- "Bonus Và Hoàn Phí Cùng Lúc", a 3-step explainer with the link "Xem Hoàn Phí Các Sàn" to `/vi/broker`.
- "Đã Kết Thúc": VI has 3 items (XM Đổi Ticket, ended 20/10/2026; XM Lucky Draw, 31/10/2026; V-Race Season 1, 14/09/2026). EN has only "XM Lucky Draw — Five Winners Drawn At Random" with "Ended 31 Oct 2026".
- The stats equal the number of live offers and distinct brokers (an inference: 2 offers from 2 brokers).

**PROMO-26: detail template.** Evidence: vantage, ticket, nap100, ldEvent, vrace.
- Page parts:
  - Breadcrumb Trang Chủ / Khuyến Mãi / title.
  - Status chip "Đang diễn ra" or "Đã kết thúc".
  - Type badge and title.
  - Primary CTA plus "Xem Cách Nhận" (anchor).
  - "Vẫn nhận hoàn phí trọn đời qua Backcom.io".
  - Facts: Phần thưởng / Sàn / Trạng thái / Thời gian "dd/mm/yyyy → dd/mm/yyyy".
  - About, guide images, steps, T&C list, FAQ (`<details>`, first open).
  - Desktop sticky aside "Tóm Tắt Ưu Đãi" (`max-lg:hidden`) with CTA, Sàn, Loại, Trạng thái, "Cách nhận N bước" and "Hoàn Phí {Broker}".
  - "Ưu Đãi Khác" listing all other offers (not self) and "Xem Tất Cả" linking to `/vi/bonus`.
- Ended programs show the banner "Chương trình đã kết thúc ngày DD/MM/YYYY. Nội dung bên dưới giữ lại để tham khảo." and replace the CTA with "Xem Ưu Đãi Đang Chạy", which links to `/vi/bonus`.
- JSON-LD Offer and BreadcrumbList.

**PROMO-27: mobile action bar.** Evidence: vantageM.
- `#bnp-mbar.bnp-mbar.fixed.inset-x-0.bottom-0.z-[1050].lg:hidden` holds the broker name, headline and CTA, plus a risk line.
- Below 1023.98px: `html:has(#bnp-mbar){padding-bottom:104px}`, `#bc-rb` is hidden and `.bc-support` moves to `bottom: calc(1rem + 104px)`.
- Background is the page colour at 92% with `blur(12px)`. Under `prefers-reduced-transparency` it is solid.

**PROMO-28: Vantage X3 "form".** Evidence: vantage, vantageM.
- "Đăng Ký Nhận X3" links to `https://forms.gle/5ixd8B16eyNa1p3ZA` (`target=_blank rel="noopener noreferrer"`) in 3 places: hero, aside and mobile bar.
- There is no on-site form and no POST. It was not submitted.
- Content formulas: 1 VC per 10,000 USD notional (100 VC per 1M), and VC × 3 after 28/02/2027 (500 → 1,500). VC counts only for trades held at least 10 minutes. Vectors TV-084 and TV-085.

**PROMO-29: XM ticket cashback (ended program content).** Evidence: ticket.
- 1 ticket = 400,000 USD, and fractional tickets are pro-rata (3M → 7.5 tickets).
- Tiers (volume range, credited volume, max tickets, $/ticket, tier max, cumulative):

| Range | Credited | Max tickets | $/ticket | Tier max | Cumulative |
|---|---|---|---|---|---|
| 0–1.2M | 400K | 1 | $3 | $3 | $3 |
| 1.2–2M | 800K | 2 | $3 | $6 | $9 |
| 2–6M | 4M | 10 | $4 | $40 | $49 |
| 6–20M | 14M | 35 | $5 | $175 | $224 |
| 20–30M | 10M | 25 | $6 | $150 | $374 |
| 30–40M | 10M | 25 | $7 | $175 | $549 |
| >40M | unlimited | unlimited | $8 | | |

- Examples: 2M → $9 and 23M → $269. Vectors TV-077…083. The 0.4–1.2M range is ambiguous on the source.
- Second table: gold at 4,400 $/oz (1 lot ≈ 440,000 USD) with Backcom $18/lot, giving $/lot from $19.10 up to a $26.80 maximum. Render verbatim.

## 7. Other pages

**PROMO-30: okx-bot.** Evidence: okx.
- Hero H1 "Giao Dịch Tự Động Với OKX BOT", the subline "Xây dựng nguồn thu nhập thụ động bền vững với OKX Bot – độc quyền trên Backcom.io", and the CTA "Tìm Hiểu Ngay" with `href="#"` (a dead link on the source).
- Risk warning. EN exists as well.

**PROMO-31: su-kien-san (VI only).** Evidence: suKien.
- H1 "Tổng Hợp Sự Kiện" over 5 cards (h4 title, excerpt ending "…") that link to **absolute** `https://backcom.io/vi/{slug}` URLs: hfm-loyalty…, bybit-airdrop…, xm-bonus-100-moi-nhat, su-kien-bybit-moi-ban-be…, lbank-bonus-futures-2258-usdt-khong-kyc-2.
- Only the LBank card shows the date "17/12/2025 - 31/12/2025".
- No pagination, filter or JS.

## 8. Network, data and locale

**PROMO-32: no application API.** Evidence: turboCompare, turboBundle, the 4 HARs, all scenarios.
- analyze-web-bundle found 0 endpoints.
- compare-static-and-observed-endpoints found 2 unresolved static candidates in the Next/React runtime and 42 observed request groups, all of them assets, with 0 matches.
- Non-asset traffic: the document GET, Cloudflare `/cdn-cgi/trace` (fetch, T0 GA-lite), the Cloudflare challenge XHR, GA `g/collect`, and the YouTube iframe (turbo only).
- CORS: everything is same-origin, apart from GA (no-cors beacon) and YouTube (iframe). Details are in `endpoints.json`.
- The rebuild must not add fetches. Data lives in build-time JSON.

**PROMO-34: locale parity.** Evidence: turboEn, ldEn, lamboEn, bonusEn.
- EN routes: bonus; the 3 bonus details vantage, xm-lucky-draw-event and nap-100; lamboea and its 5 EA pages; exness-turbo; okx-bot; xm-lucky-draw. su-kien-san, xm-doi-ticket and v-race are VI only.
- Every label has an EN string, quoted in the sections above: countdown, gauge, calculator, tab anchors `sign-up` / `switch-partner`, EN `liveAt` format and EN dates "31 Oct 2026".

## 9. Ledger-derived (REA candidates from the shipped JS, status `unowned`)
- `bc_turbo_bar_until` (2 sites): PROMO-01.
- `bc-theme` (2), `bc_consent_v1` (2) and 6 generic `local-storage` sites in the shared chunks are T0 globals and are listed for completeness.
- Endpoint `/cdn-cgi/trace` comes from the T0 GA-lite script. Endpoint `e` is an unresolved dynamic `fetch(e)` in the Next runtime and is not an app API.

## Gaps and decisions for the builder
1. `recover-javascript-sources` is unavailable, because it needs a Linux Wakaru binary (`REA_WAKARU_COMMAND`). Modules were extracted verbatim and lightly formatted with `devtools/rea-promos-mod.cjs` instead.
2. Turbo rates and the leaderboard come from server-side sources (the Exness live table and the Backcom DB) that the client cannot see. A static rebuild needs snapshots plus timestamps. Live parity needs a backend, which is deferred per DECISIONS.md.
3. The lucky-draw video never loads on the source (PROMO-18). Faithful means the same DOM; T3 must decide whether to set `src` directly. The lucky-draw copy also fails silently when the clipboard is denied (PROMO-17).
4. Both programs have ended (lucky draw since 31/10/2026). The "before" and "running" states were derived from code, not observed. The Turbo `soon` state was likewise derived only.
5. The `/vi/bonus` document stream sometimes took more than 60 s, which is origin slowness; 3 scenario runs timed out and were retried successfully.
6. Not exercised: Turbo dialog backdrop click; lamboea, EN bonus details and lambo-mirror interactions (template-identical to captured instances); visual screenshots (prior T3 shots exist in `docs/research/T3-promos-events/shots`).
