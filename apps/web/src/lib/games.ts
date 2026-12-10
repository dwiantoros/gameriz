// Game online gratis di /game-online (edisi Inggris di /en/games, teksnya di games-en.ts). Semua game buatan Gameriz sendiri: mekanik genre klasik
// (ular, pecah bata, gabung angka, runner, kartu memori, penembak luar angkasa, balap kart, sepak bola, tenis) dengan
// nama, aturan, dan tampilan sendiri. Hub, halaman game, sitemap, llms.txt, dan gambar OG membaca daftar ini; kode tiap
// game 2D ada di public/scripts/games/{slug}.js. Game "party" punya pemutar 3D sendiri dengan HP sebagai kontroler:
// party 'kart' = Turbo Kart (src/components/game/KartPlayer.astro + src/kart/, HP lewat /pad), party 'bola' =
// Matchday Football (BolaPlayer.astro + src/bola/, HP lewat /pad-bola), party 'tenis' = Center Court Tennis
// (TenisPlayer.astro + src/tenis/, HP lewat /pad-tenis). Slug lama (balap-kart, sepak-bola) dipertahankan demi SEO.
// party 'kit' = game Party Kit (Bom Oper, Kuis Cepat, Tarik Tambang, dst.; teksnya di games-party.ts dan
// games-party-en.ts): satu pemutar bersama (KitPlayer.astro + src/party/), semua HP lewat /pad-party.
import type { Lang } from '@gameriz/shared';
import type { Post, SiteData } from './data';
import { GAMES_EN } from './games-en';
import { KIT_GAMES } from './games-party';

export const GAME_BASE = '/game-online';
/** English edition of the hub; game text for it lives in games-en.ts. */
export const GAME_BASE_EN = '/en/games';
export const gameBase = (lang: Lang) => (lang === 'en' ? GAME_BASE_EN : GAME_BASE);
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
   * Game 3D multipemain dengan pemutar sendiri (bukan game-shell.js): layar laptop/TV + HP sebagai kontroler (scan QR).
   * Tanpa gerbang email dan tanpa iklan popup, karena dimainkan bersama dan tidak boleh disela.
   */
  party?: 'kart' | 'bola' | 'tenis' | 'kit';
  /** Jumlah pemain maksimum (JSON-LD numberOfPlayers). */
  maxPlayers?: number;
  /** Party Kit: baris kecil di atas judul lobi. */
  kitKicker?: string;
  /** Party Kit: catatan di kartu pengaturan lobi. */
  kitNote?: string;
  /** Party Kit: ringkasan kontrol di bawah layar game. */
  kitHelp?: string;
  /** Party Kit: game sosial yang hanya dimainkan lewat HP (info rahasia, mengetik). */
  kitSocial?: boolean;
}

export const GAMES: Game[] = [
  {
    slug: 'tenis',
    name: 'Center Court Tennis',
    tagline: 'Tenis 3D tunggal atau ganda, ayunkan HP seperti raket',
    description: 'Main Center Court Tennis gratis: tenis 3D tunggal atau ganda untuk 4 pemain. Ayunkan HP seperti raket setelah scan QR. Langsung di browser.',
    genre: 'Sports',
    tags: ['Olahraga', 'Multiplayer', 'Santai'],
    era: 'Modern',
    color: '#84cc16',
    color2: '#1e3a8a',
    w: 1280,
    h: 720,
    pad: 'none',
    scoreLabel: 'Game',
    minutes: '3–15 menit per pertandingan',
    party: 'tenis',
    maxPlayers: 4,
    intro:
      'Center Court Tennis memindahkan pertandingan tenis ke ruang tamu. Layar laptop atau TV menjadi lapangan, sementara HP setiap pemain berubah menjadi raket begitu kode QR di layar dipindai. Tidak ada aplikasi yang perlu dipasang. ' +
      'Pemainmu bergerak sendiri menjemput bola, jadi seluruh perhatian tertuju pada momen memukul. Ayunan yang lebih awal membelokkan bola menyilang, ayunan yang sedikit terlambat mengirimnya lurus menyusuri garis. ' +
      'Mainkan tunggal atau ganda hingga empat orang, bersama melawan CPU atau saling berhadapan, di empat lapangan: hard court, rumput, tanah liat, dan indoor malam. Aturan skornya mengikuti tenis sungguhan, lengkap dengan deuce, servis kedua, dan tiebreak.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau smart TV. Lobi akan menampilkan kode QR beserta kode ruang empat huruf.',
      'Pindai QR dengan kamera HP (atau buka gameriz.com/pad-tenis lalu masukkan kodenya), isi nama, dan pilih sisi lapangan. Keyboard (Enter) dan stik (tombol A) juga bisa dipakai.',
      'Di HP, pilih cara memukul: Ayun HP untuk memakai sensor gerak, atau Usap layar bila ingin lebih santai.',
      'Atur mode tunggal atau ganda, format pertandingan, level CPU, dan jenis lapangan, lalu tekan Mulai pertandingan.',
      'Saat giliran servis, ayun sekali untuk melambungkan bola dan sekali lagi untuk memukulnya. Dalam reli, ayun ketika bola mendekati pemainmu.',
    ],
    keys: [
      { key: 'J / Spasi', touch: 'Ayun HP atau usap ke atas', action: 'Pukulan topspin (tahan Shift = lebih keras)' },
      { key: 'K', touch: 'Tahan SLICE + ayun, atau usap ke bawah', action: 'Slice' },
      { key: 'L', touch: 'Tahan LOB + ayun, atau tombol LOB', action: 'Lob' },
      { key: '← →', touch: 'Waktu ayunan, atau usap miring', action: 'Arahkan bola' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Timing menentukan arah. Pukul lebih awal untuk sudut menyilang yang tajam, sedikit terlambat untuk bola lurus di sepanjang garis samping.',
      'Ayunan tidak perlu sekuat tenaga. Ayunan pendek yang cepat sudah terbaca sebagai pukulan keras dan jauh lebih mudah dikendalikan.',
      'Slice memantul rendah dan memaksa lawan mengangkat bola. Gunakan saat sedang tertekan atau ketika lawan maju ke net.',
      'Lob paling efektif saat lawan berdiri dekat net. Di nomor ganda, lob yang melewati pemain depan sering langsung berbuah poin.',
      'Servis pertama boleh dipukul keras. Bila gagal, kurangi tenaga di servis kedua agar tidak terjadi double fault.',
    ],
    faq: [
      { q: 'Bagaimana HP bisa menjadi raket?', a: 'Halaman /pad-tenis membaca giroskop dan akselerometer HP untuk mendeteksi ayunan, termasuk seberapa keras ayunannya. Pindai QR di lobi, izinkan akses sensor gerak bila diminta, lalu pegang HP seperti memegang raket.' },
      { q: 'Apakah harus mengayunkan HP?', a: 'Tidak. Pilih mode Usap layar di HP: usap ke atas untuk topspin, ke bawah untuk slice, dan miringkan arah usapan untuk menentukan arah bola. Keyboard dan stik juga didukung.' },
      { q: 'Berapa orang yang bisa bermain?', a: 'Hingga empat orang. Dua pemain bisa saling berhadapan di nomor tunggal, atau empat pemain bermain ganda dua lawan dua. Posisi yang kosong diisi CPU dengan tiga level kemampuan.' },
      { q: 'Apakah aturannya sama dengan tenis sungguhan?', a: 'Ya. Skor 15-30-40, deuce dan advantage, servis kedua setelah fault, let, pergantian server setiap game, serta tiebreak pada kedudukan 6-6 di format satu set.' },
      { q: 'Kenapa sensor gerak tidak terbaca?', a: 'Browser hanya memberi akses sensor di halaman HTTPS, dan iPhone meminta izin lebih dulu. Buka halaman raket lewat QR dari gameriz.com. Bila masih bermasalah, pindah ke mode Usap layar.' },
    ],
  },
  {
    slug: 'sepak-bola',
    name: 'Matchday Football',
    tagline: 'Sepak bola 3D hingga 4 pemain, HP sebagai stik',
    description: 'Main Matchday Football gratis: sepak bola 3D format 5, 7, atau 11 pemain, hingga 4 orang di satu layar dengan HP sebagai stik. Tanpa download.',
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
      'Matchday Football adalah sepak bola 3D yang dirancang untuk dimainkan bersama di satu layar. Layar laptop atau TV menampilkan pertandingan, dan setiap pemain cukup memindai kode QR untuk menjadikan HP-nya stik. Tidak ada aplikasi yang perlu dipasang. ' +
      'Hingga empat orang bisa bergabung dalam satu tim melawan CPU atau dibagi ke dua kubu. Pilih format 5, 7, atau 11 pemain, delapan tim fiktif dengan seragam khasnya, serta laga siang atau malam di bawah lampu stadion. Kamera bergaya siaran TV, tayangan ulang setiap gol, dan statistik pascalaga melengkapi pengalamannya.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau smart TV. Lobi akan menampilkan kode QR beserta kode ruang empat huruf.',
      'Pindai QR dengan kamera HP (atau buka gameriz.com/pad-bola lalu masukkan kodenya), isi nama, pilih tim Kiri atau Kanan, dan tekan Gabung. Keyboard (Enter) dan stik (tombol A) juga bisa dipakai.',
      'Tentukan tim, format 5/7/11 pemain, durasi, level CPU, serta waktu pertandingan, lalu tekan Mulai Pertandingan. Pemain pertama juga bisa memulai dari HP.',
      'Geser jempol kiri untuk berlari; dorong hingga tepi untuk sprint. Pemain punya momentum: makin kencang larinya, makin lebar beloknya, dan bola tidak menempel di kaki.',
      'Stik di HP berbentuk seperti stik PlayStation, dan simbol serta fungsi tiap tombol tidak berubah sepanjang pertandingan: ✕ umpan, ○ tembak, □ lambung atau umpan silang, △ terobosan. Keempatnya memakai bar tenaga: makin lama ditahan, makin keras dan jauh. Tahan L2 untuk menggiring rapat, R1 sambil menembak untuk tembakan melengkung, dan R2 untuk sprint.',
      'Saat bertahan, tombolnya tetap sama seperti game bola di PS: tahan ✕ untuk menekan, □ tekel berdiri, ○ sliding, L1 ganti pemain, L2 jockey, dan R1 agar rekan ikut menekan.',
    ],
    keys: [
      { key: 'W A S D / panah', touch: 'Stik kiri', action: 'Bergerak ke segala arah' },
      { key: 'Shift', touch: 'R2, atau dorong stik hingga tepi', action: 'Sprint (stik: RT / R2)' },
      { key: 'J / Spasi', touch: '✕', action: 'Umpan datar, tahan = lebih kencang · bertahan: tahan untuk menekan (stik: A / ✕)' },
      { key: 'K', touch: '○', action: 'Tembak, tahan = lebih keras · bertahan: sliding (stik: B / ○)' },
      { key: 'L', touch: '△', action: 'Umpan terobosan (stik: Y / △)' },
      { key: 'I', touch: '□', action: 'Umpan lambung atau umpan silang · bertahan: tekel berdiri (stik: X / □)' },
      { key: 'Q', touch: 'L1', action: 'Bertahan: ganti pemain (stik: LB / L1)' },
      { key: 'C', touch: 'L2', action: 'Giring rapat · bertahan: jockey, menghadap lawan (stik: LT / L2)' },
      { key: 'E', touch: 'R1', action: 'Tahan saat menembak = tembakan melengkung · bertahan: rekan ikut menekan (stik: RB / R1)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Arahkan stik ke rekan sebelum menekan UMPAN, dan sesuaikan bar tenaga dengan jaraknya. Umpan kurang tenaga mudah dipotong, umpan terlalu keras sulit dikontrol penerimanya.',
      'Tahan TEMBAK sebentar saja untuk tembakan keras yang tetap rendah. Menahan terlalu lama membuat bola melambung di atas mistar. Menembak sambil sprint atau membelakangi gawang mengurangi akurasi.',
      'Tekan UMPAN atau TEMBAK sebelum bola tiba untuk sentuhan langsung (first-time).',
      'Dorong stik ke atas atau ke bawah saat menembak untuk memilih sisi gawang. Sudut terjauh dari kiper paling sulit dijangkau.',
      'Umpan TEROBOSAN paling mematikan ketika penyerang sudah berlari di belakang garis pertahanan lawan.',
      'Saat bertahan, tahan ✕ (tekan) atau L2 (jockey) untuk menjaga jarak, lalu tekan □ untuk menekel saat bola lepas dari kaki lawan. Tekel dari belakang dan sliding yang terburu-buru mudah meleset.',
      'Saat sprint, bola didorong jauh ke depan dan bisa diserobot lawan. Tahan L2 di dekat lawan agar bola tetap rapat.',
    ],
    faq: [
      { q: 'Bagaimana cara memakai HP sebagai stik?', a: 'Buka game di laptop atau TV, lalu pindai kode QR di lobi dengan kamera HP. Halaman stik terbuka di browser; isi nama, pilih tim, dan tekan Gabung. Tidak perlu memasang aplikasi, cukup pastikan HP dan laptop terhubung ke internet.' },
      { q: 'Berapa orang yang bisa bermain bersama?', a: 'Hingga empat orang di satu layar. Semua bisa satu tim melawan CPU, atau dibagi ke tim kiri dan kanan untuk saling berhadapan. Pemain lain di lapangan dikendalikan AI.' },
      { q: 'Apakah kontrolnya sulit di HP?', a: 'Tidak. HP menjadi stik ala PlayStation: stik di kiri, ✕ ○ □ △ di kanan, serta tombol bahu L1/L2/R1/R2, masing-masing dengan fungsi tetap. Kendali juga berpindah otomatis ke pemain yang menerima umpan atau paling dekat dengan bola.' },
      { q: 'Apakah ada offside dan kartu?', a: 'Tidak. Matchday Football memakai aturan arkade: ada lemparan ke dalam, tendangan sudut, tendangan gawang, serta dua babak, tetapi tanpa offside, pelanggaran, dan kartu agar tempo permainan tetap tinggi.' },
      { q: 'Apakah Matchday Football gratis?', a: 'Ya. Game ini gratis dan berjalan di browser modern seperti Chrome, Edge, Safari, atau Firefox tanpa download dan tanpa login. Semua tim dan pemain di dalamnya fiktif.' },
    ],
  },
  {
    slug: 'balap-kart',
    name: 'Turbo Kart',
    tagline: 'Balap kart 3D hingga 4 pemain, HP sebagai gamepad',
    description: 'Main Turbo Kart gratis: balap kart 3D hingga 4 pemain di satu layar dengan HP sebagai gamepad lewat scan QR. Drift, mini-turbo, dan item seru.',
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
      'Turbo Kart adalah balap kart 3D untuk dimainkan bersama di satu layar. Layar laptop atau TV menjadi arena, dan setiap pemain cukup memindai kode QR untuk menjadikan HP-nya gamepad. Tidak ada aplikasi yang perlu dipasang. ' +
      'Hingga empat pemain bertarung dalam layar terbagi bersama pembalap bot. Tersedia tiga sirkuit, yaitu Pantai Senja, Bukit Pinus, dan Kota Neon, dengan drift bertingkat untuk mini-turbo, pad turbo, lompatan, serta kotak item berisi nitro, roket pengejar, bom, oli, dan perisai.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau smart TV. Lobi akan menampilkan kode QR beserta kode ruang empat huruf.',
      'Pindai QR dengan kamera HP (atau buka gameriz.com/pad lalu masukkan kodenya), isi nama, dan tekan Gabung. Keyboard (Enter) dan stik (tombol A) juga bisa dipakai.',
      'Pilih sirkuit, jumlah putaran, dan jumlah bot, lalu tekan Mulai Balapan. Pemain pertama juga bisa memulai dari HP.',
      'Geser jempol kiri untuk berbelok; gas berjalan otomatis. Tahan DRIFT di tikungan dan lepaskan saat percikan berganti warna untuk mendapat mini-turbo.',
      'Lewati kotak "?" untuk mendapat item, lalu tekan ITEM untuk memakainya. Selesaikan semua putaran secepat mungkin dan amankan posisi pertama.',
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
      'Tekan gas tepat saat hitungan "2" berganti ke "1" untuk start dengan turbo. Terlalu awal justru tidak memberi apa-apa.',
      'Drift makin kuat makin lama ditahan: percikan biru, lalu oranye, lalu ungu. Lepaskan saat ungu untuk turbo terpanjang.',
      'Ambil jalur dalam di tikungan dan hindari pasir atau rumput di tepi lintasan karena kecepatan akan anjlok.',
      'Simpan perisai saat memimpin karena perisai menahan satu roket atau bom. Oli paling efektif dijatuhkan di tikungan sempit.',
      'Pendaratan dari lompatan tinggi memberi dorongan kecil. Pad oranye bergaris panah memberi tambahan kecepatan.',
    ],
    faq: [
      { q: 'Bagaimana cara memakai HP sebagai gamepad?', a: 'Buka game di laptop atau TV, lalu pindai kode QR di lobi dengan kamera HP. Halaman gamepad terbuka di browser; isi nama dan tekan Gabung. Tidak perlu memasang aplikasi, cukup pastikan HP dan laptop terhubung ke internet.' },
      { q: 'Berapa orang yang bisa bermain bersama?', a: 'Hingga empat pemain di satu layar dengan tampilan terbagi. Slot tersisa di grid start diisi pembalap bot, jumlahnya bisa diatur dari 0 sampai 7.' },
      { q: 'Apakah HP dan laptop harus di Wi-Fi yang sama?', a: 'Tidak. HP dan laptop tersambung lewat server Gameriz, sehingga HP dengan data seluler pun bisa ikut. Koneksi yang stabil membuat kontrol terasa lebih responsif.' },
      { q: 'Bisakah bermain sendiri tanpa HP?', a: 'Bisa. Gunakan keyboard atau stik di laptop/PC, atau buka game langsung di HP dan pilih "Main di HP ini" untuk kontrol layar sentuh.' },
      { q: 'Apakah Turbo Kart gratis?', a: 'Ya. Turbo Kart gratis dan berjalan di browser modern seperti Chrome, Edge, Safari, atau Firefox tanpa download dan tanpa login.' },
    ],
  },
  ...KIT_GAMES,
  {
    slug: 'ular-neon',
    name: 'Ular Neon',
    tagline: 'Ular klasik bernuansa neon yang terus bertambah cepat',
    description: 'Main Ular Neon gratis tanpa download: arahkan ular, makan orb, kejar koin bonus, dan hindari dinding. Bisa dimainkan di HP maupun PC.',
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
      'Ular Neon menghidupkan kembali game ular klasik dengan sentuhan lampu neon. Ular terus bergerak, dan tugasmu mengarahkannya ke orb hijau agar tubuhnya memanjang. ' +
      'Setiap lima orb, kecepatannya naik satu tingkat. Sesekali koin emas muncul, tetapi hanya bertahan beberapa detik. Ronde berakhir begitu kepala ular menabrak dinding atau tubuhnya sendiri.',
    howTo: [
      'Tekan Mulai atau spasi. Ular akan bergerak ke kanan.',
      'Belokkan ular dengan tombol panah, WASD, usapan di layar, atau tombol arah di bawah layar.',
      'Makan orb hijau (+10 poin) untuk menambah panjang ular.',
      'Kejar koin emas yang berkedip (+50 poin) sebelum menghilang.',
      'Hindari dinding dan tubuh ular sendiri. Satu tabrakan mengakhiri ronde.',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Usap atau tombol arah', action: 'Belok' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
      { key: 'Spasi / Enter', touch: 'Ketuk Mulai', action: 'Mulai / main lagi' },
    ],
    tips: [
      'Jangan selalu mengejar orb lewat jalur terpendek. Menyusuri tepi arena membuat bagian tengah tetap lapang.',
      'Saat ular sudah panjang, bergeraklah dalam pola zig-zag yang rapi agar tidak terkurung tubuh sendiri.',
      'Koin emas bernilai lima kali orb, tetapi tidak sebanding dengan risiko menabrak.',
      'Tekan dua arah berurutan dengan cepat (misalnya atas lalu kiri) untuk berbalik arah dalam dua langkah.',
    ],
    faq: [
      { q: 'Apakah Ular Neon gratis?', a: 'Ya. Ular Neon bisa dimainkan gratis di browser HP maupun PC tanpa download dan tanpa login.' },
      { q: 'Kenapa ular makin cepat?', a: 'Setiap lima orb yang dimakan, kecepatan ular naik satu tingkat hingga batas tertentu. Itulah yang membuat skor tinggi terasa menantang.' },
      { q: 'Bagaimana cara bermain di HP?', a: 'Usap area permainan ke arah yang diinginkan, atau gunakan tombol arah di bawah layar.' },
      { q: 'Apakah skor tertinggi tersimpan?', a: 'Skor tertinggi disimpan di browser perangkatmu dan akan hilang bila data situs dihapus.' },
    ],
  },
  {
    slug: 'pecah-bata',
    name: 'Pecah Bata',
    tagline: 'Pantulkan bola, runtuhkan dinding bata, naik level',
    description: 'Main Pecah Bata online gratis: pantulkan bola dengan papan, hancurkan bata warna-warni, kumpulkan power-up, dan tembus level berikutnya.',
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
      'Pecah Bata adalah arkade pemantul bola klasik. Gerakkan papan di dasar layar untuk memantulkan bola ke susunan bata di atasnya. ' +
      'Bata gelap butuh dua pukulan, dan sebagian bata menjatuhkan power-up berupa papan lebar atau nyawa tambahan. Bersihkan semua bata untuk naik ke level berikutnya dengan susunan yang lebih rapat.',
    howTo: [
      'Tekan Mulai, lalu tekan spasi atau ketuk layar untuk meluncurkan bola.',
      'Gerakkan papan dengan mouse, jari, tombol panah, atau A/D.',
      'Pantulkan bola ke bata. Bata biasa pecah dalam satu pukulan (+10), bata gelap dalam dua (+25).',
      'Tangkap power-up yang jatuh: ↔ untuk papan lebar, ♥ untuk nyawa tambahan.',
      'Kamu punya tiga nyawa. Setiap bola yang lolos melewati papan mengurangi satu nyawa.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Geser jari atau tombol kiri/kanan', action: 'Gerakkan papan' },
      { key: 'Spasi', touch: 'Ketuk layar', action: 'Luncurkan bola' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Arah pantulan bergantung pada titik kontak: bola yang mengenai ujung papan memantul lebih miring.',
      'Buka celah di sisi kiri atau kanan susunan. Bola yang lolos ke atas bata akan memecahkan banyak bata sekaligus.',
      'Ambil power-up hanya bila aman. Kehilangan bola demi power-up jauh lebih merugikan.',
      'Bola sedikit lebih cepat di setiap level, jadi kembalikan papan ke tengah setelah setiap pantulan.',
    ],
    faq: [
      { q: 'Berapa jumlah level di Pecah Bata?', a: 'Tidak terbatas. Setelah beberapa susunan awal, pola bata dibuat bervariasi dan bola bergerak makin cepat di setiap level.' },
      { q: 'Bagaimana cara bermain di HP?', a: 'Geser jari di area permainan untuk memindahkan papan, lalu ketuk layar untuk meluncurkan bola. Tombol kiri/kanan juga tersedia di bawah layar.' },
      { q: 'Apa bedanya bata gelap?', a: 'Bata gelap lebih keras dan butuh dua pukulan untuk pecah, tetapi nilainya lebih besar (+25).' },
      { q: 'Apakah perlu memasang aplikasi?', a: 'Tidak. Pecah Bata berjalan di browser, ringan, dan tetap bisa dimainkan offline setelah halaman terbuka.' },
    ],
  },
  {
    slug: 'gabung-angka',
    name: 'Gabung Angka',
    tagline: 'Geser petak, satukan angka kembar, kejar rekor baru',
    description: 'Main Gabung Angka gratis: geser petak di papan 4×4, satukan angka yang sama, dan raih petak setinggi mungkin. Puzzle santai untuk HP dan PC.',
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
      'Gabung Angka adalah puzzle geser di papan 4×4. Setiap geseran membuat semua petak meluncur ke satu arah, dan dua petak berangka sama yang bertemu akan menyatu menjadi satu petak bernilai dua kali lipat. ' +
      'Setelah setiap langkah, satu petak baru bernilai 2 atau 4 muncul. Permainan berakhir ketika papan penuh dan tidak ada lagi petak yang bisa digabung.',
    howTo: [
      'Tekan Mulai. Dua petak pertama akan muncul di papan.',
      'Geser ke atas, bawah, kiri, atau kanan dengan tombol panah, WASD, atau usapan.',
      'Petak berangka sama yang bertemu akan bergabung, dan nilainya ditambahkan ke skor.',
      'Satu petak baru muncul setelah setiap geseran yang mengubah papan.',
      'Permainan selesai saat papan penuh tanpa kemungkinan gabungan. Tekan U untuk membatalkan satu langkah (sekali per petak baru).',
    ],
    keys: [
      { key: '← ↑ → ↓ / W A S D', touch: 'Usap atau tombol arah', action: 'Geser semua petak' },
      { key: 'U', touch: 'Tombol ↶ di samping tombol arah', action: 'Batalkan satu langkah' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Pilih satu sudut, misalnya kiri bawah, dan pertahankan petak terbesar di sana sepanjang permainan.',
      'Hindari menggeser ke arah yang menjauhi sudut pilihanmu kecuali benar-benar terpaksa.',
      'Jaga agar baris di sisi sudut tetap penuh supaya petak besar tidak tergeser dari posisinya.',
      'Satukan petak kecil lebih dulu. Papan yang dipenuhi petak kecil cepat menemui jalan buntu.',
    ],
    faq: [
      { q: 'Apa target dalam Gabung Angka?', a: 'Tidak ada garis akhir. Targetnya skor dan petak terbesar setinggi mungkin. Pemain baru umumnya mengincar 512, lalu 1024 dan 2048.' },
      { q: 'Bisakah membatalkan langkah?', a: 'Bisa. Tekan U atau tombol ↶ untuk membatalkan langkah terakhir. Pembatalan hanya tersedia sekali sebelum langkah berikutnya.' },
      { q: 'Apakah bisa dimainkan offline?', a: 'Bisa. Setelah halaman terbuka, game berjalan sepenuhnya di browser tanpa koneksi internet.' },
      { q: 'Apakah cocok untuk anak-anak?', a: 'Ya. Gabung Angka bebas kekerasan dan membantu melatih logika serta pemahaman kelipatan dua.' },
    ],
  },
  {
    slug: 'kurir-lompat',
    name: 'Kurir Lompat',
    tagline: 'Berlari di atap kota malam, lompati rintangan dan celah',
    description: 'Main Kurir Lompat gratis: endless runner di atap kota malam. Lompat, lompat ganda, kumpulkan paket, dan cetak jarak terjauhmu.',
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
      'Kurir Lompat adalah endless runner dengan latar atap gedung kota pada malam hari. Kamu berperan sebagai kurir paket yang terus berlari tanpa henti. ' +
      'Larinya otomatis, jadi tugasmu hanya menentukan kapan melompati kotak, antena, dan celah antargedung. Kecepatan meningkat seiring jarak, dan setiap paket yang terkumpul menambah skor.',
    howTo: [
      'Tekan Mulai. Kurir akan berlari ke kanan.',
      'Tekan spasi, panah atas, klik, atau ketuk layar untuk melompat.',
      'Tekan sekali lagi saat di udara untuk lompat ganda.',
      'Tahan tombol lebih lama untuk lompatan yang lebih tinggi.',
      'Skor dihitung dari jarak dalam meter ditambah 25 per paket. Hindari rintangan dan jangan sampai jatuh ke celah.',
    ],
    keys: [
      { key: 'Spasi / ↑ / W / klik', touch: 'Ketuk layar atau tombol lompat', action: 'Lompat (tekan lagi = lompat ganda)' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Melompatlah sedikit lebih awal di celah lebar dan simpan lompat ganda untuk koreksi.',
      'Lompatan pendek lebih aman untuk kotak rendah karena kamu mendarat lebih cepat.',
      'Arahkan pandangan jauh ke depan. Rintangan berikutnya selalu muncul dari sisi kanan layar.',
      'Jarak adalah sumber skor utama. Jangan memaksakan diri mengejar paket di posisi berisiko.',
    ],
    faq: [
      { q: 'Apakah Kurir Lompat punya akhir?', a: 'Tidak. Sebagai endless runner, tujuanmu berlari sejauh mungkin sampai menabrak rintangan atau terjatuh.' },
      { q: 'Bagaimana cara lompat ganda?', a: 'Tekan tombol lompat sekali, lalu tekan lagi selagi masih di udara.' },
      { q: 'Apakah ringan di HP spesifikasi rendah?', a: 'Ya. Game digambar langsung di kanvas browser tanpa aset berat, sehingga tetap lancar di HP entry-level.' },
      { q: 'Kenapa makin lama makin cepat?', a: 'Kecepatan lari naik bertahap seiring jarak agar tantangannya terus meningkat.' },
    ],
  },
  {
    slug: 'ingat-kartu',
    name: 'Ingat Kartu',
    tagline: 'Buka kartu, temukan pasangannya, uji daya ingat',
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
      'Ingat Kartu adalah game memori klasik. Enam belas kartu tertutup menyimpan delapan pasang simbol gaming. Buka dua kartu setiap giliran; bila simbolnya sama, keduanya tetap terbuka, bila berbeda, keduanya kembali tertutup. ' +
      'Temukan semua pasangan dengan langkah sesedikit mungkin. Catatan langkah terbaikmu tersimpan sebagai rekor.',
    howTo: [
      'Tekan Mulai. Semua kartu tertutup dan diacak.',
      'Klik atau ketuk satu kartu, lalu kartu kedua.',
      'Kartu yang cocok tetap terbuka, sedangkan yang tidak cocok tertutup kembali setelah sesaat.',
      'Setiap dua kartu yang dibuka dihitung sebagai satu langkah.',
      'Ronde selesai saat semua pasangan ditemukan. Makin sedikit langkah, makin baik.',
    ],
    keys: [
      { key: 'Klik mouse', touch: 'Ketuk kartu', action: 'Buka kartu' },
      { key: 'Panah + Enter', touch: '-', action: 'Pilih dan buka kartu dengan keyboard' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Buka kartu baris demi baris di awal agar posisinya lebih mudah diingat.',
      'Sebutkan simbol dan letaknya dalam hati, misalnya "stik di pojok kiri", untuk memperkuat ingatan.',
      'Bila kartu pertama yang kamu buka sudah pernah terlihat, segera buka pasangannya.',
      'Rekor sempurna adalah 8 langkah, tetapi 12–16 langkah sudah tergolong sangat baik.',
    ],
    faq: [
      { q: 'Berapa langkah minimal di Ingat Kartu?', a: 'Delapan langkah, yaitu bila setiap pasangan langsung ditemukan. Hasil itu hanya mungkin dengan sedikit keberuntungan.' },
      { q: 'Apakah game memori bermanfaat?', a: 'Mencocokkan kartu melatih memori kerja jangka pendek dan konsentrasi, cocok untuk anak-anak maupun orang dewasa.' },
      { q: 'Apakah posisi kartu selalu sama?', a: 'Tidak. Kartu diacak ulang di setiap ronde baru.' },
      { q: 'Bisakah dimainkan dengan keyboard?', a: 'Bisa. Gunakan tombol panah untuk memilih kartu, lalu Enter atau spasi untuk membukanya.' },
    ],
  },
  {
    slug: 'hujan-meteor',
    name: 'Hujan Meteor',
    tagline: 'Pesawat tempur melawan badai meteor',
    description: 'Main Hujan Meteor gratis: tembak dan hindari meteor yang berjatuhan, pecahkan batu besar, kumpulkan perisai. Shooter arkade ringan di browser.',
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
      'Hujan Meteor adalah shooter arkade vertikal. Pesawatmu menembak ke atas secara otomatis, sehingga kamu cukup bergerak ke kiri dan kanan untuk membidik sekaligus menghindar. ' +
      'Meteor besar terbelah menjadi dua saat ditembak. Kumpulkan perisai dan tembakan ganda dari kapsul yang jatuh, lalu bertahanlah selama mungkin saat badai makin deras.',
    howTo: [
      'Tekan Mulai. Pesawat akan menembak otomatis.',
      'Gerakkan pesawat dengan mouse, geseran jari, tombol panah, atau A/D.',
      'Tembak meteor: kecil +10, sedang +20, besar +40. Meteor besar terbelah menjadi dua.',
      'Ambil kapsul biru untuk perisai dan kapsul kuning untuk tembakan ganda selama 8 detik.',
      'Kamu punya tiga nyawa. Setiap tabrakan tanpa perisai mengurangi satu nyawa.',
    ],
    keys: [
      { key: '← → / A D / mouse', touch: 'Geser jari atau tombol kiri/kanan', action: 'Gerakkan pesawat' },
      { key: 'Otomatis', touch: 'Otomatis', action: 'Tembak' },
      { key: 'P / Esc', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Bertahanlah di sepertiga bawah bagian tengah layar agar punya ruang menghindar ke dua sisi.',
      'Prioritaskan meteor besar selagi masih jauh, karena pecahannya butuh waktu untuk dibersihkan.',
      'Tembakan ganda paling berguna saat badai deras, tetapi jangan memaksakan diri mengambilnya di tengah kerumunan meteor.',
      'Setelah terkena, pesawat kebal sesaat dan berkedip. Manfaatkan jeda itu untuk pindah ke posisi aman.',
    ],
    faq: [
      { q: 'Apakah perlu menekan tombol tembak?', a: 'Tidak. Pesawat menembak otomatis, jadi kamu bisa fokus bergerak dan menghindar.' },
      { q: 'Apa isi kapsul yang jatuh?', a: 'Kapsul biru memberi perisai yang menahan satu tabrakan, sedangkan kapsul kuning memberi tembakan ganda selama 8 detik.' },
      { q: 'Bisakah dimainkan di HP?', a: 'Bisa. Geser jari di area permainan untuk memindahkan pesawat, atau gunakan tombol kiri/kanan di bawah layar.' },
      { q: 'Kenapa meteor makin banyak?', a: 'Jumlah dan kecepatan meteor meningkat bertahap seiring waktu, sehingga skor tinggi menuntut refleks yang makin tajam.' },
    ],
  },
];

{
  const seen = new Set<string>();
  const seenEn = new Set<string>();
  for (const g of GAMES) {
    if (seen.has(g.slug)) throw new Error(`Slug game ganda: ${g.slug}`);
    if (g.description.length > 160) throw new Error(`Deskripsi game ${g.slug} lebih dari 160 karakter`);
    seen.add(g.slug);
    const en = GAMES_EN[g.slug];
    if (!en) throw new Error(`Game ${g.slug} belum punya teks bahasa Inggris di games-en.ts`);
    if (seenEn.has(en.slug)) throw new Error(`English game slug used twice: ${en.slug}`);
    if (en.description.length > 160) throw new Error(`English description of ${g.slug} is longer than 160 characters`);
    seenEn.add(en.slug);
  }
}

/**
 * The game with its text in the given edition. `slug` stays the Indonesian id in both editions: it names the game's
 * script, its saved best score, and its party room, so a record set on /game-online also shows on /en/games.
 */
export function gameIn(g: Game, lang: Lang): Game {
  if (lang === 'id') return g;
  const { slug: _slug, ...en } = GAMES_EN[g.slug];
  return { ...g, ...en };
}

const TAG_EN: Record<GameTag, string> = {
  Retro: 'Retro', Arcade: 'Arcade', Puzzle: 'Puzzle', Santai: 'Casual', Aksi: 'Action', Balap: 'Racing', Olahraga: 'Sports', Multiplayer: 'Multiplayer',
};
export const tagLabel = (t: string, lang: Lang = 'id') => (lang === 'en' ? TAG_EN[t as GameTag] ?? t : t);

/** Label tag + era tanpa duplikat, mis. "Retro · Arcade" (bukan "Retro · Arcade · Retro"). */
export const gameLabels = (g: Game, lang: Lang = 'id') => [...new Set<string>([...g.tags, g.era].map((t) => tagLabel(t, lang)))].join(' · ');
export const gameUrl = (g: Game, lang: Lang = 'id') => (lang === 'en' ? `${GAME_BASE_EN}/${GAMES_EN[g.slug].slug}` : `${GAME_BASE}/${g.slug}`);
/** /og/game-{slug}.png, and /og/en-game-{slug}.png for the English edition (hub: game-online / en-game-online). */
export const gameOgPath = (g: Game | null, lang: Lang = 'id') => `/og/${lang === 'en' ? 'en-' : ''}${g ? `game-${g.slug}` : 'game-online'}.png`;
export const GAME_TAGS: GameTag[] = ['Retro', 'Arcade', 'Puzzle', 'Aksi', 'Santai', 'Balap', 'Olahraga', 'Multiplayer'];

/** Phone controller page of a party game: /pad, /pad-bola, /pad-tenis, /pad-party (English: /en/pad, /en/pad-football, /en/pad-tennis, /en/pad-party). */
export function padPath(party: NonNullable<Game['party']>, lang: Lang = 'id'): string {
  if (party === 'kit') return lang === 'en' ? '/en/pad-party' : '/pad-party';
  if (lang === 'en') return party === 'kart' ? '/en/pad' : party === 'bola' ? '/en/pad-football' : '/en/pad-tennis';
  return party === 'kart' ? '/pad' : `/pad-${party}`;
}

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
