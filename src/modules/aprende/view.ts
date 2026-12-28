// Aprende: el instrumento en 3D junto a la partitura. Mientras suena, marca en el mástil o en el teclado
// qué cuerda, traste o tecla toca cada nota y con qué dedo; la nota siguiente se ve transparente.
// Se carga aparte (import()) con Three.js, solo al abrirlo.
import { hayTarjeta, menuAqui } from "../../ui/tarjeta";
import "./aprende.css";
import type * as at from "@coderline/alphatab";
import { h, icon } from "../../ui/dom";
import { ACABADOS, type Acabado } from "./acabados";
import { gestoDe, type Gesto } from "./gestos";
import { Stage3D, FINGER_COLORS, type Sigue, type Ghost, type View, type GuitarModel } from "./scene";
import { HOME, type Orbit } from "./orbita";
import { fretEvents } from "../../transcribe/fretting";
import { addLayer, syncNav } from "../../ui/nav";
import { handBones, handSize, setHandSize, setSkin, SKINS } from "./hand";
import { fretChecker, keyChecker, type FretKind, type Problem } from "./revisar";
import { dialog, openReport, type ReportCloud } from "./reporte";
import { chordScale, guessChord, SCALES } from "../../practice/scales";
import { pianoHands, type PNote } from "./dosmanos";
import { fingerFrets, type Fingered, type KeyFingered } from "./fingers";
import { bowFingering, bestHarp, fingeringOf, harpString, INSTS, instOf, isBowed, nameOf, NAMES, positionName, type BowNote, type Fingering, type InstId } from "./digitacion";
import { handPiece, isHandPerc, isLow, isSolo, SOLO, soloOf, STROKE, type SoloId } from "./percusion3d";
import { bestTone, sayPress, squeeze, toneOf } from "./acordeon";
import { isLuth, LUTHS, type LuthId } from "./cuerdas3d";
import { luthOf, octaveFor, tuningFor } from "./registro";
import { levelBar } from "../../audio/nivelUi";
import { listenMic, listenMidi, matches, type Listener } from "./listen";
import { Tocador, type Emit, type Nota } from "./tocador";
import { armador, type Lugar } from "./armar";
import type { AnyKind, Lick } from "./lecciones";
import { barIds, metaMap, refOf, tempoAt, type Op } from "../../score/model";
import { groupsAt } from "../../score/metrica";
import { bowChoices, bowCode, buttonChoices, digHash, digKey, digOf, digOp, digOps, easier, windChoices, windCode, windFrom } from "./opciones";
import { planRight, styleFor, type RightHit, type Style } from "./derecha";
import { effort, type Effort, type Move } from "./esfuerzo";
import { Atril, armar, type Sitio } from "./atril";
import { orden, tecnica, type Cel, type Marca } from "./tira";
import type { Lectura, Pinta } from "./pintar";
import { openEffort, openMyHand, reviewBar, scaleFor, selloText, type MyHand } from "./tecnica";
import { reachFrom } from "./fingers";
import { beat, speedOk } from "../../diario/diario";
import { loadStats, recordBar, saveStats, summarize, weakSpan, type Stats } from "./progress";

type Api = at.AlphaTabApi;
type Beat = at.model.Beat;
export interface LearnCtx {
  api: Api;
  score: () => at.model.Score;
  track: () => number;
  cursorBeat: () => Beat | null;
  onEdit: (fn: () => void) => () => void;
  playPause: () => void;
  speed: { get: () => number; set: (v: number) => void };
  loop: { get: () => boolean };
  /** Pone la reproducción en un golpe y lo hace sonar (paso a paso). */
  stepTo: (b: Beat, tick: number) => void;
  /** Repite en bucle los compases s–e (o quita el bucle con null). */
  loopBars: (r: { s: number; e: number } | null) => void;
  songId: () => string | null;
  toast: (m: string, err?: boolean) => void;
  prefs: Record<string, unknown>;
  savePrefs: () => void;
  /** Escribir en la partitura lo que se toca en el modelo. */
  write?: { note: (track: number, x: { midis: number[]; drum: boolean; string?: number; fret?: number }, chord: boolean) => string | null; next: () => void; undo: () => void; dur: { get: () => number; set: (d: number) => void }; /** acorde completo en el tiempo del cursor */ shape: (track: number, x: { midis: number[]; frets?: number[]; name: string | null; notes: boolean }) => string; at: (track: number) => Lugar | null; names: (track: number, midis: number[]) => string[]; name: (n: string) => string; suggest: () => string | null; card: (el: HTMLElement) => void };
  /** Guarda un cambio de digitación en la canción. */
  commit?: (ops: Op[]) => void;
  /** Cuántos cambios lleva la canción: si subió, se recalculan los dedos. */
  rev?: () => number;
  /** Pinta el esfuerzo de cada compás sobre la partitura (null = quitarlo). */
  heat?: (l: { b: number; level: number; why: string }[] | null) => void;
  /** Suena una nota con el sonido de la pista. false = no se pudo. */
  sound?: (track: number, midi: number, drum: boolean) => boolean;
  /** Envío de reportes a la nube (si la hay). */
  reports?: ReportCloud;
  /** Ancla del panel: antes de este elemento (la partitura). */
  before: HTMLElement;
}

/** Sonidos que se tocan de a varias notas (los demás, una a la vez). */
const KITNAME: Record<number, string> = { 36: "Bombo", 38: "Caja", 42: "Hi-hat", 48: "Tom 1", 45: "Tom 2", 41: "Tom de piso", 49: "Crash", 51: "Ride", 56: "Percusión" };
const WINDS = ["wood", "valves", "slide", "harmonica"];
const POLY = ["harp", "bars", "harmonica", "keysmall", "buttons"];
let panel: HTMLElement | null = null;
let teardown: (() => void) | null = null;

/** Lo que se ve ahora, para compartirlo o ponerlo igual en otro equipo. */
let link: { get: () => { t: number; view: View; orbit: Orbit }; set: (x: { t: number; view?: string; orbit?: Orbit }) => void } | null = null;
export const learnState = () => link?.get() ?? null;
export const learnGo = (x: { t: number; view?: string; orbit?: Orbit }) => link?.set(x);
export function isOpen() { return !!panel; }
export function closeAprende() { teardown?.(); }

export function openAprende(c: LearnCtx) {
  if (panel) return;
  const host = h("div", { class: "learn-3d" });
  let stage: Stage3D;
  Stage3D.quality = (["alta", "ligera"].includes(String(c.prefs["learn:calidad"])) ? c.prefs["learn:calidad"] : "auto") as "auto";
  try { stage = new Stage3D(host); }
  catch { c.toast("Este dispositivo no puede dibujar en 3D (WebGL apagado o no disponible).", true); return; }
  let trackIdx = c.track();
  // En una pantalla vertical amplia el mástil va en diagonal; en una franja, acostado. Lo que elijas a mano manda.
  const autoView = (): View => (host.clientHeight > host.clientWidth * 0.9 && host.clientHeight > 300 ? "diag" : "tab");
  let view: View = (c.prefs["learn:view"] as View) ?? "tab";
  let lefty = c.prefs["learn:lefty"] === true;
  let climb = c.prefs["learn:climb"] === true;
  // Dedos calculados por golpe de la pista, y el orden de los golpes en el tiempo (para saber «el siguiente»).
  let byBeat = new Map<Beat, (Fingered | KeyFingered)[]>();
  let order: Beat[] = [];
  let mode: "fret" | "keys" | "drums" | "bow" | "inst" | "none" = "none";
  // Vientos, arcos, láminas y arpa: qué instrumento se ve, y la digitación de cada golpe.
  let inst: InstId | null = null, oct = 0, harpKey = 0, boxTone = 0, handKit = false, solo: SoloId | null = null;
  let bowOf = new Map<Beat, { notes: BowNote[]; pos: number; down: boolean }>(), instBeat = new Map<Beat, { p: number; f: Fingering | null; string?: string }[]>();
  let drumsOf = new Map<Beat, number[]>();
  // Modo espera: la partitura se detiene en cada golpe de la pista hasta que lo tocas (MIDI o micrófono).
  let ear: Listener | null = null, waitingBeat: Beat | null = null, waited: Beat | null = null, firstTry = true, barClean = true, curBar = -1;
  let stats: Stats = {};

  const trackSel = h("select", { "aria-label": "Pista que se muestra" });
  // Modelo del instrumento: «auto» lo elige por el sonido de la pista (acústica, eléctrica o bajo).
  const modelSel = h("select", { "aria-label": "Modelo del instrumento" }) as HTMLSelectElement;
  /** Cada sonido recuerda con qué instrumento lo quieres ver (las pistas con tablatura comparten uno). */
  const instPref = () => ((c.prefs["learn:inst"] ??= {}) as Record<string, string>);
  const GROUPS: [string, InstId[]][] = [["Flautas y maderas", ["flute", "piccolo", "recorder", "clarinet", "sax_sop", "sax_alto", "sax_tenor", "sax_bari", "oboe", "english_horn", "bassoon", "panflute", "harmonica"]], ["Metales", ["trumpet", "trombone", "horn", "charcheta", "tuba", "sousaphone"]], ["Acordeones y melódica", ["accordion", "accordion_btn", "melodica"]], ["Arcos y arpa", ["violin", "viola", "cello", "contrabass", "harp"]], ["Láminas", ["marimba", "vibes", "xylophone", "glock"]]];
  let modelFor = "";
  /** Cualquier instrumento en cualquier pista: con tablatura o sin ella se ofrecen todos. */
  function drawModels(tab: boolean, prog: number, name: string) {
    modelFor = tab ? `tab:${name}` : String(prog);
    const cur = instPref()[modelFor] ?? (tab ? String(c.prefs["learn:model"] ?? "auto") : "auto"), op = (v: string, t: string) => h("option", { value: v, selected: v === cur }, t);
    const fret = h("optgroup", { label: "Cuerdas con trastes" }, op("acoustic", "Guitarra acústica"), op("electric", "Guitarra eléctrica"), op("single", "Eléctrica de un corte"), op("twin", "Eléctrica de dos cuernos"), op("bass", "Bajo eléctrico"), ...(Object.keys(LUTHS) as LuthId[]).map((k) => op(k, LUTHS[k].name)));
    const rest = GROUPS.map(([g, l]) => h("optgroup", { label: g }, ...l.map((id) => op(id, id === "contrabass" ? "Contrabajo / tololoche" : INSTS[id].name))));
    modelSel.replaceChildren(op("auto", "Modelo: según la pista"), op("keys", "Piano / teclado"), ...(tab ? [fret, ...rest] : [...rest, fret]));
  }
  function drawPerc(name: string) {
    modelFor = `perc:${name}`; const cur = instPref()[modelFor] ?? "auto", op = (v: string, t: string) => h("option", { value: v, selected: v === cur }, t);
    modelSel.replaceChildren(op("auto", "Modelo: según la pista"), op("kit", "Batería completa"), ...(Object.keys(SOLO) as SoloId[]).map((k) => op(k, SOLO[k].name)));
  }
  const fretSel = h("select", { "aria-label": "Número de trastes" },
    ...[["auto", "Trastes: auto"], ["20", "20 trastes"], ["21", "21 trastes"], ["22", "22 trastes"], ["24", "24 trastes"]].map(([v, t]) => h("option", { value: v, selected: String(c.prefs["learn:frets"] ?? "auto") === v }, t)));
  const op = (v: string, t: string) => h("option", { value: v }, t);
  // Acabado del cuerpo (o de los cascos de la batería): se recuerda por modelo.
  const acabSel = h("select", { "aria-label": "Acabado del instrumento", hidden: true }, op("", "Acabado: el suyo"), ...(Object.keys(ACABADOS) as Acabado[]).map((k) => op(k, ACABADOS[k]))) as HTMLSelectElement; let acabFor = "";
  const acabPref = () => ((c.prefs["learn:acabado"] ??= {}) as Record<string, string>);
  const vestir = (k: string) => { acabFor = k; acabSel.hidden = false; const a = acabPref()[k]; acabSel.value = a && a in ACABADOS ? a : ""; stage.setSkin(acabSel.value as Acabado | ""); };
  acabSel.onchange = () => { if (acabSel.value) acabPref()[acabFor] = acabSel.value; else delete acabPref()[acabFor]; c.savePrefs(); build(); };
  const calSel = h("select", { "aria-label": "Calidad del dibujo" }, op("auto", "Calidad: automática"), op("alta", "Calidad: alta"), op("ligera", "Calidad: ligera")) as HTMLSelectElement; calSel.value = Stage3D.quality; calSel.onchange = () => { Stage3D.quality = calSel.value as "auto"; c.prefs["learn:calidad"] = calSel.value; c.savePrefs(); stage.fitQuality(); };
  modelSel.onchange = () => { instPref()[modelFor] = modelSel.value; c.savePrefs(); build(); };
  fretSel.onchange = () => { c.prefs["learn:frets"] = fretSel.value; c.savePrefs(); build(); };
  const views = h("div", { class: "menu-tabs learn-views", role: "group", "aria-label": "Vista" });
  const speedOut = h("output", null, "100 %");
  const speedIn = h("input", { type: "range", min: 10, max: 150, step: 5, value: Math.round(c.speed.get() * 100), "aria-label": "Velocidad" }) as HTMLInputElement;
  const msg = h("p", { class: "learn-msg", hidden: true });
  const legend = h("div", { class: "learn-legend" });
  const playBtn = h("button", { class: "ibtn", "aria-label": "Reproducir o pausar", onclick: () => c.playPause() }, icon("play", 20));
  const waitBtn = h("button", { class: "sbtn", "aria-pressed": false, title: "La partitura espera a que toques cada nota (MIDI o micrófono)", onclick: () => void toggleWait() }, "Espera");
  const earLevel = levelBar({ compact: true, idle: "" }); earLevel.classList.add("learn-ear");
  const statusEl = h("span", { class: "learn-status", "aria-live": "polite" });
  const tunerBtn = h("button", { class: "sbtn", title: "Afinador por micrófono", onclick: async () => { const { openTuner } = await import("./tuner"); void openTuner({ latin: c.prefs.names === "es", toast: c.toast, nav: true }); } }, "Afinar");
  let handsOn = c.prefs["learn:hands"] !== false;
  const handBtn = h("button", { class: "sbtn", "aria-pressed": handsOn, title: "Mostrar la mano animada", onclick: () => { handsOn = !handsOn; c.prefs["learn:hands"] = handsOn; c.savePrefs(); handBtn.setAttribute("aria-pressed", String(handsOn)); stage.setHands(handsOn); } }, "Mano");
  const mine = () => (c.prefs["learn:mano"] ?? {}) as MyHand;
  let small = c.prefs["learn:small"] === true; setHandSize(small ? 0.86 : 1);
  if (!small && mine().largo) void scaleFor(mine()).then((k) => { if (panel && !small) { setHandSize(k); build(); } }).catch(() => {});
  const myHandBtn = h("button", { class: "sbtn", title: "La mano del dibujo con tu tamaño y tu alcance", onclick: () => openMyHand(mine(), (m) => { c.prefs["learn:mano"] = m; if (Object.keys(m).length && small) { small = false; c.prefs["learn:small"] = false; smallBtn.setAttribute("aria-pressed", "false"); } c.savePrefs(); void scaleFor(m).then((k) => { if (!panel) return; setHandSize(k); build(); c.toast(Object.keys(m).length ? "Listo: la mano y las digitaciones van a tu medida." : "Quité tus medidas."); }); }) }, "Mi mano");
  const smallBtn = h("button", { class: "sbtn", "aria-pressed": small, title: "Mano chica: dedos más cortos (niños o manos pequeñas)", onclick: () => { small = !small; c.prefs["learn:small"] = small; c.savePrefs(); smallBtn.setAttribute("aria-pressed", String(small)); if (small) setHandSize(0.86); else void scaleFor(mine()).then((k) => { if (panel && !small) { setHandSize(k); build(); } }).catch(() => setHandSize(1)); build(); } }, "Mano chica");
  setSkin(Number(c.prefs["learn:skin"] ?? 1));
  const skinSel = h("select", { "aria-label": "Tono de piel" }, ...SKINS.map((s, i) => h("option", { value: i, selected: i === Number(c.prefs["learn:skin"] ?? 1) }, `Piel: ${s.name.toLowerCase()}`))) as HTMLSelectElement;
  skinSel.onchange = () => { c.prefs["learn:skin"] = Number(skinSel.value); c.savePrefs(); setSkin(Number(skinSel.value)); stage.kick(200); };
  const revBtn = h("button", { class: "sbtn", title: "Mide si la mano llega a todas las notas de esta pista", onclick: () => void review() }, "Revisar pista") as HTMLButtonElement;
  const badBtn = h("button", { class: "sbtn", title: "Reportar lo que se ve ahora", onclick: () => report() }, "Esto está mal");
  // Tocar el modelo: siempre suena; si quieres, se escribe donde está el cursor.
  const capOf = () => (mode === "fret" && exact ? c.score().tracks[trackIdx].staves[0].capo : 0);
  let writes: "no" | "nota" | "acorde" = "no", exact = false;
  const T = new Tocador(stage, { say: (t) => { if (t) { fingerInfo.textContent = t; fingerInfo.hidden = false; } }, emit: (e) => played(e), sound: (m, d) => (modelSel.value === "auto" || modelSel.hidden) && c.api.playerState !== 1 && !!c.sound?.(trackIdx, m - oct + capOf(), d) });
  const DURS: [number, string][] = [[1, "Redonda"], [2, "Blanca"], [4, "Negra"], [8, "Corchea"], [16, "Semicorchea"]];
  const durSel = h("select", { "aria-label": "Duración de lo que escribes" }) as HTMLSelectElement; durSel.onchange = () => c.write?.dur.set(Number(durSel.value));
  const nextBtn = h("button", { class: "sbtn", onclick: () => { T.flush(); c.write?.next(); } }, "Siguiente"), undoBtn = h("button", { class: "sbtn", onclick: () => c.write?.undo() }, "Deshacer");
  const wSel = h("select", { "aria-label": "Al tocar el modelo" }, ...([["no", "Al tocar: solo suena"], ["nota", "Al tocar: escribe notas"], ["acorde", "Al tocar: escribe acordes"]] as const).map(([v, t]) => h("option", { value: v }, t))) as HTMLSelectElement;
  wSel.onchange = () => { writes = wSel.value as typeof writes; T.flush(); T.chord = writes === "acorde"; drawWrite(); if (writes !== "no") c.toast(writes === "nota" ? "Cada nota que toques queda escrita desde el cursor." : "Toca las notas del acorde y luego «Siguiente»."); };
  // El nombre de lo que se acaba de escribir, sin salir del modelo.
  const nameBtn = h("button", { class: "sbtn nombra", hidden: true, onclick: () => { const n = c.write?.suggest(); if (!n) return; justWrote = performance.now(); c.toast(c.write!.name(n)); drawWrite(); } });
  const writeBar = h("div", { class: "toca-write", hidden: !c.write }, wSel, durSel, nameBtn, nextBtn, undoBtn);
  // Armar un acorde: se dibuja en el mástil o en el teclado, sale su nombre y se escribe de una vez.
  const armBtn = h("button", { class: "learn-pill", "aria-pressed": false, title: "Dibuja el acorde aquí y escríbelo con su nombre", onclick: () => setArm(!arm.on) }, "Acorde");
  const arm: ReturnType<typeof armador> = armador({
    T, real: (m) => m - oct + capOf(), names: (l) => c.write?.names(trackIdx, l) ?? [], at: () => c.write?.at(trackIdx) ?? null, next: () => c.write?.next(), undo: () => c.write?.undo(), toast: c.toast, card: (x) => c.write?.card(x),
    write: (l, name, notes) => { const S = stage.nStrings, frets = mode === "fret" && exact ? Array.from({ length: S }, (_, i) => { const x = l.find((q) => q.kind === "fret" && q.string === S - i); return x?.kind === "fret" ? x.fret : -1; }) : undefined; justWrote = performance.now(); return c.write!.shape(trackIdx, { midis: l.map((x) => x.midi - oct + (exact ? capOf() : 0)), frets, name, notes }); },
    dur: () => { const s = h("select", { "aria-label": "Duración de lo que escribes" }, ...DURS.map(([v, t]) => h("option", { value: v, selected: v === c.write?.dur.get() }, t))) as HTMLSelectElement; s.onchange = () => { justWrote = performance.now(); c.write?.dur.set(Number(s.value)); }; return s; },
    onChange: (on) => { armBtn.setAttribute("aria-pressed", String(on)); panel?.classList.toggle("arming", on); T.chord = !on && writes === "acorde"; },
  });
  function setArm(on: boolean) {
    if (on && !(mode === "fret" || mode === "keys")) { c.toast("Aquí no se arman acordes: elige una pista de guitarra, bajo o teclado."); return; } if (on && c.api.playerState === 1) c.api.pause(); if (on && stale) { stale = false; build(); }
    arm.set(on); if (on) { const b = c.cursorBeat(); if (b && b.voice.bar.staff.track.index === trackIdx && b.notes.length) showBeat(b); else { T.pon([]); arm.draw(); } } else showBeat(shown);
  }
  /** Las notas de un tiempo como si estuvieran apretadas en el modelo. */
  const enModelo = (b: Beat): Nota[] => mode === "fret" ? ((byBeat.get(b) ?? []) as Fingered[]).filter((f) => f.string > 0).map((f) => ({ kind: "fret", string: f.string, fret: f.fret, midi: stage.openOf(f.string) + f.fret })) : order.filter((q) => q.voice.bar.index === b.voice.bar.index && q.playbackStart === b.playbackStart).flatMap((q) => (byBeat.get(q) ?? []) as KeyFingered[]).map((k) => ({ kind: "key", midi: k.midi }));
  function drawWrite() {
    wSel.value = writes; panel?.classList.toggle("writing", writes !== "no");
    const d = c.write?.dur.get() ?? 4; durSel.replaceChildren(...(DURS.some((x) => x[0] === d) ? DURS : [...DURS, [d, `1/${d}`] as [number, string]]).map(([v, t]) => h("option", { value: v, selected: v === d }, t))); durSel.hidden = undoBtn.hidden = writes === "no"; nextBtn.hidden = writes !== "acorde";
    const n = writes === "acorde" ? c.write?.suggest() ?? null : null; nameBtn.hidden = !n; if (n) { nameBtn.textContent = `+ ${n}`; nameBtn.setAttribute("aria-label", `Poner el nombre ${n}`); }
  }
  function played(e: Emit) {
    if (arm.on) { arm.draw(); return; }
    if (ear && waitingBeat && mode !== "drums") { heard(e.midis.map((m) => m - oct + capOf())); return; }
    if (writes === "no" || !c.write || c.api.playerState === 1) return;
    const err = c.write.note(trackIdx, { midis: e.midis.map((m) => m - (e.drum ? 0 : oct)), drum: e.drum, ...(exact && e.string ? { string: e.string, fret: e.fret } : {}) }, writes === "acorde"); if (err) c.toast(err, true); else justWrote = performance.now();
  }
  let stringFixed = false, justWrote = 0, stale = false, builtRev = -1;
  const kindNow = (): AnyKind => (solo ? `solo:${solo}` : mode === "drums" ? (handKit ? "handperc" : "kit") : inst ?? (mode === "keys" ? "keys" : fretKind));
  const galBtn = h("button", { class: "sbtn", title: "Todos los modelos: verlos, oírlos y tocarlos", onclick: async () => { const { openGallery } = await import("./galeria"); if (panel) openGallery({ prefs: c.prefs, savePrefs: c.savePrefs, lefty, use: (k) => { const v = k.startsWith("solo:") ? k.slice(5) : k; if (![...modelSel.options].some((o) => o.value === v)) { c.toast(k === "handperc" ? "La percusión de mano se elige sola cuando la pista usa esos golpes." : "Ese modelo no va con esta pista: una es de notas y el otro de percusión.", true); return; } modelSel.value = v; modelSel.dispatchEvent(new Event("change")); } }); } }, "Instrumentos");
  const lessonBtn = h("button", { class: "sbtn", title: "Ves un paso, lo repites y te corrige", onclick: async () => {
    const { openLesson } = await import("./leccionUi"); if (!panel) return; if (c.api.playerState === 1) c.api.pause(); const licks = lickOf(), st = c.score().tracks[trackIdx].staves[0];
    openLesson({ prefs: c.prefs, savePrefs: c.savePrefs, lefty, kind: kindNow(), song: licks.length ? { name: `Esta pista, desde el compás ${licksFrom + 1}`, licks, tuning: exact ? st.tuning.slice() : undefined, frets: mode === "fret" ? fretN : undefined, capo: capOf(), harp: harpKey, shift: boxTone, ...marcoOf(licks) } : undefined, onClose: () => window.dispatchEvent(new Event("resize")) });
  } }, "Lección");
  let licksFrom = 0;
  /** Los compases que cubren los pasos y el tempo de la canción ahí. */
  function marcoOf(l: Lick[]) { const sc = c.score(), last = l[l.length - 1]?.at ?? 0, bars: { groups: number[]; den: number }[] = []; for (let b = licksFrom, q = 0; b < sc.masterBars.length && q <= last; b++) { const g = groupsAt(sc, b); bars.push(g); q += (g.num * 4) / g.den; } return { bars, bpm: Math.max(30, Math.min(240, Math.round(tempoAt(sc, licksFrom)))) }; }
  /** Los siguientes golpes de la pista (hasta 24), desde el cursor, como pasos de una lección. */
  function lickOf(): Lick[] {
    if (stale) { stale = false; build(); }
    const from = shown ? Math.max(0, steps.findIndex((s) => s.b === shown)) : 0, out: Lick[] = []; licksFrom = steps[from]?.b.voice.bar.index ?? 0;
    const when: number[] = [], zero = c.score().masterBars[licksFrom]?.start ?? 0;
    for (const s of steps.slice(from)) {
      when[out.length] = (s.b.voice.bar.masterBar.start + s.b.playbackStart - zero) / 960;
      if (out.length >= 24) break; const all = order.filter((b) => b === s.b || (b.voice.bar.index === s.b.voice.bar.index && b.playbackStart === s.b.playbackStart)), b = s.b;
      if (mode === "drums") { const n = [...new Set(all.flatMap((q) => drumsOf.get(q) ?? []).map((m) => stage.canon(m)).filter((m): m is number => m !== null))]; if (n.length) out.push({ midis: n, drums: n, text: n.map((m) => (solo ? (m === 36 ? SOLO[solo].lo : SOLO[solo].hi) : handKit ? STROKE[m] ?? "golpe" : KITNAME[m] ?? "golpe")).join(" + ") }); continue; }
      if (b.notes.every((n) => n.isTieDestination || n.isDead)) continue;
      if (mode === "inst") { const l = instBeat.get(b) ?? [], one = l.length > 1 && inst && !POLY.includes(INSTS[inst].family) ? [l.reduce((a, q) => (q.p > a.p ? q : a))] : l, ks = one.flatMap((q) => q.f?.keys ?? []); if (one.length && one.every((q) => q.f)) out.push({ midis: one.map((q) => q.p), inst: one, mark: ks.includes("blow") ? "sopla" : ks.includes("draw") ? "aspira" : ks.includes("push") ? "cerrando" : ks.includes("pull") ? "abriendo" : "", text: one.map((q) => `${nameOf(q.p)}${q.f?.text ? `: ${q.f.text}` : ""}`).join(" + ") }); continue; }
      if (mode === "keys") { const keys = all.flatMap((q) => (byBeat.get(q) ?? []) as KeyFingered[]); if (keys.length) out.push({ midis: keys.map((q) => q.midi), keys, text: keys.map((q) => nameOf(q.midi)).join(" + ") }); continue; }
      const frets = ((byBeat.get(b) ?? []) as Fingered[]).filter((f) => f.string > 0).map(({ string, fret, finger, barre, out: far }) => ({ string, fret, finger, barre, out: far })) as Fingered[]; if (!frets.length) continue;
      const midis = frets.map((f) => stage.openOf(f.string) + f.fret); out.push({ midis, frets, pos: bowOf.get(b)?.pos, text: frets.map((f) => `${nameOf(stage.openOf(f.string) + f.fret)}: cuerda ${stage.nStrings - f.string + 1}, ${f.fret ? `traste ${f.fret}` : "al aire"}`).join(" + ") });
    }
    out.forEach((x, k) => { x.at = when[k]; });
    return out;
  }
  // Digitación a elegir, mano derecha, esfuerzo y revisión de un músico.
  const rightSel = h("select", { "aria-label": "Mano derecha" }, ...([["auto", "Derecha: la de costumbre"], ["pua", "Derecha: púa"], ["dedos", "Derecha: dedos"], ["no", "Derecha: no mostrar"]]).map(([v, t]) => h("option", { value: v, selected: v === (c.prefs["learn:right"] ?? "auto") }, t))) as HTMLSelectElement;
  rightSel.onchange = () => { c.prefs["learn:right"] = rightSel.value; c.savePrefs(); build(); };
  let rightOf = new Map<Beat, { h: RightHit; s: number[] }>(), heatOn = false, efforts: Effort[] = [], digOpen = false, digNote = 0;
  const digBar = h("div", { class: "dig-bar", role: "group", "aria-label": "Otras digitaciones", hidden: true }), revHost = h("div", { class: "rev-host", hidden: true });
  const digBtn = h("button", { class: "sbtn", "aria-pressed": false, title: "Otras formas de tocar la nota que se ve", onclick: () => setDig(!digOpen) }, "Digitación");
  const effBtn = h("button", { class: "sbtn", "aria-pressed": false, title: "Pinta en la partitura los compases que más piden a la mano", onclick: () => { if (stale) { stale = false; build(); } heatOn = !heatOn; if (heatOn && !efforts.length) { heatOn = false; c.toast(mode === "drums" ? "El mapa de esfuerzo es para instrumentos con notas." : "Esta pista todavía no tiene notas."); return; } drawHeat(); if (heatOn) openEffort(c.score().tracks[trackIdx].name || "Esta pista", efforts, (s, e) => c.loopBars({ s, e })); } }, "Esfuerzo");
  const drawHeat = () => { effBtn.setAttribute("aria-pressed", String(heatOn)); c.heat?.(heatOn ? efforts.filter((x) => x.level).map((x) => ({ b: x.bar, level: x.level, why: x.why })) : null); };
  const seenBtn = h("button", { class: "sbtn", title: "Quien toca el instrumento aprueba o corrige cada postura", onclick: () => startReview() }, "Revisión de músico");
  function setDig(on: boolean) { digOpen = on; digNote = 0; digBtn.setAttribute("aria-pressed", String(on)); panel?.classList.toggle("digging", on); if (on && !shown && steps[0]) go(0, false); drawDig(); }
  /** Las opciones de la nota que se ve. Al elegir una se guarda con la canción. */
  function drawDig() {
    digBar.hidden = !digOpen; if (!digOpen) return; const b = shown, tr = c.score().tracks[trackIdx], st = tr.staves[0], notes = b ? b.notes.slice().sort((x, y) => y.realValue - x.realValue) : [];
    const ease = () => (inst && c.commit && WINDS.includes(INSTS[inst].family) ? h("div", { class: "dig-row" }, h("span", null, "Lo rápido"), h("button", { class: "chip-d", "aria-label": "Elegir la digitación más cómoda en los pasajes rápidos", onclick: easeAll }, "Elegir la más cómoda")) : null), note = (t: string) => { const e = ease(); digBar.replaceChildren(h("p", null, t), ...(e ? [e] : [])); }; if (mode === "drums") return note("En percusión no hay digitaciones que elegir."); if (!b || !notes.length) return note("Pon el cursor en una nota para ver sus opciones."); if (!c.commit) return note("Aquí no se puede cambiar la canción.");
    digNote = Math.min(digNote, notes.length - 1); const n = notes[digNote], ref = refOf(b), ids = barIds(c.score()), midi = n.realValue + oct, key = digKey(ids, ref, b, n.realValue), save = (ops: Op[]) => { stale = true; c.commit!(ops); };
    const chip = (t: string, on: boolean, f: () => void, name = t) => h("button", { class: "chip-d", "aria-pressed": on, "aria-label": name, onclick: f }, t), row = (l: string, ...k: HTMLElement[]) => h("div", { class: "dig-row" }, h("span", null, l), ...k);
    const kids: HTMLElement[] = []; if (notes.length > 1) kids.push(row("Nota", ...notes.map((x, i) => chip(nameOf(x.realValue), i === digNote, () => { digNote = i; drawDig(); }))));
    const own = n.leftHandFinger as number;
    if (mode === "fret") {
      const T = st.tuning, S = T.length; if (exact) kids.push(row("Dónde", ...Array.from({ length: S }, (_, k) => S - k).flatMap((s) => { const f = n.realValue - T[S - s] - st.capo; if (f < 0 || f > fretN || (s !== n.string && b.notes.some((x) => x.string === s))) return []; const t = f ? `Cuerda ${S + 1 - s} · ${f}` : `Cuerda ${S + 1 - s} al aire`; return [chip(t, s === n.string, () => { if (s !== n.string) save([{ k: "restring", ...ref, str: n.string, to: s, fret: f }]); }, f ? `Cuerda ${S + 1 - s}, traste ${f}` : t)]; })));
      const nk = { str: n.string }; if (exact && n.fret > 0) kids.push(row("Dedo", chip("Automático", own < 1, () => save([{ k: "finger", ...ref, ...nk, f: null }])), ...["Índice", "Medio", "Anular", "Meñique"].map((t, i) => chip(t, own === i + 1, () => save([{ k: "finger", ...ref, ...nk, f: i + 1 }]))))); if (!exact) kids.push(h("p", null, "Para elegir la cuerda, la pista tiene que estar en tablatura con esta afinación."));
    } else if (mode === "keys") kids.push(row("Dedo", chip("Automático", own < 0, () => save([{ k: "finger", ...ref, pitch: n.realValue, ...(st.isStringed ? { str: n.string } : {}), f: null }])), ...["1 pulgar", "2 índice", "3 medio", "4 anular", "5 meñique"].map((t, i) => chip(t, own === i, () => save([{ k: "finger", ...ref, pitch: n.realValue, ...(st.isStringed ? { str: n.string } : {}), f: i }])))));
    else if (inst) {
      const cur = digOf(c.score(), trackIdx)[key], pickCode = (code: string) => save([digOp(c.score(), trackIdx, key, code)]);
      const l = isBowed(inst) ? bowChoices(inst, midi).filter((x) => !stringFixed || Number(x.code[1]) === n.string - 1) : (inst === "accordion_btn" ? buttonChoices(midi, boxTone) : windChoices(inst, midi, harpKey)).map((f) => ({ code: windCode(f), text: f.text }));
      if (l.length < 2) kids.push(h("p", null, `${nameOf(midi)}: es la única forma que conozco en este instrumento.`)); else kids.push(row(nameOf(midi), chip("Automático", !cur, () => pickCode("")), ...l.map((x) => chip(x.text, cur === x.code, () => pickCode(x.code)))));
    }
    const e = ease(); if (e) kids.push(e);
    digBar.replaceChildren(...kids);
  }
  /** En las notas rápidas de la pista pone la digitación que menos mueve los dedos. Un solo Deshacer lo regresa. */
  function easeAll() {
    if (!inst || !c.commit) return; const sc = c.score(), ids = barIds(sc), dig = digOf(sc, trackIdx), sec = secondsOf(sc), beats = order.filter((b) => b.notes.length === 1 && !b.notes[0].isTieDestination), keys = beats.map((b) => digKey(ids, refOf(b), b, b.notes[0].realValue)), rate = Math.max(0.1, c.speed.get());
    const m = easier(inst, beats.map((b, i) => ({ p: b.notes[0].realValue + oct, t: sec(b) / rate, ...(dig[keys[i]] ? { code: dig[keys[i]] } : {}) })), harpKey); if (!m.size) { c.toast("En lo rápido de esta pista, la digitación usual ya es la más cómoda."); return; }
    stale = true; c.commit([digOps(sc, trackIdx, Object.fromEntries([...m].map(([i, code]) => [keys[i], code])))]); c.toast(`Cambié ${m.size} ${m.size === 1 ? "nota" : "notas"} en pasajes rápidos. Deshacer lo regresa.`); drawDig();
  }
  function startReview() {
    if (stale) { stale = false; build(); } if (!steps.length) { c.toast("Esta pista todavía no tiene notas."); return; } if (mode === "drums") { c.toast("En percusión no hay digitaciones que revisar."); return; } if (!c.commit) return;
    // Cada postura se pregunta una vez, aunque se repita en la canción.
    const seen = new Set<string>(), list: number[] = []; steps.forEach((s, i) => { const k = JSON.stringify([(byBeat.get(s.b) ?? []).map((n) => ("string" in n ? [n.string, n.fret, n.finger] : [n.midi, n.finger])), bowOf.get(s.b)?.pos, (instBeat.get(s.b) ?? []).map((q) => q.f?.keys)]); if (!seen.has(k)) { seen.add(k); list.push(i); } });
    const end = () => { revHost.hidden = true; revHost.replaceChildren(); setDig(false); drawLegend(); };
    revHost.hidden = false; revHost.replaceChildren(reviewBar({ list, go: (i) => go(i), where: (i) => `compás ${steps[i]?.b.voice.bar.index + 1}`, fix: () => setDig(true), prefs: c.prefs, done: end, sign: (s) => { c.savePrefs(); c.commit!([{ k: "trackMeta", t: trackIdx, meta: { sello: { ...s, h: digHash(c.score(), trackIdx) } } }]); c.toast("Visto bueno guardado con la canción."); } }));
    panel?.classList.remove("more-open"); moreBtn.setAttribute("aria-expanded", "false");
  }
  const labBtn = h("button", { class: "sbtn", title: "Probar cualquier instrumento sin canción", onclick: async () => { const { openLab } = await import("./laboratorio"); const start = solo ? `solo:${solo}` : mode === "drums" ? (handKit ? "handperc" : "kit") : inst ?? (mode === "keys" ? "keys" : fretKind); if (panel) openLab({ prefs: c.prefs, savePrefs: c.savePrefs, lefty, start, cloud: c.reports, onClose: () => { if (panel) build(); } }); } }, "Laboratorio");
  let fretKind: FretKind = "acoustic", fretN = 22, fretS = 6;
  const leftyBtn = h("button", { class: "sbtn", "aria-pressed": lefty, onclick: () => { lefty = !lefty; c.prefs["learn:lefty"] = lefty; c.savePrefs(); leftyBtn.setAttribute("aria-pressed", String(lefty)); build(); } }, "Zurdo");
  const climbBtn = h("button", { class: "sbtn", "aria-pressed": climb, title: "Con el bucle de la selección: +5 % cada vuelta hasta 100 %", onclick: () => {
    climb = !climb; c.prefs["learn:climb"] = climb; c.savePrefs(); climbBtn.setAttribute("aria-pressed", String(climb));
    c.toast(climb ? (c.loop.get() ? "Cada vuelta del bucle sube 5 % la velocidad, hasta 100 %." : "Activa el bucle (selecciona compases y ⟲) para que suba sola la velocidad.") : "Velocidad fija.");
  } }, "Subir sola");
  // Mapa de escalas para improvisar: qué notas funcionan sobre el acorde que suena.
  const scaleSel = h("select", { "aria-label": "Mapa de escalas" },
    ...[["off", "Escalas: no"], ["penta", "Escalas: pentatónica"], ["main", "Escalas: modo del acorde"], ["penta+", "Escalas: pentatónica, donde está la mano"], ["main+", "Escalas: modo, donde está la mano"]].map(([v, t]) => h("option", { value: v, selected: `${c.prefs["learn:scale"] ?? "off"}${c.prefs["learn:zona"] ? "+" : ""}` === v }, t))) as HTMLSelectElement;
  const scaleInfo = h("p", { class: "learn-scale", "aria-live": "polite", hidden: true });
  const fingerInfo = h("p", { class: "learn-finger", hidden: true });
  let lastScaleKey = "";
  scaleSel.onchange = () => { c.prefs["learn:scale"] = scaleSel.value.replace("+", ""); c.prefs["learn:zona"] = scaleSel.value.endsWith("+"); c.savePrefs(); lastScaleKey = ""; showScaleAt(shown); };
  const setSpeed = (v: number) => { const x = Math.max(10, Math.min(150, Math.round(v))); speedIn.value = String(x); speedOut.textContent = `${x} %`; c.speed.set(x / 100); stage.pace = Math.max(0.12, Math.min(1, x / 100)); };
  speedIn.id = "learn-speed-in";
  const moreBtn = h("button", { class: "sbtn learn-morebtn", "aria-expanded": "false", "aria-controls": "learn-more", onclick: () => {
    const open = moreBtn.getAttribute("aria-expanded") !== "true";
    moreBtn.setAttribute("aria-expanded", String(open)); panel?.classList.toggle("more-open", open); limpia(!open && c.api.playerState === 1);
  } }, "Controles");
  speedIn.oninput = () => setSpeed(Number(speedIn.value));
  setSpeed(Number(speedIn.value));

  // Paso a paso: un golpe adelante o atrás, y una barra para ir a cualquier parte de la pista.
  let steps: { b: Beat; t: number }[] = [], at = 0;
  const seek = h("input", { type: "range", min: 0, max: 0, step: 1, value: 0, "aria-label": "Golpe de la pista" }) as HTMLInputElement, seekOut = h("output", { class: "learn-at" }, "");
  const drawAt = () => { stepBar.classList.toggle("empty", !steps.length); seek.max = String(Math.max(0, steps.length - 1)); seek.value = String(at); const s = steps[at]; seekOut.textContent = s ? `c. ${s.b.voice.bar.index + 1} · ${at + 1}/${steps.length}` : "Sin notas"; seek.setAttribute("aria-valuetext", s ? `compás ${s.b.voice.bar.index + 1}, golpe ${at + 1} de ${steps.length}` : "sin notas"); };
  const playedAt = (s: { b: Beat; t: number }) => (atril.data?.played ? cercaDe(s.b) ?? s.t : s.t);
  function go(i: number, sound = true) { if (stale) { stale = false; build(); } if (!steps.length) { c.toast("Esta pista todavía no tiene notas."); return; } at = Math.max(0, Math.min(steps.length - 1, i)); if (c.api.playerState === 1) c.api.pause(); if (sound) c.stepTo(steps[at].b, playedAt(steps[at])); showBeat(steps[at].b); drawAt(); }
  seek.oninput = () => go(Number(seek.value), false); seek.onchange = () => go(Number(seek.value));
  const stepBar = h("div", { class: "learn-step" }, h("button", { class: "ibtn", "aria-label": "Golpe anterior", title: "Golpe anterior", onclick: () => go(at - 1) }, icon("prev", 20)), seek, h("button", { class: "ibtn", "aria-label": "Golpe siguiente", title: "Golpe siguiente", onclick: () => go(at + 1) }, icon("next", 20)), seekOut);
  // Sobre el dibujo: volver al ángulo automático y ampliar.
  const homeBtn = h("button", { class: "learn-pill", hidden: true, title: "También con doble toque fuera del instrumento", onclick: () => stage.setOrbit({ ...HOME }) }, "Centrar"), hint = h("p", { class: "learn-hint", hidden: true }, "Toca para oír · arrastra para girar · dos dedos para acercar · «Centrar» para volver");
  let wide = false, offNav: (() => void) | null = null;
  const wideBtn = h("button", { class: "learn-pill", "aria-pressed": false, onclick: () => setWide(!wide) }, "Ampliar");
  function setWide(on: boolean) { if (on === wide || !panel) return; wide = on; limpia(!on && c.api.playerState === 1); panel.classList.toggle("wide", on); wideBtn.setAttribute("aria-pressed", String(on)); wideBtn.textContent = on ? "Reducir" : "Ampliar"; if (on) { panel.style.top = panel.style.height = ""; if (innerWidth < 1024) { panel.classList.remove("more-open"); moreBtn.setAttribute("aria-expanded", "false"); } offNav ??= addLayer({ depth: () => (wide ? 1 : 0), back: () => setWide(false), z: 2 }); } else place(); syncNav(); drawLee(); requestAnimationFrame(() => { if (panel) { retake(); setTira(); if (on && how() !== "no" && !c.prefs["learn:leido"]) { c.prefs["learn:leido"] = true; c.savePrefs(); hint.textContent = "Toca un número para ir ahí · arrastra la tira para avanzar"; hint.hidden = false; setTimeout(() => { hint.hidden = true; }, 7000); } } }); }
  const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape" && wide && !hayTarjeta()) { e.stopPropagation(); e.preventDefault(); setWide(false); } }; addEventListener("keydown", onEsc, true);
  stage.onOrbit = (home) => { homeBtn.hidden = home; if (!home && !c.prefs["learn:orbited"]) { c.prefs["learn:orbited"] = true; c.savePrefs(); hint.hidden = true; } };
  if (!c.prefs["learn:orbited"]) { hint.hidden = false; setTimeout(() => { hint.hidden = true; }, 9000); }
  // Guía hablada: al ir paso a paso dice el golpe que se ve; mientras suena, el que viene, para alcanzar a llegar.
  let voice: typeof import("../../compartir/habla") | null = null, talks = false, lastSaid: Beat | null = null;
  const talkBtn = h("button", { class: "sbtn", "aria-pressed": false, title: "Dice dedo, cuerda y traste mientras practicas", onclick: async () => {
    if (talks) { talks = false; voice?.calla(); talkBtn.setAttribute("aria-pressed", "false"); return; } try { voice ??= await import("../../compartir/habla"); } catch { c.toast("No pude cargar la guía hablada.", true); return; }
    const why = await voice.prepara(); if (!panel) return; if (why) { c.toast(why, true); return; } talks = true; lastSaid = null; talkBtn.setAttribute("aria-pressed", "true"); c.toast("Guía hablada encendida. Con ⏮ ⏭ dice cada golpe; al reproducir, conviene ir despacio."); if (shown) talk(shown, undefined);
  } }, "Guía hablada");
  const talkText = (b: Beat): string => { if (!voice) return ""; const l = byBeat.get(b) ?? []; if (mode === "fret") return voice.diTrastes((l as Fingered[]).filter((x) => x.string > 0), stage.nStrings); if (mode === "keys") return voice.diTeclas(order.filter((q) => q.voice.bar.index === b.voice.bar.index && q.playbackStart === b.playbackStart).flatMap((q) => (byBeat.get(q) ?? []) as KeyFingered[]), (m) => voice!.limpia(nameOf(m))); if (mode === "drums" && !solo && !handKit) return [...new Set((drumsOf.get(b) ?? []).map((m) => KITNAME[KITNAME[m] ? m : stage.canon(m) ?? 56] ?? "Percusión"))].join(" y "); return voice.limpia(sayText(b)); };
  function talk(b: Beat, next: Beat | undefined) { if (!talks || !voice) return; const live = c.api.playerState === 1, w = live ? next : b; if (!w || w === lastSaid) return; const t = talkText(w); if (t) { lastSaid = w; voice.di(t, live); } }

  // Leer dentro de la escena: qué se lee, dónde va y qué se marca sobre el instrumento.
  const small3d = () => !wide && (innerWidth < 1024 || innerHeight < 940), leeKey = () => (small3d() ? "learn:leeChico" : "learn:lee"), lee = () => (c.prefs[leeKey()] as Lectura | "no") ?? (small3d() ? "no" : "tab");
  let viene = c.prefs["learn:viene"] !== false, cae = c.prefs["learn:cae"] !== false;
  const leeSel = h("select", { class: "learn-pill lee", "aria-label": "Qué se lee en la escena" }) as HTMLSelectElement; leeSel.onchange = () => { c.prefs[leeKey()] = leeSel.value; c.savePrefs(); setTira(); };
  const sitioSel = h("select", { "aria-label": "Dónde va lo que se lee" }, ...([["arriba", "Leer: arriba"], ["mastil", "Leer: junto al mástil"]] as const).map(([v, t]) => h("option", { value: v, selected: v === (c.prefs["learn:sitio"] ?? "arriba") }, t))) as HTMLSelectElement; sitioSel.onchange = () => { c.prefs["learn:sitio"] = sitioSel.value; c.savePrefs(); if (small3d() && lee() === "no") c.prefs[leeKey()] = "tab"; setTira(); };
  const vieneBtn = h("button", { class: "sbtn", "aria-pressed": viene, title: "Marca sobre el instrumento los golpes que siguen", onclick: () => { viene = !viene; c.prefs["learn:viene"] = viene; c.savePrefs(); vieneBtn.setAttribute("aria-pressed", String(viene)); if (shown) showBeat(shown); } }, "Lo que viene");
  const caeBtn = h("button", { class: "sbtn", "aria-pressed": cae, title: "Las notas bajan hacia su tecla, con un color por mano", onclick: () => { cae = !cae; c.prefs["learn:cae"] = cae; c.savePrefs(); caeBtn.setAttribute("aria-pressed", String(cae)); setTira(); } }, "Notas que caen");
  const atril = new Atril({ stage, host, say: () => (leeSel.selectedOptions[0]?.textContent ?? "Lectura"), name: (p) => guessChord(p.map((m) => m % 12), Math.min(...p) % 12) ?? "", beat: (x) => { if (!ear && !c.api.tracks.some((t) => t.index === trackIdx)) showBeat(x.b); }, grab: () => { if (c.api.playerState === 1) c.api.pause(); }, seek: (x, preview) => jump(x, preview), card: c.write ? () => setArm(true) : undefined });
  let shownHow = "";
  const cercaDe = (b: Beat) => atril.a(b)?.t;
  /** Tocar la tira: si suena, sigue desde ahí; si no, se ve y se oye ese golpe. */
  function jump(x: Cel, preview: boolean) {
    if (c.api.playerState === 1) { c.api.tickPosition = x.t; atril.aviso(x.t, true); return; } if (stale) { stale = false; build(); return; }
    const i = steps.findIndex((s) => s.b === x.b || (s.b.voice.bar === x.b.voice.bar && s.b.playbackStart === x.b.playbackStart)); if (i < 0) return; at = i; showBeat(steps[i].b); drawAt(); if (!preview) { atril.fija(x.t); c.stepTo(steps[i].b, x.t); }
  }
  function drawLee() {
    const l: [Lectura | "no", string][] = mode === "drums" ? [["tab", "Golpes"]] : [...(mode === "fret" ? [["tab", "Tablatura"] as [Lectura, string]] : []), ["staff", "Partitura"], ["chords", "Acordes"]]; l.push(["no", "Sin lectura"]);
    leeSel.replaceChildren(...l.map(([v, t]) => h("option", { value: v, selected: v === how() }, t))); sitioSel.hidden = vieneBtn.hidden = mode !== "fret"; caeBtn.hidden = mode !== "keys";
  }
  /** Lo que se lee de verdad: si el instrumento no tiene tablatura, va en partitura. */
  const how = (): Lectura | "no" => { const x = lee(); return mode === "none" ? "no" : x === "no" ? x : mode === "drums" ? "tab" : mode !== "fret" && x === "tab" ? "staff" : x; };
  /** Arma lo que se lee en la escena con los dedos ya calculados. */
  function setTira() {
    if (!panel) return; const sc = c.score(), tr = sc.tracks[trackIdx]; if (!tr) return; const st = tr.staves[0], x = how(), S = stage.nStrings; shownHow = x; panel.classList.toggle("lee", x !== "no"); drawLee();
    const drum = [...new Set([...drumsOf.values()].flat().map((m) => kitName(m)))], RANK = ["Platillo", "Ride", "Hi-hat", "Tom 1", "Tom 2", "Tom de piso", "Caja", "Percusión", "Bombo"], lanes = drum.sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b));
    const put = !st.isStringed || !exact, notas = (b: Beat): Marca[] => {
      if (mode === "fret") { const ns = b.notes.filter((n) => n.fret >= 0 && n.string > 0); return ((byBeat.get(b) ?? []) as Fingered[]).filter((f) => f.string > 0).map((f, k) => { const n = put ? undefined : ns[k]; return { l: S - f.string, s: String(f.fret), ...(f.finger > 0 && !f.out ? { f: String(f.finger) } : {}), pitch: n?.realValue ?? stage.openOf(f.string) + f.fret, ...(n ? tecnica(n) : { tie: b.notes.every((q) => q.isTieDestination) }) }; }); }
      if (mode === "drums") return [...new Set((drumsOf.get(b) ?? []).map((m) => kitName(m)))].map((t) => ({ l: lanes.indexOf(t), s: /Hi-hat|Platillo|Ride/.test(t) ? "×" : "●", pitch: 60 }));
      if (mode === "keys") return ((byBeat.get(b) ?? []) as KeyFingered[]).map((k, i) => ({ l: 0, s: "", ...(k.finger ? { f: String(k.finger) } : {}), pitch: k.midi, hand: k.hand, tie: !!b.notes[i]?.isTieDestination }));
      return b.notes.map((n) => { const f = mode === "bow" ? bowOf.get(b)?.notes.find((q) => q.midi === n.realValue + oct)?.finger : 0; return { l: 0, s: "", ...(f ? { f: String(f) } : {}), pitch: n.realValue, dead: n.isDead, tie: n.isTieDestination }; });
    };
    const es = c.prefs.names === "es", lines = mode === "fret" ? Array.from({ length: S }, (_, i) => (es ? noteName(stage.openOf(S - i)).replace(/-?\d+$/, "") : ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][stage.openOf(S - i) % 12])) : mode === "drums" ? lanes : [];
    const written: { t: number; name: string; frets?: number[] }[] = []; for (const s of tr.staves) for (const bar of s.bars) for (const v of bar.voices) for (const b of v.beats) { const ch = b.chordId ? s.chords?.get(b.chordId) : null; if (ch?.name && ch.strings.length === S && mode === "fret" && !put) written.push({ t: (sc.masterBars[bar.index]?.start ?? 0) + b.playbackStart, name: ch.name, frets: ch.strings.slice().reverse() }); }
    const shape = new Map(written.map((w) => [w.name, w.frets])), own = chordEv.length ? chordEv : guessed(), chords = own.map((e) => ({ t: e.t, name: e.name, ...(shape.get(e.name) ? { frets: shape.get(e.name) } : {}) }));
    const t = armar(sc, order, notas, { lines, order: orden(sc, c.api.tickCache), chords }), ps = t.cels.flatMap((q) => q.notes.map((n) => n.pitch)).sort((a, b) => a - b), shift = mode === "fret" ? 12 : mode === "inst" && inst ? INSTS[inst].write : 0, mid = (ps[ps.length >> 1] ?? 64) + shift, mb = sc.masterBars[0];
    const look: Partial<Pinta> = { guess: !chordEv.length, grand: mode === "keys", bass: mode !== "keys" && mid < 57, shift, ...(Number(mb?.keySignature) ? { flats: Number(mb.keySignature) < 0 } : {}) };
    stage.soft = mode === "fret" && x === "tab"; atril.set(t, x, sitioSel.hidden ? "arriba" : ((c.prefs["learn:sitio"] as Sitio) ?? "arriba"), look, mode === "fret" ? S : 0, mode === "fret" && !small3d());
    stage.setRain(mode === "keys" && cae && !small3d() ? t.cels.flatMap((q) => q.notes.filter((n) => !n.tie).map((n) => ({ midi: n.pitch, t: q.t, d: q.d, hand: n.hand ?? ("R" as const) }))) : null); if (shown && order.includes(shown)) showBeat(shown); atril.draw();
  }
  /** Sin acordes escritos: uno por compás, según lo que suena en él. */
  const guessed = () => { const out: { t: number; name: string }[] = []; for (const mb of c.score().masterBars) { const a = mb.start, z = a + mb.calculateDuration(), l = sounding.filter((x) => x.t < z && x.e > a); if (!l.length) continue; const name = guessChord(l.flatMap((x) => x.pcs), Math.min(...l.map((x) => x.low)) % 12); if (name) out.push({ t: a, name }); } return out; };
  const kitName = (m: number) => { if (solo) return isLow(solo, m) ? SOLO[solo].lo : SOLO[solo].hi; if (handKit) return STROKE[m] ?? "Golpe"; const n = KITNAME[stage.canon(m) ?? 56] ?? "Percusión"; return n === "Crash" ? "Platillo" : n; };
  /** Sin vista elegida a mano, se escoge la que mejor cabe. */
  let linked = false; // el ángulo vino en un enlace: no se cambia solo
  function retake() { if (linked || c.prefs["learn:view"] || mode !== "fret") return; const v = autoView(); if (v !== view) { view = v; stage.setView(v); drawViews(); } }
  /** Cuánto dura un golpe, a la velocidad de ahora. */
  const msOf = (b: Beat) => { const sc = c.score(); let bpm = sc.tempo; for (let i = b.voice.bar.index; i >= 0; i--) { const a = sc.masterBars[i]?.tempoAutomations; if (a?.length) { bpm = a[a.length - 1].value; break; } } return (b.playbackDuration / 960) * (60000 / Math.max(20, bpm)) / Math.max(0.1, c.speed.get()); };

  let ghost = (c.prefs["learn:ghost"] as Ghost) ?? "off", trailOn = c.prefs["learn:trail"] === true;
  const ghostSel = h("select", { "aria-label": "Transparencia" }, ...([["off", "Transparente: nada"], ["hand", "Transparente: la mano"], ["body", "Transparente: el instrumento"]] as [Ghost, string][]).map(([v, t]) => h("option", { value: v, selected: v === ghost }, t))) as HTMLSelectElement;
  ghostSel.onchange = () => { ghost = ghostSel.value as Ghost; c.prefs["learn:ghost"] = ghost; c.savePrefs(); stage.setGhost(ghost); };
  const trailBtn = h("button", { class: "sbtn", "aria-pressed": trailOn, title: "Dibuja a dónde va cada dedo en el golpe siguiente", onclick: () => { trailOn = !trailOn; c.prefs["learn:trail"] = trailOn; c.savePrefs(); trailBtn.setAttribute("aria-pressed", String(trailOn)); if (shown) showBeat(shown); } }, "Camino");
  // Ángulos guardados, por tipo de instrumento (hasta 4).
  let lastCam = "";
  type Cam = Orbit & { view?: View };
  const camKey = () => inst ?? solo ?? mode, cams = () => ((c.prefs["learn:cams"] ??= {}) as Record<string, Cam[]>), camBox = h("span", { class: "learn-cams", role: "group", "aria-label": "Ángulos guardados" });
  function drawCams() {
    const l = cams()[camKey()] ?? [];
    camBox.replaceChildren(...l.map((o, i) => h("button", { class: "sbtn", "aria-label": `Ángulo guardado ${i + 1}`, onclick: () => { if (o.view && mode === "fret") { view = o.view; stage.setView(view); drawViews(); } stage.setOrbit(o); } }, `Ángulo ${i + 1}`)),
      h("button", { class: "sbtn", title: "Guarda cómo lo ves ahora", onclick: () => { if (l.length >= 4) { c.toast("Ya hay 4 ángulos: borra los guardados para poner otros."); return; } cams()[camKey()] = [...l, { ...stage.orbit, view }]; c.savePrefs(); drawCams(); c.toast(`Guardado como «Ángulo ${l.length + 1}».`); } }, "Guardar ángulo"),
      ...(l.length ? [h("button", { class: "sbtn", onclick: () => { delete cams()[camKey()]; c.savePrefs(); drawCams(); } }, "Borrar ángulos")] : []));
  }

  const G = (k: string, t: string, ...x: (HTMLElement | null)[]) => h("div", { class: "learn-g", "data-g": k, role: "group", "aria-label": t }, h("h4", null, t), ...x);
  panel = h("section", { class: "learn", "aria-label": "Aprender: instrumento en 3D" },
    // Teléfono: arriba lo esencial (pista, controles, tocar, cerrar); lo demás se despliega con
    // «Controles» en vez de salirse de la pantalla. En la computadora todo va en una sola fila.
    h("div", { class: "learn-bar" },
      h("b", { class: "learn-title" }, "Aprender"), trackSel,
      // Por grupos: antes eran más de veinte controles seguidos. En la computadora se ven todos en fila.
      h("div", { class: "learn-more", id: "learn-more" },
        h("nav", { class: "learn-jump", "aria-label": "Grupos de controles" }, ([["inst", "Instrumento"], ["vista", "Vista"], ["mano", "Mano"], ["prac", "Practicar"], ["mas", "Más"]] as const).map(([k, t]) => h("button", { onclick: () => panel?.querySelector(`.learn-g[data-g="${k}"]`)?.scrollIntoView({ block: "start", behavior: document.body.classList.contains("still") ? "auto" : "smooth" }) }, t))),
        G("inst", "Instrumento", modelSel, acabSel, fretSel, calSel),
        G("vista", "Vista", views, sitioSel, vieneBtn, caeBtn, trailBtn, ghostSel, camBox),
        G("mano", "Mano", handBtn, rightSel, skinSel, smallBtn, myHandBtn, leftyBtn, digBtn, effBtn),
        G("prac", "Practicar", h("span", { class: "learn-speed" }, h("label", { for: "learn-speed-in" }, "Velocidad"), speedIn, speedOut), climbBtn, waitBtn, scaleSel, talkBtn, tunerBtn, lessonBtn, seenBtn, revBtn),
        G("mas", "Más", galBtn, labBtn, badBtn)),
      moreBtn, playBtn,
      h("button", { class: "ibtn", "aria-label": "Cerrar Aprender", onclick: () => teardown?.() }, icon("close", 20))),
    host, stepBar, arm.el, writeBar, T.bar, revHost, digBar, fingerInfo, scaleInfo, statusEl, earLevel, legend, msg);
  host.append(h("div", { class: "learn-over" }, leeSel, homeBtn, c.write ? armBtn : null, wideBtn), hint);
  c.before.before(panel);
  document.body.classList.add("learn-on");
  // En computadora va a la derecha de la partitura (a su misma altura); en teléfono, arriba.
  const place = () => {
    if (!panel || wide) return;
    const side = innerWidth >= 1024 && innerHeight >= 560;
    panel.classList.toggle("side", side);
    if (side) {
      c.before.style.marginRight = "";
      const r = c.before.getBoundingClientRect();
      panel.style.top = `${r.top}px`; panel.style.height = `${r.height}px`;
      c.before.style.marginRight = `${panel.offsetWidth}px`;
    } else { panel.style.top = panel.style.height = ""; c.before.style.marginRight = ""; }
  };
  let fitT = 0; const refit = () => { place(); clearTimeout(fitT); fitT = window.setTimeout(() => { if (panel) { retake(); if (how() !== shownHow) setTira(); } }, 160); };
  addEventListener("resize", refit);
  requestAnimationFrame(refit);

  /** Vientos y láminas: entero o de cerca (en el teléfono, de cerca). */
  const instView = (): View => (c.prefs["learn:iview"] as View) ?? (innerWidth < 700 ? "close" : "tab");
  drawWrite();
  const drawViews = () => mode === "drums" ? views.replaceChildren() : mode === "inst" ? views.replaceChildren(...([["tab", "Entero"], ["close", "De cerca"]] as [View, string][]).map(([v, t]) => h("button", { "aria-pressed": instView() === v, onclick: () => { c.prefs["learn:iview"] = v; c.savePrefs(); stage.setView(v); drawViews(); } }, t))) : views.replaceChildren(...([["tab", "Como tablatura"], ["diag", "En diagonal"], ["player", "Como lo ves tú"], ["close", "Diapasón"], ["full", "Completa"], ["pluck", "Otra mano"]] as [View, string][])
    .filter(([v]) => (v !== "full" && v !== "diag") || mode === "fret").filter(([v]) => v !== "pluck" || mode === "fret" || mode === "bow")
    .filter(([v]) => mode !== "keys" || v !== "player")
    .map(([v, t]): [View, string] => [v, mode === "bow" && v === "tab" ? "Completo" : t])
    .map(([v, t]) => h("button", { "aria-pressed": view === v, onclick: () => { view = v; c.prefs["learn:view"] = v; c.savePrefs(); stage.setView(v); drawViews(); } }, mode === "keys" ? (v === "tab" ? "Teclado entero" : v === "close" ? "Sigue la mano" : t) : t)));
  const drawTracks = () => {
    const sc = c.score();
    trackSel.replaceChildren(...sc.tracks.map((t, i) => h("option", { value: i, selected: i === trackIdx }, t.name || `Pista ${i + 1}`)));
  };
  trackSel.onchange = () => { trackIdx = Number(trackSel.value); build(); };

  /** Arma el instrumento de la pista y calcula los dedos de toda la pista. */
  function build() {
    const sc = c.score(), tr = sc.tracks[trackIdx];
    if (!tr) return;
    builtRev = c.rev?.() ?? -1;
    const st = tr.staves[0];
    byBeat = new Map(); order = []; rightOf = new Map(); const moves: Move[] = []; let unit = "trastes", far = 7; const reach = reachFrom(mine().traste), ids = barIds(sc), dig = digOf(sc, trackIdx), codeOf = (b: Beat, m: number) => dig[digKey(ids, refOf(b), b, m)], secs = secondsOf(sc); bowOf = new Map(); instBeat = new Map(); inst = null; handKit = false; solo = null; fingerInfo.hidden = true;
    msg.hidden = true;
    // Golpes en orden de tiempo (todas las voces y pentagramas de la pista).
    const beats: { b: Beat; t: number }[] = [];
    for (const s of tr.staves) for (const bar of s.bars) {
      const start = sc.masterBars[bar.index]?.start ?? 0;
      for (const v of bar.voices) for (const b of v.beats) if (!b.isEmpty && !b.isRest && b.notes.length) beats.push({ b, t: start + b.playbackStart });
    }
    beats.sort((a, b) => a.t - b.t);
    order = beats.map((x) => x.b);
    buildHarmony();
    stats = loadStats(c.songId() ?? "sin-cancion", trackIdx);
    modelSel.hidden = fretSel.hidden = acabSel.hidden = true;
    if (st.isPercussion) {
      mode = "drums";
      const arts = tr.percussionArticulations;
      drumsOf = new Map(beats.map(({ b }) => [b, b.notes.map((n) => arts[n.percussionArticulation]?.outputMidiNumber ?? n.percussionArticulation)]));
      const hits = [...drumsOf.values()].flat(), all = hits.length ? hits : arts.map((x) => x.outputMidiNumber);
      drawPerc(tr.name); modelSel.hidden = false; const pick = modelSel.value;
      solo = isSolo(pick) ? pick : pick === "auto" ? soloOf(tr.name) : null; handKit = pick !== "kit" && isHandPerc(all);
      if (solo) stage.buildSolo(solo); else if (handKit) stage.buildHandPerc(all); else { vestir("kit"); stage.buildDrums(); }
    }
    // Teclados escritos como guitarra (Guitar Pro los guarda así a veces): se muestran como piano.
    const prog = tr.playbackInfo.program, tabbed = st.isStringed && st.tuning.length > 0;
    if (!st.isPercussion) drawModels(tabbed, prog, tr.name);
    for (const b of [handBtn, smallBtn, myHandBtn, leftyBtn, scaleSel, rightSel, digBtn, effBtn, seenBtn]) b.hidden = st.isPercussion;
    const keysByProgram = (prog <= 23 || (prog >= 80 && prog <= 103)) && modelSel.value === "auto";
    const pitches = beats.flatMap(({ b }) => b.notes.map((n) => n.realValue)), chosen = modelSel.value;
    const upright = tabbed && st.tuning.length === 4 && Math.max(...st.tuning) === 43 && Math.min(...st.tuning) === 28 && (chosen === "contrabass" || (chosen === "auto" && prog === 32)), picked = chosen in INSTS ? (chosen as InstId) : null, fretted = !tabbed && !st.isPercussion ? tuningFor(chosen) : null;
    const id: InstId | null = st.isPercussion || chosen === "keys" ? null : upright ? "contrabass" : picked ?? (tabbed || fretted || chosen !== "auto" ? null : tr.staves.length > 1 ? null : instOf(prog, pitches, Math.max(1, ...beats.map(({ b }) => b.notes.length)), tr.name));
    // Elegido a mano: si la música queda fuera del registro, se muestra a la octava que sí cabe.
    oct = picked && !upright && pitches.length ? octaveFor(pitches, INSTS[picked].lo, INSTS[picked].hi) : 0; if (oct) pitches.forEach((p, i) => { pitches[i] = p + oct; });
    if (st.isPercussion) { /* ya armada */ }
    else if (isBowed(id)) {
      mode = "bow"; inst = id; modelSel.hidden = false;
      stringFixed = upright; if (view === "full" || view === "diag") view = "tab"; stage.setView(view); stage.buildBowed(id, lefty);
      // En tablatura la cuerda ya está escrita: solo faltan los dedos.
      const fixed = beats.map(({ b }) => b.notes.map((n) => { const q = bowCode(codeOf(b, n.realValue)); return upright ? { string: n.string - 1, semi: n.fret, ...(q && q.string === n.string - 1 ? { finger: q.finger } : {}) } : q; })); rightSel.hidden = true; unit = "semitonos"; far = 9;
      const fing = bowFingering(id, beats.map(({ b }) => b.notes.map((n) => n.realValue + oct)), fixed);
      let down = false, bar = -1, slur = null as Beat | null;
      beats.forEach(({ b }, i) => {
        const held = b.notes.every((n) => n.isTieDestination || !!n.hammerPullOrigin) || (!!slur && b.voice === slur.voice && b.index <= slur.index), bi = b.voice.bar.index;
        // El arco cambia en cada nota nueva; lo escrito manda y, si no hay nada escrito, cada compás empieza hacia abajo.
        if (!held) down = b.pickStroke ? b.pickStroke === 2 : bi !== bar ? true : !down;
        const to = b.notes.find((n) => n.slurDestination)?.slurDestination?.beat; if (to) slur = to;
        bar = bi; bowOf.set(b, { ...fing[i], down }); moves.push({ bar: bi, t: secs(b), pos: fing[i].notes.some((n) => n.finger) ? fing[i].pos : null, held: b.notes.every((n) => n.isTieDestination), out: !fing[i].notes.length });
        byBeat.set(b, fing[i].notes.map((n) => ({ string: n.string + 1, fret: n.semi, finger: n.finger })) as Fingered[]);
      });
    } else if (id && stage.buildInst(id, pitches.length ? Math.min(...pitches) : 60, pitches.length ? Math.max(...pitches) : 72)) {
      mode = "inst"; inst = id; modelSel.hidden = false; stage.setView(instView());
      for (const b of [leftyBtn, scaleSel, rightSel]) b.hidden = true;
      if (id === "harmonica") harpKey = bestHarp(pitches);
      // Botones: el fuelle se decide viendo toda la melodía, no nota por nota.
      const evs = id === "accordion_btn" ? beats.map(({ b }) => b.notes.map((n) => n.realValue + oct)) : null; if (evs) boxTone = bestTone(evs); const press = evs && squeeze(evs, boxTone);
      beats.forEach(({ b }, bi) => {
        const flats = (Number(sc.masterBars[b.voice.bar.index].keySignature) || 0) < 0;
        instBeat.set(b, b.notes.map((n) => {
          const p = n.realValue + oct;
          if (id === "harp") { const q = harpString(p, flats), ok = p >= 24 && p <= 103; return { p, f: ok ? { keys: [`N${q.string}`], text: `cuerda de ${NAMES[q.string % 12].toLowerCase()}${q.alt ? ` con su pedal en ${q.alt > 0 ? "sostenido" : "bemol"}` : ""}` } : null }; }
          if (press) { const x = press[bi], one = squeeze([[p]], boxTone)[0], k = x.btns[0]; return { p, f: n === b.notes[0] && k ? { keys: [x.push ? "push" : "pull", ...x.btns.map((q) => `B${q.row}-${q.col}`)], text: sayPress(x) } : one.btns.length ? { keys: [], text: "" } : null }; }
          const code = codeOf(b, n.realValue); return { p, f: (code && windFrom(windChoices(id, p, harpKey), code)) || fingeringOf(id, p, harpKey) };
        }));
        if (id === "accordion_btn") for (const [q, n] of b.notes.map((n, i) => [instBeat.get(b)![i], n] as const)) { const f = windFrom(buttonChoices(q.p, boxTone), codeOf(b, n.realValue)); if (f && b.notes.length === 1) q.f = f; }
        { const l = instBeat.get(b)!, ks = new Set(l.flatMap((q) => q.f?.keys ?? [])), was = moves[moves.length - 1] as (Move & { ks?: Set<string> }) | undefined, slide = [...ks].find((k) => /^P\d$/.test(k)), xs = INSTS[id].family === "bars" ? l.map((q) => q.p) : [];
          if (slide) { unit = "posiciones"; far = 5; } else if (xs.length) { unit = "semitonos"; far = 14; } moves.push({ bar: b.voice.bar.index, t: secs(b), pos: slide ? Number(slide[1]) : xs.length ? Math.max(...xs) : null, keys: !slide && !xs.length && was?.ks ? [...ks].filter((k) => !was.ks!.has(k)).length + [...was.ks].filter((k) => !ks.has(k)).length : 0, held: b.notes.every((n) => n.isTieDestination), out: l.some((q) => !q.f), ...({ ks } as object) }); }
        byBeat.set(b, b.notes.map((n) => ({ midi: n.realValue, finger: 0, hand: "R" as const })));
      });
    }
    else if (fretted || (st.isStringed && st.tuning.length && !keysByProgram && modelSel.value !== "keys")) {
      mode = "fret";
      const tuning = (fretted ?? st.tuning).slice().reverse(); // grave → aguda
      const isBass = tuning[0] < 38 || (prog >= 32 && prog <= 39);
      const auto: GuitarModel | LuthId = luthOf(st.tuning, prog) ?? (isBass ? "bass" : prog === 24 || prog === 25 ? "acoustic" : "electric");
      const model = (modelSel.value === "auto" ? auto : modelSel.value) as GuitarModel | LuthId;
      const frets = fretSel.value === "auto" ? (isLuth(model) ? Math.max(LUTHS[model].frets, ...beats.flatMap(({ b }) => b.notes.map((n) => (fretted ? 0 : Math.min(24, n.fret))))) : model === "acoustic" ? 20 : model === "bass" ? 24 : 22) : Number(fretSel.value);
      modelSel.hidden = fretSel.hidden = false; fretKind = model; fretN = frets; fretS = tuning.length;
      if (!isLuth(model)) vestir(model); stage.setView(view);
      stage.buildFretboard(tuning, frets, lefty, model);
      // Sin tablatura escrita: se busca en qué cuerda y traste se tocaría cada nota.
      const put = fretted ? fretEvents(beats.map(({ b }) => b.notes.map((n) => n.realValue)), fretted, Math.min(frets, 17)) : null;
      if (put?.dropped) { msg.hidden = false; msg.textContent = `${put.dropped} notas no caben a la vez en este instrumento y no se marcan.`; setTimeout(() => { msg.hidden = true; }, 6000); }
      const evs = put ? put.placed.map((l) => l.map((n) => ({ string: n.str, fret: n.fret }))) : beats.map(({ b }) => b.notes.filter((n) => n.fret >= 0 && n.string > 0).map((n) => ({ string: n.string, fret: n.fret, held: n.isTieDestination || b.tap, ...(n.leftHandFinger >= 1 && n.fret > 0 ? { want: n.leftHandFinger as number } : {}) })));
      const fing = fingerFrets(evs, reach);
      { const pref = String(c.prefs["learn:right"] ?? "auto") as Style | "no", style = pref === "pua" || pref === "dedos" ? pref : styleFor(model); stage.setRight(pref !== "no", style); if (pref !== "no") planRight(beats.map(({ b }, i) => ({ strings: evs[i].filter((n) => !("held" in n && n.held)).map((n) => n.string), tick: b.playbackStart, dur: b.playbackDuration, pick: b.pickStroke || undefined, brush: b.brushType || undefined, rf: b.notes.filter((n) => !n.isTieDestination && n.fret >= 0 && n.string > 0).map((n) => (n.rightHandFinger >= 0 ? (n.rightHandFinger as number) : undefined)) })), tuning.length, style).forEach((q, i) => rightOf.set(beats[i].b, { h: q, s: evs[i].filter((n) => !("held" in n && n.held)).map((n) => n.string) })); }
      beats.forEach(({ b }, i) => {
        const ns = b.notes.filter((n) => n.fret >= 0 && n.string > 0);
        { const on = fing[i].filter((f) => f.fret > 0 && f.finger > 0), fr = on.map((f) => f.fret), p = on.length ? Math.max(1, Math.min(...on.map((f) => f.fret - f.finger + 1))) : null; moves.push({ bar: b.voice.bar.index, t: secs(b), pos: p, span: fr.length ? Math.max(...fr) - Math.min(...fr) : 0, easy: 3, barre: on.some((f) => f.barre), out: fing[i].some((f) => f.out && !f.held), held: b.notes.every((n) => n.isTieDestination) }); }
        byBeat.set(b, fing[i].map((f, k) => ({ ...f, ...(put ? {} : techOf(ns[k])) })));
      });
    } else {
      mode = "keys";
      modelSel.hidden = false;
      if (view === "player") view = "close"; if (view === "full" || view === "pluck" || view === "diag") view = "tab";
      if (st.isStringed) { msg.hidden = false; msg.textContent = "Esta pista suena a teclado pero está escrita como guitarra: la muestro como piano. Para verla en partitura de piano: menú de la pista → «Pasar a teclado»."; setTimeout(() => { msg.hidden = true; }, 6000); }
      stage.setView(view);
      stage.buildKeys();
      const grand = tr.staves.length > 1;
      // Todo lo que empieza junto se reparte entre las dos manos, aunque venga en un solo pentagrama.
      const at0 = new Map<string, { t: number; notes: PNote[]; from: [number, number][] }>(), evs = beats.map(({ b }) => b.notes.map((n) => n.realValue)), fing: KeyFingered[][] = evs.map((l) => new Array(l.length));
      beats.forEach(({ b }, i) => { const k = `${b.voice.bar.index}|${b.playbackStart}`, g = at0.get(k) ?? { t: b.voice.bar.masterBar.start + b.playbackStart, notes: [], from: [] }; at0.set(k, g); b.notes.forEach((n, q) => { g.notes.push({ midi: n.realValue, dur: b.playbackDuration, ...(grand ? { staff: b.voice.bar.staff.index === 0 ? "R" as const : "L" as const } : {}), ...(n.leftHandFinger >= 0 && !st.isStringed ? { want: (n.leftHandFinger as number) + 1 } : {}) }); g.from.push([i, q]); }); });
      const gs = [...at0.values()].sort((a, b) => a.t - b.t); pianoHands(gs, mine().piano || undefined).forEach((l, g) => l.forEach((x, k) => { const [i, q] = gs[g].from[k]; fing[i][q] = x; })); rightSel.hidden = true; unit = "teclas"; far = 9;
      const w = (x: number) => Math.round((x * 7) / 12), wide = (l: KeyFingered[]) => Math.max(0, ...(["R", "L"] as const).map((h) => { const m = l.filter((x) => x.hand === h && x.finger).map((x) => x.midi); return m.length ? w(Math.max(...m)) - w(Math.min(...m)) : 0; }));
      beats.forEach(({ b }, i) => { byBeat.set(b, fing[i]); const r = fing[i].filter((x) => x.hand === "R").map((x) => x.midi); if (evs[i].length) moves.push({ bar: b.voice.bar.index, t: secs(b), pos: r.length ? w(Math.max(...r)) : null, span: wide(fing[i]), easy: 7, out: fing[i].some((f) => !f.finger), held: b.notes.every((n) => n.isTieDestination) }); });
    }
    retake(); setTira();
    const keep = digOpen || !revHost.hidden ? at : -1;
    steps = beats.filter((x, i) => !i || x.t !== beats[i - 1].t); at = 0;
    if (lastCam && lastCam !== camKey()) stage.setOrbit({ ...HOME }); lastCam = camKey();
    stage.setGhost(ghost); drawCams(); drawAt();
    efforts = mode === "drums" ? [] : effort(moves, unit, far); if (heatOn) drawHeat();
    exact = mode === "fret" && st.isStringed && stage.nStrings === st.tuning.length && st.tuning.every((x, i) => stage.openOf(st.tuning.length - i) === x);
    T.set(kindNow(), { harp: harpKey, shift: boxTone }); drawWrite();
    drawViews();
    drawLegend();
    showBeat(keep >= 0 && steps[keep] ? steps[keep].b : c.cursorBeat());
  }
  function drawLegend() {
    legend.replaceChildren(...(mode === "fret"
      ? [["1", "Índice"], ["2", "Medio"], ["3", "Anular"], ["4", "Meñique"], ["0", "Al aire"]].map(([n, t]) => h("span", null, h("i", { style: `background:${FINGER_COLORS[Number(n)]}` }, n), t))
      : mode === "keys" ? [h("span", null, h("i", { style: "background:#2f80ed" }, "D"), "Mano derecha"), h("span", null, h("i", { style: "background:#27ae60" }, "I"), "Mano izquierda"), h("span", null, "Número = dedo (1 pulgar … 5 meñique)")]
      : mode === "drums" ? [h("span", null, solo ? `Azul: ${SOLO[solo].lo}. Naranja: ${SOLO[solo].hi}. El sonido es el más parecido que hay` : handKit ? "Se ven solo los instrumentos que usa la pista" : "Cada golpe ilumina su pieza del kit")]
      : mode === "bow" ? [["1", "Índice"], ["2", "Medio"], ["3", "Anular"], ["4", "Meñique"], ["0", "Al aire"]].map(([n, t]) => h("span", null, h("i", { style: `background:${FINGER_COLORS[Number(n)]}` }, n), t))
      : mode === "inst" && inst ? instLegend(inst) : []),
      ...(mode === "fret" ? [h("span", { class: "learn-tech" }, "PM apagado · × muerta · ◇ armónico · ↑ bend · / slide · h p ligados · ~ vibrato")] : []),
      progressLine(), ...[selloLine()].filter((x): x is HTMLSpanElement => !!x));
  }
  function selloLine() { const s = metaMap(c.score())[trackIdx]?.sello; return s ? h("span", { class: "learn-sello" }, selloText(s, digHash(c.score(), trackIdx))) : null; }
  function instLegend(id: InstId) {
    const fam = INSTS[id].family, L = h("span", null, h("i", { style: "background:#27ae60" }, "I"), "Mano izquierda"), R = h("span", null, h("i", { style: "background:#2f80ed" }, "D"), "Mano derecha"), t = (x: string) => h("span", null, x);
    if (fam === "wood") return [L, R, t(id === "recorder" ? "P pulgar, ½ medio hoyo; los dedos van del índice (1) al meñique (4)" : id === "bassoon" ? "P pulgar, ½ medio hoyo: las llaves de los pulgares van atrás; aquí se dibujan abajo para verlas" : "P pulgar, 1 índice, 2 medio, 3 anular, 4 meñique")];
    if (fam === "valves") return [t(id === "horn" ? "Cilindros con la mano izquierda; P es el pulgar" : "Pistones con la mano derecha")];
    if (fam === "buttons") return [t(`Acordeón de ${toneOf(boxTone)}: con él salen más notas de esta pista`), t("Hilera de afuera arriba. Los primeros botones cambian según la marca")];
    if (fam === "keysmall") return [t(id === "accordion" ? "Teclas de la mano derecha; los bajos no se marcan" : "Se sopla mientras se tocan las teclas")];
    if (fam === "slide") return [t("La vara va de la 1.ª posición (cerca) a la 7.ª (lejos); la distancia de aquí es aproximada")];
    if (fam === "harmonica") return [t(`Armónica en ${NAMES[harpKey].toLowerCase()}: con ella salen más notas de esta pista`)];
    if (fam === "harp") return [t("Rojas: do. Azules: fa. Los sostenidos y bemoles salen con los pedales")];
    if (fam === "pipes") return [t("Cromática: atrás van los sostenidos y bemoles")];
    return [t("Baquetas alternadas")];
  }
  // Acordes de la canción en el tiempo: los cifrados escritos (de cualquier pista) o, si no hay, lo que suena.
  let chordEv: { t: number; name: string }[] = [];
  let sounding: { t: number; e: number; pcs: number[]; low: number }[] = [];
  function buildHarmony() {
    const sc = c.score();
    chordEv = []; sounding = []; lastScaleKey = "";
    for (const tr of sc.tracks) for (const st of tr.staves) {
      if (st.isPercussion) continue;
      for (const bar of st.bars) {
        const start = sc.masterBars[bar.index]?.start ?? 0;
        for (const v of bar.voices) for (const b of v.beats) {
          const t = start + b.playbackStart;
          if (b.chordId) { const ch = st.chords?.get(b.chordId); if (ch?.name) chordEv.push({ t, name: ch.name }); }
          if (b.notes.length && !b.isRest) sounding.push({ t, e: t + b.playbackDuration, pcs: b.notes.map((n) => n.realValue % 12), low: Math.min(...b.notes.map((n) => n.realValue)) });
        }
      }
    }
    chordEv.sort((a, b) => a.t - b.t);
  }
  const keyAt = (bar: number) => {
    const mb = c.score().masterBars[bar]; if (!mb) return "";
    const ks = Number(mb.keySignature) || 0, minor = Number(mb.keySignatureType) === 1;
    const maj = ((ks * 7) % 12 + 12) % 12, pc = minor ? (maj + 9) % 12 : maj;
    return ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][pc] + (minor ? "m" : "");
  };
  function chordAt(b: Beat): string | null {
    const t = (c.score().masterBars[b.voice.bar.index]?.start ?? 0) + b.playbackStart;
    let name: string | null = null;
    for (const ev of chordEv) { if (ev.t > t) break; name = ev.name; }
    if (name) return name;
    const now = sounding.filter((x) => x.t <= t && x.e > t);
    if (!now.length) return null;
    return guessChord(now.flatMap((x) => x.pcs), Math.min(...now.map((x) => x.low)) % 12);
  }
  function showScaleAt(b: Beat | null) {
    const mode2 = scaleSel.value.replace("+", "");
    if (mode2 === "off" || mode === "drums" || mode === "inst" || mode === "none" || !b) { if (lastScaleKey !== "off") { stage.showScale(null); scaleInfo.hidden = true; lastScaleKey = "off"; } return; }
    const name = chordAt(b), key = keyAt(b.voice.bar.index);
    const zona = mode === "fret" && !!c.prefs["learn:zona"], k = `${mode2}|${name}|${key}|${zona ? stage.reach.a : ""}`;
    if (k === lastScaleKey) return;
    lastScaleKey = k;
    const cs = name ? chordScale(name, key) : null;
    if (!cs) { stage.showScale(null); scaleInfo.hidden = false; scaleInfo.textContent = "Aquí no encuentro un acorde claro."; return; }
    const which = mode2 === "main" ? cs.main : cs.penta;
    stage.showScale(mode2 === "main" ? cs.pcs : cs.pentaPcs, cs.root, cs.chordPcs, zona ? stage.reach : null);
    scaleInfo.hidden = false;
    scaleInfo.textContent = `${name}: escala ${SCALES[which].name}${mode2 === "main" ? ` (${cs.why})` : ""}. Latón = raíz, claro = notas del acorde.`;
  }
  let shown: Beat | null = null;
  /** Qué sigue después de `b`, para que la mano salga a tiempo. Donde la música puede saltar (repetición, casilla), no se adelanta. */
  function sigue(b: Beat, nb: Beat | undefined, next: Fingered[]): Sigue {
    const live = c.api.playerState === 1, i = b.voice.bar.index, j = nb?.voice.bar.index ?? i, mb = c.score().masterBars, jump = j !== i && (j !== i + 1 || !!mb[i]?.isRepeatEnd || !!mb[j]?.alternateEndings || !!mb[i]?.directions?.size), r = nb && rightOf.get(nb);
    const per = msOf(b) / Math.max(1, b.playbackDuration), ticks = nb ? (j === i ? nb.playbackStart - b.playbackStart : mb[i].calculateDuration() - b.playbackStart + nb.playbackStart) : 0;
    return { next: jump ? [] : next.map((n) => ({ kind: "fret" as const, ...n })), ms: ticks * per, live, dur: live ? msOf(b) : Math.max(700, Math.min(1600, msOf(b))), ...(r && !jump ? { right: r } : {}) };
  }
  /** Lo que se ve, dicho con palabras: nota, cómo la lee el músico, dedos y arco. */
  function sayText(b: Beat): string {
    let t = "";
    if (mode === "bow" && inst) {
      const x = bowOf.get(b), cu = ["cuarta", "tercera", "segunda", "primera"];
      t = !x?.notes.length ? `${b.notes.map((n) => nameOf(n.realValue + oct)).join(" + ")}: ${b.notes.length > 1 ? "no se puede tocar junto" : "fuera del registro"} en ${INSTS[inst].name.toLowerCase()}.`
        : `${x.notes.map((n) => `${nameOf(n.midi)}: ${n.finger ? `dedo ${n.finger} en la ${cu[n.string]}` : `${cu[n.string]} al aire`}`).join(" + ")} · ${x.notes.some((n) => n.finger) ? `${positionName(x.pos)} posición · ` : ""}arco ${x.down ? "abajo ⊓" : "arriba ∨"}`;
    } else if (mode === "inst" && inst) {
      const l = instBeat.get(b) ?? [], w = INSTS[inst].write, one = l.length > 1 && !POLY.includes(INSTS[inst].family) ? [l.reduce((a, q) => (q.p > a.p ? q : a))] : l;
      t = one.map((q) => `${nameOf(q.p)}${w % 12 ? ` (la lee como ${nameOf(q.p + w)})` : ""}${q.f ? (q.f.text ? `: ${q.f.text}${q.f.alt ? ` (${q.f.alt})` : ""}` : "") : ": fuera de lo que sé digitar en este instrumento"}`).join(" + ");
      if (one.length < l.length) t += ". Toca una nota a la vez: muestro la de arriba.";
    } else if (mode === "drums" && solo) { const so = solo; t = [...new Set((drumsOf.get(b) ?? []).map((m) => (isLow(so, m) ? SOLO[so].lo : SOLO[so].hi)))].join(" + ");
    } else if (mode === "drums" && handKit) t = [...new Set((drumsOf.get(b) ?? []).map((m) => STROKE[m] ?? handPiece(m)))].join(" + ");
    if (mode === "fret") { const r = rightOf.get(b); if (r?.h.text) t = `Mano derecha: ${r.h.text}`; }
    if (t && oct && inst) t += ` · Para que quepa, lo muestro ${Math.abs(oct) / 12 === 1 ? "una octava" : `${Math.abs(oct) / 12} octavas`} ${oct > 0 ? "arriba" : "abajo"}`;
    return t;
  }
  function sayFingering(b: Beat) { const t = sayText(b); fingerInfo.textContent = t; fingerInfo.hidden = !t; }
  const keysOf = (b: Beat | undefined) => { const l = b ? instBeat.get(b) ?? [] : [], top = l.length > 1 && inst && !POLY.includes(INSTS[inst].family) ? [l.reduce((a, q) => (q.p > a.p ? q : a))] : l; return top.flatMap((q) => q.f?.keys ?? []); };
  function showBeat(b: Beat | null) { showBeat0(b); if (arm.on && c.api.playerState !== 1 && b && b.voice.bar.staff.track.index === trackIdx) { if (mode === "fret" || mode === "keys") { const l = enModelo(b); arm.load(l); if (!l.length) T.pon([]); } else arm.set(false); } }
  function showBeat0(b: Beat | null) {
    if (!b || mode === "none") return;
    if (b.voice.bar.staff.track.index !== trackIdx) return;
    shown = b; { const i = steps.findIndex((x) => x.b === b); if (i >= 0 && i !== at) { at = i; drawAt(); } }
    sayFingering(b); drawDig(); talk(b, steps[at + 1]?.b);
    if (mode === "drums") { stage.showDrums(drumsOf.get(b) ?? []); return; }
    showScaleAt(b); atril.a(b); stage.ring = c.api.playerState === 1 ? msOf(b) * 0.92 : 700;
    // En el piano, lo que empieza junto en los dos pentagramas (o voces) se ve junto.
    const same = (x: Beat) => mode === "keys" && x.voice.bar.index === b.voice.bar.index && x.playbackStart === b.playbackStart, joint = (x: Beat) => (mode === "keys" ? order.filter((q) => q.voice.bar.index === x.voice.bar.index && q.playbackStart === x.playbackStart).flatMap((q) => byBeat.get(q) ?? []) : byBeat.get(x) ?? []);
    const k = order.indexOf(b), now = joint(b);
    // Golpe siguiente con notas distintas (para verlo venir).
    let nb: Beat | undefined;
    for (let j = k + 1; j < order.length && j < k + 6; j++) if (order[j] !== b && !same(order[j]) && byBeat.get(order[j])?.length) { nb = order[j]; break; }
    const next = nb ? joint(nb) : [];
    if (mode === "inst") {
      const ks = keysOf(b), mark = ks.includes("blow") ? "sopla" : ks.includes("draw") ? "aspira" : ks.includes("push") ? "cerrando" : ks.includes("pull") ? "abriendo" : "";
      stage.showInst(ks, keysOf(nb), mark); if (trailOn) stage.showTrail(ks, keysOf(nb)); else stage.showTrail([], []);
    } else if (mode === "fret" || mode === "bow") {
      const cur = now as Fingered[];
      const later: Fingered[][] = []; if (viene && mode === "fret") { let j = k + 1, last = b.playbackStart + b.voice.bar.index * 1e6; for (; j < order.length && later.length < (small3d() ? 2 : 4) && j < k + 14; j++) { const q = order[j], t = q.playbackStart + q.voice.bar.index * 1e6, l = (byBeat.get(q) ?? []) as Fingered[]; if (!l.length || q.notes.every((n) => n.isTieDestination)) continue; if (t === last) later[later.length - 1]?.push(...l); else later.push(l.slice()); last = t; } }
      const on = new Set(cur.map((n) => `${n.string}|${n.fret}`)); stage.showAhead(later.map((l) => l.filter((n) => !on.has(`${n.string}|${n.fret}`))));
      stage.showFrets([...(viene && mode === "fret" ? [] : (next as Fingered[])).filter((n) => !cur.some((x) => x.string === n.string)).map((n) => ({ kind: "fret" as const, ...n, next: true })), ...cur.map((n) => ({ kind: "fret" as const, ...n }))], bowOf.get(b)?.pos, mode === "fret" ? sigue(b, nb, next as Fingered[]) : undefined); { const f = (l: Fingered[]) => (trailOn ? l.map((n) => ({ kind: "fret" as const, ...n })) : []); stage.showTrail(f(cur), f(next as Fingered[])); }
      if (c.prefs["learn:zona"]) showScaleAt(b);
      if (mode === "bow") { const x = bowOf.get(b); if (x) stage.stroke(x.down); }
      else { const r = rightOf.get(b); if (cur.length >= 3) stage.strum(r ? r.h.down : b.pickStroke !== 1); const tp = cur.find((n) => n.g?.tap); if (tp) stage.tapRight(tp.string, tp.fret); else if (r) stage.showRight(r.h, r.s, cur.some((n) => n.g?.pm)); }
    } else {
      const cur = now as KeyFingered[];
      stage.showKeys([...(next as KeyFingered[]).filter((n) => !cur.some((x) => x.midi === n.midi)).map((n) => ({ kind: "key" as const, ...n, next: true })), ...cur.map((n) => ({ kind: "key" as const, ...n }))]); { const f = (l: KeyFingered[]) => (trailOn ? l.map((n) => ({ kind: "key" as const, ...n })) : []); stage.showTrail(f(cur), f(next as KeyFingered[])); }
    }
  }

  // Sincronía con el reproductor: los golpes activos de la pista elegida.
  const offBeats = c.api.activeBeatsChanged.on((e) => {
    const mine = e.activeBeats.filter((b) => b.voice.bar.staff.track.index === trackIdx && b.notes.length);
    if (!mine.length) return;
    // Ligaduras y notas muertas no se esperan (no hay nada nuevo que tocar).
    const fresh = mine[0].notes.some((n) => !n.isTieDestination && !n.isDead);
    if (ear && mode !== "drums" && mine[0] !== waited && fresh) {
      // Modo espera: se detiene aquí hasta oír el golpe.
      const bar = mine[0].voice.bar.index;
      if (bar !== curBar) { if (curBar >= 0) endBar(); curBar = bar; barClean = true; }
      waitingBeat = mine[0]; firstTry = true;
      c.api.pause();
      status(`Toca: ${expected().map(noteName).join(" + ")}`);
    }
    // En piano con dos pentagramas suenan dos golpes a la vez: se juntan.
    if (mine.length > 1 && mode === "keys") {
      const all = mine.flatMap((b) => byBeat.get(b) ?? []) as KeyFingered[];
      stage.showKeys(all.map((n) => ({ kind: "key" as const, ...n })));
      shown = mine[0];
      return;
    }
    showBeat(mine[0]);
  });
  // Mantener presionado el dibujo: lo que se cambia a media práctica, junto al dedo.
  stage.onHold = (x, y) => { navigator.vibrate?.(15); hint.hidden = true; menuAqui(x, y, () => {
    const live = c.api.playerState === 1, v = Number(speedIn.value), press = (b: HTMLElement) => b.getAttribute("aria-pressed") === "true", vel = (n: number) => ({ label: `Velocidad ${n} %`, sub: v === n ? "Así va ahora" : "", fn: () => setSpeed(n) });
    return { title: trackSel.selectedOptions[0]?.textContent ?? "Instrumento", sub: `Velocidad ${v} %`, quick: [
      { icon: live ? "pause" : "play", label: live ? "Pausar" : "Tocar", fn: () => c.playPause() }, { icon: "prev", label: "Anterior", fn: () => go(at - 1), off: live || !steps.length }, { icon: "next", label: "Siguiente", fn: () => go(at + 1), off: live || !steps.length },
      { icon: "page", label: "Centrar", fn: () => stage.setOrbit({ ...HOME }), off: homeBtn.hidden }, { icon: wide ? "zoomOut" : "zoomIn", label: wide ? "Reducir" : "Ampliar", fn: () => setWide(!wide) }, { icon: "tuner", label: "Afinar", fn: () => tunerBtn.click() }],
    items: [vel(50), vel(75), vel(100), { label: "Mano animada", on: press(handBtn), fn: () => handBtn.click() }, ...(vieneBtn.hidden ? [] : [{ label: "Lo que viene", on: press(vieneBtn), fn: () => vieneBtn.click() }]), ...[...leeSel.options].filter((o) => !o.selected).map((o) => ({ label: o.value === "no" ? "Quitar la lectura" : `Leer: ${o.textContent!.toLowerCase()}`, fn: () => { leeSel.value = o.value; leeSel.dispatchEvent(new Event("change")); } })), { label: "Espera", sub: "Avanza cuando tocas cada nota", fn: () => waitBtn.click() }, { label: "Cambiar de instrumento", sub: "Todos los modelos", fn: () => galBtn.click() }, { label: "Todos los controles", fn: () => { if (moreBtn.getAttribute("aria-expanded") !== "true") moreBtn.click(); } }] };
  }); };
  // Mientras suena, el 3D chico se limpia: se van la leyenda, los pasos y los botones de encima, y el instrumento ocupa ese
  // lugar sin mover la partitura. Al tocar el dibujo, los botones regresan tres segundos.
  let limpioT = 0, asomaT = 0;
  function limpia(on: boolean) {
    clearTimeout(limpioT); if (!panel) return; if (!on || wide || panel.classList.contains("side") || panel.classList.contains("more-open")) { panel.classList.remove("limpio", "asoma"); host.style.height = ""; return; }
    limpioT = window.setTimeout(() => { if (!panel || wide || c.api.playerState !== 1 || panel.classList.contains("limpio") || writes !== "no" || ear) return; const a = panel.offsetHeight, k = host.offsetHeight; panel.classList.add("limpio"); const gana = a - panel.offsetHeight; if (gana > 0) host.style.height = `${k + gana}px`; }, 900);
  }
  host.addEventListener("pointerdown", () => { if (!panel?.classList.contains("limpio")) return; panel.classList.add("asoma"); clearTimeout(asomaT); asomaT = window.setTimeout(() => panel?.classList.remove("asoma"), 3000); }, true);
  const offState = c.api.playerStateChanged.on((e) => { limpia(e.state === 1); if (e.state !== 1) { atril.para(); stage.hold(); } else if (atril.data && !atril.data.played) setTira(); if (e.state === 1 && stale) { stale = false; build(); } playBtn.replaceChildren(icon(e.state === 1 ? "pause" : "play", 20)); });
  // Subir sola: cada vez que el bucle vuelve al principio, +5 % hasta 100 %.
  let lastTick = 0;
  const offPos = c.api.playerPositionChanged.on((e) => { beat("cancion", c.songId()); if (c.api.playerState === 1) atril.aviso(e.currentTick, e.isSeek);
    if (climb && c.loop.get() && e.currentTick + 960 < lastTick && Number(speedIn.value) < 100) { setSpeed(Math.min(100, Number(speedIn.value) + 5)); c.toast(`Bien: ahora a ${speedIn.value} %.`); }
    lastTick = e.currentTick;
  });
  // Si la canción cambia (se edita, se agrega una pista), se recalcula; sin reproducir, sigue al cursor.
  let editT = 0;
  const offEdit = c.onEdit(() => {
    if (!panel) return;
    clearTimeout(editT);
    editT = window.setTimeout(() => {
      if (c.score().tracks.length !== trackSel.options.length) drawTracks();
      const cb = c.cursorBeat();
      if (cb && cb.voice.bar.staff.track.index !== trackIdx && !(c.api.playerState === 1)) { trackIdx = cb.voice.bar.staff.track.index; drawTracks(); build(); return; }
      // Recién escrito desde el modelo: se queda lo que tocaste (no salta al golpe vacío que sigue).
      if (performance.now() - justWrote < 400) { stale = true; drawWrite(); arm.draw(); return; }
      if (stale || (cb && !byBeat.has(cb) && cb.notes.length) || (c.rev && c.rev() !== builtRev)) { stale = false; build(); } else if (c.api.playerState !== 1) showBeat(cb);
    }, 120);
  });

  const status = (t: string, bad = false) => { statusEl.textContent = t; statusEl.classList.toggle("bad", bad); };
  const expected = () => (waitingBeat ? waitingBeat.notes.filter((n) => !n.isTieDestination && !n.isDead).map((n) => n.realValue) : []);
  const noteName = (m: number) => ["Do", "Do♯", "Re", "Mi♭", "Mi", "Fa", "Fa♯", "Sol", "La♭", "La", "Si♭", "Si"][m % 12] + (Math.floor(m / 12) - 1);
  function heard(midis: number[]) {
    if (!waitingBeat || !ear) return;
    if (matches(expected(), midis, ear.kind)) {
      if (!firstTry) barClean = false;
      waited = waitingBeat; waitingBeat = null;
      status(firstTry ? "¡Bien!" : "Ahora sí");
      c.api.play();
    } else { firstTry = false; status(`Eso fue ${midis.map(noteName).join(" + ")}; toca ${expected().map(noteName).join(" + ")}`, true); }
  }
  function endBar() {
    if (barClean) speedOk(c.songId(), Number(speedIn.value) / 100);
    stats = recordBar(stats, curBar, barClean, Number(speedIn.value));
    saveStats(c.songId() ?? "sin-cancion", trackIdx, stats);
    drawLegend();
  }
  async function toggleWait() {
    if (ear) {
      if (curBar >= 0) endBar();
      ear.stop(); ear = null; waitingBeat = null; curBar = -1;
      c.api.changeTrackMute([c.score().tracks[trackIdx]], false);
      waitBtn.setAttribute("aria-pressed", "false"); status("");
      return;
    }
    if (mode === "drums" || mode === "none") { c.toast("El modo espera es para instrumentos con notas, no para percusión."); return; }
    const useMidi = "requestMIDIAccess" in navigator && confirm("¿Escucho por un instrumento MIDI conectado? (Aceptar = MIDI, Cancelar = micrófono)");
    try { ear = useMidi ? await listenMidi(heard) : await listenMic(heard); }
    catch (e) { c.toast((e as Error).message || "No pude usar el micrófono: revisa el permiso.", true); return; }
    // Tu parte no suena (la tocas tú); las demás pistas sí.
    c.api.changeTrackMute([c.score().tracks[trackIdx]], true);
    waitBtn.setAttribute("aria-pressed", "true");
    status(ear.kind === "mic" ? "Te escucho por el micrófono (una nota a la vez). Dale ▶." : "Te escucho por MIDI. Dale ▶.");
  }
  function progressLine() {
    const sc = c.score(), bars = sc.masterBars.map((_, i) => i);
    const sm = summarize(stats, bars);
    if (!Object.keys(stats).length) return h("span", { class: "learn-prog" }, "Progreso: usa «Espera» para medir qué compases ya te salen.");
    const span = weakSpan(sm.weak);
    return h("span", { class: "learn-prog" }, `Progreso: ${sm.mastered}/${sm.total} compases limpios a 100 %`,
      span ? h("button", { class: "linkbtn", onclick: () => { c.loopBars(span); c.toast(`Repaso en bucle: compases ${span.s + 1}–${span.e + 1}.`); } }, `Repasar ${span.s + 1}${span.e > span.s ? `–${span.e + 1}` : ""}`) : null);
  }

  /** Recorre toda la pista y mide cada postura. */
  async function review() {
    if (!steps.length) { c.toast("Esta pista todavía no tiene notas."); return; } if (mode === "drums") { c.toast("En percusión no hay dedos que medir. Ábrela en el Laboratorio para revisarla a ojo."); return; }
    revBtn.disabled = true; const list = steps, bad: { i: number; p: Problem[] }[] = [];
    try {
      const hands = mode === "inst" ? null : await handBones(); if (!panel || list !== steps) return;
      const fc = hands && (mode === "fret" || mode === "bow") ? fretChecker(mode === "bow" ? (inst as "violin") : fretKind, mode === "bow" ? 4 : fretS, fretN, hands, handSize) : null, kc = hands && mode === "keys" ? keyChecker(hands, handSize) : null;
      for (let i = 0; i < list.length; i++) {
        const b = list[i].b, n = byBeat.get(b) ?? []; let p: Problem[] = [];
        if (fc) { p = fc(n as Fingered[], bowOf.get(b)?.pos); if (mode === "bow" && !n.length) p = [{ kind: "fuera", text: "no se puede tocar en este instrumento" }]; } else if (kc) p = kc(n as KeyFingered[]); else if (mode === "inst") p = (instBeat.get(b) ?? []).filter((x) => !x.f).map((x) => ({ kind: "fuera", text: `${nameOf(x.p)} no tiene digitación en este instrumento` }));
        if (p.length) bad.push({ i, p }); if (i % 200 === 199) await new Promise((r) => setTimeout(r));
      }
    } catch { c.toast("No pude cargar la mano para medir.", true); return; } finally { revBtn.disabled = false; }
    if (!panel) return;
    const d = dialog("Revisión de la pista", "rev", h("p", { role: "status" }, bad.length ? `Revisé ${list.length} golpes: ${list.length - bad.length} bien y ${bad.length} con algo que ver. Toca uno para ir a él.` : `Revisé ${list.length} golpes: la mano llega bien a todos.`),
      h("p", { class: "lab-note" }, "Mido si cada yema llega a su nota y si los dedos no se enciman. Que la digitación sea cómoda lo decides tú."),
      h("div", null, ...bad.slice(0, 200).map(({ i, p }) => h("button", { class: "lab-bad", onclick: () => { d.close(); go(i); } }, h("b", null, `Compás ${list[i].b.voice.bar.index + 1}, golpe ${i + 1}`), h("br"), p.map((x) => x.text).join("; "))), bad.length > 200 ? h("p", null, `Y ${bad.length - 200} más.`) : null));
  }
  /** Guarda lo que se ve ahora para corregirlo. */
  function report() {
    const b = shown, tr = c.score().tracks[trackIdx], what = modelSel.hidden || modelSel.value === "auto" ? (inst ? INSTS[inst].name : mode === "keys" ? "Piano / teclado" : mode === "drums" ? "Percusión" : tr?.name || "Instrumento") : modelSel.selectedOptions[0]?.text ?? "Instrumento";
    const n = b ? byBeat.get(b) ?? [] : [], say = b ? b.notes.map((x) => nameOf(x.realValue)).join(" + ") : "sin nota";
    openReport({ what, detail: b ? `Compás ${b.voice.bar.index + 1}: ${mode === "drums" ? "golpe" : say}${n.some((x) => x.finger) ? ` · dedos ${n.map((x) => x.finger || "al aire").join(", ")}` : ""}` : "Sin nota marcada", image: stage.photo(), cloud: c.reports,
      data: { from: "aprender", mode, kind: solo ?? inst ?? (mode === "fret" ? fretKind : mode), notes: b && mode !== "drums" ? b.notes.map((x) => x.realValue) : drumsOf.get(b!) ?? [], fingers: n, pos: b ? bowOf.get(b)?.pos : undefined, view, camera: stage.orbit, handSize, lefty }, onSaved: () => c.toast("Reporte guardado. Los ves en Laboratorio → Reportes.") });
  }
  link = { get: () => ({ t: trackIdx, view, orbit: stage.orbit }), set: (x) => { if (x.t !== trackIdx && c.score().tracks[x.t]) { trackIdx = x.t; drawTracks(); build(); } linked = !!(x.view || x.orbit); if (x.view && mode !== "inst" && mode !== "drums") { view = x.view as View; stage.setView(view); drawViews(); } if (x.orbit) stage.setOrbit(x.orbit); } };
  teardown = () => {
    link = null; if (talks) voice?.calla();
    if (heatOn) c.heat?.(null);
    if (ear) { ear.stop(); ear = null; c.api.changeTrackMute([c.score().tracks[trackIdx]], false); }
    offBeats(); offState(); offPos(); offEdit(); clearTimeout(editT); atril.dispose();
    stage.dispose();
    removeEventListener("resize", refit); clearTimeout(fitT); clearTimeout(limpioT); clearTimeout(asomaT); removeEventListener("keydown", onEsc, true); wide = false; offNav?.();
    c.before.style.marginRight = "";
    panel?.remove(); panel = null; teardown = null;
    document.body.classList.remove("learn-on");
    window.dispatchEvent(new Event("resize"));
  };
  // Si el teléfono le quita la memoria al dibujo, se vuelve a armar solo, más ligero, en vez de quedarse en negro.
  stage.onLost = () => { if (!panel) return; const again = c, t = trackIdx; closeAprende(); again.toast("El dibujo se quedó sin memoria: lo armé de nuevo, más ligero."); setTimeout(() => { if (!isOpen()) openAprende({ ...again, track: () => t }); }, 300); };
  stage.setHands(handsOn);
  drawTracks();
  build();
  window.dispatchEvent(new Event("resize"));
  void shown;
}

/** Segundos desde el inicio hasta cada golpe, con los cambios de tempo de la partitura. */
function secondsOf(sc: at.model.Score): (b: Beat) => number {
  let t = 0, bpm = sc.tempo; const start: [number, number][] = sc.masterBars.map((mb) => { const a = mb.tempoAutomations[0]; if (a) bpm = a.value; const s: [number, number] = [t, bpm]; t += (mb.calculateDuration() / 960) * (60 / bpm); return s; });
  return (b) => { const [s, q] = start[b.voice.bar.index]; return s + (b.playbackStart / 960) * (60 / q); };
}
/** Técnica de una nota, para mostrarla junto al punto (y el bend, para correr el punto). */
function techOf(n: at.model.Note | undefined): { tech?: string; bend?: number; g?: Gesto } {
  if (!n) return {};
  if (n.isDead) return { tech: "×", g: gestoDe(n) };
  const parts: string[] = [];
  let bend = 0;
  if (n.hasBend && n.bendPoints?.length) {
    // Los bends de alphaTab van en cuartos de tono: 4 = un tono, 2 = medio.
    const v = Math.max(...n.bendPoints.map((p) => p.value)) / 4;
    bend = v;
    parts.push(`↑${v >= 1 ? (v % 1 ? `${Math.floor(v)}½` : String(v)) : "½"}`);
  }
  if (n.isPalmMute) parts.push("PM");
  if (n.harmonicType) parts.push("◇");
  if (n.slideOutType) parts.push("/");
  if (n.isHammerPullOrigin && n.hammerPullDestination) parts.push(n.hammerPullDestination.fret > n.fret ? "h" : "p");
  if (n.vibrato) parts.push("~");
  if (n.beat.tap) parts.unshift("T"); const g = gestoDe(n); return { ...(parts.length ? { tech: parts.slice(0, 2).join(" "), bend } : {}), ...(g ? { g } : {}) };
}
