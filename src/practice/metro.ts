// Metrónomo y entrenador de tempo (función 2 del plan 2): compases mixtos («3+2+2/8»), subdivisiones,
// polirritmos (3 contra 2…) y un tempo que sube solo cada N compases bien tocados. Aquí va lo puro (patrones,
// medición de toques, subida); el sonido lo pone metroPlayer.ts con Web Audio.

export interface Meter { groups: number[]; unit: number; text: string }
/** «4/4», «6/8», «3+2+2/8», «7/8» (sin grupos se agrupa de 2 y 3, como se cuenta). */
export function parseMeter(s: string): Meter | null {
  const m = /^\s*(\d{1,2}(?:\s*\+\s*\d{1,2})*)\s*\/\s*(\d{1,2})\s*$/.exec(s);
  if (!m) return null;
  const unit = +m[2];
  if (![1, 2, 4, 8, 16].includes(unit)) return null;
  let groups = m[1].split("+").map((x) => +x.trim()).filter((x) => x > 0);
  if (!groups.length || groups.reduce((a, b) => a + b, 0) > 32) return null;
  if (groups.length === 1) {
    const n = groups[0];
    // 6/8, 9/8, 12/8: grupos de 3; 5/8, 7/8, 11/8: de 2 y 3 (el 3 al final, como se acostumbra).
    if (unit >= 8 && n > 3 && n % 3 === 0) groups = Array(n / 3).fill(3);
    else if (unit >= 8 && n > 4 && n % 2 === 1) { const twos = (n - 3) / 2; groups = [...Array(twos).fill(2), 3]; }
    else groups = Array(n).fill(1);
  }
  return { groups, unit, text: groups.length > 1 && groups.some((g) => g !== groups[0]) ? `${groups.join("+")}/${unit}` : s.replace(/\s/g, "") };
}

/** Un golpe del metrónomo: dónde cae (en negras desde el inicio del compás) y qué tan fuerte. */
export interface Click { at: number; level: 0 | 1 | 2 | 3; voice: "main" | "poly" }
/** level 3 = primer tiempo, 2 = inicio de grupo, 1 = tiempo, 0 = subdivisión. */
export function barClicks(m: Meter, subdiv = 1, poly = 0): Click[] {
  const unitQ = 4 / m.unit; // duración de la unidad en negras
  const pulses = m.groups.reduce((a, b) => a + b, 0);
  const out: Click[] = [];
  // En compases de grupos (6/8, 7/8) el tiempo es el grupo y la unidad ya es la subdivisión.
  const grouped = m.groups.some((g) => g > 1);
  let at = 0;
  m.groups.forEach((g, gi) => {
    for (let k = 0; k < g; k++) {
      const level: Click["level"] = gi === 0 && k === 0 ? 3 : k === 0 ? (grouped ? 2 : 1) : 0;
      const lv: Click["level"] = !grouped && level === 0 ? 1 : level;
      out.push({ at, level: lv, voice: "main" });
      const n = grouped ? 1 : Math.max(1, subdiv);
      for (let s = 1; s < n; s++) out.push({ at: at + (unitQ * s) / n, level: 0, voice: "main" });
      at += unitQ;
    }
  });
  if (poly > 0) {
    const len = pulses * unitQ;
    for (let p = 0; p < poly; p++) out.push({ at: (len * p) / poly, level: p === 0 ? 2 : 1, voice: "poly" });
  }
  return out.sort((a, b) => a.at - b.at || (a.voice === "main" ? -1 : 1));
}
/** Largo del compás en negras. */
export const barQuarters = (m: Meter) => (m.groups.reduce((a, b) => a + b, 0) * 4) / m.unit;

/** Cómo te fue en un compás: desvío promedio (ms, + tarde), cuántos tiempos acertaste y si cuenta como «bien». */
export interface BarJudge { hits: number; expected: number; meanMs: number; spreadMs: number; good: boolean }
/**
 * `onsets` y `beats` en segundos (mismo reloj). Cada tiempo esperado toma el toque más cercano dentro de `tol`.
 * Bien = todos los tiempos con toque y desvío típico menor que `tol` / 2.
 */
export function judgeBar(onsets: number[], beats: number[], tolMs = 70): BarJudge {
  const tol = tolMs / 1000, used = new Set<number>(), d: number[] = [];
  for (const b of beats) {
    let best = -1, bd = Infinity;
    onsets.forEach((o, i) => { const x = Math.abs(o - b); if (!used.has(i) && x < bd) { bd = x; best = i; } });
    if (best >= 0 && bd <= tol) { used.add(best); d.push(onsets[best] - b); }
  }
  const mean = d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0;
  const spread = d.length ? Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length) : 0;
  return { hits: d.length, expected: beats.length, meanMs: Math.round(mean * 1000), spreadMs: Math.round(spread * 1000), good: d.length === beats.length && beats.length > 0 && Math.abs(mean) * 1000 < tolMs / 2 && spread * 1000 < tolMs / 2 };
}

/** Plan de subida: empieza en `from`, sube `step` cada `every` compases (bien tocados si `needGood`), hasta `to`. */
export interface Ramp { from: number; to: number; step: number; every: number; needGood: boolean }
export interface RampState { bpm: number; count: number }
/** Avanza un compás. Si no fue bien y se pide bien tocado, la cuenta vuelve a cero (no baja el tempo). */
export function rampStep(r: Ramp, st: RampState, good: boolean): RampState {
  if (r.needGood && !good) return { bpm: st.bpm, count: 0 };
  const count = st.count + 1;
  if (count < r.every || st.bpm >= r.to) return { bpm: st.bpm, count };
  return { bpm: Math.min(r.to, st.bpm + r.step), count: 0 };
}

/** Detector de toques sencillo: sube la energía de golpe (palmada, púa, baqueta). Devuelve tiempos en segundos. */
export class OnsetDetector {
  private prev = 0; private last = -1; private floor = 0.002; private hist: number[] = [];
  constructor(private minGap = 0.08) {}
  /** `t0` = tiempo del primer sample del bloque. */
  push(buf: Float32Array, sr: number, t0: number): number[] {
    const out: number[] = [], hop = 256;
    for (let i = 0; i + hop <= buf.length; i += hop) {
      let e = 0; for (let k = i; k < i + hop; k++) e += buf[k] * buf[k];
      e /= hop;
      this.floor = this.floor * 0.995 + e * 0.005;
      const t = t0 + i / sr;
      // Sube de golpe respecto del mínimo de los últimos ~30 ms (sirve para palmadas y para ataques más suaves).
      const dip = this.hist.length ? Math.min(...this.hist) : this.prev;
      if ((e > this.prev * 2.2 || e > dip * 5) && e > this.floor * 6 && e > 1e-4 && t - this.last > this.minGap) { out.push(t); this.last = t; }
      this.prev = e;
      this.hist.push(e); if (this.hist.length > Math.max(3, Math.round(0.03 * sr / hop))) this.hist.shift();
    }
    return out;
  }
}

/** Ataques cuando las notas se pegan unas con otras (cuerdas que siguen sonando): mira solo lo agudo, que brinca con la púa o
 *  el dedo. En bajo y guitarra ligados oye 96 % de los ataques; el de arriba, 30 %. A cambio da golpes de más. */
export class AttackDetector {
  private p = 0; private last = -1; private pk = 0; private hist: number[] = [];
  constructor(private minGap = 0.08) {}
  push(buf: Float32Array, sr: number, t0: number): number[] {
    const out: number[] = [], hop = Math.max(64, Math.round((sr * 256) / 48000)), keep = 6;
    for (let i = 0; i + hop <= buf.length; i += hop) {
      let e = 0; for (let k = i; k < i + hop; k++) { const v = buf[k] - this.p; this.p = buf[k]; e += v * v; } e /= hop;
      const t = t0 + i / sr, dip = this.hist.length ? Math.min(...this.hist) : e;
      if (e > dip * 8 && e > this.pk * 0.03 && e > 1e-8 && t - this.last > this.minGap) { out.push(t); this.last = t; }
      this.pk = Math.max(this.pk * 0.996, e); this.hist.push(e); if (this.hist.length > keep) this.hist.shift();
    }
    return out;
  }
}
