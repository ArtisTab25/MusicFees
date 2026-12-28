// Lecciones sobre el modelo: ves un paso, lo repites (tocando el modelo, tu instrumento MIDI o el micrófono) y la app corrige.
// Cada cuatro pasos los tocas de memoria.
import { h } from "../../ui/dom";
import { Stage3D } from "./scene";
import { setSkin } from "./hand";
import { bestHarp, INSTS, isBowed, nameOf, type BowedId, type InstId } from "./digitacion";
import { handPiece, SOLO, STROKE, type SoloId } from "./percusion3d";
import { isFret, kindName, type Kind } from "./revisar";
import { isLuth, LUTHS } from "./cuerdas3d";
import { tuningFor } from "./registro";
import { bestTone } from "./acordeon";
import { dialog } from "./reporte";
import { beat } from "../../diario/diario";
import { Lesson } from "./leccion";
import { advice, isPercKind, RHYTHMS, rhythmFor, SONGS, songFor, type AnyKind, type Lick } from "./lecciones";
import { Ritmo, ANY } from "./ritmoLeccion";
import { Tocador } from "./tocador";
import { hit, play } from "./sonido";
import { listenMic, listenMidi, type Listener } from "./listen";
import { festeja } from "../../ui/mov";

export const nameOfAny = (k: AnyKind) => (k === "kit" ? "Batería completa" : k === "handperc" ? "Percusión de mano" : isPercKind(k) ? SOLO[k.slice(5) as SoloId].name : kindName(k));
/** Dibuja cualquier instrumento. */
export function buildKind(stage: Stage3D, k: AnyKind, x: { lefty?: boolean; tuning?: number[]; frets?: number } = {}) {
  if (isPercKind(k)) { if (k === "kit") stage.buildDrums(); else if (k === "handperc") stage.buildHandPerc(Object.keys(STROKE).map(Number)); else stage.buildSolo(k.slice(5) as SoloId); return; }
  if (k === "keys") stage.buildKeys(); else if (isFret(k)) stage.buildFretboard((x.tuning ?? tuningFor(k)!).slice().reverse(), x.frets ?? (isLuth(k) ? LUTHS[k].frets : k === "acoustic" ? 20 : 22), !!x.lefty, k); else if (isBowed(k as InstId)) stage.buildBowed(k as BowedId, !!x.lefty); else stage.buildInst(k as InstId, INSTS[k as InstId].lo, INSTS[k as InstId].hi);
}
export function showLick(stage: Stage3D, s: Lick) {
  if (s.drums) stage.showDrums(s.drums); else if (s.keys) stage.showKeys(s.keys.map((n) => ({ kind: "key" as const, ...n }))); else if (s.frets) { stage.showFrets(s.frets.map((n) => ({ kind: "fret" as const, ...n })), s.pos); if (s.frets.length > 2) stage.strum(true); } else if (s.inst) stage.showInst(s.inst.flatMap((x) => x.f?.keys ?? []), [], s.mark);
}
export const soundLick = (k: AnyKind, s: Lick) => { try { return s.drums ? Math.max(...s.drums.map((m) => hit(m, k))) : play(s.midis, k); } catch { return 0; } };

type Ear = "modelo" | "mic" | "midi";
export interface LessonCtx { prefs: Record<string, unknown>; savePrefs: () => void; lefty?: boolean; kind: AnyKind; /** pasos de la canción abierta */ song?: { name: string; licks: Lick[]; tuning?: number[]; frets?: number; capo?: number; harp?: number; shift?: number; /** compases que cubren los pasos y tempo, para tocarla con ritmo */ bars?: { groups: number[]; den: number }[]; bpm?: number }; start?: string; onClose?: () => void }

export function openLesson(c: LessonCtx) {
  const host = h("div", { class: "learn-3d lab-3d" }), k = c.kind, perc = isPercKind(k); let stage: Stage3D;
  try { stage = new Stage3D(host); } catch { dialog("Lección", "lec", h("p", null, "Este dispositivo no puede dibujar en 3D.")); return; }
  setSkin(Number(c.prefs["learn:skin"] ?? 1));
  const best = (c.prefs["learn:lecciones"] ??= {}) as Record<string, number>;
  const ids: [string, string][] = [...(c.song?.licks.length ? [["cancion", c.song.name] as [string, string]] : []), ...(perc ? RHYTHMS : SONGS).map((s): [string, string] => [s.id, `${s.name}${"from" in s && s.from ? ` (${s.from})` : ""}`])];
  let id = c.start && ids.some((x) => x[0] === c.start) ? c.start : ids[0][0], ear: Ear = "modelo", L = new Lesson([]), licks: Lick[] = [], alive = true, deafUntil = 0, timer = 0, listener: Listener | null = null, turn = 0;
  const pick = h("select", { "aria-label": "Qué aprender" }) as HTMLSelectElement;
  const drawIds = () => pick.replaceChildren(...ids.map(([v, t]) => h("option", { value: v, selected: v === id }, `${t}${best[`${k}:${v}`] !== undefined && v !== "cancion" ? ` · ${best[`${k}:${v}`]} %` : ""}`)));
  const ears = h("div", { class: "menu-tabs", role: "group", "aria-label": "Con qué tocas" }), bar = h("progress", { max: 1, value: 0, "aria-label": "Avance de la lección" }) as HTMLProgressElement;
  const phase = h("p", { class: "lec-fase" }), text = h("p", { class: "lab-text", "aria-live": "polite" }), verdict = h("p", { class: "lab-verdict", role: "status" }), press = h("p", { class: "lab-note" });
  let timed = c.prefs["learn:modo"] === "ritmo", downAt = 0; host.addEventListener("pointerdown", (e) => { downAt = e.timeStamp; }, true);
  const T = new Tocador(stage, { emit: (e) => hear(e.midis, "modelo", e.drum), say: (t) => { press.textContent = t; } });
  const again = h("button", { class: "sbtn", onclick: () => show(true) }, "Oír"), help = h("button", { class: "sbtn", onclick: () => { const s = L.step as Lick | null; if (s) { L.peek(); showLick(stage, s); say(); soundLick(k, s); } } }, "Muéstrame"), redo = h("button", { class: "sbtn", onclick: () => load() }, "Empezar de nuevo");
  const mark = (t: string, cls = "") => { verdict.textContent = t; verdict.className = `lab-verdict ${cls}`; };
  function say() {
    const s = L.step as Lick | null; bar.value = L.done; const n = L.steps.length;
    phase.textContent = !s ? "" : L.phase === "repite" ? `Paso ${L.i + 1} de ${n} · mira y repite` : `Paso ${L.i + 1} de ${n} · ahora de memoria`;
    text.textContent = s ? (L.hint ? s.text : "¿Cuál seguía? Tócala sin verla.") : `Terminaste. De memoria, a la primera: ${L.clean} de ${n}.`; help.hidden = !s || L.hint;
  }
  const R = new Ritmo({ prefs: c.prefs, savePrefs: c.savePrefs, perc, show: (s) => { if (!s || !timed) return; text.textContent = s.text; put(s); }, same: (s, m) => fit(s, m, ear).every((x) => s.midis.includes(x)), done: (pct) => { if (id === "cancion") return; const key = `${k}:${id}:r`; best[key] = Math.max(best[key] ?? 0, pct); c.savePrefs(); }, onRun: (on) => { d.el.classList.toggle("sonando", on); } });
  const put = (s: Lick) => { showLick(stage, s); if (s.inst?.[0]?.f && !perc && k in INSTS) T.hold([], s.midis[0]); };
  /** Enseña el paso (y lo hace sonar). De memoria no lo enseña. */
  function show(sound = true) {
    clearTimeout(timer); const s = L.step as Lick | null; say(); if (!s) return;
    if (L.hint) { put(s); } else clearShow();
    if (sound && L.hint) deafUntil = performance.now() + soundLick(k, s) * 1000 + 250;
  }
  const clearShow = () => { if (perc) stage.showDrums([]); else if (k === "keys") stage.showKeys([]); else if (isFret(k) || isBowed(k as InstId)) stage.showFrets([]); else stage.showInst([], []); T.hold([], L.step?.midis[0] ?? 60); };
  const nm = (l: number[]) => l.map((m) => (perc ? pieceName(k, m) : nameOf(m))).join(" + ");
  /** Lo que se oyó, llevado a las notas del paso: otra octava, la cejilla, la pieza o el pedal del arpa no cuentan como error. */
  function fit(s: Lick, midis: number[], from: Ear): number[] {
    // En percusión cuenta la pieza, no el tipo de golpe. Con tu instrumento vale otra octava, y el micrófono oye una nota a la vez.
    if (perc) return midis.map((x) => s.midis.find((w) => (k === "handperc" ? handPiece(w) === handPiece(x) : w === x)) ?? x);
    // Arpa: la cuerda marcada vale aunque su pedal la suba o la baje.
    if (k === "harp" && from === "modelo") return midis.map((x) => s.inst?.find((q) => q.f?.keys[0] === `N${x}`)?.p ?? x);
    if (from === "modelo") return midis;
    const cap = id === "cancion" ? c.song?.capo ?? 0 : 0, m = midis.map((x) => x - cap).map((x) => s.midis.find((w) => (w - x) % 12 === 0) ?? x); return from === "mic" && m.some((x) => s.midis.includes(x)) ? s.midis : m;
  }
  function hear(midis: number[], from: Ear, drum = false, t?: number) {
    if (timed) { if (alive && from === ear && drum === perc) R.hit(midis.length ? midis : [ANY], t ?? (from === "modelo" && downAt && performance.now() - downAt < 700 ? downAt : undefined)); return; }
    const s = L.step as Lick | null; if (!alive || !s || from !== ear || drum !== perc) return; if (from !== "modelo" && performance.now() < deafUntil) return;
    const m = fit(s, midis, from);
    beat("leccion"); const was = L.phase, v = L.hear(m), my = ++turn, then = (ms: number, sound: boolean) => { clearTimeout(timer); timer = window.setTimeout(() => { if (alive && my === turn) show(sound); }, ms); };
    if (v.kind === "mal") { mark(perc ? `Eso fue ${nm(v.heard)}; va ${nm(v.want)}.` : `Eso fue ${nm(v.heard)}; va ${nm(v.want)}: ${advice(v.heard[0], v.want)}.`, "bad"); then(1100, false); }
    else if (v.kind === "falta") { mark(`Bien. Falta ${nm(v.left)}.`, "ok"); }
    else if (v.kind === "bien") {
      if (L.phase === "fin") { const pct = Math.round((100 * L.clean) / L.steps.length); mark(`${pct} % a la primera${L.errors ? `, con ${L.errors} ${L.errors === 1 ? "error" : "errores"} en el camino` : ", sin un solo error"}.`, "ok"); if (id !== "cancion") { best[`${k}:${id}`] = Math.max(best[`${k}:${id}`] ?? 0, pct); c.savePrefs(); drawIds(); } say(); festeja(bar); return; }
      mark(v.next ? (L.phase === "memoria" ? "¡Bien! Ahora ese tramo de memoria." : was === "memoria" ? "¡Te lo sabes! Sigue el próximo tramo." : "") || "Otra vez ese tramo." : from === "modelo" && s.frets && s.frets.length === 1 && !s.frets.some((f) => f.string === lastAt?.string && f.fret === lastAt?.fret) ? "¡Bien! Esa nota también sale ahí." : "¡Bien!", "ok"); then(v.next ? 900 : 550, true);
    }
  }
  let lastAt: { string: number; fret: number } | null = null; const onTouch = stage.onTouch; stage.onTouch = (p) => { lastAt = p.kind === "fret" ? p : null; return onTouch(p); };
  async function setEar(e: Ear) {
    listener?.stop(); listener = null; ear = e; drawEars(); press.textContent = ""; R.setMic(timed && e === "mic"); if (e === "modelo" || (timed && e === "mic")) { if (e === "mic") press.textContent = "Te escucho por el micrófono. Sin audífonos, el clic suena solo en la entrada para no confundirse contigo."; return; }
    try { const l = await (e === "mic" ? listenMic((m) => hear(m, "mic")) : listenMidi((m, t) => hear(m, "midi", perc, t))); if (!alive || ear !== e) { l.stop(); return; } listener = l; press.textContent = e === "mic" ? "Te escucho por el micrófono, una nota a la vez. Con audífonos no se confunde con el sonido de la app." : "Te escucho por MIDI."; }
    catch (x) { ear = "modelo"; drawEars(); mark((x as Error).message || "No pude usar el micrófono: revisa el permiso.", "bad"); }
  }
  const drawEars = () => ears.replaceChildren(...([["modelo", "Toco el modelo"], ["mic", "Micrófono"], ["midi", "MIDI"]] as [Ear, string][]).filter((x) => !(perc && x[0] === "mic" && !timed)).map(([v, t]) => h("button", { "aria-pressed": v === ear, onclick: () => void setEar(v) }, t)));
  const modes = h("div", { class: "menu-tabs", role: "group", "aria-label": "Cómo practicar" }), steps = [bar, phase, verdict];
  function setMode(on: boolean) {
    timed = on; c.prefs["learn:modo"] = on ? "ritmo" : "pasos"; c.savePrefs(); clearTimeout(timer); turn++; if (ear === "mic") void setEar(on || !perc ? "mic" : "modelo"); else R.stop(); drawModes(); load();
  }
  const drawModes = () => { modes.replaceChildren(...([[false, "Paso a paso"], [true, "Con ritmo"]] as [boolean, string][]).map(([v, t]) => h("button", { "aria-pressed": v === timed, onclick: () => v !== timed && setMode(v) }, t))); for (const x of steps) x.hidden = timed; again.hidden = redo.hidden = timed; if (timed) help.hidden = true; R.el.hidden = !timed; d.el.classList.toggle("con-ritmo", timed); note.textContent = timed ? "Arriba de la línea vas antes del pulso; abajo, después. En acordes basta tocar una nota." : perc ? "Aquí aprendes qué se golpea y en qué orden. Para medir el tiempo, elige «Con ritmo»." : "Aquí se corrige qué nota tocas. Para medir el tiempo, elige «Con ritmo»."; drawEars(); };
  const note = h("p", { class: "lab-note" });
  function load() {
    clearTimeout(timer); turn++; const own = id === "cancion" ? c.song! : null; licks = own ? own.licks : perc ? rhythmFor(k as Exclude<AnyKind, Kind>, id) : songFor(k as Kind, SONGS.find((s) => s.id === id)!);
    stage.setView(!perc && innerWidth < 700 ? "close" : "tab"); buildKind(stage, k, { lefty: c.lefty, tuning: own?.tuning, frets: own?.frets }); T.set(k, { harp: own?.harp ?? harpOf(licks), shift: own?.shift ?? (k === "accordion_btn" ? bestTone(licks.map((x) => x.midis)) : 0) }); L = new Lesson(licks); mark(""); if (timed) { clearShow(); R.load(licks, own ? { bars: own.bars, bpm: own.bpm } : {}); } else show(true);
  }
  /** El tono de la armónica con el que se armó la lección. */
  const harpOf = (l: Lick[]) => { if (k !== "harmonica") return 0; return bestHarp(l.flatMap((x) => x.midis)); };
  pick.onchange = () => { id = pick.value; load(); };
  drawIds();
  const d = dialog(`Aprender: ${nameOfAny(k)}`, "lab lec", h("div", { class: "lab-pick" }, pick, modes, ears), host, bar, phase, text, verdict, R.el, press, T.bar, h("div", { class: "lab-acts" }, again, help, redo),
    note);
  d.onClose(() => { alive = false; clearTimeout(timer); R.stop(); listener?.stop(); stage.dispose(); c.onClose?.(); });
  drawModes(); load();
}
const pieceName = (k: AnyKind, m: number) => (k === "kit" ? ({ 36: "bombo", 38: "caja", 42: "hi-hat", 48: "tom 1", 45: "tom 2", 41: "tom de piso", 49: "crash", 51: "ride", 56: "percusión" } as Record<number, string>)[m] ?? "otra pieza" : k === "handperc" ? STROKE[m] ?? "otra pieza" : m === 36 ? "grave" : "agudo");
