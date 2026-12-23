// Ventanas de la fase 19: «Buscar tarareando», «Banda que te sigue» y «Pídelo con palabras».
import "../compose/compose.css";
import "./viva.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { seg } from "../compose/ui";
import { levelBar } from "../audio/nivelUi";
import { inputChip } from "../audio/entradaUi";
import { micError } from "../audio/mic";
import { fromJson, kindOf, tempoAt } from "../score/model";
import { live } from "../ideas/vivo";
import { ordered } from "../score/clip";
import { STYLES, barHits } from "../band/band";
import { DEFAULT_PLAYERS, type Player } from "../band/percu";
import { songBars, songClave, styleOf } from "../band/cancion";
import { allTunes, delTune, find, linesOf, putTune, queryOf, sure, type Found, type QN, type Tune } from "./buscar";
import { Follower, gridOf, paceText, playOrder, wantsOf } from "./seguir";
import { ask, build, EXAMPLES, useful, type Asked, type Ctx } from "./pedir";
import type { Key } from "../arreglo/base";
import type { Timed } from "./tocar";

const keyOf = (s: Sheets): Key => { const c = s.c, P = c.prefs as Record<string, unknown>; return live(c.ed.score, c.ed.rev, ((P["taller:keys"] as Record<string, Key>) ?? {})[c.songId ?? ""] ?? null).key; };
const note = (t: string) => h("p", { class: "note" }, t);
/** Corre `fn` cuando la ventana se cierra (o se cambia por otra). */
const onGone = (el: HTMLElement, fn: () => void) => { const mo = new MutationObserver(() => { if (!el.isConnected) { mo.disconnect(); fn(); } }); mo.observe(document.body, { childList: true, subtree: true }); };

// ================================================================ Buscar tarareando
/** Pone al día las melodías guardadas en este dispositivo. */
async function refresh(s: Sheets, say: (t: string) => void): Promise<Tune[]> {
  const { localList, loadLocalDoc } = await import("../collab/cloud"), list = localList(), have = new Map((await allTunes()).map((t) => [t.id, t])), out: Tune[] = [];
  for (const t of have.values()) if (!list.some((e) => e.id === t.id)) await delTune(t.id);
  const todo = list.filter((e) => e.id !== s.c.songId && have.get(e.id)?.t !== e.updated); let n = 0;
  for (const e of list) {
    if (e.id === s.c.songId) continue; const old = have.get(e.id); if (old && old.t === e.updated) { out.push(old); continue; }
    say(`Leyendo melodías: ${++n} de ${todo.length}…`); await new Promise((r) => setTimeout(r, 0));
    try { const j = await loadLocalDoc(e.id); if (!j) continue; const t: Tune = { id: e.id, kind: "song", title: e.title || "Sin título", t: e.updated, lines: linesOf(fromJson(j)) }; await putTune(t); out.push(t); } catch { /* canción dañada: se salta */ }
  }
  // La abierta se lee como está ahora, aunque no se haya guardado.
  if (s.c.songId) out.push({ id: s.c.songId, kind: "song", title: s.c.ed.score.title || "Sin título", t: Date.now(), lines: linesOf(s.c.ed.score) });
  try { const { listIdeas } = await import("../compose/ideas"); for (const i of await listIdeas()) if (i.notes.length > 3) out.push({ id: i.id, kind: "idea", title: i.title, t: i.t, lines: [{ name: "Cuaderno", p: i.notes.map((x) => x.midi), on: i.notes.map((x) => x.start), bar: i.notes.map((x) => Math.floor(x.start / 4)) }] }); } catch { /* sin Cuaderno */ }
  return out;
}
/** Dibujo de una melodía: rayas a su altura. Las que casaron, en latón. */
function contour(p: number[], on: number[], a = 0, z = p.length - 1): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), i0 = Math.max(0, a - 3), i1 = Math.min(p.length - 1, z + 3), P = p.slice(i0, i1 + 1), lo = Math.min(...P), hi = Math.max(...P), t0 = on[i0], T = Math.max(0.5, on[i1] - t0 + 0.6), H = 40;
  svg.setAttribute("viewBox", `0 0 300 ${H}`); svg.setAttribute("class", "vv-line"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("preserveAspectRatio", "none");
  for (let i = i0; i <= i1; i++) { const r = document.createElementNS(NS, "rect"), x = ((on[i] - t0) / T) * 300, w = Math.max(3, (Math.min(2, (on[i + 1] ?? on[i] + 0.6) - on[i]) / T) * 300 - 1.5); for (const [k, v] of Object.entries({ x, y: H - 6 - ((p[i] - lo) / Math.max(1, hi - lo)) * (H - 10), width: w, height: 4, rx: 2, class: i >= a && i <= z ? "on" : "" })) r.setAttribute(k, String(v)); svg.append(r); }
  return svg;
}
export async function tararearSheet(s: Sheets) {
  const c = s.c, state = h("p", { class: "vv-state", "aria-live": "polite" }, "Preparando tus melodías…"), res = h("div", { class: "vv-res" }), rec = h("button", { class: "primary vv-rec", disabled: true }) as HTMLButtonElement;
  let tunes: Tune[] = [], r: import("../compose/recorder").Recorder | null = null, timer = 0, busy = false;
  const idle = () => { rec.replaceChildren(icon("mic", 22), "Tararear"); rec.classList.remove("on"); rec.disabled = busy; };
  const sel = () => { const { ed } = c; if (!ed.sel || kindOf(ed.track) === "drums") return null; const { s: a, e } = ordered(ed.sel), l = linesOf(ed.score).length ? ed.track.staves[0].bars.slice(a.b, e.b + 1) : [], q: QN[] = []; for (const bar of l) for (const x of bar.voices[0]?.beats ?? []) if (x.notes.length && !x.notes.every((n) => n.isTieDestination)) q.push({ p: Math.max(...x.notes.map((n) => n.realValue)), on: ((ed.score.masterBars[bar.index]?.start ?? 0) + x.playbackStart) / 960 }); return q.length > 3 ? { q: q.slice(0, 40), a: a.b, z: e.b } : null; };
  const hear = async (f: Found) => { const { ctx, playBar } = await import("../band/synth"), a = ctx(), l = f.line, q = f.tune.kind === "idea" ? 0.5 : 0.55, t0 = l.on[f.from]; playBar(Array.from({ length: Math.min(24, f.to - f.from + 1) }, (_, i) => { const k = f.from + i; return { t: l.on[k] - t0, inst: "comp" as const, len: Math.min(2, (l.on[k + 1] ?? l.on[k] + 1) - l.on[k]), vel: 1.3, midi: [l.p[k]] }; }), a.currentTime + 0.06, q, { drums: 0, bass: 0, comp: 1.6 }); };
  const go = async (f: Found) => { if (f.tune.kind === "idea") { s.close(); void s.compose("cuaderno"); return; } const b = f.line.bar[f.from]; if (f.tune.id !== c.songId) await c.openSong(f.tune.id); else s.close(); const t = c.ed.score.tracks.findIndex((x) => x.name === f.line.name); if (t >= 0 && t !== c.ed.cursor.t) c.ed.selectTrack(t); c.ed.setCursor({ b, i: 0 }); c.toast(`Compás ${b + 1} de «${f.tune.title}».`); };
  const show = async (q: QN[], from: string, skip?: { id: string; a: number; z: number }) => {
    if (q.length < 5) { state.textContent = `Solo distinguí ${q.length} nota${q.length === 1 ? "" : "s"}. Tararea al menos cinco, con «ta» o «na», cerca del micrófono.`; res.replaceChildren(); return; }
    state.textContent = "Buscando…"; const all: Found[] = [];
    // Por grupos, para que la pantalla no se trabe con una biblioteca grande.
    for (let i = 0; i < tunes.length; i += 6) { all.push(...find(q, tunes.slice(i, i + 6), 6)); await new Promise((ok) => setTimeout(ok, 0)); }
    const l = all.filter((f) => !(skip && f.tune.id === skip.id && f.line.bar[f.from] >= skip.a && f.line.bar[f.from] <= skip.z)).sort((x, y) => y.score - x.score).slice(0, 6), S = sure(q.length);
    state.textContent = l.length ? (l[0].score >= S ? `${from}: la encontré.` : `${from}: nada idéntico. Esto es lo que más se parece.`) : `${from}: nada se parece. Puede ser una idea nueva: guárdala en el Cuaderno.`;
    res.replaceChildren(contour(q.map((x) => x.p), q.map((x) => x.on)), ...l.map((f) => h("article", { class: "tl-card vv-hit" }, h("div", { class: "tl-head" }, h("b", null, f.tune.title), h("small", null, f.score >= S ? "Muy parecida" : f.score >= S - 0.1 ? "Se parece" : "Se parece poco")),
      note(`${f.tune.kind === "idea" ? "En tu Cuaderno" : `«${f.line.name}», compás ${f.line.bar[f.from] + 1}`}${f.shift ? ` · la hiciste ${Math.abs(f.shift)} semitono${Math.abs(f.shift) > 1 ? "s" : ""} más ${f.shift > 0 ? "abajo" : "arriba"}` : " · en el mismo tono"}`),
      contour(f.line.p, f.line.on, f.from, f.to) as unknown as HTMLElement, h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => void go(f), "aria-label": `Ir a ${f.tune.title}` }, f.tune.kind === "idea" ? "Abrir el Cuaderno" : "Ir ahí"), h("button", { class: "ghost", onclick: () => void hear(f), "aria-label": `Oír ${f.tune.title}` }, "Oír")))));
  };
  const finish = async () => {
    if (!r) return; clearTimeout(timer); const t = r.stop(); r = null; busy = true; idle(); state.textContent = "Escuchando lo que tarareaste…";
    try { const o = await import("../compose/oido"), x = await o.bajar(t.x, t.sr), raw = await o.linea(x, Math.min(16000, t.sr)); await show(queryOf(raw), "Tu tarareo"); } catch { state.textContent = "No pude analizar esa toma. Prueba otra vez."; }
    busy = false; idle();
  };
  rec.onclick = async () => {
    if (r) { void finish(); return; } rec.disabled = true;
    try { const { Recorder } = await import("../compose/recorder"); const x = new Recorder(); await x.open(); if (!rec.isConnected) { x.stop(); return; } r = x; rec.disabled = false; rec.replaceChildren(icon("close", 22), "Listo"); rec.classList.add("on"); res.replaceChildren(); state.textContent = "Te escucho. Con cinco a doce notas basta; toca «Listo» al terminar."; timer = window.setTimeout(() => void finish(), 15000); }
    catch (e) { state.textContent = micError(e); idle(); }
  };
  idle(); rec.disabled = true;
  const mine = sel(), body = h("div", { class: "vv" }, note("Tararea, silba o toca un pedacito. No importa el tono ni la velocidad. Todo se queda en este dispositivo."), h("div", { class: "inline" }, rec, mine ? h("button", { class: "ghost", onclick: () => void show(mine.q, "Tu selección", { id: c.songId ?? "", a: mine.a, z: mine.z }) }, "Buscar mi selección") : null), levelBar({ compact: true, idle: "Aquí ves si te oigo." }), state, res);
  s.panel("Buscar tarareando", "full", body); onGone(body, () => { clearTimeout(timer); if (r) { r.stop(); r = null; } });
  try { tunes = await refresh(s, (t) => { state.textContent = t; }); const n = tunes.filter((t) => t.kind === "song").length, i = tunes.length - n; state.textContent = `Listo: ${n} ${n === 1 ? "canción" : "canciones"} y ${i} ${i === 1 ? "idea" : "ideas"} de este dispositivo.`; } catch { state.textContent = "No pude leer tu biblioteca en este navegador."; }
  rec.disabled = false;
}

// ================================================================ Banda que te sigue
export async function seguirSheet(s: Sheets) {
  const c = s.c, { ed } = c, P = c.prefs as Record<string, unknown>, sc = ed.score, save = (k: string, v: unknown) => { P[k] = v; c.savePrefs(); };
  let run: { stop: () => void } | null = null, starting = false, t = ed.cursor.t, by = (P["viva:modo"] as "notas" | "pulso") ?? "notas", how = (P["viva:con"] as "mic" | "midi") ?? "mic", wait = P["viva:espera"] !== false, count = P["viva:cuenta"] !== false, style = (P["esc:band"] as string) ?? "pop";
  const mix = { drums: 1, bass: 1, comp: 1 }, big = h("div", { class: "vv-big", role: "status", "aria-live": "off" }), pace = h("p", { class: "vv-pace" }), hint = h("p", { class: "vv-state", "aria-live": "polite" }), needle = h("i"), gauge = h("div", { class: "vv-gauge", "aria-hidden": "true" }, h("span", null, "más lento"), h("div", null, h("b"), needle), h("span", null, "más rápido")), go = h("button", { class: "primary vv-rec" }) as HTMLButtonElement;
  const rng = () => (ed.sel ? { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b) } : { a: ed.cursor.b, z: ed.score.masterBars.length - 1 });
  const rest = () => { run = null; starting = false; go.replaceChildren(icon("play", 22), "Empezar"); go.classList.remove("on"); go.disabled = false; opts.hidden = false; big.textContent = ""; pace.textContent = ""; gauge.hidden = true; };
  const start = async () => {
    if (run) { run.stop(); return; } if (starting) return; starting = true; go.disabled = true; if (by === "notas" && ed.cursor.t !== t) { const b = ed.cursor.b; ed.selectTrack(t); ed.setCursor({ b, i: 0 }, true); } if (c.engine.playing) c.engine.playPause();
    const [{ ctx, playBar }, { openEar }, { BandPlayer }] = await Promise.all([import("../band/synth"), import("./entrada"), import("./tocar")]), score = ed.score, r = rng(), order = playOrder(score, r.a, r.z), end = order.length ? order[order.length - 1].q + order[order.length - 1].len : 0;
    let guess: { at: number; name: string }[][] | undefined; const lv = live(score, ed.rev, null); if (!lv.written) { guess = score.masterBars.map(() => []); for (const x of lv.chords) guess[x.b]?.push({ at: x.q, name: x.name }); }
    const st = styleOf(style), { bars } = songBars(score, guess), pl = (P["viva:perc"] !== false ? DEFAULT_PLAYERS[style] ?? [] : []) as Player[], perc = pl.length ? { players: pl, ...songClave(score) } : undefined, hits: Timed[] = [];
    for (const o of order) for (const x of barHits(st, bars[o.b], perc)) { const f = x.t - Math.floor(x.t); hits.push({ q: o.q + (st.swing && Math.abs(f - 0.5) < 1e-6 ? Math.floor(x.t) + 2 / 3 : x.t), h: x }); } hits.sort((x, y) => x.q - y.q);
    const want = by === "notas" ? wantsOf(score, t, order) : []; if (by === "notas" && want.length < 4) { hint.textContent = `«${score.tracks[t]?.name}» casi no tiene notas ahí. Elige otra pista o sigue solo tu pulso.`; rest(); return; }
    const slotAt = (q: number) => { let i = order.length - 1; while (i > 0 && order[i].q > q + 1e-6) i--; return order[i]; }, speed = (q: number) => { const o = slotAt(q); return tempoAt(score, o.b, Math.max(0, Math.min(0.99, (q - o.q) / o.len))) / 60; };
    const f = new Follower(want, gridOf(score, order), { speed, wait, end }), a = ctx(); let begun = false, ear: import("./entrada").Ear | null = null, shown = -1, said = "", over = false;
    const stop = () => { if (over) return; over = true; player.stop(); ear?.stop(); clearTimeout(ti); rest(); }, tell = (x: string) => { if (x !== said) { said = x; hint.textContent = x; } };
    const player = new BandPlayer(f, hits, mix, (q, w) => {
      if (!begun) return; const o = slotAt(q), beat = Math.floor(((q - o.q) * score.masterBars[o.b].timeSignatureDenominator) / 4 + 0.02) + 1; big.textContent = `${o.b + 1} · ${beat}`; pace.textContent = `${Math.round(speed(q) * 60 * f.k)} por minuto, ${paceText(f.k)}`; needle.style.transform = `translateX(${Math.max(-50, Math.min(50, Math.log2(f.k) * 100))}%)`;
      if (o.b !== shown) { shown = o.b; ed.setCursor({ b: o.b, i: 0 }, true); ed.emit(); }
      tell(w ? (by === "notas" ? `Te espero en el compás ${o.b + 1}.` : `Te espero: toca y arrancamos en el compás ${o.b + 1}.`) : f.lost > 5 ? "No reconozco lo que tocas. ¿Vamos en el mismo lugar?" : "Te sigo.");
      if (q >= end - 0.01) { stop(); hint.textContent = "Fin. Buena vuelta."; }
    });
    let ti = 0; const heard = (at: number, ps: number[]) => { if (over) return; if (!begun) { if (count) return; begun = true; f.begin(at); player.start(); } f.hear(Math.min(at, a.currentTime), ps); };
    try { ear = await openEar(a, how, heard); } catch (e) { hint.textContent = how === "midi" ? (e as Error).message : micError(e); over = true; rest(); return; }
    if (!go.isConnected) { ear.stop(); return; }
    run = { stop }; starting = false; go.disabled = false; go.replaceChildren(icon("close", 22), "Parar"); go.classList.add("on"); opts.hidden = true; gauge.hidden = false;
    if (count) {
      const m = score.masterBars[order[0].b], n = m.timeSignatureNumerator, u = 4 / m.timeSignatureDenominator / speed(0), t0 = a.currentTime + 0.25; for (let i = 0; i < n; i++) playBar([{ t: 0, inst: "rim", len: 0.1, vel: i ? 1.2 : 1.8 }], t0 + i * u, u, { drums: 1.4, bass: 0, comp: 0 });
      tell("Cuenta de entrada…"); const at = t0 + n * u; for (let i = 0; i < n; i++) window.setTimeout(() => { if (!begun && !over) big.textContent = String(n - i); }, Math.max(0, (t0 + i * u - a.currentTime) * 1000)); ti = window.setTimeout(() => { if (over) return; begun = true; f.begin(at); player.start(); }, Math.max(0, (at - a.currentTime) * 1000 - 120));
    } else { big.textContent = "·"; tell("Arranca cuando quieras: la banda entra con tu primera nota."); }
  };
  go.onclick = () => void start();
  const tracks = h("select", { id: "vv-t", onchange: () => { t = Number(tracks.value); } }, ...sc.tracks.map((x, i) => h("option", { value: i, selected: i === t }, x.name))) as HTMLSelectElement, tf = h("div", { class: "field", hidden: by !== "notas" }, h("label", { for: "vv-t" }, "Tú tocas"), tracks), chk = (l: string, v: boolean, on: (v: boolean) => void) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: v, onchange: (e: Event) => on((e.target as HTMLInputElement).checked) }), l);
  const why = note(""), said = () => { why.textContent = by === "notas" ? "Reconoce tus notas en la partitura: sabe dónde vas aunque te equivoques, y si te callas te espera." : "Sigue el golpe de tu mano, toques lo que toques. Sirve para rasguear. Si callas dos tiempos, te espera al inicio del siguiente compás."; }; said();
  const sty = h("select", { id: "vv-s", onchange: () => { style = sty.value; save("esc:band", style); } }, ...STYLES.map((x) => h("option", { value: x.id, selected: x.id === style }, x.name))) as HTMLSelectElement, vol = (k: keyof typeof mix, l: string) => h("label", { class: "vv-vol" }, h("span", null, l), h("input", { type: "range", min: 0, max: 1.6, step: 0.1, value: mix[k], "aria-label": `Volumen: ${l}`, oninput: (e: Event) => { mix[k] = Number((e.target as HTMLInputElement).value); } }));
  const opts = h("div", { class: "vv-opts" }, h("div", { class: "field" }, h("span", { class: "lbl" }, "Cómo te sigue"), seg<"notas" | "pulso">("Cómo te sigue", [["notas", "Por tus notas"], ["pulso", "Por tu pulso"]], by, (v) => { by = v; save("viva:modo", v); tf.hidden = v !== "notas"; said(); })), why, tf,
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Te oigo por"), seg<"mic" | "midi">("Te oigo por", [["mic", "Micrófono o cable"], ["midi", "MIDI"]], how, (v) => { how = v; save("viva:con", v); chip.hidden = v !== "mic"; })), h("div", { class: "field" }, h("label", { for: "vv-s" }, "Estilo de la banda"), sty),
    chk("Esperarme si me callo", wait, (v) => { wait = v; save("viva:espera", v); }), chk("Con cuenta de entrada (si no, arranco yo)", count, (v) => { count = v; save("viva:cuenta", v); }));
  const chip = inputChip(s); chip.hidden = how !== "mic"; const r0 = rng();
  const body = h("div", { class: "vv" }, note(`Desde el compás ${r0.a + 1}${ed.sel ? ` hasta el ${r0.z + 1}` : ""}. Usa audífonos o cable: si el micrófono oye a la banda, se confunde.`), opts, h("div", { class: "inline" }, go, chip), big, gauge, pace, hint, levelBar({ compact: true, idle: "Aquí ves si te oigo." }), h("div", { class: "vv-mix" }, vol("drums", "Batería"), vol("bass", "Bajo"), vol("comp", "Acompañamiento")));
  rest(); s.panel("Banda que te sigue", "dock", body); onGone(body, () => run?.stop());
}

// ================================================================ Pídelo con palabras
export function pedirSheet(s: Sheets, text = "") {
  const c = s.c, { ed } = c, P = c.prefs as Record<string, unknown>, input = h("input", { type: "text", id: "vv-q", placeholder: "Haz el coro más triste", autocomplete: "off", value: text, maxlength: "160", enterkeyhint: "go" }) as HTMLInputElement, out = h("div", { class: "vv-res", "aria-live": "polite" });
  const cx = (): Ctx => ({ key: keyOf(s), mel: ed.cursor.t, cursor: ed.cursor.b, sel: ed.sel ? { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b) } : null });
  const chips = (l: string[], title: string) => h("div", { class: "vv-chips", role: "group", "aria-label": title }, ...l.map((x) => h("button", { class: "ghost", onclick: () => { input.value = x; propose(); } }, x)));
  const play = (a: number, z: number) => { const m = ed.score.masterBars, f = m[a], e = m[Math.min(z, m.length - 1)]; if (!f || !e) return; c.engine.playRange(() => ({ from: f.start, to: e.start + e.calculateDuration() }), a, z); if (!c.engine.playing) c.engine.playPause(); };
  const first = () => { const old = ((P["viva:pedidos"] as string[]) ?? []).slice(0, 4); out.replaceChildren(...(old.length ? [h("h3", null, "Lo último que pediste"), chips(old, "Lo último que pediste")] : []), h("h3", null, "Por ejemplo"), chips(EXAMPLES, "Ejemplos")); };
  const applied = (a: Asked, before: number, n: number, failed: string[]) => {
    const r = a.ranges[0], back = h("button", { class: "ghost", onclick: () => { if (ed.rev === before) { ed.undo(); c.toast("Quedó como estaba."); first(); } else c.toast("Ya cambiaste algo más. Usa Deshacer."); } }, "Dejarlo como estaba");
    out.replaceChildren(h("p", { class: "vv-state" }, `Listo: ${n} ${n === 1 ? "cambio" : "cambios"} en ${a.where}. Óyelo y decide.`), ...(failed.length ? [note(`No se pudo: ${failed.join(", ").toLowerCase()}.`)] : []), h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => play(r.a, r.z) }, "Oír cómo quedó"), back, h("button", { class: "ghost", onclick: () => { input.value = ""; first(); input.focus(); } }, "Pedir otra cosa")));
  };
  const propose = () => {
    const a = ask(ed.score, input.value, cx());
    if (a.error) { out.replaceChildren(h("p", { class: "vv-state" }, a.error), note("Entiendo ánimo (triste, alegre, tenso, tranquilo), velocidad, fuerza, altura, estilos, instrumentos que entran o salen, y dónde: una sección, unos compases o tu selección."), chips(EXAMPLES, "Ejemplos")); return; }
    const l = useful(ed.score, a); if (!l.length) { out.replaceChildren(h("p", { class: "vv-state" }, `Entendí «${a.heard.join(", ")}» en ${a.where}, pero ahí no hay nada que cambiar.`), note("Puede que ese tramo esté vacío o que ya esté así.")); return; }
    const on = new Set(l.filter((p) => p.on).map((p) => p.id)), go = h("button", { class: "primary" }) as HTMLButtonElement, count = () => { go.textContent = on.size ? `Aplicar ${on.size} ${on.size === 1 ? "cambio" : "cambios"}` : "Elige al menos uno"; go.disabled = !on.size; };
    go.onclick = () => { go.disabled = true; const b = build(ed.score, a, [...on]); if (!b.ops.length) { c.toast("Eso no cambia nada ahí.", true); go.disabled = false; return; } ed.commit(b.ops); const q = input.value.trim(); P["viva:pedidos"] = [q, ...((P["viva:pedidos"] as string[]) ?? []).filter((x) => x !== q)].slice(0, 8); c.savePrefs(); applied(a, ed.rev, on.size - b.failed.length, b.failed); };
    count(); out.replaceChildren(h("p", { class: "vv-state" }, `Entendí: ${[...new Set(a.heard)].join(", ")}, en ${a.where}.`), ...l.map((p) => h("label", { class: "vv-prop" }, h("input", { type: "checkbox", checked: p.on, onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) on.add(p.id); else on.delete(p.id); count(); } }), h("span", null, h("b", null, p.title), h("small", null, p.why)))), h("div", { class: "inline" }, go), note("Todo se aplica junto y se deshace de un toque."));
  };
  const form = h("form", { class: "vv-ask", onsubmit: (e: Event) => { e.preventDefault(); propose(); } }, h("label", { for: "vv-q" }, "¿Qué quieres que cambie?"), h("div", null, input, h("button", { class: "primary", type: "submit" }, "Ver cambios")));
  const body = h("div", { class: "vv" }, form, out, note("No es una IA que inventa: reconoce palabras y las traduce a cambios que tú apruebas. Lo que escribes no sale de tu dispositivo.")); s.panel("Pídelo con palabras", "dock", body); if (text) propose(); else first();
}
