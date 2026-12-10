// Masak Rusuh: game kerja sama di dapur warung. Pesanan datang terus (Nasi Telur, Nasi Ayam, Nasi Komplit, Es Teh).
// Ambil piring, isi nasi dari rice cooker, goreng telur/ayam di wajan (jangan sampai gosong), susun di piring, lalu
// antar ke jendela saji sebelum pelanggan menyerah. Satu tombol AMBIL/TARUH yang menyesuaikan konteks + DASH.
// Target bintang di akhir waktu: 1 bintang = menang bersama.
import * as THREE from 'three';
import { L } from '../../lib/ui-lang';
import { drive, integrate, makeBodies, type Body } from '../arena';
import { Burst, FollowCam, mesh, solid } from '../stage';
import { brick, concrete, glow, kitchenTile, smoke, tile, wood } from '../tex';
import { clamp, esc, pick, type GameCtx, type KitDef, type KitGame, type Result } from '../types';

type Food = 'egg_raw' | 'egg' | 'chicken_raw' | 'chicken' | 'tea' | 'burnt';
interface Plate { rice: boolean; egg: boolean; chicken: boolean }
type Item = { k: 'plate'; p: Plate } | { k: Food };
type StKind = 'plates' | 'rice' | 'stove' | 'eggs' | 'fridge' | 'tea' | 'board' | 'serve' | 'trash';
interface Station { k: StKind; x: number; z: number; item: Item | null; cook: number; obj: THREE.Group; slot: THREE.Object3D; fire?: THREE.Sprite; smoke?: number }
interface Order { menu: number; t: number; max: number; id: number }

const MENU = [
  { id: L('Nasi Telur', 'Egg Rice'), need: { rice: true, egg: true, chicken: false }, tea: false, pts: 20 },
  { id: L('Nasi Ayam', 'Chicken Rice'), need: { rice: true, egg: false, chicken: true }, tea: false, pts: 25 },
  { id: L('Es Teh', 'Iced Tea'), need: null, tea: true, pts: 10 },
  { id: L('Nasi Komplit', 'Full Plate'), need: { rice: true, egg: true, chicken: true }, tea: false, pts: 40 },
] as const;
const COOK = { egg_raw: 4, chicken_raw: 6 } as const;
const BURN = 7;

const ROOM = { x: 5, z: 3 };

/** Model 3D benda yang bisa dipegang. */
function itemMesh(it: Item): THREE.Group {
  const g = new THREE.Group();
  if (it.k === 'plate') {
    const plate = mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.035, 28), new THREE.MeshPhysicalMaterial({ color: '#f8f7f2', roughness: 0.2, clearcoat: 0.6 }));
    g.add(plate);
    if (it.p.rice) {
      const rice = mesh(new THREE.SphereGeometry(0.11, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fbfaf3', roughness: 0.95 }));
      rice.position.set(-0.05, 0.02, 0);
      rice.scale.set(1, 0.9, 1);
      g.add(rice);
    }
    if (it.p.egg) {
      const e = friedEgg();
      e.position.set(0.08, 0.025, 0.06);
      g.add(e);
    }
    if (it.p.chicken) {
      const c = chicken(false);
      c.position.set(0.07, 0.05, -0.07);
      g.add(c);
    }
    return g;
  }
  if (it.k === 'egg_raw') {
    for (let i = 0; i < 2; i++) {
      const e = mesh(new THREE.SphereGeometry(0.045, 14, 10), solid('#e9d3b4', 0.6));
      e.scale.set(1, 1.3, 1);
      e.position.set(i * 0.1 - 0.05, 0.05, 0);
      g.add(e);
    }
  } else if (it.k === 'egg') g.add(friedEgg());
  else if (it.k === 'chicken_raw') g.add(chicken(true));
  else if (it.k === 'chicken') g.add(chicken(false));
  else if (it.k === 'burnt') {
    const b = mesh(new THREE.SphereGeometry(0.09, 10, 8), solid('#1c1410', 0.95));
    b.scale.set(1.2, 0.6, 1);
    g.add(b);
  } else if (it.k === 'tea') {
    const glass = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.18, 16), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.9, thickness: 0.02, transparent: true, opacity: 0.5 }));
    glass.position.y = 0.09;
    g.add(glass);
    const tea = mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.15, 16), new THREE.MeshStandardMaterial({ color: '#8a3b10', roughness: 0.2, transparent: true, opacity: 0.88 }));
    tea.position.y = 0.08;
    g.add(tea);
    for (let i = 0; i < 3; i++) {
      const ice = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: '#e6f6ff', roughness: 0.1, transparent: true, opacity: 0.7 }), false);
      ice.position.set((i - 1) * 0.025, 0.15, (i % 2) * 0.02);
      g.add(ice);
    }
  }
  return g;
}
function friedEgg() {
  const g = new THREE.Group();
  const white = mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.012, 20), solid('#fbfbf5', 0.5));
  white.scale.set(1, 1, 0.85);
  g.add(white);
  const yolk = mesh(new THREE.SphereGeometry(0.03, 14, 10), new THREE.MeshPhysicalMaterial({ color: '#f5a10a', roughness: 0.2, clearcoat: 1 }));
  yolk.scale.set(1, 0.6, 1);
  yolk.position.y = 0.01;
  g.add(yolk);
  return g;
}
function chicken(raw: boolean) {
  const g = new THREE.Group();
  const m = raw ? new THREE.MeshStandardMaterial({ color: '#e8b4a2', roughness: 0.4 }) : new THREE.MeshStandardMaterial({ color: '#b5651d', roughness: 0.8, map: concrete('#b5651d', 77) });
  const leg = mesh(new THREE.SphereGeometry(0.07, 14, 10), m);
  leg.scale.set(1.3, 0.8, 1);
  g.add(leg);
  const bone = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 6), solid('#f1e8d6', 0.6));
  bone.rotation.z = Math.PI / 2;
  bone.position.x = 0.1;
  g.add(bone);
  return g;
}
const itemName = (it: Item | null): string => {
  if (!it) return '';
  if (it.k === 'plate') {
    const p = it.p;
    if (!p.rice && !p.egg && !p.chicken) return L('Piring kosong', 'Empty plate');
    return [p.rice ? L('Nasi', 'Rice') : '', p.egg ? L('Telur', 'Egg') : '', p.chicken ? L('Ayam', 'Chicken') : ''].filter(Boolean).join(' + ');
  }
  return { egg_raw: L('Telur mentah', 'Raw egg'), egg: L('Telur ceplok', 'Fried egg'), chicken_raw: L('Ayam mentah', 'Raw chicken'), chicken: L('Ayam goreng', 'Fried chicken'), tea: L('Es teh', 'Iced tea'), burnt: L('Gosong', 'Burnt') }[it.k];
};

class Masak implements KitGame {
  scene = new THREE.Scene();
  fc = new FollowCam(40);
  cam = this.fc.cam;
  done = false;
  private bs: Body[];
  private st: Station[] = [];
  private orders: Order[] = [];
  private oid = 0;
  private time: number;
  private total: number;
  private score = 0;
  private served = 0;
  private missed = 0;
  private spawnT = 2;
  private started = false;
  private fx: Burst;
  private held = new Map<string, { it: Item; obj: THREE.Group }>();
  private t = 0;

  constructor(private ctx: GameCtx) {
    this.build();
    this.bs = makeBodies(ctx, this.scene, { ring: 1.6 });
    this.bs.forEach((b, i) => {
      b.x = -2.2 + (i % 3) * 2.2;
      b.z = i < 3 ? 1.6 : -1.6;
    });
    this.fx = new Burst(this.scene);
    this.total = this.time = ctx.mini ? 60 : ctx.opt('time') || 180;
    this.fc.set(new THREE.Vector3(0, 10.5, 8.4), new THREE.Vector3(0, 0, 0.4));
    for (const b of this.bs) ctx.ui(b.p, { k: 'stick', a: L('AMBIL', 'GRAB'), b: 'DASH', hint: L('Kerja sama: masak dan antar pesanan!', 'Work together: cook and serve!') });
    ctx.countdown(() => {
      this.started = true;
      this.newOrder();
    });
  }

  private build() {
    const sc = this.scene;
    const s = this.ctx.stage;
    sc.background = new THREE.Color('#2a221c');
    sc.environment = s.env('#d8d2c6', '#f2e6d0', '#5a4a3a');
    s.lights(sc, { sky: '#fff3dd', ground: '#6a5a48', sun: '#fff1da', sunI: 2.1, hemiI: 0.7, pos: [3, 14, 7], area: 8 });
    const lamp = new THREE.PointLight('#ffe2b0', 8, 14, 1.5);
    lamp.position.set(0, 3.2, 0);
    sc.add(lamp);
    // lantai keramik krem kotak-kotak
    const ft = tile('#d9cfbd', 51);
    const floorM = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.4 });
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
    ft.repeat.set(14, 10);
    const floor = mesh(new THREE.PlaneGeometry(16, 12).rotateX(-Math.PI / 2), floorM, false);
    sc.add(floor);
    // dinding keramik dapur + bata
    const wt = kitchenTile();
    wt.repeat.set(10, 2);
    const wm = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.35 });
    const back = mesh(new THREE.BoxGeometry(14, 3, 0.2), wm);
    back.position.set(0, 1.5, -ROOM.z - 1.1);
    sc.add(back);
    const bwm = new THREE.MeshStandardMaterial({ map: brick('#a85a3c', 52), roughness: 0.9 });
    (bwm.map as THREE.Texture).repeat.set(3, 1.2);
    for (const sx of [-1, 1]) {
      const side = mesh(new THREE.BoxGeometry(0.2, 3, 9), bwm);
      side.position.set(sx * (ROOM.x + 1.1), 1.5, 0);
      sc.add(side);
    }
    // rak dinding dengan toples dan botol kecap
    const shelf = mesh(new THREE.BoxGeometry(5, 0.06, 0.35), new THREE.MeshStandardMaterial({ map: wood('#6b4426', 53), roughness: 0.7 }));
    shelf.position.set(-2, 2.2, -ROOM.z - 0.85);
    sc.add(shelf);
    const jarCols = ['#c2410c', '#78350f', '#facc15', '#166534', '#7f1d1d'];
    for (let i = 0; i < 9; i++) {
      const j = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22 + (i % 3) * 0.06, 12), new THREE.MeshPhysicalMaterial({ color: jarCols[i % 5], roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.85 }));
      j.position.set(-4.2 + i * 0.5, 2.35, -ROOM.z - 0.85);
      sc.add(j);
    }
    const counterTop = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.25, metalness: 0.85 });
    const counterBody = new THREE.MeshStandardMaterial({ map: wood('#8a5a34', 54, 4), roughness: 0.7 });
    const addSt = (k: StKind, x: number, z: number) => {
      const g = new THREE.Group();
      const body = mesh(new THREE.BoxGeometry(1.18, 0.86, 1.18), counterBody);
      body.position.y = 0.43;
      g.add(body);
      const top = mesh(new THREE.BoxGeometry(1.22, 0.06, 1.22), counterTop);
      top.position.y = 0.89;
      g.add(top);
      const slot = new THREE.Object3D();
      slot.position.y = 0.93;
      g.add(slot);
      const st: Station = { k, x, z, item: null, cook: 0, obj: g, slot };
      this.decorate(st);
      g.position.set(x, 0, z);
      sc.add(g);
      this.st.push(st);
      return st;
    };
    const bz = -ROOM.z - 0.4;
    addSt('plates', -4.8, bz);
    addSt('rice', -3.6, bz);
    addSt('board', -2.4, bz);
    addSt('stove', -1.2, bz);
    addSt('stove', 0, bz);
    addSt('stove', 1.2, bz);
    addSt('board', 2.4, bz);
    addSt('eggs', 3.6, bz);
    addSt('fridge', 4.8, bz);
    const lx = -ROOM.x - 0.4, rx = ROOM.x + 0.4;
    addSt('board', lx, -1.2);
    addSt('tea', lx, 0);
    addSt('board', lx, 1.2);
    addSt('board', rx, -1.2);
    addSt('trash', rx, 0);
    addSt('board', rx, 1.2);
    const fz = ROOM.z + 0.4;
    addSt('board', -2.4, fz);
    addSt('serve', 0, fz);
    addSt('serve', 1.2, fz);
    addSt('board', 2.4, fz);
    addSt('board', -0.6, 0);
    addSt('board', 0.6, 0);
    // pelanggan menunggu di balik jendela saji
    const wall = mesh(new THREE.BoxGeometry(14, 3, 0.15), new THREE.MeshStandardMaterial({ map: concrete('#e9dfcc', 55), roughness: 0.9 }));
    wall.position.set(0, 2.3, fz + 0.75);
    wall.scale.y = 0.45;
    sc.add(wall);
  }

  private decorate(st: Station) {
    const g = st.obj;
    const steel = solid('#9aa0a6', 0.3, 0.9);
    if (st.k === 'plates') {
      for (let i = 0; i < 6; i++) {
        const p = mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.03, 24), new THREE.MeshPhysicalMaterial({ color: '#f8f7f2', roughness: 0.2, clearcoat: 0.6 }));
        p.position.y = 0.94 + i * 0.035;
        g.add(p);
      }
    } else if (st.k === 'rice') {
      const body = mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.32, 24), new THREE.MeshPhysicalMaterial({ color: '#f2f2ee', roughness: 0.25, clearcoat: 0.8 }));
      body.position.y = 1.08;
      g.add(body);
      const lid = mesh(new THREE.SphereGeometry(0.28, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshPhysicalMaterial({ color: '#e5e7eb', roughness: 0.2, clearcoat: 0.9 }));
      lid.position.y = 1.22;
      g.add(lid);
      const led = mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: '#ff7a1a' }), false);
      led.position.set(0, 1.1, 0.29);
      g.add(led);
      st.slot.position.set(0, 0.93, 0.35);
    } else if (st.k === 'stove') {
      const grate = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20), solid('#1f2124', 0.6, 0.6));
      grate.position.y = 0.94;
      g.add(grate);
      const wok = mesh(new THREE.SphereGeometry(0.34, 28, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide }));
      wok.position.y = 1.28;
      g.add(wok);
      const handle = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8), new THREE.MeshStandardMaterial({ map: wood('#3a2414', 56), roughness: 0.7 }));
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.48, 1.02, 0);
      g.add(handle);
      const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow('rgba(120,180,255,1)', 'rgba(60,110,255,0.4)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      fire.position.y = 0.98;
      fire.scale.set(0.7, 0.25, 1);
      fire.visible = false;
      g.add(fire);
      st.fire = fire;
      st.slot.position.y = 1.0;
    } else if (st.k === 'eggs') {
      const crate = mesh(new THREE.BoxGeometry(0.6, 0.08, 0.5), new THREE.MeshStandardMaterial({ color: '#b8a48a', roughness: 0.95 }));
      crate.position.y = 0.96;
      g.add(crate);
      const em = solid('#e9d3b4', 0.6);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
        const e = mesh(new THREE.SphereGeometry(0.045, 10, 8), em, false);
        e.scale.y = 1.3;
        e.position.set(-0.22 + i * 0.11, 1.03, -0.17 + j * 0.11);
        g.add(e);
      }
    } else if (st.k === 'fridge') {
      const f = mesh(new THREE.BoxGeometry(1.1, 2.1, 1.0), new THREE.MeshPhysicalMaterial({ color: '#e8eaed', roughness: 0.2, metalness: 0.4, clearcoat: 0.8 }));
      f.position.y = 1.05;
      g.add(f);
      const h = mesh(new THREE.BoxGeometry(0.04, 0.6, 0.05), steel);
      h.position.set(0.42, 1.3, 0.52);
      g.add(h);
      st.slot.position.set(0, 0.93, 0.55);
    } else if (st.k === 'tea') {
      const jar = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 24), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.8, transparent: true, opacity: 0.45 }));
      jar.position.y = 1.2;
      g.add(jar);
      const tea = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 24), new THREE.MeshStandardMaterial({ color: '#9a4a12', roughness: 0.2, transparent: true, opacity: 0.85 }));
      tea.position.y = 1.14;
      g.add(tea);
      const tap = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), steel);
      tap.rotation.x = Math.PI / 2;
      tap.position.set(0, 0.98, 0.25);
      g.add(tap);
      st.slot.position.set(0.3, 0.93, 0.3);
    } else if (st.k === 'trash') {
      g.children.forEach((c) => (c.visible = false));
      const bin = mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.85, 20), solid('#3f6b3a', 0.6));
      bin.position.y = 0.43;
      g.add(bin);
      const lid = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 20), solid('#2d4f2a', 0.6));
      lid.position.y = 0.88;
      g.add(lid);
    } else if (st.k === 'serve') {
      const bell = mesh(new THREE.SphereGeometry(0.08, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d4a937', roughness: 0.2, metalness: 1 }));
      bell.position.set(0.4, 0.93, 0.35);
      g.add(bell);
      const mat = mesh(new THREE.BoxGeometry(1.0, 0.01, 0.9), solid('#b91c1c', 0.8), false);
      mat.position.y = 0.925;
      g.add(mat);
    }
  }

  private newOrder() {
    if (this.orders.length >= 4) return;
    const elapsed = this.total - this.time;
    const pool = elapsed < 30 ? [0, 2, 0] : elapsed < 80 ? [0, 1, 2, 0, 1] : [0, 1, 2, 3, 1];
    const menu = pick(pool);
    const max = menu === 3 ? 75 : menu === 2 ? 40 : 60;
    this.orders.push({ menu, t: max, max, id: ++this.oid });
    this.ctx.audio.ping();
  }

  private front(b: Body): Station | null {
    const fx = b.x + Math.sin(b.face) * 0.75, fz = b.z + Math.cos(b.face) * 0.75;
    let best: Station | null = null, bd = 1.05;
    for (const s of this.st) {
      const d = Math.hypot(s.x - fx, s.z - fz);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  private setHeld(b: Body, it: Item | null) {
    const old = this.held.get(b.p.key);
    if (old) {
      old.obj.removeFromParent();
      this.held.delete(b.p.key);
    }
    if (it) {
      const obj = itemMesh(it);
      obj.scale.setScalar(1.3);
      b.man.hold(obj, 'chest');
      this.held.set(b.p.key, { it, obj });
    }
  }

  private setSt(s: Station, it: Item | null) {
    s.slot.clear();
    s.item = it;
    if (it) s.slot.add(itemMesh(it));
  }

  /** aksi kontekstual tombol AMBIL: kembalikan label untuk tombol HP, dan jalankan bila do=true */
  private act(b: Body, run: boolean): string {
    const s = this.front(b);
    const h = this.held.get(b.p.key)?.it ?? null;
    if (!s) return h ? L('TARUH', 'DROP') : L('AMBIL', 'GRAB');
    const ok = (lbl: string, f: () => void) => {
      if (run) {
        f();
        this.ctx.audio.pop();
      }
      return lbl;
    };
    const plateWith = (p: Plate, f: Food): Plate | null => {
      if (f === 'egg' && !p.egg) return { ...p, egg: true };
      if (f === 'chicken' && !p.chicken) return { ...p, chicken: true };
      return null;
    };
    switch (s.k) {
      case 'plates':
        if (!h) return ok(L('PIRING', 'PLATE'), () => this.setHeld(b, { k: 'plate', p: { rice: false, egg: false, chicken: false } }));
        break;
      case 'rice':
        if (h?.k === 'plate' && !h.p.rice) return ok(L('ISI NASI', 'ADD RICE'), () => this.setHeld(b, { k: 'plate', p: { ...h.p, rice: true } }));
        break;
      case 'eggs':
        if (!h) return ok(L('TELUR', 'EGGS'), () => this.setHeld(b, { k: 'egg_raw' }));
        break;
      case 'fridge':
        if (!h) return ok(L('AYAM', 'CHICKEN'), () => this.setHeld(b, { k: 'chicken_raw' }));
        break;
      case 'tea':
        if (!h) return ok(L('ES TEH', 'ICED TEA'), () => this.setHeld(b, { k: 'tea' }));
        break;
      case 'trash':
        if (h) return ok(L('BUANG', 'BIN IT'), () => {
          this.setHeld(b, h.k === 'plate' && (h.p.rice || h.p.egg || h.p.chicken) ? { k: 'plate', p: { rice: false, egg: false, chicken: false } } : null);
          this.ctx.audio.thud(0.4);
        });
        break;
      case 'stove':
        if (!s.item && h && (h.k === 'egg_raw' || h.k === 'chicken_raw')) return ok(L('GORENG', 'FRY'), () => {
          this.setSt(s, h);
          s.cook = 0;
          this.setHeld(b, null);
        });
        if (s.item && s.item.k !== 'egg_raw' && s.item.k !== 'chicken_raw') {
          const f = s.item.k as Food;
          if (!h) return ok(L('ANGKAT', 'TAKE'), () => {
            this.setHeld(b, s.item);
            this.setSt(s, null);
          });
          if (h.k === 'plate' && f !== 'burnt') {
            const np = plateWith(h.p, f);
            if (np) return ok(L('KE PIRING', 'PLATE IT'), () => {
              this.setHeld(b, { k: 'plate', p: np });
              this.setSt(s, null);
            });
          }
        }
        break;
      case 'board':
        if (!s.item && h) return ok(L('TARUH', 'PUT'), () => {
          this.setSt(s, h);
          this.setHeld(b, null);
        });
        if (s.item && !h) return ok(L('AMBIL', 'TAKE'), () => {
          this.setHeld(b, s.item);
          this.setSt(s, null);
        });
        if (s.item?.k === 'plate' && h && (h.k === 'egg' || h.k === 'chicken')) {
          const np = plateWith(s.item.p, h.k);
          if (np) return ok(L('KE PIRING', 'PLATE IT'), () => {
            this.setSt(s, { k: 'plate', p: np });
            this.setHeld(b, null);
          });
        }
        if (h?.k === 'plate' && s.item && (s.item.k === 'egg' || s.item.k === 'chicken')) {
          const np = plateWith(h.p, s.item.k);
          if (np) return ok(L('KE PIRING', 'PLATE IT'), () => {
            this.setHeld(b, { k: 'plate', p: np });
            this.setSt(s, null);
          });
        }
        break;
      case 'serve':
        if (h) {
          const o = this.match(h);
          if (o) return ok(L('SAJIKAN', 'SERVE'), () => this.serve(b, o));
          return L('BELUM PAS', 'NOT RIGHT');
        }
        break;
    }
    return h ? L('TARUH', 'DROP') : L('AMBIL', 'GRAB');
  }

  private match(it: Item): Order | null {
    const os = [...this.orders].sort((a, b) => a.t - b.t);
    for (const o of os) {
      const m = MENU[o.menu];
      if (m.tea && it.k === 'tea') return o;
      if (m.need && it.k === 'plate' && it.p.rice === m.need.rice && it.p.egg === m.need.egg && it.p.chicken === m.need.chicken) return o;
    }
    return null;
  }

  private serve(b: Body, o: Order) {
    const m = MENU[o.menu];
    const tip = Math.round((o.t / o.max) * 10);
    this.score += m.pts + tip;
    this.served++;
    this.orders.splice(this.orders.indexOf(o), 1);
    this.setHeld(b, null);
    this.ctx.audio.coin();
    this.ctx.flash(`+${m.pts + tip} · ${esc(m.id)}`, 'good', 1000);
    for (const q of this.bs) this.ctx.buzz(q.p, 25);
    this.fx.emit(new THREE.Vector3(b.x, 1.6, b.z), { n: 14, tex: glow('rgba(255,240,160,1)', 'rgba(255,200,60,0.4)'), color: '#ffd166', speed: 2.5, up: 1.2, size: 0.25, life: 0.8, g: 4, blend: THREE.AdditiveBlending });
    if (this.orders.length === 0) this.spawnT = Math.min(this.spawnT, 1.5);
  }

  update(dt: number) {
    const ctx = this.ctx;
    this.t += dt;
    if (this.started) {
      this.time -= dt;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.newOrder();
        this.spawnT = Math.max(8, 16 - this.bs.length * 1.2 - (this.total - this.time) / 30);
      }
      for (const o of [...this.orders]) {
        o.t -= dt;
        if (o.t <= 0) {
          this.orders.splice(this.orders.indexOf(o), 1);
          this.score = Math.max(0, this.score - 10);
          this.missed++;
          ctx.audio.bad();
          ctx.flash(L(`Pelanggan pergi! −10 (${esc(MENU[o.menu].id)})`, `Customer left! −10 (${esc(MENU[o.menu].id)})`), 'bad', 1400);
        }
      }
      if (this.time <= 0) {
        if (ctx.demo) {
          this.time = this.total;
          this.score = 0;
        } else this.done = true;
      }
    }
    // kompor
    let sizzle = 0;
    for (const s of this.st) {
      if (s.k !== 'stove') continue;
      const it = s.item;
      s.fire!.visible = !!it;
      if (s.fire!.visible) s.fire!.scale.set(0.7 + Math.random() * 0.08, 0.22 + Math.random() * 0.06, 1);
      if (!it) continue;
      sizzle++;
      s.cook += dt;
      if ((it.k === 'egg_raw' || it.k === 'chicken_raw') && s.cook >= COOK[it.k]) {
        this.setSt(s, { k: it.k === 'egg_raw' ? 'egg' : 'chicken' });
        s.cook = 0;
        ctx.audio.ping();
      } else if ((it.k === 'egg' || it.k === 'chicken') && s.cook >= BURN) {
        this.setSt(s, { k: 'burnt' });
        ctx.audio.bad();
        ctx.flash(L('Gosong! Buang ke tong sampah', 'Burnt! Throw it in the bin'), 'bad', 1400);
      }
      if ((it.k === 'egg' || it.k === 'chicken') && s.cook > BURN - 3 && Math.random() < dt * 8) {
        this.fx.emit(new THREE.Vector3(s.x, 1.2, s.z), { n: 1, tex: smoke(), color: '#777', speed: 0.4, up: 2, size: 0.6, life: 1.4, g: -1, grow: 1.6, opacity: 0.6 });
      }
      if (it.k === 'burnt' && Math.random() < dt * 12) {
        this.fx.emit(new THREE.Vector3(s.x, 1.2, s.z), { n: 1, tex: smoke(), color: '#333', speed: 0.4, up: 2, size: 0.8, life: 1.6, g: -1, grow: 1.6, opacity: 0.8 });
      }
    }
    if (!ctx.demo) ctx.audio.loop('sizzle', this.started ? Math.min(1, sizzle * 0.4) : 0);
    // pemain
    for (const b of this.bs) {
      let inp = ctx.input(b.p);
      if (ctx.demo) {
        const tgt = this.st[(Math.floor(this.t / 3) * 5 + b.p.idx * 7) % this.st.length];
        const dx = tgt.x - b.x, dz = tgt.z - b.z, l = Math.hypot(dx, dz);
        inp = { x: l > 1 ? dx / l : 0, y: l > 1 ? dz / l : 0, a: false, b: false, aP: false, bP: false };
        if (l <= 1.1) b.face = Math.atan2(dx, dz);
      }
      if (!this.started && !ctx.demo) inp = { x: 0, y: 0, a: false, b: false, aP: false, bP: false };
      drive(b, inp, dt, { speed: 4, accel: 30, friction: 9, dash: 7, dashCd: 1.2 });
    }
    for (const b of this.bs) {
      for (const o of this.bs) if (o !== b) {
        const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz);
        if (d < 0.8 && d > 1e-3) {
          const k = (0.8 - d) / 2;
          b.x -= (dx / d) * k;
          b.z -= (dz / d) * k;
        }
      }
      b.x = clamp(b.x, -ROOM.x + 0.55, ROOM.x - 0.55);
      b.z = clamp(b.z, -ROOM.z + 0.55, ROOM.z - 0.55);
      // pulau tengah
      if (Math.abs(b.x) < 1.2 + 0.4 && Math.abs(b.z) < 0.6 + 0.4) {
        const px = 1.6 - Math.abs(b.x), pz = 1.0 - Math.abs(b.z);
        if (px < pz) b.x = Math.sign(b.x || 1) * 1.6;
        else b.z = Math.sign(b.z || 1) * 1.0;
      }
      integrate(b, dt);
      const inp = ctx.input(b.p);
      if (this.started && !ctx.demo && inp.aP) this.act(b, true);
      const h = this.held.get(b.p.key);
      b.man.pose = h ? 'carry' : this.front(b)?.k === 'stove' ? 'cook' : 'idle';
      b.man.update(dt);
      if (this.started && !ctx.demo) {
        const lbl = this.act(b, false);
        ctx.ui(b.p, { k: 'stick', a: lbl, b: 'DASH', head: h ? itemName(h.it) : undefined, hint: L('Lihat pesanan di layar', 'Check the orders on screen') });
      }
    }
    this.fx.update(dt);
    this.fc.update(dt, new THREE.Vector3(0, 10.5, 8.6), new THREE.Vector3(0, 0, 0.5), 2);
    if (!ctx.demo) this.hud();
  }

  private hud() {
    const mm = Math.floor(Math.max(0, this.time) / 60), ss = Math.floor(Math.max(0, this.time) % 60);
    const goal = this.goals();
    const stars = goal.filter((g) => this.score >= g).length;
    const ords = this.orders.map((o) => {
      const m = MENU[o.menu];
      const parts = m.tea ? L('Es teh dingin', 'Cold iced tea') : [m.need!.rice ? L('Nasi', 'Rice') : '', m.need!.egg ? L('Telur ceplok', 'Fried egg') : '', m.need!.chicken ? L('Ayam goreng', 'Fried chicken') : ''].filter(Boolean).join(' + ');
      return `<div class="ph-order${o.t < 15 ? ' is-late' : ''}"><b>${esc(m.id)}</b>${esc(parts)}<i style="transform:scaleX(${(o.t / o.max).toFixed(3)})"></i></div>`;
    }).join('');
    this.ctx.hud.innerHTML = `<div class="ph-top"><span class="ph-timer${this.time < 20 ? ' is-low' : ''}">${mm}:${String(ss).padStart(2, '0')}</span><span class="ph-timer">🪙 ${this.score}</span><span class="ph-timer">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></div><div class="ph-orders">${ords}</div>
      <div class="ph-bottom">${L(`Target: ★ ${goal[0]} · ★★ ${goal[1]} · ★★★ ${goal[2]}`, `Goal: ★ ${goal[0]} · ★★ ${goal[1]} · ★★★ ${goal[2]}`)}</div>`;
  }

  private goals() {
    const k = (this.total / 180) * (0.8 + Math.min(4, this.bs.length) * 0.2);
    return [Math.round(60 * k / 5) * 5, Math.round(130 * k / 5) * 5, Math.round(200 * k / 5) * 5];
  }

  results(): Result {
    const g = this.goals();
    const stars = g.filter((x) => this.score >= x).length;
    const win = stars > 0;
    return {
      title: win ? L(`${'★'.repeat(stars)} Warung laris!`, `${'★'.repeat(stars)} The warung is a hit!`) : L('Warung tutup lebih awal…', 'The warung closed early…'),
      rows: this.bs.map((b) => ({ p: b.p, v: L(`${this.served} pesanan`, `${this.served} orders`), place: 1 })),
      note: L(`Skor ${this.score} · ${this.served} pesanan tersaji · ${this.missed} pelanggan pergi`, `Score ${this.score} · ${this.served} orders served · ${this.missed} customers left`),
      coop: { win, text: win ? L(`Kalian dapat ${stars} bintang!`, `You earned ${stars} star${stars > 1 ? 's' : ''}!`) : L('Belum dapat bintang', 'No stars this time') },
    };
  }

  cover() {
    this.started = true;
    const stoves = this.st.filter((s) => s.k === 'stove');
    this.setSt(stoves[0], { k: 'egg' });
    this.setSt(stoves[1], { k: 'chicken' });
    stoves[0].fire!.visible = stoves[1].fire!.visible = true;
    const boards = this.st.filter((s) => s.k === 'board');
    this.setSt(boards[boards.length - 1], { k: 'plate', p: { rice: true, egg: true, chicken: false } });
    this.setSt(boards[boards.length - 2], { k: 'tea' });
    const poses: [number, number, number, any, Item | null][] = [
      [-1.0, -2.2, Math.PI, 'cook', null],
      [0.9, -1.0, -2.4, 'carry', { k: 'plate', p: { rice: true, egg: false, chicken: true } }],
      [-3.4, 1.3, 0.6, 'run', { k: 'tea' }],
      [2.8, 1.6, -0.3, 'carry', { k: 'chicken_raw' }],
    ];
    this.bs.forEach((b, i) => {
      const [x, z, f, pose, it] = poses[i % poses.length];
      b.x = x + (i >= 4 ? 1 : 0);
      b.z = z;
      b.face = f;
      b.man.pose = pose;
      b.man.speed = pose === 'run' ? 0.9 : 0;
      this.setHeld(b, it);
      b.man.root.position.set(b.x, 0, b.z);
      b.man.root.rotation.y = b.face;
      b.man.setTag(null);
      b.man.snap();
    });
    this.fx.emit(new THREE.Vector3(-1.2, 1.3, -3.4), { n: 10, tex: smoke(), color: '#bbb', speed: 0.3, up: 1, size: 0.8, life: 6, g: -0.1, grow: 1.1, opacity: 0.5 });
    this.ctx.hud.innerHTML = '';
    this.fc.cam.fov = 44;
    this.fc.cam.updateProjectionMatrix();
    this.fc.set(new THREE.Vector3(0.4, 4.4, 5.6), new THREE.Vector3(-0.2, 0.9, -1.2));
  }

  dispose() {
    this.ctx.audio.loop('sizzle', 0);
    this.fx.clear();
    this.ctx.hud.innerHTML = '';
  }
}

const def: KitDef = {
  slug: 'masak-rusuh',
  min: 1,
  max: 6,
  cpu: false,
  countdown: true,
  opts: [{ k: 'time', label: L('Waktu', 'Time'), vals: [[120, L('2 mnt', '2 min')], [180, L('3 mnt', '3 min')], [240, L('4 mnt', '4 min')]], d: 180 }],
  make: (ctx) => new Masak(ctx),
};
export default def;
