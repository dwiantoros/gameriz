// Tarik Tambang: dua tim (Merah dan Putih) menarik tambang di atas kubangan lumpur di lapangan kampung. Di HP ada
// dua tombol besar KIRI dan KANAN: ketuk bergantian secepat mungkin, dan ketukan yang pas dengan aba-aba "TARIK!"
// bernilai lebih besar. Tim yang menyeret bendera tengah melewati garisnya menang tarikan; best of 3.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Person, outfitFor } from '../person';
import { bunting, flagPole, skyDome, tent, tree } from '../props';
import { Burst, FollowCam, crowdTexture, mesh, solid } from '../stage';
import { fabric, grass, mud } from '../tex';
import { esc, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';

const TEAM = [
  { name: L('Merah', 'Red'), color: '#dc2626', shirt: '#c81e1e' },
  { name: L('Putih', 'White'), color: '#e5e7eb', shirt: '#f2f2ee' },
];
const WIN = 2.4;
const BEAT = 0.5;

interface Puller { p: KPlayer; man: Person; team: 0 | 1; slot: number; pw: number; last: number; cpuT: number; z: number }

/** Tambang: tabung melengkung dengan tekstur serat terpilin. */
function ropeMesh(len: number) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9a66b';
  g.fillRect(0, 0, 64, 256);
  for (let y = -64; y < 256; y += 16) {
    g.strokeStyle = '#8e6f3e';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(64, y + 32);
    g.stroke();
    g.strokeStyle = '#e3c58e';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, y + 6);
    g.lineTo(64, y + 38);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, len * 3);
  t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.CylinderGeometry(0.035, 0.035, len, 10, 1);
  geo.rotateZ(Math.PI / 2);
  return mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
}

export function buildVillageField(ctx: GameCtx, scene: THREE.Scene, opts: { mudPit?: boolean } = {}) {
  const st = ctx.stage;
  skyDome(scene, '#3f7fd0', '#d6e6f2', '#a8b48a');
  scene.fog = new THREE.Fog('#d4e0e6', 35, 95);
  scene.environment = st.env('#7aa6d8', '#e9efe9', '#5a6a40');
  st.lights(scene, { sky: '#eaf4ff', ground: '#6a7a40', sun: '#fff2dc', sunI: 2.9, pos: [8, 20, 12], area: 14 });
  const gt = grass(9);
  gt.repeat.set(12, 12);
  const ground = mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }), false);
  scene.add(ground);
  if (opts.mudPit) {
    const mt = mud(5);
    mt.repeat.set(2, 1.5);
    const pit = mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: mt, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }), false);
    pit.scale.set(2.2, 1, 1.6);
    pit.position.y = 0.015;
    scene.add(pit);
  }
  // umbul-umbul, tenda, pohon, penonton
  for (const z of [-7, 7]) {
    for (let i = -2; i <= 2; i++) {
      if (z > 0 && Math.abs(i) < 1) continue; // baris depan: jangan ada tiang di depan kamera
      const fp = flagPole(6.5);
      fp.position.set(i * 6, 0, z);
      scene.add(fp);
    }
  }
  scene.add(bunting(new THREE.Vector3(-12, 5.2, -7), new THREE.Vector3(12, 5.2, -7), 30));
  scene.add(bunting(new THREE.Vector3(-12, 5.2, 7), new THREE.Vector3(12, 5.2, 7), 30));
  const t1 = tent(6, 4, '#2563eb');
  t1.position.set(-9, 0, -11);
  scene.add(t1);
  const t2 = tent(6, 4, '#16a34a');
  t2.position.set(9, 0, -11);
  scene.add(t2);
  for (let i = 0; i < 12; i++) {
    const tr = tree(500 + i, 1.2 + (i % 3) * 0.2);
    tr.position.set(-26 + i * 4.8, 0, -17 - (i % 2) * 3);
    scene.add(tr);
  }
  const crowd = mesh(new THREE.PlaneGeometry(26, 2.2), new THREE.MeshStandardMaterial({ map: crowdTexture(7), transparent: true, alphaTest: 0.1, roughness: 1 }), false);
  crowd.position.set(0, 1.1, -9);
  scene.add(crowd);
  // bangku bambu penonton
  const bench = mesh(new THREE.BoxGeometry(24, 0.1, 0.5), solid('#b89a5e', 0.8));
  bench.position.set(0, 0.45, -8.6);
  scene.add(bench);
}

class Tambang implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(38);
  cam = this.fc.cam;
  done = false;
  private ps: Puller[] = [];
  private rope: THREE.Mesh;
  private flag: THREE.Mesh;
  private pos = 0;
  private vel = 0;
  private t = 0;
  private beatT = 0;
  private started = false;
  private score = [0, 0];
  private round = 0;
  private bestOf: number;
  private wait = 0;
  private fx: Burst;
  private level: number;

  constructor(private ctx: GameCtx) {
    buildVillageField(ctx, this.scene, { mudPit: true });
    this.rope = ropeMesh(20);
    this.rope.position.y = 1.0;
    this.scene.add(this.rope);
    this.flag = mesh(new THREE.PlaneGeometry(0.35, 0.5), new THREE.MeshStandardMaterial({ map: fabric('#d0202b', 3), side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.position.set(0, 0.75, 0);
    this.scene.add(this.flag);
    // garis kapur tiap tim
    for (const sx of [-1, 1]) {
      const line = mesh(new THREE.PlaneGeometry(0.12, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f5f5f0', roughness: 0.9 }), false);
      line.position.set(sx * WIN, 0.02, 0);
      this.scene.add(line);
    }
    this.fx = new Burst(this.scene);
    const counts = [0, 0];
    for (const p of ctx.players) {
      const team = p.team;
      const slot = counts[team]++;
      const man = new Person({ ...outfitFor(TEAM[team].shirt, p.idx), shirt: TEAM[team].shirt, trim: TEAM[team].color }, p.idx * 5 + (p.cpu ? 11 : 2), ctx.stage.quality.shadows);
      man.setTag(p.name, p.color);
      man.pose = 'pull';
      this.scene.add(man.root);
      this.ps.push({ p, man, team, slot, pw: 0, last: -1, cpuT: Math.random() * 0.2, z: slot % 2 ? 0.17 : -0.17 });
    }
    this.bestOf = ctx.mini ? 1 : ctx.opt('bo') || 3;
    this.level = ctx.opt('cpu') ?? 1;
    this.fc.set(new THREE.Vector3(0, 4.2, 10.5), new THREE.Vector3(0, 1, 0));
    this.newPull();
  }

  private newPull() {
    this.round++;
    this.pos = 0;
    this.vel = 0;
    this.started = false;
    this.wait = 0;
    for (const u of this.ps) {
      u.pw = 0;
      u.man.pose = 'pull';
      this.ctx.ui(u.p, { k: 'tap', btn: [L('KIRI', 'LEFT'), L('KANAN', 'RIGHT')], head: L(`Tim ${TEAM[u.team].name} · Tarikan ${this.round}`, `${TEAM[u.team].name} team · Pull ${this.round}`), hint: L('Ketuk KIRI-KANAN bergantian. Pas aba-aba TARIK = lebih kuat!', 'Tap LEFT-RIGHT alternately. On the PULL beat = stronger!') });
    }
    this.ctx.countdown(() => {
      this.started = true;
      this.beatT = 0;
      this.ctx.audio.whistle();
    });
  }

  onPad(p: KPlayer, m: any) {
    if (m.t !== 'tp' || !this.started || this.wait > 0) return;
    const u = this.ps.find((x) => x.p === p);
    if (!u) return;
    this.tap(u, +m.i);
  }

  private tap(u: Puller, i: number) {
    const alt = i !== u.last;
    u.last = i;
    const phase = this.beatT % BEAT;
    const onBeat = phase < 0.11 || phase > BEAT - 0.09;
    u.pw += (alt ? 1 : 0.35) * (onBeat ? 1.5 : 1);
    if (onBeat && !u.p.cpu && alt) this.ctx.buzz(u.p, 12);
  }

  update(dt: number) {
    const ctx = this.ctx;
    this.t += dt;
    if (this.started && this.wait <= 0) {
      const prevBeat = Math.floor(this.beatT / BEAT);
      this.beatT += dt;
      if (Math.floor(this.beatT / BEAT) !== prevBeat) ctx.audio.drum();
      // CPU dan demo mengetuk
      for (const u of this.ps) {
        if (!(u.p.cpu || ctx.demo)) continue;
        u.cpuT -= dt;
        if (u.cpuT <= 0) {
          const rate = [4.2, 5.6, 7][this.level] ?? 5.6;
          u.cpuT = 1 / (rate * (0.8 + Math.random() * 0.4));
          this.tap(u, u.last === 0 ? 1 : 0);
        }
      }
      const force = [0, 0];
      const n = [0, 0];
      for (const u of this.ps) {
        u.pw *= Math.exp(-dt / 0.6);
        force[u.team] += u.pw;
        n[u.team]++;
      }
      // tim lebih kecil tidak terlalu dirugikan: kekuatan dinormalisasi n^0.75
      const f0 = force[0] / Math.max(1, n[0]) ** 0.25, f1 = force[1] / Math.max(1, n[1]) ** 0.25;
      this.vel += (f1 - f0) * 0.11 * dt;
      this.vel *= Math.exp(-dt * 2.2);
      this.pos += this.vel * dt;
      if (Math.abs(this.pos) >= WIN) {
        const w = this.pos > 0 ? 1 : 0;
        this.score[w]++;
        this.wait = 3.2;
        ctx.audio.whistle();
        ctx.audio.cheer();
        this.fx.emit(new THREE.Vector3(w ? -1.6 : 1.6, 0.2, 0), { n: 24, tex: glowMud(), color: '#5a4029', speed: 2.4, up: 1.3, size: 0.25, life: 0.9, g: 9 });
        ctx.flash(L(`Tim ${TEAM[w].name} menang tarikan!`, `${TEAM[w].name} team wins the pull!`), 'good', 2400);
        for (const u of this.ps) {
          u.man.pose = u.team === w ? 'cheer' : 'fall';
          ctx.buzz(u.p, u.team === w ? [60, 40, 160] : 250);
        }
      }
    }
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const need = Math.ceil(this.bestOf / 2);
        if (!ctx.demo && (this.score[0] >= need || this.score[1] >= need)) this.done = true;
        else {
          if (ctx.demo && (this.score[0] >= need || this.score[1] >= need)) this.score = [0, 0];
          this.newPull();
        }
      }
    }
    // posisi pemain & tambang
    for (const u of this.ps) {
      const sx = u.team === 0 ? -1 : 1;
      const x = this.pos + sx * (1.5 + u.slot * 0.95);
      const tug = this.started && this.wait <= 0 ? Math.min(0.12, u.pw * 0.02) : 0;
      u.man.root.position.set(x + sx * tug, 0, u.z);
      u.man.root.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      if (u.man.pose === 'fall') {
        u.man.root.position.x = this.pos * 0.5 + sx * (0.8 + u.slot * 0.95);
        u.man.root.rotation.y += Math.PI;
      }
      u.man.update(dt);
    }
    this.rope.position.x = this.pos;
    this.flag.position.x = this.pos;
    this.flag.rotation.y = Math.sin(this.t * 3) * 0.3;
    this.fx.update(dt);
    this.fc.update(dt, new THREE.Vector3(this.pos * 0.4, 4.2, 10.5), new THREE.Vector3(this.pos * 0.4, 1, 0), 2);
    if (!ctx.demo) this.hud();
  }

  private hud() {
    const phase = (this.beatT % BEAT) / BEAT;
    const beat = this.started && this.wait <= 0 && (phase < 0.22 || phase > 0.82);
    const pct = 50 + (this.pos / WIN) * 50;
    const names = (team: 0 | 1) => this.ps.filter((u) => u.team === team).map((u) => esc(u.p.name)).join(', ');
    this.ctx.hud.innerHTML = `<div class="ph-top"><div class="ph-score"><span style="--tc:${TEAM[0].color};color:#fff">${this.score[0]}</span><small>${L(`Best of ${this.bestOf}`, `Best of ${this.bestOf}`)}</small><span style="--tc:${TEAM[1].color}">${this.score[1]}</span></div></div>
      <div class="ph-bottom"><div style="display:flex;justify-content:space-between;gap:20px;font-size:0.8em"><span style="color:#ff8a8a">${L('Tim Merah', 'Red team')}: ${names(0)}</span><span>${L('Tim Putih', 'White team')}: ${names(1)}</span></div>
      <div class="ph-bar" style="width:min(640px,70vw);position:relative;background:linear-gradient(90deg,#dc2626 0 18%,rgba(0,0,0,.45) 18% 82%,#e5e7eb 82%)"><i style="position:absolute;left:calc(${pct.toFixed(1)}% - 6px);width:12px;background:#ffd166;box-shadow:0 0 10px #ffd166"></i></div>
      <p style="margin:6px 0 0;font-size:1.6em;color:${beat ? '#ffd166' : 'rgba(255,255,255,.35)'}">${L('TARIK!', 'PULL!')}</p></div>`;
  }

  results(): Result {
    const w = this.score[1] > this.score[0] ? 1 : 0;
    return {
      title: L(`Tim ${TEAM[w].name} juara tarik tambang!`, `${TEAM[w].name} team wins the tug of war!`),
      rows: [...this.ps].sort((a, b) => (a.team === w ? 0 : 1) - (b.team === w ? 0 : 1)).map((u) => ({ p: u.p, v: L(`Tim ${TEAM[u.team].name}`, `${TEAM[u.team].name} team`), place: u.team === w ? 1 : 2 })),
      note: `${TEAM[0].name} ${this.score[0]} – ${this.score[1]} ${TEAM[1].name}`,
    };
  }

  cover() {
    this.started = true;
    this.wait = 1;
    this.pos = 0.6;
    for (const u of this.ps) {
      const sx = u.team === 0 ? -1 : 1;
      u.man.pose = 'pull';
      u.man.root.position.set(this.pos + sx * (1.5 + u.slot * 0.95), 0, u.z);
      u.man.root.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      u.man.setTag(null);
      u.man.snap();
    }
    this.rope.position.x = this.flag.position.x = this.pos;
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 42;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(0.6, 1.6, 6.4), new THREE.Vector3(-0.4, 1.0, 0));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

let mudTex: THREE.Texture | null = null;
function glowMud() {
  if (mudTex) return mudTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 12, 0, Math.PI * 2);
  g.fill();
  mudTex = new THREE.CanvasTexture(c);
  return mudTex;
}

const def: KitDef = {
  slug: 'tarik-tambang',
  min: 2,
  max: 16,
  cpu: true,
  teams: true,
  opts: [
    { k: 'bo', label: 'Best of', vals: [[1, '1'], [3, '3'], [5, '5']], d: 3 },
    { k: 'cpu', label: L('Level CPU', 'CPU level'), vals: [[0, L('Santai', 'Easy')], [1, 'Normal'], [2, L('Kuat', 'Strong')]], d: 1 },
  ],
  make: (ctx) => new Tambang(ctx),
};
export default def;
