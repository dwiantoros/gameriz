import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { RESERVED_SLUGS, RESERVED_SLUGS_EN, isValidSlug, slugify } from '@gameriz/shared';
import type { AppEnv, Env } from '../env';
import { cleanHtml, cleanText } from '../sanitize';
import { triggerBuild } from '../build';
import { addRedirect, nowIso, snapshot, uniqueSlug } from '../db';

// CMS-7: static pages (Tentang, Redaksi, Kontak, Kebijakan Privasi, Disclaimer, Pedoman Media Siber, ...).
// Mounted behind requireRole('admin').
const pages = new Hono<AppEnv>();

pages.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, title, slug, published, in_footer, sort_order, updated_at, title_en, slug_en, published_en, content_html_en != '' AS has_en_content FROM pages ORDER BY sort_order, title",
  ).all();
  return c.json(results);
});

pages.get('/:id{[0-9]+}', async (c) => {
  const row = await c.env.DB.prepare('SELECT * FROM pages WHERE id = ?').bind(Number(c.req.param('id'))).first<Record<string, unknown>>();
  if (!row) throw new HTTPException(404, { message: 'Halaman tidak ditemukan.' });
  return c.json({
    ...row,
    content_json: JSON.parse(String(row.content_json || '{}')),
    content_json_en: JSON.parse(String(row.content_json_en || '{}')),
  });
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
  title_en: string;
  slug_en: string;
  content_json_en: unknown;
  content_html_en: string;
  meta_description_en: string;
  published_en: boolean;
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

/** English version (/en/{slug_en}): optional. Published only with a title, a slug, and content. */
async function englishArgs(env: Env, b: PageBody, exceptId: number) {
  const title = cleanText(b.title_en, 200);
  const html = cleanHtml(b.content_html_en ?? '');
  let slug = '';
  if (title || b.slug_en) {
    slug = slugify(b.slug_en || title);
    if (!isValidSlug(slug) || RESERVED_SLUGS_EN.includes(slug)) throw new HTTPException(400, { message: `Slug Inggris "${slug}" tidak boleh dipakai.` });
    const clash = await env.DB.prepare(
      "SELECT 1 FROM pages WHERE id != ? AND slug_en = ? UNION SELECT 1 FROM categories WHERE (CASE WHEN slug_en != '' THEN slug_en ELSE slug END) = ?",
    ).bind(exceptId, slug, slug).first();
    if (clash) throw new HTTPException(409, { message: `Slug Inggris "${slug}" sudah dipakai halaman atau kanal lain.` });
  }
  const published = !!b.published_en && !!title && !!slug && html.replace(/<[^>]+>/g, '').trim().length > 0;
  if (b.published_en && !published) throw new HTTPException(400, { message: 'Versi Inggris butuh judul, slug, dan isi sebelum diterbitkan.' });
  return [title, slug, JSON.stringify(b.content_json_en ?? {}), html, cleanText(b.meta_description_en, 300), published ? 1 : 0];
}

/** What the static site shows of a page; empty when it is in neither edition (unpublished pages are not built). */
const publicPage = (env: Env, id: number) =>
  snapshot(
    env,
    `SELECT title, slug, content_html, meta_description, published, in_footer, sort_order, title_en, slug_en, content_html_en,
            meta_description_en, published_en
       FROM pages WHERE id = ? AND (published = 1 OR published_en = 1)`,
    id,
  );

function pageArgs(b: PageBody) {
  return [
    JSON.stringify(b.content_json ?? {}), cleanHtml(b.content_html ?? ''), cleanText(b.meta_description, 300),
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
  ).bind(cleanText(b.title, 200), slug, ...pageArgs(b)).first<{ id: number }>();
  if (b.published !== false) c.executionCtx.waitUntil(triggerBuild(c.env, `halaman ${slug} dibuat`));
  return c.json({ id: row!.id }, 201);
});

pages.put('/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json<PageBody>();
  const old = await c.env.DB.prepare('SELECT slug, slug_en, published_en FROM pages WHERE id = ?').bind(id).first<{ slug: string; slug_en: string; published_en: number }>();
  if (!old) throw new HTTPException(404, { message: 'Halaman tidak ditemukan.' });
  if (!b.title?.trim()) throw new HTTPException(400, { message: 'Judul wajib diisi.' });
  let slug = checkSlug(b);
  if (slug !== old.slug) {
    slug = await uniqueSlug(c.env, 'pages', slug, id);
    await assertNoCategoryClash(c.env, slug);
  }
  const before = await publicPage(c.env, id);
  const en = await englishArgs(c.env, b, id);
  await c.env.DB.prepare(
    `UPDATE pages SET title=?, slug=?, content_json=?, content_html=?, meta_description=?, published=?, in_footer=?, sort_order=?,
      title_en=?, slug_en=?, content_json_en=?, content_html_en=?, meta_description_en=?, published_en=?, updated_at=? WHERE id=?`,
  ).bind(cleanText(b.title, 200), slug, ...pageArgs(b), ...en, nowIso(), id).run();
  if (slug !== old.slug) await addRedirect(c.env, `/${old.slug}`, `/${slug}`);
  if (old.published_en && old.slug_en && en[1] && en[1] !== old.slug_en) await addRedirect(c.env, `/en/${old.slug_en}`, `/en/${en[1]}`);
  // A draft page that stays a draft, or a save with no visible change, needs no rebuild.
  if (before !== (await publicPage(c.env, id))) c.executionCtx.waitUntil(triggerBuild(c.env, `halaman ${slug} diubah`));
  return c.json({ ok: true, slug });
});

pages.delete('/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const wasPublic = (await publicPage(c.env, id)) !== '[]';
  await c.env.DB.prepare('DELETE FROM pages WHERE id = ?').bind(id).run();
  if (wasPublic) c.executionCtx.waitUntil(triggerBuild(c.env, 'halaman dihapus'));
  return c.json({ ok: true });
});

export default pages;
