// Pesta Papan: permainan papan raksasa di taman kota. Semua pemain melempar dadu bersamaan, lalu bidak (pemain 3D)
// melompat petak demi petak di jalur batu. Petak biru +3 koin, merah -3 koin, hijau = kejadian acak. Lewati bintang
// dengan 10 koin untuk membelinya. Tiap akhir putaran ada mini-game (game Party Kit lain dalam versi singkat) yang
// memberi koin. Bintang terbanyak menang (seri: koin terbanyak).
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { Person, outfitFor } from '../person';
import { house, lampPost, skyDome, tree } from '../props';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { blob, cached, cnv, concrete, glow, grass, labelSprite, pool, toTex } from '../tex';
import { chipsHtml } from '../arena';
import { LOADERS } from '../registry';
import { clamp, pick, rand, rankBy, shuffle, type GameCtx, type KitDef, type KitGame, type KPlayer, type Result } from '../types';

type TileK = 'blue' | 'red' | 'event' | 'start';
type Phase = 'intro' | 'roll' | 'move' | 'land' | 'loading' | 'mini' | 'standings';

const NT = 28;
const MINIS: { slug: string; name: string; teams?: boolean; min: number; max: number }[] = [
  { slug: 'bom-oper', name: L('Bom Oper', 'Hot Bomb'), min: 2, max: 16 },
  { slug: 'sumo-bakpao', name: L('Arena Sumo Bakpao', 'Bun Sumo'), min: 2, max: 8 },
  { slug: 'lantai-panas', name: L('Lantai Panas', 'Floor Is Lava'), min: 2, max: 12 },
  { slug: 'tarik-tambang', name: L('Tarik Tambang', 'Tug of War'), teams: true, min: 2, max: 16 },
  { slug: 'lomba-17an', name: L('Lomba 17-an', 'Village Games'), min: 2, max: 12 },
  { slug: 'basket-jalanan', name: L('Basket Jalanan', 'Street Basketball'), teams: true, min: 2, max: 6 },
  { slug: 'tank-labirin', name: L('Tank Labirin', 'Maze Tanks'), min: 2, max: 8 },
  { slug: 'kuis-cepat', name: L('Kuis Cepat', 'Quick Quiz'), min: 2, max: 16 },
];
const PRIZE = [10, 6, 4, 2];

interface Piece {
  p: KPlayer;
  man: Person;
  at: number;
  steps: number;
  roll: number;
  coins: number;
  stars: number;
  die: THREE.Mesh;
  num: THREE.Sprite | null;
  hopT: number;
  cpuT: number;
}

function tileTex(k: TileK) {
  return cached(`tile|${k}`, () => {
    const [c, g] = cnv(256, 256);
    const col = { blue: '#1d5fd6', red: '#cf2027', event: '#169c45', start: '#f2f2ee' }[k];
    const gr = g.createRadialGradient(128, 110, 10, 128, 128, 128);
    gr.addColorStop(0, col);
    gr.addColorStop(1, '#0b0b10');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = col;
    g.beginPath();
    g.arc(128, 128, 112, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.65)';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(128, 128, 100, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = k === 'start' ? '#c81e1e' : '#fff';
    g.font = '900 96px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText({ blue: '+3', red: '−3', event: '?', start: 'GO' }[k], 128, 136);
    return toTex(c, false);
  });
}

function dieMats() {
  return [1, 6, 2, 5, 3, 4].map((n) => {
    const [c, g] = cnv(128, 128);
    g.fillStyle = '#f7f5ef';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = n === 1 ? '#c81e1e' : '#151515';
    const pip = (x: number, y: number) => {
      g.beginPath();
      g.arc(x, y, n === 1 ? 17 : 11, 0, Math.PI * 2);
      g.fill();
    };
    const P: Record<number, [number, number][]> = {
      1: [[64, 64]],
      2: [[34, 34], [94, 94]],
      3: [[30, 30], [64, 64], [98, 98]],
      4: [[34, 34], [94, 34], [34, 94], [94, 94]],
      5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]],
      6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]],
    };
    P[n].forEach(([x, y]) => pip(x, y));
    return new THREE.MeshStandardMaterial({ map: toTex(c, false), roughness: 0.35 });
  });
}

function starMesh() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.22 : 0.5;
    i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
  geo.center();
  return mesh(geo, new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 0.85, roughness: 0.25, emissive: '#7a4f00', emissiveIntensity: 0.35 }));
}

class Papan implements KitGame {
  private board = new THREE.Scene();
  private fc = new FollowCam(42);
  done = false;
  private ps: Piece[] = [];
  private tiles: { pos: THREE.Vector3; k: TileK }[] = [];
  private starAt = 10;
  private star: THREE.Mesh;
  private starGlow: THREE.Sprite;
  private phase: Phase = 'intro';
  private pt = 2;
  private round = 1;
  private rounds: number;
  private stepT = 0;
  private sub: KitGame | null = null;
  private subName = '';
  private fx: Burst;
  private t = 0;
  private dieMat = dieMats();
  private lastMini = '';

  get scene() {
    return this.sub ? this.sub.scene : this.board;
  }
  get cam() {
    return this.sub ? this.sub.cam : this.fc.cam;
  }

  constructor(private ctx: GameCtx) {
    const sc = this.board;
    const st = ctx.stage;
    skyDome(sc, '#3c7bd0', '#dbe9f2', '#9fb37c');
    sc.fog = new THREE.Fog('#d6e3e8', 30, 85);
    sc.environment = st.env('#7aa6d8', '#ecf1ea', '#5a6a40');
    st.lights(sc, { sky: '#eef6ff', ground: '#6a7a40', sun: '#fff0d6', sunI: 3.0, pos: [10, 18, 8], area: 13 });
    const gt = grass(31);
    gt.repeat.set(14, 14);
    sc.add(mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }), false));
    // jalur petak batu berbentuk lingkar
    const stone = new THREE.MeshStandardMaterial({ map: concrete('#a7a196', 41), roughness: 0.85 });
    const kinds: TileK[] = [];
    for (let i = 0; i < NT; i++) kinds.push(i === 0 ? 'start' : i % 7 === 3 ? 'event' : i % 5 === 2 ? 'red' : 'blue');
    for (let i = 0; i < NT; i++) {
      const a = (i / NT) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const pos = new THREE.Vector3(Math.sign(c) * Math.abs(c) ** 0.6 * 7.5, 0, Math.sign(s) * Math.abs(s) ** 0.6 * 4.6);
      const base = mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.16, 28), stone);
      base.position.copy(pos).setY(0.08);
      sc.add(base);
      const top = mesh(new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tileTex(kinds[i]), roughness: 0.35, metalness: 0.05 }), false);
      top.position.copy(pos).setY(0.165);
      sc.add(top);
      this.tiles.push({ pos, k: kinds[i] });
    }
    // air mancur di tengah taman
    const basin = mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.55, 40, 1, true), stone);
    basin.position.y = 0.27;
    sc.add(basin);
    const rimT = mesh(new THREE.TorusGeometry(2.25, 0.12, 10, 48).rotateX(Math.PI / 2), stone);
    rimT.position.y = 0.55;
    sc.add(rimT);
    const pt = pool(13);
    const water = mesh(new THREE.CircleGeometry(2.2, 40).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: pt, color: '#5fb6d9', roughness: 0.08, transmission: 0.3, clearcoat: 1 }), false);
    water.position.y = 0.45;
    sc.add(water);
    const col = mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 16), stone);
    col.position.y = 1.2;
    sc.add(col);
    const bowl = mesh(new THREE.CylinderGeometry(0.85, 0.3, 0.3, 24), stone);
    bowl.position.y = 2.0;
    sc.add(bowl);
    // pepohonan, rumah, lampu taman, bangku
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (Math.sin(a) > 0.2) continue; // sisi depan (ke arah kamera) dibiarkan terbuka agar papan terlihat
      const tr = tree(700 + i, 1.1 + (i % 3) * 0.25);
      tr.position.set(Math.cos(a) * 13, 0, Math.sin(a) * 9.5 - 1);
      sc.add(tr);
    }
    for (const [x, z, c, s] of [[-10, -16, '#e8d6b8', 1], [0, -18, '#d1dccf', 2], [11, -16, '#e9c8a3', 3]] as [number, number, string, number][]) {
      const h = house(7, 6, 6, c, 80 + s, s === 2);
      h.position.set(x, 0, z);
      sc.add(h);
    }
    for (const [x, z] of [[-9.5, 0], [9.5, 0], [0, -6.5], [0, 6.5]]) {
      const lp = lampPost(false);
      lp.position.set(x, 0, z);
      sc.add(lp);
    }
    this.star = starMesh();
    sc.add(this.star);
    this.starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: '#ffd86b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
    this.starGlow.scale.setScalar(2.2);
    sc.add(this.starGlow);
    this.fx = new Burst(sc);

    for (const p of ctx.players) {
      const man = new Person(outfitFor(p.color, p.idx * 3 + 1), p.idx * 5 + (p.cpu ? 11 : 2), st.quality.shadows, { scale: 0.85 });
      man.setTag(p.name, p.color);
      sc.add(man.root);
      const die = mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), this.dieMat as any);
      die.visible = false;
      sc.add(die);
      this.ps.push({ p, man, at: 0, steps: 0, roll: 0, coins: 10, stars: 0, die, num: null, hopT: 0, cpuT: rand(0.6, 2.2) });
    }
    this.rounds = ctx.opt('rounds') || 8;
    this.placeStar(true);
    this.layout(true);
    this.fc.set(new THREE.Vector3(0, 11, 12.5), new THREE.Vector3(0, 0, 0.5));
    if (!ctx.demo) ctx.flash(L('Pesta Papan dimulai!', 'Party Board begins!'), 'good', 2000);
    for (const u of this.ps) ctx.ui(u.p, { k: 'wait', text: L('Bersiap...', 'Get ready...') });
  }

  private placeStar(first = false) {
    const bad = (a: number) => a === 0 || (!first && a === this.starAt) || this.ps.some((u) => u.at === a);
    let at = first ? 10 : this.starAt;
    for (let k = 0; k < 40 && bad(at); k++) at = 1 + ((Math.random() * (NT - 1)) | 0);
    this.starAt = at;
  }

  /** Posisikan pemain yang berbagi petak agar tidak bertumpuk. */
  private layout(snap = false) {
    const by = new Map<number, Piece[]>();
    for (const u of this.ps) if (u.hopT <= 0) (by.get(u.at) ?? by.set(u.at, []).get(u.at)!).push(u);
    for (const [at, list] of by) {
      const c = this.tiles[at].pos;
      list.forEach((u, i) => {
        const n = list.length;
        const a = (i / n) * Math.PI * 2;
        const r = n > 1 ? 0.28 + n * 0.02 : 0;
        const tx = c.x + Math.cos(a) * r, tz = c.z + Math.sin(a) * r;
        const pos = u.man.root.position;
        if (snap) pos.set(tx, 0.16, tz);
        else {
          pos.x += (tx - pos.x) * 0.2;
          pos.z += (tz - pos.z) * 0.2;
          pos.y = 0.16;
        }
        // menghadap ke kamera / tengah papan
        u.man.root.rotation.y = Math.atan2(-c.x * 0.3, 8 - c.z * 0.3);
      });
    }
  }

  private startRoll() {
    this.phase = 'roll';
    this.pt = this.ctx.demo ? 1.2 : 12;
    for (const u of this.ps) {
      u.roll = 0;
      u.die.visible = true;
      if (u.num) {
        u.man.root.remove(u.num);
        u.num = null;
      }
      u.man.pose = 'idle';
      this.ctx.ui(u.p, { k: 'tap', btn: [L('LEMPAR DADU', 'ROLL DIE')], head: L(`Putaran ${this.round}/${this.rounds}`, `Round ${this.round}/${this.rounds}`), hint: L(`Koin ${u.coins} · Bintang ${u.stars}. Bintang seharga 10 koin.`, `Coins ${u.coins} · Stars ${u.stars}. A star costs 10 coins.`) });
    }
  }

  private doRoll(u: Piece) {
    if (u.roll) return;
    u.roll = 1 + ((Math.random() * 6) | 0);
    u.steps = u.roll;
    this.ctx.audio.dice();
    u.num = labelSprite(String(u.roll), u.p.color, 0.9);
    u.num.scale.set(0.5, 0.5, 1);
    u.num.position.y = 2.55;
    u.man.root.add(u.num);
    u.die.visible = false;
    this.ctx.ui(u.p, { k: 'info', title: L(`Dadu: ${u.roll}`, `You rolled ${u.roll}`), big: String(u.roll), tone: 'ok' });
  }

  onPad(p: KPlayer, m: any) {
    if (this.sub) return this.sub.onPad?.(p, m);
    if (m.t === 'tp' && this.phase === 'roll') {
      const u = this.ps.find((x) => x.p === p);
      if (u) this.doRoll(u);
    }
  }

  leave(p: KPlayer) {
    this.sub?.leave?.(p);
  }

  update(dt: number) {
    this.t += dt;
    if (this.sub) {
      this.sub.update(dt);
      if (this.sub.done) this.endMini();
      return;
    }
    const ctx = this.ctx;
    this.pt -= dt;
    switch (this.phase) {
      case 'intro':
        if (this.pt <= 0) this.startRoll();
        break;
      case 'roll':
        for (const u of this.ps) {
          if (u.roll) continue;
          u.die.position.copy(u.man.root.position).setY(2.45 + Math.sin(this.t * 4 + u.p.idx) * 0.08);
          u.die.rotation.x += dt * 7;
          u.die.rotation.y += dt * 5.3;
          if (u.p.cpu || ctx.demo) {
            u.cpuT -= dt;
            if (u.cpuT <= 0) {
              u.cpuT = rand(0.4, 1.6);
              this.doRoll(u);
            }
          }
        }
        if (this.pt <= 0) for (const u of this.ps) this.doRoll(u);
        if (this.ps.every((u) => u.roll)) {
          this.phase = 'move';
          this.pt = 0.8;
          this.stepT = 0.8;
        }
        break;
      case 'move': {
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = 0.34;
          let moving = false;
          for (const u of this.ps) {
            if (u.steps <= 0) continue;
            moving = true;
            u.at = (u.at + 1) % NT;
            u.steps--;
            u.hopT = 0.3;
            u.man.pose = 'hop';
            if (u.num) u.num.material.opacity = 0.4 + (u.steps / Math.max(1, u.roll)) * 0.6;
            if (u.at === this.starAt) this.tryStar(u);
            if (u.at === 0) {
              u.coins += 3;
              this.ctx.audio.coin();
            }
          }
          if (moving) ctx.audio.tick();
          else {
            this.phase = 'land';
            this.pt = ctx.demo ? 1.2 : 2.6;
            this.land();
          }
        }
        break;
      }
      case 'land':
        if (this.pt <= 0) {
          if (this.round >= this.rounds && !ctx.demo) {
            this.startMini(true);
          } else this.startMini(false);
        }
        break;
      case 'standings':
        if (this.pt <= 0) {
          if (this.round >= this.rounds && !ctx.demo) {
            this.done = true;
            return;
          }
          this.round = ctx.demo && this.round >= this.rounds ? 1 : this.round + 1;
          this.startRoll();
        }
        break;
    }
    // animasi lompat petak ke petak
    for (const u of this.ps) {
      if (u.hopT > 0) {
        u.hopT -= dt;
        const prev = this.tiles[(u.at + NT - 1) % NT].pos, cur = this.tiles[u.at].pos;
        const k = clamp(1 - u.hopT / 0.3, 0, 1);
        u.man.root.position.set(prev.x + (cur.x - prev.x) * k, 0.16 + Math.sin(k * Math.PI) * 0.45, prev.z + (cur.z - prev.z) * k);
        u.man.root.rotation.y = Math.atan2(cur.x - prev.x, cur.z - prev.z);
        u.man.speed = 0.8;
        if (u.hopT <= 0 && u.steps <= 0) u.man.pose = 'idle';
      } else u.man.speed = 0;
      u.man.update(dt);
    }
    this.layout();
    const sp = this.tiles[this.starAt].pos;
    this.star.position.set(sp.x, 1.35 + Math.sin(this.t * 2) * 0.12, sp.z);
    this.star.rotation.y += dt * 1.6;
    this.starGlow.position.copy(this.star.position);
    this.fx.update(dt);
    this.camera(dt);
    if (!ctx.demo) this.hud();
  }

  private tryStar(u: Piece) {
    if (u.coins >= 10) {
      u.coins -= 10;
      u.stars++;
      this.ctx.audio.good();
      this.ctx.audio.cheer();
      this.ctx.flash(L(`⭐ ${u.p.name} mendapat bintang!`, `⭐ ${u.p.name} gets a star!`), 'good', 2200);
      this.ctx.buzz(u.p, [60, 40, 60, 40, 200]);
      this.fx.emit(this.star.position, { n: 30, tex: glow(), color: '#ffd86b', speed: 2.5, up: 1.5, size: 0.18, life: 1.2, g: 3, blend: THREE.AdditiveBlending });
      u.man.pose = 'cheer';
      this.placeStar();
    } else if (!u.p.cpu) {
      this.ctx.flash(L(`${u.p.name} belum punya 10 koin untuk bintang`, `${u.p.name} needs 10 coins for the star`), '', 1500);
    }
  }

  private land() {
    const ctx = this.ctx;
    for (const u of this.ps) {
      const k = this.tiles[u.at].k;
      const at = u.man.root.position.clone().setY(1.2);
      if (k === 'blue') {
        u.coins += 3;
        ctx.audio.coin();
        this.fx.emit(at, { n: 8, tex: blob(), color: '#ffcf3f', speed: 1.2, up: 1.6, size: 0.1, life: 0.9, g: 5 });
      } else if (k === 'red') {
        u.coins = Math.max(0, u.coins - 3);
        u.man.pose = 'sad';
        this.fx.emit(at, { n: 8, tex: blob(), color: '#9b1c1c', speed: 1, up: 0.4, size: 0.08, life: 0.9, g: 5 });
      } else if (k === 'event') {
        const r = Math.random();
        const others = this.ps.filter((o) => o !== u);
        if (r < 0.3) {
          u.coins += 6;
          ctx.flash(L(`🎁 ${u.p.name} menemukan dompet: +6 koin`, `🎁 ${u.p.name} finds a wallet: +6 coins`), 'good', 2200);
          u.man.pose = 'cheer';
        } else if (r < 0.55 && others.length) {
          const o = pick(others);
          const tmp = u.coins;
          u.coins = o.coins;
          o.coins = tmp;
          ctx.flash(L(`🔄 ${u.p.name} bertukar koin dengan ${o.p.name}!`, `🔄 ${u.p.name} swaps coins with ${o.p.name}!`), '', 2400);
        } else if (r < 0.8) {
          u.coins = Math.max(0, u.coins - 5);
          ctx.flash(L(`🌧️ ${u.p.name} kehujanan dan jajan payung: -5 koin`, `🌧️ ${u.p.name} buys an umbrella in the rain: -5 coins`), 'bad', 2400);
          u.man.pose = 'sad';
        } else {
          u.at = this.starAt === 0 ? 1 : (this.starAt + NT - 1) % NT;
          ctx.flash(L(`🛵 ${u.p.name} naik ojek ke dekat bintang!`, `🛵 ${u.p.name} takes a scooter taxi near the star!`), 'good', 2400);
          ctx.audio.whoosh();
        }
      }
      ctx.ui(u.p, { k: 'info', title: L(`Koin ${u.coins} · Bintang ${u.stars}`, `Coins ${u.coins} · Stars ${u.stars}`), text: L('Lihat layar untuk mini-game berikutnya.', 'Watch the screen for the next mini-game.') });
    }
  }

  private startMini(_last: boolean) {
    const ctx = this.ctx;
    if (ctx.demo) {
      this.phase = 'standings';
      this.pt = 0.6;
      return;
    }
    const n = this.ps.length;
    const pool = MINIS.filter((m) => n >= m.min && n <= m.max && m.slug !== this.lastMini && LOADERS[m.slug]);
    if (!pool.length) {
      this.phase = 'standings';
      this.pt = 1;
      return;
    }
    const m = pick(pool);
    this.lastMini = m.slug;
    this.subName = m.name;
    this.phase = 'loading';
    if (m.teams) {
      // tim seimbang menurut peringkat saat ini
      const order = rankBy(this.ps, (u) => u.stars * 1000 + u.coins).map((r) => r.x);
      order.forEach((u, i) => (u.p.team = (i % 4 === 0 || i % 4 === 3 ? 0 : 1) as 0 | 1));
      if (n === 2) order.forEach((u, i) => (u.p.team = i as 0 | 1));
    }
    ctx.flash(L(`Mini-game: ${m.name}!`, `Mini-game: ${m.name}!`), 'good', 2200);
    ctx.audio.horn();
    for (const u of this.ps) ctx.ui(u.p, { k: 'info', title: L('Mini-game!', 'Mini-game!'), big: m.name, tone: 'hot' });
    LOADERS[m.slug]()
      .then((mod) => {
        if (this.done) return;
        setTimeout(() => {
          if (this.done) return;
          for (const u of this.ps) {
            u.man.root.visible = true;
            if (u.num) {
              u.man.root.remove(u.num);
              u.num = null;
            }
          }
          ctx.hud.innerHTML = '';
          const d = mod.default;
          this.sub = d.make({ ...ctx, mini: true, opt: (k: string) => d.opts.find((o) => o.k === k)?.d ?? 0 });
          this.phase = 'mini';
        }, 1600);
      })
      .catch((e) => {
        console.error(e);
        this.phase = 'standings';
        this.pt = 1;
      });
  }

  private endMini() {
    const sub = this.sub!;
    let res: Result | null = null;
    try {
      res = sub.results();
    } catch (e) {
      console.error(e);
    }
    sub.dispose();
    this.sub = null;
    this.ctx.hud.innerHTML = '';
    this.ctx.board.innerHTML = '';
    const lines: string[] = [];
    if (res) {
      for (const row of res.rows) {
        const u = this.ps.find((x) => x.p.key === row.p.key);
        if (!u) continue;
        const prize = res.coop ? (res.coop.win ? 6 : 2) : PRIZE[Math.min(PRIZE.length - 1, row.place - 1)];
        u.coins += prize;
        if (row.place === 1) lines.push(u.p.name);
        this.ctx.ui(u.p, { k: 'info', title: L(`+${prize} koin`, `+${prize} coins`), text: L(`Koin ${u.coins} · Bintang ${u.stars}`, `Coins ${u.coins} · Stars ${u.stars}`), tone: row.place === 1 ? 'ok' : undefined });
      }
    }
    this.ctx.audio.coin();
    this.ctx.flash(lines.length ? L(`Juara ${this.subName}: ${lines.join(', ')} (+10 koin)`, `${this.subName} winner: ${lines.join(', ')} (+10 coins)`) : this.subName, 'good', 2600);
    this.phase = 'standings';
    this.pt = 3.2;
    for (const u of this.ps) u.man.pose = 'idle';
  }

  private camera(dt: number) {
    if (this.phase === 'move' || this.phase === 'land') {
      let x = 0, z = 0;
      for (const u of this.ps) {
        x += u.man.root.position.x;
        z += u.man.root.position.z;
      }
      x /= this.ps.length;
      z /= this.ps.length;
      this.fc.update(dt, new THREE.Vector3(x * 0.6, 8, z * 0.6 + 10), new THREE.Vector3(x * 0.7, 0.4, z * 0.7), 1.6);
    } else this.fc.update(dt, new THREE.Vector3(0, 11, 12.5), new THREE.Vector3(0, 0, 0.5), 1.4);
  }

  private hud() {
    const ranked = rankBy(this.ps, (u) => u.stars * 1000 + u.coins);
    const items = ranked.map(({ x, place }) => ({ color: x.p.color, name: `${place}. ${x.p.name}`, v: `⭐${x.stars} 🪙${x.coins}`, hot: place === 1 }));
    const label = this.phase === 'roll' ? L('Lempar dadu!', 'Roll the die!') : this.phase === 'loading' ? L('Mini-game...', 'Mini-game...') : '';
    this.ctx.hud.innerHTML = `<div class="ph-top"><span class="ph-timer">${L(`Putaran ${this.round}/${this.rounds}`, `Round ${this.round}/${this.rounds}`)}</span>${label ? `<span class="ph-timer">${label}${this.phase === 'roll' ? ` ${Math.max(0, Math.ceil(this.pt))}` : ''}</span>` : ''}</div><div class="ph-bottom">${chipsHtml(items)}</div>`;
  }

  results(): Result {
    const ranked = rankBy(this.ps, (u) => u.stars * 1000 + u.coins);
    return {
      title: L(`${ranked[0].x.p.name} menjadi bintang pesta!`, `${ranked[0].x.p.name} is the party star!`),
      rows: ranked.map(({ x, place }) => ({ p: x.p, v: L(`⭐ ${x.stars} · 🪙 ${x.coins}`, `⭐ ${x.stars} · 🪙 ${x.coins}`), place })),
      note: L(`${this.rounds} putaran`, `${this.rounds} rounds`),
    };
  }

  cover() {
    this.phase = 'standings';
    this.pt = 99;
    const spots = [22, 21, 21, 20, 23, 20];
    this.ps.forEach((u, i) => {
      u.at = spots[i % spots.length];
      u.hopT = 0;
      u.man.setTag(null);
      u.man.pose = i === 0 ? 'cheer' : i === 2 ? 'hop' : 'idle';
      u.die.visible = i > 0 && i < 3;
      u.die.position.copy(this.tiles[u.at].pos).setY(2.3);
      u.die.rotation.set(0.5 + i, 0.7 + i * 0.4, 0.2);
    });
    this.starAt = 22;
    this.layout(true);
    for (const u of this.ps) {
      u.die.position.set(u.man.root.position.x, 2.2, u.man.root.position.z);
      for (let k = 0; k < 20; k++) u.man.update(0.03);
    }
    const sp = this.tiles[this.starAt].pos;
    this.star.position.set(sp.x, 2.75, sp.z); // di atas tangan pemain yang bersorak
    this.star.rotation.y = 0.5;
    this.starGlow.position.copy(this.star.position);
    this.ctx.hud.innerHTML = '';
    // kamera dari sisi air mancur, menghadap petak di sisi rumah-rumah (tanpa pohon di depan lensa)
    const a = this.tiles[21].pos, b = this.tiles[22].pos;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    this.fc.cam.fov = 42;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(mx + 0.8, 3.6, mz + 6.6), new THREE.Vector3(mx - 0.1, 1.0, mz - 0.4));
  }

  dispose() {
    this.sub?.dispose();
    this.sub = null;
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'pesta-papan',
  min: 2,
  max: 8,
  cpu: true,
  opts: [{ k: 'rounds', label: L('Putaran', 'Rounds'), vals: [[5, '5'], [8, '8'], [12, '12']], d: 8 }],
  make: (ctx) => new Papan(ctx),
};
export default def;
