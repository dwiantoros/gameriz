import type { APIRoute } from 'astro';
import { absolute, getData, paginate } from '../../lib/data';
import { monthKey, pairAlternates, urlset, xmlResponse, type UrlEntry } from '../../lib/feeds';
import { CALC_BASE, CALCULATORS, calcOgPath, calcUrl } from '../../lib/calculators';
import { HERO_BASE, HEROES, HEROES_UPDATED, heroOgPath } from '../../lib/heroes';
import { ADVERTISE_PATH, ADVERTISE_UPDATED } from '../../lib/advertise';
import { GAME_BASE, GAME_BASE_EN, GAMES, GAMES_UPDATED, gameOgPath, gameUrl } from '../../lib/games';

// Both editions in one sitemap set: every URL lists its language twin (hreflang) when one exists.
export function getStaticPaths() {
  const d = getData('id');
  const months = [...new Set(d.posts.filter((p) => !p.noindex).map((p) => monthKey(p.publishedAt)))];
  return [{ params: { name: 'pages' } }, ...months.map((m) => ({ params: { name: `posts-${m}` } }))];
}

export const GET: APIRoute = ({ params }) => {
  const id = getData('id');
  const en = getData('en');
  const name = params.name!;
  const enHas = (catId: number) => en.posts.some((p) => p.category.id === catId);
  const enAuthor = (authorId: number) => en.posts.some((p) => p.author.id === authorId);
  const abs = (path: string) => absolute(id, path);

  if (name === 'pages') {
    const homePair = en.posts.length ? pairAlternates(abs('/'), abs('/en')) : undefined;
    const entries: UrlEntry[] = [
      { loc: abs('/'), lastmod: id.posts[0]?.updatedAt, alternates: homePair },
      ...(en.posts.length ? [{ loc: abs('/en'), lastmod: en.posts[0]?.updatedAt, alternates: homePair }] : []),
      // Channels with articles (empty channel pages are noindex).
      ...id.categories
        .filter((c) => id.posts.some((p) => p.category.id === c.id))
        .map((c) => ({
          loc: abs(c.url),
          lastmod: id.posts.find((p) => p.category.id === c.id)?.updatedAt,
          alternates: enHas(c.id) ? pairAlternates(abs(c.url), abs(c.alternate)) : undefined,
        })),
      ...en.categories
        .filter((c) => enHas(c.id))
        .map((c) => ({
          loc: abs(c.url),
          lastmod: en.posts.find((p) => p.category.id === c.id)?.updatedAt,
          alternates: pairAlternates(abs(c.alternate), abs(c.url)),
        })),
      // Subchannel hubs with articles (empty hubs are noindex). English hubs only exist when they have English articles.
      ...[id, en].flatMap((d) =>
        d.topics
          .map((t) => ({ t, latest: d.posts.find((p) => p.topic?.id === t.id) }))
          .filter(({ latest }) => latest)
          .map(({ t, latest }) => ({
            loc: abs(t.url),
            lastmod: [latest!.updatedAt, t.updatedAt].sort().at(-1),
            alternates: t.alternate ? (d === id ? pairAlternates(abs(t.url), abs(t.alternate)) : pairAlternates(abs(t.alternate), abs(t.url))) : undefined,
          })),
      ),
      ...id.pages.map((p) => ({ loc: abs(p.url), lastmod: p.updatedAt, alternates: pairAlternates(abs(p.url), p.alternate && abs(p.alternate)) })),
      // Calculators (Indonesian only).
      { loc: abs(CALC_BASE), lastmod: CALCULATORS.map((c) => c.updated).sort().at(-1), image: abs(calcOgPath(null)) },
      ...CALCULATORS.map((c) => ({ loc: abs(calcUrl(c)), lastmod: c.updated, image: abs(calcOgPath(c)) })),
      // Hero ML (Indonesian only). Heroes whose data is not verified yet are noindex, so they stay out.
      { loc: abs(HERO_BASE), lastmod: HEROES_UPDATED, image: abs(heroOgPath(null)) },
      ...HEROES.filter((h) => h.indexable).map((h) => ({ loc: abs(h.url), lastmod: HEROES_UPDATED, image: abs(heroOgPath(h)) })),
      // Game online, in both editions (/game-online and /en/games).
      ...(['id', 'en'] as const).flatMap((l) => {
        const hubPair = pairAlternates(abs(GAME_BASE), abs(GAME_BASE_EN));
        return [
          { loc: abs(l === 'en' ? GAME_BASE_EN : GAME_BASE), lastmod: GAMES_UPDATED, image: abs(gameOgPath(null, l)), alternates: hubPair },
          ...GAMES.map((g) => ({
            loc: abs(gameUrl(g, l)), lastmod: GAMES_UPDATED, image: abs(gameOgPath(g, l)), alternates: pairAlternates(abs(gameUrl(g)), abs(gameUrl(g, 'en'))),
          })),
        ];
      }),
      // Media kit for advertisers (Indonesian only).
      { loc: abs(ADVERTISE_PATH), lastmod: ADVERTISE_UPDATED },
      ...en.pages.map((p) => ({ loc: abs(p.url), lastmod: p.updatedAt, alternates: pairAlternates(abs(p.alternate!), abs(p.url)) })),
      ...id.authors
        .filter((a) => id.posts.some((p) => p.author.id === a.id))
        .map((a) => ({ loc: abs(a.url), alternates: enAuthor(a.id) ? pairAlternates(abs(a.url), abs(a.alternate)) : undefined })),
      ...en.authors
        .filter((a) => enAuthor(a.id))
        .map((a) => ({ loc: abs(a.url), alternates: pairAlternates(abs(a.alternate), abs(a.url)) })),
      ...id.tags
        .filter((t) => paginate(id.posts.filter((p) => p.tags.some((x) => x.id === t.id))).flat().length >= 2)
        .map((t) => ({ loc: abs(t.url) })),
    ];
    return xmlResponse(urlset(entries));
  }

  const month = name.replace('posts-', '');
  const inMonth = (p: { noindex: boolean; publishedAt: string }) => !p.noindex && monthKey(p.publishedAt) === month;
  const entries: UrlEntry[] = [
    ...id.posts.filter(inMonth).map((p) => ({
      loc: p.absUrl, lastmod: p.updatedAt, image: p.image?.large, alternates: pairAlternates(p.absUrl, p.alternate),
    })),
    ...en.posts.filter(inMonth).map((p) => ({
      loc: p.absUrl, lastmod: p.updatedAt, image: p.image?.large, alternates: pairAlternates(p.alternate!, p.absUrl),
    })),
  ];
  return xmlResponse(urlset(entries));
};
