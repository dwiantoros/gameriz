// Reads everything the static build needs from D1 and writes .data/site.json.
//
// In CI (GitHub Actions) it uses the D1 REST API with CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and
// D1_DATABASE_ID. Without those variables it writes sample data so `npm run dev` works offline.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleData } from './sample-data.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.data', 'site.json');

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, D1_DATABASE_ID: dbId } = process.env;
const mediaBase = process.env.MEDIA_BASE_URL || 'https://media.gameriz.com';

async function query(sql, params = []) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${dbId}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(`D1 query failed (${res.status}): ${JSON.stringify(json.errors ?? json).slice(0, 500)}`);
  return json.result[0].results;
}

// Posts are read in pages so a single response never gets too large.
async function allPosts(now) {
  const rows = [];
  let lastId = 0;
  for (;;) {
    const batch = await query(
      `SELECT id, title, slug, excerpt, content_html, status, author_id, category_id, topic_id, featured_media_id, featured_alt, featured_credit,
              published_at, updated_at, meta_title, meta_description, og_media_id, canonical_url, noindex, disable_ads, sponsored, sponsor_name, sources, key_points
         FROM posts
        WHERE (status = 'published' OR (status = 'scheduled' AND published_at <= ?)) AND id > ?
        ORDER BY id LIMIT 500`,
      [now, lastId],
    );
    rows.push(...batch);
    if (batch.length < 500) return rows;
    lastId = batch[batch.length - 1].id;
  }
}

async function fromD1() {
  const now = new Date().toISOString();
  const [posts, categories, users, media, tags, post_tags, pages, menus, settings, ad_slots, redirects, post_translations, topics] = await Promise.all([
    allPosts(now),
    query('SELECT * FROM categories WHERE active = 1 ORDER BY sort_order, name'),
    // Public author fields only: never ship emails into the static site.
    query('SELECT id, name, slug, role, bio, expertise, bio_en, expertise_en, avatar_url, social_json FROM users WHERE active = 1'),
    query('SELECT id, key, width, height, alt, credit FROM media WHERE id IN (SELECT featured_media_id FROM posts UNION SELECT og_media_id FROM posts)'),
    query('SELECT * FROM tags'),
    query("SELECT pt.post_id, pt.tag_id FROM post_tags pt JOIN posts p ON p.id = pt.post_id WHERE p.status IN ('published', 'scheduled')"),
    query(
      `SELECT id, title, slug, content_html, meta_description, in_footer, sort_order, updated_at,
              title_en, slug_en, content_html_en, meta_description_en, published_en
         FROM pages WHERE published = 1 ORDER BY sort_order`,
    ),
    query('SELECT * FROM menus'),
    query('SELECT * FROM settings'),
    query('SELECT * FROM ad_slots'),
    query('SELECT from_path, to_path, status_code FROM redirects'),
    // English versions that are switched on (shown under /en when the post itself is published).
    query(
      `SELECT post_id, lang, enabled, title, slug, excerpt, key_points, content_html, meta_title, meta_description, featured_alt, updated_at
         FROM post_translations WHERE lang = 'en' AND enabled = 1`,
    ),
    // Subchannel hubs (/gaming/mobile-legends) of active channels.
    query('SELECT t.* FROM topics t JOIN categories c ON c.id = t.category_id WHERE t.active = 1 AND c.active = 1 ORDER BY t.sort_order, t.name'),
  ]);
  return { generatedAt: now, mediaBase, source: 'd1', posts, categories, users, media, tags, post_tags, pages, menus, settings, ad_slots, redirects, post_translations, topics };
}

const data = token && account && dbId ? await fromD1() : sampleData(mediaBase);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(data));
console.log(`[fetch-data] ${data.source}: ${data.posts.length} artikel (${(data.post_translations ?? []).length} versi Inggris), ${data.categories.length} kanal, ${(data.topics ?? []).length} subkanal, ${data.pages.length} halaman -> ${out}`);
