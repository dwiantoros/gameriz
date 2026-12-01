import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isValidSlug, slugify, type Role } from '@gameriz/shared';
import type { AppEnv } from '../env';
import { requireRole } from '../auth';
import { triggerBuild } from '../build';
import { addRedirect, uniqueSlug } from '../db';

// Users (CMS-6), redirects + 404 log (CMS-10), and build jobs.
const admin = new Hono<AppEnv>();

// ----- users. Everyone can list authors (for the byline picker); only admins manage.

admin.get('/users', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, email, name, slug, role, bio, expertise, avatar_url, social_json, active, created_at FROM users ORDER BY name',
  ).all();
  return c.json(results);
});

interface UserBody {
  email: string;
  name: string;
  slug: string;
  role: Role;
  bio: string;
  expertise: string;
  avatar_url: string;
  social: Record<string, string>;
  active: boolean;
}

function userArgs(b: UserBody) {
  if (!['admin', 'editor', 'writer'].includes(b.role)) throw new HTTPException(400, { message: 'Peran tidak valid.' });
  if (!b.name?.trim()) throw new HTTPException(400, { message: 'Nama wajib diisi.' });
  return [b.name.trim(), b.role, b.bio ?? '', b.expertise ?? '', b.avatar_url ?? '', JSON.stringify(b.social ?? {}), b.active === false ? 0 : 1];
}

admin.post('/users', requireRole('admin'), async (c) => {
  const b = await c.req.json<UserBody>();
  const email = (b.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HTTPException(400, { message: 'Email tidak valid.' });
  const slug = await uniqueSlug(c.env, 'users', slugify(b.slug || b.name || email.split('@')[0]));
  const [name, ...rest] = userArgs(b);
  try {
    const row = await c.env.DB.prepare(
      'INSERT INTO users (email, name, slug, role, bio, expertise, avatar_url, social_json, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
    ).bind(email, name, slug, ...rest).first<{ id: number }>();
    return c.json({ id: row!.id }, 201);
  } catch {
    throw new HTTPException(409, { message: 'Email sudah terdaftar.' });
  }
});

admin.put('/users/:id{[0-9]+}', async (c) => {
  const me = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json<UserBody>();
  const old = await c.env.DB.prepare('SELECT slug, role FROM users WHERE id = ?').bind(id).first<{ slug: string; role: Role }>();
  if (!old) throw new HTTPException(404, { message: 'Pengguna tidak ditemukan.' });
  // Non-admins may edit their own author profile (bio, expertise), but not their role.
  if (me.role !== 'admin') {
    if (me.id !== id) throw new HTTPException(403, { message: 'Hanya Admin yang bisa mengubah pengguna lain.' });
    b.role = old.role;
    b.active = true;
  }
  if (me.id === id && me.role === 'admin' && b.role !== 'admin') {
    throw new HTTPException(400, { message: 'Anda tidak bisa menurunkan peran akun sendiri.' });
  }
  let slug = slugify(b.slug || b.name);
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(c.env, 'users', slug, id);
  const [name, ...rest] = userArgs(b);
  await c.env.DB.prepare(
    'UPDATE users SET name=?, slug=?, role=?, bio=?, expertise=?, avatar_url=?, social_json=?, active=? WHERE id=?',
  ).bind(name, slug, ...rest, id).run();
  if (slug !== old.slug) await addRedirect(c.env, `/penulis/${old.slug}`, `/penulis/${slug}`);
  c.executionCtx.waitUntil(triggerBuild(c.env, `profil penulis ${slug} diubah`));
  return c.json({ ok: true });
});

// ----- redirects (editor+)

admin.get('/redirects', requireRole('editor'), async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM redirects ORDER BY id DESC LIMIT 1000').all();
  return c.json(results);
});

function cleanPath(p: string): string {
  const s = String(p ?? '').trim();
  if (!s.startsWith('/') || /\s/.test(s)) throw new HTTPException(400, { message: `Path "${s}" harus diawali "/" dan tanpa spasi.` });
  return s.length > 1 ? s.replace(/\/$/, '') : s;
}

admin.post('/redirects', requireRole('editor'), async (c) => {
  const b = await c.req.json<{ from_path: string; to_path: string }>();
  const from = cleanPath(b.from_path);
  const to = b.to_path.startsWith('http') ? b.to_path.trim() : cleanPath(b.to_path);
  await addRedirect(c.env, from, to);
  await c.env.DB.prepare('DELETE FROM not_found_log WHERE path = ?').bind(from).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'redirect ditambah'));
  return c.json({ ok: true }, 201);
});

admin.delete('/redirects/:id{[0-9]+}', requireRole('editor'), async (c) => {
  await c.env.DB.prepare('DELETE FROM redirects WHERE id = ?').bind(Number(c.req.param('id'))).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'redirect dihapus'));
  return c.json({ ok: true });
});

admin.get('/not-found', requireRole('editor'), async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM not_found_log ORDER BY hits DESC LIMIT 200').all();
  return c.json(results);
});

admin.delete('/not-found', requireRole('editor'), async (c) => {
  await c.env.DB.prepare('DELETE FROM not_found_log').run();
  return c.json({ ok: true });
});

// ----- builds

admin.get('/builds', requireRole('editor'), async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM build_jobs ORDER BY id DESC LIMIT 50').all();
  return c.json(results);
});

admin.post('/builds', requireRole('editor'), async (c) => {
  await triggerBuild(c.env, `manual oleh ${c.get('user').name}`);
  return c.json({ ok: true });
});

export default admin;
