# PRD Website gameriz.com

Dec 1, 2026 · @Annisa

## Ringkasan & tujuan

gameriz.com adalah situs berita minimalis berbahasa Indonesia untuk 5 kanal: Berita, Gaming, Teknologi, Kebutuhan Publik (layanan & info praktis), dan Finansial. Situs menjadi "rumah" konten; Instagram, TikTok, dan YouTube menjadi corong trafik ke situs. Pendapatan awal dari Google AdSense.

**Catatan nama domain:** "gameriz" terdengar seperti situs game. Untuk kanal Gaming dan Teknologi ini cocok, tapi untuk Berita, Kebutuhan Publik, dan Finansial, nama ini bisa menurunkan kepercayaan pembaca dan terlihat tidak konsisten saat AdSense dan Google menilai topik situs. \[Medium confidence: penilaian branding, bukan aturan tertulis AdSense.\] Dua opsi: (1) fokuskan gameriz.com ke gaming + teknologi dan pindahkan berita/finansial ke domain lain nanti, atau (2) tetap 5 kanal dengan halaman Tentang dan Redaksi yang sangat jelas.

**Keputusan utama PRD ini:** CMS dikembangkan sendiri dengan fungsi mirip WordPress, di-hosting gratis di Cloudflare (Workers + D1 + R2). Halaman publik dibangun sebagai file statis agar cepat, ramah SEO, dan tidak menghabiskan kuota Worker. WordPress asli tidak dipakai karena butuh PHP + MySQL yang tidak tersedia di Cloudflare.

**Kelemahan terbesar rencana ini (dibaca dulu):**

- AdSense menolak situs baru yang tipis kontennya. Teknologi bukan masalah utama; volume dan orisinalitas konten yang menentukan.
- Niche "berita + finansial" termasuk kategori YMYL di mata Google. Tanpa nama penulis, sumber, dan halaman redaksi yang jelas, peringkat dan persetujuan iklan akan sulit. \[Medium confidence: berdasarkan pedoman kualitas Google yang umum diketahui; perlu verifikasi kebijakan terbaru.\]
- Lima niche sekaligus untuk tim kecil berisiko membuat semuanya tipis. Rekomendasi: luncurkan dengan 2 kanal inti, tambah sisanya bertahap.

**Metrik sukses (usulan, angka target perlu disepakati):**

| Metrik | Target 3 bulan | Target 6 bulan |
| --- | --- | --- |
| Artikel orisinal terbit | 60 | 150 |
| Pageview bulanan | 10.000 | 50.000 |
| Status AdSense | Diajukan | Disetujui + aktif |
| Trafik dari sosial ke situs | 15% dari total | 25% dari total |
| Core Web Vitals (mobile) | Lulus semua | Lulus semua |

Angka di tabel adalah asumsi awal, bukan data. Silakan ganti sesuai kapasitas produksi konten.

## Pengguna & niche konten

Pembaca utama adalah pengguna mobile di Indonesia yang datang dari Google Search, Google Discover, dan tautan media sosial. Mereka membaca cepat, jadi halaman harus ringan dan iklan tidak boleh menutupi isi.

**Pengguna internal (CMS):**

| Peran | Bisa melakukan |
| --- | --- |
| Admin | Semua, termasuk pengaturan AdSense, menu, pengguna |
| Editor | Edit dan terbitkan semua artikel, kelola kategori |
| Penulis | Tulis draf, unggah gambar, ajukan review; tidak bisa terbitkan |

**Kanal konten dan sifatnya:**

| Kanal | Contoh konten | Format paling cocok | Catatan risiko |
| --- | --- | --- | --- |
| Berita Indonesia | Isu nasional, kebijakan, peristiwa | Berita singkat + explainer | Kecepatan; wajib sumber jelas |
| Gaming | Rilis game, tips, event esports, kode redeem | Panduan, daftar | Trafik musiman, kompetisi tinggi |
| Teknologi | Review HP, tips aplikasi, AI | Review, perbandingan, tutorial | Butuh gambar orisinal |
| Kebutuhan Publik | Cara urus KTP/SIM/BPJS, jadwal, bansos | Panduan langkah demi langkah | Info cepat kedaluwarsa; perlu tanggal "diperbarui" |
| Finansial | Pinjol legal, investasi dasar, pajak, harga emas | Explainer, kalkulator | YMYL: butuh disclaimer, sumber OJK/BI |

**Saran fokus:** mulai dari **Kebutuhan Publik** dan **Teknologi**. Keduanya evergreen (tetap dicari berbulan-bulan), cocok untuk SEO, dan aman untuk AdSense. Berita harian butuh kecepatan dan tenaga yang sulit disaingi media besar. \[Medium confidence: penilaian strategi, bukan data trafik.\]

## Kebutuhan fungsional

Tiga kelompok fitur wajib ada sebelum peluncuran: CMS, tampilan berita, dan pengaturan AdSense. Prioritas: P0 = wajib saat rilis, P1 = 1–2 bulan setelah rilis, P2 = nanti.

### A. CMS (pengalaman seperti WordPress)

| ID | Fitur | Prioritas |
| --- | --- | --- |
| CMS-1 | Editor visual (rich text): heading, gambar, kutipan, tabel, embed YouTube/TikTok/IG, tanpa harus menulis kode | P0 |
| CMS-2 | Field artikel: judul, slug, ringkasan, gambar utama + alt text + kredit, kategori, tag, penulis, tanggal terbit, tanggal diperbarui | P0 |
| CMS-3 | Status: draf, review, terjadwal, terbit; jadwal terbit otomatis | P0 |
| CMS-4 | Media library: unggah, cari, pakai ulang gambar; konversi otomatis ke WebP/AVIF dan ukuran responsif | P0 |
| CMS-5 | Field SEO per artikel: meta title, meta description, gambar OG, canonical, noindex | P0 |
| CMS-6 | Peran pengguna (Admin, Editor, Penulis) dengan login aman | P0 |
| CMS-7 | Halaman statis: Tentang, Redaksi, Kontak, Kebijakan Privasi, Disclaimer, Pedoman Media Siber | P0 |
| CMS-8 | Pengaturan situs: logo, menu, kategori unggulan, tautan sosial | P0 |
| CMS-9 | Pratinjau artikel sebelum terbit | P1 |
| CMS-10 | Redirect manager dan log 404 | P1 |
| CMS-11 | Riwayat revisi artikel | P1 |
| CMS-12 | Artikel "live update" untuk berita berkembang | P2 |

### B. Tampilan (minimalis, gaya portal berita)

- **Beranda:** 1 berita utama besar, 4 berita pilihan, lalu blok per kanal (5 artikel terbaru per kanal), daftar "Terpopuler".
- **Halaman artikel:** breadcrumb, judul, nama penulis + tautan profil, tanggal terbit dan diperbarui, gambar utama, isi, tag, tombol bagikan (WhatsApp paling atas untuk pembaca Indonesia), artikel terkait.
- **Halaman kategori, tag, penulis, pencarian** dengan paginasi.
- **Desain:** satu kolom di mobile, maksimal 2 kolom di desktop, font sistem atau 1 web font, mode gelap opsional (P1).
- **Kecepatan:** target LCP < 2,5 detik dan CLS < 0,1 di mobile. Slot iklan harus punya ruang yang dicadangkan supaya halaman tidak "meloncat".
- **SEO teknis:** sitemap XML (termasuk sitemap berita), RSS, schema NewsArticle/BreadcrumbList, Open Graph dan Twitter Card otomatis, URL rapi `/kanal/judul-artikel`.

### C. AdSense & penempatan iklan

Semua pengaturan iklan diatur dari CMS tanpa mengubah kode.

| ID | Fitur | Prioritas |
| --- | --- | --- |
| ADS-1 | Isi Publisher ID (`ca-pub-…`) sekali; skrip AdSense dimuat otomatis | P0 |
| ADS-2 | `ads.txt` dibuat otomatis dari Publisher ID | P0 |
| ADS-3 | Saklar Auto Ads hidup/mati | P0 |
| ADS-4 | Slot manual dengan kode ad unit per posisi: bawah header, dalam artikel (setelah paragraf ke-N), akhir artikel, sidebar (desktop), antar-daftar di beranda/kategori | P0 |
| ADS-5 | Aturan tampil per slot: halaman mana (beranda/artikel/kategori), perangkat (mobile/desktop), minimal panjang artikel | P1 |
| ADS-6 | Matikan iklan per artikel (misal berita duka atau konten sensitif) | P1 |
| ADS-7 | Ruang slot dicadangkan (tinggi minimum) dan lazy-load di bawah layar | P0 |
| ADS-8 | Banner persetujuan cookie/privasi; untuk pengunjung EEA/UK wajib CMP bersertifikat Google | P1 |
| ADS-9 | Mode "iklan mati" global untuk masa pengajuan atau darurat | P0 |

**Catatan kebijakan AdSense (perlu verifikasi langsung sebelum mengajukan):**

- Google tidak menerbitkan angka minimal artikel. Yang dinilai adalah konten orisinal, cukup banyak, navigasi jelas, dan halaman kebijakan privasi. \[Medium confidence: dari pengalaman umum dan dokumentasi bantuan AdSense; kebijakan bisa berubah.\]
- Konten hasil salin-tempel atau tulisan ulang berita media lain berisiko ditolak sebagai "low value content". \[Medium confidence.\]
- Untuk trafik dari EEA/UK, Google mewajibkan CMP bersertifikat. Untuk pembaca Indonesia, perlu kebijakan privasi yang sesuai UU PDP No. 27/2022. \[Medium confidence; perlu verifikasi kewajiban detail UU PDP untuk situs iklan.\]
- Tata letak iklan tidak boleh menyerupai menu atau tombol, dan jumlah iklan tidak boleh melebihi konten. Perlu verifikasi ke halaman kebijakan AdSense terbaru.

## Arsitektur CMS buatan sendiri di Cloudflare

**Keputusan:** CMS dikembangkan sendiri. Halaman publik disajikan sebagai file statis hasil build, sedangkan panel admin dan API berjalan di Worker dengan D1 (database) dan R2 (gambar). Pola ini menjaga trafik pembaca di luar kuota Worker yang paling sempit.

**Kenapa statis, bukan render per kunjungan:** Worker gratis dibatasi 100.000 request/hari dan CPU 10 ms per request. Lewat batas, situs error sampai 00:00 UTC (07:00 WIB). Request ke static assets tidak memanggil Worker. \[Medium confidence bahwa request static assets gratis dan tidak dihitung kuota; perlu verifikasi di halaman pricing Workers sebelum build.\]

&#91;embedded content: arsitektur · jalur penulis dan jalur pembaca\]

Worker hanya bekerja saat penulis menyimpan atau menerbitkan, sehingga kuota 100.000 request/hari tidak dipakai oleh pembaca.

### Komponen

| Komponen | Teknologi usulan | Fungsi | Kuota yang terpakai |
| --- | --- | --- | --- |
| Situs publik | Astro (output statis, tanpa JS default) di Workers Static Assets | Artikel, beranda, kategori, tag, penulis, sitemap, RSS | Static assets |
| Fallback artikel baru | Worker yang sama, hanya jalan jika file statis belum ada | Artikel yang baru terbit tampil seketika sebelum build berikutnya selesai | Request Worker, hanya untuk halaman "miss" |
| Panel admin | SPA (Svelte atau React) + editor TipTap, di `admin.gameriz.com` | UI menulis mirip WordPress | Static assets |
| API CMS | Worker + Hono | CRUD artikel, media, pengaturan, iklan, memicu build | Request Worker; volume kecil (ratusan per hari) |
| Database | D1 | Artikel, revisi, kategori, tag, pengguna, pengaturan, slot iklan, redirect | Baris dibaca/ditulis per hari |
| Media | R2 + domain `media.gameriz.com` | Gambar artikel | Storage + operasi R2 |
| Login admin | Cloudflare Access (Zero Trust) di depan admin, ditambah peran di D1 | Login aman tanpa membangun hashing password sendiri | Gratis sampai 50 pengguna \[Medium confidence, perlu verifikasi\] |
| Build & deploy | GitHub Actions menjalankan `astro build` + `wrangler deploy` | Rebuild situs setelah artikel terbit/diubah | Menit GitHub Actions, bukan kuota build Cloudflare |
| Penjadwalan | Cron Trigger tiap 5 menit | Terbitkan artikel terjadwal lalu picu build | Request Worker, 288/hari |
| Pencarian | Pagefind (indeks dibuat saat build) | Pencarian tanpa server | Static assets |

### Keputusan teknis penting

1. **Build dipicu, dibatasi (debounce).** Setelah terbit, API menunggu 2 menit untuk mengumpulkan perubahan lain, lalu memicu satu build. Target waktu dari klik "Terbitkan" sampai tayang statis: < 5 menit. Selama jeda itu fallback Worker yang melayani.
2. **Gambar dikompres di browser sebelum diunggah.** Admin membuat versi WebP 400/800/1600 px lalu mengunggah ke R2. Ini menghindari Cloudflare Images berbayar dan menghemat CPU Worker.
3. **Hindari kerja berat di Worker.** Hashing password, resize gambar, dan pembuatan gambar OG dikerjakan di browser atau saat build, bukan di Worker, karena batas CPU 10 ms.
4. **Konten disimpan dua bentuk.** JSON TipTap untuk diedit ulang, HTML bersih untuk dirender. Iklan dalam artikel disisipkan saat build berdasarkan aturan slot, bukan ditulis manual di isi artikel.
5. **Redirect.** Setiap ubah slug otomatis membuat redirect 301 di D1, lalu ditulis ke file `_redirects` saat build. Batas jumlah redirect statis perlu dicek. \[Low confidence soal angka batasnya.\]

### Skema data inti (D1)

`users`, `roles`, `posts` (judul, slug, ringkasan, konten JSON + HTML, status, waktu terbit/diperbarui, penulis, kategori, field SEO, flag matikan iklan), `post_revisions`, `categories`, `tags`, `post_tags`, `media` (key R2, alt, kredit, ukuran), `pages` (halaman statis), `menus`, `settings` (situs, sosial, AdSense), `ad_slots` (posisi, kode unit, aturan tampil), `redirects`, `build_jobs`.

### Batas free tier dan kapan akan mentok

Angka dibaca dari dokumentasi Cloudflare pada 1 Des 2026. \[High confidence untuk angka hari ini; bisa berubah.\]

| Layanan | Batas gratis | Perkiraan pemakaian awal | Kapan mentok |
| --- | --- | --- | --- |
| Workers | 100.000 request/hari, CPU 10 ms per request | API + cron + fallback: < 5.000/hari | Jika fallback dipakai melayani artikel viral; mitigasi: build cepat, cache |
| D1 | 5 juta baris dibaca/hari, 100.000 ditulis/hari, 500 MB per database | Build membaca semua artikel: 5.000 artikel × 20 build = 100.000 baris/hari | Puluhan ribu artikel dengan build sangat sering; mitigasi: build inkremental |
| R2 | 10 GB/bulan, 1 juta operasi tulis + 10 juta operasi baca per bulan | 3 ukuran × \~150 KB per gambar | Sekitar 20.000 gambar (estimasi) |
| KV | 100.000 baca, 1.000 tulis per hari, 1 GB | Opsional, untuk cache kecil | Jarang relevan |
| Static assets | Batas jumlah file per deploy \[Medium confidence: 20.000 file di plan gratis, sama seperti Pages\] | 1 file HTML per artikel + halaman daftar | Sekitar 10.000–15.000 artikel; mitigasi: batasi halaman tag, pindahkan arsip lama ke render Worker |

Sumber: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [D1 enforcement](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [KV pricing](https://developers.cloudflare.com/kv/platform/pricing/), [Pages limits](https://developers.cloudflare.com/pages/platform/limits/index.md).

Jika suatu saat mentok, langkah termurah adalah Workers Paid (sekitar US$5/bulan; perlu verifikasi harga terbaru), bukan pindah arsitektur.

## Kebutuhan SEO

SEO dibangun ke dalam CMS dan template, bukan plugin. Semua poin di bawah P0 kecuali disebut lain.

### Di editor (seperti Yoast/Rank Math)

- Field meta title dan meta description dengan penghitung karakter dan pratinjau tampilan Google.
- Slug bisa diedit; perubahan slug otomatis membuat redirect 301.
- Canonical URL, noindex, dan gambar OG per artikel.
- Peringatan sebelum terbit: alt text kosong, meta description kosong, judul terlalu panjang, tidak ada tautan internal. P1.
- Kata kunci fokus dan cek kemunculannya di judul, paragraf pertama, dan subjudul. P1.

### Di template (otomatis)

- HTML semantik: satu `h1`, `article`, `time datetime`, `lang="id"`.
- Structured data JSON-LD: `NewsArticle` atau `Article` (headline, gambar, datePublished, dateModified, author, publisher), `BreadcrumbList`, `Organization`, dan `Person` di halaman penulis.
- Open Graph + Twitter Card, gambar OG otomatis berisi judul (dibuat saat build).
- Meta `max-image-preview:large` dan gambar utama lebar ≥ 1200 px agar layak tampil di Google Discover. \[Medium confidence; perlu verifikasi pedoman Discover terbaru.\]
- URL rapi `/kanal/judul-artikel`, breadcrumb, tautan artikel terkait dan "terpopuler" untuk tautan internal.
- Halaman paginasi dengan canonical ke dirinya sendiri (bukan ke halaman 1).

### File teknis

- `sitemap.xml` berupa indeks, dipecah per bulan; ditambah sitemap Google News untuk artikel 2 hari terakhir. \[Medium confidence soal aturan 2 hari; perlu verifikasi.\]
- RSS per kanal dan RSS utama.
- `robots.txt` dan `ads.txt` dibuat dari pengaturan CMS.
- Halaman 404 yang membantu (pencarian + artikel populer), dan log 404 di admin untuk membuat redirect. P1.

### Kecepatan (Core Web Vitals)

- Target mobile: LCP < 2,5 detik, CLS < 0,1, INP < 200 ms.
- Nol JavaScript di halaman artikel kecuali iklan, embed, dan pencarian.
- Gambar dengan `width`/`height`, `srcset` WebP, lazy-load di bawah layar, preload gambar utama.
- Slot iklan dengan tinggi yang dicadangkan agar tidak menggeser isi.

### Sinyal kepercayaan (penting untuk berita dan finansial)

- Halaman profil penulis dengan bio dan keahlian.
- Tanggal terbit dan "diperbarui" tampil jelas.
- Halaman Redaksi, Pedoman Media Siber, Kebijakan Koreksi, Kontak.
- Kotak sumber/referensi di akhir artikel finansial dan layanan publik.

## Social media ke website

Prinsipnya: video pendek membangun jangkauan, situs menangkap nilainya (iklan + SEO). Setiap konten sosial harus punya "alasan untuk klik" ke artikel lengkap, misalnya langkah lengkap, tabel, atau kalkulator yang tidak muat di video.

| Platform | Peran | Cara mengarahkan ke situs |
| --- | --- | --- |
| TikTok | Jangkauan cepat, berita & tips 30–60 detik | Link di bio ke halaman "Link hari ini"; sebut kata kunci pencarian di video ("cari: gameriz cara urus SIM") |
| Instagram | Carousel ringkas (5–8 slide) + Reels | Link di bio, link sticker di Story, slide terakhir "baca lengkap di situs" |
| YouTube | Shorts untuk jangkauan, video panjang untuk explainer/review | Link di deskripsi dan komentar tersemat; video disematkan kembali di artikel |

**Fitur website yang mendukung (masuk backlog):**

- Halaman `/link` milik sendiri (pengganti Linktree) yang diatur dari CMS, berisi 5–10 artikel terbaru. P0.
- Parameter UTM otomatis per platform (`?utm_source=tiktok`) agar trafik sosial terukur di analytics. P0.
- Gambar OG otomatis berisi judul artikel, supaya tautan tampil bagus saat dibagikan di WhatsApp. P0.
- Field "Versi sosial" di CMS: caption IG, naskah 60 detik, dan hashtag, ditulis bersama artikel. P1.
- Embed video TikTok/YouTube di artikel, dimuat malas (lazy) supaya tidak memperlambat halaman. P1.

**Alur kerja satu topik:** riset kata kunci, tulis artikel di CMS, terbitkan, potong jadi 1 video pendek + 1 carousel, posting dengan tautan UTM, lalu cek trafik setelah 7 hari.

Catatan: tautan di caption TikTok/IG umumnya tidak bisa diklik, jadi link di bio tetap jalur utama. \[Medium confidence; fitur tautan platform sering berubah, perlu verifikasi.\]

## Non-fungsional, risiko, dan tahapan

### Kebutuhan non-fungsional

- **Biaya:** Rp0 untuk hosting di tahap awal; domain tetap berbayar per tahun.
- **Keamanan:** login admin dengan 2FA atau passkey, admin di subdomain terpisah, tidak ada plugin pihak ketiga tanpa review.
- **Backup:** ekspor D1 dan R2 otomatis mingguan ke tempat lain; uji pulihkan sekali sebulan.
- **Analytics:** Cloudflare Web Analytics (gratis, tanpa cookie) + Google Search Console. Google Analytics 4 opsional.
- **Aksesibilitas:** kontras teks cukup, alt text wajib di gambar utama, ukuran huruf isi minimal 17 px di mobile.

### Risiko utama

| Risiko | Kemungkinan | Dampak | Mitigasi |
| --- | --- | --- | --- |
| AdSense ditolak karena konten tipis atau mirip media lain | Tinggi | Tinggi | Ajukan setelah 30–40 artikel orisinal dan halaman redaksi lengkap (angka ini estimasi, bukan syarat resmi) |
| Kuota Worker habis (fallback dipakai terlalu banyak, atau bot menyerang API) | Sedang | Tinggi | Halaman publik statis, rate limit API, admin di balik Cloudflare Access, siapkan upgrade Workers Paid |
| Membangun CMS sendiri memakan waktu lebih lama dari perkiraan; fitur editor (TipTap, media, revisi) paling rumit | Sedang | Sedang | Rilis P0 dulu, P1 setelah situs jalan; pakai library matang (TipTap, Hono, Astro, Pagefind) |
| Konten finansial/kesehatan dianggap YMYL berkualitas rendah | Sedang | Tinggi | Profil penulis, sumber resmi (OJK, BI, kementerian), disclaimer, tanggal diperbarui |
| Lima niche membuat produksi tipis | Tinggi | Sedang | Mulai 2 kanal, tambah kanal saat ritme 1 artikel/hari stabil |
| Masalah hak cipta gambar/video | Sedang | Tinggi | Pakai foto sendiri, aset berlisensi, atau ilustrasi; cantumkan kredit |

### Tahapan

1. **Minggu 1:** skema D1, API dasar (Hono), login via Cloudflare Access, pipeline build + deploy otomatis.
2. **Minggu 2–3:** panel admin: editor TipTap, media library ke R2, kategori/tag, status + jadwal terbit, field SEO.
3. **Minggu 3–4:** tema publik Astro: beranda, artikel, kategori, penulis, sitemap, RSS, JSON-LD, Pagefind.
4. **Minggu 5:** pengaturan AdSense + slot iklan (mode "iklan mati"), halaman wajib, uji Core Web Vitals.
5. **Minggu 5–9:** isi 30–40 artikel orisinal di 2 kanal inti, mulai posting sosial dengan UTM.
6. **Minggu 9–10:** daftar Search Console, ajukan AdSense, aktifkan slot setelah disetujui.
7. **Bulan 3–6:** fitur P1 (revisi, pratinjau, cek SEO, log 404), buka kanal berikutnya.

Estimasi minggu di atas mengasumsikan 1 developer paruh waktu yang sudah familiar dengan TypeScript. Ini tebakan, bukan hasil hitungan.

### Pertanyaan terbuka

- [ ] Berapa orang yang akan menulis, dan berapa artikel per minggu yang realistis?
- [ ] Siapa yang develop CMS, berapa jam per minggu, dan sudah familiar dengan TypeScript/Astro?
- [ ] Siap bayar \~US$5/bulan jika free tier tidak cukup, atau harus benar-benar Rp0?
- [ ] Situs akan terdaftar sebagai media di Dewan Pers, atau diposisikan sebagai blog informasi? Ini mempengaruhi gaya "berita" dan tanggung jawab hukum.
- [ ] Kanal mana yang jadi 2 kanal pertama?
