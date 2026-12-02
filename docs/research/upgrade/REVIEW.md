# Upgrade consistency review (2026-12-02)

This review checks that the six area upgrades (brokers, promos, tools, blog, static, chart+library), the header/home pass and
the unowned /ai/ hub read as one design language. It follows docs/brand/UPGRADE-GUIDE.md and BRAND.md. The review only
aligns the few values where areas had drifted apart; it does not redesign anything.

**Method**
- The review waited until dist/ had been unchanged for 5 minutes (only the /app agent was still building), then rebuilt
  each area with `node build.mjs --only=<area>`, one at a time, and served dist/ on port 4399.
- `devtools/upgrade-review-probe.cjs` reads computed styles on 16 key pages: depth stacks, radii, eyebrow bars, table
  headers, zebra, h2 sizes and horizontal overflow, at 1440 and 390, dark and light.
- `devtools/upgrade-review-probe2.cjs` lists every large figure (22px and up) with the face that renders it, plus the
  gaps between sections.
- Screenshots: `devtools/upgrade-review-shots.cjs` (19 pages × 1440/390 × dark/light, in `review/after/`).
- Contact sheets: `devtools/upgrade-review-contact.cjs` (before/after first screens) and `devtools/upgrade-review-fixes.cjs`
  (element-level before/after of this review's own fixes).

## Contact sheets

| Sheet | What it shows |
|---|---|
| `contact-1440-dark.png`, `contact-1440-light.png` | First screen of 18 key pages before the upgrade and after it plus this review, at 1440 |
| `contact-390-dark.png`, `contact-390-light.png` | The same at 390 |
| `contact-fixes-dark.png`, `contact-fixes-light.png` | 13 element crops, each before and after this review's CSS. The "before" is the same build with the review blocks cut off. |

The "before" shots come from each area's own `before/` folder, taken at the start of its pass. Home uses the QA snapshot
(`qa-visual/shots`) because no area took one. The /ai/ ranking page uses `review/before/` (the old hub.css). Header
differences in the 1440 sheets come from the header/home agent's work.

## What was already consistent (no change)

| Language element | State across areas |
|---|---|
| Card depth stack | Every area uses a 6% ink 1px inner highlight, a soft two-layer ambient shadow and a hairline border in dark theme. Brokers, promos, tools and static switch to a white highlight in light theme. |
| Hover on clickable cards | A faint gold edge (accent 35% into hairline) and a 2px lift, transform only, about 160ms with `--ease-out`, off under reduced motion. Home's hub cards lift 3px over 220ms (`--ease-out-expo`). That is the home agent's hero motion and is left alone. |
| Focus ring | A global 2px `--color-focus` outline with 2px offset (base.css). Brokers and promos repeat it at higher specificity, with the same values. |
| Section rhythm | Brokers (hub, detail, compare), promos (Turbo, LamboEA, bonus), tools, static and partner all measure 96px between sections at 1440, with 64 and 48 below that. The blog, library and chart are app or listing layouts and keep their own spacing. |
| Radii | Cards are 16px (radius-2xl) and hero panels are 24px everywhere. Turbo/LamboEA keep 22px and the library keeps 12px widgets. These are backcom.io geometry, which DECISIONS.md says to keep. |
| Muse 3D icons | They are used in every feature, step, category and empty-state slot of 40px or more. Small glyphs stay SVG. |
| Gold top hairline | There is one per focal block in every area (hub KPI, spotlight, gauge, TL;DR, CTA band, book hero, and so on). |
| Mobile | No page-level horizontal scroll at 390 on any of the 16 probed pages. Tables scroll inside their card with a fade edge. |

## Inconsistencies found and fixed

All fixes are appended as a labelled "consistency review (docs/research/upgrade/REVIEW.md)" block at the end of the owning
area's stylesheet. Each one is easy to find and revert, and no area rule was rewritten in place.

| # | Inconsistency | Fix | File |
|---|---|---|---|
| 1 | **Eyebrow bar.** Brokers, tools and static used a 16 × 2px solid gold bar. Blog used 14px in deep gold. Promos used a 20px fading gradient with .1em tracking. Home used gold text with an 18 × 1px or 24 × 1px line. | One eyebrow everywhere: ink-4 small caps, .08em tracking, a 16 × 2px `--color-cta` bar, and a `--color-cta-edge` bar in light theme. | blog.css, promos.css, home-v2.css, static-upgrade.css (light bar) |
| 2 | **Table column headers.** Brokers, promos, blog and legal tables used 12px/600 caps. The compare table used 12.5px/800 in ink-3. Tool article tables used 13px/600 in ink, not caps. Blog headers were ink-4. | The BRAND §6 header (12px caps, 600, ink-dim, .05em) on the compare, tool and blog tables. The sorted green rebate column on the compare page keeps its own colour from brokers.css. | brokers-upgrade.css, tools.css, blog.css |
| 3 | **Row hover.** Brokers, promos, tools and library used a neutral 6% ink. Blog, legal and the forex popups used a 6% gold tint. | Neutral 6% ink everywhere. Gold stays for the factual best value and the recommended row. | blog.css, static-upgrade.css |
| 4 | **Light-theme inner highlight.** Blog and library kept the 6% ink highlight in light theme. On white cards that draws the dark top line that the other areas had already removed. | A white highlight, `rgb(255 255 255 / .8)`, in light theme. | blog.css, library.css, library-reader.css |
| 5 | **Light-theme gold hairline.** There were four colours: plain gold at 70% (brokers, too faint on white), deep gold #805B00 (promos and blog, which reads brown), gold-600 (static) and CTA-edge #E0A800 (tools). | `--color-cta-edge` in light theme everywhere. Dark theme is unchanged. | brokers-upgrade.css, promos.css, blog.css, static-upgrade.css |
| 6 | **Key figures in three faces.** Home, tools and VIP KPIs used Inter with tabular figures, as BRAND §4 asks. Broker KPIs, rates, calculator and account cards, the bonus count, the Turbo gauge and KPIs, and two home comparison blocks used Be Vietnam Pro, which has no tabular figures. The about timeline used JetBrains Mono, which is meant for codes. | `--font-num` with `--num-features` on those figures. | brokers-upgrade.css, promos.css, home-v2.css, static-upgrade.css |
| 7 | **Off-brand hue.** The "Hoàn phí qua BackComTrader" diamond pill on broker detail pages kept the source's cyan-to-violet edge, glow and gem. It was the last non-brand hue on the broker pages. | The same pill with the same always-dark fill, now with a gold gradient edge and a gold gem (CSS `stop-color` overrides the inline SVG stops). | brokers-upgrade.css |
| 8 | **/ai/ hub tables.** They had an 8px radius, plain headers, no zebra and no focus style, unlike every other table on the site. | A 16px table card, 12px caps headers, 3% zebra, 6% row hover and a 2px accent focus ring. The change is in the generator (`scripts/geo/generate.mjs` hubCss) and in the generated `ai/html/assets/hub.css`, copied to dist. | scripts/geo/generate.mjs, ai/html/assets/hub.css |

## Left as is (deliberate or out of scope)

- **Chart menu eyebrows** use a 10px bar in `--color-accent`. That is the dense app scale, and the chart is a terminal UI with
  its own density.
- **h2 sizes** differ by page type: 36px on home and marketing pages, 30px on broker and Turbo sub-sections, 24 to 26px in
  articles, the compare page and legal pages. This follows backcom.io's own type scale, which DECISIONS.md keeps.
- **Home hub cards** lift 3px over 220ms with a gold glow. That is the home agent's hero accent; the guide allows an
  intentional hero accent.
- **Home stat and section cards** use a 4 to 5% highlight and no ambient shadow (home-v2.css). That is a lighter home
  treatment. It reads fine next to the hero, so it is left to the home owner.
- **The XM Lucky Draw block** stays dark in both themes, which is the source's own styling. The promos agent kept it on
  purpose.
- **Lime artwork** (LamboEA and compare guide screenshots, lot-size guide screenshots shown as dark images in light theme)
  belongs to the image agents.
- **/app** was not reviewed. Its agent was still building while this review waited, and it is not in the review list.

## Checks after the fixes

PARITY_PLACEHOLDER
