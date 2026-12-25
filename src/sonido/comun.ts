// Lo que comparten las ventanas de sonido: colores de pista, aviso de motor apagado y nivel en vivo.
import "../compose/compose.css"; import "../grabar/grabar.css"; import "./sonido.css";
import { h } from "../ui/dom"; import type { Sheets } from "../ui/sheets"; import { metaMap } from "../score/model"; import { gone } from "../grabar/sobre";
const COLORS = ["#e5484d", "#f2a33a", "#46c37b", "#4a8cf0", "#9b5de5", "#e76f51", "#2a9d8f", "#d45d9c"];
export const colorOf = (s: Sheets, t: number) => metaMap(s.c.ed.score)[t]?.color ?? COLORS[t % COLORS.length];
/** Sin motor de estudio: qué falta y el botón para prenderlo. */
export function needStudio(s: Sheets, why: string, again: () => void): HTMLElement | null { if (s.c.engine.fx) return null; const b = h("button", { class: "primary", onclick: async () => { b.disabled = true; b.textContent = "Preparando…"; await s.c.setFx(true); again(); } }, "Activar motor de estudio"); return h("div", { class: "so-need" }, h("p", null, why), b); }
/** Llama a `f` en cada cuadro con el nivel (0–1) de cada pista, mientras la ventana esté abierta. */
export function meter(s: Sheets, root: HTMLElement, f: (level: (t: number) => number) => void) { let raf = 0; const tick = () => { raf = requestAnimationFrame(tick); const fx = s.c.engine.fx; f((t) => (fx && s.c.engine.playing ? Math.min(1, fx.level(t) * 4) : 0)); }; raf = requestAnimationFrame(tick); gone(root, () => { cancelAnimationFrame(raf); s.c.engine.fx?.unwatch(); }); }
export function trackPick(s: Sheets, t: number, on: (t: number) => void, id: string) { return h("div", { class: "field" }, h("label", { for: id }, "Pista"), h("select", { id, onchange: (e: Event) => on(Number((e.target as HTMLSelectElement).value)) }, ...s.c.ed.score.tracks.map((x, i) => h("option", { value: i, selected: i === t }, x.name)))); }
export function playBtn(s: Sheets, root: HTMLElement) { const e = s.c.engine, b = h("button", { class: "primary", onclick: () => e.playPause() }) as HTMLButtonElement, d = () => { b.textContent = e.playing ? "Parar" : "Oír"; }; d(); const t = window.setInterval(d, 200); gone(root, () => clearInterval(t)); return b; }
