// Properti lingkungan bersama untuk game Party Kit: kubah langit bergradasi dengan awan, rumah kampung beratap
// genteng pelana, pohon (mangga dan kelapa), tiang lampu, umbul-umbul merah putih, pagar bambu, dan tribun penonton.
import * as THREE from 'three';
import { mesh, pbr, solid } from './stage';
import { brick, cnv, concrete, fabric, glow, redWhite, rng, toTex, wood } from './tex';

/** Kubah langit: gradien vertikal + awan tipis dari canvas. */
export function skyDome(scene: THREE.Scene, top: string, horizon: string, bottom = horizon, clouds = 0.6) {
  const [c, g] = cnv(1024, 512);
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, top);
  gr.addColorStop(0.48, horizon);
  gr.addColorStop(0.52, bottom);
  gr.addColorStop(1, bottom);
  g.fillStyle = gr;
  g.fillRect(0, 0, 1024, 512);
  const r = rng(91);
  if (clouds > 0) {
    for (let i = 0; i < 90; i++) {
      const x = r() * 1024, y = 90 + r() * 150, w = 40 + r() * 120;
      for (let k = 0; k < 6; k++) {
        const cx = x + (r() - 0.5) * w, cy = y + (r() - 0.5) * w * 0.15, rad = w * (0.2 + r() * 0.25);
        const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        cg.addColorStop(0, `rgba(255,255,255,${0.12 * clouds})`);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = cg;
        g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    }
  }
  const t = toTex(c, false);
  t.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -1;
  scene.add(dome);
  return dome;
}

const roofTex = () => {
  const [c, g] = cnv(256, 256);
  const r = rng(44);
  g.fillStyle = '#7a2e1a';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const x = col * 16 + (row % 2 ? 8 : 0), y = row * 16;
      const k = 0.8 + r() * 0.4;
      g.fillStyle = `rgb(${Math.round(150 * k)},${Math.round(62 * k)},${Math.round(36 * k)})`;
      g.beginPath();
      g.ellipse(x + 8, y + 9, 8, 9, 0, 0, Math.PI);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x, y + 14, 16, 2);
    }
  }
  return toTex(c);
};
let roofT: THREE.Texture | null = null;

/** Rumah kampung: dinding plester/bata, atap pelana genteng, jendela kayu berkaca, pintu, teras kecil. */
export function house(w: number, h: number, d: number, wall: string, seed: number, brickWall = false) {
  const g = new THREE.Group();
  const wm = new THREE.MeshStandardMaterial({ map: brickWall ? brick('#9b4a32', seed) : concrete(wall, seed), roughness: 0.95 });
  if (wm.map) wm.map.repeat.set(w / 4, h / 4);
  const body = mesh(new THREE.BoxGeometry(w, h, d), wm);
  body.position.y = h / 2;
  g.add(body);
  // atap pelana: prisma segitiga memanjang
  roofT ??= roofTex();
  const rm = new THREE.MeshStandardMaterial({ map: roofT, roughness: 0.75 });
  const rh = d * 0.42;
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2 - 0.5, 0);
  shape.lineTo(0, rh);
  shape.lineTo(d / 2 + 0.5, 0);
  shape.lineTo(-d / 2 - 0.5, 0);
  const roof = mesh(new THREE.ExtrudeGeometry(shape, { depth: w + 0.8, bevelEnabled: false }), rm);
  roof.rotation.y = Math.PI / 2;
  roof.position.set(-w / 2 - 0.4, h, 0);
  (roof.material as THREE.MeshStandardMaterial).map!.repeat.set(0.4, 0.4);
  g.add(roof);
  const gableM = new THREE.MeshStandardMaterial({ map: concrete(wall, seed + 1), roughness: 0.95 });
  const gs = new THREE.Shape();
  gs.moveTo(-d / 2, 0);
  gs.lineTo(0, rh - 0.1);
  gs.lineTo(d / 2, 0);
  for (const sx of [-1, 1]) {
    const gab = mesh(new THREE.ShapeGeometry(gs), gableM);
    gab.rotation.y = (sx * Math.PI) / 2;
    gab.position.set((sx * w) / 2, h, 0);
    g.add(gab);
  }
  // jendela dan pintu di sisi depan (+z)
  const frame = new THREE.MeshStandardMaterial({ map: wood('#5a3620', seed), roughness: 0.7 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#2a3a48', roughness: 0.05, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.5 });
  const nWin = Math.max(1, Math.floor(w / 3));
  for (let i = 0; i < nWin; i++) {
    const x = -w / 2 + (w / (nWin + 1)) * (i + 1) + (i === 0 ? -0.4 : 0.4);
    const fr = mesh(new THREE.BoxGeometry(1.2, 1.35, 0.1), frame);
    fr.position.set(x, h * 0.55, d / 2 + 0.02);
    g.add(fr);
    const gl = mesh(new THREE.PlaneGeometry(1.0, 1.15), glass, false);
    gl.position.set(x, h * 0.55, d / 2 + 0.08);
    g.add(gl);
    const bar = mesh(new THREE.BoxGeometry(0.06, 1.15, 0.04), frame, false);
    bar.position.set(x, h * 0.55, d / 2 + 0.1);
    g.add(bar);
  }
  const door = mesh(new THREE.BoxGeometry(1.0, 2.1, 0.08), frame);
  door.position.set(w * 0.05, 1.05, d / 2 + 0.03);
  g.add(door);
  const step = mesh(new THREE.BoxGeometry(1.6, 0.16, 0.7), new THREE.MeshStandardMaterial({ map: concrete('#9a958c', seed + 2), roughness: 0.9 }));
  step.position.set(w * 0.05, 0.08, d / 2 + 0.35);
  g.add(step);
  return g;
}

/** Material daun dengan tekstur helai (bintik terang-gelap) agar tidak terlihat seperti bola polos. */
function leafMat(col: string) {
  return pbr(`leaf|${col}`, () => {
    const [c, g] = cnv(128, 128);
    const r = rng(col.length * 13);
    g.fillStyle = col;
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(160,200,90,0.35)' : 'rgba(10,30,5,0.4)';
      g.beginPath();
      g.ellipse(r() * 128, r() * 128, 2 + r() * 3, 1 + r() * 1.5, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    return { map: toTex(c), roughness: 0.82, flatShading: false };
  });
}

/** Gumpalan daun: ikosahedron detail tinggi dengan permukaan bergelombang acak. */
function leafClump(rad: number, seed: number) {
  const geo = new THREE.IcosahedronGeometry(rad, 3);
  const r = rng(seed);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const bumps = Array.from({ length: 8 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    // derau dari posisi (bukan acak per titik): titik yang sama di dua segitiga bergeser sama, jadi tidak ada celah
    let k = 0.85 + Math.sin(n.x * 12.9 + n.y * 78.2 + n.z * 37.7 + seed) * 0.05;
    for (const b of bumps) k += Math.max(0, n.dot(b)) ** 6 * 0.25;
    v.copy(n.multiplyScalar(rad * k));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tekstur ranting berdaun (alfa): 6-9 daun lonjong berurat pada satu tangkai, dipakai sebagai kartu daun. */
let leafCardTex: THREE.CanvasTexture | null = null;
function leafCard() {
  if (leafCardTex) return leafCardTex;
  const [c, g] = cnv(256, 256);
  const r = rng(77);
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = '#4a3a22';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(128, 250);
  g.quadraticCurveTo(120, 150, 132, 40);
  g.stroke();
  for (let i = 0; i < 9; i++) {
    const t = 0.15 + (i / 9) * 0.8;
    const y = 250 - t * 210, side = i % 2 ? 1 : -1;
    const ang = side * (0.6 + r() * 0.5) - Math.PI / 2;
    const len = 46 + r() * 24, wid = 15 + r() * 6;
    g.save();
    g.translate(128 + side * 3, y);
    g.rotate(ang + Math.PI / 2);
    const grd = g.createLinearGradient(0, 0, 0, -len);
    const l = 34 + r() * 14;
    grd.addColorStop(0, `hsl(${96 + r() * 18},45%,${l - 10}%)`);
    grd.addColorStop(1, `hsl(${88 + r() * 22},50%,${l + 6}%)`);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.3, wid * 0.8, -len * 0.8, 0, -len);
    g.bezierCurveTo(-wid * 0.8, -len * 0.8, -wid, -len * 0.3, 0, 0);
    g.fill();
    g.strokeStyle = 'rgba(220,240,170,0.35)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, -2);
    g.lineTo(0, -len + 4);
    g.stroke();
    g.restore();
  }
  leafCardTex = toTex(c, false);
  return leafCardTex;
}

const leafCardMat = () =>
  pbr('leafcard', () => ({ map: leafCard(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 })) as THREE.MeshStandardMaterial;
let leafDepth: THREE.MeshDepthMaterial | null = null;

/**
 * Tajuk daun realistis: inti gelap (gumpalan) + ratusan kartu ranting berdaun yang menghadap acak di permukaannya,
 * dengan variasi warna per kartu. Bayangan memakai alfa daun sehingga jatuh berbintik seperti di bawah pohon asli.
 */
function foliage(rad: number, seed: number, cards: number, shadows: boolean) {
  const g = new THREE.Group();
  const core = mesh(leafClump(rad * 0.66, seed), leafMat('#24461a'), shadows);
  g.add(core);
  const geo = new THREE.PlaneGeometry(0.62, 0.62);
  geo.translate(0, 0.25, 0);
  const im = new THREE.InstancedMesh(geo, leafCardMat(), cards);
  im.castShadow = shadows;
  im.receiveShadow = true;
  im.userData.noAO = true;
  if (shadows) {
    leafDepth ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafCard(), alphaTest: 0.45, side: THREE.DoubleSide });
    im.customDepthMaterial = leafDepth;
  }
  const r = rng(seed * 7 + 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < cards; i++) {
    const n = new THREE.Vector3(r() * 2 - 1, r() * 1.6 - 0.6, r() * 2 - 1).normalize();
    p.copy(n).multiplyScalar(rad * (0.6 + r() * 0.42));
    // kartu mengarah keluar dari pusat tajuk lalu diputar acak di sumbunya
    e.set(-Math.PI / 2 + Math.acos(Math.max(-1, Math.min(1, n.y))) + (r() - 0.5) * 0.9, Math.atan2(n.x, n.z) + (r() - 0.5) * 1.2, (r() - 0.5) * 2.4);
    q.setFromEuler(e);
    const k = 0.75 + r() * 0.6;
    sc.set(k, k, k);
    m.compose(p, q, sc);
    im.setMatrixAt(i, m);
    // atas lebih terang (kena matahari), bawah lebih gelap/kebiruan
    const lift = 0.78 + n.y * 0.18 + r() * 0.18;
    const warm = r();
    col.setRGB(lift * (0.85 + warm * 0.25), lift * (0.95 + r() * 0.1), lift * (0.75 + (1 - warm) * 0.2));
    im.setColorAt(i, col);
  }
  g.add(im);
  return g;
}

/** Pohon rindang (mangga/beringin kecil): batang bercabang + tajuk berlapis kartu daun. */
export function tree(seed: number, scale = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ map: wood('#5b4330', seed, 3), roughness: 0.95 });
  const trunk = mesh(new THREE.CylinderGeometry(0.15, 0.3, 2.8, 12), bark);
  trunk.position.y = 1.4;
  g.add(trunk);
  const clumps = 7;
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * Math.PI * 2 + r() * 0.6, rr = i === 0 ? 0 : 0.8 + r() * 0.7;
    const top = new THREE.Vector3(Math.cos(a) * rr, (i === 0 ? 4.1 : 2.9 + r() * 1.3), Math.sin(a) * rr);
    if (i > 0) {
      // cabang dari batang ke tiap gumpalan tajuk
      const from = new THREE.Vector3(0, 2.3 + r() * 0.5, 0);
      const dir = top.clone().sub(from);
      const br = mesh(new THREE.CylinderGeometry(0.05, 0.1, dir.length(), 7), bark);
      br.position.copy(from).addScaledVector(dir, 0.5);
      br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      g.add(br);
    }
    const f = foliage(0.85 + r() * 0.4, seed * 31 + i, 230, true);
    f.position.copy(top);
    f.rotation.y = r() * 6;
    g.add(f);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Pohon kelapa: batang melengkung bercincin dan pelepah daun. */
export function palm(seed: number, scale = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bark = solid('#8a7356', 0.9);
  const seg = 8;
  let x = 0, y = 0;
  const lean = 0.08 + r() * 0.1;
  for (let i = 0; i < seg; i++) {
    const s = mesh(new THREE.CylinderGeometry(0.15 - i * 0.008, 0.17 - i * 0.008, 0.75, 8), bark);
    x += lean * i * 0.12;
    y += 0.72;
    s.position.set(x, y - 0.36, 0);
    s.rotation.z = -lean * i * 0.16;
    g.add(s);
  }
  const leafM = new THREE.MeshStandardMaterial({ color: '#3d6b26', roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const leaf = mesh(new THREE.PlaneGeometry(0.5, 2.6, 1, 6), leafM);
    const pos = leaf.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const ly = pos.getY(k) + 1.3;
      pos.setZ(k, -0.12 * ly * ly);
      pos.setX(k, pos.getX(k) * Math.sin((ly / 2.6) * Math.PI));
    }
    leaf.geometry.computeVertexNormals();
    leaf.geometry.translate(0, 1.3, 0);
    leaf.position.set(x, y, 0);
    leaf.rotation.set(-1.0, a, 0, 'YXZ');
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Tiang lampu jalan dengan cahaya hangat. */
export function lampPost(on = true) {
  const g = new THREE.Group();
  const pm = solid('#34373c', 0.45, 0.7);
  const pole = mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 10), pm);
  pole.position.y = 2.2;
  g.add(pole);
  const arm = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.9), pm);
  arm.position.set(0, 4.35, 0.4);
  g.add(arm);
  const head = mesh(new THREE.CylinderGeometry(0.1, 0.22, 0.18, 12), pm);
  head.position.set(0, 4.28, 0.85);
  g.add(head);
  if (on) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('rgba(255,232,180,1)', 'rgba(255,190,110,0.3)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(0, 4.12, 0.85);
    s.scale.setScalar(1.2);
    g.add(s);
  }
  return g;
}

/** Tali umbul-umbul segitiga merah putih yang melengkung di antara dua titik. */
export function bunting(a: THREE.Vector3, b: THREE.Vector3, n = 16) {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * 0.6;
    pts.push(p);
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#333' }));
  g.add(line);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.18, 0, 0, 0.18, 0, 0, 0, -0.42, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  tri.computeVertexNormals();
  const red = new THREE.MeshStandardMaterial({ color: '#d0202b', side: THREE.DoubleSide, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', side: THREE.DoubleSide, roughness: 0.8 });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(tri, i % 2 ? white : red);
    m.position.copy(pts[i].clone().lerp(pts[i + 1], 0.5));
    m.lookAt(m.position.clone().add(new THREE.Vector3(b.z - a.z, 0, a.x - b.x)));
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

/** Umbul-umbul tiang bambu tinggi dengan kain merah putih memanjang. */
export function flagPole(h = 6) {
  const g = new THREE.Group();
  const bam = solid('#c9a965', 0.7);
  const pole = mesh(new THREE.CylinderGeometry(0.04, 0.06, h, 8), bam);
  pole.position.y = h / 2;
  g.add(pole);
  const cloth = mesh(new THREE.PlaneGeometry(0.5, h * 0.55, 1, 10), new THREE.MeshStandardMaterial({ map: redWhite(), side: THREE.DoubleSide, roughness: 0.85 }));
  const pos = cloth.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getY(i) * 2.2) * 0.12);
  cloth.geometry.computeVertexNormals();
  cloth.rotation.z = 0;
  cloth.position.set(0.27, h - h * 0.3, 0);
  g.add(cloth);
  return g;
}

/** Pagar bambu sepanjang len (sumbu x). */
export function bambooFence(len: number) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#b89a5e', roughness: 0.75 });
  const geo = new THREE.CylinderGeometry(0.045, 0.045, 1.1, 7);
  const n = Math.round(len / 0.12);
  const inst = new THREE.InstancedMesh(geo, m, n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(-len / 2 + i * 0.12, 0.55 + Math.sin(i * 7.1) * 0.04, 0);
    o.updateMatrix();
    inst.setMatrixAt(i, o.matrix);
  }
  inst.castShadow = inst.receiveShadow = true;
  g.add(inst);
  for (const y of [0.3, 0.85]) {
    const rail = mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 7), m);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, y, 0.06);
    g.add(rail);
  }
  return g;
}

/** Tenda terpal (tenda hajatan) berwarna, untuk latar lomba. */
export function tent(w: number, d: number, color: string) {
  const g = new THREE.Group();
  const pm = solid('#9aa0a6', 0.4, 0.8);
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
    const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), pm);
    p.position.set(x, 1.3, z);
    g.add(p);
  }
  const cloth = new THREE.MeshStandardMaterial({ map: fabric(color, 5), side: THREE.DoubleSide, roughness: 0.85 });
  const top = mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.2, 1.1, 4, 1, true), cloth);
  top.rotation.y = Math.PI / 4;
  top.scale.set(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414);
  top.position.y = 3.15;
  g.add(top);
  const skirt = mesh(new THREE.BoxGeometry(w, 0.35, d), cloth);
  skirt.position.y = 2.45;
  (skirt.material as THREE.Material).side = THREE.DoubleSide;
  g.add(skirt);
  return g;
}
