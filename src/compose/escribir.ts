// De lo que se oyó a operaciones sobre una canción. Sin pantalla: lo usan el micrófono de la hoja de composición y
// el de Tocar en vivo, para que una frase se escriba igual se grabe donde se grabe.
import type * as at from "@coderline/alphatab";
import { clean, dynamics, fitRhythm, hits, writeBars, type Fine, type Heard, type Hit, type MeterGuess, type QHit } from "./captura";
import { normalizeTake } from "./hum";
import { kits } from "./golpes";
import { acordes, limpiar, oir } from "./oido";
import { fixCond, type Cond } from "./lab";
import { isDirect } from "../audio/entrada";
import { fretEvents } from "../transcribe/fretting";
import { kindOf, type ClipNote } from "../score/model";

export type What = "melodia" | "acordes" | "bajo" | "ritmo" | "percu" | "cifrado";
/** Golpes sin altura: ritmo solo, o percusión con su pieza. */
export const isBeat = (w: What) => w === "ritmo" || w === "percu";
export interface Heard1 { heard: Heard[]; bpm: number; offset: number; free: boolean; meter: MeterGuess | null; fine: Fine; oct: number; what: What }

/** Oye la toma según lo que dijo el músico que iba a tocar. Todo lo pesado va en procesos aparte: la app no se detiene. */
export async function listen(x: Float32Array, sr: number, what: What, onPct?: (p: number) => void, prefer?: string, kitId?: string, direct = isDirect(), cond: Cond | null = myCond(what)): Promise<Heard[]> {
  if (what === "acordes" || what === "cifrado") return acordes(x, sr, await (await import("./poly")).polyNotes(cond ? await limpiar(x, sr, cond) : normalizeTake(x), sr, { onPct, prefer, sensitivity: cond ? 0.45 + (cond.sens - 0.5) * 0.7 : undefined }), direct, cond);
  return oir({ x, sr, what, direct, cond, kit: what === "percu" ? kits().find((q) => q.id === (kitId ?? pickedKit())) ?? null : null }, onPct);
}
/** Condiciones que el músico guardó en el Estudio de grabación para esto (null = las de la app). */
export function myCond(w: What): Cond | null { try { const c = JSON.parse(localStorage.getItem("mf:prefs") || "{}")["cap:cond"]?.[w]; return c ? fixCond(c, w) : null; } catch { return null; } }
/** Instrumento enseñado que está elegido («» = boca y palmas). */
export const pickedKit = (): string => { try { return JSON.parse(localStorage.getItem("mf:prefs") || "{}")["cap:kit"] ?? ""; } catch { return ""; } };
export const toHits = (c: Pick<Heard1, "heard" | "what">): Hit[] => hits(isBeat(c.what) ? c.heard : clean(c.heard), { mono: c.what === "melodia" || c.what === "bajo" || c.what === "percu" });
export const barTicks = (n: number, d: number) => Math.round((n * 3840) / d);

/** Notas de cada golpe en el instrumento de la pista: octava cómoda, cuerda y traste. `hand`: palmas en vez de tarola. */
export function noteMaker(tr: at.model.Track | "drums", hs: { ps: number[] }[], oct: number, w: What, hand = false): { make: (x: QHit, i: number) => ClipNote[]; shift: number } {
  const k = tr === "drums" ? "drums" : kindOf(tr);
  if (tr === "drums" || k === "drums") return { make: (x) => (w === "percu" ? x.ps.map((p) => ({ drum: p, fx: [] })) : [{ drum: hand ? 39 : 38, fx: [] }]), shift: 0 };
  const st = tr.staves[0];
  if (isBeat(w)) return { make: () => [k === "tab" ? { str: Math.max(1, Math.ceil(st.tuning.length / 2)), fret: 0, fx: ["dead"] } : { pitch: 71, fx: [] }], shift: 0 };
  const all = hs.flatMap((x) => x.ps).sort((a, b) => a - b), med = all[all.length >> 1] ?? 60; let shift = 0;
  if (k === "tab") {
    const tun = st.tuning.map((p) => p + (st.capo || 0)), lo = Math.min(...tun), hi = Math.max(...tun) + 15;
    while (med + shift < lo + (w === "bajo" ? 0 : 3) && shift < 36) shift += 12;
    while (med + shift > hi - 5 && shift > -36) shift -= 12;
    shift += oct * 12;
    const placed = fretEvents(hs.map((x) => x.ps.map((p) => p + shift)), tun, 20).placed;
    return { make: (_x, i) => (placed[i] ?? []).map((p) => ({ str: p.str, fret: p.fret, pitch: p.pitch, fx: [] })), shift };
  }
  if (w === "melodia") shift = med < 57 ? 12 : med > 88 ? -12 : 0;
  shift += oct * 12;
  return { make: (x) => x.ps.map((p) => ({ pitch: p + shift, fx: [] })), shift };
}
/** Compases escritos de una captura. `like`: pista cuyo instrumento manda; `min`/`max`: cuántos compases debe medir. */
export function planTake(sc: at.model.Score, k: Heard1, b: number, like: at.model.Track | "drums", o: { min: number; max?: number; hand?: boolean }) {
  const hs = toHits(k), mts = sc.masterBars, [mn, md] = k.meter ? k.meter.ts.split("/").map(Number) : [0, 0];
  const L = k.meter ? [barTicks(mn, md)] : mts.slice(b).map((m) => barTicks(m.timeSignatureNumerator, m.timeSignatureDenominator));
  const d = k.meter ? md : mts[b].timeSignatureDenominator, up = k.meter?.up ? k.meter.q - k.meter.up : 0;
  const r = fitRhythm(hs, k.bpm, k.offset - up * (60 / k.bpm), k.fine, d >= 8);
  const sound = noteMaker(like, r.hits, k.oct, k.what, o.hand), dy = k.what === "ritmo" ? undefined : dynamics(r.hits, 5);
  const w = writeBars(r, { bars: L, notes: sound.make, dyn: dy, min: o.min, max: o.max });
  return { w, L, r, shift: sound.shift };
}
