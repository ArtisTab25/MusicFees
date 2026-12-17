// Botón «Atrás» del teléfono y del navegador: regresa a la pantalla anterior de la app en vez de salir.
// Cada capa (ventanas, Escenario) dice qué tan adentro está; el historial del navegador lleva la misma
// profundidad. Al pulsar Atrás, la capa de arriba regresa un paso. En la pantalla de inicio, Atrás sale
// (en Android, la app se minimiza como cualquier otra).
import { Capacitor } from "@capacitor/core";

export interface NavLayer { depth: () => number; back: () => void }
const layers: NavLayer[] = [];
let cur = 0, skip = 0, timer = 0, ready = false;

const total = () => layers.reduce((n, l) => n + Math.max(0, l.depth()), 0);

export function addLayer(l: NavLayer): () => void {
  layers.push(l);
  syncNav();
  return () => { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); syncNav(); };
}

/** Ajusta el historial a la profundidad actual (se agrupa: varias llamadas seguidas cuentan como una). */
export function syncNav() {
  if (!ready) return;
  clearTimeout(timer);
  timer = window.setTimeout(apply, 0);
}
function apply() {
  if (skip) return; // se termina de aplicar cuando llegue el popstate pendiente
  const want = total();
  if (want > cur) { for (let d = cur + 1; d <= want; d++) history.pushState({ mfNav: d }, ""); cur = want; }
  else if (want < cur) { skip++; const diff = want - cur; cur = want; history.go(diff); }
}

export function initNav() {
  if (ready) return;
  ready = true;
  try { history.replaceState({ ...(history.state ?? {}), mfNav: 0 }, ""); } catch { /* sin historial */ }
  addEventListener("popstate", (e) => {
    const d = typeof e.state?.mfNav === "number" ? e.state.mfNav : 0;
    if (skip) { skip--; cur = d; syncNav(); return; }
    let steps = cur - d;
    cur = d;
    // Atrás: la capa de más arriba que tenga dónde regresar da un paso por cada entrada.
    while (steps-- > 0) {
      const top = [...layers].reverse().find((l) => l.depth() > 0);
      if (!top) break;
      try { top.back(); } catch { /* la pantalla ya no existe */ }
    }
    syncNav();
  });
  if (Capacitor.isNativePlatform()) {
    void import("@capacitor/app").then(({ App }) => App.addListener("backButton", () => {
      if (total() > 0) history.back(); else void App.minimizeApp();
    }));
  }
  syncNav();
}
