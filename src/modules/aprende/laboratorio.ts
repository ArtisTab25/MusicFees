// Laboratorio de instrumentos: probar cualquier instrumento sin canción (notas, acordes y escalas), ver qué revisó la app
// sola, marcar lo que tú ya viste y reportar lo que está mal.
import { h, icon } from "../../ui/dom";
import { FINGER_COLORS, Stage3D, type View } from "./scene";
import { handBones, handSize } from "./hand";
import { CHORDS, checker, isFret, KINDS, kindName, MODES, placesOf, runCell, SCALE, stepsFor, type Cell, type Hands, type Kind, type Mode, type Problem, type Step } from "./revisar";
import { INSTS, isBowed, NAMES, type BowedId, type InstId } from "./digitacion";
import { SOLO, STROKE, type SoloId } from "./percusion3d";
import { isLuth, LUTHS } from "./cuerdas3d";
import { tuningFor } from "./registro";
import { dialog, openReport, openReports, type ReportCloud } from "./reporte";

type Any = Kind | "kit" | "handperc" | `solo:${SoloId}`;
const isPerc = (k: Any): k is Exclude<Any, Kind> => k === "kit" || k === "handperc" || k.startsWith("solo:");
const PERC: [Any, string][] = [["kit", "Batería completa"], ["handperc", "Percusión de mano"], ...(Object.keys(SOLO) as SoloId[]).map((k): [Any, string] => [`solo:${k}`, SOLO[k].name])];
const nameOfKind = (k: Any) => (isPerc(k) ? PERC.find((p) => p[0] === k)![1] : kindName(k));
const KIT: [number, string][] = [[36, "Bombo"], [38, "Caja"], [42, "Hi-hat cerrado"], [46, "Hi-hat abierto"], [48, "Tom 1"], [45, "Tom 2"], [41, "Tom de piso"], [49, "Crash"], [51, "Ride"], [56, "Percusión"]];
const drumSteps = (k: Any): (Step & { drum: number })[] => (k === "kit" ? KIT : k === "handperc" ? Object.entries(STROKE).map(([m, t]): [number, string] => [Number(m), t]) : [[36, `Golpe grave: ${SOLO[k.slice(5) as SoloId].lo}`], [38, `Golpe agudo: ${SOLO[k.slice(5) as SoloId].hi}`]] as [number, string][]).map(([drum, text]) => ({ drum, text }));

export interface LabCtx { prefs: Record<string, unknown>; savePrefs: () => void; lefty: boolean; start?: string; cloud?: ReportCloud; onClose?: () => void }

export function openLab(c: LabCtx) {
  const P = c.prefs, seen = (P["learn:lab"] ??= {}) as Record<string, "ok" | "mal">, results = new Map<string, Cell>();
  let kind: Any = (c.start && ([...KINDS, ...PERC.map((p) => p[0])] as string[]).includes(c.start) ? c.start : "acoustic") as Any, mode: Mode = "acorde", place = 0, root = 0, q = "mayor", view: View = "tab", steps: (Step & { drum?: number })[] = [], at = 0, hands: Hands | null = null, check: ((s: Step) => Problem[]) | null = null, alive = true;
  const host = h("div", { class: "learn-3d lab-3d" }); let stage: Stage3D;
  try { stage = new Stage3D(host); } catch { dialog("Laboratorio", "lab", h("p", null, "Este dispositivo no puede dibujar en 3D.")); return; }
  const opt = (v: string, t: string, on: boolean) => h("option", { value: v, selected: on }, t);
  const G = (label: string, l: Any[]) => h("optgroup", { label }, ...l.map((k) => opt(k, nameOfKind(k), k === kind)));
  const kindSel = h("select", { "aria-label": "Instrumento" }, G("Cuerdas con trastes", KINDS.filter(isFret)), G("Arco", KINDS.filter((k) => isBowed(k as InstId))), G("Teclado y otros", KINDS.filter((k) => !isFret(k) && !isBowed(k as InstId))), G("Percusión (se revisa a ojo)", PERC.map((p) => p[0]))) as HTMLSelectElement;
  const modes = h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué probar" }), places = h("div", { class: "menu-tabs", role: "group", "aria-label": "Zona" }), views = h("div", { class: "menu-tabs", role: "group", "aria-label": "Vista" });
  const rootSel = h("select", { "aria-label": "Tono" }, ...NAMES.map((n, i) => opt(String(i), n, i === root))) as HTMLSelectElement, qSel = h("select", { "aria-label": "Tipo" }) as HTMLSelectElement;
  const seek = h("input", { type: "range", min: 0, max: 0, step: 1, value: 0, "aria-label": "Paso de la prueba" }) as HTMLInputElement, count = h("output", { class: "learn-at" }), text = h("p", { class: "lab-text", "aria-live": "polite" }), verdict = h("p", { class: "lab-verdict", role: "status" });
  const okBtn = h("button", { class: "sbtn", onclick: () => { const k = cellKey(); if (seen[k] === "ok") delete seen[k]; else seen[k] = "ok"; c.savePrefs(); drawGrid(); } }, "Se ve bien");
  const badBtn = h("button", { class: "sbtn", onclick: () => { const s = steps[at]; openReport({ what: `${nameOfKind(kind)} · ${MODES.find((m) => m[0] === mode)![1]} · ${zone()}`, detail: s?.text ?? "", image: stage.photo(), cloud: c.cloud, data: { from: "laboratorio", kind, mode, place, root, q, step: at, text: s?.text ?? "", fingers: s?.frets ?? s?.keys ?? s?.inst?.map((x) => ({ p: x.p, keys: x.f?.keys })) ?? s?.drum, view, camera: stage.orbit, handSize, lefty: c.lefty, auto: s && check ? check(s).map((x) => x.text) : [] }, onSaved: () => { seen[cellKey()] = "mal"; c.savePrefs(); drawGrid(); } }); } }, "Esto está mal");
  const gridBox = h("div", { class: "lab-grid" }), allBox = h("div", { class: "lab-all" }), prog = h("p", { class: "dlg-msg", role: "status" });
  const allBtn = h("button", { class: "ghost", onclick: () => void runAll() }, "Revisar todos los instrumentos") as HTMLButtonElement;
  const go = (i: number) => { at = Math.max(0, Math.min(steps.length - 1, i)); show(); };
  seek.oninput = () => go(Number(seek.value));

  const zone = () => (isPerc(kind) ? "golpes" : placesOf(kind)[place]), keyFor = (k: Any, m: Mode, p: number) => (isPerc(k) ? `${k}:nota:0` : `${k}:${m}:${p}`), cellKey = () => keyFor(kind, mode, place);
  const tabs = (box: HTMLElement, l: [string, string][], cur: string, set: (v: string) => void) => box.replaceChildren(...l.map(([v, t]) => h("button", { "aria-pressed": v === cur, onclick: () => set(v) }, t)));
  /** Color y palabra de una casilla: lo que midió la app y lo que tú marcaste. */
  function status(k: Any, m: Mode, p: number): { t: string; c: string } {
    const s = seen[keyFor(k, m, p)], r = results.get(keyFor(k, m, p)); if (s === "mal") return { t: "La marcaste mal", c: "bad" };
    if (isPerc(k)) return s === "ok" ? { t: "Vista", c: "ok" } : { t: "Sin revisar", c: "none" };
    if (!r) return s === "ok" ? { t: "Vista", c: "ok" } : { t: "Sin revisar", c: "none" };
    if (!r.total) return { t: "No aplica", c: "none" }; const bad = r.bad.length, pct = Math.floor((100 * (r.total - bad)) / r.total);
    if (bad && k !== "keys" && !isFret(k) && !isBowed(k)) return { t: `${bad} sin digitación`, c: "warn" };
    return bad ? { t: `${bad} de ${r.total} mal`, c: pct >= 95 ? "warn" : "bad" } : { t: s === "ok" ? "Pasa · vista" : "Pasa", c: s === "ok" ? "ok" : "auto" };
  }
  function drawGrid() {
    okBtn.setAttribute("aria-pressed", String(seen[cellKey()] === "ok"));
    if (isPerc(kind)) { gridBox.replaceChildren(h("p", null, `En percusión no hay dedos que medir: revísala a ojo. Estado: ${status(kind, "nota", 0).t.toLowerCase()}.`)); return; }
    const k = kind; gridBox.replaceChildren(h("table", null, h("thead", null, h("tr", null, h("td"), ...MODES.map((m) => h("th", { scope: "col" }, m[1])))), h("tbody", null, ...placesOf(k).map((z, p) => h("tr", null, h("th", { scope: "row" }, z), ...MODES.map(([m, t]) => { const s = status(k, m, p); return h("td", null, h("button", { class: `cell ${s.c}`, "aria-label": `${z}, ${t}: ${s.t}`, "aria-pressed": m === mode && p === place, onclick: () => { mode = m; place = p; load(true); } }, s.t)); }))))));
    const r = results.get(cellKey()); if (r?.bad.length) gridBox.append(h("details", null, h("summary", null, `Ver lo que falla (${r.bad.length})`), ...r.bad.slice(0, 40).map((b) => h("button", { class: "lab-bad", onclick: () => { root = b.root; if (b.q) q = b.q; load(false); go(Math.max(0, steps.findIndex((s) => s.text === b.step))); host.scrollIntoView({ block: "start" }); } }, h("b", null, b.step), h("br"), b.why))));
  }
  function build() {
    const k = kind; if (isPerc(k)) { if (k === "kit") stage.buildDrums(); else if (k === "handperc") stage.buildHandPerc(Object.keys(STROKE).map(Number)); else stage.buildSolo(k.slice(5) as SoloId); }
    else if (k === "keys") { if (view === "player") view = "tab"; stage.setView(view); stage.buildKeys(); }
    else if (isFret(k)) { stage.setView(view); stage.buildFretboard(tuningFor(k)!.slice().reverse(), isLuth(k) ? LUTHS[k].frets : k === "acoustic" ? 20 : 22, c.lefty, k); }
    else if (isBowed(k as InstId)) { stage.setView(view); stage.buildBowed(k as BowedId, c.lefty); }
    else { const id = k as InstId; if (view === "player") view = "tab"; stage.setView(view); stage.buildInst(id, INSTS[id].lo, INSTS[id].hi); }
    check = hands && !isPerc(k) ? checker(k, hands, handSize) : null;
  }
  function load(jump: boolean) {
    const k = kind, qs = mode === "acorde" ? CHORDS : SCALE; if (!qs[q]) q = "mayor";
    steps = isPerc(k) ? drumSteps(k) : stepsFor(k, mode, place, root, q); at = 0;
    for (const x of [modes, places]) x.hidden = isPerc(k); rootSel.hidden = qSel.hidden = isPerc(k) || mode === "nota"; rootSel.value = String(root);
    qSel.replaceChildren(...Object.entries(qs).map(([v, [t]]) => opt(v, t, v === q)));
    tabs(modes, MODES, mode, (v) => { mode = v as Mode; load(false); }); if (!isPerc(k)) tabs(places, placesOf(k).map((t, i) => [String(i), t]), String(place), (v) => { place = Number(v); load(false); });
    tabs(views, isPerc(k) ? [] : (isFret(k) || isBowed(k as InstId) ? [["tab", "Entero"], ["close", "De cerca"], ["player", "Como lo ves al tocar"]] : [["tab", "Entero"], ["close", "De cerca"]]), view, (v) => { view = v as View; stage.setView(view); load(false); });
    if (check && !isPerc(k) && !results.has(cellKey())) results.set(cellKey(), runCell(k, mode, place, check));
    show(); drawGrid(); if (jump) host.scrollIntoView({ block: "start" });
  }
  function show() {
    seek.max = String(Math.max(0, steps.length - 1)); seek.value = String(at); count.textContent = steps.length ? `${at + 1}/${steps.length}` : "0"; const s = steps[at];
    if (!s) { text.textContent = "Ese acorde no sale con una sola mano en esta zona. Prueba otra."; verdict.textContent = ""; verdict.className = "lab-verdict"; return; }
    text.textContent = s.text;
    if (s.drum !== undefined) stage.showDrums([s.drum]);
    else if (s.keys) stage.showKeys(s.keys.map((n) => ({ kind: "key" as const, ...n })));
    else if (s.frets) { stage.showFrets(s.frets.map((n) => ({ kind: "fret" as const, ...n })), s.pos); if (s.frets.length > 2) stage.strum(true); }
    else if (s.inst) stage.showInst(s.inst.flatMap((x) => x.f?.keys ?? []), [], s.mark);
    const bad = check ? check(s) : []; verdict.className = `lab-verdict ${bad.length ? "bad" : check ? "ok" : ""}`;
    verdict.textContent = isPerc(kind) ? "" : !check ? "Midiendo…" : bad.length ? `Revisión automática: ${bad.map((b) => b.text).join("; ")}.` : `Revisión automática: ${isFret(kind) || kind === "keys" || isBowed(kind as InstId) ? "los dedos llegan a sus notas y no se enciman" : "tiene digitación"}.`;
  }
  /** Todos los instrumentos, todas las zonas y modos (deja respirar a la pantalla entre uno y otro). */
  async function runAll() {
    if (!hands) return; allBtn.disabled = true; let n = 0; const list = KINDS;
    for (const k of list) { const ck = checker(k, hands, handSize); for (const [m] of MODES) for (let p = 0; p < 3; p++) { if (!alive) return; if (!results.has(`${k}:${m}:${p}`)) { results.set(`${k}:${m}:${p}`, runCell(k, m, p, ck)); await new Promise((r) => setTimeout(r)); } } prog.textContent = `Revisando ${++n} de ${list.length}: ${kindName(k)}`; }
    let total = 0, bad = 0; for (const r of results.values()) { total += r.total; bad += r.bad.length; }
    prog.textContent = `Revisé ${total.toLocaleString("es-MX")} posturas y digitaciones: ${(total - bad).toLocaleString("es-MX")} bien, ${bad.toLocaleString("es-MX")} con algo que ver.`; allBtn.disabled = false; drawAll(); drawGrid();
  }
  function drawAll() {
    const worst = (k: Any, m: Mode) => { const l = [0, 1, 2].map((p) => status(k, m, p)), o = ["bad", "warn", "none", "auto", "ok"]; return l.sort((a, b) => o.indexOf(a.c) - o.indexOf(b.c))[0]; };
    const row = (k: Any) => h("tr", null, h("th", { scope: "row" }, h("button", { class: "linkbtn", onclick: () => { kindSel.value = k; kindSel.dispatchEvent(new Event("change")); host.scrollIntoView({ block: "start" }); } }, nameOfKind(k))), ...(isPerc(k) ? [h("td", { colspan: 3 }, h("span", { class: `cell ${status(k, "nota", 0).c}` }, status(k, "nota", 0).t))] : MODES.map(([m]) => { const s = worst(k, m); return h("td", null, h("span", { class: `cell ${s.c}` }, s.t)); })));
    allBox.replaceChildren(h("table", null, h("thead", null, h("tr", null, h("td"), ...MODES.map((m) => h("th", { scope: "col" }, m[1])))), h("tbody", null, ...KINDS.map(row), ...PERC.map((p) => row(p[0])))));
  }
  kindSel.onchange = () => { kind = kindSel.value as Any; build(); load(false); };
  rootSel.onchange = () => { root = Number(rootSel.value); load(false); }; qSel.onchange = () => { q = qSel.value; load(false); };
  const d = dialog("Laboratorio", "lab", h("div", { class: "lab-pick" }, kindSel, modes, places, rootSel, qSel), host,
    h("div", { class: "learn-step" }, h("button", { class: "ibtn", "aria-label": "Paso anterior", onclick: () => go(at - 1) }, icon("prev", 20)), seek, h("button", { class: "ibtn", "aria-label": "Paso siguiente", onclick: () => go(at + 1) }, icon("next", 20)), count),
    text, verdict, h("div", { class: "lab-acts" }, okBtn, badBtn, h("button", { class: "sbtn", onclick: () => openReports(c.cloud) }, "Reportes")), views,
    h("div", { class: "learn-legend" }, ...[["1", "Índice"], ["2", "Medio"], ["3", "Anular"], ["4", "Meñique"]].map(([n, t]) => h("span", null, h("i", { style: `background:${FINGER_COLORS[Number(n)]}` }, n), t))),
    h("h3", null, "Qué ya se revisó"), h("p", { class: "lab-note" }, "«Pasa» lo mide la app: que cada yema llegue a su nota y que los dedos no se encimen. No juzga si la postura es la mejor: eso lo marcas tú con «Se ve bien»."), gridBox, allBtn, prog, allBox);
  d.onClose(() => { alive = false; stage.dispose(); c.onClose?.(); });
  build(); load(false);
  void handBones().then((x) => { if (!alive) return; hands = x; check = isPerc(kind) ? null : checker(kind, hands, handSize); load(false); }).catch(() => { verdict.textContent = "No pude cargar la mano para medir."; });
}
