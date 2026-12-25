// Ventana del Taller armónico: el mapa de acordes de tu tono y, abajo, la progresión en bloques. Lo demás (progresiones
// conocidas y armonías para tu melodía) entra de lado en un renglón y llena los bloques.
import "./compose.css";
import "../crear/crear.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { PROGRESSIONS, progressionIn, reharmonize } from "./taller";
import { parseChord } from "../modules/escenario/chart";
import { keysVoicing } from "../score/chords";
import { kindOf } from "../score/model";
import type { QNote } from "./hum";
import { chordMap, follow, place, type Spot } from "../crear/mapa";
import { barQ, blockOps, chordsInWay, hasPitched, lengths, lenText, moveBlock, readBlocks, type Block } from "../crear/bloques";
import { anim, dragList } from "../ui/mov";

/** El módulo de Ideas comparte el visor de acordes; se carga al pedirlo. */
const ver = async (...a: Parameters<typeof import("../ideas/ideasUi")["ver"]>) => (await import("../ideas/ideasUi")).ver(...a);

type Key = { pc: number; minor: boolean };
const NAMES = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];

let playing: { stop: () => void } | null = null;
/** Suena una lista de acordes con su duración en negras (sintetizado, sin bajar nada). `on(i)` al empezar cada uno; −1 al terminar. */
async function hear(l: Block[], bpm: number, on?: (i: number) => void) {
  playing?.stop(); const { ctx, playBar } = await import("../band/synth"), a = ctx(), q = 60 / Math.max(40, Math.min(240, bpm)), timers: number[] = [], t0 = a.currentTime + 0.08; let dead = false;
  const stop = () => { if (dead) return; dead = true; timers.forEach(clearTimeout); if (playing === me) playing = null; on?.(-1); }, me = { stop }; playing = me; let at = 0;
  l.forEach((x, i) => { const c = parseChord(x.name), t = at; at += x.q; timers.push(window.setTimeout(() => { on?.(i); if (c) playBar([{ t: 0, inst: "comp", len: x.q * 0.95, vel: 0.9, midi: keysVoicing(c.root, c.type, 4, 4) }, { t: 0, inst: "bass", len: x.q * 0.9, vel: 0.9, midi: [36 + ((c.bass ?? c.root) % 12)] }], Math.max(a.currentTime + 0.01, t0 + t * q), q, { drums: 0, bass: 0.8, comp: 1 }); }, Math.max(0, t * q * 1000 - 20))); });
  timers.push(window.setTimeout(stop, at * q * 1000 + 80));
}

export function tallerSheet(s: Sheets) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
  const mb0 = ed.score.masterBars[0], ks = Number(mb0.keySignature) || 0, minor0 = Number(mb0.keySignatureType) === 1, maj = ((ks * 7) % 12 + 12) % 12;
  // La tonalidad elegida a mano se recuerda por canción; en las demás se parte de su armadura.
  const saved = (P["taller:keys"] as Record<string, Key>) ?? {}, id = c.songId ?? "", keep = (k: string, all: Record<string, unknown>) => { for (const x of Object.keys(all).slice(0, -60)) delete all[x]; P[k] = all; c.savePrefs(); };
  delete P["taller:key"]; // antes era una sola para todas las canciones
  let key: Key = saved[id] ?? { pc: minor0 ? (maj + 9) % 12 : maj, minor: minor0 };
  const drafts = (P["taller:bloques"] as Record<string, Block[]>) ?? {}; let blocks: Block[] = (Array.isArray(drafts[id]) ? drafts[id] : []).filter((x) => x && parseChord(x.name) && x.q > 0).slice(0, 64), sel = -1, cur: Pick<Spot, "name" | "why"> | null = null;
  const bpm = () => Math.round(ed.tempoHere), L = () => barQ(ed.score, ed.cursor.b);
  const keySel = h("select", { id: "tl-key", "aria-label": "Tonalidad" }, ...[false, true].flatMap((mi) => NAMES.map((n, pc) => h("option", { value: `${pc}|${mi ? 1 : 0}`, selected: key.pc === pc && key.minor === mi }, `${n} ${mi ? "menor" : "mayor"}`)))) as HTMLSelectElement;
  const map = h("div", { class: "cr-map", role: "group", "aria-label": "Acordes de tu tono" }), info = h("div", { class: "cr-info", "aria-live": "polite" }), strip = h("div", { class: "cr-strip", role: "list", "aria-label": "Tu progresión" }), tools = h("div", { class: "cr-tools" }), progBox = h("div", { class: "cr-side" }), reBox = h("div", { class: "cr-side" }), acts = h("div", { class: "cr-acts" });
  const store = () => { delete drafts[id]; if (blocks.length) drafts[id] = blocks; keep("taller:bloques", drafts); };

  // ---------- mapa ----------
  /** El acorde del que se parte: el que tocaste, el último bloque o el último escrito antes del cursor. */
  const from = (): string | null => cur?.name ?? blocks[sel]?.name ?? blocks[blocks.length - 1]?.name ?? readBlocks(ed.score, 0, ed.cursor.b).pop()?.name ?? null;
  const drawMap = () => {
    const pv = from(), l = chordMap(key, pv);
    map.replaceChildren(...l.map((x) => { const p = place(x), b = h("button", { class: `cr-ch ${x.ring} g${x.glow}${x.name === cur?.name ? " on" : ""}`, style: `left:${p.x}%;top:${p.y}%`, "data-n": x.name, "aria-label": `${x.name}${x.roman ? `, grado ${x.roman}` : ""}${x.glow >= 2 ? `: ${x.why}` : ""}`, onclick: () => pick(x) }, h("b", null, x.name), x.glow && x.ring !== "dis" ? h("small", null, x.roman) : null); grab(b, x); return b; }));
    const nx = pv ? follow(key, pv).filter((x) => x.name !== cur?.name) : [], chips = nx.length ? h("div", { class: "cr-next", role: "group", "aria-label": `Después de ${pv}` }, h("span", null, `Después de ${pv}:`), ...nx.map((x, i) => h("button", { class: `ghost${i ? "" : " first"}`, title: `${x.level}: ${x.why}`, "aria-label": `${x.name}, ${x.level}: ${x.why}`, onclick: () => pick(x) }, x.name))) : null;
    info.replaceChildren(...(cur ? [h("p", null, `${cur.name}: ${cur.why}.`), h("div", { class: "cr-acts" }, h("button", { class: "primary", onclick: () => add(cur!.name) }, `Agregar ${cur.name}`), h("button", { class: "ghost", "aria-label": `Ver ${cur.name} en 3D`, onclick: () => void ver(c, cur!.name, [cur!.name]) }, "3D"), h("button", { class: "ghost", onclick: () => void s.chords(9, 1, cur!.name) }, "Formas"))] : pv ? [] : [h("p", null, "Toca un acorde para oírlo.")]), ...(chips ? [chips] : []));
  };
  const pick = (x: Pick<Spot, "name" | "why">) => { cur = x; void hear([{ name: x.name, q: 2 }], 90); drawMap(); void anim(map.querySelector(".cr-ch.on"), [{ transform: "translate(-50%,-50%) scale(1.25)" }, { transform: "translate(-50%,-50%) scale(1)" }], 200); };
  const add = (name: string, at = blocks.length) => { if (blocks.length >= 64) { c.toast("Caben hasta 64 bloques. Escríbelos en la canción y sigue."); return; } blocks.splice(at, 0, { name, q: L() }); sel = -1; store(); cur = null; drawBlocks(); drawMap(); const el = strip.querySelectorAll<HTMLElement>(".cr-bl")[at]; if (el) { strip.scrollTo({ left: el.offsetLeft - 60 }); void anim(el, [{ transform: "scale(.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 200); } };
  /** Arrastrar un acorde del mapa a los bloques. */
  const grab = (b: HTMLElement, x: Spot) => b.addEventListener("pointerdown", (e) => {
    if (e.button) return; let ghost: HTMLElement | null = null; const over = (ev: PointerEvent) => { const r = strip.getBoundingClientRect(); return ev.clientY > r.top - 24 && ev.clientY < r.bottom + 24 && ev.clientX > r.left - 10 && ev.clientX < r.right + 10; };
    const move = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; if (!ghost && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 10) { ghost = h("div", { class: "cr-ghost" }, x.name); document.body.append(ghost); } if (ghost) { ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -120%)`; strip.classList.toggle("over", over(ev)); } };
    const end = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", end); ghost?.remove(); strip.classList.remove("over"); };
    const up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; const was = ghost, ok = was && over(ev); end(); if (!was) return; b.addEventListener("click", (k) => { k.stopPropagation(); k.preventDefault(); }, { capture: true, once: true }); if (ok) { const els = [...strip.querySelectorAll<HTMLElement>(".cr-bl")], i = els.findIndex((el) => { const r = el.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; }); window.setTimeout(() => add(x.name, i < 0 ? blocks.length : i), 0); } };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", end);
  });

  // ---------- bloques ----------
  const lit = (i: number) => strip.querySelectorAll(".cr-bl").forEach((e, k) => { e.classList.toggle("play", k === i); if (k === i) { const x = e as HTMLElement; if (x.offsetLeft < strip.scrollLeft || x.offsetLeft + x.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: x.offsetLeft - 20 }); } });
  const hearB = h("button", { class: "ghost", onclick: () => { if (hearB.textContent === "Parar") { playing?.stop(); return; } hearB.textContent = "Parar"; void hear(blocks, bpm(), (i) => { lit(i); if (i < 0) hearB.textContent = "Oír"; }); } }, "Oír");
  const put = (piano: boolean) => {
    const at = ed.cursor.b, o = blockOps(ed.score, blocks, at, piano), way = piano ? 0 : chordsInWay(ed.score, at, Math.min(o.z, ed.score.masterBars.length - 1));
    if (way && !confirm(`Se cambian los acordes escritos en ${way === 1 ? "un compás" : `${way} compases`} (del ${at + 1} al ${o.z + 1}). Las notas no cambian. ¿Sigo? Se puede deshacer.`)) return;
    if (!o.ops.length) { c.toast("Esos acordes ya están escritos ahí."); return; } ed.commit(o.ops); c.toast(`${piano ? "Pista «Acordes» agregada" : "Acordes escritos"} en los compases ${at + 1} a ${o.z + 1}. Se puede deshacer.`);
  };
  const drawBlocks = () => {
    const l = L(); strip.replaceChildren(...(blocks.length ? blocks.map((x, i) => h("button", { class: `cr-bl${i === sel ? " on" : ""}`, role: "listitem", style: `--w:${Math.max(0.6, Math.min(3, x.q / l))}`, "aria-label": `${x.name}, ${lenText(x.q, l)} ${x.q / l === 1 ? "compás" : "compases"}. Bloque ${i + 1} de ${blocks.length}`, onclick: () => { sel = sel === i ? -1 : i; cur = null; if (sel >= 0) void hear([{ name: x.name, q: 2 }], 90); drawBlocks(); drawMap(); } }, h("b", null, x.name), h("small", null, lenText(x.q, l)))) : [h("p", { class: "note" }, "Tu progresión: arrastra acordes aquí o agrégalos.")]));
    const x = blocks[sel];
    tools.replaceChildren(...(x ? [h("div", { class: "menu-tabs", role: "group", "aria-label": `Cuánto dura ${x.name}` }, ...lengths(l).map(([q, t]) => h("button", { "aria-pressed": Math.abs(x.q - q) < 0.01, onclick: () => { x.q = q; store(); drawBlocks(); } }, t))), h("div", { class: "cr-acts" }, h("button", { class: "ghost", "aria-label": `Mover ${x.name} a la izquierda`, disabled: !sel, onclick: () => { blocks = moveBlock(blocks, sel, sel - 1); sel--; store(); drawBlocks(); } }, "←"), h("button", { class: "ghost", "aria-label": `Mover ${x.name} a la derecha`, disabled: sel === blocks.length - 1, onclick: () => { blocks = moveBlock(blocks, sel, sel + 1); sel++; store(); drawBlocks(); } }, "→"), h("button", { class: "ghost", onclick: () => { blocks.splice(sel + 1, 0, { ...x }); store(); drawBlocks(); } }, "Repetir"), h("button", { class: "ghost danger", onclick: () => { blocks.splice(sel, 1); sel = -1; store(); drawBlocks(); drawMap(); } }, "Quitar"))] : []));
    const n = ed.cursor.b + 1; acts.replaceChildren(...(blocks.length ? [hearB, h("button", { class: "ghost", onclick: () => void ver(c, "Tu progresión", blocks.map((q) => q.name)) , "aria-label": "Ver tu progresión en 3D" }, "3D"), hasPitched(ed.score) ? h("button", { class: "primary", onclick: () => put(false) }, `Escribir desde el compás ${n}`) : null, h("button", { class: "ghost", onclick: () => put(true) }, "En una pista de piano"), h("button", { class: "ghost danger", onclick: () => { const old = blocks; blocks = []; sel = -1; store(); drawBlocks(); drawMap(); c.toast(`${old.length} bloques quitados.`); } }, "Vaciar")].filter((q): q is HTMLButtonElement => !!q)
      : [h("button", { class: "ghost", onclick: () => { const sc = ed.sections.find((q) => n - 1 >= q.b && n - 1 <= q.e), l = readBlocks(ed.score, sc?.b ?? 0, sc?.e ?? ed.score.masterBars.length - 1).slice(0, 64); if (!l.length) { c.toast("Aquí no hay acordes escritos todavía."); return; } blocks = l; store(); drawBlocks(); drawMap(); } }, "Traer los de esta sección")]));
  };
  dragList(strip, { axis: "x", item: ".cr-bl", onDrop: (a, b) => { blocks = moveBlock(blocks, a, b); sel = -1; store(); drawBlocks(); drawMap(); } });
  const use = (names: string[], label: string) => { if (blocks.length && !confirm(`¿Cambiar tus ${blocks.length} bloques por ${label}?`)) return; blocks = names.slice(0, 64).map((name) => ({ name, q: L() })); sel = -1; cur = null; store(); drawBlocks(); drawMap(); root.scrollIntoView({ block: "start" }); };
  const card = (name: string, sub: string, names: string[], label: string) => h("article", { class: "tl-card cr-card" }, h("div", { class: "tl-head" }, h("b", null, name), h("span", null, sub)), h("p", { class: "tl-seq" }, names.slice(0, 12).join("  ") + (names.length > 12 ? " …" : "")), h("div", { class: "cr-acts" }, h("button", { class: "ghost", "aria-label": `Oír ${name}`, onclick: () => void hear(names.map((n) => ({ name: n, q: L() })), bpm()) }, "Oír"), h("button", { class: "ghost", "aria-label": `Ver ${name} en 3D`, onclick: () => void ver(c, name, names) }, "3D"), h("button", { class: "ghost", "aria-label": `Usar ${name}`, onclick: () => use(names, label) }, "Usar")));

  // ---------- armonías para tu melodía ----------
  const melody = (): { notes: QNote[]; barQ: number } => {
    const tr = ed.track, mbs = ed.score.masterBars, out: QNote[] = [], r = ed.sel ? { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b) } : { a: 0, z: mbs.length - 1 }, base = mbs[r.a].start;
    for (let b = r.a; b <= r.z; b++) for (const bt of tr.staves[0].bars[b]?.voices[0]?.beats ?? []) { if (bt.isRest || !bt.notes.length) continue; if (bt.notes.every((n) => n.isTieDestination) && out.length) { out[out.length - 1].len += bt.playbackDuration / 960; continue; } out.push({ start: (mbs[b].start + bt.playbackStart - base) / 960, len: bt.playbackDuration / 960, midi: Math.max(...bt.notes.map((n) => n.realValue)) }); }
    return { notes: out, barQ: barQ(ed.score, r.a) };
  };
  const say = (t: string) => h("p", { class: "note" }, t);
  let reKey = "";
  const drawRe = () => {
    const k = [ed.rev, ed.cursor.t, key.pc, key.minor, ed.sel ? `${ed.sel.a.b}-${ed.sel.z.b}` : ""].join("|"); if (k === reKey) return; reKey = k;
    if (kindOf(ed.track) === "drums") { reBox.replaceChildren(say("Elige la pista de la melodía (no la batería).")); return; } const { notes, barQ: q } = melody();
    if (notes.length < 3) { reBox.replaceChildren(say(`«${ed.track.name}» casi no tiene notas. Ponte en la pista de la melodía o selecciona sus compases.`)); return; }
    reBox.replaceChildren(...reharmonize(notes, key, [q]).map((p) => card(p.name, p.why, p.chords.map((x) => x.name), `la armonía «${p.name.toLowerCase()}»`)));
  };
  const drawProg = () => progBox.replaceChildren(...PROGRESSIONS.filter((p) => p.minor === key.minor).map((p) => card(p.name, `${p.style} · ${p.note}`, progressionIn(p, key).map((x) => x.name), `«${p.name}»`)));
  const all = () => { drawMap(); drawBlocks(); drawProg(); drawRe(); };
  keySel.onchange = () => { const [pc, mi] = keySel.value.split("|").map(Number); key = { pc, minor: mi === 1 }; delete saved[id]; saved[id] = key; keep("taller:keys", saved); cur = null; all(); };
  all();
  const root = h("div", { class: "cr-taller" }, strip, tools, info, map, acts, h("div", { class: "cr-top" }, keySel), h("h3", null, "Empezar con una conocida"), progBox, h("h3", null, "Armonías para tu melodía"), reBox);
  s.panel("Taller armónico", "dock", root);
  // Al mover el cursor, el mapa y los botones siguen al compás y a la pista donde estás.
  s.onCursor(() => { drawMap(); drawBlocks(); drawRe(); });
  const mo = new MutationObserver(() => { if (!root.isConnected) { mo.disconnect(); playing?.stop(); } }); mo.observe(document.body, { childList: true, subtree: true });
}
