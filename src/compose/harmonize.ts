// Acordes para una melodía, con reglas (sin IA): por compás, el acorde de la tonalidad que más cubre las
// notas largas y las de tiempo fuerte, con preferencia por movimientos comunes (I–IV–V–vi) y cerrando en I.
// Lo usa el Cuaderno (idea → hoja del Escenario) y lo usará el Taller armónico.
import type { QNote } from "./hum";

export interface Harm { name: string; root: number; pcs: number[]; fn: "T" | "S" | "D" }
const EN = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const SHARP_KEYS = new Set([7, 2, 9, 4, 11, 6]);
export function chordName(root: number, q: "" | "m" | "dim" | "7", key: { pc: number; minor: boolean }): string {
  const maj = key.minor ? (key.pc + 3) % 12 : key.pc;
  const names = SHARP_KEYS.has(maj) ? ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] : EN;
  return names[((root % 12) + 12) % 12] + q;
}
/** Acordes de la tonalidad: grados con su función. En menor, el V es mayor (armónica). */
export function diatonic(key: { pc: number; minor: boolean }): Harm[] {
  const k = key.pc;
  const defs: [number, "" | "m" | "dim" | "7", Harm["fn"]][] = key.minor
    ? [[0, "m", "T"], [5, "m", "S"], [7, "", "D"], [8, "", "S"], [3, "", "T"], [10, "", "D"], [2, "dim", "S"]]
    : [[0, "", "T"], [5, "", "S"], [7, "", "D"], [9, "m", "T"], [2, "m", "S"], [4, "m", "T"], [11, "dim", "D"]];
  return defs.map(([iv, q, fn]) => {
    const root = (k + iv) % 12, third = q === "m" || q === "dim" ? 3 : 4, fifth = q === "dim" ? 6 : 7;
    return { name: chordName(root, q, key), root, pcs: [root, (root + third) % 12, (root + fifth) % 12], fn };
  });
}
/** Peso de cada clase de nota en un tramo [a, b) de negras: duración, más si cae en tiempo fuerte. */
function weights(notes: QNote[], a: number, b: number, beatQ = 1): number[] {
  const w = new Array(12).fill(0);
  for (const n of notes) {
    const s = Math.max(a, n.start), e = Math.min(b, n.start + n.len);
    if (e <= s) continue;
    const strong = Math.abs((n.start - a) % (2 * beatQ)) < 1e-6 && n.start >= a ? 1.5 : 1;
    w[((n.midi % 12) + 12) % 12] += (e - s) * strong;
  }
  return w;
}
const FLOW: Record<string, number> = { "T>S": 0.3, "S>D": 0.4, "D>T": 0.5, "T>D": 0.2, "S>T": 0.15, "D>S": -0.2, "T>T": 0, "S>S": 0, "D>D": 0 };
/**
 * Un acorde por compás (o por media nota si `perBar` = 2). Programación dinámica: cobertura de la melodía +
 * gusto por el flujo T→S→D→T; primer y último acorde en tónica si la melodía lo permite.
 */
export function harmonize(notes: QNote[], key: { pc: number; minor: boolean }, barQ: number[], perBar = 1, palette?: Harm[]): Harm[] {
  const chords = palette ?? diatonic(key).slice(0, 6);
  const spans: [number, number][] = [];
  let pos = 0;
  const total = notes.reduce((m, n) => Math.max(m, n.start + n.len), 0);
  for (let i = 0; pos < total - 1e-6; i++) {
    const L = barQ[Math.min(i, barQ.length - 1)];
    for (let k = 0; k < perBar; k++) spans.push([pos + (L * k) / perBar, pos + (L * (k + 1)) / perBar]);
    pos += L;
  }
  if (!spans.length) return [];
  const fit = spans.map(([a, b]) => {
    const w = weights(notes, a, b), tot = w.reduce((s, x) => s + x, 0) || 1;
    return chords.map((c) => {
      const inC = c.pcs.reduce((s, p) => s + w[p], 0);
      const clash = w.reduce((s, x, p) => s + (c.pcs.includes(p) ? 0 : x), 0);
      return (inC - clash * 0.7) / tot + (c.fn === "T" && c.root === key.pc ? 0.08 : 0);
    });
  });
  const n = spans.length, best: number[][] = [], from: number[][] = [];
  for (let i = 0; i < n; i++) {
    best.push([]); from.push([]);
    chords.forEach((c, j) => {
      let v = fit[i][j], arg = -1;
      if (i === 0) v += c.root === key.pc ? 0.3 : 0;
      else {
        let m = -Infinity;
        chords.forEach((p, k) => { const s = best[i - 1][k] + (FLOW[`${p.fn}>${c.fn}`] ?? 0) - (k === j ? 0.15 : 0); if (s > m) { m = s; arg = k; } });
        v += m;
      }
      if (i === n - 1 && c.root === key.pc) v += 0.4;
      best[i][j] = v; from[i][j] = arg;
    });
  }
  let j = best[n - 1].indexOf(Math.max(...best[n - 1]));
  const out: Harm[] = [];
  for (let i = n - 1; i >= 0; i--) { out.unshift(chords[j]); j = from[i][j]; }
  return out;
}

/** Hoja del Escenario (formato de texto) con los acordes, cuatro compases por renglón. */
export function chartText(o: { title: string; key: { pc: number; minor: boolean }; bpm: number; ts: string; chords: Harm[]; perBar?: number; section?: string }): string {
  const per = o.perBar ?? 1, bars: string[] = [];
  for (let i = 0; i < o.chords.length; i += per) bars.push(o.chords.slice(i, i + per).map((c) => c.name).join(" "));
  const keyName = chordName(o.key.pc, o.key.minor ? "m" : "", o.key);
  const lines: string[] = [];
  for (let i = 0; i < bars.length; i += 4) lines.push(`| ${bars.slice(i, i + 4).join(" | ")} |`);
  return [`Título: ${o.title}`, `Tono: ${keyName}`, `Tempo: ${o.bpm}`, `Compás: ${o.ts}`, "", `[${o.section ?? "Idea"}] ${lines.join("\n")}`].join("\n");
}
