// Posturas para las demás ventanas: un acorde en el instrumento, qué cambia entre dos posturas y los golpes de una pista como pasos.
import type * as at from "@coderline/alphatab";
import { fingerFrets, type Fingered } from "./fingers";
import { arrange, isFret, type FretKind, type Kind, type Problem } from "./revisar";
import { INSTS, instOf, nameOf, type InstId } from "./digitacion";
import { luthOf, octaveFor, tuningFor } from "./registro";
import { G6, byDifficulty, keysVoicing, voicings, voicingLevel, type ChordType } from "../../score/chords";
import type { AnyKind, Lick } from "./lecciones";
import { isHandPerc, soloOf } from "./percusion3d";

type Track = at.model.Track; type Beat = at.model.Beat;
export interface ChordLike { root: number; type: ChordType; bass: number | null }
const mod = (x: number) => ((x % 12) + 12) % 12;
const DEDO = ["", "índice", "medio", "anular", "meñique"];

// ---------- acordes ----------
/** Instrumentos en los que se puede enseñar un acorde. */
export const chordKind = (k: AnyKind): Kind => (k === "keys" || (isFret(k as Kind) && tuningFor(k)) ? (k as Kind) : "acoustic");
/** Trastes (de la cuerda aguda a la grave, −1 = no se toca) como paso con dedos. */
export function fretsLick(kind: FretKind, frets: number[], tuning = tuningFor(kind)!): Lick {
  const n = tuning.length, ev = frets.map((f, i) => ({ string: n - i, fret: f })).filter((x) => x.fret >= 0).sort((a, b) => a.string - b.string), fr = fingerFrets([ev])[0]; return { frets: fr, midis: fr.map((x) => tuning[n - x.string] + x.fret), text: sayFrets(fr, n) };
}
const sayFrets = (fr: Fingered[], n: number) => { const bar = fr.filter((x) => x.barre), rest = fr.filter((x) => !x.barre); return [bar.length > 1 ? `cejilla en el traste ${bar[0].fret}` : "", ...rest.filter((x) => x.fret > 0).map((x) => `${DEDO[x.finger] || "sin dedo"} en la cuerda ${n + 1 - x.string}, traste ${x.fret}`), rest.some((x) => !x.fret) ? `al aire: ${rest.filter((x) => !x.fret).map((x) => n + 1 - x.string).sort((a, b) => b - a).join(", ")}` : ""].filter(Boolean).join(" · "); };
/** Posiciones de un acorde en un instrumento con otra afinación que la guitarra: todas las cuerdas que se puedan, en cuatro trastes. */
function searchFrets(T: number[], c: ChordLike): number[][] {
  const pcs = new Set(c.type.iv.map((i) => mod(c.root + i))), need = Math.min(3, pcs.size), out: { f: number[]; cost: number }[] = [], n = T.length;
  if (c.bass !== null) pcs.add(mod(c.bass));
  for (let base = 0; base <= 9; base++) {
    const opts = T.map((o) => { const l = [-1]; for (const f of new Set([0, ...[0, 1, 2, 3].map((k) => Math.max(1, base) + k)])) if (pcs.has(mod(o + f))) l.push(f); return l; }), cur: number[] = [];
    const go = (s: number) => { if (s === n) { const on = cur.map((f, i) => ({ f, i })).filter((x) => x.f >= 0), have = new Set(on.map((x) => mod(T[x.i] + x.f))), fr = on.filter((x) => x.f > 0).map((x) => x.f); if (have.size < need || on.length < Math.min(n, 3) || !have.has(mod(c.root))) return; const lo = fr.length ? Math.min(...fr) : 0, atLo = fr.filter((x) => x === lo).length, fg = atLo > 1 ? 1 + fr.length - atLo : fr.length; if (fg > 4) return; const inner = cur.slice(on[0].i, on[on.length - 1].i + 1).filter((f) => f < 0).length, low = on.reduce((a, x) => (T[x.i] + x.f < T[a.i] + a.f ? x : a)); out.push({ f: cur.slice(), cost: lo * 0.8 + fg * 0.4 + (n - on.length) * 1.1 + inner * 3 + (fr.length ? Math.max(...fr) - lo : 0) * 0.4 + (mod(T[low.i] + low.f) === mod(c.bass ?? c.root) ? 0 : 0.8) }); return; } for (const f of opts[s]) { cur[s] = f; go(s + 1); } cur.length = s; };
    go(0);
  }
  const seen = new Set<string>(); return out.sort((a, b) => a.cost - b.cost).filter((x) => { const k = x.f.join(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12).map((x) => x.f);
}
/** Formas de tocar un acorde, de la más fácil a la más difícil. */
export function chordShapes(kind: Kind, c: ChordLike): Lick[] {
  if (kind === "keys") { const base = keysVoicing(c.root, c.type, 4, 4).sort((a, b) => a - b), left = 36 + mod(c.bass ?? c.root), out: number[][] = []; let cur = base; for (let i = 0; i < Math.min(4, base.length); i++) { out.push([left, ...cur]); cur = [...cur.slice(1), cur[0] + 12]; if (cur[cur.length - 1] > 81) cur = cur.map((x) => x - 12); } return out.map((e) => arrange("keys", [e])[0]); }
  const T = tuningFor(kind)!; if (kind === "bass") { const r = 28 + mod((c.bass ?? c.root) - 28), five = c.type.iv.includes(7) ? 7 : c.type.iv.includes(6) ? 6 : c.type.iv.includes(8) ? 8 : 12; return [[r, r + five], [r, r + 12], [r]].map((e) => arrange("bass", [e], 9)[0]).filter((l) => l.frets!.length); }
  const l = T.join() === G6.join() && c.bass === null ? byDifficulty(voicings(c.root, c.type)).map((v) => v.frets) : searchFrets(T, c); // Primero las que la mano alcanza sin saltar ningún dedo.
  const all = l.map((f) => fretsLick(kind as FretKind, f, T)), good = all.filter((x) => x.frets!.every((f) => !f.out)); return good.length ? good : all;
}
export const levelOf = (kind: Kind, l: Lick, c: ChordLike) => { if (!isFret(kind) || !l.frets || tuningFor(kind)!.length !== 6) return ""; const f = new Array(6).fill(-1); for (const x of l.frets) f[6 - x.string] = x.fret; const v = voicings(c.root, c.type).find((y) => y.frets.join() === f.join()); return v ? voicingLevel(v).label : ""; };

// ---------- movimiento ----------
const posOf = (l: Lick) => { const on = (l.frets ?? []).filter((x) => x.fret > 0 && x.finger > 0); return on.length ? Math.max(1, Math.min(...on.map((x) => x.fret - x.finger + 1))) : null; };
/** Cuánto cambia la mano de una postura a otra: número para comparar y frase para decirlo. */
export function change(a: Lick, b: Lick): { cost: number; text: string } {
  if (a.frets && b.frets) {
    const A = a.frets.filter((x) => x.fret > 0 && x.finger > 0), B = b.frets.filter((x) => x.fret > 0 && x.finger > 0), stay = B.filter((x) => A.some((y) => y.finger === x.finger && y.string === x.string && y.fret === x.fret)).length, move = B.length - stay, p = posOf(a), q = posOf(b), d = p !== null && q !== null ? Math.abs(p - q) : 0;
    const t = [d ? `la mano se mueve ${d} ${d === 1 ? "traste" : "trastes"}` : "la mano no se mueve de lugar", stay ? `${stay} ${stay === 1 ? "dedo se queda" : "dedos se quedan"}` : "", move ? `${move} ${move === 1 ? "dedo cambia" : "dedos cambian"}` : ""].filter(Boolean); return { cost: d * 1.2 + move * 0.7 - stay * 0.5, text: t.join(", ") };
  }
  const R = (l: Lick) => (l.keys ?? []).filter((x) => x.hand === "R").map((x) => x.midi), x = R(a), y = R(b), stay = y.filter((m) => x.includes(m)).length, span = y.reduce((s, m) => s + (x.length ? Math.min(...x.map((q) => Math.abs(q - m))) : 0), 0);
  return { cost: span * 0.35 - stay * 0.3, text: stay === y.length && y.length ? "la mano derecha no se mueve" : `${stay ? `${stay} ${stay === 1 ? "tecla se queda" : "teclas se quedan"}, ` : ""}las demás se mueven ${span} ${span === 1 ? "semitono" : "semitonos"} en total` };
}
/** Una serie de acordes, cada uno en la forma que menos mueve la mano desde la anterior. */
export function chordPath(kind: Kind, cs: ChordLike[]): Lick[] { const out: Lick[] = []; for (const c of cs) { const l = chordShapes(kind, c); if (!l.length) { out.push({ midis: [], text: "No encontré una forma cómoda en este instrumento." }); continue; } const prev = out.filter((x) => x.midis.length).at(-1); out.push(prev ? l.map((x, i) => ({ x, k: change(prev, x).cost + i * 0.35 })).sort((a, b) => a.k - b.k)[0].x : l[0]); } return out; }

// ---------- pistas ----------
/** Con qué modelo se ve una pista (lo mismo que decide Aprender). */
export function modelOf(tr: Track): AnyKind {
  const st = tr.staves[0], p = tr.playbackInfo.program; if (st.isPercussion) { const s = soloOf(tr.name); return s ? `solo:${s}` : isHandPerc(tr.percussionArticulations.map((a) => a.outputMidiNumber)) ? "handperc" : "kit"; }
  if (st.isStringed && st.tuning.length) { if (p <= 23 || (p >= 80 && p <= 103)) return "keys"; return luthOf(st.tuning, p) ?? (Math.min(...st.tuning) < 38 || (p >= 32 && p <= 39) ? "bass" : p === 24 || p === 25 ? "acoustic" : "electric"); }
  const ns = st.bars.flatMap((b) => b.voices[0]?.beats.flatMap((x) => x.notes.map((n) => n.realValue)) ?? []); return tr.staves.length > 1 ? "keys" : instOf(p, ns, 1, tr.name) ?? "keys";
}
export interface TrackLick { /** tick desde el inicio de la canción */ tick: number; bar: number; lick: Lick; beat: Beat }
/** Los golpes de una pista como pasos. En tablatura se respeta la cuerda y el dedo escritos. */
export function trackLicks(tr: Track, from: number, to: number, kind: AnyKind = modelOf(tr)): TrackLick[] {
  const st = tr.staves[0], sc = tr.score, by = new Map<number, { bar: number; beats: Beat[] }>();
  for (const s of tr.staves) for (let b = from; b <= to; b++) for (const v of s.bars[b]?.voices ?? []) for (const x of v.beats) if (!x.isRest && x.notes.length && !x.notes.every((n) => n.isTieDestination)) { const t = sc.masterBars[b].start + x.playbackStart, g = by.get(t) ?? { bar: b, beats: [] }; g.beats.push(x); by.set(t, g); }
  const l = [...by].sort((a, b) => a[0] - b[0]).map(([tick, g]) => ({ tick, ...g, notes: g.beats.flatMap((x) => x.notes) })); if (!l.length) return [];
  let licks: Lick[]; if (st.isStringed && isFret(kind as Kind) && st.tuning.length) { const n = st.tuning.length, low = st.tuning.slice().reverse(), fr = fingerFrets(l.map((g) => g.notes.filter((x) => x.string > 0 && x.fret >= 0).map((x) => ({ string: x.string, fret: x.fret, ...(x.leftHandFinger >= 1 && x.fret > 0 ? { want: x.leftHandFinger as number } : {}) })))); licks = fr.map((f) => ({ frets: f, midis: f.map((x) => low[x.string - 1] + x.fret), text: sayFrets(f, n) })); }
  else if (kind === "kit" || kind === "handperc" || String(kind).startsWith("solo:")) licks = l.map((g) => { const d = [...new Set(g.notes.map((x) => tr.percussionArticulations[x.percussionArticulation]?.outputMidiNumber ?? x.percussionArticulation))]; return { drums: d, midis: d, text: "" }; });
  else { const all = l.map((g) => [...new Set(g.notes.map((x) => x.realValue))]), k = kind as Kind, sh = k in INSTS ? octaveFor(all.flat(), INSTS[k as InstId].lo, INSTS[k as InstId].hi) : 0; licks = arrange(k, all.map((e) => e.map((m) => m + sh))); }
  return l.map((g, i) => ({ tick: g.tick, bar: g.bar, lick: licks[i], beat: g.beats[0] }));
}
/** Dónde queda una nota suelta en ese instrumento, lo más cerca de otra. */
export function spotOf(kind: AnyKind, midi: number, near: Lick, tuning?: number[]): { string: number; fret: number } | null {
  if (!isFret(kind as Kind)) return null; const T = (tuning ?? tuningFor(kind)!).slice().reverse(), at0 = near.frets?.[0]; let best: { string: number; fret: number; c: number } | null = null; T.forEach((o, i) => { const f = midi - o; if (f < 0 || f > 22) return; const c = at0 ? Math.abs(f - at0.fret) + Math.abs(i + 1 - at0.string) * 0.8 : f; if (!best || c < best.c) best = { string: i + 1, fret: f, c }; }); return best;
}
/** Notas de la postura que tienen un problema, para señalarlas. */
export function badSpots(l: Lick, ps: Problem[]): { string: number; fret: number }[] {
  const F = l.frets ?? [], out = F.filter((x) => (x.out && ps.some((p) => p.kind === "sindedo")) || ps.some((p) => p.finger !== undefined && (x.finger === p.finger || x.finger === p.other))); return (out.length ? out : ps.length ? F.filter((x) => x.fret > 0) : []).map(({ string, fret }) => ({ string, fret }));
}
export const wantText = (want: number, got: number) => `ibas a ${nameOf(want)} y tocaste ${nameOf(got)}`;
