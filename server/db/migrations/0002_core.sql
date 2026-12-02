-- 0002: the rebate platform data model (the source app user + admin side, docs/research/rea/admin/data-model.md).
-- Conventions: times are Unix ms (INTEGER); money is INTEGER cents of USDT (2 decimals); volumes are REAL USD;
-- points are INTEGER; enums are the exact source values; JSON columns hold TEXT.

-- ------------------------------------------------------------------------------------------------ identity
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';            -- user | staff | editor | admin
ALTER TABLE users ADD COLUMN tier TEXT;                                     -- basic | vip1 | vip2 | vip3
ALTER TABLE users ADD COLUMN country TEXT;
ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN zalo TEXT;
ALTER TABLE users ADD COLUMN facebook TEXT;
ALTER TABLE users ADD COLUMN address TEXT;
ALTER TABLE users ADD COLUMN gender TEXT;                                   -- male | female | other
ALTER TABLE users ADD COLUMN birth TEXT;                                    -- YYYY-MM-DD
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN referred_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN telegram_id TEXT;
ALTER TABLE users ADD COLUMN telegram_username TEXT;
ALTER TABLE users ADD COLUMN two_factor_secret TEXT;                        -- AES-GCM sealed base32 secret
ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN two_factor_recovery TEXT;                      -- JSON array of sha256(code)
ALTER TABLE users ADD COLUMN last_login_ip TEXT;
ALTER TABLE users ADD COLUMN email_categories TEXT;                         -- JSON {weekly_report: bool, promotions: bool}
CREATE UNIQUE INDEX users_referral_code ON users(referral_code) WHERE referral_code IS NOT NULL;
CREATE INDEX users_referred_by ON users(referred_by);
CREATE INDEX users_role ON users(role);

CREATE TABLE user_bans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('ban','unban')),
  reason TEXT,
  note TEXT,
  by_id INTEGER REFERENCES users(id),
  at INTEGER NOT NULL
);
CREATE INDEX user_bans_user ON user_bans(user_id, at);

CREATE TABLE email_change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  old_email TEXT NOT NULL,
  new_email TEXT NOT NULL,
  reason TEXT NOT NULL,
  by_id INTEGER REFERENCES users(id),
  at INTEGER NOT NULL
);

CREATE TABLE view_as_tokens (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ended_at INTEGER
);

-- One-time numeric codes: withdraw OTP, whitelist OTP, 2FA e-mail code, root-admin money-op codes.
-- `bound` pins the code to the exact operation (amount, row count, target) it was issued for.
CREATE TABLE otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  bound TEXT,
  sent_to TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX otp_codes_user ON otp_codes(user_id, purpose, created_at);

-- Append-only, hash-chained admin audit log (triggers below forbid UPDATE and DELETE).
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  payload TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX audit_log_target ON audit_log(target_type, target_id);
CREATE INDEX audit_log_actor ON audit_log(actor_id, created_at);
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by INTEGER REFERENCES users(id)
);

-- ------------------------------------------------------------------------------------------------ double-entry ledger
-- Every money movement is one ledger_entries row plus >= 2 ledger_lines whose amount_cents sum to zero.
-- Accounts hold a cached balance (sum of their lines), updated in the same transaction as the lines.
-- User accounts: user:{id}:wallet (available), user:{id}:hold (withdrawals in flight).
-- System accounts: sys:cashback, sys:referral, sys:rewards, sys:adjust, sys:payout, sys:fees (they go negative/positive
-- as the mirror of user balances; the sum over all accounts is always 0).
CREATE TABLE ledger_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),
  kind TEXT NOT NULL,                         -- wallet | hold | system
  currency TEXT NOT NULL DEFAULT 'USDT',
  balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX ledger_accounts_user ON ledger_accounts(user_id);

CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idem_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  memo TEXT,
  ref_type TEXT,
  ref_id INTEGER,
  actor_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX ledger_entries_ref ON ledger_entries(ref_type, ref_id);

CREATE TABLE ledger_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER NOT NULL REFERENCES ledger_entries(id),
  account_id INTEGER NOT NULL REFERENCES ledger_accounts(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents <> 0)
);
CREATE INDEX ledger_lines_entry ON ledger_lines(entry_id);
CREATE INDEX ledger_lines_account ON ledger_lines(account_id);
CREATE TRIGGER ledger_entries_no_update BEFORE UPDATE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER ledger_entries_no_delete BEFORE DELETE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER ledger_lines_no_update BEFORE UPDATE ON ledger_lines BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER ledger_lines_no_delete BEFORE DELETE ON ledger_lines BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;

CREATE TABLE wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES ledger_accounts(id),
  hold_account_id INTEGER NOT NULL REFERENCES ledger_accounts(id),
  currency TEXT NOT NULL DEFAULT 'USDT',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- The business view of money (what users and admins see). Each money-moving row points at its ledger entries.
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_uid TEXT NOT NULL UNIQUE,                -- public "transaction_id" (TX-…)
  user_id INTEGER NOT NULL REFERENCES users(id),
  wallet_id INTEGER NOT NULL REFERENCES wallets(id),
  type TEXT NOT NULL CHECK (type IN ('cashback','withdraw','deposit','referral_reward')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  fee_cents INTEGER NOT NULL DEFAULT 0,
  direction INTEGER NOT NULL DEFAULT 1,       -- +1 credit to the wallet, -1 debit (withdraw, admin deduct)
  status TEXT NOT NULL CHECK (status IN ('pending','approved','completed','rejected')),
  note TEXT,
  onchain_transaction_id TEXT,
  exchange_id INTEGER REFERENCES exchanges(id),
  user_exchange_id INTEGER REFERENCES user_exchanges(id),
  whitelist_address_id INTEGER REFERENCES whitelist_addresses(id),
  network TEXT,
  address TEXT,
  detail TEXT,
  source TEXT,                                -- api_batch | file_import | referral | admin_manual | reward | user
  period TEXT,
  idem_key TEXT UNIQUE,
  audited_at INTEGER,
  decided_by INTEGER REFERENCES users(id),
  decided_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX transactions_user ON transactions(user_id, created_at);
CREATE INDEX transactions_type_status ON transactions(type, status, created_at);

CREATE TABLE payment_proofs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  uploaded_by INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL
);

-- Pending withdraw requests waiting for the user's e-mail OTP (nothing is held until the code is verified).
CREATE TABLE withdraw_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL,
  network TEXT NOT NULL,
  address TEXT NOT NULL,
  whitelist_address_id INTEGER REFERENCES whitelist_addresses(id),
  detail TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  transaction_id INTEGER REFERENCES transactions(id)
);

CREATE TABLE whitelist_addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  network TEXT NOT NULL,
  address TEXT NOT NULL,
  label TEXT,
  verified_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, network, address)
);

CREATE TABLE wallet_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  whitelist_address_id INTEGER REFERENCES whitelist_addresses(id) ON DELETE SET NULL,
  network TEXT NOT NULL,
  address TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('awaiting_video','pending','approved','rejected','expired')),
  video_path TEXT,
  video_seconds INTEGER,
  video_size INTEGER,
  reason TEXT,
  decided_by INTEGER REFERENCES users(id),
  decided_at INTEGER,
  ticket_id INTEGER REFERENCES tickets(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- ------------------------------------------------------------------------------------------------ exchanges and UID links
CREATE TABLE brokers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  is_master INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE exchanges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  broker_type TEXT NOT NULL CHECK (broker_type IN ('crypto','forex')),
  allow_connect INTEGER NOT NULL DEFAULT 1,
  broker_id INTEGER REFERENCES brokers(id) ON DELETE SET NULL,
  order_id INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  detail TEXT,
  tutorial_url TEXT,
  uuid_guide_url TEXT,
  website TEXT,
  auto_rate REAL NOT NULL DEFAULT 0,
  auto_profit REAL NOT NULL DEFAULT 0,
  manual_rate REAL NOT NULL DEFAULT 0,
  manual_profit REAL NOT NULL DEFAULT 0,
  spot_maker_fee REAL NOT NULL DEFAULT 0,
  spot_taker_fee REAL NOT NULL DEFAULT 0,
  future_maker_fee REAL NOT NULL DEFAULT 0,
  future_taker_fee REAL NOT NULL DEFAULT 0,
  rating REAL NOT NULL DEFAULT 0,
  volume_24h REAL NOT NULL DEFAULT 0,
  active_trader INTEGER NOT NULL DEFAULT 0,
  auto_link TEXT,
  manual_link TEXT,
  ref_code TEXT,                              -- default partner / referral code
  connection_fields TEXT,                     -- JSON [{name,label,type,required}]
  api_config TEXT,                            -- JSON, no secrets (secrets only in env)
  rebate_rules TEXT NOT NULL DEFAULT '{}',    -- JSON, see server/lib/rebates.mjs
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE partner_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT,
  link TEXT,
  tier TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (exchange_id, code)
);

CREATE TABLE user_exchanges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id),
  uid TEXT NOT NULL,
  connection_type TEXT NOT NULL DEFAULT 'manual' CHECK (connection_type IN ('manual','auto')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','inactive')),
  reject_reason TEXT,
  spot_rate REAL,
  futures_rate REAL,
  wallet_address TEXT,
  blockchain TEXT,
  trading_volume REAL NOT NULL DEFAULT 0,
  exchange_cashback_cents INTEGER NOT NULL DEFAULT 0,
  backcom_cashback_cents INTEGER NOT NULL DEFAULT 0,
  pending_volume REAL NOT NULL DEFAULT 0,
  pending_since TEXT,
  auto_check TEXT,                            -- JSON result of the partner-API check
  last_cashback_at INTEGER,
  decided_by INTEGER REFERENCES users(id),
  decided_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX user_exchanges_user ON user_exchanges(user_id);
CREATE INDEX user_exchanges_status ON user_exchanges(status, created_at);
CREATE UNIQUE INDEX user_exchanges_live_uid ON user_exchanges(exchange_id, uid) WHERE status IN ('pending','approved');

CREATE TABLE user_forex_exchanges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id),
  uid TEXT NOT NULL,
  account_number TEXT,
  connection_data TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','inactive')),
  reject_reason TEXT,
  email_verified_at INTEGER,
  rebate_earned_cents INTEGER NOT NULL DEFAULT 0,
  trading_lots REAL NOT NULL DEFAULT 0,
  trading_volume REAL NOT NULL DEFAULT 0,
  last_sync_at INTEGER,
  decided_by INTEGER REFERENCES users(id),
  decided_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX user_forex_user ON user_forex_exchanges(user_id);
CREATE UNIQUE INDEX user_forex_live_uid ON user_forex_exchanges(exchange_id, uid) WHERE status IN ('pending','approved');

CREATE TABLE forex_sync_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_forex_exchange_id INTEGER NOT NULL REFERENCES user_forex_exchanges(id) ON DELETE CASCADE,
  synced_at INTEGER NOT NULL,
  volume REAL, lots REAL, rebate_cents INTEGER, period TEXT, source TEXT
);

-- ------------------------------------------------------------------------------------------------ affiliate data and payouts
CREATE TABLE affiliate_imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id),
  filename TEXT,
  file_sha256 TEXT,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  rows_total INTEGER NOT NULL DEFAULT 0,
  imported INTEGER NOT NULL DEFAULT 0,
  duplicate_period INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  wallet_credited_cents INTEGER NOT NULL DEFAULT 0,
  users_credited INTEGER NOT NULL DEFAULT 0,
  actor_id INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE affiliate_data (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id),
  user_id INTEGER REFERENCES users(id),
  user_exchange_id INTEGER REFERENCES user_exchanges(id) ON DELETE SET NULL,
  uid TEXT NOT NULL,
  trading_volume REAL NOT NULL DEFAULT 0,
  lots REAL NOT NULL DEFAULT 0,
  fee_profit_cents INTEGER NOT NULL DEFAULT 0, -- commission the exchange/broker paid us for this account and period
  acc_fee_cents INTEGER NOT NULL DEFAULT 0,    -- trading fees the account paid (when the report has it)
  cashback_cents INTEGER NOT NULL DEFAULT 0,   -- what the rebate rules credit to the customer
  exchange_rebate_cents INTEGER NOT NULL DEFAULT 0,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  import_id INTEGER REFERENCES affiliate_imports(id),
  batch_id INTEGER REFERENCES crypto_payouts(id),
  source TEXT NOT NULL DEFAULT 'file',         -- file | api
  credited INTEGER NOT NULL DEFAULT 0,
  transaction_id INTEGER REFERENCES transactions(id),
  raw TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (exchange_id, uid, period_from, period_to)
);
CREATE INDEX affiliate_data_user ON affiliate_data(user_id);

CREATE TABLE crypto_payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exchange_id INTEGER NOT NULL REFERENCES exchanges(id),
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  users INTEGER NOT NULL DEFAULT 0,
  volume REAL NOT NULL DEFAULT 0,
  commission_cents INTEGER NOT NULL DEFAULT 0,
  backcom_cents INTEGER NOT NULL DEFAULT 0,
  split TEXT,
  built_at INTEGER NOT NULL,
  processed_at INTEGER,
  processed_by INTEGER REFERENCES users(id),
  UNIQUE (exchange_id, period_from, period_to)
);

CREATE TABLE crypto_payout_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES crypto_payouts(id) ON DELETE CASCADE,
  affiliate_data_id INTEGER REFERENCES affiliate_data(id),
  user_id INTEGER REFERENCES users(id),
  user_exchange_id INTEGER REFERENCES user_exchanges(id),
  uid TEXT NOT NULL,
  volume REAL NOT NULL DEFAULT 0,
  commission_cents INTEGER NOT NULL DEFAULT 0,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  exchange_rebate_cents INTEGER NOT NULL DEFAULT 0,
  backcom_credit_cents INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,                        -- credited | duplicate_period | skipped | error | held | recorded | pending
  transaction_id INTEGER REFERENCES transactions(id)
);

-- ------------------------------------------------------------------------------------------------ notifications
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  exchange_id INTEGER,
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX notifications_user ON notifications(user_id, created_at);

-- ------------------------------------------------------------------------------------------------ rewards, events, referral
CREATE TABLE points_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,                        -- checkin | event | redeem | refund | admin
  ref_type TEXT,
  ref_id INTEGER,
  idem_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX points_ledger_user ON points_ledger(user_id);
CREATE TRIGGER points_ledger_no_update BEFORE UPDATE ON points_ledger BEGIN SELECT RAISE(ABORT, 'points ledger is append-only'); END;
CREATE TRIGGER points_ledger_no_delete BEFORE DELETE ON points_ledger BEGIN SELECT RAISE(ABORT, 'points ledger is append-only'); END;

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  en_title TEXT,
  type TEXT NOT NULL CHECK (type IN ('checkin','social','referral','custom')),
  reward_point INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  thumbnail TEXT,
  description TEXT, en_description TEXT, details TEXT, en_details TEXT,
  start_date INTEGER, end_date INTEGER,
  social_link TEXT,
  is_check INTEGER NOT NULL DEFAULT 0,
  config TEXT, condition TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE event_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  claimed_at INTEGER NOT NULL,
  UNIQUE (event_id, user_id)
);

CREATE TABLE checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                           -- YYYY-MM-DD (UTC+7)
  streak_day INTEGER NOT NULL,
  points INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, day)
);

CREATE TABLE reward_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('swag','cash')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  name TEXT NOT NULL,
  en_name TEXT,
  point INTEGER NOT NULL CHECK (point >= 1),
  unit TEXT NOT NULL DEFAULT 'pcs',
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  cash_amount_cents INTEGER,
  limit_per_user INTEGER NOT NULL DEFAULT 0,
  available_countries TEXT,
  thumbnail TEXT,
  description TEXT, en_description TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE reward_histories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reward_item_id INTEGER NOT NULL REFERENCES reward_items(id),
  type TEXT NOT NULL,
  points INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Delivery','Complete')),
  note TEXT,
  recipient_info TEXT,
  transaction_id INTEGER REFERENCES transactions(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX reward_histories_user ON reward_histories(user_id);

CREATE TABLE referral_configs (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reward_per_million_cents INTEGER NOT NULL,
  max_volume_millions REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by INTEGER REFERENCES users(id)
);

CREATE TABLE referral_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  volume REAL NOT NULL,
  reward_cents INTEGER NOT NULL,
  claimed INTEGER NOT NULL DEFAULT 0,
  transaction_id INTEGER REFERENCES transactions(id),
  created_at INTEGER NOT NULL,
  UNIQUE (referrer_id, referred_id, period)
);

-- ------------------------------------------------------------------------------------------------ content
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exchange_id INTEGER REFERENCES exchanges(id) ON DELETE SET NULL,
  title TEXT NOT NULL, title_vi TEXT,
  description TEXT, description_vi TEXT,
  content TEXT, content_vi TEXT,
  thumbnail TEXT, thumbnail_vi TEXT,
  link_to_post TEXT,
  tag TEXT NOT NULL,
  start_date INTEGER, end_date INTEGER,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE post_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  "order" INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT,
  content TEXT NOT NULL,
  category_id INTEGER REFERENCES post_categories(id) ON DELETE SET NULL,
  is_published INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  author_name TEXT,
  thumbnail TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  published_at INTEGER,
  created_by INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX posts_published ON posts(is_published, published_at);

CREATE TABLE tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
  user_unread INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE ticket_contents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (author IN ('staff','customer','system')),
  author_id INTEGER REFERENCES users(id),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Consult inbox: extend the v1 table.
ALTER TABLE consult_leads ADD COLUMN status TEXT NOT NULL DEFAULT 'new';
ALTER TABLE consult_leads ADD COLUMN note TEXT;
ALTER TABLE consult_leads ADD COLUMN handled_by INTEGER REFERENCES users(id);
ALTER TABLE consult_leads ADD COLUMN app_user_id INTEGER REFERENCES users(id);
ALTER TABLE consult_leads ADD COLUMN zalo TEXT;
ALTER TABLE consult_leads ADD COLUMN country TEXT;
ALTER TABLE consult_leads ADD COLUMN updated_at INTEGER;
CREATE INDEX consult_leads_status ON consult_leads(status, created_at);

CREATE TABLE fb_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  group_name TEXT,
  answers TEXT,
  fb_profile TEXT,
  first_seen_at INTEGER NOT NULL,
  app_user_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'new',
  note TEXT,
  handled_by INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (fb_profile, group_name)
);

CREATE TABLE broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  audience TEXT NOT NULL,
  recipients INTEGER NOT NULL,
  actor_id INTEGER REFERENCES users(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,                   -- relative to UPLOAD_DIR, served at /api/storage-file/{path}
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  owner_id INTEGER REFERENCES users(id),
  visibility TEXT NOT NULL DEFAULT 'public',   -- public | private (payment proofs, review videos)
  created_at INTEGER NOT NULL
);

CREATE TABLE job_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  ok INTEGER,
  info TEXT,
  error TEXT
);
CREATE INDEX job_runs_job ON job_runs(job, started_at);
