// Medidas de cada mástil: las usan el dibujo, la mano y las pruebas, para que todos hablen de lo mismo.
import type { BowedId } from "./digitacion";
import type { LuthId } from "./cuerdas3d";

/** Largo real de la cuerda al aire (metros). */
const SCALE: Record<"acoustic" | "electric" | "single" | "twin" | "bass" | LuthId | BowedId, number> = {
  acoustic: 0.648, electric: 0.648, single: 0.628, twin: 0.628, bass: 0.864, classical: 0.65, requinto: 0.56, bajosexto: 0.65, vihuela: 0.55, guitarron: 0.7, jarana: 0.52, tres: 0.56, cuatro: 0.56, cuatropr: 0.52, charango: 0.37, ukulele: 0.38, mandolin: 0.35, banjo: 0.67,
  violin: 0.328, viola: 0.38, cello: 0.69, contrabass: 1.05,
};
/** Unidades del dibujo por metro para la mano. El mástil se dibuja un poco más ancho que el real para que se lean las
 *  cuerdas; la mano va entre las dos medidas. En los instrumentos muy cortos se topa: si no, taparía todo. */
export const handUnit = (kind: keyof typeof SCALE, L: number) => Math.min(26, (L / SCALE[kind]) * 1.05);
/** Diapasón de los instrumentos de arco (el largo lo comparte el dibujo). */
export const BOW_L = 10;
export function bowNeck(id: BowedId): Neck { const big = id === "cello" || id === "contrabass", L = BOW_L, w0 = big ? 0.72 : 0.86, w1 = big ? 1.45 : 1.55; return { L, w0, w1, end: L * 0.83, widthAt: (x) => w0 + (w1 - w0) * (Math.max(0, x) / L) }; }
/** Sin trastes: el dedo cae justo en la nota. */
export const bowPoint = (L: number, f: number) => (f <= 0 ? -0.18 : L * (1 - 2 ** (-f / 12)));
/** Teclado: ancho de una blanca y centro de cada tecla. */
export const KEY_W = 0.24;
export const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
export function keyAt(m: number) { let k = 0; for (let x = 21; x < m; x++) if (!isBlack(x)) k++; return isBlack(m) ? k * KEY_W - KEY_W / 2 : k * KEY_W; }
export interface Neck { L: number; w0: number; w1: number; end: number; widthAt: (x: number) => number }
/** Largo L y anchos del diapasón con trastes. */
export function neckOf(n: number, frets: number, bass: boolean): Neck {
  const L = bass ? 15 : 12, w0 = 0.185 * n + (bass ? 0.2 : 0.1), w1 = w0 * 1.28, end = L * (1 - 2 ** (-frets / 12)) + 0.4;
  return { L, w0, w1, end, widthAt: (x) => w0 + (w1 - w0) * (x / end) };
}
/** Dónde se pisa el traste f (detrás del metal). */
export const fretPoint = (L: number, f: number) => { const fx = (k: number) => L * (1 - 2 ** (-k / 12)); return f <= 0 ? -0.18 : fx(f) - (fx(f) - fx(f - 1)) * 0.38; };
/** Posición transversal de la cuerda s (0 = la más grave) a la distancia x; `player` = vista de quien toca. */
export const stringZ = (n: number, s: number, width: number, player = false) => { const k = s / (n - 1) - 0.5; return (player ? k : -k) * width * 0.86; };
