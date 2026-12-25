// Grabar encima de la canción: suena un pasaje, se graba, y de cada tick se sabe en qué segundo de la toma cayó.
import type { AppCtx } from "../ui/sheets";
import { Recorder, type Take } from "../compose/recorder";
import { micError } from "../audio/mic";
import { beat } from "../diario/diario";
import { getLatency } from "../player/latency";

export interface Over { rec: Recorder; /** tick que está sonando ahora mismo para quien toca */ tick: () => number; stop: () => Promise<OverTake | null>; cancel: () => void }
export interface OverTake extends Take { /** segundo de la toma en que sonó ese tick */ sec: (tick: number) => number | null; /** último tick que sonó */ last: number }
export async function over(c: AppCtx, a: number, z: number, on: { tick?: (k: number) => void; end: () => void }): Promise<Over | null> {
  const { ed, engine } = c, mbs = ed.score.masterBars, from = mbs[a].start, to = mbs[z].start + mbs[z].calculateDuration(); if (engine.playing) engine.playPause();
  const rec = new Recorder(); try { await rec.open({ echo: true }); } catch (e) { c.toast(micError(e), true); return null; }
  const ap = performance.now() / 1000 - rec.now, smp: { k: number; t: number }[] = []; let done = false, watch = 0;
  let over = false; const end = () => { if (over) return; over = true; clearInterval(watch); on.end(); };
  // Al llegar al final el reproductor regresa al principio: ese salto cierra la toma. Uno al empezar solo es la posición vieja.
  const pos = (e: { currentTick: number }) => { if (over) return; const l = smp[smp.length - 1]; if (l && e.currentTick < l.k - 5) { if (l.k >= to - 1440 && smp[0].k < to - 1440) { end(); return; } smp.length = 0; } beat("tomas", c.songId); smp.push({ k: e.currentTick, t: performance.now() / 1000 }); on.tick?.(e.currentTick); }; engine.api.playerPositionChanged.on(pos);
  const off = () => { if (done) return false; done = true; clearInterval(watch); engine.api.playerPositionChanged.off(pos); if (engine.playing) engine.playPause(); return true; };
  // El reproductor avisa cada tanto: entre avisos se sigue con la misma velocidad.
  const when = (k: number): number | null => { if (smp.length < 2) return null; let i = smp.findIndex((x) => x.k >= k); if (i <= 0) i = i === 0 ? 1 : smp.length - 1; const p = smp[i - 1], q = smp[i]; return q.k === p.k ? p.t : p.t + ((k - p.k) * (q.t - p.t)) / (q.k - p.k); };
  const tick = () => { const n = smp.length; if (n < 2) return -1; const q = smp[n - 1], p = smp[Math.max(0, n - 6)], v = q.t > p.t ? (q.k - p.k) / (q.t - p.t) : 0; return q.k + (performance.now() / 1000 - q.t - rec.lag) * v; };
  engine.playRange(() => ({ from, to }), a, z); if (!engine.playing) engine.playPause();
  watch = window.setInterval(() => { const k = smp[smp.length - 1]?.k ?? 0; if (smp.length > 5 && ((k >= to - 30 && smp[0].k < to - 1440) || !engine.playing)) end(); }, 120);
  return { rec, tick, cancel: () => { if (off()) rec.stop(); }, stop: async () => {
    if (!off()) return null; await new Promise((r) => setTimeout(r, 180)); if (engine.playing) engine.playPause(); // la cola de la última nota; y si el reproductor volvió a empezar, se calla
    const lag = getLatency() / 1000 + (rec.mic?.info.native ? rec.mic.info.lag : 0), t0 = rec.start < 0 ? 0 : rec.start, lost = rec.lost, t = rec.stop(); if (lost > 0.03) c.toast(`Se perdieron ${lost.toFixed(2)} s de sonido. En «Entrada de sonido» elige el búfer largo.`, true);
    return { ...t, last: smp[smp.length - 1]?.k ?? from, sec: (k) => { const w = when(k); return w === null ? null : w - ap - t0 + lag; } };
  } };
}
/** El pasaje a trabajar: la selección, la sección del cursor o `n` compases desde ahí. */
export function passage(c: AppCtx, n = 4): { a: number; z: number; name: string } { const { ed } = c, max = ed.score.masterBars.length - 1; if (ed.sel) return { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b), name: "tu selección" }; const s = ed.sections.length > 1 ? ed.sections.find((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e) : null; if (s && s.e - s.b < 16) return { a: s.b, z: s.e, name: `«${s.name}»` }; return { a: ed.cursor.b, z: Math.min(max, ed.cursor.b + n - 1), name: "" }; }
export const barsText = (a: number, z: number) => (a === z ? `compás ${a + 1}` : `compases ${a + 1} a ${z + 1}`);
export const gone = (el: HTMLElement, f: () => void) => { const mo = new MutationObserver(() => { if (!el.isConnected) { mo.disconnect(); f(); } }); mo.observe(document.body, { childList: true, subtree: true }); };
