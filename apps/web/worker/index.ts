// Public-site Worker. Static files are served by Workers Static Assets *without* invoking this code;
// it only runs when no file matches the URL. Five jobs:
//  1. Fallback: a just-published article whose static page is not built yet is rendered from D1
//     (Indonesian /{kanal}/{slug} and English /en/{section}/{slug}).
//  2. Redirects added after the last build (and beyond the static _redirects limit) are served from D1.
//  3. Real 404s are logged to D1 (CMS-10) and answered with the static 404 page (/en/404 for English URLs).
//  4. POST /api/game-email: the email a player gives after 5 minutes on /game-online is stored in D1 (game_emails).
//  5. POST /api/ad-event: views and clicks of the sponsor ads on /game-online, counted per day in D1 (ad_events).
//  Paths with repeated slashes ("//game/x") are first 301-redirected to their single-slash form.
import {
  SPONSOR_SLOTS, escapeHtml, formatDate, jsonForScript, mediaSrcset, mediaUrl, renderArticleBody, safeHttpUrl, type Lang,
} from '@gameriz/shared';

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA_BASE_URL: string;
  SITE_URL: string;
}

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const ARTICLE_RE = new RegExp(`^/(${SLUG})/(${SLUG})$`);
const ARTICLE_EN_RE = new RegExp(`^/en/(${SLUG})/(${SLUG})$`);

// Same security headers as the static files (scripts/postbuild.mjs writes them to _headers).
const SECURITY_HEADERS: [string, string][] = [
  ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains'],
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; upgrade-insecure-requests"],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), payment=(), serial=(), hid=()'],
  ['Cross-Origin-Opener-Policy', 'same-origin-allow-popups'],
];

function secure(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of SECURITY_HEADERS) out.headers.set(k, v);
  return out;
}

interface Row {
  id: number;
  title: string;
  slug: string;
  sponsored?: number;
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
  /** The same article in the other language (path), if any. */
  alt_path: string | null;
}

async function siteName(env: Env): Promise<string> {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<{ value: string }>();
  try {
    return (r && JSON.parse(r.value).name) || 'Gameriz';
  } catch {
    return 'Gameriz';
  }
}

const PUBLIC = `(p.status = 'published' OR (p.status = 'scheduled' AND p.published_at <= ?))`;

async function findId(env: Env, cat: string, slug: string): Promise<Row | null> {
  return env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.content_html, p.published_at, p.updated_at, p.meta_title, p.meta_description,
            p.canonical_url, p.noindex, p.sponsored, p.featured_alt, p.featured_credit,
            c.name AS cat_name, c.slug AS cat_slug, c.disclaimer AS cat_disclaimer,
            u.name AS author_name, u.slug AS author_slug, m.key AS media_key, m.width AS media_w, m.height AS media_h,
            (SELECT '/en/' || (CASE WHEN c.slug_en != '' THEN c.slug_en ELSE c.slug END) || '/' || t.slug FROM post_translations t
              WHERE t.post_id = p.id AND t.lang = 'en' AND t.enabled = 1 AND t.slug != '') AS alt_path
       FROM posts p
       JOIN categories c ON c.id = p.category_id AND c.active = 1
       JOIN users u ON u.id = p.author_id
       LEFT JOIN media m ON m.id = p.featured_media_id
      WHERE p.slug = ? AND c.slug = ? AND ${PUBLIC}`,
  ).bind(slug, cat, new Date().toISOString()).first<Row>();
}

async function findEn(env: Env, cat: string, slug: string): Promise<Row | null> {
  return env.DB.prepare(
    `SELECT p.id, t.title, t.slug, t.excerpt, t.content_html, p.published_at, COALESCE(t.updated_at, p.published_at) AS updated_at,
            t.meta_title, t.meta_description, '' AS canonical_url, p.noindex, p.sponsored,
            CASE WHEN t.featured_alt != '' THEN t.featured_alt ELSE p.featured_alt END AS featured_alt, p.featured_credit,
            CASE WHEN c.name_en != '' THEN c.name_en ELSE c.name END AS cat_name,
            CASE WHEN c.slug_en != '' THEN c.slug_en ELSE c.slug END AS cat_slug,
            CASE WHEN c.disclaimer_en != '' THEN c.disclaimer_en ELSE c.disclaimer END AS cat_disclaimer,
            u.name AS author_name, u.slug AS author_slug, m.key AS media_key, m.width AS media_w, m.height AS media_h,
            '/' || c.slug || '/' || p.slug AS alt_path
       FROM post_translations t
       JOIN posts p ON p.id = t.post_id
       JOIN categories c ON c.id = p.category_id AND c.active = 1
       JOIN users u ON u.id = p.author_id
       LEFT JOIN media m ON m.id = p.featured_media_id
      WHERE t.lang = 'en' AND t.enabled = 1 AND t.slug = ? AND (CASE WHEN c.slug_en != '' THEN c.slug_en ELSE c.slug END) = ?
        AND t.title != '' AND t.content_html != '' AND ${PUBLIC}`,
  ).bind(slug, cat, new Date().toISOString()).first<Row>();
}

const TEXT = {
  id: { home: 'Beranda', by: 'Oleh', published: 'Terbit', other: 'Read in English', share: 'WhatsApp' },
  en: { home: 'Home', by: 'By', published: 'Published', other: 'Baca dalam Bahasa Indonesia', share: 'WhatsApp' },
};

/** Versioned URLs of the public/ CSS and JS (written by scripts/postbuild.mjs), read once per isolate. */
let assetMap: Promise<Record<string, string>> | null = null;
function assetUrls(env: Env, origin: string): Promise<Record<string, string>> {
  assetMap ??= env.ASSETS.fetch(new Request(origin + '/assets.json'))
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
    .catch(() => ({}));
  return assetMap;
}

async function renderArticle(env: Env, lang: Lang, p: Row, origin: string): Promise<Response> {
  const assets = await assetUrls(env, origin);
  const css = assets['/styles/site.css'] ?? '/styles/site.css';
  const siteJs = assets['/scripts/site.js'] ?? '/scripts/site.js';
  const site = env.SITE_URL.replace(/\/$/, '');
  const name = await siteName(env);
  const e = escapeHtml;
  const tx = TEXT[lang];
  const prefix = lang === 'en' ? '/en' : '';
  const home = lang === 'en' ? '/en' : '/';
  const authorPath = lang === 'en' ? `/en/author/${p.author_slug}` : `/penulis/${p.author_slug}`;
  const url = `${site}${prefix}/${p.cat_slug}/${p.slug}`;
  const canonical = (lang === 'id' && safeHttpUrl(p.canonical_url, { httpsOnly: true })) || url;
  const desc = p.meta_description || p.excerpt;
  const body = renderArticleBody(p.content_html, { mediaBase: env.MEDIA_BASE_URL, lang, sponsored: !!p.sponsored, siteUrl: env.SITE_URL });
  const img = p.media_key
    ? `<figure class="article__figure"><img src="${mediaUrl(env.MEDIA_BASE_URL, p.media_key, 800)}" srcset="${mediaSrcset(env.MEDIA_BASE_URL, p.media_key, [400, 800, 1600])}" sizes="(max-width: 760px) 100vw, 720px" width="${Number(p.media_w) || 1600}" height="${Number(p.media_h) || 900}" alt="${e(p.featured_alt)}" fetchpriority="high">${p.featured_credit ? `<figcaption>${e(p.featured_credit)}</figcaption>` : ''}</figure>`
    : '';
  const ogImage = p.media_key ? mediaUrl(env.MEDIA_BASE_URL, p.media_key, 1600) : `${site}/og/default.png`;
  const updated = p.updated_at || p.published_at;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: p.title.slice(0, 110),
    datePublished: p.published_at,
    dateModified: updated,
    inLanguage: lang === 'en' ? 'en-US' : 'id-ID',
    image: [ogImage],
    author: [{ '@type': 'Person', name: p.author_name, url: `${site}${authorPath}` }],
    publisher: { '@type': 'Organization', name },
    mainEntityOfPage: url,
  };
  const other = lang === 'en' ? 'id' : 'en';
  const alt = p.alt_path
    ? `<link rel="alternate" hreflang="${lang}" href="${e(url)}"><link rel="alternate" hreflang="${other}" href="${e(site + p.alt_path)}">` +
      `<link rel="alternate" hreflang="x-default" href="${e(lang === 'id' ? url : site + p.alt_path)}">`
    : '';

  const html = `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(p.meta_title || p.title)} | ${e(name)}</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${e(canonical)}">${alt}
<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<meta property="og:type" content="article"><meta property="og:title" content="${e(p.title)}">
<meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${e(url)}"><meta property="og:image" content="${e(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/barlow-condensed-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${css}">
<script type="application/ld+json">${jsonForScript(ld)}</script>
${body.includes('data-embed-provider') ? `<script defer src="${siteJs}"></script>` : ''}
</head><body>
<header class="masthead"><div class="wrap masthead__bar"><a href="${home}" class="logo"><span class="logo__word">${e(name)}</span><span class="logo__dot"></span></a></div></header>
<main class="wrap"><article class="article">
<nav class="breadcrumb"><ol><li><a href="${home}">${tx.home}</a></li><li><a href="${prefix}/${p.cat_slug}">${e(p.cat_name)}</a></li></ol></nav>
<a class="kicker kicker--chip" href="${prefix}/${p.cat_slug}">${e(p.cat_name)}</a>
<h1 class="article__title">${e(p.title)}</h1>
${p.excerpt ? `<p class="article__lead">${e(p.excerpt)}</p>` : ''}
<div class="article__meta"><span>${tx.by} <a href="${authorPath}">${e(p.author_name)}</a></span>
<span>${tx.published} <time datetime="${e(p.published_at)}">${formatDate(p.published_at, lang)}</time></span></div>
<div class="share"><a class="share__btn share__btn--wa" href="https://wa.me/?text=${encodeURIComponent(p.title + ' ' + url + '?utm_source=whatsapp&utm_medium=social')}" target="_blank" rel="noopener nofollow">${tx.share}</a></div>
${p.alt_path ? `<p class="lang-note"><a href="${e(p.alt_path)}" hreflang="${other}" lang="${other}">${tx.other} →</a></p>` : ''}
${img}
<div class="article__body prose">${body}</div>
${p.cat_disclaimer ? `<p class="disclaimer">${e(p.cat_disclaimer)}</p>` : ''}
</article></main>
<footer class="footer"><div class="wrap footer__legal"><a href="${home}">${e(name)}</a></div></footer>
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
  const page = await env.ASSETS.fetch(new Request(new URL(path.startsWith('/en/') ? '/en/404' : '/404', req.url)));
  return new Response(page.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
}

// ----- /api/game-email (email gate on /game-online)

const EMAIL_RE = /^[^\s@"'<>()[\],;:\\]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
/** Max saved emails per IP per hour: stops a script from filling the table, never bothers a real player. */
const EMAILS_PER_IP_HOUR = 5;

function json(body: unknown, status = 200): Response {
  return secure(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }));
}

/** SHA-256 of the IP (with the site as salt): enough for rate limiting, without keeping the address itself. */
async function ipHash(ip: string, salt: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + ip));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function saveGameEmail(req: Request, env: Env, url: URL): Promise<Response> {
  // Only the site's own pages may post (blocks other sites from submitting on a visitor's behalf).
  if (req.headers.get('Origin') !== url.origin) return json({ error: 'Permintaan tidak diizinkan.' }, 403);
  if (!(req.headers.get('Content-Type') ?? '').startsWith('application/json')) return json({ error: 'Format tidak didukung.' }, 415);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: 'Permintaan terlalu besar.' }, 413);
  let b: { email?: unknown; consent?: unknown; game?: unknown; seconds?: unknown; website?: unknown };
  try {
    b = JSON.parse(raw);
  } catch {
    return json({ error: 'Format tidak valid.' }, 400);
  }
  // Honeypot: the hidden "website" field is only ever filled by bots. Answer OK so they do not retry.
  if (typeof b.website === 'string' && b.website.trim()) return json({ ok: true });
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json({ error: 'Alamat email tidak valid.' }, 400);
  if (b.consent !== true) return json({ error: 'Persetujuan wajib dicentang.' }, 400);
  const game = typeof b.game === 'string' && /^[a-z0-9-]{1,60}$/.test(b.game) ? b.game : '';
  const seconds = Math.max(0, Math.min(10_000_000, Math.round(Number(b.seconds) || 0)));
  const hash = await ipHash(req.headers.get('CF-Connecting-IP') ?? '', env.SITE_URL);

  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM game_emails WHERE ip_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')",
  ).bind(hash).first<{ n: number }>();
  if ((recent?.n ?? 0) >= EMAILS_PER_IP_HOUR) return json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);

  // An email already on the list is fine (another browser, cleared data): the player just continues.
  await env.DB.prepare(
    `INSERT INTO game_emails (email, game, play_seconds, consent_at, ip_hash) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?)
     ON CONFLICT(email) DO NOTHING`,
  ).bind(email, game, seconds, hash).run();
  return json({ ok: true });
}

// ----- /api/ad-event (sponsor ads on /game-online)

/**
 * One view or click of a sponsor ad. Sent with navigator.sendBeacon (Content-Type text/plain), so it never delays the page.
 * Counts are a report for the advertiser, not billing-grade: the browser dedupes views per page load, and requests from
 * other origins are refused. Nothing about the visitor is stored.
 */
async function saveAdEvent(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.headers.get('Origin') !== url.origin) return secure(new Response(null, { status: 403 }));
  const raw = await req.text();
  if (raw.length > 300) return secure(new Response(null, { status: 413 }));
  let b: { slot?: unknown; ev?: unknown; campaign?: unknown };
  try {
    b = JSON.parse(raw);
  } catch {
    return secure(new Response(null, { status: 400 }));
  }
  const slot = String(b.slot ?? '');
  if (!(SPONSOR_SLOTS as readonly string[]).includes(slot) || (b.ev !== 'view' && b.ev !== 'click')) return secure(new Response(null, { status: 400 }));
  const campaign = String(b.campaign ?? '').replace(/[^\w .-]/g, '').slice(0, 60);
  const col = b.ev === 'view' ? 'views' : 'clicks';
  await env.DB.prepare(
    `INSERT INTO ad_events (day, campaign, slot, ${col}) VALUES (date('now', '+7 hours'), ?, ?, 1)
     ON CONFLICT(day, campaign, slot) DO UPDATE SET ${col} = ${col} + 1`,
  ).bind(campaign, slot).run();
  return secure(new Response(null, { status: 204 }));
}

/** Redirect targets from D1 are re-checked here: a site path (never "//host") or an absolute http(s) URL. */
function redirectTarget(to: string, url: URL): string | null {
  if (/^https?:/i.test(to)) return safeHttpUrl(to) || null;
  if (/^\/(?![/\\])[^\s\\]*$/.test(to)) return url.origin + to + url.search;
  return null;
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/game-email') {
      if (req.method !== 'POST') return secure(new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } }));
      return saveGameEmail(req, env, url).catch(() => json({ error: 'Gagal menyimpan. Coba lagi.' }, 500));
    }
    if (url.pathname === '/api/ad-event') {
      if (req.method !== 'POST') return secure(new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } }));
      return saveAdEvent(req, env, url).catch(() => secure(new Response(null, { status: 500 })));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return secure(new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } }));
    }
    if (url.pathname.length > 1000) return secure(new Response('URI too long', { status: 414 }));
    // "//game/x" (old links, typos) -> 301 to "/game/x", so one redirect rule covers both. The collapsed path
    // always starts with a single "/", so the Location can never point at another host.
    if (/\/{2,}/.test(url.pathname)) {
      const clean = url.pathname.replace(/\/{2,}/g, '/');
      return secure(Response.redirect(url.origin + (clean.length > 1 ? clean.replace(/\/$/, '') : clean) + url.search, 301));
    }
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

    // Fallback pages AND 404s are cached for 60 s at the edge, so bots probing random URLs cannot turn every
    // request into D1 reads. Query strings are ignored for the cache key (?utm_... must not bypass it).
    const cache = caches.default;
    const cacheKey = new Request(url.origin + path, { method: 'GET' });
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const en = path.match(ARTICLE_EN_RE);
    const id = en ? null : path.match(ARTICLE_RE);
    let row: Row | null = null;
    if (en && en[1] !== 'author') row = await findEn(env, en[1], en[2]);
    else if (id && id[1] !== 'tag' && id[1] !== 'penulis' && id[1] !== 'en' && id[1] !== 'kalkulator' && id[1] !== 'game-online' && id[1] !== 'hero-ml') row = await findId(env, id[1], id[2]);
    if (row) {
      const res = secure(await renderArticle(env, en ? 'en' : 'id', row, url.origin));
      ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }

    const r = await env.DB.prepare('SELECT to_path, status_code FROM redirects WHERE from_path = ?').bind(path).first<{ to_path: string; status_code: number }>();
    const target = r ? redirectTarget(r.to_path, url) : null;
    if (r && target) return secure(Response.redirect(target, r.status_code === 302 ? 302 : 301));

    const res = secure(await notFound(req, env, ctx, path));
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  },
} satisfies ExportedHandler<Env>;
