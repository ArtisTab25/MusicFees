// Fase 30: cambios dibujados, cuarto y su guardado en la canción.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draw, fixPts, LAW, ramps, shiftPts, thin, timeline, valueAt, type Pt } from "../src/sonido/cambios";
import { bandSeats, roleOf, seatText, spread, toSeat, toSpot } from "../src/sonido/cuarto";
import { applyOp, autoMap, createSong } from "../src/score/model";
import { validOps } from "../src/collab/guard";

test("valor entre puntos, y afuera se queda en la orilla", () => { const p: Pt[] = [[1, 0], [3, 10]]; assert.equal(valueAt(p, 0), 0); assert.equal(valueAt(p, 2), 5); assert.equal(valueAt(p, 9), 10); assert.equal(valueAt([], 1), 0); });
test("lo que llega roto se limpia", () => { assert.deepEqual(fixPts([[2, 99], [1, -4], ["x", 1], null, [NaN, 1], [50, 5]], 8), [[1, 0], [2, 10]]); assert.deepEqual(fixPts("no"), []); });
test("un trazo cambia solo su tramo", () => {
  const p = draw([], Array.from({ length: 60 }, (_, i): Pt => [2 + i / 30, 5]), 10, 8); assert.equal(valueAt(p, 1), 10); assert.equal(valueAt(p, 3), 5); assert.equal(valueAt(p, 6), 10); assert.ok(p.length <= 6, `${p.length}`);
  const q = draw(p, [[3, 0], [3.5, 0]], 10, 8); assert.equal(valueAt(q, 2.5), 5); assert.equal(valueAt(q, 3.2), 0); assert.equal(valueAt(q, 6), 10);
});
test("quitar puntos de más no cambia la forma", () => { const p = Array.from({ length: 400 }, (_, i): Pt => [i / 50, 5 + 4 * Math.sin(i / 50)]), t = thin(p, 0.1); assert.ok(t.length < 40); for (const [x, y] of p) assert.ok(Math.abs(valueAt(t, x) - y) < 0.11); });
test("los compases que entran o salen empujan los cambios", () => { const p: Pt[] = [[0, 1], [2, 5], [3.5, 9]]; assert.deepEqual(shiftPts(p, 2, 1), [[0, 1], [3, 5], [4.5, 9]]); assert.deepEqual(shiftPts(p, 2, -1), [[0, 1], [2.5, 9]]); });
test("con repeticiones, cada vuelta repite sus cambios y el brinco no truena", () => {
  const tl = timeline([[0, 0], [1, 10]], [{ bar: 0, t0: 0, t1: 2 }, { bar: 0, t0: 2, t1: 4 }]); assert.equal(valueAt(tl, 1), 5); assert.equal(valueAt(tl, 1.999) > 9.9, true); assert.ok(valueAt(tl, 2.05) < 0.6); assert.ok(valueAt(tl, 3) > 4.8 && valueAt(tl, 3) < 5.2); for (let i = 1; i < tl.length; i++) assert.ok(tl[i][0] > tl[i - 1][0]);
});
test("las rectas programadas siguen la curva real", () => { const tl: Pt[] = [[0, 0], [4, 10]], r = ramps(tl, LAW.filter, 1); assert.equal(r[0][0], 1); for (let t = 1; t < 4; t += 0.033) { const a = valueAt(r, t), b = LAW.filter(valueAt(tl, t)); assert.ok(Math.abs(a / b - 1) < 0.02); } });
test("el paneo reparte sin perder fuerza, con el centro intacto", () => { assert.ok(Math.abs(LAW.panL(5) - 1) < 1e-9); for (let v = 0; v <= 10; v++) assert.ok(Math.abs(LAW.panL(v) ** 2 + LAW.panR(v) ** 2 - 2) < 1e-9); });
test("lugar en el cuarto ida y vuelta, y en palabras", () => { for (const vol of [0, 7, 16]) for (const pan of [0, 8, 13]) { const s = toSpot({ vol, pan }); assert.deepEqual(toSeat(s.x, s.y), { vol, pan }); } assert.equal(seatText({ vol: 12, pan: 8 }), "volumen 12 de 16, al centro"); assert.match(seatText({ vol: 0, pan: 0 }), /silencio, todo a la izquierda/); });
test("acomodo de banda: base y voz al centro, guitarras a los lados", () => { const r = [roleOf(27, false, "Guitarra"), roleOf(30, false, "Guitarra 2"), roleOf(33, false, "Bajo"), roleOf(0, true, "Batería"), roleOf(0, true, "Congas"), roleOf(73, false, "Voz")]; assert.deepEqual(r, ["guitar", "guitar", "bass", "drums", "perc", "voice"]); const s = bandSeats(r); assert.ok(s[0].pan < 8 && s[1].pan > 8 && s[2].pan === 8 && s[3].pan === 8 && s[5].vol >= Math.max(...s.map((x) => x.vol))); });
test("las fichas encimadas se separan", () => { const q = spread(Array.from({ length: 8 }, () => ({ x: 0.5, y: 0.6 })), 350, 380, 60); for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) assert.ok(Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y) > 50); });
test("se guarda en la canción, sigue a su pista y pasa la revisión del dúo", () => {
  let s = createSong("blank_gtr", 6, "x"); const op = { k: "auto", t: 0, lane: "vol", pts: [[4, 2], [1, 30]] } as never; assert.ok(validOps([op])); s = applyOp(s, op); assert.deepEqual(autoMap(s)[0].vol, [[1, 10], [4, 2]]); s = applyOp(s, { k: "barDel", at: 0 }); assert.deepEqual(autoMap(s)[0].vol, [[0, 10], [3, 2]]); s = applyOp(s, { k: "trackDup", t: 0 } as never); assert.deepEqual(autoMap(s)[1].vol, autoMap(s)[0].vol); s = applyOp(s, { k: "auto", t: 0, lane: "nada", pts: [] } as never); s = applyOp(s, { k: "auto", t: 0, lane: "vol", pts: null }); assert.equal(autoMap(s)[0], undefined); assert.ok(autoMap(s)[1]);
});
