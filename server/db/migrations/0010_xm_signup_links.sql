-- Replace the previous XM client placeholder and the retired IB referral, preserving custom links.
UPDATE exchanges
SET auto_link = 'https://affs.click/oetd7',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE slug = 'xm'
  AND ref_code IN ('BACKCOMTRADER', 'BCGLOBAL')
  AND (auto_link IS NULL OR auto_link IN ('', 'https://www.xm.com/', 'https://www.xm.com', '/vi/go/xm', '/en/go/xm'));

UPDATE partner_codes
SET link = 'https://affs.click/oetd7',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE code = 'BACKCOMTRADER' AND is_default = 1
  AND (link IS NULL OR link IN ('', 'https://www.xm.com/', 'https://www.xm.com', '/vi/go/xm', '/en/go/xm'))
  AND exchange_id IN (SELECT id FROM exchanges WHERE slug = 'xm' AND auto_link = 'https://affs.click/oetd7');

UPDATE exchanges
SET ib_url = 'https://clicks.pipaffiliates.com/c?c=723646&l=vi&p=101',
    ib_code = CASE WHEN upper(ib_code) = 'DOITACSAN' THEN NULL ELSE ib_code END,
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE slug = 'xm'
  AND (ib_url IS NULL OR ib_url IN ('', 'https://affs.click/fd5EX'));
