import type { Role } from '@gameriz/shared';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  MEDIA_BASE_URL: string;
  SITE_URL: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  GITHUB_REPO: string;
  GITHUB_TOKEN?: string;
  /**
   * Optional secret for the "Bersihkan cache" button: a Cloudflare API token with Zone > Cache Purge
   * (and Zone > Zone > Read when CLOUDFLARE_ZONE_ID is not set), limited to the gameriz.com zone.
   */
  CLOUDFLARE_PURGE_TOKEN?: string;
  /** Optional zone id; looked up from SITE_URL's domain when empty. */
  CLOUDFLARE_ZONE_ID?: string;
  BOOTSTRAP_ADMIN_EMAIL?: string;
  DEV_USER_EMAIL?: string;
  /** Workers AI binding: free AI writer (Workers Free includes 10,000 Neurons per day). */
  AI?: Ai;
  /** Optional Workers AI model override (default @cf/openai/gpt-oss-120b). */
  WORKERS_AI_MODEL?: string;
  /** Optional secret. Adds Claude as a paid, higher-quality AI writer with web research. */
  ANTHROPIC_API_KEY?: string;
  /** Max AI drafts per user per 24 hours (default 20). */
  AI_DAILY_LIMIT?: string;
}

export interface CurrentUser {
  id: number;
  email: string;
  name: string;
  slug: string;
  role: Role;
}

export type AppEnv = { Bindings: Env; Variables: { user: CurrentUser } };
