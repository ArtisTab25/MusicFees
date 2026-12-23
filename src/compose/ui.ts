// Ventanas de la fase 9 (componer: capturar): Escribir cantando y el Cuaderno de ideas.
import "./compose.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { Recorder, downsample } from "./recorder";
import { transcribeHum, normalizeTake, quantize, segmentNotes, pitchTrack, type QNote } from "./hum";
import { listIdeas, putIdea, delIdea, newIdeaId, toPcm, fromPcm, keyText, keySharps, board, writeOps, writeShift, TAGS, type Idea } from "./ideas";
import { harmonize, chartText } from "./harmonize";
import { midiName } from "../score/chords";
import { kindOf, createSong, applyOp, finishScore, type Op } from "../score/model";

function onGone(el: HTMLElement, fn: () => void) {
  const sheet = el.closest(".sheet") ?? el;
  const mo = new MutationObserver(() => { if (!sheet.isConnected || !el.isConnected) { mo.disconnect(); fn(); } });
  mo.observe(document.body, { childList: true, subtree: true });
}
const seg = <T extends string | number>(label: string, opts: [T, string][], cur: T, on: (v: T) => void) => {
  const box = h("div", { class: "menu-tabs", role: "group", "aria-label": label });
  const draw = (v: T) => box.replaceChildren(...opts.map(([k, l]) => h("button", { "aria-pressed": k === v, onclick: () => { on(k); draw(k); } }, l)));
  draw(cur);
  return box;
};
const notesText = (ns: QNote[]) => ns.slice(0, 16).map((n) => midiName(n.midi, "es")).join(" ") + (ns.length > 16 ? " …" : "");

/** Octava para que la melodía quepa en el instrumento de la pista (cuerdas: entre la cuerda al aire más grave y el traste 15 de la aguda). */
function shiftFor(s: Sheets, notes: QNote[]): number {
  const tr = s.c.ed.track;
  if (kindOf(tr) !== "tab") return writeShift(notes);
  const tun = tr.staves[0].tuning, lo = Math.min(...tun) + (tr.staves[0].capo || 0), hi = Math.max(...tun) + 15;
  const ms = notes.map((n) => n.midi).sort((a, b) => a - b), med = ms[ms.length >> 1];
  let sh = 0;
  while (med + sh < lo + 5 && sh < 36) sh += 12;
  while (med + sh > hi - 5 && sh > -36) sh -= 12;
  return sh;
}

// ---------------------------------------------------------------- escribir cantando
/** Grabación abierta: el micrófono de la barra la empieza y la detiene. */
let humNow: { body: HTMLElement; toggle: () => void } | null = null;
/** `start`: abre la ventana (si no está) y empieza a grabar; si ya está grabando, detiene. */
export function humSheet(s: Sheets, start = false) {
  if (start && humNow?.body.isConnected) { humNow.toggle(); return; }
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
  let grid = Number(P["hum:grid"] ?? 0.5), bars = Number(P["hum:bars"] ?? 4);
  const mb = ed.masterBar, num = mb.timeSignatureNumerator, den = mb.timeSignatureDenominator;
  const bpm = Math.round(ed.tempoHere), startBar = ed.cursor.b;
  const beatQ = 4 / den, barQ = num * beatQ;
  const status = h("p", { class: "hm-status", role: "status" }, `Graba ${bars} compases de ${num}/${den} a ${bpm} desde el compás ${startBar + 1}, con un compás de entrada.`);
  const beats = h("div", { class: "hm-beats", "aria-hidden": "true" }, ...Array.from({ length: num }, () => h("span")));
  const meter = h("div", { class: "hm-meter", "aria-hidden": "true" }, h("i"));
  const result = h("div", { class: "hm-result" });
  const recBtn = h("button", { class: "rec" }, icon("mic", 22), "Grabar");
  let rec: Recorder | null = null, raf = 0, auto = 0, opening = false, phones = P["mic:phones"] === true;
  const lightBeat = (b: number, bar: number) => {
    [...beats.children].forEach((el, i) => el.classList.toggle("on", i === b));
    beats.classList.toggle("count", bar < 0);
    status.textContent = bar < 0 ? `Entrada: ${num - b}…` : `Grabando compás ${bar + 1} de ${bars}`;
  };
  const stopRec = () => {
    if (!rec) return;
    cancelAnimationFrame(raf); clearTimeout(auto);
    const take = rec.stop(); rec = null;
    recBtn.replaceChildren(icon("mic", 22), "Grabar de nuevo"); recBtn.classList.remove("on");
    [...beats.children].forEach((el) => el.classList.remove("on"));
    const x = downsample(take.x, take.sr);
    const r = transcribeHum(x, 16000, { bpm, offset: take.offset, grid });
    const notes = r.notes.filter((n) => n.start < bars * barQ);
    if (!notes.length) { status.textContent = "No oí notas claras. Acércate al micrófono y canta o toca una nota a la vez."; result.replaceChildren(); return; }
    const sh = shiftFor(s, notes);
    status.textContent = `Oí ${notes.length} notas · tonalidad probable ${keyText(r.key)}.`;
    const write = h("button", { class: "primary", onclick: () => {
      const tr = ed.score.tracks[ed.cursor.t];
      const ops = writeOps(notes, { t: ed.cursor.t, v: ed.cursor.v, b: startBar, barQ: [barQ], haveBars: tr.staves[0].bars.length, shift: sh });
      ed.commit(ops);
      humSheet(s);
      c.toast(`Escribí ${notes.length} notas desde el compás ${startBar + 1}. Deshacer lo quita.`);
    } }, `Escribir en «${ed.track.name}»`);
    const listen = h("button", { class: "ghost", onclick: () => playPcm(x, 16000) }, "Escuchar lo grabado");
    result.replaceChildren(...([
      h("p", { class: "hm-notes" }, notesText(notes.map((n) => ({ ...n, midi: n.midi + sh })))),
      sh ? h("p", { class: "note" }, `Se escribe ${Math.abs(sh / 12)} octava${Math.abs(sh) > 12 ? "s" : ""} ${sh > 0 ? "arriba" : "abajo"} para que quepa en ${ed.track.name}.`) : null,
      h("div", { class: "inline" }, write, listen),
      h("p", { class: "note" }, "Reemplaza lo que haya en esos compases de la voz actual. Si falta lugar, se agregan compases al final.")] as (HTMLElement | null)[]).filter(Boolean) as HTMLElement[]);
  };
  recBtn.onclick = async () => {
    if (opening) return;
    if (rec) { stopRec(); return; }
    result.replaceChildren();
    const r = new Recorder(); opening = true;
    try { await r.open(); } catch { c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; } finally { opening = false; }
    if (!body.isConnected) { r.stop(); return; } // se cerró mientras se pedía el permiso
    rec = r;
    recBtn.replaceChildren(icon("close", 22), "Detener"); recBtn.classList.add("on");
    const { endAt } = rec.click(bpm, num, 1, bars, lightBeat, !phones);
    const tick = () => { if (!rec) return; (meter.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, rec.level * 3)})`; raf = requestAnimationFrame(tick); };
    tick();
    auto = window.setTimeout(stopRec, Math.max(0, (endAt - rec.now) * 1000 + 400));
  };
  // Primero grabar y el resultado; los ajustes, abajo.
  const body = h("div", { class: "hm" },
    h("div", { class: "hm-stage" }, beats, meter, recBtn), status, result,
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Compases"), seg("Compases a grabar", [[2, "2"], [4, "4"], [8, "8"], [16, "16"]], bars, (v) => { bars = v; P["hum:bars"] = v; c.savePrefs(); status.textContent = `Graba ${bars} compases de ${num}/${den} a ${bpm} desde el compás ${startBar + 1}, con un compás de entrada.`; })),
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Ritmo más fino"), seg("Rejilla", [[1, "Negras"], [0.5, "Corcheas"], [0.25, "Semicorcheas"]], grid, (v) => { grid = v; P["hum:grid"] = v; c.savePrefs(); })),
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Clic mientras grabas"), seg("Clic mientras grabas", [["no", "Solo la entrada"], ["si", "Todo, con audífonos"]], phones ? "si" : "no", (v) => { phones = v === "si"; P["mic:phones"] = phones; c.savePrefs(); })),
    h("p", { class: "note" }, "Canta, silba o toca una frase de una nota a la vez. Se escribe en la pista con el ritmo ajustado al compás."));
  s.panel("Escribir cantando", "dock", body);
  s.onCursor(() => { if (!rec && !result.childElementCount) humSheet(s); });
  humNow = { body, toggle: () => recBtn.click() };
  if (start) recBtn.click();
  onGone(body, () => { if (rec) { rec.stop(); rec = null; } });
}

let playing: { src: AudioBufferSourceNode; ac: AudioContext } | null = null;
function playPcm(x: Float32Array, sr: number, loop = false, onEnd?: () => void) {
  stopPcm();
  const ac = new AudioContext(), buf = ac.createBuffer(1, x.length, sr);
  buf.copyToChannel(new Float32Array(x), 0);
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = loop; src.connect(ac.destination);
  src.onended = () => { if (playing?.src === src) { playing = null; void ac.close(); onEnd?.(); } };
  src.start(); playing = { src, ac };
}
function stopPcm() { if (playing) { try { playing.src.stop(); } catch { /* ya terminó */ } void playing.ac.close(); playing = null; } }

// ---------------------------------------------------------------- cuaderno de ideas
export async function cuadernoSheet(s: Sheets, openChart: (text: string, title: string) => Promise<void>) {
  const c = s.c, P = c.prefs as Record<string, unknown>;
  let ideas = await listIdeas().catch(() => [] as Idea[]);
  let filter = "", view: "lista" | "tablero" = (P["idea:view"] as "lista" | "tablero") ?? "lista";
  let clickOn = P["idea:click"] === true, clickBpm = Number(P["idea:bpm"] ?? 90);
  let rec: Recorder | null = null, started = 0, timer = 0, playingId = "";
  const list = h("div", { class: "id-list" });
  const time = h("span", { class: "id-time", "aria-live": "off" }, "0:00");
  const meter = h("div", { class: "hm-meter", "aria-hidden": "true" }, h("i"));
  const recBtn = h("button", { class: "rec big", "aria-label": "Grabar una idea" }, icon("mic", 30), h("span", null, "Grabar idea"));
  const bpmIn = h("input", { id: "id-bpm", type: "number", min: 40, max: 240, value: clickBpm, inputmode: "numeric" }) as HTMLInputElement;
  bpmIn.onchange = () => { clickBpm = Math.max(40, Math.min(240, +bpmIn.value || 90)); P["idea:bpm"] = clickBpm; c.savePrefs(); };
  const clickChk = h("input", { id: "id-click", type: "checkbox", checked: clickOn, onchange: (e: Event) => { clickOn = (e.target as HTMLInputElement).checked; P["idea:click"] = clickOn; c.savePrefs(); bpmField.hidden = !clickOn; } }) as HTMLInputElement;
  const bpmField = h("div", { class: "field", hidden: !clickOn }, h("label", { for: "id-bpm" }, "Tempo del clic"), bpmIn);

  const save = async (take: { x: Float32Array; sr: number; offset: number; secs: number }) => {
    const x = downsample(take.x, take.sr);
    const r = clickOn ? transcribeHum(x, 16000, { bpm: clickBpm, offset: take.offset }) : transcribeHum(x, 16000);
    const n = ideas.length + 1;
    const idea: Idea = {
      id: newIdeaId(), t: Date.now(), title: `Idea ${n}`, tags: [], pcm: toPcm(x), sr: 16000, secs: x.length / 16000,
      bpm: r.bpm, offset: r.offset, key: { pc: r.key.pc, minor: r.key.minor }, notes: r.notes, grid: 0.5, clicked: clickOn,
    };
    await putIdea(idea);
    ideas = [idea, ...ideas];
    c.toast(r.notes.length ? `Guardada: ${keyText(idea.key)}, ${idea.bpm} pulsos, ${r.notes.length} notas.` : "Guardada. No oí notas claras: queda el audio.");
    draw();
  };
  const stopRec = async () => {
    if (!rec) return;
    clearInterval(timer);
    const take = rec.stop(); rec = null;
    recBtn.classList.remove("on"); recBtn.replaceChildren(icon("mic", 30), h("span", null, "Grabar idea"));
    if (take.secs < 0.6) { c.toast("Muy corta: no se guardó."); return; }
    await save(take);
  };
  recBtn.onclick = async () => {
    if (rec) { void stopRec(); return; }
    stopPcm(); playingId = "";
    rec = new Recorder();
    try { await rec.open(); } catch { rec = null; c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; }
    if (clickOn) rec.click(clickBpm, 4, 1, 0, undefined, P["mic:phones"] !== true);
    started = Date.now();
    recBtn.classList.add("on"); recBtn.replaceChildren(icon("close", 30), h("span", null, "Detener y guardar"));
    timer = window.setInterval(() => {
      const t = Math.floor((Date.now() - started) / 1000);
      time.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
      if (rec) (meter.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, rec.level * 3)})`;
      if (t >= 300) void stopRec(); // cinco minutos como máximo por idea
    }, 100);
  };

  // Una idea → canción nueva (con su tempo y tonalidad), pista abierta o hoja del Escenario.
  const toSong = async (i: Idea) => {
    if (!i.notes.length) { c.toast("Esta idea no tiene notas para escribir."); return; }
    const bars = Math.max(1, Math.ceil(i.notes.reduce((m, n) => Math.max(m, n.start + n.len), 0) / 4));
    const score = createSong("idea", bars, i.title);
    const ops: Op[] = [
      { k: "barProp", b: 0, prop: "tempo", val: i.bpm } as Op,
      { k: "barProp", b: 0, prop: "key", val: keySharps(i.key) } as Op,
      ...writeOps(i.notes, { t: 0, v: 0, b: 0, barQ: [4], haveBars: bars, shift: writeShift(i.notes) }),
    ];
    for (const op of ops) applyOp(score, op);
    finishScore(score);
    s.close();
    await c.addSong(score);
    c.toast(`«${i.title}» ya es una canción: ${keyText(i.key)}, ${i.bpm} pulsos.`);
  };
  const toTrack = (i: Idea) => {
    const ed = c.ed;
    if (!c.songId) { c.toast("Abre primero la canción donde quieres la idea."); return; }
    const mb = ed.masterBar, barQ = mb.timeSignatureNumerator * (4 / mb.timeSignatureDenominator);
    const ns = i.notes;
    const ops = writeOps(ns, { t: ed.cursor.t, v: ed.cursor.v, b: ed.cursor.b, barQ: [barQ], haveBars: ed.track.staves[0].bars.length, shift: shiftFor(s, ns) });
    ed.commit(ops); s.close();
    c.toast(`«${i.title}» quedó en «${ed.track.name}» desde el compás ${ed.cursor.b + 1}. Deshacer la quita.`);
  };
  const toChart = async (i: Idea) => {
    if (!i.notes.length) { c.toast("Esta idea no tiene notas para sacar acordes."); return; }
    const chords = harmonize(i.notes, i.key, [4]);
    await openChart(chartText({ title: i.title, key: i.key, bpm: i.bpm, ts: "4/4", chords }), i.title);
  };
  const retime = async (i: Idea, bpm: number) => {
    // Cambiar el tempo de una idea libre: se vuelve a cuantizar con el tempo que diga el músico.
    const raw = segmentNotes(pitchTrack(normalizeTake(fromPcm(i.pcm)), i.sr));
    const first = raw[0]?.t ?? 0;
    const upd = { ...i, bpm, offset: first, notes: quantize(raw, bpm, first, i.grid) };
    await putIdea(upd); ideas = ideas.map((x) => (x.id === i.id ? upd : x)); draw();
  };

  const card = (i: Idea) => {
    const on = playingId === i.id;
    const play = h("button", { class: "ibtn", "aria-label": on ? `Detener ${i.title}` : `Escuchar ${i.title} en bucle`, onclick: () => {
      if (on) { stopPcm(); playingId = ""; draw(); return; }
      playingId = i.id; playPcm(fromPcm(i.pcm), i.sr, true); draw();
    } }, icon(on ? "pause" : "play", 20));
    const tags = h("div", { class: "id-tags", role: "group", "aria-label": `Etiquetas de ${i.title}` }, ...TAGS.map((t) => h("button", { "aria-pressed": i.tags.includes(t), onclick: async () => {
      const upd = { ...i, tags: i.tags.includes(t) ? i.tags.filter((x) => x !== t) : [...i.tags, t] };
      await putIdea(upd); ideas = ideas.map((x) => (x.id === i.id ? upd : x)); draw();
    } }, t)));
    const more = h("details", { class: "id-more" }, h("summary", null, "Convertir y más"),
      h("div", { class: "inline" },
        h("button", { class: "ghost", onclick: () => void toSong(i) }, "Canción nueva"),
        h("button", { class: "ghost", onclick: () => toTrack(i) }, "A la pista abierta"),
        h("button", { class: "ghost", onclick: () => void toChart(i) }, "Hoja del Escenario")),
      i.clicked ? null : h("div", { class: "field" }, h("label", { for: `bpm-${i.id}` }, "Tempo (se adivinó)"),
        h("input", { id: `bpm-${i.id}`, type: "number", min: 40, max: 240, value: i.bpm, onchange: (e: Event) => void retime(i, Math.max(40, Math.min(240, +(e.target as HTMLInputElement).value || i.bpm))) })),
      h("div", { class: "inline" },
        h("button", { class: "ghost", onclick: async () => { const t = prompt("Nombre de la idea", i.title); if (t?.trim()) { const upd = { ...i, title: t.trim().slice(0, 80) }; await putIdea(upd); ideas = ideas.map((x) => (x.id === i.id ? upd : x)); draw(); } } }, "Renombrar"),
        h("button", { class: "ghost", onclick: async () => { const t = prompt("Nota o lugar", i.note ?? ""); if (t !== null) { const upd = { ...i, note: t.trim().slice(0, 200) }; await putIdea(upd); ideas = ideas.map((x) => (x.id === i.id ? upd : x)); draw(); } } }, "Nota"),
        h("button", { class: "ghost danger", onclick: async () => { if (confirm(`¿Borrar «${i.title}»? Se pierde la grabación.`)) { if (on) stopPcm(); await delIdea(i.id); ideas = ideas.filter((x) => x.id !== i.id); draw(); } } }, "Borrar")));
    const when = new Date(i.t).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
    return h("article", { class: `id-card${on ? " on" : ""}` },
      h("div", { class: "id-head" }, play, h("div", { class: "id-main" }, h("b", null, i.title),
        h("span", null, `${keyText(i.key)} · ${i.bpm} pulsos${i.clicked ? "" : " (aprox.)"} · ${Math.round(i.secs)} s · ${when}`),
        i.notes.length ? h("span", { class: "id-notes" }, notesText(i.notes)) : null,
        i.note ? h("span", { class: "id-note" }, i.note) : null)),
      tags, more);
  };
  const filters = h("div", { class: "menu-tabs id-filter", role: "group", "aria-label": "Ver ideas" });
  const draw = () => {
    filters.replaceChildren(
      ...([["lista", "Lista"], ["tablero", "Tablero por tonalidad"]] as const).map(([v, l]) => h("button", { "aria-pressed": view === v, onclick: () => { view = v; P["idea:view"] = v; c.savePrefs(); draw(); } }, l)),
      h("select", { "aria-label": "Filtrar por etiqueta", onchange: (e: Event) => { filter = (e.target as HTMLSelectElement).value; draw(); } },
        h("option", { value: "" }, "Todas las etiquetas"), ...TAGS.map((t) => h("option", { value: t, selected: filter === t }, t))));
    const shown = filter ? ideas.filter((i) => i.tags.includes(filter)) : ideas;
    if (!shown.length) { list.replaceChildren(h("p", { class: "note" }, ideas.length ? "Ninguna idea con esa etiqueta." : "Aún no hay ideas. Toca «Grabar idea» y canta, silba o toca lo que se te ocurra: se guarda con su tonalidad y su tempo.")); return; }
    if (view === "lista") list.replaceChildren(...shown.map(card));
    else list.replaceChildren(...board(shown).map((g) => h("section", { class: "id-col" }, h("h3", null, `${g.label} · ${g.ideas.length}`), ...g.ideas.map(card))));
  };
  draw();
  const body = h("div", { class: "id" },
    h("div", { class: "id-rec" }, recBtn, h("div", { class: "id-live" }, time, meter)),
    h("label", { class: "check" }, clickChk, " Grabar con clic (el tempo queda exacto)"), bpmField,
    h("p", { class: "note" }, "Las ideas se guardan solo en este dispositivo."),
    filters, list);
  s.panel("Cuaderno de ideas", "full", body);
  onGone(body, () => { if (rec) void stopRec(); stopPcm(); });
}
