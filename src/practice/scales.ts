// Mapa de escalas para improvisar (función 7 del plan 2): qué escala funciona sobre cada acorde. Teoría de
// acorde-escala: si el acorde pertenece a la tonalidad, el modo de esa tonalidad que empieza en su raíz; si no,
// la escala natural del tipo de acorde. Siempre se ofrece también la pentatónica (la más segura para empezar).
import { parseChord, keyOf } from "../modules/escenario/chart";

export interface ScaleDef { name: string; iv: number[] }
export const SCALES: Record<string, ScaleDef> = {
  ionian: { name: "jónica (mayor)", iv: [0, 2, 4, 5, 7, 9, 11] },
  dorian: { name: "dórica", iv: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: "frigia", iv: [0, 1, 3, 5, 7, 8, 10] },
  lydian: { name: "lidia", iv: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: "mixolidia", iv: [0, 2, 4, 5, 7, 9, 10] },
  aeolian: { name: "eólica (menor natural)", iv: [0, 2, 3, 5, 7, 8, 10] },
  locrian: { name: "locria", iv: [0, 1, 3, 5, 6, 8, 10] },
  harmMinor5: { name: "frigia dominante", iv: [0, 1, 4, 5, 7, 8, 10] },
  dimWH: { name: "disminuida (tono-semitono)", iv: [0, 2, 3, 5, 6, 8, 9, 11] },
  whole: { name: "de tonos enteros", iv: [0, 2, 4, 6, 8, 10] },
  majPenta: { name: "pentatónica mayor", iv: [0, 2, 4, 7, 9] },
  minPenta: { name: "pentatónica menor", iv: [0, 3, 5, 7, 10] },
  blues: { name: "blues", iv: [0, 3, 5, 6, 7, 10] },
};
const MODES = ["ionian", "dorian", "phrygian", "lydian", "mixolydian", "aeolian", "locrian"];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

export interface ChordScale { root: number; main: string; penta: string; pcs: number[]; pentaPcs: number[]; chordPcs: number[]; why: string }

/** Escala para `chord` dentro de la tonalidad `key` («Sol», «Em», «La menor»…; vacía si no se sabe). */
export function chordScale(chord: string, key = ""): ChordScale | null {
  const c = parseChord(chord);
  if (!c) return null;
  const iv = c.type.iv.map((x) => x % 12);
  const chordPcs = iv.map((x) => (c.root + x) % 12);
  const has = (x: number) => iv.includes(x);
  const minor3 = has(3) && !has(4), dim5 = has(6) && !has(7), dom = has(4) && has(10), maj7 = has(11) && has(4);
  const k = keyOf(key);
  let main = "", why = "";
  if (k) {
    const tonic = k.minor ? (k.pc + 3) % 12 : k.pc; // relativa mayor
    const scalePcs = MAJOR.map((x) => (tonic + x) % 12);
    if (chordPcs.every((p) => scalePcs.includes(p))) {
      const deg = MAJOR.indexOf((c.root - tonic + 12) % 12);
      if (deg >= 0) { main = MODES[deg]; why = "el acorde es de la tonalidad"; }
    } else if (k.minor && dom && (c.root - k.pc + 12) % 12 === 7) { main = "harmMinor5"; why = "dominante del tono menor"; }
  }
  if (!main) {
    if (dim5 && has(9)) main = "dimWH";
    else if (dim5) main = "locrian";
    else if (has(8) && has(4)) main = "whole";
    else if (dom) main = "mixolydian";
    else if (maj7) main = "ionian";
    else if (minor3) main = "dorian";
    else main = "ionian";
    why = why || "por el tipo de acorde";
  }
  const penta = minor3 || dim5 ? (dom ? "blues" : "minPenta") : dom ? "majPenta" : "majPenta";
  const pcs = SCALES[main].iv.map((x) => (c.root + x) % 12);
  const pentaPcs = SCALES[penta].iv.map((x) => (c.root + x) % 12);
  return { root: c.root, main, penta, pcs, pentaPcs, chordPcs, why };
}

/** Puntos para el diapasón: cuerda (0 = la más grave en `tuning`), traste y si es raíz o nota del acorde. */
export function fretMap(cs: ChordScale, tuning: number[], frets: number, which: "main" | "penta" = "penta"): { s: number; f: number; root: boolean; chord: boolean }[] {
  const set = which === "main" ? cs.pcs : cs.pentaPcs, out: { s: number; f: number; root: boolean; chord: boolean }[] = [];
  tuning.forEach((open, s) => {
    for (let f = 0; f <= frets; f++) {
      const pc = (open + f) % 12;
      if (set.includes(pc)) out.push({ s, f, root: pc === cs.root, chord: cs.chordPcs.includes(pc) });
    }
  });
  return out;
}

const TEMPL: [string, number[]][] = [["", [0, 4, 7]], ["m", [0, 3, 7]], ["7", [0, 4, 7, 10]], ["m7", [0, 3, 7, 10]], ["maj7", [0, 4, 7, 11]], ["dim", [0, 3, 6]], ["m7b5", [0, 3, 6, 10]], ["sus4", [0, 5, 7]], ["sus2", [0, 2, 7]], ["aug", [0, 4, 8]], ["5", [0, 7]]];
const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
/** Nombre del acorde que forman unas notas (clases 0–11); `bass` desempata. null si no se parece a ninguno. */
export function guessChord(pcs: number[], bass?: number): string | null {
  const set = new Set(pcs.map((p) => ((p % 12) + 12) % 12));
  if (set.size < 2) return null;
  let best: { name: string; score: number } | null = null;
  for (let r = 0; r < 12; r++) for (const [suf, iv] of TEMPL) {
    const want = iv.map((x) => (r + x) % 12);
    const hit = want.filter((p) => set.has(p)).length, extra = [...set].filter((p) => !want.includes(p)).length;
    if (!set.has(r) || hit < Math.min(2, want.length)) continue;
    const score = hit * 2 - (want.length - hit) * 1.5 - extra + (bass === r ? 0.8 : 0) - (suf === "5" ? 0.5 : 0);
    if (!best || score > best.score) best = { name: EN[r] + suf, score };
  }
  return best && best.score > 2 ? best.name : null;
}
