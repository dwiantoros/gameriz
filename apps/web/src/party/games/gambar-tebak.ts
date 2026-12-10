// Gambar Tebak: bergiliran, satu pemain menggambar kata rahasia di HP-nya dan gambarnya muncul langsung di layar
// TV. Pemain lain mengetik tebakan di HP. Tebakan benar lebih cepat = poin lebih besar; penggambar dapat poin untuk
// setiap penebak yang benar. Huruf petunjuk terbuka perlahan, dan tebakan yang hampir benar diberi tanda "hampir".
import type * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Phases, Studio, lev, norm } from '../studio';
import { esc, pick, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';
import { DRAW, tr } from '../words';

const COLORS = ['#111111', '#e11d48', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#8b5a2b', '#ffffff'];
const WIDTHS = [4, 10, 22];
type Ph = 'pick' | 'draw' | 'reveal';
interface Stroke { c: number; w: number; p: number[] }

class Gambar implements KitGame {
  studio: Studio;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  done = false;
  private ph = new Phases<Ph>('pick', 12);
  private order: KPlayer[];
  private turn = 0;
  private turns: number;
  private choices: string[] = [];
  private word = '';
  private strokes: Stroke[] = [];
  private got = new Map<string, number>();
  private feed: { p: KPlayer; t: string; ok?: boolean; close?: boolean }[] = [];
  private pts = new Map<string, number>();
  private gain = new Map<string, number>();
  private shown = new Set<number>();
  private used = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private drawT: number;
  private dirty = true;
  private lastSec = -1;

  constructor(private ctx: GameCtx) {
    this.studio = new Studio(ctx, ctx.players, '#14532d');
    this.scene = this.studio.scene;
    this.cam = this.studio.cam;
    this.order = shuffle([...ctx.players]);
    this.turns = this.order.length * (ctx.opt('laps') || 1);
    this.drawT = ctx.opt('time') || 70;
    for (const p of ctx.players) this.pts.set(p.key, 0);
    this.startTurn();
  }

  private drawer() {
    return this.order[this.turn % this.order.length];
  }

  private startTurn() {
    const d = this.drawer();
    this.choices = [];
    while (this.choices.length < 3) {
      const w = tr(pick(DRAW));
      if (!this.used.has(w) && !this.choices.includes(w)) this.choices.push(w);
    }
    this.strokes = [];
    this.got.clear();
    this.gain.clear();
    this.feed = [];
    this.shown.clear();
    this.word = '';
    this.ph.set('pick', 12);
    this.dirty = true;
    this.canvas = null;
    this.studio.highlight([d.key]);
    this.studio.pose(d, 'think', 12);
    this.ctx.ui(d, { k: 'choice', q: L('Pilih kata yang akan kamu gambar', 'Pick the word you will draw'), opts: this.choices.map((t) => ({ t })), head: L('Giliranmu menggambar!', 'Your turn to draw!') });
    this.ctx.buzz(d, [80, 60, 80]);
    for (const p of this.ctx.players) if (p !== d) this.ctx.ui(p, { k: 'info', title: L(`${d.name} sedang memilih kata…`, `${d.name} is choosing a word…`), text: L('Siap-siap menebak!', 'Get ready to guess!') });
  }

  private begin(i: number) {
    this.word = this.choices[i] ?? this.choices[0];
    this.used.add(this.word);
    this.ph.set('draw', this.drawT);
    this.dirty = true;
    const d = this.drawer();
    this.ctx.ui(d, { k: 'draw', word: this.word, head: L('Gambar!', 'Draw!') });
    for (const p of this.ctx.players) if (p !== d) this.guessUi(p);
    this.ctx.audio.go();
  }

  private guessUi(p: KPlayer, hint?: string) {
    if (this.got.has(p.key)) {
      this.ctx.ui(p, { k: 'info', title: L('Benar!', 'Correct!'), big: this.word, text: L(`+${this.got.get(p.key)} poin. Tunggu yang lain menebak.`, `+${this.got.get(p.key)} points. Wait for the others.`), tone: 'ok' });
      return;
    }
    this.ctx.ui(p, { k: 'text', q: L('Apa yang sedang digambar?', 'What is being drawn?'), max: 30, ph: this.mask(), head: L(`${this.word.length} huruf`, `${this.word.length} letters`), hint });
  }

  private mask() {
    return [...this.word].map((ch, i) => (ch === ' ' || ch === '-' ? ch : this.shown.has(i) ? ch : '_')).join(' ');
  }

  onPad(p: KPlayer, m: any) {
    const d = this.drawer();
    if (this.ph.name === 'pick' && p === d && m.t === 'pick') {
      this.begin(+m.i);
      return;
    }
    if (this.ph.name !== 'draw') return;
    if (p === d) {
      if (m.t === 'draw' && Array.isArray(m.p)) {
        const pts = (m.p as unknown[]).slice(0, 400).map((v) => Math.max(0, Math.min(1000, Math.round(+(v as number) || 0))));
        const c = Math.max(0, Math.min(COLORS.length - 1, +m.c || 0)), w = Math.max(0, Math.min(2, +m.w || 0));
        const last = this.strokes[this.strokes.length - 1];
        if (m.s || !last || last.c !== c || last.w !== w) this.strokes.push({ c, w, p: pts });
        else {
          const prevEnd = last.p.slice(-2);
          last.p.push(...pts);
          this.paintSeg(c, w, [...prevEnd, ...pts]);
          return;
        }
        this.paintSeg(c, w, pts);
      } else if (m.t === 'clr') {
        this.strokes = [];
        this.repaint();
      }
      return;
    }
    if (m.t !== 'txt' || this.got.has(p.key)) return;
    const raw = String(m.v || '').slice(0, 30);
    const g = norm(raw), w = norm(this.word);
    if (g === w || g.replace(/ /g, '') === w.replace(/[ -]/g, '')) {
      const elapsed = this.ph.max - this.ph.t;
      const pts = Math.round((60 + 140 * Math.max(0, 1 - elapsed / this.ph.max)) / 5) * 5 + (this.got.size === 0 ? 30 : 0);
      this.got.set(p.key, pts);
      this.pts.set(p.key, (this.pts.get(p.key) ?? 0) + pts);
      this.pts.set(d.key, (this.pts.get(d.key) ?? 0) + 40);
      this.gain.set(p.key, pts);
      this.gain.set(d.key, (this.gain.get(d.key) ?? 0) + 40);
      this.feed.push({ p, t: L(`${p.name} menebak benar!`, `${p.name} guessed it!`), ok: true });
      this.studio.pose(p, 'cheer', 2.5);
      this.ctx.audio.coin();
      this.ctx.buzz(p, [60, 40, 120]);
      this.guessUi(p);
      if (this.got.size >= this.ctx.players.filter((x) => x !== d && x.on).length) this.ph.t = Math.min(this.ph.t, 1.2);
    } else {
      const close = w.length > 3 && (lev(g, w) <= (w.length > 7 ? 2 : 1) || (g.length > 3 && (w.includes(g) || g.includes(w))));
      this.feed.push({ p, t: raw, close });
      if (close) this.guessUi(p, L(`"${raw}" hampir benar!`, `"${raw}" is close!`));
    }
    if (this.feed.length > 40) this.feed.shift();
    this.dirty = true;
  }

  private ensureCanvas() {
    const cv = this.ctx.board.querySelector<HTMLCanvasElement>('[data-sbcv]');
    if (!cv) return null;
    if (cv !== this.canvas) {
      this.canvas = cv;
      cv.width = cv.height = 900;
      this.repaint();
    }
    return cv;
  }

  private repaint() {
    const cv = this.canvas;
    if (!cv) return;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    for (const s of this.strokes) this.paintSeg(s.c, s.w, s.p, false);
  }

  private paintSeg(c: number, w: number, pts: number[], check = true) {
    const cv = check ? this.ensureCanvas() : this.canvas;
    if (!cv || pts.length < 2) return;
    const g = cv.getContext('2d')!;
    const k = cv.width / 1000;
    g.strokeStyle = COLORS[c];
    g.lineWidth = WIDTHS[w] * k;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pts[0] * k, pts[1] * k);
    if (pts.length === 2) g.lineTo(pts[0] * k + 0.1, pts[1] * k + 0.1);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] * k, pts[i + 1] * k);
    g.stroke();
  }

  update(dt: number) {
    const ctx = this.ctx;
    const r = this.ph.tick(dt);
    if (r.sec >= 0 && r.sec <= 5 && this.ph.name === 'draw') ctx.audio.tick(r.sec <= 3);
    if (this.ph.name === 'draw') {
      // buka huruf petunjuk di 45% dan 70% waktu
      const frac = 1 - this.ph.t / this.ph.max;
      const want = frac > 0.7 ? 2 : frac > 0.45 ? 1 : 0;
      const letters = [...this.word].map((ch, i) => (ch === ' ' || ch === '-' ? -1 : i)).filter((i) => i >= 0);
      if (this.shown.size < Math.min(want, Math.max(0, letters.length - 2))) {
        const free = letters.filter((i) => !this.shown.has(i));
        this.shown.add(pick(free));
        for (const p of ctx.players) if (p !== this.drawer()) this.guessUi(p);
        this.dirty = true;
      }
    }
    if (ctx.demo) this.demo(dt);
    if (r.over) {
      if (this.ph.name === 'pick') this.begin((Math.random() * 3) | 0);
      else if (this.ph.name === 'draw') {
        this.ph.set('reveal', 5);
        this.studio.highlight([]);
        ctx.audio.whoosh();
        for (const p of ctx.players) ctx.ui(p, { k: 'info', title: L('Jawabannya', 'The word was'), big: this.word, text: this.gain.get(p.key) ? `+${this.gain.get(p.key)}` : undefined, tone: this.gain.get(p.key) ? 'ok' : undefined });
      } else {
        this.turn++;
        if (this.turn >= this.turns) {
          if (ctx.demo) this.turn = 0;
          else {
            this.done = true;
            return;
          }
        }
        this.startTurn();
      }
      this.dirty = true;
    }
    this.studio.update(dt, this.ph.name === 'draw' ? 'phone' : 'idle');
    const sec = Math.ceil(this.ph.t);
    if (this.dirty || sec !== this.lastSec) {
      this.dirty = false;
      this.lastSec = sec;
      this.render();
    }
  }

  private demo(dt: number) {
    if (this.ph.name === 'pick' && this.ph.max - this.ph.t > 1.5) this.begin(0);
    if (this.ph.name === 'draw' && Math.random() < dt * 4) {
      const t = this.ph.max - this.ph.t;
      const cx = 500 + Math.cos(t * 1.3) * 260, cy = 500 + Math.sin(t * 1.7) * 220;
      const pts = [cx, cy, cx + Math.cos(t * 5) * 60, cy + Math.sin(t * 4) * 60].map(Math.round);
      this.strokes.push({ c: (t | 0) % 3, w: 1, p: pts });
      this.paintSeg((t | 0) % 3, 1, pts);
      if (this.ph.max - this.ph.t > 12) this.ph.t = 0;
    }
  }

  private render() {
    const b = this.ctx.board;
    const d = this.drawer();
    const kicker = `<p class="sb-kicker">${L(`Gambar Tebak · Giliran ${this.turn + 1}/${this.turns}`, `Draw & Guess · Turn ${this.turn + 1}/${this.turns}`)}</p>`;
    const time = `<span class="sb-time${this.ph.t < 10 ? ' is-low' : ''}">${Math.max(0, Math.ceil(this.ph.t))}</span>`;
    if (this.ph.name === 'pick') {
      b.innerHTML = `<div class="sb"><div class="sb-row">${kicker}${time}</div><p class="sb-q"><span style="color:${d.color}">${esc(d.name)}</span> ${L('sedang memilih kata untuk digambar…', 'is choosing a word to draw…')}</p>${this.scores()}</div>`;
      this.canvas = null;
      return;
    }
    const feed = this.feed.slice(-12).map((f) => `<p class="${f.ok ? 'is-ok' : f.close ? 'is-close' : ''}" style="--pc:${f.p.color}"><b>${f.ok ? '' : esc(f.p.name) + ': '}</b>${esc(f.t)}${f.close ? ` · ${L('hampir!', 'close!')}` : ''}</p>`).join('');
    const top = this.ph.name === 'reveal'
      ? `<p class="sb-hint">${esc(this.word.toUpperCase())}</p>`
      : `<p class="sb-hint">${esc(this.mask())}</p>`;
    const existing = b.querySelector('[data-sbcv]');
    if (existing && b.querySelector('[data-sbfeed]')) {
      b.querySelector('[data-sbtop]')!.innerHTML = `<div class="sb-row">${kicker}${time}</div>${top}`;
      b.querySelector('[data-sbfeed]')!.innerHTML = `<p class="sb-sub">${L('Penggambar', 'Drawing')}: <b style="color:${d.color}">${esc(d.name)}</b> · ${this.got.size} ${L('benar', 'correct')}</p>${feed}`;
      return;
    }
    b.innerHTML = `<div class="sb sb--draw"><div data-sbtop><div class="sb-row">${kicker}${time}</div>${top}</div><div class="sb-draw"><canvas class="sb-canvas" data-sbcv></canvas><div class="sb-feed" data-sbfeed><p class="sb-sub">${L('Penggambar', 'Drawing')}: <b style="color:${d.color}">${esc(d.name)}</b></p>${feed}</div></div></div>`;
    this.ensureCanvas();
  }

  private scores() {
    return `<div class="sb-players">${this.ctx.players.map((q) => `<span class="sb-p" style="--pc:${q.color}"><i></i>${esc(q.name)} <em>${this.pts.get(q.key) ?? 0}</em></span>`).join('')}</div>`;
  }

  leave(p: KPlayer) {
    if (p === this.drawer() && this.ph.name !== 'reveal') this.ph.t = 0;
  }

  results(): Result {
    const rk = rankBy(this.ctx.players, (p) => this.pts.get(p.key) ?? 0);
    return {
      title: L(`${rk[0].x.name} juara Gambar Tebak!`, `${rk[0].x.name} wins Draw & Guess!`),
      rows: rk.map((r) => ({ p: r.x, v: L(`${this.pts.get(r.x.key) ?? 0} poin`, `${this.pts.get(r.x.key) ?? 0} pts`), place: r.place })),
    };
  }

  cover() {
    this.ctx.board.innerHTML = '';
    this.studio.cover((i) => (['phone', 'cheer', 'think', 'phone', 'wave', 'think'] as const)[i % 6], 'draw');
  }

  dispose() {
    this.ctx.board.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'gambar-tebak',
  min: 3,
  max: 12,
  cpu: false,
  social: true,
  opts: [
    { k: 'laps', label: L('Putaran', 'Laps'), vals: [[1, '1'], [2, '2']], d: 1 },
    { k: 'time', label: L('Waktu', 'Time'), vals: [[50, '50 s'], [70, '70 s'], [90, '90 s']], d: 70 },
  ],
  make: (ctx) => new Gambar(ctx),
};
export default def;
