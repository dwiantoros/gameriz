-- Ad slots v2: revenue-oriented formats and placement.
--  - kind: AdSense unit type (display, in-article, in-feed, multiplex, half-page, leaderboard)
--  - layout_key: required by In-feed units (from the AdSense code)
--  - repeat_every / max_count: repeat in-article ads every N paragraphs, or in-feed ads every N list items
--  - new position 'after_related' (Multiplex under "Baca juga")
-- SQLite cannot change a CHECK constraint, so the table is rebuilt.

CREATE TABLE ad_slots_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  position TEXT NOT NULL CHECK (position IN ('header', 'in_article', 'article_end', 'after_related', 'sidebar', 'list')),
  kind TEXT NOT NULL DEFAULT 'display' CHECK (kind IN ('display', 'in-article', 'in-feed', 'multiplex', 'half-page', 'leaderboard')),
  ad_slot TEXT NOT NULL DEFAULT '',
  layout_key TEXT NOT NULL DEFAULT '',
  min_height INTEGER NOT NULL DEFAULT 280,
  paragraph INTEGER NOT NULL DEFAULT 2,
  repeat_every INTEGER NOT NULL DEFAULT 0,
  max_count INTEGER NOT NULL DEFAULT 1,
  pages TEXT NOT NULL DEFAULT '["home","article","category"]',
  devices TEXT NOT NULL DEFAULT 'all' CHECK (devices IN ('all', 'mobile', 'desktop')),
  min_words INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 0
);

-- Keep slots that already have an AdSense unit id configured.
INSERT INTO ad_slots_v2 (name, position, kind, ad_slot, min_height, paragraph, pages, devices, min_words, enabled)
  SELECT name, position, 'display', ad_slot, min_height, MAX(paragraph, 1), pages, devices, min_words, enabled
  FROM ad_slots WHERE ad_slot != '';

DROP TABLE ad_slots;
ALTER TABLE ad_slots_v2 RENAME TO ad_slots;

-- Recommended placements (inactive until the AdSense unit id is filled in), added only for positions
-- that have no configured slot. One statement per position: D1 limits compound SELECTs.
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'Dalam artikel (setelah paragraf 2, ulang tiap 5)', 'in_article', 'in-article', 280, 2, 5, 3, '["article"]', 'all', 300
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'in_article');
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'Sidebar sticky 300x600', 'sidebar', 'half-page', 600, 2, 0, 1, '["home","article","category"]', 'desktop', 0
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'sidebar');
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'Akhir artikel', 'article_end', 'display', 280, 2, 0, 1, '["article"]', 'all', 0
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'article_end');
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'Multiplex setelah Baca juga', 'after_related', 'multiplex', 400, 2, 0, 1, '["article"]', 'all', 0
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'after_related');
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'In-feed daftar artikel (tiap 4)', 'list', 'in-feed', 120, 2, 4, 3, '["home","category"]', 'all', 0
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'list');
INSERT INTO ad_slots (name, position, kind, min_height, paragraph, repeat_every, max_count, pages, devices, min_words)
  SELECT 'Leaderboard bawah header (desktop)', 'header', 'leaderboard', 90, 2, 0, 1, '["home","category"]', 'desktop', 0
  WHERE NOT EXISTS (SELECT 1 FROM ad_slots WHERE position = 'header');
