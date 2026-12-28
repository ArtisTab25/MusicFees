// Sonido del metrónomo con Web Audio: se programa con 120 ms de adelanto (no se atrasa aunque la pantalla
// esté ocupada). Con micrófono, mide tus toques contra los tiempos y alimenta al entrenador de tempo.
import { openMic, type Mic } from "../audio/mic";
import { barClicks, barQuarters, judgeBar, rampStep, AttackDetector, OnsetDetector, type Meter, type Ramp, type RampState, type BarJudge } from "./metro";
import { getLatency } from "../player/latency";

export interface MetroOpts { meter: Meter; bpm: number; subdiv: number; poly: number; ramp: Ramp | null; volume: number }
export interface MetroEvents {
  /** Se llama justo cuando suena cada pulso (ya compensado): índice del pulso en el compás y si es el primero. */
  onPulse?(i: number, bar: number): void;
  onBar?(bar: number, j: BarJudge | null, bpm: number): void;
}

const WORKLET = `class Tap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0;this.t=0}
process(i){const c=i[0]&&i[0][0];if(!c)return true;if(this.n===0)this.t=currentTime;this.b.set(c,this.n);this.n+=c.length;
if(this.n>=1024){this.port.postMessage({t:this.t,b:this.b.slice(0)});this.n=0}return true}}registerProcessor("mf-tap",Tap);`;

const ready = new WeakSet<AudioContext>();
/** Golpes que entran por el micrófono, con su hora en el reloj de `ac` (sin descontar el retraso de entrada). `dry`: palmadas
 *  o percusión, no cuerdas que siguen sonando. `raw`: además, el sonido tal cual con su hora. */
export async function openTaps(ac: AudioContext, on: (t: number) => void, dry = false, raw?: (t: number, b: Float32Array) => void): Promise<{ mic: Mic; node: AudioWorkletNode }> {
  const mic = await openMic({ ac });
  try {
    if (!ready.has(ac)) { const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })); await ac.audioWorklet.addModule(url); URL.revokeObjectURL(url); ready.add(ac); }
    const node = new AudioWorkletNode(ac, "mf-tap", { numberOfInputs: 1, numberOfOutputs: 0 }); mic.out.connect(node);
    const det = dry ? new OnsetDetector() : new AttackDetector(); node.port.onmessage = (e: MessageEvent<{ t: number; b: Float32Array }>) => { raw?.(e.data.t, e.data.b); for (const t of det.push(e.data.b, ac.sampleRate, e.data.t)) on(t); };
    return { mic, node };
  } catch (e) { mic.close(); throw e; }
}

export class Metronome {
  private ac: AudioContext | null = null;
  private timer = 0;
  private next = 0; private bar = 0; private st: RampState = { bpm: 100, count: 0 };
  private beatsOfBar: number[] = []; private onsets: number[] = [];
  private mic: { mic: Mic; node: AudioWorkletNode } | null = null;
  private pulseTimers: number[] = [];
  running = false;
  constructor(public o: MetroOpts, private ev: MetroEvents = {}) { this.st.bpm = o.bpm; }
  get bpm() { return this.st.bpm; }
  set(o: Partial<MetroOpts>) {
    Object.assign(this.o, o);
    if (o.bpm) this.st = { bpm: o.bpm, count: 0 };
    if (o.ramp !== undefined) this.st = { bpm: this.o.ramp?.from ?? this.o.bpm, count: 0 };
  }
  async start(withMic = false) {
    if (this.running) return;
    this.ac = new AudioContext({ latencyHint: "interactive" });
    if (this.ac.state === "suspended") await this.ac.resume();
    this.st = { bpm: this.o.ramp?.from ?? this.o.bpm, count: 0 };
    this.bar = 0; this.next = this.ac.currentTime + 0.15; this.running = true;
    if (withMic) await this.openMic().catch(() => { this.mic = null; throw new Error("mic"); });
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), 40);
  }
  stop() {
    this.running = false;
    clearInterval(this.timer); this.pulseTimers.forEach(clearTimeout); this.pulseTimers = [];
    if (this.mic) { this.mic.mic.close(); this.mic.node.disconnect(); this.mic = null; }
    void this.ac?.close(); this.ac = null;
  }
  get listening() { return !!this.mic; }
  private async openMic() {
    const ac = this.ac!;
    // Lo que entra por el micrófono llega tarde: lo que tarda en salir el clic (calibrado) y en entrar.
    this.mic = await openTaps(ac, (t) => this.onsets.push(t - getLatency() / 1000 - (ac.baseLatency || 0)));
  }
  private schedule() {
    const ac = this.ac; if (!ac) return;
    while (this.next < ac.currentTime + 0.12) {
      const q = 60 / this.st.bpm, clicks = barClicks(this.o.meter, this.o.subdiv, this.o.poly), start = this.next;
      const beats: number[] = [];
      let pulse = 0;
      for (const c of clicks) {
        const t = start + c.at * q;
        this.click(t, c.level, c.voice);
        if (c.voice === "main" && c.level > 0) {
          beats.push(t);
          const i = pulse++, bar = this.bar;
          const ms = Math.max(0, (t - ac.currentTime) * 1000 + getLatency());
          this.pulseTimers.push(window.setTimeout(() => this.ev.onPulse?.(i, bar), ms));
        }
      }
      // Juzga el compás anterior cuando ya pasó su último tiempo con margen.
      const prev = this.beatsOfBar, bar = this.bar;
      if (prev.length) {
        const until = prev[prev.length - 1] + 0.12;
        const ms = Math.max(0, (until - ac.currentTime) * 1000);
        this.pulseTimers.push(window.setTimeout(() => this.finishBar(prev, bar - 1), ms));
      }
      this.beatsOfBar = beats;
      this.bar++;
      this.next = start + barQuarters(this.o.meter) * q;
      if (this.pulseTimers.length > 200) this.pulseTimers = this.pulseTimers.slice(-100);
    }
  }
  private finishBar(beats: number[], bar: number) {
    if (!this.running) return;
    let j: BarJudge | null = null;
    if (this.mic) {
      const a = beats[0] - 0.15, b = beats[beats.length - 1] + 0.15;
      const mine = this.onsets.filter((t) => t >= a && t <= b);
      this.onsets = this.onsets.filter((t) => t > b - 0.15);
      j = judgeBar(mine, beats);
    }
    if (this.o.ramp) this.st = rampStep(this.o.ramp, this.st, j ? j.good : true);
    this.ev.onBar?.(bar, j, this.st.bpm);
  }
  private click(t: number, level: number, voice: "main" | "poly") {
    const ac = this.ac!, o = ac.createOscillator(), g = ac.createGain();
    const f = voice === "poly" ? (level >= 2 ? 520 : 440) : [880, 1050, 1250, 1600][level];
    o.type = voice === "poly" ? "triangle" : "square";
    o.frequency.value = f;
    const v = this.o.volume * (voice === "poly" ? 0.55 : [0.25, 0.5, 0.7, 1][level]);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * 0.35), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (level >= 2 ? 0.06 : 0.035));
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + 0.08);
  }
}
