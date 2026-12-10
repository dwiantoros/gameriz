// Studio acara kuis TV untuk game sosial Party Kit (Siapa Penyusup, Gambar Tebak, Kuis Cepat, Jawaban Ngaco):
// lantai hitam mengilap, dinding LED, lampu sorot, dan satu podium + orang 3D per pemain dengan papan nama menyala.
// Papan HTML (pertanyaan, petunjuk, voting) tampil di bagian atas layar; para pemain terlihat di bawahnya.
import * as THREE from 'three';
import { Person, outfitFor, type Pose } from './person';
import { FollowCam, mesh, solid } from './stage';
import { cnv, glow, toTex, wood } from './tex';
import type { GameCtx, KPlayer } from './types';

function ledWall(hue: string) {
  const [c, g] = cnv(1024, 512);
  const gr = g.createLinearGradient(0, 0, 1024, 512);
  gr.addColorStop(0, '#0b1030');
  gr.addColorStop(0.5, hue);
  gr.addColorStop(1, '#100820');
  g.fillStyle = gr;
  g.fillRect(0, 0, 1024, 512);
  g.globalAlpha = 0.25;
  for (let i = 0; i < 18; i++) {
    g.strokeStyle = i % 2 ? '#7dd3fc' : '#f0abfc';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 60 + i * 26);
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 60 + i * 26 + Math.sin(x / 90 + i) * 18);
    g.stroke();
  }
  g.globalAlpha = 1;
  // butir piksel LED
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 1024, 1);
  for (let x = 0; x < 1024; x += 4) g.fillRect(x, 0, 1, 512);
  return toTex(c, false);
}

function namePlate(name: string, color: string) {
  const [c, g] = cnv(512, 128);
  g.fillStyle = '#0b0d17';
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = color;
  g.fillRect(0, 0, 512, 10);
  g.fillRect(0, 118, 512, 10);
  g.font = '700 64px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name.toUpperCase(), 256, 66, 480);
  return toTex(c, false);
}

export type CoverScreen = 'draw' | 'quiz' | 'bluff' | 'impostor';

/** Gambar layar besar untuk sampul game sosial (tanpa teks, agar sama untuk edisi Indonesia dan Inggris). */
function coverScreen(kind: CoverScreen) {
  const [c, g] = cnv(1024, 576);
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  if (kind === 'draw') {
    g.fillStyle = '#fbfaf6';
    g.fillRect(0, 0, 1024, 576);
    g.strokeStyle = '#1b1b1f';
    g.lineWidth = 9;
    g.lineCap = g.lineJoin = 'round';
    // kucing duduk digambar tangan
    g.beginPath();
    g.ellipse(470, 360, 120, 130, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(470, 190, 85, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(400, 135); g.lineTo(405, 60); g.lineTo(450, 112);
    g.moveTo(490, 112); g.lineTo(535, 60); g.lineTo(540, 135);
    g.stroke();
    g.lineWidth = 6;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.arc(470 + sx * 32, 180, 9, 0, Math.PI * 2);
      g.fillStyle = '#1b1b1f';
      g.fill();
      for (const dy of [-8, 8]) {
        g.beginPath();
        g.moveTo(470 + sx * 25, 222 + dy);
        g.lineTo(470 + sx * 95, 214 + dy * 2);
        g.stroke();
      }
    }
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(585, 420);
    g.bezierCurveTo(700, 430, 720, 300, 660, 260);
    g.stroke();
    g.strokeStyle = '#e8432e';
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(380, 268); g.quadraticCurveTo(470, 300, 560, 268);
    g.stroke();
    // kotak huruf tebakan
    g.fillStyle = '#c9c6bb';
    for (let i = 0; i < 6; i++) g.fillRect(250 + i * 92, 520, 66, 10);
    // pensil warna di samping
    const cols = ['#e8432e', '#f5b31b', '#2bb34a', '#2878e6', '#1b1b1f'];
    cols.forEach((col, i) => {
      g.fillStyle = col;
      rr(860, 90 + i * 80, 90, 56, 12);
      g.fill();
    });
  } else if (kind === 'quiz') {
    const gr = g.createLinearGradient(0, 0, 0, 576);
    gr.addColorStop(0, '#12236b');
    gr.addColorStop(1, '#070d2e');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 576);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    rr(70, 50, 884, 150, 26);
    g.fill();
    g.fillStyle = '#2b3570';
    for (const [x, y, w] of [[120, 95, 600], [120, 145, 420]]) {
      rr(x, y, w, 24, 12);
      g.fill();
    }
    g.fillStyle = '#ffcf3f';
    g.beginPath();
    g.arc(860, 125, 52, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#12236b';
    g.font = '900 58px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 860, 128);
    const ans = ['#e5484d', '#2f7cf6', '#f2b91b', '#2fb457'];
    const lab = ['A', 'B', 'C', 'D'];
    ans.forEach((col, i) => {
      const x = 70 + (i % 2) * 452, y = 240 + Math.floor(i / 2) * 150;
      g.fillStyle = col;
      rr(x, y, 432, 128, 22);
      g.fill();
      if (i === 2) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 10;
        rr(x - 6, y - 6, 444, 140, 26);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath();
      g.arc(x + 64, y + 64, 38, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = col;
      g.font = '900 44px system-ui, sans-serif';
      g.fillText(lab[i], x + 64, y + 66);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      rr(x + 125, y + 52, 240 - (i % 3) * 40, 24, 12);
      g.fill();
    });
  } else if (kind === 'bluff') {
    g.fillStyle = '#2a1a05';
    g.fillRect(0, 0, 1024, 576);
    const gr = g.createRadialGradient(512, 288, 40, 512, 288, 600);
    gr.addColorStop(0, 'rgba(255,190,60,0.35)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 576);
    const cards = [[70, 80, -0.06], [300, 60, 0.04], [530, 90, -0.03], [760, 70, 0.07]] as const;
    cards.forEach(([x, y, a], i) => {
      g.save();
      g.translate(x + 100, y + 210);
      g.rotate(a);
      g.fillStyle = i === 2 ? '#ffd34d' : '#fbf6ea';
      rr(-100, -210, 200, 420, 20);
      g.fill();
      g.fillStyle = i === 2 ? '#7a4b00' : '#b7a98a';
      for (let k = 0; k < 4; k++) {
        rr(-70, -120 + k * 50, 140 - (k % 2) * 40, 20, 10);
        g.fill();
      }
      g.font = '900 120px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = i === 2 ? '#7a4b00' : '#d9cfb8';
      g.fillText(i === 2 ? '✓' : '?', 0, 120);
      g.restore();
    });
  } else {
    g.fillStyle = '#160a2b';
    g.fillRect(0, 0, 1024, 576);
    for (let i = 0; i < 5; i++) {
      const x = 60 + i * 186, y = 130;
      const odd = i === 3;
      g.fillStyle = odd ? '#e5484d' : '#efe9ff';
      rr(x, y, 160, 300, 18);
      g.fill();
      g.fillStyle = odd ? '#ffffff' : '#7a5bd6';
      // siluet orang
      g.beginPath();
      g.arc(x + 80, y + 95, 40, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(x + 80, y + 205, 62, 55, 0, Math.PI, 0);
      g.fill();
      if (odd) {
        g.fillStyle = '#e5484d';
        g.font = '900 64px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('?', x + 80, y + 98);
      }
      g.fillStyle = odd ? 'rgba(255,255,255,0.8)' : '#b9a8ee';
      rr(x + 30, y + 250, 100, 18, 9);
      g.fill();
    }
  }
  return toTex(c, false);
}

export class Studio {
  scene = new THREE.Scene();
  fc = new FollowCam(34);
  cam = this.fc.cam;
  people = new Map<string, Person>();
  private plates = new Map<string, THREE.MeshStandardMaterial>();
  private names = new Map<string, KPlayer>();
  private podium = new Map<string, THREE.Group>();
  private t = 0;
  private wall: THREE.Mesh;
  private poses = new Map<string, { pose: Pose; until: number }>();

  constructor(private ctx: GameCtx, players: KPlayer[], hue = '#3b1e8a') {
    const sc = this.scene;
    const st = ctx.stage;
    sc.background = new THREE.Color('#05060d');
    sc.environment = st.env('#1a1f40', '#6a3fd0', '#05060d');
    st.lights(sc, { sky: '#b8c4ff', ground: '#120a20', sun: '#fff1e0', sunI: 2.2, hemiI: 0.4, pos: [2, 12, 10], area: 10 });
    const floorM = new THREE.MeshPhysicalMaterial({ color: '#0d0f18', roughness: 0.18, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
    const floor = mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), floorM, false);
    sc.add(floor);
    const ringM = new THREE.MeshBasicMaterial({ color: '#7c3aed' });
    for (const r of [6.2, 8.4]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.05, 96).rotateX(-Math.PI / 2), ringM);
      ring.position.y = 0.005;
      sc.add(ring);
    }
    this.wall = mesh(new THREE.PlaneGeometry(26, 10), new THREE.MeshBasicMaterial({ map: ledWall(hue) }), false, false);
    this.wall.position.set(0, 5, -7);
    sc.add(this.wall);
    // lampu sorot gantung + kerucut cahaya halus
    for (let i = 0; i < 7; i++) {
      const x = -9 + i * 3;
      const can = mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.4, 12), solid('#1f2128', 0.4, 0.8), false);
      can.position.set(x, 7.5, -3);
      sc.add(can);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('rgba(255,255,255,1)', 'rgba(200,190,255,0.3)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.set(x, 7.3, -2.9);
      s.scale.setScalar(1.1);
      sc.add(s);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 24, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? '#a78bfa' : '#7dd3fc', transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      cone.position.set(x, 3.8, -2.6);
      sc.add(cone);
    }
    this.setPlayers(players);
    this.fc.set(new THREE.Vector3(0, 3.6, 12.5), new THREE.Vector3(0, 2.6, 0));
  }

  setPlayers(players: KPlayer[]) {
    for (const [k, p] of this.people) if (!players.some((q) => q.key === k)) {
      p.dispose();
      this.podium.get(k)?.removeFromParent();
      this.people.delete(k);
      this.podium.delete(k);
    }
    const n = players.length;
    const rows = n > 8 ? 2 : 1;
    const perRow = Math.ceil(n / rows);
    players.forEach((p, i) => {
      const row = rows === 2 && i >= perRow ? 1 : 0;
      const k = row ? i - perRow : i;
      const m = row ? n - perRow : perRow;
      const span = Math.min(16, m * 2.1);
      const x = m === 1 ? 0 : -span / 2 + (span / (m - 1)) * k;
      const z = row ? -2.4 : 0.6 - Math.abs(x) * 0.12;
      let man = this.people.get(p.key);
      if (!man) {
        man = new Person(outfitFor(p.color, p.idx * 3 + 1), p.idx * 5 + (p.cpu ? 11 : 2), this.ctx.stage.quality.shadows);
        this.scene.add(man.root);
        this.people.set(p.key, man);
        const pod = new THREE.Group();
        const body = mesh(new THREE.CylinderGeometry(0.55, 0.62, 1.05, 6), new THREE.MeshStandardMaterial({ map: wood('#2a2440', 81), roughness: 0.35, metalness: 0.3 }));
        body.position.y = 0.52;
        body.rotation.y = Math.PI / 6; // sisi datar menghadap kamera, bukan sudut
        pod.add(body);
        const top = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 6), solid('#c9ccd8', 0.2, 0.9));
        top.position.y = 1.06;
        top.rotation.y = Math.PI / 6;
        pod.add(top);
        const pm = new THREE.MeshStandardMaterial({ map: namePlate(p.name, p.color), emissive: '#ffffff', emissiveMap: namePlate(p.name, p.color), emissiveIntensity: 0.8 });
        const plate = mesh(new THREE.PlaneGeometry(1.0, 0.25), pm, false);
        plate.position.set(0, 0.75, 0.515);
        pod.add(plate);
        // pita lampu sewarna pemain di kaki podium (segi enam yang sama dengan badan podium)
        const strip = mesh(new THREE.CylinderGeometry(0.625, 0.625, 0.05, 6, 1, true), new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide }), false);
        strip.rotation.y = Math.PI / 6;
        strip.position.y = 0.07;
        pod.add(strip);
        this.scene.add(pod);
        this.podium.set(p.key, pod);
        this.plates.set(p.key, pm);
      }
      this.names.set(p.key, p);
      const pod = this.podium.get(p.key)!;
      pod.position.set(x, 0, z + 0.62);
      pod.scale.setScalar(row ? 0.9 : 1);
      man.root.position.set(x, 0, z);
      man.root.rotation.y = -x * 0.04;
      man.pose = 'idle';
    });
    const far = rows === 2 ? 15 : 12.5;
    this.fc.set(new THREE.Vector3(0, 3.8, far), new THREE.Vector3(0, 2.7, 0));
  }

  /** Pose sementara (sorak, sedih, pikir) untuk satu pemain. */
  pose(p: KPlayer, pose: Pose, secs = 2.5) {
    this.poses.set(p.key, { pose, until: this.t + secs });
  }
  poseAll(pose: Pose, secs = 2.5) {
    for (const k of this.people.keys()) this.poses.set(k, { pose, until: this.t + secs });
  }
  /** Sorot pemain (papan nama berkedip). */
  highlight(keys: string[]) {
    for (const [k, m] of this.plates) m.emissiveIntensity = keys.includes(k) ? 2.2 : 0.8;
  }

  update(dt: number, base: Pose = 'phone') {
    this.t += dt;
    for (const [k, man] of this.people) {
      const ps = this.poses.get(k);
      man.pose = ps && ps.until > this.t ? ps.pose : base;
      man.update(dt);
    }
    this.fc.update(dt, this.fc.pos.clone(), this.fc.look.clone(), 1);
  }

  cover(pose: (i: number) => Pose, screen?: CoverScreen) {
    if (screen) {
      // layar besar berbingkai di depan dinding LED, terlihat di atas kepala para pemain
      const frame = mesh(new THREE.BoxGeometry(7.4, 4.3, 0.15), solid('#15151c', 0.4, 0.6), false, false);
      frame.position.set(-0.6, 4.1, -5.2);
      this.scene.add(frame);
      const scr = mesh(new THREE.PlaneGeometry(7, 3.94), new THREE.MeshBasicMaterial({ map: coverScreen(screen), toneMapped: false }), false, false);
      scr.position.set(-0.6, 4.1, -5.12);
      this.scene.add(scr);
    }
    // sampul: nama tanpa awalan "CPU"
    for (const [k, m] of this.plates) {
      const p = this.names.get(k);
      if (!p) continue;
      const t = namePlate(p.name.replace(/^CPU\s+/, ''), p.color);
      m.map = t;
      m.emissiveMap = t;
      m.needsUpdate = true;
    }
    let i = 0;
    for (const man of this.people.values()) {
      man.pose = pose(i++);
      man.snap();
    }
    this.fc.cam.fov = 36;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(0.6, 2.7, 10.8), new THREE.Vector3(-0.4, 2.0, 0));
  }
}

/** Huruf/kata dinormalisasi untuk membandingkan jawaban: huruf kecil, tanpa tanda baca dan spasi ganda. */
export function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Jarak Levenshtein (untuk "hampir benar"). */
export function lev(a: string, b: string) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

/** Pengatur waktu fase sederhana untuk game sosial. */
export class Phases<P extends string> {
  name: P;
  t = 0;
  max = 0;
  constructor(first: P, secs: number) {
    this.name = first;
    this.t = this.max = secs;
  }
  set(name: P, secs: number) {
    this.name = name;
    this.t = this.max = secs;
  }
  tick(dt: number) {
    const before = Math.ceil(this.t);
    this.t -= dt;
    return { over: this.t <= 0, sec: Math.ceil(this.t) !== before ? Math.ceil(this.t) : -1 };
  }
}
