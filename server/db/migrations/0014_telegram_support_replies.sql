CREATE TABLE telegram_support_replies (
  chat_id TEXT PRIMARY KEY,
  replied_at INTEGER NOT NULL
);

CREATE INDEX telegram_support_replies_by_age ON telegram_support_replies(replied_at);
