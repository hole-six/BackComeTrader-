# Brokers area: reconstruction obligation ledger

Scope: `/vi/broker`, `/en/broker`, `/en/exchange`, `/{vi,en}/so-sanh-hoan-phi-cac-san`, the 10 forex broker detail pages (VI + EN) and the 9 crypto exchange detail pages (EN). Exness, XM, OKX and Binance were covered in depth. HFM, Tickmill, VTMarkets and Bitunix were checked for template differences.

Source: live https://backcom.io, captured on 2026-12-01 with rea-agents 7.0.0 plus Playwright measurement scripts (`devtools/rea-brokers-*.cjs`).

REA ledger: `build_reconstruction_obligation_ledger` evidence **ev_32e87e9acc8369f73587835245413a5067e1ae8749898851a81798203f420483**, ledger id `rol_5843adedf5e21b5ffdd8dd0b816df8d27ac856ca30612791bcccfce701c79b4e`.
- It holds 60 obligations: the 51 reviewed `BRK-*` items below, plus 9 that REA generated from the static graph.
- The generated ones are: the `/api/reviews` and `/api/post-rating` endpoints, 3 localStorage sites, and 4 low-confidence "endpoint" candidates (`author`, `comment`, `website`, plus one unresolved call). The low-confidence ones are really `FormData.get()` reads and are covered by BRK-68.
- Every obligation has the status `unowned`, because no rebuild exists yet.
- Input catalogue: `ledger/obligations.json`. Merged evidence: `ledger/evidence-bundle.json`. Result: `ledger/ledger-result.json`.

Machine-readable companions:
- `endpoints.json` lists the APIs, with shapes and CORS results.
- `test-vectors.json` has 30 vectors (10 pure-function, 1 formula, 19 live UI flows) for automatic checks of the rebuilt pages.
- `data/*.json` holds the exact server props every client component receives, extracted from the saved HTML. These are the rate data source.
- `data/partner-links.json` is the inventory of partner links and codes.

## Evidence index (aliases used below)

| Alias | Evidence id | What |
|---|---|---|
| B-exness | ev_b934e0f5e0b59bce5cca4ede22b17a122cbd9569db3b440151c305754b191582 | analyze_web_bundle /vi/broker/exness (11 chunks, endpoints `/api/reviews`, `/api/post-rating`) |
| B-exness2 / B-vibroker / B-enexchange / B-okx / B-binance / B-xm / B-compare | ev_e078b230… / ev_7542c74e… / ev_fe62fa9e… / ev_aecaec43… / ev_a5fcd444… / ev_e39a7af8… / ev_85eda1dd… | analyze_web_bundle for each page type (`pages/*-bundle.json`). The compare page has **0** endpoints. |
| P-exness / P-vibroker / P-enexchange / P-okx / P-binance / P-xm / P-compare | ev_5de519e8… / ev_84186ce7… / ev_31d12ff0… / ev_4c7f2104… / ev_cb07e288… / ev_c735ac2b… / ev_a7307f88… | inspect_web_page (DOM, storage keys) (`pages/*-page.json`) |
| L-copy, L-tab, L-rvform, L-snext, L-strack, L-range, L-chip, L-more | ev_0431db96…, ev_969bcba3…, ev_99e9676e…, ev_5c3d6d3b…, ev_e700c5a2…, ev_0f501250…, ev_17d57c36…, ev_b75d513b… | inspect_web_event_listeners on Exness controls (`listeners/exness-*.json`). Native listeners point into `42ujrnudpb9f-.js`. |
| L-toggle, L-q, L-check, L-cxvol, L-cxchips, L-cmpth, L-tocl | ev_a884fdf3…, ev_9b27a5d9…, ev_80d0637e…, ev_2ed4dcfc…, ev_b2dfff06…, ev_699d9d7a…, ev_598c122c… | Hub and compare controls (`listeners/hub-*.json`). These are React-delegated: the click handler is in react-dom `06wssonxhfb4y.js:1:44995`. |
| S-exness | ev_ca1b66f942b034e9b38b653404c6a2ec84e7016cdd1921f9800c0b9bbdd64692 | capture_browser_scenario: Exness calculator (chip 50, lots 123, tier Pro, EUR/USD, compare bar Raw, existing-account tab) |
| S-hfm | ev_936ebd736344c6c2e04389f3bcbdd33787e99b5543da8158f8a4b8ac9c43f8c9 | Scenario: HFM symbol missing for the tier ("none" state) |
| S-okx | ev_ac8b03066fcd32adb70f88ee91e6240cdc98cb1fb68b599eb1b9b9a0ca14b2a3 | Scenario: OKX crypto calculator ($100K, rate 0.04, vol 2.5M) |
| S-vibroker | ev_50519fa2c704d2ad0d7963dc10df7784daebf467ed47a22686b8926f4e168a08 | Scenario: /vi/broker sort, filter, search, toggle, select |
| S-enexchange | ev_f3df3b080ebd91103dacdb66a779e5ef3ed327da464f8db60deebb32c595e8fa | Scenario: /en/exchange sort fast, filter two, rate maker |
| S-compare | ev_133fe24f7868afd837cff236344aea081b6f1b3718cc236cc37fa5d0b5fc8685 | Scenario: compare table sorts max, name, freq |
| H-har | ev_da3127dfe5c692f7fa074a96bac831d614e8f44a7c77e29abf24ff49a7d1b51f | inspect_web_network_capture of `api/brokers-session.clean.har` (5 pages, every chip and sort clicked) |
| C-endpoints | ev_8498ff83dc1dd80e485d26e5c4e6d2219e11fee950a196b2a9e4663c6eb320ad | compare_static_and_observed_endpoints: `/api/post-rating` matched exactly, `/api/reviews` not observed |
| A-js | ev_844e544d5aed7286240fd8cd4b432ef2ab0859bc5249c5776d4b669e7df4265f | analyze_javascript_application (`app-src/` chunks 42 + 0l, structure-only) |
| T-reviews, T-fetch, T-499 | ev_90711eb7…, ev_ba0560f6…, ev_56cb16ab… | trace_javascript_semantics: `/api/reviews` request construction (42:1:6457), and literal 499 flowing into the slider position expression |
| M:\<flow\> | `measure/observed.json` | Playwright live observation (reducedMotion=reduce), same flows, exact rendered strings |
| X:\<probe\> | `measure/extras.json` | Live probes: UTM rewrite, copy button, count-up timing, hash deep link, 390px layout |
| D:\<page\> | `data/<page>.json` | RSC props (rates, tiers, strings) extracted from the saved HTML of 2026-12-01 |
| J42:\<module\> | `app-src/42ujrnudpb9f-.js` (sha256 6e507b43…) | Shipped source of BrokerPageClient (module 8038), hub components (17868) and RebateCalc (12297) |
| J3u / J0l / J1k | `app-src/3uav081ov7jhd.js`, `0lndga4314193.js`, `1kz88hnlrw7z_.js` | TrackClicks (13409) / BlogRating + copyText (53993, 9752) / CompareTable + TocSpy (10791, 58552) |
| API | `api/probe.txt` | curl probes: API responses, CORS headers, partner redirects |

## A. Data source and routing

1. **BRK-01 Rates are server data.** Every rate, tier, score, licence, link and string reaches the client as Next.js RSC props or static HTML.
   - No client fetch loads rates, and no interaction triggers a request (BRK-81).
   - Rebuild: freeze these props into JSON (`data/*.json` is the exact shape) and render the same components from it.
   - The static rate table (`#hoan-phi` / `#rebates`) is prerendered HTML. Its footer reads e.g. "USD/lot · Live, theo spread hiện tại · cập nhật 09:10 01/12/2026 (giờ VN), làm mới 15 phút/lần".
   - Page caching: `cache-control: public, max-age=0, s-maxage=60, stale-while-revalidate=600`, `x-nextjs-stale-time: 300` (ISR).
   - Table cell format: values below 0.1 show up to 4 decimals (`$0.0796`, `$0.056`); others show 2 decimals (`$34.00`, `$0.40`).
   - Evidence: B-exness, B-vibroker, H-har, C-endpoints, D:\*, API.
2. **BRK-02 VI crypto routes.**
   - `/vi/exchange` returns 200 with the title "Sàn Crypto — Nội Dung Không Khả Dụng Bằng Tiếng Việt" and `<meta name="robots" content="noindex, follow">`.
   - `/vi/exchange/<slug>` returns 301 to `/en/exchange/<slug>`.
   - Neither is in routes.json. If they are added, keep the 301 and the noindex.
   - Evidence: API (curl), P-okx.
3. **BRK-03 Page-local datasets.** The compare page carries its own snapshot, which differs from the hub and detail data:
   - Exness: max $14.4 on the compare page vs $34 on the hub.
   - Vantage: score 4.0 vs 4.5. XM: 4.3 vs 4.6.
   - Copy each page's data verbatim. Do not "fix" it by sharing one dataset.
   - Evidence: D:vi_so-sanh-hoan-phi-cac-san vs D:vi_broker, P-compare, P-vibroker.

## B. Forex rebate calculator (`RebateCalc kind:"forex"`, section `#tinh-hoan-phi` / `#calculator`)

4. **BRK-10 Props contract.**
   - Shape: `{kind:"forex", tiers:[{key,label,hue,icon,art[]}], rows:[{symbol,label,cells:{[tierKey]:number}}], tier, symbol, s:{tier,symbol,lots,quick,result,month,year,perLot,cmp,none,note,risk}, cta:{href,label,target,rel}}`.
   - Default `tier` is the first tier and default `symbol` is `XAUUSD` on every broker page.
   - Exness tiers: standard 7.96 / pro 3.47 / raw 3 / standard_cent 0.0796 for XAUUSD, 13 symbols.
   - Evidence: D:vi_broker_exness, S-exness, J42:12297.
5. **BRK-11 Tier selector type.** `segmented = tiers.length <= 3 && tiers.every(t => t.label.length <= 24)`. Otherwise it is a listbox combobox.
   - Segmented: Tickmill (Classic/Raw), Ultima, VTMarkets (Link EXP/MVP/STP).
   - Combobox: Exness (4 tiers), XM (2 tiers, but labels of 25/27 chars), HFM, ICMarkets, Vantage, TMGM, ECMarkets.
   - Symbol selection is always a combobox.
   - Evidence: J42:12297 `M=`, M:vi-tickmill, M:vi-vtmarkets, M:en-xm, S-exness.
6. **BRK-12 Option meta.**
   - Tier options show `y(cells[tier])+"/lot"` for the current symbol, or `—`.
   - The tier whose rate equals the max across tiers gets `.is-hot`.
   - Symbol options show the rate for the current tier, or `—`, and never get hot.
   - Example (Exness, XAUUSD): `Standard $7.96/lot` (hot), `Pro $3.47/lot`, `Raw Spread & Zero $3/lot`, `Standard Cent $0.08/lot`.
   - HFM tier `Link Markup 1`: every symbol except Vàng shows `—`.
   - Evidence: M:vi-exness tierOptions/symbolOptions, M:vi-hfm, S-hfm.
7. **BRK-13 Lots state.**
   - `lots` starts at 10.
   - Number input: `type=number min=0 max=100000 step=1`, onChange `lots = v(Number(value),0,1e5)` where `v(e,t,s)=Number.isFinite(e)?Math.min(s,Math.max(t,e)):t`. Decimals are kept (2.5 stays 2.5).
   - Range: `min=1 max=500 step=1 value=Math.min(lots,500)`. Its onChange sets `lots=Number(value)`.
   - CSS vars on `.bk4-rangewrap`: `--p: ${100*E}%` and `--pn: E`, with `E=(Math.min(Math.max(lots,1),500)-1)/499`.
   - Bubble text: `${w(lots)} lot`, where `w=toLocaleString("en-US",{maximumFractionDigits:2})`.
   - Axis labels `1` and `500+`. Quick chips `10 lot`, `50 lot`, `200 lot` with `aria-pressed = lots===n`.
   - Test vectors:

     | Input | lots field | range | --p | bubble |
     |---|---|---|---|---|
     | lots 0 | 0 | 1 | 0% | `0 lot` |
     | lots -5 | 0 | 1 | 0% | `0 lot` |
     | lots 100001 | 100000 | 500 | 100% | `100,000 lot` |
     | lots 750 | 750 | 500 | 100% | `750 lot` |
     | lots 123 | 123 | 123 | 24.448897795591183% | `123 lot` |
     | lots 2.5 | 2.5 | 3 | 0.30060120240480964% | `2.5 lot` |

   - Evidence: J42:12297, L-range, L-chip, T-499, M:vi-exness, S-exness, TV-005/006/012.
8. **BRK-14 Result formula.**
   - `rate = rows.find(symbol).cells[tier]`; `C = lots*rate`.
   - Month: big `y(C)` followed by `s.month` (`/ tháng`, `/ month`).
   - Year: `"≈ " + y(12*C) + " " + s.year` (`mỗi năm`, `a year`).
   - Formula pill: `${w(lots)} lot × ${y(rate)}/lot · ${row.label}`.
   - The formatter is verbatim: `y(e)= e>=1e3 ? "$"+Math.round(e).toLocaleString("en-US") : e>=1 ? "$"+(Math.round(100*e)/100).toLocaleString("en-US",{maximumFractionDigits:2}) : "$"+e.toFixed(2)`.
   - Test vectors (Exness VI):

     | Inputs | Month | Year |
     |---|---|---|
     | 10 lot, Standard, XAU | `$79.6` | `≈ $955.2 mỗi năm` |
     | 50 lot | `$398` | `≈ $4,776` |
     | 200 lot | `$1,592` | `≈ $19,104` |
     | 123 lot | `$979.08` | `≈ $11,749` |
     | 0 lot | `$0.00` | `≈ $0.00` |
     | 100000 lot | `$796,000` | `≈ $9,552,000` |
     | 10 lot, Pro, EUR/USD | `$14.9` | `≈ $178.8` (formula `10 lot × $1.49/lot · EUR/USD`) |
     | 10 lot, Standard Cent, XAU | `$0.80` | `≈ $9.55` |
     | 0.5 lot, Standard Cent | `$0.04` | `≈ $0.48` |
     | XM EN: 50 lot, Ultra Low, EUR/USD | `$157.5` | `≈ $1,890 a year` |

   - Evidence: S-exness, M:vi-exness, M:en-xm, TV-001/011/012/013.
9. **BRK-15 Missing cell.** When `cells[tier]` is undefined:
   - The output shows only `s.none` ("Mã này không có ở loại tài khoản đã chọn — hãy đổi loại tài khoản khác." / "This symbol isn’t offered on the selected account type — pick another one.").
   - There is no big number, year or formula.
   - The compare list drops the tiers that lack the symbol.
   - Example: HFM `Link Markup 1` + `Bạc (XAG/USD)` gives the none text, and the compare list shows `Premium $96`, `Zero $56`, `Pro $56`.
   - Evidence: S-hfm, M:vi-hfm.
10. **BRK-16 Compare-by-tier bars.**
    - Rendered only when `s.cmp` is set and at least 2 tiers have the symbol.
    - Each tier is a button `.bk4-cmpbar` showing its label and `y(lots*rate)`, with `aria-pressed = tier===selected` and fill `transform: scaleX(rate/maxRate)`. maxRate 0 gives scaleX(0).
    - Clicking a bar selects that tier.
    - Exness XAU at 10 lot: `Standard $79.6` (scaleX(1)), `Pro $34.7` (scaleX(0.43593)), `Raw Spread & Zero $30` (0.376884), `Standard Cent $0.80` (0.01).
    - The bar amounts are **not** animated.
    - Evidence: S-exness step cmp-raw, M:vi-exness.
11. **BRK-17 Count-up.**
    - The big number and the year use hook `N(target, 380)`. Each rAF frame computes `o=min(1,(now-start)/380)` and `value = from + (to-from)*(1-(1-o)^3)`.
    - It restarts from the current displayed value when the target changes. With `prefers-reduced-motion: reduce` the duration is 0 (one frame).
    - Live samples, 10 to 200 lot: 37ms `$79.6`, 109 `$314.61`, 182 `$902.25`, 253 `$1,340`, 329 `$1,512`, 405 `$1,586`, 479 `$1,592`.
    - The crypto calculator animates fees, result and year the same way. Split lines and the formula are immediate. The OKX scenario snapshots catch fees/result still showing the previous values right after a click, while the split lines are already updated.
    - Evidence: J42:12297 `N()`, X:countup, S-okx, TV-010/029.
12. **BRK-18 Calculator CTA.** `<a class="bk2-cta" href={cta.href} target={cta.target} rel={cta.rel}>{cta.label} →</a>`. For example `https://go.backcom.io/exness?utm_source=web-vi&utm_medium=broker_hero&utm_campaign=broker-exness`, target `_blank`, rel `nofollow noopener sponsored`, label "Nhận Hoàn Phí Ngay" / "Get Rebate Now". Evidence: S-exness, M:\*, D:\*.
13. **BRK-19 Combobox behaviour** (`button[role=combobox].bk4-pick` + `ul[role=listbox].bk4-menu`).
    - ArrowDown / ArrowUp: open, or move the active option. Alt+ArrowUp commits.
    - Home / End move to the first / last option. PageDown / PageUp move ±10 while open.
    - Enter / Space commit when open, open when closed. Escape closes. Tab commits the active option.
    - Printable keys do typeahead: the buffer resets after 700ms, matching uses `label.toLowerCase().startsWith`.
    - When opening, the menu flips up (`data-up`) if the space below is less than `min(340, 52*n+14)+12` and the space above is larger.
    - Pointerdown outside closes it. The active option scrolls into view (`block:"nearest"`). Options have `aria-selected`, `data-act` and a check icon.
    - Evidence: J42:12297 `k()`, S-exness.

## C. Crypto rebate calculator (`RebateCalc kind:"crypto"`, exchange detail `#calculator`)

14. **BRK-20 Props.** `{kind:"crypto", total, upTo, split:[{label,percent,backcom}], s:{volume,rate,rateHint,quick,fees,result,month,year,risk}}`.
    - OKX: total 50, split `20% from OKX · hourly` + `30% from Backcom.io · every Monday`.
    - Binance: total 30, upTo true, split `30% from Backcom.io · every Monday`.
    - Bitunix: 60, `from Bitunix · instant`.
    - Evidence: D:en_exchange_\*, P-okx, P-binance.
15. **BRK-21 Inputs.**
    - Volume: `number min=0 step=1000`, default 1000000, clamp `v(x,0,1e12)`.
    - Rate: `number min=0 max=1 step=0.005`, default 0.05, clamp `v(x,0,1)`, with a `%` suffix.
    - Volume quick picks [1e5, 1e6, 1e7], labelled `s>=1e6?"$"+s/1e6+"M":"$"+s/1e3+"K"`. Rate quick picks [0.02, 0.05, 0.10], labelled `toFixed(2)+"%"`. A chip is pressed only on an exact match.
    - Vectors: volume -1 becomes 0; 1e13 becomes 1000000000000; rate 1.5 becomes 1.
    - Evidence: J42:12297 `f()`, S-okx, M:en-okx, TV-017.
16. **BRK-22 Formulas.**
    - `fees m = vol*rate/100`; `rebate x = m*total/100`; `year = 12*x`; each split line is `y(m*percent/100)`.
    - Year line: `(upTo?"≤ ":"") + y(12x)`. The headline result has no ≤.
    - Each split row has a square: lime when `backcom`, ink-4 otherwise.
    - OKX defaults: `Fees you pay $500 / month`, result `$250`, lines `20% from OKX · hourly $100`, `30% from Backcom.io · every Monday $150`, `Per year $3,000`.
    - OKX at 2.5M volume and 0.04% rate: `$1,000`, `$500`, `$200`, `$300`, `$6,000`.
    - OKX at 999 and 0.005%: `$0.05`, `$0.02`, `$0.01`, `$0.01`, `$0.30`.
    - Binance at 12345 and 0.1%: `$12.35`, `$3.7`, `Per year ≤ $44.44`.
    - Evidence: S-okx, M:en-okx, M:en-binance, TV-017..019.

## D. Forex hub (`/vi/broker`, `/en/broker`): FxTable + FxCalc + PickCompare

17. **BRK-30 Row contract.** `{slug,name,logo,type,gold,goldN,max,maxN,go,goN,hasMarkup,ib,pay,payT,cadence,daily,lic[],top,dep,score,cats[],partner,joined,updatedAt}`.
    - `gold`, `goldN`, `max` and `maxN` are each `{amount,est,tier,label,tierKey}`, the string `"unknown"`, or null.
    - `go` / `goN` are `{url,ext,code}`.
    - There are 10 rows. The partner rows are exness, xm, hfm and vantage.
    - Evidence: D:vi_broker, P-vibroker.
18. **BRK-31 Search** (`input[type=search].bkh-q`). `q=value.trim().toLowerCase()`; a row matches if `name.toLowerCase().includes(q) || slug.includes(q)`.
    - `xm` gives 1/10. `ZZZ` gives 0 and the empty state.
    - EN `ic` with the Daily filter gives 0. "ic" also matches "tickmill" and "icmarkets", but neither pays daily.
    - The same rule applies on `/en/exchange`: `bit` gives Bybit, Bitget, Bitunix.
    - Evidence: L-q, S-vibroker, M:vi-broker-hub, M:en-broker-hub, M:en-exchange-hub.
19. **BRK-32 Filters** (multi-toggle, AND):
    - `daily` keeps rows with `row.daily`.
    - `dep` keeps rows with `dep!==null && dep<=10`.
    - `top` keeps rows with `row.top`. Labels: "Có FCA / ASIC" / "FCA / ASIC licensed".
    - Counts on /vi/broker: daily 7/10; daily+dep 3 (Exness, XM, HFM); +top 2 (Exness, HFM); dep+top 2; top only 7.
    - In the licence cell, FCA and ASIC are `font-semibold text-ink`.
    - Evidence: S-vibroker, M:vi-broker-hub.
20. **BRK-33 Sorts** (single-select chips). Key: `a(row)` = gold amount, using goldN when "normal" is on; `-1` for unknown or null. Ties end with `r` = `name.localeCompare(other,"en")`.

    | Sort | Comparator |
    |---|---|
    | partner (default) | `Number(b.partner)-Number(a.partner) \|\| score-comparator` |
    | score | `(b.score??-1)-(a.score??-1) \|\| a(b)-a(a) \|\| r` |
    | gold | `a(b)-a(a) \|\| (b.score??-1)-(a.score??-1) \|\| r` |
    | dep | `(a.dep??∞)-(b.dep??∞) \|\| score desc \|\| r` |
    | az | `r` |

    - Observed orders:

      | Sort | Order |
      |---|---|
      | score | Exness, XM, IC Markets, HFM, Vantage, Tickmill, VTMarkets, ECMarkets, Ultima, TMGM |
      | gold | ECMarkets, Ultima, TMGM, XM, HFM, Vantage, Tickmill, VTMarkets, Exness, IC Markets |
      | dep | HFM, XM, Exness, Vantage, Tickmill, TMGM, IC Markets, VTMarkets, ECMarkets, Ultima |
      | az | ECMarkets, Exness, HFM, IC Markets, Tickmill, TMGM, Ultima, Vantage, VTMarkets, XM |

    - Evidence: J42:17868, S-vibroker, M:vi-broker-hub.
21. **BRK-34 Partner grouping.** When the sort is `partner` and at least one result is a partner, the list renders two groups:
    - `p.bkh-group.is-pin` "Đối tác ưu tiên" / "Priority partners" (shown upper-case by CSS), then `p.bkh-group` "Các sàn khác" / "Other brokers". Each group has its own `ul.bkh-list` with aria-label `"{label} · {group}"`.
    - Empty groups are dropped. Other sorts render one ungrouped list.
    - Evidence: M:vi-broker-hub (grp labels appear and disappear).
22. **BRK-35 "Chỉ link spread thường" toggle** (`.bkh-toggle`, aria-pressed).
    - Uses goldN/maxN/goN instead of gold/max/go for display, sorting and the CTA.
    - Footer line: `partnerLine | sortLine(sort)` + ` · ` + `withMarkup` / `onlyNormal` ("gồm cả link markup" / "chỉ link spread thường").
    - With the toggle on, partner order becomes …ECMarkets, TMGM, Ultima: TMGM goldN 8 > Ultima 6.4.
    - `"unknown"` renders "Chưa xác nhận" + "Chưa xác nhận link nào là spread thường" (VTMarkets).
    - Evidence: L-toggle, S-vibroker step toggle-normal, M:vi-broker-hub.
23. **BRK-36 Count and empty state.**
    - Count: `"{n} / {total} sàn"` / `"{n} of {total} brokers"` / `"{n} of {total} exchanges"`, with aria-live.
    - Empty: a dashed box with "Không có sàn khớp bộ lọc." and a "Bỏ Lọc" button. The button clears filters **and** the query, and keeps the sort.
    - Evidence: M:vi-broker-hub q:ZZZ then reset.
24. **BRK-37 Row rendering.**
    - Gold cell: `(est?"≈":"") + x(amount)` + `/lot` + tier text. `x(e)="$"+Number(e.toFixed(2)).toString()`.
    - Max cell: `x(amount)` + label.
    - `ib`, `pay` + `payT`, `lic` joined with `·`, and `dep` as `"$"+dep.toLocaleString("en-US")`. Missing values show `—`.
    - The score badge shows a star and `score.toFixed(1)`.
    - Code chip: copies `go.code`, label "Chép mã {code}", shows "Đã sao chép" for 1600ms.
    - CTA `href = go.ext ? go.url : "/{lang}/broker/{slug}"+go.url`. External links get `target=_blank rel="nofollow noopener sponsored"`. Example: VTMarkets goN `#chon-link` becomes `/vi/broker/vtmarkets#chon-link`.
    - "Đã có tài khoản?" goes to `/{lang}/broker/{slug}#da-co-tai-khoan` (EN `#existing-account`). "Chi Tiết" goes to `/{lang}/broker/{slug}`.
    - Evidence: M:vi-broker-hub initial rows, D:vi_broker, data/partner-links.json.
25. **BRK-38 Compare selection** (HubProvider).
    - `sel` holds at most 3 slugs. Toggling an unselected row when 3 are already selected does nothing; those rows render `disabled` with label "Đã chọn đủ 3 sàn".
    - Sticky bar `.bkh-cmpbar`: "Đã chọn: {names}".
    - Primary button: `open ? "Ẩn So Sánh" : "So Sánh ({n})"`. It toggles open; on open it smooth-scrolls to `#hub-cmp`, or jumps instantly under reduced motion.
    - "Bỏ Chọn" clears and closes. Removing the last selection closes the comparison.
    - `#hub-cmp` shows one card per selected row: gold, max, ib, pay, licence, deposit, score. Exchanges show total, exchange pays, Backcom.io pays, score, traders, code.
    - PickCompare: `pickMany(slugs.slice(0,3))`, open, scroll. "So Sánh 5 Sàn" `[exness,vantage,tickmill,ecmarkets,tmgm]` selects Exness, Vantage, Tickmill only. "So Sánh 2 Sàn" selects XM, ECMarkets. EN exchange "Compare The 3" selects Gate.io, Kucoin, Bitunix.
    - Evidence: L-check, S-vibroker, M:vi-broker-hub, M:vi-broker-cmp, M:en-exchange-hub.
26. **BRK-39 FxCalc (hub gold calculator).**
    - Chips 10/50/200 lots, default 10. Per row `g = normal ? goldN : gold`, `v = g && g!=="unknown" ? g.amount*lots : null`.
    - Rows sort by `(b.v??-1)-(a.v??-1) || name.localeCompare(...,"en")`.
    - Bar width `null ? "0%" : max(2, round(v/top*100))+"%"`, where `top = rows[0].v || 1`. The first row has class `is-top`.
    - Value: `(est?"≈":"") + p(v) + "/tháng"`. Unknown rows show "Chưa xác nhận".
    - Mode caption follows the table toggle (`modeOn` / `modeOff`).
    - Vectors:
      - 10 lot, markup links: ECMarkets $380 (100%), Ultima $224 (59%), TMGM $184 (48%), HFM $180 (47%), Vantage ≈$180, XM $180, Tickmill $160 (42%), VTMarkets $128 (34%), Exness $79.6 (21%), IC Markets $40 (11%).
      - Normal links at 200 lot: ECMarkets $3,600 … IC Markets $800 (22%), VTMarkets "Chưa xác nhận" (0%).
    - Evidence: M:vi-broker-hub (readFxCalc), TV-020.

## E. Exchange hub (`/en/exchange`): CxTable + CxCalc

27. **BRK-40 Filters.** `auto` = `!!ex`; `two` = `!!ex && !!bc`; `bc` = `!!bc`.
    - auto 7/9; auto+two 4 (OKX, Gate.io, Bitget, MEXC); bc 6.
    - Evidence: L-cxchips, S-enexchange, M:en-exchange-hub.
28. **BRK-41 Sorts.**

    | Sort | Comparator |
    |---|---|
    | score (default) | `(b.score??-1)-(a.score??-1) \|\| b.total-a.total \|\| (b.joined??0)-(a.joined??0) \|\| r` |
    | total | `b.total-a.total \|\| score desc \|\| r` |
    | fast | `m(a)-m(b) \|\| b.total-a.total \|\| r`, with `m = min(rank(ex.cadence) or 9, rank(bc.cadence) or 9)` and ranks `{instant:0,hourly:1,daily:2,weekly:3,monthly:4}` |
    | az | `r` |

    - Observed orders:

      | Sort | Order |
      |---|---|
      | score | OKX, Bybit, Binance, Gate.io, Kucoin, Bitget, BingX, MEXC, Bitunix |
      | total | Gate.io, Kucoin, Bitunix, Bybit, OKX, BingX, Bitget, MEXC, Binance |
      | fast | Bitunix, OKX, Gate.io, Kucoin, BingX, Bitget, MEXC, Bybit, Binance |

    - Evidence: S-enexchange, M:en-exchange-hub.
29. **BRK-42 Cadence text.** `u(split) = split.cadence==="weekly" && split.day ? "every {day}" with days[day] : cad[cadence].toLowerCase()`, where `days = ["","Monday",…,"Sunday"]`. Examples: `every Monday`, `hourly`, `instant`. Evidence: J42:17868, TV-009.
30. **BRK-43 Exchange row.**
    - Total: `(upTo?"up to ":"") + total + "%"`, then "of your fees".
    - Split bar: `flex-grow` = ex.pct and bc.pct.
    - Texts `"{p}% from {name} · {cad}"` / `"{p}% from Backcom.io · {cad}"`.
    - Traders: `joined.toLocaleString("en-US")+"+"` or `—`. Score shows "Not rated yet" when null (Bitunix).
    - CTA "Get {pre}{p}% Back" on `go.url` (external). "Details" goes to `/en/exchange/{slug}`; "Sign-up Guide" goes to `row.guide` (e.g. `/en/okx#how-to`).
    - Evidence: D:en_exchange, M:en-exchange-hub cards.
31. **BRK-44 CxCalc.**
    - Volume slider `#cx-vol`: `0..11` over `E=[1e4,25e3,5e4,1e5,25e4,5e5,1e6,25e5,5e6,1e7,25e6,5e7]`, default index 6 ($1,000,000). `aria-valuetext=p(vol)+"/mo"`.
    - Axis ticks at indexes [0,3,6,9,11]: `$10K $100K $1M $10M $50M`.
    - Fee presets: `[{taker .05},{maker .02},{spot .1}]`, default taker.
    - `x = vol*pct/100`. Best `j` = max total; best names joined `"A, B & C"`; `upTo` prefix "≤ " if any best row has upTo.
    - "You get back" = `p(x*j/100)`; "Over a year" = `"≈ " + p(12*x*j/100)`.
    - Rows sort by total desc, then name. Each row: `{pre}p(x*total/100)/mo`, `"{p}% of fees"`, `"{v} from {name}, {cad}" + " + " + "{v} from Backcom.io, {cad}"`.
    - Defaults: fees `$500/mo`, best `$300/mo` "60% of fees on Bitunix, Gate.io & Kucoin", year `≈ $3,600`, Binance row `≤ $150/mo ≤ 30% of fees`.
    - Index 0: `$5/mo`, `$3/mo`, `≈ $36`. Index 11: `$25,000/mo`, `$15,000/mo`, `≈ $180,000`. Index 4 with maker: `$50/mo`, `$30/mo`, `≈ $360`.
    - Evidence: L-cxvol, S-enexchange, M:en-exchange-calc, TV-024.
32. **BRK-45 Three formatters**, kept per component:

    | Formatter | Used in |
    |---|---|
    | `y()` | forex and crypto RebateCalc |
    | `x()` | hub per-lot cells |
    | `p()` | FxCalc and CxCalc: `e>=1e3 ? "$"+Math.round(e).toLocaleString("en-US") : "$"+(Math.round(100*e)/100).toLocaleString("en-US")` |

    - Differences: `y(0)="$0.00"` but `p(0)="$0"`; `y(0.5)="$0.50"`; `y(999.995)="$1,000"`.
    - Evidence: TV-001..004.

## F. Compare page (`/{lang}/so-sanh-hoan-phi-cac-san`, client CompareTable module 10791)

33. **BRK-50 Sort model.**
    - Initial state `null`: rows render in server order and use the server caption ("…sắp theo mức hoàn giảm dần." / "…highest first."). The effective state is `{key:"max",dir:"desc"}`.
    - On click of key K: if K is not the effective key, use the default direction `{name:"asc",type:"asc",score:"desc",max:"desc",freq:"asc"}`; otherwise toggle the direction. So the **first click on "Hoàn tối đa" gives asc**.
    - Rows where the value is missing go last in both directions: empty name or type, `!(score>0)`, `!(maxnum>0)`, freq rank not finite.
    - Comparison uses `Intl.Collator(lang,{sensitivity:"base",numeric:true})` for name and type, numeric for score and max, and freq rank for frequency. The sort is stable over server order.
    - The active `th` gets `aria-sort` ascending/descending and its icon changes; unsorted columns show a 40%-opacity double arrow.
    - Caption: equal to the server caption when the state is max/desc. Otherwise `"Hoàn phí tối đa mỗi lot của {n} sàn forex, đang sắp theo {label}, {how}."`, or EN `"Maximum per-lot rebate across {n} forex brokers, sorted by {label}, {how}."`.
    - A visually-hidden `role=status` announces `"Đã sắp theo {label}, {how}."`.
    - The how-texts are verbatim per lang, e.g. "từ thấp đến cao", "trả thường xuyên nhất trước", "low to high", "most frequent first".
    - The "Nền tảng" column and the decorative column are not sortable. The numeric columns' button uses `flex-row-reverse`.
    - Observed VI sequence:

      | Click | Order |
      |---|---|
      | max | asc: IC, VTM, Exness, XM, Vantage, HFM, Ultima, EC |
      | max | desc: back to the server caption |
      | name | asc: EC, Exness, HFM, IC, Ultima, Vantage, VTM, XM |
      | name | desc |
      | type | asc: ECN×6, Hybrid, Market Maker |
      | score | desc: Exness, IC, VTM, EC, Ultima, XM, HFM, Vantage |
      | freq | asc: server order |
      | freq | desc: IC first, then the rest in stable order |

    - Evidence: J1k:10791, L-cmpth, S-compare, M:vi-compare, M:en-compare, TV-025/026.
34. **BRK-51 Frequency rank** (verbatim):
    - Normalise: `t = s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d")`.
    - Empty gives ∞.
    - `/tuc thi|lap tuc|instant|real[\s-]?time/` (or Korean `즉시|실시간`) gives 0.
    - `/ngay|daily|\bday\b/` (`매일|일간`) gives 1.
    - `/tuan|week/` (`매주|주간`) gives 2.
    - `/thang|month/` (`매월|월간|월초`) gives 3.
    - Anything else gives ∞.
    - Examples: "Every Monday" gives ∞ and "Vài phút sau khi lệnh đóng" gives ∞.
    - Evidence: J1k fn a(), TV-008.

## G. Detail page shell (BrokerPageClient, module 8038) and template differences

35. **BRK-60 Copy buttons** `.bk2 [data-copy]`.
    - Click writes `data-copy` via `navigator.clipboard.writeText`, falling back to a hidden textarea + `execCommand("copy")`.
    - On success the label `.bk2-copy-lbl span` becomes `data-done` and the button gets `.is-done` for `COPIED_MS=1600`. Clicks while `.is-done` is set are ignored.
    - Live: XM `BCGLOBAL` shows "Sao chép", then "Đã sao chép" after 200ms (clipboard = BCGLOBAL), then "Sao chép" after 1900ms.
    - Evidence: L-copy, X:attribution.copyButton, TV-028.
36. **BRK-61 Guide tabs.**
    - Forex detail pages have two CSS-only radios `#bk2g1` (Chưa có tài khoản, checked) and `#bk2g2` (Đã có tài khoản) with labels and panels.
    - Any `.bk2 [data-tab]` link checks `#{data-tab}`; the hero link "Đã Có Tài Khoản Exness?" uses `data-tab=bk2g2`.
    - Crypto pages have no radios. They use separate `#how-to` and `#existing-account` sections.
    - Evidence: L-tab, S-exness step tab-existing.
37. **BRK-62 Hash deep link.**
    - On mount, with `d=decodeURIComponent(location.hash.slice(1))`: if `d` is `da-co-tai-khoan` or `existing-account` **and no element has that id**, check `#bk2g2` and scroll its section to `block:start`.
    - Live at 390px: bk2g2 checked, guide top 232px.
    - Evidence: X:hashAndMobile, TV-030.
38. **BRK-63 Read more** (`.bk2 .bk2-more` with checkbox `#bk2-more` and `.bk2-more-body`).
    - Add `.is-short` when `body.scrollHeight <= body.clientHeight+24`.
    - A captured click on `a[href^="#"]` or a `hashchange` whose target is inside the body auto-checks the box, then scrolls.
    - Unchecking while the block's top is above the viewport scrolls the section to start.
    - Missing on VTMarkets, Binance and the other "simple" exchange pages.
    - Evidence: L-more, template survey below.
39. **BRK-64 Scroll-spy.**
    - `[data-spy]` links are toggled `.is-on` by an IntersectionObserver over the target sections, `rootMargin "-35% 0px -55% 0px"`.
    - The active link scrolls into view inside `.bk2-toc-list` (±8px) or horizontally (`inline:center`).
    - TOC progress `.bk2-toc-sub[data-prog]`: its li items get `.is-open` up to the furthest visible sub-section, and `data-any` is set while inside.
    - The compare page uses TocSpy instead (`a[data-tocl]`, rootMargin "-15% 0px -70% 0px", fires window event `bc:toc`).
    - Evidence: J42:8038, J1k:58552, P-exness, L-tocl.
40. **BRK-65 Reading progress.**
    - `l = clamp(-rect.top / (rect.height - 0.6*innerHeight), 0, 1)` on `#bk2-body` (1 if the denominator is ≤ 0).
    - `[data-read-fill]` gets `transform: scaleX(l)` and `[data-read-pct]` gets `${round(100*l)}%`.
    - Updated with rAF on scroll and resize (passive). Live: 16% after scrolling to the calculator at 390px.
    - Evidence: J42:8038, X:hashAndMobile.
41. **BRK-66 Mobile CTA bar.**
    - An IntersectionObserver on `#bk2-cta` sets `#bk2-mbar.hidden = isIntersecting || boundingClientRect.top > 0`.
    - While visible (and offsetHeight > 0) it sets `html[data-bk-mbar]` and `--bk-mbar-h: {offsetHeight}px` (90px live). Removed otherwise.
    - Bar text: "Hoàn phí Exness $7.96/lot · Nhận Hoàn Phí Ngay · CFD là sản phẩm có đòn bẩy, rủi ro mất vốn cao."
    - Evidence: X:hashAndMobile.
42. **BRK-67 Account carousel** `[data-slider]` with `[data-acct-track]` and `[data-prev]`/`[data-next]`.
    - Step = first li width + column-gap (fallback 16), or 0.8×clientWidth; `scrollBy({left:±step, behavior: reduced?"auto":"smooth"})`.
    - Nav `[data-snav]` is hidden when there is no overflow (>4px). The track gets `data-l`/`data-r`; buttons are disabled at the edges (4px tolerance).
    - Mouse drag scrolls after a 4px threshold, adds `.is-drag`, and suppresses the click after a drag. dragstart is prevented.
    - Present on Exness and XM. Absent on VTMarkets, ICMarkets and the exchanges.
    - Evidence: L-snext, L-strack.
43. **BRK-68 Review form** `.bk2-rvform` (never submitted).
    - On first focusin or pointerdown it creates the captcha in `[data-captcha]`.
    - Submit sends the payload in endpoints.json. While verifying it shows "Đang xác minh bạn không phải máy…". If there is no token it shows the captcha message.
    - 201 shows ok, resets the form and keeps submit disabled. 429 shows limit. 422 shows captcha, fast or invalid. A network error shows fail.
    - The note gets `.text-accent` on success and `.text-down` on error.
    - Star radios `r_management|spread|platform|withdrawal` default to 5. There is a honeypot `website` input.
    - Verbatim messages (vi): ok "Đã nhận đánh giá, đang chờ duyệt.", fail "Chưa gửi được đánh giá. Vui lòng thử lại.", fast "Bạn gửi hơi nhanh — vui lòng đợi vài giây rồi gửi lại.", limit "Bạn đã gửi quá nhiều đánh giá. Vui lòng thử lại sau.", invalid "Đánh giá chưa hợp lệ: tên 1–40 ký tự, nội dung 10–4000 ký tự, tối đa 1 đường dẫn.". The en and ko sets are in module 8038.
    - Evidence: L-rvform, T-reviews, T-fetch, C-endpoints, API.
44. **BRK-69 Star rating** (BlogRating, size 22, stacked).
    - Reads localStorage `bc_rate_{id}` on mount and fetches `/api/post-rating?path=` once per id.
    - On vote: saves `bc_rate_{id}` (0 removes it), dispatches the `bc-rate` event (cross-instance sync, plus the `storage` event across tabs), ensures `bc_voter` (16 random bytes as hex), and POSTs `{path,stars,voter}`.
    - Display: `"{avg.toFixed(1)}/5 · {count} lượt"` or "Chưa có đánh giá".
    - Labels: Tệ, Chưa tốt, Ổn, Hay, Rất hay (en: Poor…Excellent). Active colour `#f5b400`.
    - Exness: initial `{count:4,sum:20}` shows 5.0/5 · 4 lượt.
    - Evidence: J0l:53993, C-endpoints, S-exness and S-okx (GET observed at step 0).
45. **Template differences** (sections from the saved HTML):

    | Page | Sections |
    |---|---|
    | Exness | huong-dan, hoan-phi, tinh-hoan-phi, tong-quan, reviews, dieu-kien, tai-khoan, dang-ky, faq, chi-tiet, bat-dau, san-khac, ve-bai-danh-gia |
    | XM | as Exness, plus `khuyen-mai` |
    | HFM | as Exness, plus `#chon-link` (link chooser) and two codes `p9o7f2ai25` / `30513100` |
    | VTMarkets | no faq, no tai-khoan carousel, no read-more; `#chon-link`; 8 copy targets (codes plus template text) |
    | ICMarkets | no tai-khoan carousel; copy targets include an email and a pre-written IB-transfer message |
    | EN forex | same structure with English ids: how-to, rebates, calculator, overview, reviews, payout, accounts, sign-up, faq, guide, get-started, others, about |
    | OKX | how-to, existing-account, notes, calculator, payout, how-it-works, overview, guide, others, faq, reviews, about; read-more and TOC progress; copy targets `VIPBACKCOM` plus a rebind deep link |
    | Binance / Bitunix / Kucoin | same minus `guide`, read-more and TOC progress |

    Every page has `#bk2-mbar` and reading progress.

## H. Partner links and attribution

46. **BRK-70 Link inventory** (copy exactly; `data/partner-links.json`).
    - Pattern: `https://go.backcom.io/{variant}?utm_source=web-{lang}&utm_medium={broker_hero|broker_popup|hub_table}&utm_campaign=broker-{slug}`.
    - Hub go / goN variants: exness/exness, xm/xm, hfmmarkup/hfm, vantage-cao/vantage, icmarkets, tickmill, vtmarkets/`#chon-link` (relative), ecmarkets/ecmarkets-no-markup, ultima2pips/ultima-no-markup, tmgm-standard/tmgm-pro.
    - Codes: backcomio, BCGLOBAL, p9o7f2ai25, supervip, 95095, IB91051307_MT, 0kpZyuRX, 8M5BL, BX0KiiF3, IB1750391361F.
    - Exchanges: okx/bybit/kucoin VIPBACKCOM, binance BCVIP, gate BCGLOBAL, bitget backcom50, bingx DEQWVR0B, mexc mexc-backcomio, bitunix vipbackcom.
    - Redirects: exness 302 to `https://one.toexness.com/a/backcomio`; okx 301 to `https://www.okx.com/join/VIPBACKCOM`.
    - Detail CTAs use `utm_medium=broker_hero` (Exness, XM, ICMarkets) or `broker_popup` (the others).
    - Evidence: D:\*, S-exness, S-vibroker, API.
47. **BRK-71 UTM attribution** (TrackClicks, module 13409, site-wide).
    - Capture: on idle (or after 1ms), and again before every rewrite, read `location.search` for `utm_source, utm_medium, utm_campaign, utm_content, utm_term, utm_id, fbclid`. Values are trimmed and cut to 500 chars.
    - The capture is kept only if utm_source, utm_campaign or fbclid is set. It is stored as sessionStorage `bc_ad_src` = `{luc:Date.now(),...}` and survives navigation within the session.
    - On click, auxclick or contextmenu of `a[href]`:
      - (a) If `utm_campaign` (lower-cased) maps through `{"exness-1111":"44806"}` to a code matching `^[A-Za-z0-9_-]{1,40}$`: a `go.backcom.io/exness` link (looked up via `{exness:"https://one.toexness.com/a/backcomio/"}`) or a direct toexness/exnessonelink `/a/backcomio` link is rewritten to `https://one.toexness.com/a/backcomio/?campaign=44806`.
      - (b) Otherwise, an `app.backcom.io` link that has no `utm_*` yet gets every captured utm_\* appended (never fbclid).
    - Live:
      - `?utm_source=fb&utm_medium=cpc&utm_campaign=exness-1111&fbclid=abc`: the CTA becomes `https://one.toexness.com/a/backcomio/?campaign=44806`, and the app link becomes `https://app.backcom.io/?utm_source=fb&utm_medium=cpc&utm_campaign=exness-1111`.
      - `utm_campaign=summer`: the CTA is unchanged and the app link gets the utm params.
      - XM CTA: never rewritten.
    - Evidence: J3u:13409, B-exness, X:attribution, TV-027.
48. **BRK-72 Click analytics.**
    - Elements with `[data-track]` send `{name, params from data-track-*}`.
    - Links send:
      - `broker_signup` for exness hosts, go.backcom.io, ic.com, ultgo.com or `?camp`. Params: `broker` = go path or host, `link_url`.
      - `app_open` for app.backcom.io.
      - `checker_open` for same-host paths ending in `-checker`.
      - `consult_open` for `/dang-ky-hoan-phi|rebate-signup|register-rebate|contact|lien-he`.
    - Common params `section` (nearest section h1/h2, 60 chars) and `page`.
    - Pushed to `dataLayer`, `gtag("event")` and `fbq("track","Lead")` for broker_signup, or `trackCustom` for the rest.
    - Evidence: J3u:13409, S-exness (GA ping after the first interaction).

## I. API, CORS and network

49. **BRK-80 Same-origin APIs only.**
    - `/api/post-rating` (GET, POST) and `/api/reviews` (POST) send no `Access-Control-Allow-Origin`. The OPTIONS preflight returns 204 without CORS headers.
    - A rebuild on a different origin must provide its own same-origin endpoints, or render the server-provided initial values: rating `initial` from props, and a review form that degrades to the fail message.
    - Shapes are in `endpoints.json`.
    - Evidence: C-endpoints, H-har, API.
50. **BRK-81 No network on interaction.**
    - Across 6 REA scenarios and the 5-page HAR, interactions cause no first-party request except the rating GET on load.
    - The only other requests are a Cloudflare bot POST, `cdn-cgi/trace` and a GA ping after the first interaction.
    - Rebuilt calculators must be pure client functions over embedded data.
    - Evidence: H-har, S-\* network digests (`scenarios/*.digest.json`).

## J. Persistence, URL state, overlays

51. **BRK-90 Storage inventory.**

    | Key | Storage | Use |
    |---|---|---|
    | `bc-theme` | localStorage | 'light' or 'dark', applied before paint |
    | `bc_disc_v1` | localStorage | Disclaimer dialog `#bcdc` dismissed timestamp; TTL 2592000000 ms (30 days) |
    | `bc_riskbar_v1` | localStorage | '1' hides the risk bar `#bc-rb` |
    | `bc_turbo_bar_until` | localStorage | Timestamp hiding the Exness Turbo promo bar `#ldtb`; also hidden after 2027-04-28T23:59:59Z |
    | `bc_rate_{path}` | localStorage | Star rating vote |
    | `bc_voter` | localStorage | Rating voter id |
    | `bc_ad_src` | sessionStorage | UTM attribution capture |

    - **No calculator, sort, filter, search or compare state is persisted or written to the URL.** Every reload resets to the defaults: lots 10, XAUUSD, first tier, sort partner or score, no filters.
    - Evidence: P-vibroker, P-okx (storage keys), J3u, J0l, inline scripts in the saved HTML.
52. **BRK-95 Responsive.**
    - At 390px: no horizontal scroll (scrollWidth 390) and the calculator is a single column (`grid-template-columns: 356px`).
    - On the hub, the `.bkh-head` header row is `display:none` at 390 and `grid` at 1440. Per-cell `.bkh-lbl` labels act as row labels on mobile.
    - The compare table is `min-w-[640px]` inside a scroller; the freq and platform columns are hidden below 620px (`hidden min-[620px]:table-cell`).
    - The forex calculator becomes 2 columns at md (`md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]`). The FxCalc row grid becomes `sm:grid-cols-[200px_minmax(0,1fr)_120px]`.
    - Evidence: X:hashAndMobile, P-vibroker, P-exness.

## Gaps and limits

- `recover-javascript-sources` cannot run on this Windows host: it needs a Linux x64 Wakaru binary (`recovered-42.result.json`). The formulas above were read directly from the shipped minified chunks (`app-src/`, identical sha256 to the REA export in `scripts-exness/`) and confirmed with live observations.
- `trace-javascript-semantics` found the request and slider-position flows. Seeds on minified property names (`cells`) and on literal `1600` returned no matches, so those behaviours rest on the source plus live observation.
- REA `capture-browser-scenario` in connect mode failed with an unclassified provider error on this host. Launch mode (temporary chromium) was used instead.
- REA scenarios capture accessibility snapshots, not exact DOM text. Exact strings for every step come from `measure/observed.json` (Playwright, same flows).
- The review form and rating POST were never sent with real content. Their success paths (201, live aggregate) are documented from code only.
- Rates are live data that refresh every 15 minutes. Rate-dependent vectors are tied to the 2026-12-01 snapshot in `data/*.json`.
