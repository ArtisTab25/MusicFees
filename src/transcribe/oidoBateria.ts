// El oído de la batería: una red chica propia (65 KB) que mira medio segundo a cada lado de cada golpe y dice qué piezas
// sonaron. Distingue el ride del hi-hat, que las reglas confundían casi siempre. Se entrenó con baterías grabadas de
// licencia libre (CC0) y corre en el equipo. Los pesos: scripts/oido/.
import { fft } from "./dsp";
import { pasa, type Red } from "../leer/mano/red";
import type { RawNote } from "./types";

const SR = 22050, W = 1024, H = 441, NB = 48;
/** Salidas de la red y desde cuánto se cree en cada una (elegido con canciones que no entrenaron la red de medición). */
const PIEZAS = [36, 38, 43, 42, 46, 51, 49], UMBRAL = [0.4, 0.4, 0.6, 0, 0, 0, 0.2], PLATO = 0.45, RIDE = -1, VENTANA = 75;
let bandas: { k: number; w: Float32Array }[] | null = null;
function banco() {
  if (bandas) return bandas; const m = (f: number) => 2595 * Math.log10(1 + f / 700), im = (z: number) => 700 * (10 ** (z / 2595) - 1), lo = m(30), hi = m(11000), f = Array.from({ length: NB + 2 }, (_, i) => (im(lo + ((hi - lo) * i) / (NB + 1)) / SR) * W);
  return (bandas = Array.from({ length: NB }, (_, b) => {
    const a = f[b], c = Math.max(f[b + 1], f[b] + 0.01), d = Math.max(f[b + 2], c + 0.01), v = new Float32Array(W / 2 + 1); let s = 0; for (let k = 0; k <= W / 2; k++) { v[k] = Math.max(0, Math.min((k - a) / (c - a), (d - k) / (d - c))); s += v[k]; }
    if (!s) { v[Math.round(c)] = 1; s = 1; } let k0 = 0, k1 = W / 2; while (!v[k0]) k0++; while (!v[k1]) k1--; return { k: k0, w: v.slice(k0, k1 + 1).map((x) => x / s) };
  }));
}
/** Dibujo del sonido: 48 bandas por cada 20 ms, relativo a lo más fuerte de la pista. */
export function dibujo(x: Float32Array): { n: number; d: Float32Array } {
  const n = Math.max(1, Math.floor((x.length - W) / H) + 1), B = banco(), M = new Float32Array(NB * n), tope = new Float32Array(n), re = new Float64Array(W), im = new Float64Array(W), mag = new Float32Array(W / 2 + 1), win = Float64Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W));
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < W; i++) { re[i] = (x[t * H + i] ?? 0) * win[i]; im[i] = 0; } fft(re, im); for (let k = 0; k <= W / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    for (let b = 0; b < NB; b++) { const { k, w } = B[b]; let s = 0; for (let i = 0; i < w.length; i++) s += mag[k + i] * w[i]; M[b * n + t] = s; if (s > tope[t]) tope[t] = s; }
  }
  const ref = Float32Array.from(tope).sort()[Math.floor(n * 0.95)] + 1e-9; for (let i = 0; i < M.length; i++) M[i] = Math.log10(M[i] / ref + 1e-3) / 3 + 1; return { n, d: M };
}
/** Probabilidad de cada pieza en cada cuadro (cuadro × 7). */
export function piezas(x: Float32Array, red: Red): { n: number; p: Float32Array } {
  const g = dibujo(x), y = pasa(red, { h: NB, w: g.n, c: 1, d: g.d }), P = PIEZAS.length, p = new Float32Array(g.n * P);
  for (let t = 0; t < g.n; t++) for (let c = 0; c < P; c++) { let s = red.fin.b[c]; for (let i = 0; i < red.F; i++) s += y.d[t * red.F + i] * red.fin.w[i * P + c]; p[t * P + c] = 1 / (1 + Math.exp(-s)); } return { n: g.n, p };
}
export function oyeBateria(x: Float32Array, red: Red): { golpes: RawNote[]; toms: { t: number; hz: number; a: number }[] } {
  const { n, p } = piezas(x, red), P = PIEZAS.length, golpes: RawNote[] = [], toms: { t: number; hz: number; a: number }[] = [], seg = (i: number) => (i * H + W / 4) / SR;
  const picos = (f: (i: number) => number, th: number) => { const o: number[] = [], v = (i: number) => (i < 0 || i >= n ? 0 : f(i)); for (let i = 0; i < n; i++) { const q = v(i); if (q >= th && q >= v(i - 1) && q > v(i + 1) && q >= v(i - 2) && q > v(i + 2)) o.push(i); } return o; };
  /** Fuerza real del golpe: la red solo dice qué tan segura está. */
  const fuerza = (i: number) => { let m = 0; const a = Math.max(0, i * H), z = Math.min(x.length, a + 1600); for (let k = a; k < z; k++) { const v = Math.abs(x[k]); if (v > m) m = v; } return m; }, pon = (i: number, pieza: number, k: number) => golpes.push({ s: seg(i), e: seg(i) + 0.1, p: pieza, a: Math.max(0.15, Math.min(1, k)) });
  let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, fuerza(i)); const rel = (i: number) => 0.25 + 0.75 * Math.sqrt(fuerza(i) / (top || 1));
  for (const c of [0, 1, 6]) for (const i of picos((t) => p[t * P + c], UMBRAL[c])) pon(i, PIEZAS[c], rel(i));
  for (const i of picos((t) => p[t * P + 2], UMBRAL[2])) toms.push({ t: seg(i), hz: tono(x, i * H + 600), a: rel(i) });
  // Platillos que llevan el pulso: primero que sonó uno; luego cuál, mirando también a sus vecinos (nadie cambia de platillo a cada golpe).
  const at = picos((t) => Math.min(1, p[t * P + 3] + p[t * P + 4] + p[t * P + 5]), PLATO), cerca = (i: number, c: number) => Math.max(p[Math.max(0, i - 1) * P + c], p[i * P + c], p[Math.min(n - 1, i + 1) * P + c]);
  const r = at.map((i) => Math.log((cerca(i, 5) + 0.01) / (Math.max(cerca(i, 3), cerca(i, 4)) + 0.01)));
  at.forEach((i, j) => { let s = 0, k = 0, a = j; while (a > 0 && i - at[a - 1] < VENTANA) a--; for (; a < at.length && at[a] - i < VENTANA; a++) { s += r[a]; k++; } const v = (s / k) * 0.75 + r[j] * 0.25; pon(i, v > RIDE ? 51 : cerca(i, 4) > cerca(i, 3) ? 46 : 42, rel(i) * 0.8); });
  return { golpes, toms };
}
/** Tono más fuerte de un tom, entre 60 y 350 Hz. */
function tono(x: Float32Array, a: number): number {
  const N = 4096, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); fft(re, im); let b = 12, v = -1; for (let k = 11; k < 65; k++) { const m = Math.hypot(re[k], im[k]); if (m > v) { v = m; b = k; } } return (b * SR) / N;
}
