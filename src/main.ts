// Tipografías dentro de la app (licencia OFL): sin pedirlas a Google Fonts, funcionan sin internet.
import { channelsOf } from "./player/canales";
import { ordered as orderedSel } from "./score/clip";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-ext-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-600.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-800.css";
import { pulseFollower } from "./player/pulse";
import "@fontsource/noto-music/music-400.css";
import "./styles.css";
import * as at from "@coderline/alphatab";
import { Engine } from "./player/engine";
import { mutedVoices } from "./player/voces";
import { Editor } from "./editor/editor";
import { dondeVoy } from "./editor/decir";
import { nombresDe } from "./score/nombrar";
import { undoTouched, writeShape, writeTouched } from "./editor/tocado";
import { KeyInput } from "./editor/keys";
import { keymap, label as keyLabel } from "./editor/keymap";
import { indexScore, putIndex } from "./practice/search";
import { cardOf } from "./ui/portada";
import { buildMap } from "./ui/mapa";
import { buildNoteBar } from "./ui/notabar";
import { tarjetaAcorde } from "./ui/nombre";
import { anim, pop, still } from "./ui/mov";
import { barOfId, createSong, drumKit, fromJson, toJson, finishScore, kindOf, fxMap, autoMap, fxChanges, instrumentChanges, masterOf, barOf, refOf, voiceAt, staffOfVoice, voiceInStaff, VOICES_PER_STAFF } from "./score/model";
import { PAGE_LABEL, Cloud, ConflictError, ForbiddenError, LiveSession, clientId, isUuid, loadLocalDoc, localList, rememberSong, saveLocalDoc, setToken, tokenFor, type Peer } from "./collab/cloud";
import { ClaudeLibrary } from "./collab/claudeLib";
import { validOps, validSnapshot } from "./collab/guard";
import { vigila } from "./ui/fallas";
import { Duo } from "./collab/duo";
import { addVersion, clearPending, markPending, pendingSince } from "./collab/vault";
import { h, $, icon, onLongPress } from "./ui/dom";
import { buildTrackDock } from "./ui/trackdock";
import { ARTIFACT, NO_CLOUD_MSG, PUBLIC_URL } from "./config";
import { Capacitor } from "@capacitor/core";
import { buildPalettes } from "./ui/palettes";
import { addLayer, initNav, syncNav, toggleLayer } from "./ui/nav";
import { buildAqui } from "./ui/aqui";
import { pista } from "./ui/pistas";
import { Sheets, ico } from "./ui/sheets";
import { midiName, pcName } from "./score/chords";
import { DRUM_PIECES, LATIN_PIECES, OWN_PIECES, PRESETS, WORLD_PIECES, gmName } from "./score/instruments";
import { FX_PRESETS } from "./player/fxPresets";
import { BANKS, BUILTIN_URL, bankById, type Bank } from "./player/banks";
import { downloadPack, getPack, hasPack } from "./player/downloads";
import { adaptForAlphaTab } from "../scripts/sfadapt.mjs";
import { attachPinch, ZOOM_MAX, ZOOM_MIN } from "./ui/pinch";
import { buildKeypad } from "./ui/keypad";

// Service worker: da a la página el aislamiento que necesita la memoria compartida (la separación de
// pistas usa varios núcleos) y guarda la app para abrirla sin internet. La primera vez que toma control,
// la página se recarga una sola vez para quedar aislada.
if (!ARTIFACT && "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => { /* sin service worker: un solo núcleo */ });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (self.crossOriginIsolated) return;
    try { if (sessionStorage.getItem("mf:coi")) return; sessionStorage.setItem("mf:coi", "1"); } catch { return; }
    reloadWhenIdle();
  });
}

const DUR_GLYPH: Record<number, string> = { 1: "𝅝", 2: "𝅗𝅥", 4: "♩", 8: "♪", 16: "𝅘𝅥𝅯", 32: "𝅘𝅥𝅰", 64: "𝅘𝅥𝅱" };
const DYN = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"];
const PREFS = (() => { try { return JSON.parse(localStorage.getItem("mf:prefs") || "{}"); } catch { return {}; } })();
const savePrefs = () => { try { localStorage.setItem("mf:prefs", JSON.stringify(PREFS)); } catch { /* sin espacio */ } };

// ---------- estructura ----------
const app = $("#app");
const btnTracks = h("button", { class: "tab tracks", "aria-label": "Pistas y mezclador" }, "Pistas", h("span", { class: "dot" }));
const btnSets = h("button", { class: "tab sets", "aria-label": "Ajustes de canción y pista" }, "Ajustes");
const btnLogo = h("button", { class: "logo", "aria-label": "Menú de MusicFees" }, h("img", { class: "mk-green", src: "./icons/mark-green.svg", alt: "" }), h("img", { class: "mk-cream", src: "./icons/mark-cream.svg", alt: "" }), h("span", { class: "wordmark" }, "MusicFees"));
const titleEl = h("span", { class: "title" }, "Sin título");
// Teléfono: una sola barra (regresar, título y pista, guardado, pistas, ajustes, menú). La barra verde de
// arriba se queda solo en la computadora; estos botones hacen lo mismo que los suyos.
const trackEl = h("span", { class: "trackname" }, "");
const mBtn = (name: string, label: string, fn: () => void) => { const b = h("button", { class: "mbtn", "aria-label": label, title: label, onclick: fn }); b.append(ico(name)); return b; };
const mBack = mBtn("back", "Inicio", () => sheets.home());
const mFind = mBtn("search", "Buscar una función", () => sheets.commands());
const mSets = mBtn("sliders", "Ajustes de canción y pista", () => btnSets.click());
const mMenu = mBtn("dots", "Menú", () => btnLogo.click());
// Modo tocar: esconde las herramientas de escritura y el teclado; la partitura ocupa casi toda la pantalla.
const mMode = mBtn("expand", "Modo tocar: solo partitura y reproducción", () => setMode(!document.body.classList.contains("mode-play")));
mMode.classList.add("modebtn");
function setMode(play: boolean) {
  document.body.classList.toggle("mode-play", play);
  mMode.replaceChildren(ico(play ? "pen" : "expand"));
  const l = play ? "Volver a escribir" : "Modo tocar: solo partitura y reproducción";
  mMode.setAttribute("aria-label", l); mMode.title = l; mMode.setAttribute("aria-pressed", String(play));
  if (play) { keys.blur(); document.body.classList.remove("pad-on"); }
  PREFS.mode = play ? "play" : "write"; savePrefs();
  requestAnimationFrame(() => { drawCursor(); scrollToCursor(); });
}
const syncEl = h("span", { class: "sync" }, "");
const btnSide = h("button", { class: "sidebtn", "aria-label": "Paleta de edición", "aria-pressed": "true" }, icon("sidebar", 18), h("span", null, "Paleta"));
const btnSave = h("button", { class: "savebtn", title: "Guardar ahora (Ctrl + S)", onclick: () => void saveNow() }, "✓ Guardado");
const peersEl = h("span", { class: "peerdot" });
const scoreEl = h("div", { id: "score" });
const cursorEl = h("div", { id: "cursor", hidden: true });
const loadingEl = h("div", { class: "loading" }, "Cargando partitura…");
const scoreWrap = h("main", { id: "scoreWrap", "aria-label": "Partitura", tabindex: "0" }, scoreEl, cursorEl, loadingEl);
const ctxStrip = h("div", { class: "ctxstrip", "aria-label": "Cuerdas" });
const tools = h("footer", { class: "tools" });
const paletteHost = h("div", { class: "palettehost", style: "position:relative;z-index:5;flex:none;height:0" });
// Barra del modo propuesta: siempre visible mientras se propone, para enviar o descartar.
const propText = h("span", null, "");
const propBar = h("div", { class: "propbar", role: "status", hidden: true }, propText,
  h("button", { class: "ghost", onclick: () => sheets.proposalsSheet() }, "Enviar o descartar"));
app.append(
  h("header", { class: "top" }, btnTracks, btnLogo, btnSets),
  propBar,
  h("div", { class: "songline" }, mBack, btnSide, h("span", { class: "titlebox" }, titleEl, trackEl), peersEl, syncEl, btnSave, mMode, mFind, mSets, mMenu),
  scoreWrap, paletteHost, tools,
);
const songLine = app.querySelector<HTMLElement>(".songline")!;
// El crédito de alphaTab se queda (lo pide su autor), pero discreto. Los trozos del dibujo llegan
// después del aviso de «dibujado» (se insertan al acercarse a la vista), por eso se vigila el DOM.
new MutationObserver((ms) => {
  for (const m of ms) for (const n of m.addedNodes) {
    if (!(n instanceof Element) || !n.textContent?.includes("rendered by alphaTab")) continue;
    for (const t of n.querySelectorAll("text")) if (t.textContent === "rendered by alphaTab") t.setAttribute("opacity", "0.3");
  }
}).observe(scoreEl, { childList: true, subtree: true });
const toastEl = h("div", { id: "toast", role: "status", hidden: true });
// La ventana acoplada cubre justo la mitad derecha de la partitura en la computadora: aquí se mide dónde está.
new ResizeObserver(() => {
  const r = app.getBoundingClientRect(), w = scoreWrap.getBoundingClientRect(), st = document.documentElement.style;
  st.setProperty("--sc-top", `${w.top}px`); st.setProperty("--sc-bot", `${Math.max(0, r.bottom - w.bottom)}px`);
}).observe(scoreWrap);
// El aviso sale sobre las herramientas (en el teléfono), no encima del título.
new ResizeObserver(() => document.documentElement.style.setProperty("--tools-h", `${tools.offsetHeight}px`)).observe(tools);
document.body.append(toastEl);
let toastT = 0;
export function toast(msg: string, err = false) {
  toastEl.textContent = msg;
  toastEl.classList.toggle("err", err);
  toastEl.hidden = false;
  clearTimeout(toastT);
  toastT = window.setTimeout(() => (toastEl.hidden = true), err ? 6000 : 2600);
}
vigila((m) => toast(m, true));

// ---------- motor y editor ----------
// Arranca con el banco incluido; si el usuario eligió uno descargado y está guardado, ese.
let bank: Bank = bankById(PREFS.bank);
/** Banco original (lo usa el motor de efectos); alphaTab recibe una copia adaptada. */
let bankOriginal: Uint8Array | null = null;
if (bank.pack) { bankOriginal = await getPack(bank.pack).catch(() => null); if (!bankOriginal) bank = BANKS[0]; }
const forAlphaTab = (b: Uint8Array) => { try { return adaptForAlphaTab(b).bytes; } catch { return b; } };
const startBytes = bankOriginal ? forAlphaTab(bankOriginal) : null;
// En pantallas anchas la partitura arranca más grande (en el celular, 85 %).
const engine = new Engine(scoreEl, scoreWrap, PREFS.zoom ?? (innerWidth >= 900 ? 1.1 : 0.85), startBytes ?? BUILTIN_URL);
// ---------- efectos por pista ----------
const fxTracks = () => {
  const map = fxMap(ed.score), au = autoMap(ed.score);
  return ed.score.tracks.map((t) => ({ index: t.index, channels: channelsOf(ed.score, t), fx: map[t.index] ?? null, mute: t.playbackInfo.isMute, solo: t.playbackInfo.isSolo, lanes: au[t.index] ?? null }));
};
/** Calidad ligera del motor de estudio: automática en teléfonos (o la que elija el usuario). */
const lightAudioPref = () => PREFS.audioQuality === "light" || PREFS.saver === true || (PREFS.audioQuality !== "high" && (Capacitor.isNativePlatform() || matchMedia("(pointer: coarse)").matches));
/** Activa o apaga el motor con efectos. Usa el banco elegido, sin la adaptación para alphaTab. */
async function setFx(on: boolean) {
  if (on === !!engine.fx) return;
  if (!on) { frozenInfo = null; engine.frozen.clear(); engine.disableFx(); PREFS.fx = false; savePrefs(); refresh(); return; }
  syncEl.textContent = "Preparando efectos…";
  try {
    const sf = bankOriginal ?? new Uint8Array(await (await fetch(BUILTIN_URL)).arrayBuffer());
    await engine.enableFx(sf, fxTracks, masterOf(ed.score), lightAudioPref());
    PREFS.fx = true; savePrefs();
    setSync(); refresh();
  } catch (e) { setSync(`No se pudieron activar los efectos: ${(e as Error).message}`, true); }
}
/** Cambia de banco. Si hay que descargarlo, muestra el avance con `onProgress`. */
async function setBank(id: string, onProgress: (pct: number) => void = () => {}) {
  const b = bankById(id);
  if (b.id === bank.id) return;
  if (b.pack) {
    bankOriginal = await downloadPack(b.pack, onProgress);
    engine.setSoundFont(forAlphaTab(bankOriginal));
  } else { bankOriginal = null; engine.setSoundFont(BUILTIN_URL); }
  bank = b; PREFS.bank = b.id; savePrefs();
  toast(`Preparando ${b.name}…`);
  if (engine.fx) { engine.disableFx(); await setFx(true); } // el motor con efectos también cambia de banco
}
if (PREFS.layout === "h") engine.setLayout(false);
engine.hearNotes = PREFS.hearNotes !== false;
if (PREFS.saver) engine.setSaver(true);
const ed = new Editor(createSong("blank_gtr", 8), engine);
const keys = new KeyInput(ed, (m) => toast(m));
const cloud = new Cloud();
/** En el artefacto la biblioteca vive en la cuenta de Claude de cada persona. */
const claudeLib = ARTIFACT ? new ClaudeLibrary() : null;
const isClaudeId = (id: string | null) => !!id && id.startsWith("claude-");
let songId: string | null = null;
let live: LiveSession | null = null;
let isCloud = false;
const peerCursors = new Map<string, { el: HTMLElement; c?: Peer["cursor"]; name: string }>();

// ---------- barra de herramientas ----------
const tb = (iconName: string | null, label: string, onClick: () => void, extra: Record<string, unknown> = {}) =>
  h("button", { class: "tbtn", title: label, "aria-label": label, onclick: onClick, ...extra }, iconName ? icon(iconName, 20) : null, extra.text ? String(extra.text) : null);

const voiceSeg = h("div", { class: "seg", role: "group", "aria-label": "Voz" },
  [0, 1, 2, 3].map((v) => h("button", { "data-v": v, "aria-pressed": v === 0, onclick: () => selectVoice(v) }, String(v + 1))));
// Piano (sistema de dos pentagramas): elegir mano. La mano izquierda son las voces 5–8 de la pista.
const handSeg = h("div", { class: "seg hands", role: "group", "aria-label": "Pentagrama del piano", hidden: true },
  h("button", { "data-s": 0, "aria-pressed": true, onclick: () => selectHand(0), title: "Mano derecha (clave de Sol)" }, "Der."),
  h("button", { "data-s": 1, "aria-pressed": false, onclick: () => selectHand(1), title: "Mano izquierda (clave de Fa)" }, "Izq."));
const btnView = tb("tracks", "Ver todas las pistas", () => { ed.viewAll = !ed.viewAll; ed.rerender(); refresh(); });
const btnLyrics = tb("text", "Letra", () => sheets.lyrics(), { text: "Letra" });
const btnChords = tb("grid", "Acordes", () => sheets.chords(), { text: "Acordes" });
// Sección donde está el cursor: tocarla abre el navegador de secciones (ir, bucle, duplicar…).
const btnComments = h("button", { class: "tbtn", title: "Comentarios por compás", "aria-label": "Comentarios por compás", onclick: () => sheets.commentsSheet() }, "💬");
const btnSection = h("button", { class: "tbtn secnav", title: "Secciones de la canción", "aria-label": "Secciones de la canción", onclick: () => sheets.sectionsSheet() }, "§");
const palBtns: Record<string, HTMLButtonElement> = {};
const palDefs: [string, string, string, string][] = [["bar", "𝄞", "Compás y estructura", "Compás"], ["note", "♪", "Duración y dinámica", "Duración"], ["fx", "", "Efectos", "Efectos"], ["text", "", "Texto y acordes", "Texto"]];
const greens = h("div", { class: "greens" }, palDefs.map(([id, glyph, label]) => {
  const b = h("button", { class: "tbtn music", title: label, "aria-label": label, onclick: () => togglePalette(id) }, glyph || icon(id === "fx" ? "wave" : "grid", 20));
  palBtns[id] = b;
  return b;
}));

const zoomVal = h("span", { class: "zoomv" }, "");
const btnUndo = tb("undo", "Deshacer", () => ed.undo());
const btnRedo = tb("redo", "Rehacer", () => ed.redo());
const btnLayout = tb(PREFS.layout === "h" ? "scroll" : "page", "Vista de página u horizontal", () => {
  PREFS.layout = PREFS.layout === "h" ? "p" : "h"; savePrefs(); engine.setLayout(PREFS.layout !== "h");
  btnLayout.replaceChildren(icon(PREFS.layout === "h" ? "scroll" : "page", 20));
});
// Dos formas de escribir: el teclado propio en pantalla (predeterminado en celular) o el del teléfono.
// Con teclado físico (computadora) se escribe directo en cualquiera de los dos modos.
const coarse = matchMedia("(pointer: coarse)").matches;
let inputMode: "pad" | "kbd" = PREFS.input === "kbd" || PREFS.input === "pad" ? PREFS.input : coarse ? "pad" : "kbd";
const btnPad = tb("keypad", "Teclado de MusicFees", () => {
  if (inputMode === "kbd") setInputMode("pad");
  else showPad(!document.body.classList.contains("pad-on"));
});
const pad = buildKeypad(ed, { hide: () => showPad(false), toast: (m) => toast(m), strums: () => sheets.strumSheet(), chord: (el) => chordCard(el), tech: () => sheets.techSheet(), meter: () => sheets.meterSheet(), replay: () => void sheets.compose("hum", true), fret: () => { if (!desk.matches) setMore(false); }, lefty: () => PREFS.lefty === true });
function showPad(on: boolean) {
  document.body.classList.toggle("pad-on", on);
  btnPad.setAttribute("aria-pressed", String(on));
  requestAnimationFrame(() => { drawCursor(); scrollToCursor(); });
}
function setInputMode(m: "pad" | "kbd") {
  inputMode = m; PREFS.input = m; savePrefs();
  if (m === "pad") { keys.blur(); showPad(true); } else showPad(false);
}
const btnKbd = tb("keyboard", "Teclado del teléfono", () => {
  if (inputMode === "pad") { setInputMode("kbd"); toast("Teclado del teléfono. Para volver al de MusicFees toca ▦."); }
  keys.focus();
});
// ▶ despliega todas las opciones: la fila de herramientas se acomoda en varias líneas y aparecen las
// filas de zoom, deshacer, velocidad y metrónomo aunque el teclado esté abierto.
const btnMore = h("button", { class: "tbtn more", "aria-label": "Más herramientas", "aria-expanded": "false", title: "Más herramientas", onclick: () => setMore(!document.body.classList.contains("more")) }, icon("dots", 20));
function setMore(on: boolean) {
  document.body.classList.toggle("more", on);
  btnMore.replaceChildren(icon(on ? "chevronDown" : "dots", 20));
  btnMore.setAttribute("aria-expanded", String(on));
  btnMore.setAttribute("aria-label", on ? "Menos herramientas" : "Más herramientas"); btnMore.title = btnMore.getAttribute("aria-label")!;
  PREFS.more = on; savePrefs();
  requestAnimationFrame(() => { drawCursor(); scrollToCursor(); });
}
// En el teléfono la fila principal lleva solo lo de todos los días (deshacer, teclado, paletas);
// lo demás (clase «x») aparece con ⋯ Más herramientas, junto con las filas de vista y reproducción.
for (const b of [btnKbd, voiceSeg, handSeg, btnSection, btnComments, btnView, btnLyrics, btnChords]) b.classList.add("x");
const r1 = h("div", { class: "row r1" }, btnUndo, btnRedo, btnPad, btnKbd, voiceSeg, handSeg, btnSection, btnComments, btnView, btnLyrics, btnChords, greens, tb("search", "Buscar una función", () => sheets.commands()), btnMore);
const r2 = h("div", { class: "row r2" },
  tb("home", "Ir al inicio", () => { ed.setCursor({ b: 0, i: 0 }); scoreWrap.scrollTo({ top: 0 }); }),
  btnLayout,
  tb("zoomOut", "Alejar", () => setZoom(-0.1)), zoomVal, tb("zoomIn", "Acercar", () => setZoom(0.1)));

const btnCount = tb("countin", "Cuenta antes de tocar", () => { engine.countIn = engine.countIn > 0 ? 0 : 1; refresh(); });
const btnLoop = h("button", { class: "skip loopbtn", "aria-label": "Repetir (bucle)", title: "Repetir (Ctrl + L). Con una selección, repite solo esa parte.", onclick: () => toggleLoop() }, icon("loop", 24));
// En el teléfono el bucle vive en ⋯ Más herramientas (Reproducción): junto a ▶ su lugar es del micrófono.
const btnLoop2 = h("button", { class: "tbtn loop2", "aria-label": "Repetir (bucle)", title: "Repetir (bucle)", onclick: () => toggleLoop() }, icon("loop", 20));
const speedVal = h("span", { class: "zoomv" }, "100%");
const btnMetro = tb("metro", "Metrónomo", () => { engine.metronome = engine.metronome > 0 ? 0 : 1; refresh(); });
const readout = h("span", { class: "readout", "aria-live": "off" });
// El tempo del cursor se toca para cambiarlo.
const tempoBtn = h("button", { class: "tbtn tempo", title: "Cambiar el tempo", "aria-label": "Cambiar el tempo", onclick: () => sheets.tempo() });
const r3 = h("div", { class: "row r3" }, btnCount,
  tb("down", "Más lento", () => setSpeed(-0.1)), speedVal, tb("up", "Más rápido", () => setSpeed(0.1)),
  btnMetro, btnLoop2, readout);

const playBtn = h("button", { class: "play", "aria-label": "Reproducir", onclick: () => {
  if (!engine.soundReady) { toast(soundPct < 100 ? `Los sonidos todavía cargan (${soundPct} %). Suena en cuanto terminen.` : "Preparando los sonidos de esta canción…"); pendingPlay = true; return; }
  if (!engine.playing) applySelRange(true);
  engine.playPause();
} }, icon("play", 26));
let soundPct = 0, pendingPlay = false;
const chipName = h("span", { class: "nm" });
const chipMeta = h("span", { class: "meta" });
const chip = h("button", { class: "chip", title: "Pistas (mantén presionado para sus opciones)", onclick: () => sheets.tracks() }, chipName, chipMeta);
onLongPress(chip, () => sheets.trackMenu(ed.cursor.t));
ed.onBlocked = (msg) => toast(msg, true);
// Micrófono junto a reproducir: canta o toca una frase y se escribe desde el cursor, con la partitura a la vista.
const btnMic = h("button", { class: "skip micbtn", "aria-label": "Grabar con el micrófono y escribir", title: "Grabar con el micrófono y escribir", onclick: () => void sheets.compose("hum", true) }, icon("mic", 24));
// El instrumento de la pista en 3D, a un toque mientras se escribe.
const btn3d = h("button", { class: "skip btn3d", "aria-label": "Ver el instrumento en 3D", title: "Ver el instrumento en 3D (Aprender)", "aria-pressed": false, onclick: () => void toggleLearn() }, "3D");
const transport = h("div", { class: "transport" },
  h("button", { class: "skip", "aria-label": "Compás anterior", onclick: () => jumpBar(-1) }, icon("prev", 28)),
  playBtn,
  h("button", { class: "skip", "aria-label": "Compás siguiente", onclick: () => jumpBar(1) }, icon("next", 28)),
  btnMic, btn3d, btnLoop, chip, tempoBtn);
// En la computadora las tres filas forman la paleta de la izquierda, con su propio desplazamiento.
tools.append(ctxStrip, pad.el, h("div", { class: "rail" }, r1, r2, r3), transport);
if (PREFS.more) setMore(true);
if (inputMode === "pad") showPad(true);
// Tocar la barra o la partitura no debe quitarle el foco al campo oculto: en Android el toque
// genera un «mousedown» tardío que lo soltaba y cerraba el teclado justo después de abrirlo.
for (const el of [tools, paletteHost, scoreWrap]) el.addEventListener("mousedown", (e) => {
  if (!(e.target as HTMLElement).closest("input,select,textarea")) e.preventDefault();
});

// ---------- reproducir la selección (y repetirla en bucle) ----------
/** Ticks de la selección: de su primer tiempo al final del último (compases completos si es «todas las pistas»). */
function selTicks(sel: NonNullable<typeof ed.sel>) {
  const sc = engine.api.score ?? ed.score;
  const a = sel.a.b < sel.z.b || (sel.a.b === sel.z.b && sel.a.i <= sel.z.i) ? sel.a : sel.z;
  const z = a === sel.a ? sel.z : sel.a;
  const mbs = sc.masterBars;
  if (!mbs[a.b] || !mbs[z.b]) return null;
  if (sel.all) return { from: mbs[a.b].start, to: mbs[z.b].start + mbs[z.b].calculateDuration() };
  const tr = sc.tracks[sel.t];
  const b0 = voiceAt(tr, a.b, sel.v)?.beats[a.i], b1 = voiceAt(tr, z.b, sel.v)?.beats[z.i];
  if (!b0 || !b1) return { from: mbs[a.b].start, to: mbs[z.b].start + mbs[z.b].calculateDuration() };
  return { from: b0.absolutePlaybackStart, to: b1.absolutePlaybackStart + b1.playbackDuration };
}
let selPlayKey = "";
/** Con una selección, suena solo esa parte (con Repetir, en bucle); sin selección, la canción completa. */
function applySelRange(restart: boolean) {
  const sel = ed.sel;
  if (sel && (ed.selectedCount > 1 || sel.a.b !== sel.z.b || sel.a.i !== sel.z.i)) {
    const snap = { ...sel, a: { ...sel.a }, z: { ...sel.z } };
    const s = Math.min(snap.a.b, snap.z.b), e = Math.max(snap.a.b, snap.z.b);
    const key = JSON.stringify(snap);
    engine.playRange(() => selTicks(snap), s, e, restart || key !== selPlayKey);
    if (key !== selPlayKey) toast(`${engine.loop ? "⟲ Repitiendo" : "▶ Tocando"} solo la selección: compás ${s + 1}${e > s ? `–${e + 1}` : ""}.`);
    selPlayKey = key;
  } else if (engine.loopRange?.kind === "sel") { engine.clearRange(); selPlayKey = ""; }
}
function toggleLoop() {
  // Un bucle de sección (desde Secciones) se quita aquí mismo.
  if (engine.loop && engine.loopRange?.kind === "bars") { engine.loopBars(null); engine.loop = false; toast("Bucle quitado."); refresh(); return; }
  engine.loop = !engine.loop;
  selPlayKey = "";
  if (engine.loop) {
    applySelRange(!engine.playing);
    const r = engine.loopRange;
    if (!r) toast("⟲ Repetir: toda la canción. Selecciona compases o notas para repetir solo esa parte.");
  } else toast(engine.loopRange ? "Repetir apagado: la selección suena una vez." : "Repetir apagado.");
  refresh();
}

function setZoom(d: number) {
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round((engine.api.settings.display.scale + d) * 10) / 10));
  PREFS.zoom = z; savePrefs(); void engine.setZoom(z); refresh();
}
// Pellizcar la partitura para acercar o alejar.
const pinch = attachPinch(scoreWrap, scoreEl, {
  scale: () => engine.api.settings.display.scale,
  apply: async (z) => { PREFS.zoom = z; savePrefs(); await engine.setZoom(z); refresh(); },
  start: () => { if (down) { clearTimeout(down.timer); down = null; } document.body.classList.add("pinching"); },
  end: () => { document.body.classList.remove("pinching"); requestAnimationFrame(() => drawCursor()); },
  // Dos dedos deshacen, tres rehacen. Se dice qué fue, para que un toque sin querer no pase en silencio.
  taps: (n) => {
    if (PREFS.dosDedos === false || document.body.classList.contains("mode-play")) return; const un = n === 2, can = un ? ed.canUndo : ed.canRedo, what = un ? ed.undoWhat : ed.redoWhat; navigator.vibrate?.(can ? 12 : 4);
    if (!can) { toast(un ? "No hay nada que deshacer." : "No hay nada que rehacer."); return; } if (un) ed.undo(); else ed.redo(); toast(`${un ? "Deshecho" : "Rehecho"}${what ? `: ${what[0].toLowerCase()}${what.slice(1)}` : ""}.${un ? " Con tres dedos lo regresas." : ""}`);
  },
  anchor: (fx, fy) => {
    const off = surfaceOffset(), bl = engine.bounds;
    if (!off || !bl) return null;
    const x = fx + scoreWrap.scrollLeft - off.x, y = fy + scoreWrap.scrollTop - off.y;
    // El tiempo bajo los dedos; si cae entre renglones, el más cercano de ese renglón o el del cursor.
    const beat = bl.getBeatAtPos(x, y) ?? ed.beat;
    const bb = beat ? bl.findBeat(beat)?.realBounds : null;
    if (!beat || !bb) return null;
    return { beat, rx: (x - bb.x) / Math.max(1, bb.w), dy: (y - bb.y) / engine.api.settings.display.scale };
  },
  place: (a, fx, fy) => {
    const { beat, rx, dy } = a as { beat: import("@coderline/alphatab").model.Beat; rx: number; dy: number };
    const off = surfaceOffset(), bb = engine.bounds?.findBeat(beat)?.realBounds;
    if (!off || !bb) return false;
    scoreWrap.scrollLeft = Math.max(0, off.x + bb.x + rx * bb.w - fx);
    scoreWrap.scrollTop = Math.max(0, off.y + bb.y + dy * engine.api.settings.display.scale - fy);
    return true;
  },
});
function setSpeed(d: number) {
  engine.speed = Math.max(0.25, Math.min(2, Math.round((engine.speed + d) * 100) / 100));
  // A otra velocidad las pistas congeladas cambiarían de tono: suenan en vivo mientras tanto.
  if (frozenInfo) {
    if (engine.speed !== 1 && engine.frozen.size) { engine.setFrozen([], null); toast("A otra velocidad las pistas congeladas suenan en vivo (para no cambiar de tono). Al volver a 100 % se congelan otra vez."); }
    else if (engine.speed === 1 && !engine.frozen.size) engine.setFrozen(frozenInfo.tracks, frozenInfo.buf);
  }
  refresh();
}
// ---------- congelar pistas (fluidez con muchas pistas y efectos) ----------
let frozenInfo: { tracks: number[]; buf: AudioBuffer; mix: Float32Array; sr: number; parts: Set<number>; song: string } | null = null;
let freezing = false;
const toAudioBuffer = (data: Float32Array, sr: number) => {
  const frames = Math.max(1, data.length / 2);
  const buf = new AudioBuffer({ numberOfChannels: 2, length: frames, sampleRate: sr });
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let i = 0; i < frames; i++) { L[i] = data[i * 2]; R[i] = data[i * 2 + 1]; }
  return buf;
};
async function freezeTracks(tracks: number[]) {
  if (freezing || !tracks.length) return;
  if (!engine.fx) await setFx(true);
  if (!engine.fx) return;
  if (engine.playing) engine.playPause();
  freezing = true;
  // Congelar por partes: si ya hay pistas congeladas de esta canción, solo se calculan las que faltan.
  const keep = frozenInfo && frozenInfo.song === songId ? frozenInfo : null;
  const already = new Set(keep?.tracks ?? []);
  engine.setFrozen([], null);
  try {
    const { renderFrozenMix } = await import("./export/exporters");
    const parts = await import("./player/freezeParts");
    const sc = ed.score, soloOn = sc.tracks.some((t) => t.playbackInfo.isSolo), song = songId ?? "sin-id";
    const list = tracks.filter((t) => sc.tracks[t] && !already.has(t) && !(soloOn && !sc.tracks[t].playbackInfo.isSolo));
    const saved = new Set(keep?.parts ?? []);
    const { data, sr } = list.length
      ? await renderFrozenMix(engine.api, sc, () => engine.soundFontBytes(), list, (m) => setSync(m), async (t, wet) => { await parts.putPart(song, t, wet); saved.add(t); }, keep ? keep.mix.slice() : null)
      : { data: keep!.mix, sr: keep!.sr };
    const all = [...already, ...list].sort((a, b) => a - b);
    frozenInfo = { tracks: all, buf: toAudioBuffer(data, sr), mix: data, sr, parts: saved, song };
    if (engine.speed === 1) engine.setFrozen(all, frozenInfo.buf);
    toast(list.length < all.length
      ? `❄ ${list.length} pista${list.length > 1 ? "s" : ""} más congelada${list.length > 1 ? "s" : ""} (${all.length} en total); las que ya estaban no se volvieron a calcular.`
      : `❄ ${all.length} pista${all.length > 1 ? "s" : ""} congelada${all.length > 1 ? "s" : ""}: suenan igual y el teléfono trabaja mucho menos. Si editas una, solo esa vuelve a sonar en vivo.`);
  } catch (e) { if (keep && !frozenInfo) frozenInfo = keep; toast(`No se pudo congelar: ${(e as Error).message}`, true); if (frozenInfo && engine.speed === 1) engine.setFrozen(frozenInfo.tracks, frozenInfo.buf); }
  finally { freezing = false; setSync(); refresh(); }
}
function unfreeze(why = "") {
  if (!frozenInfo && !engine.frozen.size) return;
  const song = frozenInfo?.song;
  frozenInfo = null;
  engine.setFrozen([], null);
  if (song) void import("./player/freezeParts").then((p) => p.clearParts(song)).catch(() => {});
  if (why) toast(`Las pistas congeladas volvieron a sonar en vivo: ${why}. Congélalas otra vez cuando termines.`);
  refresh();
}
/** Descongela solo algunas pistas: resta su audio guardado de la mezcla; las demás siguen congeladas. */
async function unfreezeSome(ts: number[]) {
  const fi = frozenInfo;
  if (!fi) return;
  if (!ts.every((t) => fi.parts.has(t))) { unfreeze("editaste una pista congelada"); return; }
  // Mientras se resta, esas pistas suenan en vivo ya (las demás, también en vivo un instante).
  const rest = fi.tracks.filter((t) => !ts.includes(t));
  fi.tracks = rest;
  engine.setFrozen([], null);
  try {
    const parts = await import("./player/freezeParts");
    for (const t of ts) { const p = await parts.getPart(fi.song, t); if (!p) throw new Error("sin parte"); parts.addPart(fi.mix, p, -1); fi.parts.delete(t); void parts.delPart(fi.song, t); }
    if (frozenInfo !== fi) return;
    if (!rest.length) { unfreeze(); return; }
    fi.buf = toAudioBuffer(fi.mix, fi.sr);
    if (engine.speed === 1) engine.setFrozen(rest, fi.buf);
    toast(`«${ed.score.tracks[ts[0]]?.name}» vuelve a sonar en vivo; ${rest.length === 1 ? "la otra sigue congelada" : `las otras ${rest.length} siguen congeladas`}.`);
  } catch { unfreeze("editaste una pista congelada"); }
  refresh();
}
// Un cambio que toca una pista congelada la descongela (solo a ella); uno que cambia toda la canción, a todas.
const GLOBAL_OPS = new Set(["barIns", "barDel", "tempo", "load", "trackDel", "trackMove", "trackDup", "trackPaste"]);
ed.onOps = (ops) => {
  if (!frozenInfo) return;
  const fr = new Set(frozenInfo.tracks);
  if (!ops) { unfreeze("la canción cambió (deshacer o abrir otra)"); return; }
  const global = ops.find((o) => GLOBAL_OPS.has(o.k)
    || (o.k === "barProp" && ["ts", "tempo", "repeatOpen", "repeatClose", "alternate"].includes(o.prop))
    || (o.k === "songProp" && o.prop === "tempo"));
  if (global) { unfreeze(global.k === "load" ? "la canción cambió" : "cambiaste el tiempo o los compases de la canción"); return; }
  const touched = [...new Set(ops.filter((o) => "t" in o && typeof o.t === "number" && fr.has(o.t) && !((o.k === "trackMeta" && !("mudas" in o.meta)) || (o.k === "trackProp" && (o.prop === "name" || o.prop === "color")))).map((o) => (o as { t: number }).t))];
  if (touched.length) void unfreezeSome(touched);
};
/** Voz 1–4 del pentagrama donde está el cursor (en el piano, la mano izquierda usa las voces 5–8). */
function selectVoice(k: number) {
  const before = ed.cursor.v, base = staffOfVoice(before) * VOICES_PER_STAFF, v = base + k;
  const bar = barOf(ed.track, ed.cursor.b, v);
  if (bar && bar.voices.length <= k) {
    if (base === 0) ed.commit([{ k: "voices", t: ed.cursor.t, n: k + 1 }], { history: false });
    else ed.commit([{ k: "setVoice", t: ed.cursor.t, b: ed.cursor.b, v, beats: [] }], { history: false });
  }
  ed.setCursor({ v, i: 0 });
  // Las demás voces se ven en gris: hay que volver a dibujar con la voz nueva resaltada.
  if (before !== v) ed.rerender();
  const used = ed.usedVoices();
  const v0 = k;
  toast(used.has(v0) ? `Voz ${k + 1}: editas esta hoja; las demás se ven en gris y ${mutedVoices(ed.score, ed.cursor.t).some((m) => m !== v) ? "suenan las que no están calladas" : "suenan igual"}.${mutedVoices(ed.score, ed.cursor.t).includes(v) ? " Esta voz está callada: enciéndela en el menú de la pista (⋯)." : ""}` : `Voz ${k + 1} vacía: escribe aquí otra parte que suena al mismo tiempo (ej. el bombo aparte de los platillos).`);
}
/** Mano derecha (0) o izquierda (1) en una pista de piano. */
function selectHand(s: number) {
  if (!ed.grand) return;
  const v = s * VOICES_PER_STAFF;
  if (ed.cursor.v === v) return;
  ed.setCursor({ v, i: Math.min(ed.cursor.i, (voiceAt(ed.track, ed.cursor.b, v)?.beats.length ?? 1) - 1) });
  // El teclado en pantalla se va a la zona de cada mano (izquierda: octava 2–3; derecha: 4).
  if (s === 1 && ed.octave >= 4) ed.octave = 2; else if (s === 0 && ed.octave <= 3) ed.octave = 4;
  ed.rerender();
  refresh();
}
function jumpBar(d: number) {
  const n = ed.track.staves[0].bars.length;
  ed.setCursor({ b: Math.max(0, Math.min(n - 1, ed.cursor.b + d)), i: 0 });
  scrollToCursor();
}

// ---------- paletas ----------
const palettes = buildPalettes(ed, { toast, close: () => togglePalette(null), openTempo: () => { togglePalette(null); sheets.tempo(); } });
let openPal: string | null = null;
const palOrder = () => palDefs.map(([k]) => k);
/** Pasa a otra paleta sin cerrar: entra del lado de donde viene. */
function turnPalette(k: string) { const l = palOrder(), d = Math.sign(l.indexOf(k) - l.indexOf(openPal ?? k)); togglePalette(k, d); }
// Deslizar a los lados pasa de una paleta a la siguiente. No empieza sobre lo que ya se arrastra (barras, campos).
{
  let d: { x: number; y: number; id: number } | null = null, ate = 0;
  paletteHost.addEventListener("pointerdown", (e) => { d = e.pointerType !== "mouse" && !(e.target as HTMLElement).closest("input,select,canvas,.pal-tabs") ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; });
  paletteHost.addEventListener("pointermove", (e) => {
    if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) { d = null; return; } if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6 || !openPal) return;
    d = null; const l = palOrder(), i = l.indexOf(openPal) + (dx < 0 ? 1 : -1); if (i < 0 || i >= l.length) return; ate = Date.now(); navigator.vibrate?.(8); turnPalette(l[i]);
  });
  for (const k of ["pointerup", "pointercancel"]) paletteHost.addEventListener(k, () => { d = null; });
  paletteHost.addEventListener("click", (e) => { if (Date.now() - ate < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
}
function togglePalette(id: string | null, from = 0) {
  openPal = openPal === id ? null : id;
  paletteHost.replaceChildren();
  for (const [k, b] of Object.entries(palBtns)) b.setAttribute("aria-pressed", String(k === openPal));
  if (openPal) {
    const p = palettes[openPal](); paletteHost.append(p);
    p.querySelector(".close")!.after(h("div", { class: "pal-tabs", role: "tablist", "aria-label": "Paletas" }, palDefs.map(([k, , , short]) => h("button", { role: "tab", "aria-selected": String(k === openPal), onclick: () => { if (k !== openPal) turnPalette(k); } }, short))));
    if (from) void anim(p, { transform: [`translateX(${from * 40}px)`, "none"], opacity: [0.4, 1] }, 170);
  }
  // La partitura deja espacio abajo para poder ver (y elegir) las notas que la paleta taparía.
  requestAnimationFrame(() => {
    const ph = (paletteHost.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    scoreWrap.style.paddingBottom = ph ? `${ph}px` : "";
    if (ph) scrollToCursor();
  });
}

// ---------- franja de contexto: cuerdas, teclado de piano o kit ----------
/** Firma de lo que muestra la franja: si no cambió, no se reconstruye (refresh corre en cada tecla). */
let ctxKey = "";
function renderCtx() {
  const tr = ed.track, kind = kindOf(tr), beat = ed.beat;
  if (kind !== "drums") {
    const key = `${ed.cursor.t}|${kind}|${ed.cursor.row}|${ed.octave}|${tr.staves[0].tuning.join()}|${beat?.notes.map((n) => `${n.string}:${n.fret}:${n.realValue}`).join() ?? ""}`;
    if (key === ctxKey && ctxStrip.childElementCount) return;
    ctxKey = key;
  } else ctxKey = "";
  ctxStrip.replaceChildren();
  if (kind === "tab") {
    const tun = tr.staves[0].tuning;
    tun.forEach((m, row) => {
      const s = ed.stringOfRow(row);
      const n = beat?.notes.find((x) => x.string === s);
      ctxStrip.append(h("button", { class: "sbtn", "aria-pressed": row === ed.cursor.row, "aria-label": `Cuerda ${row + 1} ${n ? `·${n.fret}, traste ${n.fret}` : pcName(m)}`, onclick: () => { ed.setCursor({ row }); } },
        String(row + 1), " ", h("small", null, n ? `·${n.fret}` : pcName(m))));
    });
  } else if (kind === "notation") {
    ctxStrip.append(h("button", { class: "sbtn", "aria-label": "Octava abajo", onclick: () => { ed.octave = Math.max(0, ed.octave - 1); renderCtx(); } }, "−8"));
    const base = (ed.octave + 1) * 12;
    for (let i = 0; i < 12; i++) {
      const m = base + i, black = [1, 3, 6, 8, 10].includes(i);
      const on = !!beat?.notes.some((n) => n.realValue === m);
      ctxStrip.append(h("button", { class: `pkey${black ? " black" : ""}${on ? " on" : ""}`, "aria-label": midiName(m), onclick: () => ed.togglePitch(m) }, black ? "" : midiName(m)));
    }
    ctxStrip.append(h("button", { class: "sbtn", "aria-label": "Octava arriba", onclick: () => { ed.octave = Math.min(8, ed.octave + 1); renderCtx(); } }, "+8"));
  } else drumPad(tr, beat);
  ctxStrip.classList.toggle("drumpad", kind === "drums");
}

// ---------- batería ----------
// Las pistas importadas de Guitar Pro traen ~95 articulaciones (muchas repetidas: varias cajas,
// cuatro hi-hats…). Se agrupan por sonido: una tecla por pieza, con las que usa la canción primero.
const DRUM_GROUPS: [string, number[]][] = [
  ["Bombo", [36, 35]], ["Caja", [38, 40, 37, 39]], ["Hi-hat", [42, 46, 44]],
  ["Toms", [50, 48, 47, 45, 43, 41]], ["Platillos", [49, 57, 51, 59, 53, 55, 52]],
];
const EXTRA_NAMES: Record<number, string> = { 40: "Caja eléctrica", 41: "Tom de piso grave", 59: "Ride 2", 31: "Baquetas", 33: "Metrónomo", 34: "Campana metrónomo", 58: "Vibraslap", 67: "Agogó agudo", 68: "Agogó grave", 69: "Cabasa", 71: "Silbato corto", 72: "Silbato largo", 76: "Bloque agudo", 77: "Bloque grave", 78: "Cuíca apagada", 79: "Cuíca abierta", 80: "Triángulo apagado", 81: "Triángulo", 82: "Shaker", 83: "Cascabeles", 84: "Campanitas", 85: "Castañuelas", 86: "Surdo apagado", 87: "Surdo" };
let drumMore = false;
function drumPad(tr: at.model.Track, beat: at.model.Beat | null) {
  const mine = OWN_PIECES[drumKit(ed.score, tr.index) ?? 0], names = new Map([...DRUM_PIECES, ...LATIN_PIECES, ...WORLD_PIECES, ...(mine ?? [])].map((p) => [p.id, p.name]));
  // Cuántas veces usa la canción cada articulación (para elegir la representativa de cada pieza).
  const used = new Map<number, number>();
  for (const bar of tr.staves[0].bars) for (const v of bar.voices) for (const b of v.beats) for (const n of b.notes) used.set(n.percussionArticulation, (used.get(n.percussionArticulation) ?? 0) + 1);
  const byMidi = new Map<number, number>(); // nota MIDI → índice de articulación
  tr.percussionArticulations.forEach((a, idx) => {
    const cur = byMidi.get(a.outputMidiNumber);
    if (cur === undefined || (used.get(idx) ?? 0) > (used.get(cur) ?? 0)) byMidi.set(a.outputMidiNumber, idx);
  });
  const label = (m: number) => names.get(m) ?? EXTRA_NAMES[m] ?? tr.percussionArticulations[byMidi.get(m)!]?.elementType ?? `Nota ${m}`;
  const key = (m: number) => {
    const midiOn = !!beat?.notes.some((n) => tr.percussionArticulations[n.percussionArticulation]?.outputMidiNumber === m);
    return h("button", { class: "sbtn dkey", "aria-pressed": midiOn, title: label(m), onclick: () => ed.togglePerc(m) }, label(m));
  };
  const placed = new Set<number>();
  // Cualquier kit acepta todas las piezas (si la pista no la tenía, se agrega al usarla): a la vista las
  // básicas del kit de la pista y las que ya usa la canción; todas con «Más piezas».
  const latinIds = LATIN_PIECES.map((p) => p.id);
  // Cajón, djembé y tambora: solo sus golpes (y lo que ya use la canción).
  if (mine) { mine.forEach((p) => placed.add(p.id)); const other = [...used.keys()].map((i) => tr.percussionArticulations[i]?.outputMidiNumber).filter((m): m is number => m !== undefined && !placed.has(m)); ctxStrip.append(h("div", { class: "dgroup" }, h("span", null, PRESETS.find((p) => p.kind === "drums" && p.program === drumKit(ed.score, tr.index))?.name ?? "Golpes"), ...mine.map((p) => key(p.id)), ...[...new Set(other)].map(key))); return; }
  const isLatin = latinIds.filter((m) => byMidi.has(m)).length > byMidi.size / 2;
  const basic = [36, 38, 37, 42, 46, 44, 50, 48, 45, 43, 49, 57, 51];
  const groups: [string, number[]][] = isLatin ? [["Percusión latina", latinIds], ...DRUM_GROUPS] : [...DRUM_GROUPS, ["Percusión latina", latinIds]];
  groups.push(["Percusión del mundo", WORLD_PIECES.map((p) => p.id)]);
  for (const [group, list] of groups) {
    const keys = list.filter((m) => !placed.has(m) && (byMidi.has(m) || drumMore || (isLatin ? group === "Percusión latina" : basic.includes(m))));
    if (!keys.length) continue;
    keys.forEach((m) => placed.add(m));
    ctxStrip.append(h("div", { class: "dgroup" }, h("span", null, group), ...keys.map(key)));
  }
  const allPieces = new Set([...DRUM_GROUPS.flatMap(([, l]) => l), ...LATIN_PIECES.map((p) => p.id), ...WORLD_PIECES.map((p) => p.id)]);
  const hidden = [...allPieces].filter((m) => !placed.has(m)).length;
  const rest = [...byMidi.keys()].filter((m) => !placed.has(m)).sort((a, b) => (used.get(byMidi.get(b)!) ?? 0) - (used.get(byMidi.get(a)!) ?? 0) || a - b);
  const restUsed = rest.filter((m) => used.has(byMidi.get(m)!));
  const shown = drumMore ? rest : restUsed;
  if (shown.length) ctxStrip.append(h("div", { class: "dgroup" }, h("span", null, "Percusión"), ...shown.map(key)));
  const more = drumMore ? 0 : hidden + rest.length - restUsed.length;
  if (drumMore || more > 0) ctxStrip.append(h("button", { class: "sbtn dmore", onclick: () => { drumMore = !drumMore; renderCtx(); } }, drumMore ? "Menos piezas" : `Más piezas (${more})`));
}

// ---------- cursor sobre la partitura ----------
function surfaceOffset() {
  const surf = scoreEl.querySelector(".at-surface") as HTMLElement | null;
  if (!surf) return null;
  const sr = surf.getBoundingClientRect(), wr = scoreWrap.getBoundingClientRect();
  return { x: sr.left - wr.left + scoreWrap.scrollLeft, y: sr.top - wr.top + scoreWrap.scrollTop, surf };
}
/** alphaTab elige el tiempo por la posición horizontal y siempre del primer pentagrama de la pista. En el
 *  piano (dos pentagramas) se mira la altura del toque: si cae en el de abajo, se toma su tiempo más cercano. */
function staffAtY(bl: NonNullable<typeof engine.bounds>, beat: at.model.Beat, x: number, y: number): at.model.Beat {
  const tr = beat.voice.bar.staff.track;
  if (tr.staves.length < 2) return beat;
  const b = beat.voice.bar.index;
  let best: { beat: at.model.Beat; dy: number; dx: number } | null = null;
  for (const st of tr.staves) for (const voice of st.bars[b]?.voices ?? []) for (const cand of voice.beats) {
    const f = bl.findBeats(cand)?.[0];
    if (!f) continue;
    const r = f.barBounds.realBounds, v = f.visualBounds;
    const dy = y < r.y ? r.y - y : y > r.y + r.h ? y - r.y - r.h : 0;
    const dx = Math.abs(v.x + v.w / 2 - x);
    if (!best || dy < best.dy || (dy === best.dy && dx < best.dx)) best = { beat: cand, dy, dx };
  }
  return best?.beat ?? beat;
}
function beatBox(t: number, b: number, v: number, i: number, row: number) {
  const bl = engine.bounds, sc = ed.score;
  const beat = voiceAt(sc.tracks[t], b, v)?.beats[i];
  if (!bl || !beat) return null;
  let list = bl.findBeats(beat);
  if (!list?.length) {
    // Voz vacía: alphaTab no la dibuja; el cursor se pone al inicio del compás (ahí se escribe).
    const other = barOf(sc.tracks[t], b, v)!.voices.find((x) => x !== beat.voice && x.beats.length && bl.findBeats(x.beats[0])?.length);
    const ob = other ? bl.findBeats(other.beats[0]) : null;
    if (!ob?.length) return null;
    const bar = ob[0].barBounds.realBounds;
    return { x: bar.x + 6, y: bar.y - 8, w: 30, h: bar.h + 16, col: true };
  }
  const st = sc.tracks[t].staves[0], isTab = kindOf(sc.tracks[t]) === "tab" && st.showTablature;
  const bb = isTab ? list[list.length - 1] : list[0];
  const bar = bb.barBounds.realBounds, vb = bb.visualBounds;
  const w = Math.max(16, Math.min(34, vb.w + 6)), x = vb.x + vb.w / 2 - w / 2;
  if (isTab) {
    const n = st.tuning.length, sp = bar.h / Math.max(1, n - 1);
    return { x, y: bar.y + row * sp - sp / 2 - 1, w, h: sp + 2, col: false };
  }
  return { x, y: bar.y - 8, w, h: bar.h + 16, col: true };
}
// Resaltado de la selección: un rectángulo por compás, del primer al último tiempo elegido.
const selLayer = h("div", { class: "sel-layer", "aria-hidden": "true" });
scoreWrap.append(selLayer);
function drawSelection(off: ReturnType<typeof surfaceOffset>) {
  const sel = ed.sel, bl = engine.bounds;
  const boxes: HTMLElement[] = [];
  const shown = sel ? (sel.all ? ed.renderTracks() : ed.renderTracks().filter((t) => t === sel.t)) : [];
  for (const st of shown) if (sel && off && bl) {
    const voiceBeats = (b: number) => voiceAt(ed.score.tracks[st], b, sel.all ? 0 : sel.v)?.beats ?? [];
    const s = sel.a.b < sel.z.b || (sel.a.b === sel.z.b && sel.a.i <= sel.z.i) ? sel.a : sel.z;
    const e = s === sel.a ? sel.z : sel.a;
    for (let b = s.b; b <= e.b; b++) {
      const beats = voiceBeats(b);
      const first = beats[b === s.b ? s.i : 0], last = beats[b === e.b ? Math.min(e.i, beats.length - 1) : beats.length - 1];
      const f = first && bl.findBeats(first), l = last && bl.findBeats(last);
      if (!f?.length || !l?.length) continue;
      const top = Math.min(...f.map((x) => x.barBounds.realBounds.y)), bottom = Math.max(...f.map((x) => x.barBounds.realBounds.y + x.barBounds.realBounds.h));
      const x1 = Math.min(...f.map((x) => x.visualBounds.x)) - 4, x2 = Math.max(...l.map((x) => x.visualBounds.x + x.visualBounds.w)) + 4;
      boxes.push(h("div", { class: "sel-box", style: `left:${off.x + x1}px;top:${off.y + top - 6}px;width:${Math.max(12, x2 - x1)}px;height:${bottom - top + 12}px` }));
    }
  }
  selLayer.replaceChildren(...boxes);
}
// Comentarios por compás: un globito en la esquina del compás (tocarlo abre los comentarios).
const noteLayer = h("div", { class: "note-layer" });
scoreWrap.append(noteLayer);
let notesKey = "", heat: { b: number; level: number; why: string }[] | null = null;
function drawComments(off: ReturnType<typeof surfaceOffset>) {
  const bl = engine.bounds, list = ed.comments.filter((c) => !c.done);
  // Cambios de sonido o de efectos de la pista que estás editando, como etiquetas en su compás.
  const t = ed.cursor.t;
  const marks = [...instrumentChanges(ed.score, t).map((x) => ({ b: x.b, txt: `🎹 ${kindOf(ed.track) === "drums" ? "kit" : gmName(x.program)}` })),
    ...tomaBars.map((id) => ({ b: barOfId(ed.score, id), txt: "🎙 toma" })).filter((x) => x.b >= 0),
    ...(fxChanges(ed.score)[t] ?? []).map((x) => ({ b: x.b, txt: `🎛 ${x.fx ? (FX_PRESETS.find((p) => p.id === x.fx!.preset)?.name.split(" (")[0] ?? "efectos") : "sin efectos"}` }))];
  const key = `${marks.map((m) => m.b + m.txt).join()}|${list.map((c) => c.id + c.b).join()}|${off?.x},${off?.y}|${engine.api.settings.display.scale}|${bl ? (bl as unknown as { __mf?: number }).__mf ??= Math.random() : 0}`;
  if (key === notesKey) return;
  notesKey = key;
  const byBar = new Map<number, number>(); const heatEls = off && bl && heat ? heat.flatMap((x) => { const r = bl.findMasterBarByIndex(x.b)?.visualBounds; return r ? [h("i", { class: `heat heat${x.level}`, title: `Compás ${x.b + 1}: ${x.why}`, style: `left:${off.x + r.x}px;top:${off.y + r.y}px;width:${r.w}px;height:${r.h}px` })] : []; }) : [];
  for (const c of list) byBar.set(c.b, (byBar.get(c.b) ?? 0) + 1);
  const out: HTMLElement[] = [...heatEls];
  if (off && bl) for (const [b, n] of byBar) {
    const mb = bl.findMasterBarByIndex(b);
    if (!mb) continue;
    const r = mb.visualBounds;
    out.push(h("button", { class: "cm-badge", style: `left:${off.x + r.x + r.w - 26}px;top:${off.y + r.y - 4}px`, "aria-label": `${n} comentario${n > 1 ? "s" : ""} en el compás ${b + 1}`, onclick: () => sheets.commentsSheet(b) }, `💬${n > 1 ? n : ""}`));
  }
  // Varios cambios en el mismo compás van en una sola etiqueta.
  const byBarMarks = new Map<number, string[]>();
  for (const m of marks) byBarMarks.set(m.b, [...(byBarMarks.get(m.b) ?? []), m.txt]);
  if (off && bl) for (const m of [...byBarMarks].map(([b, txt]) => ({ b, txt: txt.join(" · ") }))) {
    const mb = bl.findMasterBarByIndex(m.b);
    if (!mb) continue;
    const r = mb.visualBounds;
    out.push(h("button", { class: "chg-badge", style: `left:${off.x + r.x + 2}px;top:${off.y + r.y - 18}px`, "aria-label": `Compás ${m.b + 1}: ${m.txt}`, onclick: () => { ed.gotoBar(m.b); if (/toma/.test(m.txt)) void sheets.compose("hum"); else sheets.sets("track"); } }, m.txt));
  }
  noteLayer.replaceChildren(...out);
}
/** Donde quedó lo último que escribiste: late una vez cuando la partitura ya lo dibujó. */
let wrote: { t: number; b: number; v: number; i: number; row: number } | null = null;
function drawWrote() {
  const w = wrote, off = surfaceOffset(); wrote = null; if (!w || !off || still() || engine.playing) return; const bx = beatBox(w.t, w.b, w.v, w.i, w.row); if (!bx) return;
  const r = h("i", { class: "escrita", style: `left:${off.x + bx.x + bx.w / 2 - 17}px;top:${off.y + bx.y + bx.h / 2 - 17}px` }); scoreWrap.append(r); void anim(r, { transform: ["scale(.4)", "scale(1.25)"], opacity: [0.9, 0] }, 300, "ease-out").then(() => r.remove());
}
function drawCursor() {
  const off = surfaceOffset();
  drawSelection(off);
  drawComments(off);
  drawDoubts(off); drawGhost(off); drawOverlay(off);
  const c = ed.cursor;
  const box = off && ed.peeking === null && ed.renderTracks().includes(c.t) ? beatBox(c.t, c.b, c.v, c.i, c.row) : null;
  if (!box || !off) { cursorEl.hidden = true; } else {
    // Mínimo 22 px: en el teléfono el cuadro de un tiempo corto casi no se veía.
    const w = Math.max(22, box.w), hh = Math.max(22, box.h);
    Object.assign(cursorEl.style, { left: `${off.x + box.x - (w - box.w) / 2}px`, top: `${off.y + box.y - (hh - box.h) / 2}px`, width: `${w}px`, height: `${hh}px` });
    cursorEl.classList.toggle("col", box.col);
    cursorEl.hidden = false;
  }
  noteBar.place(box && off ? { x: off.x + box.x, y: off.y + box.y, w: box.w, h: box.h } : null, { x: scoreWrap.scrollLeft, y: scoreWrap.scrollTop, w: scoreWrap.clientWidth, h: scoreWrap.clientHeight });
  for (const [, pc] of peerCursors) {
    const p = pc.c;
    const bx = off && p && ed.renderTracks().includes(p.t) ? beatBox(p.t, p.b, 0, p.i, p.row) : null;
    if (!bx || !off) { pc.el.hidden = true; continue; }
    Object.assign(pc.el.style, { left: `${off.x + bx.x}px`, top: `${off.y + bx.y}px`, width: `${bx.w}px`, height: `${bx.h}px` });
    pc.el.hidden = false;
  }
}
function scrollToCursor() {
  requestAnimationFrame(() => {
    if (cursorEl.hidden) return;
    // Se usa a dónde va el cursor, no dónde se ve: se mueve con una transición corta y, al medirlo a medio camino, la
    // partitura se desplazaba al lugar anterior (un paso atrás) al saltar a un compás lejano.
    const wr0 = scoreWrap.getBoundingClientRect(), st = cursorEl.style, left = wr0.left - scoreWrap.scrollLeft + parseFloat(st.left), top = wr0.top - scoreWrap.scrollTop + parseFloat(st.top), r = { left, top, right: left + parseFloat(st.width), bottom: top + parseFloat(st.height) };
    // Lo que tapa la paleta abierta no cuenta como visible.
    const ph = (paletteHost.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    const wr = { top: wr0.top, left: wr0.left, right: wr0.right, bottom: wr0.bottom - ph, height: wr0.height - ph, width: wr0.width };
    const behavior: ScrollBehavior = document.body.classList.contains("still") ? "auto" : "smooth";
    if (r.top < wr.top + 10 || r.bottom > wr.bottom - 10) scoreWrap.scrollBy({ top: r.top - wr.top - wr.height / 3, behavior });
    if (r.left < wr.left || r.right > wr.right) scoreWrap.scrollBy({ left: r.left - wr.left - wr.width / 3, behavior });
  });
}

// Tocar la partitura: elige tiempo y cuerda, y abre el teclado.
// Mantener el dedo medio segundo empieza una selección; Mayús + clic la extiende.
let down: { x: number; y: number; t: number; timer: number; done: boolean; drag?: boolean } | null = null;
/** Pone el cursor ahí y abre su menú (mantener presionado, o clic derecho). */
function openHere(x: number, y: number) { if (!(ed.sel && !ed.selecting)) placeAt(x, y, "point"); noteBar.hide(); aqui.show(x, y); }
// Ya con el dedo mantenido, moverlo selecciona: la página no debe desplazarse.
scoreWrap.addEventListener("touchmove", (e) => { if (down?.done && e.cancelable) e.preventDefault(); }, { passive: false });
function placeAt(clientX: number, clientY: number, mode: "tap" | "extend" | "start" | "point") {
  const off = surfaceOffset(), bl = engine.bounds;
  if (!off || !bl) return;
  const wr = scoreWrap.getBoundingClientRect();
  const x = clientX - wr.left + scoreWrap.scrollLeft - off.x, y = clientY - wr.top + scoreWrap.scrollTop - off.y;
  let beat = bl.getBeatAtPos(x, y);
  if (!beat) { if (mode === "tap") openInput(); return; }
  beat = staffAtY(bl, beat, x, y);
  const t = beat.voice.bar.staff.track.index;
  const tr = ed.score.tracks[t];
  let row = ed.cursor.row;
  if (kindOf(tr) === "tab" && tr.staves[0].showTablature) {
    const list = bl.findBeats(beat) ?? [];
    const bb = list[list.length - 1];
    if (bb) {
      const bar = bb.barBounds.realBounds, n = tr.staves[0].tuning.length, sp = bar.h / Math.max(1, n - 1);
      if (y >= bar.y - sp && y <= bar.y + bar.h + sp) row = Math.max(0, Math.min(n - 1, Math.round((y - bar.y) / sp)));
    }
  }
  const to = { t, b: beat.voice.bar.index, v: refOf(beat).v, i: beat.index, row };
  if (mode === "start") {
    ed.clearSelection();
    ed.setCursor(to, false, false);
    ed.toggleSelecting(true);
    navigator.vibrate?.(15);
    toast(down?.drag ? "Arrastra hasta donde quieras seleccionar." : "Selección: toca otro tiempo para extenderla.");
  } else if (mode === "point") { ed.setCursor(to, false, false); if (!engine.playing) engine.seekBeat(beat); return; }
  else ed.setCursor(to, false, mode === "extend" || ed.selecting);
  if (mode === "extend" && down?.drag) return;
  // Tocar una nota elige desde dónde suena: en pausa la próxima vez, y si está sonando salta ahí.
  engine.seekBeat(beat);
  if (engine.playing) return; // sonando no se abre el teclado (se tapaba la partitura)
  openInput();
  if (mode === "tap" && PREFS.noteBar !== false && !document.body.classList.contains("mode-play")) { noteBar.tapped(); drawCursor(); }
}
scoreWrap.addEventListener("pointerdown", (e) => {
  if (down) clearTimeout(down.timer);
  if (pinch.active || !e.isPrimary) { down = null; return; }
  const d = { x: e.clientX, y: e.clientY, t: Date.now(), timer: 0, done: false };
  if (aqui.open) { down = null; return; }
  // Mantener: salen las herramientas de ese lugar. Si después el dedo se mueve, se vuelve una selección.
  if (e.pointerType !== "mouse") d.timer = window.setTimeout(() => { if (down === d) { d.done = true; navigator.vibrate?.(15); openHere(d.x, d.y); } }, 430);
  down = d;
});
scoreWrap.addEventListener("pointermove", (e) => {
  if (down?.done) {
    if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 18) { down.drag = true; aqui.close(); placeAt(down.x, down.y, "start"); }
    if (down.drag) placeAt(e.clientX, e.clientY, "extend");
    return;
  }
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { clearTimeout(down.timer); down = null; }
});
scoreWrap.addEventListener("pointercancel", () => { if (down) { clearTimeout(down.timer); down = null; } });
scoreWrap.addEventListener("pointerup", (e) => {
  const d = down;
  down = null;
  if (!d || pinch.active) { if (d) clearTimeout(d.timer); return; }
  clearTimeout(d.timer);
  if (d.done || Date.now() - d.t > 1500 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
  placeAt(e.clientX, e.clientY, e.shiftKey ? "extend" : "tap");
});
/** Tras tocar la partitura: muestra el teclado propio o abre el del teléfono, según el modo. */
function openInput() {
  if (document.body.classList.contains("mode-play")) return;
  if (inputMode === "pad") { if (!document.body.classList.contains("pad-on")) showPad(true); }
  else keys.focus();
}

/** Duración aproximada en figuras (♩ = negra). */
function gapText(ticks: number) {
  const q = ticks / 960;
  if (Math.abs(q - Math.round(q)) < 0.01) return `${Math.round(q)} ♩`;
  if (Math.abs(q * 2 - Math.round(q * 2)) < 0.01) return `${Math.round(q * 2)} ♪`;
  return `${Math.round(q * 4)} 𝅘𝅥𝅯`;
}
// ---------- refrescar indicadores ----------
function refresh() {
  ed.sys = PREFS.names === "es" ? "es" : "en";
  const sc = ed.score, tr = ed.track, beat = ed.beat;
  titleEl.textContent = sc.title || "Sin título";
  trackEl.textContent = ed.track ? `${ed.cursor.t + 1}. ${ed.track.name}` : "";
  const idx = ed.cursor.t + 1;
  const kindIcon = kindOf(tr) === "drums" ? "drum" : kindOf(tr) === "notation" ? "piano" : "guitar";
  chipName.replaceChildren(icon(kindIcon, 18), `${idx}. ${tr.name}`);
  const mb = ed.masterBar;
  const tempo = Math.round(ed.tempoHere);
  // Aviso de compás incompleto o con de más (se completa desde el teclado: «Completar»).
  const gap = ed.barGap;
  chipMeta.replaceChildren(
    h("span", null, `${ed.cursor.b + 1}/${sc.masterBars.length}`),
    h("span", { class: engine.soundReady ? "ok" : "" }, `● ${mb.timeSignatureNumerator}:${mb.timeSignatureDenominator}`),
    h("span", null, timeText),
    ...(engine.loopRange ? [h("span", { class: "rng" }, `${engine.loop ? "⟲" : "▶"} ${engine.loopRange.s + 1}${engine.loopRange.e > engine.loopRange.s ? `–${engine.loopRange.e + 1}` : ""}`)] : []),
    ...(Math.abs(gap) > 1 && ed.beat && !(ed.voice?.beats.length === 1 && ed.beat.isEmpty) ? [h("span", { class: "gap", title: gap > 0 ? "Al compás le falta tiempo" : "Al compás le sobra tiempo" }, gap > 0 ? `falta ${gapText(gap)}` : `sobra ${gapText(-gap)}`)] : []),
  );
  const n = ed.noteAtCursor();
  readout.replaceChildren(
    h("b", null, DUR_GLYPH[beat?.duration ?? 4] ?? "♩"), beat?.dots ? "·" : "",
    h("span", null, DYN[ed.dynamic]),
    h("span", null, n ? (kindOf(tr) === "drums" ? "golpe" : midiName(n.realValue)) : "—"),
  );
  tempoBtn.replaceChildren("♩", h("span", { class: "eq" }, " = "), String(tempo)); tempoBtn.setAttribute("aria-label", `♩ = ${tempo}. Cambiar el tempo`);
  propBar.hidden = !ed.proposal;
  if (ed.proposal) propText.textContent = `✎ Proponiendo · ${ed.proposalSize} cambio${ed.proposalSize === 1 ? "" : "s"} (no se guardan hasta enviar)`;
  {
    const n = ed.comments.filter((c) => !c.done).length;
    const t = n ? `💬 ${n}` : "💬";
    if (btnComments.textContent !== t) btnComments.textContent = t;
  }
  {
    const sec = ed.sections.find((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e);
    const label = sec && (sec.marker || sec.name !== "Inicio") ? `§ ${sec.name}` : "§ Secciones";
    if (btnSection.textContent !== label) { btnSection.replaceChildren(h("span", { "aria-hidden": "true" }, "§"), h("span", { class: "secname" }, " " + label.slice(2))); btnSection.setAttribute("aria-label", `${label.slice(2)}: secciones de la canción`); }
  }
  zoomVal.textContent = `${Math.round(engine.api.settings.display.scale * 100)}%`;
  speedVal.textContent = `${Math.round(engine.speed * 100)}%`;
  btnUndo.disabled = !ed.canUndo;
  btnRedo.disabled = !ed.canRedo;
  btnView.setAttribute("aria-pressed", String(ed.viewAll));
  btnCount.setAttribute("aria-pressed", String(engine.countIn > 0));
  btnLoop.setAttribute("aria-pressed", String(engine.loop)); btnLoop2.setAttribute("aria-pressed", String(engine.loop));
  {
    const r = engine.loopRange;
    btnLoop.setAttribute("aria-label", engine.loop ? (r ? `Repetir encendido: compás ${r.s + 1}${r.e > r.s ? `–${r.e + 1}` : ""}` : "Repetir encendido: toda la canción") : (ed.sel ? "Repetir la selección" : "Repetir (bucle)"));
  }
  btnMetro.setAttribute("aria-pressed", String(engine.metronome > 0));
  {
    const used = ed.usedVoices();
    const off = mutedVoices(ed.score, ed.cursor.t), base = staffOfVoice(ed.cursor.v) * VOICES_PER_STAFF;
    for (const b of Array.from(voiceSeg.children)) {
      const v = Number((b as HTMLElement).dataset.v), mute = off.includes(base + v);
      b.classList.toggle("muda", mute);
      b.setAttribute("aria-pressed", String(v === voiceInStaff(ed.cursor.v)));
      b.classList.toggle("used", used.has(v));
      b.setAttribute("aria-label", `Voz ${v + 1}${used.has(v) ? " (con notas)" : " (vacía)"}${mute ? ", callada" : ""}`);
    }
  }
  handSeg.hidden = !ed.grand;
  for (const b of Array.from(handSeg.children)) b.setAttribute("aria-pressed", String(Number((b as HTMLElement).dataset.s) === staffOfVoice(ed.cursor.v)));
  btnTracks.classList.toggle("live", !!live && live.others.length > 0);
  if (document.body.classList.contains("dock-on")) dock.update();
  renderCtx();
  // La barra de selección vive en el teclado propio: se muestra sola mientras haya selección.
  if ((ed.sel || ed.selecting) && !document.body.classList.contains("pad-on")) { showPad(true); padAuto = true; }
  else if (!ed.sel && !ed.selecting && padAuto) { padAuto = false; if (inputMode === "kbd") showPad(false); }
  pad.update();
  drawCursor();
  if (openPal) { const id = openPal; openPal = null; togglePalette(id); }
}
let timeText = "00:00 / 00:00";
let padAuto = false;
scoreWrap.addEventListener("contextmenu", (e) => { e.preventDefault(); if (!aqui.open && (e as PointerEvent).pointerType !== "touch" && !down?.done) { if (down) clearTimeout(down.timer); down = null; openHere(e.clientX, e.clientY); } });
const fmt = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
let lastPosPaint = 0;
engine.on("position", (cur, end) => {
  timeText = `${fmt(cur)} / ${fmt(end)}`;
  const now = performance.now();
  if (now - lastPosPaint > 250) { lastPosPaint = now; const spans = chipMeta.querySelectorAll("span"); if (spans[2]) spans[2].textContent = timeText; }
});
// Tocar sin mirar: vibración en cada tiempo y anuncio del compás y la sección (Preferencias → Accesibilidad).
const liveBar = h("div", { class: "sr-only", "aria-live": "polite", role: "status" });
document.body.append(liveBar);
const pulse = pulseFollower(
  (p) => { if (PREFS.vibrate && "vibrate" in navigator) navigator.vibrate(p.accent ? 45 : 18); },
  (p) => { if (PREFS.announce) liveBar.textContent = `Compás ${p.bar + 1}${p.section ? `, ${p.section}` : ""}`; });
engine.on("position", (_c, _e, tick) => { if (engine.playing && (PREFS.vibrate || PREFS.announce)) pulse.at(ed.score, tick as number); });
engine.on("state", (playing) => { if (!playing) pulse.reset(); });
// Al escribir con lector de pantalla: dónde quedó el cursor, qué hay ahí y cómo se llama el acorde.
let sayT = 0, saidAt = "";
ed.onChange(() => {
  if (!PREFS.announce || engine.playing) return; clearTimeout(sayT);
  sayT = window.setTimeout(() => { const t = dondeVoy(ed); if (t !== saidAt) { saidAt = t; liveBar.textContent = t; } }, 220);
});
engine.on("state", (playing) => { document.body.classList.toggle("playing", playing); });
engine.on("state", (playing) => { playBtn.replaceChildren(icon(playing ? "pause" : "play", 26)); playBtn.setAttribute("aria-label", playing ? "Pausar" : "Reproducir"); });
engine.on("rendered", () => {
  loadingEl.remove(); drawCursor(); drawWrote();
  // Al cambiar de pista el cursor de reproducción se quedaba donde estaba en el dibujo anterior.
  // Al pellizcar no: mover el cursor de reproducción hace que alphaTab desplace la vista hacia él.
  if (!engine.playing && ed.beat && !document.body.classList.contains("pinching")) engine.seekBeat(ed.beat);
});
engine.on("ready", () => { refresh(); setSync(); if (pendingPlay) { pendingPlay = false; engine.playPause(); } });
engine.on("loadProgress", (p) => { soundPct = p; if (p < 100) syncEl.textContent = `Sonidos ${p} %`; else syncEl.textContent = "Preparando sonidos…"; });
// Modo ahorro: el cursor de edición no persigue cada tiempo; se pone donde quedó al pausar.
let savedBeat: import("@coderline/alphatab").model.Beat | null = null;
engine.on("state", (playing) => {
  if (playing || !engine.saver || !savedBeat || savedBeat.voice.bar.staff.track.index !== ed.cursor.t) return;
  ed.setCursor({ b: savedBeat.voice.bar.index, v: refOf(savedBeat).v, i: savedBeat.index }, true);
  drawCursor();
});
engine.on("beat", (b) => {
  if (engine.playing && !engine.saver) { mapa.beat(); if (b.index === 0) void pop(playBtn, 1.08); }
  if (engine.saver) { savedBeat = b; return; }
  if (!engine.playing) return;
  const bar = b.voice.bar;
  if (b.voice.bar.staff.track.index === ed.cursor.t) {
    ed.setCursor({ b: bar.index, v: refOf(b).v, i: b.index }, true);
    drawCursor();
  }
});
ed.onChange(() => { refresh(); scrollToCursor(); sendCursorSoon(); if (!engine.playing) { const b = ed.beat; if (b) engine.seekBeat(b); } sheets.cursorMoved(); });
// ---------- escritorio tipo Guitar Pro: paleta lateral plegable y pistas acopladas abajo ----------
const desk = matchMedia("(min-width: 1024px) and (min-height: 560px)");
const dock = buildTrackDock({
  ed, engine, ops: (o) => ed.commit(o), mixer: () => sheets.tracks(), trackMenu: (i) => sheets.trackMenu(i), learn: (i) => void toggleLearn(i),
  close: () => setDock(false), frozen: () => frozenInfo?.tracks ?? [],
});
app.append(dock.el);
function setDock(on: boolean) {
  document.body.classList.toggle("dock-on", on);
  btnTracks.setAttribute("aria-pressed", String(on));
  PREFS.dock = on; savePrefs();
  if (on) dock.update(true);
  requestAnimationFrame(() => { drawCursor(); scrollToCursor(); });
}
// Paleta de la computadora: completa (con rótulos), riel de iconos (64 px, nombre y atajo al pasar
// el ratón o con el foco) u oculta. El botón «Paleta» las recorre en ese orden.
type SideMode = "full" | "rail" | "off";
function setSide(m: SideMode) {
  document.body.classList.toggle("side-off", m === "off");
  document.body.classList.toggle("side-rail", m === "rail");
  btnSide.setAttribute("aria-pressed", String(m !== "off"));
  const next = m === "full" ? "Paleta: solo iconos" : m === "rail" ? "Ocultar la paleta" : "Mostrar la paleta completa";
  btnSide.title = next; btnSide.setAttribute("aria-label", next);
  PREFS.side = m; savePrefs();
  requestAnimationFrame(() => drawCursor());
}
const sideMode = (): SideMode => document.body.classList.contains("side-off") ? "off" : document.body.classList.contains("side-rail") ? "rail" : "full";
if (PREFS.mode === "play") setMode(true); else mMode.setAttribute("aria-pressed", "false");
btnSide.onclick = () => setSide(({ full: "rail", rail: "off", off: "full" } as const)[sideMode()]);
setSide(PREFS.side === false || PREFS.side === "off" ? "off" : PREFS.side === "full" || PREFS.side === true ? "full" : "rail");
// Nombre y atajo de cada herramienta (se arma al pasar, así refleja los atajos que el músico cambió).
const TIP_KEYS: Record<string, string> = {
  "Deshacer": "Ctrl + Z", "Rehacer": "Ctrl + Y",
  "Secciones de la canción": "app.sections", "Comentarios por compás": "app.comments", "Buscar una función": "app.commands", "Repetir (bucle)": "app.loop",
  "Acercar": "Ctrl + +", "Alejar": "Ctrl + −", "Ir al inicio": "Inicio", "Duración y dinámica": "dur.n",
};
function tipFor(b: HTMLElement) {
  const name = b.getAttribute("aria-label") || b.title || b.textContent?.trim() || "";
  if (!name) return;
  const k = TIP_KEYS[name] ?? (name.endsWith("secciones de la canción") ? "app.sections" : undefined);
  const kl = !k ? "" : /^(app|dur|fx|ed)\./.test(k) ? keyLabel(keymap.key(k)) : k;
  b.dataset.tip = name; if (kl) b.dataset.kbd = kl; else delete b.dataset.kbd;
  if (b.title) { b.dataset.title = b.title; b.removeAttribute("title"); }
}
const tipEl = h("div", { class: "tip", "aria-hidden": "true", hidden: true });
document.body.append(tipEl);
for (const ev of ["pointerover", "focusin"]) document.addEventListener(ev, (e) => {
  const b = (e.target as HTMLElement).closest?.(".tools .r1 button, .tools .r2 button, .tools .r3 button") as HTMLElement | null;
  if (b) tipFor(b);
  // El rótulo va aparte de la paleta (que se desplaza y lo cortaría).
  const show = !!b && desk.matches && !!b.dataset.tip && (ev === "pointerover" ? (e as PointerEvent).pointerType === "mouse" : b.matches(":focus-visible"));
  tipEl.hidden = !show;
  if (!show) return;
  tipEl.textContent = b!.dataset.tip! + (b!.dataset.kbd ? `   ${b!.dataset.kbd}` : "");
  const r = b!.getBoundingClientRect();
  tipEl.style.left = `${r.right + 10}px`; tipEl.style.top = `${r.top + r.height / 2}px`;
});
addEventListener("pointerdown", () => { tipEl.hidden = true; });
document.addEventListener("focusout", () => { tipEl.hidden = true; });
if (PREFS.dock !== false) setDock(true);
btnTracks.onclick = () => (desk.matches ? setDock(!document.body.classList.contains("dock-on")) : sheets.tracks());
btnSets.onclick = () => sheets.sets();
btnLogo.onclick = () => sheets.menu();
window.addEventListener("resize", () => drawCursor());

// ---------- guardar y dúo en vivo ----------
let saveLocalT = 0, saveCloudT = 0;
/** Versión en la nube de la canción abierta (para no pisar lo que otro guardó) y qué permiso da el enlace. */
let cloudVer: number | null = null, cloudAccess: "owner" | "edit" | "view" | undefined, liveKey: string | undefined;
let conflictOpen = false, conflictAt = 0;
/** La canción como está en la nube según lo último que sabemos (base para juntar por compases). */
let cloudBase: string | null = null;
/** Lo que recuerda el dúo para juntar cuando vuelve la señal (collab/duo.ts). */
let duo: Duo | null = null, quietT = 0, lastDuoAt = 0;
/** Un rato después del último cambio de cualquiera se compara una huella con los demás. */
const duoQuiet = () => { lastDuoAt = Date.now(); clearTimeout(quietT); quietT = window.setTimeout(() => idle(() => duo?.check()), 6000); };
/** Guarda en la nube comparando versiones; si alguien guardó antes, pregunta qué hacer en vez de pisarlo. */
async function cloudSave(id: string, explicit = false) {
  if (cloudAccess === "view") return;
  if (conflictOpen) {
    // Se cerró el aviso sin elegir: al guardar a mano vuelve a aparecer; el guardado automático espera.
    if (explicit) showConflict(id);
    throw new Error("Hay una versión más nueva en la nube: elige qué hacer.");
  }
  try {
    const json = savedJson();
    const v = await cloud.save(id, ed.score.title, json, cloudVer);
    if (songId === id) { cloudVer = v; cloudBase = json; duo?.saved(json); live?.sendSaved(v); }
  } catch (e) {
    if (e instanceof ConflictError && songId === id) {
      // Antes de preguntar: si los cambios de los dos lados están en compases distintos, se juntan solos.
      if (await autoMerge(id)) return;
      onConflict(id, e.current); throw new Error("Hay una versión más nueva en la nube.");
    }
    throw e;
  }
}
let conflictMerge: { theirs: string; version: number; conflicts: number } | null = null;
/** Junta por compases lo tuyo con lo que guardaron en la nube. true si quedó guardado sin preguntar. */
async function autoMerge(id: string): Promise<boolean> {
  conflictMerge = null;
  if (!cloudBase || ed.proposal) return false;
  try {
    const row = await cloud.get(id);
    if (!row || songId !== id) return false;
    const { merge3 } = await import("./score/merge");
    const r = merge3(cloudBase, savedJson(), row.data);
    if (!r.ok) { if (r.conflicts.length) conflictMerge = { theirs: row.data, version: row.version, conflicts: r.conflicts.length }; return false; }
    await applyMerged(id, r.json!, row.data, row.version);
    toast("Alguien guardó en la nube mientras editabas: junté sus cambios con los tuyos (cambiaron compases distintos).");
    return true;
  } catch { return false; }
}
async function applyMerged(id: string, json: string, theirs: string, version: number) {
  await addVersion(id, ed.score.title || "Sin título", savedJson(), "Mi versión antes de juntar", false).catch(() => {});
  ed.replaceScore(fromJson(json), true);
  cloudBase = theirs; cloudVer = version;
  const v = await cloud.save(id, ed.score.title, json, version);
  cloudVer = v; cloudBase = json; live?.sendSaved(v);
  await saveLocalDoc(id, json).catch(() => {});
  clearPending(id); savedAt = Date.now(); setSync();
}
function onConflict(id: string, current: number) {
  if (conflictOpen) return;
  conflictOpen = true; conflictAt = current;
  clearTimeout(saveCloudT); saveCloudT = 0;
  showConflict(id);
}
function showConflict(id: string) {
  const current = conflictAt;
  const title = ed.score.title || "Sin título";
  const m = conflictMerge;
  const join = (prefer: "mine" | "theirs") => async () => {
    const { merge3 } = await import("./score/merge");
    const r = merge3(cloudBase!, savedJson(), m!.theirs, prefer);
    if (!r.ok) throw new Error(`No pude juntarlas: ${r.reason}.`);
    conflictOpen = false;
    await applyMerged(id, r.json!, m!.theirs, m!.version);
    toast(prefer === "mine" ? `Juntadas. En los ${r.conflicts.length} compases que chocaban quedó lo tuyo; lo demás de la nube también entró.` : `Juntadas. En los ${r.conflicts.length} compases que chocaban quedó lo de la nube; lo tuyo de otros compases se conservó.`);
  };
  sheets.conflict({
    merge: m && cloudBase ? { conflicts: m.conflicts, keepMine: join("mine"), keepTheirs: join("theirs") } : undefined,
    // Abrir lo de la nube; lo tuyo queda como versión con nombre en este dispositivo.
    keepCloud: async () => {
      await addVersion(id, title, savedJson(), "Mi versión antes del conflicto", false).catch(() => {});
      const row = await cloud.get(id);
      conflictOpen = false;
      if (row) { ed.replaceScore(fromJson(row.data), true); cloudVer = row.version; cloudBase = row.data; await saveLocalDoc(id, row.data).catch(() => {}); clearPending(id); }
      savedAt = Date.now(); setSync();
      toast("Abrí la versión de la nube. La tuya quedó en Archivo → Versiones.");
    },
    // Guardar lo tuyo como canción nueva; la de la nube no se toca.
    copy: async () => {
      const json = savedJson();
      conflictOpen = false;
      const copy = fromJson(json);
      copy.title = `${title} (mi versión)`;
      await addSong(copy);
      toast("Guardé tu versión como canción nueva.");
    },
    // Reemplazar lo de la nube con lo tuyo (la otra queda en las versiones de la nube si las hay).
    overwrite: async () => {
      conflictOpen = false;
      cloudVer = current;
      try { await cloudSave(id); clearPending(id); savedAt = Date.now(); setSync(); toast("Guardé tu versión en la nube."); }
      catch (e) { setSync((e as Error).message, true); }
    },
  });
}
/** Dónde vive la canción abierta (cuando no hay nada pendiente). */
function placeLabel() {
  if (isCloud && !navigator.onLine) return "Sin conexión · se guarda en este dispositivo";
  return isClaudeId(songId) ? "En tu biblioteca de Claude" : ARTIFACT ? "Solo en este navegador" : isCloud ? (live?.connected ? "En la nube · en vivo" : cloud.session ? `Biblioteca de ${cloud.session.username}` : "En la nube") : coarse || Capacitor.isNativePlatform() ? "Solo en este teléfono" : "Solo en esta computadora";
}
let savedAt = 0;
function setSync(msg?: string, err = false) {
  // El estado (guardado / sin guardar) lo muestra el botón; aquí solo dónde vive la canción.
  syncEl.textContent = msg && msg !== "● Sin guardar" ? msg : placeLabel();
  syncEl.title = savedAt ? `Guardada a las ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "";
  syncEl.classList.toggle("err", err);
  const dirty = msg === "● Sin guardar" || msg === "Guardando…";
  syncEl.classList.toggle("dirty", dirty);
  // El botón Guardar refleja el estado: resaltado si hay cambios, con palomita si ya está todo.
  btnSave.classList.toggle("dirty", dirty || err);
  btnSave.classList.toggle("err", err);
  const [mark, word] = msg === "Guardando…" ? ["…", "Guardando"] : err ? ["⚠", "Guardar"] : dirty ? ["💾", "Guardar"] : ["✓", "Guardado"];
  btnSave.replaceChildren(mark, h("span", { class: "w" }, ` ${word}`));
  btnSave.setAttribute("aria-label", word);
}
/** Guarda ya en el teléfono (y toma una versión automática cada 10 minutos de edición). */
/** Lo que se guarda: en modo propuesta, la canción como estaba (lo propuesto no se guarda). */
const savedJson = () => ed.proposal?.base ?? ed.json();
let localErr = false;
const idle = (fn: () => void) => { const r = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback; if (r) r(fn, { timeout: 4000 }); else setTimeout(fn, 300); };
/** La versión de la nube de la que parten los cambios pendientes, por si se cierra la app sin señal. */
let baseKept = ""; let pendingLive = false;
async function keepBase(id: string) { const k = `${id}:${cloudVer}`; if (k === baseKept || !cloudBase || cloudVer === null) return; baseKept = k; try { await saveLocalDoc(`__base:${id}`, JSON.stringify({ ver: cloudVer, data: cloudBase })); } catch { baseKept = ""; } }
async function readBase(id: string): Promise<{ ver: number; data: string } | null> { try { const o = JSON.parse((await loadLocalDoc(`__base:${id}`)) ?? "null") as { ver?: unknown; data?: unknown } | null; return o && typeof o.ver === "number" && typeof o.data === "string" ? { ver: o.ver, data: o.data } : null; } catch { return null; } }
async function saveLocalNow() {
  clearTimeout(saveLocalT); saveLocalT = 0;
  if (!songId) return;
  const json = savedJson();
  const id = songId, title = ed.score.title || "Sin título";
  try { await saveLocalDoc(id, json); localErr = false; }
  catch {
    // Antes esto fallaba en silencio; ahora se avisa (lo más común: el dispositivo sin espacio).
    localErr = true;
    setSync("⚠ No se pudo guardar en este dispositivo", true);
    toast("No pude guardar en este dispositivo (¿sin espacio?). Exporta la canción o súbela a tu cuenta.", true);
    return;
  }
  rememberSong({ id, title, updated: Date.now(), cloud: isCloud });
  idle(() => { try { putIndex({ ...indexScore(id, ed.score), card: cardOf(ed.score) }); } catch { /* el índice es opcional */ } });
  if (isCloud) { duo?.common(json); void keepBase(id); }
  if (isCloud || isClaudeId(id)) markPending(id);
  void addVersion(id, title, json, "", true).then((made) => {
    // Las canciones de tu cuenta también guardan una versión en la nube, como mucho una por hora.
    if (!made || !isCloud || !cloud.session) return;
    const last = Number(sessionStorage.getItem(`mf:cv:${id}`) || 0);
    if (Date.now() - last < 3_600_000) return;
    void cloud.pushVersion(id, title, json, "", true).then((ok) => { if (ok) try { sessionStorage.setItem(`mf:cv:${id}`, String(Date.now())); } catch { /* nada */ } });
  }).catch(() => { /* sin IndexedDB */ });
  if (!isCloud && !isClaudeId(id)) { savedAt = Date.now(); setSync(); }
}
/** Botón Guardar (y Ctrl + S): guarda ya en el dispositivo y en la nube, sin esperar. */
async function saveNow() {
  if (!songId) return;
  if (ed.proposal) { sheets.proposalsSheet(); return; }
  setSync("Guardando…");
  await saveLocalNow();
  if (localErr) return;
  if (isCloud && !(live && !live.isHost)) { clearTimeout(saveCloudT); saveCloudT = 0; try { await cloudSave(songId, true); clearPending(songId); savedAt = Date.now(); } catch (e) { setSync((e as Error).message, true); if (!conflictOpen) toast(`Quedó guardada en este dispositivo; la nube falló: ${(e as Error).message}`, true); return; } }
  if (isClaudeId(songId) && claudeLib) { clearTimeout(saveClaudeT); saveClaudeT = 0; try { await claudeLib.save(songId.slice(7), ed.score.title, savedJson()); clearPending(songId); savedAt = Date.now(); } catch (e) { setSync((e as Error).message, true); return; } }
  savedAt = Date.now(); setSync();
  toast(`✓ Guardada · ${placeLabel()}`);
}
let lastEditAt = 0;
/** Primera visita: el service worker pide recargar una vez. Se espera a que dejes de escribir y se
 *  guarda antes, para no cortar lo último que escribiste. */
function reloadWhenIdle() {
  if (Date.now() - lastEditAt < 2000 || saveLocalT) { setTimeout(reloadWhenIdle, 800); return; }
  void (songId ? saveLocalNow() : Promise.resolve()).catch(() => {}).finally(() => location.reload());
}
// Sin conexión: se dice en la barra y, al volver, se sube lo que quedó pendiente.
window.addEventListener("offline", () => { setSync(); toast("Sin conexión: lo que escribas se guarda en este dispositivo."); });
window.addEventListener("online", () => { setSync(); if (isCloud && songId && pendingSince(songId)) scheduleCloudSave(300); });
ed.onDirty = () => {
  lastEditAt = Date.now();
  if (ed.proposal) { setSync("✎ Propuesta: se guarda al enviarla"); return; }
  setSync("● Sin guardar");
  // Se guarda cuando dejas de escribir (1,5 s) y en un momento libre: pasar la canción a JSON y
  // comprimirla es lo más caro, y a media frase trababa el teléfono. Al salir de la app se guarda ya.
  clearTimeout(saveLocalT);
  saveLocalT = window.setTimeout(() => {
    const run = () => { saveLocalT = 0; void saveLocalNow(); };
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(run, { timeout: 2000 }); else run();
  }, 1500);
  if (isCloud) scheduleCloudSave(2500);
  if (isClaudeId(songId)) scheduleClaudeSave();
};
let saveClaudeT = 0;
function scheduleClaudeSave(delay = 2000) {
  clearTimeout(saveClaudeT);
  saveClaudeT = window.setTimeout(async () => {
    saveClaudeT = 0;
    if (!claudeLib || !isClaudeId(songId)) return;
    const id = songId!;
    setSync("Guardando…");
    try { await claudeLib.save(id.slice(7), ed.score.title, savedJson()); clearPending(id); savedAt = Date.now(); setSync(); }
    catch (e) { setSync((e as Error).message, true); }
  }, delay);
}
function scheduleCloudSave(delay = 1500) {
  clearTimeout(saveCloudT);
  saveCloudT = window.setTimeout(async () => {
    saveCloudT = 0;
    if (!songId || !isCloud) return;
    if (live && !live.isHost) return; // guarda quien es anfitrión mientras los dos están conectados
    if (duo?.dirty && live?.others.length) return; // primero se junta con el dúo; al terminar se guarda
    const id = songId;
    setSync("Guardando…");
    try { await cloudSave(id); clearPending(id); savedAt = Date.now(); setSync(); }
    catch (e) { setSync((e as Error).message, true); }
  }, delay);
}
// Guardar al salir: cuando la app pasa a segundo plano (Android) o se cierra la pestaña.
const flushSaves = () => {
  if (!saveLocalT && !saveCloudT && !saveClaudeT) return;
  void saveLocalNow();
  if (saveCloudT) scheduleCloudSave(0);
  if (saveClaudeT) scheduleClaudeSave(0);
};
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSaves(); });
window.addEventListener("pagehide", flushSaves);
let cursorT = 0;
function sendCursorSoon() {
  if (!live) return;
  clearTimeout(cursorT);
  cursorT = window.setTimeout(() => live?.sendCursor({ t: ed.cursor.t, b: ed.cursor.b, i: ed.cursor.i, row: ed.cursor.row }), 120);
}
/** Pregunta por la llave del canal: si cambió (se quitó o venció un enlace) se pasa al canal nuevo; si ya no
 *  hay acceso, sale del dúo. `tell`: quien se entera primero avisa a los demás antes de cambiarse. */
let keyBusy = false, deniedAt = 0;
async function checkLiveKey(tell: boolean) {
  const id = songId;
  if (!id || !isCloud || !live || keyBusy) return;
  keyBusy = true;
  try {
    const k = await cloud.liveKey(id);
    if (id !== songId || k === undefined || k === liveKey) return;
    if (tell) await live.sendRekey();
    liveKey = k ?? undefined;
    startLive(id);
  } catch (e) {
    if (!(e instanceof ForbiddenError) || id !== songId) return; // sin red: se vuelve a preguntar luego
    live?.close(); live = null; duo = null; ed.outbox = null; liveKey = undefined; cloudAccess = "view";
    peersEl.replaceChildren(); setSync(); refresh();
    toast("Tu enlace a esta canción ya no está activo. Tus cambios se quedan en este dispositivo; pídele a su dueño uno nuevo.", true);
  } finally { keyBusy = false; }
}
setInterval(() => { if (document.visibilityState === "visible") void checkLiveKey(true); }, 5 * 60_000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void checkLiveKey(true); });
function startLive(id: string) {
  live?.close();
  // Sin llave de canal (enlace «solo ver», o base sin la migración 006) no se entra al dúo en vivo:
  // el canal sin llave lo adivina cualquiera que sepa el id de la canción.
  if (!cloud.client || !liveKey) { live = null; duo = null; ed.outbox = null; return; }
  for (const [, pc] of peerCursors) pc.el.remove();
  peerCursors.clear();
  const name = PREFS.name || "Músico";
  const color = "#f2a33a";
  live = new LiveSession(cloud, id, name, color, liveKey);
  ed.outbox = (ops) => { live?.sendOps(ops); duoQuiet(); };
  const mine = live, D = new Duo({
    me: clientId, json: savedJson, put: (j) => ed.replaceScore(fromJson(j), true), others: () => mine.others.map((p) => p.key),
    keep: (j, why) => void addVersion(id, ed.score.title || "Sin título", j, why, false).catch(() => {}), say: (m, bad) => toast(m, bad),
    joined: () => { cloudBase = cloudBase ?? D.base; void saveLocalNow(); scheduleCloudSave(400); },
    send: (ev, p) => { if (ev === "hello") mine.sendHello(p); else if (ev === "check") mine.sendCheck(p); else void mine.sendSnapshot(String(p.to), String(p.json), !!p.joined); },
  }); duo = D; D.base = cloudBase; D.dirty = pendingLive;
  live.onJoined = () => D.joined(); live.onSent = (ok) => D.out(ok); live.onCheck = (from, h) => D.checked(from, h, Date.now() - lastDuoAt > 3000);
  // Lo que llega de otro dispositivo se revisa antes de aplicarse; si algo no aplica, se recarga de la nube.
  live.onOps = (ops) => {
    if (!validOps(ops)) return;
    duoQuiet(); try { ed.applyRemote(ops); } catch { toast("Llegó un cambio del dúo que no pude aplicar; recargo la canción de la nube.", true); live?.onReloadHint(); return; }
    if (live?.isHost) scheduleCloudSave();
  };
  live.onSnapshotRequest = (from) => D.hello(from);
  live.onSnapshot = (json, from, joined) => {
    if (!validSnapshot(json)) return;
    try { D.copy(from, json, joined); duoQuiet(); } catch { /* copia dañada: se queda la de la nube */ }
  };
  live.onSaved = (v) => { if (songId === id) { cloudVer = v; cloudBase = D.dirty ? cloudBase : D.base; } };
  live.onReloadHint = () => setTimeout(async () => {
    try { const row = await cloud.get(id); if (row) { if (D.dirty) D.copy("", row.data, false); else ed.replaceScore(fromJson(row.data), true); cloudVer = row.version; cloudBase = row.data; } } catch { /* se reintenta con el siguiente cambio */ }
  }, 2200);
  // Al rechazar la entrada se pregunta por la llave vigente; una sola vez cada tanto, que también pasa sin red.
  live.onDenied = () => { if (Date.now() - deniedAt < 20_000) return; deniedAt = Date.now(); void checkLiveKey(false); };
  live.onRekey = () => { setTimeout(() => void checkLiveKey(false), Math.random() * 1500); };
  live.onCursor = (key, c) => {
    let pc = peerCursors.get(key);
    if (!pc) {
      const p = live?.peers.find((x) => x.key === key);
      const el = h("div", { class: "peer-cursor", hidden: true }, h("span", null, p?.name ?? "Dúo"));
      scoreWrap.append(el);
      pc = { el, name: p?.name ?? "Dúo" };
      peerCursors.set(key, pc);
    }
    pc.c = c;
    drawCursor();
  };
  live.onPeers = (peers) => {
    const others = peers.filter((p) => p.key !== clientId);
    peersEl.replaceChildren(...others.map((p) => h("span", { class: "peerdot" }, h("i", { style: `background:${p.color || "#f2a33a"}` }), p.name)));
    for (const [k, pc] of peerCursors) if (!others.some((p) => p.key === k)) { pc.el.remove(); peerCursors.delete(k); }
    setSync();
    refresh();
  };
}
export async function openSong(id: string) {
  sheets.leaveHome();
  flushSaves();
  let recovered = false;
  savedAt = 0;
  songId = id; doubtList = [];
  cloudVer = null; cloudBase = null; cloudAccess = undefined; liveKey = undefined; conflictOpen = false;
  isCloud = !ARTIFACT && !id.startsWith("local-") && !id.startsWith("claude-");
  let json: string | null = null;
  if (isClaudeId(id) && claudeLib) {
    try { json = await claudeLib.load(id.slice(7)); if (!json) toast("No encontré esa canción en tu biblioteca.", true); }
    catch (e) { toast((e as Error).message, true); }
  }
  if (isCloud) {
    try {
      const row = await cloud.get(id);
      if (row) { json = row.data; cloudVer = row.version; cloudBase = row.data; cloudAccess = row.access; liveKey = row.live_key; }
      else toast("No encontré esa canción en la nube.", true);
      // Recuperación: cambios que se guardaron en el teléfono pero no alcanzaron a subir.
      const pend = pendingSince(id), local = await loadLocalDoc(id);
      if (row && pend && local && local !== row.data && pend > Date.parse(row.updated_at)) {
        json = local; recovered = true;
        // Se sigue desde la versión de la nube que tenías: si alguien guardó mientras, se juntan en vez de pisarse.
        const b = await readBase(id); if (b) { cloudBase = b.data; cloudVer = b.ver; }
        toast("Recuperé cambios que no habían alcanzado a subir a la nube.");
      }
    } catch (e) {
      toast((e as Error).message, true);
      setSync("Sin conexión con la nube", true);
    }
  }
  json ??= await loadLocalDoc(id);
  if (json) ed.replaceScore(fromJson(json));
  // Sin entrada nueva en el historial: cambiar `location.hash` contaba como «Atrás» y cerraba la pantalla de encima.
  try { history.replaceState(history.state, "", `#/s/${id}`); } catch { location.hash = `#/s/${id}`; }
  rememberSong({ id, title: ed.score.title || "Sin título", updated: Date.now(), cloud: isCloud });
  PREFS.last = id; savePrefs();
  pendingLive = recovered; if (isCloud) startLive(id); else { duo = null; live?.close(); live = null; ed.outbox = null; }
  if (cloudAccess === "view") { ed.outbox = null; toast("Este enlace es solo para ver y escuchar: tus cambios se quedan en este dispositivo."); }
  void loadTomas();
  if (PREFS["ideas:fantasma" as keyof typeof PREFS]) void import("./ideas/ideasUi").then((m) => m.watchGhost(sheets)).catch(() => { /* sin red */ });
  setSync();
  if (recovered) scheduleCloudSave(500);
  refresh();
}
/** Guarda una canción nueva donde corresponde (biblioteca de la cuenta, nube o teléfono) y la abre. */
export async function addSong(score: at.model.Score, toCloud = true) {
  finishScore(score);
  const title = score.title || "Sin título";
  const json = toJson(score);
  let id = `local-${crypto.randomUUID()}`;
  try {
    if (claudeLib && (await claudeLib.ready)) id = `claude-${await claudeLib.create(title, json)}`;
    else if (!ARTIFACT && toCloud && cloud.canSave) id = await cloud.createMine(title, json);
  } catch (e) { toast(`${(e as Error).message} Quedó guardada en este dispositivo.`, true); }
  await saveLocalDoc(id, json).catch(() => toast("No pude guardar en este dispositivo.", true));
  ed.replaceScore(score);
  ed.setCursor({ t: 0, b: 0, v: 0, i: 0, row: 0 });
  await openSong(id);
  return id;
}
export async function newSong(styleId: string, title: string, bars: number, toCloud: boolean) {
  await addSong(createSong(styleId, bars, title), toCloud);
}
/** Al cerrar sesión: guarda lo pendiente, sale del dúo y deja una hoja en blanco (la canción privada
 *  no se queda a la vista del siguiente que use el dispositivo). */
export async function unloadSong() {
  try { if (saveLocalT || saveCloudT || saveClaudeT) await saveNow(); } catch { /* lo que se pueda */ }
  live?.close(); live = null; duo = null; ed.outbox = null;
  if (isCloud) { PREFS.last = null; savePrefs(); }
  songId = null; isCloud = false; savedAt = 0;
  ed.replaceScore(createSong("blank_gtr", 4, "Sin título"));
  location.hash = "";
  setSync(" ");
  refresh();
}
/** Enlace para el dúo. Con la migración 005 lleva una llave aparte que el dueño puede quitar. */
export async function shareSong(role: "edit" | "view" = "edit", days?: number | null): Promise<string | null> {
  if (!songId) return null;
  if (ARTIFACT) { toast(NO_CLOUD_MSG, true); return null; }
  if (!isCloud) {
    if (!cloud.session) { toast("Entra con tu cuenta para compartir: la canción se sube a tu biblioteca y tu dúo la abre con el enlace.", true); return null; }
    if (!cloud.canSave && !(await cloud.refreshAccess())) { toast("Para compartir, tu cuenta necesita acceso a la nube. Pídeselo al administrador.", true); return null; }
    try {
      const json = toJson(ed.score);
      const id = await cloud.createMine(ed.score.title, json);
      await saveLocalDoc(id, json).catch(() => {});
      await openSong(id);
    } catch (e) { toast((e as Error).message, true); return null; }
  }
  const id = songId!;
  const base = Capacitor.isNativePlatform() ? PUBLIC_URL : `${location.origin}${location.pathname}`;
  let token: string | null = null;
  if (cloudAccess === "owner") {
    try {
      const now = Date.now();
      const act = days !== undefined ? undefined : (await cloud.shares(id)).find((x) => !x.revoked_at && x.role === role && x.label !== PAGE_LABEL && (!x.expires_at || Date.parse(x.expires_at) > now));
      token = act?.token ?? await cloud.createShare(id, role, role === "view" ? "Solo ver" : "Dúo", days ?? null);
    } catch (e) { if (cloud.has005 !== false) { toast((e as Error).message, true); return null; } }
  } else if (cloudAccess === "edit" || cloudAccess === "view") {
    if (role === "edit" && cloudAccess === "view") { toast("Tu enlace es solo para ver: no puedes compartir uno para editar.", true); return null; }
    token = tokenFor(id);
  }
  return `${base}#/s/${id}${token ? `/${token}` : ""}`;
}
/** Página de la canción: se lee de la nube con su propio enlace. No entra a la biblioteca ni se guarda en este equipo. */
async function openPagina(id: string, token: string | null) {
  const m = await import("./compartir/pagina"), row = token ? await cloud.getWith(id, token) : null;
  if (!row) { loadingEl.hidden = true; m.closedPage(app, "apagada", () => { location.href = `${location.origin}${location.pathname}`; }); return; }
  if (row === "red") { loadingEl.hidden = true; m.closedPage(app, "red", () => location.reload()); return; }
  ed.replaceScore(fromJson(row.data)); ed.readonly = true; sheets.leaveHome(); initNav((m) => toast(m));
  m.openPage({ ed, engine, app, open: () => { location.hash = `#/s/${id}/${token}`; location.reload(); } });
}
/** Enlace de la página (se crea uno si no hay). null = apagarla. */
export async function pageLink(on: boolean): Promise<string | null> {
  if (!songId || cloudAccess !== "owner") return null; const id = songId, now = Date.now(), act = (await cloud.shares(id)).filter((x) => !x.revoked_at && x.role === "view" && x.label === PAGE_LABEL && (!x.expires_at || Date.parse(x.expires_at) > now));
  if (!on) { for (const x of act) await cloud.revokeShare(x.token); return null; } const token = act[0]?.token ?? await cloud.createShare(id, "view", PAGE_LABEL, null), base = Capacitor.isNativePlatform() ? PUBLIC_URL : `${location.origin}${location.pathname}`; return `${base}#/s/${id}/${token}?pagina`;
}
/** Enlace que abre este pasaje, a esta velocidad y con el instrumento visto desde el mismo lado. */
export async function practiceLink() {
  const o = ed.sel ? orderedSel(ed.sel) : null, sec = ed.sections.find((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e), loop = engine.loopRange, r = o ? { a: o.s.b, b: o.e.b } : loop ? { a: loop.s, b: loop.e } : sec ? { a: sec.b, b: sec.e } : { a: ed.cursor.b, b: Math.min(ed.score.masterBars.length - 1, ed.cursor.b + 3) };
  const url = await shareSong("view"); if (!url) return; const { packPract } = await import("./compartir/enlace"), l = (await import("./modules/aprende/view")).learnState();
  const link = `${url}?${packPract({ a: r.a, b: r.b, v: Math.max(0.1, Math.min(1.5, engine.speed)), t: l?.t ?? ed.cursor.t, ...(l ? { view: l.view, orbit: l.orbit } : {}) })}`, what = `Compases ${r.a + 1} a ${r.b + 1}, al ${Math.round(engine.speed * 100)} %${l ? ", con el instrumento en 3D como lo ves" : ""}.`;
  sheets.linkSheet("Enlace de práctica", link, `${what} Quien lo abra ve y escucha la canción, sin poder cambiarla. Lo quitas en Compartir.`);
}
/** Al abrir un enlace de práctica: la parte en bucle, la velocidad, la pista y el ángulo. */
async function openPractice(hash: string) {
  const { readPract } = await import("./compartir/enlace"), p = readPract(hash); if (!p || !songId) return; const n = ed.score.masterBars.length; if (p.a >= n) return; const e = Math.min(p.b, n - 1);
  if (ed.score.tracks[p.t]) ed.selectTrack(p.t); engine.speed = p.v; engine.loopBars({ s: p.a, e }); ed.gotoBar(p.a); refresh(); toast(`Pasaje para practicar: compases ${p.a + 1} a ${e + 1}, al ${Math.round(p.v * 100)} %.`);
  if (p.view) { const m = await import("./modules/aprende/view"); if (!m.isOpen()) await toggleLearn(p.t); m.learnGo(p); }
}
/** Importar crea una canción nueva en la biblioteca (ya no reemplaza la abierta). */
export async function importScore(score: at.model.Score, name = "") {
  if (!score.title) score.title = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Importada";
  await addSong(score);
}
const who = () => cloud.session?.username || PREFS.name || "Músico";
/** Notas dudosas de la última toma por micrófono (en ámbar). */
let doubtList: { t: number; v: number; b: number; i: number }[] = [];
/** Acorde fantasma (función 7): lo que propone Ideas, en gris sobre el compás; Tab o un toque lo escribe. */
let ghost: { b: number; name: string; accept: () => void } | null = null;
const ghostEl = h("button", { class: "ghost-chord", hidden: true, onclick: () => ghost?.accept() });
scoreWrap.append(ghostEl);
function drawGhost(off: ReturnType<typeof surfaceOffset>) {
  const r = ghost && off ? engine.bounds?.findMasterBarByIndex(ghost.b)?.visualBounds : null;
  if (!ghost || !off || !r) { ghostEl.hidden = true; return; }
  ghostEl.hidden = false; ghostEl.textContent = ghost.name; ghostEl.setAttribute("aria-label", `Escribir ${ghost.name} en el compás ${ghost.b + 1}`); ghostEl.dataset.tip = "Tab lo escribe";
  Object.assign(ghostEl.style, { left: `${off.x + r.x + 8}px`, top: `${off.y + r.y - 12}px` });
}
const doubtHost = h("div", { class: "doubts", "aria-hidden": "true" });
scoreWrap.append(doubtHost);
function drawDoubts(off: ReturnType<typeof surfaceOffset>) {
  if (!doubtList.length) { if (doubtHost.childElementCount) doubtHost.replaceChildren(); return; }
  if (!off) return;
  const tracks = ed.renderTracks();
  // Si el compás cambió y ese tiempo ya no tiene notas, la marca se va.
  doubtList = doubtList.filter((d) => voiceAt(ed.score.tracks[d.t], d.b, d.v)?.beats[d.i]?.notes.length);
  doubtHost.replaceChildren(...doubtList.filter((d) => tracks.includes(d.t)).flatMap((d) => {
    const n = voiceAt(ed.score.tracks[d.t], d.b, d.v)!.beats[d.i].notes[0], tr = ed.score.tracks[d.t];
    const bx = beatBox(d.t, d.b, d.v, d.i, kindOf(tr) === "tab" ? tr.staves[0].tuning.length - n.string : 0);
    return bx ? [h("i", { style: `left:${off.x + bx.x - 3}px;top:${off.y + bx.y - 3}px;width:${Math.max(18, bx.w + 6)}px;height:${bx.h + 6}px` })] : [];
  }));
}
/** Compases con una toma de audio pegada (por su identidad, así siguen al compás aunque se muevan). */
let tomaBars: number[] = [];
async function loadTomas() {
  const id = songId; tomaBars = [];
  if (!id) return;
  try { const { tomasOf } = await import("./compose/tomas"); const l = await tomasOf(id); if (id === songId) { tomaBars = [...new Set(l.map((x) => x.bar))]; notesKey = ""; drawCursor(); } } catch { /* sin almacenamiento */ }
}
/** Dibujo encima de la partitura (línea de afinación): se rehace al mover, hacer zoom o cambiar de hoja. */
let overlay: ((at: (t: number, b: number, v: number, i: number) => { x: number; y: number; w: number; h: number } | null) => Element[]) | null = null;
const overHost = h("div", { class: "overline", "aria-hidden": "true" }); scoreWrap.append(overHost);
function drawOverlay(off: ReturnType<typeof surfaceOffset>) {
  if (!overlay) { if (overHost.childElementCount) overHost.replaceChildren(); return; } if (!off) return; const seen = ed.renderTracks();
  overHost.replaceChildren(...overlay((t, b, v, i) => { if (!seen.includes(t)) return null; const beat = voiceAt(ed.score.tracks[t], b, v)?.beats[i], r = beat && engine.bounds?.findBeats(beat)?.[0]; if (!r) return null; const q = r.barBounds.realBounds; return { x: off.x + r.visualBounds.x, y: off.y + q.y, w: r.visualBounds.w, h: q.h }; }));
}
export const ctx = { setOverlay: (f: typeof overlay) => { overlay = f; drawOverlay(surfaceOffset()); }, who, gallery: () => void gallery(), tomasChanged: () => void loadTomas(), setDoubts: (l: typeof doubtList) => { doubtList = l; drawCursor(); }, doubts: () => doubtList, setGhost: (g: typeof ghost) => { ghost = g; drawCursor(); }, checkLiveKey: () => checkLiveKey(true), unloadSong, saveNow, freezeTracks, unfreeze: () => unfreeze(), get frozen() { return frozenInfo?.tracks ?? []; }, get freezing() { return freezing; }, freezeAll: () => freezeTracks(ed.score.tracks.map((t) => t.index)), __studioExport: () => import("./export/studioExport"), ed, engine, keys, cloud, claudeLib, addSong, practiceLink, openPractice, pageLink, setFx, toast, banks: BANKS, get bank() { return bank; }, setBank, hasPack, openSong, newSong, shareSong, importScore, refresh, prefs: PREFS, savePrefs, get songId() { return songId; }, get isCloud() { return isCloud; }, get live() { return live; }, get cloudAccess() { return cloudAccess; }, learn: (t?: number) => void toggleLearn(t), showMap: () => showMap(), tour: () => tourCtx(), };
/** Galería de instrumentos, sin necesidad de abrir una canción. */
async function gallery() {
  try { (await import("./modules/aprende/galeria")).openGallery({ prefs: PREFS, savePrefs, lefty: PREFS["learn:lefty"] === true }); } catch { toast("No se pudo abrir la galería: revisa tu conexión.", true); }
}
/** Aprender: módulo aparte con Three.js, se baja la primera vez. */
async function toggleLearn(t?: number) {
  let m: typeof import("./modules/aprende/view");
  try { m = await import("./modules/aprende/view"); } catch { toast("No se pudo abrir Aprender: revisa tu conexión.", true); return; }
  if (t != null) ed.selectTrack(t);
  if (m.isOpen()) { if (t == null) m.closeAprende(); return; }
  // En el teléfono el instrumento ocupa el lugar del teclado: así la partitura no se queda sin espacio.
  sheets.closeDock();
  if (!desk.matches) { setMore(false); showPad(false); }
  m.openAprende({
    api: engine.api, score: () => ed.score, track: () => ed.cursor.t, cursorBeat: () => ed.beat,
    onEdit: (fn) => ed.onChange(fn), playPause: () => engine.playPause(),
    speed: { get: () => engine.speed, set: (v) => { engine.speed = v; } }, loop: { get: () => engine.loop },
    loopBars: (r) => engine.loopBars(r), songId: () => songId,
    stepTo: (b, tick) => {
      // El cursor de la hoja (y el compás de arriba) va con el paso a paso; en silencio, para que el 3D no se vuelva a pedir a sí mismo.
      const bar = b.voice.bar, mine = bar.staff.track.index === ed.cursor.t && bar.staff.index === 0; ed.setCursor(mine ? { b: bar.index, v: b.voice.index, i: b.index } : { b: bar.index, i: 0 }, true); refresh(); scrollToCursor();
      engine.step(b, tick);
    },
    toast, prefs: PREFS, savePrefs, before: scoreWrap,
    sound: (t, midi, drum) => !!ed.score.tracks[t] && engine.tap(ed.score.tracks[t], midi, drum),
    commit: (ops) => ed.commit(ops), rev: () => ed.rev, heat: (l) => { heat = l; notesKey = ""; drawCursor(); },
    write: { note: (t, x, chord) => writeTouched(ed, t, x, chord), next: () => ed.advance(), undo: () => undoTouched(ed), shape: (t, x) => writeShape(ed, t, x), at: (t) => { const b = ed.cursor.t === t ? ed.beat : null; return b ? { midis: b.voice.bar.staff.track.staves.flatMap((s) => (s.bars[b.voice.bar.index]?.voices ?? []).flatMap((v) => v.beats.filter((x) => x.playbackStart === b.playbackStart).flatMap((x) => x.notes.map((n) => n.realValue)))), name: ed.nombre, b: ed.cursor.b, i: ed.cursor.i } : null; }, names: (t, l) => nombresDe(l, { max: 4, sys: ed.sys, ks: Number(ed.score.tracks[t]?.staves[0]?.bars[ed.cursor.b]?.keySignature) || 0 }), name: (n) => ed.nombrar(n), suggest: () => (ed.nombre ? null : ed.sugerencia(1)?.names[0] ?? null), card: (el) => chordCard(el), dur: { get: () => ed.curDur, set: (d) => { ed.curDur = d; ed.emit(); } } },
    reports: { can: () => !!cloud.session, admin: () => !!cloud.session?.isAdmin, send: (r) => cloud.sendReport(r), list: () => cloud.listReports(), done: (id, on) => cloud.doneReport(id, on) },
  });
}
const sheets = new Sheets(ctx);
// Mapa de la canción: en la computadora va en la franja del título; en el teléfono, sobre la partitura.
const mapa = buildMap({ ed, toast, mark: () => sheets.sectionsSheet(), go: (b) => { ed.gotoBar(b); if (ed.beat) engine.seekBeat(ed.beat); } });
const aqui = buildAqui({ ed, engine, sheets, toast, palette: (id) => { if (openPal !== id) togglePalette(id); }, three: () => { if (!document.body.classList.contains("learn-on")) void toggleLearn(); }, zoom: (d) => setZoom(d), layout: () => btnLayout.click(), input: () => (inputMode === "pad" ? btnKbd : btnPad).click(), prefs: PREFS as Record<string, unknown>, save: savePrefs, chord: (x, y) => chordAt(x, y) });
/** La tarjeta del acorde: junto al dedo, al botón o a la nota. */
function chordAt(x: number, y: number) { if (ed.kind === "drums") { toast("Esta pista es de percusión: no lleva acordes."); return; } noteBar.hide(); tarjetaAcorde({ ed, toast, library: (n) => void sheets.chords(9, 1, n), auto: { get: () => ed.autoNombre, set: (v) => { ed.autoNombre = v; PREFS.nombrar = v; savePrefs(); } } }, x, y); }
function chordCard(el: HTMLElement) { const r = el.getBoundingClientRect(); chordAt(r.left + r.width / 2, r.top + r.height / 2); }
ed.autoNombre = PREFS.nombrar === true;
const noteBar = buildNoteBar({ ed, toast, chord: (el) => chordCard(el), more: () => { if (openPal !== "fx") togglePalette("fx"); }, three: () => void toggleLearn() });
scoreWrap.append(noteBar.el);
function placeMap() { if (desk.matches) songLine.querySelector(".titlebox")!.after(mapa.el); else songLine.after(mapa.el); showMap(); }
export function showMap() { mapa.el.hidden = PREFS.map === false || (!desk.matches && ed.sections.length < 2); mapa.draw(); }
desk.addEventListener("change", placeMap); placeMap();
new ResizeObserver(() => mapa.draw()).observe(mapa.el);
// Viendo un paso anterior del historial: una franja lo dice y deja regresar.
const peekBar = h("div", { class: "peekbar", role: "status", hidden: true }, h("span", null, "Así estaba antes. Todavía no cambia nada."), h("button", { class: "ghost", onclick: () => ed.endPeek() }, "Volver a ahora"));
songLine.before(peekBar); ed.onPeek = () => { peekBar.hidden = ed.peeking === null; document.body.classList.toggle("peeking", ed.peeking !== null); noteBar.hide(); drawCursor(); sheets.historyMoved(); };
let lastRev = ed.rev;
ed.onChange(() => { showMap(); noteBar.changed(); sheets.historyMoved(); if (ed.rev !== lastRev) { lastRev = ed.rev; if (ed.noteAtCursor()) wrote = { ...ed.cursor }; } });
engine.on("state", (playing) => { if (playing) noteBar.hide(); });
export const tourCtx = () => ({ add: addSong, playing: () => engine.playing, bar: () => ed.cursor.b, depth: () => ed.depth, toast, closeLearn: () => {}, live: () => void sheets.escenario({ fromSong: true }), pad: () => showPad(true),
  notes: () => ed.score.tracks[0].staves[0].bars.reduce((n, b) => n + b.voices[0].beats.filter((x) => x.notes.length).length, 0),
  spot: (b: number) => { const off = surfaceOffset(), r = off ? engine.bounds?.findMasterBarByIndex(b)?.visualBounds : null, w = scoreWrap.getBoundingClientRect(); return r && off ? new DOMRect(w.left - scoreWrap.scrollLeft + off.x + r.x, w.top - scoreWrap.scrollTop + off.y + r.y, r.w, r.h) : null; },
  done: (p: string) => { PREFS.tour = p; savePrefs(); } });
// Botón Atrás del teléfono y del navegador: regresa dentro de la app (ventana anterior, editor → Inicio).
addLayer({ depth: () => sheets.navDepth(), back: () => sheets.navBack() });
// Lo que está encima del editor se cierra antes de irse a Inicio: selección, paleta y el instrumento en 3D.
toggleLayer(() => sheets.free && (!!ed.sel || ed.selecting), () => { ed.clearSelection(); ed.toggleSelecting(false); });
toggleLayer(() => sheets.free && !!openPal, () => togglePalette(null));
toggleLayer(() => sheets.free && document.body.classList.contains("learn-on"), () => void toggleLearn());
new MutationObserver(syncNav).observe(document.body, { attributes: true, attributeFilter: ["class"] });
/** Pistas de gestos: una por visita, cuando la partitura está quieta y a la vista. */
const hintTimer = () => window.setTimeout(() => {
  if (PREFS.hints === false || !sheets.free || engine.playing || !coarse) return; const w = scoreWrap.getBoundingClientRect(), off = surfaceOffset(), box = off ? engine.bounds?.findMasterBarByIndex(Math.min(1, ed.score.masterBars.length - 1))?.visualBounds : null; if (!box || !off) return;
  pista([{ id: "manten", g: "manten", text: "Mantén presionado un compás: salen sus herramientas", at: () => ({ x: Math.min(w.right - 40, w.left - scoreWrap.scrollLeft + off.x + box.x + box.w / 2), y: Math.min(w.bottom - 90, w.top - scoreWrap.scrollTop + off.y + box.y + box.h / 2) }) }, { id: "pista", g: "desliza", text: "Desliza el nombre para cambiar de pista", at: () => { const r = chip.getBoundingClientRect(); return ed.score.tracks.length > 1 && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; } }, { id: "pellizca", g: "pellizca", text: "Pellizca para acercar o alejar la partitura", at: () => ({ x: w.left + w.width / 2, y: w.top + w.height * 0.45 }) }], PREFS as Record<string, unknown>, savePrefs);
}, 2600); let hintT = 0;
sheets.onFree = () => { clearTimeout(hintT); hintT = hintTimer(); };
// Deslizar el nombre de la pista: anterior o siguiente.
{ let x0 = 0, on = false; chip.style.touchAction = "pan-y"; chip.addEventListener("pointerdown", (e) => { x0 = e.clientX; on = true; }); chip.addEventListener("pointermove", (e) => { if (!on || Math.abs(e.clientX - x0) < 34) return; on = false; const n = ed.score.tracks.length, d = e.clientX < x0 ? 1 : -1; if (n < 2) return; ed.selectTrack((ed.cursor.t + d + n) % n); navigator.vibrate?.(8); void anim(chipName, { transform: [`translateX(${d * 26}px)`, "none"], opacity: [0, 1] }, 150); chip.addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); }); for (const k of ["pointerup", "pointercancel"]) chip.addEventListener(k, () => { on = false; }); }
new MutationObserver(() => btn3d.setAttribute("aria-pressed", String(document.body.classList.contains("learn-on")))).observe(document.body, { attributes: true, attributeFilter: ["class"] });
new MutationObserver(syncNav).observe(document.body, { childList: true });
// Android: el regreso de Google entra a la app por su enlace propio.
if (Capacitor.isNativePlatform()) void import("@capacitor/app").then(({ App }) => {
  void App.addListener("appUrlOpen", async ({ url }) => {
    try { if (await cloud.handleAppUrl(url)) toast("Entraste con Google."); }
    catch (e) { toast((e as Error).message, true); }
  });
});
// Atajos de la app (teclado de computadora o tableta).
keys.actions = {
  play: () => playBtn.click(),
  save: () => void saveNow(),
  menu: () => sheets.menu(),
  help: () => sheets.help(),
  sections: () => sheets.sectionsSheet(),
  comments: () => sheets.commentsSheet(),
  commands: () => sheets.commands(),
  chord: () => { const r = scoreWrap.getBoundingClientRect(); chordAt(r.left + r.width / 2, r.top + r.height / 2); },
  ghost: () => { if (!ghost || ghostEl.hidden) return false; ghost.accept(); return true; },
  mic: () => void sheets.compose("hum", true),
  find: () => sheets.findSheet(),
  passages: () => void sheets.practice("passages"),
  metro: () => void sheets.practice("metro"),
  zoom: (d) => setZoom(d),
  loop: () => toggleLoop(),
  escape: () => { if (openPal) togglePalette(null); else sheets.closeDock(); },
  bar: (d) => jumpBar(d),
  track: (d) => { const n = ed.score.tracks.length; ed.selectTrack((ed.cursor.t + d + n) % n); toast(`${ed.cursor.t + 1}. ${ed.track.name}`); },
  edge: (end) => { ed.setCursor({ b: end ? ed.score.masterBars.length - 1 : 0, i: 0 }); scrollToCursor(); },
};
// Preferencias de accesibilidad
document.body.classList.toggle("big", PREFS.big === true);
document.body.classList.toggle("contrast", PREFS.contrast === true);
document.body.classList.toggle("still", PREFS.still === true || matchMedia("(prefers-reduced-motion: reduce)").matches);
// Acceso para pruebas automáticas (sin efecto en la app).
(window as unknown as { __mf?: unknown }).__mf = ctx;
(window as unknown as { __sheets?: unknown }).__sheets = sheets;

// ---------- arranque ----------
async function boot() {
  const hash0 = location.hash; // abrir la canción deja la dirección limpia
  const m = location.hash.match(/#\/s\/([\w-]+)(?:\/([\w-]+))?/);
  if (m && /[?&]pagina\b/.test(hash0)) { await openPagina(m[1], isUuid(m[2]) ? m[2] : null); return; }
  if (m && isUuid(m[2])) setToken(m[1], m[2]);
  // Enlace del dúo (canción en la nube): abre directo, con o sin cuenta. Una canción propia del
  // dispositivo en la dirección (al recargar) se abre y se muestra Inicio con «Continuar».
  if (m && ((!m[1].startsWith("local-") && !m[1].startsWith("claude-")) || /[?&]p=/.test(hash0))) { await openSong(m[1]); await openPractice(hash0); return; }
  if (m) await openSong(m[1]);
  const last = PREFS.last && localList().find((e) => e.id === PREFS.last);
  if (m) { /* ya abierta */ } else if (last) await openSong(last.id);
  else {
    // Primera vez: hoja en blanco en el dispositivo, lista para escribir.
    const id = `local-${crypto.randomUUID()}`;
    ed.score.title = "Mi primera canción";
    await saveLocalDoc(id, toJson(ed.score)).catch(() => {});
    await openSong(id);
  }
  // Web y APK: pide entrar (se puede seguir sin cuenta). Artefacto: la cuenta de Claude basta.
  await cloud.ready; // sesión guardada, o la que trae la vuelta de Google
  cloud.onSession = (s) => {
    setSync();
    if (s && document.querySelector('.sheet form.login')) { toast(`Hola, ${s.username}.`); sheets.home(); }
  };
  const next = () => { if (!ARTIFACT && !cloud.session && !PREFS.offline) sheets.login(true); else sheets.home(); };
  if (!sheets.legalAccepted) sheets.legalGate(next); else next();
  // Vuelta del correo «Olvidé mi contraseña»: pedir la nueva antes de seguir.
  cloud.onRecovery = () => sheets.newPassword();
  if (cloud.recovering) sheets.newPassword();
  // Al administrador: aviso de cuentas nuevas que esperan acceso a la nube.
  if (!ARTIFACT && cloud.session?.isAdmin) setTimeout(() => void cloud.users().then((rows) => {
    const n = rows.filter((u) => u.cloud_access === false && !u.is_admin).length;
    if (n) toast(`${n === 1 ? "1 cuenta espera" : `${n} cuentas esperan`} acceso a la nube: Biblioteca → Cuentas.`);
  }).catch(() => { /* sin red */ }), 4000);
  initNav((m) => toast(m));
  // Partes congeladas de la sesión anterior: ya no sirven (las pistas se congelan de nuevo al pedirlo).
  if (!ARTIFACT) setTimeout(() => void import("./player/freezeParts").then((p) => p.clearParts()).catch(() => {}), 20_000);
  // Respaldo automático semanal dentro del dispositivo, en un momento tranquilo (se puede apagar).
  if (!ARTIFACT) {
    const idle2 = (fn: () => void) => ("requestIdleCallback" in window ? (window as unknown as { requestIdleCallback: (f: () => void, o: object) => void }).requestIdleCallback(fn, { timeout: 60_000 }) : setTimeout(fn, 5000));
    if (PREFS.autoBackup !== false) setTimeout(() => idle2(() => void import("./collab/autobackup").then((m) => m.maybeSnap()).catch(() => { /* sin espacio: el manual sigue */ })), 30_000);
    // La copia fuera de la app, si se eligió dónde.
    const fuera = () => { if (document.visibilityState === "visible" && !engine.playing) idle2(() => void import("./collab/copiaFuera").then((m) => m.siToca()).then((m) => { if (m) toast(m, true); }).catch(() => { /* sin copia */ })); }; setTimeout(fuera, 45_000); setInterval(fuera, 30 * 60_000);
  }
}
window.addEventListener("hashchange", () => {
  // Al ir atrás dentro de la app puede volver una dirección de la canción anterior: manda la que está abierta.
  if (typeof (history.state as { mfNav?: number } | null)?.mfNav === "number") {
    if (songId) try { history.replaceState(history.state, "", `#/s/${songId}`); } catch { /* sin historial */ }
    return;
  }
  const m = location.hash.match(/#\/s\/([\w-]+)(?:\/([\w-]+))?/);
  if (m && isUuid(m[2])) setToken(m[1], m[2]);
  const h0 = location.hash; if (m && m[1] !== songId) void openSong(m[1]).then(() => openPractice(h0)); else if (m) void openPractice(h0);
});
ed.rerender();
refresh();
boot();
if (PREFS.fx) void setFx(true);
