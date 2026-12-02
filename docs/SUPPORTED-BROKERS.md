# Supported brokers: what /app, /admin, server/ and the chart hub must apply

Decision: docs/DECISIONS.md "Supported brokers" (owner, 2026-12-02, temporary). BackComTrader offers only
**Exness, XM and Vantage**. Every other forex broker and every crypto exchange is hidden. The one switch is
`src/config/brokers.mjs`:

```js
import { SUPPORTED, isSupported, filterBrokers, venueOf, isHiddenHref, isHiddenPath, kindSupported, VENUES } from '../../config/brokers.mjs';
SUPPORTED;                      // ['exness', 'xm', 'vantage']
isSupported('HF Markets');      // false (slugs, names and aliases all work)
filterBrokers(rows);            // keeps supported rows (looks at slug / id / key / broker / san / href / url / name / label / title)
filterBrokers(rows, 'slug');    // or name the key
kindSupported('crypto');        // false: hide every crypto tab, network, wallet and copy line
isHiddenHref('https://go.backcom.io/hfmmarkup'); // true: partner links of hidden venues
```

In browser JS, read `window.BC_SUPPORTED` (every page rendered through `src/layout/layout.mjs` sets it before any
page script). Fall back to `['exness','xm','vantage']` when it is missing. Never hard-code the list. To bring a venue
back, add it to `SUPPORTED`, run `node scripts/make-routes.mjs`, then run a full build.

The main site already applies the switch: home, nav and mega menus, footer, consult modal, broker hub, compare page,
promos, tools, blog widgets, library, JSON-LD, sitemaps, llms and the AI hub. The areas below belong to other agents and
still have to apply it.

## /app (src/pages/app, assets/js/app)

The app already imports `isSupported` in `dashboard.mjs`, `docs.mjs` and `assets/js/app/accounts.js` (uncommitted
work). Finish the rest:

1. **Connect-exchange / connect-broker flow** (`/app/rebates/connect`, `assets/js/app/rebates.js`, `accounts.js`):
   - The venue picker lists only `SUPPORTED`.
   - Hide the Crypto tab and the `/app/rebates/crypto` entry points while `kindSupported('crypto')` is false.
   - A `?exchange=` or `?san=` value of a hidden venue falls back to the picker.
2. **Dashboard, history, rewards, withdraw** (`assets/js/app/mock/*.json`, `history.js`, `rewards.js`, `shell.js`):
   - Filter demo and mock rows with `filterBrokers`.
   - Withdrawal methods tied to an exchange (OKX UID, Bybit UID internal transfer) are hidden while the exchange is
     hidden.
   - Counts ("19 sàn") are computed from `SUPPORTED.length`.
3. **Docs** (`src/pages/app/docs.mjs`): guides of hidden venues are not built or linked. `scripts/make-routes.mjs`
   already lists `/docs/exchanges/<slug>` only for `SUPPORTED`.
4. **Auth / signup** (`src/pages/app/auth.mjs`): any "which broker" select or partner-code hint shows only the 3.
5. **Links**: no `href` to `/{vi,en}/broker/<hidden>`, `/en/exchange*`, `/vi/exchange*`, `/{lang}/okx-bot`,
   `/en/ma-gioi-thieu-backcom-crypto`, or hidden partner links. Use `isHiddenHref(href)` to check. Those pages are no
   longer built (docs/routes-hidden.json).

## /admin (src/pages/admin, assets/js/admin)

1. **Seeds and mock data** (`assets/js/admin/mock.js`, `screens/extra.js`, `ui.js`): the exchange/broker catalogue,
   rate tables, partner codes and demo accounts show only the 3. Keep the hidden venues' rows in the data but mark them
   `status: 'hidden'` (or filter them with `filterBrokers`), so admins can re-enable them later.
2. **Selects and filters** (venue pickers in finance, rebate import, payouts, marketing, site settings) list only
   `SUPPORTED`. Any crypto-only option (UID internal transfer networks, crypto commission split) is hidden while
   `kindSupported('crypto')` is false.
3. **Site screen**: if it edits the public broker list or partner counts, the default is the 3, and the count is 3.

## server/ (API, seeds, rebate import)

The API is deployed alone (`deploy/deploy-api.sh` rsyncs `server/` only), so `src/config/brokers.mjs` is not on the VPS.

1. **Get the list.** Add `server/lib/supported.mjs` that exports the same list:
   ```js
   export const SUPPORTED = ['exness', 'xm', 'vantage'];
   ```
   Keep it equal to `src/config/brokers.mjs`. `server/test/` should assert it: read `../src/config/brokers.mjs` when
   it is present in the repo.
   - Alternative: `deploy-api.sh` copies `src/config/brokers.mjs` to `server/lib/brokers.mjs`.
2. **Seeds** (`server/db/seed/exchanges.json`, built by `server/db/seed/build.mjs` from `src/data/brokers.json`;
   loaded by `server/lib/seed.mjs`):
   - Seed every venue, but only the supported ones as `status = 'active'` and `allow_connect = 1`.
   - Hidden venues get `status = 'hidden'` and `allow_connect = 0`.
   - `build.mjs` should import `SUPPORTED` and set that, so re-seeding follows the switch. Existing databases need a
     one-off `UPDATE exchanges SET status = 'hidden', allow_connect = 0 WHERE slug NOT IN ('exness','xm','vantage')`
     migration.
3. **Public routes** (`server/routes/public.mjs`):
   - `/api/exchanges`, `/api/exchanges/available` and `/api/exchanges/count` return only active venues. This already
     holds once the seed sets `status`.
   - `/api/exchanges/:id` of a hidden venue returns 404.
4. **Rebate import, account linking and payouts** (`server/integrations/{okx,bybit,index}.mjs`, `server/jobs.mjs`,
   the admin finance routes):
   - Refuse new account links and rebate imports for hidden venues: return 409 `venue_hidden`.
   - Keep existing ledger rows untouched, since money history must stay.
   - Skip the OKX/Bybit integrations in scheduled jobs while their venue is hidden.
   - The `okx_internal_transfer` and `bybit_internal_transfer` withdrawal methods in `server/lib/settings.mjs` are
     inactive while the exchange is hidden.
5. **Emails**: transactional mail templates must not name hidden venues in generic copy.

## Chart hub (src/pages/chart, assets/js/pages/chart*)

- Market symbols (BTCUSDT, XAUUSD…) are markets, not brokers, so they stay. Binance as a market-data source or
  preconnect is fine.
- The rebate CTAs in `src/pages/chart/chart.mjs` (lines ~206, ~245, ~263) link to `/{lang}/broker`, which now lists
  only the 3, so no change is needed.
- If the hub adds a broker list, a "trade at" button or a partner link, build it from `SUPPORTED` and check links with
  `isHiddenHref`.

## Checks

- `node devtools/qa-final-links.cjs`: no internal link to a page that is not built.
- Grep the built output for `/broker/(hfm|ecmarkets|icmarkets|vtmarkets|ultima|tickmill|tmgm)`, `/exchange`, `okx-bot`
  and `go.backcom.io/(hfm|ecmarkets|icmarkets|vtmarkets|ultima|tickmill|tmgm|okx|bybit|bingx|binance|bitget|mexc|gate|kucoin|bitunix)`.
  Nothing may match outside factual text.
