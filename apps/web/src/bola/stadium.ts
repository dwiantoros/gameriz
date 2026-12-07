// Stadion Matchday Football, dibangun prosedural sesuai ukuran lapangan: rumput bergaris pangkas, garis lapangan,
// gawang dengan jaring yang bergetar saat gol, bendera sudut, papan iklan LED berjalan, tribun bertingkat dengan
// ribuan penonton (satu InstancedMesh; lompatan dihitung di shader dari gl_InstanceID), atap, menara lampu, langit
// siang atau malam, dan cahaya (matahari / lampu stadion) dengan bayangan.
import * as THREE from 'three';
import * as X from '../kart/tex';
import type { Format } from './teams';
import { L } from '../lib/ui-lang';

export interface Quality {
  shadows: boolean;
  /** kepadatan penonton 0..1 */
  crowd: number;
  shadowSize: number;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function ledTex(night: boolean) {
  const [c, g] = canvas(2048, 64);
  const ads: [string, string, string][] = [
    ['GAMERIZ', '#ff5a1f', '#ffffff'],
    [L('MAIN GRATIS DI BROWSER', 'PLAY FREE IN YOUR BROWSER'), '#0b0d17', '#ffd166'],
    ['GAMERIZ.COM', '#1f5fd6', '#ffffff'],
    [L('SEPAK BOLA GASPOL', 'MATCHDAY FOOTBALL'), '#11a05a', '#ffffff'],
    [L('HP JADI STIK', 'YOUR PHONE IS THE PAD'), '#ffd166', '#1b1b1f'],
    [L('GAME ONLINE', 'ONLINE GAMES'), '#6a2bc4', '#ffffff'],
  ];
  const w = 2048 / ads.length;
  ads.forEach(([t, bg, fg], i) => {
    g.fillStyle = bg;
    g.fillRect(i * w, 0, w, 64);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 64; y += 4) g.fillRect(i * w, y, w, 1);
    g.font = '900 italic 40px "Barlow Condensed", system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = fg;
    g.fillText(t, i * w + w / 2, 34, w - 20);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (night) t.needsUpdate = true;
  return t;
}

function netTex() {
  const [c, g] = canvas(128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 3;
  for (let i = -128; i <= 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(i, 128);
    g.lineTo(i + 128, 0);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Geometri garis lapangan: kumpulan persegi panjang tipis di permukaan rumput. */
class Lines {
  pos: number[] = [];
  constructor(private w: number) {}
  seg(x1: number, z1: number, x2: number, z2: number) {
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * (this.w / 2), nz = (dx / l) * (this.w / 2);
    const y = 0.012;
    const a = [x1 + nx, y, z1 + nz], b = [x1 - nx, y, z1 - nz], c = [x2 - nx, y, z2 - nz], d = [x2 + nx, y, z2 + nz];
    this.pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  arc(cx: number, cz: number, r: number, a0: number, a1: number, n = 48) {
    for (let i = 0; i < n; i++) {
      const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n;
      this.seg(cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    return g;
  }
}

export class Stadium {
  group = new THREE.Group();
  sun = new THREE.DirectionalLight();
  private led: THREE.CanvasTexture;
  private crowdMat: THREE.MeshStandardMaterial | null = null;
  private crowdU = { uTime: { value: 0 }, uExcite: { value: 0 } };
  private nets: { geo: THREE.BufferGeometry; base: Float32Array; hit: number; z: number; y: number; sx: number }[] = [];
  private flags: THREE.Mesh[] = [];

  constructor(public fmt: Format, public night: boolean, public q: Quality) {
    const { L, W } = fmt;
    const hl = L / 2, hw = W / 2;
    this.led = ledTex(night);
    this.buildSky();
    this.buildPitch(hl, hw);
    this.buildGoals(hl);
    this.buildBoards(hl, hw);
    this.buildStands(hl, hw);
    this.buildLights(hl, hw);
  }

  // ---------------------------------------------------------------------------------------------------------- langit
  private buildSky() {
    const night = this.night;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(night ? '#04060f' : '#2f74d0') },
        hor: { value: new THREE.Color(night ? '#1a2142' : '#cfe6ff') },
        night: { value: night ? 1 : 0 },
      },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform float night; varying vec3 vD;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          float y = vD.y;
          vec3 c = mix(hor, top, pow(clamp(y, 0.0, 1.0), 0.5));
          c = mix(c, hor * 0.7, clamp(-y * 4.0, 0.0, 1.0));
          if (night > 0.5 && y > 0.12) {
            vec3 q = floor(vD * 380.0);
            float st = step(0.997, h(q));
            c += vec3(st) * (0.5 + 0.5 * h(q + 1.0)) * smoothstep(0.12, 0.4, y);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.group.add(sky);
    if (!night) {
      const ct = X.glow('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.45)');
      const r = X.rng(9);
      for (let k = 0; k < 18; k++) {
        const a = r() * Math.PI * 2, d = 420 + r() * 300;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
        sp.scale.set(160 + r() * 120, 50 + r() * 40, 1);
        sp.position.set(Math.cos(a) * d, 130 + r() * 120, Math.sin(a) * d);
        this.group.add(sp);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------- lapangan
  private buildPitch(hl: number, hw: number) {
    const { L, W, GW, n } = this.fmt;
    const grass = X.noiseGround(this.night ? '#2f7a33' : '#3f8f3b', this.night ? '#256a2a' : '#327a30', 5, true);
    const ext = 7;
    const stripes = n === 11 ? 18 : n === 7 ? 14 : 10;
    const sw = (L + ext * 2) / stripes;
    grass.repeat.set(sw / 5, (W + ext * 2) / 5);
    const mA = new THREE.MeshStandardMaterial({ map: grass, color: '#ffffff', roughness: 0.95 });
    const mB = new THREE.MeshStandardMaterial({ map: grass, color: '#c9dcc0', roughness: 0.95 });
    const geo = new THREE.PlaneGeometry(sw, W + ext * 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < stripes; i++) {
      const m = new THREE.Mesh(geo, i % 2 ? mB : mA);
      m.position.set(-hl - ext + sw * (i + 0.5), 0, 0);
      m.receiveShadow = this.q.shadows;
      this.group.add(m);
    }
    // tanah di luar (lintasan/beton) sampai tribun
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(L + 160, W + 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: this.night ? '#2a2f3a' : '#4a5163', roughness: 1 }));
    outer.position.y = -0.02;
    outer.receiveShadow = this.q.shadows;
    this.group.add(outer);

    const ln = new Lines(0.12);
    ln.seg(-hl, -hw, hl, -hw);
    ln.seg(-hl, hw, hl, hw);
    ln.seg(-hl, -hw, -hl, hw);
    ln.seg(hl, -hw, hl, hw);
    ln.seg(0, -hw, 0, hw);
    const cr = Math.max(3.5, L * 0.0915);
    ln.arc(0, 0, cr, 0, Math.PI * 2, 64);
    ln.arc(0, 0, 0.14, 0, Math.PI * 2, 10);
    const bd = L * 0.165, bw = Math.min(W * 0.63, 40.3) / 2;
    const gd = L * 0.055, gw = GW / 2 + L * 0.055;
    const ps = L * 0.11;
    const cornerR = n === 11 ? 1 : 0.7;
    for (const sx of [-1, 1]) {
      const x0 = sx * hl;
      ln.seg(x0, -bw, x0 - sx * bd, -bw);
      ln.seg(x0, bw, x0 - sx * bd, bw);
      ln.seg(x0 - sx * bd, -bw, x0 - sx * bd, bw);
      ln.seg(x0, -gw, x0 - sx * gd, -gw);
      ln.seg(x0, gw, x0 - sx * gd, gw);
      ln.seg(x0 - sx * gd, -gw, x0 - sx * gd, gw);
      ln.arc(x0 - sx * ps, 0, 0.12, 0, Math.PI * 2, 10);
      // busur penalti: bagian lingkaran di luar kotak
      const dx = bd - ps;
      if (cr > dx) {
        const a = Math.acos(dx / cr);
        if (sx > 0) ln.arc(x0 - sx * ps, 0, cr, Math.PI - a, Math.PI + a, 24);
        else ln.arc(x0 - sx * ps, 0, cr, -a, a, 24);
      }
      for (const sz of [-1, 1]) {
        const a0 = sx > 0 ? (sz > 0 ? Math.PI : Math.PI / 2) : sz > 0 ? -Math.PI / 2 : 0;
        ln.arc(x0, sz * hw, cornerR, a0, a0 + Math.PI / 2, 10);
      }
    }
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f4f6f2', roughness: 0.8, emissive: '#ffffff', emissiveIntensity: this.night ? 0.12 : 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const lines = new THREE.Mesh(ln.geometry(), lineMat);
    lines.receiveShadow = this.q.shadows;
    this.group.add(lines);

    // bendera sudut
    const pole = new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6);
    const flagG = new THREE.PlaneGeometry(0.4, 0.28);
    flagG.translate(0.2, 0, 0);
    const pm = new THREE.MeshStandardMaterial({ color: '#f2f2f2' });
    const fm = new THREE.MeshStandardMaterial({ color: '#ffcc00', side: THREE.DoubleSide, emissive: '#ffaa00', emissiveIntensity: 0.15 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(pole, pm);
      p.position.set(sx * hl, 0.75, sz * hw);
      p.castShadow = this.q.shadows;
      const f = new THREE.Mesh(flagG, fm);
      f.position.set(sx * hl, 1.36, sz * hw);
      this.flags.push(f);
      this.group.add(p, f);
    }
  }

  private buildGoals(hl: number) {
    const { GW, GH } = this.fmt;
    const depth = 1.9;
    const post = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.1 });
    const nt = netTex();
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      const x0 = sx * hl;
      const pg = new THREE.CylinderGeometry(0.06, 0.06, GH, 12);
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(pg, post);
        p.position.set(x0, GH / 2, (sz * GW) / 2);
        p.castShadow = this.q.shadows;
        g.add(p);
        // penyangga belakang
        const back = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(depth, GH * 0.35), 6), post);
        back.position.set(x0 + sx * depth * 0.5, GH * 0.82, (sz * GW) / 2);
        back.rotation.z = sx * Math.atan2(depth, GH * 0.35);
        g.add(back);
        const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, GH * 0.65, 6), post);
        bp.position.set(x0 + sx * depth, GH * 0.325, (sz * GW) / 2);
        g.add(bp);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, GW + 0.12, 12), post);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(x0, GH, 0);
      bar.castShadow = this.q.shadows;
      g.add(bar);
      const mkNet = (w: number, h: number, seg: [number, number]) => {
        const t = nt.clone();
        t.repeat.set(w / 0.5, h / 0.5);
        t.needsUpdate = true;
        return new THREE.Mesh(new THREE.PlaneGeometry(w, h, seg[0], seg[1]), new THREE.MeshStandardMaterial({ map: t, alphaMap: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 1, depthWrite: false, color: '#e8ecf0' }));
      };
      // belakang (bergetar saat gol)
      const backH = GH * 0.65;
      const bn = mkNet(GW, backH, [16, 8]);
      bn.rotation.y = Math.PI / 2;
      bn.position.set(x0 + sx * depth, backH / 2, 0);
      g.add(bn);
      const geo = bn.geometry as THREE.BufferGeometry;
      this.nets.push({ geo, base: Float32Array.from(geo.attributes.position.array as Float32Array), hit: -1, z: 0, y: 0, sx });
      // atap miring dari mistar ke belakang
      const roofL = Math.hypot(depth, GH - backH);
      const rn = mkNet(roofL, GW, [1, 1]);
      const d = new THREE.Vector3(sx * depth, backH - GH, 0).normalize();
      const zAx = new THREE.Vector3(0, 0, 1);
      rn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, zAx, d.clone().cross(zAx)));
      rn.position.set(x0 + (sx * depth) / 2, (GH + backH) / 2, 0);
      g.add(rn);
      // sisi
      for (const sz of [-1, 1]) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(depth, 0);
        shape.lineTo(depth, backH);
        shape.lineTo(0, GH);
        shape.closePath();
        const sg = new THREE.ShapeGeometry(shape);
        const t = nt.clone();
        t.repeat.set(2, 2);
        t.needsUpdate = true;
        const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: t, alphaMap: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, depthWrite: false, color: '#e8ecf0' }));
        sm.position.set(x0, 0, (sz * GW) / 2);
        sm.scale.x = sx;
        g.add(sm);
      }
      this.group.add(g);
    }
  }

  /** Jaring belakang menggelembung di titik bola menghantam. */
  netHit(sx: number, z: number, y: number, t: number) {
    const n = this.nets.find((q) => q.sx === sx);
    if (!n) return;
    n.hit = t;
    n.z = z;
    n.y = y;
  }

  private buildBoards(hl: number, hw: number) {
    const night = this.night;
    const mats = (len: number) => {
      const t = this.led.clone();
      t.repeat.set(len / 40, 1);
      t.needsUpdate = true;
      const front = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: night ? 0.9 : 0.45, roughness: 0.6 });
      this.boardTex.push(t);
      return front;
    };
    const dark = new THREE.MeshStandardMaterial({ color: '#15171f', roughness: 0.8 });
    const off = 4.5;
    const mk = (len: number, x: number, z: number, rotY: number) => {
      const front = mats(len);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.14), [dark, dark, dark, dark, front, dark]);
      m.position.set(x, 0.45, z);
      m.rotation.y = rotY;
      m.castShadow = this.q.shadows;
      this.group.add(m);
    };
    const len = this.fmt.L + 8;
    mk(len, 0, -hw - off, 0);
    mk(len, 0, hw + off, Math.PI);
    const wl = this.fmt.W + 6;
    mk(wl, -hl - off - 1.5, 0, Math.PI / 2);
    mk(wl, hl + off + 1.5, 0, -Math.PI / 2);
  }
  private boardTex: THREE.Texture[] = [];

  private buildStands(hl: number, hw: number) {
    const n = this.fmt.n;
    const rows = n === 11 ? 22 : n === 7 ? 15 : 10;
    const depth = 0.85, rise = 0.48;
    const gap = 8;
    const concrete = new THREE.MeshStandardMaterial({ color: this.night ? '#3a3f4c' : '#8a8f9a', roughness: 0.95 });
    const roofMat = new THREE.MeshStandardMaterial({ color: this.night ? '#1d2029' : '#3c414d', roughness: 0.7, metalness: 0.3 });
    const r = X.rng(21);
    const seats: number[] = [];
    const colors: number[] = [];
    const sides: { cx: number; cz: number; len: number; rot: number; home: number }[] = [
      { cx: 0, cz: -hw - gap, len: this.fmt.L + 24, rot: 0, home: 0.5 },
      { cx: 0, cz: hw + gap, len: this.fmt.L + 24, rot: Math.PI, home: 0.5 },
      { cx: -hl - gap - 2, cz: 0, len: this.fmt.W + 24, rot: Math.PI / 2, home: 0 },
      { cx: hl + gap + 2, cz: 0, len: this.fmt.W + 24, rot: -Math.PI / 2, home: 1 },
    ];
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    for (let i = 0; i < rows; i++) {
      profile.lineTo(i * depth, (i + 1) * rise + 0.6);
      profile.lineTo((i + 1) * depth, (i + 1) * rise + 0.6);
    }
    profile.lineTo(rows * depth, 0);
    profile.closePath();
    const topH = rows * rise + 0.6;
    for (const s of sides) {
      const geo = new THREE.ExtrudeGeometry(profile, { depth: s.len, bevelEnabled: false, steps: 1 });
      // profil di bidang XY (x = ke belakang, y = tinggi), ekstrusi di z = panjang tribun
      geo.translate(0, 0, -s.len / 2);
      geo.rotateY(Math.PI / 2);
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, concrete);
      m.receiveShadow = this.q.shadows;
      g.add(m);
      // dinding belakang + atap; tribun di sisi kamera TV (rot = π) tanpa keduanya supaya tidak menutupi lapangan
      if (s.rot !== Math.PI) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(s.len, topH + 6, 0.6), roofMat);
        wall.position.set(0, (topH + 6) / 2, -rows * depth - 0.3);
        g.add(wall);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(s.len + 2, 0.5, rows * depth * 0.75), roofMat);
        roof.position.set(0, topH + 5.5, -rows * depth * 0.62);
        roof.rotation.x = -0.08;
        g.add(roof);
      }
      g.position.set(s.cx, 0, s.cz);
      g.rotation.y = s.rot;
      this.group.add(g);
      // kursi penonton
      const dens = this.q.crowd * (s.rot === Math.PI ? 0.5 : 1);
      const per = Math.floor(s.len / 0.62);
      const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < per; i++) {
          if (r() > dens * 0.88) continue;
          const lx = -s.len / 2 + (i + 0.5) * 0.62 + (r() - 0.5) * 0.12;
          const lz = -(row + 0.55) * depth;
          const y = (row + 1) * rise + 0.6;
          // putar ke posisi dunia (sama seperti grup tribun)
          const wx = s.cx + lx * cos + lz * sin;
          const wz = s.cz - lx * sin + lz * cos;
          seats.push(wx, y, wz, s.rot);
          const team = r() < 0.55;
          const side = s.home === 0.5 ? (lx < 0 ? 0 : 1) : s.home;
          colors.push(team ? (side === 0 ? 0 : 1) : 2 + ((r() * 6) | 0));
        }
      }
    }
    this.seats = seats;
    this.seatColors = colors;
  }
  private seats: number[] = [];
  private seatColors: number[] = [];

  /** Warnai penonton sesuai kaus kedua tim, lalu buat InstancedMesh. */
  crowd(teamA: string, teamB: string) {
    const n = this.seats.length / 4;
    if (!n) return;
    const geo = new THREE.BoxGeometry(0.44, 0.66, 0.3);
    geo.translate(0, 0.33, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const u = this.crowdU;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = u.uTime;
      sh.uniforms.uExcite = u.uExcite;
      sh.vertexShader = 'uniform float uTime; uniform float uExcite;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float iid = float(gl_InstanceID);
        float ph = fract(sin(iid * 12.9898) * 43758.5453);
        float jump = max(0.0, sin(uTime * (5.0 + ph * 4.0) + ph * 40.0));
        transformed.y += jump * (0.03 + uExcite * uExcite * 0.42) * step(0.25 - uExcite * 0.2, ph);`,
      );
    };
    const im = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const e = new THREE.Euler();
    const pal = [new THREE.Color(teamA), new THREE.Color(teamB), ...['#e8e1d5', '#2a2d36', '#6b7486', '#b3443a', '#365e9e', '#d9b24a'].map((c) => new THREE.Color(c))];
    const c = new THREE.Color();
    const r = X.rng(5);
    for (let i = 0; i < n; i++) {
      p.set(this.seats[i * 4], this.seats[i * 4 + 1], this.seats[i * 4 + 2]);
      e.set(0, this.seats[i * 4 + 3], 0);
      q.setFromEuler(e);
      const h = 0.85 + r() * 0.3;
      s.set(1, h, 1);
      m4.compose(p, q, s);
      im.setMatrixAt(i, m4);
      c.copy(pal[this.seatColors[i]]).multiplyScalar(0.75 + r() * 0.35);
      im.setColorAt(i, c);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    this.crowdMat = mat;
    this.group.add(im);
  }

  private buildLights(hl: number, hw: number) {
    const night = this.night;
    const hemi = new THREE.HemisphereLight(night ? '#5a6a9a' : '#bcd8ff', night ? '#1c2a18' : '#4a6a35', night ? 0.9 : 1.15);
    this.group.add(hemi);
    const sun = this.sun;
    sun.color.set(night ? '#f1f4ff' : '#fff3dc');
    sun.intensity = night ? 2.2 : 2.9;
    const dir = night ? new THREE.Vector3(0.25, 1, 0.35) : new THREE.Vector3(-0.45, 0.9, 0.5);
    dir.normalize();
    sun.position.copy(dir).multiplyScalar(160);
    sun.target.position.set(0, 0, 0);
    this.group.add(sun, sun.target);
    if (this.q.shadows) {
      sun.castShadow = true;
      const R = Math.max(hl, hw) + 14;
      const cam = sun.shadow.camera as THREE.OrthographicCamera;
      cam.left = -R;
      cam.right = R;
      cam.top = R;
      cam.bottom = -R;
      cam.near = 20;
      cam.far = 400;
      sun.shadow.mapSize.set(this.q.shadowSize, this.q.shadowSize);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.04;
    }
    // menara lampu di empat sudut
    const n = this.fmt.n;
    const h = n === 11 ? 42 : n === 7 ? 30 : 22;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#5b606b', roughness: 0.6, metalness: 0.4 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffbe8', emissiveIntensity: night ? 2.4 : 0.4 });
    const glowT = X.glow('rgba(255,252,235,1)', 'rgba(255,240,200,0.25)');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (hl + 16), z = sz * (hw + 22);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, h, 8), poleMat);
      pole.position.set(x, h / 2, z);
      this.group.add(pole);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 0.6), panelMat);
      panel.position.set(x, h + 1.5, z);
      panel.lookAt(0, 0, 0);
      this.group.add(panel);
      if (night) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        sp.scale.set(26, 26, 1);
        sp.position.set(x * 0.98, h + 1.5, z * 0.98);
        this.group.add(sp);
      }
    }
  }

  update(dt: number, t: number, excite: number) {
    for (const bt of this.boardTex) bt.offset.x = (bt.offset.x + dt * 0.03) % 1;
    this.crowdU.uTime.value = t;
    this.crowdU.uExcite.value = excite;
    for (const f of this.flags) f.rotation.y = Math.sin(t * 2.3 + f.position.x) * 0.5;
    for (const n of this.nets) {
      if (n.hit < 0) continue;
      const age = t - n.hit;
      const pos = n.geo.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      if (age > 1.6) {
        arr.set(n.base);
        n.hit = -1;
      } else {
        const amp = 0.7 * Math.exp(-age * 3) * Math.cos(age * 14);
        for (let i = 0; i < pos.count; i++) {
          // bidang jaring belakang: x lokal = lebar (z dunia), y lokal = tinggi
          const lx = n.base[i * 3], ly = n.base[i * 3 + 1];
          const d2 = (lx + n.z) ** 2 + (ly - (n.y - (this.fmt.GH * 0.65) / 2)) ** 2;
          arr[i * 3 + 2] = n.base[i * 3 + 2] + amp * n.sx * Math.exp(-d2 / 0.8);
        }
      }
      pos.needsUpdate = true;
    }
  }
}
