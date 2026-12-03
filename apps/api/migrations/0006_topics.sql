-- Subchannels ("Subkanal"): a hub page inside a channel, e.g. Gaming › Mobile Legends at /gaming/mobile-legends.
-- Article URLs do NOT change: an article stays at /{kanal}/{slug} and only points to its subchannel (posts.topic_id),
-- which shows up in the breadcrumb, BreadcrumbList JSON-LD, the hub's article list, and related articles.
--
-- Hub URL /{kanal}/{topic.slug} shares a namespace with article URLs /{kanal}/{post.slug}, so topic slugs and post slugs
-- must never collide: the API checks both ways (db.ts uniqueSlug, routes/taxonomy.ts).

CREATE TABLE topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  intro TEXT NOT NULL DEFAULT '',            -- hub intro; paragraphs separated by a blank line
  featured_post_ids TEXT NOT NULL DEFAULT '[]', -- curated "Panduan pilihan" shown first on the hub (max 6)
  meta_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  name_en TEXT NOT NULL DEFAULT '',
  slug_en TEXT NOT NULL DEFAULT '',          -- empty = same as slug
  intro_en TEXT NOT NULL DEFAULT '',
  meta_title_en TEXT NOT NULL DEFAULT '',
  meta_description_en TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_topics_category ON topics(category_id, sort_order);

ALTER TABLE posts ADD COLUMN topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL;
CREATE INDEX idx_posts_topic ON posts(topic_id, published_at DESC);

-- Starter game hubs under Gaming. The intro is left for the redaksi to write (first-hand experience is what makes a hub
-- worth ranking); an empty hub is noindex until it has articles. Skipped if a post already uses the slug.
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'Mobile Legends', 'mobile-legends', 1 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'mobile-legends') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'mobile-legends');
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'Free Fire', 'free-fire', 2 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'free-fire') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'free-fire');
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'PUBG Mobile', 'pubg-mobile', 3 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'pubg-mobile') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'pubg-mobile');
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'Roblox', 'roblox', 4 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'roblox') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'roblox');
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'Minecraft', 'minecraft', 5 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'minecraft') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'minecraft');
INSERT INTO topics (category_id, name, slug, sort_order)
SELECT id, 'Genshin Impact', 'genshin-impact', 6 FROM categories
 WHERE slug = 'gaming' AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'genshin-impact') AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'genshin-impact');
