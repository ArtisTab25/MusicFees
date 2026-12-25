// Qué hizo cada paso del historial, en palabras: «Escribir 3 notas · Guitarra, compás 5».
import type { Op } from "../score/model";

export interface StepInfo { /** qué se hizo */ what: string; /** dónde */ where: string; at: number; /** cuántas veces seguidas (se juntan) */ n: number; bar: number }
const NAMES: Record<string, string> = {
  fret: "Escribir nota", pitch: "Escribir nota", perc: "Escribir golpe", delNote: "Borrar nota", insBeat: "Agregar tiempo", delBeat: "Quitar tiempo", clear: "Vaciar tiempo", dur: "Cambiar duración", dots: "Puntillo", tuplet: "Tresillo o grupo",
  dynFrom: "Cambiar dinámica", barIns: "Agregar compases", barDel: "Borrar compases", trackAdd: "Agregar pista", trackDel: "Borrar pista", trackMove: "Mover pista", trackDup: "Duplicar pista", trackPaste: "Pegar pista", trackFx: "Efectos de la pista", fxAt: "Cambio de efectos",
  trackMeta: "Opciones de la pista", master: "Masterizado", auto: "Dibujar cambios de sonido", tempo: "Cambiar tempo", songProp: "Datos de la canción", comment: "Comentario", proposal: "Propuesta", chordDef: "Acordes", grand: "Pentagrama de piano", finger: "Digitación", restring: "Digitación", slur: "Ligadura de expresión", branch: "Versión de un pasaje", analysis: "Análisis", bend: "Bend",
};
const FX: Record<string, string> = { hammer: "Ligado", slide: "Slide", bend: "Bend", vibrato: "Vibrato", palmMute: "Palm mute", letRing: "Dejar sonar", dead: "Nota muerta", ghost: "Nota fantasma", accent: "Acento", heavyAccent: "Acento fuerte", harmonic: "Armónico", staccato: "Staccato", tie: "Ligar nota", chord: "Acorde", text: "Texto", dynamics: "Dinámica", crescendo: "Crescendo", pickStroke: "Púa", brush: "Rasgueo", tap: "Tapping", slap: "Slap", pop: "Pop", fadeIn: "Fade in", vibratoBeat: "Vibrato" };
const BAR: Record<string, string> = { ts: "Cambiar compás", section: "Marcar sección", key: "Cambiar armadura", repeatOpen: "Repetición", repeatClose: "Repetición", alternate: "Casilla de repetición", doubleBar: "Doble barra", feel: "Swing", group: "Agrupación del compás", tempo: "Cambiar tempo" };
const TRACK: Record<string, string> = { name: "Renombrar pista", program: "Cambiar sonido", tuning: "Cambiar afinación", capo: "Cejilla", clef: "Cambiar clave", volume: "Volumen", balance: "Paneo", mute: "Silenciar pista", solo: "Solo de pista", color: "Color de pista", showTab: "Ver tablatura", showNotation: "Ver partitura" };

/** `names` = nombre de cada pista antes del cambio. */
export function describe(ops: Op[], names: string[], at = Date.now()): StepInfo {
  const o = ops as (Op & { t?: number; b?: number; at?: number; prop?: string; fx?: string; on?: boolean })[], has = (k: string) => o.some((x) => x.k === k), first = o.find((x) => x.k !== "dur") ?? o[0];
  let what = NAMES[first.k] ?? "Cambio";
  // Lo que se hace con varias operaciones a la vez se nombra por lo que el músico pidió.
  if (has("barDel") && has("barIns")) what = "Mover compases";
  else if (has("barIns") && has("setVoice")) what = "Insertar compases";
  else if (first.k === "setVoice") what = new Set(o.map((x) => `${x.t}:${x.b}`)).size > 1 ? "Cambiar varios compases" : "Cambiar el compás";
  else if (first.k === "noteFx" || first.k === "beatFx") what = `${FX[first.fx ?? ""] ?? "Técnica"}${first.k === "noteFx" && first.on === false ? " (quitar)" : ""}`;
  else if (first.k === "barProp") what = BAR[first.prop ?? ""] ?? "Cambiar el compás";
  else if (first.k === "trackProp") what = TRACK[first.prop ?? ""] ?? "Cambiar la pista";
  else if (first.k === "pitch" && o.every((x) => x.k === "pitch" && x.on === false)) what = "Borrar nota";
  const ts = [...new Set(o.map((x) => x.t).filter((x): x is number => typeof x === "number"))], bs = o.map((x) => (typeof x.b === "number" ? x.b : typeof x.at === "number" && /^bar/.test(x.k) ? x.at : -1)).filter((x) => x >= 0), lo = Math.min(...bs), hi = Math.max(...bs);
  const who = ts.length === 1 ? names[ts[0]] ?? "" : ts.length > 1 ? `${ts.length} pistas` : "", where = [who, bs.length ? (hi > lo ? `compases ${lo + 1}–${hi + 1}` : `compás ${lo + 1}`) : ""].filter(Boolean).join(", ");
  return { what, where, at, n: 1, bar: bs.length ? lo : -1 };
}
export const infoText = (i: StepInfo) => (i.n > 1 ? `${i.what} ×${i.n}` : i.what);
