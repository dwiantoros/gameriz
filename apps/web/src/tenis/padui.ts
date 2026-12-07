// Kontrol Center Court Tennis di HP (/pad-tenis) dan di layar sentuh ("Main di layar ini").
//  - Mode "ayun": HP dipegang seperti raket. Sensor gerak (giroskop + akselerometer) mendeteksi ayunan; kerasnya
//    ayunan = tenaga pukulan. Tahan tombol LOB atau SLICE di layar sambil mengayun untuk mengganti jenis pukulan.
//  - Mode "geser": usap layar untuk memukul. Usap ke atas = topspin, ke bawah = slice, miring = arah bola,
//    makin cepat makin keras. Ketuk = pukulan biasa. Tombol LOB = lob.
import { L } from '../lib/ui-lang';

export type PadMode = 'motion' | 'touch';

export interface TenisPadOpts {
  root: HTMLElement;
  mode: PadMode;
  /** 1 = lebih peka (ayunan kecil sudah terbaca) */
  sens?: number;
  onSwing: (pow: number, kind: number, aim: number) => void;
  onPause?: () => void;
  haptics?: boolean;
}

export const KIND = { drive: 0, slice: 1, lob: 2 } as const;

export class TenisPadUI {
  el: HTMLElement;
  private zone: HTMLElement;
  private meter: HTMLElement;
  private cueEl: HTMLElement;
  private held = { lob: false, slice: false };
  private armed = false;
  private peak = 0;
  private t0 = 0;
  private last = 0;
  private motionSeen = false;
  private onMotion = (e: DeviceMotionEvent) => this.motion(e);
  private down: { id: number; x: number; y: number; t: number; fired: boolean } | null = null;
  private meterV = 0;
  private raf = 0;

  constructor(private o: TenisPadOpts) {
    const el = (this.el = document.createElement('div'));
    el.className = 'tu';
    el.dataset.mode = o.mode;
    el.innerHTML = `
      <div class="tu-top">
        <p class="tu-score" data-sc>–</p>
        ${o.onPause ? `<button type="button" class="bu-opt tu-pause" data-opt="pause" aria-label="${L('Jeda', 'Pause')}">❚❚</button>` : ''}
      </div>
      <div class="tu-zone" data-zone>
        <div class="tu-racket" aria-hidden="true"><i></i></div>
        <p class="tu-cue" data-cue>${L('Siap', 'Ready')}</p>
        <div class="tu-meter" aria-hidden="true"><i></i></div>
        <p class="tu-how">${o.mode === 'motion' ? L('Pegang HP seperti raket, lalu ayunkan', 'Hold the phone like a racket, then swing') : L('Usap layar untuk memukul · ke atas = topspin · ke bawah = slice · miring = arah', 'Swipe to hit · up = topspin · down = slice · angle = direction')}</p>
      </div>
      <div class="tu-mods">
        <button type="button" class="tu-mod tu-mod--lob" data-k="lob"><b>LOB</b><small>${o.mode === 'motion' ? L('tahan + ayun', 'hold + swing') : L('ketuk', 'tap')}</small></button>
        ${o.mode === 'motion' ? `<button type="button" class="tu-mod tu-mod--slice" data-k="slice"><b>SLICE</b><small>${L('tahan + ayun', 'hold + swing')}</small></button>` : ''}
      </div>`;
    o.root.appendChild(el);
    this.zone = el.querySelector('[data-zone]')!;
    this.meter = el.querySelector('.tu-meter i')!;
    this.cueEl = el.querySelector('[data-cue]')!;

    for (const b of el.querySelectorAll<HTMLElement>('[data-k]')) {
      const k = b.dataset.k as 'lob' | 'slice';
      const on = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (o.mode === 'touch') {
          this.fire(0.6, KIND.lob, NaN);
          b.classList.add('is-on');
          setTimeout(() => b.classList.remove('is-on'), 160);
          return;
        }
        this.held[k] = true;
        b.classList.add('is-on');
        try { b.setPointerCapture(e.pointerId); } catch {}
      };
      const off = () => {
        if (o.mode === 'touch') return;
        this.held[k] = false;
        b.classList.remove('is-on');
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('lostpointercapture', off);
    }
    if (o.mode === 'motion') {
      addEventListener('devicemotion', this.onMotion);
      // ketuk layar = cadangan bila sensor tidak terbaca
      this.zone.addEventListener('pointerdown', (e) => {
        if (this.motionSeen) return;
        e.preventDefault();
        this.fire(0.6, this.kindNow(), NaN);
      });
    } else this.touchSetup();
    el.querySelector('[data-opt="pause"]')?.addEventListener('click', () => o.onPause?.());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    const tick = () => {
      this.meterV *= 0.86;
      this.meter.style.transform = `scaleX(${Math.min(1, this.meterV).toFixed(3)})`;
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** apakah sensor gerak benar-benar mengirim data */
  get hasMotion() {
    return this.motionSeen;
  }

  private kindNow() {
    return this.held.lob ? KIND.lob : this.held.slice ? KIND.slice : KIND.drive;
  }

  private motion(e: DeviceMotionEvent) {
    const rr = e.rotationRate;
    const w = rr ? Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0) : 0;
    let a = 0;
    if (e.acceleration && e.acceleration.x !== null) a = Math.hypot(e.acceleration.x || 0, e.acceleration.y || 0, e.acceleration.z || 0);
    else if (e.accelerationIncludingGravity) {
      const g = e.accelerationIncludingGravity;
      a = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.81);
    }
    if (w > 0 || a > 0) this.motionSeen = true;
    const score = Math.max(w / 820, a / 26);
    this.meterV = Math.max(this.meterV, score);
    const th = this.o.sens ? 0.3 : 0.44;
    const now = performance.now();
    if (!this.armed) {
      if (score > th && now - this.last > 430) {
        this.armed = true;
        this.peak = score;
        this.t0 = now;
      }
      return;
    }
    this.peak = Math.max(this.peak, score);
    if (now - this.t0 >= 70) {
      this.armed = false;
      this.last = now;
      const pow = Math.max(0.3, Math.min(1, 0.32 + ((this.peak - th) / (1.35 - th)) * 0.68));
      this.fire(pow, this.kindNow(), NaN);
    }
  }

  private touchSetup() {
    const z = this.zone;
    z.addEventListener('pointerdown', (e) => {
      if (this.down) return;
      e.preventDefault();
      this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), fired: false };
      try { z.setPointerCapture(e.pointerId); } catch {}
    });
    z.addEventListener('pointermove', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId || d.fired) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y, dist = Math.hypot(dx, dy);
      if (dist < 34) return;
      d.fired = true;
      const dt = Math.max(16, performance.now() - d.t);
      const v = dist / dt; // px/ms
      const pow = Math.max(0.35, Math.min(1, 0.3 + (v - 0.35) / 2.0));
      const kind = dy > 0 && Math.abs(dy) > Math.abs(dx) * 0.6 ? KIND.slice : KIND.drive;
      const aim = Math.abs(dx) > dist * 0.4 ? Math.max(-1, Math.min(1, (dx / dist) * 1.4)) : NaN;
      this.fire(pow, kind, aim);
    });
    const end = (e: PointerEvent) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      this.down = null;
      if (!d.fired && performance.now() - d.t < 400) this.fire(0.6, KIND.drive, NaN);
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
  }

  private fire(pow: number, kind: number, aim: number) {
    this.o.onSwing(pow, kind, aim);
    if (this.o.haptics && navigator.vibrate) navigator.vibrate(12);
    this.zone.classList.remove('is-hit');
    void this.zone.offsetWidth;
    this.zone.classList.add('is-hit');
    this.meterV = Math.max(this.meterV, pow);
  }

  /** petunjuk konteks dari layar: hot = giliran kamu memukul */
  setCue(text: string, hot: boolean) {
    this.cueEl.textContent = text;
    this.el.classList.toggle('is-hot', hot);
  }

  setScore(text: string) {
    this.el.querySelector('[data-sc]')!.textContent = text;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    removeEventListener('devicemotion', this.onMotion);
    this.el.remove();
  }
}

/** iOS 13+: izin sensor gerak harus diminta dari ketukan pengguna. */
export async function askMotion(): Promise<boolean> {
  const D = (window as any).DeviceMotionEvent;
  if (!D) return false;
  if (typeof D.requestPermission === 'function') {
    try {
      return (await D.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}
