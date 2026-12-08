// Satu balapan: fisika kart arkade, drift dengan mini-turbo 3 tingkat, lompatan, dinding, tabrakan antar-kart, kotak
// item (nitro, roket pengejar, bom, oli, perisai), pad turbo, AI lawan, urutan posisi, putaran, dan finis.
// Satuan: meter dan detik. Arah depan kart = (sin yaw, cos yaw); yaw naik = belok kiri, steer + = kanan.
import * as THREE from 'three';
import { COL, FX } from './fx';
import { KartView, bombMesh, oilMesh, rocketMesh } from './kart';
import type { Proj, Track } from './track';
import { L } from '../lib/ui-lang';

export type ItemId = 'nitro' | 'nitro3' | 'roket' | 'bom' | 'oli' | 'perisai';
export const ITEM_LIST: ItemId[] = ['nitro', 'nitro3', 'roket', 'bom', 'oli', 'perisai'];
export const ITEM_NAME: Record<ItemId, string> = {
  nitro: 'Nitro', nitro3: 'Nitro x3', roket: L('Roket', 'Rocket'), bom: L('Bom', 'Bomb'), oli: L('Oli', 'Oil'), perisai: L('Perisai', 'Shield'),
};

export interface Ctrl {
  steer: number;
  gas: boolean;
  brake: boolean;
  drift: boolean;
  item: boolean;
}

export const emptyCtrl = (): Ctrl => ({ steer: 0, gas: false, brake: false, drift: false, item: false });

const MAXV = 30;
const ACC = 22;
const G = 30;
const DRIFT_LV = [0.7, 1.45, 2.3];
const DRIFT_BOOST = [0.55, 0.95, 1.45];

export interface KartSpec {
  name: string;
  color: string;
  human: boolean;
  /** Indeks viewport untuk pemain manusia. */
  view: number;
}

export class Kart {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  yaw = 0;
  speed = 0;
  steerS = 0;
  grounded = true;
  airT = 0;
  land = 0;
  lean = 0;
  proj: Proj = { i: 0, lat: 0, y: 0, s: 0 };
  lastI = 0;
  lapsRaw = 0;
  total = 0;
  lapMax = 0;
  lapStart = 0;
  bestLap = Infinity;
  lapTimes: number[] = [];
  finished = false;
  finishTime = 0;
  place = 1;
  drift = 0;
  charge = 0;
  driftLv = 0;
  wantDrift = false;
  prevDrift = false;
  prevItem = false;
  boost = 0;
  boostPow = 1;
  spin = 0;
  shield = 0;
  item: ItemId | null = null;
  uses = 0;
  roulette = 0;
  offroad = false;
  wrong = 0;
  ctrl: Ctrl = emptyCtrl();
  gasSince = -1;
  /** Dikendalikan AI (bot, pemain yang sudah finis, atau pad yang terputus). */
  auto: boolean;
  ai = { lat: 0, bias: 0, skill: 0.95, driftT: 0, itemWait: 1 + Math.random() * 2, stuck: 0, rev: 0 };
  hitCool = 0;

  constructor(public idx: number, public spec: KartSpec, public view: KartView) {
    this.auto = !spec.human;
  }

  get human() { return this.spec.human; }
}

export interface RaceEvents {
  sfx(name: string, k?: Kart): void;
  msg(k: Kart, text: string, cls?: string): void;
  buzz(k: Kart, ms: number | number[]): void;
  shake(k: Kart, amt: number): void;
  finish(k: Kart): void;
  item(k: Kart): void;
}

interface Shot {
  kind: 'roket' | 'bom';
  owner: Kart;
  s: number;
  lat: number;
  y: number;
  vy: number;
  t: number;
  target: Kart | null;
  mesh: THREE.Object3D;
}

interface Oil {
  x: number; y: number; z: number;
  owner: Kart;
  t: number;
  mesh: THREE.Object3D;
}

export class Race {
  karts: Kart[] = [];
  shots: Shot[] = [];
  oils: Oil[] = [];
  t = 0;
  /** Detik hitung mundur tersisa (> 0 = belum mulai). */
  count = 4;
  phase: 'count' | 'race' | 'done' = 'count';
  /** Batas waktu setelah pemain manusia pertama finis. */
  endTimer = -1;
  order: Kart[] = [];
  private tmp = new THREE.Vector3();

  constructor(public track: Track, public laps: number, public scene: THREE.Object3D, public fx: FX, public ev: RaceEvents, public botSkill: number) {}

  addKart(spec: KartSpec, view: KartView): Kart {
    const k = new Kart(this.karts.length, spec, view);
    k.ai.skill = this.botSkill + (Math.random() - 0.5) * 0.04;
    k.ai.bias = (Math.random() - 0.5) * 0.5 * this.track.half;
    this.karts.push(k);
    this.scene.add(view.root);
    return k;
  }

  /** Posisi start: dua kolom di belakang garis. order = urutan grid (depan dulu). */
  grid(order: Kart[]) {
    const tr = this.track, N = tr.N;
    order.forEach((k, n) => {
      const row = Math.floor(n / 2), col = n % 2;
      const back = 5 + row * 5 + col * 2;
      const i = (N - back) % N;
      const lat = (col ? 1 : -1) * tr.half * 0.4;
      const p = tr.at(i, lat, this.tmp);
      k.x = p.x; k.y = p.y; k.z = p.z;
      k.yaw = Math.atan2(tr.tx[i], tr.tz[i]);
      tr.project(k.x, k.z, i, k.proj);
      k.lastI = k.proj.i;
      k.lapsRaw = -1;
      k.total = -N + k.proj.s;
      k.lapMax = 0;
      k.ai.lat = lat;
    });
    this.rank();
  }

  rank() {
    this.order = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.total - a.total;
    });
    this.order.forEach((k, i) => (k.place = i + 1));
  }

  // ------------------------------------------------------------------------------------------------------------ langkah
  step(dt: number) {
    if (this.phase === 'count') {
      const before = Math.ceil(this.count - 1);
      this.count -= dt;
      const now = Math.ceil(this.count - 1);
      if (now !== before && now >= 1 && now <= 3) {
        this.ev.sfx('count');
        for (const k of this.karts) if (k.human) this.ev.buzz(k, 35);
      }
      for (const k of this.karts) {
        // gas ditahan saat hitung mundur: lacak kapan mulai ditahan untuk start turbo
        if (k.ctrl.gas && k.gasSince < 0) k.gasSince = this.count;
        if (!k.ctrl.gas) k.gasSince = -1;
        if (k.auto) k.gasSince = Math.random() < 0.3 ? 1.6 : -1;
      }
      if (this.count <= 1) {
        this.phase = 'race';
        this.ev.sfx('go');
        for (const k of this.karts) if (k.human) this.ev.buzz(k, 160);
        for (const k of this.karts) {
          // tekan gas sekitar "2" -> turbo saat start; terlalu awal = tidak dapat
          if (k.gasSince > 1 && k.gasSince < 2.3) {
            k.boost = 1.1;
            k.boostPow = 1;
            this.ev.sfx('boost', k);
            if (k.human) this.ev.msg(k, L('START TURBO!', 'TURBO START!'), 'good');
          }
          k.lapStart = 0;
        }
      }
      for (const k of this.karts) this.pose(k, dt);
      this.fx.update(dt);
      return;
    }
    this.t += dt;
    for (const k of this.karts) if (k.auto) this.aiDrive(k, dt);
    for (const k of this.karts) this.physics(k, dt);
    this.collide();
    this.updateShots(dt);
    this.updateOils(dt);
    this.rank();
    for (const k of this.karts) this.emit(k, dt);
    for (const k of this.karts) this.pose(k, dt);
    this.fx.update(dt);
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.end();
    }
  }

  private end() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    // yang belum finis: perkiraan waktu dari sisa jarak
    for (const k of this.order) {
      if (!k.finished) {
        k.finished = true;
        const left = (this.laps * this.track.N - k.total) * this.track.ds;
        k.finishTime = this.t + left / 26;
      }
    }
    this.rank();
  }

  /** Bantuan setir untuk pemain manusia: saat setir dilepas/halus, kart pelan-pelan diluruskan ke arah lintasan; saat
   *  mendekati dinding sambil menghadap ke dinding, diarahkan menjauh. Tidak melawan setir yang ditekan penuh. */
  private assist(k: Kart, dt: number) {
    const tr = this.track;
    const i = (k.proj.i + 5) % tr.N;
    let dy = Math.atan2(tr.tx[i], tr.tz[i]) - k.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    if (Math.abs(dy) > 1.2) return; // berbalik arah / berputar: jangan ikut campur
    const hand = Math.abs(k.steerS);
    let str = 0;
    if (k.drift === 0) str = 1.5 * Math.max(0, 1 - hand * 2.2);
    // dekat dinding: arah ke dinding (lat dan beda arah searah) -> luruskan lebih kuat
    const lim = tr.edge - 0.95;
    const lat = k.proj.lat;
    const near = Math.max(0, (Math.abs(lat) - (lim - 3.5)) / 3.5);
    if (near > 0) {
      // yaw naik = belok kiri; lateral positif = kanan (rx). Menghadap dinding kanan = dy > 0 berarti trek lebih ke kiri
      const towards = Math.sign(lat) === Math.sign(dy);
      if (towards) str = Math.max(str, near * (k.drift !== 0 ? 2.2 : 3.2));
    }
    if (str > 0) k.yaw += dy * Math.min(1, str * dt);
  }

  private physics(k: Kart, dt: number) {
    const tr = this.track;
    const c = k.ctrl;
    k.hitCool = Math.max(0, k.hitCool - dt);
    // manusia: kurva setir (input kecil = koreksi halus, input penuh tetap belok penuh), naik sedikit lebih lembut
    // supaya ketukan tombol singkat tidak langsung banting setir
    const sIn = k.auto ? c.steer : Math.sign(c.steer) * (0.4 * Math.abs(c.steer) + 0.6 * Math.abs(c.steer) ** 1.7);
    k.steerS += (sIn - k.steerS) * Math.min(1, dt * (k.auto ? 10 : 7));
    let maxV = MAXV * (k.auto ? this.rubber(k) : 1);
    if (k.offroad && k.boost <= 0) maxV *= k.auto ? 0.6 : 0.72;
    if (k.boost > 0) maxV *= 1.32 + (k.boostPow - 1) * 0.1;

    if (k.spin > 0) {
      k.spin -= dt;
      k.speed *= 1 - Math.min(1, 2.8 * dt);
      k.drift = 0;
    } else {
      if (k.boost > 0) k.speed = Math.min(maxV, k.speed + 70 * dt);
      else if (c.gas && !c.brake) k.speed += ACC * (1 - Math.max(0, k.speed) / (maxV * 1.25)) * dt;
      else if (c.brake) k.speed = k.speed > 0 ? k.speed - 42 * dt : Math.max(-9, k.speed - 14 * dt);
      else k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), 7 * dt);
      if (k.speed > maxV) k.speed = Math.max(maxV, k.speed - 22 * dt);
    }
    k.boost = Math.max(0, k.boost - dt);
    k.shield = Math.max(0, k.shield - dt);

    // drift: tekan = lompat kecil; mendarat sambil berbelok = mulai drift; lepas = mini-turbo sesuai tingkat
    const dPress = c.drift && !k.prevDrift;
    k.prevDrift = c.drift;
    if (k.spin <= 0) {
      if (dPress && k.grounded && k.speed > 6) {
        k.vy = 4.2;
        k.grounded = false;
        k.wantDrift = true;
      }
      if (c.drift && k.drift === 0 && k.grounded && Math.abs(k.steerS) > (k.auto ? 0.3 : 0.18) && k.speed > (k.auto ? 11 : 9) && (k.wantDrift || Math.abs(c.steer) > 0.4)) {
        k.drift = Math.sign(k.steerS);
        k.charge = 0;
        k.driftLv = 0;
      }
      if (!c.drift) {
        if (k.drift !== 0 && k.driftLv > 0) {
          k.boost = Math.max(k.boost, DRIFT_BOOST[k.driftLv - 1]);
          k.boostPow = 1 + (k.driftLv - 1) * 0.5;
          this.ev.sfx('boost', k);
          if (k.human) this.ev.buzz(k, 25 + k.driftLv * 15);
        }
        k.drift = 0;
        k.wantDrift = false;
      }
      if (k.drift !== 0 && (k.speed < 8 || k.offroad && k.boost <= 0 && k.speed < 14)) {
        k.drift = 0;
      }
    }

    // belok
    const sf = Math.min(1, Math.abs(k.speed) / 6) * Math.sign(k.speed || 1);
    let rate: number;
    if (k.spin > 0) rate = 0;
    else if (k.drift !== 0) {
      const into = k.steerS * k.drift;
      rate = k.drift * (1.2 + 0.75 * into);
      k.charge += dt * (0.85 + 0.6 * Math.max(0, into));
      const lv = k.charge > DRIFT_LV[2] ? 3 : k.charge > DRIFT_LV[1] ? 2 : k.charge > DRIFT_LV[0] ? 1 : 0;
      if (lv > k.driftLv) {
        k.driftLv = lv;
        if (k.human) this.ev.sfx('drift', k);
      }
    } else rate = k.steerS * 1.95 * (1 - (k.auto ? 0.32 : 0.22) * Math.min(1, Math.abs(k.speed) / 32));
    if (!k.grounded) rate *= 0.5;
    k.yaw -= rate * sf * dt;
    if (!k.auto && k.spin <= 0 && k.grounded && k.speed > 4) this.assist(k, dt);
    k.lean += ((k.spin > 0 ? 0 : -rate * Math.min(1, k.speed / 25) * 0.09) - k.lean) * Math.min(1, dt * 8);

    // kecepatan: menuju arah depan dengan cengkeraman (drift = lebih licin)
    const grip = !k.grounded ? 0.6 : k.drift !== 0 ? (k.auto ? 2.6 : 3.4) : k.spin > 0 ? 1.2 : k.offroad ? 5.5 : 9;
    const nfx = Math.sin(k.yaw), nfz = Math.cos(k.yaw);
    const g = Math.min(1, grip * dt);
    k.vx += (nfx * k.speed - k.vx) * g;
    k.vz += (nfz * k.speed - k.vz) * g;
    k.x += k.vx * dt;
    k.z += k.vz * dt;

    // vertikal
    tr.project(k.x, k.z, k.proj.i, k.proj);
    const gy = k.proj.y;
    k.vy -= G * dt;
    k.y += k.vy * dt;
    if (k.y <= gy) {
      if (!k.grounded) {
        if (k.airT > 0.35) {
          k.land = Math.min(1, k.airT * 1.2);
          this.ev.sfx('land', k);
          if (k.airT > 0.55 && k.spin <= 0) {
            // mendarat setelah lompatan tinggi = turbo kecil
            k.boost = Math.max(k.boost, 0.6);
            k.boostPow = 1;
            if (k.human) this.ev.msg(k, L('TURBO LOMPAT!', 'JUMP BOOST!'), 'good');
          }
        }
        if (k.wantDrift && Math.abs(k.steerS) > 0.25 && k.ctrl.drift && k.speed > 10 && k.spin <= 0) {
          k.drift = Math.sign(k.steerS);
          k.charge = 0;
          k.driftLv = 0;
        }
      }
      // ikuti kemiringan jalan: kecepatan vertikal = laju naik/turun tanah. Di bibir lompatan tanah turun lebih cepat
      // dari lintasan balistik, jadi kart melayang dengan sendirinya.
      const slope = (gy - (k.y - k.vy * dt)) / dt;
      k.y = gy;
      k.vy = Math.max(-20, Math.min(slope, 14));
      k.grounded = true;
      k.airT = 0;
    } else {
      k.grounded = k.y - gy < 0.05;
      if (!k.grounded) k.airT += dt;
    }
    k.land = Math.max(0, k.land - dt * 4);

    // dinding pembatas
    const lim = tr.edge - 0.95;
    const lat = k.proj.lat;
    const i = k.proj.i;
    if (Math.abs(lat) > lim) {
      const sgn = Math.sign(lat);
      const over = Math.abs(lat) - lim;
      const rx = tr.rx(i) * sgn, rz = tr.rz(i) * sgn;
      k.x -= rx * over;
      k.z -= rz * over;
      const vn = k.vx * rx + k.vz * rz;
      if (vn > 0) {
        // manusia: dinding lebih "memaafkan" (pantulan lembut, sedikit kehilangan kecepatan)
        const bounce = k.auto ? 1.35 : 1.12;
        k.vx -= rx * vn * bounce;
        k.vz -= rz * vn * bounce;
        if (vn > 5) {
          k.speed *= k.auto ? 0.75 : 0.88;
          this.fx.sparks(k.x + rx * 0.9, k.y, k.z + rz * 0.9, -rx, -rz);
          if (k.hitCool <= 0) {
            this.ev.sfx('wall', k);
            this.ev.shake(k, Math.min(1, vn / 20));
            if (k.human) this.ev.buzz(k, 40);
            k.hitCool = 0.3;
          }
        } else k.speed *= 1 - 0.8 * dt;
      }
      // putar arah kart sejajar dinding
      const tyaw = Math.atan2(tr.tx[i], tr.tz[i]);
      let dy = tyaw - k.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      if (Math.abs(dy) < Math.PI / 2) k.yaw += dy * Math.min(1, dt * (k.auto ? 3 : 5));
      if (k.auto || Math.abs(dy) > 0.5) k.drift = 0;
    }
    k.offroad = Math.abs(k.proj.lat) > tr.half + 1.3;

    // progres & putaran
    const N = tr.N;
    const di = k.proj.i - k.lastI;
    if (di < -N / 2) k.lapsRaw++;
    else if (di > N / 2) k.lapsRaw--;
    k.lastI = k.proj.i;
    k.total = k.lapsRaw * N + k.proj.s;
    const lapsDone = Math.floor(k.total / N);
    if (lapsDone > k.lapMax && !k.finished) {
      k.lapMax = lapsDone;
      const lt = this.t - k.lapStart;
      k.lapTimes.push(lt);
      k.bestLap = Math.min(k.bestLap, lt);
      k.lapStart = this.t;
      if (lapsDone >= this.laps) {
        k.finished = true;
        k.finishTime = this.t;
        if (k.human) {
          k.auto = true;
          this.ev.sfx('finish', k);
          this.ev.buzz(k, [80, 60, 80, 60, 160]);
          if (this.endTimer < 0) this.endTimer = 30;
        }
        this.ev.finish(k);
        // pembalap pertama finis: sisanya punya 45 detik (balapan tidak menggantung bila ada pemain yang diam)
        if (this.endTimer < 0) this.endTimer = 45;
        if (this.karts.every((q) => !q.human || q.finished)) this.endTimer = Math.min(this.endTimer < 0 ? 3 : this.endTimer, 3);
      } else if (k.human) {
        if (lapsDone === this.laps - 1) {
          this.ev.msg(k, L('PUTARAN TERAKHIR!', 'FINAL LAP!'), 'final');
          this.ev.sfx('final', k);
          this.ev.buzz(k, [60, 50, 60, 50, 60]);
        } else {
          this.ev.msg(k, `${L('PUTARAN', 'LAP')} ${lapsDone + 1}/${this.laps}`, 'lap');
          this.ev.sfx('lap', k);
          this.ev.buzz(k, [50, 50, 50]);
        }
      }
    }

    // arah salah
    const along = k.vx * tr.tx[i] + k.vz * tr.tz[i];
    k.wrong = along < -3 ? k.wrong + dt : 0;

    // pad turbo
    if (k.grounded) {
      for (const p of tr.pads) {
        const d = (i - p.i0 + N) % N;
        if (d < p.n && lat > p.a - 0.6 && lat < p.b + 0.6) {
          if (k.boost < 0.3) this.ev.sfx('boost', k);
          k.boost = Math.max(k.boost, 1.0);
          k.boostPow = 1.2;
        }
      }
    }

    // kotak item
    for (const b of tr.boxes) {
      if (b.wait > 0) continue;
      if ((b.x - k.x) ** 2 + (b.z - k.z) ** 2 < 2.4 * 2.4 && Math.abs(b.y - 1.25 - k.y) < 2.5) {
        b.wait = 2.4;
        this.fx.pickup(b.x, b.y, b.z);
        if (!k.item && k.roulette <= 0) {
          k.roulette = 1.3;
          if (k.human) {
            this.ev.sfx('item', k);
            this.ev.buzz(k, 30);
          }
        }
      }
    }
    if (k.roulette > 0) {
      k.roulette -= dt;
      if (k.roulette <= 0) {
        k.item = this.pickItem(k);
        k.uses = k.item === 'nitro3' ? 3 : 1;
        k.ai.itemWait = 0.5 + Math.random() * 2.5;
        this.ev.item(k);
      }
    }
    const iPress = k.ctrl.item && !k.prevItem;
    k.prevItem = k.ctrl.item;
    if (iPress && k.item && k.roulette <= 0 && k.spin <= 0) this.useItem(k);

    // pengaman: keluar dunia
    if (!Number.isFinite(k.x + k.z + k.y) || k.y < gy - 30) {
      const p = tr.at(k.proj.i, 0, this.tmp);
      k.x = p.x; k.y = p.y + 1; k.z = p.z;
      k.vx = k.vy = k.vz = k.speed = 0;
    }
  }

  /** Penyeimbang AI: bot yang jauh di depan pemain manusia terdepan sedikit melambat, yang tertinggal sedikit lebih cepat. */
  private rubber(k: Kart) {
    let best = -Infinity;
    for (const q of this.karts) if (q.human && !q.finished) best = Math.max(best, q.total);
    let m = k.ai.skill;
    if (best > -Infinity && !k.human) {
      const gap = (k.total - best) * this.track.ds;
      m *= gap > 0 ? Math.max(0.9, 1 - gap / 1500) : Math.min(1.06, 1 - gap / 2500);
    }
    if (k.human) m = 0.97; // autopilot setelah finis / pad terputus
    return m;
  }

  private pickItem(k: Kart): ItemId {
    const n = this.karts.length;
    const p = n > 1 ? (k.place - 1) / (n - 1) : 0;
    const w: [ItemId, number][] = [
      ['nitro', 2 + 1.5 * p],
      ['nitro3', 0.1 + 3 * p * p],
      ['roket', p < 0.01 ? 0.2 : 0.8 + 2.4 * p],
      ['bom', 0.8 + 1.2 * p],
      ['oli', 3 - 2.2 * p],
      ['perisai', 1.6 - 0.6 * p],
    ];
    let sum = 0;
    for (const [, x] of w) sum += x;
    let r = Math.random() * sum;
    for (const [id, x] of w) if ((r -= x) <= 0) return id;
    return 'nitro';
  }

  private useItem(k: Kart) {
    const it = k.item!;
    const tr = this.track;
    if (it === 'nitro' || it === 'nitro3') {
      k.boost = Math.max(k.boost, 1.5);
      k.boostPow = 1.4;
      this.ev.sfx('boost', k);
      if (k.human) this.ev.buzz(k, 60);
    } else if (it === 'perisai') {
      k.shield = 10;
      this.ev.sfx('shield', k);
    } else if (it === 'oli') {
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      const x = k.x - fx * 2.8, z = k.z - fz * 2.8;
      const pr = tr.project(x, z, k.proj.i, { i: 0, lat: 0, y: 0, s: 0 });
      const m = oilMesh();
      m.position.set(x, pr.y + 0.06, z);
      m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      this.oils.push({ x, y: pr.y, z, owner: k, t: 0, mesh: m });
      if (this.oils.length > 14) this.removeOil(this.oils[0]);
      this.ev.sfx('pop', k);
    } else {
      const ahead = this.order[k.place - 2] ?? null;
      const mesh = it === 'roket' ? rocketMesh() : bombMesh();
      this.scene.add(mesh);
      this.shots.push({ kind: it, owner: k, s: k.total + 2.2 / tr.ds + 1, lat: k.proj.lat, y: k.y + 0.7, vy: it === 'bom' ? 5 : 0, t: 0, target: it === 'roket' && ahead && !ahead.finished ? ahead : null, mesh });
      this.ev.sfx('launch', k);
    }
    k.uses--;
    if (k.uses <= 0) k.item = null;
    k.ai.itemWait = 0.6 + Math.random() * 1.5;
  }

  hit(k: Kart, by: Kart | null, kind: 'roket' | 'bom' | 'oli') {
    if (k.spin > 0) return;
    if (k.shield > 0) {
      k.shield = 0;
      this.ev.sfx('pop', k);
      return;
    }
    k.spin = kind === 'oli' ? 0.9 : 1.25;
    k.speed *= kind === 'oli' ? 0.45 : 0.2;
    k.drift = 0;
    k.boost = 0;
    if (kind !== 'oli') {
      k.vy = 7;
      k.grounded = false;
    }
    this.fx.stars(k.x, k.y, k.z);
    this.ev.sfx('hit', k);
    this.ev.shake(k, 0.8);
    if (k.human) {
      this.ev.buzz(k, 200);
      this.ev.msg(k, kind === 'oli' ? L('KEPLESET OLI!', 'OIL SLICK!') : L('KENA!', 'HIT!'), 'bad');
    }
    if (by && by !== k && by.human) this.ev.msg(by, `${L('KENA', 'HIT')} ${k.spec.name.toUpperCase()}!`, 'good');
  }

  private posAt(s: number, lat: number, out: THREE.Vector3) {
    const tr = this.track, N = tr.N;
    const fl = Math.floor(s);
    const f = s - fl;
    const i = ((fl % N) + N) % N, j = (i + 1) % N;
    const x = tr.px[i] + (tr.px[j] - tr.px[i]) * f, z = tr.pz[i] + (tr.pz[j] - tr.pz[i]) * f, y = tr.py[i] + (tr.py[j] - tr.py[i]) * f;
    return out.set(x + tr.rx(i) * lat, y, z + tr.rz(i) * lat);
  }

  private updateShots(dt: number) {
    const tr = this.track;
    for (const s of [...this.shots]) {
      s.t += dt;
      const sp = s.kind === 'roket' ? 50 : 36;
      s.s += (sp * dt) / tr.ds;
      if (s.kind === 'roket' && s.target) {
        const gap = (s.target.total - s.s) * tr.ds;
        if (gap < 70 && gap > -5) s.lat += Math.max(-9 * dt, Math.min(9 * dt, s.target.proj.lat - s.lat));
        if (s.target.finished) s.target = null;
      } else if (s.kind === 'roket') s.lat *= 1 - dt;
      s.lat = Math.max(-tr.edge + 1, Math.min(tr.edge - 1, s.lat));
      const p = this.posAt(s.s, s.lat, this.tmp);
      if (s.kind === 'bom') {
        s.vy -= G * dt;
        s.y += s.vy * dt;
        if (s.y < p.y + 0.6) { s.y = p.y + 0.6; s.vy = Math.abs(s.vy) * 0.4; }
      } else s.y += (p.y + 0.75 - s.y) * Math.min(1, dt * 10);
      s.mesh.position.set(p.x, s.y, p.z);
      const i = ((Math.floor(s.s) % tr.N) + tr.N) % tr.N;
      s.mesh.rotation.y = Math.atan2(tr.tx[i], tr.tz[i]);
      if (s.kind === 'bom') s.mesh.rotation.x += dt * 12;
      // jejak
      if (s.kind === 'roket') this.fx.add.emit(p.x - tr.tx[i] * 1.1, s.y, p.z - tr.tz[i] * 1.1, 0, 0.5, 0, 0.35, 0.9, 0.2, COL.flame, 0, 0);
      if (s.kind === 'roket') this.fx.norm.emit(p.x - tr.tx[i] * 1.4, s.y, p.z - tr.tz[i] * 1.4, 0, 0.8, 0, 0.8, 0.6, 2.2, COL.smoke, -0.5, 0.5);
      else if (Math.random() < 0.5) this.fx.add.emit(p.x, s.y + 0.9, p.z, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, 0.25, 0.35, 0.05, COL.star, 4, 0);

      let boom = s.t > (s.kind === 'roket' ? 7 : 2.4);
      for (const k of this.karts) {
        if (k === s.owner && s.t < 0.6) continue;
        const dx = k.x - p.x, dz = k.z - p.z;
        if (dx * dx + dz * dz < (s.kind === 'roket' ? 2.2 : 2.6) ** 2 && Math.abs(k.y - s.y) < 2.5) {
          boom = true;
          if (s.kind === 'roket') this.hit(k, s.owner, 'roket');
          break;
        }
      }
      if (boom) {
        this.fx.explosion(p.x, s.y - 0.5, p.z);
        this.ev.sfx('boom');
        if (s.kind === 'bom') {
          for (const k of this.karts) {
            const d2 = (k.x - p.x) ** 2 + (k.z - p.z) ** 2;
            if (d2 < 7.5 * 7.5) this.hit(k, s.owner, 'bom');
            if (k.human && d2 < 30 * 30) this.ev.shake(k, 0.6 * (1 - Math.sqrt(d2) / 30));
          }
        }
        this.scene.remove(s.mesh);
        this.shots.splice(this.shots.indexOf(s), 1);
      }
    }
  }

  private removeOil(o: Oil) {
    this.scene.remove(o.mesh);
    this.oils.splice(this.oils.indexOf(o), 1);
  }

  private updateOils(dt: number) {
    for (const o of [...this.oils]) {
      o.t += dt;
      if (o.t > 30) {
        this.removeOil(o);
        continue;
      }
      for (const k of this.karts) {
        if (k === o.owner && o.t < 1.2) continue;
        if (!k.grounded) continue;
        if ((k.x - o.x) ** 2 + (k.z - o.z) ** 2 < 1.9 * 1.9) {
          this.hit(k, o.owner, 'oli');
          this.removeOil(o);
          break;
        }
      }
    }
  }

  private collide() {
    const ks = this.karts;
    for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) {
      const A = ks[a], B = ks[b];
      const dx = B.x - A.x, dz = B.z - A.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 2.1 * 2.1 || d2 < 1e-6 || Math.abs(A.y - B.y) > 1.6) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      const push = (2.1 - d) / 2;
      A.x -= nx * push; A.z -= nz * push;
      B.x += nx * push; B.z += nz * push;
      const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rv < 0) {
        const j = -rv * 0.65;
        A.vx -= nx * j; A.vz -= nz * j;
        B.vx += nx * j; B.vz += nz * j;
        if (-rv > 4) {
          A.speed *= 0.93;
          B.speed *= 0.93;
          if (A.hitCool <= 0 || B.hitCool <= 0) {
            this.ev.sfx('wall', A.human ? A : B);
            A.hitCool = B.hitCool = 0.3;
            if (A.human) this.ev.buzz(A, 30);
            if (B.human) this.ev.buzz(B, 30);
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------------------------------------------- AI
  private aiDrive(k: Kart, dt: number) {
    const tr = this.track, N = tr.N, ai = k.ai, c = k.ctrl;
    const i = k.proj.i;
    const look = Math.round(9 + Math.max(0, k.speed) * 0.33);
    // kelengkungan di depan: garis balap = sisi dalam tikungan
    let kc = 0;
    for (let q = 6; q < 30; q += 3) kc += tr.curv[(i + q) % N];
    kc /= 8;
    let want = Math.max(-1, Math.min(1, kc * 30)) * tr.half * 0.55 + ai.bias * (1 - Math.min(1, Math.abs(kc) * 40));
    // hindari oli di depan
    for (const o of this.oils) {
      const pr = tr.project(o.x, o.z, i + 10, { i: 0, lat: 0, y: 0, s: 0 });
      const ahead = (pr.i - i + N) % N;
      if (ahead > 2 && ahead < 22 && Math.abs(pr.lat - ai.lat) < 3.2) want = pr.lat + (pr.lat > 0 ? -4 : 4);
    }
    // ambil kotak item bila tidak punya item
    if (!k.item && k.roulette <= 0) {
      for (const b of tr.boxes) {
        if (b.wait > 0) continue;
        const pr = tr.project(b.x, b.z, i + 10, { i: 0, lat: 0, y: 0, s: 0 });
        const ahead = (pr.i - i + N) % N;
        if (ahead > 3 && ahead < 25) { want = pr.lat; break; }
      }
    }
    want = Math.max(-tr.half + 1.5, Math.min(tr.half - 1.5, want));
    ai.lat += (want - ai.lat) * Math.min(1, dt * 1.8);
    const j = (i + look) % N;
    const tx = tr.px[j] + tr.rx(j) * ai.lat, tz = tr.pz[j] + tr.rz(j) * ai.lat;
    const dx = tx - k.x, dz = tz - k.z;
    const dl = Math.hypot(dx, dz) || 1;
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    // + = target di kanan
    const right = (dx * -fz + dz * fx) / dl;
    const fwd = (dx * fx + dz * fz) / dl;
    let steer = Math.max(-1, Math.min(1, (fwd < 0 ? Math.sign(right || 1) : right * 2.6)));

    // drift di tikungan panjang
    const sharp = Math.abs(kc);
    if (ai.driftT > 0) {
      ai.driftT -= dt;
      c.drift = ai.driftT > 0 && sharp > 0.006;
      if (k.drift !== 0) steer = Math.max(-1, Math.min(1, steer + k.drift * 0.25));
    } else {
      c.drift = false;
      if (sharp > 0.014 && k.speed > 20 && k.drift === 0 && Math.random() < dt * 3 * ai.skill) ai.driftT = 0.8 + Math.random() * 1.8 * ai.skill;
    }
    // macet (menempel dinding): mundur sebentar
    if (k.speed < 2 && this.phase === 'race' && k.spin <= 0) ai.stuck += dt;
    else ai.stuck = 0;
    if (ai.stuck > 1.5) { ai.rev = 0.9; ai.stuck = 0; }
    if (ai.rev > 0) {
      ai.rev -= dt;
      c.gas = false;
      c.brake = true;
      c.steer = -steer;
      c.drift = false;
    } else {
      c.gas = true;
      c.brake = false;
      c.steer = steer;
    }
    // arah salah: balik
    if (k.wrong > 1) { c.steer = 1; }

    // item
    c.item = false;
    if (k.item && k.roulette <= 0) {
      ai.itemWait -= dt;
      if (ai.itemWait <= 0) {
        const it = k.item;
        let use = false;
        if (it === 'nitro' || it === 'nitro3') use = sharp < 0.008;
        else if (it === 'perisai') use = true;
        else if (it === 'roket') use = k.place > 1;
        else if (it === 'oli') use = this.karts.some((q) => q !== k && k.total - q.total > 2 && k.total - q.total < 18);
        else if (it === 'bom') use = this.karts.some((q) => q !== k && q.total - k.total > 6 && q.total - k.total < 22);
        if (ai.itemWait < -8) use = true;
        c.item = use;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------- visual
  private emit(k: Kart, dt: number) {
    const fx = this.fx;
    const sx = Math.sin(k.yaw), sz = Math.cos(k.yaw);
    const rx = -sz, rz = sx;
    if (k.drift !== 0 && k.grounded) {
      const col = k.driftLv === 3 ? COL.spark3 : k.driftLv === 2 ? COL.spark2 : k.driftLv === 1 ? COL.spark1 : null;
      for (const side of [-1, 1]) {
        const wx = k.x - sx * 0.85 + rx * side * 0.9, wz = k.z - sz * 0.85 + rz * side * 0.9;
        if (col) for (let n = 0; n < 2; n++) fx.add.emit(wx, k.y + 0.1, wz, -sx * 4 + rx * side * (2 + Math.random() * 4), 2 + Math.random() * 3, -sz * 4 + rz * side * (2 + Math.random() * 4), 0.25 + Math.random() * 0.2, 0.35, 0.05, col, 18, 1);
        if (Math.random() < 0.5) fx.norm.emit(wx, k.y + 0.2, wz, -sx * 2, 0.6, -sz * 2, 0.7, 0.7, 2, COL.smoke, -0.4, 1);
      }
    }
    if (k.boost > 0) {
      for (const e of k.view.exhaust) {
        fx.add.emit(e.x, e.y, e.z, -sx * 8 + (Math.random() - 0.5), 0.5 + Math.random(), -sz * 8 + (Math.random() - 0.5), 0.18, 0.7, 0.15, Math.random() < 0.5 ? COL.flameHot : COL.flame, 0, 2);
      }
    } else if (k.speed > 2 && Math.random() < 0.25) {
      const e = k.view.exhaust[(Math.random() * 2) | 0];
      fx.norm.emit(e.x, e.y, e.z, -sx * 2, 0.8, -sz * 2, 0.6, 0.25, 0.8, COL.smoke, -0.3, 1);
    }
    if (k.offroad && k.grounded && k.speed > 6 && Math.random() < 0.8) {
      const th = this.track.def.theme;
      const col = th === 'pantai' ? COL.dustSand : th === 'hutan' ? COL.dustGrass : COL.dustCity;
      fx.norm.emit(k.x - sx * 1.1 + (Math.random() - 0.5) * 1.6, k.y + 0.3, k.z - sz * 1.1 + (Math.random() - 0.5) * 1.6, -sx * 3 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, -sz * 3 + (Math.random() - 0.5) * 3, 0.7, 0.8, 2.4, col, 3, 1.5);
    }
    void dt;
  }

  private pose(k: Kart, dt: number) {
    k.view.pose(
      {
        x: k.x, y: k.y, z: k.z, yaw: k.yaw, speed: k.speed, steer: k.steerS, drift: k.drift, spin: k.spin,
        air: !k.grounded, land: k.land, boost: k.boost, shield: k.shield, lean: k.lean,
      },
      k.proj.y,
      dt,
      this.t + this.count,
    );
  }

  dispose() {
    for (const s of this.shots) this.scene.remove(s.mesh);
    for (const o of this.oils) this.scene.remove(o.mesh);
    for (const k of this.karts) this.scene.remove(k.view.root);
    this.shots = [];
    this.oils = [];
    this.fx.clear();
  }
}
