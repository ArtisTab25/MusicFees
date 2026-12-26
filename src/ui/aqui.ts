// Menú junto al dedo: mantienes presionado un lugar de la partitura y salen ahí las herramientas de esa nota, de ese
// compás, de esa pista y los ajustes, sin buscarlas en otra pantalla.
import type { Editor } from "../editor/editor";
import type { Engine } from "../player/engine";
import type { Sheets } from "./sheets";
import { kindOf } from "../score/model";
import { h, icon } from "./dom";
import { anim, still } from "./mov";
import { toggleLayer, syncNav } from "./nav";
type Tab = "nota" | "compas" | "pista" | "ajustes";
export interface AquiCtx { ed: Editor; engine: Engine; sheets: Sheets; toast: (m: string) => void; palette: (id: string) => void; three: () => void; zoom: (d: number) => void; layout: () => void; input: () => void; prefs: Record<string, unknown>; save: () => void; onClose?: () => void }
const TABS: [Tab, string][] = [["nota", "Nota"], ["compas", "Compás"], ["pista", "Pista"], ["ajustes", "Ajustes"]];
export function buildAqui(o: AquiCtx) {
  const { ed, engine, sheets: s } = o; let el: HTMLElement | null = null, tab: Tab = "nota", at = { x: 0, y: 0 };
  const close = () => { if (!el) return; const x = el; el = null; removeEventListener("keydown", onKey, true); if (still()) x.remove(); else { x.classList.add("se-va"); void anim(x.querySelector<HTMLElement>(".aqui-card")!, { opacity: [1, 0], transform: ["none", "scale(.96)"] }, 110).then(() => x.remove()); setTimeout(() => x.remove(), 240); } syncNav(); o.onClose?.(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  toggleLayer(() => !!el, close, 9);
  /** `stay`: se queda abierto (interruptores). */
  const run = (fn: () => string | null | void, stay = false) => () => { if (!stay) close(); const m = fn(); if (m) o.toast(m); if (stay) draw(); };
  const quick = (ic: string, label: string, fn: () => string | null | void, off = false) => h("button", { class: "aqui-q", disabled: off, onclick: run(fn) }, icon(ic, 22), h("span", null, label));
  const go = (label: string, sub: string, fn: () => string | null | void) => h("button", { class: "aqui-i", onclick: run(fn) }, h("b", null, label), sub ? h("small", null, sub) : null);
  const sw = (label: string, on: boolean, fn: () => void) => h("button", { class: "aqui-i aqui-sw", role: "switch", "aria-checked": String(on), onclick: run(() => { fn(); }, true) }, h("b", null, label), h("small", null, on ? "Encendido" : "Apagado"));
  function items(t: Tab): (HTMLElement | null)[] {
    const b = ed.cursor.b, i = ed.cursor.t, tr = ed.track, p = tr.playbackInfo, mb = ed.masterBar, drums = kindOf(tr) === "drums";
    if (t === "nota") return [go("Efectos y técnicas", "Bend, slide, vibrato, palm mute", () => o.palette("fx")), go("Duración y dinámica", "Figura, puntillo, fuerza", () => o.palette("note")), drums ? null : go("Acorde aquí", "Escribirlo o buscar su forma", () => void s.chords()), go("Letra", "Sílabas bajo las notas", () => s.lyrics()), go("Escribir tocando", "Micrófono o instrumento", () => void s.compose("hum", true)), go("Ver en 3D", "Dónde va cada dedo", () => o.three())];
    if (t === "compas") return [go("Insertar antes", "", () => ed.insertBar(false)), go("Insertar después", "", () => ed.insertBar(true)), go("Repetir este compás", "En bucle, para practicarlo", () => { engine.loopBars({ s: b, e: b }); if (!engine.playing) engine.playPause(); return `Bucle: compás ${b + 1}.`; }), go("Tempo", `♩ = ${Math.round(ed.tempoHere)} aquí`, () => s.tempo()), go("Compás y estructura", `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}, tono, sección`, () => o.palette("bar")), sw("Inicio de repetición", mb.isRepeatStart, () => ed.barProp("repeatOpen", !mb.isRepeatStart)), sw("Fin de repetición", mb.repeatCount > 0, () => ed.barProp("repeatClose", mb.repeatCount ? 0 : 2)), go("Comentar", "Una nota para tu grupo", () => s.commentsSheet()), go("Borrar compás", "En todas las pistas", () => { ed.deleteBar(); return `Compás ${b + 1} borrado. Deshacer lo regresa.`; })];
    if (t === "pista") return [sw("Silencio", p.isMute, () => ed.commit([{ k: "trackProp", t: i, prop: "mute", val: !p.isMute }])), sw("Solo", p.isSolo, () => ed.commit([{ k: "trackProp", t: i, prop: "solo", val: !p.isSolo }])), go("Sonido y afinación", tr.name, () => s.sets("track")), go("Mezclador", `${ed.score.tracks.length} ${ed.score.tracks.length === 1 ? "pista" : "pistas"}`, () => s.tracks()), go("Pedalera", "Efectos con perillas", () => void s.sonido("pedalera")), sw("Ver todas las pistas", ed.viewAll, () => { ed.viewAll = !ed.viewAll; ed.rerender(); })];
    const z = Math.round(engine.api.settings.display.scale * 100);
    return [h("div", { class: "aqui-zoom", role: "group", "aria-label": "Tamaño de la partitura" }, h("button", { "aria-label": "Alejar", onclick: run(() => o.zoom(-0.1), true) }, icon("zoomOut", 20)), h("span", null, `${z} %`), h("button", { "aria-label": "Acercar", onclick: run(() => o.zoom(0.1), true) }, icon("zoomIn", 20))), go("Vista", o.prefs.layout === "h" ? "Ahora: una línea que avanza" : "Ahora: página", o.layout), sw("Metrónomo", engine.metronome > 0, () => { engine.metronome = engine.metronome > 0 ? 0 : 1; }), go("Teclado", "Cambiar entre el propio y el del teléfono", o.input), go("Preferencias", "Vista, sonido y accesibilidad", () => s.prefsSheet()), go("Exportar", "Audio, PDF, Guitar Pro, MIDI", () => s.exportDialog()), go("Compartir", "Enlace para tu dúo", () => void s.share()), go("Gestos", "Qué se toca, se arrastra y se mantiene", () => s.gestos()), go("Todas las herramientas", "Buscar por nombre", () => s.commands())];
  }
  function draw() {
    if (!el) return; const { b, i } = ed.cursor, card = el.querySelector(".aqui-card")!, sel = ed.sel;
    card.replaceChildren(
      h("div", { class: "aqui-head" }, h("b", null, sel ? "Selección" : `Compás ${b + 1}`), h("small", null, sel ? "Lo de arriba actúa sobre ella" : `Tiempo ${i + 1} · ${ed.track.name}`), h("button", { class: "ibtn", "aria-label": "Cerrar", onclick: close }, icon("close", 18))),
      h("div", { class: "aqui-row", role: "group", "aria-label": "Acciones rápidas" }, quick("play", "Tocar", () => { if (!engine.playing) engine.playPause(); }), quick("copy", "Copiar", () => ed.copySel()), quick("paste", "Pegar", () => ed.paste(), !ed.clip), quick("dup", "Duplicar", () => ed.duplicate()), quick("trash", "Borrar", () => { if (sel) return ed.cutSel(); if (ed.beat?.isEmpty || ed.beat?.isRest) ed.deleteBeat(); else ed.clearBeat(); }), quick("select", "Elegir", () => { ed.clearSelection(); ed.toggleSelecting(true); return "Toca otro tiempo para extender la selección."; })),
      h("div", { class: "aqui-tabs", role: "tablist" }, TABS.map(([k, t]) => h("button", { role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; o.prefs["aqui:tab"] = k; o.save(); draw(); } }, t))),
      h("div", { class: "aqui-list", role: "tabpanel" }, items(tab)));
    place();
  }
  /** Cerca del dedo, sin taparlo y sin salirse de la pantalla. */
  function place() {
    if (!el) return; const c = el.querySelector<HTMLElement>(".aqui-card")!, W = c.offsetWidth, H = c.offsetHeight, m = 8, up = at.y - 34 - H, down = at.y + 30, y = down + H < innerHeight - m ? down : up > m ? up : at.y > innerHeight / 2 ? m : innerHeight - H - m;
    c.style.left = `${Math.max(m, Math.min(innerWidth - W - m, at.x - W / 2))}px`; c.style.top = `${Math.max(m, y)}px`; c.style.transformOrigin = `${at.x - parseFloat(c.style.left)}px ${y < at.y ? "100%" : "0"}`;
  }
  return {
    get open() { return !!el; }, close,
    show(x: number, y: number) {
      el?.remove(); at = { x, y }; const t = o.prefs["aqui:tab"]; tab = TABS.some(([k]) => k === t) ? (t as Tab) : "nota"; if (ed.noteAtCursor() === null && !t) tab = "compas";
      el = h("div", { class: "aqui", role: "dialog", "aria-label": "Herramientas de este lugar", onpointerdown: (e: Event) => { if (e.target === el) { e.preventDefault(); e.stopPropagation(); close(); } } }, h("span", { class: "aqui-dot", style: `left:${x}px;top:${y}px`, "aria-hidden": "true" }), h("div", { class: "aqui-card" })); document.body.append(el); draw(); addEventListener("keydown", onKey, true); void anim(el.querySelector<HTMLElement>(".aqui-card")!, { opacity: [0, 1], transform: ["scale(.92)", "none"] }, 140); (el.querySelector(".aqui-q") as HTMLElement | null)?.focus({ preventScroll: true }); syncNav();
    },
  };
}
