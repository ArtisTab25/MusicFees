// «Tararea y se escribe» y el Cuaderno de ideas (fase 9): de una grabación de una sola voz (canto, silbido,
// guitarra nota por nota) a notas con ritmo ajustado al compás. Todo en el teléfono, sin servicios externos:
// las notas salen de notas.ts (altura y ataques) y la tonalidad, de Krumhansl.
import type { ClipBeat, ClipNote } from "../score/model";

/** Sin el volumen automático del teléfono la toma llega baja: se lleva su pico a un nivel cómodo para el detector. */
export function normalizeTake(x: Float32Array): Float32Array {
  let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  if (p < 0.004 || p > 0.5) return x; // silencio, o ya viene fuerte
  const g = Math.min(20, 0.6 / p), out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * g;
  return out;
}

export interface RawHum { t: number; d: number; midi: number; amp: number; /** Certeza 0–1: qué tan firme se oyó la altura. */ conf?: number }
/** Tempo probable (60–180) por los ataques: el que mejor los alinea con una rejilla de corcheas. */
export function tempoFromOnsets(onsets: number[], lo = 60, hi = 180): { bpm: number; offset: number } {
  if (onsets.length < 3) return { bpm: 90, offset: onsets[0] ?? 0 };
  let best = { bpm: 90, offset: onsets[0], score: -Infinity };
  for (let bpm = lo; bpm <= hi; bpm += 1) {
    const step = 60 / bpm / 2; // corchea
    for (const o0 of onsets.slice(0, 3)) {
      let s = 0;
      for (const t of onsets) { const ph = ((t - o0) / step) % 1, d = Math.min(ph, 1 - ph); s += Math.exp(-(d * d) / 0.02); }
      // Leve preferencia por tempos medios (evita mitad y doble sin razón).
      s -= Math.abs(bpm - 100) / 400;
      if (s > best.score) best = { bpm, offset: o0, score: s };
    }
  }
  return { bpm: best.bpm, offset: best.offset };
}

const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
/** Tonalidad por perfiles de Krumhansl, pesando cada nota por su duración. */
export function keyOfHum(notes: { midi: number; d: number }[]): { pc: number; minor: boolean; conf: number } {
  const h = new Array(12).fill(0);
  for (const n of notes) h[((n.midi % 12) + 12) % 12] += n.d;
  const corr = (p: number[], r: number) => {
    const xs = h, ys = p.map((_, i) => p[(i - r + 12) % 12]);
    const mx = xs.reduce((a, b) => a + b, 0) / 12, my = ys.reduce((a, b) => a + b, 0) / 12;
    let n = 0, dx = 0, dy = 0;
    for (let i = 0; i < 12; i++) { n += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
    return dx && dy ? n / Math.sqrt(dx * dy) : 0;
  };
  let best = { pc: 0, minor: false, conf: -2 };
  for (let r = 0; r < 12; r++) for (const minor of [false, true]) { const c = corr(minor ? MIN : MAJ, r); if (c > best.conf) best = { pc: r, minor, conf: c }; }
  return best;
}

export interface QNote { start: number; len: number; midi: number }
/** Segundos → posiciones en tiempos (negras) ajustadas a la rejilla (`grid` = fracción de negra: 0.5 corchea, 0.25 semicorchea). */
export function quantize(notes: RawHum[], bpm: number, offset: number, grid = 0.5): QNote[] {
  const q = 60 / bpm, out: QNote[] = [];
  for (const n of notes) {
    const s = Math.round((n.t - offset) / q / grid) * grid + 0; // + 0: sin «menos cero»
    let e = Math.round((n.t + n.d - offset) / q / grid) * grid;
    if (e <= s) e = s + grid;
    if (s < 0) continue;
    const last = out[out.length - 1];
    if (last && s < last.start + last.len) {
      if (s <= last.start) { if (n.d > (last.len * q)) { last.midi = n.midi; } continue; }
      last.len = s - last.start;
    }
    out.push({ start: s, len: e - s, midi: n.midi });
  }
  return out;
}

const Q = 960;
const PIECES: { dur: number; dots: number; ticks: number }[] = [];
for (const d of [1, 2, 4, 8, 16, 32]) for (const dots of [1, 0]) PIECES.push({ dur: d, dots, ticks: (3840 / d) * (dots ? 1.5 : 1) });
PIECES.sort((a, b) => b.ticks - a.ticks);
/** Largo en ticks → figuras sin doble puntillo, alineadas (lo largo primero). */
export function splitTicks(ticks: number): { dur: number; dots: number }[] {
  const out: { dur: number; dots: number }[] = [];
  let left = Math.round(ticks);
  while (left >= 120) { const p = PIECES.find((x) => x.ticks <= left)!; out.push({ dur: p.dur, dots: p.dots }); left -= p.ticks; }
  return out;
}

/**
 * Notas cuantizadas → compases de ClipBeat, empezando en el tiempo `startQ` (negras) del primer compás.
 * `barQ`: largo de cada compás en negras (se repite el último). Las notas que cruzan la barra se ligan.
 */
export function toBars(notes: QNote[], barQ: number[], startQ = 0, note: (midi: number) => ClipNote = (m) => ({ pitch: m, fx: [] })): ClipBeat[][] {
  const bars: ClipBeat[][] = [];
  const lenOf = (i: number) => barQ[Math.min(i, barQ.length - 1)];
  const end = notes.reduce((m, n) => Math.max(m, n.start + n.len), 0) + startQ;
  // Eventos en ticks absolutos (desde el inicio del primer compás).
  const evs: { s: number; e: number; midi: number | null }[] = [];
  let pos = 0;
  for (const n of notes) {
    const s = Math.round((n.start + startQ) * Q), e = Math.round((n.start + n.len + startQ) * Q);
    if (s > pos) evs.push({ s: pos, e: s, midi: null });
    evs.push({ s, e, midi: n.midi }); pos = e;
  }
  let barStart = 0, bi = 0;
  while (barStart < end * Q - 1 || bi === 0) {
    const barEnd = barStart + lenOf(bi) * Q, beats: ClipBeat[] = [];
    let cur = barStart;
    for (const ev of evs) {
      const s = Math.max(ev.s, barStart), e = Math.min(ev.e, barEnd);
      if (e <= s) continue;
      if (s > cur) for (const p of splitTicks(s - cur)) beats.push({ ...p, tup: 0, notes: [] });
      splitTicks(e - s).forEach((p, k) => {
        const tied = ev.midi != null && (k > 0 || s > ev.s);
        beats.push({ ...p, tup: 0, notes: ev.midi == null ? [] : [{ ...note(ev.midi), fx: tied ? ["tie"] : [] }] });
      });
      cur = e;
    }
    if (cur < barEnd) for (const p of splitTicks(barEnd - cur)) beats.push({ ...p, tup: 0, notes: [] });
    bars.push(beats);
    barStart = barEnd; bi++;
    if (bi > 400) break;
  }
  return bars;
}

/** Todo junto: audio → notas → tempo (si no se da) → cuantizado. */
/** De notas oídas (en segundos) a notas en su ritmo, con tempo y tonalidad. */
export function fromRaw(raw: RawHum[], o: { bpm?: number; offset?: number; grid?: number } = {}) {
  const tp = o.bpm ? { bpm: o.bpm, offset: o.offset ?? 0 } : tempoFromOnsets(raw.map((n) => n.t));
  const notes = quantize(raw, tp.bpm, o.offset ?? tp.offset, o.grid ?? 0.5);
  const key = keyOfHum(raw);
  return { raw, notes, bpm: tp.bpm, offset: o.offset ?? tp.offset, key };
}

/** Evento general (acordes incluidos) en ticks absolutos. */
export interface TickEv { s: number; e: number; notes: ClipNote[] }
/**
 * Cuantiza eventos a la rejilla (`grid` en ticks: 480 corchea, 240 semicorchea, 320 tresillo de corchea) y los
 * reparte en compases de `barTicks` desde el tick 0. Lo que se encima se recorta; lo que cruza la barra se liga.
 */
export function rebuild(evs: TickEv[], barTicks: number[], grid: number): ClipBeat[][] {
  const q = (t: number) => Math.round(t / grid) * grid;
  const qs = evs.map((e) => ({ s: q(e.s), e: Math.max(q(e.e), q(e.s) + grid), notes: e.notes })).sort((a, b) => a.s - b.s);
  const merged: TickEv[] = [];
  for (const e of qs) {
    const last = merged[merged.length - 1];
    if (last && e.s === last.s) { for (const n of e.notes) if (!last.notes.some((x) => x.pitch === n.pitch && x.str === n.str && x.drum === n.drum)) last.notes.push(n); last.e = Math.max(last.e, e.e); continue; }
    if (last && e.s < last.e) last.e = e.s;
    merged.push({ ...e, notes: e.notes.slice() });
  }
  const total = barTicks.reduce((a, b) => a + b, 0);
  const out: ClipBeat[][] = [];
  let bs = 0;
  for (const L of barTicks) {
    const be = bs + L, beats: ClipBeat[] = [];
    let cur = bs;
    const rests = (a: number, b: number) => { for (const p of grid % 320 === 0 && grid !== 960 ? tripletSplit(b - a) : splitTicks(b - a).map((x) => ({ ...x, tup: 0 }))) beats.push({ ...p, notes: [] }); };
    for (const ev of merged) {
      const s = Math.max(ev.s, bs), e = Math.min(ev.e, be, total);
      if (e <= s) continue;
      if (s > cur) rests(cur, s);
      const parts = grid % 320 === 0 && grid !== 960 ? tripletSplit(e - s) : splitTicks(e - s).map((p) => ({ ...p, tup: 0 }));
      parts.forEach((p, k) => {
        const tied = k > 0 || s > ev.s;
        beats.push({ ...p, notes: ev.notes.map((n) => ({ ...n, fx: tied ? [...n.fx.filter((f) => f !== "tie"), "tie"] : n.fx.filter((f) => f !== "tie") })) });
      });
      cur = e;
    }
    if (cur < be) rests(cur, be);
    out.push(beats); bs = be;
  }
  return out;
}
/** Para rejilla de tresillos: largos en múltiplos de 320 → tresillos de corchea (o negras de tresillo). */
function tripletSplit(ticks: number): { dur: number; dots: number; tup: number }[] {
  const out: { dur: number; dots: number; tup: number }[] = [];
  let left = Math.round(ticks);
  // Lo que llena tiempos enteros va en figuras normales; el resto, en tresillos.
  const whole = Math.floor(left / 960) * 960;
  for (const p of splitTicks(whole)) out.push({ ...p, tup: 0 });
  left -= whole;
  while (left >= 320) { if (left >= 640) { out.push({ dur: 4, dots: 0, tup: 3 }); left -= 640; } else { out.push({ dur: 8, dots: 0, tup: 3 }); left -= 320; } }
  return out;
}
