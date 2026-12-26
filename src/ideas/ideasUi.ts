// Ventana de Ideas, junto a la partitura: siguiente acorde, otros acordes para el mismo lugar, por qué suena así, cambiar
// de tono y revisor. Cada propuesta se escucha en su contexto, se explica y se deshace como cualquier cambio.
import "../compose/compose.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { seg } from "../compose/ui";
import type { Op } from "../score/model";
import { keysVoicing } from "../score/chords";
import { chordName } from "../compose/harmonize";
import { parseChord } from "../modules/escenario/chart";
import { barChordOps, writtenChords } from "../modules/escenario/live";
import { DEFAULT_MIX, GENRES, nearKeys, nextIdeas, routes, swaps, why, type Idea, type Key, type Mix } from "./armonia";
import { around, keyNear, live, melodyAt, review, styleOf, type Issue, type Live } from "./vivo";

export type Tab = "sigue" | "cambia" | "porque" | "modula" | "revisa";
/** Suena una lista de acordes, uno por compás. */
export async function hear(names: string[], bpm: number, beats = 4) {
  const { ctx, playBar } = await import("../band/synth"), a = ctx(), q = 60 / Math.max(60, Math.min(160, bpm)); let t = a.currentTime + 0.08;
  for (const n of names) { const c = parseChord(n); if (!c) continue; const len = Math.min(beats, 4); playBar([{ t: 0, inst: "comp", len: len * 0.95, vel: 0.9, midi: keysVoicing(c.root, c.type, 5, 4) }, { t: 0, inst: "bass", len: len * 0.9, vel: 0.9, midi: [36 + ((c.bass ?? c.root) % 12)] }], t, q, { drums: 0, bass: 0.8, comp: 1 }); t += len * q; }
}
/** Los acordes en el instrumento y cuánto se mueve la mano de uno a otro. */
export async function ver(s: Pick<Sheets["c"], "prefs" | "savePrefs" | "toast"> & { ed?: Sheets["c"]["ed"] }, title: string, names: string[], at0 = 0, acts?: { label: string; run: () => void }[]) {
  const chords = names.flatMap((n) => { const c = parseChord(n); return c ? [{ ...c, name: n }] : []; }); if (!chords.length) return;
  try { (await import("../modules/aprende/posturaUi")).openChords3D({ title, chords, at: at0, prefs: s.prefs, savePrefs: s.savePrefs, track: s.ed?.track, acts }); } catch { s.toast("No se pudo abrir el visor: revisa tu conexión.", true); }
}
export const readMix = (P: Record<string, unknown>): Mix => ({ ...DEFAULT_MIX, ...((P["ideas:mezcla"] as Mix) ?? {}) });
export const LEVEL: Record<Idea["level"], string> = { común: "Común", interesante: "Menos usado", sorpresa: "Sorpresa" };

let style: ReturnType<typeof styleOf> | undefined;
/** Cómo se mueven los acordes en tus otras hojas (se calcula una vez, en el dispositivo). */
export async function myStyle() { if (!style) try { const { charts } = await import("../modules/escenario/store"); style = styleOf((await charts()).map((c) => c.text)); } catch { style = new Map(); } return style; }

/** Lo que comparten la ventana y el acorde fantasma: siempre sobre la canción abierta y su estado de ahora. */
function engineOf(s: Sheets) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
  const now = (): Live => live(ed.score, ed.rev, ((P["taller:keys"] as Record<string, Key>) ?? {})[c.songId ?? ""] ?? null);
  const fresh = (b: number) => b >= ed.score.masterBars.length || !writtenChords(ed.score).get(b)?.length;
  /** Compás donde caería la siguiente idea: el del cursor si no tiene acorde; si tiene, el que sigue. */
  const slot = () => (fresh(ed.cursor.b) ? ed.cursor.b : ed.cursor.b + 1);
  const ideasFor = (b: number, l: Live) => { const a = around(l, b, -0.5), prev = a.now, k = keyNear(ed.score, l, Math.min(b, ed.score.masterBars.length - 1)); return { prev, list: nextIdeas({ prev: prev?.name ?? null, before: prev ? around(l, prev.b, prev.q).prev?.name : null, key: k, mix: readMix(P), song: l.moves, style, melody: b < ed.score.masterBars.length ? melodyAt(ed.score, b) : null }) }; };
  const ghost = () => {
    if (P["ideas:fantasma"] !== true || !c.songId) { c.setGhost(null); return; }
    const b = slot(); if (b >= ed.score.masterBars.length || !fresh(b)) { c.setGhost(null); return; }
    const l = now(), x = l.written ? ideasFor(b, l).list[0] : null;
    c.setGhost(x ? { b, name: x.name, accept: () => { ed.commit(barChordOps(ed.score, b, [{ q: 0, name: x.name }])); ed.setCursor({ b: Math.min(b + 1, ed.score.masterBars.length - 1), i: 0 }); } } : null);
  };
  return { now, fresh, slot, ideasFor, ghost };
}
let ghostT = 0, ghostKey = "", wired = false;
/** Acorde fantasma: vive aunque la ventana esté cerrada; sigue al cursor y a los cambios. */
export function watchGhost(s: Sheets) {
  if (wired) return; wired = true; const ed = s.c.ed; void myStyle();
  const run = () => { const k = `${ed.rev}:${ed.cursor.b}:${s.c.songId}:${s.c.prefs["ideas:fantasma"]}`; if (k === ghostKey) return; ghostKey = k; engineOf(s).ghost(); };
  void ed.onChange(() => { clearTimeout(ghostT); ghostT = window.setTimeout(run, 250); }); run();
}
export function ideasSheet(s: Sheets, tab0?: Tab) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>; let tab: Tab = tab0 ?? (P["ideas:tab"] as Tab) ?? "sigue", mix = readMix(P);
  const saved = () => ((P["taller:keys"] as Record<string, Key>) ?? {}), song = c.songId ?? "", now = () => engineOf(s).now(), keyTxt = (k: Key) => `${chordName(k.pc, "", k)} ${k.minor ? "menor" : "mayor"}`;
  const body = h("div", { class: "id-body" }), head = h("p", { class: "id-key" }), bpm = () => Math.round(ed.tempoHere), beatsOf = (b: number) => { const m = ed.score.masterBars[b]; return (m.timeSignatureNumerator * 4) / m.timeSignatureDenominator; };
  const write = (b: number, name: string, msg: string) => { const ops: Op[] = b >= ed.score.masterBars.length ? [{ k: "barIns", at: ed.score.masterBars.length } as Op] : []; if (ops.length) ed.commit(ops); ed.commit(barChordOps(ed.score, b, [{ q: 0, name }])); ed.setCursor({ b, i: 0 }); c.toast(msg); draw(); };
  const E = engineOf(s), { fresh, slot, ideasFor } = E, ghost = E.ghost, ghostOn = () => P["ideas:fantasma"] === true;

  // ---------- vistas ----------
  const mixBox = () => {
    const sel = (k: "a" | "b", label: string) => { const el = h("select", { id: `id-${k}`, "aria-label": label, onchange: () => { mix = { ...mix, [k]: el.value }; keep(); } }, ...GENRES.map((g) => h("option", { value: g.id, selected: g.id === mix[k] }, g.name))) as HTMLSelectElement; return el; };
    const keep = () => { P["ideas:mezcla"] = mix; c.savePrefs(); txt(); drawList(); ghost(); }, name = (x: string) => GENRES.find((g) => g.id === x)?.name ?? "", sum = h("small");
    const txt = () => { const p = Math.round(mix.share * 100); sum.textContent = mix.a === mix.b || !p ? name(mix.a) : p === 100 ? name(mix.b) : `${100 - p} % ${name(mix.a)}, ${p} % ${name(mix.b)}`; };
    const range = (label: string, v: number, l: string, r: string, on: (v: number) => void) => h("label", { class: "id-range" }, h("span", null, l), h("input", { type: "range", min: 0, max: 100, step: 10, value: Math.round(v * 100), "aria-label": label, oninput: (e: Event) => { on(Number((e.target as HTMLInputElement).value) / 100); keep(); } }), h("span", null, r)); txt();
    return h("details", { class: "id-mix", open: P["ideas:abierto"] === true, ontoggle: (e: Event) => { P["ideas:abierto"] = (e.target as HTMLDetailsElement).open; c.savePrefs(); } }, h("summary", null, "Género: ", sum), h("div", { class: "id-two" }, sel("a", "Primer género"), sel("b", "Segundo género")), range("Mezcla de los dos géneros", mix.share, "Primero", "Segundo", (v) => { mix = { ...mix, share: v }; }), range("Cuánto pesa el género", mix.genre, "Lo que ya escribí", "Muy del género", (v) => { mix = { ...mix, genre: v }; }));
  };
  const card = (name: string, sub: string, text: string, ...acts: HTMLElement[]) => h("article", { class: "tl-card id-card" }, h("div", { class: "tl-head" }, h("b", null, name), h("small", null, sub)), h("p", null, text), h("div", { class: "inline" }, ...acts));
  const listBox = h("div", { class: "tl-list" }); let drawList = () => {};
  const sigue = () => {
    drawList = () => {
      const b = slot(), l = now(), { prev, list } = ideasFor(b, l);
      listBox.replaceChildren(h("p", { class: "note" }, prev ? `Para el compás ${b + 1}, después de ${prev.name}${l.written ? "" : " (deducido de tus notas)"}.` : `Para empezar, en el compás ${b + 1}.`), ...list.map((x) => card(x.name, `${x.roman} · ${LEVEL[x.level]}`, x.why,
        h("button", { class: "ghost", "aria-label": `Oír ${x.name}`, onclick: () => void hear([...(prev ? [prev.name] : []), x.name], bpm(), beatsOf(Math.min(b, ed.score.masterBars.length - 1))) }, "Oír"), h("button", { class: "ghost", "aria-label": `Ver ${x.name} en 3D`, onclick: () => void ver(c, prev ? `De ${prev.name} a ${x.name}` : x.name, [...(prev ? [prev.name] : []), x.name], prev ? 1 : 0, [{ label: `Escribir en el ${b + 1}`, run: () => write(b, x.name, `${x.name} en el compás ${b + 1}.`) }]) }, "3D"), h("button", { "aria-label": `Escribir ${x.name} en el compás ${b + 1}`, onclick: () => write(b, x.name, `${x.name} en el compás ${b + 1}.`) }, "Escribir"))));
    }; drawList();
    const g = h("input", { type: "checkbox", id: "id-ghost", checked: ghostOn(), onchange: () => { P["ideas:fantasma"] = g.checked; c.savePrefs(); ghost(); c.toast(g.checked ? "El siguiente acorde aparece en gris sobre el compás. Tab o un toque lo escribe." : "Sin acordes fantasma."); } }) as HTMLInputElement;
    return [mixBox(), listBox, h("label", { class: "check", for: "id-ghost" }, g, " Mostrar el siguiente acorde en gris mientras escribo")];
  };
  const cambia = () => {
    const l = now(), a = around(l, ed.cursor.b, (ed.beat?.playbackStart ?? 0) / 960); if (!a.now) return [h("p", { class: "note" }, "Aquí todavía no hay acorde. Empieza por «Sigue».")];
    const k = keyNear(ed.score, l, a.now.b), at = a.now, ls = swaps(at.name, k, a.next?.name ?? null, melodyAt(ed.score, at.b)), ctx = [a.prev?.name, "", a.next?.name];
    return [h("p", { class: "note" }, `En lugar de ${at.name}, compás ${at.b + 1}. ${melodyAt(ed.score, at.b) ? "Solo salen los que respetan tu melodía." : ""}`), ...(ls.length ? ls.map((x) => card(x.name, why(x.name, k).roman, x.why, h("button", { class: "ghost", "aria-label": `Oír ${x.name}`, onclick: () => void hear([ctx[0], x.name, ctx[2]].filter((y): y is string => !!y), bpm(), beatsOf(at.b)) }, "Oír"),
      h("button", { class: "ghost", "aria-label": `Ver ${x.name} en 3D`, onclick: () => void ver(c, `${x.name} en lugar de ${at.name}`, [ctx[0], x.name, ctx[2]].filter((n): n is string => !!n), ctx[0] ? 1 : 0) }, "3D"), h("button", { "aria-label": `Cambiar ${at.name} por ${x.name}`, onclick: () => { const here = (writtenChords(ed.score).get(at.b) ?? []).map((y) => ({ q: y.q, name: Math.abs(y.q - at.q) < 0.05 ? x.name : y.name })); ed.commit(barChordOps(ed.score, at.b, here.length ? here : [{ q: at.q, name: x.name }])); c.toast(`${at.name} ahora es ${x.name}.`); draw(); } }, "Cambiar"))) : [h("p", { class: "note" }, "No encontré otro que le quede a esta melodía.")])];
  };
  const porque = () => {
    const l = now(), a = around(l, ed.cursor.b, (ed.beat?.playbackStart ?? 0) / 960); if (!a.now) return [h("p", { class: "note" }, "Aquí no hay acorde que explicar.")];
    const k = keyNear(ed.score, l, ed.cursor.b), w = why(a.now.name, k, a.next?.name, a.prev?.name), mod2 = k.pc !== l.key.pc || k.minor !== l.key.minor;
    return [h("div", { class: "id-why" }, h("div", { class: "id-flow" }, a.prev ? h("span", null, a.prev.name) : null, h("b", null, a.now.name), a.next ? h("span", null, a.next.name) : null), h("p", { class: "id-fn" }, `${w.roman}${w.fn ? ` · ${w.fn}` : ""}`), ...(mod2 ? [h("p", null, `Alrededor de este compás la canción se siente en ${keyTxt(k)}, no en ${keyTxt(l.key)}.`)] : []), ...w.lines.map((x) => h("p", null, x)), l.written ? null : h("p", { class: "note" }, "El acorde se dedujo de tus notas: no está escrito.")), h("div", { class: "inline" }, h("button", { onclick: () => void hear([a.prev?.name, a.now!.name, a.next?.name].filter((x): x is string => !!x), bpm(), beatsOf(ed.cursor.b)) }, "Oírlo en su lugar"), h("button", { class: "ghost", onclick: () => void s.chords(9, 1, a.now!.name) }, "Ver sus notas y formas"))];
  };
  let target: string | null = null;
  const modula = () => {
    const l = now(), from = keyNear(ed.score, l, ed.cursor.b), keys = nearKeys(from), cur = keys.find((x) => x.name === target) ?? keys.find((x) => x.key.minor === from.minor && x.key.pc === (from.pc + 2) % 12) ?? keys[0], list = h("div", { class: "tl-list" }), at = slot();
    const sel = h("select", { id: "id-to", onchange: () => { target = sel.value; draw(); } }, ...([["Vecinos", keys.filter((x) => x.far < 2)], ["Más lejos", keys.filter((x) => x.far >= 2 && x.far < 4)], ["Lejanos", keys.filter((x) => x.far >= 4)]] as const).map(([g, ks]) => h("optgroup", { label: g }, ...ks.map((x) => h("option", { value: x.name, selected: x.name === cur.name }, keyTxt(x.key)))))) as HTMLSelectElement;
    list.append(...routes(from, cur.key).map((r) => card(r.chords.join("  "), r.name, r.why, h("button", { class: "ghost", "aria-label": `Oír la ruta ${r.name}`, onclick: () => void hear(r.chords, bpm()) }, "Oír"), h("button", { class: "ghost", "aria-label": `Ver la ruta ${r.name} en 3D`, onclick: () => void ver(c, r.name, r.chords) }, "3D"), h("button", { "aria-label": `Escribir la ruta ${r.name}`, onclick: () => {
      const names = r.chords.slice(1), used = names.filter((_, i) => !fresh(at + i)).length; if (used && !confirm(`${used} de esos compases ya ${used === 1 ? "tiene" : "tienen"} acorde. ¿Los cambio? Se puede deshacer.`)) return;
      const ins: Op[] = []; for (let i = ed.score.masterBars.length; i < at + names.length; i++) ins.push({ k: "barIns", at: i } as Op); if (ins.length) ed.commit(ins); ed.commit(names.flatMap((n, i) => barChordOps(ed.score, at + i, [{ q: 0, name: n }]))); c.toast(`Escrito del compás ${at + 1} al ${at + names.length}.`); draw();
    } }, `Escribir desde el ${at + 1}`))));
    return [h("p", { class: "note" }, `Estás en ${keyTxt(from)}.`), h("div", { class: "field" }, h("label", { for: "id-to" }, "Llegar a"), sel), list];
  };
  const why3d = async (x: Issue) => {
    const tr = ed.score.tracks[x.t], beat = tr?.staves[0].bars[x.b]?.voices[x.v]?.beats[x.i]; if (!beat) return;
    const fix = (x.fix?.ops ?? []).flatMap((o) => (o.k === "fret" ? [{ string: o.str, fret: o.fret }] : []));
    try { await (await import("../modules/aprende/posturaUi")).openWhy3D({ prefs: P, track: tr, bar: x.b, beat, text: x.text, fix, label: x.fix?.label, accept: x.fix ? () => { ed.commit(x.fix!.ops); c.toast(`${x.fix!.label}: hecho. Se puede deshacer.`); draw(); } : undefined, go: () => ed.setCursor({ t: x.t, b: x.b, v: x.v, i: x.i }) }); } catch { c.toast("No se pudo abrir el visor: revisa tu conexión.", true); }
  };
  const revisa = () => {
    const l = now(), is = review(ed.score, l), NAME = { choque: "Choque", cruce: "Cruce", mano: "Mano", rango: "Rango" }, own = is.filter((x) => x.t === ed.cursor.t).length;
    if (!is.length) return [h("p", null, l.written ? "No encontré notas que peleen con los acordes, cruces ni pasajes incómodos." : "No encontré cruces ni pasajes incómodos. Para revisar choques, escribe los acordes de la canción.")];
    return [h("p", { class: "note" }, `${is.length} ${is.length === 1 ? "lugar" : "lugares"} para revisar${own && own < is.length ? `, ${own} en esta pista` : ""}. Un choque puede ser a propósito: tú decides.${l.written ? "" : " Sin acordes escritos no reviso choques."}`), ...is.slice(0, 40).map((x) => card(`Compás ${x.b + 1}`, `${NAME[x.kind]} · ${ed.score.tracks[x.t].name}`, x.text, h("button", { class: "ghost", onclick: () => ed.setCursor({ t: x.t, b: x.b, v: x.v, i: x.i }) }, "Ir"), ...(x.kind === "mano" ? [h("button", { class: "ghost", "aria-label": `Ver en 3D el compás ${x.b + 1}`, onclick: () => void why3d(x) }, "3D")] : []), ...(x.fix ? [h("button", { onclick: () => { ed.commit(x.fix!.ops); c.toast(`${x.fix!.label}: hecho. Se puede deshacer.`); draw(); } }, x.fix.label)] : []))), ...(is.length > 40 ? [h("p", { class: "note" }, `Y ${is.length - 40} más. Arregla estos y aparecen los demás.`)] : [])];
  };
  const draw = () => { const l = now(); head.textContent = `${keyTxt(l.key)}${saved()[song] ? "" : l.conf < 0.3 ? ", con duda" : ""}`; body.replaceChildren(...({ sigue, cambia, porque, modula, revisa } as Record<Tab, () => (HTMLElement | null)[]>)[tab]().filter((x): x is HTMLElement => !!x)); };
  const keys = nearKeys(now().key), keySel = h("select", { "aria-label": "Corregir la tonalidad", onchange: () => { const all = saved(); if (!keySel.value) delete all[song]; else { const [pc, mi] = keySel.value.split("|").map(Number); all[song] = { pc, minor: mi === 1 }; } P["taller:keys"] = all; c.savePrefs(); draw(); ghost(); } }, h("option", { value: "" }, "Tono: automático"), ...[{ key: now().key }, ...keys].sort((a, b) => Number(a.key.minor) - Number(b.key.minor) || a.key.pc - b.key.pc).map((x) => h("option", { value: `${x.key.pc}|${x.key.minor ? 1 : 0}`, selected: !!saved()[song] && saved()[song].pc === x.key.pc && saved()[song].minor === x.key.minor }, keyTxt(x.key)))) as HTMLSelectElement;
  draw();
  s.panel("Ideas", "dock", h("div", { class: "id-top" }, head, keySel), seg<Tab>("Ideas", [["sigue", "Sigue"], ["cambia", "Cambiar"], ["porque", "¿Por qué?"], ["modula", "Modular"], ["revisa", "Revisar"]], tab, (v) => { tab = v; P["ideas:tab"] = v; c.savePrefs(); draw(); }), body);
  s.onCursor(() => { if (tab !== "revisa") draw(); });
  watchGhost(s); void myStyle().then(() => { if (body.isConnected && tab === "sigue") draw(); ghost(); });
}
