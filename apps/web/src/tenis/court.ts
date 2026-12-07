// Arena Center Court Tennis: lapangan berukuran resmi (garis tunggal & ganda, kotak servis), permukaan hard court /
// rumput / tanah liat / indoor malam, net melengkung dengan pita putih, kursi wasit, papan iklan LED, tribun bertingkat
// dengan penonton (InstancedMesh, bertepuk/berdiri lewat shader), dan pencahayaan siang atau malam.
import * as THREE from 'three';
import * as X from '../kart/tex';
import { DW, HL, NET_C, NET_P, POST, SL, SW, netH } from './sim';
import { L } from '../lib/ui-lang';

export interface Look {
  id: string;
  court: string;
  apron: string;
  line: string;
  sky: string;
  night: boolean;
  /** garis-garis potongan rumput */
  stripes: boolean;
  grain: number;
}

export const LOOKS: Record<string, Look> = {
  hard: { id: 'hard', court: '#2f61a6', apron: '#3d8a5f', line: '#ffffff', sky: '#bcd8f0', night: false, stripes: false, grain: 0.05 },
  grass: { id: 'grass', court: '#4c9a3a', apron: '#4c9a3a', line: '#ffffff', sky: '#c5dcef', night: false, stripes: true, grain: 0.08 },
  clay: { id: 'clay', court: '#c2653b', apron: '#b85d35', line: '#f6f1e6', sky: '#cfe0ee', night: false, stripes: false, grain: 0.12 },
  night: { id: 'night', court: '#33378f', apron: '#1d2160', line: '#ffffff', sky: '#070914', night: true, stripes: false, grain: 0.05 },
};

export interface Quality {
  shadows: boolean;
  crowd: number;
  shadowSize: number;
}

function surfaceTex(base: string, grain: number, stripes: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  const r = X.rng(7);
  for (let i = 0; i < 9000; i++) {
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(255,255,255,${grain * r()})` : `rgba(0,0,0,${grain * 1.4 * r()})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  if (stripes) {
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.fillRect(0, 0, 256, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function netTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(30,30,30,1)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class Arena {
  group = new THREE.Group();
  private crowdU = { uTime: { value: 0 }, uExcite: { value: 0 } };
  private boardTex: THREE.Texture[] = [];
  private marks: { m: THREE.Mesh; t: number }[] = [];
  private markMat: THREE.MeshBasicMaterial;
  private markGeo = new THREE.CircleGeometry(0.09, 14).rotateX(-Math.PI / 2);
  private markI = 0;

  constructor(public look: Look, private q: Quality, blob: THREE.Texture) {
    void blob;
    const L = look;
    // tanah luar + permukaan lapangan (seluruh area ganda + ruang belakang)
    const apronW = (DW + 3.7) * 2, apronL = (HL + 6.4) * 2;
    const apronT = surfaceTex(L.apron, L.grain, false);
    apronT.repeat.set(apronW / 4, apronL / 4);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(apronW, apronL).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: apronT, roughness: 0.95 }));
    apron.receiveShadow = q.shadows;
    this.group.add(apron);
    const courtT = surfaceTex(L.court, L.grain, L.stripes);
    courtT.repeat.set(DW * 2 / 3, (HL * 2) / 3);
    if (L.stripes) courtT.repeat.set(1, (HL * 2) / 2.4);
    const court = new THREE.Mesh(new THREE.PlaneGeometry(DW * 2, HL * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: courtT, roughness: L.id === 'clay' ? 1 : 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    court.position.y = 0.002;
    court.receiveShadow = q.shadows;
    this.group.add(court);
    // tanah di luar arena
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: L.night ? '#11131c' : '#3f4552', roughness: 1 }));
    outer.position.y = -0.02;
    this.group.add(outer);

    this.lines();
    this.net();
    this.chair();
    this.boards();
    this.stands();
    this.lights();
    this.markMat = new THREE.MeshBasicMaterial({ color: L.id === 'clay' ? '#8e4423' : '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.markGeo, this.markMat.clone());
      m.position.y = 0.006;
      m.visible = false;
      m.renderOrder = 1;
      this.group.add(m);
      this.marks.push({ m, t: 9 });
    }
  }

  private lines() {
    const geos: THREE.BufferGeometry[] = [];
    const strip = (x0: number, z0: number, x1: number, z1: number, w: number) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
      const g = new THREE.PlaneGeometry(l + w, w).rotateX(-Math.PI / 2);
      g.rotateY(-Math.atan2(dz, dx));
      g.translate((x0 + x1) / 2, 0.006, (z0 + z1) / 2);
      geos.push(g);
    };
    const w = 0.05;
    for (const s of [-1, 1]) {
      strip(-DW, s * HL, DW, s * HL, 0.1); // garis belakang
      strip(s * DW, -HL, s * DW, HL, w); // samping ganda
      strip(s * SW, -HL, s * SW, HL, w); // samping tunggal
      strip(-SW, s * SL, SW, s * SL, w); // garis servis
      strip(0, s * HL, 0, s * (HL - 0.15), w); // tanda tengah
    }
    strip(0, -SL, 0, SL, w); // garis servis tengah
    const merged = mergeGeos(geos);
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: this.look.line, roughness: 0.7, emissive: '#ffffff', emissiveIntensity: this.look.night ? 0.12 : 0.03, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = this.q.shadows;
    this.group.add(m);
  }

  private net() {
    const nx = 44, ny = 6;
    const geo = new THREE.PlaneGeometry(POST * 2, 1, nx, ny);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const k = pos.getY(i) + 0.5; // 0 bawah, 1 atas
      pos.setY(i, 0.02 + k * (netH(x) - 0.04));
    }
    geo.computeVertexNormals();
    const t = netTex();
    t.repeat.set(POST * 2 / 0.045, 1 / 0.045);
    const net = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, alphaMap: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: '#222428', roughness: 1 }));
    this.group.add(net);
    // pita putih di atas net
    const tape: THREE.BufferGeometry[] = [];
    const n = 30;
    for (let i = 0; i < n; i++) {
      const x0 = -POST + (i / n) * POST * 2, x1 = -POST + ((i + 1) / n) * POST * 2;
      const xm = (x0 + x1) / 2;
      const g = new THREE.BoxGeometry(x1 - x0 + 0.01, 0.06, 0.02);
      g.translate(xm, netH(xm) - 0.03, 0);
      tape.push(g);
    }
    const tapeM = new THREE.Mesh(mergeGeos(tape), new THREE.MeshStandardMaterial({ color: '#f6f6f3', roughness: 0.6 }));
    tapeM.castShadow = this.q.shadows;
    this.group.add(tapeM);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, NET_C, 0.025), new THREE.MeshStandardMaterial({ color: '#f6f6f3' }));
    strap.position.set(0, NET_C / 2, 0);
    this.group.add(strap);
    const postM = new THREE.MeshStandardMaterial({ color: this.look.night ? '#c9ccd6' : '#2f5a3c', roughness: 0.4, metalness: 0.4 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, NET_P + 0.05, 10), postM);
      p.position.set(s * POST, (NET_P + 0.05) / 2, 0);
      p.castShadow = this.q.shadows;
      this.group.add(p);
    }
  }

  private chair() {
    const m = new THREE.MeshStandardMaterial({ color: this.look.night ? '#2c2f3c' : '#1f4d33', roughness: 0.6 });
    const g = new THREE.Group();
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.7), m);
    legs.position.y = 0.95;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.85), m);
    seat.position.y = 2.15;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.7, 0.12), m);
    back.position.set(0.38, 2.6, 0);
    back.rotation.y = Math.PI / 2;
    const ump = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.35, 4, 8), new THREE.MeshStandardMaterial({ color: '#20304f', roughness: 0.7 }));
    ump.position.set(0.12, 2.75, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshStandardMaterial({ color: '#d8a985', roughness: 0.6 }));
    head.position.set(0.12, 3.17, 0);
    g.add(legs, seat, back, ump, head);
    g.position.set(-(POST + 1.0), 0, 0);
    for (const c of g.children) c.castShadow = this.q.shadows;
    this.group.add(g);
  }

  private boards() {
    const texts: [string, string, string][] = [
      ['CENTER COURT', '#14366e', '#ffffff'],
      ['GAMERIZ.COM', '#0c0e16', '#d6ff3c'],
      [L('MAIN DI BROWSER', 'PLAY IN YOUR BROWSER'), '#1f6b3a', '#ffffff'],
      [L('HP JADI RAKET', 'YOUR PHONE IS THE RACKET'), '#c2410c', '#ffffff'],
      [L('GAME ONLINE', 'ONLINE GAMES'), '#5b21b6', '#ffffff'],
    ];
    const H = 0.95;
    const mk = (len: number, x: number, z: number, ry: number, i0: number) => {
      const tx = X.banner(texts[i0 % texts.length][0], texts[i0 % texts.length][1], texts[i0 % texts.length][2], 1024, 120);
      tx.wrapS = THREE.RepeatWrapping;
      tx.repeat.set(len / 7.5, 1);
      this.boardTex.push(tx);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, H, 0.12), [
        new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshStandardMaterial({ color: '#111' }),
        new THREE.MeshStandardMaterial({ map: tx, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: this.look.night ? 0.85 : 0.35, roughness: 0.6 }),
        new THREE.MeshStandardMaterial({ color: '#111' }),
      ]);
      m.position.set(x, H / 2, z);
      m.rotation.y = ry;
      this.group.add(m);
    };
    const fz = HL + 6.4, fx = DW + 3.75;
    mk(fx * 2, 0, -fz, 0, 0);
    mk(fz * 2, -fx, 0, Math.PI / 2, 1);
    mk(fz * 2, fx, 0, -Math.PI / 2, 2);
    mk(fx * 2, 0, fz, Math.PI, 3);
  }

  private stands() {
    const night = this.look.night;
    const concrete = new THREE.MeshStandardMaterial({ color: night ? '#2c2f3b' : '#7f8591', roughness: 0.95 });
    const roofMat = new THREE.MeshStandardMaterial({ color: night ? '#151821' : '#343944', roughness: 0.7, metalness: 0.3 });
    const rows = 14, depth = 0.85, rise = 0.52;
    const r = X.rng(5);
    const seats: number[] = [];
    const cols: number[] = [];
    const sides = [
      { cx: 0, cz: -(HL + 7.6), len: (DW + 3.75) * 2 + 14, rot: 0 },
      { cx: -(DW + 4.95), cz: 0, len: (HL + 6.4) * 2, rot: Math.PI / 2 },
      { cx: DW + 4.95, cz: 0, len: (HL + 6.4) * 2, rot: -Math.PI / 2 },
    ];
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    for (let i = 0; i < rows; i++) {
      profile.lineTo(i * depth, (i + 1) * rise + 1.0);
      profile.lineTo((i + 1) * depth, (i + 1) * rise + 1.0);
    }
    profile.lineTo(rows * depth, 0);
    profile.closePath();
    const topH = rows * rise + 1.0;
    for (const s of sides) {
      const geo = new THREE.ExtrudeGeometry(profile, { depth: s.len, bevelEnabled: false, steps: 1 });
      geo.translate(0, 0, -s.len / 2);
      geo.rotateY(Math.PI / 2);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, concrete));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(s.len, topH + 5, 0.6), roofMat);
      wall.position.set(0, (topH + 5) / 2, -rows * depth - 0.3);
      g.add(wall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(s.len + 2, 0.4, rows * depth * 0.7), roofMat);
      roof.position.set(0, topH + 4.6, -rows * depth * 0.62);
      roof.rotation.x = -0.08;
      g.add(roof);
      g.position.set(s.cx, 0, s.cz);
      g.rotation.y = s.rot;
      this.group.add(g);
      const per = Math.floor(s.len / 0.6);
      const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < per; i++) {
          if (r() > this.q.crowd * 0.85) continue;
          const lx = -s.len / 2 + (i + 0.5) * 0.6 + (r() - 0.5) * 0.1;
          const lz = -(row + 0.5) * depth;
          const y = (row + 1) * rise + 1.0;
          seats.push(s.cx + lx * cos + lz * sin, y, s.cz - lx * sin + lz * cos, s.rot);
          cols.push((r() * 8) | 0);
        }
      }
    }
    // penonton: badan + kepala, satu InstancedMesh
    const body = new THREE.BoxGeometry(0.4, 0.55, 0.3);
    body.translate(0, 0.28, 0);
    const head = new THREE.SphereGeometry(0.13, 8, 6);
    head.translate(0, 0.7, 0);
    const geo = mergeGeos([body, head]);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const U = this.crowdU;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime;
      sh.uniforms.uExcite = U.uExcite;
      sh.vertexShader = 'uniform float uTime;\nuniform float uExcite;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float id = float(gl_InstanceID);
        float ph = fract(sin(id * 12.9898) * 43758.5453) * 6.283;
        transformed.y += max(0.0, sin(uTime * (7.0 + mod(id, 5.0)) + ph)) * uExcite * 0.22 + sin(uTime * 1.3 + ph) * 0.015;`,
      );
    };
    const n = seats.length / 4;
    const im = new THREE.InstancedMesh(geo, mat, n);
    const PAL = ['#e63946', '#f1faee', '#457b9d', '#1d3557', '#ffb703', '#2a9d8f', '#e9c46a', '#8d99ae'];
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p.set(seats[i * 4], seats[i * 4 + 1], seats[i * 4 + 2]);
      e.set(0, seats[i * 4 + 3], 0);
      qq.setFromEuler(e);
      m4.compose(p, qq, one);
      im.setMatrixAt(i, m4);
      c.set(PAL[cols[i]]);
      if (night) c.multiplyScalar(0.7);
      im.setColorAt(i, c);
    }
    this.group.add(im);
  }

  private lights() {
    const night = this.look.night;
    const hemi = new THREE.HemisphereLight(night ? '#8b9bd6' : '#dfeeff', night ? '#1a1c28' : '#4c5a43', night ? 0.55 : 1.05);
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(night ? '#e8ecff' : '#fff3df', night ? 1.6 : 2.4);
    sun.position.set(night ? 4 : -14, 30, night ? 6 : 10);
    sun.castShadow = this.q.shadows;
    if (this.q.shadows) {
      sun.shadow.mapSize.set(this.q.shadowSize, this.q.shadowSize);
      const cam = sun.shadow.camera;
      cam.left = -12;
      cam.right = 12;
      cam.top = 20;
      cam.bottom = -20;
      cam.near = 5;
      cam.far = 70;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
    }
    this.group.add(sun);
    this.group.add(sun.target);
    if (night) {
      const glowT = X.glow('rgba(255,252,240,1)', 'rgba(255,245,220,0.25)');
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        sp.scale.set(9, 9, 1);
        sp.position.set(sx * (DW + 5), 17, sz * 11);
        this.group.add(sp);
      }
    }
  }

  /** jejak pantulan bola (memudar) */
  mark(x: number, z: number) {
    const k = this.marks[this.markI++ % this.marks.length];
    k.m.position.set(x, 0.006, z);
    k.m.visible = true;
    k.t = 0;
  }

  update(dt: number, t: number, excite: number) {
    for (const bt of this.boardTex) bt.offset.x = (bt.offset.x + dt * 0.02) % 1;
    this.crowdU.uTime.value = t;
    this.crowdU.uExcite.value += (excite - this.crowdU.uExcite.value) * Math.min(1, dt * 3);
    const clay = this.look.id === 'clay';
    for (const k of this.marks) {
      if (!k.m.visible) continue;
      k.t += dt;
      const life = clay ? 6 : 1.2;
      (k.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k.t / life) * (clay ? 0.55 : 0.35);
      if (k.t > life) k.m.visible = false;
    }
  }
}

/** Gabung beberapa geometri tanpa indeks/atribut berbeda (posisi, normal, uv). */
function mergeGeos(list: THREE.BufferGeometry[]) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
