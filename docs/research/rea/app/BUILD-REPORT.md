# BackComTrader /app — build verification report (app-verify, 2026-12-02)

Scope: everything under `/app` (EN) and `/vi/app` (VI), built from `src/pages/app` and served at http://localhost:4379.
Builds were scoped (`MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app`); the last one finished clean with 203 pages.
That is fewer than the builders' 231 because the guides for hidden venues are no longer built (see fix 3).

## Results

| Check | Script | Result |
|---|---|---|
| Builder 1 parity (shell, auth, dashboard) | `node devtools/parity-app-4371.cjs --base=http://localhost:4379` | 108/108 passed |
| Builder 3 parity (money flows) | `node devtools/parity-app-4372.cjs --base=http://localhost:4379` | 92/92 passed |
| Programs and settings parity | `node devtools/parity-app-4373.cjs --base=http://localhost:4379` | 144/144 passed (143 checks plus the new APP-46.hidden) |
| Sweep of every page: 1440 and 390 × dark and light, signed in, plus the public and action pages signed out | `node devtools/verify-app-4379.cjs` → `verify/sweep.json` | 198 routes, 832 visits, 0 broken links, 1 problem visit: a transient 404 on `/assets/js/app/mock/academy.json` while another agent's build was copying `assets/` (the file is served with 200 now) |
| Interactive flows | `node devtools/verify-app-flows-4379.cjs` → `verify/flows.json` | 66/66 passed |
| Visual comparison with `screens/` | `node devtools/verify-app-compare-4379.cjs` → `verify/compare/*.png`, `verify/compare.json` | 22 screens × 2 viewports, reviewed by eye (see below) |

Per page, the sweep records:

- page errors and console errors;
- same-origin responses with status 400 or higher;
- images that failed to decode;
- horizontal overflow, with the elements that cause it;
- whether the theme was applied;
- visible legacy "Backcom" brand text;
- signed-in visits that bounced to the login page;
- every same-origin link, each of which must exist in `dist/`;
- any link that still points to app.backcom.io.

The interactive flows cover:

- **Auth guard**: a signed-out visit to `/settings/profile` goes to `/login?callbackUrl=…`.
- **Login**: an empty submit and an invalid email each show their error; a valid demo login returns to the `callbackUrl` page.
- **Logout**: signing out clears the demo session, and the app is guarded again (EN and VI).
- **Navigation**: every sidebar link at 1440, and every drawer and bottom-bar link at 390, in EN and VI. Each target must load with an h1 and no errors.
- **Theme**: dark switches to light, and the choice survives a reload.
- **Language**: switching EN to VI keeps the route and the query (`/rebates/connect?type=forex`).
- **Ticker**: a fake Binance WebSocket price updates the ticker and lights the LIVE pill.
- **Chart**: the dashboard chart re-renders for 3M, 6M and 1Y.
- **Forms**: 14 forms in EN and VI are submitted empty. Each must show a validation message, or keep its submit button disabled until the input is valid, and must not navigate away. The forms are login, register, forgot password, reset password, verify email, complete profile, new ticket, ticket reply, profile, change password, add wallet, withdraw, connect forex (XM) and connect crypto (Binance).
- **Site header links**: the Login button and the app links in `nav-data.mjs` point to the local app routes.

## Fixes made

1. **Missing pages: `/app/notifications` and `/app/404` (ledger APP-42 and APP-48).** The shell's bell link "View all" and the mobile bell both pointed to `/app/notifications`, which did not exist. That broke a link on every app page.
   - New page module: `src/pages/app/notifications.mjs`, with its runtime in `assets/js/app/notifications.js` and styles in `assets/css/app/notifications.css`.
   - The notifications page shows the full list with each message, a "Mark all as read" button that is disabled when nothing is unread (as on the source), an empty state, and a loading state.
   - It reads the shell's notification store, so the page, the bell dropdown and the badge always agree.
   - The in-app 404 has "404", a title, a description, "Back to Dashboard" and "Contact Support" (to `/app/support`).
   - All text comes from the captured `dashboard/notifications` and `dashboard/404` namespaces.
2. **Auth logo link.** The logo on the auth pages linked to `/`, which is not a page in `dist/`. It now links to the app root, `/app` or `/vi/app` (ROUTEMAP: source `/` maps to `/app`). File: `src/pages/app/auth.mjs`.
3. **Supported-venues switch (docs/DECISIONS.md, 2026-12-02).** `src/pages/app/docs.mjs` built guides for all 19 venues.
   - It now builds and links guides only for venues where `isSupported()` is true in `src/config/brokers.mjs` (Exness, XM, Vantage). An empty crypto group is not rendered.
   - The stale guide pages of the hidden venues were removed from `dist/`.
   - The checks APP-45 and APP-46 in `devtools/parity-app-4373.cjs` now test the supported list and the Exness guide, plus a new check that a hidden venue's guide returns 404. They used to test "19 guides" and the OKX guide.
4. **Brand wording in the app.** About 230 EN and 260 VI app strings still said "Backcom" for the company, because the site-wide `brandText` treats a bare "Backcom" as the generic word. Examples: "connected to Backcom", the "Backcom Forex" page title, "Backcom Bonus", "Your Backcom password", "Add Backcom to your authenticator app", and the support status "Waiting for Backcom".
   - Inside the app, every standalone "Backcom" names the company or its product. So `_shell.mjs` now runs `appBrand()` (brandText plus that rule) in `T()` and in the client dictionary, and `docs.mjs` uses it for the articles.
   - Lower-case domains and handles such as `@BackcomOfficialBot` are not touched.
   - The reserved-name message ("Name cannot include Backcom, Admin, Support…") keeps the legacy word, because it quotes the blocked input.
   - The hard-coded crypto-card label `'Backcom'` in `assets/js/app/rebates.js` now reads `BackComTrader`.
   - This fixes the issue builder 3 reported.
5. **Docs hero typography at 390 px.** Measured against `screens/dashboard_docs-390`: our hero was 30/15 px where the source uses `text-2xl lg:text-3xl` / `text-sm sm:text-[15px]` with `px-5 py-7 sm:px-8 sm:py-9`. Those responsive sizes are now ported in `assets/css/app/tools.css` (`.dc-hero*`).
6. **Parity suite portability.** APP-124.steps in `devtools/parity-app-4373.cjs` hard-coded `localhost:4373`. It now uses the host of `--base`.

7. **Dashboard "For You" carousel.** The second slide linked to `/en/exchange/okx`, a hidden venue. The layout now strips that link, so the carousel had a single slide and APP-79 failed. When OKX is not supported (`isSupported('okx')` is false), the slide is now an Exness Turbo banner pointing to `/app/exness-turbo`, with new EN and VI strings `app:banner_turbo_1/2` in `_shell.mjs` and the Muse `bc-ic-instant` art. Files: `src/pages/app/dashboard.mjs`, `src/pages/app/_shell.mjs`.
8. **Broken links found by the sweep.**
   - The docs article links `[…](/forgot-password)` were left unmapped. `mapHref` in `docs.mjs` now maps the source's public auth paths (`/login`, `/register`, `/forgot-password` and `/auth/<step>`) to `/app/...`.
   - The Connect page's "How to find UID" link pointed to guides of hidden venues (`/app/docs/exchanges/okx`). It now links to a per-venue guide only when `/app/docs/guides.json` lists that venue, and to `/docs/connect` otherwise. File: `assets/js/app/accounts.js`.

## Site wiring

- **`src/layout/nav-data.mjs`.** Only the 8 `https://app.backcom.io` hrefs changed:
  - The header Login button goes to `/vi/app/login` (VI) and `/app/login` (EN).
  - The "Backcom App & Bot" chips in the mega menu and drawer, and the footer "Backcom App" links, go to the app root, `/vi/app` or `/app`, which sends users to the dashboard or to login.
  - The app's path scheme mirrors the source: EN at the root, VI under `/vi`. There is no `/en/app`.
  - The site pages show the new links after their own areas are rebuilt (the full QA build). This task did not rebuild them.
- **`scripts/make-routes.mjs`.** A new `APP` block adds 56 routes per language (112 in total) with `ticket: 'APP'` and `sitemap: false`, and the source URL of each route. It covers:
  - the ROUTEMAP screens and the auth and action routes;
  - the 6 tools, the 5 settings tabs and the 13 docs topics;
  - the guides of the `SUPPORTED` venues;
  - `/notifications`, `/install` and `/404`.

  Academy courses, lessons and quizzes, and the demo tickets, are generated but not listed, like the library books. `docs/routes.json` was regenerated: 843 routes, with no non-app route added or removed. All 112 app routes exist in `dist/`. The geo post-build skips them, because every app page is noindex.

## Visual comparison (source on the left, local on the right, `?skin=source`)

At 1440, the layout and spacing match the source on the dashboard, rebate lists, transactions, support, settings, docs and notifications (see `verify/compare/*-desktop.png`). The remaining differences are by design:

- The content differs: demo mode shows populated data, while the source captures show an empty account. This is why the layout correlation is low on Exness Turbo, withdraw and tasks at 390.
- The 3D art replaces the bull mascot on the auth intro, so the mobile auth content sits about 130 px higher.
- "BackComTrader" is longer than "Backcom.io", so some H1s wrap at 390.
- The source captures include their cookie bar.
- Some money pages (withdraw, turbo) keep gold accents even under `?skin=source`, because `rebates.css` / `turbo.css` hard-code part of the palette. This affects only the comparison skin; the default gold skin is correct.

## Remaining (not fixed here)

- **Demo data for hidden venues.**
  - The demo catalogue (`mock/accounts.json` via `/api/exchanges`), the connected demo accounts (`mock/dashboard.json`) and the withdraw "Exchange UID" networks still show crypto exchanges. So in demo mode, the Connect page lists 11 crypto exchanges and 8 forex brokers.
  - With the real backend, the admin seeds only Exness, XM and Vantage, so the live UI is data-driven and correct.
  - The fix: filter the demo handlers in `rebates.js` through a `SUPPORTED` list (the shell's boot JSON can carry `src/config/brokers.mjs` → `SUPPORTED`, or reuse `supportedScript()`). It was left out because about 6 money-flow parity checks (APP-91, 92 and 93: the OKX order, the Binance UID rule) assert the source's crypto catalogue and must be rewritten with it. Owner: builder 3.
- **Server rewrites for unknown app paths (APP-49) and ticket ids** (not changed here; deploy files belong to the deploy owner). Suggested nginx rules:
  - `location /app/ { try_files $uri $uri/index.html $uri/ /app/404/index.html; }`, plus the same for `/vi/app/`;
  - a rewrite from `/app/support/<id>` to `/app/support/_ticket?id=<id>`.
- **Not built (optional in the ledger):** APP-20 Events (`/app/events`) and APP-50 Premium (APP-125 marks both out of scope), and APP-59, the tier modal.
- **Builder parity results.** The suites write their results to the builders' folders (`docs/research/app-4371`, `app-money`, `app-4373`), so those `parity.json` files now hold this run against port 4379.
- **Concurrent builds.** One sweep run saw a single 404 on `/assets/js/core.js` while another agent's build was copying `assets/`. It did not happen again.

## Files

Added: `src/pages/app/notifications.mjs`, `assets/js/app/notifications.js`, `assets/css/app/notifications.css`,
`devtools/verify-app-4379.cjs`, `devtools/verify-app-flows-4379.cjs`, `devtools/verify-app-compare-4379.cjs`,
`docs/research/rea/app/verify/` (sweep.json, flows.json, compare.json, compare/*.png), this report.

Edited: `src/pages/app/_shell.mjs` (appBrand), `src/pages/app/auth.mjs` (logo link), `src/pages/app/docs.mjs` (supported
guides, appBrand, auth link mapping), `src/pages/app/dashboard.mjs` (For You slide), `assets/js/app/accounts.js` (guide link), `assets/js/app/rebates.js` (card label), `assets/css/app/tools.css` (docs hero),
`devtools/parity-app-4373.cjs` (port-independent APP-124, supported-venue APP-45/46), `src/layout/nav-data.mjs`
(8 app hrefs), `scripts/make-routes.mjs` (APP routes), `docs/routes.json` (regenerated).
