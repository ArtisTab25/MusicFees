// Tu afinación contra la partitura: cuántos cents arriba o abajo y qué tan tarde entró cada nota. Sin pantalla.
export interface Frame { /** tick de la canción */ k: number; /** altura cantada o tocada (MIDI con decimales); null = no se oye altura clara */ m: number | null }
export interface Target { s: number; e: number; p: number; b: number; i: number; v: number }
export interface Tuned { n: Target; /** cents: + arriba, − abajo; null = no te oí */ cents: number | null; /** qué tanto se movió la altura (cents) */ sway: number; /** ticks que tardó en llegar a la nota */ late: number }
/** Distancia en semitonos a la nota escrita; con `oct`, a la octava más cercana. */
export const off = (m: number, p: number, oct: boolean) => { const d = m - p; return oct ? d - Math.round(d / 12) * 12 : d; };
const med = (l: number[]) => { const s = l.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
/** Resumen por nota. El arranque (ataque, portamento) se deja fuera del promedio. */
export function perNote(ns: Target[], fr: Frame[], oct = true): Tuned[] {
  return ns.map((n) => {
    const l = fr.filter((f) => f.k >= n.s - 40 && f.k < n.e && f.m !== null).map((f) => ({ k: f.k, d: off(f.m!, n.p, oct) })), near = l.filter((x) => Math.abs(x.d) < 0.8), body = near.filter((x) => x.k > n.s + Math.min(200, (n.e - n.s) * 0.25)), use = body.length >= 2 ? body : near;
    if (!l.length) return { n, cents: null, sway: 0, late: 0 }; if (!use.length) return { n, cents: Math.round(Math.max(-12, Math.min(12, med(l.map((x) => x.d)))) * 100), sway: 0, late: 0 };
    const c = med(use.map((x) => x.d)), sway = med(use.map((x) => Math.abs(x.d - c))); return { n, cents: Math.round(c * 100), sway: Math.round(sway * 100), late: Math.max(0, Math.round(near[0].k - n.s)) };
  });
}
export type Verdict = "bien" | "arriba" | "abajo" | "otra" | "callada";
export const verdict = (t: Tuned, tol = 20): Verdict => (t.cents === null ? "callada" : Math.abs(t.cents) >= 80 ? "otra" : t.cents > tol ? "arriba" : t.cents < -tol ? "abajo" : "bien");
/** Si casi todo va corrido hacia el mismo lado, el instrumento está desafinado y no es la ejecución. */
export function drift(l: Tuned[]): number { const c = l.filter((x) => x.cents !== null && Math.abs(x.cents) < 80).map((x) => x.cents!); if (c.length < 5) return 0; const m = med(c), same = c.filter((x) => Math.abs(x - m) <= 12).length; return Math.abs(m) >= 10 && same / c.length >= 0.7 ? m : 0; }
