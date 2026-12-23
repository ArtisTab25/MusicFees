// Micrófono de la hoja (fase 13): tocas una frase y queda escrita desde el cursor. Tres formas de trabajar:
// una toma (con clic o libre), capas en bucle, y escucha continua («lo que acabo de tocar»).
import "./compose.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { Recorder, downsample } from "./recorder";
import { pitchTrack, segmentNotes, normalizeTake, keyOfHum } from "./hum";
import { clean, dynamics, findMeter, findTempo, fitRhythm, fromHum, fuse, hits, phase, strikes, writeBars, type Fine, type Heard, type Hit, type MeterGuess, type QHit } from "./captura";
import { chordSpans } from "./cifrar";
import { keyText, toPcm, fromPcm } from "./ideas";
import { delToma, putToma, tomasOf, type Toma } from "./tomas";
import { Looper } from "./looper";
import { onGone, playPcm, seg, stopPcm } from "./ui";
import { levelBar } from "../audio/nivelUi";
import { setMicKind } from "../audio/mic";
import { barIds, barOfId, kindOf, voiceAt, type ClipBeat, type ClipNote, type Op } from "../score/model";
import { fretEvents } from "../transcribe/fretting";
import { PRESETS } from "../score/instruments";

type What = "melodia" | "acordes" | "bajo" | "ritmo" | "cifrado";
const WHAT: [What, string][] = [["melodia", "Melodía"], ["acordes", "Acordes"], ["bajo", "Bajo"], ["ritmo", "Ritmo"], ["cifrado", "Solo cifrado"]];
const HELP: Record<What, string> = {
  melodia: "Una nota a la vez: canto, silbido, guitarra, violín, trompeta…", acordes: "Varias notas a la vez. Usa el modelo de notas del transcriptor, en tu dispositivo.",
  bajo: "Una nota a la vez, en el registro grave.", ritmo: "Palmas, golpes o rasgueo apagado: se escribe el ritmo, sin alturas.", cifrado: "Toca tu progresión y se escriben solo los nombres de los acordes, sin tocar tus notas.",
};
type Where = "aqui" | "nueva";
const FINE: [Fine, string][] = [["auto", "Automático"], [0.5, "Corcheas"], [0.25, "Semicorcheas"], ["tri", "Tresillos"]];

/** Lo que se oyó, antes de escribirse: con esto se puede volver a escribir de otra forma sin volver a tocar. */
interface Capture { heard: Heard[]; x: Float32Array; sr: number; bpm: number; offset: number; free: boolean; meters: MeterGuess[]; meter: MeterGuess | null; fine: Fine; oct: number; what: What }
interface Target { t: number; v: number; b: number; max?: number }

const TICKS = 3840;
const barTicks = (n: number, d: number) => Math.round((n * TICKS) / d);
const restBar = (ticks: number): ClipBeat[] => writeBars({ hits: [], div: [] }, { bars: [ticks], notes: () => [], min: 1 }).bars[0];

/** Oye la toma según lo que dijo el músico que iba a tocar. */
export async function listen(x: Float32Array, sr: number, what: What, onPct?: (p: number) => void, prefer?: string): Promise<Heard[]> {
  const y = normalizeTake(x);
  if (what === "ritmo") return strikes(y, sr);
  if (what === "melodia" || what === "bajo") return fromHum(segmentNotes(pitchTrack(y, sr)));
  return fuse(await (await import("./poly")).polyNotes(y, sr, { onPct, prefer }), strikes(y, sr).map((h) => h.s));
}
const toHits = (c: Pick<Capture, "heard" | "what">): Hit[] => hits(c.what === "ritmo" ? c.heard : clean(c.heard), { mono: c.what === "melodia" || c.what === "bajo" });

/** Escucha continua: vive fuera de la ventana para poder seguir escribiendo mientras tanto. */
let ear: Recorder | null = null;
export const earOn = () => !!ear;
export async function stopEar() { const e = ear; ear = null; document.body.classList.remove("ear-on"); e?.stop(); }

let now: { body: HTMLElement; toggle: () => void } | null = null;
/** `start`: abre la ventana (si no está) y empieza a grabar; si ya está grabando, detiene. */
export function humSheet(s: Sheets, start = false) {
  if (start && now?.body.isConnected) { now.toggle(); return; }
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
  const drums = kindOf(ed.track) === "drums", low = Math.min(...(ed.track.staves[0].tuning.length ? ed.track.staves[0].tuning : [99])) < 36;
  let mode = (P["cap:modo"] as "toma" | "capas" | "escucha") ?? "toma", what: What = drums ? "ritmo" : low ? "bajo" : ((P["cap:que"] as What) ?? "melodia");
  let bars = Number(P["hum:bars"] ?? 4), fine = (P["cap:fino"] as Fine) ?? "auto", free = P["cap:libre"] === true, where = (P["cap:donde"] as Where) ?? "aqui", phones = P["mic:phones"] === true;
  const sel = ed.sel ? { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b) } : null;
  if (sel) { mode = "toma"; free = false; }
  const at: Target = { t: ed.cursor.t, v: ed.cursor.v, b: sel ? sel.a : ed.cursor.b, max: sel ? sel.z - sel.a + 1 : undefined };
  const mb = ed.score.masterBars[at.b], num = mb.timeSignatureNumerator, den = mb.timeSignatureDenominator, bpm = Math.round(ed.tempoHere);
  setMicKind(what === "melodia" && kindOf(ed.track) !== "tab" ? "voz" : what);
  const nBars = () => at.max ?? bars, q = 60 / bpm;

  const status = h("p", { class: "hm-status", role: "status" });
  const beats = h("div", { class: "hm-beats", "aria-hidden": "true" }, ...Array.from({ length: num }, () => h("span")));
  const result = h("div", { class: "hm-result" }), stage = h("div", { class: "hm-stage" });
  const say = (t: string) => { status.textContent = t; };
  const ready = () => say(sel ? `Toca otra vez ${sel.a === sel.z ? `el compás ${sel.a + 1}` : `los compases ${sel.a + 1} a ${sel.z + 1}`}: solo eso se reemplaza.`
    : free ? `Toca libre: detecto el tempo y el compás. Se escribe desde el compás ${at.b + 1}.` : `${nBars()} compases de ${num}/${den} a ${bpm}, desde el compás ${at.b + 1}, con un compás de entrada.`);
  const light = (b: number) => [...beats.children].forEach((el, i) => el.classList.toggle("on", i === b));

  // ---------- escribir ----------
  let cap: Capture | null = null, last: { t: number; v: number; b: number; n: number } | null = null, takeId = "";
  const empty = (t: number, v: number, a: number, n: number) => { for (let b = a; b < a + n; b++) if (voiceAt(ed.score.tracks[t], b, v)?.beats.some((x) => x.notes.length)) return false; return true; };
  /** Lo que escribió la toma anterior, tal como quedó: si nadie lo cambió, «Grabar de nuevo» lo reemplaza sin preguntar. */
  let mine: { t: number; v: number; b: number; n: number; sig: string } | null = null;
  const sig = (t: number, v: number, b: number, n: number) => Array.from({ length: n }, (_, i) => voiceAt(ed.score.tracks[t], b + i, v)?.beats.map((x) => `${x.duration}.${x.dots}.${x.tupletNumerator}:${x.notes.map((m) => `${m.string}/${m.fret}/${m.realValue}`).join()}`).join(" ")).join("|");
  const songEmpty = () => ed.score.tracks.every((_, t) => empty(t, 0, 0, ed.score.masterBars.length));
  /** Notas de cada golpe en el instrumento de la pista: octava cómoda, cuerda y traste. */
  const noteMaker = (t: number, hs: { ps: number[] }[], oct: number, w: What): { make: (x: QHit, i: number) => ClipNote[]; shift: number } => {
    const tr = ed.score.tracks[t] ?? ed.track, k = kindOf(tr), st = tr.staves[0];
    if (k === "drums") return { make: () => [{ drum: 38, fx: [] }], shift: 0 };
    if (w === "ritmo") return { make: () => [k === "tab" ? { str: Math.max(1, Math.ceil(st.tuning.length / 2)), fret: 0, fx: ["dead"] } : { pitch: 71, fx: [] }], shift: 0 };
    const all = hs.flatMap((x) => x.ps).sort((a, b) => a - b), med = all[all.length >> 1] ?? 60; let shift = 0;
    if (k === "tab") {
      const tun = st.tuning.map((p) => p + (st.capo || 0)), lo = Math.min(...tun), hi = Math.max(...tun) + 15;
      while (med + shift < lo + (w === "bajo" ? 0 : 3) && shift < 36) shift += 12;
      while (med + shift > hi - 5 && shift > -36) shift -= 12;
      shift += oct * 12;
      const placed = fretEvents(hs.map((x) => x.ps.map((p) => p + shift)), tun, 20).placed;
      return { make: (_x, i) => (placed[i] ?? []).map((p) => ({ str: p.str, fret: p.fret, pitch: p.pitch, fx: [] })), shift };
    }
    if (w === "melodia") shift = med < 57 ? 12 : med > 88 ? -12 : 0;
    shift += oct * 12;
    return { make: (x) => x.ps.map((p) => ({ pitch: p + shift, fx: [] })), shift };
  };
  /** Calcula compases y operaciones de una captura. `to`: pista donde cae (puede ser una nueva que aún no existe). */
  const plan = (k: Capture, to: { t: number; v: number; b: number; max?: number }, like = to.t) => {
    const hs = toHits(k), mts = ed.score.masterBars, [mn, md] = k.meter ? k.meter.ts.split("/").map(Number) : [0, 0];
    const L = k.meter ? [barTicks(mn, md)] : mts.slice(to.b).map((m) => barTicks(m.timeSignatureNumerator, m.timeSignatureDenominator));
    const d = k.meter ? md : mts[to.b].timeSignatureDenominator, up = k.meter?.up ? k.meter.q - k.meter.up : 0;
    const r = fitRhythm(hs, k.bpm, k.offset - up * (60 / k.bpm), k.fine, d >= 8);
    const sound = noteMaker(like, r.hits, k.oct, k.what), dy = k.what === "ritmo" ? undefined : dynamics(r.hits, 5);
    const w = writeBars(r, { bars: L, notes: sound.make, dyn: dy, min: to.max ?? (k.free ? 1 : nBars()), max: to.max ?? (k.free ? undefined : nBars()) });
    return { w, L, r, shift: sound.shift };
  };
  const write = (k: Capture, to: Target) => {
    const { w, L, shift } = plan(k, to), ops: Op[] = [], have = ed.score.masterBars.length, n = w.bars.length;
    for (let i = have; i < to.b + n; i++) ops.push({ k: "barIns", at: i } as Op);
    if (k.free) {
      const whole = to.b === 0 && songEmpty(), after = ed.score.masterBars[to.b + n];
      if (k.meter) {
        const prev = ed.score.masterBars.slice(to.b).map((m) => `${m.timeSignatureNumerator}/${m.timeSignatureDenominator}`);
        for (let i = 0; i < (whole ? Math.max(n, have) : n); i++) ops.push({ k: "barProp", b: to.b + i, prop: "ts", val: k.meter.ts });
        if (!whole && after && prev[n]) ops.push({ k: "barProp", b: to.b + n, prop: "ts", val: prev[n] });
      }
      if (whole) ops.push({ k: "songProp", prop: "tempo", val: k.bpm });
    }
    w.bars.forEach((beats, i) => ops.push({ k: "setVoice", t: to.t, b: to.b + i, v: to.v, beats }));
    // Si otra versión ocupaba más compases, los que sobran quedan en silencio.
    if (last && last.t === to.t && last.v === to.v && last.b === to.b) for (let i = n; i < last.n; i++) if (to.b + i < have) ops.push({ k: "setVoice", t: to.t, b: to.b + i, v: to.v, beats: restBar(L[Math.min(i, L.length - 1)]) });
    ed.commit(ops);
    last = { t: to.t, v: to.v, b: to.b, n };
    mine = { ...last, sig: sig(to.t, to.v, to.b, n) };
    c.setDoubts(w.doubts.map((d) => ({ t: to.t, v: to.v, b: to.b + d.b, i: d.i })));
    ed.setCursor({ t: to.t, v: to.v, b: to.b, i: 0 });
    return { n, doubts: w.doubts.length, shift };
  };
  const writeChords = (k: Capture, to: Target) => {
    const barQ = k.meter?.q ?? (num * 4) / den, up = k.meter?.up ? k.meter.q - k.meter.up : 0;
    const list = chordSpans(toHits(k), k.bpm, k.offset - up * (60 / k.bpm)), ops: Op[] = [];
    if (!list.length) return null;
    const nb = Math.floor(list[list.length - 1].q / barQ + 1e-6) + 1, have = ed.score.masterBars.length;
    for (let i = have; i < to.b + nb; i++) ops.push({ k: "barIns", at: i } as Op);
    for (let b = 0; b < nb; b++) {
      const here = list.filter((x) => Math.floor(x.q / barQ + 1e-6) === b); if (!here.length) continue;
      const v = voiceAt(ed.score.tracks[to.t], to.b + b, to.v), full = !!v?.beats.some((x) => x.notes.length);
      if (!full) {
        // Compás vacío: silencios del largo de cada acorde, con su nombre arriba.
        const beats: ClipBeat[] = [];
        const pos = here.map((x) => Math.round((x.q - b * barQ) * 960)); if (pos[0] > 0) beats.push(...restBar(pos[0]));
        here.forEach((x, i) => { const r = restBar((pos[i + 1] ?? barQ * 960) - pos[i]); r[0] = { ...r[0], text: x.name }; beats.push(...r); });
        ops.push({ k: "setVoice", t: to.t, b: to.b + b, v: to.v, beats });
      } else for (const x of here) {
        const p = (x.q - b * barQ) * 960, i = v!.beats.reduce((m, bt, j) => (Math.abs(bt.playbackStart - p) < Math.abs(v!.beats[m].playbackStart - p) ? j : m), 0);
        ops.push({ k: "beatFx", t: to.t, b: to.b + b, v: to.v, i, fx: "text", val: x.name });
      }
    }
    ed.commit(ops); last = null; c.setDoubts([]);
    return list.map((x) => x.name);
  };
  /** Pista nueva parecida a la actual. */
  const newTrackOps = (label: string): Op[] => {
    const tr = ed.track, k = kindOf(tr), pr = PRESETS.find((p) => p.kind === k && p.program === tr.playbackInfo.program) ?? PRESETS.find((p) => p.kind === k) ?? PRESETS[0];
    return [{ k: "trackAdd", preset: pr.id, name: label, ...(k === "tab" ? { tuning: tr.staves[0].tuning.slice() } : {}) }];
  };

  // ---------- resultado ----------
  let doubtAt = -1;
  const again = (ch: Partial<Capture>) => { if (!cap) return; cap = { ...cap, ...ch }; commit(true); };
  const commit = (force = false) => {
    const k = cap!; let to: Target = { ...at };
    if (k.what === "cifrado") {
      const names = writeChords(k, to);
      say(names ? `Escribí ${names.length} acorde${names.length > 1 ? "s" : ""}: ${names.join(" · ")}` : "No reconocí acordes claros. Toca cada uno completo y déjalo sonar.");
      show(!!names); return;
    }
    if (where === "nueva" && !last && !sel) { ed.commit(newTrackOps(`${ed.track.name} · toma`)); to = { t: ed.score.tracks.length - 1, v: 0, b: at.b }; at.t = to.t; at.v = 0; }
    const n = plan(k, to).w.bars.length;
    if (mine && !last && mine.t === to.t && mine.v === to.v && mine.b === to.b && sig(mine.t, mine.v, mine.b, mine.n) === mine.sig) { last = { t: mine.t, v: mine.v, b: mine.b, n: mine.n }; force = true; }
    if (!force && !sel && !last && !empty(to.t, to.v, to.b, n)) {
      say(`Oí ${toHits(k).length} golpes. En los compases ${to.b + 1} a ${to.b + n} ya hay música en esta voz.`);
      result.replaceChildren(h("div", { class: "inline" },
        h("button", { class: "primary", onclick: () => commit(true) }, `Reemplazar compases ${to.b + 1}–${to.b + n}`),
        h("button", { class: "ghost", onclick: () => { ed.commit(newTrackOps(`${ed.track.name} · toma`)); at.t = ed.score.tracks.length - 1; at.v = 0; commit(true); } }, "Escribir en pista nueva"),
        h("button", { class: "ghost", onclick: () => playPcm(k.x, k.sr) }, "Escuchar la toma")));
      return;
    }
    const r = write(k, to), hs = toHits(k), key = keyOfHum(hs.flatMap((x) => x.ps.map((p) => ({ midi: p, d: x.e - x.s }))));
    say(`Escrito: compases ${to.b + 1} a ${to.b + r.n}${k.what === "ritmo" ? "" : ` · ${keyText(key)}`}${k.free ? ` · ${k.bpm} bpm` : ""}${r.shift ? ` · ${Math.abs(r.shift / 12)} octava${Math.abs(r.shift) > 12 ? "s" : ""} ${r.shift > 0 ? "arriba" : "abajo"}` : ""}.`);
    show(true);
  };
  const show = (ok: boolean) => {
    requestAnimationFrame(() => status.scrollIntoView({ block: "start" }));
    const k = cap!; doubtAt = -1; const ds = c.doubts();
    const review = ds.length ? h("div", { class: "hm-doubt" }, h("span", null, `${ds.length} nota${ds.length > 1 ? "s" : ""} con duda, en ámbar.`),
      h("button", { class: "ghost", onclick: () => { const l = c.doubts(); if (!l.length) return; doubtAt = (doubtAt + 1) % l.length; ed.setCursor(l[doubtAt]); } }, "Ver la siguiente"),
      h("button", { class: "ghost", onclick: () => { c.setDoubts([]); review?.remove(); } }, "Están bien")) : null;
    const alt = (label: string, on: boolean, fn: () => void) => h("button", { "aria-pressed": on, onclick: fn }, label);
    const m2 = k.meters.slice(0, 3), notes = k.what !== "cifrado";
    result.replaceChildren(...([
      review,
      ok && k.free && m2.length > 1 ? h("div", { class: "field" }, h("span", { class: "lbl" }, "¿Qué compás era?"), h("div", { class: "menu-tabs", role: "group", "aria-label": "Compás detectado" }, ...m2.map((m) => alt(m.ts, m.ts === k.meter?.ts, () => again({ meter: m }))))) : null,
      ok && k.free ? h("div", { class: "field" }, h("span", { class: "lbl" }, `Pulso: ${k.bpm}`), h("div", { class: "menu-tabs", role: "group", "aria-label": "Corregir el pulso" },
        ...([["Mitad", 0.5], ["Doble", 2], ["Tresillo", 2 / 3], ["Recto", 1.5]] as [string, number][]).filter(([, f]) => k.bpm * f >= 40 && k.bpm * f <= 240).map(([l, f]) => alt(l, false, () => { const b = Math.round(k.bpm * f), ms = findMeter(toHits(k), b, k.offset); again({ bpm: b, meters: ms, meter: ms[0] }); })))) : null,
      ok && notes ? h("div", { class: "field" }, h("span", { class: "lbl" }, "Ritmo"), h("div", { class: "menu-tabs", role: "group", "aria-label": "Qué tan fino" }, ...FINE.map(([v, l]) => alt(l, v === k.fine, () => again({ fine: v }))))) : null,
      h("div", { class: "inline" },
        ok ? h("button", { class: "ghost", onclick: () => { ed.undo(); c.setDoubts([]); result.replaceChildren(); last = null; say("Quitado. Tu toma sigue en la lista de abajo."); } }, "Deshacer") : null,
        ok && notes && k.what !== "ritmo" ? h("button", { class: "ghost", onclick: () => again({ oct: k.oct + 1 }) }, "Octava ↑") : null,
        ok && notes && k.what !== "ritmo" ? h("button", { class: "ghost", onclick: () => again({ oct: k.oct - 1 }) }, "Octava ↓") : null,
        h("button", { class: "ghost", onclick: () => playPcm(k.x, k.sr) }, "Escuchar la toma")),
    ] as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x));
  };
  /** De audio a partitura. `offset`: segundo del primer tiempo si hubo clic. */
  const process = async (take: { x: Float32Array; sr: number; offset: number }, isFree: boolean) => {
    const x = downsample(take.x, take.sr), w = what; last = null; result.replaceChildren();
    say("Escuchando tu toma…");
    let heard: Heard[];
    try { heard = await listen(x, 16000, w, (p) => say(`Escuchando tu toma… ${Math.round(p)} %`), P.mlBackend as string | undefined); }
    catch (e) { say((e as Error).message); return; }
    if (!body.isConnected) return;
    const len = nBars() * ((num * 4) / den) * q;
    if (!isFree) heard = heard.filter((n) => n.s < take.offset + len - 0.05 && n.e > take.offset - 0.1);
    const hs = toHits({ heard, what: w });
    if (!hs.length) { say("No oí notas claras. Revisa la barra de nivel: debe llegar a verde cuando tocas."); return; }
    const tp = isFree ? findTempo(hs) : { bpm, offset: take.offset + phase(hs, bpm, take.offset) }, ms = isFree ? findMeter(hs, tp.bpm, tp.offset) : [];
    cap = { heard, x, sr: 16000, bpm: tp.bpm, offset: tp.offset, free: isFree, meters: ms, meter: ms[0] ?? null, fine, oct: 0, what: w };
    commit();
    const id = c.songId;
    if (id) {
      takeId = `toma-${crypto.randomUUID()}`;
      const secs = x.length / 16000;
      await putToma({ id: takeId, song: id, t: Date.now(), bar: barIds(ed.score)[at.b] ?? 0, bars: Math.max(1, Math.round((secs - tp.offset) / (((num * 4) / den) * (60 / tp.bpm)))), track: ed.score.tracks[at.t]?.name ?? "", pcm: toPcm(x), sr: 16000, offset: tp.offset, bpm: tp.bpm, secs }).catch(() => c.toast("No cupo la toma en este dispositivo; lo escrito sí quedó.", true));
      void drawTomas(); c.tomasChanged();
    }
  };

  // ---------- una toma ----------
  let rec: Recorder | null = null, auto = 0, opening = false, tick = 0;
  const recBtn = h("button", { class: "rec" }, icon("mic", 22), "Grabar");
  const stopRec = () => {
    if (!rec) return;
    clearTimeout(auto); clearInterval(tick);
    const take = rec.stop(), wasFree = free; rec = null; light(-1);
    recBtn.replaceChildren(icon("mic", 22), "Grabar de nuevo"); recBtn.classList.remove("on");
    void process(take, wasFree);
  };
  recBtn.onclick = async () => {
    if (opening) return;
    if (rec) { stopRec(); return; }
    stopPcm(); result.replaceChildren(); c.setDoubts([]); if (ear) await stopEar();
    const r = new Recorder(); opening = true;
    try { await r.open(); } catch { c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; } finally { opening = false; }
    if (!body.isConnected) { r.stop(); return; }
    rec = r; recBtn.replaceChildren(icon("close", 22), "Detener"); recBtn.classList.add("on");
    if (free) {
      const t0 = Date.now(); say("Grabando. Toca cuando quieras.");
      tick = window.setInterval(() => { const t = Math.floor((Date.now() - t0) / 1000); say(`Grabando ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`); if (t >= 120) stopRec(); }, 500);
      return;
    }
    // El clic va en la figura del compás: en 6/8 o 7/8 suena cada corchea.
    const { endAt } = r.click((bpm * den) / 4, num, 1, nBars(), (b, bar) => { light(b); beats.classList.toggle("count", bar < 0); say(bar < 0 ? `Entrada: ${num - b}…` : `Grabando compás ${bar + 1} de ${nBars()}`); }, !phones);
    auto = window.setTimeout(stopRec, Math.max(0, (endAt - r.now) * 1000 + 400));
  };

  // ---------- capas ----------
  let loop: Looper | null = null; const layersEl = h("div", { class: "hm-layers" }); let layerNo = 0;
  const loopBtn = h("button", { class: "rec" }, icon("mic", 22), "Empezar bucle"), armBtn = h("button", { class: "primary", hidden: true }, "Grabar esta vuelta");
  const endLoop = () => { loop?.stop(); loop = null; armBtn.hidden = true; loopBtn.replaceChildren(icon("mic", 22), "Empezar bucle"); loopBtn.classList.remove("on"); light(-1); layersEl.replaceChildren(); ready2(); };
  const ready2 = () => say(`Vueltas de ${bars} compases de ${num}/${den} a ${bpm}. Cada vuelta que grabes suena en las siguientes y queda escrita en su pista. Usa audífonos.`);
  const drawLayers = () => layersEl.replaceChildren(...(loop?.layers ?? []).map((_, i) => { let off = false; const b = h("button", { class: "ghost", "aria-pressed": true, onclick: () => { off = !off; loop?.mute(i, off); b.setAttribute("aria-pressed", String(!off)); } }, `Capa ${i + 1}`); return b; }),
    ...(loop?.layers.length ? [h("button", { class: "ghost danger", onclick: () => { loop?.dropLast(); drawLayers(); c.toast("La capa ya no suena. Lo escrito sigue en su pista."); } }, "Quitar la última")] : []));
  loopBtn.onclick = async () => {
    if (loop) { endLoop(); say("Bucle terminado. Las capas quedaron escritas en sus pistas."); return; }
    stopPcm(); if (ear) await stopEar();
    const l = new Looper((bpm * den) / 4, num, bars);
    l.onTick = (_p, b, st) => { light(b % num); say(st === "rec" ? `Grabando compás ${Math.floor(b / num) + 1} de ${bars}` : st === "armed" ? `Empieza en ${num * bars - b}…` : `Compás ${Math.floor(b / num) + 1} de ${bars}. Toca «Grabar esta vuelta» y entras en la siguiente.`); beats.classList.toggle("count", st !== "rec"); armBtn.disabled = st !== "idle"; };
    l.onLayer = (raw, sr) => {
      drawLayers();
      const x = downsample(raw, sr), w = what;
      void listen(x, 16000, w, undefined, P.mlBackend as string | undefined).then((heard) => {
        const k: Capture = { heard, x, sr: 16000, bpm, offset: 0, free: false, meters: [], meter: null, fine, oct: 0, what: w };
        k.offset = phase(toHits(k), bpm, 0);
        if (!toHits(k).length) { c.toast("En esa vuelta no oí notas claras: queda el sonido, sin escribir."); return; }
        layerNo++;
        // La primera capa va a la pista actual si está vacía; las demás, cada una a su pista.
        let t = at.t; const first = layerNo === 1 && empty(at.t, at.v, at.b, bars), ops: Op[] = first ? [] : newTrackOps(`${ed.score.tracks[at.t].name} · capa ${layerNo}`);
        if (!first) t = ed.score.tracks.length;
        const { w: wr } = plan(k, { t, v: 0, b: at.b, max: bars }, at.t);
        for (let i = ed.score.masterBars.length; i < at.b + bars; i++) ops.push({ k: "barIns", at: i } as Op);
        wr.bars.forEach((bt, i) => ops.push({ k: "setVoice", t, b: at.b + i, v: first ? at.v : 0, beats: bt }));
        ed.commit(ops); c.toast(`Capa ${layerNo} escrita en «${ed.score.tracks[t].name}».`);
      }).catch((e) => c.toast((e as Error).message, true));
    };
    try { await l.start(); } catch { c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; }
    if (!body.isConnected) { l.stop(); return; }
    loop = l; layerNo = 0; armBtn.hidden = false; loopBtn.replaceChildren(icon("close", 22), "Terminar"); loopBtn.classList.add("on");
  };
  armBtn.onclick = () => loop?.arm();

  // ---------- escucha continua ----------
  const earBtn = h("button", { class: "rec" }), pick = h("div", { class: "inline" });
  const drawEar = () => {
    earBtn.replaceChildren(icon(ear ? "close" : "mic", 22), ear ? "Dejar de escuchar" : "Encender escucha"); earBtn.classList.toggle("on", !!ear);
    pick.replaceChildren(...(ear ? [15, 30, 60].map((n) => h("button", { class: n === 30 ? "primary" : "ghost", onclick: () => grab(n) }, `Escribir los últimos ${n} s`)) : []));
    say(ear ? "Te escucho. Puedes cerrar esta ventana y seguir tocando; el punto rojo del micrófono dice que sigue encendida." : "Con la escucha encendida guardo el último minuto en la memoria del dispositivo. Si sale algo bueno, lo escribes.");
  };
  earBtn.onclick = async () => {
    if (ear) { await stopEar(); drawEar(); return; }
    const r = new Recorder(); r.keep = 60;
    try { await r.open(); } catch { c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; }
    ear = r; document.body.classList.add("ear-on"); drawEar();
  };
  const grab = (secs: number) => {
    if (!ear) return;
    const sr = ear.sampleRate, t = ear.now, x = ear.slice(t - secs, t);
    // Empieza en la frase: tras el último silencio largo, si lo hubo.
    const hop = Math.round(sr * 0.05), en: number[] = []; let pk = 0; for (let i = 0; i + hop <= x.length; i += hop) { let m = 0; for (let j = i; j < i + hop; j++) m = Math.max(m, Math.abs(x[j])); en.push(m); pk = Math.max(pk, m); }
    let a = en.findIndex((v) => v > pk * 0.08), quiet = 0; for (let i = Math.max(0, a); i < en.length - 40; i++) { quiet = en[i] < pk * 0.05 ? quiet + 1 : 0; if (quiet === 40) { const n = en.findIndex((v, j) => j > i && v > pk * 0.08); if (n > 0) a = n; } }
    void process({ x: x.slice(Math.max(0, (a - 4) * hop)), sr, offset: 0 }, true);
  };

  // ---------- tomas guardadas ----------
  const tomas = h("div", { class: "hm-tomas" });
  const drawTomas = async () => {
    const id = c.songId; if (!id) return;
    const list = await tomasOf(id).catch(() => [] as Toma[]);
    tomas.replaceChildren(...(list.length ? [h("h3", null, "Tomas de esta canción"), ...list.map((x) => {
      const b = barOfId(ed.score, x.bar);
      return h("div", { class: "hm-toma" }, h("button", { class: "ibtn", "aria-label": "Escuchar la toma", onclick: () => playPcm(fromPcm(x.pcm), x.sr) }, icon("play", 18)),
        h("span", null, h("b", null, b >= 0 ? `Compás ${b + 1}` : "Compás borrado"), h("small", null, `${x.track} · ${Math.round(x.secs)} s · ${new Date(x.t).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}`)),
        b >= 0 ? h("button", { class: "ghost", onclick: () => { stopPcm(); ed.setCursor({ b, i: 0 }); if (!c.engine.playing) c.engine.playPause(); } }, "Oír lo escrito") : null,
        h("button", { class: "ibtn", "aria-label": "Borrar la toma", onclick: async () => { await delToma(x.id); void drawTomas(); c.tomasChanged(); } }, icon("trash", 18)));
    })] : []));
  };

  // ---------- ventana ----------
  const opt = (label: string, el: HTMLElement) => h("div", { class: "field" }, h("span", { class: "lbl" }, label), el);
  const help = h("p", { class: "note" }, HELP[what]);
  const opts = h("div", { class: "hm-opts" });
  const drawOpts = () => opts.replaceChildren(...([
    drums ? null : opt("Qué grabas", seg("Qué grabas", mode === "capas" ? WHAT.slice(0, 4) : WHAT, what, (v) => { what = v; P["cap:que"] = v; c.savePrefs(); help.textContent = HELP[v]; setMicKind(v); })), help,
    mode === "toma" && !sel ? opt("Compás y tempo", seg("Compás y tempo", [["c", "De la canción"], ["l", "Detectar"]], free ? "l" : "c", (v) => { free = v === "l"; P["cap:libre"] = free; c.savePrefs(); ready(); drawOpts(); })) : null,
    (mode === "toma" && !free && !sel) || mode === "capas" ? opt("Compases", seg("Compases", mode === "capas" ? [[2, "2"], [4, "4"], [8, "8"]] : [[2, "2"], [4, "4"], [8, "8"], [16, "16"]], bars, (v) => { bars = v; P["hum:bars"] = v; c.savePrefs(); if (mode === "capas") { if (loop) endLoop(); ready2(); } else ready(); })) : null,
    mode === "toma" && !sel ? opt("Dónde cae", seg("Dónde cae", [["aqui", "En esta pista"], ["nueva", "Pista nueva"]], where, (v) => { where = v; P["cap:donde"] = v; c.savePrefs(); })) : null,
    opt("Ritmo más fino", seg("Ritmo más fino", FINE as [string, string][], fine as string, (v) => { fine = v as Fine; P["cap:fino"] = v; c.savePrefs(); })),
    mode === "toma" && !free ? opt("Clic mientras grabas", seg("Clic mientras grabas", [["no", "Solo la entrada"], ["si", "Todo, con audífonos"]], phones ? "si" : "no", (v) => { phones = v === "si"; P["mic:phones"] = phones; c.savePrefs(); })) : null,
  ] as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x));
  const tune = levelBar(); tune.classList.add("solo-ajuste");
  const setMode = (m: typeof mode) => {
    if (rec) stopRec(); if (loop) endLoop(); mode = m; if (!sel) { P["cap:modo"] = m; c.savePrefs(); }
    result.replaceChildren();
    stage.replaceChildren(...(m === "toma" ? [beats, recBtn] : m === "capas" ? [beats, loopBtn, armBtn, layersEl] : [earBtn, pick]), levelBar({ compact: true, idle: "Al grabar, aquí ves si te oigo bien." }));
    if (m === "toma") ready(); else if (m === "capas") ready2(); else drawEar();
    drawOpts();
  };
  // Primero grabar y el resultado; los ajustes, abajo.
  const body = h("div", { class: "hm" },
    sel ? null : seg("Forma de grabar", [["toma", "Una toma"], ["capas", "Capas en bucle"], ["escucha", "Escuchar siempre"]], mode, setMode),
    stage, status, result, opts, tune, tomas,
    h("p", { class: "note" }, "El sonido se procesa en tu dispositivo. Las tomas se guardan solo aquí y en tu respaldo."));
  setMode(mode);
  s.panel("Escribir tocando", "dock", body);
  s.onCursor(() => { if (!rec && !loop && !result.childElementCount && !opening && !stage.contains(document.activeElement)) humSheet(s); });
  void drawTomas();
  now = { body, toggle: () => (mode === "toma" ? recBtn : mode === "capas" ? (loop ? armBtn : loopBtn) : earBtn).click() };
  if (start) now.toggle();
  onGone(body, () => { if (rec) { clearTimeout(auto); clearInterval(tick); rec.stop(); rec = null; } loop?.stop(); loop = null; stopPcm(); });
}
