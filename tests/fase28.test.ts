// Fase 28: practicar (diario, práctica del día y retos).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addSpeed, addTime, dayOf, fixDiary, gap, mastered, weeks, type Diary } from "../src/diario/diario";
import { buildRoutine, densest, speedFor, weakTopic } from "../src/diario/rutina";
import { ask, BASIC, goodLines, hit, judge, NAMES, start, WIDE } from "../src/diario/retos";
import { addPassage, practiced, type Passage } from "../src/practice/passages";

const T = new Date(2026, 11, 25, 12).getTime(), D = 864e5; // viernes
test("diario: suma por día, actividad y canción, y junta por semanas de lunes a domingo", () => {
  let d: Diary = {}; d = addTime(d, dayOf(T), "pasajes", 300, "a"); d = addTime(d, dayOf(T), "pasajes", 60, "a"); d = addTime(d, dayOf(T - 4 * D), "oido", 120); d = addTime(d, dayOf(T - 5 * D), "ritmo", 600); d = addSpeed(addSpeed(d, dayOf(T), "a", 0.9), dayOf(T), "a", 0.7);
  assert.equal(d["2026-12-25"].s!.a, 360); assert.equal(d["2026-12-25"].v!.a, 0.9); const w = weeks(d, T, 3); assert.equal(w.length, 3); assert.equal(w[2].from, "2026-12-21"); assert.equal(w[2].mins, 8); assert.equal(w[2].days, 2); assert.equal(w[1].mins, 10, "el domingo cae en la anterior"); assert.deepEqual(w[2].acts.map((x) => x.act), ["pasajes", "oido"]);
});
test("diario: las pausas largas no cuentan y lo dañado se descarta", () => { assert.equal(gap(5000), 5); assert.equal(gap(60_000), 0); assert.equal(gap(-5), 0); assert.deepEqual(fixDiary({ x: 1, "2026-01-01": { a: { oido: 5, ritmo: "z", tomas: NaN } }, "2026-01-02": null }), { "2026-01-01": { a: { oido: 5 } } }); assert.deepEqual(fixDiary([1]), {}); });
test("diario: el cambio de horario no brinca una semana", () => { const w = weeks({}, new Date(2026, 3, 8, 1).getTime(), 8).map((x) => x.from); assert.equal(new Set(w).size, 8); for (const f of w) assert.equal(new Date(`${f}T12:00`).getDay(), 1); });
const P = (o: Partial<Passage>): Passage => ({ id: "x", from: 0, to: 1, track: 0, note: "", t: T - 9 * D, reps: 0, ok: 0, ...o });
test("pasajes: dominado pide velocidad completa y tres limpias", () => {
  let l = addPassage([], { from: 2, to: 3, track: 0 }, T); const id = l[0].id; for (const v of [0.8, 0.9, 1]) l = practiced(l, id, true, T, v); assert.equal(l[0].best, 1); assert.ok(mastered(l[0])); assert.ok(!mastered({ reps: 9, ok: 3, best: 1 })); assert.ok(!mastered({ reps: 3, ok: 3, best: 0.9 })); assert.ok(!mastered({ reps: 3, ok: 3 })); assert.equal(practiced(l, id, false, T, 1)[0].best, 1); assert.equal(speedFor(P({ best: 0.8 })), 0.75); assert.equal(speedFor(P({})), 0.7);
});
test("rutina: dura lo pedido, pone lo flojo y deja lo dominado para después de una semana", () => {
  const song = (id: string, p: Partial<Passage>) => ({ song: id, title: id, p: P({ id, ...p }) }), mal = song("Mal", { reps: 5, ok: 1, last: T - D }), bien = song("Bien", { reps: 5, ok: 5, best: 1, last: T - D }), viejo = song("Viejo", { reps: 5, ok: 5, best: 1, last: T - 10 * D }), open = { song: "z", title: "Z", track: 0, dense: { from: 4, to: 7 } };
  for (const m of [5, 15, 30]) for (const ps of [[], [mal], [mal, bien, viejo]]) for (const o of [open, null]) { const r = buildRoutine({ passages: ps, open: o, oido: {} }, m, T), s = r.reduce((a, x) => a + x.secs, 0); assert.ok(Math.abs(s - m * 60) <= 90, `${m} min → ${s} s`); assert.ok(r.every((x) => x.secs >= 60)); }
  const r = buildRoutine({ passages: [bien, mal, viejo], open, oido: {} }, 15, T); assert.deepEqual(r.filter((x) => x.kind === "pasaje").map((x) => x.song), ["Mal", "Viejo"]); assert.deepEqual(r.map((x) => x.kind), ["ritmo", "pasaje", "pasaje", "oido", "corrido"]);
  assert.equal(buildRoutine({ passages: [], open, oido: {} }, 15, T).find((x) => x.kind === "pasaje")!.from, 4, "sin pasajes, el tramo más cargado"); assert.ok(!buildRoutine({ passages: [], open: null, oido: {} }, 15, T).some((x) => x.kind === "pasaje"));
  assert.equal(weakTopic({ ritmo: { level: 1, recent: [false, false, false, true], misses: {}, total: 4, ok: 1 } }), "ritmo"); assert.deepEqual(densest([1, 1, 9, 9, 1, 1], [2, 2, 2, 2, 2, 2], 2), { from: 2, to: 3 }); assert.equal(densest([0, 0], [2, 2]), null);
});
test("retos: puntos con racha, y siempre hay dónde tocar la nota pedida", () => {
  let r = start(); for (let i = 0; i < 3; i++) r = hit(r, true); assert.equal(r.pts, 36); r = hit(r, false); assert.equal(r.streak, 0); assert.equal(r.best, 3); assert.equal(hit(start(), true, 0.7).pts, 7);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (const tun of [[64, 59, 55, 50, 45, 40], [43, 38, 33, 28], [69, 64, 60, 67]]) for (let k = 0; k < 400; k++) { const a = ask(tun, rnd, k % 12, [{ s: 1, f: 3 }, { s: 0, f: 14 }], k % 12); assert.ok(a.at.length); for (const q of a.at) { assert.equal((tun[q.s] + q.f) % 12, a.pc); assert.ok(q.f >= a.from && q.f < a.from + WIDE); } } assert.equal(NAMES.length, 12);
});
test("reto de ritmo: el retraso parejo se perdona, lo disparejo y lo que sobra no", () => {
  const at = [0, 1, 1.5, 2, 3], ms = 700, ex = at.map((a) => a * ms); assert.equal(judge(at, ex.map((t) => t + 90), ms).part, 1); assert.ok(!judge(at, ex.map((t, i) => t + (i % 2 ? 260 : -60)), ms).ok); assert.ok(!judge(at, [0, 700], ms).ok); assert.ok(judge(at, [...ex, 2400], ms).part < 1); assert.equal(judge(at, [], ms).part, 0);
  const l = goodLines([{ at: [0, 1, 2, 3], beats: 4, from: "a" }, { at: [0, 0.5, 1], beats: 4, from: "b" }, { at: [0, 0.5, 1], beats: 4, from: "c" }, { at: [], beats: 4, from: "d" }]); assert.deepEqual(l.map((x) => x.from), ["b"]); assert.equal(goodLines(BASIC).length, BASIC.length);
});
