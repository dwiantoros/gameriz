// Halaman /pad: HP menjadi gamepad untuk Turbo Kart yang tampil di layar laptop/TV. Pemain scan QR di layar
// (atau buka /pad dan ketik kode 4 huruf), isi nama, lalu HP tersambung ke ruang party yang sama dengan layar.
// Input dikirim hanya saat berubah (setir dibatasi ~22 kali/detik) plus detak tiap 1,5 detik.
import { BTN, CODE_RE, Party, randomId } from './net';
import { PadUI, type PadState } from './padui';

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
  let pad: PadUI | null = null;
  let state: PadState = { steer: 0, gas: true, brake: false, drift: false, item: false };
  let lastSent = '';
  let lastSteerAt = 0;
  let pending = 0;
  let isLead = false;
  let joined = false;
  let wake: any = null;
  const status = $('[data-status]');

  function bits(s: PadState) {
    return (s.gas && !s.brake ? BTN.gas : 0) | (s.brake ? BTN.brake : 0) | (s.drift ? BTN.drift : 0) | (s.item ? BTN.item : 0);
  }
  function sendInput(force = false) {
    const m = { t: 'i', s: Math.round(state.steer * 100), b: bits(state) };
    const key = `${m.s}|${m.b}`;
    if (!force && key === lastSent) return;
    lastSent = key;
    lastSteerAt = performance.now();
    party?.send(m);
  }
  function onPad(s: PadState) {
    const prevBits = bits(state);
    state = s;
    clearTimeout(pending);
    // tombol langsung terkirim; setir dibatasi agar hemat pesan
    if (bits(s) !== prevBits || performance.now() - lastSteerAt > 45) sendInput();
    else pending = window.setTimeout(() => sendInput(), 45);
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

  function hello() {
    party?.send({ t: 'hello', name: nameIn.value.trim().slice(0, 14) || 'Pemain' });
  }

  function err(title: string, text: string) {
    $('[data-err-title]').textContent = title;
    $('[data-err-text]').textContent = text;
    show('error');
    keepAwake(false);
  }

  function setPlaying(on: boolean) {
    if (on && !pad) {
      pad = new PadUI({ root: $('[data-v="play"]'), onChange: onPad, pause: true, onPause: () => party?.send({ t: 'pause' }) });
      state = { ...pad.state };
    }
    if (on) {
      show('play');
      keepAwake(true);
      sendInput(true);
    }
  }

  function onMsg(m: any) {
    if (m.t === 'host') {
      if (m.on) {
        status.textContent = 'Tersambung ke layar';
        hello();
      } else {
        status.textContent = 'Layar game terputus. Menunggu layar kembali…';
        if (root.dataset.view === 'play') show('wait');
      }
      return;
    }
    if (m.t === 'welcome') {
      if (m.g === 'bola' || m.g === 'tenis') {
        // kode ini milik Matchday Football / Center Court Tennis: pindah ke kontroler game itu
        location.replace(`/pad-${m.g}?r=${codeIn.value.toUpperCase()}`);
        return;
      }
      joined = true;
      isLead = !!m.lead;
      root.style.setProperty('--pc', m.color);
      $('[data-me]').textContent = `P${m.n}`;
      $('[data-me-name]').textContent = m.name;
      $('[data-lead]').hidden = !isLead;
      $('[data-notlead]').hidden = isLead;
      for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !isLead;
      return;
    }
    if (m.t === 'full') {
      party?.stop();
      err('Pemain sudah penuh', 'Layar ini sudah punya 4 pemain. Tunggu sampai ada yang keluar, lalu coba lagi.');
      return;
    }
    if (m.t === 'kicked') {
      party?.stop();
      joined = false;
      err('Kamu dikeluarkan dari lobi', 'Pemain di layar menghapus slotmu. Kamu bisa bergabung lagi.');
      return;
    }
    if (m.t === 'phase') {
      if (m.track) $('[data-track]').textContent = m.track;
      if (m.p === 'race' || m.p === 'pause') {
        if (m.spectator) {
          show('wait');
          $('[data-wait-text]').textContent = 'Balapan sedang berjalan. Kamu bisa ikut di balapan berikutnya.';
          return;
        }
        setPlaying(true);
        root.classList.toggle('is-paused', m.p === 'pause');
      } else if (m.p === 'results') {
        show('results');
        keepAwake(false);
        $('[data-res-place]').textContent = m.place ? String(m.place) : '–';
        $('[data-res-total]').textContent = m.total ? `dari ${m.total} pembalap` : '';
        $('[data-res-time]').textContent = m.time ? `Waktu ${m.time}` : '';
        for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
        if (navigator.vibrate) navigator.vibrate(m.place === 1 ? [80, 60, 80, 60, 200] : 120);
      } else if (m.p === 'lobby') {
        show('wait');
        keepAwake(false);
        $('[data-wait-text]').textContent = 'Menunggu balapan dimulai di layar.';
        if (!joined) hello();
      } else if (m.p === 'closed') {
        status.textContent = 'Layar game ditutup.';
        show('wait');
      }
      return;
    }
    if (m.t === 'hud' && pad) {
      pad.setInfo(m.place, m.total, m.lap, m.laps);
      pad.setItem(m.item || null, !!m.roll);
      return;
    }
    if (m.t === 'buzz' && navigator.vibrate) navigator.vibrate(Math.min(400, +m.ms || 30));
  }

  $('[data-join]').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeIn.value.toUpperCase();
    if (!CODE_RE.test(code)) {
      $('[data-join-msg]').textContent = 'Kode harus 4 huruf/angka seperti yang tampil di layar game.';
      codeIn.focus();
      return;
    }
    try { localStorage.setItem('gz-pad-name', nameIn.value.trim().slice(0, 14)); } catch {}
    // layar penuh + kunci lanskap (Android); di iPhone diabaikan
    const d = document.documentElement as any;
    const fs = d.requestFullscreen || d.webkitRequestFullscreen;
    if (fs) Promise.resolve(fs.call(d)).then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => {})).catch(() => {});
    party?.stop();
    joined = false;
    show('wait');
    $('[data-wait-text]').textContent = 'Menyambung ke layar…';
    status.textContent = 'Menyambung…';
    history.replaceState(null, '', `/pad?r=${code}`);
    party = new Party({
      role: 'pad',
      code,
      id,
      onMessage: onMsg,
      onStatus: (s) => {
        if (s === 'connecting') status.textContent = 'Menyambung…';
        if (s === 'closed' && root.dataset.view !== 'error') status.textContent = 'Koneksi putus, menyambung lagi…';
      },
      onReject: (why) => {
        if (why === 'nohost') err('Layar tidak ditemukan', `Tidak ada layar game dengan kode ${code}. Pastikan halaman Turbo Kart masih terbuka di laptop dan kodenya sama.`);
        else if (why === 'full') err('Ruang penuh', 'Terlalu banyak HP tersambung ke layar ini.');
      },
    });
  });

  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'start' || act === 'again') party?.send({ t: 'start' });
    else if (act === 'lobby') party?.send({ t: 'lobby' });
    else if (act === 'leave') {
      party?.send({ t: 'bye' });
      setTimeout(() => party?.stop(), 150);
      joined = false;
      show('join');
    } else if (act === 'retry') {
      show('join');
    }
  });

  show('join');
  if (CODE_RE.test(fromUrl) && nameIn.value) nameIn.focus();
}
