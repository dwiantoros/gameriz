import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { slugify, type Role } from '@gameriz/shared';
import type { AppEnv, CurrentUser, Env } from './env';

// Login is handled by Cloudflare Access (Zero Trust) in front of admin.gameriz.com: it enforces the
// identity provider and 2FA/passkey policy. The Worker verifies the Access JWT on every API call and
// maps the email to a role stored in D1, so passwords are never hashed or stored here.

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksDomain = '';

/** `wrangler dev` on this machine. DEV_USER_EMAIL is ignored anywhere else, even if it is set by mistake. */
export function isLocalDev(req: Request, env: Env): boolean {
  if (!env.DEV_USER_EMAIL) return false;
  const host = new URL(req.url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

async function emailFromAccess(req: Request, env: Env): Promise<string> {
  if (isLocalDev(req, env)) return env.DEV_USER_EMAIL!;
  const token = req.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) throw new HTTPException(401, { message: 'Belum login (Cloudflare Access).' });
  if (!jwks || jwksDomain !== env.ACCESS_TEAM_DOMAIN) {
    jwks = createRemoteJWKSet(new URL(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`));
    jwksDomain = env.ACCESS_TEAM_DOMAIN;
  }
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://${env.ACCESS_TEAM_DOMAIN}`,
      audience: env.ACCESS_AUD,
      algorithms: ['RS256'],
      clockTolerance: 30,
      requiredClaims: ['exp', 'iat'],
    });
    const email = typeof payload.email === 'string' ? payload.email.trim() : '';
    if (!email || email.length > 254 || !email.includes('@')) throw new Error('no email');
    return email;
  } catch (e) {
    // Say which check failed, using only the caller's own token claims (never the configured values), so a wrong
    // ACCESS_AUD / ACCESS_TEAM_DOMAIN after moving the Access app can be fixed from the error alone.
    let hint = '';
    try {
      const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { aud?: string | string[]; iss?: string };
      const aud = Array.isArray(claims.aud) ? claims.aud[0] : claims.aud;
      if (claims.iss && claims.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) hint = ` Sesi login dari team Access lama (${claims.iss}). Buka /cdn-cgi/access/logout lalu login lagi.`;
      else if (aud && aud !== env.ACCESS_AUD) hint = ` AUD token: ${aud} (cek ACCESS_AUD).`;
      else if (e instanceof Error && /exp/i.test(e.message)) hint = ' Sesi kedaluwarsa, muat ulang halaman.';
    } catch {}
    throw new HTTPException(401, { message: `Token Cloudflare Access tidak valid.${hint}` });
  }
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const email = await emailFromAccess(c.req.raw, c.env);
  let user = await c.env.DB.prepare(
    'SELECT id, email, name, slug, role FROM users WHERE email = ? AND active = 1',
  ).bind(email).first<CurrentUser>();

  // First login of the bootstrap admin creates the account.
  if (!user && c.env.BOOTSTRAP_ADMIN_EMAIL && email.toLowerCase() === c.env.BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
    if (!count || count.n === 0) {
      const name = email.split('@')[0];
      user = await c.env.DB.prepare(
        "INSERT INTO users (email, name, slug, role) VALUES (?, ?, ?, 'admin') RETURNING id, email, name, slug, role",
      ).bind(email, name, slugify(name) || 'admin').first<CurrentUser>();
    }
  }
  if (!user) throw new HTTPException(403, { message: `Akun ${email} belum terdaftar di CMS. Minta Admin menambahkan.` });
  c.set('user', user);
  await next();
});

const RANK: Record<Role, number> = { writer: 1, editor: 2, admin: 3 };

export function hasRole(user: CurrentUser, min: Role): boolean {
  return RANK[user.role] >= RANK[min];
}

export const requireRole = (min: Role) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!hasRole(c.get('user'), min)) throw new HTTPException(403, { message: 'Peran Anda tidak punya akses ke fitur ini.' });
    await next();
  });
