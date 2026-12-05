# Fear & Greed: which index Binance shows, and matching it (2026-12-05)

Owner request: show the "Fear & Greed" (chỉ số Sợ hãi/Tham lam) from Binance's app "Trading insight" mini program on
BackComTrader, with the same values Binance shows.

## 1. What Binance shows

- The link the owner shared (`app.binance.com/vi/mp/qr/…`, registerChannel `trading_insight`) only opens inside the Binance
  app: on the web it redirects to `binance.com/vi/download` (checked with Playwright, iPhone profile, no login).
- Binance's public web equivalent is the **"Fear & Greed Index" card on the coin price pages** (`binance.com/<lang>/price/bitcoin`,
  section "Crypto Market Sentiments" / "Chỉ số Sợ hãi và Tham lam"). It loads without login or a challenge.
  Screenshots: `binance-en-price-btc.png`, `binance-vi-price-btc.png` (value **2, Extreme Fear / Sợ hãi cực độ**, 2026-12-05 03:09–03:12 UTC).
- The card is fed by one request: `GET www.binance.com/bapi/growth/v1/public/promo/cmc/cryptocurrency/fear-and-greed/latest/v3`.
  Its body is a **CoinMarketCap Pro API `/v3/fear-and-greed/latest` response wrapped by Binance** (`data.body.data =
  { value: 2, update_time: "2026-12-05T02:53:10.018Z", value_classification: "Extreme fear" }`, `status.credit_count`, a CMC
  plan-credit notice). Recorded: `server/test/fixtures/sentiment/binance-latest.json`.
- `binance.com/<lang>/square/fear-and-greed-index` and `/square` answer with an AWS WAF "Let's confirm you are human" page
  to an automated browser: not used, not bypassed.

**Conclusion: Binance's Fear & Greed is CoinMarketCap's "CMC Crypto Fear and Greed Index".** Binance's own bapi proxy is
undocumented and spends Binance's CMC credits, so we do not call it; we use CMC's official API directly.

## 2. Source used: CoinMarketCap official API

| | URL | Notes |
|---|---|---|
| with a key (`CMC_API_KEY`, `server/cmc-setup.mjs`) | `https://pro-api.coinmarketcap.com/v3/fear-and-greed/latest`, `/historical?limit=500` | header `X-CMC_PRO_API_KEY`; free Basic plan 10 000 credits/month; 1 credit per request (historical: "no matter query size") |
| without a key (default) | `https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest`, `/historical` | CMC's documented **Keyless Public API** (same JSON envelope, shared per-IP rate pool): coinmarketcap.com/api/documentation/pro-api-reference/keyless-public-api.md |

- CMC docs: latest "Cache / Update frequency: Every 15 minutes"; observed `update_time` 02:53:10 → 03:08:10 → 03:23:10 UTC.
- Classification (CMC dialConfig, checked on a year of its labels): 0–19 Extreme fear, 20–39 Fear, 40–59 Neutral,
  60–79 Greed, 80–100 Extreme greed. (Binance's card colours its own 4-step legend but prints CMC's value.)
- The official `historical` series equals, day for day (399/399), the chart data on coinmarketcap.com's own index page.
- CMC page "historical values" (now / yesterday / last week / last month / yearly high / low) = our file's
  now / daily −1 / −7 / −30 days / extremes of the last 365 daily values (test `hub-sentiment.test.mjs`).

### Why not alternative.me (the source the page used before)

Different index, different numbers: over the 399 days both cover, the daily values were equal on 19 days only; mean
|difference| **7.7 points** (2026-12-04: CMC 3, alternative.me 6; 2026-11-30: CMC 10, alternative.me 19). It is now only a
labelled fallback ("Nguồn tạm thời: alternative.me — chỉ số khác") used if CoinMarketCap has never answered.

## 3. Pipeline

- Job `sentiment_fng` (`server/integrations/hub-sentiment.mjs`, registered in `server/integrations/hub-jobs.mjs`): polls
  latest 90 s after each expected CMC recompute (≤ 15 min apart), history every 6 h; SQLite `/var/lib/backcomtrader/sentiment.db`
  (daily + every distinct reading); writes `/data/sentiment/fear-greed.json` atomically. With a key ≈ 3 000 credits/month.
- Readers: the tool pages (`assets/js/pages/tools-feargreed.js`, VI/EN, in-app tool), the hub positioning grid + macro state
  (`hub-market.mjs`), Signal / Structure F&G cells and the Analysis crypto tile (browser, same file first), the macro outlook.
- Build snapshot: `node devtools/fear-greed-snapshot.mjs` → `src/data/tools/feargreed.json`.

## 4. Live match check

`NODE_PATH=<global node_modules> node devtools/verify-fear-greed.cjs` reads, at the same moment, Binance's card (and the
CMC payload behind it), CMC's API, our JSON and our rendered page, and saves screenshots + a JSON record in `live/`.

Note: Binance caches CMC's answer for ~10 min (payload `status.timestamp` 03:15:54 while CMC already had 03:23:10). Right
after a CMC recompute Binance can lag one reading behind CMC and us; the record shows both `update_time` values.

## 5. Result (live, after deploy of 7c2700d)

Record `live/2026-12-05T03-32-01.json`, screenshots `live/2026-12-05T03-32-01-binance.png` and
`live/2026-12-05T03-32-01-backcomtrader-390.png`, taken at the same moment (03:32:01 UTC = 10:32 Vietnam time):

| | value | label | CMC reading (update_time) |
|---|---|---|---|
| Binance, binance.com/vi/price/bitcoin card | **2** | Sợ hãi cực độ | 2026-12-05T03:23:10.019Z (Binance fetched it 03:25:54) |
| CoinMarketCap API (keyless, official) | **2** | Extreme fear | 2026-12-05T03:23:10.019Z |
| backcomtrader.vn /data/sentiment/fear-greed.json | **2** | xfear / Extreme fear | 2026-12-05T03:23:10.019Z |
| backcomtrader.vn /vi/tools/chi-so-so-hai-tham-lam (390 px) | **2** | Cực kỳ sợ hãi | "Cập nhật 10:23 · 05/12/2026 (giờ Việt Nam)" |

**Match: yes, the same CMC reading (identical update_time), same value.** Yesterday 3 / last week 9 / last month 32 /
1-year high 82 (2026-08-27) / low 3 (2026-12-04) are the values on CoinMarketCap's own index page. Binance's app mini
program itself cannot be opened outside the app; its web card is the reference here.
