// Botón «Atrás» del teléfono y del navegador: regresa a la pantalla anterior de la app en vez de salir.
// Cada capa (ventanas, 3D, Tocar en vivo, menú junto al dedo) dice qué tan adentro está. Al pulsar Atrás, la capa de
// arriba regresa un paso. En Inicio hay que pulsarlo dos veces para salir.
//
// En el APK no se usa el historial: Android avisa y aquí se decide. En el navegador, el historial lleva la misma
// profundidad, con una regla: solo se agregan pasos cuando hubo un toque desde el último «Atrás». Chrome se salta los
// pasos que una página agrega sola, y por eso «Atrás» llegaba a sacar de la app.
import { Capacitor } from "@capacitor/core";

export interface NavLayer { depth: () => number; back: () => void; /** qué tan encima está (la de más arriba regresa primero) */ z?: number }
const layers: NavLayer[] = [];
let cur = 0, skip = 0, skipT = 0, timer = 0, ready = false, touched = false, leaving = 0, warn: ((m: string) => void) | null = null;
const native = () => Capacitor.isNativePlatform();
const inside = () => layers.reduce((n, l) => n + Math.max(0, l.depth()), 0);
/** Un paso de más en Inicio: el primer «Atrás» avisa; el segundo sale. */
const total = () => inside() + (Date.now() - leaving > 2600 ? 1 : 0);

export function addLayer(l: NavLayer): () => void {
  layers.push(l);
  syncNav();
  return () => { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); syncNav(); };
}
/** Una capa que está abierta o cerrada. */
export const toggleLayer = (open: () => boolean, close: () => void, z = 1) => addLayer({ depth: () => (open() ? 1 : 0), back: close, z });

/** Regresa un paso dentro de la app. false = ya no hay a dónde. */
export function stepBack(): boolean {
  const top = [...layers].reverse().filter((l) => l.depth() > 0).sort((a, b) => (b.z ?? 0) - (a.z ?? 0))[0];
  if (top) { try { top.back(); } catch { /* la pantalla ya no existe */ } return true; }
  if (Date.now() - leaving <= 2600) return false;
  leaving = Date.now(); warn?.("Toca Atrás otra vez para salir."); return true;
}

/** Ajusta el historial a la profundidad actual (se agrupa: varias llamadas seguidas cuentan como una). */
export function syncNav() {
  if (!ready || native()) return;
  clearTimeout(timer);
  timer = window.setTimeout(apply, 0);
}
function apply() {
  if (skip) return; // se termina de aplicar cuando llegue el popstate pendiente
  const want = total();
  if (want > cur) { if (!touched) return; for (let d = cur + 1; d <= want; d++) history.pushState({ mfNav: d }, ""); cur = want; }
  else if (want < cur) {
    skip++; const diff = want - cur; cur = want; history.go(diff);
    // Si el navegador no avisa que regresó, no se queda esperando para siempre.
    clearTimeout(skipT); skipT = window.setTimeout(() => { if (skip) { skip = 0; syncNav(); } }, 900);
  }
}

export function initNav(say?: (m: string) => void) {
  if (ready) return;
  ready = true; warn = say ?? null;
  if (native()) { void import("@capacitor/app").then(({ App }) => App.addListener("backButton", () => { if (!stepBack()) { leaving = 0; void App.minimizeApp(); } })); return; }
  try { history.replaceState({ ...(history.state ?? {}), mfNav: 0 }, ""); } catch { /* sin historial */ }
  const hand = () => { if (!touched) { touched = true; clearTimeout(timer); apply(); } }; for (const k of ["pointerup", "keydown"]) addEventListener(k, hand, true);
  addEventListener("popstate", (e) => {
    const d = typeof e.state?.mfNav === "number" ? e.state.mfNav : 0;
    if (skip) { skip--; clearTimeout(skipT); cur = d; syncNav(); return; }
    let steps = cur - d;
    cur = d; if (steps > 0) touched = false;
    while (steps-- > 0) if (!stepBack()) break;
    syncNav();
  });
  syncNav();
}
