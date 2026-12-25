// Escribir en la partitura lo que se toca en el modelo 3D: una nota por toque (el cursor avanza) o un acorde (avanzas tú).
import type { Op } from "../score/model";
import type { Editor } from "./editor";

export interface Touched { midis: number[]; drum: boolean; /** cuerda (1 = la más grave) y traste, cuando el modelo tiene la misma afinación que la pista */ string?: number; fret?: number }
/** Escribe en el tiempo del cursor de la pista `t`. Devuelve por qué no se pudo, o null si quedó escrito. */
export function writeTouched(ed: Editor, t: number, x: Touched, chord: boolean): string | null {
  if (ed.cursor.t !== t) ed.selectTrack(t);
  const b = ed.beat; if (!b || !x.midis.length) return "Pon el cursor en un compás."; const drums = ed.kind === "drums"; if (drums !== x.drum) return drums ? "Esta pista es de percusión: toca una pieza de la batería." : "Esta pista lleva notas, no golpes.";
  const ref = ed.ref(), ops: Op[] = [], st = ed.track.staves[0];
  if (b.isRest && b.voice.beats.length === 1 && b.duration !== ed.curDur) ops.push({ k: "dur", ...ref, dur: ed.curDur });
  if (!chord && b.notes.length) ops.push({ k: "clear", ...ref });
  for (const m of x.midis) {
    if (drums) { ops.push({ k: "perc", ...ref, art: ed.track.percussionArticulations.findIndex((a) => a.outputMidiNumber === m), on: true, midi: m }); continue; }
    if (ed.kind === "notation") { ops.push({ k: "pitch", ...ref, pitch: m, on: true }); continue; }
    let str = x.string ?? 0, fret = x.fret ?? 0;
    if (!str) {
      const n = st.tuning.length, used = new Set(chord ? b.notes.map((q) => q.string) : []), near = ed.noteAtCursor()?.fret ?? 0; let best = Infinity;
      for (let s = 1; s <= n; s++) { const f = m - st.tuning[n - s] - st.capo, cost = Math.abs(f - near) + (f > 12 ? 4 : 0); if (f >= 0 && f <= 24 && !used.has(s) && cost < best) { best = cost; str = s; fret = f; } }
      if (!str) return "Esa nota no cabe en la afinación de esta pista.";
    }
    ops.push({ k: "fret", ...ref, str, fret });
  }
  const from = ed.depth, at = { ...ed.cursor }; ed.cut(); ed.commit(ops); if (ed.depth === from) return null; if (!chord) ed.advance();
  if (last?.ed !== ed) last = { ed, l: [] }; last.l = last.l.filter((q) => q.to <= from); last.l.push({ from, to: ed.depth, at }); return null;
}
let last: { ed: Editor; l: { from: number; to: number; at: Editor["cursor"] }[] } | null = null;
/** Deshace el último toque completo (la nota y el avance) y regresa el cursor a su lugar. Si después hubo otro cambio, deshace ese. */
export function undoTouched(ed: Editor) {
  const m = last?.ed === ed ? last.l.at(-1) : undefined; if (!m || ed.depth !== m.to) { ed.undo(); return; } last!.l.pop(); while (ed.depth > m.from) ed.undo(); ed.setCursor(m.at);
}
