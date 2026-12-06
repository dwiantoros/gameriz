// Game online gratis di /game-online (edisi Indonesia saja). Semua game buatan Gameriz sendiri: mekanik genre klasik
// (ular, pecah bata, gabung angka, runner, kartu memori, penembak luar angkasa, balap kart, sepak bola) dengan nama, aturan, dan
// tampilan sendiri. Hub, halaman game, sitemap, llms.txt, dan gambar OG membaca daftar ini; kode tiap game 2D ada di
// public/scripts/games/{slug}.js. Game "party" punya pemutar 3D sendiri dengan HP sebagai gamepad: party 'kart' =
// Balap Kart Gaspol (src/components/game/KartPlayer.astro + src/kart/, HP lewat /pad), party 'bola' = Sepak Bola
// Gaspol (src/components/game/BolaPlayer.astro + src/bola/, HP lewat /pad-bola).
import type { Post, SiteData } from './data';

export const GAME_BASE = '/game-online';
/** Tanggal halaman game terakhir diperiksa redaksi (YYYY-MM-DD). Naikkan setiap kali game atau teksnya diubah. */
export const GAMES_UPDATED = '2026-12-06';
export const GAMES_PUBLISHED = '2026-12-05';
/** Detik bermain (total semua game) sebelum pemain diminta email untuk lanjut. */
export const GATE_SECONDS = 300;

export type GameTag = 'Retro' | 'Arcade' | 'Puzzle' | 'Santai' | 'Aksi' | 'Balap' | 'Olahraga' | 'Multiplayer';

/** Tombol virtual di layar sentuh. dpad = 4 arah, lr = kiri/kanan, lr-a = kiri/kanan + aksi, a = satu tombol aksi, none = ketuk kanvas. */
export type TouchPad = 'dpad' | 'lr' | 'lr-a' | 'a' | 'none';

export interface Game {
  slug: string;
  name: string;
  /** Satu baris di kartu dan di bawah judul. */
  tagline: string;
  /** Meta description (≤160 karakter). */
  description: string;
  /** Genre schema.org VideoGame, mis. "Arcade". */
  genre: string;
  tags: GameTag[];
  era: 'Retro' | 'Modern';
  /** Warna aksen kartu dan latar konsol (hex). */
  color: string;
  color2: string;
  /** Ukuran logis kanvas (px); CSS menskalakannya. */
  w: number;
  h: number;
  pad: TouchPad;
  /** Tombol aksi tambahan di samping d-pad (label untuk pembaca layar), mis. "Batalkan langkah". */
  padA?: string;
  /** Kata untuk skor di HUD ("Skor", "Langkah", ...). */
  scoreLabel: string;
  /** Skor lebih kecil lebih baik (mis. jumlah langkah). */
  lowerIsBetter?: boolean;
  minutes: string;
  intro: string;
  howTo: string[];
  keys: { key: string; touch: string; action: string }[];
  tips: string[];
  faq: { q: string; a: string }[];
  /**
   * Game 3D multipemain dengan pemutar sendiri (bukan game-shell.js): layar laptop/TV + HP sebagai gamepad (scan QR).
   * Tanpa gerbang email dan tanpa iklan popup, karena dimainkan bersama dan tidak boleh disela.
   */
  party?: 'kart' | 'bola';
  /** Jumlah pemain maksimum (JSON-LD numberOfPlayers). */
  maxPlayers?: number;
}

export const GAMES: Game[] = [
  {
    slug: 'sepak-bola',
    name: 'Sepak Bola Gaspol',
    tagline: 'Sepak bola 3D sampai 4 pemain, HP jadi stik',
    description: 'Main Sepak Bola Gaspol gratis: sepak bola 3D 5, 7, atau 11 pemain, sampai 4 orang di satu layar dengan HP sebagai stik lewat scan QR. Tanpa download.',
    genre: 'Sports',
    tags: ['Olahraga', 'Multiplayer', 'Aksi'],
    era: 'Modern',
    color: '#16a34a',
    color2: '#064e2b',
    w: 1280,
    h: 720,
    pad: 'none',
    scoreLabel: 'Gol',
    minutes: '2–6 menit per pertandingan',
    party: 'bola',
    maxPlayers: 4,
    intro:
      'Sepak Bola Gaspol adalah game sepak bola 3D yang dimainkan ramai-ramai di satu layar. Buka game di laptop atau TV, lalu setiap pemain scan kode QR di layar dengan kamera HP: HP langsung berubah menjadi stik, tanpa install aplikasi. ' +
      'Sampai 4 orang bisa satu tim melawan CPU atau saling berhadapan di tim berbeda. Pilih format 5, 7, atau 11 pemain per tim, delapan tim fiktif dengan seragam masing-masing, pertandingan siang atau malam di bawah lampu stadion, lalu nikmati kamera ala siaran TV, tayangan ulang setiap gol, dan statistik di akhir laga.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau TV pintar. Lobi menampilkan kode QR dan kode ruang 4 huruf.',
      'Setiap pemain scan QR dengan kamera HP (atau buka gameriz.com/pad-bola dan ketik kodenya), isi nama, pilih tim Kiri atau Kanan, lalu tekan Gabung. Bisa juga main pakai keyboard (Enter) atau stik (tombol A).',
      'Pilih tim, format 5/7/11 pemain, durasi, level CPU, serta siang atau malam, lalu tekan Mulai Pertandingan. Pemain pertama juga bisa memulai dari HP.',
      'Di HP, geser jempol kiri untuk lari; dorong sampai ujung untuk sprint. Saat timmu menguasai bola, tombol kanan menjadi UMPAN, TEMBAK (tahan untuk tendangan lebih keras), dan TEROBOSAN.',
      'Saat bertahan, tombol berubah menjadi GANTI (pindah ke pemain terdekat bola), TEKEL (sambil sprint = sliding), dan KEJAR (tahan untuk lari otomatis menempel lawan). Cetak gol lebih banyak sebelum peluit akhir.',
    ],
    keys: [
      { key: 'W A S D / panah', touch: 'Stik kiri', action: 'Lari ke segala arah' },
      { key: 'Shift', touch: 'Dorong stik sampai ujung', action: 'Lari cepat (sprint)' },
      { key: 'J / Spasi', touch: 'Tombol UMPAN / GANTI', action: 'Umpan (tahan = umpan lambung) · saat bertahan: ganti pemain' },
      { key: 'K', touch: 'Tombol TEMBAK / TEKEL', action: 'Tembak (tahan = lebih keras) · saat bertahan: tekel, sambil sprint = sliding' },
      { key: 'L', touch: 'Tombol TEROBOSAN / KEJAR', action: 'Umpan terobosan · saat bertahan: tahan untuk mengejar otomatis' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Arahkan stik ke kawan sebelum menekan UMPAN: umpan selalu mencari rekan yang paling searah dengan stik.',
      'Tahan TEMBAK sebentar saja untuk tembakan keras yang tetap rendah. Tenaga penuh terlalu lama sering melambung di atas mistar.',
      'Saat menembak, dorong stik ke atas atau ke bawah untuk memilih sisi gawang. Sudut jauh dari kiper paling sulit dijangkau.',
      'Umpan TEROBOSAN paling berbahaya saat penyerang sedang berlari di belakang garis bek lawan.',
      'Saat bertahan, tahan KEJAR agar pemainmu menempel pembawa bola dan merebutnya otomatis. Sliding dari belakang mudah meleset dan membuat pemainmu jatuh.',
    ],
    faq: [
      { q: 'Bagaimana cara memakai HP sebagai stik?', a: 'Buka game di laptop atau TV, lalu scan kode QR di lobi dengan kamera HP. Halaman stik terbuka di browser HP; isi nama, pilih tim, dan tekan Gabung. Tidak perlu install aplikasi, cukup HP dan laptop sama-sama terhubung ke internet.' },
      { q: 'Berapa pemain yang bisa main bersama?', a: 'Sampai 4 orang di satu layar. Semua bisa satu tim melawan CPU, atau dibagi ke tim kiri dan kanan untuk saling berhadapan. Pemain lain di lapangan dikendalikan AI.' },
      { q: 'Apakah tombolnya sulit di HP?', a: 'Tidak. Hanya ada stik di kiri dan tiga tombol di kanan yang otomatis berganti fungsi: menyerang (umpan, tembak, terobosan) atau bertahan (ganti pemain, tekel, kejar). Kendali juga pindah otomatis ke pemain yang menerima umpan atau paling dekat dengan bola.' },
      { q: 'Apakah ada aturan offside atau kartu?', a: 'Tidak. Sepak Bola Gaspol memakai aturan arkade: ada lemparan ke dalam, tendangan sudut, tendangan gawang, babak pertama dan kedua, tetapi tanpa offside, pelanggaran, dan kartu agar permainan terus mengalir.' },
      { q: 'Apakah Sepak Bola Gaspol gratis?', a: 'Ya, gratis dan langsung jalan di browser modern seperti Chrome, Edge, Safari, atau Firefox tanpa download dan tanpa login. Semua tim dan pemain di game ini fiktif.' },
    ],
  },
  {
    slug: 'balap-kart',
    name: 'Balap Kart Gaspol',
    tagline: 'Balap kart 3D sampai 4 pemain, HP jadi stik',
    description: 'Main Balap Kart Gaspol gratis: balapan kart 3D sampai 4 pemain di satu layar, HP jadi gamepad lewat scan QR. Drift, turbo, roket, tanpa download.',
    genre: 'Racing',
    tags: ['Balap', 'Multiplayer', 'Aksi'],
    era: 'Modern',
    color: '#ff5a1f',
    color2: '#8a1c0c',
    w: 1280,
    h: 720,
    pad: 'none',
    scoreLabel: 'Waktu',
    lowerIsBetter: true,
    minutes: '3–5 menit per balapan',
    party: 'kart',
    maxPlayers: 4,
    intro:
      'Balap Kart Gaspol adalah game balap kart 3D yang bisa dimainkan ramai-ramai di satu layar. Buka game di laptop atau TV, lalu setiap pemain cukup scan kode QR di layar dengan kamera HP: HP langsung berubah menjadi gamepad, tanpa install aplikasi. ' +
      'Sampai 4 pemain balapan bersama dengan layar terbagi, ditemani pembalap bot. Ada tiga sirkuit (Pantai Senja, Bukit Pinus, dan Kota Neon), drift dengan mini-turbo tiga tingkat, pad turbo, lompatan, serta kotak item berisi nitro, roket pengejar, bom, oli, dan perisai.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau TV pintar. Lobi menampilkan kode QR dan kode ruang 4 huruf.',
      'Setiap pemain scan QR dengan kamera HP (atau buka gameriz.com/pad dan ketik kodenya), isi nama, lalu tekan Gabung. Bisa juga main pakai keyboard (tekan Enter) atau stik (tombol A).',
      'Pilih sirkuit, jumlah putaran, dan jumlah bot, lalu tekan Mulai Balapan. Pemain pertama juga bisa memulai dari HP-nya.',
      'Di HP, geser jempol kiri ke kiri/kanan untuk belok; gas berjalan otomatis. Tahan DRIFT sambil menikung, lepas saat percikan berubah warna untuk mini-turbo.',
      'Lewati kotak "?" untuk dapat item, lalu tekan ITEM untuk memakainya. Selesaikan semua putaran secepat mungkin dan rebut posisi pertama.',
    ],
    keys: [
      { key: '← → / A D', touch: 'Geser stik kiri, atau miringkan HP', action: 'Belok' },
      { key: '↑ / W', touch: 'Otomatis', action: 'Gas' },
      { key: '↓ / S', touch: 'Tombol REM', action: 'Rem / mundur' },
      { key: 'Spasi / Shift', touch: 'Tombol DRIFT', action: 'Lompat kecil + drift' },
      { key: 'E / X', touch: 'Tombol ITEM', action: 'Pakai item' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Tekan gas tepat saat hitungan "2" berganti ke "1" untuk turbo saat start. Terlalu awal tidak dapat apa-apa.',
      'Drift makin lama makin kuat: percikan biru, lalu oranye, lalu ungu. Lepas DRIFT saat ungu untuk turbo terpanjang.',
      'Ambil jalur dalam tikungan dan hindari bahu jalan berpasir atau berumput, karena kecepatan turun banyak.',
      'Simpan perisai saat memimpin: perisai menahan satu roket atau bom. Oli paling efektif dijatuhkan di tikungan sempit.',
      'Mendarat dari lompatan tinggi memberi turbo kecil. Lewati pad oranye bergaris panah untuk dorongan tambahan.',
    ],
    faq: [
      { q: 'Bagaimana cara memakai HP sebagai gamepad?', a: 'Buka game di laptop atau TV, lalu scan kode QR yang tampil di lobi dengan kamera HP. Halaman gamepad terbuka di browser HP, isi nama dan tekan Gabung. Tidak perlu install aplikasi, cukup HP dan laptop sama-sama terhubung ke internet.' },
      { q: 'Berapa pemain yang bisa main bersama?', a: 'Sampai 4 pemain di satu layar dengan layar terbagi. Sisa slot di grid start diisi pembalap bot, jumlahnya bisa diatur dari 0 sampai 7.' },
      { q: 'Apakah HP dan laptop harus di Wi-Fi yang sama?', a: 'Tidak harus. HP dan laptop tersambung lewat server Gameriz, jadi HP dengan data seluler pun bisa. Koneksi yang stabil membuat kontrol terasa lebih responsif.' },
      { q: 'Bisa main sendiri tanpa HP tambahan?', a: 'Bisa. Main dengan keyboard atau stik di laptop/PC, atau buka game langsung di HP dan tekan "Main di HP ini" untuk kontrol layar sentuh.' },
      { q: 'Apakah Balap Kart Gaspol gratis?', a: 'Ya, gratis dan langsung jalan di browser modern seperti Chrome, Edge, Safari, atau Firefox tanpa download dan tanpa login.' },
    ],
  },
  {
    slug: 'ular-neon',
    name: 'Ular Neon',
    tagline: 'Ular retro yang makin panjang dan makin cepat',
    description: 'Main Ular Neon gratis tanpa download: kendalikan ular, makan orb, kejar koin bonus, dan hindari dinding. Bisa di HP dan PC.',
    genre: 'Arcade',
    tags: ['Retro', 'Arcade'],
    era: 'Retro',
    color: '#22d3a5',
    color2: '#0e7490',
    w: 400,
    h: 400,
    pad: 'dpad',
    scoreLabel: 'Skor',
    minutes: '2–5 menit per ronde',
    intro:
      'Ular Neon adalah game ular klasik dengan tampilan lampu neon. Ularmu terus bergerak; tugasmu mengarahkannya ke orb hijau agar tubuhnya memanjang. ' +
      'Setiap lima orb, kecepatan naik sedikit, dan sesekali muncul koin emas yang hanya bertahan beberapa detik. Ronde selesai saat kepala ular menabrak dinding atau tubuhnya sendiri.',
    howTo: [
      'Tekan Mulai atau tombol spasi. Ular langsung bergerak ke kanan.',
      'Belokkan ular dengan tombol panah, WASD, swipe di layar, atau tombol arah di bawah layar.',
      'Makan orb hijau (+10 poin) agar ular bertambah panjang.',
      'Kejar koin emas yang berkedip (+50 poin) sebelum hilang.',
      'Hindari dinding dan tubuh ularmu sendiri. Satu tabrakan = game over.',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Swipe atau tombol arah', action: 'Belok' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
      { key: 'Spasi / Enter', touch: 'Ketuk Mulai', action: 'Mulai / main lagi' },
    ],
    tips: [
      'Jangan langsung mengejar orb. Biasakan menyusuri pinggir arena agar bagian tengah tetap lapang.',
      'Saat ular sudah panjang, gerakkan ular seperti pola zig-zag rapi supaya tidak terjebak oleh tubuh sendiri.',
      'Koin emas bernilai lima kali orb biasa, tapi jangan mengambil risiko menabrak hanya demi koin.',
      'Tekan dua arah dengan cepat (mis. atas lalu kiri) untuk putar balik dalam dua langkah.',
    ],
    faq: [
      { q: 'Apakah game Ular Neon gratis?', a: 'Ya. Ular Neon bisa dimainkan gratis langsung di browser HP atau PC tanpa download dan tanpa login.' },
      { q: 'Kenapa ular makin cepat?', a: 'Setiap lima orb yang dimakan, kecepatan ular naik satu tingkat sampai batas tertentu. Ini membuat skor tinggi lebih menantang.' },
      { q: 'Bagaimana cara main Ular Neon di HP?', a: 'Geser jari (swipe) di area permainan ke arah yang diinginkan, atau pakai tombol arah yang muncul di bawah layar.' },
      { q: 'Apakah skor tertinggi saya tersimpan?', a: 'Skor tertinggi disimpan di browser perangkatmu. Skor akan hilang jika data situs di browser dihapus.' },
    ],
  },
  {
    slug: 'pecah-bata',
    name: 'Pecah Bata',
    tagline: 'Pantulkan bola, hancurkan semua bata, naik level',
    description: 'Main Pecah Bata online gratis: pantulkan bola dengan papan, hancurkan bata warna-warni, ambil power-up, dan tembus level berikutnya.',
    genre: 'Arcade',
    tags: ['Retro', 'Arcade', 'Aksi'],
    era: 'Retro',
    color: '#f97316',
    color2: '#b91c1c',
    w: 480,
    h: 600,
    pad: 'lr',
    scoreLabel: 'Skor',
    minutes: '3–8 menit per ronde',
    intro:
      'Pecah Bata adalah game arcade pemantul bola. Gerakkan papan di bawah layar untuk memantulkan bola ke susunan bata di atas. ' +
      'Bata berwarna gelap butuh dua pukulan, dan sebagian bata menjatuhkan power-up: papan melebar atau nyawa tambahan. Bersihkan semua bata untuk naik level dengan susunan baru yang lebih rapat.',
    howTo: [
      'Tekan Mulai, lalu tekan spasi atau ketuk layar untuk meluncurkan bola.',
      'Geser papan dengan mouse, jari, tombol panah, atau A/D.',
      'Pantulkan bola ke bata. Bata biasa pecah sekali pukul (+10), bata gelap dua kali (+25).',
      'Tangkap power-up yang jatuh: ↔ papan lebar, ♥ nyawa tambahan.',
      'Kamu punya 3 nyawa. Bola jatuh melewati papan = nyawa berkurang.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Geser jari atau tombol kiri/kanan', action: 'Gerakkan papan' },
      { key: 'Spasi', touch: 'Ketuk layar', action: 'Luncurkan bola' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Arah pantulan bergantung pada titik bola mengenai papan: kena ujung papan, bola memantul lebih miring.',
      'Buka "terowongan" di sisi kiri atau kanan bata. Bola yang masuk ke atas susunan bata akan memecahkan banyak bata sekaligus.',
      'Ambil power-up hanya jika aman. Kehilangan bola demi power-up lebih rugi.',
      'Bola sedikit lebih cepat di setiap level, jadi siapkan papan di tengah setelah setiap pantulan.',
    ],
    faq: [
      { q: 'Berapa level di Pecah Bata?', a: 'Level tidak terbatas. Setelah beberapa susunan awal, susunan bata dibuat bervariasi dan bola makin cepat di setiap level.' },
      { q: 'Bagaimana cara main Pecah Bata di HP?', a: 'Geser jari di area permainan untuk memindahkan papan, lalu ketuk layar untuk meluncurkan bola. Tombol kiri/kanan juga tersedia di bawah layar.' },
      { q: 'Apa fungsi bata gelap?', a: 'Bata gelap lebih keras: butuh dua pukulan untuk pecah, tetapi poinnya lebih besar (+25).' },
      { q: 'Apakah perlu install aplikasi?', a: 'Tidak. Pecah Bata berjalan langsung di browser, ringan, dan bisa dimainkan offline setelah halaman terbuka.' },
    ],
  },
  {
    slug: 'gabung-angka',
    name: 'Gabung Angka',
    tagline: 'Geser petak, gabungkan angka kembar, pecahkan rekormu',
    description: 'Main Gabung Angka gratis: geser petak di papan 4×4, gabungkan angka yang sama, dan raih angka setinggi mungkin. Puzzle santai untuk HP dan PC.',
    genre: 'Puzzle',
    tags: ['Puzzle', 'Santai'],
    era: 'Modern',
    color: '#a855f7',
    color2: '#4338ca',
    w: 400,
    h: 400,
    pad: 'dpad',
    padA: 'Batalkan langkah',
    scoreLabel: 'Skor',
    minutes: '5–15 menit per ronde',
    intro:
      'Gabung Angka adalah puzzle geser di papan 4×4. Setiap kali kamu menggeser, semua petak meluncur ke arah itu, dan dua petak berangka sama yang bertabrakan bergabung menjadi satu petak bernilai dua kali lipat. ' +
      'Setelah setiap langkah, satu petak baru (2 atau 4) muncul. Permainan selesai ketika papan penuh dan tidak ada lagi petak yang bisa digabung.',
    howTo: [
      'Tekan Mulai. Dua petak pertama muncul di papan.',
      'Geser ke atas, bawah, kiri, atau kanan dengan tombol panah, WASD, atau swipe.',
      'Petak dengan angka sama yang bertemu akan bergabung. Nilai gabungan ditambahkan ke skor.',
      'Satu petak baru muncul setelah setiap geseran yang mengubah papan.',
      'Game over saat papan penuh dan tidak ada gabungan yang mungkin. Tekan U untuk membatalkan satu langkah (sekali per petak baru).',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Swipe atau tombol arah', action: 'Geser semua petak' },
      { key: 'U', touch: 'Tombol ↶ di samping tombol arah', action: 'Batalkan satu langkah' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Pilih satu sudut (mis. kiri bawah) dan simpan petak terbesar di sana sepanjang permainan.',
      'Hindari menggeser ke arah yang berlawanan dengan sudut pilihanmu kecuali terpaksa.',
      'Jaga satu baris penuh di sisi sudut agar petak besar tidak tergeser keluar posisi.',
      'Gabungkan petak kecil lebih dulu. Papan yang penuh petak kecil cepat membuat buntu.',
    ],
    faq: [
      { q: 'Apa target di game Gabung Angka?', a: 'Tidak ada batas akhir. Targetmu adalah skor dan petak terbesar setinggi mungkin. Pemain baru biasanya menargetkan petak 512, lalu 1024 dan 2048.' },
      { q: 'Bisakah membatalkan langkah?', a: 'Bisa. Tekan U atau tombol ↶ untuk membatalkan langkah terakhir. Pembatalan hanya bisa sekali sebelum langkah berikutnya.' },
      { q: 'Apakah Gabung Angka bisa dimainkan offline?', a: 'Bisa. Setelah halaman terbuka, game berjalan sepenuhnya di browser tanpa koneksi internet.' },
      { q: 'Cocok untuk anak-anak?', a: 'Ya. Gabung Angka tidak punya kekerasan dan membantu melatih logika serta perkalian dua.' },
    ],
  },
  {
    slug: 'kurir-lompat',
    name: 'Kurir Lompat',
    tagline: 'Lari di atap kota malam, lompati kotak dan celah',
    description: 'Main Kurir Lompat gratis: game lari tanpa akhir di atap kota. Lompat, lompat ganda, kumpulkan paket, dan cetak jarak terjauh.',
    genre: 'Endless runner',
    tags: ['Aksi', 'Arcade'],
    era: 'Modern',
    color: '#facc15',
    color2: '#0f766e',
    w: 640,
    h: 360,
    pad: 'a',
    scoreLabel: 'Skor',
    minutes: '1–4 menit per ronde',
    intro:
      'Kurir Lompat adalah game lari tanpa akhir (endless runner). Kamu kurir paket yang berlari di atap gedung kota pada malam hari. ' +
      'Kurir berlari otomatis; kamu cukup menentukan kapan melompat melewati kotak, antena, dan celah antar-gedung. Kecepatan bertambah seiring jarak, dan paket yang dikumpulkan menambah skor.',
    howTo: [
      'Tekan Mulai. Kurir langsung berlari ke kanan.',
      'Tekan spasi, panah atas, klik, atau ketuk layar untuk melompat.',
      'Tekan sekali lagi saat di udara untuk lompat ganda.',
      'Tahan tombol lebih lama untuk lompatan lebih tinggi.',
      'Skor = jarak dalam meter + 25 per paket. Ambil paket dan hindari rintangan atau jatuh ke celah.',
    ],
    keys: [
      { key: 'Spasi / ↑ / W / klik', touch: 'Ketuk layar atau tombol lompat', action: 'Lompat (tekan lagi = lompat ganda)' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Lompat sedikit lebih awal untuk celah lebar, dan simpan lompat ganda untuk koreksi.',
      'Lompatan pendek (tekan sebentar) lebih aman untuk kotak rendah karena kamu cepat mendarat lagi.',
      'Lihat jauh ke depan: rintangan berikutnya muncul dari sisi kanan layar.',
      'Jarak adalah skor utama; jangan memaksakan diri mengambil paket yang berisiko.',
    ],
    faq: [
      { q: 'Apakah Kurir Lompat punya akhir?', a: 'Tidak. Kurir Lompat adalah endless runner: kamu berlari sejauh mungkin sampai menabrak rintangan atau jatuh.' },
      { q: 'Bagaimana cara lompat ganda?', a: 'Tekan tombol lompat sekali untuk melompat, lalu tekan sekali lagi saat masih di udara.' },
      { q: 'Apakah game ini ringan di HP kentang?', a: 'Ya. Game digambar langsung di kanvas browser tanpa aset berat, jadi tetap lancar di HP entry-level.' },
      { q: 'Kenapa makin lama makin cepat?', a: 'Kecepatan lari naik perlahan seiring jarak agar tantangan terus bertambah.' },
    ],
  },
  {
    slug: 'ingat-kartu',
    name: 'Ingat Kartu',
    tagline: 'Balik kartu, cari pasangan, uji daya ingat',
    description: 'Main Ingat Kartu gratis: game memori mencocokkan pasangan kartu bertema gaming. Selesaikan dengan langkah sesedikit mungkin. Cocok untuk semua umur.',
    genre: 'Puzzle',
    tags: ['Puzzle', 'Santai'],
    era: 'Modern',
    color: '#38bdf8',
    color2: '#1d4ed8',
    w: 400,
    h: 480,
    pad: 'none',
    scoreLabel: 'Langkah',
    lowerIsBetter: true,
    minutes: '1–3 menit per ronde',
    intro:
      'Ingat Kartu adalah game memori klasik. Enam belas kartu tertutup berisi delapan pasang simbol gaming. Balik dua kartu setiap giliran: jika simbolnya sama, kartu tetap terbuka; jika berbeda, kartu ditutup lagi. ' +
      'Temukan semua pasangan dengan langkah sesedikit mungkin. Langkah paling sedikit tersimpan sebagai rekor.',
    howTo: [
      'Tekan Mulai. Semua kartu tertutup diacak.',
      'Klik atau ketuk satu kartu, lalu kartu kedua.',
      'Kartu yang cocok tetap terbuka. Kartu yang tidak cocok tertutup lagi setelah sesaat.',
      'Setiap pasangan kartu yang dibuka dihitung satu langkah.',
      'Ronde selesai saat semua pasangan ditemukan. Makin sedikit langkah, makin baik.',
    ],
    keys: [
      { key: 'Klik mouse', touch: 'Ketuk kartu', action: 'Buka kartu' },
      { key: 'Panah + Enter', touch: '-', action: 'Pilih dan buka kartu dengan keyboard' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Buka kartu secara berurutan per baris di awal agar lebih mudah mengingat posisinya.',
      'Sebutkan simbolnya dalam hati ("stik di pojok kiri") untuk memperkuat ingatan.',
      'Jika kartu pertama yang kamu buka sudah pernah terlihat, langsung buka pasangannya.',
      'Rekor sempurna adalah 8 langkah, tapi 12–16 langkah sudah termasuk bagus.',
    ],
    faq: [
      { q: 'Berapa langkah minimal di Ingat Kartu?', a: 'Minimal 8 langkah, yaitu jika setiap pasangan langsung ditemukan. Itu hanya mungkin dengan keberuntungan.' },
      { q: 'Apakah game memori bagus untuk otak?', a: 'Game mencocokkan kartu melatih memori kerja jangka pendek dan konsentrasi. Cocok untuk anak-anak maupun dewasa.' },
      { q: 'Apakah posisi kartu selalu sama?', a: 'Tidak. Kartu diacak ulang setiap ronde baru.' },
      { q: 'Bisa dimainkan dengan keyboard?', a: 'Bisa. Pakai tombol panah untuk memilih kartu dan Enter atau spasi untuk membukanya.' },
    ],
  },
  {
    slug: 'hujan-meteor',
    name: 'Hujan Meteor',
    tagline: 'Pesawat luar angkasa melawan badai meteor',
    description: 'Main Hujan Meteor gratis: tembak dan hindari meteor yang berjatuhan, pecahkan batu besar, ambil perisai. Game shooter arcade ringan di browser.',
    genre: 'Shooter',
    tags: ['Retro', 'Aksi', 'Arcade'],
    era: 'Retro',
    color: '#ec4899',
    color2: '#6d28d9',
    w: 420,
    h: 600,
    pad: 'lr',
    scoreLabel: 'Skor',
    minutes: '2–6 menit per ronde',
    intro:
      'Hujan Meteor adalah game shooter arcade vertikal. Pesawatmu menembak otomatis ke atas; kamu cukup bergerak ke kiri dan kanan untuk mengarahkan tembakan dan menghindari meteor. ' +
      'Meteor besar pecah menjadi dua meteor kecil saat ditembak. Kumpulkan perisai dan tembakan ganda dari kapsul yang jatuh, dan bertahanlah selama mungkin saat badai makin deras.',
    howTo: [
      'Tekan Mulai. Pesawat menembak otomatis.',
      'Gerakkan pesawat dengan mouse, geser jari, tombol panah, atau A/D.',
      'Tembak meteor: kecil +10, sedang +20, besar +40. Meteor besar pecah menjadi dua.',
      'Ambil kapsul biru (perisai) dan kapsul kuning (tembakan ganda selama 8 detik).',
      'Kamu punya 3 nyawa. Tertabrak meteor tanpa perisai = nyawa berkurang.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Geser jari atau tombol kiri/kanan', action: 'Gerakkan pesawat' },
      { key: 'Otomatis', touch: 'Otomatis', action: 'Tembak' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Tetap di sepertiga bawah tengah layar agar punya ruang menghindar ke dua arah.',
      'Prioritaskan meteor besar saat masih jauh, karena pecahannya butuh waktu untuk dibersihkan.',
      'Tembakan ganda paling berguna saat badai deras; jangan memaksakan diri mengambilnya di tengah kerumunan meteor.',
      'Setelah terkena, kamu kebal sesaat (pesawat berkedip). Pakai momen itu untuk pindah ke posisi aman.',
    ],
    faq: [
      { q: 'Apakah Hujan Meteor perlu menekan tombol tembak?', a: 'Tidak. Pesawat menembak otomatis, jadi kamu cukup fokus bergerak dan menghindar.' },
      { q: 'Apa isi kapsul yang jatuh?', a: 'Kapsul biru memberi perisai yang menahan satu tabrakan, kapsul kuning memberi tembakan ganda selama 8 detik.' },
      { q: 'Bisa dimainkan di HP?', a: 'Bisa. Geser jari di area permainan untuk memindahkan pesawat, atau pakai tombol kiri/kanan di bawah layar.' },
      { q: 'Kenapa meteor makin banyak?', a: 'Jumlah dan kecepatan meteor naik perlahan seiring waktu bertahan, jadi skor tinggi butuh refleks yang makin cepat.' },
    ],
  },
];

{
  const seen = new Set<string>();
  for (const g of GAMES) {
    if (seen.has(g.slug)) throw new Error(`Slug game ganda: ${g.slug}`);
    if (g.description.length > 160) throw new Error(`Deskripsi game ${g.slug} lebih dari 160 karakter`);
    seen.add(g.slug);
  }
}

/** Label tag + era tanpa duplikat, mis. "Retro · Arcade" (bukan "Retro · Arcade · Retro"). */
export const gameLabels = (g: Game) => [...new Set<string>([...g.tags, g.era])].join(' · ');
export const gameUrl = (g: Game) => `${GAME_BASE}/${g.slug}`;
export const gameOgPath = (g: Game | null) => (g ? `/og/game-${g.slug}.png` : '/og/game-online.png');
export const GAME_TAGS: GameTag[] = ['Retro', 'Arcade', 'Puzzle', 'Aksi', 'Santai', 'Balap', 'Olahraga', 'Multiplayer'];

/** Game lain untuk rail "Main juga": yang berbagi tag lebih dulu. */
export function otherGames(g: Game, limit = 5): Game[] {
  return GAMES.filter((x) => x.slug !== g.slug)
    .map((x) => ({ x, n: x.tags.filter((t) => g.tags.includes(t)).length }))
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((r) => r.x);
}

/** Artikel gaming terbaru untuk tautan internal di bawah game. */
export function gamingArticles(d: SiteData, limit = 4): Post[] {
  return d.posts.filter((p) => !p.noindex && p.category.key === 'gaming').slice(0, limit);
}
