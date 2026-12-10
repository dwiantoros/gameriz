// Orang 3D bergaya realistis untuk semua game Party Kit: memakai model manusia bersama (lib/human.ts: tubuh lathe,
// wajah bertekstur, rambut, kaus kain, celana, sepatu) di atas rangka sendi yang sama dengan tenis dan sepak bola.
// Animasi prosedural dari "pose" yang diminta game (diam, lari, dorong, tarik tambang, bawa barang, sorak, sedih,
// jatuh, lompat karung, menembak bola, pegang HP, masak) dengan sendi yang dihaluskan agar perpindahan pose luwes.
import * as THREE from 'three';
import { buildHuman } from '../lib/human';
import { blob, labelSprite } from './tex';

export const SKINS = ['#f2c9a6', '#e0ac85', '#c48a63', '#9a6646', '#6e4730'];
export const HAIRS = ['#16110d', '#2b1d14', '#4a3222', '#111111', '#6b4a2b', '#c8a26a'];

export type Pose =
  | 'idle' | 'run' | 'push' | 'pull' | 'carry' | 'cheer' | 'sad' | 'fall' | 'hop' | 'shoot' | 'phone' | 'cook' | 'wave' | 'think' | 'sit' | 'dribble' | 'bite' | 'balance';

export interface Outfit {
  shirt: string;
  trim?: string;
  shorts: string;
  shoe?: string;
  socks?: string | null;
  longSleeves?: boolean;
  band?: string | null;
}

// indeks sendi: 0 bahu kiri x, 1 bahu kiri z, 2 bahu kanan x, 3 bahu kanan z, 4 siku kiri, 5 siku kanan,
// 6 paha kiri, 7 paha kanan, 8 lutut kiri, 9 lutut kanan, 10 condong badan, 11 tinggi badan, 12 kepala menunduk,
// 13 putar badan, 14 miring ke samping (roll seluruh tubuh), 15 rebah (pitch seluruh tubuh)
const NJ = 16;

export class Person {
  root = new THREE.Group();
  /** grup yang ikut condong/rebah: tempel barang di sini bila perlu */
  body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private sh = [new THREE.Group(), new THREE.Group()];
  private el = [new THREE.Group(), new THREE.Group()];
  private hip = [new THREE.Group(), new THREE.Group()];
  private knee = [new THREE.Group(), new THREE.Group()];
  /** grup miring/rebah seluruh tubuh, berpangkal di lantai (karung dan barang di kaki ikut jatuh) */
  readonly tilt = new THREE.Group();
  private shadow: THREE.Mesh;
  /** titik di telapak tangan kanan / kiri (untuk memegang barang) */
  handR = new THREE.Object3D();
  handL = new THREE.Object3D();
  /** titik di depan dada (bom, piring, bola dipegang dua tangan) */
  chest = new THREE.Object3D();
  private j = new Float32Array(NJ);
  private tgt = new Float32Array(NJ);
  pose: Pose = 'idle';
  /** kecepatan lari 0..1 (untuk pose lari dan kaki saat dorong) */
  speed = 0;
  private phase = Math.random() * 6;
  private t = Math.random() * 10;
  private tag: THREE.Sprite | null = null;
  readonly seed: number;

  constructor(o: Outfit, seed: number, shadows: boolean, opts: { scale?: number; suit?: string | null } = {}) {
    this.seed = seed;
    this.root.add(this.tilt);
    this.tilt.add(this.body);
    this.body.position.y = 0.92;
    this.torso.position.y = 0.1;
    this.body.add(this.torso);
    this.head.position.y = 0.59;
    this.torso.add(this.head);
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? 1 : -1;
      this.sh[s].position.set(0.205 * sx, 0.43, 0);
      this.torso.add(this.sh[s]);
      this.el[s].position.y = -0.27;
      this.sh[s].add(this.el[s]);
      this.hip[s].position.set(0.09 * sx, -0.02, 0);
      this.body.add(this.hip[s]);
      this.knee[s].position.y = -0.42;
      this.hip[s].add(this.knee[s]);
    }
    buildHuman(
      { body: this.body, torso: this.torso, head: this.head, sh: this.sh, el: this.el, hip: this.hip, knee: this.knee },
      {
        seed,
        skin: SKINS[seed % SKINS.length],
        hair: HAIRS[(seed * 7) % HAIRS.length],
        shirt: o.shirt,
        trim: o.trim ?? '#f4f4f4',
        shorts: o.shorts,
        socks: o.socks ?? null,
        shoe: o.shoe ?? (seed % 2 ? '#f6f6f6' : '#1a1a1f'),
        shoeSole: seed % 2 ? '#d9dde3' : '#f2f2f2',
        band: o.band ?? null,
        longSleeves: o.longSleeves,
        shadows,
      },
    );
    this.handL.position.set(0, -0.32, 0.02);
    this.el[0].add(this.handL);
    this.handR.position.set(0, -0.32, 0.02);
    this.el[1].add(this.handR);
    this.chest.position.set(0, 0.08, 0.36);
    this.torso.add(this.chest);
    if (opts.suit) {
      // baju tiup "bakpao": bola karet mengilap menutup badan, kaki dan lengan tetap terlihat
      const sm = new THREE.MeshPhysicalMaterial({ color: opts.suit, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.4 });
      const suit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 22), sm);
      suit.scale.set(1, 0.92, 0.95);
      suit.position.y = 0.18;
      suit.castShadow = shadows;
      this.torso.add(suit);
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.045, 10, 40), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.5 }));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.05;
      this.torso.add(belt);
      for (const s of [0, 1]) this.sh[s].position.x *= 2.15;
    }
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false }));
    this.shadow.position.y = 0.01;
    this.shadow.scale.setScalar(opts.suit ? 1.5 : 0.9);
    this.root.add(this.shadow);
    if (opts.scale) this.root.scale.setScalar(opts.scale);
  }

  /** Label nama di atas kepala. */
  setTag(text: string | null, color = '#fff') {
    if (this.tag) {
      this.root.remove(this.tag);
      this.tag.material.map?.dispose();
      this.tag.material.dispose();
      this.tag = null;
    }
    if (!text) return;
    this.tag = labelSprite(text, color);
    this.tag.position.y = 2.25;
    this.root.add(this.tag);
  }

  /** Pegang benda di tangan kanan / dada (null = lepas). */
  hold(obj: THREE.Object3D | null, where: 'chest' | 'right' | 'left' = 'chest') {
    const at = where === 'chest' ? this.chest : where === 'right' ? this.handR : this.handL;
    if (obj) {
      at.add(obj);
      obj.position.set(0, 0, 0);
    }
  }

  /** Atur pose + kecepatan, lalu jalankan animasi. */
  update(dt: number) {
    this.t += dt;
    const sp = this.speed;
    const T = this.tgt;
    T.fill(0);
    T[1] = 0.12;
    T[3] = -0.12;
    T[4] = -0.25;
    T[5] = -0.25;
    const breathe = Math.sin(this.t * 2.1) * 0.015;
    const run = () => {
      this.phase += dt * (5 + sp * 7);
      const s = Math.sin(this.phase), a = Math.min(1, sp * 1.4);
      T[6] = -s * 0.85 * a;
      T[7] = s * 0.85 * a;
      T[8] = Math.max(0, -Math.cos(this.phase)) * 1.3 * a + 0.1 * a;
      T[9] = Math.max(0, Math.cos(this.phase)) * 1.3 * a + 0.1 * a;
      T[0] = s * 0.75 * a;
      T[2] = -s * 0.75 * a;
      T[4] = -0.4 - 0.9 * a;
      T[5] = -0.4 - 0.9 * a;
      T[10] = 0.18 * a;
      T[11] = Math.abs(Math.cos(this.phase)) * 0.06 * a - 0.02 * a;
    };
    switch (this.pose) {
      case 'idle':
        if (sp > 0.05) run();
        T[11] += breathe;
        break;
      case 'run':
        run();
        break;
      case 'push':
        run();
        T[0] = T[2] = -1.45;
        T[1] = 0.25;
        T[3] = -0.25;
        T[4] = T[5] = -0.25;
        T[10] = 0.38;
        break;
      case 'pull': {
        // tarik tambang: badan condong ke belakang, kaki depan menahan, lengan lurus ke depan
        const tug = Math.sin(this.t * 9) * 0.05;
        T[0] = T[2] = -1.25;
        T[1] = 0.05;
        T[3] = -0.05;
        T[4] = T[5] = -0.15;
        T[10] = -0.55 + tug;
        T[11] = -0.16;
        T[6] = -0.85;
        T[8] = 0.35;
        T[7] = 0.25;
        T[9] = 0.55;
        T[12] = 0.25;
        T[13] = 0.5;
        break;
      }
      case 'carry':
        if (sp > 0.05) run();
        T[0] = T[2] = -0.95;
        T[1] = -0.05;
        T[3] = 0.05;
        T[4] = T[5] = -0.95;
        T[11] += breathe;
        break;
      case 'cheer': {
        const b = Math.abs(Math.sin(this.t * 7));
        T[0] = T[2] = -2.85;
        T[1] = 0.35;
        T[3] = -0.35;
        T[4] = T[5] = -0.3 - b * 0.4;
        T[11] = b * 0.2;
        T[8] = T[9] = 0.3 * (1 - b);
        T[12] = -0.25;
        break;
      }
      case 'wave':
        T[2] = -2.6;
        T[3] = -0.5 - Math.sin(this.t * 8) * 0.3;
        T[5] = -0.6;
        T[11] += breathe;
        break;
      case 'sad':
        T[12] = 0.55;
        T[10] = 0.22;
        T[0] = T[2] = 0.05;
        T[11] = -0.03;
        break;
      case 'think':
        T[2] = -1.3;
        T[5] = -2.2;
        T[3] = 0.1;
        T[0] = -0.6;
        T[4] = -1.4;
        T[12] = 0.1;
        T[11] += breathe;
        break;
      case 'fall':
        T[15] = -1.5;
        T[0] = T[2] = -2.4;
        T[1] = 0.6;
        T[3] = -0.6;
        T[6] = -0.4;
        T[7] = 0.3;
        T[8] = T[9] = 0.6;
        T[11] = -0.65;
        break;
      case 'hop': {
        // balap karung: kaki rapat, lutut menekuk, kedua tangan memegang tepi karung di pinggang
        const h = Math.max(0, Math.sin(this.phase));
        this.phase += dt * (4 + sp * 6) * (sp > 0.05 ? 1 : 0);
        T[6] = T[7] = -0.35 * (1 - h);
        T[8] = T[9] = 0.7 * (1 - h) + 0.1;
        T[11] = h * 0.35 * Math.min(1, sp * 2) - 0.12 * (1 - h);
        T[0] = T[2] = -0.35;
        T[1] = 0.35;
        T[3] = -0.35;
        T[4] = T[5] = -1.3;
        T[10] = 0.12;
        break;
      }
      case 'shoot':
        T[0] = T[2] = -2.7;
        T[1] = 0.15;
        T[3] = -0.15;
        T[4] = T[5] = -0.9;
        T[11] = 0.25;
        T[12] = -0.3;
        break;
      case 'dribble': {
        run();
        const d = Math.abs(Math.sin(this.t * 9));
        T[2] = -0.7;
        T[5] = -0.4 - d * 0.5;
        T[3] = -0.25;
        break;
      }
      case 'phone':
        T[0] = T[2] = -0.75;
        T[1] = 0.25;
        T[3] = -0.25;
        T[4] = T[5] = -1.55;
        T[12] = 0.35;
        T[11] += breathe;
        break;
      case 'cook': {
        if (sp > 0.05) run();
        const s = Math.sin(this.t * 10);
        T[2] = -1.1;
        T[5] = -0.9 + s * 0.25;
        T[0] = -0.9;
        T[4] = -1.0;
        T[12] = 0.35;
        T[10] = 0.15;
        break;
      }
      case 'bite': {
        // makan kerupuk: tangan di belakang punggung, kepala mendongak, berjinjit
        const b = Math.sin(this.t * 5);
        T[0] = T[2] = 0.75;
        T[1] = 0.1;
        T[3] = -0.1;
        T[4] = T[5] = -1.6;
        T[12] = -0.55 + b * 0.08;
        T[11] = 0.05 + Math.max(0, b) * 0.05;
        break;
      }
      case 'balance': {
        // kelereng sendok: tangan kanan menjulur memegang sendok, tangan kiri membuka untuk menyeimbangkan
        if (sp > 0.05) run();
        T[2] = -1.2;
        T[5] = -0.2;
        T[3] = -0.05;
        T[0] = -0.3;
        T[1] = 0.9;
        T[4] = -0.3;
        T[12] = 0.4;
        break;
      }
      case 'sit':
        T[6] = T[7] = -1.5;
        T[8] = T[9] = 1.5;
        T[11] = -0.42;
        T[0] = T[2] = -0.5;
        T[4] = T[5] = -1.2;
        break;
    }
    const k = 1 - Math.exp(-dt * (this.pose === 'fall' ? 7 : 14));
    const J = this.j;
    for (let i = 0; i < NJ; i++) J[i] += (T[i] - J[i]) * k;
    this.sh[0].rotation.set(J[0], 0, J[1]);
    this.sh[1].rotation.set(J[2], 0, J[3]);
    this.el[0].rotation.x = J[4];
    this.el[1].rotation.x = J[5];
    this.hip[0].rotation.x = J[6];
    this.hip[1].rotation.x = J[7];
    this.knee[0].rotation.x = J[8];
    this.knee[1].rotation.x = J[9];
    this.torso.rotation.x = J[10];
    this.body.position.y = 0.92 + J[11];
    this.head.rotation.x = J[12];
    this.torso.rotation.y = J[13];
    this.tilt.rotation.z = J[14];
    this.tilt.rotation.x = J[15];
    this.tilt.position.y = J[15] < -0.3 ? -J[15] * 0.12 : 0;
    this.shadow.visible = this.root.position.y < 3;
  }

  /** Paksa sendi langsung ke pose (tanpa transisi), mis. saat membuat sampul. */
  snap() {
    for (let i = 0; i < 40; i++) this.update(1 / 30);
  }

  setShadowY(y: number) {
    this.shadow.position.y = y;
  }

  dispose() {
    this.setTag(null);
    this.root.removeFromParent();
  }
}

/** Warna kaus untuk pemain (sama dengan warna slot di lobi) dan pakaian sopan yang cocok. */
export function outfitFor(color: string, seed: number): Outfit {
  const shorts = ['#1f2937', '#334155', '#1e3a8a', '#3f3f46', '#78350f', '#f4f4f5'][seed % 6];
  return { shirt: color, trim: '#f4f4f4', shorts, shoe: seed % 3 ? '#f6f6f6' : '#1a1a1f' };
}
