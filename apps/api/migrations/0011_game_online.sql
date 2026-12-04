-- Game online at /game-online. After 5 minutes of play, players give an email to keep playing; the public site's Worker
-- (apps/web/worker/index.ts, POST /api/game-email) stores it here. Admins see and export the list in CMS → Email pemain.
-- ip_hash = truncated SHA-256 of the IP, only for rate limiting (the address itself is never stored).
CREATE TABLE IF NOT EXISTS game_emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  game TEXT NOT NULL DEFAULT '',
  play_seconds INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_game_emails_ip ON game_emails (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_game_emails_created ON game_emails (created_at);

-- An empty header menu already shows Game (the site falls back to channels + Game + Hero ML + Kalkulator).
-- A custom header menu set in CMS Settings gets the item appended once; after that it is edited (or removed) there.
UPDATE menus
   SET items_json = json_insert(items_json, '$[#]', json_object('label', 'Game', 'url', '/game-online'))
 WHERE location = 'header'
   AND json_valid(items_json)
   AND json_array_length(items_json) > 0
   AND items_json NOT LIKE '%"/game-online"%';
