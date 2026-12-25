// Técnica en Aprender: elegir otra digitación, revisión de un músico, mapa de esfuerzo y la medida de tu mano.
import { h } from "../../ui/dom";
import type { Sello } from "../../score/model";
import { dialog } from "./reporte";
import { hardest, LEVELS, type Effort } from "./esfuerzo";
import { handBones } from "./hand";

export interface MyHand { /** de la muñeca a la punta del dedo medio, en cm */ largo?: number; /** con el índice en el traste 5, hasta dónde llega el meñique */ traste?: number; /** lo más ancho que alcanzas en el piano, en semitonos */ piano?: number }
let modelCm = 0;
/** Tamaño de la mano dibujada para que mida lo que la tuya. */
export async function scaleFor(m: MyHand): Promise<number> { if (!m.largo) return 1; if (!modelCm) { const L = (await handBones()).L.bones; modelCm = L.get("wrist")!.p.distanceTo(L.get("middle-finger-tip")!.p) * 100; } return Math.max(0.7, Math.min(1.25, m.largo / modelCm)); }

export function openMyHand(cur: MyHand, save: (m: MyHand) => void) {
  const v: MyHand = { ...cur }, out = h("output", null), len = h("input", { type: "range", min: 14, max: 23, step: 0.5, value: v.largo ?? 18.5, id: "mano-largo" }) as HTMLInputElement, show = () => { out.textContent = `${len.value.replace(".", ",")} cm`; }; len.oninput = () => { v.largo = Number(len.value); show(); }; show();
  const sel = (id: string, l: [number, string][], val: number | undefined, set: (x: number | undefined) => void) => h("select", { id, onchange: (e: Event) => set(Number((e.target as HTMLSelectElement).value) || undefined) }, h("option", { value: 0, selected: !val }, "No lo he medido"), ...l.map(([x, t]) => h("option", { value: x, selected: x === val }, t)));
  const d = dialog("Mi mano", "lab mano", h("p", { class: "lab-note" }, "Con esto la mano del dibujo tiene tu tamaño y la app no te propone lo que no alcanzas. Contesta solo lo que toques."),
    h("label", { for: "mano-largo" }, h("b", null, "Largo de tu mano"), h("small", null, "Mide de la muñeca a la punta del dedo medio.")), h("div", { class: "mano-row" }, len, out),
    h("label", { for: "mano-traste" }, h("b", null, "Guitarra o bajo"), h("small", null, "Índice en el traste 5 de cualquier cuerda. Sin forzar, ¿hasta qué traste llega tu meñique?")), sel("mano-traste", [7, 8, 9, 10, 11].map((x) => [x, `Traste ${x}`]), v.traste, (x) => { v.traste = x; }),
    h("label", { for: "mano-piano" }, h("b", null, "Piano"), h("small", null, "Con el pulgar en un do, ¿cuál es la tecla más lejana que alcanzas sin forzar?")), sel("mano-piano", [[9, "La (sexta)"], [11, "Si (séptima)"], [12, "Do (octava)"], [14, "Re (novena)"], [16, "Mi (décima)"]], v.piano, (x) => { v.piano = x; }),
    h("div", { class: "lab-acts" }, h("button", { class: "primary", onclick: () => { if (v.largo === undefined && cur.largo === undefined) v.largo = Number(len.value); save(v); d.close(); } }, "Guardar mi mano"), Object.keys(cur).length ? h("button", { class: "sbtn", onclick: () => { save({}); d.close(); } }, "Quitar mis medidas") : null));
}

export function openEffort(name: string, l: Effort[], loop: (s: number, e: number) => void) {
  const top = hardest(l), n = [0, 0, 0, 0]; for (const x of l) n[x.level]++;
  const d = dialog("Mapa de esfuerzo", "lab esf", h("p", null, `${name}: ${n[2] + n[3]} de ${l.length} compases piden más a la mano.`),
    h("p", { class: "esf-key" }, ...LEVELS.map((t, i) => h("span", null, h("i", { class: `esf${i}` }), `${t} (${n[i]})`))),
    top.length ? h("div", null, h("h3", null, "Empieza por estos"), ...top.map((r) => h("button", { class: "lab-bad", onclick: () => { d.close(); loop(r.s, r.e); } }, h("b", null, r.e > r.s ? `Compases ${r.s + 1}–${r.e + 1}` : `Compás ${r.s + 1}`), h("br"), `${r.why}. Toca para repetirlo en bucle.`))) : h("p", null, "Ninguno pide demasiado. Puedes tocarla de corrido."),
    h("p", { class: "lab-note" }, "Cuenta saltos, estiramientos, cejillas y velocidad a tempo normal, con la digitación que ves. Es una guía para saber por dónde empezar, no dice si la música es difícil."));
}

export interface ReviewCtx { /** posturas distintas de la pista, como índices de golpe */ list: number[]; go: (i: number) => void; where: (i: number) => string; /** abre las opciones del golpe que se ve */ fix: () => void; /** guarda el visto bueno */ sign: (s: Omit<Sello, "h">) => void; prefs: Record<string, unknown>; done: () => void }
/** Un músico recorre la pista postura por postura y deja su visto bueno. */
export function reviewBar(c: ReviewCtx): HTMLElement {
  let i = 0, ok = 0, fix = 0, touched = false; const text = h("b", { "aria-live": "polite" }), el = h("div", { class: "rev-bar", role: "group", "aria-label": "Revisión de un músico" });
  const show = () => { touched = false; c.go(c.list[i]); text.textContent = `¿Se toca así? ${c.where(c.list[i])} · ${i + 1} de ${c.list.length}`; };
  const next = () => { if (touched) fix++; else ok++; if (++i >= c.list.length) sign(); else show(); };
  const sign = () => {
    const name = h("input", { type: "text", maxlength: 60, value: String(c.prefs["learn:quien"] ?? ""), id: "sello-n", autocomplete: "name" }) as HTMLInputElement, inst = h("input", { type: "text", maxlength: 60, value: String(c.prefs["learn:toca"] ?? ""), id: "sello-i" }) as HTMLInputElement, warn = h("p", { class: "dlg-msg", role: "status" });
    const d = dialog("Deja tu visto bueno", "lab", h("p", null, `Revisaste ${ok + fix} posturas: ${ok} estaban bien y ${fix} se corrigieron.`), h("label", { for: "sello-n" }, h("b", null, "Tu nombre")), name, h("label", { for: "sello-i" }, h("b", null, "Qué tocas")), inst, warn,
      h("p", { class: "lab-note" }, "Tu nombre se guarda con la canción y lo verá quien la abra. Lo escribe quien revisa; la app no comprueba quién es. Si después cambian las notas, el visto bueno avisa que ya no corresponde."),
      h("div", { class: "lab-acts" }, h("button", { class: "primary", onclick: () => { const by = name.value.trim(); if (!by) { warn.textContent = "Escribe tu nombre."; name.focus(); return; } c.prefs["learn:quien"] = by; c.prefs["learn:toca"] = inst.value.trim(); c.sign({ by, inst: inst.value.trim(), at: Date.now(), ok, fix }); d.close(); } }, "Firmar la revisión")));
    d.onClose(c.done);
  };
  el.append(text, h("button", { class: "sbtn", onclick: next }, "Está bien"), h("button", { class: "sbtn", onclick: () => { touched = true; c.fix(); } }, "Corregir"), h("button", { class: "sbtn", onclick: () => c.done() }, "Dejarlo")); show(); return el;
}
export const selloText = (s: Sello, now: string) => (s.h === now ? `Revisada por ${s.by}${s.inst ? ` (${s.inst})` : ""}, ${new Date(s.at).toLocaleDateString("es-MX", { dateStyle: "medium" })}` : `Cambió desde que la revisó ${s.by}`);
