// Ventana de Oído: un ejercicio a la vez, con material de tus canciones y hojas cuando se puede.
import "./train.css";
import { levelBar } from "../audio/nivelUi";
import { h, icon } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { beat } from "../diario/diario";
import { TOPICS, question, record, loadProgress, saveProgress, heardMatches, rng, type Topic, type Question, type Material, type PlayItem } from "./oido";

export async function playItems(items: PlayItem[], bpm = 90) {
  const { ctx, playBar } = await import("../band/synth");
  const a = ctx(), q = 60 / bpm;
  playBar(items.map((it) => (it.click ? { t: it.t, inst: "rim" as const, len: 0.1, vel: 1 } : { t: it.t, inst: "comp" as const, len: it.len, vel: 1, midi: it.midi })), a.currentTime + 0.12, q, { drums: 1, bass: 0, comp: 1.6 });
}

/** Material de tus canciones: progresiones de la canción abierta y de tus hojas; melodía de la pista actual. */
export async function material(s: Sheets): Promise<Material> {
  const ed = s.c.ed, progressions: NonNullable<Material["progressions"]> = [], melodies: NonNullable<Material["melodies"]> = [];
  try {
    const { parseChord } = await import("../modules/escenario/chart");
    let sec = "", cur: string[] = [];
    const flush = () => { if (cur.length >= 3) progressions.push({ song: ed.score.title || "tu canción", section: sec, chords: cur }); cur = []; };
    ed.score.masterBars.forEach((mb, b) => {
      if (mb.section) { flush(); sec = mb.section.text || mb.section.marker; }
      for (const tr of ed.score.tracks) for (const st of tr.staves) for (const v of st.bars[b]?.voices ?? []) for (const bt of v.beats) {
        const n = (bt.chordId && st.chords?.get(bt.chordId)?.name) || (bt.text && parseChord(bt.text) ? bt.text : null);
        if (n && cur[cur.length - 1] !== n) cur.push(n);
      }
    });
    flush();
    const st = await import("../modules/escenario/store"), ch = await import("../modules/escenario/chart");
    for (const d of (await st.charts()).slice(0, 30)) {
      const c = ch.parseChart(d.text);
      for (const sct of c.sections) {
        const names = ch.chordsIn({ ...c, sections: [sct] });
        if (names.length >= 3) progressions.push({ song: d.title, section: sct.name, chords: names });
      }
    }
  } catch { /* sin acordes */ }
  const tr = ed.track;
  if (!tr.staves[0].isPercussion) {
    const ns: number[] = [];
    for (const bar of tr.staves[0].bars) for (const bt of bar.voices[0].beats) if (bt.notes.length && !bt.notes.every((n) => n.isTieDestination)) ns.push(Math.max(...bt.notes.map((n) => n.realValue)));
    if (ns.length >= 6) for (let i = 0; i + 8 <= ns.length && melodies.length < 20; i += 8) melodies.push({ song: ed.score.title || "tu canción", notes: ns.slice(i, i + 8) });
  }
  return { progressions, melodies };
}

export async function oidoSheet(s: Sheets) {
  const c = s.c, P = c.prefs as Record<string, unknown>;
  let topic: Topic = (P["oido:topic"] as Topic) ?? "intervalos";
  let prog = loadProgress();
  const mat = await material(s);
  const r = rng(Date.now() & 0xffffffff);
  let q: Question | null = null, answered = false;
  const tabs = h("div", { class: "menu-tabs od-tabs", role: "group", "aria-label": "Tema" });
  const card = h("div", { class: "od-card" });
  const stat = h("p", { class: "note od-stat", "aria-live": "polite" });
  let listener: { stop: () => void } | null = null;
  let inst: { stop: () => void } | null = null;
  const stopListen = () => { listener?.stop(); listener = null; }, stopInst = () => { inst?.stop(); inst = null; };
  const drawTabs = () => tabs.replaceChildren(...TOPICS.map((t) => h("button", { "aria-pressed": t.id === topic, onclick: () => { topic = t.id; P["oido:topic"] = t.id; c.savePrefs(); next(); } }, t.name)));
  const drawStat = () => {
    const t = prog[topic];
    stat.textContent = t ? `Nivel ${t.level} de 3 · ${t.ok} de ${t.total} bien en total · últimas: ${t.recent.filter(Boolean).length} de ${t.recent.length}` : "Nivel 1 de 3. Con 8 de 10 bien subes de nivel.";
  };
  const answer = (opt: string, btn?: HTMLElement, said = "") => {
    if (!q || answered) return;
    answered = true; stopListen(); beat("oido");
    const ok = opt === q.answer;
    const res = record(prog, q, ok); prog = res.p; saveProgress(prog);
    card.querySelectorAll<HTMLButtonElement>(".od-opt").forEach((b) => { b.disabled = true; if (b.dataset.v === q!.answer) b.classList.add("ok"); });
    if (btn && !ok) btn.classList.add("bad");
    const fb = card.querySelector(".od-fb")!;
    fb.textContent = (said ? `${said} ` : "") + (ok ? "¡Bien!" : `Era «${q.answer}».`) + (q.detail ? ` (${q.detail})` : "") + (res.levelUp ? " Subiste de nivel." : "");
    fb.className = `od-fb ${ok ? "ok" : "bad"}`;
    (card.querySelector(".od-next") as HTMLElement).hidden = false;
    drawStat();
  };
  const ed3 = () => c.ed.track;
  const next = () => {
    stopListen(); stopInst(); drawTabs(); drawStat();
    q = question(topic, prog[topic]?.level ?? 1, prog[topic]?.misses ?? {}, r, mat);
    answered = false;
    const playBtn = h("button", { class: "primary od-play", onclick: () => void playItems(q!.play) }, icon("play", 20), "Escuchar");
    const opts = h("div", { class: "od-opts" }, ...q.options.map((o) => { const b = h("button", { class: "od-opt", "data-v": o }, o) as HTMLButtonElement; b.onclick = () => answer(o, b); return b; }));
    const playIt = q.notes && topic === "melodia" ? h("button", { class: "ghost", onclick: async (e: Event) => {
      const b = e.currentTarget as HTMLButtonElement;
      if (listener) { stopListen(); b.textContent = "Contestar tocando"; return; }
      const heard: number[] = [];
      const lm = await import("../modules/aprende/listen");
      try {
        listener = await lm.listenMidi((m) => { heard.push(...m); check(); }).catch(() => lm.listenMic((m) => { heard.push(...m); check(); }));
        b.textContent = "Escuchando… (toca la frase)";
      } catch { c.toast("No pude usar el micrófono ni un instrumento MIDI.", true); }
      function check() { if (q?.notes && heardMatches(heard, q.notes)) answer(q.answer); }
    } }, "Contestar tocando") : "";
    // Sobre el instrumento: intervalos, acordes y melodías se contestan tocando el modelo.
    const spot = h("div"), ns = topic === "acordes" ? q.play[0]?.midi : topic === "intervalos" || topic === "melodia" ? q.notes : undefined, in3d = ns && ns.length > 1 ? h("button", { class: "ghost", onclick: async (e: Event) => {
      const b = e.currentTarget as HTMLButtonElement, my = q; b.disabled = true; stopListen();
      try { const m = await import("../modules/aprende/contesta"); if (q !== my || answered) return; stopInst(); const a = m.answerOn({ prefs: P, savePrefs: c.savePrefs, track: ed3(), task: { topic: topic as "intervalos" | "acordes" | "melodia", notes: ns }, done: (ok, said) => { if (q === my) answer(ok ? my!.answer : "", undefined, said); } }); inst = a; spot.replaceChildren(a.el); b.hidden = true; card.querySelector<HTMLElement>(".od-opts")!.hidden = true; a.el.scrollIntoView({ block: "nearest" }); }
      catch { b.disabled = false; c.toast("No se pudo abrir el instrumento: revisa tu conexión.", true); }
    } }, "Contestar en el instrumento") : "";
    card.replaceChildren(h("p", { class: "od-q" }, q.prompt), q.play.length ? playBtn : h("p", { class: "note" }, "Imagina cómo suena y elige."), opts, in3d, spot, playIt, playIt ? levelBar({ compact: true, idle: "" }) : "",
      h("p", { class: "od-fb", "aria-live": "polite" }), h("button", { class: "ghost od-next", hidden: true, onclick: next }, "Siguiente"));
    if (q.play.length) void playItems(q.play);
  };
  beat("oido"); next();
  const body = h("div", { class: "od" },
    h("p", { class: "note" }, mat.progressions?.length || mat.melodies?.length ? "Algunos ejercicios salen de tus canciones y de tus hojas del Escenario." : "Abre una canción con acordes o melodía para practicar con tu propio material."),
    tabs, stat, card);
  s.panel("Oído", "full", body);
  const mo = new MutationObserver(() => { if (!body.isConnected) { mo.disconnect(); stopListen(); stopInst(); } });
  mo.observe(document.body, { childList: true, subtree: true });
}
