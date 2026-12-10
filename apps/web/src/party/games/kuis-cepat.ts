// Kuis Cepat: kuis pilihan ganda untuk 1–16 orang di studio TV. Soal tampil di layar, pilihan berwarna muncul di HP
// (atau tombol 1–4 di keyboard). Jawaban benar dapat 500 poin + bonus kecepatan hingga 500, ditambah bonus beruntun.
// Topik campuran: pengetahuan umum, Indonesia, sains, dan game.
import type * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Phases, Studio } from '../studio';
import { esc, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';
import { QUIZ, tr, type Quiz } from '../words';

const OC = ['#e11d48', '#2563eb', '#d97706', '#16a34a'];

class Kuis implements KitGame {
  studio: Studio;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  done = false;
  private qs: Quiz[];
  private qi = 0;
  private ph = new Phases<'intro' | 'answer' | 'reveal' | 'board'>('intro', 3.5);
  private ans = new Map<string, { i: number; t: number }>();
  private pts = new Map<string, number>();
  private streak = new Map<string, number>();
  private gain = new Map<string, number>();
  private T: number;
  private dirty = true;
  private lastSec = -1;

  constructor(private ctx: GameCtx) {
    this.studio = new Studio(ctx, ctx.players, '#1e3a8a');
    this.scene = this.studio.scene;
    this.cam = this.studio.cam;
    const n = ctx.mini ? 3 : ctx.opt('n') || 10;
    this.qs = shuffle([...QUIZ]).slice(0, n);
    this.T = ctx.opt('time') || 15;
    for (const p of ctx.players) this.pts.set(p.key, 0);
    this.startQ();
  }

  private q() {
    return this.qs[this.qi];
  }

  private startQ() {
    this.ph.set('intro', 3.2);
    this.ans.clear();
    this.gain.clear();
    this.dirty = true;
    this.ctx.audio.whoosh();
    for (const p of this.ctx.players) this.ctx.ui(p, { k: 'info', title: L(`Soal ${this.qi + 1}`, `Question ${this.qi + 1}`), text: tr(this.q().q), tone: 'hot' });
  }

  private optsUi(p: KPlayer) {
    const a = this.ans.get(p.key);
    this.ctx.ui(p, {
      k: 'choice',
      q: tr(this.q().q),
      opts: this.q().a.map((x, i) => ({ t: tr(x), c: OC[i] })),
      sel: a?.i,
      head: `${L('Soal', 'Q')} ${this.qi + 1}/${this.qs.length}`,
      hint: a ? L('Jawaban terkunci', 'Answer locked') : L('Pilih cepat, makin cepat makin banyak poin', 'Answer fast for more points'),
    });
  }

  onPad(p: KPlayer, m: any) {
    if (m.t !== 'pick' || this.ph.name !== 'answer' || this.ans.has(p.key)) return;
    const i = +m.i;
    if (!(i >= 0 && i < 4)) return;
    this.ans.set(p.key, { i, t: this.ph.t });
    this.optsUi(p);
    this.studio.pose(p, 'think', 1.5);
    this.ctx.audio.pop();
    this.dirty = true;
    if (this.ans.size >= this.ctx.players.filter((x) => x.on).length) this.ph.t = Math.min(this.ph.t, 0.4);
  }

  update(dt: number) {
    const ctx = this.ctx;
    const r = this.ph.tick(dt);
    if (r.sec >= 0 && r.sec <= 5 && this.ph.name === 'answer') ctx.audio.tick(r.sec <= 3);
    if (ctx.demo && this.ph.name === 'answer') {
      for (const p of ctx.players) if (!this.ans.has(p.key) && Math.random() < dt * 0.4) {
        this.ans.set(p.key, { i: Math.random() < 0.6 ? this.q().c : (Math.random() * 4) | 0, t: this.ph.t });
        this.dirty = true;
      }
    }
    if (r.over) {
      if (this.ph.name === 'intro') {
        this.ph.set('answer', this.T);
        for (const p of ctx.players) this.optsUi(p);
        ctx.audio.go();
      } else if (this.ph.name === 'answer') {
        this.reveal();
      } else if (this.ph.name === 'reveal') {
        this.ph.set('board', 3.5);
      } else {
        this.qi++;
        if (this.qi >= this.qs.length) {
          if (ctx.demo) {
            this.qi = 0;
            this.qs = shuffle([...QUIZ]).slice(0, this.qs.length);
            this.startQ();
          } else this.done = true;
          return;
        }
        this.startQ();
      }
      this.dirty = true;
    }
    this.studio.update(dt, this.ph.name === 'answer' ? 'phone' : 'idle');
    const sec = Math.ceil(this.ph.t);
    if (this.dirty || sec !== this.lastSec) {
      this.lastSec = sec;
      this.dirty = false;
      this.render();
    }
  }

  private reveal() {
    this.ph.set('reveal', 4.2);
    const c = this.q().c;
    let any = false;
    for (const p of this.ctx.players) {
      const a = this.ans.get(p.key);
      if (a && a.i === c) {
        any = true;
        const st = (this.streak.get(p.key) ?? 0) + 1;
        this.streak.set(p.key, st);
        const g = Math.round((500 + 500 * (a.t / this.T)) / 10) * 10 + Math.min(300, (st - 1) * 100);
        this.gain.set(p.key, g);
        this.pts.set(p.key, (this.pts.get(p.key) ?? 0) + g);
        this.studio.pose(p, 'cheer', 3);
        this.ctx.buzz(p, [60, 40, 120]);
        this.ctx.ui(p, { k: 'info', title: L('Benar!', 'Correct!'), big: `+${g}`, text: st > 1 ? L(`Beruntun ${st}×`, `${st} in a row`) : undefined, tone: 'ok' });
      } else {
        this.streak.set(p.key, 0);
        this.studio.pose(p, 'sad', 3);
        this.ctx.ui(p, { k: 'info', title: a ? L('Salah', 'Wrong') : L('Waktu habis', 'Time’s up'), text: `${L('Jawaban', 'Answer')}: ${tr(this.q().a[c])}`, tone: 'bad' });
      }
    }
    any ? this.ctx.audio.good() : this.ctx.audio.bad();
  }

  private render() {
    const b = this.ctx.board;
    const q = this.q();
    if (!q) return;
    const head = `<div class="sb-row"><p class="sb-kicker">${L('Soal', 'Question')} ${this.qi + 1} / ${this.qs.length}</p>${this.ph.name === 'answer' ? `<span class="sb-time${this.ph.t < 5 ? ' is-low' : ''}">${Math.max(0, Math.ceil(this.ph.t))}</span>` : ''}</div>`;
    if (this.ph.name === 'board') {
      const rk = rankBy(this.ctx.players, (p) => this.pts.get(p.key) ?? 0).slice(0, 8);
      b.innerHTML = `<div class="sb"><p class="sb-kicker">${L('Papan skor', 'Scoreboard')}</p><div class="sb-rank">${rk
        .map((r) => `<div style="--pc:${r.x.color}"><b>${r.place}</b><span><i></i>${esc(r.x.name)}</span><em>${this.gain.get(r.x.key) ? '+' + this.gain.get(r.x.key) : ''}</em><span>${this.pts.get(r.x.key) ?? 0}</span></div>`)
        .join('')}</div></div>`;
      return;
    }
    const show = this.ph.name !== 'intro';
    const rev = this.ph.name === 'reveal';
    const opts = show ? `<div class="sb-opts">${q.a.map((a, i) => {
      const who = rev ? this.ctx.players.filter((p) => this.ans.get(p.key)?.i === i) : [];
      return `<div class="sb-opt${rev && i !== q.c ? ' is-dim' : ''}${rev && i === q.c ? ' is-right' : ''}" style="--oc:${OC[i]}"><b>${i + 1}</b><span>${esc(tr(a))}${rev ? `<span class="sb-who">${who.map((p) => `<i style="--pc:${p.color}"></i>`).join('')}</span>` : ''}</span>${rev ? `<em>${who.length}</em>` : ''}</div>`;
    }).join('')}</div>` : '';
    const answered = this.ph.name === 'answer' ? `<div class="sb-players">${this.ctx.players.map((p) => `<span class="sb-p${this.ans.has(p.key) ? ' is-done' : ''}" style="--pc:${p.color}"><i>${this.ans.has(p.key) ? '✓' : ''}</i>${esc(p.name)}</span>`).join('')}</div>` : '';
    b.innerHTML = `<div class="sb">${head}<p class="sb-q">${esc(tr(q.q))}</p>${opts}${answered}</div>`;
  }

  results(): Result {
    const rk = rankBy(this.ctx.players, (p) => this.pts.get(p.key) ?? 0);
    return {
      title: L(`${rk[0].x.name} paling jago!`, `${rk[0].x.name} knows it all!`),
      rows: rk.map((r) => ({ p: r.x, v: L(`${this.pts.get(r.x.key) ?? 0} poin`, `${this.pts.get(r.x.key) ?? 0} pts`), place: r.place })),
    };
  }

  cover() {
    this.ctx.board.innerHTML = '';
    this.studio.cover((i) => (['cheer', 'think', 'phone', 'sad', 'phone', 'cheer'] as const)[i % 6], 'quiz');
  }

  dispose() {
    this.ctx.board.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'kuis-cepat',
  min: 1,
  max: 16,
  cpu: false,
  opts: [
    { k: 'n', label: L('Soal', 'Questions'), vals: [[5, '5'], [10, '10'], [15, '15']], d: 10 },
    { k: 'time', label: L('Waktu', 'Time'), vals: [[10, '10 s'], [15, '15 s'], [20, '20 s']], d: 15 },
  ],
  make: (ctx) => new Kuis(ctx),
};
export default def;
