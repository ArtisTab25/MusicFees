import test from "node:test"; import assert from "node:assert/strict";
import { easier, moveCost, windChoices, windCode } from "../src/modules/aprende/opciones"; import { INSTS, type InstId } from "../src/modules/aprende/digitacion"; import { buildInstrument } from "../src/modules/aprende/vientos";
const cx: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "data" ? new Uint8ClampedArray(4 * 512 * 512) : cx), apply: () => cx, set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => cx }) };
const seq = (l: number[], step = 0.12) => l.map((p, i) => ({ p, t: i * step }));
test("digitaciones alternas conocidas", () => {
  const has = (id: InstId, p: number, re: RegExp) => assert.ok(windChoices(id, p).some((f) => re.test(f.text)), `${id} ${p}: ${windChoices(id, p).map((f) => f.text).join(" | ")}`);
  has("flute", 70, /palanca de si♭/); has("sax_alto", 61, /bis/); has("clarinet", 61, /izquierda 1.*derecha 1/); has("oboe", 65, /derecha 1-3/); has("horn", 58, /pulgar/); has("trumpet", 62, /pistón 3/);
});
test("en lo rápido elige la que menos mueve los dedos, y no toca lo lento ni lo que ya elegiste", () => {
  // Si♭–la en flauta: con la palanca del pulgar el si♭ se toca moviendo un solo dedo.
  const l = seq([69, 70, 72, 70, 69, 70, 69]), m = easier("flute", l); assert.ok(m.size >= 2, `${[...m]}`); const cost = (f: (i: number) => string[]) => l.slice(1).reduce((s, _, i) => s + moveCost("flute", f(i), f(i + 1)), 0), main = (i: number) => windChoices("flute", l[i].p)[0].keys, now = (i: number) => m.get(i)?.split("+") ?? main(i); assert.ok(cost(now) < cost(main), `${cost(now)} < ${cost(main)}`);
  assert.equal(easier("flute", seq([69, 70, 72, 70, 69], 0.6)).size, 0); const c = windCode(windChoices("flute", 70)[0]); assert.ok(!easier("flute", l.map((x) => (x.p === 70 ? { ...x, code: c } : x))).has(1)); assert.equal(easier("flute", seq([69, 70])).size, 0);
  // Trombón: re–fa rápido sin volver a la primera posición si hay otra cerca.
  const t = easier("trombone", seq([57, 65, 57, 65, 57])); for (const [, code] of t) assert.match(code, /^P\d$/);
});
test("cada llave que se propone existe en el modelo 3D", () => {
  for (const id of ["flute", "clarinet", "sax_alto", "oboe", "recorder", "horn", "trumpet", "trombone"] as InstId[]) { const parts = buildInstrument(id, INSTS[id].lo, INSTS[id].hi)!.parts; for (let p = INSTS[id].lo; p <= INSTS[id].hi; p++) for (const f of windChoices(id, p)) for (const k of f.keys) assert.ok(parts.has(k) || /^P\d/.test(k), `${id} ${p} ${k}`); }
});
