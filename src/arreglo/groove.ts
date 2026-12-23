// Copiar el groove (15): dónde cae cada golpe, qué tan fuerte y qué tan «atrás» van las corcheas; de una pista o de una
// grabación. El reproductor no corre notas por milisegundos: el atraso se escribe como swing.
import { kindOf, voiceIdsIn, type Op } from "../score/model";
import type { Heard } from "../compose/captura";
import { barLen, lens, read, readAll, sum, write, type Ev, type Score } from "./base";

export interface Groove { /** ticks de cada paso */ step: number; bar: number; /** 0–1: en cuántos compases hay golpe en cada paso */ on: number[]; /** matiz medio de cada paso (0–7) */ dyn: number[]; /** 0 parejo, 2 corcheas en tresillo, 1 semicorcheas en tresillo */ feel: number; hits: number; bars: number }
const build = (evs: { s: number; dyn: number }[], bar: number, bars: number, step: number, feel: number): Groove => { const n = Math.round(bar / step), on = new Array(n).fill(0), dy = new Array(n).fill(0); for (const x of evs) { const i = Math.round((x.s % bar) / step) % n; on[i]++; dy[i] += x.dyn; } return { step, bar, on: on.map((v) => Math.min(1, v / bars)), dyn: dy.map((v, i) => (on[i] ? v / on[i] : 0)), feel, hits: evs.length, bars }; };
export function fromTrack(sc: Score, t: number, a: number, z: number): Groove | null {
  const bar = barLen(sc, a), bs: number[] = []; for (let b = a; b <= z; b++) if (barLen(sc, b) === bar) bs.push(b);
  const evs = bs.flatMap((b, i) => readAll(sc, t, b, b).map((x) => ({ s: x.s + i * bar, dyn: x.dyn ?? 5 }))); if (evs.length < 3) return null;
  const playing = new Set(evs.map((x) => Math.floor(x.s / bar))).size, tri = evs.filter((x) => x.s % 320 === 0 && x.s % 480).length > evs.length * 0.15;
  const g = build(evs, bar, playing, tri ? 320 : 240, Number(sc.masterBars[a].tripletFeel) || 0); return g;
}
/** De una grabación ya medida (golpes en segundos). Mide el swing por dónde cae la corchea débil. */
export function fromAudio(h: Heard[], bpm: number, offset: number, bar: number): Groove | null {
  const q = 60 / bpm, pos = h.map((x) => ({ x: (x.s - offset) / q, a: x.a })).filter((p) => p.x > -0.1); if (pos.length < 4) return null;
  const off = pos.map((p) => p.x - Math.floor(p.x + 0.12)).filter((f) => f > 0.36 && f < 0.8), late = off.length ? off.slice().sort((a, b) => a - b)[Math.floor(off.length / 2)] : 0.5, six = pos.some((p) => { const f = p.x - Math.floor(p.x + 0.12); return f > 0.18 && f < 0.34; });
  const feel = off.length >= 3 && late > 0.58 && late < 0.72 && !six ? 2 : 0, med = pos.map((p) => p.a).sort((a, b) => a - b)[Math.floor(pos.length / 2)] || 1;
  const evs = pos.map((p) => { const k = Math.floor(p.x + 0.12); let f = p.x - k; if (feel && f > 0.36) f = f < 0.85 ? 0.5 : 1; return { s: Math.max(0, Math.round((k + f) * 4) * 240), dyn: Math.max(2, Math.min(7, 5 + Math.round((20 * Math.log10(Math.max(1e-4, p.a / med))) / 5))) }; });
  return build(evs, bar, Math.max(1, Math.ceil((Math.max(...evs.map((e) => e.s)) + 1) / bar)), 240, feel);
}
/** Lleva el groove a otra pista. `rhythm`: también se copian los ataques (las notas de la pista, con el ritmo de la otra). */
export function apply(sc: Score, t: number, a: number, z: number, g: Groove, o: { dyn: boolean; feel: boolean; rhythm: boolean }): Op[] {
  const ops: Op[] = [], hit = g.dyn.filter((_, i) => g.on[i] > 0), mean = sum(hit) / Math.max(1, hit.length), drums = kindOf(sc.tracks[t]) === "drums";
  for (const v of o.dyn || o.rhythm ? voiceIdsIn(sc.tracks[t], a, z) : []) {
    const evs = read(sc, t, a, z, v); if (!evs.length) continue; const L = lens(sc, a, z), base = evs.reduce((s, x) => s + (x.dyn ?? 5), 0) / evs.length; let out: Ev[] = evs, p = 0;
    if (o.rhythm && !drums) { out = []; L.forEach((len) => { const on: number[] = []; if (len === g.bar) g.on.forEach((w, i) => { if (w >= 0.5) on.push(p + i * g.step); }); const here = evs.filter((x) => x.s < p + len && x.e > p); if (!on.length) out.push(...here.filter((x) => x.s >= p)); else if (here.length) on.forEach((s, i) => { const e = on[i + 1] ?? p + len, src = here.find((x) => x.s <= s + 5 && x.e > s + 5) ?? here.find((x) => x.s > s && x.s < e); if (src) out.push({ ...src, s, e: Math.min(e, s + Math.max(g.step, src.e > e ? e - s : src.e - s > 0 ? src.e - s : g.step)) }); }); p += len; }); }
    if (o.dyn) { p = 0; const starts = L.map((x) => { const y = p; p += x; return y; }); out = out.map((x) => { let i = starts.length - 1; while (starts[i] > x.s) i--; if (L[i] !== g.bar) return x; const k = Math.round((x.s - starts[i]) / g.step) % g.on.length; return g.on[k] > 0 ? { ...x, dyn: Math.max(1, Math.min(7, Math.round(base + g.dyn[k] - mean))) } : { ...x, dyn: Math.max(1, Math.round(base - 1)) }; }); }
    ops.push(...write(sc, t, a, L, out, { v }));
  }
  if (o.feel) for (let b = a; b <= z; b++) if (Number(sc.masterBars[b].tripletFeel) !== g.feel) ops.push({ k: "barProp", b, prop: "feel", val: g.feel } as Op);
  return ops;
}
