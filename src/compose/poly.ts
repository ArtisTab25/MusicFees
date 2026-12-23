// Acordes por micrófono: el modelo de notas del transcriptor (Basic Pitch) en su worker, sin separar fuentes.
import { ARTIFACT } from "../config";
import type { WorkerIn, WorkerOut } from "../transcribe/worker";
import type { Heard } from "./captura";

let w: Worker | null = null, bye = 0;
/** Notas (varias a la vez) de una toma mono. El worker se queda despierto dos minutos para la siguiente. */
export function polyNotes(x: Float32Array, sr: number, o: { sensitivity?: number; prefer?: string; onPct?: (p: number) => void } = {}): Promise<Heard[]> {
  clearTimeout(bye);
  // El modelo espera 44.1 kHz; basta interpolar (después él mismo baja a 22 kHz).
  const n = Math.floor((x.length * 44100) / sr), L = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = (i * sr) / 44100, k = Math.floor(p), f = p - k; L[i] = x[k] * (1 - f) + (x[k + 1] ?? 0) * f; }
  const url = (p: string) => new URL(`${import.meta.env.BASE_URL}models/${p}`, document.baseURI).href;
  w ??= new Worker(new URL("../transcribe/worker.ts", import.meta.url), { type: "module" });
  const me = w;
  return new Promise<Heard[]>((res, rej) => {
    const end = () => { clearTimeout(t); bye = window.setTimeout(() => { me.terminate(); if (w === me) w = null; }, 120_000); };
    const t = window.setTimeout(() => { me.terminate(); if (w === me) w = null; rej(new Error("El modelo de notas tardó demasiado. Prueba con una toma más corta.")); }, 90_000);
    me.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === "progress") o.onPct?.(m.pct);
      else if (m.type === "notes") { end(); res(m.notes.map((q) => ({ s: q.s, e: q.e, p: q.p, a: q.a, c: Math.min(1, q.a * 2.2) }))); }
      else if (m.type === "error") { end(); rej(new Error(m.message)); }
    };
    me.onerror = () => { end(); me.terminate(); if (w === me) w = null; rej(new Error("No pude cargar el modelo de notas.")); };
    const R = L.slice(), msg: WorkerIn = { L, R, modelUrl: url(`basic-pitch/${ARTIFACT ? "model.art.json" : "model.json"}`), wasmUrl: url("tfjs-wasm/"), mode: "notes", drums: false, sensitivity: o.sensitivity ?? 0.45, prefer: o.prefer };
    me.postMessage(msg, [L.buffer, R.buffer]);
  });
}
