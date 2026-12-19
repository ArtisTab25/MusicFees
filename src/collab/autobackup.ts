// Respaldo automático: una vez por semana, sin pedirlo, la app guarda un respaldo completo (.zip) dentro del
// mismo dispositivo y conserva los 4 más recientes. Desde ahí se recupera una sola canción o una sola hoja
// sin tocar lo demás: la canción vuelve como versión (Archivo → Versiones) y la hoja como copia.
// No reemplaza al respaldo que se descarga: si se pierde el teléfono, se pierde con él.
import { exportBackup } from "./backup";
import { addVersion, docTime, putDocAt } from "./vault";
import { entryText, readZip } from "./zip";
import { newChartId, putChart, type ChartDoc } from "../modules/escenario/store";

const DB = "mf-auto", STORE = "snaps", KEEP = 4;
export const AUTO_EVERY = 7 * 24 * 3600_000;
export interface Snap { id: string; t: number; songs: number; charts: number; bytes: number; zip: Uint8Array }
export type SnapInfo = Omit<Snap, "zip">;

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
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

export async function snaps(): Promise<SnapInfo[]> {
  const all = (await tx<Snap[]>("readonly", (s) => s.getAll())) ?? [];
  return all.map(({ zip: _z, ...rest }) => rest).sort((a, b) => b.t - a.t);
}
export const getSnap = (id: string) => tx<Snap>("readonly", (s) => s.get(id));

/** Toma un respaldo ahora y deja solo los 4 más recientes. */
export async function takeSnap(now = Date.now()): Promise<SnapInfo> {
  const { zip, summary } = await exportBackup();
  const snap: Snap = { id: `auto-${now}`, t: now, songs: summary.songs, charts: summary.charts, bytes: zip.length, zip };
  await tx("readwrite", (s) => { s.put(snap); });
  const list = await snaps();
  for (const old of list.slice(KEEP)) await tx("readwrite", (s) => { s.delete(old.id); });
  const { zip: _z, ...info } = snap;
  return info;
}

/** Si pasó una semana desde el último, toma uno (en un momento tranquilo). Devuelve si lo tomó. */
export async function maybeSnap(now = Date.now()): Promise<boolean> {
  const last = (await snaps())[0];
  if (last && now - last.t < AUTO_EVERY) return false;
  await takeSnap(now);
  return true;
}

export interface SnapItem { kind: "song" | "chart"; id: string; title: string; t: number }
/** Lo que trae un respaldo: canciones y hojas, para elegir una. */
export async function snapItems(id: string): Promise<SnapItem[]> {
  const snap = await getSnap(id);
  if (!snap) return [];
  const z = await readZip(snap.zip);
  const head = JSON.parse(entryText(z, "musicfees-respaldo.json") ?? "{\"songs\":[]}") as { songs: { id: string; t: number; title?: string }[] };
  const stage = JSON.parse(entryText(z, "escenario.json") ?? "{}") as { charts?: ChartDoc[] };
  return [
    ...head.songs.filter((s) => !s.id.startsWith("__")).map((s) => ({ kind: "song" as const, id: s.id, title: s.title || "Canción sin título", t: s.t })),
    ...(stage.charts ?? []).map((c) => ({ kind: "chart" as const, id: c.id, title: c.title, t: c.t })),
  ];
}

/** Recupera una sola cosa: la canción como versión (o tal cual si ya no existe aquí); la hoja como copia. */
export async function restoreItem(snapId: string, item: SnapItem): Promise<string> {
  const snap = await getSnap(snapId);
  if (!snap) throw new Error("Ese respaldo ya no está en el dispositivo.");
  const z = await readZip(snap.zip);
  const day = new Date(snap.t).toLocaleDateString();
  if (item.kind === "song") {
    const head = JSON.parse(entryText(z, "musicfees-respaldo.json") ?? "{\"songs\":[]}") as { songs: { id: string; file: string }[] };
    const file = head.songs.find((s) => s.id === item.id)?.file;
    const json = file ? entryText(z, file) : null;
    if (!json) throw new Error("La canción no está completa en ese respaldo.");
    if ((await docTime(item.id)) == null) {
      await putDocAt(item.id, json, item.t || snap.t);
      addToList(item.id, item.title, item.t || snap.t);
      return `«${item.title}» volvió a la Biblioteca tal como estaba el ${day}.`;
    }
    await addVersion(item.id, item.title, json, `Del respaldo automático del ${day}`);
    return `Listo: la versión del ${day} quedó en Archivo → Versiones de «${item.title}». Ábrela desde ahí; la de ahora no se tocó.`;
  }
  const stage = JSON.parse(entryText(z, "escenario.json") ?? "{}") as { charts?: ChartDoc[] };
  const c = stage.charts?.find((x) => x.id === item.id);
  if (!c) throw new Error("La hoja no está en ese respaldo.");
  const { title: _t, t: _tt, ...rest } = c;
  await putChart({ ...rest, id: newChartId(), text: c.text.replace(/^([ \t]*t[ií]tulo[ \t]*:[ \t]*)(.*)$/im, `$1$2 (respaldo del ${day})`) });
  return `La hoja del ${day} quedó como copia en Tocar en vivo; la de ahora no se tocó.`;
}

function addToList(id: string, title: string, t: number) {
  try {
    const list = JSON.parse(localStorage.getItem("mf:songs") ?? "[]") as { id: string; title: string; updated: number; cloud: boolean }[];
    if (!list.some((e) => e.id === id)) list.unshift({ id, title, updated: t, cloud: !id.startsWith("local-") });
    localStorage.setItem("mf:songs", JSON.stringify(list.slice(0, 200)));
  } catch { /* sin localStorage */ }
}
