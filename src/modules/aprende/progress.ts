// Progreso por compás en el modo espera: cuántas veces se tocó, cuántas salió limpio (cada golpe al primer
// intento) y la mayor velocidad a la que salió limpio. Se guarda por canción y pista en este dispositivo.

export interface BarStat { plays: number; clean: number; best: number }
export type Stats = Record<number, BarStat>;

const key = (song: string, track: number) => `mf:learn:${song}:${track}`;
export function loadStats(song: string, track: number): Stats {
  try { return JSON.parse(localStorage.getItem(key(song, track)) || "{}"); } catch { return {}; }
}
export function saveStats(song: string, track: number, s: Stats) {
  try { localStorage.setItem(key(song, track), JSON.stringify(s)); } catch { /* lleno */ }
}
/** Anota un compás terminado: `clean` si todos sus golpes salieron al primer intento; `speed` en %. */
export function recordBar(s: Stats, bar: number, clean: boolean, speed: number): Stats {
  const b = s[bar] ?? { plays: 0, clean: 0, best: 0 };
  return { ...s, [bar]: { plays: b.plays + 1, clean: b.clean + (clean ? 1 : 0), best: clean ? Math.max(b.best, speed) : b.best } };
}
/** Resumen: compases dominados (limpios a 100 % o más) y los que más cuestan, de peor a mejor. */
export function summarize(s: Stats, bars: number[]): { mastered: number; total: number; weak: number[] } {
  const mastered = bars.filter((b) => (s[b]?.best ?? 0) >= 100).length;
  const weak = bars.filter((b) => s[b] && s[b].plays > 0 && s[b].clean / s[b].plays < 0.67)
    .sort((a, b) => s[a].clean / s[a].plays - s[b].clean / s[b].plays || a - b);
  return { mastered, total: bars.length, weak };
}
/** El tramo de compases seguidos alrededor del más difícil (para practicarlo en bucle). */
export function weakSpan(weak: number[]): { s: number; e: number } | null {
  if (!weak.length) return null;
  const set = new Set(weak);
  let s = weak[0], e = weak[0];
  while (set.has(s - 1)) s--;
  while (set.has(e + 1)) e++;
  return { s, e };
}
