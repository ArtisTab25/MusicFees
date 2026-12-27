// La franja de los acordes de cada renglón: se mide el tamaño de la letra en toda la hoja y se recorta la franja a una
// altura fija, para que el lector vea igual una hoja con letra grande que una con letra chica.
import type { Gray } from "../imagen";
import { PASO, PRIMERA } from "./pentagrama";

export const TH = 48, LETRA = 20;
export interface Trazo { x0: number; y0: number; x1: number; y1: number; n: number }
/** Trazos sueltos (puntos de tinta que se tocan). */
export function trazos(g: Gray, tinta = 150, y0 = 0, y1 = g.h): Trazo[] {
  const { w, d } = g, lab = new Int32Array(w * g.h), out: Trazo[] = [], st: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (lab[i] || d[i] >= tinta) continue; const t: Trazo = { x0: x, y0: y, x1: x + 1, y1: y + 1, n: 0 }; out.push(t); lab[i] = out.length; st.push(i);
    while (st.length) { const p = st.pop()!, px = p % w, py = (p - px) / w; t.n++; if (px < t.x0) t.x0 = px; if (px >= t.x1) t.x1 = px + 1; if (py < t.y0) t.y0 = py; if (py >= t.y1) t.y1 = py + 1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = px + a, v = py + b; if (u < 0 || v < y0 || u >= w || v >= y1) continue; const j = v * w + u; if (!lab[j] && d[j] < tinta) { lab[j] = out.length; st.push(j); } } } }
  return out;
}
const mediana = (l: number[]) => l.slice().sort((a, b) => a - b)[l.length >> 1] ?? 0;
const cand = (r: Gray): Trazo[] => trazos(r, 150, 0, PRIMERA + PASO).filter((t) => { const h = t.y1 - t.y0, w = t.x1 - t.x0, c = (t.y0 + t.y1) / 2; return h > PASO * 0.7 && h < PASO * 4.6 && w > 5 && w < h * 3 && t.y0 > 1 && t.y1 < PRIMERA + PASO * 0.7 && c > PRIMERA - PASO * 4.6; });
/** Alto de las letras de acorde, a partir de todos los renglones de la hoja (ya sin líneas). */
export function altoLetra(rs: Gray[]): number { const l = rs.flatMap((r) => cand(r).map((t) => t.y1 - t.y0)); return l.length ? Math.max(PASO * 0.9, Math.min(PASO * 3.6, mediana(l))) : PASO * 1.8; }
export interface Tira extends Gray { /** de columna de la tira a columna del renglón */ k: number; /** alto del centro de la franja, en el renglón */ yc: number }
/** `r`: el renglón sin líneas, para medir; `con`: con la línea de arriba, para leer. */
export function tira(r: Gray, con: Gray, H: number): Tira {
  const l = cand(r).filter((t) => t.y1 - t.y0 > H * 0.55 && t.y1 - t.y0 < H * 1.7), k = H / LETRA;
  // El centro: donde se junta más letra; lo pegado al pentagrama gana sobre títulos y apuntes de más arriba.
  let yc = PRIMERA - H * 0.75, top = 0; for (let y = PRIMERA - PASO * 4.6; y < PRIMERA; y += 2) { let s = 0; for (const t of l) { const e = Math.abs((t.y0 + t.y1) / 2 - y) / H; if (e < 0.8) s += 1 - e; } s *= 1 - (PRIMERA - y) / (PASO * 6.4); if (s > top) { top = s; yc = y; } }
  yc = Math.min(yc, PRIMERA - H * 0.35);
  const w = Math.max(8, Math.round(r.w / k)), d = new Uint8Array(w * TH).fill(255);
  // Promedio del área que cae en cada punto: la letra delgada no se pierde al achicar.
  for (let y = 0; y < TH; y++) for (let x = 0; x < w; x++) { const a = yc + (y - TH / 2) * k, b = x * k, y1 = Math.max(a + 1, a + k), x1 = Math.max(b + 1, b + k); let s = 0, n = 0; for (let v = Math.floor(a); v < y1; v++) for (let u = Math.floor(b); u < x1; u++) { const q = Math.min(v + 1, y1) - Math.max(v, a), p = Math.min(u + 1, x1) - Math.max(u, b); if (q <= 0 || p <= 0) continue; s += (v < 0 || v >= r.h || u < 0 || u >= r.w ? 255 : con.d[v * r.w + u]) * q * p; n += q * p; } d[y * w + x] = n ? s / n : 255; }
  return { w, h: TH, d, k, yc };
}
