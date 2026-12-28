// Practicar con la grabación: mezcla de pistas separadas con el volumen de cada una, y su guardado en este aparato.
export type StemId = "vocals" | "drums" | "bass" | "guitar" | "piano" | "other";
export const STEM_NAME: Record<StemId, string> = { vocals: "Voz", drums: "Batería", bass: "Bajo", guitar: "Guitarra", piano: "Piano o teclado", other: "Lo demás" };
export const guessStem = (n: string): StemId => { const x = n.toLowerCase(); return /vocal|voice|voz|vox|sing/.test(x) ? "vocals" : /drum|bater|perc/.test(x) ? "drums" : /bass|bajo/.test(x) ? "bass" : /guit|gtr/.test(x) ? "guitar" : /piano|key|tecla|synth|sinte|organ/.test(x) ? "piano" : "other"; };
export type Stems = Partial<Record<StemId, Int16Array>>;
export function monoPcm(L: Float32Array, R: Float32Array): Int16Array { const o = new Int16Array(L.length); for (let i = 0; i < o.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round((L[i] + (R[i] ?? L[i])) * 16383.5))); return o; }
/** Mezcla con el volumen de cada pista. Si se pasa de fuerte, baja todo por igual en vez de recortar. */
export function mix(s: Stems, vol: Partial<Record<StemId, number>>): Int16Array {
  const ks = (Object.keys(s) as StemId[]).filter((k) => (vol[k] ?? 1) > 0), n = Math.max(1, ...(Object.keys(s) as StemId[]).map((k) => s[k]!.length)), a = new Float32Array(n); for (const k of ks) { const x = s[k]!, g = vol[k] ?? 1; for (let i = 0; i < x.length; i++) a[i] += x[i] * g; }
  let p = 0; for (let i = 0; i < n; i++) { const v = Math.abs(a[i]); if (v > p) p = v; } const g = p > 32000 ? 32000 / p : 1, o = new Int16Array(n); for (let i = 0; i < n; i++) o[i] = Math.round(a[i] * g); return o;
}
export function wav(x: Int16Array, sr: number): Blob { const h = new DataView(new ArrayBuffer(44)), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); }; w(0, "RIFF"); h.setUint32(4, 36 + x.length * 2, true); w(8, "WAVEfmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, sr, true); h.setUint32(28, sr * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, "data"); h.setUint32(40, x.length * 2, true); return new Blob([h.buffer, x as Int16Array<ArrayBuffer>], { type: "audio/wav" }); }
/** Qué pistas casi no traen nada (la separación dejó puro resto). */
export const silent = (x: Int16Array) => { let s = 0; const step = 16; for (let i = 0; i < x.length; i += step) s += x[i] * x[i]; return Math.sqrt((s * step) / Math.max(1, x.length)) < 60; };
export interface Pract { id: string; name: string; at: number; sr: number; secs: number; stems: Stems }
const DB = "mf-practica", ST = "canciones", MAX = 3;
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: "id" }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx<T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(ST, m), r = f(t.objectStore(ST)); t.oncomplete = () => { db.close(); ok(r.result as T); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }); }
/** Lista sin cargar el audio en memoria. */
export interface PractInfo extends Omit<Pract, "stems"> { /** pistas que trae y lo que pesan */ kinds: StemId[]; bytes: number }
export async function listPract(): Promise<PractInfo[]> { const db = await open(); return new Promise((ok, no) => { const out: PractInfo[] = [], t = db.transaction(ST, "readonly"), r = t.objectStore(ST).openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; const { stems, ...rest } = c.value as Pract, kinds = Object.keys(stems) as StemId[]; out.push({ ...rest, kinds, bytes: kinds.reduce((a, k) => a + stems[k]!.byteLength, 0) }); c.continue(); }; t.oncomplete = () => { db.close(); ok(out.sort((a, b) => b.at - a.at)); }; t.onerror = () => { db.close(); no(t.error); }; }); }
export const getPract = (id: string) => tx<Pract | undefined>("readonly", (s) => s.get(id));
export const delPract = (id: string) => tx<void>("readwrite", (s) => s.delete(id));
export async function putPract(p: Pract) { await tx<void>("readwrite", (s) => s.put(p)); for (const old of (await listPract()).slice(MAX)) await delPract(old.id); }
