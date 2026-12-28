// Ponerle nombre a un acorde sin salir de la partitura: lo que forman las notas, los que ya usas en la canción,
// o escribirlo con teclas propias (sin abrir el teclado del teléfono). En un tiempo vacío también escribe las notas.
import type { Editor } from "../editor/editor";
import { acordesUsados } from "../score/nombrar";
import { NOTE_NAMES } from "../score/chords";
import { parseChord } from "../modules/escenario/chart";
import { escribirAcorde } from "../editor/acorde";
import { h } from "./dom";
import { cabeza, cosa, tarjeta, type Tarjeta } from "./tarjeta";

const TIPOS = ["m", "7", "m7", "maj7", "sus4", "sus2", "dim", "aug", "6", "9", "5", "add9"];
export interface NombreCtx { ed: Editor; toast: (m: string) => void; library: (name: string) => void; auto: { get: () => boolean; set: (v: boolean) => void } }
/** Junto al punto (x, y): la partitura, el teclado propio y el 3D abren la misma tarjeta. */
export function tarjetaAcorde(o: NombreCtx, x: number, y: number) {
  const { ed } = o; let txt = "";
  const paint = (t: Tarjeta) => {
    const now = ed.nombre, s = ed.sugerencia(4), empty = !ed.beat?.notes.length, used = acordesUsados(ed.score, ed.cursor.t).filter((u) => u.name !== now), es = ed.sys === "es";
    const end = (m: string) => { t.close(); if (m) o.toast(m); }, pon = (name: string, frets?: number[]) => end(empty && !s ? escribirAcorde(ed, name, frets) : ed.nombrar(name));
    const chip = (name: string, fn: () => void, on = false, say = "") => h("button", { class: "ch-n", "aria-pressed": on ? "true" : null, "aria-label": say || `Poner ${name}`, onclick: fn }, name), row = (l: string, ...k: HTMLElement[]): HTMLElement => h("div", { class: "ch-row", role: "group", "aria-label": l }, h("small", null, l), h("div", null, ...k));
    const inp = h("input", { type: "text", "aria-label": "Nombre del acorde", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: es ? "Lam7/Sol" : "Am7/G", value: txt }) as HTMLInputElement, go = h("button", { class: "primary" }, empty && !s ? "Escribir" : "Poner") as HTMLButtonElement;
    const val = () => { const v = inp.value.trim(); return v ? v[0].toUpperCase() + v.slice(1) : ""; }, check = () => { txt = inp.value; const v = val(); go.disabled = !v || !parseChord(v); inp.setAttribute("aria-invalid", String(!!v && go.disabled)); };
    inp.oninput = check; inp.onkeydown = (e) => { if (e.key === "Enter" && !go.disabled) { e.preventDefault(); pon(val()); } }; go.onclick = () => pon(val());
    const add = (k: string) => () => { inp.value += k; check(); }, key = (l: string, fn: () => void, name = l) => h("button", { class: "ch-k", "aria-label": name, onclick: fn }, l);
    t.card.classList.add("ch-card");
    t.card.replaceChildren(...([
      cabeza(now ? `Acorde: ${now}` : "Nombre del acorde", empty && !s ? "Escribe también las notas" : s?.de === "arpegio" ? "Por las notas que siguen en el compás" : `Compás ${ed.cursor.b + 1}, tiempo ${ed.cursor.i + 1}`, t.close),
      s ? row("Lo que forman las notas", ...s.names.map((n) => chip(n, () => pon(n), n === now))) : null,
      used.length ? row("De esta canción", ...used.map((u) => chip(u.name, () => pon(u.name, u.frets)))) : null,
      h("div", { class: "ch-in" }, inp, h("button", { class: "ch-k", "aria-label": "Borrar", onclick: () => { inp.value = inp.value.slice(0, -1); check(); } }, "⌫"), go),
      h("div", { class: "ch-keys", role: "group", "aria-label": "Notas" }, ...[0, 2, 4, 5, 7, 9, 11].map((p) => key(NOTE_NAMES[ed.sys][p], add(NOTE_NAMES[ed.sys][p]))), key("♯", add("♯"), "Sostenido"), key("♭", add("♭"), "Bemol"), key("/", add("/"), "Con otro bajo")),
      h("div", { class: "ch-keys tipos", role: "group", "aria-label": "Tipos" }, ...TIPOS.map((k) => key(k, add(k)))),
      h("div", { class: "aqui-list sola" }, now ? cosa({ label: "Quitar el nombre", sub: "Las notas se quedan", fn: () => end(ed.nombrar(null)) }) : null, cosa({ label: ed.sel ? "Nombrar la selección" : "Nombrar toda la pista", sub: "Solo donde cambia el acorde", fn: () => end(ed.nombrarTodos()) }), cosa({ label: "Nombrar al ir escribiendo", on: o.auto.get(), fn: () => { o.auto.set(!o.auto.get()); paint(t); } }), cosa({ label: "Buscar otra posición", sub: "Diagramas, tensiones y 3D", fn: () => { t.close(); o.library(val() || now || s?.names[0] || ""); } }))] as (HTMLElement | null)[]).filter((k): k is HTMLElement => !!k));
    check(); t.place();
  };
  const t = tarjeta("Nombre del acorde", x, y, paint); t.card.querySelector<HTMLElement>(".ch-n")?.focus({ preventScroll: true }); return t;
}
