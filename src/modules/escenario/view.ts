// Escenario: hojas de cifrado para tocar en vivo. Se carga aparte (import()) para no pesar en el editor.
// Pantallas: lista (hojas y repertorios) → hoja (editar / ver) → escenario con candado.
import "./escenario.css";
import { h, icon, onLongPress } from "../../ui/dom";
import { pcName, type NameSys } from "../../score/chords";
import { chordsIn, meterAt, parseChord, parseChart, route, MARK_TEXT, SAMPLE, chartFromSong, type Bar, type Chart, type SongForChart } from "./chart";
import { charts, cleanHtml, deleteChart, deleteSetlist, fromFile, getChart, newChartId, putChart, putSetlist, setlists, toFile, type ChartDoc, type SetList } from "./store";
import { bassShapes, click, guitarShapes, pianoShapes, strum, type Shape } from "./shapes";

export interface EscCtx {
  toast: (m: string, err?: boolean) => void;
  /** Cierra Escenario y regresa a Inicio. */
  exit: () => void;
  /** Acordes y secciones de la canción abierta (puente desde una canción analizada), o null. */
  songForChart: () => (SongForChart & { id: string }) | null;
  prefs: Record<string, unknown>;
  savePrefs: () => void;
}

let root: HTMLElement | null = null;
let ctx: EscCtx;
let cleanup: (() => void)[] = [];
const sys = () => ((ctx.prefs.names as NameSys) ?? "en");
const zoom = () => Math.min(2.2, Math.max(0.6, Number(ctx.prefs["esc:zoom"] ?? 1)));

export function openEscenario(c: EscCtx, chartId?: string) {
  ctx = c;
  root?.remove();
  root = h("div", { class: "esc", role: "application", "aria-label": "Escenario" });
  document.body.append(root);
  // Lo de atrás (el editor) no debe recibir el foco ni los toques mientras Escenario está abierto.
  document.getElementById("app")?.setAttribute("inert", "");
  if (chartId) void openChart(chartId, "view"); else void showList();
}
function leave() {
  for (const f of cleanup) f();
  cleanup = [];
  root?.remove(); root = null;
  document.getElementById("app")?.removeAttribute("inert");
  ctx.exit();
}
function screen(...kids: (HTMLElement | null)[]) {
  for (const f of cleanup) f();
  cleanup = [];
  root!.replaceChildren(...kids.filter(Boolean) as HTMLElement[]);
  root!.scrollTop = 0;
}
const head = (title: string, back: () => void, ...right: (HTMLElement | null)[]) =>
  h("header", { class: "esc-head" }, h("button", { class: "ibtn", "aria-label": "Atrás", onclick: back }, icon("back")), h("h2", { tabindex: "-1" }, title), h("span", { class: "esc-acts" }, ...right));
const summary = (c: Chart) => [c.meta.key && `Tono ${c.meta.key}`, c.meta.tempo && `Tempo ${c.meta.tempo}`, c.meta.meter].filter(Boolean).join(" · ");

// ---------- lista ----------
async function showList(tab: "hojas" | "rep" = (ctx.prefs["esc:tab"] as "hojas" | "rep") ?? "hojas") {
  ctx.prefs["esc:tab"] = tab; ctx.savePrefs();
  const tabs = h("div", { class: "menu-tabs esc-tabs" },
    h("button", { "aria-pressed": tab === "hojas", onclick: () => void showList("hojas") }, "Hojas"),
    h("button", { "aria-pressed": tab === "rep", onclick: () => void showList("rep") }, "Repertorios"));
  const body = h("div", { class: "esc-body" });
  screen(head("Tocar en vivo", leave), h("main", { class: "esc-main" }, tabs, body));
  if (tab === "hojas") await listCharts(body); else await listSets(body);
}

async function listCharts(body: HTMLElement) {
  const song = ctx.songForChart();
  const file = h("input", { type: "file", accept: ".mfhoja,.txt,.json,text/plain", class: "vh", onchange: async () => {
    const f = file.files?.[0];
    if (!f) return;
    try { const d = fromFile(await f.text()); const doc = await putChart({ id: newChartId(), ...d }); void openChart(doc.id, "view"); }
    catch (e) { ctx.toast((e as Error).message, true); }
  } });
  const actions = h("div", { class: "esc-new" },
    h("button", { class: "primary", onclick: () => void create("Título: \nTono: \nTempo: \nCompás: 4/4\n\n[IN] ") }, icon("plus", 18), "Nueva hoja"),
    song ? h("button", { onclick: () => void create(chartFromSong(song), song.id) }, `Desde «${song.title || "la canción abierta"}»`) : null,
    h("label", { class: "btnlike" }, file, icon("file", 18), "Abrir archivo"),
    h("button", { class: "ghost", onclick: () => void create(SAMPLE) }, "Ver un ejemplo"));
  const list = await charts();
  body.replaceChildren(actions,
    list.length ? h("div", { class: "esc-list" }, ...list.map((d) => {
      const c = parseChart(d.text);
      return h("div", { class: "esc-row" },
        h("button", { class: "esc-row-main", onclick: () => void openChart(d.id, "view") }, h("b", null, d.title), h("small", null, summary(c) || "Sin datos de tono ni tempo")),
        h("button", { class: "ibtn", "aria-label": `Tocar ${d.title}`, title: "Tocar con candado", onclick: () => void stage([d.id], 0) }, icon("play", 20)),
        h("button", { class: "ibtn", "aria-label": `Más opciones de ${d.title}`, onclick: (e: Event) => chartMenu(d, e.currentTarget as HTMLElement) }, icon("dots", 20)));
    })) : h("p", { class: "note" }, "Aún no tienes hojas. Escribe una nueva, sácala de una canción que ya analizaste o mira el ejemplo para ver cómo se escriben."));
}
async function create(text: string, from?: string) {
  const doc = await putChart({ id: newChartId(), text, notes: "", shapes: {}, from });
  void openChart(doc.id, "edit");
}
function chartMenu(d: ChartDoc, anchor: HTMLElement) {
  popMenu(anchor, [
    ["Enviar copia", () => void sendCopy(d)],
    ["Exportar a PDF (imprimir)", () => printChart(d)],
    ["Duplicar", async () => { await putChart({ id: newChartId(), text: d.text.replace(/^(\s*t[ií]tulo\s*:\s*)(.*)$/im, "$1$2 (copia)"), notes: d.notes, shapes: d.shapes }); void showList("hojas"); }],
    ["Borrar", async () => { if (confirm(`¿Borrar la hoja «${d.title}»? No se puede deshacer.`)) { await deleteChart(d.id); void showList("hojas"); } }],
  ]);
}
function popMenu(anchor: HTMLElement, items: [string, () => void][]) {
  document.querySelector(".esc-pop")?.remove();
  const r = anchor.getBoundingClientRect();
  const m = h("div", { class: "esc-pop", role: "menu", style: `top:${Math.min(r.bottom + 4, innerHeight - 220)}px;right:${Math.max(8, innerWidth - r.right)}px` },
    ...items.map(([t, fn]) => h("button", { role: "menuitem", onclick: () => { m.remove(); fn(); } }, t)));
  root!.append(m);
  (m.firstElementChild as HTMLElement)?.focus();
  const off = (e: Event) => { if (!m.contains(e.target as Node)) { m.remove(); document.removeEventListener("pointerdown", off, true); } };
  setTimeout(() => document.addEventListener("pointerdown", off, true));
}
async function sendCopy(d: ChartDoc) {
  const name = `${d.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "hoja"}.mfhoja`;
  const file = new File([toFile(d)], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: d.title, text: `Hoja de MusicFees: ${d.title}` }); return; }
  } catch (e) { if ((e as Error).name === "AbortError") return; }
  const a = h("a", { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  ctx.toast(`Se descargó ${name}. Quien la reciba la abre en Tocar en vivo → Abrir archivo; su copia es independiente.`);
}

// ---------- repertorios ----------
async function listSets(body: HTMLElement) {
  const lists = await setlists();
  const add = h("button", { class: "primary", onclick: async () => {
    const l: SetList = { id: "rep-" + crypto.randomUUID(), name: "Repertorio nuevo", date: new Date().toISOString().slice(0, 10), items: [], t: Date.now() };
    await putSetlist(l); void editSet(l.id);
  } }, icon("plus", 18), "Nuevo repertorio");
  body.replaceChildren(h("div", { class: "esc-new" }, add),
    lists.length ? h("div", { class: "esc-list" }, ...lists.map((l) => h("div", { class: "esc-row" },
      h("button", { class: "esc-row-main", onclick: () => void editSet(l.id) }, h("b", null, l.name), h("small", null, `${l.items.length} ${l.items.length === 1 ? "pieza" : "piezas"}${l.date ? " · " + fmtDate(l.date) : ""}`)),
      h("button", { class: "ibtn", "aria-label": `Tocar ${l.name}`, disabled: !l.items.length, onclick: () => void stage(l.items, 0) }, icon("play", 20))))) :
      h("p", { class: "note" }, "Un repertorio es la lista de piezas de una tocada, en orden. En el escenario pasas de una a otra con el pedal o tocando la orilla de la pantalla."));
}
const fmtDate = (d: string) => { const t = new Date(d + "T12:00"); return isNaN(+t) ? d : t.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }); };

async function editSet(id: string) {
  const l = (await setlists()).find((x) => x.id === id);
  if (!l) return void showList("rep");
  const all = await charts();
  const byId = new Map(all.map((d) => [d.id, d]));
  const name = h("input", { type: "text", value: l.name, "aria-label": "Nombre del repertorio", id: "rep-name" });
  const date = h("input", { type: "date", value: l.date, "aria-label": "Fecha", id: "rep-date" });
  const save = () => putSetlist({ ...l, name: name.value.trim() || "Repertorio", date: date.value });
  name.onchange = date.onchange = () => void save();
  const items = h("ol", { class: "esc-setitems" });
  const draw = () => {
    items.replaceChildren(...l.items.map((cid, i) => {
      const d = byId.get(cid), c = d ? parseChart(d.text) : null;
      const move = (k: number) => { const j = i + k; if (j < 0 || j >= l.items.length) return; [l.items[i], l.items[j]] = [l.items[j], l.items[i]]; void save(); draw(); };
      return h("li", null,
        h("span", { class: "nm" }, h("b", null, d?.title ?? "Hoja borrada"), h("small", null, c ? `${summary(c)}${c.meta.attacca ? " · sigue sin pausa" : ""}` : "Quítala de la lista")),
        h("button", { class: "ibtn", "aria-label": "Subir", disabled: i === 0, onclick: () => move(-1) }, icon("up", 18)),
        h("button", { class: "ibtn", "aria-label": "Bajar", disabled: i === l.items.length - 1, onclick: () => move(1) }, icon("down", 18)),
        h("button", { class: "ibtn", "aria-label": "Quitar del repertorio", onclick: () => { l.items.splice(i, 1); void save(); draw(); } }, icon("close", 18)));
    }));
    play.disabled = !l.items.some((x) => byId.has(x));
  };
  const pick = h("select", { "aria-label": "Agregar una hoja", onchange: () => { if (pick.value) { l.items.push(pick.value); pick.value = ""; void save(); draw(); } } },
    h("option", { value: "" }, all.length ? "Agregar una hoja…" : "Primero crea hojas"), ...all.map((d) => h("option", { value: d.id }, d.title)));
  const play = h("button", { class: "primary", onclick: () => void stage(l.items.filter((x) => byId.has(x)), 0) }, icon("play", 18), "Tocar repertorio");
  const ready = h("button", { onclick: () => void offlineReady(l, byId) }, "Dejar listo sin internet");
  const del = h("button", { class: "ghost danger", onclick: async () => { if (confirm(`¿Borrar el repertorio «${l.name}»? Las hojas no se borran.`)) { await deleteSetlist(l.id); void showList("rep"); } } }, "Borrar repertorio");
  screen(head("Repertorio", () => void showList("rep")), h("main", { class: "esc-main" },
    h("div", { class: "field" }, h("label", { for: "rep-name" }, "Nombre"), name),
    h("div", { class: "field" }, h("label", { for: "rep-date" }, "Fecha"), date),
    items, pick, h("div", { class: "esc-new" }, play, ready), del));
  draw();
}
async function offlineReady(l: SetList, byId: Map<string, ChartDoc>) {
  const missing = l.items.filter((x) => !byId.has(x)).length;
  let persisted = false;
  try { persisted = (await navigator.storage?.persist?.()) ?? false; } catch { /* no disponible */ }
  const sw = !!navigator.serviceWorker?.controller;
  ctx.toast([
    `${l.items.length - missing} hojas guardadas en este dispositivo.`,
    sw ? "La app abre sin internet." : "Abre la app una vez con internet para que quede instalada sin conexión.",
    persisted ? "El navegador no las borrará para liberar espacio." : "",
    missing ? `${missing} ya no existen: quítalas.` : "",
  ].filter(Boolean).join(" "), !sw || missing > 0);
}

// ---------- una hoja ----------
async function openChart(id: string, mode: "edit" | "view") {
  const d = await getChart(id);
  if (!d) { ctx.toast("Esa hoja ya no existe.", true); return void showList("hojas"); }
  let doc = d;
  const preview = h("div", { class: "esc-sheet" });
  const errs = h("ul", { class: "esc-errs", "aria-live": "polite" });
  const title = h("h2", { tabindex: "-1" }, doc.title);
  let saveTimer = 0;
  const persist = () => { clearTimeout(saveTimer); saveTimer = window.setTimeout(async () => { doc = await putChart({ ...doc, t: Date.now() }); title.textContent = doc.title; }, 600); };
  cleanup.push(() => { if (saveTimer) { clearTimeout(saveTimer); void putChart({ ...doc, t: Date.now() }); } });
  const draw = () => {
    const c = parseChart(doc.text);
    preview.replaceChildren(renderChart(c, doc, { onShape: (name, idx) => { doc.shapes = { ...doc.shapes, [name]: idx }; persist(); draw(); } }));
    errs.replaceChildren(...c.errors.slice(0, 6).map((e) => h("li", null, h("button", { class: "linkbtn", onclick: () => goLine(e.line) }, `Renglón ${e.line}`), `: ${e.msg}`)));
  };
  const ta = h("textarea", { class: "esc-src", spellcheck: false, autocapitalize: "off", autocomplete: "off", "aria-label": "Texto de la hoja" }) as HTMLTextAreaElement;
  ta.value = doc.text;
  let drawTimer = 0;
  ta.addEventListener("input", () => { doc.text = ta.value; persist(); clearTimeout(drawTimer); drawTimer = window.setTimeout(draw, 160); });
  ta.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    // Enter en un renglón de compases avanza al siguiente compás; un segundo Enter abre renglón nuevo.
    const p = ta.selectionStart, line = ta.value.slice(ta.value.lastIndexOf("\n", p - 1) + 1, p);
    const after = ta.value.slice(p, ta.value.indexOf("\n", p) < 0 ? undefined : ta.value.indexOf("\n", p));
    const isBars = /\|/.test(line) || /^\s*\[[^\]]*\]\s*\S/.test(line);
    if (after.trim() || !isBars) return;
    e.preventDefault();
    if (/\|\s*$/.test(line)) { const cut = line.length - line.replace(/\s*\|\s*$/, "").length; insertAt(ta, "\n", p - cut, p); }
    else insertAt(ta, " | ", p, p);
  });
  const goLine = (n: number) => { const lines = ta.value.split("\n"); const pos = lines.slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(pos, pos + (lines[n - 1]?.length ?? 0)); };
  const helper = h("div", { class: "esc-keys", role: "toolbar", "aria-label": "Símbolos" },
    ...[["|", " | "], ["/", " / "], ["%", " % "], ["𝄆", "||: "], ["𝄇", " :|| "], ["1.", "1. "], ["2.", "2. "], ["[ ]", "\n[Sección] "], ["𝄋", "@segno "], ["𝄌", "@coda "], ["D.S.", "@dsalcoda "], ["Fine", "@fine "], ["“ ”", "\"\" "], ["r4", "r4 "], ["m", "m"], ["7", "7"], ["maj7", "maj7"], ["sus4", "sus4"], ["♭", "b"], ["♯", "#"], ["letra", "\n> "], ["nota", "\n! "]]
      .map(([label, txt]) => h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => { insertAt(ta, txt, ta.selectionStart, ta.selectionEnd); if (txt === "\"\" ") ta.setSelectionRange(ta.selectionStart - 2, ta.selectionStart - 2); } }, label)));
  const help = h("details", { class: "esc-help" }, h("summary", null, "Cómo se escribe una hoja"), helpText());
  const notesBox = notesEditor(doc.notes, (html) => { doc.notes = html; persist(); });
  const editBtn = h("button", { "aria-pressed": mode === "edit", onclick: () => void openChart(doc.id, mode === "edit" ? "view" : "edit") }, mode === "edit" ? "Ver" : "Editar");
  const lockBtn = h("button", { class: "primary", onclick: () => void stage([doc.id], 0) }, "🔒 Tocar");
  const more = h("button", { class: "ibtn", "aria-label": "Más opciones", onclick: () => chartMenu(doc, more) }, icon("dots", 20));
  const header = h("header", { class: "esc-head" }, h("button", { class: "ibtn", "aria-label": "Atrás", onclick: () => void showList("hojas") }, icon("back")), title, h("span", { class: "esc-acts" }, editBtn, lockBtn, more));
  if (mode === "edit") screen(header, h("main", { class: "esc-main esc-edit" }, h("div", { class: "esc-editpane" }, helper, ta, errs, help, notesBox), preview));
  else screen(header, h("main", { class: "esc-main" }, doc.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(doc.notes) }) : null, preview));
  draw();
  if (mode === "edit" && doc.text.length < 60) { ta.focus(); ta.setSelectionRange(ta.value.indexOf(":") + 2, ta.value.indexOf(":") + 2); }
}
function insertAt(ta: HTMLTextAreaElement, txt: string, a: number, b: number) {
  ta.focus();
  ta.setRangeText(txt, a, b, "end");
  ta.dispatchEvent(new Event("input"));
}
function helpText() {
  const rows: [string, string][] = [
    ["Título: El Tigre", "Datos de arriba: Título, Artista, Tono, Tempo, Compás y «Encadenar: sí» (pasa a la siguiente sin pausa)."],
    ["[IN] G | D7 | G |", "Un renglón de compases. «[ ]» abre una sección; cada renglón del texto es un renglón de la hoja."],
    ["G / D7 /", "Varios acordes en un compás, con barras «/» por tiempo."],
    ["%", "Repite el compás anterior."],
    ["||: … :|| x3", "Repetición (sin «x», dos veces)."],
    ["1. D7 :|| 2. G ||", "Casillas de 1.ª y 2.ª vez."],
    ["r8 \"Marimba\"", "Multicompás de 8, con su rótulo. En el escenario, tócalo para contar."],
    ["@segno @coda @fine @ds @dsalcoda @dc", "Saltos y marcas."],
    ["3/4  q=140", "Cambio de compás o de tempo en ese compás."],
    ["\"corte\"", "Texto encima del compás."],
    ["> la | letra", "Letra debajo del renglón anterior, separada por compás."],
    ["! Entra el bajo", "Nota para en vivo de la sección (se ve en amarillo)."],
    ["N.C.", "Sin acorde. También se aceptan acordes en Do Re Mi: «Solm7», «Fa#»."],
  ];
  return h("dl", null, ...rows.flatMap(([a, b]) => [h("dt", null, h("code", null, a)), h("dd", null, b)]));
}
function notesEditor(html: string, onChange: (html: string) => void) {
  const ed = h("div", { class: "esc-notes rich", contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Notas para en vivo", html: cleanHtml(html) });
  let t = 0;
  ed.addEventListener("input", () => { clearTimeout(t); t = window.setTimeout(() => onChange(cleanHtml(ed.innerHTML)), 400); });
  const cmd = (c: string, v?: string) => { ed.focus(); document.execCommand(c, false, v); onChange(cleanHtml(ed.innerHTML)); };
  const bar = h("div", { class: "esc-keys" },
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("bold"), "aria-label": "Negritas" }, h("b", null, "B")),
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("italic"), "aria-label": "Cursivas" }, h("i", null, "I")),
    h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("insertUnorderedList"), "aria-label": "Lista" }, "• Lista"),
    ...[["#f2a33a", "Ámbar"], ["#e5484d", "Rojo"], ["#3e8e47", "Verde"], ["#17181c", "Negro"]].map(([c, n]) =>
      h("button", { type: "button", class: "swatch", style: `--c:${c}`, "aria-label": `Color ${n}`, onpointerdown: (e: Event) => e.preventDefault(), onclick: () => cmd("foreColor", c) })));
  return h("details", { class: "esc-help", open: !!html }, h("summary", null, "Notas para en vivo de la pieza"), bar, ed);
}

// ---------- dibujo de la hoja ----------
interface RenderOpts { onShape?: (name: string, idx: number) => void; onRest?: (bar: Bar, si: number, bi: number) => void; stage?: boolean }
const COLS_MAX = 8;
export function renderChart(c: Chart, doc: ChartDoc, o: RenderOpts = {}): HTMLElement {
  const wrap = h("div", { class: "esc-chart", style: `--z:${zoom()}` });
  wrap.append(h("div", { class: "esc-title" }, h("h1", null, c.meta.title || doc.title), h("p", null, [c.meta.artist, summary(c)].filter(Boolean).join(" · "))));
  const steps = route(c);
  if (steps.length > 1) wrap.append(h("nav", { class: "esc-route", "aria-label": "Ruta de la pieza" }, ...steps.map((s) =>
    s.section == null ? h("span", { class: "jump" }, s.label) :
      h("button", { "data-sec": s.section, onclick: () => wrap.querySelector<HTMLElement>(`[data-section="${s.section}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }) }, s.label, s.times > 1 ? h("small", null, ` ×${s.times}`) : null))));
  const chosen = chordsIn(c).filter((n) => doc.shapes[n] != null);
  if (chosen.length) wrap.append(h("div", { class: "esc-shapes" }, ...chosen.map((n) => {
    const info = parseChord(n)!, sh = guitarShapes(info, sys())[doc.shapes[n]];
    return sh ? h("button", { class: "voicing mini", onclick: () => chordPop(n, doc, o.onShape), "aria-label": `Figura de ${n}` }, h("b", null, n), h("span", { html: sh.svg })) : null;
  })));
  const cols = Math.min(COLS_MAX, Math.max(4, ...c.sections.flatMap((s) => s.rows.map((r) => r.bars.length))));
  c.sections.forEach((s, si) => {
    const sec = h("section", { class: "esc-sec", "data-section": si });
    if (s.name) sec.append(h("div", { class: "esc-sech" }, h("span", { class: "box" }, s.name)));
    for (const n of s.notes) sec.append(h("p", { class: "esc-live" }, n));
    let bi = 0;
    for (const row of s.rows) for (let k = 0; k < row.bars.length; k += cols) {
      const r = h("div", { class: "esc-row4", style: `--cols:${cols}` });
      row.bars.slice(k, k + cols).forEach((b, j, arr) => { r.append(renderBar(b, si, bi, j === arr.length - 1, doc, o)); bi++; });
      sec.append(r);
    }
    wrap.append(sec);
  });
  if (c.errors.length && !o.stage) wrap.append(h("p", { class: "note" }, `${c.errors.length} ${c.errors.length === 1 ? "cosa" : "cosas"} sin entender (ver arriba).`));
  return wrap;
}
function renderBar(b: Bar, si: number, bi: number, last: boolean, doc: ChartDoc, o: RenderOpts): HTMLElement {
  const cls = ["bar", b.repStart && "rs", b.repEnd && "re", (b.double || last) && "end", b.double && "dbl", b.volta && "volta"].filter(Boolean).join(" ");
  const top = h("div", { class: "btop" },
    b.volta ? h("span", { class: "vl" }, b.volta.join(", ") + ".") : null,
    ...b.marks.map((m) => h("span", { class: `mk ${m === "segno" || m === "coda" ? "sym" : ""}` }, MARK_TEXT[m])),
    b.meter ? h("span", { class: "mt" }, b.meter) : null,
    b.tempo ? h("span", { class: "tp" }, `♩=${b.tempo}`) : null,
    b.text ? h("span", { class: "tx" }, b.text) : null);
  const mid = h("div", { class: "bmid" });
  if (b.repStart) mid.append(h("span", { class: "rep l", "aria-label": "Inicio de repetición" }, "𝄆"));
  if (b.rest) {
    const btn = h("button", { class: "mrest", "aria-label": `Multicompás de ${b.rest}${o.onRest ? ": toca para contar" : ""}`, onclick: () => o.onRest?.(b, si, bi) }, h("span", { class: "n" }, String(b.rest)), h("i"));
    mid.append(btn);
  } else if (b.same && !b.items.length) mid.append(h("span", { class: "same", "aria-label": "Igual al compás anterior" }, "𝄎"));
  else {
    // El tamaño depende de cuántos acordes caben; las barras «/» ocupan poco.
    const n = b.items.filter((i) => i.k !== "slash").length, sl = b.items.length - n;
    mid.style.setProperty("--fs", `${Math.round(30 / Math.max(1, n + sl * 0.25))}cqi`);
    for (const it of b.items) {
      if (it.k === "slash") mid.append(h("span", { class: "sl", "aria-hidden": "true" }, "/"));
      else if (it.k === "nc") mid.append(h("span", { class: "nc" }, "N.C."));
      else mid.append(h("button", { class: "ch", onclick: () => chordPop(it.name, doc, o.onShape) }, prettyChord(it.name)));
    }
  }
  if (b.repEnd) mid.append(h("span", { class: "rep r", "aria-label": `Fin de repetición, ${b.repEnd} veces` }, "𝄇", b.repEnd > 2 ? h("small", null, `×${b.repEnd}`) : null));
  return h("div", { class: cls, "data-s": si, "data-b": bi }, top, mid, b.lyric ? h("div", { class: "blyr" }, b.lyric) : null);
}
/** «Bbm7b5» → «B♭m7♭5» (solo para mostrar; el texto guardado no cambia). */
const prettyChord = (n: string) => n.replace(/^([A-G])b/, "$1♭").replace(/^([A-G])#/, "$1♯").replace(/(Do|Re|Mi|Fa|Sol|La|Si)b/, "$1♭").replace(/(Do|Re|Mi|Fa|Sol|La|Si)#/, "$1♯").replace(/([^A-G])b(\d)/g, "$1♭$2").replace(/#(\d)/g, "♯$1").replace(/\/([A-G])b/, "/$1♭").replace(/\/([A-G])#/, "/$1♯");

// ---------- figuras de un acorde ----------
function chordPop(name: string, doc: ChartDoc, onShape?: (name: string, idx: number) => void) {
  const info = parseChord(name);
  if (!info) return;
  document.querySelector(".esc-chordpop")?.remove();
  let inst = (ctx.prefs["esc:inst"] as "guitar" | "bass" | "piano") ?? "guitar";
  const grid = h("div", { class: "esc-shapegrid" });
  const tabs = h("div", { class: "menu-tabs" });
  const draw = () => {
    ctx.prefs["esc:inst"] = inst; ctx.savePrefs();
    tabs.replaceChildren(...([["guitar", "Guitarra"], ["bass", "Bajo"], ["piano", "Piano"]] as const).map(([k, t]) => h("button", { "aria-pressed": inst === k, onclick: () => { inst = k; draw(); } }, t)));
    const shapes: Shape[] = inst === "guitar" ? guitarShapes(info, sys()) : inst === "bass" ? bassShapes(info, sys()) : pianoShapes(info, sys());
    grid.replaceChildren(...shapes.map((s, i) => h("div", { class: `voicing ${inst === "guitar" && doc.shapes[name] === i ? "on" : ""}` },
      h("button", { class: "vplay", "aria-label": `Oír ${s.label}`, onclick: () => strum(s.notes, inst) }, h("span", { html: s.svg }), h("small", null, s.label)),
      inst === "guitar" && onShape ? h("button", { class: "linkbtn", onclick: () => { onShape(name, i); pop.remove(); } }, doc.shapes[name] === i ? "En la hoja ✓" : "Usar en la hoja") : null)));
    if (!shapes.length) grid.append(h("p", { class: "note" }, "No encontré una posición cómoda para ese acorde."));
  };
  const bass = info.bass != null ? ` con ${pcName(info.bass, sys())} en el bajo` : "";
  const pop = h("div", { class: "esc-chordpop", role: "dialog", "aria-label": `Figuras de ${name}` },
    h("div", { class: "esc-chordcard" },
      h("header", null, h("h3", null, prettyChord(name)), h("small", null, `${pcName(info.root, sys())} ${info.type.n.toLowerCase()}${bass} · ${info.type.f}`),
        h("button", { class: "ibtn", "aria-label": "Cerrar", onclick: () => pop.remove() }, icon("close", 20))),
      tabs, grid));
  pop.addEventListener("click", (e) => { if (e.target === pop) pop.remove(); });
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); pop.remove(); } });
  root!.append(pop);
  draw();
  (pop.querySelector(".vplay") as HTMLElement | null)?.focus();
}

// ---------- escenario con candado ----------
async function stage(ids: string[], idx: number) {
  const doc = await getChart(ids[idx]);
  if (!doc) { ctx.toast("Esa hoja ya no existe.", true); return void showList(); }
  const c = parseChart(doc.text);
  let locked = ctx.prefs["esc:locked"] !== false;
  const nextDoc = idx + 1 < ids.length ? await getChart(ids[idx + 1]) : undefined;
  const scroller = h("div", { class: "esc-stage-scroll" });
  const sheet = renderChart(c, doc, { stage: true, onRest: (b, si, bi) => countRest(b, c, si, bi), onShape: (name, i) => { doc.shapes = { ...doc.shapes, [name]: i }; void putChart({ ...doc, t: Date.now() }); } });
  scroller.append(doc.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(doc.notes) }) : "", sheet);
  if (nextDoc) {
    const nc = parseChart(nextDoc.text);
    scroller.append(h("button", { class: "esc-next", onclick: () => void stage(ids, idx + 1) },
      h("small", null, c.meta.attacca ? "Sigue sin pausa" : "Siguiente"), h("b", null, nextDoc.title), h("span", null, summary(nc))));
  } else if (ids.length > 1) scroller.append(h("p", { class: "esc-end" }, "Fin del repertorio"));
  const counter = `${idx + 1} / ${ids.length}`;
  const lockBtn = h("button", { class: "esc-lock", "aria-label": "Candado: mantén presionado para quitarlo" });
  const bar = h("header", { class: "esc-head esc-stagehead" },
    h("button", { class: "ibtn", "aria-label": "Salir del escenario", onclick: () => void (ids.length > 1 ? showList("rep") : openChart(doc.id, "view")) }, icon("back")),
    h("h2", { tabindex: "-1" }, doc.title, ids.length > 1 ? h("small", null, ` ${counter}`) : null),
    h("span", { class: "esc-acts" },
      h("button", { class: "ibtn", "aria-label": "Letra más chica", onclick: () => setZoom(-0.1) }, "A−"),
      h("button", { class: "ibtn", "aria-label": "Letra más grande", onclick: () => setZoom(0.1) }, "A+"),
      idx > 0 ? h("button", { class: "ibtn", "aria-label": "Pieza anterior", onclick: () => void stage(ids, idx - 1) }, icon("prev", 20)) : null,
      nextDoc ? h("button", { class: "ibtn", "aria-label": "Pieza siguiente", onclick: () => void stage(ids, idx + 1) }, icon("next", 20)) : null,
      lockBtn));
  const el = h("div", { class: "esc-stage" }, bar, scroller);
  screen(el);
  const setZoom = (d: number) => { ctx.prefs["esc:zoom"] = Math.round((zoom() + d) * 10) / 10; ctx.savePrefs(); sheet.style.setProperty("--z", String(zoom())); };
  const applyLock = () => {
    el.classList.toggle("locked", locked);
    lockBtn.replaceChildren(locked ? "🔒" : "🔓");
    lockBtn.setAttribute("aria-pressed", String(locked));
    ctx.prefs["esc:locked"] = locked; ctx.savePrefs();
    if (locked) void wake(true); else void wake(false);
  };
  lockBtn.addEventListener("click", () => {
    if (!locked) { locked = true; applyLock(); return; }
    ctx.toast("Mantén presionado el candado para quitarlo.");
  });
  onLongPress(lockBtn, () => { if (locked) { locked = false; applyLock(); ctx.toast("Candado quitado."); } }, 700);
  applyLock();
  // Paso de página: pedal Bluetooth (flechas, AvPág, espacio) o toque en la orilla derecha / izquierda.
  const page = (dir: 1 | -1) => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    if (dir > 0 && scroller.scrollTop >= max - 4) { if (nextDoc) void stage(ids, idx + 1); return; }
    if (dir < 0 && scroller.scrollTop <= 4) { if (idx > 0) void stage(ids, idx - 1); return; }
    scroller.scrollBy({ top: dir * scroller.clientHeight * 0.82, behavior: "smooth" });
  };
  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector(".esc-chordpop, .esc-count")) return;
    if (["ArrowDown", "ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); page(1); }
    else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); page(-1); }
    else if (e.key === "Escape" && !locked) void openChart(doc.id, "view");
  };
  document.addEventListener("keydown", onKey);
  let down: { x: number; y: number; t: number } | null = null;
  scroller.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  scroller.addEventListener("pointerup", (e) => {
    if (!down || !locked) return;
    const moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
    down = null;
    if (moved > 10 || (e.target as HTMLElement).closest("button")) return;
    const r = scroller.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x > 0.7) page(1); else if (x < 0.3) page(-1);
  });
  // Sección en la que vas: se marca en la tira de ruta.
  const io = new IntersectionObserver((ents) => {
    const vis = ents.filter((x) => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (!vis) return;
    const s = (vis.target as HTMLElement).dataset.section;
    sheet.querySelectorAll(".esc-route button").forEach((b) => b.classList.toggle("here", (b as HTMLElement).dataset.sec === s));
  }, { root: scroller, rootMargin: "0px 0px -60% 0px" });
  sheet.querySelectorAll(".esc-sec").forEach((s) => io.observe(s));
  const vis = () => { if (document.visibilityState === "visible" && locked) void wake(true); };
  document.addEventListener("visibilitychange", vis);
  cleanup.push(() => { document.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", vis); io.disconnect(); void wake(false); stopCount(); });
  bar.querySelector("h2")?.focus({ preventScroll: true });
}

let lock: WakeLockSentinel | null = null;
async function wake(on: boolean) {
  try {
    if (on && !lock && "wakeLock" in navigator) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* el navegador no lo permite (sin HTTPS o batería baja) */ }
}

// ---------- contador de multicompás ----------
let countTimer = 0;
function stopCount() { clearInterval(countTimer); countTimer = 0; document.querySelector(".esc-count")?.remove(); }
function countRest(b: Bar, c: Chart, si: number, bi: number) {
  stopCount();
  const total = b.rest ?? 1, { meter, tempo } = meterAt(c, si, bi);
  const [num, den] = meter.split("/").map(Number);
  // En 6/8, 9/8 y 12/8 se cuenta a la negra con puntillo (2, 3 o 4 pulsos por compás).
  const compound = den === 8 && num % 3 === 0 && num > 3;
  const beats = compound ? num / 3 : num || 4, ms = 60000 / (tempo || 100) * (compound ? 1 : 4 / (den || 4));
  let beat = -beats; // un compás de entrada para empezar a la par
  let sound = ctx.prefs["esc:click"] !== false;
  const big = h("b", null, "Prepárate");
  const sub = h("small", null, `${total} compases · ${meter} · ♩=${tempo}${compound ? " (a la negra con puntillo)" : ""}`);
  const snd = h("button", { class: "ghost", onclick: (e: Event) => { e.stopPropagation(); sound = !sound; ctx.prefs["esc:click"] = sound; ctx.savePrefs(); snd.textContent = sound ? "Clic: sí" : "Clic: no"; } }, sound ? "Clic: sí" : "Clic: no");
  const box = h("div", { class: "esc-count", role: "status", "aria-live": "polite", onclick: stopCount },
    h("div", null, h("span", null, b.text || "Multicompás"), big, sub, h("div", { class: "esc-count-acts" }, snd, h("button", { class: "ghost", onclick: stopCount }, "Parar"))));
  root!.append(box);
  countTimer = window.setInterval(() => {
    beat++;
    const inBar = ((beat % beats) + beats) % beats;
    if (sound) click(inBar === 0);
    if (beat < 0) { big.textContent = String(-beat); return; }
    const bar = Math.floor(beat / beats) + 1, left = total - bar + 1;
    if (bar > total) { big.textContent = "¡Entra!"; box.classList.add("go"); navigator.vibrate?.([80, 60, 80]); clearInterval(countTimer); setTimeout(stopCount, 2500); return; }
    big.textContent = `${bar} / ${total}`;
    if (inBar === 0 && left === 4) { box.classList.add("warn"); navigator.vibrate?.(120); sub.textContent = "Faltan 4 compases"; }
  }, ms);
}

// ---------- PDF ----------
function printChart(d: ChartDoc) {
  const c = parseChart(d.text);
  const page = h("div", { class: "esc-print" }, d.notes ? h("div", { class: "esc-notes rich", html: cleanHtml(d.notes) }) : null, renderChart(c, d, { stage: true }));
  document.body.append(page);
  document.body.classList.add("esc-printing");
  const done = () => { page.remove(); document.body.classList.remove("esc-printing"); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  setTimeout(() => { try { print(); } catch { ctx.toast("Este dispositivo no permite imprimir desde la app; usa «Enviar copia».", true); done(); } }, 60);
}

