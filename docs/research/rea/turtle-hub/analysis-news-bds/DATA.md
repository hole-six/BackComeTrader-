# DATA — what each view needs, and where BackComTrader gets it

Reference: Turtle hub tabs **Phân tích** (`phantichcoban.turtletrading.vn`), **News** (`news.turtletrading.vn`) and **Khác → BĐS** (`bds.turtletrading.vn`), observed 2026-12-02. Turtle is a third party. We never call any `*.turtletrading.vn` endpoint from our app, and we copy none of its data. Every row below names our own source.

How to read the "Source" column:

- **Browser (keyless)**: the endpoint answered `Access-Control-Allow-Origin: *` to our origin (`ev/cors-probe-public-sources.txt`), so the page can fetch it directly.
- **Server job**: the source is public and keyless but sends no CORS header, or it needs a User-Agent, scraping or a cache. It runs in `server/` (Node 24), using the existing minute-tick scheduler in `server/jobs.mjs`, and writes a static JSON under `/data/…`. The page reads only our JSON.
- **Paid / licensed feed**: no free source of acceptable quality and legality was found.
- **Out of scope**: the reference uses LLM-written text. Per the "no AI bloat" rule we do not rebuild these by default.

Turtle's own endpoint list, with shapes and refresh timings, is in `endpoints.json`. The ids in brackets refer to `LEDGER.md`.

## 1. Phân tích (analysis)

| View / panel | Data it needs | Reference refresh | Our source | Kind |
|---|---|---|---|---|
| **Index valuation table + chart** (HUB-analysis-news-bds-1…10) | Daily or monthly P/E history per index, with source name and URL. Keys: VN-Index, VN30, S&P 500, S&P 500 CAPE, Nasdaq 100, Nikkei 225, DAX (a proxy) | backend daily at 19:20 ICT; the client cache key rolls over at 12:45 UTC | **S&P 500 P/E and CAPE**: Shiller's public dataset (Yale "ie_data", monthly since 1871) and multpl's monthly tables (scraped server-side; the probe timed out, so it is not browser-usable). **Nikkei 225 PER**: Nikkei Indexes' public archive page (HTML, no CORS). **VN-Index / VN30 P/E**: VNDirect finfo ratios endpoint (the probe timed out from here; check it from the VPS) or HOSE/VCI statistics. **Nasdaq 100 / DAX**: no reliable free daily P/E series was found, so show them only with a data licence, or drop them. All statistics (window mean, σ, percentile, zone) are computed by **our** code from the series (formulas in LEDGER) | Server job (daily, after the VN close) → `/data/analysis/index-pe/<key>.json` + `summary.json`. Nasdaq 100 / DAX: paid feed or omit |
| **VN stock screener** (…-11…23) | Per stock: exchange, ICB industry, price, intrinsic value, margin of safety, market cap, P/E, P/B, P/S, EV/EBITDA, ROE, ROIC, ROA, net margin, dividend yield, years paying dividends, volume, D/E, 5-year revenue and profit CAGR, FCF > 0, moat class | stocks.json per load; prices.json every 90 s; bluechip tick every 15 s in VN hours | **Prices (daily)**: VNDirect finfo `v4/stock_prices` answered `ACAO *`, so it is usable from the browser for EOD. Use it via the server anyway (rate limits, ~1 500 symbols). **Fundamentals (statements, ratios)**: no keyless official API. Options: (a) a licensed VN data vendor (FiinGroup, VietstockFinance, SSI iBoard API for partners), or (b) server scraping of public financial statements, which is a ToS risk. **Intraday tick**: needs a broker or vendor feed (SSI FastConnect, DNSE, VPS), so it is a server relay. **Intrinsic value**: our DCF on our fundamentals (same 3-stage rule as US). **Moat**: AI text, out of scope (column shows "—") | Server job + **paid/licensed feed** for fundamentals and intraday. Browser for nothing VN-specific |
| **Watchlists** (…-24…28) | none (local) | — | `localStorage` key under our namespace (e.g. `bct.analysis.watchlists.v1`); CSV import/export in the browser | Client only |
| **Crypto fundamentals screener** (…-29…31) | Per project: symbol, name, category, price, market cap, 1-year revenue, TVL, P/E (= mcap ÷ annual revenue), real yield, moat | per load | **DefiLlama** `api.llama.fi/overview/fees` (fees/revenue per protocol) + `/protocols` (TVL, category): ACAO `*`. **CoinGecko** `/coins/markets` (price, mcap): ACAO `*`, keyless, rate-limited. Binance public for live price. P/E and yield computed by us | Browser (keyless); a server cache is advisable for rate limits |
| **US stock screener + stock page** (…-32…40) | Statements for 4 years (revenue, gross, operating, net income, cash, debt, equity, CFO, capex, buybacks), price, mcap, sector, then our DCF, ratios, CAGR | per load | **SEC EDGAR** `data.sec.gov/api/xbrl/companyfacts/CIK##########.json` (keyless; needs a descriptive User-Agent; no CORS), so a server job. **Prices**: no keyless CORS quote source (Yahoo and Stooq send no CORS header), so the server job uses an EOD source (Stooq CSV / Nasdaq) server-side. Moat: out of scope | Server job (weekly fundamentals, daily prices) |
| **Compare (≤5 symbols)** (…-41…44) | Same rows as the VN and crypto screeners | per load | Reuses our screener JSONs | Client only |
| **VN ticker page** (…-45…50) | 15 years of annual statements → 18 charts; DCF inputs; 5 years of OHLCV for the technical chart; ticker news; company profile | static build + live overlay | Statements: as the VN screener (**paid/licensed**). OHLCV: VNDirect finfo daily (server cache). News: our RSS aggregator filtered by ticker or company name. Profile text: our own short description (never copied) | Server job + paid feed |
| **Macro pages /macro/<slug>** (…-51…53) | Reference: LLM "verdict" JSON (regime, conviction, why, invalidation) per asset class + index P/E widget + news | LLM job daily/monthly | **Out of scope as AI text.** Rebuild as a **data panel**: FRED series (fed funds DFF, CPI CPIAUCSL, 10-year DGS10, DXY DTWEXBGS, WTI DCOILWTICO; keyless CSV, no CORS → server), World Bank (VN GDP growth, inflation; ACAO `*` → browser), alternative.me Fear & Greed (ACAO `*` → browser), Binance/Hyperliquid for BTC/ETH/gold-proxy prices. Index P/E widget reuses row 1. News from the aggregator | Browser + server job |
| **Global header search** (…-54) | Symbol, name and industry of VN stocks + crypto (+ slug) | lazy on focus | Our screener JSONs | Client only |

## 2. News

| View / panel | Data it needs | Reference refresh | Our source | Kind |
|---|---|---|---|---|
| **Feeds** (home sections, Tin nổi bật, Tin tức, Phân tích, Cộng đồng, Video, Repo, topics, search, pagination 50/page) (…-55, 57, 60…65) | Items: title, source name, URL, published/first-seen time, tier (news / analysis / community / video / repo), topic (geopolitics, markets, crypto, tech, VN business, VN policy, VN society, philosophy), "hot" flag | home: CDN 60 s (300 s at the edge, SWR 1 day); feeds 30 s | **RSS/Atom of reputable outlets**, fetched by a server job every 10 min (most feeds send no CORS header). Probed OK: VnExpress, CafeF, MarketWatch (Dow Jones, ACAO `*`), CoinDesk, Federal Reserve press. Add Reuters/AP via Google News RSS topic queries, Vietstock, NDH, Cointelegraph, The Block, SEC press releases, arXiv q-fin. **Video**: YouTube channel RSS (`/feeds/videos.xml?channel_id=`), server. **Repo**: GitHub search API (ACAO `*`, 10 req/min unauthenticated), so it is cached on the server. **Community**: Reddit `.rss` (server); X/Twitter needs a paid API (skip). Topic and tier come from a per-feed mapping plus keyword rules (no LLM). Titles stay in their original language (the reference machine-translates them; we do not). "Hot" = an item that appears in ≥ N sources within 6 h (deterministic clustering on normalised title tokens) | Server job → `/data/news/feed-<tier|topic>.json` (+ `index.json`) |
| **"Market focus today"** (…-56) | LLM 24-hour digest | 5–10 min cache | **Out of scope (AI).** Optional replacement: top 3 clusters by source count | Server job (deterministic) |
| **"N new items" pill** (…-58) | Count of items newer than the newest at load, under the same filters | poll 60 s | Client: re-fetch our feed JSON (it is small and CDN-cached) and count items with `ts > after`, or have the server write `latest.json {ts}` | Client + static JSON |
| **Search + autocomplete** (…-59) | Title/source text index | on input (≥ 2 chars, 180 ms) | Client-side search over the loaded feed JSON (last 7 days); a server `?q=` only if the corpus grows | Client |
| **Event calendar** (…-66…71) | Macro events (title, currency, time, actual/forecast/previous, high impact), US earnings (EPS forecast, last year, session, market cap), VN events (AGM, dividends for the VN30 basket) | 30 min; 90 s in a hot window | **Reuse BackComTrader's own econ calendar** (`assets/js/pages/tools-econcal.js` + its snapshot). Macro: Forex Factory weekly JSON `nfs.faireconomy.media/ff_calendar_thisweek.json` (keyless, no CORS → server). US earnings: `api.nasdaq.com/api/calendar/earnings` (no CORS, needs UA → server). VN events: VNDirect/HOSE corporate actions (server; licensing to be checked) | Server job (15 min; 90 s while a hot event is pending) |
| **Predictions** (…-72…74) | Markets with outcome probabilities, 24-hour change, volume, end date, probability history; Polymarket + Kalshi merged | CDN 120 s | **Polymarket Gamma API** `gamma-api.polymarket.com/events` + `clob.polymarket.com/prices-history` (ACAO `*`, browser OK). **Kalshi** public API answered 403 to a plain request from here, so it goes through the server with a proper UA, or is dropped. Merging, ranking and sparkline are done by us. Sports filtered by tag | Browser (Polymarket) + server (Kalshi) |
| **Reading picks ("Đề xuất đọc")** (…-75) | LLM picks matched to Turtle's wiki and blog | daily | **Out of scope (AI).** Optional: our own editor-curated list | — |
| **Article summary button** (…-76) | LLM summary of the source article | on click | **Out of scope** (AI + copyright) | — |

## 3. Khác → BĐS (real estate)

| View / panel | Data it needs | Reference refresh | Our source | Kind |
|---|---|---|---|---|
| **National choropleth** (…-77…81) | Province polygons (34 provinces after the 2025 merger, plus the Hoàng Sa and Trường Sa labels); per province and category (land, house, apartment): median asking price in million VND/m² and number of districts with data | static (monthly data) | **Geometry**: a public-domain or OSM-derived administrative boundary set (GADM is non-commercial only, so prefer OSM / HDX, which carry an attribution licence) simplified to SVG; must show Hoàng Sa and Trường Sa as Vietnamese territory. **Prices**: see the next row | Static build |
| **District price screener** (…-82…86) | Per district × category: latest asking price/m², CAGR %/yr and span in years, listing count, gross rental yield, valuation verdict (sale-price growth vs rent growth z-score) | monthly | **No public keyless API.** The reference aggregates listing portals (batdongsan.com.vn, nhatot). Scraping them conflicts with their terms. Options: (a) a licensed dataset (e.g. batdongsan market reports, CBRE/Savills/DKRA reports with permission), (b) the Ministry of Construction's quarterly market bulletins (official, coarse, province level only), (c) a GSO price index (province level). Verdict and yield need rent data, available only from listings, so only with a licence | **Paid / licensed feed** or official coarse data (static) |
| **Trend page** (…-87…89) | Per region: per district series of dates, average, min, max and listing count, by category; national series = median of districts per province | monthly | Same dataset as above, served as one static JSON per region (lazy) instead of one 490 KB inline blob | Static build from a licensed dataset |
| **Province profile** (…-90…91) | Province facts (location, climate, economy, infrastructure, population, hazards, investment view) + a district map with a per-province quantile scale | static | Facts: our own short, sourced write-ups (GSO statistics, official provincial portals); never copy Turtle's text. District geometry: OSM/HDX | Static (content work) |
| **District page** (…-92…94) | District series per category (portal median + second-portal median, dashed), summary table, district description | static | As above | Licensed dataset |

**Recommendation for BĐS:** keep it out of the first build, as DELTA.md ranked it ("Out of scope"). It cannot be rebuilt honestly without a licensed price dataset. The map, the screener and the trend chart are quick to build once a dataset exists, because all their formulas are captured in LEDGER.

## 4. Summary of external needs

| Need | Free + keyless + CORS (browser) | Free + keyless, server only | Needs a licence / paid feed |
|---|---|---|---|
| Crypto prices, mcap, protocol revenue, TVL | Binance, CoinGecko, DefiLlama | — | — |
| Fear & Greed | alternative.me | — | — |
| Macro series (US) | — | FRED CSV | — |
| Macro (VN / world) | World Bank API | GSO tables | — |
| S&P 500 P/E, CAPE | — | Shiller dataset, multpl | — |
| Nikkei PER | — | Nikkei Indexes archive page | — |
| VN-Index / VN30 P/E | — | VNDirect finfo ratios (to verify from the VPS) | vendor (Fiin, Vietstock) |
| Nasdaq 100, DAX P/E | — | — | index vendor licence |
| VN stock EOD prices | VNDirect finfo (ACAO `*`) | same | — |
| VN intraday ticks | — | — | broker/vendor feed (SSI, DNSE, VPS) |
| VN financial statements | — | (scraping: ToS risk) | vendor (Fiin, Vietstock) |
| US financial statements | — | SEC EDGAR companyfacts | — |
| US prices | — | Stooq CSV / Nasdaq | — |
| News | MarketWatch RSS (ACAO `*`), GitHub API | RSS/Atom of outlets, YouTube RSS, Reddit RSS, Google News RSS | X/Twitter API |
| Calendar | — | Forex Factory weekly JSON, Nasdaq earnings | VN corporate actions (verify licence) |
| Prediction markets | Polymarket Gamma + CLOB | Kalshi (403 to plain requests) | — |
| Real-estate asking prices / rents | — | MoC/GSO quarterly (coarse) | listing-portal data licence |
| Admin boundaries | — | OSM / HDX (attribution) | — |
