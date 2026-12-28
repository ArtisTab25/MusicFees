// Cuerdas apagadas: distingue la nota que suena libre, la apagada con la palma (palm mute) y la muerta (×), por cómo se
// apaga el sonido y qué tan clara queda su altura. Para tomas de una guitarra o bajo solos.
import { bandFlux, fft, logBands, peaks, smooth, stft } from "./dsp";
import type { RawNote } from "./types";
export type Toque = "libre" | "palma" | "muerta";
const N = 1024;
/** Lo que se mide de cada ataque: caída general y de los agudos, claridad de la altura, ruido y brillo. */
export function rasgos(x: Float32Array, sr: number, t: number, sig: number): number[] {
  const a = Math.max(0, Math.round((t - 0.01) * sr)), fin = Math.min(x.length, Math.round(Math.min(sig - 0.012, t + 0.26) * sr)), h = Math.round(sr * 0.01), g: number[] = [], hi: number[] = [];
  for (let s = a; s + h <= Math.max(fin, a + 6 * h) && s + h < x.length; s += h) { let e = 0, d = 0; for (let i = s + 1; i < s + h; i++) { e += x[i] * x[i]; const q = x[i] - x[i - 1]; d += q * q; } g.push(10 * Math.log10(e / h + 1e-9)); hi.push(10 * Math.log10(d / h + 1e-9)); }
  const cae = (l: number[]) => { let k = 0; for (let i = 1; i < Math.min(5, l.length); i++) if (l[i] > l[k]) k = i; const m = l.slice(k), n = m.length; if (n < 3) return [0, 0, n]; const mx = (n - 1) / 2, my = m.reduce((p, q) => p + q, 0) / n; let u = 0, v = 0; m.forEach((y, i) => { u += (i - mx) * (y - my); v += (i - mx) ** 2; }); return [u / v, m[Math.min(n - 1, 5)] - m[0], n]; };
  const A = cae(g), B = cae(hi), b = a + Math.round(0.022 * sr), re = new Float64Array(N), im = new Float64Array(N); let e0 = 0; for (let i = 0; i < N; i++) { const v = x[b + i] ?? 0; re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); e0 += v * v; }
  let cl = 0; for (let L = 22; L < 370; L++) { let s = 0, p = 0, q = 0; for (let i = 0; i < 640; i++) { const u = x[b + i] ?? 0, w = x[b + i + L] ?? 0; s += u * w; p += u * u; q += w * w; } const c = s / Math.sqrt(p * q + 1e-12); if (c > cl) cl = c; }
  fft(re, im); let lg = 0, li = 0, num = 0, bajo = 0; for (let k = 3; k < 400; k++) { const m = re[k] * re[k] + im[k] * im[k] + 1e-12; lg += Math.log(m); li += m; num += k * m; if (k < 24) bajo += m; }
  return [A[0], A[1] / 10, B[0], B[1] / 10, cl, (lg / 397 - Math.log(li / 397)) / 3, Math.log2(num / li / 20), bajo / li, Math.min(1, A[2] / 20), Math.log10(e0 / N + 1e-9) / 3];
}
/** Red de 10 rasgos a tres respuestas [palma, libre, muerta]. Entrenada con guitarras grabadas de licencia libre (scripts/oido). */
const R: { m: number[]; d: number[]; w: number[][]; b: number[]; v: number[][]; c: number[] } = JSON.parse('{"m":[-1.6745,-0.8835,-1.4673,-1.1186,0.593,-1.4327,1.0522,0.4775,0.8495,-0.5607],"d":[1.9445,1.1526,1.6618,1.1679,0.3312,0.9627,1.3647,0.3132,0.2234,0.2979],"w":[[1.759,0.338,0.79,-0.199,0.53,0.391,0.248,0.388,0.917,-1.378,0.063,0.554,0.829,1.728],[-0.818,0.665,0.004,1.418,0.096,1.049,0.316,0.42,-0.085,0.893,1.001,1.172,0.035,1.069],[0.135,0.58,-0.368,0.496,-0.067,0.708,-0.567,-0.214,-0.132,-0.289,0.529,0.391,-0.323,-1.074],[-0.199,0.729,-0.131,1.015,-0.6,-0.023,-0.161,-0.344,-0.286,0.107,0.428,-0.876,-0.661,0.307],[0.015,-0.614,1.053,0.248,-0.203,-0.211,0.027,-0.31,-0.303,0.723,0.732,0.389,0.702,-0.528],[0.118,0.586,-0.111,-0.22,0.083,-0.621,-0.509,-0.623,0.029,0.041,-0.21,0.156,-0.197,-0.784],[-0.696,0.297,-1.014,-0.35,0.485,0.57,-0.428,-0.834,-0.707,0.862,-0.564,-0.332,-1.076,-0.217],[-0.314,-0.271,-0.243,-0.157,0.918,0.007,0.172,-0.605,0.183,0.17,-0.059,0.305,-0.268,0.149],[0.064,-0.107,0.685,-0.076,-0.242,-0.1,0.158,-0.408,-0.048,0.427,1.234,0.141,0.535,-0.463],[0.022,-0.914,0.312,-0.567,-0.048,-0.695,-1.76,0.663,-0.11,-0.099,-0.191,-0.259,0.006,-0.287]],"b":[-0.236,-1.004,-0.404,0.779,0.282,0.821,-0.789,0.864,1.094,0.82,-0.339,-0.018,0.56,0.74],"v":[[-2.558,2.016,0.496],[0.71,-0.829,-0.395],[0.777,-1.325,0.865],[-0.323,1.421,-0.99],[-1.227,0.065,0.969],[-0.386,0.73,-1.788],[-0.403,-1.67,1.585],[-0.649,-0.571,1.557],[0.769,-1.767,0.557],[0.591,0.538,-1.676],[-0.656,1.172,-0.172],[-0.561,1.167,-0.684],[0.783,-1.251,-0.301],[0.876,0.668,-2.495]],"c":[-0.195,-0.256,-0.55]}');
function juzga(x: number[]): number[] {
  const h = R.b.map((b, j) => Math.max(0, x.reduce((s, y, i) => s + ((y - R.m[i]) / R.d[i]) * R.w[i][j], b))), o = R.c.map((c, k) => h.reduce((s, y, j) => s + y * R.v[j][k], c)), e = o.map((y) => Math.exp(y - Math.max(...o))), t = e.reduce((a, b) => a + b, 0); return e.map((y) => y / t);
}
/**
 * Marca en las notas de una toma las apagadas con la palma («palmMute») y las muertas («dead»). Una cuerda muerta casi no
 * tiene altura: donde el detector no oyó nota o inventó una, queda una × en el lugar de la nota anterior.
 */
export function marcaApagadas(x: Float32Array, sr: number, notes: RawNote[]): RawNote[] {
  if (!notes.length) return notes; const l = notes.slice().sort((a, b) => a.s - b.s), g: { t: number; n: RawNote[] }[] = []; for (const n of l) { const u = g[g.length - 1]; if (u && n.s - u.t < 0.045) u.n.push(n); else g.push({ t: n.s, n: [n] }); }
  // Ataques sin nota: candidatos a cuerda muerta.
  const sp = stft(x, sr, 1024, 256, 10000), lb = logBands(sp, 60, 80, 10000), at = peaks(smooth(bandFlux(lb.mag, lb.centers, 80, 10000), 2), sp.fps, 0.12, 0.07, 0.4).map((p) => (p.i + 1) / sp.fps), solos = at.filter((t) => t > l[0].s - 2 && !g.some((q) => Math.abs(q.t - t) < 0.06)).map((t) => ({ t, n: [] as RawNote[] }));
  const ev = [...g, ...solos].sort((a, b) => a.t - b.t), P = ev.map((e, i) => juzga(rasgos(x, sr, e.t, ev[i + 1]?.t ?? e.t + 1))), out: RawNote[] = []; let antes = g[0].n.map((n) => n.p);
  ev.forEach((e, i) => {
    if (P[i][2] >= (e.n.length ? 0.6 : 0.8)) { const p = Math.min(...antes); out.push({ s: e.t, e: Math.min(e.t + 0.12, ev[i + 1]?.t ?? e.t + 0.12), p, a: e.n[0]?.a ?? 0.5, fx: ["dead"] }); return; }
    if (!e.n.length) return; let s = 0, w = 0; for (let j = Math.max(0, i - 2); j <= Math.min(ev.length - 1, i + 2); j++) if (P[j][2] < 0.5) { const k = 1 / (1 + Math.abs(j - i)); s += k * Math.log((P[j][0] + 0.02) / (P[j][1] + 0.02)); w += k; }
    const palma = w > 0 && s / w > 0.8; antes = e.n.map((n) => n.p); for (const n of e.n) out.push(palma ? { ...n, fx: [...(n.fx ?? []), "palmMute"] } : n);
  }); return out;
}
