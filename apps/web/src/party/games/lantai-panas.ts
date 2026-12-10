// Lantai Panas: lantai ubin keramik warna-warni di atas kawah lava. Setiap ronde pembawa acara menyebut satu warna;
// begitu waktu habis, semua ubin lain runtuh ke lava. Berdiri di ubin yang benar (atau melompat tepat waktu) untuk
// bertahan. Waktu berpikir makin singkat tiap ronde. Pemain terakhir yang bertahan menang.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { chipsHtml, collide, cpuSeek, drive, frameAll, integrate, makeBodies, type Body } from '../arena';
import { skyDome } from '../props';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { banner, concrete, glow, lava, smoke, tile } from '../tex';
import { clamp, rand, type GameCtx, type KitDef, type KitGame, type Result } from '../types';

const N = 7;
const S = 1.5;
const HALF = (N * S) / 2;
export const COLORS = [
  { k: 'merah', id: 'MERAH', en: 'RED', hex: '#dc2626' },
  { k: 'biru', id: 'BIRU', en: 'BLUE', hex: '#2563eb' },
  { k: 'hijau', id: 'HIJAU', en: 'GREEN', hex: '#16a34a' },
  { k: 'kuning', id: 'KUNING', en: 'YELLOW', hex: '#eab308' },
  { k: 'ungu', id: 'UNGU', en: 'PURPLE', hex: '#7c3aed' },
];
const cname = (i: number) => L(COLORS[i].id, COLORS[i].en);

interface Tile { m: THREE.Mesh; c: number; y: number; vy: number; down: boolean; i: number; j: number }

class LantaiPanas implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(42);
  cam = this.fc.cam;
  done = false;
  private bs: Body[];
  private tiles: Tile[] = [];
  private mats: THREE.MeshStandardMaterial[];
  private phase: 'idle' | 'call' | 'drop' | 'restore' = 'idle';
  private pt = 0;
  private call = 0;
  private round = 0;
  private window = 4;
  private outN = 0;
  private fx: Burst;
  private sign: THREE.Mesh;
  private lavaM: THREE.MeshStandardMaterial;
  private t = 0;
  private started = false;
  private maxRounds: number;

  constructor(private ctx: GameCtx) {
    const sc = this.scene;
    const st = ctx.stage;
    skyDome(sc, '#1b1d3a', '#7a3a2a', '#2a1410', 0.3);
    sc.fog = new THREE.Fog('#3a1c14', 22, 60);
    sc.environment = st.env('#2b2440', '#ff7a30', '#401810');
    st.lights(sc, { sky: '#ffb080', ground: '#ff4a10', sun: '#ffd7b0', sunI: 1.6, hemiI: 0.5, pos: [-8, 18, 10], area: 9 });
    const lavaGlow = new THREE.PointLight('#ff6a20', 30, 30, 1.6);
    lavaGlow.position.set(0, -1.5, 0);
    sc.add(lavaGlow);
    // kawah lava bercahaya
    const lt = lava();
    lt.repeat.set(4, 4);
    this.lavaM = new THREE.MeshStandardMaterial({ map: lt, emissive: '#ffffff', emissiveMap: lt, emissiveIntensity: 1.4, roughness: 0.9 });
    const lv = mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), this.lavaM, false, false);
    lv.position.y = -4;
    sc.add(lv);
    // dinding batu kawah
    const rockM = new THREE.MeshStandardMaterial({ map: concrete('#3b302b', 41), roughness: 1, color: '#7a6a60' });
    (rockM.map as THREE.Texture).repeat.set(8, 2);
    const crater = mesh(new THREE.CylinderGeometry(20, 24, 12, 48, 4, true), rockM);
    const pos = crater.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
      const k = 1 + Math.sin(Math.atan2(z, x) * 7 + y) * 0.06 + Math.sin(Math.atan2(z, x) * 17) * 0.03;
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
    crater.geometry.computeVertexNormals();
    (crater.material as THREE.Material).side = THREE.DoubleSide;
    crater.position.y = 0;
    sc.add(crater);
    // rangka baja penyangga lantai dan tiang lampu sorot
    const steel = solid('#3c3f45', 0.45, 0.8);
    for (const [x, z] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) {
      const col = mesh(new THREE.BoxGeometry(0.3, 5, 0.3), steel);
      col.position.set(x, -2.6, z);
      sc.add(col);
      const tower = mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 8), steel);
      tower.position.set(x * 1.35, 3.4, z * 1.35);
      sc.add(tower);
      const spot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('rgba(255,250,235,1)', 'rgba(255,230,180,0.3)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      spot.position.set(x * 1.35, 6.9, z * 1.35);
      spot.scale.setScalar(2);
      sc.add(spot);
    }
    for (const [w, d, x, z] of [[N * S, 0.2, 0, -HALF], [N * S, 0.2, 0, HALF], [0.2, N * S, -HALF, 0], [0.2, N * S, HALF, 0]] as const) {
      const beam = mesh(new THREE.BoxGeometry(w, 0.3, d), steel);
      beam.position.set(x, -0.35, z);
      sc.add(beam);
    }
    // ubin
    this.mats = COLORS.map((c, i) => new THREE.MeshPhysicalMaterial({ map: tile(c.hex, i + 4), roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
    const geo = new THREE.BoxGeometry(S - 0.06, 0.24, S - 0.06);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const m = mesh(geo, this.mats[0]);
      m.position.set(-HALF + S / 2 + i * S, -0.12, -HALF + S / 2 + j * S);
      sc.add(m);
      this.tiles.push({ m, c: 0, y: -0.12, vy: 0, down: false, i, j });
    }
    this.recolor();
    // papan warna yang dipanggil, tergantung di atas arena
    this.sign = mesh(new THREE.PlaneGeometry(5, 1.2), new THREE.MeshBasicMaterial({ map: banner(L('SIAP?', 'READY?'), '#111827', '#ffffff'), transparent: true }), false, false);
    this.sign.position.set(0, 5.4, -HALF - 1);
    sc.add(this.sign);
    this.bs = makeBodies(ctx, sc, { ring: 2.6 });
    this.fx = new Burst(sc);
    this.maxRounds = ctx.mini ? 6 : 30;
    this.fc.set(new THREE.Vector3(0, 13, 12), new THREE.Vector3(0, 0, 0));
    for (const b of this.bs) ctx.ui(b.p, { k: 'stick', a: L('LOMPAT', 'JUMP'), hint: L('Berdiri di warna yang dipanggil', 'Stand on the called colour') });
    ctx.countdown(() => {
      this.started = true;
      this.nextRound();
    });
  }

  private recolor(ensure?: number) {
    for (const t of this.tiles) {
      t.c = (Math.random() * COLORS.length) | 0;
      t.m.material = this.mats[t.c];
    }
    if (ensure !== undefined) {
      // jamin warna terpilih cukup tersebar (sekitar 1/5 ubin)
      let n = this.tiles.filter((t) => t.c === ensure).length;
      while (n < 8) {
        const t = this.tiles[(Math.random() * this.tiles.length) | 0];
        if (t.c !== ensure) {
          t.c = ensure;
          t.m.material = this.mats[ensure];
          n++;
        }
      }
    }
  }

  private nextRound() {
    this.round++;
    if (this.round > this.maxRounds || this.alive().length <= (this.bs.length > 1 ? 1 : 0)) {
      if (this.ctx.demo) {
        this.reset();
        return;
      }
      this.done = true;
      return;
    }
    this.call = (Math.random() * COLORS.length) | 0;
    this.recolor(this.call);
    this.window = clamp(4.2 - this.round * 0.22, 1.5, 4.2);
    this.phase = 'call';
    this.pt = this.window;
    const c = COLORS[this.call];
    (this.sign.material as THREE.MeshBasicMaterial).map = banner(cname(this.call), c.hex, '#ffffff');
    (this.sign.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.ctx.audio.horn();
    this.ctx.flash(`<span style="color:${c.hex};-webkit-text-stroke:2px #fff">${cname(this.call)}!</span>`, '', 1400);
    for (const b of this.alive()) this.ctx.ui(b.p, { k: 'stick', a: L('LOMPAT', 'JUMP'), head: `${cname(this.call)}!`, hint: L('Cepat ke ubin warna ini!', 'Get onto this colour!') });
  }

  private alive() {
    return this.bs.filter((b) => b.alive);
  }

  private tileAt(x: number, z: number) {
    const i = Math.floor((x + HALF) / S), j = Math.floor((z + HALF) / S);
    if (i < 0 || j < 0 || i >= N || j >= N) return null;
    return this.tiles[i * N + j];
  }

  update(dt: number) {
    const ctx = this.ctx;
    this.t += dt;
    (this.lavaM.map as THREE.Texture).offset.set(this.t * 0.01, Math.sin(this.t * 0.3) * 0.02);
    this.lavaM.emissiveIntensity = 1.3 + Math.sin(this.t * 2) * 0.15;
    if (this.started) {
      this.pt -= dt;
      if (this.phase === 'call') {
        if (Math.floor(this.pt + dt) !== Math.floor(this.pt) && this.pt > 0) ctx.audio.tick(this.pt < 1.5);
        if (this.pt <= 0) {
          this.phase = 'drop';
          this.pt = 2.2;
          ctx.audio.thud(1);
          for (const t of this.tiles) if (t.c !== this.call) {
            t.down = true;
            t.vy = -rand(0, 1.5);
          }
        }
      } else if (this.phase === 'drop' && this.pt <= 0) {
        this.phase = 'restore';
        this.pt = 1.2;
        for (const t of this.tiles) t.down = false;
      } else if (this.phase === 'restore' && this.pt <= 0) {
        this.nextRound();
      }
    }
    for (const t of this.tiles) {
      if (t.down) {
        t.vy -= 14 * dt;
        t.y = Math.max(-5, t.y + t.vy * dt);
      } else {
        t.y += (-0.12 - t.y) * Math.min(1, dt * 6);
        t.vy = 0;
      }
      t.m.position.y = t.y;
      t.m.visible = t.y > -4.8;
    }
    // pemain
    for (const b of this.bs) {
      let inp = ctx.input(b.p);
      if (b.alive && (b.p.cpu || ctx.demo)) inp = this.cpu(b);
      if (!this.started || !b.alive) inp = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
      if (b.alive) {
        drive(b, inp, dt, { speed: 4.2, accel: 26, friction: 7 });
        if (inp.aP && b.y <= 0.001 && !b.d.fall) {
          b.vy = 6.2;
          ctx.audio.whoosh();
        }
      }
    }
    collide(this.bs.filter((b) => !b.d.fall), undefined, 0.7);
    for (const b of this.bs) {
      if (b.d.fall || !b.alive) {
        b.vy -= 18 * dt;
        b.y += b.vy * dt;
        b.man.root.position.set(b.x, b.y, b.z);
        if (b.y < -3.6 && !b.d.burnt) {
          b.d.burnt = true;
          ctx.audio.sizzleHit();
          this.fx.emit(new THREE.Vector3(b.x, -3.6, b.z), { n: 18, tex: smoke(), color: '#6a5a50', speed: 1.5, up: 2, size: 2.2, life: 2, g: -1.2, grow: 1.5, opacity: 0.8 });
          this.fx.emit(new THREE.Vector3(b.x, -3.7, b.z), { n: 20, tex: glow('rgba(255,240,180,1)', 'rgba(255,120,30,0.6)'), color: '#ffb060', speed: 3, up: 1.6, size: 0.4, life: 0.8, g: 8, blend: THREE.AdditiveBlending });
        }
        if (b.y < -6) b.man.root.visible = false;
        b.man.update(dt);
        continue;
      }
      b.x = clamp(b.x, -HALF + 0.3, HALF - 0.3);
      b.z = clamp(b.z, -HALF + 0.3, HALF - 0.3);
      integrate(b, dt, 18, 0);
      const t = this.tileAt(b.x, b.z);
      const under = t && !t.down && t.y > -0.4;
      if (b.y <= 0.001 && !under) {
        b.d.fall = true;
        b.alive = false;
        b.d.outAt = ++this.outN;
        b.d.outRound = this.round;
        b.vy = 0;
        b.man.setTag(null);
        ctx.audio.aww();
        ctx.buzz(b.p, [300, 80, 300]);
        ctx.ui(b.p, { k: 'info', title: L('Kamu jatuh ke lava!', 'You fell into the lava!'), text: L('Tonton sisa permainan di layar.', 'Watch the rest on the main screen.'), tone: 'bad' });
        b.man.pose = 'fall';
        continue;
      }
      if (t && t.down) b.y = Math.max(b.y, 0);
      b.man.pose = b.y > 0.05 ? 'cheer' : 'idle';
      b.man.update(dt);
    }
    this.fx.update(dt);
    const f = frameAll(this.bs, 5.5);
    this.fc.update(dt, new THREE.Vector3(f.look.x * 0.4, 12, f.look.z * 0.4 + 11), new THREE.Vector3(f.look.x * 0.4, -0.5, f.look.z * 0.4), 2);
    if (!ctx.demo) {
      const c = COLORS[this.call];
      const timer = this.phase === 'call' ? `<span class="ph-timer${this.pt < 1.5 ? ' is-low' : ''}" style="border-color:${c.hex};box-shadow:0 0 0 3px ${c.hex}">${Math.max(0, this.pt).toFixed(1)}</span>` : '';
      ctx.hud.innerHTML = chipsHtml(this.bs.map((b) => ({ color: b.p.color, name: b.p.name, v: '', out: !b.alive })))
        + `<div class="ph-bottom">${this.started && this.round ? `${L('Ronde', 'Round')} ${this.round} · <b style="color:${c.hex}">${cname(this.call)}</b> ${timer}` : ''}</div>`;
    }
  }

  private cpu(b: Body) {
    if (this.phase !== 'call' && this.phase !== 'drop') return cpuSeek(b, 0, 0, false, 0.8);
    if (b.d.tgt === undefined || b.d.tgtR !== this.round) {
      // tiap CPU punya "reaksi" berbeda: kadang ragu dulu
      let best: Tile | null = null, bd = 1e9;
      for (const t of this.tiles) if (t.c === this.call) {
        const d = Math.hypot(t.m.position.x - b.x, t.m.position.z - b.z) + Math.random() * 1.2;
        if (d < bd) { bd = d; best = t; }
      }
      b.d.tgt = best ? best.i * N + best.j : -1;
      b.d.tgtR = this.round;
      b.d.react = Math.random() * 0.9 + (b.p.idx % 3) * 0.15;
    }
    if (this.window - this.pt < b.d.react) return { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
    const t = this.tiles[b.d.tgt];
    if (!t) return cpuSeek(b, 0, 0);
    const d = Math.hypot(t.m.position.x - b.x, t.m.position.z - b.z);
    const inp = cpuSeek(b, t.m.position.x, t.m.position.z, false, 0.05);
    if (d < 0.35) return { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
    if (d < 0.8) {
      inp.x *= 0.5;
      inp.y *= 0.5;
    }
    return inp;
  }

  private reset() {
    this.round = 0;
    this.outN = 0;
    for (const b of this.bs) {
      b.alive = true;
      b.d = {};
      b.y = 0;
      b.vy = 0;
      b.man.root.visible = true;
      b.man.setTag(b.p.name, b.p.color);
      b.x = rand(-2, 2);
      b.z = rand(-2, 2);
    }
    this.nextRound();
  }

  results(): Result {
    const order = [...this.bs].sort((a, b) => (a.alive === b.alive ? (b.d.outAt ?? 0) - (a.d.outAt ?? 0) : a.alive ? -1 : 1));
    let place = 0, prev = '';
    const rows = order.map((b, i) => {
      const k = b.alive ? 'alive' : String(b.d.outAt);
      if (k !== prev) place = i + 1;
      prev = k;
      return { p: b.p, v: b.alive ? L('Bertahan', 'Survived') : L(`Jatuh di ronde ${b.d.outRound ?? '-'}`, `Fell in round ${b.d.outRound ?? '-'}`), place };
    });
    const w = order[0];
    return { title: w.alive ? L(`${w.p.name} bertahan di lantai panas!`, `${w.p.name} survived the hot floor!`) : L('Semua jatuh ke lava!', 'Everyone fell into the lava!'), rows, note: L(`Selesai di ronde ${this.round}.`, `Finished in round ${this.round}.`) };
  }

  cover() {
    this.started = true;
    this.call = 1;
    this.recolor(1);
    (this.sign.material as THREE.MeshBasicMaterial).map = banner(cname(1), COLORS[1].hex, '#ffffff');
    // separuh ubin sedang runtuh
    for (const t of this.tiles) {
      if (t.c !== 1 && (t.i + t.j) % 3 !== 0) {
        t.y = -0.4 - ((t.i * 7 + t.j * 3) % 5) * 0.5;
        t.m.position.y = t.y;
        t.m.rotation.set(((t.i * 13) % 7) * 0.05, 0, ((t.j * 11) % 5) * 0.05);
      }
    }
    const blue = this.tiles.filter((t) => t.c === 1);
    this.bs.forEach((b, i) => {
      const t = blue[(i * 3 + 2) % blue.length];
      b.x = t.m.position.x;
      b.z = t.m.position.z;
      b.face = Math.atan2(-b.x, 8 - b.z);
      b.man.pose = i === 0 ? 'cheer' : i === 1 ? 'run' : 'idle';
      b.man.speed = i === 1 ? 1 : 0;
      b.man.root.position.set(b.x, 0, b.z);
      b.man.root.rotation.y = b.face;
      b.man.setTag(null);
      b.man.snap();
    });
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 46;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(0.5, 5.2, 9.5), new THREE.Vector3(0, 0, 0.5));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'lantai-panas',
  min: 1,
  max: 12,
  cpu: true,
  countdown: true,
  opts: [],
  make: (ctx) => new LantaiPanas(ctx),
};
export default def;
