import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { DEFAULT_SETTINGS, type AllSettings, type MenuItem } from '@gameriz/shared';
import type { AppEnv, Env } from '../env';
import { requireRole } from '../auth';
import { triggerBuild } from '../build';
import { parseJson } from '../db';

// CMS-8 (site, menu, featured categories, social), ADS-1/3/9 (AdSense), ADS-4/5 (slots).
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

settings.put('/:key', requireRole('admin'), async (c) => {
  const key = c.req.param('key') as Key;
  if (!KEYS.includes(key)) throw new HTTPException(400, { message: 'Kunci pengaturan tidak dikenal.' });
  const body = await c.req.json<Record<string, unknown>>();
  // Keep only known fields.
  const value: Record<string, unknown> = {};
  for (const k of Object.keys(DEFAULT_SETTINGS[key])) if (k in body) value[k] = body[k];
  if (key === 'adsense') {
    const pub = String(value.publisher_id ?? '').trim();
    if (pub && !PUB_RE.test(pub)) throw new HTTPException(400, { message: 'Publisher ID harus berformat ca-pub-XXXXXXXXXXXXXXXX.' });
    value.publisher_id = pub;
    value.auto_ads = !!value.auto_ads;
    value.kill_switch = !!value.kill_switch;
  }
  await c.env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, JSON.stringify(value)).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, `pengaturan ${key} diubah`));
  return c.json({ ok: true });
});

// ----- menus

settings.get('/menus', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT location, items_json FROM menus').all<{ location: string; items_json: string }>();
  return c.json(Object.fromEntries(results.map((r) => [r.location, parseJson<MenuItem[]>(r.items_json, [])])));
});

settings.put('/menus/:location', requireRole('admin'), async (c) => {
  const location = c.req.param('location');
  if (!['header', 'footer'].includes(location)) throw new HTTPException(400, { message: 'Lokasi menu tidak dikenal.' });
  const items = await c.req.json<MenuItem[]>();
  const clean = (Array.isArray(items) ? items : [])
    .map((i) => ({ label: String(i.label ?? '').trim(), url: String(i.url ?? '').trim() }))
    .filter((i) => i.label && (i.url.startsWith('/') || /^https?:\/\//.test(i.url)))
    .slice(0, 20);
  await c.env.DB.prepare('INSERT INTO menus (location, items_json) VALUES (?, ?) ON CONFLICT(location) DO UPDATE SET items_json = excluded.items_json')
    .bind(location, JSON.stringify(clean)).run();
  c.executionCtx.waitUntil(triggerBuild(c.env, `menu ${location} diubah`));
  return c.json({ ok: true });
});

// ----- ad slots

settings.get('/ad-slots', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM ad_slots ORDER BY id').all<Record<string, unknown>>();
  return c.json(results.map((r) => ({ ...r, pages: parseJson(String(r.pages), []), enabled: !!r.enabled })));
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
}

const POSITIONS = ['header', 'in_article', 'article_end', 'after_related', 'sidebar', 'list'];
const KINDS = ['display', 'in-article', 'in-feed', 'multiplex', 'half-page', 'leaderboard'];
const SLOT_COLUMNS = 'name, position, kind, ad_slot, layout_key, min_height, paragraph, repeat_every, max_count, pages, devices, min_words, enabled';

function slotArgs(b: SlotBody) {
  if (!POSITIONS.includes(b.position)) throw new HTTPException(400, { message: 'Posisi slot tidak valid.' });
  if (!KINDS.includes(b.kind)) throw new HTTPException(400, { message: 'Jenis iklan tidak valid.' });
  if (!['all', 'mobile', 'desktop'].includes(b.devices)) throw new HTTPException(400, { message: 'Perangkat tidak valid.' });
  const adSlot = String(b.ad_slot ?? '').trim();
  if (adSlot && !/^\d{6,20}$/.test(adSlot)) throw new HTTPException(400, { message: 'Kode ad unit harus angka (data-ad-slot).' });
  const layoutKey = String(b.layout_key ?? '').trim();
  if (layoutKey && !/^[-+\w]{4,40}$/.test(layoutKey)) throw new HTTPException(400, { message: 'Layout key In-feed tidak valid (contoh: -fb+5w+4e-db+86).' });
  const pages = (b.pages ?? []).filter((p) => ['home', 'article', 'category'].includes(p));
  return [
    String(b.name ?? '').trim() || b.position, b.position, b.kind, adSlot, layoutKey,
    Math.min(1200, Math.max(0, Number(b.min_height) || 0)), Math.max(1, Number(b.paragraph) || 2),
    Math.min(20, Math.max(0, Number(b.repeat_every) || 0)), Math.min(6, Math.max(1, Number(b.max_count) || 1)),
    JSON.stringify(pages), b.devices, Math.max(0, Number(b.min_words) || 0), b.enabled ? 1 : 0,
  ];
}

settings.post('/ad-slots', requireRole('admin'), async (c) => {
  const row = await c.env.DB.prepare(`INSERT INTO ad_slots (${SLOT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(...slotArgs(await c.req.json<SlotBody>())).first<{ id: number }>();
  c.executionCtx.waitUntil(triggerBuild(c.env, 'slot iklan dibuat'));
  return c.json({ id: row!.id }, 201);
});

settings.put('/ad-slots/:id{[0-9]+}', requireRole('admin'), async (c) => {
  await c.env.DB.prepare(
    'UPDATE ad_slots SET name=?, position=?, kind=?, ad_slot=?, layout_key=?, min_height=?, paragraph=?, repeat_every=?, max_count=?, pages=?, devices=?, min_words=?, enabled=? WHERE id=?',
  ).bind(...slotArgs(await c.req.json<SlotBody>()), Number(c.req.param('id'))).run();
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
  const { results } = await env.DB.prepare('SELECT id, position, ad_slot, layout_key, enabled FROM ad_slots ORDER BY id')
    .all<{ id: number; position: string; ad_slot: string; layout_key: string; enabled: number }>();
  const stmts: D1PreparedStatement[] = [];
  for (const p of REVENUE_PRESET) {
    const existing = results.find((r) => r.position === p.position);
    const body: SlotBody = { ...p, ad_slot: existing?.ad_slot ?? '', layout_key: existing?.layout_key ?? '', enabled: !!existing?.enabled };
    const args = slotArgs(body);
    stmts.push(
      existing
        ? env.DB.prepare(
            'UPDATE ad_slots SET name=?, position=?, kind=?, ad_slot=?, layout_key=?, min_height=?, paragraph=?, repeat_every=?, max_count=?, pages=?, devices=?, min_words=?, enabled=? WHERE id=?',
          ).bind(...args, existing.id)
        : env.DB.prepare(`INSERT INTO ad_slots (${SLOT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...args),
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
