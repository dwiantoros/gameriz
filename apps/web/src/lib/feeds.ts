import { escapeHtml } from '@gameriz/shared';
import { absolute, type Post, type SiteData } from './data';

const x = (s: string) => escapeHtml(s ?? '');

export function xmlResponse(body: string, type = 'application/xml'): Response {
  return new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8` } });
}

export function rss(d: SiteData, opts: { title: string; link: string; description: string; selfPath: string; posts: Post[] }): string {
  const items = opts.posts
    .slice(0, 30)
    .map(
      (p) => `<item>
<title>${x(p.title)}</title>
<link>${p.absUrl}</link>
<guid isPermaLink="true">${p.absUrl}</guid>
<pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
<dc:creator>${x(p.author.name)}</dc:creator>
<category>${x(p.category.name)}</category>
<description>${x(p.excerpt || p.metaDescription)}</description>
${p.image ? `<enclosure url="${x(p.image.large)}" type="image/webp" length="0"/>` : ''}
</item>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>${x(opts.title)}</title>
<link>${opts.link}</link>
<description>${x(opts.description)}</description>
<language>id</language>
<lastBuildDate>${new Date(d.generatedAt).toUTCString()}</lastBuildDate>
<atom:link href="${absolute(d, opts.selfPath)}" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>`;
}

export function urlset(entries: { loc: string; lastmod?: string; image?: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries
  .map(
    (e) =>
      `<url><loc>${x(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${
        e.image ? `<image:image><image:loc>${x(e.image)}</image:loc></image:image>` : ''
      }</url>`,
  )
  .join('\n')}
</urlset>`;
}

/** Month key used to split the post sitemap: "2026-12". */
export const monthKey = (iso: string) => iso.slice(0, 7);
