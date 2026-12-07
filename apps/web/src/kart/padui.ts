// Gamepad layar sentuh: dipakai di halaman /pad (HP sebagai stik untuk layar laptop) dan saat bermain langsung di HP.
// Mode "Sentuh": sisi kiri = stik geser kiri/kanan (analog), kanan = DRIFT, ITEM, REM. Mode "Miring": setir dengan
// memiringkan HP (sensor gerak), kiri = ITEM, kanan = DRIFT + REM. Gas otomatis; tahan REM untuk mengerem/mundur.
import { ITEM_ICON, ROULETTE } from './icons';
import type { ItemId } from './race';
import { L } from '../lib/ui-lang';

export interface PadState {
  steer: number;
  gas: boolean;
  brake: boolean;
  drift: boolean;
  item: boolean;
}

export interface PadUIOpts {
  root: HTMLElement;
  onChange: (s: PadState) => void;
  onPause?: () => void;
  /** Tampilkan tombol jeda. */
  pause?: boolean;
}

const MODE_KEY = 'gz-kart-steer';

export class PadUI {
  el: HTMLElement;
  state: PadState = { steer: 0, gas: true, brake: false, drift: false, item: false };
  mode: 'touch' | 'tilt' = 'touch';
  private knob: HTMLElement;
  private stick: HTMLElement;
  private wheel: HTMLElement;
  private itemEl: HTMLElement;
  private placeEl: HTMLElement;
  private lapEl: HTMLElement;
  private stickId = -1;
  private x0 = 0;
  private neutral: number | null = null;
  private tiltSteer = 0;
  private rollT = 0;
  private onMotion = (e: DeviceMotionEvent) => this.motion(e);

  constructor(private o: PadUIOpts) {
    const el = (this.el = document.createElement('div'));
    el.className = 'pu';
    el.innerHTML = `
      <div class="pu-left" data-zone>
        <div class="pu-stick" data-stick><div class="pu-knob" data-knob></div></div>
        <div class="pu-wheel" data-wheel><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="6"/><circle cx="32" cy="32" r="6" fill="currentColor"/><path d="M8 30h18M38 30h18M32 38v20" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg></div>
        <button type="button" class="pu-btn pu-btn--item pu-btn--big" data-b="item" data-tilt-only>ITEM</button>
        <span class="pu-hint" data-hint>${L('Geser kiri / kanan untuk belok', 'Slide left / right to steer')}</span>
      </div>
      <div class="pu-mid">
        <p class="pu-info"><b data-place>–</b><span data-lap></span></p>
        <div class="pu-item" data-item></div>
        <div class="pu-opts">
          <button type="button" class="pu-opt" data-opt="mode">${L('Stir: Sentuh', 'Steer: Touch')}</button>
          ${o.pause ? `<button type="button" class="pu-opt" data-opt="pause" aria-label="${L('Jeda', 'Pause')}">❚❚</button>` : ''}
        </div>
      </div>
      <div class="pu-right">
        <button type="button" class="pu-btn pu-btn--item" data-b="item" data-touch-only>ITEM</button>
        <button type="button" class="pu-btn pu-btn--drift" data-b="drift">DRIFT</button>
        <button type="button" class="pu-btn pu-btn--brake" data-b="brake">${L('REM', 'BRAKE')}</button>
      </div>`;
    o.root.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    this.knob = q('[data-knob]');
    this.stick = q('[data-stick]');
    this.wheel = q('[data-wheel]');
    this.itemEl = q('[data-item]');
    this.placeEl = q('[data-place]');
    this.lapEl = q('[data-lap]');

    for (const b of el.querySelectorAll<HTMLElement>('[data-b]')) {
      const key = b.dataset.b as 'item' | 'drift' | 'brake';
      const down = (e: PointerEvent) => {
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch {}
        b.classList.add('is-on');
        this.set({ [key]: true } as Partial<PadState>);
        if (navigator.vibrate) navigator.vibrate(8);
      };
      const up = () => {
        b.classList.remove('is-on');
        this.set({ [key]: false } as Partial<PadState>);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }

    const zone = q('[data-zone]');
    zone.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'touch' || (e.target as HTMLElement).closest('[data-b]')) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch {}
      const r = zone.getBoundingClientRect();
      this.x0 = e.clientX;
      this.stick.style.left = `${e.clientX - r.left}px`;
      this.stick.style.top = `${e.clientY - r.top}px`;
      this.stick.classList.add('is-on');
      this.moveStick(e.clientX);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.stick.classList.remove('is-on');
      this.knob.style.transform = '';
      this.set({ steer: 0 });
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    q('[data-opt="mode"]').addEventListener('click', () => this.setMode(this.mode === 'touch' ? 'tilt' : 'touch', true));
    el.querySelector('[data-opt="pause"]')?.addEventListener('click', () => o.onPause?.());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    let saved: string | null = null;
    try { saved = localStorage.getItem(MODE_KEY); } catch {}
    this.setMode(saved === 'tilt' && !needsPermission() ? 'tilt' : 'touch', false);
  }

  private moveStick(x: number) {
    const dx = Math.max(-64, Math.min(64, x - this.x0));
    this.knob.style.transform = `translateX(${dx}px)`;
    let s = dx / 58;
    if (Math.abs(s) < 0.08) s = 0;
    this.set({ steer: Math.max(-1, Math.min(1, s)) });
  }

  private set(p: Partial<PadState>) {
    const s = this.state;
    let ch = false;
    for (const k of Object.keys(p) as (keyof PadState)[]) {
      if (s[k] !== p[k]) {
        (s as any)[k] = p[k];
        ch = true;
      }
    }
    if (ch) this.o.onChange({ ...s });
  }

  async setMode(m: 'touch' | 'tilt', user: boolean) {
    if (m === 'tilt') {
      const DM = (window as any).DeviceMotionEvent;
      if (!DM) {
        if (user) alert(L('HP ini tidak punya sensor gerak. Pakai stir sentuh.', 'This phone has no motion sensor. Use touch steering.'));
        return;
      }
      if (typeof DM.requestPermission === 'function') {
        try {
          const r = await DM.requestPermission();
          if (r !== 'granted') return;
        } catch {
          return;
        }
      }
      this.neutral = null;
      window.addEventListener('devicemotion', this.onMotion);
    } else {
      window.removeEventListener('devicemotion', this.onMotion);
      this.set({ steer: 0 });
    }
    this.mode = m;
    this.el.dataset.mode = m;
    (this.el.querySelector('[data-opt="mode"]') as HTMLElement).textContent = m === 'tilt' ? L('Stir: Miring', 'Steer: Tilt') : L('Stir: Sentuh', 'Steer: Touch');
    (this.el.querySelector('[data-hint]') as HTMLElement).textContent = m === 'tilt' ? L('Miringkan HP seperti setir', 'Tilt the phone like a steering wheel') : L('Geser kiri / kanan untuk belok', 'Slide left / right to steer');
    try { localStorage.setItem(MODE_KEY, m); } catch {}
  }

  private motion(e: DeviceMotionEvent) {
    const g = e.accelerationIncludingGravity;
    if (!g || g.x === null || g.y === null) return;
    const ang = ((screen.orientation?.angle ?? (window as any).orientation ?? 0) * Math.PI) / 180;
    const sx = g.x! * Math.cos(ang) + g.y! * Math.sin(ang);
    const sy = -g.x! * Math.sin(ang) + g.y! * Math.cos(ang);
    const a = Math.atan2(sx, sy);
    if (this.neutral === null) this.neutral = a;
    let d = a - this.neutral;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // ±28° = belok penuh
    let s = -d / 0.49;
    if (Math.abs(s) < 0.06) s = 0;
    s = Math.max(-1, Math.min(1, s));
    this.tiltSteer += (s - this.tiltSteer) * 0.5;
    this.wheel.style.transform = `rotate(${(this.tiltSteer * 60).toFixed(1)}deg)`;
    this.set({ steer: Math.round(this.tiltSteer * 50) / 50 });
  }

  /** Posisi setir lurus = posisi HP sekarang. */
  recenter() {
    this.neutral = null;
  }

  setInfo(place: number, total: number, lap: number, laps: number) {
    this.placeEl.textContent = place ? String(place) : '–';
    this.placeEl.dataset.total = total ? `/${total}` : '';
    this.lapEl.textContent = laps ? `${L('Putaran', 'Lap')} ${Math.min(lap, laps)}/${laps}` : '';
  }

  setItem(id: ItemId | null, rolling: boolean) {
    clearInterval(this.rollT);
    if (rolling) {
      let n = 0;
      this.itemEl.classList.add('is-roll');
      this.rollT = window.setInterval(() => (this.itemEl.innerHTML = ITEM_ICON[ROULETTE[n++ % ROULETTE.length]]), 90);
      return;
    }
    this.itemEl.classList.remove('is-roll');
    this.itemEl.innerHTML = id ? ITEM_ICON[id] : '';
  }

  destroy() {
    window.removeEventListener('devicemotion', this.onMotion);
    clearInterval(this.rollT);
    this.el.remove();
  }
}

function needsPermission() {
  const DM = (window as any).DeviceMotionEvent;
  return !!DM && typeof DM.requestPermission === 'function';
}
