// Ensayo de letra: las sílabas avanzan con la melodía; te grabas y cada una queda marcada según a qué hora cayó.
import "../compose/compose.css";
import "./crear.css";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { levelBar } from "../audio/nivelUi";
import { OnsetDetector } from "../practice/metro";
import { over, type Over } from "../grabar/sobre";
import { bajar, linea } from "../compose/oido";
import { falls, linesOf, matchSyl, mergeOnsets, syllables, type Fall } from "./ensayo";

export function ensayoSheet(s: Sheets) {
  const c = s.c, { ed, engine } = c, sc = ed.score, mbs = sc.masterBars, has = (t: number) => sc.tracks[t].staves[0].bars.some((b) => b.voices[0]?.beats.some((x) => x.lyrics?.[0]));
  const t = has(ed.cursor.t) ? ed.cursor.t : sc.tracks.findIndex((_, i) => has(i));
  if (t < 0) { s.panel("Ensayar la letra", "dock", h("p", null, "Esta canción no tiene letra bajo las notas."), h("button", { class: "primary", onclick: () => void s.compose("letra") }, "Escribirla en el Letrista")); return; }
  const here = ed.sections.find((x) => ed.cursor.b >= x.b && ed.cursor.b <= x.e), hasIn = (a: number, z: number) => syllables(sc, t, a, z).length > 0;
  let a = ed.sel ? Math.min(ed.sel.a.b, ed.sel.z.b) : here && hasIn(here.b, here.e) ? here.b : 0, z = ed.sel ? Math.max(ed.sel.a.b, ed.sel.z.b) : here && hasIn(here.b, here.e) ? here.e : mbs.length - 1;
  if (!hasIn(a, z)) { a = 0; z = mbs.length - 1; }
  const syl = syllables(sc, t, a, z), first = syl[0].bar; a = Math.max(a, first); z = Math.min(z, a + 63, syl[syl.length - 1].bar);
  const list = syl.filter((x) => x.bar <= z), els: HTMLButtonElement[] = [], lines = linesOf(list).map((l) => h("p", { class: "cr-line" }, ...l.flatMap((x) => { const e = h("button", { class: "cr-syl", "aria-label": `${x.text}, compás ${x.bar + 1}`, onclick: () => ed.setCursor({ t, b: x.bar, i: 0 }) }, x.text); els.push(e); return x.cont ? [e] : [e, " "]; })));
  const box = h("div", { class: "cr-lines", tabindex: "0", "aria-label": "Letra" }, ...lines), status = h("p", { class: "note", role: "status" }), result = h("div", { class: "cr-ens" });
  const rec = h("button", { class: "rec" }, icon("mic", 22), "Grabarme"), hear = h("button", { class: "ghost" }, "Solo oír");
  status.textContent = `«${sc.tracks[t].name}», compases ${a + 1} a ${z + 1}. Usa audífonos para que el micrófono solo te oiga a ti.`;
  let cur = -1; const light = (tick: number) => { let i = -1; for (let k = 0; k < list.length && list[k].tick <= tick + 20; k++) i = k; if (i >= 0 && tick > list[i].end + 960) i = -1; if (i === cur) return; els[cur]?.classList.remove("now"); els[cur]?.parentElement?.classList.remove("now"); cur = i; const e = els[i]; if (!e) return; e.classList.add("now"); const p = e.parentElement!; p.classList.add("now"); if (p.offsetTop < box.scrollTop || p.offsetTop + p.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: p.offsetTop - 20, behavior: "smooth" }); };
  let O: Over | null = null, opening = false; const from = mbs[a].start, to = mbs[z].start + mbs[z].calculateDuration();
  const pos = (e: { currentTick: number }) => light(e.currentTick); engine.api.playerPositionChanged.on(pos);
  const play = () => { engine.playRange(() => ({ from, to }), a, z); if (!engine.playing) engine.playPause(); };
  const TXT: Record<Fall["mark"], string> = { bien: "a tiempo", tarde: "tarde", antes: "antes", falta: "no la oí separada" };
  const paint = (l: Fall[], shift: number) => {
    els.forEach((e, i) => { const f = l[i]; e.classList.remove("bien", "tarde", "antes", "falta"); e.querySelector("i")?.remove(); if (!f) return; e.classList.add(f.mark); if (f.mark === "tarde" || f.mark === "antes") e.append(h("i", null, `${f.late! > 0 ? "+" : "−"}${Math.abs(f.late!)}`)); e.setAttribute("aria-label", `${list[i].text}, compás ${list[i].bar + 1}: ${TXT[f.mark]}${f.late && f.mark !== "bien" ? ` ${Math.abs(f.late)} milisegundos` : ""}`); });
    const ok = l.filter((x) => x.mark === "bien").length, bad = l.filter((x) => x.mark === "tarde" || x.mark === "antes").sort((x, y) => Math.abs(y.late!) - Math.abs(x.late!)), lost = l.filter((x) => x.mark === "falta").length;
    result.replaceChildren(h("p", null, `${ok} de ${l.length} sílabas cayeron a tiempo.${lost ? ` ${lost} no las oí separadas de la anterior.` : ""}${Math.abs(shift) >= 60 ? ` En general cantas ${Math.round(Math.abs(shift))} ms ${shift > 0 ? "atrás" : "adelante"}; eso no lo cuento como error.` : ""}`),
      h("div", { class: "cr-key" }, ...([["a tiempo", "var(--verde-luz)"], ["tarde", "var(--laton)"], ["antes", "#7fa7d6"], ["no la oí separada", "var(--rojo-luz)"]] as const).map(([x, k]) => h("span", { style: `--k:${k}` }, x))),
      ...bad.slice(0, 6).map((f) => h("button", { class: "ar-mark", onclick: () => { ed.gotoBar(list[f.i].bar); els[f.i].scrollIntoView({ block: "center" }); } }, h("b", null, `«${list[f.i].text}», compás ${list[f.i].bar + 1}`), h("span", null, `Cayó ${Math.abs(f.late!)} ms ${f.mark}.`))));
  };
  const finish = async () => {
    const o = O; if (!o) return; O = null; rec.replaceChildren(icon("mic", 22), "Grabarme otra vez"); rec.classList.remove("on"); status.textContent = "Escuchando tu toma…"; const take = await o.stop(); if (!take) return;
    let on: number[] = []; try { on = mergeOnsets((await linea(await bajar(take.x, take.sr), 16000)).map((n) => n.t), new OnsetDetector(0.07).push(take.x, take.sr, 0)); } catch { /* queda vacío */ } if (!box.isConnected) return;
    if (on.length < 2) { status.textContent = "Casi no te oí. Acércate al micrófono y vuelve a intentar."; return; } const exp = list.map((x) => (x.tick <= take.last + 240 ? take.sec(x.tick) : null)), n = exp.findIndex((x) => x === null), E = (n < 0 ? exp : exp.slice(0, n)) as number[];
    if (E.length < 2) { status.textContent = "Se detuvo muy pronto. Canta al menos una frase."; return; } const f = falls(matchSyl(E.map((x) => x * 1000), on.map((x) => x * 1000))); status.textContent = "Listo. Toca una sílaba para ir a su compás."; paint(f.list, f.shift);
  };
  rec.onclick = async () => {
    if (O) { void finish(); return; } if (opening) return; opening = true; result.replaceChildren(); els.forEach((e) => { e.classList.remove("bien", "tarde", "antes", "falta"); e.querySelector("i")?.remove(); }); const o = await over(c, a, z, { end: () => void finish() }); opening = false; if (!o) return; if (!box.isConnected) { o.cancel(); return; }
    O = o; rec.replaceChildren(icon("close", 22), "Detener"); rec.classList.add("on"); status.textContent = "Grabando: canta con la melodía…";
  };
  hear.onclick = () => { if (engine.playing) engine.playPause(); else play(); };
  const root = h("div", { class: "cr-ens" }, box, h("div", { class: "cr-acts" }, rec, hear), levelBar({ idle: "Al grabar, aquí ves si te oigo bien." }), status, result, h("p", { class: "note" }, "Marca cuándo empezó cada sílaba, no si la afinaste. Si todo sale corrido, calibra en Ajustes → Audio."));
  s.panel("Ensayar la letra", "full", root);
  const mo = new MutationObserver(() => { if (root.isConnected) return; mo.disconnect(); engine.api.playerPositionChanged.off(pos); O?.cancel(); O = null; }); mo.observe(document.body, { childList: true, subtree: true });
}
