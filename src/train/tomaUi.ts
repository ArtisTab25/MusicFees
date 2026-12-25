// Ventana de «Grábate encima y compárate»: tocas o cantas sobre la canción y ves, compás por compás, dónde te
// adelantas, te atrasas o tocas otra nota.
import "./train.css";
import "../compose/compose.css";
import { h, icon } from "../ui/dom";
import { levelBar } from "../audio/nivelUi";
import type { Sheets } from "../ui/sheets";
import { Recorder } from "../compose/recorder";
import { bajar, linea } from "../compose/oido";
import { OnsetDetector } from "../practice/metro";
import { yinHz } from "../modules/aprende/listen";
import { compareTake, barText, pitchNear, type Expected } from "./compare";
import { getLatency } from "../player/latency";
import { midiName } from "../score/chords";

export function tomaSheet(s: Sheets) {
  const c = s.c, ed = c.ed, engine = c.engine, P = c.prefs as Record<string, unknown>;
  const mbs = ed.score.masterBars, tr = ed.track;
  if (tr.staves[0].isPercussion) { c.toast("Ponte en una pista con notas (no la batería)."); return; }
  const a0 = ed.sel ? Math.min(ed.sel.a.b, ed.sel.z.b) : ed.cursor.b;
  let bars = ed.sel ? Math.max(ed.sel.a.b, ed.sel.z.b) - a0 + 1 : Number(P["toma:bars"] ?? 8);
  let octaves = P["toma:oct"] !== false;
  const status = h("p", { class: "note", role: "status" });
  const result = h("div", { class: "tk-result" });
  const rec = h("button", { class: "rec" }, icon("mic", 22), "Grabar mi toma");
  const z = () => Math.min(mbs.length - 1, a0 + bars - 1);
  const say = () => { status.textContent = `Suena «${tr.name}» y el resto de la canción de los compases ${a0 + 1} a ${z() + 1}; tú tocas o cantas encima. Usa audífonos para que el micrófono solo te oiga a ti.`; };
  say();
  let r: Recorder | null = null, samples: { tick: number; perf: number }[] = [], off: (() => void) | null = null, apOffset = 0, watch = 0;
  const expected = (): (Expected & { tick: number })[] => {
    const out: (Expected & { tick: number })[] = [];
    for (let b = a0; b <= z(); b++) for (const bt of tr.staves[0].bars[b]?.voices[0]?.beats ?? []) {
      if (bt.isRest || !bt.notes.length || bt.notes.every((n) => n.isTieDestination || n.isDead)) continue;
      out.push({ tick: mbs[b].start + bt.playbackStart, t: 0, bar: b, midi: Math.max(...bt.notes.map((n) => n.realValue)) });
    }
    return out;
  };
  const perfOfTick = (tick: number): number | null => {
    if (samples.length < 2) return null;
    let i = samples.findIndex((x) => x.tick >= tick);
    if (i <= 0) i = i === 0 ? 1 : samples.length - 1;
    const p0 = samples[i - 1], p1 = samples[i];
    if (p1.tick === p0.tick) return p0.perf;
    return p0.perf + ((tick - p0.tick) * (p1.perf - p0.perf)) / (p1.tick - p0.tick);
  };
  const finish = async () => {
    if (!r) return;
    clearInterval(watch); off?.(); off = null;
    if (engine.playing) engine.playPause();
    apOffset += Math.max(0, r.start); // la grabación empieza un poco después que su reloj: sin esto todo salía adelantado
    const extra = r.mic?.info.native ? r.mic.info.lag * 1000 : 0, take = r.stop(); r = null;
    rec.replaceChildren(icon("mic", 22), "Grabar otra vez"); rec.classList.remove("on");
    status.textContent = "Escuchando tu toma…";
    // Ataques en el reloj del navegador (ms), descontando lo que tarda el sonido en salir y en entrar.
    const lag = getLatency() + extra;
    // Notas con altura (canto, guitarra nota por nota); si no hay altura clara (rasgueo, percusión), solo ataques.
    const notes = await linea(await bajar(take.x, take.sr), 16000); if (!body.isConnected) return;
    const onsetsAc = notes.length >= 3 ? notes.map((n) => n.t) : new OnsetDetector(0.07).push(take.x, take.sr, 0);
    const played = notes.length >= 3
      ? notes.map((n) => ({ t: (n.t + apOffset) * 1000 - lag, midi: n.midi }))
      : onsetsAc.map((t) => ({ t: (t + apOffset) * 1000 - lag, midi: pitchNear(take.x, take.sr, t, yinHz) }));
    const exp = expected().map((e) => ({ ...e, t: perfOfTick(e.tick) ?? NaN })).filter((e) => Number.isFinite(e.t));
    if (!exp.length) { status.textContent = "No pude seguir la reproducción. Vuelve a intentar."; return; }
    const rep = compareTake(exp, played, 130, octaves);
    const name = (m: number) => midiName(m, "es").replace(/-?\d+$/, "");
    status.textContent = `Te oí ${played.length} ataques para ${rep.total} notas.`;
    result.replaceChildren(
      h("div", { class: "tk-stage" },
        h("span", { class: "tk-score" }, `${rep.score} %`),
        h("p", null, `${rep.hit} de ${rep.total} notas a tiempo y bien · ${rep.meanMs === 0 ? "en promedio justo a tiempo" : rep.meanMs > 0 ? `en promedio ${rep.meanMs} ms atrasado` : `en promedio ${-rep.meanMs} ms adelantado`}.`)),
      h("div", { class: "tk-bars" }, ...rep.bars.map((b) => {
        const ratio = b.notes ? b.hit / b.notes : 1, cls = ratio >= 0.9 && Math.abs(b.meanMs) < 40 ? "good" : ratio >= 0.6 ? "meh" : "bad";
        const go3 = async () => { try { (await import("../modules/aprende/posturaUi")).openTake3D({ prefs: P, track: tr, bar: b.bar, heard: b.each.map((x) => ({ tick: exp[x.i].tick, got: x.got, late: x.late })), go: () => { ed.gotoBar?.(b.bar); s.close(); } }); } catch { c.toast("No se pudo abrir el visor: revisa tu conexión.", true); } };
        return h("div", { class: "tk-row" }, h("button", { class: `tk-bar ${cls}`, onclick: () => { ed.gotoBar?.(b.bar); s.close(); } }, h("b", null, `Compás ${b.bar + 1}`), h("span", null, barText(b, name))), b.wrong.length || b.missed || Math.abs(b.meanMs) >= 40 ? h("button", { class: "ghost", "aria-label": `Ver en 3D el compás ${b.bar + 1}`, onclick: () => void go3() }, "3D") : null);
      })),
      h("div", { class: "inline" },
        h("button", { class: "ghost", onclick: () => {
          const worst = rep.bars.filter((b) => b.notes && b.hit / b.notes < 0.6).map((b) => b.bar);
          if (!worst.length) { c.toast("No hay compases flojos. ¡Bien!"); return; }
          void import("../practice/passages").then((m) => {
            const id = c.songId ?? "sin-cancion"; let list = m.loadPassages(id);
            let a = worst[0], prev = worst[0];
            for (const b of [...worst.slice(1), Infinity]) { if (b !== prev + 1) { list = m.addPassage(list, { from: a, to: prev, track: ed.cursor.t, note: "De tu toma grabada" }); a = b; } prev = b; }
            m.savePassages(id, list); c.toast("Los compases flojos quedaron en Pasajes difíciles.");
          });
        } }, "Mandar lo flojo a Pasajes difíciles")));
  };
  rec.onclick = async () => {
    if (r) { void finish(); return; }
    result.replaceChildren();
    r = new Recorder();
    try { await r.open({ echo: true }); } catch { r = null; c.toast("No pude usar el micrófono. Revisa el permiso de la app.", true); return; }
    // Reloj de audio ↔ reloj del navegador.
    apOffset = performance.now() / 1000 - r.now;
    samples = [];
    const h1 = (e: { currentTick: number }) => samples.push({ tick: e.currentTick, perf: performance.now() });
    engine.api.playerPositionChanged.on(h1);
    off = () => engine.api.playerPositionChanged.off(h1);
    const from = mbs[a0].start, last = mbs[z()], to = last.start + last.calculateDuration();
    engine.playRange(() => ({ from, to }), a0, z());
    if (!engine.playing) engine.playPause();
    rec.replaceChildren(icon("close", 22), "Detener"); rec.classList.add("on");
    status.textContent = "Grabando: toca o canta con la canción…";
    watch = window.setInterval(() => { const t = samples[samples.length - 1]?.tick ?? 0; if ((t >= to - 30 && samples.length > 5) || (!engine.playing && samples.length > 5)) void finish(); }, 120);
  };
  const seg = h("div", { class: "menu-tabs", role: "group", "aria-label": "Compases" }, ...[4, 8, 16, 32].map((n) => h("button", { "aria-pressed": n === bars, onclick: (e: Event) => { bars = n; P["toma:bars"] = n; c.savePrefs(); (e.currentTarget as HTMLElement).parentElement!.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); say(); } }, String(n))));
  const body = h("div", { class: "tk" },
    ed.sel ? "" : h("div", { class: "field" }, h("span", { class: "lbl" }, "Compases"), seg),
    h("label", { class: "inline" }, h("input", { type: "checkbox", checked: octaves, onchange: (e: Event) => { octaves = (e.target as HTMLInputElement).checked; P["toma:oct"] = octaves; c.savePrefs(); } }), "La octava no importa (para cantar)"),
    status, h("div", { class: "inline" }, rec, levelBar({ idle: "Al grabar, aquí ves si te oigo bien." })), result,
    h("p", { class: "note" }, "La comparación descuenta la latencia calibrada en Ajustes → Audio. Calíbrala antes si te marca siempre tarde."));
  s.panel("Grábate encima", "full", body);
  const mo = new MutationObserver(() => { if (!body.isConnected) { mo.disconnect(); if (r) void finish(); } });
  mo.observe(document.body, { childList: true, subtree: true });
}
