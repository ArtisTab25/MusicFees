// Grabación del micrófono con el mismo reloj que el clic: así se sabe en qué parte del audio cae el primer
// tiempo del compás (descontando la latencia calibrada) y el ritmo se escribe donde va.
import { getLatency } from "../player/latency";
import { openMic, type Mic } from "../audio/mic";

// Entrega bloques de 2048 muestras (unos 23 por segundo): con uno por cada 128 el teléfono pasaba el rato atendiendo mensajes.
const WORKLET = `class Rec extends AudioWorkletProcessor{constructor(){super();this.on=true;this.b=new Float32Array(2048);this.n=0;this.t=0;this.port.onmessage=e=>{if(e.data==="stop")this.on=false}}
process(i){const c=i[0]&&i[0][0];if(c&&this.on){if(!this.n)this.t=currentTime;this.b.set(c,this.n);this.n+=c.length;if(this.n>=2048){const b=this.b;this.port.postMessage({t:this.t,b},[b.buffer]);this.b=new Float32Array(2048);this.n=0}}return this.on}}registerProcessor("mf-rec",Rec);`;

export interface Take { x: Float32Array; sr: number; /** Segundo del audio donde cae el primer tiempo (con clic). */ offset: number; secs: number; /** La segunda entrada, si se grabaron las dos. */ x2?: Float32Array }

export class Recorder {
  private ac: AudioContext | null = null;
  /** Micrófono con su nivelador. */
  mic: Mic | null = null;
  /** Escucha continua: solo se conservan los últimos `keep` segundos (0 = todo). */
  keep = 0;
  private node: AudioWorkletNode | null = null;
  private chunks: Float32Array[] = []; private t0 = -1;
  private clickAt = -1; private timers: number[] = [];
  /** Segundos de sonido que el sistema no entregó (equipo ocupado). Se rellenan con silencio para no correr el ritmo. */
  lost = 0;
  private end = 0; private second: Float32Array[] = []; private t2 = -1; private node2: AudioWorkletNode | null = null;
  /**
   * Abre el micrófono sin los filtros de llamada (volumen automático, eco, ruido): aplastan la dinámica y se comen
   * las colas de las notas. `echo`: solo cuando la app suena por la bocina mientras graba (Grábate encima).
   */
  async open(o: { echo?: boolean; two?: boolean } = {}) {
    this.mic = await openMic(o); this.ac = this.mic.ac; this.mic.locked = !this.keep;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await this.ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ac, "mf-rec", { numberOfInputs: 1, numberOfOutputs: 0 });
    this.mic.out.connect(this.node);
    this.node.port.onmessage = (e: MessageEvent<{ t: number; b: Float32Array }>) => {
      if (!this.ac) return; // un bloque que venía en camino al detener
      const sr = this.ac.sampleRate, { t, b } = e.data;
      if (this.t0 < 0) { this.t0 = t; this.end = t; }
      const gap = Math.round((t - this.end) * sr);
      if (gap > 256 && gap < sr * 5) { this.chunks.push(new Float32Array(gap)); this.lost += gap / sr; }
      this.end = t + b.length / sr; this.chunks.push(b);
      if (this.keep) { let n = this.chunks.reduce((s, c) => s + c.length, 0); const max = this.keep * sr; while (n - this.chunks[0].length > max) { const c = this.chunks.shift()!; n -= c.length; this.t0 += c.length / sr; } }
    };
    if (this.mic.out2) {
      this.node2 = new AudioWorkletNode(this.ac, "mf-rec", { numberOfInputs: 1, numberOfOutputs: 0 }); this.mic.out2.connect(this.node2);
      this.node2.port.onmessage = (e: MessageEvent<{ t: number; b: Float32Array }>) => { if (!this.ac) return; if (this.t2 < 0) this.t2 = e.data.t; const at = Math.round((e.data.t - this.t2) * this.ac.sampleRate), have = this.second.reduce((s, c) => s + c.length, 0); if (at - have > 256) this.second.push(new Float32Array(at - have)); this.second.push(e.data.b); };
    }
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
  /** Momento (reloj de audio) de la primera muestra; −1 si aún no llega ninguna. */
  get start() { return this.t0; }
  get sampleRate() { return this.ac?.sampleRate ?? 48000; }
  /** Lo que tarda en llegar el sonido: latencia calibrada más la de entrada. */
  get lag() { return getLatency() / 1000 + (this.mic?.info.lag ?? 0); }
  /** Copia de lo grabado entre dos momentos del reloj de audio, sin detener. */
  slice(from: number, to: number): Float32Array {
    const sr = this.sampleRate, x = this.all(), a = Math.round((from - this.t0) * sr), n = Math.max(0, Math.round((to - from) * sr)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = x[a + i] ?? 0;
    return out;
  }
  get now() { return this.ac?.currentTime ?? 0; }
  stop(): Take {
    this.timers.forEach(clearTimeout); this.timers = [];
    this.node?.port.postMessage("stop"); this.node2?.port.postMessage("stop");
    const sr = this.ac?.sampleRate ?? 48000;
    const x = this.all(), n = x.length;
    // Lo que entra llega tarde: la latencia calibrada (salida) + la de entrada del navegador.
    const lag = this.lag;
    const offset = this.clickAt >= 0 && this.t0 >= 0 ? this.clickAt - this.t0 + lag : 0;
    // Con el ajuste automático, la próxima toma parte de lo fuerte que llegó esta.
    if (this.mic?.meter.auto && n > sr) {
      let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(x[i])); p /= this.mic.meter.gain;
      if (p > 0.01) this.mic.meter.gain = Math.max(0.5, Math.min(16, Math.sqrt(this.mic.meter.gain * (0.5 / p))));
    }
    // La segunda entrada, puesta en el mismo reloj que la primera.
    let x2: Float32Array | undefined; if (this.second.length) { x2 = new Float32Array(n); let p = Math.round((this.t2 - this.t0) * sr); for (const c of this.second) { for (let i = 0; i < c.length; i++) if (p + i >= 0 && p + i < n) x2[p + i] = c[i]; p += c.length; } }
    this.mic?.close(); this.mic = null; this.ac = null; this.chunks = []; this.second = [];
    return { x, sr, offset, secs: n / sr, ...(x2 ? { x2 } : {}) };
  }
}

