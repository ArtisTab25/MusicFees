// Gestos a la vista: un dedo que se mueve enseña lo que no se ve (mantener, arrastrar, pellizcar). Cada pista sale una vez,
// en el lugar donde sirve, y se quita al primer toque. La guía completa está en Ayuda → Gestos.
import { h } from "./dom";
export type Gesto = "toca" | "manten" | "arrastra" | "desliza" | "pellizca" | "doble";
export const mano = (g: Gesto) => h("span", { class: `ges ges-${g}`, "aria-hidden": "true" }, h("i"), g === "pellizca" ? h("i") : null);
export interface Pista { id: string; g: Gesto; text: string; at: () => { x: number; y: number } | null }
let now: HTMLElement | null = null;
export function quitar() { now?.remove(); now = null; }
/** Enseña la primera pista que falte. Devuelve cuál salió. */
export function pista(l: Pista[], P: Record<string, unknown>, save: () => void): string | null {
  if (now || document.querySelector(".sheet,.tour,.aqui,.esc,.learn.wide,dialog[open]")) return null; const seen = (P["gestos:visto"] ??= {}) as Record<string, number>;
  for (const p of l) {
    if (seen[p.id]) continue; const a = p.at(); if (!a) continue; seen[p.id] = 1; save(); const chip = h("p", { role: "status" }, p.text), el = (now = h("div", { class: "ens" }, h("span", { class: "ens-m", style: `left:${a.x}px;top:${a.y}px` }, mano(p.g)), chip)); document.body.append(el);
    const W = Math.min(chip.offsetWidth, innerWidth - 24), up = a.y > innerHeight * 0.55; chip.style.left = `${Math.max(12, Math.min(innerWidth - W - 12, a.x - W / 2))}px`; chip.style.top = `${up ? a.y - 62 - chip.offsetHeight : a.y + 62}px`;
    const off = () => { removeEventListener("pointerdown", off, true); clearTimeout(t); if (now === el) quitar(); }, t = setTimeout(off, 6500); setTimeout(() => addEventListener("pointerdown", off, true), 60); return p.id;
  }
  return null;
}
export const GUIA: [string, [Gesto, string, string][]][] = [
  ["Partitura", [["manten", "Mantén presionado", "Salen las herramientas de esa nota, compás y pista"], ["arrastra", "Mantén y arrastra", "Seleccionas varios tiempos de una vez"], ["toca", "Toca una nota", "La eliges y suena desde ahí"], ["pellizca", "Pellizca", "Acercas o alejas la partitura"], ["toca", "Toca con dos dedos", "Deshaces; con tres, rehaces"], ["desliza", "Desliza una paleta", "Pasas de compás a duración, efectos y texto"]]],
  ["Canción", [["arrastra", "Arrastra una parte en el mapa", "Cambias el orden: verso, coro, puente"], ["desliza", "Desliza el nombre de la pista", "Pasas a la pista anterior o a la siguiente"], ["manten", "Mantén el nombre de la pista", "Sus opciones: sonido, volumen, silencio"], ["desliza", "Desliza una ventana hacia abajo", "La cierras"]]],
  ["Biblioteca", [["manten", "Mantén una canción", "Abrir, 3D, en vivo, compartir, etiquetas y borrar"]]],
  ["Instrumento 3D", [["manten", "Mantén presionado el dibujo", "Velocidad, lectura, mano y más"], ["toca", "Toca una cuerda, tecla o tambor", "Suena, y si quieres, se escribe"], ["toca", "«Acorde» y toca sus notas", "Sale su nombre y lo escribes de una vez"], ["arrastra", "Arrastra", "Giras el instrumento"], ["pellizca", "Dos dedos", "Lo acercas y lo mueves"], ["doble", "Doble toque fuera del instrumento", "Vuelve al ángulo de siempre"], ["arrastra", "Arrastra la tablatura", "Avanzas o regresas en la canción"]]],
  ["Tocar en vivo", [["manten", "Mantén una hoja", "Tono, tempo, anotar y lo demás; con candado no sale"], ["desliza", "Desliza a los lados", "Cambias de hoja en el repertorio"], ["doble", "Doble toque en el candado", "Lo quitas"]]],
];
