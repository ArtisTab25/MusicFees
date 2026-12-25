// Otras formas de tocar la misma nota: otra cuerda, otro dedo, otras llaves, otra posición de la vara. La primera es la que usa la app.
import type * as at from "@coderline/alphatab";
import { barIds, metaMap, type Op, type BeatRef } from "../../score/model";
import { BOWED, fingeringOf, INSTS, isBowed, nameOf, positionName, slidePositions, type BowedId, type Fingering, type InstId } from "./digitacion";
import { PULL, PUSH } from "./acordeon";

type Score = at.model.Score; type Track = at.model.Track; type Beat = at.model.Beat; type Note = at.model.Note;
export interface Choice { /** lo que se guarda («» = que decida la app) */ code: string; text: string }
// ---------- arcos ----------
const CU = ["cuarta", "tercera", "segunda", "primera"];
/** Cuerda y dedo posibles. `s2f3` = cuerda 2 (0 = grave), dedo 3. */
export function bowChoices(id: BowedId, midi: number): Choice[] {
  const out: Choice[] = [], top = { violin: 27, viola: 22, cello: 24, contrabass: 24 }[id]; const step = id === "violin" || id === "viola" ? [0, 0, 2, 3, 5] : id === "cello" ? [0, 0, 1, 2, 3] : [0, 0, 1, 1, 2];
  for (let s = 3; s >= 0; s--) { const semi = midi - BOWED[id][s]; if (semi < 0 || semi > top) continue; if (!semi) { out.push({ code: `s${s}f0`, text: `${CU[s]} al aire` }); continue; } for (const f of id === "contrabass" ? [1, 2, 4] : [1, 2, 3, 4]) { const b = semi - step[f]; if (b >= 1) out.push({ code: `s${s}f${f}`, text: `${CU[s]}, dedo ${f} (${positionName(b)} posición)` }); } }
  return out.sort((a, b) => +(a.code[3] !== "0") - +(b.code[3] !== "0")).slice(0, 12);
}
export const bowCode = (c: string | undefined) => { const m = /^s([0-3])f([0-4])$/.exec(c ?? ""); return m ? { string: Number(m[1]), finger: Number(m[2]) } : null; };
// ---------- vientos ----------
const V3 = [[], ["2"], ["1"], ["1", "2"], ["2", "3"], ["1", "3"], ["1", "2", "3"]] as string[][];
const say = (v: string[]) => (v.length ? `pistón ${v.join("-")}` : "al aire, sin pistones");
/** Otras digitaciones de una nota. `alt` es la clave que se guarda: las propias llaves. */
export function windChoices(id: InstId, p: number, harp = 0): Fingering[] {
  const main = fingeringOf(id, p, harp); if (!main) return []; const out = [main], add = (f: Fingering) => { if (!out.some((x) => [...x.keys].sort().join() === [...f.keys].sort().join())) out.push(f); };
  const I = INSTS[id], w = p + I.write;
  if (I.family === "slide") for (const n of slidePositions(p)) add({ keys: [`P${n}`], text: `vara en ${n}.ª posición` });
  // El tercer pistón solo baja lo mismo que el 1 y el 2 juntos; más pistones bajan desde un armónico más arriba.
  if (id === "trumpet" || id === "tuba" || id === "sousaphone" || id === "charcheta") {
    const H = id === "tuba" || id === "sousaphone" ? [34, 41, 46, 50, 53, 58, 62, 65] : [60, 67, 72, 76, 79, 84, 88, 91]; for (const h of H) { const d = h - w; if (d < 0 || d > 6) continue; add({ keys: V3[d].map((x) => `V${x}`), text: say(V3[d]) }); if (d === 3) add({ keys: ["V3"], text: say(["3"]) }); }
  }
  if (id.startsWith("sax") && (w === 70 || w === 82)) add({ keys: [...(w === 82 ? ["O"] : []), "L1", "R1"], text: "izquierda 1, derecha 1 (una y una)" });
  if (id === "harmonica") { const lo = harp >= 7 ? 48 + harp : 60 + harp, B = [0, 4, 7, 12, 16, 19, 24, 28, 31, 36], D = [2, 7, 11, 14, 17, 21, 23, 26, 29, 33]; for (let i = 0; i < 10; i++) for (const [l, t] of [[B, "sopla"], [D, "aspira"]] as const) if (lo + l[i] === p) add({ keys: [`H${i + 1}`, t === "sopla" ? "blow" : "draw"], text: `hoyo ${i + 1}, ${t}` }); }
  return out;
}
export function buttonChoices(p: number, shift: number): Fingering[] {
  const out: Fingering[] = []; for (const [T, k, t] of [[PUSH, "push", "cerrando"], [PULL, "pull", "abriendo"]] as const) T.forEach((row, r) => row.forEach((m, c) => { if (m !== null && m + shift === p) out.push({ keys: [k, `B${r + 1}-${c + 1}`], text: `hilera ${r + 1}, botón ${c + 1}, ${t}` }); })); return out;
}
export const windCode = (f: Fingering) => f.keys.join("+");
export const windFrom = (list: Fingering[], code: string | undefined) => (code === undefined ? undefined : list.find((f) => windCode(f) === code));

// ---------- guardar con la canción ----------
const TICK = (b: Beat) => b.playbackStart;
/** Clave de una nota que no cambia al mover, insertar o borrar compases. */
export const digKey = (ids: number[], r: BeatRef, b: Beat, midi: number) => `${ids[r.b]}.${r.v}.${TICK(b)}.${midi}`;
export const digOf = (s: Score, t: number): Record<string, string> => metaMap(s)[t]?.dig ?? {};
/** Guarda (o quita, con "") la opción de una nota. De paso suelta las de compases que ya no existen. */
export function digOp(s: Score, t: number, key: string, code: string): Op {
  const ids = new Set(barIds(s).map(String)), d: Record<string, string> = {}; for (const [k, v] of Object.entries(digOf(s, t))) if (k !== key && ids.has(k.split(".")[0])) d[k] = v; if (code) d[key] = code; return { k: "trackMeta", t, meta: { dig: Object.keys(d).length ? d : (null as unknown as undefined) } };
}
// ---------- visto bueno ----------
/** Huella de las notas y digitaciones de una pista: si algo cambia, el visto bueno deja de ser válido. */
export function digHash(s: Score, t: number): string {
  let h = 5381; const put = (x: string | number) => { for (const c of String(x)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; h = (h * 33 + 7) >>> 0; }, tr: Track | undefined = s.tracks[t]; if (!tr) return "";
  const dig = digOf(s, t); tr.staves.forEach((st) => st.bars.forEach((bar) => bar.voices.forEach((v) => v.beats.forEach((b) => { for (const n of b.notes.slice().sort((x: Note, y: Note) => x.realValue - y.realValue)) { put(bar.index); put(b.playbackStart); put(n.realValue); put(st.isStringed ? `${n.string}/${n.fret}` : ""); put(n.leftHandFinger); } })))); for (const k of Object.keys(dig).sort()) put(k + dig[k]); return h.toString(36);
}
export const choiceName = (midi: number) => nameOf(midi);
export { isBowed };
