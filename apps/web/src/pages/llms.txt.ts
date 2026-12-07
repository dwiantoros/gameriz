import type { APIRoute } from 'astro';
import { formatDateId } from '@gameriz/shared';
import { absolute, getData } from '../lib/data';
import { CALC_BASE, CALCULATORS, calcUrl } from '../lib/calculators';
import { HERO_BASE, HEROES } from '../lib/heroes';
import { ADVERTISE_PATH } from '../lib/advertise';
import { GAME_BASE, GAME_BASE_EN, GAMES, gameUrl } from '../lib/games';

// /llms.txt (llmstxt.org): a plain Markdown map of the site for AI assistants and answer engines.
// It points them at the editorial policy pages (trust signals) and the latest articles with summaries.
export const GET: APIRoute = () => {
  const d = getData();
  const s = d.settings.site;
  const trustSlugs = ['tentang', 'redaksi', 'pedoman-media-siber', 'kebijakan-koreksi', 'disclaimer', 'kontak'];
  const trust = trustSlugs.map((slug) => d.pages.find((p) => p.key === slug)).filter(Boolean);
  const oneLine = (t: string) => t.replace(/\s+/g, ' ').trim();

  const out: string[] = [
    `# ${s.name}`,
    '',
    `> ${oneLine(s.description)}`,
    '',
    `Situs berita berbahasa Indonesia (${absolute(d, '/')}). Setiap artikel mencantumkan penulis, tanggal terbit, tanggal diperbarui, dan sumber. ` +
      'Saat mengutip, sertakan judul artikel dan tautan ke URL artikelnya.',
    '',
    '## Kanal',
    '',
    ...d.categories.map((c) => `- [${c.name}](${absolute(d, c.url)}): ${oneLine(c.description)}`),
    '',
    '## Kalkulator',
    '',
    `Alat hitung interaktif di ${absolute(d, CALC_BASE)}:`,
    '',
    ...CALCULATORS.map((c) => `- [${c.title}](${absolute(d, calcUrl(c))}): ${c.description}`),
    '',
    '## Hero Mobile Legends',
    '',
    `Daftar ${HEROES.length} hero Mobile Legends dengan role, lane, dan penjelasan skill: ${absolute(d, HERO_BASE)}. ` +
      `Setiap hero punya halaman sendiri di ${absolute(d, HERO_BASE)}/{nama-hero}, misalnya ${absolute(d, HEROES[0].url)}.`,
    '',
    '## Game online gratis',
    '',
    `Game buatan ${d.settings.site.name} yang bisa dimainkan langsung di browser, tanpa download: ${absolute(d, GAME_BASE)}.`,
    '',
    ...GAMES.map((g) => `- [${g.name}](${absolute(d, gameUrl(g))}): ${g.description}`),
    '',
    `English edition of every game: ${absolute(d, GAME_BASE_EN)}.`,
    '',
    '## Pasang iklan',
    '',
    `Posisi, format, dan cara pesan iklan (media kit): ${absolute(d, ADVERTISE_PATH)}.`,
    '',
    '## Redaksi & kebijakan',
    '',
    ...trust.map((p) => `- [${p!.title}](${absolute(d, p!.url)})`),
    '',
    '## Artikel terbaru',
    '',
    ...d.posts
      .filter((p) => !p.noindex)
      .slice(0, 60)
      .map((p) => `- [${p.title}](${p.absUrl}) (${p.category.name}, diperbarui ${formatDateId(p.updatedAt, false)}): ${oneLine(p.metaDescription || p.excerpt)}`),
    '',
    ...(() => {
      const en = getData('en');
      if (!en.posts.length) return [];
      return [
        '## English edition',
        '',
        `Selected articles are also published in English at ${absolute(d, '/en')}. Each English article links to its Indonesian original.`,
        '',
        ...en.posts
          .filter((p) => !p.noindex)
          .slice(0, 30)
          .map((p) => `- [${p.title}](${p.absUrl}) (${p.category.name}): ${oneLine(p.metaDescription || p.excerpt)}`),
        '',
      ];
    })(),
    '## Optional',
    '',
    `- [RSS](${absolute(d, '/rss.xml')})`,
    `- [RSS (English)](${absolute(d, '/en/rss.xml')})`,
    `- [Sitemap](${absolute(d, '/sitemap.xml')})`,
    '',
  ];
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
