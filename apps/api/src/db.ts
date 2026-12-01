import type { Env } from './env';

export const nowIso = () => new Date().toISOString();

/** Returns `base`, or `base-2`, `base-3`, ... whichever is free in `table.slug`. */
export async function uniqueSlug(env: Env, table: 'posts' | 'pages' | 'categories' | 'tags' | 'users', base: string, exceptId?: number): Promise<string> {
  const { results } = await env.DB.prepare(`SELECT slug FROM ${table} WHERE (slug = ? OR slug LIKE ?) AND id != ?`)
    .bind(base, `${base}-%`, exceptId ?? -1).all<{ slug: string }>();
  const taken = new Set(results.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** Adds a 301 and repoints older redirects that led to `from`, so there are no chains. */
export async function addRedirect(env: Env, from: string, to: string): Promise<void> {
  if (from === to) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM redirects WHERE from_path = ?').bind(to),
    env.DB.prepare('UPDATE redirects SET to_path = ? WHERE to_path = ?').bind(to, from),
    env.DB.prepare(
      'INSERT INTO redirects (from_path, to_path, status_code) VALUES (?, ?, 301) ON CONFLICT(from_path) DO UPDATE SET to_path = excluded.to_path',
    ).bind(from, to),
  ]);
}

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}
