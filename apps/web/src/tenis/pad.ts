// Halaman /pad-tenis: HP menjadi raket untuk Center Court Tennis yang tampil di layar laptop/TV. Scan QR (atau ketik
// kode 4 huruf), isi nama, pilih tim dan cara main (ayun HP atau usap layar), lalu main. Setiap ayunan dikirim sebagai
// satu pesan kecil {t:'sw'}; layar membalas petunjuk giliran (servis/pukul) dan skor saat berubah.
import { CODE_RE, Party, randomId } from '../kart/net';
import { TenisPadUI, askMotion, type PadMode } from './padui';
import { EN, L, PAD_PATH } from '../lib/ui-lang';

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
  let pad: TenisPadUI | null = null;
  let code = '';
  let joined = false;
  let side = 0;
  let wake: any = null;
  let mode: PadMode = 'motion';
  let sens = 0;
  try {
    mode = localStorage.getItem('gz-tenis-mode') === 'touch' ? 'touch' : 'motion';
    sens = localStorage.getItem('gz-tenis-sens') === '1' ? 1 : 0;
  } catch {}
  /** getar HP (Android/Chrome; iPhone tidak mendukung getar dari browser) */
  const vib = (p: number | number[]) => {
    try { navigator.vibrate?.(p); } catch {}
  };
  const status = $('[data-status]');
  const motionOk = typeof (window as any).DeviceMotionEvent !== 'undefined' && window.isSecureContext;
  if (!motionOk) mode = 'touch';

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

  const hello = () => party?.send({ t: 'hello', name: nameIn.value.trim().slice(0, 14) || L('Pemain', 'Player') });
  function err(title: string, text: string) {
    $('[data-err-title]').textContent = title;
    $('[data-err-text]').textContent = text;
    show('error');
    keepAwake(false);
  }

  function renderMode() {
    for (const b of root.querySelectorAll<HTMLElement>('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    for (const b of root.querySelectorAll<HTMLElement>('[data-sens]')) b.setAttribute('aria-pressed', String(+b.dataset.sens! === sens));
    $('[data-sens-row]').hidden = mode !== 'motion';
    $('[data-motion-note]').hidden = motionOk;
  }

  function buildPad() {
    pad?.destroy();
    pad = new TenisPadUI({
      root: $('[data-v="play"]'),
      mode,
      sens,
      haptics: true,
      onPause: () => party?.send({ t: 'pause' }),
      onSwing: (pow, kind, aim) => party?.send({ t: 'sw', p: Math.round(pow * 100), k: kind, a: Number.isNaN(aim) ? null : Math.round(aim * 100) }),
    });
    if (mode === 'motion') {
      // tidak ada data sensor setelah 2 detik: beri tahu, ketuk layar tetap bisa dipakai
      setTimeout(() => {
        if (pad && mode === 'motion' && !pad.hasMotion) pad.setCue(L('Sensor gerak tidak terbaca. Ketuk layar untuk memukul, atau pilih mode Usap.', 'Motion sensor not detected. Tap the screen to hit, or choose Swipe mode.'), false);
      }, 2000);
    }
  }

  function setPlaying() {
    if (!pad) buildPad();
    show('play');
    keepAwake(true);
  }

  type TI = { name: string; color: string };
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

  const CUE: Record<string, string> = {
    serve: L('Servis kamu. Lambungkan bola', 'Your serve. Toss the ball'),
    toss: L('Pukul!', 'Hit!'),
    hit: L('Bola datang. Bersiap', 'Ball incoming. Get ready'),
    idle: L('Siap', 'Ready'),
  };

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
      if (m.g !== 'tenis') {
        // kode ini milik game lain: pindah ke kontrol yang sesuai
        location.replace(`${m.g === 'bola' ? PAD_PATH.bola : m.g === 'kit' ? PAD_PATH.kit : PAD_PATH.kart}?r=${code}`);
        return;
      }
      // getar "masuk": hanya saat pertama bergabung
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
      err(L('Slot pemain penuh', 'Lobby is full'), L('Layar ini sudah berisi 4 pemain. Tunggu sampai ada yang keluar, lalu coba lagi.', 'This screen already has 4 players. Wait until someone leaves, then try again.'));
      return;
    }
    if (m.t === 'kicked') {
      party?.stop();
      vib([200, 100, 200]);
      joined = false;
      err(L('Kamu dikeluarkan dari lobi', 'You were removed from the lobby'), L('Slotmu dihapus dari layar game. Kamu bisa bergabung lagi kapan saja.', 'Your slot was removed at the game screen. You can join again at any time.'));
      return;
    }
    if (m.t === 'phase') {
      renderTeams(m.teams);
      if (m.fmt) $('[data-fmt]').textContent = m.fmt;
      if (m.p === 'match' || m.p === 'pause') {
        const was = root.dataset.view === 'play' ? (root.classList.contains('is-paused') ? 'pause' : 'match') : '';
        if (!m.spectator) {
          if (!was && m.p === 'match') vib([100, 70, 200]);
          else if (was && was !== m.p) vib(m.p === 'pause' ? [40, 40, 40] : 60);
        }
        setPlaying();
        root.classList.toggle('is-paused', m.p === 'pause');
      } else if (m.p === 'results') {
        show('results');
        keepAwake(false);
        $('[data-res-title]').textContent = m.win > 0 ? L('Kemenangan untukmu', 'The win is yours') : L('Lawan unggul kali ini', 'Your opponent wins this time');
        $('[data-res-score]').textContent = m.score || '';
        $('[data-res-goals]').textContent = m.aces ? L(`${m.aces} ace dari servismu`, `${m.aces} ace${m.aces === 1 ? '' : 's'} from your serve`) : '';
        for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
        vib(m.win > 0 ? [80, 60, 80, 60, 220] : 140);
      } else if (m.p === 'lobby') {
        show('wait');
        keepAwake(false);
        $('[data-wait-text]').textContent = L('Pilih tim dan cara main, lalu tunggu pertandingan dimulai.', 'Pick a team and how to play, then wait for the match to start.');
        if (!joined) hello();
      } else if (m.p === 'closed') {
        status.textContent = L('Layar game ditutup.', 'The game screen was closed.');
        show('wait');
      }
      return;
    }
    if (m.t === 'ctx' && pad) {
      const c = String(m.c || 'idle');
      pad.setCue(c === 'serve' && m.n === 2 ? L('Servis kedua. Lambungkan bola', 'Second serve. Toss the ball') : CUE[c] || CUE.idle, c !== 'idle');
      if (c === 'serve' || c === 'toss') vib(c === 'toss' ? 18 : [10, 40, 10]);
      return;
    }
    if (m.t === 'hud' && pad) {
      pad.setScore(String(m.s || ''));
      return;
    }
    if (m.t === 'buzz') vib(Array.isArray(m.ms) ? m.ms.slice(0, 9).map((x: number) => Math.min(400, +x || 0)) : Math.min(400, +m.ms || 20));
  }

  $('[data-join]').addEventListener('submit', (e) => {
    e.preventDefault();
    code = codeIn.value.toUpperCase();
    if (!CODE_RE.test(code)) {
      $('[data-join-msg]').textContent = L('Kode terdiri dari 4 huruf/angka, sama seperti yang tampil di layar game.', 'The code is the 4 letters/numbers shown on the game screen.');
      codeIn.focus();
      return;
    }
    try { localStorage.setItem('gz-pad-name', nameIn.value.trim().slice(0, 14)); } catch {}
    party?.stop();
    joined = false;
    show('wait');
    renderMode();
    $('[data-wait-text]').textContent = L('Menyambung ke layar…', 'Connecting to the screen…');
    status.textContent = L('Menyambung…', 'Connecting…');
    history.replaceState(null, '', `${PAD_PATH.tenis}?r=${code}`);
    party = new Party({
      role: 'pad',
      code,
      id,
      onMessage: onMsg,
      onStatus: (s) => {
        if (s === 'connecting') status.textContent = L('Menyambung…', 'Connecting…');
        if (s === 'closed' && root.dataset.view !== 'error') status.textContent = L('Koneksi terputus, menyambung lagi…', 'Connection lost, reconnecting…');
      },
      onReject: (why) => {
        vib([200, 100, 200]);
        if (why === 'nohost') err(L('Layar tidak ditemukan', 'Screen not found'), EN ? `There is no game screen with code ${code}. Make sure the Center Court Tennis page is still open on the laptop and the code matches.` : `Tidak ada layar game dengan kode ${code}. Pastikan halaman Center Court Tennis masih terbuka di laptop dan kodenya sama.`);
        else if (why === 'full') err(L('Ruang penuh', 'Room full'), L('Terlalu banyak HP tersambung ke layar ini.', 'Too many phones are connected to this screen.'));
      },
    });
    // izin sensor gerak (iOS) harus diminta langsung dari ketukan ini
    if (mode === 'motion') askMotion();
  });

  root.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const pick = t.closest<HTMLElement>('[data-pick]');
    if (pick) {
      side = +pick.dataset.pick! === 1 ? 1 : 0;
      party?.send({ t: 'team', v: side });
      for (const b of root.querySelectorAll<HTMLElement>('[data-pick]')) b.setAttribute('aria-pressed', String(+b.dataset.pick! === side));
      vib(10);
      return;
    }
    const md = t.closest<HTMLElement>('[data-mode]');
    if (md) {
      mode = md.dataset.mode === 'touch' ? 'touch' : 'motion';
      if (mode === 'motion' && !(await askMotion())) {
        mode = 'touch';
        $('[data-motion-note]').hidden = false;
      }
      try { localStorage.setItem('gz-tenis-mode', mode); } catch {}
      renderMode();
      if (pad) buildPad();
      return;
    }
    const sn = t.closest<HTMLElement>('[data-sens]');
    if (sn) {
      sens = +sn.dataset.sens! === 1 ? 1 : 0;
      try { localStorage.setItem('gz-tenis-sens', String(sens)); } catch {}
      renderMode();
      if (pad) buildPad();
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
      pad?.destroy();
      pad = null;
      show('join');
    } else if (act === 'retry') show('join');
  });

  renderMode();
  show('join');
}
