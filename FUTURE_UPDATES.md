# Future updates

Ide yang sudah dibahas tapi sengaja ditunda. Masing-masing ditulis dengan alasan, untung-rugi, dan kapan layak dikerjakan.

---

## 1. Jadikan repo GitHub public (GitHub Actions gratis tanpa batas)

**Sekarang:** repo `dwiantoros/gameriz` private. Setiap build situs dan deploy CMS memakai jatah menit GitHub Actions
(paket Free: 2.000 menit/bulan). Setelah optimasi Desember 2026 (antrean build per 5 menit, tanpa `sleep 120`, job hanya
jalan untuk bagian yang berubah), satu build konten sekitar 1 menit.

**Usulan:** ubah repo menjadi public. Di repo public, menit GitHub Actions untuk runner standar gratis tanpa batas.

**Untung**
- Kuota menit Actions tidak perlu dipantau lagi, berapa pun jumlah artikel yang terbit.

**Rugi / risiko**
- Seluruh kode (CMS, worker, workflow) dan riwayat commit bisa dibaca siapa saja.
- Secret (token Cloudflare, GitHub, API key) tetap aman di GitHub Secrets dan `wrangler secret`, **asalkan** tidak pernah
  ter-commit. Sebelum dibuat public, riwayat git wajib diperiksa (misalnya dengan `gitleaks` atau `trufflehog`). Kalau
  ada secret yang pernah ter-commit, secret itu harus diganti (rotate), bukan cukup dihapus dari commit terbaru.
- `apps/api/wrangler.jsonc` berisi ID database D1, `ACCESS_AUD`, dan domain tim Access. Ini bukan secret, tapi jadi terlihat.
- `PRD Website gameriz.com.md` berisi rencana bisnis. Pindahkan dulu ke tempat lain kalau tidak ingin terbaca publik.

**Kapan layak:** kalau pemakaian di Settings → Billing → Usage mulai mendekati 2.000 menit/bulan, atau kalau ingin
bebas dari pemantauan kuota sama sekali.

---

## 2. Pindahkan penghitung iklan sponsor ke Workers Analytics Engine

**Sekarang:** setiap kali iklan sponsor di `/game-online` tampil atau diklik, worker situs menulis 1 baris ke D1
(`POST /api/ad-event` → tabel `ad_events`, lihat `apps/web/worker/index.ts`). Jatah tulis D1 paket gratis: 100.000
baris/hari, dan jatah itu dipakai bersama seluruh CMS.

**Apa itu Workers Analytics Engine:** layanan Cloudflare yang dibuat khusus untuk mencatat event dalam jumlah besar
(tayangan, klik, hit). Worker cukup memanggil `env.ADS.writeDataPoint({ blobs: [campaign, slot, 'view'], indexes: [campaign] })`
tanpa `await`. Penulisannya tidak dihitung sebagai tulis D1 dan tidak memperlambat respons. Datanya dibaca lewat SQL API.
Paket gratis Workers termasuk 100.000 data point/hari. Paket Workers Paid termasuk 10 juta/bulan, lalu sekitar $0,25
per juta berikutnya.

**Untung**
- Tidak ada risiko jatah tulis D1 habis karena trafik iklan. Kalau jatah D1 habis, CMS ikut gagal menyimpan artikel.
- Cocok untuk trafik tinggi; lebih ringan daripada `INSERT ... ON CONFLICT` ke D1 di setiap tayangan.

**Rugi**
- Data hanya disimpan 3 bulan. Kalau laporan untuk sponsor butuh data lebih lama, ringkasan harian harus disalin ke D1
  oleh cron (misalnya sekali sehari: 1 baris per kampanye per slot).
- Halaman statistik iklan di CMS (`GET /ad-stats` di `apps/api/src/routes/admin.ts`) harus diubah supaya membaca dari SQL
  API Analytics Engine. Ini butuh API token dengan izin "Account Analytics Read".
- Hasil hitungannya dari sampling saat volumenya sangat tinggi: cukup akurat untuk laporan, tapi bukan angka per-event yang
  persis.

**Alternatif lebih murah:** tetap di D1, tapi catat hanya sebagian tayangan (misalnya 1 dari 10, lalu dikali 10 saat
dilaporkan). Klik tetap dicatat semua karena jumlahnya kecil.

**Kapan layak:** kalau D1 → gameriz → Metrics di dashboard Cloudflare menunjukkan rows written per hari mulai mendekati
puluhan ribu, atau sebelum menjual kampanye sponsor dengan trafik besar.
