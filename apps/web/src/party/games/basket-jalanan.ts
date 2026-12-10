// Basket Jalanan: 3 lawan 3 di lapangan aspal setengah lapangan dengan satu ring, ala streetball kampung kota.
// Stik untuk bergerak, A untuk OPER (atau REBUT saat bertahan), B untuk TEMBAK. Tembakan dari luar garis lengkung
// bernilai 2, dari dalam 1. Peluang masuk turun dengan jarak dan penjagaan lawan. Siapa duluan mencapai target menang.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Person, outfitFor } from '../person';
import { house, lampPost, skyDome, tree } from '../props';
import { Burst, FollowCam, crowdTexture, mesh, solid } from '../stage';
import { brick, cached, cnv, rng, shade, toTex } from '../tex';
import { collide, cpuSeek, drive, integrate, type Body } from '../arena';
import { clamp, rand, type GameCtx, type Input, type KitDef, type KitGame, type KPlayer, type Result } from '../types';

const TEAM = [
  { name: L('Merah', 'Red'), color: '#dc2626', shirt: '#b91c1c', shorts: '#7f1d1d' },
  { name: L('Putih', 'White'), color: '#e5e7eb', shirt: '#f1f1ee', shorts: '#d4d4d4' },
];
const W = 7.5; // setengah lebar
const BASE = -7; // garis belakang
const TOP = 4; // batas atas lapangan
const RIM = new THREE.Vector3(0, 3.05, -5.35);
const ARC = 6.75;
const CHECK = new THREE.Vector3(0, 0, 2.4);
const G = 9.8;

type BallState = 'held' | 'pass' | 'shot' | 'loose' | 'dead';

function courtTex() {
  return cached('streetcourt', () => {
    const PX = 100; // px per meter
    const w = 15 * PX, h = 11 * PX;
    const [c, g] = cnv(w, h);
    const r = rng(77);
    g.fillStyle = '#4a4d52';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60000; i++) {
      const v = 50 + r() * 60;
      g.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + r() * 0.3})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(20,20,22,${0.05 + r() * 0.1})`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 30 + r() * 120, 20 + r() * 80, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // retakan aspal
    g.strokeStyle = 'rgba(15,15,15,0.45)';
    g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (r() - 0.5) * 60;
        y += (r() - 0.5) * 60;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    const X = (x: number) => (x + W) * PX, Y = (z: number) => (z - BASE) * PX;
    // area cat (paint) biru
    g.fillStyle = 'rgba(37,99,235,0.55)';
    g.fillRect(X(-2.45), Y(BASE), 4.9 * PX, 5.8 * PX);
    g.fillStyle = 'rgba(220,38,38,0.35)';
    g.beginPath();
    g.arc(X(0), Y(CHECK.z + 0.6), 1.8 * PX, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(245,245,240,0.88)';
    g.lineWidth = 0.06 * PX;
    g.strokeRect(X(-W) + 4, Y(BASE) + 4, 15 * PX - 8, 11 * PX - 8);
    g.strokeRect(X(-2.45), Y(BASE), 4.9 * PX, 5.8 * PX);
    g.beginPath();
    g.arc(X(0), Y(BASE + 5.8), 1.8 * PX, 0, Math.PI * 2);
    g.stroke();
    // garis tembakan 2 angka
    const hz = RIM.z;
    const side = Math.sqrt(ARC * ARC - 6.6 * 6.6);
    g.beginPath();
    g.moveTo(X(-6.6), Y(BASE));
    g.lineTo(X(-6.6), Y(hz + side));
    g.arc(X(0), Y(hz), ARC * PX, Math.PI - Math.asin(side / ARC), Math.asin(side / ARC), true);
    g.lineTo(X(6.6), Y(BASE));
    g.stroke();
    // noda cat terkelupas
    for (let i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(74,77,82,0.7)';
      g.fillRect(r() * w, r() * h, 2 + r() * 5, 2 + r() * 4);
    }
    return toTex(c, false);
  });
}

function ballTex() {
  return cached('bball', () => {
    const [c, g] = cnv(512, 256);
    const r = rng(9);
    g.fillStyle = '#d8661f';
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(120,50,10,0.25)' : 'rgba(255,170,90,0.2)';
      g.fillRect(r() * 512, r() * 256, 2, 2);
    }
    g.strokeStyle = '#1a1210';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 128);
    g.lineTo(512, 128);
    for (const x of [128, 384]) {
      g.moveTo(x, 0);
      g.lineTo(x, 256);
    }
    g.stroke();
    for (const x0 of [0, 256]) {
      g.beginPath();
      for (let y = 0; y <= 256; y += 4) {
        const x = x0 + 128 + Math.sin((y / 256) * Math.PI) * 90 * (x0 ? 1 : -1) * 0.9;
        y ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    return toTex(c, false);
  });
}

function fenceTex() {
  return cached('chainlink', () => {
    const [c, g] = cnv(128, 128);
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(190,196,200,0.95)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(128, 128);
    g.moveTo(128, 0);
    g.lineTo(0, 128);
    g.moveTo(-64, 0);
    g.lineTo(64, 128);
    g.moveTo(64, 0);
    g.lineTo(192, 128);
    g.moveTo(64, 0);
    g.lineTo(-64, 128);
    g.moveTo(192, 0);
    g.lineTo(64, 128);
    g.stroke();
    const t = toTex(c, true);
    return t;
  });
}

function netMesh() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector2(0.23 - t * 0.09, -t * 0.42));
  }
  const geo = new THREE.LatheGeometry(pts, 16);
  const [c, g] = cnv(128, 128);
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#f4f4f4';
  g.lineWidth = 4;
  g.beginPath();
  for (let i = -128; i < 256; i += 32) {
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.moveTo(i + 128, 0);
    g.lineTo(i, 128);
  }
  g.stroke();
  const t = toTex(c, true);
  t.repeat.set(4, 1);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }));
}

export function buildStreetCourt(ctx: GameCtx, scene: THREE.Scene) {
  const st = ctx.stage;
  skyDome(scene, '#3e78c9', '#e9d9c2', '#7a7468', 0.5);
  scene.fog = new THREE.Fog('#d9d0c2', 30, 80);
  scene.environment = st.env('#7aa1d0', '#efe2cf', '#4a463e');
  st.lights(scene, { sky: '#ffeedd', ground: '#5a5048', sun: '#ffe2bf', sunI: 3.0, pos: [-10, 16, 9], area: 13 });
  const ct = courtTex();
  const court = mesh(new THREE.PlaneGeometry(15, 11).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.92 }), false);
  court.position.set(0, 0, (BASE + TOP) / 2);
  scene.add(court);
  const side = mesh(new THREE.PlaneGeometry(70, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#57585a', roughness: 0.95 }), false);
  side.position.y = -0.01;
  scene.add(side);
  // tiang ring, papan pantul, ring, jaring
  const pole = mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 12), solid('#1f3b63', 0.45, 0.6));
  pole.position.set(0, 1.8, BASE - 0.55);
  scene.add(pole);
  const arm = mesh(new THREE.BoxGeometry(0.12, 0.12, 1.05), solid('#1f3b63', 0.45, 0.6));
  arm.position.set(0, 3.45, BASE - 0.05);
  scene.add(arm);
  const board = mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), new THREE.MeshPhysicalMaterial({ color: '#f2f6f8', roughness: 0.1, transmission: 0.55, thickness: 0.05, clearcoat: 1 }));
  board.position.set(0, 3.45, RIM.z - 0.4);
  scene.add(board);
  const sq = mesh(new THREE.BoxGeometry(0.59, 0.45, 0.01), new THREE.MeshBasicMaterial({ color: '#e0563a', wireframe: true }), false, false);
  sq.position.set(0, 3.3, RIM.z - 0.37);
  scene.add(sq);
  const rim = mesh(new THREE.TorusGeometry(0.23, 0.012, 8, 32).rotateX(Math.PI / 2), solid('#e2531f', 0.35, 0.6));
  rim.position.copy(RIM);
  scene.add(rim);
  const net = netMesh();
  net.position.copy(RIM);
  scene.add(net);
  // pagar kawat keliling
  const ft = fenceTex();
  const fmat = new THREE.MeshStandardMaterial({ map: ft, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.7 });
  const postM = solid('#7a8088', 0.35, 0.8);
  const fenceSide = (len: number, x: number, z: number, ry: number) => {
    const t = ft.clone();
    t.needsUpdate = true;
    t.repeat.set(len / 0.35, 3.2 / 0.35);
    const f = mesh(new THREE.PlaneGeometry(len, 3.2), fmat.clone(), false, false);
    (f.material as THREE.MeshStandardMaterial).map = t;
    f.position.set(x, 1.6, z);
    f.rotation.y = ry;
    scene.add(f);
    for (let i = 0; i <= Math.round(len / 3); i++) {
      const p = mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.3, 8), postM);
      const o = -len / 2 + (i * len) / Math.round(len / 3);
      p.position.set(x + Math.cos(ry) * o, 1.65, z - Math.sin(ry) * o);
      scene.add(p);
    }
  };
  fenceSide(17, 0, BASE - 1.2, 0);
  fenceSide(13, -W - 1, (BASE + TOP) / 2 - 0.2, Math.PI / 2);
  fenceSide(13, W + 1, (BASE + TOP) / 2 - 0.2, Math.PI / 2);
  // tembok bata bermural dan rumah-rumah di belakang
  const wall = mesh(new THREE.BoxGeometry(26, 4.5, 0.4), new THREE.MeshStandardMaterial({ map: brick('#8c4a34', 31), roughness: 0.9 }));
  (wall.material as THREE.MeshStandardMaterial).map!.repeat.set(9, 1.6);
  wall.position.set(0, 2.25, BASE - 4);
  scene.add(wall);
  const mural = mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshStandardMaterial({ map: muralTex(), roughness: 0.85, transparent: true }), false);
  mural.position.set(-4, 2.4, BASE - 3.79);
  scene.add(mural);
  const houses: [number, number, string, number][] = [[-16, -14, '#e2d3b5', 0], [-8, -16, '#c7d6d2', 1], [3, -15, '#e7c9a7', 2], [13, -14, '#d4d9c4', 3]];
  for (const [x, z, col, s] of houses) {
    const h = house(7, 5 + (s % 2) * 3, 6, col, 40 + s, s === 2);
    h.position.set(x, 0, z);
    scene.add(h);
  }
  for (let i = 0; i < 5; i++) {
    const tr = tree(600 + i, 1.3);
    tr.position.set(-14 + i * 7, 0, BASE - 6.5 - (i % 2) * 2);
    scene.add(tr);
  }
  for (const x of [-W - 2.2, W + 2.2]) {
    for (const z of [BASE + 1, TOP - 1]) {
      const lp = lampPost(false);
      lp.position.set(x, 0, z);
      scene.add(lp);
    }
  }
  // penonton di pinggir lapangan
  for (const sx of [-1, 1]) {
    const cr = mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshStandardMaterial({ map: crowdTexture(20 + sx), transparent: true, alphaTest: 0.1, roughness: 1 }), false);
    cr.position.set(sx * (W + 2.6), 0.95, -1.5);
    cr.rotation.y = -sx * Math.PI / 2;
    scene.add(cr);
  }
}

function muralTex() {
  return cached('mural', () => {
    const [c, g] = cnv(1024, 300);
    const r = rng(5);
    g.clearRect(0, 0, 1024, 300);
    const cols = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#f4f4f4'];
    for (let i = 0; i < 26; i++) {
      g.fillStyle = cols[i % cols.length];
      g.globalAlpha = 0.75;
      g.beginPath();
      g.ellipse(r() * 1024, 60 + r() * 180, 40 + r() * 120, 30 + r() * 60, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.font = '900 150px system-ui, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 14;
    g.strokeStyle = '#111';
    g.strokeText('STREET', 512, 210);
    g.fillStyle = '#fff6d6';
    g.fillText('STREET', 512, 210);
    return toTex(c, false);
  });
}

interface Baller extends Body {
  team: 0 | 1;
  shootT: number;
  stealCd: number;
  hold: number;
  pts: number;
}

class Basket implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(42);
  cam = this.fc.cam;
  done = false;
  private bs: Baller[] = [];
  private ball: THREE.Mesh;
  private bstate: BallState = 'dead';
  private holder: Baller | null = null;
  private lastTouch: Baller | null = null;
  private bp = new THREE.Vector3();
  private bv = new THREE.Vector3();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private ft = 0;
  private fdur = 1;
  private shotMade = false;
  private shotPts = 1;
  private passTo: Baller | null = null;
  private score = [0, 0];
  private target: number;
  private time: number;
  private started = false;
  private wait = 0;
  private nextTeam: 0 | 1 = 0;
  private fx: Burst;
  private t = 0;
  private level: number;

  constructor(private ctx: GameCtx) {
    buildStreetCourt(ctx, this.scene);
    this.fx = new Burst(this.scene);
    const counts = [0, 0];
    for (const p of ctx.players) {
      const team = p.team;
      const slot = counts[team]++;
      const T = TEAM[team];
      const man = new Person({ ...outfitFor(T.shirt, p.idx), shirt: T.shirt, trim: shade(T.shirt, 0.6), shorts: T.shorts, socks: '#f4f4f4' }, p.idx * 5 + (p.cpu ? 11 : 2), ctx.stage.quality.shadows);
      man.setTag(p.name, p.color);
      this.scene.add(man.root);
      this.bs.push({ p, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, r: 0.38, face: 0, alive: true, dashCd: 0, dashT: 0, stun: 0, man, d: { slot }, team, shootT: 0, stealCd: 0, hold: 0, pts: 0 });
    }
    this.ball = mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.65 }));
    this.scene.add(this.ball);
    this.target = ctx.mini ? 3 : ctx.opt('target') || 11;
    this.time = ctx.mini ? 60 : (ctx.opt('time') || 5) * 60;
    this.level = ctx.opt('cpu') ?? 1;
    this.nextTeam = Math.random() < 0.5 ? 0 : 1;
    for (const b of this.bs) {
      this.ctx.ui(b.p, { k: 'stick', a: L('OPER / REBUT', 'PASS / STEAL'), b: L('TEMBAK', 'SHOOT'), head: L(`Tim ${TEAM[b.team].name}`, `${TEAM[b.team].name} team`), hint: L('Tembak dari luar garis lengkung = 2 angka.', 'Shots from beyond the arc = 2 points.') });
    }
    this.fc.set(new THREE.Vector3(0, 7.5, 11), new THREE.Vector3(0, 1, -2));
    this.checkBall(true);
  }

  /** Bola diberikan ke tim yang menyerang di titik atas; semua pemain kembali ke posisi. */
  private checkBall(first = false) {
    const off = this.nextTeam;
    for (const b of this.bs) {
      const s = b.d.slot as number;
      const lane = [0, -3.2, 3.2, -1.6, 1.6, 0][s % 6];
      if (b.team === off) {
        b.x = lane;
        b.z = s === 0 ? CHECK.z : 0.4 + (s % 2) * 0.6;
      } else {
        b.x = lane * 0.8;
        b.z = s === 0 ? CHECK.z - 1.4 : -1.4;
      }
      b.vx = b.vz = 0;
      b.face = b.team === off ? Math.PI : 0;
      b.man.pose = 'idle';
    }
    const carrier = this.bs.find((b) => b.team === off && b.d.slot === 0) ?? this.bs.find((b) => b.team === off) ?? this.bs[0];
    this.give(carrier);
    this.wait = 0;
    if (first) {
      this.ctx.countdown(() => {
        this.started = true;
        this.ctx.audio.whistle();
      });
    }
  }

  private give(b: Baller) {
    this.holder = b;
    this.lastTouch = b;
    this.bstate = 'held';
    b.hold = 0;
  }

  onPad() {}

  private shoot(b: Baller) {
    const dx = b.x - RIM.x, dz = b.z - RIM.z;
    const d = Math.hypot(dx, dz);
    let p = d < 1.3 ? 0.88 : clamp(0.9 - d * 0.065, 0.2, 0.85);
    let contest = 99;
    for (const o of this.bs) if (o.team !== b.team) contest = Math.min(contest, Math.hypot(o.x - b.x, o.z - b.z));
    if (contest < 1.4) p *= 0.5 + (contest / 1.4) * 0.45;
    if (Math.hypot(b.vx, b.vz) > 3) p *= 0.85;
    this.shotMade = Math.random() < p;
    this.shotPts = d > ARC ? 2 : 1;
    this.bstate = 'shot';
    this.holder = null;
    this.lastTouch = b;
    this.from.set(b.x + Math.sin(b.face) * 0.2, 2.3, b.z + Math.cos(b.face) * 0.2);
    this.to.copy(RIM).add(this.shotMade ? new THREE.Vector3(0, 0.05, 0) : new THREE.Vector3(rand(-0.3, 0.3), 0.08, rand(-0.25, 0.25)));
    this.ft = 0;
    this.fdur = 0.7 + d * 0.06;
    b.shootT = 0.55;
    b.man.pose = 'shoot';
    b.face = Math.atan2(-dx, -dz);
    this.ctx.audio.whoosh();
  }

  private pass(b: Baller, inp: Input) {
    const mates = this.bs.filter((o) => o !== b && o.team === b.team);
    if (!mates.length) return;
    const dirx = Math.hypot(inp.x, inp.y) > 0.3 ? inp.x : Math.sin(b.face), dirz = Math.hypot(inp.x, inp.y) > 0.3 ? inp.y : Math.cos(b.face);
    let best = mates[0], bs = -Infinity;
    for (const m of mates) {
      const dx = m.x - b.x, dz = m.z - b.z, d = Math.hypot(dx, dz) || 1;
      const s = (dx * dirx + dz * dirz) / d - d * 0.05;
      if (s > bs) {
        bs = s;
        best = m;
      }
    }
    this.bstate = 'pass';
    this.passTo = best;
    this.holder = null;
    this.lastTouch = b;
    this.from.copy(this.bp);
    this.ft = 0;
    this.fdur = clamp(Math.hypot(best.x - b.x, best.z - b.z) / 11, 0.18, 0.6);
    this.ctx.audio.bounce();
  }

  private trySteal(b: Baller) {
    const h = this.holder;
    if (!h || h.team === b.team || b.stealCd > 0) return;
    b.stealCd = 0.9;
    const d = Math.hypot(h.x - b.x, h.z - b.z);
    if (d < 1.1 && Math.random() < (h.hold < 0.6 ? 0.15 : 0.38)) {
      this.give(b);
      this.ctx.audio.thud(0.4);
      this.ctx.buzz(h.p, 160);
      this.ctx.buzz(b.p, [30, 30, 30]);
      this.ctx.flash(L(`${b.p.name} merebut bola!`, `${b.p.name} steals it!`), '', 1100);
    }
  }

  update(dt: number) {
    const ctx = this.ctx;
    this.t += dt;
    if (this.started && this.wait <= 0) {
      this.time -= dt;
      if (this.time <= 0) {
        if (this.score[0] !== this.score[1] || ctx.demo) this.end();
        else if (this.time < -0.01 && this.target > Math.max(...this.score) + 1) this.target = Math.max(...this.score) + 1; // seri: angka berikutnya menang
      }
    }
    for (const b of this.bs) {
      b.stealCd = Math.max(0, b.stealCd - dt);
      b.shootT = Math.max(0, b.shootT - dt);
      if (this.holder === b) b.hold += dt;
      let inp: Input = this.started && this.wait <= 0 ? ctx.input(b.p) : { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
      if ((b.p.cpu || ctx.demo) && this.started && this.wait <= 0) inp = this.cpu(b);
      if (this.started && this.wait <= 0) {
        if (this.holder === b) {
          if (inp.bP && b.hold > 0.15) this.shoot(b);
          else if (inp.aP && b.hold > 0.15) this.pass(b, inp);
        } else if (inp.aP) this.trySteal(b);
      }
      drive(b, b.shootT > 0 ? { x: 0, y: 0, a: false, b: false, aP: false, bP: false } : inp, dt, { speed: this.holder === b ? 4.4 : 5, accel: 26, friction: 7 });
    }
    collide(this.bs, undefined, 0.6);
    for (const b of this.bs) {
      integrate(b, dt);
      b.x = clamp(b.x, -W - 0.6, W + 0.6);
      b.z = clamp(b.z, BASE - 0.6, TOP + 0.6);
      b.man.root.position.set(b.x, 0, b.z);
      if (b.shootT > 0) b.man.pose = 'shoot';
      else if (b.man.pose !== 'cheer' && b.man.pose !== 'sad') b.man.pose = this.holder === b ? 'dribble' : b.man.speed > 0.15 ? 'run' : 'idle';
      b.man.update(dt);
    }
    this.updateBall(dt);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        for (const b of this.bs) b.man.pose = 'idle';
        if (this.score[0] >= this.target || this.score[1] >= this.target) {
          if (ctx.demo) {
            this.score = [0, 0];
            this.checkBall();
          } else this.done = true;
        } else this.checkBall();
      }
    }
    this.fx.update(dt);
    const f = this.holder ?? { x: this.bp.x, z: this.bp.z };
    this.fc.update(dt, new THREE.Vector3(f.x * 0.45, 7.2, Math.max(f.z, -3) + 9.5), new THREE.Vector3(f.x * 0.55, 1.1, f.z * 0.5 - 2.4), 2.4);
    if (!ctx.demo) this.hud();
  }

  private updateBall(dt: number) {
    const st = this.bstate;
    if (st === 'held' && this.holder) {
      const h = this.holder;
      const bounce = Math.abs(Math.sin(this.t * 8.5 + h.p.idx));
      this.bp.set(h.x + Math.sin(h.face + 0.5) * 0.38, 0.13 + bounce * 0.72, h.z + Math.cos(h.face + 0.5) * 0.38);
      if (bounce < 0.08 && this.t % 0.37 < dt) this.ctx.audio.bounce();
    } else if (st === 'pass' && this.passTo) {
      this.ft += dt / this.fdur;
      const tgt = new THREE.Vector3(this.passTo.x, 1.2, this.passTo.z);
      this.bp.lerpVectors(this.from, tgt, Math.min(1, this.ft));
      this.bp.y += Math.sin(Math.min(1, this.ft) * Math.PI) * 0.4;
      // operan bisa dipotong lawan yang berada di jalur
      for (const o of this.bs) {
        if (o.team === this.lastTouch?.team) continue;
        if (Math.hypot(o.x - this.bp.x, o.z - this.bp.z) < 0.45 && Math.random() < 0.08) {
          this.give(o);
          this.ctx.flash(L(`${o.p.name} memotong operan!`, `${o.p.name} intercepts!`), '', 1100);
          return this.placeBall();
        }
      }
      if (this.ft >= 1) this.give(this.passTo);
    } else if (st === 'shot') {
      this.ft += dt / this.fdur;
      const k = Math.min(1, this.ft);
      this.bp.lerpVectors(this.from, this.to, k);
      this.bp.y += Math.sin(k * Math.PI) * (1.6 + this.fdur * 0.6);
      if (k >= 1) {
        if (this.shotMade) {
          const sh = this.lastTouch!;
          this.score[sh.team] += this.shotPts;
          sh.pts += this.shotPts;
          this.ctx.audio.swish();
          this.ctx.audio.cheer();
          this.ctx.flash(this.shotPts === 2 ? L(`${sh.p.name} — TEMBAKAN 2 ANGKA!`, `${sh.p.name} — 2-POINTER!`) : L(`${sh.p.name} mencetak angka!`, `${sh.p.name} scores!`), 'good', 1500);
          for (const b of this.bs) {
            b.man.pose = b.team === sh.team ? 'cheer' : 'sad';
            this.ctx.buzz(b.p, b.team === sh.team ? [40, 30, 90] : 120);
          }
          this.fx.emit(RIM, { n: 18, tex: confettiTex(), color: TEAM[sh.team].color, speed: 2, up: 1.5, size: 0.08, life: 1.4, g: 4 });
          this.bstate = 'dead';
          this.bv.set(0, -1, 0);
          this.bp.copy(RIM);
          this.nextTeam = sh.team === 0 ? 1 : 0;
          this.wait = 1.8;
        } else {
          this.ctx.audio.ping();
          this.bstate = 'loose';
          const a = Math.atan2(this.bp.x - RIM.x, this.bp.z - RIM.z) + rand(-0.9, 0.9);
          const s = rand(2, 3.6);
          this.bv.set(Math.sin(a) * s, rand(2.2, 3.4), Math.abs(Math.cos(a)) * s);
          this.lastTouch = null;
        }
      }
    } else if (st === 'loose' || st === 'dead') {
      this.bv.y -= G * dt;
      this.bp.addScaledVector(this.bv, dt);
      if (this.bp.y < 0.12) {
        this.bp.y = 0.12;
        if (this.bv.y < -1) this.ctx.audio.bounce();
        this.bv.y = Math.abs(this.bv.y) * 0.62;
        this.bv.x *= 0.85;
        this.bv.z *= 0.85;
      }
      if (st === 'dead') {
        // bola jatuh lurus melewati jaring setelah masuk
        this.bp.x = RIM.x;
        this.bp.z = RIM.z;
        this.bv.x = this.bv.z = 0;
      }
      if (Math.abs(this.bp.x) > W + 0.9) this.bv.x = -this.bv.x * 0.5;
      if (this.bp.z < BASE - 1.1 || this.bp.z > TOP + 0.8) this.bv.z = -this.bv.z * 0.5;
      this.bp.x = clamp(this.bp.x, -W - 0.9, W + 0.9);
      this.bp.z = clamp(this.bp.z, BASE - 1.1, TOP + 0.8);
      if (st === 'loose' && this.bp.y < 1.9) {
        let best: Baller | null = null, bd = 0.7;
        for (const b of this.bs) {
          const d = Math.hypot(b.x - this.bp.x, b.z - this.bp.z);
          if (d < bd) {
            bd = d;
            best = b;
          }
        }
        if (best) this.give(best);
      }
    }
    this.placeBall();
  }

  private placeBall() {
    this.ball.position.copy(this.bp);
    this.ball.rotation.x += 0.15;
    this.ball.rotation.z += 0.05;
  }

  private cpu(b: Baller): Input {
    const lv = this.ctx.demo ? 1 : this.level;
    const none: Input = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
    const hasBall = this.holder === b;
    const offense = this.holder ? this.holder.team === b.team : false;
    const dRim = Math.hypot(b.x - RIM.x, b.z - RIM.z);
    if (this.bstate === 'loose') {
      // dua pemain terdekat dari tiap tim mengejar bola
      const mine = this.bs.filter((o) => o.team === b.team).sort((u, v) => Math.hypot(u.x - this.bp.x, u.z - this.bp.z) - Math.hypot(v.x - this.bp.x, v.z - this.bp.z));
      if (mine.indexOf(b) < 2) return cpuSeek(b, this.bp.x, this.bp.z, false, 0.05);
      return { ...cpuSeek(b, b.x * 0.5, 0, false, 0.2), x: 0, y: 0 };
    }
    if (hasBall) {
      let contest = 99;
      for (const o of this.bs) if (o.team !== b.team) contest = Math.min(contest, Math.hypot(o.x - b.x, o.z - b.z));
      const patience = [1.2, 2, 2.8][lv] ?? 2;
      const good = (dRim < 1.4) || (dRim < 5.8 && contest > 1.6) || (dRim > ARC && dRim < ARC + 0.8 && contest > 2.2 && lv > 0);
      if (b.hold > 0.4 && (good || b.hold > patience + 3)) return { ...none, bP: true };
      if (contest < 1 && b.hold > 0.6 && Math.random() < 0.03) return { ...none, aP: true };
      // menggiring menuju ring, menghindari penjaga terdekat
      const inp = cpuSeek(b, RIM.x + Math.sin(this.t * 0.7 + b.p.idx) * 1.5, RIM.z + 1.2, false, 0.3);
      return inp;
    }
    if (offense) {
      // cari ruang di sayap / sudut
      const s = b.d.slot as number;
      const spots = [[-4.6, -1.2], [4.6, -1.2], [-6, -5.5], [6, -5.5], [0, 1.2]];
      const [tx, tz] = spots[(s + b.team) % spots.length];
      const inp = cpuSeek(b, tx, tz, false, 0.3);
      if (Math.hypot(tx - b.x, tz - b.z) < 0.6) return none;
      return inp;
    }
    // bertahan: jaga lawan sesuai urutan slot, berdiri di antara lawan dan ring
    const opp = this.bs.filter((o) => o.team !== b.team);
    const mark = opp.find((o) => o.d.slot === b.d.slot) ?? opp[0];
    if (!mark) return none;
    const guardBall = this.holder === mark;
    const k = guardBall ? 0.85 : 1.6;
    const dx = RIM.x - mark.x, dz = RIM.z - mark.z, d = Math.hypot(dx, dz) || 1;
    const tx = mark.x + (dx / d) * k, tz = mark.z + (dz / d) * k;
    const inp = Math.hypot(tx - b.x, tz - b.z) < 0.25 ? { ...none } : cpuSeek(b, tx, tz, false, 0.1);
    if (guardBall && Math.hypot(mark.x - b.x, mark.z - b.z) < 1.1 && Math.random() < [0.01, 0.02, 0.035][lv]) inp.aP = true;
    return inp;
  }

  private end() {
    this.done = !this.ctx.demo;
    if (this.ctx.demo) {
      this.score = [0, 0];
      this.time = 300;
    }
  }

  private hud() {
    const t = Math.max(0, Math.ceil(this.time));
    const mm = Math.floor(t / 60), ss = t % 60;
    this.ctx.hud.innerHTML = `<div class="ph-top"><div class="ph-score"><span style="--tc:${TEAM[0].color};color:#fff">${this.score[0]}</span><small>${L(`Target ${this.target}`, `First to ${this.target}`)}</small><span style="--tc:${TEAM[1].color}">${this.score[1]}</span></div><span class="ph-timer${t < 20 ? ' is-low' : ''}">${mm}:${String(ss).padStart(2, '0')}</span></div>`;
  }

  results(): Result {
    const w = this.score[1] > this.score[0] ? 1 : 0;
    const rows = [...this.bs].sort((a, b) => (a.team === w ? 0 : 1) - (b.team === w ? 0 : 1) || b.pts - a.pts);
    return {
      title: L(`Tim ${TEAM[w].name} menang ${this.score[w]}–${this.score[1 - w]}!`, `${TEAM[w].name} team wins ${this.score[w]}–${this.score[1 - w]}!`),
      rows: rows.map((b) => ({ p: b.p, v: L(`Tim ${TEAM[b.team].name} · ${b.pts} angka`, `${TEAM[b.team].name} · ${b.pts} pts`), place: b.team === w ? 1 : 2 })),
    };
  }

  cover() {
    this.started = false;
    this.wait = 99;
    const pos: [number, number][] = [[0.6, -3.9], [-1.4, -2.6], [2.8, -1.8], [0.2, -4.6], [-2.2, -3.6], [3.4, -3.2]];
    const off = this.bs.filter((b) => b.team === 0), def = this.bs.filter((b) => b.team === 1);
    const order = [off[0], def[0], off[1], def[1], off[2], def[2]].filter(Boolean) as Baller[];
    order.forEach((b, i) => {
      const [x, z] = pos[i];
      b.x = x;
      b.z = z;
      b.face = b.team === 0 ? Math.atan2(RIM.x - x, RIM.z - z) : Math.atan2(off[0].x - x, off[0].z - z);
      b.man.root.position.set(x, i === 0 ? 0.35 : 0, z);
      b.man.root.rotation.y = b.face;
      b.man.pose = i === 0 ? 'shoot' : i === 1 ? 'shoot' : b.team === 0 ? 'run' : 'idle';
      b.man.speed = 0.5;
      b.man.setTag(null);
      for (let k = 0; k < 30; k++) b.man.update(0.03);
    });
    this.bstate = 'dead';
    this.bp.set(0.45, 3.0, -4.2);
    this.bv.set(0, 0, 0);
    this.ball.position.copy(this.bp);
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 40;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(3.6, 1.7, 1.6), new THREE.Vector3(-0.2, 2.3, -4.6));
  }

  dispose() {
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

let conf: THREE.Texture | null = null;
function confettiTex() {
  if (conf) return conf;
  const [c, g] = cnv(16, 16);
  g.fillStyle = '#fff';
  g.fillRect(2, 5, 12, 6);
  conf = toTex(c, false);
  return conf;
}

const def: KitDef = {
  slug: 'basket-jalanan',
  min: 2,
  max: 6,
  cpu: true,
  teams: true,
  opts: [
    { k: 'target', label: 'Target', vals: [[7, '7'], [11, '11'], [21, '21']], d: 11 },
    { k: 'time', label: L('Waktu', 'Time'), vals: [[3, '3 mnt'], [5, '5 mnt'], [8, '8 mnt']], d: 5 },
    { k: 'cpu', label: L('Level CPU', 'CPU level'), vals: [[0, L('Santai', 'Easy')], [1, 'Normal'], [2, L('Jago', 'Pro')]], d: 1 },
  ],
  make: (ctx) => new Basket(ctx),
};
export default def;
