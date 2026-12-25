// Oído sobre el instrumento: contestas los ejercicios tocando el modelo.
import { h } from "../../ui/dom";
import { Stage3D } from "./scene";
import { setSkin } from "./hand";
import { Tocador } from "./tocador";
import { buildKind, nameOfAny, showLick } from "./leccionUi";
import { arrange, isFret, KINDS, type Kind } from "./revisar";
import { nameOf, INSTS } from "./digitacion";
import { octaveFor } from "./registro";
import { rangeOf } from "./lecciones";
import { chordKind, modelOf, spotOf } from "./posturas";
import type * as at from "@coderline/alphatab";
import "./aprende.css";
import { judge, type EarTask } from "./juez";

export function answerOn(o: { prefs: Record<string, unknown>; savePrefs: () => void; track?: at.model.Track; task: EarTask; done: (ok: boolean, said: string) => void }): { el: HTMLElement; stop: () => void } {
  setSkin(Number(o.prefs["learn:skin"] ?? 1)); const host = h("div", { class: "learn-3d" }), info = h("p", { "aria-live": "polite" }), el = h("div", { class: "od-toca" }); let st: Stage3D;
  try { st = new Stage3D(host); } catch { el.append(h("p", null, "Este dispositivo no puede dibujar en 3D.")); return { el, stop: () => {} }; }
  let kind = chordKind((o.prefs["oido:kind"] as Kind) ?? (o.track && !o.track.staves[0].isPercussion ? modelOf(o.track) : "keys")) as Kind; if (o.task.topic !== "acordes" && KINDS.includes(o.prefs["oido:kind"] as Kind)) kind = o.prefs["oido:kind"] as Kind;
  let task = o.task, played: number[] = [], over = false;
  const given = () => { const m = task.notes[0], s = spotOf(kind, m, { midis: [], text: "" }); st.flag(isFret(kind) && s ? [s] : kind === "keys" ? [{ midi: m }] : (arrange(kind, [[m]])[0].frets ?? []).map(({ string, fret }) => ({ string, fret })), "1", "#d9a441"); };
  const say = () => { const f = `La primera es ${nameOf(task.notes[0])}`, g = played.length ? ` Llevas ${played.map(nameOf).join(", ")}.` : ""; info.textContent = task.topic === "intervalos" ? `${f}. Toca la otra.` : task.topic === "acordes" ? `${f}, la raíz. Toca las otras ${task.notes.length - 1}, en cualquier octava.${g}` : `${f}. Toca la frase completa, desde esa nota.${g}`; };
  const T = new Tocador(st, { say: () => { if (!over) given(); }, emit: (e) => {
    if (over) return; const m = e.midis[0]; if (task.topic !== "melodia" && m === task.notes[0]) { given(); return; } if (!(task.topic === "acordes" && played.includes(m))) played.push(m); const r = judge(task, played); say(); given(); if (r === null) return;
    over = true; T.on = false; o.done(r, `Tocaste ${played.map(nameOf).join(", ")}.`); window.setTimeout(solution, r ? 500 : 1100);
  } });
  /** Enseña la respuesta en el instrumento. */
  function solution() {
    if (!host.isConnected) return; const N = task.notes; if (task.topic === "acordes" || task.topic === "intervalos") showLick(st, arrange(kind, [N])[0]); else { const l = arrange(kind, N.map((m) => [m])); showLick(st, l[l.length - 1]); if (kind === "keys") N.forEach((m, i) => st.flag([{ midi: m }], String(i + 1), "#24701f")); else l.forEach((x, i) => x.frets && st.flag(x.frets.map(({ string, fret }) => ({ string, fret })), String(i + 1), "#24701f")); }
    info.textContent = `Era ${N.map(nameOf).join(", ")}.`;
  }
  function build() { const [lo, hi] = rangeOf(kind), sh = octaveFor(o.task.notes, lo, hi); task = { ...o.task, notes: o.task.notes.map((m) => m + sh) }; played = []; st.setView("close"); buildKind(st, kind, { lefty: o.prefs["learn:lefty"] === true }); st.setRight(false); T.set(kind); if (kind === "keys") { showLick(st, { midis: [], keys: [{ midi: task.notes[0], finger: 1, hand: "R" }], text: "" }); } else if (kind in INSTS === false) showLick(st, { midis: [], frets: [], text: "" }); given(); say(); }
  const list = KINDS.filter((k) => (o.task.topic === "acordes" ? chordKind(k) === k : k !== "harp")), sel = h("select", { "aria-label": "Instrumento para contestar" }, ...list.map((k) => h("option", { value: k, selected: k === kind }, nameOfAny(k)))) as HTMLSelectElement;
  sel.onchange = () => { if (over) return; kind = sel.value as Kind; o.prefs["oido:kind"] = kind; o.savePrefs(); build(); };
  el.append(sel, host, T.bar, info); queueMicrotask(build); return { el, stop: () => { over = true; st.dispose(); } };
}
