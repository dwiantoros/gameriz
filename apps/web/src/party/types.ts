// Tipe bersama Party Kit: pemain, input, tata letak kontrol HP, dan antarmuka modul game.
import type * as THREE from 'three';
import type { KitAudio } from './audio';
import type { Stage } from './stage';

export type Src = { t: 'kb' } | { t: 'gp'; i: number } | { t: 'pad'; id: string } | { t: 'cpu' };

export interface KPlayer {
  key: string;
  name: string;
  color: string;
  src: Src;
  on: boolean;
  /** tim 0/1 untuk game beregu (Tarik Tambang, Basket) */
  team: 0 | 1;
  cpu: boolean;
  /** nomor urut tetap 0..n (warna, posisi awal) */
  idx: number;
  /** jumlah kemenangan sepanjang sesi ini */
  wins: number;
}

/** Input analog + tombol untuk game aksi. aP/bP = baru ditekan di bingkai ini. */
export interface Input {
  x: number;
  y: number;
  a: boolean;
  b: boolean;
  aP: boolean;
  bP: boolean;
}

/** Tata letak kontrol yang ditampilkan di HP pemain (dikirim layar ke HP). */
export type PadUI =
  | { k: 'stick'; a?: string; b?: string; hint?: string; head?: string }
  | { k: 'tap'; btn: string[]; hint?: string; head?: string; big?: string }
  | { k: 'choice'; q: string; opts: { t: string; c?: string; off?: boolean }[]; sel?: number; hint?: string; head?: string }
  | { k: 'text'; q: string; max?: number; ph?: string; sent?: string; head?: string; hint?: string }
  | { k: 'draw'; word: string; head?: string }
  | { k: 'info'; title: string; text?: string; big?: string; tone?: 'ok' | 'bad' | 'hot' | 'secret'; head?: string }
  | { k: 'wait'; text: string; head?: string };

export interface ResultRow {
  p: KPlayer;
  /** teks nilai di tabel ("3 poin", "Bertahan 42 dtk") */
  v: string;
  /** peringkat 1.. (seri boleh sama) */
  place: number;
}

export interface Result {
  title: string;
  rows: ResultRow[];
  note?: string;
  /** game kooperatif: semua pemain menang/kalah bersama */
  coop?: { win: boolean; text: string };
}

export interface GameCtx {
  stage: Stage;
  audio: KitAudio;
  /** semua peserta (manusia + CPU) */
  players: KPlayer[];
  input(p: KPlayer): Input;
  /** kirim tata letak kontrol ke HP pemain (tidak dikirim ulang bila sama) */
  ui(p: KPlayer, spec: PadUI): void;
  buzz(p: KPlayer, ms: number | number[]): void;
  hud: HTMLElement;
  /** papan HTML besar untuk game sosial (di atas kanvas, di bawah HUD) */
  board: HTMLElement;
  /** pesan besar sementara di tengah layar */
  flash(text: string, cls?: string, ms?: number): void;
  /** hitung mundur 3-2-1-MULAI lalu panggil fn */
  countdown(fn: () => void): void;
  opt(k: string): number;
  demo: boolean;
  /** berjalan di dalam Pesta Papan sebagai mini-game singkat */
  mini: boolean;
}

export interface KitGame {
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  update(dt: number): void;
  /** pesan dari HP selain input analog: {t:'tp', i}, {t:'pick', i}, {t:'txt', v}, {t:'draw', s}, {t:'clr'} */
  onPad?(p: KPlayer, m: any): void;
  /** pemain manusia terputus/keluar di tengah permainan */
  leave?(p: KPlayer): void;
  done: boolean;
  results(): Result;
  /** atur kamera dan pose untuk foto sampul */
  cover?(): void;
  dispose(): void;
}

export interface KitOption {
  k: string;
  label: string;
  vals: [number, string][];
  d: number;
}

export interface KitDef {
  slug: string;
  min: number;
  max: number;
  /** boleh diisi CPU */
  cpu: boolean;
  /** dua tim */
  teams?: boolean;
  /** game sosial: hanya lewat HP (ada info rahasia / mengetik) */
  social?: boolean;
  /** hitung mundur sebelum mulai */
  countdown?: boolean;
  kicker?: string;
  opts: KitOption[];
  help?: string;
  make(ctx: GameCtx): KitGame;
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];
export function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function esc(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
/** Sudut terpendek a -> b. */
export function angDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Peringkat dari skor (lebih besar lebih baik), seri mendapat peringkat sama. */
export function rankBy<T>(items: T[], score: (x: T) => number): { x: T; place: number }[] {
  const s = [...items].sort((a, b) => score(b) - score(a));
  let place = 0, prev = NaN;
  return s.map((x, i) => {
    const v = score(x);
    if (v !== prev) place = i + 1;
    prev = v;
    return { x, place };
  });
}
