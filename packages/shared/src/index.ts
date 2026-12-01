// Shared types and helpers used by the API, the admin panel, and the public site.

export type Role = 'admin' | 'editor' | 'writer';
export type PostStatus = 'draft' | 'review' | 'scheduled' | 'published';
export type AdPosition = 'header' | 'in_article' | 'article_end' | 'after_related' | 'sidebar' | 'list';
export type AdKind = 'display' | 'in-article' | 'in-feed' | 'multiplex' | 'half-page' | 'leaderboard';
export type AdPage = 'home' | 'article' | 'category';
export type AdDevice = 'all' | 'mobile' | 'desktop';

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
  'robots.txt', 'ads.txt', 'pagefind', 'styles', 'scripts', 'page', '404', 'api', 'admin', 'media',
];

export const MEDIA_WIDTHS = [400, 800, 1600] as const;

export interface SiteSettings {
  name: string;
  tagline: string;
  description: string;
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
  seo: SeoSettings;
}

export const DEFAULT_SETTINGS: AllSettings = {
  site: {
    name: 'Gameriz',
    tagline: 'Berita, gaming, teknologi, dan info praktis',
    description: 'Gameriz menyajikan berita, gaming, teknologi, panduan layanan publik, dan finansial dalam bahasa Indonesia.',
    url: 'https://www.gameriz.com',
    logo_url: '',
    organization_name: 'Gameriz',
    locale: 'id_ID',
  },
  social: { instagram: '', tiktok: '', youtube: '', facebook: '', x: '', whatsapp_channel: '' },
  home: { hero_post_id: null, pick_post_ids: [], popular_post_ids: [], featured_category_ids: [] },
  link_page: { title: 'Link hari ini', intro: 'Artikel terbaru dari Gameriz.', items: [], latest_count: 8 },
  adsense: { publisher_id: '', auto_ads: false, kill_switch: true },
  seo: { robots_extra: '', google_site_verification: '', cf_analytics_token: '' },
};

export interface MenuItem {
  label: string;
  url: string;
}

export interface AdSlot {
  id: number;
  name: string;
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
}

/** Whether a slot should be rendered for this page (ADS-5 rules). Device rules are applied in CSS. */
export function slotApplies(slot: AdSlot, ctx: AdContext): boolean {
  if (!slot.enabled || !slot.ad_slot) return false;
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
export function adUnitHtml(slot: AdSlot, publisherId: string): string {
  const h = Math.max(0, Math.round(slot.min_height || 0));
  const { style, attrs } = insAttributes(slot);
  return (
    `<div class="ad ad--${slot.position} ad--${slot.kind}" data-devices="${slot.devices}" style="min-height:${h}px">` +
    `<span class="ad__label">Iklan</span>` +
    `<ins class="adsbygoogle" style="${style}" data-ad-client="${escapeHtml(publisherId)}" ` +
    `data-ad-slot="${escapeHtml(slot.ad_slot)}" ${attrs}></ins></div>`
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
}

const YT_RE = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

function embedFacade(provider: string, url: string): string {
  const safeUrl = escapeHtml(url);
  if (provider === 'youtube') {
    const id = url.match(YT_RE)?.[1];
    if (!id) return '';
    return (
      `<div class="embed embed--youtube" data-embed-provider="youtube" data-embed-id="${id}">` +
      `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="Thumbnail video YouTube" loading="lazy" width="480" height="360">` +
      `<button type="button" class="embed__play">Putar video</button></div>`
    );
  }
  const label = provider === 'tiktok' ? 'TikTok' : provider === 'instagram' ? 'Instagram' : 'tautan';
  return (
    `<div class="embed embed--${escapeHtml(provider)}" data-embed-provider="${escapeHtml(provider)}" data-embed-url="${safeUrl}">` +
    `<a href="${safeUrl}" target="_blank" rel="noopener nofollow">Lihat di ${label}</a>` +
    `<button type="button" class="embed__play">Muat konten ${label}</button></div>`
  );
}

export function renderArticleBody(html: string, opts: RenderOptions): string {
  let out = html;

  // Embeds stored by the editor as <div data-embed="youtube" data-url="..."></div> become click-to-load facades.
  out = out.replace(
    /<div[^>]*data-embed="([a-z]+)"[^>]*data-url="([^"]*)"[^>]*>(?:[\s\S]*?)<\/div>/g,
    (_m, provider: string, url: string) => embedFacade(provider, url.replace(/&amp;/g, '&')),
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
  out = out.replace(/<a([^>]*?)href="(https?:\/\/[^"]+)"([^>]*)>/g, (m, pre: string, href: string, post: string) => {
    if (/rel=/.test(m)) return m;
    return `<a${pre}href="${href}"${post} rel="noopener">`;
  });

  // In-article ads, inserted from the deepest paragraph first so earlier positions stay valid.
  const ads = [...(opts.inArticleAds ?? [])].sort((a, b) => b.paragraph - a.paragraph);
  for (const ad of ads) out = insertAfterParagraph(out, Math.max(1, ad.paragraph), ad.html);

  return out;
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
