// Mapa de la canción: una tira con sus partes a escala. Tocas para ir; arrastras para cambiar el orden; mientras suena, avanza.
import type { Editor } from "../editor/editor";
import { h } from "./dom";
import { dragList, anim, flip } from "./mov";
import { hash } from "./portada";

const COLORS = ["#8a5a34", "#4f6f45", "#8c4438", "#4d6470", "#93712f", "#6b5270", "#5c6b3c"];
/** Mismo nombre, mismo color: los coros se reconocen de un vistazo. */
export const partColor = (name: string) => COLORS[hash(name.toLowerCase().replace(/[\d\s]+$/, "")) % COLORS.length];

export function buildMap(o: { ed: Editor; toast: (m: string) => void; mark: () => void; go: (b: number) => void }) {
  const { ed } = o, row = h("div", { class: "mapa-row", role: "group", "aria-label": "Partes de la canción" }), head = h("i", { class: "mapa-head", "aria-hidden": "true" }), el = h("nav", { class: "mapa", "aria-label": "Mapa de la canción" }, row); let key = "", at = -1;
  const place = (k: number, to: number) => { const m = ed.placeSection(k, to); if (m) o.toast(`${m} Deshacer lo regresa.`); };
  dragList(row, { axis: "x", item: ".parte", onDrop: (a, b) => { key = ""; place(a, b); } });
  function draw() {
    const secs = ed.sections, one = secs.length === 1 && !ed.score.masterBars[0].section, k = JSON.stringify(secs.map((s) => [s.name, s.marker, s.b, s.e]));
    if (k !== key) {
      const seen = new Map<string, number>(); key = k;
      flip(row, () => row.replaceChildren(...(one ? [h("button", { class: "mapa-new", onclick: o.mark }, "Marca las partes: intro, verso, coro…")] : secs.map((s, i) => {
        const n = (seen.get(s.name) ?? 0) + 1; seen.set(s.name, n);
        return h("button", { class: "parte", "data-k": `${s.name}#${n}`, "data-i": String(i), style: `flex:${s.e - s.b + 1} 0 auto;--c:${partColor(s.name)}`, "aria-label": `${s.name}, compás ${s.b + 1}${s.e > s.b ? ` a ${s.e + 1}` : ""}. Con Alt y flechas se mueve.`, title: `${s.name} · ${s.e - s.b + 1} compases · arrastra para moverla`,
          onclick: () => o.go(s.b), onkeydown: (e: KeyboardEvent) => { if (!e.altKey || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); const to = i + (e.key === "ArrowLeft" ? -1 : 1); place(i, to); (row.children[Math.max(0, Math.min(secs.length - 1, to))] as HTMLElement)?.focus(); } }, h("span", null, s.name));
      })), one ? [] as never : head));
    }
    el.classList.toggle("one", one); move();
  }
  function move() {
    const b = ed.cursor.b, i = ed.sections.findIndex((s) => b >= s.b && b <= s.e), s = ed.sections[i], p = row.querySelector<HTMLElement>(`[data-i="${i}"]`); for (const x of row.querySelectorAll(".parte")) x.setAttribute("aria-current", String(x === p));
    if (!p || !s) return; head.style.transform = `translateX(${p.offsetLeft + (p.offsetWidth * (b - s.b)) / Math.max(1, s.e - s.b + 1)}px)`;
    if (i !== at) { at = i; const r = p.offsetLeft - (row.clientWidth - p.offsetWidth) / 2; if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: r, behavior: document.body.classList.contains("still") ? "auto" : "smooth" }); }
  }
  return { el, draw, /** Late con cada tiempo mientras suena. */ beat: () => { move(); const p = row.querySelector('.parte[aria-current="true"]'); void anim(p, { filter: ["brightness(1.45)", "brightness(1)"] }, 220, "ease-out"); } };
}
