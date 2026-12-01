import type { APIRoute } from 'astro';
import { absolute, getData } from '../lib/data';
import { rss, xmlResponse } from '../lib/feeds';

export const GET: APIRoute = () => {
  const d = getData();
  const s = d.settings.site;
  return xmlResponse(
    rss(d, { title: s.name, link: absolute(d, '/'), description: s.description, selfPath: '/rss.xml', posts: d.posts.filter((p) => !p.noindex) }),
    'application/rss+xml',
  );
};
