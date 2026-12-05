# XM and Vantage: automated commission / client data (research 2026-12-05)

Goal (same as the Exness Partnership API work): (1) know automatically that a customer's account is under our IB, ideally
the moment they register through our link, and (2) get daily commission per account into the wallet without the owner
importing reports by hand.

Partner details: XM IB code **DOITACSAN** (IB link https://affs.click/fd5EX → `clicks.affpip.com/c?c=723645&l=vi&p=0`),
XM client code **BACKCOMTRADER**; Vantage code **backcomtrader**, `affid=MzIzNjAxODY=` (base64 of IB **32360186**).

## Answer in one table

| | XM | Vantage (IB program, what the owner has) | Vantage CPA / Hybrid (Cellxpert) |
|---|---|---|---|
| Public partner / reporting API | **No public docs.** XM's partner help centre says "Yes, we allow API integration for partners" and "Yes, we allow Webhook integration": given on request by the Partner Relations Manager, spec not published | **No.** IB Portal only (web reports, no API, no postbacks documented) | Cellxpert "Affiliate API" exists (per account, rate-limited, key from the affiliate dashboard's API settings when the operator enables it); spec not public |
| New-client data (account no., e-mail, sub-ID) | Webhook on request (contents unknown). XM e-mails the partner on **every** new client registration; Partners Platform → Reports → **Trader List** | IB Portal → IB Accounts / client list; no push | Registrations report; S2S postbacks on registration / FTD with the **`[afp]`** sub-ID macro |
| S2S postback with our sub-ID | Webhook "yes" (ask which events and whether a sub-ID parameter from the tracking link is echoed) | Not documented for the IB portal: ask the IB account manager | **Yes** (`afp` on the tracking link, `[afp]` in the postback; also `[TrackingCode]`, `[CommissionAmount]`, `[DepositId]`, `[IsoCountry]`) |
| Scheduled report e-mails | Not documented (only the per-registration notice) | Not documented | Not documented |
| Commission timing | "Commissions are calculated on a daily basis"; paid daily above USD 5 | Rebates credited the day after the client closes a trade | CPA per qualified client |
| Report to import today | **Reports → Lot Rebate Statistics** → time frame → RUN REPORT → export (per-client detail: Reports → Trader Transactions) | **IB Portal → Rebate Report** → account number(s) + dates → Apply → export | (n/a for rebates) |

## XM: evidence

Official XM Partners help centre (partners.xm.com/help-center, read 2026-12-05; the pages render client-side):

- Tools and Technology: "Does XM allow APIs integration for partners?" → "Yes, we allow API integration for partners."
  "Does XM allow Webhook integration?" → "Yes, we allow Webhook integration." "Does XM have a connection with
  AppsFlyer?" → CPL works with AppsFlyer. The marketing page partners.xm.com/advantages: "secure API integrations,
  including Appsflyer and Webhooks". No developer page, endpoint list or auth scheme is published.
- Tracking: "We always notify you via email when a client opens an account using your referral link, partner code or
  clicks on one of your banners … navigate to the 'Traders List' … pull a report … 'Unique New Depositing Clients' …
  'Trader Transactions' report."
- Reports menu paths (quoted steps): Reports → **Trader List** (Report dropdown → Unique New Depositing Clients → RUN
  REPORT); Reports → **Trader Transactions** (time frame or one MT4/MT5 ID → RUN REPORT); Reports → **Lot Rebate
  Statistics** (time frame → RUN REPORT). Clicks/conversions: **Campaigns** tab.
- Payments: "Commissions are calculated on a daily basis"; XM pays daily once the amount reaches USD 5.
- "Only accounts opened via your Partner Referral Link are tracked under your ID" (extra accounts opened later by the
  same client are not linked unless opened through the link) — matters for the auto-link logic.
- XM also has a native **Traders Rebate** feature (the partner gives clients a share of the rebate directly, revenue-share
  clients only). Not used by BackComTrader (we pay from our wallet), noted for the owner.
- Tracking links: `affs.click/<code>` → `clicks.affpip.com/c?c=<partner campaign>&l=<lang>&p=<page>`. Whether extra
  parameters (a sub-ID) are carried to the webhook is not documented: must be asked.

## Vantage: evidence

- Partner FAQ (partners.vantagemarkets.com/faq) and help centre (global.vantagehelpcenter.com, Zendesk API read
  2026-12-05): IB links in "IB portal → IB management → IB links"; "IB rebates are paid the day after one of your
  referred clients closes a trade"; clients under the link are visible in the IB portal's reporting tools.
- "How can IB partners monitor client trading activities?": IB portal → **Rebate Report** → select account number(s) and
  dates → **Apply**.
- "How IB Rebates Are Calculated and Credited": the rebate history "typically shows processed dates, client accounts,
  traded lots, commission amounts, and rebate statuses" (the column set our fixtures use).
- IB Portal guide (partners.vantagemarkets.com/affiliate-resources/blog/ib-portal-guide/, Dec 2025): sections
  Dashboard, **IB Report** (rebates per client, volumes, registration/funding trends), **IB Accounts**, Funds, Referral
  Links. No API, export automation or postback mentioned.
- CPA affiliates: "track your performance … directly through CellXpert … Reports → Registration / Leads / Earnings
  reports". Hybrid partners get both the IB Portal and Cellxpert. Cellxpert (cellxpert.com/product-overview,
  cellxpert.com/2025/01/affiliate-postbacks-guide): "Server-to-server postbacks per affiliate and event", "Affiliate API
  … authenticated and rate-limited per account", macros `[afp]`, `[TrackingCode]`, `[CommissionAmount]`, `[IsoCountry]`,
  `[DepositId]`, `[Transaction_sum]`. Third-party integrations (AnyTrack, Routy) confirm the `afp` sub-ID round trip and
  that the API key sits under "API settings" in the affiliate dashboard, or must be enabled by the affiliate manager.

## What we could not confirm (ask the partner managers)

1. XM: webhook events (registration? FTD? KYC?), payload fields (MT login, client e-mail, country, our sub-ID), HTTP
   method, retries; whether the XM API gives per-account daily lot rebates (that would replace the file import).
2. XM: which tracking-link parameter is echoed back in the webhook (e.g. `&sub1=`), so each BackComTrader user can get a
   personal link.
3. Vantage IB: any postback / API for the IB portal, or a scheduled daily Rebate Report e-mail; otherwise whether the
   owner's account can be switched to **Hybrid** (IB portal + Cellxpert), which brings postbacks with `afp`.
4. Exact export column headers of XM "Lot Rebate Statistics" and Vantage "Rebate Report" (no public screenshot). Our
   importer recognises the likely names (below); the first real export confirms it.

## Recommendation

**XM** — ask the Partner Relations Manager for the API + webhook (message in docs/KEYS.md §5.4). Until then: use the
**report mailbox** (forward the Lot Rebate Statistics export, or ask XM for a scheduled e-mail) and the existing manual
import. When XM answers with a webhook spec: set it to our postback URL (built, dormant) and the sub-ID parameter in
`XM_SUBID_PARAM`; when the API spec arrives, a daily sync adapter can be added on the Exness pattern.

**Vantage** — ask the IB account manager whether the IB portal has an API / postback or a scheduled report, and ask
for Hybrid (Cellxpert) if it does not: Cellxpert postbacks with `afp` give automatic registration matching today with
the endpoint already built (`VANTAGE_SUBID_PARAM=afp`). Commission stays on the Rebate Report export → report mailbox.

## What was built (all dormant until configured)

| Piece | Files | Turns on with |
|---|---|---|
| Postback / webhook receiver, auto-link (sub-ID = user's referral_code, else verified e-mail) → link "chờ duyệt" + "Đã xác minh" badge, auto-approve toggle per broker (default OFF), user + admin notified, unmatched clients listed for invitation, rematch after sign-up | server/integrations/partner-postback.mjs, server/routes/partner-reports.mjs | `XM_POSTBACK_TOKEN` / `VANTAGE_POSTBACK_TOKEN` (xm-setup.mjs / vantage-setup.mjs) |
| Personal referral links per user (`GET /api/user/partner/links`) | partner-postback.mjs `linkFor` | `XM_SUBID_PARAM` / `VANTAGE_SUBID_PARAM` |
| Report mailbox: IMAP (TLS) + MIME reader, sender allow-list + SPF/DKIM/DMARC check, broker + period detection, dry-run preview with the manual importer, owner notified (Telegram + e-mail), import only with the e-mailed root code (same bound as a manual import, idempotency key `aff:{exchange}:{uid}:{from}:{to}`), refuses a file already imported | server/lib/imap.mjs, server/lib/mime.mjs, server/integrations/report-inbox.mjs, job `report_inbox` (15 min) | `REPORT_INBOX_USER` + `REPORT_INBOX_APP_PASSWORD` (same setup scripts) |
| Importer aliases for XM / Vantage headers; an earnings column ("Rebate", "Lot Rebate", "IB Commission", …) wins over a plain "Commission" (which can be the client's own trading commission); "… Status/Type/Date" columns are never taken as amounts | server/services/affiliate.mjs; fixtures server/test/fixtures/partner-reports/*.csv | always |
| Admin: mailbox card + "Xem & nhập" + auto-approve switches + unmatched clients on Affiliate Import; "Đã xác minh" badge on forex links | assets/js/admin/screens/finance.js, customers.js | static deploy |
| Tests (fake IMAP server, recorded-style headers, postbacks, setup script) | server/test/partner-reports.test.mjs | — |

Sample headers used by the fixtures (reconstructed from the help-centre wording, not real exports):
XM `Login, Client Name, Country, Account Type, Lots, Lot Rebate (USD)` and
`Date, Login, Ticket, Symbol, Type, Volume (Lots), Commission (USD)`; Vantage
`Processed Date, Client Account, Name, Traded Lots, Commission Amount, Rebate Status` and
`Account Number, Name, Account Type, Currency, Traded Lots, Commission, Rebate (USD)`.

## Sources

- XM Partners help centre: https://partners.xm.com/help-center (categories tools-and-technology, partners-platform,
  partners-payments, commissions-and-earnings); https://partners.xm.com/advantages
- Vantage: https://partners.vantagemarkets.com/faq/ ; https://partners.vantagemarkets.com/hybrid-partnership/ ;
  https://partners.vantagemarkets.com/affiliate-resources/blog/ib-portal-guide/ ;
  https://global.vantagehelpcenter.com/hc/en-us/articles/11253572602639 (monitor client trading) ;
  https://global.vantagehelpcenter.com/hc/en-us/articles/18166026860303 (rebates calculated and credited) ;
  https://global.vantagehelpcenter.com/hc/en-us/articles/11253414866959 (CPA reports in CellXpert)
- Cellxpert: https://www.cellxpert.com/product-overview/ ; https://www.cellxpert.com/2025/01/affiliate-postbacks-guide/ ;
  third-party: https://readme.anytrack.io/docs/cellxpert , https://routy.app/docs/connecting-via-api---cellxpert
