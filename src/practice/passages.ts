// Pasajes difíciles (función 11 del plan 2): marcas un tramo de compases con una nota («la cejilla del
// puente»), lo repasas en bucle y la lista se completa sola con los compases que Aprender ve que fallas.
// Se guardan en este dispositivo por canción (son tu práctica, no parte de la partitura compartida).
import type { Stats } from "../modules/aprende/progress";

export interface Passage { id: string; from: number; to: number; track: number; note: string; t: number; reps: number; ok: number; last?: number; /** mayor velocidad (1 = la de la canción) a la que salió limpio */ best?: number }
const key = (song: string) => `mf:passages:${song}`;
type Store = { get(k: string): string | null; set(k: string, v: string): void };
const ls: Store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin espacio */ } },
};

export function loadPassages(song: string, store: Store = ls): Passage[] {
  try { const v = JSON.parse(store.get(key(song)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function savePassages(song: string, list: Passage[], store: Store = ls) { store.set(key(song), JSON.stringify(list)); }

/** Agrega un pasaje; si ya hay uno con los mismos compases y pista, le pone la nota nueva. */
export function addPassage(list: Passage[], p: { from: number; to: number; track: number; note?: string }, now = Date.now()): Passage[] {
  const from = Math.min(p.from, p.to), to = Math.max(p.from, p.to);
  const same = list.find((x) => x.from === from && x.to === to && x.track === p.track);
  if (same) return list.map((x) => (x === same ? { ...x, note: p.note ?? x.note } : x));
  return [...list, { id: `p${now.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, from, to, track: p.track, note: p.note ?? "", t: now, reps: 0, ok: 0 }];
}
/** Anota una vuelta del bucle. `clean`: sin fallas (si se escuchó) o null si no se sabe. */
export function practiced(list: Passage[], id: string, clean: boolean | null, now = Date.now(), speed = 0): Passage[] {
  return list.map((x) => (x.id === id ? { ...x, reps: x.reps + 1, ok: x.ok + (clean ? 1 : 0), last: now, ...(clean && speed > (x.best ?? 0) ? { best: Math.round(speed * 100) / 100 } : {}) } : x));
}

/** Tramos que Aprender marcó como débiles: compases seguidos con pocas vueltas limpias. */
export function weakPassages(stats: Stats, track: number, minPlays = 2): { from: number; to: number; track: number; score: number }[] {
  const weak = Object.entries(stats)
    .map(([b, s]) => ({ b: Number(b), s }))
    .filter(({ s }) => s.plays >= minPlays && s.clean / s.plays < 0.6)
    .sort((a, b) => a.b - b.b);
  const out: { from: number; to: number; track: number; score: number }[] = [];
  for (const w of weak) {
    const last = out[out.length - 1];
    const rate = w.s.clean / w.s.plays;
    if (last && w.b - last.to <= 1) { last.to = w.b; last.score = Math.min(last.score, rate); }
    else out.push({ from: w.b, to: w.b, track, score: rate });
  }
  return out.sort((a, b) => a.score - b.score).slice(0, 8);
}

/** Orden de repaso: primero lo que menos sale y lo que llevas más tiempo sin repasar. */
export function reviewOrder(list: Passage[], now = Date.now()): Passage[] {
  const w = (p: Passage) => (p.reps ? p.ok / p.reps : 0) - Math.min(1, (now - (p.last ?? p.t)) / (7 * 864e5)) * 0.5;
  return [...list].sort((a, b) => w(a) - w(b));
}

export const barsLabel = (p: { from: number; to: number }) => (p.from === p.to ? `compás ${p.from + 1}` : `compases ${p.from + 1}–${p.to + 1}`);
