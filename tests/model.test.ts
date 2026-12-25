import * as at from "@coderline/alphatab";
import { createSong, applyOp, finishScore, toJson, fromJson, rowToString, kindOf, settings, beatTicks, barCapacity, voiceUsed, metaMap, drumKit, fxMap, trackJson } from "../src/score/model";
import { STYLES } from "../src/score/instruments";
import assert from "node:assert/strict";
import { test } from "node:test";

test("todas las plantillas se crean y exportan a GP7", () => {
  for (const st of STYLES) {
    const s = createSong(st.id, 4, st.name);
    assert.equal(s.tracks.length, st.tracks.length, st.id);
    const gp = new at.exporter.Gp7Exporter().export(s, settings);
    const back = at.importer.ScoreLoader.loadScoreFromBytes(gp, settings);
    assert.equal(back.tracks.length, st.tracks.length);
  }
});

test("edición de tablatura, efectos, dinámica, compases y JSON", () => {
  let s = createSong("hard_rock", 4, "Prueba");
  const tr = s.tracks[0];
  assert.equal(kindOf(tr), "tab");
  const str = rowToString(tr, 5); // fila 5 = cuerda grave
  applyOp(s, { k: "dur", t: 0, b: 0, v: 0, i: 0, dur: 8 });
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 0, str, fret: 3 });
  applyOp(s, { k: "insBeat", t: 0, b: 0, v: 0, after: 0, dur: 8 });
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 1, str, fret: 5 });
  applyOp(s, { k: "noteFx", t: 0, b: 0, v: 0, i: 0, str, fx: "hammer", on: true });
  applyOp(s, { k: "noteFx", t: 0, b: 0, v: 0, i: 1, str, fx: "bend", on: true });
  applyOp(s, { k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "dynamics", val: 6 });
  applyOp(s, { k: "beatFx", t: 0, b: 0, v: 0, i: 1, fx: "crescendo", val: 1 });
  applyOp(s, { k: "barIns", at: 1 });
  applyOp(s, { k: "barProp", b: 1, prop: "ts", val: "3/4" });
  applyOp(s, { k: "barProp", b: 1, prop: "section", val: "A|Intro" });
  applyOp(s, { k: "barProp", b: 2, prop: "tempo", val: 140 });
  applyOp(s, { k: "trackAdd", preset: "piano" });
  applyOp(s, { k: "pitch", t: 4, b: 0, v: 0, i: 0, pitch: 60, on: true });
  applyOp(s, { k: "pitch", t: 4, b: 0, v: 0, i: 0, pitch: 64, on: true });
  applyOp(s, { k: "perc", t: 3, b: 0, v: 0, i: 0, art: 0, on: true });
  applyOp(s, { k: "chordDef", t: 0, id: "Em", name: "Em", frets: [0, 0, 0, 2, 2, 0] });
  applyOp(s, { k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "chord", val: "Em" });
  applyOp(s, { k: "lyrics", t: 0, text: "ho- la mun- do" });
  finishScore(s);
  const b0 = s.tracks[0].staves[0].bars[0].voices[0].beats;
  assert.equal(b0[0].notes[0].realValue, 43); // E2 + 3 = G2
  assert.equal(b0[1].notes[0].fret, 5);
  assert.ok(b0[0].notes[0].isHammerPullOrigin);
  assert.ok(b0[1].notes[0].hasBend);
  assert.equal(s.masterBars.length, 5, "mb");
  assert.equal(s.masterBars[1].timeSignatureNumerator, 3);
  assert.equal(s.tracks[4].staves[0].bars[0].voices[0].beats[0].notes.length, 2);
  assert.equal(s.tracks[4].staves[0].bars.length, 5, "pianobars");
  assert.equal(beatTicks(b0[0]), 480);
  assert.equal(barCapacity(s.masterBars[0]), 3840);
  assert.equal(voiceUsed(s.tracks[0].staves[0].bars[0].voices[0]), 960);
  const json = toJson(s);
  const s2 = fromJson(json);
  assert.equal(s2.tracks.length, 5);
  assert.equal(s2.tracks[0].staves[0].bars[0].voices[0].beats[1].notes[0].fret, 5);
  assert.equal(s2.masterBars[1].section?.text, "Intro");
  const gp = new at.exporter.Gp7Exporter().export(s2, settings);
  const back = at.importer.ScoreLoader.loadScoreFromBytes(gp, settings);
  assert.equal(back.masterBars.length, 5, "backmb");
  assert.equal(back.tracks[0].staves[0].bars[0].voices[0].beats[0].dynamics, at.model.DynamicValue.FF);
  const mf = new at.midi.MidiFile();
  new at.midi.MidiFileGenerator(s2, settings, new at.midi.AlphaSynthMidiFileHandler(mf, true)).generate();
  assert.ok(mf.toBinary().length > 100);
  applyOp(s, { k: "barDel", at: 1 });
  applyOp(s, { k: "delBeat", t: 0, b: 0, v: 0, i: 1 });
  applyOp(s, { k: "trackDel", t: 4 });
  finishScore(s);
  assert.equal(s.masterBars.length, 4);
  assert.equal(s.tracks.length, 4);
  console.log("json KB", (json.length / 1024).toFixed(1));
});

test("copiar, pegar entre instrumentos, cortar y transponer", async () => {
  const { copy, planPaste, planClear, planTranspose, isWholeBars } = await import("../src/score/clip");
  const s = createSong("blank_gtr", 4, "Clip");
  applyOp(s, { k: "trackAdd", preset: "piano" });
  finishScore(s);
  const low = rowToString(s.tracks[0], 5), g = rowToString(s.tracks[0], 2);
  // Compás 1 de guitarra: cuatro negras (E2+3 = G2, G3 traste 0, silencio, D3+2 = E3)
  const ops = [
    { k: "dur", t: 0, b: 0, v: 0, i: 0, dur: 4 },
    { k: "insBeat", t: 0, b: 0, v: 0, after: 0, dur: 4 },
    { k: "insBeat", t: 0, b: 0, v: 0, after: 1, dur: 4 },
    { k: "insBeat", t: 0, b: 0, v: 0, after: 2, dur: 4 },
    { k: "fret", t: 0, b: 0, v: 0, i: 0, str: low, fret: 3 },
    { k: "fret", t: 0, b: 0, v: 0, i: 1, str: g, fret: 0 },
    { k: "noteFx", t: 0, b: 0, v: 0, i: 1, str: g, fx: "vibrato", on: true },
    { k: "fret", t: 0, b: 0, v: 0, i: 3, str: rowToString(s.tracks[0], 1), fret: 5 },
  ] as const;
  for (const op of ops) applyOp(s, op as never);
  finishScore(s);
  const bar = (t: number, b: number) => s.tracks[t].staves[0].bars[b].voices[0].beats;
  const pitches = (t: number, b: number) => bar(t, b).map((x) => x.notes.map((n) => n.realValue).join("+") || "-").join(" ");
  assert.equal(pitches(0, 0), "43 55 - 64");

  // Compás completo → piano, mismo lugar: mismas alturas, mismo ritmo
  const whole = { t: 0, v: 0, a: { b: 0, i: 0 }, z: { b: 0, i: 3 } };
  assert.ok(isWholeBars(s, whole));
  const clip = copy(s, whole);
  for (const op of planPaste(s, 1, 0, { b: 2, i: 0 }, clip)) applyOp(s, op);
  finishScore(s);
  assert.equal(pitches(1, 2), "43 55 - 64");
  assert.ok(bar(1, 2)[1].notes[0].vibrato > 0, "el vibrato viaja con la nota");

  // Dos tiempos pegados en el último tiempo del compás 2 de guitarra: el segundo pasa al compás 3
  const part = copy(s, { t: 0, v: 0, a: { b: 0, i: 0 }, z: { b: 0, i: 1 } });
  applyOp(s, { k: "dur", t: 0, b: 1, v: 0, i: 0, dur: 2 });
  applyOp(s, { k: "dots", t: 0, b: 1, v: 0, i: 0, n: 1 });
  applyOp(s, { k: "insBeat", t: 0, b: 1, v: 0, after: 0, dur: 4 });
  finishScore(s);
  for (const op of planPaste(s, 0, 0, { b: 1, i: 1 }, part)) applyOp(s, op);
  finishScore(s);
  assert.equal(pitches(0, 1), "- 43");
  assert.equal(pitches(0, 2).split(" ")[0], "55");
  assert.equal(bar(0, 2).reduce((n, x) => n + beatTicks(x), 0), 3840, "el compás 3 queda completo");

  // Transponer +12 en tablatura: cada nota sube una octava sin pasar del traste 24
  for (const op of planTranspose(s, whole, 12).ops) applyOp(s, op);
  finishScore(s);
  assert.equal(pitches(0, 0), "55 67 - 76");
  assert.ok(bar(0, 0).every((x) => x.notes.every((n) => n.fret <= 24)));

  // Cortar: silencios sin perder el ritmo
  for (const op of planClear(s, whole)) applyOp(s, op);
  finishScore(s);
  assert.equal(pitches(0, 0), "- - - -");
  assert.equal(bar(0, 0).length, 4);
  // El resultado se guarda y se exporta
  const back = fromJson(toJson(s));
  assert.equal(back.tracks[1].staves[0].bars[2].voices[0].beats.length, 4);
  new at.exporter.Gp7Exporter().export(back, settings);
});

test("compases de todas las pistas, insertar, borrar y bends", async () => {
  const { copy, planPaste, planDeleteBars } = await import("../src/score/clip");
  const { bendShapeOf } = await import("../src/score/model");
  const s = createSong("hard_rock", 4, "Multi");
  finishScore(s);
  const nT = s.tracks.length;
  const str = rowToString(s.tracks[0], 2);
  applyOp(s, { k: "fret", t: 0, b: 1, v: 0, i: 0, str, fret: 7 });
  applyOp(s, { k: "bend", t: 0, b: 1, v: 0, i: 0, str, shape: "release" });
  finishScore(s);
  assert.equal(bendShapeOf(s.tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0]), "release");
  // Copiar el compás 2 de toda la canción e insertarlo antes del compás 1
  const clip = copy(s, { t: 0, v: 0, a: { b: 1, i: 0 }, z: { b: 1, i: 0 }, all: true });
  assert.equal(clip.tracks!.length, nT);
  for (const op of planPaste(s, 0, 0, { b: 0, i: 0 }, clip, true)) applyOp(s, op);
  finishScore(s);
  assert.equal(s.masterBars.length, 5);
  const n0 = s.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0];
  assert.equal(n0.fret, 7);
  assert.equal(bendShapeOf(n0), "release", "el bend viaja con la copia");
  for (const tr of s.tracks) assert.equal(tr.staves[0].bars.length, 5);
  // Borrar dos compases de la canción
  for (const op of planDeleteBars(s, { t: 0, v: 0, a: { b: 3, i: 0 }, z: { b: 4, i: 0 } })) applyOp(s, op);
  finishScore(s);
  assert.equal(s.masterBars.length, 3);
  // Efectos: siguen a su pista al moverla y borrarla
  const { fxMap } = await import("../src/score/model");
  applyOp(s, { k: "trackFx", t: 1, fx: { preset: "bass", drive: 1, low: 6, mid: 5, high: 4, comp: 6, chorus: 0, delay: 0, reverb: 0 } });
  applyOp(s, { k: "trackMove", t: 1, to: 0 });
  assert.equal(fxMap(s)[0]?.preset, "bass");
  applyOp(s, { k: "trackDel", t: 0 });
  assert.equal(Object.keys(fxMap(s)).length, 0);
  const back = fromJson(toJson(s));
  assert.equal(back.masterBars.length, 3);
});

test("tempo por compás, a mitad de compás y gradual", async () => {
  const { tempoAt, tempoChanges } = await import("../src/score/model");
  const s = createSong("blank_gtr", 6, "Tempo");
  applyOp(s, { k: "songProp", prop: "tempo", val: 100 });
  applyOp(s, { k: "tempo", b: 2, list: [{ r: 0, bpm: 140 }, { r: 0.5, bpm: 70 }] });
  applyOp(s, { k: "tempo", b: 3, list: [{ r: 0, bpm: 100 }] });
  finishScore(s);
  assert.equal(tempoAt(s, 1, 0.9), 100);
  assert.equal(tempoAt(s, 2, 0.25), 140);
  assert.equal(tempoAt(s, 2, 0.75), 70);
  assert.equal(tempoAt(s, 4, 0), 100);
  assert.equal(tempoChanges(s).length, 4);
  // El MIDI de alphaTab tarda más en el compás lento: 4 compases de 4/4
  const mf = new at.midi.MidiFile();
  const gen = new at.midi.MidiFileGenerator(s, settings, new at.midi.AlphaSynthMidiFileHandler(mf, true));
  gen.generate();
  const tempos = mf.tracks.flatMap((t) => t.events).filter((e) => e.type === at.midi.MidiEventType.TempoChange || (e as { microSecondsPerQuarterNote?: number }).microSecondsPerQuarterNote);
  assert.ok(tempos.length >= 4, `cambios de tempo en el MIDI: ${tempos.length}`);
  // Quitar los cambios del compás 2 deja el tempo de antes
  applyOp(s, { k: "tempo", b: 2, list: [] });
  assert.equal(tempoAt(s, 2, 0.75), 100);
  // El compás 1 conserva el tempo inicial aunque se pida vaciarlo
  applyOp(s, { k: "tempo", b: 0, list: [] });
  assert.equal(s.tempo, 100);
  assert.equal(fromJson(toJson(s)).masterBars[3].tempoAutomations[0].value, 100);
});

test("pedales y masterizado viajan con la canción", async () => {
  const { fxMap, masterOf } = await import("../src/score/model");
  const s = createSong("blank_gtr", 2, "Fx");
  applyOp(s, { k: "trackFx", t: 0, fx: { preset: "custom", drive: 5, low: 5, mid: 5, high: 5, comp: 0, chorus: 0, delay: 0, reverb: 0, pedals: [{ type: "octave", mix: 5, a: 0, b: 3 }] } });
  applyOp(s, { k: "master", fx: { preset: "rock", low: 6, mid: 5, high: 6, glue: 5, width: 6, loud: 6 } });
  const back = fromJson(toJson(s));
  assert.equal(fxMap(back)[0].pedals?.[0].type, "octave");
  assert.equal(masterOf(back)?.preset, "rock");
  applyOp(back, { k: "master", fx: null });
  assert.equal(masterOf(back), null);
  assert.equal(fxMap(back)[0].drive, 5, "quitar el master no borra los efectos");
});

test("kit de batería: se guarda aparte y sigue a su pista", () => {
  let s = createSong("hard_rock", 2, "Kits"); // guitarra, guitarra, bajo, batería power (kit 16)
  const d = s.tracks.findIndex((t) => t.isPercussion);
  assert.equal(drumKit(s, d), 16, "la plantilla trae su kit");
  s = applyOp(s, { k: "trackProp", t: d, prop: "program", val: 25 }); finishScore(s);
  assert.equal(s.tracks[d].playbackInfo.program, 0, "alphaTab fuerza 0 en la batería");
  assert.equal(drumKit(s, d), 25, "pero el kit queda guardado");
  s = applyOp(s, { k: "trackMove", t: d, to: 0 }); finishScore(s);
  assert.equal(drumKit(s, 0), 25, "el kit se mueve con la pista");
  s = applyOp(s, { k: "trackDel", t: 1 }); finishScore(s);
  assert.equal(drumKit(s, 0), 25);
  s = fromJson(toJson(s));
  assert.equal(drumKit(s, 0), 25, "sobrevive al guardar");
});

test("menú de pista: duplicar, pegar de otra canción y reafinar sin cambiar el sonido", () => {
  let s = createSong("hard_rock", 3, "Menú");
  const str = rowToString(s.tracks[0], 5); // cuerda grave
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 0, str, fret: 5 });
  s = applyOp(s, { k: "trackFx", t: 0, fx: { preset: "dist", drive: 6, low: 5, mid: 5, high: 5, comp: 0, chorus: 0, delay: 0, reverb: 0 } });
  s = applyOp(s, { k: "trackMeta", t: 0, meta: { color: "#e5484d", locked: true } });
  finishScore(s);
  const n0 = s.tracks.length, pitch0 = s.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].realValue;
  s = applyOp(s, { k: "trackDup", t: 0 }); finishScore(s);
  assert.equal(s.tracks.length, n0 + 1);
  assert.equal(s.tracks[1].name, `${s.tracks[0].name} (copia)`);
  assert.equal(s.tracks[1].staves[0].bars[0].voices[0].beats[0].notes[0].realValue, pitch0, "la copia trae las notas");
  assert.equal(fxMap(s)[1]?.drive, 6, "y los efectos");
  assert.equal(metaMap(s)[1]?.color, "#e5484d");
  assert.ok(!metaMap(s)[1]?.locked, "la copia no queda bloqueada");
  assert.ok(metaMap(s)[0]?.locked, "la original sigue bloqueada");
  s = applyOp(s, { k: "trackDup", t: 1, empty: true }); finishScore(s);
  assert.equal(s.tracks[2].staves[0].bars[0].voices[0].beats.flatMap((b) => b.notes).length, 0, "duplicar vacía no trae notas");
  // Reafinar a Drop D: la nota debe sonar igual.
  s = applyOp(s, { k: "retune", t: 1, tuning: [64, 59, 55, 50, 45, 38] }); finishScore(s);
  assert.equal(s.tracks[1].staves[0].bars[0].voices[0].beats[0].notes[0].realValue, pitch0, "reafinar conserva el sonido");
  // Pegar una pista de otra canción más larga: se ajusta a los compases de esta.
  const other = createSong("indie", 6, "Otra");
  const before = s.tracks.length;
  s = applyOp(s, { k: "trackPaste", json: trackJson(other, 0), name: "Pegada" }); finishScore(s);
  assert.equal(s.tracks.length, before + 1);
  assert.equal(s.tracks[before].staves[0].bars.length, s.masterBars.length, "la pista pegada tiene los compases de esta canción");
  const back = fromJson(toJson(s));
  assert.equal(back.tracks.length, s.tracks.length);
  const gp = new at.exporter.Gp7Exporter().export(s, settings);
  assert.ok(gp.length > 1000, "exporta a Guitar Pro");
});

test("rasgueo: reparte el acorde con el ritmo y llena el compás exacto", async () => {
  const { planStrum, STRUMS } = await import("../src/score/strum");
  const s = createSong("blank_gtr", 2, "Rasgueo");
  const tr = s.tracks[0];
  // Acorde de Mi mayor (fila 0 = cuerda aguda) en el primer tiempo del compás 1.
  const shape = [0, 0, 1, 2, 2, 0];
  shape.forEach((fret, row) => applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 0, str: rowToString(tr, row), fret }));
  finishScore(s);
  const pop = STRUMS.find((p) => p.id === "pop")!;
  const { ops, done, skipped } = planStrum(s, 0, 0, 1, pop);
  assert.equal(done, 2, "aplica al compás con acorde y sigue con él en el siguiente (sección completa)");
  assert.equal(skipped, 0);
  for (const op of ops) applyOp(s, op);
  finishScore(s);
  const beats = s.tracks[0].staves[0].bars[0].voices[0].beats;
  assert.equal(beats.length, 6, "D·DU·UDU = 6 golpes");
  assert.equal(voiceUsed(s.tracks[0].staves[0].bars[0].voices[0]), barCapacity(s.masterBars[0]), "llena el compás exacto");
  assert.equal(beats[0].notes.length, 6, "cada golpe trae el acorde completo");
  assert.equal(beats[0].brushType, at.model.BrushType.BrushDown);
  assert.equal(beats[2].brushType, at.model.BrushType.BrushUp);
  const corrido = STRUMS.find((p) => p.id === "corrido")!;
  for (const op of planStrum(s, 0, 0, 0, corrido).ops) applyOp(s, op);
  finishScore(s);
  assert.equal(s.tracks[0].staves[0].bars[0].voices[0].beats[0].notes.length, 1, "B = solo el bajo");
});

test("obra completa: secciones como bloques, doble/mitad de tiempo, métrica y técnica en bloque", async () => {
  const st = await import("../src/score/structure");
  const s = createSong("hard_rock", 6, "Obra");
  const tr = s.tracks[0];
  const low = rowToString(tr, 5);
  // Un compás con cuatro negras (trastes 1..4) en el compás 2.
  applyOp(s, { k: "fret", t: 0, b: 1, v: 0, i: 0, str: low, fret: 1 });
  applyOp(s, { k: "dur", t: 0, b: 1, v: 0, i: 0, dur: 4 });
  for (let i = 1; i < 4; i++) { applyOp(s, { k: "insBeat", t: 0, b: 1, v: 0, after: i - 1, dur: 4 }); applyOp(s, { k: "fret", t: 0, b: 1, v: 0, i, str: low, fret: i + 1 }); }
  applyOp(s, { k: "barProp", b: 1, prop: "section", val: "A|Verso" });
  applyOp(s, { k: "barProp", b: 3, prop: "section", val: "B|Coro" });
  finishScore(s);
  let secs = st.sections(s);
  assert.deepEqual(secs.map((x) => [x.name, x.b, x.e]), [["Inicio", 0, 0], ["Verso", 1, 2], ["Coro", 3, 5]]);
  const run = (ops: import("../src/score/model").Op[]) => { for (const op of ops) applyOp(s, op); finishScore(s); };
  const frets = (b: number) => s.tracks[0].staves[0].bars[b].voices[0].beats.map((x) => x.notes.find((n) => n.string === low)?.fret ?? "-").join("");
  // Duplicar el verso: 2 compases más, con su marca y notas, en todas las pistas.
  run(st.planDupSection(s, 1, 2));
  assert.equal(s.masterBars.length, 8);
  assert.equal(frets(3), "1234");
  assert.equal(s.masterBars[3].section?.text, "Verso");
  assert.equal(s.tracks[3].staves[0].bars.length, 8, "todas las pistas crecen");
  // Mover el coro (compases 5..7) antes del primer verso.
  secs = st.sections(s);
  const coro = secs.find((x) => x.name === "Coro")!;
  const mv = st.planMoveBars(s, coro.b, coro.e, 1)!;
  run(mv.ops);
  assert.equal(mv.at, 1);
  assert.deepEqual(st.sections(s).map((x) => x.name), ["Inicio", "Coro", "Verso", "Verso"]);
  assert.equal(frets(4), "1234", "el verso se recorrió con sus notas");
  // Borrar el segundo verso.
  secs = st.sections(s);
  run(st.planDeleteSection(s, secs[3].b, secs[3].e));
  assert.equal(s.masterBars.length, 6);
  // Mitad de tiempo del compás 5 (verso): las negras pasan a blancas y ocupan dos compases.
  run(st.planScaleTime(s, 0, 4, 4, 2, false).ops);
  assert.equal(s.masterBars.length, 7, "se agregó un compás");
  assert.equal(frets(4), "12"); assert.equal(frets(5), "34");
  assert.equal(s.tracks[0].staves[0].bars[4].voices[0].beats[0].duration, at.model.Duration.Half);
  // Doble tiempo de vuelta: las blancas pasan a negras en el primer compás y el segundo queda en silencio.
  run(st.planScaleTime(s, 0, 4, 5, 0.5, false).ops);
  assert.equal(frets(4), "1234");
  assert.equal(voiceUsed(s.tracks[0].staves[0].bars[4].voices[0]), barCapacity(s.masterBars[4]));
  // 4/4 → 3/4: cuatro negras ocupan dos compases; la cuarta pasa al siguiente.
  run(st.planChangeMeter(s, 4, 4, "3/4")!.ops);
  assert.equal(s.masterBars[4].timeSignatureNumerator, 3);
  assert.equal(frets(4), "123");
  assert.equal(frets(5).startsWith("4"), true);
  for (const b of [4, 5]) assert.equal(voiceUsed(s.tracks[0].staves[0].bars[b].voices[0]), barCapacity(s.masterBars[b]), `compás ${b + 1} lleno`);
  // Una blanca que cruza la barra se parte y se liga.
  const packed = st.pack([{ dur: 4, dots: 0, tup: 0, notes: [] }, { dur: 4, dots: 0, tup: 0, notes: [] }, { dur: 2, dots: 0, tup: 0, notes: [{ pitch: 40, str: 6, fret: 0, fx: [] }] }], () => 1920 * 3 / 2);
  assert.equal(packed.length, 2);
  assert.equal(packed[1][0].notes[0].fx.includes("tie"), true, "la segunda parte va ligada");
  // Técnica en bloque: palm mute a todas las notas del compás 5; otra vez lo quita.
  const sel = { t: 0, v: 0, a: { b: 4, i: 0 }, z: { b: 4, i: 2 } };
  const on = st.planFxOnSelection(s, sel, "palmMute");
  assert.equal(on.notes, 3); assert.equal(on.on, true);
  run(on.ops);
  assert.equal(s.tracks[0].staves[0].bars[4].voices[0].beats.every((b) => b.notes.every((n) => n.isPalmMute)), true);
  assert.equal(st.planFxOnSelection(s, sel, "palmMute").on, false);
  // Todo sigue exportándose a Guitar Pro.
  const gp = new at.exporter.Gp7Exporter().export(s, settings);
  assert.ok(gp.length > 1000);
});

test("pistas: exportar una parte, fusionar y dividir", async () => {
  const T = await import("../src/score/tracks");
  const s = createSong("hard_rock", 4, "Pistas");
  const g = s.tracks[0], low = rowToString(g, 5);
  applyOp(s, { k: "fret", t: 0, b: 1, v: 0, i: 0, str: low, fret: 3 });
  applyOp(s, { k: "fret", t: 1, b: 2, v: 0, i: 0, str: rowToString(s.tracks[1], 0), fret: 5 });
  applyOp(s, { k: "barProp", b: 2, prop: "tempo", val: 150 });
  applyOp(s, { k: "trackAdd", preset: "piano" });
  const p = s.tracks.length - 1;
  applyOp(s, { k: "pitch", t: p, b: 0, v: 0, i: 0, pitch: 48, on: true });
  applyOp(s, { k: "pitch", t: p, b: 0, v: 0, i: 0, pitch: 72, on: true });
  finishScore(s);
  const n0 = s.tracks.length;
  // Una sola pista / solo compases 3–4 (con su tempo)
  const one = T.subScore(s, { tracks: [p] });
  assert.equal(one.tracks.length, 1); assert.equal(one.tracks[0].name, s.tracks[p].name);
  const part = T.subScore(s, { bars: { s: 2, e: 3 } });
  assert.equal(part.masterBars.length, 2);
  assert.equal(Math.round((await import("../src/score/model")).tempoAt(part, 0)), 150);
  assert.equal(s.masterBars.length, 4, "la canción original no cambia");
  // Fusionar la segunda guitarra en la primera: queda en la voz 2
  const m = T.planMerge(s, 1, 0);
  assert.equal(m.error, undefined);
  for (const op of m.ops) applyOp(s, op); finishScore(s);
  assert.equal(s.tracks.length, n0 - 1);
  assert.deepEqual(T.usedVoices(s, 0), [0, 1]);
  assert.equal(s.tracks[0].staves[0].bars[2].voices[1].beats[0].notes.length, 1);
  // Separar voces: vuelve a haber dos pistas
  const sv = T.planSplitVoices(s, 0);
  assert.equal(sv.made, 1);
  let sc = s;
  for (const op of sv.ops) sc = applyOp(sc, op); finishScore(sc);
  assert.equal(sc.tracks.length, n0);
  assert.deepEqual(T.usedVoices(sc, 0), [0]); assert.deepEqual(T.usedVoices(sc, 1), [0]);
  assert.match(sc.tracks[1].name, /voz 2/);
  // Dividir el piano por altura: Do3 abajo, Do5 arriba, clave de Fa en la grave
  const pi = sc.tracks.length - 1;
  const sp = T.planSplitPitch(sc, pi);
  assert.equal(sp.low, 1); assert.equal(sp.high, 1);
  for (const op of sp.ops) sc = applyOp(sc, op); finishScore(sc);
  assert.equal(sc.tracks[pi].staves[0].bars[0].voices[0].beats[0].notes[0].realValue, 72);
  assert.equal(sc.tracks[pi + 1].staves[0].bars[0].voices[0].beats[0].notes[0].realValue, 48);
  assert.equal(sc.tracks[pi + 1].staves[0].bars[0].clef, at.model.Clef.F4);
  assert.ok(new at.exporter.Gp7Exporter().export(sc, settings).length > 1000);
});

test("comentarios siguen a su compás y las propuestas viajan con la canción", async () => {
  const M2 = await import("../src/score/model");
  const s = createSong("blank_gtr", 4, "Dúo");
  applyOp(s, { k: "comment", c: { id: "a", b: 2, text: "entra la voz", by: "Axel", at: 1 } });
  applyOp(s, { k: "comment", c: { id: "b", b: 1, text: "más suave", by: "Ana", at: 2 } });
  applyOp(s, { k: "barIns", at: 0 }); finishScore(s);
  assert.deepEqual(M2.comments(s).map((c) => [c.id, c.b]), [["b", 2], ["a", 3]]);
  applyOp(s, { k: "barDel", at: 2 }); finishScore(s);
  assert.deepEqual(M2.comments(s).map((c) => [c.id, c.b]), [["a", 2]], "el del compás borrado se va");
  applyOp(s, { k: "comment", c: { ...M2.comments(s)[0], done: true } });
  assert.equal(M2.comments(s)[0].done, true);
  applyOp(s, { k: "proposal", p: { id: "p1", title: "otro final", by: "Ana", at: 3, ops: [{ k: "barIns", at: 0 }], bars: 4, tracks: 1 } });
  const back = fromJson(toJson(s));
  assert.equal(M2.proposals(back)[0].title, "otro final");
  assert.equal(M2.comments(back).length, 1);
  applyOp(back, { k: "proposal", del: "p1" });
  assert.equal(M2.proposals(back).length, 0);
});

test("cambios dentro de la pista: sonido y efectos desde un compás", async () => {
  const M2 = await import("../src/score/model");
  const s = createSong("blank_gtr", 6, "Cambios");
  applyOp(s, { k: "trackProp", t: 0, prop: "program", val: 0 }); // la tablatura suena a piano
  applyOp(s, { k: "instrumentAt", t: 0, b: 3, program: 33 });
  applyOp(s, { k: "trackFx", t: 0, fx: { preset: "clean", drive: 0, low: 0, mid: 0, high: 0, comp: 0, chorus: 0, delay: 0, reverb: 2 } });
  applyOp(s, { k: "fxAt", t: 0, b: 2, fx: { preset: "metal", drive: 9, low: 0, mid: 0, high: 0, comp: 3, chorus: 0, delay: 0, reverb: 1 } });
  finishScore(s);
  assert.equal(s.tracks[0].playbackInfo.program, 0);
  assert.deepEqual(M2.instrumentChanges(s, 0), [{ b: 3, program: 33 }]);
  assert.equal(M2.fxAtBar(s, 0, 1)?.preset, "clean");
  assert.equal(M2.fxAtBar(s, 0, 4)?.preset, "metal");
  // El MIDI trae el cambio de programa en el compás 4
  const mf = new at.midi.MidiFile();
  new at.midi.MidiFileGenerator(s, settings, new at.midi.AlphaSynthMidiFileHandler(mf, true)).generate();
  const progs = mf.tracks.flatMap((t) => t.events).filter((e) => (e as unknown as { type: number }).type === 0xc0 || e.constructor.name.includes("Program")).map((e) => (e as unknown as { program: number }).program);
  assert.ok(progs.includes(33), `programas: ${progs}`);
  // Insertar un compás antes mueve el cambio de efectos; los del sonido viajan con su compás
  applyOp(s, { k: "barIns", at: 0 }); finishScore(s);
  assert.equal(M2.fxChanges(s)[0][0].b, 3);
  assert.deepEqual(M2.instrumentChanges(s, 0), [{ b: 4, program: 33 }]);
  // Duplicar la pista copia sus cambios; sobrevive a JSON
  const s2 = applyOp(s, { k: "trackDup", t: 0 }); finishScore(s2);
  assert.equal(M2.fxChanges(s2)[1][0].fx?.preset, "metal");
  const back = fromJson(toJson(s2));
  assert.equal(M2.fxAtBar(back, 1, 5)?.preset, "metal");
  applyOp(back, { k: "fxAt", t: 0, b: 3, fx: null, del: true });
  assert.equal(M2.fxAtBar(back, 0, 5)?.preset, "clean");
});

test("cambiar de instrumento entre tipos y tablatura de texto", async () => {
  const { planConvert } = await import("../src/score/convert");
  const { textTab } = await import("../src/score/texttab");
  const { beatToClip } = await import("../src/score/model");
  let s = createSong("blank_gtr", 2, "Conversión");
  // Piano (partitura) con un acorde de Do y una melodía aguda que en guitarra hay que bajar de octava.
  applyOp(s, { k: "trackAdd", preset: "piano", name: "Piano" });
  const t = s.tracks.length - 1;
  const clip = (ps: number[], dur = 4) => ({ dur, dots: 0, tup: 0, notes: ps.map((p) => ({ pitch: p, fx: [] })) });
  applyOp(s, { k: "setVoice", t, b: 0, v: 0, beats: [clip([48, 52, 55]), clip([60]), clip([100]), clip([64])] });
  finishScore(s);
  assert.equal(kindOf(s.tracks[t]), "notation");
  const prog = s.tracks[t].playbackInfo.program;
  const r = planConvert(s, t, "gtr_steel", true);
  assert.equal(r.error, undefined);
  for (const op of r.ops) applyOp(s, op);
  finishScore(s);
  const g = s.tracks[t];
  assert.equal(kindOf(g), "tab");
  assert.equal(g.name, "Piano");
  assert.equal(g.playbackInfo.program, prog, "conserva el sonido de piano");
  const beats = g.staves[0].bars[0].voices[0].beats.map((b) => beatToClip(g, b));
  assert.deepEqual(beats[0].notes.map((n) => n.pitch).sort(), [48, 52, 55]);
  assert.equal(beats[2].notes[0].pitch! % 12, 100 % 12, "la nota aguda se movió de octava");
  assert.ok(r.moved >= 1);
  // Y de vuelta a teclado, sonando a piano: alturas iguales.
  const back = planConvert(s, t, "piano", false);
  for (const op of back.ops) applyOp(s, op);
  finishScore(s);
  assert.equal(kindOf(s.tracks[t]), "notation");
  assert.deepEqual(beatToClip(s.tracks[t], s.tracks[t].staves[0].bars[0].voices[0].beats[0]).notes.map((n) => n.pitch).sort(), [48, 52, 55]);
  // Batería ↔ alturas no se permite; su tablatura de texto lleva los números GM.
  applyOp(s, { k: "trackAdd", preset: "drums", name: "Batería" });
  const d = s.tracks.length - 1;
  applyOp(s, { k: "setVoice", t: d, b: 0, v: 0, beats: [{ dur: 4, dots: 0, tup: 0, notes: [{ drum: 36, fx: [] }, { drum: 42, fx: [] }] }, { dur: 4, dots: 0, tup: 0, notes: [{ drum: 38, fx: [] }] }, { dur: 2, dots: 0, tup: 0, notes: [] }] });
  finishScore(s);
  assert.ok(planConvert(s, d, "piano", false).error);
  const txt = textTab(s.tracks[d]);
  assert.match(txt, /36 Bombo\s+\|36-/);
  assert.match(txt, /38 Caja\s+\|-{12}38/);
  const pt = textTab(s.tracks[t]);
  assert.match(pt, /Octava 3/);
});

test("toJson abre la misma canción que el JSON completo de alphaTab (plantillas y muestras reales)", async () => {
  const fs = await import("node:fs");
  const songs = STYLES.slice(0, 6).map((st) => createSong(st.id, 8, st.name));
  for (const f of ["a-line-bass.gp", "xd.gp", "relaf-ed-6.gp"]) {
    try { songs.push(at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(fs.readFileSync(`public/samples/${f}`)), settings)); } catch { /* sin muestras */ }
  }
  assert.ok(songs.length >= 6);
  const full = (s: at.model.Score) => at.model.JsonConverter.scoreToJson(s);
  for (const s of songs) { finishScore(s); assert.equal(full(fromJson(toJson(s))), full(fromJson(full(s)))); }
});

test("canal en vivo: solo se aceptan lotes de operaciones con forma válida", async () => {
  const { validOps, validSnapshot } = await import("../src/collab/guard");
  assert.ok(validOps([{ k: "fret", t: 0, b: 1, v: 0, i: 0, str: 6, fret: 3 }]));
  assert.ok(validOps([{ k: "load", json: "{}" }]));
  assert.ok(!validOps([]));
  assert.ok(!validOps("hola"));
  assert.ok(!validOps([{ k: "borrarTodo" }]));
  assert.ok(!validOps([{ k: "fret", t: 1e9 }]));
  assert.ok(!validOps([{ k: "fret", t: Number.NaN }]));
  assert.ok(!validOps([null]));
  assert.ok(!validOps(Array.from({ length: 2001 }, () => ({ k: "clear" }))));
  assert.ok(validSnapshot('{"tracks":[]}'));
  assert.ok(!validSnapshot("<script>"));
  assert.ok(!validSnapshot(42));
});

test("piano en sistema de dos pentagramas: escribir en las dos manos, compases, copiar, partir y juntar", async () => {
  const { voiceAt, VOICES_PER_STAFF, beatAt } = await import("../src/score/model");
  const { planGrandStaff } = await import("../src/score/tracks");
  const { copy, planPaste } = await import("../src/score/clip");
  const s = createSong("jazz", 4, "Trío");
  const t = s.tracks.findIndex((x) => x.name === "Piano");
  const piano = s.tracks[t];
  assert.equal(piano.staves.length, 2, "el piano nace con dos pentagramas");
  assert.equal(piano.staves[1].bars[0].clef, at.model.Clef.F4, "abajo en clave de Fa");
  let sc = s;
  const ap = (ops: Parameters<typeof applyOp>[1][]) => { for (const o of ops) sc = applyOp(sc, o); finishScore(sc); };
  ap([{ k: "pitch", t, b: 0, v: 0, i: 0, pitch: 72, on: true }, { k: "pitch", t, b: 0, v: VOICES_PER_STAFF, i: 0, pitch: 43, on: true }]);
  assert.equal(voiceAt(sc.tracks[t], 0, 0)!.beats[0].notes[0].realValue, 72);
  assert.equal(voiceAt(sc.tracks[t], 0, 4)!.beats[0].notes[0].realValue, 43, "la nota grave quedó en la mano izquierda");
  assert.equal(beatAt(sc, { t, b: 0, v: 4, i: 0 })!.voice.bar.staff.index, 1);
  // Insertar un compás al inicio mueve las dos manos
  ap([{ k: "barIns", at: 0 }]);
  assert.equal(voiceAt(sc.tracks[t], 1, 4)!.beats[0].notes[0].realValue, 43);
  // Copiar compases de todas las pistas y pegarlos: la mano izquierda viaja
  const clip = copy(sc, { t, v: 0, a: { b: 1, i: 0 }, z: { b: 1, i: 0 }, all: true });
  ap(planPaste(sc, t, 0, { b: 3, i: 0 }, clip));
  assert.equal(voiceAt(sc.tracks[t], 3, 4)!.beats[0].notes[0].realValue, 43, "pegar copia también el pentagrama de abajo");
  // Guardar y abrir de nuevo
  sc = fromJson(toJson(sc)); finishScore(sc);
  assert.equal(sc.tracks[t].staves.length, 2);
  assert.equal(voiceAt(sc.tracks[t], 3, 4)!.beats[0].notes[0].realValue, 43);
  // Juntar en un pentagrama y volver a partir por altura
  let r = planGrandStaff(sc, t, false); ap(r.ops);
  assert.equal(sc.tracks[t].staves.length, 1);
  assert.ok(voiceAt(sc.tracks[t], 1, 0)!.beats[0].notes.some((n) => n.realValue === 43), "al juntar, la nota grave sube a la voz de arriba");
  r = planGrandStaff(sc, t, true); ap(r.ops);
  assert.equal(sc.tracks[t].staves.length, 2);
  assert.ok(r.low >= 2 && r.high >= 2);
  assert.ok(!voiceAt(sc.tracks[t], 1, 0)!.beats[0].notes.some((n) => n.realValue === 43));
  assert.ok(voiceAt(sc.tracks[t], 1, 4)!.beats[0].notes.some((n) => n.realValue === 43), "al partir, la nota grave vuelve abajo");
  // Exporta a Guitar Pro sin errores
  const gp = new at.exporter.Gp7Exporter().export(sc, settings);
  assert.ok(gp.length > 1000);
});

test("buscar y reemplazar: acordes, trastes, notas, efectos y textos, con deshacer en un paso", async () => {
  const { planReplace, readNote, sameChord } = await import("../src/score/replace");
  const s = createSong("hard_rock", 4, "Buscar");
  const tr = s.tracks[0], str6 = rowToString(tr, 5), str5 = rowToString(tr, 4);
  applyOp(s, { k: "dur", t: 0, b: 0, v: 0, i: 0, dur: 4 });
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 0, str: str6, fret: 3 });
  applyOp(s, { k: "insBeat", t: 0, b: 0, v: 0, after: 0, dur: 4 });
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 1, str: str5, fret: 3 });
  applyOp(s, { k: "noteFx", t: 0, b: 0, v: 0, i: 1, str: str5, fx: "palmMute", on: true });
  applyOp(s, { k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "text", val: "Intro suave" });
  applyOp(s, { k: "chordDef", t: 0, id: "F#m", name: "F#m", frets: [2, 2, 2, 4, 4, 2] });
  applyOp(s, { k: "beatFx", t: 0, b: 0, v: 0, i: 0, fx: "chord", val: "F#m" });
  assert.deepEqual(readNote("Sol#4"), { pc: 8, oct: 4 });
  assert.deepEqual(readNote("mib"), { pc: 3, oct: null });
  assert.equal(readNote("H"), null);
  assert.ok(sameChord("Fa#m", "F#m") && sameChord("Sibmaj7", "Bb7M") && !sameChord("F#m", "F#"));
  // Acorde: se cambia el nombre y su diagrama, en todos los tiempos que lo usan.
  let r = planReplace(s, { kind: "chord", from: "Fa#m", to: "Gm", t: -1 });
  assert.equal(r.count, 1, "paso 1");
  for (const op of r.ops) applyOp(s, op);
  assert.equal(s.tracks[0].staves[0].chords.get("F#m")!.name, "Gm");
  // Traste 3 en cualquier cuerda → 5 (la altura sube dos semitonos).
  r = planReplace(s, { kind: "fret", from: "3", to: "5", t: 0 });
  assert.equal(r.count, 2, "paso 2"); assert.equal(r.bars, 1, "paso 3");
  // Solo en la cuerda 6.
  r = planReplace(s, { kind: "fret", from: "3", to: "5", str: 6, t: 0 });
  assert.equal(r.count, 1, "paso 4");
  for (const op of r.ops) applyOp(s, op);
  const notes = s.tracks[0].staves[0].bars[0].voices[0].beats.map((b) => b.notes.map((n) => [n.string, n.fret]));
  assert.deepEqual(notes[0], [[str6, 5]]); assert.deepEqual(notes[1], [[str5, 3]]);
  // Efecto: palm mute → dejar sonar; luego quitarlo.
  r = planReplace(s, { kind: "fx", from: "palmMute", to: "letRing", t: -1 });
  assert.equal(r.count, 1, "paso 5");
  for (const op of r.ops) applyOp(s, op);
  assert.ok(s.tracks[0].staves[0].bars[0].voices[0].beats[1].notes[0].isLetRing);
  assert.ok(!s.tracks[0].staves[0].bars[0].voices[0].beats[1].notes[0].isPalmMute);
  // Nota: Do (cualquier octava) → Re, la más cercana.
  const before = s.tracks[0].staves[0].bars[0].voices[0].beats[1].notes[0].realValue; // La2 + 3 = Do3
  r = planReplace(s, { kind: "pitch", from: "Do", to: "Re", t: 0 });
  assert.equal(r.count, 1, "paso 6");
  for (const op of r.ops) applyOp(s, op);
  assert.equal(s.tracks[0].staves[0].bars[0].voices[0].beats[1].notes[0].realValue, before + 2);
  // Texto.
  r = planReplace(s, { kind: "text", from: "suave", to: "fuerte", t: -1 });
  for (const op of r.ops) applyOp(s, op);
  assert.equal(s.tracks[0].staves[0].bars[0].voices[0].beats[0].text, "Intro fuerte");
  // Errores claros.
  assert.match(planReplace(s, { kind: "pitch", from: "X", to: "Re", t: 0 }).error!, /no parece una nota/);
  assert.match(planReplace(s, { kind: "chord", from: "G", to: "Hola", t: 0 }).error!, /no parece un acorde/);
});

test("pulso para vibrar y anunciar: compás, tiempo y sección, también en 6/8", async () => {
  const { pulseAt, pulseFollower } = await import("../src/player/pulse");
  const s = createSong("hard_rock", 4, "Pulso");
  applyOp(s, { k: "barProp", b: 1, prop: "ts", val: "6/8" });
  applyOp(s, { k: "barProp", b: 1, prop: "section", val: "Coro" });
  finishScore(s);
  const st1 = s.masterBars[1].start;
  assert.deepEqual(pulseAt(s, 0), { bar: 0, beat: 0, accent: true, section: null });
  assert.equal(pulseAt(s, 960 * 3 + 10)!.beat, 3);
  const p = pulseAt(s, st1 + 1440 + 5)!; // 6/8: el segundo tiempo empieza a la negra con puntillo
  assert.equal(p.bar, 1); assert.equal(p.beat, 1); assert.equal(p.section, "Coro");
  const beats: string[] = [], bars: number[] = [];
  const f = pulseFollower((x) => beats.push(`${x.bar}.${x.beat}`), (x) => bars.push(x.bar));
  for (let t = 0; t < st1 + 2880; t += 120) f.at(s, t);
  assert.deepEqual(beats, ["0.0", "0.1", "0.2", "0.3", "1.0", "1.1"]);
  assert.deepEqual(bars, [0, 1]);
});

test("reemplazar en un compás no rompe la ligadura que sigue en el siguiente (ida y vuelta a JSON)", async () => {
  const { planReplace } = await import("../src/score/replace");
  const s = createSong("hard_rock", 4, "Ligas");
  const str6 = rowToString(s.tracks[0], 5);
  applyOp(s, { k: "fret", t: 0, b: 0, v: 0, i: 0, str: str6, fret: 3 });
  applyOp(s, { k: "fret", t: 0, b: 1, v: 0, i: 0, str: str6, fret: 3 });
  applyOp(s, { k: "noteFx", t: 0, b: 1, v: 0, i: 0, str: str6, fx: "tie", on: true });
  finishScore(s);
  assert.ok(s.tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0].tieOrigin);
  // Solo el primer compás tiene el origen: se reemplaza su voz y el destino queda apuntando a una nota vieja.
  const r = planReplace(s, { kind: "text", from: "x", to: "", t: 0 }); // sin cambios
  assert.equal(r.ops.length, 0);
  applyOp(s, { k: "setVoice", t: 0, b: 0, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 40 + 3, str: str6, fret: 3, fx: [] }] }] });
  finishScore(s);
  const back = fromJson(toJson(s));
  assert.ok(back.tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0].isTieDestination);
});

test("deshacer por compases: rápido, junta un traste de dos cifras y se mezcla bien con pasos de canción entera", async () => {
  const { Editor } = await import("../src/editor/editor");
  const engine = { render() {}, syncFx() {}, seekBeat() {} } as never;
  const ed = new Editor(createSong("hard_rock", 4, "Deshacer"), engine);
  const fretsOf = () => ed.score.tracks[0].staves[0].bars[0].voices[0].beats.map((b) => b.notes.map((n) => n.fret).join(",")).join("|");
  const str = rowToString(ed.score.tracks[0], 5);
  const start = fretsOf();
  ed.commit([{ k: "fret", t: 0, b: 0, v: 0, i: 0, str, fret: 1 }]);
  ed.commit([{ k: "fret", t: 0, b: 0, v: 0, i: 0, str, fret: 12 }]); // segunda cifra enseguida: mismo paso
  assert.equal(fretsOf(), "12");
  ed.commit([{ k: "barIns", at: 1 }]); // paso de canción entera
  assert.equal(ed.score.masterBars.length, 5);
  await new Promise((r) => setTimeout(r, 750));
  ed.commit([{ k: "noteFx", t: 0, b: 0, v: 0, i: 0, str, fx: "palmMute", on: true }]);
  assert.ok(ed.score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].isPalmMute);
  ed.undo(); // quita el palm mute
  assert.ok(!ed.score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].isPalmMute);
  ed.undo(); // quita el compás insertado
  assert.equal(ed.score.masterBars.length, 4);
  assert.equal(fretsOf(), "12");
  ed.undo(); // el traste 12 completo de un golpe
  assert.equal(fretsOf(), start);
  assert.equal(ed.canUndo, false);
  ed.redo(); assert.equal(fretsOf(), "12");
  ed.redo(); assert.equal(ed.score.masterBars.length, 5);
  ed.redo(); assert.ok(ed.score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].isPalmMute);
  assert.equal(ed.canRedo, false);
  // El JSON para guardar refleja lo último.
  assert.ok(fromJson(ed.json()).tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].isPalmMute);
});

test("juntar por compases: lo que cambió de un solo lado se junta; lo que choca se decide", async () => {
  const { merge3 } = await import("../src/score/merge");
  const s = createSong("hard_rock", 4, "Juntar");
  const str = rowToString(s.tracks[0], 5);
  finishScore(s);
  const base = toJson(s);
  const edit = (json: string, ops: Parameters<typeof applyOp>[1][]) => { let x = fromJson(json); for (const o of ops) x = applyOp(x, o); finishScore(x); return toJson(x); };
  const mine = edit(base, [{ k: "fret", t: 0, b: 0, v: 0, i: 0, str, fret: 3 }]);
  const theirs = edit(base, [{ k: "fret", t: 0, b: 2, v: 0, i: 0, str, fret: 7 }, { k: "trackProp", t: 1, prop: "volume", val: 9 }]);
  const r = merge3(base, mine, theirs);
  assert.ok(r.ok, r.reason);
  const out = fromJson(r.json!);
  assert.equal(out.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].fret, 3, "lo mío");
  assert.equal(out.tracks[0].staves[0].bars[2].voices[0].beats[0].notes[0].fret, 7, "lo de la nube");
  assert.equal(out.tracks[1].playbackInfo.volume, 9);
  // Choque: los dos cambiaron el compás 1.
  const mine2 = edit(mine, [{ k: "fret", t: 0, b: 1, v: 0, i: 0, str, fret: 5 }]);
  const theirs2 = edit(theirs, [{ k: "fret", t: 0, b: 1, v: 0, i: 0, str, fret: 8 }]);
  const c = merge3(base, mine2, theirs2);
  assert.equal(c.ok, false); assert.deepEqual(c.conflicts, [{ t: 0, b: 1 }]);
  const keepMine = merge3(base, mine2, theirs2, "mine"), keepTheirs = merge3(base, mine2, theirs2, "theirs");
  assert.equal(fromJson(keepMine.json!).tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0].fret, 5);
  assert.equal(fromJson(keepTheirs.json!).tracks[0].staves[0].bars[1].voices[0].beats[0].notes[0].fret, 8);
  assert.equal(fromJson(keepTheirs.json!).tracks[0].staves[0].bars[2].voices[0].beats[0].notes[0].fret, 7);
  // Compases agregados: no se junta.
  assert.equal(merge3(base, mine, edit(theirs, [{ k: "barIns", at: 1 }])).ok, false);
});
