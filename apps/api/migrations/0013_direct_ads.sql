-- Iklan langsung di slot manual + konten bersponsor.
--  - ad_slots.source: 'adsense' (unit Google) atau 'direct' (materi dari klien). Slot 'direct' yang aktif dan sedang
--    dalam jadwal menggantikan slot AdSense di posisi yang sama.
--  - ad_slots.direct_json: materi iklan langsung {image, image_mobile, url, alt, title, brand, campaign, starts_at, ends_at}.
--  - posts.sponsored / sponsor_name: artikel bersponsor (label "Konten bersponsor", tautan keluar rel="sponsored",
--    tidak masuk Google News sitemap).
ALTER TABLE ad_slots ADD COLUMN source TEXT NOT NULL DEFAULT 'adsense';
ALTER TABLE ad_slots ADD COLUMN direct_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE posts ADD COLUMN sponsored INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN sponsor_name TEXT NOT NULL DEFAULT '';
