// Primer recorrido: tres minutos con una canción de muestra. Señala el botón de verdad y avanza cuando tú lo haces,
// no cuando le das «siguiente».
import { applyOp, createSong, finishScore, type Op } from "../score/model";
import { h } from "./dom";
import { anim, festeja } from "./mov";

export type Path = "compongo" | "toco" | "aprendo";
export const PATHS: [Path, string, string][] = [["compongo", "Escribir música", "Escribes tu primera frase"], ["toco", "Tocar con mi grupo", "Vas de parte en parte y sacas la hoja"], ["aprendo", "Aprender canciones", "Ves dónde va cada dedo"]];
interface Step { say: string; at: () => Element | DOMRect | null; done: () => boolean; /** botón para quien no puede hacer el gesto */ go?: [string, () => void] }
export interface TourCtx { add: (s: ReturnType<typeof createSong>) => Promise<unknown>; playing: () => boolean; bar: () => number; notes: () => number; depth: () => number; spot: (b: number) => DOMRect | null; pad: () => void; live: () => void; closeLearn: () => void; toast: (m: string) => void; done: (p: Path) => void }

/** Canción de muestra: ocho compases, dos partes y un hueco en el compás 3 para escribir. */
export function muestra() {
  let s = createSong("blank_gtr", 8, "Canción de práctica"); const A = [[2, 3], [3, 2], [4, 0], [5, 1]], B = [[1, 3], [3, 0], [4, 0], [5, 0]], C = [[2, 0], [3, 2], [4, 2], [5, 1]], E = [[1, 0], [3, 2], [4, 1], [5, 0]], open = [0, 40, 45, 50, 55, 59, 64];
  const bar = (b: number, l: number[][]): Op => ({ k: "setVoice", t: 0, b, v: 0, beats: [...l, l[2], l[1], l[2], l[3]].map(([str, fret]) => ({ dur: 8, dots: 0, tup: 0, notes: [{ str, fret, pitch: open[str] + fret, fx: [] }] })) });
  for (const op of [{ k: "barProp", b: 0, prop: "section", val: "A|Verso" }, { k: "barProp", b: 4, prop: "section", val: "B|Coro" }, bar(0, A), bar(1, C), bar(4, A), bar(5, B), bar(6, C), bar(7, E)] as Op[]) s = applyOp(s, op); finishScore(s); return s;
}
let stop: (() => void) | null = null;
export const touring = () => !!stop;
export async function startTour(path: Path, c: TourCtx) {
  stop?.(); await c.add(muestra()); await new Promise((r) => setTimeout(r, 400)); const $ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].find((x) => x.offsetParent !== null) ?? null; let heard = false, base = 0, seen = "";
  const play: Step = { say: "Esta canción es para practicar: no importa si la rompes. Toca ▶ para oírla.", at: () => $(".transport .play"), done: () => { heard ||= c.playing(); return heard; } };
  const S: Record<Path, Step[]> = {
    compongo: [play,
      { say: "El compás 3 está vacío. Toca ahí, sobre las líneas.", at: () => c.spot(2), done: () => c.bar() === 2 && !c.playing() },
      { say: "Elige un número: es el traste. La nota suena y queda escrita.", at: () => $(".pad") ?? $(".ctxstrip"), done: () => c.notes() > base, go: ["Abrir el teclado", c.pad] },
      { say: "Avanza con → y escribe tres notas más. Si te equivocas, ↶ deshace.", at: () => $(".pad") ?? $(".ctxstrip"), done: () => c.notes() >= base + 4 },
      { say: "Ya tienes una frase. Tócala con ▶.", at: () => $(".transport .play"), done: () => c.playing() }],
    toco: [play,
      { say: "Esta tira es toda la canción. Toca «Coro» para ir directo.", at: () => $('.mapa .parte[data-i="1"]') ?? $(".mapa"), done: () => c.bar() >= 4 },
      { say: "Las partes se mueven: mantén una y arrástrala. Prueba, o sigue.", at: () => $(".mapa"), done: () => c.depth() > base, go: ["Seguir", () => { base = -1; }] },
      { say: "Para el ensayo, la misma canción se vuelve hoja de acordes.", at: () => null, done: () => !!document.querySelector(".esc"), go: ["Abrir la hoja en vivo", c.live] }],
    aprendo: [play,
      { say: "Toca 3D para ver el instrumento y la mano.", at: () => $(".btn3d"), done: () => !!document.querySelector(".learn canvas") },
      { say: "Gira la guitarra con un dedo.", at: () => $(".learn canvas"), done: () => [...document.querySelectorAll<HTMLElement>(".learn-pill")].some((x) => !x.hidden && x.textContent === "Centrar") },
      { say: "Avanza golpe por golpe y mira qué dedo se mueve.", at: () => $('.learn [aria-label="Golpe siguiente"]'), done: () => { const t = document.querySelector(".learn-at")?.textContent ?? ""; seen ||= t; return !!seen && t !== seen; } }],
  };
  const steps = S[path]; let i = -1, timer = 0; const ring = h("div", { class: "tour-ring", "aria-hidden": "true" }), say = h("p", { "aria-live": "polite" }), dots = h("span", { class: "tour-dots" }), extra = h("span"), box = h("div", { class: "tour", role: "region", "aria-label": "Primer recorrido" }, say, h("div", { class: "tour-foot" }, dots, extra, h("button", { class: "ghost", onclick: () => end(false) }, "Salir")));
  const end = (won: boolean) => { clearInterval(timer); stop = null; ring.remove(); removeEventListener("resize", place); if (!won) { box.remove(); return; } say.textContent = { compongo: "¡Escribiste tu primera frase! La canción queda en tu biblioteca.", toco: "Listo: la hoja sigue a la canción. Si cambias una, cambia la otra.", aprendo: "Ya sabes usar el instrumento en 3D. En Controles puedes bajar la velocidad." }[path]; dots.textContent = ""; extra.replaceChildren(); box.querySelector(".ghost")!.textContent = "Listo"; festeja(box); c.done(path); setTimeout(() => box.remove(), 6000); };
  stop = () => end(false);
  function place() {
    const a = steps[i]?.at(), r = a instanceof Element ? a.getBoundingClientRect() : a; ring.hidden = !r || r.width < 2; const W = Math.min(340, innerWidth - 24), H = box.offsetHeight; let x = innerWidth / 2 - W / 2, y = innerHeight / 2 - H / 2;
    if (r && r.width >= 2) { Object.assign(ring.style, { left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` }); x = Math.max(12, Math.min(innerWidth - W - 12, r.left + r.width / 2 - W / 2)); y = r.top - H - 16; if (y < 70) y = Math.min(innerHeight - H - 12, r.bottom + 16); }
    box.style.width = `${W}px`; box.style.left = `${x}px`; box.style.top = `${y}px`;
  }
  const next = () => { i++; base = path === "toco" ? c.depth() : i <= 2 ? c.notes() : base; if (i >= steps.length) { end(true); return; } const s = steps[i]; say.textContent = s.say; dots.textContent = `${i + 1} de ${steps.length}`; extra.replaceChildren(...(s.go ? [h("button", { class: "primary", onclick: s.go[1] }, s.go[0])] : [])); place(); void anim(box, { opacity: [0, 1], transform: ["translateY(8px)", "none"] }, 200); };
  document.body.append(ring, box); addEventListener("resize", place); next(); timer = window.setInterval(() => { if (base === -1 || steps[i]?.done()) next(); else place(); }, 250);
}
