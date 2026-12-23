// Métricas sin límite (función 16): la agrupación de cada compás (7/8 como 2+2+3 o 3+2+2) vive en la partitura, en las
// reglas de barrado de alphaTab, así que las corcheas se dibujan agrupadas igual que se sienten y viaja con la canción.
import * as at from "@coderline/alphatab";
import { parseMeter } from "../practice/metro";

type Score = at.model.Score;
const KEY = at.model.Duration.Eighth;
/** Suma de los grupos en corcheas, o null si no cuadra con el compás. */
export function parseGroups(txt: string, num: number, den: number): number[] | null {
  const g = txt.split(/\s*\+\s*/).map(Number); if (!g.length || g.some((x) => !Number.isInteger(x) || x < 1 || x > 15)) return null;
  return g.reduce((a, b) => a + b, 0) === num && den >= 4 ? g : null;
}
/** Agrupación por omisión: 6/8 = 3+3, 7/8 = 2+2+3, 5/4 = 3+2; los de cuartos parejos, uno por uno. */
export const defaultGroups = (num: number, den: number): number[] => (den === 4 && num === 5 ? [3, 2] : den === 4 && num === 7 ? [4, 3] : parseMeter(`${num}/${den}`)?.groups ?? Array(num).fill(1));
/** Agrupaciones usuales de un compás, para elegir con un toque. */
export function commonGroups(num: number, den: number): number[][] {
  if (den === 4 && num < 5) return [];
  const out: number[][] = [], walk = (left: number, g: number[]) => { if (!left) { out.push(g); return; } for (const k of [3, 2]) if (left >= k) walk(left - k, [...g, k]); };
  walk(num, []); const len = Math.min(...out.map((g) => g.length));
  return out.filter((g) => g.length <= len + 1).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join())).slice(0, 10);
}
export function setGroups(mb: at.model.MasterBar, g: number[] | null) {
  if (!g) { mb.beamingRules = undefined; return; }
  // La clave es la figura del denominador; en 5/4 y 7/4 se agrupa en corcheas (cada cuarto son dos).
  const r = new at.model.BeamingRules(), d = mb.timeSignatureDenominator;
  if (d <= 4) r.groups.set(KEY, g.map((x) => (x * 8) / d)); else r.groups.set(d as at.model.Duration, g);
  mb.beamingRules = r;
}
/** Agrupación del compás `b`, en unidades del denominador. Vale desde donde se escribió hasta que cambia el compás. */
export function groupsAt(sc: Score, b: number): { num: number; den: number; groups: number[]; own: boolean } {
  const mb = sc.masterBars[b], num = mb.timeSignatureNumerator, den = mb.timeSignatureDenominator;
  for (let i = b; i >= 0; i--) {
    const m = sc.masterBars[i]; if (m.timeSignatureNumerator !== num || m.timeSignatureDenominator !== den) break;
    const r = m.beamingRules?.groups; if (!r) continue;
    const g = den <= 4 ? r.get(KEY)?.map((x) => (x * den) / 8) : r.get(den as at.model.Duration);
    if (g && g.reduce((x, y) => x + y, 0) === num && g.every(Number.isInteger)) return { num, den, groups: g, own: true };
  }
  return { num, den, groups: defaultGroups(num, den), own: false };
}
/** Dónde empieza cada pulso del compás, en negras. En compases por grupos, el pulso es el grupo. */
export function pulsesOf(groups: number[], den: number): { at: number; len: number }[] { let q = 0; return groups.map((g) => { const at = q, len = (g * 4) / den; q += len; return { at, len }; }); }
