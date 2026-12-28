// Menú junto al dedo: mantienes presionado un lugar de la partitura y salen ahí las herramientas de esa nota, de ese
// compás, de esa pista y los ajustes, sin buscarlas en otra pantalla.
import type { Editor } from "../editor/editor";
import type { Engine } from "../player/engine";
import type { Sheets } from "./sheets";
import { kindOf } from "../score/model";
import { h, icon } from "./dom";
import { barra, poner } from "./usos";
import { tarjeta, cabeza, boton, cosa, type Tarjeta } from "./tarjeta";
type Tab = "nota" | "compas" | "pista" | "ajustes";
export interface AquiCtx { ed: Editor; engine: Engine; sheets: Sheets; toast: (m: string) => void; palette: (id: string) => void; three: () => void; zoom: (d: number) => void; layout: () => void; input: () => void; chord: (x: number, y: number) => void; prefs: Record<string, unknown>; save: () => void; onClose?: () => void }
const TABS: [Tab, string][] = [["nota", "Nota"], ["compas", "Compás"], ["pista", "Pista"], ["ajustes", "Ajustes"]];
export function buildAqui(o: AquiCtx) {
  const { ed, engine, sheets: s } = o; let T: Tarjeta | null = null, tab: Tab = "nota", editing = false, slot = 0, px = 0, py = 0;
  const close = () => T?.close();
  /** `stay`: se queda abierto (interruptores). */
  const run = (fn: () => string | null | void, stay = false) => () => { if (!stay) close(); const m = fn(); if (m) o.toast(m); if (stay) draw(); };
  const go = (label: string, sub: string, fn: () => string | null | void) => cosa({ label, sub, fn: run(fn) });
  const sw = (label: string, on: boolean, fn: () => void) => cosa({ label, on, fn: run(() => { fn(); }, true) });
  /** Todo lo que cabe en tu barra. */
  const mute = (prop: "mute" | "solo") => { const p = ed.track.playbackInfo, on = prop === "mute" ? p.isMute : p.isSolo; ed.commit([{ k: "trackProp", t: ed.cursor.t, prop, val: !on }]); return `${prop === "mute" ? "Silencio" : "Solo"} ${on ? "apagado" : "encendido"} en «${ed.track.name}».`; };
  const CAT: Record<string, { icon: string; label: string; fn: () => string | null | void; off?: () => boolean }> = {
    tocar: { icon: "play", label: "Tocar", fn: () => { if (!engine.playing) engine.playPause(); } }, copiar: { icon: "copy", label: "Copiar", fn: () => ed.copySel() }, pegar: { icon: "paste", label: "Pegar", fn: () => ed.paste(), off: () => !ed.clip }, duplicar: { icon: "dup", label: "Duplicar", fn: () => ed.duplicate() },
    borrar: { icon: "trash", label: "Borrar", fn: () => { if (ed.sel) return ed.cutSel(); if (ed.beat?.isEmpty || ed.beat?.isRest) ed.deleteBeat(); else ed.clearBeat(); } }, elegir: { icon: "select", label: "Elegir", fn: () => { ed.clearSelection(); ed.toggleSelecting(true); return "Toca otro tiempo para extender la selección."; } },
    deshacer: { icon: "undo", label: "Deshacer", fn: () => ed.undo(), off: () => !ed.canUndo }, rehacer: { icon: "redo", label: "Rehacer", fn: () => ed.redo(), off: () => !ed.canRedo }, bucle: { icon: "loop", label: "Bucle", fn: () => { const b = ed.cursor.b; engine.loopBars({ s: b, e: b }); if (!engine.playing) engine.playPause(); return `Bucle: compás ${b + 1}.`; } },
    compas: { icon: "plus", label: "Compás", fn: () => ed.insertBar(true) }, efectos: { icon: "wave", label: "Efectos", fn: () => o.palette("fx") }, acorde: { icon: "grid", label: "Acorde", fn: () => o.chord(px, py) }, nombrar: { icon: "tag", label: "Nombrar", fn: () => { const q = ed.nombre ? null : ed.sugerencia(1); if (!q) { o.chord(px, py); return; } return ed.nombrar(q.names[0]); } }, insertar: { icon: "plus", label: "Insertar", fn: () => ed.insertar(true) }, pausa: { icon: "rest", label: "Silencio", fn: () => ed.silencioSigue() }, partir: { icon: "split", label: "Partir", fn: () => ed.partir() }, letra: { icon: "text", label: "Letra", fn: () => s.lyrics() }, grabar: { icon: "mic", label: "Grabar", fn: () => void s.compose("hum", true) },
    tres: { icon: "guitar", label: "3D", fn: () => o.three() }, silencio: { icon: "mute", label: "Callar", fn: () => mute("mute") }, solo: { icon: "solo", label: "Solo", fn: () => mute("solo") }, metronomo: { icon: "metro", label: "Pulso", fn: () => { engine.metronome = engine.metronome > 0 ? 0 : 1; return `Metrónomo ${engine.metronome > 0 ? "encendido" : "apagado"}.`; } },
    pistas: { icon: "tracks", label: "Pistas", fn: () => s.tracks() }, compartir: { icon: "share", label: "Compartir", fn: () => void s.share() },
  };
  const DE_FABRICA = ["tocar", "copiar", "pegar", "duplicar", "borrar", "elegir"];
  const mine = () => barra(o.prefs["aqui:barra"], Object.keys(CAT), DE_FABRICA);
  function items(t: Tab): (HTMLElement | null)[] {
    const b = ed.cursor.b, i = ed.cursor.t, tr = ed.track, p = tr.playbackInfo, mb = ed.masterBar, drums = kindOf(tr) === "drums";
    const q = t === "nota" && !drums && !ed.nombre ? ed.sugerencia(1) : null;
    if (t === "nota") return [q ? go(`Poner «${q.names[0]}»`, "Lo que forman las notas", () => ed.nombrar(q.names[0])) : null, drums ? null : go(ed.nombre ? `Acorde: ${ed.nombre}` : "Acorde aquí", ed.nombre ? "Cambiarlo o quitarlo" : "Su nombre, o escribirlo completo", () => o.chord(px, py)), go("Insertar después", "Un tiempo vacío", () => ed.insertar(true)), go("Insertar antes", "Un tiempo vacío", () => ed.insertar(false)), go("Agregar silencio", "Después de esta nota", () => ed.silencioSigue()), go("Partir en dos", "Mismas notas, mitad de duración", () => ed.partir()), go("Partir en tresillo", "Tres golpes iguales", () => ed.partir(3)), go("Juntar con el que sigue", "Suman su duración", () => ed.juntar()), go("Efectos y técnicas", "Bend, slide, vibrato, palm mute", () => o.palette("fx")), go("Duración y dinámica", "Figura, puntillo, fuerza", () => o.palette("note")), null, go("Letra", "Sílabas bajo las notas", () => s.lyrics()), go("Escribir tocando", "Micrófono o instrumento", () => void s.compose("hum", true)), go("Ver en 3D", "Dónde va cada dedo", () => o.three())];
    if (t === "compas") return [go("Insertar antes", "", () => ed.insertBar(false)), go("Insertar después", "", () => ed.insertBar(true)), go("Repetir este compás", "En bucle, para practicarlo", () => { engine.loopBars({ s: b, e: b }); if (!engine.playing) engine.playPause(); return `Bucle: compás ${b + 1}.`; }), go("Tempo", `♩ = ${Math.round(ed.tempoHere)} aquí`, () => s.tempo()), go("Compás y estructura", `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}, tono, sección`, () => o.palette("bar")), sw("Inicio de repetición", mb.isRepeatStart, () => ed.barProp("repeatOpen", !mb.isRepeatStart)), sw("Fin de repetición", mb.repeatCount > 0, () => ed.barProp("repeatClose", mb.repeatCount ? 0 : 2)), go("Comentar", "Una nota para tu grupo", () => s.commentsSheet()), go("Borrar compás", "En todas las pistas", () => { ed.deleteBar(); return `Compás ${b + 1} borrado. Deshacer lo regresa.`; })];
    if (t === "pista") return [sw("Silencio", p.isMute, () => ed.commit([{ k: "trackProp", t: i, prop: "mute", val: !p.isMute }])), sw("Solo", p.isSolo, () => ed.commit([{ k: "trackProp", t: i, prop: "solo", val: !p.isSolo }])), go("Sonido y afinación", tr.name, () => s.sets("track")), go("Mezclador", `${ed.score.tracks.length} ${ed.score.tracks.length === 1 ? "pista" : "pistas"}`, () => s.tracks()), go("Pedalera", "Efectos con perillas", () => void s.sonido("pedalera")), sw("Ver todas las pistas", ed.viewAll, () => { ed.viewAll = !ed.viewAll; ed.rerender(); })];
    const z = Math.round(engine.api.settings.display.scale * 100);
    return [h("div", { class: "aqui-zoom", role: "group", "aria-label": "Tamaño de la partitura" }, h("button", { "aria-label": "Alejar", onclick: run(() => o.zoom(-0.1), true) }, icon("zoomOut", 20)), h("span", null, `${z} %`), h("button", { "aria-label": "Acercar", onclick: run(() => o.zoom(0.1), true) }, icon("zoomIn", 20))), cosa({ label: "Elegir tu barra", sub: "Las seis acciones de arriba", fn: () => { editing = true; slot = 0; draw(); } }), go("Vista", o.prefs.layout === "h" ? "Ahora: una línea que avanza" : "Ahora: página", o.layout), sw("Metrónomo", engine.metronome > 0, () => { engine.metronome = engine.metronome > 0 ? 0 : 1; }), go("Teclado", "Cambiar entre el propio y el del teléfono", o.input), go("Preferencias", "Vista, sonido y accesibilidad", () => s.prefsSheet()), go("Exportar", "Audio, PDF, Guitar Pro, MIDI", () => s.exportDialog()), go("Compartir", "Enlace para tu dúo", () => void s.share()), go("Gestos", "Qué se toca, se arrastra y se mantiene", () => s.gestos()), go("Todas las herramientas", "Buscar por nombre", () => s.commands())];
  }
  function draw() {
    if (!T) return; const { b, i } = ed.cursor, sel = ed.sel, ids = mine(); if (editing) { drawEdit(ids); return; }
    T.card.replaceChildren(
      cabeza(sel ? "Selección" : `Compás ${b + 1}`, sel ? "Lo de arriba actúa sobre ella" : `Tiempo ${i + 1} · ${ed.track.name}`, close),
      h("div", { class: "aqui-row", role: "group", "aria-label": "Acciones rápidas" }, ids.map((k) => { const c = CAT[k]; return boton({ icon: c.icon, label: c.label, off: c.off?.(), fn: run(c.fn) }); })),
      h("div", { class: "aqui-tabs", role: "tablist" }, TABS.map(([k, t]) => h("button", { role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; o.prefs["aqui:tab"] = k; o.save(); draw(); } }, t))),
      h("div", { class: "aqui-list", role: "tabpanel" }, items(tab)));
    T.place();
  }
  /** Elegir la barra: tocas un lugar y luego lo que va ahí. Si ya estaba en otro lugar, los dos se cambian. */
  function drawEdit(ids: string[]) {
    const set = (l: string[]) => { o.prefs["aqui:barra"] = l; o.save(); }, foco = (q: string) => T!.card.querySelector<HTMLElement>(q)?.focus({ preventScroll: true });
    T!.card.replaceChildren(
      cabeza("Tu barra", `Lugar ${slot + 1} de 6: ¿qué va aquí?`, close),
      h("div", { class: "aqui-row edita", role: "group", "aria-label": "Lugares de tu barra" }, ids.map((k, n) => h("button", { class: "aqui-q", "aria-pressed": String(n === slot), "aria-label": `Lugar ${n + 1}: ${CAT[k].label}`, onclick: () => { slot = n; draw(); foco('.edita [aria-pressed="true"]'); } }, icon(CAT[k].icon, 22), h("span", null, CAT[k].label)))),
      h("div", { class: "aqui-cat", role: "group", "aria-label": "Acciones para elegir" }, Object.entries(CAT).map(([k, c]) => h("button", { class: "aqui-q", "aria-pressed": String(ids.includes(k)), onclick: () => { set(poner(ids, slot, k)); slot = (slot + 1) % 6; draw(); } }, icon(c.icon, 22), h("span", null, c.label)))),
      h("div", { class: "aqui-pie" }, h("button", { class: "ghost", onclick: () => { delete o.prefs["aqui:barra"]; o.save(); slot = 0; draw(); } }, "Como venía"), h("button", { class: "primary", onclick: () => { editing = false; draw(); } }, "Listo")));
    T!.place();
  }
  return {
    get open() { return !!T; }, close,
    show(x: number, y: number) {
      px = x; py = y;
      const t = o.prefs["aqui:tab"]; tab = TABS.some(([k]) => k === t) ? (t as Tab) : "nota"; if (ed.noteAtCursor() === null && !t) tab = "compas"; editing = false;
      tarjeta("Herramientas de este lugar", x, y, (c) => { T = c; draw(); }, () => { T = null; o.onClose?.(); });
    },
  };
}
