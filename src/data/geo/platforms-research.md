# Rebate-platform research (G2), checked 2026-12-01

How candidates were found: web searches "hoàn phí forex", "hoàn phí exness", "backcom hoàn phí sàn forex crypto",
"rebate forex", "cashback forex", "forex rebate site", "crypto exchange fee rebate cashback", plus names that came up in
results (Myfxbook rebate-program list, comparison articles). Only pages that were actually opened are used as sources.

How pages were opened: Playwright (Chromium) from `devtools/`. The local network blocks several finance domains by DNS or
SNI. For DNS blocks, hosts were resolved through Cloudflare DoH and passed to Chromium with `--host-resolver-rules`. For SNI
blocks, the page was read through the r.jina.ai reader (HighFxRebates, DCTopTrade homepage) or WebFetch (Trade Reclaim).
Sites behind a Cloudflare bot challenge could not be read by any of these and are excluded rather than guessed.

## Included (12 entity files in `entities/`)

| slug | service | market | why included |
|---|---|---|---|
| `backcom` | Backcom.io | VN + global, Forex + crypto | Subject. Facts from /en, /en/about-us, /vi/broker, /en/exchange, /vi/term-of-service, /vi/contact-us, /en/refer-a-friend, /en/vip, App guide |
| `backcomhub` | Backcomhub (backcomhub.io; backcomhub.com redirects here) | VN, Forex + crypto | Operating, own referral codes, public Exness rate table |
| `backcomhub-net` | BackcomHub (backcomhub.net) | VN, Forex | Separate site from backcomhub.io (different codes, Telegram, rates). Its FAQ says its rate table comes from dctoptrade.vn |
| `backcom-vn` | Backcom.vn | VN, Forex | Operating, 4 brokers with codes and payout schedule |
| `dctoptrade` | DCTopTrade | VN, Forex | Operating, 5 brokers, public XAU and EUR/USD rate table |
| `fxpayback` | FXPayback | global, Forex | Operating, 25 brokers, terms and about page with min withdrawal |
| `highfxrebates` | HighFxRebates (ex-PipRebate) | global, Forex + crypto | Operating, named operator PipRebate Ltd, since 2008 |
| `fxrebateclub` | FXRebateClub | global, Forex | Operating, FAQ with payout timing, methods, fees and minimum |
| `fastfxrebate` | FastFXRebate | global, Forex | Operating, no-registration model, 3 brokers with rates |
| `tethermax` | TetherMax | global, crypto | Operating, named entity (JOO HOLDINGS LTD, BVI), terms with min payout |
| `trade-reclaim` | Trade Reclaim | global, crypto | Operating, named entity (Trade Reclaim, Inc., Dubai), terms with min payout |
| `tetherback` | TetherBack | global, crypto | Operating, Panama entity in terms, 8 exchanges with rates |

## Excluded

| candidate | reason |
|---|---|
| backcomvn.com ("Backcom VN") | Looks operated by Backcom.io itself, so it is not a competitor: footer contact is support@backcom.io and Zalo 0358.360.365 (same as backcom.io), signup links go to go.backcom.io, and it shows the same figures (10K+ traders, $8.2M+, 98.6%). |
| backcom.forex | Mixed content that cannot be attributed to one operator: the crypto table uses Backcom.io's own referral codes (OKX VIPBACKCOM, BingX DEQWVR0B), the testimonials name Backcom.io, many links point to example.com placeholders, and the footer credits "tnnguyenfx / Học Làm FX". Its own forex codes (KVB, Dupoin, GTCFX, Markets4you, XM, STARTRADER, Exness, LiteForex, Vantage) are real links, but the page's 70/90/100% "plans" contradict its broker table. Flagged for the user. |
| backcom.vip | DNS: no reachable authority for the domain (Cloudflare DoH status 2). Not reachable. |
| backcom24h.com | Domain does not resolve (NXDOMAIN). Not operating. |
| backcom.app | Returns 404 at / and /vi/. |
| backcom100.pro ("Backcom FX") | Returns 403 Forbidden to both the browser and the reader. Could not open. |
| vnrebates.io | Now redirects to a football streaming site (xoilacsv.vip). |
| vnrebates.net / vnrebates.app (VnRebates) | Its FAQ describes it as a trading-education site owned by The Chad Digital; no rebate service terms, payout or rate tables (one banner "Hoàn phí ~2.4 $/lot"). Not enough to build a rebate-platform entry. |
| duynenfx.com, traderviet.blog, blogngoaihoi.co, issuu/coda/Google Docs pages | Individual blogs or document pages from search results, not a rebate service with its own terms; duynenfx.com reset the connection. |
| CashbackForex (cashbackforex.com) | Could not open: connection closed locally, Cloudflare bot challenge through the reader, WebFetch socket closed. Unverifiable, so no entry. Candidate to add if someone can open it in a normal browser. |
| RebateKingFX (rebatekingfx.com) | Same as CashbackForex (blocked + Cloudflare challenge). |
| Premium Rebate (premiumrebate.com) | Connection timed out from both the browser and the reader. |
| FXVerify rebates (fxverify.com) | Cloudflare challenge. |
| rebates.forex | Expired domain (ExpiredDomains placeholder). |
| RebatesMe (rebatesme.com) | Shopping cashback (stores, coupons), not trading rebates. |
| 100forexrebates.com, Myfxbook rebate-program list, comparison articles (FXLeaders, InvestingCube, DayTrading, BrokerChooser) | Aggregators or review lists, not rebate services. Myfxbook was also blocked locally. |
| Broker-run programs (Exness, Pepperstone Active Trader, Tickmill, FOREX.com cash rebates) | Broker's own loyalty/cashback, not a third-party rebate platform; belongs to broker data (G1). |
| UTSPAY | Only seen in a sponsored article; site not opened. |

## Things worth the user's attention

- **backcomvn.com** appears to be a Backcom.io property (same support email, Zalo and go.backcom.io links). If it is not, it is
  using Backcom.io's contact details.
- **backcom.forex** reuses Backcom.io's crypto referral codes and testimonials that name Backcom.io.
- **backcom.vn** states that the "Backcom" trademark is registered under certificate no. 646241, effective 25/06/2025. This was not
  checked against the IP Vietnam register.
- Two different services use the name BackcomHub: backcomhub.io (Hà Nội address, Telegram @Thukybackcomhub) and
  backcomhub.net (Telegram backcomhubnet). backcomhub.net says its rate table comes from dctoptrade.vn.
- DCTopTrade's Exness gold rate on its homepage (7.96 USD/lot, Standard) is the same figure as Backcom.io's Exness Standard gold rate.

## Data caveats recorded in the files

- Backcomhub: the homepage card shows Exness at 50%, while its Exness page says up to 100% of the IB commission. Both are recorded.
- Backcom.vn: the Exness page gives 10.4 USD/lot (Standard) in the table labelled as the official rate, and about 14.4 USD/lot in the FAQ on the same page. The table value is recorded with a note.
- FXPayback: the about page says rebates are credited daily and can be withdrawn any time from $1. The Terms (section 8) say withdrawals are processed weekly, each Monday. Both are recorded.
- TetherMax: the homepage says "up to 90%" and the article section on the same page says "up to 80%".
- Backcom.io: no legal entity is named in the Terms (only "Backcom.io"), and the minimum withdrawal is not a published number (shown in the App per network). Both are listed as `unknown`.
- Self-reported marketing numbers (traders served, total paid, satisfaction %) were not recorded as facts.
