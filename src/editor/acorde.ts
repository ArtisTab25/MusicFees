// Escribir un acorde por su nombre en el tiempo del cursor: las notas (con una forma que quepa en esa afinación) y su nombre.
import type { Editor } from "./editor";
import type { Op } from "../score/model";
import { G6, byDifficulty, keysVoicing, voicings } from "../score/chords";
import { parseChord } from "../modules/escenario/chart";
import { ponerNombre } from "../score/nombrar";

const mod = (x: number) => ((x % 12) + 12) % 12, formas = new Map<string, number[] | null>();
/** Trastes (de la cuerda aguda a la grave, -1 = no suena) para un acorde en cualquier afinación. En el bajo, solo la fundamental. */
export function formaEn(tuning: number[], capo: number, name: string): number[] | null {
  const c = parseChord(name); if (!c || !tuning.length) return null; const n = tuning.length, bass = c.bass ?? c.root, key = `${tuning}|${capo}|${name}`, hit = formas.get(key); if (hit !== undefined) return hit?.slice() ?? null;
  const save = (f: number[] | null) => { formas.set(key, f); return f?.slice() ?? null; };
  if (n <= 5 && Math.max(...tuning) < 56) { let best = -1, at = 99; tuning.forEach((t, i) => { const f = mod(bass - t - capo); if (f < at) { at = f; best = i; } }); return save(tuning.map((_, i) => (i === best ? at : -1))); }
  if (tuning.join() === G6.join() && !capo && c.bass == null) { const v = byDifficulty(voicings(c.root, c.type))[0]; if (v) return save(v.frets.slice()); }
  // Búsqueda corta: en cada zona del mástil, la nota del acorde más cercana en cada cuerda, desde el bajo hacia arriba.
  const pcs = [...new Set(c.type.iv.map((x) => mod(c.root + x)).concat(bass))], need = c.type.iv.filter((x) => mod(x) !== 7 && !(c.type.opt ?? []).includes(x)).map((x) => mod(c.root + x)); let best: number[] | null = null, cost = Infinity;
  for (let w = 0; w <= 9; w++) for (let low = n - 1; low >= Math.max(2, n - 3); low--) {
    const f = Array<number>(n).fill(-1), at = (i: number, only?: number) => { for (const x of [0, w || 1, (w || 1) + 1, (w || 1) + 2, (w || 1) + 3]) { const p = mod(tuning[i] + capo + x); if (only !== undefined ? p === only : pcs.includes(p)) return x; } return -1; };
    f[low] = at(low, bass); if (f[low] < 0) continue; const got = new Set([bass]);
    for (let i = low - 1; i >= 0; i--) { const falta = need.filter((p) => !got.has(p)); let x = -1; for (const p of falta) { x = at(i, p); if (x >= 0) break; } if (x < 0) x = at(i); f[i] = x; if (x >= 0) got.add(mod(tuning[i] + capo + x)); }
    if (need.some((p) => !got.has(p))) continue; const on = f.filter((x) => x > 0), dedos = new Set(on).size === 1 ? 1 : on.length - (on.filter((x) => x === Math.min(...on)).length > 1 ? on.filter((x) => x === Math.min(...on)).length - 1 : 0); if (dedos > 4) continue;
    const k = w * 0.7 + (n - 1 - low) * 0.8 + dedos * 0.6 + (on.length ? Math.max(...on) - Math.min(...on) : 0) * 0.5 + f.slice(0, low).filter((x) => x < 0).length * 2; if (k < cost) { cost = k; best = f; }
  }
  return save(best);
}
/** Escribe el acorde (notas y nombre). `frets` si ya se tiene la forma. Devuelve qué pasó, en palabras. */
export function escribirAcorde(ed: Editor, name: string, frets?: number[] | null): string {
  const b = ed.beat, st = ed.track.staves[0], r = ed.ref(), c = parseChord(name); if (!b) return "Pon el cursor en un tiempo."; if (ed.kind === "drums") return "Esta pista es de percusión: no lleva acordes."; if (!c) return `No entiendo «${name}».`;
  const ops: Op[] = b.isRest && b.voice.beats.length === 1 && b.duration !== ed.curDur ? [{ k: "dur", ...r, dur: ed.curDur }] : []; if (b.notes.length) ops.push({ k: "clear", ...r });
  let f: number[] = [];
  if (ed.kind === "tab") { f = (frets?.length === st.tuning.length ? frets : formaEn(st.tuning, st.capo, name)) ?? []; if (!f.length) return `No encontré una forma cómoda de ${name} en esta afinación.`; f.forEach((x, i) => { if (x >= 0) ops.push({ k: "fret", ...r, str: st.tuning.length - i, fret: x }); }); }
  else { const v = keysVoicing(c.root, c.type, 5, 4), low = 36 + (c.bass ?? c.root); for (const m of ed.cursor.v >= 4 ? [low + 12] : c.bass != null || !ed.grand ? [...new Set([c.bass != null ? low + 12 : v[0], ...v])] : v) ops.push({ k: "pitch", ...r, pitch: m, on: true }); }
  ops.push(...ponerNombre(ed.score, r, name, f.filter((x) => x >= 0).length > 1 ? f : [])); ed.cut(); ed.commit(ops); return `${name} en el compás ${r.b + 1}.`;
}
