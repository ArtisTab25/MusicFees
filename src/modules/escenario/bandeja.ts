// Bandeja de revisión y ensayos grabados (fase 14). Todo queda en este dispositivo: el audio nunca sube a la nube.
/** Idea grabada en vivo (con candado o al vuelo): se escribe o se descarta después, con calma. */
export interface Idea { id: string; t: number; chart: string; title: string; song: string; /** identidad del compás */ bar: number; n: number; bpm: number; /** segundo del primer tiempo si sonaba la hoja; null: libre */ offset: number | null; pcm: Int16Array; sr: number; secs: number }
/** Ensayo completo: audio comprimido con marcas de pieza y sección, y comentarios con su momento. */
export interface Ensayo { id: string; t: number; title: string; set?: string; charts: string[]; blob: Blob; secs: number; marks: { s: number; label: string }[]; notes: { s: number; text: string }[] }

const DB = "mf-bandeja";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("ideas", { keyPath: "id" }); r.result.createObjectStore("ensayos", { keyPath: "id" }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(st: "ideas" | "ensayos", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(st, mode), r = fn(t.objectStore(st));
    t.oncomplete = () => { db.close(); res((r as IDBRequest | undefined)?.result as T); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
export const ideas = () => tx<Idea[]>("ideas", "readonly", (s) => s.getAll()).then((l) => (l ?? []).sort((a, b) => b.t - a.t));
export const putIdea = (x: Idea) => tx<void>("ideas", "readwrite", (s) => { s.put(x); });
export const delIdea = (id: string) => tx<void>("ideas", "readwrite", (s) => { s.delete(id); });
export const ensayos = () => tx<Ensayo[]>("ensayos", "readonly", (s) => s.getAll()).then((l) => (l ?? []).sort((a, b) => b.t - a.t));
export const putEnsayo = (x: Ensayo) => tx<void>("ensayos", "readwrite", (s) => { s.put(x); });
export const delEnsayo = (id: string) => tx<void>("ensayos", "readwrite", (s) => { s.delete(id); });

/** Grabación del ensayo: sigue viva al pasar de una pieza a otra del repertorio. */
export class EnsayoRec {
  readonly t0 = Date.now(); marks: Ensayo["marks"] = []; charts = new Set<string>();
  private rec: MediaRecorder; private chunks: Blob[] = [];
  constructor(private stream: MediaStream, public title: string, private set?: string) {
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x));
    this.rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 96000 });
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.start(5000);
  }
  get secs() { return (Date.now() - this.t0) / 1000; }
  /** La misma marca dos veces seguidas no se repite. */
  mark(label: string) { const l = this.marks[this.marks.length - 1]; if (label && l?.label !== label) this.marks.push({ s: Math.round(this.secs * 10) / 10, label }); }
  async stop(): Promise<Ensayo> {
    const secs = this.secs;
    await new Promise<void>((r) => { this.rec.onstop = () => r(); this.rec.stop(); });
    this.stream.getTracks().forEach((t) => t.stop());
    const x: Ensayo = { id: `ensayo-${crypto.randomUUID()}`, t: this.t0, title: this.title, ...(this.set ? { set: this.set } : {}), charts: [...this.charts], blob: new Blob(this.chunks, { type: this.rec.mimeType || "audio/webm" }), secs, marks: this.marks, notes: [] };
    await putEnsayo(x); return x;
  }
}
