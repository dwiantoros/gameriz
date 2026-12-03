// Interactive calculators at /kalkulator (Indonesian edition only). One entry per page in src/pages/kalkulator/.
// The hub, the sitemap, llms.txt, OG images, and the "Kalkulator" boxes on related articles all read this list, so a new
// calculator only needs an entry here plus its page.
import type { Post, SiteData } from './data';

export const CALC_BASE = '/kalkulator';

export interface Calculator {
  slug: string;
  /** Short name for cards, the breadcrumb, and the OG image kicker. */
  name: string;
  /** H1: the page's promise in plain words, main keyword first. */
  title: string;
  /** <title> without the site name: main keyword first, at most 60 characters. */
  metaTitle: string;
  /** Meta description: 120–160 characters, ends with a reason to click. */
  description: string;
  /** One line for the hub card. */
  blurb: string;
  group: 'Mobile Legends' | 'Gacha' | 'Keuangan';
  published: string;
  /** Last time the rules or numbers behind the calculator were checked (YYYY-MM-DD). */
  updated: string;
  /** What the page is about, for schema.org `about`. */
  about: string[];
  /** Articles to link from the calculator, and articles that link back to it. */
  related: { topics?: string[]; categories?: string[]; match: RegExp };
  sources: { label: string; url: string }[];
  faq: { q: string; a: string }[];
}

export const CALCULATORS: Calculator[] = [
  {
    slug: 'win-rate-ml',
    name: 'Win Rate ML',
    title: 'Kalkulator WR ML: Hitung Berapa Match Lagi untuk Naik Win Rate',
    metaTitle: 'Kalkulator WR ML: Hitung Win Rate Mobile Legends',
    description: 'Kalkulator WR ML gratis: hitung berapa win streak untuk mencapai target win rate Mobile Legends, berapa kali boleh kalah, plus rumus dan contohnya.',
    blurb: 'Berapa win streak yang dibutuhkan untuk mencapai target WR hero atau akunmu.',
    group: 'Mobile Legends',
    published: '2026-12-03',
    updated: '2026-12-03',
    about: ['Mobile Legends: Bang Bang', 'Win rate'],
    related: { topics: ['mobile-legends'], match: /mobile legends|mlbb|win ?rate|\bwr ml\b|mythic/i },
    sources: [{ label: 'Mobile Legends: Bang Bang, situs resmi Moonton', url: 'https://m.mobilelegends.com/' }],
    faq: [
      {
        q: 'Bagaimana cara menghitung win rate ML?',
        a: 'Win rate = jumlah menang ÷ total match × 100%. Contoh: 312 menang dari 520 match = 60%. Total match dan WR ada di Profil → Statistik (Battlefield) di dalam game.',
      },
      {
        q: 'Berapa match untuk menaikkan WR ML 1%?',
        a: 'Tergantung total match. Semakin banyak match, semakin banyak kemenangan yang dibutuhkan. Akun 500 match dengan WR 50% butuh 11 kemenangan beruntun untuk naik ke 51%, sedangkan akun 2.000 match butuh 41 kemenangan beruntun.',
      },
      {
        q: 'Kenapa hasilnya berbeda satu-dua match dengan di game?',
        a: 'Mobile Legends membulatkan WR di layar (misalnya 59,96% tampil 60%). Kalkulator menghitung jumlah menang dari WR yang kamu masukkan, jadi masukkan WR dengan 2 angka desimal agar hasilnya paling tepat.',
      },
      {
        q: 'Apakah WR hero dan WR akun dihitung dengan cara yang sama?',
        a: 'Ya. Rumusnya sama, yang berbeda hanya angka yang dimasukkan. Untuk WR hero, buka Profil → Favorit → pilih hero, lalu masukkan total match dan WR hero tersebut.',
      },
      {
        q: 'Apakah match AI, Brawl, atau Custom ikut dihitung?',
        a: 'Tergantung statistik yang kamu buka. Statistik Ranked hanya menghitung match Ranked. Pastikan total match dan WR yang dimasukkan berasal dari mode yang sama.',
      },
      {
        q: 'Apakah WR bisa turun walaupun menang?',
        a: 'Tidak. Setiap kemenangan selalu menaikkan WR selama WR-mu di bawah 100%. WR hanya turun saat kalah, dan turunnya lebih besar bila total match masih sedikit.',
      },
    ],
  },
  {
    slug: 'harga-akun-ml',
    name: 'Harga Akun ML',
    title: 'Kalkulator Harga Akun ML: Cek Estimasi Nilai Akun Mobile Legends',
    metaTitle: 'Kalkulator Harga Akun ML: Cek Estimasi Harga Akun',
    description: 'Cek harga akun ML dari jumlah skin Legend, Collector, Epic, hero, dan rank tertinggi. Kalkulator gratis dengan rincian nilai diamond akunmu.',
    blurb: 'Estimasi harga pasar akun dari skin, hero, dan rank tertinggi.',
    group: 'Mobile Legends',
    published: '2026-12-03',
    updated: '2026-12-03',
    about: ['Mobile Legends: Bang Bang', 'Akun game'],
    related: { topics: ['mobile-legends'], match: /mobile legends|mlbb|akun ml|skin ml/i },
    sources: [{ label: 'Mobile Legends: Bang Bang, situs resmi Moonton', url: 'https://m.mobilelegends.com/' }],
    faq: [
      {
        q: 'Bagaimana cara cek harga akun ML?',
        a: 'Hitung jumlah skin per tier di menu Profil → Koleksi, jumlah hero, dan rank tertinggi yang pernah dicapai. Masukkan ke kalkulator di atas untuk mendapat kisaran harga dan nilai diamond akunmu.',
      },
      {
        q: 'Seberapa akurat estimasi harga akun ML ini?',
        a: 'Ini perkiraan kasar dari nilai diamond skin dan kebiasaan pasar akun bekas, yang umumnya menjual akun di kisaran sebagian kecil dari total belanja diamond. Harga akhir tetap ditentukan penjual dan pembeli.',
      },
      {
        q: 'Apakah jual beli akun Mobile Legends diperbolehkan?',
        a: 'Ketentuan layanan Moonton melarang jual beli akun, dan akun yang dijual berisiko diambil kembali oleh pemilik lama. Kalkulator ini hanya untuk mengetahui nilai akunmu, bukan ajakan untuk menjual.',
      },
      {
        q: 'Skin apa yang paling menaikkan harga akun?',
        a: 'Skin Legend, Collector, dan skin kolaborasi terbatas (misalnya KOF atau Transformers) karena tidak bisa dibeli lagi kapan saja. Rank Mythical Immortal dan data akun yang lengkap juga menaikkan kepercayaan pembeli.',
      },
      {
        q: 'Berapa harga akun ML dengan skin Legend?',
        a: 'Satu skin Legend setara sekitar 8.000 diamond biaya event, atau Rp2 juta dengan harga Rp250 per diamond. Di pasar akun bekas, nilai itu biasanya hanya kembali 12–25%, sehingga satu skin Legend menambah harga akun sekitar Rp240 ribu sampai Rp500 ribu.',
      },
    ],
  },
  {
    slug: 'pph-21',
    name: 'Pajak PPh 21',
    title: 'Kalkulator PPh 21 2026: Hitung Potongan Pajak Gaji dengan Tarif TER',
    metaTitle: 'Kalkulator PPh 21 2026: Hitung Pajak Gaji (TER)',
    description: 'Kalkulator PPh 21 2026 dengan tarif TER: hitung potongan pajak gaji bulanan, PPh 21 Desember, THR, dan gaji bersih. Lengkap dengan tabel TER A, B, C.',
    blurb: 'Potongan pajak gaji bulanan (TER), setahun, dan gaji bersih.',
    group: 'Keuangan',
    published: '2026-12-03',
    updated: '2026-12-03',
    about: ['Pajak Penghasilan Pasal 21', 'Tarif efektif rata-rata (TER)'],
    related: { categories: ['finansial'], match: /pajak|\bpph\b|\bgaji\b|\bthr\b|bpjs|npwp|coretax|spt tahunan/i },
    sources: [
      { label: 'Direktorat Jenderal Pajak (DJP)', url: 'https://www.pajak.go.id/' },
      { label: 'DDTCNews: Ketentuan tarif PPh Pasal 21 pasca-TER', url: 'https://news.ddtc.co.id/literasi/kelas-pajak/1808635/ketentuan-tarif-pph-pasal-21-pasca-tarif-efektif-rata-rata-ter' },
      { label: 'OnlinePajak: Tarif TER PPh 21', url: 'https://www.online-pajak.com/tentang-pph21/tarif-ter-pph-21/' },
      { label: 'BPJS Ketenagakerjaan', url: 'https://www.bpjsketenagakerjaan.go.id/' },
    ],
    faq: [
      {
        q: 'Bagaimana cara menghitung PPh 21 dengan TER?',
        a: 'Untuk Januari–November, kalikan penghasilan bruto sebulan dengan tarif TER sesuai kategori status PTKP. Contoh: bruto Rp10.454.000 untuk TK/0 (kategori A) kena tarif 2,5%, jadi PPh 21 sebulan Rp261.350.',
      },
      {
        q: 'Apa itu TER PPh 21?',
        a: 'TER (tarif efektif rata-rata) adalah tarif dari PP 58/2023 yang dipakai pemberi kerja untuk memotong PPh 21 pegawai tetap setiap bulan Januari–November. Tarifnya dikalikan langsung ke penghasilan bruto sebulan, tanpa dikurangi PTKP.',
      },
      {
        q: 'Kenapa potongan pajak bulan Desember berbeda?',
        a: 'Di bulan Desember (atau bulan terakhir bekerja) pajak dihitung ulang setahun dengan tarif Pasal 17. Selisih antara pajak setahun dan total potongan Januari–November menjadi potongan Desember, bisa lebih besar, lebih kecil, atau dikembalikan.',
      },
      {
        q: 'Kategori TER A, B, dan C untuk status apa saja?',
        a: 'Kategori A: TK/0, TK/1, dan K/0. Kategori B: TK/2, TK/3, K/1, dan K/2. Kategori C: K/3.',
      },
      {
        q: 'Gaji berapa yang tidak kena PPh 21?',
        a: 'Dengan TER, penghasilan bruto sebulan sampai Rp5,4 juta (kategori A), Rp6,2 juta (kategori B), atau Rp6,6 juta (kategori C) kena tarif 0%. Penghasilan setahun di bawah PTKP juga tidak terutang pajak saat dihitung ulang di Desember.',
      },
      {
        q: 'Apakah THR dan bonus kena PPh 21?',
        a: 'Ya. THR atau bonus dijumlahkan dengan gaji di bulan dibayarkan, lalu dikalikan tarif TER, sehingga potongan bulan itu lebih besar. Kelebihannya diperhitungkan lagi di bulan Desember.',
      },
    ],
  },
  {
    slug: 'magic-wheel-ml',
    name: 'Magic Wheel ML',
    title: 'Kalkulator Magic Wheel ML: Berapa Diamond untuk Skin Legend?',
    metaTitle: 'Kalkulator Magic Wheel ML: Diamond untuk Skin Legend',
    description: 'Hitung berapa diamond dan rupiah yang dibutuhkan untuk 200 Magic Core di Magic Wheel Mobile Legends, termasuk Magic Core dan Magic Potion yang kamu punya.',
    blurb: 'Sisa diamond dan rupiah sampai skin Legend dari Magic Wheel.',
    group: 'Mobile Legends',
    published: '2026-12-03',
    updated: '2026-12-03',
    about: ['Mobile Legends: Bang Bang', 'Magic Wheel'],
    related: { topics: ['mobile-legends'], match: /magic wheel|magic core|skin legend/i },
    sources: [{ label: 'Mobile Legends: Bang Bang, situs resmi Moonton', url: 'https://m.mobilelegends.com/' }],
    faq: [
      {
        q: 'Berapa diamond untuk skin Legend di Magic Wheel?',
        a: 'Paling banyak 10.800 diamond dari nol: 200 draw yang dibeli dalam 40 paket draw 5x seharga 270 diamond. Biaya bisa lebih rendah bila kamu sudah punya Magic Core atau Magic Potion.',
      },
      {
        q: 'Berapa Magic Core untuk skin Legend?',
        a: 'Skin Legend di Magic Wheel ditukar dengan 200 Magic Core. Setiap draw memberi minimal 1 Magic Core, jadi paling banyak dibutuhkan 200 draw dari nol.',
      },
      {
        q: 'Lebih hemat draw 1x atau 5x?',
        a: 'Draw 5x (270 diamond) lebih hemat daripada lima kali draw 1x (5 × 60 = 300 diamond). Kalkulator memakai paket 5x sebanyak mungkin, lalu sisanya draw 1x.',
      },
      {
        q: 'Apakah Magic Core hangus saat skin Legend berganti?',
        a: 'Magic Core tetap tersimpan dan bisa dipakai di periode Magic Wheel berikutnya, jadi kamu bisa menabung core sambil menunggu skin Legend incaran.',
      },
      {
        q: 'Apakah harga draw bisa berubah?',
        a: 'Bisa. Moonton kadang memberi diskon draw pertama atau event khusus. Ubah harga draw di bagian Pengaturan harga bila di game berbeda.',
      },
    ],
  },
  {
    slug: 'pity-gacha',
    name: 'Pity Gacha',
    title: 'Kalkulator Pity Genshin, Honkai Star Rail, dan ZZZ: Peluang Dapat Bintang 5',
    metaTitle: 'Kalkulator Pity Genshin, HSR, ZZZ: Peluang Bintang 5',
    description: 'Kalkulator pity Genshin Impact, Honkai Star Rail, dan ZZZ: hitung peluang dapat karakter rate-up dari pity, guaranteed, dan Primogem atau Stellar Jade.',
    blurb: 'Peluang dapat karakter rate-up dari pity dan Primogem/Jade yang ada.',
    group: 'Gacha',
    published: '2026-12-03',
    updated: '2026-12-03',
    about: ['Genshin Impact', 'Honkai: Star Rail', 'Zenless Zone Zero', 'Gacha'],
    related: { topics: ['genshin-impact'], match: /genshin|honkai|star rail|\bhsr\b|zenless|\bzzz\b|gacha|primogem|stellar jade/i },
    sources: [
      { label: 'Genshin Impact, situs resmi HoYoverse', url: 'https://genshin.hoyoverse.com/' },
      { label: 'Honkai: Star Rail, situs resmi HoYoverse', url: 'https://hsr.hoyoverse.com/' },
      { label: 'Zenless Zone Zero, situs resmi HoYoverse', url: 'https://zenless.hoyoverse.com/' },
    ],
    faq: [
      {
        q: 'Berapa pity Genshin untuk dapat bintang 5?',
        a: 'Hard pity banner karakter Genshin ada di pull ke-90, tetapi karena soft pity mulai sekitar pull ke-74, rata-rata bintang 5 keluar di sekitar pull ke-62. Untuk karakter rate-up tanpa guaranteed, kasus terburuk 180 pull.',
      },
      {
        q: 'Apa itu soft pity dan hard pity?',
        a: 'Hard pity adalah jaminan bintang 5 di pull ke-90 pada banner karakter. Soft pity adalah titik (sekitar pull ke-74) ketika peluang bintang 5 naik tajam di setiap pull, sehingga kebanyakan pemain mendapat bintang 5 sebelum pull ke-90.',
      },
      {
        q: 'Apa itu guaranteed atau 50:50?',
        a: 'Bintang 5 pertama punya peluang 50% menjadi karakter rate-up. Jika kalah (dapat karakter standar), bintang 5 berikutnya dijamin karakter rate-up. Status ini disebut guaranteed.',
      },
      {
        q: 'Berapa Primogem untuk satu pull?',
        a: '160 Primogem untuk satu Intertwined Fate. Di Honkai: Star Rail 160 Stellar Jade untuk satu Special Pass, dan di Zenless Zone Zero 160 Polychrome untuk satu Encrypted Master Tape.',
      },
      {
        q: 'Apakah pity terbawa ke banner berikutnya?',
        a: 'Ya. Pity dan status guaranteed di banner karakter terbatas terbawa ke banner karakter terbatas berikutnya, tetapi tidak berpindah ke banner senjata atau banner standar.',
      },
    ],
  },
];

export const calcUrl = (c: Calculator) => `${CALC_BASE}/${c.slug}`;
export const calcOgPath = (c: Calculator | null) => (c ? `/og/calc-${c.slug}.png` : '/og/kalkulator.png');
export const getCalculator = (slug: string) => {
  const c = CALCULATORS.find((x) => x.slug === slug);
  if (!c) throw new Error(`Unknown calculator: ${slug}`);
  return c;
};


/** Articles to link from a calculator page: same topic/category or a title on the subject, newest first. */
export function calcArticles(d: SiteData, c: Calculator, limit = 6): Post[] {
  const scored = d.posts
    .filter((p) => !p.noindex)
    .map((p) => ({
      p,
      score: (p.topic && c.related.topics?.includes(p.topic.slug) ? 2 : 0) + (c.related.match.test(p.title) ? 3 : 0) +
        (c.related.categories?.includes(p.category.key) ? 1 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.p.publishedAt < b.p.publishedAt ? 1 : -1));
  return scored.slice(0, limit).map((x) => x.p);
}

/** Calculators to promote on an article (Indonesian edition only). */
export function calculatorsForPost(post: Post): Calculator[] {
  if (post.lang !== 'id') return [];
  // Same subchannel or a title on the subject. Channel-wide matches would put the tax calculator on every finance article.
  return CALCULATORS.filter((c) => (post.topic && c.related.topics?.includes(post.topic.slug)) || c.related.match.test(post.title));
}

/** Calculators to promote on a subchannel hub or channel page, by its stable (Indonesian) slug. */
export function calculatorsFor(where: { topic?: string; category?: string }): Calculator[] {
  return CALCULATORS.filter(
    (c) => (where.topic && c.related.topics?.includes(where.topic)) || (where.category && c.related.categories?.includes(where.category)),
  );
}

/** Accent per group: fills, borders, and kickers (all ≥ 4.5:1 on white). */
export const GROUP_ACCENT: Record<Calculator['group'], string> = {
  'Mobile Legends': '#2563eb',
  Gacha: '#be185d',
  Keuangan: '#b45309',
};

/** Inner markup of a 24×24 stroke icon per calculator (drawn with currentColor). */
export const CALC_ICONS: Record<string, string> = {
  'win-rate-ml': '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/><path d="M3 21h18"/>',
  'harga-akun-ml': '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  'pph-21': '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  'magic-wheel-ml': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3v6.8M12 14.2V21M3 12h6.8M14.2 12H21M5.6 5.6l4.8 4.8M13.6 13.6l4.8 4.8M18.4 5.6l-4.8 4.8M10.4 13.6l-4.8 4.8"/>',
  'pity-gacha': '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.5-4.2 6.1-.7z"/>',
  hub: '<rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M8 6.5h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01M16 18h.01"/>',
};
