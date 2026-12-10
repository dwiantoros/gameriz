// Jawaban Ngaco: layar menampilkan fakta nyata yang aneh dengan satu bagian kosong. Setiap pemain menulis jawaban
// palsu yang meyakinkan di HP. Lalu semua jawaban palsu dicampur dengan jawaban asli, dan tiap pemain memilih mana
// yang menurutnya benar. Pilih jawaban asli = +1000; setiap pemain yang tertipu jawabanmu = +500. Ronde terakhir
// poinnya dua kali lipat.
import type * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Phases, Studio, lev, norm } from '../studio';
import { esc, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';
import { BLUFF, tr, type Bluff } from '../words';

type Ph = 'write' | 'choose' | 'reveal';
interface Opt { t: string; by: KPlayer[]; truth: boolean }

class Ngaco implements KitGame {
  studio: Studio;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  done = false;
  private ph = new Phases<Ph>('write', 50);
  private qs: Bluff[];
  private qi = 0;
  private lies = new Map<string, string>();
  private opts: Opt[] = [];
  private picks = new Map<string, number>();
  private pts = new Map<string, number>();
  private gain = new Map<string, number>();
  private dirty = true;
  private lastSec = -1;

  constructor(private ctx: GameCtx) {
    this.studio = new Studio(ctx, ctx.players, '#7c2d12');
    this.scene = this.studio.scene;
    this.cam = this.studio.cam;
    this.qs = shuffle([...BLUFF]).slice(0, ctx.opt('rounds') || 3);
    for (const p of ctx.players) this.pts.set(p.key, 0);
    this.startQ();
  }

  private q() {
    return this.qs[this.qi];
  }
  private truth() {
    return tr(this.q().a);
  }
  private mult() {
    return this.qi === this.qs.length - 1 && this.qs.length > 1 ? 2 : 1;
  }
  private isTruth(s: string) {
    const g = norm(s), t = norm(this.truth());
    if (!g) return false;
    if (g === t || (t.length > 3 && lev(g, t) <= 1)) return true;
    return (this.q().alt ?? []).some((a) => norm(a) === g);
  }

  private startQ() {
    this.lies.clear();
    this.picks.clear();
    this.gain.clear();
    this.opts = [];
    this.ph.set('write', this.ctx.opt('time') || 50);
    this.dirty = true;
    for (const p of this.ctx.players) this.writeUi(p);
    this.ctx.audio.whoosh();
  }

  private writeUi(p: KPlayer, hint?: string) {
    const lie = this.lies.get(p.key);
    this.ctx.ui(p, {
      k: 'text',
      q: tr(this.q().q).replace('____', '______'),
      max: 40,
      ph: L('jawaban palsu yang meyakinkan', 'a convincing fake answer'),
      sent: lie,
      head: L(`Ronde ${this.qi + 1}/${this.qs.length}${this.mult() > 1 ? ' · poin ×2' : ''}`, `Round ${this.qi + 1}/${this.qs.length}${this.mult() > 1 ? ' · double points' : ''}`),
      hint: hint ?? (lie ? L('Boleh diganti sampai waktu habis', 'You can change it until time runs out') : L('Tulis jawaban PALSU untuk menipu teman', 'Write a FAKE answer to fool your friends')),
    });
  }

  private startChoose() {
    const map = new Map<string, Opt>();
    for (const p of this.ctx.players) {
      const l = this.lies.get(p.key);
      if (!l) continue;
      const k = norm(l);
      const o = map.get(k);
      if (o) o.by.push(p);
      else map.set(k, { t: l, by: [p], truth: false });
    }
    this.opts = shuffle([...map.values(), { t: this.truth(), by: [], truth: true }]);
    this.ph.set('choose', 25);
    this.dirty = true;
    for (const p of this.ctx.players) this.chooseUi(p);
    this.ctx.audio.go();
  }

  private chooseUi(p: KPlayer) {
    this.ctx.ui(p, {
      k: 'choice',
      q: tr(this.q().q).replace('____', '______'),
      opts: this.opts.map((o) => ({ t: o.t, off: o.by.includes(p) })),
      sel: this.picks.get(p.key),
      head: L('Mana yang ASLI?', 'Which one is REAL?'),
      hint: L('Jawabanmu sendiri tidak bisa dipilih', 'You cannot pick your own answer'),
    });
  }

  onPad(p: KPlayer, m: any) {
    if (this.ph.name === 'write' && m.t === 'txt') {
      const v = String(m.v || '').trim().slice(0, 40);
      if (!v) return;
      if (this.isTruth(v)) {
        this.writeUi(p, L('Wah, itu jawaban aslinya! Tulis jawaban palsu yang lain.', 'Whoa, that is the real answer! Write a different fake.'));
        this.ctx.buzz(p, [40, 40, 40]);
        return;
      }
      this.lies.set(p.key, v);
      this.writeUi(p);
      this.studio.pose(p, 'wave', 1.2);
      this.ctx.audio.pop();
      this.dirty = true;
      if (this.lies.size >= this.ctx.players.filter((x) => x.on).length) this.ph.t = Math.min(this.ph.t, 1);
    } else if (this.ph.name === 'choose' && m.t === 'pick') {
      const i = +m.i;
      const o = this.opts[i];
      if (!o || o.by.includes(p)) return;
      this.picks.set(p.key, i);
      this.chooseUi(p);
      this.ctx.audio.pop();
      this.dirty = true;
      if (this.picks.size >= this.ctx.players.filter((x) => x.on).length) this.ph.t = Math.min(this.ph.t, 1);
    }
  }

  private score() {
    const k = this.mult();
    for (const p of this.ctx.players) {
      const i = this.picks.get(p.key);
      if (i === undefined) continue;
      const o = this.opts[i];
      if (o.truth) this.add(p, 1000 * k);
      else for (const a of o.by) if (a !== p) this.add(a, 500 * k);
    }
    for (const p of this.ctx.players) {
      const g = this.gain.get(p.key) ?? 0;
      this.studio.pose(p, g > 0 ? 'cheer' : 'sad', 6);
      const i = this.picks.get(p.key);
      this.ctx.ui(p, { k: 'info', title: g ? `+${g}` : L('Belum dapat poin', 'No points this time'), big: this.truth(), text: i === undefined ? L('Kamu tidak memilih.', 'You did not pick.') : this.opts[i].truth ? L('Kamu menemukan jawaban asli!', 'You found the real answer!') : L(`Kamu tertipu jawaban ${this.opts[i].by.map((x) => x.name).join(' & ')}`, `You were fooled by ${this.opts[i].by.map((x) => x.name).join(' & ')}`), tone: g ? 'ok' : 'bad' });
    }
  }
  private add(p: KPlayer, n: number) {
    this.gain.set(p.key, (this.gain.get(p.key) ?? 0) + n);
    this.pts.set(p.key, (this.pts.get(p.key) ?? 0) + n);
  }

  update(dt: number) {
    const ctx = this.ctx;
    const r = this.ph.tick(dt);
    if (r.sec >= 0 && r.sec <= 5 && this.ph.name !== 'reveal') ctx.audio.tick(r.sec <= 3);
    if (ctx.demo) {
      if (this.ph.name === 'write' && this.ph.max - this.ph.t > 2) for (const p of ctx.players) if (!this.lies.has(p.key)) this.lies.set(p.key, ['…', 'dua', 'kodok', 'ungu', 'Belanda', 'bambu'][p.idx % 6]);
      if (this.ph.name === 'write' && this.ph.max - this.ph.t > 4) this.ph.t = 0;
      if (this.ph.name === 'choose') for (const p of ctx.players) if (!this.picks.has(p.key) && Math.random() < dt) this.picks.set(p.key, (Math.random() * this.opts.length) | 0);
      if (this.ph.name === 'choose' && this.ph.max - this.ph.t > 5) this.ph.t = 0;
    }
    if (r.over) {
      if (this.ph.name === 'write') this.startChoose();
      else if (this.ph.name === 'choose') {
        this.ph.set('reveal', 9);
        this.score();
        ctx.audio.cheer();
      } else {
        this.qi++;
        if (this.qi >= this.qs.length) {
          if (ctx.demo) {
            this.qi = 0;
            this.qs = shuffle([...BLUFF]).slice(0, this.qs.length);
          } else {
            this.done = true;
            return;
          }
        }
        this.startQ();
      }
      this.dirty = true;
    }
    this.studio.update(dt, this.ph.name === 'reveal' ? 'idle' : 'phone');
    const sec = Math.ceil(this.ph.t);
    if (this.dirty || sec !== this.lastSec) {
      this.dirty = false;
      this.lastSec = sec;
      this.render();
    }
  }

  private render() {
    const b = this.ctx.board;
    const q = tr(this.q().q);
    const kicker = `<p class="sb-kicker">${L(`Jawaban Ngaco · Ronde ${this.qi + 1}/${this.qs.length}${this.mult() > 1 ? ' · POIN ×2' : ''}`, `Fake Answers · Round ${this.qi + 1}/${this.qs.length}${this.mult() > 1 ? ' · DOUBLE POINTS' : ''}`)}</p>`;
    const time = this.ph.name !== 'reveal' ? `<span class="sb-time${this.ph.t < 6 ? ' is-low' : ''}">${Math.max(0, Math.ceil(this.ph.t))}</span>` : '';
    const qHtml = esc(q).replace('____', this.ph.name === 'reveal' ? `<u>${esc(this.truth())}</u>` : '<u>&nbsp;</u>');
    let body = '';
    if (this.ph.name === 'write') {
      body = `<p class="sb-sub">${L('Tulis jawaban PALSU di HP. Yang paling meyakinkan menipu paling banyak teman!', 'Write a FAKE answer on your phone. The most convincing one fools the most friends!')}</p>
        <div class="sb-players">${this.ctx.players.map((p) => `<span class="sb-p${this.lies.has(p.key) ? ' is-done' : ''}" style="--pc:${p.color}"><i>${this.lies.has(p.key) ? '✓' : ''}</i>${esc(p.name)}</span>`).join('')}</div>`;
    } else {
      const rev = this.ph.name === 'reveal';
      body = `<div class="sb-opts${this.opts.length > 6 ? ' sb-opts--many' : ''}">${this.opts.map((o, i) => {
        const who = this.ctx.players.filter((p) => this.picks.get(p.key) === i);
        const oc = rev ? (o.truth ? '#16a34a' : '#475569') : ['#e11d48', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#0d9488', '#9333ea', '#475569'][i % 11];
        const tag = rev ? (o.truth ? `<small>${L('JAWABAN ASLI', 'THE TRUTH')}</small>` : `<small>${L('ditulis', 'by')} ${o.by.map((x) => esc(x.name)).join(' & ')}</small>`) : '';
        return `<div class="sb-opt${rev && o.truth ? ' is-right' : ''}" style="--oc:${oc}"><b>${i + 1}</b><span>${esc(o.t)}${tag}${rev ? `<span class="sb-who">${who.map((p) => `<i style="--pc:${p.color}"></i>`).join('')}</span>` : ''}</span></div>`;
      }).join('')}</div>`;
      if (!rev) body += `<div class="sb-players">${this.ctx.players.map((p) => `<span class="sb-p${this.picks.has(p.key) ? ' is-done' : ''}" style="--pc:${p.color}"><i>${this.picks.has(p.key) ? '✓' : ''}</i>${esc(p.name)}</span>`).join('')}</div>`;
      else body += `<div class="sb-players">${rankBy(this.ctx.players, (p) => this.pts.get(p.key) ?? 0).map((r) => `<span class="sb-p" style="--pc:${r.x.color}"><i>${r.place}</i>${esc(r.x.name)} <em>${this.pts.get(r.x.key) ?? 0}${this.gain.get(r.x.key) ? ` (+${this.gain.get(r.x.key)})` : ''}</em></span>`).join('')}</div>`;
    }
    b.innerHTML = `<div class="sb"><div class="sb-row">${kicker}${time}</div><p class="sb-q">${qHtml}</p>${body}</div>`;
  }

  results(): Result {
    const rk = rankBy(this.ctx.players, (p) => this.pts.get(p.key) ?? 0);
    return {
      title: L(`${rk[0].x.name} raja ngaco!`, `${rk[0].x.name} is the master bluffer!`),
      rows: rk.map((r) => ({ p: r.x, v: L(`${this.pts.get(r.x.key) ?? 0} poin`, `${this.pts.get(r.x.key) ?? 0} pts`), place: r.place })),
      note: L('Jawaban asli = +1000 · tiap teman yang tertipu jawabanmu = +500 · ronde terakhir ×2', 'Real answer = +1000 · each friend fooled by you = +500 · last round ×2'),
    };
  }

  cover() {
    this.ctx.board.innerHTML = '';
    this.studio.cover((i) => (['wave', 'think', 'cheer', 'phone', 'sad', 'think'] as const)[i % 6], 'bluff');
  }

  dispose() {
    this.ctx.board.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'jawaban-ngaco',
  min: 3,
  max: 10,
  cpu: false,
  social: true,
  opts: [
    { k: 'rounds', label: L('Ronde', 'Rounds'), vals: [[3, '3'], [5, '5'], [7, '7']], d: 3 },
    { k: 'time', label: L('Menulis', 'Writing'), vals: [[40, '40 s'], [50, '50 s'], [70, '70 s']], d: 50 },
  ],
  make: (ctx) => new Ngaco(ctx),
};
export default def;
