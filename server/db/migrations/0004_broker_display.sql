-- 0004: Broker display fields (owner request 2026-12-02: "Admin must be able to edit these numbers and what is displayed").
-- The homepage Rebate Terminal, the broker hub / detail / compare pages, the header ticker, the footer chips and the /app
-- connect flow show, per broker: the headline $/lot and the account types with their $/lot, the "% of IB commission ·
-- payout cadence" line, the partner code + signup link, the IB recruitment code + link. Until now they were baked into the
-- site at build time from src/data/brokers.json. These columns hold them so an admin can edit them under exchanges.write
-- (PUT /api/admin/exchanges/:id/display, audited) and the site reads them from GET /api/public/brokers.
--
-- Columns that already existed are reused: name, logo, status (active), order_id (sort order), ref_code (partner code,
-- kept in sync with the default partner_codes row) and auto_link (signup link).
--
-- The values themselves are not written here: lib/seed.mjs backfillDisplay() fills every row whose account_types is NULL
-- from server/db/seed/exchanges.json ("display", built from src/data/brokers.json by db/seed/build.mjs) at each start, so
-- a fresh database and this live one get the same values from one source, and admin edits are never overwritten.

ALTER TABLE exchanges ADD COLUMN ib_share_pct REAL;            -- % of the IB commission paid back (display), e.g. 100, 90
ALTER TABLE exchanges ADD COLUMN payout_cadence TEXT;          -- daily | weekly | monthly
ALTER TABLE exchanges ADD COLUMN payout_time TEXT;             -- free text, VI ("Buổi trưa (UTC+7)")
ALTER TABLE exchanges ADD COLUMN payout_time_en TEXT;          -- free text, EN
ALTER TABLE exchanges ADD COLUMN ib_code TEXT;                 -- IB partner recruitment code (Exness: doitacsan)
ALTER TABLE exchanges ADD COLUMN ib_url TEXT;                  -- IB partner recruitment link
ALTER TABLE exchanges ADD COLUMN account_types TEXT;           -- JSON [{key,name,name_en,per_lot_usd,note,note_en,default}]
ALTER TABLE exchanges ADD COLUMN highlight INTEGER NOT NULL DEFAULT 0; -- optional "featured" mark on the site cards
ALTER TABLE exchanges ADD COLUMN display_aliases TEXT;         -- JSON {codes,links,ib_codes,ib_links}: earlier values the
                                                               -- static pages may still show (the site swaps them live)
