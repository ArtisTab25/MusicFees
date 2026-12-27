// Revisar una hoja escrita a mano: cada renglón con su foto y, debajo, sus compases en el mismo lugar. Tocas el que esté mal
// y lo corriges con los acordes que ya usa la canción, sin escribir.
import "./mano.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { barIds } from "../score/model";
import { isChordName } from "../modules/escenario/chart";
import type { Gray } from "./imagen";
import { build, deMano } from "./cancion";
import { escribe, SEGURO, type Compas } from "./mano/armado";
import type { HojaMano, RenglonMano } from "./mano/hoja";
import { PASO, PRIMERA } from "./mano/pentagrama";

const METERS = ["4/4", "3/4", "2/4", "6/8", "12/8"], bonito = (s: string) => s.replace(/#/g, "♯").replace(/(?<=^[A-G])b|(?<=\/[A-G])b/g, "♭");
function foto(g: Gray, y0 = 0, y1 = g.h): HTMLCanvasElement {
  y0 = Math.max(0, Math.round(y0)); y1 = Math.min(g.h, Math.round(y1)); const cv = h("canvas", { "aria-hidden": "true" }) as HTMLCanvasElement; cv.width = g.w; cv.height = Math.max(1, y1 - y0); const x = cv.getContext("2d")!, im = x.createImageData(cv.width, cv.height); for (let i = 0; i < cv.width * cv.height; i++) { const v = g.d[y0 * g.w + i]; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return cv;
}
export const dudoso = (b: Compas) => b.p < SEGURO;
/** Lo que dice un compás, para leerlo de un vistazo. */
export const dice = (b: Compas) => (b.r ? `espera ${b.r}` : b.igual ? "%" : b.items.map(bonito).join(" ") || "—");

export function reviewMano(s: Sheets, hojas: HojaMano[], aprende: { on: () => boolean; set: (v: boolean) => void; guarda: (l: RenglonMano[]) => Promise<void>; n: () => number; olvida: () => void }) {
  const c = s.c, P = c.prefs as Record<string, unknown>, rows = hojas.flatMap((x) => x.renglones), all = () => rows.flatMap((r) => r.bars), sum = h("p", { class: "note", role: "status" }), list = h("div", { class: "mn-list" }); let sel: { r: RenglonMano; i: number } | null = null;
  const field = (label: string, el: HTMLElement) => h("label", null, label, el), title = h("input", { type: "text", maxlength: 120, placeholder: "Nombre de la canción" }) as HTMLInputElement, tempo = h("input", { type: "number", min: 30, max: 260, value: 100, inputmode: "numeric" }) as HTMLInputElement, meter = h("select", null, METERS.map((m) => h("option", { value: m }, m))) as HTMLSelectElement, strum = h("input", { type: "checkbox", checked: P["leer:strum"] !== false }) as HTMLInputElement;
  const count = () => { const l = all(), d = l.filter(dudoso).length; sum.textContent = `${l.reduce((n, b) => n + (b.r ?? 1), 0)} compases en ${rows.length} renglones · ${d ? `${d} ${d === 1 ? "dudoso" : "dudosos"}, en ámbar` : "sin dudas"}.`; make.disabled = !l.length; };
  /** Los acordes de la canción, del más usado al menos. */
  const usados = () => { const m = new Map<string, number>(); for (const b of all()) for (const x of b.items) m.set(x, (m.get(x) ?? 0) + (dudoso(b) ? 0.2 : 1)); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 8); };
  const cards = new Map<RenglonMano, () => void>(), hecho = (b: Compas) => { b.p = 1; };
  const elige = (r: RenglonMano, i: number) => { const old = sel?.r; sel = { r, i }; if (old && old !== r) cards.get(old)?.(); cards.get(r)?.(); };
  const card = (r: RenglonMano, n: number): HTMLElement => {
    const el = h("section", { class: "mn-row", "aria-label": `Renglón ${n + 1}` }), W = r.img.w, pic = foto(r.img, PRIMERA - PASO * 4.4, PRIMERA + PASO * 5.2), bars = h("div", { class: "mn-bars" }), roll = h("div", { class: "mn-roll" }, h("div", { class: "mn-in" }, pic, bars)), edit = h("div", { class: "mn-edit" }); let buf = "";
    const paint = () => {
      const on = sel?.r === r ? sel.i : -1; el.classList.toggle("duda", r.bars.some(dudoso)); el.classList.toggle("sel", on >= 0);
      bars.replaceChildren(...r.bars.map((b, i) => { const a = i ? b.x0 : Math.max(0, Math.min(b.x0, b.x1 - 60)), x = h("button", { class: `mn-b${dudoso(b) ? " duda" : ""}${i === on ? " on" : ""}${b.abre ? " abre" : ""}${b.cierra ? " cierra" : ""}${b.doble ? " doble" : ""}`, "aria-pressed": String(i === on), "aria-label": `Compás ${i + 1}: ${dice(b)}${b.abre ? ", abre repetición" : ""}${b.cierra ? `, repite ${b.cierra} veces` : ""}${b.vol ? `, casilla ${b.vol}` : ""}${dudoso(b) ? ", dudoso" : ""}`, onclick: () => { buf = ""; if (on === i) { sel = null; paint(); } else elige(r, i); } }, b.vol ? h("small", null, `${b.vol}.`) : null, h("span", null, `${b.marcas.map((m) => (m === "@segno" ? "𝄋 " : "𝄌 ")).join("")}${dice(b)}`), b.cierra && b.cierra > 2 ? h("small", null, `×${b.cierra}`) : null); x.style.cssText = `left:${(a / W) * 100}%;width:${((b.x1 - a) / W) * 100}%`; return x; }));
      edit.replaceChildren(); edit.hidden = on < 0; if (on < 0) return; const b = r.bars[on];
      const go = (f: () => void, keep = false) => () => { f(); hecho(b); if (!keep) buf = ""; paint(); count(); }, k = (label: string, f: () => void, o: { sw?: boolean; keep?: boolean; aria?: string } = {}) => h("button", { class: `mn-k${o.sw ? " on" : ""}`, ...(o.sw === undefined ? {} : { "aria-pressed": String(o.sw) }), ...(o.aria ? { "aria-label": o.aria } : {}), onclick: go(f, o.keep) }, label);
      const pon = (x: string) => { b.igual = false; b.r = undefined; if (buf && !/^[A-G]$/.test(x)) { if (x === "⌫") buf = buf.slice(0, -1); else if (isChordName(buf + x)) buf += x; b.items[b.items.length - 1] = buf; if (!buf) b.items.pop(); } else if (/^[A-G]$/.test(x)) { if (!buf) b.items = []; buf = x; b.items.push(x); } else if (x === "⌫") { b.items.pop(); } else if (b.items.length) { const t = b.items[b.items.length - 1] + x; if (isChordName(t)) { b.items[b.items.length - 1] = t; buf = t; } } };
      edit.append(
        h("div", { class: "mn-line", role: "group", "aria-label": "Acordes de esta canción" }, usados().map((x) => k(bonito(x), () => { b.items = [x]; b.igual = false; b.r = undefined; })), k("%", () => { b.items = []; b.igual = true; b.r = undefined; }, { aria: "Igual al anterior" }), dudoso(b) ? h("button", { class: "mn-k si", onclick: go(() => undefined) }, "✓ Está bien") : null),
        h("div", { class: "mn-line", role: "group", "aria-label": "Agregar acorde" }, [..."ABCDEFG"].map((x) => k(x, () => pon(x), { keep: true })), ["#", "b", "m", "7", "maj7"].map((x) => k(x === "#" ? "♯" : x === "b" ? "♭" : x, () => pon(x), { keep: true })), k("⌫", () => pon("⌫"), { keep: true, aria: "Borrar lo último" })),
        h("div", { class: "mn-line", role: "group", "aria-label": "Este compás" },
          k("Partir en dos", () => { const m = (b.x0 + b.x1) / 2, q = Math.ceil(b.items.length / 2), z: Compas = { items: b.items.splice(q), igual: false, marcas: [], cierra: b.cierra, doble: b.doble, p: 1, x0: m, x1: b.x1 }; b.cierra = b.doble = undefined; b.x1 = m; r.bars.splice(on + 1, 0, z); }),
          r.bars[on + 1] ? k("Juntar con el que sigue", () => { const z = r.bars[on + 1]; b.items.push(...z.items); b.igual = b.igual && z.igual; if (b.items.length) b.igual = false; b.cierra = z.cierra; b.doble = z.doble; b.x1 = z.x1; r.bars.splice(on + 1, 1); }) : null,
          k("Abre repetición", () => { b.abre = b.abre ? undefined : true; }, { sw: !!b.abre }), k(b.cierra ? `Repite ×${b.cierra}` : "Cierra repetición", () => { b.cierra = !b.cierra ? 2 : b.cierra >= 8 ? undefined : b.cierra + 1; b.doble = undefined; }, { sw: !!b.cierra }),
          k(b.vol ? `Casilla ${b.vol}` : "Casilla", () => { b.vol = !b.vol ? 1 : b.vol >= 3 ? undefined : b.vol + 1; }, { sw: !!b.vol }), k(b.r ? `Espera ${b.r}` : "Espera", () => { b.r = !b.r ? 1 : b.r >= 16 ? undefined : b.r + 1; if (b.r) { b.items = []; b.igual = false; } }, { sw: !!b.r }),
          k("Segno", () => { b.marcas = b.marcas.includes("@segno") ? b.marcas.filter((x) => x !== "@segno") : [...b.marcas, "@segno"]; }, { sw: b.marcas.includes("@segno") }), k("Coda", () => { b.marcas = b.marcas.includes("@coda") ? b.marcas.filter((x) => x !== "@coda") : [...b.marcas, "@coda"]; }, { sw: b.marcas.includes("@coda") }),
          k("Quitar", () => { r.bars.splice(on, 1); sel = null; })));
    };
    el.append(roll, edit); if (r.fichas.some((f) => f.k === "texto")) el.append(h("p", { class: "note" }, "Trae un apunte escrito que todavía no leo. Puedes ponerlo después en la hoja.")); cards.set(r, paint); paint(); return el;
  };
  const siguiente = () => { const l = rows.flatMap((r) => r.bars.map((b, i) => ({ r, b, i }))).filter((x) => dudoso(x.b)); if (!l.length) { c.toast("No quedan compases dudosos."); return; } const at = sel ? rows.indexOf(sel.r) * 1000 + sel.i : -1, n = l.find((x) => rows.indexOf(x.r) * 1000 + x.i > at) ?? l[0]; elige(n.r, n.i); const e = list.children[rows.indexOf(n.r)] as HTMLElement; e.scrollIntoView({ block: "center" }); e.querySelector<HTMLElement>(".mn-b.on")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  const go = async () => {
    make.disabled = true;
    try {
      if (aprende.on()) void aprende.guarda(rows).catch(() => undefined); const m = meter.value, d = deMano(all(), m, title.value.trim()), r = build([], { title: d.title, meter: m, tempo: Math.min(260, Math.max(30, Number(tempo.value) || 100)), per: 1, strum: strum.checked }, d); s.close(); await c.importScore(r.score); const id = c.songId, sc = c.ed.score; if (!id) throw new Error("no se guardó la canción"); let live = false;
      try { const [{ linkedSheet, setLink }] = await Promise.all([import("../modules/escenario/link")]); void barIds(sc); await setLink(s.songPort(), await linkedSheet(sc, id), {}, sc); live = true; } catch { /* la canción ya quedó */ }
      s.panel("Canción lista", "dock", h("div", { class: "lr" }, h("p", null, "Quedó en composición, con su hoja en vivo ligada: lo que cambies aquí se ve allá."), h("div", { class: "inline" }, live ? h("button", { class: "primary", onclick: () => { s.close(); void s.escenario({ fromSong: true }); } }, "Ver la hoja en vivo") : null, h("button", { class: "ghost", onclick: () => s.close() }, "Seguir en composición"))));
    } catch (e) { make.disabled = false; c.toast(`No pude armar la canción: ${(e as Error).message}`, true); }
  };
  const make = h("button", { class: "primary", onclick: () => void go() }, "Pasar a composición") as HTMLButtonElement; strum.onchange = () => { P["leer:strum"] = strum.checked; c.savePrefs(); };
  const sw = h("input", { type: "checkbox", checked: aprende.on(), onchange: () => aprende.set(sw.checked) }) as HTMLInputElement, sabe = aprende.n(), forget = sabe ? h("button", { class: "ghost", onclick: () => { aprende.olvida(); forget?.remove(); c.toast("Olvidé lo aprendido."); } }, "Olvidar lo aprendido") : null;
  list.append(...rows.map(card)); const cab = hojas[0]?.cabeza;
  s.panel("Revisar la hoja", "full", h("div", { class: "lr mn" }, cab ? h("div", { class: "mn-cab" }, foto(cab)) : null, h("div", { class: "lr-set" }, field("Título", title), field("Compás", meter), field("Tempo", tempo), h("label", { class: "check" }, strum, "Que suenen los acordes")), sum, h("p", { class: "note" }, "Toca un compás para corregirlo. Los de ámbar son los que leí con duda."), list, h("details", { class: "mn-mem" }, h("summary", null, sabe ? `Lo que he aprendido de ti (${sabe} renglones)` : "Aprender de lo que corrijas"), h("label", { class: "check" }, sw, "Usar mis correcciones para leer mejor la siguiente hoja"), h("p", { class: "note" }, "Se guardan solo en este equipo."), forget), h("div", { class: "lr-end" }, make, h("button", { class: "ghost", onclick: siguiente }, "Siguiente duda")))); count();
  return { texto: () => rows.map((r) => escribe(r.bars)) };
}
