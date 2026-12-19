// Tu rango vocal, tu tono y tu cejilla (función 5 del plan 2). Mides tu nota más grave y más aguda cantando;
// con eso se ve qué notas de la melodía te quedan fuera, en qué tono la cantas cómodo y, en guitarra, con qué
// cejilla tocas las mismas formas (o qué formas fáciles usar).

export interface Range { lo: number; hi: number }
const KEY = "mf:vocal";
export function loadRange(): Range | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && v.hi > v.lo ? v : null; } catch { return null; }
}
export function saveRange(r: Range) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* sin espacio */ } }

/** Notas cantadas (MIDI, con decimales) → rango: percentiles 5 y 95 para no contar gallos ni ruidos. */
export function rangeFromSung(midis: number[]): Range | null {
  const v = midis.filter((m) => m > 30 && m < 96).sort((a, b) => a - b);
  if (v.length < 8) return null;
  const n = v.length - 1;
  return { lo: Math.round(v[Math.floor(0.05 * n)]), hi: Math.round(v[Math.ceil(0.95 * n)]) };
}

export interface Fit { semis: number; out: number; low: number; high: number; total: number; lo: number; hi: number }
/**
 * Mejor transporte de −7 a +7 medios tonos para cantar `notes` (MIDI) dentro de `r`. Gana el que deja menos notas
 * fuera; empatados, el que centra la melodía en tu rango; luego el más cercano al tono original.
 */
export function bestTranspose(notes: number[], r: Range, maxShift = 7): Fit[] {
  if (!notes.length) return [];
  const lo = Math.min(...notes), hi = Math.max(...notes);
  const mid = (r.lo + r.hi) / 2;
  const fits: (Fit & { score: number })[] = [];
  for (let s = -maxShift; s <= maxShift; s++) {
    let low = 0, high = 0;
    for (const n of notes) { if (n + s < r.lo) low++; else if (n + s > r.hi) high++; }
    const center = Math.abs((lo + hi) / 2 + s - mid);
    fits.push({ semis: s, out: low + high, low, high, total: notes.length, lo: lo + s, hi: hi + s, score: (low + high) * 100 + center * 2 + Math.abs(s) * 0.5 });
  }
  return fits.sort((a, b) => a.score - b.score).map(({ score: _s, ...f }) => f);
}

const EASY_MAJ = [0, 7, 2, 9, 4]; // C G D A E
const EASY_MIN = [9, 4, 2];       // Am Em Dm
const NAMES = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];
export const keyName = (pc: number, minor: boolean) => NAMES[((pc % 12) + 12) % 12] + (minor ? "m" : "");

export interface Capo { capo: number; shapes: number; text: string }
/**
 * Para tocar en el tono `pc` (y modo): cejilla y tono de las formas. Prefiere formas fáciles (Do, Sol, Re, La, Mi;
 * Lam, Mim, Rem) con la cejilla más baja; si el tono ya es fácil, sin cejilla.
 */
export function capoFor(pc: number, minor: boolean): Capo[] {
  const easy = minor ? EASY_MIN : EASY_MAJ;
  const out: Capo[] = [];
  for (let capo = 0; capo <= 7; capo++) {
    const shapes = (((pc - capo) % 12) + 12) % 12;
    if (easy.includes(shapes)) out.push({ capo, shapes, text: capo ? `Cejilla en el traste ${capo}, formas de ${keyName(shapes, minor)}` : `Sin cejilla, formas de ${keyName(shapes, minor)}` });
  }
  return out.slice(0, 3);
}
