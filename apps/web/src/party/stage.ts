// Panggung 3D bersama untuk game Party Kit: satu WebGLRenderer di kanvas pemutar; tiap game (dan papan Pesta Papan)
// membuat THREE.Scene + kamera sendiri lalu meminta panggung merendernya. Pencahayaan realistis: tone mapping ACES,
// lingkungan pantulan dari gradien langit (PMREM), matahari dengan bayangan lembut, dan cahaya langit/tanah.
// Di perangkat kuat ada pasca-proses sinematik: ambient occlusion (GTAO, bayangan kontak di sela badan/lantai),
// bloom tipis untuk sorot terang, dan vinyet halus, mirip hasil kamera sungguhan.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { skyEnvironment } from '../lib/human';
import { setAniso } from './tex';

export interface Quality {
  shadows: boolean;
  shadowSize: number;
  weak: boolean;
}

export class Stage {
  renderer: THREE.WebGLRenderer;
  quality: Quality;
  private envCache = new Map<string, THREE.Texture>();
  private maxDpr: number;
  private fx: { composer: EffectComposer; scene: RenderPass; ao: GTAOPass } | null = null;
  private fxOn: boolean;
  w = 1280;
  h = 720;

  constructor(public canvas: HTMLCanvasElement, cover = false) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const weak = !cover && (coarse || (navigator.hardwareConcurrency || 4) <= 4 || new URLSearchParams(location.search).get('q') === 'low');
    this.quality = { shadows: !weak, shadowSize: cover ? 4096 : 2048, weak };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance', preserveDrawingBuffer: cover });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setAniso(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.maxDpr = cover ? 2 : Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 1.6);
    this.fxOn = !weak && new URLSearchParams(location.search).get('fx') !== '0' && this.renderer.capabilities.isWebGL2;
  }

  /** Rantai pasca-proses dibuat saat render pertama (butuh scene + kamera). */
  private makeFx(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const rt = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, rt);
    const sp = new RenderPass(scene, cam);
    composer.addPass(sp);
    const ao = new GTAOPass(scene, cam, this.w, this.h);
    // AO dihitung di setengah resolusi lalu dibaurkan: hemat dan tetap halus
    const aoSize = ao.setSize.bind(ao);
    ao.setSize = (w: number, h: number) => aoSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    ao.blendIntensity = 0.85;
    // G-buffer AO memakai material normal tanpa billboard/alfa: sprite (label nama), partikel transparan dan kartu
    // daun beralfa akan tergambar sebagai kotak/segitiga gelap, jadi disembunyikan dari pass ini.
    const a = ao as any;
    const hide = a._overrideVisibility.bind(ao);
    a._overrideVisibility = () => {
      hide();
      a.scene.traverse((o: any) => {
        const m = o.material;
        if (o.visible && (o.isSprite || o.userData.noAO || (m && !Array.isArray(m) && m.transparent && !m.depthWrite))) {
          o.visible = false;
          a._visibilityCache.push(o);
        }
      });
    };
    composer.addPass(ao);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(this.w, this.h), 0.12, 0.4, 1.05));
    composer.addPass(new OutputPass());
    const vig = new ShaderPass(VignetteShader);
    vig.uniforms.offset.value = 0.95;
    vig.uniforms.darkness.value = 1.05;
    composer.addPass(vig);
    this.fx = { composer, scene: sp, ao };
  }

  /** Lingkungan pantulan (IBL) dari tiga warna langit; disimpan agar tiap game hanya membuatnya sekali. */
  env(top: string, horizon: string, ground: string) {
    const k = `${top}|${horizon}|${ground}`;
    let t = this.envCache.get(k);
    if (!t) this.envCache.set(k, (t = skyEnvironment(this.renderer, top, horizon, ground)));
    return t;
  }

  /** Langit + matahari + cahaya pantul tanah. Mengembalikan lampu matahari agar game bisa mengatur area bayangan. */
  lights(scene: THREE.Scene, o: { sky: string; ground: string; sun?: string; sunI?: number; hemiI?: number; pos?: [number, number, number]; area?: number }) {
    const hemi = new THREE.HemisphereLight(o.sky, o.ground, o.hemiI ?? 0.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(o.sun ?? '#fff4e0', o.sunI ?? 2.4);
    sun.position.set(...(o.pos ?? [12, 22, 10]));
    sun.castShadow = this.quality.shadows;
    if (sun.castShadow) {
      const a = o.area ?? 16;
      sun.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
      sun.shadow.camera.left = -a;
      sun.shadow.camera.right = a;
      sun.shadow.camera.top = a;
      sun.shadow.camera.bottom = -a;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 80;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
      sun.shadow.radius = 4;
    }
    scene.add(sun);
    scene.add(sun.target);
    return sun;
  }

  /** Ukur ulang kanvas sesuai elemen; dipanggil tiap bingkai (murah bila ukurannya sama). */
  fit(cam: THREE.PerspectiveCamera) {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width)), h = Math.max(2, Math.round(r.height));
    if (w !== this.w || h !== this.h || this.renderer.getPixelRatio() !== this.maxDpr) {
      this.w = w;
      this.h = h;
      this.renderer.setPixelRatio(this.maxDpr);
      this.renderer.setSize(w, h, false);
      if (this.fx) {
        this.fx.composer.setPixelRatio(this.maxDpr);
        this.fx.composer.setSize(w, h);
      }
    }
    const asp = w / h;
    if (Math.abs(cam.aspect - asp) > 1e-3) {
      cam.aspect = asp;
      cam.updateProjectionMatrix();
    }
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.fit(cam);
    if (this.fxOn) {
      try {
        if (!this.fx) {
          this.makeFx(scene, cam);
          this.fx!.composer.setPixelRatio(this.maxDpr);
          this.fx!.composer.setSize(this.w, this.h);
        }
        const fx = this.fx!;
        fx.scene.scene = scene;
        fx.scene.camera = cam;
        fx.ao.scene = scene;
        fx.ao.camera = cam;
        fx.composer.render();
        return;
      } catch (e) {
        console.warn('pasca-proses dimatikan', e);
        this.fxOn = false;
      }
    }
    this.renderer.render(scene, cam);
  }

  /** Posisi layar (0..1) dari titik dunia, untuk penanda HTML di atas kepala pemain. */
  project(v: THREE.Vector3, cam: THREE.Camera) {
    const p = v.clone().project(cam);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, on: p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2 };
  }
}

/* ------------------------------------------------------------------ material bersama */
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Material PBR yang dipakai ulang: warna atau tekstur + kekasaran + logam. */
export function pbr(key: string, make: () => THREE.MeshStandardMaterialParameters) {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshStandardMaterial(make())));
  return m;
}
export const solid = (color: string, roughness = 0.7, metalness = 0) => pbr(`c|${color}|${roughness}|${metalness}`, () => ({ color, roughness, metalness }));

/** Mesh dengan bayangan aktif. */
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadows = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadows;
  m.receiveShadow = receive;
  return m;
}

/** Kamera yang menempel halus ke target (posisi + titik pandang). */
export class FollowCam {
  cam: THREE.PerspectiveCamera;
  pos = new THREE.Vector3();
  look = new THREE.Vector3();
  private shakeT = 0;
  private shakeA = 0;
  constructor(fov = 45) {
    this.cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 400);
  }
  set(pos: THREE.Vector3Like, look: THREE.Vector3Like) {
    this.pos.copy(pos as THREE.Vector3);
    this.look.copy(look as THREE.Vector3);
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
  }
  shake(a: number) {
    this.shakeA = Math.max(this.shakeA, a);
    this.shakeT = 0.5;
  }
  update(dt: number, pos: THREE.Vector3Like, look: THREE.Vector3Like, k = 3) {
    const f = 1 - Math.exp(-k * dt);
    this.pos.lerp(pos as THREE.Vector3, f);
    this.look.lerp(look as THREE.Vector3, f);
    this.cam.position.copy(this.pos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT / 0.5);
      this.cam.position.x += (Math.random() - 0.5) * a;
      this.cam.position.y += (Math.random() - 0.5) * a;
    }
    this.cam.lookAt(this.look);
  }
}

/** Percikan partikel sederhana (debu, air, api, konfeti) memakai sprite. */
export class Burst {
  group = new THREE.Group();
  private parts: { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; grow: number; g: number }[] = [];
  constructor(private scene: THREE.Scene) {
    scene.add(this.group);
  }
  emit(at: THREE.Vector3Like, o: { n: number; tex: THREE.Texture; color: string; speed: number; up?: number; size: number; life: number; grow?: number; g?: number; blend?: THREE.Blending; opacity?: number }) {
    for (let i = 0; i < o.n; i++) {
      const m = new THREE.SpriteMaterial({ map: o.tex, color: o.color, transparent: true, depthWrite: false, blending: o.blend ?? THREE.NormalBlending, opacity: o.opacity ?? 1 });
      const s = new THREE.Sprite(m);
      s.position.copy(at as THREE.Vector3);
      s.scale.setScalar(o.size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * Math.PI * 2, e = Math.random();
      const v = new THREE.Vector3(Math.cos(a) * e, (o.up ?? 0.6) + Math.random() * 0.6, Math.sin(a) * e).multiplyScalar(o.speed);
      this.group.add(s);
      const life = o.life * (0.6 + Math.random() * 0.8);
      this.parts.push({ s, v, life, max: life, grow: o.grow ?? 1, g: o.g ?? 6 });
    }
  }
  update(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.s);
        p.s.material.dispose();
        this.parts.splice(i, 1);
        continue;
      }
      p.v.y -= p.g * dt;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.multiplyScalar(1 + (p.grow - 1) * dt);
      (p.s.material as THREE.SpriteMaterial).opacity = Math.min(1, (p.life / p.max) * 1.6);
    }
  }
  clear() {
    for (const p of this.parts) {
      this.group.remove(p.s);
      p.s.material.dispose();
    }
    this.parts.length = 0;
  }
}

/** Pagar/latar penonton sederhana: deretan orang kecil berwarna acak (dipakai sebagai siluet jauh). */
export function crowdTexture(seed: number, w = 1024, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  let a = seed >>> 0;
  const r = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  const shirts = ['#d0202b', '#f4f1ea', '#2563eb', '#f59e0b', '#16a34a', '#7c3aed', '#111827', '#ec4899', '#0ea5e9'];
  const skins = ['#f1c8a5', '#d9a57c', '#b07850', '#7d5236', '#5a3a26'];
  for (let row = 0; row < 3; row++) {
    for (let x = -10; x < w + 10; x += 22 + r() * 10) {
      const y = 70 + row * 60 + r() * 10, s = 1 + row * 0.15;
      g.fillStyle = shirts[(r() * shirts.length) | 0];
      g.beginPath();
      g.roundRect(x - 11 * s, y, 22 * s, 60 * s, 8 * s);
      g.fill();
      g.fillStyle = skins[(r() * skins.length) | 0];
      g.beginPath();
      g.arc(x, y - 8 * s, 9 * s, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1a1410';
      g.beginPath();
      g.arc(x, y - 11 * s, 9 * s, Math.PI, 0);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
