// Salida de sonido del sintetizador (reemplaza la de alphaTab, ver worker.js): recibe las muestras por una línea directa con
// el hilo que las genera, guarda más reserva y avisa lo que ya sonó cada 23 ms en vez de cada 3.
const TROZO = 4096; // valores por pedido (dos canales intercalados)
registerProcessor("alphatab", class extends AudioWorkletProcessor {
  constructor(o) {
    super(o); const meta = Math.max(4, Math.ceil(((o.processorOptions.bufferTimeInMilliseconds / 1000) * sampleRate * 2) / TROZO));
    this.meta = meta * TROZO; this.buf = new Float32Array(this.meta * 2 + TROZO * 8); this.r = 0; this.n = 0; this.pedidos = 0; this.stop = false; this.hilo = null; this.played = 0; this.q = 0; this.seco = 0; // `seco`: no hay nada que sonar, no insiste en cada vuelta
    this.port.onmessage = (e) => { if (e.data.cmd === "mf.hilo") { this.hilo = e.ports[0]; this.hilo.onmessage = (x) => this.on(x.data); } else this.on(e.data); };
  }
  on(d) {
    if (d.cmd === "alphaSynth.output.addSamples") {
      this.pedidos = Math.max(0, this.pedidos - 1); const f = d.samples; if (!f.length) this.seco = 8; const N = this.buf.length, k = Math.min(f.length, N - this.n); let w = (this.r + this.n) % N;
      for (let i = 0; i < k; i++) { this.buf[w] = f[i]; if (++w === N) w = 0; } this.n += k;
    } else if (d.cmd === "alphaSynth.output.resetSamples") { this.n = 0; this.r = 0; this.played = 0; }
    else if (d.cmd === "alphaSynth.output.stop") this.stop = true;
  }
  process(_i, out) {
    const [L, R] = out[0]; if (!L || !R) return true; if (this.stop) { this.hilo?.close(); return false; }
    const k = Math.min(L.length, this.n >> 1), N = this.buf.length;
    for (let i = 0; i < k; i++) { L[i] = this.buf[this.r]; R[i] = this.buf[this.r + 1]; this.r += 2; if (this.r >= N) this.r -= N; }
    this.n -= k * 2; this.played += k;
    if (this.seco) this.seco--;
    if (this.hilo) {
      if (++this.q >= 8) { this.q = 0; if (this.played) { this.hilo.postMessage({ cmd: "alphaSynth.output.samplesPlayed", samples: this.played }); this.played = 0; } }
      while (!this.seco && this.n + this.pedidos * TROZO < this.meta) { this.pedidos++; this.hilo.postMessage({ cmd: "alphaSynth.output.sampleRequest" }); }
    }
    return true;
  }
});
