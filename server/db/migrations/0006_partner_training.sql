CREATE TABLE partner_training_videos (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  broker TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK (language IN ('vi', 'en')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  video_path TEXT NOT NULL UNIQUE REFERENCES uploads(path),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX partner_training_listing ON partner_training_videos(published, sort_order, id DESC);
