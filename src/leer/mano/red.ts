// El lector de acordes a mano: una red chica propia (unos 200 KB) que recorre la franja de izquierda a derecha y va diciendo
// qué signo ve. Corre en el equipo, sin internet. Los pesos se entrenaron con letras manuscritas libres y hojas reales.
import type { Gray } from "../imagen";

/** Signos que conoce; el 0 es «nada». M = maj, s = sus, d = dim, T = texto, S = segno, O = coda. */
export const SIGNOS = ["", ..."ABCDEFG#bm7%T", "x", "2", "3", "4", "5", "6", "8", "9", "S", "O", "°", "/", "M", "s", "d"];
export const NC = SIGNOS.length;
interface Capa { t: "2d" | "1d"; k: [number, number]; s: [number, number]; pad: [number, number, number, number] | "same"; dil: number; i: number; o: number; relu: boolean; res?: boolean; w: Float32Array; b: Float32Array }
export interface Red { capas: Capa[]; /** último paso: de rasgos a signos */ fin: { w: Float32Array; b: Float32Array }; F: number }

/** Pesos: largo del encabezado, encabezado JSON y enteros de 8 bits con su escala por canal. */
export function abrirRed(buf: ArrayBuffer): Red {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { capas: (Omit<Capa, "w" | "b"> & { n: number })[] }; let p = 4 + n;
  const capas = head.capas.map((c): Capa => { const sc = new Float32Array(buf.slice(p, p + c.o * 4)); p += c.o * 4; const b = new Float32Array(buf.slice(p, p + c.o * 4)); p += c.o * 4; const q = new Int8Array(buf, p, c.n), w = new Float32Array(c.n); p += c.n; for (let i = 0; i < c.n; i++) w[i] = q[i] * sc[i % c.o]; return { ...c, w, b }; });
  const f = capas.pop()!; return { capas, fin: { w: f.w, b: f.b }, F: f.i };
}
export type T = { h: number; w: number; c: number; d: Float32Array };
function conv(x: T, l: Capa): T {
  const [kh, kw] = l.k, [sh, sw] = l.s; let pt: number, pl: number, H: number, W: number;
  if (l.pad === "same") { const ek = (kw - 1) * l.dil + 1; H = Math.ceil(x.h / sh); W = Math.ceil(x.w / sw); pt = Math.max(0, (H - 1) * sh + kh - x.h) >> 1; pl = Math.max(0, (W - 1) * sw + ek - x.w) >> 1; } else { pt = l.pad[0]; pl = l.pad[2]; H = Math.floor((x.h + l.pad[0] + l.pad[1] - kh) / sh) + 1; W = Math.floor((x.w + l.pad[2] + l.pad[3] - kw) / sw) + 1; }
  const o = l.o, ci = l.i, d = new Float32Array(H * W * o), w = l.w;
  for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) {
    const q = (y * W + u) * o; for (let c = 0; c < o; c++) d[q + c] = l.b[c];
    for (let a = 0; a < kh; a++) { const iy = y * sh - pt + a; if (iy < 0 || iy >= x.h) continue; for (let e = 0; e < kw; e++) { const ix = u * sw - pl + e * l.dil; if (ix < 0 || ix >= x.w) continue; const p = (iy * x.w + ix) * ci; let r = (a * kw + e) * ci * o; for (let c = 0; c < ci; c++, r += o) { const v = x.d[p + c]; if (v === 0) continue; for (let k = 0; k < o; k++) d[q + k] += v * w[r + k]; } } }
    if (l.relu) for (let c = 0; c < o; c++) if (d[q + c] < 0) d[q + c] = 0;
  }
  return { h: H, w: W, c: o, d };
}
/** Rasgos de cada paso (uno cada 4 columnas de la tira). */
export function rasgos(r: Red, g: Gray): { n: number; d: Float32Array } {
  const w = Math.ceil(g.w / 4) * 4, d = new Float32Array(w * g.h); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) d[y * w + x] = (255 - g.d[y * g.w + x]) / 255;
  const x = pasa(r, { h: g.h, w, c: 1, d }); return { n: x.w, d: x.d };
}
/** Pasa una imagen (alto × ancho × canales) por todas las capas menos la última. */
export function pasa(r: Red, x: T): T { for (const l of r.capas) { const y = conv(x, l); if (l.res) for (let i = 0; i < y.d.length; i++) y.d[i] += x.d[i]; x = y; } return x; }
type Final = { w: Float32Array; b: Float32Array };
/** Probabilidad de cada signo en cada paso. */
export function signos(f: { n: number; d: Float32Array }, F: number, z: Final): Float32Array {
  const out = new Float32Array(f.n * NC); for (let t = 0; t < f.n; t++) { const q = t * NC; for (let c = 0; c < NC; c++) out[q + c] = z.b[c]; for (let i = 0; i < F; i++) { const v = f.d[t * F + i]; if (v) for (let c = 0; c < NC; c++) out[q + c] += v * z.w[i * NC + c]; } let m = -1e9, s = 0; for (let c = 0; c < NC; c++) m = Math.max(m, out[q + c]); for (let c = 0; c < NC; c++) s += out[q + c] = Math.exp(out[q + c] - m); for (let c = 0; c < NC; c++) out[q + c] /= s; } return out;
}
