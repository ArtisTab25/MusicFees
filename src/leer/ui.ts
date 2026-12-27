// «Leer hoja o tablatura»: eliges capturas, fotos o un PDF, revisas renglón por renglón con el original a la vista, y sale una
// canción de composición con su hoja en vivo ligada.
import "./leer.css";
import { filePick, h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { barIds } from "../score/model";
import type { Gray } from "./imagen";
import { fromText, readFiles, type Leido } from "./archivos";
import { build, layout, type Opts } from "./cancion";
import { joinPages, KINDS, SURE, type Kind, type Row } from "./texto";

const METERS = ["4/4", "3/4", "2/4", "6/8", "12/8"];
export function leerSheet(s: Sheets, given?: File[]) {
  const status = h("p", { class: "note", role: "status" }), root = h("div", { class: "lr" });
  const run = async (fs: File[]) => {
    if (!fs.length) return; box.toggleAttribute("inert", true); status.textContent = "Preparando el lector…";
    try {
      const { engine, rest } = await import("./ocr"); let first = true, got: Leido[];
      try { got = await readFiles(fs, async () => { if (first) { status.textContent = "Preparando el lector (la primera vez baja 9 MB)…"; first = false; } return engine(); }, (m) => { status.textContent = m; }, (s.c.prefs as Record<string, unknown>)["leer:aprende"] !== false); } finally { rest(); }
      if (!root.isConnected) return; finish(got);
    } catch (e) { status.textContent = `No pude leerlo: ${(e as Error).message || "revisa tu conexión"}`; } finally { box.removeAttribute("inert"); }
  };
  const finish = (got: Leido[]) => {
    const rows = got.flatMap((g) => g.rows), n = rows.filter((r) => r.kind === "acordes" || r.kind === "tab").length;
    const mano = got.flatMap((g) => (g.mano ? [g.mano] : [])); if (mano.length) { const otras = got.length - mano.length; void Promise.all([import("./manoUi"), import("./mano/memoria")]).then(([m, k]) => { m.reviewMano(s, mano, k.panel(s.c.prefs as Record<string, unknown>, () => s.c.savePrefs())); if (otras) s.c.toast(`${otras === 1 ? "Una página no traía" : `${otras} páginas no traían`} pentagramas y no se usó.`); }); return; }
    if (got.some((g) => g.staves >= 3) && n < 4) { status.textContent = "Vi los pentagramas, pero no acordes escritos arriba. Por ahora leo los acordes, los compases y las repeticiones; las notas dentro del pentagrama todavía no."; return; }
    if (!rows.some((r) => r.kind !== "nada")) { status.textContent = "No encontré texto en esa imagen. Prueba con una más nítida o con más luz."; return; }
    review(s, got, joinPages(got.map((g) => g.rows)));
  };
  const input = h("input", { type: "file", accept: "image/*,.pdf,.txt,application/pdf,text/plain", multiple: true }) as HTMLInputElement; input.onchange = () => { const l = [...(input.files ?? [])]; input.value = ""; void run(l); };
  const area = h("textarea", { class: "lr-paste", id: "lr-t", spellcheck: "false", placeholder: "G        C\nLetra con sus acordes arriba…\n\ne|--0--2--3--|\nB|-----------|" }) as HTMLTextAreaElement;
  const paste = h("details", null, h("summary", null, "Pegar texto"), h("label", { for: "lr-t", class: "sr-only" }, "Texto con acordes o tablatura"), area, h("button", { class: "ghost", onclick: () => { if (area.value.trim()) finish([fromText(area.value)]); } }, "Usar este texto"));
  const box = h("div", { class: "lr-in" }, h("p", null, "Capturas, fotos o PDF: letra con acordes, tablaturas de guiones, u hojas de pentagrama escritas a mano con los acordes arriba. Si la canción viene en varias capturas, elígelas juntas y en orden."), filePick(input, "Elegir imágenes o PDF"), h("p", { class: "note" }, "Se lee en este equipo: tus imágenes no se suben a ningún lado."));
  box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("over"); }); box.addEventListener("dragleave", () => box.classList.remove("over")); box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("over"); void run([...(e.dataTransfer?.files ?? [])]); });
  const clip = (e: ClipboardEvent) => { if (!root.isConnected) { removeEventListener("paste", clip); return; } const l = [...(e.clipboardData?.files ?? [])]; if (l.length) { e.preventDefault(); void run(l); } }; addEventListener("paste", clip);
  root.append(box, status, paste); s.panel("Leer hoja o tablatura", "full", root); if (given?.length) void run(given);
}

/** Recorte del original, para comparar. */
function cut(g: Gray, y0: number, y1: number): HTMLCanvasElement {
  const p = 5, a = Math.max(0, Math.floor(y0) - p), z = Math.min(g.h, Math.ceil(y1) + p), cv = h("canvas", { "aria-hidden": "true" }) as HTMLCanvasElement; let x0 = g.w, x1 = 0; for (let y = a; y < z; y += 2) for (let x = 0; x < g.w; x += 2) if (g.d[y * g.w + x] < 140) { if (x < x0) x0 = x; if (x > x1) x1 = x; } x0 = Math.max(0, x0 - 8); x1 = Math.min(g.w, Math.max(x1 + 10, x0 + g.w * 0.55));
  cv.width = x1 - x0; cv.height = Math.max(1, z - a); const x = cv.getContext("2d")!, im = x.createImageData(cv.width, cv.height); for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const v = g.d[(j + a) * g.w + i + x0], o = (j * cv.width + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); return cv;
}

function review(s: Sheets, got: Leido[], j: { rows: Row[]; cut: number }) {
  const c = s.c, rows = j.rows.map((r) => ({ ...r })), P = c.prefs as Record<string, unknown>, o: Opts = { meter: "4/4", tempo: 100, per: 1, strum: P["leer:strum"] !== false }, sum = h("p", { class: "note", role: "status" }), list = h("div", { class: "lr-list" });
  const field = (label: string, el: HTMLElement) => h("label", null, label, el), kindOf = (k: Kind) => rows.find((r) => r.kind === k);
  const title = h("input", { type: "text", maxlength: 120, value: kindOf("titulo")?.text ?? "" }) as HTMLInputElement, artist = h("input", { type: "text", maxlength: 120, value: kindOf("artista")?.text ?? "" }) as HTMLInputElement, tempo = h("input", { type: "number", min: 30, max: 260, value: 100, inputmode: "numeric" }) as HTMLInputElement;
  const meter = h("select", null, METERS.map((m) => h("option", { value: m }, m))) as HTMLSelectElement, per = h("select", null, ([["1", "Un compás"], ["0.5", "Medio compás"], ["2", "Dos compases"]] as const).map(([v, t]) => h("option", { value: v }, t))) as HTMLSelectElement, strum = h("input", { type: "checkbox", checked: o.strum }) as HTMLInputElement;
  const opts = (): Opts => ({ title: title.value.trim(), artist: artist.value.trim(), meter: meter.value, tempo: Math.min(260, Math.max(30, Number(tempo.value) || 100)), per: Number(per.value) as Opts["per"], strum: strum.checked });
  const count = () => {
    const d = layout(rows, opts()), n = rows.filter((r) => r.kind !== "nada" && r.conf < SURE).length, notes = d.tabs.reduce((a, t) => a + t.evs.reduce((b, e) => b + e.ns.length, 0), 0);
    sum.textContent = [`${d.bars.length} ${d.bars.length === 1 ? "compás" : "compases"}`, d.tabs.length ? `${d.tabs.length} ${d.tabs.length === 1 ? "tablatura" : "tablaturas"} con ${notes} notas` : "", n ? `${n} ${n === 1 ? "renglón dudoso" : "renglones dudosos"}, en ámbar` : "sin dudas", d.bad ? `${d.bad} renglones de tablatura sin entender` : "", j.cut ? `quité ${j.cut} renglones repetidos entre capturas` : ""].filter(Boolean).join(" · ") + "."; make.disabled = !d.bars.length;
  };
  // Las cuerdas de una tablatura se revisan juntas, y cada renglón de acordes con su letra.
  const groups: Row[][] = []; for (const r of rows) { const g = groups[groups.length - 1], last = g?.[g.length - 1]; if (r.kind === "tab" && last?.kind === "tab" && last.page === r.page && (r.y0 === undefined || last.y1 === undefined || r.y0 - last.y1 < (last.y1 - (last.y0 ?? 0)) * 0.8) && g.length < 8) g.push(r); else if (r.kind === "letra" && g?.length === 1 && g[0].kind === "acordes" && g[0].page === r.page && (r.y0 === undefined || r.y0 - (g[0].y1 ?? 0) < (r.y1! - r.y0) * 2.5)) g.push(r); else groups.push([r]); }
  const card = (g: Row[]): HTMLElement => {
    const r0 = g[0], tab = r0.kind === "tab" && g.length > 1, img = got[r0.page ?? -1]?.img, el = h("div", { class: "lr-row" }), note = h("small", null, "Compáralo con el original."), doubt = (x: Row) => x.kind !== "nada" && x.conf < SURE;
    const paint = () => { el.className = `lr-row t-${r0.kind}${g.some(doubt) ? " duda" : ""}${g.every((x) => x.kind === "nada") ? " off" : ""}`; note.hidden = !g.some(doubt); };
    const redo = () => { const n = card(g); el.replaceWith(n); count(); };
    const pick = (l: Row[]) => { const sel = h("select", { "aria-label": "Qué es este renglón" }, KINDS.map(([k, t]) => h("option", { value: k, selected: k === l[0].kind }, t))) as HTMLSelectElement; sel.onchange = () => { const k = sel.value as Kind; for (const x of l) { x.kind = k; x.conf = 100; } if (k === "titulo") title.value = l[0].text.trim(); if (k === "artista") artist.value = l[0].text.trim(); redo(); }; return sel; };
    if (img && r0.y0 !== undefined) el.append(cut(img, Math.min(...g.map((x) => x.y0!)), Math.max(...g.map((x) => x.y1!))));
    if (tab) {
      const area = h("textarea", { rows: g.length, spellcheck: "false", wrap: "off", "aria-label": "Tablatura" }) as HTMLTextAreaElement, sel = pick(g); area.value = g.map((x) => x.text).join("\n"); sel.style.gridColumn = "2";
      area.oninput = () => { const at = rows.indexOf(g[0]), next = area.value.split("\n").filter((x) => x.trim()).map((t, i) => ({ ...(g[i] ?? g[g.length - 1]), text: t, conf: 100 })); if (next.length) { rows.splice(at, g.length, ...next); g.splice(0, g.length, ...next); } paint(); count(); };
      el.append(area, sel);
    } else for (const r of g) {
      const inp = h("input", { type: "text", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-label": "Texto del renglón", value: r.text }) as HTMLInputElement; if (r.kind === "acordes") inp.classList.add("cifra");
      inp.oninput = () => { r.text = inp.value; r.conf = 100; paint(); count(); }; el.append(inp, pick([r]));
    }
    el.append(note); paint(); return el;
  };
  const make = h("button", { class: "primary", onclick: () => void go() }, "Pasar a composición") as HTMLButtonElement;
  const next = h("button", { class: "ghost", onclick: () => { const l = [...list.querySelectorAll<HTMLElement>(".duda")], e = l.find((x) => x !== document.activeElement?.closest(".lr-row") && (!document.activeElement?.closest(".duda") || !!(document.activeElement.closest(".duda")!.compareDocumentPosition(x) & 4))) ?? l[0]; if (!e) { c.toast("No quedan renglones dudosos."); return; } e.scrollIntoView({ block: "center" }); e.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true }); } }, "Siguiente duda");
  for (const e of [meter, per, strum, title, artist, tempo]) e.onchange = () => { P["leer:strum"] = strum.checked; c.savePrefs(); count(); };
  const go = async () => {
    make.disabled = true;
    try {
      const op = opts(), r = build(rows, op); s.close(); await c.importScore(r.score); const id = c.songId, sc = c.ed.score; if (!id) throw new Error("no se guardó la canción");
      // La hoja en vivo, ligada: la letra bajo su compás, las tablaturas como frases y las notas de cómo se toca.
      let live = false; try {
        const [{ linkedSheet, setLink }, { autoPhrases }, { putChart }] = await Promise.all([import("../modules/escenario/link"), import("../modules/escenario/live"), import("../modules/escenario/store")]), ids = barIds(sc), keep: Record<string, { lyric: string }> = {}; r.leida.bars.forEach((b, i) => { if (b.words) keep[ids[i]] = { lyric: b.words }; });
        const d = await setLink(s.songPort(), await linkedSheet(sc, id), { keep, phrases: r.tabTracks.flatMap((t) => autoPhrases(sc, t).map((p) => ({ ...p, auto: undefined, label: sc.tracks[t].name }))) }, sc); if (r.leida.notes.length) await putChart({ ...d, notes: r.leida.notes.map((n) => n.replace(/[&<>]/g, (x) => `&#${x.charCodeAt(0)};`)).join("<br>") }); live = true;
      } catch { /* la canción ya quedó; la hoja se puede hacer después */ }
      const guess = r.guess[0]; if (guess) { const amber = (r.guess.flatMap((g) => Array.from({ length: g.z - g.a + 1 }, (_, k) => g.a + k).flatMap((b) => (sc.tracks[g.t].staves[0].bars[b]?.voices[0].beats ?? []).flatMap((x, i) => (x.notes.length ? [{ t: g.t, v: 0, b, i }] : [])))));
        // La partitura recién abierta tarda en dibujarse: cuando está, se va a la tablatura y se marca su ritmo.
        c.ed.selectTrack(guess.t); const first = sc.tracks[guess.t].staves[0].bars[guess.a].voices[0].beats[0];
        let n = 0; const wait = () => { if (c.ed.score !== sc) return; if (!c.engine.bounds?.findBeats(first)?.length && n++ < 40) { setTimeout(wait, 150); return; } c.setDoubts(amber); c.ed.setCursor({ t: guess.t, b: guess.a, v: 0, i: 0 }); }; setTimeout(wait, 250); }
      listo(s, r.guess, live);
    } catch (e) { make.disabled = false; c.toast(`No pude armar la canción: ${(e as Error).message}`, true); }
  };
  const view = h("div", { class: "lr" }, h("div", { class: "lr-set" }, field("Título", title), field("Artista", artist), field("Compás", meter), field("Cada acorde dura", per), field("Tempo", tempo), h("label", { class: "check" }, strum, "Que suenen los acordes")), sum, list, h("div", { class: "lr-end" }, make, next));
  list.append(...groups.map(card)); s.panel("Revisar lo que leí", "full", view); count();
}
/** Lo que sigue, ya con la canción abierta. */
function listo(s: Sheets, guess: { t: number; a: number; z: number }[], live: boolean) {
  const g = guess[0]; if (!g && !live) { s.c.toast("Canción lista en composición."); return; }
  s.panel("Canción lista", "dock", h("div", { class: "lr" },
    h("p", null, g ? "Los trastes salen como estaban escritos. El ritmo es una propuesta: una tablatura de texto no lo dice, así que esas notas quedan en ámbar." : "Quedó en composición, con su hoja en vivo ligada: lo que cambies aquí se ve allá."),
    h("div", { class: "inline" }, g ? h("button", { class: "primary", onclick: () => void import("./ritmoUi").then((m) => m.ritmoSheet(s, g)) }, "Marcar el ritmo") : null, live ? h("button", { class: g ? "ghost" : "primary", onclick: () => { s.close(); void s.escenario({ fromSong: true }); } }, "Ver la hoja en vivo") : null, h("button", { class: "ghost", onclick: () => s.close() }, "Seguir en composición"))));
}
