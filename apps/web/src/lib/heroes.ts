// Ensiklopedia hero Mobile Legends di /hero-ml (edisi Indonesia saja). Data ada di heroes-data.ts.
// Hub, halaman detail, sitemap, llms.txt, dan gambar OG membaca daftar ini, jadi hero baru cukup ditambahkan di sana.
import { slugify } from '@gameriz/shared';
import type { Post, SiteData } from './data';
import { RAW_HEROES, type Lane, type RawHero, type Role } from './heroes-data';

export type { Damage, Lane, Role } from './heroes-data';

export const HERO_BASE = '/hero-ml';
/** Tanggal data hero terakhir diperiksa redaksi (YYYY-MM-DD). Naikkan setiap kali data diperbarui. */
export const HEROES_UPDATED = '2026-12-03';
export const HEROES_PUBLISHED = '2026-12-03';

export interface Skill {
  /** "Pasif", "Skill 1", ..., "Skill khusus", "Skill kombo", "Ultimate". */
  slot: string;
  /** Short badge: P, S1–S3, X (skill khusus), K (skill kombo), U. */
  key: 'P' | 'S1' | 'S2' | 'S3' | 'X' | 'K' | 'U';
  name: string;
  desc: string;
}

export interface Hero extends Omit<RawHero, 'skills'> {
  slug: string;
  url: string;
  /** Inisial untuk emblem (maks. 2 huruf). */
  initials: string;
  skills: Skill[];
  /** Halaman siap diindeks: data sudah diverifikasi redaksi. */
  indexable: boolean;
}

const initialsOf = (name: string) => {
  const words = name.replace(/[^A-Za-z\s-]/g, '').split(/[\s-]+/).filter((w) => w && w.toLowerCase() !== 'and');
  return (words.length > 1 ? words[0][0] + words[1][0] : name.replace(/[^A-Za-z]/g, '').slice(0, 2)).toUpperCase();
};

export const HEROES: Hero[] = RAW_HEROES.map((r) => {
  const slug = slugify(r.name);
  const n = r.skills.length;
  let active = 0;
  return {
    ...r,
    slug,
    url: `${HERO_BASE}/${slug}`,
    initials: initialsOf(r.name),
    indexable: !r.cek,
    skills: r.skills.map(([name, desc, override], i): Skill => {
      const slot = override ?? (i === 0 ? 'Pasif' : i === n - 1 ? 'Ultimate' : `Skill ${++active}`);
      const key: Skill['key'] =
        slot === 'Pasif' ? 'P' : slot === 'Ultimate' ? 'U' : slot === 'Skill khusus' ? 'X' : slot === 'Skill kombo' ? 'K'
        : (`S${slot === 'Skill 3' ? 3 : active}` as Skill['key']);
      return { name, desc, slot, key };
    }),
  };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));

{
  const seen = new Set<string>();
  for (const h of HEROES) {
    if (seen.has(h.slug)) throw new Error(`Slug hero ganda: ${h.slug}`);
    seen.add(h.slug);
  }
}

export const heroOgPath = (h: Hero | null) => (h ? `/og/hero-${h.slug}.png` : '/og/hero-ml.png');
export const getHero = (slug: string) => {
  const h = HEROES.find((x) => x.slug === slug);
  if (!h) throw new Error(`Unknown hero: ${slug}`);
  return h;
};

export const ROLES: Role[] = ['Tank', 'Fighter', 'Assassin', 'Mage', 'Marksman', 'Support'];
export const LANES: Lane[] = ['Exp', 'Jungle', 'Mid', 'Gold', 'Roam'];

/** Warna per role (dipakai untuk aksen kartu, emblem, dan chip). */
export const ROLE_COLOR: Record<Role, string> = {
  Tank: '#3b82f6',
  Fighter: '#f97316',
  Assassin: '#e11d48',
  Mage: '#a855f7',
  Marksman: '#eab308',
  Support: '#14b8a6',
};

export const ROLE_INFO: Record<Role, string> = {
  Tank: 'Garis depan tim: HP dan pertahanan tinggi, membuka teamfight, dan melindungi rekan dari burst musuh.',
  Fighter: 'Petarung jarak dekat yang seimbang antara damage dan ketahanan, kuat di duel dan perang panjang.',
  Assassin: 'Spesialis membunuh target rapuh dengan cepat lalu kabur; mengandalkan mobilitas dan burst damage.',
  Mage: 'Pengguna damage magic dari skill: burst besar, kontrol area, dan poke dari jarak aman.',
  Marksman: 'Penembak jarak jauh dengan damage basic attack yang terus meningkat; tumpuan damage di late game.',
  Support: 'Penjaga tim: menyembuhkan, memberi shield, buff, atau kontrol agar rekan menang di setiap pertarungan.',
};

export const LANE_INFO: Record<Lane, { label: string; info: string }> = {
  Exp: { label: 'Exp Lane', info: 'Lane solo di sisi peta yang menahan tekanan musuh dan cepat naik level.' },
  Jungle: { label: 'Jungle', info: 'Menguasai monster hutan, Turtle, dan Lord, serta menyerang lane lain (gank).' },
  Mid: { label: 'Mid Lane', info: 'Lane tengah yang paling cepat membantu lane lain; biasanya diisi mage.' },
  Gold: { label: 'Gold Lane', info: 'Lane penghasil gold tambahan untuk marksman agar cepat menyelesaikan item.' },
  Roam: { label: 'Roam', info: 'Berkeliling peta untuk membantu rekan, memasang vision, dan memulai pertarungan.' },
};

/** Inner markup ikon 24×24 (stroke currentColor) per role. Gambar orisinal, bukan ikon resmi game. */
export const ROLE_ICON: Record<Role, string> = {
  Tank: '<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M12 7v9M8.5 10.5h7"/>',
  Fighter: '<path d="M4 20l9-9"/><path d="M14 4h6v6l-7 7-6-6z"/><path d="M4 14l6 6"/>',
  Assassin: '<path d="M5 19L19 5"/><path d="M15 5h4v4"/><path d="M5 5l5 5M14 14l5 5"/><path d="M3 21l3-1-2-2z"/>',
  Mage: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z"/>',
  Marksman: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/>',
  Support: '<path d="M12 20.5s-8-4.6-8-10.5a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 5.9-8 10.5-8 10.5z"/><path d="M12 9v6M9 12h6"/>',
};

export const heroCount = () => HEROES.length;
export const heroesByRole = (role: Role) => HEROES.filter((h) => h.roles.includes(role));

/** Hero lain yang mirip (role utama sama, lalu lane sama) untuk tautan internal di halaman detail. */
export function similarHeroes(hero: Hero, limit = 6): Hero[] {
  return HEROES.filter((h) => h.slug !== hero.slug)
    .map((h) => ({
      h,
      score:
        (h.roles[0] === hero.roles[0] ? 4 : 0) + h.roles.filter((r) => hero.roles.includes(r)).length * 2 +
        h.lanes.filter((l) => hero.lanes.includes(l)).length,
    }))
    .sort((a, b) => b.score - a.score || a.h.name.localeCompare(b.h.name))
    .slice(0, limit)
    .map((x) => x.h);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Artikel yang membahas hero ini (nama hero di judul), terbaru dulu. */
export function heroArticles(d: SiteData, hero: Hero, limit = 4): Post[] {
  const re = new RegExp(`(^|[^\\p{L}])${escapeRe(hero.name)}($|[^\\p{L}])`, 'iu');
  return d.posts.filter((p) => !p.noindex && re.test(p.title)).slice(0, limit);
}

/** Artikel Mobile Legends terbaru untuk hub. */
export function mlArticles(d: SiteData, limit = 4): Post[] {
  return d.posts.filter((p) => !p.noindex && (p.topic?.slug === 'mobile-legends' || /mobile legends|mlbb/i.test(p.title))).slice(0, limit);
}

/** Kalimat ringkas tentang hero, dirangkai dari datanya (dipakai di lead dan meta description). */
export function heroSummary(h: Hero): string {
  const roles = h.roles.join('/');
  const lanes = h.lanes.map((l) => LANE_INFO[l].label).join(' atau ');
  return `${h.name} adalah hero ${roles} Mobile Legends dengan damage ${h.damage.toLowerCase()} yang biasa dimainkan di ${lanes}, unggul di ${h.specialties.join(' dan ').toLowerCase()}.`;
}
