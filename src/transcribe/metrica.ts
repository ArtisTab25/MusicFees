// Compases que no son 4/4 ni 3/4: 5/4, 7/8, 6/8 y 12/8, por lo que se repite. Solo cambia el compás si la diferencia es
// clara: en la duda se queda lo común, que es lo que escribe casi toda la música.
import type { RawNote } from "./types";
import { trackBeats } from "./rhythm";

export interface Metrica { ts: string; /** negras por compás */ meter: number; /** negras (la posición 0 es beats[0]) donde empieza un compás */ downbeat: number; /** tiempos de negra, en segundos */ beats: number[]; margen: number }
const pos = (beats: number[], t: number) => { const n = beats.length; let lo = 0, hi = n - 1; if (t <= beats[0]) return (t - beats[0]) / (beats[1] - beats[0]); if (t >= beats[n - 1]) return n - 1 + (t - beats[n - 1]) / (beats[n - 1] - beats[n - 2]); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= t) lo = m; else hi = m; } return lo + (t - beats[lo]) / (beats[hi] - beats[lo]); };
const PIEZA = (p: number) => (p === 36 || p === 35 ? 0 : p === 38 || p === 40 ? 1 : p === 49 || p === 57 ? 2 : p === 46 ? 3 : p === 42 || p === 44 || p === 51 ? 4 : 5);
/** Lo que pasa en cada corchea: batería, ataques, bajo y alturas. */
function corcheas(beats: number[], drums: RawNote[], bass: RawNote[], notes: RawNote[]) {
  const n = beats.length * 2, D = 6 + 1 + 12 + 1 + 12, v = Array.from({ length: n }, () => new Float64Array(D)), put = (t: number, c: number, w: number) => { const k = Math.round(pos(beats, t) * 2); if (k >= 0 && k < n) v[k][c] = Math.min(1.5, v[k][c] + w); };
  for (const d of drums) { const c = PIEZA(d.p); put(d.s, c, [1, 1, 0.6, 0.5, 0.35, 0.6][c]); } for (const b of bass) { put(b.s, 6, 0.6); put(b.s, 7 + (((b.p % 12) + 12) % 12), 0.6); } for (const x of notes) { put(x.s, 19, 0.25); put(x.s, 20 + (((x.p % 12) + 12) % 12), 0.4); }
  return v;
}
/** Parecido medio de cada corchea con la que está `L` corcheas después, sin contar lo que se parece por casualidad. */
export function repite(v: Float64Array[], hasta = 28): number[] {
  const n = v.length, D = v[0].length, mu = new Float64Array(D); for (const x of v) for (let i = 0; i < D; i++) mu[i] += x[i] / n; const w = v.map((x) => x.map((y, i) => y - mu[i])), e = w.reduce((s, x) => s + x.reduce((a, b) => a + b * b, 0), 0) / n + 1e-9;
  return Array.from({ length: hasta + 1 }, (_, L) => { if (!L) return 1; let s = 0, c = 0; for (let k = 0; k + L < n; k++) { let q = 0; for (let i = 0; i < D; i++) q += w[k][i] * w[k + L][i]; s += q; c++; } return c ? s / c / e : 0; });
}
function fase(v: Float64Array[], B: number): number {
  let best = 0, bv = -Infinity; for (let f = 0; f < B; f++) { let s = 0, c = 0; for (let k = f; k < v.length; k += B) { const x = v[k]; let ar = 0; if (k >= B) for (let i = 20; i < 32; i++) ar += Math.abs(x[i] - v[k - B][i]); s += x[0] * 1 + x[2] * 1.6 + x[6] * 0.9 + ar * 0.15 - x[1] * 0.8; c++; } if (c && s / c > bv) { bv = s / c; best = f; } } return best;
}
/** Paso parejo más largo en el que caen casi todos los ataques (corcheas o semicorcheas), y su rejilla en segundos. */
function pasos(beats: number[], env: Float32Array, fps: number, todo: RawNote[]): { e: number; g: number[] } | null {
  const d = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b), p = d[d.length >> 1]; let mejor: { e: number; g: number[]; c: number } | null = null; const vistos: number[] = [];
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6]) {
    const e = p / k; if (e < 0.13 || e > 0.44 || vistos.some((x) => Math.abs(x / e - 1) < 0.04)) continue; vistos.push(e); const g = trackBeats(env, fps, 60 / e, 400); if (g.length < 40) continue;
    let ok = 0; for (const n of todo) { const q = pos(g, n.s); if (Math.abs(q - Math.round(q)) * e < Math.min(0.045, e * 0.2)) ok++; } const c = ok / todo.length; if (!mejor || c > mejor.c + 0.07 || (c > mejor.c - 0.04 && e > mejor.e)) mejor = { e: (g[g.length - 1] - g[0]) / (g.length - 1), g, c };
  }
  return mejor && mejor.c > 0.6 ? mejor : null;
}
export function metricaRara(beats: number[], drums: RawNote[], bass: RawNote[], notes: RawNote[], env: Float32Array, fps: number, tau = 0.12): Metrica | null {
  const todo = [...drums, ...bass, ...notes]; if (beats.length < 20 || todo.length < 60) return null; const P = pasos(beats, env, fps, todo); if (!P) return null;
  // Las posiciones de `corcheas` van de dos en dos: se le da una negra cada dos pasos.
  const doble = P.g.filter((_, i) => i % 2 === 0), v = corcheas(doble, drums, bass, notes), R = repite(v, 48), S = (L: number) => (R[L] + R[2 * L]) / 2;
  const otros = (f: number) => { let m = -1; for (let k = 5; k <= 24; k++) if (k % f && f % k) m = Math.max(m, S(k)); return m; }, da = (B: number, ts: string, e: number, margen: number): Metrica => {
    // B pasos de `e` segundos por compás; se escribe en negras.
    const paso = Math.round(e / P.e), g = P.g, f = fase(v, B * paso), neg: number[] = [], m2 = 2 * paso, ini = f % m2; for (let i = ini; i < g.length; i += m2) neg.push(g[i]); return { ts, meter: B / 2, downbeat: (f - ini) / m2, beats: neg, margen };
  };
  const raro = [7, 5].map((f) => ({ f, L: [f, 2 * f, 4 * f].filter((x) => x <= 24).reduce((a, b) => (S(b) > S(a) + 0.03 ? b : a)), o: otros(f) })).map((x) => ({ ...x, m: S(x.L) - x.o })).sort((a, b) => b.m - a.m)[0];
  if (raro.m >= tau) {
    if (raro.f === 7) return raro.L === 14 && P.e < 0.19 ? da(7, "7/8", P.e * 2, raro.m) : da(7, "7/8", P.e, raro.m);
    return raro.L === 5 ? da(5, "5/8", P.e, raro.m) : raro.L === 10 ? da(10, "5/4", P.e, raro.m) : da(10, "5/4", P.e * 2, raro.m);
  }
  // 6/8 y 12/8: todo se repite en múltiplos de 3 corcheas, y el golpe de respuesta cae en la cuarta (no en la tercera ni la quinta, como en 3/4).
  let sin3 = -1, con3 = -1; for (let k = 5; k <= 24; k++) if (k % 3) sin3 = Math.max(sin3, S(k)); else if (k % 6 === 0) con3 = Math.max(con3, S(k));
  if (con3 - sin3 > tau * 0.4) {
    // Acentos en las 6 corcheas: agrupadas de tres en tres (6/8) o de dos en dos (3/4). No depende de dónde empieza el compás.
    const a = [0, 0, 0, 0, 0, 0]; v.forEach((x, i) => { a[i % 6] += x[1] * 1.3 + x[0] + x[6] * 0.4 + x[2] * 0.5; }); const de3 = Math.hypot(a[0] + a[3] - (a[1] + a[4] + a[2] + a[5]) / 2, ((a[1] + a[4] - a[2] - a[5]) * Math.sqrt(3)) / 2), de2 = Math.abs(a[0] - a[1] + a[2] - a[3] + a[4] - a[5]);
    if (de3 > 1.25 * de2) { const doce = R[12] > R[6] + 0.15; return da(doce ? 12 : 6, doce ? "12/8" : "6/8", P.e, con3 - sin3); }
  }
  return null;
}
