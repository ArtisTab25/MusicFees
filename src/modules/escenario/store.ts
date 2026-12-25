// Hojas y repertorios de Escenario, guardados en este dispositivo (IndexedDB, base propia para no tocar
// la de canciones). Cada músico tiene lo suyo: no se sincroniza con nadie; se manda una copia si se quiere.
import { validInk, type Ink } from "./ink";
import type { Keep, LiveLink, PhraseRef, Snip } from "./live";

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
  /** Foto de la hoja a mano para «calcarla» (JPEG reducido, como data URL). */
  photo?: string;
  /** Liga con su canción: la hoja se arma desde ella (fase 14). */
  link?: LiveLink;
}
export interface SetList { id: string; name: string; date: string; items: string[]; t: number; /** Fechas en que se tocó (historial de tocadas). */ played?: number[] }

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

export const titleFromText = (text: string) => /^[ \t]*t[ií]tulo[ \t]*:[ \t]*(\S.*)$/im.exec(text)?.[1].trim() || "Hoja sin título";

export async function charts(): Promise<ChartDoc[]> {
  return ((await tx<ChartDoc[]>(CH, "readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.t - a.t);
}
export const getChart = (id: string) => tx<ChartDoc>(CH, "readonly", (s) => s.get(id));
export async function putChart(d: Omit<ChartDoc, "title" | "t"> & { t?: number }): Promise<ChartDoc> {
  const doc: ChartDoc = { ...d, title: titleFromText(d.text), t: d.t ?? Date.now() };
  await tx(CH, "readwrite", (s) => { s.put(doc); });
  queue({ kind: "chart", id: doc.id, data: doc, t: doc.t, deleted: false });
  return doc;
}
export async function deleteChart(id: string) { await tx(CH, "readwrite", (s) => { s.delete(id); }); bury("chart", id); }
export const newChartId = () => "hoja-" + crypto.randomUUID();

export async function setlists(): Promise<SetList[]> {
  return ((await tx<SetList[]>(SL, "readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.t - a.t);
}
export async function putSetlist(l: SetList) { const row = { ...l, t: Date.now() }; await tx(SL, "readwrite", (s) => { s.put(row); }); queue({ kind: "setlist", id: row.id, data: row, t: row.t, deleted: false }); }
export async function deleteSetlist(id: string) { await tx(SL, "readwrite", (s) => { s.delete(id); }); bury("setlist", id); }
/** Historial: anota que el repertorio se tocó hoy (una vez cada 3 horas como máximo). */
export async function markPlayed(id: string) {
  const l = (await setlists()).find((x) => x.id === id);
  if (!l) return;
  const now = Date.now(), last = l.played?.[l.played.length - 1] ?? 0;
  if (now - last < 3 * 3600_000) return;
  await putSetlist({ ...l, played: [...(l.played ?? []), now].slice(-100) });
}

/** Para el respaldo .zip: todo, y al restaurar gana lo guardado más recientemente. */
export async function exportAll() { return { charts: await charts(), setlists: await setlists() }; }
export async function mergeAll(data: { charts?: ChartDoc[]; setlists?: SetList[] }): Promise<number> {
  let n = 0;
  const mine = new Map((await charts()).map((c) => [c.id, c.t]));
  for (const c of data.charts ?? []) if (c?.id && typeof c.text === "string" && (mine.get(c.id) ?? -1) < c.t) { await rawChart(c); n++; }
  const lists = new Map((await setlists()).map((l) => [l.id, l.t]));
  for (const l of data.setlists ?? []) if (l?.id && Array.isArray(l.items) && (lists.get(l.id) ?? -1) < l.t) { await rawSet(l); n++; }
  return n;
}
/** Guarda tal cual lo que llega de afuera (respaldo o nube), limpiándolo; no lo vuelve a mandar a la nube. */
async function rawChart(c: ChartDoc) {
  await tx(CH, "readwrite", (s) => { s.put({ id: c.id, text: String(c.text).slice(0, 200_000), notes: cleanHtml(c.notes ?? ""), shapes: c.shapes && typeof c.shapes === "object" ? c.shapes : {}, title: titleFromText(String(c.text)), t: Number(c.t) || Date.now(), from: typeof c.from === "string" ? c.from : undefined, transpose: clampSemis(c.transpose), bpm: clampBpm(c.bpm), ink: validInk(c.ink), photo: validPhoto(c.photo), link: validLink(c.link) }); });
}
async function rawSet(l: SetList) {
  await tx(SL, "readwrite", (s) => { s.put({ id: l.id, name: String(l.name ?? "Repertorio").slice(0, 120), date: String(l.date ?? "").slice(0, 10), items: l.items.map(String).slice(0, 300), t: Number(l.t) || Date.now(), played: Array.isArray(l.played) ? l.played.filter((x) => typeof x === "number").slice(-100) : [] }); });
}

// ---------- nube (migración 007) ----------
export interface StageRow { kind: "chart" | "setlist"; id: string; data: unknown; t: number; deleted: boolean }
export interface Remote { pull: (since: number) => Promise<StageRow[]>; push: (rows: StageRow[]) => Promise<void> }
let remote: Remote | null = null, timer = 0;
const pending = new Map<string, StageRow>();
export let syncState: "off" | "ok" | "busy" | "error" = "off";
export function setRemote(r: Remote | null) { remote = r; syncState = r ? "ok" : "off"; }
const DEAD = "mf:stage:dead";
const deadList = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(DEAD) || "{}"); } catch { return {}; } };
function bury(kind: StageRow["kind"], id: string) {
  const t = Date.now(), d = deadList(); d[`${kind}:${id}`] = t;
  try { localStorage.setItem(DEAD, JSON.stringify(d)); } catch { /* lleno */ }
  queue({ kind, id, data: {}, t, deleted: true });
}
function queue(row: StageRow) {
  if (!remote) return;
  pending.set(`${row.kind}:${row.id}`, row);
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 1500) as unknown as number;
}
export async function flush() {
  if (!remote || !pending.size) return;
  const rows = [...pending.values()];
  pending.clear();
  try { syncState = "busy"; await remote.push(rows); syncState = "ok"; }
  catch { for (const r of rows) if (!pending.has(`${r.kind}:${r.id}`)) pending.set(`${r.kind}:${r.id}`, r); syncState = "error"; }
}
/** Junta este dispositivo con la nube: gana lo guardado más recientemente; los borrados viajan como lápidas. */
export async function syncNow(): Promise<{ down: number; up: number }> {
  if (!remote) return { down: 0, up: 0 };
  // Lo pendiente de subir entra en esta vuelta (si no, podría subir después una versión vieja encima).
  clearTimeout(timer); pending.clear();
  syncState = "busy";
  try {
    const rows = await remote.pull(0);
    const chs = new Map((await charts()).map((c) => [c.id, c])), sls = new Map((await setlists()).map((l) => [l.id, l]));
    const dead = deadList(), seen = new Map<string, StageRow>();
    let down = 0, up = 0;
    for (const r of rows) {
      seen.set(`${r.kind}:${r.id}`, r);
      const local = r.kind === "chart" ? chs.get(r.id) : sls.get(r.id), lt = local?.t ?? dead[`${r.kind}:${r.id}`] ?? -1;
      if (lt >= r.t) continue;
      if (r.deleted) { if (local) { await tx(r.kind === "chart" ? CH : SL, "readwrite", (s) => { s.delete(r.id); }); down++; } continue; }
      const d = r.data as ChartDoc & SetList;
      if (r.kind === "chart" && typeof d?.text === "string") { await rawChart({ ...d, id: r.id, t: r.t }); down++; }
      if (r.kind === "setlist" && Array.isArray(d?.items)) { await rawSet({ ...d, id: r.id, t: r.t }); down++; }
    }
    const push: StageRow[] = [];
    for (const c of chs.values()) { const r = seen.get(`chart:${c.id}`); if (!r || r.t < c.t) push.push({ kind: "chart", id: c.id, data: c, t: c.t, deleted: false }); }
    for (const l of sls.values()) { const r = seen.get(`setlist:${l.id}`); if (!r || r.t < l.t) push.push({ kind: "setlist", id: l.id, data: l, t: l.t, deleted: false }); }
    for (const [k, t] of Object.entries(dead)) {
      const [kind, id] = k.split(":") as [StageRow["kind"], string], r = seen.get(k);
      if (r && !r.deleted && r.t < t) push.push({ kind, id, data: {}, t, deleted: true });
    }
    for (let i = 0; i < push.length; i += 50) await remote.push(push.slice(i, i + 50));
    up = push.length;
    syncState = "ok";
    return { down, up };
  } catch (e) { syncState = "error"; throw e; }
}

/** Copia que se manda a otro músico: un .mfhoja (JSON) con el texto, las notas y las figuras. */
export function toFile(d: ChartDoc): string {
  return JSON.stringify({ app: "MusicFees", kind: "hoja", v: 1, text: d.text, notes: d.notes, shapes: d.shapes, transpose: d.transpose ?? 0, bpm: d.bpm, ink: d.ink ?? [], photo: d.photo, ...(d.link?.snips.length ? { frases: { ids: d.link.ids, snips: d.link.snips } } : {}) }, null, 1);
}
/** Lee un .mfhoja o un texto plano (una hoja escrita en el bloc de notas también sirve). */
/** Entre −6 y +6 medios tonos (más allá es lo mismo una octava abajo o arriba). */
export const validPhoto = (x: unknown) => (typeof x === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x) && x.length < 1_400_000 ? x : undefined);
export const clampBpm = (n: unknown) => { const v = Math.round(Number(n)); return v >= 20 && v <= 400 ? v : undefined; };
export const clampSemis = (n: unknown) => { const v = Math.round(Number(n) || 0); return ((((v + 6) % 12) + 12) % 12) - 6; };
export function fromFile(content: string): Pick<ChartDoc, "text" | "notes" | "shapes" | "transpose" | "bpm" | "ink" | "photo" | "link"> {
  const t = content.trim();
  if (t.startsWith("{")) {
    const j = JSON.parse(t) as { kind?: string; text?: unknown; notes?: unknown; shapes?: unknown; transpose?: unknown; bpm?: unknown; ink?: unknown; photo?: unknown; frases?: { ids?: unknown; snips?: unknown } };
    if (j.kind !== "hoja" || typeof j.text !== "string") throw new Error("Ese archivo no es una hoja de MusicFees.");
    const shapes: Record<string, number> = {};
    if (j.shapes && typeof j.shapes === "object") for (const [k, v] of Object.entries(j.shapes)) if (Number.isInteger(v)) shapes[k] = v as number;
    return { text: j.text.slice(0, 200_000), notes: cleanHtml(typeof j.notes === "string" ? j.notes : ""), shapes, transpose: clampSemis(j.transpose), bpm: clampBpm(j.bpm), ink: validInk(j.ink), photo: validPhoto(j.photo), link: j.frases ? validLink({ ...j.frases, song: "", phrases: [], pin: true }) : undefined };
  }
  return { text: content.slice(0, 200_000), notes: "", shapes: {}, transpose: 0, ink: [] };
}

const num = (x: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number(x) || 0));
const str = (x: unknown, n = 200) => (typeof x === "string" ? x.slice(0, n) : "");
const VIEWS = ["tab", "staff", "rhythm"] as const, view = (x: unknown) => VIEWS.find((v) => v === x) ?? "staff";
const arr = (x: unknown, n: number): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((y) => y && typeof y === "object").slice(0, n) : []);
/** La liga que llega de afuera (nube, respaldo o copia) se rehace campo por campo: de ahí sale un dibujo SVG. */
export function validLink(x: unknown): LiveLink | undefined {
  if (!x || typeof x !== "object") return undefined;
  const l = x as Record<string, unknown>, ids = Array.isArray(l.ids) ? l.ids.map(Number).filter(Number.isFinite).slice(0, 5000) : [];
  const phrases: PhraseRef[] = arr(l.phrases, 400).map((p) => ({ id: str(p.id), t: num(p.t, 0, 999), tn: str(p.tn), a: Number(p.a) || 0, n: num(p.n, 1, 64), view: view(p.view), ...(p.label ? { label: str(p.label) } : {}), ...(p.auto ? { auto: true } : {}) }));
  const snips: Snip[] = arr(l.snips, 800).map((s) => ({ id: str(s.id), label: str(s.label), view: view(s.view), ...(Array.isArray(s.tun) ? { tun: s.tun.slice(0, 12).map((n) => num(n, 0, 127)) } : {}), ...(s.bass ? { bass: true } : {}), ...(s.drums ? { drums: true } : {}),
    bars: arr(s.bars, 64).map((b) => ({ id: Number(b.id) || 0, beats: arr(b.beats, 128).map((t) => ({ dur: num(t.dur, 1, 64), dots: num(t.dots, 0, 2), tup: num(t.tup, 0, 13), ...(t.tupd ? { tupd: num(t.tupd, 1, 16) } : {}), ...(t.slur ? { slur: Math.round(num(t.slur, 1, 127)) } : {}), notes: arr(t.notes, 16).map((n) => ({ ...(n.pitch != null ? { pitch: Math.round(num(n.pitch, 0, 127)) } : {}), ...(n.str != null ? { str: Math.round(num(n.str, 1, 12)), fret: Math.round(num(n.fret, 0, 36)) } : {}), ...(n.drum != null ? { drum: num(n.drum, 0, 127) } : {}), fx: (Array.isArray(n.fx) ? n.fx : []).filter((f): f is "tie" => ["tie", "dead", "accent", "ghost"].includes(f as string)) })) })) })) }));
  const keep: Record<string, Keep> = {}; for (const [k, v] of Object.entries((l.keep ?? {}) as Record<string, Record<string, unknown>>).slice(0, 2000)) if (v && typeof v === "object") keep[k] = { ...(v.lyric ? { lyric: str(v.lyric, 400) } : {}), ...(v.text ? { text: str(v.text) } : {}), ...(v.cell ? { cell: str(v.cell) } : {}), ...(v.rest ? { rest: num(v.rest, 2, 999) } : {}) };
  const notes: Record<string, string[]> = {}; for (const [k, v] of Object.entries((l.notes ?? {}) as Record<string, unknown>).slice(0, 500)) if (Array.isArray(v)) notes[k] = v.map((y) => str(y, 400)).slice(0, 20);
  const old = l.old as { text?: unknown; ink?: unknown } | undefined;
  return { song: str(l.song), ids, phrases, snips, keep, notes, ...(l.part ? { part: str(l.part) } : {}), ...(l.pin ? { pin: true } : {}), ...(l.attacca ? { attacca: true } : {}), ...(Array.isArray(l.hide) ? { hide: l.hide.map((y) => str(y)).slice(0, 800) } : {}), ...(old && typeof old.text === "string" ? { old: { text: old.text.slice(0, 200_000), ink: validInk(old.ink) } } : {}) };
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
