// Tomas de audio pegadas a los compases (función 6): lo que tocaste queda en este dispositivo para compararlo con
// lo escrito. Van también en el respaldo .zip; nunca se suben a la nube.
export interface Toma {
  id: string; song: string; t: number; /** Identidad del compás donde empieza (no su número). */ bar: number; bars: number;
  track: string; pcm: Int16Array; sr: number; /** Segundo donde cae el primer tiempo. */ offset: number; bpm: number; secs: number; /** tomas del mismo pasaje, para elegir la mejor de cada compás */ pase?: string; /** segundo donde empieza cada compás, y donde termina el último */ marks?: number[]; /** hecha uniendo otras */ unida?: boolean;
}
const DB = "mf-tomas", ST = "tomas", MAX = 24;
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }).createIndex("song", "song"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode), r = fn(t.objectStore(ST));
    t.oncomplete = () => { db.close(); res((r as IDBRequest | undefined)?.result as T); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
export const allTomas = () => tx<Toma[]>("readonly", (s) => s.getAll()).then((x) => x ?? []);
export const tomasOf = (song: string) => tx<Toma[]>("readonly", (s) => s.index("song").getAll(song)).then((x) => (x ?? []).sort((a, b) => b.t - a.t));
export const delToma = (id: string) => tx<void>("readwrite", (s) => { s.delete(id); });
export async function putToma(x: Toma) {
  await tx<void>("readwrite", (s) => { s.put(x); });
  // Se quedan las más recientes de cada canción, para no llenar el teléfono.
  for (const old of (await tomasOf(x.song)).slice(MAX)) await delToma(old.id);
}
