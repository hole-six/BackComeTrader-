# T1-home-static — research notes (reverse engineering of backcom.io)

Source snapshot: 2026-12-01. Raw captures live in `raw/` (SSR HTML, decoded RSC flight payloads `*.rsc.txt`,
extracted `<main>` (`*.main.html`), condensed trees `*.treec.txt`, JS chunks `chunks/`, split modules `mods/`,
client-component props `props/`). Screenshots in `shots/` (`src_*` = backcom.io, `loc_*` = local build).

## Pipeline (how the data was produced)
| Step | Tool | Output |
|---|---|---|
| SSR + RSC payload | `curl`, `devtools/T1-rsc.cjs` | `raw/*.html`, `raw/*.rsc.txt` |
| Client props of a component (resolves `$ref`/`$$` escapes) | `devtools/T1-props.cjs <rsc> <$Lxx> <out>` | `raw/props/*.json` |
| Homepage data | `devtools/T1-homedata.cjs vi|en` (DOM queries on the SSR main + props) | `src/data/{lang}/static/home.json` |
| Legal docs | `devtools/T1-staticdata.cjs privacy terms cookie risk` (semantic `bc-ldoc` markup, utilities stripped) | `src/data/{lang}/static/{privacy,terms,cookie,risk}.json` |
| Other static pages | `devtools/T1-twc.cjs` (see below) | `src/data/{lang}/static/<key>.json` + `@twc` region of `assets/css/pages/home.css` |
| /vi/forex | `devtools/T1-forexdata.cjs` | `src/data/vi/static/forex.json` |
| Brand CopyButton props | `devtools/T1-brandcopy.cjs` | `src/data/{lang}/static/brandcopy.json` |
| Assets | `devtools/T1-assets.cjs` (content-type verified) | `assets/img/home/**` (brand, brokers, wp/, media/) |

`devtools/T1-twc.cjs`: for every element of a page's SSR `<main>` the Tailwind utility tokens are replaced by ONE named
class `st-<role>-<n>` (shared by identical utility sets across pages); its CSS is resolved from backcom.io's own compiled
stylesheet (`chunks/3q11agw91vi-c.css` …), keeping responsive / hover / group / peer / `[&_x]` variants and source order.
Semantic source classes (`bc-ab-*`, `bc-ct-*`, `bc-pt-*`, `bc-cm-*`, `bc-ba-*`, `bcf-*`, `is-*`) are kept and their rules
were ported verbatim (Part A2 of home.css). The homepage and legal/forex pages are hand-written semantic markup.

To refresh the live-data pages (community Telegram/YouTube feed, homepage latest posts): re-download the source HTML
into `raw/`, run `T1-rsc.cjs`, `T1-main.cjs`, then `T1-twc.cjs` / `T1-homedata.cjs`.

## Routes / alternates (from each page's hreflang)
vi ↔ en: `/vi`↔`/en`, about-us, brand-assets, chinh-sach-cookie↔cookie-policy, chuong-trinh-gioi-thieu↔**refer-a-friend**,
cong-dong↔community, contact-us, copy-trading, dang-ky-hoan-phi↔**rebate-signup**, media-kit, partner, privacy-policy,
risk-disclaimer, term-of-service, vip. `/vi/forex` is VI-only (`/en/forex` 301 → `/en/broker`).
Also built (form target, not in sitemap): `/vi/dang-ky-hoan-phi-giao-dich-thanh-cong`, `/en/rebate-signup-success`.
`/en/refer-a-friend` and `/en/rebate-signup` are assigned to T5-blog in routes.json (root-level slug rule) but are the EN
versions of T1 pages; T1 builds them.
Server redirects with no static equivalent were resolved to their targets: `/{lang}/go/telegram` → t.me/TM_Backcom,
`/go/zalo` → zalo.me/0358360365, `/go/whatsapp` → wa.me/backcomio, `/go/facebook` → facebook.com/backcom.io,
`/vi/contact` → `/vi/contact-us`, forex guide links `/vi/<broker>` → `/vi/broker/<broker>`.

## Homepage interactive features (chunk `2mxgsw9uqsdo_.js`, `1_awaa7i1ulfb.js`)
### RebateCalc (module 93692)
* Brokers = `calc.brokers` filtered: forex `market=forex && perLot`, crypto `market=crypto && rebate>0`.
  Mode = crypto when locale ≠ vi and crypto brokers exist (EN shows OKX, Bybit, …), else forex.
* Forex: slider 1–500 lots, default 50. Monthly = `lots × perLot` (Exness 7.96 → $398 / year $4,776).
* Crypto: slider 0–100, default `round(log(100)/log(2000)×100)` = 61. Volume `g = 1e4 × 2000^(s/100)`,
  rounded to 2 significant digits (`f = 10^(floor(log10 g)−1)`); monthly = `volume × feeCrypto(0.0005) × rebate%`
  (OKX 50% → $250/mo, $3,000/yr). Label uses compact `$1M` format.
* Money format `"$" + toLocaleString(vi-VN|en-US, maxFrac 0)`; numbers animate 700 ms ease-out-cubic with skewX
  (−12°·(1−p)²) and horizontal SVG Gaussian blur (7·(1−p)²) (year: blur 4, skew 10).
* CTA "Nhận ~$398/tháng với Exness" / "Get ~$X/month with N" → broker `url` (go.backcom.io with utm).
* Wiring diagram: chips grouped into rows, wires routed through inter-chip gaps with lane assignment (DP matching when
  wires ≤ slots), ports spread ≤16 px on the hub, rounded corners r=5; selected wire glows, runner dash speed
  `0.22·len/K`, K ∈ {90,130,175,230} by slider fraction; idle wires `len/60`. Pay-dot speed
  `clamp(0.5, 1.6 − 0.32·log10(1+monthly), 1.6)s`. Animations pause when the card is off-screen.
### ExchangeSection / CodeChip (module 19125)
* Market tabs (VI: Forex first; EN: Crypto first). Crypto group in VI shows the "not available" notice.
* Vertical tablist of brokers (arrow/Home/End keys), card shows KPIs (forex: max rebate parsed from the `hi` row,
  payout, paid-to; crypto: every non-empty row), platforms, Quick Guide with **fresh/have tabs shared by all cards of the
  group**, video guide dialog (youtube-nocookie, autoplay iframe injected on open, removed on close), "Backcom App" rows
  with the "Why Backcom App?" dialog, link-type picker dialog when a broker has ≥2 links, referral-code chips
  (copy → "Đã Sao Chép"/"Copied" for 1600 ms), `bc-cf` copy rows inside guide HTML.
* "Have" tab: when links carry distinct IB numbers (or codes that appear in the guide text) a link-type radio rewrites
  every occurrence of the other codes in the guide to the selected one (pre-rendered as variants; resets to the `best`
  link when a card is reopened); `openNew` brokers show a box that switches back to the fresh tab.
### CompareRows (30164)
Lots radiogroup 10/50/200 (default 50, arrow keys), uses the first forex broker's perLot: monthly, `≈ yearly`, `Bỏ lỡ ≈`.
### Others
StickyCta (947): mobile only, visible when the hero is out of view and `#san` is not in view. TwTrack (93616): on
≥1024 px without reduced motion, each column clones its cards until it is tall enough and scrolls by `--tw-shift`
at `speed` px/s (26/20/30), paused on hover. CountUp (9753): 1400 ms ease-out when ≥40 % visible (skipped if already
visible >1.2 s after load). FAQ: first open, items 7–14 behind "Xem thêm 8 câu hỏi" (button hides after use).
RevealRoot (55355) + SpotlightRoot are implemented by T0's core.js; home.js only runs its own reveal if core has not.
Latest posts: the homepage uses T5a's `src/data/{lang}/posts` when every snapshot slug exists, else the source snapshot.

## Forms
* ConsultForm (module 19052, /dang-ky-hoan-phi) and PartnerForm (61547, /partner) both `POST /api/consult`
  (same-origin, JSON: name, email, phone, telegram, exchange, website (honeypot), locale, source, page, fillMs).
  Client validation copied 1:1 (name ≤80 & no URL, email regex, phone 6–15 digits, telegram ≤64). 201/200 → redirect to
  the thank-you page (consult) / success panel (partner); 422 → field errors (+ "too fast" when `fillMs` rejected);
  429 → too many; else "failed". PartnerForm waits until ≥2.1 s after load before sending.
* `OPTIONS https://backcom.io/api/consult` returns 204 **without** `Access-Control-Allow-Origin`, so cross-origin posting is
  impossible. The rebuild posts to same-origin `/api/consult` (form `action`), which works once deployed behind the same
  API; on the static preview it shows the source's "failed" message.

## Other pages
* Legal (privacy/terms/cookie/risk): semantic `bc-ldoc` documents; print button → `window.print()` (PrintButton 5168); TOC is plain anchor links (no scroll-spy on the source).
* Brand assets: CopyButton (76343) copies hex/text, label → "Đã Chép"/"Chưa Chép Được" for 2 s; downloads are local copies
  of `/brand/kit/*` incl. the 3 MB zip.
* Community: Telegram posts, subscriber counts and YouTube videos are rendered server-side by the source (no client API),
  snapshotted here. TikTokFeeds (4383) injects creator `blockquote.tiktok-embed` for every channel + `tiktok.com/embed.js`
  on first click.
* /vi/forex: legacy Elementor page (ElementorRuntime 23535). Carousel: 3/2/1 slides (≤1024/≤767 px), gap 30/20 px,
  right offset 80/50 px, autoplay 5 s (pause on hover / after interaction / hidden tab), loop to start at the end,
  bullets = slides. `#elementor-action…popup:open` links open the "Chọn Link Backcom HFM/ECMarkets/Ultima" popups.
* h1 letter-spacing: the source's unlayered `:where(h1){letter-spacing:-.015em}` beats utility tracking but not component
  rules (`.bc-ldoc-titlerow h1`, `.bc-seo-page h1`) — T0 made it `!important`, so T1 re-asserts those two with `!important`.
