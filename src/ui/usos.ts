// Lo que la app aprende de cómo la usas, sin mandar nada a ningún lado: tu barra de seis acciones y qué sube en Inicio.
/** Seis acciones válidas y sin repetir: las que elegiste, y si falta alguna, las de fábrica. */
export function barra(saved: unknown, all: string[], base: string[], n = 6): string[] {
  const l = (Array.isArray(saved) ? saved : []).filter((x, i, a): x is string => typeof x === "string" && all.includes(x) && a.indexOf(x) === i).slice(0, n);
  for (const k of [...base, ...all]) if (l.length < n && !l.includes(k)) l.push(k); return l;
}
/** Pone `k` en el lugar `i`. Si ya estaba en otro lugar, lo que había en `i` pasa allá. */
export function poner(l: string[], i: number, k: string): string[] { const r = [...l], j = r.indexOf(k); if (j >= 0) r[j] = r[i]; r[i] = k; return r; }

export type Usos = Record<string, [peso: number, cuando: number]>;
const MEDIA = 14 * 864e5;
/** Un uso pesa la mitad a las dos semanas: cuenta lo de ahora, no lo de hace un año. */
const peso = (u: [number, number] | undefined, now: number) => (u ? u[0] * 0.5 ** (Math.max(0, now - u[1]) / MEDIA) : 0);
export function usar(u: Usos, id: string, now: number) { u[id] = [Math.round((peso(u[id], now) + 1) * 1000) / 1000, now]; }
/** Cuántos usos hacen falta para empezar a acomodar. */
export const MINIMO = 6;
/** Lo más usado (de más a menos) y el resto en su orden de siempre. null: todavía no hay de dónde aprender. */
export function acomoda(ids: string[], u: Usos, now: number, n = 5): { top: string[]; rest: string[] } | null {
  const w = new Map(ids.map((k) => [k, peso(u[k], now)])); if ([...w.values()].reduce((a, b) => a + b, 0) < MINIMO - 0.5) return null;
  const top = ids.filter((k) => w.get(k)! >= 0.25).sort((a, b) => w.get(b)! - w.get(a)! || ids.indexOf(a) - ids.indexOf(b)).slice(0, n);
  for (const k of ids) if (top.length < n && !top.includes(k)) top.push(k);
  return { top, rest: ids.filter((k) => !top.includes(k)) };
}
