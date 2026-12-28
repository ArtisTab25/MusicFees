// Ventanas de la fase 8 (practicar): metrónomo y entrenador, pasajes difíciles, rango vocal y búsqueda en toda
// la biblioteca. Se cargan aparte (import()) para no pesar en el arranque.
import "./practice.css";
import { levelBar } from "../audio/nivelUi";
import type * as at from "@coderline/alphatab";
import { groupsAt, pulsesOf } from "../score/metrica";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { parseMeter, barClicks, type Ramp } from "./metro";
import { Metronome } from "./metroPlayer";
import { loadPassages, savePassages, addPassage, practiced, weakPassages, reviewOrder, barsLabel, type Passage } from "./passages";
import { clearTomas, loadTomas, mapa, mapaText, MIN, pasos, SUB_NAME, type Paso } from "./pulso";
import { loadRange, saveRange, rangeFromSung, bestTranspose, capoFor, keyName, type Range } from "./range";
import { beat, mastered, masteredToday, speedOk } from "../diario/diario";
import { cardOf } from "../ui/portada";
import { loadIndex, putIndex, search, snippet, indexScore, type IndexEntry } from "./search";
import { loadStats } from "../modules/aprende/progress";
import { midiName } from "../score/chords";
import { kindOf, fromJson } from "../score/model";
import { ordered } from "../score/clip";

/** Al cerrar la ventana (o cambiar a otra) se llama `fn`. */
function onGone(el: HTMLElement, fn: () => void) {
  const sheet = el.closest(".sheet") ?? el;
  const mo = new MutationObserver(() => { if (!sheet.isConnected || !el.isConnected) { mo.disconnect(); fn(); } });
  mo.observe(document.body, { childList: true, subtree: true });
}
const seg = <T extends string | number>(label: string, opts: [T, string][], cur: T, on: (v: T) => void) => {
  const box = h("div", { class: "menu-tabs", role: "group", "aria-label": label });
  const draw = (v: T) => box.replaceChildren(...opts.map(([k, l]) => h("button", { "aria-pressed": k === v, onclick: () => { on(k); draw(k); } }, l)));
  draw(cur);
  return box;
};
const num = (id: string, v: number, min: number, max: number, step = 1) => h("input", { id, type: "number", inputmode: "numeric", value: v, min, max, step }) as HTMLInputElement;
const field = (id: string, label: string, input: HTMLElement) => h("div", { class: "field" }, h("label", { for: id }, label), input);

// ---------------------------------------------------------------- metrónomo y entrenador de tempo
export function metroSheet(s: Sheets) {
  const c = s.c, P = c.prefs as Record<string, unknown>;
  const saved = (P["metro"] as Record<string, unknown>) ?? {};
  const st = {
    meter: String(saved.meter ?? "4/4"), bpm: Number(saved.bpm ?? 90), subdiv: Number(saved.subdiv ?? 1), poly: Number(saved.poly ?? 0), vol: Number(saved.vol ?? 0.8),
    ramp: saved.ramp === true, from: Number(saved.from ?? 70), to: Number(saved.to ?? 110), step: Number(saved.step ?? 4), every: Number(saved.every ?? 4), good: saved.good === true,
  };
  const persist = () => { P["metro"] = { ...st }; c.savePrefs(); };
  const meterIn = h("input", { id: "mt-meter", type: "text", value: st.meter, list: "mt-meters", autocomplete: "off", spellcheck: "false" }) as HTMLInputElement;
  const list = h("datalist", { id: "mt-meters" }, ["4/4", "3/4", "2/4", "6/8", "5/4", "7/8", "9/8", "12/8", "3+2+2/8", "2+2+3/8", "3+3+2/8"].map((m) => h("option", { value: m })));
  const bpmIn = num("mt-bpm", st.bpm, 20, 300);
  const big = h("output", { class: "mt-big", for: "mt-bpm", "aria-live": "polite" }, String(st.bpm));
  const dots = h("div", { class: "mt-dots", "aria-hidden": "true" });
  const status = h("p", { class: "note mt-status", role: "status" }, "Toca Empezar. Con el micrófono te digo si vas adelantado o atrasado.");
  const rampBox = h("div", { class: "mt-ramp" });
  const fromIn = num("mt-from", st.from, 20, 300), toIn = num("mt-to", st.to, 20, 300), stepIn = num("mt-step", st.step, 1, 40), everyIn = num("mt-every", st.every, 1, 64);
  const goodChk = h("input", { id: "mt-good", type: "checkbox", checked: st.good }) as HTMLInputElement;
  const rampChk = h("input", { id: "mt-ramp", type: "checkbox", checked: st.ramp }) as HTMLInputElement;
  const micChk = h("input", { id: "mt-mic", type: "checkbox", checked: saved.mic === true }) as HTMLInputElement;
  let met: Metronome | null = null, goodBars = 0, bars = 0;
  const meter = () => parseMeter(meterIn.value) ?? parseMeter("4/4")!;
  const ramp = (): Ramp | null => (rampChk.checked ? { from: +fromIn.value || 70, to: +toIn.value || 110, step: +stepIn.value || 4, every: +everyIn.value || 4, needGood: goodChk.checked } : null);
  const drawDots = (on = -1) => {
    const m = meter(), pulses = barClicks(m).filter((x) => x.level > 0);
    dots.replaceChildren(...pulses.map((p, i) => h("span", { class: `d l${p.level}${i === on ? " on" : ""}` })));
  };
  const read = () => {
    const m = parseMeter(meterIn.value);
    meterIn.setAttribute("aria-invalid", String(!m));
    st.meter = m ? meterIn.value.trim() : st.meter; st.bpm = Math.max(20, Math.min(300, +bpmIn.value || st.bpm));
    st.ramp = rampChk.checked; st.from = +fromIn.value; st.to = +toIn.value; st.step = +stepIn.value; st.every = +everyIn.value; st.good = goodChk.checked;
    rampBox.hidden = !rampChk.checked;
    big.textContent = String(rampChk.checked && !met ? st.from : met?.bpm ?? st.bpm);
    drawDots();
    met?.set({ meter: meter(), bpm: rampChk.checked ? undefined : st.bpm, subdiv: st.subdiv, poly: st.poly, ramp: ramp(), volume: st.vol } as never);
    persist();
  };
  for (const el of [meterIn, bpmIn, fromIn, toIn, stepIn, everyIn, goodChk, rampChk]) el.addEventListener("change", read);
  meterIn.addEventListener("blur", () => { if (!parseMeter(meterIn.value)) c.toast("Escribe el compás como 4/4, 7/8 o 3+2+2/8."); });
  const nudge = (d: number) => h("button", { class: "ghost", "aria-label": `${d > 0 ? "Subir" : "Bajar"} ${Math.abs(d)}`, onclick: () => { bpmIn.value = String(Math.max(20, Math.min(300, (+bpmIn.value || st.bpm) + d))); read(); } }, d > 0 ? `+${d}` : `−${-d}`);
  let taps: number[] = [];
  const tapBtn = h("button", { class: "ghost", onclick: () => {
    const t = performance.now(); taps = [...taps.filter((x) => t - x < 3000), t];
    if (taps.length >= 3) { const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); bpmIn.value = String(Math.round(60000 / d)); read(); }
  } }, "Marcar");
  const startBtn = h("button", { class: "primary mt-start" }, "Empezar");
  const stop = () => { met?.stop(); met = null; startBtn.textContent = "Empezar"; drawDots(); };
  startBtn.onclick = async () => {
    if (met) { stop(); return; }
    read(); goodBars = 0; bars = 0;
    met = new Metronome({ meter: meter(), bpm: st.bpm, subdiv: st.subdiv, poly: st.poly, ramp: ramp(), volume: st.vol }, {
      onPulse: (i) => drawDots(i),
      onBar: (_b, j, bpm) => {
        bars++; if (j?.good) goodBars++; if (micChk.checked ? !!j?.hits : true) beat("ritmo");
        big.textContent = String(bpm);
        if (j) status.textContent = j.hits < j.expected ? `Oí ${j.hits} de ${j.expected} tiempos. ${goodBars} de ${bars} compases bien.`
          : `${j.meanMs === 0 ? "Justo a tiempo" : j.meanMs > 0 ? `Vas ${j.meanMs} ms tarde` : `Vas ${-j.meanMs} ms adelantado`} · ${j.good ? "compás bien" : "a tiempo pero disparejo"} · ${goodBars} de ${bars} bien.`;
        else if (rampChk.checked) status.textContent = `Compás ${bars}. Tempo ${bpm}${bpm >= (+toIn.value || 0) ? " (llegaste a la meta)" : ""}.`;
      },
    });
    try { await met.start(micChk.checked); startBtn.textContent = "Detener"; status.textContent = micChk.checked ? "Escuchando: toca o aplaude con el clic." : "Sonando."; }
    catch { met = null; micChk.checked = false; c.toast("No pude usar el micrófono. Sigue sin medir.", true); }
  };
  const fromSong = h("button", { class: "ghost", onclick: () => {
    const ed = c.ed, mb = ed.score.masterBars[ed.cursor.b];
    const g = groupsAt(ed.score, ed.cursor.b); meterIn.value = g.own ? `${g.groups.join("+")}/${g.den}` : `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`; bpmIn.value = String(Math.round(ed.tempoHere)); read();
  } }, "Tomar compás y tempo de la canción");
  rampBox.append(
    h("p", { class: "note" }, "El tempo sube solo: empieza lento y sube un poco cada tantos compases hasta la meta."),
    h("div", { class: "mt-grid" }, field("mt-from", "Desde", fromIn), field("mt-to", "Hasta", toIn), field("mt-step", "Sube", stepIn), field("mt-every", "Cada (compases)", everyIn)),
    h("label", { class: "check" }, goodChk, " Solo cuenta los compases bien tocados (necesita el micrófono)"));
  const body = h("div", { class: "mt" },
    h("div", { class: "mt-display" }, big, h("small", null, "pulsos por minuto"), dots),
    h("div", { class: "inline mt-bpmrow" }, field("mt-bpm", "Tempo", bpmIn), tapBtn, h("span", { class: "mt-nudge" }, nudge(-5), nudge(-1), nudge(1), nudge(5))),
    field("mt-meter", "Compás", meterIn), list,
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Subdivisión"), seg("Subdivisión", [[1, "Tiempo"], [2, "Corcheas"], [3, "Tresillos"], [4, "Semicorcheas"]], st.subdiv, (v) => { st.subdiv = v; read(); })),
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Polirritmo"), seg("Polirritmo", [[0, "No"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]], st.poly, (v) => { st.poly = v; read(); })),
    h("p", { class: "note" }, "Polirritmo: una segunda voz reparte ese número de golpes parejos en el compás (3 contra 4, 2 contra 3…)."),
    h("label", { class: "check" }, rampChk, " Entrenador: subir el tempo solo"), rampBox,
    h("label", { class: "check" }, micChk, " Escucharme con el micrófono y decirme si voy a tiempo"),
    status, h("div", { class: "inline" }, startBtn, fromSong));
  micChk.addEventListener("change", () => { P["metro"] = { ...st, mic: micChk.checked }; c.savePrefs(); });
  read();
  s.panel("Metrónomo y entrenador", "full", body);
  onGone(body, stop);
}

// ---------------------------------------------------------------- pasajes difíciles
export function passagesSheet(s: Sheets) {
  const c = s.c, ed = c.ed, engine = c.engine, song = c.songId ?? "sin-cancion";
  let list = loadPassages(song);
  const P = c.prefs as Record<string, unknown>;
  let startSpeed = Number(P["pass:speed"] ?? 0.8), climb = P["pass:climb"] !== false;
  let active: string | null = null;
  // Ejercicio en pasos: el pasaje se parte y se va armando.
  let ex: { id: string; l: Paso[]; i: number } | null = null; const looped = engine.loop; const stepBox = h("div", { class: "ps-pasos", hidden: true });
  const playStep = () => {
    if (!ex) return; const p = ex.l[ex.i], mbs = ed.score.masterBars, bar = (t: number) => { let b = 0; while (b + 1 < mbs.length && mbs[b + 1].start <= t) b++; return b; };
    if (engine.playing) engine.playPause(); engine.loop = true; engine.speed = p.speed; engine.playRange(() => ({ from: p.from, to: p.to }), bar(p.from), bar(p.to - 1)); ed.gotoBar?.(bar(p.from)); if (!engine.playing) engine.playPause(); c.refresh(); drawStep();
  };
  const nextStep = (ok: boolean) => {
    if (!ex) return; beat("pasajes", c.songId); const pas = list.find((x) => x.id === ex!.id); if (ok && ex.i === ex.l.length - 1) { ex = null; if (engine.playing) engine.playPause(); engine.clearRange(); engine.loop = looped; if (pas) { active = pas.id; engine.speed = 1; mark(pas, true); active = null; } stepBox.hidden = true; c.toast("Pasaje completo a su velocidad."); draw(); return; }
    ex.i = Math.max(0, Math.min(ex.l.length - 1, ex.i + (ok ? 1 : -1))); playStep();
  };
  const drawStep = () => {
    stepBox.hidden = !ex; if (!ex) return; const p = ex.l[ex.i];
    stepBox.replaceChildren(h("p", null, h("b", null, `Paso ${ex.i + 1} de ${ex.l.length}`), ` · ${Math.round(p.speed * 100)} %`), h("p", { role: "status" }, p.text), h("progress", { max: ex.l.length, value: ex.i, "aria-label": "Avance del ejercicio" }),
      h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => nextStep(true) }, ex.i === ex.l.length - 1 ? "Me salió: terminar" : "Me salió: siguiente"), h("button", { class: "ghost", disabled: ex.i === 0, onclick: () => nextStep(false) }, "Volver un paso"), h("button", { class: "ghost", onclick: () => { ex = null; if (engine.playing) engine.playPause(); engine.clearRange(); engine.loop = looped; engine.speed = 1; c.refresh(); drawStep(); } }, "Dejarlo")));
  };
  const exercise = (p: Passage) => {
    if (ed.cursor.t !== p.track) ed.selectTrack(p.track); active = null; const l = passageSteps(ed.score, p.from, Math.min(p.to, ed.score.masterBars.length - 1)); if (!l.length) { c.toast("Ese pasaje ya no está en la canción."); return; }
    ex = { id: p.id, l, i: 0 }; draw(); playStep(); stepBox.scrollIntoView({ block: "nearest" });
  };
  const save = () => savePassages(song, list);
  const noteIn = h("input", { id: "ps-note", type: "text", placeholder: "Por ejemplo: la cejilla del puente", maxlength: 120 }) as HTMLInputElement;
  const listBox = h("div", { class: "ps-list" }), sugBox = h("div", { class: "ps-list" });
  const trackName = (t: number) => ed.score.tracks[t]?.name ?? `Pista ${t + 1}`;
  const practice = (p: Passage) => {
    active = p.id;
    if (ed.cursor.t !== p.track) ed.selectTrack(p.track);
    engine.speed = startSpeed;
    engine.loopBars({ s: p.from, e: p.to });
    ed.gotoBar?.(p.from);
    if (!engine.playing) engine.playPause();
    c.toast(`Repitiendo ${barsLabel(p)} al ${Math.round(startSpeed * 100)} %.`);
    c.refresh(); draw();
  };
  const mark = (p: Passage, clean: boolean) => {
    const was = mastered(p); list = practiced(list, p.id, clean, Date.now(), engine.speed); save(); beat("pasajes", c.songId); if (clean) speedOk(c.songId, engine.speed);
    if (!was && mastered(list.find((x) => x.id === p.id)!)) { masteredToday(); c.toast(`Dominaste ${barsLabel(p)}.`); }
    if (clean && climb && engine.speed < 1) { engine.speed = Math.min(1, Math.round((engine.speed + 0.05) * 100) / 100); c.toast(`Bien. Ahora al ${Math.round(engine.speed * 100)} %.`); c.refresh(); }
    draw();
  };
  const draw = () => {
    const ordered = reviewOrder(list);
    listBox.replaceChildren(...(ordered.length ? ordered.map((p) => {
      const on = active === p.id;
      const rate = mastered(p) ? ` · dominado${p.best ? ` al ${Math.round(p.best * 100)} %` : ""}` : p.reps ? ` · ${p.ok} de ${p.reps} vueltas limpias` : " · sin repasar";
      return h("div", { class: `ps-item${on ? " on" : ""}` },
        h("div", { class: "ps-main" }, h("b", null, barsLabel(p)), h("span", null, `${trackName(p.track)}${rate}`), p.note ? h("span", { class: "ps-note" }, p.note) : null),
        h("div", { class: "ps-acts" },
          on ? h("button", { class: "ghost", onclick: () => mark(p, true) }, "Me salió") : h("button", { class: "primary", onclick: () => { ex = null; drawStep(); practice(p); } }, "Repasar"), on ? null : h("button", { class: "ghost", "aria-label": `Practicar en pasos ${barsLabel(p)}`, onclick: () => exercise(p) }, "En pasos"),
          on ? h("button", { class: "ghost", onclick: () => mark(p, false) }, "Fallé") : null,
          h("button", { class: "ghost", "aria-label": `Editar la nota de ${barsLabel(p)}`, onclick: () => { const n = prompt("Nota del pasaje", p.note); if (n !== null) { list = list.map((x) => (x.id === p.id ? { ...x, note: n.trim().slice(0, 120) } : x)); save(); draw(); } } }, "Nota"),
          h("button", { class: "ghost danger", "aria-label": `Quitar ${barsLabel(p)}`, onclick: () => { if (confirm(`¿Quitar el pasaje de ${barsLabel(p)}? Se pierde su conteo de vueltas.`)) { list = list.filter((x) => x.id !== p.id); if (active === p.id) { active = null; engine.loopBars(null); engine.loop = false; } save(); draw(); } } }, "Quitar")));
    }) : [h("p", { class: "note" }, "Todavía no marcas pasajes. Selecciona compases en la partitura (o deja el cursor en uno) y toca «Marcar».")]));
    const stats = loadStats(song, ed.cursor.t);
    const sug = weakPassages(stats, ed.cursor.t).filter((w) => !list.some((p) => p.track === w.track && p.from <= w.from && p.to >= w.to));
    sugBox.replaceChildren(...(sug.length ? sug.map((w) => h("div", { class: "ps-item" },
      h("div", { class: "ps-main" }, h("b", null, barsLabel(w)), h("span", null, `Te sale ${Math.round(w.score * 100)} % de las veces en Aprender`)),
      h("div", { class: "ps-acts" }, h("button", { class: "ghost", onclick: () => { list = addPassage(list, { ...w, note: "Sugerido por Aprender" }); save(); draw(); } }, "Agregar"))))
      : [h("p", { class: "note" }, "Aquí aparecen los compases que más fallas cuando practicas esta pista en Aprender con «Espera».")]));
  };
  const markBtn = h("button", { class: "primary", onclick: () => {
    const sel = ed.sel ? ordered(ed.sel) : null;
    const from = sel ? sel.s.b : ed.cursor.b, to = sel ? sel.e.b : ed.cursor.b;
    list = addPassage(list, { from, to, track: ed.cursor.t, note: noteIn.value.trim() }); save(); noteIn.value = "";
    c.toast(`Marcado: ${barsLabel({ from, to })}.`); draw();
  } }, "Marcar");
  const sel = ed.sel ? ordered(ed.sel) : null;
  const here = barsLabel({ from: sel ? sel.s.b : ed.cursor.b, to: sel ? sel.e.b : ed.cursor.b });
  const body = h("div", { class: "ps" },
    h("p", { class: "note" }, `Se marca ${here} de «${trackName(ed.cursor.t)}». Los pasajes se guardan en este dispositivo.`),
    field("ps-note", "Nota", noteIn), h("div", { class: "inline" }, markBtn),
    stepBox, h("h3", null, "Para repasar"), listBox,
    h("div", { class: "field" }, h("span", { class: "lbl" }, "Empezar al"), seg("Velocidad inicial", [[0.6, "60 %"], [0.7, "70 %"], [0.8, "80 %"], [1, "100 %"]], startSpeed, (v) => { startSpeed = v; P["pass:speed"] = v; c.savePrefs(); })),
    h("label", { class: "check" }, h("input", { type: "checkbox", checked: climb, onchange: (e: Event) => { climb = (e.target as HTMLInputElement).checked; P["pass:climb"] = climb; c.savePrefs(); } }), " Subir 5 % cada vez que te sale"),
    h("h3", null, "Sugeridos por Aprender"), sugBox);
  draw();
  s.panel("Pasajes difíciles", "full", body);
  const pos = () => { if ((active || ex) && engine.playing) beat("pasajes", c.songId); }; engine.api.playerPositionChanged.on(pos);
  onGone(body, () => { engine.api.playerPositionChanged.off(pos); if (active) engine.speed = 1; if (ex) { if (engine.playing) engine.playPause(); engine.clearRange(); engine.loop = looped; engine.speed = 1; } if (active || ex) c.refresh(); });
}

/** Los pasos de un pasaje: un compás se parte por sus pulsos; varios, por compases. */
export function passageSteps(sc: at.model.Score, a: number, z: number): Paso[] {
  const mbs = sc.masterBars; if (!mbs[a] || z < a) return []; const cuts: number[] = [], where = new Map<number, string>(), end = mbs[z].start + mbs[z].calculateDuration();
  for (let b = a; b <= z; b++) { const g = groupsAt(sc, b), pl = z - a < 2 ? pulsesOf(g.groups, g.den) : [{ at: 0, len: 0 }]; pl.forEach((p, i) => { const t = mbs[b].start + p.at * 960; if (t >= end) return; cuts.push(t); where.set(t, pl.length > 1 ? `compás ${b + 1}, tiempo ${i + 1}` : `compás ${b + 1}`); }); } cuts.push(end);
  return pasos(cuts, (f, t) => { const last = cuts[cuts.indexOf(t) - 1], x = where.get(f) ?? "", y = where.get(last) ?? ""; return x === y ? x : y.startsWith(x.split(",")[0]) && x.includes(",") ? `${x} a ${y.split("tiempo ")[1]}` : `${x} a ${y}`; });
}

// ---------------------------------------------------------------- mapa de ritmo
export function mapaSheet(s: Sheets) {
  const box = h("div", { class: "pm" });
  const draw = () => {
    const ts = loadTomas(), rows = mapa(ts), side = (d: number) => (Math.abs(d) < 8 ? "justo" : d < 0 ? `${-d} ms antes` : `${d} ms después`);
    if (!rows.length) { box.replaceChildren(h("p", null, "Aquí sale en qué partes del tiempo te adelantas o te atrasas."), h("p", { class: "note" }, "Se llena solo con «Grábate encima» y con las lecciones en «Con ritmo»."), h("div", { class: "inline" }, h("button", { class: "primary", onclick: () => void s.train("toma") }, "Grábate encima"), h("button", { class: "ghost", onclick: () => { s.close(); s.c.gallery(); } }, "Elegir una lección"))); return; }
    box.replaceChildren(h("p", { class: "pm-frase", role: "status" }, mapaText(rows)),
      h("div", { class: "pm-eje", "aria-hidden": "true" }, h("span", null, "antes"), h("span", null, "tu pulso"), h("span", null, "después")),
      ...rows.map((r) => { const d = r.sub === "tiempo" ? 0 : r.rel ?? r.abs, few = r.n < MIN, w = Math.min(46, Math.max(3, (r.spread / 100) * 46)), bar = h("i", { class: "pm-ancho" }), dot = h("b", { class: "pm-punto" }), x = 50 + Math.max(-46, Math.min(46, (d / 100) * 46)); bar.style.left = `${x - w}%`; bar.style.width = `${w * 2}%`; dot.style.left = `${x}%`;
        return h("div", { class: `pm-fila${few ? " pocas" : ""}` }, h("div", { class: "pm-nom" }, h("b", null, SUB_NAME[r.sub]), h("span", null, few ? `${r.n} notas: faltan ${MIN - r.n} para estar seguro` : `${r.sub === "tiempo" ? "es tu referencia" : side(d)} · se mueve ${r.spread} ms · ${r.n} notas`)), h("div", { class: "pm-carril", "aria-hidden": "true" }, bar, dot)); }),
      h("p", { class: "note" }, `Cada fila se compara con tus propias notas en el tiempo, así que el retraso del teléfono no cuenta. Son tus últimas ${ts.length} ${ts.length === 1 ? "toma" : "tomas"}. La franja es cuánto te mueves.`),
      h("div", { class: "inline" }, h("button", { class: "ghost", onclick: () => { if (confirm("¿Borrar tu mapa de ritmo y empezar de cero? No se puede deshacer.")) { clearTomas(); draw(); } } }, "Empezar de cero")));
  };
  draw(); s.panel("Tu mapa de ritmo", "full", box);
}

// ---------------------------------------------------------------- rango vocal, tono y cejilla
const NOTE_OPTS = Array.from({ length: 49 }, (_, i) => 36 + i); // Do2 … Do6
export function vocalSheet(s: Sheets) {
  const c = s.c, ed = c.ed;
  let range: Range | null = loadRange();
  const tracks = ed.score.tracks.map((t, i) => ({ t, i })).filter(({ t }) => kindOf(t) !== "drums");
  const guess = tracks.find(({ t }) => /voz|vocal|canto|melod|lead|voice/i.test(t.name)) ?? tracks[0];
  let tIdx = guess?.i ?? 0;
  const out = h("div", { class: "vr-out" });
  const loSel = h("select", { id: "vr-lo" }, NOTE_OPTS.map((m) => h("option", { value: m }, midiName(m, "es")))) as HTMLSelectElement;
  const hiSel = h("select", { id: "vr-hi" }, NOTE_OPTS.map((m) => h("option", { value: m }, midiName(m, "es")))) as HTMLSelectElement;
  const setSel = () => { if (range) { loSel.value = String(range.lo); hiSel.value = String(range.hi); } else { loSel.value = "48"; hiSel.value = "67"; } };
  const onPick = () => { const lo = +loSel.value, hi = +hiSel.value; if (hi - lo < 5) { c.toast("El agudo debe quedar al menos 5 medios tonos arriba del grave."); setSel(); return; } range = { lo, hi }; saveRange(range); draw(); };
  loSel.onchange = onPick; hiSel.onchange = onPick;
  const trackSel = h("select", { id: "vr-track" }, tracks.map(({ t, i }) => h("option", { value: i, selected: i === tIdx }, t.name))) as HTMLSelectElement;
  trackSel.onchange = () => { tIdx = +trackSel.value; draw(); };
  const notesOf = (t: number) => {
    const ns: number[] = [];
    for (const st of ed.score.tracks[t].staves) for (const bar of st.bars) for (const v of bar.voices) for (const b of v.beats) for (const n of b.notes) if (!n.isTieDestination && !n.isDead) ns.push(n.realValue);
    return ns;
  };
  const songKey = () => { const mb = ed.score.masterBars[0]; const ks = Number(mb.keySignature) || 0; return { pc: ((ks * 7) % 12 + 12) % 12 + (Number(mb.keySignatureType) === 1 ? 9 : 0), minor: Number(mb.keySignatureType) === 1 }; };
  const draw = () => {
    if (!range) { out.replaceChildren(h("p", { class: "note" }, "Primero mide o elige tu nota más grave y la más aguda que cantas cómodo.")); return; }
    const ns = notesOf(tIdx);
    if (!ns.length) { out.replaceChildren(h("p", { class: "note" }, "Esa pista no tiene notas. Elige la de la melodía.")); return; }
    const lo = Math.min(...ns), hi = Math.max(...ns);
    const fits = bestTranspose(ns, range);
    const now = fits.find((f) => f.semis === 0)!;
    const k = songKey(), kpc = k.pc % 12;
    const opt = (f: typeof fits[number]) => {
      const nk = (kpc + f.semis + 120) % 12, caps = capoFor(nk, k.minor);
      return h("div", { class: "vr-fit" },
        h("div", null, h("b", null, f.semis === 0 ? "Tono original" : `${f.semis > 0 ? "Subir" : "Bajar"} ${Math.abs(f.semis)} medio${Math.abs(f.semis) === 1 ? "" : "s"} tono${Math.abs(f.semis) === 1 ? "" : "s"}`), ` → ${keyName(nk, k.minor)}`),
        h("span", null, f.out ? `${f.out} de ${f.total} notas fuera (${f.low} graves, ${f.high} agudas)` : "Todas las notas caben en tu rango", ` · melodía de ${midiName(f.lo, "es")} a ${midiName(f.hi, "es")}`),
        caps.length ? h("span", { class: "vr-capo" }, "Guitarra: ", caps.map((x) => x.text).join("; o ")) : null,
        f.semis !== 0 ? h("button", { class: "ghost", onclick: () => { if (confirm(`¿Cambiar el tono de toda la canción ${f.semis > 0 ? "+" : ""}${f.semis}? Se puede deshacer.`)) { c.toast(ed.transposeSong(f.semis)); draw(); } } }, "Cambiar el tono de la canción") : null);
    };
    out.replaceChildren(
      h("p", null, `Tu rango: ${midiName(range.lo, "es")} a ${midiName(range.hi, "es")}. Melodía de «${ed.score.tracks[tIdx].name}»: ${midiName(lo, "es")} a ${midiName(hi, "es")}.`),
      now.out ? h("p", { class: "vr-warn" }, `En el tono actual te quedan ${now.out} notas fuera (${now.low} muy graves, ${now.high} muy agudas).`) : h("p", { class: "vr-ok" }, "En el tono actual la cantas completa."),
      h("h3", null, "Tonos que te quedan mejor"), ...fits.filter((f) => f.semis !== 0 || now.out === 0).slice(0, 3).map(opt));
  };
  // Medir: 6 segundos de la nota más grave y 6 de la más aguda.
  const measureBtn = h("button", { class: "primary" }, "Medir cantando");
  measureBtn.onclick = async () => {
    const { listenMic } = await import("../modules/aprende/listen");
    const take = async (msg: string) => {
      const got: number[] = [];
      c.toast(msg);
      const l = await listenMic((m) => got.push(...m));
      await new Promise((r) => setTimeout(r, 6000));
      l.stop();
      return got;
    };
    try {
      measureBtn.disabled = true;
      const low = await take("Canta tu nota más grave y sostenla, bajando poco a poco (6 s)…");
      const high = await take("Ahora la más aguda que cantas sin forzar (6 s)…");
      const r = rangeFromSung([...low, ...high]);
      if (!r || !low.length || !high.length) { c.toast("No te oí bien. Acércate al micrófono o elige las notas a mano.", true); return; }
      range = { lo: Math.min(r.lo, ...low), hi: Math.max(r.hi, ...high) };
      range = { lo: Math.round(range.lo), hi: Math.round(range.hi) };
      saveRange(range); setSel(); draw();
      c.toast(`Tu rango: ${midiName(range.lo, "es")} a ${midiName(range.hi, "es")}.`);
    } catch { c.toast("No pude usar el micrófono. Elige tus notas a mano.", true); }
    finally { measureBtn.disabled = false; }
  };
  setSel();
  const body = h("div", { class: "vr" },
    h("p", { class: "note" }, "Canta tu nota más grave y la más aguda (o elígelas). Con eso te digo qué tono de la canción te queda cómodo y qué cejilla usar en la guitarra. Tu rango se guarda en este dispositivo."),
    h("div", { class: "inline" }, measureBtn, levelBar({ compact: true, idle: "" })),
    h("div", { class: "mt-grid" }, field("vr-lo", "Nota grave", loSel), field("vr-hi", "Nota aguda", hiSel)),
    field("vr-track", "Melodía", trackSel), out);
  draw();
  s.panel("Tu rango, tu tono y tu cejilla", "full", body);
}

// ---------------------------------------------------------------- búsqueda en toda la biblioteca
export async function searchSheet(s: Sheets, openChart: (id: string) => void) {
  const c = s.c;
  const input = h("input", { id: "sr-q", type: "search", class: "libsearch", placeholder: "Título, palabra de la letra, sección o acorde (Fa#m, Bb7…)", autocomplete: "off" }) as HTMLInputElement;
  const res = h("div", { class: "sr-res", role: "list" });
  const info = h("p", { class: "note" });
  let charts: IndexEntry[] = [];
  try {
    const st = await import("../modules/escenario/store"), ch = await import("../modules/escenario/chart");
    charts = (await st.charts()).map((d) => {
      const p = ch.parseChart(d.text);
      const words = d.text.split("\n").filter((l) => /^\s*>/.test(l)).map((l) => l.replace(/^\s*>/, "").replace(/\|/g, " ")).join(" ");
      return { id: d.id, kind: "chart" as const, title: d.title, artist: p.meta.artist, chords: ch.chordsIn(p), words, sections: p.sections.map((x) => x.name), tracks: [], t: d.t };
    });
  } catch { /* sin hojas */ }
  const { localList, loadLocalDoc } = await import("../collab/cloud");
  const songsList = localList();
  const idx = () => Object.values(loadIndex()).filter((e) => songsList.some((x) => x.id === e.id));
  const missing = () => songsList.filter((x) => !loadIndex()[x.id]);
  const readAll = h("button", { class: "ghost" }, "Leer las que faltan");
  readAll.onclick = async () => {
    readAll.disabled = true;
    const todo = missing(); let n = 0;
    for (const e of todo) {
      try { const json = await loadLocalDoc(e.id); if (json) { const sc = fromJson(json); putIndex({ ...indexScore(e.id, sc, e.updated), card: cardOf(sc) }); n++; } } catch { /* canción dañada: se salta */ }
      info.textContent = `Leyendo ${n} de ${todo.length}…`;
      await new Promise((r) => setTimeout(r, 0));
    }
    drawInfo(); run();
  };
  const drawInfo = () => {
    const m = missing().length;
    info.replaceChildren(`${songsList.length - m} canciones y ${charts.length} hojas listas para buscar.`, m ? ` Faltan ${m} canciones que no se han guardado desde esta versión. ` : "", m ? readAll : "");
    readAll.disabled = false;
  };
  const run = () => {
    const q = input.value.trim();
    if (!q) { res.replaceChildren(); return; }
    const hits = search([...idx(), ...charts], q).slice(0, 40);
    res.replaceChildren(...(hits.length ? hits.map((hit) => {
      const e = hit.e, sn = snippet(e.words, q);
      return h("button", { class: "listbtn sr-hit", role: "listitem", onclick: async () => { if (e.kind === "chart") openChart(e.id); else { await c.openSong(e.id); } } },
        h("b", null, e.title), h("span", null, `${e.kind === "chart" ? "Hoja del Escenario" : "Canción"}${e.artist ? ` · ${e.artist}` : ""}${hit.why.length ? ` · ${hit.why.join(", ")}` : ""}`),
        sn ? h("span", { class: "sr-snip" }, sn) : null);
    }) : [h("p", { class: "note" }, `Nada con «${q}». Prueba con menos palabras o con el acorde escrito de otra forma (Fa#m o F#m).`)]));
  };
  let t = 0;
  input.addEventListener("input", () => { clearTimeout(t); t = window.setTimeout(run, 150); });
  drawInfo();
  s.panel("Buscar en toda la biblioteca", "full", h("label", { class: "field libfield", for: "sr-q" }, h("span", null, "Buscar"), input), h("button", { class: "ghost", onclick: () => void s.viva("tararear") }, "Buscar tarareando"), info, res);
  setTimeout(() => input.focus(), 50);
}
