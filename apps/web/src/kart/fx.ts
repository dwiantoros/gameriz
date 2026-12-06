// Partikel ringan (satu draw call per jenis campuran): percikan drift, api turbo, debu rumput, asap, ledakan, bintang
// terkena item. Ukuran titik mengikuti jarak kamera; skala diatur per viewport (layar terbagi) lewat setScale().
import * as THREE from 'three';

export class Particles {
  points: THREE.Points;
  private n = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private s0: Float32Array;
  private s1: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;

  constructor(private cap: number, additive: boolean, soft: THREE.Texture) {
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.s0 = new Float32Array(cap);
    this.s1 = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: soft }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, vA * t.a); if (gl_FragColor.a < 0.01) discard;
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setScale(px: number) {
    this.mat.uniforms.scale.value = px;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: THREE.Color, grav = 0, drag = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.life[i] = 0;
    this.max[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.size[i] = s0;
    this.alpha[i] = 1;
  }

  update(dt: number) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      if (this.life[i] >= this.max[i]) {
        // tukar dengan partikel terakhir
        const j = --this.n;
        if (i !== j) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[j * 3 + k];
            this.vel[i * 3 + k] = this.vel[j * 3 + k];
            this.col[i * 3 + k] = this.col[j * 3 + k];
          }
          this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j];
          this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j];
        }
        continue;
      }
      const f = this.life[i] / this.max[i];
      const d = 1 - this.drag[i] * dt;
      this.vel[i * 3] *= d; this.vel[i * 3 + 2] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * f;
      this.alpha[i] = f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const a of ['position', 'color', 'size', 'alpha']) (this.geo.attributes[a] as THREE.BufferAttribute).needsUpdate = true;
  }

  clear() {
    this.n = 0;
    this.geo.setDrawRange(0, 0);
  }
}

const C = (h: string) => new THREE.Color(h);
export const COL = {
  spark1: C('#5fc8ff'),
  spark2: C('#ffae2a'),
  spark3: C('#d66bff'),
  flame: C('#ff8a2a'),
  flameHot: C('#fff0a0'),
  boost: C('#61d6ff'),
  dustSand: C('#e2c48c'),
  dustGrass: C('#7fa560'),
  dustCity: C('#8c8a96'),
  smoke: C('#8a8a92'),
  smokeDark: C('#3a3a40'),
  star: C('#fff27a'),
  wall: C('#ffd27a'),
  item: C('#ffffff'),
};

export class FX {
  add: Particles;
  norm: Particles;
  group = new THREE.Group();
  shakes: number[] = [0, 0, 0, 0];

  constructor(soft: THREE.Texture) {
    this.add = new Particles(2600, true, soft);
    this.norm = new Particles(1800, false, soft);
    this.group.add(this.norm.points, this.add.points);
  }

  setScale(px: number) {
    this.add.setScale(px);
    this.norm.setScale(px);
  }

  update(dt: number) {
    this.add.update(dt);
    this.norm.update(dt);
  }

  clear() {
    this.add.clear();
    this.norm.clear();
  }

  explosion(x: number, y: number, z: number) {
    const r = Math.random;
    for (let k = 0; k < 70; k++) {
      const a = r() * Math.PI * 2, u = r() * 2 - 1, sp = 6 + r() * 14;
      const s = Math.sqrt(1 - u * u);
      this.add.emit(x, y + 0.6, z, Math.cos(a) * s * sp, Math.abs(u) * sp * 0.8 + 3, Math.sin(a) * s * sp, 0.5 + r() * 0.5, 1.4, 0.3, r() > 0.4 ? COL.flame : COL.flameHot, 10, 2);
    }
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2, sp = 2 + r() * 4;
      this.norm.emit(x, y + 0.8, z, Math.cos(a) * sp, 2 + r() * 3, Math.sin(a) * sp, 1.2 + r() * 0.8, 2, 5, COL.smokeDark, -1.5, 1.5);
    }
  }

  stars(x: number, y: number, z: number) {
    const r = Math.random;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      this.add.emit(x, y + 1.6, z, Math.cos(a) * 3, 2 + r() * 2, Math.sin(a) * 3, 0.8, 0.7, 0.2, COL.star, 4, 1);
    }
  }

  sparks(x: number, y: number, z: number, nx: number, nz: number) {
    const r = Math.random;
    for (let k = 0; k < 16; k++) {
      this.add.emit(x, y + 0.4, z, nx * (3 + r() * 5) + (r() - 0.5) * 6, 2 + r() * 4, nz * (3 + r() * 5) + (r() - 0.5) * 6, 0.3 + r() * 0.3, 0.35, 0.05, COL.wall, 14, 1);
    }
  }

  pickup(x: number, y: number, z: number) {
    const r = Math.random;
    for (let k = 0; k < 22; k++) {
      const a = r() * Math.PI * 2;
      const c = new THREE.Color().setHSL(r(), 0.9, 0.65);
      this.add.emit(x, y, z, Math.cos(a) * 6, (r() - 0.3) * 6, Math.sin(a) * 6, 0.45, 0.6, 0.1, c, 0, 3);
    }
  }
}
