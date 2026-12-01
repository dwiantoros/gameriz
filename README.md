# gameriz.com

Situs berita minimalis + CMS buatan sendiri di Cloudflare (Workers + D1 + R2), sesuai [PRD Website gameriz.com.md](PRD%20Website%20gameriz.com.md).

## Arsitektur

```
Penulis ──► admin.gameriz.com (Cloudflare Access: login + 2FA)
              │  apps/admin  : SPA React + TipTap (static assets)
              │  apps/api    : Worker Hono  ──► D1 (data)  ──► R2 (gambar, media.gameriz.com)
              │                     │ cron 5 menit: terbitkan artikel terjadwal
              │                     └─► GitHub Actions (repository_dispatch, debounce 2 menit)
              │                              └─► fetch D1 → astro build → pagefind → wrangler deploy
Pembaca ──► www.gameriz.com (gameriz.com → 301 ke www)
              apps/web : file statis (tidak memakai kuota Worker)
                         + Worker kecil yang hanya jalan jika file tidak ada:
                           artikel baru sebelum build selesai, redirect baru, log 404
```

| Folder | Isi |
| --- | --- |
| `packages/shared` | Tipe, slug, aturan slot iklan, render isi artikel (sisip iklan, embed, srcset) |
| `apps/api` | Worker API CMS + migrasi D1 (`migrations/0001_init.sql`) |
| `apps/admin` | Panel admin (editor TipTap, media library, SEO, iklan, pengguna) |
| `apps/web` | Situs publik Astro statis + Worker fallback (`worker/index.ts`) |
| `.github/workflows` | Build & deploy otomatis, backup D1 mingguan |

## Jalankan lokal

```bash
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # login lokal tanpa Cloudflare Access
npm run db:migrate:local
npm run dev:api      # API di http://localhost:8787
npm run dev:admin    # Admin di http://localhost:5173 (proxy /api ke 8787)
npm run dev:web      # Situs publik di http://localhost:4321 (pakai data contoh)
```

`apps/web` memakai data contoh jika variabel D1 tidak diisi. Untuk build dengan data asli, set
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`, lalu `npm run build:web`.

## Setup produksi (sekali)

1. **D1:** `npx wrangler d1 create gameriz` → salin `database_id` ke secret GitHub `D1_DATABASE_ID`
   (workflow mengganti `REPLACE_WITH_D1_DATABASE_ID` di `wrangler.jsonc` saat deploy).
2. **R2:** buat bucket `gameriz-media`, hubungkan custom domain `media.gameriz.com` (akses publik baca).
3. **Cloudflare Access:** buat aplikasi Self-hosted untuk `admin.gameriz.com`, kebijakan berisi email tim,
   wajibkan 2FA/passkey di identity provider. Isi `ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` di `apps/api/wrangler.jsonc`.
4. **Admin pertama:** isi `BOOTSTRAP_ADMIN_EMAIL` di `apps/api/wrangler.jsonc`. Login pertama dengan email itu
   otomatis menjadi Admin (hanya jika tabel pengguna masih kosong). Pengguna lain ditambah dari menu Pengguna.
5. **Pemicu build:** buat GitHub fine-grained token (repo ini, izin *Contents: read & write*), lalu
   `npx wrangler secret put GITHUB_TOKEN` di `apps/api`, dan isi `GITHUB_REPO` (`owner/repo`).
6. **Secret GitHub Actions:** `CLOUDFLARE_API_TOKEN` (izin Workers Scripts edit, D1 edit),
   `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`. Opsional *variables*: `SITE_URL`, `MEDIA_BASE_URL`.
7. **Domain utama `www.gameriz.com`:** buat Redirect Rule di dashboard Cloudflare (`gameriz.com/*` → `https://www.gameriz.com/$1`, 301) dan pastikan ada record DNS proxied untuk `gameriz.com` (mis. `A 192.0.2.1`, ikon oranye) agar redirect bisa jalan.
8. Push ke `main`: workflow menjalankan migrasi D1, deploy CMS, lalu build + deploy situs.

## Iklan (AdSense): penempatan untuk pendapatan

Tombol **⚡ Terapkan preset pendapatan** di CMS → Iklan memasang penempatan rekomendasi (kode ad unit dan status aktif yang sudah diisi tidak hilang):

| Posisi | Jenis unit | Nilai | Aturan |
| --- | --- | --- | --- |
| Dalam artikel | In-article (native) | Tinggi | Setelah paragraf 2, ulang tiap 5 paragraf, maks 3; artikel ≥ 300 kata |
| Sidebar | Half-page 300×600, **sticky** | Tinggi | Desktop saja; tetap terlihat selama membaca |
| Setelah "Baca juga" | Multiplex | Tinggi | Pembaca selesai membaca dan mencari bacaan berikutnya |
| Akhir artikel | Display responsif | Sedang | Setelah tombol bagikan |
| Daftar artikel | In-feed (butuh layout key) | Sedang | Tiap 4 item, maks 3 (beranda, kanal, tag, penulis) |
| Bawah header | Leaderboard | Rendah | Desktop saja (di mobile menekan konten ke bawah) |

Pengaman otomatis di kode:

- Iklan dalam artikel hanya di antara paragraf utama (tidak di dalam kutipan, tabel, daftar, atau embed), minimal 3 paragraf antar-iklan,
  tidak di 2 paragraf terakhir, dan maksimal 1 iklan per ±250 kata (maks 5) agar konten selalu lebih banyak dari iklan.
- Halaman tanpa konten (404, pencarian, /link, halaman statis) tidak memuat iklan, sesuai kebijakan AdSense.
- Ruang iklan dicadangkan (CLS), dimuat ±1 layar sebelum terlihat, dan preconnect ke domain AdSense hanya di halaman beriklan.
- Pratinjau lokal: `SAMPLE_ADS=1 npm run build:web` (publisher ID dummy, kotak iklan terlihat sebagai ruang kosong).

Di dasbor AdSense: aktifkan Auto ads hanya untuk **Anchor** dan **Vignette** (bernilai tinggi di mobile), matikan in-page otomatis,
izinkan semua kategori dan jaringan iklan, lalu pantau laporan per unit iklan tiap minggu.

## Tulis dengan AI

Menu **✨ Tulis dengan AI** di CMS membuat **draf** artikel. Dua mode:

- **Dari kata kunci:** AI menulis artikel yang menjawab maksud pencarian kata kunci.
- **Dari artikel referensi (URL):** halaman dipakai **hanya sebagai sumber fakta**. Prompt mewajibkan struktur, sudut pandang,
  dan kalimat sendiri; URL referensi otomatis masuk daftar sumber. Menyalin atau memparafrasakan media lain berisiko ditolak
  AdSense, melanggar kebijakan spam Google, dan hak cipta.

Hasilnya lengkap: judul, slug, ringkasan, Poin penting, meta SEO, tag, kanal, isi HTML, sumber, dan versi sosial (caption, naskah video, hashtag).
Hasil **selalu draf**, ditandai "ditulis AI" di editor, dengan catatan fakta yang perlu dicek. Tidak ada yang terbit otomatis.

**Gratis (default): Cloudflare Workers AI**, model `@cf/openai/gpt-oss-120b`

- Aktif otomatis lewat binding `"ai"` di `apps/api/wrangler.jsonc`. Tanpa API key, tanpa kartu kredit.
- Workers Free mendapat **10.000 neuron per hari** untuk seluruh akun (reset 00.00 UTC = 07.00 WIB). Satu draf ±300–600 neuron, jadi ±15–30 draf per hari.
  Jika habis, permintaan gagal dengan pesan jelas (tidak ditagih).
- Tidak ada riset web: mode kata kunci menulis dari pengetahuan model, jadi angka/harga/tanggal **wajib dicek** editor.
  Untuk topik terbaru, pakai mode URL dengan sumber resmi. Mode URL: Worker membaca halaman sendiri (HTMLRewriter, hemat CPU).
- Ganti model lewat variabel `WORKERS_AI_MODEL` jika perlu.
- Lokal: binding AI selalu berjalan di Cloudflare dan butuh login. `npm run dev:api` berjalan tanpa AI (offline);
  untuk mencoba AI lokal: `npx wrangler login` lalu `npm run dev:api:ai` (memakai kuota gratis akun Anda).

**Premium (opsional, berbayar): Claude** (`claude-opus-5-5`) dengan riset web dan web fetch di server Anthropic

- Muncul hanya jika secret `ANTHROPIC_API_KEY` diisi (`npx wrangler secret put ANTHROPIC_API_KEY` di `apps/api`). Kualitas tulisan lebih baik dan fakta diambil dari pencarian web.
- Kira-kira US$0,10–0,40 per draf. Fallback penolakan server-side (`fallbacks: "default"`) aktif.

Umum: batas `AI_DAILY_LIMIT` draf per pengguna per 24 jam (default 20); token dicatat di tabel `ai_jobs`; Worker mengirim progres ke browser selama menunggu.

## SEO, kecepatan, dan kutipan AI

**Sudah otomatis di kode**

- Setiap build menjalankan `apps/web/scripts/seo-check.mjs`. Build **gagal** jika ada halaman tanpa 1 `<h1>`, title,
  meta description, canonical absolut, og:image, meta robots, JSON-LD valid, alt gambar, ada tautan internal rusak,
  atau skrip render-blocking/tidak dikenal. Peringatan (judul > 70 karakter, deskripsi pendek, gambar tanpa ukuran) dicetak di log.
- Halaman publik: 0 JavaScript (kecuali iklan/embed/pencarian), 1 CSS (±6,5 KB gzip), 1 font (22 KB, di-preload),
  header `Link` untuk Cloudflare Early Hints, dan Speculation Rules (prefetch saat kursor/tap) agar pindah halaman terasa instan.
- Schema: `NewsMediaOrganization` + `WebSite` + `NewsArticle`/`Article` (author `Person`, `abstract` dari Poin penting,
  `citation` dari daftar sumber, `wordCount`) + `BreadcrumbList` + `ProfilePage` penulis.
- **Poin penting** di editor: 2–5 kalimat jawaban langsung di atas artikel. Ini bentuk yang paling mudah dikutip featured snippet Google dan mesin jawaban AI.
- `robots.txt` mengizinkan mesin pencari dan crawler AI pencarian (OAI-SearchBot, ChatGPT-User, Claude-SearchBot,
  PerplexityBot, dll.) dengan `Content-Signal: search=yes, ai-input=yes`. Izin **pelatihan** AI (`ai-train`) sengaja
  tidak diisi: itu keputusan bisnis redaksi.
- `/llms.txt`: peta situs Markdown untuk asisten AI (kanal, halaman redaksi, 60 artikel terbaru dengan ringkasan).
- IndexNow: setelah deploy, URL baru/diperbarui dikirim ke Bing/Yandex (indeks Bing juga dipakai Copilot dan ChatGPT search).

**Harus diatur manual (sekali)**

1. Cloudflare → *Security → Bots*: matikan **Block AI bots** dan **Manage robots.txt** bawaan Cloudflare jika aktif.
   Zona baru di Cloudflare bisa memblokir crawler AI secara default; jika begitu, situs tidak akan bisa dikutip AI apa pun isi `robots.txt`.
2. Cloudflare → *Speed → Optimization*: aktifkan **Early Hints**. Brotli aktif otomatis.
3. Google Search Console: verifikasi domain, kirim `https://www.gameriz.com/sitemap.xml` dan `/news-sitemap.xml`.
   Isi kode verifikasi di CMS → Pengaturan → SEO.
4. Bing Webmaster Tools: impor dari Search Console, kirim sitemap yang sama.
5. IndexNow: buat kunci acak (mis. `openssl rand -hex 16`) dan simpan sebagai secret GitHub `INDEXNOW_KEY`.
6. Setelah live, cek skor di [PageSpeed Insights](https://pagespeed.web.dev/) dan [Rich Results Test](https://search.google.com/test/rich-results).

## Status terhadap PRD

**CMS (A)**
- [x] CMS-1 Editor visual TipTap: heading, gambar, kutipan, tabel, embed YouTube/TikTok/IG
- [x] CMS-2 Field artikel lengkap (judul, slug, ringkasan, gambar utama + alt + kredit, kategori, tag, penulis, tanggal terbit/diperbarui)
- [x] CMS-3 Status draf/review/terjadwal/terbit + cron 5 menit
- [x] CMS-4 Media library: unggah, cari, pakai ulang; kompres ke WebP 400/800/1600 di browser
- [x] CMS-5 Field SEO: meta title/description, OG, canonical, noindex
- [x] CMS-6 Peran Admin/Editor/Penulis, login via Cloudflare Access
- [x] CMS-7 Halaman statis wajib (di-seed sebagai placeholder, **isi harus ditulis redaksi**)
- [x] CMS-8 Pengaturan situs, menu, beranda, sosial
- [ ] CMS-9 Pratinjau sebelum terbit (P1)
- [x] CMS-10 Redirect manager + log 404
- [x] CMS-11 Riwayat revisi (30 terakhir per artikel, bisa dimuat ulang)
- [ ] CMS-12 Live update (P2)

**Tampilan (B) & SEO:** beranda (utama + 4 pilihan + blok per kanal + terpopuler), artikel (breadcrumb, penulis,
terbit/diperbarui, bagikan dengan WhatsApp paling atas, terkait), kategori/tag/penulis berpaginasi, pencarian
Pagefind, sitemap indeks per bulan + Google News, RSS utama & per kanal, JSON-LD NewsArticle/Article +
BreadcrumbList + Organization + Person, OG image otomatis berisi judul, `robots.txt`, halaman 404 yang membantu,
cek SEO sebelum terbit (P1, sudah ada), mode gelap via preferensi sistem.

**AdSense (C):** ADS-1, 2, 3, 4, 7, 9 (P0) selesai; ADS-5 (aturan per halaman/perangkat/panjang) dan ADS-6
(matikan iklan per artikel) juga sudah ada. Default: **mode iklan mati aktif** sampai Anda mematikannya.
- [ ] ADS-8 Banner persetujuan: untuk EEA/UK pakai CMP bersertifikat Google, aktifkan di AdSense → *Privacy & messaging* (tanpa kode).

**Sosial:** halaman `/link`, tautan UTM siap salin per platform di editor, field "versi sosial" (caption, naskah, hashtag).

## Yang perlu Anda ketahui

- **Auto Ads:** saklar di CMS memuat skrip AdSense di semua halaman. Auto Ads juga harus diaktifkan di dasbor AdSense.
- **Fallback Worker** merender artikel baru dengan template sederhana (tanpa slot iklan manual) selama < 5 menit
  sampai build statis selesai. Hasilnya di-cache 60 detik.
- **AVIF tidak dibuat:** browser belum andal meng-encode AVIF lewat canvas; hanya WebP.
- **Batas file statis** (perkiraan 20.000 per deploy, perlu verifikasi): `postbuild.mjs` memperingatkan di 80% dan
  menggagalkan build jika lewat. Tiap artikel = 1 HTML + 1 OG PNG. Halaman tag dengan 1 artikel diberi noindex.
- **Backup:** D1 diekspor tiap minggu sebagai artifact GitHub (90 hari). Backup R2 belum otomatis; gunakan `rclone sync`
  ke penyimpanan lain jika perlu.
- Angka batas free tier dan aturan Google (Discover, News sitemap 2 hari, ads.txt) mengikuti PRD dan bertanda
  "perlu verifikasi" di sana.
