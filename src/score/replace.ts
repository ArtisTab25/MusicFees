// Buscar y reemplazar en toda la canción (o en una pista): acordes, trastes, notas, efectos y textos.
// Todo se traduce a operaciones normales (setVoice, chordDef), así se deshace de un golpe y viaja al dúo.
import type * as at from "@coderline/alphatab";
import { G6, voicings } from "./chords";
import { parseChord } from "../modules/escenario/chart";
import { beatToClip, kindOf, voiceAt, voiceIds, type ClipBeat, type ClipNote, type NoteFx, type Op } from "./model";

type Score = at.model.Score;
export type FindKind = "chord" | "fret" | "pitch" | "fx" | "text";
export interface FindQuery {
  kind: FindKind;
  /** Lo que se busca: nombre de acorde, traste, nota («Do», «C#», «Mi4»), efecto o texto. */
  from: string;
  /** Por qué se cambia; vacío en efectos = quitar el efecto; en texto = borrarlo. */
  to: string;
  /** Solo en esta cuerda, contada como la ve el músico (1 = la más aguda); 0 = cualquiera. */
  str?: number;
  /** Solo esta pista; -1 = todas. */
  t: number;
}
export interface FindResult { count: number; bars: number; ops: Op[]; error?: string }

const ES = ["do", "do#", "re", "re#", "mi", "fa", "fa#", "sol", "sol#", "la", "la#", "si"];
const EN = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
/** «Do», «c#», «Mib», «Sol4», «A3» → clase de altura y octava (si la trae). */
export function readNote(s: string): { pc: number; oct: number | null } | null {
  const m = /^\s*(do|re|mi|fa|sol|la|si|[a-g])\s*(#|♯|b|♭)?\s*(-?\d)?\s*$/i.exec(s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  if (!m) return null;
  const base = m[1].toLowerCase();
  let pc = ES.indexOf(base);
  if (pc < 0) pc = EN.indexOf(base);
  if (pc < 0) return null;
  if (m[2] === "#" || m[2] === "♯") pc++;
  if (m[2] === "b" || m[2] === "♭") pc--;
  return { pc: (pc + 12) % 12, oct: m[3] != null ? Number(m[3]) : null };
}
const midiOf = (n: { pc: number; oct: number }) => (n.oct + 1) * 12 + n.pc;

export const FX_NAMES: Record<NoteFx, string> = {
  hammer: "Ligado (hammer/pull)", slide: "Slide", bend: "Bend", vibrato: "Vibrato", palmMute: "Palm mute", letRing: "Dejar sonar",
  dead: "Nota muerta", ghost: "Nota fantasma", accent: "Acento", heavyAccent: "Acento fuerte", harmonic: "Armónico", staccato: "Staccato", tie: "Ligadura",
};

/** Dos nombres de acorde que suenan igual («F#m» y «Fa#m», «Bbmaj7» y «Sib7M»). */
export function sameChord(a: string, b: string) {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const x = parseChord(a.trim()), y = parseChord(b.trim());
  return !!x && !!y && x.root === y.root && x.type.k === y.type.k && x.bass === y.bass;
}

/** Planea el reemplazo: cuántas coincidencias hay, en cuántos compases y las operaciones que lo hacen. */
export function planReplace(score: Score, q: FindQuery): FindResult {
  const tracks = q.t >= 0 ? [q.t] : score.tracks.map((_, i) => i);
  const ops: Op[] = [];
  let count = 0;
  const bars = new Set<number>();

  if (q.kind === "chord") {
    if (!q.from.trim()) return { count: 0, bars: 0, ops, error: "Escribe el acorde que buscas." };
    const target = q.to.trim() ? parseChord(q.to.trim()) : null;
    if (q.to.trim() && !target) return { count: 0, bars: 0, ops, error: `«${q.to}» no parece un acorde.` };
    for (const t of tracks) {
      const tr = score.tracks[t], st = tr.staves[0];
      const ids = [...(st.chords ?? new Map()).entries()].filter(([, c]) => sameChord(c.name, q.from)).map(([id]) => id);
      if (!ids.length) continue;
      const used = new Set<string>();
      st.bars.forEach((bar, b) => bar.voices.forEach((v) => v.beats.forEach((x) => { if (x.chordId && ids.includes(x.chordId)) { count++; bars.add(b); used.add(x.chordId); } })));
      if (!target) continue;
      const guitar = kindOf(tr) === "tab" && st.tuning.join() === G6.join();
      const v = guitar ? voicings(target.root, target.type)[0] : null;
      for (const id of ids) ops.push({ k: "chordDef", t, id, name: q.to.trim(), frets: v ? v.frets : [], diagram: !!v });
    }
    return { count, bars: bars.size, ops };
  }

  const fx = q.kind === "fx" ? (Object.keys(FX_NAMES) as NoteFx[]).find((k) => k === q.from) : undefined;
  const fxTo = q.kind === "fx" && q.to ? (Object.keys(FX_NAMES) as NoteFx[]).find((k) => k === q.to) : undefined;
  if (q.kind === "fx" && !fx) return { count: 0, bars: 0, ops, error: "Elige el efecto que buscas." };
  const fFrom = q.kind === "fret" ? Number(q.from) : NaN, fTo = q.kind === "fret" ? Number(q.to) : NaN;
  if (q.kind === "fret" && (!Number.isInteger(fFrom) || fFrom < 0 || fFrom > 30)) return { count: 0, bars: 0, ops, error: "Escribe el traste que buscas (0 a 30)." };
  if (q.kind === "fret" && (!Number.isInteger(fTo) || fTo < 0 || fTo > 30)) return { count: 0, bars: 0, ops, error: "Escribe el traste nuevo (0 a 30)." };
  const pFrom = q.kind === "pitch" ? readNote(q.from) : null, pTo = q.kind === "pitch" ? readNote(q.to) : null;
  if (q.kind === "pitch" && !pFrom) return { count: 0, bars: 0, ops, error: `«${q.from}» no parece una nota (Do, Re#, Sol4, A3…).` };
  if (q.kind === "pitch" && !pTo) return { count: 0, bars: 0, ops, error: `«${q.to}» no parece una nota.` };
  if (q.kind === "text" && !q.from) return { count: 0, bars: 0, ops, error: "Escribe el texto que buscas." };

  let strWanted = 0;
  const noteHit = (n: ClipNote): ClipNote | null => {
    if (q.kind === "fret") {
      if (n.fret == null || n.str == null || n.fret !== fFrom || (strWanted && n.str !== strWanted)) return null;
      return { ...n, fret: fTo, pitch: n.pitch != null ? n.pitch + (fTo - fFrom) : undefined };
    }
    if (q.kind === "pitch") {
      if (n.pitch == null || n.drum != null) return null;
      const pc = ((n.pitch % 12) + 12) % 12, oct = Math.floor(n.pitch / 12) - 1;
      if (pc !== pFrom!.pc || (pFrom!.oct != null && oct !== pFrom!.oct)) return null;
      // Sin octava: la nota nueva queda lo más cerca posible de la vieja.
      let p: number;
      if (pTo!.oct != null) p = midiOf({ pc: pTo!.pc, oct: pTo!.oct });
      else { const d = (((pTo!.pc - pc) % 12) + 12) % 12; p = n.pitch + (d > 6 ? d - 12 : d); }
      return { ...n, pitch: p, fret: undefined };
    }
    if (q.kind === "fx") {
      if (!n.fx.includes(fx!)) return null;
      const rest = n.fx.filter((f) => f !== fx);
      return { ...n, fx: fxTo && !rest.includes(fxTo) ? [...rest, fxTo] : rest, ...(fx === "bend" ? { bend: undefined } : {}) };
    }
    return null;
  };

  for (const t of tracks) {
    const tr = score.tracks[t];
    if (q.kind === "fret" && kindOf(tr) !== "tab") continue;
    if (q.kind === "pitch" && kindOf(tr) === "drums") continue;
    const nBars = tr.staves[0].bars.length;
    // alphaTab cuenta las cuerdas desde la grave (1); el músico, desde la aguda.
    strWanted = q.str ? tr.staves[0].tuning.length - q.str + 1 : 0;
    for (let b = 0; b < nBars; b++) for (const v of voiceIds(tr, b)) {
      const voice = voiceAt(tr, b, v);
      if (!voice) continue;
      let changed = false;
      const beats: ClipBeat[] = voice.beats.map((x) => {
        const cb = beatToClip(tr, x);
        if (q.kind === "text") {
          if (!cb.text || !cb.text.toLowerCase().includes(q.from.toLowerCase())) return cb;
          count++; changed = true;
          const re = new RegExp(q.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
          return { ...cb, text: cb.text.replace(re, q.to).trim() || null };
        }
        let hit = false;
        const notes = cb.notes.map((n) => { const r = noteHit(n); if (r) { hit = true; count++; return r; } return n; });
        if (!hit) return cb;
        changed = true;
        return { ...cb, notes };
      });
      if (changed) { bars.add(b); ops.push({ k: "setVoice", t, b, v, beats }); }
    }
  }
  return { count, bars: bars.size, ops };
}
