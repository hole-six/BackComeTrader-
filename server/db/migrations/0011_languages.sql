-- 15-language site (src/config/langs.mjs): the locale / language columns were CHECK (... IN ('vi','en')). SQLite cannot alter a
-- CHECK, so each table is rebuilt (rows copied, nothing dropped before the copy succeeds; the whole file is one transaction).
-- The allowed codes are now validated against the language registry in the routes (server/lib/langs.mjs).
-- editorial_entries also gains translation_group: entries of one kind that share a group are translations of each other
-- (hreflang linkage, per-language status in the admin editor). NULL = not linked.

CREATE TABLE editorial_entries_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('blog','library','academy')),
  locale TEXT NOT NULL CHECK (length(locale) BETWEEN 2 AND 8),
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER,
  translation_group TEXT,
  UNIQUE (kind, locale, slug)
);
INSERT INTO editorial_entries_new (id, kind, locale, slug, title, summary, content, author, source_url, status, created_at, updated_at, published_at)
  SELECT id, kind, locale, slug, title, summary, content, author, source_url, status, created_at, updated_at, published_at FROM editorial_entries;
DROP TABLE editorial_entries;
ALTER TABLE editorial_entries_new RENAME TO editorial_entries;
CREATE INDEX editorial_publication ON editorial_entries (kind, locale, status, published_at DESC, id DESC);
CREATE INDEX editorial_translations ON editorial_entries (kind, translation_group) WHERE translation_group IS NOT NULL;

CREATE TABLE partner_training_videos_new (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  broker TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK (length(language) BETWEEN 2 AND 8),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  video_path TEXT UNIQUE REFERENCES uploads(path),
  youtube_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((video_path IS NULL) <> (youtube_id IS NULL))
);
INSERT INTO partner_training_videos_new (id, title, description, broker, language, sort_order, published, video_path, youtube_id, created_at, updated_at)
  SELECT id, title, description, broker, language, sort_order, published, video_path, youtube_id, created_at, updated_at FROM partner_training_videos;
DROP TABLE partner_training_videos;
ALTER TABLE partner_training_videos_new RENAME TO partner_training_videos;
CREATE INDEX partner_training_listing ON partner_training_videos(published, sort_order, id DESC);

CREATE TABLE site_feedback_new (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('bug', 'idea')),
  message TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  tab TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL CHECK (length(locale) BETWEEN 2 AND 8),
  created_at INTEGER NOT NULL
);
INSERT INTO site_feedback_new (id, kind, message, contact, page, tab, locale, created_at)
  SELECT id, kind, message, contact, page, tab, locale, created_at FROM site_feedback;
DROP TABLE site_feedback;
ALTER TABLE site_feedback_new RENAME TO site_feedback;
