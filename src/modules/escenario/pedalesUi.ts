// Pantalla «Pedales y control MIDI»: se elige la acción, se pisa el pedal y queda; para todo o solo en un repertorio.
import { h, icon } from "../../ui/dom";
import { ACTS, assign, DEFAULTS, type Act, mapFor, type Maps, openMidi, Presses, trigName, usesMidi } from "./pedales";
interface P { get: () => Maps; set: (m: Maps) => void; toast: (m: string, err?: boolean) => void; list: { id: string; name: string } | null }

export function pedales(box: HTMLElement, P: P): () => void {
  let m = P.get(), scope: string | null = P.list?.id ?? null, wait: Act | null = null, midi: Awaited<ReturnType<typeof openMidi>> | null = null, gone = false;
  const seen = h("p", { class: "ped-seen", role: "status" }, "Pisa un pedal para ver qué hace."), devs = h("p", { class: "note" }), list = h("div", { class: "ped-list" });
  const save = (x: Maps) => { m = x; P.set(m); };
  const nameOf = (a: Act) => ACTS.find((x) => x.id === a)!.name;
  // Aquí siempre se distingue la pisada larga, para poder asignarla.
  const presses = new Presses(() => true, (id) => {
    if (wait) { const a = wait, old = mapFor(m, scope)[id]; wait = null; save(assign(m, scope, id, a)); draw(a); seen.textContent = `Listo: ${trigName(id)} → ${nameOf(a)}.${old && old !== a ? ` Antes hacía «${nameOf(old)}».` : ""}`; return; }
    const a = mapFor(m, scope)[id]; seen.textContent = `${trigName(id)[0].toUpperCase()}${trigName(id).slice(1)}: ${a ? nameOf(a) : "sin asignar"}.`;
  });
  const connect = async (ask: boolean) => {
    if (midi) return; try { const x = await openMidi((s) => presses.feed(s)); if (gone) return x.close(); midi = x; } catch (e) { if (ask) P.toast((e as Error).name === "NotAllowedError" ? "Falta el permiso de MIDI. Actívalo en los permisos del sitio o de la app." : (e as Error).message, true); return; }
    const n = midi.names(); devs.textContent = n.length ? `Conectado: ${n.join(", ")}.` : "No veo ningún aparato. Conéctalo por USB o empárejalo por Bluetooth; aparece solo."; con.hidden = n.length > 0;
  };
  const con = h("button", { onclick: () => { midi?.close(); midi = null; void connect(true); } }, "Conectar MIDI");
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement; if (e.ctrlKey || e.metaKey || e.altKey || t.closest?.("input,select,textarea")) return;
    if (e.key === "Escape" && wait) { e.preventDefault(); e.stopPropagation(); const a = wait; wait = null; draw(a); return; } if (["Tab", "Escape", "Shift"].includes(e.key)) return;
    // Sin asignar nada, Intro y espacio siguen oprimiendo botones y las flechas moviendo la pantalla.
    if (!wait) { if (!e.repeat) presses.feed({ id: `key:${e.key}`, down: true, hold: true }); return; } e.preventDefault(); if (!e.repeat) presses.feed({ id: `key:${e.key}`, down: true, hold: true });
  };
  const onUp = (e: KeyboardEvent) => { if (wait) e.preventDefault(); presses.feed({ id: `key:${e.key}`, down: false, hold: true }); };
  document.addEventListener("keydown", onKey, true); document.addEventListener("keyup", onUp, true);
  const draw = (focus?: Act) => {
    const all = { ...DEFAULTS, ...m.all }, own = scope ? m.sets[scope] ?? {} : m.all, eff = mapFor(m, scope), groups = [...new Set(ACTS.map((a) => a.group))];
    list.replaceChildren(...groups.map((g) => h("section", null, h("h3", null, g), ...ACTS.filter((a) => a.group === g).map((a) => {
      const mine = Object.keys(own).filter((k) => own[k] === a.id), rest = Object.keys(eff).filter((k) => eff[k] === a.id && !(k in own));
      return h("div", { class: `ped-row${wait === a.id ? " wait" : ""}` }, h("div", null, h("b", null, a.name),
        rest.length ? h("small", null, `${scope && rest.some((k) => k in m.all) ? "General: " : "De fábrica: "}${rest.map(trigName).join(", ")}`) : null,
        ...mine.map((k) => h("button", { class: "ped-chip", "aria-label": `Quitar ${trigName(k)} de ${a.name}`, onclick: () => { save(assign(m, scope, k, null)); draw(a.id); seen.textContent = `${trigName(k)}: ${all[k] && scope ? `vuelve a «${nameOf(all[k])}»` : DEFAULTS[k] ? `vuelve a «${nameOf(DEFAULTS[k])}»` : "sin asignar"}.`; } }, trigName(k), icon("close", 14)))),
        h("button", { "data-act": a.id, "aria-label": wait === a.id ? "Cancelar" : `Asignar pedal a ${a.name}`, onclick: () => { wait = wait === a.id ? null : a.id; if (wait) { seen.textContent = "Pisa el pedal. Si lo mantienes medio segundo, se guarda como pisada larga."; void connect(false); } draw(a.id); } }, wait === a.id ? "Cancelar" : "Asignar"));
    }))));
    if (focus) list.querySelector<HTMLElement>(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
  };
  const pick = P.list ? h("select", { id: "ped-scope", onchange: () => { scope = pick!.value || null; wait = null; draw(); } }, h("option", { value: P.list.id }, `Solo en «${P.list.name}»`), h("option", { value: "" }, "En todas las tocadas")) : null;
  const pc = h("input", { type: "checkbox", id: "ped-pc", checked: !!m.pc, onchange: () => save({ ...m, pc: pc.checked }) }) as HTMLInputElement;
  box.append(h("p", null, "Sirven pedales Bluetooth de pasar página, pedaleras y controles MIDI, y teclados. Un mismo pedal puede hacer una cosa con pisada corta y otra con pisada larga."),
    ...(pick ? [h("div", { class: "field" }, h("label", { for: "ped-scope" }, "Se guarda"), pick)] : [h("p", { class: "note" }, "Esto vale para todas las tocadas. Para cambiarlo solo en un repertorio, ábrelo desde ese repertorio.")]),
    h("div", { class: "ped-top" }, seen, devs, con), list,
    h("label", { class: "ped-pc", for: "ped-pc" }, pc, h("span", null, "El cambio de programa MIDI abre la pieza con ese número del repertorio (programa 1, primera pieza).")));
  draw(); if (usesMidi(m, scope)) void connect(false);
  return () => { gone = true; midi?.close(); presses.clear(); document.removeEventListener("keydown", onKey, true); document.removeEventListener("keyup", onUp, true); };
}
