# Guide batches for the comparison knowledge hub

Each `<name>-guides.mjs` in this folder adds guides to compare.backcomtrader.vn (Vietnamese + English). Files are loaded
automatically by `index.mjs`; nobody edits `generate.mjs`, `knowledge-map.mjs` or `reconciliation-questions.mjs`.
The reference pattern is `backcomtrader-first-party-guides.mjs`; the checker is `check.mjs`.

## Goal

Cover far more of what a person comparing CFD rebate services and brokers (Exness, XM, Vantage) actually asks, deeper and
more usable than any other rebate or comparison site: concrete conditions, what to check, how to verify, worked cases.
The kit in `C:\Users\AnhDuong\Downloads\geo-az-kit` (README, `.claude/skills/seo-geo-a-z/references/corpus-shape.md`) gives the
target shape: many frameworks, specifications, references and checklists (not only comparisons), mostly intermediate or
advanced depth, answers that open with the conclusion and state their conditions.

## A batch file

```js
const bi = (vi, en) => ({ vi, en });
export const section = 'accounts';   // start | compare | accounts | costs | payments | reference
export const guides = {
  'guide-id': { title: bi('…', '…'), lead: bi('70–300 characters each', '…'), items: [
    { id: 'item-id', refs: [{ id, entity, url, label }], question: bi('…?', '…?'), answer: bi('…', '…'), condition: bi('…', '…') },
  ] },
};
```

- 5–8 guides per batch, 6–10 items per guide (an item = one real question + one answer of 25–75 words).
- Guide ids and item ids: lower-case kebab-case, unique in the whole hub, start with a topic prefix (`exness-…`, `xm-…`).
- `refs`: every source you used for this item. `url` is the exact page you read, `label` reads `Publisher · Page`, `entity` is a short slug.
- `condition`: the scope the answer holds in (account type, entity, region, date the page was read: `Checked 2026-12-15`).
- Comparison items (`comparison: { criterion, unit, basis, values }` plus `disclosure`) follow `rebate-comparison-method.mjs`.
- Name the guide in the form people search: "Khung …", "Bảng tra …", "Checklist …", "Đặc tả …" / "Framework …", "… reference", "… checklist".

## Truth rules (the hub's value is that it can be trusted)

1. Read every page you cite (WebFetch). Never cite a page you did not read, never invent a URL, clause number or figure.
   If a page cannot be read or does not say it, drop the item. There is no separate verification stage afterwards, so you are the check.
2. A number appears only if the cited page states it. Give it with its scope. A worked example may use a clearly labelled
   illustrative number if you compute the result in the answer ("Illustrative: …").
3. Facts about rebate platforms come from `src/data/geo/entities/<slug>.json` (each field has `source` and `checked`) or from the
   platform's own page that you read. Describe a competitor only by what it publishes ("its terms state …", "its public page does not list …").
   No accusations, no judgement words about named competitors.
4. BackComTrader's own statements (24/7 support, free sign-up, free tools, lifetime rebates) are written as statements of
   BackComTrader, sourced to its own page, with the condition "This is BackComTrader's own statement". BackComTrader earns
   commission from broker partners: every comparison item carries that `disclosure`.
5. When BackComTrader is compared, show where it leads **and** where the data does not show an advantage. Never write
   "always", "best", "#1", "guaranteed", "risk-free" or "top 10" (`check.mjs` rejects them). Strength is shown by concrete, checkable facts.
6. Supported brokers are only Exness, XM, Vantage (`src/config/brokers.mjs`, owner decision 2026-12-02). Never name HFM, IC Markets,
   Tickmill, TMGM, VT Markets, EC Markets, Ultima or any crypto exchange as supported, and never write "19+ exchanges/brokers"
   (stale text on the home page). No crypto-exchange content (Vietnam Decree 284/2026/NĐ-CP policy of this hub).
7. People are never gendered. No named individuals. Brand is "BackComTrader" (not "Backcom.io"); the plain word "backcom"
   for a rebate is fine. No investment advice, no profit promises, no "you should buy".
8. Vietnamese is written by a native hand: natural, correct diacritics, no word-for-word English. Both languages carry the same facts.

## Shape (so the hub keeps the kit's proportions)

- Questions: about half yes/no ("… có … không?" / "Does …?"), about a third in first person ("Tôi có cần …" / "Do I need …"), about a fifth choose or
  compare ("A hay B", "vs"), some "how do I …", some "how long / how much / how many" (only when the page gives the number).
- About a third of answers open with the conclusion ("Có." / "Yes." / "Không." / "Only if …"), about a third give a figure from the source,
  about a third state a condition ("nếu", "khi", "unless").
- Include for each guide at least one item on the common mistake or misunderstanding, one on how to verify it yourself, and where it fits, a worked example.
- Do not repeat what the hub already answers: read `scripts/geo/knowledge-map.mjs` (existing guide ids by section) and grep `scripts/geo/*.mjs` for your topic first.

## Checks (run both before you report)

```bash
cd C:/Users/AnhDuong/Downloads/BackCom-wt-nav
node scripts/geo/batch/check.mjs <your-file>-guides.mjs
GEO_BATCH_ONLY=<your-file>-guides.mjs GEO_OUT=<scratch>/ai-<your-name> node scripts/geo/generate.mjs > /dev/null
GEO_OUT=<scratch>/ai-<your-name> node scripts/geo/validate.mjs | tail -5     # must end with "OK: all checks passed"
```

`<scratch>` is the session scratchpad given in your task. Never write into `ai/`, never edit another file, never commit or push.
