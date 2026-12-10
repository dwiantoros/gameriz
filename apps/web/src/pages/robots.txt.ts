import type { APIRoute } from 'astro';
import { absolute, getData, isPreviewHost } from '../lib/data';

// Search engines and AI answer engines are explicitly welcome, so articles can be indexed and cited.
// Content-Signal (contentsignals.org) states the preference: search, AI answers (ai-input) and model training (ai-train) all yes.
// NOTE: Cloudflare can block AI crawlers at the edge regardless of this file. Check
// AI Crawl Control → Preferences ("Bot Preference Sync" off) and "Block AI bots" in the dashboard (see README).
const AI_AND_SEARCH_BOTS = [
  'Googlebot', 'Googlebot-News', 'Googlebot-Image', 'Bingbot', 'Applebot',
  'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User',
];

export const GET: APIRoute = () => {
  const d = getData();
  // Temporary host (e.g. *.workers.dev before the real domain is live): keep every crawler out.
  if (isPreviewHost(d.settings.site.url)) {
    return new Response('# Alamat sementara: jangan diindeks. Situs asli: www.gameriz.com\nUser-agent: *\nDisallow: /\n', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const disallow = ['Disallow: /cari', 'Disallow: /en/search', 'Disallow: /pagefind/'];
  const lines = [
    '# Gameriz: semua bot boleh merayapi dan mengindeks situs ini.',
    '',
    'User-agent: *',
    'Content-Signal: search=yes, ai-input=yes, ai-train=yes',
    'Allow: /',
    ...disallow,
    '',
    ...AI_AND_SEARCH_BOTS.flatMap((bot) => [`User-agent: ${bot}`]),
    'Allow: /',
    ...disallow,
    '',
    d.settings.seo.robots_extra.trim() || null,
    d.settings.seo.robots_extra.trim() ? '' : null,
    `Sitemap: ${absolute(d, '/sitemap.xml')}`,
    `Sitemap: ${absolute(d, '/news-sitemap.xml')}`,
    '',
  ].filter((l) => l !== null);
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
