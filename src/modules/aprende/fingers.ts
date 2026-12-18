// Dedos de la mano izquierda: los archivos casi nunca los traen, así que se calculan. Para cuerdas se busca
// la posición de la mano (dónde cae el índice) que menos estira y menos salta (programación dinámica, como
// fretting.ts con las cuerdas); para teclado, dedos 1–5 por mano según el orden de las notas.

/** `held`: nota ligada que viene sonando de antes (no se vuelve a tocar). */
export interface FretNote { string: number; fret: number; held?: boolean }
/** Dedo por nota: 0 = cuerda al aire, 1 índice … 4 meñique; `barre` si el índice pisa varias cuerdas;
 *  `out` si la mano no la alcanza desde su posición (una ligada que se suelta, o un salto imposible). */
export interface Fingered extends FretNote { finger: number; barre?: boolean; out?: boolean }
/** Lo más que se abre una mano: del índice al meñique, 5 trastes con estiramiento (índice + 4). */
const REACH = 4;

const MAX_SPAN = 4; // del índice al meñique sin estirar: 4 trastes (índice + 3)

/** Dedos para una secuencia de golpes (cada golpe = notas que suenan juntas). */
export function fingerFrets(events: FretNote[][]): Fingered[][] {
  type St = { p: number; cost: number; prev: number };
  // La posición se decide con las notas que se tocan ahora; las ligadas solo cuentan si no hay nuevas.
  const playing = (ev: FretNote[]) => { const fresh = ev.filter((n) => n.fret > 0 && !n.held); return fresh.length ? fresh : ev.filter((n) => n.fret > 0); };
  const options = events.map((ev) => {
    const fr = playing(ev).map((n) => n.fret);
    if (!fr.length) return [-1]; // solo cuerdas al aire: la mano no importa
    const lo = Math.min(...fr), hi = Math.max(...fr), ps: number[] = [];
    for (let p = Math.max(1, hi - MAX_SPAN); p <= lo; p++) ps.push(p);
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
    const reach = (n: FretNote) => n.fret >= p && n.fret - p <= REACH;
    const atIndex = ev.filter((n) => n.fret > 0 && n.fret === p);
    const used = new Set<number>();
    return ev.map((n) => {
      if (n.fret <= 0) return { ...n, finger: 0 };
      // Fuera del alcance de la mano: no se le asigna dedo (la mano no puede estar en dos lugares).
      if (!reach(n)) return { ...n, finger: 0, out: true };
      let f = Math.min(4, Math.max(1, n.fret - p + 1));
      // Dos notas en el mismo traste y en cuerdas distintas: cejilla con el índice si están en el traste
      // del índice; si no, el siguiente dedo libre.
      if (f === 1 && atIndex.length > 1) return { ...n, finger: 1, barre: true };
      while (used.has(f) && f < 4) f++;
      used.add(f);
      return { ...n, finger: f };
    });
  });
}

export interface KeyNote { midi: number; hand: "R" | "L" }
export interface KeyFingered extends KeyNote { finger: number }
const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** Posición en teclas blancas (las negras quedan a medio camino). */
const wpos = (m: number) => { const o = Math.floor(m / 12), pc = m % 12; const w = WHITE.indexOf(pc); return o * 7 + (w >= 0 ? w : WHITE.indexOf(pc - 1) + 0.5); };

/** Dedos de piano: acordes por orden (derecha 1→5 de grave a agudo; izquierda 5→1), melodía con la mano
 *  quieta mientras quepa en cinco teclas y cambio de posición cuando no. */
export function fingerKeys(events: KeyNote[][]): KeyFingered[][] {
  const anchor: Record<"R" | "L", number | null> = { R: null, L: null };
  return events.map((ev) => {
    const out: KeyFingered[] = [];
    for (const hand of ["R", "L"] as const) {
      const ns = ev.filter((n) => n.hand === hand).sort((a, b) => a.midi - b.midi);
      if (!ns.length) continue;
      if (ns.length > 1) {
        const lo = wpos(ns[0].midi), hi = wpos(ns[ns.length - 1].midi);
        ns.forEach((n, i) => {
          // En acordes: extremos con 1 y 5; los de en medio por su distancia.
          const rel = hi > lo ? (wpos(n.midi) - lo) / (hi - lo) : i / Math.max(1, ns.length - 1);
          let f = Math.round(1 + rel * Math.min(4, Math.max(ns.length - 1, Math.round(hi - lo))));
          if (hand === "L") f = 6 - f;
          out.push({ ...n, finger: Math.max(1, Math.min(5, f)) });
        });
        anchor[hand] = hand === "R" ? lo : hi;
        continue;
      }
      const n = ns[0], w = wpos(n.midi);
      let a = anchor[hand];
      // La mano se mueve cuando la nota cae fuera de sus cinco teclas.
      if (a == null || (hand === "R" ? w < a || w > a + 4 : w > a || w < a - 4)) a = hand === "R" ? w - (a != null && w > a + 4 ? 4 : 0) : w + (a != null && w < a - 4 ? 4 : 0);
      anchor[hand] = a;
      const f = hand === "R" ? Math.round(w - a) + 1 : Math.round(a - w) + 1;
      out.push({ ...n, finger: Math.max(1, Math.min(5, f)) });
    }
    return out;
  });
}
