# T0-foundation research notes (backcom.io shared chrome)

Captured 2026-12-01 from https://backcom.io/vi and /en (Next.js 16 / Turbopack, Tailwind v4).
Raw captures: `src/` (SSR HTML, rendered header/footer, CSS chunks), `js/` (JS chunks), `shots/` (src-* source, loc-* local, cmp-* stacked comparisons), `nav-*.json` / `footer-*.json` (extracted data).

## Fonts
`@font-face` lives in the main CSS chunk (3q11agw91vi-c.css), files under `/fonts/*.woff2` (not /_next/static/media).
Be Vietnam Pro 400/500/600/700 × {vietnamese, latin-ext, latin} + JetBrains Mono (one file per subset serves 400 and 500),
plus metric-override fallbacks "Be Vietnam Pro Fallback" (Arial) and "... Fallback Roboto". Copied verbatim into assets/css/fonts.css.
Source preloads 400/600 latin + vietnamese — layout.mjs does the same.

## Global CSS quirks worth knowing (ported)
- Unlayered `:where(h1){letter-spacing:-.015em}` beats every Tailwind `tracking-*`/`text-h1` letter-spacing (utilities are in @layer). So every h1 is -0.015em. base.css reproduces with `!important`.
- `:where(a,button,[role=button]).bg-cta` adds `linear-gradient(324deg,#08ffb5 0%,#8dff08 42%)` + hover `brightness(1.06) saturate(1.05)`: every CTA is lime→mint, not flat lime. Ported as `.bc-cta-bg` and baked into `.bc-btn--cta`, `.bc-login`, etc.
- `:where(h1,h2,h3){text-wrap:balance}`, global focus ring `2px solid var(--color-focus)` offset 2, buttons/summary/tab `:active` translateY(1px).
- `html{scroll-behavior:smooth;scroll-padding-top:5rem}`, `::selection{background:#8dff0847}`. No custom page scrollbar.
- Light theme = `html[data-theme=light]` token overrides (tokens.css). Logo gets `filter:brightness(.45)` in light.

## Header (MenuBehaviour, ThemeToggle — chunk 3uav081ov7jhd.js)
- Sticky `header.bc-header-veil` (top .5rem / .75rem ≥640) with a gradient veil `::before`; inner `.bc-glass-bar` max 1280, h64, radius 16, grid `1fr auto 1fr` ≥1280.
- Desktop nav ≥1024: `<details data-bcnav data-bcnav-bar>` menus. Behaviour: hover opens on fine pointers (mouseover → open, mouseout → close after 180 ms unless hovered/focused), Escape closes all and refocuses summary, pointerdown outside closes, opening one closes siblings (toggle event, capture).
- Rebates mega: left list + `.bc-subs` panel; hovering `[data-sub=crypto]` sets `.bc-mega[data-active=crypto]` (150 ms debounce once a panel is active). VI crypto panel = "Không Khả Dụng Bằng Tiếng Việt" notice linking to /en/exchange.
- Mega panel is absolutely positioned against the bar: `top calc(100%+8px); left 50%; width min(720px,100vw-48px)`.
- Theme toggle: flips data-theme, `localStorage['bc-theme']`, updates meta theme-color (#eff1ea light / #08090b dark). Inline head script applies saved theme before paint.
- Language switcher: source lists 15 locales (3-col grid). Locally only vi/en exist, so it renders the source's ≤4-locale variant (w-40 list) with targets from the page's `alternates` map, falling back to `/{lang}`.
- Login CTA → https://app.backcom.io (icon only under 340px). Lang switcher hidden under 390px, theme button moves into the drawer under 640px.
- Mobile drawer: `details[data-bcnav]` burger, glass drawer at top 4.5rem, nested `<details>` sections; Tools section has an extra "Công Cụ Giao Dịch / Trading Tools" link to /{lang}/tools.
- BackCom additions: "Biểu Đồ Giao Dịch / Trading Chart" → /{lang}/tools/chart and "Thư Viện / Library" → /{lang}/library appended to the Tools mega (2-col grid, with the source's "Mới/New" badge style) and drawer.

## Site-wide overlays (inline scripts in SSR HTML)
| piece | storage key | rule |
|---|---|---|
| Exness Turbo promo bar `#ldtb` | `bc_turbo_bar_until` | hidden 7 days after close; auto-off after 2027-04-28T23:59:59Z (class `ldtb-off` on html) |
| Disclaimer dialog `#bcdc` | `bc_disc_v1` (timestamp) | shown if older than 30 days; Esc/OK closes; focus trap |
| Risk bar `#bc-rb` | `bc_riskbar_v1`='1' | fixed bottom; sets html padding-bottom + `--bc-rb-h` via ResizeObserver |
| Cookie consent (React, client) | `bc_consent_v1` `{rev:2,ts,analytics,marketing}` | valid 1 year; bar waits until disclaimer is hidden; default analytics on / marketing off; footer `[data-cookie-settings]` or `#cookie-settings`/`#cai-dat-cookie` opens panel; dispatches `bc:consent` |
| Support buttons | — | Telegram / Zalo(VI) or Email(EN) / WhatsApp; under 640px collapsed behind a chat toggle (`data-open`) |
| Back to top | — | visible when scrollY > 500 |

`/{lang}/go/{telegram,zalo,whatsapp}` are 302 redirects → https://t.me/TM_Backcom, https://zalo.me/0358360365, https://wa.me/backcomio (linked directly locally).
Risk-bar link `/vi/canh-bao-rui-ro` and `/en/risk-warning` are not in the sitemap, so the local bar links to /{lang}/risk-disclaimer.
GA4 (G-8NLTVFVY00, custom "GA lite" beacon) and Meta Pixel (1043666184690051) are NOT ported: no third-party tracking in the local rebuild.

## Other page-level runtime (ported into core.js as hooks)
RevealRoot (`[data-rv]`, html.bc-rv, 70 ms stagger capped at 6, already-visible items revealed instantly), SpotlightRoot (`.bc-spot` --fx-x/--fx-y),
CountUp (number in string, ease-out cubic 1400 ms, starts at 40% visibility, vi uses `.` thousands / `,` decimals), copyText fallback (textarea + execCommand), COPIED_MS 1600.

## 404
Source 404: chip with requested path, 404 numeral, mascot `/brand/mascot-404-640.webp`, search form → `/{lang}/blog?q=` prefilled from the slug,
"Bài Nên Đọc" (3 fallback posts), partner brokers with max rebate/lot, "Mục Được Xem Nhiều Nhất" tiles, support links.
Local: /404.html (VI) swaps itself for /en/404.html when the missing path starts with /en/ (fetch + document.write, keeps the URL).
The source's path-based post suggestions are server-side; locally the fallback list is static.

## Footer
VI: 5 columns (Backcom Forex, Sản Phẩm, Về Chúng Tôi, Pháp Lý, Thông Tin) `lg:grid-cols-5`.
EN: 6 columns (adds Crypto Rebates) `xl:grid-cols-[repeat(5,1fr)_1.5fr]`. Review chips (Myfxbook, Trustpilot dark/light logos), CTA → /vi/dang-ky-hoan-phi | /en/rebate-signup,
risk warning, copyright. Social circles keep the dark `#0d0f0b` bg in both themes (as on source).
