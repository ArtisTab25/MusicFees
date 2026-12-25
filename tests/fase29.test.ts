// Fase 29: escenario animado (hoja que se desliza) y pedales/control MIDI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { glideAt, place, rows, sectionJump, upcoming } from "../src/modules/escenario/desliza";
import { assign, fixMaps, mapFor, Presses, readMidi, trigName, usesMidi, LONG } from "../src/modules/escenario/pedales";

const bar = (i: number, y: number, si = 0, bi = i) => ({ t0: i * 1000, t1: (i + 1) * 1000, y, si, bi });
test("la hoja baja pareja, sin saltos ni regresos, mientras los renglones siguen hacia abajo", () => {
  const r = rows([0, 1, 2, 3, 4, 5, 6, 7].map((i) => bar(i, Math.floor(i / 2) * 80))); assert.equal(r.length, 4);
  let prev = glideAt(r, 0, 500); assert.equal(prev, 0);
  for (let t = 0; t <= 6000; t += 16) { const y = glideAt(r, t, 500); assert.ok(y >= prev && y - prev < 2, `t=${t}`); prev = y; }
  assert.equal(glideAt(r, 2000, 500), 80); assert.equal(glideAt(r, 9999, 500), 240); assert.equal(glideAt([], 5, 5), 0);
});
test("en una repetición espera y brinca al final, llegando a tiempo", () => {
  const r = rows([bar(0, 0), bar(1, 200), bar(2, 0)]);
  assert.equal(glideAt(r, 1100, 500), 200); assert.ok(glideAt(r, 1900, 500) < 100); assert.ok(glideAt(r, 1999.9, 500) < 1); assert.equal(glideAt(r, 2000, 500), 0);
  const far = rows([bar(0, 0), bar(1, 900)]); assert.equal(glideAt(far, 300, 500), 0, "un salto lejano no arrastra la hoja");
});
const seq = [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [1, 0], [1, 1], [1, 2], [2, 0]].map(([si, bi]) => ({ si, bi }));
test("anuncia la sección que viene, también cuando se repite", () => {
  assert.deepEqual(upcoming(seq, 0), { si: 1, bars: 1 }); assert.deepEqual(upcoming(seq, 1), { si: 1, bars: 0 }); assert.equal(upcoming(seq, 2), null);
  assert.deepEqual(upcoming(seq, 4), { si: 1, bars: 0 }); assert.deepEqual(upcoming(seq, 7), { si: 2, bars: 0 }); assert.equal(upcoming(seq, 8), null);
  assert.deepEqual(place(seq, 6), { n: 2, of: 3 });
});
test("saltos de sección: adelante a la próxima; atrás, primero al inicio de la que suena", () => {
  assert.equal(sectionJump(seq, 0, 1), 2); assert.equal(sectionJump(seq, 3, 1), 5); assert.equal(sectionJump(seq, 8, 1), null);
  assert.equal(sectionJump(seq, 4, -1), 2); assert.equal(sectionJump(seq, 2, -1), 0); assert.equal(sectionJump(seq, 0, -1), 0);
});
test("lee los mensajes MIDI de un pedal", () => {
  assert.deepEqual(readMidi([0xb0, 64, 127]), { id: "cc:64", down: true, hold: true }); assert.equal(readMidi([0xb5, 64, 0])!.down, false);
  assert.deepEqual(readMidi([0x92, 36, 100]), { id: "note:36", down: true, hold: true }); assert.equal(readMidi([0x90, 36, 0])!.down, false);
  assert.deepEqual(readMidi([0xc0, 2]), { id: "pc:2", down: true, hold: false }); assert.equal(readMidi([0xf8]), null); assert.equal(readMidi([0xb0, 123, 0]), null);
});
test("el mapa del repertorio manda sobre el general, y conserva el pedal ya aprendido", () => {
  let m = fixMaps(undefined, { next: "F7", prev: "F8" }); assert.equal(mapFor(m)["key:F7"], "next"); assert.equal(mapFor(m)["key:F8"], "prev"); assert.equal(usesMidi(m), false);
  m = assign(m, null, "cc:64", "play"); m = assign(m, "rep-1", "cc:64", "secNext"); m = assign(m, "rep-1", "key:PageDown", "songNext");
  assert.equal(mapFor(m, "rep-1")["cc:64"], "secNext"); assert.equal(mapFor(m, "rep-2")["cc:64"], "play"); assert.equal(mapFor(m, "rep-1")["key:PageDown"], "songNext"); assert.equal(mapFor(m)["key:PageDown"], "next");
  m = assign(m, "rep-1", "cc:64", null); assert.equal(mapFor(m, "rep-1")["cc:64"], "play"); assert.equal(usesMidi(m), true);
  const bad = fixMaps({ all: { "cc:1": "borrar", "x:1": "next", "cc:2": "prev" }, sets: null }); assert.deepEqual(bad, { all: { "cc:2": "prev" }, sets: {} });
  assert.equal(usesMidi(fixMaps({ all: {}, sets: { a: { "cc:1": "next" } } }), "b"), false); assert.equal(trigName("cc:64*"), "pedal de sustain, pisada larga");
});
test("pisada corta y larga; sin larga asignada responde al pisar", async () => {
  const got: string[] = [], p = new Presses((id) => id === "cc:1", (id) => got.push(id)), s = (id: string, down: boolean) => p.feed({ id, down, hold: true });
  s("cc:2", true); assert.deepEqual(got, ["cc:2"]); s("cc:2", true); s("cc:2", false); assert.equal(got.length, 1, "un control que repite no dispara dos veces");
  s("cc:1", true); assert.equal(got.length, 1); s("cc:1", false); assert.equal(got[1], "cc:1");
  s("cc:1", true); await new Promise((r) => setTimeout(r, LONG + 60)); assert.equal(got[2], "cc:1*"); s("cc:1", false); assert.equal(got.length, 3);
});
