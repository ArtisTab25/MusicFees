// De signos y barras a un renglón de hoja: qué acorde va en qué compás, dónde se repite y cuántas veces, casillas y marcas.
// Escribe el mismo texto que usan las hojas En vivo («||: G | % :|| x3»).
import type { Barra, Compases } from "./compases";

export interface Ficha { /** acorde, «%», «x3», «@segno», «@coda» o «» si es un texto */ s: string; k: "acorde" | "igual" | "veces" | "marca" | "texto"; x0: number; x1: number; /** seguridad de 0 a 1 */ p: number }
/** Elige qué rayas son barras: las claras, las que no caen debajo de un acorde y las que no dejan compases vacíos. */
export function elegir(bs: Barra[], fs: Ficha[], extra = 0.05): Barra[] {
  const ac = fs.filter((f) => f.k === "acorde" || f.k === "igual"), n = bs.length, val = bs.map((b) => b.p - 0.68 - (b.p < 0.88 && ac.some((f) => b.x > f.x0 + (f.x1 - f.x0) * 0.22 && b.x < f.x1 - (f.x1 - f.x0) * 0.15) && !b.doble ? 0.18 : 0));
  const seg = (a: number, z: number) => { const c = ac.filter((f) => { const m = (f.x0 + f.x1) / 2; return m > a && m < z; }).length, w = z - a; return c === 0 ? (w < 45 ? -0.45 : -0.12) : c === 1 ? 0 : -extra * (c - 1); };
  const best = new Array<number>(n).fill(-1e9), prev = new Array<number>(n).fill(-1); let top = 0, end = -1;
  for (let i = 0; i < n; i++) { best[i] = val[i] + (ac.some((f) => (f.x0 + f.x1) / 2 < bs[i].x) ? seg(0, bs[i].x) : 0); for (let j = 0; j < i; j++) { const s = best[j] + val[i] + seg(bs[j].x1, bs[i].x0); if (s > best[i]) { best[i] = s; prev[i] = j; } } const tail = seg(bs[i].x1, 1e9), s = best[i] + (tail < -0.1 && !ac.some((f) => (f.x0 + f.x1) / 2 > bs[i].x) ? 0 : tail); if (s > top || end < 0) { top = s; end = i; } }
  const out: Barra[] = []; while (end >= 0) { out.unshift(bs[end]); end = prev[end]; } return out;
}
/** Un compás de la hoja leída. */
export interface Compas { items: string[]; /** «%» */ igual?: boolean; /** compases de espera */ r?: number; abre?: boolean; cierra?: number; doble?: boolean; vol?: number; marcas: string[]; /** 0–1 */ p: number; /** dónde está, en el renglón enderezado */ x0: number; x1: number }
/** Por debajo de esto, un compás se marca en ámbar. */
export const SEGURO = 0.72;
/** En casi todas las hojas va un acorde por compás; en las que traen nota por nota, varios. Se mide en la hoja completa. */
export function costumbre(l: { c: Compases; fs: Ficha[] }[]): number {
  let uno = 0, mas = 0; for (const { c, fs } of l) { const bs = elegir(c.barras, fs), x = [0, ...bs.map((b) => b.x), 1e9]; for (let i = 1; i < x.length; i++) { const n = fs.filter((f) => (f.k === "acorde" || f.k === "igual") && (f.x0 + f.x1) / 2 > x[i - 1] && (f.x0 + f.x1) / 2 < x[i]).length; if (n === 1) uno++; else if (n > 1) mas++; } }
  return mas > uno * 0.6 ? 0.03 : mas > uno * 0.25 ? 0.09 : 0.18;
}
export function armar(c: Compases, fs: Ficha[], ancho: number, extra?: number): Compas[] {
  const bs = elegir(c.barras, fs, extra), out: Compas[] = [], cells: { a: number; z: number; fin?: Barra; ini?: Barra }[] = []; let a = 0, ini: Barra | undefined; for (const b of bs) { cells.push({ a, z: b.x, ini, fin: b }); a = b.x; ini = b; } cells.push({ a, z: ancho, ini });
  // Casillas seguidas: 1, 2…; una suelta y lejos vuelve a empezar.
  const mid = (f: Ficha) => (f.x0 + f.x1) / 2, vol = c.casillas, num: number[] = []; vol.forEach((v, i) => { num.push(i && v.x0 - vol[i - 1].x1 < 60 ? num[i - 1] + 1 : 1); }); let abre = false, sueltas: string[] = [];
  cells.forEach((q, i) => {
    const l = fs.filter((f) => mid(f) >= q.a && mid(f) < q.z), music = l.filter((f) => f.k === "acorde" || f.k === "igual"), espera = !music.length && c.esperas.some((e) => (e.x0 + e.x1) / 2 > q.a && (e.x0 + e.x1) / 2 < q.z), marcas = [...sueltas, ...l.filter((f) => f.k === "marca").map((f) => f.s)], borde = i === 0 || i === cells.length - 1; abre ||= !!q.ini?.abre;
    if (!music.length && !espera && borde) { sueltas = marcas; return; } sueltas = [];
    let p = Math.min(1, ...music.map((f) => f.p)); if (q.fin && !q.fin.doble && q.fin.p < 0.85) p = Math.min(p, 0.5 + (q.fin.p - 0.5)); if (espera) p = 0.4; else if (!music.length || ((extra ?? 0) > 0.1 && music.length > 1)) p = Math.min(p, 0.65); if (q.fin?.doble && !q.fin.cierra && !q.fin.abre) p = Math.min(p, 0.7);
    const v = vol.findIndex((x) => x.x0 > q.a - 30 && x.x0 < q.z - 40 && x.x1 > q.a + 30), veces = q.fin?.cierra ? fs.find((f) => f.k === "veces" && mid(f) > q.a && mid(f) < q.z + 60) : undefined;
    out.push({ items: music.filter((f) => f.k === "acorde").map((f) => f.s), igual: !!music.length && music.every((f) => f.k === "igual"), r: espera ? 1 : undefined, abre: abre || undefined, cierra: q.fin?.cierra ? Number(veces?.s.slice(1) ?? 2) : undefined, doble: (q.fin?.doble && !q.fin.cierra && !q.fin.abre) || undefined, vol: v >= 0 ? num[v] : undefined, marcas, p, x0: q.a, x1: q.z }); abre = false;
  });
  return out;
}
/** De renglón a renglón: la casilla que sigue a una primera es la segunda. Una repetición que abre sin que la anterior haya cerrado: se cierra ahí mismo. Los dos puntos de un lado se pierden fácil. */
export function cuadrar(hojas: Compas[][]) { let on: Compas | null = null, last: Compas | null = null; for (const b of hojas.flat()) { if (b.abre) { if (on && last && !last.cierra) { last.cierra = 2; last.doble = undefined; last.p = Math.min(last.p, 0.6); } on = b; } if (b.vol === 1 && last?.vol === 1 && last.cierra) b.vol = 2; if (b.cierra) on = null; last = b; } }
/** El mismo texto que usan las hojas En vivo. */
export function escribe(l: Compas[]): string {
  let t = "", held = false; l.forEach((b, i) => { if (!i || b.abre) t = t.replace(/\|$/, "") + (b.abre ? "||:" : "|"); const c = [b.vol ? `${b.vol}.` : "", ...b.marcas, b.r ? `r${b.r}` : b.igual ? "%" : b.items.length ? b.items.join(" ") : held ? "~" : "N.C."].filter(Boolean).join(" "); if (b.items.length || b.igual) held = true; t += ` ${c} ${b.cierra ? `:||${b.cierra > 2 ? ` x${b.cierra}` : ""} ` : b.doble ? "||" : "|"}`; }); return t.replace(/\s+/g, " ").trim();
}
