// La Banda virtual leída de una canción abierta: acordes y secciones por compás, y sus pistas escritas. La usan la
// ventana «Banda virtual», la «Banda que te sigue» y «Pídelo con palabras».
import type * as at from "@coderline/alphatab";
import type { Op } from "../score/model";
import { groupsAt } from "../score/metrica";
import { rebuild } from "../compose/hum";
import { parseChord } from "../modules/escenario/chart";
import { barHits, barsFromOrder, percPart, STYLES, toPart, type BandStyle, type BarIn, type PercOpts } from "./band";
import "../crear/patrones";
import { findClave, PLAYERS, type ClaveKind, type Player } from "./percu";

type Score = at.model.Score;
export type PartK = "drums" | "bass" | "comp";
export const PART_NAME: Record<PartK, string> = { drums: "Batería (banda)", bass: "Bajo (banda)", comp: "Acompañamiento" };
/** Acordes por compás: cifrados de cualquier pista (o el texto de un tiempo si es un acorde). */
export function chordsPerBar(sc: Score): { at: number; name: string }[][] {
  const per: { at: number; name: string }[][] = sc.masterBars.map(() => []);
  for (const tr of sc.tracks) for (const st of tr.staves) st.bars.forEach((bar, b) => { for (const v of bar.voices) for (const bt of v.beats) { const name = (bt.chordId && st.chords?.get(bt.chordId)?.name) || (bt.text && parseChord(bt.text) ? bt.text : null); if (name && !per[b].some((x) => Math.abs(x.at - bt.playbackStart / 960) < 1e-3)) per[b].push({ at: bt.playbackStart / 960, name }); } });
  per.forEach((x) => x.sort((a, z) => a.at - z.at)); return per;
}
/** Compases listos para `barHits`. `guess`: acordes para los compases que no tienen nada escrito en toda la canción. */
export function songBars(sc: Score, guess?: { at: number; name: string }[][]): { bars: BarIn[]; withChords: number } {
  let per = chordsPerBar(sc); const withChords = per.filter((x) => x.length).length; if (!withChords && guess) per = sc.masterBars.map((_, b) => guess[b] ?? []);
  let si = 0, sec = ""; const names: string[] = [];
  const seq = sc.masterBars.map((m, b) => { if (b && m.section) si++; if (m.section) sec = m.section.text || m.section.marker; names[si] = sec; return { si, meter: `${m.timeSignatureNumerator}/${m.timeSignatureDenominator}`, groups: groupsAt(sc, b).groups, chords: per[b] }; });
  return { bars: barsFromOrder(seq, (i) => names[i] ?? ""), withChords };
}
/** La clave que ya lleva la canción (o son 3-2 si no se nota). */
export function songClave(sc: Score): { clave: ClaveKind; threeFirst: boolean } {
  const mbs = sc.masterBars, mel = sc.tracks.map((t) => t.staves[0].bars.map((bar, b) => (mbs[b].timeSignatureNumerator === 4 && mbs[b].timeSignatureDenominator === 4 ? bar.voices[0].beats.filter((x) => x.notes.length).map((x) => ({ t: x.playbackStart / 960, w: 1 })) : null)));
  const f = findClave(mbs.map((_, b) => mel.flatMap((t) => t[b] ?? []))); return f && f.conf > 0.2 ? { clave: f.kind, threeFirst: f.threeFirst } : { clave: "son", threeFirst: true };
}
/** Pistas nuevas con la banda escrita en los compases `a`–`z` (toda la canción si no se dice). */
export function bandOps(sc: Score, st: BandStyle, parts: PartK[], players: Player[], clave: { clave: ClaveKind; threeFirst: boolean }, a = 0, z = sc.masterBars.length - 1, guess?: { at: number; name: string }[][]): Op[] {
  const { bars } = songBars(sc, guess), t0 = sc.tracks.length, ops: Op[] = [], who = PLAYERS.filter(([k]) => players.includes(k)), preset = { drums: "drums", bass: "bass_finger", comp: st.comp === "piano" ? "piano" : "gtr_steel" }, perc: PercOpts | undefined = who.length ? { players: who.map(([k]) => k), ...clave } : undefined;
  parts.forEach((k) => ops.push({ k: "trackAdd", preset: preset[k], name: PART_NAME[k] })); who.forEach(([, l]) => ops.push({ k: "trackAdd", preset: "latin", name: `${l} (banda)` }));
  for (let b = a; b <= z; b++) {
    const hits = barHits(st, bars[b], perc), ticks = Math.round(sc.masterBars[b].calculateDuration());
    parts.forEach((k, j) => ops.push({ k: "setVoice", t: t0 + j, b, v: 0, beats: rebuild(toPart(hits, k), [ticks], 240)[0] }));
    who.forEach(([k], j) => ops.push({ k: "setVoice", t: t0 + parts.length + j, b, v: 0, beats: rebuild(percPart(hits, k), [ticks], 240)[0] }));
  }
  return ops;
}
export const styleOf = (id: string) => STYLES.find((x) => x.id === id) ?? STYLES[1];
