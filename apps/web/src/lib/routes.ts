import type { Lang } from '@gameriz/shared';
import { getData, paginate, topicListing, type Author, type Category, type Post, type StaticPage, type Topic } from './data';

// getStaticPaths() helpers shared by the Indonesian routes (src/pages/...) and the English ones (src/pages/en/...).

export type SectionProps =
  | { kind: 'category'; cat: Category; posts: Post[]; page: number; totalPages: number }
  | TopicProps
  | { kind: 'page'; page: StaticPage };

/** Subchannel hub page n: /gaming/mobile-legends (via [slug]) and /gaming/mobile-legends/page/2 (via [...p]). */
export type TopicProps = { kind: 'topic'; topic: Topic; featured: Post[]; posts: Post[]; page: number; totalPages: number };

function topicPages(lang: Lang) {
  const d = getData(lang);
  return d.topics.map((topic) => {
    const { featured, rest } = topicListing(d, topic);
    const pages = paginate(rest);
    return pages.map((posts, i) => ({ topic, props: { lang, kind: 'topic', topic, featured, posts, page: i + 1, totalPages: pages.length } satisfies TopicProps & { lang: Lang } }));
  });
}

/** Channels (paginated) and static pages at the top level of an edition. */
export function sectionPaths(lang: Lang) {
  const d = getData(lang);
  const paths: { params: { section: string; p: string | undefined }; props: SectionProps & { lang: Lang } }[] = [];
  for (const cat of d.categories) {
    const pages = paginate(d.posts.filter((p) => p.category.id === cat.id));
    pages.forEach((posts, i) =>
      paths.push({
        params: { section: cat.slug, p: i === 0 ? undefined : `page/${i + 1}` },
        props: { lang, kind: 'category', cat, posts, page: i + 1, totalPages: pages.length },
      }),
    );
  }
  // Hub pages 2+ (page 1 shares the article route: see articlePaths).
  for (const pages of topicPages(lang)) {
    for (const { topic, props } of pages.slice(1)) {
      paths.push({ params: { section: topic.category.slug, p: `${topic.slug}/page/${props.page}` }, props });
    }
  }
  for (const page of d.pages) paths.push({ params: { section: page.slug, p: undefined }, props: { lang, kind: 'page', page } });
  return paths;
}

/** Everything at /{kanal}/{slug}: articles, and page 1 of subchannel hubs (the API keeps their slugs apart). */
export function articlePaths(lang: Lang) {
  return [
    ...getData(lang).posts.map((post) => ({ params: { section: post.category.slug, slug: post.slug }, props: { kind: 'article' as const, post } })),
    ...topicPages(lang).map(([{ topic, props }]) => ({ params: { section: topic.category.slug, slug: topic.slug }, props })),
  ];
}

export interface AuthorProps {
  lang: Lang;
  author: Author;
  posts: Post[];
  page: number;
  totalPages: number;
}

/** Author pages. The English edition only lists authors who have English articles. */
export function authorPaths(lang: Lang) {
  const d = getData(lang);
  return d.authors.flatMap((author) => {
    const own = d.posts.filter((p) => p.author.id === author.id);
    if (lang === 'en' && !own.length) return [];
    const pages = paginate(own);
    return pages.map((posts, i) => ({
      params: { author: author.slug, p: i === 0 ? undefined : `page/${i + 1}` },
      props: { lang, author, posts, page: i + 1, totalPages: pages.length } satisfies AuthorProps,
    }));
  });
}
