-- Partner training lessons can be a YouTube video instead of an uploaded MP4 (exactly one of the two).
CREATE TABLE partner_training_videos_new (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  broker TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK (language IN ('vi', 'en')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  video_path TEXT UNIQUE REFERENCES uploads(path),
  youtube_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((video_path IS NULL) <> (youtube_id IS NULL))
);
INSERT INTO partner_training_videos_new (id, title, description, broker, language, sort_order, published, video_path, created_at, updated_at)
  SELECT id, title, description, broker, language, sort_order, published, video_path, created_at, updated_at FROM partner_training_videos;
DROP TABLE partner_training_videos;
ALTER TABLE partner_training_videos_new RENAME TO partner_training_videos;
CREATE INDEX partner_training_listing ON partner_training_videos(published, sort_order, id DESC);
