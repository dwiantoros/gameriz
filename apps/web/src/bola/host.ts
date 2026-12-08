// Halaman /game-online/sepak-bola: layar utama (laptop/TV) Matchday Football. Lobi (QR untuk HP, pemain dan tim
// masing-masing, pilihan tim, format 5/7/11 pemain, durasi, level lawan, siang/malam), input (keyboard, stik Gamepad
// API, HP lewat ruang party, layar sentuh), pertandingan dengan kamera siaran TV, tayangan ulang gol, HUD papan skor,
// radar, penanda pemain, jeda, dan hasil + statistik. Di lobi dua tim AI bertanding di latar sebagai "mode pamer".
import { skyEnvironment } from '../lib/human';
import { soundUnlock } from '../lib/sound-unlock';
import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import * as X from '../kart/tex';
import { Party, randomCode, randomId } from '../kart/net';
import { BolaAudio } from './audio';
import { BallView, ManView } from './man';
import { ACT, Match, emptyCtl, type Ctl, type MatchEvents, type Pilot } from './match';
import { BolaPadUI } from './padui';
import { Stadium, type Quality } from './stadium';
import { FORMATS, TEAMS, kitsFor, type Format, type TeamDef } from './teams';
import { L, PAD_PATH } from '../lib/ui-lang';

type Src = { t: 'kb' } | { t: 'gp'; i: number } | { t: 'pad'; id: string } | { t: 'touch' };
interface Player {
  key: string;
  name: string;
  color: string;
  src: Src;
  ctl: Ctl;
  on: boolean;
  away: number;
  side: 0 | 1;
  pilot?: Pilot | null;
  ctx?: number;
  hud?: string;
  marker?: HTMLElement;
}

const MAX_HUMANS = 4;
const PCOL = ['#38a8ff', '#ff4d6d', '#ffd166', '#2fe08a'];
const SETTINGS_KEY = 'gz-bola-settings';
/** Bit tombol pesan input pad: A (umpan/ganti), B (tembak/tekel), C (terobosan/kejar), lari cepat. */
const BIT = { a: 1, b: 2, c: 4, s: 8, d: 16, j: 32, r: 64, l: 128 } as const;

function load<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : ({ ...d, ...JSON.parse(v) } as T);
  } catch {
    return d;
  }
}
function save(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
function cleanName(s: unknown, fallback: string) {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
  return t || fallback;
}

const root = document.querySelector<HTMLElement>('[data-bola]');
if (root) boot(root);

function boot(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const screenEl = $('[data-screen]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const hudEl = $('[data-hud]');
  const radar = $<HTMLCanvasElement>('[data-radar]');
  const centerEl = $('[data-center]');
  const lobbyEl = $('[data-lobby]');
  const resultsEl = $('[data-results]');
  const pauseEl = $('[data-pause]');
  const touchEl = $('[data-touch]');
  const loadingEl = $('[data-loading]');
  const markersEl = $('[data-markers]');
  const bannerEl = $('[data-banner]');

  const coarse = matchMedia('(pointer: coarse)').matches;
  const weak = coarse || (navigator.hardwareConcurrency || 4) <= 4 || new URLSearchParams(location.search).get('q') === 'low';
  const quality: Quality = weak ? { shadows: false, crowd: 0.45, shadowSize: 1024 } : { shadows: true, crowd: 1, shadowSize: 2048 };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance' });
  } catch {
    loadingEl.textContent = L('Browser ini tidak mendukung WebGL. Coba Chrome atau Edge versi terbaru.', 'This browser does not support WebGL. Try the latest Chrome or Edge.');
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  X.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const maxDpr = Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 1.6);
  let dpr = maxDpr;

  const scene = new THREE.Scene();
  const blob = X.blob();
  const audio = new BolaAudio();
  soundUnlock($('[data-screen]'), audio);
  audio.muted = load('gz-mute', false as boolean);
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 2000);

  // ------------------------------------------------------------------------------------------------- pengaturan
  const settings = load(SETTINGS_KEY, { home: 'rajawali', away: 'badak', n: 7 as 5 | 7 | 11, minutes: 4, level: 1, night: false });
  if (!TEAMS.some((t) => t.id === settings.home)) settings.home = 'rajawali';
  if (!TEAMS.some((t) => t.id === settings.away) || settings.away === settings.home) settings.away = TEAMS.find((t) => t.id !== settings.home)!.id;
  if (![5, 7, 11].includes(settings.n)) settings.n = 7;
  if (![2, 4, 6].includes(settings.minutes)) settings.minutes = 4;
  const team = (i: 0 | 1) => TEAMS.find((t) => t.id === (i === 0 ? settings.home : settings.away))!;
  const fmtOf = () => FORMATS.find((f) => f.n === settings.n)!;
  const kits = () => kitsFor(team(0), team(1));

  const players: Player[] = [];
  let state: 'lobby' | 'match' | 'results' = 'lobby';
  let paused = false;

  // ------------------------------------------------------------------------------------------------------ party
  let hostId = sessionStorage.getItem('gz-bola-host') || randomId();
  sessionStorage.setItem('gz-bola-host', hostId);
  let code = sessionStorage.getItem('gz-bola-code') || randomCode();
  let party: Party | null = null;
  const netDot = $('[data-net]');
  function connect() {
    sessionStorage.setItem('gz-bola-code', code);
    party = new Party({
      role: 'host',
      code,
      id: hostId,
      onMessage: onNet,
      onStatus: (s) => {
        netDot.dataset.s = s;
        netDot.textContent = s === 'open' ? L('Siap disambungkan', 'Ready to connect') : s === 'connecting' ? L('Menyambung…', 'Connecting…') : L('Terputus, mencoba lagi…', 'Disconnected, retrying…');
      },
      onReject: (why) => {
        if (why === 'taken') {
          code = randomCode();
          drawQR();
          connect();
        }
      },
    });
    drawQR();
  }
  const sendTo = (id: string, m: Record<string, unknown>) => party?.send({ ...m, to: id });
  const sendAll = (m: Record<string, unknown>) => party?.send({ ...m, to: '*' });
  const padUrl = () => `${location.origin}${PAD_PATH.bola}?r=${code}`;
  function drawQR() {
    const qr = qrcode(0, 'M');
    qr.addData(padUrl());
    qr.make();
    const n = qr.getModuleCount();
    const qc = $<HTMLCanvasElement>('[data-qr]');
    const px = 6, pad = 3;
    qc.width = qc.height = (n + pad * 2) * px;
    const g = qc.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, qc.width, qc.height);
    g.fillStyle = '#0b0d17';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect((c + pad) * px, (r + pad) * px, px, px);
    for (const el of root.querySelectorAll('[data-code]')) el.textContent = code;
    for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-pad-link]')) {
      el.href = padUrl();
      el.textContent = `${location.host.replace(/^www\./, '')}${PAD_PATH.bola}`;
    }
  }

  const padPlayer = (id: string) => players.find((p) => p.src.t === 'pad' && p.src.id === id);
  const lead = () => players[0];
  const teamsInfo = () => {
    const [k0, k1] = kits();
    return [
      { name: team(0).name, abbr: team(0).abbr, color: k0.shirt },
      { name: team(1).name, abbr: team(1).abbr, color: k1.shirt },
    ];
  };
  function phaseMsg(): Record<string, unknown> {
    return { t: 'phase', p: state === 'match' ? (paused ? 'pause' : 'match') : state, teams: teamsInfo(), fmt: fmtOf().label };
  }
  function welcome(p: Player) {
    if (p.src.t !== 'pad') return;
    sendTo(p.src.id, { t: 'welcome', g: 'bola', n: players.indexOf(p) + 1, color: p.color, name: p.name, lead: lead() === p, side: p.side, teams: teamsInfo() });
    sendTo(p.src.id, phaseMsg());
    p.ctx = undefined;
    p.hud = '';
  }

  function onNet(m: any) {
    if (m.t === 'pads') {
      const live = new Set<string>(m.ids || []);
      for (const p of players) if (p.src.t === 'pad' && !live.has(p.src.id)) p.on = false;
      renderLobby();
      return;
    }
    if (m.t === 'leave') {
      const p = padPlayer(m.id);
      if (p) {
        p.on = false;
        p.away = 0;
        renderLobby();
      }
      return;
    }
    if (m.t === 'join' || !m.f) return;
    const id: string = m.f;
    const msg = m.m || {};
    const p = padPlayer(id);
    if (msg.t === 'hello') {
      const name = cleanName(msg.name, L('Pemain', 'Player'));
      if (p) {
        p.on = true;
        p.name = name;
        welcome(p);
        renderLobby();
        return;
      }
      if (!addPlayer({ t: 'pad', id }, name)) sendTo(id, { t: 'full' });
      return;
    }
    if (!p) return;
    p.on = true;
    if (msg.t === 'i') {
      const b = +msg.b || 0;
      p.ctl.mx = Math.max(-1, Math.min(1, (+msg.x || 0) / 100));
      p.ctl.mz = Math.max(-1, Math.min(1, (+msg.y || 0) / 100));
      const was = p.ctl.a || p.ctl.b || p.ctl.c || p.ctl.d;
      p.ctl.a = !!(b & BIT.a);
      p.ctl.b = !!(b & BIT.b);
      p.ctl.c = !!(b & BIT.c);
      p.ctl.d = !!(b & BIT.d);
      p.ctl.lt = !!(b & BIT.j);
      p.ctl.rb = !!(b & BIT.r);
      p.ctl.lb = !!(b & BIT.l);
      p.ctl.sprint = !!(b & BIT.s);
      if (!was && (p.ctl.a || p.ctl.b || p.ctl.c || p.ctl.d)) anyButton();
    } else if (msg.t === 'team' && state !== 'match') {
      p.side = msg.v === 1 ? 1 : 0;
      welcome(p);
      renderLobby();
    } else if (msg.t === 'start' && p === lead()) {
      if (state !== 'match') startMatch();
    } else if (msg.t === 'lobby' && p === lead() && state === 'results') {
      toLobby();
    } else if (msg.t === 'pause') {
      if (state === 'match') setPause(!paused);
    } else if (msg.t === 'bye') {
      removePlayer(p);
    }
  }

  function addPlayer(src: Src, name: string): Player | null {
    if (players.length >= MAX_HUMANS) return null;
    const used = new Set(players.map((p) => p.color));
    const color = PCOL.find((c) => !used.has(c))!;
    // bergantian kiri/kanan (2 pemain = saling lawan); bisa ditukar di lobi atau dari HP
    const n0 = players.filter((p) => p.side === 0).length, n1 = players.length - n0;
    const p: Player = { key: randomId(6), name, color, src, ctl: emptyCtl(), on: true, away: 0, side: n1 < n0 ? 1 : 0 };
    players.push(p);
    audio.init();
    if (src.t === 'touch') showTouch(true);
    if (state === 'match' && match) attachPilot(p);
    welcome(p);
    for (const q of players) if (q !== p) welcome(q);
    renderLobby();
    return p;
  }
  function removePlayer(p: Player) {
    const i = players.indexOf(p);
    if (i < 0) return;
    players.splice(i, 1);
    if (p.pilot && match) match.removePilot(p.pilot);
    p.pilot = null;
    p.marker?.remove();
    if (p.src.t === 'pad') sendTo(p.src.id, { t: 'kicked' });
    if (p.src.t === 'touch') showTouch(false);
    for (const q of players) welcome(q);
    renderLobby();
  }

  // ------------------------------------------------------------------------------------------------------- input
  const keys = new Set<string>();
  const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyU', 'KeyQ', 'KeyE', 'KeyC', 'ControlLeft', 'ShiftLeft', 'ShiftRight']);
  const inView = () => {
    const r = screenEl.getBoundingClientRect();
    return r.bottom > 80 && r.top < innerHeight - 80;
  };
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!inView()) return;
    if (state === 'match' && GAME_KEYS.has(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (state === 'match' && ['Space', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyU'].includes(e.code)) anyButton();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'match') setPause(!paused);
    } else if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyF') fullscreen();
    else if (e.code === 'Enter') {
      if (state === 'lobby') {
        if (!players.some((p) => p.src.t === 'kb')) addPlayer({ t: 'kb' }, 'Keyboard');
        else startMatch();
        e.preventDefault();
      } else if (state === 'results') {
        startMatch();
        e.preventDefault();
      } else if (paused) setPause(false);
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const gpPrev: Record<number, boolean[]> = {};
  function pollPads() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      if (!gp) continue;
      const b = gp.buttons.map((x) => x.pressed);
      const prev = gpPrev[gp.index] || [];
      gpPrev[gp.index] = b;
      const press = (n: number) => b[n] && !prev[n];
      let p = players.find((q) => q.src.t === 'gp' && q.src.i === gp.index);
      if (!p && state !== 'match' && press(0)) {
        addPlayer({ t: 'gp', i: gp.index }, `${L('Stik', 'Pad')} ${gp.index + 1}`);
        continue;
      }
      if (!p) continue;
      let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      if (Math.hypot(x, y) < 0.18) x = y = 0;
      if (b[14]) x = -1;
      if (b[15]) x = 1;
      if (b[12]) y = -1;
      if (b[13]) y = 1;
      p.ctl.mx = x;
      p.ctl.mz = y;
      // tata letak stik PS (sama dengan pad sentuh): ✕ umpan/tekan, ○ tembak/sliding, □ lambung/tekel, △ terobosan,
      // L1 ganti pemain, R1 finesse/rekan menekan, L2 kontrol rapat/jockey, R2 sprint
      p.ctl.a = b[0];
      p.ctl.b = b[1];
      p.ctl.d = b[2];
      p.ctl.c = b[3];
      p.ctl.lb = b[4];
      p.ctl.rb = b[5];
      p.ctl.lt = b[6] || (gp.buttons[6]?.value ?? 0) > 0.3;
      p.ctl.sprint = b[7] || (gp.buttons[7]?.value ?? 0) > 0.3;
      if (state === 'match' && (press(0) || press(1) || press(2) || press(3))) anyButton();
      if (state !== 'match' && (press(14) || press(15))) {
        p.side = press(14) ? 0 : 1;
        renderLobby();
      }
      if (press(9)) {
        if (state === 'match') setPause(!paused);
        else startMatch();
      }
      if (paused && press(0)) setPause(false);
    }
  }
  function pollKeys() {
    const p = players.find((q) => q.src.t === 'kb');
    if (!p) return;
    const k = (c: string) => keys.has(c);
    let x = (k('ArrowRight') || k('KeyD') ? 1 : 0) - (k('ArrowLeft') || k('KeyA') ? 1 : 0);
    let y = (k('ArrowDown') || k('KeyS') ? 1 : 0) - (k('ArrowUp') || k('KeyW') ? 1 : 0);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    p.ctl.mx = x;
    p.ctl.mz = y;
    p.ctl.a = k('Space') || k('KeyJ');
    p.ctl.b = k('KeyK');
    p.ctl.c = k('KeyL');
    p.ctl.d = k('KeyI') || k('KeyU');
    p.ctl.lb = k('KeyQ');
    p.ctl.rb = k('KeyE');
    p.ctl.lt = k('KeyC') || k('ControlLeft');
    p.ctl.sprint = k('ShiftLeft') || k('ShiftRight');
  }

  let touchPad: BolaPadUI | null = null;
  function showTouch(on: boolean) {
    if (on && !touchPad) {
      touchPad = new BolaPadUI({
        root: touchEl,
        haptics: true,
        onPause: () => state === 'match' && setPause(!paused),
        onChange: (s) => {
          const p = players.find((q) => q.src.t === 'touch');
          if (!p) return;
          const was = p.ctl.a || p.ctl.b || p.ctl.c || p.ctl.d;
          p.ctl.mx = s.x;
          p.ctl.mz = s.y;
          p.ctl.a = s.a;
          p.ctl.b = s.b;
          p.ctl.c = s.c;
          p.ctl.d = s.d;
          p.ctl.lt = s.j;
          p.ctl.rb = s.r;
          p.ctl.lb = s.l;
          p.ctl.sprint = s.sprint;
          if (!was && (s.a || s.b || s.c || s.d)) anyButton();
        },
      });
    } else if (!on && touchPad) {
      touchPad.destroy();
      touchPad = null;
    }
    touchEl.hidden = !touchPad || state !== 'match';
  }

  /** Tombol apa saja saat tayangan ulang = lewati. */
  function anyButton() {
    if (match && state === 'match' && (match.phase === 'replay' || match.phase === 'goal')) match.skipReplay();
  }

  // ------------------------------------------------------------------------------------------------------- dunia
  let stadium: Stadium | null = null;
  let stadKey = '';
  let match: Match | null = null;
  let views: ManView[] = [];
  let ballView: BallView | null = null;
  let pose = new Float32Array(0);
  let demo = false;

  function disposeTree(o: THREE.Object3D) {
    o.traverse((c: any) => {
      c.geometry?.dispose?.();
      const ms = Array.isArray(c.material) ? c.material : c.material ? [c.material] : [];
      for (const m of ms) {
        for (const v of Object.values(m) as unknown[]) if (v instanceof THREE.Texture) v.dispose();
        m.dispose();
      }
    });
  }
  function useStadium(f: Format) {
    const key = `${f.n}|${settings.night}`;
    if (stadium && stadKey === key) return stadium;
    if (stadium) {
      scene.remove(stadium.group);
      disposeTree(stadium.group);
    }
    stadium = new Stadium(f, settings.night, quality);
    stadKey = key;
    scene.add(stadium.group);
    scene.fog = new THREE.Fog(settings.night ? '#0b1022' : '#c9dff2', 260, 900);
    scene.background = new THREE.Color(settings.night ? '#0b1022' : '#c9dff2');
    (scene.environment as THREE.Texture | null)?.dispose();
    scene.environment = settings.night ? skyEnvironment(renderer, '#05070f', '#2a3550', '#1c2a18') : skyEnvironment(renderer, '#5d8fd8', '#d7e8f6', '#3f6a30');
    scene.environmentIntensity = settings.night ? 0.45 : 0.6;
    crowdKey = '';
    return stadium;
  }
  let crowdKey = '';

  function events(): MatchEvents {
    return {
      whistle: (k) => !demo && audio.whistle(k),
      kick: (pw, x) => !demo && audio.kick(pw, x),
      goal: (t, scorer, own) => {
        const b = match!.ball;
        stadium?.netHit(t.dir, b.z, b.y, tAll);
        if (demo) return;
        audio.goal();
        const min = match!.minute;
        const pl = scorer?.pilot ? players.find((q) => q.key === scorer.pilot!.key) : null;
        const who = own ? `${L('Bunuh diri', 'Own goal')} ${scorer?.name ?? ''}` : `${scorer?.name ?? ''}${pl ? ` (${pl.name})` : ''}`;
        centerEl.innerHTML = `<div class="bg-goal" style="--tc:${t.kit.shirt}"><b>${L('GOL!', 'GOAL!')}</b><span>${esc(who)} ${min}'</span><small>${esc(t.def.name)}</small></div>`;
        flashScore();
      },
      msg: (text, sub) => !demo && banner(text, sub),
      save: () => {
        if (demo) return;
        audio.save();
        banner(L('Diselamatkan kiper!', 'Saved by the keeper!'));
      },
      post: () => {
        if (demo) return;
        audio.post();
        banner(L('Kena tiang!', 'Off the post!'));
      },
      net: () => !demo && audio.net(),
      miss: () => !demo && audio.oh(),
      tackle: () => !demo && audio.tackle(),
      buzz: (p, ms) => {
        const pl = players.find((q) => q.key === p.key);
        if (!pl) return;
        if (pl.src.t === 'pad') sendTo(pl.src.id, { t: 'buzz', ms });
        else if (pl.src.t === 'touch' && navigator.vibrate) navigator.vibrate(ms as any);
      },
      end: () => {},
      half: () => {},
    };
  }

  function buildMatch(isDemo: boolean) {
    const f = fmtOf();
    const st = useStadium(f);
    const ks = kits();
    const ck = `${ks[0].shirt}|${ks[1].shirt}`;
    if (crowdKey !== ck) {
      // penonton diwarnai ulang hanya saat tim berganti
      const g = st.group.children.find((c) => (c as any).isInstancedMesh);
      if (g) {
        st.group.remove(g);
        disposeTree(g);
      }
      st.crowd(ks[0].shirt, ks[1].shirt);
      crowdKey = ck;
    }
    for (const v of views) {
      scene.remove(v.root);
      v.dispose();
    }
    if (ballView) scene.remove(ballView.root);
    demo = isDemo;
    const lv = [0.55, 0.75, 0.92][settings.level] ?? 0.75;
    // tim berisi manusia: rekan AI cukup pintar; tim CPU mengikuti level
    const hasH = (s: 0 | 1) => !isDemo && players.some((p) => p.side === s);
    const skills: [number, number] = isDemo ? [0.8, 0.8] : [hasH(0) ? 0.8 : lv, hasH(1) ? 0.8 : lv];
    const m = new Match(f, [team(0), team(1)], ks, skills, isDemo ? 8 : settings.minutes, events(), isDemo);
    match = m;
    views = m.men.map((man, i) => {
      const v = new ManView(man.team.kit, man.gk ? man.team.def.gk : null, man.num, i * 3 + man.team.side, quality.shadows, blob);
      scene.add(v.root);
      return v;
    });
    ballView = new BallView(quality.shadows, blob);
    scene.add(ballView.root);
    pose = new Float32Array(m.stride);
    camX = 0;
    return m;
  }

  function attachPilot(p: Player) {
    if (!match || demo) return;
    p.pilot = match.addPilot(p.key, p.name, p.color, p.side);
  }

  function startAttract() {
    buildMatch(true);
    hudEl.hidden = true;
    markersEl.innerHTML = '';
    introT = 0;
  }

  let introT = 0;
  function startMatch() {
    if (!players.length) {
      flashLobby(L('Tambah pemain dulu: scan QR pakai HP, tekan Enter (keyboard), atau tombol A di stik.', 'Add a player first: scan the QR code with a phone, press Enter (keyboard), or press A on a controller.'));
      return;
    }
    audio.init();
    audio.setMuted(audio.muted);
    const m = buildMatch(false);
    for (const p of players) {
      p.pilot = null;
      attachPilot(p);
      p.ctx = undefined;
      p.hud = '';
    }
    markersEl.innerHTML = '';
    for (const p of players) {
      const el = document.createElement('div');
      el.className = 'bm';
      el.style.setProperty('--pc', p.color);
      el.innerHTML = `<b>P${players.indexOf(p) + 1}</b><span>${esc(p.name)}</span><i class="bm-pw"><i></i></i>`;
      markersEl.appendChild(el);
      p.marker = el;
    }
    state = 'match';
    root.dataset.state = 'match';
    paused = false;
    lobbyEl.hidden = true;
    resultsEl.hidden = true;
    pauseEl.hidden = true;
    hudEl.hidden = false;
    touchEl.hidden = !touchPad;
    centerEl.innerHTML = '';
    introT = 3.2;
    const [k0, k1] = kits();
    centerEl.innerHTML = `<div class="bi"><p><i style="background:${k0.shirt}"></i>${esc(team(0).name)}</p><span>vs</span><p><i style="background:${k1.shirt}"></i>${esc(team(1).name)}</p><small>${esc(fmtOf().label)} · ${settings.minutes} ${L('menit', 'min')}</small></div>`;
    drawRadarBase();
    renderScore(true);
    sendAll(phaseMsg());
    remember();
    return m;
  }

  function toLobby() {
    state = 'lobby';
    root.dataset.state = 'lobby';
    resultsEl.hidden = true;
    pauseEl.hidden = true;
    paused = false;
    lobbyEl.hidden = false;
    touchEl.hidden = true;
    centerEl.innerHTML = '';
    for (const p of [...players]) if (!p.on && p.src.t === 'pad') removePlayer(p);
    for (const p of players) {
      p.pilot = null;
      p.marker?.remove();
      p.marker = undefined;
    }
    sendAll(phaseMsg());
    for (const p of players) welcome(p);
    startAttract();
    renderLobby();
  }

  function setPause(on: boolean) {
    if (state !== 'match') return;
    paused = on;
    pauseEl.hidden = !on;
    sendAll(phaseMsg());
  }

  // --------------------------------------------------------------------------------------------------------- HUD
  let bannerT = 0;
  function banner(text: string, sub = '') {
    bannerEl.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    bannerEl.classList.add('is-on');
    clearTimeout(bannerT);
    bannerT = window.setTimeout(() => bannerEl.classList.remove('is-on'), 2300);
  }
  let scoreCache = '';
  function renderScore(force = false) {
    const m = match!;
    const [a, b] = m.teams;
    const clock = m.phase === 'half' ? L('TURUN MINUM', 'HALF TIME') : m.phase === 'end' ? L('SELESAI', 'FULL TIME') : `${m.minute}'`;
    const key = `${a.score}|${b.score}|${clock}`;
    if (!force && key === scoreCache) return;
    scoreCache = key;
    $('[data-sa]').textContent = String(a.score);
    $('[data-sb]').textContent = String(b.score);
    $('[data-ta]').textContent = a.def.abbr;
    $('[data-tb]').textContent = b.def.abbr;
    $('[data-ta]').style.setProperty('--tc', a.kit.shirt);
    $('[data-tb]').style.setProperty('--tc', b.kit.shirt);
    $('[data-clock]').textContent = clock;
  }
  function flashScore() {
    const el = $('[data-scoreboard]');
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  }

  // radar: lapangan tampak atas di bawah tengah
  let radarBase: HTMLCanvasElement | null = null;
  function drawRadarBase() {
    const f = fmtOf();
    const W = 240, H = Math.round((W * f.W) / f.L);
    radar.width = W * 2;
    radar.height = H * 2;
    radar.style.aspectRatio = `${W} / ${H}`;
    const c = document.createElement('canvas');
    c.width = W * 2;
    c.height = H * 2;
    const g = c.getContext('2d')!;
    g.scale(2, 2);
    g.fillStyle = 'rgba(16,40,22,0.72)';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1;
    g.strokeRect(1, 1, W - 2, H - 2);
    g.beginPath();
    g.moveTo(W / 2, 1);
    g.lineTo(W / 2, H - 1);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, (f.L * 0.0915 * W) / f.L, 0, Math.PI * 2);
    g.stroke();
    const bd = (f.L * 0.165 * W) / f.L, bw = (Math.min(f.W * 0.63, 40.3) * H) / f.W;
    g.strokeRect(1, (H - bw) / 2, bd, bw);
    g.strokeRect(W - 1 - bd, (H - bw) / 2, bd, bw);
    radarBase = c;
  }
  function drawRadar() {
    const m = match!;
    if (!radarBase) return;
    const g = radar.getContext('2d')!;
    const W = radar.width / 2, H = radar.height / 2;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(radarBase, 0, 0, W, H);
    const sx = (x: number) => ((x + m.hl) / m.L) * W, sz = (z: number) => ((z + m.hw) / m.W) * H;
    for (const man of m.men) {
      g.beginPath();
      g.arc(sx(man.x), sz(man.z), man.pilot ? 4.4 : 3.2, 0, Math.PI * 2);
      g.fillStyle = man.gk ? man.team.def.gk : man.team.kit.shirt;
      g.fill();
      g.lineWidth = man.pilot ? 2 : 1;
      g.strokeStyle = man.pilot ? man.pilot.color : 'rgba(0,0,0,0.6)';
      g.stroke();
    }
    g.beginPath();
    g.arc(sx(m.ball.x), sz(m.ball.z), 2.6, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 1;
    g.stroke();
  }

  const tmpV = new THREE.Vector3();
  function updateMarkers() {
    const m = match!;
    const replay = m.phase === 'replay';
    const W = screenEl.clientWidth, H = screenEl.clientHeight;
    for (const p of players) {
      const el = p.marker;
      if (!el) continue;
      const man = p.pilot?.man;
      if (!man || replay || m.phase === 'end') {
        el.hidden = true;
        continue;
      }
      tmpV.set(man.x, 2.35 + man.y, man.z).project(cam);
      if (tmpV.z > 1) {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      el.style.transform = `translate(${((tmpV.x + 1) / 2) * W}px, ${((1 - tmpV.y) / 2) * H}px)`;
      const pw = p.pilot!.power;
      el.classList.toggle('is-charge', pw > 0);
      el.classList.toggle('is-lob', p.pilot!.lob);
      if (pw > 0) el.style.setProperty('--pw', pw.toFixed(2));
      el.classList.toggle('is-away', p.src.t === 'pad' && !p.on);
    }
  }

  /** Kirim konteks tombol (serang/bertahan) dan papan skor ke HP & kontrol sentuh, hanya saat berubah. */
  function syncPads() {
    const m = match!;
    const [a, b] = m.teams;
    for (const p of players) {
      const pl = p.pilot;
      if (!pl) continue;
      const ctx = pl.attack ? 1 : 0;
      const me = pl.man ? `#${pl.man.num} ${pl.man.name}` : '';
      const clock = m.phase === 'half' ? L('Turun minum', 'Half time') : `${m.minute}'`;
      const hud = `${a.score}|${b.score}|${clock}|${me}`;
      if (p.src.t === 'pad') {
        if (ctx !== p.ctx) {
          p.ctx = ctx;
          sendTo(p.src.id, { t: 'ctx', a: ctx });
        }
        if (hud !== p.hud) {
          p.hud = hud;
          sendTo(p.src.id, { t: 'hud', h: a.def.abbr, a: b.def.abbr, hc: a.kit.shirt, ac: b.kit.shirt, s: `${a.score} - ${b.score}`, c: clock, me });
        }
      } else if (p.src.t === 'touch' && touchPad) {
        touchPad.setMode(!!ctx);
        if (hud !== p.hud) {
          p.hud = hud;
          touchPad.setInfo({ h: a.def.abbr, a: b.def.abbr, hc: a.kit.shirt, ac: b.kit.shirt, s: `${a.score} - ${b.score}`, c: clock, me });
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------ hasil
  let endT = -1;
  function showResults() {
    const m = match!;
    state = 'results';
    root.dataset.state = 'results';
    touchEl.hidden = true;
    centerEl.innerHTML = '';
    const [a, b] = m.teams;
    const win = a.score === b.score ? null : a.score > b.score ? a : b;
    $('[data-res-title]').textContent = win ? L(`${win.def.name} menang!`, `${win.def.name} win!`) : L('Seri!', 'Draw!');
    $('[data-res-score]').innerHTML = `<span style="--tc:${a.kit.shirt}">${esc(a.def.abbr)}</span><b>${a.score} - ${b.score}</b><span style="--tc:${b.kit.shirt}">${esc(b.def.abbr)}</span>`;
    const goals = (s: 0 | 1) => m.goals.filter((g) => g.side === s).map((g) => {
      const pl = g.pilot ? players.find((q) => q.key === g.pilot) : null;
      return `<li>${esc(g.own ? `${g.name} (${L('bunuh diri', 'own goal')})` : g.name)}${pl ? ` <i style="--pc:${pl.color}">${esc(pl.name)}</i>` : ''} ${g.min}'</li>`;
    }).join('') || '<li class="is-none">–</li>';
    $('[data-res-goals]').innerHTML = `<ul>${goals(0)}</ul><ul>${goals(1)}</ul>`;
    const poss = a.st.poss + b.st.poss || 1;
    const pct = (x: number, y: number) => (y ? `${Math.round((x / y) * 100)}%` : '–');
    const row = (label: string, x: string, y: string) => `<tr><td>${x}</td><th scope="row">${label}</th><td>${y}</td></tr>`;
    $('[data-res-rows]').innerHTML =
      row(L('Penguasaan bola', 'Possession'), pct(a.st.poss, poss), pct(b.st.poss, poss)) +
      row(L('Tembakan', 'Shots'), String(a.st.shots), String(b.st.shots)) +
      row(L('Tepat sasaran', 'On target'), String(a.st.onTarget), String(b.st.onTarget)) +
      row(L('Umpan sukses', 'Pass accuracy'), pct(a.st.passOk, a.st.passes), pct(b.st.passOk, b.st.passes)) +
      row(L('Tekel berhasil', 'Tackles won'), String(a.st.tackles), String(b.st.tackles));
    resultsEl.hidden = false;
    for (const p of players) {
      if (p.src.t !== 'pad') continue;
      const mine = p.side === 0 ? a : b, opp = p.side === 0 ? b : a;
      sendTo(p.src.id, { t: 'phase', p: 'results', my: mine.score, opp: opp.score, win: mine.score > opp.score ? 1 : mine.score < opp.score ? -1 : 0, goals: p.pilot?.goals ?? 0, lead: p === lead(), teams: teamsInfo(), side: p.side });
    }
    resultsEl.querySelector<HTMLElement>('[data-act="again"]')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------------------------------------ lobi
  function renderLobby() {
    const list = $('[data-slots]');
    let html = '';
    const ti = teamsInfo();
    for (let i = 0; i < MAX_HUMANS; i++) {
      const p = players[i];
      if (p) {
        const dev = p.src.t === 'pad' ? L('HP', 'Phone') : p.src.t === 'kb' ? 'Keyboard' : p.src.t === 'gp' ? L('Stik', 'Controller') : L('Layar sentuh', 'Touch screen');
        html += `<li class="kl-slot is-on${p.on ? '' : ' is-away'}" style="--pc:${p.color}"><span class="kl-n">P${i + 1}</span><b>${esc(p.name)}</b><span class="kl-dev">${dev}${p.on ? '' : L(' · terputus', ' · disconnected')}</span><button type="button" class="bl-side" data-side="${p.key}" style="--tc:${ti[p.side].color}" title="${L('Ganti tim', 'Switch team')}">${esc(ti[p.side].abbr)} ⇄</button><button type="button" class="kl-x" data-rm="${p.key}" aria-label="${L('Keluarkan', 'Remove')} ${esc(p.name)}">✕</button></li>`;
      } else html += `<li class="kl-slot"><span class="kl-n">P${i + 1}</span><span class="kl-empty">${L('Kosong', 'Empty')}</span></li>`;
    }
    list.innerHTML = html;
    $('[data-count]').textContent = `${players.length}/${MAX_HUMANS}`;
    $<HTMLButtonElement>('[data-act="start"]').disabled = !players.length;
    for (const s of [0, 1] as const) {
      const t = team(s), k = kits()[s];
      const el = $(`[data-team-card="${s}"]`);
      el.style.setProperty('--k1', k.shirt);
      el.style.setProperty('--k2', k.shorts);
      el.querySelector('[data-team-name]')!.textContent = t.name;
      const hum = players.filter((p) => p.side === s);
      el.querySelector('[data-team-who]')!.textContent = hum.length ? hum.map((p) => p.name).join(', ') : 'CPU';
    }
    for (const el of root.querySelectorAll<HTMLElement>('[data-fmt]')) el.setAttribute('aria-pressed', String(+el.dataset.fmt! === settings.n));
    for (const el of root.querySelectorAll<HTMLElement>('[data-min]')) el.setAttribute('aria-pressed', String(+el.dataset.min! === settings.minutes));
    for (const el of root.querySelectorAll<HTMLElement>('[data-level]')) el.setAttribute('aria-pressed', String(+el.dataset.level! === settings.level));
    for (const el of root.querySelectorAll<HTMLElement>('[data-night]')) el.setAttribute('aria-pressed', String((el.dataset.night === '1') === settings.night));
    const touchBtn = root.querySelector<HTMLElement>('[data-act="touch"]');
    if (touchBtn) touchBtn.hidden = players.some((p) => p.src.t === 'touch');
  }
  let flashT = 0;
  function flashLobby(text: string) {
    const el = $('[data-flash]');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(flashT);
    flashT = window.setTimeout(() => (el.hidden = true), 4000);
  }
  function cycleTeam(s: 0 | 1, d: number) {
    const key = s === 0 ? 'home' : 'away';
    const other = s === 0 ? settings.away : settings.home;
    let i = TEAMS.findIndex((t) => t.id === settings[key]);
    do i = (i + d + TEAMS.length) % TEAMS.length;
    while (TEAMS[i].id === other);
    settings[key] = TEAMS[i].id;
    save(SETTINGS_KEY, settings);
    if (state === 'lobby') startAttract();
    for (const p of players) welcome(p);
  }

  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-fmt],[data-min],[data-level],[data-night],[data-rm],[data-side],[data-team-prev],[data-team-next]');
    if (!a) return;
    audio.init();
    audio.ui();
    const d = a.dataset;
    if (d.fmt) {
      settings.n = +d.fmt as 5 | 7 | 11;
      save(SETTINGS_KEY, settings);
      if (state === 'lobby') startAttract();
      for (const p of players) welcome(p);
    } else if (d.min) {
      settings.minutes = +d.min;
      save(SETTINGS_KEY, settings);
    } else if (d.level !== undefined) {
      settings.level = +d.level;
      save(SETTINGS_KEY, settings);
    } else if (d.night !== undefined) {
      settings.night = d.night === '1';
      save(SETTINGS_KEY, settings);
      if (state === 'lobby') startAttract();
    } else if (d.teamPrev !== undefined) cycleTeam(+d.teamPrev as 0 | 1, -1);
    else if (d.teamNext !== undefined) cycleTeam(+d.teamNext as 0 | 1, 1);
    else if (d.rm) {
      const p = players.find((q) => q.key === d.rm);
      if (p) removePlayer(p);
    } else if (d.side) {
      const p = players.find((q) => q.key === d.side);
      if (p) {
        p.side = p.side === 0 ? 1 : 0;
        welcome(p);
      }
    } else {
      const act = d.act;
      if (act === 'start' || act === 'again') startMatch();
      else if (act === 'lobby') toLobby();
      else if (act === 'resume') setPause(false);
      else if (act === 'quit') {
        setPause(false);
        toLobby();
      } else if (act === 'kb') {
        if (!players.some((p) => p.src.t === 'kb')) addPlayer({ t: 'kb' }, 'Keyboard');
      } else if (act === 'touch') {
        if (!players.some((p) => p.src.t === 'touch')) addPlayer({ t: 'touch' }, L('Kamu', 'You'));
        fullscreen(true);
      } else if (act === 'fullscreen') fullscreen();
      else if (act === 'sound') toggleMute();
      else if (act === 'copy') navigator.clipboard?.writeText(padUrl()).then(() => flashLobby(L('Tautan gamepad disalin. Kirim ke teman yang ada di ruangan ini.', 'Gamepad link copied. Send it to friends in the same room.')));
    }
    renderLobby();
  });

  function toggleMute() {
    audio.init();
    audio.setMuted(!audio.muted);
    save('gz-mute', audio.muted);
    const b = $('[data-act="sound"]');
    b.setAttribute('aria-pressed', String(!audio.muted));
    b.classList.toggle('is-off', audio.muted);
  }
  $('[data-act="sound"]').classList.toggle('is-off', audio.muted);
  $('[data-act="sound"]').setAttribute('aria-pressed', String(!audio.muted));

  function fullscreen(force = false) {
    const d = document as any;
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      if (!force) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
      return;
    }
    const f = (screenEl as any).requestFullscreen || (screenEl as any).webkitRequestFullscreen;
    if (f) Promise.resolve(f.call(screenEl)).then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {});
    else root.classList.toggle('is-max');
  }
  function remember() {
    const recent = load<string[]>('gz-recent', []);
    const arr = Array.isArray(recent) ? recent : [];
    save('gz-recent', ['sepak-bola', ...arr.filter((s) => s !== 'sepak-bola')].slice(0, 8));
  }

  // ----------------------------------------------------------------------------------------------------- kamera
  let camX = 0;
  let camMode = '';
  function hfovFor(f: Format) {
    return 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(f.cam.fov) / 2) * (16 / 9));
  }
  function setFov(hf: number) {
    const aspect = W / H;
    const vf = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / aspect));
    cam.fov = Math.max(18, Math.min(72, vf));
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
  function camera(dt: number, bx: number, bz: number) {
    const m = match!;
    const f = m.fmt;
    const hf = hfovFor(f);
    const k = (r: number) => 1 - Math.exp(-dt * r);
    if (introT > 0) {
      // pembukaan: kamera menyapu stadion dari tinggi
      const t = 1 - introT / 3.2;
      const a = -0.9 + t * 1.1;
      const R = f.L * 0.75;
      cam.position.set(Math.sin(a) * R, f.L * 0.32 - t * f.L * 0.1, Math.cos(a) * R + f.W * 0.2);
      cam.lookAt(0, 0, 0);
      setFov(hf * 1.15);
      camMode = 'intro';
      return;
    }
    if (m.phase === 'replay') {
      // tayangan ulang: kamera rendah dekat bola, berputar pelan
      const a = m.replayT * 0.22 + (m.goals.length ? m.teams[m.goals[m.goals.length - 1].side].dir * -1.2 : 0) + 1.2;
      tmpV.set(bx + Math.sin(a) * 11, 3.2, bz + Math.cos(a) * 11);
      if (camMode !== 'replay') cam.position.copy(tmpV);
      cam.position.lerp(tmpV, k(3));
      cam.lookAt(bx, 0.8, bz);
      setFov(hf * 0.9);
      camMode = 'replay';
      return;
    }
    if (m.phase === 'goal' && m.scorer) {
      const s = m.scorer;
      tmpV.set(s.x + 4, 3.4, s.z + 8);
      cam.position.lerp(tmpV, k(1.6));
      cam.lookAt(s.x, 1.1, s.z);
      setFov(hf * 0.75);
      camMode = 'goal';
      return;
    }
    const { d, h } = f.cam;
    const dist = Math.hypot(d + m.hw, h);
    const halfW = dist * Math.tan(hf / 2);
    const lim = Math.max(0, m.hl + 8 - halfW);
    const fx = Math.max(-lim, Math.min(lim, bx + (m.phase === 'play' ? m.ball.vx * 0.3 : 0)));
    if (camMode !== 'tv') camX = fx;
    camX += (fx - camX) * k(2.4);
    const want = new THREE.Vector3(camX, h, m.hw + d);
    if (camMode !== 'tv') cam.position.copy(want);
    else cam.position.lerp(want, k(4));
    cam.lookAt(camX, 0, bz * 0.3 - m.hw * 0.06);
    setFov(hf);
    camMode = 'tv';
  }

  // ------------------------------------------------------------------------------------------------------ render
  let W = 0, H = 0;
  function resize() {
    const r = screenEl.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
  }
  new ResizeObserver(resize).observe(screenEl);

  let last = performance.now();
  let tAll = 0;
  let frameAvg = 16;
  let resT = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dtRaw = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    const r = screenEl.getBoundingClientRect();
    const visible = r.bottom > 0 && r.top < innerHeight;
    pollKeys();
    pollPads();
    const m = match;
    if (!m || !stadium) return;
    // di luar pertandingan (demo di lobi) tidak ada yang dihitung bila lapangan tak terlihat: hemat CPU/baterai
    if (!visible && state !== 'match') return;
    // pilot HP yang terputus dilepas (pemainnya kembali dikendalikan AI), dipasang lagi saat tersambung
    if (state === 'match') {
      for (const p of players) {
        if (p.src.t === 'pad' && !p.on && p.pilot) {
          m.removePilot(p.pilot);
          p.pilot = null;
        } else if (p.on && !p.pilot) attachPilot(p);
        if (p.pilot) p.pilot.ctl = p.ctl;
      }
    }
    const dt = paused ? 0 : dtRaw;
    tAll += dt;
    if (dt > 0) {
      if (introT > 0) {
        introT -= dt;
        if (introT <= 0) {
          centerEl.innerHTML = '';
          introT = 0;
        }
      } else {
        const n = Math.ceil(dt / (1 / 60));
        for (let i = 0; i < n; i++) m.step(dt / n);
      }
      stadium.update(dt, tAll, m.excite);
    }
    if (state === 'match') {
      if (m.phase === 'play' || m.phase === 'restart' || m.phase === 'replay') {
        if (centerEl.firstElementChild?.classList.contains('bg-goal')) centerEl.innerHTML = '';
      }
      if (m.phase === 'end') {
        if (endT < 0) endT = 3.2;
        endT -= dt;
        if (endT <= 0 && resultsEl.hidden) {
          endT = -1;
          showResults();
        }
      } else endT = -1;
      audio.crowd(true, m.excite, dt);
    } else if (state === 'lobby') {
      audio.crowd(false, 0, dt);
      // pertandingan pamer diulang saat habis
      if (m.phase === 'end' && m.phaseT > 4) startAttract();
    }
    if (!visible) return;
    const replay = m.phase === 'replay';
    if (replay) m.replayFrame(pose);
    else m.snapshot(pose);
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      v.update(pose, i * 9, dtRaw);
      const man = m.men[i];
      const pilot = !replay && state === 'match' && man.pilot ? man.pilot.color : null;
      v.setPilot(pilot);
    }
    const bo = m.men.length * 9;
    ballView!.update(pose[bo], pose[bo + 1], pose[bo + 2]);
    camera(dtRaw, pose[bo], pose[bo + 2]);
    renderer.render(scene, cam);
    if (state === 'match') {
      renderScore();
      drawRadar();
      updateMarkers();
      syncPads();
      root.classList.toggle('is-replay', replay);
    }
    frameAvg += (dtRaw * 1000 - frameAvg) * 0.05;
    resT += dtRaw;
    if (resT > 2) {
      resT = 0;
      if (frameAvg > 22 && dpr > 0.6) { dpr = Math.max(0.6, dpr * 0.85); resize(); }
      else if (frameAvg < 15 && dpr < maxDpr) { dpr = Math.min(maxDpr, dpr * 1.1); resize(); }
    }
  }

  setInterval(() => {
    if (state !== 'lobby') return;
    for (const p of [...players]) {
      if (p.src.t === 'pad' && !p.on) {
        p.away += 1;
        if (p.away > 30) removePlayer(p);
      }
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'match' && !paused) setPause(true);
  });
  addEventListener('pagehide', () => sendAll({ t: 'phase', p: 'closed' }));

  resize();
  connect();
  startAttract();
  renderLobby();
  loadingEl.hidden = true;
  root.dataset.state = 'lobby';
  if (coarse) root.classList.add('is-touch');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
  (window as any).__bola = { players, get match() { return match; }, startMatch, addPlayer, ACT };
}
