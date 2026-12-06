-- Add the owner-confirmed display rate for Exness XAUUSD once. Keep existing admin edits and defaults.
UPDATE exchanges
SET account_types = json_insert(account_types, '$[#]', json_object(
  'key', 'standard_plus', 'name', 'Standard Plus', 'per_lot_usd', 13.5,
  'note', '', 'note_en', '', 'default', json('false')
))
WHERE slug = 'exness' AND json_valid(account_types) AND json_type(account_types) = 'array'
  AND json_array_length(account_types) > 0
  AND NOT EXISTS (
    SELECT 1 FROM json_each(exchanges.account_types)
    WHERE lower(json_extract(value, '$.key')) = 'standard_plus'
       OR lower(json_extract(value, '$.name')) = 'standard plus'
  );

CREATE TABLE site_feedback (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('bug', 'idea')),
  message TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  tab TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL CHECK (locale IN ('vi', 'en')),
  created_at INTEGER NOT NULL
);
