// Retos de tres minutos: puntos, racha y material sacado de tus canciones. Sin pantalla.
import { falls, matchSyl } from "../crear/ensayo";
export type Game = "oido" | "ritmo" | "diapason";
export const GAMES: { id: Game; name: string; sub: string }[] = [{ id: "oido", name: "Oído relámpago", sub: "Intervalos y qué acorde sigue en tus canciones" }, { id: "ritmo", name: "Repite el ritmo", sub: "Oyes un compás tuyo y lo golpeas en la pantalla" }, { id: "diapason", name: "¿Dónde está?", sub: "Encuentra la nota en el diapasón, con tu afinación" }];
export const SECS = 180;
export interface Run { pts: number; streak: number; best: number; ok: number; n: number }
export const start = (): Run => ({ pts: 0, streak: 0, best: 0, ok: 0, n: 0 });
/** 10 puntos por acierto y hasta 10 más por racha. En ritmo `part` dice qué tanto salió. */
export function hit(r: Run, ok: boolean, part = 1): Run { const streak = ok ? r.streak + 1 : 0; return { pts: r.pts + (ok ? Math.round((10 + Math.min(10, (streak - 1) * 2)) * part) : 0), streak, best: Math.max(r.best, streak), ok: r.ok + +ok, n: r.n + 1 }; }
export interface Mark { best: number; plays: number; last: number[] }
const KEY = "mf:retos";
export function loadMarks(): Partial<Record<Game, Mark>> { try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; } }
export function saveMark(g: Game, pts: number): { record: boolean; before: number } { const o = loadMarks(), m = o[g] ?? { best: 0, plays: 0, last: [] }; o[g] = { best: Math.max(m.best, pts), plays: m.plays + 1, last: [...(m.last ?? []), pts].slice(-10) }; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* sin espacio */ } return { record: pts > m.best && m.plays > 0, before: m.best }; }

// ---------- diapasón ----------
export const NAMES = ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"];
export interface Spot { s: number; f: number }
export interface Ask { pc: number; /** primer traste de la ventana */ from: number; /** cuadros correctos */ at: Spot[] }
export const WIDE = 5;
/** `tuning`: de la cuerda aguda a la grave. `mine`: notas que usa tu canción, para preguntar más esas. Empieza fácil y se abre con la racha. */
export function ask(tuning: number[], r: () => number, streak: number, mine: Spot[] = [], prev = -1): Ask {
  const froms = streak < 4 ? [0] : streak < 8 ? [0, 3, 5] : [0, 3, 5, 7, 8]; let from = froms[Math.floor(r() * froms.length)], pc: number; const own = mine.filter((x) => froms.some((q) => x.f >= q && x.f < q + WIDE) && x.s < tuning.length);
  if (own.length && r() < 0.6) { const x = own[Math.floor(r() * own.length)]; from = froms.filter((q) => x.f >= q && x.f < q + WIDE)[0]; pc = (((tuning[x.s] + x.f) % 12) + 12) % 12; } else { const nat = [0, 2, 4, 5, 7, 9, 11]; pc = streak < 3 ? nat[Math.floor(r() * 7)] : Math.floor(r() * 12); }
  if (pc === prev) pc = (pc + 5) % 12; const at: Spot[] = []; tuning.forEach((t, s) => { for (let f = from; f < from + WIDE; f++) if ((((t + f) % 12) + 12) % 12 === pc) at.push({ s, f }); }); return at.length ? { pc, from, at } : ask(tuning, r, streak, [], pc);
}

// ---------- ritmo ----------
export interface Beatline { /** en tiempos, desde 0 */ at: number[]; beats: number; from: string }
/** Compases que sirven: de 2 a 10 golpes y que no sean todos iguales a la negra. */
export function goodLines(l: Beatline[]): Beatline[] { const seen = new Set<string>(); return l.filter((x) => { const k = x.at.map((a) => a.toFixed(2)).join(); if (seen.has(k) || x.at.length < 2 || x.at.length > 10) return false; seen.add(k); return x.at.some((a) => Math.abs(a - Math.round(a)) > 0.01) || x.at.length !== x.beats; }); }
export const BASIC: Beatline[] = [[0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 3], [0, 1.5, 2, 3], [0, 0.5, 1.5, 2, 3], [0, 1, 2, 2.5, 3, 3.5], [0, 0.75, 1, 2, 2.75, 3]].map((at) => ({ at, beats: 4, from: "" }));
/** Tus golpes contra el ritmo (ms). Se descuenta el corrimiento parejo (el retraso de la bocina). */
export function judge(at: number[], taps: number[], beatMs: number): { part: number; ok: boolean; text: string } { const exp = at.map((a) => a * beatMs), f = falls(matchSyl(exp, taps, 320), Math.min(110, beatMs * 0.17)), good = f.list.filter((x) => x.mark === "bien").length, extra = Math.max(0, taps.length - at.length), part = Math.max(0, good / at.length - extra * 0.1), lost = f.list.filter((x) => x.mark === "falta").length; return { part, ok: part >= 0.7, text: part >= 0.95 ? "Clavado." : extra ? `Te sobraron ${extra} golpes.` : lost ? `Faltaron ${lost} golpes.` : f.list.filter((x) => x.mark === "tarde").length > f.list.filter((x) => x.mark === "antes").length ? "Algunos cayeron tarde." : part >= 0.7 ? "Bien, casi parejo." : "Disparejo: vuelve a oírlo." }; }
