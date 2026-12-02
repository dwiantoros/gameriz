import type { APIRoute } from 'astro';
import { absolute, getData } from '../../lib/data';
import { rss, xmlResponse } from '../../lib/feeds';

// RSS of the English edition.
export const GET: APIRoute = () => {
  const d = getData('en');
  const s = d.settings.site;
  return xmlResponse(
    rss(d, { title: `${s.name} (English)`, link: absolute(d, '/en'), description: s.description, selfPath: '/en/rss.xml', posts: d.posts.filter((p) => !p.noindex) }),
    'application/rss+xml',
  );
};
