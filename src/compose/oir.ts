// Oír una toma, sin pantalla ni alphaTab: corre en un proceso aparte (oido.worker.ts) para que la app no se trabe, y también
// en Node para las pruebas.
import { dehum, fromHum, fuse, overNoise, strikes, type Heard } from "./captura";
import { normalizeTake, type RawHum } from "./hum";
import { monoNotes } from "./notas";
import { mouth, useKit, type Kit } from "./golpes";
import type { What } from "./escribir";
import { advise, baseCond, hzOf, joiner, prepare, softer, spectrum, type Cond } from "./lab";

const range = (ns: Heard[], c: Cond) => ns.filter((n) => n.p >= c.lo && n.p <= c.hi && n.e - n.s >= c.min - 0.001);
/** `direct`: entró por cable. No hay ruido de cuarto que quitar, y quitarlo se llevaría notas graves de verdad. */
export function hearNotes(x: Float32Array, sr: number, what: What, o: { kit?: Kit | null; direct?: boolean; cond?: Cond | null } = {}, onPct?: (p: number) => void): Heard[] {
  const c = o.cond ?? baseCond(what), y = prepare(x, sr, c), soft = softer(c), join = joiner(c), dry = o.direct || c.room === "no";
  if (what === "ritmo") return strikes(y, sr, soft, join);
  if (what === "percu") { const ns = strikes(y, sr, soft, join); return o.kit ? useKit(o.kit, y, sr, ns) : mouth(y, sr, ns); }
  const ns = range(fromHum(monoNotes(what === "bajo" || dry ? y : dehum(y, sr), sr, { lo: Math.max(24, hzOf(c.lo - 1)), hi: hzOf(c.hi + 1), soft, join, min: c.min }, onPct)), c);
  return dry ? ns : overNoise(ns, y, sr);
}
/** Lo que falta después del modelo de acordes: ataques de verdad y fuera el ruido. */
export function finishPoly(ns: Heard[], x: Float32Array, sr: number, direct = false, cond?: Cond | null): Heard[] { const c = cond ?? { ...baseCond("acordes"), lo: 21, hi: 108, min: 0 }, y = prepare(x, sr, c), f = range(fuse(ns, strikes(y, sr, softer(c), joiner(c)).map((h) => h.s)), c); return direct || c.room === "no" ? f : overNoise(f, y, sr); }
export const rawMono = (x: Float32Array, sr: number, onPct?: (p: number) => void): RawHum[] => monoNotes(normalizeTake(x), sr, { lo: 30, hi: 2400 }, onPct);

/** Baja a 16 kHz. Con filtro: un siseo o un platillo no se dobla hacia los graves. */
export function downsample(x: Float32Array, sr: number, to = 16000): Float32Array {
  if (sr <= to) return x;
  const r = sr / to, n = Math.floor(x.length / r), out = new Float32Array(n), H = Math.ceil(r * 6), P = 32, fc = 0.45 / r, tab: Float32Array[] = [];
  for (let p = 0; p < P; p++) { const t = new Float32Array(2 * H + 1); let s = 0; for (let k = -H; k <= H; k++) { const d = k - p / P, w = Math.abs(d) <= H ? 0.5 + 0.5 * Math.cos((Math.PI * d) / H) : 0; t[k + H] = w * (d ? Math.sin(2 * Math.PI * fc * d) / (Math.PI * d) : 2 * fc); s += t[k + H]; } for (let k = 0; k < t.length; k++) t[k] /= s; tab.push(t); }
  for (let i = 0; i < n; i++) { const c = i * r, b = Math.floor(c), t = tab[Math.min(P - 1, Math.floor((c - b) * P))]; let s = 0; for (let k = -H; k <= H; k++) { const v = x[b + k]; if (v !== undefined) s += v * t[k + H]; } out[i] = s; }
  return out;
}
export type Job =
  | { job: "bajar"; x: Float32Array; sr: number }
  | { job: "oir"; x: Float32Array; sr: number; what: What; kit?: Kit | null; direct?: boolean; cond?: Cond | null }
  | { job: "acordes"; x: Float32Array; sr: number; ns: Heard[]; direct?: boolean; cond?: Cond | null }
  | { job: "linea"; x: Float32Array; sr: number }
  | { job: "limpiar"; x: Float32Array; sr: number; cond: Cond }
  | { job: "espectro"; x: Float32Array; sr: number; cond: Cond }
  | { job: "consejo"; x: Float32Array; sr: number; ns: Heard[]; what: What }
  | { job: "golpes"; x: Float32Array; sr: number };
export function run(j: Job, onPct?: (p: number) => void): unknown {
  switch (j.job) {
    case "bajar": return downsample(j.x, j.sr);
    case "oir": return hearNotes(j.x, j.sr, j.what, j, onPct);
    case "acordes": return finishPoly(j.ns, j.x, j.sr, j.direct, j.cond);
    case "linea": return rawMono(j.x, j.sr, onPct);
    case "limpiar": return prepare(j.x, j.sr, j.cond);
    case "espectro": return spectrum(prepare(j.x, j.sr, j.cond), j.sr);
    case "consejo": return advise(j.x, j.sr, j.ns, j.what);
    case "golpes": return strikes(downsample(j.x, j.sr), 16000);
  }
}
