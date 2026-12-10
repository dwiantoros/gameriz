// Lomba 17-an: tiga lomba khas Agustusan di lapangan kampung berhias umbul-umbul merah putih.
//  1. Balap karung: ketuk LOMPAT tepat saat mendarat; ketuk saat masih melayang = tersandung.
//  2. Makan kerupuk: kerupuk tergantung dan berayun; GIGIT saat kerupuk tepat di depan mulut.
//  3. Kelereng sendok: tahan JALAN untuk maju, miringkan stik kiri/kanan agar kelereng tidak jatuh.
// Tiap lomba memberi poin menurut urutan finis; poin terbanyak menjadi juara umum.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Person, outfitFor } from '../person';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { banner, blob, cached, cnv, fabric, rng, toTex } from '../tex';
import { chipsHtml } from '../arena';
import { clamp, rand, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';
import { buildVillageField } from './tarik-tambang';

type Ev = 'karung' | 'kerupuk' | 'kelereng';
const EV_NAME: Record<Ev, string> = {
  karung: L('Balap Karung', 'Sack Race'),
  kerupuk: L('Makan Kerupuk', 'Cracker Eating'),
  kelereng: L('Kelereng Sendok', 'Marble & Spoon'),
};
const START = -8, FINISH = 8;
const BITES = 10;

interface Racer {
  p: KPlayer;
  man: Person;
  lane: number;
  x: number;
  /** karung: sisa waktu melayang; kerupuk: jeda gigit; kelereng: hukuman jatuh */
  air: number;
  stumble: number;
  /** kerupuk: gigitan tersisa; kelereng: posisi kelereng -1..1 */
  m: number;
  mv: number;
  fin: number;
  cpuT: number;
  pts: number;
  warnT: number;
  sack: THREE.Mesh;
  spoon: THREE.Group;
  marble: THREE.Mesh;
  krupuk: THREE.Mesh;
  phase: number;
}

function krupukTex() {
  return cached('krupuk', () => {
    const [c, g] = cnv(256, 256);
    const r = rng(17);
    const gr = g.createRadialGradient(128, 128, 20, 128, 128, 126);
    gr.addColorStop(0, '#f6e7c0');
    gr.addColorStop(0.8, '#efd9a2');
    gr.addColorStop(1, '#d9b46a');
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2, rr = 118 + r() * 8;
      g[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr);
    }
    g.fill();
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = r() * 112;
      g.fillStyle = r() < 0.5 ? 'rgba(255,250,230,0.55)' : 'rgba(170,120,50,0.25)';
      g.beginPath();
      g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 6, 0, Math.PI * 2);
      g.fill();
    }
    // motif bunga merah muda khas kerupuk putih
    g.strokeStyle = 'rgba(214,92,120,0.55)';
    g.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      g.beginPath();
      g.ellipse(128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34, 26, 12, a, 0, Math.PI * 2);
      g.stroke();
    }
    const t = toTex(c, false);
    return t;
  });
}

function finishGate(text: string) {
  const g = new THREE.Group();
  const pm = solid('#c9a965', 0.7);
  for (const z of [-1, 1]) {
    const p = mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), pm);
    p.position.set(0, 1.6, z);
    p.name = 'pole';
    g.add(p);
  }
  const b = mesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshStandardMaterial({ map: banner(text, '#c81e1e', '#ffffff'), side: THREE.DoubleSide, roughness: 0.8 }));
  b.position.y = 2.9;
  b.rotation.y = Math.PI / 2;
  b.name = 'banner';
  g.add(b);
  return g;
}

class Lomba implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(40);
  cam = this.fc.cam;
  done = false;
  private rs: Racer[] = [];
  private events: Ev[];
  private ei = -1;
  private ev: Ev = 'karung';
  private t = 0;
  private running = false;
  private wait = 0;
  private finCount = 0;
  private limit = 45;
  private fx: Burst;
  private race = new THREE.Group();
  private rope = new THREE.Group();
  private level: number;

  constructor(private ctx: GameCtx) {
    buildVillageField(ctx, this.scene);
    this.fx = new Burst(this.scene);
    const n = ctx.players.length;
    const laneW = n > 8 ? 1.05 : 1.35;
    const sackMat = new THREE.MeshStandardMaterial({ map: fabric('#a88452', 21, true), roughness: 0.95, side: THREE.DoubleSide });
    const marbleMat = new THREE.MeshPhysicalMaterial({ color: '#3aa0ff', roughness: 0.05, transmission: 0.4, thickness: 0.02, clearcoat: 1 });
    const kMat = new THREE.MeshStandardMaterial({ map: krupukTex(), roughness: 0.75, side: THREE.DoubleSide, transparent: true, alphaTest: 0.05 });
    ctx.players.forEach((p, i) => {
      const man = new Person(outfitFor(p.color, p.idx * 3 + 1), p.idx * 5 + (p.cpu ? 11 : 2), ctx.stage.quality.shadows);
      man.setTag(p.name, p.color);
      this.scene.add(man.root);
      const sack = mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.9, 16, 3, true), sackMat);
      sack.position.y = 0.45;
      man.tilt.add(sack);
      const spoon = new THREE.Group();
      const bowl = mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), solid('#d4d7db', 0.18, 1));
      bowl.scale.set(0.035, 0.016, 0.05);
      bowl.position.set(0, 0.016, 0.2);
      bowl.rotation.x = Math.PI;
      const handle = mesh(new THREE.BoxGeometry(0.012, 0.006, 0.2), solid('#d4d7db', 0.18, 1));
      handle.position.set(0, 0, 0.08);
      spoon.add(bowl, handle);
      const marble = mesh(new THREE.SphereGeometry(0.016, 14, 10), marbleMat);
      marble.position.set(0, 0.012, 0.2);
      spoon.add(marble);
      man.hold(spoon, 'right');
      const krupuk = mesh(new THREE.CircleGeometry(0.13, 32), kMat);
      this.rope.add(krupuk);
      this.rs.push({ p, man, lane: (i - (n - 1) / 2) * laneW, x: START, air: 0, stumble: 0, m: 0, mv: 0, fin: 0, cpuT: 0, pts: 0, warnT: 0, sack, spoon, marble, krupuk, phase: Math.random() * 6 });
    });
    // lintasan: garis start, garis kapur jalur, gerbang finis
    const span = n * laneW + 1;
    for (const x of [START, FINISH]) {
      const ln = mesh(new THREE.PlaneGeometry(0.14, span).rotateX(-Math.PI / 2), solid('#f5f5f0', 0.9), false);
      ln.position.set(x, 0.02, 0);
      this.race.add(ln);
    }
    for (let i = 0; i <= n; i++) {
      const ln = mesh(new THREE.PlaneGeometry(FINISH - START, 0.05).rotateX(-Math.PI / 2), solid('#eeeeea', 0.9), false);
      ln.position.set(0, 0.018, (i - n / 2) * laneW);
      this.race.add(ln);
    }
    const gate = finishGate('FINISH');
    gate.position.x = FINISH;
    gate.scale.z = span / 2;
    const bn = gate.getObjectByName('banner')!;
    bn.scale.set(span, 1, 1);
    for (const c of gate.children) if (c.name === 'pole') c.scale.z = 2 / span;
    this.race.add(gate);
    this.scene.add(this.race);
    // tiang & tali kerupuk
    const ropeLen = n * 1.1 + 1.6;
    for (const sx of [-1, 1]) {
      const post = mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 8), solid('#c9a965', 0.7));
      post.position.set((sx * ropeLen) / 2, 1.2, 0);
      this.rope.add(post);
    }
    const line = mesh(new THREE.CylinderGeometry(0.012, 0.012, ropeLen, 6).rotateZ(Math.PI / 2), solid('#e8dcc0', 0.9));
    line.position.y = 2.3;
    this.rope.add(line);
    this.scene.add(this.rope);

    this.level = ctx.opt('cpu') ?? 1;
    const pickEv = ctx.opt('ev');
    const all: Ev[] = ['karung', 'kerupuk', 'kelereng'];
    this.events = ctx.mini || ctx.demo ? shuffle([...all]).slice(0, ctx.mini ? 1 : 3) : pickEv ? [all[pickEv - 1]] : all;
    this.next();
  }

  private next() {
    this.ei++;
    if (this.ei >= this.events.length) {
      if (this.ctx.demo) {
        this.ei = 0;
        this.events = shuffle(this.events);
      } else {
        this.done = true;
        return;
      }
    }
    this.ev = this.events[this.ei];
    const ev = this.ev;
    this.running = false;
    this.wait = 0;
    this.finCount = 0;
    this.t = 0;
    this.limit = ev === 'karung' ? 45 : ev === 'kerupuk' ? 40 : 60;
    const n = this.rs.length;
    this.race.visible = ev !== 'kerupuk';
    this.rope.visible = ev === 'kerupuk';
    this.rs.forEach((r, i) => {
      r.x = START;
      r.air = r.stumble = r.mv = r.fin = 0;
      r.m = ev === 'kerupuk' ? BITES : 0;
      r.cpuT = rand(0.2, 0.6);
      r.sack.visible = ev === 'karung';
      r.spoon.visible = ev === 'kelereng';
      r.marble.visible = true;
      r.man.pose = ev === 'karung' ? 'hop' : ev === 'kerupuk' ? 'bite' : 'balance';
      r.man.speed = 0;
      if (ev === 'kerupuk') {
        const x = (i - (n - 1) / 2) * 1.1;
        r.man.root.position.set(x, 0, 0.32);
        r.man.root.rotation.y = 0;
        r.krupuk.position.set(x, 1.62, 0.42);
        r.krupuk.scale.setScalar(1);
        r.krupuk.visible = true;
      } else {
        r.man.root.position.set(START, 0, r.lane);
        r.man.root.rotation.y = Math.PI / 2;
      }
      r.man.snap();
      const head = L(`Lomba ${this.ei + 1}/${this.events.length}: ${EV_NAME[ev]}`, `Event ${this.ei + 1}/${this.events.length}: ${EV_NAME[ev]}`);
      if (ev === 'karung') this.ctx.ui(r.p, { k: 'tap', btn: [L('LOMPAT', 'HOP')], head, hint: L('Ketuk saat kaki menapak tanah. Terlalu cepat = tersandung!', 'Tap when your feet touch the ground. Too early = stumble!') });
      else if (ev === 'kerupuk') this.ctx.ui(r.p, { k: 'tap', btn: [L('GIGIT', 'BITE')], head, hint: L('Lihat layar: gigit saat kerupuk tepat di depan mulut.', 'Watch the screen: bite when the cracker is right at your mouth.') });
      else this.ctx.ui(r.p, { k: 'stick', a: L('JALAN', 'WALK'), head, hint: L('Tahan JALAN untuk maju. Miringkan stik melawan arah kelereng.', 'Hold WALK to move. Tilt the stick against the marble.') });
    });
    const go = () => {
      this.running = true;
      this.ctx.audio.whistle();
    };
    if (this.ctx.demo) go();
    else {
      this.ctx.flash(EV_NAME[ev], 'good', 2000);
      setTimeout(() => !this.done && this.ctx.countdown(go), 1200);
    }
  }

  onPad(p: KPlayer, m: any) {
    if (m.t !== 'tp' || !this.running) return;
    const r = this.rs.find((x) => x.p === p);
    if (r && !r.fin) this.tap(r);
  }

  private tap(r: Racer) {
    if (this.ev === 'karung') {
      if (r.stumble > 0) return;
      if (r.air > 0.13) {
        // terlalu cepat: tersandung
        r.stumble = 1.1;
        r.man.pose = 'fall';
        this.ctx.audio.thud(0.6);
        this.ctx.buzz(r.p, 180);
        return;
      }
      r.air = r.air > 0 ? r.air + 0.46 : 0.46;
      this.ctx.audio.bounce();
    } else if (this.ev === 'kerupuk') {
      if (r.air > 0) return;
      const s = this.swing(r);
      if (Math.abs(s) < 0.32) {
        r.m--;
        r.air = 0.22;
        this.ctx.audio.crunch();
        this.fx.emit(r.krupuk.position, { n: 6, tex: blob(), color: '#f1dfb0', speed: 0.8, up: 0.5, size: 0.04, life: 0.8, g: 9 });
        if (r.m <= 0) this.finish(r);
      } else {
        r.air = 0.55;
        this.ctx.buzz(r.p, 60);
      }
    }
  }

  /** Ayunan kerupuk -1..1 (0 = tepat di depan mulut). Makin sedikit sisanya, makin liar ayunannya. */
  private swing(r: Racer) {
    const k = 1 + (BITES - r.m) * 0.06;
    return Math.sin(this.t * 2.6 * k + r.phase) * 0.9 + Math.sin(this.t * 4.1 + r.phase * 2) * 0.15;
  }

  private finish(r: Racer) {
    this.finCount++;
    r.fin = this.finCount;
    r.man.pose = 'cheer';
    this.ctx.audio.good();
    this.ctx.buzz(r.p, [40, 30, 120]);
    if (r.fin === 1) this.ctx.flash(L(`${r.p.name} juara 1!`, `${r.p.name} wins!`), 'good', 1600);
    if (this.ev === 'kerupuk') r.krupuk.visible = false;
  }

  private endEvent() {
    this.running = false;
    const n = this.rs.length;
    const score = (r: Racer) => (r.fin ? 1000 - r.fin : this.ev === 'kerupuk' ? BITES - r.m : r.x);
    const ranked = rankBy(this.rs, score);
    for (const { x, place } of ranked) {
      x.pts += Math.max(1, n + 1 - place);
      if (!x.fin) x.man.pose = 'sad';
    }
    this.ctx.audio.whistle();
    this.ctx.audio.cheer();
    this.wait = 3.5;
  }

  update(dt: number) {
    const ctx = this.ctx;
    this.t += dt;
    if (this.running) {
      let active = 0;
      for (const r of this.rs) {
        if (r.fin) continue;
        active++;
        if (r.p.cpu || ctx.demo) this.cpu(r, dt);
        if (this.ev === 'karung') this.stepKarung(r, dt);
        else if (this.ev === 'kerupuk') r.air = Math.max(0, r.air - dt);
        else this.stepKelereng(r, dt);
      }
      if (!active || this.t > this.limit + (ctx.demo ? 0 : 0)) this.endEvent();
    } else if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
    }
    for (const r of this.rs) {
      if (this.ev === 'kerupuk') {
        const s = this.swing(r);
        const base = r.man.root.position.x;
        r.krupuk.position.x = base + s * 0.28;
        r.krupuk.position.y = 1.62 + (1 - Math.cos(s * 0.9)) * 0.12;
        r.krupuk.rotation.z = s * 0.5;
        const left = Math.max(0, r.m) / BITES;
        r.krupuk.scale.setScalar(0.35 + 0.65 * Math.sqrt(left));
      } else {
        r.man.root.position.x = r.x;
        if (this.ev === 'karung') {
          const h = r.air > 0 ? Math.sin(Math.min(1, (0.46 - (r.air % 0.46)) / 0.46) * Math.PI) * 0.3 : 0;
          r.man.root.position.y = h;
          r.man.speed = r.air > 0 ? 0.8 : 0;
          if (r.stumble <= 0 && !r.fin && r.man.pose === 'fall') r.man.pose = 'hop';
        } else r.man.root.position.y = 0;
        if (this.ev === 'kelereng') {
          r.marble.position.x = clamp(r.m, -1, 1) * 0.022;
          r.spoon.rotation.z = -r.mv * 0.08;
        }
      }
      r.man.update(dt);
    }
    this.fx.update(dt);
    this.camera(dt);
    if (!ctx.demo) this.hud();
  }

  private stepKarung(r: Racer, dt: number) {
    if (r.stumble > 0) {
      r.stumble -= dt;
      r.air = 0;
      return;
    }
    if (r.air > 0) {
      const step = Math.min(dt, r.air);
      r.air -= step;
      r.x += (step / 0.46) * 0.95;
    }
    if (r.x >= FINISH) {
      r.x = FINISH;
      this.finish(r);
    }
  }

  private stepKelereng(r: Racer, dt: number) {
    if (r.stumble > 0) {
      r.stumble -= dt;
      if (r.stumble <= 0) {
        r.m = r.mv = 0;
        r.marble.visible = true;
        r.man.pose = 'balance';
      }
      return;
    }
    const inp = r.p.cpu || this.ctx.demo ? { x: r.cpuT, a: r.air > 0 } : (() => { const i = this.ctx.input(r.p); return { x: i.x, a: i.a }; })();
    const sp = inp.a ? 1.6 : 0;
    r.man.speed = inp.a ? 0.45 : 0;
    r.x += sp * dt;
    // kelereng: tidak stabil (cenderung menggelinding keluar), diguncang langkah, dikoreksi kemiringan stik
    const noise = (Math.sin(this.t * 7.3 + r.phase * 3) + Math.sin(this.t * 12.1 + r.phase)) * (inp.a ? 1.3 : 0.25);
    r.mv += (r.m * 2.2 + noise + inp.x * 3.2) * dt;
    r.mv *= Math.exp(-dt * 1.6);
    r.m += r.mv * dt;
    if (Math.abs(r.m) > 0.7 && !r.p.cpu) {
      r.warnT -= dt;
      if (r.warnT <= 0) {
        this.ctx.buzz(r.p, 30);
        r.warnT = 0.4;
      }
    }
    if (Math.abs(r.m) > 1) {
      r.stumble = 1.6;
      r.marble.visible = false;
      r.man.pose = 'sad';
      r.x = Math.max(START, r.x - 1.5);
      this.ctx.audio.ping();
      this.ctx.buzz(r.p, 220);
      this.fx.emit(r.man.root.position.clone().setY(0.9), { n: 1, tex: blob(), color: '#3aa0ff', speed: 0.4, up: 1, size: 0.05, life: 0.7, g: 9 });
    }
    if (r.x >= FINISH) {
      r.x = FINISH;
      this.finish(r);
    }
  }

  private cpu(r: Racer, dt: number) {
    const lv = this.ctx.demo ? 1 : this.level;
    if (this.ev === 'karung') {
      if (r.stumble > 0 || r.air > 0.02) return;
      r.cpuT -= dt;
      if (r.cpuT <= 0) {
        r.cpuT = rand(0.03, [0.32, 0.18, 0.08][lv] ?? 0.18);
        if (Math.random() < [0.1, 0.05, 0.02][lv]) r.air = 0.3; // sengaja ceroboh sesekali
        this.tap(r);
      }
    } else if (this.ev === 'kerupuk') {
      r.cpuT -= dt;
      if (r.cpuT <= 0 && r.air <= 0) {
        r.cpuT = rand(0.05, 0.25);
        const ok = Math.abs(this.swing(r)) < 0.32;
        if (ok ? Math.random() < [0.45, 0.7, 0.9][lv] : Math.random() < [0.15, 0.06, 0.02][lv]) this.tap(r);
      }
    } else {
      // kelereng: r.cpuT = kemiringan stik, r.air = sedang jalan
      const err = [0.5, 0.3, 0.15][lv] ?? 0.3;
      r.cpuT = clamp(-r.m * 1.3 - r.mv * 0.5 + (Math.random() - 0.5) * err, -1, 1);
      r.air = Math.abs(r.m) < [0.35, 0.5, 0.6][lv] ? 1 : 0;
    }
  }

  private camera(dt: number) {
    if (this.ev === 'kerupuk') {
      const n = this.rs.length;
      const w = n * 1.1;
      this.fc.update(dt, new THREE.Vector3(0, 1.9, 2.2 + w * 0.8), new THREE.Vector3(0, 1.35, 0), 3);
      return;
    }
    let lead = START;
    let sum = 0;
    for (const r of this.rs) {
      lead = Math.max(lead, r.x);
      sum += r.x;
    }
    const cx = clamp((sum / this.rs.length) * 0.5 + lead * 0.5, START + 3, FINISH - 2);
    const span = this.rs.length * 1.35;
    this.fc.update(dt, new THREE.Vector3(cx - 1.5, 3.2 + span * 0.15, span / 2 + 5.5), new THREE.Vector3(cx + 0.5, 0.8, 0), 2.5);
  }

  private hud() {
    const items = [...this.rs].sort((a, b) => b.pts - a.pts).map((r) => ({
      color: r.p.color,
      name: r.p.name,
      v: `${r.pts} ${L('poin', 'pts')}${r.fin ? ` · #${r.fin}` : this.ev === 'kerupuk' && this.running ? ` · ${BITES - r.m}/${BITES}` : ''}`,
      hot: r.fin === 1,
    }));
    const left = Math.max(0, Math.ceil(this.limit - this.t));
    this.ctx.hud.innerHTML = `<div class="ph-top"><span class="ph-timer">${EV_NAME[this.ev]} ${this.ei + 1}/${this.events.length}</span>${this.running ? `<span class="ph-timer${left < 10 ? ' is-low' : ''}">${left}</span>` : ''}</div><div class="ph-bottom">${chipsHtml(items)}</div>`;
  }

  results(): Result {
    const ranked = rankBy(this.rs, (r) => r.pts);
    return {
      title: L(`Juara umum: ${ranked[0].x.p.name}!`, `Overall champion: ${ranked[0].x.p.name}!`),
      rows: ranked.map(({ x, place }) => ({ p: x.p, v: `${x.pts} ${L('poin', 'pts')}`, place })),
      note: this.events.map((e) => EV_NAME[e]).join(' · '),
    };
  }

  cover() {
    this.ev = 'karung';
    this.running = false;
    this.wait = 99;
    this.race.visible = true;
    this.rope.visible = false;
    this.rs.forEach((r, i) => {
      r.sack.visible = true;
      r.spoon.visible = false;
      r.x = -2.4 + [1.3, 0.2, 0.8, -0.4, 0.5, -0.9][i % 6];
      r.man.pose = 'hop';
      r.man.speed = 0.8;
      r.man.root.position.set(r.x, [0.22, 0.05, 0.28, 0.12, 0.18, 0][i % 6], r.lane);
      r.man.root.rotation.y = Math.PI / 2;
      r.man.setTag(null);
      for (let k = 0; k < 20; k++) r.man.update(0.02 + i * 0.013);
    });
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 38;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(1.8, 1.6, 4.6), new THREE.Vector3(-1.8, 0.95, -0.6));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'lomba-17an',
  min: 2,
  max: 12,
  cpu: true,
  opts: [
    { k: 'ev', label: L('Lomba', 'Events'), vals: [[0, L('Ketiganya', 'All three')], [1, L('Balap Karung', 'Sack Race')], [2, L('Makan Kerupuk', 'Cracker')], [3, L('Kelereng', 'Marble')]], d: 0 },
    { k: 'cpu', label: L('Level CPU', 'CPU level'), vals: [[0, L('Santai', 'Easy')], [1, 'Normal'], [2, L('Jago', 'Pro')]], d: 1 },
  ],
  make: (ctx) => new Lomba(ctx),
};
export default def;
