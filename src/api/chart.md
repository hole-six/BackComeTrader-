# Chart app (`/{lang}/tools/chart`): API contracts for the future backend

The chart is static today. Everything that can run in the browser does (custom-code indicators, the three
BackComTrader sample strategies, divergence, the MTF confluence card, CVD from Binance public trades, the macro band
from our own calendar snapshot, snapshots, share links, forex session gating). The features below need a server or a
data source we do not have yet. They are written as contracts for a same-origin Node service (Hono or Express, see
`docs/DECISIONS.md`). All routes live under `/api/chart/`, return JSON (UTF-8), and send no CORS headers (same
origin only). Times are UNIX seconds unless a field says `ms`.

Behaviour reference: `docs/research/rea/turtle-apps-auth/LEDGER.md` (AUTH-n). That reference is a third-party app.
We reproduce behaviour only; we never call its endpoints and do not copy its code, text or assets.

Client hooks already in place:

- Market data goes through `window.BCChartData.registerProvider(name, impl)` (`assets/js/pages/chart-data.js`).
  A new feed is a provider plus catalogue entries; `chart.js` never talks to an exchange directly.
- Local alerts live in `localStorage.bc_chart_alerts_v1` (`[{id, sym, price, cond: cross|up|down, note, repeat, active, created, fired}]`).
- Chart state lives in `localStorage.bc_chart_v1` (cells, layouts, watchlists, themes, strategy slot `cell.strat`, code
  layers `cell.codes`, overlays `cell.ov`, view memory `cell.view`). Custom-code sources: `bc_chart_code_v1`
  (`{order: [hash], src: {hash: code}}`, LRU 24), recent list `bc_chart_code_recent_v1` (12), draft `bc_chart_codedraft_v1`.

---

## 1. Background price alerts (Web Push, tab closed): AUTH-10…AUTH-26

**Status: ✅ built 2026-12-03** (`server/routes/hub.mjs`, `server/integrations/hub-push.mjs`, `server/lib/hub-alerts.mjs`,
client `assets/js/pages/chart-cloud.js`). The chart's local alerts are mirrored to the signed-in account and fire with
the tab closed (Web Push to every subscribed device + Telegram if linked); the tab still fires them itself while open,
with the same notification tag (`bc-alert-<id>`), so the screen shows one. Differences from the plan below: rules belong
to the user (not a device), the payload is the hub's (`{t:"alert", id, type, title, body, url, tag, rep, ts}`), the
service worker is the shared `/sw-hub.js`, the merge is by id against the last synced list (local edits win, deletions
stick, a rule the server fired comes back inactive), the client sends `last` (its price) for a new or moved rule, and
`POST /api/chart/alerts/rule {id, level?, dir?, del?}` moves or deletes a line from the chart (hub price rules are drawn
as server lines). Before: an alert fired only while a chart tab was open and streaming (toast, sound, `new Notification`).

### Keys and formatting

- `alertKey(sym)`: the chart symbol id (`XAUUSD`, `BTCUSDT`, `EURUSD`, …). Ratio symbols (`R:A,B`) and ECB daily
  symbols are not alertable (`null`). The server keeps an allow-list of keys it can price.
- Prices are stored as numbers. Display uses the chart's own precision (`BCChartCore.pricePrecision`).

### Endpoints

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/chart/push/vapid` | – | `{ "publicKey": "<base64url P-256, 65 bytes>" }` |
| POST | `/api/chart/push/subscribe` | `{ subscription: PushSubscriptionJSON, device: "<random 16-char id>", lang: "vi"\|"en" }` | `201 { device }` |
| DELETE | `/api/chart/push/subscribe` | `{ device }` | `204` |
| GET | `/api/chart/alerts?device=` | – | `{ rules: Rule[], u: ms }` |
| PUT | `/api/chart/alerts` | `{ device, rules: Rule[] }` (full replace, the client's list is the truth) | `{ rules: Rule[] }` (ids assigned) |
| POST | `/api/chart/alerts/ack` | `{ device, id }` | `204` (stops a repeating alert) |
| GET | `/api/chart/alerts/history?device=&limit=50` | – | `{ items: [{ id, key, price, firedAt: ms, last }] }` |

`Rule = { id?: string, key: string, price: number, cond: "cross"|"up"|"down", repeat: boolean, note?: string (≤80), active: boolean }`.
Limits: 100 rules per device, 20 per key. Unknown keys → `422 { error: "key" }`.

### Engine semantics

- Evaluate on every tick of the server's price stream: `up` fires when the previous price is below and the new price
  is at or above the rule price; `down` the reverse; `cross` either.
- One-shot (`repeat:false`): fire once, set `active:false`, push once.
- Repeat (`repeat:true`): fire on every cross, at most once per 60 s per rule, until `ack` or `active:false`.
- Push payload (JSON, encrypted per RFC 8291): `{ "t": "alert", "id", "key", "price", "last", "cond", "note", "ts": ms }`.
- The service worker (`/sw-chart.js`, to be added with the backend) shows
  `title = "<SYM> <cond> <price>"`, `body = note || last price`, `tag = "bc-alert-<id>"`, and on click focuses or
  opens `/{lang}/tools/chart?sym=<SYM>`.
- The open page reconciles on load: GET rules, merge with local alerts by `(key, price, cond)`, then PUT the merged list.
- `410 Gone` from the push service → delete the subscription.

---

## 2. Cross-device settings sync: AUTH-27…AUTH-38

**Status: ✅ built 2026-12-03, as account sync** (every chart user is signed in): `GET/PUT /api/hub/sync`,
`/api/hub/sync/versions`, `/api/hub/sync/restore` — contract in `src/api/hub.md` "Settings / Sync / Feedback". Poll
every 30 s (no WebSocket), 20 versions per key. The anonymous group design below is kept for reference only.

Anonymous groups: no account. Fixes over the reference: a group needs a **secret** as well as its public code,
and contact fields are never synced.

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/chart/sync/groups` | `{ turnstile: "<token>" }` | `201 { code: "8 chars A-Z2-9", secret: "32 bytes base64url" }` |
| GET | `/api/chart/sync/{code}?since=<rev>` | header `X-Sync-Secret` | `{ rev, keys: { <key>: { v: "r:<json>" \| "g:<base64 gzip>", rev, at: ms, del?: true } } }` |
| PUT | `/api/chart/sync/{code}` | `{ base: rev, keys: { <key>: { v, at } } }` + secret header | `{ rev, conflicts: [<key>] }` |
| GET | `/api/chart/sync/{code}/versions` | secret header | `{ versions: [{ rev, at, size }] }` (last 30) |
| POST | `/api/chart/sync/{code}/restore` | `{ rev }` + secret header | `{ rev }` |
| WS | `/api/chart/sync/ws?code=` | first frame `{ secret }` | server frames `{ rev, keys }` on change |

- Values up to 1024 chars are sent raw (`r:` prefix); larger values gzip + base64 (`g:` prefix). Max 30 KB per value,
  300 KB per group.
- Synced keys: `bc_chart_v1` with `cells[].view` and `active` removed, `bc_chart_alerts_v1`, `bc_chart_code_v1`,
  `bc-theme`. Never synced: drafts, per-device view, anything with contact data.
- Merge: per-key last-writer-wins by `at`; a key whose decoded value is semantically equal is not re-pushed.
- Pull: WebSocket first; fall back to polling every 15 s (60 s when the tab is hidden).
- Groups expire after 180 days without a write. Rate limit 60 writes / minute / group.

---

## 3. Real forex / metals / index feed: AUTH-8 (DELTA #2)

Today gold, silver, oil, EURUSD, GBPUSD, USDJPY and indices use Hyperliquid xyz perpetuals (24/7 reference prices;
XAUUSD falls back to PAXG/USDT), and other FX majors use ECB daily rates. The chart already gates these symbols to
forex hours on the client (closed Fri 17:00 → Sun 17:00 New York, weekend shading, daily countdown to 17:00 NY:
`BCPine.fxOpen`, `fxCountdown`).

| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/api/chart/fx/symbols` | – | `{ symbols: [{ id: "XAUUSD", name, cat: "forex"\|"commodity"\|"index", dp, tfs: ["1m", …] }] }` |
| GET | `/api/chart/fx/bars` | `sym, tf, limit ≤ 5000, end?` | `{ bars: [[t, o, h, l, c, v], …] }` ascending; bid-based mid; `v` = tick count |
| GET | `/api/chart/fx/quotes` | `syms=A,B` | `{ quotes: { A: { last, open, high, low, chgPct } } }` (24 h, day starts 17:00 NY) |
| WS | `/api/chart/fx/ws` | send `{ sub: ["XAUUSD"] }` / `{ unsub: [...] }` | `{ sym, bid, ask, mid, ts: ms }` at most 4/s per symbol |

Client wiring: `registerProvider('bcfx', { intervals, history, stream, quotes, streamQuotes })` and point the
catalogue entries at `provider: 'bcfx'`. Daily bars must open at 17:00 New York.

---

## 4. GEX gamma walls: AUTH-95

| Method | Path | Response |
|---|---|---|
| GET | `/api/chart/gex/{slug}/today.json` (slug: `btc`, `eth`, `spy`, `qqq`, `gld`, `slv`, `uso`) | `{ u: ms, spot, spot_close, flow_divisor?: { spx: 10 }, net_gex, call_gex, put_gex, pc_ratio, hvl, sigma1: [lo, hi], sigma2: [lo, hi], levels: [{ strike, side: "call"\|"put", gex }] }` |

Client rendering (to add with the data): map option strikes to the chart axis with `ratio = lastClose / spot_close`
snapped to a known divisor within 6 %; draw each level as a price line, width `1 + round(3·|gex|/max|gex|)`, green for
call walls and red for put walls, HVL in blue, ±1σ/2σ dashed grey, labels pinned at the left edge. Refresh every
15 minutes. Source must be named in the legend.

---

## 5. On-chain overlays (BTC, ETH): AUTH-96, AUTH-97

| Method | Path | Response |
|---|---|---|
| GET | `/api/chart/onchain/{asset}/daily.json` | `{ asset, source, source_url, rows: [{ time (00:00 UTC), mvrv, rprice, nf, res, aa, hr, puell }] }` |

Derived on the client: NUPL = 1 − 1/MVRV (zones: capitulation < 0, hope < 0.25, optimism < 0.5, belief < 0.75,
euphoria), flow pressure 7D/30D = 100·Σnf / reserve(t−n), MVRV percentile over 365 consecutive valid days, MVRV-Z,
realized-price bands 1×/2×/3×. Each metric renders as its own series; enabling one switches the pane to 1D.

---

## 6. Valuation (P/E, CAPE): AUTH-107, AUTH-108

| Method | Path | Response |
|---|---|---|
| GET | `/api/chart/valuation/{key}.json` (key: `vnindex`, `vn30`, `sp500`, `sp500_cape`, `ndx`, `nikkei`, `dax`) | `{ key, metric: "pe"\|"cape", name, source, source_url, basis, freq: "daily"\|"monthly", rows: [{ t, v }] }` |

Client: align each bar to the last observation before the next bar opens (older than 45 days → gap), draw the 10-year
mean and ±1σ band, and show `P/E · <name> <value> · 10-year percentile <p>%` in the legend. Enabling it on an
intraday timeframe switches the pane to 1D.

---

## 7. Optional server helpers (not required, the client already works without them)

- `GET /api/chart/mtf/{sym}` → `{ u: ms, codes: { "1h": 1|-1|2|0, "4h": …, "1d": … } }`. The client computes the same
  codes from its own bars (`CORE.mtfTrend` → `BCPine.MTF_STATE_CODE`); a server copy only saves three bar requests.
- `GET /api/chart/cvd/{slug}/bundle.json` → `{ step: 300, unit: "$M", rows: [{ t, c }] }` (cross-exchange cumulative
  taker delta) for assets that are not on Binance. The client turns rows into candles with `BCPine.cvdCandles` and
  into per-bar delta with `BCPine.deltaFlow`.
- Live calendar (see `src/api/tools.md` §1): the macro band reads `/data/econ/econcal.{lang}.json` (refreshed every 5 min by
  `server/integrations/hub-econ.mjs`), falling back to the static copy `/{lang}/tools/economic-calendar/econcal.json` (same row shape:
  `{ iso, cur, imp, name, actual, forecast, previous }`).
