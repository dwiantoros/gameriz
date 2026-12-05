import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { todayWib } from '@gameriz/shared';
import type { AppEnv, Env } from './env';
import { isLocalDev, requireRole, requireUser } from './auth';
import { dispatchQueuedBuilds, triggerBuild } from './build';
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

// Security headers on every API response: JSON is never cached by shared caches, never sniffed as HTML,
// never framed, and cannot load anything if a response were ever rendered as a document.
app.use('*', async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set('Cache-Control', 'no-store');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'same-origin');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
});

// CSRF guard. Login rides on the Cloudflare Access cookie, so every state-changing request must come from the
// CMS itself: same origin (Origin / Sec-Fetch-Site) and a JSON or multipart body (an HTML form on another site
// cannot send application/json without a CORS preflight, which this API never answers).
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
app.use('*', async (c, next) => {
  if (!SAFE_METHODS.includes(c.req.method)) {
    const self = new URL(c.req.url).host;
    const origin = c.req.header('Origin');
    let sameOrigin = false;
    if (origin) {
      try {
        sameOrigin = origin !== 'null' && new URL(origin).host === self;
      } catch {
        sameOrigin = false;
      }
    } else {
      // Browsers always send Origin on cross-site POST/PUT/DELETE; without it, trust only Fetch Metadata.
      const site = c.req.header('Sec-Fetch-Site');
      sameOrigin = site === 'same-origin' || site === 'none' || (!site && isLocalDev(c.req.raw, c.env));
    }
    if (!sameOrigin) throw new HTTPException(403, { message: 'Origin ditolak.' });
    const type = (c.req.header('Content-Type') ?? '').toLowerCase();
    const hasBody = c.req.method !== 'DELETE' || Number(c.req.header('Content-Length') ?? 0) > 0;
    if (hasBody && !type.startsWith('application/json') && !type.startsWith('multipart/form-data')) {
      throw new HTTPException(415, { message: 'Content-Type harus application/json.' });
    }
  }
  await next();
});

// Request body limits: 32 MB for image uploads (3 WebP sizes, each max 5 MB, plus form overhead), 2 MB otherwise.
app.use('/media', bodyLimit({ maxSize: 32 * 1024 * 1024, onError: (c) => c.json({ error: 'Unggahan terlalu besar.' }, 413) }));
app.use('*', async (c, next) => {
  if (c.req.path === '/api/media' && c.req.method === 'POST') return next();
  return bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (cc) => cc.json({ error: 'Data terlalu besar (maks 2 MB).' }, 413) })(c, next);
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
app.route('/', admin); // /users, /redirects, /builds
app.route('/ai', ai);
app.route('/dashboard', dashboard);

app.notFound((c) => c.json({ error: 'Tidak ditemukan' }, 404));
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message || 'Error' }, err.status);
  // Malformed JSON body: a client error, not a server error.
  if (err instanceof SyntaxError) return c.json({ error: 'Format data (JSON) tidak valid.' }, 400);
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

/**
 * Direct-sold ads have a schedule (YYYY-MM-DD WIB) but the site is static: once a day, when a campaign starts today or
 * ended yesterday, rebuild so the slot switches between the sponsor and AdSense. One build per day at most (the reason
 * text is the dedupe key); the browser already hides an ended creative before that build lands.
 */
async function rebuildForAdSchedule(env: Env): Promise<void> {
  const today = todayWib();
  const yesterday = todayWib(Date.now() - 86_400_000);
  const reason = `jadwal iklan ${today}`;
  const [slots, sponsor, done] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS n FROM ad_slots WHERE source = 'direct' AND enabled = 1 AND json_valid(direct_json)
          AND (json_extract(direct_json, '$.starts_at') = ? OR json_extract(direct_json, '$.ends_at') = ?)`,
    ).bind(today, yesterday).first<{ n: number }>(),
    env.DB.prepare("SELECT value FROM settings WHERE key = 'sponsor'").first<{ value: string }>(),
    env.DB.prepare('SELECT 1 AS x FROM build_jobs WHERE reason = ? LIMIT 1').bind(reason).first(),
  ]);
  if (done) return;
  let gameEnded = false;
  try {
    gameEnded = (JSON.parse(sponsor?.value ?? '{}') as { ends_at?: string }).ends_at === yesterday;
  } catch {}
  if ((slots?.n ?? 0) > 0 || gameEnded) await triggerBuild(env, reason);
}

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    // In order: the first two may queue a build, then one build starts for everything queued since the last tick.
    ctx.waitUntil(
      (async () => {
        await publishScheduled(env).catch((e) => console.error('scheduled posts', e));
        await rebuildForAdSchedule(env).catch((e) => console.error('ad schedule', e));
        await dispatchQueuedBuilds(env);
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
