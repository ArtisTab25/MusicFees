// Instrumentos de la versión 3.1: acordeones, oboe, fagot, charcheta, cuerdas de aquí y percusión elegida a mano.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestTone, PULL, PUSH, squeeze } from "../src/modules/aprende/acordeon";
import { fingeringOf, INSTS, instOf, valvesOf } from "../src/modules/aprende/digitacion";
import { isLow, SOLO, soloOf, type SoloId } from "../src/modules/aprende/percusion3d";
import { LUTHS, luthBody, type LuthId } from "../src/modules/aprende/cuerdas3d";
import { PRESETS, TUNINGS } from "../src/score/instruments";

const ctx: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "data" ? new Uint8ClampedArray(4 * 512 * 512) : ctx), apply: () => ctx, set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
test("acordeón de botones: cada botón da de verdad la nota pedida y el fuelle cambia poco", () => {
  assert.deepEqual(PUSH.map((r) => r.length), [10, 11, 10]); assert.deepEqual(PULL.map((r) => r.length), [10, 11, 10]);
  const esc = [65, 67, 69, 70, 72, 74, 76, 77].map((p) => [p]); // fa mayor
  for (const s of [0, 2, -1, 4]) { const l = squeeze(esc.map(([p]) => [p + s]), s); l.forEach((x, i) => { assert.equal(x.missing, 0); assert.equal((x.push ? PUSH : PULL)[x.btns[0].row - 1][x.btns[0].col - 1], esc[i][0]); }); }
  assert.equal(bestTone(esc), 0); const d = squeeze([[65, 69, 72]], 0)[0]; assert.equal(d.btns.length, 3); assert.ok(d.push); // fa mayor, cerrando
  assert.equal(squeeze([[30]], 0)[0].missing, 1); assert.deepEqual(squeeze([], 0), []);
});
test("oboe, corno inglés y fagot", () => {
  const S = (l: string[]) => new Set(l);
  assert.deepEqual(S(fingeringOf("oboe", 67)!.keys), S(["L1", "L2", "L3"])); assert.deepEqual(S(fingeringOf("oboe", 60)!.keys), S(["L1", "L2", "L3", "R1", "R2", "R3", "C"]));
  assert.deepEqual(S(fingeringOf("oboe", 74)!.keys), S(["L½", "L2", "L3", "R1", "R2", "R3"])); assert.deepEqual(S(fingeringOf("oboe", 81)!.keys), S(["II", "L1", "L2"])); assert.deepEqual(S(fingeringOf("oboe", 79)!.keys), S(["I", "L1", "L2", "L3"]));
  assert.deepEqual(fingeringOf("english_horn", 60)!.keys, fingeringOf("oboe", 67)!.keys); // do suena, sol escrito
  assert.deepEqual(S(fingeringOf("bassoon", 48)!.keys), S(["W", "L1", "L2", "L3"])); assert.deepEqual(S(fingeringOf("bassoon", 41)!.keys), S(["W", "L1", "L2", "L3", "R1", "R2", "R3", "F"])); assert.deepEqual(S(fingeringOf("bassoon", 55)!.keys), S(["W", "L½", "L2", "L3", "R1", "R2", "R3", "lEb"]));
  for (const id of ["oboe", "english_horn", "bassoon"] as const) for (let p = INSTS[id].lo; p <= INSTS[id].hi; p++) assert.doesNotMatch(fingeringOf(id, p)!.text, /undefined|\bt[A-Z]|½$/, `${id} ${p}`);
});
test("el nombre de la pista distingue instrumentos que comparten sonido", () => {
  assert.equal(instOf(60, [], 1, "Charcheta 1"), "charcheta"); assert.equal(instOf(60, [], 1, "Corno"), "horn"); assert.equal(instOf(58, [], 1, "Sousafón"), "sousaphone"); assert.equal(instOf(21, [], 1, "Acordeón de botones"), "accordion_btn"); assert.equal(instOf(21, [], 1, "Acordeón"), "accordion"); assert.equal(instOf(73, [], 1, "Charcheta"), "flute");
  assert.deepEqual(valvesOf("charcheta", 63), []); assert.deepEqual(valvesOf("charcheta", 61), ["1"]); // mi♭ y re♭ que suenan
  assert.equal(soloOf("Cajón"), "cajon"); assert.equal(soloOf("Tablas"), "tabla"); assert.equal(soloOf("Tablatura"), null); assert.equal(soloOf("Batería"), null);
});
test("percusión y cuerdas: cada modelo se arma y tiene de dónde salir", () => {
  for (const id of Object.keys(SOLO) as SoloId[]) { const m = SOLO[id].make(); assert.ok(m.obj.children.length, id); assert.ok(isLow(id, 36)); assert.ok(!isLow(id, 42)); }
  for (const id of Object.keys(LUTHS) as LuthId[]) { const L = 12, x0 = L * (1 - 2 ** (-LUTHS[id].join / 12)), b = luthBody(id, x0, L, [-0.7, 0.7]); assert.ok(b.group.children.length > 4, id); assert.ok(x0 + LUTHS[id].len * L > L + 0.5, `${id}: el puente cae dentro del cuerpo`); }
  for (const [id, t] of [["jarana", "jarana"], ["tres", "tres"], ["cuatro", "cuatro"], ["cuatropr", "cuatroPR"], ["charango", "charango"]]) assert.deepEqual(PRESETS.find((p) => p.id === id)!.tuning, TUNINGS[t].strings);
});
