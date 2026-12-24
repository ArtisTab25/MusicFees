// Acordeón de botones diatónico de tres hileras (norteño, conjunto): cada botón da una nota al cerrar y otra al abrir.
// Disposición estándar de 31 botones en Fa (F–B♭–E♭); Sol, Mi y La son la misma, recorrida. Alturas en MIDI.
export interface Btn { row: number; col: number }
/** Hilera 1 = la de afuera (la más grave). */
export const PUSH = [[59, 53, 57, 60, 65, 69, 72, 77, 81, 84], [64, 53, 58, 62, 65, 70, 74, 77, 82, 86, 89], [61, 58, 63, 67, 70, 75, 79, 82, 87, 91]];
export const PULL = [[61, 55, 58, 62, 64, 67, 70, 74, 76, 79], [66, 57, 60, 63, 67, 69, 72, 75, 79, 81, 84], [71, 62, 65, 68, 72, 74, 77, 80, 84, 86]];
export const TONES: [number, string][] = [[0, "Fa"], [2, "Sol"], [-1, "Mi"], [4, "La"]];
export interface Press { /** cerrando (true) o abriendo */ push: boolean; btns: Btn[]; missing: number }
const at = (p: number, push: boolean, shift: number): Btn[] => (push ? PUSH : PULL).flatMap((r, i) => r.flatMap((m, j) => (m + shift === p ? [{ row: i + 1, col: j + 1 }] : [])));
/** Botones para cada golpe: pocos cambios de fuelle y la mano lo más quieta posible. */
export function squeeze(events: number[][], shift: number): Press[] {
  interface St { cost: number; pos: number; prev: number; p: Press }
  const T: [St, St][] = [];
  events.forEach((ev, i) => {
    const row = [true, false].map((push) => {
      let best: St = { cost: Infinity, pos: 5, prev: 0, p: { push, btns: [], missing: 0 } };
      for (const q of i ? [0, 1] : [0]) {
        const pr = i ? T[i - 1][q] : { cost: 0, pos: 5 }; let cost = pr.cost + (i && T[i - 1][q].p.push !== push ? 0.7 : 0), pos = pr.pos, missing = 0; const btns: Btn[] = [];
        for (const m of ev) { const l = at(m, push, shift).filter((b) => !btns.some((x) => x.row === b.row && x.col === b.col)); if (!l.length) { missing++; cost += 4; continue; } const d = (b: Btn) => Math.max(0, Math.abs(b.col - pos) - 1.5) * 0.35 + (b.row === 2 ? 0 : 0.12) + (b.col === 1 ? 0.3 : 0), b = l.reduce((a, c) => (d(c) < d(a) ? c : a)); cost += d(b); btns.push(b); }
        if (btns.length) pos = btns.reduce((s, b) => s + b.col, 0) / btns.length; if (cost < best.cost) best = { cost, pos, prev: q, p: { push, btns, missing } };
      }
      return best;
    }) as [St, St];
    T.push(row);
  });
  const out: Press[] = []; let q = T.length && T[T.length - 1][1].cost < T[T.length - 1][0].cost ? 1 : 0;
  for (let i = T.length - 1; i >= 0; i--) { out.unshift(T[i][q].p); q = T[i][q].prev; } return out;
}
/** El tono de acordeón con el que salen más notas de la pista. */
export function bestTone(events: number[][]): number { let b = 0, c = Infinity; for (const [s] of TONES) { const l = squeeze(events, s), k = l.reduce((x, p, i) => x + p.missing * 5 + (i && p.push !== l[i - 1].push ? 0.4 : 0), 0); if (c - k > 0.01) { c = k; b = s; } } return b; }
export const toneOf = (s: number) => TONES.find((t) => t[0] === s)?.[1] ?? "Fa";
const ROW = ["", "de afuera", "de en medio", "de adentro"];
export const sayPress = (p: Press) => (p.btns.length ? `${p.push ? "cerrando" : "abriendo"}, ${p.btns.map((b) => `botón ${b.col} de la hilera ${ROW[b.row]}`).join(" + ")}${p.missing ? " (falta una nota en ese sentido del fuelle)" : ""}` : "no está en este acordeón");
