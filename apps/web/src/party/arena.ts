// Fisika arena bersama untuk game aksi Party Kit (Bom Oper, Sumo Bakpao, Lantai Panas, mini-game Pesta Papan):
// badan bulat di bidang x-z dengan kecepatan, percepatan, gesekan, tabrakan saling dorong, dan dash; plus orang 3D
// yang mengikutinya, kamera yang membingkai semua pemain, serta input CPU sederhana (kejar/kabur/berkeliling).
import * as THREE from 'three';
import { Person, outfitFor } from './person';
import { clamp, type GameCtx, type Input, type KPlayer } from './types';

export interface Body {
  p: KPlayer;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  r: number;
  face: number;
  alive: boolean;
  /** waktu jeda dash */
  dashCd: number;
  /** sisa waktu dorongan dash (lebih berat saat menabrak) */
  dashT: number;
  stun: number;
  man: Person;
  /** data bebas milik game */
  d: Record<string, any>;
}

export function makeBodies(ctx: GameCtx, scene: THREE.Scene, opt: { r?: number; suit?: boolean; ring?: number; spread?: number } = {}): Body[] {
  const n = ctx.players.length;
  const ring = opt.ring ?? 3.2;
  return ctx.players.map((p, i) => {
    const a = (i / n) * Math.PI * 2 + Math.PI / 2;
    const man = new Person(outfitFor(p.color, p.idx * 3 + 1 + (p.cpu ? 7 : 0)), p.idx * 5 + (p.cpu ? 11 : 2), ctx.stage.quality.shadows, { suit: opt.suit ? p.color : null });
    man.setTag(p.name, p.color);
    scene.add(man.root);
    const b: Body = { p, x: Math.cos(a) * ring, z: Math.sin(a) * ring, y: 0, vx: 0, vz: 0, vy: 0, r: opt.r ?? 0.42, face: Math.atan2(-Math.cos(a), -Math.sin(a)), alive: true, dashCd: 0, dashT: 0, stun: 0, man, d: {} };
    man.root.position.set(b.x, 0, b.z);
    man.root.rotation.y = b.face;
    return b;
  });
}

/** Gerak dari input analog: percepatan ke arah stik, gesekan, batas kecepatan, menghadap arah gerak. */
export function drive(b: Body, inp: Input, dt: number, o: { speed: number; accel?: number; friction?: number; dash?: number; dashCd?: number }) {
  b.dashCd = Math.max(0, b.dashCd - dt);
  b.dashT = Math.max(0, b.dashT - dt);
  b.stun = Math.max(0, b.stun - dt);
  const acc = o.accel ?? 22;
  const ix = b.stun > 0 ? 0 : inp.x, iz = b.stun > 0 ? 0 : inp.y;
  b.vx += ix * acc * dt;
  b.vz += iz * acc * dt;
  const fr = Math.exp(-(o.friction ?? 6) * dt);
  b.vx *= fr;
  b.vz *= fr;
  const sp = Math.hypot(b.vx, b.vz);
  const max = o.speed * (b.dashT > 0 ? 2.3 : 1);
  if (sp > max && b.dashT <= 0) {
    b.vx *= max / sp;
    b.vz *= max / sp;
  }
  if (o.dash && inp.bP && b.dashCd <= 0 && b.stun <= 0) {
    const dx = Math.hypot(ix, iz) > 0.2 ? ix : Math.sin(b.face), dz = Math.hypot(ix, iz) > 0.2 ? iz : Math.cos(b.face);
    const l = Math.hypot(dx, dz) || 1;
    b.vx += (dx / l) * o.dash;
    b.vz += (dz / l) * o.dash;
    b.dashCd = o.dashCd ?? 1.4;
    b.dashT = 0.3;
    return true;
  }
  return false;
}

/** Tabrakan antar-badan: dorong saling menjauh; badan yang sedang dash mendorong jauh lebih keras. */
export function collide(bs: Body[], onHit?: (a: Body, b: Body, force: number) => void, bounce = 1) {
  for (let i = 0; i < bs.length; i++) {
    const a = bs[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < bs.length; j++) {
      const b = bs[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.r + b.r;
      if (d >= min || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, over = min - d;
      a.x -= nx * over * 0.5;
      a.z -= nz * over * 0.5;
      b.x += nx * over * 0.5;
      b.z += nz * over * 0.5;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const ka = a.dashT > 0 ? 2.2 : 1, kb = b.dashT > 0 ? 2.2 : 1;
        const imp = -rv * bounce;
        a.vx -= nx * imp * kb * 0.6;
        a.vz -= nz * imp * kb * 0.6;
        b.vx += nx * imp * ka * 0.6;
        b.vz += nz * imp * ka * 0.6;
        onHit?.(a, b, -rv);
      }
    }
  }
}

/** Gerakkan badan dan orang 3D-nya. */
export function integrate(b: Body, dt: number, gravity = 0, floorY = 0) {
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  if (gravity) {
    b.vy -= gravity * dt;
    b.y += b.vy * dt;
    if (b.y < floorY && b.alive) {
      b.y = floorY;
      b.vy = 0;
    }
  }
  const sp = Math.hypot(b.vx, b.vz);
  if (sp > 0.4) {
    const want = Math.atan2(b.vx, b.vz);
    let d = want - b.face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    b.face += d * Math.min(1, dt * 12);
  }
  b.man.root.position.set(b.x, b.y, b.z);
  b.man.root.rotation.y = b.face;
  b.man.speed = clamp(sp / 5, 0, 1);
}

/** Input CPU: menuju (atau menjauh dari) titik, dengan sedikit goyangan agar tidak kaku. */
export function cpuSeek(b: Body, tx: number, tz: number, flee = false, jitter = 0.25): Input {
  let dx = tx - b.x, dz = tz - b.z;
  if (flee) {
    dx = -dx;
    dz = -dz;
  }
  const l = Math.hypot(dx, dz) || 1;
  const t = performance.now() / 1000 + b.p.idx * 1.7;
  const x = dx / l + Math.sin(t * 1.3) * jitter, z = dz / l + Math.cos(t * 1.1) * jitter;
  const m = Math.hypot(x, z) || 1;
  return { x: x / m, y: z / m, a: false, b: false, aP: false, bP: false };
}

/** Kamera yang membingkai semua badan hidup dari sudut serong atas. */
export function frameAll(bs: Body[], minR = 5, center = new THREE.Vector3()) {
  let sx = 0, sz = 0, n = 0;
  for (const b of bs) if (b.alive) { sx += b.x; sz += b.z; n++; }
  if (!n) return { look: center.clone(), dist: minR * 2 };
  const cx = sx / n * 0.6 + center.x * 0.4, cz = sz / n * 0.6 + center.z * 0.4;
  let r = minR;
  for (const b of bs) if (b.alive) r = Math.max(r, Math.hypot(b.x - cx, b.z - cz) + 2);
  return { look: new THREE.Vector3(cx, 0.6, cz), dist: r * 1.9 };
}

/** HUD baris chip pemain (nama + nilai), dipakai beberapa game aksi. */
export function chipsHtml(items: { color: string; name: string; v: string; out?: boolean; hot?: boolean }[]) {
  return `<div class="ph-chips">${items
    .map((c) => `<span class="ph-chip${c.out ? ' is-out' : ''}${c.hot ? ' is-hot' : ''}" style="--pc:${c.color}"><i></i><b>${c.name.replace(/[<>&]/g, '')}</b>${c.v ? `<em>${c.v}</em>` : ''}</span>`)
    .join('')}</div>`;
}
