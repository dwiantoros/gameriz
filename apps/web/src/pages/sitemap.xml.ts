import type { APIRoute } from 'astro';
import { absolute, getData } from '../lib/data';
import { monthKey, xmlResponse } from '../lib/feeds';

// Sitemap index: one sitemap per month of articles, plus one for sections/pages, plus Google News.
export const GET: APIRoute = () => {
  const d = getData();
  const months = new Map<string, string>();
  // Articles of both editions share the monthly sitemaps (by original publish date).
  for (const p of [...d.posts, ...getData('en').posts]) {
    if (p.noindex) continue;
    const k = monthKey(p.publishedAt);
    if (!months.has(k) || months.get(k)! < p.updatedAt) months.set(k, p.updatedAt);
  }
  const entries = [
    { loc: absolute(d, '/sitemaps/pages.xml'), lastmod: d.generatedAt },
    { loc: absolute(d, '/news-sitemap.xml'), lastmod: d.generatedAt },
    ...[...months.entries()].sort().reverse().map(([k, lastmod]) => ({ loc: absolute(d, `/sitemaps/posts-${k}.xml`), lastmod })),
  ];
  return xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `<sitemap><loc>${e.loc}</loc><lastmod>${e.lastmod}</lastmod></sitemap>`).join('\n')}
</sitemapindex>`);
};
