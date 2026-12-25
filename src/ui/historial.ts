// Historial visible: la lista de lo que hiciste. Tocas un paso y ves la canción como estaba antes de decidir si regresas.
import type { Editor } from "../editor/editor";
import { infoText } from "../editor/describir";
import { h } from "./dom";
import { vacio } from "./vacio";

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : new Date(t).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }); };
export function historyList(ed: Editor, goBar: (b: number) => void) {
  const list = h("ol", { class: "histo", reversed: true }), box = h("div", null, list); let key = "";
  const draw = () => {
    const past = ed.past, k = `${past.length}:${ed.depth}:${ed.peeking}:${past.at(-1)?.info.at}:${past.at(-1)?.info.n}`; if (k === key) return; key = k;
    if (!past.length) { box.replaceChildren(vacio("pasos", "Todavía no hay cambios", "Escribe algo y aquí verás cada paso, para regresar a cualquiera.")); return; } if (!list.isConnected || list.parentElement !== box) box.replaceChildren(list);
    const now = -(ed.peeking ?? 0), rows = past.map((p) => {
      const here = p.to === now, future = p.to > 0;
      return h("li", { class: `${here ? "here" : ""}${future ? " undone" : ""}`, "aria-current": here ? "step" : undefined }, h("button", { onclick: () => { if (future) return; if (p.info.bar >= 0) goBar(p.info.bar); if (p.to === 0) ed.endPeek(); else ed.peek(-p.to); draw(); }, disabled: future }, h("b", null, infoText(p.info)), h("small", null, [p.info.where, p.to === 0 ? "así está ahora" : ago(p.info.at)].filter(Boolean).join(" · "))),
        here && p.to < 0 ? h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => { ed.jump(p.to); draw(); } }, "Regresar aquí"), h("button", { class: "ghost", onclick: () => { ed.endPeek(); draw(); } }, "Volver a ahora")) : null, future ? h("button", { class: "ghost", onclick: () => { ed.jump(p.to); draw(); } }, "Rehacer hasta aquí") : null);
    });
    const start = h("li", { class: ed.peeking === ed.depth ? "here" : "" }, h("button", { onclick: () => { ed.peek(ed.depth); draw(); }, disabled: !ed.depth }, h("b", null, "Como estaba al abrirla"), h("small", null, ed.depth >= 120 ? "Los pasos más viejos ya no se guardan" : "Antes del primer cambio")), ed.peeking === ed.depth && ed.depth ? h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => { ed.jump(-ed.depth); draw(); } }, "Regresar aquí"), h("button", { class: "ghost", onclick: () => { ed.endPeek(); draw(); } }, "Volver a ahora")) : null);
    list.replaceChildren(...rows.reverse(), start);
  };
  draw(); return { box, draw };
}
