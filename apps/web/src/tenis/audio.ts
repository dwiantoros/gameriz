// Suara Center Court Tennis, disintesis WebAudio tanpa file: bunyi "pok" raket (makin keras makin tajam), pantulan bola,
// bola kena net, gumam penonton, tepuk tangan setelah poin, "ooh" saat bola nyaris masuk, plus panggilan wasit
// berbahasa Inggris lewat speechSynthesis bawaan browser (bila tersedia).

export class TenisAudio {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private crowdG!: GainNode;
  private voice: SpeechSynthesisVoice | null = null;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = 0.96 * b + (Math.random() * 2 - 1) * 0.3;
      d[i] = b + (Math.random() * 2 - 1) * 0.12;
    }
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 480;
    f.Q.value = 0.5;
    this.crowdG = c.createGain();
    this.crowdG.gain.value = 0;
    src.connect(f).connect(this.crowdG).connect(this.master);
    src.start();
    this.pickVoice();
    speechSynthesis?.addEventListener?.('voiceschanged', () => this.pickVoice());
  }

  private pickVoice() {
    try {
      const vs = speechSynthesis.getVoices();
      this.voice = vs.find((v) => /en-GB/i.test(v.lang) && /male|daniel|george|ryan/i.test(v.name)) || vs.find((v) => /en-GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
    } catch {
      this.voice = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    if (m) try { speechSynthesis.cancel(); } catch {}
  }

  /** gumam penonton: rendah saat reli, hening saat servis */
  crowd(on: boolean, level: number, dt: number) {
    if (!this.ctx) return;
    const want = on ? 0.05 + level * 0.12 : 0.03;
    const g = this.crowdG.gain;
    g.value += (want - g.value) * Math.min(1, dt * 2);
  }

  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, to = 0) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** raket kena bola: kmh menentukan ketajaman */
  hit(kmh: number) {
    const k = Math.min(1, kmh / 170);
    this.tone(520 + k * 380, 0.07, 0.35 + k * 0.35, 'triangle', 0, 260);
    this.burst(0.05, 2400 + k * 1800, 1.2, 0.35 + k * 0.4);
    this.tone(180, 0.09, 0.25, 'sine', 0, 110);
  }

  bounce(speed: number) {
    const v = Math.min(1, speed / 30);
    this.tone(240 + v * 120, 0.05, 0.12 + v * 0.22, 'sine', 0, 130);
    this.burst(0.04, 900, 1, 0.08 + v * 0.12);
  }

  net() {
    this.burst(0.18, 300, 0.7, 0.5, 'lowpass');
    this.tone(90, 0.2, 0.3, 'sine', 0, 60);
  }

  /** tepuk tangan penonton */
  applause(level: number) {
    const n = Math.round(14 + level * 30);
    for (let i = 0; i < n; i++) this.burst(0.03, 1500 + Math.random() * 1800, 2, 0.06 + Math.random() * 0.08 * (0.5 + level), 'bandpass', Math.random() * (0.9 + level * 1.4));
  }

  oh() {
    const c = this.ctx;
    if (!c || this.muted) return;
    this.burst(0.9, 420, 0.8, 0.22, 'bandpass');
  }

  ui() {
    this.tone(880, 0.05, 0.12, 'square');
  }

  /** panggilan wasit (Inggris) */
  call(text: string) {
    if (this.muted || !text || typeof speechSynthesis === 'undefined') return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      if (this.voice) u.voice = this.voice;
      u.rate = 1.02;
      u.pitch = 0.95;
      u.volume = 0.9;
      speechSynthesis.speak(u);
    } catch {}
  }
}
