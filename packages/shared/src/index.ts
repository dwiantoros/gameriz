// Shared types and helpers used by the API, the admin panel, and the public site.

export type Role = 'admin' | 'editor' | 'writer';
export type PostStatus = 'draft' | 'review' | 'scheduled' | 'published';
export type AdPosition = 'header' | 'in_article' | 'article_end' | 'after_related' | 'sidebar' | 'list';
export type AdKind = 'display' | 'in-article' | 'in-feed' | 'multiplex' | 'half-page' | 'leaderboard';
export type AdPage = 'home' | 'article' | 'category';
export type AdDevice = 'all' | 'mobile' | 'desktop';
/** adsense = unit Google AdSense; direct = iklan langsung dari klien (gambar + URL), menggantikan AdSense di posisi itu. */
export type AdSource = 'adsense' | 'direct';

// ---------------------------------------------------------------------------
// Languages. Indonesian is the main edition at the site root; English lives under /en.

export type Lang = 'id' | 'en';
export const LANGS: Lang[] = ['id', 'en'];
export const LANG_PREFIX: Record<Lang, string> = { id: '', en: '/en' };
export const LANG_LABELS: Record<Lang, string> = { id: 'Bahasa Indonesia', en: 'English' };
/** BCP 47 tag for Intl, html lang and schema.org inLanguage. */
export const LANG_TAG: Record<Lang, string> = { id: 'id-ID', en: 'en-US' };
export const OG_LOCALE: Record<Lang, string> = { id: 'id_ID', en: 'en_US' };

/** Language of a site path: "/en" and "/en/..." are English, everything else Indonesian. */
export function langOfPath(path: string): Lang {
  return path === '/en' || path.startsWith('/en/') ? 'en' : 'id';
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  editor: 'Editor',
  writer: 'Penulis',
};

export const STATUS_LABELS: Record<PostStatus, string> = {
  draft: 'Draf',
  review: 'Review',
  scheduled: 'Terjadwal',
  published: 'Terbit',
};

export const AD_POSITION_LABELS: Record<AdPosition, string> = {
  header: 'Bawah header',
  in_article: 'Dalam artikel (setelah paragraf ke-N, bisa diulang)',
  article_end: 'Akhir artikel (setelah tombol bagikan)',
  after_related: 'Setelah "Baca juga"',
  sidebar: 'Sidebar sticky (desktop)',
  list: 'Antar-daftar artikel (beranda/kategori, bisa diulang)',
};

export const AD_KIND_LABELS: Record<AdKind, string> = {
  display: 'Display responsif',
  'in-article': 'In-article (native)',
  'in-feed': 'In-feed (native, butuh layout key)',
  multiplex: 'Multiplex (grid rekomendasi)',
  'half-page': 'Half-page 300×600',
  leaderboard: 'Leaderboard horizontal',
};

/**
 * Revenue guidance per position, shown in the CMS. Based on common AdSense/industry practice:
 * viewability (how long a unit is on screen) drives CPM, and units next to the content the reader
 * is reading outperform units in headers or footers.
 */
export const AD_POSITION_VALUE: Record<AdPosition, { value: 'tinggi' | 'sedang' | 'rendah'; tip: string; kind: AdKind }> = {
  in_article: { value: 'tinggi', kind: 'in-article', tip: 'Posisi terbaik: pembaca sedang fokus membaca. Mulai setelah paragraf 2, ulang tiap 4-6 paragraf, maks 3.' },
  sidebar: { value: 'tinggi', kind: 'half-page', tip: '300×600 sticky tetap terlihat selama pembaca menggulir (viewability tinggi). Hanya desktop.' },
  after_related: { value: 'tinggi', kind: 'multiplex', tip: 'Multiplex setelah "Baca juga": pembaca selesai membaca dan mencari bacaan berikutnya.' },
  article_end: { value: 'sedang', kind: 'display', tip: 'Setelah tombol bagikan. Jangan dobel dengan iklan dalam artikel di paragraf terakhir (sudah dicegah otomatis).' },
  list: { value: 'sedang', kind: 'in-feed', tip: 'In-feed menyatu dengan daftar artikel. Tiap 4-6 item, maks 3 per halaman.' },
  header: { value: 'rendah', kind: 'leaderboard', tip: 'Dilihat sebentar lalu tergulir. Di mobile menekan konten ke bawah (LCP/CLS), jadi sebaiknya desktop saja.' },
};

/** Top-level paths that a category or static page slug must never take. */
export const RESERVED_SLUGS = [
  'tag', 'penulis', 'cari', 'link', 'og', 'rss.xml', 'sitemap.xml', 'sitemaps', 'news-sitemap.xml',
  'robots.txt', 'ads.txt', 'pagefind', 'styles', 'scripts', 'page', '404', 'api', 'admin', 'media', 'en', 'fonts',
  'favicon.svg', 'favicon.ico', 'favicon-48.png', 'favicon-96.png', 'favicon-192.png', 'favicon-512.png',
  'apple-touch-icon.png', 'site.webmanifest', 'llms.txt', '_astro', 'cdn-cgi', 'kalkulator', 'hero-ml', 'game-online', 'pasang-iklan',
];

/** Paths under /en that an English channel or page slug must never take. */
export const RESERVED_SLUGS_EN = ['author', 'search', 'page', 'rss.xml', '404', 'tag'];

export const MEDIA_WIDTHS = [400, 800, 1600] as const;

export interface SiteSettings {
  name: string;
  tagline: string;
  description: string;
  /** English edition (/en). */
  tagline_en: string;
  description_en: string;
  url: string;
  logo_url: string;
  organization_name: string;
  locale: string;
}

export interface SocialSettings {
  instagram: string;
  tiktok: string;
  youtube: string;
  facebook: string;
  x: string;
  whatsapp_channel: string;
}

export interface HomeSettings {
  hero_post_id: number | null;
  pick_post_ids: number[];
  popular_post_ids: number[];
  featured_category_ids: number[];
}

export interface LinkPageSettings {
  title: string;
  intro: string;
  items: { label: string; url: string }[];
  latest_count: number;
}

export interface AdsenseSettings {
  publisher_id: string;
  auto_ads: boolean;
  kill_switch: boolean;
}

/**
 * Iklan langsung (dijual sendiri, bukan AdSense) dan isi halaman /pasang-iklan.
 * Slot game: sidebar 300x600 di samping pemutar (desktop) + banner 320x100 di bawah pemutar (HP), dan popup 1:1 yang muncul
 * di antara ronde (setelah game over, sebelum main lagi). AdSense tidak dipakai di dekat game: kebijakannya melarang iklan
 * di popup dan mewajibkan jarak dari area game, jadi slot ini khusus sponsor langsung.
 */
export interface SponsorSettings {
  /** Kontak pengiklan di /pasang-iklan. */
  contact_email: string;
  /** Nomor WhatsApp, format internasional tanpa + (628xxxxxxxxxx). */
  contact_whatsapp: string;
  /** Angka audiens yang ditampilkan apa adanya, mis. "1,2 juta". Kosong = kartu tidak ditampilkan. */
  audience_views: string;
  audience_users: string;
  /** Satu baris bebas tentang audiens, mis. "72% pembaca dari HP, mayoritas usia 18-34". */
  audience_note: string;
  /** Rate card, satu paket per baris: "Nama paket | Harga | Keterangan". Kosong = "minta rate card". */
  rate_card: string;
  /** Nama kampanye yang sedang tayang di slot game; dipakai sebagai label di laporan tayang/klik. */
  campaign: string;
  /** Hari terakhir kampanye tayang (YYYY-MM-DD, WIB). Lewat dari itu, slot game otomatis disembunyikan di browser. */
  ends_at: string;
  game_sidebar_enabled: boolean;
  /** 300x600 (desktop). */
  game_sidebar_image: string;
  /** 320x100 (HP), tampil di bawah pemutar. */
  game_sidebar_image_mobile: string;
  game_sidebar_url: string;
  game_sidebar_alt: string;
  game_popup_enabled: boolean;
  /** 600x600 (1:1). */
  game_popup_image: string;
  game_popup_url: string;
  game_popup_alt: string;
  /** Nama merek di label "Iklan · {brand}". */
  game_popup_brand: string;
  /** Popup muncul setiap N kali game over (1-20). */
  game_popup_every: number;
  /** Detik sebelum tombol lewati aktif (3-15). */
  game_popup_skip: number;
  /** Saat slot sidebar kosong, tampilkan "Ruang iklan tersedia" yang menautkan ke /pasang-iklan (desktop). */
  game_house_ad: boolean;
  /** Paket "Sponsor game": slug game yang disponsori ('' = tidak ada). Logo tampil di layar mulai dan di bawah judul. */
  game_brand_slug: string;
  game_brand_name: string;
  game_brand_logo: string;
  game_brand_url: string;
}

export interface SeoSettings {
  robots_extra: string;
  google_site_verification: string;
  cf_analytics_token: string;
}

export interface AllSettings {
  site: SiteSettings;
  social: SocialSettings;
  home: HomeSettings;
  link_page: LinkPageSettings;
  adsense: AdsenseSettings;
  sponsor: SponsorSettings;
  seo: SeoSettings;
}

export const DEFAULT_SETTINGS: AllSettings = {
  site: {
    name: 'Gameriz',
    tagline: 'Berita, gaming, teknologi, dan info praktis',
    description: 'Gameriz menyajikan berita, gaming, teknologi, panduan layanan publik, dan finansial dalam bahasa Indonesia.',
    tagline_en: 'News, gaming, tech, and practical guides from Indonesia',
    description_en: 'Gameriz covers news, gaming, technology, public service guides, and personal finance from Indonesia, in English.',
    url: 'https://www.gameriz.com',
    logo_url: '',
    organization_name: 'Gameriz',
    locale: 'id_ID',
  },
  social: { instagram: '', tiktok: '', youtube: '', facebook: '', x: '', whatsapp_channel: '' },
  home: { hero_post_id: null, pick_post_ids: [], popular_post_ids: [], featured_category_ids: [] },
  link_page: { title: 'Link hari ini', intro: 'Artikel terbaru dari Gameriz.', items: [], latest_count: 8 },
  adsense: { publisher_id: '', auto_ads: false, kill_switch: true },
  sponsor: {
    contact_email: '', contact_whatsapp: '', audience_views: '', audience_users: '', audience_note: '', rate_card: '',
    campaign: '', ends_at: '',
    game_sidebar_enabled: false, game_sidebar_image: '', game_sidebar_image_mobile: '', game_sidebar_url: '', game_sidebar_alt: '',
    game_popup_enabled: false, game_popup_image: '', game_popup_url: '', game_popup_alt: '', game_popup_brand: '',
    game_popup_every: 3, game_popup_skip: 5, game_house_ad: true,
    game_brand_slug: '', game_brand_name: '', game_brand_logo: '', game_brand_url: '',
  },
  seo: { robots_extra: '', google_site_verification: '', cf_analytics_token: '' },
};

/** Slot iklan langsung yang tayang/kliknya dihitung (POST /api/ad-event, tabel ad_events). */
export const SPONSOR_SLOTS = [
  'game_sidebar', 'game_banner', 'game_popup',
  'site_header', 'site_in_article', 'site_article_end', 'site_after_related', 'site_sidebar', 'site_list',
] as const;
export type SponsorSlot = (typeof SPONSOR_SLOTS)[number];
export const SPONSOR_SLOT_LABELS: Record<SponsorSlot, string> = {
  game_sidebar: 'Game: sidebar 300×600 (desktop)',
  game_banner: 'Game: banner 320×100 (HP)',
  game_popup: 'Game: popup antar-ronde 1:1',
  site_header: 'Situs: leaderboard atas',
  site_in_article: 'Situs: dalam artikel',
  site_article_end: 'Situs: akhir artikel',
  site_after_related: 'Situs: setelah "Baca juga"',
  site_sidebar: 'Situs: sidebar menempel',
  site_list: 'Situs: native di daftar artikel',
};

/** Tanggal hari ini di WIB (YYYY-MM-DD). */
export function todayWib(now = Date.now()): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

/** Materi iklan langsung lengkap dan jadwalnya mencakup `today` (YYYY-MM-DD WIB). */
export function directLive(slot: Pick<AdSlot, 'position' | 'direct'>, today: string): boolean {
  const c = slot.direct;
  if (!c || !safeHttpUrl(c.url)) return false;
  if (slot.position === 'list' ? !(c.title && c.image) : !(c.image || c.image_mobile)) return false;
  if (c.starts_at && today < c.starts_at) return false;
  if (c.ends_at && today > c.ends_at) return false;
  return true;
}

export interface MenuItem {
  label: string;
  url: string;
  /** Label in the English edition (CMS menus only). Empty = the English name of the linked channel/page, else label. */
  label_en?: string;
}

/**
 * One footer column set in CMS → Menu situs (stored in menus, location 'footer_columns').
 * 'channels' lists the active channels automatically; 'links' lists its own items.
 * No columns stored = the automatic footer (Kanal + site pages marked "Tampil di footer").
 */
export interface FooterColumn {
  title: string;
  /** Column title in the English edition. Empty = title. */
  title_en?: string;
  source: 'channels' | 'links';
  items: MenuItem[];
}
export const FOOTER_MAX_COLUMNS = 4;
export const MENU_MAX_ITEMS = 20;

/** Materi iklan langsung untuk satu slot manual. */
export interface DirectCreative {
  /** Gambar desktop (https://). Untuk 'list' (native) = gambar kartu 16:9. */
  image: string;
  /** Gambar HP (https://, opsional). Kosong = gambar desktop dipakai juga di HP. */
  image_mobile: string;
  url: string;
  alt: string;
  /** 'list' (native): judul kartu. */
  title: string;
  /** Nama merek: label "Iklan · Merek" / "Sponsor · Merek". */
  brand: string;
  /** Label laporan tayang/klik. */
  campaign: string;
  /** Jadwal tayang (YYYY-MM-DD, WIB, inklusif). Kosong = tanpa batas. */
  starts_at: string;
  ends_at: string;
}

export const EMPTY_CREATIVE: DirectCreative = { image: '', image_mobile: '', url: '', alt: '', title: '', brand: '', campaign: '', starts_at: '', ends_at: '' };

/** Ukuran materi iklan langsung per posisi: [lebar, tinggi] slot di layar (kirim gambar 2x untuk layar tajam). */
export const DIRECT_SIZES: Record<AdPosition, { desktop: [number, number]; mobile: [number, number] | null; note: string }> = {
  header: { desktop: [970, 90], mobile: [320, 100], note: 'Leaderboard 970×90 (atau 728×90) + versi HP 320×100.' },
  sidebar: { desktop: [300, 600], mobile: null, note: 'Half-page 300×600, hanya desktop.' },
  in_article: { desktop: [336, 280], mobile: [300, 250], note: 'Rectangle 336×280; HP 300×250 (boleh gambar yang sama).' },
  article_end: { desktop: [728, 90], mobile: [300, 250], note: 'Desktop 728×90 + HP 300×250.' },
  after_related: { desktop: [728, 90], mobile: [300, 250], note: 'Desktop 728×90 + HP 300×250.' },
  list: { desktop: [1200, 675], mobile: null, note: 'Kartu native: gambar 16:9 (1200×675) + judul ≤ 70 karakter + nama merek.' },
};

export interface AdSlot {
  id: number;
  name: string;
  source: AdSource;
  direct: DirectCreative;
  position: AdPosition;
  kind: AdKind;
  ad_slot: string;
  layout_key: string;
  min_height: number;
  /** in_article: first paragraph to place after. */
  paragraph: number;
  /** in_article: repeat every N paragraphs; list: every N items. 0 = no repeat. */
  repeat_every: number;
  max_count: number;
  pages: AdPage[];
  devices: AdDevice;
  min_words: number;
  enabled: boolean;
}

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90)
    .replace(/-+$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 120;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * JSON for an inline <script> (JSON-LD, speculation rules). JSON.stringify alone does not escape "<", so a title
 * such as "</script><script>..." would end the script element early (XSS). The \u escapes keep the JSON valid.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .split(String.fromCharCode(0x2028)).join(String.fromCharCode(92) + 'u2028')
    .split(String.fromCharCode(0x2029)).join(String.fromCharCode(92) + 'u2029');
}

/** Returns the URL if it is an absolute http(s) URL (optionally https only), otherwise ''. */
export function safeHttpUrl(input: unknown, opts: { httpsOnly?: boolean } = {}): string {
  const s = String(input ?? '').trim();
  if (!s || s.length > 2000 || /[\s<>"'`\\]/.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && (opts.httpsOnly || u.protocol !== 'http:')) return '';
    if (u.username || u.password) return '';
    return u.toString();
  } catch {
    return '';
  }
}

/** A link for menus/buttons: a site path ("/kanal", never "//host") or an absolute http(s) URL. Otherwise ''. */
export function safeLinkUrl(input: unknown): string {
  const s = String(input ?? '').trim();
  if (s.length <= 500 && /^\/(?!\/)[^\s<>"'`\\]*$/.test(s)) return s;
  return safeHttpUrl(s);
}

/** Embeds are only allowed from these hosts (and their subdomains), over https. */
const EMBED_HOSTS: Record<string, string[]> = {
  youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  tiktok: ['tiktok.com'],
  instagram: ['instagram.com'],
};

/** The embed URL if it is on the provider's own domain, otherwise ''. Blocks javascript: and look-alike hosts. */
export function safeEmbedUrl(provider: string, url: string): string {
  const hosts = EMBED_HOSTS[provider];
  const safe = safeHttpUrl(url, { httpsOnly: true });
  if (!hosts || !safe) return '';
  const host = new URL(safe).hostname.toLowerCase();
  return hosts.some((h) => host === h || host.endsWith('.' + h)) ? safe : '';
}

export function countWords(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  return text.split(/\s+/).filter(Boolean).length;
}

/** Public URL of one size of a media item. `key` is the R2 key without the `-{width}.webp` suffix. */
export function mediaUrl(base: string, key: string, width: number): string {
  return `${base.replace(/\/$/, '')}/${key}-${width}.webp`;
}

export function mediaSrcset(base: string, key: string, widths: number[]): string {
  return widths.map((w) => `${mediaUrl(base, key, w)} ${w}w`).join(', ');
}

export function postPath(categorySlug: string, postSlug: string): string {
  return `/${categorySlug}/${postSlug}`;
}

export function utmUrl(url: string, source: string, campaign: string): string {
  const u = new URL(url);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', 'social');
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

// ---------------------------------------------------------------------------
// Ads

export interface AdContext {
  publisherId: string;
  page: AdPage;
  wordCount?: number;
  /** YYYY-MM-DD WIB, untuk jadwal iklan langsung. Default: hari ini. */
  today?: string;
}

/** Whether a slot should be rendered for this page (ADS-5 rules). Device rules are applied in CSS. */
export function slotApplies(slot: AdSlot, ctx: AdContext): boolean {
  if (!slot.enabled) return false;
  if (slot.source === 'direct' ? !directLive(slot, ctx.today ?? todayWib()) : !slot.ad_slot) return false;
  if (slot.pages.length && !slot.pages.includes(ctx.page)) return false;
  if (ctx.page === 'article' && slot.min_words && (ctx.wordCount ?? 0) < slot.min_words) return false;
  return true;
}

/** Attributes of the <ins> tag for each AdSense unit type (as in the code AdSense generates). */
function insAttributes(slot: AdSlot): { style: string; attrs: string } {
  const key = escapeHtml(slot.layout_key || '');
  switch (slot.kind) {
    case 'in-article':
      return { style: 'display:block;text-align:center', attrs: 'data-ad-layout="in-article" data-ad-format="fluid"' };
    case 'in-feed':
      // In-feed needs the layout key from AdSense; without it fall back to a responsive display unit.
      return key
        ? { style: 'display:block', attrs: `data-ad-format="fluid" data-ad-layout-key="${key}"` }
        : { style: 'display:block', attrs: 'data-ad-format="auto" data-full-width-responsive="true"' };
    case 'multiplex':
      return { style: 'display:block', attrs: 'data-ad-format="autorelaxed"' };
    case 'half-page':
      return { style: 'display:inline-block;width:300px;height:600px', attrs: '' };
    case 'leaderboard':
      return { style: 'display:block', attrs: 'data-ad-format="horizontal" data-full-width-responsive="true"' };
    default:
      return { style: 'display:block', attrs: 'data-ad-format="auto" data-full-width-responsive="true"' };
  }
}

/** HTML for one manual ad unit. Space is reserved with min-height so the layout does not shift (ADS-7). */
export function adUnitHtml(slot: AdSlot, publisherId: string, lang: Lang = 'id'): string {
  const h = Math.max(0, Math.round(slot.min_height || 0));
  const { style, attrs } = insAttributes(slot);
  return (
    `<div class="ad ad--${escapeHtml(slot.position)} ad--${escapeHtml(slot.kind)}" data-devices="${escapeHtml(slot.devices)}" style="min-height:${h}px">` +
    `<span class="ad__label">${lang === 'en' ? 'Advertisement' : 'Iklan'}</span>` +
    `<ins class="adsbygoogle" style="${style}" data-ad-client="${escapeHtml(publisherId)}" ` +
    `data-ad-slot="${escapeHtml(slot.ad_slot)}" ${attrs}></ins></div>`
  );
}

/**
 * HTML for one direct-sold (iklan langsung) unit. Same wrapper as AdSense units (.ad, data-devices, reserved height),
 * plus data-sp-* attributes read by /scripts/sponsor.js (viewable impressions, clicks, client-side end date).
 * 'list' renders a native card in the style of the article list, labelled "Sponsor".
 */
export function directAdHtml(slot: AdSlot, lang: Lang = 'id'): string {
  const c = slot.direct;
  const e = escapeHtml;
  const key = `site_${slot.position}`;
  const url = e(safeHttpUrl(c.url));
  const img = e(safeHttpUrl(c.image, { httpsOnly: true }));
  const mob = e(safeHttpUrl(c.image_mobile, { httpsOnly: true }));
  const alt = e(c.alt || c.brand || (lang === 'en' ? 'Advertisement' : 'Iklan'));
  const brand = c.brand ? ` · ${e(c.brand)}` : '';
  const attrs =
    `data-devices="${e(slot.devices)}" data-sponsor data-sp-view="${key}" data-campaign="${e(c.campaign)}"` +
    (c.ends_at ? ` data-ends="${e(c.ends_at)}"` : '');
  if (slot.position === 'list') {
    return (
      `<div class="ad ad--list ad--direct ad--native" ${attrs}>` +
      `<a class="sp-card" href="${url}" target="_blank" rel="sponsored noopener" data-sp-click="${key}">` +
      `<img src="${img}" alt="${alt}" width="1200" height="675" loading="lazy" decoding="async">` +
      `<span class="sp-card__body"><span class="sp-card__kicker">Sponsor${brand}</span><span class="sp-card__title">${e(c.title)}</span></span></a></div>`
    );
  }
  const size = DIRECT_SIZES[slot.position];
  const [w, h] = size.desktop;
  const [mw, mh] = size.mobile ?? size.desktop;
  const desk = img || mob;
  const source = mob && img ? `<source media="(max-width: 699px)" srcset="${mob}" width="${mw}" height="${mh}">` : '';
  // No min-height: width/height on the image (and on <source> for phones) already reserve the space (no CLS).
  return (
    `<div class="ad ad--${e(slot.position)} ad--direct" ${attrs} style="--w:${w}px;--mw:${mw}px">` +
    `<span class="ad__label">${lang === 'en' ? 'Advertisement' : 'Iklan'}${brand}</span>` +
    `<a class="sp-img" href="${url}" target="_blank" rel="sponsored noopener" data-sp-click="${key}">` +
    `<picture>${source}<img src="${desk}" alt="${alt}" width="${w}" height="${h}" loading="lazy" decoding="async"></picture></a></div>`
  );
}

/**
 * Offsets right after each top-level </p> of the article body. Paragraphs inside blockquotes, tables, lists,
 * figures, and embeds are skipped, so an ad is never injected into a quote or a table.
 */
export function topLevelParagraphEnds(html: string): number[] {
  const re = /<(\/?)(blockquote|table|ul|ol|figure|div|p)\b[^>]*>/gi;
  const ends: number[] = [];
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (tag === 'p') {
      if (closing && depth === 0) ends.push(m.index + m[0].length);
      continue;
    }
    depth = Math.max(0, depth + (closing ? -1 : 1));
  }
  return ends;
}

export interface InArticlePlan {
  /** After which top-level paragraph (1-based). */
  paragraph: number;
  html: string;
}

/**
 * Plan in-article ads for revenue without hurting the reader (and within AdSense / Better Ads density limits):
 *  - first unit after paragraph N (default 2: early enough to be seen by most readers)
 *  - repeat every `repeat_every` paragraphs up to `max_count`
 *  - at least 3 paragraphs between any two ads, none in the last 2 paragraphs (the article-end unit is there)
 *  - total capped at 1 ad per ~250 words (max 5), so content always outweighs ads
 */
export function planInArticleAds(paragraphCount: number, wordCount: number, units: { slot: AdSlot; html: string }[]): InArticlePlan[] {
  const MIN_GAP = 3;
  const lastAllowed = paragraphCount - 2;
  const cap = Math.min(5, Math.max(1, Math.floor(wordCount / 250)));
  const wanted: InArticlePlan[] = [];
  for (const { slot, html } of units) {
    const first = Math.max(1, slot.paragraph || 2);
    const every = Math.max(0, slot.repeat_every || 0);
    const max = Math.max(1, slot.max_count || 1);
    for (let i = 0; i < max; i++) {
      const p = first + i * every;
      if (i > 0 && every === 0) break;
      wanted.push({ paragraph: p, html });
    }
  }
  wanted.sort((a, b) => a.paragraph - b.paragraph);
  const plan: InArticlePlan[] = [];
  for (const w of wanted) {
    if (plan.length >= cap || w.paragraph > lastAllowed) break;
    const prev = plan[plan.length - 1];
    if (prev && w.paragraph - prev.paragraph < MIN_GAP) continue;
    plan.push(w);
  }
  return plan;
}

/** Insert `insert` after the n-th top-level paragraph. Returns the html unchanged if there are fewer paragraphs. */
export function insertAfterParagraph(html: string, n: number, insert: string): string {
  const at = topLevelParagraphEnds(html)[n - 1];
  return at === undefined ? html : html.slice(0, at) + insert + html.slice(at);
}

// ---------------------------------------------------------------------------
// Article body rendering (runs at build time and in the fallback Worker).
// Input is HTML that the API already sanitized on save.

export interface RenderOptions {
  mediaBase: string;
  inArticleAds?: { paragraph: number; html: string }[];
  lang?: Lang;
  /** Konten bersponsor: tautan keluar (selain ke `siteUrl`) memakai rel="sponsored noopener". */
  sponsored?: boolean;
  siteUrl?: string;
}

const YT_RE = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

function embedFacade(provider: string, rawUrl: string, lang: Lang): string {
  // Only real YouTube/TikTok/Instagram URLs become embeds; anything else (javascript:, other hosts) is dropped.
  const url = safeEmbedUrl(provider, rawUrl);
  if (!url) return '';
  const en = lang === 'en';
  if (provider === 'youtube') {
    const id = url.match(YT_RE)?.[1];
    if (!id) return '';
    return (
      `<div class="embed embed--youtube" data-embed-provider="youtube" data-embed-id="${id}">` +
      `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="${en ? 'YouTube video thumbnail' : 'Thumbnail video YouTube'}" loading="lazy" width="480" height="360">` +
      `<button type="button" class="embed__play">${en ? 'Play video' : 'Putar video'}</button></div>`
    );
  }
  const label = provider === 'tiktok' ? 'TikTok' : 'Instagram';
  const safeUrl = escapeHtml(url);
  return (
    `<div class="embed embed--${provider}" data-embed-provider="${provider}" data-embed-url="${safeUrl}">` +
    `<a href="${safeUrl}" target="_blank" rel="noopener nofollow">${en ? 'View on' : 'Lihat di'} ${label}</a>` +
    `<button type="button" class="embed__play">${en ? `Load ${label} content` : `Muat konten ${label}`}</button></div>`
  );
}

export function renderArticleBody(html: string, opts: RenderOptions): string {
  let out = html;

  // Embeds stored by the editor as <div data-embed="youtube" data-url="..."></div> become click-to-load facades.
  out = out.replace(
    /<div[^>]*data-embed="([a-z]+)"[^>]*data-url="([^"]*)"[^>]*>(?:[\s\S]*?)<\/div>/g,
    (_m, provider: string, url: string) => embedFacade(provider, url.replace(/&amp;/g, '&'), opts.lang ?? 'id'),
  );

  // Images from the media library get srcset, lazy loading, and async decoding.
  const base = opts.mediaBase.replace(/\/$/, '');
  out = out.replace(/<img([^>]*?)src="([^"]+)"([^>]*)>/g, (_m, pre: string, src: string, post: string) => {
    let attrs = `${pre}src="${src}"${post}`;
    const mm = src.startsWith(base) ? src.match(/^(.*)-(\d+)\.webp$/) : null;
    if (mm && !/srcset=/.test(attrs)) {
      const keyUrl = mm[1];
      const widths = MEDIA_WIDTHS.filter((w) => w <= 1600);
      attrs += ` srcset="${widths.map((w) => `${keyUrl}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 760px) 100vw, 720px"`;
    }
    if (!/loading=/.test(attrs)) attrs += ' loading="lazy"';
    if (!/decoding=/.test(attrs)) attrs += ' decoding="async"';
    return `<img${attrs}>`;
  });

  // External links open safely.
  const own = (opts.siteUrl ?? '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  out = out.replace(/<a([^>]*?)href="(https?:\/\/[^"]+)"([^>]*)>/g, (m, pre: string, href: string, post: string) => {
    const host = href.replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
    if (opts.sponsored && host !== own) {
      const strip = (x: string) => x.replace(/\s*rel="[^"]*"/g, '');
      return `<a${strip(pre)}href="${href}"${strip(post)} rel="sponsored noopener">`;
    }
    if (/rel=/.test(m)) return m;
    return `<a${pre}href="${href}"${post} rel="noopener">`;
  });

  // In-article ads, inserted from the deepest paragraph first so earlier positions stay valid.
  const ads = [...(opts.inArticleAds ?? [])].sort((a, b) => b.paragraph - a.paragraph);
  for (const ad of ads) out = insertAfterParagraph(out, Math.max(1, ad.paragraph), ad.html);

  return out;
}

/** Date in the reader's language, always in Jakarta time (the newsroom's time zone). */
export function formatDate(iso: string, lang: Lang, withTime = true): string {
  if (lang === 'id') return formatDateId(iso, withTime);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
    timeZone: 'Asia/Jakarta',
  }).format(new Date(iso)) + (withTime ? ' (GMT+7)' : '');
}

export function formatDateId(iso: string, withTime = true): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Asia/Jakarta',
  }).format(d) + (withTime ? ' WIB' : '');
}
