// Nombrar un acorde por sus notas y explicarlo: qué es cada nota, cuál se puede omitir y qué escala le queda.
import { CHORDS, chordFromSuffix, type ChordType } from "./chords";

/** Nota del acorde: función y texto. */
export interface Tone { pc: number; deg: string; what: string; omit: boolean }
export interface Named { root: number; type: ChordType; bass: number | null; /** sin raíz: «C7/E» → suffix «7» */ score: number }
const EXTRA = ["maj7(#11)", "maj13", "maj9(#11)", "m13", "m7(11)", "9sus4", "13sus4", "7(b9,b13)", "7(#9,b13)", "7(b9,#11)", "7(#11)", "9(#11)", "13(#11)", "13(b9)", "7alt", "7(b13)", "9(#5)", "m9(maj7)", "maj7(#5)", "maj7sus2", "m(b6)", "sus2sus4", "dim(maj7)", "add11", "m(add11)", "6(#11)"];
let all: ChordType[] | null = null;
const types = () => all ??= [...CHORDS, ...EXTRA.map((x) => chordFromSuffix(x)).filter((x): x is ChordType => !!x)];
const mod = (x: number) => ((x % 12) + 12) % 12;

/**
 * Hasta `max` nombres para un grupo de notas MIDI, del más natural al más rebuscado. Cuenta el bajo, lo que
 * falta (la quinta casi no importa; la tercera sí) y prefiere nombres cortos. `key`: fundamentales del tono.
 */
export function nameChord(midis: number[], max = 2, key?: Set<number>): Named[] {
  const ms = [...new Set(midis)].sort((a, b) => a - b), pcs = new Set(ms.map(mod)), bass = mod(ms[0] ?? 0);
  if (pcs.size < 2) return [];
  const out: Named[] = [];
  for (const root of pcs) for (const t of types()) {
    const iv = new Set(t.iv.map(mod)), have = [...pcs].map((p) => mod(p - root));
    if (have.some((x) => !iv.has(x))) continue; // una nota ajena: ese nombre miente
    const miss = [...iv].filter((x) => !have.includes(x));
    if (miss.some((x) => x !== 7 && !(t.opt ?? []).includes(x))) continue;
    if (pcs.size === 2 && t.k !== "5") continue;
    let s = 10 - miss.length * 1.6 - t.k.length * 0.28 - t.iv.length * 0.25;
    if (bass !== root) s -= iv.has(mod(bass - root)) ? 2.4 : 5;
    if (key?.has(root)) s += 0.6;
    if (/dim|aug|♭5|♯5|#5|alt/.test(t.k)) s -= 0.6;
    out.push({ root, type: t, bass: bass === root ? null : bass, score: s });
  }
  out.sort((a, b) => b.score - a.score);
  const seen = new Set<string>(), res: Named[] = [];
  for (const x of out) { const k = `${x.root}:${[...new Set(x.type.iv)].sort().join()}`; if (seen.has(k)) continue; seen.add(k); res.push(x); if (res.length >= max) break; }
  return res.filter((x) => x.score > res[0].score - 4);
}

const WHAT: Record<number, [string, string]> = {
  0: ["1", "fundamental"], 1: ["♭9", "novena menor: tensión fuerte"], 2: ["9", "novena: color suave"], 3: ["♭3", "tercera menor: lo hace menor"], 4: ["3", "tercera mayor: lo hace mayor"],
  5: ["11", "oncena: suspende"], 6: ["♯11", "oncena aumentada: brillo lidio"], 7: ["5", "quinta: da cuerpo"], 8: ["♭13", "trecena menor: oscurece"], 9: ["13", "trecena: abre"], 10: ["♭7", "séptima menor: pide moverse"], 11: ["7", "séptima mayor: suave y estable"],
};
export function explain(root: number, t: ChordType): { tones: Tone[]; scale: { name: string; pcs: number[] }; use: string } {
  const iv = [...new Set(t.iv.map(mod))], has = (x: number) => iv.includes(x);
  const third = has(4), min = has(3) && !third, dom = third && has(10);
  const tones = iv.map((x): Tone => {
    let [deg, what] = WHAT[x];
    if (x === 3 && third) { deg = "♯9"; what = "novena aumentada: choque de blues"; }
    if (x === 6 && !has(7)) { deg = "♭5"; what = "quinta disminuida: inestable"; }
    if (x === 8 && !has(7)) { deg = "♯5"; what = "quinta aumentada: empuja hacia arriba"; }
    if (x === 9 && !has(10) && !has(11)) { deg = has(3) && has(6) && !has(7) ? "𝄫7" : "6"; what = deg === "6" ? "sexta: dulce" : "séptima disminuida: simétrica"; }
    if (x === 5 && !third && !min) { deg = "4"; what = "cuarta en lugar de la tercera: suspende"; }
    if (x === 2 && !third && !min) { deg = "2"; what = "segunda en lugar de la tercera: abierto"; }
    return { pc: mod(root + x), deg, what, omit: (x === 7 && iv.length > 3) || (t.opt ?? []).map(mod).includes(x) };
  });
  const S = (name: string, xs: number[]) => ({ name, pcs: xs.map((x) => mod(root + x)) });
  const alt = [1, 3, 6, 8].filter((x) => has(x) && !(x === 3 && min)).length;
  const scale = min && has(6) && !has(7) ? (has(9) && !has(10) ? S("disminuida (tono–semitono)", [0, 2, 3, 5, 6, 8, 9, 11]) : S("locria", [0, 1, 3, 5, 6, 8, 10]))
    : min ? (has(11) ? S("menor melódica", [0, 2, 3, 5, 7, 9, 11]) : has(8) ? S("menor natural (eolia)", [0, 2, 3, 5, 7, 8, 10]) : S("dórica", [0, 2, 3, 5, 7, 9, 10]))
    : dom ? (has(9) && has(1) ? S("disminuida (semitono–tono)", [0, 1, 3, 4, 6, 7, 9, 10]) : alt >= 2 && !has(9) && !(has(1) && has(8) && has(7)) ? S("alterada", [0, 1, 3, 4, 6, 8, 10]) : has(1) || has(8) ? S("mixolidia ♭9 ♭13 (frigia dominante)", [0, 1, 4, 5, 7, 8, 10]) : has(6) ? S("lidia dominante", [0, 2, 4, 6, 7, 9, 10]) : has(3) ? S("blues mayor", [0, 2, 3, 4, 7, 9, 10]) : S("mixolidia", [0, 2, 4, 5, 7, 9, 10]))
    : has(8) && !has(7) ? S("de tonos enteros", [0, 2, 4, 6, 8, 10])
    : has(6) ? S("lidia", [0, 2, 4, 6, 7, 9, 11]) : has(10) ? S("mixolidia", [0, 2, 4, 5, 7, 9, 10]) : S("mayor (jónica)", [0, 2, 4, 5, 7, 9, 11]);
  const use = dom || (has(10) && has(5) && !min) ? "Tira hacia el acorde que está una cuarta arriba." : min && has(6) && !has(7) ? "De paso: suele llevar a un dominante o subir medio tono." : min ? "Reposo menor, o preparación de un dominante." : has(5) && !third ? "Suspendido: pide resolver a su versión con tercera." : "Estable: sirve de llegada o de punto de partida.";
  return { tones, scale, use };
}
