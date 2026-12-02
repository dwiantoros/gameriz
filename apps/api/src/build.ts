import type { Env } from './env';

// Triggers the GitHub Actions workflow that rebuilds and deploys the static site.
// Debounce (PRD: wait ~2 minutes to batch changes) is done in the workflow itself:
// it sleeps 120 s first and uses a concurrency group with cancel-in-progress, so a burst
// of publishes ends in a single build.
export async function triggerBuild(env: Env, reason: string): Promise<void> {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || env.GITHUB_REPO.startsWith('OWNER/')) {
    await env.DB.prepare("INSERT INTO build_jobs (reason, status, message) VALUES (?, 'skipped', ?)")
      .bind(reason, 'GITHUB_TOKEN / GITHUB_REPO belum diatur').run();
    return;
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
    const status = res.ok ? 'dispatched' : 'failed';
    const message = res.ok ? '' : `GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`;
    await env.DB.prepare('INSERT INTO build_jobs (reason, status, message) VALUES (?, ?, ?)').bind(reason, status, message).run();
  } catch (e) {
    await env.DB.prepare("INSERT INTO build_jobs (reason, status, message) VALUES (?, 'failed', ?)")
      .bind(reason, String(e).slice(0, 300)).run();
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
