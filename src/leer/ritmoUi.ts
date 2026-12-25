// «Marcar el ritmo»: suena el clic y tocas un botón (o tu instrumento) una vez por nota. Sirve para una tablatura de texto,
// que no dice el ritmo, y para cualquier pasaje ya escrito.
import "./leer.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { lens, read, write } from "../arreglo/base";
import { ordered } from "../score/clip";
import { kindOf, type Op } from "../score/model";
import { Recorder } from "../compose/recorder";
import { golpes } from "../compose/oido";
import { getLatency } from "../player/latency";
import { retime } from "./ritmo";
import { tempoAt } from "../modules/escenario/link";
import { gone } from "../grabar/sobre";

export function ritmoSheet(s: Sheets, range?: { t: number; a: number; z: number }) {
  const c = s.c, ed = c.ed, sel = ed.sel ? ordered(ed.sel) : null, t = range?.t ?? ed.cursor.t, a = range?.a ?? sel?.s.b ?? ed.cursor.b, z = Math.min(range?.z ?? sel?.e.b ?? a, a + 31), tr = ed.score.tracks[t], v = range ? 0 : ed.cursor.v; if (!tr) return;
  const evs = read(ed.score, t, a, z, v), L = lens(ed.score, a, a)[0], mb = ed.score.masterBars[a], beats = mb.timeSignatureDenominator === 8 && mb.timeSignatureNumerator % 3 === 0 ? mb.timeSignatureNumerator / 3 : mb.timeSignatureNumerator, len = L / beats / 960;
  if (!evs.length) { c.toast(`No hay notas en ${a === z ? `el compás ${a + 1}` : `los compases ${a + 1} a ${z + 1}`} de «${tr.name}». Ponte donde estén escritas o selecciónalas.`); return; }
  if (new Set(lens(ed.score, a, z)).size > 1) { c.toast("Ese pasaje cambia de compás a la mitad. Selecciona una parte con la misma medida.", true); return; }
  let bpm = Math.round(tempoAt(ed.score, a)), ac: AudioContext | null = null, rec: Recorder | null = null, taps: number[] = [], zero = 0, timers: number[] = [], on = false, poll = 0;
  const tempo = h("input", { type: "number", id: "rt-bpm", min: 30, max: 240, value: Math.min(bpm, 240), inputmode: "numeric" }) as HTMLInputElement, big = h("b", null, "Empezar"), sub = h("small", null, `${evs.length} notas por marcar`), pad = h("button", { class: "rt-pad" }, big, sub) as HTMLButtonElement, say = h("p", { class: "note", role: "status" }, "Primero oyes un compás de entrada. Luego toca una vez por nota, siguiendo el clic; en un acorde, un solo toque.");
  const name = (e: (typeof evs)[number]) => e.ns.map((n) => n.fret ?? (kindOf(tr) === "drums" ? "×" : "♪")).join("·"), strip = h("div", { class: "rt-notes", "aria-hidden": "true" }, evs.map((e) => h("span", null, name(e)))), save = h("button", { class: "primary", disabled: true }, "Escribir este ritmo") as HTMLButtonElement, mic = h("button", { class: "ghost" }, icon("mic", 18), "Tocarlo con mi instrumento") as HTMLButtonElement;
  const quiet = () => { timers.forEach(clearTimeout); timers = []; clearInterval(poll); on = false; pad.classList.remove("hit"); if (ac) { void ac.close().catch(() => undefined); ac = null; } rec?.stop(); rec = null; mic.disabled = false; tempo.disabled = false; };
  const mark = (n: number) => { [...strip.children].forEach((x, i) => x.classList.toggle("ya", i < n)); strip.children[Math.min(n, evs.length - 1)]?.scrollIntoView({ block: "nearest", inline: "center" }); sub.textContent = `${Math.min(n, evs.length)} de ${evs.length}`; };
  const done = () => { quiet(); const k = Math.min(taps.length, evs.length); big.textContent = "Otra vez"; if (k < 2) { say.textContent = "Faltaron golpes. Vuelve a intentarlo, con calma."; save.disabled = true; return; } const r = retime(evs, taps, bpm, L); say.textContent = `${k === evs.length ? "Están todas" : `Marcaste ${k} de ${evs.length}; las demás se quedan al final, parejas`}. Ocupa ${r.bars} ${r.bars === 1 ? "compás" : "compases"} y se ajustó ${Math.round(r.off)} ms por nota. Escríbelo y dale play.`; save.disabled = false; };
  /** Un compás de entrada y luego el clic hasta terminar. Regresa el segundo donde cae el primer tiempo. */
  const clicks = (x: AudioContext, sound: boolean) => { const q = (60 / bpm) * len, t0 = x.currentTime + 0.25; for (let k = 0; k < beats * 40; k++) { const at = t0 + k * q, inn = k < beats; if (sound || inn) { const o = x.createOscillator(), g = x.createGain(); o.frequency.value = k % beats ? 1000 : 1500; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(inn ? 0.3 : 0.16, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05); o.connect(g).connect(x.destination); o.start(at); o.stop(at + 0.07); } if (inn) timers.push(window.setTimeout(() => { big.textContent = String(beats - k); }, Math.max(0, (at - x.currentTime) * 1000 + getLatency()))); } timers.push(window.setTimeout(() => { big.textContent = "Toca"; mark(0); }, (t0 + (beats - 0.4) * q - x.currentTime) * 1000)); return t0 + beats * q; };
  const begin = () => { c.engine.playing && c.engine.playPause(); quiet(); bpm = Math.min(240, Math.max(30, Number(tempo.value) || bpm)); tempo.disabled = true; taps = []; save.disabled = true; on = true; mark(0); };
  const tap = (when: number) => { const at = when - zero; if (at < -0.35) return; taps.push(Math.max(0, at)); mark(taps.length); pad.classList.add("hit"); setTimeout(() => pad.classList.remove("hit"), 90); if (taps.length >= evs.length) setTimeout(done, 250); };
  // Con el dedo manda el momento en que se apoya, no cuando se levanta; se descuenta lo que tarda en oírse el clic.
  const press = () => { if (!on) { begin(); ac = new AudioContext(); zero = clicks(ac, true); return; } if (ac && !rec && taps.length < evs.length) tap(ac.currentTime - getLatency() / 1000); };
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); press(); }); pad.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); } });
  mic.onclick = async () => {
    begin(); mic.disabled = true; const r = new Recorder(); try { await r.open(); } catch { quiet(); say.textContent = "No pude usar el micrófono. Revisa el permiso de la app."; big.textContent = "Empezar"; return; } if (!root.isConnected) { r.stop(); return; }
    rec = r; say.textContent = "Solo suena la entrada; después sigue tú el pulso, para que el clic no se meta en la grabación."; zero = clicks(r.context!, false); let busy = false;
    poll = window.setInterval(async () => { if (busy || !rec || r.now < zero) return; busy = true; try { const l = await golpes(r.slice(zero - 0.2, r.now), r.sampleRate); if (rec !== r) return; taps = l.map((q) => q.s - 0.2 - r.lag).filter((x) => x > -0.15).map((x) => Math.max(0, x)); mark(taps.length); if (taps.length >= evs.length || r.now - zero > 60) { taps = taps.slice(0, evs.length); done(); } } finally { busy = false; } }, 350);
  };
  save.onclick = () => {
    const r = retime(evs, taps, bpm, L), left = evs.slice(taps.length), all = [...r.evs]; let p = r.bars * L; for (const e of left) { all.push({ ...e, s: p, e: p + 480 }); p += 480; } const n = Math.max(1, Math.ceil(p / L)), have = z - a + 1, ops: Op[] = []; for (let k = have; k < n; k++) { ops.push({ k: "barIns", at: z + 1 }); if (mb.timeSignatureNumerator !== 4 || mb.timeSignatureDenominator !== 4) ops.push({ k: "barProp", b: z + 1, prop: "ts", val: `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}` }); }
    ops.push(...write(ed.score, t, a, Array(Math.max(n, have)).fill(L), all, { v, keep: v === 0 })); ed.commit(ops); c.setDoubts([]); ed.setCursor({ t, b: a, v, i: 0 }); s.close(); c.toast(`Ritmo escrito en ${n} ${n === 1 ? "compás" : "compases"}. Deshacer lo regresa.`);
  };
  const root = h("div", { class: "lr" }, h("p", null, `«${tr.name}», ${a === z ? `compás ${a + 1}` : `compases ${a + 1} a ${z + 1}`}.`), strip, pad, say, h("div", { class: "lr-set" }, h("label", { for: "rt-bpm" }, "Tempo para marcar", tempo)), h("div", { class: "inline" }, save, mic));
  s.panel("Marcar el ritmo", "full", root); gone(root, quiet);
}
