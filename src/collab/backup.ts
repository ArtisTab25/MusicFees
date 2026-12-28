// Respaldo completo del dispositivo en un .zip: canciones, versiones, papelera, biblioteca y preferencias.
// Sirve para cambiar de teléfono, para reinstalar la app (p. ej. al cambiar la llave de firma del APK)
// y como copia de seguridad. No lleva la sesión de la nube ni los modelos descargados.
import { APP_VERSION } from "../config";
import { allDocs, allTrash, allVersions, docTime, mergeTrash, mergeVersions, putDocAt, type TrashItem, type Version } from "./vault";
import { entryText, makeZip, readZip, textEntry, type ZipEntry } from "./zip";
import { exportAll as stageAll, mergeAll as mergeStage } from "../modules/escenario/store";

/** Claves de localStorage que viajan en el respaldo (las demás son del dispositivo o de la sesión). */
const SKIP = new Set(["mf:client", "mf:pending", "mf:trackclip"]);
const keep = (k: string) => k.startsWith("mf:") && !SKIP.has(k) && !k.startsWith("mf:doc:") && !k.startsWith("mf:cv:");
const safeName = (id: string) => encodeURIComponent(id).replace(/%/g, "_");

export interface BackupSummary { songs: number; versions: number; trash: number; charts: number; /** grabaciones de práctica */ recs?: number; bytes: number; created: string; app: string }

/** Canción de la nube que se agrega al respaldo (gana la más nueva entre ella y la copia de este dispositivo). */
export interface CloudDoc { id: string; json: string; t: number }
/** `practica`: también las grabaciones separadas de «Practicar con la grabación» (pesan mucho). */
export async function exportBackup(cloud: CloudDoc[] = [], practica = false): Promise<{ zip: Uint8Array; summary: BackupSummary }> {
  const docs = (await allDocs()).filter((d) => !d.id.startsWith("__base:"));
  for (const c of cloud) {
    const i = docs.findIndex((d) => d.id === c.id);
    if (i < 0) docs.push(c); else if (c.t > docs[i].t) docs[i] = { ...docs[i], json: c.json, t: c.t };
  }
  const versions = await allVersions().catch(() => [] as Version[]);
  const trash = await allTrash().catch(() => [] as TrashItem[]);
  const stage = await stageAll().catch(() => ({ charts: [], setlists: [] }));
  const ls: Record<string, string> = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (keep(k)) ls[k] = localStorage.getItem(k) ?? ""; } } catch { /* sin localStorage */ }
  const created = new Date().toISOString();
  const index = docs.map((d) => ({ id: d.id, t: d.t, title: titleOf(d.json), file: `canciones/${safeName(d.id)}.json` }));
  const entries: ZipEntry[] = [
    textEntry("musicfees-respaldo.json", JSON.stringify({ app: "MusicFees", format: 1, version: APP_VERSION, created, songs: index }, null, 1)),
    textEntry("preferencias.json", JSON.stringify(ls)),
    textEntry("versiones.json", JSON.stringify(versions)),
    textEntry("papelera.json", JSON.stringify(trash)),
    // Hojas de cifrado y repertorios de «Tocar en vivo».
    textEntry("escenario.json", JSON.stringify(stage)),
    ...docs.map((d, i) => textEntry(index[i].file, d.json)),
  ];
  // Cuaderno de ideas: datos en JSON y el audio aparte (PCM de 16 bits).
  try {
    const { listIdeas } = await import("../compose/ideas");
    const ideas = await listIdeas();
    if (ideas.length) {
      entries.push(textEntry("cuaderno.json", JSON.stringify(ideas.map(({ pcm: _p, ...rest }) => rest))));
      for (const i of ideas) entries.push({ name: `cuaderno/${safeName(i.id)}.pcm`, data: new Uint8Array(i.pcm.buffer, i.pcm.byteOffset, i.pcm.byteLength) });
    }
  } catch { /* sin cuaderno */ }
  // Tomas de audio pegadas a los compases.
  try {
    const { allTomas } = await import("../compose/tomas"), ts = await allTomas();
    if (ts.length) {
      entries.push(textEntry("tomas.json", JSON.stringify(ts.map(({ pcm: _p, ...rest }) => rest))));
      for (const t of ts) entries.push({ name: `tomas/${safeName(t.id)}.pcm`, data: new Uint8Array(t.pcm.buffer, t.pcm.byteOffset, t.pcm.byteLength) });
    }
  } catch { /* sin tomas */ }
  // Bandeja de Tocar en vivo y ensayos grabados.
  try {
    const { ideas, ensayos } = await import("../modules/escenario/bandeja"), a = await ideas(), e = await ensayos();
    if (a.length || e.length) {
      entries.push(textEntry("bandeja.json", JSON.stringify({ ideas: a.map(({ pcm: _p, ...x }) => x), ensayos: e.map(({ blob, ...x }) => ({ ...x, type: blob.type })) })));
      for (const x of a) entries.push({ name: `bandeja/${safeName(x.id)}.pcm`, data: new Uint8Array(x.pcm.buffer, x.pcm.byteOffset, x.pcm.byteLength) });
      for (const x of e) entries.push({ name: `ensayos/${safeName(x.id)}`, data: new Uint8Array(await x.blob.arrayBuffer()) });
    }
  } catch { /* sin bandeja */ }
  // Lo que el lector aprendió de tu letra.
  try { const m = await (await import("../leer/mano/memoria")).sacar(); if (m) entries.push(textEntry("letra.json", JSON.stringify(m))); } catch { /* sin memoria */ }
  let recs = 0;
  if (practica) try {
    const { listPract, getPract } = await import("../grabar/pista"), meta: unknown[] = [];
    for (const i of await listPract()) { const p = await getPract(i.id); if (!p) continue; const { stems, ...rest } = p; meta.push({ ...rest, kinds: Object.keys(stems) }); for (const [k, x] of Object.entries(stems)) entries.push({ name: `practica/${safeName(p.id)}/${k}.pcm`, data: new Uint8Array(x!.buffer, x!.byteOffset, x!.byteLength) }); recs++; }
    if (meta.length) entries.push(textEntry("practica.json", JSON.stringify(meta)));
  } catch { /* sin grabaciones */ }
  const zip = await makeZip(entries);
  return { zip, summary: { songs: docs.length, versions: versions.length, trash: trash.length, charts: stage.charts.length, recs, bytes: zip.length, created, app: APP_VERSION } };
}

export interface RestoreResult { songsNew: number; songsUpdated: number; songsKept: number; versions: number; trash: number; prefs: number; charts: number; ideas?: number; recs?: number }

/** Restaura sin borrar nada: si una canción está en los dos lados queda la guardada más recientemente. */
export async function importBackup(bytes: Uint8Array): Promise<RestoreResult> {
  const z = await readZip(bytes);
  const headText = entryText(z, "musicfees-respaldo.json");
  if (!headText) throw new Error("Ese .zip no es un respaldo de MusicFees.");
  const head = JSON.parse(headText) as { format: number; songs: { id: string; t: number; title?: string; file: string }[] };
  if (head.format !== 1) throw new Error("Ese respaldo es de una versión más nueva de MusicFees: actualiza la app primero.");
  const r: RestoreResult = { songsNew: 0, songsUpdated: 0, songsKept: 0, versions: 0, trash: 0, prefs: 0, charts: 0 };
  for (const s of head.songs) {
    const json = entryText(z, s.file);
    if (!json) continue;
    const mine = await docTime(s.id);
    if (mine == null) { await putDocAt(s.id, json, s.t || Date.now()); r.songsNew++; }
    else if (s.t > mine) { await putDocAt(s.id, json, s.t); r.songsUpdated++; }
    else r.songsKept++;
  }
  try { r.versions = await mergeVersions(JSON.parse(entryText(z, "versiones.json") ?? "[]")); } catch { /* sin versiones */ }
  try { r.trash = await mergeTrash(JSON.parse(entryText(z, "papelera.json") ?? "[]")); } catch { /* sin papelera */ }
  try { r.charts = await mergeStage(JSON.parse(entryText(z, "escenario.json") ?? "{}")); } catch { /* respaldo anterior a Escenario */ }
  try {
    const meta = JSON.parse(entryText(z, "cuaderno.json") ?? "[]") as Omit<import("../compose/ideas").Idea, "pcm">[];
    if (meta.length) {
      const { listIdeas, putIdea } = await import("../compose/ideas");
      const have = new Set((await listIdeas()).map((i) => i.id));
      for (const m of meta) {
        if (have.has(m.id)) continue;
        const raw = z.get(`cuaderno/${safeName(m.id)}.pcm`);
        if (!raw) continue;
        const pcm = new Int16Array(raw.slice().buffer);
        await putIdea({ ...m, pcm }); r.ideas = (r.ideas ?? 0) + 1;
      }
    }
  } catch { /* respaldo sin cuaderno */ }
  try {
    const meta = JSON.parse(entryText(z, "tomas.json") ?? "[]") as Omit<import("../compose/tomas").Toma, "pcm">[];
    if (meta.length) {
      const { allTomas, putToma } = await import("../compose/tomas"), have = new Set((await allTomas()).map((t) => t.id));
      for (const m of meta) { const raw = have.has(m.id) ? null : z.get(`tomas/${safeName(m.id)}.pcm`); if (raw) await putToma({ ...m, pcm: new Int16Array(raw.slice().buffer) }); }
    }
  } catch { /* respaldo sin tomas */ }
  try {
    const m = JSON.parse(entryText(z, "bandeja.json") ?? "{}") as { ideas?: Omit<import("../modules/escenario/bandeja").Idea, "pcm">[]; ensayos?: (Omit<import("../modules/escenario/bandeja").Ensayo, "blob"> & { type: string })[] };
    if (m.ideas?.length || m.ensayos?.length) {
      const B = await import("../modules/escenario/bandeja"), have = new Set([...(await B.ideas()), ...(await B.ensayos())].map((x) => x.id));
      for (const x of m.ideas ?? []) { const raw = have.has(x.id) ? null : z.get(`bandeja/${safeName(x.id)}.pcm`); if (raw) await B.putIdea({ ...x, pcm: new Int16Array(raw.slice().buffer) }); }
      for (const { type, ...x } of m.ensayos ?? []) { const raw = have.has(x.id) ? null : z.get(`ensayos/${safeName(x.id)}`); if (raw) await B.putEnsayo({ ...x, blob: new Blob([raw.slice()], { type }) }); }
    }
  } catch { /* respaldo sin bandeja */ }
  try { const m = entryText(z, "letra.json"); if (m) await (await import("../leer/mano/memoria")).meter(JSON.parse(m)); } catch { /* respaldo sin letra */ }
  try {
    const meta = JSON.parse(entryText(z, "practica.json") ?? "[]") as (Omit<import("../grabar/pista").Pract, "stems"> & { kinds: import("../grabar/pista").StemId[] })[];
    if (meta.length) {
      const { listPract, putPract } = await import("../grabar/pista"), have = new Set((await listPract()).map((p) => p.id));
      // De la más vieja a la más nueva: solo se guardan tres, y así quedan las últimas.
      for (const { kinds, ...p } of meta.filter((x) => !have.has(x.id)).sort((a, b) => a.at - b.at)) { const stems: import("../grabar/pista").Stems = {}; for (const k of kinds) { const raw = z.get(`practica/${safeName(p.id)}/${k}.pcm`); if (raw) stems[k] = new Int16Array(raw.slice().buffer); } if (Object.keys(stems).length) { await putPract({ ...p, stems }); r.recs = (r.recs ?? 0) + 1; } }
    }
  } catch { /* respaldo sin grabaciones */ }
  const ls = JSON.parse(entryText(z, "preferencias.json") ?? "{}") as Record<string, string>;
  r.prefs = mergePrefs(ls, head.songs);
  return r;
}

/** Preferencias: la lista de canciones y la biblioteca se combinan; lo demás solo se copia si aquí no existe. */
function mergePrefs(ls: Record<string, string>, songs: { id: string; t: number; title?: string }[]): number {
  let n = 0;
  const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k: string, v: string) => { try { localStorage.setItem(k, v); n++; } catch { /* lleno */ } };
  for (const [k, v] of Object.entries(ls)) {
    if (!keep(k)) continue;
    const cur = get(k);
    if (k === "mf:songs") {
      type E = { id: string; title: string; updated: number; cloud: boolean };
      const a: E[] = safeJson(cur, []), b: E[] = safeJson(v, []);
      const byId = new Map<string, E>();
      for (const e of [...a, ...b]) { const old = byId.get(e.id); if (!old || e.updated > old.updated) byId.set(e.id, e); }
      // Canciones del respaldo que no estaban en la lista (para que aparezcan en la biblioteca).
      for (const s of songs) if (!byId.has(s.id) && !s.id.startsWith("__")) byId.set(s.id, { id: s.id, title: s.title || "Canción restaurada", updated: s.t, cloud: !s.id.startsWith("local-") });
      set(k, JSON.stringify([...byId.values()].sort((x, y) => y.updated - x.updated).slice(0, 200)));
    } else if (k === "mf:libmeta") {
      set(k, JSON.stringify({ ...safeJson<Record<string, unknown>>(v, {}), ...safeJson<Record<string, unknown>>(cur, {}) }));
    } else if (cur == null) set(k, v);
  }
  return n;
}
/** Título de una canción guardada (sin convertirla entera). */
function titleOf(json: string): string {
  const m = json.slice(0, 4000).match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  try { return m ? (JSON.parse(`"${m[1]}"`) as string) : ""; } catch { return ""; }
}
function safeJson<T>(s: string | null | undefined, d: T): T { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } }
