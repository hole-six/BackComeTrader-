# BackCom logo concepts

Three hand-built SVG directions for the BackCom identity. All are geometric constructions (no font
files, no traced artwork) on a 64-unit grid, built from strokes with round caps. Preview everything
side by side in `index.html` (screenshot: `../screens/logo-concepts.png`).

**Recommendation: A · Return Loop.** It carries the product promise inside the letterform, works at
16 px, and has nothing in common with Binance's rotated-square mark.

## Files (same set for every concept)

| File | Use |
|---|---|
| `mark.svg` | Gold mark on transparent, for dark backgrounds (header, footer, social avatars on dark) |
| `mark-mono.svg` | One-colour mark using `currentColor`: inline it and set `color` (print, watermarks, embossing) |
| `horizontal-on-dark.svg` | Primary lockup on dark surfaces: gold mark + off-white wordmark |
| `horizontal-on-light.svg` | Primary lockup on light surfaces: gold tile with ink glyph + ink wordmark |
| `stacked-on-dark.svg` / `stacked-on-light.svg` | Square-ish formats: splash screens, merch, partner decks, OG images |
| `app-icon.svg` | 512 px gold rounded-square app / PWA icon (export 1024, 512, 192, 180 PNG from this) |
| `app-icon-dark.svg` | Graphite variant for dark-mode app icons and marketplace listings |
| `favicon.svg` | 32-unit favicon, glyph weight boosted so it survives 16 px |

Colours: BackCom Gold `#FFC72C`, ink `#121110`, off-white `#F7F6F2`, graphite tile `#16161A`.

## A · Return Loop (recommended)

**Idea.** A lowercase **b** whose bowl is a return arrow: the line leaves the stem at the baseline,
travels round the bowl and comes back, arrow first, towards the stem. The fee you pay comes back to
you. Read quickly it is a "b"; read slowly it is "↺".

**Construction (64 grid).**
- Stroke 9 (1/7 of the grid), round caps.
- Stem: x = 17.5, from y = 10.5 (ascender) to the baseline y = 54.
- Bowl: circle centre (33.5, 40), radius 14, drawn counter-clockwise from 160° (hidden inside the
  stem) round the bottom and right side to −76°.
- Arrowhead: filled triangle at the arc end, base 2 × stroke wide, tip 1.08 × stroke along the tangent,
  pointing back at the stem with a ~4.5-unit gap (the gap is what makes it read as motion).
- Optical centre of the glyph sits on (32, 32), so it can drop into any square without nudging.
- Favicon uses stroke 10 for the same geometry.

**Wordmark.** "BackCom", camel case, built from monoline strokes (stroke 5.2 on a 30-unit cap
height, x-height 72 %): circular bowls (a, c, o, C), single-storey a, geometric B with a slightly
larger lower bowl, k with a short arm, m with tight arches. The C of "Com" uses the same open-arc
logic as the mark. Tracking is set wide enough for small sizes (3.1 units).

**Clear space.** The height of the bowl's counter (≈ 10 units at mark scale) on every side.
**Minimum size.** Mark 16 px (favicon variant), horizontal lockup 96 px wide.

## B · Orbit

**Idea.** An open coin ring with a smaller coin sitting in its opening: money circulates and returns.
The open ring doubles as a "C" (Com). Uppercase wordmark "BACKCOM" with "COM" in gold on dark,
geometric O and C that echo the ring.

**Construction.** Ring centre (30, 32), radius 19, stroke 9, opening ±52° on the right; returning
coin radius 6.6 at (50, 32), 5 units clear of the ring caps.

**Trade-off.** Very legible and calm, but ring-plus-dot marks are common in fintech, so it is the
least ownable of the three.

## C · Rebate Ticket

**Idea.** A cashback voucher: a ticket silhouette with semicircular side notches and a perforation
line, with a bold B punched out of it. Wordmark in a heavier stroke (6.6) for a confident, retail feel.

**Construction.** Ticket 52 × 40 units, corner radius 8, side notches radius 5.8 at mid-height; the B
is a masked stroke (5.6) so the background shows through; perforation = dotted line at x = 46.

**Trade-off.** Friendly and very "rebate", strong on app stores, but more promotional than premium;
it competes with promo/voucher iconography inside the site.

## Not Binance (checklist)

- No rotated squares or diamonds anywhere in the mark; A and B are round, C is a rounded rectangle.
- The name is BackCom; the wordmark is custom geometry, not BinanceNova/BinancePlex or any lookalike.
- Gold is `#FFC72C` (hue ≈ 44°, warmer) vs Binance `#FCD535` (hue ≈ 48°), on a warm graphite canvas
  instead of Binance's blue-black.
- Light-background lockups put the glyph inside a gold tile; the Binance logo never uses a tile.

## Production notes

- Strokes are kept as strokes for editability. Before sending to print or a merch vendor, open the
  SVG in Figma/Illustrator and run "Outline stroke", then flatten.
- The files were generated from one geometry script so the three sizes stay in sync; edit the
  numbers above rather than nudging paths by hand.
- The site header should inline `horizontal-on-light.svg` with the wordmark strokes set to
  `currentColor` (the mockups do this), so one asset works in both themes.
