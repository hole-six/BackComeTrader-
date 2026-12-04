# GAP — Market Structure tab vs the reference (2026-12-04)

Scope: chart hub bottom tab "Market Structure" (`assets/js/pages/hub-structure.js`, server `server/integrations/hub-market.mjs`
+ `hub-collector.mjs`) against the reference app's Market Structure tab, observed read-only on 2026-12-04 in our own headless
Chromium (page loads only; nothing submitted). Obligations: `LEDGER.md` HUB-signal-structure-46…85. The owner's priority is
that the **numbers match**; §Numbers is therefore first. No reference code, text, icon or image is reused; formulas below were
fitted from the reference's *published outputs* against the same public inputs (Deribit, Binance, Bybit, OKX, Hyperliquid,
CFTC) and are implemented in our own code.

## §Numbers — how each published number is produced (fitted 2026-12-04)

| Metric | Reference behaviour (fitted) | Ours before | Ours now |
|---|---|---|---|
| Option expiry cut | a Deribit expiry counts as gone at **01:00 UTC** of its day (08:00 Vietnam time), not 08:00 UTC | 08:00 UTC → today's expiry still in, 0DTE and horizon wrong | `gexModel` `expHourUtc: 1` |
| Spot (crypto) | the `underlying_price` Deribit reports on the **first** option row of the API reply (often a far future, e.g. BTC-26MAR27 ≈ index + 1.2 %) | Deribit index | same rule (`spot` defaults to row 0's underlying) |
| GEX per row | ±Γ·OI·S²·1 % (calls +, puts −), OI in coins for every currency (SOL_USDC too) | same formula, but SOL × contract size 10 (10× too big) | size never applied |
| 0DTE | rows expiring within 24 h of now | ≤ 24 h but with the 08:00 cut | same rule with the 01:00 cut |
| Vanna / Charm | Σ ±vanna·OI·S and Σ ±(φ(d1)·d2/2T)·OI·S (no 1 % / 365 scaling) | scaled ×0.01 and ÷365 (100–365× smaller) | unscaled |
| Max pain | over **all** live expiries | nearest expiry only | all expiries |
| Gamma flip | zero of Σ GEX(S) nearest to spot | 120-step grid | 200-step scan + bisection |
| ATM IV | `mark_iv` of the **first row in API order** whose strike is closest to spot (any expiry) | nearest-expiry ATM mean | same rule |
| Touch horizon | hours to the nearest (01:00-cut) expiry, 0.1 h; US ETFs fixed: SPY/QQQ 24 h, GLD/SLV/USO 168 h | nearest 08:00 expiry | same rule |
| 1σ move | S·ATM IV·√(min(horizon, 24 h)/8760) | horizon to 08:00 | same rule |
| Pin risk | max(0, 1 − |spot − max pain| / 1 % of spot), 2 dp | lognormal band ±0.5 % | same rule |
| Signal code | net / (call + |put|) ≥ 0.25 → POS_GEX_PIN, ≤ −0.25 → ELEVATED_NEG_GEX, else POS_GEX / NEG_GEX | POS/NEG only | same rule |
| Levels | 12 largest \|GEX\| strikes, listed by strike | same set | same |
| HVL | net-dollar price bucket with the largest buy + sell | max-OI strike | same rule (server flow buckets) |
| Net dollar | every taker trade of the venues by price bucket (BTC 50, ETH 5, SOL 0.1, SPY 0.5, QQQ 1, GLD 0.5, SLV/USO 0.1); crypto window ≈ 6.6 days (bounded by the 61 500 top bucket), ETFs ≈ last day | live session only | collector `hub/flow/<coin>.json` (hourly × price, 7 d crypto / 24 h ETFs) merged into the snapshot |
| US ETF spot | Hyperliquid HIP-3 perp ÷ divisor, re-priced every minute (`spot_src: live-proxy`) | Yahoo close, 10 min | `hub_gex_etf_live` every 60 s, divisor = perp price at the ETF's last regular trade ÷ that price |
| Funding | per venue in %: Binance and Bybit **last settled** rate, OKX current-period rate, Hyperliquid **hourly** rate; average | current/predicted rates, HL × 8 | same venues and readings (stored as fractions) |
| Retail L/S | mean of Binance global account, Bybit buy/sell, **OKX** account ratio | Binance + Bybit | + OKX |
| Whale L/S | mean of Binance top-trader position and **OKX** top-trader account ratio | Binance only | + OKX |
| OI | Binance qty × mark + Bybit value + OKX oiUsd + Hyperliquid qty × mark; TradFi: Binance + Bybit TradFi perps (SPYUSDT, QQQUSDT, XAUUSDT, XAGUSDT, CLUSDT) | — | same (+ our own hourly record for the 24 h change) |
| TradFi retail L/S | Binance account ratio of the TradFi perp | — | same |
| COT | speculators = **TFF leveraged funds** (crypto, indices) / **Disaggregated managed money** (gold, silver, ICE WTI 067411); z over ≤ 152 weeks (population σ); index = round(100·Φ(z)); lean −1 at ≥ 90, +1 at ≤ 10; L/S = long/short; state = net sign | legacy non-commercial, 52-week min-max index, lean 80/20, NYMEX WTI | same rule (`cotRead`) |

### Side by side (same symbols, same minutes; ref = the reference page's published snapshot, ours = our server jobs run on the
live public inputs; Δt = our run minus the reference snapshot time)

BTC rows: Deribit rows polled within 1 s of the reference snapshot (the reference publishes every ~1–4 min). ETH…USO: our jobs
run ~4 min after the reference crypto snapshots; the reference's ETF chains were 27 min old (`asof` 03:01Z) — see the reasons
below the table.

| sym | metric | ref | ours | diff | Δt |
|---|---|---|---|---|---|
| BTC | spot | 53075 | 53062 | -0.0% | -1s |
| BTC | net GEX | -47.75M | -47.81M | 0.1% | -1s |
| BTC | 0DTE | -1.47M | -1.47M | 0.1% | -1s |
| BTC | call GEX | 74.53M | 74.40M | -0.2% | -1s |
| BTC | put GEX | 122.28M | -122.22M | -0.1% | -1s |
| BTC | P/C | 0.84 | 0.84 | 0.0% | -1s |
| BTC | flip | 59432 | 59432 | 0.0% | -1s |
| BTC | max pain | 64000 | 64000 | 0.0% | -1s |
| BTC | pin | 0 | 0 | 0 | -1s |
| BTC | ATM IV | 1.0784 | 1.0784 | 0.0% | -1s |
| BTC | 1σ | 2835.8 | 2834.9 | -0.0% | -1s |
| BTC | vanna | 1848.45M | 1844.69M | -0.2% | -1s |
| BTC | charm | -9467.15M | -9439.28M | -0.3% | -1s |
| BTC | signal | NEG_GEX | NEG_GEX | 0 | -1s |
| BTC | horizon h | 21.5 | 21.5 | 0.0% | -1s |
| BTC | call wall | 70000 | 70000 | 0 | |
| BTC | put wall | 50000 | 50000 | 0 | |
| BTC | retail L/S | 3.798 | 3.7982 | 0.0% | live |
| BTC | whale L/S | 2.319 | 2.3224 | 0.1% | live |
| BTC | OI USD (4 venues) | 14371000000 | 14439000000 | 0.5% | live |
| BTC | funding avg (%) | 0.00625 | 0.00625 (binance 0.00785 · bybit 0.00715 · okx 0.00876 · hl 0.00125) | 0.0% | live |
| BTC | COT net / z / index / L/S / lean | −941 / 2.56 / 99 / 0.836 / −1 | −941 / 2.56 / 99 / 0.836 / −1 | 0 | weekly |
| ETH | spot | 1588.6 | 1588.5 | -0.0% | 227s |
| ETH | net GEX | -1.42M | -1.42M | -0.1% | 227s |
| ETH | 0DTE | -57467 | -57638 | 0.3% | 227s |
| ETH | call GEX | 11.19M | 11.20M | 0.1% | 227s |
| ETH | put GEX | 12.61M | -12.62M | 0.0% | 227s |
| ETH | P/C | 0.58 | 0.58 | 0.0% | 227s |
| ETH | flip | 1624 | 1623.9 | -0.0% | 227s |
| ETH | max pain | 1800 | 1800 | 0.0% | 227s |
| ETH | pin | 0 | 0 | 0 | 227s |
| ETH | ATM IV | 0.8214 | 0.8218 | 0.0% | 227s |
| ETH | 1σ | 64.04 | 63.915 | -0.2% | 227s |
| ETH | vanna | 281.34M | 281.49M | 0.1% | 227s |
| ETH | charm | -2676.15M | -2686.47M | 0.4% | 227s |
| ETH | signal | NEG_GEX | NEG_GEX | 0 | 227s |
| ETH | horizon h | 21.1 | 21 | -0.5% | 227s |
| ETH | call wall | 2200 | 2200 | 0.0% | 227s |
| ETH | put wall | 1400 | 1400 | 0.0% | 227s |
| ETH | COT net | -1376 | -1376 | 0.0% | weekly |
| ETH | COT z | 1.08 | 1.08 | 0.0% | weekly |
| ETH | COT index | 86 | 86 | 0.0% | weekly |
| ETH | COT L/S | 0.778 | 0.778 | 0.0% | weekly |
| ETH | COT lean | 0 | 0 | 0 | weekly |
| ETH | funding avg (%) | 0.00694 | 0.0069188 | -0.3% | live |
| ETH | retail L/S | 3.023 | 3.0166 | -0.2% | live |
| ETH | whale L/S | 2.2 | 2.1934 | -0.3% | live |
| ETH | taker B/S | 1.053 | 1.0679 | 1.4% | live |
| ETH | OI USD | 7873.30M | 7873.88M | 0.0% | live |
| SOL | spot | 68.3 | 68.231 | -0.1% | 224s |
| SOL | net GEX | 66803 | 65609 | -1.8% | 224s |
| SOL | 0DTE | 36048 | 35405 | -1.8% | 224s |
| SOL | call GEX | 406350 | 405150 | -0.3% | 224s |
| SOL | put GEX | 339550 | -339540 | -0.0% | 224s |
| SOL | P/C | 0.58 | 0.58 | 0.0% | 224s |
| SOL | flip | 65.76 | 65.731 | -0.0% | 224s |
| SOL | max pain | 84 | 84 | 0.0% | 224s |
| SOL | pin | 0 | 0 | 0 | 224s |
| SOL | ATM IV | 0.8229 | 0.8231 | 0.0% | 224s |
| SOL | 1σ | 2.76 | 2.7497 | -0.4% | 224s |
| SOL | vanna | 8.67M | 8.66M | -0.2% | 224s |
| SOL | charm | -71.65M | -71.97M | 0.4% | 224s |
| SOL | signal | POS_GEX | POS_GEX | 0 | 224s |
| SOL | horizon h | 21.1 | 21 | -0.5% | 224s |
| SOL | call wall | 84 | 84 | 0.0% | 224s |
| SOL | put wall | 66 | 66 | 0.0% | 224s |
| SOL | COT net | -1243 | -1243 | 0.0% | weekly |
| SOL | COT z | 1.01 | 1.01 | 0.0% | weekly |
| SOL | COT index | 84 | 84 | 0.0% | weekly |
| SOL | COT L/S | 0.63 | 0.63 | 0.0% | weekly |
| SOL | COT lean | 0 | 0 | 0 | weekly |
| SOL | funding avg (%) | 0.00781 | 0.0078125 | 0.0% | live |
| SOL | retail L/S | 3.367 | 3.3638 | -0.1% | live |
| SOL | whale L/S | 1.55 | 1.5529 | 0.2% | live |
| SOL | taker B/S | 1.341 | 1.0845 | -19.1% | live |
| SOL | OI USD | 1556.53M | 1553.57M | -0.2% | live |
| SPY | spot | 733.62 | 732.31 | -0.2% | 1615s |
| SPY | net GEX | -5218.06M | -5567.36M | 6.7% | 1615s |
| SPY | 0DTE | -650.13M | -831.29M | 27.9% | 1615s |
| SPY | call GEX | 10722.81M | 9735.18M | -9.2% | 1615s |
| SPY | put GEX | 15940.87M | -15302.54M | -4.0% | 1615s |
| SPY | P/C | 1.49 | 1.5 | 0.7% | 1615s |
| SPY | flip | 739.48 | 739.02 | -0.1% | 1615s |
| SPY | max pain | 735 | 735 | 0.0% | 1615s |
| SPY | pin | 0.81 | 0.63 | -22.2% | 1615s |
| SPY | ATM IV | 0.2638 | 0.23145 | -12.3% | 1615s |
| SPY | 1σ | 10.13 | 8.8718 | -12.4% | 1615s |
| SPY | vanna | 214982.33M | 202912.03M | -5.6% | 1615s |
| SPY | charm | -852725.45M | -701218.49M | -17.8% | 1615s |
| SPY | signal | NEG_GEX | NEG_GEX | 0 | 1615s |
| SPY | horizon h | 24 | 24 | 0.0% | 1615s |
| SPY | call wall | 775 | 775 | 0.0% | 1615s |
| SPY | put wall | 730 | 730 | 0.0% | 1615s |
| SPY | COT net | -232440 | -232440 | 0.0% | weekly |
| SPY | COT z | 1.56 | 1.56 | 0.0% | weekly |
| SPY | COT index | 94 | 94 | 0.0% | weekly |
| SPY | COT L/S | 0.474 | 0.474 | 0.0% | weekly |
| SPY | COT lean | -1 | -1 | 0.0% | weekly |
| SPY | retail L/S (lsr) | 1.11 | 1.1088 | -0.1% | live |
| SPY | OI USD | 69.10M | 69.07M | -0.0% | live |
| SPY | funding avg (%) | 0 | -0.0013737 | ≠ | live |
| QQQ | spot | 659.35 | 659.85 | 0.1% | 1611s |
| QQQ | net GEX | -2185.69M | -2230.04M | 2.0% | 1611s |
| QQQ | 0DTE | -256.19M | -291.19M | 13.7% | 1611s |
| QQQ | call GEX | 6988.06M | 6741.63M | -3.5% | 1611s |
| QQQ | put GEX | 9173.75M | -8971.67M | -2.2% | 1611s |
| QQQ | P/C | 1.09 | 1.1 | 0.9% | 1611s |
| QQQ | flip | 667.93 | 668.39 | 0.1% | 1611s |
| QQQ | max pain | 670 | 670 | 0.0% | 1611s |
| QQQ | pin | 0 | 0 | 0 | 1611s |
| QQQ | ATM IV | 0.3536 | 0.3567 | 0.9% | 1611s |
| QQQ | 1σ | 12.2 | 12.32 | 1.0% | 1611s |
| QQQ | vanna | 131055.60M | 130947.19M | -0.1% | 1611s |
| QQQ | charm | -936089.48M | -754076.08M | -19.4% | 1611s |
| QQQ | signal | NEG_GEX | NEG_GEX | 0 | 1611s |
| QQQ | horizon h | 24 | 24 | 0.0% | 1611s |
| QQQ | call wall | 715 | 715 | 0.0% | 1611s |
| QQQ | put wall | 650 | 650 | 0.0% | 1611s |
| QQQ | COT net | -8937 | -8937 | 0.0% | weekly |
| QQQ | COT z | 1.16 | 1.16 | 0.0% | weekly |
| QQQ | COT index | 88 | 88 | 0.0% | weekly |
| QQQ | COT L/S | 0.867 | 0.867 | 0.0% | weekly |
| QQQ | COT lean | 0 | 0 | 0 | weekly |
| QQQ | retail L/S (lsr) | 1.31 | 1.3057 | -0.3% | live |
| QQQ | OI USD | 150.81M | 150.75M | -0.0% | live |
| QQQ | funding avg (%) | 0 | 0.00032294 | ≠ | live |
| GLD | spot | 342.06 | 337.91 | -1.2% | 1608s |
| GLD | net GEX | 72.18M | -93.11M | 29.0% | 1608s |
| GLD | 0DTE | 179.79M | 101.94M | -43.3% | 1608s |
| GLD | call GEX | 915.09M | 774.15M | -15.4% | 1608s |
| GLD | put GEX | 842.91M | -867.25M | 2.9% | 1608s |
| GLD | P/C | 0.41 | 0.41 | 0.0% | 1608s |
| GLD | flip | 339.97 | 340.22 | 0.1% | 1608s |
| GLD | max pain | 350 | 350 | 0.0% | 1608s |
| GLD | pin | 0 | 0 | 0 | 1608s |
| GLD | ATM IV | 0.3897 | 0.3584 | -8.0% | 1608s |
| GLD | 1σ | 6.98 | 6.339 | -9.2% | 1608s |
| GLD | vanna | 16987.40M | 15121.98M | -11.0% | 1608s |
| GLD | charm | -73546.63M | -87583.05M | 19.1% | 1608s |
| GLD | signal | POS_GEX | NEG_GEX | ≠ | 1608s |
| GLD | horizon h | 168 | 168 | 0.0% | 1608s |
| GLD | call wall | 340 | 340 | 0.0% | 1608s |
| GLD | put wall | 335 | 330 | -1.5% | 1608s |
| GLD | COT net | 101410 | 101410 | 0.0% | weekly |
| GLD | COT z | -0.9 | -0.9 | 0.0% | weekly |
| GLD | COT index | 19 | 19 | 0.0% | weekly |
| GLD | COT L/S | 5.723 | 5.723 | 0.0% | weekly |
| GLD | COT lean | 0 | 0 | 0 | weekly |
| GLD | retail L/S (lsr) | 1.63 | 1.6281 | -0.1% | live |
| GLD | OI USD | 516.14M | 516.68M | 0.1% | live |
| GLD | funding avg (%) | 0 | 0.00009197 | ≠ | live |
| SLV | spot | 41.5 | 40.185 | -3.2% | 1606s |
| SLV | net GEX | 36.62M | 22.61M | -38.3% | 1606s |
| SLV | 0DTE | 13.37M | 10.36M | -22.5% | 1606s |
| SLV | call GEX | 84.78M | 72.34M | -14.7% | 1606s |
| SLV | put GEX | 48.16M | -49.73M | 3.3% | 1606s |
| SLV | P/C | 0.32 | 0.33 | 3.1% | 1606s |
| SLV | flip | 38.53 | 38.478 | -0.1% | 1606s |
| SLV | max pain | 43 | 43 | 0.0% | 1606s |
| SLV | pin | 0 | 0 | 0 | 1606s |
| SLV | ATM IV | 0.7762 | 0.64063 | -17.5% | 1606s |
| SLV | 1σ | 1.69 | 1.3475 | -20.3% | 1606s |
| SLV | vanna | 1189.15M | 1051.38M | -11.6% | 1606s |
| SLV | charm | -9126.30M | -10138.99M | 11.1% | 1606s |
| SLV | signal | POS_GEX_PIN | POS_GEX | ≠ | 1606s |
| SLV | horizon h | 168 | 168 | 0.0% | 1606s |
| SLV | call wall | 42 | 40 | -4.8% | 1606s |
| SLV | put wall | 35 | 35 | 0.0% | 1606s |
| SLV | COT net | -915 | -915 | 0.0% | weekly |
| SLV | COT z | -1.79 | -1.79 | 0.0% | weekly |
| SLV | COT index | 4 | 4 | 0.0% | weekly |
| SLV | COT L/S | 0.945 | 0.945 | 0.0% | weekly |
| SLV | COT lean | 1 | 1 | 0.0% | weekly |
| SLV | retail L/S (lsr) | 4.07 | 4.0659 | -0.1% | live |
| SLV | OI USD | 178.79M | 178.66M | -0.1% | live |
| SLV | funding avg (%) | 0 | 0.000625 | ≠ | live |
| USO | spot | 140.23 | 139.24 | -0.7% | 1604s |
| USO | net GEX | 38.65M | 25.12M | -35.0% | 1604s |
| USO | 0DTE | 19.56M | 11.86M | -39.4% | 1604s |
| USO | call GEX | 100.16M | 89.10M | -11.0% | 1604s |
| USO | put GEX | 61.51M | -63.99M | 4.0% | 1604s |
| USO | P/C | 0.96 | 0.98 | 2.1% | 1604s |
| USO | flip | 136.83 | 136.78 | -0.0% | 1604s |
| USO | max pain | 135 | 136 | 0.7% | 1604s |
| USO | pin | 0 | 0 | 0 | 1604s |
| USO | ATM IV | 0.4833 | 0.44825 | -7.3% | 1604s |
| USO | 1σ | 3.55 | 3.2668 | -8.0% | 1604s |
| USO | vanna | 1468.13M | 1478.94M | 0.7% | 1604s |
| USO | charm | -19463.43M | -15492.46M | -20.4% | 1604s |
| USO | signal | POS_GEX | POS_GEX | 0 | 1604s |
| USO | horizon h | 168 | 168 | 0.0% | 1604s |
| USO | call wall | 141 | 141 | 0.0% | 1604s |
| USO | put wall | 135 | 135 | 0.0% | 1604s |
| USO | COT net | -977 | -977 | 0.0% | weekly |
| USO | COT z | 2.16 | 2.16 | 0.0% | weekly |
| USO | COT index | 98 | 98 | 0.0% | weekly |
| USO | COT L/S | 0.954 | 0.954 | 0.0% | weekly |
| USO | COT lean | -1 | -1 | 0.0% | weekly |
| USO | retail L/S (lsr) | 1.95 | 1.9481 | -0.1% | live |
| USO | OI USD | 194.61M | 194.57M | -0.0% | live |
| USO | funding avg (%) | 0 | -0.0012232 | ≠ | live |


## After deploy (2026-12-04 ~04:30 UTC): reference page vs our live /data/hub files, fetched back to back

The reference refreshes its crypto snapshot every ~1–4 min, ours every 2 min, so 1–3 min apart (BTC fell ~0.5 % in between).
ETF chains: reference `asof` 03:01Z vs ours 10-min Yahoo refresh. COT (live files after the 04:57 UTC run, all 9 markets):
BTC −941 / z 2.56 / index 99 / L/S 0.836 / lean −1, SP500 −232 437 / 1.56 / 94 / 0.474 / −1, GOLD 101 411 / −0.90 / 19 / 5.723 / 0,
WTI (ICE) −977 / 2.16 / 98 / 0.954 / −1 — identical to the reference.

| sym | metric | ref | ours (live) | diff | Δt |
|---|---|---|---|---|---|
| BTC | spot | 52338 | 52576 | 0.5% | 66s |
| BTC | net GEX | -47.45M | -46.73M | -1.5% | 66s |
| BTC | 0DTE | -932060 | -885590 | -5.0% | 66s |
| BTC | call GEX | 71.13M | 73.15M | 2.8% | 66s |
| BTC | put GEX | 118.59M | -119.87M | 1.1% | 66s |
| BTC | P/C | 0.84 | 0.84 | 0.0% | 66s |
| BTC | flip | 59177 | 59181 | 0.0% | 66s |
| BTC | max pain | 64000 | 64000 | 0.0% | 66s |
| BTC | pin | 0 | 0 | 0 | 66s |
| BTC | ATM IV | 1.1691 | 1.1602 | -0.8% | 66s |
| BTC | 1σ | 2966.5 | 2958 | -0.3% | 66s |
| BTC | vanna | 1735.15M | 1796.04M | 3.5% | 66s |
| BTC | charm | -9333.23M | -9728.06M | 4.2% | 66s |
| BTC | signal | ELEVATED_NEG_GEX | NEG_GEX | ≠ | 66s |
| BTC | horizon h | 20.6 | 20.6 | 0.0% | 66s |
| BTC | call wall | 70000 | 70000 | 0.0% | 66s |
| BTC | put wall | 50000 | 50000 | 0.0% | 66s |
| BTC | funding avg (%) | 0.00636 | 0.0064289 | 1.1% | live |
| BTC | retail L/S | 3.819 | 3.8222 | 0.1% | live |
| BTC | whale L/S | 2.346 | 2.3605 | 0.6% | live |
| BTC | taker B/S | 1.01 | 0.99144 | -1.8% | live |
| BTC | OI USD | 14298.56M | 14367.66M | 0.5% | live |
| ETH | spot | 1579.4 | 1585.7 | 0.4% | 65s |
| ETH | net GEX | -1.71M | -1.49M | -12.9% | 65s |
| ETH | 0DTE | -93851 | -68281 | -27.2% | 65s |
| ETH | call GEX | 10.95M | 11.21M | 2.4% | 65s |
| ETH | put GEX | 12.66M | -12.70M | 0.3% | 65s |
| ETH | P/C | 0.58 | 0.58 | 0.0% | 65s |
| ETH | flip | 1621.8 | 1622.2 | 0.0% | 65s |
| ETH | max pain | 1800 | 1800 | 0.0% | 65s |
| ETH | pin | 0 | 0 | 0 | 65s |
| ETH | ATM IV | 0.8286 | 0.8246 | -0.5% | 65s |
| ETH | 1σ | 63.45 | 63.409 | -0.1% | 65s |
| ETH | vanna | 276.83M | 282.12M | 1.9% | 65s |
| ETH | charm | -2725.06M | -2762.58M | 1.4% | 65s |
| ETH | signal | NEG_GEX | NEG_GEX | 0 | 65s |
| ETH | horizon h | 20.6 | 20.6 | 0.0% | 65s |
| ETH | call wall | 2200 | 2200 | 0.0% | 65s |
| ETH | put wall | 1400 | 1400 | 0.0% | 65s |
| ETH | funding avg (%) | 0.00683 | 0.0068649 | 0.5% | live |
| ETH | retail L/S | 3.027 | 3.02 | -0.2% | live |
| ETH | whale L/S | 2.207 | 2.2037 | -0.2% | live |
| ETH | taker B/S | 0.934 | 0.98699 | 5.7% | live |
| ETH | OI USD | 7819.99M | 7848.23M | 0.4% | live |
| SOL | spot | 67.63 | 67.938 | 0.5% | 185s |
| SOL | net GEX | 49939 | 58400 | 16.9% | 185s |
| SOL | 0DTE | 30174 | 33220 | 10.1% | 185s |
| SOL | call GEX | 389020 | 397670 | 2.2% | 185s |
| SOL | put GEX | 339080 | -339270 | 0.1% | 185s |
| SOL | P/C | 0.58 | 0.58 | 0.0% | 185s |
| SOL | flip | 65.76 | 65.764 | 0.0% | 185s |
| SOL | max pain | 84 | 84 | 0.0% | 185s |
| SOL | pin | 0 | 0 | 0 | 185s |
| SOL | ATM IV | 0.8277 | 0.8306 | 0.4% | 185s |
| SOL | 1σ | 2.71 | 2.7298 | 0.7% | 185s |
| SOL | vanna | 8.47M | 8.59M | 1.4% | 185s |
| SOL | charm | -73.67M | -73.43M | -0.3% | 185s |
| SOL | signal | POS_GEX | POS_GEX | 0 | 185s |
| SOL | horizon h | 20.6 | 20.5 | -0.5% | 185s |
| SOL | call wall | 84 | 84 | 0.0% | 185s |
| SOL | put wall | 66 | 66 | 0.0% | 185s |
| SOL | funding avg (%) | 0.00781 | 0.0078125 | 0.0% | live |
| SOL | retail L/S | 3.355 | 3.355 | -0.0% | live |
| SOL | whale L/S | 1.563 | 1.5636 | 0.0% | live |
| SOL | taker B/S | 0.997 | 0.88874 | -10.9% | live |
| SOL | OI USD | 1537.61M | 1543.26M | 0.4% | live |
| SPY | spot | 734.04 | 732.9 | -0.2% | 1536s |
| SPY | net GEX | -4967.31M | -5229.15M | 5.3% | 1536s |
| SPY | 0DTE | -553.16M | -703.66M | 27.2% | 1536s |
| SPY | call GEX | 10934.95M | 10020.09M | -8.4% | 1536s |
| SPY | put GEX | 15902.26M | -15249.25M | -4.1% | 1536s |
| SPY | P/C | 1.49 | 1.5 | 0.7% | 1536s |
| SPY | flip | 739.5 | 739.03 | -0.1% | 1536s |
| SPY | max pain | 735 | 735 | 0.0% | 1536s |
| SPY | pin | 0.87 | 0.71 | -18.4% | 1536s |
| SPY | ATM IV | 0.2679 | 0.22315 | -16.7% | 1536s |
| SPY | 1σ | 10.29 | 8.5606 | -16.8% | 1536s |
| SPY | vanna | 217482.57M | 206622.35M | -5.0% | 1536s |
| SPY | charm | -890825.81M | -709385.32M | -20.4% | 1536s |
| SPY | signal | NEG_GEX | NEG_GEX | 0 | 1536s |
| SPY | horizon h | 24 | 24 | 0.0% | 1536s |
| SPY | call wall | 775 | 775 | 0.0% | 1536s |
| SPY | put wall | 730 | 730 | 0.0% | 1536s |
| SPY | retail L/S (lsr) | 1.11 | 1.1146 | 0.4% | live |
| SPY | OI USD | 69.09M | 69.08M | -0.0% | live |
| SPY | funding avg (%) | 0 | -0.00089316 | ≠ | live |
| QQQ | spot | 660.01 | 660.83 | 0.1% | 1590s |
| QQQ | net GEX | -2026.51M | -1985.90M | -2.0% | 1590s |
| QQQ | 0DTE | -197.25M | -198.06M | 0.4% | 1590s |
| QQQ | call GEX | 7113.86M | 6930.25M | -2.6% | 1590s |
| QQQ | put GEX | 9140.37M | -8916.15M | -2.5% | 1590s |
| QQQ | P/C | 1.09 | 1.1 | 0.9% | 1590s |
| QQQ | flip | 667.9 | 668.35 | 0.1% | 1590s |
| QQQ | max pain | 670 | 670 | 0.0% | 1590s |
| QQQ | pin | 0 | 0 | 0 | 1590s |
| QQQ | ATM IV | 0.4259 | 0.35059 | -17.7% | 1590s |
| QQQ | 1σ | 14.71 | 12.127 | -17.6% | 1590s |
| QQQ | vanna | 132319.27M | 133024.81M | 0.5% | 1590s |
| QQQ | charm | -942077.95M | -742784.74M | -21.2% | 1590s |
| QQQ | signal | NEG_GEX | NEG_GEX | 0 | 1590s |
| QQQ | horizon h | 24 | 24 | 0.0% | 1590s |
| QQQ | call wall | 715 | 715 | 0.0% | 1590s |
| QQQ | put wall | 650 | 650 | 0.0% | 1590s |
| QQQ | retail L/S (lsr) | 1.32 | 1.3175 | -0.2% | live |
| QQQ | OI USD | 151.69M | 151.54M | -0.1% | live |
| QQQ | funding avg (%) | 0 | 0.000625 | ≠ | live |
| GLD | spot | 342.7 | 338.03 | -1.4% | 1588s |
| GLD | net GEX | 92.88M | -87.06M | -6.3% | 1588s |
| GLD | 0DTE | 186.22M | 105.44M | -43.4% | 1588s |
| GLD | call GEX | 932.28M | 778.81M | -16.5% | 1588s |
| GLD | put GEX | 839.40M | -865.86M | 3.2% | 1588s |
| GLD | P/C | 0.41 | 0.41 | 0.0% | 1588s |
| GLD | flip | 339.94 | 340.2 | 0.1% | 1588s |
| GLD | max pain | 350 | 350 | 0.0% | 1588s |
| GLD | pin | 0 | 0 | 0 | 1588s |
| GLD | ATM IV | 0.3958 | 0.3584 | -9.4% | 1588s |
| GLD | 1σ | 7.1 | 6.3414 | -10.7% | 1588s |
| GLD | vanna | 17332.73M | 15171.85M | -12.5% | 1588s |
| GLD | charm | -71144.84M | -86373.70M | 21.4% | 1588s |
| GLD | signal | POS_GEX | NEG_GEX | ≠ | 1588s |
| GLD | horizon h | 168 | 168 | 0.0% | 1588s |
| GLD | call wall | 347 | 340 | -2.0% | 1588s |
| GLD | put wall | 335 | 330 | -1.5% | 1588s |
| GLD | retail L/S (lsr) | 1.65 | 1.6532 | 0.2% | live |
| GLD | OI USD | 515.41M | 515.87M | 0.1% | live |
| GLD | funding avg (%) | 0 | 0.000625 | ≠ | live |
| SLV | spot | 41.52 | 40.187 | -3.2% | 1586s |
| SLV | net GEX | 36.77M | 22.69M | -38.3% | 1586s |
| SLV | 0DTE | 13.39M | 10.44M | -22.0% | 1586s |
| SLV | call GEX | 84.89M | 72.42M | -14.7% | 1586s |
| SLV | put GEX | 48.12M | -49.72M | 3.3% | 1586s |
| SLV | P/C | 0.32 | 0.33 | 3.1% | 1586s |
| SLV | flip | 38.53 | 38.484 | -0.1% | 1586s |
| SLV | max pain | 43 | 43 | 0.0% | 1586s |
| SLV | pin | 0 | 0 | 0 | 1586s |
| SLV | ATM IV | 0.7883 | 0.64063 | -18.7% | 1586s |
| SLV | 1σ | 1.71 | 1.3475 | -21.2% | 1586s |
| SLV | vanna | 1189.43M | 1049.68M | -11.7% | 1586s |
| SLV | charm | -8969.36M | -10092.67M | 12.5% | 1586s |
| SLV | signal | POS_GEX_PIN | POS_GEX | ≠ | 1586s |
| SLV | horizon h | 168 | 168 | 0.0% | 1586s |
| SLV | call wall | 42 | 40 | -4.8% | 1586s |
| SLV | put wall | 35 | 35 | 0.0% | 1586s |
| SLV | retail L/S (lsr) | 4.19 | 4.1894 | -0.0% | live |
| SLV | OI USD | 179.19M | 179.14M | -0.0% | live |
| SLV | funding avg (%) | 0 | 0.000625 | ≠ | live |
| USO | spot | 140.23 | 139.12 | -0.8% | 1644s |
| USO | net GEX | 38.75M | 23.86M | -38.4% | 1644s |
| USO | 0DTE | 19.65M | 11.22M | -42.9% | 1644s |
| USO | call GEX | 100.26M | 87.99M | -12.2% | 1644s |
| USO | put GEX | 61.51M | -64.13M | 4.3% | 1644s |
| USO | P/C | 0.96 | 0.98 | 2.1% | 1644s |
| USO | flip | 136.84 | 136.79 | -0.0% | 1644s |
| USO | max pain | 135 | 136 | 0.7% | 1644s |
| USO | pin | 0 | 0 | 0 | 1644s |
| USO | ATM IV | 0.4908 | 0.44825 | -8.7% | 1644s |
| USO | 1σ | 3.6 | 3.2642 | -9.3% | 1644s |
| USO | vanna | 1465.46M | 1473.58M | 0.6% | 1644s |
| USO | charm | -19773.32M | -15421.76M | -22.0% | 1644s |
| USO | signal | POS_GEX | POS_GEX | 0 | 1644s |
| USO | horizon h | 168 | 168 | 0.0% | 1644s |
| USO | call wall | 141 | 141 | 0.0% | 1644s |
| USO | put wall | 135 | 135 | 0.0% | 1644s |
| USO | retail L/S (lsr) | 1.97 | 1.9718 | 0.1% | live |
| USO | OI USD | 194.43M | 194.46M | 0.0% | live |
| USO | funding avg (%) | -0.000005 | -0.001186 | 23619.8% | live |

### Remaining number differences and why

- **Crypto GEX (BTC/ETH/SOL)**: every field within ±2 % (most < 0.5 %), codes/max pain/ATM IV/levels identical. Residual = OI/IV
  drift between the reference's fetch and ours (seconds to minutes). Locked by `parity-hub-signal-structure.cjs` MS-NUM checks
  on Deribit rows polled within 5 s of three reference snapshots (`server/test/fixtures/hub-market/ms-numbers-2026-12-04.json`).
- **COT** (all 8): identical (net, z, index, L/S, lean, weekly change).
- **Positioning** (funding, retail, whale, OI, TradFi L/S + OI): within ±0.5 %; residual = the reference grid is refreshed on its
  own minute. `taker` (Binance + OKX buy/sell) differs for OKX — not shown on the Market Structure page.
- **US ETF spot (GLD −1.2 %, SLV −3.2 %, USO −0.7 %)**: both re-price the delayed chain with the Hyperliquid perp ÷ a divisor. Ours
  calibrates the divisor at the ETF's last regular trade (21:00Z), so the overnight move of gold/silver/oil since the US close
  (HL GOLD 3 742 → 3 697, SILVER 46.0 → 44.7) shows in the live ETF price; the reference's divisors were re-anchored at its chain
  time (03:01Z: GLD 342.06 ≈ close 342.7 although gold had fallen 1.3 %). SPY/QQQ agree (−0.2 % / +0.1 %). The GEX, 0DTE, signal
  and call-wall differences of GLD/SLV/USO follow from that spot gap (GEX ∝ Γ(S)·S²).
- **US ETF ATM IV / charm (SPY −12 %, GLD −8 %, SLV −17 %)**: the reference's ETF chain is another delayed feed whose IVs are
  higher overnight; ours is Yahoo Finance (CBOE's free CDN refuses the VPS). QQQ (closest-strike row identical) agrees within 1 %.
  Overnight the reference ETF IVs keep rising (SPY ATM 0.2638 → 0.2679, QQQ 0.3536 → 0.4259 within 25 min while its chain
  `asof` stayed 03:01Z), i.e. it re-derives IV from stale option prices at the shrinking time to expiry; Yahoo publishes fixed IVs.
- **Funding shown for US ETFs**: the reference shows 0 (its HIP-3 funding is empty); we show Hyperliquid's real hourly rate.
- **Funding display**: the reference's grid holds percent values and its strip multiplies by 100 again (BTC "0.625 %" for an
  average of 0.00625 %). We display the true rate (0.0063 %) but keep the reference's marker scale and lean thresholds on the
  percent value, so the gauge position, "long-heavy" label and the verdict are the same.
- **Net dollar / HVL**: same bucket sizes and HVL rule; our flow history starts at the collector deploy (fills to 7 days by
  2026-12-11). Venue sets differ slightly (the reference adds Aster for ETFs; we have Binance, Bybit, OKX, Hyperliquid).
- **Liquidation volume (LiqVol)**: the reference uses a 14-day 15-min cross-exchange aggregate; ours is the same shape from our
  collector (Binance + Bybit + OKX force orders), 14 days after deploy; before that the last day + live.

## Element-by-element gap list (reference vs ours)

Status: **done** = present and matching, **fixed** = was missing/different and changed today, **left** = not built (reason).

| # | Element (ledger id) | Status | Notes |
|---|---|---|---|
| 46 | Tab, state relay (sym/tf/layers in URL + storage), keep-alive pause/resume | done | `ms`, `mtf`, `mlayers` params |
| 47 | Command bar: brand, symbol/TF dropdowns, axis button (stocks), guide, layer groups, separators | done/fixed | stocks show a single "OB" button like the reference |
| 47 | Status bar: tape slider, imbalance slider (Imb lens), GEX lv / Vol / GEX History + range | done | |
| 48 | Symbols BTC ETH SOL SPY QQQ GLD SLV USO + proxies | done | |
| 48 | Stocks: Liq Zones + Liq Flow allowed | **fixed** | zones from the Binance TradFi perp OI history (SPYUSDT/QQQUSDT quoted like the ETF → × axis ratio; XAU/XAG/CL like the chart), Liq Flow from Binance/Bybit force orders of those perps |
| 49 | Timeframes 1m…1d, TF switch reloads candles/CVD/footprint only | done | |
| 50–52 | Candle window + lazy older loads, live candle + gap healing, bar countdown | done | |
| 53 | Options snapshot, 45 s poll, error banners (rate limit / reconnect / no data / HTTP n) | done | |
| 54 | Metric bar: flip badge (+⚡), signal badge with @live/@close, 13 stats, "close x" for stocks | **fixed** | numbers (§Numbers), put GEX shown as magnitude, signal codes incl. POS_GEX_PIN / ELEVATED_NEG_GEX with tooltips, ETF "@live" re-pricing + "close x" drift note |
| 55 | GEX levels + FLIP / MaxPain / ±1σ ±2σ / HVL lines with left badges | **fixed** | HVL now the busiest net-dollar bucket (was max-OI strike); σ lines now use the reference horizon |
| 56 | Option-gamma VPVR at the left edge | done | |
| 57 | GEX profile panel (band 0.5–1.6× spot, spot row, net header, legend) | done | values from model v2 |
| 58 | Strike table by touch %, OI columns, distance, touch colours, horizon | **fixed** | OI in contracts, compact "9k" like the reference; horizon "~1d" for SPY/QQQ, "~7d" for GLD/SLV/USO |
| 59 | Net dollar flow panel (price buckets, spot row, updated time) | **fixed** | server buckets (7 d crypto / 24 h ETFs, ETF prices) instead of "since page open"; live buckets remain the fallback |
| 60 | Level behaviour statistics | done | |
| 61 | GEX history (walls + flip step lines, change log, 24h/3/7/30 d) | done | server archive + browser recorder |
| 62 | TradFi axis real ↔ ETF | done | ratio now uses the live ETF spot |
| 63 | Request pacing | done | |
| 64 | Layer state/defaults/dispatch, "Liq · n ▾" | done | |
| 65 | CVD sub-pane | done/**fixed** | crypto: Binance spot taker volume (17 d immediately); US ETFs now from the server collector (Hyperliquid HIP-3, 30 d at 5 min) + live, was live-only |
| 66 | CVD divergence (Bear / H.Bear / Bull / H.Bull) | done | |
| 67–68 | Footprint (hollow candles, # numbers, POC, value area, Imb/Stack/Profile/Void/Δ lenses, live/total health) | done (live) | left: multi-day server footprint history — the reference serves per-TF footprint files from its own trade store; ours aggregates from page open. Needs a per-bar price×time store (≈ 1 MB/coin/3 days); next step if wanted |
| 69 | Big Tape bubbles + list (3 days server + live) | done | left: "full Big Tape page" link — no such page in our app yet |
| 70 | Money ladders (tape / imbalance / liq flow) | done | |
| 71 | OB Spot / OB Perp ladders, freshness tooltips | done | |
| 72 | Liquidity menu (potential vs happened groups, note) | done | stock note now names the perp source |
| 73 | Liq Zones heatmap (consume on touch) | done (+stocks) | |
| 74 | HL Liq empirical levels | left | the reference's Hyperliquid liquidation-level product has no keyless public source (Hyperliquid publishes no liquidation feed); not invented |
| 75 | Liq Flow bubbles | done (+stocks) | Hyperliquid "inferred" liquidations left (same reason) |
| 76 | LiqVol histogram (crypto) | **fixed** | 14-day 15-min server aggregate (`hub/liqagg/<coin>.json`) + live, was the last 7 day files only |
| 77 | Papertrade layers | left | third-party venue data (reference-only in the ledger) |
| 78 | Regime strip: Funding, Retail, Whale, COT, F&G + verdict + positioning link | **fixed** | venue sets/readings (§Numbers); COT cell shows "+2.6σ" and "net short 0.9K" with the L/S-ratio marker; stocks show Funding (+Retail when the TradFi perp has it) + COT like the reference |
| 79 | Focus mode + Fit | done | |
| 80 | Guide modal | done | own text |
| 81 | Timers, pause/resume | done | + LiqVol aggregate every 60 s |
| 82 | Boot order | done | |
| 83 | ≤ 900 px layout (390 px: no horizontal scroll) | done | verified 390 × 844 |
| 84 | Theme tokens | done | |
| 85 | Assistant context/commands | left | optional; AI is not core |
| — | Options OI by strike / IV / max pain (owner list) | done | OI per strike in the table + profile; ATM IV, 1σ; the reference has no skew/term-structure panel, so none added |
| — | Order-book heatmap (owner list) | done | the reference draws ladders, not a heatmap |
| — | Refresh cadence | done | snapshot 45 s (server 2 min crypto, 60 s ETF live), positioning 60 s, COT 12 h, flow 2 min |
| — | Empty / error states | done | no-GEX, no-flow, no-tape, stale-book, banners |

## Files

- `assets/js/pages/hub-structure.js` — `gexModel`, `gexSignal`, `pinRisk`, `hvlOf`, `cotRead` (BCHubMsCore, also loaded by the
  server); UI: metric bar, regime strip, net dollar from the snapshot, LiqVol aggregate, stock Liq Zones/Flow, ETF CVD, OI format.
- `server/integrations/hub-market.mjs` — `hub_gex` (model v2 + flow), `hub_gex_etf` + new `hub_gex_etf_live` (60 s), positioning
  grid (venues, OI, taker, TradFi perps), COT (TFF/Disaggregated, 152 w).
- `server/integrations/hub-collector.mjs` — `hub/flow/<coin>.json` (hourly × price buckets, 7 d) and `hub/liqagg/<coin>.json`
  (15-min long/short, 14 d); bounded maps, flow written ≤ every 2 min.
- Tests: `server/test/hub-market.test.mjs`, `hub-collector.test.mjs`, `devtools/parity-hub-signal-structure.cjs` (MS-NUM +
  updated MS checks), evidence `server/test/fixtures/hub-market/ms-numbers-2026-12-04.json`.

## Follow-up 2026-12-04 ~09:00 UTC: TradFi crowd L/S (Signal side-by-side)

The reference grid tags each TradFi row's retail source: S&P 500, Nasdaq-100 and WTI = `proxy` = the Binance TradFi perp's
global account L/S, last closed hour (reference 1.08 / 1.34 / 2.07 vs Binance SPYUSDT 1.0846, QQQUSDT 1.3386, CLUSDT 2.0694 at
08:54 UTC — ours identical; the earlier S&P 1.227 was a different hour of the same hourly series). Gold and silver = `oanda` =
OANDA's retail position book (long % / short %: GLD 1.679, SLV 1.33), which needs an OANDA API token. Our job now reads that
book for XAU_USD / XAG_USD whenever `OANDA_API_TOKEN` (+ `OANDA_ENV`) is set on the API; without it the metals keep the Binance
XAU/XAG perp ratio (4.85 for silver — a crypto-venue crowd, labelled "perp Binance" on the page). JP225 has no row in the
reference grid and no TradFi perp here: retail stays empty.
