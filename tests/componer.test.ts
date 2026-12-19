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

test("banda virtual: patrón por estilo, coro más lleno, platillo y redoble", async () => {
  const { STYLES, barHits, toPart, roleOf, barsFromOrder } = await import("../src/band/band");
  const rock = STYLES.find((s) => s.id === "rock")!;
  const v = barHits(rock, { meter: "4/4", chords: [{ at: 0, name: "G" }, { at: 2, name: "C" }], role: "verse", first: false, last: false });
  assert.equal(v.filter((h) => h.inst === "kick").length, 3);
  assert.equal(v.filter((h) => h.inst === "snare").length, 2);
  const bass = v.filter((h) => h.inst === "bass");
  assert.equal(bass.length, 8);
  assert.equal(bass[0].midi![0] % 12, 7); // Sol
  assert.equal(bass[4].midi![0] % 12, 0); // Do desde el tiempo 3
  const ch = barHits(rock, { meter: "4/4", chords: [{ at: 0, name: "G" }], role: "chorus", first: true, last: true, next: "D" });
  assert.ok(ch.some((h) => h.inst === "crash" && h.t === 0));
  assert.ok(ch.some((h) => h.inst === "tom3"));
  assert.ok(ch.some((h) => h.inst === "ride"));
  assert.ok(!ch.some((h) => h.inst === "kick" && h.t >= 3));
  // Partes para la partitura
  const drums = toPart(v, "drums");
  assert.equal(drums[0].s, 0); assert.ok(drums[0].notes.some((n) => n.drum === 36));
  assert.equal(toPart(v, "comp")[1].s, 1920);
  assert.equal(roleOf("Coro"), "chorus"); assert.equal(roleOf("Verso 2"), "verse"); assert.equal(roleOf("Intro"), "intro");
  const bars = barsFromOrder([{ si: 0, meter: "4/4", chords: [{ at: 0, name: "G" }] }, { si: 0, meter: "4/4", chords: [] }, { si: 1, meter: "4/4", chords: [{ at: 0, name: "C" }] }], (i) => (i ? "Coro" : "Verso"));
  assert.deepEqual(bars.map((b) => [b.role, b.first, b.last, b.chords[0]?.name]), [["verse", true, false, "G"], ["verse", false, true, "G"], ["chorus", true, false, "C"]]);
  const vals = STYLES.find((s) => s.id === "vals")!;
  assert.equal(barHits(vals, { meter: "3/4", chords: [{ at: 0, name: "D" }], role: "verse", first: false, last: false }).filter((h) => h.inst === "comp").length, 2);
});

test("de hoja a canción: forma, tempo, compases y partes de la banda", async () => {
  const { parseChart, playOrder } = await import("../src/modules/escenario/chart");
  const { STYLES, barsFromOrder } = await import("../src/band/band");
  const { buildBandSong } = await import("../src/band/song");
  const c = parseChart("Título: Prueba\nTempo: 96\nCompás: 4/4\n[Verso] | G | C | D | G |\n[Coro] | C | G | D D7 | G |");
  const seq = playOrder(c);
  const style = STYLES.find((s) => s.id === "cumbia")!;
  const sc = buildBandSong({ title: "Prueba", tempo: 96, style, seq, bars: barsFromOrder(seq, (i) => c.sections[i].name), sectionName: (i) => c.sections[i].name });
  assert.equal(sc.masterBars.length, 8);
  assert.equal(sc.tracks.length, 3);
  assert.equal(sc.masterBars[4].section?.text, "Coro");
  assert.equal(Math.round(sc.masterBars[0].tempoAutomations[0]?.value ?? sc.tempo), 96);
  const notes = (t: number) => sc.tracks[t].staves[0].bars.reduce((s, b) => s + b.voices[0].beats.reduce((k, x) => k + x.notes.length, 0), 0);
  assert.ok(notes(0) > 0 && notes(1) > 0 && notes(2) > 0);
  assert.ok(sc.tracks[0].staves[0].chords?.has("G"));
});

test("taller armónico: progresiones, siguiente acorde y rearmonizar", async () => {
  const { PROGRESSIONS, progressionIn, romanToChord, nextChord, reharmonize } = await import("../src/compose/taller");
  const G = { pc: 7, minor: false }, Am = { pc: 9, minor: true };
  assert.deepEqual(progressionIn(PROGRESSIONS.find((p) => p.id === "pop")!, G).map((c) => c.name), ["G", "D", "Em", "C"]);
  assert.deepEqual(progressionIn(PROGRESSIONS.find((p) => p.id === "andaluza")!, Am).map((c) => c.name), ["Am", "G", "F", "E"]);
  assert.deepEqual(progressionIn(PROGRESSIONS.find((p) => p.id === "jazz")!, { pc: 0, minor: false }).map((c) => c.name), ["Dm7", "G7", "Cmaj7", "Cmaj7"]);
  assert.equal(romanToChord("bVII", G)?.name, "F");
  assert.equal(romanToChord("bVII", G)?.fn, "P");
  assert.equal(romanToChord("V7/V", { pc: 0, minor: false })?.name, "D7");
  const nx = nextChord("G", { pc: 0, minor: false });
  assert.equal(nx.length, 3);
  assert.equal(nx[0].name, "C"); assert.equal(nx[0].level, "común");
  assert.equal(nx[2].level, "sorpresa");
  const n = (s: number, m: number, len = 1) => ({ start: s, len, midi: m });
  const mel = [n(0, 60), n(1, 64), n(2, 67), n(3, 64), n(4, 65), n(5, 69), n(6, 72), n(7, 69), n(8, 67), n(9, 71), n(10, 74), n(11, 71), n(12, 72, 4)];
  const r = reharmonize(mel, { pc: 0, minor: false }, [4]);
  assert.deepEqual(r.map((x) => x.name), ["Sencilla", "De la tonalidad", "Con color"]);
  assert.deepEqual(r[0].chords.map((c) => c.name), ["C", "F", "G", "C"]);
  assert.ok(r[2].chords.every((c) => /7/.test(c.name)));
});

test("letrista: sílabas, acento, métrica con sinalefa y rimas", async () => {
  const { syllabify, stressIndex, meter, rhymeKey, scheme, Rhymes, fitToNotes } = await import("../src/compose/letra");
  const S = (w: string) => syllabify(w).join("-");
  assert.equal(S("canción"), "can-ción");
  assert.equal(S("poesía"), "po-e-sí-a");
  assert.equal(S("construir"), "cons-truir");
  assert.equal(S("abstracto"), "abs-trac-to");
  assert.equal(S("perro"), "pe-rro");
  assert.equal(S("hablar"), "ha-blar");
  assert.equal(S("ahora"), "a-ho-ra");
  assert.equal(S("río"), "rí-o");
  assert.equal(S("guitarra"), "gui-ta-rra");
  assert.equal(S("cielo"), "cie-lo");
  assert.equal(stressIndex("corazón"), 2); assert.equal(stressIndex("casa"), 0); assert.equal(stressIndex("papel"), 1); assert.equal(stressIndex("árbol"), 0);
  assert.equal(meter("Caminante, no hay camino").count, 8);
  assert.equal(meter("En un lugar de la Mancha").count, 8);
  assert.equal(meter("Verde que te quiero verde").count, 8);
  assert.equal(meter("y la luna en el mar").count, 7); // y_la… «luna_en» sinalefa, final agudo +1
  assert.equal(meter("canción").end, "aguda");
  assert.equal(rhymeKey("corazón").cons, rhymeKey("canción").cons);
  assert.equal(rhymeKey("casa").ason, "aa"); assert.equal(rhymeKey("llama").ason, "aa"); assert.equal(rhymeKey("patria").ason, "aa");
  assert.notEqual(rhymeKey("casa").cons, rhymeKey("llama").cons);
  assert.deepEqual(scheme(["Tengo un corazón", "que busca la luna", "y canta una canción", "en la cuna", ""]), ["A", "B", "A", "B", "·"]);
  assert.deepEqual(scheme(["mi casa", "tu llama", "el mar"]), ["a", "a", "–"]);
  const r = new Rhymes(["amor", "dolor", "flor", "color", "calor", "corazón", "canción", "razón", "casa", "llama", "amar"]);
  assert.deepEqual(r.find("temor", "cons").sort(), ["amor", "calor", "color", "dolor", "flor"]);
  assert.ok(r.find("pasa", "ason").includes("llama"));
  const fit = fitToNotes("Verde que te quiero verde", [true, false, true, false, true, false, true, false]);
  assert.equal(fit.diff, 0);
});

test("letrista: sílabas para cantar con sinalefa", async () => {
  const { singSyllables, lyricsText } = await import("../src/compose/letra");
  assert.deepEqual(singSyllables("Caminante no hay camino").map((s) => s.text), ["Ca", "mi", "nan", "te", "no‿hay", "ca", "mi", "no"]);
  assert.equal(lyricsText(["[Verso]", "mi casa es tu casa"]), "mi ca- sa‿es tu ca- sa");
});

test("segunda voz: terceras y sextas por la escala, contracanto en los huecos", async () => {
  const { diatonicShift, secondVoice } = await import("../src/compose/voices");
  const C = { pc: 0, minor: false };
  assert.equal(diatonicShift(60, 2, C), 64); // Do → Mi
  assert.equal(diatonicShift(62, 2, C), 65); // Re → Fa (tercera menor)
  assert.equal(diatonicShift(71, 2, C), 74); // Si → Re
  assert.equal(diatonicShift(64, -2, C), 60);
  assert.equal(diatonicShift(72, -5, C), 64); // sexta abajo: Do → Mi
  assert.equal(diatonicShift(61, 2, C), 65); // Do# (fuera) se mueve desde Do
  const mel = [{ s: 0, e: 960, midi: 60 }, { s: 960, e: 1920, midi: 62 }, { s: 1920, e: 3840, midi: 64 }];
  assert.deepEqual(secondVoice(mel, C, "3up").map((n) => n.midi), [64, 65, 67]);
  const cc = secondVoice([{ s: 0, e: 960, midi: 72 }, { s: 960, e: 3840, midi: 76 }], C, "counter");
  assert.ok(cc.length >= 2 && cc.every((n) => n.s >= 1920 && n.midi < 76));
});

test("fusionar versiones: traer solo los compases elegidos", async () => {
  const { createSong, applyOp, finishScore, toJson, fromJson } = await import("../src/score/model");
  const { changedBars, takeBars } = await import("../src/score/merge");
  const s = createSong("idea", 3, "F");
  const v = (p: number) => [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: p, fx: [] }] }];
  for (let b = 0; b < 3; b++) applyOp(s, { k: "setVoice", t: 0, b, v: 0, beats: v(60 + b) } as never);
  finishScore(s);
  const old = toJson(s);
  applyOp(s, { k: "setVoice", t: 0, b: 0, v: 0, beats: v(70) } as never); applyOp(s, { k: "setVoice", t: 0, b: 2, v: 0, beats: v(72) } as never);
  finishScore(s);
  assert.deepEqual(changedBars(old, toJson(s)).bars, [0, 2]);
  for (const op of takeBars(old, [2])) applyOp(s, op);
  finishScore(s);
  const f = fromJson(toJson(s)), p = (b: number) => f.tracks[0].staves[0].bars[b].voices[0].beats[0].notes[0].realValue;
  assert.deepEqual([p(0), p(1), p(2)], [70, 61, 62]);
});
