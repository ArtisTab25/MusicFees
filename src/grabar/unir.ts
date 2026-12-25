// La mejor toma por compás: puntaje de cada compás, elección y unión sin saltos. Sin pantalla.
import type { TakeReport } from "../train/compare";
export interface Pass { x: Float32Array; sr: number; /** segundo de la toma donde empieza cada compás, y al final donde termina el último */ marks: number[] }
/** Puntaje 0–100 de un compás: notas correctas y a tiempo, menos lo que sobra. null = no hay con qué comparar. */
export function barScores(r: TakeReport, a: number, z: number): (number | null)[] { return Array.from({ length: z - a + 1 }, (_, i) => { const b = r.bars.find((x) => x.bar === a + i); if (!b?.notes) return null; const t = b.each.filter((e) => e.got !== null), late = t.length ? t.reduce((s, e) => s + Math.abs(e.late), 0) / t.length : 0; return Math.max(0, Math.round(100 * (b.hit / b.notes) - Math.min(20, late / 5) - Math.min(20, b.extra * 5))); }); }
/** Elige por compás la de mayor puntaje; si dos quedan casi igual, se sigue con la que venía sonando para hacer menos cortes. */
export function choose(s: (number | null)[][], edge = 6): number[] { const n = s[0]?.length ?? 0, out: number[] = []; for (let b = 0; b < n; b++) { let best = 0, v = -1; s.forEach((row, k) => { if ((row[b] ?? -1) > v) { v = row[b] ?? -1; best = k; } }); const p = out[b - 1]; out.push(p !== undefined && (s[p][b] ?? -1) >= v - edge ? p : best); } return out; }
/** Segundo (dentro de ±`win`) donde las dos tomas suenan menos: ahí se corta. */
export function quietCut(A: Pass, B: Pass, i: number, win = 0.06): number {
  const sr = A.sr, w = Math.round(sr * 0.006), e = (p: Pass, d: number) => { const c = Math.round((p.marks[i] + d) * sr); let s = 0; for (let k = c - w; k < c + w; k++) { const v = p.x[k] ?? 0; s += v * v; } return s; };
  // Justo antes del compás es mejor que después: no se come el ataque.
  let best = 0, m = Infinity; for (let d = -win; d <= win * 0.25; d += 0.004) { const v = (e(A, d) + e(B, d)) * (1 + Math.abs(d) * 2) + 1e-9 * Math.abs(d); if (v < m) { m = v; best = d; } } return best;
}
/** Une los compases elegidos. Cada compás dura lo que en la primera toma; los cambios llevan un cruce corto. */
export function join(ps: Pass[], pick: number[], fade = 0.012): Pass {
  const R = ps[0], sr = R.sr, n = pick.length, t0 = R.marks[0], lead = Math.min(...ps.map((p) => p.marks[0]), 0.25), len = Math.max(1, Math.round((R.marks[n] - t0 + lead) * sr)), out = new Float32Array(len), F = Math.max(8, Math.round(fade * sr)), at = (i: number) => Math.round((lead + R.marks[i] - t0) * sr);
  const cut: number[] = []; for (let i = 1; i < n; i++) cut[i] = pick[i] === pick[i - 1] ? 0 : Math.round(quietCut(ps[pick[i - 1]], ps[pick[i]], i) * sr);
  let i = 0; while (i < n) {
    let j = i; while (j + 1 < n && pick[j + 1] === pick[i]) j++; const p = ps[pick[i]];
    const from = i ? at(i) + cut[i] - F : 0, to = j + 1 < n ? at(j + 1) + cut[j + 1] + F : len;
    // Cada compás se toma desde su propio inicio en esa toma (el reloj de cada una puede correr un poco distinto).
    const src = Math.round(p.marks[i] * sr) - at(i);
    for (let k = Math.max(0, from); k < Math.min(len, to); k++) { let g = 1; if (i && k < from + 2 * F) g = Math.sin(((k - from) / (2 * F)) * (Math.PI / 2)); if (j + 1 < n && k >= to - 2 * F) g *= Math.cos(((k - to + 2 * F) / (2 * F)) * (Math.PI / 2)); out[k] += (p.x[k + src] ?? 0) * g; }
    i = j + 1;
  }
  return { x: out, sr, marks: Array.from({ length: n + 1 }, (_, q) => lead + R.marks[q] - t0) };
}
