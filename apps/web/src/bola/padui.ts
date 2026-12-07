// Gamepad sentuh Matchday Football (dipakai di HP lewat /pad-bola dan di layar sentuh "Main di HP ini").
// Jempol kiri: stik mengambang (muncul di titik sentuh), dorong penuh = lari cepat. Jempol kanan: empat tombol aksi
// dan dua tombol "bahu" yang berganti fungsi sesuai situasi, mengikuti tata letak stik game bola modern.
// Menyerang: UMPAN, TEMBAK, TEROBOSAN, LAMBUNG (semua tahan = bar tenaga, cincin di tombol), KONTROL (bola rapat),
// FINESSE (tahan sambil menembak = tembakan melengkung).
// Bertahan: TEKAN (tahan = menjaga jarak), TEKEL, GANTI pemain, SLIDING, JOCKEY (menghadap lawan), BANTU (rekan menekan).
import { EN } from '../lib/ui-lang';

export interface BolaPadState {
  x: number;
  y: number;
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
  /** tombol bahu kiri: kontrol rapat / jockey */
  j: boolean;
  /** tombol bahu kanan: finesse / rekan menekan */
  r: boolean;
  sprint: boolean;
}
type Key = 'a' | 'b' | 'c' | 'd' | 'j' | 'r';
const KEYS: Key[] = ['a', 'b', 'c', 'd', 'j', 'r'];

export interface BolaPadOpts {
  root: HTMLElement;
  onChange: (s: BolaPadState) => void;
  onPause?: () => void;
  /** HP sungguhan: getar saat tombol ditekan */
  haptics?: boolean;
}

const LABELS: Record<'att' | 'def', Record<Key, [string, string]>> = EN
  ? {
      att: {
        a: ['PASS', 'hold = harder'], b: ['SHOOT', 'hold = power'], c: ['THROUGH', 'into space'], d: ['LOB', 'cross'],
        j: ['CLOSE', 'tight ball'], r: ['FINESSE', 'curl shot'],
      },
      def: {
        a: ['CONTAIN', 'hold'], b: ['TACKLE', 'win ball'], c: ['SWITCH', 'player'], d: ['SLIDE', 'tackle'],
        j: ['JOCKEY', 'face rival'], r: ['HELP', 'mate press'],
      },
    }
  : {
      att: {
        a: ['UMPAN', 'tahan = kencang'], b: ['TEMBAK', 'tahan = keras'], c: ['TEROBOSAN', 'ke ruang'], d: ['LAMBUNG', 'umpan silang'],
        j: ['KONTROL', 'bola rapat'], r: ['FINESSE', 'melengkung'],
      },
      def: {
        a: ['TEKAN', 'tahan'], b: ['TEKEL', 'rebut bola'], c: ['GANTI', 'pemain'], d: ['SLIDING', 'tekel'],
        j: ['JOCKEY', 'hadap lawan'], r: ['BANTU', 'rekan menekan'],
      },
    };

export class BolaPadUI {
  state: BolaPadState = { x: 0, y: 0, a: false, b: false, c: false, d: false, j: false, r: false, sprint: false };
  el: HTMLElement;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private stickId = -1;
  private x0 = 0;
  private y0 = 0;
  private mode: 'att' | 'def' = 'att';
  private held: Record<string, number> = {};
  private raf = 0;
  private btn: Record<Key, HTMLElement>;

  constructor(private o: BolaPadOpts) {
    const el = (this.el = document.createElement('div'));
    el.className = 'bu';
    el.dataset.mode = 'att';
    el.innerHTML = `
      <div class="bu-left" data-zone>
        <div class="bu-stick"><span class="bu-run">${EN ? 'SPRINT' : 'LARI'}</span><div class="bu-knob"></div></div>
        <p class="bu-hint">${EN ? 'Slide your thumb to run · push to the edge = sprint' : 'Geser jempol untuk lari · dorong sampai ujung = sprint'}</p>
      </div>
      <div class="bu-top">
        <p class="bu-score"><i data-hc></i><b data-ha>${EN ? 'LFT' : 'KIR'}</b><span data-sc>0 - 0</span><b data-aa>${EN ? 'RGT' : 'KAN'}</b><i data-ac></i></p>
        <p class="bu-clock"><span data-clock>0'</span> <span class="bu-me" data-me></span></p>
      </div>
      <div class="bu-right">
        <button type="button" class="bu-sh bu-sh--j" data-b="j"><b></b><small></small></button>
        <button type="button" class="bu-sh bu-sh--r" data-b="r"><b></b><small></small></button>
        <button type="button" class="bu-btn bu-btn--c" data-b="c"><b></b><small></small></button>
        <button type="button" class="bu-btn bu-btn--d" data-b="d"><b></b><small></small></button>
        <button type="button" class="bu-btn bu-btn--a" data-b="a"><b></b><small></small></button>
        <button type="button" class="bu-btn bu-btn--b" data-b="b"><b></b><small></small></button>
      </div>
      <div class="bu-opts">${o.onPause ? `<button type="button" class="bu-opt" data-opt="pause" aria-label="${EN ? 'Pause' : 'Jeda'}">❚❚</button>` : ''}</div>`;
    o.root.appendChild(el);
    this.stick = el.querySelector('.bu-stick')!;
    this.knob = el.querySelector('.bu-knob')!;
    this.btn = Object.fromEntries(KEYS.map((k) => [k, el.querySelector<HTMLElement>(`[data-b="${k}"]`)!])) as Record<Key, HTMLElement>;
    this.labels();

    const zone = el.querySelector<HTMLElement>('[data-zone]')!;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== -1) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch {}
      const r = zone.getBoundingClientRect();
      this.x0 = e.clientX;
      this.y0 = e.clientY;
      this.stick.style.left = `${e.clientX - r.left}px`;
      this.stick.style.top = `${e.clientY - r.top}px`;
      this.stick.classList.add('is-on');
      this.moveStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.stick.classList.remove('is-on', 'is-run');
      this.knob.style.transform = '';
      this.set({ x: 0, y: 0, sprint: false });
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    for (const k of KEYS) {
      const b = this.btn[k];
      const down = (e: PointerEvent) => {
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch {}
        b.classList.add('is-on');
        this.held[k] = performance.now();
        if (o.haptics && navigator.vibrate) navigator.vibrate(8);
        this.set({ [k]: true } as Partial<BolaPadState>);
        this.tick();
      };
      const up = () => {
        if (!b.classList.contains('is-on')) return;
        b.classList.remove('is-on');
        b.style.removeProperty('--pw');
        delete this.held[k];
        this.set({ [k]: false } as Partial<BolaPadState>);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }
    el.querySelector('[data-opt="pause"]')?.addEventListener('click', () => o.onPause?.());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Animasi bar tenaga (cincin di tombol) selama tombol aksi ditahan saat menyerang (tampilan saja). */
  private tick() {
    cancelAnimationFrame(this.raf);
    const step = () => {
      const now = performance.now();
      let any = false;
      if (this.mode === 'att') {
        for (const k of ['a', 'b', 'c', 'd'] as const) {
          if (this.held[k] === undefined) continue;
          this.btn[k].style.setProperty('--pw', String(Math.min(1, (now - this.held[k]) / (k === 'b' ? 900 : 800))));
          any = true;
        }
      }
      if (any) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private moveStick(cx: number, cy: number) {
    let dx = cx - this.x0, dy = cy - this.y0;
    const max = 62;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      // stik ikut bergeser bila jempol terus menjauh (tidak "mentok")
      const k = (d - max) / d;
      this.x0 += dx * k;
      this.y0 += dy * k;
      const r = this.stick.parentElement!.getBoundingClientRect();
      this.stick.style.left = `${this.x0 - r.left}px`;
      this.stick.style.top = `${this.y0 - r.top}px`;
      dx = cx - this.x0;
      dy = cy - this.y0;
    }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    let x = dx / 56, y = dy / 56;
    const m = Math.hypot(x, y);
    if (m < 0.14) x = y = 0;
    else if (m > 1) { x /= m; y /= m; }
    const sprint = m > 0.97;
    this.stick.classList.toggle('is-run', sprint);
    this.set({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, sprint });
  }

  private set(p: Partial<BolaPadState>) {
    const s = this.state as unknown as Record<string, unknown>;
    let ch = false;
    for (const k of Object.keys(p)) {
      if (s[k] !== (p as Record<string, unknown>)[k]) {
        s[k] = (p as Record<string, unknown>)[k];
        ch = true;
      }
    }
    if (ch) this.o.onChange({ ...this.state });
  }

  private labels() {
    const L = LABELS[this.mode];
    for (const k of KEYS) {
      this.btn[k].querySelector('b')!.textContent = L[k][0];
      this.btn[k].querySelector('small')!.textContent = L[k][1];
    }
  }

  setMode(attack: boolean) {
    const m = attack ? 'att' : 'def';
    if (m === this.mode) return;
    this.mode = m;
    this.el.dataset.mode = m;
    this.labels();
  }

  setInfo(i: { h: string; a: string; hc: string; ac: string; s: string; c: string; me?: string }) {
    const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    q('[data-ha]').textContent = i.h;
    q('[data-aa]').textContent = i.a;
    q('[data-hc]').style.background = i.hc;
    q('[data-ac]').style.background = i.ac;
    q('[data-sc]').textContent = i.s;
    q('[data-clock]').textContent = i.c;
    if (i.me !== undefined) q('[data-me]').textContent = i.me;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.el.remove();
  }
}
