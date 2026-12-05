// "Panduan": an in-CMS explainer of how the site and the CMS work, for the team. Static text only (no API calls);
// keep it in step with README.md when the publishing flow, roles or menus change.

const TOC = [
  ['gambaran', 'Gambaran singkat'],
  ['alur', 'Dari tulis sampai tayang'],
  ['status', 'Status artikel & peran'],
  ['menu', 'Isi menu CMS'],
  ['inggris', 'Edisi bahasa Inggris'],
  ['seo', 'SEO yang sudah otomatis'],
  ['iklan', 'Iklan'],
  ['masalah', 'Kalau ada masalah'],
  ['teknis', 'Catatan teknis'],
] as const;

export function Guide() {
  return (
    <div className="guide">
      <p className="muted">
        Halaman ini menjelaskan cara kerja gameriz.com dan CMS-nya. Hanya bisa dibuka oleh orang yang login ke CMS, tidak tampil di situs.
      </p>
      <nav className="box guide-toc" aria-label="Daftar isi">
        {TOC.map(([id, label]) => (
          <a key={id} href={`#/guide`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); }}>
            {label}
          </a>
        ))}
      </nav>

      <h2 id="gambaran">Gambaran singkat</h2>
      <div className="box">
        <p>gameriz.com terdiri dari dua bagian yang terpisah:</p>
        <ul>
          <li><strong>CMS</strong> (admin.gameriz.com): tempat menulis dan mengatur konten. Login lewat Cloudflare Access.</li>
          <li><strong>Situs publik</strong> (www.gameriz.com): halaman statis yang sudah jadi, jadi sangat cepat dan murah. gameriz.com otomatis diarahkan ke www.</li>
        </ul>
        <p>Data artikel disimpan di database Cloudflare <strong>D1</strong>. Gambar disimpan di <strong>R2</strong> dan disajikan dari media.gameriz.com. Situs punya 5 kanal: <em>berita, teknologi, kebutuhan publik, finansial, gaming</em>. Kanal gaming punya subkanal per game, misalnya Mobile Legends. Ada juga halaman game online di <code>/game-online</code>.</p>
        <p>Bahasa Indonesia adalah edisi utama di <code>/</code>. Edisi bahasa Inggris opsional per artikel dan tayang di <code>/en</code>.</p>
      </div>

      <h2 id="alur">Dari tulis sampai tayang</h2>
      <div className="box">
        <ol className="guide-steps">
          <li><strong>Tulis & klik Terbitkan.</strong> Artikel tersimpan di D1. Halaman artikelnya <em>langsung</em> bisa dibuka: selama build belum selesai, Worker menampilkannya dari database dengan template sederhana.</li>
          <li><strong>Masuk antrean build.</strong> Build tidak langsung jalan supaya jatah menit GitHub Actions hemat. Perubahan dicatat sebagai <em>queued</em> di menu Build &amp; cache.</li>
          <li><strong>Tiap 5 menit, cron mengirim 1 build</strong> untuk semua perubahan yang mengantre. 10 artikel yang terbit dalam 5 menit tetap cuma 1 build.</li>
          <li><strong>GitHub Actions membangun situs</strong> (±2–3 menit): mengambil data dari D1, membuat semua halaman, mengecek SEO, membuat indeks pencarian, lalu deploy ke Cloudflare.</li>
          <li><strong>Selesai.</strong> Artikel muncul di beranda, halaman kanal, tag, sitemap, RSS, dan URL-nya dikirim ke IndexNow (Bing, Copilot, ChatGPT search).</li>
        </ol>
        <p className="notice">Total waktu sampai muncul di semua daftar: sekitar <strong>3–8 menit</strong>. Kalau butuh lebih cepat, buka <a href="#/builds">Build &amp; cache</a> lalu klik <strong>Rebuild sekarang</strong>.</p>
        <p className="muted">Yang juga memicu build: artikel terjadwal yang terbit, edit artikel yang sudah terbit, tarik/hapus artikel, perubahan halaman, menu, pengaturan, slot iklan, profil penulis, dan redirect yang dihapus. Menyimpan draf <em>tidak</em> memicu build.</p>
      </div>

      <h2 id="status">Status artikel & peran</h2>
      <table className="table">
        <thead><tr><th>Status</th><th>Artinya</th></tr></thead>
        <tbody>
          <tr><td><span className="badge draft">draft</span></td><td>Masih ditulis. Tidak tampil di situs.</td></tr>
          <tr><td><span className="badge review">review</span></td><td>Penulis selesai dan minta dicek Editor. Belum tampil.</td></tr>
          <tr><td><span className="badge scheduled">terjadwal</span></td><td>Terbit otomatis pada tanggal &amp; jam yang diisi (dicek cron tiap 5 menit).</td></tr>
          <tr><td><span className="badge published">terbit</span></td><td>Tampil di situs.</td></tr>
        </tbody>
      </table>
      <table className="table" style={{ marginTop: 14 }}>
        <thead><tr><th>Peran</th><th>Bisa apa</th></tr></thead>
        <tbody>
          <tr><td><strong>Penulis</strong></td><td>Menulis artikel sendiri, mengedit selama masih draf/review, mengajukan review. <em>Tidak bisa</em> menerbitkan atau menjadwalkan.</td></tr>
          <tr><td><strong>Editor</strong></td><td>Semua yang Penulis bisa, plus mengedit &amp; menerbitkan artikel siapa pun, kanal &amp; tag, redirect, dan build &amp; cache.</td></tr>
          <tr><td><strong>Admin</strong></td><td>Semuanya, termasuk halaman statis, iklan, email pemain, pengaturan situs, dan mengelola pengguna.</td></tr>
        </tbody>
      </table>
      <p className="muted">Menambah orang: daftarkan emailnya di menu Pengguna <strong>dan</strong> di kebijakan Cloudflare Access. Saat orang keluar, hapus dari keduanya.</p>

      <h2 id="menu">Isi menu CMS</h2>
      <table className="table">
        <thead><tr><th>Menu</th><th>Fungsi</th></tr></thead>
        <tbody>
          <tr><td><a href="#/dashboard">Dasbor</a></td><td>Ringkasan: menunggu review, draf terakhir, terjadwal, baru terbit, dan kesiapan AdSense.</td></tr>
          <tr><td>Panduan</td><td>Halaman ini.</td></tr>
          <tr><td><a href="#/posts">Artikel</a></td><td>Daftar &amp; editor artikel. Di editor ada: gambar utama, Poin penting (2–5 kalimat jawaban langsung, bagus untuk Google &amp; AI), kanal/subkanal/tag, SEO, sumber, versi Inggris, versi sosial, label bersponsor, dan riwayat revisi (30 terakhir).</td></tr>
          <tr><td><a href="#/ai">Tulis dengan AI</a></td><td>Membuat <em>draf</em> dari kata kunci atau dari URL referensi (hanya sebagai sumber fakta). Hasil selalu draf dan wajib dicek faktanya. Gratis lewat Workers AI (±15–30 draf/hari untuk seluruh akun, reset 07.00 WIB).</td></tr>
          <tr><td><a href="#/media">Media</a></td><td>Pustaka gambar. Gambar otomatis dikompres ke WebP (400/800/1600 px) di browser sebelum diunggah.</td></tr>
          <tr><td><a href="#/categories">Kanal &amp; tag</a></td><td>Kelola kanal, subkanal (hub game), dan tag, termasuk nama &amp; slug Inggris.</td></tr>
          <tr><td><a href="#/pages">Halaman</a></td><td>Halaman statis publik (Tentang, Kontak, Kebijakan Privasi, dll.). Tampil di situs dan footer.</td></tr>
          <tr><td><a href="#/ads">Iklan</a></td><td>Slot AdSense, preset pendapatan, iklan sponsor langsung, dan jadwal iklan.</td></tr>
          <tr><td><a href="#/game-emails">Email pemain</a></td><td>Email yang dikumpulkan dari halaman game online. Bisa dicari, diunduh CSV, dan dihapus (permintaan hapus data UU PDP).</td></tr>
          <tr><td><a href="#/settings">Pengaturan</a></td><td>Nama situs, logo, sosial, menu header/footer, beranda, SEO (kode verifikasi), dan halaman /link.</td></tr>
          <tr><td><a href="#/redirects">Redirect</a></td><td>Pengalihan URL lama ke baru. Ganti slug artikel/kanal/halaman otomatis membuat redirect 301.</td></tr>
          <tr><td><a href="#/builds">Build &amp; cache</a></td><td>Riwayat build, tombol Rebuild sekarang, dan Bersihkan cache Cloudflare.</td></tr>
          <tr><td><a href="#/users">Pengguna</a></td><td>Admin: kelola pengguna &amp; peran. Lainnya: profil penulis sendiri.</td></tr>
        </tbody>
      </table>

      <h2 id="inggris">Edisi bahasa Inggris</h2>
      <div className="box">
        <ul>
          <li>Di editor artikel ada kotak <strong>Versi bahasa Inggris</strong>. Centang <em>Terbitkan versi bahasa Inggris</em> agar artikel juga tayang di <code>/en/…</code>. Tidak dicentang = hanya bahasa Indonesia.</li>
          <li>Tombol <strong>Terjemahkan dengan AI</strong> mengisi judul, slug, ringkasan, poin penting, isi, meta, dan alt. Hasilnya dibaca ulang dulu sebelum disimpan.</li>
          <li>Kanal Inggris: <code>/en/news</code>, <code>/en/tech</code>, dst. Situs otomatis memasang tombol EN/ID, hreflang, sitemap, RSS, dan pencarian per bahasa.</li>
        </ul>
      </div>

      <h2 id="seo">SEO yang sudah otomatis</h2>
      <div className="box">
        <ul>
          <li>Setiap build <strong>gagal</strong> kalau ada halaman tanpa judul, meta description, canonical, gambar OG, alt gambar, atau ada tautan internal rusak. Jadi situs tidak pernah tayang dalam keadaan rusak.</li>
          <li>Schema NewsArticle, Breadcrumb, Organization, dan profil penulis dibuat otomatis. Gambar OG (thumbnail share) berisi judul dibuat otomatis.</li>
          <li>Sitemap, Google News sitemap, RSS, <code>/llms.txt</code> (peta situs untuk asisten AI), dan IndexNow diperbarui setiap build.</li>
          <li>Halaman publik nyaris tanpa JavaScript, jadi skor kecepatan tinggi.</li>
          <li>Yang tetap tugas penulis: judul yang jelas, Poin penting, sumber yang bisa dicek, dan meta description yang menarik (maks. ±160 karakter).</li>
        </ul>
      </div>

      <h2 id="iklan">Iklan</h2>
      <div className="box">
        <ul>
          <li><strong>AdSense:</strong> atur di menu Iklan. Tombol <em>Terapkan preset pendapatan</em> memasang penempatan yang direkomendasikan (dalam artikel, sidebar sticky, setelah "Baca juga", akhir artikel, daftar artikel).</li>
          <li>Kode otomatis menjaga aturan AdSense: iklan hanya di antara paragraf, tidak terlalu rapat, dan tidak muncul di halaman tanpa konten (404, pencarian, halaman statis).</li>
          <li><strong>Iklan sponsor langsung</strong> (dijual sendiri) bisa dipasang di slot mana pun dengan jadwal tayang. Artikel bersponsor diberi label "Konten bersponsor" secara otomatis.</li>
          <li>Iklan per artikel bisa dimatikan dari editor.</li>
        </ul>
      </div>

      <h2 id="masalah">Kalau ada masalah</h2>
      <table className="table">
        <thead><tr><th>Gejala</th><th>Yang dilakukan</th></tr></thead>
        <tbody>
          <tr><td>Artikel sudah terbit tapi belum ada di beranda</td><td>Tunggu sampai 8 menit. Cek <a href="#/builds">Build &amp; cache</a>: kalau masih <em>queued</em>, klik Rebuild sekarang.</td></tr>
          <tr><td>Gambar sudah diganti tapi yang lama masih tampil</td><td>Build &amp; cache → <strong>Bersihkan cache Cloudflare</strong>.</td></tr>
          <tr><td>Status build <em>failed</em></td><td>Klik Rebuild sekarang. Kadang API Cloudflare/GitHub gangguan sebentar. Kalau gagal terus, minta developer cek log di GitHub Actions.</td></tr>
          <tr><td>Tulis dengan AI gagal "kuota habis"</td><td>Kuota gratis harian habis. Tunggu reset pukul 07.00 WIB.</td></tr>
          <tr><td>Tidak bisa masuk CMS / "token ditolak"</td><td>Logout (ikon di kiri bawah) lalu login lagi. Kalau masih gagal, pastikan email ada di Cloudflare Access dan di menu Pengguna.</td></tr>
          <tr><td>Penulis tidak bisa klik Terbitkan</td><td>Memang begitu aturannya. Penulis mengajukan review, lalu Editor/Admin yang menerbitkan.</td></tr>
          <tr><td>URL lama jadi 404 setelah ganti slug</td><td>Redirect dibuat otomatis. Kalau URL berasal dari luar (situs lama), tambahkan manual di menu Redirect.</td></tr>
        </tbody>
      </table>

      <h2 id="teknis">Catatan teknis</h2>
      <div className="box">
        <ul>
          <li><strong>Kode:</strong> repo GitHub <code>dwiantoros/gameriz</code> (private). Setiap push ke <code>main</code> otomatis men-deploy CMS dan/atau situs, tergantung folder yang berubah.</li>
          <li><strong>Teknologi:</strong> Cloudflare Workers (CMS API + fallback situs), D1 (database), R2 (gambar), Astro (situs statis), React + TipTap (CMS), GitHub Actions (build).</li>
          <li><strong>Jadwal otomatis:</strong> cron CMS tiap 5 menit (terbitkan artikel terjadwal + kirim build). Backup database tiap minggu ke GitHub (disimpan 90 hari). Gambar di R2 belum dibackup otomatis.</li>
          <li><strong>Kunci rahasia:</strong> GitHub secret <code>CLOUDFLARE_API_TOKEN</code> (deploy), secret Worker <code>GITHUB_TOKEN</code> (memicu build), <code>CLOUDFLARE_PURGE_TOKEN</code> (bersihkan cache). Kalau salah satu kedaluwarsa, build atau tombol terkait akan gagal dengan pesan di Build &amp; cache.</li>
          <li><strong>Hemat kuota:</strong> situs statis tidak memakai kuota Worker, dan menit GitHub Actions (repo private punya jatah bulanan) dihemat lewat antrean build 5 menit.</li>
          <li>Detail lengkap untuk developer ada di <code>README.md</code> di repo.</li>
        </ul>
      </div>
    </div>
  );
}
