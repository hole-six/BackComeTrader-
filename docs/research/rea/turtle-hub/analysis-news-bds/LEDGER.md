# turtle-hub · analysis-news-bds — reconstruction obligation ledger

Reference (third party; behaviour only, never reuse its code, text, images or data, never call its backend): the hub at `https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m`, bottom tab bar → **Phân tích** (`/phantich`, frame `phantichcoban.turtletrading.vn`), **News** (`/news`, frame `news.turtletrading.vn`), **Khác → BĐS** (`/bds`, frame `bds.turtletrading.vn`). Observed 2026-12-02 with REA rea-agents 7.0.0 in this agent's own Chromium (CDP 9362). No forms were submitted and nothing was created. Watchlist prompts were dismissed (storage checked unchanged). The AI summary button was not pressed.

This file lists **100 obligations (HUB-analysis-news-bds-1…100)**. Each is a behaviour the BackComTrader rebuild must offer: inputs → outputs, formulas restated in our words from the module logic, persistence keys, refresh intervals and responsive rules, each citing evidence. Companion files: `DATA.md` (data need → our public source or the server/feed it needs), `screens.md` (layout), `endpoints.json` (26 reference endpoints with shapes, cadence, CORS and our replacement), `test-vectors.json` (167 vectors).

REA `build-reconstruction-obligation-ledger`: evidence `ev_e80eabaa8aa3c3edfa34ab6a93d38917fbd9b1ddbcfdc9f26e5042c1d4e5041c`, ledger `rol_0843d22d1c1c893fe698674b2f9805201d4e2c6c20a39de660d00731d3422295`. 159 obligations (100 reviewed here + 59 derived endpoint candidates), 156 required, 0 verified (nothing is implemented yet, so they are "unowned"), 3 out of scope. Saved as `LEDGER-rea.json`. Its input (`anb-ledger-input.json`) is not kept, because it duplicates the evidence. Regenerate it with `node docs/research/rea/turtle-hub/analysis-news-bds/tools/anb-ledger.cjs <scratchDir>`.

**Scope advice.** Index valuation, the crypto fundamentals screener, compare, the calendar (reusing our econ calendar) and a deterministic RSS news hub can be built from public data plus our server jobs. The VN stock screener, the VN ticker pages and the VN intraday tick need a licensed VN fundamentals or quote feed. BĐS needs a licensed listing-price dataset. Every AI-text panel (macro verdicts, market focus, reading picks, summaries, moat) is out of scope by default.

## Evidence

| Alias | REA evidence id(s) | File(s) under `ev/` | What |
|---|---|---|---|
| B-PCB | `ev_bea7e51bd9a4976f78a41e6646967f37b4b0c05881769c8755b4b0fdba2c8210` | pcb-home-bundle.json | analyze-web-bundle, Phân tích home (VN screener) |
| B-IPE | `ev_02cc393b47d41fefee4d7ef4a4d40e4b72c2101014205e8a8c59bddc34512fb8` | pcb-indexval-bundle.json | analyze-web-bundle, index valuation page |
| B-MAC | `ev_00f672474478e04bbc425ffb64053e88e33c5dd507ca3908bd2061f783feddb6` | pcb-macro-vn30-bundle.json | analyze-web-bundle, /macro/vn30 |
| B-NEWS | `ev_a22e22c1e7c1b821dc85cd3a29a4fda1ddbe6515e0b9896623fa73ba316d9e44` | news-home-bundle.json | analyze-web-bundle, hub /news with the news frame origin allowed |
| B-BDS | `ev_3a76809c7bc39916f24d14c9f9692a2dec3fe996b67fb458049072b09ac94cfe` | bds-home-bundle.json | analyze-web-bundle, BĐS home |
| I-PCB | `ev_0a85822304a2…`, `ev_fb83d1c543e4…` +2 more | pcb-home-inspect.json … (4 files) | inspect-web-page (+storage keys, sources, JSON shapes): VN screener, crypto, US, compare |
| I-IPE | `ev_a670230ef1499747362bc2a754ff2b7c821ea1c585d8294e35155dd42b34a454`<br>`ev_ccfd9e1377dc580fa00d2043a3070c86095856c7b77a112bdffeeb7329b4a047`<br>`ev_3b428361495ecb4ba10454a8c0afc1c9b198c68442d59b4d1b9a9e079a0fc3c3` | pcb-indexval-inspect.json, pcb-macro-vn30-inspect.json, pcb-macro-us500-inspect.json | inspect-web-page: index valuation, /macro/vn30, /macro/us500 |
| I-TICK | `ev_a9eadf5c3801fee472037921ab43150fb1b6c2f317e9295407d151bbc7b49201` | pcb-ticker-inspect.json | inspect-web-page: VN ticker FPT |
| I-NEWS | `ev_99dc82a0209d…`, `ev_a59806c233c6…` +6 more | news-home-inspect.json … (8 files) | inspect-web-page: news home, hot, tiers, topic |
| I-CAL | `ev_072ec3f26a1dbdafad3784c8cc450e0d2a201ed8f84309fb83b2adf13c237a5a` | news-lich-vi-mo-inspect.json | inspect-web-page: calendar |
| I-PRED | `ev_584960b3727b3ba6353d9d6015fb91a5ac9df838ef1faffb600446105190a113`<br>`ev_b71d70a96d0ce77cf897430e7256bf808b22866881bcb626f83adfef894c972d` | news-du-doan-inspect.json, news-de-xuat-doc-inspect.json | inspect-web-page: predictions, reading picks |
| I-BDS | `ev_45b1d70da196…`, `ev_cecaaab9b18f…` +2 more | bds-home-inspect.json … (4 files) | inspect-web-page: BĐS home, trend, province, district |
| L-HUB | `ev_6c8ac0215d2bd5b528eb992b5102bad2083eb7e3b71f9636deff22cd9c441451`<br>`ev_fe9bdf55e7dd86cefff88cf6c259d25e804ef29993c6583fad78205bffa9c322`<br>`ev_1fc6e39c329a5f5028f34c4432731f713f74380927a04b7310e7b9717edecfcc` | listeners-hub-1.json, listeners-hub-2.json, listeners-hub-3.json | listeners: hub tab buttons Phân tích, News, Khác |
| L-PCB | `ev_3bbbb8471891…`, `ev_0fa968a336d4…` +18 more | listeners-pcb-home-1.json … (20 files) | listeners: 20 VN screener controls |
| L-IPE | `ev_cd496f8afc96f41033d9b5de9ce8a3f63b9a8614b9e5c7f2126eaf645b39e622`<br>`ev_07683220778519e90fceed69555e9a5df38aa48fe7a94e5877a3dd3f58f60a13`<br>`ev_ce03793e5ddc7697574fef0ee8e173deb6addfd824c78a319e6e293c25f8aa18` | listeners-pcb-indexval-1.json, listeners-pcb-indexval-2.json, listeners-pcb-indexval-3.json | listeners: index P/E card, chart svg, window tabs |
| L-CMP | `ev_0402a067a150391a9ecf8c94d631e13a75b8e138a3b9f468d1088b78a5cbb7b9`<br>`ev_14d974876d4f36c33b7d006f6b3381482d0191defe4c8db5ff2275dc7eb1aa8e`<br>`ev_c5cc093e3d48a898b6dabe9fa618d71504e702e0ad269489ffd42d5ee96761a7` | listeners-pcb-compare-1.json, listeners-pcb-compare-2.json, listeners-pcb-compare-3.json | listeners: compare tabs, picker, clear |
| L-CRY | `ev_9ec972845f08…`, `ev_278f11124652…` +2 more | listeners-pcb-crypto-1.json … (4 files) | listeners: crypto screener |
| L-US | `ev_58b53a745817…`, `ev_61ebe9a1fbac…` +2 more | listeners-pcb-us-1.json … (4 files) | listeners: US screener |
| L-BDS | `ev_3392c86713b3…`, `ev_e14f07a560ea…` +11 more | listeners-bds-home-1.json … (13 files) | listeners: BĐS map, screener, trend dropdown/categories, province map |
| L-NEWS | `ev_35605a84d63f…`, `ev_2edebc08d84e…` +5 more | listeners-news-home-1.json … (7 files) | listeners: news search, fresh pill, tier nav, details, calendar kinds/pills, prediction grid |
| O-PCB | `ev_89b174b35de4a5e54eb0316063744a3f05df480dd8480dbd6d85656ae78c6470` | pcb-observe.json | observe-web-session while the Phân tích flow ran (170 s) |
| O-BDS | `ev_4e6de5c9270b805a9e28d34f2eeec125776e79484a869f6e2b604492d651bc24` | bds-observe.json | observe-web-session while the BĐS flow ran |
| O-NEWS | `ev_7baa6ff909b48acd80c91d0f6a5316f7c1fd71a9ad92eefbecc48e5de2caef3f` | news-observe.json | observe-web-session while the News flow ran (160 s) |
| H-PCB | `ev_c4942e220b991ddbd0b284149d071b839dab8d59ee0722cb2e1b7f3c208c5140` | pcb-har-capture.json | inspect-web-network-capture of ev/pcb-flow.har (252 requests) |
| H-BDS | `ev_dbcb73a2cf63d268d4946889359271de2295b36d31465598a52b5e0d118081ce` | bds-har-capture.json | inspect-web-network-capture of ev/bds-flow.har (81 requests) |
| H-NEWS | `ev_2286cdede3632de3ee6e1b1730685225f89237e64338c74f5f6f2994ffed237d` | news-har-capture.json | inspect-web-network-capture of ev/news-flow.har (141 requests) |
| J-PCB | `ev_a2e62ad01da09cbb1ec69b37894207a21521c6664e2af0795db85afc96761a49` | pcb-js-app.json | analyze-javascript-application (structure-only) of 15 Phân tích modules |
| J-BDS | `ev_8530b3c9c23ae6c0995488fb9b3259107138ef23d9ba43f45fee07d7aa272a32` | bds-js-app.json | analyze-javascript-application of BĐS modules |
| J-NEWS | `ev_df99b538e56d5e8523fd6f8b7570513fa9c2818d2280fa2a32ec00ca3410b6e9` | news-js-app.json | analyze-javascript-application of news modules |
| CMP-PCB | `ev_5043531c63559e5b1f926b6e75e9d8f5a948b64e94c83e02ef6fbd484d26b5a4` | pcb-endpoints-compare.json | compare-static-and-observed-endpoints, Phân tích |
| CMP-BDS | `ev_7edde8b76f5275fe06dd9fb11df38a87f9022cb6bcb61d0a3bbd64f9bb05165d` | bds-endpoints-compare.json | compare-static-and-observed-endpoints, BĐS |
| CMP-NEWS | `ev_520df73a4754166b36d8dd29743c46cc88c6db31c2d2196c4175bbf5c0dc52ae` | news-endpoints-compare.json | compare-static-and-observed-endpoints, News |

Module sources (exported with REA `export-web-scripts` into `src/<page>/`; deduplicated index in `unique-scripts.json`). Line refs "L123" point into these files:

- **SRC-IPE**: live-index-pe.js (index P/E widget) → `src/pcb-indexval/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/live-index-pe.js`
- **SRC-SCR**: VN screener inline script (pcb-home source-11) → `src/pcb-home/files/isolated/source-11-7904f6089c8c4f602fb2410e7304a0751a1f16bebc33207b1e279bb271120e59.js`
- **SRC-LP**: live-prices.js → `src/bds-district/files/origins/75d9abb0a7c5342da5427304f1f030c500dc227c9396bac748a7910d42a41db6/static/live-prices.js`
- **SRC-MACRO**: live-macro-asset.js → `src/pcb-macro-us500/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/live-macro-asset.js`
- **SRC-US**: US page script (pcb-us source-10) → `src/pcb-us/files/isolated/source-10-f56189becc98cf9ce05b7c6e291191afe57e3186c741ae691af0959e62175f7d.js`
- **SRC-CMP**: compare script (pcb-compare source-1) → `src/pcb-compare/files/isolated/source-1-571905590e4c11f9f032447072aef56cedc2bf7e098f3190050ee46d0cac599b.js`
- **SRC-HS**: header search (source-8) → `src/pcb-compare/files/isolated/source-8-b5c9df75db8a1737272f5d87535369a943385606c9a147711336ded51b6f14a3.js`
- **SRC-CRY**: crypto screener (pcb-crypto source-1) → `src/pcb-crypto/files/isolated/source-1-f2c6f316133e85325217d0ba069081d258ed4cb9266656b198388608ce5dc9cc.js`
- **SRC-WL**: watchlist.js → `src/bds-district/files/origins/75d9abb0a7c5342da5427304f1f030c500dc227c9396bac748a7910d42a41db6/static/watchlist.js`
- **SRC-LS**: tt-list-state.js → `src/pcb-crypto/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/tt-list-state.js`
- **SRC-CHART**: live-chart.js → `src/bds-district/files/origins/75d9abb0a7c5342da5427304f1f030c500dc227c9396bac748a7910d42a41db6/static/live-chart.js`
- **SRC-NEWSP**: live-news.js → `src/pcb-ticker/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/live-news.js`
- **SRC-NEWSM**: live-news-macro.js → `src/pcb-macro-us500/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/live-news-macro.js`
- **SRC-MVN**: live-macro-vn.js → `src/pcb-ticker/files/origins/a35c1c29c768c29bc2d6cb764a1ab21576c4814a894bb76be84a1b6f6555cc06/static/live-macro-vn.js`
- **SRC-BDS**: BĐS screener (bds-home source-6) → `src/bds-home/files/isolated/source-6-a176dbbb4a8cdfa49fe4bdc06dffb4fa3fae60ff7d12adb6957f1f92a5c4a800.js`
- **SRC-BDSMAP**: national map (bds-home source-5) → `src/bds-home/files/isolated/source-5-4341651d43e1585d33046348524a0001880e960de6d8bc8b29865ad86b0a195c.js`
- **SRC-BDSPROV**: province map (bds-province source-9) → `src/bds-province/files/isolated/source-9-5754529570197f84bb037602f8f7b331a38fd620d452602f6584d8899cad9545.js`
- **SRC-BDSDIST**: district chart (bds-district source-11) → `src/bds-district/files/isolated/source-11-64f77e52b25d069b8ae51171b0e15de49a800eedfcf1389c1062090f518b1485.js`
- **SRC-BDSTREND**: trend page (bds-trend source-2, logic after the data literal) → `src/bds-trend/files/isolated/source-2-9e70193968414029de391fd6cb8a7ba4a089325a94c3666f35f6f12e3271e9c6.js`
- **SRC-DRV**: drivers (news-home source-11) → `src/news-home/files/isolated/source-11-6e0645114d21a8e60bae8174aa726337929d8f5497ab51cc48a826c7f1d1e3dc.js`
- **SRC-FRESH**: fresh pill (source-14) → `src/news-de-xuat-doc/files/isolated/source-14-7a83f728ef96eb46ffb598bd750dd71bb20a2f7dedea26b44ed5f6a7f9c9e1dc.js`
- **SRC-SUM**: summary (source-12) → `src/news-de-xuat-doc/files/isolated/source-12-2dd3ddf582a23ba3f1a2710addb5384631ef52c98bcfdba53d19fb192958fe90.js`
- **SRC-SUG**: suggest (source-15) → `src/news-de-xuat-doc/files/isolated/source-15-5aef232698f2fb6e37c207d99a33bf9ef2ca4618c6799d9ea8b726acaec60c1e.js`
- **SRC-CAL**: calendar (news-lich-vi-mo source-3) → `src/news-lich-vi-mo/files/isolated/source-3-d11c0bad092bb3868bb9cce71f35d1b4af2b995e172835a3ce540419e3dff881.js`
- **SRC-NAV**: tier-nav highlight (source-16) → `src/news-de-xuat-doc/files/isolated/source-16-08c90c1173b993e71f8f902e5d745a9c087b5d209eadc40dee1b5adfc8d428ca.js`
- **SRC-PRED**: prediction tabs (news-du-doan source-13) → `src/news-du-doan/files/isolated/source-13-*.js`
- **SRC-THEME**: theme boot (source-1 / source-10) → `src/bds-district/files/isolated/source-1-a0466b8d1a5a4fe8b70b1b7317bd6775bef1ac4c6728aa50b50203431ad736b5.js`
- **SRC-HUBLINK**: hub-link bridge (source-4 / source-9) → `src/news-de-xuat-doc/files/isolated/source-4-05cda20f74f3e42c43e30f8e2982f113c84347158e50aacb54db412a98a3515a.js`

Supporting (non-REA). The flows were driven with Playwright over the same CDP browser, because REA `capture-browser-scenario` needs a `playwright-core` the shared REA install lacks. HARs were recorded by the driver, then wrapped with REA `inspect-web-network-capture`; REA `observe-web-session` ran during each flow:

- **D-PCB**: ev/pcb-flow.steps.json + ev/pcb-flow.har (Playwright-driven Phân tích flow: search, exchange, preset, sort ×2, industry link, reset, moat, margin, star, bulk star, watchlist-only, header search, index windows 5/10/20/all, CAPE and Nikkei rows, hover, 390 px, macro pages, crypto sort/filter, US filter/sort/stock, compare picks + domain switch, ticker)
- **D-BDS**: ev/bds-flow.steps.json + ev/bds-flow.har (map categories, tooltips, filters, sorts, reset, category link, trend dropdown and categories, 390 px, province map, district table)
- **D-NEWS**: ev/news-flow.steps.json + ev/news-flow.har (inside the hub frame: hot details, suggest + keys, 62 s wait for the new-items poll, tier nav, topic page 2, search, calendar kinds/currencies, prediction tab, picks, show_all, 390 px)
- **P**: pages/<name>.json + shots/<name>-{1440,390}.png (layout boxes, CSS media, visible text; 24 pages)
- **S**: ev/json-shapes.json (value-free shapes of the 26 JSON responses in the HARs)
- **X**: ev/cors-probe-public-sources.txt (CORS of candidate public sources)
- **TV**: test-vectors.json (167 vectors: 132 computed from exact ports in a scratch harness, 35 observed)

REA notes: news pages redirect a top-level navigation to the hub, so REA inspected the hub target with the news origin allowed (REA keeps child-frame scripts). For listener inspection (main document only) the news document was fetched once through Playwright and served as the top document. The province-map listener calls came back empty because that page load timed out; its behaviour is covered by the BĐS flow and the source.

## Phân tích — index valuation (P/E and CAPE)

### HUB-analysis-news-bds-1. Index list, order and the CAPE companion row
- Rows, in this order: VN-Index, VN30, S&P 500, S&P 500 CAPE, Nasdaq 100, Nikkei 225, DAX. The DAX row is marked as a proxy (German market P/E), with the basis text as a tooltip.
- A widget can be mounted with a subset (e.g. "vn30,vnindex" or "sp500"). Asking for S&P 500 always adds its CAPE row right after it, without duplicates.
- Default selected row = first row. Default window = 10 years. Card title default "Định giá chỉ số (P/E)" (we use our own wording).
- Evidence: B-IPE `ev_02cc393b47d4…`, I-IPE `ev_a670230ef149…`, H-PCB `ev_c4942e220b99…` · D-PCB, P · Location: SRC-IPE L19-L21, L245-L250

### HUB-analysis-news-bds-2. Valuation zone from the percentile
- percentile < 20 → "cheap vs history" (green); > 80 → "expensive vs history" (red); otherwise → "around normal" (neutral); unknown → "not enough data" with "—".
- Each zone has a long and a short label. The short one is shown ≤ 560 px. Boundaries 20 and 80 are "normal" (strict inequalities). Vectors IPE-zone-*.
- Evidence: I-IPE `ev_a670230ef149…` · TV, D-PCB · Location: SRC-IPE L103-L108

### HUB-analysis-news-bds-3. Window statistics: month-end resample, mean, population σ, midrank percentile
- Drop rows with P/E ≤ 0. Window cut = last date minus N years (UTC calendar); keep rows dated on or after the cut; "all" keeps everything.
- Month-end series = the last row of each calendar month inside the window. With fewer than 24 month-end points there are no stats ("—").
- mean = average of the month-end values; σ = population standard deviation (divide by n); band = mean ± σ.
- Percentile = 100 × (count of month-end values below the latest daily value + ½ × count equal) ÷ n. The latest value is the last positive row, not the last month-end.
- The 10-year columns come pre-computed from the summary (mean10/std10/pct10) so the table paints at once; other windows are computed from the full series and fill in when it arrives (cell shows "…" meanwhile). Vectors IPE-windowStats-*, IPE-window-cut, IPE-monthEnd.
- Evidence: I-IPE `ev_a670230ef149…`, H-PCB `ev_c4942e220b99…` · TV · Location: SRC-IPE L115-L137, L231-L243

### HUB-analysis-news-bds-4. Valuation table layout and interactions
- Columns: index | current (bold, 2 dp) | mean (1 dp) | ±1σ "lo–hi" (1 dp) | percentile "N%" with a small track and tick placed at clamp(pct,0,100)% | zone pill.
- Window buttons 5 / 10 / 20 / all re-fill the table and redraw the chart. Clicking the active window does nothing.
- Row click, or Enter/Space on a focused row (rows are focusable), selects that index for the chart. One delegated click and keydown listener on the card (L-IPE).
- Stale responses are ignored with request counters (one for the table, one for the chart).
- Evidence: L-IPE `ev_cd496f8afc96…`, I-IPE `ev_a670230ef149…` · D-PCB, P · Location: SRC-IPE L261-L336

### HUB-analysis-news-bds-5. History chart geometry (own SVG, no chart library)
- Width = max(320, container width); height = round(min(320, max(220, 0.42 × width))). Plot padding left 38, right 10, top 10, bottom 24.
- Y range: when there are more than 50 points, from the 1st to the 99th percentile (linear interpolation), otherwise min/max. Then widen to include mean ± σ. If the maximum is ≤ 1.15 × top, extend the top to the maximum. Pad 8 % of the span (or 1 when the span is 0). The bottom never goes below 0.
- Values outside the range are clamped to the edge. If the true maximum is above the top, the note adds "axis clipped at <max> (<date>)".
- 5 horizontal grid lines; labels with 1 dp below 10, else 0 dp. Year labels every max(1, ceil((years+1) / max(2, floor(W/90)))) years, on 1 January.
- Draw order: ±1σ band (12 % opacity of the accent), dashed mean line (5 4), P/E line 1.6 px, last-point dot r 3.5. Vectors IPE-axis-*, IPE-xstep-*, IPE-chartH-*.
- Evidence: I-IPE `ev_a670230ef149…`, L-IPE `ev_cd496f8afc96…` · TV, D-PCB · Location: SRC-IPE L146-L229

### HUB-analysis-news-bds-6. Chart hover, labels and source note
- Pointer move/down over the chart → nearest point by binary search on time → vertical guide + dot + tooltip "dd/mm/yyyy · P/E 12.34" (CAPE rows say "CAPE"). The tooltip stays inside the chart width. Pointer leave hides it.
- Title "<index> — P/E", or just the index name for the CAPE row. The legend line label switches between P/E and CAPE.
- Note: "Source: <link>". Fewer than 2 points → "not enough data for this period". Fetch error → "could not load, try again later".
- Evidence: L-IPE `ev_cd496f8afc96…`, I-IPE `ev_a670230ef149…` · D-PCB · Location: SRC-IPE L200-L223, L309-L327

### HUB-analysis-news-bds-7. Redraw on resize and theme change
- Window resize → redraw after 150 ms of quiet (debounce). A change of the document theme attribute → redraw immediately with the new token colours. Colours are read from CSS tokens at draw time.
- Evidence: I-IPE `ev_a670230ef149…` · D-PCB · Location: SRC-IPE L337-L344

### HUB-analysis-news-bds-8. Data contract and daily cache key
- Summary: items [{key, metric (pe | cape), name, source, source_url, basis, freq (daily | monthly), proxy, stats{last, last_date, first_date, n_months, mean, std, pct, mean10, std10, pct10}}]. Series: {…same header…, data:[{time "YYYY-MM-DD", pe}]}.
- The query key is the day number of (now − 12.75 h). It rolls over at 12:45 UTC (19:45 ICT), just after the daily 19:20 ICT update, so edge caches never serve yesterday's numbers after an update. Vectors IPE-daykey-*.
- Series are fetched lazily per selected row and memoised; a failed fetch is forgotten so that it can retry.
- Our version: our own server job builds these files (DATA.md §1). Never fetch the reference.
- Evidence: H-PCB `ev_c4942e220b99…`, CMP-PCB `ev_5043531c6355…`, O-PCB `ev_89b174b35de4…` · S, TV · Location: SRC-IPE L15-L18, L84-L97

### HUB-analysis-news-bds-9. Index valuation responsive rules (≤ 560 px)
- Card padding shrinks; table min-width is removed and the font goes to .84 rem; the ±1σ column and the percentile track are hidden; the first cell wraps; the zone pill shows the short label; the proxy tag is hidden. Observed at 390 px: ±1σ hidden, short label shown (OBS-IPE-mobile).
- Evidence: I-IPE `ev_a670230ef149…` · D-PCB, P · Location: SRC-IPE L65-L74

### HUB-analysis-news-bds-10. Index valuation page and embeds
- Standalone page "P/E — index valuation" with "updated daily", the card at full detail width (1180 px).
- The same card is embedded on the VN30 macro page (VN-Index, VN30) and the S&P 500 page (S&P 500 + CAPE), followed by a link to the full page.
- Evidence: B-IPE `ev_02cc393b47d4…`, B-MAC `ev_00f672474478…`, I-IPE `ev_a670230ef149…` · P · Location: pages/pcb-indexval.json; /macro/vn30, /macro/us500

## Phân tích — VN stock screener

### HUB-analysis-news-bds-11. Screener data model and first paint
- One JSON array per load: symbol, name, exchange, industry, moat class, price, intrinsic value, margin, market cap, value-based cap, P/E, P/B, P/S, EV/EBITDA, ROE, ROIC, ROA, net margin, dividend yield, dividend years, volume, D/E, 5-year revenue CAGR, 5-year profit CAGR, FCF-positive flag.
- Render as soon as this list arrives; the live price overlay comes later and must never block the table. Load error → a single row "data load error: <message>".
- Keep each row's baseline (daily price, cap, P/E, P/B, P/S, margin) so repeated live updates rescale from the baseline and never compound.
- Evidence: B-PCB `ev_bea7e51bd9a4…`, I-PCB `ev_0a85822304a2…`, H-PCB `ev_c4942e220b99…`, CMP-PCB `ev_5043531c6355…` · S · Location: SRC-SCR L777-L815

### HUB-analysis-news-bds-12. Filters: definitions and null handling
- Text search: case-insensitive substring over "symbol + name". Exchanges and industries: multi-select (empty = all).
- Range filters (P/E, P/B, P/S, EV/EBITDA, ROE, ROIC, dividend yield, market cap): bounds inclusive; a row with no value passes only when neither bound is set.
- Minimum-only filters (ROA, net margin, dividend years, volume, revenue growth, profit growth) and the maximum D/E: a row with no value fails as soon as the filter is set.
- FCF-only keeps rows flagged positive. Moat checkboxes include "not analysed" (null). Margin-of-safety: min = "cheap by at least", max = "dear by at most"; null fails.
- "Watchlist only" with no active list → empty result. Every input and change event re-filters immediately (L-PCB: input + change on every sidebar control). Vectors SCR-inRange-*.
- Evidence: L-PCB `ev_3bbbb8471891…`, I-PCB `ev_0a85822304a2…` · TV, D-PCB · Location: SRC-SCR L190-L326

### HUB-analysis-news-bds-13. Sorting
- Default: market cap, descending. Clicking a header: same key → flip direction; new key → that key descending. Header shows the direction.
- Nulls always last in both directions; text compares with localeCompare; numbers by difference. Vectors SCR-sort-*, OBS-SCR-sort-toggle.
- Evidence: L-PCB `ev_3bbbb8471891…` · TV, D-PCB · Location: SRC-SCR L328-L337, L550-L563

### HUB-analysis-news-bds-14. Bounded margin of safety
- margin % = (intrinsic − price) ÷ max(intrinsic, price) × 100, clamped to [−100, +100], rounded to 1 dp; null if either is missing or ≤ 0.
- Shown green with "+" when ≥ 0, red when negative. Vectors SCR-disc-*.
- Evidence: I-PCB `ev_0a85822304a2…` · TV · Location: SRC-SCR L684-L689

### HUB-analysis-news-bds-15. One-click strategies (presets)
- Selecting a strategy first clears every numeric input and checkbox, then sets its values and shows a one-line description. Eight strategies: quality at a fair price, deep value, GARP, high quality (with FCF positive), dividend, magic formula, strong growth, bank (values in vectors SCR-preset-*).
- Our labels and descriptions are our own wording.
- Evidence: L-PCB `ev_3bbbb8471891…`, I-PCB `ev_0a85822304a2…` · TV, D-PCB · Location: SRC-SCR L221-L276

### HUB-analysis-news-bds-16. URL state (shareable filters)
- After every filter the URL query is replaced (no history entry): q, ind, <metric>_min/_max, roa_min, nm_min, yd_min, vol_min, de_max, rg_min, pg_min, fcf=1, wl=1, wl_name, ex, moat, disc_min, disc_max, and always sort=<key>_<dir>.
- On load the same parameters fill the form; wl_name activates that list if it exists. Observed URLs in OBS-SCR-*.
- Evidence: I-PCB `ev_0a85822304a2…`, O-PCB `ev_89b174b35de4…` · D-PCB · Location: SRC-SCR L462-L537

### HUB-analysis-news-bds-17. Remember the list position across reloads (session snapshot)
- Per list (VN screener, crypto screener) a session-storage snapshot {time, query, scrollY, horizontal table scroll} is saved 300 ms after scroll, input, change or click, and on hide/pagehide.
- On load: a URL that carries "sort" wins; a bare URL (e.g. the frame was rebuilt) uses a snapshot younger than 6 hours.
- After the first render, scroll is restored only when the normalised query equals the snapshot query. Wait (poll every 80 ms, up to 8 s) until the page is tall enough. Cancel if the user wheels, touches, presses a key or the mouse.
- Browser scroll restoration is set to manual. Vectors LS-*.
- Evidence: I-PCB `ev_0a85822304a2…` · TV · Location: SRC-LS

### HUB-analysis-news-bds-18. Industry link in a row
- Clicking a row's industry selects only that industry (or clears it when it was the only one selected), re-filters, and smooth-scrolls to the top of the table (OBS-SCR-industry).
- Evidence: L-PCB `ev_3bbbb8471891…` · D-PCB · Location: SRC-SCR L395-L413

### HUB-analysis-news-bds-19. Reset
- Clears every sidebar input, the industry selection, moat and exchange boxes, and resets the sort to market cap descending (OBS-SCR-reset).
- Evidence: L-PCB `ev_3bbbb8471891…` · D-PCB · Location: SRC-SCR L670-L681

### HUB-analysis-news-bds-20. Live price overlay and pollers
- Poller A: the whole-market price snapshot every 90 s (no-cache); skip when its updated_at did not change. Poller B: the fast bluechip tick every 15 s, only Monday–Friday 09:00–15:05 Vietnam time (minutes 540…905 inclusive, computed in the Asia/Ho_Chi_Minh zone whatever the browser zone). Fast prices are in thousands, so ×1000.
- A fast price beats the snapshot price. With a live price p and baseline p0: cap, P/E, P/B, P/S × (p ÷ p0); margin recomputed; value-based cap = cap × intrinsic ÷ price. Without one, restore the baseline.
- Update the visible price-derived cells in place (price, margin, cap, value cap, P/E, P/B) without re-sorting or re-filtering, so the user's order and scroll stay put. Observed: 10 fast-tick requests during a 4-minute session in market hours. Vectors SCR-overlay, SCR-vnhours-*.
- Evidence: H-PCB `ev_c4942e220b99…`, O-PCB `ev_89b174b35de4…`, CMP-PCB `ev_5043531c6355…` · TV, D-PCB · Location: SRC-SCR L691-L775

### HUB-analysis-news-bds-21. Table rendering and number formats
- 21 columns (see screens.md §1.1). Integers with vi-VN grouping; ratios 1 dp; D/E 2 dp; "—" for null. Moat pill: wide / narrow / none / eroding. Count "N mã" (vi-VN grouping).
- Empty result → one row "no stock matches the criteria" spanning all columns. Row links go to the ticker page.
- Evidence: I-PCB `ev_0a85822304a2…` · P, D-PCB · Location: SRC-SCR L165-L183, L358-L391

### HUB-analysis-news-bds-22. Sticky proxy horizontal scrollbar
- When the table is wider than its wrapper and the wrapper is on screen (top < viewport − 24, bottom > 80), show a fixed scrollbar aligned to the wrapper, with a spacer as wide as the table. The two scroll positions mirror each other (lock against feedback loops). Re-sync on resize, scroll and render.
- Evidence: L-PCB `ev_3bbbb8471891…` · P · Location: SRC-SCR L422-L453

### HUB-analysis-news-bds-23. Responsive sidebar
- Desktop: grid 282 px + rest, sidebar open and sticky. ≤ 720 px: one column; the sidebar is a collapsed details "Filters ▾" (closed on load).
- Evidence: I-PCB `ev_0a85822304a2…` · P · Location: SRC-HS (mobile block); pages/pcb-home.json

## Phân tích — watchlists (local only)

### HUB-analysis-news-bds-24. Watchlist store and persistence
- localStorage object {active, lists: {name: [symbols]}}. A legacy single array migrates to a list named "Default".
- Every access is wrapped (third-party frames can block storage). A storage event from another tab replaces the store and refreshes the UI.
- Ours: our own key (e.g. bct.analysis.watchlists.v1). No server sync.
- Evidence: I-PCB `ev_0a85822304a2…`, L-PCB `ev_3bbbb8471891…` · Location: SRC-WL (STORE_KEY)

### HUB-analysis-news-bds-25. Star button: 0 / 1 / many lists
- No list yet → prompt for a name, create it with this symbol and make it active. Exactly one list → toggle membership. Two or more → popover listing every list with a checkbox and count, plus "create new + add".
- Star shows filled when the symbol is in any list. Cancelling the prompt changes nothing (observed: storage unchanged).
- Evidence: L-PCB `ev_3bbbb8471891…` · D-PCB · Location: SRC-WL attachStar/handleStarClick

### HUB-analysis-news-bds-26. Watchlist CRUD, filter and bulk actions
- Select active list ("all stocks" or "Name (n)", names sorted). Create (prompt, rejects duplicates), rename (needs an active list; rejects duplicates), delete (confirm with the count; cannot be undone).
- Header bulk star (disabled with 0 rows; lit when any visible row is starred) opens a popover: for each list "+N" adds the filtered symbols not yet in it and "−M" removes those in it (each confirmed), plus "create a new list from all N filtered". The popover closes on outside click, Esc or scroll. It is positioned below the button when there is room, else above, inside an 8 px gutter.
- Status line: no lists → hint to press +; no active list → "N lists created"; active → "n symbols in "X"" (OBS-SCR-bulk-empty, OBS-SCR-wlonly-empty).
- Evidence: L-PCB `ev_3bbbb8471891…` · D-PCB · Location: SRC-SCR L13-L163, L565-L668

### HUB-analysis-news-bds-27. CSV export and import
- Export: active list only, else all lists sorted by name. Header "watchlist,symbol". RFC-4180 quoting. CRLF line ends with a final CRLF. UTF-8 BOM. File name "<prefix>-watchlist-<slug>-<YYYY-MM-DD>.csv" (one list) or "<prefix>-watchlists-<date>.csv". The slug strips accents (map đ→d first, the reference loses it).
- Import (multiple files): the header is optional; symbols are upper-cased; rows without a list or symbol are skipped; merge mode adds to existing lists without duplicates. Summary alert "files, lists, +added" plus per-file errors. Nothing is uploaded. Vectors WL-*.
- Evidence: L-PCB `ev_3bbbb8471891…` · TV · Location: SRC-WL exportCsv/parseCsv/importCsv

### HUB-analysis-news-bds-28. Open watchlist on our chart
- Active list → its symbols; no active list → all lists de-duplicated under a default name. Empty → alert. Opens OUR chart (/tools/chart) in a new tab with wl=<comma symbols>&wlname=<name> (our chart already supports wl and wlname, DELTA #13).
- Evidence: L-PCB `ev_3bbbb8471891…` · Location: SRC-SCR L616-L635

## Phân tích — crypto fundamentals

### HUB-analysis-news-bds-29. Crypto screener model and filters
- Rows: symbol, name, slug, category, price, market cap (M$), 1-year revenue (M$), TVL (M$), P/E (= cap ÷ annual revenue), real yield (%/yr), moat.
- Search over symbol + name + slug (an upstream name may be a chain abbreviation). Category multi-select. Ranges P/E, yield, cap with the null rule of HUB-…-12. Minimums revenue and TVL. Moat incl. null.
- Default sort cap descending; same sort rules as HUB-…-13. Count "N projects". Empty → "no project matches the criteria".
- Evidence: I-PCB `ev_0a85822304a2…`, L-CRY `ev_9ec972845f08…`, CMP-PCB `ev_5043531c6355…` · S, D-PCB · Location: SRC-CRY readFilters/applyFilters

### HUB-analysis-news-bds-30. Crypto screener URL state
- q, cat, pe_min/max, ry_min/max, mc_min/max, rev_min, tvl_min, moat, sort (OBS-CRY-filter).
- Evidence: I-PCB `ev_0a85822304a2…` · D-PCB · Location: SRC-CRY updateUrl/loadFromUrl

### HUB-analysis-news-bds-31. Crypto table formats
- 10 columns. Price en-US with 4 dp, cap and TVL integers (vi-VN), revenue and P/E 1 dp, yield 1 dp, moat pill. Category cell link toggles that category filter.
- Evidence: I-PCB `ev_0a85822304a2…` · P · Location: SRC-CRY renderRows

## Phân tích — US stocks

### HUB-analysis-news-bds-32. Three-stage DCF and implied shares
- PV = Σ years 1–5 of CF×(1+g1)^t ÷ (1+r)^t, then years 6–10 with growth fading linearly g = g1 + (gT − g1)×(t − 5)/5, then the terminal value CF10×(1+gT) ÷ (r − gT) discounted by (1+r)^10.
- Equity = PV + max(0, net cash) (net debt is not subtracted, because the cash flow is after interest). Fair value = equity ÷ shares. When shares are unknown, back them out from the published fair value: shares = equity ÷ fair value.
- Base = 3-year average FCF, or average net profit (NPAT method) when FCF is unreliable. Vectors US-dcf3, US-impliedShares.
- Evidence: I-PCB `ev_0a85822304a2…`, J-PCB `ev_a2e62ad01da0…` · TV · Location: SRC-US dcf3stage/dcfSchedule/impliedShares/ivAtGrowth

### HUB-analysis-news-bds-33. Valuation verdict, safe price and warnings
- Margin of safety constant 30 %: safe price = fair × 0.7. Badge: margin = (safe − price) ÷ price × 100 → "below safe price +N%" when > 0, else "above safe price N%" (0 dp).
- Band: price > fair → "above intrinsic value"; price > safe → "within the valuation range"; else → "below the margin of safety". Always add "data observation, not a trading recommendation".
- Warnings: margin > 200 % → "fair value abnormally high"; margin < −80 % → "price many times the fair value". Observed FPT: fair 44 202, safe 30 942, "above safe price −32%", band expensive (vector VAL-verdict-45600-44202 matches the page).
- Evidence: I-PCB `ev_0a85822304a2…`, I-TICK `ev_a9eadf5c3801…` · TV, D-PCB · Location: SRC-US valuationSection; SRC-LP applyVerdict/applyValuation

### HUB-analysis-news-bds-34. Growth-sensitivity scenarios
- US: conservative g1 − 3 pts (floor 0), base g1, optimistic g1 + 3 pts. Each card: fair value at that growth, % vs market ((fair − price)/price, 1 dp, coloured), reason line. Note that a wider spread means more assumption-dependent.
- VN ticker pages (pre-built server-side) use: good = growth held, medium = growth −30 %, bad = growth −50 % and discount rate +10 % (pages/pcb-ticker.json). Vectors US-scenario-*.
- Evidence: I-PCB `ev_0a85822304a2…` · TV · Location: SRC-US valuationSection

### HUB-analysis-news-bds-35. Projection chart and parameter list
- Bars per year 1–10: cash flow (phase 1 one colour, phase 2 another) and present value, in millions.
- Parameter list: base and its method, g1 (from 3-year CAGR of revenue and profit, capped by industry), gT (near GDP), discount rate (by industry), shares, net cash (only added when positive), margin of safety. Then a "reference only" disclaimer.
- Missing fair value or price → card "not valued yet" with the reason.
- Evidence: I-PCB `ev_0a85822304a2…` · P · Location: SRC-US dcfSchedule/drawProjection

### HUB-analysis-news-bds-36. US screener filters
- Search symbol + name; sector multi-select; moat incl. null; ranges DCF ± % , P/E, P/B, P/S, ROE, dividend yield and market cap in billions USD; minimums ROA, net margin, gross margin, 3-year revenue growth, 3-year profit growth; maximum D/E; "FCF positive 3 years in a row".
- Here every bound rejects a null (unlike the VN screener). Reset clears everything. Count "N mã" (OBS-US-filter).
- Evidence: L-US `ev_58b53a745817…`, I-PCB `ev_0a85822304a2…` · D-PCB · Location: SRC-US pass()

### HUB-analysis-news-bds-37. US screener sort
- Default market cap descending. A new key starts ascending only for symbol, name and sector, else descending. Moat sorts by its class order. Null = −∞ (nulls first ascending). Vector US-sort-asc-nullfirst.
- Evidence: L-US `ev_58b53a745817…` · TV · Location: SRC-US draw()

### HUB-analysis-news-bds-38. US formats and symbol box
- Compact USD: ≥1e12 "x.xxT", ≥1e9 "x.xB", ≥1e6 "x.xM", ≥1e3 "x.xK", else integer (negative keeps the sign). Signed % columns coloured up/down. Vectors US-fmtUsd-*.
- Symbol box: Enter with text → open /us/<SYMBOL upper-case>. ≤ 720 px sidebar collapsed.
- Evidence: L-US `ev_58b53a745817…` · TV, P · Location: SRC-US fmtUsd/fmtCell; us-symbox

### HUB-analysis-news-bds-39. US data loading and errors
- Fetch with 2 retries spaced 2.5 s, except on 404. The stock page loads fundamentals and moat in parallel (moat optional).
- 404 → "no fundamental data for <SYM>" + link back to the list; other errors → "load error, reload the page". The index falls back to a reduced index file (fewer filters) when the full screener file is missing.
- Evidence: H-PCB `ev_c4942e220b99…` · S · Location: SRC-US fetchJson/route

### HUB-analysis-news-bds-40. US stock page charts
- One card per series that has any value: revenue, net income, FCF, capex (absolute), equity, net buybacks (sign flipped), gross, operating and net margin, ROE, … Money in millions; percent series as lines. Each card shows the latest value and a CAGR label, plus a help line.
- Evidence: I-PCB `ev_0a85822304a2…` · P · Location: SRC-US US_CHARTS/drawCharts

## Phân tích — compare

### HUB-analysis-news-bds-41. Compare picker and limits
- Domain tabs stocks / crypto; switching clears the selection. Suggestions after 100 ms: up to 8 matches over symbol + name (+ slug), excluding already-picked symbols, "not found" when none. Blur hides after 150 ms; focus re-shows.
- At most 5 symbols (alert at the 6th). Chips with ×. "Clear all". Fewer than 2 picked → empty-state card.
- Evidence: L-CMP `ev_0402a067a150…`, I-PCB `ev_0a85822304a2…` · D-PCB · Location: SRC-CMP addSymbol/renderSuggest

### HUB-analysis-news-bds-42. Compare table and best cell
- Rows = metrics. Stocks: price, cap, P/E↓, P/B↓, ROE↑, ROIC↑, dividend↑, D/E↓, net margin↑, revenue growth↑, profit growth↑. Crypto: price, cap, revenue↑, TVL↑, P/E↓, yield↑.
- Best cell: highest (↑) or lowest (↓) among non-null values, only when at least 2 are valid; first wins on a tie. Price comes from the live snapshot when available. Vectors CMP-best-*.
- Evidence: I-PCB `ev_0a85822304a2…` · TV · Location: SRC-CMP renderCompare

### HUB-analysis-news-bds-43. Compare bar charts
- One bar chart per metric that has a direction: height 260, value labels on bars, five fixed series colours, dotted average line with label "avg: x" at the right.
- Y range = [min(values, 0) − 5 % of span, max + 18 % of span]; span = max − min, or 1. No zoom or drag. Resize all charts after two animation frames (the grid width settles late). Vectors CMP-yrange-*.
- Evidence: I-PCB `ev_0a85822304a2…` · TV · Location: SRC-CMP renderCompare

### HUB-analysis-news-bds-44. Compare URL state
- ?domain=stocks|crypto&symbols=A,B (replace, no history). Loaded on open (OBS-CMP-url).
- Evidence: O-PCB `ev_89b174b35de4…` · D-PCB · Location: SRC-CMP updateUrl/loadFromUrl

## Phân tích — VN ticker page

### HUB-analysis-news-bds-45. Ticker header, price tiles and live badge
- Header: symbol, star, company; exchange · industry · link to our signals/chart. Profile clamped with "more". Four tiles: price (+ change "±x (±y.yy%)" coloured), volume, high, low.
- Live overlay: the snapshot every 90 s; the fast tick every 15 s for this symbol in VN hours (change recomputed from the snapshot reference). Badge "price updated at dd/mm/yyyy HH:mm", with a warning when older than 7 days. USD tiers for crypto pages (vectors LP-fmtUSD-*).
- Evidence: I-TICK `ev_a9eadf5c3801…`, H-PCB `ev_c4942e220b99…` · P, TV · Location: SRC-LP applyStock/showBadge; pages/pcb-ticker.json

### HUB-analysis-news-bds-46. 15-year fundamental chart grid
- 18 annual charts in a 2-column grid (1 column ≤ 640 px): revenue, net profit, EPS, FCF, market cap, gross margin, interest cover, ROE, ROIC, equity, shares outstanding, D/E, payout ratio, dividend yield, DSO, DIO, current ratio, asset turnover.
- The current partial year is drawn darker and translucent. Under each: "latest: X · 15-year average growth: Y%" (growth only for money series) and a help line with thresholds (our own wording). Chart hover is delayed on touch so a scroll swipe does not flash tooltips.
- Evidence: I-TICK `ev_a9eadf5c3801…` · P · Location: pages/pcb-ticker.json; shots/pcb-ticker-1440.png

### HUB-analysis-news-bds-47. Ticker valuation section
- Same layout and rules as HUB-…-33/34 with VN parameters (FCF average 5 years, g1 from history, phase-2 fade, gT 3.5 %, discount by industry, shares from charter capital, net cash, MOS 30 %). Scenario deltas and the verdict are re-computed on every live price.
- Evidence: I-TICK `ev_a9eadf5c3801…` · TV · Location: pages/pcb-ticker.json; SRC-LP applyVerdict/applyScenarios

### HUB-analysis-news-bds-48. 5-year technical chart
- From daily OHLCV: close area + SMA 200 (only when ≥ 250 bars) + volume bars in a second row. Hide the whole section on 404, network error or fewer than 30 bars. Link "full chart →" to our chart with the symbol.
- Evidence: I-TICK `ev_a9eadf5c3801…`, H-PCB `ev_c4942e220b99…` · Location: SRC-CHART

### HUB-analysis-news-bds-49. Ticker news panel
- Hidden until data arrives; stays hidden on 404, error or zero items. Item: title link, source, date as "today" / "yesterday" / "N days ago" (< 7) / dd/mm (dd/mm/yyyy after 90 days), preview cut to 200 characters + "…".
- Evidence: I-TICK `ev_a9eadf5c3801…`, H-PCB `ev_c4942e220b99…` · S · Location: SRC-NEWSP

### HUB-analysis-news-bds-50. Ratios table
- Key ratios for the last 4 fiscal years in a table (scrolls horizontally on mobile).
- Evidence: I-TICK `ev_a9eadf5c3801…` · P · Location: pages/pcb-ticker.json

## Phân tích — macro pages

### HUB-analysis-news-bds-51. Macro page structure
- Pages for VN30, S&P 500, crypto, gold, WTI: title, type line, a short description, a macro panel, the index P/E card (VN30 and S&P 500 only), a link to the full valuation page, and a reference-only note.
- Evidence: B-MAC `ev_00f672474478…`, I-IPE `ev_a670230ef149…` · P, D-PCB · Location: pages/pcb-macro-*.json

### HUB-analysis-news-bds-52. Macro panel (reference: AI verdict) → our data panel
- Reference: an open-by-default expander whose summary is "macro view: <call> <horizon> · state <regime> · confidence N% · updated <time>", with an AI verdict card (why ≤3, wrong-if ≤3, sectors ≤3), factors ≤6, risks ≤4, outlook. Fetch once, no polling; hidden on error.
- Rebuild: same expander slot, but with factual series (rates, CPI, dollar index, oil, VN GDP/CPI, Fear & Greed) from public sources (DATA.md). No LLM text unless the owner asks.
- Evidence: I-IPE `ev_a670230ef149…`, H-PCB `ev_c4942e220b99…` · S · Location: SRC-MACRO; SRC-MVN

### HUB-analysis-news-bds-53. Regime labels (if a regime is ever shown)
- Equity-like: risk-on / neutral / risk-off (+ "strong" variants). Metals: safe-haven up / down. Oil: bullish / bearish. Unknown keys show the raw key with a neutral dot.
- Evidence: I-IPE `ev_a670230ef149…` · Location: SRC-MACRO REGIME_MAP

## Phân tích — shared

### HUB-analysis-news-bds-54. Global header search
- Loads the stock and crypto lists on first focus. Scores: symbol equal 100, symbol prefix 80, symbol contains 60, name prefix 50, crypto slug prefix 45, name contains 30, crypto slug contains 25. Sort by score, then symbol. Top 8. Debounce 80 ms.
- Keys: ↓/↑ wrap, Enter opens the highlighted row or the first, Esc blurs. Blur hides after 150 ms. Rows: icon, symbol, name, industry tag. Vectors SRCH-*, OBS-SRCH-vnm.
- Evidence: L-PCB `ev_3bbbb8471891…`, I-PCB `ev_0a85822304a2…` · TV, D-PCB · Location: SRC-HS

## News

### HUB-analysis-news-bds-55. Feed item model and tiers/topics
- Item: title, source name, source URL (opens the original in a new tab, rel noopener noreferrer nofollow), time, tier (news, analysis, community, video, repo, prediction), topic (geopolitics, markets, crypto, tech, VN business, VN policy, VN society, philosophy), relevance mark, hot flag.
- Our build: titles in the original language, no translated copy, no article bodies (a link directory only, as the reference states).
- Evidence: I-NEWS `ev_99dc82a0209d…`, H-NEWS `ev_2286cdede363…`, B-NEWS `ev_a22e22c1e7c1…` · P · Location: pages/news-*.json; SRC-NAV

### HUB-analysis-news-bds-56. Home: "market focus today" block
- Reference: 3–5 AI bullets, each with a direction (▲ green / ▼ red / ■ grey), a tag (macro, crypto, stocks, geopolitics) and a sentence. Hidden when empty. Out of scope as AI. Optional deterministic version: the top clusters by source count.
- Evidence: I-NEWS `ev_99dc82a0209d…`, H-NEWS `ev_2286cdede363…`, CMP-NEWS `ev_520df73a4754…` · S, D-NEWS · Location: SRC-DRV

### HUB-analysis-news-bds-57. Home: hot-news card
- "Hot — N items in 24 h": 5 compact rows (title, relative time right-aligned), then a details "show N more hot" that expands the rest in place (OBS: details opens).
- Evidence: I-NEWS `ev_99dc82a0209d…`, L-NEWS `ev_35605a84d63f…` · P, D-NEWS · Location: pages/news-home.json

### HUB-analysis-news-bds-58. "N new items" pill
- Only on page 1 of a recency feed with no search query. The baseline is the newest item time at load. First check at 60 s, then every 60 s, skipped while the tab is hidden, plus an immediate check on becoming visible.
- The count is taken under the same filters (tier, category, source, since, urgency, show-all). When > 0 the pill shows the count. Clicking reloads; on a CDN-cached page it adds a unique parameter to force a fresh copy. Observed: 2 count requests in the 62 s wait. Vectors NEWS-fresh-*.
- Evidence: L-NEWS `ev_35605a84d63f…`, H-NEWS `ev_2286cdede363…`, O-NEWS `ev_7baa6ff909b4…` · TV, D-NEWS · Location: SRC-FRESH

### HUB-analysis-news-bds-59. Search with autocomplete
- Suggest only for ≥ 2 characters, 180 ms after the last key. Drop out-of-order responses. Up to 8 rows (title + source). ↓/↑ wrap; Enter navigates only when a row is highlighted (otherwise the form submits ?q=); Esc closes; blur closes after 150 ms; focus re-queries.
- Submitting goes to the feed with ?q=, showing "N results • page p/P" (OBS-NEWS-suggest).
- Evidence: L-NEWS `ev_35605a84d63f…`, H-NEWS `ev_2286cdede363…` · D-NEWS, TV · Location: SRC-SUG

### HUB-analysis-news-bds-60. Section navigation (10 sections)
- Home, hot, news, analysis, community, video, repo, predictions, reading picks, calendar. The active pill matches the current path (trailing slashes ignored) and carries aria-current.
- On narrow screens the strip scrolls horizontally. When the active pill fits within the first screen width, pin the scroll to 0 (the first pill always visible); otherwise centre the active pill. Re-apply on load, visibility, pageshow, resize (ResizeObserver) and re-show (IntersectionObserver).
- Evidence: L-NEWS `ev_35605a84d63f…`, I-NEWS `ev_99dc82a0209d…` · P, D-NEWS · Location: SRC-NAV

### HUB-analysis-news-bds-61. Topic cards on home and tier pages
- One card per topic: header "Topic →" (links to the topic feed), 5 items (tier badge, title, source + relative time; the first hot item shows a 🔥 tile), "more →". Tier pages show the same cards filtered to that tier; the hot page shows only hot items.
- Evidence: I-NEWS `ev_99dc82a0209d…` · P · Location: pages/news-home.json; pages/news-loai-*.json

### HUB-analysis-news-bds-62. Topic / search feed with pagination
- Breadcrumb; "N results • page p/P"; 50 items per page; each item: tier badge, topic badge, relevance mark, source link (filters by that source), relative time, then the title. Pager with previous/next (?page=). Default window 7 days; "show all" includes filtered-out items (OBS-NEWS-pager, OBS-NEWS-live).
- Evidence: I-NEWS `ev_99dc82a0209d…`, H-NEWS `ev_2286cdede363…` · D-NEWS · Location: pages/news-topic-crypto.json; ev/news-flow.steps.json

### HUB-analysis-news-bds-63. Relative time labels
- "N phút" (< 1 h), "N giờ" (< 24 h), "N ngày", and an ISO date for old repo items, as observed.
- Evidence: I-NEWS `ev_99dc82a0209d…` · P · Location: pages/news-*.json

### HUB-analysis-news-bds-64. Hot detection (rebuild rule) *(out of scope by default)*
- The reference flags hot items server-side (the algorithm is not visible). Ours: an item is hot when ≥ N distinct sources publish titles of the same cluster within 6 h (normalised token overlap), and the hot card counts the last 24 h. Document N in code.
- Evidence: I-NEWS `ev_99dc82a0209d…` · Location: reference is server-side (unknown); DATA.md §2

### HUB-analysis-news-bds-65. Theme and links inside the hub
- Theme from ?hubtheme or a postMessage, stored in localStorage; same-origin links rewritten to keep the theme. Inside the hub, outbound links open from the top window (iOS PWA). Ours: our site theme; no hub bridge needed.
- Evidence: I-NEWS `ev_99dc82a0209d…` · Location: SRC-THEME; SRC-HUBLINK

## News — calendar

### HUB-analysis-news-bds-66. Calendar data and kinds
- Events: kind (macro, US earnings, VN event; missing = macro), timestamp, day label, date, time, currency, title, actual, forecast, previous, extra (EPS forecast, last-year EPS, session, market cap, note). Plus the list of currencies.
- Kinds: all, macro, US earnings, VN events. Source lines name the providers and say times are Vietnam time.
- Evidence: I-CAL `ev_072ec3f26a1d…`, H-NEWS `ev_2286cdede363…` · S · Location: SRC-CAL load()

### HUB-analysis-news-bds-67. Calendar filters and persistence
- Saved in localStorage: kind (default macro) and currency (default USD). If the saved currency is not offered, fall back to USD, else all.
- Currency pills are shown only for "all" and "macro", and they narrow only macro rows (earnings and VN rows stay). Observed counts: macro+USD 12, all kinds 64, all currencies 97, earnings 50, VN 2. Vectors CAL-filter-*, CAL-ccy-*.
- Evidence: L-NEWS `ev_35605a84d63f…`, I-CAL `ev_072ec3f26a1d…` · TV, D-NEWS · Location: SRC-CAL renderKinds/renderPills/filtered

### HUB-analysis-news-bds-68. Countdown banner for big releases
- The nearest future macro event whose title matches FOMC | CPI | Inflation | Non-Farm | NFP | Payroll | Interest Rate | Rate Decision | GDP | Unemployment | PCE (case-insensitive) gets a banner: ⏳ title, flag, "day date time · <countdown>". Hidden when none.
- Countdown: ≥ 1 day → "còn Xd" + "Yh" when hours > 0; ≥ 1 h → "còn Hh" + minutes padded to 2 + "p"; else "còn Mp"; ≤ 0 → empty. Vectors CAL-big-*, CAL-countdown-*.
- Evidence: I-CAL `ev_072ec3f26a1d…` · TV, D-NEWS · Location: SRC-CAL renderCountdown

### HUB-analysis-news-bds-69. Calendar list rendering
- Row: bold day + date, time, flag + currency, title; the first future row is "next" (accent) with its own countdown chip; past rows are dimmed.
- Second line: macro "actual · forecast · previous"; earnings "EPS forecast X (last year Y) · session · market cap"; VN "note".
- Messages: no events at all / no event matches the filter / could not load.
- Evidence: I-CAL `ev_072ec3f26a1d…` · P, D-NEWS · Location: SRC-CAL renderList/renderExtra

### HUB-analysis-news-bds-70. Calendar refresh cadence
- Reload every 30 min. A "hot window" (a macro event with a forecast and no actual yet, from 2 min before to 90 min after its time) shortens it to 90 s. Re-render every 60 s so countdowns and past/next states move. Vectors CAL-hot-*.
- Evidence: I-CAL `ev_072ec3f26a1d…`, H-NEWS `ev_2286cdede363…` · TV · Location: SRC-CAL isHot/scheduleLoad

### HUB-analysis-news-bds-71. Reuse our existing econ calendar
- BackComTrader already ships an econ calendar tool. The news calendar view should read the same data and add the kind/currency filters, the countdown and the hot cadence rather than a second pipeline.
- Evidence: I-CAL `ev_072ec3f26a1d…` · X · Location: assets/js/pages/tools-econcal.js (BackComTrader)

## News — predictions and other sections

### HUB-analysis-news-bds-72. Prediction cards
- Grid of cards (3 columns at desktop, 1 at ≤ 640 px). Card: category chip, venue chip, question (localised) + original question, up to 5 outcomes with a bar to p %, "p%" and a signed 24-hour change in percentage points, a sparkline of the leading outcome over the market's whole life with "lo–hi%" and "since MM/YYYY", then volume per 24 h, end date and "open ↗".
- Evidence: I-PRED `ev_584960b3727b…`, H-NEWS `ev_2286cdede363…` · P, D-NEWS · Location: pages/news-du-doan.json

### HUB-analysis-news-bds-73. Merged Polymarket/Kalshi cards with tabs
- The same question on two venues becomes one card with a tab per venue (role tab, aria-selected). One delegated click handler on the grid swaps panes inside that card only (OBS-PRED-tab).
- Evidence: L-NEWS `ev_35605a84d63f…`, I-PRED `ev_584960b3727b…` · D-NEWS · Location: SRC-PRED

### HUB-analysis-news-bds-74. Prediction ordering and filtering
- Interleave the two venues by their own 24-hour volume rank (the units differ: dollars vs contracts). Exclude sports. Not investment advice.
- Evidence: I-PRED `ev_584960b3727b…` · Location: pages/news-du-doan.json (explainer)

### HUB-analysis-news-bds-75. Reading picks section *(out of scope by default)*
- Reference: daily AI picks grouped by date (tag, score, title, source, rationale). Out of scope; an editor-curated list could fill the slot.
- Evidence: I-PRED `ev_584960b3727b…` · P · Location: pages/news-de-xuat-doc.json

### HUB-analysis-news-bds-76. On-demand article summary *(out of scope by default)*
- Reference: a button that calls an AI summary with an elapsed-seconds counter, a 50 s client timeout and retry messages. Out of scope (AI + copyright).
- Evidence: J-NEWS `ev_df99b538e56d…` · Location: SRC-SUM

## BĐS — national map

### HUB-analysis-news-bds-77. Province choropleth and categories
- SVG of 34 provinces + labelled boxes for the Hoàng Sa and Trường Sa archipelagos as Vietnamese territory. Category buttons land (default), house, apartment; the active one is highlighted.
- Fill = bucket colour of that province's median asking price for the category; grey when no price. Six colours from cheap (green) to dear (red); token colours with hex fallbacks.
- Evidence: I-BDS `ev_45b1d70da196…`, L-BDS `ev_3392c86713b3…` · P, D-BDS · Location: SRC-BDSMAP

### HUB-analysis-news-bds-78. National price thresholds per category
- Million VND/m² breaks: land 15/30/50/80/130; house 20/40/70/110/170; apartment 18/28/42/60/85. Bucket = first break the value is below; ≥ last → 5. Legend "<a", "a–b"…, ">e", "—" (no data), caption "median of districts". Vectors BDS-bucket-*, BDS-legend-*, OBS-BDS-legends.
- Evidence: I-BDS `ev_45b1d70da196…` · TV, D-BDS · Location: SRC-BDSMAP THRESH

### HUB-analysis-news-bds-79. Map tooltip
- Near the cursor (+12 px), flipped left when within 150 px of the right edge. Text: province; "<v> tr/m² · <n> districts" (+ "thin sample" when n < 2), or "no price for this type" when the province has data for other types, or "no price data" (OBS-BDS-tips).
- Evidence: L-BDS `ev_3392c86713b3…` · D-BDS · Location: SRC-BDSMAP mousemove

### HUB-analysis-news-bds-80. Map click → province profile
- Clicking a province opens its profile page (tinh-<slug>).
- Evidence: L-BDS `ev_3392c86713b3…` · Location: SRC-BDSMAP click

### HUB-analysis-news-bds-81. Province summary data
- Per province: name, number of districts with data, whether any price exists, median price per category, number of districts per category.
- Evidence: I-BDS `ev_45b1d70da196…` · Location: SRC-BDSMAP META

## BĐS — district screener

### HUB-analysis-news-bds-82. District screener data
- Row = district × category: slug, district, province, province slug, category key and label, price (million VND/m²), growth %/yr, span (years), listings, gross yield, yield z-score, verdict (cheap / fair / rich), updated.
- Evidence: I-BDS `ev_45b1d70da196…`, H-BDS `ev_dbcb73a2cf63…`, CMP-BDS `ev_7edde8b76f52…` · S · Location: SRC-BDS

### HUB-analysis-news-bds-83. District screener filters and URL
- Search over district + province; category checkboxes; province multi-select; ranges price, growth, yield (null passes only with no bounds). URL q, cat, prov, p_min/max, cagr_min/max, y_min/max, sort. Count "N series" (OBS-BDS-filters).
- Evidence: L-BDS `ev_3392c86713b3…` · D-BDS · Location: SRC-BDS readFilters/updateUrl

### HUB-analysis-news-bds-84. District screener sort, reset, category link
- Default price descending; new header → descending; nulls last; text compares with the Vietnamese locale. Reset → price descending. Category chip link toggles that single category (OBS-BDS-sort-reset).
- Evidence: L-BDS `ev_3392c86713b3…` · D-BDS · Location: SRC-BDS bindEvents

### HUB-analysis-news-bds-85. Valuation verdict and yield definitions
- Gross yield = monthly rent × 12 ÷ (price per m² × typical area: 65 m² apartment, 55 m² house), before costs (~20–30 %). Land has no yield.
- Verdict compares sale-price growth with rent growth (z-score across the country, same type): rent keeping up → "rent supports the price" (green); sale outrunning rent → "high expectations" (red); else balanced (amber). Vector BDS-yield.
- Evidence: I-BDS `ev_45b1d70da196…` · TV · Location: SRC-BDS VERDICT_BADGE; pages/bds-district.json

### HUB-analysis-news-bds-86. District screener table
- 7 columns (screens.md §3). Price and yield 1 dp vi-VN; growth signed 1 dp, coloured. Empty → "no area matches". Same sticky proxy scrollbar as the stock screener.
- Evidence: I-BDS `ev_45b1d70da196…` · P · Location: SRC-BDS renderRows

## BĐS — trend, province, district pages

### HUB-analysis-news-bds-87. Trend page: region dropdown and categories
- A custom dropdown (not a native select): "Whole country" first, then a separator "── by province ──", then provinces labelled "Name (n series)". Opens on click, scrolls the selected option into view, closes on outside click or Esc.
- Category buttons; a category with no series is disabled, dimmed and suffixed " —". Changing region keeps the category if possible, else picks the first available (OBS-BDS-trend).
- Evidence: L-BDS `ev_3392c86713b3…`, I-BDS `ev_45b1d70da196…` · D-BDS · Location: SRC-BDSTREND

### HUB-analysis-news-bds-88. Trend chart
- One line per province (country view: median of its districts, 2 px) or per district (province view, 1.8 px), from a fixed 17-colour palette. Hover: name (+ listings), month year, value, and the min–max range.
- Legend at the right; below the chart under 768 px. No zoom or drag. Redraw after 200 ms of resize and on theme change.
- Evidence: I-BDS `ev_45b1d70da196…` · D-BDS · Location: SRC-BDSTREND traces/LAY

### HUB-analysis-news-bds-89. Trend table and span label
- Title "<region> · <category> — latest + %N years". N = round of the longest series span ((last year − first year) + (last month − first month)/12), at least 1.
- Columns: area, latest, change % first→last ((last ÷ first − 1) × 100), first value. Vectors BDS-trend-*.
- Evidence: I-BDS `ev_45b1d70da196…` · TV, D-BDS · Location: SRC-BDSTREND draw

### HUB-analysis-news-bds-90. Province profile page
- Back link, title, type, tags, intro, a district map, a list of district links, then 13 profile sections written by us (location, climate, economy, infrastructure, connectivity, health and education, safety, hazards, population, affordability, tourism and supply, investment view, development potential).
- Evidence: I-BDS `ev_45b1d70da196…` · P, D-BDS · Location: pages/bds-province.json

### HUB-analysis-news-bds-91. Province district map with its own quantile scale
- Breaks from that province's own values: sort, take values[min(n−1, floor(i/6 × n))] for i = 1..5, then force strictly increasing (+0.1). Fewer than 2 values → everything grey.
- Legend labels rounded: ≥ 100 → nearest 5, ≥ 20 → integer, else 1 dp; caption "own scale per province". Tooltip "<district><br><v> tr/m²" or "no price" (flips at 130 px). Districts with data are clickable. Vectors BDS-prov-breaks-*, BDS-nice-*, OBS-BDS-prov-legend.
- Evidence: I-BDS `ev_45b1d70da196…`, L-BDS `ev_3392c86713b3…` · TV, D-BDS · Location: SRC-BDSPROV breaksFor/nice

### HUB-analysis-news-bds-92. District page chart
- Lines per category from the main listing source, plus dashed lines from a second source for comparison; quarterly resample; min–max on hover; touch hover delay. Note with both sync dates.
- Evidence: I-BDS `ev_45b1d70da196…` · D-BDS · Location: SRC-BDSDIST; pages/bds-district.json

### HUB-analysis-news-bds-93. District summary table
- Per category: latest price, growth "%/yr /N yrs", first value, listings, yield, verdict; definitions under the table (OBS-BDS-district).
- Evidence: I-BDS `ev_45b1d70da196…` · D-BDS · Location: pages/bds-district.json

### HUB-analysis-news-bds-94. District description sections
- Tags and sections: location, population, infrastructure, planning and projects, market traits, investment view. Our own text only.
- Evidence: I-BDS `ev_45b1d70da196…` · P · Location: pages/bds-district.json

## Cross-cutting

### HUB-analysis-news-bds-95. Hub tab bar entries and routes
- In the reference these tabs are reached from a bottom bar (Phân tích, News) and from the "More" menu (BĐS). The click handlers are on the buttons (L-HUB). Routes /phantich, /news, /bds. Each child page reports its URL so a shared link restores the sub-page.
- BackComTrader: plain site routes under /tools/… (e.g. /tools/valuation, /tools/news, /tools/real-estate) linked from the tools menu.
- Evidence: L-HUB `ev_6c8ac0215d2b…` · P · Location: listeners L-HUB; recon

### HUB-analysis-news-bds-96. Persistence keys (reference → ours)
- Reference local keys: theme, watchlist store (+ legacy), calendar kind, calendar currency. Session keys: list snapshots per list, an analytics session id (not copied).
- Ours: bct.theme (existing), bct.analysis.watchlists.v1, bct.news.cal_kind, bct.news.cal_ccy, sessionStorage bct.ls:<list>. No analytics id.
- Evidence: I-PCB `ev_0a85822304a2…`, I-NEWS `ev_99dc82a0209d…`, I-CAL `ev_072ec3f26a1d…`, I-BDS `ev_45b1d70da196…` · Location: ev/*-inspect.json storage keys; SRC-WL; SRC-LS; SRC-CAL

### HUB-analysis-news-bds-97. Refresh intervals (summary)
- Prices snapshot 90 s; fast VN tick 15 s in VN hours; index P/E daily (key rolls at 12:45 UTC); new-items poll 60 s; calendar 30 min / 90 s hot + 60 s re-render; macro/news panels once per load; prediction page CDN 120 s; BĐS static.
- Evidence: H-PCB `ev_c4942e220b99…`, H-NEWS `ev_2286cdede363…`, O-PCB `ev_89b174b35de4…`, O-NEWS `ev_7baa6ff909b4…` · D-PCB, D-NEWS · Location: see each obligation

### HUB-analysis-news-bds-98. Never call the reference backend
- Every data URL in endpoints.json belongs to the third party. The rebuild reads only our own /data/* files or the public sources in DATA.md. A test should fail if a request to *.turtletrading.vn is ever made.
- Evidence: CMP-PCB `ev_5043531c6355…`, CMP-BDS `ev_7edde8b76f52…`, CMP-NEWS `ev_520df73a4754…` · X · Location: endpoints.json

### HUB-analysis-news-bds-99. Disclaimers and honest labels
- Valuation pages: research only, not investment advice, data may be wrong. BĐS: asking prices, not transaction prices. News: a link directory, no copied article text. Moat or AI columns that we do not build show "—", never invented values.
- Evidence: I-PCB `ev_0a85822304a2…`, I-NEWS `ev_99dc82a0209d…`, I-BDS `ev_45b1d70da196…` · P · Location: pages/*.json footers

### HUB-analysis-news-bds-100. Responsive rules (summary)
- ≤ 900 / ≤ 720 px analysis header two rows and sidebars collapsed; ≤ 640 px chart grids and verdict columns single, news header compact, prediction grid single; ≤ 560 px index table compact; < 768 px trend legend below; the news section nav scrolls horizontally on phones. 16 px gutter on our pages (house rule).
- Evidence: I-PCB `ev_0a85822304a2…`, I-NEWS `ev_99dc82a0209d…`, I-BDS `ev_45b1d70da196…` · P · Location: screens.md §4
