// Tampilan 3D pemain dan bola Sepak Bola Gaspol. Pemain dibuat dari bentuk dasar (kapsul, bola, kotak) dengan sendi
// pinggul/lutut/bahu/siku, dianimasikan secara prosedural dari "pose" (posisi, arah, fase lari, aksi): lari, giring,
// tendang, tekel, sliding, jatuh, kiper terbang, lempar ke dalam, selebrasi. Nomor punggung digambar di canvas.
// Pose dibaca dari array (Match.snapshot / Match.replayFrame) supaya tayangan ulang memakai tampilan yang sama.
import * as THREE from 'three';
import { ACT, R } from './match';
import type { Kit } from './teams';

const SKINS = ['#f2c9a6', '#e0ac85', '#c48a63', '#9a6646', '#6e4730'];
const HAIRS = ['#16110d', '#2b1d14', '#4a3222', '#111111', '#6b4a2b', '#c8a26a'];

let G: Record<string, THREE.BufferGeometry> | null = null;
function geos() {
  if (G) return G;
  const torso = new THREE.CapsuleGeometry(0.16, 0.24, 4, 10);
  torso.scale(1.18, 1, 0.72);
  const shorts = new THREE.CapsuleGeometry(0.15, 0.06, 4, 10);
  shorts.scale(1.16, 1, 0.8);
  const boot = new THREE.BoxGeometry(0.1, 0.075, 0.25);
  boot.translate(0, 0, 0.05);
  G = {
    torso,
    shorts,
    head: new THREE.SphereGeometry(0.115, 14, 10),
    hair: new THREE.SphereGeometry(0.123, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    upper: new THREE.CapsuleGeometry(0.052, 0.2, 3, 8),
    fore: new THREE.CapsuleGeometry(0.045, 0.2, 3, 8),
    thigh: new THREE.CapsuleGeometry(0.07, 0.28, 3, 8),
    shin: new THREE.CapsuleGeometry(0.056, 0.3, 3, 8),
    boot,
    num: new THREE.PlaneGeometry(0.2, 0.2),
    shadow: new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(0.52, 0.66, 40).rotateX(-Math.PI / 2),
  };
  return G;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.75) {
  const k = color + rough;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    matCache.set(k, m);
  }
  return m;
}

function numberTex(n: number, color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '800 44px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.strokeText(String(n), 32, 35);
  g.fillStyle = color;
  g.fillText(String(n), 32, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface PoseArr {
  x: number;
  z: number;
  face: number;
  y: number;
  run: number;
  spd: number;
  act: number;
  actT: number;
  dive: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class ManView {
  root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private sh = [new THREE.Group(), new THREE.Group()];
  private el = [new THREE.Group(), new THREE.Group()];
  private hip = [new THREE.Group(), new THREE.Group()];
  private knee = [new THREE.Group(), new THREE.Group()];
  private shadow: THREE.Mesh;
  ring: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private numTex: THREE.CanvasTexture;
  /** sudut sendi saat ini (dihaluskan) */
  private j = new Float32Array(16);
  private tgt = new Float32Array(16);

  constructor(kit: Kit, gkShirt: string | null, num: number, seed: number, shadows: boolean, blob: THREE.Texture) {
    const g = geos();
    const skin = mat(SKINS[seed % SKINS.length], 0.6);
    const hair = mat(HAIRS[(seed * 7) % HAIRS.length], 0.9);
    const shirt = mat(gkShirt ?? kit.shirt, 0.7);
    const shorts = mat(gkShirt ? '#1c1c22' : kit.shorts, 0.7);
    const socks = mat(gkShirt ?? kit.socks, 0.8);
    const boots = mat(seed % 3 === 0 ? '#f4f4f4' : seed % 3 === 1 ? '#111111' : '#ff5a1f', 0.4);
    const gloves = gkShirt ? mat('#f5f5f5', 0.6) : skin;
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadows;
      parent.add(mesh);
      return mesh;
    };
    this.root.add(this.body);
    this.body.position.y = 0.93;
    add(this.body, g.shorts, shorts, 0, 0.02);
    this.torso.position.y = 0.1;
    this.body.add(this.torso);
    add(this.torso, g.torso, shirt, 0, 0.25);
    this.numTex = numberTex(num, gkShirt ? '#ffffff' : kit.num);
    const nm = new THREE.Mesh(g.num, new THREE.MeshStandardMaterial({ map: this.numTex, transparent: true, roughness: 0.8, depthWrite: false }));
    nm.position.set(0, 0.3, -0.118);
    nm.rotation.y = Math.PI;
    this.torso.add(nm);
    this.head.position.y = 0.6;
    this.torso.add(this.head);
    add(this.head, g.head, skin, 0, 0);
    const hm = add(this.head, g.hair, hair, 0, 0.012, -0.008);
    hm.rotation.x = -0.25;
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? 1 : -1;
      const sh = this.sh[s];
      sh.position.set(0.215 * sx, 0.44, 0);
      this.torso.add(sh);
      add(sh, g.upper, shirt, 0, -0.12);
      const el = this.el[s];
      el.position.y = -0.27;
      sh.add(el);
      add(el, g.fore, gkShirt ? gloves : skin, 0, -0.12);
      const hp = this.hip[s];
      hp.position.set(0.092 * sx, -0.02, 0);
      this.body.add(hp);
      add(hp, g.thigh, skin, 0, -0.2);
      const kn = this.knee[s];
      kn.position.y = -0.42;
      hp.add(kn);
      add(kn, g.shin, socks, 0, -0.2);
      add(kn, g.boot, boots, 0, -0.44);
    }
    this.shadow = new THREE.Mesh(g.shadow, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: shadows ? 0.45 : 0.75 }));
    this.shadow.renderOrder = 1;
    this.root.add(this.shadow);
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.95, depthWrite: false });
    this.ring = new THREE.Mesh(g.ring, this.ringMat);
    this.ring.position.y = 0.03;
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    this.root.add(this.ring);
  }

  setPilot(color: string | null) {
    this.ring.visible = !!color;
    if (color) this.ringMat.color.set(color);
  }

  /** p = array pose, o = indeks awal pemain ini. */
  update(p: Float32Array, o: number, dt: number) {
    const x = p[o], z = p[o + 1], face = p[o + 2], y = p[o + 3], run = p[o + 4], spd = p[o + 5], act = p[o + 6], t = p[o + 7], dive = p[o + 8];
    const r = this.root;
    r.position.set(x, 0, z);
    r.rotation.set(0, face, 0);
    const T = this.tgt;
    // urutan sendi: 0 hipL 1 hipR 2 kneeL 3 kneeR 4 shL 5 shR 6 elL 7 elR 8 shLz 9 shRz 10 torsoX 11 bodyY 12 bodyRotX 13 bodyRotZ 14 headX 15 rootY
    const ph = run * 1.05;
    const amp = 0.18 + spd * 0.75;
    const sw = Math.sin(ph) * amp;
    T[0] = -sw;
    T[1] = sw;
    T[2] = 0.12 + Math.max(0, Math.sin(ph + 1.3)) * (0.3 + spd * 1.2);
    T[3] = 0.12 + Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * (0.3 + spd * 1.2);
    T[4] = sw * 0.85;
    T[5] = -sw * 0.85;
    T[6] = -(0.35 + spd * 0.9);
    T[7] = -(0.35 + spd * 0.9);
    T[8] = 0.1;
    T[9] = -0.1;
    T[10] = 0.05 + spd * 0.24;
    T[11] = 0.93 - spd * 0.05 + Math.abs(Math.sin(ph)) * 0.05 * spd;
    T[12] = 0;
    T[13] = 0;
    T[14] = 0;
    T[15] = 0;
    let snap = false;
    if (spd < 0.05) {
      // diam: bernapas pelan
      const b = Math.sin(performance.now() * 0.002 + x) * 0.02;
      T[10] = 0.04 + b;
      T[6] = T[7] = -0.25;
    }
    if (act === ACT.kick) {
      const k = t / 0.32;
      if (k < 0.4) {
        T[1] = 0.8 * ease(k / 0.4);
        T[3] = 1.2;
      } else {
        T[1] = lerp(0.8, -1.25, ease((k - 0.4) / 0.35));
        T[3] = lerp(1.2, 0.1, ease((k - 0.4) / 0.3));
      }
      T[0] = 0.15;
      T[2] = 0.3;
      T[8] = 0.6;
      T[9] = -0.6;
      T[4] = -0.3;
      T[5] = 0.4;
      T[10] = 0.12;
      snap = true;
    } else if (act === ACT.tackle) {
      T[1] = -1.0;
      T[3] = 0.15;
      T[0] = 0.4;
      T[2] = 0.6;
      T[11] = 0.82;
      T[10] = 0.3;
      T[8] = 0.5;
      T[9] = -0.5;
    } else if (act === ACT.slide) {
      const k = t < 0.6 ? ease(t / 0.15) : 1 - ease((t - 0.6) / 0.45);
      T[11] = lerp(T[11], 0.3, k);
      T[12] = -1.1 * k;
      T[1] = lerp(T[1], -1.5, k);
      T[3] = lerp(T[3], 0.05, k);
      T[0] = lerp(T[0], -0.7, k);
      T[2] = lerp(T[2], 1.4, k);
      T[4] = lerp(T[4], 0.6, k);
      T[5] = lerp(T[5], 0.6, k);
      T[8] = 0.5;
      T[9] = -0.5;
      T[10] = lerp(T[10], 0.5, k);
      snap = true;
    } else if (act === ACT.fall) {
      const k = t < 1.0 ? ease(t / 0.3) : 1 - ease((t - 1.0) / 0.4);
      T[11] = lerp(0.93, 0.2, k);
      T[12] = -1.45 * k;
      T[0] = lerp(T[0], -0.4, k);
      T[1] = lerp(T[1], -0.2, k);
      T[2] = lerp(T[2], 0.5, k);
      T[4] = lerp(T[4], -1.6, k);
      T[5] = lerp(T[5], -1.4, k);
      T[8] = 0.6;
      T[9] = -0.6;
      snap = true;
    } else if (act === ACT.dive) {
      // rebah ke samping (sumbu z lokal), tangan lurus ke atas
      const side = -Math.sin(face) * dive >= 0 ? 1 : -1;
      const k = t < 1.0 ? ease(t / 0.22) : 1 - ease((t - 1.0) / 0.35);
      T[13] = -side * 1.45 * k;
      T[4] = lerp(T[4], -2.9, k);
      T[5] = lerp(T[5], -2.9, k);
      T[6] = T[7] = lerp(-0.3, -0.1, k);
      T[8] = lerp(0.1, side > 0 ? 0.2 : 0.5, k);
      T[9] = lerp(-0.1, side > 0 ? -0.5 : -0.2, k);
      T[0] = lerp(T[0], -0.2, k);
      T[1] = lerp(T[1], 0.2, k);
      T[2] = T[3] = 0.4;
      T[11] = lerp(0.93, 0.5, k);
      T[15] = y;
      snap = true;
    } else if (act === ACT.cheer) {
      T[4] = T[5] = -2.8;
      T[8] = 0.35;
      T[9] = -0.35;
      T[6] = T[7] = -0.2;
      T[10] = -0.15;
      T[14] = -0.3;
      T[15] = Math.max(0, Math.sin(t * 7)) * 0.28;
    } else if (act === ACT.sad) {
      T[10] = 0.35;
      T[14] = 0.45;
      T[4] = T[5] = 0.2;
      T[8] = 0.5;
      T[9] = -0.5;
      T[6] = T[7] = -1.7;
    } else if (act === ACT.throw) {
      // tahan bola di atas kepala (bola mati), lalu ayunkan ke depan saat melempar (actT mulai 0)
      T[4] = T[5] = t < 0.5 ? lerp(-2.9, -1.3, ease(t / 0.35)) : -2.9;
      T[6] = T[7] = -0.9;
      T[8] = 0.25;
      T[9] = -0.25;
      T[10] = -0.1;
    } else if (act === ACT.hold) {
      T[4] = T[5] = -1.15;
      T[6] = T[7] = -0.6;
      T[8] = 0.25;
      T[9] = -0.25;
    }
    const J = this.j;
    const kk = snap ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 16);
    for (let i = 0; i < 16; i++) J[i] += (T[i] - J[i]) * kk;
    if (act === ACT.dive || act === ACT.cheer) J[15] = T[15];
    this.hip[0].rotation.x = J[0];
    this.hip[1].rotation.x = J[1];
    this.knee[0].rotation.x = J[2];
    this.knee[1].rotation.x = J[3];
    this.sh[0].rotation.set(J[4], 0, J[8]);
    this.sh[1].rotation.set(J[5], 0, J[9]);
    this.el[0].rotation.x = J[6];
    this.el[1].rotation.x = J[7];
    this.torso.rotation.x = J[10];
    this.body.position.y = J[11];
    this.body.rotation.set(J[12], 0, J[13]);
    this.head.rotation.x = J[14];
    this.body.position.y += J[15];
    // bayangan tetap di tanah, mengecil saat melayang
    this.shadow.position.y = 0.02;
    const sc = 1 / (1 + J[15] * 0.8);
    this.shadow.scale.set(sc * (act === ACT.slide || act === ACT.fall || act === ACT.dive ? 1.4 : 1), 1, sc);
  }

  dispose() {
    this.numTex.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.ringMat.dispose();
  }
}

/** Tekstur bola: putih dengan 12 tambalan gelap di titik-titik ikosahedron (pola bola klasik). */
function ballTex() {
  const W = 256, H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const phi = (1 + Math.sqrt(5)) / 2;
  const v: [number, number, number][] = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) {
    v.push([0, a, b], [a, b, 0], [b, 0, a]);
  }
  const vs = v.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  for (let j = 0; j < H; j++) {
    const th = (j / H) * Math.PI;
    for (let i = 0; i < W; i++) {
      const ph = (i / W) * Math.PI * 2;
      const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
      let best = -1, second = -1;
      for (const q of vs) {
        const d = q[0] * x + q[1] * y + q[2] * z;
        if (d > best) { second = best; best = d; }
        else if (d > second) second = d;
      }
      const ang = Math.acos(Math.min(1, best));
      let col = 245;
      if (ang < 0.32) col = 30;
      else if (best - second < 0.025) col = 170;
      const o = (j * W + i) * 4;
      img.data[o] = col;
      img.data[o + 1] = col;
      img.data[o + 2] = col + (col > 200 ? 5 : 0);
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BallView {
  root = new THREE.Group();
  mesh: THREE.Mesh;
  private shadow: THREE.Mesh;
  private last = new THREE.Vector3(NaN, 0, 0);
  private q = new THREE.Quaternion();
  private axis = new THREE.Vector3();

  constructor(shadows: boolean, blob: THREE.Texture) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.45 }));
    this.mesh.castShadow = shadows;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.6 }));
    this.shadow.renderOrder = 1;
    this.root.add(this.mesh, this.shadow);
  }

  update(x: number, y: number, z: number) {
    if (!Number.isNaN(this.last.x)) {
      const dx = x - this.last.x, dz = z - this.last.z, d = Math.hypot(dx, dz);
      if (d > 1e-4 && d < 3) {
        // berguling: sumbu tegak lurus arah gerak
        this.axis.set(dz / d, 0, -dx / d);
        this.q.setFromAxisAngle(this.axis, d / R);
        this.mesh.quaternion.premultiply(this.q);
      }
    }
    this.last.set(x, y, z);
    this.mesh.position.set(x, y, z);
    this.shadow.position.set(x, 0.025, z);
    const s = 1 / (1 + y * 0.25);
    this.shadow.scale.set(s, 1, s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.6 * s;
  }
}
