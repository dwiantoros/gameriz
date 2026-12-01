import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, Env } from './env';
import { requireRole, requireUser } from './auth';
import { triggerBuild } from './build';
import { nowIso } from './db';
import posts from './routes/posts';
import media from './routes/media';
import taxonomy from './routes/taxonomy';
import pages from './routes/pages';
import settings from './routes/settings';
import admin from './routes/admin';
import ai from './routes/ai';
import dashboard from './routes/dashboard';

const app = new Hono<AppEnv>().basePath('/api');

// Simple guard against cross-site form posts: state-changing requests must be JSON or come from our origin.
app.use('*', async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('Origin');
    if (origin && new URL(origin).host !== new URL(c.req.url).host) throw new HTTPException(403, { message: 'Origin ditolak.' });
  }
  await next();
});

app.use('*', requireUser);

app.get('/me', (c) => c.json(c.get('user')));
app.route('/posts', posts);
app.route('/media', media);
app.route('/', taxonomy); // /categories, /tags
app.use('/pages/*', requireRole('admin'));
app.use('/pages', requireRole('admin'));
app.route('/pages', pages);
app.route('/settings', settings);
app.route('/', admin); // /users, /redirects, /not-found, /builds
app.route('/ai', ai);
app.route('/dashboard', dashboard);

app.notFound((c) => c.json({ error: 'Tidak ditemukan' }, 404));
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message || 'Error' }, err.status);
  console.error(err);
  return c.json({ error: 'Terjadi kesalahan di server.' }, 500);
});

/** CMS-3: publish scheduled posts whose time has come, then rebuild the static site. */
async function publishScheduled(env: Env): Promise<void> {
  const now = nowIso();
  const { results } = await env.DB.prepare(
    "UPDATE posts SET status = 'published', updated_at = COALESCE(updated_at, published_at) WHERE status = 'scheduled' AND published_at <= ? RETURNING id",
  ).bind(now).all<{ id: number }>();
  if (results.length) await triggerBuild(env, `jadwal terbit: ${results.map((r) => '#' + r.id).join(', ')}`);
}

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(publishScheduled(env));
  },
} satisfies ExportedHandler<Env>;
