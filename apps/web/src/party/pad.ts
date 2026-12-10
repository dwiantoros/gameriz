// Halaman /pad-party: HP menjadi stik untuk semua game Party Kit. Scan QR (atau ketik kode 4 huruf), isi nama, lalu
// layar game mengirim tata letak kontrol yang berganti sesuai game dan fase: stik + tombol (game aksi), tombol besar
// (adu cepat), pilihan (kuis/voting), kolom teks (petunjuk/jawaban), kanvas gambar (Gambar Tebak), atau info rahasia.
import { CODE_RE, Party, randomId } from '../kart/net';
import { EN, L, PAD_PATH } from '../lib/ui-lang';
import type { PadUI } from './types';

const root = document.querySelector<HTMLElement>('[data-padapp]');
if (root) boot(root);

const DRAW_COLORS = ['#111111', '#e11d48', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#8b5a2b', '#ffffff'];
const DRAW_W = [4, 10, 22];
const CHOICE_COL = ['#e11d48', '#2563eb', '#f59e0b', '#16a34a', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#475569', '#0d9488', '#9333ea'];
const escH = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
  let code = '';
  let joined = false;
  let lead = false;
  let wake: any = null;
  let ui: PadUI | null = null;
  let uiKey = '';
  const playEl = $('[data-v="play"]');
  const status = $('[data-status]');
  const vib = (p: number | number[]) => {
    try { navigator.vibrate?.(p); } catch {}
  };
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
  const send = (m: Record<string, unknown>) => party?.send(m);
  const hello = () => send({ t: 'hello', name: nameIn.value.trim().slice(0, 14) || L('Pemain', 'Player') });
  function err(title: string, text: string) {
    $('[data-err-title]').textContent = title;
    $('[data-err-text]').textContent = text;
    show('error');
    keepAwake(false);
  }

  // ----------------------------------------------------------------------------------------------- stik analog
  const stick = { x: 0, y: 0, b: 0, sent: '', at: 0 };
  let stickTimer = 0;
  function pushStick(force = false) {
    const s = `${Math.round(stick.x * 100)}|${Math.round(stick.y * 100)}|${stick.b}`;
    const now = performance.now();
    if (!force && s === stick.sent && now - stick.at < 300) return;
    if (!force && now - stick.at < 33 && s !== stick.sent) {
      clearTimeout(stickTimer);
      stickTimer = window.setTimeout(() => pushStick(true), 34);
      return;
    }
    stick.sent = s;
    stick.at = now;
    send({ t: 'in', x: Math.round(stick.x * 100) / 100, y: Math.round(stick.y * 100) / 100, b: stick.b });
  }
  setInterval(() => {
    if (ui?.k === 'stick' && root.dataset.view === 'play' && (stick.x || stick.y || stick.b)) pushStick(true);
  }, 250);

  function head(u: PadUI) {
    const h = (u as any).head as string | undefined;
    return `<div class="kq-top"><p class="kq-head">${h ? escH(h) : ''}</p><button type="button" class="bu-opt kq-pause" data-act="pause" aria-label="${L('Jeda', 'Pause')}">❚❚</button></div>`;
  }

  function render(u: PadUI) {
    const key = JSON.stringify(u);
    if (key === uiKey) return;
    const prevKind = ui?.k;
    uiKey = key;
    ui = u;
    playEl.dataset.k = u.k;
    if (u.k !== 'stick') {
      stick.x = stick.y = 0;
      stick.b = 0;
      if (prevKind === 'stick') pushStick(true);
    }
    if (u.k === 'stick') {
      if (prevKind === 'stick' && playEl.querySelector('.kq-stick')) {
        // pertahankan sentuhan yang sedang berjalan: hanya ganti teks
        playEl.querySelector('.kq-head')!.textContent = u.head ?? '';
        playEl.querySelector('.kq-hint')!.textContent = u.hint ?? '';
        const bA = playEl.querySelector<HTMLElement>('[data-b="1"]'), bB = playEl.querySelector<HTMLElement>('[data-b="2"]');
        if (bA) { bA.hidden = !u.a; bA.textContent = u.a ?? ''; }
        if (bB) { bB.hidden = !u.b; bB.textContent = u.b ?? ''; }
        playEl.classList.toggle('is-hot', !!u.head);
        return;
      }
      playEl.innerHTML = `${head(u)}<div class="kq-stickpad"><div class="kq-zone" data-zone><div class="kq-stick"><i class="kq-knob"></i></div><p class="kq-hint">${escH(u.hint ?? '')}</p></div>
        <div class="kq-btns"><button type="button" class="kq-btn kq-btn--a" data-b="1" ${u.a ? '' : 'hidden'}>${escH(u.a ?? '')}</button><button type="button" class="kq-btn kq-btn--b" data-b="2" ${u.b ? '' : 'hidden'}>${escH(u.b ?? '')}</button></div></div>`;
      playEl.classList.toggle('is-hot', !!u.head);
      wireStick();
      return;
    }
    playEl.classList.toggle('is-hot', !!(u as any).head);
    if (u.k === 'tap') {
      playEl.innerHTML = `${head(u)}<div class="kq-tap" style="--n:${u.btn.length}">${u.big ? `<p class="kq-big">${escH(u.big)}</p>` : ''}${u.btn.map((b, i) => `<button type="button" class="kq-tbtn" data-tp="${i}">${escH(b)}</button>`).join('')}</div>${u.hint ? `<p class="kq-hint kq-hint--b">${escH(u.hint)}</p>` : ''}`;
      for (const b of playEl.querySelectorAll<HTMLElement>('[data-tp]')) {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          send({ t: 'tp', i: +b.dataset.tp! });
          vib(12);
          b.classList.remove('is-hit');
          void b.offsetWidth;
          b.classList.add('is-hit');
        });
      }
      return;
    }
    if (u.k === 'choice') {
      playEl.innerHTML = `${head(u)}<div class="kq-choice"><p class="kq-q">${escH(u.q)}</p><div class="kq-opts${u.opts.length > 6 ? ' kq-opts--many' : ''}">${u.opts
        .map((o, i) => `<button type="button" class="kq-opt${u.sel === i ? ' is-sel' : ''}" data-pick="${i}" style="--oc:${o.c ?? CHOICE_COL[i % CHOICE_COL.length]}" ${o.off ? 'disabled' : ''}><b>${i + 1}</b><span>${escH(o.t)}</span></button>`)
        .join('')}</div>${u.hint ? `<p class="kq-hint kq-hint--b">${escH(u.hint)}</p>` : ''}</div>`;
      for (const b of playEl.querySelectorAll<HTMLElement>('[data-pick]')) {
        b.addEventListener('click', () => {
          send({ t: 'pick', i: +b.dataset.pick! });
          vib(15);
          for (const o of playEl.querySelectorAll('.kq-opt')) o.classList.toggle('is-sel', o === b);
        });
      }
      return;
    }
    if (u.k === 'text') {
      playEl.innerHTML = `${head(u)}<form class="kq-text" data-txt><p class="kq-q">${escH(u.q)}</p><input type="text" name="v" maxlength="${u.max ?? 40}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="${escH(u.ph ?? '')}" /><button type="submit" class="pad-btn">${L('Kirim', 'Send')}</button>${u.sent ? `<p class="kq-sent">${L('Terkirim', 'Sent')}: <b>${escH(u.sent)}</b></p>` : ''}${u.hint ? `<p class="kq-hint kq-hint--b">${escH(u.hint)}</p>` : ''}</form>`;
      const f = playEl.querySelector<HTMLFormElement>('[data-txt]')!;
      const inp = f.querySelector<HTMLInputElement>('input')!;
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!v) return;
        send({ t: 'txt', v: v.slice(0, u.max ?? 40) });
        inp.value = '';
        vib(15);
      });
      setTimeout(() => inp.focus(), 50);
      return;
    }
    if (u.k === 'draw') {
      playEl.innerHTML = `${head(u)}<div class="kq-draw"><p class="kq-word">${L('Gambar', 'Draw')}: <b>${escH(u.word)}</b></p><canvas class="kq-canvas" data-cv></canvas>
        <div class="kq-tools"><div class="kq-colors">${DRAW_COLORS.map((c, i) => `<button type="button" data-col="${i}" style="--dc:${c}" aria-label="${c}" class="${i === 0 ? 'is-sel' : ''}"></button>`).join('')}</div>
        <div class="kq-sizes">${DRAW_W.map((w, i) => `<button type="button" data-w="${i}" class="${i === 1 ? 'is-sel' : ''}"><i style="width:${4 + w / 1.6}px;height:${4 + w / 1.6}px"></i></button>`).join('')}<button type="button" class="kq-clr" data-clr>${L('Hapus', 'Clear')}</button></div></div></div>`;
      wireDraw();
      return;
    }
    if (u.k === 'info') {
      playEl.innerHTML = `${head(u)}<div class="kq-info" data-tone="${u.tone ?? ''}"><p class="kq-title">${escH(u.title)}</p>${u.big ? `<p class="kq-bigw">${escH(u.big)}</p>` : ''}${u.text ? `<p class="kq-txt">${escH(u.text)}</p>` : ''}</div>`;
      return;
    }
    playEl.innerHTML = `${head(u)}<div class="kq-info"><p class="kq-txt">${escH(u.text)}</p></div>`;
  }

  function wireStick() {
    const zone = playEl.querySelector<HTMLElement>('[data-zone]')!;
    const base = playEl.querySelector<HTMLElement>('.kq-stick')!;
    const knob = playEl.querySelector<HTMLElement>('.kq-knob')!;
    let pid = -1, cx = 0, cy = 0;
    const R = 56;
    const set = (x: number, y: number) => {
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      stick.x = (dx * k) / R;
      stick.y = (dy * k) / R;
      pushStick();
    };
    zone.addEventListener('pointerdown', (e) => {
      if (pid !== -1) return;
      e.preventDefault();
      pid = e.pointerId;
      const r = zone.getBoundingClientRect();
      cx = e.clientX;
      cy = e.clientY;
      base.style.left = `${e.clientX - r.left}px`;
      base.style.top = `${e.clientY - r.top}px`;
      base.classList.add('is-on');
      try { zone.setPointerCapture(pid); } catch {}
      set(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === pid) set(e.clientX, e.clientY);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      knob.style.transform = '';
      base.classList.remove('is-on');
      stick.x = stick.y = 0;
      pushStick(true);
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    for (const b of playEl.querySelectorAll<HTMLElement>('[data-b]')) {
      const bit = +b.dataset.b!;
      const on = (e: PointerEvent) => {
        e.preventDefault();
        stick.b |= bit;
        b.classList.add('is-on');
        vib(10);
        pushStick(true);
        try { b.setPointerCapture(e.pointerId); } catch {}
      };
      const off = () => {
        if (!(stick.b & bit)) return;
        stick.b &= ~bit;
        b.classList.remove('is-on');
        pushStick(true);
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('lostpointercapture', off);
    }
  }

  function wireDraw() {
    const cv = playEl.querySelector<HTMLCanvasElement>('[data-cv]')!;
    const g = cv.getContext('2d')!;
    let col = 0, wi = 1;
    const fit = () => {
      const r = cv.getBoundingClientRect();
      const s = Math.min(r.width, r.height);
      cv.width = cv.height = Math.round(s * Math.min(2, devicePixelRatio || 1));
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
    };
    requestAnimationFrame(fit);
    let pid = -1, buf: number[] = [], start = 0, lastX = 0, lastY = 0, flushT = 0;
    const flush = () => {
      if (buf.length) send({ t: 'draw', c: col, w: wi, s: start, p: buf.splice(0) });
      start = 0;
    };
    const pt = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return [Math.max(0, Math.min(1000, Math.round(((e.clientX - r.left) / r.width) * 1000))), Math.max(0, Math.min(1000, Math.round(((e.clientY - r.top) / r.height) * 1000)))];
    };
    const drawSeg = (x0: number, y0: number, x1: number, y1: number) => {
      const k = cv.width / 1000;
      g.strokeStyle = DRAW_COLORS[col];
      g.lineWidth = DRAW_W[wi] * k * 1.0;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(x0 * k, y0 * k);
      g.lineTo(x1 * k, y1 * k);
      g.stroke();
    };
    cv.addEventListener('pointerdown', (e) => {
      if (pid !== -1) return;
      e.preventDefault();
      pid = e.pointerId;
      try { cv.setPointerCapture(pid); } catch {}
      flush();
      const [x, y] = pt(e);
      start = 1;
      buf.push(x, y);
      lastX = x;
      lastY = y;
      drawSeg(x, y, x + 0.1, y + 0.1);
      flushT = window.setInterval(flush, 70);
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const [x, y] = pt(e);
      if (Math.hypot(x - lastX, y - lastY) < 6) return;
      drawSeg(lastX, lastY, x, y);
      buf.push(x, y);
      lastX = x;
      lastY = y;
      if (buf.length > 160) flush();
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      clearInterval(flushT);
      flush();
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    for (const b of playEl.querySelectorAll<HTMLElement>('[data-col]')) b.addEventListener('click', () => {
      col = +b.dataset.col!;
      for (const o of playEl.querySelectorAll('[data-col]')) o.classList.toggle('is-sel', o === b);
    });
    for (const b of playEl.querySelectorAll<HTMLElement>('[data-w]')) b.addEventListener('click', () => {
      wi = +b.dataset.w!;
      for (const o of playEl.querySelectorAll('[data-w]')) o.classList.toggle('is-sel', o === b);
    });
    playEl.querySelector('[data-clr]')!.addEventListener('click', () => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
      send({ t: 'clr' });
      vib(20);
    });
  }

  playEl.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-act="pause"]')) send({ t: 'pause' });
  });

  // ------------------------------------------------------------------------------------------------ pesan
  type TI = { name: string; color: string };
  let team = 0;
  function renderTeams(teams: TI[] | null | undefined) {
    const box = root.querySelector<HTMLElement>('[data-kit-teams]');
    if (!box) return;
    box.hidden = !teams;
    if (!teams) return;
    for (const s of [0, 1]) {
      const b = $(`[data-pick="${s}"]`);
      b.style.setProperty('--tc', teams[s].color);
      b.querySelector('b')!.textContent = teams[s].name;
      b.setAttribute('aria-pressed', String(team === s));
    }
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
      if (m.g !== 'kit') {
        location.replace(`${PAD_PATH[(m.g === 'bola' || m.g === 'tenis' ? m.g : 'kart') as 'kart' | 'bola' | 'tenis']}?r=${code}`);
        return;
      }
      if (!joined) vib([70, 60, 70, 60, 160]);
      joined = true;
      lead = !!m.lead;
      root.style.setProperty('--pc', m.color);
      $('[data-me]').textContent = m.n ? `P${m.n}` : '—';
      $('[data-me-name]').textContent = m.name;
      $('[data-lead]').hidden = !m.lead;
      $('[data-notlead]').hidden = !!m.lead;
      for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
      const name = document.querySelector<HTMLElement>(`[data-kit-title]`);
      if (name && m.title) name.textContent = m.title;
      team = m.team === 1 ? 1 : 0;
      renderTeams(m.teams);
      return;
    }
    if (m.t === 'full') {
      party?.stop();
      vib([200, 100, 200]);
      err(L('Slot pemain penuh', 'Lobby is full'), EN ? `This game takes up to ${m.max} players. Wait until someone leaves, then try again.` : `Game ini maksimal ${m.max} pemain. Tunggu sampai ada yang keluar, lalu coba lagi.`);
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
      if (m.p === 'play' || m.p === 'pause') {
        if (root.dataset.view !== 'play') vib([100, 70, 200]);
        show('play');
        keepAwake(true);
        root.classList.toggle('is-paused', m.p === 'pause');
        if (!ui) render({ k: 'wait', text: L('Lihat layar utama', 'Watch the main screen') });
      } else if (m.p === 'results') {
        show('results');
        keepAwake(false);
        ui = null;
        uiKey = '';
        const r = m.res || {};
        $('[data-res-title]').textContent = r.title || '–';
        $('[data-res-score]').textContent = r.v || '';
        $('[data-res-goals]').textContent = r.wins ? L(`Total menang sesi ini: ${r.wins}`, `Wins this session: ${r.wins}`) : '';
        for (const el of root.querySelectorAll<HTMLElement>('[data-lead-only]')) el.hidden = !m.lead;
        vib(r.win ? [80, 60, 80, 60, 220] : 140);
      } else if (m.p === 'lobby') {
        show('wait');
        keepAwake(false);
        ui = null;
        uiKey = '';
        $('[data-wait-text]').textContent = L('Tunggu permainan dimulai. Kontrol muncul otomatis di HP ini.', 'Wait for the game to start. Your controls appear on this phone automatically.');
        if (!joined) hello();
      } else if (m.p === 'busy') {
        show('wait');
        $('[data-wait-text]').textContent = L('Permainan sedang berjalan. Kamu ikut di ronde berikutnya.', 'A game is in progress. You will join the next round.');
      } else if (m.p === 'closed') {
        status.textContent = L('Layar game ditutup.', 'The game screen was closed.');
        show('wait');
      }
      return;
    }
    if (m.t === 'ui' && m.ui) {
      if (root.dataset.view !== 'play' && root.dataset.view !== 'results') show('play');
      render(m.ui as PadUI);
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
    $('[data-wait-text]').textContent = L('Menyambung ke layar…', 'Connecting to the screen…');
    status.textContent = L('Menyambung…', 'Connecting…');
    history.replaceState(null, '', `${PAD_PATH.kit}?r=${code}`);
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
        if (why === 'nohost') err(L('Layar tidak ditemukan', 'Screen not found'), EN ? `There is no game screen with code ${code}. Make sure the game page is still open on the laptop and the code matches.` : `Tidak ada layar game dengan kode ${code}. Pastikan halaman game masih terbuka di laptop dan kodenya sama.`);
        else if (why === 'full') err(L('Ruang penuh', 'Room full'), L('Terlalu banyak HP tersambung ke layar ini.', 'Too many phones are connected to this screen.'));
      },
    });
  });

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const pk = t.closest<HTMLElement>('[data-kit-teams] [data-pick]');
    if (pk) {
      team = +pk.dataset.pick! === 1 ? 1 : 0;
      send({ t: 'team', v: team });
      for (const b of root.querySelectorAll<HTMLElement>('[data-kit-teams] [data-pick]')) b.setAttribute('aria-pressed', String(+b.dataset.pick! === team));
      vib(10);
      return;
    }
    const a = t.closest<HTMLElement>('[data-act]');
    if (!a || playEl.contains(a)) return;
    const act = a.dataset.act;
    if (act === 'start' || act === 'again') send({ t: 'start' });
    else if (act === 'lobby') send({ t: 'lobby' });
    else if (act === 'leave') {
      send({ t: 'bye' });
      setTimeout(() => party?.stop(), 150);
      joined = false;
      show('join');
    } else if (act === 'retry') show('join');
  });

  void lead;
  show('join');
}
