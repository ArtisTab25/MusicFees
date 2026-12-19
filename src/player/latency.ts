// Latencia del audio: lo que tarda el sonido en salir por la bocina o los audífonos (con Bluetooth puede
// pasar de 200 ms). Se mide con una prueba de 10 segundos: suenan clics y el músico toca la pantalla (o una
// tecla, o su teclado MIDI) al oírlos. Con ese número lo que se ve se retrasa para coincidir con lo que se oye.
const KEY = "mf:latency";

export function getLatency(): number {
  try { const v = Number(localStorage.getItem(KEY)); return Number.isFinite(v) && v >= 0 && v <= 600 ? v : 0; } catch { return 0; }
}
export function setLatency(ms: number) {
  try { localStorage.setItem(KEY, String(Math.round(Math.max(0, Math.min(600, ms))))); } catch { /* sin espacio */ }
}

/**
 * Latencia a partir de los clics (en segundos) y los toques (en segundos, mismo reloj): mediana de la
 * diferencia de cada toque con su clic más cercano, sin los primeros 4 (para entrar en ritmo) y sin los
 * toques que quedan a más de un tercio de pulso de cualquier clic. null si hay pocos toques confiables.
 */
export function estimateLatency(clicks: number[], taps: number[]): number | null {
  if (clicks.length < 2) return null;
  const step = (clicks[clicks.length - 1] - clicks[0]) / (clicks.length - 1);
  const diffs: number[] = [];
  for (const t of taps) {
    // El clic que más probablemente se oyó: el más cercano hacia atrás (la latencia es positiva) o
    // apenas por delante (quien anticipa el pulso).
    let best = Infinity;
    for (const c of clicks) { const d = t - c; if (d > -step / 3 && d < step * 0.66 && Math.abs(d) < Math.abs(best)) best = d; }
    if (best !== Infinity && clicks[3] !== undefined && t > clicks[3] - step / 3) diffs.push(best);
  }
  if (diffs.length < 6) return null;
  diffs.sort((a, b) => a - b);
  const mid = diffs.length >> 1, med = diffs.length % 2 ? diffs[mid] : (diffs[mid - 1] + diffs[mid]) / 2;
  return Math.max(0, Math.round(med * 1000));
}

/** Prueba de 10 s a 100 bpm. Devuelve los clics programados y una función para registrar toques. */
export function startCalibration(onDone: (ms: number | null) => void) {
  const ac = new AudioContext();
  const step = 0.6, n = 16, t0 = ac.currentTime + 0.4;
  const clicks: number[] = [];
  for (let i = 0; i < n; i++) {
    const at = t0 + i * step;
    clicks.push(at);
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = i % 4 === 0 ? 1760 : 1320;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.6, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.08);
  }
  const taps: number[] = [];
  const end = window.setTimeout(() => { void ac.close(); onDone(estimateLatency(clicks, taps)); }, (t0 - ac.currentTime + n * step + 0.5) * 1000);
  return {
    tap: () => taps.push(ac.currentTime),
    cancel: () => { clearTimeout(end); void ac.close(); },
    total: n, count: () => taps.length,
  };
}
