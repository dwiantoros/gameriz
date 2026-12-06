// Model 3D kart + pengemudi (dibangun dari primitif, tanpa file model) dan animasinya: roda berputar, roda depan
// berbelok, bodi miring saat menikung/drift, mengempis saat mendarat, berputar saat terkena item, perisai, nyala knalpot,
// lampu depan (malam), dan label nama untuk layar pemain lain.
import * as THREE from 'three';
import * as X from './tex';

export const KART_COLORS = ['#e8433a', '#2f7cf6', '#f7c628', '#2fbf5b', '#9b5cf6', '#ff8a1f', '#ff5fa8', '#20c7d9'];

let blobTex: THREE.Texture | null = null;
let lightTex: THREE.Texture | null = null;

function bodyGeo() {
  // profil samping (z = panjang, y = tinggi), diekstrusi selebar bodi
  const s = new THREE.Shape();
  s.moveTo(-1.05, 0.28);
  s.lineTo(-1.08, 0.62);
  s.quadraticCurveTo(-1.0, 0.8, -0.72, 0.78);
  s.lineTo(-0.25, 0.6);
  s.lineTo(0.35, 0.64);
  s.quadraticCurveTo(0.95, 0.6, 1.3, 0.42);
  s.quadraticCurveTo(1.42, 0.34, 1.3, 0.26);
  s.lineTo(-1.05, 0.28);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.92, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 8 });
  g.rotateY(-Math.PI / 2);
  g.translate(0.46, 0, 0);
  return g;
}

let shared: {
  body: THREE.BufferGeometry;
  pod: THREE.BufferGeometry;
  tire: THREE.BufferGeometry;
  tireF: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
  rimF: THREE.BufferGeometry;
  dark: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  visor: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
} | null = null;

function S() {
  if (shared) return shared;
  const tire = new THREE.CylinderGeometry(0.4, 0.4, 0.36, 18, 1);
  tire.rotateZ(Math.PI / 2);
  const tireF = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 16, 1);
  tireF.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.22, 0.22, 0.38, 10, 1);
  rim.rotateZ(Math.PI / 2);
  const rimF = new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10, 1);
  rimF.rotateZ(Math.PI / 2);
  const pod = new THREE.CapsuleGeometry(0.2, 1.1, 4, 10);
  pod.rotateX(Math.PI / 2);
  shared = {
    body: bodyGeo(),
    pod,
    tire,
    tireF,
    rim,
    rimF,
    dark: new THREE.MeshStandardMaterial({ color: 0x25262b, roughness: 0.6, metalness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.18, metalness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x7c8089, roughness: 0.4, metalness: 0.8 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.08, metalness: 0.6, envMapIntensity: 1 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc68a5e, roughness: 0.7 }),
  };
  return shared;
}

export interface KartPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  drift: number;
  /** Detik sisa berputar (terkena item). */
  spin: number;
  air: boolean;
  /** 0..1 dorongan mendarat (mengempis). */
  land: number;
  boost: number;
  shield: number;
  lean: number;
}

export class KartView {
  root = new THREE.Group();
  /** Bodi (miring/berputar) di dalam root. */
  body = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private steerPivots: THREE.Object3D[] = [];
  private head: THREE.Object3D;
  private shieldMesh: THREE.Mesh;
  private flames: THREE.Mesh[] = [];
  private shadow: THREE.Mesh;
  private wheelRot = 0;
  tag: THREE.Sprite | null = null;
  /** Posisi dunia ujung knalpot (untuk partikel). */
  exhaust = [new THREE.Vector3(), new THREE.Vector3()];
  private exLocal = [new THREE.Vector3(-0.28, 0.62, -1.35), new THREE.Vector3(0.28, 0.62, -1.35)];

  constructor(color: string, night: boolean, shadows: boolean) {
    const s = S();
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.25 });
    const paintDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.4, metalness: 0.2 });
    const b = this.body;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = cast && shadows;
      b.add(o);
      return o;
    };
    add(s.body, paint);
    add(new THREE.BoxGeometry(1.5, 0.12, 2.3), s.dark, 0, 0.26, 0);
    // side pods + nomor
    add(s.pod, paintDark, -0.78, 0.42, -0.05);
    add(s.pod, paintDark, 0.78, 0.42, -0.05);
    // bumper depan
    const bump = new THREE.CapsuleGeometry(0.09, 1.3, 4, 8);
    bump.rotateZ(Math.PI / 2);
    add(bump, s.dark, 0, 0.32, 1.48);
    // garis putih di hidung
    add(new THREE.BoxGeometry(0.22, 0.04, 1.0), s.white, 0, 0.66, 0.75, false);
    // mesin belakang + knalpot
    add(new THREE.BoxGeometry(0.85, 0.42, 0.5), s.metal, 0, 0.6, -1.0);
    const pipe = new THREE.CylinderGeometry(0.075, 0.09, 0.55, 10);
    pipe.rotateX(Math.PI / 2 - 0.35);
    add(pipe, s.chrome, -0.28, 0.55, -1.18);
    add(pipe, s.chrome, 0.28, 0.55, -1.18);
    // spoiler
    add(new THREE.BoxGeometry(1.5, 0.07, 0.42), paint, 0, 1.12, -1.12);
    add(new THREE.BoxGeometry(0.06, 0.38, 0.2), s.dark, -0.42, 0.92, -1.08);
    add(new THREE.BoxGeometry(0.06, 0.38, 0.2), s.dark, 0.42, 0.92, -1.08);
    add(new THREE.BoxGeometry(0.06, 0.3, 0.46), paintDark, -0.76, 1.1, -1.12);
    add(new THREE.BoxGeometry(0.06, 0.3, 0.46), paintDark, 0.76, 1.1, -1.12);
    // kursi
    add(new THREE.BoxGeometry(0.62, 0.55, 0.16), s.dark, 0, 0.86, -0.58);
    // setir
    const col = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6);
    col.rotateX(-0.9);
    add(col, s.dark, 0, 0.82, 0.32, false);
    const wheel = new THREE.TorusGeometry(0.17, 0.035, 6, 16);
    wheel.rotateX(-0.6);
    add(wheel, s.dark, 0, 0.98, 0.15, false);
    // pengemudi
    const suit = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55), roughness: 0.75 });
    add(new THREE.CapsuleGeometry(0.25, 0.32, 4, 10), suit, 0, 1.05, -0.38);
    const arm = new THREE.CapsuleGeometry(0.075, 0.42, 3, 6);
    arm.rotateX(Math.PI / 2 - 0.5);
    add(arm, suit, -0.22, 1.08, -0.08);
    add(arm, suit, 0.22, 1.08, -0.08);
    add(new THREE.SphereGeometry(0.08, 8, 6), s.dark, -0.15, 1.0, 0.13, false);
    add(new THREE.SphereGeometry(0.08, 8, 6), s.dark, 0.15, 1.0, 0.13, false);
    const head = new THREE.Group();
    head.position.set(0, 1.52, -0.36);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), paint);
    helmet.castShadow = shadows;
    head.add(helmet);
    // garis putih dari puncak ke belakang helm (phi 1,5π = belakang), visor di depan (phi 0,5π = +z)
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.305, 20, 14, Math.PI * 1.43, Math.PI * 0.14, 0, Math.PI * 0.62), s.white);
    head.add(stripe);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 10, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.32, Math.PI * 0.26), s.visor);
    visor.scale.set(1.04, 1.02, 1.04);
    head.add(visor);
    b.add(head);
    this.head = head;

    // roda: belakang besar, depan kecil dengan pivot belok
    const mkWheel = (x: number, z: number, front: boolean) => {
      const piv = new THREE.Group();
      piv.position.set(x, front ? 0.32 : 0.4, z);
      const w = new THREE.Group();
      const t = new THREE.Mesh(front ? s.tireF : s.tire, s.rubber);
      t.castShadow = shadows;
      const r = new THREE.Mesh(front ? s.rimF : s.rim, s.chrome);
      const hub = new THREE.Mesh(new THREE.BoxGeometry(front ? 0.31 : 0.39, 0.06, front ? 0.3 : 0.38), paintDark);
      w.add(t, r, hub);
      piv.add(w);
      this.root.add(piv);
      this.wheels.push(w);
      if (front) this.steerPivots.push(piv);
    };
    mkWheel(-0.82, 0.95, true);
    mkWheel(0.82, 0.95, true);
    mkWheel(-0.86, -0.82, false);
    mkWheel(0.86, -0.82, false);

    // lampu depan (malam): bola menyala + cahaya di jalan
    if (night) {
      const lm = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });
      add(new THREE.SphereGeometry(0.09, 8, 6), lm, -0.38, 0.5, 1.4, false);
      add(new THREE.SphereGeometry(0.09, 8, 6), lm, 0.38, 0.5, 1.4, false);
      lightTex = lightTex || X.glow('rgba(255,244,214,0.9)', 'rgba(255,230,180,0.35)');
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(5, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lightTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
      beam.position.set(0, 0.08, 6.5);
      this.root.add(beam);
    }

    // nyala knalpot saat turbo
    const fm = new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const p of this.exLocal) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.9, 8).rotateX(-Math.PI / 2), fm);
      f.position.copy(p).add(new THREE.Vector3(0, 0, -0.4));
      f.visible = false;
      b.add(f);
      this.flames.push(f);
    }

    // perisai
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0x5fd4ff, emissive: 0x2aa8ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }),
    );
    this.shieldMesh.position.y = 0.8;
    this.shieldMesh.visible = false;
    this.root.add(this.shieldMesh);

    blobTex = blobTex || X.blob();
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.root.add(this.shadow);
    this.root.add(b);
  }

  setTag(text: string, color: string, layer: number) {
    const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.nameTag(text, color), depthTest: true, transparent: true }));
    t.scale.set(3.2, 0.8, 1);
    t.position.y = 2.6;
    t.layers.set(layer);
    this.root.add(t);
    this.tag = t;
  }

  /** groundY = tinggi jalan di bawah kart (untuk bayangan saat melompat). */
  pose(p: KartPose, groundY: number, dt: number, t: number) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = p.yaw;
    this.wheelRot += (p.speed * dt) / 0.4;
    for (const w of this.wheels) w.rotation.x = this.wheelRot;
    const st = p.spin > 0 ? 0 : p.steer * 0.42 + p.drift * 0.15;
    for (const pv of this.steerPivots) pv.rotation.y = -st;
    // bodi: lean saat menikung, sudut drift, putaran saat terkena
    const b = this.body;
    b.rotation.y = p.spin > 0 ? p.spin * 14 : p.drift * 0.42;
    b.rotation.z = p.lean;
    b.rotation.x = p.air ? -0.08 : -Math.min(0.06, p.speed * 0.0012);
    const sq = 1 - p.land * 0.14;
    b.scale.set(1 + p.land * 0.06, sq, 1 + p.land * 0.04);
    b.position.y = Math.sin(t * 40) * Math.min(0.012, p.speed * 0.0006);
    this.head.rotation.y = -p.steer * 0.25 - p.drift * 0.2;
    this.head.rotation.z = p.lean * -0.8;
    const on = p.boost > 0;
    for (const f of this.flames) {
      f.visible = on;
      if (on) f.scale.set(1, 1, 0.7 + Math.random() * 0.8);
    }
    this.shieldMesh.visible = p.shield > 0;
    if (p.shield > 0) {
      const s = 1 + Math.sin(t * 8) * 0.03;
      this.shieldMesh.scale.setScalar(p.shield < 2 && Math.sin(t * 30) > 0 ? 0.0001 : s);
      this.shieldMesh.rotation.y = t;
    }
    // bayangan tetap di tanah
    const h = Math.max(0, p.y - groundY);
    this.shadow.position.y = -h + 0.06;
    const ss = Math.max(0.4, 1 - h * 0.12);
    this.shadow.scale.set(ss, 1, ss);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.25, 1 - h * 0.15);
    this.root.updateMatrixWorld();
    for (let k = 0; k < 2; k++) this.exhaust[k].copy(this.exLocal[k]).applyMatrix4(b.matrixWorld);
  }
}

/** Model item yang ditembakkan / dijatuhkan. */
export function rocketMesh() {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: 0xe8e8ee, roughness: 0.3, metalness: 0.4 });
  const redM = new THREE.MeshStandardMaterial({ color: 0xe8312c, roughness: 0.4 });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 12).rotateX(Math.PI / 2), bodyM);
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 12).rotateX(Math.PI / 2), redM);
  n.position.z = 0.77;
  g.add(c, n);
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.3), redM);
    f.position.set(0, 0, -0.45);
    f.rotation.z = (k * Math.PI) / 2;
    f.translateY(0.25);
    g.add(f);
  }
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa13a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  fl.position.z = -0.9;
  g.add(fl);
  return g;
}

export function bombMesh() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshStandardMaterial({ color: 0x1d1f26, roughness: 0.35, metalness: 0.4 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x8c8f99, metalness: 0.8, roughness: 0.3 }));
  cap.position.y = 0.62;
  const sp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  sp.position.y = 0.85;
  g.add(b, cap, sp);
  return g;
}

export function oilMesh() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 20).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -3 }),
  );
  m.scale.set(1, 1, 0.75);
  const sheen = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 1.1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x7a5cff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  sheen.position.y = 0.02;
  g.add(m, sheen);
  return g;
}
