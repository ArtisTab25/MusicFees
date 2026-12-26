// Escenario: hojas de cifrado para tocar en vivo. Se carga aparte (import()) para no pesar en el editor.
// Pantallas: lista (hojas y repertorios) → hoja (editar / ver) → escenario. Cada pantalla es un paso del
// botón Atrás del teléfono (ui/nav.ts).
import { mantener, menuAqui } from "../../ui/tarjeta";
import "./escenario.css";
import { glideAt, place, rows, sectionJump, upcoming } from "./desliza";
import { type Act, fixMaps, mapFor, type Maps, openMidi, Presses, usesMidi } from "./pedales";
import { anim, pop, still } from "../../ui/mov";
import { h, icon } from "../../ui/dom";
import { addLayer, syncNav } from "../../ui/nav";
import { pcName, type NameSys } from "../../score/chords";
import { getLatency } from "../../player/latency";
import { looksLikeChart, lyricSheetToChart, chordsIn, parseChord, parseChart, route, MARK_TEXT, SAMPLE, chartFromSong, transposeChart, transposeKey, transposeText, playOrder, chartSeconds, clockText, type Bar, type Chart, type SongForChart } from "./chart";
import { flush, markPlayed, setRemote, syncNow, syncState, type Remote } from "./store";
import { charts, clampSemis, cleanHtml, deleteChart, deleteSetlist, fromFile, getChart, newChartId, putChart, putSetlist, setlists, toFile, type ChartDoc, type SetList } from "./store";
import { chartFromPdfSubject, chartPdf } from "./pdf";
import { INK_COLORS, inkLayer, type InkLayer } from "./ink";
import { barSvg, shiftSnip } from "./frase";
import type { Snip } from "./live";
import { derive, isLinked, linkedSheet, refresh, unlink, type SongPort } from "./link";
import { barCard, ensayo, ensayoStart, ensayoStop, ensayosScreen, linkScreen, musicianScreen, quickOn, quickStart, quickStop, setPin, trayScreen, type Ui } from "./ligadas";
import { ensayos, ideas } from "./bandeja";
import { DEFAULT_PLAYERS, PLAYERS } from "../../band/percu";
import { bassShapes, click, guitarShapes, pianoShapes, strum, type Shape } from "./shapes";

export interface LibSong { id: string; title: string; sub: string }
export interface EscCtx {
  toast: (m: string, err?: boolean) => void;
  /** Cierra Escenario y regresa a Inicio. */
  exit: () => void;
  /** Acordes, secciones y medida de la canción abierta, o null si no hay canción abierta. */
  songForChart: () => (SongForChart & { id: string }) | null;
  /** Canciones de la biblioteca (nube y este dispositivo). */
  librarySongs: () => Promise<LibSong[]>;
  /** Leer y escribir las canciones ligadas a las hojas. */
  songs: SongPort;
  /** Lee un Guitar Pro, MusicXML o alphaTex (sin agregarlo a la biblioteca) y devuelve sus datos para la hoja. */
  songFromFile: (bytes: Uint8Array, name: string) => SongForChart;
  prefs: Record<string, unknown>;
  savePrefs: () => void;
  /** Nube de hojas y repertorios (con sesión iniciada), o null si todo queda en este dispositivo. */
  cloudStage: Remote | null;
  /** Abre la canción de la que salió la hoja en el editor con Aprender (instrumento 3D). */
  practice: (songId: string) => void;
  /** Leer una imagen o un PDF escaneado: sale una canción con su hoja ligada. */
  leer?: (files: File[]) => void;
  /** De hoja a canción: crea la canción con la banda escrita y la abre en el editor. */
  makeSong?: (o: import("../../band/song").BandSongIn) => Promise<void>;
}
export interface EscOpen { chartId?: string; fromSong?: boolean }

let root: HTMLElement | null = null;
let ctx: EscCtx;
let cleanup: (() => void)[] = [];
let dropLayer: (() => void) | null = null;
const sys = () => ((ctx.prefs.names as NameSys) ?? "en");
const zoom = () => Math.min(2.2, Math.max(0.6, Number(ctx.prefs["esc:zoom"] ?? 1)));

// ---------- navegación: una pila de pantallas; Atrás (botón de la app o del teléfono) quita la de arriba ----------
type Screen = () => unknown;
let screens: Screen[] = [];
/** Ventana encima de la pantalla (figuras de un acorde, contador): Atrás la cierra primero. */
let overlay: (() => void) | null = null;
const go = (s: Screen) => { screens.push(s); void s(); syncNav(); };
const swap = (s: Screen) => { if (screens.length) screens[screens.length - 1] = s; else screens.push(s); void s(); };
function back() {
  if (overlay) { const f = overlay; overlay = null; f(); syncNav(); return; }
  screens.pop();
  if (!screens.length) return leave();
  void screens[screens.length - 1]();
  syncNav();
}
const ui = (): Ui => ({ port: ctx.songs, prefs: ctx.prefs, savePrefs: ctx.savePrefs, toast: ctx.toast, root: () => root!, setOverlay, go, swap, back, screen, head, openChart: (id) => void openChart(id, "view"), clock: clockText });
/** Hoja ligada a una canción de la biblioteca (o la que ya había). */
async function sheetOf(songId: string): Promise<ChartDoc> {
  const sc = await ctx.songs.read(songId); if (!sc) throw new Error("No pude leer esa canción. Revisa tu conexión.");
  const d = await linkedSheet(sc, songId);
  if (!chordsIn(parseChart(d.text)).length) ctx.toast("Esa canción aún no tiene acordes escritos. Toca un compás de la hoja para ponerlos, o usa «Analizar esta canción» en el editor.");
  return d;
}
/** «Los acordes y frases siguen a la canción», «Fijada», o la invitación a ligar una hoja vieja. */
const linkLabel = (d: ChartDoc) => (isLinked(d) ? (d.link.pin ? "Fijada para la tocada" : "Ligada a su canción") : "");
function setOverlay(close: (() => void) | null) { overlay = close; syncNav(); }

export function openEscenario(c: EscCtx, o: EscOpen = {}) {
  ctx = c;
  root?.remove();
  root = h("div", { class: "esc", role: "application", "aria-label": "Tocar en vivo" });
  document.body.append(root);
  // Lo de atrás (el editor) no debe recibir el foco ni los toques mientras Escenario está abierto.
  document.getElementById("app")?.setAttribute("inert", "");
  screens = []; overlay = null;
  dropLayer?.();
  dropLayer = addLayer({ depth: () => screens.length + (overlay ? 1 : 0), back, z: 6 });
  setRemote(c.cloudStage);
  go(() => showList());
  if (c.cloudStage) void syncNow().then((r) => {
    if ((r.down || r.up) && screens.length === 1 && !overlay) swap(() => showList());
  }).catch(() => { if (screens.length === 1) swap(() => showList()); });
  if (o.chartId) go(() => openChart(o.chartId!, "view"));
  else if (o.fromSong) { const s = ctx.songForChart(); if (s) void openLinked(s.id); }
}
async function openLinked(songId: string) { try { const d = await sheetOf(songId); go(() => openChart(d.id, "view")); } catch (e) { ctx.toast((e as Error).message, true); } }
function leave() {
  void flush(); if (quickOn()) void quickStop(ui()); if (ensayo()) { void ensayoStop(ui()); ctx.toast("El ensayo se guardó en Tocar en vivo → Ensayos."); }
  for (const f of cleanup) f();
  cleanup = [];
  screens = []; overlay = null;
  root?.remove(); root = null;
  document.getElementById("app")?.removeAttribute("inert");
  dropLayer?.(); dropLayer = null;
  ctx.exit();
}
function screen(...kids: (HTMLElement | null)[]) {
  for (const f of cleanup) f();
  cleanup = [];
  root!.replaceChildren(...kids.filter(Boolean) as HTMLElement[]);
  root!.scrollTop = 0;
}
const backBtn = (label = "Atrás") => h("button", { class: "ibtn", "aria-label": label, onclick: back }, icon("back"));
const head = (title: string, ...right: (HTMLElement | null)[]) =>
  h("header", { class: "esc-head" }, backBtn(), h("h2", { tabindex: "-1" }, title), h("span", { class: "esc-acts" }, ...right));
const summary = (c: Chart) => [c.meta.key && `Tono ${c.meta.key}`, c.meta.tempo && `Tempo ${c.meta.tempo}`, c.meta.meter].filter(Boolean).join(" · ");

// ---------- lista ----------
async function showList(tab: "hojas" | "rep" = (ctx.prefs["esc:tab"] as "hojas" | "rep") ?? "hojas") {
  ctx.prefs["esc:tab"] = tab; ctx.savePrefs();
  const tabs = h("div", { class: "menu-tabs esc-tabs" },
    h("button", { "aria-pressed": tab === "hojas", onclick: () => swap(() => showList("hojas")) }, "Hojas"),
    h("button", { "aria-pressed": tab === "rep", onclick: () => swap(() => showList("rep")) }, "Repertorios"));
  const body = h("div", { class: "esc-body" });
  const cloudLine = h("p", { class: `note esc-cloud ${syncState}` },
    syncState === "off" ? "Solo en este dispositivo. Entra con tu cuenta para tener tus hojas y repertorios en todos tus dispositivos."
      : syncState === "error" ? "☁ No se pudo sincronizar con la nube; lo de este dispositivo está a salvo y se reintenta al volver a abrir."
      : syncState === "busy" ? "☁ Sincronizando con la nube…" : "☁ En la nube: tus hojas y repertorios se ven en todos tus dispositivos.");
  screen(head("Tocar en vivo", h("button", { class: "ibtn", "aria-label": "Afinador", title: "Afinador", onclick: () => void tuner() }, icon("tuner", 22))), h("main", { class: "esc-main" }, tabs, cloudLine, body));
  if (tab === "hojas") await listCharts(body); else await listSets(body);
}

async function listCharts(body: HTMLElement) {
  const song = ctx.songForChart();
  const file = h("input", { type: "file", accept: ".mfhoja,.txt,.json,.pdf,.gp,.gp3,.gp4,.gp5,.gpx,.musicxml,.xml,.mxl,.tex,text/plain,application/pdf,image/*", class: "vh", onchange: async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    try { await openFile(f); } catch (e) { ctx.toast((e as Error).message, true); }
  } });
  const actions = h("div", { class: "esc-new" },
    h("button", { class: "primary", onclick: () => void create("Título: \nTono: \nTempo: \nCompás: 4/4\n\n[IN] ") }, icon("plus", 18), "Nueva hoja"),
    h("button", { onclick: () => go(() => pickSong()) }, "♫ Desde una canción de mi biblioteca"),
    song ? h("button", { onclick: () => void openLinked(song.id) }, `Desde «${song.title || "la canción abierta"}»`) : null,
    h("label", { class: "btnlike", title: "Hoja .mfhoja, PDF, foto o captura, texto, Guitar Pro o MusicXML" }, file, icon("file", 18), "Abrir archivo"),
    h("button", { class: "ghost", onclick: () => void create(SAMPLE) }, "Ver un ejemplo"));
  const list = await charts(), [tray, ens] = await Promise.all([ideas().catch(() => []), ensayos().catch(() => [])]);
  if (tray.length) actions.append(h("button", { onclick: () => go(() => trayScreen(ui())) }, icon("mic", 18), `Bandeja (${tray.length})`));
  if (ens.length) actions.append(h("button", { onclick: () => go(() => ensayosScreen(ui())) }, `Ensayos (${ens.length})`));
  body.replaceChildren(actions,
    list.length ? h("div", { class: "esc-list" }, ...list.map((d) => {
      const c = transposeChart(parseChart(d.text), d.transpose ?? 0);
      return conMenu((x, y) => chartAqui(d, x, y, () => swap(() => showList("hojas"))), "esc-row",
        h("button", { class: "esc-row-main", onclick: () => go(() => openChart(d.id, "view")) }, h("b", null, d.title), h("small", null, [(summary(c) || "Sin datos de tono ni tempo") + (d.transpose ? ` (${semisLabel(d.transpose)})` : ""), linkLabel(d)].filter(Boolean).join(" · "))),
        h("button", { class: "ibtn", "aria-label": `Tocar ${d.title}`, title: "Tocar", onclick: () => go(() => stage([d.id], 0)) }, icon("play", 20)),
        h("button", { class: "ibtn", "aria-label": `Más opciones de ${d.title}`, onclick: (e: Event) => chartMenu(d, e.currentTarget as HTMLElement, () => swap(() => showList("hojas"))) }, icon("dots", 20)));
    })) : h("p", { class: "note" }, "Aún no tienes hojas. Escribe una nueva, sácala de una canción de tu biblioteca o mira el ejemplo para ver cómo se escriben."));
}
/** Abrir archivo: hoja .mfhoja o texto, PDF de MusicFees, o una partitura (Guitar Pro, MusicXML, alphaTex). */
async function openFile(f: File) {
  const name = f.name.toLowerCase();
  if (f.type.startsWith("image/") && ctx.leer) { const go2 = ctx.leer; leave(); go2([f]); return; }
  if (name.endsWith(".pdf")) {
    const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    const meta = await pdf.getMetadata();
    const json = chartFromPdfSubject((meta.info as { Subject?: string }).Subject);
    if (json) { void pdf.cleanup(); const doc = await putChart({ id: newChartId(), ...fromFile(json) }); return go(() => openChart(doc.id, "view")); }
    // PDF de otro programa: se leen sus renglones de texto (acordes encima de la letra, o con barras «|»).
    const lines: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 12); n++) {
      const page = await pdf.getPage(n);
      const tc = await page.getTextContent();
      type It = { str: string; x: number; y: number; w: number };
      const items: It[] = (tc.items as { str?: string; transform?: number[]; width?: number }[]).filter((i) => i.str && i.transform).map((i) => ({ str: i.str!, x: i.transform![4], y: i.transform![5], w: i.width ?? 0 }));
      const rows: It[][] = [];
      for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
        const row = rows.find((r) => Math.abs(r[0].y - it.y) < 3);
        if (row) row.push(it); else rows.push([it]);
      }
      // Ancho de una letra (para convertir la posición x en columna y que la letra quede bajo su acorde).
      // Mediana (no promedio): el título en letra grande no debe mover las columnas del texto.
      const per = items.filter((i) => i.str.trim().length > 1 && i.w > 0).map((i) => i.w / i.str.length).sort((a, b) => a - b);
      const cw = per[Math.floor(per.length / 2)] || 5;
      const x0 = Math.min(...items.map((i) => i.x));
      for (const r of rows) {
        let line = "";
        for (const it of r.sort((a, b) => a.x - b.x)) { const col = Math.round((it.x - x0) / cw); line = line.padEnd(Math.max(line.length + (line ? 1 : 0), col), " ") + it.str; }
        lines.push(line);
      }
      lines.push("");
    }
    void pdf.cleanup();
    const r = lyricSheetToChart(lines, (meta.info as { Title?: string }).Title || f.name.replace(/\.pdf$/i, ""));
    // Es una foto o un escaneo: lo lee el lector de imágenes.
    if (r.chordLines < 1) { if (!ctx.leer) throw new Error("No encontré acordes escritos como texto en ese PDF."); const go2 = ctx.leer; leave(); go2([f]); return; }
    ctx.toast(`Leí ${r.chordLines} ${r.chordLines === 1 ? "renglón" : "renglones"} de acordes del PDF. Revisa la hoja: los compases salen de un acorde cada uno.`);
    return create(r.text);
  }
  if (/\.(gp\d?|gpx|musicxml|xml|mxl|tex)$/.test(name)) {
    const data = ctx.songFromFile(new Uint8Array(await f.arrayBuffer()), f.name);
    if (!data.chords.length) ctx.toast("Ese archivo no trae nombres de acordes: la hoja trae sus secciones y compases para que los escribas.");
    return create(chartFromSong(data));
  }
  const txt = await f.text();
  if (!txt.trim().startsWith("{") && !looksLikeChart(txt)) {
    const r = lyricSheetToChart(txt.split("\n"), "");
    if (r.chordLines) { ctx.toast(`Convertí la cifra: ${r.chordLines} renglones de acordes.`); return create(r.text); }
  }
  const d = fromFile(txt);
  const doc = await putChart({ id: newChartId(), ...d });
  go(() => openChart(doc.id, "view"));
}
async function create(text: string, from?: string) {
  const doc = await putChart({ id: newChartId(), text, notes: "", shapes: {}, from, transpose: 0 });
  go(() => openChart(doc.id, "edit"));
}
/** Elegir una canción de la biblioteca. Sin `then`, abre su hoja en vivo. */
async function pickSong(title = "Desde una canción", note = "La hoja sale de la canción y la sigue: si cambias un acorde en cualquiera de las dos, cambia en la otra.", then?: (id: string) => Promise<void>) {
  const list = h("div", { class: "esc-list" }, h("p", { class: "note" }, "Cargando tu biblioteca…"));
  screen(head(title), h("main", { class: "esc-main" }, h("p", { class: "note" }, note), list));
  let songs: LibSong[] = [];
  try { songs = await ctx.librarySongs(); } catch (e) { list.replaceChildren(h("p", { class: "note" }, (e as Error).message)); return; }
  list.replaceChildren(...(songs.length ? songs.map((s) => h("div", { class: "esc-row" },
    h("button", { class: "esc-row-main", onclick: async (ev: Event) => {
      const b = ev.currentTarget as HTMLButtonElement; b.disabled = true; b.querySelector("small")!.textContent = "Abriendo…";
      try { if (then) await then(s.id); else { const d = await sheetOf(s.id); swap(() => openChart(d.id, "view")); } }
      catch (e) { ctx.toast((e as Error).message, true); b.disabled = false; b.querySelector("small")!.textContent = s.sub; }
    } }, h("b", null, s.title), h("small", null, s.sub)))) : [h("p", { class: "note" }, "Tu biblioteca está vacía.")]));
}
/** Lo que se puede hacer con la liga de una hoja. */
function linkItems(d: ChartDoc, after: () => void): [string, () => void][] {
  const run = (f: () => Promise<unknown>) => () => void f().then(after).catch((e) => ctx.toast((e as Error).message, true));
  if (!isLinked(d)) return [[d.from ? "Ligar con su canción" : "Ligar con una canción", () => go(() => (d.from ? linkScreen(ui(), d, d.from) : pickSong("Ligar con una canción", `Elige la canción de «${d.title}». Antes de ligarlas ves en qué compases son distintas.`, async (id) => swap(() => linkScreen(ui(), d, id)))))]];
  return [
    ["Abrir la canción en el editor", () => { const id = d.link.song; leave(); ctx.songs.openEditor(id); }],
    ["Hoja para un músico", () => go(() => musicianScreen(ui(), d.link.song))],
    [d.link.pin ? "Soltar para la tocada" : "Fijar para la tocada", run(async () => { await setPin(ui(), d, !d.link.pin); ctx.toast(d.link.pin ? "La hoja vuelve a seguir a su canción." : "Fijada: aunque cambie la canción, esta hoja no se mueve hasta que la sueltes."); })],
    ["Dejar de seguir a la canción", run(async () => { await unlink(d); ctx.toast("La hoja quedó libre, con lo que tenía. Ahora la editas como texto."); })],
    ...(d.link.old ? [["Regresar a la hoja de antes de ligarla", run(async () => { if (confirm("¿Regresar a la hoja como estaba antes de ligarla? Las frases dejan de verse; la canción no cambia.")) await unlink(d, true); })] as [string, () => void]] : []),
  ];
}
/** Mantener presionada una hoja de la lista. */
function chartAqui(d: ChartDoc, x: number, y: number, after: () => void) {
  const all = chartItems(d, after), de = (k: string) => all.find(([t]) => t === k)![1], arriba = ["Enviar copia", "Duplicar", "Borrar"];
  menuAqui(x, y, () => ({ title: d.title, sub: linkLabel(d) || "", quick: [{ icon: "play", label: "Tocar", fn: () => go(() => stage([d.id], 0)) }, { icon: "eye", label: "Ver", fn: () => go(() => openChart(d.id, "view")) }, { icon: "text", label: "Editar", fn: () => go(() => openChart(d.id, "edit")) }, { icon: "share", label: "Enviar", fn: de(arriba[0]) }, { icon: "dup", label: "Duplicar", fn: de(arriba[1]) }, { icon: "trash", label: "Borrar", fn: de(arriba[2]) }], items: all.filter(([t]) => !arriba.includes(t)).map(([label, fn]) => ({ label, fn })) }));
}
function chartMenu(d: ChartDoc, anchor: HTMLElement, after: () => void) { popMenu(anchor, chartItems(d, after, !!anchor.closest(".esc-head"))); }
function chartItems(d: ChartDoc, after: () => void, dentro = false): [string, () => void][] {
  return [
    ["Enviar copia", () => void sendCopy(d)],
    ...linkItems(d, after),
    ...(d.from ? [["Practicar en Aprender (instrumento 3D)", () => { leave(); ctx.practice(d.from!); }] as [string, () => void]] : []),
    ["Exportar a PDF", () => void exportPdf(d)],
    ["Imprimir", () => printChart(d)],
    ["Duplicar", async () => { await putChart({ id: newChartId(), text: d.text.replace(/^(\s*t[ií]tulo\s*:\s*)(.*)$/im, "$1$2 (copia)"), notes: d.notes, shapes: d.shapes, transpose: d.transpose, ink: d.ink }); after(); }],
    ["Borrar", async () => { if (confirm(`¿Borrar la hoja «${d.title}»? No se puede deshacer.`)) { await deleteChart(d.id); if (screens.length > 1 && dentro) back(); else after(); } }],
  ];
}
/** Una fila que abre su tarjeta al mantenerla presionada. */
function conMenu(fn: (x: number, y: number) => void, cls: string, ...x: HTMLElement[]) { const el = h("div", { class: cls }, ...x); mantener(el, () => fn); return el; }
function popMenu(anchor: HTMLElement, items: [string, () => void][]) {
  document.querySelector(".esc-pop")?.remove();
  const r = anchor.getBoundingClientRect();
  const m = h("div", { class: "esc-pop", role: "menu", style: `top:${Math.max(8, Math.min(r.bottom + 4, innerHeight - 16 - items.length * 45))}px;max-height:calc(100dvh - 16px);overflow:auto;right:${Math.max(8, innerWidth - r.right)}px` },
    ...items.map(([t, fn]) => h("button", { role: "menuitem", onclick: () => { m.remove(); fn(); } }, t)));
  root!.append(m);
  (m.firstElementChild as HTMLElement)?.focus();
  const off = (e: Event) => { if (!m.contains(e.target as Node)) { m.remove(); document.removeEventListener("pointerdown", off, true); } };
  setTimeout(() => document.addEventListener("pointerdown", off, true));
}
async function sendCopy(d: ChartDoc) {
  const name = `${d.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "hoja"}.mfhoja`;
  const file = new File([toFile(d)], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: d.title, text: `Hoja de MusicFees: ${d.title}` }); return; }
  } catch (e) { if ((e as Error).name === "AbortError") return; }
  const a = h("a", { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  ctx.toast(`Se descargó ${name}. Quien la reciba la abre en Tocar en vivo → Abrir archivo; su copia es independiente.`);
}

/** Reduce la foto a 1600 px por lado como JPEG (unos 200–400 KB): cabe en la hoja, en la copia y en la nube. */
async function shrinkPhoto(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  let q = 0.75, url = cv.toDataURL("image/jpeg", q);
  while (url.length > 1_300_000 && q > 0.35) { q -= 0.1; url = cv.toDataURL("image/jpeg", q); }
  return url;
}
/** Afinador por micrófono (entre piezas). Atrás lo cierra. */
async function tuner() {
  const { openTuner } = await import("../aprende/tuner");
  const close = await openTuner({ latin: sys() === "es", toast: ctx.toast, onClose: () => { if (overlay === closeIt) setOverlay(null); } });
  const closeIt = () => close();
  setOverlay(closeIt);
}
/** PDF vectorial con la hoja dentro: se comparte o se descarga. */
async function exportPdf(d: ChartDoc) {
  ctx.toast("Preparando el PDF…");
  try {
    const c = transposeChart(parseChart(d.text), d.transpose ?? 0);
    const notes = new DOMParser().parseFromString(cleanHtml(d.notes).replace(/<(br|\/p|\/div|\/li)>/g, "\n$&"), "text/html").body.textContent ?? "";
    const sub = [c.meta.artist, summary(c), d.transpose ? `(${semisLabel(d.transpose)})` : "", d.bpm ? `hoy q=${d.bpm}` : ""].filter(Boolean).join(" · ");
    const blob = await chartPdf(c, d, toFile(d), notes, sub, snipsAt(d));
    const fname = `${d.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "hoja"}.pdf`;
    const file = new File([blob], fname, { type: "application/pdf" });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: d.title }); return; } } catch (e) { if ((e as Error).name === "AbortError") return; }
    const a = h("a", { href: URL.createObjectURL(file), download: fname });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    ctx.toast(`Se descargó ${fname}. Para editarla otra vez: Tocar en vivo → Abrir archivo.`);
  } catch (e) { ctx.toast(`No pude hacer el PDF: ${(e as Error).message}`, true); }
}
// ---------- repertorios ----------
/** Duración del repertorio: cada pieza con su tempo de hoy, más la pausa entre piezas (sin pausa si sigue «attacca»). */
function setTime(items: string[], byId: Map<string, ChartDoc>, gap: number) {
  let total = 0; const each: (number | null)[] = [];
  items.forEach((cid, i) => {
    const d = byId.get(cid);
    if (!d) { each.push(null); return; }
    const c = parseChart(d.text), sec = chartSeconds(c, d.bpm);
    each.push(sec); total += sec;
    if (i < items.length - 1 && !c.meta.attacca) total += gap;
  });
  return { total, each };
}
const gapOf = () => Number(ctx.prefs["esc:gap"] ?? 20);
async function listSets(body: HTMLElement) {
  const lists = await setlists();
  const byIdAll = new Map((await charts()).map((d) => [d.id, d]));
  const add = h("button", { class: "primary", onclick: async () => {
    const l: SetList = { id: "rep-" + crypto.randomUUID(), name: "Repertorio nuevo", date: new Date().toISOString().slice(0, 10), items: [], t: Date.now() };
    await putSetlist(l); go(() => editSet(l.id));
  } }, icon("plus", 18), "Nuevo repertorio");
  body.replaceChildren(h("div", { class: "esc-new" }, add),
    lists.length ? h("div", { class: "esc-list" }, ...lists.map((l) => h("div", { class: "esc-row" },
      h("button", { class: "esc-row-main", onclick: () => go(() => editSet(l.id)) }, h("b", null, l.name), h("small", null, `${l.items.length} ${l.items.length === 1 ? "pieza" : "piezas"}${l.items.length ? " · " + clockText(setTime(l.items, byIdAll, gapOf()).total) : ""}${l.date ? " · " + fmtDate(l.date) : ""}`)),
      h("button", { class: "ibtn", "aria-label": `Tocar ${l.name}`, disabled: !l.items.length, onclick: () => { void markPlayed(l.id); go(() => stage(l.items, 0, false, l.id)); } }, icon("play", 20))))) :
      h("p", { class: "note" }, "Un repertorio es la lista de piezas de una tocada, en orden. En el escenario pasas de una a otra con el pedal o tocando la orilla de la pantalla."));
}
const fmtDate = (d: string) => { const t = new Date(d + "T12:00"); return isNaN(+t) ? d : t.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }); };

async function editSet(id: string) {
  const l = (await setlists()).find((x) => x.id === id);
  if (!l) return back();
  const all = await charts();
  const byId = new Map(all.map((d) => [d.id, d]));
  const name = h("input", { type: "text", value: l.name, "aria-label": "Nombre del repertorio", id: "rep-name" });
  const date = h("input", { type: "date", value: l.date, "aria-label": "Fecha", id: "rep-date" });
  const save = () => putSetlist({ ...l, name: name.value.trim() || "Repertorio", date: date.value });
  name.onchange = date.onchange = () => void save();
  const items = h("ol", { class: "esc-setitems" });
  const totalEl = h("p", { class: "esc-total", "aria-live": "polite" });
  const gapIn = h("input", { id: "rep-gap", type: "number", min: 0, max: 600, step: 5, value: gapOf(), inputmode: "numeric" }) as HTMLInputElement;
  gapIn.onchange = () => { ctx.prefs["esc:gap"] = Math.max(0, Math.min(600, +gapIn.value || 0)); ctx.savePrefs(); draw(); };
  const play = h("button", { class: "primary", onclick: () => { void markPlayed(l.id); go(() => stage(l.items.filter((x) => byId.has(x)), 0, false, l.id)); } }, icon("play", 18), "Tocar repertorio");
  const draw = () => {
    const tm = setTime(l.items, byId, gapOf());
    totalEl.textContent = l.items.length ? `Dura cerca de ${clockText(tm.total)} (${l.items.length} ${l.items.length === 1 ? "pieza" : "piezas"} con ${gapOf()} s entre una y otra).` : "";
    items.replaceChildren(...l.items.map((cid, i) => {
      const d = byId.get(cid), c = d ? parseChart(d.text) : null, sec = tm.each[i];
      const move = (k: number) => { const j = i + k; if (j < 0 || j >= l.items.length) return; [l.items[i], l.items[j]] = [l.items[j], l.items[i]]; void save(); draw(); };
      return h("li", null,
        h("span", { class: "nm" }, h("b", null, d?.title ?? "Hoja borrada"), h("small", null, c ? `${d!.link?.pin ? "📌 " : ""}${sec != null ? clockText(sec) + " · " : ""}${summary(c)}${c.meta.attacca ? " · sigue sin pausa" : ""}` : "Quítala de la lista")),
        h("button", { class: "ibtn", "aria-label": "Subir", disabled: i === 0, onclick: () => move(-1) }, icon("up", 18)),
        h("button", { class: "ibtn", "aria-label": "Bajar", disabled: i === l.items.length - 1, onclick: () => move(1) }, icon("down", 18)),
        h("button", { class: "ibtn", "aria-label": "Quitar del repertorio", onclick: () => { l.items.splice(i, 1); void save(); draw(); } }, icon("close", 18)));
    }));
    play.disabled = !l.items.some((x) => byId.has(x));
  };
  const pick = h("select", { "aria-label": "Agregar una hoja", onchange: () => { if (pick.value) { l.items.push(pick.value); pick.value = ""; void save(); draw(); } } },
    h("option", { value: "" }, all.length ? "Agregar una hoja…" : "Primero crea hojas"), ...all.map((d) => h("option", { value: d.id }, d.title)));
  const song = h("button", { onclick: () => go(() => pickSong("Agregar una canción", "Se agrega al repertorio con su hoja en vivo.", async (sid) => { const d = await sheetOf(sid); await putSetlist({ ...l, name: name.value.trim() || "Repertorio", date: date.value, items: [...l.items, d.id] }); back(); })) }, icon("plus", 18), "Agregar una canción");
  const linked = () => l.items.map((x) => byId.get(x)).filter((d): d is ChartDoc => !!d && isLinked(d)), allPin = linked().length > 0 && linked().every((d) => d.link!.pin);
  const pinAll = linked().length ? h("button", { "aria-pressed": allPin, onclick: async () => {
    pinAll!.disabled = true; for (const d of linked()) await setPin(ui(), d, !allPin);
    ctx.toast(allPin ? "Las hojas vuelven a seguir a sus canciones." : "Hojas fijadas: nada cambia en ellas hasta que las sueltes."); swap(() => editSet(id));
  } }, allPin ? "Soltar todas las hojas" : "Fijar todas para la tocada") : null;
  const ready = h("button", { onclick: () => void offlineReady(l, byId) }, "Dejar listo sin internet");
  const del = h("button", { class: "ghost danger", onclick: async () => { if (confirm(`¿Borrar el repertorio «${l.name}»? Las hojas no se borran.`)) { await deleteSetlist(l.id); const m = maps(); if (m.sets[l.id]) { delete m.sets[l.id]; saveMaps(m); } back(); } } }, "Borrar repertorio");
  screen(head("Repertorio"), h("main", { class: "esc-main" },
    h("div", { class: "field" }, h("label", { for: "rep-name" }, "Nombre"), name),
    h("div", { class: "field" }, h("label", { for: "rep-date" }, "Fecha"), date),
    items, totalEl, pick, h("div", { class: "esc-new" }, song, pinAll), h("div", { class: "field" }, h("label", { for: "rep-gap" }, "Pausa entre piezas (s)"), gapIn), h("div", { class: "esc-new" }, play, ready, h("button", { onclick: () => go(() => pedalesScreen(id)) }, "Pedales")),
    l.played?.length ? h("details", { class: "esc-help" }, h("summary", null, `Historial: tocado ${l.played.length} ${l.played.length === 1 ? "vez" : "veces"} · última ${new Date(l.played[l.played.length - 1]).toLocaleDateString("es-MX", { dateStyle: "medium" })}`),
      h("ul", null, ...l.played.slice().reverse().slice(0, 30).map((t) => h("li", null, new Date(t).toLocaleString("es-MX", { dateStyle: "full", timeStyle: "short" }))))) : h("p", { class: "note" }, "Cada vez que lo toques queda en su historial."),
    del));
  draw();
}
async function offlineReady(l: SetList, byId: Map<string, ChartDoc>) {
  const missing = l.items.filter((x) => !byId.has(x)).length;
  // Hojas al día y canciones completas en el dispositivo (leerlas las guarda aquí).
  let songs = 0, bad = 0; ctx.toast("Preparando las hojas y sus canciones…");
  for (const x of new Set(l.items)) { const d = byId.get(x); if (!d || !isLinked(d)) continue; const sc = await ctx.songs.read(d.link.song).catch(() => null); if (!sc) { bad++; continue; } songs++; if (!d.link.pin) { const r = derive(d, sc); if (r.changed) byId.set(x, await putChart({ ...r.doc, t: Date.now() })); } }
  let persisted = false;
  try { persisted = (await navigator.storage?.persist?.()) ?? false; } catch { /* no disponible */ }
  const sw = !!navigator.serviceWorker?.controller;
  ctx.toast([
    `${l.items.length - missing} hojas guardadas en este dispositivo.`,
    sw ? "La app abre sin internet." : "Abre la app una vez con internet para que quede instalada sin conexión.",
    persisted ? "El navegador no las borrará para liberar espacio." : "",
    songs ? `${songs} ${songs === 1 ? "canción completa" : "canciones completas"} también.` : "",
    bad ? `${bad} no se ${bad === 1 ? "pudo" : "pudieron"} leer: queda su hoja como está.` : "",
    missing ? `${missing} ya no existen: quítalas.` : "",
  ].filter(Boolean).join(" "), !sw || missing > 0);
}

// ---------- subir o bajar el tono ----------
/** «+½», «−1», «+1½»: en tonos, como se dice en el ensayo. */
export const semisLabel = (n: number) => { if (!n) return "tono original"; const a = Math.abs(n), t = Math.floor(a / 2), half = a % 2 ? "½" : ""; return `${n > 0 ? "+" : "−"}${t || !half ? t : ""}${half} ${a === 2 ? "tono" : a < 2 ? "tono" : "tonos"}`; };
/** Barra de tono: −1, −½, +½, +1 y regresar al original. `onChange` recibe los medios tonos nuevos. */
function toneBar(doc: ChartDoc, c: Chart, onChange: (semis: number) => void, extra?: HTMLElement | null) {
  const cur = doc.transpose ?? 0;
  const set = (d: number) => onChange(clampSemis(cur + d));
  const label = c.meta.key ? `${c.meta.key} → ${transposeKey(c.meta.key, cur)}` : semisLabel(cur);
  return h("div", { class: "esc-tone", role: "group", "aria-label": "Tono" },
    h("button", { onclick: () => set(-2), "aria-label": "Bajar un tono" }, "−1"),
    h("button", { onclick: () => set(-1), "aria-label": "Bajar medio tono" }, "−½"),
    h("span", { class: "now", "aria-live": "polite" }, h("b", null, cur ? semisLabel(cur) : "Tono original"), c.meta.key && cur ? h("small", null, label) : null),
    h("button", { onclick: () => set(1), "aria-label": "Subir medio tono" }, "+½"),
    h("button", { onclick: () => set(2), "aria-label": "Subir un tono" }, "+1"),
    cur ? h("button", { class: "ghost", onclick: () => onChange(0) }, "Original") : null,
    extra ?? null);
}

/** Tempo de hoy: −5, −1, +1, +5, marcar con toques y regresar al de la hoja. */
function tempoBar(doc: ChartDoc, base: number, onChange: (bpm: number | undefined) => void) {
  const cur = () => doc.bpm ?? base;
  const set = (v: number) => { const n = Math.max(30, Math.min(300, Math.round(v))); onChange(n === base ? undefined : n); };
  let taps: number[] = [];
  const tap = h("button", { class: "tap", "aria-label": "Marcar el tempo con toques", onclick: () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500).concat(now).slice(-6);
    tap.textContent = taps.length < 3 ? `Marcar ${"•".repeat(taps.length)}` : "Marcar";
    if (taps.length >= 3) {
      const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
      set(60000 / gaps[Math.floor(gaps.length / 2)]);
    }
  } }, "Marcar");
  return h("div", { class: "esc-tone", role: "group", "aria-label": "Tempo" },
    h("button", { onclick: () => set(cur() - 5), "aria-label": "5 más lento" }, "−5"),
    h("button", { onclick: () => set(cur() - 1), "aria-label": "1 más lento" }, "−1"),
    h("span", { class: "now", "aria-live": "polite" }, h("b", null, `♩ ${cur()}`), h("small", null, doc.bpm ? `en la hoja: ${base}` : "el de la hoja")),
    h("button", { onclick: () => set(cur() + 1), "aria-label": "1 más rápido" }, "+1"),
    h("button", { onclick: () => set(cur() + 5), "aria-label": "5 más rápido" }, "+5"),
    tap,
    h("button", { class: "ghost", onclick: () => onChange(undefined) }, "Original"));
}

// ---------- una hoja ----------
async function openChart(id: string, mode: "edit" | "view") {
  const d = await getChart(id);
  if (!d) { ctx.toast("Esa hoja ya no existe.", true); return back(); }
  let doc = d;
  const linked = isLinked(doc);
  const preview = h("div", { class: "esc-sheet" });
  const errs = h("ul", { class: "esc-errs", "aria-live": "polite" });
  const title = h("h2", { tabindex: "-1" }, doc.title);
  const tone = h("div", { class: "esc-tonewrap" });
  let saveTimer = 0;
  const persist = (now = false) => { clearTimeout(saveTimer); const run = async () => { saveTimer = 0; doc = await putChart({ ...doc, t: Date.now() }); title.textContent = doc.title; }; if (now) void run(); else saveTimer = window.setTimeout(run, 600); };
  cleanup.push(() => { if (saveTimer) { clearTimeout(saveTimer); void putChart({ ...doc, t: Date.now() }); } });
  const draw = () => {
    const c = parseChart(doc.text);
    const chartEl = renderChart(transposeChart(c, doc.transpose ?? 0), doc, { onShape: (name, idx) => { doc.shapes = { ...doc.shapes, [name]: idx }; persist(); draw(); } });
    preview.replaceChildren(chartEl);
    // Hoja ligada en modo Editar: tocar un compás lo abre (acordes, letra, frases y grabar).
    if (linked && mode === "edit") chartEl.addEventListener("click", (e) => { const k = barIndex(chartEl, e.target as HTMLElement); if (k < 0) return; e.stopPropagation(); e.preventDefault(); void barCard(ui(), doc, k, (nd) => { doc = nd; keepScroll(root!, () => { title.textContent = doc.title; draw(); }); }); }, true);
    const layer = inkLayer(chartEl, { get: () => doc.ink ?? [], save: (k) => { doc.ink = k; persist(true); } });
    requestAnimationFrame(() => layer.redraw());
    errs.replaceChildren(...c.errors.slice(0, 6).map((e) => h("li", null, h("button", { class: "linkbtn", onclick: () => goLine(e.line) }, `Renglón ${e.line}`), `: ${e.msg}`)));
    const fix = mode === "edit" && !linked && doc.transpose ? h("button", { class: "ghost", onclick: () => {
      ta.value = transposeText(ta.value, doc.transpose ?? 0); doc.text = ta.value; doc.transpose = 0; persist(true); draw();
      ctx.toast("Los acordes del texto quedaron en el tono nuevo.");
    } }, "Dejar así en el texto") : null;
    tone.replaceChildren(toneBar(doc, c, (n) => { doc.transpose = n; persist(true); draw(); }, fix));
  };
  const ta = h("textarea", { class: "esc-src", spellcheck: false, autocapitalize: "off", autocomplete: "off", "aria-label": "Texto de la hoja" }) as HTMLTextAreaElement;
  ta.value = doc.text;
  let drawTimer = 0;
  ta.addEventListener("input", () => { doc.text = ta.value; persist(); clearTimeout(drawTimer); drawTimer = window.setTimeout(draw, 160); });
  // Pegar una cifra con letra (de Cifra Club, Ultimate Guitar, WhatsApp…): se ofrece convertirla.
  ta.addEventListener("paste", (e) => {
    const txt = e.clipboardData?.getData("text/plain") ?? "";
    if (txt.split("\n").length < 3 || looksLikeChart(txt)) return;
    const r = lyricSheetToChart(txt.split("\n"), "");
    if (r.chordLines < 2 || !confirm(`Parece una cifra con acordes sobre la letra (${r.chordLines} renglones de acordes). ¿La convierto a hoja?`)) return;
    e.preventDefault();
    // Hoja recién creada (casi vacía): la cifra la reemplaza completa; si ya había algo, se agrega donde estás.
    if (ta.value.trim().length < 60) insertAt(ta, r.text, 0, ta.value.length);
    else insertAt(ta, r.text.replace(/^Título:.*\nCompás:.*\n/, ""), ta.selectionStart, ta.selectionEnd);
  });
  ta.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    // Enter en un renglón de compases avanza al siguiente compás; un segundo Enter abre renglón nuevo.
    const p = ta.selectionStart, line = ta.value.slice(ta.value.lastIndexOf("\n", p - 1) + 1, p);
    const after = ta.value.slice(p, ta.value.indexOf("\n", p) < 0 ? undefined : ta.value.indexOf("\n", p));
    const isBars = /\|/.test(line) || /^\s*\[[^\]]*\]\s*\S/.test(line);
    if (after.trim() || !isBars) return;
    e.preventDefault();
    if (/\|\s*$/.test(line)) { const cut = line.length - line.replace(/\s*\|\s*$/, "").length; insertAt(ta, "\n", p - cut, p); }
    else insertAt(ta, " | ", p, p);
  });
  const goLine = (n: number) => { const lines = ta.value.split("\n"); const pos = lines.slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(pos, pos + (lines[n - 1]?.length ?? 0)); };
  const helper = h("div", { class: "esc-keys", role: "toolbar", "aria-label": "Símbolos" },
    ...[["|", " | "], ["/", " / "], ["%", " % "], ["𝄆", "||: "], ["𝄇", " :|| "], ["1.", "1. "], ["2.", "2. "], ["[ ]", "\n[Sección] "], ["𝄋", "@segno "], ["𝄌", "@coda "], ["D.S.", "@dsalcoda "], ["Fine", "@fine "], ["“ ”", "\"\" "], ["r4", "r4 "], ["m", "m"], ["7", "7"], ["maj7", "maj7"], ["sus4", "sus4"], ["♭", "b"], ["♯", "#"], ["golpe", "! "], ["silencio", " _ "], ["sostener", " ~ "], ["letra", "\n> "], ["nota", "\n! "]]
      .map(([label, txt]) => h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => { insertAt(ta, txt, ta.selectionStart, ta.selectionEnd); if (txt === "\"\" ") ta.setSelectionRange(ta.selectionStart - 2, ta.selectionStart - 2); } }, label)));
  const help = h("details", { class: "esc-help" }, h("summary", null, "Cómo se escribe una hoja"), helpText());
  const notesBox = notesEditor(doc.notes, (html) => { doc.notes = html; persist(); });
  // Calcar: la foto de tu hoja a mano queda arriba mientras escribes la hoja digital.
  const photoBox = h("div", { class: "esc-photo" });
  const drawPhoto = () => {
    const pick = h("input", { type: "file", accept: "image/*", class: "vh", onchange: async () => {
      const f = pick.files?.[0]; if (!f) return;
      try { doc.photo = await shrinkPhoto(f); persist(true); drawPhoto(); ctx.toast("Foto lista: escribe la hoja mirándola. Pellizca o usa los botones para acercar."); }
      catch { ctx.toast("No pude abrir esa foto.", true); }
    } });
    let z = 1;
    const img = doc.photo ? h("img", { src: doc.photo, alt: "Foto de la hoja a mano", style: "width:100%" }) : null;
    const zoomBy = (d: number) => { z = Math.max(1, Math.min(4, z + d)); if (img) img.style.width = `${z * 100}%`; };
    photoBox.replaceChildren(doc.photo
      ? h("details", { class: "esc-help", open: true }, h("summary", null, "Foto para calcar"),
        h("div", { class: "esc-keys" }, h("button", { type: "button", onclick: () => zoomBy(0.5) }, "Acercar"), h("button", { type: "button", onclick: () => zoomBy(-0.5) }, "Alejar"),
          h("label", { class: "btnlike" }, pick, "Cambiar foto"), h("button", { type: "button", class: "ghost", onclick: () => { doc.photo = undefined; persist(true); drawPhoto(); } }, "Quitar")),
        h("div", { class: "esc-photo-scroll" }, img))
      : h("label", { class: "btnlike esc-photo-add" }, pick, "📷 Calcar desde una foto de tu hoja a mano"));
  };
  drawPhoto();
  const editBtn = h("button", { "aria-pressed": mode === "edit", onclick: () => { persist(true); swap(() => openChart(doc.id, mode === "edit" ? "view" : "edit")); } }, mode === "edit" ? "Ver" : "Editar");
  const playBtn = h("button", { class: "primary", "aria-label": "Tocar y reproducir", onclick: () => { persist(true); go(() => stage([doc.id], 0, true)); } }, icon("play", 18), "Tocar");
  const more = h("button", { class: "ibtn", "aria-label": "Más opciones", onclick: () => chartMenu(doc, more, () => swap(() => openChart(doc.id, mode))) }, icon("dots", 20));
  const header = h("header", { class: "esc-head" }, backBtn(), title, h("span", { class: "esc-acts" }, editBtn, playBtn, more));
  // Al día con la canción: lo guardado se ve al instante y se corrige si algo cambió.
  const sync = async () => { const x = await refresh(ctx.songs, doc); if (!preview.isConnected) return; if (x.changed) { doc = await putChart({ ...x.doc, t: Date.now() }); title.textContent = doc.title; draw(); } if (x.lost.length) ctx.toast(`${x.lost.length === 1 ? "Una frase apuntaba" : `${x.lost.length} frases apuntaban`} a compases o pistas que ya no están en la canción (${[...new Set(x.lost)].slice(0, 3).join(", ")}).`); };
  const banner = linked ? h("p", { class: "note esc-link" }, doc.link!.pin ? "📌 Fijada para la tocada: no cambia aunque cambie la canción." : mode === "edit" ? "Toca un compás para cambiar sus acordes, su letra o grabar una frase. La forma (compases, repeticiones, secciones) se cambia en la canción." : "Sigue a su canción.")
    : doc.from && mode === "view" ? h("div", { class: "esc-link inline" }, h("span", null, "Esta hoja salió de una canción pero va por su cuenta."), h("button", { onclick: () => go(() => linkScreen(ui(), doc, doc.from!)) }, "Ligar con su canción")) : null;
  if (linked) { cleanup.push(ctx.songs.onChange(() => { if (ctx.songs.openId() === doc.link?.song) void sync(); })); void sync(); }
  if (mode === "edit" && linked) screen(header, h("main", { class: "esc-main" }, banner, tone, notesBox, preview));
  else if (mode === "edit") screen(header, h("main", { class: "esc-main esc-edit" }, h("div", { class: "esc-editpane" }, photoBox, helper, ta, errs, tone, help, notesBox), preview));
  else screen(header, h("main", { class: "esc-main" }, banner, tone, doc.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(doc.notes) }) : null, preview));
  draw();
  if (mode === "edit" && !linked && doc.text.length < 60) { ta.focus(); ta.setSelectionRange(ta.value.indexOf(":") + 2, ta.value.indexOf(":") + 2); }
}
function insertAt(ta: HTMLTextAreaElement, txt: string, a: number, b: number) {
  ta.focus();
  ta.setRangeText(txt, a, b, "end");
  ta.dispatchEvent(new Event("input"));
}
function helpText() {
  const rows: [string, string][] = [
    ["Título: El Tigre", "Datos de arriba: Título, Artista, Tono, Tempo, Compás y «Encadenar: sí» (pasa a la siguiente sin pausa)."],
    ["[IN] G | D7 | G |", "Un renglón de compases. «[ ]» abre una sección; cada renglón del texto es un renglón de la hoja."],
    ["G / D7 /", "Varios acordes en un compás, con barras «/» por tiempo."],
    ["%", "Repite el compás anterior."],
    ["G! _ D7! ~", "Ritmo: «!» es golpe (acento corto), «_» un tiempo de silencio, «~» sostener lo anterior."],
    ["||: … :|| x3", "Repetición (sin «x», dos veces)."],
    ["1. D7 :|| 2. G ||", "Casillas de 1.ª y 2.ª vez."],
    ["r8 \"Marimba\"", "Multicompás de 8, con su rótulo. En el escenario, tócalo para contar."],
    ["@segno @coda @fine @ds @dsalcoda @dc", "Saltos y marcas."],
    ["3/4  q=140", "Cambio de compás o de tempo en ese compás."],
    ["\"corte\"", "Texto encima del compás."],
    ["> la | letra", "Letra debajo del renglón anterior, separada por compás."],
    ["! Entra el bajo", "Nota para en vivo de la sección (se ve en amarillo)."],
    ["N.C.", "Sin acorde. También se aceptan acordes en Do Re Mi: «Solm7», «Fa#»."],
  ];
  return h("dl", null, ...rows.flatMap(([a, b]) => [h("dt", null, h("code", null, a)), h("dd", null, b)]));
}
function notesEditor(html: string, onChange: (html: string) => void) {
  const ed = h("div", { class: "esc-notes rich", contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Notas para en vivo", html: cleanHtml(html) });
  let t = 0;
  ed.addEventListener("input", () => { clearTimeout(t); t = window.setTimeout(() => onChange(cleanHtml(ed.innerHTML)), 400); });
  const cmd = (c: string, v?: string) => { ed.focus(); document.execCommand(c, false, v); onChange(cleanHtml(ed.innerHTML)); };
  const bar = h("div", { class: "esc-keys" },
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("bold"), "aria-label": "Negritas" }, h("b", null, "B")),
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("italic"), "aria-label": "Cursivas" }, h("i", null, "I")),
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("insertUnorderedList"), "aria-label": "Lista" }, "• Lista"),
    ...[["#f2a33a", "Ámbar"], ["#e5484d", "Rojo"], ["#3e8e47", "Verde"], ["#17181c", "Negro"]].map(([c, n]) =>
      h("button", { type: "button", class: "swatch", style: `--c:${c}`, "aria-label": `Color ${n}`, onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("foreColor", c) })));
  return h("details", { class: "esc-help", open: !!html }, h("summary", null, "Notas para en vivo de la pieza"), bar, ed);
}

// ---------- dibujo de la hoja ----------
/** Número de compás (en toda la hoja) del elemento tocado, o -1. */
function barIndex(chart: HTMLElement, el: HTMLElement): number { const b = el.closest<HTMLElement>(".bar"); return b ? [...chart.querySelectorAll(".bar")].indexOf(b) : -1; }
function keepScroll(el: HTMLElement, fn: () => void) { const y = el.scrollTop; fn(); el.scrollTop = y; requestAnimationFrame(() => { el.scrollTop = y; }); }
/** Frases que caen en cada compás de la hoja, ya en el tono de hoy. */
function snipsAt(doc: ChartDoc): { sn: Snip; i: number }[][] {
  const l = doc.link; if (!l?.snips.length) return [];
  const sh = l.snips.map((s) => shiftSnip(s, doc.transpose ?? 0)), by = new Map<number, { sn: Snip; i: number }[]>();
  sh.forEach((sn) => sn.bars.forEach((b, i) => { if (!by.has(b.id)) by.set(b.id, []); by.get(b.id)!.push({ sn, i }); }));
  return l.ids.map((id) => by.get(id) ?? []);
}
interface RenderOpts { onShape?: (name: string, idx: number) => void; onRest?: (bar: Bar, si: number, bi: number) => void; stage?: boolean }
const COLS_MAX = 8;
export function renderChart(c: Chart, doc: ChartDoc, o: RenderOpts = {}): HTMLElement {
  const wrap = h("div", { class: "esc-chart", style: `--z:${zoom()}` });
  wrap.append(h("div", { class: "esc-title" }, h("h1", null, c.meta.title || doc.title), h("p", null, [c.meta.artist, summary(c), doc.transpose ? `(${semisLabel(doc.transpose)})` : "", doc.bpm ? `hoy ♩ ${doc.bpm}` : ""].filter(Boolean).join(" · "))));
  const steps = route(c);
  if (steps.length > 1) wrap.append(h("nav", { class: "esc-route", "aria-label": "Ruta de la pieza" }, ...steps.map((s) =>
    s.section == null ? h("span", { class: "jump" }, s.label) :
      h("button", { "data-sec": s.section, onclick: () => wrap.querySelector<HTMLElement>(`[data-section="${s.section}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }) }, s.label, s.times > 1 ? h("small", null, ` ×${s.times}`) : null))));
  const chosen = chordsIn(c).filter((n) => doc.shapes[n] != null);
  if (chosen.length) wrap.append(h("div", { class: "esc-shapes" }, ...chosen.map((n) => {
    const info = parseChord(n)!, sh = guitarShapes(info, sys())[doc.shapes[n]];
    return sh ? h("button", { class: "voicing mini", onclick: () => chordPop(n, doc, o.onShape), "aria-label": `Figura de ${n}` }, h("b", null, prettyChord(n)), h("span", { html: sh.svg })) : null;
  })));
  const cols = Math.min(COLS_MAX, Math.max(4, ...c.sections.flatMap((s) => s.rows.map((r) => r.bars.length))));
  const phr = snipsAt(doc); let flat = 0;
  c.sections.forEach((s, si) => {
    const sec = h("section", { class: "esc-sec", "data-section": si });
    if (s.name) sec.append(h("div", { class: "esc-sech" }, h("span", { class: "box" }, s.name)));
    for (const n of s.notes) sec.append(h("p", { class: "esc-live" }, n));
    let bi = 0;
    for (const row of s.rows) for (let k = 0; k < row.bars.length; k += cols) {
      const r = h("div", { class: "esc-row4", style: `--cols:${cols}` });
      const cut = row.bars.slice(k, k + cols); if (cut.some((_, i) => phr[flat + i]?.length)) r.classList.add("fr");
      cut.forEach((b) => { r.append(renderBar(b, si, bi, doc, o, phr[flat++])); bi++; });
      sec.append(r);
    }
    wrap.append(sec);
  });
  if (c.errors.length && !o.stage) wrap.append(h("p", { class: "note" }, `${c.errors.length} ${c.errors.length === 1 ? "cosa" : "cosas"} sin entender (ver arriba).`));
  return wrap;
}
function renderBar(b: Bar, si: number, bi: number, doc: ChartDoc, o: RenderOpts, phr: { sn: Snip; i: number }[] = []): HTMLElement {
  const cls = ["bar", b.repStart && "rs", b.repEnd && "re", b.double && "dbl", b.volta && "volta"].filter(Boolean).join(" ");
  const top = h("div", { class: "btop" },
    b.volta ? h("span", { class: "vl" }, b.volta.join(", ") + ".") : null,
    ...b.marks.map((m) => h("span", { class: `mk ${m === "segno" || m === "coda" ? "sym" : ""}` }, MARK_TEXT[m])),
    b.meter ? h("span", { class: "mt" }, b.meter) : null,
    b.tempo ? h("span", { class: "tp" }, `♩=${b.tempo}`) : null,
    b.text ? h("span", { class: "tx" }, b.text) : null);
  const mid = h("div", { class: "bmid" });
  if (b.repStart) mid.append(h("span", { class: "rep l", "aria-label": "Inicio de repetición" }, "𝄆"));
  if (b.rest) {
    mid.append(h("button", { class: "mrest", "aria-label": `Multicompás de ${b.rest}${o.onRest ? ": toca para contar" : ""}`, onclick: () => o.onRest?.(b, si, bi) }, h("span", { class: "n" }, String(b.rest)), h("i")));
  } else if (b.same && !b.items.length) mid.append(h("span", { class: "same", "aria-label": "Igual al compás anterior" }, "𝄎"));
  else {
    // Cada acorde y cada barra ocupa un lugar del compás según su largo; la letra se ajusta para que
    // todo quepa sin encimarse.
    const slots = h("div", { class: "slots" });
    // Ancho aproximado en «em» de la letra condensada: 0,52 por letra más el margen del acorde.
    const w = b.items.map((it) => (it.k === "chord" ? prettyChord(it.name).length * 0.52 + 0.35 : it.k === "nc" ? 2 : it.k === "rest" || it.k === "hold" ? 0.6 : 0.45));
    const sum = w.reduce((x, y) => x + y, 0) || 1;
    slots.style.gridTemplateColumns = w.map((x) => `${x.toFixed(2)}fr`).join(" ");
    slots.style.setProperty("--fs", `${Math.min(30, 88 / sum).toFixed(1)}cqi`);
    b.items.forEach((it, k) => {
      if (it.k === "slash") slots.append(h("span", { class: "sl", "aria-hidden": "true" }, "/"));
      else if (it.k === "nc") slots.append(h("span", { class: "nc" }, "N.C."));
      else if (it.k === "rest") slots.append(h("span", { class: "rs", "aria-label": "Silencio" }, "𝄽"));
      else if (it.k === "hold") slots.append(h("span", { class: "hold", "aria-label": "Sostener" }, "—"));
      else { const name = it.name; slots.append(h("button", { class: `ch${it.hit ? " hit" : ""}`, "data-k": k, "aria-label": it.hit ? `${name}, golpe` : undefined, onclick: () => chordPop(name, doc, o.onShape) }, prettyChord(name))); }
    });
    if (b.items.length > 1) slots.classList.add("multi");
    mid.append(slots);
  }
  if (b.repEnd) mid.append(h("span", { class: "rep r", "aria-label": `Fin de repetición, ${b.repEnd} veces` }, "𝄇", b.repEnd > 2 ? h("small", null, `×${b.repEnd}`) : null));
  return h("div", { class: cls, "data-s": si, "data-b": bi }, top, mid, ...phr.map(({ sn, i }) => h("div", { class: "bfr", role: "img", "aria-label": `${sn.label}, ${sn.view === "tab" ? "tablatura" : sn.view === "staff" ? "pentagrama" : "ritmo"}` }, i === 0 ? h("small", null, sn.label) : null, h("span", { html: barSvg(sn.bars[i].beats, sn, i === 0).svg }))), b.lyric ? h("div", { class: "blyr" }, b.lyric) : null);
}
/** «Bbm7b5» → «B♭m7♭5» (solo para mostrar; el texto guardado no cambia). */
const prettyChord = (n: string) => n.replace(/^([A-G])b/, "$1♭").replace(/^([A-G])#/, "$1♯").replace(/(Do|Re|Mi|Fa|Sol|La|Si)b/, "$1♭").replace(/(Do|Re|Mi|Fa|Sol|La|Si)#/, "$1♯").replace(/([^A-G])b(\d)/g, "$1♭$2").replace(/#(\d)/g, "♯$1").replace(/\/([A-G])b/, "/$1♭").replace(/\/([A-G])#/, "/$1♯");

// ---------- figuras de un acorde ----------
function chordPop(name: string, doc: ChartDoc, onShape?: (name: string, idx: number) => void) {
  const info = parseChord(name);
  if (!info) return;
  document.querySelector(".esc-chordpop")?.remove();
  let inst = (ctx.prefs["esc:inst"] as "guitar" | "bass" | "piano") ?? "guitar";
  const grid = h("div", { class: "esc-shapegrid" });
  const tabs = h("div", { class: "menu-tabs" });
  const close = () => { pop.remove(); if (overlay === close) setOverlay(null); };
  const draw = () => {
    ctx.prefs["esc:inst"] = inst; ctx.savePrefs();
    tabs.replaceChildren(...([["guitar", "Guitarra"], ["bass", "Bajo"], ["piano", "Piano"]] as const).map(([k, t]) => h("button", { "aria-pressed": inst === k, onclick: () => { inst = k; draw(); } }, t)));
    const shapes: Shape[] = inst === "guitar" ? guitarShapes(info, sys()) : inst === "bass" ? bassShapes(info, sys()) : pianoShapes(info, sys());
    grid.replaceChildren(...shapes.map((s, i) => h("div", { class: `voicing ${inst === "guitar" && doc.shapes[name] === i ? "on" : ""}` },
      h("button", { class: "vplay", "aria-label": `Oír ${s.label}`, onclick: () => strum(s.notes, inst) }, h("span", { html: s.svg }), h("small", null, s.label)),
      inst === "guitar" && onShape ? h("button", { class: "linkbtn", onclick: () => { onShape(name, i); close(); } }, doc.shapes[name] === i ? "En la hoja ✓" : "Usar en la hoja") : null)));
    if (!shapes.length) grid.append(h("p", { class: "note" }, "No encontré una posición cómoda para ese acorde."));
  };
  const bass = info.bass != null ? ` con ${pcName(info.bass, sys())} en el bajo` : "";
  const pop = h("div", { class: "esc-chordpop", role: "dialog", "aria-label": `Figuras de ${name}` },
    h("div", { class: "esc-chordcard" },
      h("header", null, h("h3", null, prettyChord(name)), h("small", null, `${pcName(info.root, sys())} ${info.type.n.toLowerCase()}${bass} · ${info.type.f}`),
        h("button", { class: "ibtn", "aria-label": "Cerrar", onclick: close }, icon("close", 20))),
      tabs, grid, h("button", { class: "ghost", onclick: async () => { try { await (await import("../../ideas/ideasUi")).ver(ctx as unknown as Parameters<typeof import("../../ideas/ideasUi")["ver"]>[0], prettyChord(name), [name]); } catch { ctx.toast("No se pudo abrir el visor: revisa tu conexión.", true); } } }, "Ver en 3D")));
  pop.addEventListener("click", (e) => { if (e.target === pop) close(); });
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  root!.append(pop);
  setOverlay(close);
  draw();
  (pop.querySelector(".vplay") as HTMLElement | null)?.focus();
}

// ---------- pedales y control MIDI ----------
const maps = (): Maps => fixMaps(ctx.prefs["esc:maps"], ctx.prefs["esc:pedal"] as { next?: string; prev?: string } | undefined);
const saveMaps = (m: Maps) => { ctx.prefs["esc:maps"] = m; ctx.savePrefs(); };
async function pedalesScreen(set: string | null) {
  const { pedales } = await import("./pedalesUi"), l = set ? (await setlists()).find((x) => x.id === set) : null;
  const box = h("main", { class: "esc-main" }); screen(head("Pedales y control MIDI"), box);
  cleanup.push(pedales(box, { get: maps, set: saveMaps, toast: ctx.toast, list: l ? { id: l.id, name: l.name } : null }));
}

// ---------- escenario ----------
type Sound = "click" | "chords" | "both" | "band" | "none";
const SOUND_TXT: Record<Sound, string> = { click: "Clic", chords: "Acordes", both: "Clic y acordes", band: "Banda virtual", none: "Sin sonido" };
async function stage(ids: string[], idx: number, autoplay = false, set: string | null = null) {
  const goTo = (i: number, auto = false) => { if (i >= 0 && i < ids.length) swap(() => stage(ids, i, auto, set)); };
  const doc = await getChart(ids[idx]);
  if (!doc) { ctx.toast("Esa hoja ya no existe.", true); return back(); }
  const raw = parseChart(doc.text);
  let c = transposeChart(raw, doc.transpose ?? 0);
  // Candado: evita que un roce abra figuras o mueva la hoja por accidente; nunca encierra (Atrás, tono,
  // reproducir y letra siguen a la mano). Se quita tocándolo dos veces.
  let locked = ctx.prefs["esc:locked"] === true;
  let night = ctx.prefs["esc:night"] === true;
  let oneHand = ctx.prefs["esc:onehand"] === true;
  let contrast = ctx.prefs["esc:contrast"] === true;
  const nextDoc = idx + 1 < ids.length ? await getChart(ids[idx + 1]) : undefined;
  const scroller = h("div", { class: "esc-stage-scroll" });
  const toneWrap = h("div", { class: "esc-tonewrap stage", hidden: true });
  const tempoWrap = h("div", { class: "esc-tonewrap stage", hidden: true });
  const baseTempo = () => raw.meta.tempo || 100;
  /** Tempo de hoy contra el de la hoja (los cambios de tempo dentro de la pieza se mueven en la misma proporción). */
  const factor = () => (doc.bpm ? doc.bpm / baseTempo() : 1);
  let sheet: HTMLElement;
  let ink: InkLayer | null = null;
  const inkTool = { color: INK_COLORS[0][0], width: 55, arrow: false };
  const inkWrap = h("div", { class: "esc-tonewrap stage", hidden: true });
  const drawInkBar = () => {
    const tl = inkTool;
    const sync = () => { if (ink) Object.assign(ink.tool, tl); drawInkBar(); };
    inkWrap.replaceChildren(h("div", { class: "esc-tone esc-inkbar", role: "group", "aria-label": "Anotar" },
      ...INK_COLORS.map(([c, n]) => h("button", { class: "swatch", style: `--c:${c}`, "aria-label": `Color ${n}`, "aria-pressed": tl.color === c, onclick: () => { tl.color = c; sync(); } })),
      h("button", { "aria-pressed": tl.width < 45, onclick: () => { tl.width = 28; sync(); } }, "Fino"),
      h("button", { "aria-pressed": tl.width >= 45, onclick: () => { tl.width = 55; sync(); } }, "Grueso"),
      h("button", { "aria-pressed": tl.arrow, onclick: () => { tl.arrow = !tl.arrow; sync(); } }, "→ Flecha"),
      h("button", { onclick: () => ink?.undo(), "aria-label": "Deshacer el último trazo" }, "Deshacer"),
      h("button", { class: "ghost", onclick: () => { if (confirm("¿Borrar todas las anotaciones de esta hoja?")) ink?.clear(); } }, "Borrar todo"),
      h("button", { class: "primary", onclick: () => setInk(false) }, "Listo")));
  };
  const setInk = (v: boolean) => {
    ink?.setMode(v);
    if (ink) Object.assign(ink.tool, inkTool);
    inkWrap.hidden = !v; inkBtn.setAttribute("aria-pressed", String(v));
    if (v) { toneWrap.hidden = tempoWrap.hidden = true; drawInkBar(); ctx.toast("Dibuja con el dedo sobre la hoja. Con lápiz se puede dibujar siempre."); }
  };
  const drawSheet = () => {
    c = transposeChart(raw, doc.transpose ?? 0);
    sheet = renderChart(c, doc, { stage: true, onRest: (b, si, bi) => countRest(b, c, si, bi, factor()), onShape: (name, i) => { doc.shapes = { ...doc.shapes, [name]: i }; void putChart({ ...doc, t: Date.now() }); drawSheet(); } });
    scroller.replaceChildren(doc.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(doc.notes) }) : "", sheet);
    const wasOn = ink?.on ?? false;
    ink = inkLayer(sheet, { get: () => doc.ink ?? [], save: (k) => { doc.ink = k; void putChart({ ...doc, t: Date.now() }); } });
    if (wasOn) { ink.setMode(true); Object.assign(ink.tool, inkTool); }
    requestAnimationFrame(() => { ink?.redraw(); if (player.playing) measure(); });
    if (nextDoc) {
      const nc = parseChart(nextDoc.text);
      scroller.append(h("button", { class: "esc-next", onclick: () => goTo(idx + 1) },
        h("small", null, c.meta.attacca ? "Sigue sin pausa" : "Siguiente"), h("b", null, nextDoc.title), h("span", null, summary(nc))));
    } else if (ids.length > 1) scroller.append(h("p", { class: "esc-end" }, "Fin del repertorio"));
    observe();
    toneWrap.replaceChildren(toneBar(doc, raw, (n) => { doc.transpose = n; void putChart({ ...doc, t: Date.now() }); player.stop(); drawSheet(); toneBtn.textContent = n ? `Tono ${semisLabel(n).replace(/ tonos?$/, "")}` : "Tono"; }));
    tempoWrap.replaceChildren(tempoBar(doc, baseTempo(), (bpm) => {
      doc.bpm = bpm; void putChart({ ...doc, t: Date.now() });
      tempoBtn.textContent = `♩ ${bpm ?? baseTempo()}`;
      tempoBtn.classList.toggle("changed", !!bpm);
      if (player.playing) { player.stop(); player.toggle(); }
      tempoWrap.querySelector(".now b")!.textContent = `♩ ${bpm ?? baseTempo()}`;
      tempoWrap.querySelector(".now small")!.textContent = bpm ? `en la hoja: ${baseTempo()}` : "el de la hoja";
    }));
  };
  const toneBtn = h("button", { class: "esc-pill", "aria-label": "Subir o bajar el tono", onclick: () => { toneWrap.hidden = !toneWrap.hidden; tempoWrap.hidden = true; } }, doc.transpose ? `Tono ${semisLabel(doc.transpose).replace(/ tonos?$/, "")}` : "Tono");
  const tempoBtn = h("button", { class: `esc-pill${doc.bpm ? " changed" : ""}`, "aria-label": "Cambiar el tempo", onclick: () => { tempoWrap.hidden = !tempoWrap.hidden; toneWrap.hidden = true; } }, `♩ ${doc.bpm ?? (raw.meta.tempo || 100)}`);
  const playBtn = h("button", { class: "esc-play", "aria-label": "Reproducir" }, icon("play", 22));
  const lockBtn = h("button", { class: "esc-lock", "aria-label": "Candado" });
  const moreBtn = h("button", { class: "ibtn", "aria-label": "Más opciones" }, icon("dots", 20));
  const bar = h("header", { class: "esc-head esc-stagehead" },
    backBtn(ids.length > 1 ? "Salir del repertorio" : "Salir del escenario"),
    h("h2", { tabindex: "-1" }, doc.title, ids.length > 1 ? h("small", null, ` ${idx + 1}/${ids.length}`) : null),
    h("span", { class: "esc-acts" }, playBtn, moreBtn));
  // Segunda fila: lo que se cambia durante la tocada (tono, tempo) y el candado.
  const countBig = h("div", { class: "esc-countin", "aria-live": "assertive", hidden: true });
  const countBtn = h("button", { class: "esc-pill", "aria-label": "Conteo de entrada 4, 3, 2, 1", title: "Conteo de entrada", "aria-pressed": ctx.prefs["esc:countin"] !== false, onclick: () => {
    countIn = !countIn; ctx.prefs["esc:countin"] = countIn; ctx.savePrefs(); countBtn.setAttribute("aria-pressed", String(countIn));
    ctx.toast(countIn ? "Antes de empezar se cuenta 4, 3, 2, 1." : "Sin conteo: empieza de inmediato.");
  } }, "4·3·2·1");
  const ideaBtn = h("button", { class: "esc-pill esc-idea-btn", "aria-label": "Grabar una idea para la bandeja" });
  const ensBtn = h("button", { class: "esc-pill esc-ens-btn", hidden: true }), newBtn = h("button", { class: "esc-newbar", hidden: true }, "La canción cambió: actualizar");
  const inkBtn = h("button", { class: "esc-pill", "aria-label": "Anotar a mano", "aria-pressed": false, onclick: () => setInk(!(ink?.on)) }, "✏️");
  const sub = h("div", { class: "esc-subbar" }, toneBtn, tempoBtn, countBtn, inkBtn, ideaBtn, ensBtn, h("span", { class: "sp" }), lockBtn);
  // Una mano: barra grande para el pulgar (página atrás, tocar, página adelante); se pone del lado que elijas.
  const thumbPlay = h("button", { class: "esc-thumb play", "aria-label": "Reproducir" }, icon("play", 30));
  const thumb = h("div", { class: "esc-thumbbar", role: "toolbar", "aria-label": "Controles para una mano" },
    h("button", { class: "esc-thumb", "aria-label": "Página anterior", onclick: () => page(-1) }, icon("up", 30)),
    thumbPlay,
    h("button", { class: "esc-thumb", "aria-label": "Página siguiente", onclick: () => page(1) }, icon("down", 30)));
  // Tira de lo que suena: sección, compás, tiempos y la sección que viene.
  const nowSec = h("b"), nowBar = h("span", { class: "n" }), nowDots = h("span", { class: "dots" }), nowNext = h("span", { class: "nx" });
  const nowBox = h("div", { class: "in", "aria-hidden": "true" }, nowSec, nowBar, nowDots, nowNext), nowSay = h("span", { class: "say", role: "status" });
  const strip = h("div", { class: "esc-now", hidden: true }, nowBox, nowSay);
  const el = h("div", { class: "esc-stage" }, bar, sub, newBtn, toneWrap, tempoWrap, inkWrap, strip, scroller, countBig, thumb);
  screen(el);
  const setZoom = (d: number) => { ctx.prefs["esc:zoom"] = Math.round((zoom() + d) * 10) / 10; ctx.savePrefs(); sheet.style.setProperty("--z", String(zoom())); if (player.playing) measure(); };
  let sound: Sound = (ctx.prefs["esc:sound"] as Sound) ?? "both";
  let countIn = ctx.prefs["esc:countin"] !== false;
  let gliding = ctx.prefs["esc:glide"] !== false;
  const nextSound = () => { const order: Sound[] = ["click", "chords", "both", "band", "none"]; sound = order[(order.indexOf(sound) + 1) % order.length]; if (sound === "band") void import("../../band/band"); ctx.prefs["esc:sound"] = sound; ctx.savePrefs(); player.replan(); ctx.toast(`Sonido: ${SOUND_TXT[sound]}.`); };
  const nextStyle = async () => {
    const { STYLES } = await import("../../band/band"); await import("../../crear/patrones"); for (const x of STYLES) BAND_NAMES[x.id] = x.name;
    const i = STYLES.findIndex((x) => x.id === (ctx.prefs["esc:band"] ?? "pop"));
    const nx = STYLES[(i + 1) % STYLES.length]; ctx.prefs["esc:band"] = nx.id; ctx.savePrefs(); player.replan();
    ctx.toast(`Banda: ${nx.name}.${sound !== "band" ? " Para oírla, cambia el sonido a «Banda virtual»." : ""}`);
  };
  const masCosas = (): [string, () => void][] => [
    ...(ensayo() ? [] : [["Grabar el ensayo", () => void rehearse()] as [string, () => void]]),
    ["Ver la bandeja", () => go(() => trayScreen(ui()))],
    ["Afinador", () => void tuner()],
    ["Letra más grande", () => setZoom(0.1)],
    ["Letra más chica", () => setZoom(-0.1)],
    [night ? "Hoja clara" : "Modo noche (hoja oscura)", () => { night = !night; ctx.prefs["esc:night"] = night; ctx.savePrefs(); el.classList.toggle("night", night); }],
    [`Una mano: ${oneHand ? "sí" : "no"}`, () => { oneHand = !oneHand; ctx.prefs["esc:onehand"] = oneHand; ctx.savePrefs(); el.classList.toggle("onehand", oneHand); ctx.toast(oneHand ? "Botones grandes abajo. Desliza a los lados para pasar de página." : "Una mano apagado."); }],
    ...(oneHand ? [[`Botones del lado ${ctx.prefs["esc:hand"] === "left" ? "derecho" : "izquierdo"}`, () => { ctx.prefs["esc:hand"] = ctx.prefs["esc:hand"] === "left" ? "right" : "left"; ctx.savePrefs(); el.classList.toggle("lefthand", ctx.prefs["esc:hand"] === "left"); }] as [string, () => void]] : []),
    ["Pedales y control MIDI", () => go(() => pedalesScreen(set))],
    [`Hoja que se desliza sola: ${gliding ? "sí" : "no"}`, () => { gliding = !gliding; ctx.prefs["esc:glide"] = gliding; ctx.savePrefs(); ctx.toast(gliding ? "La hoja se desliza suave mientras suena." : "La hoja avanza por renglones."); }],
    [`Estilo de la banda: ${bandName()}`, () => void nextStyle()],
    [`Percusionista en la banda: ${ctx.prefs["esc:perc"] === true ? "sí" : "no"}`, () => { const on = ctx.prefs["esc:perc"] !== true; ctx.prefs["esc:perc"] = on; ctx.savePrefs(); const l = percOf()?.players ?? []; ctx.toast(on ? `Se suman ${l.map((p) => PLAYERS.find((x) => x[0] === p)?.[1].toLowerCase()).join(", ")}.${sound !== "band" ? " Para oírlos, cambia el sonido a «Banda virtual»." : ""}` : "Banda sin percusionista."); }],
    ["Pasar a canción con banda", () => void toSongWithBand()],
    [`Alto contraste bajo luces: ${contrast ? "sí" : "no"}`, () => { contrast = !contrast; ctx.prefs["esc:contrast"] = contrast; ctx.savePrefs(); el.classList.toggle("contrast", contrast); }],
    [`Conteo de entrada (4, 3, 2, 1): ${countIn ? "sí" : "no"}`, () => { countIn = !countIn; ctx.prefs["esc:countin"] = countIn; ctx.savePrefs(); countBtn.setAttribute("aria-pressed", String(countIn)); ctx.toast(countIn ? "Antes de empezar se cuenta 4, 3, 2, 1." : "Sin conteo: empieza de inmediato."); }],
    [`Sonido al reproducir: ${SOUND_TXT[sound]}`, () => nextSound()],
    ...(idx > 0 ? [["Pieza anterior", () => goTo(idx - 1)] as [string, () => void]] : []),
    ...(nextDoc ? [["Pieza siguiente", () => goTo(idx + 1)] as [string, () => void]] : []),
    ["Editar esta hoja", () => go(() => openChart(doc.id, "edit"))],
  ];
  let down: { x: number; y: number } | null = null;
  moreBtn.onclick = () => popMenu(moreBtn, masCosas());
  // Mantener presionada la hoja: lo mismo, junto al dedo. Con candado o con el lápiz no sale, para no estorbar en la tocada.
  mantener(scroller, () => (locked || ink?.on || overlay ? null : (x, y) => { down = null; menuAqui(x, y, () => { const fuera = ["Afinador", "Editar esta hoja"]; return { title: doc.title, sub: ids.length > 1 ? `${idx + 1} de ${ids.length}` : "", quick: [{ icon: player.playing ? "pause" : "play", label: player.playing ? "Parar" : "Tocar", fn: () => playBtn.click() }, { icon: "up", label: "Tono", fn: () => toneBtn.click() }, { icon: "metro", label: "Tempo", fn: () => tempoBtn.click() }, { icon: "text", label: "Anotar", fn: () => inkBtn.click() }, { icon: "tuner", label: "Afinar", fn: () => void tuner() }, { icon: "file", label: "Editar", fn: () => go(() => openChart(doc.id, "edit")) }], items: masCosas().filter(([t]) => !fuera.includes(t)).map(([label, fn]) => { const [a, ...b] = label.split(": "); return { label: a, sub: b.join(": "), fn }; }) }; }); }));
  el.classList.toggle("night", night);
  el.classList.toggle("onehand", oneHand);
  el.classList.toggle("lefthand", ctx.prefs["esc:hand"] === "left");
  el.classList.toggle("contrast", contrast);
  let armed = 0;
  const applyLock = () => {
    el.classList.toggle("locked", locked);
    lockBtn.replaceChildren(locked ? "🔒" : "🔓");
    lockBtn.setAttribute("aria-pressed", String(locked));
    lockBtn.setAttribute("aria-label", locked ? "Candado puesto: toca dos veces para quitarlo" : "Poner candado");
    ctx.prefs["esc:locked"] = locked; ctx.savePrefs();
  };
  lockBtn.addEventListener("click", () => {
    if (!locked) { locked = true; applyLock(); ctx.toast("Candado puesto: los toques en la hoja solo pasan de página. Toca el candado dos veces para quitarlo."); return; }
    if (Date.now() - armed < 1800) { locked = false; armed = 0; applyLock(); ctx.toast("Candado quitado."); return; }
    armed = Date.now();
    ctx.toast("Toca otra vez el candado para quitarlo.");
  });
  applyLock();
  void wake(true);
  // Paso de página: pedal Bluetooth (flechas, AvPág, espacio) o, con candado, toque en la orilla.
  const page = (dir: 1 | -1) => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    if (dir > 0 && scroller.scrollTop >= max - 4) { if (nextDoc) goTo(idx + 1, player.playing); return; }
    if (dir < 0 && scroller.scrollTop <= 4) { if (idx > 0) goTo(idx - 1); return; }
    userAt = Date.now();
    scroller.scrollBy({ top: dir * scroller.clientHeight * 0.82, behavior: "smooth" });
  };
  const BAND_NAMES: Record<string, string> = { rock: "Rock", pop: "Pop", balada: "Balada", cumbia: "Cumbia", norteno: "Corrido / norteño", bolero: "Bolero", reggae: "Reggae", funk: "Funk", bossa: "Bossa nova", blues: "Blues shuffle", salsa: "Salsa / son", vals: "Vals / ranchera", jarocho: "Son jarocho", huapango: "Huapango", zapateado: "Zapateado", tamborileros: "Tamborileros" };
  const bandName = () => BAND_NAMES[(ctx.prefs["esc:band"] as string) ?? "pop"] ?? "Pop";
  const percOf = () => (ctx.prefs["esc:perc"] === true ? { players: DEFAULT_PLAYERS[(ctx.prefs["esc:band"] as string) ?? "pop"] ?? [] } : undefined);
  // De hoja a canción (función 8): la hoja con su forma, acordes y tempo, más batería, bajo y acompañamiento del estilo.
  const toSongWithBand = async () => {
    if (!ctx.makeSong) { ctx.toast("Esta parte no está disponible aquí."); return; }
    const band = await import("../../band/band"); await import("../../crear/patrones"); for (const x of band.STYLES) BAND_NAMES[x.id] = x.name;
    const style = band.STYLES.find((x) => x.id === (ctx.prefs["esc:band"] ?? "pop")) ?? band.STYLES[1];
    const seq = playOrder(c);
    if (!seq.length) { ctx.toast("La hoja no tiene compases."); return; }
    const bars = band.barsFromOrder(seq, (si) => c.sections[si]?.name ?? "");
    leave();
    await ctx.makeSong({ title: c.meta.title || doc.title, tempo: Math.round((c.meta.tempo || 100) * factor()), style, seq, bars, sectionName: (si: number) => c.sections[si]?.name ?? "" });
  };
  // Pedales, teclas y control MIDI: cada pisada hace lo que diga el mapa (el general, más el de este repertorio).
  const map = maps(), acts = mapFor(map, set);
  const setBpm = (d: number) => {
    const n = Math.max(30, Math.min(300, (doc.bpm ?? baseTempo()) + d)); doc.bpm = n === baseTempo() ? undefined : n; void putChart({ ...doc, t: Date.now() });
    tempoBtn.textContent = `♩ ${n}`; tempoBtn.classList.toggle("changed", !!doc.bpm); player.replan(); ctx.toast(`Tempo: ${n}.`);
  };
  const section = (dir: 1 | -1) => {
    if (player.playing) { const si = player.section(dir); if (si == null) ctx.toast("Ya es la última sección."); else { const n = secName(si); nowNext.textContent = `Va a: ${n}`; strip.classList.add("jump"); nowSay.textContent = `Al terminar el compás: ${n}`; } return; }
    const all = [...sheet.querySelectorAll<HTMLElement>(".esc-sec")], top = scroller.getBoundingClientRect().top, y = all.map((x) => x.getBoundingClientRect().top - top);
    const k = dir > 0 ? y.findIndex((v) => v > 12) : y.reduce((a, v, i) => (v < -12 ? i : a), -1); if (k < 0) return;
    scroller.scrollBy({ top: y[k] - 2, behavior: still() ? "auto" : "smooth" }); markSection(all[k].dataset.section ?? "");
  };
  const rehearse = async () => {
    if (ensayo()) { const x = await ensayoStop(ui()); drawEns(); if (x) ctx.toast(`Ensayo de ${clockText(x.secs)} guardado.`); return; }
    const x = await ensayoStart(ui(), ids.length > 1 ? `Ensayo: ${doc.title} y más` : `Ensayo: ${doc.title}`); if (x) { x.charts.add(doc.id); x.mark(doc.title); drawEns(); ctx.toast("Grabando el ensayo. Sigue aunque cambies de pieza."); }
  };
  const run: Record<Act, () => void> = {
    next: () => page(1), prev: () => page(-1), play: () => player.toggle(), secNext: () => section(1), secPrev: () => section(-1),
    songNext: () => { if (nextDoc) goTo(idx + 1); else ctx.toast("Es la última pieza."); }, songPrev: () => { if (idx > 0) goTo(idx - 1); else ctx.toast("Es la primera pieza."); },
    sound: nextSound, style: () => void nextStyle(), slower: () => setBpm(-4), faster: () => setBpm(4), idea: () => ideaBtn.click(), rec: () => void rehearse(),
    mark: () => { const x = ensayo(); if (x) { x.mark(`${doc.title}, compás ${visible() + 1}`); ctx.toast("Marcado."); } else ctx.toast("Primero empieza a grabar el ensayo."); },
  };
  const presses = new Presses((id) => !!acts[`${id}*`], (id) => {
    if (overlay || !el.isConnected) return; const a = acts[id]; if (a) { run[a](); return; }
    if (map.pc && id.startsWith("pc:")) { const n = Number(id.slice(3)); if (n < ids.length && n !== idx) goTo(n); }
  });
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement; if (overlay || e.ctrlKey || e.metaKey || e.altKey || t.closest?.("input,textarea,select")) return;
    const id = `key:${e.key}`, own = map.all[id] || (set && map.sets[set]?.[id]);
    // Con teclado, Intro y espacio oprimen el botón enfocado; un pedal asignado manda siempre.
    if (!own && (e.key === "Enter" || e.key === " ") && t.closest?.("button,a,summary") && t.matches(":focus-visible")) return;
    if (e.key === " " && !own) { if (t === document.body || t.tagName === "H2") { e.preventDefault(); if (!e.repeat) player.toggle(); } return; }
    if (!acts[id] && !acts[`${id}*`]) return;
    e.preventDefault(); if (!e.repeat) presses.feed({ id, down: true, hold: true });
  };
  const onKeyUp = (e: KeyboardEvent) => presses.feed({ id: `key:${e.key}`, down: false, hold: true });
  document.addEventListener("keydown", onKey); document.addEventListener("keyup", onKeyUp);
  let midi: { close: () => void } | null = null, gone = false;
  if (usesMidi(map, set)) void openMidi((x) => presses.feed(x)).then((m) => { if (gone) m.close(); else midi = m; }).catch(() => ctx.toast("No pude abrir los pedales MIDI. Revisa el permiso en Pedales y control MIDI.", true));
  cleanup.push(() => { gone = true; midi?.close(); presses.clear(); document.removeEventListener("keyup", onKeyUp); });
  let userAt = 0;
  scroller.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  scroller.addEventListener("pointerup", (e) => {
    if (!down || ink?.on) { down = null; return; }
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    // Deslizar a los lados (con una mano o con candado): pasa de página. Hacia la izquierda, adelante.
    if ((oneHand || locked) && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { page(dx < 0 ? 1 : -1); return; }
    if (!locked || Math.abs(dx) + Math.abs(dy) > 10) return;
    const r = scroller.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x > 0.7) page(1); else if (x < 0.3) page(-1);
  });
  // Con candado, los acordes y multicompases no reaccionan (solo el paso de página).
  scroller.addEventListener("click", (e) => { if (locked && (e.target as HTMLElement).closest(".ch,.mrest,.voicing.mini,.esc-route button")) { e.stopPropagation(); e.preventDefault(); } }, true);
  // El que desliza la hoja manda: mientras reproduce, la hoja sigue al cursor solo si no la moviste hace poco.
  for (const ev of ["wheel", "touchmove"]) scroller.addEventListener(ev, () => { userAt = Date.now(); }, { passive: true });
  // Sección en la que vas: se marca en la tira de ruta.
  let io: IntersectionObserver | null = null;
  function observe() {
    io?.disconnect();
    io = new IntersectionObserver((ents) => {
      const vis = ents.filter((x) => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!vis || player?.playing) return;
      markSection((vis.target as HTMLElement).dataset.section ?? "");
    }, { root: scroller, rootMargin: "0px 0px -60% 0px" });
    sheet.querySelectorAll(".esc-sec").forEach((s) => io!.observe(s));
  }
  const markSection = (s: string) => sheet.querySelectorAll(".esc-route button").forEach((b) => b.classList.toggle("here", (b as HTMLElement).dataset.sec === s));

  // ---------- escenario animado: la hoja se desliza a la par y la tira anuncia lo que viene ----------
  const secName = (si: number) => c.sections[si]?.name || `Sección ${si + 1}`;
  let plan: Plan[] = [], planAt = 0, runs: ReturnType<typeof rows> = [], raf = 0, pos = -1, lastT = 0, cur = 0;
  const measure = () => {
    const top = scroller.getBoundingClientRect().top - scroller.scrollTop, y = new Map([...sheet.querySelectorAll<HTMLElement>(".bar")].map((b) => [`${b.dataset.s}-${b.dataset.b}`, b.getBoundingClientRect().top - top]));
    runs = rows(plan.flatMap((p) => { const v = y.get(`${p.si}-${p.bi}`); return v == null ? [] : [{ ...p, y: v }]; }));
  };
  const slide = (now: number) => {
    raf = requestAnimationFrame(slide); const dt = Math.min(100, now - lastT); lastT = now;
    if (!gliding || still() || Date.now() - userAt < 2500 || ink?.on) { pos = -1; return; }
    const H = scroller.clientHeight, want = Math.max(0, Math.min(scroller.scrollHeight - H, glideAt(runs, now - planAt, H * 0.75) - H * 0.3));
    if (pos < 0) pos = scroller.scrollTop; pos += (want - pos) * (1 - Math.exp(-dt / 140)); if (Math.abs(scroller.scrollTop - pos) >= 0.5) scroller.scrollTop = pos;
  };
  const resized = new ResizeObserver(() => { if (player.playing) measure(); }); resized.observe(scroller);
  cleanup.push(() => { cancelAnimationFrame(raf); resized.disconnect(); });
  const showBar = (k: number) => {
    cur = k; const seq = player.seq(), at = place(seq, k), nx = upcoming(seq, k), last = k === seq.length - 1; strip.classList.remove("jump");
    nowSec.textContent = secName(seq[k].si); nowBar.textContent = `${at.n} de ${at.of}`; strip.classList.toggle("soon", nx?.bars === 0 || last);
    const tail = nextDoc && c.meta.attacca ? `Sigue ${nextDoc.title}` : "Último compás", txt = nx ? (nx.bars ? `En 2 compases: ${secName(nx.si)}` : `Viene: ${secName(nx.si)}`) : last ? tail : "";
    if (txt && nx?.bars !== 0) nowSay.textContent = txt; nowNext.textContent = txt;
  };
  const showBeat = (b: number, per: number, total: number) => {
    const i = b % per; if (nowDots.childElementCount !== per) nowDots.replaceChildren(...Array.from({ length: per }, () => h("i"))); [...nowDots.children].forEach((d, j) => d.classList.toggle("on", j <= i));
    // En el compás de antes la cuenta va hacia atrás, para entrar juntos.
    const nx = upcoming(player.seq(), cur), left = total - b; if (nx?.bars === 0 && left <= per && !strip.classList.contains("jump")) { nowNext.replaceChildren(`${secName(nx.si)} en `, h("strong", null, String(left))); void pop(nowNext.lastElementChild, 1.3); }
  };

  // Reproductor: cursor que recorre la hoja a tempo (con repeticiones, casillas y saltos).
  const player = makePlayer({
    order: () => { const f = factor(); return playOrder(c).map((p) => ({ ...p, tempo: Math.round(p.tempo * f) })); },
    sheet: () => sheet,
    sound: () => sound,
    band: () => {
      if (sound !== "band" || !bandMod) return null;
      const st = bandMod.STYLES.find((x) => x.id === (ctx.prefs["esc:band"] ?? "pop")) ?? bandMod.STYLES[1];
      return { style: st, perc: percOf(), bars: bandMod.barsFromOrder(playOrder(c), (si) => c.sections[si]?.name ?? "") };
    },
    shapeOf: (name) => { const info = parseChord(name); if (!info) return []; const g = guitarShapes(info, sys()); return (g[doc.shapes[name] ?? 0] ?? g[0])?.notes ?? []; },
    follow: (barEl) => {
      if (Date.now() - userAt < 2500 || (gliding && !still())) return;
      const r = barEl.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
      if (r.top < sr.top + sr.height * 0.18 || r.bottom > sr.top + sr.height * 0.7) scroller.scrollBy({ top: r.top - sr.top - sr.height * 0.3, behavior: still() ? "auto" : "smooth" });
    },
    onPlan: (p, at) => { plan = p; planAt = at; measure(); },
    onBar: (k) => showBar(k), onBeat: (b, per, total) => showBeat(b, per, total),
    onSection: (si) => { markSection(String(si)); const n = c.sections[si]?.name; if (n) ensayo()?.mark(`${doc.title} · ${n}`); },
    startAt: () => {
      // Empieza en el primer compás que se ve arriba de la pantalla.
      const sr = scroller.getBoundingClientRect();
      const first = [...sheet.querySelectorAll<HTMLElement>(".bar")].find((b) => b.getBoundingClientRect().bottom > sr.top + 40);
      return first ? { si: Number(first.dataset.s), bi: Number(first.dataset.b) } : null;
    },
    onState: (on) => {
      playBtn.replaceChildren(icon(on ? "pause" : "play", 22)); playBtn.setAttribute("aria-label", on ? "Pausa" : "Reproducir"); el.classList.toggle("playing", on); strip.hidden = !on; cancelAnimationFrame(raf); if (on) { pos = -1; userAt = 0; raf = requestAnimationFrame(slide); }
      thumbPlay.replaceChildren(icon(on ? "pause" : "play", 30)); thumbPlay.setAttribute("aria-label", on ? "Pausa" : "Reproducir");
    },
    onEnd: () => { if (fresh) void apply(); else if (nextDoc && c.meta.attacca) goTo(idx + 1, true); },
    countIn: () => countIn,
    onCount: (n) => { countBig.textContent = n ? String(n) : ""; countBig.hidden = !n; if (n) void anim(countBig, [{ opacity: 0.2, transform: "translate(-50%, -50%) scale(1.25)" }, { opacity: 1, transform: "translate(-50%, -50%) scale(1)" }], 180); },
  });
  playBtn.onclick = () => player.toggle();
  thumbPlay.onclick = () => player.toggle();
  drawSheet();
  const vis = () => { if (document.visibilityState === "visible") void wake(true); else player.stop(); };
  document.addEventListener("visibilitychange", vis);
  cleanup.push(() => { document.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", vis); io?.disconnect(); void wake(false); stopCount(); player.stop(); });
  // ---------- la canción cambia mientras la hoja está abierta ----------
  let fresh: ChartDoc | null = null;
  const again = () => { const y = scroller.scrollTop; swap(async () => { await stage(ids, idx, false, set); const sc = root?.querySelector(".esc-stage-scroll"); if (sc) sc.scrollTop = y; }); };
  const apply = async () => { if (!fresh) return; const x = await refresh(ctx.songs, doc), nd = x.changed ? x.doc : fresh; fresh = null; await putChart({ ...nd, notes: doc.notes, shapes: doc.shapes, transpose: doc.transpose, bpm: doc.bpm, t: Date.now() }); if (scroller.isConnected) again(); };
  newBtn.onclick = () => void apply();
  const sync = async () => {
    const x = await refresh(ctx.songs, doc); if (!scroller.isConnected || !x.changed) return;
    fresh = x.doc;
    // Tocando, con candado, dibujando o grabando, la hoja no se mueve: se avisa y tú decides cuándo.
    if (player.playing || locked || ink?.on || quickOn() || overlay) newBtn.hidden = false; else void apply();
  };
  if (isLinked(doc)) { void sync(); cleanup.push(ctx.songs.onChange(() => { if (isLinked(doc) && ctx.songs.openId() === doc.link.song) void sync(); })); }
  // Tocar el fondo de un compás (no su acorde) abre su tarjeta. Con candado no.
  scroller.addEventListener("click", (e) => {
    const t = e.target as HTMLElement; if (locked || ink?.on || player.playing || t.closest("button,a")) return;
    const k = barIndex(sheet, t); if (k >= 0) void barCard(ui(), doc, k, () => again());
  });
  // ● Idea al vuelo: sirve con candado; se queda en la bandeja.
  const visible = () => { const a = [...sheet.querySelectorAll<HTMLElement>(".bar")], top = scroller.getBoundingClientRect().top + 40; return Math.max(0, a.findIndex((b) => b.getBoundingClientRect().bottom > top)); };
  const recUi = () => { ideaBtn.setAttribute("aria-pressed", String(quickOn())); ideaBtn.replaceChildren(quickOn() ? "■ Detener" : "● Idea"); };
  const endIdea = async () => { const i = await quickStop(ui()); recUi(); ctx.toast(i ? `Idea de ${Math.round(i.secs)} s en la bandeja, desde el compás ${i.n}.` : "Fue muy corta y no se guardó."); };
  let busy = false;
  ideaBtn.onclick = async () => {
    if (busy) return; busy = true;
    try { if (quickOn()) await endIdea(); else { await quickStart(ui(), doc, visible(), () => { const p = player.pos(); if (!p) return null; const all = [...sheet.querySelectorAll<HTMLElement>(".bar")]; return { k: Math.max(0, all.findIndex((b) => Number(b.dataset.s) === p.si && Number(b.dataset.b) === p.bi)), at: p.at, bpm: p.bpm }; }, () => void endIdea()); recUi(); } }
    finally { busy = false; }
  };
  recUi();
  // Ensayo: sigue grabando al pasar de pieza; cada pieza y sección queda marcada.
  const ens = ensayo(); if (ens) { ens.charts.add(doc.id); ens.mark(doc.title); }
  const drawEns = () => { const x = ensayo(); ensBtn.hidden = !x; if (x) ensBtn.textContent = `Ensayo ${clockText(x.secs)}`; };
  const ensT = window.setInterval(drawEns, 1000); drawEns();
  ensBtn.onclick = () => popMenu(ensBtn, [
    ["Marcar este momento", () => { const x = ensayo(); if (x) { x.mark(`${doc.title}, compás ${visible() + 1}`); ctx.toast("Marcado."); } }],
    ["Terminar y guardar el ensayo", () => void ensayoStop(ui()).then((x) => { drawEns(); if (x) ctx.toast(`Ensayo de ${clockText(x.secs)} guardado. Lo escuchas en Tocar en vivo → Ensayos.`); })],
  ]);
  cleanup.push(() => { clearInterval(ensT); if (quickOn()) void endIdea(); });
  bar.querySelector("h2")?.focus({ preventScroll: true });
  if (autoplay) setTimeout(() => player.toggle(), 400);
}

interface Plan { t0: number; t1: number; si: number; bi: number }
interface PlayerOpts {
  order: () => ReturnType<typeof playOrder>; sheet: () => HTMLElement; sound: () => Sound;
  shapeOf: (name: string) => number[]; follow: (bar: HTMLElement) => void; onSection: (si: number) => void;
  startAt: () => { si: number; bi: number } | null; onState: (on: boolean) => void; onEnd: () => void;
  countIn: () => boolean; onCount: (n: number) => void;
  /** Cuándo se ve cada compás (ms desde `at`, reloj de la página). */ onPlan: (p: Plan[], at: number) => void; onBar: (k: number) => void; onBeat: (b: number, per: number, total: number) => void;
  band?: () => { style: unknown; bars: unknown[]; perc?: import("../../band/band").PercOpts } | null;
}
/** El acorde del compás: rasgueo de guitarra (la figura elegida) con la fundamental grave abajo. */
function chordSound(name: string, notes: number[], hit: boolean) {
  const info = parseChord(name);
  if (!info || !notes.length) return;
  const bass = 36 + (info.bass ?? info.root);
  strum([bass], "bass");
  strum(notes, hit ? "guitar" : "guitar", hit ? 0.25 : 1.6);
}
/** Recorre la hoja a tempo: un compás de entrada con clic, luego marca el compás y el acorde que suenan. */
let bandMod: typeof import("../../band/band") | null = null, bandSynth: typeof import("../../band/synth") | null = null;
function makePlayer(o: PlayerOpts) {
  void Promise.all([import("../../band/band"), import("../../band/synth"), import("../../crear/patrones")]).then(([a, b]) => { bandMod = a; bandSynth = b; }).catch(() => { /* sin banda */ });
  type Ev = { t: number; kind: "beat" | "bar" | "chord" | "end" | "count" | "band" | "tick"; accent?: boolean; p?: number; name?: string; idx?: number; hit?: boolean; n?: number; per?: number; only?: "snd" | "vis"; ms?: number };
  let evs: Ev[] = [], e = 0, seq: ReturnType<typeof playOrder> = [], t0 = 0, lat = 0, plan: Plan[] = [], bandInfo: ReturnType<NonNullable<PlayerOpts["band"]>> = null, k = 0, pend: number | null = null;
  let timer = 0, playing = false, here: { si: number; bi: number; at: number; bpm: number } | null = null;
  const clear = () => o.sheet().querySelectorAll(".now").forEach((x) => x.classList.remove("now"));
  const stop = () => { clearInterval(timer); timer = 0; here = null; o.onCount(0); if (playing) { playing = false; o.onState(false); } clear(); };
  // En compases compuestos (6/8, 9/8, 12/8) el tempo es de la negra con puntillo.
  const beatOf = (meter: string, tempo: number) => {
    const [n, d] = meter.split("/").map(Number), comp = d === 8 && n % 3 === 0 && n > 3, q = 60000 / (tempo || 100);
    return { step: comp ? q : q * 4 / (d || 4), per: comp ? n / 3 : n || 4, quarters: (n || 4) * 4 / (d || 4) };
  };
  /** Todo lo que pasa desde el compás `from`, que empieza en `t`. Lo que se ve espera lo que tarda en oírse (latencia medida
   * en Ajustes → Audio): el compás se ilumina cuando el acorde llega a tus oídos, no cuando sale de la app. */
  const build = (from: number, t: number): { evs: Ev[]; plan: Plan[] } => {
    const out: Ev[] = [{ t: t + lat, kind: "count", n: 0 }], pl: Plan[] = [];
    for (let p = from; p < seq.length; p++) {
      const pb = seq[p], bt = beatOf(pb.meter, pb.tempo), bars = Math.max(1, Math.round(pb.beats / bt.quarters)), n = bars * bt.per, total = n * bt.step;
      out.push({ t: t + lat, kind: "bar", p }, { t: t - 40, kind: "band", p, ms: total }); // la banda se programa 40 ms antes con el reloj de audio
      pl.push({ t0: t + lat, t1: t + lat + total, si: pb.si, bi: pb.bi });
      for (let b = 0; b < n; b++) out.push({ t: t + b * bt.step, kind: "beat", accent: b % bt.per === 0 }, { t: t + b * bt.step + lat, kind: "tick", n: b, per: bt.per, idx: n });
      pb.chords.forEach((ch) => { const ev: Ev = { t: t + (ch.at / pb.beats) * total, kind: "chord", p, name: ch.name, idx: ch.el, hit: ch.hit }; if (lat) out.push({ ...ev, only: "snd" }, { ...ev, t: ev.t + lat, only: "vis" }); else out.push(ev); });
      t += total;
    }
    out.push({ t: t + lat, kind: "end" }); return { evs: out, plan: pl };
  };
  const sort = () => evs.sort((a, b) => a.t - b.t || (a.kind === "bar" ? -1 : b.kind === "bar" ? 1 : 0));
  /** Cambia lo que sigue desde el próximo compás: salta a `to`, o solo vuelve a leer el tempo y la banda. */
  const replan = (to?: number): boolean => {
    if (!playing) return false; const nx = evs.slice(e).find((v) => v.kind === "band"); if (!nx && to == null) return true;
    const T = nx ? nx.t + 40 : (evs[evs.length - 1]?.t ?? 0) - lat, go = to ?? pend ?? nx!.p!; if (T - (performance.now() - t0) < 0) return false;
    const seen = (v: Ev) => v.kind === "bar" || v.kind === "tick" || v.kind === "count" || v.only === "vis";
    seq = o.order(); bandInfo = o.band?.() ?? null; const b = build(go, T);
    evs = [...evs.slice(e).filter((v) => v.kind !== "end" && v.kind !== "band" && v.t < T - 1 + (seen(v) ? lat : 0)), ...b.evs]; e = 0; sort(); if (to != null) pend = to;
    plan = [...plan.filter((p) => p.t0 < T + lat - 1), ...b.plan]; o.onPlan(plan, t0); return true;
  };
  const start = () => {
    seq = o.order();
    if (!seq.length) return;
    const at = o.startAt();
    k = at ? seq.findIndex((p) => p.si === at.si && p.bi === at.bi) : 0;
    if (k < 0) k = 0;
    lat = getLatency(); evs = []; e = 0; pend = null;
    const first = beatOf(seq[k].meter, seq[k].tempo);
    let t = 50;
    bandInfo = o.band?.() ?? null;
    // Conteo de entrada (4, 3, 2, 1 en 4/4; 3, 2, 1 en 3/4…), si está activado.
    if (o.countIn()) {
      for (let i = 0; i < first.per; i++) evs.push({ t: i * first.step, kind: "beat", accent: i === 0 }, { t: i * first.step + lat, kind: "count", n: first.per - i });
      t = first.per * first.step;
    }
    const b0 = build(k, t); evs.push(...b0.evs); plan = b0.plan; sort();
    const vib = (() => { try { return (JSON.parse(localStorage.getItem("mf:prefs") ?? "{}") as { vibrate?: boolean }).vibrate === true; } catch { return false; } })();
    t0 = performance.now();
    let counting = true;
    playing = true; o.onState(true); o.onPlan(plan, t0); o.onBar(k);
    timer = window.setInterval(() => {
      const now = performance.now() - t0;
      while (e < evs.length && evs[e].t <= now + 8) {
        const ev = evs[e++], snd = o.sound();
        if (ev.kind === "beat" && vib) { const a = !!ev.accent; window.setTimeout(() => navigator.vibrate?.(a ? 45 : 18), lat); }
        if (ev.kind === "beat" && (snd === "click" || snd === "both" || (snd === "band" && counting))) click(!!ev.accent);
        else if (ev.kind === "tick") o.onBeat(ev.n!, ev.per!, ev.idx!);
        else if (ev.kind === "band") {
          if (snd === "band" && bandInfo && bandMod && bandSynth) {
            counting = false;
            const pb = seq[ev.p!], quarters = pb.beats, q = (ev.ms! / 1000) / Math.max(1, quarters);
            const st = bandInfo.style as import("../../band/band").BandStyle;
            const hits = bandMod.barHits(st, (bandInfo.bars as import("../../band/band").BarIn[])[ev.p!], bandInfo.perc);
            const ac2 = bandSynth.ctx();
            bandSynth.playBar(hits, ac2.currentTime + Math.max(0, (ev.t + 40 - (performance.now() - t0))) / 1000, q, { drums: 0.9, bass: 0.9, comp: 0.7 }, !!st.swing);
          }
        }
        else if (ev.kind === "bar") {
          const pb = seq[ev.p!];
          k = ev.p!; pend = null; o.onBar(k);
          here = { si: pb.si, bi: pb.bi, at: t0 + ev.t, bpm: pb.tempo }; clear();
          const el = o.sheet().querySelector<HTMLElement>(`.bar[data-s="${pb.si}"][data-b="${pb.bi}"]`);
          if (el) { el.classList.add("now"); o.follow(el); }
          o.onSection(pb.si);
        } else if (ev.kind === "chord") {
          const pb = seq[ev.p!];
          const bar = o.sheet().querySelector<HTMLElement>(`.bar[data-s="${pb.si}"][data-b="${pb.bi}"]`);
          if (ev.idx! >= 0 && ev.only !== "snd") {
            bar?.querySelectorAll(".ch.now").forEach((x) => x.classList.remove("now"));
            bar?.querySelectorAll(".ch")[ev.idx!]?.classList.add("now");
          }
          if ((snd === "chords" || snd === "both") && ev.only !== "vis") chordSound(ev.name!, o.shapeOf(ev.name!), !!ev.hit);
        } else if (ev.kind === "count") {
          o.onCount(ev.n!);
        } else if (ev.kind === "end") { stop(); o.onEnd(); return; }
      }
    }, 15);
  };
  return {
    get playing() { return playing; },
    /** Compás que suena y cuándo empezó (reloj de la página). */
    pos: () => here,
    seq: () => seq,
    replan: () => { replan(); },
    /** Salta a la sección siguiente o anterior al terminar el compás. Devuelve a cuál. */
    section: (dir: 1 | -1): number | null => { const to = sectionJump(seq, pend ?? k, dir); return to != null && replan(to) ? seq[to].si : null; },
    stop,
    toggle: () => (playing ? stop() : start()),
  };
}
let lock: WakeLockSentinel | null = null;
async function wake(on: boolean) {
  try {
    if (on && !lock && "wakeLock" in navigator) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* el navegador no lo permite (sin HTTPS o batería baja) */ }
}

// ---------- contador de multicompás ----------
let countTimer = 0;
function stopCount() { clearInterval(countTimer); countTimer = 0; document.querySelector(".esc-count")?.remove(); if (overlay === stopCount) { overlay = null; syncNav(); } }
function countRest(b: Bar, c: Chart, si: number, bi: number, f = 1) {
  stopCount();
  const total = b.rest ?? 1, pos = playOrder(c).find((p) => p.si === si && p.bi === bi);
  const meter = pos?.meter ?? c.meta.meter ?? "4/4", tempo = Math.round((pos?.tempo ?? (c.meta.tempo || 100)) * f);
  const [num, den] = meter.split("/").map(Number);
  // En 6/8, 9/8 y 12/8 se cuenta a la negra con puntillo (2, 3 o 4 pulsos por compás).
  const compound = den === 8 && num % 3 === 0 && num > 3;
  const beats = compound ? num / 3 : num || 4, ms = 60000 / (tempo || 100) * (compound ? 1 : 4 / (den || 4));
  let beat = -beats; // un compás de entrada para empezar a la par
  let sound = ctx.prefs["esc:click"] !== false;
  const big = h("b", null, "Prepárate");
  const sub = h("small", null, `${total} compases · ${meter} · ♩=${tempo}${compound ? " (a la negra con puntillo)" : ""}`);
  const snd = h("button", { class: "ghost", onclick: (e: Event) => { e.stopPropagation(); sound = !sound; ctx.prefs["esc:click"] = sound; ctx.savePrefs(); snd.textContent = sound ? "Clic: sí" : "Clic: no"; } }, sound ? "Clic: sí" : "Clic: no");
  const box = h("div", { class: "esc-count", role: "status", "aria-live": "polite", onclick: stopCount },
    h("div", null, h("span", null, b.text || "Multicompás"), big, sub, h("div", { class: "esc-count-acts" }, snd, h("button", { class: "ghost", onclick: stopCount }, "Parar"))));
  root!.append(box);
  setOverlay(stopCount);
  countTimer = window.setInterval(() => {
    beat++;
    const inBar = ((beat % beats) + beats) % beats;
    if (sound) click(inBar === 0);
    if (beat < 0) { big.textContent = String(-beat); return; }
    const barN = Math.floor(beat / beats) + 1, left = total - barN + 1;
    if (barN > total) { big.textContent = "¡Entra!"; box.classList.add("go"); navigator.vibrate?.([80, 60, 80]); clearInterval(countTimer); setTimeout(stopCount, 2500); return; }
    big.textContent = `${barN} / ${total}`;
    if (inBar === 0 && left === 4) { box.classList.add("warn"); navigator.vibrate?.(120); sub.textContent = "Faltan 4 compases"; }
  }, ms);
}

// ---------- PDF ----------
function printChart(d: ChartDoc) {
  const c = parseChart(d.text);
  const page = h("div", { class: "esc-print" }, d.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(d.notes) }) : null, renderChart(c, d, { stage: true }));
  document.body.append(page);
  document.body.classList.add("esc-printing");
  const done = () => { page.remove(); document.body.classList.remove("esc-printing"); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  setTimeout(() => { try { print(); } catch { ctx.toast("Este dispositivo no permite imprimir desde la app; usa «Enviar copia».", true); done(); } }, 60);
}

