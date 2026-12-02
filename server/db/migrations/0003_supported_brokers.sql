-- 0003: Supported brokers = only Exness, XM and Vantage (docs/DECISIONS.md "Supported brokers", owner 2026-12-02,
-- temporary; server/lib/supported.mjs mirrors src/config/brokers.mjs SUPPORTED). Brings an already-seeded live database
-- to the state a fresh seed produces (server/db/seed/build.mjs):
--   * every other venue stays in the catalogue (money history references it) but is status 'inactive', cannot be
--     connected, and loses the old site's partner links/codes;
--   * Exness carries the owner's partner link and code: https://one.toexness.com/a/bc1000, bc1000 ("Exness partner codes");
--   * XM and Vantage keep their codes (BCGLOBAL, supervip: pending owner, docs/PARTNER-CODES.md) but their links no
--     longer go through the old site's redirector ("NO backcom.io anywhere"); they open the broker site, as the public
--     site's /{lang}/go/<broker> pages do (src/config/brand.mjs PARTNER_GO).
-- Ledger, transactions, affiliate data and existing UID links are not touched. The app also re-applies the "inactive"
-- part at every start for whatever server/lib/supported.mjs (or SUPPORTED_VENUES) does not list (lib/seed.mjs).

UPDATE exchanges
   SET status = 'inactive', allow_connect = 0, ref_code = NULL, auto_link = NULL, manual_link = NULL,
       updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE slug NOT IN ('exness', 'xm', 'vantage');

UPDATE partner_codes
   SET status = 'inactive', is_default = 0, link = NULL, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE exchange_id IN (SELECT id FROM exchanges WHERE slug NOT IN ('exness', 'xm', 'vantage'));

UPDATE exchanges
   SET status = 'active', allow_connect = 1, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE slug IN ('exness', 'xm', 'vantage');

-- Exness: the owner's partner link and code
UPDATE exchanges
   SET ref_code = 'bc1000', auto_link = 'https://one.toexness.com/a/bc1000',
       updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE slug = 'exness';

INSERT OR IGNORE INTO partner_codes (exchange_id, code, label, link, is_default, status, created_at, updated_at)
SELECT id, 'bc1000', 'web', 'https://one.toexness.com/a/bc1000', 1, 'active',
       CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000
  FROM exchanges WHERE slug = 'exness';

UPDATE partner_codes
   SET is_default = CASE WHEN code = 'bc1000' THEN 1 ELSE 0 END,
       status = CASE WHEN code = 'bc1000' THEN 'active' ELSE status END,
       link = CASE WHEN code = 'bc1000' THEN 'https://one.toexness.com/a/bc1000' ELSE link END,
       updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE exchange_id = (SELECT id FROM exchanges WHERE slug = 'exness');

-- the old site's Exness code (backcomio) and redirector links: kept only as an inactive history row
UPDATE partner_codes
   SET status = 'inactive', link = NULL, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE exchange_id = (SELECT id FROM exchanges WHERE slug = 'exness')
   AND code <> 'bc1000' AND (lower(code) = 'backcomio' OR link LIKE '%backcom.io%');

-- XM and Vantage: same codes, links off the old redirector
UPDATE exchanges SET auto_link = 'https://www.xm.com/', updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE slug = 'xm' AND (auto_link IS NULL OR auto_link LIKE '%backcom.io%');
UPDATE exchanges SET auto_link = 'https://www.vantagemarkets.com/', updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE slug = 'vantage' AND (auto_link IS NULL OR auto_link LIKE '%backcom.io%');
UPDATE partner_codes SET link = 'https://www.xm.com/', updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE exchange_id = (SELECT id FROM exchanges WHERE slug = 'xm') AND link LIKE '%backcom.io%';
UPDATE partner_codes SET link = 'https://www.vantagemarkets.com/', updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
 WHERE exchange_id = (SELECT id FROM exchanges WHERE slug = 'vantage') AND link LIKE '%backcom.io%';

-- anything else that still points at the old site
UPDATE exchanges SET manual_link = NULL WHERE manual_link LIKE '%backcom.io%';
UPDATE exchanges SET tutorial_url = NULL WHERE tutorial_url LIKE '%backcom.io%';
UPDATE exchanges SET uuid_guide_url = NULL WHERE uuid_guide_url LIKE '%backcom.io%';
UPDATE exchanges SET website = NULL WHERE website LIKE '%backcom.io%';
UPDATE partner_codes SET link = NULL WHERE link LIKE '%backcom.io%';
