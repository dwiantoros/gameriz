// Teks halaman /game-online untuk game Party Kit (edisi Inggris di games-party-en.ts). Semua game buatan Gameriz
// sendiri: mekanik genre party yang umum (oper bom, dorong-dorongan, lantai runtuh, masak bersama, tebak penyusup,
// gambar-tebak, kuis, jawaban palsu, tank, tarik tambang, lomba 17-an, basket 3x3, papan permainan) dengan nama,
// aturan, dan tampilan sendiri. Kode tiap game di src/party/games/{slug}.ts, pemutar di KitPlayer.astro.
import type { Game } from './games';

type KitGame = Omit<Game, 'w' | 'h' | 'pad' | 'era' | 'party'>;

const base = { w: 1280, h: 720, pad: 'none' as const, era: 'Modern' as const, party: 'kit' as const };

const raw: KitGame[] = [
  {
    slug: 'bom-oper',
    name: 'Bom Oper',
    tagline: 'Oper bom bersumbu ke teman sebelum meledak di tanganmu',
    description: 'Main Bom Oper gratis: game party 3D untuk 2–12 orang. Sentuh pemain lain untuk mengoper bom sebelum meledak. HP jadi stik, tanpa download.',
    genre: 'Party',
    tags: ['Multiplayer', 'Aksi', 'Santai'],
    color: '#f97316',
    color2: '#7c2d12',
    scoreLabel: 'Menang',
    minutes: '2–5 menit per permainan',
    maxPlayers: 12,
    kitKicker: 'Party 3D · 2–12 pemain · HP jadi stik',
    kitNote: 'Waktu ledakan dirahasiakan dan berbeda tiap ronde. Kursi kosong bisa diisi CPU.',
    kitHelp: 'HP: geser jempol kiri untuk lari, tombol DASH untuk lari cepat sesaat. Keyboard: WASD/panah lari · Spasi/Shift dash · Esc jeda. Stik: analog lari · B dash.',
    intro:
      'Bom Oper adalah game party paling sederhana untuk dimainkan beramai-ramai. Satu bom bersumbu muncul di tangan salah satu pemain di pelataran kampung. Pemegangnya harus mengejar dan menyentuh pemain lain agar bom berpindah tangan. ' +
      'Tidak ada yang tahu kapan bom meledak. Sumbunya memercik makin deras menjelang ledakan, jadi suasana di ruang tamu biasanya makin ramai di detik-detik terakhir. ' +
      'Pemegang bom saat meledak tersingkir, bom baru muncul, dan permainan berlanjut sampai tersisa satu orang. Bisa dimainkan 2 hingga 12 orang dengan HP sebagai stik, ditambah CPU bila pemainnya kurang.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau smart TV. Lobi menampilkan kode QR dan kode ruang empat huruf.',
      'Setiap pemain memindai QR dengan kamera HP (atau membuka gameriz.com/pad-party lalu mengetik kodenya) dan mengisi nama.',
      'Tambahkan CPU bila pemain kurang, lalu tekan Mulai.',
      'Pemegang bom mengejar dan menyentuh pemain lain. Bom tidak bisa langsung dioper balik ke pemain yang baru memberikannya.',
      'Saat bom meledak, pemegangnya tersingkir. Pemain terakhir yang bertahan menang.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Lari' },
      { key: 'Spasi / Shift', touch: 'Tombol DASH', action: 'Lari cepat sesaat (ada jeda isi ulang)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Simpan DASH untuk saat pemegang bom sudah dekat. Dash yang dipakai terlalu cepat membuatmu tak berdaya ketika benar-benar dibutuhkan.',
      'Jangan terjebak di tepi pagar. Lari menyusuri pinggir lingkaran lebih aman daripada mundur lurus ke dinding.',
      'Saat memegang bom, kejar pemain yang sedang lengah atau baru saja memakai dash.',
      'Percikan sumbu yang makin deras berarti ledakan sudah dekat. Pemain lain juga melihatnya, jadi mereka akan makin sulit didekati.',
    ],
    faq: [
      { q: 'Berapa orang yang bisa bermain?', a: 'Dua hingga dua belas orang. Setiap pemain memakai HP-nya sendiri sebagai stik, dan kursi yang kosong bisa diisi CPU.' },
      { q: 'Kapan bomnya meledak?', a: 'Waktunya acak di setiap ronde dan tidak ditampilkan. Petunjuk satu-satunya adalah percikan sumbu yang makin deras menjelang ledakan.' },
      { q: 'Apakah perlu memasang aplikasi?', a: 'Tidak. Layar game berjalan di browser laptop atau TV, dan HP cukup membuka halaman lewat kode QR.' },
      { q: 'Bisakah bom dioper balik?', a: 'Tidak langsung. Pemain yang baru menerima bom harus mencari orang lain dulu, jadi tidak ada oper-operan bolak-balik di antara dua orang.' },
    ],
  },
  {
    slug: 'sumo-bakpao',
    name: 'Arena Sumo Bakpao',
    tagline: 'Pakai kostum tiup gembul, dorong lawan sampai tercebur ke kolam',
    description: 'Main Arena Sumo Bakpao gratis: game party 3D 2–8 orang. Pakai kostum tiup, dorong lawan dari panggung apung ke kolam. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Aksi', 'Santai'],
    color: '#f472b6',
    color2: '#831843',
    scoreLabel: 'Poin',
    minutes: '3–6 menit per permainan',
    maxPlayers: 8,
    kitKicker: 'Party 3D · 2–8 pemain · HP jadi stik',
    kitNote: 'Panggung menyusut setelah 25 detik. Pilih 1, 3, atau 5 ronde. Kursi kosong bisa diisi CPU.',
    kitHelp: 'HP: geser jempol kiri untuk bergerak, tombol DORONG untuk menyeruduk. Keyboard: WASD/panah · Spasi/Shift dorong · Esc jeda. Stik: analog · B dorong.',
    intro:
      'Arena Sumo Bakpao mengubah semua pemain menjadi pegulat bertubuh bulat. Setiap orang memakai kostum tiup sewarna slotnya dan berdiri di panggung apung di tengah kolam renang. ' +
      'Tujuannya sederhana: dorong lawan sampai tercebur dan jangan ikut jatuh. Tombol DORONG membuatmu menyeruduk dengan tenaga besar, tapi seruduk yang meleset bisa membawamu terbang sendiri ke air. ' +
      'Setelah 25 detik panggung mulai menyusut, jadi ronde yang alot pasti selesai. Poin diberikan menurut berapa lawan yang jatuh lebih dulu darimu.',
    howTo: [
      'Buka halaman ini di laptop, PC, atau smart TV, lalu minta setiap pemain memindai kode QR di lobi dengan HP-nya.',
      'Pilih jumlah ronde (1, 3, atau 5) dan tambahkan CPU bila perlu, lalu tekan Mulai.',
      'Gerakkan pegulatmu dengan jempol kiri dan tabrakkan diri ke lawan. Tekan DORONG untuk menyeruduk.',
      'Siapa pun yang keluar dari panggung tercebur dan menunggu ronde berikutnya.',
      'Setiap lawan yang jatuh sebelum kamu memberi satu poin. Poin terbanyak setelah ronde terakhir menang.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Bergerak' },
      { key: 'Spasi / Shift', touch: 'Tombol DORONG', action: 'Menyeruduk (ada jeda isi ulang)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Tetap dekat ke tengah panggung. Pemain di tepi hanya perlu satu dorongan untuk jatuh.',
      'Seruduk dari samping saat dua lawan sedang saling dorong. Keduanya sibuk dan sulit menghindar.',
      'Jangan menyeruduk ke arah tepi saat lawan bisa mengelak. Tenaga doronganmu akan membawamu sendiri ke kolam.',
      'Saat panggung menyusut, biarkan pemain lain saling tabrak dulu dan ambil sisa-sisanya.',
    ],
    faq: [
      { q: 'Berapa orang yang bisa bermain?', a: 'Dua hingga delapan orang di satu panggung. Kursi kosong bisa diisi CPU.' },
      { q: 'Bagaimana poinnya dihitung?', a: 'Di setiap ronde kamu mendapat satu poin untuk setiap lawan yang tercebur sebelum kamu. Pemenang ronde mendapat poin paling banyak.' },
      { q: 'Kenapa panggungnya mengecil?', a: 'Agar ronde tidak berlangsung terlalu lama. Setelah 25 detik panggung menyusut perlahan sampai hanya muat beberapa pemain.' },
    ],
  },
  {
    slug: 'lantai-panas',
    name: 'Lantai Panas',
    tagline: 'Berdiri di warna yang dipanggil sebelum ubin lain runtuh ke lava',
    description: 'Main Lantai Panas gratis: game party 3D 1–12 orang. Lari ke ubin berwarna yang dipanggil sebelum ubin lain jatuh ke lava. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Aksi', 'Santai'],
    color: '#ef4444',
    color2: '#7f1d1d',
    scoreLabel: 'Bertahan',
    minutes: '2–5 menit per permainan',
    maxPlayers: 12,
    kitKicker: 'Party 3D · 1–12 pemain · HP jadi stik',
    kitNote: 'Waktu untuk mencari warna makin singkat tiap ronde. Bisa dimainkan sendiri untuk mengejar rekor.',
    kitHelp: 'HP: geser jempol kiri untuk lari, tombol LOMPAT untuk melompat. Keyboard: WASD/panah · Spasi lompat · Esc jeda. Stik: analog · A lompat.',
    intro:
      'Lantai Panas dimainkan di atas lantai ubin mengilap 7×7 yang menggantung di atas lautan lava. Di setiap ronde layar memanggil satu warna. Semua pemain harus berlari dan berdiri di ubin warna itu sebelum waktunya habis. ' +
      'Begitu waktu habis, semua ubin yang warnanya lain runtuh ke lava, beserta siapa pun yang masih berdiri di atasnya. Setelah itu lantai kembali utuh dan warna baru dipanggil. ' +
      'Waktu mencari warna makin singkat dari ronde ke ronde, dan pemain saling berdesakan di ubin yang sama. Pemain terakhir yang bertahan menang.',
    howTo: [
      'Buka halaman ini di layar besar dan minta pemain memindai kode QR. Lantai Panas juga bisa dimainkan sendirian.',
      'Tekan Mulai. Perhatikan warna yang dipanggil di atas layar beserta hitung mundurnya.',
      'Lari ke ubin warna itu sebelum hitungan habis. Tekan LOMPAT untuk melewati pemain lain.',
      'Pemain di ubin yang salah jatuh ke lava dan tersingkir.',
      'Ronde terus berlanjut dengan waktu yang makin singkat sampai tersisa satu pemain.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Lari' },
      { key: 'Spasi / J', touch: 'Tombol LOMPAT', action: 'Melompat' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Berdiri di tengah lantai saat menunggu panggilan. Dari tengah, ubin warna apa pun lebih dekat.',
      'Cari ubin target yang paling sepi. Ubin yang direbutkan banyak orang membuatmu mudah terdorong keluar.',
      'Gunakan LOMPAT untuk melewati kerumunan, bukan untuk menghindar di menit terakhir.',
    ],
    faq: [
      { q: 'Bisa main sendirian?', a: 'Bisa. Satu pemain bisa bermain untuk melihat berapa ronde ia bertahan, atau ditambah CPU sebagai lawan.' },
      { q: 'Apa yang terjadi kalau tersingkir?', a: 'Kamu menonton sisa permainan di layar. Urutan tersingkir menentukan peringkat di akhir.' },
      { q: 'Apakah warnanya mudah dibedakan?', a: 'Setiap warna juga punya nama yang ditampilkan besar di layar dan di HP, jadi pemain tidak hanya mengandalkan warna.' },
    ],
  },
  {
    slug: 'masak-rusuh',
    name: 'Masak Rusuh',
    tagline: 'Masak bersama di warung yang kebanjiran pesanan, jangan sampai gosong',
    description: 'Main Masak Rusuh gratis: game kooperatif 3D 1–6 orang. Masak nasi telur, ayam, dan es teh bersama di dapur warung yang ramai. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Santai', 'Aksi'],
    color: '#f59e0b',
    color2: '#78350f',
    scoreLabel: 'Koin',
    minutes: '2–4 menit per permainan',
    maxPlayers: 6,
    kitKicker: 'Kooperatif 3D · 1–6 pemain · HP jadi stik',
    kitNote: 'Semua pemain satu tim. Kumpulkan koin untuk meraih tiga bintang sebelum waktu habis.',
    kitHelp: 'HP: geser jempol kiri untuk bergerak, AMBIL untuk mengambil/menaruh/memotong, DASH untuk lari cepat. Keyboard: WASD · Spasi ambil · Shift dash.',
    intro:
      'Masak Rusuh menempatkan semua pemain di dapur sebuah warung makan yang sedang ramai pembeli. Pesanan masuk terus-menerus di bagian atas layar: nasi telur, nasi ayam, es teh, dan nasi komplit. ' +
      'Ambil piring, isi nasi, goreng telur atau ayam di kompor, bawa ke meja saji, lalu antar sebelum pembeli kehilangan kesabaran. Masakan yang dibiarkan terlalu lama di kompor akan gosong dan harus dibuang. ' +
      'Ini game kerja sama: semua pemain menang atau kalah bersama. Bagi tugas, saling teriak, dan raih tiga bintang sebelum waktu habis.',
    howTo: [
      'Buka halaman ini di laptop atau TV dan minta pemain memindai kode QR. Bisa juga dimainkan sendirian.',
      'Pilih lama permainan (2, 3, atau 4 menit) lalu tekan Mulai.',
      'Dekati sebuah stasiun dan tekan AMBIL. Tulisan di tombol berubah sesuai tindakan yang bisa dilakukan.',
      'Rakit pesanan di atas piring sesuai gambar di layar, lalu antar ke meja saji.',
      'Pesanan yang diantar tepat waktu memberi koin. Kumpulkan koin sebanyak mungkin untuk bintang.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Bergerak' },
      { key: 'Spasi / J', touch: 'Tombol AMBIL', action: 'Ambil, taruh, masak, antar' },
      { key: 'Shift / K', touch: 'Tombol DASH', action: 'Lari cepat sesaat' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Bagi tugas sejak awal: satu orang di kompor, satu menyiapkan piring dan nasi, satu mengantar.',
      'Telur matang dalam 4 detik dan ayam dalam 6 detik. Lewat 7 detik masakan gosong, jadi jangan tinggalkan kompor terlalu lama.',
      'Es teh tidak perlu dimasak. Kerjakan saat menunggu kompor.',
      'Dahulukan pesanan yang kesabarannya hampir habis.',
    ],
    faq: [
      { q: 'Apakah ada pemenang perorangan?', a: 'Tidak. Masak Rusuh adalah game kooperatif, jadi semua pemain mendapat hasil yang sama di akhir.' },
      { q: 'Apakah bisa diisi CPU?', a: 'Tidak. Kerja sama di dapur butuh pemain sungguhan, tetapi satu orang saja sudah bisa bermain.' },
      { q: 'Berapa lama satu permainan?', a: 'Dua, tiga, atau empat menit sesuai pilihan di lobi.' },
    ],
  },
  {
    slug: 'siapa-penyusup',
    kitSocial: true,
    name: 'Siapa Penyusup',
    tagline: 'Semua dapat kata yang sama kecuali satu orang. Temukan penyusupnya',
    description: 'Main Siapa Penyusup gratis: game tebak-tebakan sosial 3–16 orang. Semua dapat kata rahasia kecuali penyusup. Beri petunjuk, diskusi, lalu voting.',
    genre: 'Party',
    tags: ['Multiplayer', 'Santai', 'Puzzle'],
    color: '#8b5cf6',
    color2: '#3b0764',
    scoreLabel: 'Poin',
    minutes: '5–15 menit per permainan',
    maxPlayers: 16,
    kitKicker: 'Game sosial · 3–16 pemain · tiap orang pakai HP',
    kitNote: 'Kata rahasia hanya muncul di HP masing-masing, jadi setiap pemain wajib memakai HP sendiri.',
    kitHelp: 'Semua kontrol ada di HP: baca kata rahasiamu, ketik satu kata petunjuk, lalu pilih siapa yang kamu curigai.',
    intro:
      'Siapa Penyusup adalah game tebak-tebakan untuk dimainkan sambil kumpul. Di awal ronde semua pemain menerima kata rahasia yang sama di HP-nya, misalnya "bakso", kecuali satu orang: si penyusup, yang tidak tahu kata itu. ' +
      'Bergiliran, setiap pemain mengetik satu kata petunjuk yang berhubungan dengan kata rahasianya. Petunjuk yang terlalu jelas membantu penyusup menebak, sedangkan petunjuk yang terlalu samar membuatmu dicurigai. ' +
      'Setelah diskusi singkat, semua orang memilih siapa yang dianggap penyusup. Kalau penyusup tertangkap, ia masih punya satu kesempatan untuk menebak kata rahasianya dan mencuri kemenangan.',
    howTo: [
      'Buka halaman ini di layar besar. Setiap pemain memindai kode QR dengan HP-nya sendiri.',
      'Tekan Mulai. Lihat HP-mu: kamu mendapat kata rahasia, atau tahu bahwa kamu penyusupnya.',
      'Saat giliranmu, ketik satu kata petunjuk. Semua petunjuk ditampilkan di layar besar.',
      'Diskusikan bersama, lalu pilih di HP siapa yang kamu curigai.',
      'Penyusup yang tertangkap boleh menebak kata rahasia. Tebakan benar membuat penyusup tetap menang.',
    ],
    keys: [
      { key: '—', touch: 'Layar HP', action: 'Melihat kata rahasia, mengetik petunjuk, memilih tersangka' },
    ],
    tips: [
      'Sebagai warga, beri petunjuk yang hanya dimengerti oleh orang yang tahu katanya, jangan sinonim langsung.',
      'Sebagai penyusup, dengarkan petunjuk orang lain dulu dan beri kata yang cukup umum.',
      'Perhatikan siapa yang ragu-ragu atau memberi petunjuk yang mengulang kata orang lain.',
    ],
    faq: [
      { q: 'Kenapa semua pemain harus memakai HP?', a: 'Karena kata rahasia hanya boleh dilihat oleh pemiliknya. Tidak ada CPU di game ini.' },
      { q: 'Berapa orang yang ideal?', a: 'Minimal tiga orang, dan paling seru untuk lima sampai sepuluh orang. Maksimal 16 orang.' },
      { q: 'Apakah bisa diatur lama diskusinya?', a: 'Bisa. Pilih 30, 45, atau 90 detik di lobi, beserta jumlah ronde dan berapa putaran petunjuk.' },
    ],
  },
  {
    slug: 'gambar-tebak',
    kitSocial: true,
    name: 'Gambar Tebak',
    tagline: 'Gambar di HP, teman menebak di layar besar sebelum waktu habis',
    description: 'Main Gambar Tebak gratis: game gambar dan tebak kata 3–12 orang. Satu orang menggambar di HP, yang lain mengetik tebakan. Tanpa download.',
    genre: 'Party',
    tags: ['Multiplayer', 'Santai', 'Puzzle'],
    color: '#06b6d4',
    color2: '#164e63',
    scoreLabel: 'Poin',
    minutes: '5–15 menit per permainan',
    maxPlayers: 12,
    kitKicker: 'Game sosial · 3–12 pemain · tiap orang pakai HP',
    kitNote: 'HP penggambar menjadi kanvas. Tebakan diketik di HP masing-masing.',
    kitHelp: 'Penggambar: pilih kata lalu gambar dengan jari di HP. Penebak: ketik tebakan di HP. Tebakan yang hampir benar diberi tanda.',
    intro:
      'Gambar Tebak adalah permainan menggambar bergiliran. Saat giliranmu, pilih satu dari beberapa kata lalu gambar di layar HP dengan jari. Coretanmu langsung muncul di layar besar. ' +
      'Pemain lain mengetik tebakan di HP masing-masing. Makin cepat menebak, makin besar poinnya, dan penggambar juga mendapat poin untuk setiap orang yang berhasil menebak. ' +
      'Seiring waktu berjalan, huruf-huruf petunjuk terbuka satu per satu. Tebakan yang hampir benar diberi tanda, jadi ruang tamu biasanya ramai oleh teriakan "dikit lagi!".',
    howTo: [
      'Buka halaman ini di laptop atau TV dan minta setiap pemain memindai kode QR.',
      'Pilih jumlah putaran dan waktu menggambar, lalu tekan Mulai.',
      'Penggambar memilih kata di HP lalu menggambar. Boleh ganti warna, ukuran kuas, atau menghapus.',
      'Pemain lain mengetik tebakan. Tebakan benar langsung memberi poin.',
      'Setiap pemain mendapat giliran menggambar. Poin terbanyak di akhir menang.',
    ],
    keys: [
      { key: '—', touch: 'Layar HP', action: 'Menggambar dengan jari atau mengetik tebakan' },
    ],
    tips: [
      'Mulai dari bentuk besar dulu, detail belakangan. Penebak biasanya menebak dari siluet.',
      'Jangan menulis huruf atau angka di gambar. Gambarkan bendanya.',
      'Sebagai penebak, ketik banyak tebakan pendek. Tidak ada hukuman untuk tebakan salah.',
    ],
    faq: [
      { q: 'Apakah ada CPU?', a: 'Tidak. Gambar Tebak butuh minimal tiga orang dengan HP masing-masing.' },
      { q: 'Bagaimana kalau ejaan tebakanku sedikit salah?', a: 'Tebakan yang hampir benar ditandai "hampir" tetapi belum dihitung benar, jadi coba ketik lagi dengan ejaan yang tepat.' },
      { q: 'Kata-katanya bahasa apa?', a: 'Bahasa Indonesia di halaman ini, dan bahasa Inggris di edisi Inggris Gameriz.' },
    ],
  },
  {
    slug: 'kuis-cepat',
    name: 'Kuis Cepat',
    tagline: 'Kuis pilihan ganda: jawab benar dan paling cepat untuk poin terbanyak',
    description: 'Main Kuis Cepat gratis: kuis pilihan ganda 1–16 orang di layar besar. Jawab lewat HP, makin cepat makin banyak poin. Tanpa daftar, tanpa download.',
    genre: 'Party',
    tags: ['Multiplayer', 'Puzzle', 'Santai'],
    color: '#22c55e',
    color2: '#14532d',
    scoreLabel: 'Poin',
    minutes: '3–8 menit per permainan',
    maxPlayers: 16,
    kitKicker: 'Kuis · 1–16 pemain · jawab lewat HP',
    kitNote: 'Pilih 5, 10, atau 15 soal dan batas waktu tiap soal. Kursi kosong bisa diisi CPU.',
    kitHelp: 'HP: ketuk salah satu dari empat jawaban. Keyboard: tombol 1–4. Stik: A, B, X, Y.',
    intro:
      'Kuis Cepat mengubah layar TV atau laptop menjadi panggung kuis lengkap dengan podium untuk setiap pemain. Soal pilihan ganda muncul di layar besar, dan setiap pemain menjawab dengan mengetuk salah satu dari empat pilihan di HP-nya. ' +
      'Jawaban benar bernilai 500 poin ditambah bonus kecepatan hingga 500 poin. Jawab benar beberapa kali berturut-turut untuk bonus beruntun. ' +
      'Soalnya beragam: pengetahuan umum, Indonesia, sains, olahraga, dan makanan. Cocok untuk acara keluarga, kelas, atau mengisi waktu menunggu buka puasa.',
    howTo: [
      'Buka halaman ini di layar besar dan minta pemain memindai kode QR. Bisa juga bermain sendiri dengan keyboard.',
      'Pilih jumlah soal dan batas waktu, lalu tekan Mulai.',
      'Baca soal di layar, lalu ketuk jawaban di HP secepat mungkin.',
      'Setelah waktu habis, jawaban benar dan perolehan poin ditampilkan.',
      'Poin terbanyak setelah soal terakhir menang.',
    ],
    keys: [
      { key: '1 – 4', touch: 'Ketuk jawaban', action: 'Memilih jawaban' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Kecepatan penting, tapi jawaban salah tidak dapat poin sama sekali. Baca semua pilihan sebelum mengetuk.',
      'Bonus beruntun bisa membalik klasemen. Tetap tenang setelah satu jawaban salah.',
    ],
    faq: [
      { q: 'Bisa main sendirian?', a: 'Bisa, dengan keyboard atau satu HP. Tambahkan CPU bila ingin ada lawan.' },
      { q: 'Apakah soalnya selalu sama?', a: 'Soal diambil acak dari bank soal, jadi urutan dan isinya berbeda tiap permainan.' },
      { q: 'Berapa pemain maksimal?', a: 'Enam belas pemain sekaligus.' },
    ],
  },
  {
    slug: 'jawaban-ngaco',
    kitSocial: true,
    name: 'Jawaban Ngaco',
    tagline: 'Karang jawaban palsu yang meyakinkan dan kelabui teman-temanmu',
    description: 'Main Jawaban Ngaco gratis: game sosial 3–10 orang. Tulis jawaban palsu untuk fakta aneh, lalu tebak mana jawaban yang asli. Tanpa download.',
    genre: 'Party',
    tags: ['Multiplayer', 'Santai', 'Puzzle'],
    color: '#eab308',
    color2: '#713f12',
    scoreLabel: 'Poin',
    minutes: '5–12 menit per permainan',
    maxPlayers: 10,
    kitKicker: 'Game sosial · 3–10 pemain · tiap orang pakai HP',
    kitNote: 'Setiap pemain mengetik jawaban di HP sendiri. Ronde terakhir bernilai dua kali lipat.',
    kitHelp: 'Semua kontrol ada di HP: ketik jawaban palsu, lalu pilih jawaban yang menurutmu benar.',
    intro:
      'Jawaban Ngaco memakai fakta-fakta unik yang jawabannya sengaja dikosongkan. Semua pemain melihat pertanyaan yang sama di layar besar, lalu diam-diam mengetik jawaban palsu yang terdengar meyakinkan di HP masing-masing. ' +
      'Setelah itu semua jawaban palsu dicampur dengan jawaban yang asli, dan setiap pemain memilih mana yang menurutnya benar. ' +
      'Menemukan jawaban asli memberi 1.000 poin, dan setiap teman yang tertipu memilih jawaban palsumu memberi 500 poin. Ronde terakhir bernilai dua kali lipat.',
    howTo: [
      'Buka halaman ini di laptop atau TV dan minta setiap pemain memindai kode QR.',
      'Baca pertanyaan di layar dan ketik jawaban palsu di HP sebelum waktu menulis habis.',
      'Semua jawaban ditampilkan acak. Pilih jawaban yang kamu kira benar (tidak bisa memilih jawabanmu sendiri).',
      'Layar membuka siapa menulis apa, siapa yang tertipu, dan jawaban yang sebenarnya.',
      'Poin terbanyak setelah ronde terakhir menang.',
    ],
    keys: [
      { key: '—', touch: 'Layar HP', action: 'Mengetik jawaban dan memilih jawaban' },
    ],
    tips: [
      'Jawaban palsu terbaik terdengar membosankan, bukan lucu. Jawaban yang terlalu lucu jarang dipilih.',
      'Tiru gaya pertanyaannya: kalau yang ditanya angka, jawab dengan angka yang masuk akal.',
      'Kalau kamu tak sengaja menulis jawaban yang benar, game akan memintamu menulis yang lain.',
    ],
    faq: [
      { q: 'Apakah ada CPU?', a: 'Tidak. Game ini butuh minimal tiga orang dengan HP masing-masing.' },
      { q: 'Berapa lama waktu menulis?', a: 'Bisa diatur 40, 50, atau 70 detik di lobi.' },
      { q: 'Apakah faktanya benar?', a: 'Ya. Semua jawaban asli adalah fakta yang bisa diperiksa.' },
    ],
  },
  {
    slug: 'tank-labirin',
    name: 'Tank Labirin',
    tagline: 'Perang tank mini di labirin beton, peluru memantul dari dinding',
    description: 'Main Tank Labirin gratis: game party 3D 2–8 orang. Kendarai tank mini di labirin acak, tembak lawan dengan peluru yang memantul. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Aksi', 'Arcade'],
    color: '#65a30d',
    color2: '#1a2e05',
    scoreLabel: 'Ronde',
    minutes: '3–6 menit per permainan',
    maxPlayers: 8,
    kitKicker: 'Party 3D · 2–8 pemain · HP jadi stik',
    kitNote: 'Labirin berubah setiap ronde. Kursi kosong bisa diisi CPU.',
    kitHelp: 'HP: geser jempol kiri untuk mengemudi, tombol TEMBAK untuk menembak. Keyboard: WASD/panah · Spasi tembak · Esc jeda. Stik: analog · A tembak.',
    intro:
      'Tank Labirin adalah pertempuran tank mini di sebuah labirin pembatas beton yang dibuat acak setiap ronde. Setiap pemain mengendarai satu tank sewarna slotnya. ' +
      'Peluru memantul dari dinding hingga dua kali, jadi tembakan miring bisa mengenai lawan di balik tikungan. Pantulan juga bisa mengenai dirimu sendiri. ' +
      'Setiap tank hanya boleh punya tiga peluru di udara sekaligus. Tank terakhir yang selamat memenangkan ronde, dan yang pertama mencapai jumlah ronde target menjadi juara.',
    howTo: [
      'Buka halaman ini di layar besar, minta pemain memindai kode QR, dan tambahkan CPU bila perlu.',
      'Pilih target 3 atau 5 ronde, lalu tekan Mulai.',
      'Kemudikan tankmu dengan jempol kiri. Moncong menghadap arah gerak.',
      'Tekan TEMBAK. Peluru memantul dua kali dari dinding sebelum hilang.',
      'Tank terakhir yang selamat memenangkan ronde.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Mengemudi' },
      { key: 'Spasi / J', touch: 'Tombol TEMBAK', action: 'Menembak (maksimal 3 peluru)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Jangan menembak lurus ke dinding di depanmu dari jarak dekat. Pelurunya bisa memantul balik.',
      'Bersembunyi di balik tikungan lalu memantulkan peluru dari dinding sering lebih aman daripada adu tembak langsung.',
      'Setelah menembakkan tiga peluru, kamu tak bisa menembak sampai salah satunya hilang. Hitung peluru lawan.',
    ],
    faq: [
      { q: 'Apakah labirinnya selalu sama?', a: 'Tidak. Labirin dibuat acak di setiap ronde.' },
      { q: 'Bisakah tertembak peluru sendiri?', a: 'Bisa. Peluru yang memantul tidak membedakan pemiliknya.' },
      { q: 'Berapa pemain maksimal?', a: 'Delapan tank, dan kursi kosong bisa diisi CPU.' },
    ],
  },
  {
    slug: 'tarik-tambang',
    name: 'Tarik Tambang',
    tagline: 'Tim Merah lawan Putih, ketuk berirama dan seret lawan ke lumpur',
    description: 'Main Tarik Tambang gratis: game party 3D 2–16 orang, Tim Merah lawan Putih. Ketuk tombol bergantian mengikuti aba-aba TARIK. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Olahraga', 'Santai'],
    color: '#dc2626',
    color2: '#450a0a',
    scoreLabel: 'Menang',
    minutes: '2–4 menit per permainan',
    maxPlayers: 16,
    kitKicker: 'Lomba tim 3D · 2–16 pemain · HP jadi stik',
    kitNote: 'Pilih tim di HP sebelum mulai. Tim yang kurang orang bisa diisi CPU.',
    kitHelp: 'HP: ketuk KIRI dan KANAN bergantian. Ketukan yang pas dengan aba-aba TARIK lebih kuat. Keyboard: Spasi dan Shift bergantian.',
    intro:
      'Tarik Tambang membawa lomba Agustusan paling klasik ke ruang tamu. Pemain dibagi menjadi Tim Merah dan Tim Putih yang berdiri berhadapan di lapangan kampung, dengan kubangan lumpur di antara mereka. ' +
      'Di HP ada dua tombol besar, KIRI dan KANAN. Ketuk keduanya bergantian secepat mungkin untuk menarik. Ketukan yang pas dengan aba-aba "TARIK!" dan dentum gendang bernilai lebih besar, jadi tim yang kompak dan berirama bisa mengalahkan tim yang sekadar asal cepat. ' +
      'Tim yang menyeret bendera tengah sampai melewati garis kapurnya memenangkan tarikan. Mainkan best of 1, 3, atau 5.',
    howTo: [
      'Buka halaman ini di layar besar dan minta pemain memindai kode QR. Pilih tim Merah atau Putih di HP.',
      'Pilih best of dan level CPU, lalu tekan Mulai. CPU mengisi tim yang kekurangan orang.',
      'Ketuk KIRI dan KANAN bergantian. Mengetuk tombol yang sama berulang-ulang hanya bernilai sedikit.',
      'Usahakan ketukan jatuh tepat saat tulisan TARIK menyala.',
      'Tim yang lebih dulu memenangkan mayoritas tarikan menjadi juara.',
    ],
    keys: [
      { key: 'Spasi / J', touch: 'Tombol KIRI', action: 'Tarik (kiri)' },
      { key: 'Shift / K', touch: 'Tombol KANAN', action: 'Tarik (kanan)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Irama lebih penting dari kecepatan. Ketukan pas aba-aba bernilai setengah kali lebih besar.',
      'Ajak timmu menghitung bersama mengikuti suara gendang.',
      'Kekuatan tim dinormalisasi, jadi tim dengan anggota lebih sedikit tidak otomatis kalah.',
    ],
    faq: [
      { q: 'Bagaimana memilih tim?', a: 'Setelah bergabung, ketuk Merah atau Putih di HP. Lobi menyeimbangkan tim dan mengisi kekurangan dengan CPU.' },
      { q: 'Apakah tim yang lebih banyak orangnya pasti menang?', a: 'Tidak. Kekuatan tim dihitung agar perbedaan jumlah anggota tidak terlalu menentukan.' },
      { q: 'Berapa pemain maksimal?', a: 'Enam belas orang, delapan di setiap tim.' },
    ],
  },
  {
    slug: 'lomba-17an',
    name: 'Lomba 17-an',
    tagline: 'Balap karung, makan kerupuk, dan kelereng sendok di lapangan kampung',
    description: 'Main Lomba 17-an gratis: game party 3D 2–12 orang. Balap karung, makan kerupuk, dan kelereng sendok di lapangan kampung. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Olahraga', 'Santai'],
    color: '#e11d48',
    color2: '#f8fafc',
    scoreLabel: 'Poin',
    minutes: '4–8 menit per permainan',
    maxPlayers: 12,
    kitKicker: 'Lomba Agustusan 3D · 2–12 pemain · HP jadi stik',
    kitNote: 'Mainkan ketiga lomba berturut-turut atau pilih satu saja. Kursi kosong bisa diisi CPU.',
    kitHelp: 'Balap karung & kerupuk: ketuk tombol di HP tepat waktu. Kelereng: tahan JALAN dan miringkan stik. Keyboard: Spasi = tombol, A/D = miring.',
    intro:
      'Lomba 17-an menghadirkan tiga lomba khas perayaan kemerdekaan di lapangan kampung yang dihias umbul-umbul merah putih, lengkap dengan tenda dan penonton. ' +
      'Balap karung menguji irama: ketuk LOMPAT tepat saat kaki menapak, karena mengetuk saat masih melayang membuatmu tersandung. Makan kerupuk menguji ketepatan: kerupuk berayun di tali, dan gigitan hanya kena saat kerupuk tepat di depan mulut. ' +
      'Kelereng sendok menguji keseimbangan: tahan JALAN untuk maju sambil memiringkan stik melawan arah gelinding kelereng. Setiap lomba memberi poin menurut urutan finis, dan poin terbanyak menjadi juara umum.',
    howTo: [
      'Buka halaman ini di layar besar dan minta pemain memindai kode QR.',
      'Pilih lomba (ketiganya atau satu saja) dan level CPU, lalu tekan Mulai.',
      'Balap karung: ketuk LOMPAT setiap kali mendarat. Terlalu cepat = tersandung.',
      'Makan kerupuk: lihat kerupukmu di layar dan ketuk GIGIT saat kerupuk di tengah. Habiskan 10 gigitan.',
      'Kelereng sendok: tahan JALAN untuk maju dan miringkan stik agar kelereng tetap di sendok. Kelereng jatuh = mundur sedikit.',
    ],
    keys: [
      { key: 'Spasi / J', touch: 'Tombol LOMPAT / GIGIT / JALAN', action: 'Aksi lomba' },
      { key: 'A / D atau ← / →', touch: 'Geser jempol kiri', action: 'Memiringkan sendok (kelereng)' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Di balap karung, irama tetap lebih cepat daripada mengetuk membabi buta.',
      'Kerupuk berayun makin liar saat tinggal sedikit. Tunggu ayunan berikutnya daripada asal menggigit.',
      'Di kelereng sendok, berhenti berjalan sesaat saat kelereng mulai menggelinding ke tepi.',
    ],
    faq: [
      { q: 'Bisa memilih satu lomba saja?', a: 'Bisa. Di lobi pilih Ketiganya, Balap Karung, Makan Kerupuk, atau Kelereng.' },
      { q: 'Bagaimana poinnya dihitung?', a: 'Juara satu sebuah lomba mendapat poin sebanyak jumlah peserta, juara dua satu poin lebih sedikit, dan seterusnya.' },
      { q: 'Berapa pemain maksimal?', a: 'Dua belas orang, dan kursi kosong bisa diisi CPU.' },
    ],
  },
  {
    slug: 'basket-jalanan',
    name: 'Basket Jalanan',
    tagline: 'Streetball 3 lawan 3 di lapangan aspal: oper, rebut, tembak',
    description: 'Main Basket Jalanan gratis: streetball 3D 3 lawan 3 untuk 2–6 orang. Oper, rebut bola, dan tembak dari luar garis untuk 2 angka. HP jadi stik.',
    genre: 'Olahraga',
    tags: ['Multiplayer', 'Olahraga', 'Aksi'],
    color: '#ea580c',
    color2: '#1c1917',
    scoreLabel: 'Angka',
    minutes: '3–8 menit per permainan',
    maxPlayers: 6,
    kitKicker: 'Streetball 3D · 3 lawan 3 · HP jadi stik',
    kitNote: 'Satu ring, setengah lapangan. Tim yang kurang orang diisi CPU.',
    kitHelp: 'HP: geser jempol kiri untuk bergerak, OPER/REBUT dan TEMBAK. Keyboard: WASD · Spasi oper/rebut · Shift tembak. Stik: A oper/rebut · B tembak.',
    intro:
      'Basket Jalanan adalah streetball 3 lawan 3 di lapangan aspal setengah lapangan, dikelilingi pagar kawat, tembok bata bermural, dan penonton dari kampung sebelah. ' +
      'Tim Merah dan Tim Putih berebut satu ring. Tembakan dari dalam garis lengkung bernilai 1 angka, dan dari luar garis bernilai 2. Peluang masuk turun dengan jarak dan dengan seberapa dekat penjagaan lawan. ' +
      'Setelah angka tercipta, bola diberikan ke tim lawan di titik atas lapangan. Tim pertama yang mencapai target menang, atau tim yang unggul saat waktu habis.',
    howTo: [
      'Buka halaman ini di layar besar, minta pemain memindai kode QR, dan pilih tim di HP.',
      'Pilih target angka, lama permainan, dan level CPU, lalu tekan Mulai.',
      'Saat memegang bola: OPER ke rekan setim ke arah stik, atau TEMBAK ke ring.',
      'Saat bertahan: dekati pemegang bola dan tekan REBUT untuk mencoba merebutnya.',
      'Bola pantul yang lepas dari ring bisa direbut siapa saja.',
    ],
    keys: [
      { key: 'WASD / Panah', touch: 'Geser jempol kiri', action: 'Bergerak' },
      { key: 'Spasi / J', touch: 'Tombol OPER / REBUT', action: 'Oper bola atau merebut bola' },
      { key: 'Shift / K', touch: 'Tombol TEMBAK', action: 'Menembak' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Tembakan tanpa penjagaan jauh lebih akurat. Oper ke rekan yang bebas sebelum menembak.',
      'Lay-up di bawah ring hampir selalu masuk. Gerakan menusuk ke ring sering lebih baik daripada tembakan jauh.',
      'Merebut bola lebih mudah saat pemegang bola sudah lama menggiring.',
      'Saat seri ketika waktu habis, angka berikutnya menentukan pemenang.',
    ],
    faq: [
      { q: 'Berapa pemain yang dibutuhkan?', a: 'Dua hingga enam pemain manusia. Kekurangan pemain di setiap tim diisi CPU sampai 3 lawan 3.' },
      { q: 'Berapa nilai setiap tembakan?', a: 'Satu angka dari dalam garis lengkung dan dua angka dari luar garis, seperti aturan basket 3x3.' },
      { q: 'Bagaimana kalau skor seri saat waktu habis?', a: 'Permainan berlanjut dan tim yang mencetak angka berikutnya menang.' },
    ],
  },
  {
    slug: 'pesta-papan',
    name: 'Pesta Papan',
    tagline: 'Lempar dadu, kumpulkan koin, beli bintang, dan menangi mini-game',
    description: 'Main Pesta Papan gratis: game papan 3D 2–8 orang. Lempar dadu, kumpulkan koin dan bintang, lalu adu di mini-game tiap putaran. HP jadi stik.',
    genre: 'Party',
    tags: ['Multiplayer', 'Santai', 'Aksi'],
    color: '#a855f7',
    color2: '#3b0764',
    scoreLabel: 'Bintang',
    minutes: '15–40 menit per permainan',
    maxPlayers: 8,
    kitKicker: 'Papan permainan 3D · 2–8 pemain · HP jadi stik',
    kitNote: 'Setiap akhir putaran ada mini-game acak dari game Party Kit lain. Kursi kosong bisa diisi CPU.',
    kitHelp: 'HP: ketuk LEMPAR DADU saat giliran, lalu ikuti kontrol mini-game di HP. Keyboard: Spasi lempar dadu.',
    intro:
      'Pesta Papan adalah permainan papan raksasa di sebuah taman kota, lengkap dengan air mancur di tengahnya. Setiap pemain menjadi bidak yang melompat di jalur petak batu. ' +
      'Semua pemain melempar dadu bersamaan lalu bergerak sejauh angka dadunya. Petak biru memberi 3 koin, petak merah mengambil 3 koin, dan petak hijau memicu kejadian acak, misalnya menemukan dompet atau naik ojek ke dekat bintang. Lewati bintang dengan 10 koin untuk membelinya. ' +
      'Di akhir setiap putaran semua pemain bertanding di mini-game singkat: bom oper, sumo bakpao, lantai panas, tarik tambang, lomba 17-an, dan lainnya. Juara mini-game mendapat 10 koin. Bintang terbanyak menang, dan bila seri, koin terbanyak.',
    howTo: [
      'Buka halaman ini di layar besar, minta pemain memindai kode QR, dan tambahkan CPU bila perlu.',
      'Pilih jumlah putaran (5, 8, atau 12), lalu tekan Mulai.',
      'Ketuk LEMPAR DADU di HP. Bidakmu bergerak sejauh angka dadu.',
      'Lewati petak bintang dengan minimal 10 koin untuk membeli bintang. Bintang lalu pindah ke petak lain.',
      'Setelah semua mendarat, mainkan mini-game. Peringkat mini-game memberi 10, 6, 4, atau 2 koin.',
    ],
    keys: [
      { key: 'Spasi / J', touch: 'Tombol LEMPAR DADU', action: 'Melempar dadu' },
      { key: 'Sesuai mini-game', touch: 'Kontrol di HP', action: 'Bermain mini-game' },
      { key: 'Esc / P', touch: 'Tombol jeda', action: 'Jeda' },
    ],
    tips: [
      'Koin paling banyak didapat dari mini-game. Juara mini-game hampir pasti bisa membeli bintang berikutnya.',
      'Melewati petak GO memberi 3 koin tambahan.',
      'Petak hijau berisiko. Bertukar koin bisa sangat menguntungkan atau sangat merugikan.',
    ],
    faq: [
      { q: 'Mini-game apa saja yang muncul?', a: 'Diambil acak dari game Party Kit lain, seperti Bom Oper, Arena Sumo Bakpao, Lantai Panas, Tarik Tambang, Lomba 17-an, Tank Labirin, Kuis Cepat, dan Basket Jalanan untuk 6 pemain atau kurang.' },
      { q: 'Berapa lama satu permainan?', a: 'Sekitar 15 menit untuk 5 putaran hingga 40 menit untuk 12 putaran, tergantung jumlah pemain.' },
      { q: 'Siapa pemenangnya?', a: 'Pemain dengan bintang terbanyak. Bila jumlah bintang sama, koin terbanyak yang menang.' },
    ],
  },
];

export const KIT_GAMES: Game[] = raw.map((g) => ({ ...base, ...g }));
