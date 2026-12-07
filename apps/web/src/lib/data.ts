import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_SETTINGS, LANG_PREFIX, adUnitHtml, countWords, insertAfterParagraph, langOfPath, mediaSrcset, mediaUrl, planInArticleAds,
  renderArticleBody, safeHttpUrl, EMPTY_CREATIVE, directAdHtml, todayWib, safeLinkUrl, slotApplies, topLevelParagraphEnds,
  type AdPage, type AdPosition, type AdSlot, type AllSettings, type FooterColumn, type Lang, type MenuItem,
} from '@gameriz/shared';
import { DICT, type Dict } from './i18n';
import { ADVERTISE_PATH } from './advertise';
import { GAME_BASE, GAME_BASE_EN, GAMES, gameUrl } from './games';
import { GAMES_EN } from './games-en';

// Loads .data/site.json (written by scripts/fetch-data.mjs) once per build and builds two editions from it:
//  - 'id': the Indonesian site at the root (every published article)
//  - 'en': the English site under /en (only articles whose English version is enabled)
// Components pick their edition from the page URL: getData(langOf(Astro.url)).

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

export interface Category {
  id: number;
  /** Indonesian slug: stable key across editions ("berita", "gaming", ...). */
  key: string;
  name: string;
  slug: string;
  description: string;
  disclaimer: string;
  schemaType: 'Article' | 'NewsArticle';
  metaTitle: string;
  metaDescription: string;
  url: string;
  /** Same channel in the other edition. */
  alternate: string;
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

/**
 * Subchannel hub inside a channel, e.g. Gaming › Mobile Legends at /gaming/mobile-legends.
 * Articles keep their /{kanal}/{slug} URL and only point to it (breadcrumb, hub list, related articles).
 */
export interface Topic {
  id: number;
  name: string;
  slug: string;
  /** Hub intro, one entry per paragraph. */
  intro: string[];
  metaTitle: string;
  metaDescription: string;
  /** Curated "Panduan pilihan" shown first on the hub, in this order. */
  featuredIds: number[];
  category: Category;
  url: string;
  /** Same hub in the other edition, when that edition has it. */
  alternate: string | null;
  updatedAt: string;
}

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
  alternate: string;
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
  lang: Lang;
  title: string;
  slug: string;
  excerpt: string;
  rawHtml: string;
  url: string;
  absUrl: string;
  /** Absolute URL of the same article in the other language, when it exists. */
  alternate: string | null;
  category: Category;
  topic: Topic | null;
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
  /** Konten bersponsor (advertorial) dan nama sponsornya. */
  sponsored: boolean;
  sponsorName: string;
  sources: { label: string; url: string }[];
  keyPoints: string[];
  wordCount: number;
}

export interface StaticPage {
  id: number;
  /** Indonesian slug: stable key to find a page in either edition ("redaksi", "kontak", ...). */
  key: string;
  title: string;
  slug: string;
  html: string;
  metaDescription: string;
  inFooter: boolean;
  updatedAt: string;
  url: string;
  alternate: string | null;
}

export interface SiteData {
  lang: Lang;
  /** "" for Indonesian, "/en" for English. */
  prefix: string;
  t: Dict;
  paths: { home: string; search: string; rss: string };
  generatedAt: string;
  mediaBase: string;
  settings: AllSettings;
  categories: Category[];
  /** Subchannel hubs that have a page in this edition (English: only those with English articles). */
  topics: Topic[];
  tags: Tag[];
  authors: Author[];
  posts: Post[];
  pages: StaticPage[];
  /** footerColumns: set in CMS → Menu situs; [] = the automatic footer. */
  menus: { header: MenuItem[]; footer: MenuItem[]; footerColumns: FooterColumn[] };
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

const PATHS: Record<Lang, SiteData['paths']> = {
  id: { home: '/', search: '/cari', rss: '/rss.xml' },
  en: { home: '/en', search: '/en/search', rss: '/en/rss.xml' },
};

/** Edition of the page being rendered. Works for "/en", "/en/...", and file-style "/en.html" paths. */
export function langOf(url: URL | string): Lang {
  const path = (typeof url === 'string' ? url : url.pathname).replace(/\.html$/, '').replace(/\/index$/, '');
  return langOfPath(path || '/');
}

/** Only http(s) links reach href/src attributes on the public site, whatever is stored in D1. */
const cleanLinks = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, safeHttpUrl(v)]).filter(([, v]) => v)) as Record<string, string>;

let cache: Record<Lang, SiteData> | null = null;

export function getData(lang: Lang = 'id'): SiteData {
  cache ??= load();
  return cache[lang];
}

function load(): Record<Lang, SiteData> {
  const raw: Raw = JSON.parse(readFileSync(join(process.cwd(), '.data', 'site.json'), 'utf8'));
  const mediaBase: string = raw.mediaBase;

  const settings = structuredClone(DEFAULT_SETTINGS) as AllSettings;
  for (const r of raw.settings as Raw[]) {
    const k = r.key as keyof AllSettings;
    if (k in settings) (settings as any)[k] = { ...(DEFAULT_SETTINGS as any)[k], ...json(r.value, {}) };
  }
  settings.social = cleanLinks(settings.social as unknown as Record<string, unknown>) as unknown as AllSettings['social'];
  settings.site.logo_url = safeHttpUrl(settings.site.logo_url);
  settings.link_page.items = (settings.link_page.items ?? []).map((i) => ({ label: i.label, url: safeLinkUrl(i.url) })).filter((i) => i.url);
  const siteUrl = settings.site.url.replace(/\/$/, '');

  const catRows = raw.categories as Raw[];
  const color = (c: Raw, i: number) => CHANNEL_COLORS[c.slug] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length];
  const slugEn = (c: Raw) => c.slug_en || c.slug;
  const categoriesFor = (lang: Lang): Category[] =>
    catRows.map((c, i) => {
      const en = lang === 'en';
      const slug = en ? slugEn(c) : c.slug;
      return {
        color: color(c, i),
        id: c.id,
        key: c.slug,
        name: (en && c.name_en) || c.name,
        slug,
        description: (en ? c.description_en : c.description) || '',
        disclaimer: (en && c.disclaimer_en) || c.disclaimer || '',
        schemaType: c.schema_type === 'NewsArticle' ? 'NewsArticle' : 'Article',
        metaTitle: (en ? c.meta_title_en : c.meta_title) || '',
        metaDescription: (en ? c.meta_description_en : c.meta_description) || '',
        url: `${LANG_PREFIX[lang]}/${slug}`,
        alternate: en ? `/${c.slug}` : `/en/${slugEn(c)}`,
      };
    });

  const tagsAll: Tag[] = (raw.tags as Raw[]).map((t) => ({ id: t.id, name: t.name, slug: t.slug, url: `/tag/${t.slug}` }));
  const tagById = new Map(tagsAll.map((t) => [t.id, t]));
  const tagsByPost = new Map<number, Tag[]>();
  for (const pt of raw.post_tags as Raw[]) {
    const t = tagById.get(pt.tag_id);
    if (!t) continue;
    if (!tagsByPost.has(pt.post_id)) tagsByPost.set(pt.post_id, []);
    tagsByPost.get(pt.post_id)!.push(t);
  }

  const authorsFor = (lang: Lang): Author[] =>
    (raw.users as Raw[]).map((u) => ({
      id: u.id,
      name: u.name,
      slug: u.slug,
      bio: (lang === 'en' && u.bio_en) || u.bio || '',
      expertise: (lang === 'en' && u.expertise_en) || u.expertise || '',
      avatar: safeHttpUrl(u.avatar_url, { httpsOnly: true }),
      social: cleanLinks(json(u.social_json, {})),
      url: lang === 'en' ? `/en/author/${u.slug}` : `/penulis/${u.slug}`,
      alternate: lang === 'en' ? `/penulis/${u.slug}` : `/en/author/${u.slug}`,
    }));

  const mediaById = new Map((raw.media as Raw[]).map((m) => [m.id, m]));
  const img = (id: number | null, alt: string, credit: string): Img | null => {
    const m = id ? mediaById.get(id) : null;
    if (!m) return null;
    return {
      src: mediaUrl(mediaBase, m.key, 800), srcset: mediaSrcset(mediaBase, m.key, [400, 800, 1600]),
      large: mediaUrl(mediaBase, m.key, 1600), width: m.width, height: m.height, alt: alt || m.alt, credit: credit || m.credit,
    };
  };

  const sources = (s: unknown) =>
    String(s || '').split('\n').map((l: string) => l.split('|').map((x) => x.trim()))
      .filter(([a]: string[]) => a).map(([label, href]: string[]) => ({ label, url: safeHttpUrl(href) }));
  const lines = (s: unknown) => String(s || '').split('\n').map((l: string) => l.trim()).filter(Boolean);

  // English versions that are switched on and complete.
  const trByPost = new Map<number, Raw>();
  for (const t of (raw.post_translations ?? []) as Raw[]) {
    if (t.lang === 'en' && t.enabled && t.title && t.slug && t.content_html) trByPost.set(t.post_id, t);
  }

  const cats = { id: categoriesFor('id'), en: categoriesFor('en') };
  const authors = { id: authorsFor('id'), en: authorsFor('en') };
  const catById = { id: new Map(cats.id.map((c) => [c.id, c])), en: new Map(cats.en.map((c) => [c.id, c])) };
  const authorById = { id: new Map(authors.id.map((a) => [a.id, a])), en: new Map(authors.en.map((a) => [a.id, a])) };

  const rows = (raw.posts as Raw[]).filter((p) => catById.id.has(p.category_id) && authorById.id.has(p.author_id));

  // Subchannels. The English edition only gets the hubs it has English articles for.
  const topicRows = ((raw.topics ?? []) as Raw[]).filter((t) => catById.id.has(t.category_id));
  const enTopicIds = new Set(rows.filter((p) => trByPost.has(p.id)).map((p) => p.topic_id).filter(Boolean));
  const paragraphs = (s: unknown) => String(s || '').split(/\n\s*\n/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const topicSlugEn = (t: Raw) => t.slug_en || t.slug;
  const topicsFor = (lang: Lang): Topic[] =>
    topicRows.filter((t) => lang === 'id' || enTopicIds.has(t.id)).map((t) => {
      const en = lang === 'en';
      const category = catById[lang].get(t.category_id)!;
      const idUrl = `/${catById.id.get(t.category_id)!.slug}/${t.slug}`;
      const enUrl = `/en/${catById.en.get(t.category_id)!.slug}/${topicSlugEn(t)}`;
      return {
        id: t.id,
        name: (en && t.name_en) || t.name,
        slug: en ? topicSlugEn(t) : t.slug,
        intro: paragraphs(en ? t.intro_en : t.intro),
        metaTitle: (en ? t.meta_title_en : t.meta_title) || '',
        metaDescription: (en ? t.meta_description_en : t.meta_description) || '',
        featuredIds: json<unknown[]>(t.featured_post_ids, []).map(Number).filter((n) => Number.isInteger(n) && n > 0),
        category,
        url: en ? enUrl : idUrl,
        alternate: en ? idUrl : enTopicIds.has(t.id) ? enUrl : null,
        updatedAt: t.updated_at || '',
      };
    });
  const topics = { id: topicsFor('id'), en: topicsFor('en') };
  const topicById = { id: new Map(topics.id.map((t) => [t.id, t])), en: new Map(topics.en.map((t) => [t.id, t])) };
  // An article only joins a hub of its own channel (the API enforces it; this guards older data).
  const topicOf = (lang: Lang, p: Raw) => {
    const t = p.topic_id ? topicById[lang].get(p.topic_id) : undefined;
    return t && t.category.id === p.category_id ? t : null;
  };
  const byDate = (a: Post, b: Post) => (a.publishedAt < b.publishedAt ? 1 : -1);
  const enUrl = (p: Raw, t: Raw) => `/en/${catById.en.get(p.category_id)!.slug}/${t.slug}`;

  const postsId: Post[] = rows.map((p) => {
    const category = catById.id.get(p.category_id)!;
    const url = `/${category.slug}/${p.slug}`;
    const og = img(p.og_media_id, '', '');
    const tr = trByPost.get(p.id);
    return {
      id: p.id, lang: 'id', title: p.title, slug: p.slug, excerpt: p.excerpt, rawHtml: p.content_html, url, absUrl: siteUrl + url,
      alternate: tr ? siteUrl + enUrl(p, tr) : null,
      category, topic: topicOf('id', p), tags: tagsByPost.get(p.id) ?? [], author: authorById.id.get(p.author_id)!,
      publishedAt: p.published_at, updatedAt: p.updated_at || p.published_at,
      image: img(p.featured_media_id, p.featured_alt, p.featured_credit),
      ogImage: og?.large ?? `${siteUrl}/og/${p.id}.png`,
      metaTitle: p.meta_title || p.title, metaDescription: p.meta_description || p.excerpt,
      canonical: safeHttpUrl(p.canonical_url, { httpsOnly: true }) || siteUrl + url, noindex: !!p.noindex, disableAds: !!p.disable_ads,
      sponsored: !!p.sponsored, sponsorName: String(p.sponsor_name ?? ''),
      sources: sources(p.sources), keyPoints: lines(p.key_points), wordCount: countWords(p.content_html),
    };
  }).sort(byDate);

  const postsEn: Post[] = rows.filter((p) => trByPost.has(p.id)).map((p) => {
    const t = trByPost.get(p.id)!;
    const category = catById.en.get(p.category_id)!;
    const url = enUrl(p, t);
    const og = img(p.og_media_id, '', '');
    return {
      id: p.id, lang: 'en', title: t.title, slug: t.slug, excerpt: t.excerpt, rawHtml: t.content_html, url, absUrl: siteUrl + url,
      alternate: siteUrl + `/${catById.id.get(p.category_id)!.slug}/${p.slug}`,
      // Tags are Indonesian and only have Indonesian pages: kept for "related" scoring, not shown.
      category, topic: topicOf('en', p), tags: tagsByPost.get(p.id) ?? [], author: authorById.en.get(p.author_id)!,
      publishedAt: p.published_at, updatedAt: t.updated_at || p.published_at,
      image: img(p.featured_media_id, t.featured_alt || p.featured_alt, p.featured_credit),
      ogImage: og?.large ?? `${siteUrl}/og/en-${p.id}.png`,
      metaTitle: t.meta_title || t.title, metaDescription: t.meta_description || t.excerpt,
      canonical: siteUrl + url, noindex: !!p.noindex, disableAds: !!p.disable_ads,
      sponsored: !!p.sponsored, sponsorName: String(p.sponsor_name ?? ''),
      sources: sources(p.sources), keyPoints: lines(t.key_points), wordCount: countWords(t.content_html),
    };
  }).sort(byDate);

  const pageRows = raw.pages as Raw[];
  const hasEn = (p: Raw) => !!(p.published_en && p.title_en && p.slug_en && p.content_html_en);
  const pagesId: StaticPage[] = pageRows.map((p) => ({
    id: p.id, key: p.slug, title: p.title, slug: p.slug, html: p.content_html, metaDescription: p.meta_description,
    inFooter: !!p.in_footer, updatedAt: p.updated_at, url: `/${p.slug}`, alternate: hasEn(p) ? `/en/${p.slug_en}` : null,
  }));
  const pagesEn: StaticPage[] = pageRows.filter(hasEn).map((p) => ({
    id: p.id, key: p.slug, title: p.title_en, slug: p.slug_en, html: p.content_html_en, metaDescription: p.meta_description_en || '',
    inFooter: !!p.in_footer, updatedAt: p.updated_at, url: `/en/${p.slug_en}`, alternate: `/${p.slug}`,
  }));

  const menuRows = new Map((raw.menus as Raw[]).map((m) => [m.location, json<unknown>(m.items_json, [])]));
  const links = (v: unknown): MenuItem[] =>
    (Array.isArray(v) ? v : [])
      .map((m: Raw) => ({ label: String(m?.label ?? ''), url: safeLinkUrl(m?.url), label_en: String(m?.label_en ?? '') }))
      .filter((m) => m.label && m.url);
  const menu = (loc: string) => links(menuRows.get(loc));
  const footerColumns: FooterColumn[] = (Array.isArray(menuRows.get('footer_columns')) ? (menuRows.get('footer_columns') as Raw[]) : [])
    .map((col) => ({
      title: String(col?.title ?? ''), title_en: String(col?.title_en ?? ''),
      source: col?.source === 'channels' ? 'channels' as const : 'links' as const, items: links(col?.items),
    }))
    .filter((col) => col.title);

  // The CMS menus are written for the Indonesian edition. The English edition shows the same items, each linked to its
  // English counterpart (channel, subchannel with English articles, page with an English version) and labelled with
  // label_en or that counterpart's English name. Game (hub and each game) goes to /en/games. Items with no English page
  // (Hero ML, Kalkulator, Pasang Iklan, pages without a translation) are left out there; links to other sites are kept.
  const trimSlash = (u: string) => u.replace(/(.)\/+$/, '$1');
  const enTarget = new Map<string, { url: string; name: string }>([
    ['/', { url: PATHS.en.home, name: 'Home' }],
    [PATHS.id.search, { url: PATHS.en.search, name: 'Search' }],
    [PATHS.id.rss, { url: PATHS.en.rss, name: 'RSS' }],
  ]);
  enTarget.set(GAME_BASE, { url: GAME_BASE_EN, name: 'Games' });
  for (const g of GAMES) enTarget.set(gameUrl(g), { url: gameUrl(g, 'en'), name: GAMES_EN[g.slug].name });
  const catEnById = new Map(cats.en.map((c) => [c.id, c]));
  for (const c of cats.id) { const e = catEnById.get(c.id); if (e) enTarget.set(c.url, { url: e.url, name: e.name }); }
  for (const t of topics.id) { const e = topicById.en.get(t.id); if (e) enTarget.set(t.url, { url: e.url, name: e.name }); }
  const pageEnById = new Map(pagesEn.map((pg) => [pg.id, pg]));
  for (const pg of pagesId) { const e = pageEnById.get(pg.id); if (e) enTarget.set(pg.url, { url: e.url, name: e.title }); }
  const toEn = (m: MenuItem): MenuItem | null => {
    if (/^https?:\/\//i.test(m.url)) return { label: m.label_en || m.label, url: m.url };
    if (m.url === '/en' || m.url.startsWith('/en/')) return { label: m.label_en || m.label, url: m.url };
    const e = enTarget.get(trimSlash(m.url.split(/[?#]/)[0]));
    return e ? { label: m.label_en || e.name || m.label, url: e.url } : null;
  };
  const enLinks = (items: MenuItem[]) => items.map(toEn).filter((m): m is MenuItem => !!m);
  const headerEn = enLinks(menu('header'));
  const footerColumnsEn: FooterColumn[] = footerColumns
    .map((col) => ({ title: col.title_en || col.title, source: col.source, items: enLinks(col.items) }))
    .filter((col) => col.source === 'channels' || col.items.length);
  const adSlots: AdSlot[] = (raw.ad_slots as Raw[]).map((s) => ({
    ...s,
    kind: s.kind ?? 'display',
    layout_key: s.layout_key ?? '',
    repeat_every: Number(s.repeat_every ?? 0),
    max_count: Number(s.max_count ?? 1),
    pages: json(s.pages, []),
    enabled: !!s.enabled,
    source: s.source === 'direct' ? 'direct' : 'adsense',
    direct: { ...EMPTY_CREATIVE, ...json(s.direct_json, {}) },
  })) as AdSlot[];

  const usedTagIds = new Set([...tagsByPost.values()].flat().map((t) => t.id));
  const enSettings = structuredClone(settings);
  enSettings.site.tagline = settings.site.tagline_en || DEFAULT_SETTINGS.site.tagline_en;
  enSettings.site.description = settings.site.description_en || DEFAULT_SETTINGS.site.description_en;
  enSettings.site.locale = 'en_US';

  const common = { generatedAt: raw.generatedAt, mediaBase, adSlots, redirects: raw.redirects };
  return {
    id: {
      ...common, lang: 'id', prefix: '', t: DICT.id, paths: PATHS.id, settings, categories: cats.id, topics: topics.id,
      tags: tagsAll.filter((t) => usedTagIds.has(t.id)), authors: authors.id, posts: postsId, pages: pagesId,
      menus: { header: menu('header'), footer: menu('footer'), footerColumns },
    },
    en: {
      // CMS menus mapped to English pages (see toEn). The old free-form footer links stay Indonesian-only.
      ...common, lang: 'en', prefix: '/en', t: DICT.en, paths: PATHS.en, settings: enSettings, categories: cats.en, topics: topics.en,
      tags: [], authors: authors.en, posts: postsEn, pages: pagesEn, menus: { header: headerEn, footer: [], footerColumns: footerColumnsEn },
    },
  };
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

/** Articles of a subchannel hub, newest first. */
export const topicPosts = (d: SiteData, topic: Topic) => d.posts.filter((p) => p.topic?.id === topic.id);

/** The hub's curated picks (in the editor's order), and the rest of its articles. */
export function topicListing(d: SiteData, topic: Topic): { featured: Post[]; rest: Post[] } {
  const all = topicPosts(d, topic);
  const byId = new Map(all.map((p) => [p.id, p]));
  const featured = topic.featuredIds.map((id) => byId.get(id)).filter(Boolean) as Post[];
  const picked = new Set(featured.map((p) => p.id));
  return { featured, rest: all.filter((p) => !picked.has(p.id)) };
}

/** Hubs of a channel that have articles (the ones worth linking to). */
export const channelTopics = (d: SiteData, cat: Category) =>
  d.topics.filter((t) => t.category.id === cat.id && d.posts.some((p) => p.topic?.id === t.id));

/** Breadcrumb trail for an article or hub: Home › Channel › Subchannel. */
export function trail(d: SiteData, cat: Category, topic: Topic | null): { name: string; url: string }[] {
  return [{ name: d.t.home, url: d.paths.home }, { name: cat.name, url: cat.url }, ...(topic ? [{ name: topic.name, url: topic.url }] : [])];
}

export function popularPosts(d: SiteData, limit = 5): Post[] {
  const byId = new Map(d.posts.map((p) => [p.id, p]));
  const picked = d.settings.home.popular_post_ids.map((id) => byId.get(id)).filter(Boolean) as Post[];
  return (picked.length ? picked : d.posts).slice(0, limit);
}

export function relatedPosts(d: SiteData, post: Post, limit = 4): Post[] {
  const tagIds = new Set(post.tags.map((t) => t.id));
  return d.posts
    .filter((p) => p.id !== post.id)
    .map((p) => ({
      p,
      score: (p.category.id === post.category.id ? 2 : 0) + (post.topic && p.topic?.id === post.topic.id ? 4 : 0) +
        p.tags.filter((t) => tagIds.has(t.id)).length * 3,
    }))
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
  /** The page has direct-sold units: load /scripts/sponsor.js (views, clicks, end date). */
  direct: boolean;
  publisherId: string;
  slots: Partial<Record<Exclude<AdPosition, 'in_article' | 'list'>, string>>;
  /** In-article units; placed by planInArticleAds once the body is rendered. */
  inArticle: { slot: AdSlot; html: string }[];
  /** In-feed units for article lists: show `html` after every `every` items, at most `max` times. */
  list: { html: string; every: number; max: number } | null;
}

export function adsFor(d: SiteData, page: AdPage | null, opts: { disableAds?: boolean; wordCount?: number } = {}): PageAds {
  const a = d.settings.adsense;
  const none: PageAds = { script: false, direct: false, publisherId: a.publisher_id, slots: {}, inArticle: [], list: null };
  if (opts.disableAds) return none;
  // AdSense needs a publisher id and the kill switch off; direct-sold (sponsor) units do not depend on AdSense.
  const adsenseOn = !a.kill_switch && !!a.publisher_id;
  const res: PageAds = { ...none, script: adsenseOn && a.auto_ads };
  if (!page) return res;
  const ctx = { publisherId: a.publisher_id, page, wordCount: opts.wordCount, today: todayWib() };
  const live = d.adSlots.filter((slot) => (slot.source === 'direct' || adsenseOn) && slotApplies(slot, ctx));
  // A running direct campaign takes its position: AdSense units of that position are left out on this page.
  const directAt = new Set(live.filter((s) => s.source === 'direct').map((s) => s.position));
  for (const slot of live) {
    const direct = slot.source === 'direct';
    if (!direct && directAt.has(slot.position)) continue;
    const html = direct ? directAdHtml(slot, d.lang) : adUnitHtml(slot, a.publisher_id, d.lang);
    if (slot.position === 'in_article') res.inArticle.push({ slot, html });
    else if (slot.position === 'list') {
      if (!res.list) res.list = { html, every: Math.max(2, slot.repeat_every || 4), max: Math.max(1, slot.max_count || 1) };
    } else if (direct && res.slots[slot.position]) continue; // one direct unit per position
    else res.slots[slot.position] = (res.slots[slot.position] ?? '') + html;
    if (direct) res.direct = true;
    else res.script = true;
  }
  if (SHOW_AD_PLACEHOLDERS) fillPlaceholders(res, page, d.lang);
  return res;
}

/**
 * House units ("Ruang iklan tersedia") in every position that has no AdSense or direct unit on this page, linking to
 * the media kit. Shows where the ad units sit before AdSense is approved or a campaign is sold; a real unit in a
 * position replaces its placeholder automatically. Set to false to leave empty positions empty again.
 */
const SHOW_AD_PLACEHOLDERS = true;

/** Positions shown per page type (same as the media kit: leaderboard on home and channel pages only). */
const PLACEHOLDER_POSITIONS: Record<AdPage, AdPosition[]> = {
  home: ['header', 'sidebar', 'list'],
  category: ['header', 'sidebar', 'list'],
  article: ['in_article', 'sidebar', 'article_end', 'after_related'],
};

/** Size shown on the placeholder, the anchor of the matching card on /pasang-iklan, and devices. */
const PLACEHOLDER_INFO: Record<AdPosition, { size: string; anchor: string; devices: 'all' | 'desktop' }> = {
  header: { size: '970×90', anchor: 'leaderboard', devices: 'desktop' },
  sidebar: { size: '300×600', anchor: 'sidebar', devices: 'desktop' },
  in_article: { size: '336×280', anchor: 'in-article', devices: 'all' },
  article_end: { size: '728×90 · 300×250', anchor: 'article-end', devices: 'all' },
  after_related: { size: '728×90 · 300×250', anchor: 'article-end', devices: 'all' },
  list: { size: 'Native 16:9', anchor: 'in-feed', devices: 'all' },
};

function placeholderHtml(position: AdPosition, lang: Lang): string {
  const { size, anchor, devices } = PLACEHOLDER_INFO[position];
  const en = lang === 'en';
  const title = en ? 'Ad space available' : 'Ruang iklan tersedia';
  const text = en ? 'Your brand could be here.' : 'Merek Anda bisa tampil di sini.';
  const cta = en ? 'Advertise here →' : 'Pasang iklan →';
  return (
    `<div class="ad ad--${position} ad--house" data-devices="${devices}">` +
    `<a class="ad-house" href="${ADVERTISE_PATH}#${anchor}">` +
    `<span class="ad-house__size">${size}</span><b>${title}</b><span class="ad-house__text">${text}</span>` +
    `<span class="ad-house__cta">${cta}</span></a></div>`
  );
}

function fillPlaceholders(res: PageAds, page: AdPage, lang: Lang): void {
  for (const pos of PLACEHOLDER_POSITIONS[page]) {
    if (pos === 'in_article') {
      if (res.inArticle.length) continue;
      // Only paragraph / repeat_every / max_count are read by planInArticleAds.
      const slot = { position: 'in_article', paragraph: 2, repeat_every: 0, max_count: 1 } as AdSlot;
      res.inArticle.push({ slot, html: placeholderHtml(pos, lang) });
    } else if (pos === 'list') {
      if (!res.list) res.list = { html: placeholderHtml(pos, lang), every: 5, max: 2 };
    } else if (!res.slots[pos]) {
      res.slots[pos] = placeholderHtml(pos, lang);
    }
  }
}

interface LiveArticles {
  articlePath: RegExp;
  sections: Set<string>;
  known: Set<string>;
}
const liveArticles = new WeakMap<SiteData, LiveArticles>();
const liveArticlesOf = (d: SiteData): LiveArticles => {
  let v = liveArticles.get(d);
  if (!v) {
    const prefix = d.prefix.replace(/\//g, '\\/');
    v = {
      articlePath: new RegExp(`^${prefix}\\/([a-z0-9-]+)\\/[a-z0-9-]+\\/?$`),
      sections: new Set(d.categories.map((c) => c.slug)),
      known: new Set([...d.posts.map((p) => p.url), ...d.topics.map((t) => t.url), ...d.redirects.map((r) => r.from_path)]),
    };
    liveArticles.set(d, v);
  }
  return v;
};

/**
 * Links to an article that is not live yet (scheduled, draft, or removed) are rendered as plain text, so an article can
 * link to a guide scheduled for later: the link appears by itself on the build that publishes the target.
 * Only paths shaped like an article (/{kanal}/{slug}, /en/{section}/{slug}) are touched; redirects count as live.
 * An English article may link to an Indonesian one (its translation keeps the original links), so the English edition
 * also checks Indonesian article paths against the Indonesian edition.
 */
export function unlinkMissing(d: SiteData, html: string): string {
  const editions = (d.lang === 'en' ? [d, getData('id')] : [d]).map(liveArticlesOf);
  return html.replace(/<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (whole, href: string, text: string) => {
    const path = href.split(/[?#]/)[0];
    for (const e of editions) {
      const m = path.match(e.articlePath);
      if (m && e.sections.has(m[1])) return e.known.has(path.replace(/\/$/, '')) ? whole : text;
    }
    return whole;
  });
}

/** Article body with in-article ads placed by the revenue/density rules in planInArticleAds. */
export function articleHtml(d: SiteData, post: Post, ads: PageAds): string {
  let html = unlinkMissing(d, renderArticleBody(post.rawHtml, { mediaBase: d.mediaBase, lang: post.lang, sponsored: post.sponsored, siteUrl: d.settings.site.url }));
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
    ...(d.pages.find((p) => p.key === 'redaksi') ? { masthead: absolute(d, d.pages.find((p) => p.key === 'redaksi')!.url) } : {}),
    ...(d.pages.find((p) => p.key === 'kebijakan-koreksi')
      ? { correctionsPolicy: absolute(d, d.pages.find((p) => p.key === 'kebijakan-koreksi')!.url) }
      : {}),
  };
}
