// Ramas (21): dos o más versiones de los mismos compases, vivas a la vez. En la partitura está una; las demás viajan con la
// canción y se cambian de un toque, con todo y lo que les edites.
import { barIds, branches, voiceClipsAt, type Branch, type BranchTrack, type Op } from "../score/model";
import type { Score } from "./base";
export const MAX_BARS = 32, MAX_ALT = 4;
/** Compases que ocupa hoy, o null si se borraron o se separaron. */
export function placeOf(sc: Score, g: Branch): number[] | null { const ids = barIds(sc), l = g.bars.map((id) => ids.indexOf(id)); return l.every((b, i) => b >= 0 && (!i || b === l[i - 1] + 1)) ? l : null; }
/** Copia de lo que tocan todas las pistas en esos compases. */
export function capture(sc: Score, bars: number[]): BranchTrack[] {
  return sc.tracks.map((tr) => ({ name: tr.name, bars: bars.map((b) => Object.entries(voiceClipsAt(tr, b)).map(([v, beats]) => { const vb = tr.staves[Math.floor(Number(v) / 4)]?.bars[b]?.voices[Number(v) % 4]?.beats, st = tr.staves[Math.floor(Number(v) / 4)]; return { v: Number(v), beats: vb?.every((x) => x.isEmpty) ? [] : beats.map((c, i) => ({ ...c, text: c.text ?? ((vb?.[i]?.chordId && st.chords?.get(vb[i].chordId!)?.name) || null) })) }; })) }));
}
const put = (sc: Score, bars: number[], data: BranchTrack[]): Op[] => { const left = data.map((d, i) => ({ d, i })), ops: Op[] = []; sc.tracks.forEach((tr, t) => { let k = left.findIndex((x) => x.i === t && x.d.name === tr.name); if (k < 0) k = left.findIndex((x) => x.d.name === tr.name); if (k < 0) return; const [{ d }] = left.splice(k, 1); bars.forEach((b, i) => { const have = Object.keys(voiceClipsAt(tr, b)).map(Number), vs = new Set([...have, ...(d.bars[i] ?? []).map((x) => x.v)]); for (const v of vs) { const x = d.bars[i]?.find((y) => y.v === v); if (!x && v % 4 === 0 && v > 0) continue; ops.push({ k: "setVoice", t, b, v, beats: x?.beats ?? [] }); } }); }); return ops; };
export function start(sc: Score, a: number, z: number, name: string): Op[] { const ids = barIds(sc), bars = Array.from({ length: z - a + 1 }, (_, i) => ids[a + i]); return [{ k: "branch", br: { id: `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, name, bars, on: 1, alts: [{ name: "A", data: capture(sc, bars.map((_, i) => a + i)) }, { name: "B", data: null }] } }]; }
export function swap(sc: Score, g: Branch, to: number): Op[] | null { const l = placeOf(sc, g), d = g.alts[to]?.data; if (!l || !d || to === g.on) return null; const alts = g.alts.map((x, i) => (i === g.on ? { ...x, data: capture(sc, l) } : i === to ? { ...x, data: null } : x)); return [...put(sc, l, d), { k: "branch", br: { ...g, on: to, alts } }]; }
export function more(sc: Score, g: Branch): Op[] | null { const l = placeOf(sc, g); if (!l || g.alts.length >= MAX_ALT) return null; const alts = g.alts.map((x, i) => (i === g.on ? { ...x, data: capture(sc, l) } : x)); return [{ k: "branch", br: { ...g, on: alts.length, alts: [...alts, { name: "ABCD"[alts.length], data: null }] } }]; }
export const choose = (g: Branch): Op[] => [{ k: "branch", del: g.id }];
export const listOf = (sc: Score) => branches(sc);
