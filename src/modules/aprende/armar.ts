// Armar un acorde en el modelo 3D: tocas las notas en el mástil (o el teclado), sale su nombre y con un toque queda escrito
// en la canción, con notas y nombre, o solo el nombre si las notas ya estaban.
import { h, icon } from "../../ui/dom";
import type { Nota, Tocador } from "./tocador";

export interface Lugar { midis: number[]; name: string | null; b: number; i: number }
export interface ArmarOpts {
  T: Tocador; names: (midis: number[]) => string[]; /** altura real de lo que se toca en el modelo */ real: (midi: number) => number;
  /** El tiempo del cursor. */ at: () => Lugar | null; write: (l: Nota[], name: string | null, notes: boolean) => string; next: () => void; undo: () => void;
  dur: () => HTMLSelectElement; toast: (m: string) => void; card: (el: HTMLElement) => void; onChange: (on: boolean) => void;
}
export function armador(o: ArmarOpts) {
  const el = h("div", { class: "arma", role: "group", "aria-label": "Armar un acorde", hidden: true }), say = h("p", { class: "arma-say", "aria-live": "polite" }), chips = h("div", { class: "arma-row", role: "group", "aria-label": "Nombre del acorde" }), acts = h("div", { class: "arma-row" }); el.append(chips, acts, say);
  let on = false, pick = "", dur: HTMLSelectElement | null = null;
  const reales = () => o.T.notas.map((x) => o.real(x.midi)).sort((a, b) => a - b), b = (t: string | Node, f: () => void, c = "sbtn", x = {}) => h("button", { class: c, onclick: f, ...x }, t);
  function draw() {
    if (!on) return; const m = reales(), at = o.at(), names = m.length > 1 ? o.names(m) : [], same = !!at && !!m.length && at.midis.slice().sort((a, c) => a - c).join() === m.join(); if (!names.includes(pick)) pick = (same && at?.name && names.includes(at.name) ? at.name : names[0]) ?? "";
    const donde = at ? `compás ${at.b + 1}, tiempo ${at.i + 1}` : "";
    chips.replaceChildren(...(names.length ? names.map((n) => b(n, () => { pick = n; draw(); }, "arma-n", { "aria-pressed": String(n === pick) })) : [h("span", null, m.length > 1 ? "Estas notas no forman un acorde con nombre común." : m.length ? "Toca otra cuerda para formar el acorde." : "Toca las notas del acorde en el modelo.")]), ...(same ? [b("Otro nombre…", () => o.card(chips), "arma-n otro")] : []));
    const listo = same && (!pick || at!.name === pick), put = (name: string | null, notes: boolean) => () => { const r = o.write(o.T.notas, name, notes); if (r) o.toast(r); draw(); };
    acts.replaceChildren(...[dur ??= o.dur(), listo ? b("Siguiente", sig, "sbtn arma-ok") : same ? b(`Poner «${pick}»`, put(pick, false), "sbtn arma-ok") : b(pick ? `Escribir ${pick}` : "Escribir", put(pick || null, true), "sbtn arma-ok", { disabled: !m.length }),
      !same && at?.midis.length && pick ? b("Solo el nombre", put(pick, false)) : null, b(icon("play", 18), () => o.T.suena(), "sbtn", { "aria-label": "Oír el acorde", disabled: !m.length }), b("Limpiar", () => { o.T.pon([]); draw(); }, "sbtn", { disabled: !m.length }), b(icon("undo", 18), () => { o.undo(); draw(); }, "sbtn", { "aria-label": "Deshacer" })].filter((x) => !!x));
    say.textContent = `Va en el ${donde}.${m.length ? " Toca otra vez una nota para quitarla." : ""}`;
  }
  function sig() { o.next(); o.T.pon([]); draw(); }
  return { el, draw, get on() { return on; },
    set(v: boolean) { if (v === on) return; on = v; el.hidden = !v; pick = ""; o.T.arma = v; if (!v) { o.T.flush(); dur = null; } o.onChange(v); draw(); },
    /** Se ve otro tiempo: se empieza con lo que ya tiene escrito. */
    load(l: Nota[]) { if (!on) return; pick = ""; o.T.pon(l, false); draw(); } };
}
