// Pulso para tocar sin mirar: en qué compás y en qué tiempo va la reproducción, para que el teléfono vibre en
// cada tiempo (más fuerte en el primero) y para anunciar el compás y la sección con el lector de pantalla.
import type * as at from "@coderline/alphatab";

export interface Pulse { bar: number; beat: number; accent: boolean; section: string | null }
const Q = 960; // ticks por negra en alphaTab

/** El tiempo que suena en `tick`. En 6/8, 9/8 y 12/8 el tiempo es la negra con puntillo. */
export function pulseAt(score: at.model.Score, tick: number): Pulse | null {
  const mbs = score.masterBars;
  if (!mbs.length || tick < 0) return null;
  let lo = 0, hi = mbs.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (mbs[mid].start <= tick) lo = mid; else hi = mid - 1; }
  const mb = mbs[lo];
  const n = mb.timeSignatureNumerator, d = mb.timeSignatureDenominator;
  const compound = d === 8 && n % 3 === 0 && n > 3;
  const len = compound ? (Q * 4 / d) * 3 : Q * 4 / d;
  const beat = Math.floor((tick - mb.start) / len);
  return { bar: lo, beat, accent: beat === 0, section: mb.section?.text || mb.section?.marker || null };
}

/** Quien sigue la reproducción: llama a `onBeat` una vez por tiempo y a `onBar` una vez por compás. */
export function pulseFollower(onBeat: (p: Pulse) => void, onBar: (p: Pulse) => void) {
  let last = "";
  let lastBar = -1;
  return {
    at(score: at.model.Score, tick: number) {
      const p = pulseAt(score, tick);
      if (!p) return;
      const key = `${p.bar}:${p.beat}`;
      if (key === last) return;
      last = key;
      onBeat(p);
      if (p.bar !== lastBar) { lastBar = p.bar; onBar(p); }
    },
    reset() { last = ""; lastBar = -1; },
  };
}
