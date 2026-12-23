// Taller de motivos (13) y continuar la frase (14): reglas de siempre —espejo, secuencia, aumentación, pregunta y
// respuesta— sobre los escalones de la escala, para no salir del tono.
import { degree, pitchOf, settle, sum, mod, spanAt, type Key, type N, type Span } from "./base";

export interface Variant { id: string; name: string; why: string; notes: N[]; /** largo en ticks */ len: number }
const span = (l: N[]) => ({ a: l[0].s, z: Math.max(...l.map((n) => n.e)) });
const steps = (l: N[], k: Key, f: (d: number, i: number) => number, flip = 1): N[] => l.map((n, i) => { const x = degree(n.p, k); return { ...n, p: pitchOf(f(x.d, i), k, x.alt * flip) }; });
const shift = (l: N[], t: number) => l.map((n) => ({ ...n, s: n.s + t, e: n.e + t }));
/** Todas las formas útiles de un motivo. `total`: largo de los compases que ocupa. */
export function variants(l: N[], k: Key, total: number): Variant[] {
  if (l.length < 2) return [];
  const { a, z } = span(l), d0 = degree(l[0].p, k).d, half = l.filter((n) => n.s - a < (z - a) / 2 - 5), out: Variant[] = [], add = (id: string, name: string, why: string, notes: N[], len = total) => { if (notes.length) out.push({ id, name, why, notes, len }); };
  add("espejo", "Espejo", "Donde subía, baja; donde bajaba, sube. Mismo ritmo.", steps(l, k, (d) => 2 * d0 - d, -1));
  add("reves", "Al revés", "La última nota va primero.", l.map((n) => ({ ...n, s: a + z - n.e, e: a + z - n.s })).reverse());
  add("arriba", "Secuencia que sube", "Tu idea y otra vez un escalón arriba: crece sin material nuevo.", [...l, ...shift(steps(l, k, (d) => d + 1), total)], total * 2);
  add("abajo", "Secuencia que baja", "Tu idea y otra vez un escalón abajo: descansa.", [...l, ...shift(steps(l, k, (d) => d - 1), total)], total * 2);
  add("estira", "Estirado", "Todo dura el doble: bueno para un final o un coro.", l.map((n) => ({ ...n, s: n.s * 2, e: n.e * 2 })), total * 2);
  if (l.every((n) => (n.e - n.s) / 2 >= 120 && Math.round(n.s / 2) % 120 === 0)) { const s = l.map((n) => ({ ...n, s: n.s / 2, e: n.e / 2 })); add("aprieta", "Apretado", "Todo dura la mitad y se dice dos veces: empuja.", [...s, ...shift(s, total / 2)]); }
  if (half.length > 1 && half.length < l.length && total % 1920 === 0) { const f = half.map((n) => ({ ...n, s: n.s - a, e: Math.min(n.e - a, total / 2) })); add("fragmento", "Solo el principio", "La primera mitad, dos veces; la segunda, un escalón arriba.", [...f, ...shift(steps(f, k, (d) => d + 1), total / 2)]); }
  add("desfase", "Adelantado", "Entra media negra antes del tiempo: la misma idea, sincopada.", l[0].s >= 480 ? shift(l, -480) : shift(l, 480).filter((n) => n.s < total).map((n) => ({ ...n, e: Math.min(n.e, total) })));
  if (out[out.length - 1]?.id === "desfase" && l[0].s < 480) { const v = out[out.length - 1]; v.name = "Atrasado"; v.why = "Entra media negra después: la misma idea, sincopada."; }
  const orn = l.flatMap((n, i) => { const nx = l[i + 1]; if (n.e - n.s < 960 || !nx) return [n]; const cut = n.e - (n.e - n.s >= 1920 ? 960 : 480), x = degree(n.p, k), y = degree(nx.p, k), d = Math.abs(y.d - x.d) > 1 ? x.d + Math.sign(y.d - x.d) : x.d + 1; return [{ ...n, e: cut }, { ...n, s: cut, p: pitchOf(d, k) }]; });
  if (orn.length > l.length) add("adorno", "Adornado", "Notas de paso donde la melodía se queda quieta.", orn);
  return out;
}
/** Lleva la frase a terminar en otro escalón, repartiendo el cambio poco a poco. */
const bend = (l: N[], k: Key, end: number, from = 0) => { const D = l.map((n) => degree(n.p, k)), last = D[D.length - 1].d, m = l.length - 1; return l.map((n, i) => { const x = i <= from ? 0 : (i - from) / Math.max(1, m - from), d = D[i].d + Math.round((end - last) * x); return { ...n, p: pitchOf(d, k, i === m || x ? 0 : D[i].alt) }; }); };
/** Escalón más cercano a `d` que cae en alguno de estos grados (0 = tónica). */
const nearDeg = (d: number, set: number[], up = 0) => { let b = d, best = 99; for (let x = d - 6; x <= d + 7; x++) if (set.includes(((x % 7) + 7) % 7)) { const c = Math.abs(x - d - up); if (c < best) { best = c; b = x; } } return b; };
/** Tres continuaciones del mismo largo. `sp`: acordes de los compases donde van a caer. */
export function continuations(l: N[], k: Key, total: number, sp: Span[]): Variant[] {
  if (l.length < 2) return []; const D = l.map((n) => degree(n.p, k).d), last = D[D.length - 1], mid = Math.round(sum(D) / D.length), n = l.length;
  // El cierre: la última nota respira hasta el siguiente tiempo fuerte.
  const close = (x: N[], long: boolean) => x.map((y, i) => (i === n - 1 ? { ...y, e: Math.min(total, Math.max(y.e, long ? Math.max(y.s + 1920, y.e) : y.e)) } : y));
  const land = (x: N[], deg: number[], up = 0) => { const y = x[x.length - 1], c = spanAt(sp, y.s); if (!c || c.pcs.includes(mod(y.p))) return x; const d = degree(y.p, k).d, okd = deg.filter((g) => c.pcs.includes(mod(pitchOf(g, k)))); return okd.length ? bend(x, k, nearDeg(d, okd, up), Math.max(0, x.length - 3)) : x; };
  const keep = Math.max(1, Math.floor(n / 2) - 1);
  const ask = land(close(bend(steps(l, k, (d) => d + 1), k, nearDeg(mid + 2, [1, 4, 6]), keep), false), [1, 4, 6], 1);
  const ans = land(close(bend(l, k, nearDeg(Math.min(last, mid), [0], -1), keep), true), [0, 2, 4], -1);
  // Sorpresa: el ritmo se voltea por mitades y la línea salta una sexta antes de volver.
  const hT = Math.round(total / 1920) * 960, swap = total % 1920 === 0 && total >= 1920 ? [...l.filter((x) => x.s >= hT).map((x) => ({ ...x, s: x.s - hT, e: x.e - hT })), ...l.filter((x) => x.s < hT).map((x) => ({ ...x, s: x.s + hT, e: Math.min(total, x.e + hT) }))] : l;
  const jump = Math.floor(swap.length / 2), wow = land(steps(swap, k, (d, i) => (i < jump ? 2 * D[0] - d : i === jump ? D[0] + 5 : D[0] + 5 - Math.min(4, i - jump)), 0), [5, 1, 2], 1);
  const all: [string, string, string, N[]][] = [["pregunta", "Pregunta", "Repite tu ritmo un escalón arriba y se queda en el aire: pide otra frase.", ask], ["respuesta", "Respuesta", "Empieza como tu frase y baja a casa: cierra la idea.", ans], ["sorpresa", "Sorpresa", "Voltea el ritmo y salta una sexta: abre otro camino.", wow]];
  return all.map(([id, name, why, x]) => ({ id, name, why, len: total, notes: settle(x.sort((p, q) => p.s - q.s).map((y, i, arr) => ({ ...y, e: Math.min(y.e, arr[i + 1]?.s ?? total) })).filter((y) => y.e - y.s >= 100), sp, k) }));
}
