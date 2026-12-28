// Qué se puede aprender en cada instrumento sin tener una canción: primeras notas, escala y melodías de dominio público.
import { arrange, isFret, type Kind, type Step } from "./revisar";
import { INSTS, type InstId } from "./digitacion";
import { octaveFor, tuningFor } from "./registro";
import { SOLO, STROKE, type SoloId } from "./percusion3d";

/** Un paso de la lección: qué suena y cómo se toca. */
export type Lick = Step & { midis: number[]; drums?: number[]; /** cuándo va, en negras desde el inicio */ at?: number };
export type AnyKind = Kind | "kit" | "handperc" | `solo:${SoloId}`;
export const isPercKind = (k: AnyKind): k is Exclude<AnyKind, Kind> => k === "kit" || k === "handperc" || k.startsWith("solo:");
export interface Song { id: string; name: string; from?: string; notes: number[]; /** cuánto dura cada nota, en negras (sin esto, todas una) */ q?: number[] }
const C = 60;
export const SONGS: Song[] = [
  { id: "primeras", name: "Primeras cinco notas", notes: [0, 2, 4, 5, 7, 5, 4, 2].map((x) => C + x) },
  { id: "escala", name: "Escala de do mayor", notes: [0, 2, 4, 5, 7, 9, 11, 12].map((x) => C + x) },
  { id: "alegria", name: "Himno a la alegría", from: "Beethoven", notes: [4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2].map((x) => C + x), q: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 0.5, 2] },
  { id: "estrellita", name: "Estrellita, ¿dónde estás?", from: "Tradicional", notes: [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0].map((x) => C + x), q: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2] },
  { id: "martinillo", name: "Martinillo", from: "Tradicional", notes: [0, 2, 4, 0, 0, 2, 4, 0, 4, 5, 7, 4, 5, 7].map((x) => C + x), q: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2] },
];
/** Lo más grave y lo más agudo que se usa para aprender en ese instrumento. */
export function rangeOf(k: Kind): [number, number] { if (k === "keys") return [36, 96]; if (isFret(k)) { const t = tuningFor(k)!; return [Math.min(...t), Math.max(...t) + 12]; } const I = INSTS[k as InstId]; return [I.lo, I.hi]; }
/** La canción en ese instrumento: a la octava que cabe y, si no cabe ni así, en otro tono. */
export function songFor(k: Kind, s: Song): Lick[] {
  const [lo, hi] = rangeOf(k); let best = s.notes, miss = Infinity;
  for (const t of [0, 7, 5, 2, 9, 10, 3]) { const n = s.notes.map((x) => x + t), o = n.map((x) => x + octaveFor(n, lo, hi)), l = arrange(k, o.map((x) => [x])), bad = o.filter((x, i) => x < lo || x > hi || !playable(l[i])).length; if (bad < miss) { miss = bad; best = o; } if (!bad) break; }
  let at = 0; const when = s.notes.map((_, i) => { const t = at; at += s.q?.[i] ?? 1; return t; });
  return arrange(k, best.map((x) => [x])).map((x, i) => ({ ...x, at: when[i] })).filter(playable);
}
export const playable = (s: Step) => !!(s.frets?.length || s.keys?.length || s.inst?.length && s.inst.every((x) => x.f));

const HIT = (drums: number[], text: string): Lick => ({ drums, midis: drums, text });
export const RHYTHMS: { id: string; name: string }[] = [{ id: "basico", name: "Ritmo básico" }, { id: "variado", name: "Ritmo con más golpes" }];
/** Ritmos paso a paso, en corcheas parejas. */
export const rhythmFor = (k: Exclude<AnyKind, Kind>, id: string): Lick[] => hitsOf(k, id).map((x, i) => ({ ...x, at: i / 2 }));
function hitsOf(k: Exclude<AnyKind, Kind>, id: string): Lick[] {
  if (k === "kit") { const N: Record<string, [number[], string]> = { k: [[36, 42], "Bombo y hi-hat"], h: [[42], "Hi-hat"], s: [[38, 42], "Caja y hi-hat"], b: [[36], "Bombo"], t: [[48], "Tom 1"], u: [[45], "Tom 2"], f: [[41], "Tom de piso"], c: [[36, 49], "Bombo y crash"] }; return [...(id === "basico" ? "khshkhsh" : "khshkbshtuf" + "c")].map((c) => HIT(...N[c])); }
  if (k === "handperc") { const l = [62, 63, 64, 60, 61, 56, 75, 70].filter((m) => STROKE[m]); return (id === "basico" ? [63, 63, 62, 63, 64, 64] : [...l, 63, 64]).map((m) => HIT([m], STROKE[m] ?? "")).filter((x) => x.text); }
  const S = SOLO[k.slice(5) as SoloId], lo = HIT([36], `Golpe grave: ${S.lo}`), hi = HIT([38], `Golpe agudo: ${S.hi}`); return [...(id === "basico" ? "LHHLLHLH" : "LHHLHHLHLLHH")].map((c) => (c === "L" ? lo : hi));
}
/** Qué tan lejos quedó lo que tocaste, en palabras. */
export function advice(heard: number, want: number[]): string {
  const w = want.reduce((a, b) => (Math.abs(b - heard) < Math.abs(a - heard) ? b : a)), d = w - heard, n = Math.abs(d), dir = d > 0 ? "más agudo" : "más grave"; if (!d) return "";
  if (n % 12 === 0) return `es la misma nota, pero ${n === 12 ? "una octava" : `${n / 12} octavas`} ${dir}`; const tones = n / 2; return `${n === 1 ? "medio tono" : n === 2 ? "un tono" : n % 2 ? `${Math.floor(tones)} ${tones < 2 ? "tono" : "tonos"} y medio` : `${tones} tonos`} ${dir}`;
}
