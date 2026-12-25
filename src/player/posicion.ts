// Dónde va la canción en la partitura: con repeticiones, el reloj del reproductor no es la posición escrita.
import type * as at from "@coderline/alphatab";
export interface Pos { /** ticks de la partitura */ tick: number; bar: number; /** 0–1 dentro del compás */ r: number }
export function scorePos(api: at.AlphaTabApi, score: at.model.Score): Pos {
  let t = 0; try { t = api.tickPosition; } catch { /* sin reproductor */ } const l = api.tickCache?.masterBars ?? [], m = l.find((x) => t >= x.start && t < x.end) ?? l[l.length - 1];
  if (m && m.masterBar.score === score) { const d = Math.max(1, m.end - m.start), r = Math.max(0, Math.min(1, (t - m.start) / d)); return { tick: m.masterBar.start + r * d, bar: m.masterBar.index, r }; }
  const mb = [...score.masterBars].reverse().find((x) => x.start <= t) ?? score.masterBars[0]; return { tick: t, bar: mb?.index ?? 0, r: mb ? Math.min(1, (t - mb.start) / Math.max(1, mb.calculateDuration())) : 0 };
}
