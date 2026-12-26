// Qué instrumento, afinación y octava le tocan a una pista en Aprender.
import { TUNINGS } from "../../score/instruments";
import type { LuthId } from "./cuerdas3d";

/** Cuerdas pulsadas: el cuerpo sale de la afinación; con cuerdas de nailon, la guitarra clásica. */
const LUTH_TUNING: Record<string, LuthId> = { requinto: "requinto", bajoSexto: "bajosexto", vihuela: "vihuela", guitarron: "guitarron", ukulele: "ukulele", mandolin: "mandolin", banjo: "banjo", jarana: "jarana", tres: "tres", cuatro: "cuatro", cuatroPR: "cuatropr", charango: "charango" };
export function luthOf(tuning: number[], program: number): LuthId | null {
  const k = Object.keys(LUTH_TUNING).find((t) => TUNINGS[t].strings.join() === tuning.join());
  return k ? LUTH_TUNING[k] : program === 24 && tuning.length === 6 && Math.min(...tuning) >= 38 ? "classical" : null;
}

/** Instrumento con trastes elegido para una pista sin tablatura: con qué afinación se tocaría. */
export function tuningFor(m: string): number[] | null {
  if (m === "acoustic" || m === "electric" || m === "single" || m === "twin" || m === "classical") return TUNINGS.std.strings; if (m === "bass") return TUNINGS.bass4.strings;
  const k = Object.keys(LUTH_TUNING).find((t) => LUTH_TUNING[t] === m); return k ? TUNINGS[k].strings : null;
}
/** Octavas que hay que mover la música para que quepa en el instrumento (0 si ya cabe lo más posible). */
export function octaveFor(pitches: number[], lo: number, hi: number): number {
  const out = (k: number) => pitches.filter((p) => p + k < lo || p + k > hi).length; let best = 0;
  for (const k of [12, -12, 24, -24, 36, -36]) if (out(k) < out(best)) best = k; return best;
}
