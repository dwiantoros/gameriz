// After deploy: tell IndexNow search engines (Bing, Yandex, Seznam, Naver) which URLs changed, so new and
// updated articles are crawled in minutes instead of days. Bing's index also feeds Copilot and ChatGPT search.
// Google does not use IndexNow; it discovers changes through the sitemaps (submit them once in Search Console).
//
// Usage (CI, after `wrangler deploy`): INDEXNOW_KEY=... node apps/web/scripts/indexnow.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const key = process.env.INDEXNOW_KEY;
if (!key) {
  console.log('[indexnow] INDEXNOW_KEY tidak diisi, dilewati.');
  process.exit(0);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(await readFile(join(root, '.data', 'site.json'), 'utf8'));
if (data.source !== 'd1') {
  console.log('[indexnow] data contoh, dilewati.');
  process.exit(0);
}

const settings = Object.fromEntries(data.settings.map((r) => [r.key, JSON.parse(r.value)]));
const site = (settings.site?.url || process.env.SITE_URL || 'https://www.gameriz.com').replace(/\/$/, '');
const host = new URL(site).host;
// Temporary host (*.workers.dev before the real domain is live): never submit it to search engines.
if (/\.(workers|pages)\.dev$/.test(host)) {
  console.log('[indexnow] alamat sementara (' + host + '), dilewati.');
  process.exit(0);
}
const cats = new Map(data.categories.map((c) => [c.id, c.slug]));
const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();

// Articles published or updated in the last 2 days, plus the pages that list them.
const changed = data.posts.filter((p) => (p.updated_at || p.published_at) >= since && cats.has(p.category_id) && !p.noindex);
const urls = new Set(changed.map((p) => `${site}/${cats.get(p.category_id)}/${p.slug}`));
if (urls.size) {
  urls.add(`${site}/`);
  for (const p of changed) urls.add(`${site}/${cats.get(p.category_id)}`);
}
// English versions (/en) of the same articles, plus English versions updated on their own.
const catsEn = new Map(data.categories.map((c) => [c.id, c.slug_en || c.slug]));
const postById = new Map(data.posts.map((p) => [p.id, p]));
for (const t of data.post_translations ?? []) {
  const p = postById.get(t.post_id);
  if (!p || p.noindex || !catsEn.has(p.category_id) || !t.slug) continue;
  if ((t.updated_at || p.updated_at || p.published_at) < since && !changed.includes(p)) continue;
  urls.add(`${site}/en/${catsEn.get(p.category_id)}/${t.slug}`);
  urls.add(`${site}/en`);
}
// Calculator, Hero ML, game, and advertiser pages (not in D1): the sitemap carries each one's last-checked date; submit those changed recently.
try {
  const pagesXml = await readFile(join(root, 'dist', 'sitemaps', 'pages.xml'), 'utf8');
  for (const m of pagesXml.matchAll(/<url><loc>([^<]*\/(?:kalkulator|hero-ml|game-online|en\/games|pasang-iklan)[^<]*)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) {
    if (m[2] >= since.slice(0, 10)) urls.add(m[1]);
  }
} catch {
  // No build output next to the script: nothing to add.
}
if (!urls.size) {
  console.log('[indexnow] tidak ada URL baru.');
  process.exit(0);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key, keyLocation: `${site}/${key}.txt`, urlList: [...urls].slice(0, 10000) }),
});
console.log(`[indexnow] ${urls.size} URL dikirim: HTTP ${res.status}`);
// 200/202 = accepted. Anything else is logged but does not fail the deploy.
