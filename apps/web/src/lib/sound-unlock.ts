// Membuka audio game "party" (Turbo Kart, Matchday Football, Center Court Tennis).
// Browser hanya mengizinkan AudioContext berbunyi setelah interaksi langsung di halaman itu (klik, sentuh, tombol
// keyboard; tombol stik dan pesan dari HP tidak dihitung). Di game ini pemain sering bergabung dan memulai dari HP,
// jadi audio yang dibuat dari pesan jaringan tetap "suspended" dan layar PC diam. Modul ini:
//  - membuka audio pada interaksi pertama apa pun di halaman;
//  - selama audio masih terkunci (dan tidak di-mute), menampilkan tombol "Nyalakan suara" di layar game.
import { L } from './ui-lang';

interface GameAudio {
  ctx: AudioContext | null;
  muted: boolean;
  init(): void;
}

export function soundUnlock(screen: HTMLElement, audio: GameAudio) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'kp-unmute';
  btn.hidden = true;
  btn.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>' +
    '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' +
    `<span>${L('Klik untuk menyalakan suara', 'Click to turn on sound')}</span>`;
  screen.appendChild(btn);

  const locked = () => !audio.muted && (!audio.ctx || audio.ctx.state !== 'running');
  let watched: AudioContext | null = null;
  const update = () => {
    if (audio.ctx && audio.ctx !== watched) {
      watched = audio.ctx;
      watched.addEventListener('statechange', update);
    }
    btn.hidden = !locked();
  };
  const unlock = () => {
    audio.init();
    // resume() selesai sedikit setelah gestur; periksa lagi sesudahnya.
    audio.ctx?.resume().then(update, update);
    update();
  };

  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { capture: true, passive: true });
  btn.addEventListener('click', unlock);
  // Audio bisa dibuat belakangan (pemain bergabung dari HP), dan mute bisa diubah: cek ringan tiap detik.
  setInterval(update, 1000);
  update();
}
