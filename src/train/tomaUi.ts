// Ventana de «Grábate encima y compárate»: tocas o cantas sobre la canción y ves, compás por compás, dónde te
// adelantas, te atrasas o tocas otra nota.
import "./train.css";
import "../compose/compose.css";
import { h, icon } from "../ui/dom";
import { levelBar } from "../audio/nivelUi";
import type { Sheets } from "../ui/sheets";
import { over, type Over } from "../grabar/sobre";
import { bajar, linea } from "../compose/oido";
import { OnsetDetector } from "../practice/metro";
import { yinHz } from "../modules/aprende/listen";
import { compareTake, barText, pitchNear, type Expected } from "./compare";
import { addToma, feel, feelText, PRONTO, subOf, type Note } from "../practice/pulso";
import { groupsAt, pulsesOf } from "../score/metrica";
import { tempoAt } from "../score/model";
import { midiName } from "../score/chords";

export function tomaSheet(s: Sheets) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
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
  let O: Over | null = null, opening = false;
  const expected = (): (Expected & { tick: number })[] => {
    const out: (Expected & { tick: number })[] = [];
    for (let b = a0; b <= z(); b++) for (const bt of tr.staves[0].bars[b]?.voices[0]?.beats ?? []) {
      if (bt.isRest || !bt.notes.length || bt.notes.every((n) => n.isTieDestination || n.isDead)) continue;
      out.push({ tick: mbs[b].start + bt.playbackStart, t: 0, bar: b, midi: Math.max(...bt.notes.map((n) => n.realValue)) });
    }
    return out;
  };
  const finish = async () => {
    const o = O; if (!o) return; O = null; rec.replaceChildren(icon("mic", 22), "Grabar otra vez"); rec.classList.remove("on"); status.textContent = "Escuchando tu toma…";
    const take = await o.stop(); if (!take || !body.isConnected) return;
    // Notas con altura (canto, guitarra nota por nota); si no hay altura clara (rasgueo, percusión), solo ataques.
    const notes = await linea(await bajar(take.x, take.sr), 16000); if (!body.isConnected) return;
    const onsetsAc = notes.length >= 3 ? notes.map((n) => n.t) : new OnsetDetector(0.07).push(take.x, take.sr, 0);
    const played = notes.length >= 3
      ? notes.map((n) => ({ t: n.t * 1000 + PRONTO, midi: n.midi }))
      : onsetsAc.map((t) => ({ t: t * 1000, midi: pitchNear(take.x, take.sr, t, yinHz) }));
    const exp = expected().map((e) => ({ ...e, t: e.tick <= take.last ? (take.sec(e.tick) ?? NaN) * 1000 : NaN })).filter((e) => Number.isFinite(e.t));
    if (!exp.length) { status.textContent = "No pude seguir la reproducción. Vuelve a intentar."; return; }
    const rep = compareTake(exp, played, 130, octaves);
    // Tu pulso: cómo vas en toda la toma y en qué parte del tiempo cae cada nota (para «Tu mapa de ritmo»).
    const mine = rep.bars.flatMap((b) => b.each).filter((x) => x.got !== null).sort((x, y) => exp[x.i].t - exp[y.i].t);
    const part = (x: { tick: number; bar: number }): Note["sub"] => { const g = groupsAt(ed.score, x.bar), q = (x.tick - mbs[x.bar].start) / 960, p = pulsesOf(g.groups, g.den).filter((y) => y.at <= q + 1e-6).pop(); return p ? subOf(q - p.at, p.len === 1.5 ? 1.5 : Math.min(1, p.len)) : null; };
    const known = rep.hit >= Math.max(4, rep.total * 0.4), pulse = feel(mine.map((x) => ({ t: exp[x.i].t, d: x.late }))); if (known) addToma(mine.map((x) => ({ sub: part(exp[x.i]), d: x.late })), tempoAt(ed.score, a0) * c.engine.speed);
    const name = (m: number) => midiName(m, "es").replace(/-?\d+$/, "");
    status.textContent = `Te oí ${played.length} ataques para ${rep.total} notas.`;
    result.replaceChildren(
      h("div", { class: "tk-stage" },
        h("span", { class: "tk-score" }, `${rep.score} %`),
        h("p", null, `${rep.hit} de ${rep.total} notas a tiempo y bien. ${known ? feelText(pulse) : "Reconocí pocas notas para juzgar tu tiempo."}`)),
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
        } }, "Mandar lo flojo a Pasajes difíciles"), h("button", { class: "ghost", onclick: () => void s.practice("mapa") }, "Tu mapa de ritmo")));
  };
  rec.onclick = async () => {
    if (O) { void finish(); return; } if (opening) return; opening = true; result.replaceChildren(); const o = await over(c, a0, z(), { end: () => void finish() }); opening = false; if (!o) return; if (!body.isConnected) { o.cancel(); return; }
    O = o; rec.replaceChildren(icon("close", 22), "Detener"); rec.classList.add("on"); status.textContent = "Grabando: toca o canta con la canción…";
  };
  const seg = h("div", { class: "menu-tabs", role: "group", "aria-label": "Compases" }, ...[4, 8, 16, 32].map((n) => h("button", { "aria-pressed": n === bars, onclick: (e: Event) => { bars = n; P["toma:bars"] = n; c.savePrefs(); (e.currentTarget as HTMLElement).parentElement!.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); say(); } }, String(n))));
  const body = h("div", { class: "tk" },
    ed.sel ? "" : h("div", { class: "field" }, h("span", { class: "lbl" }, "Compases"), seg),
    h("label", { class: "inline" }, h("input", { type: "checkbox", checked: octaves, onchange: (e: Event) => { octaves = (e.target as HTMLInputElement).checked; P["toma:oct"] = octaves; c.savePrefs(); } }), "La octava no importa (para cantar)"),
    status, h("div", { class: "inline" }, rec, levelBar({ idle: "Al grabar, aquí ves si te oigo bien." })), result,
    h("p", { class: "note" }, "La comparación descuenta la latencia calibrada en Ajustes → Audio. Calíbrala antes si te marca siempre tarde."));
  s.panel("Grábate encima", "full", body);
  const mo = new MutationObserver(() => { if (!body.isConnected) { mo.disconnect(); O?.cancel(); O = null; } });
  mo.observe(document.body, { childList: true, subtree: true });
}
