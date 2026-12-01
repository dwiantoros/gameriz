import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { RESERVED_SLUGS, isValidSlug, slugify } from '@gameriz/shared';
import type { AppEnv } from '../env';
import { requireRole } from '../auth';
import { triggerBuild } from '../build';
import { addRedirect, uniqueSlug } from '../db';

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
}

function checkCategory(b: CategoryBody): string {
  const name = (b.name ?? '').trim();
  if (!name) throw new HTTPException(400, { message: 'Nama kategori wajib diisi.' });
  const slug = slugify(b.slug || name);
  if (!isValidSlug(slug) || RESERVED_SLUGS.includes(slug)) throw new HTTPException(400, { message: `Slug "${slug}" tidak boleh dipakai.` });
  return slug;
}

function categoryArgs(b: CategoryBody): [string, string, string, string, number, number, string, string] {
  return [
    b.name.trim(), b.description ?? '', b.disclaimer ?? '', b.schema_type === 'NewsArticle' ? 'NewsArticle' : 'Article',
    Number(b.sort_order) || 0, b.active === false ? 0 : 1, b.meta_title ?? '', b.meta_description ?? '',
  ];
}

async function assertNoPageClash(env: AppEnv['Bindings'], slug: string) {
  const r = await env.DB.prepare('SELECT 1 FROM pages WHERE slug = ?').bind(slug).first();
  if (r) throw new HTTPException(409, { message: `Slug "${slug}" sudah dipakai halaman statis.` });
}

taxonomy.post('/categories', requireRole('editor'), async (c) => {
  const b = await c.req.json<CategoryBody>();
  const slug = await uniqueSlug(c.env, 'categories', checkCategory(b));
  await assertNoPageClash(c.env, slug);
  const [name, ...rest] = categoryArgs(b);
  const row = await c.env.DB.prepare(
    `INSERT INTO categories (name, slug, description, disclaimer, schema_type, sort_order, active, meta_title, meta_description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
  ).bind(name, slug, ...rest).first();
  c.executionCtx.waitUntil(triggerBuild(c.env, `kategori ${slug} dibuat`));
  return c.json(row, 201);
});

taxonomy.put('/categories/:id{[0-9]+}', requireRole('editor'), async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<CategoryBody>();
  const old = await c.env.DB.prepare('SELECT slug FROM categories WHERE id = ?').bind(id).first<{ slug: string }>();
  if (!old) throw new HTTPException(404, { message: 'Kategori tidak ditemukan.' });
  let slug = checkCategory(b);
  if (slug !== old.slug) {
    slug = await uniqueSlug(c.env, 'categories', slug, id);
    await assertNoPageClash(c.env, slug);
  }
  const [name, ...rest] = categoryArgs(b);
  await c.env.DB.prepare(
    `UPDATE categories SET name=?, slug=?, description=?, disclaimer=?, schema_type=?, sort_order=?, active=?, meta_title=?, meta_description=? WHERE id=?`,
  ).bind(name, slug, ...rest, id).run();
  if (slug !== old.slug) {
    // The channel page and every article URL in it move: add 301s for all of them.
    await addRedirect(c.env, `/${old.slug}`, `/${slug}`);
    const { results } = await c.env.DB.prepare("SELECT slug FROM posts WHERE category_id = ? AND status = 'published'").bind(id).all<{ slug: string }>();
    for (const p of results) await addRedirect(c.env, `/${old.slug}/${p.slug}`, `/${slug}/${p.slug}`);
  }
  c.executionCtx.waitUntil(triggerBuild(c.env, `kategori ${slug} diubah`));
  return c.json({ ok: true, slug });
});

taxonomy.delete('/categories/:id{[0-9]+}', requireRole('admin'), async (c) => {
  const id = Number(c.req.param('id'));
  const used = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE category_id = ?').bind(id).first<{ n: number }>();
  if (used && used.n > 0) throw new HTTPException(409, { message: `Masih ada ${used.n} artikel di kategori ini. Pindahkan dulu atau nonaktifkan.` });
  await c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'kategori dihapus'));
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
  const old = await c.env.DB.prepare('SELECT slug FROM tags WHERE id = ?').bind(id).first<{ slug: string }>();
  if (!old) throw new HTTPException(404, { message: 'Tag tidak ditemukan.' });
  let slug = slugify(b.slug || b.name);
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(c.env, 'tags', slug, id);
  await c.env.DB.prepare('UPDATE tags SET name = ?, slug = ? WHERE id = ?').bind(b.name.trim(), slug, id).run();
  if (slug !== old.slug) await addRedirect(c.env, `/tag/${old.slug}`, `/tag/${slug}`);
  c.executionCtx.waitUntil(triggerBuild(c.env, `tag ${slug} diubah`));
  return c.json({ ok: true });
});

taxonomy.delete('/tags/:id{[0-9]+}', requireRole('editor'), async (c) => {
  await c.env.DB.prepare('DELETE FROM tags WHERE id = ?').bind(Number(c.req.param('id'))).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'tag dihapus'));
  return c.json({ ok: true });
});

export default taxonomy;
