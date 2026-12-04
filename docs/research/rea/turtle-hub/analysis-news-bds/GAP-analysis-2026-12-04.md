# GAP — chart hub "Phân tích" (Analysis) tab vs the reference, 2026-12-04

Reference: app.turtletrading.vn → bottom tab **Phân tích** (frame `phantichcoban.turtletrading.vn`), observed read-only
on 2026-12-04 with Playwright (headless Chromium, no sign-in, nothing submitted). Ours: `/vi/tools/chart/?tab=analysis`
(`assets/js/pages/hub-analysis.js`, data `/data/analysis/*` written by `server/lib/hubdata/*`). Earlier ledger:
`LEDGER.md` (HUB-analysis-news-bds-1…54). Checks: `devtools/parity-hub-analysis-news-bds.cjs` (164/164 pass,
including the new `NUM …` checks against the reference numbers below).

Owner's priority for this round: **the numbers must match**. Part 1 is the number comparison, part 2 the
feature/view comparison, part 3 what is left and why.

## 1. Numbers: reference vs ours

Ours = live `/data/analysis/*` after today's deploys (2026-12-04 ~12:30 ICT). Prices differ by one session in places
(the reference showed 2026-12-03 closes, ours 2026-12-04 intraday). "✓" = same value at the shown precision.

### 1.1 What changed in our formulas / sources to get there

| Area | Before | Now (matches the reference's convention) |
|---|---|---|
| VN-Index / VN30 P/E | VNDirect finfo daily ratio, history from 2017-12 | **Vietcap IQ index valuation** (same series the reference cites, daily since 2009/2012); VNDirect kept as fallback |
| Nasdaq 100 P/E | our own aggregate from SEC EDGAR filings (33.8) | **QQQ P/E**: worldperatio monthly history + stockanalysis current value (same pair the reference cites) |
| DAX | not shown | **EWG (MSCI Germany) P/E** via the same pair, flagged "proxy" with a basis tooltip |
| S&P 500 P/E, CAPE | Shiller file only (last point 2026-09 / 2026-11) | + a current point from the latest ^GSPC close (P/E on the last trailing earnings; CAPE scaled by price) |
| VN screener ratios | TTM flows ÷ newest balance sheet at today's price | **last fiscal year**: P/E = year-end close ÷ EPS (parent NPAT ÷ average share count over the year), P/B = year-end close ÷ BVPS (total equity ÷ shares), ROE/ROA on average equity/assets, net margin on parent NPAT (banks: ÷ net interest income), D/E = total liabilities ÷ equity, ROIC = EBIT(1−t) ÷ average (equity + borrowings), EV/EBITDA at the year-end cap |
| VN dividend years | consecutive years with cash ≥ 5 % of profit | years with any cash dividend paid (whole history on file) |
| VN banks / brokers / insurers valuation | NPAT-average DCF | **residual income model (RIM)**: BVPS, ROE₁ (3-year average) for 5 years fading to 15 %, ke 10.3 %, g 3.5 %, payout (5-year average) |
| VN ticker charts / ratio table | EPS = NPAT ÷ charter shares; equity = parent; D/E = borrowings ÷ equity | EPS = reported basic EPS (item 23001); equity incl. minorities; ROE chart on closing equity; D/E = liabilities ÷ equity; ratio table rows P/E, P/B, ROE, ROA, EPS, BVPS, dividend yield, EV/EBITDA, gross / net margin (+ P/S, ROIC, D/E, current ratio, interest cover) |
| US DCF | r 9 % flat, g1 = revenue CAGR, FCF base only, banks not valued | r and growth cap **by Nasdaq sector** (Technology 10 %, Cons. Discretionary / Finance / Energy / Basic Materials 9.5 %, Health Care / Industrials / Telecom 9 %, Real Estate 8.5 %, Cons. Staples 8 %, Utilities 7.5 %; cap 15 %, Finance 10 %, Utilities 6 %); g1 = mean of 3-year revenue and net income CAGR; **net-income base when FCF is unreliable** (a year negative or < ½ of net income, or a bank) |
| US sector names | our SIC grouping | Nasdaq screener sector (the names the reference shows) |
| US debt / cash | borrowings + finance leases; cash could drop marketable securities | borrowings only (D/E, net cash as the reference); cash keeps marketable securities |

### 1.2 Index P/E (10-year window)

| Index | Metric | Reference | Ours | Diff | Reason |
|---|---|---|---|---|---|
| VN-Index | current | 10.55 (02/12) | 10.42 (03/12) | −0.13 | ours has one more session (same Vietcap series: 02/12 = 10.546 in both) |
| | mean · ±1σ | 15.1 · 12.7–17.5 | 15.11 · 12.71–17.51 | ✓ | |
| | percentile · zone | 3 % · cheap | 1.2 % · cheap | −1.8 pt | the newer, lower last value |
| VN30 | current · mean · ±1σ | 10.55 · 15.1 · 12.0–18.2 | 10.41 · 15.10 · 11.97–18.23 | ✓ (current: one session) | |
| | percentile | 2 % | 1.2 % | −0.8 pt | one session |
| S&P 500 | current | 23.55 (20/11) | 25.06 (03/12) | +1.5 | reference: multpl's current trailing-earnings estimate; multpl refuses our server and office line, so ours = latest close ÷ Shiller's last trailing earnings (2026-09) |
| | mean · ±1σ | 25.2 · 21.5–28.9 | 25.36 · 21.55–29.17 | ≈ (history identical to Shiller month by month) | |
| | percentile | 40 % | 57 % | +17 pt | follows the current-value difference |
| S&P 500 CAPE | current | 36.44 | 38.27 | +1.8 | same as above (multpl current) |
| | mean · ±1σ · pct | 32.8 · 28.9–36.8 · 74 % | 32.92 · 28.94–36.90 · 87 % | mean/σ ✓ | |
| Nasdaq 100 | current · mean · ±1σ · pct | 25.68 · 27.6 · 22.8–32.3 · 42 % | 25.70 · 27.62 · 22.87–32.37 · 40 % | ✓ | one session |
| Nikkei 225 | all | 18.99 · 19.4 · 16.2–22.7 · 52 % | — | row missing | indexes.nikkei.co.jp answers 403 to our server (rechecked today); no other host publishes the Nikkei PER |
| DAX (proxy) | current · mean · ±1σ · pct | 17.47 · 14.2 · 11.7–16.8 · 84 % | 17.37 · 14.24 · 11.72–16.76 · 84 % | ✓ | one session |

### 1.3 VN stocks (screener columns; FY 2025 basis)

| Stock | Metric | Reference | Ours | Diff | Reason |
|---|---|---|---|---|---|
| VCB | P/E · P/B · ROE | 12.7 · 2.1 · 16.7 | 12.74 · 2.14 · 16.74 | ✓ | |
| | net margin · D/E | 59.9 · 9.87 | 59.91 · 9.87 | ✓ | |
| | fair value (RIM) · MoS | 93 925 · +47.6 % | 95 172 · +48.3 % | +1.3 % | ROE₁ 19.17 % (ours, 3-year mean) vs 19.0 % shown; same model and other inputs |
| | dividend yield · years | 1.0 · 16 | 0.79 · 17 | | reference rounds the yield to whole %; years: our history starts one year earlier (2009 vs 2010) |
| | 5y revenue · profit growth | 6.1 · 10.7 | 10.13 · 13.80 | | reference's growth basis for banks is not observable (neither total operating income nor net interest income CAGR gives 6.1) |
| HPG | P/E · P/B · ROE · ROIC | 12.0 · 1.5 · 12.6 · 8.6 | 11.80 · 1.54 · 12.69 · 8.64 | ✓ / ≤ 0.2 | EPS 2 196 vs 2 204: share count averaged over quarter ends vs the reference's day-weighted count |
| | net margin · D/E · dividend | 9.9 · 0.97 · 0.0 | 9.90 · 0.97 · 0.02 | ✓ | |
| | market cap | 154 277 | 168 015 | +8.9 % | reference uses the FY-end charter capital (7 675 M shares); ours today's count (8 443 M after the 2026 bonus issue) |
| | 5y profit growth | 28.6 | 2.82 | | 2020→2025 NPAT is 13.5 → 15.5 tn (2.8 %/yr); the reference's figure follows another averaging we cannot see |
| | fair value | 13 632 | 20 939 | +54 % | non-financial DCF: see 3 (terminal value / discount-rate rules not observable) |
| VNM | P/E · P/B · ROIC · net margin · D/E | 13.6 · 3.7 · 21.7 · 14.8 · 0.55 | 13.59 · 3.71 · 21.65 · 14.79 · 0.55 | ✓ | |
| | ROE | 26.6 | 29.89 | +3.3 pt | VNM's minority-interest line (3.8 tn) is subtracted by us (parent equity, which matches FPT/HPG/MWG/ACB/VCB) but not by the reference for VNM |
| | dividend yield | 8.0 | 8.81 | | whole-% rounding + cash paid in the year vs declared |
| | fair value | 33 760 | 56 051 | | non-financial DCF (3) |
| ACB | P/E · P/B · ROE · net margin · D/E | 7.4 · 1.3 · 17.6 · 58.1 · 9.85 | 7.48 · 1.30 · 17.56 · 58.07 · 9.85 | ✓ | |
| | fair value (RIM) | 57 012 | 59 023 | +3.5 % | ROE₁ / payout inputs (3-year vs the reference's window) |
| MWG | P/E · P/B · ROE · ROIC · net margin · D/E · years | 18.5 · 3.9 · 23.0 · 14.0 · 4.5 · 1.53 · 12 | 18.48 · 3.92 · 23.31 · 13.97 · 4.51 · 1.53 · 12 | ✓ | |
| | 5y growth rev · profit | 13.3 · 25.0 | 7.51 · 12.42 | | not reproducible from FY2020→FY2025 statements |
| FPT | P/E · P/B · ROE · ROIC · net margin · D/E | 15.9 · 3.7 · 28.3 · 20.7 · 13.4 · 1.01 | 16.00 · 3.73 · 28.29 · 20.66 · 13.37 · 1.01 | ✓ | ratio table: EPS 5 987 vs 6 021, BVPS 25 681 vs 25 680, net margin (total NPAT) 16.02 vs 16.02 |
| | market cap | 77 680 | 88 252 | +13.6 % | FY-end charter capital (1 703 M) vs today's 1 886 M shares |
| | fair value | 44 202 | 77 821 | | non-financial DCF (3) |

### 1.4 US stocks

| Stock | Metric | Reference | Ours | Diff | Reason |
|---|---|---|---|---|---|
| AAPL | fair value (DCF) | 156.37 | 156.34 | ✓ | FCF avg 3y 114.5 B, g1 9.3 %, r 10 %, 14.5 B shares |
| | ROE · net margin · growth (rev / NI) | 117.9 · 27.6 · 7.7 / 10.9 | 117.92 · 27.6 · 7.7 / 10.87 | ✓ | |
| | P/E · P/B · D/E | 39.4 · 46.5 · 0.71 | 38.13 · 44.96 · 0.73 | price · lease | price date; D/E → 0.71 once the EDGAR cache refreshes without finance leases (weekly cycle, by 2026-12-10) |
| | 52-week high · low | 360.83 · 243.42 | 360.83 · 243.42 | ✓ | from our market relay (daily bars) |
| MSFT | fair value | 262.70 | 257.77 | −1.9 % | net cash +36.5 B vs ours −30.0 B until the cache refresh drops finance leases |
| | D/E | 0.09 | 0.24 | | same (leases) |
| | ROE · net margin · growth | 30.2 · 40.3 · 16.1 / 22.7 | 30.23 · 40.31 · 16.12 / 22.72 | ✓ | |
| NVDA | fair value | 71.17 | 69.02 | −3 % | net cash 54.1 B vs 2.1 B (marketable securities dropped in FY2026; fixed, lands with the cache refresh) |
| | dividend yield | 0.67 | 0.03 | | NVDA pays $0.04/share/year (0.03 %); the reference figure looks wrong |
| GOOGL | fair value | 344.28 | 164.77 | | the reference divides by 5.9 B shares (class A only); Alphabet has 12.2 B shares in all classes — we keep the correct count |
| AMZN | fair value | 131.25 | 129.77 | −1.1 % | NPAT avg 55.8 B ✓, g1 11.7 % ✓, r 9.5 % ✓; net cash 41.5 B vs 57.4 B until the lease change reaches the cache |
| JPM | fair value | 460.05 | 460.12 | ✓ | banks valued on net income (r 9.5 %, g1 capped 10 %) |
| | net margin · D/E · dividend | 33.9 · 3.2 · — | 31.27 · — · 1.95 | | revenue line for banks; bank borrowings not extracted; the reference shows no dividend for JPM |

### 1.5 Crypto screener (sample)

| Project | Reference (price · cap M$ · rev 1y · TVL · P/E · yield) | Ours | Reason |
|---|---|---|---|
| HYPE | 64.47 · 15 322 · 691.9 · 2 388 · 22.1 · 4.5 | 64.35 · 15 464 · 692.6 · 7 423 · 22.3 · 4.5 | TVL: we sum every child protocol of the parent on DefiLlama; the reference counts the main one |
| UNI | 4.78 · 2 900 · 57.2 · 1 896 · 50.7 · 2.0 | 4.50 · 2 762 · 68.6 · 2 795 · 40.3 · 2.5 | same TVL grouping; revenue window |
| AAVE | 94.60 · 1 461 · 84.7 · 16 324 · 17.2 · 5.8 | 92.10 · 1 438 · 88.4 · 15 295 · 16.3 · 1.1 | holders-revenue definition (real yield) |

Coverage on live (checked 2026-12-04): VN screener **1 498** rows (reference 1 518; IV for 1 366, P/E 1 279), US **1 966**
(reference 535; IV 1 182 → more after the sector/NPAT change: banks are now valued), crypto **176** (reference 215: it also
lists chains — BTC, ETH, SOL… — see 3). The VN statement cache is being re-read once for the new items (total NPAT,
reported EPS, net interest income): 670 of ~1 500 symbols done at 12:30, most-traded first, ≤ 1 request/s, finishes within
a day; the US EDGAR cache refreshes every ~5–7 days (≤ 4.5 req/s with our User-Agent).

## 2. Views and features

| Reference element | Ours | Status |
|---|---|---|
| Header: Cổ phiếu · Crypto · Cổ phiếu Mỹ · Vĩ mô ▾ · search · So sánh | same structure, own icons/wording | done |
| Index valuation card (7 rows, 5/10/20/all, zone pill, σ band chart, hover, source note, mobile short labels) | done; rows now VN-Index, VN30, S&P 500, CAPE, Nasdaq 100, DAX (proxy tag + basis tooltip) | done (Nikkei missing, see 3) |
| VN screener (21 columns, 8 presets, every filter, URL state, watchlists + CSV, bulk star, sticky scrollbar, live overlay 90 s / 15 s) | done; ratio columns now on the reference's FY convention | done |
| VN ticker: header, profile, 4 price tiles + live badge | done | done |
| VN ticker: 15-year chart grid (18 charts) | done (data from 2012 on VNDirect vs 2010 on the reference) | done |
| VN ticker: valuation (DCF, 3 scenarios, projection, parameters) | DCF for non-financials; **RIM card for banks / brokers / insurers (new)** | done / different (3) |
| VN ticker: ratios for 4 years | rows now P/E, P/B, ROE, ROA, EPS, BVPS, dividend yield, EV/EBITDA, margins (+5) | done |
| VN ticker: 5-year technical chart, news list | done | done |
| VN ticker: macro strip, "Phân tích tổng quan" / moat (AI text) | — | left: AI text (out of scope by rule) |
| VN ticker: officers, top shareholders, subsidiaries, dividend history, events, "48 other ratios" | — | left (3) |
| Crypto screener (10 columns, filters, URL state) | done | done (chains missing, 3) |
| **Crypto project page** (`/crypto/<slug>.html`): tiles (price, cap, supply, FDV), business (fees, revenue, P/E, real yield), 1-year price + SMA 200, fees/revenue history, TVL history | **new**: `a_v=coin-<slug>` with the same blocks from keyless public sources (Binance daily closes, CoinGecko snapshot, DefiLlama fees/revenue/TVL) | done |
| Crypto page: token "intrinsic value" (β × M2, α × TVL, tier constants), AI sections | honest note instead | left (3) |
| US screener (16 columns, filters, sort, symbol box) | done; sectors now the Nasdaq names | done |
| **US stock page** (`/us/<SYM>`): KPI tiles (price, cap, 52-week range, P/E·P/B·P/S, ROE·ROA, margins, growth, D/E + net cash, dividend, FCF margin), 12 charts, valuation, statements (income / balance / cash flow, 4 years) | **new**: shareable `a_v=us-<SYM>`, 11 KPI tiles, 1-year price chart, 12 charts (+ borrowings/equity, asset turnover), valuation with method line, 3 statement tables | done |
| US stock page: insiders (Form 4), institutions (13F), FINRA short interest, analyst target, AI overview | — | left (3) |
| Compare (stocks / crypto, ≤ 5, best cell, bar charts, URL) | done | done |
| Macro pages VN30 / S&P 500 / Crypto / Gold / WTI | data panel (FRED, World Bank, Fear & Greed) + index P/E card; no AI verdict | done (AI verdict left by rule) |
| Loading / empty / error states | skeletons, honest empty cards, error rows, hidden sections on 404 | done |
| Mobile 390 px | one-column sidebar, scrolling tables, 2×2 tiles, drawer full width | done (parity mobile phase) |

## 3. Left, with the reason

- **Nikkei 225 row** — the only publisher (indexes.nikkei.co.jp) answers 403 to our server; no keyless mirror.
- **S&P 500 / CAPE current value** — the reference uses multpl's current estimate; multpl refuses connections from our
  server and office line. History, mean and σ match; the current point uses the last Shiller trailing earnings.
- **VN non-financial DCF fair values** (HPG, VNM, MWG, FPT) — the reference's projections are visible (FPT: g1 10.5 %, a
  constant g1/2 in years 6–10, r 10.65 %, year-by-year cash flows), but its terminal value is about a third of a Gordon
  terminal and its per-industry discount rates / growth inputs are not published; copying the outputs without the rule
  would mean inventing numbers. Our DCF stays the documented 3-stage model.
- **Reference data errors we do not copy** — GOOGL valued on class-A shares only; NVDA dividend yield 0.67 %.
- **VN market cap** — the reference multiplies today's price by the FY-end charter capital (pre-2026 bonus issues); we keep
  today's share count, so HPG/FPT caps differ by the bonus ratio.
- **5-year growth columns** for some VN names and bank revenue growth — the reference's averaging is not reproducible from
  the statements; ours is the plain FY-5 → FY CAGR.
- **Crypto**: chains (BTC, ETH, SOL…) are not in our screener yet (DefiLlama lists them in the fees overview, not in the
  protocol list our job groups by); TVL grouping and real-yield definitions differ (table 1.5); token fair-value models
  are not built (hand-picked constants).
- **US stock page extras** — insider (Form 4) and 13F sections need one EDGAR XML read per filing (heavy for ~2 000
  companies), FINRA short interest is a large bi-weekly file, analyst targets have no keyless source.
- **VN ticker extras** — officers / shareholders / subsidiaries / dividend history / events need extra per-symbol calls to
  VN sources (≤ 1 req/s budget is already used by the statements refresh); planned as a weekly job.
- **AI text** everywhere (macro verdicts, moat, "Phân tích tổng quan") — out of scope by rule; the moat column stays "—".

## 4. Verification

- `cd server && npm test` → 505/506 pass, 0 fail (index-pe 19, US 22, VN 13 hubdata tests incl. recorded Vietcap,
  worldperatio, stockanalysis payloads).
- `devtools/parity-hub-analysis-news-bds.cjs` → 164/164 (node vectors + `NUM` reference checks + browser phases with
  synthetic fixtures; served by `chart-mobile-serve.cjs` on a local chart build).
- Live check with a local chart build, `/api` and `/data` proxied to the live site, desktop 1440 and 390 px: index card,
  VN screener, bank/non-bank ticker pages, US stock page (AAPL 52-week range = reference), crypto page (Hyperliquid).
- `verify-hub-data.cjs`: 15/18 — the misses are Signal-tab cells (board fill time, COT), another agent's area, untouched here. `parity-chart.cjs` 171/174 on the local QA server (macro band econcal, a frame-time budget and proxied 401s from /api/hub/sync); no chart file changed in this work.
