// Entrada con el teclado normal del teléfono (Samsung, Gboard) y de la computadora.
// En Android el evento keydown llega como "Unidentified", así que se lee lo que el teclado
// inserta en un campo oculto con un texto centinela y se vuelve a dejar igual cada vez.
import type { Editor } from "./editor";
import type { NoteFx } from "../score/model";
import * as at from "@coderline/alphatab";
import { keymap, fromEvent } from "./keymap";

const D = at.model.Duration;
export interface KeyHelp { keys: string; what: string; group: string }

/** Atajos fijos; los que se pueden cambiar están en keymap.ts (KEY_ACTIONS). */
export const KEY_HELP: KeyHelp[] = [
  { group: "Escribir", keys: "0 – 9", what: "Traste en la cuerda elegida (dos dígitos seguidos = 10 a 24)" },
  { group: "Escribir", keys: "Espacio", what: "Siguiente tiempo (lo crea si el compás tiene lugar)" },
  { group: "Escribir", keys: "Borrar ⌫", what: "Quita la nota de la cuerda; si el tiempo está vacío, lo elimina" },
  { group: "Escribir", keys: "Enter", what: "Siguiente compás (lo crea al final)" },
  { group: "Escribir", keys: "↑ / ↓", what: "Cuerda más aguda / más grave (también puedes tocarla)" },
  { group: "Seleccionar", keys: "Mayús + ← →", what: "Seleccionar tiempos (también Mayús + clic, o toque largo en el celular)" },
  { group: "Seleccionar", keys: "Ctrl + C / X / V", what: "Copiar, cortar (deja silencios) y pegar, también en otra pista o canción" },
  { group: "Seleccionar", keys: "Ctrl + A", what: "Seleccionar toda la pista" },
  { group: "Seleccionar", keys: "Supr / ⌫", what: "Vaciar la selección" },
  { group: "Seleccionar", keys: "Esc", what: "Quitar la selección" },
  { group: "Duración", keys: ".", what: "Puntillo" },
  { group: "Duración", keys: ",", what: "Tresillo" },
  { group: "Duración", keys: "1 2 4 8 6 3", what: "En teclados y batería: redonda, blanca, negra, corchea, semicorchea, fusa" },
  { group: "Dinámica", keys: "+  /  −", what: "Más fuerte / más suave desde aquí (ppp … fff)" },
  { group: "Dinámica", keys: "<  /  >", what: "Crescendo / decrescendo" },
  { group: "Tocar y moverse", keys: "Ctrl + ← →", what: "Compás anterior / siguiente" },
  { group: "Tocar y moverse", keys: "Ctrl + ↑ ↓", what: "Pista anterior / siguiente" },
  { group: "Tocar y moverse", keys: "Inicio / Fin", what: "Principio / final de la canción" },
  { group: "Tocar y moverse", keys: "Ctrl + + / −", what: "Acercar / alejar la partitura (también pellizcando)" },
  { group: "Ventanas", keys: "F1  o  ?", what: "Atajos de teclado" },
  { group: "Ventanas", keys: "Esc", what: "Cerrar la ventana abierta" },
];
/** Acciones de la app que los atajos piden (las pone main). */
export interface KeyActions {
  play(): void; save(): void; menu(): void; help(): void; sections(): void; comments(): void; find?(): void;
  passages?(): void; metro?(): void;
  zoom(d: number): void; loop(): void; bar(d: number): void; track(d: number): void; edge(end: boolean): void;
  /** Esc sin selección: cierra la paleta abierta. */
  escape?(): void;
  commands?(): void;
  mic?(): void;
  /** Tarjeta para ponerle nombre al acorde. */
  chord?(): void;
  /** Tab: acepta el acorde fantasma. Devuelve false si no hay. */
  ghost?(): boolean;
}

const DURS: Record<string, number> = { r: D.Whole, b: D.Half, n: D.Quarter, c: D.Eighth, s: D.Sixteenth, f: D.ThirtySecond };

export class KeyInput {
  private input: HTMLInputElement;
  private readonly SENT = "··";
  constructor(private ed: Editor, private toast: (msg: string) => void) {
    const el = document.createElement("input");
    el.type = "text";
    el.id = "kbd";
    el.setAttribute("autocomplete", "off");
    el.setAttribute("autocorrect", "off");
    el.setAttribute("autocapitalize", "off");
    el.setAttribute("spellcheck", "false");
    el.setAttribute("enterkeyhint", "next");
    el.setAttribute("aria-label", "Teclado de edición");
    el.inputMode = "text";
    el.value = this.SENT;
    document.body.appendChild(el);
    this.input = el;
    el.addEventListener("keydown", (e) => this.onKeyDown(e));
    el.addEventListener("input", () => this.onInput());
    el.addEventListener("compositionend", () => this.onInput());
    el.addEventListener("focus", () => { document.body.classList.add("typing"); this.reset(); });
    el.addEventListener("blur", () => document.body.classList.remove("typing"));
    // Teclado físico (computadora, tableta con funda): escribe aunque el campo oculto no tenga el foco.
    document.addEventListener("keydown", (e) => {
      const a = document.activeElement as HTMLElement | null;
      if (a && (a === this.input || a.closest("input,textarea,select,[contenteditable]"))) return;
      if (document.querySelector(".sheet:not(.dock)")) return;
      // En una ventana acoplada, Enter, Espacio y Tab son del botón que tiene el foco.
      if (a?.closest(".sheet.dock button") && ["Enter", " ", "Tab"].includes(e.key)) return;
      this.onKeyDown(e);
    });
  }
  /** Abre el teclado del teléfono. Si el campo ya tenía el foco (el usuario bajó el teclado con
   *  «atrás»), volver a enfocarlo no hace nada en Android: hay que soltarlo y tomarlo otra vez. */
  focus() {
    if (this.focused) this.input.blur();
    this.input.focus({ preventScroll: true });
    this.reset();
  }
  blur() { this.input.blur(); }
  get focused() { return document.activeElement === this.input; }
  private reset() {
    this.input.value = this.SENT;
    try { this.input.setSelectionRange(this.SENT.length, this.SENT.length); } catch { /* algunos navegadores */ }
  }
  actions: KeyActions | null = null;
  private onKeyDown(e: KeyboardEvent) {
    if (e.isComposing || e.key === "Unidentified" || e.key === "Process" || e.keyCode === 229) return;
    const k = e.key;
    let handled = true;
    const mod = e.ctrlKey || e.metaKey, lk = k.toLowerCase(), A = this.actions;
    const act = mod ? keymap.action(fromEvent(e)) : undefined;
    if (A && (k === "MediaPlayPause" || act === "app.play")) A.play();
    else if (A && act === "app.save") A.save();
    else if (A && mod && k === "ArrowLeft") A.bar(-1);
    else if (A && mod && k === "ArrowRight") A.bar(1);
    else if (A && mod && k === "ArrowUp") A.track(-1);
    else if (A && mod && k === "ArrowDown") A.track(1);
    else if (A && k === "Home") A.edge(false);
    else if (A && k === "End") A.edge(true);
    else if (A && act === "app.loop") A.loop();
    else if (A && mod && (k === "+" || k === "=")) A.zoom(0.1);
    else if (A && mod && (k === "-" || k === "_")) A.zoom(-0.1);
    else if (A && act === "app.menu") A.menu();
    else if (A && act === "app.sections") A.sections();
    else if (A && act === "app.comments") A.comments();
    else if (A?.mic && act === "app.mic") A.mic();
    else if (A?.commands && act === "app.commands") A.commands();
    else if (A?.find && (act === "app.find" || (mod && lk === "f"))) A.find();
    else if (A?.passages && act === "app.passages") A.passages();
    else if (A?.metro && act === "app.metro") A.metro();
    else if (A && (k === "F1" || (k === "?" && !mod))) A.help();
    else if (mod && lk === "c") this.toast(this.ed.copySel());
    else if (mod && lk === "x") this.toast(this.ed.cutSel());
    else if (mod && lk === "v") this.toast(this.ed.paste());
    else if (mod && lk === "a") this.ed.selectBars(true);
    else if (k === "Escape") { if (this.ed.sel || this.ed.selecting) this.ed.clearSelection(); else A?.escape?.(); }
    else if ((k === "Backspace" || k === "Delete") && this.ed.sel && this.ed.selectedCount > 1) this.ed.deleteSel();
    else if (k === "Backspace" || k === "Delete") this.ed.backspace();
    else if (k === "Tab" && !mod && !e.shiftKey) handled = !!A?.ghost?.();
    else if (k === "Enter") this.ed.gotoNextBar();
    else if (k === "ArrowLeft") this.ed.prevBeat(e.shiftKey || this.ed.selecting);
    else if (k === "ArrowRight") this.ed.nextBeatPlain(e.shiftKey || this.ed.selecting);
    else if (k === "ArrowUp") this.ed.stringUp();
    else if (k === "ArrowDown") this.ed.stringDown();
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "z") e.shiftKey ? this.ed.redo() : this.ed.undo();
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "y") this.ed.redo();
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) handled = this.char(k);
    else handled = false;
    if (handled) { e.preventDefault(); this.reset(); }
  }
  private onInput() {
    const v = this.input.value;
    if (v.length < this.SENT.length) {
      for (let i = 0; i < this.SENT.length - v.length; i++) this.ed.backspace();
    } else {
      const added = v.startsWith(this.SENT) ? v.slice(this.SENT.length) : v.replace(/·/g, "");
      for (const ch of added) {
        if (ch === "\n") this.ed.gotoNextBar();
        else this.char(ch);
      }
    }
    this.reset();
  }
  /** Interpreta un carácter. Devuelve false si no tiene atajo. */
  char(ch: string): boolean {
    const ed = this.ed;
    if (/^[0-9]$/.test(ch)) { ed.digit(Number(ch)); return true; }
    if (ch === " ") { ed.advance(); return true; }
    if (ch === ".") { ed.toggleDot(); return true; }
    if (ch === ",") { ed.toggleTuplet(3); return true; }
    if (ch === "+" || ch === "=") { ed.louder(); return true; }
    if (ch === "-" || ch === "–" || ch === "−" || ch === "_") { ed.softer(); return true; }
    if (ch === "<") { ed.hairpin(1); return true; }
    if (ch === ">") { ed.hairpin(2); return true; }
    const id = keymap.action(ch);
    if (!id) return false;
    if (id === "ed.rest") { ed.silencio(); return true; }
    const dice = (m: string) => { if (m) this.toast(m); return true; };
    if (id === "ed.ins") return dice(ed.insertar(true));
    if (id === "ed.insb") return dice(ed.insertar(false));
    if (id === "ed.split") return dice(ed.partir());
    if (id === "ed.join") return dice(ed.juntar());
    if (id === "ed.name") { const s = ed.sugerencia(1); if (ed.nombre || !s) this.actions?.chord?.(); else dice(ed.nombrar(s.names[0])); return true; }
    if (id === "ed.up") { ed.stringUp(); return true; }
    if (id === "ed.down") { ed.stringDown(); return true; }
    if (id === "fx.tap") { ed.beatFx("tap"); return true; }
    if (id.startsWith("dur.")) { ed.setDuration(DURS[id.slice(4)]); return true; }
    if (id.startsWith("fx.")) {
      const msg = ed.toggleNoteFx(id.slice(3) as NoteFx);
      if (msg) this.toast(msg);
      return true;
    }
    return false;
  }
}
