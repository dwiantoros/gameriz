import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, Env } from '../env';
import { isPublicWebUrl } from '../net';
import { hasRole } from '../auth';
import { saveDraft, type Category, type GenerateBody, type GenerateContext, type Provider } from '../ai/common';
import { DEFAULT_WORKERS_AI_MODEL, generateWithWorkersAi } from '../ai/workers-ai';
import { CLAUDE_MODEL, generateWithClaude } from '../ai/claude';

// "Tulis dengan AI": generates an article DRAFT from a keyword or from a reference URL (used only as a
// fact source). Never published automatically: the draft is marked as AI-written for an editor to check.
//
// Providers:
//  - workers-ai (default, free): Cloudflare Workers AI, included in Workers Free (10,000 Neurons/day).
//  - claude (optional, paid): only offered when ANTHROPIC_API_KEY is set. Better writing + real web research.
//
// Why the guardrails: rewritten copies of other media are low-value content for AdSense and Google's spam
// policies (scaled content abuse), and a copyright risk. So the prompt requires original writing, and every
// reference URL is listed as a source.

const ai = new Hono<AppEnv>();
const DEFAULT_DAILY_LIMIT = 20;

export function providers(env: Env) {
  return {
    'workers-ai': { available: !!env.AI, model: env.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL, free: true, web_research: false },
    claude: { available: !!env.ANTHROPIC_API_KEY, model: CLAUDE_MODEL, free: false, web_research: true },
  };
}

export const dailyLimit = (env: Env) => Number(env.AI_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;

export async function dailyCount(env: Env, userId: number): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_jobs WHERE user_id = ? AND created_at >= ? AND status != 'failed'")
    .bind(userId, since).first<{ n: number }>();
  return r?.n ?? 0;
}

ai.get('/status', async (c) => {
  const limit = Number(c.env.AI_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;
  const used = await dailyCount(c.env, c.get('user').id);
  const p = providers(c.env);
  return c.json({ enabled: p['workers-ai'].available || p.claude.available, limit, used, providers: p });
});

ai.post('/generate', async (c) => {
  const env = c.env;
  const user = c.get('user');
  const b = await c.req.json<GenerateBody>();
  const p = providers(env);
  const provider: Provider = b.provider === 'claude' ? 'claude' : 'workers-ai';
  if (!p[provider].available) {
    throw new HTTPException(503, {
      message: provider === 'claude'
        ? 'Claude belum aktif (ANTHROPIC_API_KEY belum diatur).'
        : 'Workers AI tidak tersedia di mode lokal offline. Jalankan "npm run dev:api:ai" setelah "npx wrangler login", atau coba di admin yang sudah di-deploy.',
    });
  }

  const input = String(b.input ?? '').trim();
  if (b.mode !== 'keyword' && b.mode !== 'url') throw new HTTPException(400, { message: 'Mode tidak valid.' });
  if (!input || input.length > 500) throw new HTTPException(400, { message: 'Isi kata kunci atau URL (maks 500 karakter).' });
  if (b.mode === 'url') {
    let u: URL;
    try {
      u = new URL(input);
    } catch {
      throw new HTTPException(400, { message: 'URL referensi tidak valid.' });
    }
    if (!isPublicWebUrl(u)) throw new HTTPException(400, { message: 'URL harus halaman web publik (http/https), bukan alamat IP, localhost, atau situs ini sendiri.' });
  }
  const limit = Number(env.AI_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;
  if ((await dailyCount(env, user.id)) >= limit) throw new HTTPException(429, { message: `Batas ${limit} draf AI per 24 jam sudah tercapai.` });

  const { results: cats } = await env.DB.prepare('SELECT id, name, slug FROM categories WHERE active = 1 ORDER BY sort_order').all<Category>();
  if (!cats.length) throw new HTTPException(400, { message: 'Belum ada kanal aktif.' });
  const chosen = b.category_id ? cats.find((x) => x.id === Number(b.category_id)) ?? null : null;
  const siteRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<{ value: string }>();
  const siteName = (siteRow && (JSON.parse(siteRow.value).name as string)) || 'Gameriz';

  const job = await env.DB.prepare('INSERT INTO ai_jobs (user_id, mode, input, model) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(user.id, b.mode, input, p[provider].model).first<{ id: number }>();
  const jobId = job!.id;

  // Stream NDJSON progress lines to the browser while the model writes (30 s - 3 min). The Worker only
  // awaits network I/O here, which does not count toward the CPU limit; heartbeats keep the connection open.
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const send = async (obj: Record<string, unknown>) => {
    await writer.write(enc.encode(JSON.stringify(obj) + '\n')).catch(() => {});
  };

  const run = async () => {
    const started = Date.now();
    const heartbeat = setInterval(() => send({ type: 'progress', message: 'Menulis…', seconds: Math.round((Date.now() - started) / 1000) }), 8000);
    try {
      const ctx: GenerateContext = {
        env,
        body: { ...b, input },
        categories: cats,
        chosen,
        siteName,
        today: new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: 'Asia/Jakarta' }).format(new Date()),
        send,
      };
      const { output, usage, model } = provider === 'claude' ? await generateWithClaude(ctx) : await generateWithWorkersAi(ctx);
      await send({ type: 'progress', message: 'Menyimpan draf…' });
      const postId = await saveDraft(env, user.id, output, cats, chosen?.id ?? null, b.mode === 'url' ? input : null);
      await env.DB.prepare(
        "UPDATE ai_jobs SET status = 'done', post_id = ?, model = ?, input_tokens = ?, output_tokens = ?, web_searches = ? WHERE id = ?",
      ).bind(postId, model, usage.input_tokens, usage.output_tokens, usage.web_searches, jobId).run();
      await send({ type: 'done', provider, post_id: postId, title: output.title, fact_check_notes: output.fact_check_notes, usage });
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await env.DB.prepare("UPDATE ai_jobs SET status = 'failed', error = ? WHERE id = ?").bind(message, jobId).run();
      await send({ type: 'error', message });
    } finally {
      clearInterval(heartbeat);
      await writer.close().catch(() => {});
    }
  };
  c.executionCtx.waitUntil(run());

  return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
});

ai.get('/jobs', async (c) => {
  const user = c.get('user');
  const own = hasRole(user, 'editor') ? '' : 'WHERE j.user_id = ?';
  const stmt = c.env.DB.prepare(
    `SELECT j.id, j.mode, j.input, j.status, j.post_id, j.model, j.input_tokens, j.output_tokens, j.web_searches, j.error, j.created_at, u.name AS user_name
       FROM ai_jobs j LEFT JOIN users u ON u.id = j.user_id ${own} ORDER BY j.id DESC LIMIT 30`,
  );
  const { results } = await (own ? stmt.bind(user.id) : stmt).all();
  return c.json(results);
});

export default ai;
