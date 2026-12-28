// Meter, partir y juntar tiempos sin rehacer el compás: lo que se recorre se come primero los silencios del final.
import type * as at from "@coderline/alphatab";
import { barCapacity, beatAt, beatTicks, beatToClip, voiceAt, voiceUsed, type BeatRef, type ClipBeat, type Op } from "./model";
import { clipTicks, restsFor } from "./clip";

type Score = at.model.Score;
export interface Plan { ops: Op[]; /** dónde queda el cursor */ i: number; /** lo que se pasa del compás, en ticks */ over: number; why?: string }
const no = (i: number, why: string): Plan => ({ ops: [], i, over: 0, why });

/** Un tiempo vacío antes o después del cursor. Si el compás ya estaba lleno, se acortan los silencios del final. */
export function planInsertar(sc: Score, r: BeatRef, dur: number, dots: number, after: boolean): Plan {
  const voice = voiceAt(sc.tracks[r.t], r.b, r.v), mb = sc.masterBars[r.b]; if (!voice || !mb) return no(r.i, "Pon el cursor en un compás.");
  const ref = { t: r.t, b: r.b, v: r.v }, only = voice.beats.length === 1 && voice.beats[0].isEmpty;
  // Compás en blanco: el primer tiempo toma la figura elegida.
  if (only) return { ops: [{ k: "dur", ...ref, i: 0, dur }, ...(voice.beats[0].dots !== dots ? [{ k: "dots", ...ref, i: 0, n: dots } as Op] : [])], i: 0, over: 0 };
  const at0 = after ? r.i : r.i - 1, ops: Op[] = [], need = clipTicks({ dur, dots, tup: 0, notes: [] }); let over = voiceUsed(voice) + need - barCapacity(mb), n = voice.beats.length, back = 0;
  for (let k = n - 1; k > at0 && over > 1; k--) { const x = voice.beats[k]; if (x.notes.length) break; ops.push({ k: "delBeat", ...ref, i: k }); over -= beatTicks(x); n--; }
  if (over < -1) { back = -over; over = 0; if (!ops.length) back = 0; }
  ops.push({ k: "insBeat", ...ref, after: at0, dur, dots }); n++;
  if (back > 0) restsFor(back).forEach((x, k) => ops.push({ k: "insBeat", ...ref, after: n - 1 + k, dur: x.dur, dots: x.dots }));
  return { ops, i: at0 + 1, over: Math.max(0, over) };
}
const todo = (sc: Score, r: BeatRef): ClipBeat[] => { const tr = sc.tracks[r.t]; return voiceAt(tr, r.b, r.v)!.beats.map((x) => beatToClip(tr, x)); };
/** Parte el tiempo en 2 o en 3 (tresillo) con las mismas notas. */
export function planPartir(sc: Score, r: BeatRef, en: 2 | 3): Plan {
  const b = beatAt(sc, r); if (!b) return no(r.i, "Pon el cursor en un tiempo."); if (b.duration >= 64) return no(r.i, "Ya es la figura más corta."); if (en === 3 && (b.hasTuplet || b.dots)) return no(r.i, "Un tresillo se saca de una figura sin puntillo.");
  const l = todo(sc, r), c = l[r.i], base = { ...c, dur: c.dur * 2, ...(en === 3 ? { tup: 3 } : {}), slur: undefined };
  const otra: ClipBeat = { ...base, text: null, ch: undefined, ly: undefined, notes: base.notes.map((n) => ({ ...n, fx: n.fx.filter((f) => f !== "tie") })) }; l.splice(r.i, 1, base, ...Array.from({ length: en - 1 }, () => ({ ...otra })));
  return { ops: [{ k: "setVoice", t: r.t, b: r.b, v: r.v, beats: l }], i: r.i, over: 0 };
}
/** Junta el tiempo con el que sigue: suenan las notas de aquí, y duran las dos figuras. */
export function planJuntar(sc: Score, r: BeatRef): Plan {
  const voice = voiceAt(sc.tracks[r.t], r.b, r.v), a = voice?.beats[r.i], z = voice?.beats[r.i + 1]; if (!a) return no(r.i, "Pon el cursor en un tiempo."); if (!z) return no(r.i, "Es el último tiempo del compás.");
  if (a.hasTuplet || z.hasTuplet) return no(r.i, "Los tresillos no se juntan."); const want = beatTicks(a) + beatTicks(z);
  for (const dur of [1, 2, 4, 8, 16, 32, 64]) for (const dots of [0, 1, 2]) if (Math.abs(clipTicks({ dur, dots, tup: 0, notes: [] }) - want) < 1) { const l = todo(sc, r), notas = l[r.i].notes.length ? l[r.i].notes : l[r.i + 1].notes; l.splice(r.i, 2, { ...l[r.i], ...(l[r.i].ch ? {} : { ch: l[r.i + 1].ch }), dur, dots, notes: notas, slur: undefined }); return { ops: [{ k: "setVoice", t: r.t, b: r.b, v: r.v, beats: l }], i: r.i, over: 0 }; }
  return no(r.i, "Esas dos figuras juntas no hacen una sola.");
}
