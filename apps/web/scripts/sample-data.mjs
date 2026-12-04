// Sample content for local development only (used when D1 credentials are not set).
// Every article is marked as an example so it is never mistaken for real reporting.

const categories = [
  { id: 1, name: 'Berita', slug: 'berita', description: 'Isu nasional, kebijakan, dan peristiwa di Indonesia.', disclaimer: '', schema_type: 'NewsArticle', sort_order: 1, active: 1, meta_title: '', meta_description: '' },
  { id: 2, name: 'Gaming', slug: 'gaming', description: 'Rilis game, tips, event esports, dan kode redeem.', disclaimer: '', schema_type: 'Article', sort_order: 2, active: 1, meta_title: '', meta_description: '' },
  { id: 3, name: 'Teknologi', slug: 'teknologi', description: 'Review HP, tips aplikasi, dan AI.', disclaimer: '', schema_type: 'Article', sort_order: 3, active: 1, meta_title: '', meta_description: '' },
  { id: 4, name: 'Kebutuhan Publik', slug: 'kebutuhan-publik', description: 'Panduan mengurus KTP, SIM, BPJS, jadwal, dan bansos.', disclaimer: 'Informasi layanan publik dapat berubah. Selalu cek kanal resmi instansi terkait sebelum mengurus dokumen.', schema_type: 'Article', sort_order: 4, active: 1, meta_title: '', meta_description: '' },
  { id: 5, name: 'Finansial', slug: 'finansial', description: 'Pinjol legal, investasi dasar, pajak, dan harga emas.', disclaimer: 'Artikel ini bersifat informasi umum, bukan nasihat keuangan atau investasi. Pastikan layanan keuangan terdaftar dan diawasi OJK sebelum digunakan.', schema_type: 'Article', sort_order: 5, active: 1, meta_title: '', meta_description: '' },
];

// English channel names and URLs, as seeded by migration 0005_english.sql.
const EN = {
  berita: ['News', 'news', 'National issues, policy, and events in Indonesia.'],
  gaming: ['Gaming', 'gaming', 'Game releases, tips, esports events, and redeem codes.'],
  teknologi: ['Tech', 'tech', 'Phone reviews, app tips, and AI.'],
  'kebutuhan-publik': ['Public Services', 'public-services', 'Guides to ID cards, driving licences, BPJS, schedules, and social aid in Indonesia.'],
  finansial: ['Finance', 'finance', 'Licensed lending apps, investing basics, tax, and gold prices.'],
};
for (const c of categories) {
  const [name_en, slug_en, description_en] = EN[c.slug];
  Object.assign(c, { name_en, slug_en, description_en, disclaimer_en: '', meta_title_en: '', meta_description_en: '' });
}

const users = [
  { id: 1, name: 'Redaksi Contoh', slug: 'redaksi-contoh', role: 'admin', bio: 'Akun contoh untuk pengembangan lokal.', expertise: 'Editor umum', avatar_url: '', social_json: '{}' },
  { id: 2, name: 'Penulis Contoh', slug: 'penulis-contoh', role: 'writer', bio: 'Penulis contoh yang meliput teknologi dan layanan publik.', expertise: 'Teknologi, layanan publik', avatar_url: '', social_json: '{}' },
];

const titles = [
  [4, 'Contoh: Cara Membuat SIM Online Langkah demi Langkah'],
  [4, 'Contoh: Syarat Perpanjang KTP Elektronik yang Rusak'],
  [4, 'Contoh: Cara Cek Status Kepesertaan BPJS Kesehatan'],
  [3, 'Contoh: Tips Menghemat Baterai HP Android'],
  [3, 'Contoh: Perbandingan Aplikasi Catatan untuk Pelajar'],
  [3, 'Contoh: Cara Menggunakan Asisten AI dengan Aman'],
  [2, 'Contoh: Panduan Pemula Bermain Game Strategi di HP'],
  [2, 'Contoh: Jadwal Turnamen Esports Kampus Bulan Ini'],
  [5, 'Contoh: Cara Mengecek Pinjol Legal di Situs OJK'],
  [5, 'Contoh: Memahami Dasar Reksa Dana untuk Pemula'],
  [1, 'Contoh: Ringkasan Kebijakan Baru tentang Transportasi Umum'],
  [1, 'Contoh: Apa yang Perlu Diketahui tentang Libur Nasional Tahun Depan'],
  [2, 'Contoh: Daftar Game Indie Lokal yang Rilis Bulan Ini'],
  [2, 'Contoh: Kode Redeem Game Mobile yang Masih Aktif Pekan Ini'],
  [2, 'Contoh: Tips Setting Grafik agar Game Lancar di HP Kentang'],
  [3, 'Contoh: Review HP Kelas Menengah untuk Pelajar'],
  [3, 'Contoh: Cara Mengamankan Akun Media Sosial dengan 2FA'],
  [4, 'Contoh: Jadwal dan Syarat Pembuatan Paspor Terbaru'],
  [4, 'Contoh: Cara Daftar Antrean Online di Puskesmas'],
  [5, 'Contoh: Cara Menghitung Pajak Penghasilan Karyawan'],
  [5, 'Contoh: Perbedaan Tabungan Emas dan Emas Batangan'],
  [5, 'Contoh: Tips Menyusun Anggaran Bulanan untuk Pemula'],
  [1, 'Contoh: Rangkuman Hasil Rapat Kebijakan Pendidikan'],
  [1, 'Contoh: Penjelasan Aturan Baru Kendaraan Listrik'],
  [1, 'Contoh: Fakta Penting Seputar Musim Hujan Tahun Ini'],
];

const body = (title) => `
<p>Ini adalah artikel contoh untuk pengembangan lokal: <strong>${title.replace('Contoh: ', '')}</strong>. Isi asli ditulis oleh redaksi di CMS.</p>
<p>Paragraf kedua menjelaskan konteks. Artikel orisinal yang lengkap, dengan sumber resmi dan tanggal diperbarui, adalah syarat utama agar situs layak untuk AdSense dan Google Discover.</p>
<h2>Langkah-langkah</h2>
<ol><li>Siapkan dokumen yang dibutuhkan.</li><li>Buka kanal resmi instansi.</li><li>Ikuti petunjuk dan simpan bukti.</li></ol>
<p>Paragraf ketiga. Slot iklan "dalam artikel" disisipkan otomatis setelah paragraf ke-N sesuai pengaturan di CMS, bukan ditulis manual di isi artikel.</p>
<h2>Tabel ringkas</h2>
<table><thead><tr><th>Item</th><th>Keterangan</th></tr></thead><tbody><tr><td>Waktu</td><td>± 15 menit</td></tr><tr><td>Biaya</td><td>Sesuai tarif resmi</td></tr></tbody></table>
<blockquote><p>Kutipan contoh dari narasumber resmi.</p></blockquote>
<p>Paragraf penutup dengan <a href="/kebutuhan-publik">tautan internal ke kanal lain</a>.</p>`;

// Subchannel hubs under Gaming (/gaming/mobile-legends). Minecraft has no articles yet, to preview an empty (noindex) hub.
const topics = [
  {
    id: 1, category_id: 2, name: 'Mobile Legends', slug: 'mobile-legends', sort_order: 1, active: 1,
    intro: 'Contoh intro hub: panduan Mobile Legends dari pemain yang memainkannya tiap hari, dari sistem rank sampai pilihan emblem.\n\nParagraf kedua menjelaskan cara redaksi menguji tiap panduan dan kapan panduan diperbarui setelah patch.',
    featured_post_ids: '[15]', meta_title: '', meta_description: '',
    name_en: '', slug_en: '', intro_en: 'Sample hub intro: Mobile Legends guides from players who play it every day.', meta_title_en: '', meta_description_en: '',
    updated_at: new Date().toISOString(),
  },
  {
    id: 2, category_id: 2, name: 'Free Fire', slug: 'free-fire', sort_order: 2, active: 1, intro: '', featured_post_ids: '[]', meta_title: '',
    meta_description: '', name_en: '', slug_en: '', intro_en: '', meta_title_en: '', meta_description_en: '', updated_at: new Date().toISOString(),
  },
  {
    id: 3, category_id: 2, name: 'Minecraft', slug: 'minecraft', sort_order: 3, active: 1, intro: '', featured_post_ids: '[]', meta_title: '',
    meta_description: '', name_en: '', slug_en: '', intro_en: '', meta_title_en: '', meta_description_en: '', updated_at: new Date().toISOString(),
  },
];
/** post id -> topic id */
const SAMPLE_TOPIC_OF_POST = { 7: 1, 15: 1, 14: 2 };

export function sampleData(mediaBase) {
  const now = Date.now();
  const posts = titles.map(([cat, title], i) => {
    const slug = title.toLowerCase().replace(/^contoh: /, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const published = new Date(now - (i + 1) * 9 * 3600 * 1000).toISOString();
    return {
      id: i + 1,
      title,
      slug,
      excerpt: `Ringkasan contoh untuk "${title.replace('Contoh: ', '')}".`,
      content_html: body(title),
      status: 'published',
      author_id: i % 2 ? 2 : 1,
      category_id: cat,
      topic_id: SAMPLE_TOPIC_OF_POST[i + 1] ?? null,
      featured_media_id: null,
      featured_alt: '',
      featured_credit: '',
      published_at: published,
      updated_at: i % 3 === 0 ? new Date(now - i * 3600 * 1000).toISOString() : published,
      meta_title: '',
      meta_description: '',
      og_media_id: null,
      canonical_url: '',
      noindex: 0,
      disable_ads: 0,
      sponsored: 0,
      sponsor_name: '',
      sources: cat === 4 || cat === 5 ? 'Situs resmi instansi | https://www.indonesia.go.id' : '',
      key_points: i % 2 === 0
        ? 'Ini contoh poin penting pertama yang menjawab pertanyaan pembaca secara langsung.\nPoin kedua merangkum syarat atau angka kunci dari artikel.\nPoin ketiga menyebut sumber resmi yang bisa dicek pembaca.'
        : '',
    };
  });
  const tags = [
    { id: 1, name: 'panduan', slug: 'panduan' },
    { id: 2, name: 'android', slug: 'android' },
    { id: 3, name: 'ojk', slug: 'ojk' },
  ];
  const post_tags = [
    { post_id: 1, tag_id: 1 }, { post_id: 2, tag_id: 1 }, { post_id: 3, tag_id: 1 },
    { post_id: 4, tag_id: 2 }, { post_id: 9, tag_id: 3 },
  ];
  const pageDefs = [
    ['Tentang', 'tentang'], ['Redaksi', 'redaksi'], ['Kontak', 'kontak'], ['Kebijakan Privasi', 'kebijakan-privasi'],
    ['Disclaimer', 'disclaimer'], ['Pedoman Media Siber', 'pedoman-media-siber'], ['Kebijakan Koreksi', 'kebijakan-koreksi'],
  ];
  const pagesEn = { tentang: ['About', 'about'], redaksi: ['Editorial team', 'editorial-team'], kontak: ['Contact', 'contact'] };
  const pages = pageDefs.map(([title, slug], i) => ({
    id: i + 1, title, slug, content_html: `<p>Isi halaman ${title} ditulis di CMS.</p>`, meta_description: `${title} Gameriz.`,
    in_footer: 1, sort_order: i, updated_at: new Date(now).toISOString(),
    title_en: pagesEn[slug]?.[0] ?? '', slug_en: pagesEn[slug]?.[1] ?? '', published_en: pagesEn[slug] ? 1 : 0,
    content_html_en: pagesEn[slug] ? `<p>The ${pagesEn[slug][0]} page is written in the CMS.</p>` : '', meta_description_en: '',
  }));
  // Every third sample article also has an English version (/en).
  const post_translations = posts.filter((_, i) => i % 3 === 0).map((p) => {
    const en = `Example: English version of article #${p.id}`;
    return {
      post_id: p.id, lang: 'en', enabled: 1, title: en, slug: `example-english-article-${p.id}`,
      excerpt: `Sample English summary of article #${p.id}.`, key_points: '', meta_title: '', meta_description: '', featured_alt: '',
      content_html: `<p>This is a sample English translation used for local development. Real translations are written or AI-translated in the CMS.</p><h2>Steps</h2><ol><li>Prepare the documents.</li><li>Open the official channel.</li></ol><p>Closing paragraph with a <a href="/en/public-services">link to another section</a>.</p>`,
      updated_at: null,
    };
  });
  const settings = [
    { key: 'home', value: JSON.stringify({ hero_post_id: 1, pick_post_ids: [4, 9, 7, 2], popular_post_ids: [1, 4, 9, 3, 5], featured_category_ids: [] }) },
    { key: 'link_page', value: JSON.stringify({ title: 'Link hari ini', intro: 'Artikel terbaru dari Gameriz.', items: [{ label: 'Panduan layanan publik', url: '/kebutuhan-publik' }], latest_count: 8 }) },
  ];
  // Same as the revenue preset in the CMS. SAMPLE_ADS=1 turns them on with a dummy publisher id, to preview placement.
  const on = process.env.SAMPLE_ADS === '1' ? 1 : 0;
  const unit = (n) => (on ? String(1000000000 + n) : '');
  const ad_slots = [
    { id: 1, name: 'Dalam artikel', position: 'in_article', kind: 'in-article', ad_slot: unit(1), layout_key: '', min_height: 280, paragraph: 2, repeat_every: 5, max_count: 3, pages: '["article"]', devices: 'all', min_words: 0, enabled: on },
    { id: 2, name: 'Sidebar sticky', position: 'sidebar', kind: 'half-page', ad_slot: unit(2), layout_key: '', min_height: 600, paragraph: 2, repeat_every: 0, max_count: 1, pages: '["home","article","category"]', devices: 'desktop', min_words: 0, enabled: on },
    { id: 3, name: 'Akhir artikel', position: 'article_end', kind: 'display', ad_slot: unit(3), layout_key: '', min_height: 280, paragraph: 2, repeat_every: 0, max_count: 1, pages: '["article"]', devices: 'all', min_words: 0, enabled: on },
    { id: 4, name: 'Multiplex', position: 'after_related', kind: 'multiplex', ad_slot: unit(4), layout_key: '', min_height: 400, paragraph: 2, repeat_every: 0, max_count: 1, pages: '["article"]', devices: 'all', min_words: 0, enabled: on },
    { id: 5, name: 'In-feed', position: 'list', kind: 'in-feed', ad_slot: unit(5), layout_key: '', min_height: 120, paragraph: 2, repeat_every: 4, max_count: 3, pages: '["home","category"]', devices: 'all', min_words: 0, enabled: on },
    { id: 6, name: 'Leaderboard', position: 'header', kind: 'leaderboard', ad_slot: unit(6), layout_key: '', min_height: 90, paragraph: 2, repeat_every: 0, max_count: 1, pages: '["home","category"]', devices: 'desktop', min_words: 0, enabled: on },
  ];
  if (on) settings.push({ key: 'adsense', value: JSON.stringify({ publisher_id: 'ca-pub-0000000000000000', auto_ads: false, kill_switch: false }) });
  return {
    generatedAt: new Date(now).toISOString(),
    mediaBase,
    source: 'sample',
    posts, categories, topics, users, media: [], tags, post_tags, pages, post_translations,
    menus: [{ location: 'header', items_json: '[]' }, { location: 'footer', items_json: '[]' }],
    settings, ad_slots, redirects: [],
  };
}
