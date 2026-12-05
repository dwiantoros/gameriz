import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isValidSlug, mediaUrl, postPath, safeHttpUrl, slugify, type PostStatus } from '@gameriz/shared';
import type { AppEnv, CurrentUser, Env } from '../env';
import { hasRole } from '../auth';
import { cleanHtml, cleanText } from '../sanitize';
import { triggerBuild } from '../build';
import { addRedirect, nowIso, snapshot, uniqueSlug } from '../db';
import { MAX_TRANSLATE_CHARS, translateArticle, type TranslateInput } from '../ai/translate';
import { dailyCount, dailyLimit, providers } from './ai';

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
  topic_id: number | null;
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
  sponsored: number;
  sponsor_name: string;
  focus_keyword: string;
  sources: string;
  key_points: string;
  social_json: string;
  created_at: string;
  saved_at: string;
}

/** English version of a post (table post_translations, lang 'en'). */
interface TranslationRow {
  enabled: number;
  title: string;
  slug: string;
  excerpt: string;
  key_points: string;
  content_json: string;
  content_html: string;
  meta_title: string;
  meta_description: string;
  featured_alt: string;
  source: 'manual' | 'ai';
  updated_at: string | null;
}

const EMPTY_TRANSLATION: TranslationRow = {
  enabled: 0, title: '', slug: '', excerpt: '', key_points: '', content_json: '{}', content_html: '', meta_title: '',
  meta_description: '', featured_alt: '', source: 'manual', updated_at: null,
};

const MAX_REVISIONS = 30;

async function loadPost(env: Env, id: number): Promise<PostRow> {
  const row = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<PostRow>();
  if (!row) throw new HTTPException(404, { message: 'Artikel tidak ditemukan.' });
  return row;
}

async function loadTranslation(env: Env, postId: number): Promise<TranslationRow | null> {
  return env.DB.prepare(
    `SELECT enabled, title, slug, excerpt, key_points, content_json, content_html, meta_title, meta_description, featured_alt, source, updated_at
       FROM post_translations WHERE post_id = ? AND lang = 'en'`,
  ).bind(postId).first<TranslationRow>();
}

function canEdit(user: CurrentUser, post: PostRow): boolean {
  if (hasRole(user, 'editor')) return true;
  return post.author_id === user.id && (post.status === 'draft' || post.status === 'review');
}

async function categorySlugs(env: Env, id: number | null): Promise<{ id: string; en: string } | null> {
  if (!id) return null;
  const r = await env.DB.prepare('SELECT slug, slug_en FROM categories WHERE id = ?').bind(id).first<{ slug: string; slug_en: string }>();
  return r ? { id: r.slug, en: r.slug_en || r.slug } : null;
}

async function setTags(env: Env, postId: number, names: string[]): Promise<void> {
  const clean = [...new Set((Array.isArray(names) ? names : []).map((n) => cleanText(n, 60)).filter(Boolean))].slice(0, 20);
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

/** Sources, one per line: "Label | https://url". Lines with a non-http(s) URL keep only the label. */
function cleanSources(input: unknown): string {
  return String(input ?? '')
    .split('\n')
    .slice(0, 30)
    .map((line) => {
      const [label, url] = line.split('|').map((x) => x.trim());
      const l = cleanText(label, 200).replace(/\|/g, '-');
      if (!l) return '';
      const u = url ? safeHttpUrl(url) : '';
      return u ? `${l} | ${u}` : l;
    })
    .filter(Boolean)
    .join('\n');
}

const cleanKeyPoints = (s: unknown) =>
  String(s ?? '').split('\n').map((l) => cleanText(l, 400)).filter(Boolean).slice(0, 6).join('\n');

/** English slug that no other post or English subchannel hub uses yet ("slug", "slug-2", ...). */
async function uniqueSlugEn(env: Env, base: string, postId: number): Promise<string> {
  const { results } = await env.DB.prepare(
    `SELECT slug FROM post_translations WHERE lang = 'en' AND post_id != ? AND (slug = ? OR slug LIKE ?)
     UNION SELECT CASE WHEN slug_en != '' THEN slug_en ELSE slug END FROM topics
      WHERE (CASE WHEN slug_en != '' THEN slug_en ELSE slug END) = ? OR (CASE WHEN slug_en != '' THEN slug_en ELSE slug END) LIKE ?`,
  ).bind(postId, base, `${base}-%`, base, `${base}-%`).all<{ slug: string }>();
  const taken = new Set(results.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

const pageOffset = (page: string | undefined, limit: number) => (Math.min(1000, Math.max(1, Math.floor(Number(page)) || 1)) - 1) * limit;

// ---------------------------------------------------------------------------

posts.get('/', async (c) => {
  const user = c.get('user');
  const { status, q, category, topic, page } = c.req.query();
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
    args.push(Number(category) || 0);
  }
  if (topic) {
    where.push('p.topic_id = ?');
    args.push(Number(topic) || 0);
  }
  if (q) {
    where.push('p.title LIKE ?');
    args.push(`%${String(q).slice(0, 200)}%`);
  }
  const limit = 30;
  const offset = pageOffset(page, limit);
  const sql = `SELECT p.id, p.title, p.slug, p.status, p.published_at, p.saved_at, p.author_id,
      u.name AS author_name, c.name AS category_name, c.slug AS category_slug, m.key AS media_key,
      (SELECT 1 FROM ai_jobs j WHERE j.post_id = p.id LIMIT 1) AS ai,
      (SELECT t.enabled FROM post_translations t WHERE t.post_id = p.id AND t.lang = 'en') AS en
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
    countArgs.push(Number(category) || 0);
  }
  if (topic) {
    countWhere.push('topic_id = ?');
    countArgs.push(Number(topic) || 0);
  }
  if (q) {
    countWhere.push('title LIKE ?');
    countArgs.push(`%${String(q).slice(0, 200)}%`);
  }
  const [{ results }, { results: countRows }] = await Promise.all([
    c.env.DB.prepare(sql).bind(...args).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT status, COUNT(*) AS n FROM posts ${countWhere.length ? 'WHERE ' + countWhere.join(' AND ') : ''} GROUP BY status`)
      .bind(...countArgs).all<{ status: string; n: number }>(),
  ]);
  const items = results.slice(0, limit).map(({ media_key, ...r }) => ({
    ...r,
    ai: !!r.ai,
    en: !!r.en,
    thumb: media_key ? mediaUrl(c.env.MEDIA_BASE_URL, String(media_key), 400) : null,
  }));
  const counts = Object.fromEntries(countRows.map((r) => [r.status, r.n]));
  return c.json({ items, hasMore: results.length > limit, counts });
});

posts.get('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const post = await loadPost(c.env, Number(c.req.param('id')));
  if (!hasRole(user, 'editor') && post.author_id !== user.id) throw new HTTPException(403, { message: 'Bukan artikel Anda.' });
  const [{ results: tags }, { results: revisions }, aiJob, en] = await Promise.all([
    c.env.DB.prepare('SELECT t.name FROM tags t JOIN post_tags pt ON pt.tag_id = t.id WHERE pt.post_id = ?').bind(post.id).all<{ name: string }>(),
    c.env.DB.prepare(
      'SELECT r.id, r.created_at, u.name AS saved_by FROM post_revisions r LEFT JOIN users u ON u.id = r.saved_by WHERE r.post_id = ? ORDER BY r.id DESC',
    ).bind(post.id).all(),
    c.env.DB.prepare('SELECT mode, input FROM ai_jobs WHERE post_id = ? LIMIT 1').bind(post.id).first<{ mode: string; input: string }>(),
    loadTranslation(c.env, post.id),
  ]);
  const tr = en ?? EMPTY_TRANSLATION;
  return c.json({
    ...post,
    content_json: JSON.parse(post.content_json || '{}'),
    social: JSON.parse(post.social_json || '{}'),
    tags: tags.map((t) => t.name),
    revisions,
    ai_job: aiJob ?? null,
    can_edit: canEdit(user, post),
    en: { ...tr, enabled: !!tr.enabled, content_json: JSON.parse(tr.content_json || '{}') },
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
  const title = cleanText(body.title, 200) || 'Artikel tanpa judul';
  const slug = await uniqueSlug(c.env, 'posts', slugify(title) || 'artikel');
  const row = await c.env.DB.prepare(
    "INSERT INTO posts (title, slug, author_id, status) VALUES (?, ?, ?, 'draft') RETURNING id",
  ).bind(title, slug, user.id).first<{ id: number }>();
  return c.json({ id: row!.id }, 201);
});

interface TranslationBody {
  enabled: boolean;
  title: string;
  slug: string;
  excerpt: string;
  key_points: string;
  content_json: unknown;
  content_html: string;
  meta_title: string;
  meta_description: string;
  featured_alt: string;
  source: 'manual' | 'ai';
}

interface SaveBody {
  title: string;
  slug: string;
  excerpt: string;
  content_json: unknown;
  content_html: string;
  status: PostStatus;
  category_id: number | null;
  /** Subchannel (hub) inside the channel; must belong to category_id. */
  topic_id?: number | null;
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
  /** Konten bersponsor: label di situs, tautan keluar rel="sponsored", tidak masuk Google News sitemap. */
  sponsored?: boolean;
  sponsor_name?: string;
  focus_keyword: string;
  sources: string;
  key_points: string;
  social: Record<string, string>;
  /** Optional English version. Omitted = leave the stored translation untouched. */
  en?: TranslationBody;
}

/** Everything of one post that the static site shows (the columns scripts/fetch-data.mjs reads), its tags and English version. */
const publicPost = (env: Env, id: number) =>
  Promise.all([
    snapshot(
      env,
      `SELECT title, slug, excerpt, content_html, status, author_id, category_id, topic_id, featured_media_id, featured_alt, featured_credit,
              published_at, updated_at, meta_title, meta_description, og_media_id, canonical_url, noindex, disable_ads, sponsored, sponsor_name,
              sources, key_points
         FROM posts WHERE id = ?`,
      id,
    ),
    snapshot(env, 'SELECT t.name, t.slug FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.slug', id),
    snapshot(
      env,
      `SELECT enabled, title, slug, excerpt, key_points, content_html, meta_title, meta_description, featured_alt, updated_at
         FROM post_translations WHERE post_id = ? AND lang = 'en'`,
      id,
    ),
  ]).then((parts) => parts.join('|'));

const intOrNull = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

posts.put('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const env = c.env;
  const old = await loadPost(env, Number(c.req.param('id')));
  if (!canEdit(user, old)) throw new HTTPException(403, { message: 'Tidak bisa mengedit artikel ini.' });
  const b = await c.req.json<SaveBody>();
  const isEditor = hasRole(user, 'editor');
  const before = old.status === 'published' ? await publicPost(env, old.id) : '';

  // --- status rules (CMS-3, CMS-6)
  let status: PostStatus = b.status;
  if (!['draft', 'review', 'scheduled', 'published'].includes(status)) throw new HTTPException(400, { message: 'Status tidak valid.' });
  if (!isEditor && (status === 'published' || status === 'scheduled')) {
    throw new HTTPException(403, { message: 'Penulis tidak bisa menerbitkan. Ajukan review ke Editor.' });
  }
  const now = nowIso();
  let requested: string | null = null;
  if (b.published_at) {
    const t = new Date(b.published_at);
    if (Number.isNaN(t.getTime())) throw new HTTPException(400, { message: 'Tanggal terbit tidak valid.' });
    requested = t.toISOString();
  }
  let publishedAt = requested ?? old.published_at;
  if (status === 'scheduled') {
    if (!publishedAt) throw new HTTPException(400, { message: 'Isi tanggal terbit untuk menjadwalkan.' });
    if (publishedAt <= now) status = 'published';
  }
  if (status === 'published') {
    if (!publishedAt || (old.status !== 'published' && !requested)) publishedAt = now;
    if (publishedAt > now) status = 'scheduled';
  }

  // --- validation required before going public
  const title = cleanText(b.title, 200);
  if (!title) throw new HTTPException(400, { message: 'Judul wajib diisi.' });
  const categoryId = intOrNull(b.category_id);
  const goingPublic = status === 'published' || status === 'scheduled';
  if (goingPublic) {
    if (!categoryId) throw new HTTPException(400, { message: 'Pilih kanal/kategori sebelum terbit.' });
    if (b.featured_media_id && !cleanText(b.featured_alt)) {
      throw new HTTPException(400, { message: 'Alt text gambar utama wajib diisi.' });
    }
  }

  // --- subchannel: optional, and only one that belongs to the chosen channel
  let topicId = b.topic_id === undefined ? old.topic_id : intOrNull(b.topic_id);
  if (topicId) {
    const t = await env.DB.prepare('SELECT category_id FROM topics WHERE id = ?').bind(topicId).first<{ category_id: number }>();
    if (!t) topicId = null;
    else if (t.category_id !== categoryId) throw new HTTPException(400, { message: 'Subkanal tidak cocok dengan kanal artikel. Pilih ulang subkanalnya.' });
  }

  // --- canonical: empty (automatic) or a full https URL
  const canonicalInput = String(b.canonical_url ?? '').trim();
  const canonical = canonicalInput ? safeHttpUrl(canonicalInput, { httpsOnly: true }) : '';
  if (canonicalInput && !canonical) throw new HTTPException(400, { message: 'Canonical URL harus URL lengkap https://.' });

  // --- slug
  let slug = slugify(b.slug || title);
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(env, 'posts', slug, old.id);

  // --- author: only editors can reassign, and only to an existing active user
  let authorId = old.author_id;
  if (isEditor && intOrNull(b.author_id) && intOrNull(b.author_id) !== old.author_id) {
    const u = await env.DB.prepare('SELECT id FROM users WHERE id = ? AND active = 1').bind(intOrNull(b.author_id)).first<{ id: number }>();
    if (!u) throw new HTTPException(400, { message: 'Penulis tidak ditemukan.' });
    authorId = u.id;
  }

  const html = cleanHtml(b.content_html ?? '');
  const excerpt = cleanText(b.excerpt, 500);
  const contentJson = JSON.stringify(b.content_json ?? {});
  let updatedAt = old.updated_at;
  if (b.mark_updated && old.status === 'published') updatedAt = now;
  if (status === 'published' && !updatedAt) updatedAt = publishedAt;

  const social: Record<string, string> = {};
  for (const k of ['instagram_caption', 'video_script', 'hashtags']) social[k] = cleanText(b.social?.[k], 5000);

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `UPDATE posts SET title=?, slug=?, excerpt=?, content_json=?, content_html=?, status=?, author_id=?, category_id=?, topic_id=?,
        featured_media_id=?, featured_alt=?, featured_credit=?, published_at=?, updated_at=?, meta_title=?, meta_description=?,
        og_media_id=?, canonical_url=?, noindex=?, disable_ads=?, sponsored=?, sponsor_name=?, focus_keyword=?, sources=?, key_points=?, social_json=?, saved_at=?
       WHERE id=?`,
    ).bind(
      title, slug, excerpt, contentJson, html, status, authorId, categoryId, topicId,
      intOrNull(b.featured_media_id), cleanText(b.featured_alt, 300), cleanText(b.featured_credit, 300), publishedAt, updatedAt,
      cleanText(b.meta_title, 120), cleanText(b.meta_description, 300), intOrNull(b.og_media_id), canonical,
      b.noindex ? 1 : 0, b.disable_ads ? 1 : 0, b.sponsored ? 1 : 0, b.sponsored ? cleanText(b.sponsor_name, 80) : '', cleanText(b.focus_keyword, 100), cleanSources(b.sources),
      cleanKeyPoints(b.key_points), JSON.stringify(social),
      now, old.id,
    ),
  ];

  // CMS-11: keep a revision whenever the body or title changes.
  if (old.content_html !== html || old.title !== title || old.excerpt !== excerpt) {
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

  // --- English version (optional per article)
  const oldEn = await loadTranslation(env, old.id);
  let enResult: { enabled: boolean; slug: string } | null = oldEn ? { enabled: !!oldEn.enabled, slug: oldEn.slug } : null;
  if (b.en) {
    const e = b.en;
    const enTitle = cleanText(e.title, 200);
    const enHtml = cleanHtml(e.content_html ?? '');
    const enabled = !!e.enabled;
    if (enabled) {
      if (!enTitle) throw new HTTPException(400, { message: 'Versi Inggris aktif: judul bahasa Inggris wajib diisi.' });
      if (!enHtml.replace(/<[^>]+>/g, '').trim()) throw new HTTPException(400, { message: 'Versi Inggris aktif: isi artikel bahasa Inggris masih kosong.' });
    }
    let enSlug = '';
    if (enTitle || e.slug) {
      enSlug = slugify(e.slug || enTitle);
      if (!isValidSlug(enSlug)) throw new HTTPException(400, { message: 'Slug bahasa Inggris tidak valid.' });
      if (enSlug !== oldEn?.slug) enSlug = await uniqueSlugEn(env, enSlug, old.id);
    }
    const changed = !oldEn || oldEn.title !== enTitle || oldEn.content_html !== enHtml;
    const enUpdatedAt = oldEn?.enabled && old.status === 'published' && changed ? now : (oldEn?.updated_at ?? null);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO post_translations (post_id, lang, enabled, title, slug, excerpt, key_points, content_json, content_html, meta_title,
           meta_description, featured_alt, source, updated_at, saved_at)
         VALUES (?, 'en', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(post_id, lang) DO UPDATE SET enabled=excluded.enabled, title=excluded.title, slug=excluded.slug,
           excerpt=excluded.excerpt, key_points=excluded.key_points, content_json=excluded.content_json, content_html=excluded.content_html,
           meta_title=excluded.meta_title, meta_description=excluded.meta_description, featured_alt=excluded.featured_alt,
           source=excluded.source, updated_at=excluded.updated_at, saved_at=excluded.saved_at`,
      ).bind(
        old.id, enabled ? 1 : 0, enTitle, enSlug, cleanText(e.excerpt, 500), cleanKeyPoints(e.key_points), JSON.stringify(e.content_json ?? {}),
        enHtml, cleanText(e.meta_title, 120), cleanText(e.meta_description, 300), cleanText(e.featured_alt, 300),
        e.source === 'ai' ? 'ai' : 'manual', enUpdatedAt, now,
      ),
    );
    enResult = { enabled, slug: enSlug };
  }

  await env.DB.batch(stmts);
  await setTags(env, old.id, b.tags ?? []);

  // A public URL that changes gets a 301 (slug or channel change), in both languages.
  if (old.status === 'published') {
    const [oldCat, newCat] = await Promise.all([categorySlugs(env, old.category_id), categorySlugs(env, categoryId)]);
    if (oldCat && newCat) {
      const from = postPath(oldCat.id, old.slug);
      const to = postPath(newCat.id, slug);
      if (from !== to) await addRedirect(env, from, to);
      if (oldEn?.enabled && oldEn.slug && enResult?.enabled && enResult.slug) {
        const fromEn = `/en${postPath(oldCat.en, oldEn.slug)}`;
        const toEn = `/en${postPath(newCat.en, enResult.slug)}`;
        if (fromEn !== toEn) await addRedirect(env, fromEn, toEn);
      }
    }
  }

  // Rebuild only when the public site changes: a published post saved with no visible change (Ctrl+S, SEO
  // fields the site does not show, social captions) costs no build.
  if (old.status === 'published' || status === 'published') {
    const changed = old.status !== 'published' || before !== (await publicPost(env, old.id));
    if (changed) c.executionCtx.waitUntil(triggerBuild(env, `artikel #${old.id} ${status === 'published' ? 'disimpan' : 'ditarik'}`));
  }
  return c.json({ ok: true, status, slug, published_at: publishedAt, updated_at: updatedAt, en_slug: enResult?.slug ?? '' });
});

posts.delete('/:id{[0-9]+}', async (c) => {
  const user = c.get('user');
  const post = await loadPost(c.env, Number(c.req.param('id')));
  const allowed = hasRole(user, 'editor') || (post.author_id === user.id && post.status === 'draft');
  if (!allowed) throw new HTTPException(403, { message: 'Tidak bisa menghapus artikel ini.' });
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM post_translations WHERE post_id = ?').bind(post.id),
    c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id),
  ]);
  if (post.status === 'published') c.executionCtx.waitUntil(triggerBuild(c.env, `artikel #${post.id} dihapus`));
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// "Terjemahkan ke Inggris dengan AI": translates the CURRENT editor content (including unsaved changes) and
// streams progress as NDJSON (a long article can take more than a minute). Nothing is saved here.

posts.post('/:id{[0-9]+}/translate', async (c) => {
  const env = c.env;
  const user = c.get('user');
  const post = await loadPost(env, Number(c.req.param('id')));
  if (!canEdit(user, post)) throw new HTTPException(403, { message: 'Tidak bisa mengedit artikel ini.' });
  const b = await c.req.json<Partial<TranslateInput> & { provider?: string }>();
  const input: TranslateInput = {
    title: cleanText(b.title, 200),
    excerpt: cleanText(b.excerpt, 500),
    key_points: cleanKeyPoints(b.key_points),
    meta_title: cleanText(b.meta_title, 120),
    meta_description: cleanText(b.meta_description, 300),
    featured_alt: cleanText(b.featured_alt, 300),
    content_html: cleanHtml(b.content_html ?? ''),
  };
  if (!input.title || !input.content_html.replace(/<[^>]+>/g, '').trim()) {
    throw new HTTPException(400, { message: 'Isi judul dan isi artikel bahasa Indonesia dulu sebelum menerjemahkan.' });
  }
  if (input.content_html.length > MAX_TRANSLATE_CHARS) {
    throw new HTTPException(413, { message: 'Artikel terlalu panjang untuk diterjemahkan sekaligus (maks ±60.000 karakter HTML).' });
  }
  const p = providers(env);
  const provider = b.provider === 'claude' ? 'claude' : 'workers-ai';
  if (!p[provider].available) throw new HTTPException(503, { message: provider === 'claude' ? 'Claude belum aktif.' : 'Workers AI tidak tersedia di mode lokal offline.' });
  const limit = dailyLimit(env);
  if ((await dailyCount(env, user.id)) >= limit) throw new HTTPException(429, { message: `Batas ${limit} pekerjaan AI per 24 jam sudah tercapai.` });

  // post_id stays NULL on purpose: that column marks drafts *written* by AI, which a translation is not.
  const job = await env.DB.prepare("INSERT INTO ai_jobs (user_id, mode, input, model) VALUES (?, 'translate', ?, ?) RETURNING id")
    .bind(user.id, `artikel #${post.id}`, p[provider].model).first<{ id: number }>();

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const send = async (obj: Record<string, unknown>) => {
    await writer.write(enc.encode(JSON.stringify(obj) + '\n')).catch(() => {});
  };
  const run = async () => {
    const started = Date.now();
    const heartbeat = setInterval(() => send({ type: 'progress', message: 'Menerjemahkan…', seconds: Math.round((Date.now() - started) / 1000) }), 8000);
    try {
      await send({ type: 'progress', message: `Menerjemahkan dengan ${provider === 'claude' ? 'Claude' : 'Workers AI'}…` });
      const { output, model, usage } = await translateArticle(env, provider, input);
      await env.DB.prepare("UPDATE ai_jobs SET status = 'done', model = ?, input_tokens = ?, output_tokens = ? WHERE id = ?")
        .bind(model, usage.input_tokens, usage.output_tokens, job!.id).run();
      await send({ type: 'done', translation: output, model });
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await env.DB.prepare("UPDATE ai_jobs SET status = 'failed', error = ? WHERE id = ?").bind(message, job!.id).run();
      await send({ type: 'error', message });
    } finally {
      clearInterval(heartbeat);
      await writer.close().catch(() => {});
    }
  };
  c.executionCtx.waitUntil(run());
  return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
});

export default posts;
