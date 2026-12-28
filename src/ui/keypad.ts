// Teclado propio de MusicFees: trastes, movimiento y duraciones en la pantalla, sin depender
// del teclado del teléfono (que tapa media partitura y en Android a veces no se abre).
import * as at from "@coderline/alphatab";
import type { Editor } from "../editor/editor";
import { kindOf } from "../score/model";
import { h } from "./dom";
import { pcName } from "../score/chords";

const D = at.model.Duration;
type Key = { label: string | (() => string); aria: string | (() => string); act: () => void; cls?: string; on?: () => boolean; off?: () => boolean };

export interface KeypadHooks {
  hide: () => void;
  toast: (m: string) => void;
  /** Abre la lista de patrones de rasgueo. */
  strums: () => void;
  /** Hojas de la selección: técnica en bloque y cambio de métrica. */
  tech: () => void;
  meter: () => void;
  /** Volver a tocar los compases seleccionados. */
  replay: () => void;
  /** Tarjeta para ponerle nombre al acorde, junto al botón. */
  chord: (from: HTMLElement) => void;
  /** Se abrió o se cerró el diapasón táctil. */
  fret?: () => void;
  /** Diapasón al revés (zurdos). */
  lefty: () => boolean;
}

export function buildKeypad(ed: Editor, hooks: KeypadHooks) {
  const el = h("div", { class: "pad", role: "group", "aria-label": "Teclado de MusicFees" });
  const digit = (n: number): Key => ({ label: String(n), aria: `Traste ${n}`, act: () => ed.digit(n), cls: "num" });
  const dur = (d: number, g: string, name: string): Key => ({ label: g, aria: name, act: () => ed.setDuration(d), cls: "mus", on: () => (ed.beat?.duration ?? -1) === d });
  const nav: Record<string, Key> = {
    prev: { label: "←", aria: "Tiempo anterior", act: () => ed.prevBeat(), cls: "nav" },
    next: { label: "→", aria: "Siguiente tiempo (espacio)", act: () => ed.advance(), cls: "nav" },
    bar: { label: "↵", aria: "Siguiente compás", act: () => ed.gotoNextBar(), cls: "nav" },
    del: { label: "⌫", aria: "Borrar", act: () => ed.backspace(), cls: "del" },
    rest: { label: "𝄽", aria: "Silencio: vacía el tiempo; si ya está vacío, sigue", act: () => ed.silencio(), cls: "mus" },
    trip: { label: "3", aria: "Tresillo", act: () => ed.toggleTuplet(3), cls: "mus small", on: () => !!ed.beat?.hasTuplet },
    dot: { label: "·", aria: "Puntillo", act: () => ed.toggleDot(), cls: "mus", on: () => !!ed.beat?.dots },
    sel: { label: "⬚", aria: "Seleccionar (copiar, cortar, pegar, transponer)", act: () => ed.toggleSelecting(true), cls: "nav" },
    hide: { label: "▾", aria: "Ocultar el teclado", act: () => hooks.hide(), cls: "nav" },
  };
  // Herramientas de escritura activa (fila extra, siempre visible).
  let fretMode = false;
  const sug = () => (ed.nombre ? null : ed.sugerencia(1)), say0 = (m: string) => { if (m) hooks.toast(m); };
  let chordBtn: HTMLElement | null = null, chordRev = "", chordTxt = "", chordDo: string | null = null;
  /** «+ Am» si lo escrito forma un acorde sin nombre (un toque y queda); «Am» si ya lo tiene; «Acorde» si no hay qué nombrar. */
  const chord = () => { const c = ed.cursor, k = `${ed.rev}:${c.t}:${c.b}:${c.v}:${c.i}:${ed.sys}`; if (k !== chordRev) { chordRev = k; const n = ed.nombre, s = n ? null : sug(); chordDo = s?.names[0] ?? null; chordTxt = n ?? (chordDo ? `+ ${chordDo}` : "Acorde"); } return chordTxt; };
  const tools: Record<string, Key> = {
    chord: { label: chord, aria: () => { chord(); return ed.nombre ? `Acorde ${ed.nombre}: cambiar el nombre` : chordDo ? `Poner el nombre ${chordDo}` : "Escribir o nombrar un acorde"; }, act: () => { chord(); if (chordDo) say0(ed.nombrar(chordDo)); else hooks.chord(chordBtn!); }, cls: "txt small acorde", on: () => { chord(); return !!chordDo; } },
    more: { label: "▾", aria: "Más opciones del acorde", act: () => hooks.chord(chordBtn!), cls: "txt small mini" },
    ins: { label: "Insertar", aria: "Insertar un tiempo vacío después", act: () => say0(ed.insertar(true)), cls: "txt small" },
    sil: { label: "+ 𝄽", aria: "Agregar un silencio después y seguir", act: () => say0(ed.silencioSigue()), cls: "txt small mix" },
    split: { label: "Partir", aria: "Partir el tiempo en dos", act: () => say0(ed.partir()), cls: "txt small" },
    join: { label: "Juntar", aria: "Juntar con el tiempo que sigue", act: () => say0(ed.juntar()), cls: "txt small" },
    before: { label: "Insertar antes", aria: "Insertar un tiempo vacío antes", act: () => say0(ed.insertar(false)), cls: "txt small" },
    repeat: { label: "Repetir", aria: "Repetir el tiempo anterior", act: () => { const m = ed.repeatPrev(); if (m) hooks.toast(m); }, cls: "txt small" },
    fill: { label: "Completar", aria: "Completar el compás con silencios", act: () => hooks.toast(ed.fillBar()), cls: "txt small", on: () => Math.abs(ed.barGap) > 1 },
    fret: { label: "Diapasón", aria: "Escribir tocando un diapasón", act: () => { fretMode = !fretMode; drawn = ""; update(); hooks.fret?.(); }, cls: "txt small", on: () => fretMode },
    strum: { label: "Rasgueo", aria: "Aplicar un patrón de rasgueo", act: () => hooks.strums(), cls: "txt small" },
  };
  const music = [tools.chord, tools.more, tools.ins, tools.sil], cuts = [tools.split, tools.join, tools.before];
  const durs = [dur(D.Whole, "𝅝", "Redonda"), dur(D.Half, "𝅗𝅥", "Blanca"), dur(D.Quarter, "♩", "Negra"), dur(D.Eighth, "♪", "Corchea"), dur(D.Sixteenth, "𝅘𝅥𝅯", "Semicorchea")];

  const layouts = {
    tab: [
      [1, 2, 3, 4, 5].map(digit).concat(nav.prev, nav.next, nav.del),
      [6, 7, 8, 9, 0].map(digit).concat(nav.rest, nav.bar, nav.trip),
      durs.concat(nav.dot, nav.sel, nav.hide),
      [...music, tools.repeat, tools.fill, tools.fret, tools.strum, ...cuts],
    ],
    fret: [
      [nav.prev, nav.next, nav.bar, nav.del, nav.rest, nav.hide],
      durs.concat(nav.dot, nav.trip, nav.sel),
      [...music, tools.fret, tools.repeat, tools.fill, tools.strum, ...cuts],
    ],
    other: [
      [nav.prev, nav.next, nav.bar, nav.del, nav.rest, nav.sel, nav.hide],
      durs.concat(dur(D.ThirtySecond, "𝅘𝅥𝅰", "Fusa"), nav.dot, nav.trip),
      [...music, tools.repeat, tools.fill, ...cuts],
    ],
    drums: [] as Key[][],
  };
  layouts.drums = [layouts.other[0], layouts.other[1], [tools.ins, tools.sil, tools.repeat, tools.fill, ...cuts]];
  // ---------- diapasón táctil ----------
  const FRETS = 15, MARKS = new Set([3, 5, 7, 9, 12, 15]);
  const board = h("div", { class: "fretboard", role: "grid", "aria-label": "Diapasón: toca cuerda y traste" });
  let boardKey = "";
  function drawBoard() {
    const tr = ed.track, st = tr.staves[0], n = st.tuning.length;
    const key = `${tr.index}:${st.tuning.join()}:${hooks.lefty()}`;
    const beat = ed.beat;
    if (key !== boardKey) {
      boardKey = key;
      const frets = Array.from({ length: FRETS + 1 }, (_, f) => f);
      if (hooks.lefty()) frets.reverse();
      board.replaceChildren(
        h("div", { class: "fb-row fb-nums" }, h("span", { class: "fb-name" }, ""), ...frets.map((f) => h("span", { class: `fb-num${MARKS.has(f) ? " mk" : ""}` }, String(f)))),
        ...Array.from({ length: n }, (_, row) => {
          const s = ed.stringOfRow(row), open = st.tuning[n - s];
          return h("div", { class: "fb-row", role: "row" }, h("span", { class: "fb-name" }, pcName(open)),
            ...frets.map((f) => h("button", { class: `fb-cell${f === 0 ? " open" : ""}`, "data-row": row, "data-fret": f, "aria-label": `Cuerda ${row + 1}, traste ${f} (${pcName(open + f)})`, onclick: () => ed.fretOn(row, f) }, pcName(open + f))));
        }));
    }
    // Marca las notas del tiempo actual.
    const on = new Set((beat?.notes ?? []).map((x) => `${ed.rowOfString(x.string)}:${x.fret}`));
    for (const b of board.querySelectorAll<HTMLButtonElement>(".fb-cell")) b.classList.toggle("on", on.has(`${b.dataset.row}:${b.dataset.fret}`));
  }
  // Barra de selección: reemplaza al teclado mientras hay algo seleccionado.
  const say = (m: string) => hooks.toast(m);
  const tx = (n: number) => () => say(ed.transpose(n));
  const selRows: Key[][] = [
    [{ label: "Copiar", aria: "Copiar", act: () => say(ed.copySel()), cls: "txt" }, { label: "Cortar", aria: "Cortar (deja silencios)", act: () => say(ed.cutSel()), cls: "txt" },
      { label: "Pegar", aria: "Pegar aquí", act: () => say(ed.paste()), cls: "txt hi" }, { label: "Vaciar", aria: "Vaciar la selección", act: () => ed.deleteSel(), cls: "txt del" }],
    [{ label: "8va ↓", aria: "Transponer una octava abajo", act: tx(-12), cls: "txt" }, { label: "♭ −½", aria: "Transponer medio tono abajo", act: tx(-1), cls: "txt" },
      { label: "♯ +½", aria: "Transponer medio tono arriba", act: tx(1), cls: "txt" }, { label: "8va ↑", aria: "Transponer una octava arriba", act: tx(12), cls: "txt" }],
    [{ label: "←", aria: "Extender a la izquierda", act: () => ed.prevBeat(true), cls: "nav" }, { label: "→", aria: "Extender a la derecha", act: () => ed.nextBeatPlain(true), cls: "nav" },
      { label: "Compases", aria: "Seleccionar compases completos", act: () => ed.selectBars(), cls: "txt" }, { label: "Listo ✕", aria: "Terminar la selección", act: () => ed.clearSelection(), cls: "txt" }],
    [{ label: "Todas las pistas", aria: "Seleccionar estos compases en todas las pistas", act: () => ed.toggleAllTracks(), cls: "txt small", on: () => !!ed.sel?.all },
      { label: "Pegar insertando", aria: "Pegar abriendo compases nuevos", act: () => say(ed.paste(true)), cls: "txt small" },
      { label: "Duplicar", aria: "Duplicar los compases seleccionados", act: () => say(ed.duplicate()), cls: "txt small" },
      { label: "Borrar compases", aria: "Borrar los compases seleccionados", act: () => say(ed.deleteBars()), cls: "txt small del" }],
    [{ label: "● Tocarlos otra vez", aria: "Corregir tocando: solo se reemplazan estos compases", act: () => hooks.replay(), cls: "txt small hi" }],
    [{ label: "Técnica…", aria: "Aplicar una técnica a toda la selección", act: () => hooks.tech(), cls: "txt small" },
      { label: "Doble tiempo", aria: "Doble tiempo: todo dura la mitad", act: () => say(ed.scaleTime(0.5)), cls: "txt small" },
      { label: "Mitad de tiempo", aria: "Mitad de tiempo: todo dura el doble", act: () => say(ed.scaleTime(2)), cls: "txt small" },
      { label: "Métrica…", aria: "Cambiar la métrica de estos compases", act: () => hooks.meter(), cls: "txt small" }],
  ];
  const val = (x: string | (() => string)) => (typeof x === "string" ? x : x());
  const info = h("div", { class: "pinfo", "aria-live": "polite" });
  let drawn = "";
  let buttons: [HTMLButtonElement, Key][] = [];
  function update() {
    const which = ed.selecting || ed.sel ? "sel" : kindOf(ed.track) === "tab" ? (fretMode ? "fret" : "tab") : kindOf(ed.track) === "drums" ? "drums" : "other";
    if (which === "sel") {
      const n = ed.selectedCount, clip = ed.clip;
      const what = ed.sel?.all ? `${n} ${n === 1 ? "compás" : "compases"} en todas las pistas` : `${n} tiempo${n === 1 ? "" : "s"} seleccionado${n === 1 ? "" : "s"}`;
      info.textContent = `${what} · toca otro tiempo para extender${clip ? ` · en el portapapeles: ${clip.whole ? `${clip.bars.length} ${clip.bars.length > 1 ? "compases" : "compás"}` : "tiempos"} de ${clip.from}` : ""}`;
    }
    if (which !== drawn) {
      drawn = which;
      buttons = [];
      const rows = which === "sel" ? selRows : layouts[which];
      el.classList.toggle("selmode", which === "sel");
      el.classList.toggle("fretmode", which === "fret");
      boardKey = "";
      el.replaceChildren(...(which === "sel" ? [info] : []), ...(which === "fret" ? [board] : []), ...rows.map((row) => h("div", { class: row.every((k) => k.cls?.includes("txt small")) && which !== "sel" ? "prow trow" : "prow" }, row.map((k) => {
        const b = h("button", { class: `pk ${k.cls ?? ""}`, "aria-label": val(k.aria), title: val(k.aria), onclick: () => k.act() }, val(k.label));
        if (k === tools.chord) chordBtn = b; buttons.push([b, k]);
        return b;
      }))));
    }
    for (const [b, k] of buttons) { if (k === tools.chord) { const t = val(k.label), a = val(k.aria); if (b.textContent !== t) b.textContent = t; if (b.title !== a) { b.title = a; b.setAttribute("aria-label", a); } b.classList.toggle("listo", k.on!()); } else if (k.on) b.setAttribute("aria-pressed", String(k.on())); }
    if (which === "fret") drawBoard();
  }
  update();
  return { el, update };
}
