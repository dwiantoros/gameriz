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

## Edisi bahasa Inggris (`/en`)

Bahasa Indonesia tetap edisi utama di root (`/`). Edisi Inggris ada di `/en` dan **opsional per artikel**:

- Di editor artikel ada kotak **🌐 Versi bahasa Inggris**. Centang *Terbitkan versi bahasa Inggris* agar artikel juga tampil di
  `/en/{kanal-inggris}/{slug-inggris}` saat artikelnya terbit. Tidak dicentang = artikel hanya berbahasa Indonesia.
- Tombol **✨ Terjemahkan dengan AI** mengisi judul, slug, ringkasan, poin penting, isi, meta, dan alt gambar dari isi editor saat ini
  (Workers AI gratis, atau Claude bila `ANTHROPIC_API_KEY` diisi). Hasilnya draf: dibaca ulang, lalu disimpan. Gambar dan embed tidak
  pernah dikirim ke/diubah oleh AI (diganti placeholder lalu dikembalikan). Terjemahan memakai kuota AI harian yang sama.
- Kanal punya nama/slug/deskripsi/disclaimer Inggris (`/en/news`, `/en/tech`, ...; diisi otomatis oleh migrasi `0005_english.sql`).
  Halaman statis dan profil penulis juga bisa diberi versi Inggris (opsional).
- Situs: header punya tombol **EN/ID**, tiap artikel yang punya terjemahan menautkan versi lainnya, `hreflang` + `x-default` di HTML dan
  sitemap, `inLanguage`/`translationOfWork` di JSON-LD, RSS `/en/rss.xml`, pencarian `/en/search` (indeks Pagefind terpisah per bahasa),
  gambar OG Inggris, Google News sitemap per bahasa, IndexNow. Beranda/kanal Inggris tanpa artikel otomatis `noindex`.
- Mengganti slug Inggris (artikel/kanal/halaman) otomatis membuat redirect 301, sama seperti edisi Indonesia.

## Subkanal (hub per game)

Kanal bisa punya **subkanal**, misalnya Gaming › Mobile Legends di `/gaming/mobile-legends` (migrasi `0006_topics.sql`, sudah berisi
6 hub game awal). Kelola di **Kanal & tag → Subkanal**, lalu pilih subkanal di editor artikel (kotak *Kanal & tag*).

- **URL artikel tidak berubah**: tetap `/{kanal}/{slug}`. Subkanal hanya muncul di breadcrumb (+ BreadcrumbList JSON-LD), kicker artikel,
  `about` di JSON-LD, halaman hub, dan skor artikel terkait. Memindah/menghapus subkanal tidak pernah memutus URL artikel.
- **Halaman hub** = intro dari redaksi (tulis dari pengalaman langsung), *Panduan pilihan* (maks. 6, dipilih manual), lalu semua artikel
  lain dengan paginasi (`/gaming/mobile-legends/page/2`). Schema `CollectionPage` + `ItemList`, masuk sitemap. Hub tanpa artikel otomatis `noindex`.
- Halaman kanal menautkan hub yang sudah punya artikel. Hub Inggris (`/en/gaming/mobile-legends`) hanya terbit bila ada artikel Inggris di dalamnya.
- Slug hub dan slug artikel berbagi alamat `/{kanal}/…`, jadi API menolak slug yang bentrok di kedua arah. Ganti slug/hapus hub = redirect 301 otomatis.

## Game online (`/game-online`)

Halaman game gaya menu konsol di `/game-online` (pilih game dengan klik, tombol panah, atau stik) dan satu halaman per game di
`/game-online/{slug}`. Enam game buatan sendiri (HTML5 Canvas, tanpa aset/library, ±2–5 KB per game): Ular Neon, Pecah Bata,
Gabung Angka, Kurir Lompat, Ingat Kartu, Hujan Meteor.

- **Data & teks** (nama, deskripsi, cara main, kontrol, tips, FAQ): `apps/web/src/lib/games.ts`. Hub, halaman game, sitemap,
  `llms.txt`, IndexNow, dan gambar OG membaca daftar ini.
- **Kode**: `public/scripts/game-shell.js` (pemutar bersama: loop, keyboard/sentuh/swipe/gamepad, skor & rekor, suara, layar penuh,
  jeda otomatis, gerbang email) + `public/scripts/games/{slug}.js` per game. Game baru = entri di `games.ts` + satu file game
  (`GZ.register(api => ({ reset, update, draw, press, release, pointer, swipe }))`) + sampul di `components/game/GameCover.astro`.
- **Gerbang email**: setelah `GATE_SECONDS` (300 detik, total semua game di satu browser) game dijeda dan meminta email + centang
  persetujuan. Worker situs publik menyimpannya di D1 `game_emails` (`POST /api/game-email`: cek Origin, honeypot, maks 5 email per IP
  per jam, IP hanya disimpan sebagai hash). Jika server gagal, pemain tetap boleh lanjut. Lihat, cari, unduh CSV, dan hapus email
  (permintaan hapus data UU PDP) di **CMS → Email pemain** (khusus Admin). Hitungan waktu ada di localStorage, jadi bisa direset
  pengguna yang menghapus data browser: ini pengumpul email, bukan paywall.
- **SEO**: setiap game punya teks unik yang terbaca tanpa JS, JSON-LD `VideoGame` + `FAQPage` + `BreadcrumbList`, gambar OG sendiri,
  dan tautan ke game lain + berita gaming. Rekor dan "terakhir dimainkan" disimpan di browser untuk membuat pemain kembali.
- **Balap Kart Gaspol** (`/game-online/balap-kart`, `party: true` di `games.ts`): game 3D (Three.js) sampai 4 pemain dengan layar
  terbagi + bot. Kode di `apps/web/src/kart/` (dibundel Astro ke `/_astro/`, ±185 KB gzip): `tracks.ts` (3 sirkuit; cek bentuknya
  dengan `node apps/web/scripts/kart-tracks-check.mjs`), `track.ts` (dunia 3D), `kart.ts` (model), `race.ts` (fisika, item, AI),
  `host.ts` (layar utama), `pad.ts` + `padui.ts` (gamepad HP). Pemain scan QR di lobi → `/pad?r={KODE}` di HP. Layar dan HP
  tersambung lewat WebSocket `GET /api/party/{KODE}` ke Durable Object `PartyRoom` (`apps/web/worker/party.ts`, hibernasi, hanya
  meneruskan pesan kecil, tidak menyimpan apa pun). Tanpa gerbang email dan tanpa popup/sidebar iklan. `?q=low` memaksa mode ringan.
  Biaya: setiap pesan dari HP adalah 1/20 permintaan Durable Object; HP mengirim input hanya saat berubah (setir maks. ~22×/detik),
  jadi satu balapan 3 menit dengan 4 HP kira-kira beberapa ratus sampai ~1.000 permintaan. Pantau di dashboard Cloudflare bila game ramai.
- **Iklan**: halaman game hanya memuat Auto ads (tanpa slot manual). Kebijakan AdSense melarang iklan di dekat kontrol game; pantau
  posisi Anchor ad di HP agar tidak menutupi tombol sentuh, dan matikan Anchor untuk `/game-online/*` bila perlu.

## Keamanan

**Sudah di kode**

- **Login & peran:** semua API memverifikasi JWT Cloudflare Access (RS256, issuer, audience, `exp`). Bypass login lokal
  (`DEV_USER_EMAIL`) hanya berlaku di `localhost`, walau variabel itu tidak sengaja terpasang di produksi.
- **CSRF:** request yang mengubah data wajib dari origin CMS sendiri (Origin / `Sec-Fetch-Site`) dan berformat JSON/multipart.
- **XSS:** HTML artikel/halaman disanitasi saat disimpan (tag & atribut whitelist, gambar hanya `https`, link `javascript:` dan `//host`
  dibuang, `target=_blank` otomatis `noopener noreferrer`, embed hanya dari domain asli YouTube/TikTok/Instagram) dan diperiksa lagi saat
  render. JSON-LD di-escape sehingga judul berisi `</script>` tidak bisa keluar dari tag. Semua URL dari CMS (logo, sosial, avatar, menu,
  /link, sumber, canonical, redirect) divalidasi di API dan lagi saat build.
- **Open redirect:** redirect hanya ke path situs (bukan `//host`) atau URL http(s) yang valid; dicek di API, build, dan Worker.
- **SSRF:** mode "URL referensi" AI hanya membuka halaman web publik (bukan IP, localhost, nama internal, port lain, atau domain sendiri),
  termasuk di setiap redirect.
- **Unggahan:** file dicek benar-benar WebP (magic bytes), ukuran dibatasi; body JSON maks 2 MB, unggahan maks 32 MB.
- **Data pribadi:** email pengguna hanya terlihat oleh Admin; situs statis tidak pernah memuat email.
- **Header:** CMS memakai CSP ketat (`script-src 'self'`, tanpa skrip inline), `frame-ancestors 'none'`, HSTS, `nosniff`, COOP/CORP;
  API memakai `default-src 'none'` + `no-store`; situs publik memakai HSTS, `X-Frame-Options`, CSP (`base-uri`, `object-src`,
  `frame-ancestors`, `form-action`, upgrade HTTPS) dan Permissions-Policy. `script-src` situs publik sengaja tidak dikunci karena AdSense
  memuat skrip dari banyak domain Google yang berganti-ganti; isi artikel sudah disanitasi sehingga tidak ada skrip dari pengguna.
- **Worker publik:** halaman 404 dan fallback di-cache 60 detik di edge sehingga bot pemindai URL acak tidak membebani D1.
- **CI:** workflow GitHub berjalan dengan izin `contents: read` saja.

**Harus diatur manual di dashboard (sekali)**

1. **SSL/TLS:** mode *Full (strict)*, *Always Use HTTPS* aktif, *Minimum TLS* 1.2, aktifkan **HSTS** (max-age 6 bulan+, include subdomains).
2. **DNS:** aktifkan **DNSSEC** dan pastikan semua record proxied (ikon oranye).
3. **Cloudflare Access (admin.gameriz.com):** wajibkan 2FA/passkey di identity provider, *Session duration* maks 24 jam, cookie
   *HttpOnly* + *SameSite=Lax* + *Binding Cookie* aktif. Hanya email tim di policy; hapus orang yang keluar dari policy **dan** dari menu Pengguna.
4. **WAF:** aktifkan *Cloudflare Managed Ruleset* (gratis), dan buat *Rate limiting rule* untuk `admin.gameriz.com/api/*`
   (mis. 300 request/menit per IP). Jangan aktifkan *Block AI bots* jika ingin dikutip AI (lihat bagian SEO).
5. **GitHub:** 2FA untuk semua anggota, *branch protection* di `main`, dan rotasi `GITHUB_TOKEN` (fine-grained, hanya repo ini) serta
   `CLOUDFLARE_API_TOKEN` (izin minimum) secara berkala.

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
  untuk mencoba AI lokal: `npx wrangler login` lalu `npm run dev:api:ai` (memakai kuota gratis akun Anda). Buka API lewat
  `http://localhost:8787` (bukan domain produksi): login lokal tanpa Access hanya berlaku di localhost.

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
