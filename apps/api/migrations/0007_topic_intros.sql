-- Starter intro + meta for the game hubs created in 0006_topics.sql.
-- Only fills fields that are still empty, so anything the redaksi already wrote in the CMS is kept.
-- Facts here are deliberately evergreen (developer, genre, core systems), not patch numbers that go stale.

UPDATE topics SET
  intro = 'Mobile Legends: Bang Bang adalah game MOBA 5 lawan 5 buatan Moonton yang dirilis pada 2016 dan menjadi salah satu game mobile paling banyak dimainkan di Indonesia. Setiap tim berebut tiga jalur, membunuh turtle dan lord, lalu menghancurkan base lawan dalam pertandingan yang biasanya selesai dalam 10 sampai 20 menit.

Di halaman ini kami mengumpulkan panduan Mobile Legends untuk pemain baru sampai yang sedang mengejar Mythic: cara kerja sistem rank, tugas tiap role, pilihan emblem dan battle spell, rotasi jungler, sampai cara mengatasi lag. Hero, item, dan meta berubah setiap patch, jadi setiap panduan mencantumkan tanggal pembaruan terakhirnya.',
  meta_title = CASE WHEN meta_title = '' THEN 'Mobile Legends: Panduan Rank, Role, Emblem, dan Tips' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Kumpulan panduan Mobile Legends: sistem rank, tugas tiap role, emblem, battle spell, rotasi jungler, dan cara mengatasi lag.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'Mobile Legends: Bang Bang is a 5v5 mobile MOBA by Moonton, released in 2016 and one of the most played games in Indonesia. This hub collects our guides on ranks, roles, emblems, battle spells, and jungling.' ELSE intro_en END
WHERE slug = 'mobile-legends' AND intro = '';

UPDATE topics SET
  intro = 'Free Fire adalah game battle royale buatan 111 Dots Studio yang diterbitkan Garena sejak 2017. Sebanyak 50 pemain terjun ke satu pulau, mencari senjata, lalu bertahan di zona yang terus menyempit sampai tersisa satu pemain atau satu tim. Satu pertandingan hanya sekitar 10 menit dan game ini ringan di HP spesifikasi rendah, dua alasan Free Fire sangat populer di Indonesia. Garena juga merilis Free Fire MAX dengan grafis lebih tinggi yang memakai akun dan progres yang sama.

Panduan di halaman ini membahas hal yang paling sering ditanyakan pemain: setting sensitivitas sesuai HP, teknik headshot, urutan rank dan cara naik ke Grandmaster, sampai menjaga akun tetap aman saat top up. Setting dan fitur bisa berubah setelah pembaruan, jadi perhatikan tanggal pembaruan di setiap artikel.',
  meta_title = CASE WHEN meta_title = '' THEN 'Free Fire: Panduan Sensitivitas, Headshot, Rank, dan Tips' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Panduan Free Fire lengkap: setting sensitivitas sesuai HP, teknik headshot, urutan rank, dan cara menjaga akun tetap aman.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'Free Fire is a battle royale game by 111 Dots Studio, published by Garena since 2017. This hub collects our guides on sensitivity settings, headshots, ranks, and account safety.' ELSE intro_en END
WHERE slug = 'free-fire' AND intro = '';

UPDATE topics SET
  intro = 'PUBG Mobile adalah versi mobile dari PlayerUnknown''s Battlegrounds yang dikembangkan Krafton bersama Tencent Games dan dirilis global pada 2018. Hingga 100 pemain mendarat di peta seperti Erangel dan Miramar, mengumpulkan senjata serta perlengkapan, lalu bertarung di zona aman yang mengecil sampai tersisa satu pemenang. Gaya mainnya lebih taktis dan realistis dibanding battle royale mobile lain: recoil senjata, peluru yang jatuh di jarak jauh, dan posisi sangat menentukan.

Halaman ini berisi panduan PUBG Mobile untuk bermain lebih konsisten: setting sensitivitas gyro dan non-gyro untuk mengendalikan recoil, sistem tier dari Bronze sampai Conqueror, dan cara membuat game tetap lancar di HP spesifikasi rendah. Setiap panduan mencantumkan tanggal pembaruan karena senjata dan peta diperbarui berkala.',
  meta_title = CASE WHEN meta_title = '' THEN 'PUBG Mobile: Panduan Sensitivitas, Tier Rank, dan Tips' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Panduan PUBG Mobile: setting sensitivitas gyro dan non-gyro tanpa recoil, sistem tier sampai Conqueror, dan cara mengatasi lag.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'PUBG Mobile is the mobile version of PlayerUnknown''s Battlegrounds by Krafton and Tencent Games, released globally in 2018. This hub collects our guides on sensitivity, ranks, and smooth performance.' ELSE intro_en END
WHERE slug = 'pubg-mobile' AND intro = '';

UPDATE topics SET
  intro = 'Roblox bukan satu game, melainkan platform tempat jutaan game buatan pemain (disebut experience) bisa dimainkan gratis di HP, PC, dan konsol. Platform buatan Roblox Corporation ini diluncurkan pada 2006. Siapa pun bisa membuat game sendiri dengan Roblox Studio, dan mata uangnya, Robux, dipakai untuk membeli item avatar serta fitur di dalam game.

Panduan di halaman ini ditulis untuk pemain baru dan orang tua: cara mulai bermain, rekomendasi experience yang seru dimainkan bareng teman, cara mendapatkan dan membeli Robux lewat jalur resmi, serta pengaturan keamanan dan kontrol orang tua. Kami tidak pernah merekomendasikan generator Robux gratis atau situs pihak ketiga, karena itu hampir selalu penipuan yang mengincar akun.',
  meta_title = CASE WHEN meta_title = '' THEN 'Roblox: Panduan Pemula, Robux, dan Game Roblox Terbaik' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Panduan Roblox untuk pemain baru dan orang tua: cara main, game Roblox seru, cara membeli Robux dengan aman, dan kontrol orang tua.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'Roblox is a platform by Roblox Corporation, launched in 2006, where millions of player-made games can be played for free. This hub collects our guides on getting started, Robux, and safety.' ELSE intro_en END
WHERE slug = 'roblox' AND intro = '';

UPDATE topics SET
  intro = 'Minecraft adalah game sandbox buatan Mojang Studios yang rilis penuh pada 2011 dan dimiliki Microsoft sejak 2014. Dunianya tersusun dari blok yang bisa ditambang dan dibangun apa saja. Di mode Survival kamu mengumpulkan bahan, membuat alat, dan bertahan dari monster di malam hari, sedangkan mode Creative memberi blok tanpa batas untuk membangun. Ada dua edisi utama: Java Edition untuk PC, dan Bedrock Edition untuk HP, konsol, dan Windows.

Halaman ini mengumpulkan panduan Minecraft dari dasar sampai lanjut: cara mendapatkan Minecraft secara resmi, bertahan di malam pertama, ide dan langkah membangun rumah, sampai daftar command yang berguna. Bila ada perbedaan antara Java dan Bedrock, kami menyebutkannya di dalam artikel.',
  meta_title = CASE WHEN meta_title = '' THEN 'Minecraft: Panduan Pemula, Rumah, Command, dan Tips' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Panduan Minecraft dari dasar: cara download resmi, bertahan di malam pertama, membangun rumah, dan daftar command Java serta Bedrock.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'Minecraft is a sandbox game by Mojang Studios, fully released in 2011 and owned by Microsoft since 2014. This hub collects our guides on getting started, building, and commands for Java and Bedrock.' ELSE intro_en END
WHERE slug = 'minecraft' AND intro = '';

UPDATE topics SET
  intro = 'Genshin Impact adalah game action RPG open world buatan HoYoverse (miHoYo) yang dirilis pada September 2020 untuk HP, PC, dan PlayStation. Pemain menjelajahi dunia Teyvat, memadukan elemen dari beberapa karakter dalam satu tim, dan mendapatkan karakter baru lewat sistem gacha bernama Wish. Game ini gratis dimainkan, dengan pembaruan versi besar yang menambah wilayah, cerita, dan karakter secara berkala.

Panduan di halaman ini membantu pemain baru memakai sumber daya dengan bijak: hal yang sebaiknya dilakukan di awal, cara kerja sistem pity dan banner, serta dasar membangun tim. Detail banner dan karakter berubah setiap versi, jadi setiap artikel mencantumkan tanggal pembaruan terakhirnya.',
  meta_title = CASE WHEN meta_title = '' THEN 'Genshin Impact: Panduan Pemula, Pity, Gacha, dan Tim' ELSE meta_title END,
  meta_description = CASE WHEN meta_description = '' THEN 'Panduan Genshin Impact untuk pemain baru: prioritas di awal game, cara kerja pity dan banner Wish, serta dasar menyusun tim.' ELSE meta_description END,
  intro_en = CASE WHEN intro_en = '' THEN 'Genshin Impact is an open-world action RPG by HoYoverse, released in September 2020. This hub collects our beginner guides on progression, the pity system, and team building.' ELSE intro_en END
WHERE slug = 'genshin-impact' AND intro = '';
