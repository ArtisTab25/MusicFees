// Mapa de esfuerzo: qué compases piden más a la mano (saltos, estiramientos, cejillas, velocidad). Es una guía para saber qué
// estudiar primero, no una medida médica ni la dificultad musical del pasaje.
export interface Move { bar: number; /** segundos desde el inicio */ t: number; /** dónde está la mano: traste del índice, tecla blanca, posición o vara */ pos: number | null; /** apertura de la mano, en trastes o teclas blancas */ span?: number; /** hasta dónde abre cómoda */ easy?: number; barre?: boolean; /** llaves que cambian a la vez */ keys?: number; /** algo que la mano no alcanza */ out?: boolean; /** nota ligada: no se vuelve a tocar */ held?: boolean }
export interface Effort { bar: number; /** 0–1 */ v: number; level: 0 | 1 | 2 | 3; why: string }
export const LEVELS = ["tranquilo", "algo de trabajo", "exigente", "muy exigente"];
const num = (x: number, d = 1) => x.toFixed(d).replace(".", ",").replace(/,0$/, "");

/** `unit` nombra lo que se recorre («trastes», «teclas», «posiciones»); `far` = cuánto es un salto grande en esa unidad. */
export function effort(moves: Move[], unit: string, far: number, scale = 1): Effort[] {
  const by = new Map<number, { sum: number; n: number; top: number; why: string }>(); let pos: number | null = null, at = 0, prev = -1;
  for (const m of moves) {
    const b = by.get(m.bar) ?? { sum: 0, n: 0, top: 0, why: "" }; by.set(m.bar, b); if (m.held) continue;
    const cost: [number, string][] = [], gap = prev < 0 ? 1 : Math.max(0.03, (m.t - prev) / scale);
    if (m.pos !== null && pos !== null && m.pos !== pos) { const d = Math.abs(m.pos - pos), time = Math.max(0.05, (m.t - at) / scale), hurry = Math.min(1, 0.55 / time); cost.push([Math.min(1, (d / far) * (0.12 + 0.9 * hurry)), `salto de ${num(d)} ${unit} en ${num(time, time < 1 ? 2 : 1)} s`]); }
    if (m.span !== undefined && m.easy && m.span > m.easy) cost.push([Math.min(1, 0.4 + 0.25 * (m.span - m.easy)), `mano abierta ${num(m.span)} ${unit}`]);
    if (m.barre) cost.push([0.35, "cejilla"]); if (m.keys && m.keys > 3) cost.push([Math.min(0.9, (m.keys - 3) * 0.16 * Math.min(1.6, 0.35 / gap + 0.5)), `${m.keys} dedos se mueven a la vez`]); if (m.out) cost.push([1, "algo no se alcanza con la mano quieta"]);
    if (gap < 0.13) cost.push([Math.min(0.9, 0.3 + (0.13 - gap) * 8), `${Math.round(1 / gap)} golpes por segundo`]);
    cost.sort((a, c) => c[0] - a[0]); const v = cost.reduce((a, [c], i) => a + c / (i + 1), 0); b.sum += v; b.n++; if (cost.length && cost[0][0] > b.top) { b.top = cost[0][0]; b.why = cost[0][1]; }
    if (m.pos !== null) { pos = m.pos; } at = m.t; prev = m.t;
  }
  return [...by].map(([bar, b]) => { const v = Math.min(1, b.n ? 0.55 * b.top + 0.45 * (b.sum / b.n) : 0); return { bar, v, level: (v < 0.22 ? 0 : v < 0.45 ? 1 : v < 0.72 ? 2 : 3) as 0 | 1 | 2 | 3, why: b.why || "la mano casi no se mueve" }; }).sort((a, b) => a.bar - b.bar);
}
/** Tramos seguidos que más conviene estudiar, del más pesado al menos. */
export function hardest(l: Effort[], max = 5): { s: number; e: number; v: number; why: string }[] {
  const runs: { s: number; e: number; v: number; why: string }[] = []; for (const x of l) { if (x.level < 2) continue; const r = runs[runs.length - 1]; if (r && x.bar === r.e + 1 && r.e - r.s < 3) { r.e = x.bar; if (x.v > r.v) { r.v = x.v; r.why = x.why; } } else runs.push({ s: x.bar, e: x.bar, v: x.v, why: x.why }); } return runs.sort((a, b) => b.v - a.v).slice(0, max);
}
