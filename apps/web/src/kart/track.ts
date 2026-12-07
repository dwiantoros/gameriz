// Membangun satu sirkuit: data lintasan (titik sampel tiap ~1,5 m, arah, kelengkungan, tinggi termasuk lompatan) untuk
// fisika dan AI, lalu dunia 3D-nya: jalan, curb, bahu jalan, dinding pembatas, tanggul, tanah, langit, pemandangan per
// tema, gapura start, tribun penonton, kotak item, dan pad turbo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHOULDER, type TrackDef } from './tracks';
import * as X from './tex';
import { L } from '../lib/ui-lang';

export interface Proj {
  /** Indeks sampel terdekat (di belakang posisi). */
  i: number;
  /** Jarak menyamping dari garis tengah (+ = kanan). */
  lat: number;
  /** Tinggi jalan di posisi ini. */
  y: number;
  /** Posisi sepanjang lintasan dalam satuan sampel (i + pecahan). */
  s: number;
}

export interface ItemBox {
  x: number;
  y: number;
  z: number;
  mesh: THREE.Object3D;
  wait: number;
}

export interface Quality {
  shadows: boolean;
  props: number;
  shadowSize: number;
}

const RAMP_H = 2.3;
const RAMP_LEN = 13;

export class Track {
  def: TrackDef;
  N: number;
  len: number;
  ds: number;
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  /** Kelengkungan bertanda per sampel (rad/m, + = belok kanan). */
  curv: Float32Array;
  half: number;
  edge: number;
  group = new THREE.Group();
  boxes: ItemBox[] = [];
  /** Pad turbo: rentang sampel dan lateral. */
  pads: { i0: number; n: number; a: number; b: number }[] = [];
  /** Sampel ujung lompatan (bibir ramp). */
  rampLips: number[] = [];
  sun = new THREE.DirectionalLight();
  private anims: ((dt: number, t: number) => void)[] = [];
  private grid = new Map<string, number[]>();
  center = new THREE.Vector3();
  radius = 0;
  maxY = 0;

  constructor(def: TrackDef, private q: Quality) {
    this.def = def;
    this.half = def.half;
    this.edge = def.half + SHOULDER;
    const curve = new THREE.CatmullRomCurve3(def.pts.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
    this.len = curve.getLength();
    const N = (this.N = Math.round(this.len / 1.5));
    this.ds = this.len / N;
    const pts = curve.getSpacedPoints(N);
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.pz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.px[i] = pts[i].x;
      this.py[i] = pts[i].y;
      this.pz[i] = pts[i].z;
    }
    // lompatan: tanjakan pendek lalu turun tajam
    const L = Math.round(RAMP_LEN / this.ds);
    for (const f of def.ramps) {
      const c = Math.round(f * N);
      for (let k = 0; k <= L; k++) {
        const idx = (c - L + k + N) % N;
        this.py[idx] += RAMP_H * Math.pow(k / L, 1.35);
      }
      this.rampLips.push(c % N);
    }
    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
    }
    this.curv = new Float32Array(N);
    const K = 4;
    for (let i = 0; i < N; i++) {
      const a = (i - K + N) % N, b = (i + K) % N;
      const h1 = Math.atan2(this.tx[a], this.tz[a]), h2 = Math.atan2(this.tx[b], this.tz[b]);
      let d = h2 - h1;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // atan2(x, z) naik saat belok ke kiri (berlawanan jarum jam dilihat dari atas); kanan = negatif -> balik tanda
      this.curv[i] = -d / (2 * K * this.ds);
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minZ = Math.min(minZ, this.pz[i]); maxZ = Math.max(maxZ, this.pz[i]);
      const key = `${Math.floor(this.px[i] / 25)},${Math.floor(this.pz[i] / 25)}`;
      (this.grid.get(key) ?? this.grid.set(key, []).get(key)!).push(i);
    }
    this.center.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    for (let i = 0; i < N; i++) this.maxY = Math.max(this.maxY, this.py[i]);
    this.radius = Math.max(maxX - minX, maxZ - minZ) / 2;
    this.build();
  }

  /** Arah kanan di sampel i. */
  rx(i: number) { return -this.tz[i]; }
  rz(i: number) { return this.tx[i]; }

  /** Proyeksi posisi ke lintasan, mencari di sekitar indeks petunjuk (atau seluruh lintasan jika hint < 0). */
  project(x: number, z: number, hint: number, out: Proj): Proj {
    const N = this.N;
    let best = -1, bd = Infinity;
    if (hint < 0) {
      for (let i = 0; i < N; i += 1) {
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    } else {
      for (let k = -24; k <= 24; k++) {
        const i = (hint + k + N) % N;
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    let i = best;
    let along = (x - this.px[i]) * this.tx[i] + (z - this.pz[i]) * this.tz[i];
    if (along < 0) {
      i = (i - 1 + N) % N;
      along = (x - this.px[i]) * this.tx[i] + (z - this.pz[i]) * this.tz[i];
    }
    const f = Math.max(0, Math.min(1, along / this.ds));
    const j = (i + 1) % N;
    out.i = i;
    out.s = i + f;
    out.lat = (x - this.px[i]) * this.rx(i) + (z - this.pz[i]) * this.rz(i);
    out.y = this.py[i] + (this.py[j] - this.py[i]) * f;
    return out;
  }

  /** Jarak ke sampel lintasan terdekat (kasar, untuk menyebar pemandangan). */
  near(x: number, z: number): number {
    const cx = Math.floor(x / 25), cz = Math.floor(z / 25);
    let bd = Infinity;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      const l = this.grid.get(`${cx + a},${cz + b}`);
      if (l) for (const i of l) bd = Math.min(bd, (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2);
    }
    // tidak ada sampel dalam ~75 m: anggap jauh
    return bd === Infinity ? 80 : Math.min(80, Math.sqrt(bd));
  }

  /** Titik di lintasan: sampel i, geser lateral. */
  at(i: number, lat: number, v = new THREE.Vector3()) {
    i = ((Math.round(i) % this.N) + this.N) % this.N;
    return v.set(this.px[i] + this.rx(i) * lat, this.py[i], this.pz[i] + this.rz(i) * lat);
  }

  update(dt: number, t: number) {
    for (const a of this.anims) a(dt, t);
  }

  // ---------------------------------------------------------------------------------------------------------- geometri
  /**
   * Pita sepanjang lintasan dari sampel i0 sebanyak rows baris. profile = titik penampang [lateral, dy, yAbsolut?]
   * dengan lateral naik (agar normal menghadap atas). UV: u sepanjang penampang 0..1, v = jarak / vScale; atau UV
   * dunia (x/10, z/10) untuk tanah agar menyambung mulus antar-mesh.
   */
  private ribbon(i0: number, rows: number, profile: [number, number, number?][], vScale: number, worldUV = false) {
    const N = this.N, C = profile.length;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const ulen: number[] = [0];
    for (let c = 1; c < C; c++) ulen.push(ulen[c - 1] + Math.hypot(profile[c][0] - profile[c - 1][0], profile[c][1] - profile[c - 1][1]));
    const ut = ulen[C - 1] || 1;
    for (let r = 0; r <= rows; r++) {
      const i = (i0 + r) % N;
      for (let c = 0; c < C; c++) {
        const [lat, dy, abs] = profile[c];
        const x = this.px[i] + this.rx(i) * lat;
        const z = this.pz[i] + this.rz(i) * lat;
        const y = abs !== undefined ? abs : this.py[i] + dy;
        pos.push(x, y, z);
        if (worldUV) uv.push(x / 10, z / 10);
        else uv.push(ulen[c] / ut, (r * this.ds) / vScale);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < C - 1; c++) {
      const a = r * C + c, b = (r + 1) * C + c;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast && this.q.shadows;
    o.receiveShadow = receive && this.q.shadows;
    this.group.add(o);
    return o;
  }

  private build() {
    const d = this.def, N = this.N, h = this.half, e = this.edge;
    const night = !!d.sky.night;
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });

    // jalan, curb, bahu
    const road = X.asphalt(d.ground.road, night);
    this.mesh(this.ribbon(0, N, [[-h, 0.02], [h, 0.02]], h * 4), std({ map: road, roughness: night ? 0.55 : 0.85 }));
    const curbTex = night ? X.curb('#2b2a36', '#29e7ff') : X.curb();
    const curbM = std({ map: curbTex, roughness: 0.7, emissive: night ? 0x0a3a44 : 0x000000 });
    this.mesh(this.ribbon(0, N, [[-h - 1.3, 0.03], [-h, 0.07]], 4), curbM);
    this.mesh(this.ribbon(0, N, [[h, 0.07], [h + 1.3, 0.03]], 4), curbM);
    const sh = X.noiseGround(d.ground.shoulder, X_shade(d.ground.shoulder, 0.85), 5);
    const shM = std({ map: sh });
    this.mesh(this.ribbon(0, N, [[-e, 0.0], [-h - 1.3, 0.03]], 10), shM);
    this.mesh(this.ribbon(0, N, [[h + 1.3, 0.03], [e, 0.0]], 10), shM);

    // dinding pembatas (kedua sisi): muka dalam, atas, muka luar
    const wallM = std({ map: X.wall(night), roughness: 0.6, side: THREE.DoubleSide, emissive: night ? 0xffffff : 0x000000, emissiveIntensity: night ? 0.35 : 0, emissiveMap: night ? X.wall(true) : null });
    const W = 1.15;
    this.mesh(this.ribbon(0, N, [[-e - 0.5, -0.4], [-e - 0.5, W], [-e, W], [-e, -0.4]], 4), wallM, true);
    this.mesh(this.ribbon(0, N, [[e, -0.4], [e, W], [e + 0.5, W], [e + 0.5, -0.4]], 4), wallM, true);

    // tanggul ke tanah dasar (UV dunia supaya menyambung dengan tanah)
    const base = -0.35;
    const groundTex = X.noiseGround(d.ground.a, d.ground.b, 9, d.theme === 'hutan');
    const groundM = std({ map: groundTex, roughness: 1 });
    const ew = 18 + this.maxY * 2.2;
    this.mesh(this.ribbon(0, N, [[-e - ew, 0, base], [-e - 0.5, -0.38]], 10, true), groundM);
    this.mesh(this.ribbon(0, N, [[e + 0.5, -0.38], [e + ew, 0, base]], 10, true), groundM);
    const gt = groundTex.clone();
    gt.needsUpdate = true;
    gt.repeat.set(300, 300);
    const plane = new THREE.PlaneGeometry(3000, 3000);
    plane.rotateX(-Math.PI / 2);
    plane.translate(0, base - 0.02, 0);
    this.mesh(plane, std({ map: gt, roughness: 1 }));

    // lompatan: lapisan bergaris kuning-hitam di atas tanjakan
    const L = Math.round(RAMP_LEN / this.ds);
    const stripe = X.curb('#ffc21a', '#1a1a1a');
    for (const c of this.rampLips) {
      this.mesh(this.ribbon((c - L + N) % N, L, [[-h, 0.05], [h, 0.05]], 2.5), std({ map: stripe, roughness: 0.6 }), true);
      // muka belakang lompatan
      const x0 = this.px[c], z0 = this.pz[c], y0 = this.py[c];
      const g = new THREE.PlaneGeometry(h * 2, y0 + 0.4);
      const m = new THREE.Mesh(g, std({ color: 0x2b2b2b, side: THREE.DoubleSide }));
      m.position.set(x0, (y0 - 0.4) / 2 + 0.05, z0);
      m.rotation.y = Math.atan2(this.tx[c], this.tz[c]);
      this.group.add(m);
    }

    this.buildStart(night);
    this.buildPads();
    this.buildBoxes();
    this.buildSky();
    this.buildScenery();
  }

  private buildStart(night: boolean) {
    const h = this.half, e = this.edge;
    const chk = X.checker();
    chk.repeat.set(1, 1);
    const g = this.ribbon(0, 2, [[-h, 0.04], [h, 0.04]], 3);
    this.mesh(g, new THREE.MeshStandardMaterial({ map: chk, roughness: 0.8 }));
    // gapura
    const grp = new THREE.Group();
    const pillarM = new THREE.MeshStandardMaterial({ color: night ? 0x2b2a36 : 0xe8e6e0, roughness: 0.5, metalness: 0.3 });
    const pg = new THREE.BoxGeometry(1.2, 8, 1.2);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(pg, pillarM);
      p.position.set(s * (e + 1.2), 4, 0);
      p.castShadow = this.q.shadows;
      grp.add(p);
    }
    const bannerTex = X.banner('GAMERIZ', night ? '#7b2cff' : '#e3262e', '#ffffff', 1024, 160, L('BALAP KART GASPOL', 'TURBO KART'));
    const bm = new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: night ? 0.9 : 0.25, roughness: 0.5 });
    const top = new THREE.Mesh(new THREE.BoxGeometry((e + 1.8) * 2, 2.4, 0.8), [pillarM, pillarM, pillarM, pillarM, bm, bm]);
    top.position.set(0, 8.2, 0);
    top.castShadow = this.q.shadows;
    grp.add(top);
    // lampu start
    const lampM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff2a2a, emissiveIntensity: 1.5 });
    for (let k = 0; k < 5; k++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), lampM);
      l.position.set(-2.4 + k * 1.2, 6.6, -0.45);
      grp.add(l);
    }
    const i = 1;
    grp.position.set(this.px[i], this.py[i], this.pz[i]);
    grp.rotation.y = Math.atan2(this.tx[i], this.tz[i]);
    this.group.add(grp);

    // tribun penonton di sisi kanan garis start
    const stand = new THREE.Group();
    const sm = new THREE.MeshStandardMaterial({ color: night ? 0x3a3946 : 0x8d96a8, roughness: 0.8 });
    for (let k = 0; k < 5; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(40, 1, 1.8), sm);
      b.position.set(0, 0.5 + k * 1, k * 1.8);
      b.receiveShadow = this.q.shadows;
      stand.add(b);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(42, 0.4, 11), new THREE.MeshStandardMaterial({ color: night ? 0x7b2cff : 0xe3262e, roughness: 0.6 }));
    roof.position.set(0, 9, 3.5);
    roof.castShadow = this.q.shadows;
    stand.add(roof);
    const crowdN = 190;
    const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.5, 3, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), crowdN);
    const r = X.rng(21);
    const mm = new THREE.Matrix4(), col = new THREE.Color();
    const crowdBase: THREE.Vector3[] = [];
    for (let k = 0; k < crowdN; k++) {
      const row = k % 5;
      const v = new THREE.Vector3(-19 + r() * 38, 1.6 + row, row * 1.8 + 0.2 + r() * 0.5);
      crowdBase.push(v);
      mm.makeTranslation(v.x, v.y, v.z);
      crowd.setMatrixAt(k, mm);
      crowd.setColorAt(k, col.setHSL(r(), 0.7, 0.55));
    }
    stand.add(crowd);
    const si = Math.round(this.N * 0.985);
    const sx = this.px[si] + this.rx(si) * (e + 9), sz = this.pz[si] + this.rz(si) * (e + 9);
    stand.position.set(sx, this.py[si] - 0.3, sz);
    stand.rotation.y = Math.atan2(this.tx[si], this.tz[si]) - Math.PI / 2;
    this.group.add(stand);
    this.anims.push((_dt, t) => {
      for (let k = 0; k < crowdN; k += 1) {
        const v = crowdBase[k];
        mm.makeTranslation(v.x, v.y + Math.max(0, Math.sin(t * 7 + k * 1.7)) * 0.25, v.z);
        crowd.setMatrixAt(k, mm);
      }
      crowd.instanceMatrix.needsUpdate = true;
    });
  }

  private buildPads() {
    const tex = X.chevrons();
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2 });
    const glowM = new THREE.MeshBasicMaterial({ color: 0xff8a00, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const n = Math.round(7 / this.ds);
    for (const [f, lf] of this.def.boosts) {
      const i0 = Math.round(f * this.N) % this.N;
      const c = lf * (this.half - 2.5);
      const a = c - 2, b = c + 2;
      this.pads.push({ i0, n, a, b });
      this.mesh(this.ribbon(i0, n, [[a - 0.3, 0.05], [b + 0.3, 0.05]], 7), glowM);
      this.mesh(this.ribbon(i0, n, [[a, 0.06], [b, 0.06]], 3.5), m);
    }
    this.anims.push((dt) => {
      tex.offset.y -= dt * 1.6;
    });
  }

  private buildBoxes() {
    const tex = X.itemBox();
    const geo = new THREE.BoxGeometry(1.6, 1.6, 1.6);
    const core = new THREE.IcosahedronGeometry(0.42, 0);
    const shared: THREE.MeshStandardMaterial[] = [];
    for (const f of this.def.items) {
      const i = Math.round(f * this.N) % this.N;
      for (const l of [-0.66, -0.22, 0.22, 0.66]) {
        const p = this.at(i, l * this.half);
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.92, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.1, depthWrite: false });
        shared.push(mat);
        const box = new THREE.Mesh(geo, mat);
        const c = new THREE.Mesh(core, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        g.add(box, c);
        g.position.set(p.x, p.y + 1.25, p.z);
        this.group.add(g);
        this.boxes.push({ x: p.x, y: p.y + 1.25, z: p.z, mesh: g, wait: 0 });
      }
    }
    const hsl = new THREE.Color();
    this.anims.push((dt, t) => {
      hsl.setHSL((t * 0.15) % 1, 0.9, 0.55);
      for (const m of shared) m.color.copy(hsl);
      for (const b of this.boxes) {
        b.mesh.rotation.y = t * 1.3 + b.x;
        b.mesh.rotation.x = Math.sin(t * 0.9 + b.z) * 0.35;
        b.mesh.position.y = b.y + Math.sin(t * 2.4 + b.x) * 0.15;
        if (b.wait > 0) {
          b.wait -= dt;
          const s = b.wait > 0 ? 0 : 1;
          b.mesh.scale.setScalar(s);
        } else if (b.mesh.scale.x < 1) {
          b.mesh.scale.setScalar(Math.min(1, b.mesh.scale.x + dt * 3));
        }
      }
    });
  }

  private buildSky() {
    const s = this.def.sky;
    const sunDir = new THREE.Vector3(...s.sunPos).normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(s.top) },
        hor: { value: new THREE.Color(s.horizon) },
        sun: { value: new THREE.Color(s.sun) },
        dir: { value: sunDir },
        night: { value: s.night ? 1 : 0 },
      },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform vec3 dir; uniform float night; varying vec3 vD;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          float y = vD.y;
          vec3 c = mix(hor, top, pow(clamp(y, 0.0, 1.0), 0.55));
          c = mix(c, hor * 0.85, clamp(-y * 4.0, 0.0, 1.0));
          float sd = max(dot(normalize(vD), dir), 0.0);
          c += sun * (pow(sd, 900.0) * 3.0 + pow(sd, 60.0) * 0.35 + pow(sd, 6.0) * 0.12) * (1.0 - night * 0.4);
          if (night > 0.5 && y > 0.05) {
            vec3 q = floor(vD * 420.0);
            float st = step(0.9965, h(q));
            c += vec3(st) * (0.6 + 0.4 * h(q + 1.0)) * smoothstep(0.05, 0.3, y);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.group.add(sky);

    // awan
    if (!s.night) {
      const ct = X.glow('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.5)');
      const r = X.rng(33);
      const clouds = new THREE.Group();
      for (let k = 0; k < 26; k++) {
        const a = r() * Math.PI * 2, dist = 500 + r() * 700;
        const cg = new THREE.Group();
        for (let j = 0; j < 4; j++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
          sp.scale.set(90 + r() * 90, 40 + r() * 30, 1);
          sp.position.set((j - 1.5) * 45 + r() * 20, r() * 14, r() * 20);
          cg.add(sp);
        }
        cg.position.set(this.center.x + Math.cos(a) * dist, 160 + r() * 140, this.center.z + Math.sin(a) * dist);
        clouds.add(cg);
      }
      this.group.add(clouds);
      this.anims.push((dt) => { clouds.rotation.y += dt * 0.004; });
    } else {
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.glow('rgba(240,236,255,1)', 'rgba(170,150,255,0.25)'), fog: false, depthWrite: false }));
      moon.scale.set(220, 220, 1);
      moon.position.copy(sunDir).multiplyScalar(1500).add(this.center);
      this.group.add(moon);
    }

    // cahaya
    const hemi = new THREE.HemisphereLight(s.top, this.def.ground.a, s.amb);
    this.group.add(hemi);
    const sun = this.sun;
    sun.color.set(s.sun);
    sun.intensity = s.light;
    sun.position.copy(sunDir).multiplyScalar(this.radius + 200).add(this.center);
    sun.target.position.copy(this.center);
    this.group.add(sun, sun.target);
    if (this.q.shadows) {
      sun.castShadow = true;
      const R = this.radius + 40;
      const cam = sun.shadow.camera as THREE.OrthographicCamera;
      cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R;
      cam.near = 10; cam.far = this.radius * 2 + 500;
      sun.shadow.mapSize.set(this.q.shadowSize, this.q.shadowSize);
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.6;
    }
  }

  // ---------------------------------------------------------------------------------------------------------- pemandangan
  private scatter(n: number, minD: number, maxD: number, seed: number, cb: (x: number, z: number, r: () => number) => void) {
    const r = X.rng(seed);
    const R = this.radius + maxD;
    let placed = 0;
    for (let tries = 0; tries < n * 30 && placed < n; tries++) {
      const x = this.center.x + (r() * 2 - 1) * R, z = this.center.z + (r() * 2 - 1) * R;
      const dd = this.near(x, z);
      if (dd < minD || dd > maxD) continue;
      cb(x, z, r);
      placed++;
    }
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], cast = true) {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, k) => im.setMatrixAt(k, m));
    im.castShadow = cast && this.q.shadows;
    im.receiveShadow = false;
    this.group.add(im);
  }

  private groundY(x: number, z: number) {
    // tanah dasar, atau naik ke tanggul bila dekat lintasan yang tinggi
    const p = this.project(x, z, -1, { i: 0, lat: 0, y: 0, s: 0 });
    const out = Math.abs(p.lat) - this.edge;
    const ew = 18 + this.maxY * 2.2;
    if (out < ew) return Math.max(-0.35, p.y - 0.38 - (out / ew) * (p.y + 0.03));
    return -0.35;
  }

  private buildScenery() {
    const th = this.def.theme;
    const k = this.q.props;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const M = (x: number, y: number, z: number, s: number, ry: number, sy = s) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));

    // pegunungan jauh
    const mount = colored(new THREE.ConeGeometry(1, 1, 7, 3), (y) => (y > 0.25 && th === 'hutan' ? '#f2f5f8' : th === 'pantai' ? (y > 0 ? '#5d7f52' : '#4c6e45') : '#4f7a46'), -0.5);
    mount.translate(0, 0.5, 0);
    const mm: THREE.Matrix4[] = [];
    const r0 = X.rng(5);
    for (let a = 0; a < Math.PI * 2; a += 0.11) {
      if (th === 'pantai' && Math.cos(a) < -0.2) continue; // sisi barat = laut
      const dist = this.radius + 480 + r0() * 380;
      const s = 70 + r0() * 120;
      // pantai: bukit landai, bukan puncak runcing
      const sy = th === 'pantai' ? s * (0.25 + r0() * 0.2) : s * (0.6 + r0() * 0.7);
      mm.push(M(this.center.x + Math.cos(a) * dist, -1, this.center.z + Math.sin(a) * dist, s, r0() * 6, sy));
    }
    if (th !== 'kota') this.instanced(mount, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), mm, false);

    const base = (x: number, z: number) => this.groundY(x, z);

    if (th === 'pantai') {
      const palm = palmGeo();
      const list: THREE.Matrix4[] = [];
      this.scatter(Math.round(150 * k), this.edge + 4, 120, 41, (x, z, r) => list.push(M(x, base(x, z), z, 0.8 + r() * 0.5, r() * 7)));
      this.instanced(palm, mat, list);
      const rocks: THREE.Matrix4[] = [];
      this.scatter(Math.round(70 * k), this.edge + 3, 90, 42, (x, z, r) => rocks.push(M(x, base(x, z), z, 0.8 + r() * 1.8, r() * 7, 0.6 + r())));
      this.instanced(colored(new THREE.DodecahedronGeometry(1, 0), () => '#9a8b78'), mat, rocks);
      const umb = umbrellaGeo();
      const ul: THREE.Matrix4[] = [];
      this.scatter(Math.round(26 * k), this.edge + 5, 40, 43, (x, z, r) => ul.push(M(x, base(x, z), z, 1, r() * 7)));
      this.instanced(umb, mat, ul);
      // laut di barat
      const wt = X.water();
      wt.repeat.set(120, 120);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 3000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.15, metalness: 0.35, color: 0x9fd8ff }));
      sea.position.set(this.center.x - this.radius - 60 - 1200, -0.15, this.center.z);
      sea.receiveShadow = this.q.shadows;
      this.group.add(sea);
      const foam = new THREE.Mesh(new THREE.PlaneGeometry(5, 3000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
      foam.position.set(sea.position.x + 1200, -0.1, this.center.z);
      this.group.add(foam);
      this.anims.push((dt, t) => {
        wt.offset.x += dt * 0.02;
        wt.offset.y = Math.sin(t * 0.3) * 0.05;
        foam.position.x = sea.position.x + 1200 + Math.sin(t * 0.8) * 1.5;
      });
    } else if (th === 'hutan') {
      const pine = pineGeo();
      const list: THREE.Matrix4[] = [];
      this.scatter(Math.round(520 * k), this.edge + 3.5, 170, 51, (x, z, r) => list.push(M(x, base(x, z), z, 0.9 + r() * 0.9, r() * 7, 0.9 + r() * 1.2)));
      this.instanced(pine, mat, list);
      const round = roundTreeGeo();
      const rl: THREE.Matrix4[] = [];
      this.scatter(Math.round(120 * k), this.edge + 4, 120, 52, (x, z, r) => rl.push(M(x, base(x, z), z, 0.9 + r() * 0.6, r() * 7)));
      this.instanced(round, mat, rl);
      const rocks: THREE.Matrix4[] = [];
      this.scatter(Math.round(80 * k), this.edge + 2.5, 90, 53, (x, z, r) => rocks.push(M(x, base(x, z), z, 0.7 + r() * 1.6, r() * 7, 0.5 + r())));
      this.instanced(colored(new THREE.DodecahedronGeometry(1, 0), () => '#8b8f94'), mat, rocks);
    } else {
      // gedung: geometri digabung (satu draw call), jendela menyala lewat emissiveMap
      const geos: THREE.BufferGeometry[] = [];
      const r = X.rng(61);
      const cols = ['#2c2a3c', '#3a3550', '#24324a', '#3b2a44', '#2a3a3a'];
      this.scatter(Math.round(170 * Math.max(0.6, k)), this.edge + 7, 150, 62, (x, z) => {
        // setengah diagonal gedung harus lebih kecil dari jarak ke tepi pembatas
        const room = Math.max(4, (this.near(x, z) - this.edge - 1.5) * 1.35);
        const w = Math.min(room, 10 + r() * 14), dd = Math.min(room, 10 + r() * 14), hh = 14 + r() * (this.near(x, z) > 60 ? 70 : 34);
        const g = new THREE.BoxGeometry(w, hh, dd);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let q = 0; q < uv.count; q++) {
          const face = Math.floor(q / 4);
          const sx = face === 0 || face === 1 ? dd / 12 : w / 12;
          uv.setXY(q, face === 2 || face === 3 ? 0 : uv.getX(q) * sx, face === 2 || face === 3 ? 0 : uv.getY(q) * (hh / 24));
        }
        g.translate(x, hh / 2 - 0.35, z);
        const c = new THREE.Color(cols[(r() * cols.length) | 0]);
        const ca = new Float32Array(g.attributes.position.count * 3);
        for (let q = 0; q < ca.length; q += 3) { ca[q] = c.r; ca[q + 1] = c.g; ca[q + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
        geos.push(g);
      });
      if (geos.length) {
        const win = X.windows(7);
        const bm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.1 });
        const b = new THREE.Mesh(mergeGeometries(geos), bm);
        b.castShadow = this.q.shadows;
        this.group.add(b);
      }
      // lampu jalan + genangan cahaya di jalan
      const lamp = lampGeo();
      const ll: THREE.Matrix4[] = [];
      const pool = X.glow('rgba(255,214,140,0.9)', 'rgba(255,170,80,0.3)');
      const poolM = new THREE.MeshBasicMaterial({ map: pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 });
      const poolG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const pools: THREE.Matrix4[] = [];
      const step = Math.round(26 / this.ds);
      for (let i = 0; i < this.N; i += step) {
        for (const side of [-1, 1]) {
          if ((i / step) % 2 === (side > 0 ? 0 : 1)) continue;
          const lx = this.px[i] + this.rx(i) * side * (this.edge + 1.4), lz = this.pz[i] + this.rz(i) * side * (this.edge + 1.4);
          const yaw = Math.atan2(this.rx(i), this.rz(i)) + (side > 0 ? Math.PI : 0);
          ll.push(M(lx, this.py[i] - 0.35, lz, 1, yaw));
          const px = this.px[i] + this.rx(i) * side * (this.half - 2), pz = this.pz[i] + this.rz(i) * side * (this.half - 2);
          pools.push(M(px, this.py[i] + 0.09, pz, 13, 0));
        }
      }
      this.instanced(lamp, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5, emissive: 0xffd08a, emissiveIntensity: 0 }), ll);
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), ll.length);
      ll.forEach((m, q) => {
        const v = new THREE.Vector3(0, 6.6, 2.4).applyMatrix4(m);
        bulbs.setMatrixAt(q, new THREE.Matrix4().makeTranslation(v.x, v.y, v.z));
      });
      this.group.add(bulbs);
      this.instanced(poolG, poolM, pools, false);
      // papan neon
      const words: [string, string][] = [[L('GASPOL', 'FULL SPEED'), '#ff3fb4'], ['GAMERIZ', '#29e7ff'], ['NITRO', '#ffd23f'], ['TURBO', '#7dff6b'], ['KART', '#b06bff']];
      const rs = X.rng(64);
      for (let q = 0; q < 14; q++) {
        const i = Math.floor(rs() * this.N);
        const side = rs() > 0.5 ? 1 : -1;
        const [w, c] = words[q % words.length];
        const tex = X.banner(w, '#0b0a14', c, 512, 128);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
        const p = this.at(i, side * (this.edge + 3));
        sign.position.set(p.x, p.y + 7.5, p.z);
        sign.rotation.y = Math.atan2(this.tx[i], this.tz[i]) + Math.PI;
        this.group.add(sign);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6.5), new THREE.MeshStandardMaterial({ color: 0x333340, metalness: 0.6, roughness: 0.4 }));
        pole.position.set(p.x, p.y + 3, p.z);
        this.group.add(pole);
      }
    }

    // pohon/semak kecil di dekat start untuk semua tema kecuali kota sudah ada lampu
    if (th !== 'kota') {
      const bush = colored(new THREE.IcosahedronGeometry(1, 0), () => (th === 'pantai' ? '#5f9e4a' : '#3f7d34'));
      const bl: THREE.Matrix4[] = [];
      this.scatter(Math.round(140 * k), this.edge + 1.5, 40, 71, (x, z, r) => bl.push(M(x, base(x, z) + 0.2, z, 0.6 + r() * 0.7, r() * 7, 0.5 + r() * 0.4)));
      this.instanced(bush, mat, bl, false);
    }
  }
}

function X_shade(hex: string, k: number) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}

/** Beri warna verteks berdasarkan tinggi (y dinormalkan) lewat fungsi warna. */
function colored(g: THREE.BufferGeometry, fn: (yNorm: number) => string, yOff = 0) {
  const ng = g.index ? g.toNonIndexed() : g;
  const pos = ng.attributes.position;
  ng.computeBoundingBox();
  const bb = ng.boundingBox!;
  const ca = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // satu warna per segitiga (flat)
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    c.set(fn((y - bb.min.y) / (bb.max.y - bb.min.y || 1) + yOff));
    const v = 0.92 + ((i * 7919) % 17) / 100;
    for (let j = 0; j < 3; j++) {
      ca[(i + j) * 3] = c.r * v;
      ca[(i + j) * 3 + 1] = c.g * v;
      ca[(i + j) * 3 + 2] = c.b * v;
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(ca, 3));
  return ng;
}

function paint(g: THREE.BufferGeometry, color: string) {
  return colored(g, () => color);
}

function merge(parts: THREE.BufferGeometry[]) {
  const clean = parts.map((p) => {
    const n = p.index ? p.toNonIndexed() : p;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') n.deleteAttribute(k);
    n.computeVertexNormals();
    return n;
  });
  return mergeGeometries(clean)!;
}

function pineGeo() {
  const parts = [paint(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6).translate(0, 1.1, 0), '#6b4a2e')];
  const greens = ['#2f6b38', '#357a3e', '#3d8a45'];
  for (let k = 0; k < 3; k++) parts.push(paint(new THREE.ConeGeometry(2.4 - k * 0.6, 3.2 - k * 0.5, 7).translate(0, 2.8 + k * 1.7, 0), greens[k]));
  return merge(parts);
}

function roundTreeGeo() {
  return merge([
    paint(new THREE.CylinderGeometry(0.25, 0.35, 2.6, 6).translate(0, 1.3, 0), '#7a5534'),
    paint(new THREE.IcosahedronGeometry(2.2, 1).translate(0, 4, 0), '#4f9a3c'),
    paint(new THREE.IcosahedronGeometry(1.5, 1).translate(1.2, 3.4, 0.6), '#5aa845'),
  ]);
}

function palmGeo() {
  const parts: THREE.BufferGeometry[] = [];
  let x = 0, y = 0;
  for (let k = 0; k < 7; k++) {
    const seg = new THREE.CylinderGeometry(0.22 - k * 0.012, 0.3 - k * 0.012, 1.25, 6);
    seg.rotateZ(-0.05 * k);
    seg.translate(x, y + 0.62, 0);
    parts.push(paint(seg, k % 2 ? '#8a6a45' : '#7b5c3a'));
    x += 0.09 * k;
    y += 1.2;
  }
  for (let k = 0; k < 8; k++) {
    const leaf = new THREE.ConeGeometry(0.55, 3.6, 4, 1);
    leaf.scale(1, 1, 0.25);
    leaf.translate(0, 1.8, 0);
    leaf.rotateZ(Math.PI / 2 - 0.35);
    leaf.rotateY((k / 8) * Math.PI * 2);
    leaf.translate(x, y, 0);
    parts.push(paint(leaf, k % 2 ? '#3f8f3a' : '#4fa443'));
  }
  for (let k = 0; k < 3; k++) parts.push(paint(new THREE.SphereGeometry(0.22, 6, 4).translate(x + Math.cos(k * 2.1) * 0.3, y - 0.3, Math.sin(k * 2.1) * 0.3), '#5b3d1e'));
  return merge(parts);
}

function umbrellaGeo() {
  const parts = [paint(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5).translate(0, 1.3, 0), '#eeeeee')];
  for (let k = 0; k < 8; k++) {
    const s = new THREE.ConeGeometry(1.8, 0.7, 8, 1, true, (k / 8) * Math.PI * 2, Math.PI / 4);
    s.translate(0, 2.7, 0);
    parts.push(paint(s, k % 2 ? '#ffffff' : '#e8403a'));
  }
  parts.push(paint(new THREE.BoxGeometry(0.9, 0.12, 2).translate(1.2, 0.35, 0), '#f2d16b'));
  return merge(parts);
}

function lampGeo() {
  return merge([
    paint(new THREE.CylinderGeometry(0.12, 0.18, 6.8, 6).translate(0, 3.4, 0), '#3b3b48'),
    paint(new THREE.BoxGeometry(0.16, 0.16, 2.6).translate(0, 6.8, 1.2), '#3b3b48'),
    paint(new THREE.BoxGeometry(0.6, 0.2, 0.9).translate(0, 6.75, 2.4), '#555566'),
  ]);
}
