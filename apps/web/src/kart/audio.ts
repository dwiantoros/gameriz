// Suara sintetis (WebAudio, tanpa file): mesin per pemain manusia (panning kiri/kanan di layar terbagi), efek item,
// turbo, tabrakan, hitung mundur, dan musik latar sederhana yang dijadwalkan di depan (lookahead) agar tidak tersendat.

type Sfx = 'count' | 'go' | 'item' | 'tick' | 'boost' | 'hit' | 'boom' | 'shield' | 'wall' | 'lap' | 'final' | 'finish' | 'drift' | 'launch' | 'pop' | 'land';

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  muted = false;
  private engines: { osc: OscillatorNode; sub: OscillatorNode; g: GainNode; f: BiquadFilterNode; pan: StereoPannerNode }[] = [];
  private musicOn = false;
  private nextNote = 0;
  private step = 0;
  private timer = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.musicBus = c.createGain();
    this.musicBus.gain.value = 0.22;
    this.musicBus.connect(this.master);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  /** Siapkan n mesin (satu per pemain manusia), dengan panning sesuai posisi layar. */
  setEngines(pans: number[]) {
    if (!this.ctx) return;
    for (const e of this.engines) {
      try { e.osc.stop(); e.sub.stop(); } catch {}
      e.g.disconnect();
    }
    this.engines = pans.map((p) => {
      const c = this.ctx!;
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      const sub = c.createOscillator();
      sub.type = 'square';
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      f.Q.value = 2;
      const g = c.createGain();
      g.gain.value = 0;
      const pan = c.createStereoPanner();
      pan.pan.value = p;
      const sg = c.createGain();
      sg.gain.value = 0.5;
      osc.connect(f);
      sub.connect(sg).connect(f);
      f.connect(g).connect(pan).connect(this.sfxBus);
      osc.start();
      sub.start();
      return { osc, sub, g, f, pan };
    });
  }

  engine(k: number, speed: number, gas: boolean, boost: boolean, on: boolean) {
    const e = this.engines[k];
    if (!e || !this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.engines.length;
    const base = 48 + Math.abs(speed) * 3.4 + (boost ? 26 : 0) + (gas ? 6 : 0);
    e.osc.frequency.setTargetAtTime(base, t, 0.06);
    e.sub.frequency.setTargetAtTime(base / 2, t, 0.06);
    e.f.frequency.setTargetAtTime(500 + Math.abs(speed) * 40 + (boost ? 900 : 0), t, 0.08);
    e.g.gain.setTargetAtTime(on ? (0.05 + (gas ? 0.04 : 0) + (boost ? 0.03 : 0)) / Math.sqrt(n) : 0, t, 0.1);
  }

  stopEngines() {
    if (!this.ctx) return;
    for (const e of this.engines) e.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0, pan = 0) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out: AudioNode = g;
    if (pan) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      out = p;
    }
    o.connect(g);
    out.connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = 'lowpass', at = 0, pan = 0) {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  sfx(name: Sfx, pan = 0) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'count': this.tone('square', 440, 440, 0.22, 0.12); break;
      case 'go': this.tone('square', 880, 880, 0.5, 0.13); this.tone('sawtooth', 440, 880, 0.4, 0.05); break;
      case 'item': [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.12, i * 0.06, pan)); break;
      case 'tick': this.tone('square', 1200, 1100, 0.03, 0.04, 0, pan); break;
      case 'boost': this.burst(0.6, 0.35, 600, 3000, 'bandpass', 0, pan); this.tone('sawtooth', 200, 700, 0.5, 0.06, 0, pan); break;
      case 'drift': this.tone('triangle', 900, 1400, 0.12, 0.08, 0, pan); break;
      case 'hit': this.burst(0.35, 0.5, 2000, 200, 'lowpass', 0, pan); this.tone('square', 300, 60, 0.4, 0.1, 0, pan); break;
      case 'boom': this.burst(1.1, 0.8, 1600, 60, 'lowpass', 0, pan); this.tone('sine', 120, 30, 0.8, 0.35, 0, pan); break;
      case 'shield': this.tone('sine', 300, 1200, 0.35, 0.1, 0, pan); break;
      case 'pop': this.tone('sine', 1200, 200, 0.25, 0.12, 0, pan); this.burst(0.15, 0.2, 4000, 800, 'highpass', 0, pan); break;
      case 'wall': this.burst(0.18, 0.35, 900, 120, 'lowpass', 0, pan); break;
      case 'land': this.burst(0.12, 0.25, 500, 80, 'lowpass', 0, pan); break;
      case 'launch': this.burst(0.5, 0.3, 300, 2500, 'bandpass', 0, pan); break;
      case 'lap': [784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.14, i * 0.12, pan)); break;
      case 'final': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.16, 0.08, i * 0.09)); break;
      case 'finish': [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.14, i * 0.13)); break;
    }
  }

  // ------------------------------------------------------------------ musik: bass + arpeggio + hi-hat, 132 BPM
  music(on: boolean) {
    if (!this.ctx) return;
    if (on === this.musicOn) return;
    this.musicOn = on;
    clearInterval(this.timer);
    if (!on) return;
    this.nextNote = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  private schedule() {
    const c = this.ctx!;
    const spb = 60 / 132 / 4; // detik per not 1/16
    const prog = [[45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [40, 52, 55, 59]]; // Am F G Em
    while (this.nextNote < c.currentTime + 0.15) {
      const t = this.nextNote;
      const bar = Math.floor(this.step / 16) % 4;
      const s = this.step % 16;
      const ch = prog[bar];
      const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
      if (s % 2 === 0) this.note('sawtooth', hz(ch[0] - (s % 4 === 2 ? 0 : 12)), t, spb * 1.6, 0.16, 500);
      if (s % 2 === 1 || s % 4 === 0) this.note('square', hz(ch[1 + ((s >> 1) % 3)] + 12), t, spb * 0.9, 0.05, 2200);
      if (s % 4 === 2) this.hat(t);
      if (s % 8 === 0) this.kick(t);
      if (s % 8 === 4) this.snare(t);
      this.nextNote += spb;
      this.step++;
    }
  }

  private note(type: OscillatorType, f: number, t: number, dur: number, vol: number, cut: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = cut;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hat(t: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(this.musicBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 0.06);
  }

  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.22);
  }

  private snare(t: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    s.connect(f).connect(g).connect(this.musicBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 0.16);
  }
}
