import { test } from "node:test";
import assert from "node:assert/strict";
import { barCount, barsOf, chartFromSong, chordsIn, meterAt, parseChart, parseChord, route, SAMPLE } from "../src/modules/escenario/chart";
import { bassShapes, guitarShapes, pianoShapes } from "../src/modules/escenario/shapes";
import { fromFile, toFile } from "../src/modules/escenario/store";

test("escenario: el ejemplo se lee sin errores", () => {
  const c = parseChart(SAMPLE);
  assert.deepEqual(c.errors, []);
  assert.equal(c.meta.title, "Cumbia de ejemplo");
  assert.equal(c.meta.tempo, 96);
  assert.deepEqual(c.sections.map((s) => s.name), ["IN", "A", "Puente", "Final"]);
  assert.equal(c.sections[0].notes.length, 1);
});

test("escenario: barras, repeticiones, casillas, multicompás y marcas", () => {
  const c = parseChart(`[A] ||: G / D7 / | % | 1. C :|| 2. D7 G || r16 "Marimba" | @segno 3/4 q=140 Em |
> uno | dos`);
  const b = barsOf(c.sections[0]);
  assert.equal(b.length, 6);
  assert.ok(b[0].repStart);
  assert.deepEqual(b[0].items.map((i) => i.k), ["chord", "slash", "chord", "slash"]);
  assert.ok(b[1].same);
  assert.deepEqual(b[2].volta, [1]);
  assert.equal(b[2].repEnd, 2);
  assert.deepEqual(b[3].volta, [2]);
  assert.ok(b[3].double);
  assert.equal(b[4].rest, 16);
  assert.equal(b[4].text, "Marimba");
  assert.deepEqual(b[5].marks, ["segno"]);
  assert.equal(b[5].meter, "3/4");
  assert.equal(b[5].tempo, 140);
  assert.equal(b[0].lyric, "uno");
  assert.equal(b[1].lyric, "dos");
  assert.equal(barCount(c.sections[0]), 5 + 16);
  assert.deepEqual(meterAt(c, 0, 5), { meter: "3/4", tempo: 140 });
});

test("escenario: repetición con ×3 y ruta de la pieza", () => {
  const c = parseChart(`[IN] G | D |
[A] ||: C | G :|| x3
[B] Em | @dsalcoda D7 ||`);
  assert.equal(barsOf(c.sections[1])[1].repEnd, 3);
  assert.deepEqual(route(c).map((r) => r.label + (r.times > 1 ? "×" + r.times : "")), ["IN", "A×3", "B", "D.S. al 𝄌"]);
});

test("escenario: lo que no entiende queda señalado con su renglón", () => {
  const c = parseChart("Título: X\n[A] G | Hola | @nada |");
  assert.equal(c.errors.length, 2);
  assert.equal(c.errors[0].line, 2);
});

test("escenario: acordes en inglés y en Do Re Mi, alias y bajo", () => {
  const t = (n: string) => { const c = parseChord(n)!; return [c.root, c.type.k, c.bass]; };
  assert.deepEqual(t("Bbm7"), [10, "m7", null]);
  assert.deepEqual(t("F#m7b5"), [6, "m7♭5", null]);
  assert.deepEqual(t("Solm7"), [7, "m7", null]);
  assert.deepEqual(t("Fa#"), [6, "", null]);
  assert.deepEqual(t("CΔ7"), [0, "maj7", null]);
  assert.deepEqual(t("G/B"), [7, "", 11]);
  assert.deepEqual(t("D7sus4"), [2, "7sus4", null]);
  assert.deepEqual(t("A-7"), [9, "m7", null]);
  assert.deepEqual(t("E7(13)"), [4, "7", null]);
  assert.equal(parseChord("Hola"), null);
});

test("escenario: figuras para guitarra, bajo y piano", () => {
  const g = parseChord("G")!;
  const gs = guitarShapes(g, "en");
  assert.ok(gs.length >= 3);
  assert.ok(gs.every((s) => s.svg.startsWith("<svg") && s.notes.length >= 3));
  const b = bassShapes(parseChord("D/F#")!, "en");
  assert.ok(b.length >= 2);
  assert.equal(b[0].notes[0] % 12, 6, "el bajo toca la nota de /F#");
  const p = pianoShapes(parseChord("Cmaj7")!, "es");
  assert.equal(p.length, 4);
  assert.deepEqual(p[0].notes.slice(1).map((n) => n % 12), [0, 4, 7, 11]);
  assert.deepEqual(p[1].notes.slice(1).map((n) => n % 12), [4, 7, 11, 0]);
});

test("escenario: hoja desde una canción analizada", () => {
  const txt = chartFromSong({ title: "Prueba", artist: "", tempo: 120, meter: "4/4", key: "G", bars: 8,
    chords: [[0, 0, "G"], [1, 0, "G"], [2, 0, "C"], [2, 0.5, "D7"], [3, 0, "G"], [4, 0, "Em"], [6, 0, "Am"]],
    sections: [{ b0: 0, b1: 3, name: "A" }, { b0: 4, b1: 7, name: "B" }] });
  const c = parseChart(txt);
  assert.deepEqual(c.errors, []);
  assert.equal(c.meta.key, "G");
  const a = barsOf(c.sections[0]), b = barsOf(c.sections[1]);
  assert.ok(a[1].same, "G repetido → %");
  assert.deepEqual(a[2].items.filter((i) => i.k === "chord").map((i) => (i as { name: string }).name), ["C", "D7"]);
  assert.ok(b[1].same, "compás vacío tras Em → %");
  assert.deepEqual(chordsIn(c), ["G", "C", "D7", "Em", "Am"]);
});

test("escenario: copia .mfhoja de ida y vuelta, y texto plano", () => {
  const d = { id: "x", text: SAMPLE, notes: "<b>ojo</b>", shapes: { G: 1 }, title: "t", t: 1 };
  const back = fromFile(toFile(d));
  assert.equal(back.text, SAMPLE);
  assert.deepEqual(back.shapes, { G: 1 });
  assert.equal(fromFile("[A] G | C |").text, "[A] G | C |");
  assert.throws(() => fromFile('{"kind":"otra"}'));
});
