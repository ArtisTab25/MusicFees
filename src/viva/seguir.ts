// El oído de la «Banda que te sigue» (función 25), sin sonido ni pantalla: sabe en qué parte de la canción vas, a qué
// velocidad, y cuándo esperarte. Dos maneras: con tus notas escritas (reconoce cuál tocaste) o solo con tu pulso.
import type * as at from "@coderline/alphatab";
import { groupsAt } from "../score/metrica";

/** Lo que se espera que toques: dónde (en negras desde el inicio) y qué alturas. */
export interface Want { q: number; p: number[] }
export interface Slot { /** compás escrito */ b: number; /** negras desde el inicio */ q: number; len: number }

/** Orden en que se tocan los compases, con repeticiones y casillas. */
export function playOrder(sc: at.model.Score, a = 0, z = sc.masterBars.length - 1): Slot[] {
  const out: Slot[] = []; let q = 0, open = a, pass = 1, b = a, guard = 0;
  while (b <= z && guard++ < 4000) {
    const m = sc.masterBars[b]; if (m.isRepeatStart && b !== open) { open = b; pass = 1; }
    if (m.alternateEndings && !(m.alternateEndings & (1 << (pass - 1)))) { b++; continue; }
    const len = (m.timeSignatureNumerator * 4) / m.timeSignatureDenominator; out.push({ b, q, len }); q += len;
    if (m.repeatCount > 1 && pass < m.repeatCount) { pass++; b = open; } else { if (m.repeatCount > 1) { open = b + 1; pass = 1; } b++; }
  }
  return out;
}
export function wantsOf(sc: at.model.Score, t: number, order: Slot[]): Want[] {
  const out: Want[] = [], tr = sc.tracks[t]; if (!tr) return out;
  for (const s of order) for (const st of tr.staves) for (const v of st.bars[s.b]?.voices ?? []) for (const x of v.beats) { const ps = x.notes.filter((n) => !n.isTieDestination).map((n) => (n.isDead || st.isPercussion ? -1 : n.realValue)); if (ps.length) out.push({ q: s.q + x.playbackStart / 960, p: ps }); }
  out.sort((x, y) => x.q - y.q);
  return out.filter((x, i) => { const p = out[i - 1]; if (p && x.q - p.q < 0.02) { x.p = [...new Set([...p.p, ...x.p])]; p.p = []; } return true; }).filter((x) => x.p.length);
}
/** Lugares donde suele caer un golpe cuando solo se sigue el pulso: tiempos fuertes pesan más. */
export function gridOf(sc: at.model.Score, order: Slot[]): { q: number; w: number; bar?: boolean }[] {
  const out: { q: number; w: number; bar?: boolean }[] = [];
  for (const s of order) { const { groups, den } = groupsAt(sc, s.b); let p = 0; for (const g of groups) { const u = 4 / den; for (let i = 0; i < g; i++) { out.push({ q: s.q + (p + i) * u, w: i ? 0.75 : 1, bar: !p && !i }); if (den <= 4) out.push({ q: s.q + (p + i + 0.5) * u, w: 0.5 }); } p += g; } }
  return out;
}
export interface Opts { /** negras por segundo escritas en cada punto (tempo de la canción) */ speed: (q: number) => number; /** me esperas si me callo */ wait: boolean; /** 0–1: qué tan rápido te sigue */ grip?: number; end: number }

/** Costos de emparejar lo que suena con lo escrito (ajustados con ejecuciones simuladas, tests/fase19). */
const EXTRA = 0.95, SKIP = 0.55, JUMP = 3.2;
/**
 * Reloj musical que se deja jalar. `k` es tu velocidad contra la escrita (1 = igual). Entre nota y nota avanza solo; cada
 * nota reconocida corrige el lugar y la velocidad; si lo que falta por tocar no llega, se detiene y espera.
 * Con notas escritas guarda varias hipótesis de dónde vas a la vez: una nota equivocada no lo saca del camino.
 */
export class Follower {
  k = 1; waiting = false; /** último punto que reconoció */ seen = -1; /** notas seguidas sin reconocer */ lost = 0;
  private q0 = 0; private t0 = 0; private i = -1; private lastHit: { t: number; q: number } | null = null; private grip: number;
  private cost: Float64Array; private when: Float64Array;
  constructor(private want: Want[], private grid: { q: number; w: number; bar?: boolean }[], private o: Opts, start = 0) {
    this.q0 = start; this.grip = o.grip ?? 0.35; this.cost = new Float64Array(want.length).fill(JUMP); this.when = new Float64Array(want.length).fill(-1);
    this.i = this.first(start - 0.01) - 1;
  }
  private first(q: number) { const i = this.want.findIndex((w) => w.q > q); return i < 0 ? this.want.length : i; }
  /** Pone el reloj a andar en el momento `t`. */
  begin(t: number) { this.t0 = t; }
  /** Dónde vamos (negras) en el momento `t`, sin pasar del punto donde toca esperar. */
  at(t: number): number { const free = this.free(t), h = this.hold(); this.waiting = free >= h; return Math.min(this.o.end, this.waiting ? h : free); }
  /** Avance libre: integra el tempo escrito por tramos cortos. */
  private free(t: number) { let q = this.q0, left = Math.max(0, t - this.t0); while (left > 1e-9) { const v = Math.max(0.2, this.o.speed(q) * this.k), step = Math.min(left, 0.25 / v); q += step * v; left -= step; if (q > this.o.end) return this.o.end; } return q; }
  /** Hasta dónde puede llegar la banda sin ti. Con notas: un tiempo después de la que falta (si te saltas una, no se
   *  detiene). Con pulso: el principio de compás que sigue a dos tiempos y medio sin oírte. */
  private hold(): number {
    if (!this.o.wait) return Infinity;
    if (this.want.length) { const w = this.want[this.i + 1]; return w ? w.q + 1 : Infinity; }
    const from = (this.lastHit?.q ?? this.q0) + 2.4; return this.grid.find((g) => g.bar && g.q >= from)?.q ?? Infinity;
  }
  /** Sonó algo en el momento `t`. `ps` vacío = solo un golpe, sin altura clara. */
  hear(t: number, ps: number[] = []): boolean {
    const here = this.at(t), was = this.waiting;
    if (this.want.length) {
      const W = this.want, n = W.length, c0 = this.cost, w0 = this.when, c1 = new Float64Array(n), w1 = new Float64Array(n), src = new Int32Array(n).fill(-2), v = Math.max(0.2, this.o.speed(here) * this.k);
      let low = Infinity, bi = -1;
      for (let i = 0; i < n; i++) {
        const x = W[i], same = !ps.length || x.p.includes(-1) ? 0.4 : Math.min(...ps.map((p) => Math.min(...x.p.map((y) => (y === p ? 0 : (y - p) % 12 === 0 ? 0.3 : Math.abs(y - p) === 1 ? 0.8 : 1.15)))));
        // Quedarse donde estaba: lo que sonó sobraba.
        let best = c0[i] + EXTRA, wh = w0[i], from = -2;
        // Llegar desde una de las cuatro anteriores, o desde donde anda el reloj.
        for (let j = i - 1; j >= Math.max(0, i - 4); j--) { if (w0[j] < 0) continue; const dt = Math.max(0.02, t - w0[j]), ex = Math.max(0.02, (x.q - W[j].q) / v), z = c0[j] + same + SKIP * (i - j - 1) + Math.min(was ? 0.3 : 0.9, 0.7 * Math.abs(Math.log2(dt / ex))); if (z < best) { best = z; wh = t; from = j; } }
        const cold = this.lastHit ? JUMP + same * 1.6 : same + Math.min(2, Math.abs(x.q - here) * 0.6); if (cold < best) { best = cold; wh = t; from = -1; }
        c1[i] = best; w1[i] = wh; src[i] = from; if (best < low) { low = best; bi = i; }
      }
      for (let i = 0; i < n; i++) c1[i] = Math.min(8, c1[i] - low);
      this.cost = c1; this.when = w1;
      if (src[bi] === -2) { this.lost++; return false; }
      const back = src[bi] >= 0 ? { q: W[src[bi]].q, t: w0[src[bi]] } : null, q = W[bi].q; this.lost = 0; this.i = bi; this.seen = q;
      this.set(t, q, was || Math.abs(q - here) > 0.45 || !this.lastHit, ps.length ? 1 : 0.7, was, back); return true;
    }
    // Solo pulso: el golpe cuenta para el lugar de la rejilla más cercano, si está cerca.
    let best = 0.24, q = -1, w = 1;
    for (const g of this.grid) { if (g.q < here - 0.5) continue; if (g.q > here + 0.5) break; const d = Math.abs(g.q - here) / (0.6 + 0.4 * g.w); if (d < best) { best = d; q = g.q; w = g.w; } }
    if (was) { q = here; w = 1; } if (q < 0) { this.lost++; return false; }
    this.lost = 0; this.seen = q; this.set(t, q, was || !this.lastHit, w, was, this.lastHit); return true;
  }
  /** Corrige lugar y velocidad. La velocidad sale de lo que tardaste entre dos puntos reconocidos; una pausa no cuenta como ir lento. */
  private set(t: number, q: number, hard: boolean, w: number, held: boolean, last: { t: number; q: number } | null) {
    const here = this.free(t);
    if (last && !held && q > last.q && t > last.t) { const r = this.time(last.q, q) / (t - last.t); if (r > this.k * 0.6 && r < this.k * 1.6) this.k = Math.max(0.5, Math.min(1.8, this.k * Math.pow(r / this.k, Math.min(0.7, this.grip * w * Math.min(1.6, (q - last.q) / 0.75))))); }
    this.q0 = hard ? q : here + (q - here) * Math.min(1, 0.75 * w + 0.15); this.t0 = t; this.lastHit = { t, q }; this.waiting = false;
  }
  /** Segundos escritos entre dos puntos. */
  private time(a: number, b: number) { let s = 0; for (let q = a; q < b - 1e-6; q += 0.25) { const d = Math.min(0.25, b - q); s += d / Math.max(0.2, this.o.speed(q)); } return s; }
}
/** «Vas igual», «8 % más lento»… */
export const paceText = (k: number) => { const p = Math.round((k - 1) * 100); return Math.abs(p) < 3 ? "a la velocidad escrita" : `${Math.abs(p)} % más ${p > 0 ? "rápido" : "lento"}`; };
