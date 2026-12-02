-- English edition (/en). Indonesian stays the main language at the site root; every article can OPTIONALLY get
-- an English version. A post appears under /en only when its translation is enabled and the post is published.

CREATE TABLE post_translations (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK (lang IN ('en')),
  enabled INTEGER NOT NULL DEFAULT 0,       -- 1 = publish this language together with the post
  title TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  key_points TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL DEFAULT '{}',
  content_html TEXT NOT NULL DEFAULT '',
  meta_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  featured_alt TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai')),
  updated_at TEXT,                          -- shown as "updated" on the English page
  saved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (post_id, lang)
);
CREATE UNIQUE INDEX idx_post_translations_slug ON post_translations(lang, slug) WHERE slug != '';

-- Channels: English name and URL (/en/news). Empty = fall back to the Indonesian value.
ALTER TABLE categories ADD COLUMN name_en TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN slug_en TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN description_en TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN disclaimer_en TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN meta_title_en TEXT NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN meta_description_en TEXT NOT NULL DEFAULT '';

UPDATE categories SET name_en = 'News', slug_en = 'news', description_en = 'National issues, policy, and events in Indonesia.' WHERE slug = 'berita';
UPDATE categories SET name_en = 'Gaming', slug_en = 'gaming', description_en = 'Game releases, tips, esports events, and redeem codes.' WHERE slug = 'gaming';
UPDATE categories SET name_en = 'Tech', slug_en = 'tech', description_en = 'Phone reviews, app tips, and AI.' WHERE slug = 'teknologi';
UPDATE categories SET name_en = 'Public Services', slug_en = 'public-services',
  description_en = 'Guides to ID cards, driving licences, BPJS, schedules, and social aid in Indonesia.',
  disclaimer_en = 'Public service information can change. Always check the official channel of the agency concerned before applying.'
  WHERE slug = 'kebutuhan-publik';
UPDATE categories SET name_en = 'Finance', slug_en = 'finance',
  description_en = 'Licensed lending apps, investing basics, tax, and gold prices.',
  disclaimer_en = 'This article is general information, not financial or investment advice. Make sure a financial service is registered with and supervised by OJK before using it.'
  WHERE slug = 'finansial';

-- Static pages: optional English version at /en/{slug_en}.
ALTER TABLE pages ADD COLUMN title_en TEXT NOT NULL DEFAULT '';
ALTER TABLE pages ADD COLUMN slug_en TEXT NOT NULL DEFAULT '';
ALTER TABLE pages ADD COLUMN content_json_en TEXT NOT NULL DEFAULT '{}';
ALTER TABLE pages ADD COLUMN content_html_en TEXT NOT NULL DEFAULT '';
ALTER TABLE pages ADD COLUMN meta_description_en TEXT NOT NULL DEFAULT '';
ALTER TABLE pages ADD COLUMN published_en INTEGER NOT NULL DEFAULT 0;

-- Author profile in English (empty = Indonesian text is shown).
ALTER TABLE users ADD COLUMN bio_en TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN expertise_en TEXT NOT NULL DEFAULT '';

-- AI jobs: new mode 'translate' (counts toward the same daily AI limit). SQLite cannot change a CHECK, so rebuild.
CREATE TABLE ai_jobs_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('keyword', 'url', 'translate')),
  input TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  model TEXT NOT NULL DEFAULT '',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO ai_jobs_v2 SELECT id, user_id, mode, input, status, post_id, model, input_tokens, output_tokens, web_searches, error, created_at FROM ai_jobs;
DROP TABLE ai_jobs;
ALTER TABLE ai_jobs_v2 RENAME TO ai_jobs;
CREATE INDEX idx_ai_jobs_user_day ON ai_jobs(user_id, created_at);
CREATE INDEX idx_ai_jobs_post ON ai_jobs(post_id);
