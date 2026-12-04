import type { APIRoute } from 'astro';
import { escapeHtml } from '@gameriz/shared';
import { getData } from '../lib/data';
import { xmlResponse } from '../lib/feeds';

// Google News sitemap: articles from the last 2 days (PRD; verify the current rule before relying on it).
// It is regenerated on every build, which happens after every publish.
export const GET: APIRoute = () => {
  const d = getData();
  const cutoff = new Date(new Date(d.generatedAt).getTime() - 2 * 24 * 3600 * 1000).toISOString();
  // Both editions: each article carries its own language (Google News reads it per URL).
  const posts = [...d.posts, ...getData('en').posts].filter((p) => !p.noindex && !p.sponsored && p.publishedAt >= cutoff).slice(0, 1000); // sponsored (paid) content is not news
  const name = escapeHtml(d.settings.site.name);
  return xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${posts
  .map(
    (p) => `<url><loc>${p.absUrl}</loc><news:news><news:publication><news:name>${name}</news:name><news:language>${p.lang}</news:language></news:publication><news:publication_date>${p.publishedAt}</news:publication_date><news:title>${escapeHtml(p.title)}</news:title></news:news></url>`,
  )
  .join('\n')}
</urlset>`);
};
