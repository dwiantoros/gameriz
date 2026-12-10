// Halaman /pad-bola: HP menjadi stik untuk Matchday Football yang tampil di layar laptop/TV. Scan QR di layar (atau
// ketik kode 4 huruf), isi nama, pilih tim, lalu main. Tombol ala stik PS dengan fungsi tetap; HP bergetar saat
// tersambung, bergabung, kickoff, jeda, dan kejadian di lapangan (pesan "buzz" dari layar). Input dikirim hanya saat berubah (stik dibatasi ~16 kali/detik, tombol langsung) plus detak tiap 1,5 detik.
import { CODE_RE, Party, randomId } from '../kart/net';
import { BolaPadUI, type BolaPadState } from './padui';
import { EN, L, PAD_PATH } from '../lib/ui-lang';

const BIT = { a: 1, b: 2, c: 4, s: 8, d: 16, j: 32, r: 64, l: 128 } as const;
const root = document.querySelector<HTMLElement>('[data-padapp]');
if (root) boot(root);

function boot(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const views = ['join', 'wait', 'play', 'results', 'error'] as const;
  type V = (typeof views)[number];
  function show(v: V) {
    root.dataset.view = v;
    for (const n of views) $(`[data-v="${n}"]`).hidden = n !== v;
  }

  let id = '';
  try {
    id = localStorage.getItem('gz-pad-id') || '';
    if (!/^[a-z0-9]{12}$/.test(id)) {
      id = randomId();
      localStorage.setItem('gz-pad-id', id);
    }
  } catch {
    id = randomId();
  }

  const params = new URLSearchParams(location.search);
  const codeIn = $<HTMLInputElement>('[name="code"]');
  const nameIn = $<HTMLInputElement>('[name="name"]');
  const fromUrl = (params.get('r') || '').toUpperCase();
  if (CODE_RE.test(fromUrl)) {
    codeIn.value = fromUrl;
    $('[data-code-row]').hidden = true;
    $('[data-code-show]').textContent = fromUrl;
    $('[data-code-known]').hidden = false;
  }
  try { nameIn.value = localStorage.getItem('gz-pad-name') || ''; } catch {}
  codeIn.addEventListener('input', () => {
    codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });

  let party: Party | null = null;
  let pad: BolaPadUI | null = null;
  let state: BolaPadState = { x: 0, y: 0, a: false, b: false, c: false, d: false, j: false, r: false, l: false, sprint: false };
  let code = '';
  let lastSent = '';
  let lastStickAt = 0;
  let pending = 0;
  let joined = false;
  let side = 0;
  let wake: any = null;
  const status = $('[data-status]');

  const bits = (s: BolaPadState) =>
    (s.a ? BIT.a : 0) | (s.b ? BIT.b : 0) | (s.c ? BIT.c : 0) | (s.sprint ? BIT.s : 0) | (s.d ? BIT.d : 0) | (s.j ? BIT.j : 0) | (s.r ? BIT.r : 0) | (s.l ? BIT.l : 0);
  function sendInput(force = false) {
    // stik dibulatkan ke kelipatan 5 (cukup halus untuk lari) supaya gerakan jempol kecil tidak memicu pesan baru
    const m = { t: 'i', x: Math.round(state.x * 20) * 5, y: Math.round(state.y * 20) * 5, b: bits(state) };
    const key = `${m.x}|${m.y}|${m.b}`;
    if (!force && key === lastSent) return;
    lastSent = key;
    lastStickAt = performance.now();
    party?.send(m);
  }
  function onPad(s: BolaPadState) {
    const prevBits = bits(state);
    state = s;
    clearTimeout(pending);
    if (bits(s) !== prevBits || performance.now() - lastStickAt > 60) sendInput();
    else pending = window.setTimeout(() => sendInput(), 60);
  }
  setInterval(() => {
    if (root.dataset.view === 'play') sendInput(true);
  }, 1500);

  async function keepAwake(on: boolean) {
    try {
      if (on && !wake && (navigator as any).wakeLock) wake = await (navigator as any).wakeLock.request('screen');
      if (!on && wake) {
        await wake.release();
        wake = null;
      }
    } catch {}
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && root.dataset.view === 'play') {
      wake = null;
      keepAwake(true);
    }
  });

  /** getar HP (Android/Chrome; iPhone tidak mendukung getar dari browser) */
  const vib = (p: number | number[]) => {
    try { navigator.vibrate?.(p); } catch {}
  };
  const hello = () => party?.send({ t: 'hello', name: nameIn.value.trim().slice(0, 14) || L('Pemain', 'Player') });
  function err(title: string, text: string) {
    $('[data-err-title]').textContent = title;
    $('[data-err-text]').textContent = text;
    show('error');
    keepAwake(false);
  }

  function setPlaying() {
    if (!pad) {
      pad = new BolaPadUI({ root: $('[data-v="play"]'), onChange: onPad, haptics: true, onPause: () => party?.send({ t: 'pause' }) });
      state = { ...pad.state };
    }
    show('play');
    keepAwake(true);
    sendInput(true);
  }

  type TI = { name: string; abbr: string; color: string };
  function renderTeams(teams: TI[] | undefined) {
    if (!teams) return;
    for (const s of [0, 1]) {
      const b = $(`[data-pick="${s}"]`);
      b.style.setProperty('--tc', teams[s].color);
      b.querySelector('b')!.textContent = teams[s].name;
      b.setAttribute('aria-pressed', String(side === s));
    }
    root.style.setProperty('--tcol', teams[side]?.color || '#ffd166');
  }

  function onMsg(m: any) {
    if (m.t === 'host') {
      if (m.on) {
        status.textContent = L('Tersambung ke layar', 'Connected to the screen');
        vib([40, 60, 40]);
        hello();
      } else {
        status.textContent = L('Layar game terputus. Menunggu layar kembali…', 'Game screen disconnected. Waiting for it to come back…');
        vib(300);
        if (root.dataset.view === 'play') show('wait');
      }
      return;
    }
    if (m.t === 'welcome') {
      if (m.g !== 'bola') {
        // kode ini milik game lain: pindah ke kontroler yang sesuai
        location.replace(`${m.g === 'tenis' ? PAD_PATH.tenis : m.g === 'kit' ? PAD_PATH.kit : PAD_PATH.kart}?r=${code}`);
        return;
      }
      // getar "masuk": hanya saat pertama bergabung, bukan saat info lobi diperbarui
      if (!joined) vib([70, 60, 70, 60, 160]);
      joined = true;
      side = m.side === 1 ? 1 : 0;
      root.style.setProperty('--pc', m.color);
      $('[data-me]').textContent = `P${m.n}`;
      $('[data-me-name]').textContent = m.name;
      $('[data-lead]').hidden = !m.lead;
      $('[data-notlead]').hidden = !!m.lead;
      for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
      renderTeams(m.teams);
      return;
    }
    if (m.t === 'full') {
      party?.stop();
      vib([200, 100, 200]);
      err(L('Pemain sudah penuh', 'Lobby is full'), L('Layar ini sudah punya 4 pemain. Tunggu sampai ada yang keluar, lalu coba lagi.', 'This screen already has 4 players. Wait until someone leaves, then try again.'));
      return;
    }
    if (m.t === 'kicked') {
      party?.stop();
      vib([200, 100, 200]);
      joined = false;
      err(L('Kamu dikeluarkan dari lobi', 'You were removed from the lobby'), L('Pemain di layar menghapus slotmu. Kamu bisa bergabung lagi.', 'A player at the screen removed your slot. You can join again.'));
      return;
    }
    if (m.t === 'phase') {
      renderTeams(m.teams);
      if (m.fmt) $('[data-fmt]').textContent = m.fmt;
      if (m.p === 'match' || m.p === 'pause') {
        const was = root.dataset.view === 'play' ? (root.classList.contains('is-paused') ? 'pause' : 'match') : '';
        if (!was && m.p === 'match') vib([100, 70, 200]);
        else if (was && was !== m.p) vib(m.p === 'pause' ? [40, 40, 40] : 60);
        setPlaying();
        root.classList.toggle('is-paused', m.p === 'pause');
      } else if (m.p === 'results') {
        show('results');
        keepAwake(false);
        $('[data-res-title]').textContent = m.win > 0 ? L('Menang!', 'You win!') : m.win < 0 ? L('Kalah', 'You lose') : L('Seri', 'Draw');
        $('[data-res-score]').textContent = `${m.my ?? 0} - ${m.opp ?? 0}`;
        $('[data-res-goals]').textContent = m.goals ? L(`Kamu mencetak ${m.goals} gol`, `You scored ${m.goals} goal${m.goals === 1 ? '' : 's'}`) : '';
        for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
        vib(m.win > 0 ? [80, 60, 80, 60, 220] : m.win < 0 ? [300] : [120, 80, 120]);
      } else if (m.p === 'lobby') {
        show('wait');
        keepAwake(false);
        $('[data-wait-text]').textContent = L('Pilih tim, lalu tunggu pertandingan dimulai.', 'Pick a team, then wait for the match to start.');
        if (!joined) hello();
      } else if (m.p === 'closed') {
        status.textContent = L('Layar game ditutup.', 'The game screen was closed.');
        show('wait');
      }
      return;
    }
    if (m.t === 'ctx' && pad) {
      pad.setMode(!!m.a);
      return;
    }
    if (m.t === 'hud' && pad) {
      pad.setInfo(m);
      return;
    }
    if (m.t === 'buzz') vib(Array.isArray(m.ms) ? m.ms.slice(0, 9).map((x: number) => Math.min(400, +x || 0)) : Math.min(400, +m.ms || 20));
  }

  $('[data-join]').addEventListener('submit', (e) => {
    e.preventDefault();
    code = codeIn.value.toUpperCase();
    if (!CODE_RE.test(code)) {
      $('[data-join-msg]').textContent = L('Kode harus 4 huruf/angka seperti yang tampil di layar game.', 'The code is the 4 letters/numbers shown on the game screen.');
      codeIn.focus();
      return;
    }
    try { localStorage.setItem('gz-pad-name', nameIn.value.trim().slice(0, 14)); } catch {}
    const d = document.documentElement as any;
    const fs = d.requestFullscreen || d.webkitRequestFullscreen;
    if (fs) Promise.resolve(fs.call(d)).then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {});
    party?.stop();
    joined = false;
    show('wait');
    $('[data-wait-text]').textContent = L('Menyambung ke layar…', 'Connecting to the screen…');
    status.textContent = L('Menyambung…', 'Connecting…');
    history.replaceState(null, '', `${PAD_PATH.bola}?r=${code}`);
    party = new Party({
      role: 'pad',
      code,
      id,
      onMessage: onMsg,
      onStatus: (s) => {
        if (s === 'connecting') status.textContent = L('Menyambung…', 'Connecting…');
        if (s === 'closed' && root.dataset.view !== 'error') status.textContent = L('Koneksi putus, menyambung lagi…', 'Connection lost, reconnecting…');
      },
      onReject: (why) => {
        vib([200, 100, 200]);
        if (why === 'nohost') err(L('Layar tidak ditemukan', 'Screen not found'), EN ? `There is no game screen with code ${code}. Make sure the Matchday Football page is still open on the laptop and the code matches.` : `Tidak ada layar game dengan kode ${code}. Pastikan halaman Matchday Football masih terbuka di laptop dan kodenya sama.`);
        else if (why === 'full') err(L('Ruang penuh', 'Room full'), L('Terlalu banyak HP tersambung ke layar ini.', 'Too many phones are connected to this screen.'));
      },
    });
  });

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const pick = t.closest<HTMLElement>('[data-pick]');
    if (pick) {
      side = +pick.dataset.pick! === 1 ? 1 : 0;
      party?.send({ t: 'team', v: side });
      for (const b of root.querySelectorAll<HTMLElement>('[data-pick]')) b.setAttribute('aria-pressed', String(+b.dataset.pick! === side));
      vib(15);
      return;
    }
    const a = t.closest<HTMLElement>('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'start' || act === 'again') party?.send({ t: 'start' });
    else if (act === 'lobby') party?.send({ t: 'lobby' });
    else if (act === 'leave') {
      party?.send({ t: 'bye' });
      setTimeout(() => party?.stop(), 150);
      joined = false;
      show('join');
    } else if (act === 'retry') show('join');
  });

  show('join');
  if (CODE_RE.test(fromUrl) && nameIn.value) nameIn.focus();
}
