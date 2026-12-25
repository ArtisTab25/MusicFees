// El visor dentro de otras ventanas: una o dos escenas con los mismos pasos. Al cerrar, todo queda como estaba.
import { h, icon } from "../../ui/dom";
import { Stage3D } from "./scene";
import { handBones, handSize, setSkin } from "./hand";
import { buildKind, nameOfAny, showLick, soundLick } from "./leccionUi";
import { dialog } from "./reporte";
import { arrange, fretChecker, isFret, KINDS, keyChecker, type FretKind, type Kind, type Problem } from "./revisar";
import { INSTS, nameOf } from "./digitacion";
import { badSpots, change, chordKind, chordPath, chordShapes, fretsLick, levelOf, modelOf, spotOf, trackLicks, type ChordLike } from "./posturas";
import { isPercKind, type AnyKind, type Lick } from "./lecciones";
import { tuningFor } from "./registro";
import type * as at from "@coderline/alphatab";

type Mark = { string: number; fret: number } | { midi: number } | { part: string };
export interface Step3 { lick: Lick; /** momento, para que dos escenas vayan juntas */ tick?: number; title: string; say?: string; bad?: Mark[]; got?: Mark[]; gotText?: string }
export interface Scene3 { name: string; kind: AnyKind; tuning?: number[]; steps: Step3[] }
export interface PosturaOpts { title: string; note?: string; scenes: Scene3[]; at?: number; /** controles arriba del dibujo */ top?: HTMLElement[]; acts?: { label: string; run: () => void }[]; prefs?: Record<string, unknown>; lefty?: boolean; onClose?: () => void }
const RED = "#c2362b";

/** Una o dos escenas en una ventana. Devuelve cómo cambiarlas sin cerrarla. */
export function openPostura(o: PosturaOpts): { set: (scenes: Scene3[], at?: number, note?: string) => void; close: () => void } {
  if (o.prefs) setSkin(Number(o.prefs["learn:skin"] ?? 1)); const lefty = o.lefty ?? o.prefs?.["learn:lefty"] === true;
  let scenes = o.scenes, at = o.at ?? 0, stages: { st: Stage3D; el: HTMLElement; say: HTMLElement; key: string }[] = [], alive = true;
  const box = h("div", { class: "pos-escenas" }), title = h("p", { class: "lab-text", "aria-live": "polite" }), note = h("p", { class: "lab-note" }, o.note ?? ""), seek = h("input", { type: "range", min: 0, max: 0, step: 1, "aria-label": "Paso" }) as HTMLInputElement, count = h("output", { class: "learn-at" });
  const prev = h("button", { class: "ibtn", "aria-label": "Paso anterior", onclick: () => go(at - 1) }, icon("prev", 20)), next = h("button", { class: "ibtn", "aria-label": "Paso siguiente", onclick: () => go(at + 1) }, icon("next", 20)), bar = h("div", { class: "learn-step" }, prev, seek, next, count);
  // Con dos escenas, los pasos son los momentos en que cualquiera de las dos toca.
  const times = () => (scenes.length > 1 && scenes.every((s) => s.steps.every((x) => x.tick !== undefined)) ? [...new Set(scenes.flatMap((s) => s.steps.map((x) => x.tick!)))].sort((a, b) => a - b) : null);
  const stepAt = (s: Scene3, i: number): Step3 | null => { const T = times(); if (!T) return s.steps[Math.min(i, s.steps.length - 1)] ?? null; let r: Step3 | null = null; for (const x of s.steps) if (x.tick! <= T[i]) r = x; return r; };
  const len = () => times()?.length ?? Math.max(1, ...scenes.map((s) => s.steps.length));
  function build() {
    const want = scenes.map((s) => `${s.kind}|${s.tuning ?? ""}`); if (stages.length !== scenes.length) { stages.forEach((x) => x.st.dispose()); stages = []; box.replaceChildren(); }
    scenes.forEach((s, i) => {
      if (!stages[i]) { const el = h("div", { class: "learn-3d lab-3d" }), say = h("p", { class: "pos-say" }), head = h("b"); box.append(h("section", { "aria-label": s.name }, scenes.length > 1 ? head : null, el, say)); try { stages[i] = { st: new Stage3D(el), el, say, key: "" }; } catch { el.replaceChildren(h("p", null, "Este dispositivo no puede dibujar en 3D.")); stages[i] = { st: null as unknown as Stage3D, el, say, key: "x" }; } }
      const x = stages[i]; const b = x.el.previousElementSibling; if (b) b.textContent = s.name; if (!x.st || x.key === want[i]) return; x.key = want[i]; const perc = isPercKind(s.kind); x.st.setView(perc ? "tab" : isFret(s.kind as Kind) || innerWidth < 700 ? "close" : "tab"); buildKind(x.st, s.kind, { lefty, tuning: s.tuning, frets: isFret(s.kind as Kind) ? 22 : undefined }); if (isFret(s.kind as Kind)) x.st.setRight(false);
    });
  }
  function go(i: number, sound = false) {
    const n = len(); at = Math.max(0, Math.min(n - 1, i)); seek.max = String(n - 1); seek.value = String(at); bar.hidden = n < 2; count.textContent = `${at + 1}/${n}`; const main = scenes.map((s) => stepAt(s, at)).find(Boolean); title.textContent = main?.title ?? "";
    scenes.forEach((s, k) => { const x = stages[k], p = stepAt(s, at); if (!x?.st) return; x.say.textContent = p ? p.say ?? p.lick.text : "Aquí no toca."; x.say.classList.toggle("bad", !!p?.bad?.length || !!p?.got?.length); showLick(x.st, p?.lick ?? { midis: [], text: "", frets: [], ...(s.kind === "keys" ? { keys: [], frets: undefined } : {}) }); if (p?.bad) x.st.flag(p.bad, "!", RED); if (p?.got) x.st.flag(p.got, p.gotText ?? "×", RED); });
    if (sound) hear();
  }
  const hear = () => { const s = scenes.find((q) => stepAt(q, at)); const p = s && stepAt(s, at); if (s && p) soundLick(s.kind, p.lick); };
  let run = 0; const all = h("button", { class: "sbtn", onclick: () => { if (run) { clearInterval(run); run = 0; all.textContent = "Tocar todo"; return; } go(0, true); all.textContent = "Parar"; run = window.setInterval(() => { if (!alive || at >= len() - 1) { clearInterval(run); run = 0; all.textContent = "Tocar todo"; return; } go(at + 1, true); }, 900); } }, "Tocar todo");
  seek.oninput = () => go(Number(seek.value));
  const d = dialog(o.title, "lab pos", note, ...(o.top ?? []), box, bar, title, h("div", { class: "lab-acts" }, h("button", { class: "sbtn", onclick: hear }, "Oír"), all, ...(o.acts ?? []).map((a) => h("button", { class: "sbtn", onclick: () => { d.close(); a.run(); } }, a.label))));
  d.onClose(() => { alive = false; clearInterval(run); stages.forEach((x) => x.st?.dispose()); o.onClose?.(); });
  const set = (s: Scene3[], i = 0, t?: string) => { scenes = s; if (t !== undefined) note.textContent = t; note.hidden = !note.textContent; all.hidden = len() < 2; build(); go(i); };
  set(scenes, at); return { set, close: d.close };
}

// ---------- acordes ----------
const CHORD_KINDS = (): Kind[] => KINDS.filter((k) => k === "keys" || (isFret(k) && !!tuningFor(k)));
const kindSelect = (cur: Kind, on: (k: Kind) => void) => { const s = h("select", { "aria-label": "Instrumento" }, ...CHORD_KINDS().map((k) => h("option", { value: k, selected: k === cur }, nameOfAny(k)))) as HTMLSelectElement; s.onchange = () => on(s.value as Kind); return h("div", { class: "lab-pick" }, s); };
export interface Named extends ChordLike { name: string }
interface Common { prefs: Record<string, unknown>; savePrefs: () => void; /** pista abierta, para empezar en su instrumento */ track?: at.model.Track }
const firstKind = (c: Common): Kind => chordKind((c.prefs["pos:kind"] as AnyKind) ?? (c.track && !c.track.staves[0].isPercussion ? modelOf(c.track) : "acoustic"));
/** Una serie de acordes: la postura de cada uno y cuánto se mueve la mano entre ellos. */
export function openChords3D(o: Common & { title: string; chords: Named[]; at?: number; acts?: { label: string; run: () => void }[] }) {
  let kind = firstKind(o); const make = (): Scene3[] => { const l = chordPath(kind, o.chords); return [{ name: nameOfAny(kind), kind, steps: l.map((lick, i) => ({ lick, title: o.chords[i].name, say: `${i && l[i - 1].midis.length && lick.midis.length ? `Desde ${o.chords[i - 1].name}: ${change(l[i - 1], lick).text}. ` : ""}${lick.text}` })) }]; };
  let at0 = o.at ?? 0; const w = openPostura({ title: o.title, scenes: make(), at: at0, prefs: o.prefs, acts: o.acts, top: [kindSelect(kind, (k) => { kind = k; o.prefs["pos:kind"] = k; o.savePrefs(); w.set(make(), at0); })] }); at0 = 0;
}
/** Un acorde en dos formas, para compararlas. */
export function openForms3D(o: Common & { chord: Named; /** trastes de la forma que se abrió (aguda → grave) */ frets?: number[]; insert?: (frets: number[]) => void }) {
  const six = (k: Kind) => isFret(k) && tuningFor(k)!.join() === tuningFor("acoustic")!.join(); let kind = firstKind(o); if (o.frets && !six(kind)) kind = "acoustic";
  let list: Lick[] = [], a = 0, b = 1; const load = () => { list = chordShapes(kind, o.chord); a = 0; if (o.frets && six(kind)) { const mine = fretsLick(kind as FretKind, o.frets); const i = list.findIndex((l) => l.midis.join() === mine.midis.join() && l.frets!.map((x) => x.string).join() === mine.frets!.map((x) => x.string).join()); if (i < 0) list.unshift(mine); else a = i; } b = list.length > 1 ? (a ? 0 : 1) : 0; };
  const nm = (l: Lick, i: number) => { if (kind === "keys") return ["Fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión"][i] ?? `Forma ${i + 1}`; const fr = l.frets!.filter((x) => x.fret > 0).map((x) => x.fret), lv = levelOf(kind, l, o.chord); return `${l.frets!.some((x) => !x.fret) && (!fr.length || Math.min(...fr) <= 4) ? "Abierta" : `Traste ${fr.length ? Math.min(...fr) : 0}`}${lv ? `, ${lv.toLowerCase()}` : ""}`; };
  const A = h("select", { "aria-label": "Forma A" }) as HTMLSelectElement, B = h("select", { "aria-label": "Forma B" }) as HTMLSelectElement, pair = h("div", { class: "lab-pick pos-par" }, A, B), draw = () => { for (const [s, v, t] of [[A, a, "A"], [B, b, "B"]] as const) s.replaceChildren(...list.map((l, i) => h("option", { value: i, selected: i === v }, `${t}: ${nm(l, i)}`))); pair.hidden = list.length < 2; };
  const scenes = (): Scene3[] => (list.length ? [a, ...(list.length > 1 ? [b] : [])].map((i, k) => ({ name: `${k ? "B" : "A"} · ${nm(list[i], i)}`, kind, steps: [{ lick: list[i], title: o.chord.name }] })) : [{ name: nameOfAny(kind), kind, steps: [] }]);
  const note = () => (list.length > 1 ? `De A a B: ${change(list[a], list[b]).text}.` : list.length ? "Solo encontré una forma en este instrumento." : "No encontré una forma cómoda en este instrumento.");
  load(); draw(); const redo = () => { draw(); w.set(scenes(), 0, note()); }; A.onchange = () => { a = Number(A.value); redo(); }; B.onchange = () => { b = Number(B.value); redo(); };
  const fr = (i: number) => { const f = new Array(6).fill(-1); for (const x of list[i]?.frets ?? []) f[6 - x.string] = x.fret; return f as number[]; }, put = (k: "A" | "B") => ({ label: `Insertar ${k}`, run: () => { if (six(kind) && list.length) o.insert!(fr(k === "A" ? a : b)); } });
  const w = openPostura({ title: `${o.chord.name} en 3D`, note: note(), scenes: scenes(), prefs: o.prefs, acts: o.insert && six(kind) ? [put("A"), ...(list.length > 1 ? [put("B")] : [])] : [], top: [kindSelect(kind, (k) => { kind = k; o.prefs["pos:kind"] = k; o.savePrefs(); load(); redo(); }), pair] });
}

// ---------- pasajes ----------
const tun = (tr: at.model.Track, k: AnyKind) => (tr.staves[0].isStringed && isFret(k as Kind) ? tr.staves[0].tuning.slice() : undefined);
/** La versión original y la adaptada, golpe por golpe, antes de escribirla. */
export function openAdapt3D(o: { prefs: Record<string, unknown>; from: at.model.Track; made: at.model.Track; a: number; z: number; name: string; accept: () => void }) {
  const one = (tr: at.model.Track, name: string): Scene3 => { const kind = modelOf(tr); return { name, kind, tuning: tun(tr, kind), steps: trackLicks(tr, o.a, Math.min(o.z, o.a + 31), kind).map((x) => ({ lick: x.lick, tick: x.tick, title: `Compás ${x.bar + 1}` })) }; };
  openPostura({ title: "Antes y después", note: `${o.z - o.a > 31 ? "Los primeros 32 compases. " : ""}Todavía no se escribe nada.`, prefs: o.prefs, scenes: [one(o.from, `Original: ${nameOfAny(modelOf(o.from))}`), one(o.made, `Adaptada: ${o.name}`)], acts: [{ label: `Escribir para ${o.name}`, run: o.accept }] });
}
/** Por qué es incómoda una postura: señala el dedo y, si hay arreglo, lo pone al lado. */
export async function openWhy3D(o: { prefs: Record<string, unknown>; track: at.model.Track; bar: number; beat: at.model.Beat; text: string; /** trastes propuestos por cuerda */ fix?: { string: number; fret: number }[]; label?: string; accept?: () => void; go: () => void }) {
  const kind = modelOf(o.track), T = tun(o.track, kind), l = trackLicks(o.track, o.bar, o.bar, kind), i = Math.max(0, l.findIndex((x) => x.beat === o.beat)), lick = l[i]?.lick; if (!lick) return;
  let ps: Problem[] = []; const n = T?.length ?? tuningFor(kind)?.length ?? 6; try { const H = await handBones(); if (lick.frets && isFret(kind as Kind)) ps = fretChecker(kind as FretKind, n, 22, H, handSize)(lick.frets); else if (lick.keys) ps = keyChecker(H, handSize)(lick.keys); } catch { /* sin mano: queda el texto */ }
  const why = ps.length ? `${o.text} ${ps.map((p) => p.text[0].toUpperCase() + p.text.slice(1)).join("; ")}.` : `${o.text} La mano del dibujo llega, pero es un estiramiento.`, scenes: Scene3[] = [{ name: "Como está", kind, tuning: T, steps: [{ lick, title: `Compás ${o.bar + 1}`, say: why, bad: lick.frets ? (ps.length ? badSpots(lick, ps) : ends(lick)) : [] }] }];
  if (o.fix?.length && T) { const f = new Array(n).fill(-1); for (const x of o.fix) f[n - x.string] = x.fret; scenes.push({ name: o.label ?? "Propuesta", kind, tuning: T, steps: [{ lick: fretsLick(kind as FretKind, f, T), title: `Compás ${o.bar + 1}` }] }); }
  openPostura({ title: "Por qué es incómodo", prefs: o.prefs, scenes, acts: [...(o.accept && o.fix?.length ? [{ label: o.label ?? "Aplicar", run: o.accept }] : []), { label: "Ir a la nota", run: o.go }] });
}
/** Las dos notas que más separan la mano. */
const ends = (l: Lick): Mark[] => { const on = l.frets!.filter((x) => x.fret > 0).sort((a, b) => a.fret - b.fret); return on.length > 1 ? [on[0], on[on.length - 1]].map(({ string, fret }) => ({ string, fret })) : []; };
export interface Heard3 { tick: number; got: number | null; late: number }
/** Tu toma en el instrumento: la nota que iba y la que tocaste. */
export function openTake3D(o: { prefs: Record<string, unknown>; track: at.model.Track; bar: number; heard: Heard3[]; go: () => void }) {
  const kind = modelOf(o.track), T = tun(o.track, kind), L = trackLicks(o.track, o.bar, o.bar, kind), steps: Step3[] = L.map((x) => {
    const q = o.heard.find((e) => Math.abs(e.tick - x.tick) < 5), want = x.lick.midis.length ? Math.max(...x.lick.midis) : 0, base: Step3 = { lick: x.lick, title: `Compás ${o.bar + 1} · ${nameOf(want)}` }; if (!q) return base;
    if (q.got === null) return { ...base, say: `${nameOf(want)}: no te la oí.`, bad: marks(kind, x.lick, want) };
    // La toma puede venir en otra octava (al cantar): se enseña en la octava de la nota que iba.
    const got = want + ((((q.got - want) % 12) + 18) % 12) - 6, off = got !== want, t = Math.abs(q.late) >= 40 ? ` ${Math.abs(Math.round(q.late))} ms ${q.late > 0 ? "tarde" : "antes"}.` : "";
    return off ? { ...base, say: `Ibas a ${nameOf(want)} y tocaste ${nameOf(got)}.${t}`, got: spot(kind, got, x.lick, T), gotText: "×" } : { ...base, say: `${nameOf(want)}: bien.${t}` };
  });
  const first = Math.max(0, steps.findIndex((s) => s.got || s.bad)); openPostura({ title: "Tu toma en el instrumento", note: "La mano enseña lo que iba. La marca roja es lo que tocaste.", prefs: o.prefs, scenes: [{ name: nameOfAny(kind), kind, tuning: T, steps }], at: first, acts: [{ label: "Ir al compás", run: o.go }] });
}
const marks = (k: AnyKind, l: Lick, midi: number): Mark[] => (l.frets ? l.frets.slice(-1).map(({ string, fret }) => ({ string, fret })) : k === "keys" ? [{ midi }] : l.inst?.[0]?.f?.keys.slice(0, 1).map((part) => ({ part })) ?? []);
function spot(k: AnyKind, midi: number, near: Lick, T?: number[]): Mark[] { if (k === "keys") return [{ midi }]; const s = spotOf(k, midi, near, T); if (s) return [{ string: s.string, fret: s.fret }]; if (k in INSTS) { const l = arrange(k as Kind, [[midi]])[0]; if (l.frets?.length) return l.frets.map(({ string, fret }) => ({ string, fret })); return (l.inst?.[0]?.f?.keys ?? []).filter((x) => !/^(blow|draw|push|pull)$/.test(x)).map((part) => ({ part })); } return []; }
