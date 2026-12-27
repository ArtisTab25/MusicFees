// Las barras de compás de un renglón ya derecho y sin líneas: dónde están, cuáles llevan puntos de repetición, las casillas
// que van arriba y los compases de espera. Se separan de las plicas de las notas por dónde empiezan y dónde acaban.
import type { Gray } from "../imagen";
import { PASO, PRIMERA } from "./pentagrama";
import { trazos } from "./tira";

export interface Barra { x: number; /** ancho que ocupa (doble, con alas) */ x0: number; x1: number; doble: boolean; abre: boolean; cierra: boolean; /** qué tan clara está, 0–1 */ p: number }
export interface Compases { barras: Barra[]; casillas: { x0: number; x1: number }[]; esperas: { x0: number; x1: number }[] }
const TINTA = 214, ULT = PRIMERA + 4 * PASO, S4 = 4 * PASO;

export function compases(r: Gray): Compases {
  const { w, h } = r, on = (x: number, y: number) => x >= 0 && x < w && y >= 0 && y < h && r.d[Math.round(y) * w + Math.round(x)] < TINTA;
  const near = (x: number, y: number) => on(x, y) || on(x - 1, y) || on(x + 1, y);
  // Cada columna, con la inclinación que mejor la llena de la línea de arriba a la de abajo.
  type C = { x: number; c: number; m: number; up: number; dn: number; side: number }; const cs: C[] = [];
  for (let x = 2; x < w - 2; x++) {
    let best = 0, m = 0; for (let k = -0.24; k <= 0.241; k += 0.06) { let n = 0; for (let i = 0; i <= S4; i += 2) { const y = PRIMERA + i; if (near(x + (i - S4 / 2) * k, y)) n++; } const c = n / (S4 / 2 + 1) - Math.abs(k) * 0.1; if (c > best) { best = c; m = k; } }
    if (best < 0.6) continue;
    const at = (y: number) => x + (y - PRIMERA - S4 / 2) * m; let up = 0, dn = 0, gap = 0; for (let y = PRIMERA - 3; y > PRIMERA - PASO * 2; y--) { if (near(at(y), y)) { up = PRIMERA - y; gap = 0; } else if (++gap > 3) break; } gap = 0; for (let y = ULT + 3; y < ULT + PASO * 2; y++) { if (near(at(y), y)) { dn = y - ULT; gap = 0; } else if (++gap > 3) break; }
    // Tinta pegada a los lados: una cabeza de nota o un corchete.
    let side = 0; for (const e of [-9, -7, 7, 9]) for (let y = PRIMERA + 3; y < ULT + PASO * 0.8; y += 2) if (on(at(y) + e, y)) side++;
    cs.push({ x, c: best, m, up, dn, side: side / 40 });
  }
  const g: C[][] = []; for (const c of cs) { const l = g[g.length - 1]; if (l && c.x - l[l.length - 1].x <= 3) l.push(c); else g.push([c]); }
  const grueso = g.filter((l) => l.some((q) => q.c > 0.85)).map((l) => l[l.length - 1].x - l[0].x).sort((a, b) => a - b), tipo = grueso[grueso.length >> 1] ?? 5;
  let bs: Barra[] = []; for (const l of g) { const b = l.reduce((a, c) => (c.c - c.side * 0.1 > a.c - a.side * 0.1 ? c : a)), pen = Math.max(0, b.up - PASO * 0.45) / PASO * 0.12 + Math.max(0, b.dn - PASO * 0.45) / PASO * 0.3 + Math.min(0.35, b.side * 0.5), wide = l[l.length - 1].x - l[0].x; bs.push({ x: b.x, x0: l[0].x, x1: l[l.length - 1].x, doble: wide > Math.max(PASO * 0.42, tipo * 1.65) && b.c > 0.8, abre: false, cierra: false, p: b.c - pen + (wide > PASO * 0.5 ? 0.25 : 0) }); }
  // Dos barras juntas son una doble.
  const j: Barra[] = []; for (const b of bs) { const a = j[j.length - 1]; if (a && b.x0 - a.x1 < PASO * 1.1 && Math.max(a.p, b.p) > 0.6 && Math.min(a.p, b.p) > 0.6 && b.x1 - a.x0 < PASO * 1.6) { a.x1 = b.x1; a.x = (a.x0 + a.x1) / 2; a.doble = true; a.p = Math.min(1.2, Math.max(a.p, b.p) + 0.25); } else j.push(b); } bs = j;
  // Los dos puntos (o rayitas) junto a una barra doble: tinta en los dos espacios de en medio y nada en los de afuera.
  const T = trazos(r, 205), hay = (x0: number, a: number, z: number) => { let n = 0; for (let x = x0; x < x0 + 11; x++) for (let y = Math.round(PRIMERA + a * PASO); y <= PRIMERA + z * PASO; y++) if (x >= 0 && x < w && r.d[y * w + x] < 205) n++; return n; };
  const puntos = (a: number, z: number) => { for (let x = Math.round(a); x + 11 <= z; x++) if (hay(x, 1.12, 1.95) >= 6 && hay(x, 2.05, 2.88) >= 6 && hay(x, 0.15, 0.8) <= 6 && hay(x, 3.2, 3.85) <= 6 && hay(x - 3, 1.05, 2.95) - hay(x, 1.05, 2.95) < 26) return true; return false; };
  for (const b of bs) if (b.doble) { b.cierra = puntos(b.x0 - PASO * 2.1, b.x0 - 1); b.abre = puntos(b.x1 + 2, b.x1 + PASO * 2.1); }
  for (const b of bs) if (b.abre || b.cierra) b.p += 0.15;
  // Casillas: una raya larga arriba, con su esquina.
  const casillas = T.filter((t) => t.x1 - t.x0 > PASO * 3.2 && t.x1 - t.x0 < w * 0.5 && t.y0 > 2 && t.y0 < PRIMERA - PASO * 1.6 && t.y1 - t.y0 > PASO * 0.8 && t.n < (t.x1 - t.x0) * 14).filter((t) => { let n = 0; for (let x = t.x0; x < t.x1; x++) { for (let y = t.y0; y < Math.min(t.y1, t.y0 + PASO); y++) if (on(x, y)) { n++; break; } } return n > (t.x1 - t.x0) * 0.8 && Math.max(...[0, 2, 4, 6].map((q) => { let v = 0; for (let y = t.y0; y < t.y1; y++) if (on(t.x0 + q, y)) v++; return v; })) > (t.y1 - t.y0) * 0.6; }).map((t) => ({ x0: t.x0, x1: t.x1 })).sort((a, b) => a.x0 - b.x0);
  // Compases de espera: una raya gruesa y horizontal a media altura, entre dos topes.
  const tope = (x: number, y: number) => { let v = 0; for (const e of [-6, -4, -2, 0, 2, 4, 6]) { let n = 0; for (let k = -PASO; k <= PASO; k++) if (near(x + e, y + k)) n++; v = Math.max(v, n); } return v > PASO * 1.1; };
  const esperas: { x0: number; x1: number }[] = []; for (const y of [PRIMERA + 1.5 * PASO, PRIMERA + 2 * PASO, PRIMERA + 2.5 * PASO]) { let a = -1; for (let x = 0; x <= w; x++) { let n = 0; if (x < w) for (let e = -5; e <= 5; e++) if (on(x, y + e)) n++; const ok = n >= 2 && n <= 9; if (ok && a < 0) a = x; if (!ok && a >= 0) { if (x - a > PASO * 1.3 && x - a < PASO * 8 && tope(a, y) && tope(x - 1, y) && !esperas.some((q) => a < q.x1 && x > q.x0)) esperas.push({ x0: a, x1: x }); a = -1; } } }
  return { barras: bs, casillas, esperas };
}
