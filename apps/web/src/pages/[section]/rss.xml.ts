import type { APIRoute } from 'astro';
import { absolute, getData, type Category } from '../../lib/data';
import { rss, xmlResponse } from '../../lib/feeds';

// RSS per channel: /teknologi/rss.xml
export function getStaticPaths() {
  return getData().categories.map((cat) => ({ params: { section: cat.slug }, props: { cat } }));
}

export const GET: APIRoute = ({ props }) => {
  const d = getData();
  const cat = (props as { cat: Category }).cat;
  return xmlResponse(
    rss(d, {
      title: `${cat.name} — ${d.settings.site.name}`,
      link: absolute(d, cat.url),
      description: cat.description,
      selfPath: `${cat.url}/rss.xml`,
      posts: d.posts.filter((p) => p.category.id === cat.id && !p.noindex),
    }),
    'application/rss+xml',
  );
};
