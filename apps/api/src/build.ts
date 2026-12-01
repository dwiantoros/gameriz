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
