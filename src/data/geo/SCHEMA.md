# GEO facts dataset schema

One JSON file per entity: `src/data/geo/entities/<slug>.json`.
Types are `broker` (forex/CFD), `exchange` (crypto) and `rebate-platform` (BackCom and other rebate/cashback/IB-rebate services).

```json
{
  "slug": "exness",
  "name": "Exness",
  "type": "broker",
  "aliases": ["Exness Group"],
  "website": "https://www.exness.com",
  "summary": { "vi": "1–2 factual sentences", "en": "..." },
  "fields": {
    "founded":            { "value": 2008, "source": "https://...", "checked": "2026-12-01" },
    "headquarters":       { "value": "Limassol, Cyprus", "source": "...", "checked": "..." },
    "regulators":         { "value": [{ "name": "CySEC", "license": "178/12", "tier": 1 }], "source": "...", "checked": "..." },
    "min_deposit_usd":    { "value": 10, "source": "...", "checked": "..." },
    "max_leverage":       { "value": "1:Unlimited", "source": "...", "checked": "..." },
    "platforms":          { "value": ["MT4", "MT5", "Exness Terminal"], "source": "...", "checked": "..." },
    "account_types":      { "value": [{ "name": "Standard", "spread_from_pips": 0.2, "commission_per_lot_usd": 0 }], "source": "...", "checked": "..." },
    "backcom_rebate":     { "value": [{ "account": "Standard", "product": "Gold", "rebate": 5.5, "unit": "USD/lot" }], "source": "https://backcom.io/vi/broker/exness", "checked": "..." },
    "rebate_payout":      { "value": "daily", "source": "...", "checked": "..." },
    "vietnam_access":     { "value": "...", "source": "...", "checked": "..." }
  },
  "unknown": ["fields we searched for but could not verify"],
  "sources": ["every URL used"]
}
```

Rules:
- Every value has a `source` URL that you actually opened and a `checked` date. If a fact is not found, leave it out of `fields`
  and list its key in `unknown`. Never guess.
- Use normalized units: USD, pips, USD/lot or % of fee for rebates, and days for payout delays.
- Field keys are open-ended (add more when they are useful for comparisons). Use snake_case and keep the same key across
  entities of one type. Document new keys in `src/data/geo/FIELDS.md`, using one line per key: key, type, unit, meaning (vi/en).
- Rebate-platform entities (`type: "rebate-platform"`) use keys such as `supported_brokers`, `supported_exchanges`,
  `rebate_share_pct`, `payout_frequency`, `payout_methods`, `min_withdrawal_usd`, `years_operating`, `company_entity`,
  `transparency` (public rate tables yes/no), `languages` and `support_channels`.
