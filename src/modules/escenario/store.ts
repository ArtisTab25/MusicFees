// Hojas y repertorios de Escenario, guardados en este dispositivo (IndexedDB, base propia para no tocar
// la de canciones). Cada músico tiene lo suyo: no se sincroniza con nadie; se manda una copia si se quiere.
import { validInk, type Ink } from "./ink";

export interface ChartDoc {
  id: string;
  /** Texto de la hoja (el formato que se escribe). */
  text: string;
  /** Notas para en vivo de la pieza (HTML ya limpiado: negritas, color, listas). */
  notes: string;
  /** Figura elegida por acorde: nombre → índice de posición de guitarra. */
  shapes: Record<string, number>;
  title: string;
  t: number;
  /** Canción de la que salió (puente desde una canción analizada), si salió de una. */
  from?: string;
  /** Medios tonos para tocarla más arriba o más abajo (no cambia el texto). */
  transpose?: number;
  /** Tempo para tocarla hoy (si la banda la lleva más rápida o más lenta); sin él, el de la hoja. */
  bpm?: number;
  /** Anotaciones a mano (trazos y flechas pegados a cada compás). */
  ink?: Ink[];
}
export interface SetList { id: string; name: string; date: string; items: string[]; t: number }

const DB = "mf-escenario", CH = "charts", SL = "setlists";
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(CH)) d.createObjectStore(CH, { keyPath: "id" });
      if (!d.objectStoreNames.contains(SL)) d.createObjectStore(SL, { keyPath: "id" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req ? (req.result as T) : undefined);
    t.onerror = () => rej(t.error);
  }));
}

export const titleFromText = (text: string) => /^\s*t[ií]tulo\s*:\s*(.+)$/im.exec(text)?.[1].trim() || "Hoja sin título";

export async function charts(): Promise<ChartDoc[]> {
  return ((await tx<ChartDoc[]>(CH, "readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.t - a.t);
}
export const getChart = (id: string) => tx<ChartDoc>(CH, "readonly", (s) => s.get(id));
export async function putChart(d: Omit<ChartDoc, "title" | "t"> & { t?: number }): Promise<ChartDoc> {
  const doc: ChartDoc = { ...d, title: titleFromText(d.text), t: d.t ?? Date.now() };
  await tx(CH, "readwrite", (s) => { s.put(doc); });
  return doc;
}
export const deleteChart = (id: string) => tx(CH, "readwrite", (s) => { s.delete(id); });
export const newChartId = () => "hoja-" + crypto.randomUUID();

export async function setlists(): Promise<SetList[]> {
  return ((await tx<SetList[]>(SL, "readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.t - a.t);
}
export async function putSetlist(l: SetList) { await tx(SL, "readwrite", (s) => { s.put({ ...l, t: Date.now() }); }); }
export const deleteSetlist = (id: string) => tx(SL, "readwrite", (s) => { s.delete(id); });

/** Para el respaldo .zip: todo, y al restaurar gana lo guardado más recientemente. */
export async function exportAll() { return { charts: await charts(), setlists: await setlists() }; }
export async function mergeAll(data: { charts?: ChartDoc[]; setlists?: SetList[] }): Promise<number> {
  let n = 0;
  const mine = new Map((await charts()).map((c) => [c.id, c.t]));
  for (const c of data.charts ?? []) if (c?.id && typeof c.text === "string" && (mine.get(c.id) ?? -1) < c.t) {
    await tx(CH, "readwrite", (s) => { s.put({ id: c.id, text: c.text, notes: cleanHtml(c.notes ?? ""), shapes: c.shapes ?? {}, title: titleFromText(c.text), t: c.t, from: c.from, transpose: clampSemis(c.transpose), bpm: clampBpm(c.bpm), ink: validInk(c.ink) }); });
    n++;
  }
  const lists = new Map((await setlists()).map((l) => [l.id, l.t]));
  for (const l of data.setlists ?? []) if (l?.id && Array.isArray(l.items) && (lists.get(l.id) ?? -1) < l.t) {
    await tx(SL, "readwrite", (s) => { s.put({ id: l.id, name: String(l.name ?? "Repertorio"), date: String(l.date ?? ""), items: l.items.map(String), t: l.t }); });
    n++;
  }
  return n;
}

/** Copia que se manda a otro músico: un .mfhoja (JSON) con el texto, las notas y las figuras. */
export function toFile(d: ChartDoc): string {
  return JSON.stringify({ app: "MusicFees", kind: "hoja", v: 1, text: d.text, notes: d.notes, shapes: d.shapes, transpose: d.transpose ?? 0, bpm: d.bpm, ink: d.ink ?? [] }, null, 1);
}
/** Lee un .mfhoja o un texto plano (una hoja escrita en el bloc de notas también sirve). */
/** Entre −6 y +6 medios tonos (más allá es lo mismo una octava abajo o arriba). */
export const clampBpm = (n: unknown) => { const v = Math.round(Number(n)); return v >= 20 && v <= 400 ? v : undefined; };
export const clampSemis = (n: unknown) => { const v = Math.round(Number(n) || 0); return ((((v + 6) % 12) + 12) % 12) - 6; };
export function fromFile(content: string): Pick<ChartDoc, "text" | "notes" | "shapes" | "transpose" | "bpm" | "ink"> {
  const t = content.trim();
  if (t.startsWith("{")) {
    const j = JSON.parse(t) as { kind?: string; text?: unknown; notes?: unknown; shapes?: unknown; transpose?: unknown; bpm?: unknown; ink?: unknown };
    if (j.kind !== "hoja" || typeof j.text !== "string") throw new Error("Ese archivo no es una hoja de MusicFees.");
    const shapes: Record<string, number> = {};
    if (j.shapes && typeof j.shapes === "object") for (const [k, v] of Object.entries(j.shapes)) if (Number.isInteger(v)) shapes[k] = v as number;
    return { text: j.text.slice(0, 200_000), notes: cleanHtml(typeof j.notes === "string" ? j.notes : ""), shapes, transpose: clampSemis(j.transpose), bpm: clampBpm(j.bpm), ink: validInk(j.ink) };
  }
  return { text: content.slice(0, 200_000), notes: "", shapes: {}, transpose: 0, ink: [] };
}

/** Deja solo negritas, cursivas, listas, saltos y color de letra: lo demás (scripts, enlaces, estilos) se quita. */
export function cleanHtml(html: string): string {
  if (!html) return "";
  if (typeof DOMParser === "undefined") return html.replace(/<[^>]*>/g, "");
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const OK = new Set(["B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "BR", "P", "DIV", "SPAN", "FONT"]);
  const walk = (el: Element): string => [...el.childNodes].map((n) => {
    if (n.nodeType === 3) return (n.textContent ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    if (n.nodeType !== 1) return "";
    const e = n as Element, inner = walk(e);
    if (!OK.has(e.tagName)) return inner;
    const color = (e.getAttribute("color") || /color\s*:\s*([^;"]+)/i.exec(e.getAttribute("style") ?? "")?.[1] || "").trim();
    const safe = /^(#[0-9a-f]{3,8}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)|[a-z]+)$/i.test(color) ? color : "";
    const tag = e.tagName === "FONT" ? "span" : e.tagName.toLowerCase();
    if (tag === "br") return "<br>";
    return `<${tag}${safe ? ` style="color:${safe}"` : ""}>${inner}</${tag}>`;
  }).join("");
  return walk(doc.body.firstElementChild!).slice(0, 50_000);
}
