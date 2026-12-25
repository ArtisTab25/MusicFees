// 4.1: ligaduras y grupos que ya no se pierden, frases en el PDF, acento por grupos y voces calladas.
import { test } from "node:test"; import assert from "node:assert/strict"; import * as at from "@coderline/alphatab";
import { applyOp, beatToClip, createSong, finishScore, fromJson, setMeta, metaMap, toJson, tupDen, voiceAt, type ClipBeat, type Op } from "../src/score/model";
import { clipTicks } from "../src/score/clip"; import { lens, oddTuplet, read, write, line, toEv } from "../src/arreglo/base"; import { variants } from "../src/arreglo/motivo";
import { songMidi } from "../src/player/smf"; import { mutedVoices, withAllVoices } from "../src/player/voces"; import { pathSubs } from "../src/modules/escenario/frasePdf";
const n = (str: number, fret: number) => [{ str, fret, pitch: [0, 40, 45, 50, 55, 59, 64][str] + fret, fx: [] }], c = (o: Partial<ClipBeat> & { dur: number }): ClipBeat => ({ dots: 0, tup: 0, notes: n(4, 5), ...o });
const go = (s: at.model.Score, ...ops: Op[]) => { for (const o of ops) applyOp(s, o); finishScore(s); return s; };
const clips = (s: at.model.Score, b: number, v = 0) => voiceAt(s.tracks[0], b, v)!.beats.map((x) => beatToClip(s.tracks[0], x));
const song = () => createSong("blank_gtr", 4);
const notes = (s: at.model.Score, all = false) => { const f = () => { const mf = new at.midi.MidiFile(); new at.midi.MidiFileGenerator(s, new at.Settings(), new at.midi.AlphaSynthMidiFileHandler(mf, true)).generate(); return mf.events.filter((e) => e.type === at.midi.MidiEventType.NoteOn).length; }; return all ? withAllVoices(f) : f(); };

test("copiar un compás conserva su ligadura de expresión, también al guardar", () => {
  const s = go(song(), { k: "setVoice", t: 0, b: 0, v: 0, beats: [c({ dur: 4, slur: 2 }), c({ dur: 4, notes: n(4, 7) }), c({ dur: 4, notes: n(4, 9) }), c({ dur: 4 })] });
  assert.deepEqual(clips(s, 0).map((x) => x.slur ?? 0), [2, 0, 0, 0]);
  go(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: clips(s, 0) }); assert.deepEqual(clips(fromJson(toJson(s)), 1).map((x) => x.slur ?? 0), [2, 0, 0, 0]);
  go(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: clips(s, 0).slice(0, 2) }); assert.deepEqual(clips(s, 1).map((x) => x.slur ?? 0), [0, 0], "si no cabe, se suelta");
  go(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: [c({ dur: 1, slur: -3 }), c({ dur: 1, slur: 1e9 })] }); });
test("grupos raros: copiar un nueve en ocho o un cinco en tres no cambia su duración", () => {
  assert.deepEqual([3, 5, 6, 7, 9, 11, 13].map(tupDen), [2, 4, 4, 4, 8, 8, 8]);
  const s = go(song(), { k: "setVoice", t: 0, b: 0, v: 0, beats: Array.from({ length: 5 }, () => c({ dur: 4, tup: 5, tupd: 3 })) }); assert.equal(clips(s, 0)[0].tupd, 3); assert.ok(Math.abs(clips(s, 0).reduce((a, x) => a + clipTicks(x), 0) - 2880) < 1);
  go(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: Array.from({ length: 9 }, () => c({ dur: 8, tup: 9 })) }); assert.equal(clips(s, 1)[0].tupd, undefined); assert.ok(Math.abs(clips(s, 1).reduce((a, x) => a + clipTicks(x), 0) - 3840) < 1); });
test("las herramientas de arreglo reescriben quintillos y el compás siempre cuadra", () => {
  const q = [5, 7, 9, 7, 5].map((f) => c({ dur: 16, tup: 5, notes: n(4, f) })), s = go(song(), { k: "setVoice", t: 0, b: 0, v: 0, beats: [...q, c({ dur: 4 }), c({ dur: 8 }), c({ dur: 8, notes: n(4, 7) }), c({ dur: 4 })] });
  assert.equal(oddTuplet(s, 0, 0, 0), false); const L = lens(s, 0, 0), same = write(s, 0, 0, L, read(s, 0, 0, 0)) as { beats: ClipBeat[] }[]; assert.deepEqual(same[0].beats.map((x) => [x.dur, x.tup]), [...Array(5).fill([16, 5]), [4, 0], [8, 0], [8, 0], [4, 0]]);
  const vs = variants(line(read(s, 0, 0, 0)), { root: 0, minor: false } as never, 3840); assert.ok(vs.length > 5);
  for (const v of vs) { const o = write(s, 0, 0, Array(Math.round(v.len / 3840)).fill(3840), toEv(v.notes)) as { beats: ClipBeat[] }[]; for (const b of o) assert.ok(Math.abs(b.beats.reduce((a, x) => a + clipTicks(x), 0) - 3840) < 2, `${v.id}: ${b.beats.reduce((a, x) => a + clipTicks(x), 0)}`); }
  go(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: Array.from({ length: 5 }, () => c({ dur: 4, tup: 5 })) }); assert.equal(oddTuplet(s, 0, 1, 1), true, "el que cruza de un tiempo a otro sigue avisando"); });
test("el clic marca el primer tiempo y dónde empieza cada grupo", () => {
  const s = go(song(), { k: "barProp", b: 0, prop: "ts", val: "7/8" } as Op, { k: "barProp", b: 0, prop: "group", val: "3+2+2" } as Op), m = (x: at.model.Score) => songMidi(x, new at.Settings()).beats.slice(0, x.masterBars[0].timeSignatureNumerator).map((b) => (b.down ? "X" : b.acc ? "x" : ".")).join("");
  assert.equal(m(s), "X..x.x."); assert.equal(m(song()), "X..."); assert.equal(m(go(song(), { k: "barProp", b: 0, prop: "ts", val: "6/8" } as Op)), "X..x.."); });
test("una voz callada no suena, sigue en la partitura y en el .mid, y se puede volver a encender", () => {
  const s = go(song(), { k: "voices", t: 0, n: 2 } as Op, { k: "setVoice", t: 0, b: 0, v: 0, beats: [1, 2, 3, 4].map(() => c({ dur: 4 })) }, { k: "setVoice", t: 0, b: 0, v: 1, beats: [c({ dur: 2, notes: n(1, 3) }), c({ dur: 2, notes: n(1, 5) })] });
  assert.equal(notes(s), 6); go(s, { k: "trackMeta", t: 0, meta: { mudas: [1] } }); assert.equal(notes(s), 4); assert.equal(notes(s, true), 6); assert.equal(clips(s, 0, 1).length, 2); assert.equal(notes(fromJson(toJson(s))), 4);
  go(s, { k: "trackMeta", t: 0, meta: { mudas: [] } }); assert.equal(notes(s), 6); assert.equal(metaMap(s)[0], undefined); setMeta(s, 0, { mudas: ["<b>", 99, 1.5, 1, 1] as never }); assert.deepEqual(mutedVoices(s, 0), [1]); });
test("PDF: un trazo se vuelve tramos, y las frases salen con sus números", async () => {
  assert.deepEqual(pathSubs("M1 2l3 4-1 0z"), [{ x: 1, y: 2, segs: [[3, 4], [-1, 0]], closed: true }]); assert.deepEqual(pathSubs("M0 0q3 0 3 3")[0].segs[0].map((x) => Math.round(x * 10) / 10), [2, 0, 3, 1, 3, 3]);
  const { chartPdf } = await import("../src/modules/escenario/pdf"), { parseChart } = await import("../src/modules/escenario/chart"), text = "Título: Prueba\n[Verso] C | G | Am | F | C | G | Am | F |", d = { id: "x", text, notes: "", shapes: {}, title: "t", t: 1 };
  const sn = (view: "tab" | "staff" | "rhythm") => ({ id: view, label: `Frase ${view}`, view, ...(view === "tab" ? { tun: [64, 59, 55, 50, 45, 40] } : {}), bars: [{ id: 1, beats: [c({ dur: 8, notes: n(4, 12) }), c({ dur: 8 }), c({ dur: 4, notes: [{ pitch: 61, fx: [] }] }), c({ dur: 4, notes: [] }), c({ dur: 4 })] }] }), phr = Array.from({ length: 8 }, (_, i) => (i === 1 ? [{ sn: sn("tab"), i: 0 }, { sn: sn("staff"), i: 0 }] : i === 5 ? [{ sn: sn("rhythm"), i: 0 }] : []));
  const len = async (p?: typeof phr) => (await (await chartPdf(parseChart(text), d as never, "{}", "", "", p as never)).arrayBuffer()).byteLength; assert.ok(await len(phr) > await len() + 1500); if (process.env.PDF_OUT) { const { writeFileSync } = await import("node:fs"); writeFileSync(process.env.PDF_OUT, Buffer.from(await (await chartPdf(parseChart(text), d as never, "{}", "", "", phr as never)).arrayBuffer())); } });
test("el archivo sin valores de fábrica se abre idéntico, y pesa menos", async () => {
  const { readFileSync } = await import("node:fs"), full = (s: at.model.Score) => at.model.JsonConverter.scoreToJson(s), set = new at.Settings(), scores: [string, at.model.Score][] = ["relaf-ed-6", "a-line-bass", "xd"].map((f) => { const s = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(readFileSync(`public/samples/${f}.gp`)), set); finishScore(s); return [f, s]; });
  // Una canción con de todo: cada efecto de nota y de tiempo, gracia, trémolo, armónicos, letra, whammy, silencios y campos al azar.
  let seed = 7; const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n, wild = createSong("blank_gtr", 24);
  for (let b = 0; b < 24; b++) go(wild, { k: "setVoice", t: 0, b, v: 0, beats: Array.from({ length: 8 }, () => c({ dur: 8, tup: rnd(5) ? 0 : 3, dots: rnd(3) ? 0 : 1, dyn: rnd(8), slur: rnd(3), text: rnd(4) ? null : "ay", notes: rnd(6) ? n(1 + rnd(6), rnd(20)) : [] })) });
  for (const bt of wild.tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats)) for (const o of [bt, ...bt.notes] as unknown as Record<string, unknown>[]) for (let k = 0; k < 5; k++) {
    const keys = Object.keys(o).filter((x) => (typeof o[x] === "boolean" || typeof o[x] === "number") && !/^(id|index|_|string|fret|duration|dots|tuplet|percussion|octave|tone|display|playback|isTie|isSlur|isHammer|isEffectSlur|graceType|graceIndex|chordId|overridden|slideOut|isContinued|bend|whammy|hasBend|min|max|isEmpty|isLegato)/.test(x)), f = keys[rnd(keys.length)]; if (f) o[f] = typeof o[f] === "boolean" ? !o[f] : rnd(3); }
  finishScore(wild); scores.push(["de todo", wild]);
  for (const [name, s] of scores) { const a = full(s), z = toJson(s), A = full(fromJson(a)), Z = full(fromJson(z)); if (A !== Z) { let i = 0; while (A[i] === Z[i]) i++; assert.fail(`${name}: ${A.slice(i - 90, i + 60)} ≠ ${Z.slice(i - 90, i + 60)}`); } assert.ok(z.length < a.length * 0.6, `${name}: ${z.length} de ${a.length}`); if (process.env.VER) console.log(name, a.length, z.length); assert.equal(toJson(fromJson(z)), toJson(fromJson(a))); }
});
