// Banco de versos: guardar, buscar y mandar a la letra.
import "../compose/compose.css";
import "./crear.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { lastWord, meter } from "../compose/letra";
import { addVerses, loadVerses, saveVerses } from "./versos";

const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Agrega un verso al final de la letra guardada de una canción. */
export function toLyrics(id: string, text: string) { const k = `mf:letra:${id}`; let v: { text: string; versions: unknown[] } = { text: "", versions: [] }; try { const x = JSON.parse(localStorage.getItem(k) || "null"); if (typeof x?.text === "string") v = x; } catch { /* nueva */ } v.text = v.text.trimEnd() ? `${v.text.trimEnd()}\n${text}` : text; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
export function versosSheet(s: Sheets) {
  const c = s.c; let l = loadVerses(), n = 0; const ta = h("textarea", { id: "vs-new", rows: 3, placeholder: "Un verso por renglón" }) as HTMLTextAreaElement, q = h("input", { type: "search", id: "vs-q", placeholder: "Palabra o terminación" }) as HTMLInputElement, size = h("select", { "aria-label": "Sílabas" }) as HTMLSelectElement, box = h("div", { "aria-live": "polite" });
  const draw = () => {
    const ms = l.map((v) => ({ v, n: meter(v.text).count })), ns = [...new Set(ms.map((x) => x.n))].sort((a, b) => a - b); if (n && !ns.includes(n)) n = 0; size.replaceChildren(h("option", { value: 0 }, "Cualquier medida"), ...ns.map((x) => h("option", { value: x, selected: x === n }, `${x} sílabas`)));
    const w = plain(q.value.trim()), f = ms.filter((x) => (!n || x.n === n) && (!w || plain(x.v.text).includes(w)));
    box.replaceChildren(...(f.length ? f.slice(0, 200).map(({ v, n: k }) => h("div", { class: "cr-verse" }, h("span", null, v.text), h("small", null, `${k} sílabas · termina en «${lastWord(v.text)}»${v.used ? ` · usado en ${v.used}` : ""}`), h("div", { class: "cr-acts" }, h("button", { class: "ghost", "aria-label": `Usar «${v.text}» en la letra`, onclick: () => { if (!toLyrics(c.songId ?? "sin-cancion", v.text)) { c.toast("No hay espacio para guardar.", true); return; } l = l.map((x) => (x.id === v.id ? { ...x, used: c.ed.score.title || "esta canción" } : x)); saveVerses(l); draw(); c.toast("Quedó al final de la letra de esta canción."); } }, "Usar"), h("button", { class: "ghost danger", "aria-label": `Borrar «${v.text}»`, onclick: () => { if (!confirm(`¿Borrar «${v.text}» del banco?`)) return; l = l.filter((x) => x.id !== v.id); saveVerses(l); draw(); } }, "Borrar")))) : [h("p", { class: "note" }, l.length ? "Ninguno coincide." : "Aquí van los versos que se te ocurren sin canción. Cuando escribas letra, te ofrezco los que caben.")]));
  };
  const save = h("button", { class: "primary", onclick: () => { const r = addVerses(l, ta.value); if (!r.added) { c.toast(ta.value.trim() ? "Ya los tenías guardados." : "Escribe un verso."); return; } if (!saveVerses(r.list)) { c.toast("No hay espacio para guardar.", true); return; } l = r.list; ta.value = ""; draw(); c.toast(r.added === 1 ? "Verso guardado." : `${r.added} versos guardados.`); } }, "Guardar");
  q.oninput = draw; size.onchange = () => { n = Number(size.value); draw(); }; draw();
  s.panel("Banco de versos", "dock", h("div", { class: "field" }, h("label", { for: "vs-new" }, "Versos nuevos"), ta), h("div", { class: "cr-acts" }, save, h("button", { class: "ghost", onclick: () => void s.compose("letra") }, "Ir al Letrista")), h("div", { class: "field" }, h("label", { for: "vs-q" }, "Buscar"), q), size, box);
}
