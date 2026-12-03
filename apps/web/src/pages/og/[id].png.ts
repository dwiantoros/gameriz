import type { APIRoute } from 'astro';
import { getData, type Post } from '../../lib/data';
import { CALCULATORS, type Calculator } from '../../lib/calculators';
import { ogPng } from '../../lib/og';

type Props = { post: Post | null; calc?: Calculator | 'hub' };

export function getStaticPaths() {
  return [
    { params: { id: 'default' }, props: { post: null } },
    ...getData('id').posts.map((post) => ({ params: { id: String(post.id) }, props: { post } })),
    // English title cards for the /en edition.
    ...getData('en').posts.map((post) => ({ params: { id: `en-${post.id}` }, props: { post } })),
    // Calculators: /og/kalkulator.png and /og/calc-{slug}.png (see calcOgPath).
    { params: { id: 'kalkulator' }, props: { post: null, calc: 'hub' } },
    ...CALCULATORS.map((calc) => ({ params: { id: `calc-${calc.slug}` }, props: { post: null, calc } })),
  ];
}

const CALC_COLOR = '#4d7300';

export const GET: APIRoute = async ({ props }) => {
  const { post, calc } = props as Props;
  const d = getData(post?.lang ?? 'id');
  const host = new URL(d.settings.site.url).host;
  const brand = d.settings.site.name;
  const png = await ogPng(
    post
      ? { title: post.title, kicker: post.category.name, site: host, brand, color: post.category.color }
      : calc === 'hub'
        ? { title: 'Kalkulator online gratis: WR ML, harga akun, Magic Wheel, pity gacha, PPh 21', kicker: 'Kalkulator', site: host, brand, color: CALC_COLOR }
        : calc
          ? { title: calc.title, kicker: `Kalkulator · ${calc.group}`, site: host, brand, color: CALC_COLOR }
          : { title: d.settings.site.tagline, kicker: d.t.latest, site: host, brand, color: '#e5251b' },
  );
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
