// Fase 14: una canción, dos vistas. La hoja sale de la canción y la sigue; las frases apuntan a sus compases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp as rawOp, finishScore, barIds, createSong, analysisOf } from "../src/score/model";
import { songSheet, songFromChart, diffSheets, chordsToSong, chordOps, extrasOf, readChords, moveInk, autoPhrases, flatBars, writtenChords, type LiveLink } from "../src/modules/escenario/live";
import { barSvg } from "../src/modules/escenario/frase";
import { isChordName, parseChart, playOrder, barsOf } from "../src/modules/escenario/chart";

/** Como el editor: aplica y termina la partitura. */
const applyOp = (sc: Parameters<typeof rawOp>[0], op: Parameters<typeof rawOp>[1]) => { rawOp(sc, op); finishScore(sc); };
const free = (): Pick<LiveLink, "phrases" | "part"> => ({ phrases: [] });
const HOJA = `Título: Prueba
Artista: Yo
Tempo: 96
Compás: 4/4

[Intro] ||: Am | F | C | G :|| x3
[Verso] Am F | C G | 3/4 Dm | 4/4 E7
[Coro] ||: F | 1. G :|| 2. G7 | q=120 C
`;
const played = (t: string) => playOrder(parseChart(t)).map((b) => `${b.beats}@${b.tempo}:${b.chords.map((c) => `${c.name}${c.at}`).join(",")}`);

test("nombres de acorde: los de verdad sí, las palabras que empiezan con nota no", () => {
  for (const x of ["C", "Am", "F#m7b5", "Bbmaj7", "D/F#", "Sol7", "C7(b9)", "Gsus4", "C6/9", "Fadd9", "Faug", "Fa7", "Fam"]) assert.ok(isChordName(x), x);
  for (const x of ["Coda", "Fine", "Dame", "Entra bajo", "Gritar", "", "Bajo", "Final"]) assert.ok(!isChordName(x), x);
});
test("hoja → canción → hoja: suena igual, con repeticiones, casillas, medidas y tempo", () => {
  const sc = songFromChart(HOJA), r = songSheet(sc, free());
  assert.equal(r.ids.length, sc.masterBars.length);
  assert.equal(flatBars(parseChart(r.text)).length, sc.masterBars.length, r.text);
  assert.deepEqual(played(r.text), played(HOJA), r.text);
  assert.deepEqual(parseChart(r.text).sections.map((s) => s.name), ["Intro", "Verso", "Coro"]);
  assert.equal(diffSheets(HOJA, r.text).bars.length, 0);
});
test("lo escrito manda sobre el análisis; sin nada escrito se usa el análisis", () => {
  const sc = createSong("blank_gtr", 4, "X");
  sc.notices = `MFAN1:${JSON.stringify([{ at: 1, source: "audio", tempo: 100, meter: 4, key: "", chords: [[0, 0, "D", ""], [2, 0, "A", ""]], sections: [], counterpoint: [], notes: [] }])}`;
  assert.ok(analysisOf(sc)); assert.match(songSheet(sc, free()).text, /D \| % \| A/);
  for (const op of chordOps(sc, 0, 0, "Em")) applyOp(sc, op);
  const t = songSheet(sc, free()).text; assert.match(t, /Em/); assert.ok(!/\bD\b/.test(t.split("\n\n")[1]), t);
});
test("cambiar un acorde desde la hoja lo escribe en la canción, donde va", () => {
  const sc = songFromChart(HOJA);
  for (const op of chordOps(sc, 1, 2, "Dm7")) applyOp(sc, op);
  assert.deepEqual(writtenChords(sc).get(1)!.map((x) => [x.q, x.name]), [[0, "F"], [2, "Dm7"]]);
  for (const op of chordOps(sc, 0, 0, "A7")) applyOp(sc, op);
  assert.equal(writtenChords(sc).get(0)![0].name, "A7");
});
test("los trazos siguen a su compás al insertar y al borrar", () => {
  const sc = songFromChart(HOJA), a = songSheet(sc, free()), ink = [{ s: 1, b: 1, c: 0, w: 2, p: [1, 1, 5, 5] }, { s: 0, b: 0, c: 0, w: 2, p: [1, 1, 5, 5] }] as never[];
  applyOp(sc, { k: "barIns", at: 0 } as never); if (sc.masterBars.length === a.ids.length) return assert.fail("no insertó");
  const b = songSheet(sc, free()), moved = moveInk(ink, a.text, a.ids, b.text, b.ids) as unknown as { s: number; b: number }[];
  const idOf = (x: { s: number; b: number }, t: string, ids: number[]) => ids[flatBars(parseChart(t)).findIndex(([s, k]) => s === x.s && k === x.b)];
  assert.equal(moved.length, 2);
  assert.equal(idOf(moved[0], b.text, b.ids), a.ids[5]); assert.equal(idOf(moved[1], b.text, b.ids), a.ids[0]);
});
test("ligar una hoja vieja: señala solo los compases distintos y puede llevar mis acordes a la canción", () => {
  const sc = songFromChart(HOJA), mine = HOJA.replace("Am F | C G", "Am F | C Em").replace("| 3/4 Dm", "| 3/4 D7");
  const d = diffSheets(mine, songSheet(sc, free()).text);
  assert.deepEqual(d.bars.map((x) => x.b), [5, 6]); assert.deepEqual(d.count, [12, 12]);
  for (const op of chordsToSong(sc, d.bars)) applyOp(sc, op);
  assert.equal(diffSheets(mine, songSheet(sc, free()).text).bars.length, 0);
});
test("frases: se guardan dibujables, siguen a su compás y avisan si su compás se borró", () => {
  const sc = createSong("blank_gtr", 4, "F"), ids = barIds(sc);
  applyOp(sc, { k: "setVoice", t: 0, b: 1, v: 0, beats: [{ dur: 4, dots: 0, tup: 0, notes: [{ pitch: 69, str: 1, fret: 5, fx: [] }] }, { dur: 8, dots: 0, tup: 0, notes: [{ pitch: 66, str: 2, fret: 7, fx: [] }] }, { dur: 8, dots: 0, tup: 0, notes: [{ pitch: 64, str: 2, fret: 5, fx: [] }] }, { dur: 2, dots: 0, tup: 0, notes: [] }] } as never);
  const auto = autoPhrases(sc, 0); assert.deepEqual(auto.map((p) => [p.a, p.n]), [[ids[1], 1]]);
  const r = songSheet(sc, { phrases: auto }); assert.equal(r.snips[0].bars[0].beats.length, 4);
  for (const view of ["tab", "staff", "rhythm"] as const) { const g = barSvg(r.snips[0].bars[0].beats, { ...r.snips[0], view }, true); assert.ok(g.h > 30 && !/NaN|undefined/.test(g.svg), view); }
  assert.deepEqual(songSheet(sc, { phrases: [{ ...auto[0], a: 99999 }] }).lost.length, 1);
});
test("una canción larga se arma en la hoja al instante", () => {
  const sc = songFromChart(`Compás: 4/4\n[A] ${Array.from({ length: 400 }, (_, i) => ["Am", "F G", "C", "Dm E7"][i % 4]).join(" | ")}`), t0 = performance.now();
  const r = songSheet(sc, free()), ms = performance.now() - t0; assert.equal(r.ids.length, 400); assert.equal(flatBars(parseChart(r.text)).length, 400); assert.ok(ms < 500, `${ms} ms`);
});
test("al ligar se conserva lo propio de la hoja: letra, rótulos, golpes, multicompás y notas", () => {
  const mine = `Título: Mía\nCompás: 4/4\nEncadenar: sí\n\n[A] "corte" Am! _ F ~ | r8 "Marimba" | G | %\n> hola | | sol |\n! Entra el bajo\n[B] C | D7`, sc = songFromChart(mine);
  assert.equal(sc.masterBars.length, 13);
  const ids = barIds(sc), at = [0, 1, 9, 10, 11, 12].map((i) => ids[i]), r = songSheet(sc, { phrases: [], ...extrasOf(mine, at) }), c = parseChart(r.text), b = c.sections[0].rows.flatMap((x) => x.bars);
  assert.ok(c.meta.attacca); assert.deepEqual(c.errors, []); assert.deepEqual(r.ids, at);
  assert.equal(b[0].text, "corte"); assert.equal(b[0].items.length, 4); assert.equal(b[1].rest, 8); assert.equal(b[2].lyric, "sol"); assert.deepEqual(c.sections[0].notes, ["Entra el bajo"]);
  assert.deepEqual(played(r.text), played(mine));
  for (const op of chordOps(sc, 0, 0, "Dm")) applyOp(sc, op);
  assert.ok(!songSheet(sc, { phrases: [], ...extrasOf(mine, at) }).text.includes("Am!"), "si cambia el acorde, manda la canción");
});
test("escribir los acordes de un compás: se entiende o se avisa", () => {
  assert.deepEqual(readChords("Am F", "4/4"), [{ q: 0, name: "Am" }, { q: 2, name: "F" }]);
  assert.deepEqual(readChords("G / / D7", "4/4"), [{ q: 0, name: "G" }, { q: 3, name: "D7" }]);
  assert.deepEqual(readChords("", "4/4"), []); assert.equal(readChords("Dame F", "4/4"), null);
});
