// De lo que oyó el micrófono a compases escritos (fase 13). Puro: sin DOM ni alphaTab, se prueba en Node.
// Entra una lista de notas en segundos (de YIN o de Basic Pitch); sale el ritmo ajustado (con tresillos), el
// compás probable, la dinámica y las notas dudosas.
import type { ClipBeat, ClipNote } from "../score/model";
import type { RawHum } from "./hum";

export interface Heard { s: number; e: number; p: number; /** fuerza relativa */ a: number; /** certeza 0–1 */ c?: number }
/** Golpe: una nota o un acorde que empieza junto. Tiempos en segundos. */
export interface Hit { s: number; e: number; ps: number[]; a: number; doubt: boolean }
export const fromHum = (raw: RawHum[]): Heard[] => raw.map((n) => ({ s: n.t, e: n.t + n.d, p: n.midi, a: n.amp, c: n.conf }));

const median = (v: number[]) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** Quita lo que no se tocó: notas demasiado cortas o débiles y armónicos que suenan encima de una nota más fuerte. */
export function clean(ns: Heard[], o: { lo?: number; hi?: number; minDur?: number } = {}): Heard[] {
  const amp = median(ns.map((n) => n.a)), minDur = o.minDur ?? 0.06;
  const list = ns.filter((n) => n.e - n.s >= minDur && n.a >= amp * 0.28);
  return list.filter((n) => {
    if (o.lo != null && n.p < o.lo - 12) return false;
    if (o.hi != null && n.p > o.hi + 12) return false;
    // Armónico 2.º, 3.º o 4.º de una nota que suena al mismo tiempo, empieza a la vez o después y es más débil.
    return !list.some((m) => m !== n && [12, 19, 24].includes(n.p - m.p) && m.s <= n.s + 0.03 && m.e > n.s + 0.03 && n.a < m.a * 0.72 && n.e - n.s < (m.e - m.s) * 0.95);
  });
}
/**
 * Fuera lo que no se tocó sino que estaba en el cuarto: zumbido de la corriente, ventilador, calle. Una nota de verdad
 * se levanta, en su propia frecuencia, sobre lo que esa frecuencia suena el resto de la toma.
 */
export function overNoise(ns: Heard[], x: Float32Array, sr: number): Heard[] {
  const W = Math.round(sr * 0.12), n = Math.floor(x.length / W); if (n < 8) return ns;
  const power = (from: number, hz: number) => { const k = 2 * Math.cos((2 * Math.PI * hz) / sr); let a = 0, b = 0; for (let i = 0; i < W; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W), v = (x[from + i] ?? 0) * h + k * a - b; b = a; a = v; } return a * a + b * b - k * a * b; };
  const floor = new Map<number, number>();
  const base = (p: number, hz: number) => { let v = floor.get(p); if (v == null) { const l: number[] = []; for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 90))) l.push(power(i * W, hz)); l.sort((a, b) => a - b); v = l[Math.floor(l.length * 0.3)]; floor.set(p, v); } return v; };
  // Toma de una sola nota repetida (un pedal, un riff de una cuerda): esa nota suena casi siempre y parecería fondo. Se
  // distingue porque sube y baja con cada golpe; el zumbido es parejo.
  const cnt = new Map<number, number>(); for (const m of ns) cnt.set(m.p, (cnt.get(m.p) ?? 0) + 1); const top = [...cnt].sort((q, w) => w[1] - q[1])[0], beats = (p: number) => { const hz = 440 * 2 ** ((p - 69) / 12), l = Array.from({ length: n }, (_, i) => power(i * W, hz)).sort((q, w) => q - w); return l[Math.floor(n * 0.85)] > l[Math.floor(n * 0.15)] * 6; }, one = top && top[1] >= 4 && top[1] >= ns.length * 0.6 && beats(top[0]) ? top[0] : -1;
  return ns.filter((m) => {
    if (m.p > 57 || m.p === one) return true; // el zumbido vive abajo; arriba ya lo separa el detector
    const hz = 440 * 2 ** ((m.p - 69) / 12), at = Math.max(0, Math.round(m.s * sr));
    const up = (k: number, by: number) => power(at, hz * k) > base(m.p + Math.round(12 * Math.log2(k)), hz * k) * by;
    // Una cuerda, una voz o un metal graves traen armónicos; el zumbido, no.
    if (m.p <= 50) return [2, 3, 4, 5].filter((k) => up(k, 12)).length >= 2 && (up(1, 5) || up(2, 25));
    return up(1, 8) || up(2, 12);
  });
}
/** Quita el fondo grave parejo (zumbido) antes de buscar alturas. Si abajo hay notas de verdad, no toca nada. */
export function dehum(x: Float32Array, sr: number): Float32Array {
  const lp = Math.exp((-2 * Math.PI * 95) / sr), W = Math.round(sr * 0.05), en: number[] = []; let a = 0, b = 0, s = 0;
  for (let i = 0; i < x.length; i++) { a = a * lp + x[i] * (1 - lp); b = b * lp + a * (1 - lp); s += b * b; if ((i + 1) % W === 0) { en.push(s / W); s = 0; } }
  const l = en.slice().sort((p, q) => p - q), at = (k: number) => l[Math.floor((l.length - 1) * k)] ?? 0;
  if (l.length < 20 || at(0.9) > at(0.2) * 16) return x;
  // Pasa altas de segundo orden, dos veces, en 105 Hz.
  let y = x; const w0 = (2 * Math.PI * 105) / sr, al = Math.sin(w0) / 1.414, c = Math.cos(w0), A = 1 + al, k0 = (1 + c) / 2 / A, k1 = -(1 + c) / A, a1 = (-2 * c) / A, a2 = (1 - al) / A;
  for (let r = 0; r < 2; r++) { const o = new Float32Array(y.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = k0 * y[i] + k1 * x1 + k0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; o[i] = v; } y = o; }
  return y;
}
/** Junta en un golpe los ataques de un mismo rasgueo. `mono`: se queda con la más fuerte (melodía o bajo). */
export function hits(ns: Heard[], o: { mono?: boolean; win?: number } = {}): Hit[] {
  const win = o.win ?? 0.06, out: (Hit & { c: number; last: number })[] = [];
  for (const n of ns.slice().sort((a, b) => a.s - b.s)) {
    const g = out[out.length - 1];
    if (g && n.s - g.s <= win * 1.6 && n.s - g.last <= win) {
      if (o.mono) { if (n.a > g.a) { g.ps = [n.p]; g.a = n.a; g.e = n.e; g.c = n.c ?? 1; } g.last = n.s; continue; }
      if (!g.ps.includes(n.p)) g.ps.push(n.p);
      g.e = Math.max(g.e, n.e); g.a = Math.max(g.a, n.a); g.c = Math.min(g.c, n.c ?? 1); g.last = n.s; continue;
    }
    out.push({ s: n.s, e: n.e, ps: [n.p], a: n.a, doubt: false, c: n.c ?? 1, last: n.s });
  }
  const amp = median(out.map((g) => g.a));
  return out.map(({ s, e, ps, a, c }) => ({ s, e, ps: ps.sort((x, y) => x - y), a, doubt: c < 0.55 || a < amp * 0.4 || e - s < 0.08 }));
}

// ---------------------------------------------------------------- pulso y compás
/**
 * Pulso (negra) y primer tiempo por los ataques. Un pulso rápido tiene la rejilla tan cerrada que cualquier cosa
 * «cuadra»: a cada rejilla se le descuenta lo que cuadraría por casualidad, y así compiten parejo. (Con las tomas reales
 * de guitarra, sin este descuento todas salían entre 134 y 178.) `conf`: 0 = sin pulso claro, 1 = de máquina.
 */
export function findTempo(h: Hit[], lo = 60, hi = 180): { bpm: number; offset: number; conf: number } {
  const on = h.map((x) => x.s);
  if (on.length < 3) return { bpm: 90, offset: on[0] ?? 0, conf: 0 };
  const w = h.map((x) => Math.min(1.5, Math.max(0.3, x.e - x.s) + 0.4)), W = w.reduce((a, b) => a + b, 0), SIG = 0.028;
  const fit = (q: number, o0: number, d: number) => {
    let s = 0; for (let i = 0; i < on.length; i++) { const x = ((on[i] - o0) / q) * d, e = ((x - Math.round(x)) / d) * q; s += w[i] * Math.exp(-(e * e) / (2 * SIG * SIG)); }
    const luck = Math.min(0.95, (2.5066 * SIG * d) / q); return (s / W - luck) / (1 - luck);
  };
  const score = (bpm: number, o0: number) => { const q = 60 / bpm, grid = Math.max(fit(q, o0, 2), fit(q, o0, 3) - 0.02, fit(q, o0, 4) - 0.05); return [grid * 0.78 + fit(q, o0, 1) * 0.22 - Math.abs(Math.log2(bpm / 98)) * 0.15, grid]; };
  let best = { bpm: 90, offset: on[0], score: -Infinity, conf: 0 };
  const starts = on.slice(0, 6);
  for (let bpm = lo; bpm <= hi; bpm += 0.5) for (const o0 of starts) { const [s, g] = score(bpm, o0); if (s > best.score) best = { bpm, offset: o0, score: s, conf: g }; }
  for (let bpm = best.bpm - 0.4; bpm <= best.bpm + 0.4; bpm += 0.1) { const [s, g] = score(bpm, best.offset); if (s > best.score) best = { ...best, bpm, score: s, conf: g }; }
  // El primer tiempo es la primera nota: si el mejor ancla fue una posterior, se regresa por pulsos enteros.
  const q = 60 / best.bpm, offset = best.offset - Math.max(0, Math.floor((best.offset - on[0]) / q + 0.13)) * q;
  return { bpm: Math.round(best.bpm), offset, conf: Math.max(0, best.conf) };
}
/**
 * Tocar sin clic: el pulso se estira y se encoge. Se siguen los tiempos uno por uno (los que caen en ataques y no
 * brincan de tempo) y la toma se lleva a un pulso parejo, para que el ritmo se escriba como se sintió.
 * `drift`: cuánto llegó a moverse el pulso (0,1 = 10 %).
 */
export function steady<N extends { s: number; e: number }>(ns: N[], bpm: number, offset: number): { ns: N[]; offset: number; drift: number } {
  const same = { ns, offset, drift: 0 }, on = [...new Set(ns.map((n) => n.s))].sort((a, b) => a - b); if (on.length < 8) return same;
  const F = 100, q = (60 / bpm) * F, t0 = Math.min(offset, on[0]), N = Math.ceil((on[on.length - 1] - t0) * F + q * 1.5), o = new Float32Array(N + 1);
  for (const n of ns) { const c = (n.s - t0) * F, w = Math.min(1.4, 0.5 + (n.e - n.s)); for (let k = Math.max(0, Math.floor(c - 8)); k <= Math.min(N, c + 8); k++) o[k] = Math.max(o[k], w * Math.exp(-((k - c) ** 2) / 18)); }
  const D = new Float32Array(N + 1), P = new Int32Array(N + 1).fill(-1), a = Math.round(q * 0.72), z = Math.round(q * 1.4), start = Math.round((offset - t0) * F);
  for (let k = 0; k <= N; k++) {
    let b = Math.abs(k - start) <= 3 ? 0.5 : -1e6, p = -1;
    for (let j = k - z; j <= k - a; j++) if (j >= 0 && D[j] > -1e5) { const v = D[j] - 26 * Math.log2((k - j) / q) ** 2; if (v > b) { b = v; p = j; } }
    D[k] = b + o[k]; P[k] = p;
  }
  let k = N; for (let j = Math.max(0, N - z); j <= N; j++) if (D[j] > D[k]) k = j;
  const beats: number[] = []; for (; k >= 0; k = P[k]) beats.unshift(t0 + k / F); if (beats.length < 5) return same;
  // Un solo tiempo movido es de los dedos, no del pulso: se suaviza con sus vecinos.
  const sm = beats.map((_, i) => { let s = 0, w = 0; for (let j = Math.max(0, i - 3); j <= Math.min(beats.length - 1, i + 3); j++) { const g = 4 - Math.abs(i - j); s += g * (beats[j] - (j - i) * (60 / bpm)); w += g; } return s / w; });
  const Q = 60 / bpm, at = (t: number) => { let i = 0; while (i < sm.length - 2 && t >= sm[i + 1]) i++; return offset + (i + (t - sm[i]) / Math.max(0.05, sm[i + 1] - sm[i])) * Q; };
  const iv = sm.slice(1).map((t, i) => t - sm[i]); let drift = 0; for (let i = 0; i + 4 <= iv.length; i++) drift = Math.max(drift, Math.abs((iv[i] + iv[i + 1] + iv[i + 2] + iv[i + 3]) / 4 / Q - 1));
  return { ns: ns.map((n) => { const s = at(n.s); return { ...n, s, e: Math.max(s + 0.03, at(n.e)) }; }), offset, drift };
}
export interface MeterGuess { ts: string; /** negras */ q: number; /** negras desde el primer ataque hasta el primer tiempo fuerte */ up: number; score: number }
const METERS: [string, number, number][] = [["4/4", 4, 0], ["3/4", 3, -0.02], ["6/8", 3, -0.03], ["2/4", 2, -0.12], ["5/4", 5, -0.08], ["7/8", 3.5, -0.08], ["12/8", 6, -0.14]];
/**
 * Compás probable: el largo que mejor repite el patrón (ritmo y alturas) y que pone lo largo, lo fuerte y los
 * graves en el primer tiempo. Devuelve las opciones de mejor a peor; la app muestra las dos primeras.
 */
export function findMeter(h: Hit[], bpm: number, offset: number): MeterGuess[] {
  if (h.length < 4) return [{ ts: "4/4", q: 4, up: 0, score: 0 }];
  const q = 60 / bpm, xs = h.map((x) => Math.round(((x.s - offset) / q) * 2) / 2), base = xs[0];
  const len = h.map((x, i) => Math.min(4, (h[i + 1]?.s ?? x.e) - x.s) / q), am = median(h.map((x) => x.a)) || 1;
  const lows = h.map((x) => x.ps[0]), lo = median(lows);
  const sal = h.map((x, i) => 0.55 * Math.min(1, len[i] / 2) + 0.5 * Math.min(1.6, x.a / am) + (x.ps[0] < lo - 4 ? 0.35 : 0) + (x.ps.length > 1 && i && x.ps.join() !== h[i - 1].ps.join() ? 0.3 : 0));
  const total = xs[xs.length - 1] - base, at = new Map<number, number>(); xs.forEach((x, i) => at.set(Math.round((x - base) * 2), i));
  const cells = Math.round(total * 2) + 1, mean = sal.reduce((a, b) => a + b, 0) / cells;
  const out: MeterGuess[] = [];
  for (const [ts, L, prior] of METERS) {
    const n = Math.round(L * 2);
    // Repetición a un compás de distancia: mismos ataques y, si coinciden, misma nota.
    let rep = 0, cnt = 0;
    for (let k = 0; k + n < cells; k++) { const a = at.get(k), b = at.get(k + n); if (a == null && b == null) continue; cnt++; if (a != null && b != null) rep += 0.6 + (h[a].ps.join() === h[b].ps.join() ? 0.4 : 0); }
    const r = cnt ? rep / cnt : 0;
    let best = { up: 0, s: -Infinity };
    for (let ph = 0; ph < n; ph++) {
      let s = 0, c = 0, mid = 0, m = 0;
      for (let k = ph; k < cells; k += n) { const i = at.get(k); s += i == null ? 0 : sal[i]; c++; }
      if (!c) continue;
      // 6/8 y 3/4 miden lo mismo: decide dónde cae el segundo apoyo (a la mitad, o en los tiempos 2 y 3).
      for (let k = ph - n; k < cells; k += n) for (const [d, g] of ts === "6/8" || ts === "12/8" ? [[3, 1], [2, -0.8], [4, -0.8]] : ts === "3/4" ? [[2, 0.8], [4, 0.8], [3, -1]] : L === 4 ? [[4, 1]] : []) { const i = at.get(k + d); m++; if (i != null) mid += g * sal[i]; }
      const v = s / c - mean + (m ? 0.35 * (mid / m) * (L === 4 ? 1 : 2) : 0) - (ph ? 0.12 : 0);
      if (v > best.s) best = { up: ph / 2, s: v };
    }
    const bars = total / L;
    out.push({ ts, q: L, up: best.up, score: best.s * 0.7 + r * 0.9 + prior - (bars < 1.5 ? 0.3 : 0) });
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- ritmo
export type Fine = "auto" | 1 | 0.5 | 0.25 | "tri";
/** Golpe ya ajustado. Tiempos en ticks (960 = negra) desde el primer tiempo de la toma. */
export interface QHit { s: number; e: number; ps: number[]; a: number; doubt: boolean }
export interface Rhythm { hits: QHit[]; /** Subdivisión de cada negra: 3 y 6 son tresillos. */ div: number[] }
const T = 960;
/**
 * Ajusta los golpes al pulso eligiendo, negra por negra, la subdivisión más sencilla que explique lo tocado.
 * `compound`: compases de octavos (6/8, 7/8…): ahí la corchea ya es la parte natural y no se buscan tresillos.
 */
export function fitRhythm(h: Hit[], bpm: number, offset: number, fine: Fine = "auto", compound = false): Rhythm {
  const q = 60 / bpm, pos = h.map((x) => (x.s - offset) / q);
  const divs = fine === "auto" ? (compound ? [1, 2, 4] : [1, 2, 3, 4, 6]) : fine === "tri" ? [1, 3] : [1 / Number(fine)];
  const cost: Record<number, number> = { 1: 0, 2: 0.002, 3: 0.0055, 4: 0.0045, 6: 0.02 };
  const n = Math.max(1, Math.ceil(Math.max(0, ...h.map((x) => (x.e - offset) / q))) + 1), div: number[] = [];
  const parts = Array.from({ length: n }, (_, k) => pos.filter((x) => x >= k - 0.13 && x < k + 0.87).map((x) => x - k));
  const choose = () => parts.map((f) => {
    let best = divs[0], bc = Infinity;
    for (const d of divs) {
      let c = cost[d] ?? 0; const used = new Set<number>();
      for (const x of f) { const s = Math.round(x * d), er = x - s / d; c += er * er; if (used.has(s)) c += 0.06; used.add(s); }
      if (c < bc - 1e-9) { bc = c; best = d; }
    }
    return best;
  });
  div.push(...choose());
  // Segunda vuelta: una frase con aire de tresillo (blues, bolero) lo mantiene; una recta no lo mete por un error de dedo.
  if (fine === "auto" && !compound) {
    const tr = div.filter((d) => d === 3).length, st = div.filter((d) => d === 4).length + div.filter((d, k) => d === 2 && parts[k].length > 1).length;
    if (tr + st >= 3) { if (tr > st) { cost[3] = 0.001; cost[2] = 0.006; cost[4] = 0.012; } else if (tr * 3 < st) cost[3] = 0.009; div.splice(0, n, ...choose()); }
  }
  const snap = (x: number) => { let k = Math.floor(x + 0.13); if (k < 0) return Math.round(x) * T; k = Math.min(k, n - 1); return Math.round((k + Math.max(0, Math.round((x - k) * div[k])) / div[k]) * T); };
  const out: QHit[] = [];
  h.forEach((x, i) => {
    const s = snap(pos[i]); if (s < 0) return;
    const last = out[out.length - 1];
    if (last && s <= last.s) { if (x.a > last.a && x.ps.length >= last.ps.length) { last.ps = x.ps; last.a = x.a; } return; }
    if (last && last.e > s) last.e = s;
    const kE = (x.e - offset) / q, next = pos[i + 1], gap = next == null ? 9 : next - kE;
    // Si el hueco hasta la siguiente nota es chico, no es un silencio: la nota llega hasta ella.
    let e = next != null && gap < Math.max(0.3, (next - pos[i]) * 0.3) ? snap(next) : snap(kE);
    const min = T / (div[Math.min(n - 1, Math.floor(s / T))] || 1);
    if (e < s + min) e = s + min;
    out.push({ s, e, ps: x.ps, a: x.a, doubt: x.doubt });
  });
  for (let i = 0; i + 1 < out.length; i++) if (out[i].e > out[i + 1].s) out[i].e = out[i + 1].s;
  return { hits: out, div };
}

/**
 * Con clic: cuánto va corrida toda la toma respecto al pulso (latencia sin calibrar, o tocar siempre un poco atrás).
 * Devuelve segundos que hay que sumarle al primer tiempo; hasta un tercio de negra, y solo si de verdad cuadra mejor.
 */
export function phase(h: Hit[], bpm: number, offset: number): number {
  if (h.length < 4) return 0;
  const q = 60 / bpm, pos = h.map((x) => (x.s - offset) / q);
  const cost = (d: number) => {
    let c = 0;
    for (const x of pos) { const y = x - d; let m = 1; for (const [k, w] of [[1, 0], [2, 0.004], [4, 0.009], [3, 0.012]]) { const e = y - Math.round(y * k) / k; m = Math.min(m, e * e + w); } c += m; }
    return c / pos.length + 0.02 * d * d;
  };
  let best = 0, bc = cost(0) - 0.0025;
  for (let d = -0.2; d <= 0.36; d += 0.01) { const c = cost(d); if (c < bc) { bc = c; best = d; } }
  return best * q;
}

// ---------------------------------------------------------------- dinámica
/** Matiz (0 ppp … 7 fff) por la fuerza de cada golpe, relativo a la toma. Una toma pareja sale toda igual. */
export function dynamics(h: { a: number }[], center = 5): { dyn: number; accent: boolean }[] {
  const db = h.map((x) => 20 * Math.log10(Math.max(1e-4, x.a))), mid = median(db);
  let cur = 0;
  return db.map((v, i) => {
    const near = median(db.slice(Math.max(0, i - 2), i + 3)) - mid;
    // Cada 5 dB es un matiz, y cambia solo si se pasa claramente (evita una marca en cada nota).
    if (Math.abs(near - cur * 5) > 3.6) cur = Math.round(near / 5);
    return { dyn: Math.max(2, Math.min(7, center + cur)), accent: v - mid - near > 5.5 };
  });
}

// ---------------------------------------------------------------- escritura
const FIG: [number, number, number, number][] = [[3840, 1, 0, 0], [2880, 2, 1, 0], [1920, 2, 0, 0], [1440, 4, 1, 0], [960, 4, 0, 0], [720, 8, 1, 0], [480, 8, 0, 0], [240, 16, 0, 0], [120, 32, 0, 0]];
/** Quintillo dentro de un tiempo: cinco semicorcheas en el lugar de cuatro. */
const QUI: [number, number, number, number][] = [[768, 4, 0, 5], [576, 8, 1, 5], [384, 8, 0, 5], [192, 16, 0, 5]];
const TRI: [number, number, number, number][] = [[640, 4, 0, 3], [320, 8, 0, 3], [160, 16, 0, 3]];
/** Parte un tramo en figuras legibles: respeta los tiempos del compás y no mezcla tresillos con binarias. */
export function figures(from: number, to: number, barStart: number, tri: (beat: number) => boolean | 5, beatT = T): { ticks: number; dur: number; dots: number; tup: number }[] {
  const out: { ticks: number; dur: number; dots: number; tup: number }[] = [];
  let p = from;
  while (to - p >= 100) {
    const k = Math.floor(p / T), nextQ = (k + 1) * T, end = Math.min(to, nextQ);
    if (tri(k) && !(p === k * T && end === nextQ)) {
      const f = (tri(k) === 5 ? QUI : TRI).find((x) => x[0] <= end - p); if (!f) break;
      out.push({ ticks: f[0], dur: f[1], dots: f[2], tup: f[3] }); p += f[0]; continue;
    }
    // Tramo binario: hasta donde no estorbe un tresillo.
    let lim = p === k * T && tri(k) ? nextQ : end;
    while (lim < to && lim % T === 0 && !tri(lim / T)) lim = Math.min(to, lim + T);
    const inBar = p - barStart, off = inBar % beatT, left = lim - p, toBeat = beatT - off;
    const f = FIG.find(([t]) => t <= left && (off === 0 ? t !== 720 || left < beatT : t <= toBeat || (beatT === T && off === 480 && t === 960 && left === 960)));
    if (!f) break;
    out.push({ ticks: f[0], dur: f[1], dots: f[2], tup: f[3] }); p += f[0];
  }
  return out;
}
export interface WriteOpts {
  /** Largo de cada compás en ticks desde el primero (se repite el último). */
  bars: number[];
  /** Cómo se escribe cada golpe (alturas, cuerdas, percusión). */
  notes: (h: QHit, i: number) => ClipNote[];
  dyn?: { dyn: number; accent: boolean }[];
  /** Compases que hay que llenar aunque la toma acabe antes. */
  min?: number; max?: number;
}
export interface Written { bars: ClipBeat[][]; /** Tiempos dudosos: compás (desde 0) e índice. */ doubts: { b: number; i: number }[] }
export function writeBars(r: Rhythm, o: WriteOpts): Written {
  const end = Math.max(0, ...r.hits.map((h) => h.e)), bars: ClipBeat[][] = [], doubts: { b: number; i: number }[] = [];
  const tri = (k: number) => (r.div[k] === 5 ? 5 : r.div[k] === 3 || r.div[k] === 6);
  let bs = 0;
  for (let b = 0; b < (o.max ?? 400) && (bs < end - 1 || b < (o.min ?? 1)); b++) {
    const L = o.bars[Math.min(b, o.bars.length - 1)], be = bs + L, beats: ClipBeat[] = [];
    const beatT = L % 1440 === 0 && L % 1920 !== 0 && L !== 2880 ? 1440 : T;
    let p = bs;
    const rest = (to: number) => { for (const f of figures(p, to, bs, tri, beatT)) beats.push({ dur: f.dur, dots: f.dots, tup: f.tup, notes: [] }); p = to; };
    r.hits.forEach((h, i) => {
      const s = Math.max(h.s, bs), e = Math.min(h.e, be);
      if (e - s < 100) return;
      if (s > p) rest(s);
      const dy = o.dyn?.[i], ns = o.notes(h, i);
      figures(s, e, bs, tri, beatT).forEach((f, k) => {
        const tied = k > 0 || s > h.s;
        if (!tied && h.doubt) doubts.push({ b, i: beats.length });
        beats.push({ dur: f.dur, dots: f.dots, tup: f.tup, ...(dy ? { dyn: dy.dyn } : {}), notes: ns.map((n) => ({ ...n, fx: [...n.fx, ...(tied ? ["tie" as const] : dy?.accent ? ["accent" as const] : [])] })) });
      });
      p = e;
    });
    if (p < be) rest(be);
    bars.push(beats); bs = be;
  }
  return { bars, doubts };
}

// ---------------------------------------------------------------- golpes sin altura
/** Ataques de palmas, rasgueos apagados o golpes en la caja: por la subida de energía, sin buscar altura. */
export function strikes(x: Float32Array, sr: number, soft = 1, join = 1): Heard[] {
  const hop = Math.round(sr * 0.005), n = Math.floor(x.length / hop), en = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k++) { const d = x[k] - (x[k - 1] ?? 0) * 0.9; s += d * d; } en[i] = Math.sqrt(s / hop); }
  let peak = 0; for (const v of en) peak = Math.max(peak, v);
  if (peak < 0.002) return [];
  const floor = Array.from(en).sort((a, b) => a - b)[Math.floor(n * 0.2)], out: Heard[] = [];
  let last = -99;
  for (let i = 3; i < n - 2; i++) {
    const before = (en[i - 1] + en[i - 2] + en[i - 3]) / 3, now = Math.max(en[i], en[i + 1]);
    if (i - last < 14 * Math.min(1.5, Math.max(0.6, join)) || now < Math.max(peak * 0.07, floor * 4) * soft || now < before * (1 + 1.2 * join)) continue;
    let a = 0, j = i; for (; j < Math.min(n, i + 6); j++) a = Math.max(a, en[j]);
    while (j < n && en[j] > a * 0.12 && j - i < 200) j++;
    out.push({ s: (i * hop) / sr, e: (j * hop) / sr, p: 60, a, c: 1 }); last = i;
  }
  return out;
}
/**
 * El modelo de acordes a veces corta una nota que sigue sonando y la da como otra. Si en el audio no hubo un
 * ataque en ese momento y la misma altura venía sonando, es la misma nota.
 */
export function fuse(ns: Heard[], attacks: number[]): Heard[] {
  const near = (t: number) => attacks.some((a) => Math.abs(a - t) < 0.07), out: Heard[] = [];
  for (const n of ns.slice().sort((a, b) => a.s - b.s)) {
    const prev = [...out].reverse().find((m) => m.p === n.p);
    if (prev && n.s - prev.e < 0.3 && !near(n.s)) { prev.e = Math.max(prev.e, n.e); continue; }
    // Nota suelta sin ataque, metida en un acorde que ya sonaba: resonancia.
    const last = out[out.length - 1];
    if (last && !near(n.s) && n.s - last.s < 0.5 && out.some((m) => m.s > n.s - 0.6 && m.e > n.s - 0.1 && (n.p - m.p) % 12 === 0)) continue;
    out.push({ ...n });
  }
  return out;
}
