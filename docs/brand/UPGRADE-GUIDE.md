# Site-wide "refine, don't redesign" upgrade guide (owner rule, 2026-12-01)

The owner's words: "Every page should get a bit more beautiful. Whatever is already perfect should become even more
perfect, because right now it looks quite good but quite similar to other sites."

## Goal
Keep every page's layout, section order, content and functions. Make it distinctly BackComTrader and visibly more
premium through tasteful upgrades. Every change must be an upgrade, never a sideways swap. If a change is not clearly
prettier, do not make it.

## Shared design language (use consistently on all pages)
- **Surfaces:** cards get a subtle depth stack:
  - a 1px inner highlight on top (`inset 0 1px 0 color-mix(in srgb, var(--color-ink) 6%, transparent)`);
  - a soft ambient shadow;
  - a hairline border in `--color-hairline`;
  - on hover, a faint gold edge (`color-mix(in srgb, var(--color-accent) 35%, var(--color-hairline))`) plus a 2px lift
    (transform only, 160ms, `--ease-out`).
- **Gold accents:** use them sparingly.
  - A thin gold hairline or gradient divider at the top of a hero or feature block.
  - A gold glow only behind a single focal element per section.
  - Gold text only for key numbers.
- **Feature icons:** use the Muse 3D icons (`assets/img/icons3d/*-256.webp`, see docs/brand/muse/MAPPING.md) wherever a
  section has a feature, step, category or empty-state slot of 40px or more. Small glyphs (24px or less) stay SVG.
- **Typography:**
  - Use the tighter heading tracking already in base.css.
  - Numbers in tables, KPIs and prices use tabular figures (`font-variant-numeric: tabular-nums`).
  - Section eyebrow labels are small caps in `--color-ink-4` with a short gold bar before them.
- **Rhythm:** one consistent vertical rhythm between sections: 96px desktop, 64px tablet, 48px mobile. Keep line
  lengths at 72ch or less for prose. Align cards to an 8px grid.
- **Tables:** sticky header with a glass background, zebra rows at 3% ink, row hover, right-aligned numbers, and a
  highlighted best value per column (factual, e.g. the highest rebate). No self-scored ratings.
- **Interactive states:** visible focus ring (gold, 2px offset); hover, active and disabled for every control;
  skeleton shimmer for loading data; friendly empty states with a Muse icon.
- **Motion:** reveal-on-scroll is already in core.js. Keep it subtle (8px translate plus fade). Respect
  `prefers-reduced-motion`. No motion longer than 300ms, except an intentional hero accent.
- **Mobile:** touch targets of 44px or more; sticky CTAs must not cover content; tables scroll horizontally inside
  their card with a fade edge; no page-level horizontal scroll at 375px.
- **Both themes:** check dark and light. In light theme gold is a fill or border, and gold text uses #805B00 (AA).

## Hard rules
- Do not change routes, content facts, partner codes, links, formulas or the behaviour covered by parity suites.
  Re-run the area's devtools/parity-*.cjs and keep it green.
- Prefer CSS changes in the area's own page stylesheet. Change markup only where an upgrade needs it, and keep it
  minimal.
- Other agents edit text (brand wording) and images (artwork) in parallel: re-read a file right before editing it and
  never revert others' changes.
- Before and after screenshots at 1440 and 390, dark and light, go in `docs/research/upgrade/<area>/`.
