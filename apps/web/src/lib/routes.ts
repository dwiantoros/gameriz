import type { Lang } from '@gameriz/shared';
import { getData, paginate, type Author, type Category, type Post, type StaticPage } from './data';

// getStaticPaths() helpers shared by the Indonesian routes (src/pages/...) and the English ones (src/pages/en/...).

export type SectionProps =
  | { kind: 'category'; cat: Category; posts: Post[]; page: number; totalPages: number }
  | { kind: 'page'; page: StaticPage };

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
  for (const page of d.pages) paths.push({ params: { section: page.slug, p: undefined }, props: { lang, kind: 'page', page } });
  return paths;
}

export function articlePaths(lang: Lang) {
  return getData(lang).posts.map((post) => ({ params: { section: post.category.slug, slug: post.slug }, props: { post } }));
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
