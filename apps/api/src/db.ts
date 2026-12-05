import type { Env } from './env';

export const nowIso = () => new Date().toISOString();

/**
 * Returns `base`, or `base-2`, `base-3`, ... whichever is free in `table.slug`.
 * Posts and topics (subchannel hubs) share the /{kanal}/{slug} URL space, so each also avoids the other's slugs.
 */
export async function uniqueSlug(
  env: Env, table: 'posts' | 'pages' | 'categories' | 'tags' | 'users' | 'topics', base: string, exceptId?: number,
): Promise<string> {
  const other = table === 'posts' ? 'topics' : table === 'topics' ? 'posts' : null;
  const sql = `SELECT slug FROM ${table} WHERE (slug = ? OR slug LIKE ?) AND id != ?` +
    (other ? ` UNION SELECT slug FROM ${other} WHERE slug = ? OR slug LIKE ?` : '');
  const args = other ? [base, `${base}-%`, exceptId ?? -1, base, `${base}-%`] : [base, `${base}-%`, exceptId ?? -1];
  const { results } = await env.DB.prepare(sql).bind(...args).all<{ slug: string }>();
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

/**
 * What a query returns, as one comparable string. Taken before and after a save, it tells whether anything the
 * static site shows changed, so a save that changes nothing public does not cost a rebuild (GitHub Actions minutes).
 */
export async function snapshot(env: Env, sql: string, ...params: unknown[]): Promise<string> {
  const { results } = await env.DB.prepare(sql).bind(...params).all();
  return JSON.stringify(results);
}

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}
