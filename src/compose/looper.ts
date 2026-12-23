// Capas en bucle (función 2): vueltas de N compases con un solo reloj de audio. Cada capa grabada vuelve a sonar
// en la siguiente vuelta, y además se entrega para escribirla en su pista.
import { Recorder } from "./recorder";

export interface Layer { x: Float32Array; sr: number; gain: GainNode; src: AudioBufferSourceNode }
export class Looper {
  private rec = new Recorder(); private timer = 0; private t0 = 0; private clicks = 0; private from = -1;
  layers: Layer[] = [];
  /** Vuelta actual, tiempo dentro de ella y si se está grabando en esta vuelta. */
  onTick: (pass: number, beat: number, state: "idle" | "armed" | "rec") => void = () => {};
  onLayer: (x: Float32Array, sr: number) => void = () => {};
  private armed = false; private lastBeat = -1;
  constructor(readonly bpm: number, readonly beats: number, readonly bars: number) {}
  get secs() { return (60 / this.bpm) * this.beats * this.bars; }
  async start() {
    this.rec.keep = this.secs * 2 + 2;
    await this.rec.open();
    const ac = this.rec.context!; this.t0 = ac.currentTime + 0.25; this.clicks = 0; this.lastBeat = -1;
    this.timer = window.setInterval(() => this.step(), 25);
  }
  get running() { return !!this.timer; }
  /** Graba la siguiente vuelta completa. */
  arm() { this.armed = true; }
  private step() {
    const ac = this.rec.context; if (!ac) return;
    const q = 60 / this.bpm, per = this.beats * this.bars, now = ac.currentTime;
    while (this.t0 + this.clicks * q < now + 0.12) { this.tick(this.t0 + this.clicks * q, this.clicks % this.beats === 0, this.clicks % per === 0); this.clicks++; }
    const k = Math.floor((now - this.t0) / q); if (k < 0) return;
    const pass = Math.floor(k / per);
    if (k !== this.lastBeat) {
      this.lastBeat = k;
      if (k % per === 0 && this.armed && this.from < 0) { this.from = this.t0 + pass * per * q; this.armed = false; if (this.rec.mic) this.rec.mic.locked = true; }
      this.onTick(pass, k % per, this.from >= 0 ? "rec" : this.armed ? "armed" : "idle");
    }
    // La vuelta grabada termina cuando ya llegó todo su sonido (el micrófono llega tarde).
    if (this.from >= 0 && now >= this.from + this.secs + this.rec.lag + 0.08) {
      const a = this.from + this.rec.lag, x = this.rec.slice(a, a + this.secs), sr = this.rec.sampleRate; this.from = -1;
      if (this.rec.mic) this.rec.mic.locked = false;
      this.play(x, sr); this.onLayer(x, sr);
    }
  }
  private play(x: Float32Array, sr: number) {
    const ac = this.rec.context!, b = ac.createBuffer(1, x.length, sr), y = new Float32Array(x), f = Math.min(400, x.length >> 1);
    for (let i = 0; i < f; i++) { y[i] *= i / f; y[y.length - 1 - i] *= i / f; } // sin chasquido al dar la vuelta
    b.copyToChannel(y, 0);
    const src = ac.createBufferSource(), gain = ac.createGain(); src.buffer = b; src.loop = true; src.connect(gain).connect(ac.destination);
    const at = ac.currentTime + 0.04; src.start(at, (((at - this.t0) % this.secs) + this.secs) % this.secs);
    this.layers.push({ x, sr, gain, src });
  }
  dropLast() { const l = this.layers.pop(); if (l) { l.src.stop(); l.gain.disconnect(); } }
  mute(i: number, on: boolean) { const l = this.layers[i]; if (l) l.gain.gain.value = on ? 0 : 1; }
  private tick(t: number, strong: boolean, first: boolean) {
    const ac = this.rec.context!, o = ac.createOscillator(), g = ac.createGain();
    o.type = "square"; o.frequency.value = first ? 1900 : strong ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(strong ? 0.16 : 0.09, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.07);
  }
  stop() { clearInterval(this.timer); this.timer = 0; for (const l of this.layers) try { l.src.stop(); } catch { /* ya terminó */ } this.layers = []; if (this.rec.context) this.rec.stop(); }
}
