// Ponerle ritmo a notas que ya están escritas: se marcan con el dedo (o tocándolas) y cada golpe le toca a la siguiente nota.
import type { Ev } from "../arreglo/base";
export interface Marcado { evs: Ev[]; bars: number; /** lo que faltó corregir en promedio, en ms */ off: number }
/** `taps`: segundos desde el primer tiempo fuerte. Se ajustan a dieciseisavos, o a tresillos en los tiempos donde cuadran mejor. */
export function retime(evs: Ev[], taps: number[], bpm: number, L: number): Marcado {
  const n = Math.min(evs.length, taps.length), T = taps.slice(0, n).map((s) => Math.max(0, (s * bpm * 960) / 60)); if (!n) return { evs: [], bars: 0, off: 0 };
  const err = (p: number, u: number) => Math.abs(p - Math.round(p / u) * u), byBeat = new Map<number, number[]>(); for (const p of T) { const k = Math.floor((p + 60) / 960); (byBeat.get(k) ?? byBeat.set(k, []).get(k)!).push(p); }
  const q: number[] = []; let off = 0;
  for (const p of T) { const l = byBeat.get(Math.floor((p + 60) / 960))!, bin = l.reduce((a, x) => a + err(x, 240), 0), tri = l.reduce((a, x) => a + err(x, 320), 0), u = l.length >= 2 && tri < bin * 0.6 ? 320 : 240; let v = Math.round(p / u) * u; const last = q[q.length - 1]; if (last !== undefined && v <= last) v = (Math.floor(last / u) + 1) * u; off += Math.abs(v - p); q.push(v); }
  const bars = Math.max(1, Math.floor(q[n - 1] / L) + 1);
  return { bars, off: ((off / n) * 60000) / (bpm * 960), evs: q.map((s, i) => ({ ...evs[i], s, e: q[i + 1] ?? bars * L })) };
}
/** Qué tan parejo pulso resulta: tempo aproximado a partir de golpes seguidos (mediana). */
export function tapTempo(ms: number[]): number | null { if (ms.length < 4) return null; const g = ms.slice(1).map((t, i) => t - ms[i]).sort((a, b) => a - b), m = g[Math.floor(g.length / 2)]; let b = 60000 / m; while (b > 200) b /= 2; while (b < 45) b *= 2; return Math.round(b); }
