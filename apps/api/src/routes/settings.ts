import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { DEFAULT_SETTINGS, EMPTY_CREATIVE, safeHttpUrl, safeLinkUrl, type AllSettings, type DirectCreative, type FooterColumn, FOOTER_MAX_COLUMNS, MENU_MAX_ITEMS, type MenuItem } from '@gameriz/shared';
import type { AppEnv, Env } from '../env';
import { requireRole } from '../auth';
import { triggerBuild } from '../build';
import { parseJson } from '../db';
import { cleanText } from '../sanitize';

// CMS-8 (site, menu, featured categories, social), ADS-1/3/9 (AdSense), ADS-4/5 (slots), sponsor (iklan langsung + /pasang-iklan).
const settings = new Hono<AppEnv>();

type Key = keyof AllSettings;
const KEYS = Object.keys(DEFAULT_SETTINGS) as Key[];

export async function readSettings(env: Env): Promise<AllSettings> {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: Key; value: string }>();
  const out = structuredClone(DEFAULT_SETTINGS) as AllSettings;
  for (const r of results) {
    if (KEYS.includes(r.key)) (out as unknown as Record<string, unknown>)[r.key] = { ...DEFAULT_SETTINGS[r.key], ...parseJson(r.value, {}) };
  }
  return out;
}

settings.get('/', async (c) => c.json(await readSettings(c.env)));

const PUB_RE = /^ca-pub-\d{10,20}$/;

const bad = (message: string) => new HTTPException(400, { message });
const ids = (v: unknown, max: number) =>
  (Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, max);

/** Optional URL field: '' or a valid http(s) URL. */
function urlField(v: unknown, label: string, httpsOnly = true): string {
  const s = String(v ?? '').trim();
  if (!s) return '';
  const url = safeHttpUrl(s, { httpsOnly });
  if (!url) throw bad(`${label} harus URL lengkap ${httpsOnly ? 'https://' : 'http(s)://'}.`);
  return url;
}

/**
 * Keeps only known fields and gives each the type the site expects. Values end up in HTML attributes, JSON-LD,
 * robots.txt and ads.txt, so URLs and tokens are validated here instead of trusted.
 */
function coerceSettings(key: Key, body: Record<string, unknown>): Record<string, unknown> {
  const defaults = DEFAULT_SETTINGS[key] as unknown as Record<string, unknown>;
  const v: Record<string, unknown> = {};
  for (const k of Object.keys(defaults)) {
    const d = defaults[k];
    const raw = k in body ? body[k] : d;
    if (typeof d === 'boolean') v[k] = !!raw;
    else if (typeof d === 'number') v[k] = Math.max(0, Math.min(100, Math.floor(Number(raw)) || 0));
    else if (typeof d === 'string') v[k] = cleanText(raw, k === 'rate_card' ? 3000 : k.startsWith('description') || k === 'robots_extra' ? 1000 : 300);
    else v[k] = raw;
  }
  switch (key) {
    case 'site': {
      const site = safeHttpUrl(v.url, { httpsOnly: true });
      if (!site) throw bad('URL situs harus https://.');
      v.url = site.replace(/\/$/, '');
      v.logo_url = urlField(v.logo_url, 'URL logo');
      if (!/^[a-z]{2}_[A-Z]{2}$/.test(String(v.locale))) v.locale = 'id_ID';
      if (!v.name) throw bad('Nama situs wajib diisi.');
      break;
    }
    case 'social':
      for (const k of Object.keys(v)) v[k] = urlField(v[k], `Tautan ${k}`);
      break;
    case 'home':
      v.hero_post_id = ids([v.hero_post_id], 1)[0] ?? null;
      v.pick_post_ids = ids(v.pick_post_ids, 4);
      v.popular_post_ids = ids(v.popular_post_ids, 10);
      v.featured_category_ids = ids(v.featured_category_ids, 30);
      break;
    case 'link_page':
      v.latest_count = Math.min(20, Number(v.latest_count) || 0);
      v.items = (Array.isArray(v.items) ? v.items : []).slice(0, 30).map((i: { label?: unknown; url?: unknown }) => {
        const label = cleanText(i?.label, 100);
        const url = safeLinkUrl(i?.url);
        if (!label || !url) throw bad(`Tautan /link tidak valid: "${String(i?.label ?? '')}" (URL harus /path atau https://).`);
        return { label, url };
      });
      break;
    case 'adsense': {
      const pub = String(v.publisher_id ?? '').trim();
      if (pub && !PUB_RE.test(pub)) throw bad('Publisher ID harus berformat ca-pub-XXXXXXXXXXXXXXXX.');
      v.publisher_id = pub;
      break;
    }
    case 'sponsor': {
      const email = String(v.contact_email);
      if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(email)) throw bad('Email kontak iklan tidak valid.');
      const wa = String(v.contact_whatsapp).replace(/[\s+()-]/g, '').replace(/^0/, '62');
      if (wa && !/^[1-9]\d{7,15}$/.test(wa)) throw bad('Nomor WhatsApp harus angka, contoh 6281234567890.');
      v.contact_whatsapp = wa;
      if (v.ends_at && !/^\d{4}-\d{2}-\d{2}$/.test(String(v.ends_at))) throw bad('Tanggal selesai kampanye harus YYYY-MM-DD.');
      v.campaign = String(v.campaign).replace(/[^\w .-]/g, '').slice(0, 60);
      for (const k of ['game_sidebar_image', 'game_sidebar_image_mobile', 'game_popup_image', 'game_brand_logo']) v[k] = urlField(v[k], 'URL gambar iklan');
      v.game_brand_slug = /^[a-z0-9-]{0,60}$/.test(String(v.game_brand_slug)) ? v.game_brand_slug : '';
      if (v.game_brand_slug && !v.game_brand_name) throw bad('Sponsor game butuh nama merek.');
      for (const k of ['game_sidebar_url', 'game_popup_url', 'game_brand_url']) v[k] = urlField(v[k], 'URL tujuan iklan', false);
      v.game_popup_every = Math.min(20, Math.max(1, Number(v.game_popup_every) || 3));
      v.game_popup_skip = Math.min(15, Math.max(3, Number(v.game_popup_skip) || 5));
      if (v.game_sidebar_enabled && (!v.game_sidebar_url || (!v.game_sidebar_image && !v.game_sidebar_image_mobile))) {
        throw bad('Sidebar game aktif butuh URL tujuan dan minimal satu gambar (300×600 atau 320×100).');
      }
      if (v.game_popup_enabled && (!v.game_popup_url || !v.game_popup_image)) throw bad('Popup game aktif butuh gambar dan URL tujuan.');
      break;
    }
    case 'seo':
      if (v.google_site_verification && !/^[\w-]{10,100}$/.test(String(v.google_site_verification))) {
        throw bad('Kode verifikasi Search Console tidak valid (isi hanya nilai content, tanpa tag <meta>).');
      }
      if (v.cf_analytics_token && !/^[a-f0-9]{32}$/i.test(String(v.cf_analytics_token))) {
        throw bad('Token Cloudflare Web Analytics harus 32 karakter hex.');
      }
      // robots.txt: one directive per line, no HTML.
      v.robots_extra = String(v.robots_extra).split('\n').map((l) => l.trim()).filter((l) => /^[A-Za-z-]+:\s?[^<>]*$/.test(l) || l.startsWith('#')).slice(0, 50).join('\n');
      break;
  }
  return v;
}

settings.put('/:key', requireRole('admin'), async (c) => {
  const key = c.req.param('key') as Key;
  if (!KEYS.includes(key)) throw new HTTPException(400, { message: 'Kunci pengaturan tidak dikenal.' });
  const body = await c.req.json<Record<string, unknown>>();
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HTTPException(400, { message: 'Format pengaturan tidak valid.' });
  const value = JSON.stringify(coerceSettings(key, body));
  const old = await c.env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
  if (old?.value === value) return c.json({ ok: true }); // nothing changed: no rebuild
  await c.env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, value).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, `pengaturan ${key} diubah`));
  return c.json({ ok: true });
});

// ----- menus

settings.get('/menus', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT location, items_json FROM menus').all<{ location: string; items_json: string }>();
  return c.json(Object.fromEntries(results.map((r) => [r.location, parseJson<MenuItem[]>(r.items_json, [])])));
});

const cleanItems = (items: unknown): MenuItem[] =>
  (Array.isArray(items) ? (items as Partial<MenuItem>[]) : [])
    .map((i) => {
      const item: MenuItem = { label: cleanText(i?.label, 100), url: safeLinkUrl(i?.url) };
      const en = cleanText(i?.label_en, 100);
      if (en) item.label_en = en;
      return item;
    })
    .filter((i) => i.label && i.url)
    .slice(0, MENU_MAX_ITEMS);

// header / footer: MenuItem[]. footer_columns: FooterColumn[] ([] = automatic footer).
settings.put('/menus/:location', requireRole('admin'), async (c) => {
  const location = c.req.param('location');
  if (!['header', 'footer', 'footer_columns'].includes(location)) throw new HTTPException(400, { message: 'Lokasi menu tidak dikenal.' });
  const body = await c.req.json<unknown>();
  const clean: MenuItem[] | FooterColumn[] = location === 'footer_columns'
    ? (Array.isArray(body) ? (body as Partial<FooterColumn>[]) : [])
        .map((col): FooterColumn => {
          const source = col?.source === 'channels' ? 'channels' : 'links';
          const out: FooterColumn = { title: cleanText(col?.title, 60), source, items: source === 'links' ? cleanItems(col?.items) : [] };
          const en = cleanText(col?.title_en, 60);
          if (en) out.title_en = en;
          return out;
        })
        .filter((col) => col.title)
        .slice(0, FOOTER_MAX_COLUMNS)
    : cleanItems(body);
  const json = JSON.stringify(clean);
  const old = await c.env.DB.prepare('SELECT items_json FROM menus WHERE location = ?').bind(location).first<{ items_json: string }>();
  if (old?.items_json === json) return c.json({ ok: true }); // nothing changed: no rebuild
  await c.env.DB.prepare('INSERT INTO menus (location, items_json) VALUES (?, ?) ON CONFLICT(location) DO UPDATE SET items_json = excluded.items_json')
    .bind(location, json).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, `menu ${location} diubah`));
  return c.json({ ok: true });
});

// ----- ad slots

settings.get('/ad-slots', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM ad_slots ORDER BY id').all<Record<string, unknown>>();
  return c.json(results.map(({ direct_json, ...r }) => ({
    ...r,
    source: r.source === 'direct' ? 'direct' : 'adsense',
    direct: { ...EMPTY_CREATIVE, ...parseJson(String(direct_json ?? '{}'), {}) },
    pages: parseJson(String(r.pages), []),
    enabled: !!r.enabled,
  })));
});

interface SlotBody {
  name: string;
  position: string;
  kind: string;
  ad_slot: string;
  layout_key: string;
  min_height: number;
  paragraph: number;
  repeat_every: number;
  max_count: number;
  pages: string[];
  devices: string;
  min_words: number;
  enabled: boolean;
  source?: string;
  direct?: Partial<DirectCreative>;
}

const POSITIONS = ['header', 'in_article', 'article_end', 'after_related', 'sidebar', 'list'];
const KINDS = ['display', 'in-article', 'in-feed', 'multiplex', 'half-page', 'leaderboard'];
const SLOT_COLUMNS = 'name, position, kind, ad_slot, layout_key, min_height, paragraph, repeat_every, max_count, pages, devices, min_words, enabled, source, direct_json';
const SLOT_UPDATE =
  'UPDATE ad_slots SET name=?, position=?, kind=?, ad_slot=?, layout_key=?, min_height=?, paragraph=?, repeat_every=?, max_count=?, pages=?, devices=?, min_words=?, enabled=?, source=?, direct_json=? WHERE id=?';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Materi iklan langsung: URL diperiksa, teks dibersihkan, tanggal YYYY-MM-DD. Wajib lengkap bila slot aktif. */
function cleanCreative(raw: Partial<DirectCreative> | undefined, position: string, enabled: boolean): DirectCreative {
  const d = raw ?? {};
  const img = (v: unknown, label: string) => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    const u = safeHttpUrl(s, { httpsOnly: true });
    if (!u) throw bad(`${label} harus URL https:// lengkap.`);
    return u;
  };
  const c: DirectCreative = {
    image: img(d.image, 'Gambar iklan'),
    image_mobile: img(d.image_mobile, 'Gambar iklan HP'),
    url: '',
    alt: cleanText(d.alt, 200),
    title: cleanText(d.title, 90),
    brand: cleanText(d.brand, 60),
    campaign: String(d.campaign ?? '').replace(/[^\w .-]/g, '').trim().slice(0, 60),
    starts_at: String(d.starts_at ?? '').trim(),
    ends_at: String(d.ends_at ?? '').trim(),
  };
  const url = String(d.url ?? '').trim();
  if (url) {
    c.url = safeHttpUrl(url);
    if (!c.url) throw bad('URL tujuan iklan harus http(s):// lengkap.');
  }
  for (const k of ['starts_at', 'ends_at'] as const) if (c[k] && !DATE_RE.test(c[k])) throw bad('Tanggal tayang harus YYYY-MM-DD.');
  if (c.starts_at && c.ends_at && c.ends_at < c.starts_at) throw bad('Tanggal selesai tidak boleh sebelum tanggal mulai.');
  if (enabled) {
    if (!c.url) throw bad('Iklan langsung aktif butuh URL tujuan.');
    if (position === 'list' && (!c.image || !c.title)) throw bad('Iklan native butuh gambar 16:9 dan judul.');
    if (position !== 'list' && !c.image && !c.image_mobile) throw bad('Iklan langsung aktif butuh minimal satu gambar.');
  }
  return c;
}

function slotArgs(b: SlotBody) {
  if (!POSITIONS.includes(b.position)) throw new HTTPException(400, { message: 'Posisi slot tidak valid.' });
  if (!KINDS.includes(b.kind)) throw new HTTPException(400, { message: 'Jenis iklan tidak valid.' });
  if (!['all', 'mobile', 'desktop'].includes(b.devices)) throw new HTTPException(400, { message: 'Perangkat tidak valid.' });
  const adSlot = String(b.ad_slot ?? '').trim();
  if (adSlot && !/^\d{6,20}$/.test(adSlot)) throw new HTTPException(400, { message: 'Kode ad unit harus angka (data-ad-slot).' });
  const layoutKey = String(b.layout_key ?? '').trim();
  if (layoutKey && !/^[-+\w]{4,40}$/.test(layoutKey)) throw new HTTPException(400, { message: 'Layout key In-feed tidak valid (contoh: -fb+5w+4e-db+86).' });
  const pages = (b.pages ?? []).filter((p) => ['home', 'article', 'category'].includes(p));
  const source = b.source === 'direct' ? 'direct' : 'adsense';
  const direct = cleanCreative(b.direct, b.position, source === 'direct' && !!b.enabled);
  return [
    String(b.name ?? '').trim() || b.position, b.position, b.kind, adSlot, layoutKey,
    Math.min(1200, Math.max(0, Number(b.min_height) || 0)), Math.max(1, Number(b.paragraph) || 2),
    Math.min(20, Math.max(0, Number(b.repeat_every) || 0)), Math.min(6, Math.max(1, Number(b.max_count) || 1)),
    JSON.stringify(pages), b.devices, Math.max(0, Number(b.min_words) || 0), b.enabled ? 1 : 0, source, JSON.stringify(direct),
  ];
}

settings.post('/ad-slots', requireRole('admin'), async (c) => {
  const row = await c.env.DB.prepare(`INSERT INTO ad_slots (${SLOT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(...slotArgs(await c.req.json<SlotBody>())).first<{ id: number }>();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'slot iklan dibuat'));
  return c.json({ id: row!.id }, 201);
});

settings.put('/ad-slots/:id{[0-9]+}', requireRole('admin'), async (c) => {
  await c.env.DB.prepare(SLOT_UPDATE).bind(...slotArgs(await c.req.json<SlotBody>()), Number(c.req.param('id'))).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'slot iklan diubah'));
  return c.json({ ok: true });
});

// Recommended revenue placements. Applying the preset updates placement/format per position but keeps
// any AdSense unit id, layout key, and on/off state already set, so nothing configured is lost.
const REVENUE_PRESET: Omit<SlotBody, 'ad_slot' | 'layout_key' | 'enabled'>[] = [
  { name: 'Dalam artikel (setelah paragraf 2, ulang tiap 5)', position: 'in_article', kind: 'in-article', min_height: 280, paragraph: 2, repeat_every: 5, max_count: 3, pages: ['article'], devices: 'all', min_words: 300 },
  { name: 'Sidebar sticky 300x600', position: 'sidebar', kind: 'half-page', min_height: 600, paragraph: 2, repeat_every: 0, max_count: 1, pages: ['home', 'article', 'category'], devices: 'desktop', min_words: 0 },
  { name: 'Akhir artikel', position: 'article_end', kind: 'display', min_height: 280, paragraph: 2, repeat_every: 0, max_count: 1, pages: ['article'], devices: 'all', min_words: 0 },
  { name: 'Multiplex setelah Baca juga', position: 'after_related', kind: 'multiplex', min_height: 400, paragraph: 2, repeat_every: 0, max_count: 1, pages: ['article'], devices: 'all', min_words: 0 },
  { name: 'In-feed daftar artikel (tiap 4)', position: 'list', kind: 'in-feed', min_height: 120, paragraph: 2, repeat_every: 4, max_count: 3, pages: ['home', 'category'], devices: 'all', min_words: 0 },
  { name: 'Leaderboard bawah header (desktop)', position: 'header', kind: 'leaderboard', min_height: 90, paragraph: 2, repeat_every: 0, max_count: 1, pages: ['home', 'category'], devices: 'desktop', min_words: 0 },
];

settings.post('/ad-slots/preset', requireRole('admin'), async (c) => {
  const env = c.env;
  // Only AdSense slots are touched: direct (sponsor) slots keep their creative and schedule.
  const { results } = await env.DB.prepare("SELECT id, position, ad_slot, layout_key, enabled FROM ad_slots WHERE source = 'adsense' ORDER BY id")
    .all<{ id: number; position: string; ad_slot: string; layout_key: string; enabled: number }>();
  const stmts: D1PreparedStatement[] = [];
  for (const p of REVENUE_PRESET) {
    const existing = results.find((r) => r.position === p.position);
    const body: SlotBody = { ...p, ad_slot: existing?.ad_slot ?? '', layout_key: existing?.layout_key ?? '', enabled: !!existing?.enabled, source: 'adsense' };
    const args = slotArgs(body);
    stmts.push(
      existing
        ? env.DB.prepare(SLOT_UPDATE).bind(...args, existing.id)
        : env.DB.prepare(`INSERT INTO ad_slots (${SLOT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...args),
    );
  }
  await env.DB.batch(stmts);
  c.executionCtx.waitUntil(triggerBuild(env, 'preset slot iklan diterapkan'));
  return c.json({ ok: true });
});

settings.delete('/ad-slots/:id{[0-9]+}', requireRole('admin'), async (c) => {
  await c.env.DB.prepare('DELETE FROM ad_slots WHERE id = ?').bind(Number(c.req.param('id'))).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'slot iklan dihapus'));
  return c.json({ ok: true });
});

export default settings;
