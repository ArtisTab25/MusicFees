import test from "node:test"; import assert from "node:assert/strict";
import { acomoda, barra, poner, usar, type Usos } from "../src/ui/usos";
const DIA = 864e5, IDS = ["a", "b", "c", "d", "e", "f", "g", "h"];
test("tu barra: siempre seis, válidas y sin repetir", () => {
  const all = [..."abcdefgh"], base = [..."abcdef"];
  assert.deepEqual(barra(undefined, all, base), base); assert.deepEqual(barra(["h", "h", "zzz", 3], all, base), ["h", "a", "b", "c", "d", "e"]); assert.equal(barra([..."hgfedcba"], all, base).length, 6);
  assert.deepEqual(poner(base, 0, "h"), [..."hbcdef"]); assert.deepEqual(poner(base, 0, "c"), [..."cbadef"]); assert.deepEqual(poner(base, 2, "c"), base);
});
test("Inicio: no acomoda sin de dónde aprender; lo usado sube y nada se pierde", () => {
  const u: Usos = {}, t = 1e12; for (let i = 0; i < 5; i++) usar(u, "g", t); assert.equal(acomoda(IDS, u, t), null);
  usar(u, "c", t); usar(u, "c", t); const r = acomoda(IDS, u, t)!; assert.deepEqual(r.top, ["g", "c", "a", "b", "d"]); assert.deepEqual([...r.top, ...r.rest].sort(), IDS);
});
test("Inicio: lo de ahora pesa más que lo de hace meses", () => {
  const u: Usos = {}, t = 1e12; for (let i = 0; i < 30; i++) usar(u, "h", t); for (let i = 0; i < 7; i++) usar(u, "b", t + 60 * DIA); assert.equal(acomoda(IDS, u, t + 60 * DIA)!.top[0], "b");
});
