// Galería de instrumentos: todos los modelos con su imagen, su familia y su registro; se oyen, se tocan y se aprenden.
import { h } from "../../ui/dom";
import { Stage3D } from "./scene";
import { INSTS, isBowed, nameOf, type InstId } from "./digitacion";
import { SOLO, type SoloId } from "./percusion3d";
import { isFret, KINDS } from "./revisar";
import { isLuth, LUTHS } from "./cuerdas3d";
import { tuningFor } from "./registro";
import { dialog } from "./reporte";
import { isPercKind, rangeOf, rhythmFor, type AnyKind } from "./lecciones";
import { buildKind, nameOfAny, openLesson } from "./leccionUi";
import { Tocador } from "./tocador";
import { hit, play } from "./sonido";

const fam = (k: AnyKind): string => { if (isPercKind(k)) return "Percusión"; if (isFret(k)) return "Cuerdas con trastes"; if (k === "keys") return "Teclados y acordeones"; if (isBowed(k as InstId)) return "Arcos y arpa"; const f = INSTS[k as InstId].family; return f === "harp" ? "Arcos y arpa" : f === "keysmall" || f === "buttons" ? "Teclados y acordeones" : f === "bars" ? "Láminas" : f === "valves" || f === "slide" ? "Metales" : "Flautas y maderas"; };
export const FAMILIES = ["Cuerdas con trastes", "Teclados y acordeones", "Arcos y arpa", "Flautas y maderas", "Metales", "Láminas", "Percusión"];
export const ALL: AnyKind[] = [...KINDS, "kit", "handperc", ...(Object.keys(SOLO) as SoloId[]).map((s): AnyKind => `solo:${s}`)];
/** De qué nota a qué nota llega lo que se dibuja. */
export function registerOf(k: AnyKind): string {
  if (k === "kit") return "Bombo, caja, toms y platillos"; if (k === "handperc") return "Congas, bongós, güiro y más"; if (isPercKind(k)) return "Un golpe grave y uno agudo";
  if (k === "keys") return "La0 a Do8"; if (isFret(k)) { const t = tuningFor(k)!; return `${nameOf(Math.min(...t))} a ${nameOf(Math.max(...t) + (isLuth(k) ? LUTHS[k].frets : k === "acoustic" ? 20 : 22))}`; } const I = INSTS[k as InstId]; return `${nameOf(I.lo)} a ${nameOf(I.hi)}`;
}
/** Una muestra corta en la parte cómoda del instrumento. */
export function hear(k: AnyKind) {
  try { if (isPercKind(k)) { rhythmFor(k, "basico").slice(0, 8).forEach((s, i) => setTimeout(() => s.drums!.forEach((m) => hit(m, k)), i * 230)); return; }
    const [lo, hi] = rangeOf(k), root = Math.max(lo, Math.min(hi - 12, Math.round((lo + hi) / 2) - 6)); [0, 4, 7, 12, 7, 4, 0].forEach((x, i) => play([root + x], k, i * 0.24)); } catch { /* sin audio */ }
}
export interface GalleryCtx { prefs: Record<string, unknown>; savePrefs: () => void; lefty?: boolean; /** Usar ese modelo en la pista que se está viendo. */ use?: (k: AnyKind) => void; onClose?: () => void }
const shots = new Map<AnyKind, string>();
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function openGallery(c: GalleryCtx) {
  let stage: Stage3D | null = null, alive = true, busy = false; const queue: [AnyKind, HTMLImageElement][] = [], studio = h("div", { class: "gal-foto", "aria-hidden": "true" }), cards = new Map<AnyKind, HTMLElement>();
  /** Las fotos se toman de una en una y solo de lo que ya se ve. */
  function work() {
    if (busy || !alive || !queue.length) return; busy = true; setTimeout(() => { if (!alive) return; const [k, img] = queue.shift()!;
      try { let src = shots.get(k); if (!src) { if (!stage) { stage = new Stage3D(studio); stage.setHands(false); } stage.setView(isFret(k as "acoustic") ? "full" : "tab"); buildKind(stage, k); stage.settle(); src = stage.photo(360); shots.set(k, src); } img.src = src; img.hidden = false; } catch { img.hidden = true; }
      busy = false; if (queue.length) work(); else { stage?.dispose(); stage = null; } }, 30);
  }
  const io = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { io.unobserve(e.target); const k = (e.target as HTMLElement).dataset.kind as AnyKind; queue.push([k, e.target.querySelector("img")!]); } work(); }, { rootMargin: "160px" });
  const card = (k: AnyKind) => { const n = nameOfAny(k), el = h("li", { class: "gal-card", "data-kind": k }, h("button", { class: "gal-img", "aria-label": `Tocar ${n}`, onclick: () => openPlay(k, c, () => d.close()) }, h("img", { alt: "", hidden: true })), h("div", { class: "gal-txt" }, h("b", null, n), h("small", null, registerOf(k))), h("button", { class: "sbtn", "aria-label": `Oír ${n}`, onclick: () => hear(k) }, "Oír")); cards.set(k, el); io.observe(el); return el; };
  const secs = FAMILIES.map((f) => h("section", { "aria-label": f }, h("h3", null, f), h("ul", { class: "gal" }, ...ALL.filter((k) => fam(k) === f).map(card)))), none = h("p", { class: "lab-note", role: "status" });
  const find = h("input", { type: "search", placeholder: "Trompeta, jarana, cajón…", "aria-label": "Buscar instrumento", oninput: () => { const q = plain(find.value.trim()); let n = 0; for (const [k, el] of cards) { const on = !q || plain(`${nameOfAny(k)} ${fam(k)}`).includes(q); el.hidden = !on; if (on) n++; } for (const s of secs) s.hidden = !s.querySelector("li:not([hidden])"); none.textContent = n ? "" : "No hay un modelo con ese nombre."; } }) as HTMLInputElement;
  const d = dialog("Instrumentos", "lab galeria", h("p", { class: "lab-note" }, `${ALL.length} modelos. Toca la imagen para tocar el instrumento con el dedo.`), h("div", { class: "lab-pick" }, find), none, ...secs, studio);
  d.onClose(() => { alive = false; io.disconnect(); stage?.dispose(); stage = null; c.onClose?.(); });
}

/** Un instrumento para tocarlo libremente. */
export function openPlay(k: AnyKind, c: GalleryCtx, used: () => void = () => {}) {
  const host = h("div", { class: "learn-3d lab-3d" }); let stage: Stage3D; try { stage = new Stage3D(host); } catch { dialog(nameOfAny(k), "lab", h("p", null, "Este dispositivo no puede dibujar en 3D.")); return; }
  const say = h("p", { class: "lab-text", "aria-live": "polite" }, isPercKind(k) ? "Toca una pieza." : isFret(k) || isBowed(k as InstId) ? "Toca una cuerda en el traste que quieras." : k === "keys" ? "Toca una tecla." : "Toca el instrumento."), T = new Tocador(stage, { emit: () => {}, say: (t) => { if (t) say.textContent = t; } }), view = h("div", { class: "menu-tabs", role: "group", "aria-label": "Vista" });
  let v: "tab" | "close" = innerWidth < 700 ? "close" : "tab"; const drawV = () => view.replaceChildren(...([["tab", "Entero"], ["close", "De cerca"]] as const).map(([x, t]) => h("button", { "aria-pressed": v === x, onclick: () => { v = x; stage.setView(v); drawV(); } }, t)));
  stage.setView(v); buildKind(stage, k, { lefty: c.lefty }); T.set(k); if (T.blows) say.textContent = "Aprieta las llaves y sopla."; drawV(); view.hidden = isPercKind(k);
  const d = dialog(nameOfAny(k), "lab", h("p", { class: "lab-note" }, `${fam(k)} · ${registerOf(k)}`), host, say, T.bar, view, h("div", { class: "lab-acts" }, h("button", { class: "sbtn", onclick: () => hear(k) }, "Oír"), h("button", { class: "sbtn", onclick: () => { d.close(); openLesson({ prefs: c.prefs, savePrefs: c.savePrefs, lefty: c.lefty, kind: k }); } }, "Lección"), c.use ? h("button", { class: "sbtn", onclick: () => { d.close(); used(); c.use!(k); } }, "Usar en mi pista") : null));
  d.onClose(() => stage.dispose());
}
