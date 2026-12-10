// Suara game Party Kit, disintesis langsung dengan Web Audio (tanpa file): klik UI, detik, ledakan, cipratan air,
// desis sumbu, sorak penonton, koin, bel benar/salah, peluit, tembakan meriam tank, desis wajan, dan dentum drum.
export class KitAudio {
  ctx: AudioContext | null = null;
  muted = false;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private loops = new Map<string, { src: AudioBufferSourceNode; g: GainNode }>();

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.02);
  }

  private ok() {
    return this.ctx && this.master && this.ctx.state === 'running';
  }

  private tone(f: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, f2?: number, delay = 0) {
    if (!this.ok()) return;
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, f: number, f2?: number, q = 1, delay = 0) {
    if (!this.ok() || !this.noiseBuf) return;
    const c = this.ctx!, t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter();
    fl.type = filter;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    fl.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.master!);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  ui() { this.tone(880, 0.06, 'triangle', 0.08); }
  tick(hi = false) { this.tone(hi ? 1320 : 990, 0.05, 'square', 0.05); }
  go() { this.tone(660, 0.12, 'triangle', 0.15); this.tone(990, 0.3, 'triangle', 0.15, undefined, 0.1); }
  countdown() { this.tone(520, 0.14, 'triangle', 0.15); }
  pop() { this.tone(600, 0.08, 'sine', 0.15, 1200); }
  coin() { this.tone(988, 0.08, 'square', 0.07); this.tone(1319, 0.25, 'square', 0.07, undefined, 0.08); }
  good() { this.tone(523, 0.12, 'triangle', 0.14); this.tone(659, 0.12, 'triangle', 0.14, undefined, 0.1); this.tone(784, 0.3, 'triangle', 0.14, undefined, 0.2); }
  bad() { this.tone(220, 0.35, 'sawtooth', 0.08, 140); }
  whistle() { this.tone(2300, 0.35, 'sine', 0.12, 2200); this.noise(0.35, 0.05, 'bandpass', 2300, undefined, 8); }
  horn() { this.tone(220, 0.6, 'sawtooth', 0.09); this.tone(277, 0.6, 'sawtooth', 0.07); }
  whoosh() { this.noise(0.3, 0.25, 'bandpass', 400, 2200, 1.5); }
  thud(v = 1) { this.tone(110, 0.18, 'sine', 0.3 * v, 50); this.noise(0.12, 0.15 * v, 'lowpass', 600); }
  boom() {
    this.tone(70, 0.9, 'sine', 0.5, 30);
    this.noise(1.2, 0.6, 'lowpass', 1800, 90, 0.7);
    this.noise(0.25, 0.4, 'highpass', 2000);
  }
  splash() { this.noise(0.7, 0.4, 'bandpass', 1500, 400, 0.8); this.noise(0.25, 0.25, 'highpass', 3000); }
  cannon() { this.tone(120, 0.25, 'sawtooth', 0.15, 40); this.noise(0.35, 0.35, 'lowpass', 2500, 200); }
  ping() { this.tone(1800, 0.08, 'sine', 0.06); }
  drum() { this.tone(90, 0.18, 'sine', 0.35, 45); this.noise(0.06, 0.1, 'bandpass', 900); }
  crunch() { this.noise(0.12, 0.3, 'bandpass', 2800, 1200, 2); this.noise(0.08, 0.2, 'highpass', 4000, undefined, 1, 0.06); }
  swish() { this.noise(0.4, 0.2, 'bandpass', 3000, 1200, 2); }
  bounce() { this.tone(160, 0.1, 'sine', 0.25, 90); }
  cheer() {
    for (let i = 0; i < 4; i++) this.noise(1.4, 0.12, 'bandpass', 900 + i * 300, 700 + i * 250, 0.8, i * 0.05);
  }
  aww() { this.tone(330, 0.7, 'sine', 0.06, 220); this.noise(0.8, 0.06, 'bandpass', 600, 300, 1); }
  dice() { for (let i = 0; i < 5; i++) this.noise(0.05, 0.2, 'bandpass', 2500, undefined, 3, i * 0.07); }
  sizzleHit() { this.noise(0.5, 0.15, 'highpass', 5000); }

  /** Suara terus-menerus (desis sumbu, wajan, kerumunan): set level 0..1, 0 = berhenti. */
  loop(key: 'fuse' | 'sizzle' | 'crowd' | 'engine', level: number) {
    if (!this.ok() || !this.noiseBuf) {
      if (level <= 0) this.stopLoop(key);
      return;
    }
    let L = this.loops.get(key);
    if (!L && level > 0) {
      const c = this.ctx!;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = c.createBiquadFilter();
      if (key === 'fuse') { f.type = 'highpass'; f.frequency.value = 3500; }
      else if (key === 'sizzle') { f.type = 'highpass'; f.frequency.value = 4500; }
      else if (key === 'engine') { f.type = 'lowpass'; f.frequency.value = 220; }
      else { f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6; }
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master!);
      src.start();
      L = { src, g };
      this.loops.set(key, L);
    }
    if (!L) return;
    const max = key === 'crowd' ? 0.12 : key === 'engine' ? 0.3 : 0.08;
    L.g.gain.setTargetAtTime(Math.max(0, level) * max, this.ctx!.currentTime, 0.05);
    if (level <= 0) this.stopLoop(key);
  }

  stopLoop(key: string) {
    const L = this.loops.get(key);
    if (!L) return;
    try {
      L.g.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05);
      L.src.stop((this.ctx?.currentTime ?? 0) + 0.3);
    } catch {}
    this.loops.delete(key);
  }

  stopAll() {
    for (const k of [...this.loops.keys()]) this.stopLoop(k);
  }
}
