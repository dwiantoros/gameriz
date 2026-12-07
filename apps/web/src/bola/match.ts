// Satu pertandingan Matchday Football: fisika bola (gravitasi, pantulan, gesekan rumput, efek putar, tiang dan jaring
// gawang), pemain (lari, giring, umpan, tembak, tekel, sliding), kiper (posisi, menangkap, menepis, terbang), AI tim
// (formasi bergeser, menekan, menutup ruang, membuka ruang, mengoper, menembak), aturan arkade (lemparan ke dalam,
// tendangan sudut, tendangan gawang, kick-off, babak, gol; tanpa offside/pelanggaran), statistik, dan rekaman 7 detik
// terakhir untuk tayangan ulang gol.
// Satuan meter dan detik. Lapangan: x = panjang (gawang di x = ±L/2), z = lebar (z+ = sisi dekat kamera), y = atas.
// Arah hadap pemain "face": arah = (sin face, cos face).
import { NAMES, NUMBERS, type Format, type Kit, type Slot, type TeamDef } from './teams';
import { L } from '../lib/ui-lang';

export interface Ctl {
  /** arah stik, -1..1; mz+ = ke bawah layar (ke arah kamera) */
  mx: number;
  mz: number;
  a: boolean;
  b: boolean;
  c: boolean;
  sprint: boolean;
}
export const emptyCtl = (): Ctl => ({ mx: 0, mz: 0, a: false, b: false, c: false, sprint: false });

export const ACT = { run: 0, kick: 1, slide: 2, fall: 3, dive: 4, cheer: 5, throw: 6, hold: 7, tackle: 8, sad: 9 } as const;

export const R = 0.2;
const G = 10.5;
const FR_A = 0.25;
const FR_B = 1.5;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function angDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;
}
/** Jarak titik (px,pz) ke ruas (ax,az)-(bx,bz). */
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
/** Kecepatan awal umpan datar agar bola tiba di jarak d dengan kecepatan va (model gesekan rumput di bawah). */
function groundSpeed(d: number, va: number) {
  const dist = (v0: number) => (v0 - va) / FR_A - (FR_B / (FR_A * FR_A)) * Math.log((FR_A * v0 + FR_B) / (FR_A * va + FR_B));
  let lo = va, hi = 40;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (dist(m) < d) lo = m;
    else hi = m;
  }
  return lo;
}

export class Man {
  x = 0;
  z = 0;
  y = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  face = 0;
  run = 0;
  act: number = ACT.run;
  actT = 0;
  actDur = 0;
  dive = 0;
  stun = 0;
  kickCool = 0;
  stamina = 1;
  wx = 0;
  wz = 0;
  wSprint = false;
  lookX = NaN;
  lookZ = 0;
  pilot: Pilot | null = null;
  think = Math.random() * 0.3;
  tackleCool = 0;
  runT = 0;
  holdT = 0;
  saveOk = false;
  reacted = -1;
  /** kickId tembakan yang lolos dari kiper (tidak ditangkap walau menyentuh) */
  letGo = -1;
  /** titik tujuan sementara (lari ke kotak penalti saat sepak pojok, dll.) */
  spotX = NaN;
  spotZ = 0;
  constructor(public team: Team, public i: number, public slot: Slot, public num: number, public name: string) {}
  get gk() {
    return this.slot.role === 'GK';
  }
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
}

export interface TeamStats {
  shots: number;
  onTarget: number;
  passes: number;
  passOk: number;
  poss: number;
  tackles: number;
}

export class Team {
  dir: 1 | -1;
  men: Man[] = [];
  score = 0;
  st: TeamStats = { shots: 0, onTarget: 0, passes: 0, passOk: 0, poss: 0, tackles: 0 };
  pilots: Pilot[] = [];
  constructor(public side: 0 | 1, public def: TeamDef, public kit: Kit, public skill: number) {
    this.dir = side === 0 ? 1 : -1;
  }
}

export class Pilot {
  ctl = emptyCtl();
  prev = emptyCtl();
  man: Man | null = null;
  holdA = -1;
  holdB = -1;
  idle = 0;
  attack = true;
  power = 0;
  lob = false;
  autoCool = 0;
  goals = 0;
  constructor(public key: string, public name: string, public color: string, public team: Team) {}
}

export interface Goal {
  side: 0 | 1;
  name: string;
  num: number;
  min: number;
  own: boolean;
  pilot: string | null;
}

export interface MatchEvents {
  whistle(kind: 'short' | 'long' | 'end'): void;
  kick(power: number, x: number): void;
  goal(team: Team, scorer: Man | null, own: boolean): void;
  msg(text: string, sub?: string): void;
  save(): void;
  post(): void;
  net(): void;
  miss(): void;
  tackle(): void;
  buzz(p: Pilot, ms: number | number[]): void;
  end(): void;
  half(): void;
}

type Phase = 'restart' | 'play' | 'goal' | 'replay' | 'half' | 'end';
type Kind = 'kickoff' | 'throw' | 'corner' | 'goalkick';
interface Restart {
  kind: Kind;
  team: Team;
  x: number;
  z: number;
  t: number;
  taker: Man;
  wait: number;
}

export class Ball {
  x = 0;
  y = R;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  spin = 0;
  owner: Man | null = null;
  held = false;
  /** bola diam di titik bola mati (lemparan, sudut, dll.) */
  fixed = false;
  last: Man | null = null;
  passTo: Man | null = null;
  passFrom: Man | null = null;
  shotBy: Man | null = null;
  kickId = 0;
  netHit = false;
}

const FRAME_DT = 1 / 30;
const FRAMES = 240;

export class Match {
  L: number;
  W: number;
  hl: number;
  hw: number;
  GW: number;
  GH: number;
  boxD: number;
  boxW: number;
  teams: [Team, Team];
  men: Man[] = [];
  ball = new Ball();
  pilots: Pilot[] = [];
  phase: Phase = 'restart';
  rs: Restart | null = null;
  clock = 0;
  half: 1 | 2 = 1;
  rate: number;
  t = 0;
  phaseT = 0;
  goals: Goal[] = [];
  /** tim yang menendang kick-off babak pertama */
  firstKick: 0 | 1 = 0;
  excite = 0;
  scorer: Man | null = null;
  private chaser: [Man | null, Man | null] = [null, null];
  private cover: [Man | null, Man | null] = [null, null];
  // rekaman tayangan ulang
  stride: number;
  private rec: Float32Array;
  private recN = 0;
  private recAcc = 0;
  private goalFrame = 0;
  replayT = 0;
  replayLen = 0;
  replayFrom = 0;
  /** detik pertandingan (0..5400) saat gol terakhir */
  goalMin = 0;

  constructor(public fmt: Format, defs: [TeamDef, TeamDef], kits: [Kit, Kit], skills: [number, number], minutes: number, public ev: MatchEvents, public demo = false) {
    this.L = fmt.L;
    this.W = fmt.W;
    this.hl = fmt.L / 2;
    this.hw = fmt.W / 2;
    this.GW = fmt.GW;
    this.GH = fmt.GH;
    this.boxD = fmt.L * 0.165;
    this.boxW = Math.min(fmt.W * 0.63, 40.3);
    this.rate = 5400 / (minutes * 60);
    this.teams = [new Team(0, defs[0], kits[0], skills[0]), new Team(1, defs[1], kits[1], skills[1])];
    const used = new Set<string>();
    for (const t of this.teams) {
      fmt.slots.forEach((sl, i) => {
        let name = NAMES[(Math.random() * NAMES.length) | 0];
        for (let k = 0; k < 20 && used.has(name); k++) name = NAMES[(Math.random() * NAMES.length) | 0];
        used.add(name);
        const m = new Man(t, i, sl, NUMBERS[fmt.n][i] ?? i + 1, name);
        t.men.push(m);
        this.men.push(m);
      });
    }
    this.stride = this.men.length * 9 + 3;
    this.rec = new Float32Array(this.stride * FRAMES);
    this.firstKick = Math.random() < 0.5 ? 0 : 1;
    this.kickoff(this.teams[this.firstKick], true);
  }

  addPilot(key: string, name: string, color: string, side: 0 | 1) {
    const t = this.teams[side];
    const p = new Pilot(key, name, color, t);
    t.pilots.push(p);
    this.pilots.push(p);
    return p;
  }
  removePilot(p: Pilot) {
    if (p.man) p.man.pilot = null;
    p.man = null;
    this.pilots = this.pilots.filter((q) => q !== p);
    p.team.pilots = p.team.pilots.filter((q) => q !== p);
  }

  other(t: Team) {
    return t === this.teams[0] ? this.teams[1] : this.teams[0];
  }
  /** menit tampilan (1..90+) */
  get minute() {
    return Math.min(this.half === 1 ? 45 : 90, Math.floor(this.clock / 60) + 1);
  }
  inBox(t: Team, x: number, z: number) {
    return Math.abs(z) < this.boxW / 2 && -t.dir * x > this.hl - this.boxD;
  }

  // ------------------------------------------------------------------------------------------------------ langkah
  step(dt: number) {
    this.t += dt;
    this.phaseT += dt;
    if (this.phase === 'replay') {
      this.replayT += dt * 0.6;
      if (this.replayT >= this.replayLen) this.endReplay();
      return;
    }
    if (this.phase === 'end') {
      for (const m of this.men) this.celebrateAI(m, dt);
      for (const m of this.men) this.move(m, dt);
      this.ballStep(dt);
      this.record(dt);
      return;
    }
    if (this.phase === 'half') {
      for (const m of this.men) {
        m.wx = m.wz = 0;
        this.move(m, dt);
      }
      this.ballStep(dt);
      if (this.phaseT > 3.2) this.secondHalf();
      return;
    }
    if (this.phase === 'play' || (this.phase === 'restart' && this.rs!.kind !== 'kickoff')) {
      this.clock += dt * this.rate;
      if (this.ball.owner) this.ball.owner.team.st.poss += dt;
    }
    this.pickRoles();
    if (this.phase !== 'goal') this.pilotsStep(dt);
    for (const m of this.men) {
      if (this.phase === 'goal') this.celebrateAI(m, dt);
      else if (!m.pilot) this.ai(m, dt);
    }
    for (const m of this.men) this.move(m, dt);
    this.separate();
    if (this.phase === 'restart') this.restartStep(dt);
    this.ballStep(dt);
    if (this.phase === 'play') {
      this.touches();
      this.rules();
    }
    if (this.phase === 'goal' && this.phaseT > 2.8) this.startReplay();
    // keramaian: bola dekat gawang = penonton makin bersemangat
    const near = 1 - Math.min(1, (this.hl - Math.abs(this.ball.x)) / (this.L * 0.3));
    this.excite += ((this.phase === 'goal' ? 1 : near * 0.6) - this.excite) * Math.min(1, dt * (this.phase === 'goal' ? 4 : 0.8));
    if (this.phase === 'play' && this.clock >= (this.half === 1 ? 2700 : 5400)) {
      if (this.half === 1) this.toHalf();
      else this.toEnd();
    }
    this.record(dt);
  }

  // ------------------------------------------------------------------------------------------------------ peran AI
  private pickRoles() {
    const b = this.ball;
    for (const t of this.teams) {
      let c1: Man | null = null, c2: Man | null = null, d1 = 1e9, d2 = 1e9;
      for (const m of t.men) {
        if (m.gk || m.pilot || m.stun > 0.3) continue;
        const d = Math.hypot(m.x - b.x, m.z - b.z);
        if (d < d1) {
          c2 = c1; d2 = d1; c1 = m; d1 = d;
        } else if (d < d2) {
          c2 = m; d2 = d;
        }
      }
      // pemain manusia lebih dekat ke bola: AI terdekat jadi penutup, bukan pengejar kedua
      const hum = t.pilots.some((p) => p.man && Math.hypot(p.man.x - b.x, p.man.z - b.z) < d1 - 1);
      this.chaser[t.side] = hum ? null : c1;
      this.cover[t.side] = hum ? c1 : c2;
    }
  }

  // ------------------------------------------------------------------------------------------------- pemain manusia
  private freeMen(t: Team, except: Pilot) {
    return t.men.filter((m) => !m.gk && (!m.pilot || m.pilot === except));
  }
  private closestTo(t: Team, x: number, z: number, p: Pilot) {
    let best: Man | null = null, bd = 1e9;
    for (const m of this.freeMen(t, p)) {
      const d = Math.hypot(m.x - x, m.z - z) + (m.stun > 0 ? 6 : 0);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  switchTo(p: Pilot, m: Man | null) {
    if (!m || m === p.man || (m.pilot && m.pilot !== p)) return;
    if (p.man) {
      p.man.pilot = null;
      p.man.wx = p.man.wz = 0;
    }
    p.man = m;
    m.pilot = p;
    p.idle = 0;
    this.ev.buzz(p, 12);
  }

  private pilotsStep(dt: number) {
    const b = this.ball;
    for (const p of this.pilots) {
      const t = p.team;
      if (!p.man) this.switchTo(p, this.closestTo(t, b.x, b.z, p));
      // rekan setim mendapat bola: kendali pindah ke pembawa bola (kecuali kiper / dipegang pemain lain)
      if (b.owner && b.owner.team === t && b.owner !== p.man && !b.owner.gk && !b.owner.pilot) {
        const mine = t.pilots.filter((q) => q.man);
        let best = p, bd = 1e9;
        for (const q of mine) {
          const d = Math.hypot(q.man!.x - b.owner.x, q.man!.z - b.owner.z);
          if (d < bd) { bd = d; best = q; }
        }
        if (best === p) this.switchTo(p, b.owner);
      }
      const m = p.man!;
      const c = p.ctl, pr = p.prev;
      const rs = this.phase === 'restart' ? this.rs : null;
      const own = b.owner === m;
      const nearLoose = !b.owner && Math.hypot(b.x - m.x, b.z - m.z) < 2.4 && b.y < 2.4;
      const attack = b.owner ? b.owner.team === t : rs ? rs.team === t : nearLoose || b.last?.team === t;
      p.attack = attack;
      const aDown = c.a && !pr.a, aUp = !c.a && pr.a, bDown = c.b && !pr.b, bUp = !c.b && pr.b, cDown = c.c && !pr.c;
      let mx = c.mx, mz = c.mz;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      const stick = ml > 0.2;
      // arah umpan/tembak: stik, atau arah hadap
      const dirx = stick ? mx / Math.max(ml, 1e-6) : Math.sin(m.face);
      const dirz = stick ? mz / Math.max(ml, 1e-6) : Math.cos(m.face);
      const canAct = this.phase === 'play' || (rs && rs.taker === m && rs.t > 0.5);
      if (attack) {
        if (aDown) p.holdA = this.t;
        if (bDown) p.holdB = this.t;
        if (aUp && p.holdA >= 0) {
          const held = this.t - p.holdA;
          p.holdA = -1;
          if (canAct && (own || nearLoose)) {
            if (nearLoose && !own) this.firstTime(m);
            if (b.owner === m) this.pass(m, held > 0.28 ? 'lob' : 'ground', dirx, dirz);
          }
        }
        if (bUp && p.holdB >= 0) {
          const pw = clamp((this.t - p.holdB) / 0.9, 0.12, 1);
          p.holdB = -1;
          if (canAct && (own || nearLoose) && (!rs || rs.kind !== 'throw')) {
            if (nearLoose && !own) this.firstTime(m);
            if (b.owner === m) this.shoot(m, pw, stick ? mz : NaN, !own);
          }
        }
        if (cDown && canAct && own) this.pass(m, 'through', dirx, dirz);
      } else {
        p.holdA = p.holdB = -1;
        if (aDown && this.phase === 'play') {
          // ganti ke pemain terdekat bola (selain yang sekarang)
          let best: Man | null = null, bd = 1e9;
          for (const q of this.freeMen(t, p)) {
            if (q === m) continue;
            const d = Math.hypot(q.x - b.x, q.z - b.z);
            if (d < bd) { bd = d; best = q; }
          }
          this.switchTo(p, best);
        }
        if (bDown && this.phase === 'play') this.tackle(m, c.sprint || ml > 0.96 ? 'slide' : 'stand');
      }
      p.power = p.holdB >= 0 ? Math.min(1, (this.t - p.holdB) / 0.9) : 0;
      p.lob = p.holdA >= 0 && this.t - p.holdA > 0.28;
      const mm = p.man!;
      // gerak
      if (rs && rs.taker === mm) {
        mm.wx = mm.wz = 0;
        if (stick) {
          mm.lookX = mm.x + mx * 10;
          mm.lookZ = mm.z + mz * 10;
        }
      } else if (!attack && c.c && this.phase === 'play') {
        // KEJAR: lari otomatis ke bola / pembawa bola, tekel berdiri otomatis saat menempel
        this.chase(mm, true);
        p.autoCool -= dt;
        const o = b.owner;
        if (o && o.team !== t && p.autoCool <= 0 && Math.hypot(o.x - mm.x, o.z - mm.z) < 1.35) {
          this.tackle(mm, 'stand');
          p.autoCool = 0.9;
        }
        p.idle = 0;
      } else if (stick) {
        mm.wx = mx;
        mm.wz = mz;
        mm.wSprint = c.sprint;
        p.idle = 0;
      } else {
        p.idle += dt;
        mm.wx = mm.wz = 0;
        mm.wSprint = false;
        // bantuan: bola dioper ke pemain ini, atau bola lepas di dekatnya -> jemput sendiri
        if (b.passTo === mm || (!b.owner && this.phase === 'play' && Math.hypot(b.x - mm.x, b.z - mm.z) < 6)) this.chase(mm, false);
        mm.lookX = b.x;
        mm.lookZ = b.z;
      }
      // bertahan: setelah stik dilepas sebentar, kendali pindah otomatis ke pemain yang lebih dekat bola
      if (!attack && this.phase === 'play' && p.idle > 0.45 && !c.c) {
        const best = this.closestTo(t, b.x, b.z, p);
        if (best && best !== mm && Math.hypot(best.x - b.x, best.z - b.z) + 4 < Math.hypot(mm.x - b.x, mm.z - b.z)) this.switchTo(p, best);
      }
      p.prev = { ...c };
    }
  }

  /** Bola lepas di dekat kaki: langsung disambar (tendangan langsung / voli). */
  private firstTime(m: Man) {
    const b = this.ball;
    if (b.owner || m.kickCool > 0 || m.stun > 0 || m.act === ACT.slide) return;
    if (Math.hypot(b.x - m.x, b.z - m.z) > 2.4 || b.y > 2.4) return;
    this.gain(m, true);
  }

  // ------------------------------------------------------------------------------------------------------- aksi bola
  private kick(m: Man, vx: number, vy: number, vz: number, power: number) {
    const b = this.ball;
    if (b.owner === m && !b.fixed && !b.held) {
      // bola di kaki: mulai dari depan kaki
      b.x = m.x + Math.sin(m.face) * 0.5;
      b.z = m.z + Math.cos(m.face) * 0.5;
      b.y = R;
    }
    b.owner = null;
    b.held = false;
    b.fixed = false;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.last = m;
    b.kickId++;
    b.netHit = false;
    m.kickCool = 0.3;
    m.holdT = 0;
    if (m.act !== ACT.throw) {
      m.act = ACT.kick;
      m.actT = 0;
      m.actDur = 0.32;
    }
    // hadapkan pemain ke arah tendangan
    m.face = Math.atan2(vx, vz);
    this.ev.kick(power, b.x / this.hl);
    if (this.phase === 'restart') this.toPlay();
  }

  /** Cari kawan terbaik searah (dx,dz). */
  private pickMate(m: Man, dx: number, dz: number, minCos: number) {
    let best: Man | null = null, bs = -1e9;
    const opp = this.other(m.team);
    for (const q of m.team.men) {
      if (q === m) continue;
      const vx = q.x - m.x, vz = q.z - m.z, d = Math.hypot(vx, vz);
      if (d < 2.5) continue;
      const cos = (vx * dx + vz * dz) / d;
      if (cos < minCos) continue;
      let sc = cos * 2.2 - d / 40 - (q.gk ? 1.2 : 0);
      for (const o of opp.men) {
        const sd = segDist(o.x, o.z, m.x, m.z, q.x, q.z);
        if (sd < 1.6) sc -= (1.6 - sd) * 0.6;
      }
      if (sc > bs) { bs = sc; best = q; }
    }
    return best;
  }

  pass(m: Man, kind: 'ground' | 'lob' | 'through', dx: number, dz: number, to?: Man | null) {
    const b = this.ball;
    if (b.owner !== m) return;
    const rs = this.phase === 'restart' ? this.rs : null;
    const throwIn = rs?.kind === 'throw';
    const target = to !== undefined ? to : this.pickMate(m, dx, dz, m.pilot ? 0.3 : 0.5);
    let tx: number, tz: number;
    if (target) {
      const d0 = Math.hypot(target.x - b.x, target.z - b.z);
      const tf = d0 / (kind === 'lob' ? 14 : 16);
      tx = target.x + target.vx * tf * 0.9;
      tz = target.z + target.vz * tf * 0.9;
      if (kind === 'through') {
        // ke ruang di depan kawan, ke arah gawang lawan
        const ad = m.team.dir;
        const sp = Math.hypot(target.vx, target.vz);
        const fx = sp > 1 ? target.vx / sp : ad, fz = sp > 1 ? target.vz / sp : 0;
        const lead = Math.min(9, this.L * 0.09);
        tx = target.x + (fx * 0.5 + ad * 0.5) * lead;
        tz = target.z + fz * 0.5 * lead;
      }
      b.passTo = target;
    } else {
      const d = kind === 'through' ? 16 : 12;
      if (Math.hypot(dx, dz) < 0.1) {
        dx = Math.sin(m.face);
        dz = Math.cos(m.face);
      }
      tx = b.x + dx * d;
      tz = b.z + dz * d;
      b.passTo = null;
    }
    tx = clamp(tx, -this.hl + 1, this.hl - 1);
    tz = clamp(tz, -this.hw + 0.8, this.hw - 0.8);
    let d = Math.hypot(tx - b.x, tz - b.z);
    if (throwIn) d = Math.min(d, 18);
    const skill = m.pilot ? 0.9 : m.team.skill;
    const err = (1 - skill) * 0.12 + (m.speed > 7 ? 0.03 : 0);
    const ang = Math.atan2(tx - b.x, tz - b.z) + gauss() * err;
    let vh: number, vy: number;
    if (kind === 'lob' || throwIn) {
      vh = throwIn ? clamp(6 + d * 0.45, 7, 13) : clamp(6 + d * 0.3, 8, 17);
      const T = d / vh;
      vy = (G * T) / 2 - (throwIn ? 0.6 : 0);
    } else {
      vh = groundSpeed(d, kind === 'through' ? 3.5 : 5) * (1 + gauss() * err * 0.5);
      vy = 0.2;
    }
    if (throwIn) {
      m.act = ACT.throw;
      m.actT = 0;
      m.actDur = 0.5;
    }
    m.team.st.passes++;
    b.passFrom = m;
    this.kick(m, Math.sin(ang) * vh, vy, Math.cos(ang) * vh, Math.min(1, vh / 26));
    if (target && m.pilot && !target.gk && (!target.pilot || target.pilot === m.pilot)) this.switchTo(m.pilot, target);
  }

  shoot(m: Man, power: number, aimZ: number, volley = false) {
    const b = this.ball;
    if (b.owner !== m) return;
    const t = m.team;
    const gx = t.dir * this.hl;
    const gk = this.other(t).men.find((q) => q.gk)!;
    const half = this.GW / 2 - 0.35;
    let side: number;
    if (Number.isNaN(aimZ)) side = (gk.z > b.z * 0.3 ? -1 : 1) * (0.55 + Math.random() * 0.4);
    else side = clamp(aimZ * 1.2, -1, 1);
    const tz = side * half;
    const dx = gx - b.x, dz = tz - b.z;
    const d = Math.hypot(dx, dz);
    let pressure = 0;
    for (const o of this.other(t).men) if (Math.hypot(o.x - m.x, o.z - m.z) < 2) pressure++;
    const base = m.pilot ? 0.9 : 0.55 + 0.4 * t.skill;
    const acc = base * (m.wSprint ? 0.88 : 1) * (1 - Math.min(0.4, d / 100)) * (pressure ? 0.88 : 1) * (volley ? 0.85 : 1);
    const err = 1 - acc;
    const ang = Math.atan2(dx, dz) + gauss() * err * 0.2;
    const vh = 15 + 15 * power;
    const T = d / vh;
    const aimY = clamp(0.35 + power * power * 1.35 + gauss() * err * 0.9 + (power > 0.93 ? (power - 0.93) * 16 : 0), 0.25, 5);
    const vy = (aimY - b.y + 0.5 * G * T * T) / T;
    b.spin = gauss() * 1.2 * err;
    t.st.shots++;
    b.shotBy = m;
    b.passTo = null;
    b.passFrom = null;
    this.kick(m, Math.sin(ang) * vh, vy, Math.cos(ang) * vh, 0.6 + power * 0.4);
  }

  tackle(m: Man, kind: 'stand' | 'slide') {
    if (m.stun > 0 || m.act === ACT.slide || m.act === ACT.tackle || m.act === ACT.fall || this.ball.owner === m) return;
    const b = this.ball;
    if (kind === 'slide') {
      m.act = ACT.slide;
      m.actT = 0;
      m.actDur = 1.05;
      const sp = Math.max(m.speed, 6.5) + 1.8;
      m.vx = Math.sin(m.face) * sp;
      m.vz = Math.cos(m.face) * sp;
      this.ev.tackle();
      return;
    }
    m.act = ACT.tackle;
    m.actT = 0;
    m.actDur = 0.35;
    const o = b.owner;
    if (o && o.team !== m.team && !b.held && !b.fixed) {
      const dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz);
      const front = (dx * Math.sin(m.face) + dz * Math.cos(m.face)) / (d || 1);
      if (d < 1.75 && front > 0.2) {
        const p = (m.pilot ? 0.6 : 0.3 + 0.35 * m.team.skill) + (d < 1 ? 0.1 : 0) - (o.pilot ? 0.05 : 0) - (o.speed > 7 ? 0.08 : 0);
        if (Math.random() < p) {
          b.owner = null;
          b.passTo = null;
          const ux = -dx / (d || 1), uz = -dz / (d || 1);
          b.vx = ux * 2.2 + m.vx * 0.5 + gauss() * 0.8;
          b.vz = uz * 2.2 + m.vz * 0.5 + gauss() * 0.8;
          b.vy = 0.5;
          b.last = m;
          o.kickCool = 0.6;
          o.stun = 0.35;
          m.kickCool = 0;
          m.team.st.tackles++;
          this.ev.tackle();
          if (o.pilot) this.ev.buzz(o.pilot, 70);
          if (m.pilot) this.ev.buzz(m.pilot, 25);
          return;
        }
        m.stun = 0.5;
        return;
      }
    }
    m.stun = 0.3;
  }

  /** Lari mengejar bola / pembawa bola (dipakai AI dan tombol KEJAR). */
  private chase(m: Man, sprint: boolean) {
    const b = this.ball;
    const o = b.owner;
    if (o && o.team !== m.team) {
      if (b.held || b.fixed) {
        // jangan ganggu kiper yang memegang bola / bola mati
        this.goAway(m, o.x, o.z, 7);
        return;
      }
      // dekati dari sisi gawang sendiri
      const gx = -m.team.dir * this.hl;
      const ux = gx - o.x, uz = -o.z, ul = Math.hypot(ux, uz) || 1;
      const lead = 0.25;
      const tx = o.x + o.vx * lead + (ux / ul) * 0.7, tz = o.z + o.vz * lead + (uz / ul) * 0.7;
      this.goTo(m, tx, tz, sprint || Math.hypot(tx - m.x, tz - m.z) > 4, 0.4);
      m.lookX = o.x;
      m.lookZ = o.z;
      return;
    }
    const [ix, iz] = this.intercept(m);
    this.goTo(m, ix, iz, sprint || Math.hypot(ix - m.x, iz - m.z) > 3, 0.3);
  }

  /** Titik paling awal di lintasan bola (termasuk lambungan dan pantulan) yang bisa dicapai pemain. */
  private intercept(m: Man): [number, number] {
    const b = this.ball;
    let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
    const vmax = 7.8, dt = 0.05;
    const top = b.passTo === m ? 1.7 : 1.2;
    for (let t = 0; t <= 3; t += dt) {
      if (y < top && Math.hypot(x - m.x, z - m.z) / vmax <= t + 0.1) return [x, z];
      vy -= G * dt;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (y <= R) {
        y = R;
        if (vy < -1.6) {
          vy = -vy * 0.5;
          vx *= 0.78;
          vz *= 0.78;
        } else vy = 0;
      }
      if (y <= R + 0.005 && vy === 0) {
        const sp = Math.hypot(vx, vz);
        if (sp > 0.01) {
          const ns = Math.max(0, sp - (FR_A * sp + FR_B) * dt);
          vx *= ns / sp;
          vz *= ns / sp;
        }
      }
    }
    return [x, z];
  }

  private goTo(m: Man, x: number, z: number, sprint: boolean, stop = 0.5) {
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
    if (d < stop) {
      m.wx = m.wz = 0;
      m.wSprint = false;
      return;
    }
    const k = Math.min(1, d / 2.2) / d;
    m.wx = dx * k;
    m.wz = dz * k;
    m.wSprint = sprint && d > 2;
  }
  private goAway(m: Man, x: number, z: number, r: number) {
    const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) || 1;
    if (d >= r) {
      m.wx = m.wz = 0;
      return;
    }
    m.wx = dx / d;
    m.wz = dz / d;
    m.wSprint = false;
  }

  // ------------------------------------------------------------------------------------------------------------ AI
  private shape(m: Man, att: boolean): [number, number] {
    const t = m.team, sl = m.slot, b = this.ball;
    const bax = (b.x * t.dir) / this.hl;
    const baz = (b.z * t.dir) / this.hw;
    let ax = sl.ax + (att ? 0.3 : -0.06) + bax * 0.42;
    if (sl.role === 'DF') ax = clamp(ax, -0.88, att ? 0.3 : 0.1);
    else if (sl.role === 'MF') ax = clamp(ax, -0.78, 0.62);
    else ax = clamp(ax, -0.45, 0.86);
    if (!att) ax = Math.min(ax, bax + (sl.role === 'FW' ? 0.35 : 0.06));
    if (att && m.runT > 0) ax = Math.min(0.88, ax + 0.28);
    const az = clamp(sl.az * (att ? 0.95 : 0.72) + baz * (att ? 0.18 : 0.32), -0.94, 0.94);
    return [ax * t.dir * this.hl, az * t.dir * this.hw];
  }

  private ai(m: Man, dt: number) {
    const b = this.ball, t = m.team;
    m.tackleCool -= dt;
    m.runT -= dt;
    m.lookX = b.x;
    m.lookZ = b.z;
    if (m.gk) return this.keeper(m, dt);
    if (this.phase === 'restart') return this.restartAI(m);
    if (b.owner === m) return this.carrier(m, dt);
    const poss = b.owner ? b.owner.team : null;
    if (!b.owner) {
      if (b.passTo === m || this.chaser[t.side] === m) {
        this.chase(m, true);
        return;
      }
    } else if (poss !== t) {
      if (this.chaser[t.side] === m) {
        this.chase(m, false);
        const o = b.owner!;
        const d = Math.hypot(o.x - m.x, o.z - m.z);
        if (!b.held && !b.fixed && m.tackleCool <= 0 && d < 1.6) {
          m.tackleCool = 0.45 + (1 - t.skill) * 1.1 + Math.random() * 0.5;
          if (Math.random() < 0.35 + t.skill * 0.35) this.tackle(m, 'stand');
        } else if (!b.held && m.tackleCool <= 0 && d > 1.7 && d < 3 && Math.random() < dt * 0.5 * t.skill) {
          // sliding hanya bila menghadap pembawa bola
          const front = ((o.x - m.x) * Math.sin(m.face) + (o.z - m.z) * Math.cos(m.face)) / d;
          if (front > 0.85) {
            m.tackleCool = 1.2;
            this.tackle(m, 'slide');
          }
        }
        return;
      }
      if (this.cover[t.side] === m) {
        // tutup jalur ke gawang: di antara bola dan gawang sendiri
        const gx = -t.dir * this.hl;
        const ux = gx - b.x, uz = -b.z, ul = Math.hypot(ux, uz) || 1;
        const k = Math.min(7, ul * 0.4);
        this.goTo(m, b.x + (ux / ul) * k, b.z + (uz / ul) * k, true);
        return;
      }
    }
    const att = poss === t || (!poss && b.last?.team === t);
    let [hx, hz] = this.shape(m, att);
    if (att && m.slot.role !== 'DF' && m.runT < -2 && Math.random() < dt * 0.25) m.runT = 2.5;
    if (!att) {
      // jaga lawan terdekat dari posisi formasi, dari sisi gawang sendiri
      const opp = this.other(t);
      let mk: Man | null = null, md = 9;
      for (const o of opp.men) {
        if (o.gk) continue;
        const d = Math.hypot(o.x - hx, o.z - hz);
        if (d < md) { md = d; mk = o; }
      }
      if (mk) {
        const gx = -t.dir * this.hl;
        const ux = gx - mk.x, uz = -mk.z, ul = Math.hypot(ux, uz) || 1;
        hx = hx * 0.35 + (mk.x + (ux / ul) * 1.6) * 0.65;
        hz = hz * 0.35 + (mk.z + (uz / ul) * 1.6) * 0.65;
      }
    }
    const d = Math.hypot(hx - m.x, hz - m.z);
    this.goTo(m, hx, hz, d > 9, 0.8);
  }

  private nearestOpp(m: Man) {
    let best: Man | null = null, bd = 1e9;
    for (const o of this.other(m.team).men) {
      const d = Math.hypot(o.x - m.x, o.z - m.z);
      if (d < bd) { bd = d; best = o; }
    }
    return { o: best!, d: bd };
  }

  /** AI membawa bola: tembak, umpan silang, umpan, atau giring sambil menghindari lawan. */
  private carrier(m: Man, dt: number) {
    const t = m.team, b = this.ball;
    m.holdT += dt;
    const gx = t.dir * this.hl;
    const dGoal = Math.hypot(gx - m.x, m.z);
    const near = this.nearestOpp(m);
    m.think -= dt;
    if (m.think <= 0) {
      m.think = 0.16 + (1 - t.skill) * 0.3 + Math.random() * 0.12;
      const range = Math.min(26, this.L * 0.3);
      const angOk = Math.abs(m.z) / Math.max(1, Math.abs(gx - m.x)) < 1.3;
      if (dGoal < range && angOk) {
        let want = (1 - dGoal / range) * 1.25 + (near.d < 2.4 ? 0.2 : 0);
        for (const o of this.other(t).men) if (!o.gk && segDist(o.x, o.z, m.x, m.z, gx, 0) < 1) want -= 0.25;
        if (want > 0.32 + Math.random() * 0.35) {
          this.shoot(m, 0.55 + Math.random() * 0.4, NaN);
          return;
        }
      }
      // umpan silang dari sayap dekat garis gawang
      if ((m.x * t.dir) / this.hl > 0.68 && Math.abs(m.z) > this.hw * 0.3 && Math.random() < 0.55) {
        let tgt: Man | null = null, bd = 1e9;
        for (const q of t.men) {
          if (q === m || q.gk || !this.inBox(this.other(t), q.x, q.z)) continue;
          const d = Math.abs(q.z);
          if (d < bd) { bd = d; tgt = q; }
        }
        if (tgt) {
          this.pass(m, 'lob', 0, 0, tgt);
          return;
        }
      }
      const opt = this.bestOption(m);
      const pressure = near.d < 2.3;
      if (opt && ((pressure && Math.random() < 0.55) || (opt.score > 0.75 && Math.random() < 0.1 + t.skill * 0.15) || (m.holdT > 3.2 && Math.random() < 0.4))) {
        const dx = opt.q.x - m.x, dz = opt.q.z - m.z, dl = Math.hypot(dx, dz) || 1;
        this.pass(m, opt.kind, dx / dl, dz / dl, opt.q);
        return;
      }
    }
    // giring ke gawang, menghindar dari lawan di depan
    let dx = gx - m.x, dz = -m.z * 0.45;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    let ax = dx, az = dz;
    for (const o of this.other(t).men) {
      const ox = o.x - m.x, oz = o.z - m.z, od = Math.hypot(ox, oz);
      if (od > 6 || od < 0.01) continue;
      const ahead = (ox * dx + oz * dz) / od;
      if (ahead < -0.2) continue;
      const w = ((6 - od) / 6) * 1.4;
      // ke samping menjauhi lawan
      const side = ox * -dz + oz * dx > 0 ? -1 : 1;
      ax += -dz * side * w - (ox / od) * w * 0.3;
      az += dx * side * w - (oz / od) * w * 0.3;
    }
    // jangan keluar lapangan
    if (Math.abs(m.z) > this.hw - 2.5) az -= Math.sign(m.z) * 1.2;
    const al = Math.hypot(ax, az) || 1;
    m.wx = ax / al;
    m.wz = az / al;
    m.wSprint = near.d > 3 && m.stamina > 0.3;
  }

  private bestOption(m: Man) {
    const t = m.team;
    const opp = this.other(t);
    const myAx = (m.x * t.dir) / this.hl;
    let best: { q: Man; score: number; kind: 'ground' | 'lob' | 'through' } | null = null;
    for (const q of t.men) {
      if (q === m || q.stun > 0) continue;
      const d = Math.hypot(q.x - m.x, q.z - m.z);
      if (d < 4 || d > this.L * 0.55) continue;
      let open = 9, lane = 9;
      for (const o of opp.men) {
        open = Math.min(open, Math.hypot(o.x - q.x, o.z - q.z));
        lane = Math.min(lane, segDist(o.x, o.z, m.x, m.z, q.x, q.z));
      }
      const prog = (q.x * t.dir) / this.hl - myAx;
      let score = prog * 1.1 + (Math.min(open, 8) / 8) * 0.6 + (Math.min(lane, 3) / 3) * 0.7 - (q.gk ? 0.9 : 0) - (d > 32 ? 0.3 : 0);
      let kind: 'ground' | 'lob' | 'through' = 'ground';
      if (lane < 1.1) {
        if (d > 14) {
          kind = 'lob';
          score += 0.35;
        } else score -= 0.6;
      }
      if (q.slot.role === 'FW' && prog > 0.1 && open > 4 && lane > 1.5 && (q.x * t.dir) / this.hl < 0.75) {
        kind = 'through';
        score += 0.15;
      }
      if (!best || score > best.score) best = { q, score, kind };
    }
    return best;
  }

  private keeper(m: Man, dt: number) {
    const t = m.team, b = this.ball;
    const gx = -t.dir * this.hl;
    if (m.act === ACT.dive) return;
    if (b.owner === m) {
      m.holdT += dt;
      m.wx = m.wz = 0;
      m.lookX = 0;
      m.lookZ = 0;
      if (this.phase !== 'restart' && m.holdT > 1.4 + Math.random() * 0.4) {
        const opt = this.bestOption(m);
        if (opt && opt.q.slot.role !== 'FW' && Math.random() < 0.6) {
          const dx = opt.q.x - m.x, dz = opt.q.z - m.z, dl = Math.hypot(dx, dz) || 1;
          this.pass(m, Math.hypot(dx, dz) > 22 ? 'lob' : 'ground', dx / dl, dz / dl, opt.q);
        } else {
          const fw = t.men.filter((q) => q.slot.role !== 'DF' && !q.gk);
          const q = fw[(Math.random() * fw.length) | 0];
          this.pass(m, 'lob', 0, 0, q);
        }
      }
      return;
    }
    // tembakan mengarah ke gawang?
    if (!b.owner && this.phase === 'play' && b.vx * -t.dir > 4 && m.reacted !== b.kickId) {
      // bidang tempat kiper berdiri (atau garis gawang bila bola sudah melewatinya)
      const plane = (b.x - m.x) * t.dir > 0.3 ? m.x : gx + t.dir * 0.3;
      const tt = (plane - b.x) / b.vx;
      if (tt > 0 && tt < 1.6) {
        const pz = b.z + b.vz * tt, py = b.y + b.vy * tt - 0.5 * G * tt * tt;
        if (Math.abs(pz) < this.GW / 2 + 0.9 && py < this.GH + 0.7) {
          this.saveAttempt(m, tt, pz, Math.max(R, py));
          return;
        }
      }
    }
    const bx = b.x, bz = b.z;
    // bola lepas di kotak penalti sendiri dan kiper paling cepat: sergap
    if (!b.owner && this.phase === 'play' && this.inBox(t, bx, bz) && Math.hypot(b.vx, b.vz) < 12) {
      const myT = Math.hypot(bx - m.x, bz - m.z) / 7;
      let oppT = 99;
      for (const o of this.other(t).men) oppT = Math.min(oppT, Math.hypot(bx - o.x, bz - o.z) / 7);
      if (myT < oppT + 0.15) {
        this.chase(m, true);
        return;
      }
    }
    // satu lawan satu: lawan membawa bola di kotak penalti, maju menutup sudut dan menyergap
    const o = b.owner;
    if (o && o.team !== t && this.inBox(t, o.x, o.z)) {
      const dO = Math.hypot(o.x - m.x, o.z - m.z);
      if (dO < 1.2 && m.tackleCool <= 0) {
        m.tackleCool = 0.5;
        if (Math.random() < 0.35 + t.skill * 0.25) {
          this.gain(m, false);
          return;
        }
      }
      if (Math.hypot(o.x - gx, o.z) < this.boxD * 0.9) {
        this.goTo(m, o.x, o.z, true, 0.3);
        return;
      }
    }
    const dG = Math.hypot(bx - gx, bz) || 1;
    const out = clamp(dG * 0.1, 0.5, 3.4);
    const tx = gx + ((bx - gx) / dG) * out;
    const tz = clamp((bz / dG) * out + bz * 0.04, -this.GW / 2 + 0.4, this.GW / 2 - 0.4);
    this.goTo(m, tx, tz, Math.hypot(tx - m.x, tz - m.z) > 3, 0.2);
  }

  private saveAttempt(m: Man, t: number, pz: number, py: number) {
    const b = this.ball;
    m.reacted = b.kickId;
    const skill = m.team.skill;
    const react = 0.1 + (1 - skill) * 0.16;
    const dz = pz - m.z;
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    if (Math.abs(dz) < 0.95 && py < 2.3) {
      // badan sudah di jalur bola: tangkap/tepis lewat sentuhan biasa
      m.wx = 0;
      m.wz = Math.sign(dz) * Math.min(1, Math.abs(dz));
      if (Math.random() > 0.8 + skill * 0.17 - (sp > 28 ? 0.15 : 0)) m.letGo = b.kickId;
      return;
    }
    const need = Math.abs(dz) - 0.55;
    const tt = t - react;
    const reach = need <= 2.7 && tt > 0.05 && need / tt < 10;
    let p = (0.58 + 0.38 * skill) * (1 - clamp((sp - 20) / 40, 0, 0.45)) * (need > 1.9 ? 0.7 : 1) * (py > this.GH - 0.4 ? 0.75 : 1);
    if (this.demo) p *= 0.85;
    m.saveOk = reach && Math.random() < p;
    m.act = ACT.dive;
    m.actT = 0;
    m.actDur = 1.35;
    m.dive = Math.sign(dz) || 1;
    const lat = Math.min(8.5, need / Math.max(0.18, tt) + 0.5);
    m.vx = 0;
    m.vz = m.dive * lat;
    m.vy = py > 1.3 ? 3.6 : py > 0.7 ? 2.2 : 1.1;
    m.face = m.team.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  private restartAI(m: Man) {
    const rs = this.rs!, b = this.ball, t = m.team;
    if (rs.taker === m) {
      m.wx = m.wz = 0;
      return;
    }
    const att = rs.team === t;
    if (rs.kind === 'kickoff') {
      m.wx = m.wz = 0;
      return;
    }
    if (rs.kind === 'corner') {
      if (att) {
        if (Number.isNaN(m.spotX)) {
          const ax = 0.72 + Math.random() * 0.22;
          const az = (Math.random() * 2 - 1) * 0.36;
          m.spotX = ax * t.dir * this.hl;
          m.spotZ = az * this.hw;
        }
        if (m.slot.role === 'DF' && m.i % 2 === 1) {
          const [hx, hz] = this.shape(m, true);
          this.goTo(m, hx, hz, true);
        } else this.goTo(m, m.spotX, m.spotZ, true);
        return;
      }
      // bertahan saat sepak pojok: jaga lawan di kotak penalti
      const opp = this.other(t);
      let mk: Man | null = null, md = 1e9;
      for (const o of opp.men) {
        if (o.gk || o === rs.taker || Number.isNaN(o.spotX)) continue;
        const taken = t.men.some((q) => q !== m && (q as any)._mark === o);
        if (taken) continue;
        const d = Math.hypot(o.spotX - m.x, o.spotZ - m.z);
        if (d < md) { md = d; mk = o; }
      }
      (m as any)._mark = mk;
      if (mk) {
        const gx = -t.dir * this.hl;
        this.goTo(m, mk.spotX * 0.85 + gx * 0.15, mk.spotZ * 0.9, true);
      } else {
        const [hx, hz] = this.shape(m, false);
        this.goTo(m, hx, hz, true);
      }
      return;
    }
    const [hx, hz] = this.shape(m, att);
    const dB = Math.hypot(hx - b.x, hz - b.z);
    if (!att && dB < 5) {
      const ux = hx - b.x, uz = hz - b.z, ul = dB || 1;
      this.goTo(m, b.x + (ux / ul) * 5, b.z + (uz / ul) * 5, false);
    } else this.goTo(m, hx, hz, Math.hypot(hx - m.x, hz - m.z) > 8);
  }

  private celebrateAI(m: Man, dt: number) {
    const s = this.scorer;
    m.wSprint = false;
    if (this.phase === 'end') {
      const won = this.teams[0].score === this.teams[1].score ? null : this.teams[0].score > this.teams[1].score ? this.teams[0] : this.teams[1];
      if (m.act !== ACT.cheer && m.act !== ACT.sad && this.phaseT > 0.4) {
        m.act = won === m.team ? ACT.cheer : ACT.sad;
        m.actT = Math.random();
        m.actDur = 999;
      }
      m.wx = m.wz = 0;
      return;
    }
    if (!s) return;
    if (m === s) {
      // lari ke pojok lapangan
      const cx = Math.sign(this.ball.x || 1) * (this.hl - 3), cz = this.hw - 3;
      this.goTo(m, cx, cz, true, 1.5);
      if (Math.hypot(cx - m.x, cz - m.z) < 2 && m.act !== ACT.cheer) {
        m.act = ACT.cheer;
        m.actT = 0;
        m.actDur = 999;
      }
    } else if (m.team === s.team && !m.gk) {
      this.goTo(m, s.x - 1.2 + (m.i % 3) * 1.2, s.z - 1.5 - (m.i % 2) * 1.2, true, 1.6);
    } else {
      m.wx *= 1 - Math.min(1, dt * 3);
      m.wz *= 1 - Math.min(1, dt * 3);
      if (m.team !== s.team && m.act === ACT.run && this.phaseT > 0.6 && Math.random() < dt) {
        m.act = ACT.sad;
        m.actT = 0;
        m.actDur = 3;
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------- gerakan
  private move(m: Man, dt: number) {
    m.kickCool = Math.max(0, m.kickCool - dt);
    m.actT += dt;
    if ((m.act === ACT.kick || m.act === ACT.tackle || m.act === ACT.throw || m.act === ACT.sad) && m.actT >= m.actDur) m.act = ACT.run;
    if (m.act === ACT.hold && this.ball.owner !== m) m.act = ACT.run;
    if (m.act === ACT.slide) {
      const k = m.actT < 0.6 ? 1.7 : 12;
      m.vx *= 1 - Math.min(1, k * dt);
      m.vz *= 1 - Math.min(1, k * dt);
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      if (m.actT < 0.6) this.slideHit(m);
      if (m.actT >= m.actDur) m.act = ACT.run;
      this.bound(m);
      return;
    }
    if (m.act === ACT.dive) {
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      m.y += m.vy * dt;
      m.vy -= G * dt;
      if (m.y <= 0) {
        m.y = 0;
        m.vy = 0;
        m.vz *= 1 - Math.min(1, dt * 7);
      }
      this.diveHit(m);
      if (m.actT >= m.actDur) {
        m.act = ACT.run;
        m.y = 0;
      }
      this.bound(m);
      return;
    }
    if (m.act === ACT.fall) {
      m.vx *= 1 - Math.min(1, dt * 5);
      m.vz *= 1 - Math.min(1, dt * 5);
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      if (m.actT >= m.actDur) m.act = ACT.run;
      return;
    }
    if (m.stun > 0) {
      m.stun -= dt;
      m.vx *= 1 - Math.min(1, dt * 7);
      m.vz *= 1 - Math.min(1, dt * 7);
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      this.bound(m);
      return;
    }
    let wx = m.wx, wz = m.wz;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const has = this.ball.owner === m;
    const sprint = m.wSprint && m.stamina > 0.08;
    let vmax = sprint ? (has ? 7.7 : 8.6) : has ? 5.9 : 6.3;
    if (!m.pilot) vmax *= 0.9 + 0.1 * m.team.skill;
    if (this.phase === 'goal' || this.phase === 'end') vmax *= 0.85;
    if (this.rs && this.phase === 'restart' && this.rs.taker === m) vmax = 0;
    if (m.act === ACT.cheer || m.act === ACT.sad) vmax = this.phase === 'goal' && m === this.scorer ? vmax : 0;
    const tx = wx * vmax, tz = wz * vmax;
    const acc = (wl > 0.1 ? 26 : 34) * dt;
    let dvx = tx - m.vx, dvz = tz - m.vz;
    const dl = Math.hypot(dvx, dvz);
    if (dl > acc) { dvx *= acc / dl; dvz *= acc / dl; }
    m.vx += dvx;
    m.vz += dvz;
    const sp = Math.hypot(m.vx, m.vz);
    let want = NaN;
    if (sp > 0.6) want = Math.atan2(m.vx, m.vz);
    else if (!Number.isNaN(m.lookX)) want = Math.atan2(m.lookX - m.x, m.lookZ - m.z);
    if (!Number.isNaN(want)) {
      const rate = (has ? 9 : 12) * dt;
      m.face += clamp(angDiff(m.face, want), -rate, rate);
    }
    m.x += m.vx * dt;
    m.z += m.vz * dt;
    m.run += sp * dt * 1.45;
    m.stamina = clamp(m.stamina + (sprint && sp > 6 ? -0.07 : 0.05) * dt, 0, 1);
    this.bound(m);
  }

  private bound(m: Man) {
    m.x = clamp(m.x, -this.hl - 3.5, this.hl + 3.5);
    m.z = clamp(m.z, -this.hw - 3, this.hw + 3);
  }

  private separate() {
    const ms = this.men;
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      if (a.act === ACT.dive) continue;
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        if (b.act === ACT.dive) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.64 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = (0.8 - d) / 2;
        const ux = dx / d, uz = dz / d;
        a.x -= ux * push;
        a.z -= uz * push;
        b.x += ux * push;
        b.z += uz * push;
      }
    }
  }

  private slideHit(m: Man) {
    const b = this.ball;
    const fx = m.x + Math.sin(m.face) * 0.75, fz = m.z + Math.cos(m.face) * 0.75;
    if (!b.held && !b.fixed && b.y < 0.7 && Math.hypot(b.x - fx, b.z - fz) < 0.95 && (!b.owner || b.owner.team !== m.team) && m.kickCool <= 0) {
      const o = b.owner;
      if (o) {
        o.stun = 0.5;
        o.kickCool = 0.6;
        if (o.pilot) this.ev.buzz(o.pilot, 90);
      }
      b.owner = null;
      b.passTo = null;
      const sp = Math.hypot(m.vx, m.vz);
      b.vx = Math.sin(m.face) * (4 + sp * 0.4) + gauss() * 1.5;
      b.vz = Math.cos(m.face) * (4 + sp * 0.4) + gauss() * 1.5;
      b.vy = 1;
      b.last = m;
      m.kickCool = 0.2;
      m.team.st.tackles++;
      this.ev.tackle();
    }
    for (const o of this.other(m.team).men) {
      if (o.act === ACT.fall || o.gk) continue;
      if (Math.hypot(o.x - fx, o.z - fz) < 0.75) {
        o.act = ACT.fall;
        o.actT = 0;
        o.actDur = 1.4;
        o.vx = m.vx * 0.3;
        o.vz = m.vz * 0.3;
        if (o.pilot) this.ev.buzz(o.pilot, 120);
        if (b.owner === o) {
          b.owner = null;
          b.vx = o.vx + gauss();
          b.vz = o.vz + gauss();
          b.last = m;
        }
      }
    }
  }

  private diveHit(m: Man) {
    const b = this.ball;
    if (!m.saveOk || b.owner || m.actT > 0.9) return;
    // tangan: badan rebah ke samping, jangkauan sampai ~1,9 m dari kaki
    const hz = m.z + m.dive * 0.9, hy = m.y + 0.5;
    const dx = b.x - m.x, dz = b.z - hz, dy = b.y - hy;
    if (Math.abs(dx) < 0.7 && Math.abs(dz) < 1.1 && Math.abs(dy) < 1.0) this.save(m);
  }

  private save(m: Man) {
    const b = this.ball;
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    m.saveOk = false;
    if (b.shotBy && b.shotBy.team !== m.team) b.shotBy.team.st.onTarget++;
    b.shotBy = null;
    if (sp < 17 && Math.random() < 0.7) {
      this.gain(m, false);
      b.held = true;
      m.act = m.act === ACT.dive ? m.act : ACT.hold;
    } else {
      // tepis ke samping gawang
      const out = m.team.dir;
      b.vx = Math.abs(b.vx) * 0.25 * out + out * 2;
      b.vz = (m.dive || Math.sign(b.vz) || 1) * (3 + Math.random() * 4);
      b.vy = 2.5 + Math.random() * 3;
      b.spin = 0;
      b.last = m;
      m.kickCool = 0.5;
    }
    this.ev.save();
  }

  // --------------------------------------------------------------------------------------------------------- bola
  private ballStep(dt: number) {
    const b = this.ball;
    const o = b.owner;
    if (o) {
      if (b.fixed) {
        b.vx = b.vy = b.vz = 0;
        if (this.rs?.kind === 'throw') {
          b.x = o.x + Math.sin(o.face) * 0.1;
          b.z = o.z + Math.cos(o.face) * 0.1;
          b.y = 2.15;
        }
        return;
      }
      if (b.held) {
        const k = o.act === ACT.dive ? 0.9 : 0.35;
        b.x = o.x + (o.act === ACT.dive ? 0 : Math.sin(o.face) * k);
        b.z = o.z + (o.act === ACT.dive ? o.dive * 0.9 : Math.cos(o.face) * k);
        b.y = o.act === ACT.dive ? o.y + 0.5 : 1.05;
        b.vx = o.vx;
        b.vz = o.vz;
        b.vy = 0;
        if (o.act === ACT.run) o.act = ACT.hold;
        return;
      }
      // menggiring: bola sedikit di depan kaki, maju-mundur mengikuti langkah
      const sp = o.speed;
      const ahead = 0.5 + Math.min(0.45, sp * 0.05) + Math.sin(o.run * Math.PI) * Math.min(0.18, sp * 0.03);
      const tx = o.x + Math.sin(o.face) * ahead, tz = o.z + Math.cos(o.face) * ahead;
      const k = 1 - Math.exp(-dt * 22);
      const nx = b.x + (tx - b.x) * k, nz = b.z + (tz - b.z) * k;
      b.vx = (nx - b.x) / dt;
      b.vz = (nz - b.z) / dt;
      b.x = nx;
      b.z = nz;
      b.y = R;
      b.vy = 0;
      return;
    }
    if (b.fixed) return;
    // efek putar (melengkung)
    const hs = Math.hypot(b.vx, b.vz);
    if (b.spin && hs > 1 && b.y > R + 0.02) {
      b.vx += (-b.vz / hs) * b.spin * dt;
      b.vz += (b.vx / hs) * b.spin * dt;
    }
    b.spin *= 1 - Math.min(1, dt * 0.7);
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.y <= R) {
      b.y = R;
      if (b.vy < -1.6) {
        b.vy = -b.vy * 0.5;
        b.vx *= 0.78;
        b.vz *= 0.78;
      } else b.vy = 0;
    }
    if (b.y <= R + 0.005 && b.vy === 0) {
      const s = Math.hypot(b.vx, b.vz);
      if (s > 0) {
        const ns = Math.max(0, s - (FR_A * s + FR_B) * dt);
        b.vx *= ns / s;
        b.vz *= ns / s;
      }
    } else {
      b.vx *= 1 - 0.05 * dt;
      b.vz *= 1 - 0.05 * dt;
    }
    this.frame(b);
  }

  /** Tiang, mistar, dan jaring kedua gawang. */
  private frame(b: Ball) {
    const pr = 0.07, hl = this.hl, gw = this.GW / 2, gh = this.GH, depth = 1.9;
    for (const sx of [-1, 1]) {
      const px = sx * hl;
      for (const pz of [-gw, gw]) {
        const dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz);
        if (d < R + pr && b.y < gh + pr) {
          const nx = dx / (d || 1), nz = dz / (d || 1);
          b.x = px + nx * (R + pr);
          b.z = pz + nz * (R + pr);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.6 * vn * nx;
            b.vz -= 1.6 * vn * nz;
            if (vn < -4) this.ev.post();
          }
        }
      }
      if (Math.abs(b.z) < gw) {
        const dx = b.x - px, dy = b.y - gh, d = Math.hypot(dx, dy);
        if (d < R + pr) {
          const nx = dx / (d || 1), ny = dy / (d || 1);
          b.x = px + nx * (R + pr);
          b.y = gh + ny * (R + pr);
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= 1.6 * vn * nx;
            b.vy -= 1.6 * vn * ny;
            if (vn < -4) this.ev.post();
          }
        }
      }
      // di dalam gawang: jaring menahan bola
      if (sx * b.x > hl && Math.abs(b.z) < gw + 0.3 && b.y < gh + 0.2 && sx * b.x < hl + depth + 0.5) {
        const inside = Math.abs(b.z) < gw && b.y < gh;
        if (inside || this.phase === 'goal') {
          if (sx * b.x > hl + depth - R) {
            b.x = sx * (hl + depth - R);
            if (sx * b.vx > 0) {
              if (!b.netHit && Math.abs(b.vx) > 3) this.ev.net();
              b.netHit = true;
              b.vx *= -0.12;
              b.vz *= 0.5;
              b.vy *= 0.4;
            }
          }
          if (Math.abs(b.z) > gw - R) {
            b.z = Math.sign(b.z) * (gw - R);
            b.vz *= -0.2;
          }
          if (b.y > gh - R) {
            b.y = gh - R;
            if (b.vy > 0) b.vy *= -0.2;
          }
        }
      }
    }
  }

  /** Bola lepas menyentuh pemain: dikuasai, ditangkap kiper, atau memantul. */
  private touches() {
    const b = this.ball;
    if (b.owner || b.fixed) return;
    let best: Man | null = null, bd = 1e9;
    for (const m of this.men) {
      if (m.stun > 0 || m.kickCool > 0 || m.act === ACT.slide || m.act === ACT.fall || m.act === ACT.dive) continue;
      const gkHands = m.gk && this.inBox(m.team, m.x, m.z);
      const reach = gkHands ? 1.25 : 0.85;
      // umpan untuknya boleh dikontrol dada / kepala
      if (b.y > (gkHands ? 2.55 : b.passTo === m ? 1.9 : 1.3)) continue;
      const d = Math.hypot(b.x - m.x, b.z - m.z);
      if (d < reach && d < bd) { bd = d; best = m; }
    }
    if (!best) return;
    const m = best;
    const rel = Math.hypot(b.vx - m.vx, b.vz - m.vz);
    if (m.gk && this.inBox(m.team, m.x, m.z)) {
      // tembakan yang sudah diputuskan lolos tidak ditangkap
      if (m.letGo === b.kickId) return;
      if (b.shotBy && b.shotBy.team !== m.team) {
        this.save(m);
        return;
      }
      this.gain(m, false);
      b.held = true;
      return;
    }
    if (rel > 22 + (m.pilot ? 3 : m.team.skill * 4)) {
      // terlalu keras: memantul dari badan
      b.vx = -b.vx * 0.3 + gauss() * 2;
      b.vz = -b.vz * 0.3 + gauss() * 2;
      b.vy = Math.abs(b.vy) * 0.3 + 1;
      b.last = m;
      m.kickCool = 0.25;
      return;
    }
    this.gain(m, false);
  }

  private gain(m: Man, quick: boolean) {
    const b = this.ball;
    const prev = b.owner;
    if (b.passFrom && b.passFrom.team === m.team && b.passFrom !== m) b.passFrom.team.st.passOk++;
    if (b.shotBy && b.shotBy.team !== m.team && m.gk) {
      b.shotBy.team.st.onTarget++;
      this.ev.save();
    }
    b.passFrom = null;
    b.passTo = null;
    b.shotBy = null;
    b.owner = m;
    b.held = false;
    b.last = m;
    b.spin = 0;
    m.holdT = 0;
    m.think = quick ? 0 : 0.12 + Math.random() * 0.2;
    if (prev && prev !== m) prev.kickCool = 0.4;
    if (m.pilot) this.ev.buzz(m.pilot, 18);
  }

  // ------------------------------------------------------------------------------------------------------- aturan
  private rules() {
    const b = this.ball;
    const hl = this.hl, hw = this.hw;
    if (Math.abs(b.x) > hl + R) {
      const sx = Math.sign(b.x);
      const defTeam = this.teams.find((t) => -t.dir === sx)!;
      const attTeam = this.other(defTeam);
      if (Math.abs(b.z) < this.GW / 2 && b.y < this.GH) {
        this.scoreGoal(attTeam);
        return;
      }
      if (b.shotBy) {
        this.ev.miss();
        b.shotBy = null;
      }
      if (b.last && b.last.team === defTeam) this.startRestart('corner', attTeam, sx * hl, Math.sign(b.z || 1) * hw);
      else this.startRestart('goalkick', defTeam, sx * (hl - this.L * 0.055), Math.sign(b.z || 1) * Math.min(this.GW / 2 + 2, this.hw - 2));
      return;
    }
    if (Math.abs(b.z) > hw + R) {
      const t = b.last ? this.other(b.last.team) : this.teams[0];
      this.startRestart('throw', t, clamp(b.x, -hl + 1, hl - 1), Math.sign(b.z) * hw);
    }
  }

  private scoreGoal(t: Team) {
    const b = this.ball;
    const own = !!b.last && b.last.team !== t;
    const scorer = b.last;
    t.score++;
    if (b.shotBy && b.shotBy.team === t) t.st.onTarget++;
    this.goals.push({ side: t.side, name: scorer ? scorer.name : '', num: scorer?.num ?? 0, min: this.minute, own, pilot: scorer?.pilot?.key ?? null });
    if (scorer?.pilot && !own) scorer.pilot.goals++;
    this.goalMin = this.clock;
    this.scorer = own ? t.men.find((q) => q.slot.role === 'FW') ?? t.men[t.men.length - 1] : scorer;
    this.phase = 'goal';
    this.phaseT = 0;
    this.goalFrame = this.recN;
    b.shotBy = null;
    b.passTo = null;
    for (const p of this.pilots) {
      p.holdA = p.holdB = -1;
      this.ev.buzz(p, p.team === t ? [60, 50, 60, 50, 180] : 160);
    }
    this.ev.goal(t, scorer, own);
  }

  // ---------------------------------------------------------------------------------------------------- bola mati
  private kickoff(t: Team, first = false) {
    const b = this.ball;
    for (const team of this.teams) {
      const kick = team === t;
      let fwPlaced = 0;
      const ordered = [...team.men].sort((a, c) => c.slot.ax - a.slot.ax);
      for (const m of ordered) {
        let ax = Math.min(m.slot.ax * 0.9, kick ? -0.04 : -0.22);
        let az = m.slot.az;
        if (kick && !m.gk && fwPlaced < 2) {
          ax = fwPlaced === 0 ? -0.012 : -0.1;
          az = fwPlaced === 0 ? 0.02 : -0.32;
          fwPlaced++;
        }
        m.x = ax * team.dir * this.hl;
        m.z = az * team.dir * this.hw;
        m.vx = m.vz = 0;
        m.face = team.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        m.act = ACT.run;
        m.stun = 0;
        m.y = 0;
        m.spotX = NaN;
      }
    }
    const taker = [...t.men].sort((a, c) => c.slot.ax - a.slot.ax).find((m) => !m.gk)!;
    b.x = 0;
    b.z = 0;
    b.y = R;
    b.vx = b.vy = b.vz = 0;
    this.rs = { kind: 'kickoff', team: t, x: 0, z: 0, t: first ? -1.2 : 0, taker, wait: 1.4 };
    taker.x = -t.dir * 0.45;
    taker.z = 0;
    b.owner = taker;
    b.fixed = true;
    b.held = false;
    b.last = taker;
    b.passTo = b.passFrom = b.shotBy = null;
    this.phase = 'restart';
    this.phaseT = 0;
    this.scorer = null;
    for (const p of t.pilots) {
      const near = p.team.pilots[0] === p;
      if (near) this.switchTo(p, taker);
    }
  }

  private startRestart(kind: Kind, t: Team, x: number, z: number) {
    const b = this.ball;
    let taker: Man;
    if (kind === 'goalkick') taker = t.men.find((m) => m.gk)!;
    else {
      taker = t.men[0];
      let bd = 1e9;
      for (const m of t.men) {
        if (m.gk) continue;
        const d = Math.hypot(m.x - x, m.z - z);
        if (d < bd) { bd = d; taker = m; }
      }
    }
    for (const m of this.men) {
      m.spotX = NaN;
      (m as any)._mark = null;
    }
    // pengambil langsung ke titik bola
    const inx = -Math.sign(x) || 1, inz = -Math.sign(z) || 1;
    if (kind === 'throw') {
      taker.x = x;
      taker.z = z + Math.sign(z) * 0.35;
      taker.face = Math.atan2(t.dir * 0.4, inz);
    } else if (kind === 'corner') {
      taker.x = x + Math.sign(x) * 0.6;
      taker.z = z + Math.sign(z) * 0.6;
      taker.face = Math.atan2(inx, inz);
    } else {
      taker.x = x - t.dir * 0.7;
      taker.z = z;
      taker.face = t.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    taker.vx = taker.vz = 0;
    taker.stun = 0;
    taker.act = kind === 'throw' ? ACT.throw : ACT.run;
    taker.actT = 1;
    taker.actDur = 99;
    taker.lookX = taker.x + Math.sin(taker.face) * 10;
    taker.lookZ = taker.z + Math.cos(taker.face) * 10;
    b.x = kind === 'corner' ? x - Math.sign(x) * 0.4 : x;
    b.z = kind === 'corner' ? z - Math.sign(z) * 0.4 : z;
    b.y = R;
    b.vx = b.vy = b.vz = 0;
    b.owner = taker;
    b.fixed = true;
    b.held = false;
    b.spin = 0;
    b.passTo = b.passFrom = null;
    this.rs = { kind, team: t, x, z, t: 0, taker, wait: kind === 'corner' ? 2 : 1.1 + Math.random() * 0.6 };
    this.phase = 'restart';
    this.phaseT = 0;
    for (const p of this.pilots) p.holdA = p.holdB = -1;
    const pl = t.pilots[0];
    if (pl && kind !== 'goalkick') this.switchTo(pl, taker);
    this.ev.whistle('short');
    this.ev.msg(kind === 'throw' ? L('Lemparan ke dalam', 'Throw-in') : kind === 'corner' ? L('Tendangan sudut', 'Corner kick') : L('Tendangan gawang', 'Goal kick'), t.def.name);
  }

  private restartStep(dt: number) {
    const rs = this.rs!;
    rs.t += dt;
    const m = rs.taker;
    const b = this.ball;
    if (b.owner !== m) {
      this.toPlay();
      return;
    }
    if (rs.kind === 'kickoff' && rs.t > 0 && rs.t - dt <= 0) this.ev.whistle('short');
    if (rs.kind !== 'kickoff' && rs.kind !== 'throw') {
      // bola diam di titik; pengambil menghadap arah bidikan
      b.x = rs.kind === 'corner' ? rs.x - Math.sign(rs.x) * 0.4 : rs.x;
      b.z = rs.kind === 'corner' ? rs.z - Math.sign(rs.z) * 0.4 : rs.z;
    }
    const human = !!m.pilot;
    if (human && rs.t < 9) return;
    if (rs.t < rs.wait) return;
    const t = rs.team;
    if (rs.kind === 'kickoff') {
      const mate = t.men.filter((q) => q !== m && !q.gk).sort((a, c) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(c.x - m.x, c.z - m.z))[0];
      const dx = mate.x - m.x, dz = mate.z - m.z, dl = Math.hypot(dx, dz) || 1;
      this.pass(m, 'ground', dx / dl, dz / dl, mate);
    } else if (rs.kind === 'corner') {
      const box = t.men.filter((q) => q !== m && !q.gk && !Number.isNaN(q.spotX));
      if (box.length && Math.random() < 0.78) this.pass(m, 'lob', 0, 0, box[(Math.random() * box.length) | 0]);
      else {
        const opt = this.bestOption(m);
        this.pass(m, 'ground', 0, 0, opt ? opt.q : null);
      }
    } else if (rs.kind === 'goalkick') {
      const opt = this.bestOption(m);
      if (opt && Math.random() < 0.45) this.pass(m, 'ground', 0, 0, opt.q);
      else {
        const far = t.men.filter((q) => q.slot.role !== 'DF' && !q.gk);
        this.pass(m, 'lob', 0, 0, far[(Math.random() * far.length) | 0]);
      }
    } else {
      // lemparan: kawan terdekat yang tidak dijaga
      let best: Man | null = null, bs = -1e9;
      for (const q of t.men) {
        if (q === m || q.gk) continue;
        const d = Math.hypot(q.x - m.x, q.z - m.z);
        if (d > 18) continue;
        let open = 9;
        for (const o of this.other(t).men) open = Math.min(open, Math.hypot(o.x - q.x, o.z - q.z));
        const sc = open - d * 0.15 + ((q.x - m.x) * t.dir) * 0.05;
        if (sc > bs) { bs = sc; best = q; }
      }
      this.pass(m, 'lob', 0, 0, best);
    }
  }

  private toPlay() {
    const rs = this.rs;
    if (rs && rs.taker.act === ACT.throw && rs.taker.actDur > 50) rs.taker.act = ACT.run;
    this.phase = 'play';
    this.phaseT = 0;
    this.rs = null;
    for (const m of this.men) {
      m.spotX = NaN;
    }
  }

  private toHalf() {
    this.phase = 'half';
    this.phaseT = 0;
    this.ball.owner = null;
    this.ev.whistle('long');
    this.ev.msg(L('Babak pertama selesai', 'End of the first half'), `${this.teams[0].def.abbr} ${this.teams[0].score} - ${this.teams[1].score} ${this.teams[1].def.abbr}`);
    this.ev.half();
  }
  private secondHalf() {
    this.half = 2;
    this.clock = 2700;
    for (const t of this.teams) t.dir = t.dir === 1 ? -1 : 1;
    this.kickoff(this.teams[this.firstKick === 0 ? 1 : 0]);
    this.ev.msg(L('Babak kedua', 'Second half'), L('Tim bertukar sisi lapangan', 'The teams switch ends'));
  }
  private toEnd() {
    this.phase = 'end';
    this.phaseT = 0;
    this.clock = 5400;
    this.ev.whistle('end');
    this.ev.end();
  }

  // ------------------------------------------------------------------------------------------------ tayangan ulang
  private record(dt: number) {
    this.recAcc += dt;
    if (this.recAcc < FRAME_DT) return;
    this.recAcc -= FRAME_DT;
    if (this.recAcc > FRAME_DT) this.recAcc = 0;
    const o = (this.recN % FRAMES) * this.stride;
    this.snapshot(this.rec, o);
    this.recN++;
  }

  /** Tulis pose semua pemain + bola ke arr mulai indeks o (urutan: per pemain 9 angka, lalu bola x,y,z). */
  snapshot(arr: Float32Array, o = 0) {
    for (const m of this.men) {
      arr[o++] = m.x;
      arr[o++] = m.z;
      arr[o++] = m.face;
      arr[o++] = m.y;
      arr[o++] = m.run;
      arr[o++] = Math.min(1, m.speed / 8.6);
      arr[o++] = m.act;
      arr[o++] = m.actT;
      arr[o++] = m.dive;
    }
    const b = this.ball;
    arr[o++] = b.x;
    arr[o++] = b.y;
    arr[o++] = b.z;
  }

  private startReplay() {
    // mundur dihitung dari frame gol (bukan dari rekaman terakhir), supaya indeks tidak pernah negatif atau
    // menimpa bagian ring buffer yang sudah tertulis ulang
    const after = Math.max(1, Math.min(this.recN - this.goalFrame, 30));
    const back = Math.min(this.goalFrame - 1, FRAMES - after - 2, 150);
    if (back < 30) {
      this.endReplay();
      return;
    }
    this.replayFrom = this.goalFrame - back;
    this.replayLen = (back + after - 1) * FRAME_DT;
    this.replayT = 0;
    this.phase = 'replay';
    this.phaseT = 0;
  }
  skipReplay() {
    if (this.phase === 'replay') this.endReplay();
    else if (this.phase === 'goal' && this.phaseT > 1) this.startReplay();
  }
  private endReplay() {
    const conceded = this.goals.length ? this.other(this.teams[this.goals[this.goals.length - 1].side]) : this.teams[0];
    if (this.clock >= (this.half === 1 ? 2700 : 5400)) {
      this.kickoff(conceded);
      if (this.half === 1) this.toHalf();
      else this.toEnd();
      return;
    }
    this.kickoff(conceded);
  }
  /** Pose tayangan ulang (interpolasi antar-rekaman) ke arr. */
  replayFrame(arr: Float32Array) {
    const f = this.replayT / FRAME_DT;
    const i0 = Math.floor(f), k = f - i0;
    const a = ((this.replayFrom + i0) % FRAMES) * this.stride;
    const c = ((this.replayFrom + Math.min(i0 + 1, Math.round(this.replayLen / FRAME_DT))) % FRAMES) * this.stride;
    const r = this.rec;
    for (let m = 0; m < this.men.length; m++) {
      const o = m * 9;
      arr[o] = r[a + o] + (r[c + o] - r[a + o]) * k;
      arr[o + 1] = r[a + o + 1] + (r[c + o + 1] - r[a + o + 1]) * k;
      arr[o + 2] = r[a + o + 2] + angDiff(r[a + o + 2], r[c + o + 2]) * k;
      arr[o + 3] = r[a + o + 3] + (r[c + o + 3] - r[a + o + 3]) * k;
      arr[o + 4] = r[a + o + 4] + (r[c + o + 4] - r[a + o + 4]) * k;
      arr[o + 5] = r[a + o + 5];
      arr[o + 6] = r[a + o + 6];
      arr[o + 7] = r[a + o + 7] + FRAME_DT * k;
      arr[o + 8] = r[a + o + 8];
    }
    const o = this.men.length * 9;
    for (let j = 0; j < 3; j++) arr[o + j] = r[a + o + j] + (r[c + o + j] - r[a + o + j]) * k;
  }
}
