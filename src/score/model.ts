// Modelo de la canción sobre alphaTab y operaciones de edición deterministas.
// Cada cambio es una operación serializable: se aplica local y se envía tal cual al dúo.
import { fixPts, isLane, shiftPts, type Lane, type Lanes, type Pt } from "../sonido/cambios";
import { parseGroups, setGroups } from "./metrica";
import * as at from "@coderline/alphatab";
import { PRESETS, presetById, styleById, TUNINGS, type Preset } from "./instruments";

type Score = at.model.Score;
type Track = at.model.Track;
type Beat = at.model.Beat;
type Note = at.model.Note;
const M = at.model;

export const settings = new at.Settings();

export type Kind = "tab" | "notation" | "drums";
/** Un tiempo de la canción. `v` es la voz «virtual»: 0–3 son las voces del primer pentagrama de la pista
 *  y 4–7 las del segundo (la mano izquierda del piano). Así deshacer, el dúo y todas las operaciones
 *  funcionan igual con uno o dos pentagramas. */
export interface BeatRef { t: number; b: number; v: number; i: number }
/** Voces por pentagrama en alphaTab. */
export const VOICES_PER_STAFF = 4;
export const staffOfVoice = (v: number) => Math.floor(v / VOICES_PER_STAFF);
export const voiceInStaff = (v: number) => v % VOICES_PER_STAFF;
/** El compás `b` del pentagrama al que pertenece la voz virtual `v`. */
export const barOf = (track: Track | undefined, b: number, v = 0) => track?.staves[staffOfVoice(v)]?.bars[b];
/** La voz virtual `v` del compás `b` (null si no existe). */
export const voiceAt = (track: Track | undefined, b: number, v: number) => barOf(track, b, v)?.voices[voiceInStaff(v)] ?? null;
/** Las voces virtuales que existen en el compás `b` de la pista (todas sus voces de todos sus pentagramas). */
export function voiceIds(track: Track | undefined, b: number): number[] {
  const out: number[] = [];
  track?.staves.forEach((st, s) => st.bars[b]?.voices.forEach((_, k) => out.push(s * VOICES_PER_STAFF + k)));
  return out;
}
/** El contenido de todas las voces virtuales del compás, en un arreglo con huecos (índice = voz virtual). */
export function voiceClipsAt(track: Track, b: number): ClipBeat[][] {
  const out: ClipBeat[][] = [];
  for (const v of voiceIds(track, b)) out[v] = voiceAt(track, b, v)!.beats.map((x) => beatToClip(track, x));
  return out;
}
/** Las voces virtuales usadas en cualquier compás entre s y e. */
export function voiceIdsIn(track: Track | undefined, s: number, e: number): number[] {
  const set = new Set<number>();
  for (let b = s; b <= e; b++) for (const v of voiceIds(track, b)) set.add(v);
  return [...set].sort((a, b) => a - b);
}
export type NoteKey = { str?: number; pitch?: number; art?: number };

export type Op =
  | ({ k: "fret"; str: number; fret: number; len?: number } & BeatRef)
  | ({ k: "pitch"; pitch: number; on: boolean } & BeatRef)
  | ({ k: "perc"; art: number; on: boolean; midi?: number } & BeatRef)
  | ({ k: "delNote" } & BeatRef & NoteKey)
  | ({ k: "insBeat"; dur: number; dots?: number } & Omit<BeatRef, "i"> & { after: number })
  | ({ k: "delBeat" } & BeatRef)
  | ({ k: "clear" } & BeatRef)
  | ({ k: "dur"; dur: number } & BeatRef)
  | ({ k: "dots"; n: number } & BeatRef)
  | ({ k: "tuplet"; n: number } & BeatRef)
  | ({ k: "noteFx"; fx: NoteFx; on: boolean } & BeatRef & NoteKey)
  | ({ k: "beatFx"; fx: BeatFx; val: number | string | boolean | null } & BeatRef)
  /** Dedo elegido para una nota: 0 pulgar … 4 meñique; null = que lo decida la app. `r` = mano derecha. */
  | ({ k: "finger"; f: number | null; r?: boolean } & BeatRef & NoteKey)
  /** La misma nota en otra cuerda: se mueve completa, con sus efectos. */
  | ({ k: "restring"; str: number; to: number; fret: number } & BeatRef)
  /** Ligadura de expresión: de este tiempo al que está `to` lugares adelante en su compás (0 = quitarla). */
  | ({ k: "slur"; to: number } & BeatRef)
  | ({ k: "dynFrom"; val: number } & BeatRef)
  | { k: "barIns"; at: number }
  | { k: "barDel"; at: number }
  | { k: "barProp"; b: number; prop: BarProp; val: number | string | boolean | null }
  | { k: "trackAdd"; preset: string; name?: string; tuning?: number[] }
  | { k: "trackDel"; t: number }
  | { k: "trackMove"; t: number; to: number }
  | { k: "trackProp"; t: number; prop: TrackProp; val: unknown }
  | { k: "songProp"; prop: SongProp; val: string | number }
  | { k: "chordDef"; t: number; id: string; name: string; frets: number[]; diagram?: boolean }
  | { k: "lyrics"; t: number; text: string }
  | { k: "voices"; t: number; n: number }
  /** Agrega (on) o quita el segundo pentagrama de la pista: sistema de piano con clave de Fa abajo. */
  | { k: "grand"; t: number; on: boolean }
  | { k: "load"; json: string }
  /** Reescribe una voz completa de un compás (pegar, cortar, transponer). Notas con altura real. */
  | { k: "setVoice"; t: number; b: number; v: number; beats: ClipBeat[] }
  /** Efectos de una pista (null = sin efectos). Viajan con la canción. */
  | { k: "trackFx"; t: number; fx: TrackFx | null }
  | ({ k: "bend"; str: number; shape: BendShape } & BeatRef)
  /** Cambios de tempo de un compás: posición dentro del compás (0–1) y bpm. Lista vacía = sin cambios. */
  | { k: "tempo"; b: number; list: { r: number; bpm: number }[] }
  /** Masterizado de la canción (null = sin masterizar). */
  | { k: "master"; fx: MasterFx | null }
  /** Cambios dibujados de una pista (null = quitarlos). */
  | { k: "auto"; t: number; lane: Lane; pts: Pt[] | null }
  // Menú de pista
  | { k: "trackDup"; t: number; empty?: boolean }
  | { k: "retune"; t: number; tuning: number[] }
  | { k: "trackMeta"; t: number; meta: Partial<TrackMeta> }
  | { k: "trackPaste"; json: string; name?: string }
  // Colaboración: comentario por compás (con id: agregar o reemplazar; del: quitar) y propuestas
  | { k: "comment"; c?: BarComment; del?: string }
  /** Desde el compás b la pista cambia de sonido (null = quitar el cambio). */
  | { k: "instrumentAt"; t: number; b: number; program: number | null }
  /** Desde el compás b la pista usa otra cadena de efectos (del: quitar el cambio). */
  | { k: "fxAt"; t: number; b: number; fx: TrackFx | null; del?: boolean }
  | { k: "proposal"; p?: Proposal; del?: string }
  /** Resumen del último análisis musical (transcripción o análisis de la partitura). null = quitarlo. */
  | { k: "analysis"; a: SongAnalysis | null }
  /** Versiones alternativas de unos compases (agregar o reemplazar; del: quitar). */
  | { k: "branch"; br?: Branch; del?: string };

/** Formas de bend que se escriben con un toque (valores en cuartos de tono: 4 = un tono). */
export type BendShape = "none" | "half" | "full" | "oneHalf" | "double" | "release" | "prebend" | "prebendRelease";
const BEND_SHAPES: Record<Exclude<BendShape, "none">, { type: number; pts: [number, number][] }> = {
  half: { type: M.BendType.Bend, pts: [[0, 0], [15, 2], [60, 2]] },
  full: { type: M.BendType.Bend, pts: [[0, 0], [15, 4], [60, 4]] },
  oneHalf: { type: M.BendType.Bend, pts: [[0, 0], [15, 6], [60, 6]] },
  double: { type: M.BendType.Bend, pts: [[0, 0], [15, 8], [60, 8]] },
  release: { type: M.BendType.BendRelease, pts: [[0, 0], [12, 4], [30, 4], [45, 0], [60, 0]] },
  prebend: { type: M.BendType.Prebend, pts: [[0, 4], [60, 4]] },
  prebendRelease: { type: M.BendType.PrebendRelease, pts: [[0, 4], [30, 4], [60, 0]] },
};
export function setBend(n: Note, shape: BendShape) {
  n.bendPoints = null;
  n.bendType = M.BendType.None;
  if (shape === "none") return;
  const s = BEND_SHAPES[shape];
  for (const [o, v] of s.pts) n.addBendPoint(new M.BendPoint(o, v));
  n.bendType = s.type as at.model.BendType;
}
/** Reconoce la forma del bend de una nota (para resaltar el botón). */
export function bendShapeOf(n: Note | null): BendShape {
  if (!n?.hasBend || !n.bendPoints) return "none";
  const pts = n.bendPoints.map((p) => [p.offset, p.value]);
  for (const [k, s] of Object.entries(BEND_SHAPES)) if (JSON.stringify(s.pts) === JSON.stringify(pts)) return k as BendShape;
  return "full";
}

/** Cadena de efectos de una pista. Escalas de 0 a 10 (EQ: 5 = plano). `pedals`: efectos extra en serie (Tone.js). */
export interface TrackFx { preset: string; drive: number; low: number; mid: number; high: number; comp: number; chorus: number; delay: number; reverb: number; pedals?: Pedal[]; plugins?: PluginRef[];
  /** Cuántos pedales van antes del amplificador (0 = todos después). */ ampAt?: number }
/** Plugin WAM 2.0 de terceros: dirección de su módulo (del catálogo o externa) y su estado guardado. */
export interface PluginRef { src: string; name: string; state?: unknown }
export type PedalType = "phaser" | "tremolo" | "wah" | "autofilter" | "vibrato" | "pingpong" | "octave" | "widener" | "autopan" | "harmonic" | "spring";
/** Un pedal: mezcla (0–10) y dos perillas (0–10) cuyo significado depende del tipo. */
export interface Pedal { type: PedalType; mix: number; a: number; b: number; /** Pisado: está en la cadena pero no suena. */ off?: boolean }
/** Masterizado: EQ (5 = plano), pegamento (compresión), ancho estéreo (5 = normal), volumen final y techo. */
export interface MasterFx { preset: string; low: number; mid: number; high: number; glue: number; width: number; loud: number }
// alphaTab no guarda campos propios: los efectos van en «notices» de la canción, en una línea marcada.
const FX_TAG = "MFFX1:", MS_TAG = "MFMS1:";
export function masterOf(score: Score): MasterFx | null {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(MS_TAG));
  if (!line) return null;
  try { return JSON.parse(line.slice(MS_TAG.length)) as MasterFx; } catch { return null; }
}
function writeMaster(score: Score, m: MasterFx | null) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(MS_TAG));
  if (m) rest.push(MS_TAG + JSON.stringify(m));
  score.notices = rest.join("\n");
}
export function fxMap(score: Score): Record<number, TrackFx> {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(FX_TAG));
  if (!line) return {};
  try { return JSON.parse(line.slice(FX_TAG.length)) as Record<number, TrackFx>; } catch { return {}; }
}
function writeFx(score: Score, map: Record<number, TrackFx>) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(FX_TAG));
  if (Object.keys(map).length) rest.push(FX_TAG + JSON.stringify(map));
  score.notices = rest.join("\n");
}

// ---------- datos extra por pista (kit de batería, color, bloqueo) ----------
// alphaTab no guarda estas cosas (y fuerza el programa 0 en la batería), así que viven en `notices`.
const TM_TAG = "MFTM1:";
export interface TrackMeta { kit?: number; color?: string; locked?: boolean; /** Voces calladas (0–7): se ven, pero no suenan. */ mudas?: number[];
  /** Digitaciones elegidas donde no basta un dedo (arcos, vientos): `compás.voz.tiempo.altura` → opción. El compás va por su identidad. */ dig?: Record<string, string>;
  /** Visto bueno de un músico: quién, cuándo y la huella de lo que revisó. */ sello?: Sello }
export interface Sello { by: string; inst: string; at: number; h: string; ok: number; fix: number }
export function metaMap(score: Score): Record<number, TrackMeta> {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(TM_TAG));
  if (!line) return {};
  try { return JSON.parse(line.slice(TM_TAG.length)) as Record<number, TrackMeta>; } catch { return {}; }
}
function writeMeta(score: Score, map: Record<number, TrackMeta>) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(TM_TAG));
  for (const k of Object.keys(map)) if (!Object.keys(map[Number(k)]).length) delete map[Number(k)];
  if (Object.keys(map).length) rest.push(TM_TAG + JSON.stringify(map));
  score.notices = rest.join("\n");
}
export function setMeta(score: Score, t: number, patch: Partial<TrackMeta>) {
  const map = metaMap(score);
  const cur = { ...(map[t] ?? {}), ...patch };
  for (const [k, v] of Object.entries(cur)) if (v === undefined || v === null || v === false || (Array.isArray(v) && !v.length)) delete (cur as Record<string, unknown>)[k];
  map[t] = cur;
  writeMeta(score, map);
}
/** Kit de batería de una pista (programa GM del kit), si se eligió uno distinto del estándar. */
export const drumKit = (score: Score, t: number) => (score.tracks[t]?.isPercussion ? metaMap(score)[t]?.kit : undefined);
/** Reacomoda los datos por pista cuando cambian los índices (borrar, mover, duplicar). */
function remapTrackData(score: Score, newIndexOf: (old: number) => number | null) {
  const move = <T,>(map: Record<number, T>) => {
    const next: Record<number, T> = {};
    for (const [k, v] of Object.entries(map)) { const n = newIndexOf(Number(k)); if (n !== null) next[n] = v; }
    return next;
  };
  writeFx(score, move(fxMap(score)));
  writeMeta(score, move(metaMap(score)));
  writeFxChanges(score, move(fxChanges(score)));
  writeAuto(score, move(autoMap(score)));
}

// ---------- cambios dentro de la pista: sonido y cadena de efectos desde un compás ----------
// El sonido se guarda como automatización de instrumento de alphaTab (viaja también a Guitar Pro);
// la cadena de efectos, en `notices` (MFFC1: pista → [{ b, fx }]).
const FC_TAG = "MFFC1:";
export interface FxChange { b: number; fx: TrackFx | null }
export function fxChanges(score: Score): Record<number, FxChange[]> {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(FC_TAG));
  if (!line) return {};
  try { return JSON.parse(line.slice(FC_TAG.length)) as Record<number, FxChange[]>; } catch { return {}; }
}
function writeFxChanges(score: Score, map: Record<number, FxChange[]>) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(FC_TAG));
  for (const k of Object.keys(map)) if (!map[Number(k)]?.length) delete map[Number(k)];
  if (Object.keys(map).length) rest.push(FC_TAG + JSON.stringify(map));
  score.notices = rest.join("\n");
}
// ---------- cambios dibujados a lo largo de la canción (MFAU1: pista → { volumen: [[compás, valor]…] }) ----------
const AU_TAG = "MFAU1:";
export function autoMap(score: Score): Record<number, Lanes> {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(AU_TAG));
  if (!line) return {};
  // Puede venir de otro equipo: solo pasan líneas conocidas con puntos válidos.
  try { const o = JSON.parse(line.slice(AU_TAG.length)) as Record<string, Record<string, unknown>>, out: Record<number, Lanes> = {}; for (const [t, l] of Object.entries(o ?? {})) if (/^\d+$/.test(t) && l && typeof l === "object") for (const [k, p] of Object.entries(l)) { const q = isLane(k) ? fixPts(p) : []; if (q.length) (out[Number(t)] ??= {})[k as Lane] = q; } return out; } catch { return {}; }
}
function writeAuto(score: Score, map: Record<number, Lanes>) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(AU_TAG));
  for (const k of Object.keys(map)) { const m = map[Number(k)]; for (const l of Object.keys(m) as Lane[]) if (!m[l]?.length) delete m[l]; if (!Object.keys(m).length) delete map[Number(k)]; }
  if (Object.keys(map).length) rest.push(AU_TAG + JSON.stringify(map));
  score.notices = rest.join("\n");
}
/** Efectos que suenan en la pista `t` en el compás `b` (el último cambio antes o en ese compás). */
export function fxAtBar(score: Score, t: number, b: number): TrackFx | null {
  const list = fxChanges(score)[t] ?? [];
  let cur: FxChange | null = null;
  for (const c of list) if (c.b <= b && (!cur || c.b >= cur.b)) cur = c;
  return cur ? cur.fx : (fxMap(score)[t] ?? null);
}
/** Cambios de sonido de una pista: [compás, programa GM]. */
export function instrumentChanges(score: Score, t: number): { b: number; program: number }[] {
  const out: { b: number; program: number }[] = [];
  score.tracks[t]?.staves[0].bars.forEach((bar, b) => {
    for (const v of bar.voices) for (const beat of v.beats) for (const a of beat.automations) if (a.type === M.AutomationType.Instrument && b > 0) out.push({ b, program: a.value });
  });
  return out;
}
function setInstrumentAt(score: Score, t: number, b: number, program: number | null) {
  const bar = score.tracks[t]?.staves[0].bars[b];
  if (!bar) return;
  for (const v of bar.voices) for (const beat of v.beats) beat.automations = beat.automations.filter((a) => a.type !== M.AutomationType.Instrument && a.type !== M.AutomationType.Bank);
  const first = bar.voices[0]?.beats[0];
  if (!first || program === null) return; const bank = (program >> 7) & 127;
  // Entrar o salir de un sonido propio (la jarana) también cambia el banco; va antes del programa.
  if (bank || score.tracks[t].playbackInfo.bank) { const a = new M.Automation(); a.type = M.AutomationType.Bank; a.value = bank; first.automations.push(a); }
  first.automations.push(M.Automation.buildInstrumentAutomation(false, 0, Math.max(0, bank ? program & 127 : Math.min(127, program | 0))));
}
/** Al insertar o borrar compases, los cambios de efectos siguen a su compás. */
function shiftFxChanges(score: Score, at: number, d: 1 | -1) {
  const au = autoMap(score); if (Object.keys(au).length) { for (const l of Object.values(au)) for (const k of Object.keys(l) as Lane[]) l[k] = shiftPts(l[k]!, at, d); writeAuto(score, au); }
  const map = fxChanges(score);
  if (!Object.keys(map).length) return;
  for (const k of Object.keys(map)) map[Number(k)] = map[Number(k)].filter((c) => !(d < 0 && c.b === at)).map((c) => (c.b >= at + (d < 0 ? 1 : 0) ? { ...c, b: c.b + d } : c));
  writeFxChanges(score, map);
}

// ---------- comentarios por compás y propuestas (viajan con la canción y con el dúo) ----------
const CM_TAG = "MFCM1:", PR_TAG = "MFPR1:";
export interface BarComment { id: string; b: number; text: string; by: string; at: number; done?: boolean; /** nota de voz (se revisa con okVoz antes de usarla) */ voz?: { a: string; s: number } }
export interface Proposal { id: string; title: string; by: string; at: number; ops: Op[]; bars: number; tracks: number }
function readTag<T>(score: Score, tag: string, empty: T): T {
  const line = (score.notices || "").split("\n").find((l) => l.startsWith(tag));
  if (!line) return empty;
  try { return JSON.parse(line.slice(tag.length)) as T; } catch { return empty; }
}
function writeTag(score: Score, tag: string, val: unknown[]) {
  const rest = (score.notices || "").split("\n").filter((l) => l && !l.startsWith(tag));
  if (val.length) rest.push(tag + JSON.stringify(val));
  score.notices = rest.join("\n");
}
export const comments = (score: Score) => readTag<BarComment[]>(score, CM_TAG, []);
/** Versiones de los mismos compases (ramas). `bars`: identidad de cada compás; la versión activa vive en la partitura (data null). */
export interface BranchTrack { name: string; bars: { v: number; beats: ClipBeat[] }[][] }
export interface Branch { id: string; name: string; bars: number[]; on: number; alts: { name: string; data: BranchTrack[] | null }[] }
const BR_TAG = "MFBR1:";
export const branches = (score: Score): Branch[] => readTag<Branch[]>(score, BR_TAG, []);
/** Resumen del análisis musical guardado con la canción (`MFAN1` en notices). */
export interface SongAnalysis {
  at: number; source: "audio" | "partitura"; tempo: number; meter: number; /** métrica escrita más usada («7/8») */ ts?: string; key: string;
  /** Acordes por compás: [compás, tiempo dentro del compás, nombre, grado]. */
  chords: [number, number, string, string][];
  sections: { b0: number; b1: number; label: string; name: string }[];
  counterpoint: string[]; notes: string[];
}
const AN_TAG = "MFAN1:";
export const analysisOf = (score: Score): SongAnalysis | null => readTag<SongAnalysis[]>(score, AN_TAG, [])[0] ?? null;
export const proposals = (score: Score) => readTag<Proposal[]>(score, PR_TAG, []);
/** Al insertar o borrar compases, los comentarios siguen a su compás (los del compás borrado se van). */
function shiftComments(score: Score, at: number, d: 1 | -1) {
  const list = comments(score);
  if (!list.length) return;
  writeTag(score, CM_TAG, list.filter((c) => !(d < 0 && c.b === at)).map((c) => (c.b >= at + (d < 0 ? 1 : 0) ? { ...c, b: c.b + d } : c)));
}

// ---------- identidad de cada compás ----------
// Un número que no cambia aunque se inserten, borren o muevan otros compases: con él una frase, una nota o un
// trazo de la hoja en vivo sigue pegado a su compás. Sin la marca (canciones que nunca insertaron ni borraron
// compases) la identidad es la posición. La lista empieza con el siguiente número libre; como sale de las mismas
// operaciones, los dos lados de un dúo llegan al mismo resultado.
const ID_TAG = "MFID1:";
export function barIds(score: Score): number[] {
  const n = score.masterBars.length, raw = readTag<number[]>(score, ID_TAG, []);
  if (!raw.length) return Array.from({ length: n }, (_, i) => i);
  let next = raw[0];
  const ids = raw.slice(1, n + 1);
  while (ids.length < n) ids.push(next++); // compases agregados sin pasar por insertar (importar, pegar pistas)
  return ids;
}
/** Posición actual del compás con esa identidad, o -1 si ya no existe. */
export const barOfId = (score: Score, id: number) => barIds(score).indexOf(id);
function shiftIds(score: Score, at: number, d: 1 | -1) {
  const ids = barIds(score), raw = readTag<number[]>(score, ID_TAG, []);
  let next = Math.max(raw[0] ?? 0, ids.length ? Math.max(...ids) + 1 : 0);
  if (d > 0) ids.splice(at, 0, next++); else ids.splice(at, 1);
  writeTag(score, ID_TAG, [next, ...ids]);
}

/** Nota independiente del instrumento: altura real (o pieza de batería por su número MIDI). */
export interface ClipNote { pitch?: number; str?: number; fret?: number; drum?: number; fx: NoteFx[]; bend?: { type: number; pts: [number, number][] }; /** dedo elegido (izquierda, derecha) */ lf?: number; rf?: number }
/** Tiempo independiente del instrumento, para el portapapeles y la operación setVoice. */
export interface ClipBeat { dur: number; dots: number; tup: number; /** en el tiempo de cuántas, si no es lo usual */ tupd?: number; notes: ClipNote[]; text?: string | null; dyn?: number; /** ligadura de expresión: hasta cuántos tiempos adelante, dentro del compás */ slur?: number;
  /** acorde escrito arriba: nombre, trastes (de la cuerda aguda a la grave), diagrama a la vista y la afinación de esa forma */ ch?: { i: string; n: string; f: number[]; d: boolean; t: string };
  /** técnicas de todo el tiempo (rasgueo, púa, tapping…), por el nombre que tienen en alphaTab */ bx?: Record<string, number | boolean>; /** letra */ ly?: string[] }
/** En el tiempo de cuántas figuras cabe un grupo: 3 en 2; 5, 6 y 7 en 4; de 9 a 13 en 8. */
export const tupDen = (n: number) => (n === 3 ? 2 : n >= 9 ? 8 : 4);
/** Por cuánto se multiplica la duración de una figura de ese grupo. */
export const tupRatio = (c: Pick<ClipBeat, "tup" | "tupd">) => (c.tup > 1 ? (c.tupd || tupDen(c.tup)) / c.tup : 1);
export const NOTE_FX_ALL: NoteFx[] = ["hammer", "slide", "bend", "vibrato", "palmMute", "letRing", "dead", "ghost", "accent", "heavyAccent", "harmonic", "staccato", "tie"];

export type NoteFx = "hammer" | "slide" | "bend" | "vibrato" | "palmMute" | "letRing" | "dead" | "ghost" | "accent" | "heavyAccent" | "harmonic" | "staccato" | "tie";
export type BeatFx = "dynamics" | "crescendo" | "tap" | "slap" | "pop" | "text" | "chord" | "pickStroke" | "fadeIn" | "brush" | "vibratoBeat";
export type BarProp = "ts" | "repeatOpen" | "repeatClose" | "section" | "tempo" | "doubleBar" | "key" | "alternate" | "feel" | "group";
export type TrackProp = "name" | "program" | "tuning" | "capo" | "clef" | "volume" | "balance" | "showTab" | "showNotation" | "color" | "mute" | "solo";
export type SongProp = "title" | "artist" | "album" | "words" | "music" | "tempo";

// ---------- utilidades ----------
const NOTE_TEX = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
export const texPitch = (m: number) => NOTE_TEX[m % 12] + (Math.floor(m / 12) - 1);
const esc = (s: string) => s.replace(/\\/g, "").replace(/"/g, "'");

export function kindOf(track: Track): Kind {
  const st = track.staves[0];
  if (st.isPercussion) return "drums";
  if (st.isStringed && st.tuning.length > 0) return "tab";
  return "notation";
}
export const trackTuning = (track: Track) => track.staves[0].tuning.slice(); // aguda → grave
/** Fila visual (0 = cuerda más aguda) a número de cuerda de alphaTab (1 = la más grave). */
export const rowToString = (track: Track, row: number) => track.staves[0].tuning.length - row;
export const stringToRow = (track: Track, str: number) => track.staves[0].tuning.length - str;

export function beatAt(score: Score, r: BeatRef): Beat | null {
  return voiceAt(score.tracks[r.t], r.b, r.v)?.beats[r.i] ?? null;
}
export const refOf = (beat: Beat): BeatRef => ({
  t: beat.voice.bar.staff.track.index,
  b: beat.voice.bar.index,
  v: beat.voice.bar.staff.index * VOICES_PER_STAFF + beat.voice.index,
  i: beat.index,
});
function findNote(beat: Beat, k: NoteKey): Note | null {
  if (k.str != null) return beat.notes.find((n) => n.string === k.str) ?? null;
  if (k.art != null) return beat.notes.find((n) => n.percussionArticulation === k.art) ?? null;
  if (k.pitch != null) return beat.notes.find((n) => n.realValue === k.pitch) ?? null;
  return null;
}
function newRestBeat(dur: number, dots = 0): Beat {
  const b = new M.Beat();
  b.duration = dur as at.model.Duration;
  b.dots = dots;
  b.isEmpty = false;
  return b;
}
function relinkBeats(voice: at.model.Voice) {
  const beats = voice.beats.slice();
  voice.beats.length = 0;
  for (const b of beats) {
    b.previousBeat = null;
    b.nextBeat = null;
    voice.addBeat(b);
  }
}
// En alphaTab realValue = octave × 12 + tone. Antes se restaba 1 a la octava y cada nota de teclado
// sonaba y se escribía una octava abajo de la tecla tocada (y tocarla otra vez no la quitaba).
function setPitchOnNote(n: Note, midi: number) {
  n.octave = Math.floor(midi / 12);
  n.tone = midi % 12;
}

// ---------- portapapeles: del modelo de alphaTab a tiempos neutros y de vuelta ----------
/** Altura real de una cuerda (sin capo): la afinación va de aguda a grave y la cuerda 1 es la más grave. */
export const stringPitch = (track: Track, str: number) => track.staves[0].tuning[track.staves[0].tuning.length - str];

const BX = ["crescendo", "tap", "slap", "pop", "pickStroke", "fade", "brushType", "vibrato"] as const;
/** Lo que se pone sobre el tiempo entero: antes se perdía al copiar, completar el compás o deshacer. */
function beatExtras(beat: Beat): Pick<ClipBeat, "ch" | "bx" | "ly"> {
  const st = beat.voice.bar.staff, c = beat.chordId ? st.chords?.get(beat.chordId) : null, o = beat as unknown as Record<string, number | boolean>, on = BX.filter((k) => !!o[k]);
  return { ...(c ? { ch: { i: beat.chordId!, n: c.name, f: c.strings.slice(), d: c.showDiagram, t: st.tuning.join() } } : {}), ...(on.length ? { bx: Object.fromEntries(on.map((k) => [k, o[k]])) } : {}), ...(beat.lyrics?.some((x) => x) ? { ly: beat.lyrics.slice() } : {}) };
}
function makeChord(name: string, frets: number[], diagram: boolean) {
  const c = new M.Chord(); c.name = name;
  c.strings = frets.slice(); // alphaTab guarda los trastes de la cuerda más aguda a la más grave
  const played = frets.filter((f) => f > 0);
  c.firstFret = played.length && Math.max(...played) > 4 ? Math.max(1, Math.min(...played)) : 1;
  c.showDiagram = diagram && frets.length > 0; c.showName = true;
  return c;
}
/** El identificador de un acorde con ese nombre y esa forma en el pentagrama, y si ya existía. Dos formas de «G» son dos acordes. */
export function chordIdFor(st: at.model.Staff, name: string, frets: number[], want = name): { id: string; has: boolean } {
  const l = [...(st.chords?.entries() ?? [])], same = l.find(([, c]) => c.name === name && c.strings.join() === frets.join()); if (same) return { id: same[0], has: true };
  const free = (x: string) => !st.chords?.has(x), alt = `${name} ${frets.map((f) => (f < 0 ? "x" : f)).join(",")}`.trim(); return { id: free(want) ? want : free(alt) ? alt : `${alt} ${l.length}`, has: false };
}
export function beatToClip(track: Track, beat: Beat): ClipBeat {
  const kind = kindOf(track), slur = Math.max(0, ...beat.notes.map((n) => (n.slurDestination?.beat?.voice === beat.voice ? n.slurDestination.beat.index - beat.index : 0)));
  return {
    dur: beat.duration, dots: beat.dots, tup: beat.hasTuplet ? beat.tupletNumerator : 0,
    ...(beat.hasTuplet && beat.tupletDenominator !== tupDen(beat.tupletNumerator) ? { tupd: beat.tupletDenominator } : {}), ...(slur ? { slur } : {}),
    text: beat.text ?? null, dyn: dynIndex(beat.dynamics), ...beatExtras(beat),
    notes: beat.notes.map((n) => {
      const fx = NOTE_FX_ALL.filter((f) => f !== "bend" && noteFxState(n, f));
      const bend = n.hasBend && n.bendPoints ? { type: n.bendType as number, pts: n.bendPoints.map((p) => [p.offset, p.value] as [number, number]) } : undefined;
      if (kind === "drums") return { drum: track.percussionArticulations[n.percussionArticulation]?.outputMidiNumber ?? n.percussionArticulation, fx };
      const lf = n.leftHandFinger >= 0 ? { lf: n.leftHandFinger as number } : {}, rf = n.rightHandFinger >= 0 ? { rf: n.rightHandFinger as number } : {};
      if (kind === "tab") return { pitch: stringPitch(track, n.string) + n.fret, str: n.string, fret: n.fret, fx, bend, ...lf, ...rf };
      return { pitch: n.realValue, fx, bend, ...lf, ...rf };
    }),
  };
}

/** Cuerda y traste para una altura: respeta la cuerda original si se puede; si no, la posición más cercana. */
function placeOnStrings(track: Track, cn: ClipNote, taken: Set<number>): { str: number; fret: number } | null {
  const n = track.staves[0].tuning.length;
  if (cn.pitch == null) return null;
  if (cn.str != null && cn.str >= 1 && cn.str <= n && !taken.has(cn.str)) {
    const f = cn.pitch - stringPitch(track, cn.str);
    if (f >= 0 && f <= 24) return { str: cn.str, fret: f };
  }
  let best: { str: number; fret: number } | null = null;
  const want = cn.fret ?? 3;
  for (let s = 1; s <= n; s++) {
    if (taken.has(s)) continue;
    const f = cn.pitch - stringPitch(track, s);
    if (f < 0 || f > 24) continue;
    if (!best || Math.abs(f - want) < Math.abs(best.fret - want)) best = { str: s, fret: f };
  }
  return best;
}

/** Ligadura de expresión entre las notas de arriba de dos tiempos. */
function linkSlur(a: Beat, z: Beat) {
  const top = (x: Beat) => x.notes.reduce<Note | null>((m, n) => (!m || n.realValue > m.realValue ? n : m), null), n = top(a), d = top(z);
  if (!n || !d) return;
  if (d.slurOrigin) d.slurOrigin.slurDestination = null; n.slurDestination = d; d.slurOrigin = n; d.isSlurDestination = true;
}
/** Construye un tiempo de alphaTab para la pista destino. Las notas que no caben (fuera de rango, batería ↔ melodía) se omiten. */
function clipToBeat(track: Track, cb: ClipBeat, st: at.model.Staff = track.staves[0]): Beat {
  const b = newRestBeat(cb.dur, cb.dots);
  if (cb.tup > 1) { b.tupletNumerator = cb.tup; b.tupletDenominator = cb.tupd || tupDen(cb.tup); }
  if (cb.text) b.text = cb.text;
  if (cb.dyn != null) b.dynamics = dynValue(cb.dyn);
  if (cb.ch && typeof cb.ch.n === "string" && Array.isArray(cb.ch.f)) { const f = cb.ch.t === st.tuning.join() ? cb.ch.f : [], q = chordIdFor(st, cb.ch.n, f, cb.ch.i); if (!q.has) st.addChord(q.id, makeChord(cb.ch.n, f, cb.ch.d)); b.chordId = q.id; }
  if (cb.bx) for (const k of BX) if (cb.bx[k] !== undefined) (b as unknown as Record<string, unknown>)[k] = cb.bx[k];
  if (cb.ly?.length) b.lyrics = cb.ly.map(String);
  const kind = kindOf(track);
  const taken = new Set<number>(), pitches = new Set<number>();
  // De aguda a grave: las notas altas toman primero las cuerdas agudas.
  for (const cn of cb.notes.slice().sort((x, y) => (y.pitch ?? 0) - (x.pitch ?? 0))) {
    const n = new M.Note();
    if (kind === "drums") {
      if (cn.drum == null) continue;
      let idx = track.percussionArticulations.findIndex((a) => a.outputMidiNumber === cn.drum);
      // El kit de la pista no tiene esa pieza (p. ej. bombo o caja en «Percusión latina», o al pegar entre
      // kits): se agrega la pieza GM en vez de perder la nota (antes la batería salía en puros silencios).
      if (idx < 0) idx = addGmPiece(track, cn.drum);
      if (idx < 0) continue;
      n.percussionArticulation = idx;
    } else if (kind === "tab") {
      const p = placeOnStrings(track, cn, taken);
      if (!p) continue;
      taken.add(p.str);
      n.string = p.str;
      n.fret = p.fret;
    } else {
      if (cn.pitch == null || pitches.has(cn.pitch)) continue;
      pitches.add(cn.pitch);
      setPitchOnNote(n, cn.pitch);
    }
    n.dynamics = b.dynamics;
    if (cn.lf !== undefined && kind !== "drums" && (kind !== "tab" || (n.string === cn.str && n.fret === cn.fret))) n.leftHandFinger = cn.lf as at.model.Fingers; if (cn.rf !== undefined && kind !== "drums") n.rightHandFinger = cn.rf as at.model.Fingers;
    b.addNote(n);
    for (const fx of cn.fx) applyNoteFx(n, fx, true);
    if (cn.bend && kind !== "drums") { for (const [o, v] of cn.bend.pts) n.addBendPoint(new M.BendPoint(o, v)); n.bendType = cn.bend.type as at.model.BendType; }
  }
  return b;
}

// ---------- creación ----------
function trackTex(p: Preset, name: string, tuning: number[] | undefined, bars: number) {
  const rest = Array.from({ length: bars }, () => "r.1").join(" | ");
  if (p.kind === "drums") {
    const chord = `(${(p.kit ?? [38, 36, 42]).join(" ")}).1`;
    const restB = bars > 1 ? " | " + Array.from({ length: bars - 1 }, () => "r.1").join(" | ") : "";
    return `\\track "${esc(name)}" \\staff {score} \\instrument percussion \\articulation defaults ${chord}${restB} |`;
  }
  if (p.kind === "tab") {
    const tun = (tuning ?? p.tuning ?? TUNINGS.std.strings).map(texPitch).join(" ");
    return `\\track "${esc(name)}" \\staff {${p.notation ? "score tabs" : "tabs"}} \\tuning ${tun} \\instrument ${p.program} ${rest} |`;
  }
  // Piano y demás teclados: dos pentagramas (la clave de Fa del segundo se pone en finishTrack).
  if (p.grand) return `\\track "${esc(name)}" \\staff {score} \\instrument ${p.program} ${rest} | \\staff {score} ${rest} |`;
  return `\\track "${esc(name)}" \\staff {score} \\instrument ${p.program} ${rest} |`;
}
/** Ajustes que alphaTex no expresa: kit, clave, transposición, notas de plantilla. */
function finishTrack(track: Track, p: Preset) {
  const st = track.staves[0];
  track.playbackInfo.program = p.program; track.playbackInfo.bank = p.bank ?? 0;
  // alphaTex deja escrito el sonido 25 en el primer tiempo: en una batería sería la TR-808.
  if (p.kind === "drums") for (const b of st.bars[0]?.voices.flatMap((v) => v.beats) ?? []) b.automations = b.automations.filter((a) => a.type !== M.AutomationType.Instrument);
  if (p.kind === "drums") {
    // El primer compás traía todas las piezas para registrar las articulaciones: se vacía.
    const beat = st.bars[0].voices[0].beats[0];
    for (const n of beat.notes.slice()) beat.removeNote(n);
  }
  // Claves según la convención de cada instrumento: percusión neutra, bajos en Fa (también la
  // notación del bajo eléctrico, que se escribe una octava arriba), viola en Do en 3.ª.
  const clef = p.kind === "drums" ? M.Clef.Neutral : p.clef === "F" ? M.Clef.F4 : p.clef === "C3" ? M.Clef.C3 : undefined;
  if (clef !== undefined) for (const bar of st.bars) bar.clef = clef;
  // Guitarra, requinto, banjo y bajos se escriben una octava arriba de como suenan; ukulele y
  // mandolina, como suenan (alphaTex pone -12 a toda tablatura: aquí se corrige).
  if (p.kind !== "drums") st.displayTranspositionPitch = -(p.transpose ?? 0);
  // Sistema de piano: el segundo pentagrama en clave de Fa, sin transposición.
  if (p.grand && track.staves[1]) {
    const lo = track.staves[1];
    lo.displayTranspositionPitch = 0;
    for (const bar of lo.bars) bar.clef = M.Clef.F4;
  }
  dropGhostStrings(track);
  (track as unknown as { __preset?: string }).__preset = p.id;
}

export function createSong(styleId = "blank_gtr", bars = 8, title = "Sin título"): Score {
  const style = styleById(styleId) ?? styleById("blank_gtr")!;
  let tex = `\\title "${esc(title)}" \\tempo ${style.tempo} `;
  const ps: Preset[] = [];
  for (const t of style.tracks) {
    const p = presetById(t.preset)!;
    ps.push(p);
    tex += trackTex(p, t.name, t.tuning ? TUNINGS[t.tuning].strings : undefined, bars) + " ";
  }
  const score = at.importer.ScoreLoader.loadAlphaTex(tex, settings);
  score.tracks.forEach((tr, i) => finishTrack(tr, ps[i]));
  assignChannels(score);
  ps.forEach((p, i) => { if (p.kind === "drums" && p.program) setMeta(score, i, { kit: p.program }); });
  finishScore(score);
  return score;
}

/** Canales MIDI únicos por pista (el 9 es de la batería). */
function assignChannels(score: Score) {
  let ch = 0;
  for (const tr of score.tracks) {
    if (tr.staves[0].isPercussion) {
      tr.playbackInfo.primaryChannel = 9;
      tr.playbackInfo.secondaryChannel = 9;
      continue;
    }
    if (ch === 9) ch++;
    tr.playbackInfo.primaryChannel = ch;
    ch++;
    if (ch === 9) ch++;
    tr.playbackInfo.secondaryChannel = ch;
    ch++;
  }
}

function addTrack(score: Score, presetId: string, name?: string, tuning?: number[]) {
  const p = presetById(presetId) ?? PRESETS[0];
  const bars = score.masterBars.length;
  const tex = `\\title "x" ` + trackTex(p, name ?? p.name, tuning, bars);
  const tmp = at.importer.ScoreLoader.loadAlphaTex(tex, settings);
  const tr = tmp.tracks[0];
  finishTrack(tr, p);
  // Trasplantar la pista al score actual (sus compases ya coinciden en número).
  tr.score = score;
  score.addTrack(tr);
  assignChannels(score);
  if (p.kind === "drums" && p.program) setMeta(score, tr.index, { kit: p.program });
}

// ---------- compases ----------
function rebuildBars(score: Score, masterBars: at.model.MasterBar[], perStaff: Map<at.model.Staff, at.model.Bar[]>) {
  score.masterBars.length = 0;
  for (const mb of masterBars) {
    mb.previousMasterBar = null;
    mb.nextMasterBar = null;
    score.addMasterBar(mb);
  }
  for (const [staff, bars] of perStaff) {
    staff.bars.length = 0;
    for (const b of bars) {
      b.previousBar = null;
      b.nextBar = null;
      staff.addBar(b);
    }
  }
}
function insertBar(score: Score, atIndex: number) {
  const idx = Math.max(0, Math.min(atIndex, score.masterBars.length));
  shiftComments(score, idx, 1);
  shiftFxChanges(score, idx, 1);
  shiftIds(score, idx, 1);
  const ref = score.masterBars[Math.max(0, idx - 1)];
  const mb = new M.MasterBar();
  if (ref) {
    mb.timeSignatureNumerator = ref.timeSignatureNumerator;
    mb.timeSignatureDenominator = ref.timeSignatureDenominator;
    mb.tripletFeel = ref.tripletFeel;
  }
  const mbs = score.masterBars.slice();
  mbs.splice(idx, 0, mb);
  const per = new Map<at.model.Staff, at.model.Bar[]>();
  for (const tr of score.tracks)
    for (const st of tr.staves) {
      const prev = st.bars[Math.max(0, idx - 1)];
      const bar = new M.Bar();
      if (prev) {
        bar.clef = prev.clef;
        bar.keySignature = prev.keySignature;
        bar.keySignatureType = prev.keySignatureType;
      }
      // Mismas voces que el compás vecino (Guitar Pro trae hasta 4): si no, alphaTab no puede
      // encadenar las voces de un compás al siguiente y falla al dibujar o al tocar.
      const nv = Math.max(1, prev?.voices.length ?? st.bars[idx]?.voices.length ?? 1);
      for (let k = 0; k < nv; k++) {
        const v = new M.Voice();
        bar.addVoice(v);
        const r = newRestBeat(M.Duration.Whole);
        if (k > 0) r.isEmpty = true;
        v.addBeat(r);
      }
      const list = st.bars.slice();
      list.splice(idx, 0, bar);
      per.set(st, list);
    }
  rebuildBars(score, mbs, per);
  if (idx === 0) keepFirstInstrument(score, 1);
}
/** El sonido inicial de cada pista vive como automatización en el primer compás. Al insertar un compás
 *  al inicio (from = 1) se regresa al nuevo primero; al borrar el primero (from = null) se rehace. */
function keepFirstInstrument(score: Score, from: number | null) {
  for (const tr of score.tracks) for (const st of tr.staves) {
    const first = st.bars[0]?.voices[0]?.beats[0];
    if (!first) continue;
    if (from !== null) {
      const src = st.bars[from];
      for (const v of src?.voices ?? []) for (const beat of v.beats.slice(0, 1)) {
        const moved = beat.automations.filter((a) => a.type === M.AutomationType.Instrument && a.ratioPosition === 0);
        if (!moved.length) continue;
        beat.automations = beat.automations.filter((a) => !moved.includes(a));
        first.automations.push(...moved);
      }
    } else if (!first.automations.some((a) => a.type === M.AutomationType.Instrument)) {
      first.automations.push(M.Automation.buildInstrumentAutomation(false, 0, tr.playbackInfo.program));
    }
  }
}
function deleteBar(score: Score, atIndex: number) {
  if (score.masterBars.length <= 1 || atIndex < 0 || atIndex >= score.masterBars.length) return;
  shiftComments(score, atIndex, -1);
  shiftFxChanges(score, atIndex, -1);
  shiftIds(score, atIndex, -1);
  const mbs = score.masterBars.slice();
  const removed = mbs.splice(atIndex, 1)[0];
  // Si el compás borrado tenía el tempo inicial, se conserva en el siguiente.
  if (atIndex === 0 && removed.tempoAutomations.length && mbs[0] && !mbs[0].tempoAutomations.length)
    mbs[0].tempoAutomations.push(...removed.tempoAutomations);
  const per = new Map<at.model.Staff, at.model.Bar[]>();
  for (const tr of score.tracks)
    for (const st of tr.staves) {
      const list = st.bars.slice();
      list.splice(atIndex, 1);
      per.set(st, list);
    }
  rebuildBars(score, mbs, per);
  if (atIndex === 0) keepFirstInstrument(score, null);
}
/** Tempo vigente en un punto (compás y posición 0–1 dentro del compás). */
export function tempoAt(score: Score, b: number, r = 0): number {
  for (let i = Math.min(b, score.masterBars.length - 1); i >= 0; i--) {
    const list = score.masterBars[i].tempoAutomations.filter((a) => a.type === M.AutomationType.Tempo && (i < b || a.ratioPosition <= r + 1e-6));
    if (list.length) return list.reduce((x, y) => (y.ratioPosition >= x.ratioPosition ? y : x)).value;
  }
  return 120;
}
/** Todos los cambios de tempo de la canción, en orden. */
export function tempoChanges(score: Score) {
  const out: { b: number; r: number; bpm: number }[] = [];
  score.masterBars.forEach((mb, b) => {
    for (const a of mb.tempoAutomations) if (a.type === M.AutomationType.Tempo) out.push({ b, r: a.ratioPosition, bpm: a.value });
  });
  return out.sort((x, y) => x.b - y.b || x.r - y.r);
}
function setTempo(score: Score, b: number, bpm: number) {
  const mb = score.masterBars[b];
  if (!mb) return;
  mb.tempoAutomations = mb.tempoAutomations.filter((a) => a.type !== M.AutomationType.Tempo);
  const a = M.Automation.buildTempoAutomation(false, 0, bpm, 2);
  mb.tempoAutomations.push(a);
}

// ---------- aplicar operaciones ----------
const DYN = [M.DynamicValue.PPP, M.DynamicValue.PP, M.DynamicValue.P, M.DynamicValue.MP, M.DynamicValue.MF, M.DynamicValue.F, M.DynamicValue.FF, M.DynamicValue.FFF];
export const DYN_NAMES = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"];
export const dynIndex = (v: number) => Math.max(0, DYN.indexOf(v as at.model.DynamicValue));
export const dynValue = (i: number) => DYN[Math.max(0, Math.min(7, i))];

function applyNoteFx(n: Note, fx: NoteFx, on: boolean) {
  switch (fx) {
    case "hammer": n.isHammerPullOrigin = on; break;
    case "slide": n.slideOutType = on ? M.SlideOutType.Legato : M.SlideOutType.None; break;
    case "bend":
      n.bendPoints = null;
      n.bendType = M.BendType.None;
      if (on) {
        n.bendType = M.BendType.Bend;
        n.addBendPoint(new M.BendPoint(0, 0));
        n.addBendPoint(new M.BendPoint(15, 4));
        n.addBendPoint(new M.BendPoint(60, 4));
      }
      break;
    case "vibrato": n.vibrato = on ? M.VibratoType.Slight : M.VibratoType.None; break;
    case "palmMute": n.isPalmMute = on; break;
    case "letRing": n.isLetRing = on; break;
    case "dead": n.isDead = on; break;
    case "ghost": n.isGhost = on; break;
    case "accent": n.accentuated = on ? M.AccentuationType.Normal : M.AccentuationType.None; break;
    case "heavyAccent": n.accentuated = on ? M.AccentuationType.Heavy : M.AccentuationType.None; break;
    case "harmonic": n.harmonicType = on ? M.HarmonicType.Natural : M.HarmonicType.None; n.harmonicValue = on ? 12 : 0; break;
    case "staccato": n.isStaccato = on; break;
    case "tie": n.isTieDestination = on; break;
  }
}
export function noteFxState(n: Note, fx: NoteFx): boolean {
  switch (fx) {
    case "hammer": return n.isHammerPullOrigin;
    case "slide": return n.slideOutType !== M.SlideOutType.None;
    case "bend": return n.hasBend;
    case "vibrato": return n.vibrato !== M.VibratoType.None;
    case "palmMute": return n.isPalmMute;
    case "letRing": return n.isLetRing;
    case "dead": return n.isDead;
    case "ghost": return n.isGhost;
    case "accent": return n.accentuated === M.AccentuationType.Normal;
    case "heavyAccent": return n.accentuated === M.AccentuationType.Heavy;
    case "harmonic": return n.harmonicType !== M.HarmonicType.None;
    case "staccato": return n.isStaccato;
    case "tie": return n.isTieDestination;
  }
}

// Piezas GM (pentagrama de percusión de Guitar Pro): [nombre, línea, cabeza]  x = cruz, o = cruz con círculo, n = normal
const GM_PIECES: Record<number, [string, number, "n" | "x" | "o"]> = {
  35: ["Acoustic Kick Drum", 8, "n"], 36: ["Kick Drum", 7, "n"], 37: ["Snare", 3, "x"], 38: ["Snare", 3, "n"], 39: ["Hand Clap", 3, "n"], 40: ["Electric Snare", 3, "n"],
  41: ["Very Low Floor Tom", 5, "n"], 42: ["Charley", -1, "x"], 43: ["Tom Very Low", 6, "n"], 44: ["Charley", 9, "x"], 45: ["Tom Low", 5, "n"], 46: ["Charley", -1, "o"],
  47: ["Tom Medium", 4, "n"], 48: ["Tom High", 2, "n"], 49: ["Crash High", -2, "x"], 50: ["Tom Very High", 1, "n"], 51: ["Ride", 0, "x"], 52: ["China", -3, "x"],
  53: ["Ride", 0, "o"], 55: ["Splash", -2, "x"], 57: ["Crash Medium", -1, "x"], 59: ["Ride", 0, "x"],
  // percusión latina y menor (líneas como en el pentagrama de percusión de Guitar Pro)
  54: ["Tambourine", -1, "x"], 56: ["Cowbell", 1, "x"], 58: ["Vibraslap", -2, "x"], 60: ["Hi Bongo", 1, "n"], 61: ["Low Bongo", 2, "n"],
  62: ["Mute Hi Conga", 3, "x"], 63: ["Open Hi Conga", 4, "n"], 64: ["Low Conga", 5, "n"], 65: ["High Timbale", 2, "n"], 66: ["Low Timbale", 3, "n"],
  67: ["High Agogo", 0, "n"], 68: ["Low Agogo", 1, "n"], 69: ["Cabasa", -1, "x"], 70: ["Maracas", -1, "x"], 73: ["Short Guiro", 0, "x"],
  74: ["Long Guiro", 0, "o"], 75: ["Claves", 1, "x"], 76: ["Hi Wood Block", 0, "n"], 77: ["Low Wood Block", 1, "n"], 81: ["Open Triangle", -2, "o"],
  80: ["Mute Triangle", -2, "x"], 82: ["Shaker", -1, "x"], 85: ["Castanets", 0, "x"], 86: ["Mute Surdo", 6, "x"], 87: ["Open Surdo", 6, "n"],
};
function addGmPiece(track: Track, midi: number): number {
  const g = GM_PIECES[midi] ?? ["Percussion", 3, "x"];
  const F = at.model.MusicFontSymbol;
  const a = new at.model.InstrumentArticulation();
  a.elementType = g[0]; a.staffLine = g[1]; a.outputMidiNumber = midi;
  const head = g[2] === "n" ? [F.NoteheadBlack, F.NoteheadHalf, F.NoteheadWhole] : g[2] === "o" ? [F.NoteheadCircleX, F.NoteheadCircleX, F.NoteheadCircleX] : [F.NoteheadXBlack, F.NoteheadXBlack, F.NoteheadXBlack];
  [a.noteHeadDefault, a.noteHeadHalf, a.noteHeadWhole] = head;
  a.id = Math.max(-1, ...track.percussionArticulations.map((x) => x.id)) + 1;
  track.percussionArticulations.push(a);
  return track.percussionArticulations.length - 1;
}

/** Aplica una operación. Devuelve false si no se pudo (referencia inválida). */
export function applyOp(score: Score, op: Op): Score {
  switch (op.k) {
    case "load":
      return at.model.JsonConverter.jsonToScore(op.json, settings);
    case "trackDup": return dupTrack(score, op.t, !!op.empty);
    case "trackPaste": return pasteTrack(score, op.json, op.name);
    case "retune": retune(score, op.t, op.tuning); break;
    case "trackMeta": setMeta(score, op.t, op.meta); break;
    case "instrumentAt": setInstrumentAt(score, op.t, op.b, op.program); break;
    case "fxAt": {
      const map = fxChanges(score);
      const list = (map[op.t] ?? []).filter((c) => c.b !== op.b);
      if (!op.del) list.push({ b: op.b, fx: op.fx });
      map[op.t] = list.sort((a, b) => a.b - b.b);
      writeFxChanges(score, map);
      break;
    }
    case "comment": {
      const list = comments(score).filter((c) => c.id !== (op.c?.id ?? op.del));
      if (op.c) list.push({ ...op.c, text: String(op.c.text).slice(0, 500) });
      writeTag(score, CM_TAG, list.sort((a, b) => a.b - b.b || a.at - b.at));
      break;
    }
    case "analysis": writeTag(score, AN_TAG, op.a ? [op.a] : []); break;
    case "proposal": {
      const list = proposals(score).filter((p) => p.id !== (op.p?.id ?? op.del));
      if (op.p) list.push(op.p);
      writeTag(score, PR_TAG, list);
      break;
    }
    case "branch": {
      const list = branches(score).filter((x) => x.id !== (op.br?.id ?? op.del));
      if (op.br) list.push(op.br);
      writeTag(score, BR_TAG, list);
      break;
    }
    case "fret": {
      const beat = beatAt(score, op);
      if (!beat) break;
      let n = beat.notes.find((x) => x.string === op.str);
      if (!n) {
        n = new M.Note();
        n.string = op.str;
        beat.addNote(n);
      }
      const fr = Math.max(0, Math.min(36, op.fret)); if (n.fret !== fr) n.leftHandFinger = -2 as at.model.Fingers; // el dedo elegido era para el traste de antes
      n.fret = fr;
      beat.isEmpty = false;
      break;
    }
    case "pitch": {
      const beat = beatAt(score, op);
      if (!beat) break;
      const ex = beat.notes.find((x) => x.realValue === op.pitch);
      if (op.on && !ex) {
        const n = new M.Note();
        setPitchOnNote(n, op.pitch);
        beat.addNote(n);
        beat.isEmpty = false;
      } else if (!op.on && ex) beat.removeNote(ex);
      break;
    }
    case "perc": {
      const beat = beatAt(score, op);
      if (!beat) break;
      // Pieza por nota MIDI (cualquier kit acepta cualquier pieza): si la pista no la tiene, se agrega.
      let art = op.art;
      if (op.midi != null) {
        const tr = beat.voice.bar.staff.track;
        art = tr.percussionArticulations.findIndex((a) => a.outputMidiNumber === op.midi);
        if (art < 0) art = addGmPiece(tr, op.midi);
      }
      const ex = beat.notes.find((x) => x.percussionArticulation === art);
      if (op.on && !ex) {
        const n = new M.Note();
        n.percussionArticulation = art;
        beat.addNote(n);
        beat.isEmpty = false;
      } else if (!op.on && ex) beat.removeNote(ex);
      break;
    }
    case "delNote": {
      const beat = beatAt(score, op);
      const n = beat && findNote(beat, op);
      if (beat && n) beat.removeNote(n);
      break;
    }
    case "clear": {
      const beat = beatAt(score, op);
      if (beat) for (const n of beat.notes.slice()) beat.removeNote(n);
      break;
    }
    case "insBeat": {
      const voice = voiceAt(score.tracks[op.t], op.b, op.v);
      if (!voice) break;
      const nb = newRestBeat(op.dur, op.dots ?? 0);
      const list = voice.beats.slice();
      list.splice(op.after + 1, 0, nb);
      voice.beats.length = 0;
      for (const b of list) voice.beats.push(b);
      relinkBeats(voice);
      break;
    }
    case "delBeat": {
      const beat = beatAt(score, op);
      if (!beat) break;
      const voice = beat.voice;
      if (voice.beats.length <= 1) {
        for (const n of beat.notes.slice()) beat.removeNote(n);
        break;
      }
      voice.beats.splice(op.i, 1);
      relinkBeats(voice);
      break;
    }
    case "dur": { const b = beatAt(score, op); if (b) b.duration = op.dur as at.model.Duration; break; }
    case "dots": { const b = beatAt(score, op); if (b) b.dots = Math.max(0, Math.min(2, op.n)); break; }
    case "tuplet": {
      const b = beatAt(score, op);
      if (!b) break;
      if (op.n <= 1) { b.tupletNumerator = -1; b.tupletDenominator = -1; }
      else { b.tupletNumerator = op.n; b.tupletDenominator = tupDen(op.n); }
      break;
    }
    case "noteFx": {
      const beat = beatAt(score, op);
      const n = beat && findNote(beat, op);
      if (n) applyNoteFx(n, op.fx, op.on);
      break;
    }
    case "beatFx": {
      const b = beatAt(score, op);
      if (!b) break;
      const v = op.val;
      switch (op.fx) {
        case "dynamics": b.dynamics = dynValue(Number(v)); for (const n of b.notes) n.dynamics = b.dynamics; break;
        case "crescendo": b.crescendo = Number(v) as at.model.CrescendoType; break;
        case "tap": b.tap = !!v; break;
        case "slap": b.slap = !!v; break;
        case "pop": b.pop = !!v; break;
        case "text": b.text = v ? String(v) : null; break;
        case "chord": b.chordId = v ? String(v) : null; break;
        case "pickStroke": b.pickStroke = Number(v) as at.model.PickStroke; break;
        case "fadeIn": b.fade = v ? M.FadeType.FadeIn : M.FadeType.None; break;
        case "brush": b.brushType = Number(v) as at.model.BrushType; break;
        case "vibratoBeat": b.vibrato = v ? M.VibratoType.Wide : M.VibratoType.None; break;
      }
      break;
    }
    case "finger": {
      const n = beatAt(score, op) && findNote(beatAt(score, op)!, op), f = op.f == null || !(op.f >= 0 && op.f <= 4) ? -2 : Math.round(op.f);
      if (n) { if (op.r) n.rightHandFinger = f as at.model.Fingers; else n.leftHandFinger = f as at.model.Fingers; }
      break;
    }
    case "restring": {
      const b = beatAt(score, op), n = b?.notes.find((x) => x.string === op.str); if (!b || !n || b.notes.some((x) => x.string === op.to)) break;
      b.removeNote(n); n.string = op.to; n.fret = Math.max(0, Math.min(36, op.fret)); n.leftHandFinger = -2 as at.model.Fingers; b.addNote(n); break;
    }
    case "slur": {
      const from = beatAt(score, op); if (!from) break;
      for (const x of from.notes) if (x.slurDestination) { x.slurDestination.slurOrigin = null; x.slurDestination.isSlurDestination = false; x.slurDestination = null; }
      const end = op.to > 0 ? from.voice.beats[from.index + op.to] : undefined; if (end) linkSlur(from, end);
      break;
    }
    case "dynFrom": {
      // Cambia la dinámica desde este tiempo hasta donde seguía la dinámica anterior.
      const start = beatAt(score, op);
      if (!start) break;
      const old = start.dynamics, nv = dynValue(op.val);
      const staff = start.voice.bar.staff;
      let on = false;
      outer: for (const bar of staff.bars) {
        if (bar.index < op.b) continue;
        const v = bar.voices[voiceInStaff(op.v)];
        if (!v) continue;
        for (const b of v.beats) {
          if (bar.index === op.b && b.index < op.i) continue;
          if (on && b.dynamics !== old) break outer;
          on = true;
          b.dynamics = nv;
          for (const n of b.notes) n.dynamics = nv;
        }
      }
      break;
    }
    case "barIns": insertBar(score, op.at); break;
    case "barDel": deleteBar(score, op.at); break;
    case "barProp": {
      const mb = score.masterBars[op.b];
      if (!mb) break;
      const v = op.val;
      switch (op.prop) {
        case "ts": {
          const [n, d] = String(v).split("/").map(Number);
          if (n > 0 && [1, 2, 4, 8, 16, 32].includes(d)) { mb.timeSignatureNumerator = n; mb.timeSignatureDenominator = d; }
          break;
        }
        case "repeatOpen": mb.isRepeatStart = !!v; break;
        case "repeatClose": mb.repeatCount = Number(v) || 0; break;
        case "doubleBar": mb.isDoubleBar = !!v; break;
        case "alternate": mb.alternateEndings = Number(v) || 0; break;
        case "section": {
          if (!v) mb.section = null;
          else { const s = new M.Section(); const [marker, ...rest] = String(v).split("|"); s.marker = marker; s.text = rest.join("|") || marker; mb.section = s; }
          break;
        }
        case "tempo": setTempo(score, op.b, Number(v)); break;
        // Agrupación («2+2+3»): desde este compás hasta que cambie la métrica. null = la de siempre.
        case "group": { const g = v ? parseGroups(String(v), mb.timeSignatureNumerator, mb.timeSignatureDenominator) : null; if (g || !v) setGroups(mb, g); break; }
        // Swing (alphaTab lo toca): 0 parejo, 1 semicorcheas en tresillo, 2 corcheas en tresillo, 3 semicorchea con puntillo, 4 corchea con puntillo.
        case "feel": mb.tripletFeel = Number(v) as at.model.TripletFeel; break;
        case "key": for (const tr of score.tracks) for (const st of tr.staves) { const bar = st.bars[op.b]; if (bar) bar.keySignature = Number(v) as at.model.KeySignature; } break;
      }
      break;
    }
    case "trackAdd": addTrack(score, op.preset, op.name, op.tuning); break;
    case "bend": {
      const beat = beatAt(score, op);
      const n = beat?.notes.find((x) => x.string === op.str);
      if (n) setBend(n, op.shape);
      break;
    }
    case "tempo": {
      const mb = score.masterBars[op.b];
      if (!mb) break;
      const initial = score.tempo || 120;
      mb.tempoAutomations = mb.tempoAutomations.filter((a) => a.type !== M.AutomationType.Tempo);
      const list = op.list.slice().sort((x, y) => x.r - y.r);
      // El primer compás siempre lleva el tempo inicial.
      if (op.b === 0 && !list.some((x) => x.r === 0)) list.unshift({ r: 0, bpm: initial });
      for (const x of list) mb.tempoAutomations.push(M.Automation.buildTempoAutomation(false, Math.max(0, Math.min(0.999, x.r)), Math.max(20, Math.min(400, Math.round(x.bpm))), 2, x.r === 0));
      break;
    }
    case "master": writeMaster(score, op.fx); break;
    case "auto": {
      if (!score.tracks[op.t] || !isLane(op.lane)) break;
      const map = autoMap(score); map[op.t] = { ...map[op.t], [op.lane]: fixPts(op.pts ?? [], score.masterBars.length) }; writeAuto(score, map);
      break;
    }
    case "trackFx": {
      const map = fxMap(score);
      if (op.fx) map[op.t] = op.fx; else delete map[op.t];
      writeFx(score, map);
      break;
    }
    case "trackDel": {
      if (score.tracks.length <= 1) break;
      remapTrackData(score, (i) => (i < op.t ? i : i > op.t ? i - 1 : null)); // efectos y datos siguen a su pista
      score.tracks.splice(op.t, 1);
      score.tracks.forEach((t, i) => (t.index = i));
      break;
    }
    case "trackMove": {
      const [tr] = score.tracks.splice(op.t, 1);
      if (!tr) break;
      {
        const ids = Array.from({ length: score.tracks.length + 1 }, (_, i) => i);
        const [moved] = ids.splice(op.t, 1);
        ids.splice(Math.max(0, Math.min(op.to, ids.length)), 0, moved);
        remapTrackData(score, (old) => ids.indexOf(old));
      }
      score.tracks.splice(Math.max(0, Math.min(op.to, score.tracks.length)), 0, tr);
      score.tracks.forEach((t, i) => (t.index = i));
      break;
    }
    case "trackProp": {
      const tr = score.tracks[op.t];
      if (!tr) break;
      const st = tr.staves[0];
      const v = op.val;
      switch (op.prop) {
        case "name": tr.name = String(v).slice(0, 60); tr.shortName = tr.name.slice(0, 10); break;
        case "program":
          tr.playbackInfo.program = Number(v) & 127; tr.playbackInfo.bank = tr.isPercussion ? 0 : (Number(v) >> 7) & 127; // un sonido propio trae su banco
          // El sonido inicial también está escrito en el primer compás (así lo lee el MIDI).
          for (const voice of st.bars[0]?.voices ?? []) for (const beat of voice.beats.slice(0, 1)) for (const a of beat.automations) if (a.type === M.AutomationType.Instrument) a.value = Number(v) & 127;
          if (tr.isPercussion) setMeta(score, op.t, { kit: Number(v) || undefined });
          break;
        case "tuning": if (Array.isArray(v) && v.length === st.tuning.length) st.stringTuning = new M.Tuning("", (v as number[]).slice(), false); break;
        case "capo": st.capo = Math.max(0, Math.min(12, Number(v))); break;
        case "clef": {
          const c = ({ G2: M.Clef.G2, F4: M.Clef.F4, C3: M.Clef.C3, C4: M.Clef.C4 } as Record<string, at.model.Clef>)[String(v)];
          if (c !== undefined) for (const bar of st.bars) bar.clef = c;
          break;
        }
        case "volume": tr.playbackInfo.volume = Math.max(0, Math.min(16, Number(v))); break;
        case "balance": tr.playbackInfo.balance = Math.max(0, Math.min(16, Number(v))); break;
        case "showTab": if (st.isStringed) st.showTablature = !!v; if (!st.showTablature && !st.showStandardNotation) st.showStandardNotation = true; break;
        case "showNotation": st.showStandardNotation = !!v; if (!st.showTablature && !st.showStandardNotation) st.showTablature = st.isStringed; break;
        case "color": break;
        case "mute": tr.playbackInfo.isMute = !!v; break;
        case "solo": tr.playbackInfo.isSolo = !!v; break;
      }
      break;
    }
    case "songProp": {
      const v = op.val;
      if (op.prop === "tempo") setTempo(score, 0, Number(v));
      else (score as unknown as Record<string, string>)[op.prop] = String(v).slice(0, 120);
      break;
    }
    case "chordDef": {
      const tr = score.tracks[op.t];
      if (!tr) break;
      const st = tr.staves[0];
      st.addChord(op.id, makeChord(op.name, op.frets, op.diagram !== false));
      break;
    }
    case "grand": {
      const tr = score.tracks[op.t];
      if (!tr || tr.staves[0].isPercussion || tr.staves[0].isStringed) break;
      if (op.on && tr.staves.length === 1) {
        const st = new M.Staff();
        st.showStandardNotation = true;
        st.showTablature = false;
        tr.addStaff(st);
        for (const prev of tr.staves[0].bars) {
          const bar = new M.Bar();
          bar.clef = M.Clef.F4;
          bar.keySignature = prev.keySignature;
          bar.keySignatureType = prev.keySignatureType;
          const v = new M.Voice();
          const r = newRestBeat(M.Duration.Whole);
          r.isEmpty = true;
          v.addBeat(r);
          bar.addVoice(v);
          st.addBar(bar);
        }
      } else if (!op.on && tr.staves.length > 1) tr.staves.length = 1;
      break;
    }
    case "voices": {
      // Garantiza n voces en cada compás de la pista (las nuevas empiezan vacías).
      const tr = score.tracks[op.t];
      if (!tr) break;
      for (const bar of tr.staves[0].bars)
        while (bar.voices.length < Math.min(4, op.n)) {
          const v = new M.Voice();
          bar.addVoice(v);
          const b = new M.Beat();
          b.duration = M.Duration.Whole;
          b.isEmpty = true;
          v.addBeat(b);
        }
      break;
    }
    case "setVoice": {
      const tr = score.tracks[op.t];
      const bar = barOf(tr, op.b, op.v);
      if (!bar) break;
      const vi = voiceInStaff(op.v);
      while (bar.voices.length <= vi) {
        const v = new M.Voice();
        const r = newRestBeat(M.Duration.Whole);
        r.isEmpty = true;
        v.addBeat(r);
        bar.addVoice(v);
      }
      const voice = bar.voices[vi];
      const beats = op.beats.length ? op.beats.map((cb) => clipToBeat(tr, cb, bar.staff)) : [newRestBeat(M.Duration.Whole)];
      if (!op.beats.length) beats[0].isEmpty = true;
      const gone = new Set(voice.beats);
      voice.beats.length = 0;
      for (const b of beats) voice.addBeat(b);
      op.beats.forEach((cb, i) => { const z = Number.isInteger(cb.slur) && cb.slur! > 0 ? beats[i + cb.slur!] : undefined; if (z) linkSlur(beats[i], z); });
      // Las notas del compás siguiente que venían ligadas (o con slide/ligado) desde las notas reemplazadas
      // apuntaban a notas que ya no existen: se sueltan y alphaTab vuelve a buscar su origen al terminar.
      const next = tr.staves[staffOfVoice(op.v)].bars[op.b + 1]?.voices[vi];
      for (const nb of next?.beats.slice(0, 1) ?? []) for (const n of nb.notes) {
        if (n.tieOrigin && gone.has(n.tieOrigin.beat)) n.tieOrigin = null;
        if (n.hammerPullOrigin && gone.has(n.hammerPullOrigin.beat)) { n.hammerPullOrigin = null; }
        if (n.slurOrigin && gone.has(n.slurOrigin.beat)) n.slurOrigin = null;
        if (n.slideOrigin && gone.has(n.slideOrigin.beat)) n.slideOrigin = null;
      }
      break;
    }
    case "lyrics": {
      const tr = score.tracks[op.t];
      if (!tr) break;
      for (const bar of tr.staves[0].bars) for (const v of bar.voices) for (const b of v.beats) b.lyrics = null;
      const l = new M.Lyrics();
      l.startBar = 0;
      l.text = op.text;
      l.finish();
      tr.applyLyrics([l]);
      (tr as unknown as { __lyrics?: string }).__lyrics = op.text;
      break;
    }
  }
  return score;
}

/** alphaTab reinicia los ids al leer alphaTex; tras unir pistas hay que renumerarlos. */
export function renumberIds(score: Score) {
  let bar = 0, voice = 0, beat = 0, note = 0;
  for (const tr of score.tracks)
    for (const st of tr.staves)
      for (const b of st.bars) {
        b.id = bar++;
        for (const v of b.voices) {
          v.id = voice++;
          for (const bt of v.beats) {
            bt.id = beat++;
            for (const n of bt.notes) n.id = note++;
          }
        }
      }
}
/** Todos los compases de un pentagrama con el mismo número de voces (las que falten, vacías). */
function evenVoices(score: Score) {
  for (const tr of score.tracks) for (const st of tr.staves) {
    let nv = 1;
    for (const bar of st.bars) nv = Math.max(nv, bar.voices.length);
    for (const bar of st.bars) while (bar.voices.length < nv) {
      const v = new M.Voice();
      const r = newRestBeat(M.Duration.Whole);
      r.isEmpty = true;
      v.addBeat(r);
      bar.addVoice(v);
    }
  }
}
/**
 * alphaTab le pone cuerdas de tablatura a violines, violas, chelos y bajos de sintetizador aunque se pidan en partitura, y
 * con una afinación dos octavas abajo: la app los trataba como guitarras (no pasaban de cierto agudo y se perdían notas).
 * Aquí se vuelven partitura de verdad; las notas conservan su altura.
 */
const GHOST_STRINGS = new Set(["43,38,33,28", "52,57,50,43", "57,50,43,36", "45,38,31,24"]);
function dropGhostStrings(tr: Track) {
  const st = tr.staves[0]; if (!st || st.isPercussion || !st.isStringed || st.showTablature || st.capo || !GHOST_STRINGS.has(st.tuning.join())) return;
  const pr = tr.playbackInfo.program; if (!(pr === 38 || pr === 39 || (pr >= 40 && pr <= 50))) return;
  for (const s of tr.staves) {
    for (const bar of s.bars) for (const v of bar.voices) for (const b of v.beats) for (const n of b.notes) if (n.isStringed) { const p = n.realValue; n.string = -1; n.fret = -1; setPitchOnNote(n, p); }
    s.stringTuning = new M.Tuning("", [], false); s.showStandardNotation = true;
  }
}
export function finishScore(score: Score) {
  for (const t of score.tracks) dropGhostStrings(t);
  // Dos pistas en el mismo canal se cambian el sonido una a la otra (canciones guardadas con más de siete pistas). El
  // sintetizador normal acepta más de 16; el motor de estudio los reparte aparte (`reparte`).
  { const used = new Set([9]), set = new Set<object>(); for (const t of score.tracks) { let p = t.playbackInfo; if (t.staves[0]?.isPercussion) continue; if (set.has(p)) { const c = new M.PlaybackInformation(); Object.assign(c, p); t.playbackInfo = p = c; } set.add(p); for (const k of ["primaryChannel", "secondaryChannel"] as const) { while (used.has(p[k])) p[k]++; used.add(p[k]); } } }
  // Percusión siempre con clave neutra (canciones creadas antes de 1.4.6 traían clave de sol).
  for (const t of score.tracks) for (const st of t.staves) if (st.isPercussion) for (const bar of st.bars) if (bar.clef !== M.Clef.Neutral) bar.clef = M.Clef.Neutral;
  evenVoices(score);
  // Ligaduras de expresión que apuntaban a una nota borrada: se sueltan.
  const alive = (n: Note) => n.beat?.notes.includes(n) && n.beat.voice?.beats.includes(n.beat) && n.beat.voice.bar.staff.bars[n.beat.voice.bar.index] === n.beat.voice.bar;
  for (const t of score.tracks) for (const st of t.staves) for (const bar of st.bars) for (const v of bar.voices) for (const b of v.beats) for (const n of b.notes) {
    if (n.slurDestination && !alive(n.slurDestination)) n.slurDestination = null;
    if (n.slurOrigin && !alive(n.slurOrigin)) n.slurOrigin = null;
    if (n.isSlurDestination && !n.slurOrigin) n.isSlurDestination = false;
  }
  renumberIds(score);
  score.finish(settings);
}
/** Convierte en sitio los Map y arreglos tipados del objeto que arma alphaTab (lo que hacía su función de
 *  reemplazo dentro de JSON.stringify, que se llamaba por cada uno de los millones de valores). */
function plainJson(v: unknown): unknown {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (x !== null && typeof x === "object") v[i] = plainJson(x); } return v; }
  if (v instanceof Map) { const o: Record<string, unknown> = {}; for (const [k, mv] of v) o[k] = k === "beats" && Array.isArray(mv) ? slimList(mv, "beats") : plainJson(mv); return o; }
  if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>);
  const o = v as Record<string, unknown>;
  for (const k in o) { const x = o[k]; if (x !== null && typeof x === "object") o[k] = plainJson(x); }
  return o;
}
// Cada nota trae unos 30 campos y cada tiempo unos 45, casi todos en su valor de fábrica. Solo se escribe lo que
// cambia: alphaTab parte de esos mismos valores al abrir (también las versiones viejas de la app), y los lugares y
// largos de reproducción los vuelve a calcular. Medido con tres canciones reales: de 6–7 MB a menos de 1 MB.
const CALC = new Set(["displaystart", "playbackstart", "displayduration", "playbackduration"]), NEVER = new Set(["id", "notes"]);
let factory: { beats: Map<string, unknown>; notes: Map<string, unknown> } | null = null;
/** Los valores de fábrica, sacados de alphaTab mismo: un tiempo y una nota recién hechos. */
function defaults() {
  if (factory) return factory;
  const sc = new M.Score(), mb = new M.MasterBar(), tr = new M.Track(), st = new M.Staff(), bar = new M.Bar(), v = new M.Voice(), b = new M.Beat(), n = new M.Note();
  sc.addMasterBar(mb); tr.addStaff(st); sc.addTrack(tr); st.addBar(bar); bar.addVoice(v); v.beats.push(b); b.voice = v; b.notes.push(n); n.beat = b;
  type J = Map<string, unknown>;
  let x = at.model.JsonConverter.scoreToJsObject(sc) as J; for (const k of ["tracks", "staves", "bars", "voices", "beats"]) x = (x.get(k) as J[])[0];
  return (factory = { beats: x, notes: (x.get("notes") as J[])[0] });
}
function slimList(l: unknown[], kind: "beats" | "notes"): unknown[] {
  const def = defaults()[kind];
  return l.map((m) => {
    if (!(m instanceof Map)) return plainJson(m);
    const o: Record<string, unknown> = {};
    for (const [k, v] of m) {
      if (kind === "beats" && CALC.has(k)) continue;
      if (v !== null && typeof v === "object") { if (k === "notes") o[k] = slimList(v as unknown[], "notes"); else if (!Array.isArray(v) || v.length || !Array.isArray(def.get(k))) o[k] = plainJson(v); }
      else if (NEVER.has(k) || v !== def.get(k)) o[k] = v;
    }
    return o;
  });
}
/** La canción en JSON, sin lo que está en su valor de fábrica. Al abrirla queda idéntica (lo comprueban las pruebas). */
export const toJson = (score: Score) => JSON.stringify(plainJson(at.model.JsonConverter.scoreToJsObject(score)));
export const fromJson = (json: string) => {
  const s = at.model.JsonConverter.jsonToScore(json, settings);
  return s;
};

// ---------- consultas de tiempo ----------
/** Duración en ticks (negra = 960) de un valor rítmico con puntillos y tresillo. */
export function beatTicks(beat: Beat): number {
  let t = 3840 / beat.duration;
  let add = t / 2;
  for (let i = 0; i < beat.dots; i++) { t += add; add /= 2; }
  if (beat.hasTuplet) t = (t * beat.tupletDenominator) / beat.tupletNumerator;
  return t;
}
export function barCapacity(mb: at.model.MasterBar) {
  return (3840 / mb.timeSignatureDenominator) * mb.timeSignatureNumerator;
}
export function voiceUsed(voice: at.model.Voice) {
  return voice.beats.reduce((s, b) => s + beatTicks(b), 0);
}

// ---------- menú de pista: duplicar, pegar de otra canción, reafinar ----------
type JsObj = Record<string, unknown> & { tracks: Record<string, unknown>[] };
// JSON simple (claves en minúsculas, como lo escribe alphaTab).
const toObj = (score: Score) => JSON.parse(at.model.JsonConverter.scoreToJson(score)) as JsObj;
const fromObj = (o: JsObj) => { const sc = at.model.JsonConverter.jsonToScore(JSON.stringify(o), settings); assignChannels(sc); finishScore(sc); return sc; };
/** Una pista en JSON (para copiarla a otra canción). */
export const trackJson = (score: Score, t: number) => JSON.stringify(toObj(score).tracks[t]);

/** Copia una pista justo debajo de la original (con notas, sonido, afinación, efectos y datos). */
function dupTrack(score: Score, t: number, empty: boolean): Score {
  const src = score.tracks[t];
  if (!src) return score;
  const o = toObj(score);
  const copy = JSON.parse(JSON.stringify(o.tracks[t])) as Record<string, unknown>;
  copy.name = `${src.name} (copia)`.slice(0, 60);
  copy.shortname = String(copy.name).slice(0, 10);
  o.tracks.splice(t + 1, 0, copy);
  const out = fromObj(o);
  const fx = fxMap(score)[t], meta = metaMap(score)[t];
  out.notices = score.notices;
  remapTrackData(out, (i) => (i <= t ? i : i + 1));
  if (fx) { const m = fxMap(out); m[t + 1] = JSON.parse(JSON.stringify(fx)); writeFx(out, m); }
  if (meta) setMeta(out, t + 1, { ...meta, locked: undefined });
  const fc = fxChanges(score)[t];
  const au = autoMap(score)[t]; if (au) { const m = autoMap(out); m[t + 1] = JSON.parse(JSON.stringify(au)); writeAuto(out, m); }
  if (fc?.length) { const m = fxChanges(out); m[t + 1] = JSON.parse(JSON.stringify(fc)); writeFxChanges(out, m); }
  if (empty) for (const st of out.tracks[t + 1].staves) for (const bar of st.bars) for (const v of bar.voices) for (const b of v.beats) for (const n of b.notes.slice()) b.removeNote(n);
  if (empty) finishScore(out);
  return out;
}

/** Inserta al final una pista copiada de otra canción; ajusta su número de compases. */
function pasteTrack(score: Score, trackJson: string, name?: string): Score {
  let tr: Record<string, unknown> & { staves: { bars: unknown[] }[] };
  try { tr = JSON.parse(trackJson); } catch { return score; }
  const o = toObj(score);
  const n = score.masterBars.length;
  // Compases de relleno: uno vacío de la propia pista (sin notas).
  const emptyBar = (() => {
    const bars = tr.staves[0]?.bars as Record<string, unknown>[] | undefined;
    const b = bars?.[bars.length - 1];
    if (!b) return null;
    const c = JSON.parse(JSON.stringify(b)) as Record<string, unknown> & { voices?: { beats?: { notes?: unknown[]; isEmpty?: boolean }[] }[] };
    for (const v of c.voices ?? []) for (const be of v.beats ?? []) { be.notes = []; }
    return c;
  })();
  for (const st of tr.staves) {
    if (st.bars.length > n) st.bars.length = n;
    while (st.bars.length < n && emptyBar) st.bars.push(JSON.parse(JSON.stringify(emptyBar)));
  }
  if (name) tr.name = name;
  o.tracks.push(tr);
  const out = fromObj(o);
  out.notices = score.notices;
  return out;
}

/** Cambia la afinación conservando el sonido: cada nota se mueve a la cuerda y traste más cercanos. */
function retune(score: Score, t: number, tuning: number[]) {
  const tr = score.tracks[t], st = tr?.staves[0];
  if (!st || !st.isStringed || tuning.length !== st.tuning.length) return;
  const old = st.tuning.slice();
  // En alphaTab la cuerda 1 es la más grave (índice tuning.length - 1 en el arreglo).
  const pitch = (str: number, fret: number, tun: number[]) => tun[tun.length - str] + fret + st.capo;
  for (const bar of st.bars) for (const v of bar.voices) for (const b of v.beats) {
    const used = new Set<number>();
    const notes = b.notes.slice().sort((a, c) => pitch(a.string, a.fret, old) - pitch(c.string, c.fret, old));
    for (const n of notes) {
      const p = pitch(n.string, n.fret, old);
      let best: { s: number; f: number } | null = null;
      for (let s = 1; s <= tuning.length; s++) {
        if (used.has(s)) continue;
        const f = p - tuning[tuning.length - s] - st.capo;
        if (f < 0 || f > 24) continue;
        const stay = s === n.string ? -0.5 : 0; // si puede quedarse en su cuerda, mejor
        if (!best || f + stay < best.f + (best.s === n.string ? -0.5 : 0)) best = { s, f };
      }
      if (best) { used.add(best.s); n.string = best.s; n.fret = best.f; }
    }
  }
  st.stringTuning = new M.Tuning("", tuning.slice(), false);
}
