import { ayuda } from "./ayuda";
import { JARANA } from "../sonido/propios";
import { GUIA, mano, quitar } from "./pistas";
import { mantener, menuAqui } from "./tarjeta";
import { acomoda, usar, type Usos } from "./usos";
// Hojas de pantalla completa: Tracks, Ajustes, menú del logo y diálogos.
import { drumNotes, fixName, kitHint, type KitHint } from "../score/kits";
import { callada } from "../player/canales";
import { anim, dragList, dragSheet, flip, morph, still } from "./mov";
import { partColor } from "./mapa";
import { vacio } from "./vacio";
import { historyList } from "./historial";
import { cardOf, clock, coverSvg, ORDERS, sortBy, type Order, type SongCard } from "./portada";
import { PATHS, startTour, type Path } from "./recorrido";
import { indexScore, loadIndex, putIndex } from "../practice/search";
import * as at from "@coderline/alphatab";
import { getLatency, setLatency, startCalibration } from "../player/latency";
import type { Editor } from "../editor/editor";
import type { Engine } from "../player/engine";
import type { KeyInput } from "../editor/keys";
import type { Cloud, LiveSession } from "../collab/cloud";
import { PAGE_LABEL } from "../collab/cloud";
import { localList, forgetSong, loadLocalDoc, saveLocalDoc, passwordProblem } from "../collab/cloud";
import type { ClaudeLibrary } from "../collab/claudeLib";
import { analysisOf, kindOf, fxMap, autoMap, fxChanges, fxAtBar, instrumentChanges, masterOf, drumKit, metaMap, trackJson, fromJson, type MasterFx, type NoteFx, type Op, type PluginRef, type TrackFx } from "../score/model";
import { Capacitor } from "@capacitor/core";
import { addVersion, deleteTrash, deleteVersion, libMeta, parseTags, pendingSince, setLibMeta, trash, trashList, versions, type LibMeta } from "../collab/vault";
import { WAM_CATALOG, PLUGIN_CATS, pluginName, publicPluginUrl } from "../player/wam";
import { wamList, savedVersion, downloadPlugins } from "../player/offlinePlugins";
import { FX_PRESETS, FX_SLIDERS, MASTER_PRESETS, MASTER_SLIDERS, pedalInfo, presetFx } from "../player/fxPresets";
import { GM_NAMES, PRESETS, STYLES, TUNINGS, gmName, isKeysProgram, keysPresetFor, presetById } from "../score/instruments";
import { commonGroups, groupsAt } from "../score/metrica";
import { planConvert } from "../score/convert";
import { textTab } from "../score/texttab";
import { STRUMS, type StrumPattern } from "../score/strum";
import { ordered } from "../score/clip";
import { mutedVoices } from "../player/voces";
import { staffOfVoice, voiceInStaff } from "../score/model";
import { mergeTargets, planGrandStaff, planMerge, planSplitPitch, planSplitVoices, subScore, usedVoices } from "../score/tracks";
import { pcName } from "../score/chords";
import { KEY_HELP } from "../editor/keys";
import { keymap, KEY_ACTIONS, label as keyLabel, fromEvent } from "../editor/keymap";
import { download, exportAudio, exportGp, exportMidi, exportParts, exportPdf, importFile } from "../export/exporters";
import { menuSheet, commandSheet } from "./menu";
import { filePick, h, icon, onLongPress } from "./dom";
import { APP_VERSION, ARTIFACT, TIENDA } from "../config";
import LEGAL from "../legal.json";
import type { Bank } from "../player/banks";

export interface AppCtx {
  /** Vuelve a dibujar (u oculta) el mapa de la canción. */
  showMap: () => void;
  tour: () => import("./recorrido").TourCtx;
  /** Nombre con el que se firman comentarios y propuestas. */
  who: () => string;
  ed: Editor; engine: Engine; keys: KeyInput; cloud: Cloud;
  claudeLib: ClaudeLibrary | null;
  addSong: (s: at.model.Score, toCloud?: boolean) => Promise<string>;
  setFx: (on: boolean) => Promise<void>;
  toast: (m: string, err?: boolean) => void;
  banks: Bank[];
  readonly bank: Bank;
  setBank: (id: string, onProgress?: (pct: number) => void) => Promise<void>;
  hasPack: (p: NonNullable<Bank["pack"]>) => Promise<boolean>;
  openSong: (id: string) => Promise<void>;
  newSong: (style: string, title: string, bars: number, cloud: boolean) => Promise<void>;
  /** `days`: enlace nuevo que vence en esos días (null: sin fecha). Sin `days`, usa el que ya esté activo. */
  shareSong: (role?: "edit" | "view", days?: number | null) => Promise<string | null>;
  /** Enciende (devuelve su enlace) o apaga la página de la canción. */
  pageLink: (on: boolean) => Promise<string | null>;
  /** Crea y muestra el enlace del pasaje que practicas. */
  practiceLink: () => Promise<void>;
  /** Tras quitar un enlace: cambia de canal en vivo y avisa a los demás. */
  checkLiveKey: () => Promise<void>;
  /** Se guardó o se borró una toma: se vuelven a marcar sus compases. */
  tomasChanged: () => void;
  /** Notas dudosas de la última toma: se ven en ámbar sobre la partitura (no se guardan con la canción). */
  setDoubts: (l: { t: number; v: number; b: number; i: number }[]) => void;
  /** Dibujo encima de la partitura; recibe dónde queda cada tiempo (null lo quita). */
  setOverlay: (f: ((at: (t: number, b: number, v: number, i: number) => { x: number; y: number; w: number; h: number } | null) => Element[]) | null) => void;
  /** Acorde fantasma sobre un compás (null lo quita). */
  setGhost: (g: { b: number; name: string; accept: () => void } | null) => void;
  doubts: () => { t: number; v: number; b: number; i: number }[];
  importScore: (s: at.model.Score, name?: string) => Promise<void>;
  refresh: () => void;
  /** Cierra la canción abierta (al cerrar sesión): guarda lo pendiente y deja el editor vacío. */
  unloadSong: () => Promise<void>;
  freezeTracks: (tracks: number[]) => Promise<void>;
  unfreeze: () => void;
  readonly frozen: number[];
  readonly freezing: boolean;
  saveNow: () => Promise<void>;
  prefs: Record<string, unknown>;
  savePrefs: () => void;
  readonly songId: string | null;
  readonly isCloud: boolean;
  readonly live: LiveSession | null;
  /** Permiso sobre la canción abierta de la nube (migración 005): dueño, editar o solo ver. */
  readonly cloudAccess: "owner" | "edit" | "view" | undefined;
  /** Abre o cierra Aprender (instrumento en 3D) sobre la canción abierta. */
  learn: (track?: number) => void;
  /** Galería de instrumentos en 3D. */
  gallery: () => void;
}

const groupBy = <T,>(xs: T[], k: (x: T) => string) => xs.reduce((m, x) => { (m[k(x)] ??= []).push(x); return m; }, {} as Record<string, T[]>);
/** Lista de sonidos: kits para batería; para lo demás, los 128 del banco (con nombres en español). */
function soundSelect(drums: boolean, cur: number, label: string, latin = false, propios = false) {
  // Una opción por programa: «Batería estándar» y «Percusión latina» usan el mismo (0) y antes el navegador
  // marcaba la última, así que toda batería estándar se veía como «Percusión latina». Ahora salen las dos y
  // se marca según lo que toca la pista (`latin`): congas, timbal y demás están en el kit 0.
  if (drums) {
    const kits = PRESETS.filter((p) => p.kind === "drums"), on = kits.find((p) => p.program === cur && (cur !== 0 || (p.id === "latin") === latin)) ?? kits[0];
    return h("select", { "aria-label": label }, kits.map((p) => h("option", { value: p.program, selected: p === on }, p.id === "latin" ? "Percusión latina (congas, timbal, güiro…)" : p.name)));
  }
  const own = h("optgroup", { label: "De aquí" }, h("option", { value: JARANA, selected: cur === JARANA }, gmName(JARANA))), groups = ["Pianos", "Percusión afinada", "Órganos y acordeón", "Guitarras", "Bajos", "Cuerdas", "Ensambles y voces", "Metales", "Saxofones y dobles cañas", "Flautas", "Sintetizador (lead)", "Sintetizador (pad)", "Sintetizador (efectos)", "Étnicos", "Percusión", "Efectos de sonido"];
  return h("select", { "aria-label": label }, propios ? own : null, groups.map((g, k) => h("optgroup", { label: g }, GM_NAMES.slice(k * 8, k * 8 + 8).map((n, j) => h("option", { value: k * 8 + j, selected: k * 8 + j === cur }, n)))));
}
function presetOptions(sel?: string) {
  return Object.entries(groupBy(PRESETS, (p) => p.group)).map(([g, ps]) =>
    h("optgroup", { label: g }, ps.map((p) => h("option", { value: p.id, selected: p.id === sel }, p.name))));
}

/** Datos para una hoja de cifrado: acordes del análisis (o los escritos en la partitura), secciones y medida. */
function songChartData(sc: at.model.Score) {
  const mbs = sc.masterBars;
  const an = analysisOf(sc), num = mbs[0]?.timeSignatureNumerator || 4;
  const chords: [number, number, string][] = an ? an.chords.map(([b, beat, name]) => [b, beat / (an.meter || num), name] as [number, number, string]) : [];
  if (!chords.length) {
    // Sin análisis: los nombres de acorde escritos en la partitura (primera pista que tenga).
    for (const tr of sc.tracks) {
      for (const st of tr.staves) for (const bar of st.bars) {
        const dur = mbs[bar.index]?.calculateDuration() || 1;
        for (const v of bar.voices) for (const bt of v.beats) if (bt.chord?.name) chords.push([bar.index, bt.playbackStart / dur, bt.chord.name]);
      }
      if (chords.length) break;
    }
  }
  const secs = an?.sections.length ? an.sections.map((x) => ({ b0: x.b0, b1: x.b1, name: x.name || x.label }))
    : mbs.map((mb, i) => (mb.section ? { b0: i, b1: i, name: mb.section.text || mb.section.marker } : null)).filter((x): x is { b0: number; b1: number; name: string } => !!x)
      .map((x, i, a) => ({ ...x, b1: (a[i + 1]?.b0 ?? mbs.length) - 1 }));
  return { title: sc.title, artist: sc.artist, tempo: an?.tempo || sc.tempo, meter: `${num}/${mbs[0]?.timeSignatureDenominator || 4}`, key: an?.key ?? "", chords, sections: secs, bars: mbs.length };
}

/** Íconos de línea del sistema Atril (trazo, sin relleno). */
const ICO: Record<string, string> = {
  ear: "M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0M10 9a2 2 0 0 1 4 0",
  idea: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
  chev: "M9 6l6 6-6 6", pen: "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16z", play: "M7 4l12 8-12 8z", plus: "M12 5v14M5 12h14",
  lines: "M3 6h18M3 10h18M3 14h18M3 18h18", mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  guitar: "M20 4l-6.5 6.5M18 3l3 3M13 9.5c-1.6-1-3.2-.6-4 .6-.6 1-1.5 1.3-2.6 1.5C4.300 12 3 13.600 3 15.700 3 18.700 5.300 21 8.300 21c2.100 0 3.700-1.300 4.100-3.400.2-1.100.5-2 1.500-2.600 1.200-.8 1.600-2.400.6-4M8.500 14.300l1.200 1.200",
  hand: "M4 16l9-9 4 4-9 9H4zM14 6l2-2 4 4-2 2", wave: "M3 12h2l3-7 4 14 3-9 2 4h4", shelf: "M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z",
  in: "M12 3v12M7 10l5 5 5-5M4 20h16", gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1",
  help: "M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4M12 18h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", doc: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6",
  tracks: "M4 6h10M4 12h16M4 18h12M18 4v4M16 16v4", dots: "M5 12h.01M12 12h.01M19 12h.01", back: "M15 6l-6 6 6 6", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5",
  sliders: "M4 6h9M17 6h3M4 18h3M11 18h9M4 12h13M21 12h-1M15 4v4M9 16v4M17 10v4",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-5-5.9", home: "M4 11l8-7 8 7v9H4z",
};
export function ico(name: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.classList.add("ico");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", ICO[name] ?? "");
  svg.append(p);
  return svg;
}
const latencyLabel = () => { const ms = getLatency(); return ms ? `ajuste de ${ms} ms` : "sin ajuste"; };
const desk = matchMedia("(min-width: 1024px) and (min-height: 560px)");
export class Sheets {
  private _el: HTMLElement | null = null;
  private get el(): HTMLElement | null { return this._el; }
  private set el(v: HTMLElement | null) { this._el = v; document.body.classList.toggle("docked", !!v?.classList.contains("dock")); }
  /** Ventanas anteriores (para «Atrás»): se guardan tal cual estaban (campos, desplazamiento). */
  private stack: { el: HTMLElement; rebuild?: () => void }[] = [];
  /** Ventana que se está construyendo ahora (la pone el envoltorio de abajo) y si se está regresando. */
  private building: (() => void) | null = null;
  private backing = false;
  constructor(readonly c: AppCtx) {
    // Las ventanas que muestran datos que cambian (pistas, ajustes, menú, inicio) se vuelven a armar al
    // regresar a ellas; las demás se restauran como estaban (así no se pierde, por ejemplo, el audio elegido).
    const REBUILD = new Set(["tracks", "sets", "menu", "home", "library", "sectionsSheet", "commentsSheet", "proposalsSheet", "banks", "versionsSheet", "trashSheet"]);
    return new Proxy(this, {
      get: (t, k, r) => {
        const v = Reflect.get(t, k, r);
        if (typeof v !== "function" || typeof k !== "string" || !REBUILD.has(k)) return v;
        return (...args: unknown[]) => {
          const prev = t.building;
          t.building = () => (r as Sheets)[k as "tracks"](...(args as []));
          try {
            const out = v.apply(r, args);
            if (out instanceof Promise) return out.finally(() => { if (t.building && t.building !== prev) t.building = prev; });
            t.building = prev;
            return out;
          } catch (e) { t.building = prev; throw e; }
        };
      },
    });
  }

  /** Mientras estás en Inicio, cerrar una ventana te regresa a Inicio (no a una hoja vacía). */
  private homeMode = false;
  /** La partitura está a la vista, sin ventanas encima. */
  get free() { return !this.homeMode && (!this.el || this.el.classList.contains("dock")); }
  onFree: () => void = () => {};
  /** Cuántos pasos de «Atrás» hay antes de llegar a Inicio (el editor cuenta como uno). */
  navDepth() {
    if (this.el?.classList.contains("gate") && !this.el.classList.contains("home")) return 0;
    const open = (this.el ? 1 : 0) + this.stack.length;
    return this.homeMode ? Math.max(0, open - 1) : 1 + open;
  }
  /** Botón Atrás del teléfono: la ventana anterior, o Inicio desde el editor. */
  navBack() {
    if (this.el && !this.el.classList.contains("home")) this.back();
    else if (!this.homeMode) this.home();
  }
  leaveHome() { this.onFree(); if (this.homeMode) { this.homeMode = false; this.el?.remove(); this.el = null; this.stack = []; } }
  /** Regresa a la ventana anterior. */
  back() {
    const prev = this.stack.pop();
    if (!prev) { this.close(); return; }
    this.el?.remove(); this.el = null;
    if (prev.rebuild) {
      this.backing = true;
      try { prev.rebuild(); } catch { this.el = null; } finally { this.backing = false; }
      if (this.el) return;
    }
    this.el = prev.el;
    document.body.append(prev.el);
    const h2 = prev.el.querySelector("h2") as HTMLElement | null;
    requestAnimationFrame(() => h2?.focus({ preventScroll: true }));
    this.c.refresh();
  }
  /** Se va deslizándose. La ventana de verdad se quita en el acto (hay grabadoras y vistas que se apagan al salir de la
   *  página); lo que se mueve es una copia sin vida. */
  private leave(el: HTMLElement | null) {
    if (!el) return; const y = el.querySelector(".body")?.scrollTop ?? 0, ghost = !el.querySelector(".card") || still() || el.classList.contains("gate") ? null : (el.cloneNode(true) as HTMLElement), side = desk.matches && (el.classList.contains("left") ? "translateX(-100%)" : el.classList.contains("right") || el.classList.contains("dock") ? "translateX(100%)" : ""); el.remove(); if (!ghost) return;
    for (const a of ["role", "aria-label", "aria-modal"]) ghost.removeAttribute(a); ghost.setAttribute("aria-hidden", "true"); ghost.inert = true; ghost.classList.add("leaving"); for (const x of ghost.querySelectorAll("[id]")) x.removeAttribute("id"); const card = ghost.querySelector<HTMLElement>(".card")!; card.classList.add("noanim"); document.body.append(ghost); ghost.querySelector(".body")!.scrollTop = y;
    void anim(ghost, { opacity: [1, 0] }, 160); void anim(card, { transform: ["none", side || "translateY(40%)"] }, 160, "ease-in").then(() => ghost.remove());
  }
  close() {
    this.stack = [];
    if (this.homeMode && !this.el?.classList.contains("home")) { this.home(); return; }
    this.leave(this.el); this.el = null; this.c.refresh();
    const r = this.returnFocus; this.returnFocus = null;
    if (r && r.isConnected && r.id !== "kbd") r.focus({ preventScroll: true });
  }
  /** La ventana acoplada se entera de que el cursor cambió de compás, de pista o de selección. */
  private follow: { el: HTMLElement; fn: () => void } | null = null;
  private followT = 0; private followKey = "";
  private posKey() { const { cursor: c, sel, score } = this.c.ed; return `${c.t}:${c.b}:${score.masterBars.length}:${sel ? `${sel.a.b}-${sel.z.b}` : ""}`; }
  onCursor(fn: () => void) { if (this.el?.classList.contains("dock")) { this.follow = { el: this.el, fn }; this.followKey = this.posKey(); } }
  cursorMoved() {
    if (!this.follow || this.follow.el !== this.el) return;
    clearTimeout(this.followT);
    this.followT = window.setTimeout(() => {
      const f = this.follow, k = this.posKey();
      if (!f || f.el !== this.el || k === this.followKey) return;
      this.followKey = k; f.fn();
    }, 160);
  }
  /** Cierra la ventana acoplada (al abrir Aprender o al volver a escribir). */
  closeDock() { if (!this.el?.classList.contains("dock")) return false; this.close(); return true; }
  /** `dock`: junto a la partitura (a la derecha en la computadora, abajo en el teléfono); se puede seguir escribiendo. */
  private open(title: string, side: "left" | "right" | "full" | "gate" | "dock", ...content: (HTMLElement | null)[]) {
    if (side === "dock" && this.homeMode) side = "full";
    const docked = side === "dock", redraw = docked && this.el?.classList.contains("dock") && this.el.getAttribute("aria-label") === title;
    const keepY = redraw ? this.el?.querySelector(".body")?.scrollTop ?? 0 : 0;
    // Abrir una ventana desde otra la guarda para poder regresar (salvo que sea la misma ventana
    // redibujándose, o que se esté regresando).
    const prevEl = this.el;
    if (prevEl && !this.backing && side !== "gate") {
      const same = prevEl.getAttribute("aria-label") === title;
      // El buscador es solo un camino: regresar desde lo que encontró no vuelve a él.
      if (!same && !prevEl.querySelector("#cmd-q")) { this.stack.push({ el: prevEl, rebuild: (prevEl as HTMLElement & { _rebuild?: () => void })._rebuild }); if (this.stack.length > 12) this.stack.shift(); }
    }
    if (side === "gate" || docked) this.stack = [];
    quitar();
    prevEl?.remove();
    if (!redraw) this.c.keys.blur();
    const ay = side === "gate" ? null : ayuda(title), body = h("div", { class: "body" }, ay?.box ?? null, ...content);
    const closable = side !== "gate";
    const prevTitle = this.stack.length ? this.stack[this.stack.length - 1].el.getAttribute("aria-label") ?? "" : "";
    const backBtn = this.stack.length ? h("button", { class: "backbtn", "aria-label": `Atrás: ${prevTitle}`, title: `Regresar a ${prevTitle} (Esc)`, onclick: () => this.back() }, icon("back", 18), h("span", null, prevTitle === "MusicFees" ? "Menú" : prevTitle)) : null;
    const card = h("div", { class: "card" },
      h("header", null, backBtn, h("h2", null, title), ay?.btn ?? null, closable ? h("button", { class: "ibtn", "aria-label": "Cerrar todo", title: "Cerrar", onclick: () => this.close() }, icon("close", 20)) : null),
      body);
    this.el = h("div", { class: `sheet ${side === "gate" ? "full gate" : side}`, role: docked ? "region" : "dialog", "aria-modal": docked ? null : "true", "aria-label": title, onclick: (e: Event) => { if (closable && e.target === this.el) this.close(); } }, card);
    if (this.building) (this.el as HTMLElement & { _rebuild?: () => void })._rebuild = this.building;
    // Teclado: Esc cierra, Tab da vueltas dentro de la hoja y el foco empieza en el título
    // (no en un campo: en el teléfono eso abriría el teclado sin pedirlo).
    const sheet = this.el;
    // Si el botón con el foco se redibujó, el foco cae en la página y la ventana ya no oía Esc ni Tab: se le regresa.
    if (!this.lost) { this.lost = true; document.addEventListener("keydown", (e) => { const el = this.el; if (!el || el.classList.contains("dock") || document.activeElement !== document.body || document.querySelector("dialog[open]") || !["Escape", "Tab"].includes(e.key)) return; const t = el.querySelector<HTMLElement>("h2"); if (!t) return; t.focus({ preventScroll: true }); if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); t.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); } }, true); }
    sheet.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape" && closable) { e.preventDefault(); if (this.stack.length) this.back(); else this.close(); return; }
      if (e.key !== "Tab" || docked) return;
      const f = [...sheet.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href],[tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled") && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    if (!this.returnFocus) this.returnFocus = document.activeElement as HTMLElement | null;
    document.body.append(sheet);
    const h2 = card.querySelector("h2") as HTMLElement;
    h2.tabIndex = -1;
    if (closable && !desk.matches) this.grip(sheet, card, docked, title);
    if (redraw) { card.classList.add("noanim"); body.scrollTop = keepY; }
    else requestAnimationFrame(() => { if (!card.contains(document.activeElement)) h2.focus({ preventScroll: true }); });
    // Una ventana larga de solo texto también se recorre con el teclado.
    requestAnimationFrame(() => { if (body.scrollHeight > body.clientHeight + 4 && !body.querySelector("button,input,select,textarea,a[href],[tabindex='0'],summary")) body.tabIndex = 0; });
    // Acoplada: tocar un botón no se queda con el foco, así el teclado sigue escribiendo en la partitura.
    if (docked) card.addEventListener("mousedown", (e) => { if (!(e.target as HTMLElement).closest("input,select,textarea,label,summary")) e.preventDefault(); });
    return body;
  }
  /** Teléfono: la ventana se arrastra por su encabezado entre alturas, y se cierra deslizándola. */
  private dockH = 0;
  private lost = false;
  private grip(sheet: HTMLElement, card: HTMLElement, docked: boolean, title: string) {
    const head = card.querySelector("header")!, root = document.documentElement.style, bar = h("button", { class: "grip", "aria-label": `Altura de ${title}`, title: "Arrastra para cambiar la altura; toca para alternar" }), max = () => (docked ? innerHeight - document.querySelector<HTMLElement>(".tools")!.offsetHeight - 120 : innerHeight - 8); head.prepend(bar);
    const set = (px: number, live: boolean) => {
      if (docked) { this.dockH = px; const from = card.offsetHeight; root.setProperty("--dock-px", `${px}px`); document.body.classList.add("dock-sized"); if (!live) { void anim(card, { height: [`${from}px`, `${px}px`] }, 200); window.dispatchEvent(new Event("resize")); } return; }
      const top = Math.max(8, innerHeight - px), was = card.getBoundingClientRect().top; card.style.marginTop = `${top}px`; card.style.animation = "none"; if (!live) void anim(card, { transform: [`translateY(${was - top}px)`, "none"] }, 200);
    };
    const heights = docked ? [0.3, 0.55, 1] : [0.5, 1], size = () => card.offsetHeight; if (docked && this.dockH) root.setProperty("--dock-px", `${Math.min(this.dockH, max())}px`);
    dragSheet(head, { size, max, heights, set, close: () => { if (this.stack.length) this.back(); else this.close(); } });
    bar.onclick = () => { const h0 = size(), stops = heights.map((k) => k * max()), i = stops.findIndex((x) => x > h0 + 8); set(stops[i < 0 ? 0 : i], false); }; void sheet;
  }
  private returnFocus: HTMLElement | null = null;
  private ops(ops: Op[]) { this.c.ed.commit(ops); }

  // ---------- Tracks: pistas y mezclador ----------
  tracks() {
    const { ed, engine } = this.c;
    const list = h("div", { class: "trlist" });
    const render = () => {
      list.replaceChildren();
      ed.score.tracks.forEach((tr, i) => {
        const kind = kindOf(tr), pi = tr.playbackInfo;
        const colors = ["#e5484d", "#f2a33a", "#46c37b", "#4a8cf0", "#9b5de5", "#e76f51", "#2a9d8f", "#d45d9c"];
        const vol = h("input", { type: "range", min: 0, max: 16, value: pi.volume, "aria-label": `Volumen de ${tr.name}` });
        const pan = h("input", { type: "range", min: 0, max: 16, value: pi.balance, "aria-label": `Paneo de ${tr.name}` });
        vol.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "volume", val: Number(vol.value) }]);
        pan.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "balance", val: Number(pan.value) }]);
        vol.oninput = pan.oninput = () => engine.previewMix(tr, Number(vol.value), Number(pan.value));
        const mute = h("button", { class: "ibtn", "aria-label": "Silenciar", "aria-pressed": pi.isMute, onclick: () => { this.ops([{ k: "trackProp", t: i, prop: "mute", val: !pi.isMute }]); engine.syncMix(ed.score); render(); } }, icon("mute", 18));
        const solo = h("button", { class: "ibtn solo", "aria-label": "Solo", "aria-pressed": pi.isSolo, onclick: () => { this.ops([{ k: "trackProp", t: i, prop: "solo", val: !pi.isSolo }]); engine.syncMix(ed.score); render(); } }, icon("solo", 18));
        const del = h("button", { class: "ibtn", "aria-label": `Borrar ${tr.name}` }, icon("trash", 18));
        del.onclick = () => {
          if (ed.score.tracks.length <= 1) { this.c.toast("La canción necesita al menos una pista."); return; }
          if (del.dataset.armed) { this.ops([{ k: "trackDel", t: i }]); if (ed.cursor.t >= ed.score.tracks.length) ed.selectTrack(ed.score.tracks.length - 1); render(); return; }
          del.dataset.armed = "1"; del.style.background = "#e5484d"; this.c.toast("Toca otra vez para borrar la pista.");
          setTimeout(() => { delete del.dataset.armed; del.style.background = ""; }, 3000);
        };
        const meta = metaMap(ed.score)[i] ?? {};
        const row = h("div", { "data-k": `t${i}`, class: `tr pista${i === ed.cursor.t ? " on" : ""}${meta.locked ? " locked" : ""}`, title: "Mantén presionada para ver todas las opciones" },
          h("span", { class: "stripe", style: `background:${meta.color ?? colors[i % colors.length]}` }),
          h("span", { class: "ic asa", title: "Arrastra para mover la pista" }, icon(kind === "drums" ? "drum" : kind === "notation" ? "piano" : "guitar", 22)),
          h("button", { class: "nm", style: "background:none;border:0;text-align:left;padding:0", onclick: () => { ed.selectTrack(i); this.close(); } },
            h("b", null, `${i + 1}  ${tr.name}${meta.locked ? " 🔒" : ""}${this.c.frozen.includes(i) ? " ❄" : ""}`), h("small", null, (kind === "drums" ? PRESETS.find((p) => p.program === (drumKit(ed.score, i) ?? 0) && p.kind === "drums")?.name : PRESETS.find((p) => p.program === pi.program && (p.bank ?? 0) === pi.bank && p.kind === kind)?.name) ?? gmName(pi.program))),
          h("span", { class: "acts" },
            h("button", { class: "ibtn", "aria-label": "Ver esta pista", "aria-pressed": ed.renderTracks().includes(i), onclick: () => { ed.selectTrack(i); this.close(); } }, icon("eye", 18)),
            h("button", { class: "ibtn b3d", "aria-label": `Ver ${tr.name} en 3D`, title: "Ver en 3D", onclick: () => { this.close(); this.c.learn(i); } }, "3D"),
            mute, solo),
          h("div", { class: "mix" }, h("span", null, "Vol."), vol, h("span", null, "Pan"), pan),
          h("div", { class: "inline", style: "grid-column:3/5" },
            h("button", { class: "ibtn", "aria-label": "Subir", disabled: i === 0, onclick: () => { this.ops([{ k: "trackMove", t: i, to: i - 1 }]); render(); } }, icon("up", 18)),
            h("button", { class: "ibtn", "aria-label": "Bajar", disabled: i === ed.score.tracks.length - 1, onclick: () => { this.ops([{ k: "trackMove", t: i, to: i + 1 }]); render(); } }, icon("down", 18)),
            del,
            h("button", { class: "ibtn", "aria-label": `Más opciones de ${tr.name}`, onclick: () => this.trackMenu(i) }, "⋯")));
        onLongPress(row, () => this.trackMenu(i));
        list.append(row);
      });
    };
    render();
    dragList(list, { axis: "y", item: ".pista", handle: ".asa", onDrop: (a, b) => { this.ops([{ k: "trackMove", t: a, to: b }]); render(); } });
    const sel = h("select", { "aria-label": "Instrumento de la nueva pista" }, presetOptions("piano"));
    const master = h("input", { type: "range", min: 0, max: 100, value: Math.round(engine.master * 100), "aria-label": "Volumen general" });
    master.oninput = () => (engine.master = Number(master.value) / 100);
    this.open("Pistas", "left", list,
      h("div", { class: "sec" }, h("h3", null, "Agregar pista"),
        h("div", { class: "inline" }, sel, h("button", { class: "primary", onclick: () => {
          const p = presetById(sel.value)!;
          this.ops([{ k: "trackAdd", preset: p.id, name: p.name }]);
          ed.selectTrack(ed.score.tracks.length - 1);
          render();
        } }, "+ Agregar")),
        (() => {
          let clip: { name: string; from: string; json: string } | null = null;
          try { clip = JSON.parse(localStorage.getItem("mf:trackclip") || "null"); } catch { /* nada */ }
          return clip ? h("button", { class: "ghost", onclick: () => { this.ops([{ k: "trackPaste", json: clip!.json, name: clip!.name }]); ed.selectTrack(ed.score.tracks.length - 1); this.c.toast(`«${clip!.name}» (de ${clip!.from || "otra canción"}) se pegó como pista nueva.`); render(); } }, `Pegar pista copiada: ${clip.name}`) : null;
        })()),
      h("div", { class: "sec" }, h("h3", null, "Mezcla y efectos"), h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => void this.sonido("cuarto") }, "Mezcla en un cuarto"), h("button", { class: "ghost", onclick: () => void this.sonido("cambios") }, "Cambios dibujados"), h("button", { class: "ghost", onclick: () => void this.sonido("pedalera") }, "Pedalera"))),
      this.freezeSection(),
      h("div", { class: "sec" }, h("h3", null, "Master"), h("div", { class: "field" }, h("label", null, "Volumen general"), master)),
      h("p", { class: "note" }, "Mantén presionada una pista (o toca ⋯) para duplicarla, transponerla, cambiar su afinación, bloquearla, darle color o copiarla a otra canción."));
  }

  /** Congelar pistas: la forma de que 10 pistas con muchos efectos suenen fluidas en el teléfono. */
  private freezeSection() {
    const { ed } = this.c;
    const fr = new Set(this.c.frozen), n = ed.score.tracks.length;
    const others = ed.score.tracks.map((t) => t.index).filter((t) => t !== ed.cursor.t);
    const go = (list: number[]) => async () => { this.close(); await this.c.freezeTracks(list); };
    return h("div", { class: "sec" }, h("h3", null, "Fluidez: congelar pistas"),
      h("p", { class: "note" }, fr.size
        ? `❄ Congeladas: ${[...fr].map((t) => ed.score.tracks[t]?.name ?? t + 1).join(", ")}. Suenan desde su audio ya procesado; el teléfono solo calcula las demás. Si editas una congelada, vuelve a sonar en vivo sola.`
        : "Congelar procesa una vez cada pista con todos sus efectos (como grabarla) y la toca como audio: suena igual y casi no gasta procesador. Ideal con muchas pistas y cadenas de efectos. Tarda un poco al congelar."),
      h("div", { class: "inline", style: "flex-wrap:wrap" },
        // Con una sola pista «todas menos esta» no congela nada: no se muestra.
        n > 1 ? h("button", { class: "primary", disabled: this.c.freezing, onclick: go(others) }, `Congelar todas menos «${ed.track.name}»`) : null,
        h("button", { class: "ghost", disabled: this.c.freezing, onclick: go(ed.score.tracks.map((t) => t.index)) }, "Congelar todas"),
        fr.size ? h("button", { class: "ghost", onclick: () => { this.c.unfreeze(); this.close(); this.c.toast("Todas las pistas suenan en vivo otra vez."); } }, "Descongelar") : null));
  }

  // ---------- menú de pista (mantener presionada) ----------
  /** Pasa una pista escrita como guitarra a teclado: partitura de piano (dos manos si el teclado las usa). */
  toKeys(i: number) {
    const { ed } = this.c;
    const tr = ed.score.tracks[i];
    if (!tr) return;
    if (tr.staves.length > 1) this.ops(planGrandStaff(ed.score, i, false).ops);
    const id = keysPresetFor(tr.playbackInfo.program);
    const r = planConvert(ed.score, i, id, true);
    if (r.error) { this.c.toast(r.error, true); return; }
    this.ops(r.ops);
    if (presetById(id)?.grand) this.ops(planGrandStaff(ed.score, i, true).ops);
    ed.selectTrack(i);
    this.c.toast(`«${ed.score.tracks[i].name}» ahora está escrita como teclado (${presetById(id)?.name}), con el mismo sonido. Deshacer lo regresa.`);
  }
  /** Abre el menú de la pista en «Qué voces suenan»; con una sola voz no hay qué callar. */
  voicesOf(i: number) {
    this.trackMenu(i); const el = document.querySelector<HTMLElement>(".sheet [data-voz]");
    if (el) el.scrollIntoView({ block: "center" }); else { this.close(); this.c.toast(`«${this.c.ed.score.tracks[i].name}» tiene una sola voz con notas. Para callarla entera, usa el mezclador.`); }
  }
  trackMenu(i: number) {
    const { ed } = this.c;
    const tr = ed.score.tracks[i];
    if (!tr) return;
    const kind = kindOf(tr), st = tr.staves[0], meta = metaMap(ed.score)[i] ?? {};
    const again = () => this.trackMenu(Math.min(i, ed.score.tracks.length - 1));
    const act = (label: string, sub: string, fn: () => void, danger = false) => h("button", { class: danger ? "danger" : "", onclick: fn }, label, sub ? h("small", null, sub) : null);
    const name = h("input", { type: "text", value: tr.name, "aria-label": "Nombre de la pista" });
    name.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "name", val: name.value }]);
    const COLORS = ["#e5484d", "#f2a33a", "#e9d44c", "#46c37b", "#2a9d8f", "#4a8cf0", "#9b5de5", "#d45d9c", "#8d8f99"];
    const swatches = h("div", { class: "swatches" }, COLORS.map((c) => h("button", { class: "sw", style: `background:${c}`, "aria-label": `Color ${c}`, "aria-pressed": meta.color === c, onclick: () => { this.ops([{ k: "trackMeta", t: i, meta: { color: c } }]); again(); } })));
    // Pistas que suenan a teclado pero vienen escritas como guitarra (Guitar Pro las guarda así a veces).
    const keysFix = kind === "tab" && isKeysProgram(tr.playbackInfo.program)
      ? h("div", { class: "sec warnsec" }, h("h3", null, "¿Es un teclado?"),
        h("p", { class: "note" }, `«${tr.name}» suena a teclado pero está escrita como guitarra (con cuerdas y tablatura). Pásala a teclado para verla en partitura de piano con dos manos, tocarla con el teclado de la app y verla en Aprender como piano. Sigue sonando igual.`),
        h("button", { class: "primary", onclick: () => { this.toKeys(i); this.close(); } }, "Pasar a teclado"))
      : null;
    const sections: HTMLElement[] = [
      ...(keysFix ? [keysFix] : []),
      h("div", { class: "sec" }, h("h3", null, "Nombre y color"), name, swatches),
      h("div", { class: "sec" }, h("h3", null, "Pista"), h("div", { class: "menu-grid" },
        act("Duplicar pista", "Con notas, sonido y efectos", () => { this.ops([{ k: "trackDup", t: i }]); ed.selectTrack(i + 1); this.c.toast(`Se duplicó «${tr.name}».`); this.close(); }),
        act("Duplicar vacía", "Mismo instrumento y afinación, sin notas", () => { this.ops([{ k: "trackDup", t: i, empty: true }]); ed.selectTrack(i + 1); this.c.toast("Pista nueva lista para escribir."); this.close(); }),
        act("Subir", "", () => { if (i > 0) { this.ops([{ k: "trackMove", t: i, to: i - 1 }]); this.trackMenu(i - 1); } }),
        act("Bajar", "", () => { if (i < ed.score.tracks.length - 1) { this.ops([{ k: "trackMove", t: i, to: i + 1 }]); this.trackMenu(i + 1); } }),
        act(meta.locked ? "Desbloquear" : "Bloquear", meta.locked ? "Permite editar sus notas" : "Evita cambiar sus notas por accidente", () => { this.ops([{ k: "trackMeta", t: i, meta: { locked: !meta.locked } }]); again(); }),
        act("Copiar para otra canción", "Luego abre la otra canción y pégala", () => {
          try { localStorage.setItem("mf:trackclip", JSON.stringify({ name: tr.name, from: ed.score.title, json: trackJson(ed.score, i) })); this.c.toast(`«${tr.name}» copiada. Ábrela en otra canción con «Pegar pista copiada».`); }
          catch { this.c.toast("No hay espacio para copiar esta pista.", true); }
        }),
        act("Propiedades y efectos", "Sonido, kit, volumen, efectos, plugins", () => { ed.selectTrack(i); this.sets("track"); }),
        act("Borrar pista", "", () => { if (ed.score.tracks.length <= 1) { this.c.toast("La canción necesita al menos una pista."); return; } this.ops([{ k: "trackDel", t: i }]); if (ed.cursor.t >= ed.score.tracks.length) ed.selectTrack(ed.score.tracks.length - 1); this.c.toast(`Se borró «${tr.name}». Deshacer la regresa.`); this.close(); }, true))),
    ];
    // Callar una voz (o una mano) sin borrarla
    {
      const off = mutedVoices(ed.score, i), two = tr.staves.length > 1;
      const has = (v: number) => !!tr.staves[staffOfVoice(v)]?.bars.some((b) => b.voices[voiceInStaff(v)]?.beats.some((x) => x.notes.length));
      const all = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => off.includes(v) || has(v));
      if (all.length > 1 || off.length) sections.push(h("div", { class: "sec" }, h("h3", null, "Qué voces suenan"),
        h("div", { class: "inline", role: "group", "aria-label": "Voces que suenan" }, all.map((v) => {
          const on = !off.includes(v), name = `${two ? (staffOfVoice(v) ? "Izquierda, voz " : "Derecha, voz ") : "Voz "}${voiceInStaff(v) + 1}`;
          return h("button", { class: "ghost", "data-voz": v, "aria-pressed": on, onclick: () => {
            this.ops([{ k: "trackMeta", t: i, meta: { mudas: on ? [...off, v] : off.filter((x) => x !== v) } }]); again();
            this.c.toast(`${name}: ${on ? "callada. Se ve igual, pero no suena ni sale en el audio" : "vuelve a sonar"}.${this.c.engine.playing ? " Se oye al volver a dar play." : ""}`);
          } }, `${name}: ${on ? "suena" : "callada"}`);
        })),
        h("p", { class: "note" }, "Sirve para practicar una parte contra la otra. Los archivos MIDI y Guitar Pro llevan todas las voces.")));
    }
    // Fusionar, dividir y exportar solo esta pista
    {
      const targets = mergeTargets(ed.score, i);
      const into = h("select", { "aria-label": "Fusionar con" }, targets.map((t) => h("option", { value: t }, `${t + 1}. ${ed.score.tracks[t].name}`)));
      const voices = usedVoices(ed.score, i);
      sections.push(h("div", { class: "sec" }, h("h3", null, "Fusionar, dividir y exportar"),
        targets.length ? h("div", { class: "inline" }, h("span", null, "Fusionar con"), into, h("button", { class: "ghost", onclick: () => {
          const to = Number(into.value), { ops, error } = planMerge(ed.score, i, to);
          if (error) { this.c.toast(error, true); return; }
          const name = ed.score.tracks[to].name;
          this.ops(ops); ed.selectTrack(to > i ? to - 1 : to);
          this.c.toast(`«${tr.name}» quedó dentro de «${name}», en sus propias voces. Deshacer la separa.`); this.close();
        } }, "Fusionar")) : h("p", { class: "note" }, "No hay otra pista del mismo tipo para fusionar."),
        h("div", { class: "menu-grid" },
          voices.some((v) => v > 0) ? act("Separar voces en pistas", `Voces ${voices.filter((v) => v > 0).map((v) => v + 1).join(", ")} a pistas nuevas`, () => {
            const { ops, made } = planSplitVoices(ed.score, i); this.ops(ops); this.c.toast(`${made} pista${made > 1 ? "s" : ""} nueva${made > 1 ? "s" : ""}, una por voz.`); this.close();
          }) : null,
          kind === "notation" ? act(tr.staves.length > 1 ? "Juntar en un pentagrama" : "Sistema de piano (dos pentagramas)",
            tr.staves.length > 1 ? "Las dos manos en un solo pentagrama" : "Clave de Sol arriba y de Fa abajo; las notas bajo el Do central pasan abajo", () => {
              const two = tr.staves.length > 1;
              const { ops, low, high } = planGrandStaff(ed.score, i, !two);
              if (!ops.length) return;
              this.ops(ops); ed.setCursor({ t: i, v: 0, i: 0 });
              this.c.toast(two ? `Juntas en un pentagrama (${low} notas subieron).` : `Mano derecha: ${high} notas · mano izquierda: ${low}. Cambia de mano con «Der.» / «Izq.».`);
              this.close();
            }) : null,
          kind !== "drums" ? act("Dividir por altura", "Graves (bajo el Do central) a una pista nueva en clave de Fa", () => {
            const { ops, low, high } = planSplitPitch(ed.score, i); this.ops(ops); this.c.toast(`Agudas: ${high} notas · graves: ${low} notas en «${tr.name} · grave».`); this.close();
          }) : null,
          act("Exportar solo esta pista", "Audio, Guitar Pro, MusicXML, MIDI o PDF", () => { ed.selectTrack(i); this.exportDialog({ scope: "track" }); }))));
    }
    // Cambiar a cualquier instrumento, aunque sea de otro tipo (guitarra ↔ teclado ↔ voz…), y ver en
    // tablatura de texto lo que no tiene tablatura (batería con sus números, piano y voz con letras).
    {
      const groups = new Map<string, typeof PRESETS>();
      for (const p of PRESETS) if ((p.kind === "drums") === (kind === "drums")) (groups.get(p.group) ?? groups.set(p.group, []).get(p.group)!).push(p);
      const target = h("select", { "aria-label": "Instrumento nuevo" }, [...groups].map(([g, ps]) => h("optgroup", { label: g }, ps.map((p) => h("option", { value: p.id }, `${p.name}${p.kind === "tab" ? " · tablatura" : p.kind === "notation" ? " · partitura" : ""}`)))));
      const keep = h("input", { type: "checkbox", id: "conv-keep" });
      const convert = () => {
        const r = planConvert(ed.score, i, target.value, keep.checked);
        if (r.error) { this.c.toast(r.error, true); return; }
        this.ops(r.ops); ed.selectTrack(i);
        const p = presetById(target.value)!;
        this.c.toast(`«${tr.name}» ahora es ${p.name}${r.tuningName ? `, en afinación ${r.tuningName}` : ""}.${r.moved ? ` ${r.moved} notas fuera del rango se movieron de octava.` : ""}${r.dropped ? ` ${r.dropped} notas de acordes imposibles se quitaron.` : ""} Deshacer lo regresa.`);
        this.close();
      };
      sections.push(h("div", { class: "sec" }, h("h3", null, "Cambiar instrumento"),
        kind === "drums" ? h("p", { class: "note" }, "La batería puede cambiar de kit; para verla en números usa la tablatura de texto.") : h("p", { class: "note" }, "Cualquier instrumento, aunque sea de otro tipo: una guitarra a piano para oírla y leerla como teclado, o un piano o una voz a guitarra para verlos en tablatura. Las notas se conservan; si pasa a cuerdas se elige la afinación que mejor acomoda la parte y la digitación más cómoda."),
        kind === "drums" ? null : target,
        kind === "drums" ? null : h("label", { class: "inline", for: "conv-keep" }, keep, "Conservar el sonido actual (solo cambiar cómo se escribe)"),
        h("div", { class: "inline" },
          kind === "drums" ? null : h("button", { class: "primary", onclick: convert }, "Cambiar instrumento"),
          kind !== "tab" ? h("button", { class: "ghost", onclick: () => this.textTabSheet(i) }, kind === "drums" ? "Tablatura de texto (números)" : "Tablatura de texto (teclado)") : null)));
    }
    if (kind !== "drums") sections.push(h("div", { class: "sec" }, h("h3", null, "Transponer toda la pista"), h("div", { class: "inline" },
      ...([[-12, "−8va"], [-2, "−1 tono"], [-1, "−½"], [1, "+½"], [2, "+1 tono"], [12, "+8va"]] as [number, string][]).map(([n, l]) => h("button", { class: "ghost", onclick: () => this.c.toast(ed.transposeTrack(i, n)) }, l)))));
    if (kind === "tab") {
      const n = st.tuning.length;
      const tun = h("select", { "aria-label": "Afinación nueva" }, Object.entries(TUNINGS).filter(([, t]) => t.strings.length === n).map(([id, t]) => h("option", { value: id, selected: t.strings.join() === st.tuning.join() }, t.name)));
      const capo = h("input", { type: "number", min: 0, max: 12, value: st.capo, "aria-label": "Capo", style: "width:80px" });
      sections.push(h("div", { class: "sec" }, h("h3", null, "Afinación y capo"), tun, h("div", { class: "inline" },
        h("button", { class: "primary", onclick: () => { const t = TUNINGS[tun.value]; if (t) { this.ops([{ k: "retune", t: i, tuning: t.strings }]); this.c.toast(`Afinación ${t.name}: las notas se movieron para que suene igual.`); again(); } } }, "Cambiar y que suene igual"),
        h("button", { class: "ghost", onclick: () => { const t = TUNINGS[tun.value]; if (t) { this.ops([{ k: "trackProp", t: i, prop: "tuning", val: t.strings }]); this.c.toast(`Afinación ${t.name}: los trastes quedaron igual (suena distinto).`); again(); } } }, "Cambiar y dejar los trastes")),
        h("div", { class: "inline" }, h("span", null, "Capo"), capo, h("button", { class: "ghost", onclick: () => { this.ops([{ k: "trackProp", t: i, prop: "capo", val: Number(capo.value) }]); this.c.toast(`Capo en ${capo.value}.`); } }, "Aplicar"))));
    }
    this.open(`${i + 1}. ${tr.name}`, "full", ...sections);
  }

  /** Tablatura de texto de una pista sin tablatura: batería con números GM, piano y voz con letras. */
  textTabSheet(i: number) {
    const tr = this.c.ed.score.tracks[i];
    if (!tr) return;
    const txt = textTab(tr);
    const pre = h("pre", { class: "texttab", style: "overflow:auto;max-height:65vh;font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;white-space:pre;background:var(--surface-2,#111);padding:10px;border-radius:8px" }, txt);
    this.open(`Tablatura de texto · ${tr.name}`, "full",
      pre,
      h("div", { class: "inline" },
        h("button", { class: "primary", onclick: async () => { try { await navigator.clipboard.writeText(txt); this.c.toast("Copiada."); } catch { this.c.toast("No pude copiar: selecciona el texto.", true); } } }, "Copiar"),
        h("button", { class: "ghost", onclick: () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); a.download = `${(this.c.ed.score.title || "cancion").replace(/[\\/:*?"<>|]+/g, "_")} - ${tr.name}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }, "Descargar .txt"),
        h("button", { class: "ghost", onclick: () => this.trackMenu(i) }, "Volver")));
  }

  // ---------- Ajustes (antes «Sets»): canción y pista ----------
  sets(tab: "song" | "track" = "track") {
    const { ed } = this.c;
    const body = this.open("Ajustes", "right");
    const tabs = h("div", { class: "tabs2" },
      h("button", { "aria-pressed": tab === "song", onclick: () => this.sets("song") }, "Canción"),
      h("button", { "aria-pressed": tab === "track", onclick: () => this.sets("track") }, "Pista"));
    body.append(tabs);
    const field = (label: string, input: HTMLElement) => h("div", { class: "field" }, h("label", null, label), input);
    if (tab === "song") {
      const sc = ed.score;
      const txt = (prop: "title" | "artist" | "album" | "music" | "words", label: string) => {
        const i = h("input", { type: "text", value: (sc as unknown as Record<string, string>)[prop] ?? "", "aria-label": label });
        i.onchange = () => this.ops([{ k: "songProp", prop, val: i.value }]);
        return field(label, i);
      };
      const tempo = h("input", { type: "number", min: 30, max: 300, value: Math.round(sc.tempo), "aria-label": "Tempo" });
      tempo.onchange = () => this.ops([{ k: "songProp", prop: "tempo", val: Number(tempo.value) }]);
      const name = h("input", { type: "text", value: String(this.c.prefs.name ?? ""), placeholder: "Cómo te ve tu dúo", "aria-label": "Tu nombre" });
      name.onchange = () => { this.c.prefs.name = name.value.trim().slice(0, 24); this.c.savePrefs(); this.c.toast("Se verá al reabrir la canción."); };
      body.append(
        h("div", { class: "sec" }, h("h3", null, "Información"), txt("title", "Título"), txt("artist", "Artista"), txt("album", "Álbum"), txt("music", "Música"), txt("words", "Letra de"), field("Tempo inicial", tempo)),
        h("div", { class: "sec" }, h("h3", null, "Dúo en vivo"), field("Tu nombre", name),
          h("p", { class: "note" }, this.c.isCloud ? "Esta canción está en la nube. Comparte el enlace desde el menú (logo → Archivo → Compartir) y edítenla al mismo tiempo." : "Esta canción solo está en este teléfono. Al compartirla se sube a la nube.")));
      return;
    }
    const tr = ed.track, st = tr.staves[0], kind = kindOf(tr), i = ed.cursor.t;
    const nm = h("input", { type: "text", value: tr.name, "aria-label": "Nombre de la pista" });
    nm.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "name", val: nm.value }]);
    const hits = kind === "drums" ? drumNotes(tr) : [], hint = kind === "drums" ? kitHint(tr.name, hits) : null, curProg = kind === "drums" ? (drumKit(ed.score, i) ?? 0) : tr.playbackInfo.program + tr.playbackInfo.bank * 128;
    // Cualquier pista con notas (tablatura o partitura) puede sonar con cualquier instrumento del banco:
    // una tablatura de bajo puede sonar a piano; lo escrito no cambia. La batería usa kits.
    const prog = soundSelect(kind === "drums", curProg, "Sonido", hint?.id === "latin", true);
    prog.onchange = () => {
      const p = Number(prog.value);
      this.ops([{ k: "trackProp", t: i, prop: "program", val: p }]);
      if (kind === "drums") this.c.engine.hearTrack(ed.score.tracks[i]);
      else this.c.toast(`Suena como ${gmName(p)}. La ${kind === "tab" ? "tablatura" : "partitura"} se queda igual.`);
    };
    body.append(h("div", { class: "sec" }, h("h3", null, "Información"), field("Nombre", nm), field("Sonido", prog), this.trackHints(i, hint, curProg)));
    body.append(this.changesSection(i));
    if (kind === "tab") {
      const n = st.tuning.length;
      const tunSel = h("select", { "aria-label": "Afinación" },
        Object.entries(TUNINGS).filter(([, t]) => t.strings.length === n).map(([id, t]) => h("option", { value: id, selected: t.strings.join() === st.tuning.join() }, t.name)),
        h("option", { value: "", selected: !Object.values(TUNINGS).some((t) => t.strings.join() === st.tuning.join()) }, "Personalizada"));
      tunSel.onchange = () => { const t = TUNINGS[tunSel.value]; if (t) this.ops([{ k: "trackProp", t: i, prop: "tuning", val: t.strings }]); };
      const strings = h("div", { class: "inline" }, st.tuning.map((m, r) => {
        const s = h("select", { "aria-label": `Cuerda ${r + 1}` }, Array.from({ length: 49 }, (_, k) => 24 + k).map((v) => h("option", { value: v, selected: v === m }, `${pcName(v)}${Math.floor(v / 12) - 1}`)));
        s.style.width = "72px";
        s.onchange = () => { const nt = st.tuning.slice(); nt[r] = Number(s.value); this.ops([{ k: "trackProp", t: i, prop: "tuning", val: nt }]); };
        return s;
      }));
      const capo = h("input", { type: "number", min: 0, max: 12, value: st.capo, "aria-label": "Capo" });
      capo.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "capo", val: Number(capo.value) }]);
      body.append(h("div", { class: "sec" }, h("h3", null, "Notación musical"),
        field("Mostrar", h("div", { class: "inline" },
          h("button", { class: "ghost", "aria-pressed": st.showTablature, onclick: () => { this.ops([{ k: "trackProp", t: i, prop: "showTab", val: !st.showTablature }]); this.sets("track"); } }, "Tablatura"),
          h("button", { class: "ghost", "aria-pressed": st.showStandardNotation, onclick: () => { this.ops([{ k: "trackProp", t: i, prop: "showNotation", val: !st.showStandardNotation }]); this.sets("track"); } }, "Partitura"))),
        field("Afinación", tunSel), field("Cuerdas", strings), field("Capo", capo)));
    }
    if (kind !== "tab") {
      // Piano, voz, vientos o batería: también se pueden ver en tablatura.
      const asGuitar = (id: string) => {
        const r = planConvert(ed.score, i, id, true);
        if (r.error) { this.c.toast(r.error, true); return; }
        this.ops(r.ops); ed.selectTrack(i);
        this.c.toast(`«${tr.name}» en tablatura de ${presetById(id)!.name.toLowerCase()}${r.tuningName ? ` (${r.tuningName})` : ""}, con el mismo sonido.${r.moved ? ` ${r.moved} notas se movieron de octava para caber.` : ""} Deshacer lo regresa.`);
        this.sets("track");
      };
      body.append(h("div", { class: "sec" }, h("h3", null, "Tablatura"),
        kind === "drums"
          ? h("p", { class: "note" }, "La batería se ve en el pentagrama de percusión; en texto, cada golpe lleva el número de su pieza (36 bombo, 38 caja, 42 hi-hat…).")
          : h("p", { class: "note" }, "Para tocar esta parte en guitarra o bajo: pasa a tablatura con la digitación más cómoda y sigue sonando igual. O mírala como tab de teclado (letras por octava)."),
        h("div", { class: "inline" },
          kind === "drums" ? null : h("button", { class: "primary", onclick: () => asGuitar("gtr_steel") }, "Ver en tablatura de guitarra"),
          kind === "drums" ? null : h("button", { class: "ghost", onclick: () => asGuitar("bass_finger") }, "De bajo"),
          h("button", { class: "ghost", onclick: () => this.textTabSheet(i) }, kind === "drums" ? "Tablatura de texto (números)" : "Tab de teclado (texto)"))));
    }
    const vol = h("input", { type: "range", min: 0, max: 16, value: tr.playbackInfo.volume, "aria-label": "Volumen" });
    vol.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "volume", val: Number(vol.value) }]);
    const pan = h("input", { type: "range", min: 0, max: 16, value: tr.playbackInfo.balance, "aria-label": "Paneo" });
    pan.onchange = () => this.ops([{ k: "trackProp", t: i, prop: "balance", val: Number(pan.value) }]);
    body.append(h("div", { class: "sec" }, h("h3", null, "Sonido"), field("Volumen", vol), field("Paneo", pan),
      h("p", { class: "note" }, `Sonidos del banco ${this.c.bank.name} (cámbialo en el menú → Sonido).`)));
    body.append(this.fxSection(i));
  }

  /** Cambios dentro de la pista desde cierto compás: otro sonido u otra cadena de efectos. */
  /** Por qué no se oye la pista, qué kit le queda y si su nombre trae una letra dañada: cada aviso con su botón. */
  private trackHints(i: number, hint: KitHint | null, cur: number) {
    const { ed } = this.c, tr = ed.score.tracks[i], off = callada(ed.score, i), good = fixName(tr.name), again = () => this.sets("track"), out: HTMLElement[] = [];
    const line = (text: string, label: string, go: () => void) => out.push(h("div", { class: "inline hint" }, h("p", { class: "note" }, text), h("button", { class: "ghost", onclick: go }, label)));
    if (off === "silencio") line("No se oye: está en silencio.", "Quitar silencio", () => { this.ops([{ k: "trackProp", t: i, prop: "mute", val: false }]); again(); });
    if (off === "solo") line(`No se oye: ${ed.score.tracks.filter((t) => t.playbackInfo.isSolo).map((t) => `«${t.name}»`).join(", ")} tiene «Solo».`, "Quitar los «Solo»", () => { this.ops(ed.score.tracks.filter((t) => t.playbackInfo.isSolo).map((t) => ({ k: "trackProp", t: t.index, prop: "solo", val: false }) as Op)); again(); });
    if (off === "volumen") line("No se oye: su volumen está en cero.", "Subir volumen", () => { this.ops([{ k: "trackProp", t: i, prop: "volume", val: 12 }]); again(); });
    const from = tr.staves[0].bars.findIndex((b) => b.voices.some((v) => v.beats.some((x) => x.notes.length))); if (from >= 8) line(`Empieza a tocar en el compás ${from + 1}; antes de eso solo tiene silencios.`, "Ir ahí", () => { this.close(); ed.gotoBar(from); });
    if (hint) { const name = PRESETS.find((p) => p.id === hint.id)?.name ?? ""; if (hint.program !== cur) line(`Kit sugerido: ${name} (${hint.why}).`, "Usarlo", () => { this.ops([{ k: "trackProp", t: i, prop: "program", val: hint.program }]); this.c.engine.hearTrack(ed.score.tracks[i]); again(); }); else line(`Este kit le queda: ${hint.why}.`, "Oírlo", () => this.c.engine.hearTrack(ed.score.tracks[i])); }
    if (tr.staves[0].isStringed && /jarana/i.test(tr.name) && !tr.playbackInfo.bank) line("Ya hay un sonido propio de jarana.", "Usarlo", () => { this.ops([{ k: "trackProp", t: i, prop: "program", val: JARANA }]); this.c.engine.hearTrack(ed.score.tracks[i]); again(); });
    if (good) line(`El nombre trae una letra dañada.`, `Cambiar a «${good}»`, () => { this.ops([{ k: "trackProp", t: i, prop: "name", val: good }]); again(); });
    return h("div", { class: "track-hints" }, out);
  }
  private changesSection(i: number) {
    const { ed } = this.c;
    const tr = ed.score.tracks[i], drums = kindOf(tr) === "drums", b = ed.cursor.b;
    const again = () => this.sets("track");
    const inst = instrumentChanges(ed.score, i), fxc = fxChanges(ed.score)[i] ?? [];
    const sound = soundSelect(drums, inst.find((x) => x.b === b)?.program ?? tr.playbackInfo.program, `Sonido desde el compás ${b + 1}`);
    const presetSel = h("select", { "aria-label": "Efectos desde este compás" },
      h("option", { value: "copy" }, "Copia de los efectos que suenan aquí"),
      h("option", { value: "none" }, "Sin efectos"),
      FX_PRESETS.map((p) => h("option", { value: p.id }, p.name)));
    const list = [
      ...inst.map((x) => ({ b: x.b, what: `Sonido: ${drums ? `kit ${x.program}` : gmName(x.program)}`, del: () => this.ops([{ k: "instrumentAt", t: i, b: x.b, program: null }]) })),
      ...fxc.map((x) => ({ b: x.b, what: `Efectos: ${x.fx ? (FX_PRESETS.find((p) => p.id === x.fx!.preset)?.name ?? "personalizados") : "sin efectos"}`, del: () => this.ops([{ k: "fxAt", t: i, b: x.b, fx: null, del: true }]) })),
    ].sort((x, y) => x.b - y.b);
    return h("div", { class: "sec" }, h("h3", null, `Cambios desde el compás ${b + 1}`),
      h("p", { class: "note" }, "Dentro de la misma pista, desde un compás puede sonar otro instrumento o con otra cadena de efectos (por ejemplo: limpio en el verso y distorsión en el coro). Pon el cursor en el compás y elige."),
      h("div", { class: "inline" }, sound, h("button", { class: "ghost", onclick: () => {
        if (b === 0) { this.ops([{ k: "trackProp", t: i, prop: "program", val: Number(sound.value) }]); again(); return; }
        this.ops([{ k: "instrumentAt", t: i, b, program: Number(sound.value) }]); this.c.toast(`Desde el compás ${b + 1}: ${drums ? "otro kit" : gmName(Number(sound.value))}.`); again();
      } }, "Cambiar sonido aquí")),
      h("div", { class: "inline" }, presetSel, h("button", { class: "ghost", onclick: () => {
        if (b === 0) { this.c.toast("En el compás 1 se usan los efectos principales de la pista (abajo)."); return; }
        const v = presetSel.value;
        const fx = v === "copy" ? fxAtBar(ed.score, i, b) : v === "none" ? null : presetFx(v);
        this.ops([{ k: "fxAt", t: i, b, fx: fx ? JSON.parse(JSON.stringify(fx)) : null }]);
        this.c.toast(`Desde el compás ${b + 1} la pista usa otra cadena de efectos. Edítala abajo con el cursor en ese compás.`); again();
      } }, "Cambiar efectos aquí")),
      list.length ? h("div", { class: "trlist" }, list.map((x) => h("div", { class: "tr", style: "grid-template-columns:1fr auto" },
        h("button", { class: "listbtn", onclick: () => { ed.gotoBar(x.b); again(); } }, `Compás ${x.b + 1}`, h("small", null, x.what)),
        h("span", { class: "acts" }, h("button", { class: "ibtn", "aria-label": `Quitar cambio del compás ${x.b + 1}`, onclick: () => { x.del(); again(); } }, icon("trash", 18)))))) : null);
  }

  /** Efectos de la pista: preset y perillas. Se oyen al momento; se guardan al soltar. */
  private fxSection(i: number) {
    const { ed, engine } = this.c;
    const sec = h("div", { class: "sec" }, h("h3", null, "Efectos"));
    if (!engine.fx) {
      const btn = h("button", { class: "primary" }, "Activar efectos");
      btn.onclick = async () => { btn.disabled = true; btn.textContent = "Preparando…"; await this.c.setFx(true); this.sets("track"); };
      sec.append(h("p", { class: "note" }, "Amplificador con distorsión, ecualizador, compresor, chorus, delay, reverb y pedales para cada pista. Usan el motor de estudio (también toca metrónomo y cuenta inicial)."), btn);
      return sec;
    }
    // Si la pista cambia de efectos en algún compás, se edita la cadena que suena donde está el cursor.
    const changeHere = (fxChanges(ed.score)[i] ?? []).filter((c) => c.b <= ed.cursor.b).pop() ?? null;
    let cur: TrackFx | null = changeHere ? changeHere.fx : (fxMap(ed.score)[i] ?? null);
    const save = () => ed.commit([changeHere ? { k: "fxAt", t: i, b: changeHere.b, fx: cur } : { k: "trackFx", t: i, fx: cur }], { render: false }); // sin redibujar: no corta la reproducción
    sec.firstElementChild!.textContent = changeHere ? `Efectos desde el compás ${changeHere.b + 1}` : (fxChanges(ed.score)[i]?.length ? "Efectos desde el inicio" : "Efectos");
    const sel = h("select", { "aria-label": "Preset de efectos", id: "fx-preset" },
      h("option", { value: "", selected: !cur }, "Sin efectos"),
      FX_PRESETS.map((p) => h("option", { value: p.id, selected: cur?.preset === p.id }, p.name)),
      h("option", { value: "custom", selected: cur?.preset === "custom" }, "Personalizado"));
    const knobs = h("div", { class: "knobs" });
    const pedalsBox = h("div", { class: "pedals" });
    const live = () => engine.fx?.setTrackFx(i, cur);
    const drawPedals = () => { const l = cur?.pedals ?? []; pedalsBox.replaceChildren(h("p", { class: "note" }, l.length ? l.map((p) => `${pedalInfo(p.type).name}${p.off ? " (apagado)" : ""}`).join(" → ") : "Sin pedales."), h("button", { class: "ghost", onclick: () => void this.sonido("pedalera", i) }, "Abrir la pedalera")); };
    // ---------- plugins WAM de terceros ----------
    const plugBox = h("div", { class: "pedals" });
    const drawPlugins = () => {
      const list = cur?.plugins ?? [];
      const setList = (next: PluginRef[]) => { cur = { ...(cur ?? { ...presetFx("clean")! }), plugins: next }; save(); live(); setTimeout(drawPlugins, 300); };
      const err = engine.fx?.pluginErrors.get(i);
      const add = h("select", { "aria-label": "Agregar plugin", id: "plug-add" },
        h("option", { value: "" }, "+ Agregar plugin…"),
        PLUGIN_CATS.map((c) => h("optgroup", { label: c }, WAM_CATALOG.filter((p) => p.cat === c).map((p) => h("option", { value: p.src }, `${p.name} — ${p.note}`)))),
        TIENDA ? null : h("option", { value: "url" }, "Desde una dirección (WAM 2.0)…"));
      add.onchange = async () => {
        let src = add.value;
        if (!src) return;
        if (src === "url") {
          const box = h("input", { type: "url", placeholder: "https://…/index.js", "aria-label": "Dirección del plugin", style: "flex:1" });
          const ok = h("button", { class: "primary", onclick: async () => { const u = box.value.trim(); if (!/^https:\/\/.+\.js$/.test(u)) { this.c.toast("Escribe la dirección https del index.js del plugin.", true); return; } setList([...list, { src: u, name: await pluginName(u) }]); } }, "Cargar");
          add.replaceWith(h("div", { class: "inline" }, box, ok));
          box.focus();
          return;
        }
        const cat = WAM_CATALOG.find((p) => p.src === src)!;
        setList([...list, { src, name: cat.name }]);
      };
      plugBox.replaceChildren(
        ...list.map((r, k) => h("div", { class: "pedal inline" },
          h("b", { style: "flex:1;min-width:0" }, `${k + 1}. ${r.name}`),
          h("button", { class: "ghost", onclick: () => this.pluginWindow(i, k) }, "Abrir"),
          h("button", { class: "ibtn", "aria-label": `Quitar ${r.name}`, onclick: () => setList(list.filter((_, j) => j !== k)) }, icon("trash", 18)))),
        ...(err ? [h("p", { class: "note", style: "color:var(--amber)" }, err)] : []),
        list.length < 3 ? add : h("p", { class: "note" }, "Máximo 3 plugins por pista."),
        h("button", { class: "ghost", onclick: () => this.pluginLibrary() }, "Biblioteca de plugins y direcciones"));
    };
    const draw = () => {
      drawPlugins();
      knobs.replaceChildren(...(cur ? FX_SLIDERS.map(([k, label]) => {
        const r = h("input", { type: "range", min: 0, max: 10, step: 1, value: Number(cur![k]), id: `fx-${k}`, "aria-label": label });
        const out = h("output", { for: `fx-${k}` }, String(cur![k]));
        r.oninput = () => { cur = { ...cur!, [k]: Number(r.value), preset: "custom" }; out.textContent = r.value; engine.fx?.setTrackFx(i, cur); sel.value = "custom"; };
        r.onchange = save;
        return h("label", { class: "knob", for: `fx-${k}` }, h("span", null, label), r, out);
      }) : [h("p", { class: "note" }, "Elige un preset para empezar; después ajusta las perillas.")]));
      drawPedals();
    };
    sel.onchange = () => {
      const keepPedals = cur?.pedals, keepAt = cur?.ampAt;
      cur = sel.value === "custom" ? (cur ?? { ...presetFx("clean")!, preset: "custom" }) : sel.value ? { ...presetFx(sel.value)!, pedals: keepPedals, ampAt: keepAt } : null;
      engine.fx?.setTrackFx(i, cur);
      save(); draw();
    };
    draw();
    sec.append(h("div", { class: "field" }, h("label", { for: "fx-preset" }, "Preset"), sel), knobs,
      h("h3", { style: "margin-top:10px" }, "Pedales"), pedalsBox,
      h("h3", { style: "margin-top:10px" }, "Plugins (WAM 2.0)"), plugBox,
      h("p", { class: "note" }, "Plugins de terceros con el estándar Web Audio Modules. «Abrir» muestra la interfaz del propio plugin; lo que ajustes se guarda con la canción."),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: async () => { await this.c.setFx(false); this.sets("track"); } }, "Apagar efectos")),
      h("p", { class: "note" }, "Los efectos y pedales se guardan con la canción y se graban al exportar MP3 o WAV."));
    return sec;
  }

  // ---------- menú del logo ----------
  /** Ventanas de los módulos que viven en otros archivos (transcriptor y análisis). */
  panel(title: string, side: "left" | "right" | "full" | "dock", ...content: (HTMLElement | null)[]) { return this.open(title, side, ...content); }
  /** Capturas, fotos o PDF con letra y acordes, o tablaturas de texto → composición y hoja en vivo. */
  async leer(files?: File[]) { try { (await import("../leer/ui")).leerSheet(this, files); } catch { this.c.toast("No pude abrir el lector: revisa tu conexión.", true); } }
  async ritmo() { try { (await import("../leer/ritmoUi")).ritmoSheet(this); } catch { this.c.toast("No pude abrir esa parte: revisa tu conexión.", true); } }
  async transcribe() { (await import("../transcribe/ui")).transcribeSheet(this, this.c); }
  async analysis() { (await import("../transcribe/ui")).analysisSheet(this, this.c); }
  async lastAnalysis() { (await import("../transcribe/ui")).lastAnalysisSheet(this, this.c); }

  /** Menú por módulos y buscador de comandos (src/ui/menu.ts). */
  menu(section = "") { menuSheet(this, section); }
  commands() { commandSheet(this); }

  // ---------- canciones ----------
  newSong() {
    let style = "blank_gtr", form = "libre";
    const title = h("input", { type: "text", value: "Nueva canción", id: "nc-title" });
    const bars = h("input", { type: "number", min: 1, max: 200, value: 16, id: "nc-bars" }) as HTMLInputElement;
    const toCloud = h("input", { type: "checkbox", checked: !ARTIFACT, disabled: ARTIFACT, id: "nc-cloud" });
    const showCloud = !ARTIFACT && !this.c.cloud.session; // con cuenta, va a tu biblioteca
    const grid = h("div", { class: "style-grid" });
    const formGrid = h("div", { class: "style-grid" });
    const barsField = h("div", { class: "field" }, h("label", { for: "nc-bars" }, "Compases"), bars);
    let F: typeof import("../compose/forms") | null = null;
    const tempo = () => STYLES.find((s) => s.id === style)?.tempo ?? 100;
    const drawForms = () => {
      if (!F) return;
      const f = F;
      formGrid.replaceChildren(...f.FORMS.map((x) => h("button", { "aria-pressed": x.id === form, onclick: () => { form = x.id; drawForms(); } },
        h("b", null, x.name), h("small", null, x.parts.length ? `${x.parts.map((p) => p.name).join(" · ")} — ${f.formSummary(x, tempo())}` : "Eliges cuántos compases"))));
      barsField.hidden = form !== "libre";
    };
    void import("../compose/forms").then((m) => { F = m; drawForms(); });
    const draw = () => { grid.replaceChildren(...STYLES.filter((s) => !s.hidden).map((s) => h("button", { "aria-pressed": s.id === style, onclick: () => { style = s.id; draw(); } },
      h("b", null, s.name), h("small", null, `${s.era ? s.era + " · " : ""}${s.tracks.map((t) => t.name).join(", ")}`)))); drawForms(); };
    draw();
    this.open("Nueva canción", "full",
      h("div", { class: "field" }, h("label", { for: "nc-title" }, "Título"), title),
      barsField,
      showCloud ? h("p", { class: "note" }, "Se guarda en este dispositivo. Para tenerla en la nube y editarla en dúo, entra con tu cuenta.") : null,
      h("div", { class: "sec" }, h("h3", null, "Forma"), formGrid),
      h("div", { class: "sec" }, h("h3", null, "Estilo e instrumentos"), grid),
      h("div", { class: "inline" }, h("button", { class: "primary", onclick: async () => {
        this.close();
        const f = F?.FORMS.find((x) => x.id === form);
        const n = f && f.parts.length ? F!.formBars(f) : Math.max(1, Math.min(200, Number(bars.value) || 16));
        await this.c.newSong(style, title.value.trim() || "Nueva canción", n, toCloud.checked);
        if (f && f.parts.length && F) {
          this.c.ed.commit(F.formSections(f).map(([b, val]) => ({ k: "barProp", b, prop: "section", val }) as Op));
          this.c.toast(`Lista con ${f.parts.length} secciones: ${F.formSummary(f, tempo())}.`);
        }
      } }, "Crear")));
  }
  // ---------- biblioteca ----------
  async library() {
    const { cloud, claudeLib } = this.c;
    // ¿Ya le dio acceso el administrador? Se pregunta al abrir la biblioteca, sin cerrar sesión.
    if (!claudeLib && cloud.session && !cloud.canSave && await cloud.refreshAccess()) this.c.toast("¡Ya tienes acceso a la nube! Sube tus canciones con la flecha ↑.");
    const mine = h("div", { class: "trlist liblist" }, h("p", { class: "note" }, "Cargando…"));
    const local = h("div", { class: "trlist liblist" });
    const samples = h("div", { class: "trlist liblist" });
    // Búsqueda, carpetas y etiquetas: cada fila registra su canción para poder filtrarla.
    const items: { el: HTMLElement; title: string; meta: () => LibMeta; id?: string; name: string; at: number; paint?: () => void }[] = [], cards = loadIndex(); let order = (this.c.prefs["lib:order"] as Order) ?? "fecha";
    let q = "", folderSel: string | null = null; // null = todas, "" = sin carpeta
    const tagSel = new Set<string>();
    const filters = h("div", { class: "libfilters" });
    const search = h("input", { type: "search", id: "lib-search", class: "libsearch", placeholder: "Título, carpeta o etiqueta" });
    search.oninput = () => { q = search.value.trim().toLowerCase(); applyFilter(); };
    const applyFilter = () => {
      for (const it of items) {
        const m = it.meta(), hay = `${it.title} ${m.folder ?? ""} ${(m.tags ?? []).join(" ")}`.toLowerCase();
        it.el.hidden = !(!q || hay.includes(q)) || (folderSel !== null && (m.folder ?? "") !== folderSel) || [...tagSel].some((t) => !(m.tags ?? []).includes(t));
      }
    };
    const drawFilters = () => {
      const folders = [...new Set(items.map((x) => x.meta().folder).filter(Boolean) as string[])].sort();
      const tags = [...new Set(items.flatMap((x) => x.meta().tags ?? []))].sort();
      const chip = (label: string, on: boolean, fn: () => void) => h("button", { class: "sbtn", "aria-pressed": on, onclick: () => { fn(); drawFilters(); applyFilter(); } }, label);
      filters.replaceChildren(
        ...(folders.length ? [h("div", { class: "chips", role: "group", "aria-label": "Carpetas" }, chip("Todas", folderSel === null, () => (folderSel = null)),
          ...folders.map((f) => chip(`📁 ${f}`, folderSel === f, () => (folderSel = folderSel === f ? null : f))), chip("Sin carpeta", folderSel === "", () => (folderSel = folderSel === "" ? null : "")))] : []),
        ...(tags.length ? [h("div", { class: "chips", role: "group", "aria-label": "Etiquetas" }, ...tags.map((t) => chip(`#${t}`, tagSel.has(t), () => (tagSel.has(t) ? tagSel.delete(t) : tagSel.add(t)))))] : []));
    };
    /** Ordena cada lista; las canciones viajan a su lugar. */
    const arrange = () => { for (const box of [mine, local]) { const mineItems = items.filter((x) => x.id && x.el.parentElement === box); if (mineItems.length < 2) continue; const sorted = sortBy(mineItems, order, (x) => ({ title: x.name, at: x.at, card: cards[x.id!]?.card })); flip(box, () => box.prepend(...sorted.map((x) => x.el))); } };
    const orderSel = h("select", { id: "lib-order", onchange: () => { order = orderSel.value as Order; this.c.prefs["lib:order"] = order; this.c.savePrefs(); arrange(); } }, ...ORDERS.map(([v, t]) => h("option", { value: v, selected: v === order }, t))) as HTMLSelectElement;
    /** Las canciones guardadas antes de la 3.4 no tienen ficha: se arma de a una mientras la biblioteca está abierta. */
    const fillCards = async () => {
      const { fromJson } = await import("../score/model"), body = mine.closest(".sheet"); let n = 0;
      for (const it of items.slice()) { if (!it.id || cards[it.id]?.card) continue; await new Promise((r) => setTimeout(r, 60)); if (!body?.isConnected) return; try { const json = await loadLocalDoc(it.id); if (!json) continue; const sc = fromJson(json); cards[it.id] = { ...indexScore(it.id, sc, it.at || Date.now()), card: cardOf(sc) }; putIndex(cards[it.id]); it.paint?.(); n++; } catch { /* canción dañada: se queda sin ficha */ } }
      if (n && order !== "fecha" && order !== "titulo") arrange();
    };
    const metaText = (m: LibMeta) => [m.folder ? `📁 ${m.folder}` : "", ...(m.tags ?? []).map((t) => `#${t}`)].filter(Boolean).join(" ");
    /** Carpeta y etiquetas de una canción (en el dispositivo y, si es de la nube, también allá). */
    const organize = (id: string, title: string, cloudId: string | null, sub: HTMLElement, base: string) => {
      const m = libMeta(id);
      const folderIn = h("input", { type: "text", value: m.folder ?? "", placeholder: "Carpeta (ej. Corridos, Ensayo)", "aria-label": `Carpeta de ${title}`, list: "mf-folders" });
      const tagsIn = h("input", { type: "text", value: (m.tags ?? []).join(", "), placeholder: "Etiquetas separadas por coma", "aria-label": `Etiquetas de ${title}` });
      const box = h("form", { class: "orgbox", onsubmit: async (e: Event) => {
        e.preventDefault();
        const clean = setLibMeta(id, { folder: folderIn.value, tags: parseTags(tagsIn.value) });
        if (cloudId) await cloud.organize(cloudId, clean.folder ?? null, clean.tags ?? []);
        sub.textContent = [base, metaText(clean)].filter(Boolean).join(" · ");
        box.remove(); drawFilters(); applyFilter();
      } }, folderIn, tagsIn, h("button", { class: "primary" }, "Guardar"));
      return box;
    };
    const row = (title: string, sub: string, open: () => void, del?: () => Promise<void> | void, extra?: HTMLElement | null, org?: { id: string; cloudId?: string; at?: number }) => {
      const delBtn = del ? h("button", { class: "ibtn", "aria-label": `Borrar ${title}` }, icon("trash", 18)) : null;
      if (delBtn && del) delBtn.onclick = async () => {
        if (!delBtn.dataset.armed) { delBtn.dataset.armed = "1"; delBtn.style.background = "#e5484d"; this.c.toast("Toca otra vez para borrarla."); setTimeout(() => { delete delBtn.dataset.armed; delBtn.style.background = ""; }, 3000); return; }
        try { await del(); this.library(); } catch (e) { this.c.toast((e as Error).message, true); }
      };
      const subEl = h("small", null, [sub, org ? metaText(libMeta(org.id)) : ""].filter(Boolean).join(" · "));
      const orgBtn = org ? h("button", { class: "ibtn", "aria-label": `Carpeta y etiquetas de ${title}`, title: "Carpeta y etiquetas" }, icon("tag", 20)) : null;
      // Llevar la canción a Tocar en vivo: se abre su hoja, ligada a la canción.
      const liveBtn = org ? h("button", { class: "ibtn", "aria-label": `Hoja en vivo de ${title}`, title: "Llevar a Tocar en vivo", onclick: async () => {
        try { this.close(); if (this.c.songId !== org.id) await this.c.openSong(org.id); void this.escenario({ fromSong: true }); }
        catch (e) { this.c.toast((e as Error).message, true); }
      } }, icon("mic", 20)) : null;
      const cover = h("span", { class: "cover", "aria-hidden": "true" }), facts = h("span", { class: "facts" }), miss = h("small", { class: "falta" });
      const paint = () => { const c: SongCard | undefined = org ? cards[org.id]?.card : undefined; cover.innerHTML = coverSvg(title, c?.line); facts.replaceChildren(...(c ? [c.key, `${c.bpm} bpm`, clock(c.secs)].filter(Boolean).map((x) => h("i", null, x)) : [])); miss.textContent = c?.miss.length ? `Le falta: ${c.miss.slice(0, 2).join(" y ")}` : c ? "Completa" : ""; };
      paint();
      const el = h("div", { class: "tr song", "data-k": org?.id ?? title },
        h("button", { class: "listbtn", onclick: () => { if (org) this.flying = morph(cover, () => document.querySelector("#score")); open(); } }, cover, h("span", { class: "songtx" }, h("b", null, title), facts, miss, subEl)),
        h("span", { class: "acts" }, liveBtn, orgBtn, extra ?? null, delBtn));
      const conAbierta = (fn: () => void) => async () => { try { this.close(); if (this.c.songId !== org!.id) await this.c.openSong(org!.id); fn(); } catch (e) { this.c.toast((e as Error).message, true); } };
      mantener(el, (t) => (t.closest(".orgbox") ? null : (x, y) => { menuAqui(x, y, () => ({ title, sub, items: [], quick: [
        { icon: "file", label: "Abrir", fn: open },
        ...(org ? [{ icon: "guitar", label: "Ver en 3D", fn: conAbierta(() => this.c.learn()) }, { icon: "mic", label: "En vivo", fn: () => liveBtn!.click() }, { icon: "share", label: "Compartir", fn: conAbierta(() => void this.share()) }, { icon: "tag", label: "Etiquetas", fn: () => orgBtn!.click() }] : []),
        ...(del ? [{ icon: "trash", label: "Borrar", fn: () => void (async () => { try { await del(); this.library(); } catch (e) { this.c.toast((e as Error).message, true); } })() }] : [])] })); }));
      if (org && orgBtn) orgBtn.onclick = () => { const open2 = el.querySelector(".orgbox"); if (open2) { open2.remove(); return; } el.append(organize(org.id, title, org.cloudId ?? null, subEl, sub)); };
      // Todas las filas se filtran con la búsqueda (las muestras, solo por título).
      items.push({ el, title: `${title} ${sub}`, meta: () => (org ? libMeta(org.id) : {}), id: org?.id, name: title, at: org?.at ?? 0, paint });
      return el;
    };
    const when = (t: number | string) => new Date(t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
    const openId = (id: string) => () => { const land = this.flying; this.flying = null; this.close(); void Promise.resolve(this.c.openSong(id)).finally(() => requestAnimationFrame(() => land?.())); };
    /** Antes de borrar, la canción completa va a la papelera (30 días). */
    const binned = (id: string, title: string, del: () => Promise<void> | void, where: "local" | "cloud" | "claude") => async () => {
      let json = await loadLocalDoc(id);
      try {
        if (!json && where === "cloud") json = (await cloud.get(id))?.data ?? null;
        if (!json && where === "claude" && claudeLib) json = await claudeLib.load(id);
      } catch { /* sin copia */ }
      if (json) await trash({ song: id, title, cloud: where !== "local", json }).catch(() => {});
      await del();
      this.c.toast(json ? `«${title}» está en la papelera (30 días).` : `«${title}» se borró.`);
    };

    // Cuenta
    const who = claudeLib ? "Tu biblioteca usa tu cuenta de Claude: solo tú ves tus canciones."
      : cloud.session ? `Entraste como ${cloud.session.username}${cloud.session.isAdmin ? " (administrador)" : ""}.${cloud.canSave ? "" : " Tu cuenta espera que el administrador le dé acceso a la nube: mientras, todo se guarda en este dispositivo."}` : "Sin cuenta: lo que escribas queda solo en este dispositivo.";
    const account = h("div", { class: "inline" },
      h("span", { class: "note", style: "flex:1;min-width:180px" }, who),
      !claudeLib && cloud.session?.isAdmin ? h("button", { class: "ghost", onclick: () => this.users() }, "Cuentas") : null,
      !claudeLib && cloud.session ? h("button", { class: "ghost", onclick: async () => { await this.c.unloadSong(); await cloud.logout(); this.homeMode = false; this.login(true); } }, "Cerrar sesión") : null,
      !claudeLib && cloud.session ? h("button", { class: "ghost danger", onclick: () => this.deleteAccount() }, "Borrar mi cuenta") : null,
      !claudeLib && !cloud.session ? h("button", { class: "primary", onclick: () => this.login() }, "Entrar") : null);

    const actions = h("div", { class: "inline" },
      h("button", { class: "primary", onclick: () => this.newSong() }, "+ Nueva canción"),
      h("button", { class: "ghost", onclick: () => this.importDialog() }, "Importar archivo"));

    // Pistas de muestra (se copian a tu biblioteca al abrirlas)
    const SAMPLES: [string, string, string][] = [
      ["a-line-bass.gp", "A Line Bass", "Bajo, batería y dos guitarras · 153 compases"],
      ["xd.gp", "XD", "Guitarras con overdrive, bajo y batería · 119 compases"],
      ["relaf-ed-6.gp", "RelaF ed 6", "Sintetizador, bajo, batería y guitarras · 106 compases"],
    ];
    samples.replaceChildren(...SAMPLES.map(([file, title, sub]) => row(title, `${sub} · se copia a tu biblioteca`, async () => {
      try {
        const bytes = new Uint8Array(await (await fetch(`${import.meta.env.BASE_URL}samples/${file}${ARTIFACT ? ".ogg" : ""}`) /* el artefacto solo sirve extensiones conocidas */).arrayBuffer());
        const score = importFile(bytes);
        score.title = title;
        this.close();
        await this.c.addSong(score);
        this.c.toast(`«${title}» está en tu biblioteca.`);
      } catch (e) { this.c.toast(`No pude abrir la muestra: ${(e as Error).message}`, true); }
    })));

    const entries = localList();
    const onDevice = entries.filter((e) => e.id.startsWith("local-"));
    local.replaceChildren(...(onDevice.length ? onDevice.map((e) => row(e.title, `${when(e.updated)}${e.id === this.c.songId ? " · abierta" : ""}`, openId(e.id), binned(e.id, e.title, () => forgetSong(e.id), "local"),
      (cloud.canSave || claudeLib) ? h("button", { class: "ibtn", "aria-label": "Subir a mi biblioteca", title: "Subir a mi biblioteca", onclick: async () => {
        const json = await loadLocalDoc(e.id);
        if (!json) return;
        this.close();
        const { fromJson } = await import("../score/model");
        await this.c.addSong(fromJson(json));
        forgetSong(e.id);
        this.c.toast("Se subió a tu biblioteca.");
      } }, icon("up", 18)) : null, { id: e.id, at: e.updated }))
      : [vacio("notas", "Aquí van tus canciones", "Crea la primera, o importa una de Guitar Pro.")]));
    if (cloud.canSave && !claudeLib && onDevice.length > 1) local.append(h("button", { class: "ghost", onclick: async (ev: Event) => {
      const b = ev.currentTarget as HTMLButtonElement; b.disabled = true;
      const { fromJson } = await import("../score/model");
      let n = 0;
      for (const e of onDevice) {
        const json = await loadLocalDoc(e.id);
        if (!json) continue;
        try { const sc = fromJson(json); await cloud.createMine(sc.title || e.title, json); forgetSong(e.id); n++; b.textContent = `Subiendo… ${n}/${onDevice.length}`; }
        catch (err) { this.c.toast((err as Error).message, true); break; }
      }
      this.c.toast(`${n} ${n === 1 ? "canción subida" : "canciones subidas"} a tu biblioteca.`);
      this.library();
    } }, `Subir las ${onDevice.length} a mi biblioteca`));

    const folderList = h("datalist", { id: "mf-folders" });
    this.open("Biblioteca", "full", account, actions, h("label", { class: "field libfield", for: "lib-search" }, h("span", null, "Buscar canciones"), search), h("label", { class: "field libfield", for: "lib-order" }, h("span", null, "Ordenar por"), orderSel), filters, folderList,
      h("div", { class: "sec" }, h("h3", null, claudeLib ? "Mis canciones" : cloud.session ? "Mis canciones (en la nube)" : "Mis canciones"), mine),
      h("div", { class: "sec" }, h("h3", null, "Solo en este dispositivo"), local),
      h("div", { class: "sec" }, h("h3", null, "Pistas de muestra"), samples),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => this.trashSheet() }, "Papelera"), h("button", { class: "ghost", onclick: () => this.versionsSheet() }, "Versiones de la canción abierta"), h("button", { class: "ghost", onclick: () => this.backupSheet() }, "Respaldo (.zip)")),
      h("div", { class: "sec" }, h("h3", null, "Plugins de efectos"),
        h("p", { class: "note" }, `${WAM_CATALOG.length} plugins WAM 2.0 probados con MusicFees, con su dirección para usarlos aquí o en cualquier programa compatible.`),
        h("button", { class: "ghost", onclick: () => this.pluginLibrary() }, "Abrir biblioteca de plugins")));

    // Lista de la cuenta
    try {
      if (claudeLib) {
        const ok = await claudeLib.ready;
        const list = ok ? await claudeLib.list() : [];
        mine.replaceChildren(...(!ok ? [h("p", { class: "note" }, "Inicia sesión en Claude para guardar tu biblioteca. Mientras, todo queda en este navegador.")]
          : list.length ? list.map((x) => row(x.title, `${when(x.updated)}${`claude-${x.id}` === this.c.songId ? " · abierta" : ""}`, openId(`claude-${x.id}`), binned(x.id, x.title, () => claudeLib.remove(x.id), "claude"), null, { id: `claude-${x.id}`, at: new Date(x.updated).getTime() }))
          : [h("p", { class: "note" }, "Todavía no hay canciones. Crea una, importa un archivo o abre una muestra.")]));
      } else if (cloud.session) {
        const list = await cloud.mySongs();
        // Lo que dice la nube manda (así se ve igual en todos tus dispositivos).
        for (const x of list) if (x.tags !== undefined) setLibMeta(x.id, { folder: x.folder ?? null, tags: x.tags ?? [] });
        mine.replaceChildren(...(list.length ? list.map((x) => row(x.title, `${when(x.updated_at)}${x.id === this.c.songId ? " · abierta" : ""}`, openId(x.id), binned(x.id, x.title, () => cloud.deleteMine(x.id), "cloud"), null, { id: x.id, cloudId: x.id, at: new Date(x.updated_at).getTime() }))
          : [h("p", { class: "note" }, cloud.canSave ? "Todavía no hay canciones. Crea una, importa un archivo o abre una muestra."
            : "Tu cuenta todavía no tiene nube. Cuando el administrador te dé acceso, sube aquí tus canciones una por una con la flecha ↑ de «Solo en este dispositivo».")]));
        if (this.c.isCloud && this.c.songId && !list.some((x) => x.id === this.c.songId))
          mine.append(h("button", { class: "ghost", onclick: async () => { try { await cloud.claim(this.c.songId!); this.c.toast("La canción abierta quedó en tu biblioteca."); this.library(); } catch (e) { this.c.toast((e as Error).message, true); } } }, "Guardar la canción abierta en mi biblioteca"));
      } else {
        const shared = entries.filter((e) => !e.id.startsWith("local-") && !e.id.startsWith("claude-"));
        mine.replaceChildren(...(shared.length ? shared.map((e) => row(e.title, `Compartida por enlace · ${when(e.updated)}`, openId(e.id), () => forgetSong(e.id)))
          : [h("p", { class: "note" }, "Entra con tu cuenta para ver las canciones guardadas en la nube.")]));
      }
    } catch (e) { mine.replaceChildren(h("p", { class: "note" }, (e as Error).message)); }
    folderList.replaceChildren(...[...new Set(items.map((x) => x.meta().folder).filter(Boolean) as string[])].map((f) => h("option", { value: f })));
    arrange(); drawFilters(); applyFilter(); void fillCards();
  }
  /** La portada que va volando hacia la partitura. */
  private flying: (() => void) | null = null;

  /** Borrar la cuenta propia (pide escribir BORRAR). */
  deleteAccount() {
    const { cloud } = this.c;
    const word = h("input", { type: "text", "aria-label": "Escribe BORRAR para confirmar", placeholder: "BORRAR", autocomplete: "off" });
    const msg = h("p", { class: "progress", "aria-live": "polite" });
    this.open("Borrar mi cuenta", "full",
      h("p", null, `Se borrarán la cuenta ${cloud.session?.email ?? ""}, todas tus canciones de la nube y sus versiones. No se puede deshacer.`),
      h("p", { class: "note" }, "Antes, si quieres conservar algo, ábrelo y usa Exportar → Guitar Pro. Lo guardado solo en este dispositivo no se toca."),
      h("form", { class: "inline", onsubmit: async (e: Event) => {
        e.preventDefault();
        if (word.value.trim().toUpperCase() !== "BORRAR") { msg.textContent = "Escribe BORRAR para confirmar."; return; }
        msg.textContent = "Borrando…";
        try { await this.c.unloadSong(); await cloud.deleteMe(); this.homeMode = false; this.c.toast("Tu cuenta y tus canciones de la nube se borraron."); this.login(true); }
        catch (err) { msg.textContent = (err as Error).message; }
      } }, word, h("button", { class: "primary danger" }, "Borrar para siempre")), msg);
  }

  /** Primera vez (o cuando cambian los avisos): leer y aceptar antes de usar la app. */
  legalGate(onAccept: () => void) {
    const box = h("input", { type: "checkbox", id: "lg-ok" });
    const go = h("button", { class: "primary", disabled: true }, "Aceptar y continuar");
    box.onchange = () => { go.disabled = !box.checked; };
    go.onclick = () => { this.c.prefs.legal = LEGAL.version; this.c.savePrefs(); this.el?.remove(); this.el = null; onAccept(); };
    this.open("Antes de empezar", "gate",
      h("p", null, LEGAL.summary),
      ...LEGAL.sections.map((sec) => h("details", { class: "legal" }, h("summary", null, sec.title),
        ...sec.items.map(([t, txt]) => h("div", null, h("h4", null, t), h("p", null, txt))))),
      h("label", { class: "pref", for: "lg-ok" }, box, h("span", null, "Leí y acepto los términos de uso, el aviso de privacidad y los demás avisos.")),
      go);
  }
  get legalAccepted() { return this.c.prefs.legal === LEGAL.version; }

  /** Inicio: el menú principal, fuera de la hoja de edición. */
  home() {
    const { cloud, claudeLib, ed } = this.c;
    this.homeMode = true;
    const learn = () => {
      if (this.c.songId) { this.leaveHome(); this.c.refresh(); this.c.learn(); }
      else { this.c.toast("Elige una canción y vuelve a tocar Aprender, o ábrelo desde el menú → Vista."); this.library(); }
    };
    const resume = () => { this.homeMode = false; this.el?.remove(); this.el = null; this.c.refresh(); };
    const row = (icon2: string, label: string, sub: string, fn: () => void, cls = "") => h("button", { class: `homerow ${cls}`, onclick: fn },
      h("span", { class: "ri", "aria-hidden": "true" }, ico(icon2)), h("span", { class: "rt" }, h("b", null, label), sub ? h("small", null, sub) : null), h("span", { class: "rgo", "aria-hidden": "true" }, ico("chev")));
    const account = claudeLib ? null : cloud.session
      ? h("button", { class: "ghost homeacct", onclick: async () => { await this.c.unloadSong(); await cloud.logout(); this.homeMode = false; this.login(true); } }, "Cerrar sesión")
      : h("button", { class: "ghost homeacct", onclick: () => this.login(true) }, "Entrar");
    const who = claudeLib ? "Con tu cuenta de Claude" : cloud.session ? `Hola, ${cloud.session.username}${cloud.session.isAdmin ? " (administrador)" : ""}${cloud.canSave ? "" : " · sin nube todavía"}` : "Sin cuenta: lo que escribas queda en este dispositivo";
    // Seguir donde te quedaste: una vista de la primera hoja de la partitura abierta.
    let hero: HTMLElement;
    if (this.c.songId) {
      const sheet = h("div", { class: "herosheet", "aria-hidden": "true" });
      // Copia del primer renglón ya dibujado (la partitura sigue debajo); si aún no se dibuja, se reintenta.
      const fill = () => {
        if (!sheet.isConnected && sheet.childElementCount) return true;
        const svgs = [...document.querySelectorAll<SVGSVGElement>("#score .at-surface svg")].filter((x) => x.getBoundingClientRect().height > 80 || Number(x.getAttribute("height")) > 80);
        const first = svgs.slice(0, 3).sort((a, b) => b.childElementCount - a.childElementCount)[0]; // el primero suele traer solo el título
        if (!first) return false;
        const c = first.cloneNode(true) as SVGElement; c.removeAttribute("id"); c.removeAttribute("style");
        const w = Number(first.getAttribute("width")) || first.getBoundingClientRect().width, hh = Number(first.getAttribute("height")) || first.getBoundingClientRect().height;
        if (w && hh) { c.setAttribute("viewBox", `0 0 ${w} ${hh}`); c.removeAttribute("width"); c.removeAttribute("height"); }
        // alphaTab aplica su tipografía musical a «.at-surface.at<n> .at»: el contenedor copia esas clases.
        const surf = first.closest(".at-surface");
        const wrap = h("div", { class: surf ? surf.className : "" });
        wrap.style.cssText = "position:static;width:100%;height:auto";
        wrap.append(c);
        sheet.replaceChildren(wrap);
        return true;
      };
      if (!fill()) { let n = 0; const t = window.setInterval(() => { if (fill() || ++n > 20 || !this.homeMode) clearInterval(t); }, 500); }
      const tr = ed.score.tracks[ed.cursor.t];
      hero = h("section", { class: "homehero" }, sheet,
        h("div", { class: "herobody" },
          h("p", { class: "heroeye" }, "Seguir donde te quedaste"),
          h("h3", { class: "herotitle" }, ed.score.title || "Sin título"),
          h("p", { class: "heromuted" }, `${tr?.name ?? ""}, compás ${ed.cursor.b + 1} de ${ed.score.masterBars.length}`),
          h("div", { class: "inline" },
            h("button", { class: "primary", onclick: resume }, ico("pen"), "Continuar"),
            h("button", { class: "ghost", onclick: () => { resume(); this.c.engine.playPause(); } }, ico("play"), "Escuchar"))));
    } else {
      hero = h("section", { class: "homehero empty" }, h("div", { class: "herobody" },
        h("h3", { class: "herotitle" }, "Empieza una canción"),
        h("p", { class: "heromuted" }, "Escríbela desde cero, ábrela de tu biblioteca o tráela de Guitar Pro, MusicXML o PDF."),
        h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => this.newSong() }, ico("plus"), "Nueva canción"), h("button", { class: "ghost", onclick: () => this.importDialog() }, "Importar archivo"))));
    }
    // Lo que más usas sube y lo demás queda en «Más». Hasta que haya de dónde aprender, el orden de siempre.
    const P = this.c.prefs as unknown as Record<string, unknown>, usos = (P["home:usos"] ??= {}) as Usos, fijo = P["home:fijo"] === true;
    const cuenta = (id: string, fn: () => void) => () => { usar(usos, id, Date.now()); this.c.savePrefs(); fn(); };
    const HACER: [string, string, string, string, () => void][] = [
      ["escribir", "lines", "Escribir y arreglar", "Tablatura, partitura y acordes", () => this.library()],
      ["vivo", "doc", "Tocar en vivo", "Hojas de acordes y repertorios", () => void this.escenario()],
      ["aprender", "guitar", "Aprender una canción", "Guitarra, bajo y piano en 3D", learn],
      ["instrumentos", "wave", "Instrumentos", "Míralos, óyelos y tócalos en 3D", () => this.c.gallery()],
      ["practica", "play", "Práctica del día", "Quince minutos con lo que más te cuesta", () => void this.diario("rutina")],
      ["oido", "ear", "Entrenar el oído", "Intervalos, acordes y dictados con tus canciones", () => void this.train("oido")],
      ["idea", "idea", "Guardar una idea", "Graba y se guarda con su tono y su tempo", () => void this.compose("cuaderno")],
      ["transcribir", "wave", "Transcribir una grabación", "De audio a pistas con tablatura", () => void this.transcribe()]];
    const MUSICA: typeof HACER = [
      ["canciones", "shelf", "Mis canciones", "Biblioteca, carpetas y muestras", () => this.library()],
      ["nueva", "plus", "Nueva canción", "Por estilo: rock, corrido, cumbia…", () => this.newSong()],
      ["importar", "in", "Importar", "Guitar Pro, MusicXML, PDF", () => this.importDialog()],
      ["leer", "shelf", "Leer hoja o tablatura", "De una captura, foto o PDF, con letra y acordes", () => void this.leer()]];
    const todo = [...HACER, ...MUSICA], fila = (k: string) => { const [id, ic, a, b, fn] = todo.find((x) => x[0] === k)!; return row(ic, a, b, cuenta(id, fn)); }, orden = fijo ? null : acomoda(todo.map((x) => x[0]), usos, Date.now());
    const lista = (l: typeof HACER) => h("div", { class: "homelist" }, l.map((x) => fila(x[0])));
    const cambia = (on: boolean) => { P["home:fijo"] = on; this.c.savePrefs(); this.home(); };
    const secciones: HTMLElement[] = orden
      ? [h("h3", { class: "homelabel" }, "Lo que más usas"), h("div", { class: "homelist", "data-orden": "uso" }, orden.top.map(fila)),
        h("details", { class: "homemas", open: P["home:mas"] === true, ontoggle: (e: Event) => { const on = (e.currentTarget as HTMLDetailsElement).open; if (on !== (P["home:mas"] === true)) { P["home:mas"] = on; this.c.savePrefs(); } } }, h("summary", null, `Más (${orden.rest.length})`), h("div", { class: "homelist" }, orden.rest.map(fila)), h("button", { class: "linkbtn", onclick: () => cambia(true) }, "Prefiero el orden de siempre"))]
      : [h("h3", { class: "homelabel" }, "¿Qué vas a hacer?"), lista(HACER), h("h3", { class: "homelabel" }, "Tu música"), lista(MUSICA), ...(fijo ? [h("button", { class: "linkbtn", onclick: () => cambia(false) }, "Acomodar según lo que más uso")] : [])];
    const tab = (icon2: string, label: string, on: boolean, fn: () => void) => h("button", { class: on ? "on" : "", "aria-current": on ? "page" : undefined, onclick: fn }, ico(icon2), h("span", null, label));
    this.open("MusicFees", "gate",
      h("div", { class: "homehead" }, h("img", { src: `${import.meta.env.BASE_URL}icons/icon-192.png`, alt: "", class: "login-logo" }), h("b", { class: "homebrand" }, "MusicFees"), account),
      hero,
      this.c.prefs.tour ? null : h("section", { class: "hometour", "aria-label": "Primer recorrido" }, h("b", null, "¿Primera vez aquí?"), h("p", null, "Tres minutos con una canción de práctica. ¿Qué quieres hacer?"),
        h("div", { class: "tourpick" }, ...PATHS.map(([p, t, sub]) => h("button", { onclick: () => void this.tour(p) }, h("b", null, t), h("small", null, sub)))), h("button", { class: "linkbtn", onclick: () => { this.c.prefs.tour = "no"; this.c.savePrefs(); this.home(); } }, "Ahora no")),
      this.backupDue() ? h("button", { class: "homenote", onclick: () => void this.backupSheet() }, h("b", null, "Descarga un respaldo"), h("small", null, "Hace más de un mes que no guardas una copia fuera de este dispositivo.")) : null,
      ...secciones,
      h("h3", { class: "homelabel" }, "Ajustes y ayuda"),
      h("div", { class: "homelist" },
        row("gear", "Preferencias", "Vista, sonido y accesibilidad", () => this.prefsSheet()),
        row("hand", "Gestos", "Qué se toca, se arrastra y se mantiene", () => this.gestos()),
        row("help", "Ayuda", "Atajos de teclado", () => this.help()),
        row("doc", "Avisos legales", "Términos, privacidad y licencias", () => this.about("avisos")),
        !claudeLib && cloud.session?.isAdmin ? row("people", "Cuentas", "Crear y administrar cuentas", () => this.users()) : null),
      h("p", { class: "note center" }, `${who}. MusicFees ${APP_VERSION}, gratis y sin anuncios.`),
      h("nav", { class: "hometabs", "aria-label": "Secciones" },
        tab("home", "Inicio", true, () => this.home()),
        tab("shelf", "Biblioteca", false, cuenta("canciones", () => this.library())),
        tab("doc", "En vivo", false, cuenta("vivo", () => void this.escenario())),
        tab("guitar", "Aprender", false, cuenta("aprender", learn))));
    this.el?.classList.add("home");
  }

  /** Guía de gestos, con el dedo que los hace. */
  gestos() { this.open("Gestos", "full", h("p", { class: "note" }, "Lo que se puede hacer con los dedos en cada pantalla."), ...GUIA.map(([t, l]) => h("section", { class: "sec guia" }, h("h3", null, t), h("ul", null, l.map(([g, a, b]) => h("li", null, h("span", { class: "guia-m" }, mano(g)), h("span", null, h("b", null, a), h("small", null, b)))))))); }
  async tour(p: Path) { this.leaveHome(); this.close(); await startTour(p, this.c.tour()); }
  tourSheet() { this.open("Primer recorrido", "full", h("p", { class: "note" }, "Tres minutos con una canción de práctica. Avanza cuando tú haces cada paso."), h("div", { class: "tourpick" }, ...PATHS.map(([k, t, sub]) => h("button", { onclick: () => void this.tour(k) }, h("b", null, t), h("small", null, sub))))); }
  /** Historial visible: junto a la partitura, para ver cada estado sin cerrar la lista. */
  private histo: { el: HTMLElement; draw: () => void } | null = null;
  historyMoved() { if (this.histo && this.histo.el === this.el) this.histo.draw(); else if (this.histo) { this.histo = null; if (this.c.ed.peeking !== null) this.c.ed.endPeek(); } }
  historySheet() {
    const l = historyList(this.c.ed, (b) => { if (b < this.c.ed.score.masterBars.length) this.c.ed.setCursor({ b, i: 0 }, true); });
    this.open("Historial de cambios", "dock", h("p", { class: "note" }, "Toca un paso para ver cómo estaba la canción. No cambia nada hasta que digas «Regresar aquí»."), l.box); this.histo = { el: this.el!, draw: l.draw };
  }

  /** Tocar en vivo (Escenario): módulo aparte, se baja la primera vez que se abre. */
  /** Banda virtual sobre la canción abierta: batería, bajo y acompañamiento que siguen sus acordes. */
  async bandSheet() {
    const { ed } = this.c, [band, song] = await Promise.all([import("../band/band"), import("../band/cancion")]);
    const mbs = ed.score.masterBars, withChords = song.chordsPerBar(ed.score).filter((x) => x.length).length;
    let styleId = (this.c.prefs["esc:band"] as string) ?? "pop";
    const parts = { drums: true, bass: true, comp: false };
    const pc2 = await import("../band/percu"); let players = new Set<import("../band/percu").Player>(), clave = "auto";
    const percEl = h("div", { class: "menu-tabs", role: "group", "aria-label": "Percusionista" });
    const drawPerc = () => percEl.replaceChildren(...pc2.PLAYERS.map(([k, l]) => h("button", { "aria-pressed": players.has(k), onclick: () => { if (players.has(k)) players.delete(k); else players.add(k); drawPerc(); } }, l)));
    const suggest = () => { players = new Set(pc2.DEFAULT_PLAYERS[styleId] ?? []); drawPerc(); };
    drawPerc();
    const claveIn = h("select", { id: "bd-clave", onchange: () => { clave = claveIn.value; } }, ...([["auto", "La de la canción"], ["son32", "Son 3-2"], ["son23", "Son 2-3"], ["rumba32", "Rumba 3-2"], ["rumba23", "Rumba 2-3"], ["bossa32", "Bossa"]] as [string, string][]).map(([v, l]) => h("option", { value: v }, l))) as HTMLSelectElement;
    const stylesEl = h("div", { class: "menu-tabs", role: "group", "aria-label": "Estilo" });
    // Los ritmos propios y los de la región solo están escritos para su compás: si la canción va en otro, se dice.
    const fitNote = () => { const st = band.STYLES.find((x) => x.id === styleId), m = `${mbs[0].timeSignatureNumerator}/${mbs[0].timeSignatureDenominator}`; return !st || !(st.region || st.own) || st.meters[m] ? "" : `«${st.name}» va en ${Object.keys(st.meters).join(" o ")} y tu canción en ${m}: saldría un ritmo sencillo, no ese.`; };
    const drawStyles = () => stylesEl.replaceChildren(...band.STYLES.map((x) => h("button", { "aria-pressed": x.id === styleId, onclick: () => { styleId = x.id; this.c.prefs["esc:band"] = x.id; this.c.savePrefs(); drawStyles(); } }, x.name)), h("p", { class: "note", style: "flex-basis:100%" }, fitNote()));
    drawStyles();
    const chk = (k: keyof typeof parts, label: string) => h("label", { class: "inline" }, h("input", { type: "checkbox", checked: parts[k], onchange: (e: Event) => { parts[k] = (e.target as HTMLInputElement).checked; } }), label);
    const go = h("button", { class: "primary", onclick: () => {
      const st = band.STYLES.find((x) => x.id === styleId) ?? band.STYLES[1];
      const sel = (["drums", "bass", "comp"] as const).filter((k) => parts[k]), who = pc2.PLAYERS.filter(([k]) => players.has(k)), name = song.PART_NAME;
      if (!sel.length && !who.length) { this.c.toast("Elige al menos una parte."); return; }
      const cl = clave === "auto" ? song.songClave(ed.score) : { clave: clave.slice(0, -2) as import("../band/percu").ClaveKind, threeFirst: clave.endsWith("32") };
      const ops = song.bandOps(ed.score, st, [...sel], who.map(([k]) => k), cl);
      ed.commit(ops); this.close();
      this.c.toast(`Banda de ${st.name.toLowerCase()} agregada: ${[...sel.map((k) => name[k].toLowerCase()), ...who.map(([, l]) => l.toLowerCase())].join(", ")}. Deshacer la quita.`);
    } }, "Agregar la banda");
    this.open("Banda virtual", "full",
      h("p", { class: "note" }, withChords ? `Sigue los acordes de la canción (${withChords} de ${mbs.length} compases tienen cifrado; los demás siguen con el anterior). El coro suena más lleno, entra con platillo y antes de cambiar de sección hay redoble.` : "La canción no tiene cifrados. Escribe acordes (Herramientas → Biblioteca de acordes) o usa el Taller armónico, y vuelve aquí."),
      h("div", { class: "sec" }, h("h3", null, "Estilo"), stylesEl, h("button", { class: "ghost", onclick: () => void this.crear("ritmos") }, "Dibujar mi ritmo")),
      h("div", { class: "sec" }, h("h3", null, "Partes"), chk("drums", "Batería"), chk("bass", "Bajo"), chk("comp", "Acompañamiento")),
      h("div", { class: "sec" }, h("h3", null, "Percusionista"), h("div", { class: "inline" }, h("button", { class: "ghost", onclick: suggest }, "Lo usual en este estilo")), percEl, h("div", { class: "field" }, h("label", { for: "bd-clave" }, "Clave"), claveIn)),
      h("div", { class: "inline" }, go),
      h("p", { class: "note" }, "Queda escrita nota por nota en pistas nuevas: cámbiala como cualquier otra. Para ensayar con una hoja del Escenario, elige el sonido «Banda virtual» al tocar."));
  }
  /** Segunda voz y contracanto (función 6 del plan 2): una pista nueva que acompaña a la melodía. */
  async secondVoice() {
    const { ed } = this.c;
    if (kindOf(ed.track) === "drums") { this.c.toast("Ponte en la pista de la melodía (no en la batería)."); return; }
    const [{ secondVoice }, { rebuild }] = await Promise.all([import("../compose/voices"), import("../compose/hum")]);
    const mbs = ed.score.masterBars, tr = ed.track;
    const a = ed.sel ? Math.min(ed.sel.a.b, ed.sel.z.b) : 0, z = ed.sel ? Math.max(ed.sel.a.b, ed.sel.z.b) : mbs.length - 1;
    const base = mbs[a].start, mel: { s: number; e: number; midi: number }[] = [];
    for (let b = a; b <= z; b++) for (const bt of tr.staves[0].bars[b]?.voices[0]?.beats ?? []) {
      if (bt.isRest || !bt.notes.length) continue;
      const s0 = mbs[b].start + bt.playbackStart - base, e0 = s0 + bt.playbackDuration;
      if (bt.notes.every((n) => n.isTieDestination) && mel.length) { mel[mel.length - 1].e = e0; continue; }
      mel.push({ s: s0, e: e0, midi: Math.max(...bt.notes.map((n) => n.realValue)) });
    }
    if (mel.length < 2) { this.c.toast(`«${tr.name}» casi no tiene notas${ed.sel ? " en la selección" : ""}.`); return; }
    const m0 = mbs[0], ks = Number(m0.keySignature) || 0, minor = Number(m0.keySignatureType) === 1, maj = ((ks * 7) % 12 + 12) % 12;
    const key = { pc: minor ? (maj + 9) % 12 : maj, minor };
    const barTicks = mbs.slice(a, z + 1).map((m) => Math.round(m.calculateDuration()));
    const make = (mode: "3up" | "3down" | "6down" | "counter", label: string) => () => {
      const notes = secondVoice(mel, key, mode, barTicks[0]);
      const bars = rebuild(notes.map((n) => ({ s: n.s, e: n.e, notes: [{ pitch: n.midi, fx: [] }] })), barTicks, 240);
      const t = ed.score.tracks.length;
      const ops: Op[] = [{ k: "trackAdd", preset: mode === "counter" ? "strings" : "voice", name: label } as Op, ...bars.map((beats, i) => ({ k: "setVoice", t, b: a + i, v: 0, beats }) as Op)];
      ed.commit(ops); this.close();
      this.c.toast(`Pista «${label}» agregada (${notes.length} notas). Deshacer la quita.`);
    };
    const keyName = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"][key.pc] + (key.minor ? " menor" : " mayor");
    this.open("Segunda voz", "dock",
      h("p", { class: "note" }, `Sobre «${tr.name}»${ed.sel ? `, compases ${a + 1}–${z + 1}` : ""}, en ${keyName} (la armadura de la canción). Se agrega como pista nueva para que la escuches, la cambies o la borres.`),
      h("div", { class: "menu-grid" },
        h("button", { onclick: make("3up", "Terceras arriba") }, "Terceras arriba", h("small", null, "La segunda voz clásica de dúo")),
        h("button", { onclick: make("3down", "Terceras abajo") }, "Terceras abajo", h("small", null, "Más cálida, debajo de la melodía")),
        h("button", { onclick: make("6down", "Sextas abajo") }, "Sextas abajo", h("small", null, "Más abierta, como mariachi o bolero")),
        h("button", { onclick: make("counter", "Contracanto") }, "Contracanto", h("small", null, "Responde en los huecos con notas del acorde"))));
    this.onCursor(() => { if (kindOf(ed.track) !== "drums") void this.secondVoice(); });
  }
  /** Cuantizar, swing y humanizar (función 9 del plan 2). */
  rhythmSheet() {
    const { ed } = this.c, where = ed.sel ? "en los compases seleccionados" : `en toda la pista «${ed.track.name}»`;
    const go = (fn: () => string) => () => this.c.toast(fn());
    this.open("Ritmo", "dock",
      h("p", { class: "note" }, `Se aplica ${where}. Todo se puede deshacer.`),
      h("div", { class: "sec" }, h("h3", null, "Cuantizar"),
        h("p", { class: "note" }, "Endereza lo transcrito o lo tocado: cada nota empieza y termina en la rejilla."),
        h("div", { class: "inline" }, ...([[960, "Negras"], [480, "Corcheas"], [240, "Semicorcheas"], [320, "Tresillos"]] as [number, string][]).map(([g, l]) => h("button", { class: "ghost", onclick: go(() => ed.quantize(g)) }, l)))),
      h("div", { class: "sec" }, h("h3", null, "Swing"),
        h("p", { class: "note" }, "Cambia cómo se tocan las corcheas o semicorcheas, sin cambiar lo escrito (como el «swing» de Guitar Pro)."),
        h("div", { class: "inline" }, ...([[0, "Parejo"], [2, "Corcheas en tresillo"], [1, "Semicorcheas en tresillo"], [4, "Corchea con puntillo"]] as [number, string][]).map(([f, l]) => h("button", { class: "ghost", onclick: go(() => ed.swing(f)) }, l)))),
      h("div", { class: "sec" }, h("h3", null, "Humanizar"),
        h("p", { class: "note" }, "Varía un poco la fuerza de cada golpe y marca los tiempos fuertes, para que no suene a máquina. El reproductor no permite correr cada nota unos milisegundos, así que solo cambia la fuerza."),
        h("div", { class: "inline" }, h("button", { class: "ghost", onclick: go(() => ed.humanize(1)) }, "Poco"), h("button", { class: "ghost", onclick: go(() => ed.humanize(2)) }, "Más"))));
    this.onCursor(() => this.rhythmSheet());
  }
  /** Ideas (fase 16), cargada aparte. */
  async ideas(tab?: "sigue" | "cambia" | "porque" | "modula" | "revisa") {
    try { (await import("../ideas/ideasUi")).ideasSheet(this, tab); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); }
  }
  /** Desarrollar y Arreglar (fase 17), cargadas aparte. */
  async desarrollar(tab?: import("../arreglo/ui").DevTab) { try { (await import("../arreglo/ui")).desarrollarSheet(this, tab); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Fase 19: buscar tarareando, banda que te sigue y pedir con palabras. */
  async viva(which: "tararear" | "seguir" | "pedir", text = "") { try { const m = await import("../viva/ui"); if (which === "tararear") await m.tararearSheet(this); else if (which === "seguir") await m.seguirSheet(this); else m.pedirSheet(this, text); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  async arreglar(tab?: import("../arreglo/ui").ArrTab) { try { (await import("../arreglo/ui")).arreglarSheet(this, tab); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Percusión (fase 15), cargada aparte. */
  async percusion(which: "clave" | "golpes") {
    try { if (which === "clave") (await import("../band/claveUi")).claveSheet(this); else (await import("../compose/golpesUi")).golpesSheet(this); }
    catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); }
  }
  /** Ventanas para componer (fase 9), cargadas aparte. */
  /** Estudio de grabación: espectro, condiciones y notas. */
  async estudio(toma?: string) { try { (await import("../compose/labUi")).labSheet(this, toma); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Entrada de sonido: micrófono, instrumento directo o mezcladora. */
  async entrada() { try { (await import("../audio/entradaUi")).entradaSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Fase 28: práctica del día, avance y retos. */
  /** Mezcla en un cuarto, cambios dibujados y pedalera. */
  async sonido(which: "cuarto" | "cambios" | "pedalera", t?: number) { try { if (which === "cuarto") (await import("../sonido/cuartoUi")).cuartoSheet(this); else if (which === "cambios") (await import("../sonido/cambiosUi")).cambiosSheet(this, t); else (await import("../sonido/pedaleraUi")).pedaleraSheet(this, t); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Dos instrumentos, escena de la banda y clip de video. */
  async escena(which: "dos" | "banda" | "clip") { try { if (which === "dos") (await import("../compartir/dosUi")).dosSheet(this); else if (which === "banda") (await import("../compartir/escenaUi")).escenaSheet(this); else (await import("../compartir/clipUi")).clipSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Proyectos de disco. */
  async discos() { try { (await import("../compartir/discoUi")).discosSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  async diario(which: "rutina" | "avance" | "retos") { try { const m = await import("../diario/practicaUi"); if (which === "rutina") m.rutinaSheet(this); else if (which === "avance") m.avanceSheet(this); else m.retosSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Fase 27: afinación en vivo, mejor toma por compás, revisión asistida y practicar con la grabación. */
  async grabar(which: "afinacion" | "tomas" | "revisar" | "practica", id?: string) { try { if (which === "afinacion") (await import("../grabar/afinacionUi")).afinacionSheet(this); else if (which === "tomas") (await import("../grabar/tomasUi")).tomasSheet(this); else if (which === "revisar") await (await import("../grabar/revisionUi")).revisionSheet(this, id); else (await import("../grabar/practicaUi")).practicaSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  /** Fase 26: ensayo de letra, banco de versos y ritmos propios. */
  async crear(which: "ensayo" | "versos" | "ritmos") { try { if (which === "ritmos") (await import("../crear/ritmosUi")).ritmosSheet(this); else if (which === "versos") (await import("../crear/versosUi")).versosSheet(this); else (await import("../crear/ensayoUi")).ensayoSheet(this); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }
  async compose(which: "hum" | "cuaderno" | "taller" | "letra", start = false) {
    try {
      if (which === "taller") { (await import("../compose/tallerUi")).tallerSheet(this); return; }
      if (which === "letra") { (await import("../compose/letraUi")).letraSheet(this); return; }
    } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); return; }
    if (which === "hum") { try { (await import("../compose/capturaUi")).humSheet(this, start); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } return; }
    let m: typeof import("../compose/ui");
    try { m = await import("../compose/ui"); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); return; }
    await m.cuadernoSheet(this, async (text) => {
      const st = await import("../modules/escenario/store");
      const d = await st.putChart({ id: st.newChartId(), text, notes: "", shapes: {} });
      this.close(); void this.escenario({ chartId: d.id });
    });
  }
  /** Entrenar (fase 11): Oído y grábate encima. */
  async train(which: "oido" | "toma") {
    try {
      if (which === "oido") await (await import("../train/oidoUi")).oidoSheet(this);
      else (await import("../train/tomaUi")).tomaSheet(this);
    } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); }
  }
  async fallas() { (await import("./fallas")).fallasSheet(this); }
  /** Ventanas de práctica (fase 8), cargadas aparte. */
  async practice(which: "metro" | "passages" | "vocal" | "search" | "mapa") {
    let m: typeof import("../practice/ui");
    try { m = await import("../practice/ui"); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); return; }
    if (which === "metro") m.metroSheet(this);
    else if (which === "passages") m.passagesSheet(this);
    else if (which === "mapa") m.mapaSheet(this);
    else if (which === "vocal") m.vocalSheet(this);
    else await m.searchSheet(this, (id) => { this.close(); void this.escenario({ chartId: id }); });
  }
  async escenario(o: { chartId?: string; fromSong?: boolean } = {}) {
    let m: typeof import("../modules/escenario/view");
    try { m = await import("../modules/escenario/view"); }
    catch { this.c.toast("No se pudo abrir Tocar en vivo: revisa tu conexión y vuelve a intentar.", true); return; }
    this.leaveHome();
    this.el?.remove(); this.el = null; this.stack = [];
    const { cloud, claudeLib } = this.c;
    m.openEscenario({
      toast: this.c.toast, prefs: this.c.prefs, savePrefs: this.c.savePrefs,
      exit: () => this.home(),
      songForChart: () => this.songForChart(),
      librarySongs: async () => {
        const when = (t: number | string) => new Date(t).toLocaleDateString("es-MX", { dateStyle: "medium" });
        const out: { id: string; title: string; sub: string }[] = [];
        if (claudeLib && await claudeLib.ready) for (const x of await claudeLib.list()) out.push({ id: `claude-${x.id}`, title: x.title, sub: `Tu biblioteca · ${when(x.updated)}` });
        else if (cloud.session) for (const x of await cloud.mySongs()) out.push({ id: x.id, title: x.title, sub: `En la nube · ${when(x.updated_at)}` });
        for (const e of localList()) if (!out.some((x) => x.id === e.id)) out.push({ id: e.id, title: e.title, sub: `${e.id.startsWith("local-") ? "En este dispositivo" : "Abierta antes"} · ${when(e.updated)}` });
        return out;
      },
      songs: this.songPort(),
      cloudStage: !claudeLib && cloud.canSave ? { pull: (since) => cloud.stagePull(since), push: (rows) => cloud.stagePush(rows) } : null,
      practice: (id) => void (async () => { try { if (this.c.songId !== id) await this.c.openSong(id); this.c.learn(); } catch (e) { this.c.toast((e as Error).message, true); } })(),
      songFromFile: (bytes, name) => { const sc = importFile(bytes); if (!sc.title) sc.title = name.replace(/\.[^.]+$/, ""); return songChartData(sc); },
      leer: (files) => { void this.leer(files); },
      makeSong: async (x) => {
        try {
          const { buildBandSong } = await import("../band/song");
          const sc = buildBandSong(x);
          this.leaveHome(); this.close();
          await this.c.addSong(sc);
          this.c.toast(`«${sc.title}» es una canción con ${x.style.name.toLowerCase()}: guitarra o piano, bajo y batería. Cambia lo que quieras nota por nota.`);
        } catch (e) { this.c.toast(`No pude armar la canción: ${(e as Error).message}`, true); }
      },
    }, o);
  }
  /** Lo que Tocar en vivo usa de las canciones: leerlas sin abrirlas y escribir en ellas con el historial del editor. */
  private liveSubs = new Set<() => void>(); private liveOn = false;
  songPort(): import("../modules/escenario/link").SongPort {
    const c = this.c, ed = c.ed;
    if (!this.liveOn) { this.liveOn = true; let t = 0; ed.onChange(() => { if (!this.liveSubs.size) return; clearTimeout(t); t = window.setTimeout(() => this.liveSubs.forEach((f) => f()), 700); }); }
    const own = () => (ed.proposal ? fromJson(ed.proposal.base) : ed.score);
    return {
      openId: () => c.songId,
      onChange: (fn) => { this.liveSubs.add(fn); return () => { this.liveSubs.delete(fn); }; },
      read: async (id) => {
        if (c.songId === id) return own();
        const local = await loadLocalDoc(id).catch(() => null);
        if (id.startsWith("claude-") && c.claudeLib) { const j = await c.claudeLib.load(id.slice(7)).catch(() => null); return j ?? local ? fromJson((j ?? local)!) : null; }
        // Lo de este dispositivo que aún no sube manda sobre la nube; sin red (o si tarda), también.
        if (!id.startsWith("local-") && !ARTIFACT && navigator.onLine && !pendingSince(id)) {
          const row = await Promise.race([c.cloud.get(id).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
          if (row) { if (row.data !== local) await saveLocalDoc(id, row.data).catch(() => {}); return fromJson(row.data); }
        }
        return local ? fromJson(local) : null;
      },
      edit: async (id, make) => {
        if (c.songId !== id) await c.openSong(id);
        if (c.songId !== id || !ed.score.masterBars.length) throw new Error("No pude abrir la canción de esta hoja.");
        if (c.cloudAccess === "view") throw new Error("Esa canción es de otra persona y tu enlace es solo para ver.");
        if (ed.proposal) throw new Error("Esa canción tiene una propuesta abierta. Envíala o descártala y vuelve a intentar.");
        const ops = make(ed.score), was = ed.onBlocked; let no = "";
        ed.onBlocked = (m) => { no = m; };
        try { ed.commit(ops); } finally { ed.onBlocked = was; }
        if (no) throw new Error(no);
        return ed.score;
      },
      undo: () => { ed.undo(); return ed.score; },
      create: (sc) => c.addSong(sc),
      openEditor: (id) => void (async () => { try { if (c.songId !== id) await c.openSong(id); else { this.leaveHome(); c.refresh(); } } catch (e) { c.toast((e as Error).message, true); } })(),
    };
  }
  /** La selección (o el compás del cursor) se ve en la hoja en vivo de esta canción. */
  async mostrarEnVivo() {
    const c = this.c, ed = c.ed, id = c.songId; if (!id) { c.toast("Abre una canción primero.", true); return; }
    const s = ed.sel ? ordered(ed.sel) : null, a = s ? s.s.b : ed.cursor.b, z = s ? s.e.b : ed.cursor.b;
    try {
      const m = await import("../modules/escenario/link"), x = await m.showLive(ed.score, id, ed.cursor.t, a, z);
      c.toast(`${a === z ? `El compás ${a + 1}` : `Los compases ${a + 1} a ${z + 1}`} de «${ed.track.name}» ya se ${a === z ? "ve" : "ven"} en la hoja en vivo «${x.title}».`);
    } catch (e) { c.toast((e as Error).message, true); }
  }
  /** Acordes, secciones y medida de la canción abierta, para escribir una hoja de cifrado con ellos. */
  private songForChart() {
    if (!this.c.songId || !this.c.ed.score.masterBars.length) return null;
    return { id: this.c.songId, ...songChartData(this.c.ed.score) };
  }
  /** Pantalla de acceso. `gate` la deja sin botón de cerrar (al arrancar). */
  async login(gate = false) {
    const { cloud } = this.c;
    const user = h("input", { type: "email", id: "lg-user", autocomplete: "username", "aria-label": "Correo", placeholder: "tu@correo.com" });
    const pass = h("input", { type: "password", id: "lg-pass", autocomplete: "current-password", "aria-label": "Contraseña", placeholder: "Contraseña" });
    const msg = h("p", { class: "progress", "aria-live": "polite" });
    const go = h("button", { class: "primary" }, "Entrar");
    const offline = h("button", { type: "button", class: "ghost", onclick: () => { this.c.prefs.offline = true; this.c.savePrefs(); this.home(); } }, "Usar sin cuenta");
    const native = Capacitor.isNativePlatform();
    const google = h("button", { type: "button", class: "google", onclick: async () => {
      msg.textContent = native ? "Abriendo Google en el navegador; al terminar regresas aquí." : "Abriendo Google…";
      try { this.c.prefs.offline = false; this.c.savePrefs(); await cloud.loginGoogle(); } catch (err) { msg.textContent = (err as Error).message; }
    } }, h("span", { class: "g" }, "G"), "Entrar con Google");
    const forgot = h("button", { type: "button", class: "linkbtn", onclick: async () => {
      if (!user.value.includes("@")) { msg.textContent = "Escribe tu correo arriba y vuelve a tocar «Olvidé mi contraseña»."; user.focus(); return; }
      try { await cloud.resetPassword(user.value); msg.textContent = "Te mandamos un correo para crear una contraseña nueva."; } catch (err) { msg.textContent = (err as Error).message; }
    } }, "Olvidé mi contraseña");
    const form = h("form", { class: "login", onsubmit: async (e: Event) => {
      e.preventDefault();
      go.disabled = true; msg.textContent = "Entrando…";
      try {
        await cloud.login(user.value, pass.value);
        this.c.prefs.offline = false; this.c.savePrefs();
        this.c.toast(`Hola, ${cloud.session!.username}.`);
        this.home();
      } catch (err) { msg.textContent = (err as Error).message; }
      go.disabled = false;
    } }, h("div", { class: "field" }, h("label", { for: "lg-user" }, "Correo"), user), h("div", { class: "field" }, h("label", { for: "lg-pass" }, "Contraseña"), pass),
      h("div", { class: "inline" }, go, offline), forgot, msg);
    const intro = h("p", { class: "note" }, "Entra con tu cuenta para guardar tu música en la nube y abrirla en cualquier dispositivo. Si no tienes cuenta, crea una con Google o pídela al administrador.");
    const legal = h("p", { class: "note" }, "Al entrar o usar MusicFees aceptas los ", h("button", { type: "button", class: "linkbtn", onclick: () => this.about("avisos") }, "avisos legales"), ".");
    this.open("MusicFees", gate ? "gate" : "full", h("img", { src: `${import.meta.env.BASE_URL}icons/icon-192.png`, alt: "", class: "login-logo" }), intro, google, h("p", { class: "or" }, "o con tu correo"), form, legal);
    user.focus();
  }

  /** Contraseña nueva al volver del correo «Olvidé mi contraseña». */
  newPassword() {
    const { cloud } = this.c;
    const p1 = h("input", { type: "password", id: "np-1", autocomplete: "new-password", "aria-label": "Contraseña nueva", minlength: "10", maxlength: "72" });
    const p2 = h("input", { type: "password", id: "np-2", autocomplete: "new-password", "aria-label": "Repite la contraseña", minlength: "10", maxlength: "72" });
    const msg = h("p", { class: "progress", "aria-live": "polite" });
    const go = h("button", { class: "primary" }, "Guardar contraseña");
    const form = h("form", { class: "login", onsubmit: async (e: Event) => {
      e.preventDefault();
      if (p1.value !== p2.value) { msg.textContent = "Las dos contraseñas no coinciden."; return; }
      const bad = passwordProblem(p1.value, cloud.session?.email ?? "");
      if (bad) { msg.textContent = bad; return; }
      go.disabled = true; msg.textContent = "Guardando…";
      try { await cloud.setMyPassword(p1.value); cloud.recovering = false; this.c.toast("Contraseña nueva guardada."); this.home(); }
      catch (err) { msg.textContent = (err as Error).message; }
      go.disabled = false;
    } }, h("div", { class: "field" }, h("label", { for: "np-1" }, "Contraseña nueva (10 caracteres o más)"), p1),
      h("div", { class: "field" }, h("label", { for: "np-2" }, "Repítela"), p2), go, msg);
    this.open("Crea tu contraseña nueva", "gate", h("p", { class: "note" }, "Entraste con el enlace del correo. Escribe una contraseña nueva para tu cuenta."), form);
    p1.focus();
  }

  /** Administración de cuentas (solo administradores): src/ui/cuentas.ts, se carga al abrirla. */
  async users() { (await import("./cuentas")).usersSheet(this); }

  // ---------- versiones ----------
  async versionsSheet() {
    const { ed, cloud } = this.c, id = this.c.songId;
    if (!id) return;
    const list = h("div", { class: "trlist" }, h("p", { class: "note" }, "Cargando…"));
    const name = h("input", { type: "text", placeholder: "Nombre (por ejemplo: antes del solo)", "aria-label": "Nombre de la versión" });
    const fmt = (t: number) => new Date(t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
    const inCloud = this.c.isCloud && !!cloud.session;
    let onlyNamed = this.c.prefs["ver:named"] === true;
    const filt = h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué versiones ver" });
    const drawFilt = () => filt.replaceChildren(...([[false, "Todas"], [true, "Solo con nombre"]] as [boolean, string][]).map(([v, l]) => h("button", { "aria-pressed": v === onlyNamed, onclick: () => { onlyNamed = v; this.c.prefs["ver:named"] = v; this.c.savePrefs(); drawFilt(); void draw(); } }, l)));
    drawFilt();
    const draw = async () => {
      // Las de este dispositivo y las de la nube, juntas y de la más nueva a la más vieja.
      const [loc, rem] = await Promise.all([versions(id).catch(() => []), inCloud ? cloud.cloudVersions(id).catch(() => []) : Promise.resolve([])]);
      type V = { key: string; t: number; label: string; auto: boolean; size: number; where: "aquí" | "nube"; json: () => Promise<string | null>; del: () => Promise<unknown> };
      const all: V[] = [
        ...loc.map((v): V => ({ key: v.id, t: v.t, label: v.label, auto: v.auto, size: v.json.length, where: "aquí", json: async () => v.json, del: () => deleteVersion(v.id) })),
        ...rem.map((v): V => ({ key: v.id, t: Date.parse(v.created_at), label: v.label, auto: v.auto, size: v.size, where: "nube", json: () => cloud.cloudVersionData(v.id), del: () => cloud.deleteCloudVersion(v.id) })),
      ].sort((x, y) => y.t - x.t);
      const shown = onlyNamed ? all.filter((v) => !v.auto) : all;
      list.replaceChildren(...(shown.length ? shown.map((v) => {
        const restore = h("button", { class: "ghost", onclick: async () => {
          const json = await v.json();
          if (!json) { this.c.toast("No pude traer esa versión.", true); return; }
          ed.commit([{ k: "load", json }]); // se puede deshacer
          this.close();
          this.c.toast(`Volviste a la versión del ${fmt(v.t)}. Deshacer la quita.`);
        } }, "Restaurar");
        const del = h("button", { class: "ibtn", "aria-label": "Borrar versión", onclick: async () => { if (v.auto || confirm(`¿Borrar la versión «${v.label}»?`)) { await v.del(); draw(); } } }, icon("trash", 18));
        const diff = h("small", { class: "vdiff" });
        const cmp = h("button", { class: "ghost", onclick: async () => {
          const json = await v.json(); if (!json) return;
          const { changedBars, spans, takeBars } = await import("../score/merge");
          const r = changedBars(json, ed.json());
          diff.textContent = r.shape ? "Cambió la forma de la canción (pistas o número de compases): solo se puede restaurar completa." : r.bars.length ? `Distinto de lo actual en ${r.bars.length} compás${r.bars.length > 1 ? "es" : ""}: ${spans(r.bars)}.` : "Igual a lo que tienes ahora.";
          cmp.remove();
          if (!r.shape && r.bars.length) {
            // Fusionar: elegir qué compases traer de esa versión y quedarte con lo demás de la actual.
            const picks = new Set<number>();
            const box = h("div", { class: "vmerge" }, ...r.bars.map((b) => h("label", { class: "vpick" }, h("input", { type: "checkbox", onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) picks.add(b); else picks.delete(b); } }), ` ${b + 1}`)));
            const take = h("button", { class: "ghost", onclick: () => {
              if (!picks.size) { this.c.toast("Marca los compases que quieres traer de esa versión."); return; }
              const list = [...picks].sort((x, y) => x - y);
              ed.commit(takeBars(json, list));
              this.c.toast(`Traje ${list.length} compás${list.length > 1 ? "es" : ""} de esa versión (${spans(list)}). Lo demás sigue como lo tenías. Deshacer lo quita.`);
            } }, "Traer los compases marcados");
            diff.after(h("div", { class: "vmergebox" }, h("small", null, "Fusionar: marca los compases que te gustan más en esa versión."), box, take));
          }
        } }, "Comparar");
        return h("div", { class: "tr", style: "grid-template-columns:1fr auto" },
          h("div", { class: "nm" }, h("b", null, v.label || (v.auto ? "Automática" : "Versión")), h("small", null, `${fmt(v.t)} · ${Math.round(v.size / 1024)} KB · ${v.where === "nube" ? "☁ en la nube" : "en este dispositivo"}`), diff),
          h("span", { class: "acts" }, h("button", { class: "ghost", onclick: async () => { const json = await v.json(); if (!json) { this.c.toast("No pude traer esa versión.", true); return; } try { (await import("../compartir/diffUi")).diffSheet(this, json, v.label && !v.auto ? v.label : fmt(v.t)); } catch { this.c.toast("No pude abrir esa versión.", true); } } }, "Ver a color"), cmp, restore, del));
      }) : [h("p", { class: "note" }, onlyNamed ? "Todavía no nombras ninguna versión. Escribe un nombre arriba (por ejemplo «antes del puente nuevo») y guárdala." : "Todavía no hay versiones. Se toma una sola cada 10 minutos de edición, o guarda una ahora.")]));
    };
    this.open("Versiones", "full",
      h("form", { class: "inline", onsubmit: async (e: Event) => {
        e.preventDefault();
        const label = name.value.trim() || "Guardada a mano", json = ed.json(), title = ed.score.title || "Sin título";
        await addVersion(id, title, json, label);
        const up = inCloud ? await cloud.pushVersion(id, title, json, label, false) : false;
        name.value = ""; this.c.toast(up ? "Versión guardada aquí y en la nube." : "Versión guardada."); draw();
      } }, name, h("button", { class: "primary" }, "Guardar versión")),
      h("p", { class: "note" }, inCloud
        ? (cloud.has004 === false ? "En este dispositivo: las 20 automáticas más recientes y todas las que nombres. Para guardarlas también en la nube falta aplicar la migración 004 en Supabase."
          : "Las versiones con nombre se guardan aquí y en la nube; de las automáticas, una por hora sube a la nube (las 20 más recientes).")
        : "Las versiones se guardan en este dispositivo: las 20 automáticas más recientes y todas las que nombres. Con tu cuenta también se guardan en la nube."),
      filt, list);
    draw();
  }

  // ---------- papelera ----------
  async trashSheet() {
    const list = h("div", { class: "trlist" }, h("p", { class: "note" }, "Cargando…"));
    const fmt = (t: number) => new Date(t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
    const draw = async () => {
      const items = await trashList().catch(() => []);
      list.replaceChildren(...(items.length ? items.map((x) => {
        const back = h("button", { class: "ghost", onclick: async () => {
          const { fromJson } = await import("../score/model");
          const sc = fromJson(x.json);
          sc.title = sc.title || x.title;
          await deleteTrash(x.id);
          this.close();
          await this.c.addSong(sc);
          this.c.toast(`«${x.title}» volvió a tu biblioteca.`);
        } }, "Recuperar");
        const del = h("button", { class: "ibtn", "aria-label": `Borrar para siempre ${x.title}` }, icon("trash", 18));
        del.onclick = async () => {
          if (!del.dataset.armed) { del.dataset.armed = "1"; del.style.background = "#e5484d"; this.c.toast("Toca otra vez para borrarla para siempre."); return; }
          await deleteTrash(x.id); draw();
        };
        const days = 30 - Math.floor((Date.now() - x.t) / 86_400_000);
        return h("div", { class: "tr", style: "grid-template-columns:1fr auto" },
          h("div", { class: "nm" }, h("b", null, x.title), h("small", null, `Borrada el ${fmt(x.t)} · se elimina en ${days} ${days === 1 ? "día" : "días"}`)),
          h("span", { class: "acts" }, back, del));
      }) : [vacio("caja", "La papelera está vacía", "Lo que borres espera aquí 30 días, por si te arrepientes.")]));
    };
    this.open("Papelera", "full", list, h("p", { class: "note" }, "Las canciones borradas se guardan aquí, en este dispositivo, durante 30 días."));
    draw();
  }

  // ---------- rasgueos ----------
  strumSheet() {
    const { ed } = this.c;
    const sec = ed.sections.find((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e);
    const last = ed.score.masterBars.length - 1;
    type Scope = "sel" | "sec" | "all";
    let scope: Scope = ed.sel ? "sel" : sec && sec.e > sec.b ? "sec" : "sel";
    const range = (): { a: number; z: number } | undefined => scope === "sec" && sec ? { a: sec.b, z: sec.e } : scope === "all" ? { a: 0, z: last } : undefined;
    const show = (g: string) => g.replace(/\./g, "·").split("").join(" ");
    const mb = ed.masterBar, ts = `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`;
    const eighths = Math.round((mb.timeSignatureNumerator * 8) / mb.timeSignatureDenominator);
    const scopeEl = h("div", { class: "menu-tabs", role: "group", "aria-label": "Dónde aplicar" });
    const drawScope = () => scopeEl.replaceChildren(...([["sel", ed.sel ? "La selección" : `Compás ${ed.cursor.b + 1}`], ...(sec ? [["sec", `Sección «${sec.name}» (${sec.b + 1}–${sec.e + 1})`]] : []), ["all", "Toda la pista"]] as [Scope, string][]).map(([k, l]) => h("button", { "aria-pressed": k === scope, onclick: () => { scope = k; drawScope(); } }, l)));
    drawScope();
    const apply = (p: StrumPattern) => { this.close(); this.c.toast(ed.strum(p, range())); };
    const custom = h("input", { id: "strum-own", type: "text", value: "D.DU.UDU".slice(0, eighths).padEnd(eighths, "."), maxlength: eighths, spellcheck: "false", autocomplete: "off", class: "mono" }) as HTMLInputElement;
    const ownBtn = h("button", { class: "primary", onclick: () => {
      const g = custom.value.toUpperCase().replace(/·/g, ".");
      if (!/^[DUBX.]+$/.test(g) || g.length !== eighths) { custom.setAttribute("aria-invalid", "true"); this.c.toast(`Escribe ${eighths} símbolos (uno por corchea) con D, U, B, X o punto.`); return; }
      apply({ id: "propio", name: "Tu patrón", ts, grid: g });
    } }, "Aplicar mi patrón");
    custom.oninput = () => custom.removeAttribute("aria-invalid");
    this.open("Patrones de rasgueo", "full",
      h("p", { class: "note" }, "Toma el acorde escrito en cada compás (si un compás no tiene, sigue con el anterior) y lo reparte con el ritmo. D = abajo, U = arriba, B = solo el bajo, X = apagado, · = sostener."),
      scopeEl,
      h("div", { class: "menu-grid" }, STRUMS.map((p) => h("button", { onclick: () => apply(p) }, p.name, h("small", { class: "mono" }, `${p.ts}  ${show(p.grid)}`)))),
      h("div", { class: "sec" }, h("h3", null, "Dibuja tu patrón"),
        h("label", { class: "field", for: "strum-own" }, h("span", null, `${ts}: ${eighths} corcheas`), custom), h("div", { class: "inline" }, ownBtn)));
  }

  // ---------- comentarios por compás ----------
  commentsSheet(focusBar?: number) {
    const { ed } = this.c;
    const bar = focusBar ?? ed.cursor.b;
    const fmt = (t: number) => new Date(t).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
    let showDone = false;
    let voz: typeof import("../compartir/voz") | null = null, rec: import("../compartir/voz").VozRec | null = null, lvT = 0;
    const list = h("div", { class: "trlist" });
    const draw = () => {
      const all = ed.comments.filter((c) => showDone || !c.done);
      list.replaceChildren(...(all.length ? all.map((c) => h("div", { class: `tr cm${c.b === bar ? " on" : ""}${c.done ? " done" : ""}`, style: "grid-template-columns:1fr auto" },
        h("button", { class: "listbtn", onclick: () => { ed.gotoBar(c.b); this.close(); } }, `Compás ${c.b + 1}: ${c.text}`, h("small", null, `${c.by} · ${fmt(c.at)}${c.done ? " · resuelto" : ""}`), voz && voz.okVoz(c.voz) ? h("small", null, `Dura ${Math.round(c.voz.s)} s`) : null),
        h("span", { class: "acts" },
          h("button", { class: "ibtn", "aria-label": c.done ? "Marcar pendiente" : "Marcar resuelto", title: c.done ? "Marcar pendiente" : "Marcar resuelto", onclick: () => { ed.setCommentDone(c, !c.done); draw(); } }, c.done ? "↺" : "✓"),
          h("button", { class: "ibtn", "aria-label": "Borrar comentario", onclick: () => { ed.deleteComment(c.id); draw(); } }, icon("trash", 18))), voz && voz.okVoz(c.voz) ? h("audio", { class: "vz-au", controls: true, preload: "none", src: c.voz.a, "aria-label": `Nota de voz de ${c.by}, compás ${c.b + 1}` }) : null))
        : [vacio("voz", "Sin comentarios", "Escribe uno para el compás donde estás: tu dúo lo ve al instante.")]));
    };
    const text = h("textarea", { rows: 2, placeholder: `Comentario para el compás ${bar + 1} (ej. «aquí entra la segunda voz»)`, "aria-label": `Comentario para el compás ${bar + 1}`, maxlength: 500 });
    // Nota de voz: hasta 30 s, viaja dentro de la canción.
    const lv = h("span", { class: "vz-lv", "aria-hidden": "true" }), vsay = h("small", { class: "note", role: "status" }, "Hasta 30 segundos."), go = h("button", { type: "button", class: "ghost vz-go", "aria-pressed": false }, "● Nota de voz") as HTMLButtonElement;
    const idle = (t: string) => { clearInterval(lvT); rec = null; go.disabled = false; go.setAttribute("aria-pressed", "false"); go.textContent = "● Nota de voz"; lv.style.setProperty("--p", "0%"); vsay.textContent = t; };
    const end = async () => { const r = rec; if (!r) return; rec = null; go.disabled = true; const v = await r.stop(); if (!v) { idle("Salió muy corta o vacía y no se guardó."); return; } ed.addComment(bar, text.value, this.c.who(), v); text.value = ""; idle(`Guardada en el compás ${bar + 1}.`); draw(); };
    go.onclick = async () => {
      if (rec) { void end(); return; } go.disabled = true; try { voz ??= await import("../compartir/voz"); if (voz.vozRoom(ed.comments) < 150_000) { idle("Ya no caben más notas de voz en esta canción: borra alguna."); return; } if (this.c.engine.playing) this.c.engine.playPause(); rec = await voz.grabaVoz(() => void end()); } catch { idle("No pude usar el micrófono. Revisa el permiso."); return; }
      if (!go.isConnected) { rec.cancel(); rec = null; return; } go.disabled = false; go.setAttribute("aria-pressed", "true"); vsay.textContent = "Grabando…"; lvT = window.setInterval(() => { if (!rec) return; if (!go.isConnected) { rec.cancel(); rec = null; clearInterval(lvT); return; } lv.style.setProperty("--p", `${Math.round(rec.level() * 100)}%`); go.textContent = `■ Guardar (${Math.floor(rec.secs())} s)`; }, 100);
    };
    void Promise.all([import("../compartir/voz"), import("../compartir/compartir.css")]).then(([m]) => { voz = m; if (list.isConnected) draw(); }).catch(() => { /* sin notas de voz */ });
    const doneToggle = h("label", { class: "inline" }, h("input", { type: "checkbox", onchange: (e: Event) => { showDone = (e.target as HTMLInputElement).checked; draw(); } }), "Ver también los resueltos");
    this.open("Comentarios", "full",
      h("form", { class: "sec", onsubmit: (e: Event) => { e.preventDefault(); ed.addComment(bar, text.value, this.c.who()); text.value = ""; draw(); this.c.toast("Comentario agregado."); } },
        text, h("div", { class: "inline" }, h("button", { class: "primary" }, `Comentar el compás ${bar + 1}`), h("small", { class: "note" }, `Firmas como ${this.c.who()}`)), h("div", { class: "vz" }, go, lv, vsay)),
      doneToggle, list);
    draw();
  }

  // ---------- propuestas ----------
  proposalsSheet() {
    const { ed } = this.c;
    const fmt = (t: number) => new Date(t).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
    if (ed.proposal) {
      const title = h("input", { type: "text", placeholder: "Qué propones (ej. «otro final para el coro»)", "aria-label": "Título de la propuesta", maxlength: 80 });
      this.open("Tu propuesta", "full",
        h("p", { class: "note" }, `Llevas ${ed.proposalSize} cambio${ed.proposalSize === 1 ? "" : "s"}. Mientras propones, nada se guarda ni le llega al dúo: al enviarla, la canción vuelve a como estaba y tu propuesta queda en la lista para que la apliquen o la rechacen.`),
        h("form", { class: "inline", onsubmit: (e: Event) => { e.preventDefault(); this.close(); this.c.toast(ed.sendProposal(title.value, this.c.who())); } }, title, h("button", { class: "primary" }, "Enviar propuesta")),
        h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => this.close() }, "Seguir editando"),
          h("button", { class: "ghost danger", onclick: () => { ed.discardProposal(); this.close(); this.c.toast("Propuesta descartada: la canción quedó como estaba."); } }, "Descartar")));
      return;
    }
    const list = h("div", { class: "trlist" });
    const draw = () => {
      const all = ed.proposals;
      list.replaceChildren(...(all.length ? all.map((p) => h("div", { class: "tr", style: "grid-template-columns:1fr auto" },
        h("div", { class: "nm" }, h("b", null, p.title), h("small", null, `${p.by} · ${fmt(p.at)} · ${p.ops.length} cambio${p.ops.length === 1 ? "" : "s"}`)),
        h("span", { class: "acts" },
          h("button", { class: "primary", onclick: () => { this.close(); this.c.toast(ed.acceptProposal(p.id)); } }, "Aplicar"),
          h("button", { class: "ghost", onclick: () => { ed.rejectProposal(p.id); draw(); this.c.toast("Propuesta rechazada."); } }, "Rechazar"))))
        : [vacio("voz", "No hay propuestas pendientes", "Cuando alguien proponga un cambio, aquí lo escuchas antes de aplicarlo.")]));
    };
    this.open("Propuestas", "full",
      h("p", { class: "note" }, "Una propuesta es una idea de cambio que no toca la canción hasta que alguien la aplica: ideal para sugerir otro solo, otro ritmo o un arreglo sin borrar lo de tu dúo."),
      h("button", { class: "primary", onclick: () => { ed.startProposal(); this.close(); this.c.toast("Modo propuesta: edita libremente; envíala desde la barra azul de arriba."); } }, "Proponer cambios"),
      h("div", { class: "sec" }, h("h3", null, "Pendientes"), list));
    draw();
  }

  // ---------- obra completa ----------
  /** Secciones de la canción: ir, repetir en bucle, seleccionar, duplicar, mover, renombrar, borrar. */
  sectionsSheet() {
    const { ed, engine } = this.c;
    const list = h("div", { class: "trlist" });
    const draw = () => {
      const secs = ed.sections, loop = engine.loopRange;
      const cur = secs.findIndex((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e);
      if (secs.length === 1 && !ed.score.masterBars[0].section) { list.replaceChildren(vacio("partes", "Todavía sin partes", "Pon el cursor donde empieza el verso o el coro y márcalo abajo. Luego las mueves arrastrándolas.")); return; }
      flip(list, () => list.replaceChildren(...secs.map((x, k) => {
        const looping = !!loop && loop.s === x.b && loop.e === x.e;
        const btn = (label: string, aria: string, fn: () => void, cls = "ghost") => h("button", { class: cls, "aria-label": aria, onclick: fn }, label);
        const say = (m: string) => { if (m) this.c.toast(m); draw(); };
        const name = h("input", { type: "text", value: x.name, "aria-label": `Nombre de la sección ${k + 1}`, style: "max-width:9em" });
        name.onchange = () => { ed.renameSection(k, name.value); draw(); };
        const del = btn("Borrar", `Borrar la sección ${x.name}`, () => {
          if (!del.dataset.armed) { del.dataset.armed = "1"; del.style.background = "#e5484d"; this.c.toast("Toca otra vez para borrar la sección (se puede deshacer)."); return; }
          say(ed.deleteSection(k));
        });
        return h("div", { class: `tr sec-tr${k === cur ? " on" : ""}`, "data-k": `${x.name}${x.marker}`, style: `--c:${partColor(x.name)}`, role: "group", "aria-label": x.name }, h("span", { class: "asa", "aria-hidden": "true", title: "Arrastra para mover" }, "⠿"),
          h("div", { class: "nm", onclick: () => { ed.gotoBar(x.b); this.close(); }, style: "cursor:pointer" },
            h("b", null, `${x.marker ? `${x.marker} · ` : ""}${x.name}`), h("small", null, `Compás ${x.b + 1}${x.e > x.b ? `–${x.e + 1}` : ""} · ${x.e - x.b + 1} ${x.e > x.b ? "compases" : "compás"}${looping ? " · en bucle" : ""}`)),
          h("div", { class: "inline", style: "flex-wrap:wrap;gap:6px" },
            btn(looping ? "Quitar bucle" : "▶ Bucle", looping ? "Quitar el bucle" : `Tocar ${x.name} en bucle`, () => {
              if (looping) { engine.loopBars(null); engine.loop = false; say("Bucle quitado: se toca toda la canción."); return; }
              engine.loopBars({ s: x.b, e: x.e }); ed.gotoBar(x.b);
              if (!engine.playing) engine.playPause();
              say(`Tocando «${x.name}» en bucle.`);
            }, looping ? "primary" : "ghost"),
            btn("Seleccionar", `Seleccionar ${x.name} en todas las pistas`, () => { ed.selectSection(k); this.close(); this.c.toast(`«${x.name}» seleccionada: copia, transpón o aplica técnicas.`); }),
            btn("Duplicar", `Duplicar ${x.name}`, () => say(ed.dupSection(k))),
            btn("Exportar", `Exportar solo ${x.name}`, () => this.exportDialog({ scope: "range", range: { s: x.b, e: x.e, name: x.name } })),
            btn("↑", `Mover ${x.name} antes`, () => say(ed.moveSection(k, -1))),
            btn("↓", `Mover ${x.name} después`, () => say(ed.moveSection(k, 1))),
            name, del));
      })));
    };
    dragList(list, { axis: "y", item: ".sec-tr", handle: ".asa", onDrop: (a, b) => { const m = ed.placeSection(a, b); if (m) this.c.toast(m); draw(); } });
    const marks = ["Intro", "Verso", "Pre-coro", "Coro", "Puente", "Solo", "Outro"].map((n) => h("button", { class: "ghost", onclick: () => {
      const letter = String.fromCharCode(65 + ed.score.masterBars.filter((m, i) => m.section && i < ed.cursor.b).length);
      ed.barProp("section", `${letter}|${n}`); draw();
    } }, n));
    this.open("Secciones", "full",
      h("p", { class: "note" }, "Toca el nombre para ir. Las secciones se duplican, mueven y borran completas, en todas las pistas. Todo se puede deshacer."),
      list,
      h("div", { class: "sec" }, h("h3", null, `Marcar sección en el compás ${ed.cursor.b + 1}`), h("div", { class: "inline", style: "flex-wrap:wrap;gap:6px" }, ...marks)));
    draw();
  }
  /** Aplica una técnica a toda la selección. */
  techSheet() {
    const { ed } = this.c;
    const T: [NoteFx, string][] = [["palmMute", "Palm mute"], ["letRing", "Dejar sonar"], ["staccato", "Staccato"], ["accent", "Acento"], ["heavyAccent", "Acento fuerte"],
      ["ghost", "Nota fantasma"], ["dead", "Apagada (x)"], ["vibrato", "Vibrato"], ["hammer", "Ligado (hammer/pull)"], ["slide", "Slide"], ["harmonic", "Armónico"]];
    this.open("Técnica en la selección", "full",
      h("p", { class: "note" }, ed.sel ? `Se aplica a todas las notas seleccionadas${ed.sel.all ? " en todas las pistas" : ""}. Si ya todas la tenían, se quita.` : "Primero selecciona notas o compases (mantén el dedo sobre un tiempo)."),
      h("div", { class: "menu-grid" }, T.map(([fx, n]) => h("button", { disabled: !ed.sel, onclick: () => { this.close(); this.c.toast(ed.fxOnSelection(fx)); } }, n))));
  }
  /** Cambia la métrica de un rango y reacomoda las notas. */
  meterSheet() {
    const { ed } = this.c;
    const t = ed.sel ? ordered(ed.sel) : null;
    const s = t ? t.s.b : ed.cursor.b, e = t ? t.e.b : ed.cursor.b;
    const custom = h("input", { type: "text", placeholder: "Ej. 7/8", "aria-label": "Métrica", style: "max-width:6em" });
    const go = (ts: string) => { this.close(); this.c.toast(ed.changeMeter(ts)); };
    // Agrupación: cómo se siente por dentro. La siguen el barrado, la Banda, el metrónomo y el análisis.
    const grp = h("div", { class: "sec" }), drawGrp = () => {
      const g = groupsAt(ed.score, s), cur = g.groups.join("+"), opts = commonGroups(g.num, g.den); grp.hidden = !opts.length; if (!opts.length) return;
      if (!opts.some((o) => o.join("+") === cur)) opts.unshift(g.groups);
      const put = (v: string) => { ed.commit([{ k: "barProp", b: s, prop: "group", val: v }]); drawGrp(); (grp.querySelector('[aria-pressed="true"]') as HTMLElement | null)?.focus(); this.c.toast(`${g.num}/${g.den} en ${v} desde el compás ${s + 1}.`); };
      const own = h("input", { type: "text", id: "mt-grp", placeholder: opts[0].join("+"), style: "max-width:8em" }) as HTMLInputElement;
      grp.replaceChildren(h("h3", null, `Agrupación de ${g.num}/${g.den}`), h("p", { class: "note" }, `Vale desde el compás ${s + 1} hasta que cambie la métrica.`),
        h("div", { class: "menu-tabs", role: "group", "aria-label": "Agrupación" }, ...opts.map((o) => h("button", { "aria-pressed": o.join("+") === cur, onclick: () => put(o.join("+")) }, o.join("+")))),
        h("form", { class: "inline", onsubmit: (ev: Event) => { ev.preventDefault(); const v = own.value.replace(/\s/g, ""), n = v.split("+").map(Number); if (n.every((x) => x > 0) && n.reduce((a, z) => a + z, 0) === g.num) put(v); else this.c.toast(`Los grupos deben sumar ${g.num}, por ejemplo ${opts[0].join("+")}.`, true); } }, h("label", { for: "mt-grp" }, "Otra:"), own, h("button", { class: "ghost" }, "Usar")));
    }; drawGrp();
    this.open("Cambiar métrica", "full",
      h("p", { class: "note" }, `Compás ${s + 1}${e > s ? `–${e + 1}` : ""}. Las notas de todas las pistas se reacomodan en la métrica nueva: lo que cruza la barra de compás se parte y se liga, y se agregan o quitan compases si hace falta. Para un rango, selecciónalo antes.`),
      h("div", { class: "menu-grid" }, ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "9/8", "12/8"].map((ts) => h("button", { onclick: () => go(ts) }, ts))),
      h("form", { class: "inline", onsubmit: (ev: Event) => { ev.preventDefault(); if (custom.value.trim()) go(custom.value.trim()); } }, custom, h("button", { class: "ghost" }, "Aplicar")), grp);
  }

  // ---------- latencia ----------
  latencySheet() {
    const msg = h("p", { role: "status", "aria-live": "polite" }, "Ponte los audífonos o la bocina que usas al tocar. Al empezar sonarán 16 clics: toca el botón grande justo cuando oigas cada uno.");
    const pad = h("button", { class: "lat-pad", disabled: true, "aria-label": "Tocar al oír el clic" }, "Toca aquí al oír cada clic");
    let run: ReturnType<typeof startCalibration> | null = null;
    const hit = (e: Event) => { e.preventDefault(); if (!run) return; run.tap(); pad.textContent = `${run.count()}`; };
    pad.addEventListener("pointerdown", hit);
    const key = (e: KeyboardEvent) => { if (run && (e.key === " " || e.key === "Enter")) hit(e); };
    document.addEventListener("keydown", key);
    const start = h("button", { class: "primary", onclick: () => {
      start.disabled = true; pad.disabled = false; pad.textContent = "Escucha…";
      msg.textContent = "Toca al oír cada clic (también sirve la barra espaciadora).";
      run = startCalibration((ms) => {
        run = null; pad.disabled = true; start.disabled = false; start.textContent = "Medir otra vez";
        if (ms == null) { msg.textContent = "No alcancé a medir: hacen falta al menos 6 toques cerca de los clics. Inténtalo otra vez."; return; }
        setLatency(ms); drawNow();
        msg.textContent = `Latencia: ${ms} ms. ${ms > 120 ? "Es alta (pasa con Bluetooth): " : ""}Tocar en vivo ya ilumina cada compás cuando lo oyes, no cuando sale de la app.`;
      });
    } }, "Empezar la prueba");
    const now = h("p", { class: "note" });
    const drawNow = () => { now.textContent = `Ahora: ${latencyLabel()}. Cambia con los audífonos: mídela otra vez si cambias de Bluetooth a cable o a la bocina del teléfono.`; };
    drawNow();
    const reset = h("button", { class: "ghost", onclick: () => { setLatency(0); drawNow(); msg.textContent = "Latencia en 0 ms (sin ajuste)."; } }, "Quitar ajuste");
    this.open("Latencia del audio", "full", msg, pad, h("div", { class: "inline" }, start, reset), now);
    // Al cerrar la ventana se detiene la prueba.
    const watch = window.setInterval(() => { if (!pad.isConnected) { clearInterval(watch); run?.cancel(); run = null; document.removeEventListener("keydown", key); } }, 500);
  }

  // ---------- buscar y reemplazar ----------
  async findSheet() {
    const { ed } = this.c;
    const { planReplace, FX_NAMES } = await import("../score/replace");
    type K = "chord" | "fret" | "pitch" | "fx" | "text";
    const KINDS: [K, string, string, string][] = [
      ["chord", "Acorde", "Ej. F#m o Fa#m", "Ej. Gm (vacío: lo deja igual)"],
      ["fret", "Traste", "Ej. 3", "Ej. 5"],
      ["pitch", "Nota", "Ej. Do, Re#, Sol4", "Ej. Re"],
      ["fx", "Efecto", "", ""],
      ["text", "Texto", "Ej. Intro", "Ej. Introducción (vacío: lo borra)"],
    ];
    let kind: K = (localStorage.getItem("mf:find:kind") as K) || "chord";
    const tabs = h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué buscar" });
    const fxOpts = () => (Object.entries(FX_NAMES) as [string, string][]).map(([k, n]) => h("option", { value: k }, n));
    const fromIn = h("input", { type: "text", id: "find-from", autocomplete: "off" });
    const toIn = h("input", { type: "text", id: "find-to", autocomplete: "off" });
    const fromFx = h("select", { id: "find-from-fx" }, ...fxOpts());
    const toFx = h("select", { id: "find-to-fx" }, h("option", { value: "" }, "Quitar el efecto"), ...fxOpts());
    const strSel = h("select", { id: "find-str" }, h("option", { value: "0" }, "Cualquier cuerda"), ...Array.from({ length: Math.max(6, ed.track.staves[0].tuning.length) }, (_, i) => h("option", { value: String(i + 1) }, `Cuerda ${i + 1}`)));
    const scope = h("select", { id: "find-scope" }, h("option", { value: String(ed.cursor.t) }, `Solo «${ed.track.name}»`), h("option", { value: "-1" }, "Todas las pistas"));
    const result = h("p", { class: "note", role: "status", "aria-live": "polite" });
    const go = h("button", { class: "primary", type: "submit" }, "Reemplazar todo");
    const field = (id: string, label: string, ctl: HTMLElement) => h("label", { class: "field", for: id }, h("span", null, label), ctl);
    const form = h("form", { class: "find-form" });
    const query = () => ({
      kind, t: Number(scope.value), str: kind === "fret" ? Number(strSel.value) : 0,
      from: kind === "fx" ? fromFx.value : fromIn.value.trim(),
      to: kind === "fx" ? toFx.value : toIn.value.trim(),
    });
    const preview = () => {
      const q = query();
      if (!q.from) { result.textContent = "Escribe qué buscas; abajo te digo cuántas veces aparece."; go.disabled = true; return; }
      const r = planReplace(ed.score, q);
      if (r.error && q.from) { result.textContent = r.error; go.disabled = true; return; }
      result.textContent = r.count ? `${r.count} ${r.count === 1 ? "coincidencia" : "coincidencias"}${r.bars ? ` en ${r.bars} ${r.bars === 1 ? "compás" : "compases"}` : ""}.` : "No aparece en " + (q.t < 0 ? "la canción." : "esta pista.");
      go.disabled = !r.count || !r.ops.length;
    };
    const draw = () => {
      tabs.replaceChildren(...KINDS.map(([k, n]) => h("button", { type: "button", "aria-pressed": k === kind, onclick: () => { if (k !== kind) { fromIn.value = ""; toIn.value = ""; } kind = k; localStorage.setItem("mf:find:kind", k); draw(); } }, n)));
      const meta = KINDS.find((x) => x[0] === kind)!;
      fromIn.placeholder = meta[2]; toIn.placeholder = meta[3];
      form.replaceChildren(
        kind === "fx" ? field("find-from-fx", "Buscar", fromFx) : field("find-from", "Buscar", fromIn),
        kind === "fx" ? field("find-to-fx", "Cambiar por", toFx) : field("find-to", "Cambiar por", toIn),
        ...(kind === "fret" ? [field("find-str", "En la cuerda", strSel)] : []),
        field("find-scope", "Dónde", scope),
        result, h("div", { class: "inline" }, go));
      preview();
    };
    for (const el of [fromIn, toIn, fromFx, toFx, strSel, scope]) el.addEventListener(el.tagName === "INPUT" ? "input" : "change", preview);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const q = query(), r = planReplace(ed.score, q);
      if (r.error || !r.ops.length) { preview(); return; }
      this.ops(r.ops);
      this.close();
      this.c.toast(`Listo: ${r.count} ${r.count === 1 ? "cambio" : "cambios"}. Deshacer lo regresa todo de una vez.`);
    });
    this.open("Buscar y reemplazar", "full", tabs, form);
    draw();
    setTimeout(() => (kind === "fx" ? fromFx : fromIn).focus(), 50);
  }

  // ---------- instrumento MIDI ----------
  async midiToggle() {
    const { startMidi, stopMidi, midiOn } = await import("../editor/midiIn");
    if (midiOn()) { stopMidi(); this.c.toast("Instrumento MIDI desconectado."); return; }
    try {
      const names = await startMidi(this.c.ed, (m) => this.c.toast(m, true));
      this.c.toast(names.length ? `Conectado: ${names.join(", ")}. Toca para escribir; al soltar avanza.` : "No encontré instrumentos MIDI. Conéctalo (USB u OTG en el teléfono) y vuelve a intentar.");
    } catch (e) { this.c.toast((e as Error).message, true); }
  }

  // ---------- preferencias del editor ----------
  prefsSheet() {
    const { prefs, engine } = this.c;
    const toggle = (id: string, label: string, sub: string, on: boolean, set: (v: boolean) => void) => {
      const box = h("input", { type: "checkbox", id, checked: on });
      box.onchange = () => { set(box.checked); this.c.savePrefs(); };
      return h("label", { class: "pref", for: id }, box, h("span", null, label, h("small", null, sub)));
    };
    const quality = h("select", { id: "pf-q", "aria-label": "Calidad de audio" },
      [["auto", "Automática (ligera en teléfonos)"], ["high", "Alta"], ["light", "Ligera (más fluida)"]].map(([v, l]) => h("option", { value: v, selected: (prefs.audioQuality ?? "auto") === v }, l)));
    quality.onchange = async () => {
      prefs.audioQuality = quality.value; this.c.savePrefs();
      if (engine.fx) { await this.c.setFx(false); await this.c.setFx(true); this.c.toast("Motor de estudio reiniciado con la calidad nueva."); }
    };
    this.open("Preferencias del editor", "full",
      h("div", { class: "sec" }, h("h3", null, "Escribir"),
        toggle("pf-hear", "Oír cada nota al escribirla", "Suena la nota o la pieza de batería al ponerla", prefs.hearNotes !== false, (v) => { prefs.hearNotes = v; engine.hearNotes = v; }),
        toggle("pf-lefty", "Diapasón para zurdos", "Los trastes van de derecha a izquierda", prefs.lefty === true, (v) => { prefs.lefty = v; }),
        toggle("pf-focus", "Modo enfocado", "Muestra solo la pista que estás escribiendo", !this.c.ed.viewAll, (v) => { this.c.ed.viewAll = !v; this.c.ed.rerender(); })),
      h("div", { class: "sec" }, h("h3", null, "Vista"),
        toggle("pf-map", "Mapa de la canción", "La tira con las partes: tocas para ir, arrastras para moverlas", prefs.map !== false, (v) => { prefs.map = v; this.c.showMap(); }),
        toggle("pf-nb", "Acciones junto a la nota", "Al tocar una nota sale ahí una barra con lo que más se usa", prefs.noteBar !== false, (v) => { prefs.noteBar = v; }),
        toggle("pf-dd", "Deshacer con dos dedos", "En la partitura: un toque de dos dedos deshace y uno de tres rehace", prefs.dosDedos !== false, (v) => { prefs.dosDedos = v; }),
        toggle("pf-cont", "Vista continua", "La partitura en una línea horizontal que avanza", prefs.layout === "h", (v) => { prefs.layout = v ? "h" : "p"; engine.setLayout(!v); })),
      h("div", { class: "sec" }, h("h3", null, "Accesibilidad"),
        toggle("pf-big", "Botones grandes", "Teclas y botones más altos y letra más grande", prefs.big === true, (v) => { prefs.big = v; document.body.classList.toggle("big", v); }),
        toggle("pf-hc", "Alto contraste", "Colores más fuertes, bordes marcados y lo activo señalado también con forma, no solo con color", prefs.contrast === true, (v) => { prefs.contrast = v; document.body.classList.toggle("contrast", v); }),
        toggle("pf-rm", "Menos movimiento", "Sin desplazamientos suaves ni animaciones", prefs.still === true, (v) => { prefs.still = v; document.body.classList.toggle("still", v); }),
        toggle("pf-vib", "Vibrar en cada tiempo", "Al reproducir, el teléfono vibra en cada tiempo y más fuerte en el primero de cada compás: sirve para tocar sin mirar", prefs.vibrate === true, (v) => { prefs.vibrate = v; if (v && "vibrate" in navigator) navigator.vibrate(45); }),
        toggle("pf-ann", "Anunciar compases y notas", "Con lector de pantalla: el compás al reproducir y, al escribir, dónde está el cursor, qué notas hay y qué acorde es", prefs.announce === true, (v) => { prefs.announce = v; }),
        h("div", { class: "field" }, h("label", { for: "pf-name" }, "Tu nombre (en comentarios, propuestas y con tu dúo)"),
          (() => { const i = h("input", { id: "pf-name", type: "text", value: String(prefs.name ?? ""), maxlength: 30, placeholder: "Músico" }); i.onchange = () => { prefs.name = i.value.trim(); this.c.savePrefs(); }; return i; })()),
        h("p", { class: "note" }, "Con teclado: Ctrl + Espacio toca o pausa, Ctrl + ← → cambia de compás, Ctrl + ↑ ↓ de pista, Esc cierra ventanas. Todos los atajos en Ayuda → Atajos de teclado.")),
      h("div", { class: "sec" }, h("h3", null, "Batería y calor"),
        toggle("pf-saver", "Modo ahorro", "Audio ligero, sin animar el cursor ni resaltar notas al tocar; la partitura avanza por página", prefs.saver === true, async (v) => {
          prefs.saver = v; engine.setSaver(v);
          if (engine.fx) { await this.c.setFx(false); await this.c.setFx(true); }
          this.c.toast(v ? "Modo ahorro activado." : "Modo ahorro desactivado.");
        })),
      h("div", { class: "sec" }, h("h3", null, "Audio"), h("div", { class: "field" }, h("label", { for: "pf-q" }, "Calidad del motor de estudio"), quality),
        h("p", { class: "note" }, "La ligera quita el sobremuestreo de la distorsión, usa menos voces y una reverb más corta: suena casi igual y no se traba en teléfonos. Al exportar siempre se usa la alta."),
        h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => this.latencySheet() }, "Medir latencia del audio"), h("span", { class: "note" }, latencyLabel()), h("button", { class: "ghost", onclick: () => void this.entrada() }, "Entrada de sonido"))));
  }

  /** Un enlace ya hecho: copiarlo o mandarlo. */
  linkSheet(title: string, url: string, note: string) {
    const field = h("input", { type: "text", value: url, readonly: true, "aria-label": "Enlace" }), copy = h("button", { class: "primary", onclick: async () => { try { await navigator.clipboard.writeText(url); this.c.toast("Enlace copiado."); } catch { field.select(); this.c.toast("Selecciona y copia el enlace."); } } }, "Copiar enlace");
    this.open(title, "full", h("p", { class: "note" }, note), field, h("div", { class: "inline" }, copy, "share" in navigator ? h("button", { class: "ghost", onclick: () => navigator.share({ title: this.c.ed.score.title, url }).catch(() => {}) }, "Enviar…") : null));
  }

  async share(role: "edit" | "view" = "edit", days?: number | null) {
    const url = await this.c.shareSong(role, days);
    if (!url) return;
    const { cloud } = this.c;
    const field = h("input", { type: "text", value: url, readonly: true, "aria-label": "Enlace" });
    const copy = h("button", { class: "primary", onclick: async () => {
      try { await navigator.clipboard.writeText(url); this.c.toast("Enlace copiado."); } catch { field.select(); this.c.toast("Selecciona y copia el enlace."); }
    } }, "Copiar enlace");
    const shareBtn = "share" in navigator ? h("button", { class: "ghost", onclick: () => navigator.share({ title: this.c.ed.score.title, url }).catch(() => {}) }, "Enviar…") : null;
    const owner = this.c.cloudAccess === "owner";
    const roles = owner ? h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué puede hacer quien lo abra" },
      h("button", { "aria-pressed": role === "edit", onclick: () => { this.close(); void this.share("edit"); } }, "Editar contigo"),
      h("button", { "aria-pressed": role === "view", onclick: () => { this.close(); void this.share("view"); } }, "Solo ver y escuchar")) : null;
    const links = h("div", { class: "sec" });
    const drawLinks = async () => {
      if (!owner || !this.c.songId) { links.hidden = true; return; }
      const list = (await cloud.shares(this.c.songId)).filter((x) => !x.revoked_at && (!x.expires_at || Date.parse(x.expires_at) > Date.now()));
      if (!list.length) { links.hidden = true; return; }
      links.hidden = false;
      links.replaceChildren(h("h3", null, "Enlaces activos de esta canción"),
        ...list.map((x) => h("div", { class: "inline" },
          h("span", null, `${x.label === PAGE_LABEL ? "Página de la canción" : x.role === "view" ? "Solo ver" : "Editar"} · ${x.expires_at ? `vence ${new Date(x.expires_at).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}` : "sin fecha de vencimiento"}${url.endsWith(x.token) ? " · este" : ""}`),
          h("button", { class: "ghost", onclick: async (ev: Event) => {
            (ev.currentTarget as HTMLButtonElement).disabled = true;
            try { await cloud.revokeShare(x.token); void this.c.checkLiveKey(); this.c.toast("Enlace quitado: ya no abre la canción."); if (url.endsWith(x.token)) { this.close(); return; } await drawLinks(); }
            catch (e) { this.c.toast((e as Error).message, true); }
          } }, "Quitar"))),
        h("p", { class: "note" }, "Quitar un enlace no borra la canción: quien lo tenga ya no podrá abrirla ni guardar en ella."));
    };
    const note = owner
      ? (role === "view" ? "Quien abra este enlace puede ver y escuchar la canción, con sus comentarios y notas de voz, pero no guardar cambios en la nube." : "Quien abra este enlace puede escuchar y editar la canción contigo en vivo: verás su cursor en ámbar y sus cambios al instante. Puedes quitar el enlace cuando quieras.")
      : cloud.has005 === false ? "Quien abra este enlace puede editar la canción. Para enlaces que se puedan quitar, aplica supabase/migrations/005_enlaces_revocables.sql en Supabase."
      : "Este es el enlace con el que tú la abriste; quien lo reciba tendrá tu mismo permiso. Solo el dueño puede crear o quitar enlaces.";
    const make = owner ? h("div", { class: "sec" }, h("h3", null, "Crear un enlace que venza"),
      h("p", { class: "note" }, "Al vencer deja de abrir la canción y saca del dúo a quien haya entrado con él."),
      h("div", { class: "inline" }, ...([[1, "1 día"], [7, "7 días"], [30, "30 días"], [null, "Sin fecha"]] as [number | null, string][]).map(([d, l]) =>
        h("button", { class: "ghost", "aria-label": d ? `Crear enlace que vence en ${l}` : "Crear enlace sin fecha de vencimiento", onclick: () => void this.share(role, d) }, l)))) : null;
    // Página de la canción: apagada al empezar; se prende y se apaga aquí.
    const page = owner ? h("div", { class: "sec" }) : null, drawPage = async () => {
      if (!page) return; const on = (await cloud.shares(this.c.songId!)).some((x) => !x.revoked_at && x.label === PAGE_LABEL), flip = async (v: boolean) => { sw.disabled = true; try { const u = await this.c.pageLink(v); if (v && u) { this.linkSheet("Página de la canción", u, "Quien tenga este enlace la oye, sigue la tablatura y lee la letra. No puede cambiarla ni aparece en buscadores. La apagas en Compartir."); return; } this.c.toast("Página apagada: el enlace ya no abre."); } catch (e) { this.c.toast((e as Error).message, true); } await drawPage(); await drawLinks(); };
      const sw = h("button", { class: on ? "ghost" : "primary", onclick: () => void flip(!on) }, on ? "Apagar la página" : "Encender la página") as HTMLButtonElement; page.replaceChildren(h("h3", null, "Página de la canción"), h("p", { class: "note" }, on ? "Está encendida." : "Un enlace privado de solo lectura, con reproductor, tablatura y letra. Está apagada."), h("div", { class: "inline" }, sw, on ? h("button", { class: "ghost", onclick: () => void flip(true) }, "Ver el enlace") : ""));
    };
    void drawPage();
    this.open("Compartir con tu dúo", "full", roles, field, h("div", { class: "inline" }, copy, shareBtn), h("p", { class: "note" }, note), page, make, links);
    void drawLinks();
  }
  /** Alguien guardó otra versión en la nube mientras editabas: el músico decide, nada se pierde. */
  conflict(o: { keepCloud: () => Promise<void>; copy: () => Promise<void>; overwrite: () => Promise<void>; merge?: { conflicts: number; keepMine: () => Promise<void>; keepTheirs: () => Promise<void> } }) {
    const run = (fn: () => Promise<void>) => async () => { this.close(); try { await fn(); } catch (e) { this.c.toast((e as Error).message, true); } };
    const n = o.merge?.conflicts ?? 0;
    this.open("Hay una versión más nueva en la nube", "full",
      h("p", null, "Alguien guardó esta canción en la nube mientras tú editabas. Para no perder el trabajo de nadie, elige qué hacer:"),
      ...(o.merge ? [h("h3", null, `Juntar las dos (${n} ${n === 1 ? "compás choca" : "compases chocan"})`),
        h("p", { class: "note" }, `Lo que cambió en compases distintos se junta. En ${n === 1 ? "el compás" : `los ${n} compases`} que los dos cambiaron hay que elegir:`),
        h("div", { class: "menu-grid" },
          h("button", { onclick: run(o.merge.keepMine) }, "Juntar, y donde chocan queda lo mío", h("small", null, "Tu versión de antes queda en Archivo → Versiones")),
          h("button", { onclick: run(o.merge.keepTheirs) }, "Juntar, y donde chocan queda lo de la nube", h("small", null, "Lo tuyo de los demás compases se conserva"))),
        h("h3", null, "O sin juntar")] : []),
      h("div", { class: "menu-grid" },
        h("button", { onclick: run(o.keepCloud) }, "Abrir la versión de la nube", h("small", null, "La tuya queda guardada en Archivo → Versiones de este dispositivo")),
        h("button", { onclick: run(o.copy) }, "Guardar la mía como canción nueva", h("small", null, "La de la nube no se toca")),
        h("button", { onclick: run(o.overwrite) }, "Reemplazar la de la nube con la mía", h("small", null, "Solo si sabes que lo otro no hace falta"))),
      h("p", { class: "note" }, "Mientras no elijas, tus cambios se siguen guardando en este dispositivo."));
  }
  /** ¿Toca recordar el respaldo? Con 3 canciones o más y sin descargar uno en 30 días (contados desde el primer aviso posible). */
  private backupDue(): boolean {
    if (ARTIFACT || localList().length < 3) return false;
    try {
      const t = Number(localStorage.getItem("mf:lastBackup") || localStorage.getItem("mf:backupClock") || 0);
      if (!t) { localStorage.setItem("mf:backupClock", String(Date.now())); return false; }
      return Date.now() - t > 30 * 864e5;
    } catch { return false; }
  }
  /** Respaldo completo: src/ui/respaldo.ts, se carga al abrirlo. */
  async backupSheet() { (await import("./respaldo")).backupSheet(this); }
  /** Descarga todos los plugins al almacén del service worker para usarlos sin internet. */
  async offlinePlugins() {
    const list = await wamList();
    if (!list) { this.c.toast("No pude leer la lista de plugins (¿sin internet?).", true); return; }
    const mb = (b: number) => `${(b / 1048576).toFixed(0)} MB`;
    const ok = savedVersion() === list.v;
    const bar = h("progress", { max: 1, value: 0, style: "width:100%" }) as HTMLProgressElement;
    const msg = h("p", { class: "note", role: "status" }, ok ? "Ya están guardados en este equipo: funcionan sin conexión." : `Se descargan ${list.files.length} archivos (${mb(list.bytes)}) una sola vez.`);
    const go = h("button", { class: "primary", onclick: async () => {
      go.disabled = true;
      try {
        const failed = await downloadPlugins(list, (d, t) => { bar.value = d / t; msg.textContent = `Descargando… ${mb(d)} de ${mb(t)}`; });
        msg.textContent = failed ? `Faltaron ${failed} archivos (revisa la conexión y vuelve a intentar).` : "Listo: los plugins funcionan sin internet en este equipo.";
        go.disabled = false; go.textContent = failed ? "Reintentar" : "Volver a revisar";
      } catch (e) { msg.textContent = (e as Error).message; go.disabled = false; }
    } }, ok ? "Volver a revisar" : `Descargar (${mb(list.bytes)})`);
    this.open("Plugins sin internet", "full", msg, bar, h("div", { class: "inline" }, go),
      h("p", { class: "note" }, "Los plugins que ya usaste con internet también quedan guardados solos. Con datos móviles conviene descargarlos con wifi. En la app de Android los plugins de la comunidad todavía necesitan internet."));
  }
  importDialog() {
    const input = h("input", { type: "file", accept: ".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.cap,.tex,.pdf,image/*" });
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.type.startsWith("image/")) { void this.leer([f]); return; }
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        let note = "";
        let score;
        if (/\.pdf$/i.test(f.name)) {
          // Tablatura en PDF digital (exportado de Guitar Pro, MuseScore…): se leen los números y las líneas
          this.c.toast("Leyendo la tablatura del PDF…");
          const [{ pdfToTex }, pdfjs, worker] = await Promise.all([import("../omr/index"), import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
          pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
          // Si no trae tablatura dibujada, puede ser letra con acordes, una tablatura de texto o una foto: eso lo lee el lector.
          const r = await pdfToTex(pdfjs, bytes.slice(), f.name.replace(/\.pdf$/i, "")).catch(() => null); if (!r) { void this.leer([f]); return; }
          score = importFile(new TextEncoder().encode(r.tex));
          note = ` Cuerdas y trastes vienen del PDF; el ritmo es aproximado, revísalo.${r.reading.warnings.length ? " " + r.reading.warnings.join(" ") : ""}`;
        } else score = importFile(bytes);
        this.close();
        await this.c.importScore(score, f.name);
        this.c.toast(`Importé «${score.title}»: ${score.tracks.length} pistas, ${score.masterBars.length} compases.${note}`);
      } catch (e) { this.c.toast(`No pude leer ese archivo: ${(e as Error).message}`, true); }
    };
    this.open("Importar archivo", "full", filePick(input, "Elegir archivo"),
      h("p", { class: "note" }, "Se agrega a tu biblioteca como canción nueva y se abre. Formatos: Guitar Pro 3 a 8 (.gp3 .gp4 .gp5 .gpx .gp), MusicXML, alphaTex y tablaturas en PDF (el ritmo queda aproximado)."),
      h("button", { class: "ghost", onclick: () => void this.leer() }, "Leer de una captura o foto"));
  }
  /** Exportar: toda la canción, solo una pista o solo unos compases (la selección o una sección). */
  exportDialog(preset?: { scope: "song" | "track" | "range"; range?: { s: number; e: number; name?: string } }) {
    const { ed, engine } = this.c;
    let type = "mp3";
    // Qué parte: el rango por omisión es la selección o la sección donde está el cursor.
    const selR = ed.sel ? (() => { const o = ordered(ed.sel!); return { s: o.s.b, e: o.e.b, name: "" }; })() : null;
    const secR = (() => { const x = ed.sections.find((q) => ed.cursor.b >= q.b && ed.cursor.b <= q.e); return x ? { s: x.b, e: x.e, name: x.name } : null; })();
    const range = preset?.range ? { name: "", ...preset.range } : selR ?? secR ?? { s: ed.cursor.b, e: ed.cursor.b, name: "" };
    let scope: "song" | "track" | "range" = preset?.scope ?? "song";
    const rangeText = `Compases ${range.s + 1}${range.e > range.s ? `–${range.e + 1}` : ""}${range.name ? ` (${range.name})` : ""}`;
    const scopes = h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué exportar" });
    const drawScopes = () => scopes.replaceChildren(...([["song", "Toda la canción"], ["track", `Solo ${ed.track.name}`], ["range", rangeText]] as [typeof scope, string][])
      .map(([v, l]) => h("button", { "aria-pressed": v === scope, onclick: () => { scope = v; drawScopes(); draw(); } }, l)));
    const target = () => {
      if (scope === "song") return ed.score;
      const sub = scope === "track" ? subScore(ed.score, { tracks: [ed.cursor.t] }) : subScore(ed.score, { bars: range });
      sub.title = `${ed.score.title || "Sin título"} - ${scope === "track" ? ed.track.name : range.name || rangeText}`;
      return sub;
    };
    const prog = h("div", { class: "progress" });
    const metro = h("input", { type: "checkbox", id: "ex-m" });
    const per = h("input", { type: "checkbox", id: "ex-p" });
    // Con efectos y masterizado si la canción tiene alguno (o el motor de estudio está activo).
    const hasStudio = Object.keys(fxMap(ed.score)).length > 0 || Object.keys(autoMap(ed.score)).length > 0 || !!masterOf(ed.score) || !!engine.fx;
    const studio = h("input", { type: "checkbox", id: "ex-s", checked: hasStudio });
    const all = h("input", { type: "checkbox", id: "ex-a", checked: true });
    const quality = h("select", { "aria-label": "Calidad" }, [["128", "Normal (128 kbps)"], ["192", "Alta (192 kbps)"], ["320", "Máxima (320 kbps)"]].map(([v, l]) => h("option", { value: v, selected: v === "192" }, l)));
    const types = h("div", { class: "menu-tabs" });
    const TYPES: [string, string, string][] = [["mp3", "MP3", ".mp3"], ["wav", "WAV", ".wav"], ["gp", "Guitar Pro", ".gp"], ["xml", "MusicXML", ".musicxml"], ["midi", "MIDI", ".mid"], ["pdf", "PDF", ".pdf"], ["parts", "Partes para la banda", ".zip de PDF"]];
    const label = () => { const t = TYPES.find((x) => x[0] === type)!; return `${t[1]} (${t[2]})`; };
    const go = h("button", { class: "primary" }, "");
    // Solo se muestran los ajustes que sirven para el tipo elegido.
    const audioOnly = () => type === "mp3" || type === "wav";
    const draw = () => {
      types.replaceChildren(...TYPES.map(([v, l]) => h("button", { "aria-pressed": v === type, onclick: () => { type = v; prog.textContent = ""; draw(); } }, l)));
      go.textContent = `Exportar ${label()}`;
      rowAll.hidden = type !== "pdf" || scope !== "song";
      rowParts.hidden = type !== "parts"; if (type === "parts") void drawTones();
      rowPer.hidden = !audioOnly() || scope === "track";
      rowMetro.hidden = rowStudio.hidden = !audioOnly();
      rowQ.hidden = type !== "mp3";
    };
    go.onclick = async () => {
      go.disabled = true;
      try {
        const sc = target();
        if (type === "gp") await exportGp(sc);
        else if (type === "midi") await exportMidi(sc);
        else if (type === "xml") { const { toMusicXml } = await import("../export/musicxml"); await download(toMusicXml(sc), `${(sc.title || "cancion").replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "cancion"}.musicxml`, "application/vnd.recordare.musicxml+xml"); }
        else if (type === "parts") {
          const credits = [sc.artist && `Artista: ${sc.artist}`, sc.music && `Música: ${sc.music}`, sc.words && `Letra: ${sc.words}`, `Tempo: ${Math.round(sc.tempo)}`].filter(Boolean) as string[];
          const list = sc.tracks.filter((t) => !t.playbackInfo.isMute).map((t) => t.index);
          await exportParts(sc, list, credits, (m) => (prog.textContent = m), transp.checked ? new Map(sc.tracks.flatMap((t) => { const w = writes.get(scope === "track" ? ed.cursor.t : t.index); return w == null ? [] : [[t.index, w] as [number, number]]; })) : undefined);
        }
        else if (type === "pdf") await exportPdf(sc, scope !== "song" || all.checked ? sc.tracks.map((t) => t.index) : [ed.cursor.t], (m) => (prog.textContent = m));
        else await exportAudio(engine.api, sc, type as "mp3" | "wav", { metronome: metro.checked, perTrack: per.checked, quality: Number(quality.value), soundFont: () => engine.soundFontBytes(), studio: studio.checked }, (m) => (prog.textContent = m));
        prog.textContent = `Listo: ${label()}. Revisa tus descargas.`;
      } catch (e) { prog.textContent = `No se pudo exportar: ${(e as Error).message}`; }
      go.disabled = false;
    };
    const rowAll = h("label", { class: "inline", for: "ex-a" }, all, "Todas las pistas (si no, solo la actual)");
    const rowPer = h("label", { class: "inline", for: "ex-p" }, per, "Un archivo por pista");
    const rowMetro = h("label", { class: "inline", for: "ex-m" }, metro, "Incluir metrónomo");
    const rowStudio = h("label", { class: "inline", for: "ex-s" }, studio, "Con efectos y masterizado (tarda más: procesa pista por pista)");
    const rowQ = h("div", { class: "field" }, h("label", null, "Calidad MP3"), quality);
    // Partes transpositoras: en qué tono lee cada quien (sin mover la partitura).
    const writes = new Map<number, number>(), transp = h("input", { type: "checkbox", id: "ex-t", checked: true }), tones = h("div", { class: "ex-tones" });
    transp.onchange = () => { tones.hidden = !transp.checked; };
    const drawTones = async () => {
      const { KEYS, partOf } = await import("../export/partes"), l = ed.score.tracks.filter((t) => !t.staves[0].isPercussion && !t.staves[0].isStringed && (scope !== "track" || t.index === ed.cursor.t));
      tones.replaceChildren(...l.map((t) => { const w = writes.get(t.index) ?? partOf(t).write, sel = h("select", { "aria-label": `Tono en que lee ${t.name}`, onchange: () => writes.set(t.index, Number(sel.value)) }, ...KEYS.map(([v, n]) => h("option", { value: v, selected: v === w }, n))) as HTMLSelectElement; writes.set(t.index, w); return h("div", { class: "field" }, h("span", { class: "lbl" }, t.name || `Pista ${t.index + 1}`), sel); }));
      rowTransp.hidden = !l.length;
    };
    const rowTransp = h("div", null, h("label", { class: "inline", for: "ex-t" }, transp, "Escribir cada parte en el tono en que se lee (trompeta en si♭, sax alto en mi♭…)"), tones);
    const rowParts = h("div", null, rowTransp,
      h("p", { class: "note" }, "Un PDF por pista (las silenciadas no), cada uno con portada: título, instrumento y créditos (artista, música y letra, de Archivo → Propiedades)."),
      this.c.isCloud ? h("button", { class: "ghost", onclick: async () => { const url = await this.c.shareSong("view"); if (url) { try { await navigator.clipboard.writeText(url); this.c.toast("Enlace de solo lectura copiado: quien lo abra ve y escucha, pero no cambia nada."); } catch { prompt("Enlace de solo lectura", url); } } } }, "Copiar enlace de solo lectura") : h("p", { class: "note" }, "Para compartir por enlace de solo lectura, la canción debe estar en tu cuenta."));
    draw();
    drawScopes();
    this.open("Exportar", "full", h("div", { class: "sec" }, h("h3", null, "Qué exportar"), scopes), h("div", { class: "sec" }, h("h3", null, "Tipo de archivo"), types),
      h("div", { class: "sec" }, h("h3", null, "Ajustes"), rowAll, rowParts, rowStudio, rowPer, rowMetro, rowQ),
      h("div", { class: "inline" }, go, h("button", { class: "ghost", onclick: () => this.close() }, "Cancelar")), prog,
      h("p", { class: "note" }, `El audio se genera en el teléfono con el banco ${this.c.bank.name}; una canción de 3 minutos puede tardar un rato.`));
  }

  // ---------- tempo ----------
  tempo() {
    const { ed } = this.c;
    const c = ed.cursor;
    const cur = Math.round(ed.tempoHere);
    const val = h("input", { type: "number", id: "tp-bpm", min: 20, max: 400, value: cur, inputmode: "numeric", "aria-label": "Tempo en negras por minuto" });
    const bump = (d: number) => h("button", { type: "button", class: "ghost", onclick: () => { val.value = String(Math.max(20, Math.min(400, Number(val.value) + d))); } }, d > 0 ? `+${d}` : String(d));
    // Tap tempo: toca al ritmo y se promedian los últimos intervalos.
    let taps: number[] = [];
    const tap = h("button", { type: "button", class: "ghost tap" }, "Tap");
    tap.onclick = () => {
      const now = performance.now();
      taps = taps.filter((t) => now - t < 2500).concat(now).slice(-6);
      if (taps.length >= 2) { const avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); val.value = String(Math.round(60000 / avg)); }
      tap.textContent = `Tap (${taps.length})`;
    };
    const bpm = () => Math.max(20, Math.min(400, Math.round(Number(val.value) || cur)));
    const where = c.i > 0 ? `compás ${c.b + 1}, tiempo ${c.i + 1}` : `compás ${c.b + 1}`;
    const endBar = h("input", { type: "number", id: "tp-end", min: c.b + 1, max: ed.score.masterBars.length, value: Math.min(ed.score.masterBars.length, c.b + 4), "aria-label": "Hasta el compás" });
    const toBpm = h("input", { type: "number", id: "tp-to", min: 20, max: 400, value: Math.round(cur * 0.8), "aria-label": "Tempo final" });
    const list = h("div", { class: "trlist" });
    const drawList = () => list.replaceChildren(...ed.tempoList.map((t) => h("div", { class: "tr", style: "grid-template-columns:1fr auto" },
      h("button", { class: "listbtn", onclick: () => { ed.setCursor({ b: t.b, i: 0 }); this.close(); } }, `♩ = ${Math.round(t.bpm)}`,
        h("small", null, `Compás ${t.b + 1}${t.r > 0 ? ` · a ${Math.round(t.r * 100)} % del compás` : ""}`)),
      t.b === 0 && t.r === 0 ? null : h("button", { class: "ibtn", "aria-label": `Quitar el cambio del compás ${t.b + 1}`, onclick: () => { ed.removeTempo(t.b, t.r); drawList(); } }, icon("trash", 18)))));
    drawList();
    this.open("Tempo", "full",
      h("p", { class: "note" }, `Ahora: ♩ = ${cur} en el ${where}. Los cambios se ven sobre la partitura y se oyen al tocar.`),
      h("div", { class: "sec" }, h("h3", null, "Nuevo tempo"),
        h("div", { class: "inline" }, bump(-10), bump(-1), val, bump(1), bump(10), tap),
        h("div", { class: "inline" },
          h("button", { class: "primary", onclick: () => { ed.setTempo(bpm(), "from"); this.c.toast(`♩ = ${bpm()} desde el ${where}.`); this.close(); } }, "Desde aquí"),
          h("button", { class: "ghost", onclick: () => { ed.setTempo(bpm(), "bar"); this.c.toast(`♩ = ${bpm()} solo en el compás ${c.b + 1}.`); this.close(); } }, "Solo este compás"),
          h("button", { class: "ghost", onclick: () => { ed.commit([{ k: "songProp", prop: "tempo", val: bpm() }]); this.c.toast(`Tempo inicial: ♩ = ${bpm()}.`); this.close(); } }, "Tempo inicial"))),
      h("div", { class: "sec" }, h("h3", null, "Cambio gradual (accelerando / ritardando)"),
        h("div", { class: "field" }, h("label", { for: "tp-to" }, "Llegar a ♩ ="), toBpm),
        h("div", { class: "field" }, h("label", { for: "tp-end" }, "En el compás"), endBar),
        h("button", { class: "ghost", onclick: () => {
          const to = Math.max(20, Math.min(400, Number(toBpm.value) || cur)), end = Math.max(c.b, Number(endBar.value) - 1);
          ed.tempoRamp(to, end);
          this.c.toast(`${to < cur ? "Ritardando" : "Accelerando"}: de ${cur} a ${to} hasta el compás ${end + 1}.`); this.close();
        } }, "Aplicar cambio gradual"),
        h("p", { class: "note" }, "Se reparte tiempo por tiempo desde el cursor.")),
      h("div", { class: "sec" }, h("h3", null, "Cambios en la canción"), list));
    val.focus(); val.select();
  }

  /** Ventana con la interfaz propia de un plugin WAM. Al cerrarla se guarda su estado en la canción. */
  /** Biblioteca de plugins: cada uno con su dirección pública, para copiarla o agregarlo a la pista actual. */
  pluginLibrary() {
    const { ed } = this.c;
    const t = ed.cursor.t, track = ed.score.tracks[t];
    const copy = async (url: string) => {
      try { await navigator.clipboard.writeText(url); this.c.toast("Dirección copiada."); }
      catch { this.c.toast(url); }
    };
    const add = async (p: (typeof WAM_CATALOG)[number]) => {
      const cur = fxMap(ed.score)[t] ?? { ...presetFx("clean")! };
      const list = cur.plugins ?? [];
      if (list.length >= 3) { this.c.toast("Esta pista ya tiene 3 plugins. Quita uno en Ajustes → Pista → Efectos.", true); return; }
      ed.commit([{ k: "trackFx", t, fx: { ...cur, plugins: [...list, { src: p.src, name: p.name }] } }], { render: false });
      if (!this.c.engine.fx) await this.c.setFx(true);
      else this.c.engine.fx.setTrackFx(t, fxMap(ed.score)[t] ?? null);
      this.c.toast(`«${p.name}» se agregó a ${track?.name || `la pista ${t + 1}`}. Ábrelo en Ajustes → Pista → Efectos.`);
    };
    const groups = PLUGIN_CATS.map((c) => h("details", { class: "plugcat", open: c === "Distorsión y amplis" },
      h("summary", null, `${c} (${WAM_CATALOG.filter((p) => p.cat === c).length})`),
      ...WAM_CATALOG.filter((p) => p.cat === c).map((p) => {
        const url = publicPluginUrl(p.src);
        return h("div", { class: "plugrow" },
          h("div", { class: "plugtxt" }, h("b", null, p.name), h("small", null, `${p.note} · ${p.by} · ${p.license}${p.mb ? ` · ${p.mb} MB` : ""}`),
            h("code", { class: "plugurl" }, url)),
          h("div", { class: "inline" },
            h("button", { class: "ghost", onclick: () => copy(url) }, "Copiar URL"),
            h("button", { class: "primary", onclick: () => add(p) }, "Agregar")));
      })));
    this.open("Biblioteca de plugins", "full",
      h("p", { class: "note" }, `«Agregar» lo pone en la pista actual (${track?.name || `pista ${t + 1}`}) y enciende el motor de estudio. Las direcciones sirven en cualquier anfitrión WAM 2.0. La primera vez que abres un plugin se descarga; necesita internet en la app de Android.`),
      ...groups,
      h("p", { class: "note" }, "Licencias y autores: wam/NOTICE.txt. Los plugins de la comunidad vienen del paquete wam-community 0.4.9 (Wimmics, Université Côte d'Azur, y Burns Audio)."));
  }

  private async pluginWindow(t: number, k: number) {
    const { ed, engine } = this.c;
    const inst = engine.fx?.pluginInstances(t)[k];
    if (!inst) {
      const err = engine.fx?.pluginErrors.get(t);
      this.c.toast(err ?? (engine.fx ? "El plugin todavía está cargando. Intenta en un momento." : "Activa el motor de estudio para usar plugins."), true);
      return;
    }
    const ref = fxMap(ed.score)[t]?.plugins?.[k];
    const node = inst.audioNode as unknown as WamParamNode;
    // Controles propios: deslizadores grandes que funcionan igual con el dedo, sin depender de la
    // ventana original del plugin (hecha para ratón y pantalla grande).
    let params: [string, WamParamInfo][] = [];
    try { params = Object.entries(await node.getParameterInfo()).filter(([id, p]) => usableParam(id, p)); } catch { /* sin lista */ }
    let values: Record<string, { value: number }> = {};
    try { values = await node.getParameterValues(false); } catch { /* sin valores */ }
    const sliders = h("div", { class: "plugparams" }, params.length ? params.map(([id, p]) => {
      const steps = p.type === "int" || p.type === "boolean" || p.choices?.length ? 1 : (p.maxValue - p.minValue) / 200;
      const v = values[id]?.value ?? p.defaultValue;
      const out = h("output", null, fmtParam(v, p));
      const r = h("input", { type: "range", min: p.minValue, max: p.maxValue, step: steps, value: v, "aria-label": paramLabel(id, p) });
      r.oninput = () => { const x = Number(r.value); out.textContent = fmtParam(x, p); void node.setParameterValues({ [id]: { id, value: x, normalized: false } }); };
      return h("label", { class: "plugparam" }, h("span", null, paramLabel(id, p)), r, out);
    }) : [h("p", { class: "note" }, "Este plugin no publica sus controles; usa su vista original.")]);
    let gui: HTMLElement | null = null;
    const original = h("div", { class: "plugbody" });
    const showOriginal = async () => {
      if (!gui) {
        try { gui = await inst.createGui(); original.append(gui); }
        catch (e) { original.append(h("p", { class: "note" }, `Sin vista original: ${(e as Error).message}`)); }
      }
    };
    const coarse = matchMedia("(pointer: coarse)").matches;
    const tabs = h("div", { class: "menu-tabs" });
    const body = h("div", { class: "plugview" });
    const show = async (which: "controls" | "original") => {
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === which)));
      if (which === "original") { await showOriginal(); body.replaceChildren(original); }
      else body.replaceChildren(sliders);
    };
    tabs.append(h("button", { "data-v": "controls", onclick: () => show("controls") }, "Controles"), h("button", { "data-v": "original", onclick: () => show("original") }, "Vista del plugin"));
    const close = async () => {
      try {
        const state = await inst.audioNode.getState();
        const fx = fxMap(ed.score)[t];
        if (fx?.plugins?.[k]) ed.commit([{ k: "trackFx", t, fx: { ...fx, plugins: fx.plugins.map((p, j) => (j === k ? { ...p, state } : p)) } }], { render: false });
      } catch { /* sin estado */ }
      try { if (gui) inst.destroyGui?.(gui); } catch { /* nada */ }
      win.remove();
    };
    const win = h("div", { class: "plugwin", role: "dialog", "aria-label": ref?.name ?? "Plugin" },
      h("div", { class: "plugcard" },
        h("header", null, h("h2", null, ref?.name ?? "Plugin"), h("button", { class: "ibtn", "aria-label": "Cerrar y guardar", onclick: close }, icon("close", 20))),
        tabs, body));
    document.body.append(win);
    // En el teléfono abre en los controles propios; en computadora, en la vista del plugin.
    await show(coarse || !params.length ? (params.length ? "controls" : "original") : "original");
  }

  // ---------- masterizado ----------
  async mastering() {
    const { ed, engine } = this.c;
    const body = this.open("Masterizado", "full");
    if (!engine.fx) {
      const btn = h("button", { class: "primary" }, "Activar motor de estudio");
      btn.onclick = async () => { btn.disabled = true; btn.textContent = "Preparando…"; await this.c.setFx(true); this.mastering(); };
      body.append(h("p", { class: "note" }, "El masterizado le da el acabado final a toda la canción: ecualización, compresión, ancho estéreo y volumen, con un limitador que evita que sature. Usa el motor de estudio, el mismo de los efectos."), btn);
      return;
    }
    let cur: MasterFx | null = masterOf(ed.score);
    const save = () => ed.commit([{ k: "master", fx: cur }], { render: false });
    const sel = h("select", { id: "ms-preset", "aria-label": "Preset de masterizado" },
      h("option", { value: "", selected: !cur }, "Sin masterizar"),
      MASTER_PRESETS.map((p) => h("option", { value: p.id, selected: cur?.preset === p.id }, p.name)),
      h("option", { value: "custom", selected: cur?.preset === "custom" }, "Personalizado"));
    const knobs = h("div", { class: "knobs" });
    const draw = () => knobs.replaceChildren(...(cur ? MASTER_SLIDERS.map(([k, label]) => {
      const id = `ms-${k}`;
      const r = h("input", { type: "range", min: 0, max: 10, step: 1, value: Number(cur![k]), id, "aria-label": label });
      const out = h("output", { for: id }, String(cur![k]));
      r.oninput = () => { cur = { ...cur!, [k]: Number(r.value), preset: "custom" }; out.textContent = r.value; engine.fx?.setMaster(cur); sel.value = "custom"; };
      r.onchange = save;
      return h("label", { class: "knob", for: id }, h("span", null, label), r, out);
    }) : [h("p", { class: "note" }, "Elige un preset para empezar.")]));
    sel.onchange = () => {
      cur = sel.value === "custom" ? (cur ?? { ...MASTER_PRESETS[0].fx, preset: "custom" }) : sel.value ? { ...MASTER_PRESETS.find((p) => p.id === sel.value)!.fx } : null;
      engine.fx?.setMaster(cur); save(); draw();
    };
    draw();
    // Medidor de salida: verde hasta −6 dB, ámbar hasta −1, rojo arriba.
    const bar = h("div", { class: "meter-fill" }), lbl = h("span", { class: "meter-db" }, "— dB");
    const meter = h("div", { class: "meter", "aria-label": "Nivel de salida" }, bar, lbl);
    const tick = () => {
      if (!meter.isConnected || !engine.fx) return;
      const db = engine.fx.levelDb;
      const pct = Math.max(0, Math.min(100, ((db + 48) / 48) * 100));
      bar.style.width = `${pct}%`;
      bar.dataset.zone = db > -1 ? "hot" : db > -6 ? "warm" : "ok";
      lbl.textContent = Number.isFinite(db) ? `${db.toFixed(1)} dB` : "— dB";
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    body.append(
      h("div", { class: "field" }, h("label", { for: "ms-preset" }, "Preset"), sel), knobs,
      h("div", { class: "sec" }, h("h3", null, "Nivel de salida"), meter,
        h("p", { class: "note" }, "Dale play y ajusta «Volumen final» hasta que el medidor quede casi siempre en ámbar. El limitador no deja pasar de −0.8 dB.")),
      h("p", { class: "note" }, "El masterizado se guarda con la canción y se aplica al exportar MP3 o WAV."));
  }

  // ---------- banco de sonidos ----------
  banks() {
    const list = h("div", { class: "trlist" });
    const status = h("p", { class: "progress", "aria-live": "polite" });
    const draw = async () => {
      const rows = await Promise.all(this.c.banks.map(async (b) => {
        const saved = b.pack ? await this.c.hasPack(b.pack) : true;
        const sub = b.pack ? (saved ? "Descargado en este dispositivo" : `Toca para descargar (${b.mb} MB)`) : "Incluido";
        return h("button", { class: "listbtn bank", "aria-pressed": b.id === this.c.bank.id, onclick: async () => {
          if (b.id === this.c.bank.id) return;
          status.textContent = b.pack && !saved ? `Descargando ${b.name}… 0 %` : `Cambiando a ${b.name}…`;
          try {
            await this.c.setBank(b.id, (p) => (status.textContent = `Descargando ${b.name}… ${p} %`));
            status.textContent = `Listo: ahora suena ${b.name}.`;
          } catch (e) { status.textContent = (e as Error).message; }
          draw();
        } }, `${b.name} · ${b.mb} MB`, h("small", null, `${b.note} ${sub}.`));
      }));
      list.replaceChildren(...rows);
    };
    draw();
    this.open("Banco de sonidos", "full", list, status,
      h("p", { class: "note" }, "El banco incluido carga en segundos. Los demás se descargan una sola vez y quedan guardados: después funcionan sin internet. Con datos móviles conviene descargarlos con wifi."));
  }

  // ---------- letra y acordes ----------
  lyrics() {
    const { ed } = this.c;
    const tr = ed.track;
    const words: string[] = [];
    for (const bar of tr.staves[0].bars) for (const b of bar.voices[0].beats) if (b.lyrics?.[0]) words.push(b.lyrics[0]);
    const ta = h("textarea", { rows: 10, "aria-label": "Letra", placeholder: "Escribe la letra. Separa sílabas con guion: ho- la a- mor" }, words.join(" "));
    this.open(`Letra · ${tr.name}`, "full", ta,
      h("p", { class: "note" }, "Cada sílaba cae bajo una nota de esta pista, en orden. Usa «-» al final de una sílaba que continúa (ca- mi- no). Un «_» deja una nota sin sílaba."),
      h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => { ed.commit([{ k: "lyrics", t: ed.cursor.t, text: ta.value }]); this.close(); } }, "Aplicar letra")));
  }
  /** Acordes: biblioteca, armado por partes, nombre por notas y explicación (src/ui/acordes.ts). */
  async chords(root = 9, type = 1, written = "") { try { (await import("./acordes")).chordsSheet(this, root, type, written); } catch { this.c.toast("No pude abrir esa parte. Revisa tu conexión y vuelve a intentar.", true); } }

  help() {
    const groups = ["Escribir", "Duración", "Dinámica", "Efectos", "Seleccionar", "Tocar y moverse", "Ventanas"];
    const rows: HTMLElement[] = [];
    let capturing: { stop(): void } | null = null;
    const draw = () => {
      rows.length = 0;
      for (const g of groups) {
        const fixed = KEY_HELP.filter((k) => k.group === g), mine = KEY_ACTIONS.filter((a) => a.group === g);
        if (!fixed.length && !mine.length) continue;
        rows.push(h("tr", { class: "g" }, h("td", { colspan: 3 }, g)));
        for (const a of mine) {
          const k = keymap.key(a.id), changed = k.toLowerCase() !== a.def.toLowerCase();
          const kb = h("button", { class: "keycap" + (changed ? " changed" : ""), "aria-label": `Cambiar atajo de ${a.what}: ahora ${keyLabel(k)}`, title: "Cambiar la tecla" }, h("kbd", null, keyLabel(k)));
          kb.onclick = () => {
            capturing?.stop();
            kb.classList.add("listening"); kb.firstElementChild!.textContent = "Pulsa una tecla…";
            const on = (e: KeyboardEvent) => {
              e.preventDefault(); e.stopPropagation();
              if (e.key === "Escape") { stop(); draw(); return; }
              const nk = fromEvent(e); if (!nk) return;
              const r = keymap.set(a.id, nk);
              stop();
              if (!r.ok) this.c.toast(r.why ?? "No se pudo usar esa tecla");
              else if (r.swapped) this.c.toast(`${KEY_ACTIONS.find((x) => x.id === r.swapped)?.what} pasó a ${keyLabel(keymap.key(r.swapped))}`);
              draw();
            };
            const stop = () => { window.removeEventListener("keydown", on, true); capturing = null; };
            window.addEventListener("keydown", on, true);
            capturing = { stop };
          };
          rows.push(h("tr", null, h("td", null, kb), h("td", null, a.what),
            h("td", null, changed ? h("button", { class: "ghost small", "aria-label": `Volver a ${keyLabel(a.def)}`, onclick: () => { keymap.reset(a.id); draw(); } }, "↺") : null)));
        }
        for (const k of fixed) rows.push(h("tr", { class: "fixed" }, h("td", null, h("kbd", null, k.keys)), h("td", { colspan: 2 }, k.what)));
      }
      table.replaceChildren(...rows);
      resetAll.hidden = !keymap.changed;
    };
    const table = h("table", { class: "help-table" });
    const resetAll = h("button", { class: "ghost", onclick: () => { keymap.reset(); draw(); } }, "Volver a los atajos de fábrica");
    draw();
    this.open("Atajos de teclado", "full",
      h("p", { class: "note" }, "Toca una tecla de la izquierda para cambiarla y luego pulsa la nueva en tu teclado (Esc cancela). Si otra acción ya la usaba, intercambian. Las teclas sin botón son fijas. Funciona con el teclado de la computadora, uno Bluetooth en la tableta o el del teléfono."),
      table, h("div", { class: "inline" }, resetAll));
    // Al cerrar, soltar la escucha.
    const sheet = table.closest(".sheet");
    if (sheet) new MutationObserver((_, o) => { if (!sheet.isConnected) { capturing?.stop(); o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
  }
  about(tab: "acerca" | "licencias" | "privacidad" | "terminos" | "avisos" = "acerca") {
    if (tab === "privacidad" || tab === "terminos") tab = "avisos";
    const tabs = h("div", { class: "menu-tabs", role: "tablist" }, ([["acerca", "Acerca de"], ["avisos", "Avisos legales"], ["licencias", "Licencias"]] as const)
      .map(([id, l]) => h("button", { role: "tab", "aria-selected": String(id === tab), onclick: () => this.about(id) }, l)));
    const P = (t: string) => h("p", null, t), N = (t: string) => h("p", { class: "note" }, t);
    const L: [string, string, string][] = [
      ["alphaTab 1.8", "Partitura, tablatura y reproducción", "MPL-2.0"],
      ["Bravura", "Fuente musical (Steinberg)", "SIL Open Font License 1.1"],
      ["Atkinson Hyperlegible Next", "Tipografía de la interfaz (Braille Institute), incluida en la app vía Fontsource", "SIL Open Font License 1.1"],
      ["Petaluma Script", "Cifrados escritos a mano en el Escenario (Steinberg)", "SIL Open Font License 1.1"],
      ["an-array-of-spanish-words (Zeke Sikelianos)", "Lista de palabras del diccionario de rimas del Letrista (filtrada a 8 letras)", "MIT"],
      ["Noto Music", "Símbolos musicales en la interfaz (Google), vía Fontsource", "SIL Open Font License 1.1"],
      ["MuseScore General", "Banco de sonidos (S. Christian Collins, basado en Fluid R3)", "MIT"],
      ["GeneralUser GS", "Banco de sonidos (S. Christian Collins)", "Licencia GeneralUser GS (uso libre, también comercial)"],
      ["World Percussion y Spanish Classical Guitar (FreePats)", "Grabaciones del cajón, el djembé y la jarana", "CC0 1.0 (dominio público)"],
      ["VCSL (Versilian Studios)", "Grabaciones del djembé y la tambora", "CC0 1.0 (dominio público)"],
      ["spessasynth_lib", "Sintetizador del motor de estudio", "Apache-2.0"],
      ["Tone.js", "Efectos del motor de estudio", "MIT"],
      ["Web Audio Modules SDK", "Plugins de efectos (WAM 2.0)", "MIT"],
      ["burns-audio-wam", "Plugins distorsión, delay, EQ (Tom Burns)", "MIT"],
      ["wam-community", "Plugins de la comunidad (Wimmics y otros)", "Varias: GPL/LGPL en algunos efectos de Guitarix y Kapitonov; MIT, CC0 y otras en el resto (ver wam/NOTICE.txt)"],
      ["Supabase JS", "Cuentas, nube y edición en dúo", "MIT"],
      ["Capacitor", "App de Android", "MIT"],
      ["jsPDF y html2canvas", "Exportar PDF", "MIT"],
      ["lamejs (@breezystack)", "Exportar MP3", "LGPL-3.0"],
      ["DOMPurify", "Limpieza de texto en PDF", "Apache-2.0 / MPL-2.0"],
      ["Basic Pitch (Spotify)", "Modelo de reconocimiento de notas del transcriptor", "Apache-2.0"],
      ["TensorFlow.js", "Ejecuta el modelo de notas en el dispositivo", "Apache-2.0"],
      ["@tonejs/midi", "Dependencia de Basic Pitch", "MIT"],
      ["MDX-Net (KUIELab)", "Modelos de separación de voz, batería y bajo (publicados por Ultimate Vocal Remover)", "MIT"],
      ["Demucs v4 (Meta)", "Separación en 6 fuentes: voz, batería, bajo, guitarra, piano y lo demás (htdemucs_6s, exportado a ONNX por MusicFees)", "MIT"],
      ["Beat This! (CPJKU, Universidad Johannes Kepler de Linz)", "Pulso, tiempos fuertes y compás (Foscarin, Schlüter y Widmer, ISMIR 2024; versión ONNX de tuneperfect)", "MIT"],
      ["ONNX Runtime Web", "Ejecuta los modelos de separación en el dispositivo", "MIT"],
      ["Tesseract OCR y tesseract.js", "Lee la letra, los acordes y los números de una imagen, en tu dispositivo", "Apache-2.0"],
      ["Three.js", "Instrumentos en 3D de Aprender", "MIT"],
      ["MakeHuman (equipo MakeHuman)", "Malla de partida de las manos de Aprender, recortada y con huesos propios", "CC0"],
    ];
    const body: Record<typeof tab, HTMLElement[]> = {
      acerca: [
        h("p", null, h("b", null, `MusicFees ${APP_VERSION}`), " — tablaturas y partituras multipista, con edición en dúo, comentarios, propuestas y transcripción de audio a pistas."),
        P("Hecha en Comalcalco, Tabasco. Gratuita, sin anuncios y sin vender datos."),
        N("Código: github.com/ArtisTab25/MusicFees · Reportar un problema: github.com/ArtisTab25/MusicFees/issues"),
      ],
      licencias: [
        N("MusicFees usa estos programas y recursos de terceros. Gracias a sus autores."),
        h("div", { class: "trlist" }, L.map(([n, what, lic]) => h("div", { class: "tr", style: "grid-template-columns:1fr" }, h("div", { class: "nm" }, h("b", null, n), h("small", null, `${what} · ${lic}`))))),
        N("Los plugins de la comunidad se cargan solo cuando eliges uno; el código fuente de los efectos GPL/LGPL está en su carpeta (.dsp) y en sus proyectos originales."),
      ],
      avisos: [
        h("p", { class: "note" }, `Versión ${LEGAL.version} · vigente desde el ${LEGAL.updated}. También en artistab25.github.io/MusicFees/legal.html`),
        h("p", null, LEGAL.summary),
        ...LEGAL.sections.map((sec, k) => h("details", { class: "legal", open: k === 0 }, h("summary", null, sec.title),
          ...sec.items.map(([t, txt]) => h("div", null, h("h4", null, t), h("p", null, txt))))),
      ],

    };
    this.open("Acerca de MusicFees", "full", tabs, ...body[tab]);
  }
}

// ---------- parámetros de plugins WAM ----------
interface WamParamInfo { label?: string; type?: string; minValue: number; maxValue: number; defaultValue: number; choices?: string[]; units?: string }
interface WamParamNode {
  getParameterInfo(): Promise<Record<string, WamParamInfo>>;
  getParameterValues(normalized?: boolean): Promise<Record<string, { value: number }>>;
  setParameterValues(v: Record<string, { id: string; value: number; normalized: boolean }>): Promise<void>;
}
/** Deja fuera parámetros internos: «bypass» y los de rango ilimitado (no se pueden mover con un deslizador). */
function usableParam(id: string, p: WamParamInfo) {
  if (/bypass/i.test(id)) return false;
  return Number.isFinite(p.minValue) && Number.isFinite(p.maxValue) && p.maxValue > p.minValue && p.maxValue - p.minValue < 1e6;
}
function paramLabel(id: string, p: WamParamInfo) {
  const raw = (p.label && p.label !== id ? p.label : id).split("/").filter(Boolean).pop() ?? id;
  return raw.replace(/^\d+_/, "").replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
}
function fmtParam(v: number, p: WamParamInfo) {
  if (p.choices?.length) return p.choices[Math.round(v)] ?? String(v);
  const span = p.maxValue - p.minValue;
  return (span <= 2 ? v.toFixed(2) : span <= 50 ? v.toFixed(1) : String(Math.round(v))) + (p.units ? ` ${p.units}` : "");
}
