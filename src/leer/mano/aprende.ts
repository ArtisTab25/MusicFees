// «Aprende de ti»: de cada renglón que revisas se guarda cómo se ve cada signo con tu letra. En la siguiente hoja, lo que se
// parezca mucho a uno de esos pesa junto con lo que dice el lector. Volver a entrenar la red en el teléfono se probó y no
// daba más: con pocas hojas empeoraba.
import { NC, SIGNOS } from "./red";
import type { Ficha } from "./armado";

const IDX = new Map(SIGNOS.map((s, i) => [s, i]));
/** «Bbm7» → signos del lector. Vacío si trae algo que no conoce. */
export function aSignos(tok: string): number[] {
  if (tok === "@segno") return [IDX.get("S")!]; if (tok === "@coda") return [IDX.get("O")!];
  const l = [...tok.replace(/♯/g, "#").replace(/♭/g, "b").replace(/maj|M/g, "M").replace(/sus/g, "s").replace(/dim/g, "d")].map((c) => IDX.get(c) ?? -1); return l.includes(-1) ? [] : l;
}
/** Lo que de verdad dice un renglón: lo corregido, con los textos que el lector ya había visto en su lugar. */
export function respuesta(fs: Ficha[], texto: string): number[] | null {
  const good = texto.replace(/\|\|:|:\|\||\|\||\||:/g, " ").replace(/"[^"]*"/g, " ").split(/\s+/).filter((t) => t && !/^(~|N\.C\.|_+|\/+|r\d+|\d\.|\d+\/\d+|@(?!segno|coda).*)$/i.test(t)), old = fs.filter((f) => f.k !== "texto").map((f) => f.s);
  // Alineación entre lo leído y lo corregido.
  const n = old.length, m = good.length, D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j))); for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (old[i - 1] === good[j - 1] ? 0 : 1));
  const to = new Array<number>(n + 1).fill(m); { let i = n, j = m; while (i || j) { if (i && j && D[i][j] === D[i - 1][j - 1] + (old[i - 1] === good[j - 1] ? 0 : 1)) { to[--i] = --j; } else if (i && D[i][j] === D[i - 1][j] + 1) to[--i] = j; else j--; } }
  const text = new Map<number, number>(); let k = 0; for (const f of fs) { if (f.k === "texto") { const j = to[k] ?? m; text.set(j, (text.get(j) ?? 0) + 1); } else k++; }
  const out: number[] = []; for (let j = 0; j <= m; j++) { for (let q = 0; q < (text.get(j) ?? 0); q++) out.push(IDX.get("T")!); if (j === m) break; const s = aSignos(good[j]); if (!s.length) return null; out.push(...s); } return out;
}
type Rasgos = { n: number; d: Float32Array };
export interface Ejemplo { c: number; v: Int8Array }
/** Cambia lo que ve el lector según lo aprendido. */
export type Memoria = (f: Rasgos, P: Float32Array) => Float32Array;
const unidad = (f: Rasgos, F: number, t: number): Int8Array => { let s = 0; for (let i = 0; i < F; i++) s += f.d[t * F + i] ** 2; const k = 127 / (Math.sqrt(s) || 1), v = new Int8Array(F); for (let i = 0; i < F; i++) v[i] = Math.round(f.d[t * F + i] * k); return v; };
/** En qué pasos está cada signo de la respuesta. */
export function alinear(P: Float32Array, n: number, y: number[]): number[][] {
  const L = y.length * 2 + 1, at = (s: number) => (s % 2 ? y[s >> 1] : 0), D = new Float64Array(n * L).fill(-1e9), B = new Uint8Array(n * L), lp = (t: number, s: number) => Math.log(P[t * NC + at(s)] + 1e-6); D[0] = lp(0, 0); if (L > 1) D[1] = lp(0, 1);
  for (let t = 1; t < n; t++) for (let s = 0; s < L; s++) { const u = (t - 1) * L + s; let v = D[u], b = 0; if (s && D[u - 1] > v) { v = D[u - 1]; b = 1; } if (s > 1 && s % 2 && at(s) !== at(s - 2) && D[u - 2] > v) { v = D[u - 2]; b = 2; } D[t * L + s] = v + lp(t, s); B[t * L + s] = b; }
  let s = L > 1 && D[n * L - 2] >= D[n * L - 1] ? L - 2 : L - 1; const out: number[][] = y.map(() => []); if (D[(n - 1) * L + s] < -1e8) return out; for (let t = n - 1; t >= 0; t--) { if (s % 2) out[s >> 1].unshift(t); s -= B[t * L + s]; } return out;
}
export const ejemplos = (f: Rasgos, F: number, P: Float32Array, y: number[]): Ejemplo[] => alinear(P, f.n, y).flatMap((ts, i) => ts.map((t) => ({ c: y[i], v: unidad(f, F, t) })));
/** Medido dejando fuera las hojas de prueba: con estos valores nunca bajó el acierto. */
const PESO = 0.5, FILO = 48, CERCA = 0.75;
export function recuerda(ex: Ejemplo[], F: number): Memoria {
  return (f, P) => { if (!ex.length) return P; for (let t = 0; t < f.n; t++) {
    const q = t * NC, nb = 1 - P[q]; if (nb < 0.25) continue; const v = unidad(f, F, t), best = new Float32Array(NC).fill(-1); for (const e of ex) { let s = 0; for (let i = 0; i < F; i++) s += e.v[i] * v[i]; s /= 16129; if (s > best[e.c]) best[e.c] = s; }
    const m = Math.max(...best); if (m < CERCA) continue; let z = 0; const w = best.map((b, c) => (c && b > 0 ? Math.exp((b - m) * FILO) : 0)); for (const x of w) z += x; const a = PESO * Math.min(1, ((m - CERCA) / (1 - CERCA)) * 2); for (let c = 1; c < NC; c++) P[q + c] = P[q + c] * (1 - a) + (a * nb * w[c]) / z;
  } return P; };
}
