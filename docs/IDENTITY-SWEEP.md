# Identity sweep (2026-12-02): status and hand-offs

Spec: docs/DECISIONS.md, the "Owners" and "Identity sweep" entries (plus "Socials", "Telegram", "Brand wording rule" and
"Supported brokers"). This file records what the identity sweep changed and what still needs changing in areas
owned by other agents (/app, /admin, server/, the chart hub and the layout-v3 markup), which the sweep did not edit.

## Done (data, text, config)

- **Owners.** Nam Anh (co-founder & CEO) and Hà Vi (co-founder) are the founders.
  - About page team (VI + EN): Nam Anh and Hà Vi come first, with gold initials avatars
    (`assets/img/home/brand/team/{nam-anh,ha-vi}.svg`). The old leadership cards are removed: Jack Lambo (CEO &
    Founder), Thao Phan (CTO) and Bermouth (CPO). Datji stays as the content writer. The brand quote is attributed to
    "BackComTrader, the founding team", not to a person.
  - Organization JSON-LD `founder` contains two Person nodes. They are read from `FOUNDERS` in `src/config/brand.mjs`.
  - The `jack` author profile now shows Nam Anh, co-founder & CEO. The slug `/author/jack` is kept. The bio states
    only the role. Bylines in posts and on broker pages follow it, and the avatar is `nam-anh.svg`.
  - Bermouth stays as a contributor author, and his "CPO" role is now "content contributor".
  - Legal: the terms (1.1) and the privacy policy (1) say that BackComTrader is owned by its co-founders, Nam Anh
    and Hà Vi. No company number is given.
- **Domains.** `app.backcom.io` links now go to `/vi/app/...` or `/app/...` (register, login, referral, academy, or
  the app root). The cookie settings link now points to `#cookie-settings`. Legal, cookie and meta text now names
  backcomtrader.vn and the app at backcomtrader.vn/app. The footer website line shows backcomtrader.vn. robots.txt
  points to backcomtrader.vn/sitemap.xml.
- **Channels.** `@TM_Backcom`, `@BackcomTradingClub`, `@BackcomGlobal`, "Backcom.io Trading Club" and
  "Backcom(.io) Global" now read `@backcomtradervn` / "BackComTrader VN". The footer "Trading Club" link reads
  "BackComTrader VN". The visible WhatsApp handle text "@backcomio" now reads "WhatsApp" (the link opens the
  owner's WhatsApp).
- **Community page.** The follower counts of the old channels (5.598, 22,534 and 9.014) are removed.
- **Brand kit.** `backcomtrader-brand-assets.zip` is rebuilt. It contains the logo, the icon, the concept A master
  files from `assets/img/brand/`, the mascot, and a README with the gold colour and typography spec. The old lime
  kit (`backcomio-*` logo, icon and badge files and `backcomio-brand-assets.zip`) is deleted. The text "white on
  lime" is now "white on gold". The note "backcom.io is now only the website address" is corrected.
- **Media kit.** The download now ships our zip instead of backcom.io's Google Drive file. The brand copy no longer
  says "Exness Top Partner since 2024, trusted by 10,000+ traders".


## NO backcom.io anywhere (owner, 2026-12-02)

This decision supersedes the earlier "keep where factual" exceptions. Changes:

- **Safety net.** `scrubLegacy()` in `src/config/brand.mjs` and `scripts/brand/scrub-dist.mjs` run in CI as the step
  "No backcom.io guard", after the build, the GEO post-build and the AI hub mount. The scrub rewrites every shipped
  text file in dist/ (HTML, Markdown twins, llms, sitemaps, JSON, JS, CSS, the AI hub):
  - any `@backcom.io` address becomes backcomtrader.vn@gmail.com;
  - old social URLs become ours;
  - `go.backcom.io/<broker>` becomes `/{lang}/go/<broker>`;
  - `app.backcom.io/...` becomes `backcomtrader.vn/{vi/}app/...`;
  - other `backcom.io` URLs become `backcomtrader.vn`;
  - the name "Backcom.io" becomes BackComTrader.

  The step prints the residual count. The generic word "Backcom" is left untouched.
- **Broker signup redirects.** `/{lang}/go/{exness,xm,vantage}` (`src/pages/home/chrome-routes.mjs`) open the
  targets in `PARTNER_GO` (`src/config/brand.mjs`). Exness uses the owner link one.toexness.com/a/bc1000.
  **XM and Vantage open the broker's official site with no referral until the owner sends BackComTrader's partner
  links** (docs/PARTNER-CODES.md "Pending owner"). Change them in `PARTNER_GO` only.
- **JSON-LD.** The `alternateName: "Backcom.io"` is removed (src/lib/seo.mjs).
- **Reviews.** The footer "Independent reviews" data is emptied (nav-data `reviews: []`, empty label). The about page
  "Đánh Giá Độc Lập" block is removed. The home testimonials wall loses its Myfxbook and Trustpilot links and every
  testimonial that names Backcom or BackComTrader: VI goes from 7 to 4, EN from 16 to 13.
- **Brand assets.** The "Backcom.io = old name" row is removed. The mascot files are renamed
  `backcomtrader-mascot-*`, the broker-page icon is now `backcomtrader-icon-gold.svg`, and no `backcomio-*` kit
  file remains.
- **AI hub.** src/data/geo/entities/backcom.json is now BackComTrader's own entity. It holds owner-confirmed facts
  only: 3 brokers, contacts, socials, and the owners in the summary.
  - Every other entity loses each fact sourced from backcom.io (the BackComTrader rebate tables and payout terms
    captured there), its backcom.io source URLs, its backcom.io notes and its summary sentences that name it.
  - In scripts/geo/generate.mjs, the name-disambiguation Q&A says BackComTrader, the hub base is
    https://backcomtrader.vn/ai/html, and BackComTrader's empty "trust" record is skipped.
  - Regenerated and validated: OK, 0 "backcom.io" in ai/.

## Hand-offs (not edited by the sweep)

The CI scrub already removes backcom.io from what ships. The items below should still be fixed at the source.

### /app (app builder)
- i18n strings say "Open app.backcom.io in Chrome / Safari" (install guide). App docs mention `support@backcom.io`,
  "Full page on backcom.io" and "Chỉ link backcom.io". Comments in assets/js/app and assets/css/app name
  app.backcom.io.
- `?skin=source` loads app.backcom.io's colour tokens (parity tool). The owner decision says nothing may refer to
  backcom.io: rename it or keep it internal (not shipped).
- The `assets/js/app/accounts.js` VN_ONLY regex still lists `0358`.

### /admin (admin builder)
- `/admin/integrations/keys` describes "app.backcom.io's admin" and "the backcom.io site key".

### server/
- Only comments mention app.backcom.io. The seed `server/db/seed/exchanges.json` may still hold go.backcom.io links:
  rerun its build from src/data/brokers.json once the XM and Vantage links exist.

### Shared JS (layout / core owners)
- `assets/js/core.js` and `assets/js/pages/brokers.js` recognise app.backcom.io / go.backcom.io hostnames for click
  tracking (app_open, broker_signup). Signup links are now `/{lang}/go/<broker>`, so track those paths instead.
- `assets/js/pages/blog.js` account-checker fallback CTA builds `'https://go.backcom.io/' + broker`. After the dist
  scrub it becomes `https://backcomtrader.vn/` + broker, which does not exist. Use `'/' + L + '/go/' + broker`.

### Layout v3 (header/footer markup)
- The footer trust strip (`.bc-ft3-trust`) now has an empty label and list. Hide it when `f.reviews` is empty.
- `src/layout/chrome.mjs` support FAB fallback `mailto:support%40backcom.io` should use `BRAND.email`.

### Owner input needed
- XM and Vantage partner links (see above), and XM's code `BCGLOBAL`, Vantage `supervip` and IB numbers, which are
  the old site's.
- About page "journey" and home stats ("1,000 first users → 10,000+ traders", "founded 2024, Exness Top Partner")
  are backcom.io's history. Replace them with BackComTrader figures or remove them.
- Community page: the "Lambo Club Forex Channel" invite card and the "Tin Mới Trên Kênh" feed of posts captured from
  the old channel.
