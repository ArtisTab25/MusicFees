// Partes transpositoras (función 23): la trompeta en si♭ lee un tono arriba, el sax alto en mi♭ una sexta mayor arriba…
// Se transporta una copia: la partitura de la canción no cambia y todos siguen sonando igual.
import * as at from "@coderline/alphatab";
import { parseChord } from "../modules/escenario/chart";
import { INSTS, type InstId } from "../modules/aprende/digitacion";

type Track = at.model.Track;
/** Escrita = suena + n. Solo instrumentos de aire: los demás leen lo que está en la partitura. */
const BY: Record<number, InstId> = { 56: "trumpet", 59: "trumpet", 60: "horn", 64: "sax_sop", 65: "sax_alto", 66: "sax_tenor", 67: "sax_bari", 71: "clarinet" };
export interface Part { t: number; name: string; program: number; id: InstId | null; write: number }
/** Tonos para elegir a mano (la tuba o la charcheta que lee en mi♭, un clarinete en la, el trombón en si♭ de banda…). */
export const KEYS: [number, string][] = [[0, "Como suena (en do)"], [2, "En si♭ (un tono arriba)"], [14, "En si♭, octava arriba (tenor, bombardino)"], [9, "En mi♭ (sexta arriba)"], [21, "En mi♭, octava arriba (barítono)"], [-3, "En mi♭ agudo (requinto)"], [7, "En fa (corno)"], [3, "En la (clarinete en la)"], [-12, "Una octava abajo (flautín, flauta dulce)"], [12, "Una octava arriba"]];
export const toneName = (w: number) => KEYS.find((k) => k[0] === w)?.[1] ?? `${w > 0 ? "+" : ""}${w} semitonos`;
/** Lo que ya se corre en pantalla (guitarra y bajo: una octava). */
const shown = (tr: Track) => -tr.staves[0].displayTranspositionPitch;
export function partOf(tr: Track): Part {
  const id = tr.staves[0].isPercussion || tr.staves[0].isStringed ? null : BY[tr.playbackInfo.program] ?? null;
  return { t: tr.index, name: tr.name, program: tr.playbackInfo.program, id, write: tr.staves[0].isPercussion ? 0 : id ? INSTS[id].write : shown(tr) };
}
const fifths = (k: number, semis: number) => { let f = k + ((((semis * 7) % 12) + 12) % 12); while (f > 6) f -= 12; return f < -6 ? f + 12 : f > 6 ? f - 12 : f; };
/** Armadura al subir `semis`; prefiere la que tiene menos alteraciones. */
export function keyUp(key: number, semis: number): number { const f = fifths(key, semis), g = f > 0 ? f - 12 : f + 12; return Math.abs(g) < Math.abs(f) ? g : f; }
/** Cambia (en una copia) cómo se escribe una pista, sin cambiar cómo suena. */
export function writeFor(tr: Track, write: number) {
  if (tr.staves[0].isPercussion) return;
  for (const st of tr.staves) {
    const by = write + st.displayTranspositionPitch; st.displayTranspositionPitch = -write;
    const real = st.bars.flatMap((b) => b.voices.flatMap((v) => v.beats.flatMap((x) => x.notes.map((n) => n.realValue + write)))), mid = real.length ? real.reduce((a, b) => a + b, 0) / real.length : 0;
    for (const bar of st.bars) {
      if (by % 12) bar.keySignature = keyUp(Number(bar.keySignature), by) as at.model.KeySignature;
      // El sax barítono y el corno leen en clave de sol aunque en la partitura vayan en fa.
      if (by && bar.clef === at.model.Clef.F4 && mid >= 60) bar.clef = at.model.Clef.G2;
      // Los acordes escritos arriba también se leen en el tono del instrumento.
      if (by % 12) for (const v of bar.voices) for (const x of v.beats) if (x.text && parseChord(x.text)) x.text = chordUp(x.text, by, Number(bar.keySignature) < 0);
    }
    if (by % 12) for (const ch of st.chords?.values() ?? []) if (parseChord(ch.name)) ch.name = chordUp(ch.name, by, Number(st.bars[0]?.keySignature) < 0);
  }
}
const N = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"], P: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Transporta un cifrado: «Am7/G» un tono arriba → «Bm7/A». */
export function chordUp(name: string, semis: number, flats = false): string {
  const up = (x: string) => x.replace(/^([A-G])([#b♯♭]?)/, (_, l: string, a: string) => { const pc = (((P[l] + (a === "#" || a === "♯" ? 1 : a ? -1 : 0) + semis) % 12) + 12) % 12; return flats ? ({ 1: "Db", 6: "Gb" } as Record<number, string>)[pc] ?? N[pc] : N[pc]; });
  return name.split("/").map(up).join("/");
}
