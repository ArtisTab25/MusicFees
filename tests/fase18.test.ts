// Fase 18: digitaciones, modelos 3D completos, arcos y aire, partes transpositoras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOp, createSong, finishScore, fromJson, toJson, type Op } from "../src/score/model";
import { bestHarp, BOWED, bowFingering, fingeringOf, harpHole, harpString, INSTS, instOf, slidePositions, valvesOf, type InstId } from "../src/modules/aprende/digitacion";
import { handPiece, isHandPerc } from "../src/modules/aprende/percusion3d";
import { BREATH, clearOps, markOps, planAir, planBow, playerOf, slurs, beatsOf } from "../src/arreglo/articular";
import { chordUp, keyUp, partOf, writeFor } from "../src/export/partes";

const applyOps = (s: ReturnType<typeof createSong>, l: Op[]) => { const r = l.reduce((a, o) => applyOp(a, o), s); finishScore(r); return r; };
test("flauta: notas conocidas", () => {
  assert.deepEqual(new Set(fingeringOf("flute", 62)!.keys), new Set(["T", "L1", "L2", "L3", "R1", "R2", "R3"])); // re4
  assert.deepEqual(new Set(fingeringOf("flute", 74)!.keys), new Set(["T", "L2", "L3", "R1", "R2", "R3"])); // re5: sin índice
  assert.deepEqual(new Set(fingeringOf("flute", 71)!.keys), new Set(["T", "L1", "Eb"])); // si4
  assert.deepEqual(new Set(fingeringOf("flute", 94)!.keys), new Set(["T", "R1", "tD"])); // si♭6: trino de re
});
test("maderas: sax, clarinete y flauta dulce leen en su tono", () => {
  assert.deepEqual(fingeringOf("sax_alto", 58)!.keys, ["L1", "L2", "L3"]); // si♭3 suena = sol4 escrito
  assert.deepEqual(fingeringOf("sax_tenor", 58)!.keys, ["L2"]); // do5 escrito
  assert.deepEqual(new Set(fingeringOf("sax_alto", 65)!.keys), new Set(["O", "L1", "L2", "L3", "R1", "R2", "R3"])); // re5
  assert.deepEqual(fingeringOf("clarinet", 65)!.keys, []); // sol4 escrito: todo abierto
  assert.deepEqual(new Set(fingeringOf("clarinet", 72)!.keys), new Set(["O", "T", "L1", "L2", "L3", "R1", "R2", "R3"])); // re5
  assert.deepEqual(new Set(fingeringOf("recorder", 79)!.keys), new Set(["T", "L1", "L2", "L3"])); // sol5
  assert.equal(fingeringOf("sax_alto", 48), null); assert.ok(fingeringOf("sax_bari", 36)!.keys.includes("a")); // la grave, solo el barítono
});
test("metales: pistones y vara salen de los armónicos", () => {
  const w = (m: number) => valvesOf("trumpet", m - 2)!.join("") || "0"; // m = escrita
  assert.deepEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 76, 77, 79, 84].map(w), ["0", "123", "13", "23", "12", "1", "2", "0", "23", "12", "1", "2", "0", "12", "1", "0", "1", "0", "0"]);
  assert.deepEqual([40, 45, 46, 48, 50, 53, 55, 58, 60, 62, 65, 66, 67, 70].map((p) => slidePositions(p)[0]), [7, 2, 1, 6, 4, 1, 4, 1, 3, 1, 1, 3, 4, 1]);
  assert.deepEqual(valvesOf("tuba", 34), []); assert.deepEqual(valvesOf("tuba", 32), ["1"]); assert.equal(valvesOf("horn", 65)![0], "T");
});
test("armónica y arpa", () => {
  assert.deepEqual(harpHole(60, 0), { hole: 1, blow: true, bend: 0 }); assert.deepEqual(harpHole(62, 0), { hole: 1, blow: false, bend: 0 }); assert.equal(harpHole(69, 0)!.bend, 2); // la4: hoyo 3 aspirado, un tono abajo
  assert.equal(bestHarp([67, 71, 74, 79, 81, 83, 78]), 7); assert.deepEqual(harpString(66, false), { string: 65, alt: 1 }); assert.deepEqual(harpString(66, true), { string: 67, alt: -1 });
});
test("violín: escala de la mayor en primera posición; agudas cambian de posición; dobles cuerdas", () => {
  const r = bowFingering("violin", [69, 71, 73, 74, 76, 78, 80, 81].map((p) => [p])); assert.ok(r.every((x) => x.pos === 2)); assert.deepEqual(r.map((x) => x.notes[0].finger).filter((f) => f), [1, 2, 3, 1, 2, 3]);
  const hi = bowFingering("violin", [[88], [90], [91]]); assert.ok(hi[0].pos > 5); for (const x of hi) assert.equal(x.notes[0].midi, BOWED.violin[x.notes[0].string] + x.notes[0].semi);
  const d = bowFingering("violin", [[62, 71]])[0]; assert.equal(d.notes.length, 2); assert.equal(Math.abs(d.notes[0].string - d.notes[1].string), 1);
  assert.equal(bowFingering("violin", [[40]])[0].notes.length, 0); assert.equal(bowFingering("violin", [[71], [40], [73]])[2].notes.length, 1);
  const c = bowFingering("cello", [[48], [50], [52], [53]]); assert.ok(c.every((x) => x.notes.length === 1));
});
test("qué instrumento es cada sonido", () => {
  assert.equal(instOf(73), "flute"); assert.equal(instOf(48, [60, 70], 1), "violin"); assert.equal(instOf(48, [40, 60, 70], 4), null); assert.equal(instOf(0), null);
  assert.ok(isHandPerc([60, 63, 64])); assert.ok(!isHandPerc([36, 38, 42, 56])); assert.equal(handPiece(63), "conga");
});
test("cada llave de las tablas existe en su modelo 3D", async () => {
  const ctx: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "data" ? new Uint8ClampedArray(4 * 512 * 512) : ctx), apply: () => ctx, set: () => true });
  (globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const { buildInstrument } = await import("../src/modules/aprende/vientos");
  for (const id of Object.keys(INSTS) as InstId[]) {
    if (INSTS[id].family === "bowed") continue; const { lo, hi } = INSTS[id], m = buildInstrument(id, lo, hi)!; assert.ok(m, id);
    let miss = 0; for (let p = lo; p <= hi; p++) { const f = id === "harp" ? { keys: [`N${harpString(p, false).string}`] } : fingeringOf(id, p); if (!f) { miss++; continue; } for (const k of f.keys) assert.ok(m.parts.has(k) || ["blow", "draw", "push", "pull"].includes(k), `${id} ${p}: falta ${k}`); }
    assert.ok(miss <= (id === "trombone" || id === "harmonica" ? 16 : id === "accordion_btn" ? 13 : 1), `${id}: ${miss} notas sin digitar`);
  }
});

const melody = (preset: string, bars: [number, number][][], tempo = 90) => {
  let s = createSong("blank_gtr", bars.length); s = applyOps(s, [{ k: "trackAdd", preset, name: preset } as Op, { k: "barProp", b: 0, prop: "tempo", val: tempo } as Op]);
  return applyOps(s, bars.map((l, b): Op => ({ k: "setVoice", t: 1, b, v: 0, beats: l.map(([p, dur]) => ({ dur, dots: 0, tup: 0, notes: p ? [{ pitch: p, fx: [] }] : [] })) } as unknown as Op)));
};
test("arcos: cada compás empieza hacia abajo y la anacrusa hacia arriba", () => {
  const s = melody("violin", [[[0, 2], [0, 4], [67, 4]], [[72, 4], [74, 4], [76, 4]].concat([[77, 4]]) as [number, number][], [[76, 2], [74, 4], [72, 4]], [[71, 2], [72, 2]]]);
  assert.equal(playerOf(s.tracks[1])!.how, "arco"); const p = planBow(s, 1, 0, 3, "marcado", true), at = (b: number, i: number) => p.marks.find((m) => m.b === b && m.i === i && m.kind !== "ligar")?.kind;
  assert.equal(at(0, 2), "arriba"); assert.equal(at(1, 0), "abajo"); assert.equal(at(2, 0), "abajo"); assert.equal(at(3, 0), "abajo");
  assert.ok(p.marks.some((m) => m.kind === "ligar" && m.b === 2)); // tres pasadas: liga dos para volver a caer abajo
});
test("ligaduras: por grado dentro del tiempo, nunca sobre nota repetida; se escriben, viajan y se quitan", () => {
  let s = melody("violin", [[[72, 8], [74, 8], [76, 8], [77, 8], [79, 8], [79, 8], [72, 8], [84, 8]]]); const sl = slurs(s, beatsOf(s, 1, 0, 0), "mixto", 90); assert.deepEqual(sl.map((m) => m.i), [0, 2]);
  s = applyOps(s, markOps(1, sl)); const n = (x: typeof s) => x.tracks[1].staves[0].bars[0].voices[0].beats.map((b) => !!b.notes[0].slurDestination); assert.deepEqual(n(s).slice(0, 4), [true, false, true, false]);
  assert.deepEqual(n(fromJson(toJson(s))), n(s)); const cut = applyOps(s, [{ k: "delBeat", t: 1, b: 0, v: 0, i: 1 } as unknown as Op]); assert.equal(n(cut)[0], false); fromJson(toJson(cut));
  s = applyOps(s, clearOps(s, 1, 0, 0)); assert.ok(n(s).every((x) => !x));
});
test("aire: respira tras la nota larga, no tapa textos y avisa si no hay dónde", () => {
  const long: [number, number][][] = Array.from({ length: 8 }, (_, b) => (b % 4 === 3 ? [[72, 1]] : [[72, 4], [74, 4], [76, 4], [74, 4]])); let s = melody("trumpet", long, 80);
  const p = planAir(s, 1, 0, 7, "trumpet", "mixto"), br = p.marks.filter((m) => m.kind === "aire"); assert.ok(br.some((m) => m.b === 4 && m.i === 0), JSON.stringify(br)); assert.ok(p.longest <= 8 * 1.15);
  s = applyOps(s, markOps(1, p.marks)); assert.equal(s.tracks[1].staves[0].bars[4].voices[0].beats[0].text, BREATH);
  const run = melody("tuba", Array.from({ length: 6 }, () => Array.from({ length: 16 }, (_, i) => [40 + (i % 5), 16] as [number, number]))); const q = planAir(run, 1, 0, 5, "tuba", "marcado"); assert.ok(q.marks.some((m) => m.kind === "aire"));
});
test("partes transpositoras: cambia lo escrito, no lo que suena", () => {
  const s0 = melody("sax_alto", [[[60, 4], [64, 4], [67, 4], [72, 4]]]), s = fromJson(toJson(s0)), tr = s.tracks[1], w = partOf(tr).write; assert.equal(w, 9);
  const before = tr.staves[0].bars[0].voices[0].beats.map((b) => b.notes[0].realValue); writeFor(tr, w); assert.deepEqual(tr.staves[0].bars[0].voices[0].beats.map((b) => b.notes[0].realValue), before);
  assert.equal(tr.staves[0].bars[0].voices[0].beats[0].notes[0].displayValue, 69); assert.equal(Number(tr.staves[0].bars[0].keySignature), 3);
  assert.equal(keyUp(0, 2), 2); assert.equal(keyUp(-2, 2), 0); assert.equal(keyUp(3, 9), 6); assert.equal(keyUp(-3, 7), -2); assert.equal(chordUp("Am7/G", 2), "Bm7/A"); assert.equal(chordUp("F", 2, true), "G"); assert.equal(partOf(s.tracks[0]).write, 12);
});
