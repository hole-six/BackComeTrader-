# Home v2: BackComTrader identity pass (2026-12-01)

**Why.** The owner said the homepage was "too similar" to backcom.io. A later scope change asked for upgrades only, not a
redesign. So the layout, the section order, the components and every function stay as they were. Each change below adds
detail, depth or BackComTrader's own voice. None of them is a sideways swap.

## What changed

**Header** (CSS only, plus Muse icons in the mega menu; works on every page)
- The glass bar has a gold hairline with a soft glow along its bottom edge.
- The current page gets a gold-tinted pill. Hovering a nav item draws a gold underline that grows from the centre. An open
  menu keeps its glass pill. The logo is 29 px tall at 1280 px and wider.
- The language switcher is a smaller, rounded pill. The flag and the name follow the same breakpoint rules as before
  (parity HS-057).
- "Đăng Nhập" / "Log In" is a gold-gradient pill with an inner highlight and a glow. It has a pressed state.
- Scrolled state: the bar shrinks by 8 px and its glass gets denser and more blurred. This runs on a scroll-driven CSS
  animation, so it needs no JS. Browsers without `animation-timeline` and users with reduced motion get the static bar.
- The mega menu has a gold hairline on top. Each feature item shows its Muse 3D icon (Crypto, Forex, VIP, Promotions,
  Copy Trading, LamboEA, every tool, Chart, Library, Contact, Partner, Check Backcom, App & Bot). Small glyphs stay SVG.
- The mobile drawer matches: a gold hairline, row separators, a gold marker on the current page, and a gold rule beside
  an open group.

**Home**
- New hero copy in BackComTrader's voice. It has the same structure and length as before (gradient line + block line),
  so the layout does not shift.
  - VI: "Hoàn Phí Forex / Mỗi Lot Đều Quay Về Ví Bạn"
  - EN: "Trading Rebates / Paid Back On Every Lot"
  - The sub line is rewritten in both languages.
  - The eyebrow is now "10K+ trader chọn BackComTrader" / "10K+ traders choose BackComTrader".
  - CTAs, their destinations and their tracking hooks are unchanged.
- The hero stats are now three quiet glass cards with Muse icons (bc-ic-brokers / bc-ic-coins / bc-ic-community). The
  values still come from data (partner count 19+).
- The broker network tree is kept and refined:
  - The card has a gold edge and a top wash.
  - The selected broker chip gets a gold ring and glow around its logo, and the other chips lift on hover.
  - The flow pulse on the active line is brighter and glows gold.
  - The BackComTrader node has a breathing gold halo, which pauses off-screen like the rest of the tree.
  - The result figure uses the number face, with a soft glow in dark mode.
  - The formulas, rates, markup hooks and JS are untouched.
- The 3 steps use the Muse step icons (bc-ic-step-register / step-link / step-receive) in a larger tile, and the step
  number is now a pill.
- New "BackComTrader Hub" section, placed after the 3 steps. It has six cards with Muse icons, all pointing at routes
  that exist in this build:
  - Trading Chart, `/{lang}/tools/chart`
  - Library, `/{lang}/library`
  - Trader Tools, `/{lang}/tools`
  - Rebate Comparison, `/{lang}/so-sanh-hoan-phi-cac-san`
  - Rebate Calculator, `#bc-calc`
  - AI Data Hub, `/ai/`
- Small depth upgrades on existing cards: an inset highlight, and a gold edge on an open FAQ row.

**Left out on purpose**
- The "Rebate Terminal" replacement. The scope change said to keep the tree.
- The live price ticker. Vietnamese pages carry no crypto content (project policy), so a ticker fed by Binance/Hyperliquid
  does not fit /vi. It would also add a third-party dependency to the homepage.
- The Muse hero scene behind the calculator. It was tried at two placements; both crowded the header or the card, so it
  was removed.
- No App card, because `/app` is not routed in this build.

## Files

| File | Change |
|---|---|
| `assets/css/components.css` | New section "15b. header polish", appended at the end. Sections 15-18 are untouched. |
| `src/layout/chrome.mjs` | `MUSE_NAV` / `navIcon()` map mega items to Muse icons; `megaItem` calls `navIcon(i)`. No wording changes. |
| `src/pages/home/home-v2.mjs` (new) | Helper module (default export returns no pages): `HERO_V2` copy, `statIcon`, `stepIcon`, `hubSection`. |
| `src/pages/home/home.mjs` | Small hooks: imports home-v2, applies `HERO_V2`, adds stat and step icons, inserts `hubSection`, loads `home-v2.css`. It still emits /vi and /en; no other exports changed. |
| `assets/css/pages/home-v2.css` (new) | Hero, calculator, steps and Hub styles layered over home.css. Tokens only; motion is off under reduced motion. |
| `devtools/parity-home-static.cjs` | Only HS-042's expected eyebrow changed. The change is documented at the top of the file. |
| `devtools/home-v2-shoot.cjs`, `devtools/home-v2-sec.cjs` (new) | Screenshot helpers. |

No `assets/js/pages/home-v2.js` was needed: every new effect is CSS, and the existing home.js drives the calculator.

## Screenshots (this folder)

- Before and after, `{old,new}-{vi,en}-{1440,390}-{dark,light}-{hero,full}.png`.
- Menus at 1440: `*-menu.png` and `*-menu-tools.png`. Drawer at 390: `*-drawer.png`.
- Sections: `new-vi-1440-dark-hub.png`, `new-vi-1440-light-steps.png`.
- Parity run: `parity.log`, `parity.json`.

## Parity result

`node parity-home-static.cjs --base=http://localhost:4381`: 287 PASS, 7 FAIL.

- All home obligations pass: the TV-CALC vectors (forex + crypto, volume table, keyboard, CTA/tracking, line and payout
  timings), compare, exchange picker, FAQ, sticky CTA, testimonials, hero, consult modal and forms, and chrome
  (theme, menus, drawer, language, risk/turbo/cookie bars).
- The 7 failures are not from this pass. They are HS-055 (external Telegram links on about-us, contact-us, vip, signup
  success, cong-dong) and HS-058 (`/{vi,en}/go/telegram` target). The brand-wording agent's `src/config/brand.mjs`
  (`telegramSupport/Global/Club` -> `https://t.me/backcomtradervn`) rewrote `t.me/BackcomTradingClub` and
  `t.me/TM_Backcom`. Those two checks need updating once the new Telegram handle is confirmed.

## Open items

- `chrome.mjs` changes (mega-menu Muse icons) reach other pages only after the next full build plus the GEO post-build.
  The header CSS already applies everywhere once assets are copied.
- The scrolled header state needs a browser with CSS scroll-driven animations (Chromium 115+). Elsewhere the
  bar simply stays static.
