// Comparar dos versiones de una canción, pista por pista y compás por compás, aunque se hayan metido o quitado compases.
import type * as at from "@coderline/alphatab";
import { beatToClip, voiceAt, voiceIds, type ClipBeat } from "../score/model";
type Score = at.model.Score;
export type Kind = "igual" | "nuevo" | "quitado" | "cambiado";
export interface Row { a: number | null; b: number | null; kind: Kind }
/** Empareja dos listas: lo igual queda junto; lo que sobra de un lado y del otro en el mismo hueco se toma como cambiado. */
export function align(A: string[], B: string[]): Row[] {
  let s = 0, ea = A.length, eb = B.length; while (s < ea && s < eb && A[s] === B[s]) s++; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const n = ea - s, m = eb - s, W = m + 1, t = new Uint16Array((n + 1) * W); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * W + j] = A[s + i] === B[s + j] ? t[(i + 1) * W + j + 1] + 1 : Math.max(t[(i + 1) * W + j], t[i * W + j + 1]);
  const out: Row[] = []; for (let i = 0; i < s; i++) out.push({ a: i, b: i, kind: "igual" }); let i = 0, j = 0, del: number[] = [], add: number[] = [];
  const flush = () => { for (let k = 0; k < Math.max(del.length, add.length); k++) { const a = del[k] ?? null, b = add[k] ?? null; out.push({ a, b, kind: a == null ? "nuevo" : b == null ? "quitado" : "cambiado" }); } del = []; add = []; };
  while (i < n || j < m) { if (i < n && j < m && A[s + i] === B[s + j]) { flush(); out.push({ a: s + i, b: s + j, kind: "igual" }); i++; j++; } else if (j >= m || (i < n && t[(i + 1) * W + j] >= t[i * W + j + 1])) del.push(s + i++); else add.push(s + j++); } flush();
  for (let k = 0; ea + k < A.length; k++) out.push({ a: ea + k, b: eb + k, kind: "igual" }); return out;
}
export const beatsOf = (sc: Score, t: number, b: number): ClipBeat[][] => { const tr = sc.tracks[t]; return tr ? voiceIds(tr, b).map((v) => (voiceAt(tr, b, v)?.beats ?? []).map((x) => beatToClip(tr, x))) : []; };
const noteKey = (n: ClipBeat["notes"][number]) => JSON.stringify([n.str ?? 0, n.fret ?? null, n.pitch ?? null, [...n.fx].sort()]), beatKey = (b: ClipBeat) => JSON.stringify([b.dur, b.dots, b.tup, b.tupd ?? 0, b.slur ?? 0, b.notes.map(noteKey).sort()]);
const chordsAt = (sc: Score, t: number, b: number) => voiceIds(sc.tracks[t], b).flatMap((v) => (voiceAt(sc.tracks[t], b, v)?.beats ?? []).map((x) => x.chordId ?? ""));
const barKey = (sc: Score, t: number, b: number) => { const m = sc.masterBars[b]; return JSON.stringify([m.timeSignatureNumerator, m.timeSignatureDenominator, m.repeatCount, m.isRepeatStart, m.section?.text ?? "", m.tempoAutomations.map((a) => [a.ratioPosition, a.value]), chordsAt(sc, t, b), beatsOf(sc, t, b).map((v) => v.map(beatKey))]); };
export interface TrackDiff { name: string; a: number | null; b: number | null; rows: Row[]; count: Record<Kind, number> }
/** Cada pista de una versión con la suya en la otra: por nombre y, si no, por lugar. */
export function diffScores(A: Score, B: Score): TrackDiff[] {
  const free = new Set(B.tracks.map((_, i) => i)), pair = A.tracks.map((t, i) => { const same = [i, ...B.tracks.keys()].find((j) => free.has(j) && B.tracks[j]?.name === t.name); if (same == null) return null; free.delete(same); return same; });
  A.tracks.forEach((t, i) => { if (pair[i] == null && free.has(i) && B.tracks[i].staves[0].isPercussion === t.staves[0].isPercussion) { pair[i] = i; free.delete(i); } });
  const one = (a: number | null, b: number | null): TrackDiff => { const ka = a == null ? [] : A.masterBars.map((_, i) => barKey(A, a, i)), kb = b == null ? [] : B.masterBars.map((_, i) => barKey(B, b, i)), rows = align(ka, kb), count = { igual: 0, nuevo: 0, quitado: 0, cambiado: 0 }; for (const r of rows) count[r.kind]++; return { name: (b != null ? B.tracks[b] : A.tracks[a!]).name, a, b, rows, count }; };
  return [...A.tracks.map((_, i) => one(i, pair[i])), ...[...free].sort((x, y) => x - y).map((j) => one(null, j))];
}
/** Qué tiempos de un compás cambian respecto al otro (para colorearlos), voz por voz. */
export function beatMarks(x: ClipBeat[], y: ClipBeat[]): boolean[] { const hit = new Set(align(x.map(beatKey), y.map(beatKey)).filter((r) => r.kind === "igual").map((r) => r.a)); return x.map((_, i) => !hit.has(i)); }
export function saySummary(c: Record<Kind, number>): string { const l = [[c.nuevo, "nuevo", "nuevos"], [c.quitado, "quitado", "quitados"], [c.cambiado, "cambiado", "cambiados"]] as const, s = l.filter(([n]) => n).map(([n, a, b]) => `${n} ${n === 1 ? a : b}`); return s.length ? s.join(", ") : "sin cambios"; }
