// Data Matchday Football: tim fiktif (nama dan seragam buatan Gameriz), ukuran lapangan per format (5, 7, atau 11
// pemain), dan formasi. Formasi memakai koordinat serang: ax -1 = garis gawang sendiri, +1 = gawang lawan; az -1..1 =
// lebar lapangan (dicerminkan otomatis untuk tim yang menyerang ke kiri).

import { EN } from '../lib/ui-lang';
export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  /** warna nomor punggung */
  num: string;
}
export interface TeamDef {
  id: string;
  name: string;
  abbr: string;
  home: Kit;
  away: Kit;
  gk: string;
}

export const TEAMS: TeamDef[] = [
  { id: 'rajawali', name: 'Rajawali Merah', abbr: 'RJW', home: { shirt: '#d7263d', shorts: '#ffffff', socks: '#d7263d', num: '#ffffff' }, away: { shirt: '#f4f4f4', shorts: '#d7263d', socks: '#f4f4f4', num: '#d7263d' }, gk: '#2b2d42' },
  { id: 'badak', name: 'Badak Biru', abbr: 'BDK', home: { shirt: '#1f5fd6', shorts: '#0d1b3d', socks: '#1f5fd6', num: '#ffffff' }, away: { shirt: '#ffd23f', shorts: '#1f5fd6', socks: '#ffd23f', num: '#0d1b3d' }, gk: '#2ec4b6' },
  { id: 'macan', name: 'Macan Kumbang', abbr: 'MCN', home: { shirt: '#1b1b1f', shorts: '#1b1b1f', socks: '#e0a526', num: '#e0a526' }, away: { shirt: '#e0a526', shorts: '#1b1b1f', socks: '#e0a526', num: '#1b1b1f' }, gk: '#7b2cbf' },
  { id: 'elang', name: 'Elang Hijau', abbr: 'ELG', home: { shirt: '#11a05a', shorts: '#ffffff', socks: '#11a05a', num: '#ffffff' }, away: { shirt: '#0b3d2a', shorts: '#0b3d2a', socks: '#9ef01a', num: '#9ef01a' }, gk: '#ff6b35' },
  { id: 'hiu', name: 'Hiu Samudra', abbr: 'HIU', home: { shirt: '#14b8d4', shorts: '#06364a', socks: '#14b8d4', num: '#06364a' }, away: { shirt: '#06364a', shorts: '#06364a', socks: '#14b8d4', num: '#14b8d4' }, gk: '#f72585' },
  { id: 'komodo', name: 'Komodo Ungu', abbr: 'KMD', home: { shirt: '#6a2bc4', shorts: '#2a0e57', socks: '#6a2bc4', num: '#ffd166' }, away: { shirt: '#c9f2c7', shorts: '#6a2bc4', socks: '#c9f2c7', num: '#6a2bc4' }, gk: '#ffbe0b' },
  { id: 'banteng', name: 'Banteng Jingga', abbr: 'BTG', home: { shirt: '#ff7b1c', shorts: '#1d1d1d', socks: '#ff7b1c', num: '#1d1d1d' }, away: { shirt: '#ffffff', shorts: '#ff7b1c', socks: '#ffffff', num: '#ff7b1c' }, gk: '#3a86ff' },
  { id: 'kancil', name: 'Kancil Kuning', abbr: 'KCL', home: { shirt: '#ffd400', shorts: '#14213d', socks: '#ffd400', num: '#14213d' }, away: { shirt: '#14213d', shorts: '#14213d', socks: '#ffd400', num: '#ffd400' }, gk: '#e63946' },
];

/** Seragam kedua tim tanpa bentrok warna: tim kanan memakai seragam tandang bila kausnya terlalu mirip. */
export function kitsFor(a: TeamDef, b: TeamDef): [Kit, Kit] {
  const d = (x: string, y: string) => {
    const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [r1, g1, b1] = p(x), [r2, g2, b2] = p(y);
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  };
  const home = a.home;
  const away = d(a.home.shirt, b.home.shirt) < 150 ? b.away : b.home;
  return [home, away];
}

export type Role = 'GK' | 'DF' | 'MF' | 'FW';
export interface Slot {
  role: Role;
  ax: number;
  az: number;
}
export interface Format {
  n: 5 | 7 | 11;
  label: string;
  /** panjang (x) dan lebar (z) lapangan, lebar dan tinggi gawang, meter */
  L: number;
  W: number;
  GW: number;
  GH: number;
  slots: Slot[];
  /** kamera siaran: jarak dari garis samping, tinggi, sudut pandang vertikal */
  cam: { d: number; h: number; fov: number };
}

const s = (role: Role, ax: number, az: number): Slot => ({ role, ax, az });

export const FORMATS: Format[] = [
  {
    n: 5, label: '5 lawan 5', L: 46, W: 28, GW: 5, GH: 2.2,
    slots: [s('GK', -0.95, 0), s('DF', -0.55, -0.45), s('DF', -0.55, 0.45), s('MF', -0.05, 0), s('FW', 0.38, 0.1)],
    cam: { d: 19, h: 14, fov: 34 },
  },
  {
    n: 7, label: '7 lawan 7', L: 66, W: 42, GW: 6, GH: 2.3,
    slots: [s('GK', -0.95, 0), s('DF', -0.6, -0.55), s('DF', -0.66, 0), s('DF', -0.6, 0.55), s('MF', -0.18, -0.4), s('MF', -0.18, 0.4), s('FW', 0.3, 0)],
    cam: { d: 26, h: 19, fov: 32 },
  },
  {
    n: 11, label: '11 lawan 11', L: 100, W: 64, GW: 7.32, GH: 2.44,
    slots: [
      s('GK', -0.95, 0),
      s('DF', -0.6, -0.74), s('DF', -0.66, -0.26), s('DF', -0.66, 0.26), s('DF', -0.6, 0.74),
      s('MF', -0.3, -0.45), s('MF', -0.36, 0), s('MF', -0.3, 0.45),
      s('FW', 0.14, -0.66), s('FW', 0.24, 0), s('FW', 0.14, 0.66),
    ],
    cam: { d: 36, h: 27, fov: 30 },
  },
];

export const NAMES = [
  'Andi', 'Bayu', 'Cahyo', 'Dimas', 'Eko', 'Fajar', 'Galih', 'Hendra', 'Irfan', 'Joko', 'Krisna', 'Lukman', 'Mahesa', 'Nanda',
  'Oki', 'Putra', 'Rizal', 'Satria', 'Taufik', 'Umar', 'Wahyu', 'Yoga', 'Zaki', 'Bima', 'Danu', 'Gilang', 'Ilham', 'Raka',
  'Arif', 'Bagas', 'Damar', 'Fikri', 'Hafiz', 'Jaya', 'Kevin', 'Rendi', 'Sandi', 'Teguh', 'Yusuf', 'Agus', 'Budi', 'Rangga',
];

/** Nomor punggung per posisi formasi (indeks slot). */
export const NUMBERS: Record<number, number[]> = {
  5: [1, 4, 5, 8, 10],
  7: [1, 2, 4, 3, 8, 7, 9],
  11: [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11],
};

// English pages (/en/games/football): the same fictional clubs under English names, and "5 vs 5" format labels.
// Swapped in place when the bundle loads in the browser; at build time EN is false and the Indonesian text stays.
const TEAM_EN: Record<string, string> = {
  rajawali: 'Red Hawks', badak: 'Blue Rhinos', macan: 'Black Panthers', elang: 'Green Eagles',
  hiu: 'Ocean Sharks', komodo: 'Purple Komodos', banteng: 'Orange Bulls', kancil: 'Yellow Deer',
};
if (EN) {
  for (const t of TEAMS) t.name = TEAM_EN[t.id] ?? t.name;
  for (const f of FORMATS) f.label = `${f.n} vs ${f.n}`;
}
