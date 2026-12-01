import type { APIRoute } from 'astro';
import { absolute, getData, paginate } from '../../lib/data';
import { monthKey, urlset, xmlResponse } from '../../lib/feeds';

export function getStaticPaths() {
  const d = getData();
  const months = [...new Set(d.posts.filter((p) => !p.noindex).map((p) => monthKey(p.publishedAt)))];
  return [{ params: { name: 'pages' } }, ...months.map((m) => ({ params: { name: `posts-${m}` } }))];
}

export const GET: APIRoute = ({ params }) => {
  const d = getData();
  const name = params.name!;
  if (name === 'pages') {
    const latest = d.posts[0]?.updatedAt;
    const entries = [
      { loc: absolute(d, '/'), lastmod: latest },
      ...d.categories.map((c) => ({ loc: absolute(d, c.url), lastmod: d.posts.find((p) => p.category.id === c.id)?.updatedAt })),
      ...d.pages.map((p) => ({ loc: absolute(d, p.url), lastmod: p.updatedAt })),
      ...d.authors
        .filter((a) => d.posts.some((p) => p.author.id === a.id))
        .map((a) => ({ loc: absolute(d, a.url) })),
      ...d.tags
        .filter((t) => paginate(d.posts.filter((p) => p.tags.some((x) => x.id === t.id))).flat().length >= 2)
        .map((t) => ({ loc: absolute(d, t.url) })),
    ];
    return xmlResponse(urlset(entries));
  }
  const month = name.replace('posts-', '');
  const posts = d.posts.filter((p) => !p.noindex && monthKey(p.publishedAt) === month);
  return xmlResponse(urlset(posts.map((p) => ({ loc: p.absUrl, lastmod: p.updatedAt, image: p.image?.large }))));
};
