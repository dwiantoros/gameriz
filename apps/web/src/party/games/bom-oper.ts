// Bom Oper: satu bom bersumbu berpindah tangan setiap kali pemegangnya menyentuh pemain lain. Waktu ledakannya
// rahasia (sumbu makin memercik menjelang meledak). Pemegang bom saat meledak tersingkir; yang terakhir bertahan menang.
// Lokasi: pelataran paving di kampung dengan pagar bata rendah, pot tanaman, dan lampu jalan saat senja.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { chipsHtml, collide, cpuSeek, drive, frameAll, integrate, makeBodies, type Body } from '../arena';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { house, lampPost, skyDome, tree } from '../props';
import { brick, concrete, glow, paving, smoke } from '../tex';
import { rand, type GameCtx, type KitDef, type KitGame, type Result } from '../types';

const R = 7.2;

export function buildCourtyard(ctx: GameCtx, scene: THREE.Scene, radius = R) {
  const st = ctx.stage;
  skyDome(scene, '#3f7fd0', '#cfe0ef', '#b9ab95');
  scene.fog = new THREE.Fog('#c9d6df', 30, 80);
  scene.environment = st.env('#7aa6d8', '#f3c693', '#5b4a3a');
  st.lights(scene, { sky: '#ffe2c0', ground: '#6b5a48', sun: '#ffd9a8', sunI: 2.6, pos: [-14, 16, 8], area: radius + 4 });
  const ground = paving('#9a9389');
  ground.repeat.set(10, 10);
  const floor = mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.92 }), false, true);
  scene.add(floor);
  // pagar bata rendah melingkar dengan tutup beton
  const bm = new THREE.MeshStandardMaterial({ map: brick(), roughness: 0.9 });
  (bm.map as THREE.Texture).repeat.set(14, 1);
  const wall = mesh(new THREE.CylinderGeometry(radius + 0.35, radius + 0.35, 0.55, 72, 1, true), bm);
  wall.position.y = 0.27;
  (wall.material as THREE.Material).side = THREE.DoubleSide;
  scene.add(wall);
  const capM = new THREE.MeshStandardMaterial({ map: concrete('#b4afa6'), roughness: 0.85 });
  const cap = mesh(new THREE.TorusGeometry(radius + 0.35, 0.14, 8, 80).rotateX(Math.PI / 2), capM);
  cap.position.y = 0.58;
  cap.scale.set(1, 1, 0.6);
  scene.add(cap);
  // pot tanaman di luar pagar
  const potM = solid('#8c4b2a', 0.85);
  const leafM = solid('#3f6f2a', 0.8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.35, 0.26, 0.55, 16), potM));
    g.children[0].position.y = 0.27;
    for (let k = 0; k < 6; k++) {
      const leaf = mesh(new THREE.SphereGeometry(0.32 + Math.random() * 0.15, 10, 8), leafM);
      leaf.position.set((Math.random() - 0.5) * 0.4, 0.75 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4);
      g.add(leaf);
    }
    g.position.set(Math.cos(a) * (radius + 1.6), 0, Math.sin(a) * (radius + 1.6));
    scene.add(g);
  }
  // rumah-rumah kampung, pohon, dan lampu jalan di sekeliling pelataran
  const plaster = ['#e8dcc4', '#d9c8a5', '#cfd8d2', '#e6c9b0', '#f0e6d2'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.15;
    const w = 6 + (i % 3) * 1.4, h = 3.2 + (i % 2) * 0.6;
    const hs = house(w, h, 5, plaster[i % 5], 30 + i, i % 4 === 3);
    const d = radius + 9.5 + (i % 2) * 2;
    hs.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    hs.lookAt(0, 0, 0);
    scene.add(hs);
    const tr = tree(70 + i, 0.9 + (i % 3) * 0.15);
    const ta = a + Math.PI / 9;
    tr.position.set(Math.cos(ta) * (radius + 6), 0, Math.sin(ta) * (radius + 6));
    scene.add(tr);
  }
  for (const a of [0.8, 2.4, 4.0, 5.6]) {
    const lp = lampPost();
    lp.position.set(Math.cos(a) * (radius + 2.6), 0, Math.sin(a) * (radius + 2.6));
    lp.lookAt(0, 0, 0);
    scene.add(lp);
  }
}

export function makeBomb() {
  const g = new THREE.Group();
  const shell = mesh(new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.35, metalness: 0.6 }));
  g.add(shell);
  const neck = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 12), solid('#4a4d52', 0.4, 0.8));
  neck.position.y = 0.21;
  g.add(neck);
  const fuse = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), solid('#b49a6a', 0.9));
  fuse.position.set(0.03, 0.3, 0);
  fuse.rotation.z = -0.4;
  g.add(fuse);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('rgba(255,250,210,1)', 'rgba(255,150,40,0.5)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  spark.position.set(0.07, 0.38, 0);
  spark.scale.setScalar(0.35);
  g.add(spark);
  const light = new THREE.PointLight('#ffb050', 0.4, 3, 2);
  light.position.copy(spark.position);
  g.add(light);
  return { g, spark, light };
}

class BomOper implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(42);
  cam = this.fc.cam;
  done = false;
  private bs: Body[];
  private bomb = makeBomb();
  private holder: Body | null = null;
  private fuse = 0;
  private fuseMax = 1;
  private passCd = 0;
  private lastFrom: Body | null = null;
  private wait = 0;
  private outOrder: Body[] = [];
  private fx: Burst;
  private flashL = new THREE.PointLight('#ffb060', 0, 30, 2);
  private started = false;
  private t = 0;

  constructor(private ctx: GameCtx) {
    buildCourtyard(ctx, this.scene);
    this.bs = makeBodies(ctx, this.scene, { ring: 3.4 });
    this.fx = new Burst(this.scene);
    this.scene.add(this.flashL);
    this.fc.set(new THREE.Vector3(0, 11, 12), new THREE.Vector3(0, 0, 0));
    ctx.countdown(() => {
      this.started = true;
      this.newBomb();
    });
    for (const b of this.bs) ctx.ui(b.p, { k: 'stick', b: 'DASH', hint: L('Jauhi pemegang bom!', 'Stay away from the bomb!') });
  }

  private alive() {
    return this.bs.filter((b) => b.alive);
  }

  private newBomb() {
    const al = this.alive();
    if (al.length < 2) {
      this.done = !this.ctx.demo;
      return;
    }
    const n = al.length;
    this.fuseMax = this.ctx.mini ? rand(9, 14) : rand(10, 16) + n * 0.8;
    this.fuse = this.fuseMax;
    this.give(al[(Math.random() * n) | 0], null);
    this.ctx.flash(L(`${this.holder!.p.name.replace(/[<>&]/g, '')} memegang bom!`, `${this.holder!.p.name.replace(/[<>&]/g, '')} has the bomb!`), 'bad', 1400);
  }

  private give(to: Body, from: Body | null) {
    this.holder = to;
    this.lastFrom = from;
    this.passCd = 0.45;
    to.man.hold(this.bomb.g, 'chest');
    to.man.pose = 'carry';
    if (from) {
      from.man.pose = 'idle';
      this.ctx.audio.whoosh();
      this.ctx.buzz(to.p, [60, 40, 60]);
    }
    for (const b of this.bs) {
      if (!b.alive) continue;
      this.ctx.ui(b.p, b === to
        ? { k: 'stick', b: 'DASH', head: L('💣 KAMU PEGANG BOM', '💣 YOU HAVE THE BOMB'), hint: L('Kejar dan sentuh pemain lain!', 'Chase and tag someone!') }
        : { k: 'stick', b: 'DASH', hint: L('Jauhi pemegang bom!', 'Stay away from the bomb!') });
    }
  }

  private explode() {
    const h = this.holder!;
    const at = new THREE.Vector3(h.x, 1.2, h.z);
    this.ctx.audio.boom();
    this.ctx.audio.loop('fuse', 0);
    this.fx.emit(at, { n: 26, tex: glow('rgba(255,240,200,1)', 'rgba(255,120,30,0.6)'), color: '#ffd28a', speed: 6, size: 1.6, life: 0.5, g: 0, blend: THREE.AdditiveBlending, grow: 1.5 });
    this.fx.emit(at, { n: 24, tex: smoke(), color: '#5a5550', speed: 2.5, up: 1.2, size: 2.2, life: 2.2, g: -0.6, grow: 1.6, opacity: 0.85 });
    this.flashL.position.copy(at);
    this.flashL.intensity = 60;
    this.fc.shake(0.6);
    h.alive = false;
    h.man.hold(null);
    this.bomb.g.removeFromParent();
    h.man.pose = 'fall';
    h.man.setTag(null);
    this.outOrder.push(h);
    this.ctx.buzz(h.p, [300, 80, 300]);
    this.ctx.ui(h.p, { k: 'info', title: L('BOOM! Kamu tersingkir', 'BOOM! You are out'), text: L('Tonton sisa permainan di layar.', 'Watch the rest on the main screen.'), tone: 'bad' });
    // pemain di dekat ledakan terpental
    for (const b of this.alive()) {
      const dx = b.x - h.x, dz = b.z - h.z, d = Math.hypot(dx, dz) || 1;
      if (d < 3) {
        b.vx += (dx / d) * (3 - d) * 4;
        b.vz += (dz / d) * (3 - d) * 4;
        b.stun = 0.4;
      }
    }
    this.holder = null;
    this.ctx.flash(L(`${h.p.name.replace(/[<>&]/g, '')} meledak!`, `${h.p.name.replace(/[<>&]/g, '')} blew up!`), 'bad', 1800);
    this.wait = 2.6;
    if (this.ctx.mini || this.alive().length < 2) this.wait = 2.4;
  }

  update(dt: number) {
    this.t += dt;
    const ctx = this.ctx;
    if (this.started && !this.done) {
      if (this.holder) {
        this.fuse -= dt;
        this.passCd -= dt;
        const k = 1 - Math.max(0, this.fuse / this.fuseMax);
        const fl = 0.3 + k * 0.6 + Math.random() * 0.15;
        this.bomb.spark.scale.setScalar(fl);
        this.bomb.light.intensity = 0.25 + k * 0.6 + Math.random() * 0.25;
        if (!ctx.demo) ctx.audio.loop('fuse', 0.3 + k * 0.7);
        if (Math.random() < dt * (6 + k * 30)) {
          const sp = new THREE.Vector3();
          this.bomb.spark.getWorldPosition(sp);
          this.fx.emit(sp, { n: 2, tex: glow('rgba(255,255,220,1)', 'rgba(255,170,60,0.6)'), color: '#ffcc66', speed: 1.5, up: 1, size: 0.12, life: 0.35, g: 5, blend: THREE.AdditiveBlending });
        }
        if (this.fuse <= 0) this.explode();
      } else if (this.wait > 0) {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (ctx.mini || this.alive().length < 2) {
            if (ctx.demo) this.reset();
            else this.done = true;
          } else this.newBomb();
        }
      }
    }
    this.flashL.intensity *= Math.exp(-dt * 6);

    // gerak
    for (const b of this.bs) {
      if (!b.alive) {
        b.man.update(dt);
        continue;
      }
      let inp = ctx.input(b.p);
      if (b.p.cpu || ctx.demo) {
        const h = this.holder;
        if (h === b) {
          let best: Body | null = null, bd = 1e9;
          for (const o of this.alive()) if (o !== b && o !== this.lastFrom) {
            const d = Math.hypot(o.x - b.x, o.z - b.z);
            if (d < bd) { bd = d; best = o; }
          }
          inp = best ? cpuSeek(b, best.x, best.z, false, 0.1) : inp;
          if (best && bd < 2.2 && b.dashCd <= 0 && Math.random() < dt * 2) inp.bP = true;
        } else if (h && Math.hypot(h.x - b.x, h.z - b.z) < 6) {
          inp = cpuSeek(b, h.x, h.z, true, 0.5);
          // jangan lari menembus pagar: belok menyusuri tepi
          const rr = Math.hypot(b.x, b.z);
          if (rr > R - 1.4) {
            const tx = -b.z / rr, tz = b.x / rr, s = tx * inp.x + tz * inp.y >= 0 ? 1 : -1;
            inp = { ...inp, x: tx * s - (b.x / rr) * 0.4, y: tz * s - (b.z / rr) * 0.4 };
          }
          if (Math.hypot(h.x - b.x, h.z - b.z) < 1.8 && b.dashCd <= 0 && Math.random() < dt * 3) inp.bP = true;
        } else {
          const t = this.t * 0.3 + b.p.idx;
          inp = cpuSeek(b, Math.cos(t) * 3, Math.sin(t * 1.3) * 3, false, 0.4);
          inp.x *= 0.5;
          inp.y *= 0.5;
        }
      }
      if (!this.started) inp = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
      const sp = this.holder === b ? 4.9 : 4.5;
      if (drive(b, inp, dt, { speed: sp, dash: 7, dashCd: 2.2 })) ctx.audio.whoosh();
    }
    collide(this.bs, (a, b) => {
      if (!this.holder || this.passCd > 0) return;
      if (a === this.holder && b !== this.lastFrom) this.give(b, a);
      else if (b === this.holder && a !== this.lastFrom) this.give(a, b);
    }, 0.6);
    for (const b of this.bs) {
      if (!b.alive) continue;
      const rr = Math.hypot(b.x, b.z);
      if (rr > R - b.r) {
        b.x *= (R - b.r) / rr;
        b.z *= (R - b.r) / rr;
        const n = (b.vx * b.x + b.vz * b.z) / (rr || 1);
        if (n > 0) {
          b.vx -= (b.x / rr) * n * 1.4;
          b.vz -= (b.z / rr) * n * 1.4;
        }
      }
      integrate(b, dt);
      b.man.pose = this.holder === b ? 'carry' : b.dashT > 0 ? 'push' : 'idle';
      b.man.update(dt);
    }
    if (this.lastFrom && this.passCd < -0.5) this.lastFrom = null;
    this.fx.update(dt);

    const f = frameAll(this.bs, 5);
    this.fc.update(dt, new THREE.Vector3(f.look.x, f.dist * 0.95 + 2, f.look.z + f.dist * 0.82), f.look, 2.5);
    if (!ctx.demo) {
      ctx.hud.innerHTML = chipsHtml(this.bs.map((b) => ({ color: b.p.color, name: b.p.name, v: b.alive ? (b === this.holder ? '💣' : '') : '✕', out: !b.alive, hot: b === this.holder })));
    }
  }

  private reset() {
    for (const b of this.bs) {
      b.alive = true;
      b.man.pose = 'idle';
      b.man.setTag(b.p.name, b.p.color);
    }
    this.outOrder = [];
    this.newBomb();
  }

  results(): Result {
    const alive = this.alive();
    const rows = [
      ...alive.map((b) => ({ p: b.p, v: L('Bertahan', 'Survived'), place: 1 })),
      ...[...this.outOrder].reverse().map((b, i) => ({ p: b.p, v: L(`Meledak ke-${this.outOrder.length - i}`, `Blew up #${this.outOrder.length - i}`), place: alive.length + i + 1 })),
    ];
    return { title: alive.length === 1 ? L(`${alive[0].p.name} bertahan sampai akhir!`, `${alive[0].p.name} is the last one standing!`) : L('Bom sudah meledak!', 'The bomb went off!'), rows };
  }

  cover() {
    this.started = true;
    if (!this.holder) this.give(this.bs[0], null);
    const holder = this.holder!;
    holder.x = 0.3;
    holder.z = 1.6;
    holder.face = 0.35;
    holder.man.speed = 0.55;
    holder.man.pose = 'carry';
    const others = this.bs.filter((b) => b !== holder);
    const spots = [[-2.6, -0.6, -1.9], [2.4, -1.4, 1.7], [-0.8, -3.6, -2.4], [3.8, -4.4, 2.2], [-4.2, -3.2, -1.6]];
    others.forEach((b, i) => {
      const s = spots[i % spots.length];
      b.x = s[0];
      b.z = s[1];
      b.face = s[2];
      b.man.speed = 1;
      b.man.pose = 'run';
    });
    for (const b of this.bs) {
      b.man.root.position.set(b.x, 0, b.z);
      b.man.root.rotation.y = b.face;
      b.man.setTag(null);
      b.man.snap();
    }
    this.bomb.spark.scale.setScalar(0.4);
    this.bomb.light.intensity = 0.5;
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 38;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(1.9, 1.55, 5.6), new THREE.Vector3(-0.2, 1.05, 0));
  }

  dispose() {
    this.ctx.audio.loop('fuse', 0);
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'bom-oper',
  min: 2,
  max: 12,
  cpu: true,
  countdown: true,
  kicker: L('Party · 2–12 pemain · HP jadi stik', 'Party · 2–12 players · phones as controllers'),
  opts: [],
  help: L('Stik/WASD: lari · Spasi/Shift (DASH): lari cepat sesaat. Pemegang bom menyentuh pemain lain untuk mengopernya.', 'Stick/WASD: run · Space/Shift (DASH): short burst. The bomb holder tags another player to pass it.'),
  make: (ctx) => new BomOper(ctx),
};
export default def;
