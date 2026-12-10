// Daftar game Party Kit: slug -> modul game (dimuat terpisah agar halaman hanya mengunduh game yang dibuka).
import type { KitDef } from './types';

export const LOADERS: Record<string, () => Promise<{ default: KitDef }>> = {
  'bom-oper': () => import('./games/bom-oper'),
  'sumo-bakpao': () => import('./games/sumo-bakpao'),
  'lantai-panas': () => import('./games/lantai-panas'),
  'masak-rusuh': () => import('./games/masak-rusuh'),
  'siapa-penyusup': () => import('./games/siapa-penyusup'),
  'gambar-tebak': () => import('./games/gambar-tebak'),
  'kuis-cepat': () => import('./games/kuis-cepat'),
  'jawaban-ngaco': () => import('./games/jawaban-ngaco'),
  'tank-labirin': () => import('./games/tank-labirin'),
  'tarik-tambang': () => import('./games/tarik-tambang'),
  'lomba-17an': () => import('./games/lomba-17an'),
  'basket-jalanan': () => import('./games/basket-jalanan'),
  'pesta-papan': () => import('./games/pesta-papan'),
};
