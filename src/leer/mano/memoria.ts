// Lo aprendido de tus correcciones, guardado solo en este equipo (IndexedDB). Nada de esto se sube.
import { ejemplos, recuerda, respuesta, type Ejemplo, type Memoria } from "./aprende";
import { escribe } from "./armado";
import { cargarRed } from "./carga";
import type { RenglonMano } from "./hoja";
import { rasgos, signos, type Red } from "./red";

const DB = "mf-mano", ST = "letra", MAX = 40;
/** Si cambian los pesos del lector, lo guardado ya no se compara: se empieza de nuevo. */
const VER = 1;
interface Guardado { id: "ejemplos"; ver: number; n: number; l: Ejemplo[] }
let cache: Guardado | null = null;
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); try { return await new Promise<T>((ok, no) => { const q = f(db.transaction(ST, mode).objectStore(ST)); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { db.close(); } }
async function lee(): Promise<Guardado> { if (cache) return cache; try { const g = await run<Guardado | undefined>("readonly", (s) => s.get("ejemplos")); if (g?.ver === VER) return (cache = g); } catch { /* sin memoria */ } return (cache = { id: "ejemplos", ver: VER, n: 0, l: [] }); }
export async function memoria(red: Red): Promise<Memoria | null> { const g = await lee(); return g.l.length ? recuerda(g.l, red.F) : null; }
export async function guardar(l: RenglonMano[]): Promise<number> {
  const red = await cargarRed(), g = await lee(); let n = 0; for (const r of l) { const y = respuesta(r.fichas, escribe(r.bars)); if (!y?.length) continue; await new Promise((ok) => setTimeout(ok)); const f = rasgos(red, r.tira); g.l.push(...ejemplos(f, red.F, signos(f, red.F, red.fin), y)); n++; }
  // Los más nuevos de cada signo.
  const c = new Map<number, number>(); g.l = g.l.reverse().filter((e) => { const k = (c.get(e.c) ?? 0) + 1; c.set(e.c, k); return k <= MAX; }).reverse(); g.n += n; await run("readwrite", (s) => s.put(g)); return n;
}
/** Para el respaldo: lo aprendido, tal cual. */
export async function sacar(): Promise<unknown | null> { const g = await lee(); return g.l.length ? { ver: g.ver, n: g.n, l: g.l.map((e) => [e.c, Array.from(e.v)]) } : null; }
/** Del respaldo, solo si aquí todavía no se ha aprendido nada. */
export async function meter(o: unknown): Promise<boolean> {
  const x = o as { ver?: number; n?: number; l?: [number, number[]][] } | null, g = await lee(); if (!x || x.ver !== VER || !Array.isArray(x.l) || !x.l.length || g.l.length) return false;
  const l = x.l.slice(0, 20_000).filter((e) => Array.isArray(e) && Number.isInteger(e[0]) && Array.isArray(e[1])).map(([c, v]) => ({ c, v: new Int8Array(v) })); cache = { id: "ejemplos", ver: VER, n: Number(x.n) || l.length, l }; await run("readwrite", (s) => s.put(cache!)); return true;
}
/** Lo que la pantalla de revisión necesita. */
export const panel = (prefs: Record<string, unknown>, save: () => void) => ({ on: () => prefs["leer:aprende"] !== false, set: (v: boolean) => { prefs["leer:aprende"] = v; save(); }, guarda: async (l: RenglonMano[]) => { await guardar(l); }, n: () => cache?.n ?? 0, olvida: () => { cache = null; void run("readwrite", (s) => s.clear()).catch(() => undefined); } });
