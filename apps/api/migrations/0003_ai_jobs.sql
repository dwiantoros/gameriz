-- AI article drafts: one row per generation request. Used for the per-user daily limit, cost tracking,
-- and to mark drafts written with AI so the editor knows they need a fact check before publishing.
CREATE TABLE ai_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('keyword', 'url')),
  input TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running', -- running | done | failed
  post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  model TEXT NOT NULL DEFAULT '',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_ai_jobs_user_day ON ai_jobs(user_id, created_at);
CREATE INDEX idx_ai_jobs_post ON ai_jobs(post_id);
