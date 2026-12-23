// Grabación del micrófono con el mismo reloj que el clic: así se sabe en qué parte del audio cae el primer
// tiempo del compás (descontando la latencia calibrada) y el ritmo se escribe donde va.
import { getLatency } from "../player/latency";
import { openMic, type Mic } from "../audio/mic";

const WORKLET = `class Rec extends AudioWorkletProcessor{constructor(){super();this.on=true;this.port.onmessage=e=>{if(e.data==="stop")this.on=false}}
process(i){const c=i[0]&&i[0][0];if(c&&this.on)this.port.postMessage({t:currentTime,b:c.slice(0)});return this.on}}registerProcessor("mf-rec",Rec);`;

export interface Take { x: Float32Array; sr: number; /** Segundo del audio donde cae el primer tiempo (con clic). */ offset: number; secs: number }

export class Recorder {
  private ac: AudioContext | null = null;
  /** Micrófono con su nivelador. */
  mic: Mic | null = null;
  /** Escucha continua: solo se conservan los últimos `keep` segundos (0 = todo). */
  keep = 0;
  private node: AudioWorkletNode | null = null;
  private chunks: Float32Array[] = []; private t0 = -1;
  private clickAt = -1; private timers: number[] = [];
  /** Nivel (0–1) para dibujar el medidor. */
  level = 0;
  /**
   * Abre el micrófono sin los filtros de llamada (volumen automático, eco, ruido): aplastan la dinámica y se comen
   * las colas de las notas. `echo`: solo cuando la app suena por la bocina mientras graba (Grábate encima).
   */
  async open(o: { echo?: boolean } = {}) {
    this.mic = await openMic(o); this.ac = this.mic.ac; this.mic.locked = !this.keep;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await this.ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ac, "mf-rec", { numberOfInputs: 1, numberOfOutputs: 0 });
    this.mic.out.connect(this.node);
    this.node.port.onmessage = (e: MessageEvent<{ t: number; b: Float32Array }>) => {
      if (!this.ac) return; // un bloque que venía en camino al detener
      if (this.t0 < 0) this.t0 = e.data.t;
      this.chunks.push(e.data.b);
      if (this.keep) { const n = e.data.b.length, max = Math.ceil((this.keep * this.ac!.sampleRate) / n); if (this.chunks.length > max) { const cut = this.chunks.length - max; this.chunks.splice(0, cut); this.t0 += (cut * n) / this.ac!.sampleRate; } }
      let m = 0; for (const v of e.data.b) m = Math.max(m, Math.abs(v));
      this.level = this.level * 0.8 + m * 0.2;
    };
  }
  /**
   * Clic: `countBars` compases de entrada y luego `bars` compases grabando (0 = hasta detener). Devuelve cuándo
   * empieza el primer tiempo (tiempo del AudioContext). `onBeat(i, bar)` se llama al sonar cada tiempo (bar < 0 = entrada).
   */
  click(bpm: number, beatsPerBar: number, countBars: number, bars: number, onBeat?: (beat: number, bar: number) => void, countOnly = false) {
    const ac = this.ac!, q = 60 / bpm, start = ac.currentTime + 0.2;
    this.clickAt = start + countBars * beatsPerBar * q;
    const total = (countBars + (bars || 64)) * beatsPerBar;
    for (let k = 0; k < total; k++) {
      const t = start + k * q, bar = Math.floor(k / beatsPerBar) - countBars, beat = k % beatsPerBar;
      this.timers.push(window.setTimeout(() => onBeat?.(beat, bar), Math.max(0, (t - ac.currentTime) * 1000 + getLatency())));
      if (countOnly && bar >= 0) continue; // sin audífonos el clic se metería en la grabación: solo suena la entrada
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = beat === 0 ? 1500 : 1000; o.type = "square";
      const v = bar < 0 ? 0.3 : 0.12;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.07);
    }
    return { firstBeat: this.clickAt, endAt: bars ? this.clickAt + bars * beatsPerBar * q : 0 };
  }
  private all(): Float32Array {
    const x = new Float32Array(this.chunks.reduce((s, c) => s + c.length, 0));
    let o = 0; for (const c of this.chunks) { x.set(c, o); o += c.length; }
    return x;
  }
  get context() { return this.ac; }
  get sampleRate() { return this.ac?.sampleRate ?? 48000; }
  /** Lo que tarda en llegar el sonido: latencia calibrada más la de entrada. */
  get lag() { return getLatency() / 1000 + (this.ac?.baseLatency ?? 0); }
  /** Copia de lo grabado entre dos momentos del reloj de audio, sin detener. */
  slice(from: number, to: number): Float32Array {
    const sr = this.sampleRate, x = this.all(), a = Math.round((from - this.t0) * sr), n = Math.max(0, Math.round((to - from) * sr)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = x[a + i] ?? 0;
    return out;
  }
  get now() { return this.ac?.currentTime ?? 0; }
  stop(): Take {
    this.timers.forEach(clearTimeout); this.timers = [];
    this.node?.port.postMessage("stop");
    const sr = this.ac?.sampleRate ?? 48000;
    const x = this.all(), n = x.length;
    // Lo que entra llega tarde: la latencia calibrada (salida) + la de entrada del navegador.
    const lag = getLatency() / 1000 + (this.ac?.baseLatency ?? 0);
    const offset = this.clickAt >= 0 && this.t0 >= 0 ? this.clickAt - this.t0 + lag : 0;
    // Con el ajuste automático, la próxima toma parte de lo fuerte que llegó esta.
    if (this.mic?.meter.auto && n > sr) {
      let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(x[i])); p /= this.mic.meter.gain;
      if (p > 0.01) this.mic.meter.gain = Math.max(0.5, Math.min(16, Math.sqrt(this.mic.meter.gain * (0.5 / p))));
    }
    this.mic?.close(); this.mic = null; this.ac = null; this.chunks = [];
    return { x, sr, offset, secs: n / sr };
  }
}

/** Baja a 16 kHz (para YIN basta y pesa 3 veces menos al guardar). Con filtro: un siseo o un platillo no se dobla hacia los graves. */
export function downsample(x: Float32Array, sr: number, to = 16000): Float32Array {
  if (sr <= to) return x;
  const r = sr / to, n = Math.floor(x.length / r), out = new Float32Array(n), H = Math.ceil(r * 6), P = 32, fc = 0.45 / r, tab: Float32Array[] = [];
  for (let p = 0; p < P; p++) { const t = new Float32Array(2 * H + 1); let s = 0; for (let k = -H; k <= H; k++) { const d = k - p / P, w = Math.abs(d) <= H ? 0.5 + 0.5 * Math.cos((Math.PI * d) / H) : 0; t[k + H] = w * (d ? Math.sin(2 * Math.PI * fc * d) / (Math.PI * d) : 2 * fc); s += t[k + H]; } for (let k = 0; k < t.length; k++) t[k] /= s; tab.push(t); }
  for (let i = 0; i < n; i++) { const c = i * r, b = Math.floor(c), t = tab[Math.min(P - 1, Math.floor((c - b) * P))]; let s = 0; for (let k = -H; k <= H; k++) { const v = x[b + k]; if (v !== undefined) s += v * t[k + H]; } out[i] = s; }
  return out;
}
