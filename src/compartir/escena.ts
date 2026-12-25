// Escena de la banda: dónde va cada instrumento en el escenario y cuándo está tocando. Sin pantalla.
import type { MOpts } from "../modules/aprende/muestra"; import type { MyHand } from "../modules/aprende/tecnica"; import type { Occ } from "../sonido/cambios";
export const mOpts = (P: Record<string, unknown>): MOpts => { const m = (P["learn:mano"] ?? {}) as MyHand; return { inst: P["learn:inst"] as Record<string, string> | undefined, lefty: P["learn:lefty"] === true, reach: m.traste, piano: m.piano || undefined }; };
export interface Place { x: number; y: number; /** tamaño */ k: number }
/** Lugar de cada quien (0–1). Sale de la mezcla: el paneo dice el lado y el volumen qué tan adelante; la batería va atrás. Nadie tapa a nadie. */
export function places(l: { pan: number; vol: number; drums: boolean }[]): Place[] {
  const n = l.length; if (!n) return []; const back = l.map((x, i) => ({ i, d: (x.drums ? 2 : 0) + (16 - x.vol) / 16 })).sort((a, b) => b.d - a.d || a.i - b.i), rows = n <= 3 ? 1 : n <= 7 ? 2 : 3, per = Math.ceil(n / rows), out: Place[] = new Array(n);
  for (let r = 0; r < rows; r++) { const row = back.slice(r * per, (r + 1) * per).sort((a, b) => l[a.i].pan - l[b.i].pan || a.i - b.i), y = rows === 1 ? 0.62 : 0.34 + (r / (rows - 1)) * 0.42, k = 0.8 + (rows === 1 ? 0.25 : (r / (rows - 1)) * 0.3); row.forEach((q, j) => { const even = (j + 0.5) / row.length; out[q.i] = { x: 0.06 + 0.88 * even, y, k }; }); } return out;
}
/** Ratos en que una pista suena, juntando notas seguidas (ticks de la partitura). */
export function spansOf(steps: { t: number; e: number }[], gap = 60): [number, number][] { const o: [number, number][] = []; for (const s of steps) { const l = o[o.length - 1]; if (l && s.t <= l[1] + gap) l[1] = Math.max(l[1], s.e); else o.push([s.t, s.e]); } return o; }
export const inside = (l: [number, number][], t: number) => { let a = 0, b = l.length - 1; while (a <= b) { const m = (a + b) >> 1; if (t < l[m][0]) b = m - 1; else if (t >= l[m][1]) a = m + 1; else return true; } return false; };
/** Segundos → lugar escrito, con repeticiones. */
export function posAt(occ: Occ[], sec: number): { k: number; bar: number; r: number } { let a = 0, b = occ.length - 1, k = 0; while (a <= b) { const m = (a + b) >> 1; if (occ[m].t0 <= sec) { k = m; a = m + 1; } else b = m - 1; } const o = occ[k]; return { k, bar: o.bar, r: Math.max(0, Math.min(1, (sec - o.t0) / Math.max(0.01, o.t1 - o.t0))) }; }
