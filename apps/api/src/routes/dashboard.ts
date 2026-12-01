import { Hono } from 'hono';
import { mediaUrl } from '@gameriz/shared';
import type { AppEnv } from '../env';
import { hasRole } from '../auth';
import { parseJson } from '../db';

// One request for the CMS home screen: counts, what needs action, recent work, and AdSense readiness.
const dashboard = new Hono<AppEnv>();

// Placeholder text seeded in migration 0001; a page still containing it has not been written yet.
const PLACEHOLDER_RE = /^<p>(Isi |Tempel teks)/;
const REQUIRED_PAGES = ['tentang', 'redaksi', 'kontak', 'kebijakan-privasi', 'disclaimer', 'pedoman-media-siber'];

dashboard.get('/', async (c) => {
  const env = c.env;
  const user = c.get('user');
  const isEditor = hasRole(user, 'editor');
  const own = isEditor ? '' : 'AND p.author_id = ?';
  const ownArgs = isEditor ? [] : [user.id];
  const base = env.MEDIA_BASE_URL;

  const listSql = (where: string, order: string, limit: number) =>
    `SELECT p.id, p.title, p.status, p.published_at, p.saved_at, u.name AS author_name, c.name AS category_name, m.key AS media_key
       FROM posts p LEFT JOIN users u ON u.id = p.author_id LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN media m ON m.id = p.featured_media_id
      WHERE ${where} ${own} ORDER BY ${order} LIMIT ${limit}`;

  const [counts, review, drafts, scheduled, recent, build, settingsRows, pages, published30, aiUsed] = await Promise.all([
    env.DB.prepare(`SELECT status, COUNT(*) AS n FROM posts p WHERE 1=1 ${own} GROUP BY status`).bind(...ownArgs).all<{ status: string; n: number }>(),
    env.DB.prepare(listSql("p.status = 'review'", 'p.saved_at DESC', 8)).bind(...ownArgs).all(),
    env.DB.prepare(listSql("p.status = 'draft'", 'p.saved_at DESC', 6)).bind(...ownArgs).all(),
    env.DB.prepare(listSql("p.status = 'scheduled'", 'p.published_at ASC', 6)).bind(...ownArgs).all(),
    env.DB.prepare(listSql("p.status = 'published'", 'p.published_at DESC', 6)).bind(...ownArgs).all(),
    env.DB.prepare('SELECT reason, status, message, created_at FROM build_jobs ORDER BY id DESC LIMIT 1').first(),
    env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('adsense', 'seo')").all<{ key: string; value: string }>(),
    env.DB.prepare('SELECT slug, title, published, content_html FROM pages').all<{ slug: string; title: string; published: number; content_html: string }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'published' AND published_at >= ?")
      .bind(new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()).first<{ n: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM ai_jobs WHERE user_id = ? AND created_at >= ? AND status != 'failed'")
      .bind(user.id, new Date(Date.now() - 24 * 3600 * 1000).toISOString()).first<{ n: number }>()
      .catch(() => ({ n: 0 })),
  ]);

  const withThumb = (rows: Record<string, unknown>[]) =>
    rows.map(({ media_key, ...r }) => ({ ...r, thumb: media_key ? mediaUrl(base, String(media_key), 400) : null }));
  const settings = Object.fromEntries(settingsRows.results.map((r) => [r.key, parseJson<Record<string, unknown>>(r.value, {})]));
  const adsense = (settings.adsense ?? {}) as { publisher_id?: string; kill_switch?: boolean };
  const seo = (settings.seo ?? {}) as { google_site_verification?: string };
  const byStatus = Object.fromEntries(counts.results.map((r) => [r.status, r.n]));
  const publishedTotal = Number(byStatus.published ?? 0);

  // AdSense readiness, from the PRD: original content volume, required pages, Search Console, ads.txt.
  const pageBySlug = new Map(pages.results.map((p) => [p.slug, p]));
  const readiness = [
    { label: `Artikel orisinal terbit: ${publishedTotal}/30`, ok: publishedTotal >= 30, link: '#/posts' },
    ...REQUIRED_PAGES.map((slug) => {
      const p = pageBySlug.get(slug);
      const ok = !!p && !!p.published && p.content_html.length > 300 && !PLACEHOLDER_RE.test(p.content_html);
      return { label: `Halaman ${p?.title ?? slug} sudah diisi`, ok, link: '#/pages' };
    }),
    { label: 'Publisher ID AdSense diisi (ads.txt otomatis)', ok: !!adsense.publisher_id, link: '#/ads' },
    { label: 'Search Console terverifikasi', ok: !!seo.google_site_verification, link: '#/settings' },
  ];

  return c.json({
    counts: { draft: 0, review: 0, scheduled: 0, published: 0, ...byStatus },
    published_last_30_days: published30?.n ?? 0,
    review: withThumb(review.results),
    drafts: withThumb(drafts.results),
    scheduled: withThumb(scheduled.results),
    recent: withThumb(recent.results),
    build,
    ads: { publisher_id: adsense.publisher_id ?? '', kill_switch: adsense.kill_switch !== false },
    ai: {
      available: !!env.AI || !!env.ANTHROPIC_API_KEY,
      used: aiUsed?.n ?? 0,
      limit: Number(env.AI_DAILY_LIMIT) || 20,
    },
    readiness: isEditor ? readiness : [],
  });
});

export default dashboard;
