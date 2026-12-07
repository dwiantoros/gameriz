// Model 3D go-kart balap + pembalap (prosedural, tanpa file model: rangka pipa, fairing clearcoat, ban slick, pelek,
// mesin samping, knalpot, jok, setir, pembalap berwearpack dan helm full-face) dan animasinya: roda berputar, roda depan
// berbelok, bodi miring saat menikung/drift, mengempis saat mendarat, berputar saat terkena item, perisai, nyala knalpot,
// lampu depan (malam), dan label nama untuk layar pemain lain.
import * as THREE from 'three';
import * as X from './tex';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const KART_COLORS = ['#e8433a', '#2f7cf6', '#f7c628', '#2fbf5b', '#9b5cf6', '#ff8a1f', '#ff5fa8', '#20c7d9'];

let blobTex: THREE.Texture | null = null;
let lightTex: THREE.Texture | null = null;

let shared: Record<string, any> | null = null;

function noseGeo() {
  // profil samping fairing depan (z = panjang, y = tinggi), diekstrusi lalu diberi bevel bulat
  const sh = new THREE.Shape();
  sh.moveTo(0.55, 0.3);
  sh.lineTo(1.42, 0.3);
  sh.quadraticCurveTo(1.55, 0.34, 1.48, 0.44);
  sh.quadraticCurveTo(1.2, 0.62, 0.78, 0.74);
  sh.quadraticCurveTo(0.6, 0.76, 0.55, 0.62);
  sh.lineTo(0.55, 0.3);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.62, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 4, curveSegments: 12 });
  g.rotateY(-Math.PI / 2);
  g.translate(0.31, 0, 0);
  return g;
}

function podGeo() {
  // bumper samping: profil atas (x = lebar, z = panjang) membulat, diekstrusi ke atas
  const sh = new THREE.Shape();
  sh.moveTo(-0.08, -0.55);
  sh.quadraticCurveTo(0.12, -0.62, 0.16, -0.4);
  sh.lineTo(0.18, 0.45);
  sh.quadraticCurveTo(0.14, 0.62, -0.08, 0.55);
  sh.lineTo(-0.08, -0.55);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.1, 0);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  // UV planar dari samping agar dekal (garis + nomor) terlihat rapi
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) + 0.62) / 1.24, (pos.getY(i) + 0.16) / 0.32);
  return g;
}

function seatGeo() {
  const g = new THREE.LatheGeometry([[0.0, 0.0], [0.2, 0.02], [0.24, 0.12], [0.25, 0.42], [0.23, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), 20, Math.PI * 0.62, Math.PI * 1.76);
  g.scale(1, 1, 0.75);
  g.rotateX(-0.25);
  return g;
}

function S() {
  if (shared) return shared;
  const tire = new THREE.CylinderGeometry(0.36, 0.36, 0.4, 28, 1);
  tire.rotateZ(Math.PI / 2);
  const tireF = new THREE.CylinderGeometry(0.29, 0.29, 0.3, 26, 1);
  tireF.rotateZ(Math.PI / 2);
  const rim = rimGeo(0.2, 0.41);
  const rimF = rimGeo(0.165, 0.31);
  const lim = (len: number, r0: number, r1: number) => {
    const g = new THREE.CapsuleGeometry((r0 + r1) / 2, len, 4, 12);
    return g;
  };
  const sidewall = X.tireTex();
  shared = {
    nose: noseGeo(),
    pod: podGeo(),
    spoilerF: new THREE.BoxGeometry(1.3, 0.06, 0.14),
    seat: seatGeo(),
    tire,
    tireF,
    rim,
    rimF,
    torso: lim(0.34, 0.2, 0.17).scale(1.15, 1, 0.85),
    thigh: lim(0.42, 0.085, 0.07),
    shin: lim(0.32, 0.065, 0.055),
    boot: new THREE.BoxGeometry(0.11, 0.1, 0.2),
    upperArm: lim(0.24, 0.06, 0.05),
    foreArm: lim(0.24, 0.05, 0.045),
    hand: new THREE.SphereGeometry(0.06, 12, 8),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.55, metalness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ map: sidewall, roughness: 0.92 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.12, metalness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.35, metalness: 0.85 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xb9bec7, roughness: 0.35, metalness: 0.9 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x2b2e35, roughness: 0.3, metalness: 0.7 }),
    engine: new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.45, metalness: 0.7 }),
    filter: new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.6 }),
    seatM: new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }),
    grip: new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.85 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.7 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.5 }),
    visor: new THREE.MeshPhysicalMaterial({ color: 0x0b0f1a, roughness: 0.03, metalness: 0.9, clearcoat: 1, envMapIntensity: 1.6 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 }),
  };
  return shared;
}

/** Pelek bertulang (5 jari-jari) di dalam ban, sumbu x. */
function rimGeo(r: number, w: number) {
  const parts: THREE.BufferGeometry[] = [];
  const barrel = new THREE.CylinderGeometry(r, r, w, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  parts.push(barrel);
  // cakram luar tipis + hub + jari-jari menonjol
  const hub = new THREE.CylinderGeometry(r * 0.28, r * 0.28, w * 0.6, 14);
  hub.rotateZ(Math.PI / 2);
  parts.push(hub);
  for (let i = 0; i < 5; i++) {
    for (const sx of [-1, 1]) {
      const sp = new THREE.BoxGeometry(0.03, r * 0.95, r * 0.16);
      sp.translate(0, r * 0.5, 0);
      sp.rotateX((i / 5) * Math.PI * 2);
      sp.translate(sx * w * 0.42, 0, 0);
      parts.push(sp);
    }
  }
  const nonIdx = parts.map((g) => g.toNonIndexed());
  for (const g of nonIdx) g.deleteAttribute('uv');
  return mergeGeometries(nonIdx)!;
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
  private exLocal = [new THREE.Vector3(0.28, 0.62, -1.55), new THREE.Vector3(0.28, 0.62, -1.55)];

  constructor(color: string, night: boolean, shadows: boolean) {
    const s = S();
    const num = Math.max(0, KART_COLORS.indexOf(color)) + 1;
    // fairing plastik mengilap (clearcoat) dengan dekal garis + nomor
    const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.07 });
    const decal = new THREE.MeshPhysicalMaterial({ map: X.kartDecal(color, num), roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.07 });
    const b = this.body;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true, parent: THREE.Object3D = b) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = cast && shadows;
      parent.add(o);
      return o;
    };
    const tubeAlong = (pts: [number, number, number][], r: number, m: THREE.Material, seg = 24, cast = true) =>
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), seg, r, 8, false), m, 0, 0, 0, cast);

    // rangka pipa (sasis) dan lantai aluminium
    for (const sx of [-1, 1]) {
      tubeAlong([[0.34 * sx, 0.3, 1.32], [0.5 * sx, 0.28, 0.7], [0.56 * sx, 0.28, -0.2], [0.56 * sx, 0.3, -1.0], [0.44 * sx, 0.34, -1.3]], 0.035, s.frame);
      tubeAlong([[0.5 * sx, 0.28, 0.75], [0.82 * sx, 0.3, 0.95]], 0.03, s.frame, 6);
      tubeAlong([[0.56 * sx, 0.3, -0.75], [0.86 * sx, 0.38, -0.82]], 0.03, s.frame, 6);
    }
    tubeAlong([[-0.56, 0.3, -0.55], [0.56, 0.3, -0.55]], 0.03, s.frame, 6);
    tubeAlong([[-0.5, 0.3, 0.55], [0.5, 0.3, 0.55]], 0.03, s.frame, 6);
    add(new THREE.BoxGeometry(0.98, 0.025, 1.9), s.alu, 0, 0.27, 0.05);
    // bemper belakang
    tubeAlong([[-0.95, 0.42, -1.25], [-0.9, 0.42, -1.48], [0, 0.42, -1.55], [0.9, 0.42, -1.48], [0.95, 0.42, -1.25]], 0.045, s.frame);

    // fairing depan + panel nomor
    add(s.nose, paint);
    const plate = add(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ map: X.numberPlate(num), roughness: 0.5 }), 0, 0.6, 1.08, false);
    plate.rotation.x = -0.62;
    add(s.spoilerF, paint, 0, 0.3, 1.5);
    // side pod (bumper samping)
    const podL = add(s.pod, decal, -0.86, 0.36, -0.02);
    podL.scale.x = -1;
    add(s.pod, decal, 0.86, 0.36, -0.02);

    // jok bucket
    add(s.seat, s.seatM, 0, 0.36, -0.6);
    // mesin di sisi kanan + filter udara + rantai
    const eng = new THREE.Group();
    eng.position.set(0.5, 0.52, -0.85);
    b.add(eng);
    add(new THREE.BoxGeometry(0.3, 0.32, 0.36), s.engine, 0, 0, 0, true, eng);
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.36, 0.014, 0.4), s.metal, 0, 0.17 + i * 0.03, 0, false, eng);
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 18).rotateZ(Math.PI / 2), s.filter, 0.08, 0.1, 0.32, true, eng);
    add(new THREE.BoxGeometry(0.03, 0.08, 0.55), s.dark, 0.27, -0.2, -0.15, false, eng);
    // knalpot melengkung ke belakang
    tubeAlong([[0.42, 0.62, -0.68], [0.25, 0.7, -0.9], [0.22, 0.66, -1.22], [0.28, 0.62, -1.4]], 0.05, s.chrome, 24);
    add(new THREE.CylinderGeometry(0.075, 0.065, 0.3, 14).rotateX(Math.PI / 2), s.metal, 0.28, 0.62, -1.4);

    // kolom setir + setir balap kecil
    const col = new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8);
    col.rotateX(-1.05);
    add(col, s.frame, 0, 0.6, 0.42, false);
    const sw = new THREE.Group();
    sw.position.set(0, 0.86, 0.18);
    sw.rotation.x = -0.95;
    b.add(sw);
    add(new THREE.TorusGeometry(0.16, 0.022, 8, 28), s.grip, 0, 0, 0, false, sw);
    add(new THREE.BoxGeometry(0.3, 0.03, 0.06), s.dark, 0, 0, 0, false, sw);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16).rotateX(Math.PI / 2), s.dark, 0, 0, 0.02, false, sw);

    // pembalap: wearpack, sarung tangan, sepatu, helm full-face dengan visor reflektif
    const suitM = new THREE.MeshStandardMaterial({ map: X.suitTex(color), roughness: 0.7 });
    const glove = s.glove;
    const drv = new THREE.Group();
    drv.position.set(0, 0.42, -0.62);
    b.add(drv);
    const P = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const o = add(g, m, x, y, z, true, drv);
      o.rotation.set(rx, ry, rz);
      return o;
    };
    // badan duduk agak bersandar
    P(s.torso, suitM, 0, 0.42, -0.02, -0.28);
    // paha ke depan, betis turun ke pedal
    for (const sx of [-1, 1]) {
      P(s.thigh, suitM, 0.12 * sx, 0.16, 0.26, Math.PI / 2 - 0.12);
      P(s.shin, suitM, 0.13 * sx, 0.12, 0.72, Math.PI / 2 + 0.25);
      P(s.boot, s.shoe, 0.13 * sx, 0.06, 0.98, 0.2);
      // lengan ke setir
      P(s.upperArm, suitM, 0.2 * sx, 0.6, 0.08, Math.PI / 2 - 0.9, 0, 0.25 * sx);
      P(s.foreArm, suitM, 0.17 * sx, 0.5, 0.42, Math.PI / 2 - 0.25, 0, 0.1 * sx);
      P(s.hand, glove, 0.14 * sx, 0.46, 0.66);
    }
    P(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), s.dark, 0, 0.83, -0.12, -0.2);
    const head = new THREE.Group();
    head.position.set(0, 1.42, -0.72);
    const helmetM = new THREE.MeshPhysicalMaterial({ map: X.helmetTex(color), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 22), helmetM);
    shell.scale.set(0.95, 1.02, 1.12);
    shell.castShadow = shadows;
    head.add(shell);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 14, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), helmetM);
    chin.position.set(0, -0.06, 0.06);
    chin.scale.set(1.05, 0.9, 1.2);
    head.add(chin);
    // visor: bagian bola di depan (phi 0,5π = +z), gelap, memantulkan langit
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.205, 28, 14, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.36, Math.PI * 0.2), s.visor);
    visor.scale.set(0.97, 1.03, 1.15);
    head.add(visor);
    b.add(head);
    this.head = head;

    // roda: belakang besar, depan kecil dengan pivot belok
    const mkWheel = (x: number, z: number, front: boolean) => {
      const piv = new THREE.Group();
      piv.position.set(x, front ? 0.29 : 0.36, z);
      const w = new THREE.Group();
      const t = new THREE.Mesh(front ? s.tireF : s.tire, s.rubber);
      t.castShadow = shadows;
      const r = new THREE.Mesh(front ? s.rimF : s.rim, s.metal);
      w.add(t, r);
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
