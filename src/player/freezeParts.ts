// Congelar por partes: el audio de cada pista congelada se guarda aparte en el disco del dispositivo (en 16
// bits, la mitad de lo que ocupa en memoria), y en memoria solo queda la mezcla. Al editar una pista se resta
// su parte de la mezcla y solo esa vuelve a sonar en vivo; las demás siguen congeladas. Al congelar otra vez
// solo se calcula la que faltaba.
const DB = "mf-freeze", STORE = "parts";

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req ? (req.result as T) : undefined);
    t.onerror = () => rej(t.error);
  }));
}

/** Float32 (−1…1) → Int16, con recorte. */
export function toInt16(f: Float32Array): Int16Array {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) { const v = f[i]; o[i] = v >= 1 ? 32767 : v <= -1 ? -32767 : Math.round(v * 32767); }
  return o;
}
/** Resta (sign −1) o suma (+1) una parte guardada a la mezcla, en su lugar. */
export function addPart(mix: Float32Array, part: Int16Array, sign: 1 | -1) {
  const n = Math.min(mix.length, part.length), k = sign / 32767;
  for (let i = 0; i < n; i++) mix[i] += part[i] * k;
}

const key = (song: string, t: number) => `${song}:${t}`;
export const putPart = (song: string, t: number, wet: Float32Array) => tx("readwrite", (s) => { s.put(toInt16(wet), key(song, t)); });
export const getPart = (song: string, t: number) => tx<Int16Array>("readonly", (s) => s.get(key(song, t)));
export const delPart = (song: string, t: number) => tx("readwrite", (s) => { s.delete(key(song, t)); });
/** Borra todas las partes (de una canción, o de todas). */
export async function clearParts(song?: string) {
  await tx("readwrite", (s) => {
    if (!song) { s.clear(); return; }
    s.delete(IDBKeyRange.bound(`${song}:`, `${song}:\uffff`));
  });
}
