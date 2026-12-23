// Fase 16: ideas en las dos hojas. Armonía por reglas y géneros, explicaciones, modulación, análisis vivo y revisor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, createSong, finishScore } from "../src/score/model";
import { GENRES, fits, movesOf, nearKeys, nextIdeas, relOf, romanOf, routes, spell, swaps, why, type Key, type Mix } from "../src/ideas/armonia";
import { around, keyNear, live, melodyAt, review, styleOf } from "../src/ideas/vivo";
import { isChordName, parseChord } from "../src/modules/escenario/chart";
import { songFromChart } from "../src/modules/escenario/live";

const C: Key = { pc: 0, minor: false }, Am: Key = { pc: 9, minor: true }, mix = (a: string, o: Partial<Mix> = {}): Mix => ({ a, b: a, share: 0, genre: 1, ...o });
const names = (o: Parameters<typeof nextIdeas>[0]) => nextIdeas(o).map((x) => x.name);
test("grados: del tono, prestados y disminuidos", () => {
  assert.deepEqual(["C", "Dm7", "G7", "Fm", "Bb", "Bdim", "F#dim7"].map((x) => romanOf(relOf(x, C)!)), ["I", "ii", "V", "iv", "♭VII", "vii°", "♯iv°"]);
  assert.deepEqual(["Am", "E7", "F", "Bm7b5"].map((x) => romanOf(relOf(x, Am)!)), ["i", "V", "♭VI", "ii°"]);
});
test("todos los géneros: progresiones válidas y siguientes acordes con nombre que la app entiende, en los 24 tonos", () => {
  for (const g of GENRES) for (const minor of [false, true]) for (const pc of [0, 3, 6, 10]) {
    const key = { pc, minor }, home = spell({ iv: 0, q: minor ? "m" : "M" }, key, g.color);
    for (const prev of [null, home, spell({ iv: 7, q: "M" }, key, g.color), spell({ iv: 5, q: minor ? "m" : "M" }, key, g.color)]) {
      const l = nextIdeas({ prev, key, mix: mix(g.id) }); assert.ok(l.length >= 3 && l.length <= 6, `${g.id} ${prev} ${l.length}`); assert.ok(l.every((x) => isChordName(x.name) && x.why.length > 10), `${g.id}: ${l.map((x) => x.name)}`); assert.equal(new Set(l.map((x) => x.name)).size, l.length); if (prev) assert.ok(!l.some((x) => x.name === prev));
    }
  }
});
test("siguiente acorde: el género cambia la respuesta, y lo ya escrito pesa", () => {
  assert.equal(names({ prev: "Dm7", key: C, mix: mix("jazz") })[0], "G7"); assert.match(names({ prev: "C", key: C, mix: mix("corrido") })[0], /^G7$/);
  assert.ok(names({ prev: "C", key: C, mix: mix("rock") }).slice(0, 3).some((x) => /^Bb/.test(x)), "rock propone el ♭VII");
  const song = movesOf([["C", "Ab", "C", "Ab", "C", "Ab"].map((x) => relOf(x, C)!)]), l = nextIdeas({ prev: "C", key: C, mix: mix("corrido", { genre: 0 }), song });
  assert.match(l[0].name, /^Ab/); assert.match(l[0].why, /Ya lo usaste/);
  const half = names({ prev: "C", key: C, mix: { a: "corrido", b: "rock", share: 0.5, genre: 1 } }); assert.ok(half.some((x) => /^G/.test(x)) && half.some((x) => /^Bb/.test(x)), half.join());
});
test("la melodía manda: un acorde que choca baja en la lista", () => {
  const w = new Array(12).fill(0); w[5] = 2; w[9] = 1; w[0] = 1; assert.ok(fits("F", w) > 0.9 && fits("E7", w) < 0); assert.match(names({ prev: "C", key: C, mix: mix("pop"), melody: w })[0], /^F/);
});
test("por qué: dominante secundaria, préstamo, tritonal, cadencias e inversión", () => {
  const t = (n: string, k: Key, nx?: string, pv?: string) => { const w = why(n, k, nx, pv); return `${w.fn}. ${w.lines.join(" ")}`; };
  assert.match(t("A7", C, "Dm"), /dominante secundaria.*V de Dm/); assert.match(t("Fm", C, "C"), /prestado del menor.*nostalgia.*plagal/); assert.match(t("Db7", C, "C"), /tritonal/);
  assert.match(t("G7", C, "C"), /auténtica/); assert.match(t("G7", C, "Am"), /rota/); assert.match(t("C/E", C), /invertido/); assert.match(t("C#dim7", C, "Dm"), /disminuido de paso/); assert.match(t("D", Am, "Am"), /dórico/); assert.match(t("Dm7", C, "G7"), /subdominante.*Prepara a G7/);
});
test("otros acordes: ninguno pelea con la melodía y todos se explican", () => {
  const w = new Array(12).fill(0); w[7] = 3; w[11] = 1; const l = swaps("G7", C, "C", w); assert.ok(l.length >= 2 && l.every((x) => isChordName(x.name) && x.why)); assert.ok(l.every((x) => fits(x.name, w) > -0.2), l.map((x) => x.name).join());
  assert.ok(swaps("G7", C, "C", null).some((x) => x.name === "Db7"));
});
test("modular: tres caminos que terminan en el tono nuevo, entre todos los tonos", () => {
  for (let a = 0; a < 12; a++) for (const m of [false, true]) { const from = { pc: a, minor: m }, ks = nearKeys(from); assert.equal(ks.length, 23); assert.equal(ks[0].far <= 1.4, true);
    for (const k of ks) { const r = routes(from, k.key); assert.equal(r.length, 3); for (const x of r) { assert.ok(x.chords.every(isChordName), x.chords.join()); assert.equal(parseChord(x.chords.at(-1)!)!.root, k.key.pc); assert.ok(x.chords.every((y, i) => y !== x.chords[i - 1]), x.chords.join()); } } }
  assert.deepEqual(routes(C, { pc: 7, minor: false })[0].chords, ["C", "D7", "G"]);
});
const song = (t: string) => songFromChart(`Compás: 4/4\n[A] ${t}`);
const put = (sc: ReturnType<typeof song>, b: number, notes: [number, number][]) => { applyOp(sc, { k: "setVoice", t: 0, b, v: 0, beats: notes.map(([dur, p]) => ({ dur, dots: 0, tup: 0, notes: p ? [{ pitch: p, fx: [] }] : [] })) } as never); finishScore(sc); };
test("análisis vivo: tono por los acordes, relativo por dónde descansa, y modulación local", () => {
  assert.deepEqual(live(song("C | Am | F | G7 | C"), 1).key, C); assert.deepEqual(live(song("Am | F | C | E7 | Am"), 1).key, Am);
  const s2 = song("C | F | G7 | C | C | F | G7 | C | C | F | G7 | C | Eb | Ab | Bb7 | Eb | Eb | Ab | Bb7 | Eb"), l = live(s2, 1); assert.deepEqual(keyNear(s2, l, 1), C); assert.deepEqual(keyNear(s2, l, 17), { pc: 3, minor: false });
  const a = around(l, 1); assert.deepEqual([a.prev?.name, a.now?.name, a.next?.name], ["C", "F", "G7"]);
  assert.equal(styleOf(["Compás: 4/4\n[A] C | Am | F | G | C"]).get("0M")?.get("9m"), 1);
});
test("análisis vivo: sin acordes escritos los deduce, y se actualiza al cambiar la canción", () => {
  const sc = createSong("blank_gtr", 4, "N"); const ch = (b: number, ps: number[]) => { applyOp(sc, { k: "setVoice", t: 0, b, v: 0, beats: [1, 2].map(() => ({ dur: 2, dots: 0, tup: 0, notes: ps.map((p) => ({ pitch: p, fx: [] })) })) } as never); finishScore(sc); };
  [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]].forEach((p, b) => ch(b, p)); const l = live(sc, 1); assert.equal(l.written, false); assert.deepEqual(l.chords.map((c) => c.name), ["C", "F", "G", "C"]);
  ch(1, [57, 60, 64]); assert.equal(live(sc, 1).chords[1].name, "F", "misma revisión: no recalcula"); assert.match(live(sc, 2).chords[1].name, /^Am/);
});
test("revisor: señala el choque de verdad, perdona el paso y el arreglo lo quita", () => {
  const sc = song("C | F | G7 | C"); applyOp(sc, { k: "trackAdd", preset: "piano", name: "Voz" } as never); finishScore(sc);
  const on = (b: number, ns: [number, number][]) => { applyOp(sc, { k: "setVoice", t: 1, b, v: 0, beats: ns.map(([dur, p]) => ({ dur, dots: 0, tup: 0, notes: p ? [{ pitch: p, fx: [] }] : [] })) } as never); finishScore(sc); };
  on(0, [[2, 65], [2, 67]]); on(1, [[4, 65], [8, 66], [8, 65], [2, 69]]); on(2, [[1, 72]]); let r = review(sc, live(sc, 10)).filter((x) => x.kind === "choque");
  assert.deepEqual(r.map((x) => x.b), [0, 2]); assert.match(r[0].text, /Fa pelea con C/); for (const x of r) { assert.ok(x.fix); for (const op of x.fix!.ops) applyOp(sc, op); finishScore(sc); }
  r = review(sc, live(sc, 11)).filter((x) => x.kind === "choque"); assert.equal(r.length, 0); assert.ok(melodyAt(sc, 0)![4] > 0);
});
test("revisor: mano imposible, y rango del violín", () => {
  const sc = createSong("blank_gtr", 2, "R"); applyOp(sc, { k: "setVoice", t: 0, b: 0, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 41, str: 6, fret: 1, fx: [] }, { pitch: 73, str: 1, fret: 9, fx: [] }] }] } as never);
  applyOp(sc, { k: "trackAdd", preset: "violin", name: "Violín" } as never); applyOp(sc, { k: "setVoice", t: 1, b: 1, v: 0, beats: [{ dur: 1, dots: 0, tup: 0, notes: [{ pitch: 50, fx: [] }] }] } as never); finishScore(sc);
  const r = review(sc, live(sc, 20)); assert.ok(r.some((x) => x.kind === "mano" && x.b === 0)); const g = r.find((x) => x.kind === "rango")!; assert.match(g.text, /Re queda debajo de lo que alcanza el violín/); for (const op of g.fix!.ops) applyOp(sc, op); finishScore(sc); assert.ok(!review(sc, live(sc, 21)).some((x) => x.kind === "rango"));
});
