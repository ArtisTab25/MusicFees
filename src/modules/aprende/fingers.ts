import type { Gesto } from "./gestos";
// Dedos de la mano izquierda: los archivos casi nunca los traen, así que se calculan. Para cuerdas se busca
// la posición de la mano (dónde cae el índice) que menos estira y menos salta (programación dinámica, como
// fretting.ts con las cuerdas); para teclado, dedos 1–5 por mano según el orden de las notas.

/** `held`: nota ligada que viene sonando de antes (no se vuelve a tocar). */
export interface FretNote { string: number; fret: number; held?: boolean; /** dedo elegido por el músico (1–4); manda sobre el cálculo */ want?: number }
/** Dedo por nota: 0 = cuerda al aire, 1 índice … 4 meñique; `barre` si el índice pisa varias cuerdas;
 *  `out` si la mano no la alcanza desde su posición (una ligada que se suelta, o un salto imposible). */
export interface Fingered extends FretNote { finger: number; barre?: boolean; out?: boolean; /** lo que hace la mano mientras suena */ g?: Gesto }
/** Lo más que se abre una mano: del índice al meñique, 5 trastes con estiramiento (índice + 4). */
const REACH = 4;
/** Alcance de una mano medida: con el índice en el traste 5, hasta qué traste llega el meñique. Devuelve cuántos trastes abarca desde `p`
 *  (los de la cejuela son más anchos que los de arriba, así que no es el mismo número en todo el mástil). */
export function reachFrom(top5?: number): (p: number) => number {
  if (!top5) return () => REACH; const x = (f: number) => 2 ** (-f / 12), open = x(5) - x(top5); return (p) => { let k = 1; while (k < 9 && x(p) - x(p + k + 1) <= open * 1.02) k++; return k; };
}

const MAX_SPAN = 4; // del índice al meñique sin estirar: 4 trastes (índice + 3)

/** Dedos para una secuencia de golpes (cada golpe = notas que suenan juntas). */
export function fingerFrets(events: FretNote[][], reach: (p: number) => number = () => REACH): Fingered[][] {
  type St = { p: number; cost: number; prev: number };
  // La posición se decide con las notas que se tocan ahora; las ligadas solo cuentan si no hay nuevas.
  const playing = (ev: FretNote[]) => { const fresh = ev.filter((n) => n.fret > 0 && !n.held); return fresh.length ? fresh : ev.filter((n) => n.fret > 0); };
  const options = events.map((ev) => {
    const fr = playing(ev).map((n) => n.fret);
    if (!fr.length) return [-1]; // solo cuerdas al aire: la mano no importa
    const lo = Math.min(...fr), hi = Math.max(...fr), ps: number[] = [];
    // Con un dedo elegido, la mano se pone donde ese dedo cae en su traste.
    const w = playing(ev).filter((n) => n.want); if (w.length) { const c = w.map((n) => n.fret - n.want! + 1), all = [...new Set(c)].filter((p) => p >= 1 && p <= lo); return all.length ? all : [Math.max(1, Math.min(lo, Math.min(...c)))]; }
    for (let p = Math.max(1, hi - 8); p <= lo; p++) if (hi - p <= Math.max(1, Math.min(reach(p), Math.max(MAX_SPAN, reach(p))))) ps.push(p);
    return ps.length ? ps : [lo];
  });
  const table: St[][] = [];
  options.forEach((ops, i) => {
    const fr = playing(events[i]).map((n) => n.fret);
    table.push(ops.map((p) => {
      // Costo propio: estirar más de 3 trastes, y usar dedos lejos del índice cuando no hace falta.
      let own = 0;
      if (p > 0 && fr.length) {
        const span = Math.max(...fr) - p;
        own += span > 3 ? 3 : 0;
        own += fr.reduce((a, f) => a + (f - p) * 0.15, 0);
        own += p > 12 ? 0.3 : 0;
      }
      if (i === 0) return { p, cost: own, prev: -1 };
      let best = Infinity, arg = 0;
      table[i - 1].forEach((s, k) => {
        const move = p < 0 || s.p < 0 ? 0 : Math.abs(p - s.p) * 1.0 + (p !== s.p ? 0.5 : 0);
        if (s.cost + move < best) { best = s.cost + move; arg = k; }
      });
      return { p, cost: best + own, prev: arg };
    }));
  });
  // Recorrido de vuelta para saber la posición elegida en cada golpe.
  const pos: number[] = new Array(events.length).fill(-1);
  if (events.length) {
    let k = table[events.length - 1].reduce((b, s, j, a) => (s.cost < a[b].cost ? j : b), 0);
    for (let i = events.length - 1; i >= 0; i--) { pos[i] = table[i][k].p; k = table[i][k].prev; }
  }
  let lastP = 1;
  return events.map((ev, i) => {
    const p = pos[i] > 0 ? (lastP = pos[i]) : lastP;
    const out: Fingered[] = ev.map((n) => ({ ...n, finger: 0, ...(n.fret > 0 && (n.fret < p || n.fret - p > reach(p)) ? { out: true } : {}) }));
    const on = out.filter((n) => n.fret > 0 && !n.out).sort((x, y) => x.fret - y.fret || x.string - y.string), idx = on.filter((n) => n.fret === p);
    // Cejilla solo cuando no alcanzan los dedos, y nunca encima de una cuerda al aire que deba sonar (el índice entra por las agudas).
    const low = Math.min(...idx.map((n) => n.string)), muted = ev.some((n) => n.fret === 0 && n.string > low);
    let rest = on, f0 = 0;
    // Cejilla: cuando no alcanzan los dedos, con tres o más en el primer traste, o con dos seguidas (el Fa chico).
    const row = idx.map((n) => n.string).sort((a, b) => a - b), near = row.length > 1 && row.every((s, k) => !k || s === row[k - 1] + 1);
    if (idx.length > 1 && !muted && !on.some((n) => n.want) && (on.length > 4 || idx.length > 2 || (near && on.length > 2))) { for (const n of idx) { n.finger = 1; n.barre = true; } rest = on.filter((n) => n.fret > p); f0 = 1; }
    // Un dedo por nota, del índice al meñique: por traste y, en el mismo traste, de la cuerda grave a la aguda.
    if (rest.some((n) => n.want)) { // los elegidos van primero; los demás toman, en orden, los dedos que quedan
      const taken = new Set<number>(); for (const n of rest) if (n.want) { n.finger = n.want; taken.add(n.want); }
      let last = 0; for (const n of rest) { if (n.want) { last = n.want; continue; } const free = [1, 2, 3, 4].filter((f) => !taken.has(f)), near = free.filter((f) => f > last).sort((a, b) => Math.abs(a - (n.fret - p + 1)) - Math.abs(b - (n.fret - p + 1)))[0] ?? free[0]; if (!near) { n.out = true; n.finger = 0; } else { n.finger = near; taken.add(near); last = near; } }
      return out;
    }
    rest.forEach((n, k) => { const left = rest.length - 1 - k, f = Math.max(f0 + 1, Math.min(4 - left, n.fret - p + 1)); if (f > 4) { n.out = true; n.finger = 0; } else { n.finger = f; f0 = f; } });
    return out;
  });
}

export interface KeyNote { midi: number; hand: "R" | "L"; /** dedo elegido (1–5) */ want?: number }
export interface KeyFingered extends KeyNote { finger: number }
const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** Posición en teclas blancas (las negras quedan a medio camino). */
const wpos = (m: number) => { const o = Math.floor(m / 12), pc = m % 12; const w = WHITE.indexOf(pc); return o * 7 + (w >= 0 ? w : WHITE.indexOf(pc - 1) + 0.5); };

/** Dedos de un acorde: siempre distintos y en orden. Prueba todas las combinaciones y elige la que menos abre la mano
 *  (del pulgar al índice se abre más que entre los demás; el pulgar y el meñique evitan las negras). Más de cinco notas: 0. */
export function chordFingers(midis: number[], left = false, want: (number | undefined)[] = []): number[] {
  const w = midis.map(wpos), n = w.length; if (n > 5) { const k = chordFingers(left ? midis.slice(-5) : midis.slice(0, 5), left), z = new Array(n - 5).fill(0); return left ? [...z, ...k] : [...k, ...z]; }
  let best = Infinity, out: number[] = [];
  const go = (fs: number[]) => {
    if (fs.length === n) { let c = 0; for (let i = 0; i < n; i++) { const b = midis[i] % 12; if ([1, 3, 6, 8, 10].includes(b) && (fs[i] === 1 || fs[i] === 5)) c += 0.6; if (!i) continue; const gap = w[i] - w[i - 1], a = Math.min(fs[i], fs[i - 1]), k = Math.abs(fs[i] - fs[i - 1]), d = gap - k; c += d * d * (d < 0 ? 1.2 : a === 1 ? 0.35 : 1); } if (c < best - 1e-9) { best = c; out = fs; } return; }
    const from = fs.length ? fs[fs.length - 1] : left ? 6 : 0; for (let f = 1; f <= 5; f++) if ((!want[fs.length] || want[fs.length] === f) && (left ? f < from && f >= n - fs.length : f > from && 5 - f >= n - fs.length - 1)) go([...fs, f]);
  };
  go([]); if (!out.length) return want.some(Boolean) ? chordFingers(midis, left).map((f, i) => want[i] ?? f) : new Array(n).fill(0); return out;
}
/** Dedos de piano: acordes por orden (derecha 1→5 de grave a agudo; izquierda 5→1), melodía con la mano
 *  quieta mientras quepa en cinco teclas y cambio de posición cuando no. */
export function fingerKeys(events: KeyNote[][], span = 0): KeyFingered[][] {
  const anchor: Record<"R" | "L", number | null> = { R: null, L: null };
  return events.map((ev) => {
    const out: KeyFingered[] = [];
    for (const hand of ["R", "L"] as const) {
      let ns = ev.filter((n) => n.hand === hand).sort((a, b) => a.midi - b.midi);
      if (!ns.length) continue;
      // Más ancho que tu mano: se queda lo que alcanza desde la melodía (derecha) o desde el bajo (izquierda); lo demás va sin dedo.
      if (span && ns[ns.length - 1].midi - ns[0].midi > span) { const all = ns, lo = ns[0].midi, hi = ns[ns.length - 1].midi; ns = ns.filter((n) => (hand === "R" ? hi - n.midi : n.midi - lo) <= span); for (const n of all) if (!ns.includes(n)) out.push({ ...n, finger: 0 }); }
      if (ns.length > 1) {
        const lo = wpos(ns[0].midi), hi = wpos(ns[ns.length - 1].midi), f = chordFingers(ns.map((n) => n.midi), hand === "L", ns.map((n) => n.want));
        ns.forEach((n, i) => out.push({ ...n, finger: f[i] }));
        anchor[hand] = hand === "R" ? lo : hi;
        continue;
      }
      const n = ns[0], w = wpos(n.midi);
      let a = anchor[hand];
      if (n.want) { anchor[hand] = hand === "R" ? w - (n.want - 1) : w + (n.want - 1); out.push({ ...n, finger: n.want }); continue; }
      // La mano se mueve cuando la nota cae fuera de sus cinco teclas.
      if (a == null || (hand === "R" ? w < a || w > a + 4 : w > a || w < a - 4)) a = hand === "R" ? w - (a != null && w > a + 4 ? 4 : 0) : w + (a != null && w < a - 4 ? 4 : 0);
      anchor[hand] = a;
      const f = hand === "R" ? Math.round(w - a) + 1 : Math.round(a - w) + 1;
      out.push({ ...n, finger: Math.max(1, Math.min(5, f)) });
    }
    return out;
  });
}
