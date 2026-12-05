import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { RESERVED_SLUGS, RESERVED_SLUGS_EN, isValidSlug, slugify } from '@gameriz/shared';
import type { AppEnv, Env } from '../env';
import { requireRole } from '../auth';
import { triggerBuild } from '../build';
import { addRedirect, snapshot, uniqueSlug } from '../db';
import { cleanText } from '../sanitize';

const taxonomy = new Hono<AppEnv>();

// ----- categories (channels). Everyone can list; editors manage.

taxonomy.get('/categories', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM posts p WHERE p.category_id = c.id AND p.status = 'published') AS post_count
     FROM categories c ORDER BY sort_order, name`,
  ).all();
  return c.json(results);
});

interface CategoryBody {
  name: string;
  slug: string;
  description: string;
  disclaimer: string;
  schema_type: string;
  sort_order: number;
  active: boolean;
  meta_title: string;
  meta_description: string;
  name_en: string;
  slug_en: string;
  description_en: string;
  disclaimer_en: string;
  meta_title_en: string;
  meta_description_en: string;
}

function checkCategory(b: CategoryBody): string {
  const name = (b.name ?? '').trim();
  if (!name) throw new HTTPException(400, { message: 'Nama kategori wajib diisi.' });
  const slug = slugify(b.slug || name);
  if (!isValidSlug(slug) || RESERVED_SLUGS.includes(slug)) throw new HTTPException(400, { message: `Slug "${slug}" tidak boleh dipakai.` });
  return slug;
}

/** English URL of the channel (/en/news). Empty input = the English name slugified, else the Indonesian slug. */
function checkSlugEn(b: CategoryBody, idSlug: string): string {
  const slug = slugify(b.slug_en || b.name_en || '') || idSlug;
  if (!isValidSlug(slug) || RESERVED_SLUGS_EN.includes(slug)) throw new HTTPException(400, { message: `Slug Inggris "${slug}" tidak boleh dipakai.` });
  return slug;
}

async function assertSlugEnFree(env: AppEnv['Bindings'], slugEn: string, exceptId: number) {
  const r = await env.DB.prepare(
    "SELECT 1 FROM categories WHERE id != ? AND (CASE WHEN slug_en != '' THEN slug_en ELSE slug END) = ? UNION SELECT 1 FROM pages WHERE slug_en = ?",
  ).bind(exceptId, slugEn, slugEn).first();
  if (r) throw new HTTPException(409, { message: `Slug Inggris "${slugEn}" sudah dipakai kanal atau halaman lain.` });
}

// Inactive channels and subchannels are not built, and a save that changes nothing needs no rebuild either:
// these snapshots are empty for an inactive row, so "before !== after" is true only when the public site changes.
const publicCategory = (env: Env, id: number) => snapshot(env, 'SELECT * FROM categories WHERE id = ? AND active = 1', id);
const publicTopic = (env: Env, id: number) =>
  snapshot(
    env,
    `SELECT t.name, t.slug, t.slug_en, ${TOPIC_COLUMNS.split(', ').map((col) => `t.${col}`).join(', ')}
       FROM topics t JOIN categories c ON c.id = t.category_id
      WHERE t.id = ? AND t.active = 1 AND c.active = 1`,
    id,
  );
/** A tag only shows on the site through the published (or due scheduled) posts that carry it. */
const tagInUse = async (env: Env, id: number) =>
  !!(await env.DB.prepare(
    "SELECT 1 AS x FROM post_tags pt JOIN posts p ON p.id = pt.post_id WHERE pt.tag_id = ? AND p.status IN ('published', 'scheduled') LIMIT 1",
  ).bind(id).first());

const CATEGORY_COLUMNS = 'name, description, disclaimer, schema_type, sort_order, active, meta_title, meta_description, name_en, description_en, disclaimer_en, meta_title_en, meta_description_en';

function categoryArgs(b: CategoryBody) {
  return [
    cleanText(b.name, 80), cleanText(b.description, 500), cleanText(b.disclaimer, 1000), b.schema_type === 'NewsArticle' ? 'NewsArticle' : 'Article',
    Number(b.sort_order) || 0, b.active === false ? 0 : 1, cleanText(b.meta_title, 120), cleanText(b.meta_description, 300),
    cleanText(b.name_en, 80), cleanText(b.description_en, 500), cleanText(b.disclaimer_en, 1000), cleanText(b.meta_title_en, 120),
    cleanText(b.meta_description_en, 300),
  ] as const;
}

async function assertNoPageClash(env: AppEnv['Bindings'], slug: string) {
  const r = await env.DB.prepare('SELECT 1 FROM pages WHERE slug = ?').bind(slug).first();
  if (r) throw new HTTPException(409, { message: `Slug "${slug}" sudah dipakai halaman statis.` });
}

taxonomy.post('/categories', requireRole('editor'), async (c) => {
  const b = await c.req.json<CategoryBody>();
  const slug = await uniqueSlug(c.env, 'categories', checkCategory(b));
  await assertNoPageClash(c.env, slug);
  const slugEn = checkSlugEn(b, slug);
  await assertSlugEnFree(c.env, slugEn, -1);
  const row = await c.env.DB.prepare(
    `INSERT INTO categories (slug, slug_en, ${CATEGORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  ).bind(slug, slugEn, ...categoryArgs(b)).first<{ active: number }>();
  if (row?.active) c.executionCtx.waitUntil(triggerBuild(c.env, `kategori ${slug} dibuat`));
  return c.json(row, 201);
});

taxonomy.put('/categories/:id{[0-9]+}', requireRole('editor'), async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<CategoryBody>();
  const old = await c.env.DB.prepare('SELECT slug, slug_en FROM categories WHERE id = ?').bind(id).first<{ slug: string; slug_en: string }>();
  if (!old) throw new HTTPException(404, { message: 'Kategori tidak ditemukan.' });
  const before = await publicCategory(c.env, id);
  let slug = checkCategory(b);
  if (slug !== old.slug) {
    slug = await uniqueSlug(c.env, 'categories', slug, id);
    await assertNoPageClash(c.env, slug);
  }
  const slugEn = checkSlugEn(b, slug);
  const oldSlugEn = old.slug_en || old.slug;
  if (slugEn !== oldSlugEn) await assertSlugEnFree(c.env, slugEn, id);
  const sets = CATEGORY_COLUMNS.split(', ').map((col) => `${col}=?`).join(', ');
  await c.env.DB.prepare(`UPDATE categories SET slug=?, slug_en=?, ${sets} WHERE id=?`).bind(slug, slugEn, ...categoryArgs(b), id).run();
  if (slugEn !== oldSlugEn) {
    await addRedirect(c.env, `/en/${oldSlugEn}`, `/en/${slugEn}`);
    const { results } = await c.env.DB.prepare(
      "SELECT t.slug FROM post_translations t JOIN posts p ON p.id = t.post_id WHERE p.category_id = ? AND p.status = 'published' AND t.lang = 'en' AND t.enabled = 1 AND t.slug != ''",
    ).bind(id).all<{ slug: string }>();
    for (const p of results) await addRedirect(c.env, `/en/${oldSlugEn}/${p.slug}`, `/en/${slugEn}/${p.slug}`);
  }
  if (slug !== old.slug) {
    // The channel page and every article URL in it move: add 301s for all of them.
    await addRedirect(c.env, `/${old.slug}`, `/${slug}`);
    const { results } = await c.env.DB.prepare(
      "SELECT slug FROM posts WHERE category_id = ? AND status = 'published' UNION ALL SELECT slug FROM topics WHERE category_id = ? AND active = 1",
    ).bind(id, id).all<{ slug: string }>();
    for (const p of results) await addRedirect(c.env, `/${old.slug}/${p.slug}`, `/${slug}/${p.slug}`);
  }
  if (before !== (await publicCategory(c.env, id))) c.executionCtx.waitUntil(triggerBuild(c.env, `kategori ${slug} diubah`));
  return c.json({ ok: true, slug });
});

taxonomy.delete('/categories/:id{[0-9]+}', requireRole('admin'), async (c) => {
  const id = Number(c.req.param('id'));
  const used = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE category_id = ?').bind(id).first<{ n: number }>();
  if (used && used.n > 0) throw new HTTPException(409, { message: `Masih ada ${used.n} artikel di kategori ini. Pindahkan dulu atau nonaktifkan.` });
  const wasPublic = (await publicCategory(c.env, id)) !== '[]';
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM topics WHERE category_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id),
  ]);
  if (wasPublic) c.executionCtx.waitUntil(triggerBuild(c.env, 'kategori dihapus'));
  return c.json({ ok: true });
});

// ----- topics (subchannels): hub pages at /{kanal}/{topic}. Article URLs never change with them.

taxonomy.get('/topics', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.*, (SELECT COUNT(*) FROM posts p WHERE p.topic_id = t.id AND p.status = 'published') AS post_count
     FROM topics t ORDER BY t.category_id, t.sort_order, t.name`,
  ).all<Record<string, unknown>>();
  return c.json(results.map((r) => ({ ...r, featured_post_ids: parseIds(r.featured_post_ids) })));
});

interface TopicBody {
  category_id: number;
  name: string;
  slug: string;
  intro: string;
  featured_post_ids: number[];
  meta_title: string;
  meta_description: string;
  sort_order: number;
  active: boolean;
  name_en: string;
  slug_en: string;
  intro_en: string;
  meta_title_en: string;
  meta_description_en: string;
}

const MAX_FEATURED = 6;

function parseIds(v: unknown): number[] {
  let arr: unknown = v;
  if (typeof v === 'string') {
    try {
      arr = JSON.parse(v);
    } catch {
      arr = [];
    }
  }
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_FEATURED);
}

/** Paragraphs kept, blank lines collapsed to one. */
const cleanIntro = (s: unknown) => cleanText(s, 4000).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n');

async function topicCategory(env: AppEnv['Bindings'], id: number): Promise<{ slug: string; slug_en: string }> {
  const cat = await env.DB.prepare('SELECT slug, slug_en FROM categories WHERE id = ?').bind(Number(id) || 0).first<{ slug: string; slug_en: string }>();
  if (!cat) throw new HTTPException(400, { message: 'Pilih kanal induk untuk subkanal ini.' });
  return cat;
}

/** The hub lives at /{kanal}/{slug}: the slug must not be reserved nor used by an article (Indonesian or English). */
async function checkTopicSlugs(env: AppEnv['Bindings'], b: TopicBody, exceptId: number, oldSlug?: string) {
  const name = cleanText(b.name, 80);
  if (!name) throw new HTTPException(400, { message: 'Nama subkanal wajib diisi.' });
  let slug = slugify(b.slug || name);
  if (!isValidSlug(slug) || RESERVED_SLUGS.includes(slug)) throw new HTTPException(400, { message: `Slug "${slug}" tidak boleh dipakai.` });
  if (slug !== oldSlug) {
    const clash = await env.DB.prepare('SELECT title FROM posts WHERE slug = ?').bind(slug).first<{ title: string }>();
    if (clash) throw new HTTPException(409, { message: `Slug "${slug}" sudah dipakai artikel "${clash.title}". Ganti slug subkanal atau slug artikelnya.` });
    slug = await uniqueSlug(env, 'topics', slug, exceptId);
  }
  const slugEn = slugify(b.slug_en || '') || slug;
  if (!isValidSlug(slugEn) || RESERVED_SLUGS_EN.includes(slugEn)) throw new HTTPException(400, { message: `Slug Inggris "${slugEn}" tidak boleh dipakai.` });
  const enClash = await env.DB.prepare(
    `SELECT 1 FROM post_translations WHERE lang = 'en' AND slug = ?
     UNION SELECT 1 FROM topics WHERE id != ? AND (CASE WHEN slug_en != '' THEN slug_en ELSE slug END) = ?`,
  ).bind(slugEn, exceptId, slugEn).first();
  if (enClash) throw new HTTPException(409, { message: `Slug Inggris "${slugEn}" sudah dipakai artikel atau subkanal lain.` });
  return { name, slug, slugEn: slugEn === slug ? '' : slugEn };
}

const TOPIC_COLUMNS = 'category_id, intro, featured_post_ids, meta_title, meta_description, sort_order, active, name_en, intro_en, meta_title_en, meta_description_en';

function topicArgs(b: TopicBody) {
  return [
    Number(b.category_id), cleanIntro(b.intro), JSON.stringify(parseIds(b.featured_post_ids)), cleanText(b.meta_title, 120),
    cleanText(b.meta_description, 300), Number(b.sort_order) || 0, b.active === false ? 0 : 1, cleanText(b.name_en, 80), cleanIntro(b.intro_en),
    cleanText(b.meta_title_en, 120), cleanText(b.meta_description_en, 300),
  ] as const;
}

taxonomy.post('/topics', requireRole('editor'), async (c) => {
  const b = await c.req.json<TopicBody>();
  const cat = await topicCategory(c.env, b.category_id);
  const { name, slug, slugEn } = await checkTopicSlugs(c.env, b, -1);
  const row = await c.env.DB.prepare(
    `INSERT INTO topics (name, slug, slug_en, ${TOPIC_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  ).bind(name, slug, slugEn, ...topicArgs(b)).first<{ id: number }>();
  // A hub deleted earlier left a 301 at this address: drop it, or it would shadow the new hub.
  await c.env.DB.prepare('DELETE FROM redirects WHERE from_path IN (?, ?)')
    .bind(`/${cat.slug}/${slug}`, `/en/${cat.slug_en || cat.slug}/${slugEn || slug}`).run();
  if (row && (await publicTopic(c.env, row.id)) !== '[]') c.executionCtx.waitUntil(triggerBuild(c.env, `subkanal ${slug} dibuat`));
  return c.json(row, 201);
});

taxonomy.put('/topics/:id{[0-9]+}', requireRole('editor'), async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<TopicBody>();
  const old = await c.env.DB.prepare('SELECT slug, slug_en, category_id FROM topics WHERE id = ?').bind(id)
    .first<{ slug: string; slug_en: string; category_id: number }>();
  if (!old) throw new HTTPException(404, { message: 'Subkanal tidak ditemukan.' });
  const before = await publicTopic(c.env, id);
  const [oldCat, newCat] = await Promise.all([topicCategory(c.env, old.category_id), topicCategory(c.env, b.category_id)]);
  if (Number(b.category_id) !== old.category_id) {
    const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE topic_id = ?').bind(id).first<{ n: number }>();
    if (n && n.n > 0) throw new HTTPException(409, { message: `Subkanal ini dipakai ${n.n} artikel di kanal lamanya. Lepaskan dulu artikelnya sebelum memindah kanal.` });
  }
  const { name, slug, slugEn } = await checkTopicSlugs(c.env, b, id, old.slug);
  const sets = TOPIC_COLUMNS.split(', ').map((col) => `${col}=?`).join(', ');
  await c.env.DB.prepare(`UPDATE topics SET name=?, slug=?, slug_en=?, ${sets}, updated_at=? WHERE id=?`)
    .bind(name, slug, slugEn, ...topicArgs(b), new Date().toISOString(), id).run();
  // The hub moved: 301 from the old address, in both editions.
  await addRedirect(c.env, `/${oldCat.slug}/${old.slug}`, `/${newCat.slug}/${slug}`);
  await addRedirect(
    c.env, `/en/${oldCat.slug_en || oldCat.slug}/${old.slug_en || old.slug}`, `/en/${newCat.slug_en || newCat.slug}/${slugEn || slug}`,
  );
  if (before !== (await publicTopic(c.env, id))) c.executionCtx.waitUntil(triggerBuild(c.env, `subkanal ${slug} diubah`));
  return c.json({ ok: true, slug });
});

taxonomy.delete('/topics/:id{[0-9]+}', requireRole('admin'), async (c) => {
  const id = Number(c.req.param('id'));
  const t = await c.env.DB.prepare('SELECT t.slug, c.slug AS cat FROM topics t JOIN categories c ON c.id = t.category_id WHERE t.id = ?')
    .bind(id).first<{ slug: string; cat: string }>();
  if (!t) throw new HTTPException(404, { message: 'Subkanal tidak ditemukan.' });
  const wasPublic = (await publicTopic(c.env, id)) !== '[]';
  // Articles stay where they are (their URLs never contained the subchannel); the hub sends readers to the channel.
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE posts SET topic_id = NULL WHERE topic_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM topics WHERE id = ?').bind(id),
  ]);
  await addRedirect(c.env, `/${t.cat}/${t.slug}`, `/${t.cat}`);
  if (wasPublic) c.executionCtx.waitUntil(triggerBuild(c.env, `subkanal ${t.slug} dihapus`));
  return c.json({ ok: true });
});

// ----- tags

taxonomy.get('/tags', async (c) => {
  const q = c.req.query('q');
  const base = 'SELECT t.*, (SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = t.id) AS post_count FROM tags t';
  const stmt = q
    ? c.env.DB.prepare(`${base} WHERE name LIKE ? ORDER BY name LIMIT 50`).bind(`%${q}%`)
    : c.env.DB.prepare(`${base} ORDER BY name LIMIT 500`);
  const { results } = await stmt.all();
  return c.json(results);
});

taxonomy.put('/tags/:id{[0-9]+}', requireRole('editor'), async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<{ name: string; slug: string }>();
  const old = await c.env.DB.prepare('SELECT name, slug FROM tags WHERE id = ?').bind(id).first<{ name: string; slug: string }>();
  if (!old) throw new HTTPException(404, { message: 'Tag tidak ditemukan.' });
  let slug = slugify(b.slug || b.name);
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(c.env, 'tags', slug, id);
  const name = cleanText(b.name, 80);
  if (!name) throw new HTTPException(400, { message: 'Nama tag wajib diisi.' });
  await c.env.DB.prepare('UPDATE tags SET name = ?, slug = ? WHERE id = ?').bind(name, slug, id).run();
  if (slug !== old.slug) await addRedirect(c.env, `/tag/${old.slug}`, `/tag/${slug}`);
  if ((name !== old.name || slug !== old.slug) && (await tagInUse(c.env, id))) c.executionCtx.waitUntil(triggerBuild(c.env, `tag ${slug} diubah`));
  return c.json({ ok: true });
});

taxonomy.delete('/tags/:id{[0-9]+}', requireRole('editor'), async (c) => {
  const id = Number(c.req.param('id'));
  const inUse = await tagInUse(c.env, id);
  await c.env.DB.prepare('DELETE FROM tags WHERE id = ?').bind(id).run();
  if (inUse) c.executionCtx.waitUntil(triggerBuild(c.env, 'tag dihapus'));
  return c.json({ ok: true });
});

export default taxonomy;
