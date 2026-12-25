// Ventana del Taller armónico.
import "./compose.css";
import { h } from "../ui/dom";
import type { Sheets } from "../ui/sheets";
import { PROGRESSIONS, progressionIn, nextChord, reharmonize, type ProgChord } from "./taller";
import { parseChord } from "../modules/escenario/chart";
import { keysVoicing } from "../score/chords";
import { kindOf, type Op, type ClipBeat } from "../score/model";
import { splitTicks, type QNote } from "./hum";

/** El módulo de Ideas comparte el visor de acordes; se carga al pedirlo. */
const ver = async (...a: Parameters<typeof import("../ideas/ideasUi")["ver"]>) => (await import("../ideas/ideasUi")).ver(...a);

type Key = { pc: number; minor: boolean };
const NAMES = ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"];
const FN_TXT: Record<string, string> = { T: "tónica", S: "subdominante", D: "dominante", P: "prestado" };

/** Escucha una lista de acordes, uno por compás, al tempo dado (piano sintetizado, sin bajar nada). */
async function hear(names: string[], bpm: number, beats = 4) {
  const [{ ctx, playBar }] = await Promise.all([import("../band/synth")]);
  const a = ctx(), q = 60 / bpm;
  names.forEach((n, i) => {
    const c = parseChord(n); if (!c) return;
    const notes = keysVoicing(c.root, c.type, 4, 4);
    playBar([{ t: 0, inst: "comp", len: beats * 0.95, vel: 0.9, midi: notes }, { t: 0, inst: "bass", len: beats * 0.9, vel: 0.9, midi: [36 + ((c.bass ?? c.root) % 12)] }], a.currentTime + 0.1 + i * beats * q, q, { drums: 0, bass: 0.8, comp: 1 });
  });
}

/** Operaciones para una pista nueva «Acordes» (piano): un acorde por compás desde `start`, con su nombre arriba. */
export function chordTrackOps(s: Sheets, names: string[], start: number): Op[] {
  const ed = s.c.ed, sc = ed.score, t = sc.tracks.length, ops: Op[] = [{ k: "trackAdd", preset: "piano", name: "Acordes" } as Op];
  const have = sc.masterBars.length, need = start + names.length - have;
  for (let k = 0; k < need; k++) ops.push({ k: "barIns", at: have + k } as Op);
  names.forEach((n, i) => {
    const c = parseChord(n), b = start + i, mb = sc.masterBars[Math.min(b, have - 1)];
    const ticks = Math.round((mb.timeSignatureNumerator * 3840) / mb.timeSignatureDenominator);
    const notes = c ? keysVoicing(c.root, c.type, 4, 3).map((m) => ({ pitch: m, fx: [] as never[] })) : [];
    const beats: ClipBeat[] = splitTicks(ticks).map((p, k) => ({ ...p, tup: 0, notes: k ? notes.map((x) => ({ ...x, fx: ["tie" as const] })) : notes }));
    ops.push({ k: "setVoice", t, b, v: 0, beats } as Op);
    if (c) ops.push({ k: "beatFx", t, b, v: 0, i: 0, fx: "text", val: n } as Op);
  });
  return ops;
}

export function tallerSheet(s: Sheets) {
  const c = s.c, ed = c.ed, P = c.prefs as Record<string, unknown>;
  const mb0 = ed.score.masterBars[0], ks = Number(mb0.keySignature) || 0, minor0 = Number(mb0.keySignatureType) === 1;
  const maj = ((ks * 7) % 12 + 12) % 12;
  // La tonalidad elegida a mano se recuerda por canción; en las demás se parte de su armadura.
  const saved = (P["taller:keys"] as Record<string, Key>) ?? {}, id = c.songId ?? "";
  delete P["taller:key"]; // antes era una sola para todas las canciones
  let key: Key = saved[id] ?? { pc: minor0 ? (maj + 9) % 12 : maj, minor: minor0 };
  const bpm = Math.round(ed.tempoHere);
  const keySel = h("select", { id: "tl-key" }, ...[false, true].flatMap((mi) => NAMES.map((n, pc) => h("option", { value: `${pc}|${mi ? 1 : 0}`, selected: key.pc === pc && key.minor === mi }, `${n} ${mi ? "menor" : "mayor"}`)))) as HTMLSelectElement;
  const progBox = h("div", { class: "tl-list" }), nextBox = h("div", { class: "tl-list" }), reBox = h("div", { class: "tl-list" });
  const chip = (x: ProgChord) => h("span", { class: `tl-chord f${x.fn}`, title: x.why ?? FN_TXT[x.fn] }, h("b", null, x.name), h("small", null, `${x.roman} · ${FN_TXT[x.fn]}`));
  const openChord = (name: string) => {
    if (parseChord(name)) void s.chords(9, 1, name);
  };
  const addTrack = (names: string[], label: string) => {
    const start = ed.cursor.b;
    if (!confirm(`¿Agregar una pista «Acordes» con ${label} desde el compás ${start + 1}? Se puede deshacer.`)) return;
    ed.commit(chordTrackOps(s, names, start));
    c.toast(`Pista «Acordes» agregada desde el compás ${start + 1}.`);
  };
  const drawProg = () => {
    progBox.replaceChildren(...PROGRESSIONS.filter((p) => p.minor === key.minor).map((p) => {
      const ch = progressionIn(p, key);
      return h("article", { class: "tl-card" },
        h("div", { class: "tl-head" }, h("b", null, p.name), h("span", null, `${p.style} · ${p.note}`)),
        h("div", { class: "tl-chords" }, ...ch.map(chip)),
        h("div", { class: "inline" },
          h("button", { class: "ghost", onclick: () => void hear(ch.map((x) => x.name), bpm) }, "Escuchar"),
          h("button", { class: "ghost", "aria-label": `Ver ${p.name} en 3D`, onclick: () => void ver(c, p.name, ch.map((x) => x.name)) }, "3D"),
          h("button", { class: "ghost", onclick: () => addTrack(ch.map((x) => x.name), `«${p.name}»`) }, "Agregar a la canción")));
    }));
  };
  // Acorde antes del cursor (cifrados de cualquier pista, o el texto de un tiempo).
  const prevChord = (): string | null => {
    let best: { b: number; s: number; name: string } | null = null;
    for (const tr of ed.score.tracks) for (const st of tr.staves) for (let b = 0; b <= ed.cursor.b; b++) {
      const bar = st.bars[b]; if (!bar) continue;
      for (const v of bar.voices) for (const bt of v.beats) {
        const name = (bt.chordId && st.chords?.get(bt.chordId)?.name) || (bt.text && parseChord(bt.text) ? bt.text : null);
        if (name && (!best || b > best.b || (b === best.b && bt.playbackStart >= best.s))) best = { b, s: bt.playbackStart, name };
      }
    }
    return best?.name ?? null;
  };
  const drawNext = () => {
    const prev = prevChord() ?? progressionIn(PROGRESSIONS.find((p) => p.minor === key.minor)!, key)[0].name;
    const sug = nextChord(prev, key);
    nextBox.replaceChildren(h("p", { class: "note" }, `Después de ${prev} (el último acorde antes del compás ${ed.cursor.b + 1}):`),
      ...sug.map((x) => h("article", { class: "tl-card row" },
        h("div", { class: "tl-head" }, h("b", null, x.name), h("span", null, `${x.level} · ${x.why}`)),
        h("div", { class: "inline" },
          h("button", { class: "ghost", onclick: () => void hear([prev, x.name], bpm) }, "Escuchar"),
          h("button", { class: "ghost", "aria-label": `Ver ${x.name} en 3D`, onclick: () => void ver(c, `De ${prev} a ${x.name}`, [prev, x.name], 1) }, "3D"),
          h("button", { class: "ghost", onclick: () => openChord(x.name) }, "Ver formas y escribir")))));
  };
  const melody = (): { notes: QNote[]; barQ: number } => {
    const tr = ed.track, mbs = ed.score.masterBars, out: QNote[] = [];
    const sel = ed.sel ? { a: Math.min(ed.sel.a.b, ed.sel.z.b), z: Math.max(ed.sel.a.b, ed.sel.z.b) } : { a: 0, z: mbs.length - 1 };
    const base = mbs[sel.a].start;
    for (let b = sel.a; b <= sel.z; b++) {
      const v = tr.staves[0].bars[b]?.voices[0]; if (!v) continue;
      for (const bt of v.beats) {
        if (bt.isRest || !bt.notes.length) continue;
        const top = Math.max(...bt.notes.map((n) => n.realValue));
        if (bt.notes.every((n) => n.isTieDestination) && out.length) { out[out.length - 1].len += bt.playbackDuration / 960; continue; }
        out.push({ start: (mbs[b].start + bt.playbackStart - base) / 960, len: bt.playbackDuration / 960, midi: top });
      }
    }
    const m = mbs[sel.a];
    return { notes: out, barQ: (m.timeSignatureNumerator * 4) / m.timeSignatureDenominator };
  };
  const drawRe = () => {
    if (kindOf(ed.track) === "drums") { reBox.replaceChildren(h("p", { class: "note" }, "Elige la pista de la melodía (no la batería).")); return; }
    const { notes, barQ } = melody();
    if (notes.length < 3) { reBox.replaceChildren(h("p", { class: "note" }, `«${ed.track.name}» casi no tiene notas. Ponte en la pista de la melodía (o selecciona sus compases).`)); return; }
    const props = reharmonize(notes, key, [barQ]);
    reBox.replaceChildren(h("p", { class: "note" }, `Melodía de «${ed.track.name}»${ed.sel ? " (compases seleccionados)" : ""}: un acorde por compás.`),
      ...props.map((p) => h("article", { class: "tl-card" },
        h("div", { class: "tl-head" }, h("b", null, p.name), h("span", null, p.why)),
        h("p", { class: "tl-seq" }, p.chords.map((x) => x.name).join("  |  ")),
        h("div", { class: "inline" },
          h("button", { class: "ghost", onclick: () => void hear(p.chords.map((x) => x.name), bpm, barQ) }, "Escuchar"),
          h("button", { class: "ghost", "aria-label": `Ver ${p.name} en 3D`, onclick: () => void ver(c, p.name, p.chords.map((x) => x.name)) }, "3D"),
          h("button", { class: "ghost", onclick: () => addTrack(p.chords.map((x) => x.name), `la armonía «${p.name.toLowerCase()}»`) }, "Agregar a la canción")))));
  };
  keySel.onchange = () => { const [pc, mi] = keySel.value.split("|").map(Number); key = { pc, minor: mi === 1 }; delete saved[id]; saved[id] = key; for (const k of Object.keys(saved).slice(0, -60)) delete saved[k]; P["taller:keys"] = saved; c.savePrefs(); drawProg(); drawNext(); drawRe(); };
  drawProg(); drawNext(); drawRe();
  s.panel("Taller armónico", "dock",
    h("div", { class: "field" }, h("label", { for: "tl-key" }, "Tonalidad"), keySel),
    h("p", { class: "note" }, "Las propuestas salen de reglas de armonía: se explican, se escuchan y luego se escriben. «Agregar a la canción» crea una pista de piano con los acordes."),
    h("div", { class: "sec" }, h("h3", null, "Siguiente acorde"), nextBox),
    h("div", { class: "sec" }, h("h3", null, "Armonías para tu melodía"), reBox),
    h("div", { class: "sec" }, h("h3", null, "Progresiones"), progBox));
  // Al mover el cursor, las sugerencias siguen al compás y a la pista donde estás.
  s.onCursor(() => { drawNext(); drawRe(); });
}
