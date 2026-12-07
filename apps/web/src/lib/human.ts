// Model manusia bergaya realistis untuk game 3D (Matchday Football, Center Court Tennis), dibangun prosedural tanpa
// file model: tubuh dari profil "lathe" (dada, pinggang, betis, otot lengan), wajah bertekstur (mata, alis, bibir),
// hidung, telinga, empat gaya rambut, kaus kain dengan panel samping, kerah dan manset, celana berpipa, kaus kaki
// dengan lis, dan sepatu bersol. Bagian-bagian diisi ke grup sendi yang sudah ada (pinggul, lutut, bahu, siku), jadi
// animasi prosedural masing-masing game tetap dipakai. Bagian per sendi digabung per material agar draw call sedikit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface HumanRig {
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  sh: THREE.Group[];
  el: THREE.Group[];
  hip: THREE.Group[];
  knee: THREE.Group[];
}

export interface HumanLook {
  seed: number;
  skin: string;
  hair: string;
  shirt: string;
  /** kerah, panel samping, manset */
  trim: string;
  shorts: string;
  /** warna kaus kaki panjang (sepak bola); null = kaus kaki pendek putih, betis terlihat (tenis) */
  socks: string | null;
  sockTrim?: string;
  shoe: string;
  shoeSole: string;
  /** sarung tangan kiper */
  gloves?: string | null;
  longSleeves?: boolean;
  band?: string | null;
  shadows: boolean;
}

/* ---------------------------------------------------------------- geometri */
const V2 = (r: number, y: number) => new THREE.Vector2(Math.max(r, 1e-4), y);

/** Profil diputar (atas ke bawah ditulis sebagai [r, y]); dibalik ke urutan bawah-ke-atas yang diharapkan Lathe. */
function lathe(pts: [number, number][], seg = 14) {
  const ordered = [...pts].sort((a, b) => a[1] - b[1]);
  return new THREE.LatheGeometry(ordered.map(([r, y]) => V2(r, y)), seg);
}

/** Anggota tubuh dari sendi (y=0) ke bawah sepanjang len, meruncing r0 -> r1, dengan tonjolan otot. */
function limb(len: number, r0: number, r1: number, bulge = 0, at = 0.35, seg = 12) {
  const pts: [number, number][] = [[0, r0 * 0.75], [r0 * 0.72, r0 * 0.5], [r0 * 0.96, r0 * 0.18]];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / 0.24) ** 2)), -len * t]);
  }
  pts.push([r1 * 0.95, -len - r1 * 0.22], [r1 * 0.68, -len - r1 * 0.55], [0, -len - r1 * 0.75]);
  return lathe(pts, seg);
}

/** Tabung terbuka-tutup (lengan kaus, pipa celana, kaus kaki). */
function tube(y0: number, y1: number, r0: number, r1: number, seg = 14) {
  return lathe([[0, y0 + 0.004], [r0 * 0.9, y0 + 0.003], [r0, y0], [(r0 + r1) / 2 + 0.002, (y0 + y1) / 2], [r1, y1], [r1 * 0.9, y1 - 0.003], [0, y1 - 0.004]], seg);
}

const sphere = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();

/** Pengumpul bagian per grup sendi: digabung per material saat flush(). */
class Parts {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
    const g = geo.index ? geo.clone() : geo.clone();
    tmpE.set(r[0], r[1], r[2]);
    tmpQ.setFromEuler(tmpE);
    tmpM.compose(new THREE.Vector3(...p), tmpQ, new THREE.Vector3(...s));
    g.applyMatrix4(tmpM);
    let list = this.by.get(m);
    if (!list) this.by.set(m, (list = []));
    list.push(g);
  }
  flush(parent: THREE.Object3D, shadows: boolean) {
    for (const [m, list] of this.by) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(merged!, m);
      mesh.castShadow = shadows;
      parent.add(mesh);
    }
    this.by.clear();
  }
}

/* ---------------------------------------------------------------- tekstur */
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  if (k < 0) c.lerp(new THREE.Color('#000'), -k);
  else c.lerp(new THREE.Color('#fff'), k);
  return '#' + c.getHexString();
}

/** Tenunan kain halus + lipatan lembut. */
function fabric(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < h; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.025 + rnd() * 0.03})`;
    g.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    g.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.025})`;
    g.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < 7; i++) {
    const x = rnd() * w, wd = 6 + rnd() * 14;
    const gr = g.createLinearGradient(x - wd, 0, x + wd, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, `rgba(0,0,0,${0.05 + rnd() * 0.06})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - wd, 0, wd * 2, h);
  }
}

/** Kaus (u: 0 = depan, 0.25 = samping kiri model, 0.5 = punggung; v: 0 = bawah, 1 = atas). */
function shirtTex(base: string, trim: string, seed: number) {
  return canvasTex(`shirt|${base}|${trim}`, 256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    fabric(g, w, h, seed);
    // panel samping
    for (const u of [0.25, 0.75]) {
      const gr = g.createLinearGradient((u - 0.05) * w, 0, (u + 0.05) * w, 0);
      gr.addColorStop(0, base);
      gr.addColorStop(0.3, trim);
      gr.addColorStop(0.7, trim);
      gr.addColorStop(1, base);
      g.globalAlpha = 0.85;
      g.fillStyle = gr;
      g.fillRect((u - 0.05) * w, h * 0.18, w * 0.1, h * 0.62);
      g.globalAlpha = 1;
    }
    // kerah (atas) dan ujung kaus (bawah)
    g.fillStyle = trim;
    g.fillRect(0, h * 0.04, w, h * 0.05);
    g.fillStyle = shade(base, -0.25);
    g.fillRect(0, h * 0.95, w, h * 0.05);
  });
}

function plainTex(base: string, trim: string | null, seed: number, band: [number, number] | null) {
  return canvasTex(`plain|${base}|${trim}|${band}`, 128, 128, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    fabric(g, w, h, seed + 3);
    if (trim && band) {
      g.fillStyle = trim;
      g.fillRect(0, h * (1 - band[1]), w, h * (band[1] - band[0]));
    }
  });
}

/** Wajah di tekstur bola kepala (SphereGeometry: depan +z ada di u = 0.25). */
function faceTex(skin: string, hair: string, seed: number) {
  return canvasTex(`face|${skin}|${hair}|${seed % 3}`, 256, 128, (g, w, h) => {
    g.fillStyle = skin;
    g.fillRect(0, 0, w, h);
    // bayangan rahang/bawah dagu dan pipi merona tipis
    const jaw = g.createLinearGradient(0, h * 0.6, 0, h);
    jaw.addColorStop(0, 'rgba(0,0,0,0)');
    jaw.addColorStop(1, 'rgba(40,20,10,0.35)');
    g.fillStyle = jaw;
    g.fillRect(0, 0, w, h);
    const cx = w * 0.25;
    for (const s of [-1, 1]) {
      const ch = g.createRadialGradient(cx + s * 16, 70, 1, cx + s * 16, 70, 12);
      ch.addColorStop(0, 'rgba(190,80,70,0.16)');
      ch.addColorStop(1, 'rgba(190,80,70,0)');
      g.fillStyle = ch;
      g.fillRect(cx + s * 16 - 14, 56, 28, 28);
    }
    // rongga mata
    for (const s of [-1, 1]) {
      const ex = cx + s * 12.5, ey = 59;
      const so = g.createRadialGradient(ex, ey, 1, ex, ey, 9);
      so.addColorStop(0, 'rgba(60,30,20,0.28)');
      so.addColorStop(1, 'rgba(60,30,20,0)');
      g.fillStyle = so;
      g.fillRect(ex - 10, ey - 10, 20, 20);
      g.fillStyle = '#f4efe8';
      g.beginPath();
      g.ellipse(ex, ey, 5.2, 2.6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ['#3b2414', '#1d2a3a', '#2f3a22'][seed % 3];
      g.beginPath();
      g.arc(ex + s * 0.3, ey, 2.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#050505';
      g.beginPath();
      g.arc(ex + s * 0.3, ey, 1.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(ex - 0.6, ey - 1.4, 1, 1);
      g.strokeStyle = 'rgba(30,15,8,0.8)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(ex, ey - 0.2, 5.4, 2.8, 0, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
      // alis
      g.strokeStyle = hair;
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex - s * 5.5, ey - 5.5);
      g.quadraticCurveTo(ex, ey - 8.2, ex + s * 5.5, ey - 6.5);
      g.stroke();
    }
    // bibir
    const lip = shade(skin, -0.28);
    g.fillStyle = lip;
    g.beginPath();
    g.moveTo(cx - 7, 82);
    g.quadraticCurveTo(cx, 79, cx + 7, 82);
    g.quadraticCurveTo(cx, 86.5, cx - 7, 82);
    g.fill();
    g.strokeStyle = 'rgba(40,15,10,0.6)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(cx - 7, 82);
    g.quadraticCurveTo(cx, 83, cx + 7, 82);
    g.stroke();
    // rambut janggut tipis untuk sebagian pemain
    if (seed % 4 === 1) {
      g.fillStyle = hair;
      g.globalAlpha = 0.35;
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * Math.PI, rr = 20 + Math.random() * 8;
        g.fillRect(cx + Math.cos(a) * rr * 1.1, 72 + Math.sin(a) * rr * 0.75, 1, 1);
      }
      g.globalAlpha = 1;
    }
  });
}

function hairTex(hair: string, curly: boolean) {
  return canvasTex(`hair|${hair}|${curly}`, 128, 64, (g, w, h) => {
    g.fillStyle = hair;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.strokeStyle = Math.random() < 0.5 ? shade(hair, 0.18) : shade(hair, -0.35);
      g.globalAlpha = 0.5;
      g.lineWidth = 1;
      g.beginPath();
      if (curly) g.arc(x, y, 1.5 + Math.random() * 1.5, 0, Math.PI * 1.5);
      else {
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 3, y + 5 + Math.random() * 5);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }, true);
}

/* ---------------------------------------------------------------- material */
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(key: string, make: () => THREE.MeshStandardMaterial) {
  let m = matCache.get(key);
  if (!m) matCache.set(key, (m = make()));
  return m;
}
const std = (color: string, rough: number, map?: THREE.Texture, metal = 0) =>
  mat(`${color}|${rough}|${map?.uuid ?? ''}|${metal}`, () => new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : color, map: map ?? null, roughness: rough, metalness: metal }));

/* ---------------------------------------------------------------- tubuh */
let GEO: Record<string, THREE.BufferGeometry> | null = null;
function geo() {
  if (GEO) return GEO;
  GEO = {
    // badan dari pinggang (y=-0.04) ke pangkal leher (y=0.56), lebar bahu di y 0.4-0.46
    torso: lathe([[0, 0.575], [0.07, 0.565], [0.13, 0.535], [0.178, 0.485], [0.19, 0.43], [0.185, 0.36], [0.172, 0.28], [0.158, 0.18], [0.15, 0.09], [0.152, 0.0], [0.14, -0.035], [0, -0.045]], 18),
    shorts: lathe([[0, 0.135], [0.15, 0.128], [0.157, 0.07], [0.163, 0.0], [0.165, -0.05], [0.14, -0.08], [0, -0.085]], 18),
    shortsLeg: tube(0.02, -0.17, 0.092, 0.086),
    neck: new THREE.CylinderGeometry(0.047, 0.054, 0.13, 12),
    head: sphere(0.1, 24, 18),
    jaw: sphere(0.072, 16, 10),
    nose: sphere(0.02, 10, 8),
    ear: sphere(0.026, 10, 8),
    hairCrop: new THREE.SphereGeometry(0.106, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairBuzz: new THREE.SphereGeometry(0.103, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairCurl: new THREE.SphereGeometry(0.118, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    pony: limb(0.13, 0.03, 0.018, 0.008, 0.3, 8),
    band: new THREE.CylinderGeometry(0.109, 0.109, 0.026, 24, 1, true),
    deltoid: sphere(0.064, 14, 10),
    upper: limb(0.27, 0.056, 0.043, 0.01, 0.38),
    sleeve: tube(0.03, -0.14, 0.072, 0.064),
    longSleeve: tube(0.0, -0.26, 0.058, 0.05),
    fore: limb(0.24, 0.046, 0.031, 0.009, 0.22),
    palm: sphere(1, 12, 8),
    thumb: limb(0.045, 0.012, 0.009, 0, 0.3, 6),
    thigh: limb(0.42, 0.078, 0.05, 0.012, 0.3),
    kneecap: sphere(0.046, 12, 8),
    shin: limb(0.4, 0.05, 0.033, 0.006, 0.3),
    calf: sphere(1, 12, 10),
    sock: tube(-0.03, -0.41, 0.057, 0.04),
    sockTop: tube(-0.02, -0.06, 0.06, 0.059),
    ankleSock: tube(-0.33, -0.42, 0.042, 0.04),
    shoeUpper: sphere(1, 16, 10),
    sole: new THREE.BoxGeometry(0.096, 0.018, 0.265),
  };
  return GEO;
}

/** Mengisi grup sendi rig dengan model detail. Mengembalikan objek sudut raket/tangan kanan bila perlu. */
export function buildHuman(rig: HumanRig, look: HumanLook) {
  const G = geo();
  const sd = look.seed;
  const skinM = std(look.skin, 0.58);
  const faceM = std('#fff', 0.6, faceTex(look.skin, look.hair, sd));
  const curly = sd % 4 === 2;
  const hairM = std('#fff', 0.85, hairTex(look.hair, curly));
  const shirtM = std('#fff', 0.72, shirtTex(look.shirt, look.trim, sd));
  const shortsM = std('#fff', 0.74, plainTex(look.shorts, look.trim, sd, [0.0, 0.08]));
  const sockM = look.socks ? std('#fff', 0.85, plainTex(look.socks, look.sockTrim ?? look.trim, sd, [0.82, 0.92])) : std('#f3f3f0', 0.85);
  const shoeM = std(look.shoe, 0.42);
  const soleM = std(look.shoeSole, 0.6);
  const gloveM = look.gloves ? std(look.gloves, 0.55) : null;
  const S = look.shadows;

  // celana dan badan
  let p = new Parts();
  p.add(G.shorts, shortsM, [0, 0.02, 0], [0, 0, 0], [1.08, 1, 0.78]);
  p.flush(rig.body, S);
  p = new Parts();
  p.add(G.torso, shirtM, [0, 0, 0], [0, 0, 0], [1.12, 1, 0.64]);
  p.add(G.neck, skinM, [0, 0.555, 0.005]);
  p.flush(rig.torso, S);

  // kepala
  p = new Parts();
  p.add(G.head, faceM, [0, 0.03, 0], [0, 0, 0], [0.92, 1.1, 1]);
  p.flush(rig.head, S);
  p = new Parts();
  p.add(G.jaw, skinM, [0, -0.025, 0.018], [0, 0, 0], [0.95, 0.85, 1]);
  p.add(G.nose, skinM, [0, 0.015, 0.098], [0.3, 0, 0], [0.75, 1.3, 0.9]);
  p.add(G.ear, skinM, [0.093, 0.02, -0.005], [0, 0, 0], [0.42, 1, 0.75]);
  p.add(G.ear, skinM, [-0.093, 0.02, -0.005], [0, 0, 0], [0.42, 1, 0.75]);
  p.flush(rig.head, S);
  p = new Parts();
  const style = sd % 4;
  if (style === 0) p.add(G.hairCrop, hairM, [0, 0.038, -0.008], [-0.32, 0, 0], [0.95, 1.08, 1.04]);
  else if (style === 1) p.add(G.hairBuzz, hairM, [0, 0.036, -0.004], [-0.28, 0, 0], [0.94, 1.08, 1.02]);
  else if (style === 2) p.add(G.hairCurl, hairM, [0, 0.045, -0.012], [-0.3, 0, 0], [1, 1.05, 1.05]);
  else {
    p.add(G.hairCrop, hairM, [0, 0.038, -0.01], [-0.36, 0, 0], [0.97, 1.1, 1.06]);
    p.add(G.pony, hairM, [0, 0.07, -0.1], [-2.5, 0, 0]);
  }
  p.flush(rig.head, S);
  if (look.band) {
    const bm = new THREE.Mesh(G.band, mat(`band|${look.band}`, () => new THREE.MeshStandardMaterial({ color: look.band!, roughness: 0.8, side: THREE.DoubleSide })));
    bm.position.y = 0.07;
    bm.rotation.x = -0.14;
    bm.scale.set(0.95, 1, 1.03);
    rig.head.add(bm);
  }

  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? 1 : -1;
    // lengan atas
    p = new Parts();
    p.add(G.deltoid, shirtM, [-0.012 * sx, -0.01, 0], [0, 0, 0], [1, 1, 0.92]);
    p.add(look.longSleeves ? G.longSleeve : G.sleeve, shirtM, [0, 0, 0], [0, 0, 0], [1, 1, 0.94]);
    p.flush(rig.sh[s], S);
    if (!look.longSleeves) {
      p = new Parts();
      p.add(G.upper, skinM, [0, -0.02, 0], [0, 0, 0], [1, 1, 0.92]);
      p.flush(rig.sh[s], S);
    }
    // lengan bawah dan tangan
    p = new Parts();
    if (look.longSleeves) p.add(G.longSleeve, shirtM, [0, 0.0, 0], [0, 0, 0], [0.9, 0.95, 0.9]);
    else p.add(G.fore, skinM, [0, 0, 0], [0, 0, 0], [1, 1, 0.88]);
    const hm = gloveM ?? skinM;
    const hs = gloveM ? 1.35 : 1;
    p.add(G.palm, hm, [0, -0.29, 0.004], [0, 0, 0], [0.032 * hs, 0.05 * hs, 0.02 * hs]);
    p.add(G.thumb, hm, [0.022 * sx * hs, -0.265, 0.016], [0.5, 0, 0.5 * sx]);
    p.flush(rig.el[s], S);

    // pipa celana dan paha
    p = new Parts();
    p.add(G.shortsLeg, shortsM, [0, 0, 0], [0, 0, 0], [1, 1, 0.95]);
    p.flush(rig.hip[s], S);
    p = new Parts();
    p.add(G.thigh, skinM, [0, -0.02, 0.004], [0, 0, 0], [1, 1, 0.96]);
    p.flush(rig.hip[s], S);

    // tulang kering, betis, kaus kaki, sepatu
    p = new Parts();
    p.add(G.kneecap, skinM, [0, 0.0, 0.016], [0, 0, 0], [1, 0.9, 0.8]);
    if (!look.socks) {
      p.add(G.shin, skinM);
      p.add(G.calf, skinM, [0, -0.13, -0.018], [0, 0, 0], [0.047, 0.095, 0.046]);
    }
    p.flush(rig.knee[s], S);
    p = new Parts();
    if (look.socks) {
      p.add(G.sock, sockM, [0, 0, 0], [0, 0, 0], [1, 1, 0.98]);
      p.add(G.calf, sockM, [0, -0.135, -0.02], [0, 0, 0], [0.05, 0.1, 0.048]);
      p.add(G.sockTop, sockM, [0, 0, 0]);
    } else p.add(G.ankleSock, sockM);
    p.flush(rig.knee[s], S);
    p = new Parts();
    p.add(G.shoeUpper, shoeM, [0, -0.444, 0.045], [0, 0, 0], [0.047, 0.04, 0.122]);
    p.add(G.shoeUpper, shoeM, [0, -0.44, -0.022], [0, 0, 0], [0.045, 0.046, 0.055]);
    p.flush(rig.knee[s], S);
    p = new Parts();
    p.add(G.sole, soleM, [0, -0.476, 0.035]);
    p.flush(rig.knee[s], S);
  }
}

/** Lingkungan pantulan (IBL) dari gradien langit: material mengilap (cat, helm, bola) memantulkan langit sekitar. */
export function skyEnvironment(renderer: THREE.WebGLRenderer, top: string, horizon: string, ground: string) {
  const scene = new THREE.Scene();
  const geoSky = new THREE.SphereGeometry(10, 32, 16);
  const cTop = new THREE.Color(top), cHor = new THREE.Color(horizon), cGr = new THREE.Color(ground);
  const pos = geoSky.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    const c = y > 0 ? cHor.clone().lerp(cTop, Math.pow(y, 0.6)) : cHor.clone().lerp(cGr, Math.min(1, -y * 3));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geoSky.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geoSky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // panel terang (matahari/lampu) agar ada sorot pantulan
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.4) }));
  lamp.position.set(3, 6, 4);
  lamp.lookAt(0, 0, 0);
  scene.add(lamp);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.02);
  pm.dispose();
  geoSky.dispose();
  return rt.texture;
}
