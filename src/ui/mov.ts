// Movimiento de la interfaz: lo que ya trae el navegador (Web Animations), sin librerías. Reglas: el movimiento explica qué
// cambió, dura 320 ms o menos, sigue al dedo y se apaga con «Menos movimiento». Si el equipo no da 30 cuadros, se simplifica.
export const T = { toque: 120, hoja: 200, pantalla: 320 }, EASE = "cubic-bezier(.2, .8, .2, 1)", SPRING = "cubic-bezier(.3, 1.45, .5, 1)";
let slow = 0, lite = false;
/** ¿Hay que quedarse quieto? (preferencia de la app, del sistema, o equipo lento) */
export const still = () => lite || document.body.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Mide los cuadros mientras algo se mueve: tres animaciones seguidas por debajo de 30 cuadros apagan las grandes. */
function watch(ms: number) {
  if (ms < 150) return; let n = 0; const t0 = performance.now();
  const f = (t: number) => { n++; if (t - t0 < ms) requestAnimationFrame(f); else { slow = (n * 1000) / (t - t0) < 30 ? slow + 1 : 0; if (slow >= 3) lite = true; } }; requestAnimationFrame(f);
}
export function anim(el: Element | null | undefined, frames: Keyframe[] | PropertyIndexedKeyframes, ms = T.hoja, easing = EASE, fill: FillMode = "none"): Promise<void> {
  if (!el || still() || typeof el.animate !== "function" || document.hidden) return Promise.resolve();
  watch(ms); return el.animate(frames, { duration: ms, easing, fill }).finished.then(() => {}, () => {});
}
/** Pulso corto: algo quedó escrito, elegido o logrado. */
export const pop = (el: Element | null | undefined, k = 1.12) => anim(el, [{ transform: "scale(1)" }, { transform: `scale(${k})`, offset: 0.35 }, { transform: "scale(1)" }], 240, SPRING);

/** Cambia el orden de una lista (o quita y agrega) y cada pieza viaja de donde estaba a donde queda. */
export function flip(box: HTMLElement, change: () => void, key = (el: HTMLElement) => el.dataset.k ?? "") {
  const kids = () => [...box.children] as HTMLElement[], was = new Map(kids().map((e) => [key(e), e.getBoundingClientRect()] as const)); change(); if (still()) return;
  for (const e of kids()) { const a = was.get(key(e)), b = e.getBoundingClientRect(); if (!a || !key(e)) { if (key(e)) void anim(e, { opacity: [0, 1], transform: ["scale(.96)", "none"] }); continue; } const dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) + Math.abs(dy) > 1) void anim(e, [{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], 240); }
}

/** La pieza que se arrastra sigue el dedo y las demás le abren lugar. `axis`: hacia dónde corre la lista.
 *  Con el dedo hay que mantenerla un momento (si no, la lista se desplaza); con ratón, basta moverla. */
export function dragList(box: HTMLElement, o: { axis: "x" | "y"; item: string; handle?: string; onDrop: (from: number, to: number) => void; onPick?: (el: HTMLElement) => void }) {
  box.addEventListener("pointerdown", (e) => {
    const t = e.target as HTMLElement, it = t.closest<HTMLElement>(o.item); if (!it || !box.contains(it) || e.button || (o.handle && !t.closest(o.handle)) || (!o.handle && t.closest("input,select"))) return;
    const X = o.axis === "x", pos = (ev: PointerEvent) => (X ? ev.clientX : ev.clientY), items = [...box.querySelectorAll<HTMLElement>(o.item)], from = items.indexOf(it), start = pos(e), touch = e.pointerType !== "mouse"; let on = false, to = from, timer = 0, scroll0 = 0, last = start, raf = 0;
    let R: { a: number; size: number }[] = []; const scroller = (X ? box : box.closest<HTMLElement>(".body")) ?? box;
    const begin = () => { on = true; R = items.map((x) => { const r = x.getBoundingClientRect(); return X ? { a: r.left, size: r.width } : { a: r.top, size: r.height }; }); scroll0 = X ? scroller.scrollLeft : scroller.scrollTop; it.classList.add("dragging"); box.classList.add("reorder"); try { it.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ } navigator.vibrate?.(12); o.onPick?.(it); tick(); };
    const shift = () => (X ? scroller.scrollLeft : scroller.scrollTop) - scroll0;
    const draw = () => {
      const d = last - start + shift(), c = R[from].a + d + R[from].size / 2; to = from; for (let i = 0; i < R.length; i++) { const m = R[i].a + R[i].size / 2; if (i > from && c > m) to = i; if (i < from && c < m) { to = i; break; } }
      const gap = R.length > 1 ? Math.max(0, (R[Math.min(from + 1, R.length - 1)].a - R[from === R.length - 1 ? from - 1 : from].a) - R[from === R.length - 1 ? from - 1 : from].size) : 0, w = R[from].size + gap;
      items.forEach((x, i) => { const m = i === from ? d : i > from && i <= to ? -w : i < from && i >= to ? w : 0; x.style.transform = m ? (X ? `translateX(${m}px)` : `translateY(${m}px)`) : ""; });
    };
    /** Cerca de la orilla la lista avanza sola. */
    const tick = () => { if (!on) return; const r = scroller.getBoundingClientRect(), a = X ? r.left : r.top, b = X ? r.right : r.bottom, v = last < a + 36 ? -8 : last > b - 36 ? 8 : 0; if (v) { if (X) scroller.scrollLeft += v; else scroller.scrollTop += v; draw(); } raf = requestAnimationFrame(tick); };
    const move = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; last = pos(ev); if (!on) { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 7) { if (touch && !o.handle) end(); else begin(); } if (!on) return; } ev.preventDefault(); draw(); };
    const block = (ev: TouchEvent) => { if (on) ev.preventDefault(); };
    const end = () => { clearTimeout(timer); cancelAnimationFrame(raf); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); box.removeEventListener("touchmove", block); };
    const clean = () => { for (const x of items) x.style.transform = ""; it.classList.remove("dragging"); box.classList.remove("reorder"); };
    const up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; const was = on; end(); on = false; if (!was) return; const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; it.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => it.removeEventListener("click", eat, true), 50); clean(); if (to !== from) o.onDrop(from, to); };
    const cancel = () => { const was = on; end(); on = false; if (was) clean(); };
    if (touch && !o.handle) timer = window.setTimeout(begin, 260);
    box.addEventListener("touchmove", block, { passive: false }); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
  });
}

/** Ventana de abajo que se arrastra por su encabezado entre alturas y se cierra deslizando. `heights` = fracciones de lo que
 *  puede medir (de menor a mayor); `set` la deja en una; con un jalón hacia abajo desde la menor, se cierra. */
export function dragSheet(grip: HTMLElement, o: { size: () => number; max: () => number; heights: number[]; set: (px: number, live: boolean) => void; close: () => void }) {
  grip.addEventListener("pointerdown", (e) => {
    const hit = (e.target as HTMLElement).closest("button,input,select,a"); if (e.button || (hit && !hit.classList.contains("grip"))) return; const y0 = e.clientY, h0 = o.size(), max = o.max(); let y = y0, t = e.timeStamp, v = 0, on = false;
    const move = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; const dt = Math.max(1, ev.timeStamp - t); v = 0.7 * ((ev.clientY - y) / dt) + 0.3 * v; y = ev.clientY; t = ev.timeStamp; if (!on && Math.abs(y - y0) < 6) return; if (!on) { on = true; try { grip.setPointerCapture(e.pointerId); } catch { /* ya no está */ } } ev.preventDefault(); const h = h0 - (y - y0); o.set(h > max ? max + (h - max) * 0.15 : Math.max(40, h), true); };
    /** El toque que termina un arrastre no cuenta como clic. */
    const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return; removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); if (!on) return; addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true), 60);
      if (ev.timeStamp - t > 90) v = 0; const go = settle(h0 - (y - y0), v, o.heights.map((k) => k * max)); if (go === null) o.close(); else o.set(go, false);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  });
}
/** A qué altura se queda (px) según dónde se soltó y con qué impulso (px/ms, hacia abajo positivo). null = cerrar. */
export function settle(h: number, v: number, stops: number[]): number | null {
  const goal = h - v * 160, lo = stops[0]; if (goal < lo * 0.62) return null; return stops.reduce((a, b) => (Math.abs(b - goal) < Math.abs(a - goal) ? b : a));
}

/** La portada crece hasta volverse la partitura: vuela una copia mientras la canción abre. */
export function morph(from: Element, to: () => Element | null): () => void {
  if (still()) return () => {}; const a = from.getBoundingClientRect(), c = from.cloneNode(true) as HTMLElement; c.setAttribute("aria-hidden", "true"); c.classList.add("volando"); Object.assign(c.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` }); document.body.append(c); const kill = setTimeout(() => c.remove(), 6000);
  return () => { clearTimeout(kill); const b = to()?.getBoundingClientRect(); if (!b) { c.remove(); return; } void anim(c, [{ transform: "none", opacity: 1 }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width},${b.height / a.height})`, opacity: 0 }], T.pantalla, EASE, "forwards").then(() => c.remove()); };
}

/** Celebración corta: papelitos desde un elemento. Solo al lograr algo. */
export function festeja(from: Element) {
  if (still()) return; const r = from.getBoundingClientRect(), box = document.createElement("div"); box.className = "fiesta"; box.setAttribute("aria-hidden", "true"); (from.closest("dialog") ?? document.body).append(box); const col = ["#D9A441", "#F1E9DF", "#7fc06f", "#e07a5f"];
  for (let i = 0; i < 18; i++) { const p = document.createElement("i"), a = -Math.PI / 2 + (i / 17 - 0.5) * 2.4, d = 60 + (i % 5) * 22; p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${col[i % 4]}`; box.append(p); p.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${i * 40}deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${Math.cos(a) * d * 1.15}px,${Math.sin(a) * d + 90}px) rotate(${i * 80}deg)`, opacity: 0 }], { duration: 900, easing: "cubic-bezier(.15,.7,.4,1)", fill: "forwards" }); }
  setTimeout(() => box.remove(), 950);
}
