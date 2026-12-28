// Barra junto a la nota: al tocar una nota sale ahí mismo lo que más se usa, sin bajar a la paleta.
import type { Editor } from "../editor/editor";
import { kindOf, noteFxState, type NoteFx } from "../score/model";
import { h, icon } from "./dom";
import { anim } from "./mov";

const TECH: [NoteFx, string][] = [["hammer", "Ligado"], ["slide", "Slide"], ["bend", "Bend"], ["vibrato", "Vibrato"], ["palmMute", "Palm mute"], ["letRing", "Dejar sonar"], ["dead", "Muerta ×"], ["harmonic", "Armónico"], ["accent", "Acento"], ["staccato", "Staccato"], ["tie", "Ligar a la anterior"]];
export function buildNoteBar(o: { ed: Editor; toast: (m: string) => void; more: () => void; three: () => void; chord: (from: HTMLElement) => void }) {
  const { ed } = o, main = h("div", { class: "nb-row" }), tech = h("div", { class: "nb-tech", hidden: true }), names = h("div", { class: "nb-tech nb-ac", role: "group", "aria-label": "Nombre del acorde", hidden: true }), el = h("div", { class: "notabar", role: "toolbar", "aria-label": "Acciones de la nota", hidden: true }, main, names, tech); let on = false, key = "", acting = false;
  const pos = () => { const c = ed.cursor; return `${c.t}:${c.b}:${c.v}:${c.i}:${kindOf(ed.track) === "tab" ? c.row : ""}`; };
  const act = (fn: () => string | null | void) => () => { acting = true; const m = fn(); if (m) o.toast(m); acting = false; if (on) draw(); };
  const b = (label: string, what: Node | string, fn: () => string | null | void, extra = {}) => h("button", { "aria-label": label, title: label, onclick: act(fn), ...extra }, what);
  function draw() {
    const beat = ed.beat, drums = kindOf(ed.track) === "drums"; if (!beat) return;
    main.replaceChildren(...[b("Más larga", "♩+", () => ed.longer(), { disabled: beat.duration <= 1 }), b("Más corta", "♪−", () => ed.shorter(), { disabled: beat.duration >= 64 }), b("Puntillo", "♩.", () => ed.toggleDot(), { "aria-pressed": beat.dots > 0 }),
      drums ? null : b("Bajar medio tono", icon("down", 18), () => ed.nudge(-1)), drums ? null : b("Subir medio tono", icon("up", 18), () => ed.nudge(1)),
      h("button", { "aria-label": "Técnicas", title: "Técnicas", "aria-expanded": String(!tech.hidden), onclick: () => { tech.hidden = !tech.hidden; draw(); onSize(); if (!tech.hidden) void anim(tech, { opacity: [0, 1], transform: ["translateY(-4px)", "none"] }, 120); } }, "~"), b("Borrar la nota", icon("trash", 18), () => { ed.backspace(); }), drums ? null : b("Ver en 3D", "3D", o.three)].filter((x) => !!x));
    // El nombre del acorde, ahí mismo: un toque y queda escrito.
    const has = ed.nombre, s = has ? null : ed.sugerencia(3); names.hidden = drums || (!has && !s);
    names.replaceChildren(...(has ? [h("b", null, has), h("button", { onclick: () => o.chord(names) }, "Cambiar"), b(`Quitar el nombre ${has}`, "Quitar", () => ed.nombrar(null))] : (s?.names ?? []).map((x) => b(`Poner el nombre ${x}`, `+ ${x}`, () => ed.nombrar(x))).concat(h("button", { onclick: () => o.chord(names) }, "Otro…"))));
    const n = ed.noteAtCursor(); tech.replaceChildren(...TECH.map(([fx, t]) => b(t, t, () => ed.toggleNoteFx(fx), { "aria-pressed": !!n && noteFxState(n, fx) })), h("button", { onclick: () => { hide(); o.more(); } }, "Más técnicas…"));
  }
  let onSize = () => {};
  function hide() { if (!on) return; on = false; el.hidden = true; tech.hidden = true; }
  el.addEventListener("mousedown", (e) => e.preventDefault()); for (const k of ["pointerdown", "pointerup"]) el.addEventListener(k, (e) => e.stopPropagation());
  return { el, hide, get on() { return on; },
    /** Tras tocar la partitura: sale solo si ahí hay una nota. */
    tapped() { if (!ed.noteAtCursor() || ed.sel || ed.selecting) { hide(); return; } const was = on; on = true; key = pos(); tech.hidden = true; el.hidden = false; draw(); if (!was) void anim(el, { opacity: [0, 1], transform: ["scale(.92)", "none"] }, 160); },
    /** Cada cambio: se va si el cursor se movió, se borró la nota o empezaste a escribir por otro lado. */
    changed() { if (!on || acting) { if (on && !ed.noteAtCursor()) hide(); return; } if (pos() !== key || !ed.noteAtCursor() || ed.sel || ed.selecting) hide(); else draw(); },
    /** La pega a la nota sin taparla: arriba si cabe, si no abajo. `box` y `view` en coordenadas de la partitura. */
    place(box: { x: number; y: number; w: number; h: number } | null, view: { x: number; y: number; w: number; h: number }) { onSize = () => this.place(box, view); if (!on) return; if (!box) { el.hidden = true; return; } el.hidden = false; const W = el.offsetWidth, H = el.offsetHeight, up = box.y - H - 14, top = up >= view.y + 4 ? up : box.y + box.h + 14; el.style.left = `${Math.max(view.x + 6, Math.min(view.x + view.w - W - 6, box.x + box.w / 2 - W / 2))}px`; el.style.top = `${top}px`; } };
}
