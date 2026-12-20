// Solhaven Skies — procedural WebAudio: engine hum, wind, chimes, warnings.
// No audio files; everything is synthesised after the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned oscillators through a low-pass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();

    // Wind: looping filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = buffer;
    this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSource.start();
  }

  update(throttle, speed, kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = kind === 'jet' ? 140 : kind === 'glider' ? 0 : 62;
    const freq = base + throttle * (kind === 'jet' ? 320 : 130);
    this.engineOsc.frequency.setTargetAtTime(Math.max(freq, 1), t, 0.08);
    this.engineSub.frequency.setTargetAtTime(Math.max(freq / 2, 1), t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(kind === 'glider' ? 0 : 0.028 + throttle * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.11, speed / 900), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(start); osc.stop(start + dur + 0.05);
  }

  ringChime(centre, combo) {
    const base = centre ? 880 : 660;
    this.tone(base, 0.22, 'sine', 0.18);
    this.tone(base * 1.5, 0.3, 'sine', 0.14, 0.07);
    if (combo >= 5) this.tone(base * 2, 0.36, 'triangle', 0.13, 0.14);
  }

  cargoThud(band) {
    this.tone(band === 'bullseye' ? 520 : 190, 0.28, 'triangle', 0.2, 0, 90);
    if (band === 'bullseye') { this.tone(1040, 0.3, 'sine', 0.15, 0.1); this.tone(1560, 0.4, 'sine', 0.12, 0.2); }
  }

  warningBeep() { this.tone(1180, 0.12, 'square', 0.05); }
  click() { this.tone(720, 0.06, 'triangle', 0.08); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.16, i * 0.13));
  }
  thunder() {
    if (!this.ctx) return;
    this.tone(58, 1.4, 'sawtooth', 0.14, 0, 34);
    this.tone(92, 0.9, 'triangle', 0.1, 0.08, 48);
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }
}
