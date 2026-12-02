import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { MEDIA_WIDTHS, mediaUrl } from '@gameriz/shared';
import type { AppEnv } from '../env';
import { hasRole, isLocalDev } from '../auth';

/** Real WebP bytes ("RIFF" .... "WEBP"), not just a browser-declared MIME type. */
async function isWebp(f: File): Promise<boolean> {
  const head = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  return head.length === 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
}

const pageOffset = (page: string | undefined, limit: number) => (Math.min(1000, Math.max(1, Math.floor(Number(page)) || 1)) - 1) * limit;

// CMS-4. Images are converted to WebP 400/800/1600 in the browser before upload
// (see apps/admin/src/lib/image.ts), so the Worker only stores bytes and never resizes.
const media = new Hono<AppEnv>();

const MAX_BYTES = 5 * 1024 * 1024;

interface MediaRow {
  id: number;
  key: string;
  filename: string;
  width: number;
  height: number;
  bytes: number;
  alt: string;
  credit: string;
  created_at: string;
}

media.get('/', async (c) => {
  const { q, page } = c.req.query();
  const limit = 40;
  const offset = pageOffset(page, limit);
  const args: unknown[] = [];
  let where = '';
  if (q) {
    where = 'WHERE filename LIKE ? OR alt LIKE ? OR credit LIKE ?';
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT id, key, filename, width, height, bytes, alt, credit, created_at FROM media ${where} ORDER BY id DESC LIMIT ${limit + 1} OFFSET ${offset}`,
  ).bind(...args).all<MediaRow>();
  const base = c.env.MEDIA_BASE_URL;
  return c.json({
    items: results.slice(0, limit).map((m) => ({ ...m, thumb: mediaUrl(base, m.key, 400), url: mediaUrl(base, m.key, 800), large: mediaUrl(base, m.key, 1600) })),
    hasMore: results.length > limit,
  });
});

media.get('/:id{[0-9]+}', async (c) => {
  const m = await c.env.DB.prepare('SELECT id, key, filename, width, height, bytes, alt, credit, created_at FROM media WHERE id = ?')
    .bind(Number(c.req.param('id'))).first<MediaRow>();
  if (!m) throw new HTTPException(404, { message: 'Media tidak ditemukan.' });
  const base = c.env.MEDIA_BASE_URL;
  return c.json({ ...m, thumb: mediaUrl(base, m.key, 400), url: mediaUrl(base, m.key, 800), large: mediaUrl(base, m.key, 1600) });
});

media.post('/', async (c) => {
  const user = c.get('user');
  const form = await c.req.formData();
  const width = Number(form.get('width'));
  const height = Number(form.get('height'));
  const filename = String(form.get('filename') ?? '').slice(0, 200);
  const alt = String(form.get('alt') ?? '').slice(0, 300);
  const credit = String(form.get('credit') ?? '').slice(0, 300);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 10000 || height > 10000) {
    throw new HTTPException(400, { message: 'Ukuran gambar tidak diketahui.' });
  }

  const files: { w: number; file: File }[] = [];
  for (const w of MEDIA_WIDTHS) {
    const f = form.get(`w${w}`) as unknown;
    if (!(f instanceof File)) throw new HTTPException(400, { message: `Varian ${w}px tidak ada.` });
    if (f.type !== 'image/webp') throw new HTTPException(400, { message: 'Gambar harus WebP (dikonversi otomatis di browser).' });
    if (f.size > MAX_BYTES) throw new HTTPException(413, { message: 'Gambar terlalu besar.' });
    if (!(await isWebp(f))) throw new HTTPException(400, { message: 'Isi file bukan gambar WebP.' });
    files.push({ w, file: f });
  }

  const d = new Date();
  const key = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID().slice(0, 8)}-${
    filename.replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'gambar'
  }`;
  let bytes = 0;
  for (const { w, file } of files) {
    bytes += file.size;
    await c.env.MEDIA.put(`${key}-${w}.webp`, file.stream(), {
      httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
    });
  }
  const row = await c.env.DB.prepare(
    'INSERT INTO media (key, filename, width, height, bytes, alt, credit, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *',
  ).bind(key, filename, width, height, bytes, alt, credit, user.id).first<MediaRow>();
  const base = c.env.MEDIA_BASE_URL;
  return c.json({ ...row!, thumb: mediaUrl(base, key, 400), url: mediaUrl(base, key, 800), large: mediaUrl(base, key, 1600) }, 201);
});

media.put('/:id{[0-9]+}', async (c) => {
  // Writers may only edit alt/credit of images they uploaded; editors and admins may edit any.
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const row = await c.env.DB.prepare('SELECT uploaded_by FROM media WHERE id = ?').bind(id).first<{ uploaded_by: number | null }>();
  if (!row) throw new HTTPException(404, { message: 'Media tidak ditemukan.' });
  if (!hasRole(user, 'editor') && row.uploaded_by !== user.id) throw new HTTPException(403, { message: 'Hanya pengunggah atau Editor yang bisa mengubah media ini.' });
  const b = await c.req.json<{ alt?: string; credit?: string }>();
  await c.env.DB.prepare('UPDATE media SET alt = ?, credit = ? WHERE id = ?')
    .bind(String(b.alt ?? '').slice(0, 300), String(b.credit ?? '').slice(0, 300), id).run();
  return c.json({ ok: true });
});

media.delete('/:id{[0-9]+}', async (c) => {
  if (!hasRole(c.get('user'), 'editor')) throw new HTTPException(403, { message: 'Hanya Editor/Admin yang bisa menghapus media.' });
  const id = Number(c.req.param('id'));
  const used = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE featured_media_id = ? OR og_media_id = ?').bind(id, id).first<{ n: number }>();
  if (used && used.n > 0) throw new HTTPException(409, { message: `Gambar dipakai sebagai gambar utama di ${used.n} artikel.` });
  const row = await c.env.DB.prepare('SELECT key FROM media WHERE id = ?').bind(id).first<{ key: string }>();
  if (!row) throw new HTTPException(404, { message: 'Media tidak ditemukan.' });
  await c.env.MEDIA.delete(MEDIA_WIDTHS.map((w) => `${row.key}-${w}.webp`));
  await c.env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// Local development only: there is no public R2 domain under `wrangler dev`, so images are streamed
// from the bucket. In production MEDIA_BASE_URL points at media.gameriz.com (public R2 custom domain).
media.get('/file/*', async (c) => {
  if (!isLocalDev(c.req.raw, c.env)) throw new HTTPException(404);
  const key = c.req.path.replace(/^\/api\/media\/file\//, '');
  if (key.includes('..')) throw new HTTPException(404);
  const obj = await c.env.MEDIA.get(key);
  if (!obj) throw new HTTPException(404);
  return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream' } });
});

export default media;
