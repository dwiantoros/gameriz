// Halaman /pasang-iklan (media kit untuk calon pengiklan, edisi Indonesia saja).
// Posisi & format iklan yang dijual ada di sini; kontak, angka audiens, dan rate card diisi di CMS → Iklan → Iklan langsung
// (settings.sponsor). Ukuran slot game harus sama dengan yang dirender di /game-online/[slug].astro dan game.css.

export const ADVERTISE_PATH = '/pasang-iklan';
/** Tanggal isi halaman terakhir diperiksa (YYYY-MM-DD). */
export const ADVERTISE_UPDATED = '2026-12-05';

/** Gambar wireframe yang dipakai kartu posisi (komponen AdMock.astro). */
export type AdMockKind = 'leaderboard' | 'sidebar' | 'in-article' | 'in-feed' | 'article-end' | 'game-sidebar' | 'game-popup' | 'game-brand' | 'advertorial';

export interface Placement {
  id: string;
  name: string;
  group: 'situs' | 'game' | 'konten';
  mock: AdMockKind;
  /** Ukuran materi, mis. "300×600". */
  sizes: string[];
  devices: string;
  where: string;
  /** Kenapa posisi ini bernilai. */
  why: string;
  bestFor: string;
  /** Penanda kecil di kartu. */
  badge?: string;
}

export const PLACEMENT_GROUPS: { id: Placement['group']; title: string; lead: string }[] = [
  {
    id: 'game',
    title: 'Di game online',
    lead: 'Enam game gratis yang dimainkan langsung di browser HP dan PC. Pemain bertahan beberapa menit per sesi, jadi iklan di sini dilihat lebih lama dari banner biasa.',
  },
  {
    id: 'situs',
    title: 'Di artikel, beranda, dan kanal',
    lead: 'Banner display di halaman berita, panduan, kalkulator, dan ensiklopedia hero. Semua slot memesan ruangnya lebih dulu, jadi halaman tidak bergeser saat iklan dimuat.',
  },
  {
    id: 'konten',
    title: 'Konten bersponsor',
    lead: 'Untuk pesan yang butuh penjelasan lebih dari satu gambar: artikel dan game yang dibuat bersama merek Anda.',
  },
];

export const PLACEMENTS: Placement[] = [
  // ---------- game
  {
    id: 'game-sidebar',
    name: 'Sidebar game',
    group: 'game',
    mock: 'game-sidebar',
    sizes: ['300×600 (desktop)', '320×100 (HP, di bawah layar game)'],
    devices: 'Desktop + HP',
    where: 'Di samping layar game (desktop, ikut menempel saat digulir) dan di bawah tombol kontrol (HP), di semua halaman game.',
    why: 'Pemain menatap area ini selama ronde berlangsung, bukan sekilas lalu tergulir seperti banner artikel.',
    bestFor: 'Peluncuran game, top up & voucher game, gadget, minuman energi.',
    badge: 'Paling terlihat',
  },
  {
    id: 'game-popup',
    name: 'Popup antar-ronde',
    group: 'game',
    mock: 'game-popup',
    sizes: ['600×600 (1:1)'],
    devices: 'Desktop + HP',
    where: 'Muncul di layar game setelah game over, sebelum ronde berikutnya. Tidak pernah memotong permainan yang sedang berjalan.',
    why: 'Satu-satunya hal di layar saat muncul. Tombol lewati aktif setelah 5 detik dan popup paling sering tiap 3 ronde, jadi pemain tidak kesal.',
    bestFor: 'Promo terbatas, kode diskon, pra-registrasi game, kampanye awareness.',
    badge: 'Layar penuh game',
  },
  {
    id: 'game-brand',
    name: 'Sponsor game',
    group: 'game',
    mock: 'game-brand',
    sizes: ['Logo SVG/PNG transparan', 'Warna merek (hex)'],
    devices: 'Desktop + HP',
    where: 'Satu game menjadi milik merek Anda selama kampanye: logo di layar mulai, "dipersembahkan oleh" di bawah judul, plus slot sidebar dan popup di game itu.',
    why: 'Merek menempel pada pengalaman bermain, bukan hanya di sebelahnya. Tidak ada pengiklan lain di game tersebut.',
    bestFor: 'Kampanye 1-3 bulan, merek yang ingin dikenal oleh gamer.',
    badge: 'Eksklusif',
  },
  // ---------- situs
  {
    id: 'sidebar',
    name: 'Sidebar menempel',
    group: 'situs',
    mock: 'sidebar',
    sizes: ['300×600', '300×250'],
    devices: 'Desktop',
    where: 'Kolom kanan di artikel, beranda, dan kanal, di bawah daftar "Terpopuler". Tetap terlihat selama pembaca menggulir artikel.',
    why: 'Waktu tampil di layar paling panjang di desktop.',
    bestFor: 'Awareness merek, produk teknologi, aplikasi.',
  },
  {
    id: 'in-article',
    name: 'Dalam artikel',
    group: 'situs',
    mock: 'in-article',
    sizes: ['300×250', '336×280'],
    devices: 'Desktop + HP',
    where: 'Di antara paragraf artikel, mulai setelah paragraf kedua. Paling banyak satu iklan per ±250 kata, tidak pernah di dalam kutipan atau tabel.',
    why: 'Pembaca sedang fokus membaca. Di HP, posisi ini paling sering terlihat penuh.',
    bestFor: 'Kampanye yang menyasar topik tertentu (gaming, teknologi, keuangan).',
    badge: 'Terbanyak dilihat di HP',
  },
  {
    id: 'leaderboard',
    name: 'Leaderboard atas',
    group: 'situs',
    mock: 'leaderboard',
    sizes: ['970×90', '728×90'],
    devices: 'Desktop',
    where: 'Tepat di bawah menu utama di beranda dan halaman kanal.',
    why: 'Hal pertama yang dilihat pengunjung beranda.',
    bestFor: 'Pengumuman besar, peluncuran produk.',
  },
  {
    id: 'in-feed',
    name: 'Native di daftar artikel',
    group: 'situs',
    mock: 'in-feed',
    sizes: ['Gambar 1200×675', 'Judul ≤ 70 karakter', 'Nama merek'],
    devices: 'Desktop + HP',
    where: 'Di sela daftar artikel beranda dan kanal, berbentuk seperti kartu artikel dengan label "Sponsor".',
    why: 'Menyatu dengan konten, jadi diklik karena relevan, bukan karena tidak sengaja.',
    bestFor: 'Mengarahkan ke halaman produk atau artikel bersponsor.',
  },
  {
    id: 'article-end',
    name: 'Akhir artikel',
    group: 'situs',
    mock: 'article-end',
    sizes: ['300×250', '728×90'],
    devices: 'Desktop + HP',
    where: 'Setelah tombol bagikan, sebelum rekomendasi "Baca juga".',
    why: 'Dilihat pembaca yang menyelesaikan artikel, yaitu pembaca paling terlibat.',
    bestFor: 'Ajakan bertindak: unduh aplikasi, daftar, beli.',
  },
  // ---------- konten
  {
    id: 'advertorial',
    name: 'Artikel bersponsor',
    group: 'konten',
    mock: 'advertorial',
    sizes: ['600-1.000 kata', 'Gambar utama 1600×900', 'Maks. 2 tautan'],
    devices: 'Desktop + HP',
    where: 'Artikel di kanal yang relevan, ditulis redaksi bersama Anda, diberi label "Konten bersponsor". Tampil di beranda dan kanal seperti artikel lain.',
    why: 'Tetap bisa ditemukan lewat Google dan pencarian situs setelah kampanye selesai.',
    bestFor: 'Review produk, panduan, peluncuran yang perlu penjelasan.',
  },
];

export const SPECS: { item: string; rule: string }[] = [
  { item: 'Format file', rule: 'JPG, PNG, atau WebP. GIF animasi boleh untuk sidebar dan banner (maks. 3 putaran, tanpa kedip cepat).' },
  { item: 'Ukuran file', rule: 'Maks. 150 KB per gambar (popup 200 KB), agar halaman dan game tetap cepat di HP.' },
  { item: 'Resolusi', rule: 'Kirim 2× ukuran slot untuk layar tajam, mis. 600×1200 untuk slot 300×600.' },
  { item: 'Teks pada gambar', rule: 'Terbaca di HP: minimal setara 14 px pada ukuran slot. Sertakan teks alternatif (alt) singkat.' },
  { item: 'URL tujuan', rule: 'Satu URL https:// per materi. Boleh dengan UTM Anda sendiri, mis. ?utm_source=gameriz.' },
  { item: 'Suara & video', rule: 'Tidak ada suara otomatis. Video hanya di artikel bersponsor (embed YouTube).' },
  { item: 'Label', rule: 'Setiap iklan diberi label "Iklan" atau "Sponsor", dan tautannya memakai rel="sponsored".' },
];

export const STEPS: { title: string; text: string }[] = [
  { title: 'Hubungi kami', text: 'Ceritakan produk, target audiens, periode, dan posisi yang diminati lewat WhatsApp atau email.' },
  { title: 'Terima penawaran', text: 'Kami kirim rate card, ketersediaan slot, dan rekomendasi posisi dalam 1 hari kerja.' },
  { title: 'Kirim materi', text: 'Kirim gambar dan URL tujuan sesuai spesifikasi. Kami cek dan kirim pratinjau sebelum tayang.' },
  { title: 'Tayang & laporan', text: 'Iklan tayang sesuai jadwal. Laporan tayang (impresi terlihat) dan klik per hari dikirim setelah kampanye.' },
];

/** Kategori yang ditolak. Ditampilkan apa adanya di halaman. */
export const REJECTED = [
  'Judi online, taruhan, dan slot dalam bentuk apa pun',
  'Pinjaman online yang tidak terdaftar di OJK, investasi bodong, dan skema "cepat kaya"',
  'Cheat, hack, bot, atau penjualan akun yang melanggar aturan game',
  'Konten dewasa, rokok & vape, dan minuman beralkohol',
  'Obat, suplemen, atau produk kesehatan dengan klaim berlebihan',
  'Iklan yang meniru tampilan berita, notifikasi sistem, atau tombol unduh palsu',
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Berapa biaya pasang iklan?',
    a: 'Harga tergantung posisi, durasi, dan paket. Banner dihitung per minggu atau per bulan, artikel bersponsor dan sponsor game per kampanye. Hubungi kami untuk rate card terbaru; paket gabungan (misalnya sidebar game + popup + artikel) lebih hemat daripada membeli satuan.',
  },
  {
    q: 'Berapa lama minimal kontrak iklan?',
    a: 'Banner dan slot game minimal 1 minggu. Sponsor game minimal 1 bulan. Artikel bersponsor tayang permanen kecuali disepakati lain.',
  },
  {
    q: 'Apakah iklan muncul di HP?',
    a: 'Ya. Semua posisi tampil di HP kecuali sidebar menempel dan leaderboard (khusus desktop). Slot sidebar game punya versi banner 320×100 khusus HP, dan popup antar-ronde menyesuaikan layar HP.',
  },
  {
    q: 'Apakah popup di game mengganggu pemain?',
    a: 'Popup hanya muncul di antara ronde (setelah game over), tidak pernah saat game berjalan. Paling sering tiap 3 ronde dan minimal satu menit bermain sejak popup terakhir, dan tombol lewati aktif setelah 5 detik.',
  },
  {
    q: 'Bagaimana cara mengukur hasil iklan?',
    a: 'Untuk slot game kami menghitung tayang terlihat (minimal separuh iklan di layar selama 1 detik) dan klik per hari, lalu mengirim laporannya. Untuk mengukur konversi di situs Anda, tambahkan parameter UTM pada URL tujuan.',
  },
  {
    q: 'Siapa yang membuat materi iklan?',
    a: 'Anda mengirim materi jadi sesuai spesifikasi. Untuk artikel bersponsor, redaksi kami yang menulis berdasarkan brief Anda, dan Anda mendapat draf untuk diperiksa sebelum terbit.',
  },
  {
    q: 'Apakah artikel bersponsor ditandai?',
    a: 'Ya. Artikel bersponsor diberi label "Konten bersponsor" dan tautannya memakai rel="sponsored", sesuai pedoman Dewan Pers dan Google. Label ini menjaga kepercayaan pembaca, yang juga menguntungkan merek Anda.',
  },
];
