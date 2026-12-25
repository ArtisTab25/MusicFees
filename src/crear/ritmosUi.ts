// Ritmos: cuadrícula para dibujar batería, bajo y rasgueo, y los ritmos de la región con su visto bueno de oído.
import "../compose/compose.css";
import "./crear.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { barHits, STYLES, type BandStyle, type BarIn } from "../band/band";
import { ctx, playBar } from "../band/synth";
import { approve, approved, beatEvery, blank, dropRhythm, LANES, loadRhythms, MARK, METERS, meterOf, newId, nextMark, regional, saveRhythm, SAY, setStep, stepsOf, styleFrom, titleOf, toGrid, type Grid, type OwnRhythm } from "./patrones";

const CH = ["Am", "Dm", "E7", "Am"];
const TEMPO: Record<string, number> = { jarocho: 100, huapango: 112, zapateado: 108, tamborileros: 104 };
/** Vueltas de cuatro compases hasta que se pare. `role(i)` dice si ese compás va de verso o de coro. */
class Loop {
  private timer = 0; private raf = 0; on = false;
  start(style: () => BandStyle, meter: () => string, bpm: () => number, role: (i: number) => "verse" | "chorus", step: (i: number) => void, ended: () => void) {
    this.stop(); this.on = true; const a = ctx(); let i = 0, next = a.currentTime + 0.1; const marks: { t: number; q: number; n: number }[] = []; this.end = () => { step(-1); ended(); };
    const feed = () => { while (next < a.currentTime + 0.35) { const m = meter(), [x, y] = m.split("/").map(Number), Q = (x * 4) / y, q = (60 / bpm()) * (m === "6/8" ? 2 / 3 : 1), b: BarIn = { meter: m, chords: [{ at: 0, name: CH[i % 4] }], role: role(i), first: false, last: false, next: CH[(i + 1) % 4], index: i }, st = style(); playBar(barHits(st, b), next, q, { drums: 0.9, bass: 0.8, comp: 0.9 }, st.swing); marks.push({ t: next, q: (q * Q) / stepsOf(m), n: stepsOf(m) }); if (marks.length > 4) marks.shift(); next += q * Q; i++; } };
    feed(); this.timer = window.setInterval(feed, 100); const f = () => { if (!this.on) return; const m = marks.filter((x) => x.t <= a.currentTime).pop(); if (m) step(Math.min(m.n - 1, Math.floor((a.currentTime - m.t) / m.q))); this.raf = requestAnimationFrame(f); }; f();
  }
  private end: (() => void) | null = null;
  stop() { if (!this.on) return; this.on = false; clearInterval(this.timer); cancelAnimationFrame(this.raf); this.end?.(); this.end = null; }
}
const loop = new Loop();
/** Lo que se quedó a medias al cerrar la ventana. */
let left: OwnRhythm | null = null;
const watch = (el: HTMLElement) => { const mo = new MutationObserver(() => { if (!el.isConnected) { mo.disconnect(); if (!document.querySelector(".cr-ritmos")) loop.stop(); } }); mo.observe(document.body, { childList: true, subtree: true }); };

export function ritmosSheet(s: Sheets) {
  const c = s.c, root = h("div", { class: "cr-ens cr-ritmos" }), use = (id: string) => { loop.stop(); c.prefs["esc:band"] = id; c.savePrefs(); void s.bandSheet(); };
  const hear = (st: BandStyle, bpm: number, b: HTMLButtonElement) => { const was = b.dataset.on === "1"; loop.stop(); if (was) return; b.dataset.on = "1"; b.textContent = "Parar"; loop.start(() => st, () => meterOf(st), () => bpm, (i) => (i % 8 < 4 ? "verse" : "chorus"), () => {}, () => { b.dataset.on = ""; b.textContent = "Oír"; }); };
  const draw = () => {
    const ok = approved(), own = loadRhythms();
    root.replaceChildren(h("button", { class: "primary", onclick: () => editor(s, null) }, "Dibujar un ritmo nuevo"), left ? h("button", { class: "ghost", onclick: () => { const x = left!; left = null; editor(s, x, true); } }, `Seguir con «${left.name}», que no guardaste`) : "",
      ...(own.length ? [h("h3", null, "Tus ritmos"), h("div", { class: "tl-list" }, ...own.map((r) => { const st = styleFrom(r); return h("article", { class: "tl-card" }, h("div", { class: "tl-head" }, h("b", null, r.name), h("span", null, `${r.meter}${r.from ? ` · a partir de ${r.from}` : ""}`)), h("div", { class: "cr-acts" }, h("button", { class: "ghost", "aria-label": `Oír ${r.name}`, onclick: (e: Event) => hear(st, 100, e.currentTarget as HTMLButtonElement) }, "Oír"), h("button", { class: "ghost", "aria-label": `Editar ${r.name}`, onclick: () => editor(s, r) }, "Editar"), h("button", { class: "ghost", "aria-label": `Usar ${r.name} en la Banda`, onclick: () => use(r.id) }, "Usar en la Banda"), h("button", { class: "ghost danger", "aria-label": `Borrar ${r.name}`, onclick: () => { if (!confirm(`¿Borrar «${r.name}»? Lo que ya escribiste con él se queda.`)) return; loop.stop(); dropRhythm(r.id); draw(); } }, "Borrar"))); }))] : []),
      h("h3", null, "Ritmos de la región"), h("p", { class: "note" }, "Son propuestas mías para que las corrijas: no salen de una grabación de músicos de ahí. Óyelas y di cuál suena bien."),
      h("div", { class: "tl-list cr-reg" }, ...regional().map((st) => { const name = titleOf(st.id), yes = !!ok[st.id]; return h("article", { class: "tl-card" }, h("div", { class: "tl-head" }, h("b", null, name), h("span", null, `${st.region} · ${Object.keys(st.meters).join(" y ")} `, h("i", { class: `cr-tag${yes ? " ok" : ""}` }, yes ? "aprobado por ti" : "propuesta"))), h("div", { class: "cr-acts" }, h("button", { class: "ghost", "aria-label": `Oír ${name}`, onclick: (e: Event) => hear(st, TEMPO[st.id] ?? 100, e.currentTarget as HTMLButtonElement) }, "Oír"), h("button", { class: "ghost", "aria-pressed": yes, "aria-label": yes ? `Quitar el visto bueno a ${name}` : `${name} suena bien`, onclick: () => { approve(st.id, !yes); draw(); } }, yes ? "Suena bien ✓" : "Suena bien"), h("button", { class: "ghost", "aria-label": `Corregir ${name}`, onclick: () => { const m = meterOf(st), p = st.meters[m], v = toGrid(p.verse, m); editor(s, { id: "", name: `${name} (mío)`, meter: m, verse: v, chorus: p.chorus ? toGrid({ ...p.verse, ...p.chorus }, m) : undefined, from: name, at: 0 }); } }, "Corregir"), h("button", { class: "ghost", "aria-label": `Usar ${name} en la Banda`, onclick: () => use(st.id) }, "Usar en la Banda"))); })));
  };
  loop.stop(); draw(); s.panel("Ritmos", "full", root); watch(root);
}

function editor(s: Sheets, r0: OwnRhythm | null, again = false) {
  loop.stop(); const c = s.c, m0 = c.ed.score.masterBars[c.ed.cursor.b], here = `${m0.timeSignatureNumerator}/${m0.timeSignatureDenominator}`;
  let r: OwnRhythm = r0 ? structuredClone(r0) : { id: "", name: "Mi ritmo", meter: (METERS as readonly string[]).includes(here) ? here : "4/4", verse: blank("4/4"), at: 0 }, part: "verse" | "chorus" = "verse", dirty = again; if (!r0) r.verse = blank(r.meter);
  let bpm = TEMPO[STYLES.find((x) => titleOf(x.id) === r.from)?.id ?? ""] ?? 100; const root = h("div", { class: "cr-ens cr-ritmos" }), grid = h("div", { class: "cr-scroll" }), G = (): Grid => (part === "chorus" ? r.chorus ?? r.verse : r.verse);
  const name = h("input", { type: "text", id: "rt-name", maxlength: 60, value: r.name }) as HTMLInputElement; name.oninput = () => { r.name = name.value; dirty = true; };
  const met = h("select", { id: "rt-m", onchange: () => { const m = met.value; if ([r.verse, r.chorus].some((g) => g && Object.values(g).some((x) => /[^.]/.test(x))) && !confirm("Al cambiar el compás se recorta o se alarga lo dibujado. ¿Sigo?")) { met.value = r.meter; return; } r.meter = m; r.verse = toGrid(r.verse, m); if (r.chorus) r.chorus = toGrid(r.chorus, m); dirty = true; draw(); } }, ...METERS.map((m) => h("option", { value: m, selected: m === r.meter }, m))) as HTMLSelectElement;
  const tempo = h("input", { type: "range", id: "rt-t", min: 50, max: 200, value: bpm }) as HTMLInputElement, tv = h("output", null, String(bpm)); tempo.oninput = () => { bpm = Number(tempo.value); tv.textContent = tempo.value; };
  const light = (i: number) => { grid.querySelectorAll(".cr-st.now").forEach((e) => e.classList.remove("now")); if (i >= 0) grid.querySelectorAll(`.cr-st[data-i="${i}"]`).forEach((e) => e.classList.add("now")); };
  const draw = () => {
    const n = stepsOf(r.meter), every = beatEvery(r.meter), g = G();
    grid.replaceChildren(h("div", { class: "cr-grid", role: "group", "aria-label": `Cuadrícula de ${r.meter}` }, ...LANES.map((l) => h("div", { class: "cr-row", style: `--n:${n}` }, h("span", null, l.name), ...Array.from({ length: n }, (_, i) => { const m = g[l.id][i], b = h("button", { class: `cr-st${Math.floor(i / every) % 2 ? "" : " b"}`, "data-i": i, "data-l": l.id, ...(m !== "." ? { "data-m": m } : {}), "aria-label": `${l.name}, cuadro ${i + 1}: ${m === "." ? "vacío" : SAY[m]}`, onclick: () => put(l.id, i, b) }, MARK[m] ?? ""); return b; })))));
    tabs.replaceChildren(...(["verse", "chorus"] as const).map((k) => h("button", { "aria-pressed": part === k, onclick: () => { part = k; draw(); } }, k === "verse" ? "Verso" : "Coro")));
    extra.replaceChildren(...(part === "chorus" && r.chorus ? [h("button", { class: "ghost", onclick: () => { r.chorus = undefined; dirty = true; draw(); } }, "Que el coro sea igual al verso")] : part === "chorus" ? [h("p", { class: "note" }, "Ahora es igual al verso. Toca un cuadro para darle el suyo.")] : []));
  };
  const put = (id: keyof Grid, i: number, b: HTMLElement) => { const m = nextMark(id, G()[id][i]); if (part === "chorus") r.chorus = setStep(r.chorus ?? structuredClone(r.verse), id, i, m); else r.verse = setStep(r.verse, id, i, m); dirty = true; if (m === ".") b.removeAttribute("data-m"); else b.dataset.m = m; b.textContent = MARK[m] ?? ""; b.setAttribute("aria-label", `${LANES.find((l) => l.id === id)!.name}, cuadro ${i + 1}: ${m === "." ? "vacío" : SAY[m]}`); if (m !== "." && !loop.on) { const one = { ...blank(r.meter), [id]: m + ".".repeat(stepsOf(r.meter) - 1) } as Grid; playBar(barHits(styleFrom({ ...r, id: "mio-x", verse: one, chorus: undefined }), { meter: r.meter, chords: [{ at: 0, name: "Am" }], role: "verse", first: false, last: false }), ctx().currentTime + 0.01, 0.5, { drums: 0.9, bass: 0.8, comp: 0.9 }); } if (part === "chorus" && extra.querySelector("p")) draw(); };
  const tabs = h("div", { class: "menu-tabs", role: "group", "aria-label": "Parte" }), extra = h("div");
  const hear = h("button", { class: "ghost", onclick: () => { if (loop.on) { loop.stop(); return; } hear.textContent = "Parar"; loop.start(() => styleFrom({ ...r, id: "mio-x", chorus: part === "chorus" ? r.chorus : undefined }), () => r.meter, () => bpm, () => (part === "chorus" && r.chorus ? "chorus" : "verse"), light, () => { hear.textContent = "Oír en vuelta"; }); } }, "Oír en vuelta");
  const save = () => { if (![r.verse, r.chorus].some((g) => g && Object.values(g).some((x) => /[^.]/.test(x)))) { c.toast("Dibuja al menos un golpe."); return false; } r = { ...r, id: r.id || newId(), name: r.name.trim() || "Mi ritmo", at: Date.now() }; if (!saveRhythm(r)) { c.toast("No hay espacio para guardar.", true); return false; } dirty = false; return true; };
  draw(); root.append(h("div", { class: "field" }, h("label", { for: "rt-name" }, "Nombre"), name), h("div", { class: "cr-two" }, h("div", { class: "field" }, h("label", { for: "rt-m" }, "Compás"), met), h("div", { class: "field" }, h("label", { for: "rt-t" }, "Tempo ", tv), tempo)), tabs, grid, extra, h("p", { class: "note" }, "Rasgueo: ↓ abajo, ↑ arriba, ✕ apagado. Bajo: 1 raíz, 5 quinta, 8 octava, 3 tercera. Vuelve a tocar el cuadro para cambiar."),
    h("div", { class: "cr-acts" }, hear, h("button", { class: "primary", onclick: () => { if (save()) { c.toast(`«${r.name}» guardado. Ya sale en la Banda.`); ritmosSheet(s); } } }, "Guardar"), h("button", { class: "ghost", onclick: () => { if (save()) { loop.stop(); c.prefs["esc:band"] = r.id; c.savePrefs(); void s.bandSheet(); } } }, "Guardar y usar"), h("button", { class: "ghost", onclick: () => { if (dirty && !confirm("¿Salir sin guardar este ritmo?")) return; dirty = false; ritmosSheet(s); } }, "Volver")));
  s.panel(r0?.id ? "Editar ritmo" : "Dibujar un ritmo", "full", root); watch(root);
  const mo = new MutationObserver(() => { if (root.isConnected) return; mo.disconnect(); if (dirty) left = r; }); mo.observe(document.body, { childList: true, subtree: true });
}
