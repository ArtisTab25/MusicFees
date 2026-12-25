// Fase 31, primera entrega: voz en comentarios, versiones a color, enlace de práctica, guía hablada y discos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { okVoz, sinVoz, vozRoom } from "../src/compartir/voz";
import { align, beatMarks, diffScores, saySummary } from "../src/compartir/diff";
import { packPract, readPract } from "../src/compartir/enlace";
import { diTeclas, diTrastes, limpia } from "../src/compartir/habla";
import { between, daysTo, fixDiscos, keyDist, progress, review } from "../src/compartir/disco";
import { inside, places, posAt, spansOf } from "../src/compartir/escena";
import { barSvg } from "../src/modules/escenario/frase";
import { applyOp, autoMap, createSong, comments, finishScore } from "../src/score/model";

const beat = (fret: number, dur = 4) => ({ dur, dots: 0, tup: 0, notes: [{ str: 3, fret, pitch: 50 + fret, fx: [] }] });
test("nota de voz: solo audio, con tamaño y duración razonables", () => {
  assert.ok(okVoz({ a: "data:audio/webm;codecs=opus;base64,AAAA", s: 3 })); assert.ok(okVoz({ a: "data:audio/mp4;base64,AAAA==", s: 3 }));
  for (const v of [null, { a: "https://x.com/a.webm", s: 3 }, { a: "data:text/html;base64,AAAA", s: 3 }, { a: 'data:audio/webm;base64,AAAA" onerror="x', s: 3 }, { a: "data:audio/webm;base64,AAAA", s: 99 }, { a: "data:audio/webm;base64," + "A".repeat(300_000), s: 3 }]) assert.equal(okVoz(v), false);
  let s = createSong("blank_gtr", 2); s = applyOp(s, { k: "comment", c: { id: "1", b: 0, text: "Nota de voz", by: "B", at: 1, voz: { a: "data:audio/webm;base64,AAAA", s: 2 } } }); assert.ok(vozRoom(comments(s)) < 900_000); assert.ok(s.notices.includes("base64")); const out = sinVoz(s.notices); assert.ok(!out.includes("base64") && out.includes("Nota de voz"));
});
test("empareja compases aunque se metan o quiten", () => {
  assert.deepEqual(align(["a", "b", "c"], ["a", "x", "b", "c"]).map((r) => r.kind), ["igual", "nuevo", "igual", "igual"]); assert.deepEqual(align(["a", "b", "c"], ["a", "c"]).map((r) => r.kind), ["igual", "quitado", "igual"]);
  assert.deepEqual(align(["a", "b", "c"], ["a", "z", "c"])[1], { a: 1, b: 1, kind: "cambiado" }); assert.deepEqual(align([], ["a"]), [{ a: null, b: 0, kind: "nuevo" }]);
});
test("diferencias entre dos versiones, por pista", () => {
  const put = (s: ReturnType<typeof createSong>, b: number, f: number[]) => applyOp(s, { k: "setVoice", t: 0, b, v: 0, beats: f.map((x) => beat(x)) } as never), mk = () => { let s = createSong("blank_gtr", 4); for (let b = 0; b < 4; b++) s = put(s, b, [b, b, b, b]); finishScore(s); return s; };
  const A = mk(); let B = mk(); assert.equal(saySummary(diffScores(A, B)[0].count), "sin cambios"); B = put(B, 2, [2, 5, 2, 2]); B = applyOp(B, { k: "barIns", at: 1 }); B = applyOp(B, { k: "trackAdd", preset: "bass_finger", name: "Bajo" }); finishScore(B);
  const d = diffScores(A, B); assert.equal(saySummary(d[0].count), "1 nuevo, 1 cambiado"); assert.deepEqual(d[0].rows.find((r) => r.kind === "cambiado"), { a: 2, b: 3, kind: "cambiado" }); assert.equal(d[1].a, null); assert.equal(d[1].name, "Bajo"); assert.deepEqual(beatMarks([2, 5, 2, 2].map((x) => beat(x)) as never, [2, 2, 2, 2].map((x) => beat(x)) as never), [false, true, false, false]);
});
test("enlace de práctica ida y vuelta; lo raro se ignora", () => {
  const p = { a: 4, b: 7, v: 0.7, t: 1, view: "close", orbit: { yaw: -0.5, pitch: 0.25, zoom: 1.4, px: 0, py: 0 } }; assert.deepEqual(readPract(`#/s/x/y?${packPract(p)}`), p); assert.deepEqual(readPract("#/s/x?p=1-4,100,1"), { a: 0, b: 3, v: 1, t: 0 });
  for (const h of ["#/s/x", "#/s/x?p=9-2,70,1", "#/s/x?p=1-4,9999,1", "#/s/x?p=<b>", "#/s/x?p=1-4,70"]) assert.equal(readPract(h), null); assert.equal(readPract("#/s/x?p=1-4,70,1,mala")!.view, undefined);
});
test("la guía dice dedo, cuerda y traste", () => {
  assert.equal(diTrastes([{ string: 4, fret: 5, finger: 2 }], 6), "medio, tercera, traste 5"); assert.equal(diTrastes([{ string: 1, fret: 0 }], 6), "sexta al aire"); assert.equal(diTrastes([{ string: 1, fret: 3, finger: 1 }], 4), "índice, cuarta, traste 3");
  assert.match(diTrastes([{ string: 1, fret: 1, barre: true }, { string: 2, fret: 1, barre: true }, { string: 3, fret: 3, finger: 3 }], 6), /^cejilla en el 1; anular en cuarta 3$/); assert.equal(diTeclas([{ midi: 60, finger: 1, hand: "R" }, { midi: 48, finger: 5, hand: "L" }], (m) => (m === 60 ? "Do" : "Do grave")), "Izquierda: meñique Do grave. Derecha: pulgar Do"); assert.equal(limpia("Fa♯4 + La4 · arco abajo ⊓"), "Fa sostenido4 y La , arco abajo ,".replace("4 y", " y"));
});
test("disco: avance, tonos entre canciones y avisos", () => {
  assert.equal(keyDist("Do mayor", "La menor"), 0); assert.equal(keyDist("Do mayor", "Sol mayor"), 1); assert.equal(keyDist("Do mayor", "Fa♯ mayor"), 6); assert.equal(keyDist("Do mayor", ""), null);
  assert.equal(between({ key: "Do mayor", bpm: 80 }, { key: "Fa♯ mayor", bpm: 140 }), "salto grande de tono, sube mucho el tempo"); const f = [{ key: "Do mayor", bpm: 100, secs: 180 }, { key: "Do mayor", bpm: 101, secs: 180 }, { key: "Do mayor", bpm: 100, secs: 500 }], r = review(f); assert.equal(r.length, 3); assert.match(r[0], /3 canciones seguidas en Do mayor \(de la 1 a la 3\)/);
  const d = fixDiscos([{ id: "x", list: [{ id: "a", title: "A", done: ["letra", "nada", "mezcla"] }, null], todo: [{ text: "" }, { text: "Fotos", done: 1 }], goal: "mañana" }, 7])[0]; assert.equal(d.title, "Disco"); assert.equal(d.goal, ""); assert.equal(d.todo.length, 1); assert.equal(progress(d), 0.5); assert.equal(daysTo("2026-12-30", +new Date("2026-12-25T23:00:00")), 5);
});
test("escena: cada quien en su lugar, la batería atrás, y se enciende cuando suena", () => {
  const p = places([{ pan: 4, vol: 12, drums: false }, { pan: 8, vol: 13, drums: false }, { pan: 8, vol: 12, drums: true }, { pan: 12, vol: 12, drums: false }, { pan: 8, vol: 15, drums: false }]); assert.equal(Math.min(...p.map((x) => x.y)), p[2].y); for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) assert.ok(Math.abs(p[i].x - p[j].x) > 0.15 || Math.abs(p[i].y - p[j].y) > 0.15);
  const s = spansOf([{ t: 0, e: 480 }, { t: 480, e: 960 }, { t: 3840, e: 4000 }]); assert.deepEqual(s, [[0, 960], [3840, 4000]]); assert.ok(inside(s, 500) && !inside(s, 2000) && inside(s, 3900) && !inside(s, 4000)); assert.deepEqual(places([]), []);
});
test("clip: del segundo al compás escrito, con repeticiones", () => { const o = [{ bar: 0, t0: 0, t1: 2 }, { bar: 0, t0: 2, t1: 4 }, { bar: 1, t0: 4, t1: 6 }]; assert.deepEqual(posAt(o, 3), { k: 1, bar: 0, r: 0.5 }); assert.deepEqual(posAt(o, 99), { k: 2, bar: 1, r: 1 }); assert.deepEqual(posAt(o, 0), { k: 0, bar: 0, r: 0 }); });
test("lo que llega de fuera no mete código ni cambios rotos", () => {
  const { svg } = barSvg([{ dur: 4, dots: 0, tup: 0, notes: [{ str: 1, fret: "<img src=x onerror=1>" as never, fx: [] }] }] as never, { view: "tab", tun: [64, 59], drums: false, bass: false }); assert.ok(!svg.includes("<img")); const s = createSong("blank_gtr", 2); s.notices = 'MFAU1:{"0":{"vol":[["a",1],[1,3],[2,null]],"mala":[[0,1]]},"x":{"vol":[[0,1]]}}'; assert.deepEqual(autoMap(s), { 0: { vol: [[1, 3]] } });
});
