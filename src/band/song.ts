// De hoja de acordes a canción (función 8 del plan 2): la forma, los acordes y el tempo de la hoja, con la
// batería, el bajo y el acompañamiento de la Banda virtual escritos nota por nota para seguir arreglando.
import { createSong, applyOp, finishScore, type Op } from "../score/model";
import { voicings, CHORDS } from "../score/chords";
import { parseChord } from "../modules/escenario/chart";
import { rebuild } from "../compose/hum";
import { barHits, toPart, type BandStyle, type BarIn } from "./band";

export interface BandSongIn { title: string; tempo: number; style: BandStyle; seq: { si: number; meter: string; beats: number; chords: { at: number; name: string }[] }[]; bars: BarIn[]; sectionName: (si: number) => string }

export function buildBandSong(o: BandSongIn) {
  const score = createSong(o.style.comp === "piano" ? "banda_piano" : "banda_gtr", o.seq.length, o.title);
  const ops: Op[] = [{ k: "barProp", b: 0, prop: "tempo", val: o.tempo } as Op];
  let meter = "4/4", letter = 0;
  const defined = new Set<string>();
  o.seq.forEach((p, b) => {
    if (p.meter !== meter || b === 0) { if (p.meter !== "4/4" || b > 0) ops.push({ k: "barProp", b, prop: "ts", val: p.meter } as Op); meter = p.meter; }
    if (o.bars[b].first) ops.push({ k: "barProp", b, prop: "section", val: `${String.fromCharCode(65 + (letter++ % 26))}|${o.sectionName(p.si) || "Parte"}` } as Op);
  });
  for (const op of ops) applyOp(score, op);
  const more: Op[] = [];
  o.seq.forEach((p, b) => {
    const hits = barHits(o.style, o.bars[b]), ticks = Math.round(p.beats * 960);
    (["comp", "bass", "drums"] as const).forEach((part, t) => {
      const beats = rebuild(toPart(hits, part), [ticks], 240)[0];
      more.push({ k: "setVoice", t, b, v: 0, beats } as Op);
      // Cifrado arriba de la guitarra: diagrama (si es guitarra de 6 cuerdas) y nombre en el tiempo donde cambia.
      if (part === "comp") {
        let pos = 0;
        const starts = beats.map((x) => { const s0 = pos; pos += Math.round((3840 / x.dur) * (x.dots ? 1.5 : 1) * (x.tup === 3 ? 2 / 3 : 1)); return s0; });
        for (const ch of o.bars[b].chords) {
          const i = starts.indexOf(Math.round(ch.at * 960));
          const info = parseChord(ch.name);
          if (i < 0 || !info) continue;
          if (!defined.has(ch.name)) {
            const type = CHORDS.find((c) => c.k === info.type.k), v = type && o.style.comp === "guitar" ? voicings(info.root, type)[0] : null;
            if (v) { more.push({ k: "chordDef", t: 0, id: ch.name, name: ch.name, frets: v.frets } as Op); defined.add(ch.name); }
          }
          more.push(defined.has(ch.name) ? ({ k: "beatFx", t: 0, b, v: 0, i, fx: "chord", val: ch.name } as Op) : ({ k: "beatFx", t: 0, b, v: 0, i, fx: "text", val: ch.name } as Op));
        }
      }
    });
  });
  for (const op of more) applyOp(score, op);
  if (o.style.swing) for (let b = 0; b < o.seq.length; b++) applyOp(score, { k: "barProp", b, prop: "feel", val: 2 } as Op);
  finishScore(score);
  return score;
}
