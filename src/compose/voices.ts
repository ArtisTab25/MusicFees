// Segunda voz y contracanto (función 6 del plan 2): terceras o sextas que siguen la escala de la tonalidad,
// o una línea que responde en los huecos de la melodía con notas del acorde.
import { harmonize } from "./harmonize";

type Key = { pc: number; minor: boolean };
export interface MelNote { s: number; e: number; midi: number }
const scaleOf = (k: Key) => (k.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => (k.pc + x) % 12);

/** Mueve `n` tantos grados de la escala (positivo arriba). Una nota fuera de la escala se mueve desde la más cercana. */
export function diatonicShift(n: number, steps: number, k: Key): number {
  const sc = scaleOf(k);
  let pc = ((n % 12) + 12) % 12, base = n, idx = sc.indexOf(pc);
  if (idx < 0) { base = n - 1; pc = ((base % 12) + 12) % 12; idx = sc.indexOf(pc); if (idx < 0) { base = n + 1; idx = sc.indexOf(((base % 12) + 12) % 12); } }
  let out = base, i = idx;
  const dir = Math.sign(steps);
  for (let s = 0; s < Math.abs(steps); s++) {
    const ni = (i + dir + 7) % 7;
    const d = (sc[ni] - sc[i] + 12 * (dir > 0 ? 1 : -1)) % 12 || 12 * dir;
    out += dir > 0 ? (d > 0 ? d : d + 12) : (d < 0 ? d : d - 12);
    i = ni;
  }
  return out + (n - base);
}

export type VoiceMode = "3up" | "3down" | "6down" | "counter";
/** Notas de la segunda voz (mismos tiempos que la melodía, salvo el contracanto). Tiempos en ticks (960 = negra). */
export function secondVoice(mel: MelNote[], k: Key, mode: VoiceMode, barTicks = 3840): MelNote[] {
  if (mode !== "counter") {
    const steps = mode === "3up" ? 2 : mode === "3down" ? -2 : -5;
    return mel.map((n) => ({ ...n, midi: diatonicShift(n.midi, steps, k) }));
  }
  // Contracanto: acordes por compás y, en cada hueco (silencio de un tiempo o nota larga), notas del acorde
  // debajo de la melodía que se mueven por grado conjunto cuando pueden.
  const q = (t: number) => t / 960;
  const chords = harmonize(mel.map((n) => ({ start: q(n.s), len: q(n.e - n.s), midi: n.midi })), k, [barTicks / 960]);
  const out: MelNote[] = [];
  const end = mel.reduce((m, n) => Math.max(m, n.e), 0);
  let last = mel[0] ? mel[0].midi - 9 : 60;
  for (let t = 0; t < end; t += 960) {
    const bar = Math.floor(t / barTicks), ch = chords[Math.min(bar, chords.length - 1)];
    if (!ch) continue;
    const sounding = mel.find((n) => n.s <= t && n.e > t);
    const fresh = sounding && sounding.s >= t - 1 && sounding.s < t + 960;
    // Responde solo donde la melodía calla o sostiene (no encima de una nota nueva).
    if (fresh) continue;
    const top = sounding ? sounding.midi - 3 : last + 7;
    const cands: number[] = [];
    for (let m = top - 14; m <= top; m++) if (ch.pcs.includes(((m % 12) + 12) % 12)) cands.push(m);
    if (!cands.length) continue;
    const pick = cands.reduce((a, b) => (Math.abs(b - last) < Math.abs(a - last) && b !== last ? b : a));
    out.push({ s: t, e: t + 960, midi: pick }); last = pick;
  }
  return out;
}
