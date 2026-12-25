// Fase 25: posturas para las demás ventanas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { badSpots, change, chordKind, chordPath, chordShapes, fretsLick, modelOf, spotOf, trackLicks } from "../src/modules/aprende/posturas";
import { isFret, KINDS, type Kind } from "../src/modules/aprende/revisar";
import { tuningFor } from "../src/modules/aprende/registro";
import { judge } from "../src/modules/aprende/juez";
import { parseChord } from "../src/modules/escenario/chart";
import { compareTake } from "../src/train/compare";
import { applyOp, createSong, finishScore, type Op } from "../src/score/model";

const C = (n: string) => parseChord(n)!, pcs = (l: number[]) => [...new Set(l.map((m) => m % 12))].sort((a, b) => a - b).join();
test("acordes: en cada instrumento salen con sus notas y con la mano a su alcance", () => {
  const miss: string[] = []; for (const k of KINDS.filter((x) => x === "keys" || (isFret(x) && tuningFor(x)))) for (const n of ["C", "Am", "G7", "F#m", "Bb", "Dm7", "Emaj7"]) {
    const c = C(n), l = chordShapes(k, c); if (!l.length) { miss.push(`${k} ${n}`); continue; } const ok = new Set(c.type.iv.map((i) => (c.root + i) % 12)); for (const x of l) { assert.ok(x.midis.every((m) => ok.has(m % 12)), `${k} ${n}: ${x.midis}`); assert.ok(x.midis.some((m) => m % 12 === c.root), `${k} ${n} sin raíz`); }
    if (k !== "bass") assert.ok(new Set(l[0].midis.map((m) => m % 12)).size >= 3, `${k} ${n}`); if (l[0].frets) assert.ok(l[0].frets.every((f) => !f.out), `${k} ${n} fuera de alcance`);
  } assert.deepEqual(miss, []);
});
test("acordes: con bajo distinto y en instrumentos sin acordes", () => { const l = chordShapes("acoustic", C("G/B")); assert.ok(l.length); assert.equal(pcs(l[0].midis), "2,7,11"); assert.equal(Math.min(...l[0].midis) % 12, 11, "el bajo es si"); assert.equal(chordKind("flute" as Kind), "acoustic"); assert.equal(chordKind("ukulele"), "ukulele"); });
test("movimiento: se dice cuánto se mueve la mano y el camino elige lo cercano", () => {
  const am = fretsLick("acoustic", [0, 1, 2, 2, 0, -1]), c = fretsLick("acoustic", [0, 1, 0, 2, 3, -1]), k = change(am, c); assert.match(k.text, /no se mueve de lugar, 2 dedos se quedan, 1 dedo cambia/); assert.ok(k.cost < change(am, fretsLick("acoustic", [8, 8, 9, 10, 10, 8])).cost);
  const p = chordPath("acoustic", ["C", "Am", "F", "G"].map(C)); assert.equal(p.length, 4); assert.ok(p.every((x) => x.frets!.every((f) => f.fret <= 5)), "todo cerca"); assert.match(change(chordPath("keys", [C("C")])[0], chordPath("keys", [C("C")])[0]).text, /no se mueve/);
});
test("pistas: cada golpe con su cuerda escrita, su compás y su modelo", () => {
  let s = createSong("blank_gtr", 3, "X"); const put = (b: number, notes: [number, number][]) => { s = applyOp(s, { k: "setVoice", t: 0, b, v: 0, beats: notes.map(([str, fret]) => ({ dur: 4, dots: 0, tup: 0, notes: [{ str, fret, pitch: [0, 40, 45, 50, 55, 59, 64][str] + fret, fx: [] }] })) } as unknown as Op); }; put(1, [[5, 5], [4, 7], [6, 3], [6, 5]]); finishScore(s);
  assert.equal(modelOf(s.tracks[0]), "electric"); const l = trackLicks(s.tracks[0], 1, 1); assert.equal(l.length, 4); assert.deepEqual(l.map((x) => [x.bar, x.lick.frets![0].string, x.lick.frets![0].fret]), [[1, 5, 5], [1, 4, 7], [1, 6, 3], [1, 6, 5]]); assert.equal(l[0].lick.midis[0], 64); assert.equal(l[1].tick - l[0].tick, 960);
  assert.deepEqual((({ string, fret }) => [string, fret])(spotOf("electric", 65, l[0].lick)!), [5, 6], "la nota tocada se marca junto a la que iba"); assert.equal(spotOf("electric", 20, l[0].lick), null);
});
test("incómodo: señala el dedo que falla y no los demás", () => { const l = fretsLick("acoustic", [-1, -1, -1, -1, 9, 1]); assert.deepEqual(badSpots(l, [{ kind: "sindedo", text: "" }]), l.frets!.filter((x) => x.out).map(({ string, fret }) => ({ string, fret }))); const g = fretsLick("acoustic", [3, 0, 0, 0, 2, 3]); assert.equal(badSpots(g, [{ kind: "lejos", text: "", finger: 1 }]).length, 1); });
test("tu toma: queda nota por nota qué se oyó y cuánto tarde", () => {
  const r = compareTake([{ t: 0, midi: 60, bar: 0 }, { t: 500, midi: 62, bar: 0 }, { t: 1000, midi: 64, bar: 0 }], [{ t: 60, midi: 60 }, { t: 490, midi: 63 }]); assert.deepEqual(r.bars[0].each, [{ i: 0, got: 60, late: 60 }, { i: 1, got: 63, late: -10 }, { i: 2, got: null, late: 0 }]);
});
test("oído en el instrumento: qué cuenta como bien", () => {
  assert.equal(judge({ topic: "intervalos", notes: [60, 67] }, [60]), null); assert.equal(judge({ topic: "intervalos", notes: [60, 67] }, [55]), true); assert.equal(judge({ topic: "intervalos", notes: [60, 67] }, [65]), false); assert.equal(judge({ topic: "intervalos", notes: [60, 72] }, [48]), false); assert.equal(judge({ topic: "intervalos", notes: [60, 72] }, [72]), true);
  const ch = { topic: "acordes" as const, notes: [60, 64, 67] }; assert.equal(judge(ch, [76]), null); assert.equal(judge(ch, [76, 55]), true); assert.equal(judge(ch, [63, 67]), false); assert.equal(judge({ topic: "melodia", notes: [60, 62, 60] }, [60, 62]), null); assert.equal(judge({ topic: "melodia", notes: [60, 62, 60] }, [60, 62, 60]), true); assert.equal(judge({ topic: "melodia", notes: [60, 62, 60] }, [60, 62, 64]), false);
});
test("biblioteca de acordes: las formas de siempre aparecen y ninguna pide una cuerda al aire bajo la cejilla", () => {
  const S = (n: string) => chordShapes("acoustic", C(n)).map((l) => { const f = new Array(6).fill("x"); for (const x of l.frets!) f[x.string - 1] = x.fret; return f.join(""); });
  for (const [n, f] of [["C", "x32010"], ["D", "xx0232"], ["E", "022100"], ["F", "133211"], ["G", "320003"], ["A", "x0222"], ["B", "x24442"], ["Bm", "x24432"], ["F#m", "244222"], ["Am", "x02210"], ["Em", "022000"], ["Dm", "xx0231"], ["B7", "x21202"]] as const) assert.ok(S(n).some((x) => x.startsWith(f)), `${n}: ${S(n)}`);
});
