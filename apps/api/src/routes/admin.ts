import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isValidSlug, safeHttpUrl, slugify, type Role } from '@gameriz/shared';
import type { AppEnv } from '../env';
import { requireRole } from '../auth';
import { purgeCache, triggerBuild } from '../build';
import { addRedirect, uniqueSlug } from '../db';
import { cleanText } from '../sanitize';

// Users (CMS-6), redirects + 404 log (CMS-10), and build jobs.
const admin = new Hono<AppEnv>();

// ----- users. Everyone can list authors (for the byline picker); only admins manage.

admin.get('/users', async (c) => {
  const me = c.get('user');
  const { results } = await c.env.DB.prepare(
    'SELECT id, email, name, slug, role, bio, expertise, bio_en, expertise_en, avatar_url, social_json, active, created_at FROM users ORDER BY name',
  ).all<Record<string, unknown>>();
  // Email addresses are login identities: only admins see everyone's; other roles see only their own.
  return c.json(me.role === 'admin' ? results : results.map((u) => (u.id === me.id ? u : { ...u, email: '' })));
});

interface UserBody {
  email: string;
  name: string;
  slug: string;
  role: Role;
  bio: string;
  expertise: string;
  bio_en: string;
  expertise_en: string;
  avatar_url: string;
  social: Record<string, string>;
  active: boolean;
}

const SOCIAL_KEYS = ['instagram', 'x', 'linkedin', 'tiktok', 'youtube', 'facebook', 'website'];

function userArgs(b: UserBody) {
  if (!['admin', 'editor', 'writer'].includes(b.role)) throw new HTTPException(400, { message: 'Peran tidak valid.' });
  const name = cleanText(b.name, 100);
  if (!name) throw new HTTPException(400, { message: 'Nama wajib diisi.' });
  const avatar = String(b.avatar_url ?? '').trim();
  const avatarUrl = avatar ? safeHttpUrl(avatar, { httpsOnly: true }) : '';
  if (avatar && !avatarUrl) throw new HTTPException(400, { message: 'URL foto profil harus diawali https://.' });
  const social: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.social ?? {})) {
    if (!SOCIAL_KEYS.includes(k) || !String(v ?? '').trim()) continue;
    const url = safeHttpUrl(v, { httpsOnly: true });
    if (!url) throw new HTTPException(400, { message: `Tautan ${k} harus URL lengkap https://.` });
    social[k] = url;
  }
  return [
    name, b.role, cleanText(b.bio, 2000), cleanText(b.expertise, 200), cleanText(b.bio_en, 2000), cleanText(b.expertise_en, 200),
    avatarUrl, JSON.stringify(social), b.active === false ? 0 : 1,
  ] as const;
}

admin.post('/users', requireRole('admin'), async (c) => {
  const b = await c.req.json<UserBody>();
  const email = String(b.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HTTPException(400, { message: 'Email tidak valid.' });
  const slug = await uniqueSlug(c.env, 'users', slugify(b.slug || b.name || email.split('@')[0]) || 'penulis');
  const [name, ...rest] = userArgs(b);
  try {
    const row = await c.env.DB.prepare(
      'INSERT INTO users (email, name, slug, role, bio, expertise, bio_en, expertise_en, avatar_url, social_json, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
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
  if (me.id === id && b.active === false) throw new HTTPException(400, { message: 'Anda tidak bisa menonaktifkan akun sendiri.' });
  let slug = slugify(b.slug || b.name || '');
  if (!isValidSlug(slug)) throw new HTTPException(400, { message: 'Slug tidak valid.' });
  if (slug !== old.slug) slug = await uniqueSlug(c.env, 'users', slug, id);
  const [name, ...rest] = userArgs(b);
  await c.env.DB.prepare(
    'UPDATE users SET name=?, slug=?, role=?, bio=?, expertise=?, bio_en=?, expertise_en=?, avatar_url=?, social_json=?, active=? WHERE id=?',
  ).bind(name, slug, ...rest, id).run();
  if (slug !== old.slug) {
    await addRedirect(c.env, `/penulis/${old.slug}`, `/penulis/${slug}`);
    await addRedirect(c.env, `/en/author/${old.slug}`, `/en/author/${slug}`);
  }
  c.executionCtx.waitUntil(triggerBuild(c.env, `profil penulis ${slug} diubah`));
  return c.json({ ok: true });
});

// ----- redirects (editor+)

admin.get('/redirects', requireRole('editor'), async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM redirects ORDER BY id DESC LIMIT 1000').all();
  return c.json(results);
});

// A site path: one leading "/" (never "//host" or "/\host", which browsers treat as another site), no spaces or quotes.
const PATH_RE = /^\/(?![/\\])[^\s<>"'`\\]*$/;

function cleanPath(p: string): string {
  const s = String(p ?? '').trim();
  if (s.length > 500 || !PATH_RE.test(s)) {
    throw new HTTPException(400, { message: `Path "${s.slice(0, 100)}" harus diawali satu "/" dan tanpa spasi.` });
  }
  return s.length > 1 ? s.replace(/\/$/, '') : s;
}

/** Redirect target: a site path or a full http(s) URL. */
function cleanTarget(p: string): string {
  const s = String(p ?? '').trim();
  if (/^https?:/i.test(s)) {
    const url = safeHttpUrl(s);
    if (!url) throw new HTTPException(400, { message: 'URL tujuan tidak valid.' });
    return url;
  }
  return cleanPath(s);
}

admin.post('/redirects', requireRole('editor'), async (c) => {
  const b = await c.req.json<{ from_path: string; to_path: string }>();
  const from = cleanPath(b.from_path);
  const to = cleanTarget(b.to_path);
  await addRedirect(c.env, from, to);
  // Old log rows may hold the same path with doubled slashes ("//game/x"); the site now 301s those to "/game/x".
  await c.env.DB.prepare("DELETE FROM not_found_log WHERE path = ? OR replace(replace(path, '//', '/'), '//', '/') = ?").bind(from, from).run();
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

// ----- player emails from the /game-online email gate (personal data: admins only, like user emails)

admin.get('/game-emails', requireRole('admin'), async (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase().slice(0, 100);
  const all = c.req.query('all') === '1'; // CSV export: every row
  const where = q ? 'WHERE email LIKE ? ESCAPE \'\\\'' : '';
  const args = q ? [`%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`] : [];
  const { results } = await c.env.DB.prepare(
    `SELECT id, email, game, play_seconds, consent_at, created_at FROM game_emails ${where} ORDER BY id DESC ${all ? '' : 'LIMIT 200'}`,
  ).bind(...args).all();
  const stats = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total,
            SUM(created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')) AS day,
            SUM(created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 day')) AS week
       FROM game_emails`,
  ).first<{ total: number; day: number | null; week: number | null }>();
  return c.json({ items: results, total: stats?.total ?? 0, day: stats?.day ?? 0, week: stats?.week ?? 0 });
});

// Deleting one row answers a data-deletion request (UU PDP) for that address.
admin.delete('/game-emails/:id{[0-9]+}', requireRole('admin'), async (c) => {
  await c.env.DB.prepare('DELETE FROM game_emails WHERE id = ?').bind(Number(c.req.param('id'))).run();
  return c.json({ ok: true });
});

// ----- direct-sold (sponsor) ads: views and clicks counted by the public site's Worker (POST /api/ad-event)

admin.get('/ad-stats', requireRole('admin'), async (c) => {
  const days = Math.min(365, Math.max(1, Number(c.req.query('days')) || 30));
  const since = `-${days - 1} day`;
  const [totals, daily] = await Promise.all([
    c.env.DB.prepare(
      `SELECT campaign, slot, SUM(views) AS views, SUM(clicks) AS clicks, MIN(day) AS first_day, MAX(day) AS last_day
         FROM ad_events WHERE day >= date('now', '+7 hours', ?) GROUP BY campaign, slot ORDER BY last_day DESC, campaign, slot`,
    ).bind(since).all(),
    c.env.DB.prepare(
      `SELECT day, SUM(views) AS views, SUM(clicks) AS clicks FROM ad_events WHERE day >= date('now', '+7 hours', ?) GROUP BY day ORDER BY day DESC`,
    ).bind(since).all(),
  ]);
  return c.json({ days, totals: totals.results, daily: daily.results });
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

// Clear the Cloudflare cache; optionally rebuild the site too (fresh data from D1, new asset versions).
admin.post('/cache/purge', requireRole('editor'), async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { rebuild?: boolean };
  const name = c.get('user').name;
  const result = await purgeCache(c.env, `bersihkan cache oleh ${name}`);
  if (body.rebuild) await triggerBuild(c.env, `rebuild + bersihkan cache oleh ${name}`);
  if (!result.ok) throw new HTTPException(c.env.CLOUDFLARE_PURGE_TOKEN ? 502 : 400, { message: result.message });
  return c.json({ ok: true, message: body.rebuild ? `${result.message} Rebuild dijadwalkan.` : result.message });
});

export default admin;
