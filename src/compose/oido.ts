// Pide el trabajo pesado al proceso aparte. Si el equipo no lo permite, lo hace aquí mismo (más lento, pero funciona).
import type { RawHum } from "./hum";
import type { Heard } from "./captura";
import type { Cond, Spectrum } from "./lab";
import type { What } from "./escribir";
import { run, type Job } from "./oir";

let w: Worker | null = null, broken = typeof Worker === "undefined", next = 1;
const wait = new Map<number, { ok: (r: unknown) => void; no: (e: Error) => void; pct?: (p: number) => void; j: Job }>();
function worker(): Worker | null {
  if (broken || w) return w;
  try {
    w = new Worker(new URL("./oido.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<{ id: number; r?: unknown; p?: number; err?: string }>) => { const q = wait.get(e.data.id); if (!q) return; if (e.data.p != null) { q.pct?.(e.data.p); return; } wait.delete(e.data.id); if (e.data.err) q.no(new Error(e.data.err)); else q.ok(e.data.r); };
    // No cargó: lo pendiente se hace aquí.
    w.onerror = () => { broken = true; w?.terminate(); w = null; for (const [id, q] of wait) { wait.delete(id); try { q.ok(run(q.j, q.pct)); } catch (e) { q.no(e as Error); } } };
  } catch { broken = true; w = null; }
  return w;
}
function ask<T>(j: Job, pct?: (p: number) => void): Promise<T> {
  const me = worker(); if (!me) return Promise.resolve().then(() => run(j, pct) as T);
  return new Promise<T>((ok, no) => { const id = next++; wait.set(id, { ok: ok as (r: unknown) => void, no, pct, j }); me.postMessage({ id, j }); });
}
/** A 16 kHz, que es lo que se guarda y se analiza. */
export const bajar = (x: Float32Array, sr: number) => (sr <= 16000 ? Promise.resolve(x) : ask<Float32Array>({ job: "bajar", x, sr }));
export const oir = (j: Omit<Extract<Job, { job: "oir" }>, "job">, pct?: (p: number) => void) => ask<Heard[]>({ job: "oir", ...j }, pct);
export const acordes = (x: Float32Array, sr: number, ns: Heard[], direct: boolean, cond?: Cond | null) => ask<Heard[]>({ job: "acordes", x, sr, ns, direct, cond });
export const limpiar = (x: Float32Array, sr: number, cond: Cond) => ask<Float32Array>({ job: "limpiar", x, sr, cond });
export const espectro = (x: Float32Array, sr: number, cond: Cond) => ask<Spectrum>({ job: "espectro", x, sr, cond });
export const consejo = (x: Float32Array, sr: number, ns: Heard[], what: What) => ask<{ id: string; text: string }>({ job: "consejo", x, sr, ns, what });
export const linea = (x: Float32Array, sr: number) => ask<RawHum[]>({ job: "linea", x, sr });
export const golpes = (x: Float32Array, sr: number) => ask<Heard[]>({ job: "golpes", x, sr });
