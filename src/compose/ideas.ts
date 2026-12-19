// Cuaderno de ideas: las grabaciones se guardan en este dispositivo (IndexedDB «mf-cuaderno»), con su
// tonalidad, tempo, notas y etiquetas. De aquí se vuelven canción, pista o hoja del Escenario.
import type { Op, ClipBeat } from "../score/model";
import { toBars, type QNote } from "./hum";

export interface Idea {
  id: string; t: number; title: string; tags: string[]; place?: string;
  /** Audio mono a `sr` Hz en 16 bits. */
  pcm: Int16Array; sr: number; secs: number;
  bpm: number; offset: number; key: { pc: number; minor: boolean }; notes: QNote[]; grid: number;
  /** Se grabó con clic (el tempo es seguro) o libre (el tempo se estimó). */
  clicked: boolean; note?: string;
}
export const TAGS = ["riff", "coro", "verso", "letra", "ritmo", "melodía", "puente"];

const DB = "mf-cuaderno", ST = "ideas";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode), s = t.objectStore(ST), r = fn(s);
    t.oncomplete = () => { db.close(); res((r as IDBRequest | undefined)?.result as T); };
    t.onerror = () => { db.close(); rej(t.error); };
  });
}
export const listIdeas = async () => ((await tx<Idea[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.t - a.t);
export const putIdea = (i: Idea) => tx<void>("readwrite", (s) => { s.put(i); });
export const delIdea = (id: string) => tx<void>("readwrite", (s) => { s.delete(id); });
export const newIdeaId = () => "idea-" + crypto.randomUUID();

export function toPcm(x: Float32Array): Int16Array { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))); return o; }
export function fromPcm(p: Int16Array): Float32Array { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i++) o[i] = p[i] / 32768; return o; }

const NAMES = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];
export const keyText = (k: { pc: number; minor: boolean }) => `${NAMES[k.pc]} ${k.minor ? "menor" : "mayor"}`;
/** Sostenidos (+) o bemoles (−) de la armadura. */
export function keySharps(k: { pc: number; minor: boolean }): number {
  const maj = k.minor ? (k.pc + 3) % 12 : k.pc;
  return [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5][maj];
}
/** ¿Suenan bien juntas? Misma tonalidad, relativa, o a una quinta. */
export function compatible(a: { pc: number; minor: boolean }, b: { pc: number; minor: boolean }): boolean {
  const ra = a.minor ? (a.pc + 3) % 12 : a.pc, rb = b.minor ? (b.pc + 3) % 12 : b.pc;
  const d = (rb - ra + 12) % 12;
  return d === 0 || d === 7 || d === 5;
}
/** Tablero: ideas agrupadas por tonalidad (relativas juntas), del grupo más grande al más chico. */
export function board(ideas: Idea[]): { label: string; ideas: Idea[] }[] {
  const g = new Map<number, Idea[]>();
  for (const i of ideas) { const r = i.key.minor ? (i.key.pc + 3) % 12 : i.key.pc; (g.get(r) ?? g.set(r, []).get(r)!).push(i); }
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length).map(([r, xs]) => ({ label: `${NAMES[r]} mayor / ${NAMES[(r + 9) % 12]} menor`, ideas: xs }));
}

/** Octava para escribir: si la melodía es grave (voz de hombre, silbido no), se escribe una octava arriba. */
export function writeShift(notes: QNote[]): number {
  if (!notes.length) return 0;
  const ms = notes.map((n) => n.midi).sort((a, b) => a - b), med = ms[ms.length >> 1];
  return med < 57 ? 12 : med > 88 ? -12 : 0;
}

/**
 * Operaciones para escribir las notas en la pista `t`, voz `v`, desde el compás `b` (y el tiempo `atQ` en negras
 * dentro de él). Agrega compases al final si faltan. `barQ`: largos de los compases existentes desde `b`.
 */
export function writeOps(notes: QNote[], o: { t: number; v: number; b: number; atQ?: number; barQ: number[]; haveBars: number; shift?: number; keep?: ClipBeat[] }): Op[] {
  const bars = toBars(notes.map((n) => ({ ...n, midi: n.midi + (o.shift ?? 0) })), o.barQ, o.atQ ?? 0);
  const ops: Op[] = [];
  const need = o.b + bars.length - o.haveBars;
  for (let k = 0; k < need; k++) ops.push({ k: "barIns", at: o.haveBars + k } as Op);
  bars.forEach((beats, i) => {
    // Lo que había antes del punto de entrada en el primer compás se conserva.
    const bs = i === 0 && o.keep?.length ? [...o.keep, ...dropLeadingRests(beats, o.atQ ?? 0)] : beats;
    ops.push({ k: "setVoice", t: o.t, b: o.b + i, v: o.v, beats: bs });
  });
  return ops;
}
/** Quita los silencios iniciales que ocupan `q` negras (los reemplaza lo que se conserva del compás). */
function dropLeadingRests(beats: ClipBeat[], q: number): ClipBeat[] {
  let left = Math.round(q * 960); const out = beats.slice();
  while (left > 0 && out.length && !out[0].notes.length) { left -= Math.round((3840 / out[0].dur) * (out[0].dots ? 1.5 : 1)); out.shift(); }
  return out;
}
