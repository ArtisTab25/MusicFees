// Copia automática fuera de la app: eliges una vez un archivo (en la computadora, una carpeta que se sincroniza, o Drive y
// otras nubes desde el teléfono) y la app lo actualiza sola, como mucho una vez al día y solo si algo cambió.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { exportBackup } from "./backup";
import { localList } from "./cloud";

interface CopiaPlugin { elegir(o: { nombre: string }): Promise<{ uri?: string; nombre?: string; lugar?: string; dura?: boolean }>; parte(o: { data: string; inicio: boolean }): Promise<void>; terminar(o: { uri: string }): Promise<{ bytes: number }> }
const P = registerPlugin<CopiaPlugin>("Copia");
type Handle = { name: string; createWritable(): Promise<{ write(b: BlobPart): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>; queryPermission?(o: { mode: string }): Promise<string>; requestPermission?(o: { mode: string }): Promise<string> };
type Picker = (o: Record<string, unknown>) => Promise<Handle>;
export interface Destino { id: "destino"; name: string; /** Android */ uri?: string; place?: string; /** navegador */ handle?: Handle; last: number; bytes: number; err?: string }
const DB = "mf-copia", ST = "destino", EVERY = 20 * 3600_000, NAME = "MusicFees-copia.zip";
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx<T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(ST, m), r = f(t.objectStore(ST)); t.oncomplete = () => { db.close(); ok(r.result as T); }; t.onerror = () => { db.close(); no(t.error); }; }); }
export const destino = () => tx<Destino | undefined>("readonly", (s) => s.get("destino")).catch(() => undefined);
const put = (d: Destino) => tx<void>("readwrite", (s) => s.put(d));
export const quitar = () => tx<void>("readwrite", (s) => s.delete("destino"));
const picker = () => (globalThis as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
/** ¿Este equipo deja escribir siempre en el mismo archivo? (la app de Android, y Chrome o Edge en computadora) */
export const puede = () => Capacitor.isNativePlatform() || !!picker();
/** En palabras: dónde queda. */
export const lugar = (d: Destino) => (!d.uri ? "" : /docs\.storage|drive/i.test(d.place ?? "") ? " en Google Drive" : /onedrive|skydrive/i.test(d.place ?? "") ? " en OneDrive" : /dropbox/i.test(d.place ?? "") ? " en Dropbox" : /externalstorage|downloads|media/i.test(d.place ?? "") ? " en este teléfono" : "");
export const enElMismo = (d: Destino) => !!d.uri && lugar(d) === " en este teléfono";
/** Pide el archivo. null: se cerró sin elegir. */
export async function elegir(): Promise<Destino | null> {
  if (Capacitor.isNativePlatform()) { const r = await P.elegir({ nombre: NAME }); if (!r.uri) return null; if (r.dura === false) throw new Error("Ese lugar no deja actualizar el archivo después. Elige otro."); const d: Destino = { id: "destino", name: r.nombre || NAME, uri: r.uri, place: r.lugar, last: 0, bytes: 0 }; await put(d); return d; }
  try { const h = await picker()!({ suggestedName: NAME, types: [{ description: "Copia de MusicFees", accept: { "application/zip": [".zip"] } }] }), d: Destino = { id: "destino", name: h.name, handle: h, last: 0, bytes: 0 }; await put(d); return d; } catch (e) { if ((e as Error).name === "AbortError") return null; throw e; }
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** Escribe la copia ahora. `asked`: hay un toque del usuario, así que se puede pedir permiso. */
export async function copiar(asked: boolean, now = Date.now()): Promise<Destino> {
  const d = await destino(); if (!d) throw new Error("Primero elige dónde guardar la copia.");
  try {
    if (d.handle) { let p = (await d.handle.queryPermission?.({ mode: "readwrite" })) ?? "granted"; if (p !== "granted" && asked) p = (await d.handle.requestPermission?.({ mode: "readwrite" })) ?? "granted"; if (p !== "granted") throw new Error("El navegador pide permiso otra vez: toca «Copiar ahora»."); }
    const { zip } = await exportBackup();
    if (d.uri) { const N = 768 * 1024; for (let i = 0; i < zip.length; i += N) await P.parte({ data: b64(zip.subarray(i, i + N)), inicio: i === 0 }); await P.terminar({ uri: d.uri }); }
    else { const w = await d.handle!.createWritable(); try { await w.write(zip as BlobPart); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; } }
    const { err: _e, ...rest } = d, n: Destino = { ...rest, last: now, bytes: zip.length }; await put(n); try { localStorage.setItem("mf:lastBackup", String(now)); } catch { /* nada */ } return n;
  } catch (e) { await put({ ...d, err: (e as Error).message }).catch(() => {}); throw e; }
}
/** ¿Toca copiar? Pasó casi un día y hubo cambios desde la última. */
export const toca = (d: Pick<Destino, "last">, changed: number, now: number) => now - d.last >= EVERY && changed > d.last;
/** Se llama al abrir y de rato en rato. Devuelve un aviso si falló, o null. */
export async function siToca(now = Date.now()): Promise<string | null> {
  const d = await destino(); if (!d || !toca(d, Math.max(0, ...localList().map((x) => x.updated)), now)) return null; try { await copiar(false, now); return null; } catch (e) { return now - d.last > 3 * 24 * 3600_000 ? `La copia fuera de la app no se ha podido actualizar: ${(e as Error).message}` : null; }
}
