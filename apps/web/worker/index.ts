// Public-site Worker. Static files are served by Workers Static Assets *without* invoking this code;
// it only runs when no file matches the URL. Three jobs:
//  1. Fallback: a just-published article whose static page is not built yet is rendered from D1.
//  2. Redirects added after the last build (and beyond the static _redirects limit) are served from D1.
//  3. Real 404s are logged to D1 (CMS-10) and answered with the static 404 page.
import { escapeHtml, formatDateId, mediaSrcset, mediaUrl, renderArticleBody } from '@gameriz/shared';

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA_BASE_URL: string;
  SITE_URL: string;
}

const ARTICLE_RE = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

interface Row {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content_html: string;
  published_at: string;
  updated_at: string | null;
  meta_title: string;
  meta_description: string;
  canonical_url: string;
  noindex: number;
  featured_alt: string;
  featured_credit: string;
  cat_name: string;
  cat_slug: string;
  cat_disclaimer: string;
  author_name: string;
  author_slug: string;
  media_key: string | null;
  media_w: number | null;
  media_h: number | null;
}

async function siteName(env: Env): Promise<string> {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<{ value: string }>();
  try {
    return (r && JSON.parse(r.value).name) || 'Gameriz';
  } catch {
    return 'Gameriz';
  }
}

async function renderArticle(env: Env, cat: string, slug: string): Promise<Response | null> {
  const now = new Date().toISOString();
  const p = await env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.content_html, p.published_at, p.updated_at, p.meta_title, p.meta_description,
            p.canonical_url, p.noindex, p.featured_alt, p.featured_credit,
            c.name AS cat_name, c.slug AS cat_slug, c.disclaimer AS cat_disclaimer,
            u.name AS author_name, u.slug AS author_slug, m.key AS media_key, m.width AS media_w, m.height AS media_h
       FROM posts p
       JOIN categories c ON c.id = p.category_id
       JOIN users u ON u.id = p.author_id
       LEFT JOIN media m ON m.id = p.featured_media_id
      WHERE p.slug = ? AND c.slug = ? AND (p.status = 'published' OR (p.status = 'scheduled' AND p.published_at <= ?))`,
  ).bind(slug, cat, now).first<Row>();
  if (!p) return null;

  const site = env.SITE_URL.replace(/\/$/, '');
  const name = await siteName(env);
  const e = escapeHtml;
  const url = `${site}/${p.cat_slug}/${p.slug}`;
  const desc = p.meta_description || p.excerpt;
  const body = renderArticleBody(p.content_html, { mediaBase: env.MEDIA_BASE_URL });
  const img = p.media_key
    ? `<figure class="article__figure"><img src="${mediaUrl(env.MEDIA_BASE_URL, p.media_key, 800)}" srcset="${mediaSrcset(env.MEDIA_BASE_URL, p.media_key, [400, 800, 1600])}" sizes="(max-width: 760px) 100vw, 720px" width="${p.media_w}" height="${p.media_h}" alt="${e(p.featured_alt)}" fetchpriority="high">${p.featured_credit ? `<figcaption>${e(p.featured_credit)}</figcaption>` : ''}</figure>`
    : '';
  const ogImage = p.media_key ? mediaUrl(env.MEDIA_BASE_URL, p.media_key, 1600) : `${site}/og/default.png`;
  const updated = p.updated_at || p.published_at;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: p.title.slice(0, 110),
    datePublished: p.published_at,
    dateModified: updated,
    image: [ogImage],
    author: [{ '@type': 'Person', name: p.author_name, url: `${site}/penulis/${p.author_slug}` }],
    publisher: { '@type': 'Organization', name },
    mainEntityOfPage: url,
  };

  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(p.meta_title || p.title)} | ${e(name)}</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${e(p.canonical_url || url)}">
<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<meta property="og:type" content="article"><meta property="og:title" content="${e(p.title)}">
<meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${e(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/barlow-condensed-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles/site.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
${body.includes('data-embed-provider') ? '<script defer src="/scripts/site.js"></script>' : ''}
</head><body>
<header class="masthead"><div class="wrap masthead__bar"><a href="/" class="logo"><span class="logo__word">${e(name)}</span><span class="logo__dot"></span></a></div></header>
<main class="wrap"><article class="article">
<nav class="breadcrumb"><ol><li><a href="/">Beranda</a></li><li><a href="/${p.cat_slug}">${e(p.cat_name)}</a></li></ol></nav>
<a class="kicker kicker--chip" href="/${p.cat_slug}">${e(p.cat_name)}</a>
<h1 class="article__title">${e(p.title)}</h1>
${p.excerpt ? `<p class="article__lead">${e(p.excerpt)}</p>` : ''}
<div class="article__meta"><span>Oleh <a href="/penulis/${p.author_slug}">${e(p.author_name)}</a></span>
<span>Terbit <time datetime="${p.published_at}">${formatDateId(p.published_at)}</time></span></div>
<div class="share"><a class="share__btn share__btn--wa" href="https://wa.me/?text=${encodeURIComponent(p.title + ' ' + url + '?utm_source=whatsapp&utm_medium=social')}" target="_blank" rel="noopener nofollow">WhatsApp</a></div>
${img}
<div class="article__body prose">${body}</div>
${p.cat_disclaimer ? `<p class="disclaimer">${e(p.cat_disclaimer)}</p>` : ''}
</article></main>
<footer class="footer"><div class="wrap footer__legal"><a href="/">${e(name)}</a></div></footer>
</body></html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Gameriz-Fallback': '1' },
  });
}

/** Only log paths that look like real URLs; bot probes (.php, wp-admin, .env) would waste D1 writes. */
function worthLogging(path: string): boolean {
  return path.length <= 200 && /^\/[a-z0-9\-/]*$/i.test(path) && !/(wp-|xmlrpc|admin|\.env|cgi-bin)/i.test(path);
}

async function notFound(req: Request, env: Env, ctx: ExecutionContext, path: string): Promise<Response> {
  if (worthLogging(path)) {
    ctx.waitUntil(
      env.DB.prepare(
        `INSERT INTO not_found_log (path, hits, last_seen) VALUES (?, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT(path) DO UPDATE SET hits = hits + 1, last_seen = excluded.last_seen`,
      ).bind(path).run().catch(() => {}),
    );
  }
  const page = await env.ASSETS.fetch(new Request(new URL('/404', req.url)));
  return new Response(page.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

    const cache = caches.default;
    const cacheKey = new Request(url.origin + path, { method: 'GET' });
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const m = path.match(ARTICLE_RE);
    if (m && m[1] !== 'tag' && m[1] !== 'penulis') {
      const res = await renderArticle(env, m[1], m[2]);
      if (res) {
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
      }
    }

    const r = await env.DB.prepare('SELECT to_path, status_code FROM redirects WHERE from_path = ?').bind(path).first<{ to_path: string; status_code: number }>();
    if (r) {
      const target = r.to_path.startsWith('http') ? r.to_path : url.origin + r.to_path + url.search;
      return Response.redirect(target, r.status_code === 302 ? 302 : 301);
    }

    return notFound(req, env, ctx, path);
  },
} satisfies ExportedHandler<Env>;
