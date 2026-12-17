import { test } from "node:test";
import assert from "node:assert/strict";
import { fingerFrets, fingerKeys } from "../src/modules/aprende/fingers";

const fs = (ev: { finger: number }[]) => ev.map((n) => n.finger);
test("aprende: dedos de acordes conocidos", () => {
  // Do mayor abierto (cuerda 1 = grave): 5.ª traste 3, 4.ª traste 2, 2.ª traste 1, al aire 3.ª y 1.ª
  const C = [{ string: 2, fret: 3 }, { string: 3, fret: 2 }, { string: 4, fret: 0 }, { string: 5, fret: 1 }, { string: 6, fret: 0 }];
  assert.deepEqual(fs(fingerFrets([C])[0]), [3, 2, 0, 1, 0]);
  // Fa con cejilla en el traste 1
  const F = [{ string: 1, fret: 1 }, { string: 2, fret: 3 }, { string: 3, fret: 3 }, { string: 4, fret: 2 }, { string: 5, fret: 1 }, { string: 6, fret: 1 }];
  const f = fingerFrets([F])[0];
  assert.deepEqual(fs(f), [1, 3, 4, 2, 1, 1]);
  assert.ok(f[0].barre && f[5].barre);
});
test("aprende: escala en una posición sin saltar", () => {
  // Pentatónica de La en el traste 5: la mano se queda con el índice en el 5.
  const notes = [[6, 5], [6, 8], [5, 5], [5, 7], [4, 5], [4, 7], [3, 5], [3, 7]].map(([s, f]) => [{ string: 7 - s, fret: f }]);
  const r = fingerFrets(notes).map((e) => e[0].finger);
  assert.deepEqual(r, [1, 4, 1, 3, 1, 3, 1, 3]);
});
test("aprende: dedos de piano", () => {
  const C = [{ midi: 60, hand: "R" as const }, { midi: 64, hand: "R" as const }, { midi: 67, hand: "R" as const }];
  assert.deepEqual(fingerKeys([C])[0].map((n) => n.finger), [1, 3, 5]);
  const scale = [60, 62, 64, 65, 67].map((m) => [{ midi: m, hand: "R" as const }]);
  assert.deepEqual(fingerKeys(scale).map((e) => e[0].finger), [1, 2, 3, 4, 5]);
  const lh = [{ midi: 48, hand: "L" as const }, { midi: 52, hand: "L" as const }, { midi: 55, hand: "L" as const }];
  assert.deepEqual(fingerKeys([lh])[0].map((n) => n.finger), [5, 3, 1]);
});
