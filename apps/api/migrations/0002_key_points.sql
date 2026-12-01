-- "Poin penting": 2-5 short answer-first takeaways shown at the top of an article.
-- Easy for readers to scan, and the kind of concise statement AI answer engines and Google snippets quote.
ALTER TABLE posts ADD COLUMN key_points TEXT NOT NULL DEFAULT '';
