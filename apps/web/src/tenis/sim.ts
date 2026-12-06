// Simulasi Center Court Tennis tanpa grafis: fisika bola (gravitasi, hambatan udara, efek topspin/slice, pantulan
// berbeda per jenis lapangan, net), aturan tenis (servis dua kesempatan, let, out, dua kali pantul, skor 15-30-40,
// deuce/advantage, game, set, tiebreak), pergerakan otomatis pemain ke titik pukul, dan AI.
//
// Koordinat: x = lebar lapangan, z = panjang (net di z = 0), y = tinggi, meter. Tim 0 di sisi dekat kamera (z > 0)
// menghadap -z; tim 1 di sisi jauh (z < 0) menghadap +z. Pukulan manusia: arah ditentukan waktu ayunan (cepat = silang,
// telat = lurus/ke sisi pukulan), kekuatan dari kerasnya ayunan; pemain berlari sendiri ke bola.

export const HL = 11.885; // setengah panjang (garis belakang)
export const SL = 6.4; // garis servis dari net
export const SW = 4.115; // setengah lebar tunggal
export const DW = 5.485; // setengah lebar ganda
export const NET_C = 0.914;
export const NET_P = 1.07;
export const POST = DW + 0.914;
export const BR = 0.034;
const G = 9.81;
const DRAG = 0.0115;
const MAG = 0.0042;
const DT = 1 / 120;

export interface Surface {
  id: string;
  /** pantulan vertikal */
  rest: number;
  /** sisa kecepatan horizontal setelah pantul */
  keep: number;
}
export const SURFACES: Record<string, Surface> = {
  hard: { id: 'hard', rest: 0.74, keep: 0.8 },
  grass: { id: 'grass', rest: 0.63, keep: 0.87 },
  clay: { id: 'clay', rest: 0.79, keep: 0.7 },
  night: { id: 'night', rest: 0.74, keep: 0.8 },
};

export const ACT = { ready: 0, fore: 1, back: 2, toss: 3, serve: 4, smash: 5, cheer: 6, sad: 7 } as const;
/** detik dari awal animasi pukulan ke saat raket kena bola */
export const TC = { swing: 0.2, serve: 0.26 };

export function netH(x: number) {
  const k = Math.min(1, Math.abs(x) / POST);
  return NET_C + (NET_P - NET_C) * k * k;
}

export class Ball {
  x = 0;
  y = 1;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  spin = 0;
  /** menggelinding di tanah (tidak memantul lagi) */
  roll = false;
  copy(o: Ball) {
    this.x = o.x; this.y = o.y; this.z = o.z;
    this.vx = o.vx; this.vy = o.vy; this.vz = o.vz;
    this.spin = o.spin;
    this.roll = o.roll;
    return this;
  }
  speed() {
    return Math.hypot(this.vx, this.vy, this.vz);
  }
}

/** Satu langkah fisika. Mengembalikan 'bounce' (memantul di tanah), 'net' (kena net) atau null. */
export function integrate(b: Ball, dt: number, s: Surface, fence = true): 'bounce' | 'net' | null {
  const v = Math.hypot(b.vx, b.vy, b.vz);
  const vh2 = b.vx * b.vx + b.vz * b.vz;
  b.vx += -DRAG * v * b.vx * dt;
  b.vz += -DRAG * v * b.vz * dt;
  b.vy += (-G - DRAG * v * b.vy - b.spin * MAG * vh2) * dt;
  const pz = b.z;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  let ev: 'bounce' | 'net' | null = null;
  if (pz !== 0 && Math.sign(pz) !== Math.sign(b.z) && b.vz !== 0) {
    const k = pz / (pz - b.z);
    const yx = b.y - b.vy * dt * (1 - k), xx = b.x - b.vx * dt * (1 - k);
    if (Math.abs(xx) < POST && yx < netH(xx) + BR && yx > -0.2) {
      b.z = Math.sign(pz) * (BR + 0.02);
      b.vz = -b.vz * 0.1;
      b.vx *= 0.35;
      b.vy = Math.min(b.vy, 0.5) * 0.3;
      b.spin = 0;
      ev = 'net';
    }
  }
  if (b.roll) {
    b.y = BR;
    b.vy = 0;
    b.vx *= 1 - 1.6 * dt;
    b.vz *= 1 - 1.6 * dt;
  } else if (b.y < BR && b.vy < 0) {
    b.y = BR;
    if (b.vy > -0.7) {
      // pantulan terakhir yang sangat rendah: mulai menggelinding (tetap dihitung sebagai pantulan)
      b.vy = 0;
      b.roll = true;
      ev = 'bounce';
    } else {
      b.vy = -b.vy * s.rest * (b.spin < 0 ? 0.82 : 1);
      const k = s.keep * (b.spin > 0 ? 1 + 0.06 * b.spin : 1 + 0.16 * b.spin);
      b.vx *= k;
      b.vz *= k;
      b.spin *= 0.4;
      ev = 'bounce';
    }
  }
  if (fence) {
    // pagar/papan di sekeliling lapangan
    const fx = DW + 3.6, fz = HL + 6.3;
    if (Math.abs(b.x) > fx && b.vx * Math.sign(b.x) > 0) {
      b.x = Math.sign(b.x) * fx;
      b.vx *= -0.3;
    }
    if (Math.abs(b.z) > fz && b.vz * Math.sign(b.z) > 0) {
      b.z = Math.sign(b.z) * fz;
      b.vz *= -0.3;
    }
  }
  return ev;
}

/** Terbang 2D (jarak horizontal r, tinggi y) dengan fisika yang sama, untuk mencari sudut pukulan. */
function flight(y0: number, vh: number, vy: number, spin: number, rNet: number) {
  let r = 0, y = y0, vr = vh, v2 = vy, yNet = Infinity;
  for (let i = 0; i < 700; i++) {
    const v = Math.hypot(vr, v2);
    const ar = -DRAG * v * vr;
    const ay = -G - DRAG * v * v2 - spin * MAG * vr * vr;
    const pr = r;
    vr += ar * DT;
    v2 += ay * DT;
    r += vr * DT;
    y += v2 * DT;
    if (pr < rNet && r >= rNet) yNet = y;
    if (y <= BR && v2 < 0) return { d: r, yNet };
  }
  return { d: r, yNet };
}

/** Kecepatan awal agar bola dari p jatuh di (tx, tz) dengan kecepatan horizontal ~vh dan efek spin, melewati net. */
export function solveShot(px: number, py: number, pz: number, tx: number, tz: number, vh: number, spin: number) {
  const dx = tx - px, dz = tz - pz;
  const d = Math.max(0.5, Math.hypot(dx, dz));
  const ux = dx / d, uz = dz / d;
  const rNet = pz * uz < 0 ? -pz / uz : Infinity;
  const xNet = rNet < Infinity ? px + ux * rNet : 0;
  const need = netH(xNet) + BR + 0.09;
  let vy = 0;
  for (let k = 0; k < 12; k++) {
    let lo = -30, hi = 20;
    if (flight(py, vh, hi, spin, rNet).d < d) {
      vh *= 1.12;
      continue;
    }
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      if (flight(py, vh, mid, spin, rNet).d < d) lo = mid;
      else hi = mid;
    }
    vy = (lo + hi) / 2;
    if (rNet === Infinity || flight(py, vh, vy, spin, rNet).yNet >= need) break;
    vh *= 0.92;
  }
  return { vx: ux * vh, vy, vz: uz * vh };
}

export interface Plan {
  /** waktu simulasi saat raket kena bola */
  t: number;
  x: number;
  y: number;
  z: number;
  /** +1 forehand, -1 backhand */
  side: 1 | -1;
  volley: boolean;
  /** titik berdiri pemain */
  sx: number;
  sz: number;
  /** 0..1: seberapa terpaksa pemain berlari (makin tinggi makin sulit) */
  stretch: number;
}

export interface Swing {
  t: number;
  pow: number;
  /** 0 drive (topspin), 1 slice, 2 lob */
  kind: number;
  /** arah bidik -1..1 (kiri..kanan menurut pemain), NaN = dari waktu ayunan */
  aim: number;
}

export class Player {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  face = 0;
  run = 0;
  spd = 0;
  act: number = ACT.ready;
  actT = 9;
  /** 'back' = baseline, 'front' = dekat net (ganda) */
  role: 'back' | 'front' = 'back';
  tx = 0;
  tz = 0;
  pilot: Pilot | null = null;
  /** ayunan manusia yang menunggu bola (dipicu terlalu cepat sedikit) */
  pend: Swing | null = null;
  animAt = -1;
  constructor(public team: 0 | 1, public slot: 0 | 1, public name: string, public skill: number, public seed: number) {}
  get s() {
    return this.team === 0 ? 1 : -1;
  }
  /** sumbu "kanan" pemain dalam x dunia */
  get rx() {
    return this.team === 0 ? 1 : -1;
  }
}

export interface Pilot {
  key: string;
  name: string;
  color: string;
  team: 0 | 1;
  men: Player[];
  /** statistik */
  hits: number;
  winners: number;
  aces: number;
}

export interface TeamSt {
  aces: number;
  dfaults: number;
  winners: number;
  errors: number;
  fastest: number;
  pointsWon: number;
}

export interface SimEvents {
  hit(p: Player, kmh: number, kind: string, x: number, y: number, z: number): void;
  bounce(x: number, z: number, speed: number, inCourt: boolean): void;
  net(): void;
  /** panggilan wasit (teks Inggris, dibacakan) + label besar di layar */
  call(label: string, speech: string, team: 0 | 1 | -1): void;
  point(team: 0 | 1): void;
  game(team: 0 | 1, set: boolean): void;
  end(team: 0 | 1): void;
  buzz(pilot: Pilot, ms: number | number[]): void;
  serveReady(p: Player): void;
}

type Phase = 'serve' | 'toss' | 'rally' | 'dead' | 'end';

export interface MatchOpts {
  doubles: boolean;
  /** 0 = 1 game, 1 = best of 3 game, 2 = 1 set (tiebreak 6-6) */
  format: number;
  surface: Surface;
  skills: [number, number];
  demo: boolean;
}

const WORDS = ['love', 'fifteen', 'thirty', 'forty'];

export class Match {
  t = 0;
  phase: Phase = 'serve';
  phaseT = 0;
  ball = new Ball();
  men: Player[] = [];
  pilots: Pilot[] = [];
  pts: [number, number] = [0, 0];
  games: [number, number] = [0, 0];
  tb = false;
  gameNo = 0;
  /** poin yang sudah dimainkan di game ini (untuk sisi servis) */
  inGame = 0;
  serveNo = 1;
  server!: Player;
  receiver!: Player;
  lastTeam: 0 | 1 = 0;
  bounces = 0;
  crossed = false;
  isServe = false;
  netTouch = false;
  touched = false;
  plan: Plan | null = null;
  hitter: Player | null = null;
  rally = 0;
  longest = 0;
  winner: 0 | 1 | -1 = -1;
  lastSpeed = 0;
  st: [TeamSt, TeamSt] = [this.emptySt(), this.emptySt()];
  firstServe: 0 | 1;
  private aiServeAt = 0;
  private autoServe = false;
  private replanAt = -1;

  constructor(public o: MatchOpts, names: [string[], string[]], private ev: SimEvents) {
    const n = o.doubles ? 2 : 1;
    let seed = 1;
    for (const t of [0, 1] as const) for (let i = 0; i < n; i++) this.men.push(new Player(t, i as 0 | 1, names[t][i] || 'CPU', o.skills[t], seed++ * 3 + t));
    this.firstServe = Math.random() < 0.5 ? 0 : 1;
    this.setupPoint();
  }

  private emptySt(): TeamSt {
    return { aces: 0, dfaults: 0, winners: 0, errors: 0, fastest: 0, pointsWon: 0 };
  }

  team(t: 0 | 1) {
    return this.men.filter((m) => m.team === t);
  }

  addPilot(key: string, name: string, color: string, team: 0 | 1): Pilot {
    const pl: Pilot = { key, name, color, team, men: [], hits: 0, winners: 0, aces: 0 };
    this.pilots.push(pl);
    this.assignPilots();
    return pl;
  }
  removePilot(pl: Pilot) {
    this.pilots = this.pilots.filter((p) => p !== pl);
    for (const m of pl.men) m.pilot = null;
    this.assignPilots();
  }
  /** 1 manusia di tim ganda = kendalikan keduanya (pemukul otomatis); 2 manusia = masing-masing satu. */
  private assignPilots() {
    for (const m of this.men) m.pilot = null;
    for (const t of [0, 1] as const) {
      const ps = this.pilots.filter((p) => p.team === t);
      const ms = this.team(t);
      for (const p of ps) p.men = [];
      if (!ps.length) continue;
      ms.forEach((m, i) => {
        const p = ps[i % ps.length];
        m.pilot = p;
        m.name = ps.length === 1 && ms.length > 1 ? (i === 0 ? p.name : `${p.name} (2)`) : p.name;
        p.men.push(m);
      });
    }
  }

  // ------------------------------------------------------------------------------------------------------ skor
  get tiebreak() {
    return this.tb;
  }
  /** label poin per tim untuk papan skor */
  pointLabel(t: 0 | 1): string {
    const a = this.pts[t], b = this.pts[1 - t];
    if (this.tb) return String(a);
    if (a >= 3 && b >= 3) return a === b ? '40' : a > b ? 'AD' : '40';
    return ['0', '15', '30', '40'][Math.min(3, a)];
  }
  private callScore(): [string, string] {
    const s = this.server.team, r = (1 - s) as 0 | 1;
    const a = this.pts[s], b = this.pts[r];
    if (this.tb) return [`${this.pts[0]}-${this.pts[1]}`, `${a} ${b}`];
    if (a >= 3 && b >= 3) {
      if (a === b) return ['DEUCE', 'Deuce'];
      return ['ADVANTAGE', a > b ? 'Advantage server' : 'Advantage receiver'];
    }
    if (a === b) return [`${['0', '15', '30'][a]} ALL`, `${WORDS[a]} all`];
    return [`${['0', '15', '30', '40'][a]}-${['0', '15', '30', '40'][b]}`, `${WORDS[a]} ${WORDS[b]}`];
  }
  private gamesNeeded() {
    return this.o.format === 0 ? 1 : this.o.format === 1 ? 2 : 6;
  }

  private pointTo(t: 0 | 1, label: string, speech: string) {
    this.phase = 'dead';
    this.phaseT = 0;
    this.plan = null;
    this.hitter = null;
    this.longest = Math.max(this.longest, this.rally);
    this.st[t].pointsWon++;
    this.ev.point(t);
    const o = (1 - t) as 0 | 1;
    let gameWon = false;
    if (this.tb) {
      this.pts[t]++;
      gameWon = this.pts[t] >= 7 && this.pts[t] - this.pts[o] >= 2;
    } else {
      this.pts[t]++;
      gameWon = this.pts[t] >= 4 && this.pts[t] - this.pts[o] >= 2;
    }
    this.inGame++;
    for (const p of this.pilots) this.ev.buzz(p, p.team === t ? [40, 50, 40] : 120);
    if (!gameWon) {
      const [, sp] = this.callScore();
      this.ev.call(label, `${speech}${speech ? '. ' : ''}${sp}`, t);
      return;
    }
    this.games[t]++;
    const need = this.gamesNeeded();
    const g = this.games;
    let matchWon = false;
    if (this.o.format < 2) matchWon = g[t] >= need;
    else matchWon = this.tb || (g[t] >= 6 && g[t] - g[o] >= 2);
    this.pts = [0, 0];
    this.inGame = 0;
    this.gameNo++;
    if (this.o.format === 2 && g[0] === 6 && g[1] === 6) this.tb = true;
    else if (!matchWon) this.tb = false;
    if (matchWon) {
      this.winner = t;
      this.ev.call(label || 'GAME', `${speech}${speech ? '. ' : ''}Game, set and match`, t);
      this.ev.game(t, true);
      return;
    }
    this.ev.call(label || 'GAME', `${speech}${speech ? '. ' : ''}Game. ${this.tb ? 'Tiebreak' : ''}`, t);
    this.ev.game(t, false);
  }

  // ------------------------------------------------------------------------------------------------- set servis
  private pickServer(): Player {
    let team: 0 | 1, k: number;
    if (this.tb) {
      const n = this.inGame;
      const tbFirst = (this.firstServe + this.gameNo) % 2;
      team = ((tbFirst + Math.floor((n + 1) / 2)) % 2) as 0 | 1;
      k = Math.floor((n + 1) / 4);
    } else {
      team = ((this.firstServe + this.gameNo) % 2) as 0 | 1;
      k = Math.floor(this.gameNo / 2);
    }
    const ms = this.team(team);
    return ms[k % ms.length];
  }

  setupPoint() {
    const sv = (this.server = this.pickServer());
    const deuce = this.inGame % 2 === 0;
    const rt = (1 - sv.team) as 0 | 1;
    const rms = this.team(rt);
    this.receiver = rms.length > 1 ? rms[deuce ? 0 : 1] : rms[0];
    // sisi kanan pemain = rx; servis dari kanan saat poin genap
    const sgn = deuce ? 1 : -1;
    const dbl = this.o.doubles;
    for (const m of this.men) {
      m.vx = m.vz = 0;
      m.act = ACT.ready;
      m.actT = 9;
      m.pend = null;
      m.animAt = -1;
    }
    sv.x = sv.rx * sgn * (dbl ? 2.1 : 0.8);
    sv.z = sv.s * (HL + 0.15);
    sv.role = 'back';
    const rc = this.receiver;
    // penerima berdiri diagonal dari server
    rc.x = rc.rx * sgn * (dbl ? 3.4 : 2.9);
    rc.z = rc.s * (HL + 0.6);
    rc.role = 'back';
    for (const m of this.men) {
      if (m === sv || m === rc) continue;
      if (m.team === sv.team) {
        m.x = -sv.x * 1.05;
        m.z = m.s * 3.4;
      } else {
        m.x = -rc.x * 0.85;
        m.z = m.s * 6.0;
      }
      m.role = 'front';
    }
    for (const m of this.men) {
      m.tx = m.x;
      m.tz = m.z;
      m.face = m.team === 0 ? Math.PI : 0;
    }
    const b = this.ball;
    b.x = sv.x + sv.rx * 0.25;
    b.z = sv.z - sv.s * 0.35;
    b.y = 1.0;
    b.vx = b.vy = b.vz = 0;
    b.spin = 0;
    b.roll = false;
    this.phase = 'serve';
    this.phaseT = 0;
    this.plan = null;
    this.hitter = null;
    this.rally = 0;
    this.bounces = 0;
    this.crossed = false;
    this.netTouch = false;
    this.touched = false;
    this.isServe = true;
    this.lastTeam = sv.team;
    this.aiServeAt = 1.1 + Math.random() * 0.6;
    this.autoServe = false;
    this.ev.serveReady(sv);
  }

  /** dipanggil host setelah jeda poin selesai */
  nextPoint() {
    if (this.winner >= 0) {
      this.phase = 'end';
      this.phaseT = 0;
      this.ev.end(this.winner as 0 | 1);
      return;
    }
    this.setupPoint();
  }

  // ------------------------------------------------------------------------------------------------------ input
  /** Ayunan dari manusia. t = waktu simulasi saat ayunan (sudah dikoreksi jeda jaringan). */
  swing(pl: Pilot, sw: Swing) {
    if (this.phase === 'serve' && this.server.pilot === pl) {
      this.toss();
      return;
    }
    if (this.phase === 'toss' && this.server.pilot === pl) {
      this.serveSwing(this.server, sw);
      return;
    }
    if (this.phase !== 'rally') {
      return;
    }
    const plan = this.plan, h = this.hitter;
    if (plan && h && h.pilot === pl) {
      if (sw.t < plan.t - 0.6) {
        this.whiff(h, sw);
        return;
      }
      if (sw.t > plan.t + 0.22) {
        this.whiff(h, sw);
        return;
      }
      h.pend = sw;
      if (h.animAt < 0) h.animAt = Math.max(this.t, plan.t - (plan.y > 2.15 ? TC.serve : TC.swing));
      return;
    }
    // tidak ada bola untuk pemain ini: ayun kosong
    const m = pl.men.reduce<Player | null>((a, q) => (!a || Math.abs(q.z) > Math.abs(a.z) ? q : a), null);
    if (m) this.whiff(m, sw);
  }
  private whiff(m: Player, _sw: Swing) {
    if (m.actT < 0.45 && m.act !== ACT.ready) return;
    const b = this.ball;
    m.act = (b.x - m.x) * m.rx >= -0.2 ? ACT.fore : ACT.back;
    m.actT = 0;
  }

  // ------------------------------------------------------------------------------------------------------ servis
  private toss() {
    const sv = this.server;
    this.phase = 'toss';
    this.phaseT = 0;
    const b = this.ball;
    b.x = sv.x + sv.rx * 0.22;
    b.z = sv.z - sv.s * 0.38;
    b.y = 1.55;
    b.vx = b.vz = 0;
    b.vy = 5.2;
    b.spin = 0;
    b.roll = false;
    sv.act = ACT.toss;
    sv.actT = 0;
  }

  private serveSwing(sv: Player, sw: Swing) {
    const b = this.ball;
    if (b.y < 2.0) {
      // terlalu cepat/terlambat: ayunan kosong, lempar ulang
      sv.act = ACT.serve;
      sv.actT = 0;
      return;
    }
    // kualitas: dekat puncak lemparan = sempurna
    const q = Math.max(0.25, 1 - Math.abs(b.vy) / 4.2);
    this.serveHit(sv, sw.pow, q, sw.aim);
  }

  private serveHit(sv: Player, pow: number, q: number, aim: number) {
    const b = this.ball;
    sv.act = ACT.serve;
    sv.actT = TC.serve;
    const deuce = this.inGame % 2 === 0;
    // kotak servis diagonal: sisi kiri pemain bila servis dari kanan
    const boxSide = deuce ? -1 : 1; // dalam bingkai server (kanan = +)
    let a = Number.isNaN(aim) ? (Math.random() * 2 - 1) * 0.8 : aim;
    // a: -1 = ke T (tengah), +1 = melebar
    const wide = (a + 1) / 2;
    const xr = boxSide * (0.35 + wide * (SW - 0.8));
    const second = this.serveNo === 2;
    const p = second ? Math.min(pow, 0.55) : pow;
    const vh = (19 + 27 * p * q) * (sv.pilot ? 1 : 0.92 + sv.skill * 0.08);
    const human = !!sv.pilot;
    const noise = (human ? 0.12 + 0.75 * p * p * (1 - q) : 0.15 + (1 - sv.skill) * 0.9) * (second ? 0.55 : 1);
    const tx = sv.rx * xr + gauss() * noise;
    const tz = -sv.s * (SL - 0.7 - Math.random() * 1.6) + gauss() * noise * 1.2;
    const v = solveShot(b.x, b.y, b.z, tx, tz, vh, 0.3);
    b.vx = v.vx;
    b.vy = v.vy;
    b.vz = v.vz;
    b.spin = 0.3;
    b.roll = false;
    this.afterHit(sv, 'serve');
    this.isServe = true;
    this.phase = 'rally';
  }

  // ------------------------------------------------------------------------------------------------------ pukul
  private afterHit(p: Player, kind: string) {
    const b = this.ball;
    this.lastTeam = p.team;
    this.bounces = 0;
    this.crossed = false;
    this.netTouch = false;
    this.touched = false;
    this.isServe = false;
    this.rally++;
    const kmh = Math.round(b.speed() * 3.6);
    this.lastSpeed = kmh;
    this.st[p.team].fastest = kind === 'serve' ? Math.max(this.st[p.team].fastest, kmh) : this.st[p.team].fastest;
    if (p.pilot) {
      p.pilot.hits++;
      this.ev.buzz(p.pilot, 28 + Math.round(Math.min(1, kmh / 160) * 30));
    }
    this.ev.hit(p, kmh, kind, b.x, b.y, b.z);
    this.plan = null;
    this.hitter = null;
    for (const m of this.men) m.pend = null;
    this.replanAt = this.t + 0.05;
  }

  private strike(p: Player, sw: Swing | null, err: number) {
    const b = this.ball;
    const plan = this.plan!;
    const s = p.s;
    const half = this.o.doubles ? DW : SW;
    const smash = !plan.volley ? false : b.y > 2.15;
    const human = !!p.pilot;
    let pow: number, kind: number, xr: number;
    if (sw) {
      pow = sw.pow;
      kind = sw.kind;
      const eN = Math.max(-1, Math.min(1, err / 0.22));
      xr = !Number.isNaN(sw.aim) && Math.abs(sw.aim) > 0.15 ? sw.aim : plan.side * eN;
      if (Math.abs(err) > 0.34) pow *= 0.6;
    } else {
      // AI
      pow = 0.5 + 0.3 * p.skill + Math.random() * 0.18;
      const opp = this.team((1 - p.team) as 0 | 1);
      const net = opp.some((o) => Math.abs(o.z) < 4.5);
      kind = net && Math.random() < 0.22 ? 2 : Math.random() < 0.18 ? 1 : 0;
      // bidik menjauh dari lawan
      let best = 0, bestS = -1;
      for (const c of [-1, -0.7, -0.35, 0, 0.35, 0.7, 1]) {
        const wx = p.rx * c * (half - 0.85);
        const sc = Math.min(...opp.map((o) => Math.abs(o.x - wx))) + Math.random() * 1.8;
        if (sc > bestS) {
          bestS = sc;
          best = c;
        }
      }
      xr = best;
    }
    if (smash) kind = 3;
    else if (plan.volley && kind === 0) kind = 4;
    let vh: number, spin: number, depth: number;
    switch (kind) {
      case 1: vh = 15 + 8 * pow; spin = -0.85; depth = HL - 2.6; break;
      case 2: vh = 8.6 + 3.2 * pow; spin = 0.35; depth = HL - 1.4; break;
      case 3: vh = 27 + 13 * pow; spin = 0.2; depth = 4.5 + Math.random() * 4.5; break;
      case 4: vh = 13 + 9 * pow; spin = 0.15; depth = 5.2 + pow * 3.6; break;
      default: vh = 17 + 16 * pow; spin = 1; depth = HL - 1.15 - (1 - pow) * 2.4;
    }
    let noise: number;
    if (human) {
      const eN = Math.min(1, Math.abs(err) / 0.22);
      noise = 0.22 + 0.85 * pow * pow * eN + (eN > 0.92 ? 0.55 : 0) + plan.stretch * 0.25;
    } else {
      // CPU: makin rendah level, makin cepat bola datang, dan makin jauh larinya, makin sering meleset
      noise = 0.66 * (0.2 + (1 - p.skill) * 1.1 + Math.min(1, b.speed() / 40) * (1.15 - p.skill) * 0.6 + plan.stretch * 0.5 + Math.min(10, this.rally) * 0.015) * (this.rally === 1 ? 1.25 : 1);
    }
    const tx = p.rx * xr * (half - 0.85) + gauss() * noise;
    const tz = -s * depth + gauss() * noise * 1.15;
    const v = solveShot(b.x, b.y, b.z, tx, tz, vh, spin);
    b.vx = v.vx;
    b.vy = v.vy;
    b.vz = v.vz;
    b.spin = spin;
    b.roll = false;
    // AI kadang salah pukul ke net
    if (!human && Math.random() < (1 - p.skill) * 0.07) b.vy *= 0.45;
    p.act = smash ? ACT.smash : plan.side > 0 ? ACT.fore : ACT.back;
    p.actT = smash ? TC.serve : TC.swing;
    this.afterHit(p, ['drive', 'slice', 'lob', 'smash', 'volley'][kind]);
  }

  // ------------------------------------------------------------------------------------------------- prediksi
  private predict() {
    const r = (1 - this.lastTeam) as 0 | 1;
    const rs = r === 0 ? 1 : -1;
    const sim = new Ball().copy(this.ball);
    let bounced = this.bounces, crossed = this.crossed;
    type Cand = { t: number; x: number; y: number; z: number; volley: boolean };
    const cands: Cand[] = [];
    for (let i = 1; i < 420; i++) {
      const ev = integrate(sim, DT, this.o.surface);
      const t = i * DT;
      if (ev === 'net' && !crossed) return null;
      if (!crossed && sim.z * rs > 0) crossed = true;
      if (!crossed) continue;
      if (ev === 'bounce') {
        if (sim.z * rs < 0) return null;
        bounced++;
        if (bounced >= 2) break;
        continue;
      }
      if (i % 2) continue;
      const az = Math.abs(sim.z);
      if (bounced === 0) {
        if (!this.isServe && sim.y > 0.45 && sim.y < 2.95 && az > 1.2 && az < HL + 2) cands.push({ t, x: sim.x, y: sim.y, z: sim.z, volley: true });
      } else if (sim.y > 0.4 && sim.y < 1.9 && az < HL + 5) {
        // setelah pantulan: pukul saat bola setinggi lutut sampai bahu
        cands.push({ t, x: sim.x, y: sim.y, z: sim.z, volley: false });
      }
    }
    return cands;
  }

  private replan() {
    const cands = this.predict();
    const r = (1 - this.lastTeam) as 0 | 1;
    const ms = this.team(r);
    this.plan = null;
    this.hitter = null;
    if (!cands || !cands.length) return;
    let best: { p: Player; c: (typeof cands)[0]; sx: number; sz: number; side: 1 | -1; score: number; stretch: number } | null = null;
    let fall: { p: Player; c: (typeof cands)[0]; sx: number; sz: number; side: 1 | -1; short: number } | null = null;
    for (const p of ms) {
      const vmax = this.maxSpd(p);
      for (const c of cands) {
        // pemain ganda di belakang jarang memvoli; pemain depan lebih suka voli
        if (c.volley && this.o.doubles && p.role === 'back' && Math.abs(c.z) < HL - 1) continue;
        const fore = (c.x - p.x) * p.rx >= -0.35;
        const side: 1 | -1 = fore ? 1 : -1;
        const sx = c.x - p.rx * 0.72 * side;
        const sz = c.z + p.s * 0.3;
        // CPU butuh waktu reaksi (makin rendah levelnya makin lambat); manusia dibantu lari otomatis
        const react = (p.pilot ? 0.1 : 0.2 + (1 - p.skill) * 0.45) + (this.isServe && !p.pilot ? 0.18 : 0);
        const need = Math.hypot(sx - p.x, sz - p.z) / vmax + react;
        if (need <= c.t) {
          const score = c.t + (c.volley && p.role === 'front' ? -0.25 : 0) + (c.volley && !this.o.doubles ? 0.35 : 0);
          if (!best || score < best.score) best = { p, c, sx, sz, side, score, stretch: Math.min(1, need / Math.max(0.2, c.t)) };
          break;
        } else if (!c.volley) {
          const short = need - c.t;
          if (!fall || short < fall.short) fall = { p, c, sx, sz, side, short };
        }
      }
    }
    const pick = best ?? fall;
    if (!pick) return;
    const { p, c, sx, sz, side } = pick;
    this.plan = { t: this.t + c.t, x: c.x, y: c.y, z: c.z, side, volley: c.volley, sx, sz, stretch: best ? best.stretch : 1 };
    this.hitter = p;
    p.pend = null;
    p.animAt = p.pilot ? -1 : this.plan.t - (c.y > 2.15 && c.volley ? TC.serve : TC.swing);
  }

  maxSpd(p: Player) {
    return p.pilot ? 6.8 : 4.3 + p.skill * 1.7;
  }

  // ------------------------------------------------------------------------------------------------- langkah
  step(dt: number) {
    this.t += dt;
    this.phaseT += dt;
    const b = this.ball;
    if (this.phase === 'serve') {
      const sv = this.server;
      b.x = sv.x + sv.rx * 0.25;
      b.z = sv.z - sv.s * 0.35;
      b.y = 1.0 + Math.abs(Math.sin(this.phaseT * 3.2)) * 0.35 * (this.phaseT < 1.6 ? 1 : 0);
      if ((!sv.pilot || this.o.demo || this.autoServe) && this.phaseT > this.aiServeAt) this.toss();
      else if (sv.pilot && this.phaseT > 15) {
        // pemain diam terlalu lama: servis otomatis supaya pertandingan tidak macet
        this.autoServe = true;
        this.toss();
      }
    } else if (this.phase === 'toss') {
      integrate(b, dt, this.o.surface, false);
      const sv = this.server;
      if (!sv.pilot || this.o.demo || this.autoServe) {
        if (b.vy < 0.35) this.serveHit(sv, this.serveNo === 1 ? 0.62 + sv.skill * 0.3 : 0.45, 0.92, NaN);
      }
      if (this.phase === 'toss' && b.y < 1.2 && b.vy < 0) {
        // bola jatuh tanpa dipukul: tangkap, lempar ulang
        this.phase = 'serve';
        this.phaseT = 1.6;
        this.aiServeAt = this.phaseT + 0.9;
        sv.act = ACT.ready;
      }
    } else if (this.phase === 'rally' || this.phase === 'dead') {
      const n = 2;
      for (let i = 0; i < n; i++) {
        const ev = integrate(b, dt / n, this.o.surface);
        if (this.phase === 'rally') this.rules(ev);
      }
    }
    if (this.phase === 'rally') {
      if (this.replanAt >= 0 && this.t >= this.replanAt) {
        this.replanAt = -1;
        this.replan();
      }
      this.hitStep();
    }
    this.moveAll(dt);
    for (const m of this.men) m.actT += dt;
  }

  private hitStep() {
    const plan = this.plan, p = this.hitter;
    if (!plan || !p) return;
    if (p.animAt >= 0 && this.t >= p.animAt && (p.act === ACT.ready || p.actT > 0.5)) {
      p.act = plan.volley && plan.y > 2.15 ? ACT.smash : plan.side > 0 ? ACT.fore : ACT.back;
      p.actT = 0;
      p.animAt = -2;
    }
    if (this.t < plan.t) return;
    const near = Math.hypot(p.x - plan.sx, p.z - plan.sz) < 1.5;
    if (!p.pilot || this.o.demo) {
      if (near) this.strike(p, null, 0);
      else this.miss();
      return;
    }
    if (p.pend && this.t <= plan.t + 0.22) {
      const err = p.pend.t - plan.t;
      const sw = p.pend;
      p.pend = null;
      if (near) this.strike(p, sw, err);
      else this.miss();
      return;
    }
    if (this.t > plan.t + 0.22) this.miss();
  }

  private miss() {
    this.plan = null;
    this.hitter = null;
  }

  private rules(ev: 'bounce' | 'net' | null) {
    const b = this.ball;
    const h = this.lastTeam, r = (1 - h) as 0 | 1;
    const rs = r === 0 ? 1 : -1;
    if (!this.crossed && b.z * rs > 0) this.crossed = true;
    if (ev === 'net') {
      this.netTouch = true;
      this.ev.net();
      if (!this.isServe) this.replanAt = this.t;
      return;
    }
    if (ev !== 'bounce') return;
    const onR = b.z * rs > 0;
    const sp = b.speed();
    if (this.bounces === 0) {
      if (!onR) {
        this.ev.bounce(b.x, b.z, sp, false);
        if (this.isServe) return this.fault('NET');
        this.st[h].errors++;
        return this.pointTo(r, 'NET', '');
      }
      const inside = this.isServe ? this.inBox(b.x, b.z) : Math.abs(b.x) <= (this.o.doubles ? DW : SW) + BR && Math.abs(b.z) <= HL + BR;
      this.ev.bounce(b.x, b.z, sp, inside);
      if (!inside) {
        if (this.isServe) return this.fault('FAULT');
        this.st[h].errors++;
        return this.pointTo(r, 'OUT', 'Out');
      }
      if (this.isServe && this.netTouch) {
        this.ev.call('LET', this.serveNo === 1 ? 'Let. First serve' : 'Let. Second serve', -1);
        this.phase = 'dead';
        this.phaseT = 0;
        this.plan = null;
        this.letPending = true;
        return;
      }
      this.bounces = 1;
      this.replanAt = this.t;
      return;
    }
    // pantulan kedua di sisi penerima
    this.ev.bounce(b.x, b.z, sp, true);
    if (onR) {
      const serveAce = this.rally === 1 && !this.touched && this.lastTeam === this.server.team;
      if (serveAce) {
        this.st[h].aces++;
        const pl = this.server.pilot;
        if (pl) pl.aces++;
        return this.pointTo(h, 'ACE', 'Ace');
      }
      this.st[h].winners++;
      return this.pointTo(h, 'WINNER', '');
    }
  }

  letPending = false;

  private inBox(x: number, z: number) {
    const sv = this.server;
    const deuce = this.inGame % 2 === 0;
    const sideX = sv.rx * (deuce ? -1 : 1);
    const xr = x * Math.sign(sideX);
    return xr >= -BR && xr <= SW + BR && z * -sv.s >= -BR && z * -sv.s <= SL + BR;
  }

  private fault(label: string) {
    if (this.serveNo === 1) {
      this.serveNo = 2;
      this.phase = 'dead';
      this.phaseT = 0;
      this.plan = null;
      this.faultPending = true;
      this.ev.call(label === 'NET' ? 'NET' : 'FAULT', label === 'NET' ? 'Net. Second serve' : 'Fault. Second serve', -1);
      return;
    }
    this.serveNo = 1;
    this.st[this.server.team].dfaults++;
    this.pointTo((1 - this.server.team) as 0 | 1, 'DOUBLE FAULT', 'Double fault');
  }
  faultPending = false;

  /** host: jeda poin selesai */
  resume() {
    if (this.faultPending || this.letPending) {
      // servis kedua (setelah fault) atau ulang servis yang sama (let)
      this.faultPending = this.letPending = false;
      this.setupPoint();
      return;
    }
    this.serveNo = 1;
    this.nextPoint();
  }

  // ------------------------------------------------------------------------------------------------ gerak
  private moveAll(dt: number) {
    const b = this.ball;
    for (const m of this.men) {
      let tx = m.tx, tz = m.tz;
      if (this.phase === 'rally') {
        if (m === this.hitter && this.plan) {
          tx = this.plan.sx;
          tz = this.plan.sz;
        } else {
          // posisi dasar: belakang di baseline, depan dekat net, bergeser mengikuti bola
          const half = this.o.doubles ? DW : SW;
          const bx = Math.max(-half, Math.min(half, b.x));
          if (m.role === 'back') {
            tx = bx * (this.o.doubles ? 0.45 : 0.55);
            tz = m.s * (HL + 0.7);
            if (this.o.doubles) {
              const mate = this.men.find((q) => q.team === m.team && q !== m);
              if (mate && mate.role === 'front') tx = -mate.x * 0.35 + bx * 0.35;
            }
          } else {
            tx = bx * 0.55;
            tz = m.s * 4.2;
          }
          if (this.lastTeam === m.team && this.isServe) {
            tx = m.x;
            tz = m.z;
          }
        }
      } else if (this.phase === 'dead' || this.phase === 'end') {
        tx = m.x;
        tz = m.z;
      } else {
        tx = m.tx;
        tz = m.tz;
      }
      const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
      const vmax = this.maxSpd(m);
      const want = Math.min(vmax, d * 5);
      const wx = d > 0.02 ? (dx / d) * want : 0, wz = d > 0.02 ? (dz / d) * want : 0;
      const acc = 28 * dt;
      m.vx += Math.max(-acc, Math.min(acc, wx - m.vx));
      m.vz += Math.max(-acc, Math.min(acc, wz - m.vz));
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      const sp = Math.hypot(m.vx, m.vz);
      m.spd = Math.min(1, sp / 7);
      m.run += sp * dt * 2.3;
      const netFace = m.team === 0 ? Math.PI : 0;
      let wantFace = netFace;
      const swinging = m.act !== ACT.ready && m.actT < 0.6;
      if (!swinging && sp > 3 && !(m === this.hitter && this.plan && this.plan.t - this.t < 0.45)) {
        const mf = Math.atan2(m.vx, m.vz);
        // lari menyamping: tubuh setengah menghadap arah lari
        wantFace = netFace + angDiff(netFace, mf) * 0.75;
      }
      m.face += angDiff(m.face, wantFace) * Math.min(1, dt * 9);
    }
  }

  /** reaksi pemain di akhir poin (dipanggil host) */
  react(win: 0 | 1) {
    for (const m of this.men) {
      if (m.team === win && (m.pilot || Math.random() < 0.6)) {
        m.act = ACT.cheer;
        m.actT = 0;
      } else if (m.team !== win && Math.random() < 0.5) {
        m.act = ACT.sad;
        m.actT = 0;
      }
    }
  }
}

export function angDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
