// Halaman /game-online/balap-kart: layar utama (laptop/TV). Mengurus lobi (QR untuk HP, pemain, pilihan sirkuit),
// input (keyboard, stik Gamepad API, HP lewat ruang party, layar sentuh), balapan dengan layar terbagi 1-4 pemain,
// kamera, HUD, minimap, suara, jeda, dan hasil. Saat di lobi, para bot balapan di latar sebagai "mode pamer".
import { skyEnvironment } from '../lib/human';
import { soundUnlock } from '../lib/sound-unlock';
import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import { Audio } from './audio';
import { FX } from './fx';
import { ITEM_ICON, ROULETTE } from './icons';
import { KART_COLORS, KartView } from './kart';
import { BTN, Party, randomCode, randomId } from './net';
import { PadUI } from './padui';
import { ITEM_NAME, Race, emptyCtrl, type Ctrl, type Kart } from './race';
import * as X from './tex';
import { Track, type Quality } from './track';
import { TRACKS, trackText } from './tracks';
import { EN, L, PAD_PATH, ordinal } from '../lib/ui-lang';

type Src = { t: 'kb' } | { t: 'gp'; i: number } | { t: 'pad'; id: string } | { t: 'touch' };
interface Player {
  key: string;
  name: string;
  color: string;
  src: Src;
  ctrl: Ctrl;
  on: boolean;
  /** detik sejak terputus (pad) */
  away: number;
  kart?: Kart;
  hudSent?: string;
}
interface View {
  p: Player;
  cam: THREE.PerspectiveCamera;
  yaw: number;
  shake: number;
  fov: number;
  rect: [number, number, number, number];
  el: HTMLElement;
  cache: Record<string, string>;
  msgT: number;
  orbit: number;
}

const MAX_HUMANS = 4;
const BOT_NAMES = EN
  ? ['Captain Fast', 'Turbo Tia', 'Sly Fox', 'Mr. Speedy', 'Nitro Nell', 'Drift Dan', 'Swift Sam', 'No-Brakes Bob', 'Little Flash', 'Auntie Tire']
  : ['Bang Jago', 'Mbak Turbo', 'Si Kancil', 'Pak Ngebut', 'Neng Nitro', 'Mas Drift', 'Kak Kencang', 'Om Rem Blong', 'Dek Kilat', 'Tante Ban'];
/** Track name in the page's language (also sent to the phone pads). */
const trackName = (id: string) => trackText(TRACKS.find((t) => t.id === id)!, EN).name;
const SETTINGS_KEY = 'gz-kart-settings';

function load<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : (JSON.parse(v) as T);
  } catch {
    return d;
  }
}
function save(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}
function fmtTime(s: number) {
  if (!Number.isFinite(s)) return '–';
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`;
}
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
function cleanName(s: unknown, fallback: string) {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
  return t || fallback;
}

const root = document.querySelector<HTMLElement>('[data-kart]');
if (root) boot(root);

function boot(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const screenEl = $('[data-screen]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const hudEl = $('[data-hud]');
  const mapCanvas = $<HTMLCanvasElement>('[data-map]');
  const centerEl = $('[data-center]');
  const lobbyEl = $('[data-lobby]');
  const resultsEl = $('[data-results]');
  const pauseEl = $('[data-pause]');
  const touchEl = $('[data-touch]');
  const loadingEl = $('[data-loading]');

  const coarse = matchMedia('(pointer: coarse)').matches;
  // ?q=low memaksa mode ringan (tanpa bayangan, pemandangan lebih sedikit)
  const weak = coarse || (navigator.hardwareConcurrency || 4) <= 4 || new URLSearchParams(location.search).get('q') === 'low';
  const quality: Quality = weak ? { shadows: false, props: 0.55, shadowSize: 1024 } : { shadows: true, props: 1, shadowSize: 2048 };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !weak, powerPreference: 'high-performance' });
  } catch {
    loadingEl.textContent = L('Browser ini tidak mendukung WebGL. Coba Chrome atau Edge versi terbaru.', 'This browser does not support WebGL. Try the latest Chrome or Edge.');
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  X.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  let maxDpr = Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 1.6);
  let dpr = maxDpr;

  const scene = new THREE.Scene();
  const soft = X.glow();
  const fx = new FX(soft);
  scene.add(fx.group);
  const audio = new Audio();
  soundUnlock($('[data-screen]'), audio);
  audio.muted = load('gz-mute', false);

  // --------------------------------------------------------------------------------------------- pengaturan & pemain
  const settings = load(SETTINGS_KEY, { track: 'pantai', laps: 3, bots: 5, level: 1 });
  if (!TRACKS.some((t) => t.id === settings.track)) settings.track = 'pantai';
  const players: Player[] = [];
  let state: 'lobby' | 'race' | 'results' = 'lobby';
  let paused = false;

  // ---------------------------------------------------------------------------------------------------------- party
  let hostId = sessionStorage.getItem('gz-kart-host') || randomId();
  sessionStorage.setItem('gz-kart-host', hostId);
  let code = sessionStorage.getItem('gz-kart-code') || randomCode();
  let party: Party | null = null;
  const netDot = $('[data-net]');
  function connect() {
    sessionStorage.setItem('gz-kart-code', code);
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
  function sendTo(id: string, m: Record<string, unknown>) {
    party?.send({ ...m, to: id });
  }
  function sendAll(m: Record<string, unknown>) {
    party?.send({ ...m, to: '*' });
  }
  function padUrl() {
    return `${location.origin}${PAD_PATH.kart}?r=${code}`;
  }
  function drawQR() {
    const qr = qrcode(0, 'M');
    qr.addData(padUrl());
    qr.make();
    const n = qr.getModuleCount();
    const qc = $<HTMLCanvasElement>('[data-qr]');
    const px = 6;
    const pad = 3;
    qc.width = qc.height = (n + pad * 2) * px;
    const g = qc.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, qc.width, qc.height);
    g.fillStyle = '#0b0d17';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect((c + pad) * px, (r + pad) * px, px, px);
    for (const el of root.querySelectorAll('[data-code]')) el.textContent = code;
    for (const el of root.querySelectorAll<HTMLAnchorElement>('[data-pad-link]')) {
      el.href = padUrl();
      el.textContent = `${location.host.replace(/^www\./, '')}${PAD_PATH.kart}`;
    }
  }

  function padPlayer(id: string) {
    return players.find((p) => p.src.t === 'pad' && p.src.id === id);
  }
  function lead() {
    return players[0];
  }
  function welcome(p: Player) {
    if (p.src.t !== 'pad') return;
    sendTo(p.src.id, { t: 'welcome', n: players.indexOf(p) + 1, color: p.color, name: p.name, lead: lead() === p });
    sendTo(p.src.id, { t: 'phase', p: state, track: trackName(settings.track) });
    p.hudSent = '';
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
        if (p.kart) p.kart.auto = true;
        renderLobby();
      }
      return;
    }
    if (m.t === 'join' || !m.f) return;
    const id: string = m.f;
    const msg = m.m || {};
    let p = padPlayer(id);
    if (msg.t === 'hello') {
      const name = cleanName(msg.name, L('Pemain', 'Player'));
      if (p) {
        p.on = true;
        p.name = name;
        if (p.kart && !p.kart.finished) p.kart.auto = false;
        welcome(p);
        renderLobby();
        return;
      }
      if (state === 'race') {
        sendTo(id, { t: 'phase', p: 'race', spectator: true });
        return;
      }
      if (!addPlayer({ t: 'pad', id }, name)) sendTo(id, { t: 'full' });
      return;
    }
    if (!p) return;
    p.on = true;
    if (msg.t === 'i') {
      const b = +msg.b || 0;
      p.ctrl.steer = Math.max(-1, Math.min(1, (+msg.s || 0) / 100));
      p.ctrl.gas = !!(b & BTN.gas);
      p.ctrl.brake = !!(b & BTN.brake);
      p.ctrl.drift = !!(b & BTN.drift);
      p.ctrl.item = !!(b & BTN.item);
    } else if (msg.t === 'start' && p === lead()) {
      if (state === 'lobby' || state === 'results') startRace();
    } else if (msg.t === 'lobby' && p === lead() && state === 'results') {
      toLobby();
    } else if (msg.t === 'pause') {
      if (state === 'race') setPause(!paused);
    } else if (msg.t === 'bye') {
      removePlayer(p);
    }
  }

  function addPlayer(src: Src, name: string): Player | null {
    if (players.length >= MAX_HUMANS) return null;
    const used = new Set(players.map((p) => p.color));
    const color = KART_COLORS.find((c) => !used.has(c))!;
    const p: Player = { key: randomId(6), name, color, src, ctrl: emptyCtrl(), on: true, away: 0 };
    players.push(p);
    audio.init();
    if (src.t === 'touch') showTouch(true);
    welcome(p);
    for (const q of players) if (q !== p) welcome(q);
    renderLobby();
    return p;
  }

  function removePlayer(p: Player) {
    const i = players.indexOf(p);
    if (i < 0) return;
    players.splice(i, 1);
    if (p.src.t === 'pad') sendTo(p.src.id, { t: 'kicked' });
    if (p.src.t === 'touch') showTouch(false);
    for (const q of players) welcome(q);
    renderLobby();
  }

  // ---------------------------------------------------------------------------------------------------------- input
  const keys = new Set<string>();
  const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyX', 'ShiftLeft', 'ShiftRight', 'ControlLeft']);
  const inView = () => {
    const r = screenEl.getBoundingClientRect();
    return r.bottom > 80 && r.top < innerHeight - 80;
  };
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!inView()) return;
    if (state === 'race' && GAME_KEYS.has(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'race') setPause(!paused);
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (e.code === 'KeyF') {
      fullscreen();
    } else if (e.code === 'Enter') {
      if (state === 'lobby') {
        if (!players.some((p) => p.src.t === 'kb')) addPlayer({ t: 'kb' }, 'Keyboard');
        else startRace();
        e.preventDefault();
      } else if (state === 'results') {
        startRace();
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
      if (!gp || !gp.connected) continue;
      const b = gp.buttons.map((x) => x.pressed || x.value > 0.4);
      const prev = gpPrev[gp.index] || [];
      gpPrev[gp.index] = b;
      const press = (n: number) => b[n] && !prev[n];
      let p = players.find((q) => q.src.t === 'gp' && q.src.i === gp.index);
      if (!p && (state === 'lobby' || state === 'results') && press(0)) {
        addPlayer({ t: 'gp', i: gp.index }, `${L('Stik', 'Pad')} ${gp.index + 1}`);
        continue;
      }
      if (!p) continue;
      let s = gp.axes[0] || 0;
      if (Math.abs(s) < 0.15) s = 0;
      if (b[14]) s = -1;
      if (b[15]) s = 1;
      p.ctrl.steer = s;
      p.ctrl.gas = b[0] || (gp.buttons[7]?.value ?? 0) > 0.3;
      p.ctrl.brake = b[1] || (gp.buttons[6]?.value ?? 0) > 0.3;
      p.ctrl.drift = b[5] || b[2];
      p.ctrl.item = b[4] || b[3];
      if (press(9)) {
        if (state === 'race') setPause(!paused);
        else if (state === 'lobby' || state === 'results') startRace();
      }
      if (paused && press(0)) setPause(false);
    }
  }
  function pollKeys() {
    const p = players.find((q) => q.src.t === 'kb');
    if (!p) return;
    const k = (c: string) => keys.has(c);
    p.ctrl.steer = (k('ArrowRight') || k('KeyD') ? 1 : 0) - (k('ArrowLeft') || k('KeyA') ? 1 : 0);
    p.ctrl.gas = k('ArrowUp') || k('KeyW');
    p.ctrl.brake = k('ArrowDown') || k('KeyS');
    p.ctrl.drift = k('Space') || k('ShiftLeft') || k('ShiftRight');
    p.ctrl.item = k('KeyE') || k('KeyX') || k('ControlLeft');
  }

  // layar sentuh (main langsung di HP ini)
  let touchPad: PadUI | null = null;
  function showTouch(on: boolean) {
    if (on && !touchPad) {
      touchPad = new PadUI({
        root: touchEl,
        pause: true,
        onPause: () => state === 'race' && setPause(!paused),
        onChange: (s) => {
          const p = players.find((q) => q.src.t === 'touch');
          if (!p) return;
          p.ctrl.steer = s.steer;
          p.ctrl.gas = !s.brake;
          p.ctrl.brake = s.brake;
          p.ctrl.drift = s.drift;
          p.ctrl.item = s.item;
        },
      });
    } else if (!on && touchPad) {
      touchPad.destroy();
      touchPad = null;
    }
    touchEl.hidden = !touchPad || state !== 'race';
  }

  // --------------------------------------------------------------------------------------------------------- dunia
  let track: Track | null = null;
  let race: Race | null = null;
  let views: View[] = [];
  let attractCam: View | null = null;
  let attractTarget = 0;
  let attractT = 0;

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

  function useTrack(id: string) {
    if (track && track.def.id === id) return track;
    if (race) {
      race.dispose();
      race = null;
    }
    if (track) {
      scene.remove(track.group);
      disposeTree(track.group);
    }
    const def = TRACKS.find((t) => t.id === id) || TRACKS[0];
    track = new Track(def, quality);
    scene.add(track.group);
    scene.fog = new THREE.Fog(def.sky.fog, def.sky.night ? 90 : 160, def.sky.night ? 520 : 950);
    scene.background = new THREE.Color(def.sky.fog);
    // pantulan langit untuk cat clearcoat, visor, krom
    (scene.environment as THREE.Texture | null)?.dispose();
    scene.environment = skyEnvironment(renderer, def.sky.top, def.sky.horizon, def.ground.a);
    scene.environmentIntensity = def.sky.night ? 0.35 : 0.75;
    renderer.shadowMap.needsUpdate = true;
    buildMap();
    return track;
  }

  function newCam(): THREE.PerspectiveCamera {
    const c = new THREE.PerspectiveCamera(68, 16 / 9, 0.3, 2600);
    return c;
  }

  // ------------------------------------------------------------------------------------------------------ mode pamer
  function startAttract() {
    const tr = useTrack(settings.track);
    if (race) race.dispose();
    const r = new Race(tr, 999, scene, fx, nullEvents, 0.9);
    const n = 6;
    const ks: Kart[] = [];
    for (let i = 0; i < n; i++) {
      ks.push(r.addKart({ name: BOT_NAMES[i], color: KART_COLORS[(i + 2) % KART_COLORS.length], human: false, view: -1 }, new KartView(KART_COLORS[(i + 2) % KART_COLORS.length], !!tr.def.sky.night, quality.shadows)));
    }
    r.grid(ks);
    r.count = 1;
    r.phase = 'race';
    race = r;
    views = [];
    attractCam = { p: null as any, cam: newCam(), yaw: 0, shake: 0, fov: 60, rect: [0, 0, 1, 1], el: document.createElement('div'), cache: {}, msgT: 0, orbit: 0 };
    attractT = 0;
    hudEl.innerHTML = '';
    mapCanvas.hidden = true;
    audio.stopEngines();
  }

  const nullEvents = { sfx() {}, msg() {}, buzz() {}, shake() {}, finish() {}, item() {} };

  // --------------------------------------------------------------------------------------------------------- balapan
  function layout(n: number): [number, number, number, number][] {
    if (n <= 1) return [[0, 0, 1, 1]];
    if (n === 2) return [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]];
    return [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]].slice(0, n) as [number, number, number, number][];
  }

  function startRace() {
    if (!players.length) {
      flashLobby(L('Tambah pemain dulu: scan QR pakai HP, tekan Enter (keyboard), atau tombol A di stik.', 'Add a player first: scan the QR code with a phone, press Enter (keyboard), or press A on a controller.'));
      return;
    }
    audio.init();
    audio.setMuted(audio.muted);
    const tr = useTrack(settings.track);
    if (race) race.dispose();
    const skill = [0.86, 0.93, 0.99][settings.level] ?? 0.93;
    const r = new Race(tr, settings.laps, scene, fx, events, skill);
    const night = !!tr.def.sky.night;
    const humans: Kart[] = [];
    players.forEach((p, i) => {
      const v = new KartView(p.color, night, quality.shadows);
      const k = r.addKart({ name: p.name, color: p.color, human: true, view: i }, v);
      if (players.length > 1) v.setTag(p.name, p.color, 1 + i);
      k.auto = !p.on;
      p.kart = k;
      p.ctrl = emptyCtrl();
      p.hudSent = '';
      humans.push(k);
    });
    const used = new Set(players.map((p) => p.color));
    const botColors = KART_COLORS.filter((c) => !used.has(c));
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const bots: Kart[] = [];
    for (let i = 0; i < settings.bots; i++) {
      const c = botColors[i % botColors.length];
      bots.push(r.addKart({ name: names[i], color: c, human: false, view: -1 }, new KartView(c, night, quality.shadows)));
    }
    r.grid([...bots, ...humans]);
    race = r;
    attractCam = null;

    const rects = layout(players.length);
    hudEl.innerHTML = '';
    views = players.map((p, i) => {
      const el = document.createElement('div');
      el.className = 'kh';
      el.style.cssText = `left:${rects[i][0] * 100}%;top:${rects[i][1] * 100}%;width:${rects[i][2] * 100}%;height:${rects[i][3] * 100}%;--pc:${p.color}`;
      el.innerHTML = `
        <div class="kh-tl"><p class="kh-place"><b data-k="place">-</b><span data-k="of"></span></p><p class="kh-lap">${L('Putaran', 'Lap')} <b data-k="lap">1</b>/${settings.laps}</p></div>
        <div class="kh-tr"><div class="kh-item" data-k="item"></div></div>
        <div class="kh-bl">${players.length > 1 ? `<p class="kh-name"><i></i>${esc(p.name)}</p>` : ''}<p class="kh-time" data-k="time">0:00.00</p></div>
        <div class="kh-br"><div class="kh-drift" data-k="drift"><i></i><i></i><i></i></div><p class="kh-speed"><b data-k="speed">0</b> ${L('km/j', 'km/h')}</p></div>
        <p class="kh-msg" data-k="msg"></p>
        <p class="kh-wrong" data-k="wrong" hidden>${L('Arah salah!', 'Wrong way!')}</p>
        <p class="kh-auto" data-k="auto" hidden>${L('HP terputus · autopilot', 'Phone disconnected · autopilot')}</p>`;
      hudEl.appendChild(el);
      const cam = newCam();
      for (let l = 1; l <= MAX_HUMANS; l++) if (l !== 1 + i) cam.layers.enable(l);
      const k = p.kart!;
      // kamera langsung di belakang kart (tanpa meluncur dari titik nol)
      cam.position.set(k.x - Math.sin(k.yaw) * 6.4, k.y + 2.55, k.z - Math.cos(k.yaw) * 6.4);
      cam.lookAt(k.x + Math.sin(k.yaw) * 3.5, k.y + 1.15, k.z + Math.cos(k.yaw) * 3.5);
      return { p, cam, yaw: k.yaw, shake: 0, fov: 68, rect: rects[i], el, cache: {}, msgT: 0, orbit: 0 };
    });
    mapCanvas.hidden = false;
    mapCanvas.dataset.n = String(players.length);
    audio.setEngines(views.map((v) => (views.length === 2 ? 0 : views.length >= 3 ? (v.rect[0] < 0.5 ? -0.5 : 0.5) : 0)));
    audio.music(true);
    state = 'race';
    paused = false;
    lobbyEl.hidden = true;
    resultsEl.hidden = true;
    pauseEl.hidden = true;
    root.dataset.state = 'race';
    touchEl.hidden = !touchPad;
    sendAll({ t: 'phase', p: 'race', track: trackName(tr.def.id) });
    countdownShown = -1;
    renderer.shadowMap.needsUpdate = true;
    remember();
  }

  const events = {
    sfx(name: string, k?: Kart) {
      if (!k) return audio.sfx(name as any);
      if (!k.human && name !== 'boom') {
        // suara bot hanya jika dekat salah satu pemain
        const near = views.some((v) => v.p.kart && (v.p.kart.x - k.x) ** 2 + (v.p.kart.z - k.z) ** 2 < 900);
        if (!near) return;
      }
      const v = views.find((q) => q.p.kart === k);
      audio.sfx(name as any, v && views.length > 1 ? (v.rect[0] < 0.5 && views.length > 2 ? -0.5 : views.length > 2 ? 0.5 : 0) : 0);
    },
    msg(k: Kart, text: string, cls = '') {
      const v = views.find((q) => q.p.kart === k);
      if (!v) return;
      const el = v.el.querySelector<HTMLElement>('[data-k="msg"]')!;
      el.textContent = text;
      el.className = `kh-msg is-on ${cls}`;
      v.msgT = 1.8;
    },
    buzz(k: Kart, ms: number | number[]) {
      const p = players.find((q) => q.kart === k);
      if (p?.src.t === 'pad') sendTo(p.src.id, { t: 'buzz', ms });
      else if (p?.src.t === 'touch') try { navigator.vibrate?.(ms); } catch {}
      else if (p?.src.t === 'gp') {
        const gp = navigator.getGamepads?.()[p.src.i] as any;
        gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: Array.isArray(ms) ? ms.reduce((a, b) => a + b, 0) : ms, strongMagnitude: 0.6, weakMagnitude: 0.4 });
      }
    },
    shake(k: Kart, amt: number) {
      const v = views.find((q) => q.p.kart === k);
      if (v && !reduceMotion) v.shake = Math.max(v.shake, amt);
    },
    finish(k: Kart) {
      if (!k.human) return;
      const v = views.find((q) => q.p.kart === k);
      if (v) {
        const el = v.el.querySelector<HTMLElement>('[data-k="msg"]')!;
        el.innerHTML = EN ? `FINISH! <small>${ordinal(k.place)} place</small>` : `FINIS! <small>Posisi ${k.place}</small>`;
        el.className = 'kh-msg is-on is-stay final';
        v.msgT = 999;
      }
    },
    item(k: Kart) {
      if (k.human) audio.sfx('tick');
    },
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------------------------------------------- hasil
  function showResults() {
    state = 'results';
    root.dataset.state = 'results';
    audio.stopEngines();
    audio.music(false);
    touchEl.hidden = true;
    const r = race!;
    const tr = track!;
    const bestKey = `gz-kart-lap-${tr.def.id}`;
    const rec = load<number | null>(bestKey, null);
    let newRec: Player | null = null;
    let recT = rec ?? Infinity;
    for (const p of players) {
      if (p.kart && p.kart.bestLap < recT) {
        recT = p.kart.bestLap;
        newRec = p;
      }
    }
    if (newRec) save(bestKey, recT);
    const rows = r.order
      .map((k) => {
        const p = players.find((q) => q.kart === k);
        return `<tr class="${p ? 'is-human' : ''}" style="--pc:${k.spec.color}"><td class="kr-pos">${k.place}</td><td class="kr-name"><i></i>${esc(k.spec.name)}${p ? ` <span class="kr-tag">P${players.indexOf(p) + 1}</span>` : ''}</td><td>${fmtTime(k.finishTime)}</td><td>${fmtTime(k.bestLap)}</td></tr>`;
      })
      .join('');
    const win = r.order[0];
    const wp = players.find((q) => q.kart === win);
    $('[data-res-title]').textContent = EN
      ? wp ? `${win.spec.name} wins!` : players.length === 1 ? `You finished ${ordinal(players[0].kart!.place)}` : 'A bot wins this time!'
      : wp ? `${win.spec.name} juara!` : players.length === 1 ? `Kamu finis ke-${players[0].kart!.place}` : 'Bot juara kali ini!';
    $('[data-res-sub]').textContent = EN
      ? `${trackName(tr.def.id)} · ${settings.laps} laps${newRec ? ` · New lap record: ${fmtTime(recT)} by ${newRec.name}` : rec ? ` · Lap record: ${fmtTime(rec)}` : ''}`
      : `${trackName(tr.def.id)} · ${settings.laps} putaran${newRec ? ` · Rekor putaran baru: ${fmtTime(recT)} oleh ${newRec.name}` : rec ? ` · Rekor putaran: ${fmtTime(rec)}` : ''}`;
    $('[data-res-rows]').innerHTML = rows;
    resultsEl.hidden = false;
    for (const p of players) {
      if (p.src.t === 'pad' && p.kart) sendTo(p.src.id, { t: 'phase', p: 'results', place: p.kart.place, total: r.karts.length, time: fmtTime(p.kart.finishTime), lead: p === lead() });
    }
    resultsEl.querySelector<HTMLElement>('[data-act="again"]')?.focus({ preventScroll: true });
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
    for (const p of players) p.kart = undefined;
    // pemain pad yang terputus selama balapan dikeluarkan
    for (const p of [...players]) if (!p.on && p.src.t === 'pad') removePlayer(p);
    for (const p of players) welcome(p);
    // HP yang datang saat balapan berjalan (penonton) diberi tahu agar bisa bergabung sekarang
    sendAll({ t: 'phase', p: 'lobby', track: trackName(settings.track) });
    startAttract();
    renderLobby();
  }

  function setPause(on: boolean) {
    if (state !== 'race') return;
    paused = on;
    pauseEl.hidden = !on;
    if (on) audio.stopEngines();
    audio.music(!on);
    sendAll({ t: 'phase', p: on ? 'pause' : 'race' });
  }

  // ------------------------------------------------------------------------------------------------------------ lobi
  function renderLobby() {
    const list = $('[data-slots]');
    let html = '';
    for (let i = 0; i < MAX_HUMANS; i++) {
      const p = players[i];
      if (p) {
        const dev = p.src.t === 'pad' ? L('HP', 'Phone') : p.src.t === 'kb' ? 'Keyboard' : p.src.t === 'gp' ? L('Stik', 'Controller') : L('Layar sentuh', 'Touch screen');
        html += `<li class="kl-slot is-on${p.on ? '' : ' is-away'}" style="--pc:${p.color}"><span class="kl-n">P${i + 1}</span><b>${esc(p.name)}</b><span class="kl-dev">${dev}${p.on ? '' : L(' · terputus', ' · disconnected')}</span><button type="button" class="kl-x" data-rm="${p.key}" aria-label="${L('Keluarkan', 'Remove')} ${esc(p.name)}">✕</button></li>`;
      } else {
        html += `<li class="kl-slot"><span class="kl-n">P${i + 1}</span><span class="kl-empty">${L('Kosong', 'Empty')}</span></li>`;
      }
    }
    list.innerHTML = html;
    $('[data-count]').textContent = `${players.length}/${MAX_HUMANS}`;
    const btn = $<HTMLButtonElement>('[data-act="start"]');
    btn.disabled = !players.length;
    for (const el of root.querySelectorAll<HTMLElement>('[data-track]')) el.setAttribute('aria-pressed', String(el.dataset.track === settings.track));
    for (const el of root.querySelectorAll<HTMLElement>('[data-laps]')) el.setAttribute('aria-pressed', String(+el.dataset.laps! === settings.laps));
    for (const el of root.querySelectorAll<HTMLElement>('[data-bots]')) el.setAttribute('aria-pressed', String(+el.dataset.bots! === settings.bots));
    for (const el of root.querySelectorAll<HTMLElement>('[data-level]')) el.setAttribute('aria-pressed', String(+el.dataset.level! === settings.level));
    const rec = load<number | null>(`gz-kart-lap-${settings.track}`, null);
    $('[data-rec]').textContent = rec ? `${L('Rekor putaran di browser ini', 'Lap record in this browser')}: ${fmtTime(rec)}` : L('Belum ada rekor putaran di sirkuit ini.', 'No lap record on this circuit yet.');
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

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('[data-act],[data-track],[data-laps],[data-bots],[data-level],[data-rm]');
    if (!a) return;
    audio.init();
    if (a.dataset.track) {
      settings.track = a.dataset.track;
      save(SETTINGS_KEY, settings);
      if (state === 'lobby') startAttract();
      for (const p of players) if (p.src.t === 'pad') sendTo(p.src.id, { t: 'phase', p: state, track: trackName(settings.track) });
    } else if (a.dataset.laps) {
      settings.laps = +a.dataset.laps;
      save(SETTINGS_KEY, settings);
    } else if (a.dataset.bots !== undefined) {
      settings.bots = +a.dataset.bots;
      save(SETTINGS_KEY, settings);
    } else if (a.dataset.level !== undefined) {
      settings.level = +a.dataset.level;
      save(SETTINGS_KEY, settings);
    } else if (a.dataset.rm) {
      const p = players.find((q) => q.key === a.dataset.rm);
      if (p) removePlayer(p);
    } else {
      const act = a.dataset.act;
      if (act === 'start' || act === 'again') startRace();
      else if (act === 'lobby') toLobby();
      else if (act === 'resume') setPause(false);
      else if (act === 'quit') { setPause(false); toLobby(); }
      else if (act === 'kb') { if (!players.some((p) => p.src.t === 'kb')) addPlayer({ t: 'kb' }, 'Keyboard'); }
      else if (act === 'touch') {
        if (!players.some((p) => p.src.t === 'touch')) addPlayer({ t: 'touch' }, L('Kamu', 'You'));
        fullscreen(true);
      }
      else if (act === 'fullscreen') fullscreen();
      else if (act === 'sound') toggleMute();
      else if (act === 'copy') {
        navigator.clipboard?.writeText(padUrl()).then(() => flashLobby(L('Tautan gamepad disalin. Kirim ke teman yang ada di ruangan ini.', 'Gamepad link copied. Send it to friends in the same room.')));
      }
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
    if (f) {
      Promise.resolve(f.call(screenEl)).then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {});
    } else root.classList.toggle('is-max');
  }

  function remember() {
    const recent = load<string[]>('gz-recent', []);
    save('gz-recent', ['balap-kart', ...(Array.isArray(recent) ? recent : []).filter((s) => s !== 'balap-kart')].slice(0, 8));
  }

  // --------------------------------------------------------------------------------------------------------- minimap
  let mapPath: Path2D | null = null;
  let mapTf = { s: 1, ox: 0, oz: 0, w: 0, h: 0 };
  function buildMap() {
    const tr = track!;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < tr.N; i++) {
      minX = Math.min(minX, tr.px[i]); maxX = Math.max(maxX, tr.px[i]);
      minZ = Math.min(minZ, tr.pz[i]); maxZ = Math.max(maxZ, tr.pz[i]);
    }
    const W = 200, H = 200, m = 14;
    const s = Math.min((W - m * 2) / (maxX - minX), (H - m * 2) / (maxZ - minZ));
    mapTf = { s, ox: (W - (maxX - minX) * s) / 2 - minX * s, oz: (H - (maxZ - minZ) * s) / 2 - minZ * s, w: W, h: H };
    const p = new Path2D();
    for (let i = 0; i <= tr.N; i += 2) {
      const j = i % tr.N;
      // tampak atas: x ke kanan, z ke bawah
      const x = tr.px[j] * s + mapTf.ox, y = tr.pz[j] * s + mapTf.oz;
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    p.closePath();
    mapPath = p;
    mapCanvas.width = W * 2;
    mapCanvas.height = H * 2;
  }
  function drawMap() {
    if (!mapPath || !race || mapCanvas.hidden) return;
    const g = mapCanvas.getContext('2d')!;
    const { s, ox, oz } = mapTf;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 200, 200);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,12,20,0.75)';
    g.lineWidth = 11;
    g.stroke(mapPath);
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 5;
    g.stroke(mapPath);
    const tr = track!;
    // garis start
    g.fillStyle = '#111';
    g.fillRect(tr.px[0] * s + ox - 4, tr.pz[0] * s + oz - 1.5, 8, 3);
    const ks = [...race.karts].sort((a, b) => Number(a.human) - Number(b.human));
    for (const k of ks) {
      const x = k.x * s + ox, y = k.z * s + oz;
      g.beginPath();
      g.arc(x, y, k.human ? 6 : 4.2, 0, Math.PI * 2);
      g.fillStyle = k.spec.color;
      g.fill();
      g.lineWidth = k.human ? 2.5 : 1.5;
      g.strokeStyle = k.human ? '#fff' : 'rgba(0,0,0,0.6)';
      g.stroke();
    }
    for (const sh of race.shots) {
      const x = sh.mesh.position.x * s + ox, y = sh.mesh.position.z * s + oz;
      g.fillStyle = '#ff5a2a';
      g.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  // ------------------------------------------------------------------------------------------------------------ HUD
  function setK(v: View, k: string, val: string, html = false) {
    if (v.cache[k] === val) return;
    v.cache[k] = val;
    const el = v.el.querySelector<HTMLElement>(`[data-k="${k}"]`);
    if (!el) return;
    if (html) el.innerHTML = val;
    else el.textContent = val;
  }
  let rollN = 0;
  function updateHud(dt: number) {
    const r = race!;
    rollN += dt * 11;
    for (const v of views) {
      const k = v.p.kart!;
      setK(v, 'place', String(k.place));
      setK(v, 'of', `/${r.karts.length}`);
      setK(v, 'lap', String(Math.min(r.laps, Math.max(1, k.lapMax + 1))));
      setK(v, 'time', fmtTime(r.phase === 'count' ? 0 : k.finished ? k.finishTime : r.t));
      setK(v, 'speed', String(Math.round(Math.abs(k.speed) * 3.6)));
      const it = k.roulette > 0 ? `roll:${Math.floor(rollN) % ROULETTE.length}` : k.item ? `${k.item}:${k.uses}` : '';
      setK(v, 'item', it.startsWith('roll') ? ITEM_ICON[ROULETTE[Math.floor(rollN) % ROULETTE.length]] : k.item ? ITEM_ICON[k.item] + (k.uses > 1 ? `<b>${k.uses}</b>` : '') : '', true);
      v.el.querySelector('[data-k="item"]')!.classList.toggle('is-roll', k.roulette > 0);
      setK(v, 'drift', String(k.drift !== 0 ? k.driftLv : -1));
      const de = v.el.querySelector<HTMLElement>('[data-k="drift"]')!;
      de.dataset.lv = String(k.drift !== 0 ? k.driftLv : -1);
      const wrongEl = v.el.querySelector<HTMLElement>('[data-k="wrong"]')!;
      wrongEl.hidden = !(k.wrong > 1.2 && !k.finished);
      const autoEl = v.el.querySelector<HTMLElement>('[data-k="auto"]')!;
      autoEl.hidden = !(v.p.src.t === 'pad' && !v.p.on && !k.finished);
      if (v.msgT > 0 && v.msgT < 900) {
        v.msgT -= dt;
        if (v.msgT <= 0) v.el.querySelector('[data-k="msg"]')!.classList.remove('is-on');
      }
      // HUD di HP pemain: hanya kirim jika berubah
      if (v.p.src.t === 'pad') {
        const hs = `${k.place}|${r.karts.length}|${k.lapMax + 1}|${k.item ?? ''}|${k.roulette > 0 ? 1 : 0}`;
        if (hs !== v.p.hudSent) {
          v.p.hudSent = hs;
          sendTo(v.p.src.id, { t: 'hud', place: k.place, total: r.karts.length, lap: k.lapMax + 1, laps: r.laps, item: k.item, roll: k.roulette > 0 });
        }
      } else if (v.p.src.t === 'touch' && touchPad) {
        const hs = `${k.place}|${k.lapMax}|${k.item ?? ''}|${k.roulette > 0 ? 1 : 0}`;
        if (hs !== v.p.hudSent) {
          v.p.hudSent = hs;
          touchPad.setInfo(k.place, r.karts.length, k.lapMax + 1, r.laps);
          touchPad.setItem(k.item, k.roulette > 0);
        }
      }
    }
  }

  let countdownShown = -1;
  function updateCountdown() {
    const r = race!;
    if (state !== 'race') return;
    let n = -1;
    if (r.phase === 'count') n = Math.ceil(r.count - 1);
    else if (r.t < 0.9) n = 0;
    if (n === countdownShown) return;
    if (countdownShown === -1 && n === 3) audio.sfx('count');
    countdownShown = n;
    centerEl.innerHTML = n < 0 ? '' : `<span class="kc ${n === 0 ? 'kc--go' : ''}" key="${n}">${n === 0 ? L('GAS!', 'GO!') : n}</span>`;
  }

  // ---------------------------------------------------------------------------------------------------------- kamera
  const tmpV = new THREE.Vector3();
  function lerpAngle(a: number, b: number, t: number) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function followCam(v: View, k: Kart, dt: number) {
    const cam = v.cam;
    if (k.finished && k.human) {
      // kamera berputar pelan di sekitar kart setelah finis
      v.orbit += dt * 0.35;
      const a = k.yaw + Math.PI + Math.sin(v.orbit) * 1.2;
      tmpV.set(k.x + Math.sin(a) * 7, k.y + 2.6, k.z + Math.cos(a) * 7);
      cam.position.lerp(tmpV, 1 - Math.exp(-dt * 3));
      cam.lookAt(k.x, k.y + 0.9, k.z);
    } else {
      const target = k.spin > 0 ? v.yaw : k.yaw + k.drift * 0.22;
      v.yaw = lerpAngle(v.yaw, target, 1 - Math.exp(-dt * (k.drift ? 3.5 : 5.5)));
      const back = 6.4 + Math.min(1.4, Math.max(0, k.speed - 20) * 0.08);
      tmpV.set(k.x - Math.sin(v.yaw) * back, k.y + 2.55, k.z - Math.cos(v.yaw) * back);
      const kxz = 1 - Math.exp(-dt * 14);
      cam.position.x += (tmpV.x - cam.position.x) * kxz;
      cam.position.z += (tmpV.z - cam.position.z) * kxz;
      cam.position.y += (tmpV.y - cam.position.y) * (1 - Math.exp(-dt * 6));
      cam.position.y = Math.max(cam.position.y, k.proj.y + 1.2);
      cam.lookAt(k.x + Math.sin(v.yaw) * 3.5, k.y + 1.15, k.z + Math.cos(v.yaw) * 3.5);
    }
    if (v.shake > 0) {
      v.shake = Math.max(0, v.shake - dt * 2.5);
      const s = v.shake * 0.25;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
    }
    const want = 66 + Math.min(10, Math.max(0, k.speed - 18) * 0.5) + (k.boost > 0 ? 9 : 0);
    v.fov += (want - v.fov) * (1 - Math.exp(-dt * 4));
  }
  function attract(dt: number) {
    const r = race!, v = attractCam!;
    attractT += dt;
    if (attractT > 9) {
      attractT = 0;
      attractTarget = (attractTarget + 1) % r.karts.length;
    }
    const k = r.karts[attractTarget];
    const a = k.yaw + Math.PI * 0.75 + Math.sin(attractT * 0.25) * 0.8;
    tmpV.set(k.x + Math.sin(a) * 12, k.y + 4.6, k.z + Math.cos(a) * 12);
    if (attractT < dt * 2) v.cam.position.copy(tmpV);
    v.cam.position.lerp(tmpV, 1 - Math.exp(-dt * 2.5));
    v.cam.position.y = Math.max(v.cam.position.y, k.proj.y + 1.5);
    v.cam.lookAt(k.x, k.y + 1, k.z);
    v.fov = 55;
  }

  // ------------------------------------------------------------------------------------------------------- render
  let W = 0, H = 0;
  function resize() {
    const r = screenEl.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
  }
  new ResizeObserver(resize).observe(screenEl);

  function renderView(v: View) {
    const [x, y, w, h] = v.rect;
    const px = Math.floor(x * W), py = Math.floor((1 - y - h) * H), pw = Math.ceil(w * W), ph = Math.ceil(h * H);
    const aspect = pw / ph;
    // jaga sudut pandang horizontal tetap lebar di viewport yang sangat lebar (2 pemain)
    const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(v.fov) / 2) * Math.min(aspect, 16 / 9));
    const vf = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / aspect));
    v.cam.fov = Math.max(34, Math.min(80, vf));
    v.cam.aspect = aspect;
    v.cam.updateProjectionMatrix();
    renderer.setViewport(px, py, pw, ph);
    renderer.setScissor(px, py, pw, ph);
    fx.setScale((ph * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(v.cam.fov) / 2)));
    renderer.render(scene, v.cam);
  }

  // --------------------------------------------------------------------------------------------------------- loop
  let last = performance.now();
  let tAll = 0;
  let frameAvg = 16;
  let resT = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dtRaw = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    // jangan menggambar jika area game tidak terlihat (hemat baterai)
    const r = screenEl.getBoundingClientRect();
    const visible = r.bottom > 0 && r.top < innerHeight;
    pollKeys();
    pollPads();
    if (!race || !track) return;
    for (const p of players) if (p.kart && !p.kart.finished) {
      p.kart.ctrl = p.ctrl;
      if (p.src.t === 'pad') p.kart.auto = !p.on;
    }
    const dt = paused ? 0 : dtRaw;
    tAll += dt;
    if (dt > 0) {
      const n = Math.ceil(dt / (1 / 60));
      for (let i = 0; i < n; i++) race.step(dt / n);
      track.update(dt, tAll);
    }
    if (state === 'race' && race.phase === 'done' && resultsEl.hidden) showResults();
    if (!visible) return;

    renderer.setScissorTest(true);
    renderer.shadowMap.needsUpdate = quality.shadows;
    if (state === 'lobby' && attractCam) {
      attract(dtRaw);
      attractCam.rect = [0, 0, 1, 1];
      renderView(attractCam);
    } else {
      for (const v of views) {
        if (dt > 0) followCam(v, v.p.kart!, dt);
        renderView(v);
      }
      if (views.length === 3) {
        // kuadran ke-4: tampilan pamer
        renderer.setViewport(Math.floor(W / 2), 0, Math.ceil(W / 2), Math.floor(H / 2));
        renderer.setScissor(Math.floor(W / 2), 0, Math.ceil(W / 2), Math.floor(H / 2));
        renderer.setClearColor(0x0b0d17);
        renderer.clear();
      }
      updateHud(dtRaw);
      drawMap();
      updateCountdown();
      views.forEach((v, i) => {
        const k = v.p.kart!;
        audio.engine(i, k.speed, k.ctrl.gas, k.boost > 0, !paused && state === 'race');
      });
    }
    renderer.setScissorTest(false);

    // resolusi dinamis: turunkan saat berat, naikkan lagi saat ringan
    frameAvg += (dtRaw * 1000 - frameAvg) * 0.05;
    resT += dtRaw;
    if (resT > 2) {
      resT = 0;
      if (frameAvg > 22 && dpr > 0.6) { dpr = Math.max(0.6, dpr * 0.85); resize(); }
      else if (frameAvg < 15 && dpr < maxDpr) { dpr = Math.min(maxDpr, dpr * 1.1); resize(); }
    }
  }

  // pad yang lama terputus di lobi dikeluarkan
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
    if (document.hidden && state === 'race' && !paused) setPause(true);
  });
  addEventListener('pagehide', () => sendAll({ t: 'phase', p: 'closed' }));

  // ------------------------------------------------------------------------------------------------------------ mulai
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
  // untuk keperluan uji otomatis
  (window as any).__kart = { players, get race() { return race; }, startRace, addPlayer, ITEM_NAME };
}
