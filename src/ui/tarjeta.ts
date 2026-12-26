// La tarjeta que sale junto al dedo y el gesto que la abre. La usan la partitura, la biblioteca, En vivo y el 3D: mismo
// lugar, mismo tamaño y misma manera de cerrarse en toda la app.
import { h, icon } from "./dom";
import { anim, still } from "./mov";
import { toggleLayer, syncNav } from "./nav";
export const ESPERA = 430;
export interface Rapida { icon: string; label: string; fn: () => void; off?: boolean }
export interface Cosa { label: string; sub?: string; fn: () => void; /** si viene, es un interruptor */ on?: boolean }
export interface Tarjeta { card: HTMLElement; close: () => void; place: () => void }
let now: (Tarjeta & { el: HTMLElement }) | null = null;
toggleLayer(() => !!now, () => now?.close(), 9);
export const hayTarjeta = () => !!now;

/** Abre la tarjeta en (x, y). `draw` la llena; después de cambiar su contenido se llama `place`. */
export function tarjeta(name: string, x: number, y: number, draw: (t: Tarjeta) => void, onClose?: () => void): Tarjeta {
  now?.close(); const from = document.activeElement as HTMLElement | null, card = h("div", { class: "aqui-card" });
  const el = h("div", { class: "aqui", role: "dialog", "aria-modal": "true", "aria-label": name, onpointerdown: (e: Event) => { if (e.target === el) { e.preventDefault(); e.stopPropagation(); t.close(); } } }, h("span", { class: "aqui-dot", style: `left:${x}px;top:${y}px`, "aria-hidden": "true" }), card);
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); t.close(); from?.focus?.({ preventScroll: true }); } else if (!["Tab", "Enter", " "].includes(e.key)) e.stopPropagation(); };
  const t = {
    el, card,
    close() { if (now !== t) return; now = null; removeEventListener("keydown", key, true); if (still()) el.remove(); else { el.classList.add("se-va"); void anim(card, { opacity: [1, 0], transform: ["none", "scale(.96)"] }, 110).then(() => el.remove()); setTimeout(() => el.remove(), 240); } syncNav(); onClose?.(); },
    /** Cerca del dedo, sin taparlo y sin salirse de la pantalla. */
    place() {
      const W = card.offsetWidth, H = card.offsetHeight, m = 8, up = y - 34 - H, down = y + 30, top = down + H < innerHeight - m ? down : up > m ? up : y > innerHeight / 2 ? m : innerHeight - H - m;
      card.style.left = `${Math.max(m, Math.min(innerWidth - W - m, x - W / 2))}px`; card.style.top = `${Math.max(m, top)}px`; card.style.transformOrigin = `${x - parseFloat(card.style.left)}px ${top < y ? "100%" : "0"}`;
    },
  };
  now = t; document.body.append(el); draw(t); t.place(); addEventListener("keydown", key, true);
  void anim(card, { opacity: [0, 1], transform: ["scale(.92)", "none"] }, 140); card.querySelector<HTMLElement>(".aqui-q:not(:disabled), .aqui-i")?.focus({ preventScroll: true }); syncNav(); return t;
}
export const cabeza = (title: string, sub: string, close: () => void) => h("div", { class: "aqui-head" }, h("b", null, title), h("small", null, sub), h("button", { class: "ibtn", "aria-label": "Cerrar", onclick: close }, icon("close", 18)));
export const boton = (q: Rapida) => h("button", { class: "aqui-q", disabled: !!q.off, onclick: q.fn }, icon(q.icon, 22), h("span", null, q.label));
export const cosa = (c: Cosa) => h("button", { class: `aqui-i${c.on === undefined ? "" : " aqui-sw"}`, ...(c.on === undefined ? {} : { role: "switch", "aria-checked": String(c.on) }), onclick: c.fn }, h("b", null, c.label), c.on !== undefined ? h("small", null, c.on ? "Encendido" : "Apagado") : c.sub ? h("small", null, c.sub) : null);

/** Tarjeta sencilla: botones arriba y una lista. Elegir algo la cierra; un interruptor la deja abierta y se vuelve a pintar. */
export function menuAqui(x: number, y: number, get: () => { title: string; sub?: string; quick: Rapida[]; items: Cosa[] }) {
  const paint = (t: Tarjeta) => {
    const m = get(), end = (c: { fn: () => void; on?: boolean }) => () => { if (c.on === undefined) { t.close(); c.fn(); } else { c.fn(); if (t.card.isConnected) paint(t); } };
    t.card.replaceChildren(cabeza(m.title, m.sub ?? "", t.close), h("div", { class: "aqui-row", role: "group", "aria-label": "Acciones rápidas" }, m.quick.map((q) => boton({ ...q, fn: end(q) }))), ...(m.items.length ? [h("div", { class: "aqui-list sola" }, m.items.map((c) => cosa({ ...c, fn: end(c) })))] : [])); t.place();
  };
  return tarjeta(get().title, x, y, paint);
}

/** Mantener presionado (o clic derecho) dentro de `el`. `find` dice qué abrir según lo que hay bajo el dedo, o null. */
export function mantener(el: HTMLElement, find: (t: HTMLElement) => ((x: number, y: number) => void) | null) {
  let d: { id: number; x: number; y: number; t: number } | null = null; const off = () => { if (d) clearTimeout(d.t); d = null; };
  /** El toque que abrió la tarjeta no debe contar además como un toque normal. */
  const traga = () => { const no = (e: Event) => { e.preventDefault(); e.stopPropagation(); quita(); }, quita = () => { el.removeEventListener("click", no, true); }; el.addEventListener("click", no, true); addEventListener("pointerup", () => setTimeout(quita, 80), { once: true, capture: true }); };
  el.addEventListener("pointerdown", (e) => { off(); if (e.pointerType === "mouse" || !e.isPrimary || (e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true]")) return; const go = find(e.target as HTMLElement); if (!go) return; const x = e.clientX, y = e.clientY; d = { id: e.pointerId, x, y, t: window.setTimeout(() => { d = null; navigator.vibrate?.(15); traga(); go(x, y); }, ESPERA) }; });
  el.addEventListener("pointermove", (e) => { if (d && (e.pointerId !== d.id || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12)) off(); });
  for (const k of ["pointerup", "pointercancel"]) el.addEventListener(k, off); el.addEventListener("scroll", off, true);
  el.addEventListener("contextmenu", (e) => { if ((e.target as HTMLElement).closest("input,textarea,[contenteditable=true]")) return; const go = find(e.target as HTMLElement); if (!go) return; e.preventDefault(); if ((e as PointerEvent).pointerType !== "touch" && !now) go(e.clientX, e.clientY); });
}
