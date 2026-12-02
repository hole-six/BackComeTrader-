-- 0005: Telegram bot (docs/research/rea/telegram-bot/LEDGER.md, server/lib/telegram-bot.mjs).
-- Account linking follows the source app's shape: /app Settings > Telegram creates a one-time token (10 minutes), the
-- user opens t.me/<bot>?start=<token>, and the bot's /start <token> links the chat to the user.
--   * users.telegram_id / telegram_username (0002) keep their meaning: the linked Telegram user id and @username.
--   * users.telegram_prefs: JSON {rebate, withdraw, account, ticket, reward, announcement: bool}; missing = on.
--   * telegram_chats: every chat that talked to the bot (private chats, and groups for the admin "chat id" helper).
--   * telegram_link_tokens: sha256 of each one-time link token.
--   * telegram_meta: bot state (last update time, last update id, webhook set time).

ALTER TABLE users ADD COLUMN telegram_prefs TEXT;
ALTER TABLE users ADD COLUMN telegram_linked_at INTEGER;
CREATE INDEX users_telegram_id ON users(telegram_id) WHERE telegram_id IS NOT NULL;

CREATE TABLE telegram_chats (
  chat_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,                          -- private | group | supergroup | channel
  title TEXT,
  username TEXT,
  first_name TEXT,
  tg_user_id TEXT,                             -- the Telegram user behind a private chat
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  lang TEXT,                                   -- vi | en chosen with /lang; NULL = the user's locale
  linked_at INTEGER,
  blocked_at INTEGER,                          -- the user blocked the bot (403 from sendMessage)
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX telegram_chats_seen ON telegram_chats(last_seen_at);

CREATE TABLE telegram_link_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  chat_id TEXT
);
CREATE INDEX telegram_link_tokens_user ON telegram_link_tokens(user_id);

CREATE TABLE telegram_meta (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at INTEGER NOT NULL
);
