-- Editorial focus for gaming: Mobile Legends, Free Fire, PUBG Mobile, Roblox, and PlayStation Network.
-- Adds the PSN hub and switches off the Minecraft and Genshin Impact hubs (kept with their intro; turn them back on
-- in Kanal & tag → Subkanal when the redaksi starts covering them).

INSERT INTO topics (category_id, name, slug, sort_order, intro, meta_title, meta_description, name_en, intro_en)
SELECT id, 'PlayStation Network (PSN)', 'psn', 5,
  'PlayStation Network (PSN) adalah layanan online Sony Interactive Entertainment untuk konsol PlayStation yang diluncurkan pada 2006. Satu akun PSN dipakai untuk membeli game di PlayStation Store, menyimpan saldo dompet, bermain online, mengobrol dengan teman, dan menyimpan data game di cloud. Pilihan pembayaran, harga, dan katalog di PlayStation Store bergantung pada negara/wilayah akun, jadi wilayah akun yang dipilih saat mendaftar perlu diperhatikan sejak awal.

Halaman ini mengumpulkan panduan PSN untuk pemilik PS4 dan PS5: cara membuat dan mengamankan akun, cara mengisi saldo dengan voucher resmi, perbedaan paket PlayStation Plus, cara mengatasi gangguan login dan koneksi, sampai cara meminta refund. Kebijakan Sony dan isi paket PlayStation Plus bisa berubah, jadi setiap artikel mencantumkan tanggal pembaruan dan tautan ke halaman resmi PlayStation.',
  'PSN: Panduan Akun PlayStation, Saldo, dan PlayStation Plus',
  'Panduan PlayStation Network untuk PS4 dan PS5: membuat dan mengamankan akun PSN, isi saldo, paket PlayStation Plus, dan atasi error.',
  'PlayStation Network (PSN)',
  'PlayStation Network (PSN) is Sony Interactive Entertainment''s online service for PlayStation consoles, launched in 2006. This hub collects our guides on PSN accounts, wallet top-ups, PlayStation Plus, and fixing connection problems.'
  FROM categories
 WHERE slug = 'gaming'
   AND NOT EXISTS (SELECT 1 FROM topics WHERE slug = 'psn')
   AND NOT EXISTS (SELECT 1 FROM posts WHERE slug = 'psn')
   AND NOT EXISTS (SELECT 1 FROM post_translations WHERE slug = 'psn');

UPDATE topics SET active = 0 WHERE slug IN ('minecraft', 'genshin-impact');
UPDATE topics SET sort_order = 6 WHERE slug = 'minecraft';
UPDATE topics SET sort_order = 7 WHERE slug = 'genshin-impact';
