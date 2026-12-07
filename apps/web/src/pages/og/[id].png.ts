import type { APIRoute } from 'astro';
import { getData, type Post } from '../../lib/data';
import { CALCULATORS, type Calculator } from '../../lib/calculators';
import { ogPng } from '../../lib/og';
import { HEROES, ROLE_COLOR, type Hero } from '../../lib/heroes';
import { GAMES, gameIn, type Game } from '../../lib/games';

type Props = { post: Post | null; calc?: Calculator | 'hub'; hero?: Hero | 'hub'; game?: Game | 'hub'; en?: boolean };

export function getStaticPaths() {
  return [
    { params: { id: 'default' }, props: { post: null } },
    ...getData('id').posts.map((post) => ({ params: { id: String(post.id) }, props: { post } })),
    // English title cards for the /en edition.
    ...getData('en').posts.map((post) => ({ params: { id: `en-${post.id}` }, props: { post } })),
    // Calculators: /og/kalkulator.png and /og/calc-{slug}.png (see calcOgPath).
    { params: { id: 'kalkulator' }, props: { post: null, calc: 'hub' } },
    ...CALCULATORS.map((calc) => ({ params: { id: `calc-${calc.slug}` }, props: { post: null, calc } })),
    // Hero ML: /og/hero-ml.png and /og/hero-{slug}.png (see heroOgPath).
    { params: { id: 'hero-ml' }, props: { post: null, hero: 'hub' } },
    ...HEROES.map((hero) => ({ params: { id: `hero-${hero.slug}` }, props: { post: null, hero } })),
    // Game online: /og/game-online.png and /og/game-{slug}.png (see gameOgPath).
    { params: { id: 'game-online' }, props: { post: null, game: 'hub' } },
    ...GAMES.map((game) => ({ params: { id: `game-${game.slug}` }, props: { post: null, game } })),
    // English game cards: /og/en-game-online.png and /og/en-game-{slug}.png.
    { params: { id: 'en-game-online' }, props: { post: null, game: 'hub', en: true } },
    ...GAMES.map((game) => ({ params: { id: `en-game-${game.slug}` }, props: { post: null, game: gameIn(game, 'en'), en: true } })),
  ];
}

const CALC_COLOR = '#4d7300';

export const GET: APIRoute = async ({ props }) => {
  const { post, calc, hero, game, en } = props as Props;
  const d = getData(post?.lang ?? (en ? 'en' : 'id'));
  const host = new URL(d.settings.site.url).host;
  const brand = d.settings.site.name;
  const png = await ogPng(
    game === 'hub'
      ? en
        ? { title: `${GAMES.length} free online games, no download: play now on phone or PC`, kicker: 'Games', site: host, brand, color: '#7c3aed' }
        : { title: `${GAMES.length} game online gratis tanpa download: langsung main di HP dan PC`, kicker: 'Game Online', site: host, brand, color: '#7c3aed' }
      : game
        ? en
          ? { title: `Play ${game.name} online free: ${game.tagline.charAt(0).toLowerCase() + game.tagline.slice(1)}`, kicker: `Game · ${game.genre}`, site: host, brand, color: game.color2 }
          : { title: `Main ${game.name} online gratis: ${game.tagline.toLowerCase()}`, kicker: `Game · ${game.genre}`, site: host, brand, color: game.color2 }
        : hero === 'hub'
      ? { title: `Daftar ${HEROES.length} hero Mobile Legends: role, lane, dan semua skill`, kicker: 'Hero ML', site: host, brand, color: '#b7791f' }
      : hero
        ? { title: `${hero.name}: skill, role, dan lane`, kicker: `Hero ML · ${hero.roles.join('/')}`, site: host, brand, color: ROLE_COLOR[hero.roles[0]] }
        : post
          ? { title: post.title, kicker: post.category.name, site: host, brand, color: post.category.color }
          : calc === 'hub'
            ? { title: 'Kalkulator online gratis: WR ML, harga akun, Magic Wheel, pity gacha, PPh 21', kicker: 'Kalkulator', site: host, brand, color: CALC_COLOR }
            : calc
              ? { title: calc.title, kicker: `Kalkulator · ${calc.group}`, site: host, brand, color: CALC_COLOR }
              : { title: d.settings.site.tagline, kicker: 'Gaming · Esports · Tekno', site: host, brand, color: '#e5251b' },
  );
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
