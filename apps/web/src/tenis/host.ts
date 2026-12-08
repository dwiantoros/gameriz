// Halaman /game-online/tenis: layar utama (laptop/TV) Center Court Tennis. Lobi (QR untuk HP, pemain dan timnya,
// tunggal/ganda, format, level CPU, jenis lapangan), input (HP sebagai raket lewat ruang party, keyboard, stik Gamepad
// API, layar sentuh), pertandingan dengan kamera di belakang baseline, papan skor ala siaran, panggilan wasit,
// dan hasil + statistik. Di lobi dua tim CPU bermain di latar.
import { skyEnvironment } from '../lib/human';
import { soundUnlock } from '../lib/sound-unlock';
import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import * as X from '../kart/tex';
import { Party, randomCode, randomId } from '../kart/net';
import { TenisAudio } from './audio';
import { Arena, LOOKS, type Quality } from './court';
import { TenisPadUI } from './padui';
import { ACT, DW, HL, Match, SURFACES, type Pilot, type SimEvents, type Player as SimPlayer } from './sim';
import { BallView, PlayerView, type Outfit } from './view';
import { EN, L, PAD_PATH } from '../lib/ui-lang';

type Src = { t: 'kb' } | { t: 'gp'; i: number } | { t: 'pad'; id: string } | { t: 'touch' };
interface Player {
  key: string;
  name: string;
  color: string;
  src: Src;
  on: boolean;
  side: 0 | 1;
  pilot?: Pilot | null;
  cue?: string;
  hud?: string;
  marker?: HTMLElement;
}

const MAX_HUMANS = 4;
const PCOL = ['#38a8ff', '#ff4d6d', '#ffd166', '#2fe08a'];
const SETTINGS_KEY = 'gz-tenis-settings';
const TEAM = [
  { name: L('Biru', 'Blue'), color: '#2563eb', outfit: [{ shirt: '#1d4ed8', shorts: '#f8fafc', trim: '#0f172a' }, { shirt: '#3b82f6', shorts: '#f8fafc', trim: '#1e293b' }] },
  { name: L('Merah', 'Red'), color: '#e11d48', outfit: [{ shirt: '#dc2626', shorts: '#111827', trim: '#e5e7eb' }, { shirt: '#f43f5e', shorts: '#1f2937', trim: '#f1f5f9' }] },
];
const FORMATS = ['1 game', L('Best of 3 game', 'Best of 3 games'), '1 set'];
const COURTS: Record<string, string> = { hard: 'Hard court', grass: L('Rumput', 'Grass'), clay: L('Tanah liat', 'Clay'), night: L('Indoor malam', 'Indoor night') };
/** "Tim Biru" / "Blue team". */
const teamLabel = (name: string) => (EN ? `${name} team` : `Tim ${name}`);
/** koreksi jeda (detik) antara ayunan nyata dan sampainya pesan: HP lewat internet lebih lambat */
const LAG: Record<Src['t'], number> = { pad: 0.11, kb: 0.02, gp: 0.03, touch: 0.04 };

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

const root = document.querySelector<HTMLElement>('[data-tenis]');
if (root) boot(root);

function boot(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const screenEl = $('[data-screen]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const hudEl = $('[data-hud]');
  const centerEl = $('[data-center]');
  const lobbyEl = $('[data-lobby]');
  const resultsEl = $('[data-results]');
  const pauseEl = $('[data-pause]');
  const touchEl = $('[data-touch]');
  const loadingEl = $('[data-loading]');
  const markersEl = $('[data-markers]');
  const bannerEl = $('[data-banner]');
  const speedEl = $('[data-speed]');

  const coarse = matchMedia('(pointer: coarse)').matches;
  const weak = coarse || (navigator.hardwareConcurrency || 4) <= 4 || new URLSearchParams(location.search).get('q') === 'low';
  const quality: Quality = weak ? { shadows: false, crowd: 0.5, shadowSize: 1024 } : { shadows: true, crowd: 1, shadowSize: 2048 };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance' });
  } catch {
    loadingEl.textContent = L('Browser ini belum mendukung WebGL. Coba Chrome atau Edge versi terbaru.', 'This browser does not support WebGL yet. Try the latest Chrome or Edge.');
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  X.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const maxDpr = Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 1.6);
  let dpr = maxDpr;

  const scene = new THREE.Scene();
  const blob = X.blob();
  const audio = new TenisAudio();
  soundUnlock($('[data-screen]'), audio);
  audio.muted = load('gz-mute', false as boolean);
  const cam = new THREE.PerspectiveCamera(37, 16 / 9, 0.3, 600);

  // ------------------------------------------------------------------------------------------------- pengaturan
  const settings = load(SETTINGS_KEY, { doubles: true, format: 1, level: 1, court: 'hard' });
  if (![0, 1, 2].includes(settings.format)) settings.format = 1;
  if (![0, 1, 2].includes(settings.level)) settings.level = 1;
  if (!LOOKS[settings.court]) settings.court = 'hard';

  const players: Player[] = [];
  let state: 'lobby' | 'match' | 'results' = 'lobby';
  let paused = false;

  // ------------------------------------------------------------------------------------------------------ party
  const hostId = sessionStorage.getItem('gz-tenis-host') || randomId();
  sessionStorage.setItem('gz-tenis-host', hostId);
  let code = sessionStorage.getItem('gz-tenis-code') || randomCode();
  let party: Party | null = null;
  const netDot = $('[data-net]');
  function connect() {
    sessionStorage.setItem('gz-tenis-code', code);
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
  const padUrl = () => `${location.origin}${PAD_PATH.tenis}?r=${code}`;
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
      el.textContent = `${location.host.replace(/^www\./, '')}${PAD_PATH.tenis}`;
    }
  }

  const padPlayer = (id: string) => players.find((p) => p.src.t === 'pad' && p.src.id === id);
  const lead = () => players[0];
  const teamsInfo = () => TEAM.map((t) => ({ name: teamLabel(t.name), color: t.color }));
  function phaseMsg(): Record<string, unknown> {
    return { t: 'phase', p: state === 'match' ? (paused ? 'pause' : 'match') : state, teams: teamsInfo(), fmt: `${settings.doubles ? L('Ganda', 'Doubles') : L('Tunggal', 'Singles')} · ${FORMATS[settings.format]}` };
  }
  function welcome(p: Player) {
    if (p.src.t !== 'pad') return;
    sendTo(p.src.id, { t: 'welcome', g: 'tenis', n: players.indexOf(p) + 1, color: p.color, name: p.name, lead: lead() === p, side: p.side, teams: teamsInfo() });
    sendTo(p.src.id, phaseMsg());
    p.cue = undefined;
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
    if (msg.t === 'sw') {
      const pow = Math.max(0.2, Math.min(1, (+msg.p || 60) / 100));
      const kind = [0, 1, 2].includes(+msg.k) ? +msg.k : 0;
      const aim = msg.a === null || msg.a === undefined || Number.isNaN(+msg.a) ? NaN : Math.max(-1, Math.min(1, +msg.a / 100));
      swing(p, pow, kind, aim);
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
    const n0 = players.filter((p) => p.side === 0).length, n1 = players.length - n0;
    const p: Player = { key: randomId(6), name, color, src, on: true, side: n1 < n0 ? 1 : 0 };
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

  /** ayunan dari pemain mana pun (HP, keyboard, stik, sentuh) */
  function swing(p: Player, pow: number, kind: number, aim: number) {
    if (state !== 'match' || paused || !match || !p.pilot || introT > 0) return;
    match.swing(p.pilot, { t: match.t - LAG[p.src.t], pow, kind, aim });
  }

  // ------------------------------------------------------------------------------------------------------- input
  const keys = new Set<string>();
  const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyJ', 'KeyK', 'KeyL', 'ShiftLeft', 'ShiftRight']);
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
    const kb = players.find((q) => q.src.t === 'kb');
    if (state === 'match' && kb && ['Space', 'KeyJ', 'KeyK', 'KeyL'].includes(e.code)) {
      const aim = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const pow = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0.72;
      swing(kb, pow, e.code === 'KeyK' ? 1 : e.code === 'KeyL' ? 2 : 0, aim ? aim * 0.85 : NaN);
    }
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
      const p = players.find((q) => q.src.t === 'gp' && q.src.i === gp.index);
      if (!p) {
        if (state !== 'match' && press(0)) addPlayer({ t: 'gp', i: gp.index }, `${L('Stik', 'Pad')} ${gp.index + 1}`);
        continue;
      }
      const ax = gp.axes[0] || 0;
      const aim = Math.abs(ax) > 0.3 ? ax : b[14] ? -1 : b[15] ? 1 : NaN;
      const pow = 0.62 + 0.38 * (gp.buttons[7]?.value ?? 0);
      if (state === 'match') {
        if (press(0)) swing(p, pow, 0, aim);
        else if (press(2) || press(1)) swing(p, pow, 1, aim);
        else if (press(3)) swing(p, pow, 2, aim);
      } else if (press(14) || press(15)) {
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

  let touchPad: TenisPadUI | null = null;
  function showTouch(on: boolean) {
    if (on && !touchPad) {
      touchPad = new TenisPadUI({
        haptics: true,
        root: touchEl,
        mode: 'touch',
        onPause: () => state === 'match' && setPause(!paused),
        onSwing: (pow, kind, aim) => {
          const p = players.find((q) => q.src.t === 'touch');
          if (p) swing(p, pow, kind, aim);
        },
      });
    } else if (!on && touchPad) {
      touchPad.destroy();
      touchPad = null;
    }
    touchEl.hidden = !touchPad || state !== 'match';
  }

  // ------------------------------------------------------------------------------------------------------- dunia
  let arena: Arena | null = null;
  let arenaKey = '';
  let match: Match | null = null;
  let views: PlayerView[] = [];
  let ballView: BallView | null = null;
  let demo = false;
  let excite = 0;
  let deadT = 0;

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
  function useArena() {
    const key = settings.court;
    if (arena && arenaKey === key) return arena;
    if (arena) {
      scene.remove(arena.group);
      disposeTree(arena.group);
    }
    const look = LOOKS[key];
    arena = new Arena(look, quality, blob);
    arenaKey = key;
    scene.add(arena.group);
    scene.background = new THREE.Color(look.sky);
    scene.fog = new THREE.Fog(look.sky, 90, 300);
    renderer.toneMappingExposure = look.night ? 1.05 : 1.0;
    (scene.environment as THREE.Texture | null)?.dispose();
    scene.environment = skyEnvironment(renderer, look.night ? '#0a0d18' : '#6f9fe0', look.sky, look.night ? '#1a1c28' : '#4c5a43');
    scene.environmentIntensity = look.night ? 0.4 : 0.6;
    return arena;
  }

  function events(): SimEvents {
    return {
      hit: (_p, kmh, kind) => {
        if (!demo) audio.hit(kmh);
        if (kind === 'serve' && !demo) showSpeed(kmh);
        excite = Math.min(1, excite + 0.08);
      },
      bounce: (x, z, sp, inCourt) => {
        arena?.mark(x, z);
        if (!demo) audio.bounce(sp);
        void inCourt;
      },
      net: () => !demo && audio.net(),
      call: (label, speech, team) => {
        if (demo) return;
        banner(label, team);
        audio.call(speech);
      },
      point: (t) => {
        if (demo) return;
        const r = match!.rally;
        audio.applause(Math.min(1, 0.3 + r * 0.08));
        excite = 1;
        match!.react(t);
        flashScore();
      },
      game: () => {},
      end: () => {
        if (!demo) setTimeout(() => state === 'match' && showResults(), 2600);
      },
      buzz: (pl, ms) => {
        const p = players.find((q) => q.pilot === pl);
        if (!p || demo) return;
        if (p.src.t === 'pad') sendTo(p.src.id, { t: 'buzz', ms });
        else if (p.src.t === 'touch' && navigator.vibrate) navigator.vibrate(ms as any);
      },
      serveReady: () => {},
    };
  }

  function names(isDemo: boolean): [string[], string[]] {
    const cpu = ['Rafi', 'Dimas', 'Aldo', 'Bima', 'Nadia', 'Sekar', 'Tara', 'Gilang'];
    const sh = cpu.sort(() => Math.random() - 0.5);
    void isDemo;
    return [[sh[0], sh[1]], [sh[2], sh[3]]];
  }

  function buildMatch(isDemo: boolean) {
    useArena();
    for (const v of views) {
      scene.remove(v.root);
      v.dispose();
    }
    if (ballView) scene.remove(ballView.root);
    demo = isDemo;
    const lv = [0.5, 0.72, 0.92][settings.level] ?? 0.72;
    const hasH = (s: 0 | 1) => !isDemo && players.some((p) => p.side === s);
    const skills: [number, number] = isDemo ? [0.82, 0.82] : [hasH(0) ? 0.86 : lv, hasH(1) ? 0.86 : lv];
    const m = new Match({ doubles: settings.doubles, format: isDemo ? 2 : settings.format, surface: SURFACES[settings.court], skills, demo: isDemo }, names(isDemo), events());
    match = m;
    views = m.men.map((man) => {
      const humanColor = null;
      const o: Outfit = { ...TEAM[man.team].outfit[man.slot], band: humanColor };
      const v = new PlayerView(o, man.seed, quality.shadows, blob);
      scene.add(v.root);
      return v;
    });
    ballView = new BallView(quality.shadows, blob);
    scene.add(ballView.root);
    camX = 0;
    deadT = 0;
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
      flashLobby(L('Tambah pemain dulu: scan QR pakai HP, tekan Enter untuk keyboard, atau tombol A di stik.', 'Add a player first: scan the QR code with a phone, press Enter for the keyboard, or press A on a controller.'));
      return;
    }
    // kamera di belakang tim Biru: bila semua manusia di tim Merah, pindahkan ke Biru
    if (!players.some((p) => p.side === 0)) for (const p of players) p.side = 0;
    const per = [0, 1].map((s) => players.filter((p) => p.side === s).length);
    if (!settings.doubles && (per[0] > 1 || per[1] > 1)) {
      settings.doubles = true;
      save(SETTINGS_KEY, settings);
      flashLobby(L('Lebih dari satu pemain di satu tim, jadi pertandingan diubah ke ganda.', 'More than one player on a team, so the match was switched to doubles.'));
    }
    audio.init();
    audio.setMuted(audio.muted);
    const m = buildMatch(false);
    for (const p of players) {
      p.pilot = null;
      attachPilot(p);
      p.cue = undefined;
      p.hud = '';
    }
    views.forEach((v, i) => {
      const pl = m.men[i].pilot;
      if (pl) v.setPilot(pl.color);
    });
    markersEl.innerHTML = '';
    for (const p of players) {
      const el = document.createElement('div');
      el.className = 'bm';
      el.style.setProperty('--pc', p.color);
      el.innerHTML = `<b>P${players.indexOf(p) + 1}</b><span>${esc(p.name)}</span>`;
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
    introT = 3.2;
    const tn = (s: 0 | 1) => teamName(s);
    centerEl.innerHTML = `<div class="bi"><p><i style="background:${TEAM[0].color}"></i>${esc(tn(0))}</p><span>vs</span><p><i style="background:${TEAM[1].color}"></i>${esc(tn(1))}</p><small>${settings.doubles ? L('Ganda', 'Doubles') : L('Tunggal', 'Singles')} · ${esc(FORMATS[settings.format])} · ${esc(COURTS[settings.court])}</small></div>`;
    renderScore(true);
    sendAll(phaseMsg());
    remember();
    return m;
  }

  function teamName(s: 0 | 1) {
    const hs = players.filter((p) => p.side === s).map((p) => p.name);
    if (hs.length) return hs.join(' / ');
    const m = match;
    if (m) return m.team(s).map((x) => x.name).join(' / ');
    return teamLabel(TEAM[s].name);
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
  function banner(text: string, team: number) {
    bannerEl.innerHTML = `<b>${esc(text)}</b>`;
    bannerEl.style.setProperty('--tc', team >= 0 ? TEAM[team].color : '#f59e0b');
    bannerEl.classList.remove('is-on');
    void bannerEl.offsetWidth;
    bannerEl.classList.add('is-on');
    clearTimeout(bannerT);
    bannerT = window.setTimeout(() => bannerEl.classList.remove('is-on'), 1900);
  }
  let speedT = 0;
  function showSpeed(kmh: number) {
    speedEl.innerHTML = `${L('Servis', 'Serve')} <b>${kmh}</b> ${L('km/j', 'km/h')}`;
    speedEl.classList.add('is-on');
    clearTimeout(speedT);
    speedT = window.setTimeout(() => speedEl.classList.remove('is-on'), 2600);
  }
  let scoreCache = '';
  function renderScore(force = false) {
    const m = match!;
    const sv = m.server.team;
    const key = `${m.pts}|${m.games}|${sv}|${m.tb}|${players.map((p) => p.name + p.side).join()}`;
    if (!force && key === scoreCache) return;
    scoreCache = key;
    for (const s of [0, 1] as const) {
      const row = $(`[data-row="${s}"]`);
      row.style.setProperty('--tc', TEAM[s].color);
      row.querySelector('[data-name]')!.textContent = teamName(s);
      row.querySelector('[data-games]')!.textContent = String(m.games[s]);
      row.querySelector('[data-pts]')!.textContent = m.pointLabel(s);
      row.classList.toggle('is-serve', sv === s);
    }
    $('[data-sbinfo]').textContent = m.tb ? 'TIEBREAK' : FORMATS[settings.format].toUpperCase();
  }
  function flashScore() {
    const el = $('[data-scoreboard]');
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  }

  const tmpV = new THREE.Vector3();
  function updateMarkers() {
    const m = match!;
    const W = screenEl.clientWidth, H = screenEl.clientHeight;
    for (const p of players) {
      const el = p.marker;
      if (!el) continue;
      const pl = p.pilot;
      // tampilkan di atas pemain yang sedang dikendalikan: pemukul berikutnya, server, atau yang terdekat ke net
      let man: SimPlayer | null = null;
      if (pl) {
        if (m.hitter && m.hitter.pilot === pl) man = m.hitter;
        else if (m.server.pilot === pl) man = m.server;
        else man = pl.men[0] ?? null;
      }
      if (!man || m.phase === 'end') {
        el.hidden = true;
        continue;
      }
      tmpV.set(man.x, 2.35, man.z).project(cam);
      if (tmpV.z > 1) {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      el.style.transform = `translate(${((tmpV.x + 1) / 2) * W}px, ${((1 - tmpV.y) / 2) * H}px)`;
      el.classList.toggle('is-away', p.src.t === 'pad' && !p.on);
    }
  }

  /** Kirim petunjuk (giliran servis/pukul) dan skor ke HP & kontrol sentuh, hanya saat berubah. */
  function syncPads() {
    const m = match!;
    for (const p of players) {
      const pl = p.pilot;
      if (!pl) continue;
      let cue = 'idle';
      if (m.server.pilot === pl && m.phase === 'serve') cue = 'serve';
      else if (m.server.pilot === pl && m.phase === 'toss') cue = 'toss';
      else if (m.phase === 'rally' && m.hitter && m.hitter.pilot === pl) cue = 'hit';
      const my = p.side, op = (1 - my) as 0 | 1;
      const hud = `${m.pointLabel(my)}-${m.pointLabel(op)}|${m.games[my]}-${m.games[op]}|${m.tb ? 1 : 0}`;
      const label = cueText(cue, m.serveNo);
      const scoreText = `${m.tb ? 'Tiebreak ' : ''}${m.pointLabel(my)} – ${m.pointLabel(op)} · Game ${m.games[my]}-${m.games[op]}`;
      if (p.src.t === 'pad') {
        if (cue !== p.cue) {
          p.cue = cue;
          sendTo(p.src.id, { t: 'ctx', c: cue, n: m.serveNo });
        }
        if (hud !== p.hud) {
          p.hud = hud;
          sendTo(p.src.id, { t: 'hud', s: scoreText });
        }
      } else if (p.src.t === 'touch' && touchPad) {
        if (cue !== p.cue) {
          p.cue = cue;
          touchPad.setCue(label, cue !== 'idle');
        }
        if (hud !== p.hud) {
          p.hud = hud;
          touchPad.setScore(scoreText);
        }
      }
    }
  }
  function cueText(c: string, n: number) {
    if (c === 'serve') return n === 2 ? L('Servis kedua. Lambungkan bola', 'Second serve. Toss the ball') : L('Servis kamu. Lambungkan bola', 'Your serve. Toss the ball');
    if (c === 'toss') return L('Pukul!', 'Hit!');
    if (c === 'hit') return L('Bola datang. Bersiap', 'Ball incoming. Get ready');
    return L('Siap', 'Ready');
  }

  // ------------------------------------------------------------------------------------------------------ hasil
  function showResults() {
    const m = match!;
    state = 'results';
    root.dataset.state = 'results';
    touchEl.hidden = true;
    centerEl.innerHTML = '';
    const w = m.winner as 0 | 1;
    $('[data-res-title]').textContent = L(`${teamName(w)} menang`, `${teamName(w)} ${teamName(w).includes(' / ') ? 'win' : 'wins'}`);
    $('[data-res-score]').innerHTML = `<span style="--tc:${TEAM[0].color}">${esc(teamName(0))}</span><b>${m.games[0]} - ${m.games[1]}</b><span style="--tc:${TEAM[1].color}">${esc(teamName(1))}</span>`;
    const [a, b] = m.st;
    const row = (label: string, x: string | number, y: string | number) => `<tr><td>${x}</td><th scope="row">${label}</th><td>${y}</td></tr>`;
    $('[data-res-rows]').innerHTML =
      row(L('Poin dimenangkan', 'Points won'), a.pointsWon, b.pointsWon) +
      row(L('Ace', 'Aces'), a.aces, b.aces) +
      row(L('Winner', 'Winners'), a.winners, b.winners) +
      row(L('Error sendiri', 'Unforced errors'), a.errors, b.errors) +
      row(L('Double fault', 'Double faults'), a.dfaults, b.dfaults) +
      row(L('Servis tercepat', 'Fastest serve'), a.fastest ? `${a.fastest} ${L('km/j', 'km/h')}` : '–', b.fastest ? `${b.fastest} ${L('km/j', 'km/h')}` : '–');
    $('[data-res-note]').textContent = L(`Reli terpanjang: ${m.longest} pukulan`, `Longest rally: ${m.longest} shots`);
    resultsEl.hidden = false;
    for (const p of players) {
      if (p.src.t !== 'pad') continue;
      const my = p.side, op = (1 - my) as 0 | 1;
      sendTo(p.src.id, { t: 'phase', p: 'results', win: w === my ? 1 : -1, score: `${m.games[my]}-${m.games[op]}`, aces: p.pilot?.aces ?? 0, lead: p === lead(), teams: teamsInfo() });
    }
    resultsEl.querySelector<HTMLElement>('[data-act="again"]')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------------------------------------ lobi
  function renderLobby() {
    const list = $('[data-slots]');
    let html = '';
    for (let i = 0; i < MAX_HUMANS; i++) {
      const p = players[i];
      if (p) {
        const dev = p.src.t === 'pad' ? L('HP', 'Phone') : p.src.t === 'kb' ? 'Keyboard' : p.src.t === 'gp' ? L('Stik', 'Controller') : L('Layar sentuh', 'Touch screen');
        const t = TEAM[p.side];
        html += `<li class="kl-slot is-on${p.on ? '' : ' is-away'}" style="--pc:${p.color}"><span class="kl-n">P${i + 1}</span><b>${esc(p.name)}</b><span class="kl-dev">${dev}${p.on ? '' : L(' · terputus', ' · disconnected')}</span><button type="button" class="bl-side" data-side="${p.key}" style="--tc:${t.color}" title="${L('Pindah tim', 'Switch team')}">${t.name} ⇄</button><button type="button" class="kl-x" data-rm="${p.key}" aria-label="${L('Keluarkan', 'Remove')} ${esc(p.name)}">✕</button></li>`;
      } else html += `<li class="kl-slot"><span class="kl-n">P${i + 1}</span><span class="kl-empty">${L('Kosong', 'Empty')}</span></li>`;
    }
    list.innerHTML = html;
    $('[data-count]').textContent = `${players.length}/${MAX_HUMANS}`;
    $<HTMLButtonElement>('[data-act="start"]').disabled = !players.length;
    for (const el of root.querySelectorAll<HTMLElement>('[data-dbl]')) el.setAttribute('aria-pressed', String((el.dataset.dbl === '1') === settings.doubles));
    for (const el of root.querySelectorAll<HTMLElement>('[data-format]')) el.setAttribute('aria-pressed', String(+el.dataset.format! === settings.format));
    for (const el of root.querySelectorAll<HTMLElement>('[data-level]')) el.setAttribute('aria-pressed', String(+el.dataset.level! === settings.level));
    for (const el of root.querySelectorAll<HTMLElement>('[data-court]')) el.setAttribute('aria-pressed', String(el.dataset.court === settings.court));
    const touchBtn = root.querySelector<HTMLElement>('[data-act="touch"]');
    if (touchBtn) touchBtn.hidden = players.some((p) => p.src.t === 'touch');
  }
  let flashT = 0;
  function flashLobby(text: string) {
    const el = $('[data-flash]');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(flashT);
    flashT = window.setTimeout(() => (el.hidden = true), 4500);
  }

  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-dbl],[data-format],[data-level],[data-court],[data-rm],[data-side]');
    if (!a) return;
    audio.init();
    audio.ui();
    const d = a.dataset;
    if (d.dbl !== undefined) {
      settings.doubles = d.dbl === '1';
      save(SETTINGS_KEY, settings);
      if (state === 'lobby') startAttract();
      for (const p of players) welcome(p);
    } else if (d.format !== undefined) {
      settings.format = +d.format;
      save(SETTINGS_KEY, settings);
      for (const p of players) welcome(p);
    } else if (d.level !== undefined) {
      settings.level = +d.level;
      save(SETTINGS_KEY, settings);
    } else if (d.court) {
      settings.court = d.court;
      save(SETTINGS_KEY, settings);
      if (state === 'lobby') startAttract();
    } else if (d.rm) {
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
      else if (act === 'copy') navigator.clipboard?.writeText(padUrl()).then(() => flashLobby(L('Tautan raket disalin. Kirim ke teman yang ada di ruangan ini.', 'Racket link copied. Send it to friends in the same room.')));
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
    save('gz-recent', ['tenis', ...arr.filter((s) => s !== 'tenis')].slice(0, 8));
  }

  // ----------------------------------------------------------------------------------------------------- kamera
  let camX = 0;
  const HF = THREE.MathUtils.degToRad(62);
  function setFov() {
    const aspect = W / H;
    const vf = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(HF / 2) / aspect));
    cam.fov = Math.max(30, Math.min(64, vf));
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
  function camera(dt: number) {
    const m = match!;
    setFov();
    if (introT > 0) {
      // pembukaan: kamera menyapu arena dari samping ke belakang baseline
      const t = 1 - introT / 3.2;
      const a = -1.25 + t * 1.25;
      const R = 30 - t * 6;
      cam.position.set(Math.sin(a) * R, 14 - t * 6, Math.cos(a) * R);
      cam.lookAt(0, 0, 0);
      return;
    }
    const k = 1 - Math.exp(-dt * 2.2);
    const bx = m.ball.x;
    camX += (Math.max(-DW, Math.min(DW, bx)) * 0.28 - camX) * k;
    cam.position.set(camX, 8.2, HL + 12.2);
    cam.lookAt(camX * 0.4, 0, -0.6);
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
    pollPads();
    const m = match;
    if (!m || !arena) return;
    // di lobi (demo) tidak dihitung apa pun bila lapangan tak terlihat: hemat CPU/baterai
    if (!visible && state !== 'match') return;
    if (state === 'match') {
      for (const p of players) {
        if (p.src.t === 'pad' && !p.on && p.pilot) {
          m.removePilot(p.pilot);
          p.pilot = null;
        } else if (p.on && !p.pilot) attachPilot(p);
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
        // jeda setelah poin/fault, lalu poin berikutnya
        if (m.phase === 'dead') {
          deadT += dt;
          const wait = m.faultPending || m.letPending ? 1.4 : demo ? 1.6 : 2.6;
          if (deadT > wait) {
            deadT = 0;
            m.resume();
          }
        } else deadT = 0;
        if (m.phase === 'end' && demo && m.phaseT > 3) startAttract();
      }
      excite = Math.max(0, excite - dt * 0.35);
      arena.update(dt, tAll, m.phase === 'dead' ? excite : excite * 0.3);
    }
    if (state === 'match') audio.crowd(m.phase === 'rally', excite, dt);
    else audio.crowd(false, 0, dt);
    if (!visible) return;
    for (let i = 0; i < views.length; i++) {
      const man = m.men[i];
      views[i].update(man, dtRaw, tAll);
      views[i].setPilot(state === 'match' && man.pilot ? man.pilot.color : null);
    }
    const b = m.ball;
    ballView!.update(b.x, b.y, b.z, b.speed(), dtRaw);
    camera(dtRaw);
    renderer.render(scene, cam);
    if (state === 'match') {
      renderScore();
      updateMarkers();
      syncPads();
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
    // detak ke HP agar tahu layar masih hidup
    if (state === 'lobby') sendAll(phaseMsg());
  }, 15000);

  // ------------------------------------------------------------------------------------------------------- mulai
  resize();
  startAttract();
  renderLobby();
  connect();
  loadingEl.hidden = true;
  root.dataset.state = 'lobby';
  requestAnimationFrame(frame);
  (window as any).__tenis = { players, get match() { return match; }, startMatch, addPlayer, swing, ACT };
}
