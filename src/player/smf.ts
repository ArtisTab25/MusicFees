// La canción como MIDI estándar para el sintetizador del motor de estudio. La usan el motor en vivo, congelar y
// exportar: las mismas notas, en el mismo segundo.
import * as at from "@coderline/alphatab";
import { beatTimes, tickToSeconds, type Beat } from "./tiempos";
import "./voces";
import { drumChannels, markDrums } from "./canales";
import type { Occ } from "../sonido/cambios";
export interface Smf { midi: Uint8Array; beats: Beat[]; occ: Occ[]; toSec: (tick: number) => number }
/** `play(t)`: ¿suenan aquí las notas de la pista t? `only`: además, sin sus cambios de sonido ni volumen (canales compartidos). */
export function songMidi(score: at.model.Score, settings: at.Settings, play: (t: number) => boolean = () => true, only = false): Smf {
  const mf = new at.midi.MidiFile(), hd = new at.midi.AlphaSynthMidiFileHandler(mf, true), H = hd as unknown as Record<string, (...a: number[]) => void>;
  for (const k of ["addNote", ...(only ? ["addControlChange", "addProgramChange", "addNoteBend", "addBend"] : [])]) { const orig = H[k]?.bind(hd); if (orig) H[k] = (...a: number[]) => { if (play(a[0])) orig(...a); }; }
  // Cada percusión en su canal: así su volumen, su silencio, su kit y sus efectos son solo suyos. Se cambia solo mientras
  // se arma el MIDI (alphaTab manda un único cambio de sonido por canal, así que no basta con moverlo después).
  const own = only ? null : drumChannels(score), back = [...(own ?? [])].map(([t, c]) => { const p = score.tracks[t].playbackInfo, was = [p.primaryChannel, p.secondaryChannel]; p.primaryChannel = p.secondaryChannel = c; return () => { p.primaryChannel = was[0]; p.secondaryChannel = was[1]; }; });
  const gen = new at.midi.MidiFileGenerator(score, settings, hd); try { gen.generate(); } finally { for (const f of back) f(); } const toSec = tickToSeconds(mf), bars = gen.tickLookup.masterBars;
  return { midi: own ? markDrums(mf.toBinary(), own.values()) : mf.toBinary(), beats: beatTimes(mf, bars), toSec, occ: bars.map((m) => ({ bar: m.masterBar.index, t0: toSec(m.start), t1: toSec(m.end) })) };
}
