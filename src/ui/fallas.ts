// Aviso de fallas (función 128): cuando algo truena, se anota aquí mismo qué fue y dónde. Nada sale del aparato si no lo
// mandas tú, y antes de mandarlo ves el texto completo. No lleva tu música, tu letra ni tu nombre.
import { APP_VERSION } from "../config";
import type { Sheets } from "./sheets";
import { h } from "./dom";
export interface Falla { t: number; v: string; msg: string; where: string; stack: string; n: number }
const KEY = "mf:fallas", MAX = 12;
/** Ruido que no es una falla: avisos del navegador, cosas canceladas a propósito y cortes de red. */
export const ruido = (m: string) => /ResizeObserver loop|AbortError|The play\(\) request was interrupted|Failed to fetch|NetworkError|Load failed|Script error\.?$|NotAllowedError/i.test(m);
/** Quita lo que podría decir algo de ti: textos entre comillas, direcciones, correos e identificadores. */
export function limpia(s: string): string {
  return s.replace(/(?:https?|blob|file|capacitor):\/\/[^\s)]*\/([\w.-]+\.(?:js|mjs|ts|css|html))(\?[^\s:)]*)?/g, "$1").replace(/\b(?:https?|blob|data|file|content):[^\s)]+/g, "(dirección)").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(correo)")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, "(id)").replace(/«[^»]*»/g, "«…»").replace(/"[^"\n]{3,}"/g, "\"…\"").replace(/“[^”]*”/g, "“…”").replace(/'[^'\n]{24,}'/g, "'…'").slice(0, 900);
}
export function lee(): Falla[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? (l as Falla[]).filter((x) => x && typeof x.msg === "string" && typeof x.t === "number").slice(0, MAX) : []; } catch { return []; } }
/** Junta la misma falla repetida en una sola con su cuenta. */
export function suma(l: Falla[], f: Omit<Falla, "n">): Falla[] { const i = l.findIndex((x) => x.msg === f.msg && x.v === f.v && x.stack === f.stack), n = i < 0 ? 1 : l[i].n + 1; return [{ ...f, n }, ...l.filter((_, k) => k !== i)].slice(0, MAX); }
const guarda = (l: Falla[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* sin espacio */ } };
/** Texto exacto que se manda. */
export const texto = (l: Falla[]): string => [`MusicFees ${APP_VERSION}`, limpia(typeof navigator === "undefined" ? "" : navigator.userAgent), ...l.map((f) => `\n${new Date(f.t).toISOString().slice(0, 16)} · ${f.v}${f.n > 1 ? ` · ${f.n} veces` : ""}${f.where ? ` · en ${f.where}` : ""}\n${f.msg}\n${f.stack}`)].join("\n").slice(0, 5000);
let said = 0;
export function vigila(say: (m: string) => void) {
  const note = (e: unknown, m = "") => {
    const x = e as { message?: string; name?: string; stack?: string } | null, raw = `${x?.name && x.name !== "Error" ? `${x.name}: ` : ""}${x?.message ?? (m || String(e))}`; if (ruido(raw)) return;
    const where = document.querySelector("dialog[open] h2, .sheet h2")?.textContent ?? (document.querySelector(".learn") ? "Aprender" : "");
    guarda(suma(lee(), { t: Date.now(), v: APP_VERSION, msg: limpia(raw), where: limpia(where).slice(0, 60), stack: limpia((x?.stack ?? "").split("\n").slice(1, 6).map((s) => s.trim()).join("\n")) }));
    if (Date.now() - said > 12 * 3600_000) { said = Date.now(); setTimeout(() => say("Algo falló, pero tu canción sigue guardada. Si quieres avisar: Ayuda → Avisar de una falla."), 300); }
  };
  addEventListener("error", (e) => { if (e.error || e.message) note(e.error, e.message); }); addEventListener("unhandledrejection", (e) => note(e.reason));
}
export function fallasSheet(s: Sheets) {
  const { cloud } = s.c, l = lee(), can = !!cloud.session, note = h("textarea", { id: "fa-nota", rows: 3, maxlength: 900, placeholder: "Por ejemplo: toqué Reproducir después de borrar una pista" }) as HTMLTextAreaElement, st = h("p", { class: "note", role: "status" });
  const all = () => texto(l), pre = h("pre", { class: "fa-texto", tabindex: "0", "aria-label": "Lo que se envía" }, all());
  const send = h("button", { class: "primary", disabled: !can, onclick: async () => { send.disabled = true; st.textContent = "Enviando…"; try { await cloud.sendReport({ what: `Falla: ${l[0]?.msg ?? "sin detalle"}`.slice(0, 280), note: note.value.trim(), data: { fallas: all() }, image: "", version: APP_VERSION }); guarda([]); st.textContent = "Enviado. Gracias: con esto se puede encontrar y corregir."; } catch (e) { st.textContent = (e as Error).message; send.disabled = false; } } }, "Enviar") as HTMLButtonElement;
  const copy = h("button", { class: "ghost", onclick: async () => { const t = `${note.value.trim()}\n\n${all()}`.trim(); try { await navigator.clipboard.writeText(t); st.textContent = "Copiado: pégalo en un mensaje."; } catch { st.textContent = "No pude copiarlo: selecciona el texto de arriba."; } } }, "Copiar");
  const share = "share" in navigator ? h("button", { class: "ghost", onclick: () => void navigator.share({ title: "Falla en MusicFees", text: `${note.value.trim()}\n\n${all()}`.trim() }).catch(() => { /* se cerró */ }) }, "Mandar por…") : null;
  s.panel("Avisar de una falla", "full", h("p", null, l.length ? `${l.length === 1 ? "Hay una falla anotada" : `Hay ${l.length} fallas anotadas`} en este aparato. Se manda solo si tú quieres.` : "No hay fallas anotadas. Si algo no hizo lo que esperabas, cuéntalo aquí."),
    h("label", { for: "fa-nota" }, "¿Qué estabas haciendo?"), note, h("details", { open: l.length > 0 && l.length < 3 }, h("summary", null, "Ver exactamente lo que se envía"), pre), h("p", { class: "note" }, "No lleva tu música, tu letra, tu nombre ni tu correo: solo el mensaje de la falla, en qué ventana fue, la versión y el modelo del navegador."),
    can ? null : h("p", { class: "note" }, "Para enviarlo desde aquí, entra con tu cuenta. Sin cuenta, cópialo o mándalo por otra app."), h("div", { class: "inline" }, send, copy, share, l.length ? h("button", { class: "ghost", onclick: () => { guarda([]); fallasSheet(s); } }, "Borrar") : null), st);
}
