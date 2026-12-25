// Pantallas de la fase 14: la tarjeta de un compás (acordes, letra, frases y grabar), ligar una hoja vieja, la bandeja
// de lo grabado en vivo, los ensayos y la hoja de cada músico. La vista (view.ts) presta sus piezas en `Ui`.
import "../../compose/compose.css";
import { h, icon } from "../../ui/dom";
import { onGone, playPcm, seg, stopPcm } from "../../compose/ui";
import { levelBar } from "../../audio/nivelUi";
import { Recorder } from "../../compose/recorder";
import { bajar } from "../../compose/oido";
import { openMic, setMicKind, type Mic } from "../../audio/mic";
import { findTempo, phase, type Heard } from "../../compose/captura";
import { barTicks, listen, toHits, type Heard1, type What } from "../../compose/escribir";
import { fromPcm, toPcm } from "../../compose/ideas";
import { barIds, barOfId, kindOf } from "../../score/model";
import { parseChord } from "./chart";
import { nextIdeas, swaps, why } from "../../ideas/armonia";
import { around, keyNear, live as harmonyNow, melodyAt } from "../../ideas/vivo";
import { LEVEL, hear, myStyle, readMix } from "../../ideas/ideasUi";
import type * as at from "@coderline/alphatab";
import { barsOf, meterAt, parseChart, transposeChord } from "./chart";
import { barsLinked, flatBars, phrasesOf, readChords, songFromChart, writtenChords, type Keep, type PhraseRef, type PhraseView } from "./live";
import { compare, defaultView, derive, isLinked, linkChart, linkedSheet, setBarChords, setLink, songBar, targets, tempoAt, writePhrase, type SongPort } from "./link";
import { delEnsayo, delIdea, ensayos, EnsayoRec, ideas, putEnsayo, putIdea, type Ensayo, type Idea } from "./bandeja";
import { getChart, putChart, type ChartDoc } from "./store";

type Score = at.model.Score;
export interface Ui {
  port: SongPort; prefs: Record<string, unknown>; savePrefs: () => void; toast: (m: string, err?: boolean) => void;
  root: () => HTMLElement; setOverlay: (f: (() => void) | null) => void;
  go: (s: () => unknown) => void; swap: (s: () => unknown) => void; back: () => void;
  screen: (...k: (HTMLElement | null)[]) => void; head: (t: string, ...r: (HTMLElement | null)[]) => HTMLElement;
  openChart: (id: string) => void; clock: (s: number) => string;
}
const WHAT: [What, string][] = [["melodia", "Melodía"], ["acordes", "Acordes"], ["bajo", "Bajo"], ["ritmo", "Ritmo"], ["percu", "Percusión"], ["cifrado", "Solo cifrado"]];
const VIEW: [PhraseView, string][] = [["tab", "Tablatura"], ["staff", "Pentagrama"], ["rhythm", "Ritmo"]];
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Tarjeta encima de la pantalla; Atrás la cierra. */
function card(U: Ui, title: string, sub: string, body: HTMLElement, onClose?: () => void) {
  document.querySelector(".esc-chordpop")?.remove();
  const close = () => { if (!pop.isConnected) return; pop.remove(); U.setOverlay(null); stopPcm(); onClose?.(); };
  const pop = h("div", { class: "esc-chordpop", role: "dialog", "aria-modal": "true", "aria-label": title }, h("div", { class: "esc-chordcard esc-barcard" },
    h("header", null, h("h3", { tabindex: "-1" }, title), h("small", null, sub), h("button", { class: "ibtn", "aria-label": "Cerrar", onclick: close }, icon("close", 20))), body));
  pop.addEventListener("click", (e) => { if (e.target === pop) close(); });
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  U.root().append(pop); U.setOverlay(close); (pop.querySelector("h3") as HTMLElement).focus();
  return { close };
}
/** La hoja con su canción: si es libre, se crea la canción con sus acordes y quedan ligadas. */
async function ensureLinked(U: Ui, d: ChartDoc): Promise<ChartDoc> {
  if (isLinked(d)) return d;
  const id = await U.port.create(songFromChart(d.text)), r = await linkChart(U.port, { ...d, link: undefined }, id);
  U.toast(`Se creó la canción «${r.title}» con los acordes de esta hoja. Desde ahora van juntas.`);
  return r;
}

// ---------- un compás ----------
/** `k`: número de compás dentro de la hoja (0 = el primero). `after` recibe la hoja ya cambiada al cerrar. */
export async function barCard(U: Ui, d0: ChartDoc, k: number, after: (d: ChartDoc) => void) {
  let doc = d0, dirty = false; const body = h("div", { class: "hm" }, h("p", { class: "note" }, "Abriendo…"));
  const c = parseChart(doc.text), [si, bi] = flatBars(c)[k] ?? [0, 0], mt = meterAt(c, si, bi);
  let recording: (() => void) | null = null;
  const pop = card(U, `Compás ${k + 1}`, [c.sections[si]?.name, mt.meter].filter(Boolean).join(" · "), body, () => { recording?.(); if (dirty) after(doc); });
  const up = (d: ChartDoc) => { doc = d; dirty = true; };
  const sc = isLinked(doc) ? await U.port.read(doc.link.song).catch(() => null) : null;
  if (!body.isConnected) return;
  if (isLinked(doc) && !sc) { body.replaceChildren(h("p", null, "No pude leer la canción de esta hoja. La hoja se sigue viendo y tocando; para cambiarla hace falta abrir su canción."), h("button", { onclick: pop.close }, "Cerrar")); return; }
  if (isLinked(doc) && doc.link.pin) { body.replaceChildren(h("p", null, "Esta hoja está fijada para la tocada, así que no cambia. Suéltala desde ⋯ → «Soltar para la tocada» y podrás editarla."), h("button", { onclick: pop.close }, "Cerrar")); return; }
  const semis = doc.transpose ?? 0, tr = (n: string, s: number) => transposeChord(n, s);

  // Acordes, letra y rótulo
  const edit = () => {
    if (!isLinked(doc) || !sc) return null;
    const id = doc.link.ids[k], b = barOfId(sc, id), l = b < 0 ? [] : writtenChords(sc).get(b) ?? [], kp: Keep = doc.link.keep?.[id] ?? {}, bar = barsOf(c.sections[si])[bi];
    const shown = kp.cell && bar?.items.some((i) => i.k === "hold" || i.k === "rest" || (i.k === "chord" && i.hit)) ? kp.cell : chordText(l, sc, b);
    const ch = h("input", { id: "bc-ch", type: "text", autocapitalize: "off", autocomplete: "off", spellcheck: false, value: shown.split(" ").map((x) => (/^[A-Z]/.test(x) && x !== "N.C." ? tr(x.replace(/!$/, ""), semis) + (x.endsWith("!") ? "!" : "") : x)).join(" "), placeholder: "Am F" }) as HTMLInputElement;
    const ly = h("input", { id: "bc-ly", type: "text", value: kp.lyric ?? "" }) as HTMLInputElement, tx = h("input", { id: "bc-tx", type: "text", value: kp.text ?? "" }) as HTMLInputElement;
    const err = h("p", { class: "progress err", role: "alert" });
    const save = h("button", { class: "primary", onclick: async () => {
      const txt = ch.value.trim().replace(/\s+/g, " "), list = readChords(txt, mt.meter); err.textContent = "";
      if (!list) { err.textContent = "No reconozco algún acorde. Escríbelos separados por espacios, por ejemplo: Am F o G / / D7."; ch.focus(); return; }
      save.disabled = true;
      try {
        const cell = /[!_~]|N\.?C\.?/i.test(txt) ? txt.split(" ").map((x) => (/^[A-Z]/.test(x) && !/^N\.?C/i.test(x) ? tr(x.replace(/!$/, ""), -semis) + (x.endsWith("!") ? "!" : "") : x)).join(" ") : undefined;
        const kn: Keep = { ...(ly.value.trim() ? { lyric: ly.value.trim() } : {}), ...(tx.value.trim() ? { text: tx.value.trim() } : {}), ...(cell ? { cell } : {}), ...(kp.rest && !list.length ? { rest: kp.rest } : {}) };
        const keep = { ...doc.link!.keep }; if (Object.keys(kn).length) keep[id] = kn; else delete keep[id];
        const next = { ...doc, link: { ...doc.link!, keep } };
        up(ch.value !== ch.defaultValue ? await setBarChords(U.port, next, k, list.map((x) => ({ q: x.q, name: tr(x.name, -semis) }))) : await setLink(U.port, next, {}));
        pop.close();
      } catch (e) { err.textContent = msg(e); save.disabled = false; }
    } }, "Guardar compás");
    return h("div", { class: "bc-edit" }, h("div", { class: "field" }, h("label", { for: "bc-ch" }, "Acordes"), ch), h("div", { class: "field" }, h("label", { for: "bc-ly" }, "Letra"), ly), h("div", { class: "field" }, h("label", { for: "bc-tx" }, "Rótulo"), tx), err, save, h("p", { class: "note" }, "Los acordes se escriben también en la canción."));
  };

  /** La postura encima de la hoja: no la vuelve a dibujar ni detiene lo que suena. */
  const postura = async (names: string[], at: string) => { try { await (await import("../../ideas/ideasUi")).ver({ prefs: U.prefs, savePrefs: U.savePrefs, toast: U.toast } as Parameters<typeof import("../../ideas/ideasUi")["ver"]>[0], `Compás ${k + 1}`, names, Math.max(0, names.indexOf(at))); } catch { U.toast("No se pudo abrir el visor: revisa tu conexión.", true); } };
  /** Acordes de este compás, en el tono en que se ve la hoja. */
  const mine = () => (barsOf(c.sections[si])[bi]?.items ?? []).flatMap((i) => (i.k === "chord" && parseChord(i.name) ? [tr(i.name, semis)] : []));

  // Frases de la canción
  const frases = () => {
    if (!isLinked(doc) || !sc) return null;
    const id = doc.link.ids[k], b = barOfId(sc, id), here = phrasesOf(sc, doc.link).filter((p) => barsLinked(sc, p.a, p.n).includes(id));
    let t = Math.max(0, sc.tracks.findIndex((x) => b >= 0 && x.staves[0].bars[b]?.voices[0]?.beats.some((y) => y.notes.length))), n = 1, view = defaultView(sc.tracks[t]);
    const viewBox = h("div"), drawView = () => viewBox.replaceChildren(seg("Cómo se ve", VIEW.filter(([v]) => v !== "tab" || kindOf(sc.tracks[t]) === "tab"), view, (v) => { view = v; }));
    const sel = h("select", { id: "bc-tr", onchange: () => { t = Number(sel.value); view = defaultView(sc.tracks[t]); drawView(); } }, ...sc.tracks.map((x) => h("option", { value: x.index, selected: x.index === t }, x.name))) as HTMLSelectElement; drawView();
    const change = async (list: PhraseRef[], hide?: string[]) => { try { up(await setLink(U.port, doc, { phrases: list, ...(hide ? { hide } : {}) }, sc)); draw(); } catch (e) { U.toast(msg(e), true); } };
    return h("div", { class: "bc-sec" }, here.length ? null : h("p", { class: "note" }, "Aún no hay frases en este compás."),
      ...here.map((p) => h("div", { class: "bc-row" }, h("span", null, h("b", null, p.label || p.tn), h("small", null, `${p.n} ${p.n === 1 ? "compás" : "compases"}`)),
        p.auto ? null : seg(`Cómo se ve ${p.tn}`, VIEW.filter(([v]) => v !== "tab" || kindOf(sc.tracks[p.t] ?? sc.tracks[0]) === "tab"), p.view, (v) => void change(doc.link!.phrases.map((x) => (x.id === p.id ? { ...x, view: v } : x)))),
        h("button", { class: "ghost", onclick: () => void (p.auto ? change(doc.link!.phrases, [...(doc.link!.hide ?? []), p.id]) : change(doc.link!.phrases.filter((x) => x.id !== p.id))) }, "Quitar de la hoja"))),
      h("details", { open: !here.length }, h("summary", null, "Mostrar lo que toca una pista"),
        h("div", { class: "field" }, h("label", { for: "bc-tr" }, "Pista"), sel), seg("Cuántos compases", [[1, "1"], [2, "2"], [4, "4"], [8, "8"]], n, (v) => { n = v; }), viewBox,
        h("button", { onclick: () => void change([...doc.link!.phrases, { id: `fr-${crypto.randomUUID()}`, t, tn: sc.tracks[t].name, a: id, n: Math.min(n, sc.masterBars.length - b), view }]) }, "Mostrar en la hoja")));
  };

  // Ideas: por qué suena así y qué otro acorde le queda, en el tono en que se ve la hoja
  const ideas16 = () => {
    if (!isLinked(doc) || !sc) return null;
    const b = barOfId(sc, doc.link.ids[k]), box = h("div", { class: "bc-sec" }, h("p", { class: "note" }, "Pensando…")), mix = readMix(U.prefs);
    void (async () => {
      const st = await myStyle(), l0 = harmonyNow(sc, Date.now()), k0 = keyNear(sc, l0, b), key = { pc: (k0.pc + semis + 24) % 12, minor: k0.minor }, a = around(l0, b, 0), T = (x: { name: string } | null) => (x ? tr(x.name, semis) : null), here = a.now?.b === b ? a.now : null, prev = here ? a.prev : a.now;
      const mel = melodyAt(sc, b)?.map((_, i, w) => w[(i - semis + 24) % 12]) ?? null, bpmNow = c.meta.tempo || 100;
      const put = async (name: string) => { try { const cur = (writtenChords(sc).get(b) ?? []).map((x) => ({ q: x.q, name: x.name })), to = tr(name, -semis); up(await setBarChords(U.port, doc, k, here && cur.length ? cur.map((x) => (Math.abs(x.q - here.q) < 0.05 ? { ...x, name: to } : x)) : [{ q: 0, name: to }])); pop.close(); } catch (e) { U.toast(msg(e), true); } };
      const row = (name: string, sub: string, text: string) => h("article", { class: "id-card" }, h("div", { class: "tl-head" }, h("b", null, name), h("small", null, sub)), h("p", null, text), h("div", { class: "inline" }, h("button", { class: "ghost", "aria-label": `Oír ${name}`, onclick: () => void hear([T(prev), name, T(a.next)].filter((x): x is string => !!x), bpmNow) }, "Oír"), h("button", { class: "ghost", "aria-label": `Ver ${name} en 3D`, onclick: () => void postura([T(prev), name].filter((x): x is string => !!x), name) }, "3D"), h("button", { "aria-label": `Poner ${name}`, onclick: () => void put(name) }, "Poner")));
      const next = nextIdeas({ prev: T(prev), key, mix, song: l0.moves, style: st, melody: mel }), w = here ? why(T(here)!, key, T(a.next), T(prev)) : null, sw = here ? swaps(T(here)!, key, T(a.next), mel) : [];
      if (!box.isConnected) return;
      box.replaceChildren(...[w ? h("div", { class: "id-why" }, h("p", { class: "id-fn" }, `${T(here)} · ${w.roman}${w.fn ? ` · ${w.fn}` : ""}`), ...w.lines.map((x) => h("p", null, x))) : null, sw.length ? h("h4", null, `En lugar de ${T(here)}`) : null, ...sw.slice(0, 4).map((x) => row(x.name, why(x.name, key).roman, x.why)), h("h4", null, prev ? `Después de ${T(prev)}` : "Para empezar"), ...next.map((x) => row(x.name, `${x.roman} · ${LEVEL[x.level]}`, x.why))].filter((x): x is HTMLDivElement => !!x));
    })();
    return box;
  };

  // Grabar aquí
  const grabar = () => {
    let what: What = (U.prefs["cap:que"] as What) ?? "melodia", n = Number(U.prefs["esc:rec"] ?? 2), rec: Recorder | null = null, timer = 0;
    const [num, den] = mt.meter.split("/").map(Number), beats = h("div", { class: "hm-beats", "aria-hidden": "true" }, ...Array.from({ length: num }, () => h("span")));
    const status = h("p", { class: "hm-status", role: "status" }), out = h("div", { class: "inline" }), dest = h("select", { id: "bc-dest" }) as HTMLSelectElement, destF = h("div", { class: "field" }, h("label", { for: "bc-dest" }, "Se escribe en"), dest);
    const drawDest = () => { destF.hidden = !sc || what === "cifrado"; if (!sc) return; const b = barOfId(sc, doc.link!.ids[k]), x = targets(sc, doc, b, n, what); dest.replaceChildren(h("option", { value: -1, selected: x.pick < 0 }, what === "ritmo" ? "Pista nueva «Golpes»" : what === "percu" ? "Pista nueva «Percusión»" : "Pista nueva «Frases»"), ...x.list.map((y) => h("option", { value: y.t, selected: y.t === x.pick }, y.empty ? y.name : `${y.name} (reemplaza lo que hay)`))); };
    const btn = h("button", { class: "rec" }, icon("mic", 22), "Grabar aquí");
    const say = (t: string) => { status.textContent = t; };
    const bpm = () => { const base = sc ? tempoAt(sc, Math.max(0, barOfId(sc, doc.link!.ids[k]))) : mt.tempo; return Math.round(base * (doc.bpm ? doc.bpm / (c.meta.tempo || 100) : 1)); };
    const idle = () => say(`${n} ${n === 1 ? "compás" : "compases"} de ${mt.meter} a ${bpm()}, con un compás de entrada.`);
    const stop = () => {
      if (!rec) return; clearTimeout(timer); const take = rec.stop(); rec = null; recording = null; btn.classList.remove("on"); btn.replaceChildren(icon("mic", 22), "Grabar otra vez");
      if (body.isConnected) void write(take);
    };
    const write = async (take: { x: Float32Array; sr: number; offset: number }) => {
      const q = 60 / bpm(), len = n * (num * 4 / den) * q, before = doc; btn.disabled = true; say("Escuchando…"); const x = await bajar(take.x, take.sr);
      try {
        let heard = await listen(x, 16000, what, (p) => say(`Escuchando… ${Math.round(p)} %`), U.prefs.mlBackend as string | undefined);
        heard = shift(heard.filter((y) => y.s < take.offset + len - 0.05 && y.e > take.offset - 0.1), -semis);
        const hs = toHits({ heard, what }); if (!hs.length) throw new Error("No oí notas claras. La barra de nivel debe llegar a verde cuando tocas.");
        const kk: Heard1 = { heard, bpm: bpm(), offset: take.offset + phase(hs, bpm(), take.offset), free: false, meter: null, fine: "auto", oct: 0, what };
        const linked = await ensureLinked(U, doc), r = await writePhrase(U.port, linked, linked.link!.ids[k], n, kk, sc ? Number(dest.value) : -1);
        up(r.doc); say(`${r.said}. Ya está en la hoja y en la canción.`);
        out.replaceChildren(h("button", { class: "primary", onclick: pop.close }, "Listo"),
          h("button", { class: "ghost", onclick: async () => { try { const s2 = U.port.undo(); up(await setLink(U.port, isLinked(before) ? before : linked, {}, s2)); out.replaceChildren(); say("Quitado de la hoja y de la canción."); } catch (e) { U.toast(msg(e), true); } } }, "Deshacer"),
          h("button", { class: "ghost", onclick: () => playPcm(x, 16000) }, "Escuchar"));
      } catch (e) { say(msg(e)); out.replaceChildren(h("button", { class: "ghost", onclick: () => playPcm(x, 16000) }, "Escuchar la toma")); }
      btn.disabled = false;
    };
    btn.onclick = async () => {
      if (rec) { stop(); return; }
      stopPcm(); out.replaceChildren(); setMicKind(what === "melodia" ? "voz" : what); btn.disabled = true;
      const r = new Recorder(); try { await r.open(); } catch { U.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; } finally { btn.disabled = false; }
      if (!body.isConnected) { r.stop(); return; }
      rec = r; recording = () => { clearTimeout(timer); rec?.stop(); rec = null; }; btn.classList.add("on"); btn.replaceChildren(icon("close", 22), "Detener");
      const { endAt } = r.click((bpm() * den) / 4, num, 1, n, (b, bar) => { [...beats.children].forEach((e, i) => e.classList.toggle("on", i === b)); beats.classList.toggle("count", bar < 0); say(bar < 0 ? `Entrada: ${num - b}…` : `Grabando compás ${bar + 1} de ${n}`); }, U.prefs["mic:phones"] !== true);
      timer = window.setTimeout(stop, Math.max(0, (endAt - r.now) * 1000 + 400));
    };
    idle(); drawDest();
    return h("div", { class: "bc-sec" }, isLinked(doc) ? null : h("p", { class: "note" }, "Esta hoja aún no tiene canción. Al grabar se crea una con estos acordes y quedan ligadas."),
      seg("Qué grabas", WHAT, what, (v) => { what = v; U.prefs["cap:que"] = v; drawDest(); }), seg("Cuántos compases", [[1, "1"], [2, "2"], [4, "4"], [8, "8"]], n, (v) => { n = v; U.prefs["esc:rec"] = v; idle(); drawDest(); }), destF, beats, btn, status, out, levelBar({ compact: true, idle: "Al grabar, aquí ves si te oigo bien." }));
  };
  // Una cosa a la vez: en el teléfono todo junto no cabe.
  type Tab = "a" | "g" | "f" | "i"; let tab: Tab = isLinked(doc) ? ((U.prefs["esc:card"] as Tab) ?? "a") : "g";
  const part = h("div"), draw = () => { recording?.(); recording = null; part.replaceChildren(...[tab === "a" ? edit() : tab === "f" ? frases() : tab === "i" ? ideas16() : grabar()].filter((x): x is HTMLDivElement => !!x)); };
  const names = mine(); body.replaceChildren(...(names.length ? [h("button", { class: "ghost bc-3d", onclick: () => void postura(names, names[0]) }, `Ver ${names.join(", ")} en 3D`)] : []), ...(isLinked(doc) ? [seg<Tab>("Qué quieres hacer", [["a", "Acordes y letra"], ["g", "Grabar"], ["f", "Frases"], ["i", "Ideas"]], tab, (v) => { tab = v; U.prefs["esc:card"] = v; draw(); })] : []), part); draw();
}
const shift = (l: Heard[], d: number) => (d ? l.map((x) => ({ ...x, p: x.p + d })) : l);
/** Los acordes de un compás como se escriben: «Am F», o con barras si no caen parejos. */
function chordText(l: { q: number; name: string }[], sc: Score, b: number): string {
  if (!l.length) return "";
  const mb = sc.masterBars[b], L = (mb.timeSignatureNumerator * 4) / mb.timeSignatureDenominator, n = l.length;
  if (l.every((x, i) => Math.abs(x.q - (i * L) / n) < 0.1)) return l.map((x) => x.name).join(" ");
  const N = mb.timeSignatureNumerator, s = Array.from({ length: N }, () => "/"); for (const x of l) s[Math.min(N - 1, Math.round((x.q / L) * N))] = x.name; return s.join(" ");
}

// ---------- ligar una hoja que ya existía ----------
export async function linkScreen(U: Ui, d: ChartDoc, song: string) {
  const body = h("main", { class: "esc-main" }, h("p", { class: "note" }, "Comparando la hoja con la canción…")); U.screen(U.head("Ligar con su canción"), body);
  const sc = await U.port.read(song).catch(() => null);
  if (!sc) { body.replaceChildren(h("p", null, "No pude leer esa canción. Revisa tu conexión o si todavía existe.")); return; }
  const { bars, count } = compare(d, sc), mine = new Set<number>(), none = !writtenChords(sc).size;
  if (none) bars.forEach((x) => mine.add(x.b)); else bars.filter((x) => x.song === "—").forEach((x) => mine.add(x.b));
  const list = h("div", { class: "esc-diff" }), go = h("button", { class: "primary" }, "Ligar"), sum = h("p", { class: "note", "aria-live": "polite" });
  const tally = () => { sum.textContent = mine.size ? `${mine.size} ${mine.size === 1 ? "compás pasa" : "compases pasan"} de tu hoja a la canción.` : "La canción no cambia."; };
  const draw = () => { list.replaceChildren(...bars.map((x) => h("div", { class: "esc-diffrow" }, h("b", null, `Compás ${x.b + 1}`), seg(`Compás ${x.b + 1}`, [["m", `Hoja: ${x.mine}`], ["s", `Canción: ${x.song}`]], mine.has(x.b) ? "m" : "s", (v) => { if (v === "m") mine.add(x.b); else mine.delete(x.b); tally(); })))); tally(); };
  go.onclick = async () => { go.disabled = true; try { const r = await linkChart(U.port, d, song, bars.filter((x) => mine.has(x.b))); U.toast("Listo. La hoja sigue a la canción: lo que cambies en una se ve en la otra."); U.back(); U.swap(() => U.openChart(r.id)); } catch (e) { U.toast(msg(e), true); go.disabled = false; } };
  draw();
  body.replaceChildren(h("p", null, `«${d.title}» y la canción «${sc.title || "Sin título"}» `, bars.length ? `tienen acordes distintos en ${bars.length} ${bars.length === 1 ? "compás" : "compases"}. Elige cuál se queda en cada uno.` : "tienen los mismos acordes."),
    ...(count[0] !== count[1] ? [h("p", { class: "esc-warn" }, `La hoja mide ${count[0]} compases y la canción ${count[1]}. Al ligarlas manda la forma de la canción${count[0] > count[1] ? `: los últimos ${count[0] - count[1]} compases de la hoja dejan de verse` : ""}.`)] : []),
    ...(bars.length > 1 ? [h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => { bars.forEach((x) => mine.add(x.b)); draw(); } }, "Todo de la hoja"), h("button", { class: "ghost", onclick: () => { mine.clear(); draw(); } }, "Todo de la canción"))] : []),
    list, sum, h("div", { class: "inline" }, go, h("button", { class: "ghost", onclick: U.back }, "Dejarla libre")),
    h("p", { class: "note" }, "Tu letra, notas, rótulos y trazos se conservan. Si no te gusta, en ⋯ puedes regresar a la hoja como estaba."));
}

/** Hoja para un músico: su pista escrita bajo los acordes. */
export async function musicianScreen(U: Ui, song: string) {
  const body = h("main", { class: "esc-main" }, h("p", { class: "note" }, "Abriendo la canción…")); U.screen(U.head("Hoja para un músico"), body);
  const sc = await U.port.read(song).catch(() => null); if (!sc) { body.replaceChildren(h("p", null, "No pude leer esa canción.")); return; }
  body.replaceChildren(h("p", null, "Elige la pista. Su hoja lleva los acordes y, donde toca, sus notas."), h("div", { class: "esc-list" }, ...sc.tracks.map((t) => h("div", { class: "esc-row" }, h("button", { class: "esc-row-main", onclick: async () => {
    try { const r = await linkedSheet(sc, song, t.name); U.back(); U.go(() => U.openChart(r.id)); } catch (e) { U.toast(msg(e), true); }
  } }, h("b", null, t.name), h("small", null, kindOf(t) === "tab" ? "Tablatura" : kindOf(t) === "drums" ? "Ritmo" : "Pentagrama"))))));
}

// ---------- idea al vuelo → bandeja ----------
let quick: { r: Recorder; d: ChartDoc; k: number; pos: { at: number; bpm: number } | null; t0: number; timer: number } | null = null;
export const quickOn = () => !!quick;
/** `pos`: si la hoja está sonando, el compás actual y cuándo empezó (reloj de la página). */
export async function quickStart(U: Ui, d: ChartDoc, k: number, pos: () => { k: number; at: number; bpm: number } | null, onAuto: () => void): Promise<boolean> {
  const r = new Recorder(); try { await r.open(); } catch { U.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return false; }
  const p = pos(), t0 = performance.now(); quick = { r, d, k: p?.k ?? k, pos: p ? { at: (p.at - t0) / 1000 + r.lag, bpm: p.bpm } : null, t0, timer: window.setTimeout(onAuto, 180_000) }; return true;
}
export async function quickStop(U: Ui): Promise<Idea | null> {
  const x = quick; quick = null; if (!x) return null; clearTimeout(x.timer);
  const take = x.r.stop(), pcm = await bajar(take.x, take.sr); if (take.secs < 0.6) return null;
  const link = isLinked(x.d) ? x.d.link : null, c = parseChart(x.d.text), [s, b] = flatBars(c)[x.k] ?? [0, 0];
  const i: Idea = { id: `idea-${crypto.randomUUID()}`, t: Date.now(), chart: x.d.id, title: x.d.title, song: link?.song ?? "", bar: link ? link.ids[x.k] : x.k, n: x.k + 1, bpm: x.pos?.bpm ?? meterAt(c, s, b).tempo, offset: x.pos?.at ?? null, pcm: toPcm(pcm), sr: 16000, secs: pcm.length / 16000 };
  try { await putIdea(i); return i; } catch { U.toast("No cupo la grabación en este dispositivo.", true); return null; }
}
export async function trayScreen(U: Ui) {
  const list = h("div", { class: "esc-list" }); U.screen(U.head("Bandeja"), h("main", { class: "esc-main" }, h("p", null, "Lo que grabaste al vuelo. Nada entra a tus canciones hasta que tú lo escribas."), list));
  const draw = async () => {
    const all = await ideas().catch(() => [] as Idea[]);
    list.replaceChildren(...(all.length ? all.map((x) => ideaRow(U, x, () => void draw())) : [h("p", { class: "note" }, "La bandeja está vacía. En el escenario, toca ● para grabar una idea sin soltar el instrumento ni quitar el candado.")]));
  };
  await draw(); onGone(list, stopPcm);
}
function ideaRow(U: Ui, x: Idea, redraw: () => void) {
  let what: What = (U.prefs["cap:que"] as What) ?? "melodia"; const status = h("p", { class: "hm-status", role: "status" }), out = h("div", { class: "inline" });
  const bar = h("input", { type: "number", min: 1, value: x.n, inputmode: "numeric", "aria-label": "Desde el compás", class: "esc-num" }) as HTMLInputElement;
  const go = h("button", { class: "primary", onclick: async () => {
    go.disabled = true; status.textContent = "Escuchando…"; out.replaceChildren();
    try {
      const d = await getChart(x.chart); if (!d) throw new Error("La hoja donde la grabaste ya no existe. Puedes escucharla y volver a tocarla en otra.");
      if (d.link?.pin) throw new Error("Esa hoja está fijada para la tocada. Suéltala primero.");
      const heard = shift(await listen(fromPcm(x.pcm), x.sr, what, (p) => { status.textContent = `Escuchando… ${Math.round(p)} %`; }, U.prefs.mlBackend as string | undefined), -(d.transpose ?? 0)), hs = toHits({ heard, what });
      if (!hs.length) throw new Error("No oí notas claras en esa toma.");
      const linked = await ensureLinked(U, d), sc = await U.port.read(linked.link!.song); if (!sc) throw new Error("No pude leer la canción de esa hoja.");
      const k = Math.max(0, Math.min(linked.link!.ids.length - 1, Number(bar.value) - 1)), b = Number(bar.value) === x.n && x.song ? barOfId(sc, x.bar) : songBar(sc, linked, k), id = b < 0 ? linked.link!.ids[k] : barIds(sc)[b], at0 = Math.max(0, barOfId(sc, id));
      const tp = x.offset != null ? { bpm: x.bpm, offset: x.offset } : findTempo(hs); if (x.offset != null) tp.offset += phase(hs, tp.bpm, tp.offset);
      const mb = sc.masterBars[at0], L = (barTicks(mb.timeSignatureNumerator, mb.timeSignatureDenominator) / 960) * (60 / tp.bpm), n = Math.max(1, Math.min(32, Math.ceil((hs[hs.length - 1].s - tp.offset) / L + 0.02)));
      const r = await writePhrase(U.port, linked, id, n, { heard, bpm: tp.bpm, offset: tp.offset, free: false, meter: null, fine: "auto", oct: 0, what }, targets(sc, linked, at0, n, what).pick);
      status.textContent = `${r.said}, desde el compás ${at0 + 1}.`;
      out.replaceChildren(h("button", { onclick: () => U.go(() => U.openChart(r.doc.id)) }, "Ver la hoja"), h("button", { class: "ghost", onclick: async () => { try { await setLink(U.port, linked, {}, U.port.undo()); status.textContent = "Quitado. La idea sigue en la bandeja."; out.replaceChildren(); go.disabled = false; } catch (e) { U.toast(msg(e), true); } } }, "Deshacer"),
        h("button", { class: "ghost", onclick: async () => { await delIdea(x.id); redraw(); } }, "Sacar de la bandeja"));
      return;
    } catch (e) { status.textContent = msg(e); }
    go.disabled = false;
  } }, "Escribir en la canción");
  return h("div", { class: "esc-idea" }, h("div", { class: "bc-row" }, h("button", { class: "ibtn", "aria-label": `Escuchar la idea de ${x.title}`, onclick: () => playPcm(fromPcm(x.pcm), x.sr) }, icon("play", 20)),
    h("span", null, h("b", null, x.title), h("small", null, `${Math.round(x.secs)} s · ${new Date(x.t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}`)),
    h("button", { class: "ibtn", "aria-label": "Descartar la idea", onclick: async () => { if (confirm("¿Descartar esta grabación? No se puede recuperar.")) { await delIdea(x.id); redraw(); } } }, icon("trash", 18))),
    seg("Qué tocaste", WHAT, what, (v) => { what = v; }), h("div", { class: "inline" }, h("label", { class: "inline" }, "Desde el compás ", bar), go), status, out);
}
// ---------- ensayos ----------
let live: { rec: EnsayoRec; mic: Mic } | null = null;
export const ensayo = () => live?.rec ?? null;
export async function ensayoStart(U: Ui, title: string, set?: string): Promise<EnsayoRec | null> {
  try { setMicKind("ensayo"); const mic = await openMic(); live = { mic, rec: new EnsayoRec(mic.stream, title, set) }; return live.rec; }
  catch { U.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return null; }
}
export async function ensayoStop(U: Ui): Promise<Ensayo | null> {
  const l = live; live = null; if (!l) return null;
  try { return await l.rec.stop(); } catch { U.toast("No cupo el ensayo en este dispositivo.", true); return null; } finally { l.mic.close(); }
}
export async function ensayosScreen(U: Ui) {
  const list = h("div", { class: "esc-list" }), urls: string[] = []; U.screen(U.head("Ensayos"), h("main", { class: "esc-main" }, h("p", null, "Se guardan solo en este dispositivo y entran en el respaldo .zip."), list));
  const all = await ensayos().catch(() => [] as Ensayo[]);
  if (!all.length) list.replaceChildren(h("p", { class: "note" }, "Aún no hay ensayos. En el escenario: ⋯ → «Grabar el ensayo»."));
  for (const x of all) {
    const url = URL.createObjectURL(x.blob); urls.push(url);
    const au = h("audio", { controls: true, preload: "metadata", src: url }) as HTMLAudioElement;
    // El audio recién grabado no dice cuánto dura: se le pide el final una vez para poder brincar a las marcas.
    au.addEventListener("loadedmetadata", () => { if (!isFinite(au.duration)) { au.addEventListener("timeupdate", () => { au.currentTime = 0; }, { once: true }); au.currentTime = 1e7; } }, { once: true });
    const jump = (s: number) => { au.currentTime = s; void au.play(); };
    const notes = h("div", { class: "esc-ennotes" }), inp = h("input", { type: "text", "aria-label": "Comentario en este momento", placeholder: "El bajo entra tarde" }) as HTMLInputElement;
    const drawNotes = () => notes.replaceChildren(...x.notes.sort((a, b) => a.s - b.s).map((n) => h("div", { class: "bc-row" }, h("button", { class: "ghost", onclick: () => jump(n.s) }, U.clock(n.s)), h("span", null, n.text), h("button", { class: "ibtn", "aria-label": "Borrar comentario", onclick: async () => { x.notes = x.notes.filter((y) => y !== n); await putEnsayo(x); drawNotes(); } }, icon("close", 16)))));
    const add = async () => { const t = inp.value.trim(); if (!t) { inp.focus(); return; } x.notes.push({ s: Math.round(au.currentTime * 10) / 10, text: t.slice(0, 300) }); await putEnsayo(x); inp.value = ""; drawNotes(); };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }); drawNotes();
    const row = h("div", { class: "esc-idea" }, h("div", { class: "bc-row" }, h("span", null, h("b", null, x.title), h("small", null, `${U.clock(x.secs)} · ${new Date(x.t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })} · ${x.blob.size > 1e6 ? `${(x.blob.size / 1048576).toFixed(1)} MB` : `${Math.ceil(x.blob.size / 1024)} KB`}`)),
      h("a", { class: "btnlike", href: url, download: `${x.title.replace(/[^\p{L}\p{N} ._-]/gu, "")} ${new Date(x.t).toISOString().slice(0, 10)}.${/mp4/.test(x.blob.type) ? "m4a" : /ogg/.test(x.blob.type) ? "ogg" : "webm"}` }, "Descargar"),
      h("button", { class: "ibtn", "aria-label": `Borrar el ensayo ${x.title}`, onclick: async () => { if (confirm("¿Borrar este ensayo? No se puede recuperar.")) { au.pause(); await delEnsayo(x.id); row.remove(); } } }, icon("trash", 18))),
      au, x.marks.length ? h("div", { class: "esc-marks" }, ...x.marks.map((m) => h("button", { onclick: () => jump(m.s) }, h("b", null, U.clock(m.s)), ` ${m.label}`))) : null, notes, h("div", { class: "inline" }, inp, h("button", { onclick: () => void add() }, "Comentar aquí")));
    list.append(row);
  }
  onGone(list, () => urls.forEach((u) => URL.revokeObjectURL(u)));
}
/** Fija o suelta una hoja; al soltarla se pone al día con su canción. */
export async function setPin(U: Ui, d: ChartDoc, pin: boolean): Promise<ChartDoc> {
  if (!isLinked(d) || !!d.link.pin === pin) return d;
  const sc = await U.port.read(d.link.song).catch(() => null), fresh = sc ? derive({ ...d, link: { ...d.link, pin: undefined } }, sc).doc : d;
  return putChart({ ...fresh, link: { ...fresh.link!, pin: pin || undefined }, t: Date.now() });
}
