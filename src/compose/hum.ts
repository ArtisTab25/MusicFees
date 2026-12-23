// «Tararea y se escribe» y el Cuaderno de ideas (fase 9): de una grabación de una sola voz (canto, silbido,
// guitarra nota por nota) a notas con ritmo ajustado al compás. Todo en el teléfono, sin servicios externos:
// YIN para la altura (el mismo que Aprender), energía para los ataques y Krumhansl para la tonalidad.
import { yinHz, hzToMidi } from "../modules/aprende/listen";
import type { ClipBeat, ClipNote } from "../score/model";

export interface Frame { midi: number; rms: number }
/** Altura y energía cada `hop` segundos (ventana de 2048 muestras o lo que alcance para 50 Hz). */
export function pitchTrack(x: Float32Array, sr: number, hop = 0.01): Frame[] {
  const win = Math.min(2048, Math.max(1024, Math.round(sr / 25))), step = Math.max(1, Math.round(hop * sr)), out: Frame[] = [];
  const low = Math.round(sr * 0.1); // 100 ms: caben dos ciclos y medio de la nota más grave de un bajo de 5 cuerdas
  for (let i = 0; i + win <= x.length; i += step) {
    const w = x.subarray(i, i + win);
    let e = 0; for (let k = 0; k < w.length; k++) e += w[k] * w[k];
    const rms = Math.sqrt(e / w.length);
    let hz = 0;
    if (rms > 0.01) {
      hz = yinHz(w, sr, 0.15, 60, 1500);
      // Nada claro arriba de 60 Hz: puede ser el registro grave (bajo), que necesita una ventana más larga.
      if (!hz && i + low <= x.length) { hz = yinHz(x.subarray(i, i + low), sr, 0.15, 27, 70); }
      // Registro agudo (violín, flauta): con pocas muestras por ciclo se confunde de octava; se afina con más resolución.
      if (hz > 600 || !hz) { const hi = yinHz(upsample(w.subarray(0, Math.min(w.length, Math.round(sr * 0.022))), 4), sr * 4, 0.12, 590, 4500); if (hi) hz = hi; }
    }
    out.push({ midi: hz ? hzToMidi(hz) : 0, rms });
  }
  return out;
}
/** Sube `k` veces la frecuencia de muestreo con interpolación cúbica (Catmull-Rom). */
function upsample(x: Float32Array, k: number): Float32Array {
  const n = x.length, out = new Float32Array((n - 1) * k);
  for (let i = 0; i < n - 1; i++) {
    const a = x[Math.max(0, i - 1)], b = x[i], c = x[i + 1], d = x[Math.min(n - 1, i + 2)];
    for (let j = 0; j < k; j++) { const t = j / k; out[i * k + j] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
  }
  return out;
}
/** Sin el volumen automático del teléfono la toma llega baja: se lleva su pico a un nivel cómodo para el detector. */
export function normalizeTake(x: Float32Array): Float32Array {
  let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  if (p < 0.004 || p > 0.5) return x; // silencio, o ya viene fuerte
  const g = Math.min(20, 0.6 / p), out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * g;
  return out;
}

export interface RawHum { t: number; d: number; midi: number; amp: number; /** Certeza 0–1: qué tan firme se oyó la altura. */ conf?: number }
/**
 * Cuadros → notas. Una nota es un tramo con altura estable; termina en silencio, cuando la altura se mueve
 * más de 0,7 semitonos por al menos 4 cuadros, o con un ataque nuevo (la energía sube de golpe tras bajar).
 */
export function segmentNotes(fr: Frame[], hop = 0.01, minDur = 0.07): RawHum[] {
  const out: RawHum[] = [];
  let cur: { s: number; ps: number[]; amp: number } | null = null;
  const close = (end: number) => {
    if (!cur) return;
    const d = (end - cur.s) * hop;
    if (d >= minDur && cur.ps.length) {
      const ps = cur.ps.slice().sort((a, b) => a - b), med = ps[ps.length >> 1];
      const firm = cur.ps.filter((p) => Math.abs(p - med) < 0.35).length / cur.ps.length;
      out.push({ t: cur.s * hop, d, midi: Math.round(med), amp: cur.amp, conf: firm * Math.min(1, d / 0.12) });
    }
    cur = null;
  };
  let dip = Infinity;
  for (let i = 0; i < fr.length; i++) {
    const f = fr[i];
    if (!f.midi) { close(i); dip = Math.min(dip, f.rms); continue; }
    if (!cur) { cur = { s: i, ps: [f.midi], amp: f.rms }; dip = f.rms; continue; }
    const ref = median(cur.ps.slice(-8));
    // ¿Cambió la altura de forma sostenida?
    let moved = Math.abs(f.midi - ref) > 0.7;
    if (moved) for (let k = 1; k < 4 && i + k < fr.length; k++) if (!fr[i + k].midi || Math.abs(fr[i + k].midi - ref) <= 0.7) { moved = false; break; }
    // ¿Ataque nuevo en la misma altura? (palabra nueva, púa)
    const prev = fr[i - 1]?.rms ?? 0;
    dip = Math.min(dip, prev);
    const attack = f.rms > dip * 2.2 && f.rms > prev * 1.6 && (i - cur.s) * hop > minDur;
    if (moved || attack) { close(i); cur = { s: i, ps: [f.midi], amp: f.rms }; dip = f.rms; continue; }
    cur.ps.push(f.midi); cur.amp = Math.max(cur.amp, f.rms);
    if (f.rms > dip * 1.2) dip = Math.min(dip * 1.05, f.rms);
  }
  close(fr.length);
  return out;
}
const median = (v: number[]) => { const s = v.slice().sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };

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
    const s = Math.round((n.t - offset) / q / grid) * grid;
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
export function transcribeHum(x: Float32Array, sr: number, o: { bpm?: number; offset?: number; grid?: number } = {}) {
  const raw = segmentNotes(pitchTrack(normalizeTake(x), sr));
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
