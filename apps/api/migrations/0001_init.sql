-- gameriz.com core schema (D1 / SQLite)

CREATE TABLE roles (
  name TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

INSERT INTO roles (name, label, description) VALUES
  ('admin', 'Admin', 'Semua, termasuk pengaturan AdSense, menu, pengguna'),
  ('editor', 'Editor', 'Edit dan terbitkan semua artikel, kelola kategori'),
  ('writer', 'Penulis', 'Tulis draf, unggah gambar, ajukan review; tidak bisa terbitkan');

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL REFERENCES roles(name),
  bio TEXT NOT NULL DEFAULT '',
  expertise TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  social_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  disclaimer TEXT NOT NULL DEFAULT '',
  schema_type TEXT NOT NULL DEFAULT 'Article',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  meta_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,            -- R2 key without "-{width}.webp"
  filename TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL DEFAULT 0,    -- width of the largest stored variant
  height INTEGER NOT NULL DEFAULT 0,
  sizes TEXT NOT NULL DEFAULT '[400,800,1600]',
  bytes INTEGER NOT NULL DEFAULT 0,
  alt TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_media_created ON media(created_at DESC);

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL DEFAULT '{}',
  content_html TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'scheduled', 'published')),
  author_id INTEGER NOT NULL REFERENCES users(id),
  category_id INTEGER REFERENCES categories(id),
  featured_media_id INTEGER REFERENCES media(id),
  featured_alt TEXT NOT NULL DEFAULT '',
  featured_credit TEXT NOT NULL DEFAULT '',
  published_at TEXT,                    -- shown as "terbit"; for scheduled posts, the planned time
  updated_at TEXT,                      -- shown as "diperbarui"
  meta_title TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  og_media_id INTEGER REFERENCES media(id),
  canonical_url TEXT NOT NULL DEFAULT '',
  noindex INTEGER NOT NULL DEFAULT 0,
  disable_ads INTEGER NOT NULL DEFAULT 0,
  focus_keyword TEXT NOT NULL DEFAULT '',
  sources TEXT NOT NULL DEFAULT '',     -- one per line: "Label | https://url"
  social_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  saved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_posts_status_pub ON posts(status, published_at DESC);
CREATE INDEX idx_posts_category ON posts(category_id, published_at DESC);
CREATE INDEX idx_posts_author ON posts(author_id);

CREATE TABLE post_tags (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE INDEX idx_post_tags_tag ON post_tags(tag_id);

CREATE TABLE post_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content_json TEXT NOT NULL,
  content_html TEXT NOT NULL,
  saved_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_revisions_post ON post_revisions(post_id, id DESC);

CREATE TABLE pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content_json TEXT NOT NULL DEFAULT '{}',
  content_html TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  in_footer INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE menus (
  location TEXT PRIMARY KEY,            -- 'header' | 'footer'
  items_json TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO menus (location, items_json) VALUES ('header', '[]'), ('footer', '[]');

CREATE TABLE settings (
  key TEXT PRIMARY KEY,                 -- site | social | home | link_page | adsense | seo
  value TEXT NOT NULL
);

CREATE TABLE ad_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  position TEXT NOT NULL CHECK (position IN ('header', 'in_article', 'article_end', 'sidebar', 'list')),
  ad_slot TEXT NOT NULL DEFAULT '',     -- AdSense ad unit id (data-ad-slot)
  ad_format TEXT NOT NULL DEFAULT 'auto',
  min_height INTEGER NOT NULL DEFAULT 280,
  paragraph INTEGER NOT NULL DEFAULT 3, -- in_article only
  pages TEXT NOT NULL DEFAULT '["home","article","category"]',
  devices TEXT NOT NULL DEFAULT 'all' CHECK (devices IN ('all', 'mobile', 'desktop')),
  min_words INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE redirects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_path TEXT NOT NULL UNIQUE,
  to_path TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE not_found_log (
  path TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  last_seen TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE build_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,                 -- dispatched | skipped | failed
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Seed: channels from the PRD. Toggle `active` to launch with 2 core channels first.
INSERT INTO categories (name, slug, description, disclaimer, schema_type, sort_order) VALUES
  ('Berita', 'berita', 'Isu nasional, kebijakan, dan peristiwa di Indonesia.', '', 'NewsArticle', 1),
  ('Gaming', 'gaming', 'Rilis game, tips, event esports, dan kode redeem.', '', 'Article', 2),
  ('Teknologi', 'teknologi', 'Review HP, tips aplikasi, dan AI.', '', 'Article', 3),
  ('Kebutuhan Publik', 'kebutuhan-publik', 'Panduan mengurus KTP, SIM, BPJS, jadwal, dan bansos.', 'Informasi layanan publik dapat berubah. Selalu cek kanal resmi instansi terkait sebelum mengurus dokumen.', 'Article', 4),
  ('Finansial', 'finansial', 'Pinjol legal, investasi dasar, pajak, dan harga emas.', 'Artikel ini bersifat informasi umum, bukan nasihat keuangan atau investasi. Pastikan layanan keuangan terdaftar dan diawasi OJK sebelum digunakan.', 'Article', 5);

-- Seed: required static pages (CMS-7). Content is placeholder and must be written by the redaksi.
INSERT INTO pages (title, slug, content_html, meta_description, sort_order) VALUES
  ('Tentang', 'tentang', '<p>Isi halaman Tentang: siapa kami, apa yang kami liput, dan untuk siapa.</p>', 'Tentang Gameriz.', 1),
  ('Redaksi', 'redaksi', '<p>Isi susunan redaksi: penanggung jawab, editor, penulis, alamat, dan kontak redaksi.</p>', 'Susunan redaksi Gameriz.', 2),
  ('Kontak', 'kontak', '<p>Isi alamat email redaksi, kerja sama, dan alamat kantor.</p>', 'Hubungi redaksi Gameriz.', 3),
  ('Kebijakan Privasi', 'kebijakan-privasi', '<p>Isi kebijakan privasi sesuai UU PDP No. 27/2022, termasuk penggunaan cookie oleh Google AdSense.</p>', 'Kebijakan privasi Gameriz.', 4),
  ('Disclaimer', 'disclaimer', '<p>Isi disclaimer konten, termasuk konten finansial yang bukan nasihat keuangan.</p>', 'Disclaimer Gameriz.', 5),
  ('Pedoman Media Siber', 'pedoman-media-siber', '<p>Tempel teks resmi Pedoman Pemberitaan Media Siber dari Dewan Pers di sini.</p>', 'Pedoman Pemberitaan Media Siber.', 6),
  ('Kebijakan Koreksi', 'kebijakan-koreksi', '<p>Isi cara pembaca mengajukan koreksi dan bagaimana redaksi menandai artikel yang dikoreksi.</p>', 'Kebijakan koreksi Gameriz.', 7);

INSERT INTO ad_slots (name, position, min_height, paragraph, pages, devices) VALUES
  ('Bawah header', 'header', 100, 0, '["home","article","category"]', 'all'),
  ('Dalam artikel', 'in_article', 280, 3, '["article"]', 'all'),
  ('Akhir artikel', 'article_end', 280, 0, '["article"]', 'all'),
  ('Sidebar', 'sidebar', 600, 0, '["home","article","category"]', 'desktop'),
  ('Antar-daftar', 'list', 250, 0, '["home","category"]', 'all');
