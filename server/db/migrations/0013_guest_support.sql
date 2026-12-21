CREATE TABLE support_guest_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE support_guest_tickets (
  ticket_id INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  guest_id INTEGER NOT NULL REFERENCES support_guest_sessions(id),
  display_name TEXT NOT NULL
);

CREATE INDEX support_guest_tickets_owner ON support_guest_tickets(guest_id, ticket_id);
