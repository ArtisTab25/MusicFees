// Cámara libre: lo que el usuario gira, acerca o mueve se suma a la cámara automática, así el visor sigue
// acompañando a la mano sin perder el ángulo elegido.
import * as THREE from "three";

export interface Orbit { /** giro y altura, en radianes */ yaw: number; pitch: number; /** distancia contra la automática */ zoom: number; /** desplazamiento en el plano de la pantalla */ px: number; py: number }
export const HOME: Readonly<Orbit> = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 };
export const isHome = (o: Orbit) => Math.abs(o.yaw) + Math.abs(o.pitch) + Math.abs(o.zoom - 1) + Math.abs(o.px) + Math.abs(o.py) < 0.01;
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), PAN = 14;
export function clampOrbit(o: Orbit): Orbit {
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return { yaw: Math.atan2(Math.sin(n(o.yaw, 0)), Math.cos(n(o.yaw, 0))), pitch: cl(n(o.pitch, 0), -1.5, 1.5), zoom: cl(n(o.zoom, 1), 0.15, 3.5), px: cl(n(o.px, 0), -PAN, PAN), py: cl(n(o.py, 0), -PAN, PAN) };
}
/** Acerca `o` a `to`; el giro va por el lado corto. */
export function easeOrbit(o: Orbit, to: Orbit, a: number): Orbit {
  const d = to.yaw - o.yaw, dy = Math.atan2(Math.sin(d), Math.cos(d));
  return { yaw: o.yaw + dy * a, pitch: o.pitch + (to.pitch - o.pitch) * a, zoom: o.zoom + (to.zoom - o.zoom) * a, px: o.px + (to.px - o.px) * a, py: o.py + (to.py - o.py) * a };
}
const off = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), at = new THREE.Vector3();
/** Pone la cámara: la automática (`base` mirando a `look`, con `up` arriba) girada, acercada y movida. */
export function applyOrbit(cam: THREE.Camera, base: THREE.Vector3, look: THREE.Vector3, up: THREE.Vector3, o: Orbit) {
  off.copy(base).sub(look); r.crossVectors(up, off).normalize(); u.crossVectors(off, r).normalize();
  q.setFromAxisAngle(u, o.yaw); q2.setFromAxisAngle(r, o.pitch); q.multiply(q2);
  off.multiplyScalar(o.zoom).applyQuaternion(q); r.applyQuaternion(q); u.applyQuaternion(q);
  at.copy(look).addScaledVector(r, o.px).addScaledVector(u, o.py);
  cam.position.copy(at).add(off); cam.up.copy(u); cam.lookAt(at);
}

export interface OrbitHost { get: () => Orbit; set: (o: Orbit, now?: boolean) => void; /** unidades del dibujo por píxel, a la distancia actual */ perPixel: () => number; /** toque corto sin arrastrar: true si cayó en algo que se toca (entonces no cuenta como doble toque) */ tap?: (x: number, y: number) => boolean; /** algo de la escena que se arrastra por su cuenta (la tira): recibe el dedo en vez de la cámara */ grab?: (x: number, y: number) => ((k: "move" | "up" | "tap", x: number, y: number) => void) | null; /** mantener presionado sin mover (o clic derecho): true si abrió algo */ hold?: (x: number, y: number) => boolean }
/** Gestos: un dedo gira, dos acercan y mueven, doble toque regresa. Ratón: arrastrar, Mayús o botón derecho mueve, rueda acerca. */
export function attachOrbit(el: HTMLElement, s: OrbitHost) {
  const pts = new Map<number, { x: number; y: number }>(); let holdT = 0, moved = 0, multi = false, lastTap = 0, tx = 0, ty = 0, held: { id: number; f: (k: "move" | "up" | "tap", x: number, y: number) => void; m: number; x: number; y: number } | null = null;
  const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const pan = (o: Orbit, dx: number, dy: number): Orbit => { const k = s.perPixel(); return { ...o, px: o.px - dx * k, py: o.py + dy * k }; };
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("pointerdown", (e) => { if (held || pts.size >= 2) return; el.focus({ preventScroll: true }); const own = pts.size ? null : s.grab?.(e.clientX, e.clientY); if (own) { held = { id: e.pointerId, f: own, m: 0, x: e.clientX, y: e.clientY }; try { el.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } return; } try { el.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); clearTimeout(holdT);
    if (pts.size === 1) { moved = 0; multi = false; if (e.pointerType !== "mouse") { const x = e.clientX, y = e.clientY, id = e.pointerId; holdT = window.setTimeout(() => { if (pts.size === 1 && moved < 6 && s.hold?.(x, y)) { pts.delete(id); lastTap = 0; } }, 430); } } else multi = true; });
  el.addEventListener("pointermove", (e) => {
    if (held?.id === e.pointerId) { held.m = Math.max(held.m, Math.hypot(e.clientX - held.x, e.clientY - held.y)); if (held.m >= 6) held.f("move", e.clientX, e.clientY); return; }
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pts.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; if (moved < 6) return;
      const o = s.get(); s.set(e.shiftKey || (e.buttons & 6) ? pan(o, dx, dy) : { ...o, yaw: o.yaw - dx * 0.008, pitch: o.pitch - dy * 0.008 }, true);
    } else { const a = mid(); p.x = e.clientX; p.y = e.clientY; const b = mid(), o = s.get(); s.set(pan({ ...o, zoom: (o.zoom * a.d) / b.d }, b.x - a.x, b.y - a.y), true); }
  });
  const up = (e: PointerEvent) => {
    if (held?.id === e.pointerId) { const q = held; held = null; q.f(q.m < 6 && e.type !== "pointercancel" ? "tap" : "up", e.clientX, e.clientY); return; }
    clearTimeout(holdT); if (!pts.delete(e.pointerId) || pts.size || e.type === "pointercancel") return;
    if (moved >= 6 || multi) { lastTap = 0; return; }
    if (e.button === 2 && s.hold?.(e.clientX, e.clientY)) { lastTap = 0; return; }
    if (s.tap?.(e.clientX, e.clientY)) { lastTap = 0; return; }
    if (e.timeStamp - lastTap < 350 && Math.hypot(e.clientX - tx, e.clientY - ty) < 30) { lastTap = 0; s.set({ ...HOME }); } else { lastTap = e.timeStamp; tx = e.clientX; ty = e.clientY; }
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("wheel", (e) => { e.preventDefault(); const o = s.get(); s.set({ ...o, zoom: o.zoom * Math.exp(cl(e.deltaY, -120, 120) * 0.002) }); }, { passive: false });
  el.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const o = s.get(), a = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    let n: Orbit | null = null;
    if (a) n = e.shiftKey ? pan(o, a[0] * 30, -a[1] * 30) : { ...o, yaw: o.yaw + a[0] * 0.15, pitch: o.pitch + a[1] * 0.15 };
    else if (e.key === "+" || e.key === "=") n = { ...o, zoom: o.zoom * 0.85 }; else if (e.key === "-") n = { ...o, zoom: o.zoom / 0.85 }; else if (e.key === "0" || e.key === "Home") n = { ...HOME };
    if (n) { e.preventDefault(); e.stopPropagation(); s.set(n); }
  });
}
