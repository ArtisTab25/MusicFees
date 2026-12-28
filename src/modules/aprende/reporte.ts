// «Esto está mal»: guarda qué se veía mal (nota, dedos, ángulo y una foto del dibujo) en este equipo y, si la persona
// quiere y tiene cuenta, lo manda a la nube. Antes de enviar se enseña todo lo que va.
import { ayuda } from "../../ui/ayuda";
import "./aprende.css";
import { APP_VERSION } from "../../config";
import { h } from "../../ui/dom";
import { addLayer } from "../../ui/nav";

export interface Report { id: string; at: number; what: string; note: string; data: Record<string, unknown>; image: string; version: string; sent?: boolean }
export interface CloudReport { id: string; created_at: string; what: string; note: string; image: string | null; version: string; done: boolean; data: Record<string, unknown> }
export interface ReportCloud { can: () => boolean; admin: () => boolean; send: (r: Report) => Promise<void>; list: () => Promise<CloudReport[]>; done: (id: string, on: boolean) => Promise<void> }
const KEY = "mf:reports", MAX = 30;

export function loadReports(): Report[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? l.filter((r) => r && typeof r.id === "string" && typeof r.what === "string") : []; } catch { return []; } }
/** Guarda; si ya no hay espacio, suelta primero las fotos más viejas. */
export function saveReports(list: Report[]): boolean {
  const l = list.slice(0, MAX); for (let i = l.length; i >= 0; i--) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { if (i > 0) l[i - 1] = { ...l[i - 1], image: "" }; } } return false;
}
const when = (t: number | string) => new Date(t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
const photo = (src: string | null) => (src && /^data:image\/jpeg;base64,/.test(src) ? h("img", { class: "rep-img", src, alt: "Foto del dibujo" }) : null);

/** Ventana encima de todo; «Atrás» y Escape la cierran. */
export function dialog(title: string, cls: string, ...body: (Node | null)[]): { el: HTMLDialogElement; close: () => void; onClose: (f: () => void) => void } {
  const ends: (() => void)[] = []; let off: (() => void) | null = null, open = true; const back = document.activeElement as HTMLElement | null;
  const close = () => { if (!open) return; open = false; el.close(); el.remove(); off?.(); ends.forEach((f) => f()); back?.focus?.(); };
  const ay = ayuda(title), el = h("dialog", { class: `mf-dlg ${cls}`, "aria-label": title }, h("div", { class: "dlg-head" }, h("h2", null, title), ay?.btn ?? null, h("button", { class: "ghost", onclick: close }, "Cerrar")), ay?.box ?? null, ...body);
  el.addEventListener("cancel", (e) => { e.preventDefault(); close(); }); el.addEventListener("keydown", (e) => e.stopPropagation());
  document.body.append(el); el.showModal(); off = addLayer({ depth: () => (open ? 1 : 0), back: close, z: 8 });
  return { el, close, onClose: (f) => ends.push(f) };
}

/** Abre la hoja para reportar lo que se ve. */
export function openReport(o: { what: string; detail: string; data: Record<string, unknown>; image: string; cloud?: ReportCloud; onSaved?: () => void }) {
  const can = !!o.cloud?.can(), id = "rep-note", note = h("textarea", { id, rows: 3, maxlength: 1000, placeholder: "Por ejemplo: el meñique debería ir más arqueado" }) as HTMLTextAreaElement;
  const send = h("input", { type: "checkbox", checked: can, disabled: !can }) as HTMLInputElement, msg = h("p", { class: "dlg-msg", role: "status" });
  const go = h("button", { class: "primary", onclick: async () => {
    go.disabled = true; const r: Report = { id: crypto.randomUUID(), at: Date.now(), what: o.what.slice(0, 300), note: note.value.trim(), data: o.data, image: o.image, version: APP_VERSION }; let l = [r, ...loadReports()];
    const kept = saveReports(l); if (!send.checked) { if (!kept) { msg.textContent = "No hay espacio en este equipo para guardarlo."; go.disabled = false; return; } o.onSaved?.(); d.close(); return; }
    msg.textContent = "Enviando…"; try { await o.cloud!.send(r); l = loadReports().map((x) => (x.id === r.id ? { ...x, sent: true } : x)); saveReports(l); o.onSaved?.(); d.close(); }
    catch (e) { msg.textContent = `${(e as Error).message}${kept ? " Quedó guardado en este equipo." : ""}`; o.onSaved?.(); go.hidden = true; }
  } }, "Guardar reporte") as HTMLButtonElement;
  const d = dialog("Esto está mal", "rep", photo(o.image), h("p", { class: "rep-what" }, h("b", null, o.what), h("br"), o.detail), h("label", { for: id }, "¿Qué está mal?"), note,
    h("label", { class: "rep-send" }, send, h("span", null, can ? "Enviarlo también a la nube, para que se corrija" : "Entra con tu cuenta para enviarlo a la nube. Mientras, se guarda en este equipo.")),
    can ? h("p", { class: "rep-info" }, "Se envía: la foto de arriba (solo el dibujo), el instrumento y las notas que ves, tu comentario, el ángulo de la cámara y la versión de la app. Nada más de tu canción.") : null, msg, h("div", { class: "dlg-foot" }, go));
  note.focus();
}

/** Lista de reportes guardados aquí y, para quien administra, los que llegaron a la nube. */
export function openReports(cloud?: ReportCloud) {
  const mine = h("div", { class: "rep-list" }), all = h("div", { class: "rep-list" }), admin = !!cloud?.admin();
  const draw = () => { const l = loadReports(); mine.replaceChildren(...(l.length ? l.map((r) => h("article", { class: "rep-item" }, photo(r.image), h("div", null, h("b", null, r.what), r.note ? h("p", null, r.note) : null, h("small", null, `${when(r.at)}${r.sent ? " · enviado" : " · solo aquí"}`), h("div", null, h("button", { class: "linkbtn", onclick: () => { saveReports(loadReports().filter((x) => x.id !== r.id)); draw(); } }, "Borrar de aquí"))))) : [h("p", null, "Todavía no hay reportes. Cuando algo se vea mal, toca «Esto está mal».")])); };
  const load = async () => { all.replaceChildren(h("p", null, "Cargando…")); try { const l = await cloud!.list(); all.replaceChildren(...(l.length ? l.map((r) => { const b = h("button", { class: "linkbtn", onclick: async () => { try { await cloud!.done(r.id, !r.done); await load(); } catch (e) { b.textContent = (e as Error).message; } } }, r.done ? "Volver a abrir" : "Marcar resuelto"); return h("article", { class: `rep-item${r.done ? " done" : ""}` }, photo(r.image), h("div", null, h("b", null, r.what), r.note ? h("p", null, r.note) : null, h("small", null, `${when(r.created_at)} · v${r.version}${r.done ? " · resuelto" : ""}`), h("div", null, b))); }) : [h("p", null, "No ha llegado ninguno.")])); } catch (e) { all.replaceChildren(h("p", null, (e as Error).message)); } };
  draw(); dialog("Reportes", "rep", mine, admin ? h("h3", null, "De todas las cuentas") : null, admin ? all : null); if (admin) void load();
}
