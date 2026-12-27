// Renglones de pentagrama en una hoja escrita a mano, aunque el papel esté doblado o la foto chueca: se siguen las cinco
// líneas por tramos, se endereza cada renglón a un tamaño fijo y se borran las líneas sin romper los trazos que las cruzan.
import type { Gray } from "../imagen";

/** Distancia entre líneas en el renglón enderezado, y cuánto se ve arriba y abajo de él (en distancias). */
export const PASO = 18, ARRIBA = 6, ABAJO = 3;
export const ALTO = Math.round((ARRIBA + 4 + ABAJO) * PASO), PRIMERA = ARRIBA * PASO;
export interface Pentagrama { /** tramos donde se midió: x y altura de la línea de arriba */ xs: number[]; ys: number[]; gap: number; x0: number; x1: number }

const RAYA = 222;
/** Qué parte de cada fila de un tramo tiene tinta (con un punto de holgura hacia arriba y abajo). */
function perfil(g: Gray, x0: number, x1: number): Float32Array {
  const f = new Float32Array(g.h), w = x1 - x0; for (let x = x0; x < x1; x++) { let run = 0; for (let y = 0; y <= g.h; y++) { const on = y < g.h && g.d[y * g.w + x] < RAYA; if (on) { run++; continue; } if (run && run <= 9) for (let k = Math.max(0, y - run - 1); k < Math.min(g.h, y + 1); k++) f[k]++; run = 0; } }
  for (let y = 0; y < g.h; y++) f[y] = Math.min(1, f[y] / w); return f;
}
/** Los renglones de la hoja, de arriba abajo. */
export function pentagramas(g: Gray): Pentagrama[] {
  const N = 36, sw = g.w / N, P = Array.from({ length: N }, (_, i) => perfil(g, Math.round(i * sw), Math.round((i + 1) * sw)));
  // La separación entre líneas es la misma en toda la hoja: la que mejor explica las franjas del centro.
  const lo = Math.max(6, g.w / 160), hi = g.w / 28; let gap = 0, top = 0; const peine = (f: Float32Array, y: number, d: number) => { let s = 0, m = 0; for (let k = 0; k < 5; k++) { const v = f[Math.round(y + k * d)] ?? 0; s += v; if (v > 0.55) m++; } let e = 0; for (let k = 0; k < 4; k++) e += Math.max(0, (f[Math.round(y + (k + 0.5) * d)] ?? 0) - 0.15); return m >= 3 ? s - e * 0.9 : 0; };
  for (let d = lo; d <= hi; d += 0.25) { let s = 0; for (let i = 4; i < N - 4; i += 3) { const f = P[i]; let last = -1e9; const l: number[] = []; for (let y = 0; y < g.h - 4 * d; y++) { const v = peine(f, y, d); if (v < 3.4) continue; if (y - last > 4 * d) { l.push(v); last = y; } else if (v > l[l.length - 1]) l[l.length - 1] = v; } for (const v of l) s += v - 3; } if (s > top) { top = s; gap = d; } }
  if (!gap) return [];
  // Marcas en cada tramo, y luego se unen con las del tramo de al lado.
  type M = { i: number; y: number; v: number; d: number }; const marks: M[][] = P.map((f, i) => { const l: M[] = []; for (let y = 0; y < g.h - 4 * gap * 0.9; y++) { let v = 0, d = gap; for (const q of [0.94, 0.97, 1, 1.03, 1.06]) { const s = peine(f, y, gap * q); if (s > v) { v = s; d = gap * q; } } if (v < 2.7) continue; const p = l[l.length - 1]; if (p && y - p.y < gap * 2.6) { if (v > p.v) Object.assign(p, { y, v, d }); } else l.push({ i, y, v, d }); } return l; });
  const out: M[][] = []; for (const l of marks) for (const m of l) {
    let best: M[] | null = null, dist = gap * 0.75; for (const c of out) { const z = c[c.length - 1]; if (z.i === m.i || m.i - z.i > 9) continue; const a = c.length > 3 ? c[c.length - 4] : c[0], pend = z.i > a.i ? (z.y - a.y) / (z.i - a.i) : 0, e = Math.abs(m.y - z.y - pend * (m.i - z.i)); if (e < dist + (m.i - z.i) * 0.4) { dist = e; best = c; } }
    if (best) best.push(m); else out.push([m]);
  }
  // Un renglón muy escrito pierde marcas: cada cadena se estira hacia los lados buscando las líneas donde deberían ir.
  const nivel = (i: number, y: number) => { let v = 0, at = y, d = gap; for (let q = Math.round(y - gap * 0.4); q <= y + gap * 0.4; q++) for (const e of [0.96, 1, 1.04]) { if (q < 0) continue; const s = peine(P[i], q, gap * e) - Math.abs(q - y) * 0.03; if (s > v) { v = s; at = q; d = gap * e; } } return { i, y: at, v, d }; };
  const firm = out.filter((c) => c.length >= N * 0.14 && c.reduce((s, m) => s + m.v, 0) / c.length > 2.9).sort((a, b) => b.length - a.length), good: M[][] = [];
  for (const c of firm) {
    const mid = (c[0].y + c[c.length - 1].y) / 2; if (good.some((k) => k.some((m) => c.some((q) => q.i === m.i && Math.abs(q.y - m.y) < gap * 3)) || Math.abs((k[0].y + k[k.length - 1].y) / 2 - mid) < gap * 2)) continue;
    for (const dir of [-1, 1]) { let miss = 0, z = dir < 0 ? c[0] : c[c.length - 1], y = z.y; for (let i = z.i + dir; i >= 0 && i < N && miss < 13; i += dir) { const near = c.filter((m) => Math.abs(m.i - i) <= 5).sort((a, b) => a.i - b.i), a = near[0], b = near[near.length - 1], pend = near.length > 2 ? (b.y - a.y) / (b.i - a.i) : 0, m = nivel(i, y + pend * dir); if (m.v > 1.9) { if (dir < 0) c.unshift(m); else c.push(m); y = m.y; miss = 0; } else { miss++; y += pend * dir; } } }
    if (c.length >= N * 0.4 || (c.length >= N * 0.22 && c.reduce((s, m) => s + m.v, 0) / c.length > 3)) good.push(c);
  }
  good.sort((a, b) => a[0].y - b[0].y);
  return good.map((c) => {
    const xs = c.map((m) => (m.i + 0.5) * sw), raw = c.map((m) => m.y), d = c.map((m) => m.d).sort((a, b) => a - b)[c.length >> 1];
    // Una marca suelta fuera de su sitio se corrige con sus vecinas.
    const ys = raw.map((_, i) => { const l = raw.slice(Math.max(0, i - 1), i + 2).sort((a, b) => a - b); return l.length === 3 ? l[1] : raw[i]; });
    return { xs, ys, gap: d, x0: Math.max(0, (c[0].i - 1.6) * sw), x1: Math.min(g.w, (c[c.length - 1].i + 2.6) * sw) };
  }).filter((s, i, l) => !i || s.ys[0] - l[i - 1].ys[0] > gap * 4.5);
}
export const alturaEn = (s: Pentagrama, x: number): number => { const { xs, ys } = s, n = xs.length; if (n === 1) return ys[0]; let i = 1; while (i < n - 1 && xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1] || 1); return ys[i - 1] + (ys[i] - ys[i - 1]) * Math.max(-0.6, Math.min(1.6, t)); };

/** El renglón derecho y a tamaño fijo. Devuelve también dónde quedó cada columna en la hoja. */
export function enderezar(g: Gray, s: Pentagrama): Gray & { k: number; x0: number } {
  const k = s.gap / PASO, x0 = Math.max(0, s.x0), w = Math.max(1, Math.round((s.x1 - x0) / k)), d = new Uint8Array(w * ALTO).fill(255);
  for (let x = 0; x < w; x++) {
    const u = x0 + x * k, y0 = alturaEn(s, u), i = Math.min(g.w - 2, Math.floor(u)), p = u - i;
    for (let y = 0; y < ALTO; y++) { const v = y0 + (y - PRIMERA) * k, j = Math.floor(v), q = v - j; if (j < 0 || j >= g.h - 1) continue; const o = j * g.w + i; d[y * w + x] = (g.d[o] * (1 - p) + g.d[o + 1] * p) * (1 - q) + (g.d[o + g.w] * (1 - p) + g.d[o + g.w + 1] * p) * q; }
  }
  return { w, h: ALTO, d, k, x0 };
}
/** Borra las líneas donde solo hay línea; donde la cruza un trazo, se queda. `desde` 1 deja la de arriba: las letras se
 *  apoyan en ella y al borrarla una D se queda sin base. */
export function sinLineas(r: Gray, desde = 0): Gray {
  const d = r.d.slice(), w = r.w, on = (x: number, y: number) => r.d[y * w + x] < 200;
  for (let k = desde; k < 5; k++) { const y0 = PRIMERA + k * PASO; let at = y0; for (let x = 0; x < w; x++) {
    // Se sigue la línea de punto en punto: el papel no queda perfecto ni enderezado.
    let y = -1; for (const e of [0, -1, 1, -2, 2, -3, 3]) { const q = Math.round(at) + e; if (Math.abs(q - y0) <= 6 && on(x, q)) { y = q; break; } } if (y < 0) { at += (y0 - at) * 0.02; continue; }
    let a = y, z = y; while (a > 0 && on(x, a - 1)) a--; while (z < r.h - 1 && on(x, z + 1)) z++; const n = z - a + 1; if (n > 7) continue; at += ((a + z) / 2 - at) * 0.3; for (let q = a - 1; q <= z + 1; q++) d[q * w + x] = 255;
  } } return { w, h: r.h, d };
}
