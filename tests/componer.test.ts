import { test } from "node:test";
import assert from "node:assert/strict";
import { pitchTrack, segmentNotes, transcribeHum, keyOfHum, quantize, toBars, splitTicks, tempoFromOnsets } from "../src/compose/hum";

const sr = 16000;
function tones(seq: [number, number][], gap = 0.04) {
  const total = seq.reduce((s, [, d]) => s + d, 0) + 0.3;
  const x = new Float32Array(Math.ceil(total * sr));
  let t = 0.1;
  for (const [m, d] of seq) {
    const f = 440 * 2 ** ((m - 69) / 12), n0 = Math.floor(t * sr), n = Math.floor((d - gap) * sr);
    for (let i = 0; i < n; i++) { const env = Math.min(1, i / 160, (n - i) / 400); x[n0 + i] = 0.4 * env * (Math.sin(2 * Math.PI * f * i / sr) + 0.3 * Math.sin(4 * Math.PI * f * i / sr)); }
    t += d;
  }
  return x;
}

test("tararear: notas, alturas y ritmo a 120", () => {
  const x = tones([[60, 0.5], [62, 0.5], [64, 0.5], [67, 1], [65, 0.25], [64, 0.25], [62, 0.5], [60, 1]]);
  const raw = segmentNotes(pitchTrack(x, sr));
  assert.deepEqual(raw.map((n) => n.midi), [60, 62, 64, 67, 65, 64, 62, 60]);
  const r = transcribeHum(x, sr, { bpm: 120, offset: 0.1 });
  assert.deepEqual(r.notes.map((n) => [n.start, n.len, n.midi]), [[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 2, 67], [5, 0.5, 65], [5.5, 0.5, 64], [6, 1, 62], [7, 2, 60]]);
  assert.equal(r.key.pc, 0); assert.equal(r.key.minor, false);
});

test("tararear: notas repetidas se separan por el ataque", () => {
  const x = tones([[64, 0.5], [64, 0.5], [64, 0.5]], 0.06);
  assert.equal(segmentNotes(pitchTrack(x, sr)).length, 3);
});

test("tempo por ataques y tonalidad menor", () => {
  const ons = [0, 0.5, 1, 1.25, 1.5, 2, 2.5, 3];
  assert.equal(tempoFromOnsets(ons).bpm, 120);
  assert.deepEqual(keyOfHum([57, 60, 64, 62, 60, 59, 57, 64, 57].map((m) => ({ midi: m, d: 1 }))).minor, true);
});

test("compases: figuras, silencios y ligaduras en la barra", () => {
  assert.deepEqual(splitTicks(960 * 3), [{ dur: 2, dots: 1 }]);
  assert.deepEqual(splitTicks(960 * 1.25), [{ dur: 4, dots: 0 }, { dur: 16, dots: 0 }]);
  const bars = toBars([{ start: 1, len: 1, midi: 60 }, { start: 3, len: 2, midi: 62 }], [4]);
  assert.equal(bars.length, 2);
  assert.deepEqual(bars[0].map((b) => [b.dur, b.dots, b.notes.map((n) => n.pitch)]), [[4, 0, []], [4, 0, [60]], [4, 0, []], [4, 0, [62]]]);
  assert.deepEqual(bars[1][0].notes[0].fx, ["tie"]);
  assert.deepEqual(bars[1].map((b) => [b.dur, b.dots]), [[4, 0], [2, 1]]);
  // Empezar a mitad de compás.
  const b2 = toBars([{ start: 0, len: 1, midi: 67 }], [4], 2);
  assert.deepEqual(b2[0].map((b) => [b.dur, b.notes.length]), [[2, 0], [4, 1], [4, 0]]);
  assert.deepEqual(quantize([{ t: 0.02, d: 0.46, midi: 60, amp: 1 }, { t: 0.49, d: 0.5, midi: 62, amp: 1 }], 120, 0).map((n) => [n.start, n.len]), [[0, 1], [1, 1]]);
});

test("armonizar: un acorde por compás y hoja del Escenario", async () => {
  const { harmonize, chartText, diatonic } = await import("../src/compose/harmonize");
  const { parseChart, chordsIn } = await import("../src/modules/escenario/chart");
  const C = { pc: 0, minor: false };
  assert.deepEqual(diatonic(C).map((c) => c.name), ["C", "F", "G", "Am", "Dm", "Em", "Bdim"]);
  assert.deepEqual(diatonic({ pc: 7, minor: false }).slice(0, 3).map((c) => c.name), ["G", "C", "D"]);
  assert.equal(diatonic({ pc: 9, minor: true })[2].name, "E");
  // Do-Mi-Sol | Fa-La-Do | Sol-Si-Re | Do
  const n = (s: number, m: number, len = 1) => ({ start: s, len, midi: m });
  const mel = [n(0, 60), n(1, 64), n(2, 67), n(3, 64), n(4, 65), n(5, 69), n(6, 72), n(7, 69), n(8, 67), n(9, 71), n(10, 74), n(11, 71), n(12, 72, 4)];
  const h = harmonize(mel, C, [4]);
  assert.deepEqual(h.map((c) => c.name), ["C", "F", "G", "C"]);
  const txt = chartText({ title: "Idea 1", key: C, bpm: 96, ts: "4/4", chords: h });
  const c = parseChart(txt);
  assert.equal(c.meta.title, "Idea 1"); assert.equal(c.meta.tempo, 96);
  assert.deepEqual(chordsIn(c), ["C", "F", "G"]);
});

test("cuaderno: tonalidad, tablero y escribir en la pista", async () => {
  const { keySharps, compatible, board, writeOps, writeShift } = await import("../src/compose/ideas");
  assert.equal(keySharps({ pc: 7, minor: false }), 1);
  assert.equal(keySharps({ pc: 4, minor: true }), 1);
  assert.equal(keySharps({ pc: 5, minor: false }), -1);
  assert.ok(compatible({ pc: 9, minor: true }, { pc: 0, minor: false }));
  assert.ok(!compatible({ pc: 1, minor: false }, { pc: 0, minor: false }));
  const mk = (id: string, pc: number, minor: boolean) => ({ id, key: { pc, minor } }) as never;
  const b = board([mk("a", 0, false), mk("b", 9, true), mk("c", 2, false)]);
  assert.equal(b[0].ideas.length, 2);
  assert.equal(writeShift([{ start: 0, len: 1, midi: 50 }]), 12);
  const ops = writeOps([{ start: 0, len: 6, midi: 60 }], { t: 0, v: 0, b: 3, barQ: [4], haveBars: 4 });
  assert.deepEqual(ops.map((o) => o.k), ["barIns", "setVoice", "setVoice"]);
  assert.equal((ops[0] as { at: number }).at, 4);
});

test("cuantizar: tiempos corridos a corcheas y ligadura en la barra", async () => {
  const { rebuild } = await import("../src/compose/hum");
  const n = (p: number) => ({ pitch: p, fx: [] as never[] });
  const bars = rebuild([{ s: 30, e: 470, notes: [n(60)] }, { s: 500, e: 1900, notes: [n(62), n(66)] }, { s: 3350, e: 4300, notes: [n(64)] }], [3840, 3840], 480);
  assert.deepEqual(bars[0].map((b) => [b.dur, b.dots, b.notes.length]), [[8, 0, 1], [4, 1, 2], [4, 1, 0], [8, 0, 1]]);
  assert.deepEqual(bars[1].map((b) => [b.dur, b.dots, b.notes.length]), [[8, 0, 1], [2, 1, 0], [8, 0, 0]]);
  assert.deepEqual(bars[1][0].notes[0].fx, ["tie"]);
  const tri = rebuild([{ s: 0, e: 320, notes: [n(60)] }, { s: 330, e: 640, notes: [n(62)] }, { s: 650, e: 960, notes: [n(64)] }], [960], 320);
  assert.deepEqual(tri[0].map((b) => [b.dur, b.tup]), [[8, 3], [8, 3], [8, 3]]);
});

test("plantillas de forma: compases, secciones y duración", async () => {
  const { FORMS, formBars, formSections, formSummary } = await import("../src/compose/forms");
  const pop = FORMS.find((f) => f.id === "pop")!;
  assert.equal(formBars(pop), 64);
  assert.deepEqual(formSections(pop).slice(0, 3), [[0, "A|Intro"], [4, "B|Verso"], [12, "C|Pre-coro"]]);
  assert.equal(formSummary(pop, 120), "64 compases · 2:08 a 120");
});

test("MusicXML: se vuelve a leer con las mismas notas, compás, repetición y acordes", async () => {
  const at = await import("@coderline/alphatab");
  const { createSong, applyOp, finishScore, settings } = await import("../src/score/model");
  const { toMusicXml } = await import("../src/export/musicxml");
  const s = createSong("idea", 2, "Prueba XML");
  const beats = [
    { dur: 4, dots: 0, tup: 0, notes: [{ pitch: 60, fx: [] }] }, { dur: 4, dots: 1, tup: 0, notes: [{ pitch: 64, fx: [] }] },
    { dur: 8, dots: 0, tup: 0, notes: [{ pitch: 67, fx: [] }] }, { dur: 2, dots: 0, tup: 0, notes: [] },
  ];
  applyOp(s, { k: "setVoice", t: 0, b: 0, v: 0, beats } as never);
  applyOp(s, { k: "setVoice", t: 0, b: 1, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 62, fx: [] }, { pitch: 66, fx: [] }] }] } as never);
  applyOp(s, { k: "barProp", b: 0, prop: "repeatOpen", val: true } as never);
  applyOp(s, { k: "barProp", b: 1, prop: "repeatClose", val: 2 } as never);
  applyOp(s, { k: "barProp", b: 0, prop: "section", val: "A|Coro" } as never);
  finishScore(s);
  const xml = toMusicXml(s);
  assert.match(xml, /<rehearsal>Coro<\/rehearsal>/);
  assert.match(xml, /<repeat direction="backward" times="2"\/>/);
  const back = at.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml), settings);
  const notes = back.tracks[0].staves[0].bars.flatMap((b) => b.voices[0].beats.flatMap((x) => x.notes.map((n) => n.realValue)));
  assert.deepEqual(notes.slice(0, 3), [60, 64, 67]); assert.deepEqual(notes.slice(3).sort(), [62, 66]);
  assert.equal(back.masterBars[0].isRepeatStart, true);
  assert.equal(back.masterBars[1].repeatCount, 2);
  assert.equal(back.tracks[0].staves[0].bars[0].voices[0].beats[1].dots, 1);
});
