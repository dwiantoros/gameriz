import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { RESERVED_SLUGS, isValidSlug, slugify } from '@gameriz/shared';
import type { AppEnv, Env } from '../env';
import { cleanHtml } from '../sanitize';
import { triggerBuild } from '../build';
import { addRedirect, nowIso, uniqueSlug } from '../db';

// CMS-7: static pages (Tentang, Redaksi, Kontak, Kebijakan Privasi, Disclaimer, Pedoman Media Siber, ...).
// Mounted behind requireRole('admin').
const pages = new Hono<AppEnv>();

pages.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, title, slug, published, in_footer, sort_order, updated_at FROM pages ORDER BY sort_order, title',
  ).all();
  return c.json(results);
});

pages.get('/:id{[0-9]+}', async (c) => {
  const row = await c.env.DB.prepare('SELECT * FROM pages WHERE id = ?').bind(Number(c.req.param('id'))).first<Record<string, unknown>>();
  if (!row) throw new HTTPException(404, { message: 'Halaman tidak ditemukan.' });
  return c.json({ ...row, content_json: JSON.parse(String(row.content_json || '{}')) });
});

interface PageBody {
  title: string;
  slug: string;
  content_json: unknown;
  content_html: string;
  meta_description: string;
  published: boolean;
  in_footer: boolean;
  sort_order: number;
}

function checkSlug(b: PageBody): string {
  const slug = slugify(b.slug || b.title || '');
  if (!isValidSlug(slug) || RESERVED_SLUGS.includes(slug)) throw new HTTPException(400, { message: `Slug "${slug}" tidak boleh dipakai.` });
  return slug;
}

async function assertNoCategoryClash(env: Env, slug: string) {
  const r = await env.DB.prepare('SELECT 1 FROM categories WHERE slug = ?').bind(slug).first();
  if (r) throw new HTTPException(409, { message: `Slug "${slug}" sudah dipakai kategori.` });
}

function pageArgs(b: PageBody) {
  return [
    JSON.stringify(b.content_json ?? {}), cleanHtml(b.content_html ?? ''), b.meta_description ?? '',
    b.published === false ? 0 : 1, b.in_footer === false ? 0 : 1, Number(b.sort_order) || 0,
  ];
}

pages.post('/', async (c) => {
  const b = await c.req.json<PageBody>();
  if (!b.title?.trim()) throw new HTTPException(400, { message: 'Judul wajib diisi.' });
  const slug = await uniqueSlug(c.env, 'pages', checkSlug(b));
  await assertNoCategoryClash(c.env, slug);
  const row = await c.env.DB.prepare(
    'INSERT INTO pages (title, slug, content_json, content_html, meta_description, published, in_footer, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
  ).bind(b.title.trim(), slug, ...pageArgs(b)).first<{ id: number }>();
  c.executionCtx.waitUntil(triggerBuild(c.env, `halaman ${slug} dibuat`));
  return c.json({ id: row!.id }, 201);
});

pages.put('/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<PageBody>();
  const old = await c.env.DB.prepare('SELECT slug FROM pages WHERE id = ?').bind(id).first<{ slug: string }>();
  if (!old) throw new HTTPException(404, { message: 'Halaman tidak ditemukan.' });
  if (!b.title?.trim()) throw new HTTPException(400, { message: 'Judul wajib diisi.' });
  let slug = checkSlug(b);
  if (slug !== old.slug) {
    slug = await uniqueSlug(c.env, 'pages', slug, id);
    await assertNoCategoryClash(c.env, slug);
  }
  await c.env.DB.prepare(
    'UPDATE pages SET title=?, slug=?, content_json=?, content_html=?, meta_description=?, published=?, in_footer=?, sort_order=?, updated_at=? WHERE id=?',
  ).bind(b.title.trim(), slug, ...pageArgs(b), nowIso(), id).run();
  if (slug !== old.slug) await addRedirect(c.env, `/${old.slug}`, `/${slug}`);
  c.executionCtx.waitUntil(triggerBuild(c.env, `halaman ${slug} diubah`));
  return c.json({ ok: true, slug });
});

pages.delete('/:id{[0-9]+}', async (c) => {
  await c.env.DB.prepare('DELETE FROM pages WHERE id = ?').bind(Number(c.req.param('id'))).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'halaman dihapus'));
  return c.json({ ok: true });
});

export default pages;
