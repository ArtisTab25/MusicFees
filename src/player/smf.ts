// La canción como MIDI estándar para el sintetizador del motor de estudio. La usan el motor en vivo, congelar y
// exportar: las mismas notas, en el mismo segundo.
import * as at from "@coderline/alphatab";
import { beatTimes, tickToSeconds, type Beat } from "./tiempos";
import "./voces";
import { drumChannels, markDrums, conCanales } from "./canales";
import type { Occ } from "../sonido/cambios";
export interface Smf { midi: Uint8Array; beats: Beat[]; occ: Occ[]; toSec: (tick: number) => number }
/** `play(t)`: ¿suenan aquí las notas de la pista t? `only`: además, sin sus cambios de sonido ni volumen (canales compartidos). */
export function songMidi(score: at.model.Score, settings: at.Settings, play: (t: number) => boolean = () => true, only = false): Smf {
  const mf = new at.midi.MidiFile(), hd = new at.midi.AlphaSynthMidiFileHandler(mf, true), H = hd as unknown as Record<string, (...a: number[]) => void>;
  for (const k of ["addNote", ...(only ? ["addControlChange", "addProgramChange", "addNoteBend", "addBend"] : [])]) { const orig = H[k]?.bind(hd); if (orig) H[k] = (...a: number[]) => { if (play(a[0])) orig(...a); }; }
  // El banco (el de la jarana) va por el control 0, que es el que lee este sintetizador; alphaTab lo manda chico por el 32.
  { const cc = H.addControlChange?.bind(hd); let hi = 0; if (cc) H.addControlChange = (...a: number[]) => { if (a[3] === 0) { hi = a[4]; return; } if (a[3] === 32) { a[3] = 0; a[4] = hi || a[4]; } cc(...a); }; }
  // Cada percusión en su canal: así su volumen, su silencio, su kit y sus efectos son solo suyos. Se cambia solo mientras
  // se arma el MIDI (alphaTab manda un único cambio de sonido por canal, así que no basta con moverlo después).
  const own = only ? null : drumChannels(score);
  const gen = new at.midi.MidiFileGenerator(score, settings, hd); if (only) gen.generate(); else conCanales(score, () => gen.generate()); const toSec = tickToSeconds(mf), bars = gen.tickLookup.masterBars;
  return { midi: own ? markDrums(mf.toBinary(), own.values()) : mf.toBinary(), beats: beatTimes(mf, bars), toSec, occ: bars.map((m) => ({ bar: m.masterBar.index, t0: toSec(m.start), t1: toSec(m.end) })) };
}
