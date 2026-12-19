import { test } from "node:test";
import assert from "node:assert/strict";
import { question, rng, record, heardMatches, TOPICS, type Progress } from "../src/train/oido";
import { compareTake, barText } from "../src/train/compare";

test("oído: preguntas por tema y nivel, siempre con la respuesta entre las opciones", () => {
  const r = rng(7);
  for (const t of TOPICS) for (const level of [1, 2, 3]) for (let k = 0; k < 15; k++) {
    const q = question(t.id, level, {}, r, { progressions: [{ song: "Tula", section: "Coro", chords: ["G", "C", "D", "G", "Em", "C"] }], melodies: [{ song: "XD", notes: [60, 62, 64, 65, 67, 69] }] });
    assert.ok(q.options.includes(q.answer), `${t.id} ${q.answer} en ${q.options}`);
    assert.equal(new Set(q.options).size, q.options.length);
    assert.ok(q.options.length >= 2);
  }
  // Nivel 1 de intervalos: solo los fáciles.
  const easy = new Set(["2.ª mayor", "3.ª mayor", "4.ª justa", "5.ª justa", "Octava"]);
  for (let k = 0; k < 30; k++) assert.ok(easy.has(question("intervalos", 1, {}, r).answer));
  // De tus canciones.
  const pq = question("progresiones", 1, {}, rng(3), { progressions: [{ song: "Tula", section: "Coro", chords: ["G", "C", "D", "G"] }] });
  assert.match(pq.prompt, /Tula/);
});

test("oído: sube de nivel con 8 de 10 y repite lo fallado", () => {
  let p: Progress = {};
  const q = { topic: "acordes" as const, key: "Menor", prompt: "", play: [], options: [], answer: "Menor" };
  let up = false;
  for (let i = 0; i < 10; i++) { const r = record(p, q, i !== 3); p = r.p; up = up || r.levelUp; }
  assert.equal(up, true); assert.equal(p.acordes.level, 2);
  p = record(p, q, false).p;
  assert.ok(p.acordes.misses.Menor > 0);
  // Lo fallado sale más.
  let menor = 0; const r = rng(11);
  for (let i = 0; i < 400; i++) if (question("acordes", 1, { Menor: 6 }, r).answer === "Menor") menor++;
  assert.ok(menor > 260, String(menor));
  assert.equal(heardMatches([59, 60, 60, 62, 64], [60, 62, 64]), true);
  assert.equal(heardMatches([60, 62], [60, 62, 64]), false);
});

test("grábate encima: a tiempo, adelantado, nota equivocada y faltante por compás", () => {
  const exp = [{ t: 0, midi: 60, bar: 0 }, { t: 500, midi: 62, bar: 0 }, { t: 1000, midi: 64, bar: 1 }, { t: 1500, midi: 65, bar: 1 }];
  const got = [{ t: 10, midi: 60 }, { t: 460, midi: 62 }, { t: 1005, midi: 63 }, { t: 1250, midi: 70 }];
  const r = compareTake(exp, got, 120, true);
  assert.equal(r.total, 4); assert.equal(r.hit, 2);
  assert.equal(r.bars[0].meanMs, -15);
  assert.deepEqual(r.bars[1].wrong, [{ want: 64, got: 63 }]);
  assert.equal(r.bars[1].missed, 1); assert.equal(r.bars[1].extra, 1);
  const name = (m: number) => ["Do", "Do#", "Re", "Mib", "Mi", "Fa", "Fa#", "Sol", "Lab", "La", "Sib", "Si"][m % 12];
  assert.equal(barText(r.bars[1], name), "tocaste Mib (va Mi) · faltó 1 nota · 1 de más");
  assert.equal(barText(r.bars[0], name), "bien");
  assert.equal(compareTake(exp, exp.map((e) => ({ t: e.t + 60, midi: e.midi + 12 }))).score, 100);
});
