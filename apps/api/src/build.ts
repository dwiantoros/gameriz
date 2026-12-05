import type { Env } from './env';

// Rebuilding the static site runs a GitHub Actions workflow, and every runner minute counts against the private
// repo's Actions quota. So content changes do not start a build right away: triggerBuild() only queues a row in
// build_jobs, and the CMS cron (every 5 minutes, see index.ts) starts ONE build for everything queued since the last
// tick (dispatchQueuedBuilds). The 5-minute tick is the debounce; the workflow no longer sleeps on a billed runner.
// A just-published article is still reachable right away: the public Worker renders it from D1 until the build lands.

/** Queue a rebuild; the next cron tick (at most 5 minutes) starts it. */
export async function triggerBuild(env: Env, reason: string): Promise<void> {
  await env.DB.prepare("INSERT INTO build_jobs (reason, status) VALUES (?, 'queued')").bind(reason).run();
}

/** Start a rebuild now (the "Rebuild" buttons): also covers everything already queued. */
export async function triggerBuildNow(env: Env, reason: string): Promise<void> {
  await triggerBuild(env, reason);
  await dispatchQueuedBuilds(env);
}

/** Cron: start one build for every queued change, and mark those rows with the result. */
export async function dispatchQueuedBuilds(env: Env): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id, reason FROM build_jobs WHERE status = 'queued' ORDER BY id").all<{ id: number; reason: string }>();
  if (!results.length) return;
  const lastId = results[results.length - 1].id;
  const reason = results.map((r) => r.reason).join('; ').slice(0, 1000);
  const { status, message } = await dispatch(env, reason);
  await env.DB.prepare("UPDATE build_jobs SET status = ?, message = ? WHERE status = 'queued' AND id <= ?").bind(status, message, lastId).run();
}

async function dispatch(env: Env, reason: string): Promise<{ status: string; message: string }> {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || env.GITHUB_REPO.startsWith('OWNER/')) {
    return { status: 'skipped', message: 'GITHUB_TOKEN / GITHUB_REPO belum diatur' };
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'gameriz-cms',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ event_type: 'cms-publish', client_payload: { reason } }),
    });
    if (res.ok) return { status: 'dispatched', message: '' };
    return { status: 'failed', message: `GitHub ${res.status}: ${(await res.text()).slice(0, 300)}` };
  } catch (e) {
    return { status: 'failed', message: String(e).slice(0, 300) };
  }
}

/**
 * Purges everything in the Cloudflare cache of the site's zone (www, media, admin), so readers get the latest
 * deploy and replaced images right away. Every attempt is logged in build_jobs next to the builds.
 */
export async function purgeCache(env: Env, reason: string): Promise<{ ok: boolean; message: string }> {
  const log = (status: string, message: string) =>
    env.DB.prepare('INSERT INTO build_jobs (reason, status, message) VALUES (?, ?, ?)').bind(reason, status, message).run();
  const token = env.CLOUDFLARE_PURGE_TOKEN;
  if (!token) {
    const message = 'CLOUDFLARE_PURGE_TOKEN belum diatur (wrangler secret put CLOUDFLARE_PURGE_TOKEN).';
    await log('skipped', message);
    return { ok: false, message };
  }
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    let zoneId = env.CLOUDFLARE_ZONE_ID ?? '';
    if (!zoneId) {
      const domain = new URL(env.SITE_URL).hostname.replace(/^www\./, '');
      const res = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(domain)}`, { headers });
      const data = (await res.json()) as { result?: { id: string }[] };
      zoneId = data.result?.[0]?.id ?? '';
      if (!zoneId) throw new Error(`Zona ${domain} tidak ditemukan (token butuh izin Zone Read, atau isi CLOUDFLARE_ZONE_ID).`);
    }
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ purge_everything: true }),
    });
    const data = (await res.json().catch(() => ({}))) as { success?: boolean; errors?: { message: string }[] };
    if (!res.ok || !data.success) {
      throw new Error(`Cloudflare ${res.status}: ${(data.errors ?? []).map((e) => e.message).join('; ') || 'gagal'}`);
    }
    await log('purged', '');
    return { ok: true, message: 'Cache Cloudflare dibersihkan.' };
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    await log('failed', message);
    return { ok: false, message };
  }
}
