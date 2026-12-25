// Ensayo de letra: qué sílaba va en cada nota y qué tan a tiempo cayó cuando te grabas.
import type { Score } from "../arreglo/base";
export interface Syl { text: string; /** la palabra sigue en la sílaba que viene */ cont: boolean; tick: number; end: number; bar: number; /** altura de la melodía */ midi: number }
/** Sílabas escritas bajo las notas de una pista, en orden. */
export function syllables(sc: Score, t: number, a = 0, z = sc.masterBars.length - 1): Syl[] {
  const out: Syl[] = []; for (let b = a; b <= z; b++) for (const x of sc.tracks[t].staves[0].bars[b]?.voices[0]?.beats ?? []) { const s = sc.masterBars[b].start + x.playbackStart, e = s + x.playbackDuration, l = x.lyrics?.[0]?.trim(); if (l && x.notes.length) out.push({ text: l.replace(/-$/, "").replace(/‿/g, " "), cont: /-$/.test(l), tick: s, end: e, bar: b, midi: Math.max(...x.notes.map((n) => n.realValue)) }); else if (out.length && x.notes.length && (x.notes.every((n) => n.isTieDestination) || !l) && Math.abs(out[out.length - 1].end - s) < 5) out[out.length - 1].end = e; } return out;
}
/** Renglones para leer: se cortan donde la melodía respira o cada tantas sílabas. */
export function linesOf(l: Syl[], max = 12): Syl[][] { const out: Syl[][] = []; let cur: Syl[] = []; l.forEach((s, i) => { cur.push(s); const n = l[i + 1]; if (!n || (!s.cont && (n.tick - s.end >= 480 || cur.length >= max))) { out.push(cur); cur = []; } }); return out; }
export interface Fall { i: number; late: number | null; mark: "bien" | "tarde" | "antes" | "falta" }
/** `late` en ms por sílaba (null = no se oyó). Se descuenta lo que vas corrido en general: eso es tu frase, no un error. */
export function falls(late: (number | null)[], tol = 110): { list: Fall[]; shift: number } {
  const h = late.filter((x): x is number => x !== null).sort((a, b) => a - b), shift = h.length >= 4 ? h[h.length >> 1] : 0; return { shift, list: late.map((x, i) => { if (x === null) return { i, late: null, mark: "falta" as const }; const d = x - shift; return { i, late: Math.round(d), mark: Math.abs(d) <= tol ? "bien" as const : d > 0 ? "tarde" as const : "antes" as const }; }) };
}
/** Empareja cada sílaba (ms) con el ataque más cercano sin cruzar a la vecina. null = no se oyó ninguno ahí. */
export function matchSyl(exp: number[], heard: number[], max = 420): (number | null)[] {
  const h = heard.slice().sort((a, b) => a - b), out: (number | null)[] = exp.map(() => null), used = new Set<number>(), pairs: { i: number; j: number; d: number }[] = [];
  exp.forEach((t, i) => { const lo = Math.max(t - max, i ? t - (t - exp[i - 1]) * 0.6 : -Infinity), hi = Math.min(t + max, i + 1 < exp.length ? t + (exp[i + 1] - t) * 0.6 : Infinity); h.forEach((x, j) => { if (x >= lo && x <= hi) pairs.push({ i, j, d: Math.abs(x - t) }); }); });
  for (const p of pairs.sort((a, b) => a.d - b.d)) if (out[p.i] === null && !used.has(p.j)) { out[p.i] = h[p.j] - exp[p.i]; used.add(p.j); } return out;
}
/** Ataques de dos oídos distintos sin repetir los que caen juntos. */
export const mergeOnsets = (a: number[], b: number[], gap = 0.07) => { const out: number[] = []; for (const t of [...a, ...b].sort((x, y) => x - y)) if (!out.length || t - out[out.length - 1] > gap) out.push(t); return out; };
