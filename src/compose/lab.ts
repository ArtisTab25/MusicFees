// Condiciones de grabación: qué se busca y cómo se limpia el sonido antes de buscarlo. La misma toma da otro resultado con
// otras condiciones. Puro: corre en el proceso aparte y se prueba en Node.
import { fft } from "../transcribe/dsp";
import { normalizeTake } from "./hum";
import type { What } from "./escribir";

export interface Cond {
  /** Registro donde se buscan notas (MIDI). */
  lo: number; hi: number;
  /** 0–1: qué tan suave puede ser una nota para contarla (0.5 = lo normal). */
  sens: number;
  /** 0–1: qué tan fácil se separa una nota de la anterior (0.5 = lo normal). */
  split: number;
  /** Nota más corta, en segundos. */
  min: number;
  /** Ruido del cuarto: «auto» solo quita zumbido; «fuerte» resta el fondo; «no» deja todo. */
  room: "auto" | "fuerte" | "no";
  /** Cortes en Hz (0 = sin corte). */
  hp: number; lp: number;
}
export const baseCond = (w: What): Cond => ({ lo: w === "bajo" ? 23 : 36, hi: w === "bajo" ? 67 : 98, sens: 0.5, split: 0.5, min: 0.06, room: "auto", hp: 0, lp: 0 });
export interface Preset { id: string; name: string; why: string; set: Partial<Cond> }
export const PRESETS: Preset[] = [
  { id: "normal", name: "Normal", why: "Lo que usa la app si no cambias nada.", set: {} },
  { id: "cable", name: "Cable limpio", why: "Interfaz o mezcladora: no hay cuarto que limpiar y se oyen notas más suaves.", set: { room: "no", sens: 0.62 } },
  { id: "ruido", name: "Cuarto con ruido", why: "Ventilador, calle o gente: resta el fondo y pide notas más claras.", set: { room: "fuerte", sens: 0.42, hp: 60 } },
  { id: "ampli", name: "Amplificador", why: "Quita retumbe y siseo de la bocina.", set: { hp: 40, lp: 5000, split: 0.45 } },
  { id: "voz", name: "Voz", why: "Une el vibrato y las consonantes; ignora notas muy cortas.", set: { lo: 43, hi: 84, split: 0.32, min: 0.1, hp: 80 } },
  { id: "rapido", name: "Punteo rápido", why: "Separa cada ataque y acepta notas muy cortas.", set: { split: 0.78, min: 0.04 } },
  { id: "suave", name: "Toque suave", why: "Rescata notas que casi no suenan. Puede escribir de más.", set: { sens: 0.82 } },
];
export function fixCond(x: Partial<Cond> | null | undefined, w: What): Cond {
  const b = baseCond(w), o = { ...b, ...(x ?? {}) }, n = (v: unknown, a: number, z: number, d: number) => (Number.isFinite(Number(v)) ? Math.max(a, Math.min(z, Number(v))) : d);
  const lo = Math.round(n(o.lo, 21, 96, b.lo)), hi = Math.max(lo + 5, Math.round(n(o.hi, 26, 103, b.hi)));
  return { lo, hi, sens: n(o.sens, 0, 1, 0.5), split: n(o.split, 0, 1, 0.5), min: n(o.min, 0.03, 0.4, 0.06), room: ["auto", "fuerte", "no"].includes(o.room) ? o.room : "auto", hp: n(o.hp, 0, 400, 0), lp: n(o.lp, 0, 7800, 0) };
}
export const sameCond = (a: Cond, b: Cond) => (Object.keys(a) as (keyof Cond)[]).every((k) => a[k] === b[k]);
/** Multiplicadores: a la mitad no cambian nada. */
export const softer = (c: Cond) => 2 ** ((0.5 - c.sens) * 4);
export const joiner = (c: Cond) => 2 ** ((0.5 - c.split) * 3.2);
export const hzOf = (m: number) => 440 * 2 ** ((m - 69) / 12);

function biquad(x: Float32Array, sr: number, f: number, high: boolean): Float32Array {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, al = Math.sin(w) / 1.414, c = Math.cos(w), A = 1 + al, b1 = high ? -(1 + c) / A : (1 - c) / A, b0 = high ? (1 + c) / 2 / A : (1 - c) / 2 / A, a1 = (-2 * c) / A, a2 = (1 - al) / A, o = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; o[i] = v; } return o;
}
/** Resta lo que suena todo el tiempo en cada frecuencia (el fondo), dejando un poco para que no suene a robot. */
export function denoise(x: Float32Array): Float32Array {
  const N = 1024, H = 256, n = Math.ceil(x.length / H) + 3, w = Float64Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))), B = N / 2 + 1, mag = new Float32Array(n * B), re = new Float64Array(N), im = new Float64Array(N);
  const load = (k: number) => { const o = (k - 3) * H; for (let i = 0; i < N; i++) { re[i] = (x[o + i] ?? 0) * w[i]; im[i] = 0; } fft(re, im); };
  for (let k = 0; k < n; k++) { load(k); for (let b = 0; b < B; b++) mag[k * B + b] = Math.hypot(re[b], im[b]); }
  const fl = new Float32Array(B), col = new Float32Array(n); for (let b = 0; b < B; b++) { for (let k = 0; k < n; k++) col[k] = mag[k * B + b]; fl[b] = col.slice().sort()[Math.floor(n * 0.2)] * 2.2; }
  const out = new Float32Array(x.length), g = new Float32Array(B).fill(1);
  for (let k = 0; k < n; k++) {
    load(k); for (let b = 0; b < B; b++) { const want = Math.max(0.06, 1 - fl[b] / (mag[k * B + b] + 1e-9)); g[b] = want > g[b] ? want : g[b] * 0.6 + want * 0.4; re[b] *= g[b]; im[b] *= g[b]; if (b && b < N / 2) { re[N - b] = re[b]; im[N - b] = -im[b]; } }
    // Inversa con la misma transformada (conjugando).
    for (let i = 0; i < N; i++) im[i] = -im[i]; fft(re, im); const o = (k - 3) * H; for (let i = 0; i < N; i++) if (o + i >= 0 && o + i < out.length) out[o + i] += (re[i] / N) * w[i] * 0.5;
  }
  return out;
}
/** El sonido tal como lo va a oír el detector. */
export function prepare(x: Float32Array, sr: number, c: Cond): Float32Array {
  let y = normalizeTake(x); if (c.hp) y = biquad(biquad(y, sr, c.hp, true), sr, c.hp, true); if (c.lp && c.lp < sr * 0.45) y = biquad(biquad(y, sr, c.lp, false), sr, c.lp, false);
  return c.room === "fuerte" ? denoise(y) : y;
}

// ---------- espectro ----------
export interface Spectrum { rows: number; cols: number; /** segundos por columna */ dt: number; lo: number; /** renglones por semitono */ per: number; /** 0–255 = −72 a 0 dB; renglón 0 = lo más grave */ d: Uint8Array; /** pico de cada columna 0–255, para la onda */ wave: Uint8Array }
/** Espectro con el eje en notas, no en Hz: cada octava mide lo mismo. */
export function spectrum(x: Float32Array, sr: number, lo = 21, hi = 108, maxCols = 1500): Spectrum {
  const per = 3, rows = (hi - lo + 1) * per, secs = x.length / sr, cols = Math.max(1, Math.min(maxCols, Math.ceil(secs * 60))), dt = secs / cols, out = new Float32Array(rows * cols), wave = new Uint8Array(cols);
  // Graves con ventana larga (distinguen el semitono); agudos con ventana corta (se ve el ataque).
  for (const [N, a, z] of [[4096, 0, 40], [2048, 40, 64], [1024, 64, 200]] as const) {
    const w = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)), re = new Float64Array(N), im = new Float64Array(N), use: [number, number, number][] = [];
    for (let r = 0; r < rows; r++) { const m = lo + r / per; if (m < a || m >= z) continue; const f = (hzOf(m) * N) / sr; if (f < N / 2 - 1) use.push([r, Math.floor(f), f - Math.floor(f)]); } if (!use.length) continue;
    for (let k = 0; k < cols; k++) { const o = Math.round((k + 0.5) * dt * sr) - N / 2; for (let i = 0; i < N; i++) { re[i] = (x[o + i] ?? 0) * w[i]; im[i] = 0; } fft(re, im); for (const [r, b, t] of use) out[r * cols + k] = ((Math.hypot(re[b], im[b]) * (1 - t) + Math.hypot(re[b + 1], im[b + 1]) * t) * 4) / N; }
  }
  let top = 1e-6; for (const v of out) if (v > top) top = v; const d = new Uint8Array(out.length); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, Math.round((1 + (20 * Math.log10(Math.max(1e-9, out[i] / top))) / 72) * 255)));
  let pk = 1e-6; const p = new Float32Array(cols); for (let i = 0; i < x.length; i++) { const k = Math.min(cols - 1, Math.floor(i / sr / dt)); p[k] = Math.max(p[k], Math.abs(x[i])); pk = Math.max(pk, p[k]); } p.forEach((v, i) => { wave[i] = Math.round((v / pk) * 255); });
  return { rows, cols, dt, lo, per, d, wave };
}
/** Lee la toma y sugiere condiciones: ruido de fondo, zumbido, registro y qué tan seguidas van las notas. */
export function advise(x: Float32Array, sr: number, ns: { s: number; e: number; p: number }[], w: What): { id: string; text: string } {
  const W = Math.round(sr * 0.05), en: number[] = [], bg: number[] = []; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let k = i; k < i + W; k++) s += x[k] * x[k]; const v = 10 * Math.log10(s / W + 1e-10), t = i / sr; en.push(v); if (!ns.some((n) => t < n.e + 0.25 && t + 0.05 > n.s - 0.03)) bg.push(v); }
  const up = (a: number, b: number) => a - b; en.sort(up); bg.sort(up); const at = (q: number) => en[Math.floor((en.length - 1) * q)] ?? -100, snr = bg.length > 5 ? Math.round(at(0.95) - bg[bg.length >> 1]) : null, gap = ns.length > 3 ? ns.slice(1).map((n, i) => n.s - ns[i].s).sort((a, b) => a - b)[Math.floor(ns.length * 0.25)] : 1;
  if (at(0.95) < -50) return { id: "suave", text: "La toma llegó muy baja. Sube la ganancia y repítela; mientras, prueba «Toque suave»." };
  if (snr != null && snr < 18) return { id: "ruido", text: `Entre lo que tocas y el fondo hay solo ${snr} dB. Prueba «Cuarto con ruido».` };
  if (gap < 0.13 && w !== "ritmo" && w !== "percu") return { id: "rapido", text: "Hay notas muy seguidas. Si faltan algunas, prueba «Punteo rápido»." };
  if (snr == null) return { id: "", text: "No dejaste silencio para medir el ruido. La próxima vez espera un segundo antes de tocar." };
  if (snr > 45) return { id: "cable", text: `Señal muy limpia (${snr} dB sobre el fondo). «Cable limpio» puede sacar más detalle.` };
  return { id: "", text: `Buena señal: ${snr} dB sobre el fondo.` };
}
