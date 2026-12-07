// Sirkuit Turbo Kart. Lintasan = kurva Catmull-Rom tertutup lewat titik [x, z, y] (y = tinggi). Jalan, pembatas,
// tanggul, garis start, kotak item, dan pad turbo dibangun dari kurva ini (track.ts). Semua sirkuit rancangan Gameriz.
// Bentuk diperiksa oleh scripts/kart-tracks-check.mjs: radius tikungan cukup lebar dan tidak ada bagian lintasan yang
// saling berimpit.

export type Theme = 'pantai' | 'hutan' | 'kota';

export interface TrackDef {
  id: string;
  name: string;
  blurb: string;
  /** Name and blurb on the English pages (/en/games/kart-racing). */
  en: { name: string; blurb: string };
  theme: Theme;
  /** Titik kontrol [x, z, y]. Titik pertama = garis start; arah balap ke titik kedua. */
  pts: [number, number, number][];
  /** Setengah lebar jalan. */
  half: number;
  /** Baris kotak item: posisi (0..1 sepanjang lintasan). */
  items: number[];
  /** Pad turbo: [posisi 0..1, geser lateral -1..1]. */
  boosts: [number, number][];
  /** Lompatan: posisi 0..1. */
  ramps: number[];
  /** Warna langit atas, cakrawala, kabut, matahari; intensitas cahaya. */
  sky: { top: string; horizon: string; fog: string; sun: string; sunPos: [number, number, number]; night?: boolean; light: number; amb: number };
  ground: { a: string; b: string; road: string; shoulder: string };
}

export const TRACKS: TrackDef[] = [
  {
    id: 'pantai',
    name: 'Pantai Senja',
    blurb: 'Pasir, pohon kelapa, dan matahari terbenam. Sirkuit lebar untuk pemanasan.',
    en: { name: 'Sunset Beach', blurb: 'Sand, palm trees, and a setting sun. A wide circuit to warm up on.' },
    theme: 'pantai',
    pts: [
      [0, 100, 0], [0, 20, 0], [0, -60, 0], [15, -120, 1], [60, -158, 2.5], [125, -155, 4], [168, -115, 5], [170, -62, 5],
      [138, -22, 3.5], [128, 28, 2], [165, 62, 2], [218, 78, 3], [252, 122, 3.5], [240, 178, 2.5], [185, 205, 1.5],
      [112, 196, 0.5], [55, 172, 0], [14, 140, 0],
    ],
    half: 8.5,
    items: [0.12, 0.47, 0.78],
    boosts: [[0.3, 0], [0.62, -0.4], [0.9, 0.3]],
    ramps: [0.055],
    sky: { top: '#3b5fa8', horizon: '#ffb070', fog: '#f4b483', sun: '#fff1c9', sunPos: [-0.6, 0.28, -0.75], light: 2.6, amb: 1.1 },
    ground: { a: '#e8cf98', b: '#d9b878', road: '#5d5a5e', shoulder: '#cfb27a' },
  },
  {
    id: 'hutan',
    name: 'Bukit Pinus',
    blurb: 'Tanjakan, turunan, dan lompatan di antara hutan pinus. Penuh tikungan teknis.',
    en: { name: 'Pine Hills', blurb: 'Climbs, drops, and jumps through a pine forest. Full of technical corners.' },
    theme: 'hutan',
    pts: [
      [0, 20, 0], [0, -70, 0], [-14, -135, 2], [-70, -175, 6], [-145, -162, 10], [-188, -105, 13], [-178, -40, 13],
      [-128, -8, 10], [-104, 42, 7], [-128, 98, 6], [-112, 162, 5], [-52, 192, 3], [6, 172, 1.5], [26, 118, 0.5], [14, 70, 0],
    ],
    half: 8,
    items: [0.1, 0.42, 0.74],
    boosts: [[0.24, 0.35], [0.56, -0.3], [0.88, 0]],
    ramps: [0.05, 0.6],
    sky: { top: '#2f7fd6', horizon: '#cfe8ff', fog: '#cfe2f2', sun: '#fffbe8', sunPos: [0.5, 0.75, 0.35], light: 3, amb: 1.2 },
    ground: { a: '#5aa344', b: '#4a8f39', road: '#57565c', shoulder: '#8a7353' },
  },
  {
    id: 'kota',
    name: 'Kota Neon',
    blurb: 'Balapan malam di jalanan kota bercahaya neon. Tikungan siku dan banyak pad turbo.',
    en: { name: 'Neon City', blurb: 'A night race through neon-lit city streets. Right-angle corners and plenty of boost pads.' },
    theme: 'kota',
    pts: [
      [0, 60, 0], [0, -30, 0], [0, -108, 0], [10, -142, 0], [38, -162, 0], [72, -166, 0], [146, -166, 0], [178, -152, 0],
      [190, -122, 0], [190, -88, 0], [176, -62, 0], [146, -54, 0], [112, -50, 0], [94, -30, 0], [92, 2, 0], [102, 30, 0],
      [128, 42, 0], [166, 46, 0], [190, 66, 0], [196, 104, 0], [182, 140, 0], [148, 160, 0], [62, 164, 0], [26, 152, 0], [6, 124, 0],
    ],
    half: 8.5,
    items: [0.14, 0.45, 0.8],
    boosts: [[0.07, 0], [0.3, 0.4], [0.52, -0.4], [0.7, 0.3], [0.92, 0]],
    ramps: [],
    sky: { top: '#05030f', horizon: '#2a1550', fog: '#1a1033', sun: '#c7b8ff', sunPos: [0.3, 0.6, -0.5], night: true, light: 0.9, amb: 0.9 },
    ground: { a: '#24232b', b: '#1d1c24', road: '#34333b', shoulder: '#4a4952' },
  },
];

export const SHOULDER = 4;

/** Track name and blurb in the page's language. */
export const trackText = (t: TrackDef, en: boolean) => (en ? t.en : { name: t.name, blurb: t.blurb });
