import type { APIRoute } from 'astro';
import { getData, type Post } from '../../lib/data';
import { ogPng } from '../../lib/og';

export function getStaticPaths() {
  return [
    { params: { id: 'default' }, props: { post: null } },
    ...getData('id').posts.map((post) => ({ params: { id: String(post.id) }, props: { post } })),
    // English title cards for the /en edition.
    ...getData('en').posts.map((post) => ({ params: { id: `en-${post.id}` }, props: { post } })),
  ];
}

export const GET: APIRoute = async ({ props }) => {
  const post = (props as { post: Post | null }).post;
  const d = getData(post?.lang ?? 'id');
  const host = new URL(d.settings.site.url).host;
  const png = await ogPng(
    post
      ? { title: post.title, kicker: post.category.name, site: host, brand: d.settings.site.name, color: post.category.color }
      : { title: d.settings.site.tagline, kicker: d.t.latest, site: host, brand: d.settings.site.name, color: '#e5251b' },
  );
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
