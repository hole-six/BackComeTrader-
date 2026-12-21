CREATE INDEX ticket_contents_thread ON ticket_contents(ticket_id, id);
CREATE INDEX ticket_contents_customer ON ticket_contents(ticket_id, id DESC) WHERE author = 'customer';
CREATE INDEX tickets_customer_activity ON tickets(user_id, updated_at DESC, id DESC);

CREATE TABLE ticket_staff_reads (
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  staff_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  through_id INTEGER NOT NULL,
  PRIMARY KEY (ticket_id, staff_id)
);

CREATE TABLE ticket_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_id INTEGER NOT NULL REFERENCES ticket_contents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  bytes BLOB NOT NULL
);
CREATE INDEX ticket_attachments_content ON ticket_attachments(content_id, id);
