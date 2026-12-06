// Suara Sepak Bola Gaspol, disintesis WebAudio tanpa file: dengung penonton yang naik-turun mengikuti serangan,
// sorakan gol, "ooh" saat peluang gagal, tepuk tangan berirama, peluit wasit, tendangan, tiang, jaring, dan tekel.

export class BolaAudio {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private crowdG!: GainNode;
  private crowdF!: BiquadFilterNode;
  private roarG!: GainNode;
  private clapT = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noise.getChannelData(ch);
      let b = 0;
      for (let i = 0; i < len; i++) {
        // derau merah muda kasar (lebih "ramai" dari derau putih)
        b = 0.97 * b + (Math.random() * 2 - 1) * 0.25;
        d[i] = b + (Math.random() * 2 - 1) * 0.15;
      }
    }
    // dengung penonton: derau tersaring, menyala terus
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.crowdF = c.createBiquadFilter();
    this.crowdF.type = 'bandpass';
    this.crowdF.frequency.value = 520;
    this.crowdF.Q.value = 0.6;
    this.crowdG = c.createGain();
    this.crowdG.gain.value = 0;
    src.connect(this.crowdF).connect(this.crowdG).connect(this.master);
    src.start();
    // sorakan (lapisan kedua, lebih terang)
    const src2 = c.createBufferSource();
    src2.buffer = this.noise;
    src2.loop = true;
    src2.playbackRate.value = 1.3;
    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1100;
    f2.Q.value = 0.5;
    this.roarG = c.createGain();
    this.roarG.gain.value = 0;
    src2.connect(f2).connect(this.roarG).connect(this.master);
    src2.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }

  /** Dipanggil tiap frame: excite 0..1 = seberapa dekat bola ke gawang / momen gol. */
  crowd(on: boolean, excite: number, dt: number) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.crowdG.gain.setTargetAtTime(on ? 0.16 + excite * 0.22 : 0.05, t, 0.4);
    this.crowdF.frequency.setTargetAtTime(480 + excite * 380, t, 0.5);
    this.roarG.gain.setTargetAtTime(on ? Math.max(0, excite - 0.55) * 0.9 : 0, t, 0.25);
    // tepuk tangan berirama sesekali
    if (on) {
      this.clapT -= dt;
      if (this.clapT <= 0) {
        this.clapT = 14 + Math.random() * 18;
        for (let i = 0; i < 9; i++) this.clap(t + i * (i % 3 === 2 ? 0.42 : 0.24), 0.07);
      }
    }
  }

  private clap(at: number, vol: number) {
    const c = this.ctx!;
    for (let k = 0; k < 6; k++) {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1400 + Math.random() * 900;
      f.Q.value = 1.2;
      const g = c.createGain();
      const t0 = at + Math.random() * 0.05;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.09);
      s.connect(f).connect(g).connect(this.master);
      s.start(t0, Math.random());
      s.stop(t0 + 0.12);
    }
  }

  private burst(freq: number, q: number, vol: number, dur: number, type: BiquadFilterType = 'bandpass', pan = 0, at = 0) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(f).connect(g).connect(p).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  private tone(freq: number, vol: number, dur: number, type: OscillatorType = 'sine', at = 0, slide = 0) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  whistle(kind: 'short' | 'long' | 'end') {
    const c = this.ctx;
    if (!c) return;
    const blasts = kind === 'short' ? [[0, 0.28]] : kind === 'long' ? [[0, 0.3], [0.42, 0.3], [0.84, 0.9]] : [[0, 0.35], [0.5, 0.35], [1.0, 1.3]];
    for (const [at, dur] of blasts) {
      const t = c.currentTime + at;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2650;
      const lfo = c.createOscillator();
      lfo.frequency.value = 34;
      const lg = c.createGain();
      lg.gain.value = 110;
      lfo.connect(lg).connect(o.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.setValueAtTime(0.16, t + dur - 0.05);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g).connect(this.master);
      o.start(t);
      lfo.start(t);
      o.stop(t + dur + 0.05);
      lfo.stop(t + dur + 0.05);
    }
  }

  kick(power: number, pan: number) {
    if (!this.ctx) return;
    this.tone(120 + power * 40, 0.25 + power * 0.35, 0.12, 'sine', 0, -60);
    this.burst(1800, 0.8, 0.12 + power * 0.25, 0.06, 'bandpass', pan * 0.6);
  }
  post() {
    if (!this.ctx) return;
    this.tone(1250, 0.22, 0.6, 'triangle');
    this.tone(1890, 0.12, 0.45, 'sine');
    this.oh(0.25);
  }
  net() {
    if (!this.ctx) return;
    this.burst(3200, 0.6, 0.18, 0.35, 'highpass');
  }
  tackle() {
    if (!this.ctx) return;
    this.burst(400, 0.7, 0.3, 0.14, 'lowpass');
  }
  save() {
    if (!this.ctx) return;
    this.burst(700, 0.8, 0.25, 0.1);
    this.oh(0.05);
  }
  /** "Ooh" penonton: derau dengan formant yang turun. */
  oh(at = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(520, t);
    f.frequency.linearRampToValueAtTime(380, t + 1.4);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + 1.7);
  }
  goal() {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 0.4;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.75, t + 0.3);
    g.gain.setValueAtTime(0.75, t + 2.2);
    g.gain.exponentialRampToValueAtTime(0.001, t + 5.5);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 5.6);
    for (let i = 0; i < 16; i++) this.clap(t + 1.2 + i * 0.2, 0.09);
    // klakson stadion
    this.tone(330, 0.12, 0.5, 'sawtooth', 0.15);
    this.tone(440, 0.1, 0.5, 'sawtooth', 0.15);
  }
  ui() {
    if (!this.ctx) return;
    this.tone(880, 0.08, 0.08, 'triangle');
  }
}
