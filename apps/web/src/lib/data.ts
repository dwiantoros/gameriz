import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_SETTINGS, adUnitHtml, countWords, insertAfterParagraph, mediaSrcset, mediaUrl, planInArticleAds, renderArticleBody,
  slotApplies, topLevelParagraphEnds,
  type AdPage, type AdPosition, type AdSlot, type AllSettings, type MenuItem,
} from '@gameriz/shared';

// Loads .data/site.json (written by scripts/fetch-data.mjs) once per build and normalizes it.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  disclaimer: string;
  schemaType: 'Article' | 'NewsArticle';
  metaTitle: string;
  metaDescription: string;
  url: string;
  /** Channel accent used for kickers, section rules, and image fallbacks. */
  color: string;
}

// Channel color coding helps readers scan a mixed news + gaming front page.
const CHANNEL_COLORS: Record<string, string> = {
  berita: '#e5251b',
  gaming: '#7c3aed',
  teknologi: '#0a7cff',
  'kebutuhan-publik': '#0f9d58',
  finansial: '#d97706',
};
const FALLBACK_COLORS = ['#db2777', '#0891b2', '#65a30d', '#9333ea', '#ea580c'];

export interface Tag {
  id: number;
  name: string;
  slug: string;
  url: string;
}

export interface Author {
  id: number;
  name: string;
  slug: string;
  bio: string;
  expertise: string;
  avatar: string;
  social: Record<string, string>;
  url: string;
}

export interface Img {
  src: string;
  srcset: string;
  large: string;
  width: number;
  height: number;
  alt: string;
  credit: string;
}

export interface Post {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  rawHtml: string;
  url: string;
  absUrl: string;
  category: Category;
  tags: Tag[];
  author: Author;
  publishedAt: string;
  updatedAt: string;
  image: Img | null;
  ogImage: string;
  metaTitle: string;
  metaDescription: string;
  canonical: string;
  noindex: boolean;
  disableAds: boolean;
  sources: { label: string; url: string }[];
  keyPoints: string[];
  wordCount: number;
}

export interface StaticPage {
  id: number;
  title: string;
  slug: string;
  html: string;
  metaDescription: string;
  inFooter: boolean;
  updatedAt: string;
  url: string;
}

export interface SiteData {
  generatedAt: string;
  mediaBase: string;
  settings: AllSettings;
  categories: Category[];
  tags: Tag[];
  authors: Author[];
  posts: Post[];
  pages: StaticPage[];
  menus: { header: MenuItem[]; footer: MenuItem[] };
  adSlots: AdSlot[];
  redirects: { from_path: string; to_path: string; status_code: number }[];
}

const json = <T>(s: unknown, fallback: T): T => {
  if (typeof s !== 'string' || !s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

let cache: SiteData | null = null;

export function getData(): SiteData {
  if (cache) return cache;
  const raw: Raw = JSON.parse(readFileSync(join(process.cwd(), '.data', 'site.json'), 'utf8'));
  const mediaBase: string = raw.mediaBase;

  const settings = structuredClone(DEFAULT_SETTINGS) as AllSettings;
  for (const r of raw.settings as Raw[]) {
    const k = r.key as keyof AllSettings;
    if (k in settings) (settings as any)[k] = { ...(DEFAULT_SETTINGS as any)[k], ...json(r.value, {}) };
  }
  const siteUrl = settings.site.url.replace(/\/$/, '');

  const categories: Category[] = (raw.categories as Raw[]).map((c, i) => ({
    color: CHANNEL_COLORS[c.slug] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
    id: c.id, name: c.name, slug: c.slug, description: c.description, disclaimer: c.disclaimer,
    schemaType: c.schema_type === 'NewsArticle' ? 'NewsArticle' : 'Article',
    metaTitle: c.meta_title, metaDescription: c.meta_description, url: `/${c.slug}`,
  }));
  const catById = new Map(categories.map((c) => [c.id, c]));

  const tagsAll: Tag[] = (raw.tags as Raw[]).map((t) => ({ id: t.id, name: t.name, slug: t.slug, url: `/tag/${t.slug}` }));
  const tagById = new Map(tagsAll.map((t) => [t.id, t]));
  const tagsByPost = new Map<number, Tag[]>();
  for (const pt of raw.post_tags as Raw[]) {
    const t = tagById.get(pt.tag_id);
    if (!t) continue;
    if (!tagsByPost.has(pt.post_id)) tagsByPost.set(pt.post_id, []);
    tagsByPost.get(pt.post_id)!.push(t);
  }

  const authors: Author[] = (raw.users as Raw[]).map((u) => ({
    id: u.id, name: u.name, slug: u.slug, bio: u.bio, expertise: u.expertise, avatar: u.avatar_url,
    social: json(u.social_json, {}), url: `/penulis/${u.slug}`,
  }));
  const authorById = new Map(authors.map((a) => [a.id, a]));

  const mediaById = new Map((raw.media as Raw[]).map((m) => [m.id, m]));
  const img = (id: number | null, alt: string, credit: string): Img | null => {
    const m = id ? mediaById.get(id) : null;
    if (!m) return null;
    return {
      src: mediaUrl(mediaBase, m.key, 800), srcset: mediaSrcset(mediaBase, m.key, [400, 800, 1600]),
      large: mediaUrl(mediaBase, m.key, 1600), width: m.width, height: m.height, alt: alt || m.alt, credit: credit || m.credit,
    };
  };

  const posts: Post[] = (raw.posts as Raw[])
    .filter((p) => catById.has(p.category_id) && authorById.has(p.author_id))
    .map((p) => {
      const category = catById.get(p.category_id)!;
      const url = `/${category.slug}/${p.slug}`;
      const image = img(p.featured_media_id, p.featured_alt, p.featured_credit);
      const og = img(p.og_media_id, '', '');
      return {
        id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, rawHtml: p.content_html, url, absUrl: siteUrl + url,
        category, tags: tagsByPost.get(p.id) ?? [], author: authorById.get(p.author_id)!,
        publishedAt: p.published_at, updatedAt: p.updated_at || p.published_at, image,
        ogImage: og?.large ?? `${siteUrl}/og/${p.id}.png`,
        metaTitle: p.meta_title || p.title, metaDescription: p.meta_description || p.excerpt,
        canonical: p.canonical_url || siteUrl + url, noindex: !!p.noindex, disableAds: !!p.disable_ads,
        sources: String(p.sources || '').split('\n').map((l: string) => l.split('|').map((x) => x.trim()))
          .filter(([a]: string[]) => a).map(([label, href]: string[]) => ({ label, url: href && /^https?:\/\//.test(href) ? href : '' })),
        keyPoints: String(p.key_points || '').split('\n').map((l: string) => l.trim()).filter(Boolean),
        wordCount: countWords(p.content_html),
      };
    })
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));

  const pages: StaticPage[] = (raw.pages as Raw[]).map((p) => ({
    id: p.id, title: p.title, slug: p.slug, html: p.content_html, metaDescription: p.meta_description,
    inFooter: !!p.in_footer, updatedAt: p.updated_at, url: `/${p.slug}`,
  }));

  const menuRows = new Map((raw.menus as Raw[]).map((m) => [m.location, json<MenuItem[]>(m.items_json, [])]));
  const adSlots: AdSlot[] = (raw.ad_slots as Raw[]).map((s) => ({
    ...s,
    kind: s.kind ?? 'display',
    layout_key: s.layout_key ?? '',
    repeat_every: Number(s.repeat_every ?? 0),
    max_count: Number(s.max_count ?? 1),
    pages: json(s.pages, []),
    enabled: !!s.enabled,
  })) as AdSlot[];

  const usedTagIds = new Set([...tagsByPost.values()].flat().map((t) => t.id));
  cache = {
    generatedAt: raw.generatedAt, mediaBase, settings, categories,
    tags: tagsAll.filter((t) => usedTagIds.has(t.id)),
    authors, posts, pages,
    menus: { header: menuRows.get('header') ?? [], footer: menuRows.get('footer') ?? [] },
    adSlots, redirects: raw.redirects,
  };
  return cache;
}

// ---------------------------------------------------------------------------

/** Homepage section layout per channel (see components/ChannelBlock.astro). */
export type Module = 'headline' | 'poster' | 'spotlight' | 'guide';

export const PAGE_SIZE = 12;

export function paginate<T>(items: T[], size = PAGE_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out.length ? out : [[]];
}

/** URL of page n (1-based) of a listing whose first page lives at `base`. */
export const pageUrl = (base: string, n: number) => (n <= 1 ? base : `${base}/page/${n}`);

export function popularPosts(d: SiteData, limit = 5): Post[] {
  const byId = new Map(d.posts.map((p) => [p.id, p]));
  const picked = d.settings.home.popular_post_ids.map((id) => byId.get(id)).filter(Boolean) as Post[];
  return (picked.length ? picked : d.posts).slice(0, limit);
}

export function relatedPosts(d: SiteData, post: Post, limit = 4): Post[] {
  const tagIds = new Set(post.tags.map((t) => t.id));
  return d.posts
    .filter((p) => p.id !== post.id)
    .map((p) => ({ p, score: (p.category.id === post.category.id ? 2 : 0) + p.tags.filter((t) => tagIds.has(t.id)).length * 3 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.p.publishedAt < b.p.publishedAt ? 1 : -1))
    .slice(0, limit)
    .map((x) => x.p);
}

// ---------------------------------------------------------------------------
// Ads (ADS-1..9)

export interface PageAds {
  /** Load the AdSense script on this page. */
  script: boolean;
  publisherId: string;
  slots: Partial<Record<Exclude<AdPosition, 'in_article' | 'list'>, string>>;
  /** In-article units; placed by planInArticleAds once the body is rendered. */
  inArticle: { slot: AdSlot; html: string }[];
  /** In-feed units for article lists: show `html` after every `every` items, at most `max` times. */
  list: { html: string; every: number; max: number } | null;
}

export function adsFor(d: SiteData, page: AdPage | null, opts: { disableAds?: boolean; wordCount?: number } = {}): PageAds {
  const a = d.settings.adsense;
  const none: PageAds = { script: false, publisherId: a.publisher_id, slots: {}, inArticle: [], list: null };
  if (a.kill_switch || !a.publisher_id || opts.disableAds) return none;
  const res: PageAds = { ...none, script: a.auto_ads };
  if (!page) return res;
  for (const slot of d.adSlots) {
    if (!slotApplies(slot, { publisherId: a.publisher_id, page, wordCount: opts.wordCount })) continue;
    const html = adUnitHtml(slot, a.publisher_id);
    if (slot.position === 'in_article') res.inArticle.push({ slot, html });
    else if (slot.position === 'list') {
      if (!res.list) res.list = { html, every: Math.max(2, slot.repeat_every || 4), max: Math.max(1, slot.max_count || 1) };
    } else res.slots[slot.position] = (res.slots[slot.position] ?? '') + html;
    res.script = true;
  }
  return res;
}

/** Article body with in-article ads placed by the revenue/density rules in planInArticleAds. */
export function articleHtml(d: SiteData, post: Post, ads: PageAds): string {
  let html = renderArticleBody(post.rawHtml, { mediaBase: d.mediaBase });
  if (!ads.inArticle.length) return html;
  const plan = planInArticleAds(topLevelParagraphEnds(html).length, post.wordCount, ads.inArticle);
  // Insert from the deepest paragraph first so earlier positions stay valid.
  for (const p of [...plan].sort((a, b) => b.paragraph - a.paragraph)) html = insertAfterParagraph(html, p.paragraph, p.html);
  return html;
}

/** Whether an in-feed ad goes after list item i (0-based) of `total`. */
export function listAdAfter(ads: PageAds, i: number, total: number): boolean {
  const l = ads.list;
  if (!l) return false;
  const n = i + 1;
  return n % l.every === 0 && n / l.every <= l.max && n < total;
}

/**
 * Temporary hosts (*.workers.dev, *.pages.dev, localhost) must never be indexed: when the site moves to its
 * real domain, Google would otherwise see two copies of every article.
 */
export function isPreviewHost(siteUrl: string): boolean {
  const host = new URL(siteUrl).hostname;
  return /\.(workers|pages)\.dev$/.test(host) || host === 'localhost' || host === '127.0.0.1';
}

export function absolute(d: SiteData, path: string): string {
  return d.settings.site.url.replace(/\/$/, '') + path;
}

export function organizationLd(d: SiteData) {
  const s = d.settings;
  return {
    '@type': 'NewsMediaOrganization',
    '@id': `${absolute(d, '/')}#organization`,
    name: s.site.organization_name || s.site.name,
    url: absolute(d, '/'),
    ...(s.site.logo_url ? { logo: { '@type': 'ImageObject', url: s.site.logo_url } } : {}),
    sameAs: Object.values(s.social).filter(Boolean),
    ...(d.pages.find((p) => p.slug === 'redaksi') ? { masthead: absolute(d, '/redaksi') } : {}),
    ...(d.pages.find((p) => p.slug === 'kebijakan-koreksi') ? { correctionsPolicy: absolute(d, '/kebijakan-koreksi') } : {}),
  };
}
