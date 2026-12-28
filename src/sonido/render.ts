// Una sesión de generación: el banco se lee una vez y las pistas se piden de a una.
import type { RenderIn, RenderOut } from "./render.worker";
export interface Session { track: (midi: Uint8Array, onPct: (p: number) => void) => Promise<Float32Array>; close: () => void }
export function openRender(bank: Uint8Array, sr: number, light: boolean, own: Uint8Array | null = null): Session {
  const w = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" }), wait = new Map<number, { ok: (x: Float32Array) => void; no: (e: Error) => void; pct: (p: number) => void }>(); let id = 0, first: ArrayBuffer | undefined = bank.slice().buffer as ArrayBuffer;
  w.onmessage = (e: MessageEvent<RenderOut>) => { const m = e.data, q = wait.get(m.id); if (!q) return; if ("pct" in m) q.pct(m.pct); else { wait.delete(m.id); if ("pcm" in m) q.ok(m.pcm); else q.no(new Error(m.err)); } };
  w.onerror = (e) => { for (const q of wait.values()) q.no(new Error(e.message || "no se pudo generar el sonido")); wait.clear(); };
  return { track: (midi, pct) => new Promise((ok, no) => { const n = ++id; wait.set(n, { ok, no, pct }); const b = first; first = undefined; w.postMessage({ id: n, bank: b, own: b && own ? (own.slice().buffer as ArrayBuffer) : undefined, midi, sr, light } satisfies RenderIn, b ? [b] : []); }), close: () => w.terminate() };
}
