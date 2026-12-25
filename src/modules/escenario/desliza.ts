// La hoja que se desliza sola: a qué altura debe ir en cada momento, y qué anunciar antes de cada sección. Sin pantalla.
export interface Step { /** ms desde que arrancó */ t0: number; t1: number; /** altura del renglón dentro de la hoja */ y: number; si: number; bi: number }
interface Run { y: number; t0: number; t1: number }
/** Junta los compases seguidos del mismo renglón. */
export function rows(p: Step[]): Run[] { const out: Run[] = []; for (const x of p) { const l = out[out.length - 1]; if (l && Math.abs(l.y - x.y) < 4) l.t1 = x.t1; else out.push({ y: x.y, t0: x.t0, t1: x.t1 }); } return out; }
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
export const LEAP = 650;
/** Altura en el momento `t`. Hacia abajo baja parejo durante todo el renglón; si hay que regresar (repetición) o saltar lejos, se queda quieta y brinca al final. */
export function glideAt(r: Run[], t: number, far: number): number {
  if (!r.length) return 0; let i = 0; while (i + 1 < r.length && t >= r[i + 1].t0) i++; const a = r[i], b = r[i + 1]; if (!b || t <= a.t0) return a.y; const d = b.y - a.y;
  if (d > 0 && d <= far) return a.y + d * Math.min(1, (t - a.t0) / Math.max(1, b.t0 - a.t0)); const L = Math.min(LEAP, (b.t0 - a.t0) * 0.5); return t < b.t0 - L ? a.y : a.y + d * ease(Math.min(1, (t - (b.t0 - L)) / L));
}
export interface Notice { si: number; /** compases que faltan para entrar; 0 = es el compás de antes y se cuentan los tiempos */ bars: number }
type Bar1 = { si: number; bi: number };
/** ¿Empieza una sección en el compás `i`? También cuenta la misma sección cuando se repite completa. */
const opens = (p: Bar1[], i: number) => i === 0 || p[i].si !== p[i - 1].si || p[i].bi === 0;
/** Qué sección viene, si falta poco. `null` cuando no hay cambio cerca. */
export function upcoming(p: Bar1[], k: number, ahead = 2): Notice | null { for (let i = 1; i <= ahead && k + i < p.length; i++) if (opens(p, k + i)) return { si: p[k + i].si, bars: i - 1 }; return null; }
/** A qué compás lleva «sección siguiente» o «anterior» desde el compás `k`. La anterior regresa primero al inicio de la que suena. */
export function sectionJump(p: Bar1[], k: number, dir: 1 | -1): number | null {
  if (dir > 0) { for (let i = k + 1; i < p.length; i++) if (opens(p, i)) return i; return null; }
  let a = Math.min(k, p.length - 1); while (a > 0 && !opens(p, a)) a--; if (a < k || a === 0) return a; a--; while (a > 0 && !opens(p, a)) a--; return a;
}
/** Compás `n` de `of` dentro de la sección que suena. */
export function place(p: Bar1[], k: number): { n: number; of: number } { let a = k, b = k; while (a > 0 && !opens(p, a)) a--; while (b + 1 < p.length && !opens(p, b + 1)) b++; return { n: k - a + 1, of: b - a + 1 }; }
