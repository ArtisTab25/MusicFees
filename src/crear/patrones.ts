// Tus ritmos: patrones dibujados en cuadrícula que se vuelven un estilo más de la Banda, y el visto bueno de oído de los
// ritmos de la región. Vive en este equipo y viaja en el respaldo.
import { barHits, FIXED, GM, STYLES, type BandStyle, type BarIn, type Pat } from "../band/band";

export type Lane = "crash" | "hat" | "rim" | "snare" | "tom1" | "tom3" | "kick" | "guiro" | "bass" | "comp";
/** Renglones de la cuadrícula, de agudo a grave, y lo que puede llevar cada cuadro. */
export const LANES: { id: Exclude<Lane, "crash">; name: string; cycle: string }[] = [
  { id: "hat", name: "Platillo", cycle: "x" }, { id: "guiro", name: "Güiro", cycle: "x" }, { id: "rim", name: "Aro o tarima", cycle: "x" }, { id: "snare", name: "Tarola", cycle: "x" }, { id: "tom1", name: "Tambor agudo", cycle: "x" }, { id: "tom3", name: "Tambor grave", cycle: "x" }, { id: "kick", name: "Bombo", cycle: "x" },
  { id: "comp", name: "Rasgueo", cycle: "dum" }, { id: "bass", name: "Bajo", cycle: "rfot" },
];
export const MARK: Record<string, string> = { x: "●", d: "↓", u: "↑", m: "✕", r: "1", f: "5", o: "8", t: "3", a: "→" };
export const SAY: Record<string, string> = { x: "golpe", d: "abajo", u: "arriba", m: "apagado", r: "raíz", f: "quinta", o: "octava", t: "tercera", a: "paso a la raíz que sigue" };
export const METERS = ["4/4", "3/4", "2/4", "6/8"] as const;
export const stepsOf = (m: string) => { const [n, d] = m.split("/").map(Number); return (n * 16) / d; };
/** Dónde se siente cada tiempo dentro de la cuadrícula. */
export const beatEvery = (m: string) => (m === "6/8" ? 6 : 4);
export type Grid = Record<Exclude<Lane, "crash">, string>;
export interface OwnRhythm { id: string; name: string; meter: string; verse: Grid; /** si no hay, el coro toca lo mismo con más platillo */ chorus?: Grid; from?: string; at: number; swing?: boolean }

const KEY = "mf:ritmos", OKS = "mf:ritmos:oido";
const read = <T>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) ?? "null"); return v ?? d; } catch { return d; } }, put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const lane = (s: unknown, n: number, ok: string) => { const t = typeof s === "string" ? s : ""; return Array.from({ length: n }, (_, i) => (ok.includes(t[i] ?? ".") ? (t[i] ?? ".") : ".")).join(""); };
export const blank = (m: string): Grid => Object.fromEntries(LANES.map((l) => [l.id, ".".repeat(stepsOf(m))])) as Grid;
/** Un patrón de la Banda, a la cuadrícula. */
export const toGrid = (p: Partial<Pat>, m: string): Grid => Object.fromEntries(LANES.map((l) => [l.id, lane((p as Record<string, string>)[l.id], stepsOf(m), l.cycle + "xa.")])) as Grid;
const toPat = (g: Grid): Pat => ({ ...Object.fromEntries(LANES.filter((l) => l.id !== "bass" && l.id !== "comp" && /[^.]/.test(g[l.id])).map((l) => [l.id, g[l.id]])), bass: g.bass, comp: g.comp, compLen: 0.45 }) as Pat;
export function styleFrom(r: OwnRhythm): BandStyle {
  const verse = toPat(r.verse), off = Object.fromEntries(["hat", "guiro", "rim", "snare", "tom1", "tom3", "kick"].map((k) => [k, undefined]));
  return { id: r.id, name: r.name, own: true, comp: "guitar", ...(r.swing ? { swing: true } : {}), meters: { [r.meter]: { verse, chorus: r.chorus ? { ...off, ...toPat(r.chorus) } : {} } } };
}
const valid = (r: OwnRhythm) => r && typeof r.id === "string" && /^mio-/.test(r.id) && typeof r.name === "string" && (METERS as readonly string[]).includes(r.meter) && !!r.verse;
export function loadRhythms(): OwnRhythm[] { const l = read<OwnRhythm[]>(KEY, []); return Array.isArray(l) ? l.filter(valid).map((r) => ({ ...r, name: r.name.slice(0, 60), verse: toGrid(r.verse, r.meter), ...(r.chorus ? { chorus: toGrid(r.chorus, r.meter) } : {}) })) : []; }
/** Pone tus ritmos detrás de los de la app en la lista que usan la Banda, En vivo y los arreglos. */
const TITLE = new Map(STYLES.slice(0, FIXED).map((x) => [x.id, x.name]));
export const titleOf = (id: string) => TITLE.get(id) ?? "";
export function syncStyles() { STYLES.length = FIXED; const ok = approved(); for (const x of STYLES) if (x.region) x.name = titleOf(x.id) + (ok[x.id] ? "" : " (propuesta)"); for (const r of loadRhythms()) STYLES.push(styleFrom(r)); }
export function saveRhythm(r: OwnRhythm): boolean { const l = loadRhythms(), i = l.findIndex((x) => x.id === r.id); if (i >= 0) l[i] = r; else l.unshift(r); const ok = put(KEY, l.slice(0, 100)); syncStyles(); return ok; }
export function dropRhythm(id: string) { put(KEY, loadRhythms().filter((x) => x.id !== id)); syncStyles(); }
export const newId = () => `mio-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const regional = () => STYLES.slice(0, FIXED).filter((x) => x.region);
export const approved = (): Record<string, number> => { const o = read<Record<string, number>>(OKS, {}); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; };
export function approve(id: string, on: boolean) { const o = approved(); if (on) o[id] = Date.now(); else delete o[id]; put(OKS, o); syncStyles(); }

/** Siguiente marca de un cuadro al tocarlo: vacío → cada opción → vacío. */
export const nextMark = (id: Lane, cur: string) => { const c = LANES.find((l) => l.id === id)!.cycle, i = c.indexOf(cur); return cur === "." ? c[0] : i < 0 || i === c.length - 1 ? "." : c[i + 1]; };
export const setStep = (g: Grid, id: keyof Grid, i: number, m: string): Grid => ({ ...g, [id]: g[id].slice(0, i) + m + g[id].slice(i + 1) });
/** Golpes de una vuelta para escuchar: cuatro compases (dos de verso y dos de coro) con acordes del compás. */
export function demoBars(st: BandStyle, meter: string, chords = ["Am", "Dm", "E7", "Am"], both = true) { return chords.map((name, i) => { const b: BarIn = { meter, chords: [{ at: 0, name }], role: both && i >= 2 ? "chorus" : "verse", first: false, last: false, next: chords[i + 1], index: i }; return barHits(st, b); }); }
export const meterOf = (st: BandStyle, want = "6/8") => (st.meters[want] ? want : Object.keys(st.meters)[0]);
export { GM };
syncStyles();
