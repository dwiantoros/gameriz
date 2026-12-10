// Layar utama (laptop/TV) semua game Party Kit di /game-online/{slug}: lobi (QR untuk HP, daftar pemain, CPU,
// pengaturan per game), input (HP lewat ruang party, keyboard, stik Gamepad API), hitung mundur, hasil + jumlah
// kemenangan sepanjang sesi, jeda, dan mode foto sampul (?cover=1). Logika tiap game ada di src/party/games/{slug}.ts
// (dimuat terpisah, hanya game yang dibuka). HP pemain membuka /pad-party?r={KODE} (src/party/pad.ts).
import qrcode from 'qrcode-generator';
import { Party, randomCode, randomId } from '../kart/net';
import { soundUnlock } from '../lib/sound-unlock';
import { EN, L, PAD_PATH } from '../lib/ui-lang';
import { KitAudio } from './audio';
import { LOADERS } from './registry';
import { Stage } from './stage';
import { esc, type GameCtx, type Input, type KitDef, type KitGame, type KPlayer, type PadUI, type Result, type Src } from './types';

export const PCOL = ['#38a8ff', '#ff4d6d', '#ffd166', '#2fe08a', '#c084fc', '#fb923c', '#22d3ee', '#f472b6', '#a3e635', '#f43f5e', '#60a5fa', '#facc15', '#34d399', '#e879f9', '#94a3b8', '#fde68a'];
const CPU_NAMES = ['Budi', 'Sari', 'Joko', 'Rina', 'Agus', 'Dewi', 'Bayu', 'Putri', 'Eko', 'Wulan', 'Dimas', 'Intan', 'Fajar', 'Lestari', 'Rizky', 'Nadia'];
export const TEAMS = [
  { name: L('Merah', 'Red'), color: '#dc2626' },
  { name: L('Putih', 'White'), color: '#e5e7eb' },
];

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
function cleanName(s: unknown, fallback: string) {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
  return t || fallback;
}
const noInput = (): Input => ({ x: 0, y: 0, a: false, b: false, aP: false, bP: false });

const root = document.querySelector<HTMLElement>('[data-kit]');
if (root) boot(root);

async function boot(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const slug = root.dataset.kit!;
  const params = new URLSearchParams(location.search);
  const coverMode = params.get('cover') === '1';
  // party.css (HUD, papan soal, mode sampul) dimuat di sini, bukan di <head>: semua elemennya baru muncul setelah
  // skrip berjalan, jadi tidak perlu menahan render halaman.
  let cssReady = !!document.querySelector('link[href="/styles/party.css"]');
  if (!cssReady) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/styles/party.css';
    link.onload = link.onerror = () => (cssReady = true);
    document.head.appendChild(link);
  }
  if (coverMode) {
    // foto sampul: hanya layar game, memenuhi jendela
    document.documentElement.classList.add('kit-cover');
    document.body.appendChild(root);
  }
  const screenEl = $('[data-screen]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const hud = $('[data-hud]');
  const boardEl = $('[data-board]');
  const centerEl = $('[data-center]');
  const lobbyEl = $('[data-lobby]');
  const resultsEl = $('[data-results]');
  const pauseEl = $('[data-pause]');
  const loadingEl = $('[data-loading]');

  let stage: Stage;
  try {
    stage = new Stage(canvas, coverMode);
  } catch {
    loadingEl.textContent = L('Browser ini belum mendukung WebGL. Coba Chrome atau Edge versi terbaru.', 'This browser does not support WebGL yet. Try the latest Chrome or Edge.');
    return;
  }
  const loader = LOADERS[slug];
  if (!loader) return;
  const def: KitDef = (await loader()).default;

  const audio = new KitAudio();
  soundUnlock(screenEl, audio);
  audio.setMuted(load('gz-mute', false as boolean));

  // ------------------------------------------------------------------------------------------- pengaturan
  const SKEY = `gz-kit-${slug}`;
  const settings: Record<string, number> = load(SKEY, Object.fromEntries(def.opts.map((o) => [o.k, o.d])));
  for (const o of def.opts) if (!o.vals.some(([v]) => v === settings[o.k])) settings[o.k] = o.d;
  const cpuOpt = def.cpu ? load(`${SKEY}-cpu`, { n: def.min > 1 ? Math.max(1, def.min - 1) : 0 }) : { n: 0 };

  const humans: KPlayer[] = [];
  let all: KPlayer[] = [];
  let state: 'lobby' | 'play' | 'results' = 'lobby';
  let paused = false;
  let game: KitGame | null = null;
  let demo: KitGame | null = null;
  const inputs = new Map<string, Input>();
  const padIn = new Map<string, { x: number; y: number; b: number }>();
  const uiSent = new Map<string, string>();
  const uiNow = new Map<string, PadUI>();

  // ------------------------------------------------------------------------------------------------ party
  const hostId = sessionStorage.getItem('gz-kit-host') || randomId();
  sessionStorage.setItem('gz-kit-host', hostId);
  let code = sessionStorage.getItem(`gz-kit-code-${slug}`) || randomCode();
  let party: Party | null = null;
  const netDot = $('[data-net]');
  const padUrl = () => `${location.origin}${PAD_PATH.kit}?r=${code}`;
  function connect() {
    sessionStorage.setItem(`gz-kit-code-${slug}`, code);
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
          connect();
        }
      },
    });
    drawQR();
  }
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
      el.textContent = `${location.host.replace(/^www\./, '')}${PAD_PATH.kit}`;
    }
  }
  const sendTo = (id: string, m: Record<string, unknown>) => party?.send({ ...m, to: id });

  const padPlayer = (id: string) => humans.find((p) => p.src.t === 'pad' && p.src.id === id);
  const lead = () => humans[0];

  function phaseMsg(p: KPlayer): Record<string, unknown> {
    const m: Record<string, unknown> = { t: 'phase', p: state === 'play' ? (paused ? 'pause' : 'play') : state };
    if (state === 'results' && lastRes) {
      const row = lastRes.rows.find((r) => r.p === p);
      m.res = {
        title: lastRes.coop ? lastRes.coop.text : row ? (row.place === 1 ? L('Kamu juara!', 'You won!') : L(`Peringkat ${row.place}`, `Place ${row.place}`)) : lastRes.title,
        win: lastRes.coop ? lastRes.coop.win : row?.place === 1,
        v: row?.v ?? '',
        wins: p.wins,
      };
      m.lead = lead() === p;
    }
    return m;
  }
  function welcome(p: KPlayer) {
    if (p.src.t !== 'pad') return;
    sendTo(p.src.id, {
      t: 'welcome', g: 'kit', slug, n: p.idx + 1, color: p.color, name: p.name, lead: lead() === p,
      team: def.teams ? p.team : null, teams: def.teams ? TEAMS : null,
    });
    sendTo(p.src.id, phaseMsg(p));
    uiSent.delete(p.key);
    const u = uiNow.get(p.key);
    if (u && state === 'play') sendUi(p, u, true);
  }
  function sendUi(p: KPlayer, spec: PadUI, force = false) {
    uiNow.set(p.key, spec);
    if (p.src.t !== 'pad') return;
    const s = JSON.stringify(spec);
    if (!force && uiSent.get(p.key) === s) return;
    uiSent.set(p.key, s);
    sendTo(p.src.id, { t: 'ui', ui: spec });
  }

  function onNet(m: any) {
    if (m.t === 'pads') {
      const live = new Set<string>(m.ids || []);
      for (const p of humans) if (p.src.t === 'pad' && !live.has(p.src.id)) p.on = false;
      renderLobby();
      return;
    }
    if (m.t === 'leave') {
      const p = padPlayer(m.id);
      if (p) {
        p.on = false;
        padIn.delete(p.key);
        if (state === 'play') game?.leave?.(p);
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
        if (state !== 'play') p.name = name;
        welcome(p);
        renderLobby();
        return;
      }
      if (state === 'play') {
        sendTo(id, { t: 'welcome', g: 'kit', slug, n: 0, color: '#94a3b8', name, lead: false, team: null, teams: null });
        sendTo(id, { t: 'phase', p: 'busy' });
        return;
      }
      if (!addHuman({ t: 'pad', id }, name)) sendTo(id, { t: 'full', max: def.max });
      return;
    }
    if (!p) return;
    p.on = true;
    if (msg.t === 'in') {
      padIn.set(p.key, { x: Math.max(-1, Math.min(1, +msg.x || 0)), y: Math.max(-1, Math.min(1, +msg.y || 0)), b: (+msg.b || 0) & 3 });
    } else if (msg.t === 'team' && state !== 'play' && def.teams) {
      p.team = msg.v === 1 ? 1 : 0;
      welcome(p);
      renderLobby();
    } else if (msg.t === 'start' && p === lead()) {
      if (state !== 'play') startGame();
    } else if (msg.t === 'lobby' && p === lead() && state === 'results') {
      toLobby();
    } else if (msg.t === 'pause') {
      if (state === 'play') setPause(!paused);
    } else if (msg.t === 'bye') {
      removeHuman(p);
    } else if (state === 'play' && !paused && game) {
      game.onPad?.(p, msg);
    }
  }

  function addHuman(src: Src, name: string): KPlayer | null {
    if (humans.length >= def.max) return null;
    const used = new Set(humans.map((p) => p.color));
    const color = PCOL.find((c) => !used.has(c)) ?? PCOL[humans.length % PCOL.length];
    const n0 = humans.filter((p) => p.team === 0).length, n1 = humans.length - n0;
    const p: KPlayer = { key: randomId(6), name, color, src, on: true, team: n1 < n0 ? 1 : 0, cpu: false, idx: humans.length, wins: 0 };
    humans.push(p);
    audio.init();
    welcome(p);
    for (const q of humans) if (q !== p) welcome(q);
    renderLobby();
    return p;
  }
  function removeHuman(p: KPlayer) {
    const i = humans.indexOf(p);
    if (i < 0) return;
    humans.splice(i, 1);
    humans.forEach((q, k) => (q.idx = k));
    if (p.src.t === 'pad') sendTo(p.src.id, { t: 'kicked' });
    if (state === 'play') game?.leave?.(p);
    for (const q of humans) welcome(q);
    renderLobby();
  }

  // ------------------------------------------------------------------------------------------------- input
  const keys = new Set<string>();
  const kbTaps: { code: string }[] = [];
  const inView = () => {
    const r = screenEl.getBoundingClientRect();
    return r.bottom > 80 && r.top < innerHeight - 80;
  };
  const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!inView()) return;
    if (state === 'play' && GAME_KEYS.has(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (state === 'play') kbTaps.push({ code: e.code });
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') setPause(!paused);
    } else if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyF') fullscreen();
    else if (e.code === 'Enter') {
      if (state === 'lobby') {
        if (!def.social && !humans.some((p) => p.src.t === 'kb')) addHuman({ t: 'kb' }, 'Keyboard');
        else startGame();
        e.preventDefault();
      } else if (state === 'results') {
        startGame();
        e.preventDefault();
      } else if (paused) setPause(false);
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const gpPrev: Record<number, boolean[]> = {};
  const gpTaps: { i: number; b: number }[] = [];
  function pollGamepads() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      if (!gp) continue;
      const b = gp.buttons.map((x) => x.pressed);
      const prev = gpPrev[gp.index] || [];
      gpPrev[gp.index] = b;
      const p = humans.find((q) => q.src.t === 'gp' && q.src.i === gp.index);
      if (!p) {
        if (state === 'lobby' && !def.social && b[0] && !prev[0]) addHuman({ t: 'gp', i: gp.index }, `${L('Stik', 'Pad')} ${gp.index + 1}`);
        continue;
      }
      for (const n of [0, 1, 2, 3, 12, 13, 14, 15]) if (b[n] && !prev[n]) gpTaps.push({ i: gp.index, b: n });
      if (state === 'lobby' && def.teams && (b[14] && !prev[14] || b[15] && !prev[15])) {
        p.team = b[14] ? 0 : 1;
        renderLobby();
      }
      if (b[9] && !prev[9] && state === 'play') setPause(!paused);
    }
  }

  /** baca input semua pemain manusia untuk bingkai ini + terjemahkan tombol jadi pesan tap/pick */
  function readInputs() {
    pollGamepads();
    for (const p of humans) {
      const prev = inputs.get(p.key) ?? noInput();
      let x = 0, y = 0, a = false, b = false;
      if (p.src.t === 'kb') {
        x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
        a = keys.has('Space') || keys.has('KeyJ');
        b = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK');
      } else if (p.src.t === 'gp') {
        const gp = navigator.getGamepads?.()[(p.src as { i: number }).i];
        if (gp) {
          x = Math.abs(gp.axes[0] || 0) > 0.18 ? gp.axes[0] : 0;
          y = Math.abs(gp.axes[1] || 0) > 0.18 ? gp.axes[1] : 0;
          if (gp.buttons[14]?.pressed) x = -1;
          if (gp.buttons[15]?.pressed) x = 1;
          if (gp.buttons[12]?.pressed) y = -1;
          if (gp.buttons[13]?.pressed) y = 1;
          a = !!gp.buttons[0]?.pressed;
          b = !!(gp.buttons[1]?.pressed || gp.buttons[2]?.pressed);
        }
      } else if (p.src.t === 'pad') {
        const s = padIn.get(p.key);
        if (s) {
          x = s.x;
          y = s.y;
          a = !!(s.b & 1);
          b = !!(s.b & 2);
        }
      }
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      inputs.set(p.key, { x, y, a, b, aP: a && !prev.a, bP: b && !prev.b });
    }
    // tombol keyboard/stik untuk kontrol non-analog (tap, pilihan)
    const kb = humans.find((p) => p.src.t === 'kb');
    for (const t of kbTaps.splice(0)) if (kb) keyToPad(kb, t.code);
    for (const t of gpTaps.splice(0)) {
      const p = humans.find((q) => q.src.t === 'gp' && q.src.i === t.i);
      if (p) btnToPad(p, t.b);
    }
  }
  function keyToPad(p: KPlayer, code: string) {
    const u = uiNow.get(p.key);
    if (!u || !game || paused) return;
    if (u.k === 'tap') {
      const i = code === 'ArrowLeft' || code === 'KeyA' || code === 'Space' || code === 'KeyJ' ? 0 : code === 'ArrowRight' || code === 'KeyD' || code === 'KeyK' || code === 'ShiftLeft' ? 1 : code === 'KeyL' ? 2 : -1;
      if (i >= 0 && i < u.btn.length) game.onPad?.(p, { t: 'tp', i });
    } else if (u.k === 'choice') {
      const m = code.match(/^(?:Digit|Numpad)([1-9])$/);
      if (m && +m[1] <= u.opts.length) game.onPad?.(p, { t: 'pick', i: +m[1] - 1 });
    }
  }
  function btnToPad(p: KPlayer, b: number) {
    const u = uiNow.get(p.key);
    if (!u || !game || paused) return;
    if (u.k === 'tap') {
      const i = b === 0 || b === 14 ? 0 : b === 1 || b === 15 ? 1 : b === 2 ? 2 : -1;
      if (i >= 0 && i < u.btn.length) game.onPad?.(p, { t: 'tp', i });
    } else if (u.k === 'choice') {
      const i = [0, 1, 2, 3].indexOf(b);
      if (i >= 0 && i < u.opts.length) game.onPad?.(p, { t: 'pick', i });
    }
  }

  // ------------------------------------------------------------------------------------------------- konteks
  let flashT = 0;
  const msgEl = document.createElement('p');
  msgEl.className = 'kh-msg';
  centerEl.after(msgEl);
  function flash(text: string, cls = '', ms = 1600) {
    msgEl.innerHTML = text;
    msgEl.className = `kh-msg pk-msg is-on ${cls}`;
    clearTimeout(flashT);
    flashT = window.setTimeout(() => (msgEl.className = 'kh-msg pk-msg'), ms);
  }
  let cdTimers: number[] = [];
  function countdown(fn: () => void) {
    for (const t of cdTimers) clearTimeout(t);
    cdTimers = [];
    const show = (txt: string, go = false) => {
      centerEl.innerHTML = `<span class="kc${go ? ' kc--go' : ''}">${txt}</span>`;
    };
    if (coverMode) {
      fn();
      return;
    }
    [3, 2, 1].forEach((n, i) => cdTimers.push(window.setTimeout(() => { show(String(n)); audio.countdown(); }, i * 800)));
    cdTimers.push(window.setTimeout(() => {
      show(L('MULAI!', 'GO!'), true);
      audio.go();
      fn();
    }, 2400));
    cdTimers.push(window.setTimeout(() => (centerEl.innerHTML = ''), 3300));
  }

  function makeCtx(players: KPlayer[], isDemo: boolean): GameCtx {
    return {
      stage,
      audio,
      players,
      input: (p) => inputs.get(p.key) ?? noInput(),
      ui: (p, spec) => !isDemo && sendUi(p, spec),
      buzz: (p, ms) => {
        if (!isDemo && p.src.t === 'pad') sendTo(p.src.id, { t: 'buzz', ms });
      },
      hud,
      board: boardEl,
      flash: (t, c, ms) => !isDemo && flash(t, c, ms),
      countdown: (fn) => (isDemo ? fn() : countdown(fn)),
      opt: (k) => settings[k] ?? def.opts.find((o) => o.k === k)?.d ?? 0,
      demo: isDemo,
      mini: false,
    };
  }

  function cpuPlayers(n: number, from: number, used: Set<string>): KPlayer[] {
    const out: KPlayer[] = [];
    const names = [...CPU_NAMES].sort(() => Math.random() - 0.5);
    for (let i = 0; i < n; i++) {
      const color = PCOL.find((c) => !used.has(c)) ?? PCOL[(from + i) % PCOL.length];
      used.add(color);
      out.push({ key: randomId(6), name: `CPU ${names[i % names.length]}`, color, src: { t: 'cpu' }, on: true, team: 0, cpu: true, idx: from + i, wins: 0 });
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------ alur game
  let lastRes: Result | null = null;
  let cpuKeep: KPlayer[] = [];

  function startDemo() {
    stopDemo();
    const fake = cpuPlayers(def.social ? Math.min(6, def.max) : Math.min(def.max, Math.max(def.min, def.teams ? 6 : 4)), 0, new Set());
    if (def.teams) fake.forEach((p, i) => (p.team = (i % 2) as 0 | 1));
    try {
      demo = def.make(makeCtx(fake, true));
    } catch (e) {
      console.error(e);
      demo = null;
    }
  }
  function stopDemo() {
    if (demo) {
      demo.dispose();
      demo = null;
      hud.innerHTML = '';
      boardEl.innerHTML = '';
    }
  }

  function startGame() {
    const live = humans.filter((p) => p.on || p.src.t !== 'pad');
    const nCpu = def.cpu ? Math.max(0, Math.min(cpuOpt.n, def.max - live.length)) : 0;
    if (live.length + nCpu < def.min) {
      flashLobby(def.cpu
        ? L(`Butuh minimal ${def.min} peserta. Tambah pemain atau CPU.`, `Needs at least ${def.min} players. Add players or CPUs.`)
        : L(`Butuh minimal ${def.min} pemain dengan HP.`, `Needs at least ${def.min} players with phones.`));
      return;
    }
    if (!live.length) {
      flashLobby(L('Tambahkan minimal satu pemain dulu.', 'Add at least one player first.'));
      return;
    }
    audio.init();
    stopDemo();
    if (game) {
      game.dispose();
      game = null;
    }
    // CPU dipertahankan antar-ronde agar jumlah kemenangan sesi tetap tercatat
    const used = new Set(live.map((p) => p.color));
    cpuKeep = cpuKeep.filter((c) => !used.has(c.color)).slice(0, nCpu);
    for (const c of cpuKeep) used.add(c.color);
    if (cpuKeep.length < nCpu) cpuKeep.push(...cpuPlayers(nCpu - cpuKeep.length, live.length + cpuKeep.length, used));
    all = [...live, ...cpuKeep];
    all.forEach((p, i) => (p.idx = i));
    if (def.teams) {
      // CPU mengisi tim yang lebih sedikit
      for (const c of cpuKeep) {
        const n0 = all.filter((p) => p !== c && p.team === 0 && (!p.cpu || cpuKeep.indexOf(p) < cpuKeep.indexOf(c))).length;
        const n1 = all.filter((p) => p !== c && p.team === 1 && (!p.cpu || cpuKeep.indexOf(p) < cpuKeep.indexOf(c))).length;
        c.team = n0 <= n1 ? 0 : 1;
      }
    }
    uiSent.clear();
    uiNow.clear();
    inputs.clear();
    hud.innerHTML = '';
    boardEl.innerHTML = '';
    state = 'play';
    paused = false;
    root.dataset.state = 'play';
    lobbyEl.hidden = true;
    resultsEl.hidden = true;
    pauseEl.hidden = true;
    try {
      game = def.make(makeCtx(all, false));
    } catch (e) {
      console.error(e);
      toLobby();
      return;
    }
    for (const p of humans) {
      welcome(p);
      if (!uiNow.has(p.key)) sendUi(p, { k: 'wait', text: L('Lihat layar utama', 'Watch the main screen') });
    }
  }

  function endGame() {
    if (!game) return;
    lastRes = game.results();
    for (const r of lastRes.rows) if (r.place === 1 && !lastRes.coop) r.p.wins++;
    if (lastRes.coop?.win) for (const p of all) p.wins++;
    state = 'results';
    root.dataset.state = 'results';
    audio.stopAll();
    $('[data-res-title]').textContent = lastRes.title;
    const rows = lastRes.rows
      .map((r) => `<tr class="${r.p.cpu ? '' : 'is-human'}" style="--pc:${r.p.color}"><td class="kr-pos">${lastRes!.coop ? '' : r.place}</td><td class="kr-name"><i></i>${esc(r.p.name)}</td><td>${esc(r.v)}</td><td>${r.p.wins}×</td></tr>`)
      .join('');
    $('[data-res-rows]').innerHTML = rows;
    $('[data-res-note]').textContent = lastRes.note ?? '';
    resultsEl.hidden = false;
    if (lastRes.coop) (lastRes.coop.win ? audio.good() : audio.aww());
    else audio.cheer();
    for (const p of humans) welcome(p);
    resultsEl.querySelector<HTMLElement>('[data-act="again"]')?.focus({ preventScroll: true });
  }

  function toLobby() {
    if (game) {
      game.dispose();
      game = null;
    }
    audio.stopAll();
    hud.innerHTML = '';
    boardEl.innerHTML = '';
    centerEl.innerHTML = '';
    state = 'lobby';
    paused = false;
    root.dataset.state = 'lobby';
    resultsEl.hidden = true;
    pauseEl.hidden = true;
    lobbyEl.hidden = false;
    uiNow.clear();
    for (const p of humans) welcome(p);
    renderLobby();
    startDemo();
  }

  function setPause(v: boolean) {
    if (state !== 'play') return;
    paused = v;
    pauseEl.hidden = !v;
    if (v) audio.stopAll();
    for (const p of humans) if (p.src.t === 'pad') sendTo(p.src.id, phaseMsg(p));
  }

  // ------------------------------------------------------------------------------------------------- lobi
  const optsEl = $('[data-opts]');
  function renderOpts() {
    let html = '';
    if (def.cpu) {
      const max = Math.min(def.max - 1, 11);
      const vals = [0, 1, 2, 3, 5, 7, 11].filter((v) => v <= max);
      html += `<div class="kl-opt"><span>CPU</span>${vals.map((v) => `<button type="button" data-cpu="${v}" aria-pressed="${cpuOpt.n === v}">${v}</button>`).join('')}</div>`;
    }
    for (const o of def.opts) {
      html += `<div class="kl-opt"><span>${esc(o.label)}</span>${o.vals.map(([v, t]) => `<button type="button" data-o="${o.k}" data-v="${v}" aria-pressed="${settings[o.k] === v}">${esc(t)}</button>`).join('')}</div>`;
    }
    optsEl.innerHTML = html;
  }
  function renderLobby() {
    const list = $('[data-slots]');
    const shown = Math.max(def.social ? 6 : 4, Math.min(def.max, humans.length + 1));
    let html = '';
    for (let i = 0; i < shown; i++) {
      const p = humans[i];
      if (p) {
        const dev = p.src.t === 'pad' ? L('HP', 'Phone') : p.src.t === 'kb' ? 'Keyboard' : L('Stik', 'Controller');
        const tm = def.teams ? `<button type="button" class="bl-side" data-side="${p.key}" style="--tc:${TEAMS[p.team].color}" title="${L('Pindah tim', 'Switch team')}">${TEAMS[p.team].name} ⇄</button>` : '';
        html += `<li class="kl-slot is-on${p.on ? '' : ' is-away'}" style="--pc:${p.color}"><span class="kl-n">P${i + 1}</span><b>${esc(p.name)}</b><span class="kl-dev">${dev}${p.on ? '' : L(' · terputus', ' · disconnected')}</span>${tm}<button type="button" class="kl-x" data-rm="${p.key}" aria-label="${L('Keluarkan', 'Remove')} ${esc(p.name)}">✕</button></li>`;
      } else if (i < humans.length + 2) html += `<li class="kl-slot"><span class="kl-n">P${i + 1}</span><span class="kl-empty">${L('Kosong', 'Empty')}</span></li>`;
    }
    list.innerHTML = html;
    $('[data-count]').textContent = `${humans.length}/${def.max}`;
    $<HTMLButtonElement>('[data-act="start"]').disabled = !humans.length;
    renderOpts();
  }
  let lobbyFlashT = 0;
  function flashLobby(text: string) {
    const el = $('[data-flash]');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(lobbyFlashT);
    lobbyFlashT = window.setTimeout(() => (el.hidden = true), 4500);
  }

  function toggleMute() {
    audio.setMuted(!audio.muted);
    save('gz-mute', audio.muted);
    const b = $('[data-act="sound"]');
    b.classList.toggle('is-off', audio.muted);
    b.setAttribute('aria-pressed', String(!audio.muted));
  }
  function fullscreen() {
    const el = screenEl as any;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => root.classList.toggle('is-max'));
    else root.classList.toggle('is-max');
  }

  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-o],[data-cpu],[data-rm],[data-side]');
    if (!a) return;
    audio.init();
    audio.ui();
    const d = a.dataset;
    if (d.o !== undefined) {
      settings[d.o] = +d.v!;
      save(SKEY, settings);
      renderOpts();
      return;
    }
    if (d.cpu !== undefined) {
      cpuOpt.n = +d.cpu;
      save(`${SKEY}-cpu`, cpuOpt);
      renderOpts();
      return;
    }
    if (d.rm) {
      const p = humans.find((q) => q.key === d.rm);
      if (p) removeHuman(p);
      return;
    }
    if (d.side) {
      const p = humans.find((q) => q.key === d.side);
      if (p) {
        p.team = p.team ? 0 : 1;
        welcome(p);
        renderLobby();
      }
      return;
    }
    switch (d.act) {
      case 'start':
      case 'again':
        startGame();
        break;
      case 'lobby':
      case 'quit':
        toLobby();
        break;
      case 'resume':
        setPause(false);
        break;
      case 'kb':
        if (!humans.some((p) => p.src.t === 'kb')) addHuman({ t: 'kb' }, 'Keyboard');
        break;
      case 'sound':
        toggleMute();
        break;
      case 'fullscreen':
        fullscreen();
        break;
      case 'copy':
        navigator.clipboard?.writeText(padUrl()).then(() => flashLobby(L('Tautan HP disalin.', 'Phone link copied.')), () => {});
        break;
    }
  });
  if (def.social) for (const el of root.querySelectorAll<HTMLElement>('[data-act="kb"],[data-gp-chip]')) el.hidden = true;

  // ------------------------------------------------------------------------------------------------- loop
  let last = performance.now();
  let coverT = 0;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    readInputs();
    const g = state === 'lobby' ? demo : game;
    if (g) {
      if (!(state === 'play' && paused)) {
        try {
          g.update(coverMode ? 1 / 30 : dt);
        } catch (e) {
          console.error(e);
        }
      }
      stage.render(g.scene, g.cam);
      if (state === 'play' && g.done) endGame();
    }
    if (coverMode && demo) {
      coverT += 1;
      if (coverT > 24 && cssReady && !document.body.dataset.cover) {
        demo.cover?.();
        stage.render(demo.scene, demo.cam);
        document.body.dataset.cover = 'ready';
      }
    }
    if (!(coverMode && document.body.dataset.cover)) requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------------------------------------- mulai
  loadingEl.hidden = true;
  root.dataset.state = 'lobby';
  if (coverMode) {
    lobbyEl.hidden = true;
    startDemo();
  } else {
    connect();
    renderLobby();
    startDemo();
  }
  if (audio.muted) {
    const b = $('[data-act="sound"]');
    b.classList.add('is-off');
    b.setAttribute('aria-pressed', 'false');
  }
  addEventListener('pagehide', () => {
    for (const p of humans) if (p.src.t === 'pad') sendTo(p.src.id, { t: 'phase', p: 'closed' });
  });
  requestAnimationFrame(frame);
  if (EN) document.documentElement.dataset.kitLang = 'en';
}
