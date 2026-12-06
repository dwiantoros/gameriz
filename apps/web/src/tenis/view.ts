// Tampilan 3D Center Court Tennis: pemain (badan bersendi + raket di tangan kanan) yang dianimasikan prosedural dari
// keadaan simulasi (lari, siaga, forehand, backhand, lempar bola servis, servis/smash, selebrasi, kecewa), serta bola
// berbulu dengan bayangan dan jejak cahaya saat melaju kencang.
import * as THREE from 'three';
import { ACT, BR, TC, type Player } from './sim';

const SKINS = ['#f2c9a6', '#e0ac85', '#c48a63', '#9a6646', '#6e4730'];
const HAIRS = ['#16110d', '#2b1d14', '#4a3222', '#111111', '#6b4a2b', '#c8a26a'];

export interface Outfit {
  shirt: string;
  shorts: string;
  trim: string;
  /** warna ikat kepala pemain manusia (null = tanpa) */
  band: string | null;
}

let G: Record<string, THREE.BufferGeometry> | null = null;
function geos() {
  if (G) return G;
  const torso = new THREE.CapsuleGeometry(0.155, 0.24, 4, 10);
  torso.scale(1.15, 1, 0.72);
  const shorts = new THREE.CapsuleGeometry(0.15, 0.08, 4, 10);
  shorts.scale(1.14, 1, 0.82);
  const shoe = new THREE.BoxGeometry(0.105, 0.08, 0.27);
  shoe.translate(0, 0, 0.05);
  const head = new THREE.TorusGeometry(0.12, 0.012, 6, 28);
  head.scale(0.82, 1.05, 1);
  const strings = new THREE.CircleGeometry(0.12, 24);
  strings.scale(0.82, 1.05, 1);
  G = {
    torso,
    shorts,
    head: new THREE.SphereGeometry(0.112, 14, 10),
    hair: new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    band: new THREE.CylinderGeometry(0.118, 0.118, 0.035, 16, 1, true),
    upper: new THREE.CapsuleGeometry(0.05, 0.2, 3, 8),
    fore: new THREE.CapsuleGeometry(0.043, 0.2, 3, 8),
    thigh: new THREE.CapsuleGeometry(0.068, 0.28, 3, 8),
    shin: new THREE.CapsuleGeometry(0.054, 0.3, 3, 8),
    sock: new THREE.CylinderGeometry(0.056, 0.05, 0.12, 8),
    shoe,
    grip: new THREE.CylinderGeometry(0.016, 0.018, 0.27, 8),
    throat: new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6),
    rhead: head,
    strings,
    shadow: new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(0.5, 0.62, 40).rotateX(-Math.PI / 2),
  };
  return G;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.75, metal = 0) {
  const k = `${color}|${rough}|${metal}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    matCache.set(k, m);
  }
  return m;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** interpolasi kunci [waktu, nilai] (waktu naik) */
function keys(t: number, k: number[]) {
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) {
    if (t <= k[i]) return lerp(k[i - 1], k[i + 1], ease((t - k[i - 2]) / (k[i] - k[i - 2])));
  }
  return k[k.length - 1];
}

// indeks sendi (semua dihaluskan): 0-2 bahu kanan x,y,z  3-5 bahu kiri x,y,z  6 siku kanan  7 siku kiri
// 8 paha kiri 9 paha kanan 10 lutut kiri 11 lutut kanan 12 putar badan (yaw) 13 condong badan 14 tinggi badan
// 15 kepala menunduk 16 lompat
const NJ = 17;

export class PlayerView {
  root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private sh = [new THREE.Group(), new THREE.Group()];
  private el = [new THREE.Group(), new THREE.Group()];
  private hip = [new THREE.Group(), new THREE.Group()];
  private knee = [new THREE.Group(), new THREE.Group()];
  private shadow: THREE.Mesh;
  private ring: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private j = new Float32Array(NJ);
  private tgt = new Float32Array(NJ);
  /** titik tengah kepala raket (dunia), untuk efek */
  racket = new THREE.Object3D();

  constructor(o: Outfit, seed: number, shadows: boolean, blob: THREE.Texture) {
    const g = geos();
    const skin = mat(SKINS[seed % SKINS.length], 0.6);
    const hair = mat(HAIRS[(seed * 7) % HAIRS.length], 0.9);
    const shirt = mat(o.shirt, 0.7);
    const shorts = mat(o.shorts, 0.7);
    const white = mat('#f4f4f2', 0.7);
    const shoeM = mat(seed % 2 ? '#f6f6f6' : '#1a1a1f', 0.45);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadows;
      parent.add(mesh);
      return mesh;
    };
    this.root.add(this.body);
    this.body.position.y = 0.92;
    add(this.body, g.shorts, shorts, 0, 0.03);
    this.torso.position.y = 0.1;
    this.body.add(this.torso);
    add(this.torso, g.torso, shirt, 0, 0.25);
    this.head.position.y = 0.59;
    this.torso.add(this.head);
    add(this.head, g.head, skin, 0, 0);
    const hm = add(this.head, g.hair, hair, 0, 0.014, -0.01);
    hm.rotation.x = -0.25;
    if (o.band) {
      const b = add(this.head, g.band, mat(o.band, 0.5), 0, 0.045);
      b.rotation.x = -0.12;
    }
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? 1 : -1; // 0 = kiri (sumbu +x lokal), 1 = kanan
      const sh = this.sh[s];
      sh.position.set(0.205 * sx, 0.43, 0);
      this.torso.add(sh);
      add(sh, g.upper, shirt, 0, -0.12);
      const el = this.el[s];
      el.position.y = -0.27;
      sh.add(el);
      add(el, g.fore, skin, 0, -0.12);
      const hp = this.hip[s];
      hp.position.set(0.09 * sx, -0.02, 0);
      this.body.add(hp);
      add(hp, g.thigh, skin, 0, -0.2);
      const kn = this.knee[s];
      kn.position.y = -0.42;
      hp.add(kn);
      add(kn, g.shin, skin, 0, -0.2);
      add(kn, g.sock, white, 0, -0.36);
      add(kn, g.shoe, shoeM, 0, -0.45);
    }
    // raket di tangan kanan: gagang searah lengan bawah, bidang senar = bidang x-y lokal
    const rk = new THREE.Group();
    rk.position.y = -0.27;
    this.el[1].add(rk);
    add(rk, g.grip, mat('#1c1c22', 0.6), 0, -0.1);
    const th1 = add(rk, g.throat, mat(o.trim, 0.35, 0.3), 0.03, -0.27);
    th1.rotation.z = 0.25;
    const th2 = add(rk, g.throat, mat(o.trim, 0.35, 0.3), -0.03, -0.27);
    th2.rotation.z = -0.25;
    add(rk, g.rhead, mat(o.trim, 0.35, 0.3), 0, -0.45);
    const st = new THREE.Mesh(g.strings, new THREE.MeshStandardMaterial({ color: '#f1f1ea', transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
    st.position.y = -0.45;
    rk.add(st);
    this.racket.position.y = -0.45;
    rk.add(this.racket);

    this.shadow = new THREE.Mesh(g.shadow, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: shadows ? 0.42 : 0.7 }));
    this.shadow.renderOrder = 1;
    this.root.add(this.shadow);
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, depthWrite: false });
    this.ring = new THREE.Mesh(g.ring, this.ringMat);
    this.ring.position.y = 0.025;
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    this.root.add(this.ring);
  }

  setPilot(color: string | null) {
    this.ring.visible = !!color;
    if (color) this.ringMat.color.set(color);
  }

  update(p: Player, dt: number, now: number) {
    this.root.position.set(p.x, 0, p.z);
    this.root.rotation.set(0, p.face, 0);
    const T = this.tgt;
    const ph = p.run * 1.05;
    const spd = p.spd;
    const amp = 0.15 + spd * 0.7;
    const sw = Math.sin(ph) * amp;
    // dasar: siaga (lutut ditekuk, raket di depan badan) bercampur lari
    const rdy = 1 - Math.min(1, spd * 1.6);
    T[8] = lerp(-sw, -0.35, rdy);
    T[9] = lerp(sw, -0.35, rdy);
    T[10] = lerp(0.12 + Math.max(0, Math.sin(ph + 1.3)) * (0.3 + spd * 1.1), 0.55, rdy);
    T[11] = lerp(0.12 + Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * (0.3 + spd * 1.1), 0.55, rdy);
    T[0] = lerp(-0.6 - sw * 0.3, -0.95, rdy); // raket ke depan
    T[1] = 0;
    T[2] = -0.12;
    T[3] = lerp(sw * 0.8, -0.85, rdy); // tangan kiri memegang leher raket saat siaga
    T[4] = lerp(0, -0.35, rdy);
    T[5] = lerp(0.12, 0.35, rdy);
    T[6] = -0.5;
    T[7] = lerp(-0.5, -0.9, rdy);
    T[12] = 0;
    T[13] = lerp(0.08 + spd * 0.22, 0.28, rdy);
    T[14] = lerp(0.92 - spd * 0.05 + Math.abs(Math.sin(ph)) * 0.05 * spd, 0.8, rdy);
    T[15] = 0;
    T[16] = 0;
    if (rdy > 0.9) {
      // goyang menunggu bola (split step kecil)
      const bob = Math.sin(now * 5 + p.seed) * 0.02;
      T[14] += bob;
    }
    const t = p.actT;
    let snap = false;
    const a = p.act;
    if (a === ACT.fore && t < 0.62) {
      // forehand: ayun mendatar dari belakang kanan ke depan, dari bawah ke atas, badan memutar
      const c = TC.swing;
      T[2] = -1.3;
      T[1] = keys(t, [0, -1.35, c, 0.35, c + 0.3, 1.9, 0.62, 1.6]);
      T[0] = keys(t, [0, 0.35, c, -0.05, c + 0.3, -0.95, 0.62, -0.7]);
      T[6] = keys(t, [0, -0.6, c, -0.15, c + 0.3, -1.1]);
      T[12] = keys(t, [0, -0.85, c, 0.15, c + 0.3, 0.9, 0.62, 0.5]);
      T[3] = keys(t, [0, -1.2, c, -0.5, c + 0.3, 0.2]);
      T[5] = 0.3;
      T[13] = 0.22;
      T[14] = 0.86;
      T[8] = -0.45;
      T[9] = -0.15;
      T[10] = 0.5;
      T[11] = 0.35;
      snap = true;
    } else if (a === ACT.back && t < 0.62) {
      // backhand satu tangan: dari belakang kiri menyilang ke depan kanan
      const c = TC.swing;
      T[2] = -1.3;
      T[1] = keys(t, [0, 4.0, c, 2.2, c + 0.3, 0.6, 0.62, 0.9]);
      T[0] = keys(t, [0, 0.35, c, -0.05, c + 0.3, -0.85, 0.62, -0.6]);
      T[6] = keys(t, [0, -0.9, c, -0.1, c + 0.3, -0.3]);
      T[12] = keys(t, [0, 0.95, c, -0.15, c + 0.3, -0.75, 0.62, -0.4]);
      T[3] = keys(t, [0, -0.9, c, 0.3, c + 0.3, 0.5]);
      T[5] = keys(t, [0, -0.2, c, 0.6, c + 0.3, 0.9]);
      T[13] = 0.22;
      T[14] = 0.86;
      T[8] = -0.15;
      T[9] = -0.45;
      T[10] = 0.35;
      T[11] = 0.5;
      snap = true;
    } else if (a === ACT.toss) {
      // lempar bola: tangan kiri naik lurus, raket ditarik ke belakang punggung
      T[3] = keys(t, [0, -0.3, 0.35, -2.95]);
      T[5] = 0.1;
      T[0] = keys(t, [0, -0.6, 0.45, 2.3]);
      T[2] = keys(t, [0, -0.1, 0.45, -0.35]);
      T[1] = 0.2;
      T[6] = keys(t, [0, -0.4, 0.45, -1.7]);
      T[12] = keys(t, [0, 0, 0.45, -0.5]);
      T[13] = keys(t, [0, 0.1, 0.45, -0.25]);
      T[14] = keys(t, [0, 0.9, 0.45, 0.8]);
      T[8] = -0.25;
      T[9] = 0.2;
      T[10] = T[11] = keys(t, [0, 0.2, 0.45, 0.6]);
      snap = true;
    } else if ((a === ACT.serve || a === ACT.smash) && t < 0.8) {
      // servis/smash: dari belakang kepala, raket menyambar ke atas-depan, lalu turun menyilang
      const c = TC.serve;
      T[0] = keys(t, [0, 2.3, c, 3.55, c + 0.32, 5.4, 0.8, 5.6]);
      T[2] = keys(t, [0, -0.35, c, -0.1, c + 0.32, 0.4]);
      T[1] = keys(t, [0, 0.2, c, 0, c + 0.32, -0.3]);
      T[6] = keys(t, [0, -1.7, c - 0.08, -0.4, c, -0.05, c + 0.32, -0.5]);
      T[3] = keys(t, [0, -2.9, c, -1.2, c + 0.32, 0.4]);
      T[12] = keys(t, [0, -0.5, c, 0.2, c + 0.32, 0.7]);
      T[13] = keys(t, [0, -0.25, c, -0.05, c + 0.32, 0.5]);
      T[14] = 0.88;
      T[16] = keys(t, [0, 0, c - 0.04, 0.12, c + 0.2, 0.04, c + 0.32, 0]);
      T[8] = keys(t, [0, -0.2, c, 0.1, c + 0.32, -0.6]);
      T[9] = keys(t, [0, 0.1, c, -0.1, c + 0.32, 0.4]);
      T[10] = T[11] = 0.3;
      snap = true;
    } else if (a === ACT.cheer && t < 1.6) {
      T[0] = 3.0;
      T[2] = -0.2;
      T[3] = keys(t, [0, -0.6, 0.25, -2.6]);
      T[6] = -0.2;
      T[7] = keys(t, [0, -0.9, 0.25, -1.6]);
      T[13] = -0.1;
      T[15] = -0.2;
      T[16] = Math.max(0, Math.sin(t * 9)) * 0.16 * (t < 1.1 ? 1 : 0);
    } else if (a === ACT.sad && t < 1.6) {
      T[0] = 0.05;
      T[3] = 0.1;
      T[13] = 0.4;
      T[15] = 0.5;
      T[14] = 0.9;
      T[10] = T[11] = 0.15;
    }
    const J = this.j;
    const kk = snap ? 1 - Math.exp(-dt * 34) : 1 - Math.exp(-dt * 14);
    for (let i = 0; i < NJ; i++) J[i] += (T[i] - J[i]) * kk;
    if (snap && (a === ACT.fore || a === ACT.back || a === ACT.serve || a === ACT.smash) && t < 0.06) for (const i of [0, 1, 2]) J[i] = T[i];
    this.sh[1].rotation.set(J[0], J[1], J[2]);
    this.sh[0].rotation.set(J[3], J[4], J[5]);
    this.el[1].rotation.x = J[6];
    this.el[0].rotation.x = J[7];
    this.hip[0].rotation.x = J[8];
    this.hip[1].rotation.x = J[9];
    this.knee[0].rotation.x = J[10];
    this.knee[1].rotation.x = J[11];
    this.torso.rotation.set(J[13], J[12], 0);
    this.body.position.y = J[14] + J[16];
    this.head.rotation.x = J[15];
    this.shadow.position.y = 0.02;
    const sc = 1 / (1 + J[16]);
    this.shadow.scale.set(sc, 1, sc);
  }

  dispose() {
    (this.shadow.material as THREE.Material).dispose();
    this.ringMat.dispose();
  }
}

/** Tekstur bola tenis: kuning stabilo dengan garis lengkung putih. */
function ballTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8f03a';
  g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.15)' : 'rgba(120,140,0,0.15)';
    g.fillRect(Math.random() * 128, Math.random() * 64, 2, 2);
  }
  g.strokeStyle = '#f7f7ee';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x <= 128; x += 2) {
    const y = 32 + Math.sin((x / 128) * Math.PI * 4) * 16;
    if (x === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TRAIL = 9;

export class BallView {
  root = new THREE.Group();
  private mesh: THREE.Mesh;
  private shadow: THREE.Mesh;
  private trail: THREE.Mesh[] = [];
  private hist: number[] = [];

  constructor(shadows: boolean, blob: THREE.Texture) {
    // sedikit diperbesar dari ukuran asli supaya terlihat jelas dari kamera jauh
    const r = BR * 1.45;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.85, emissive: '#2a3300', emissiveIntensity: 0.6 }));
    this.mesh.castShadow = shadows;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.7 }));
    this.shadow.renderOrder = 1;
    this.root.add(this.mesh, this.shadow);
    const tg = new THREE.SphereGeometry(r * 0.9, 8, 6);
    for (let i = 0; i < TRAIL; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#f4ff9a', transparent: true, opacity: 0, depthWrite: false }));
      this.trail.push(m);
      this.root.add(m);
    }
  }

  update(x: number, y: number, z: number, speed: number, dt: number) {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.x += speed * dt * 2;
    this.mesh.rotation.y += speed * dt * 0.7;
    this.shadow.position.set(x, 0.02, z);
    const s = 1 / (1 + y * 0.3);
    this.shadow.scale.set(s, 1, s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.7 * s;
    this.hist.unshift(x, y, z);
    if (this.hist.length > TRAIL * 3 * 2) this.hist.length = TRAIL * 3 * 2;
    const on = Math.min(1, Math.max(0, (speed - 16) / 14));
    for (let i = 0; i < TRAIL; i++) {
      const m = this.trail[i];
      const o = (i + 1) * 3;
      if (this.hist.length < o + 3 || on <= 0) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(this.hist[o], this.hist[o + 1], this.hist[o + 2]);
      const k = 1 - (i + 1) / (TRAIL + 1);
      m.scale.setScalar(0.5 + k * 0.6);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.35 * k * on;
    }
  }

  reset() {
    this.hist.length = 0;
  }
}
