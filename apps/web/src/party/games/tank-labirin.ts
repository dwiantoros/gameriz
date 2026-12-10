// Tank Labirin: tank mini saling tembak di labirin pembatas beton yang diacak setiap ronde. Peluru memantul di
// dinding (hati-hati terkena pantulan sendiri). Tank terakhir yang bertahan mendapat 1 poin; yang pertama mencapai
// target poin menang. Kontrol: arahkan stik ke arah tujuan (tank berputar lalu melaju), tombol TEMBAK.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { chipsHtml } from '../arena';
import { skyDome, tree } from '../props';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { concrete, glow, labelSprite, mud, smoke } from '../tex';
import { angDiff, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';

const CW = 9, CH = 6, C = 2.4;
const W = CW * C, H = CH * C;
const TR = 0.5;
interface Box { x0: number; z0: number; x1: number; z1: number }
interface Tank { p: KPlayer; x: number; z: number; a: number; tur: number; alive: boolean; cd: number; g: THREE.Group; turret: THREE.Group; tag: THREE.Sprite; v: number; d: Record<string, any> }
interface Shell { x: number; z: number; vx: number; vz: number; life: number; bounces: number; owner: Tank; m: THREE.Mesh; age: number }

function tankModel(color: string, shadows: boolean) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: new THREE.Color('#5b6b3a').lerp(new THREE.Color(color), 0.45), roughness: 0.55, metalness: 0.35 });
  const dark = solid('#1d1f22', 0.8, 0.3);
  const steel = solid('#5f646b', 0.4, 0.8);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, par: THREE.Object3D = g) => {
    const o = mesh(geo, m, shadows);
    o.position.set(x, y, z);
    par.add(o);
    return o;
  };
  // rantai + roda
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.22, 0.26, 1.05), dark, sx * 0.36, 0.15, 0);
    for (let i = 0; i < 4; i++) {
      const w = add(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14), steel, sx * 0.36, 0.13, -0.38 + i * 0.25);
      w.rotation.z = Math.PI / 2;
    }
  }
  // badan dengan sisi miring
  const hull = add(new THREE.BoxGeometry(0.62, 0.2, 0.98), paint, 0, 0.34, 0);
  hull.scale.set(1, 1, 1);
  add(new THREE.BoxGeometry(0.5, 0.06, 0.3), paint, 0, 0.32, 0.55).rotation.x = -0.5;
  add(new THREE.BoxGeometry(0.9, 0.04, 1.0), paint, 0, 0.29, 0);
  // kubah meriam
  const turret = new THREE.Group();
  turret.position.y = 0.46;
  g.add(turret);
  const dome = add(new THREE.CylinderGeometry(0.22, 0.27, 0.18, 18), paint, 0, 0.05, -0.04, turret);
  dome.scale.set(1, 1, 1.15);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), steel, 0.1, 0.17, -0.1, turret);
  const barrel = add(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 12), steel, 0, 0.06, 0.38, turret);
  barrel.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12), dark, 0, 0.06, 0.68, turret).rotation.x = Math.PI / 2;
  // pita warna pemain
  const band = add(new THREE.BoxGeometry(0.46, 0.03, 0.06), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), 0, 0.45, -0.3);
  band.castShadow = false;
  return { g, turret };
}

class TankGame implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(40);
  cam = this.fc.cam;
  done = false;
  private tanks: Tank[] = [];
  private shells: Shell[] = [];
  private boxes: Box[] = [];
  private wallG = new THREE.Group();
  private edges = new Set<string>();
  private fx: Burst;
  private wins = new Map<string, number>();
  private target: number;
  private round = 0;
  private wait = 0;
  private started = false;
  private shellGeo = new THREE.SphereGeometry(0.07, 10, 8);
  private shellM = new THREE.MeshStandardMaterial({ color: '#2b2b2b', emissive: '#ff9a3c', emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.8 });

  constructor(private ctx: GameCtx) {
    const sc = this.scene;
    const st = ctx.stage;
    skyDome(sc, '#4d84c8', '#d8e2e8', '#a99a80');
    sc.fog = new THREE.Fog('#cfd8dc', 30, 80);
    sc.environment = st.env('#7aa6d8', '#e5e5df', '#6b5a48');
    st.lights(sc, { sky: '#eaf2ff', ground: '#7a6a50', sun: '#fff1da', sunI: 2.8, pos: [-10, 22, 8], area: 14 });
    const gt = mud(23);
    gt.repeat.set(6, 4);
    const ground = mesh(new THREE.PlaneGeometry(W + 30, H + 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, color: '#c8b49a', roughness: 0.95 }), false);
    sc.add(ground);
    const ct = concrete('#a9a59c', 33);
    ct.repeat.set(4, 3);
    const pad = mesh(new THREE.PlaneGeometry(W + 0.4, H + 0.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9 }), false);
    pad.position.y = 0.01;
    sc.add(pad);
    for (let i = 0; i < 14; i++) {
      const t = tree(400 + i, 1.1 + (i % 3) * 0.2);
      const a = (i / 14) * Math.PI * 2;
      t.position.set(Math.cos(a) * (W / 2 + 5), 0, Math.sin(a) * (H / 2 + 5));
      sc.add(t);
    }
    sc.add(this.wallG);
    this.fx = new Burst(sc);
    this.target = ctx.mini ? 1 : ctx.opt('target') || 3;
    ctx.players.forEach((p, i) => {
      const { g, turret } = tankModel(p.color, st.quality.shadows);
      const tag = labelSprite(p.name, p.color, 1.5);
      tag.position.y = 1.3;
      g.add(tag);
      sc.add(g);
      this.tanks.push({ p, x: 0, z: 0, a: 0, tur: 0, alive: true, cd: 0, g, turret, tag, v: 0, d: {} });
      this.wins.set(p.key, 0);
      void i;
    });
    this.fc.set(new THREE.Vector3(0, 19, 12.5), new THREE.Vector3(0, 0, 0.8));
    this.newRound();
  }

  private ek(i: number, j: number, d: 'r' | 'd') {
    return `${i},${j},${d}`;
  }

  private buildMaze() {
    this.edges.clear();
    for (let i = 0; i < CW; i++) for (let j = 0; j < CH; j++) {
      if (i < CW - 1) this.edges.add(this.ek(i, j, 'r'));
      if (j < CH - 1) this.edges.add(this.ek(i, j, 'd'));
    }
    // labirin DFS, lalu buka sebagian dinding agar ada banyak jalur
    const seen = new Set<string>();
    const stack: [number, number][] = [[(Math.random() * CW) | 0, (Math.random() * CH) | 0]];
    seen.add(stack[0].join());
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const nb = shuffle([[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < CW && b < CH && !seen.has(`${a},${b}`)));
      if (!nb.length) {
        stack.pop();
        continue;
      }
      const [a, b] = nb[0];
      if (a !== i) this.edges.delete(this.ek(Math.min(a, i), j, 'r'));
      else this.edges.delete(this.ek(i, Math.min(b, j), 'd'));
      seen.add(`${a},${b}`);
      stack.push([a, b]);
    }
    for (const e of [...this.edges]) if (Math.random() < 0.42) this.edges.delete(e);
    // jadikan kotak tabrakan + model pembatas beton
    this.wallG.clear();
    this.boxes = [];
    const T = 0.24;
    const ct = concrete('#b9b4aa', 34);
    const wm = new THREE.MeshStandardMaterial({ map: ct, roughness: 0.85 });
    const stripe = new THREE.MeshStandardMaterial({ color: '#e0a21a', roughness: 0.6 });
    const addWall = (x0: number, z0: number, x1: number, z1: number) => {
      this.boxes.push({ x0: Math.min(x0, x1) - T / 2, z0: Math.min(z0, z1) - T / 2, x1: Math.max(x0, x1) + T / 2, z1: Math.max(z0, z1) + T / 2 });
      const len = Math.hypot(x1 - x0, z1 - z0) + T;
      const horiz = Math.abs(z1 - z0) < 1e-3;
      const m = mesh(new THREE.BoxGeometry(horiz ? len : T, 0.7, horiz ? T : len), wm);
      m.position.set((x0 + x1) / 2, 0.35, (z0 + z1) / 2);
      this.wallG.add(m);
      const base = mesh(new THREE.BoxGeometry(horiz ? len : T + 0.16, 0.12, horiz ? T + 0.16 : len), wm);
      base.position.set((x0 + x1) / 2, 0.06, (z0 + z1) / 2);
      this.wallG.add(base);
      const s = mesh(new THREE.BoxGeometry(horiz ? len : T + 0.01, 0.06, horiz ? T + 0.01 : len), stripe, false);
      s.position.set((x0 + x1) / 2, 0.55, (z0 + z1) / 2);
      this.wallG.add(s);
    };
    const X = (i: number) => -W / 2 + i * C, Z = (j: number) => -H / 2 + j * C;
    for (const e of this.edges) {
      const [i, j, d] = e.split(',');
      const a = +i, b = +j;
      if (d === 'r') addWall(X(a + 1), Z(b), X(a + 1), Z(b + 1));
      else addWall(X(a), Z(b + 1), X(a + 1), Z(b + 1));
    }
    addWall(-W / 2, -H / 2, W / 2, -H / 2);
    addWall(-W / 2, H / 2, W / 2, H / 2);
    addWall(-W / 2, -H / 2, -W / 2, H / 2);
    addWall(W / 2, -H / 2, W / 2, H / 2);
  }

  private newRound() {
    this.round++;
    this.buildMaze();
    for (const s of this.shells) s.m.removeFromParent();
    this.shells = [];
    const cells = shuffle(Array.from({ length: CW * CH }, (_, k) => k));
    // sebar tank berjauhan: pilih sel yang jaraknya cukup dari tank lain
    const picked: number[] = [];
    for (const c of cells) {
      const ci = c % CW, cj = Math.floor(c / CW);
      if (picked.every((o) => Math.abs((o % CW) - ci) + Math.abs(Math.floor(o / CW) - cj) >= 3)) picked.push(c);
      if (picked.length >= this.tanks.length) break;
    }
    while (picked.length < this.tanks.length) picked.push(cells[picked.length]);
    this.tanks.forEach((t, k) => {
      const c = picked[k];
      t.x = -W / 2 + (c % CW) * C + C / 2;
      t.z = -H / 2 + Math.floor(c / CW) * C + C / 2;
      t.a = t.tur = Math.random() * Math.PI * 2;
      t.alive = true;
      t.cd = 0.5;
      t.v = 0;
      t.d = {};
      t.g.visible = true;
      t.g.rotation.set(0, t.a, 0);
      t.tag.visible = true;
      t.g.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && (o as any).userData.burnt) {
          m.color.copy((o as any).userData.burnt);
          delete (o as any).userData.burnt;
        }
      });
      this.ctx.ui(t.p, { k: 'stick', a: L('TEMBAK', 'FIRE'), head: L(`Ronde ${this.round}`, `Round ${this.round}`), hint: L('Arahkan stik ke tujuan. Peluru memantul!', 'Point the stick where to go. Shells bounce!') });
    });
    this.started = false;
    this.wait = 0;
    this.ctx.countdown(() => (this.started = true));
  }

  private hitWall(x: number, z: number, r: number) {
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return b;
    return null;
  }

  private los(a: Tank, b: Tank) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.2);
    for (let i = 1; i < n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
      if (this.hitWall(x, z, 0.04)) return false;
    }
    return true;
  }

  private fire(t: Tank) {
    if (t.cd > 0 || this.shells.filter((s) => s.owner === t).length >= 3) return;
    t.cd = 0.35;
    const sx = t.x + Math.sin(t.a) * 0.75, sz = t.z + Math.cos(t.a) * 0.75;
    if (this.hitWall(sx, sz, 0.08)) return;
    const m = new THREE.Mesh(this.shellGeo, this.shellM);
    m.position.set(sx, 0.52, sz);
    this.scene.add(m);
    this.shells.push({ x: sx, z: sz, vx: Math.sin(t.a) * 8.5, vz: Math.cos(t.a) * 8.5, life: 5, bounces: 0, owner: t, m, age: 0 });
    this.ctx.audio.cannon();
    this.fx.emit(new THREE.Vector3(sx, 0.52, sz), { n: 6, tex: smoke(), color: '#bbb', speed: 0.8, up: 0.5, size: 0.5, life: 0.7, g: -0.5, grow: 1.6, opacity: 0.6 });
    this.fx.emit(new THREE.Vector3(sx, 0.52, sz), { n: 3, tex: glow('rgba(255,240,200,1)', 'rgba(255,140,40,0.5)'), color: '#ffcc80', speed: 0.6, size: 0.6, life: 0.12, g: 0, blend: THREE.AdditiveBlending });
    if (!t.p.cpu) this.ctx.buzz(t.p, 20);
  }

  private kill(t: Tank) {
    t.alive = false;
    t.tag.visible = false;
    const at = new THREE.Vector3(t.x, 0.5, t.z);
    this.ctx.audio.boom();
    this.fc.shake(0.4);
    this.fx.emit(at, { n: 18, tex: glow('rgba(255,240,200,1)', 'rgba(255,120,30,0.6)'), color: '#ffcf8a', speed: 4, size: 1.1, life: 0.4, g: 0, blend: THREE.AdditiveBlending, grow: 1.4 });
    this.fx.emit(at, { n: 16, tex: smoke(), color: '#3d3a38', speed: 1.4, up: 1.4, size: 1.4, life: 2.6, g: -0.6, grow: 1.5, opacity: 0.85 });
    t.g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && m.color && !(o as any).userData.burnt && o.type === 'Mesh') {
        (o as any).userData.burnt = m.color.clone();
        // material dipakai bersama: gandakan dulu agar tank lain tidak ikut menghitam
        (o as THREE.Mesh).material = m.clone();
        ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).color.multiplyScalar(0.25);
      }
    });
    this.ctx.buzz(t.p, [250, 80, 250]);
    this.ctx.ui(t.p, { k: 'info', title: L('Tankmu hancur!', 'Your tank was destroyed!'), text: L('Tunggu ronde berikutnya.', 'Wait for the next round.'), tone: 'bad' });
  }

  update(dt: number) {
    const ctx = this.ctx;
    for (const t of this.tanks) {
      t.cd = Math.max(0, t.cd - dt);
      if (!t.alive) continue;
      let inp = ctx.input(t.p);
      if (t.p.cpu || ctx.demo) inp = this.cpu(t, dt);
      if (!this.started) continue;
      const mag = Math.min(1, Math.hypot(inp.x, inp.y));
      if (mag > 0.25) {
        const want = Math.atan2(inp.x, inp.y);
        const d = angDiff(t.a, want);
        t.a += Math.sign(d) * Math.min(Math.abs(d), dt * 3.4);
        const fwd = Math.max(0, Math.cos(d)) * mag;
        t.v += (fwd * 3.1 - t.v) * Math.min(1, dt * 6);
      } else t.v *= Math.exp(-dt * 8);
      const nx = t.x + Math.sin(t.a) * t.v * dt, nz = t.z + Math.cos(t.a) * t.v * dt;
      if (!this.hitWall(nx, t.z, TR)) t.x = nx;
      if (!this.hitWall(t.x, nz, TR)) t.z = nz;
      for (const o of this.tanks) if (o !== t && o.alive) {
        const dx = o.x - t.x, dz = o.z - t.z, dd = Math.hypot(dx, dz);
        if (dd < TR * 2 && dd > 1e-3) {
          t.x -= (dx / dd) * (TR * 2 - dd) * 0.5;
          t.z -= (dz / dd) * (TR * 2 - dd) * 0.5;
        }
      }
      if (inp.aP || (inp.a && t.p.cpu)) this.fire(t);
    }
    // peluru
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.age += dt;
      let dead = s.life <= 0;
      const steps = 4;
      for (let k = 0; k < steps && !dead; k++) {
        const nx = s.x + (s.vx * dt) / steps, nz = s.z + (s.vz * dt) / steps;
        const hx = this.hitWall(nx, s.z, 0.07), hz = this.hitWall(s.x, nz, 0.07);
        if (hx || hz) {
          if (s.bounces >= 2) {
            dead = true;
            break;
          }
          s.bounces++;
          if (hx) s.vx = -s.vx;
          if (hz) s.vz = -s.vz;
          ctx.audio.ping();
        } else {
          s.x = nx;
          s.z = nz;
        }
        for (const t of this.tanks) {
          if (!t.alive || (t === s.owner && s.age < 0.25)) continue;
          if (Math.hypot(t.x - s.x, t.z - s.z) < TR + 0.05) {
            this.kill(t);
            dead = true;
            break;
          }
        }
      }
      if (dead) {
        s.m.removeFromParent();
        this.shells.splice(i, 1);
        continue;
      }
      s.m.position.set(s.x, 0.52, s.z);
    }
    for (const t of this.tanks) {
      t.g.position.set(t.x, 0, t.z);
      t.g.rotation.y = t.a;
      if (t.alive) t.g.position.y = Math.abs(t.v) > 0.2 ? Math.sin(performance.now() / 40 + t.p.idx) * 0.008 : 0;
    }
    // ronde selesai
    const alive = this.tanks.filter((t) => t.alive);
    if (this.started && this.wait <= 0 && alive.length <= 1) {
      this.wait = 3;
      const w = alive[0];
      if (w) {
        this.wins.set(w.p.key, (this.wins.get(w.p.key) ?? 0) + 1);
        ctx.flash(L(`${w.p.name.replace(/[<>&]/g, '')} menang ronde!`, `${w.p.name.replace(/[<>&]/g, '')} wins the round!`), 'good', 2000);
        ctx.audio.cheer();
      } else ctx.flash(L('Semua hancur! Seri', 'Everyone destroyed! Draw'), 'hot', 2000);
    }
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const best = Math.max(...this.wins.values());
        if (!ctx.demo && (best >= this.target || this.round >= 15)) this.done = true;
        else this.newRound();
      }
    }
    this.fx.update(dt);
    this.fc.update(dt, new THREE.Vector3(0, 19, 12.5), new THREE.Vector3(0, 0, 0.8), 2);
    if (!ctx.demo) {
      ctx.hud.innerHTML = chipsHtml(this.tanks.map((t) => ({ color: t.p.color, name: t.p.name, v: `${this.wins.get(t.p.key) ?? 0}/${this.target}`, out: !t.alive })))
        + `<div class="ph-bottom">${L(`Ronde ${this.round} · menang ${this.target} ronde untuk juara`, `Round ${this.round} · first to ${this.target} wins`)}</div>`;
    }
  }

  private cellPath(t: Tank, tx: number, tz: number) {
    const ci = (x: number) => Math.max(0, Math.min(CW - 1, Math.floor((x + W / 2) / C)));
    const cj = (z: number) => Math.max(0, Math.min(CH - 1, Math.floor((z + H / 2) / C)));
    const s = [ci(t.x), cj(t.z)], g = [ci(tx), cj(tz)];
    const prev = new Map<string, string>();
    const q = [s.join()];
    prev.set(s.join(), '');
    while (q.length) {
      const k = q.shift()!;
      if (k === g.join()) break;
      const [i, j] = k.split(',').map(Number);
      const nb: [number, number, string][] = [[i + 1, j, this.ek(i, j, 'r')], [i - 1, j, this.ek(i - 1, j, 'r')], [i, j + 1, this.ek(i, j, 'd')], [i, j - 1, this.ek(i, j - 1, 'd')]];
      for (const [a, b, e] of nb) {
        if (a < 0 || b < 0 || a >= CW || b >= CH || this.edges.has(e) || prev.has(`${a},${b}`)) continue;
        prev.set(`${a},${b}`, k);
        q.push(`${a},${b}`);
      }
    }
    let k = g.join(), step = k;
    while (prev.get(k)) {
      step = k;
      k = prev.get(k)!;
    }
    const [a, b] = step.split(',').map(Number);
    return { x: -W / 2 + a * C + C / 2, z: -H / 2 + b * C + C / 2 };
  }

  private cpu(t: Tank, dt: number) {
    const none = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
    let foe: Tank | null = null, fd = 1e9;
    for (const o of this.tanks) if (o !== t && o.alive) {
      const d = Math.hypot(o.x - t.x, o.z - t.z);
      if (d < fd) { fd = d; foe = o; }
    }
    if (!foe) return none;
    t.d.think = (t.d.think ?? 0) - dt;
    if (this.los(t, foe)) {
      const want = Math.atan2(foe.x - t.x, foe.z - t.z) + (t.d.err ?? 0);
      if (t.d.think <= 0) {
        t.d.err = (Math.random() - 0.5) * 0.25;
        t.d.think = 0.6;
      }
      const d = angDiff(t.a, want);
      const fire = Math.abs(d) < 0.12 && Math.random() < dt * 3;
      return { x: Math.sin(want) * 0.3, y: Math.cos(want) * 0.3, a: fire, b: false, aP: fire, bP: false };
    }
    const nxt = this.cellPath(t, foe.x, foe.z);
    const dx = nxt.x - t.x, dz = nxt.z - t.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, y: dz / l, a: false, b: false, aP: false, bP: false };
  }

  results(): Result {
    const rk = rankBy(this.tanks, (t) => this.wins.get(t.p.key) ?? 0);
    return {
      title: L(`${rk[0].x.p.name} komandan terbaik!`, `${rk[0].x.p.name} is the top commander!`),
      rows: rk.map((r) => ({ p: r.x.p, v: L(`${this.wins.get(r.x.p.key) ?? 0} ronde`, `${this.wins.get(r.x.p.key) ?? 0} rounds`), place: r.place })),
    };
  }

  cover() {
    this.started = true;
    const ts = this.tanks;
    ts.forEach((t, i) => {
      t.tag.visible = false;
      t.x = [-1.2, 2.6, -4.6, 5.2, 0.4, -7][i % 6];
      t.z = [1.4, -0.6, -2.6, 2.8, -4, 3.5][i % 6];
      t.a = Math.atan2(ts[(i + 1) % ts.length].x - t.x, ts[(i + 1) % ts.length].z - t.z);
      t.g.position.set(t.x, 0, t.z);
      t.g.rotation.y = t.a;
    });
    for (const t of ts.slice(0, 2)) {
      t.cd = 0;
      this.fire(t);
    }
    for (const s of this.shells) {
      s.x += s.vx * 0.12;
      s.z += s.vz * 0.12;
      s.m.position.set(s.x, 0.52, s.z);
    }
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 40;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(-1.5, 4.6, 6.6), new THREE.Vector3(0.6, 0.3, 0.2));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'tank-labirin',
  min: 2,
  max: 8,
  cpu: true,
  countdown: true,
  opts: [{ k: 'target', label: L('Target', 'Target'), vals: [[3, L('3 ronde', '3 rounds')], [5, L('5 ronde', '5 rounds')]], d: 3 }],
  make: (ctx) => new TankGame(ctx),
};
export default def;
