// Progresión en bloques: cada acorde es una pieza que dura tiempos o compases. Se acomodan, se oyen y se escriben.
import { barChordOps, writtenChords } from "../modules/escenario/live";
import { applyOp, finishScore, fromJson, kindOf, toJson, type Op } from "../score/model";
import { rebuild } from "../compose/hum";
import { keysVoicing } from "../score/chords";
import { parseChord } from "../modules/escenario/chart";
import type { Score } from "../arreglo/base";

export interface Block { name: string; /** en negras */ q: number }
export const barQ = (sc: Score, b: number) => { const m = sc.masterBars[Math.min(b, sc.masterBars.length - 1)]; return (m.timeSignatureNumerator * 4) / m.timeSignatureDenominator; };
export const moveBlock = (l: Block[], from: number, to: number) => { const o = l.slice(); const [x] = o.splice(from, 1); o.splice(to, 0, x); return o; };
/** Las duraciones que se ofrecen para un compás de `L` negras. */
export const lengths = (L: number): [number, string][] => [[L / 2, "½ compás"], [L, "1 compás"], [L * 2, "2 compases"], [L * 4, "4 compases"]];
export const lenText = (q: number, L: number) => { const n = q / L; return n === 0.5 ? "½" : Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace(".", ","); };
/** Dónde cae cada bloque desde el compás `at`. Si uno cruza la barra, su nombre se repite al empezar cada compás. */
export function layout(sc: Score, l: Block[], at: number): { b: number; list: { q: number; name: string }[] }[] {
  const out: { b: number; list: { q: number; name: string }[] }[] = []; let b = at, q = 0; const put = (name: string) => { let x = out[out.length - 1]; if (!x || x.b !== b) out.push((x = { b, list: [] })); if (x.list[x.list.length - 1]?.name !== name) x.list.push({ q, name }); };
  for (const x of l) { let left = x.q; while (left > 1e-6) { put(x.name); const room = barQ(sc, b) - q, n = Math.min(room, left); left -= n; q += n; if (q >= barQ(sc, b) - 1e-6) { b++; q = 0; } } } return out;
}
/** Todo en un solo paso de deshacer: primero los compases que falten y luego los nombres (y, si se pide, una pista que los toca). */
export function blockOps(sc: Score, l: Block[], at: number, piano = false): { ops: Op[]; a: number; z: number } {
  const p = layout(sc, l, at), z = p.length ? p[p.length - 1].b : at, ops: Op[] = []; for (let i = sc.masterBars.length; i <= z; i++) ops.push({ k: "barIns", at: i });
  let s = sc; if (ops.length) { s = fromJson(toJson(sc)); for (const o of ops) s = applyOp(s, o); finishScore(s); }
  if (!piano) return { a: at, z, ops: [...ops, ...p.flatMap((x) => barChordOps(s, x.b, x.list))] };
  const t = s.tracks.length; ops.push({ k: "trackAdd", preset: "piano", name: "Acordes" });
  for (const { b, list } of p) {
    const L = Math.round(barQ(s, b) * 960), evs = list.map((x, i) => { const c = parseChord(x.name); return { s: Math.round(x.q * 960), e: Math.round((list[i + 1]?.q ?? barQ(s, b)) * 960), notes: c ? keysVoicing(c.root, c.type, 4, 3).map((m) => ({ pitch: m, fx: [] as never[] })) : [] }; }), beats = rebuild(evs, [L], 240)[0]; let q = 0;
    for (const x of beats) { const n = list.find((y) => Math.abs(y.q * 960 - q) < 5); if (n) x.text = n.name; q += (3840 / x.dur) * (x.dots === 1 ? 1.5 : x.dots === 2 ? 1.75 : 1); }
    ops.push({ k: "setVoice", t, b, v: 0, beats });
  }
  return { ops, a: at, z };
}
/** Los acordes escritos entre dos compases, como bloques. */
export function readBlocks(sc: Score, a: number, z: number): Block[] {
  const w = writtenChords(sc), out: Block[] = []; for (let b = a; b <= Math.min(z, sc.masterBars.length - 1); b++) { const L = barQ(sc, b), l = (w.get(b) ?? []).slice().sort((x, y) => x.q - y.q); if (!l.length) { if (out.length) out[out.length - 1].q += L; continue; } if (l[0].q > 0.01 && out.length) out[out.length - 1].q += l[0].q; l.forEach((x, i) => { const q = (l[i + 1]?.q ?? L) - (i ? x.q : out.length ? x.q : 0), p = out[out.length - 1]; if (p?.name === x.name && !i) p.q += q; else out.push({ name: x.name, q }); }); } return out;
}
export const chordsInWay = (sc: Score, a: number, z: number) => { const w = writtenChords(sc); let n = 0; for (let b = a; b <= z; b++) if (w.get(b)?.length) n++; return n; };
export const hasPitched = (sc: Score) => sc.tracks.some((t) => kindOf(t) !== "drums");
