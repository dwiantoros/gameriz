// Arena Sumo Bakpao: pemain memakai baju tiup bulat dan saling dorong di panggung bundar yang mengapung di kolam
// renang. Jatuh ke air = tersingkir. Setelah 25 detik panggung mengecil. Beberapa ronde; poin = jumlah lawan yang
// tercebur lebih dulu darimu. Lokasi: kolam renang hotel siang hari dengan pohon kelapa dan kursi berjemur.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { chipsHtml, collide, cpuSeek, drive, frameAll, integrate, makeBodies, type Body } from '../arena';
import { palm, skyDome } from '../props';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { concrete, fabric, glow, pool, tile, wood } from '../tex';
import { rankBy, type GameCtx, type KitDef, type KitGame, type Result } from '../types';

const R0 = 5.6;
const DECK = 0.55;

export function buildPool(ctx: GameCtx, scene: THREE.Scene) {
  const st = ctx.stage;
  skyDome(scene, '#2f73c9', '#cfe6f5', '#9fc4d8');
  scene.fog = new THREE.Fog('#cfe2ee', 35, 90);
  scene.environment = st.env('#5c9ae0', '#e8f2fa', '#7aa0b0');
  st.lights(scene, { sky: '#e6f2ff', ground: '#4a7a8a', sun: '#fff3dc', sunI: 3, pos: [10, 20, 6], area: 9 });
  // air kolam: permukaan mengilap memantulkan langit
  const wt = pool();
  wt.repeat.set(3, 3);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(26, 20, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: wt, color: '#9fe3ff', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.92 }));
  water.position.y = 0;
  water.receiveShadow = true;
  scene.add(water);
  // dasar & dinding kolam (keramik biru)
  const bt = tile('#3aa6d0', 3);
  bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
  bt.repeat.set(26, 20);
  const bottom = mesh(new THREE.PlaneGeometry(26, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.4 }), false);
  bottom.position.y = -1.6;
  scene.add(bottom);
  // lantai sekitar kolam
  const deckT = concrete('#d8cfc0', 5);
  deckT.repeat.set(8, 8);
  const deckM = new THREE.MeshStandardMaterial({ map: deckT, roughness: 0.85 });
  for (const [w, d, x, z] of [[60, 20, 0, -20], [60, 20, 0, 20], [17, 20, -21.5, 0], [17, 20, 21.5, 0]] as const) {
    const m = mesh(new THREE.BoxGeometry(w, 0.3, d), deckM);
    m.position.set(x, 0.15, z);
    scene.add(m);
  }
  const edgeM = solid('#f2efe8', 0.5);
  for (const [w, d, x, z] of [[26.6, 0.3, 0, -10.15], [26.6, 0.3, 0, 10.15], [0.3, 20, -13.15, 0], [0.3, 20, 13.15, 0]] as const) {
    const m = mesh(new THREE.BoxGeometry(w, 0.34, d), edgeM);
    m.position.set(x, 0.17, z);
    scene.add(m);
  }
  // kursi berjemur dan payung
  const wm = new THREE.MeshStandardMaterial({ map: wood('#a87c52', 5, 8), roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const bed = mesh(new THREE.BoxGeometry(0.7, 0.12, 1.9), wm);
    bed.position.y = 0.45;
    g.add(bed);
    const back = mesh(new THREE.BoxGeometry(0.7, 0.1, 0.8), wm);
    back.position.set(0, 0.72, -0.75);
    back.rotation.x = -0.9;
    g.add(back);
    const pad = mesh(new THREE.BoxGeometry(0.66, 0.08, 1.8), new THREE.MeshStandardMaterial({ map: fabric(['#f4f1ea', '#1f6fb2'][i % 2], 7), roughness: 0.9 }));
    pad.position.y = 0.55;
    g.add(pad);
    g.position.set(-7 + i * 2.8, 0.3, -12.6);
    scene.add(g);
    if (i % 2 === 0) {
      const um = new THREE.Group();
      const pole = mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), solid('#e5e5e5', 0.4, 0.6));
      pole.position.y = 1.3;
      um.add(pole);
      const top = mesh(new THREE.ConeGeometry(1.5, 0.6, 12, 1, true), new THREE.MeshStandardMaterial({ map: fabric('#f59e0b', 9), side: THREE.DoubleSide, roughness: 0.85 }));
      top.position.y = 2.55;
      um.add(top);
      um.position.set(-5.6 + i * 2.8, 0.3, -12.9);
      scene.add(um);
    }
  }
  for (let i = 0; i < 7; i++) {
    const p = palm(200 + i, 1 + (i % 3) * 0.12);
    p.position.set(-15 + i * 5, 0.3, -16 - (i % 2) * 2);
    scene.add(p);
  }
  for (let i = 0; i < 4; i++) {
    const p = palm(300 + i, 1.1);
    p.position.set(i < 2 ? -16 : 16, 0.3, -4 + (i % 2) * 8);
    scene.add(p);
  }
  // gedung hotel di latar
  const hotel = mesh(new THREE.BoxGeometry(40, 14, 6), new THREE.MeshStandardMaterial({ map: concrete('#efe8dc', 61), roughness: 0.9 }));
  hotel.position.set(0, 7, -26);
  scene.add(hotel);
  const balM = new THREE.MeshPhysicalMaterial({ color: '#7fa3b8', roughness: 0.1, metalness: 0.2, clearcoat: 1 });
  for (let f = 0; f < 4; f++) for (let k = 0; k < 10; k++) {
    const w = mesh(new THREE.PlaneGeometry(2.4, 2), balM, false);
    w.position.set(-18 + k * 4, 2.5 + f * 3.2, -22.95);
    scene.add(w);
  }
  return water;
}

class Sumo implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(40);
  cam = this.fc.cam;
  done = false;
  private bs: Body[];
  private platform = new THREE.Group();
  private R = R0;
  private t = 0;
  private started = false;
  private round = 1;
  private rounds: number;
  private pts = new Map<string, number>();
  private outN = 0;
  private wait = 0;
  private fx: Burst;
  private water: THREE.Mesh;

  constructor(private ctx: GameCtx) {
    this.water = buildPool(ctx, this.scene);
    // panggung bundar: alas kayu, matras empuk merah, tepi putih
    const base = mesh(new THREE.CylinderGeometry(R0 + 0.1, R0 + 0.25, DECK, 64), new THREE.MeshStandardMaterial({ map: wood('#7c5534', 11, 10), roughness: 0.7 }));
    base.position.y = DECK / 2 - 0.15;
    this.platform.add(base);
    const mat = mesh(new THREE.CylinderGeometry(R0, R0, 0.12, 64), new THREE.MeshStandardMaterial({ map: fabric('#c0392b', 12), roughness: 0.75 }));
    mat.position.y = DECK - 0.1;
    this.platform.add(mat);
    const ring = mesh(new THREE.TorusGeometry(R0 - 0.06, 0.07, 8, 96).rotateX(Math.PI / 2), solid('#f5f1e8', 0.5));
    ring.position.y = DECK - 0.03;
    this.platform.add(ring);
    const inner = mesh(new THREE.RingGeometry(1.2, 1.3, 64).rotateX(-Math.PI / 2), solid('#f5f1e8', 0.6), false);
    inner.position.y = DECK - 0.035;
    this.platform.add(inner);
    // pelampung di sekeliling
    const buoyM = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = mesh(new THREE.SphereGeometry(0.28, 16, 12), buoyM);
      b.position.set(Math.cos(a) * (R0 + 0.35), 0.05, Math.sin(a) * (R0 + 0.35));
      this.platform.add(b);
    }
    this.scene.add(this.platform);
    this.bs = makeBodies(ctx, this.scene, { suit: true, r: 0.62, ring: 3.4 });
    for (const b of this.bs) b.man.root.scale.setScalar(1);
    this.fx = new Burst(this.scene);
    this.rounds = ctx.mini ? 1 : ctx.opt('rounds') || 3;
    for (const b of this.bs) this.pts.set(b.p.key, 0);
    this.fc.set(new THREE.Vector3(0, 11, 12.5), new THREE.Vector3(0, 0.5, 0));
    this.startRound();
  }

  private startRound() {
    this.R = R0;
    this.platform.scale.set(1, 1, 1);
    this.outN = 0;
    this.t = 0;
    const n = this.bs.length;
    this.bs.forEach((b, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 2;
      b.x = Math.cos(a) * 3.4;
      b.z = Math.sin(a) * 3.4;
      b.y = DECK - 0.1;
      b.vx = b.vz = b.vy = 0;
      b.face = Math.atan2(-b.x, -b.z);
      b.alive = true;
      b.d.outAt = 0;
      b.man.pose = 'idle';
      b.man.setTag(b.p.name, b.p.color);
      b.man.root.rotation.set(0, b.face, 0);
      this.ctx.ui(b.p, { k: 'stick', b: 'DORONG', head: this.rounds > 1 ? L(`Ronde ${this.round}/${this.rounds}`, `Round ${this.round}/${this.rounds}`) : undefined, hint: L('Dorong lawan keluar panggung!', 'Push rivals off the stage!') });
    });
    this.started = false;
    this.ctx.countdown(() => (this.started = true));
  }

  private alive() {
    return this.bs.filter((b) => b.alive);
  }

  update(dt: number) {
    const ctx = this.ctx;
    if (this.started) this.t += dt;
    // panggung mengecil setelah 25 detik
    if (this.started && this.t > 25 && this.R > 3.2) {
      this.R = Math.max(3.2, this.R - dt * 0.12);
      const k = this.R / R0;
      this.platform.scale.set(k, 1, k);
      if (Math.abs(this.R - 3.2) < 0.01 || (this.t > 25 && this.t - dt <= 25)) ctx.flash(L('Panggung mengecil!', 'The stage is shrinking!'), 'hot');
    }
    for (const b of this.bs) {
      if (!b.alive) {
        // jatuh ke air
        b.vy -= 18 * dt;
        b.y = Math.max(-1.1, b.y + b.vy * dt);
        b.x += b.vx * dt * 0.6;
        b.z += b.vz * dt * 0.6;
        b.man.root.position.set(b.x, b.y, b.z);
        if (b.y < -0.2 && !b.d.splashed) {
          b.d.splashed = true;
          ctx.audio.splash();
          this.fx.emit(new THREE.Vector3(b.x, 0.1, b.z), { n: 30, tex: glow('rgba(255,255,255,0.95)', 'rgba(200,240,255,0.4)'), color: '#e8f8ff', speed: 3.2, up: 1.6, size: 0.45, life: 0.9, g: 9 });
        }
        b.man.pose = 'fall';
        b.man.update(dt);
        continue;
      }
      let inp = ctx.input(b.p);
      if (b.p.cpu || ctx.demo) inp = this.cpu(b);
      if (!this.started) inp = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
      if (drive(b, inp, dt, { speed: 3.4, accel: 15, friction: 2.6, dash: 7.5, dashCd: 1.3 })) ctx.audio.whoosh();
    }
    collide(this.bs, (a, b, f) => {
      if (f > 2) {
        ctx.audio.thud(Math.min(1, f / 8));
        if (!a.p.cpu) ctx.buzz(a.p, 30);
        if (!b.p.cpu) ctx.buzz(b.p, 30);
      }
    }, 1.5);
    for (const b of this.bs) {
      if (!b.alive) continue;
      integrate(b, dt);
      b.y = DECK - 0.1;
      b.man.root.position.y = b.y;
      if (Math.hypot(b.x, b.z) > this.R + 0.1) {
        b.alive = false;
        b.vy = 3;
        b.d.splashed = false;
        b.d.outAt = ++this.outN;
        b.man.setTag(null);
        ctx.buzz(b.p, [200, 60, 200]);
        ctx.ui(b.p, { k: 'info', title: L('BYUR! Kamu tercebur', 'SPLASH! You fell in'), text: L('Tunggu ronde berikutnya.', 'Wait for the next round.'), tone: 'bad' });
        ctx.flash(L(`${b.p.name.replace(/[<>&]/g, '')} tercebur!`, `${b.p.name.replace(/[<>&]/g, '')} fell in!`), 'bad', 1200);
        for (const o of this.alive()) this.pts.set(o.p.key, (this.pts.get(o.p.key) ?? 0) + 1);
      }
      b.man.pose = b.dashT > 0 ? 'push' : 'idle';
      b.man.update(dt);
    }
    // ronde selesai
    if (this.started && this.wait <= 0 && this.alive().length <= 1) {
      this.wait = 2.6;
      const w = this.alive()[0];
      if (w) {
        w.man.pose = 'cheer';
        ctx.flash(L(`${w.p.name.replace(/[<>&]/g, '')} menang ronde ${this.round}!`, `${w.p.name.replace(/[<>&]/g, '')} wins round ${this.round}!`), 'good', 2200);
        ctx.audio.cheer();
      }
    }
    if (this.wait > 0) {
      this.wait -= dt;
      const w = this.alive()[0];
      if (w) w.man.pose = 'cheer';
      if (this.wait <= 0) {
        if (ctx.demo) this.startRound();
        else if (this.round >= this.rounds) this.done = true;
        else {
          this.round++;
          this.startRound();
        }
      }
    }
    this.fx.update(dt);
    (this.water.material as THREE.MeshPhysicalMaterial).map!.offset.set(Math.sin(this.t * 0.2) * 0.02, this.t * 0.01);
    const f = frameAll(this.bs, 4.5);
    this.fc.update(dt, new THREE.Vector3(f.look.x * 0.5, f.dist * 0.85 + 3, f.look.z * 0.5 + f.dist * 0.95), new THREE.Vector3(f.look.x * 0.5, 0.6, f.look.z * 0.5), 2);
    if (!ctx.demo) {
      ctx.hud.innerHTML = chipsHtml(this.bs.map((b) => ({ color: b.p.color, name: b.p.name, v: String(this.pts.get(b.p.key) ?? 0), out: !b.alive })))
        + (this.rounds > 1 ? `<div class="ph-bottom">${L(`Ronde ${this.round} dari ${this.rounds}`, `Round ${this.round} of ${this.rounds}`)}</div>` : '');
    }
  }

  private cpu(b: Body) {
    const rr = Math.hypot(b.x, b.z);
    if (rr > this.R - 1.3) return cpuSeek(b, 0, 0, false, 0.2);
    let best: Body | null = null, bd = 1e9;
    for (const o of this.alive()) if (o !== b) {
      // incar lawan yang paling dekat ke tepi
      const d = Math.hypot(o.x - b.x, o.z - b.z) - Math.hypot(o.x, o.z) * 0.6;
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) return cpuSeek(b, 0, 0);
    // dorong dari arah tengah ke luar: dekati titik di belakang lawan (sisi tengah)
    const ol = Math.hypot(best.x, best.z) || 1;
    const tx = best.x - (best.x / ol) * 0.4, tz = best.z - (best.z / ol) * 0.4;
    const inp = cpuSeek(b, tx, tz, false, 0.15);
    if (Math.hypot(best.x - b.x, best.z - b.z) < 1.9 && b.dashCd <= 0 && Math.random() < 0.05) inp.bP = true;
    return inp;
  }

  results(): Result {
    const ranked = rankBy(this.bs, (b) => (this.pts.get(b.p.key) ?? 0) * 10 + (b.alive ? 5 : 0));
    return {
      title: L(`${ranked[0].x.p.name} juara sumo!`, `${ranked[0].x.p.name} is the sumo champion!`),
      rows: ranked.map((r) => ({ p: r.x.p, v: L(`${this.pts.get(r.x.p.key) ?? 0} poin`, `${this.pts.get(r.x.p.key) ?? 0} pts`), place: r.place })),
      note: L('Poin = jumlah lawan yang tercebur lebih dulu darimu di setiap ronde.', 'Points = rivals who fell in before you, each round.'),
    };
  }

  cover() {
    this.started = true;
    const [a, b, ...rest] = this.bs;
    a.x = -0.55; a.z = 0.6; a.face = 1.2;
    b.x = 0.55; b.z = 0.35; b.face = -1.9;
    a.man.pose = 'push';
    b.man.pose = 'push';
    a.man.speed = b.man.speed = 0.8;
    rest.forEach((o, i) => {
      const ang = -2.2 + i * 1.3;
      o.x = Math.cos(ang) * 3.3;
      o.z = Math.sin(ang) * 2.6 - 0.8;
      o.face = Math.atan2(-o.x, -o.z);
      o.man.pose = i === 1 ? 'cheer' : 'idle';
    });
    // satu pemain sedang tercebur di depan
    const faller = rest[rest.length - 1];
    if (faller) {
      faller.x = 2.6; faller.z = 5.7; faller.y = 0.25;
      faller.man.pose = 'fall';
      faller.face = 2.6;
      this.fx.emit(new THREE.Vector3(2.6, 0.15, 5.9), { n: 40, tex: glow('rgba(255,255,255,0.95)', 'rgba(200,240,255,0.4)'), color: '#e8f8ff', speed: 2.6, up: 1.4, size: 0.5, life: 3, g: 0.5 });
    }
    for (const o of this.bs) {
      o.man.root.position.set(o.x, o === faller ? o.y : DECK - 0.1, o.z);
      o.man.root.rotation.y = o.face;
      o.man.setTag(null);
      o.man.snap();
    }
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 40;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(1.3, 1.5, 4.4), new THREE.Vector3(0.05, 1.05, 0.45));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'sumo-bakpao',
  min: 2,
  max: 8,
  cpu: true,
  countdown: true,
  kicker: '',
  help: '',
  opts: [{ k: 'rounds', label: L('Ronde', 'Rounds'), vals: [[1, '1'], [3, '3'], [5, '5']], d: 3 }],
  make: (ctx) => new Sumo(ctx),
};
export default def;
