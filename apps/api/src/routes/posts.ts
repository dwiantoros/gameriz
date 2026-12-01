import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isValidSlug, mediaUrl, postPath, slugify, type PostStatus } from '@gameriz/shared';
import type { AppEnv, CurrentUser, Env } from '../env';
import { hasRole } from '../auth';
import { cleanHtml } from '../sanitize';
import { triggerBuild } from '../build';
import { addRedirect, nowIso, uniqueSlug } from '../db';

const posts = new Hono<AppEnv>();

interface PostRow {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content_json: string;
  content_html: string;
  status: PostStatus;
  author_id: number;
  category_id: number | null;
  featured_media_id: number | null;
  featured_alt: string;
  featured_credit: string;
  published_at: string | null;
  updated_at: string | null;
  meta_title: string;
  meta_description: string;
  og_media_id: number | null;
  canonical_url: string;
  noindex: number;
  disable_ads: number;
  focus_keyword: string;
  sources: string;
  key_points: string;
  social_json: string;
  created_at: string;
  saved_at: string;
}

const MAX_REVISIONS = 30;

async function loadPost(env: Env, id: number): Promise<PostRow> {
  const row = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<PostRow>();
  if (!row) throw new HTTPException(404, { message: 'Artikel tidak ditemukan.' });
  return row;
}

function canEdit(user: CurrentUser, post: PostRow): boolean {
  if (hasRole(user, 'editor')) return true;
  return post.author_id === user.id && (post.status === 'draft' || post.status === 'review');
}

async function categorySlug(env: Env, id: number | null): Promise<string | null> {
  if (!id) return null;
  const r = await env.DB.prepare('SELECT slug FROM categories WHERE id = ?').bind(id).first<{ slug: string }>();
  return r?.slug ?? null;
}

async function setTags(env: Env, postId: number, names: string[]): Promise<void> {
  const clean = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, 20);
  const stmts: D1PreparedStatement[] = [env.DB.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId)];
  for (const name of clean) {
    const slug = slugify(name);
    if (!slug) continue;
    stmts.push(env.DB.prepare('INSERT INTO tags (name, slug) VALUES (?, ?) ON CONFLICT(slug) DO NOTHING').bind(name, slug));
    stmts.push(
      env.DB.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) SELECT ?, id FROM tags WHERE slug = ?').bind(postId, slug),
    );
  }
  await env.DB.batch(stmts);
}

// ---------------------------------------------------------------------------

posts.get('/', async (c) => {
  const user = c.get('user');
  const { status, q, category, page } = c.req.query();
  const where: string[] = [];
  const args: unknown[] = [];
  if (!hasRole(user, 'editor')) {
    where.push('p.author_id = ?');
    args.push(user.id);
  }
  if (status) {
    where.push('p.status = ?');
    args.push(status);
  }
  if (category) {
    where.push('p.category_id = ?');
    args.push(Number(category));
  }
  if (q) {
    where.push('p.title LIKE ?');
    args.push(`%${q}%`);
  }
  const limit = 30;
  const offset = (Math.max(1, Number(page) || 1) - 1) * limit;
  const sql = `SELECT p.id, p.title, p.slug, p.status, p.published_at, p.saved_at, p.author_id,
      u.name AS author_name, c.name AS category_name, c.slug AS category_slug, m.key AS media_key,
      (SELECT 1 FROM ai_jobs j WHERE j.post_id = p.id LIMIT 1) AS ai
    FROM posts p
    LEFT JOIN users u ON u.id = p.author_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN media m ON m.id = p.featured_media_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY COALESCE(p.published_at, p.saved_at) DESC
    LIMIT ${limit + 1} OFFSET ${offset}`;
  // Counts per status for the tabs: same filters except the status itself.
  const countWhere: string[] = [];
  const countArgs: unknown[] = [];
  if (!hasRole(user, 'editor')) {
    countWhere.push('author_id = ?');
    countArgs.push(user.id);
  }
  if (category) {
    countWhere.push('category_id = ?');
    countArgs.push(Number(category));
  }
  if (q) {
    countWhere.push('title LIKE ?');
    countArgs.push(`%${q}%`);
  }
  const [{ results }, { results: countRows }] = await Promise.all([
    c.env.DB.prepare(sql).bind(...args).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT status, COUNT(*) AS n FROM posts ${countWhere.length ? 'WHERE ' + countWhere.join(' AND ') : ''} GROUP BY status`)
      .bind(...countArgs).all<{ status: string; n: number }>(),
  ]);
  const items = results.slice(0, limit).map(({ media_key, ...r }) => ({
    ...r,
    ai: !!r.ai,
    thumb: media_key ? mediaUrl(c.env.MEDIA_BASE_URL, String(media_key), 400) : null,
  }));
  const counts = Object.fromEntries(countRows.map((r) => [r.status, r.n]));
  return c.json({ items, hasMore: results.length > limit, counts });
});

posts.get('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const post = await loadPost(c.env, Number(c.req.param('id')));
  if (!hasRole(user, 'editor') && post.author_id !== user.id) throw new HTTPException(403, { message: 'Bukan artikel Anda.' });
  const [{ results: tags }, { results: revisions }, aiJob] = await Promise.all([
    c.env.DB.prepare('SELECT t.name FROM tags t JOIN post_tags pt ON pt.tag_id = t.id WHERE pt.post_id = ?').bind(post.id).all<{ name: string }>(),
    c.env.DB.prepare(
      'SELECT r.id, r.created_at, u.name AS saved_by FROM post_revisions r LEFT JOIN users u ON u.id = r.saved_by WHERE r.post_id = ? ORDER BY r.id DESC',
    ).bind(post.id).all(),
    c.env.DB.prepare('SELECT mode, input FROM ai_jobs WHERE post_id = ? LIMIT 1').bind(post.id).first<{ mode: string; input: string }>(),
  ]);
  return c.json({
    ...post,
    content_json: JSON.parse(post.content_json || '{}'),
    social: JSON.parse(post.social_json || '{}'),
    tags: tags.map((t) => t.name),
    revisions,
    ai_job: aiJob ?? null,
    can_edit: canEdit(user, post),
  });
});

posts.get('/:id{[0-9]+}/revisions/:rid{[0-9]+}', async (c) => {
  const user = c.get('user');
  const post = await loadPost(c.env, Number(c.req.param('id')));
  if (!canEdit(user, post)) throw new HTTPException(403, { message: 'Tidak bisa mengedit artikel ini.' });
  const rev = await c.env.DB.prepare('SELECT * FROM post_revisions WHERE id = ? AND post_id = ?')
    .bind(Number(c.req.param('rid')), post.id).first<{ title: string; excerpt: string; content_json: string; content_html: string }>();
  if (!rev) throw new HTTPException(404, { message: 'Revisi tidak ditemukan.' });
  return c.json({ ...rev, content_json: JSON.parse(rev.content_json) });
});

posts.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ title?: string }>().catch(() => ({} as { title?: string }));
  const title = (body.title ?? '').trim() || 'Artikel tanpa judul';
  const slug = await uniqueSlug(c.env, 'posts', slugify(title) || 'artikel');
  const row = await c.env.DB.prepare(
    "INSERT INTO posts (title, slug, author_id, status) VALUES (?, ?, ?, 'draft') RETURNING id",
  ).bind(title, slug, user.id).first<{ id: number }>();
  return c.json({ id: row!.id }, 201);
});

interface SaveBody {
  title: string;
  slug: string;
  excerpt: string;
  content_json: unknown;
  content_html: string;
  status: PostStatus;
  category_id: number | null;
  author_id?: number;
  tags: string[];
  featured_media_id: number | null;
  featured_alt: string;
  featured_credit: string;
  published_at: string | null;
  mark_updated: boolean;
  meta_title: string;
  meta_description: string;
  og_media_id: number | null;
  canonical_url: string;
  noindex: boolean;
  disable_ads: boolean;
  focus_keyword: string;
  sources: string;
  key_points: string;
  social: Record<string, string>;
}

posts.put('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const env = c.env;
  const old = await loadPost(env, Number(c.req.param('id')));
  if (!canEdit(user, old)) throw new HTTPException(403, { message: 'Tidak bisa mengedit artikel ini.' });
  const b = await c.req.json<SaveBody>();
  const isEditor = hasRole(user, 'editor');

  // --- status rules (CMS-3, CMS-6)
  let status: PostStatus = b.status;
  if (!['draft', 'review', 'scheduled', 'published'].includes(status)) throw new HTTPException(400, { message: 'Status tidak valid.' });
  if (!isEditor && (status === 'published' || status === 'scheduled')) {
    throw new HTTPException(403, { message: 'Penulis tidak bisa menerbitkan. Ajukan review ke Editor.' });
  }
  const now = nowIso();
  let publishedAt = b.published_at ? new Date(b.published_at).toISOString() : old.published_at;
  if (status === 'scheduled') {
    if (!publishedAt) throw new HTTPException(400, { message: 'Isi tanggal terbit untuk menjadwalkan.' });
    if (publishedAt <= now) status = 'published';
  }
  if (status === 'published') {
    if (!publishedAt || (old.status !== 'published' && !b.published_at)) publishedAt = now;
    if (publishedAt > now) status = 'scheduled';
  }

  // --- validation required before going public
  const title = (b.title ?? '').trim();
  if (!title) throw new HTTPException(400, { message: 'Judul wajib diisi.' });
  const goingPublic = status === 'published' || status === 'scheduled';
  if (goingPublic) {
    if (!b.category_id) throw new HTTPException(400, { message: 'Pilih kanal/kategori sebelum terbit.' });
    if (b.featured_media_id && !(b.featured_alt ?? '').trim()) {
      throw new HTTPException(400, { message: 'Alt text gambar utama wajib diisi.' });
    }
  }

  // --- slug
  let slug = slugify(b.slug || title);
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(env, 'posts', slug, old.id);

  // --- author: only editors can reassign
  const authorId = isEditor && b.author_id ? Number(b.author_id) : old.author_id;

  const html = cleanHtml(b.content_html ?? '');
  const contentJson = JSON.stringify(b.content_json ?? {});
  let updatedAt = old.updated_at;
  if (b.mark_updated && old.status === 'published') updatedAt = now;
  if (status === 'published' && !updatedAt) updatedAt = publishedAt;

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `UPDATE posts SET title=?, slug=?, excerpt=?, content_json=?, content_html=?, status=?, author_id=?, category_id=?,
        featured_media_id=?, featured_alt=?, featured_credit=?, published_at=?, updated_at=?, meta_title=?, meta_description=?,
        og_media_id=?, canonical_url=?, noindex=?, disable_ads=?, focus_keyword=?, sources=?, key_points=?, social_json=?, saved_at=?
       WHERE id=?`,
    ).bind(
      title, slug, (b.excerpt ?? '').trim(), contentJson, html, status, authorId, b.category_id || null,
      b.featured_media_id || null, (b.featured_alt ?? '').trim(), (b.featured_credit ?? '').trim(), publishedAt, updatedAt,
      (b.meta_title ?? '').trim(), (b.meta_description ?? '').trim(), b.og_media_id || null, (b.canonical_url ?? '').trim(),
      b.noindex ? 1 : 0, b.disable_ads ? 1 : 0, (b.focus_keyword ?? '').trim(), b.sources ?? '',
      (b.key_points ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6).join('\n'), JSON.stringify(b.social ?? {}),
      now, old.id,
    ),
  ];

  // CMS-11: keep a revision whenever the body or title changes.
  if (old.content_html !== html || old.title !== title || old.excerpt !== (b.excerpt ?? '').trim()) {
    stmts.push(
      env.DB.prepare(
        'INSERT INTO post_revisions (post_id, title, excerpt, content_json, content_html, saved_by) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(old.id, old.title, old.excerpt, old.content_json, old.content_html, user.id),
      env.DB.prepare(
        `DELETE FROM post_revisions WHERE post_id = ? AND id NOT IN
          (SELECT id FROM post_revisions WHERE post_id = ? ORDER BY id DESC LIMIT ${MAX_REVISIONS})`,
      ).bind(old.id, old.id),
    );
  }
  await env.DB.batch(stmts);
  await setTags(env, old.id, b.tags ?? []);

  // A public URL that changes gets a 301 (slug or channel change).
  if (old.status === 'published') {
    const [oldCat, newCat] = await Promise.all([categorySlug(env, old.category_id), categorySlug(env, b.category_id)]);
    if (oldCat && newCat) {
      const from = postPath(oldCat, old.slug);
      const to = postPath(newCat, slug);
      if (from !== to) await addRedirect(env, from, to);
    }
  }

  if (old.status === 'published' || status === 'published') {
    c.executionCtx.waitUntil(triggerBuild(env, `artikel #${old.id} ${status === 'published' ? 'disimpan' : 'ditarik'}`));
  }
  return c.json({ ok: true, status, slug, published_at: publishedAt, updated_at: updatedAt });
});

posts.delete('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const post = await loadPost(c.env, Number(c.req.param('id')));
  const allowed = hasRole(user, 'editor') || (post.author_id === user.id && post.status === 'draft');
  if (!allowed) throw new HTTPException(403, { message: 'Tidak bisa menghapus artikel ini.' });
  await c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run();
  if (post.status === 'published') c.executionCtx.waitUntil(triggerBuild(c.env, `artikel #${post.id} dihapus`));
  return c.json({ ok: true });
});

export default posts;
