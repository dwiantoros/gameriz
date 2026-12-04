import type { PostStatus, Role } from '@gameriz/shared';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {}, credentials: 'same-origin' };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  const res = await fetch(`/api${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  put: <T>(p: string, b: unknown) => request<T>('PUT', p, b),
  del: <T>(p: string) => request<T>('DELETE', p),
};

/** POST that answers with NDJSON progress lines (long AI jobs). Resolves with the "done" event; throws on "error". */
export async function streamJob<T extends { type: 'done' }>(
  path: string,
  body: unknown,
  onProgress: (message: string) => void,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const ev = JSON.parse(line) as { type: string; message?: string };
      if (ev.type === 'progress') onProgress(ev.message ?? '');
      else if (ev.type === 'error') throw new Error(ev.message ?? 'Gagal.');
      else if (ev.type === 'done') return ev as unknown as T;
    }
  }
  throw new Error('Koneksi terputus sebelum selesai. Coba lagi.');
}

export interface Me {
  id: number;
  email: string;
  name: string;
  slug: string;
  role: Role;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  disclaimer: string;
  schema_type: string;
  sort_order: number;
  active: number;
  meta_title: string;
  meta_description: string;
  name_en: string;
  slug_en: string;
  description_en: string;
  disclaimer_en: string;
  meta_title_en: string;
  meta_description_en: string;
  post_count: number;
}

/** Subchannel hub inside a channel (Gaming › Mobile Legends at /gaming/mobile-legends). */
export interface Topic {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  intro: string;
  featured_post_ids: number[];
  meta_title: string;
  meta_description: string;
  sort_order: number;
  active: number;
  name_en: string;
  slug_en: string;
  intro_en: string;
  meta_title_en: string;
  meta_description_en: string;
  post_count: number;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  post_count: number;
}

export interface MediaItem {
  id: number;
  key: string;
  filename: string;
  width: number;
  height: number;
  bytes: number;
  alt: string;
  credit: string;
  thumb: string;
  url: string;
  large: string;
  created_at: string;
}

export interface UserRow {
  id: number;
  email: string;
  name: string;
  slug: string;
  role: Role;
  bio: string;
  expertise: string;
  bio_en: string;
  expertise_en: string;
  avatar_url: string;
  social_json: string;
  active: number;
}

export interface PostListItem {
  id: number;
  title: string;
  slug: string;
  status: PostStatus;
  published_at: string | null;
  saved_at: string;
  author_name: string;
  category_name: string | null;
  category_slug: string | null;
  thumb: string | null;
  ai: boolean;
  en: boolean;
}

export interface PostFull {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content_json: Record<string, unknown>;
  content_html: string;
  status: PostStatus;
  author_id: number;
  category_id: number | null;
  topic_id: number | null;
  featured_media_id: number | null;
  featured_alt: string;
  featured_credit: string;
  published_at: string | null;
  updated_at: string | null;
  meta_title: string;
  meta_description: string;
  og_media_id: number | null;
  canonical_url: string;
  noindex: number;
  disable_ads: number;
  sponsored: number;
  sponsor_name: string;
  focus_keyword: string;
  sources: string;
  key_points: string;
  social: Record<string, string>;
  tags: string[];
  revisions: { id: number; created_at: string; saved_by: string }[];
  ai_job: { mode: string; input: string } | null;
  can_edit: boolean;
  en: Translation;
}

/** English version of an article (/en). Optional per article. */
export interface Translation {
  enabled: boolean;
  title: string;
  slug: string;
  excerpt: string;
  key_points: string;
  content_json: Record<string, unknown>;
  content_html: string;
  meta_title: string;
  meta_description: string;
  featured_alt: string;
  source: 'manual' | 'ai';
  updated_at: string | null;
}

/** "5 menit lalu", "kemarin", "dalam 2 jam" (Indonesian). */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return fmtDate(iso);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** ISO string -> value for <input type="datetime-local"> in the browser's local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}
