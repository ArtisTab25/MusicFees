// Bloque «Sesiones» de la ventana Entrada de sonido: guardar cómo está todo y volver a ponerlo.
import "./grabar.css";
import { h } from "../ui/dom";
import type { AppCtx } from "../ui/sheets";
import { entrada, setEntrada } from "../audio/entrada";
import { currentMic, micLevel, setMicLevel } from "../audio/mic";
import { getLatency, setLatency } from "../player/latency";
import type { Cond } from "../compose/lab";
import type { What } from "../compose/escribir";
import { about, loadSesiones, saveSesiones, type Sesion } from "./sesiones";

const KIND: [What, string][] = [["melodia", "Voz o melodía"], ["acordes", "Guitarra o teclado"], ["bajo", "Bajo"], ["percu", "Percusión"]];
export function sesionesBox(c: AppCtx, changed: () => void): HTMLElement {
  const P = c.prefs as Record<string, unknown>, box = h("div", { class: "ss" }); let form = false;
  const conds = () => (P["cap:cond"] as Partial<Record<What, Cond>>) ?? {};
  const make = (name: string, what: What, id = `ses-${crypto.randomUUID()}`): Sesion => { const dev = currentMic()?.device ?? entrada().label; return { id, name, at: Date.now(), what, entrada: { ...entrada() }, mic: micLevel(what === "melodia" ? "voz" : what, dev), device: dev, cond: conds()[what] ?? null, latency: getLatency(), phones: P["mic:phones"] === true }; };
  const apply = (x: Sesion) => { setEntrada(x.entrada); if (x.mic && x.device) setMicLevel(x.what === "melodia" ? "voz" : x.what, x.device, x.mic); const k = { ...conds() }; if (x.cond) k[x.what] = x.cond; else delete k[x.what]; P["cap:cond"] = k; P["cap:que"] = x.what; P["mic:phones"] = x.phones; P["ses:on"] = x.id; setLatency(x.latency); c.savePrefs(); c.toast(`«${x.name}» lista.`); draw(); changed(); };
  const draw = () => {
    const l = loadSesiones(), on = P["ses:on"], put = (n: Sesion[]) => { if (!saveSesiones(n)) c.toast("No hay espacio para guardar.", true); draw(); };
    const name = h("input", { type: "text", id: "ses-n", maxlength: 60, placeholder: "Bajo por la UMC202" }) as HTMLInputElement, what = h("select", { id: "ses-w" }, ...KIND.map(([k, t]) => h("option", { value: k, selected: k === (P["cap:que"] ?? "melodia") }, t))) as HTMLSelectElement;
    box.replaceChildren(h("h3", null, "Sesiones guardadas"), ...(l.length ? l.map((x) => h("div", { class: `ss-row${x.id === on ? " on" : ""}` }, h("button", { class: "ss-main", "aria-pressed": x.id === on, "aria-label": `Usar ${x.name}`, onclick: () => apply(x) }, h("b", null, x.name), h("small", null, about(x))), h("button", { class: "ghost", "aria-label": `Actualizar ${x.name} con lo de ahora`, onclick: () => { if (confirm(`¿Guardar en «${x.name}» cómo está todo ahora?`)) put(l.map((q) => (q.id === x.id ? make(x.name, x.what, x.id) : q))); } }, "Actualizar"), h("button", { class: "ghost danger", "aria-label": `Borrar ${x.name}`, onclick: () => { if (confirm(`¿Borrar la sesión «${x.name}»?`)) put(l.filter((q) => q.id !== x.id)); } }, "Borrar"))) : [h("p", { class: "note" }, "Guarda la entrada, el canal, el nivel y las condiciones de cada instrumento, y vuelve a ponerlos con un toque.")]),
      form ? h("div", { class: "gr" }, h("div", { class: "field" }, h("label", { for: "ses-n" }, "Nombre"), name), h("div", { class: "field" }, h("label", { for: "ses-w" }, "Para"), what), h("div", { class: "gr-acts" }, h("button", { class: "primary", onclick: () => { const n = name.value.trim(); if (!n) { c.toast("Ponle un nombre."); name.focus(); return; } const x = make(n, what.value as What); P["ses:on"] = x.id; c.savePrefs(); form = false; put([x, ...l]); c.toast("Sesión guardada."); } }, "Guardar"), h("button", { class: "ghost", onclick: () => { form = false; draw(); } }, "Cancelar"))) : h("button", { class: "ghost", onclick: () => { form = true; draw(); box.querySelector<HTMLInputElement>("#ses-n")?.focus(); } }, "Guardar cómo está ahora"));
  }; draw(); return box;
}
